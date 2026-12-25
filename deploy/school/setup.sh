#!/bin/bash
# Turns one Ubuntu computer into the school's Beaker Breakers server
# (docs/school-server.md). Needs Docker, and the internet while it runs; afterwards the
# school's network is enough.
#
#   bash deploy/school/setup.sh --ip 192.168.1.10
#   bash deploy/school/setup.sh --ip 192.168.1.10 --name beaker.local --backups /media/usb/beaker
#
# Safe to run again: to finish a set-up that stopped, after `git pull` to update, or with
# a new --ip when the computer's address changes. It never replaces a password or a key
# that already exists, and never deletes data.
set -euo pipefail

cd "$(dirname "$0")/.."          # deploy/
umask 077

NAME="" IP="" BACKUPS=""
stop() { echo; echo "STOPPED: $*" >&2; exit 1; }
say()  { echo; echo "==> $*"; }

while [ $# -gt 0 ]; do
    case "$1" in
        --ip)      IP="${2:?--ip needs an address}"; shift 2 ;;
        --name)    NAME="${2:?--name needs a name}"; shift 2 ;;
        --backups) BACKUPS="${2:?--backups needs a folder}"; shift 2 ;;
        *) stop "unknown option $1. Use --ip, --name, --backups." ;;
    esac
done

# get FILE KEY: the value a .env file holds now, or nothing.
get() { [ -f "$1" ] && sed -n "s/^$2=//p" "$1" | tail -n 1 || true; }
# put FILE KEY VALUE: replaces the line, or adds it.
put() {
    local tmp; tmp=$(mktemp "$1.XXXX")
    { grep -v "^$2=" "$1" || true; echo "$2=$3"; } > "$tmp"
    mv "$tmp" "$1"
}
# keep FILE KEY VALUE: only where nothing is set yet.
keep() { [ -n "$(get "$1" "$2")" ] || put "$1" "$2" "$3"; }

# ---- 1. What must be there ----
command -v docker >/dev/null  || stop "Docker is not installed. See docs/school-server.md, step 2."
docker info >/dev/null 2>&1   || stop "Docker is not running, or this user may not use it. Log out and in again, or start it with: sudo systemctl start docker"
docker compose version >/dev/null 2>&1 || stop "The Docker Compose plugin is missing. See docs/school-server.md, step 2."
command -v openssl >/dev/null || stop "openssl is not installed: sudo apt install openssl"

IP="${IP:-$(get .env SCHOOL_IP)}"
NAME="${NAME:-$(get .env SCHOOL_NAME)}"; NAME="${NAME:-beaker.local}"
BACKUPS="${BACKUPS:-$(get .env BACKUP_FOLDER)}"; BACKUPS="${BACKUPS:-$PWD/backups}"

