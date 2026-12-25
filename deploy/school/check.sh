#!/bin/bash
# Checks a running school server (docs/school-server.md, step 7): pages, HTTPS, headers,
# encryption, and that a backup made now can be restored. Changes nothing that anyone
# sees; the database it restores into is removed again. Also run by CI on every change.
#
#   bash deploy/school/check.sh
set -uo pipefail
cd "$(dirname "$0")/.."

NAME=$(sed -n 's/^SCHOOL_NAME=//p' .env); IP=$(sed -n 's/^SCHOOL_IP=//p' .env)
CA=school/beaker-school-ca.crt
BAD=0
ok()  { echo "  ok    $1"; }
bad() { echo "  WRONG $1"; BAD=$((BAD + 1)); }
is()  { [ -n "$2" ] && [ "$2" = "$3" ] && ok "$1" || bad "$1: expected $3, got ${2:-nothing}"; }
# To this computer directly, checking the certificate as a school's browser does.
get() { curl -sS --max-time 20 --noproxy '*' --cacert "$CA" --connect-to '::127.0.0.1:443' "$@"; }
code() { get -o /dev/null -w '%{http_code}' "https://$NAME$1"; }
sql() { docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -N -e "$1"' - "$1"; }

echo "Pages"
for page in /login /sign-in-code /home /experiments /experiments/12 /experiments/12/run /experiments/12/quiz \
            /teacher/dashboard /admin/login /livewire/livewire.min.js /css/filament/filament/app.css /fonts/inter.css /up; do
    is "$page" "$(code "$page")" 200
done
is "/ goes to the sign-in page" "$(get -o /dev/null -w '%{redirect_url}' "https://$NAME/")" "https://$NAME/login"
is "by address, https://$IP/login" "$(get -o /dev/null -w '%{http_code}' "https://$IP/login")" 200
for page in /.env /x.php /index.php /nothing-here; do is "$page is not served" "$(code "$page" | sed 's/403/404/')" 404; done
is "the API refuses a visitor who is not signed in (SR-03)" "$(get -o /dev/null -w '%{http_code}' -H 'Accept: application/json' "https://$NAME/api/profile")" 401

echo "Security"
get --tlsv1.3 -o /dev/null "https://$NAME/up" && ok "TLS 1.3 is used (SR-02)" || bad "TLS 1.3 does not work"
get --tls-max 1.2 -o /dev/null "https://$NAME/up" 2>/dev/null; is "TLS 1.2 is refused (SR-02)" "$?" 35
for page in /login /admin/login /api/profile; do
    HEAD=$(get -D - -o /dev/null "https://$NAME$page" | tr -d '\r')
    for h in Content-Security-Policy X-Content-Type-Options Strict-Transport-Security X-Frame-Options; do
        is "$page sends one $h" "$(grep -ci "^$h:" <<<"$HEAD")" 1
    done
    grep -qiE '^(X-Powered-By|Server: nginx/)' <<<"$HEAD" && bad "$page names its software version"
done
is "no table is stored unencrypted (SR-06)" "$(sql "SELECT COUNT(*) FROM information_schema.INNODB_TABLESPACES WHERE NAME LIKE 'beaker_breakers/%' AND ENCRYPTION='N'")" 0
is "MySQL and Redis are not reachable from the network" "$(docker compose ps mysql redis --format '{{.Ports}}' | grep -c '\->')" 0
is "no secrets file inside the image" "$(docker compose exec -T app sh -c 'ls .env 2>/dev/null | wc -l' | tr -d ' ')" 0
CLOCK=$(docker compose exec -T app php artisan clock:check 2>&1)
grep -q 'The clock is accepted' <<<"$CLOCK" && ok "the computer's clock is right, and is being watched" || bad "the clock: $CLOCK"

echo "Backup and restore (SR-10)"
if docker compose exec -T backup bash /usr/local/bin/backup.sh >/dev/null 2>&1; then
    ok "a backup was made"
    FILE=$(docker compose exec -T backup sh -c 'ls -t /backups/beaker-*.sql.gz.enc | head -n 1' | tr -d '\r')
    is "the database key is not next to it" "$(docker compose exec -T backup sh -c 'ls -d /backups/keyring-* 2>/dev/null | wc -l' | tr -d ' ')" 0
    if docker compose run --rm -T restore "$FILE" beaker_restore_check >/dev/null 2>&1; then
        for t in users experiments experiment_steps certificates audit_logs; do
            is "$t: as many rows as before" "$(sql "SELECT COUNT(*) FROM beaker_restore_check.$t")" "$(sql "SELECT COUNT(*) FROM beaker_breakers.$t")"
        done
    else bad "the backup could not be restored"; fi
    sql "DROP DATABASE IF EXISTS beaker_restore_check" >/dev/null
else bad "no backup could be made"; fi

echo
[ "$BAD" = 0 ] && echo "Everything is right." || { echo "$BAD things are wrong."; exit 1; }
