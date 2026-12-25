#!/bin/bash
# Checks the free cloud server before it is trusted (docs/free-cloud.md): starts its
# container on an empty database, tries the pages and the locks, then makes a backup and
# restores it. For CI and for a developer's machine, never for the live database: it
# makes and drops databases of its own on the Postgres server it is given.
#
#   bash deploy/free/check.sh postgresql://user:password@127.0.0.1:5432
set -euo pipefail
cd "$(dirname "$0")/../.."
SERVER="${1:?usage: check.sh postgresql://user:password@host:port}"
IMAGE="${IMAGE:-beaker-free}"
PG="docker run --rm -i --network host -e BACKUP_PASSPHRASE=for-this-check-only"
ok() { echo "ok    $1"; }
bad() { echo "WRONG $1"; docker logs --tail 40 bb-free-check 2>&1 || true; exit 1; }
sql() { $PG postgres:17 psql "$SERVER/$1" -Atqc "$2"; }
get() { curl -s --noproxy '*' -m 60 "$@"; }
trap 'docker rm -f bb-free-check >/dev/null 2>&1; rm -rf "$OUT"' EXIT
OUT=$(mktemp -d)

[ -n "${SKIP_BUILD:-}" ] || docker build -q -f deploy/backend.Dockerfile -t "$IMAGE" . >/dev/null
KEY=$(docker run --rm "$IMAGE" php artisan key:generate --show)
for db in bb_free_check bb_free_restored; do
    sql postgres "drop database if exists $db"
    sql postgres "create database $db"
done

docker rm -f bb-free-check >/dev/null 2>&1 || true
docker run -d --name bb-free-check --network host --memory 512m \
    -e APP_ENV=production -e APP_DEBUG=false -e "APP_KEY=$KEY" -e APP_URL=https://api.example \
    -e FRONTEND_URL=https://portal.example -e DB_CONNECTION=pgsql -e "DB_URL=$SERVER/bb_free_check" \
    -e DB_PERSISTENT=true -e CACHE_STORE=file -e SESSION_DRIVER=database -e SESSION_SECURE_COOKIE=true \
    -e QUEUE_CONNECTION=sync -e MAIL_MAILER=log -e LOG_CHANNEL=stderr -e LOG_LEVEL=warning "$IMAGE" >/dev/null
for _ in $(seq 90); do get -f -o /dev/null http://127.0.0.1:10000/up && break; sleep 1; done
get -f -o /dev/null http://127.0.0.1:10000/up || bad "the server did not start"
ok "the server starts on an empty database"

[ "$(sql bb_free_check 'select count(*) from experiments where is_published')" = 36 ] || bad "the 36 experiments are not there"
[ "$(sql bb_free_check 'select count(*) from users')" = 0 ] || bad "there are accounts nobody made (FR-01.6)"
ok "36 experiments, no accounts"

[ "$(sql bb_free_check "select count(*) from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and not relrowsecurity")" = 0 ] || bad "a table has no row level security"
ok "row level security on every table"

for path in /admin/login /livewire/livewire.min.js; do
    [ "$(get -o /dev/null -w '%{http_code}' "http://127.0.0.1:10000$path")" = 200 ] || bad "$path does not open"
done
[ "$(get -o /dev/null -w '%{http_code}' -H 'Accept: application/json' http://127.0.0.1:10000/api/me)" = 401 ] || bad "/api/me is not closed"
for path in /.env /storage/logs/laravel.log /artisan.php; do
    [ "$(get -o /dev/null -w '%{http_code}' "http://127.0.0.1:10000$path")" != 200 ] || bad "$path can be read"
done
ok "pages open, private files do not"

docker exec bb-free-check php artisan school:onboard --team --admin-name=Check --admin-email=check@example.test \
    | grep 'https://portal.example' >/dev/null || bad "no set-password link for the first administrator"
ok "the first administrator gets a set-password link"

# FR-01.4: the address is the one Cloudflare writes, not one the visitor made up.
login() { get -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -H 'Accept: application/json' \
    -H "CF-Connecting-IP: $1" -H "X-Forwarded-For: $2" -d '{"email":"check@example.test","password":"wrong"}' http://127.0.0.1:10000/api/login; }
for i in 1 2 3 4 5 6; do LAST=$(login 203.0.113.9 "198.51.100.$i"); done
[ "$LAST" = 429 ] || [ "$LAST" = 423 ] || bad "a forged address avoids the lockout (last answer $LAST)"
ok "a forged address does not avoid the lockout"

$PG -e "DB_URL=$SERVER/bb_free_check" -v "$PWD/deploy/free:/s:ro" -v "$OUT:/out" postgres:17 bash /s/backup.sh save /out
FILE=$(basename "$(ls "$OUT"/*.enc)")
$PG -e "DB_URL=$SERVER/bb_free_restored" -v "$PWD/deploy/free:/s:ro" -v "$OUT:/out" postgres:17 bash /s/backup.sh restore "/out/$FILE"
for t in users experiments experiment_steps safety_tier_questions audit_logs; do
    [ "$(sql bb_free_check "select count(*), md5(string_agg(x::text, '' order by id)) from $t x")" = "$(sql bb_free_restored "select count(*), md5(string_agg(x::text, '' order by id)) from $t x")" ] || bad "$t is different after the restore"
done
[ "$(sql bb_free_restored "select count(*) from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and not relrowsecurity")" = 0 ] || bad "row level security is lost in a restore"
if $PG -e "DB_URL=$SERVER/bb_free_restored" -v "$PWD/deploy/free:/s:ro" -v "$OUT:/out" postgres:17 bash /s/backup.sh restore "/out/$FILE" >/dev/null 2>&1; then bad "a restore wrote over a database in use"; fi
ok "a backup restores, the same, and never over a database in use"

for db in bb_free_check bb_free_restored; do sql postgres "drop database if exists $db with (force)"; done
echo "All checks passed."