[ -n "$IP" ] || stop "give this computer's fixed address on the school network, e.g. --ip 192.168.1.10. Its addresses now: $(hostname -I 2>/dev/null || true)"
[[ "$IP" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || stop "\"$IP\" is not an address like 192.168.1.10."
[[ "$NAME" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || stop "\"$NAME\" is not a usable name. Use small letters, digits, dots and hyphens."
[[ "$BACKUPS" = /* ]] || stop "--backups needs a full path, starting with /."
hostname -I 2>/dev/null | tr ' ' '\n' | grep -qxF "$IP" || echo "Note: this computer does not have the address $IP yet. Give it that fixed address before anyone signs in."
mkdir -p "$BACKUPS" || stop "cannot make the folder $BACKUPS."
chmod 755 "$BACKUPS"

# An old database cannot be opened with new passwords, so never make new ones over it.
if [ ! -f .env ] && docker volume inspect beaker_mysql >/dev/null 2>&1; then
    stop "a database is already on this computer but deploy/.env is missing. Put the old deploy/.env and backend/.env back first."
fi

# ---- 2. Settings and secrets ----
say "Writing the settings"
[ -f .env ] || grep -v '^API_DOMAIN=' .env.example > .env
[ -f ../backend/.env ] || cp ../backend/.env.example ../backend/.env
chmod 600 .env ../backend/.env

put  .env COMPOSE_FILE docker-compose.yml:docker-compose.school.yml
put  .env SCHOOL_NAME "$NAME"
put  .env SCHOOL_IP "$IP"
put  .env API_DOMAIN "$NAME"
put  .env BACKUP_FOLDER "$BACKUPS"
keep .env BACKUP_HOUR_UTC 8                      # 13:00 in Pakistan, while the computer is on
keep .env DB_PASSWORD "$(openssl rand -hex 24)"
keep .env MYSQL_ROOT_PASSWORD "$(openssl rand -hex 24)"
keep .env BACKUP_PASSPHRASE "$(openssl rand -hex 24)"

L=../backend/.env
put  $L APP_ENV production
put  $L APP_DEBUG false
put  $L APP_URL "https://$NAME"
put  $L FRONTEND_URL "https://$NAME"
put  $L SANCTUM_STATEFUL_DOMAINS "$NAME"
put  $L SESSION_SECURE_COOKIE true
put  $L LOG_LEVEL warning
put  $L DB_HOST mysql
put  $L DB_PORT 3306
put  $L DB_DATABASE "$(get .env DB_DATABASE)"
put  $L DB_USERNAME "$(get .env DB_USERNAME)"
put  $L DB_PASSWORD "$(get .env DB_PASSWORD)"
put  $L CACHE_STORE redis
put  $L QUEUE_CONNECTION redis
put  $L REDIS_HOST redis
keep $L APP_KEY "base64:$(openssl rand -base64 32)"

# ---- 3. Build and start ----
say "Building (the first time takes a while and needs the internet)"
docker compose pull --ignore-buildable
docker compose build --pull

say "Preparing the database's encryption key folder (SR-06)"
docker compose run --rm --no-deps --user root --entrypoint sh mysql \
    -c "chown -R mysql:mysql /var/lib/mysql-keyring"

# Before an update changes the tables, save what is there.
if [ -n "$(docker compose ps -q --status running mysql backup 2>/dev/null)" ]; then
    say "Backing up before the update"
    docker compose exec -T backup bash /usr/local/bin/backup.sh || stop "the backup failed, so nothing was changed."
fi

say "Starting"
docker compose up -d --remove-orphans

say "Preparing the database"
docker compose exec -T app php artisan migrate --force
# The safety questions and the 36 experiments. Not the demo school: production never gets it.
if [ "$(docker compose exec -T app php artisan tinker --execute='echo \App\Models\Experiment::count();' | tr -dc 0-9)" = 0 ]; then
    docker compose exec -T app php artisan db:seed --force
fi
docker compose exec -T app php artisan optimize

# ---- 4. Checks ----
say "Checking"
NOT_ENCRYPTED=$(docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N -e "SELECT COUNT(*) FROM information_schema.INNODB_TABLESPACES WHERE NAME LIKE '"'"'$MYSQL_DATABASE/%'"'"' AND ENCRYPTION='"'"'N'"'"'"')
[ "$NOT_ENCRYPTED" = 0 ] || stop "$NOT_ENCRYPTED tables are not encrypted (SR-06). Put no student in yet; see deploy/mysql/README.md."
echo "The database is encrypted."

CA=school/beaker-school-ca.crt
for _ in $(seq 30); do
    docker compose cp proxy:/data/caddy/pki/authorities/local/root.crt "$CA" >/dev/null 2>&1 && break
    sleep 1
done
[ -s "$CA" ] || stop "the server's certificate was not made. Look at: docker compose logs proxy"
chmod 644 "$CA"

for _ in $(seq 30); do
    curl -fsS --noproxy '*' --cacert "$CA" --connect-to "::127.0.0.1:443" "https://$NAME/up" -o /dev/null 2>/dev/null && OK=1 && break
    sleep 1
done
[ "${OK:-}" = 1 ] || stop "the server does not answer yet. Look at: docker compose ps, and docker compose logs web app"
echo "The server answers over HTTPS."
docker compose exec -T backup bash /usr/local/bin/backup.sh >/dev/null || stop "the first backup failed. Look at: docker compose logs backup"
echo "A first backup was made."

cat <<EOF

Ready.

  Students and teachers   https://$NAME   or   https://$IP
  Administrator panel     https://$NAME/admin
  Backups                 $BACKUPS  (every day, encrypted)

Now, once:

  1. Copy deploy/$CA to a USB stick and install it on each of the
     school's computers (docs/school-server.md, step 5). Until then a browser there
     shows a warning.
  2. Write down BACKUP_PASSPHRASE from deploy/.env and keep it away from this
     computer. Without it no backup can be opened.
  3. Make the school and its first administrator (docs/school-server.md, step 4).
EOF
