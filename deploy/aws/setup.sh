#!/bin/bash
# Turns one Ubuntu server on AWS into the live Beaker Breakers server (docs/aws.md).
#
#   sudo bash deploy/aws/setup.sh --domain 13-54-1-2.sslip.io
#
# Safe to run again, also after `git pull` to update. It never replaces a password or a key
# that already exists, and never deletes data.
set -euo pipefail

cd "$(dirname "$0")/.."          # deploy/
umask 077

DOMAIN=""
stop() { echo; echo "STOPPED: $*" >&2; exit 1; }
say()  { echo; echo "==> $*"; }
while [ $# -gt 0 ]; do
    case "$1" in
        --domain) DOMAIN="${2:?--domain needs a name}"; shift 2 ;;
        *) stop "unknown option $1. Use --domain." ;;
    esac
done

get() { [ -f "$1" ] && sed -n "s/^$2=//p" "$1" | tail -n 1 || true; }
put() {
    local tmp; tmp=$(mktemp "$1.XXXX")
    { grep -v "^$2=" "$1" || true; echo "$2=$3"; } > "$tmp"
    mv "$tmp" "$1"
}
keep() { [ -n "$(get "$1" "$2")" ] || put "$1" "$2" "$3"; }

docker compose version >/dev/null 2>&1 || stop "Docker with the Compose plugin is not installed."
DOMAIN="${DOMAIN:-$(get .env API_DOMAIN)}"
[[ "$DOMAIN" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ && "$DOMAIN" != api.example.com ]] || stop "give the public name: --domain <name>"

# An old database cannot be opened with new passwords, so never make new ones over it.
if [ ! -f .env ] && docker volume inspect beaker_mysql >/dev/null 2>&1; then
    stop "a database is already here but deploy/.env is missing. Put the old deploy/.env and backend/.env back first."
fi

say "Writing the settings"
[ -f .env ] || grep -v '^API_DOMAIN=' .env.example > .env
[ -f ../backend/.env ] || cp ../backend/.env.example ../backend/.env
chmod 600 .env ../backend/.env

put  .env COMPOSE_FILE docker-compose.yml:docker-compose.aws.yml
put  .env API_DOMAIN "$DOMAIN"
keep .env DB_PASSWORD "$(openssl rand -hex 24)"
keep .env MYSQL_ROOT_PASSWORD "$(openssl rand -hex 24)"
keep .env BACKUP_PASSPHRASE "$(openssl rand -hex 24)"

L=../backend/.env
put  $L APP_ENV production
put  $L APP_DEBUG false
put  $L APP_URL "https://$DOMAIN"
put  $L FRONTEND_URL "https://$DOMAIN"
put  $L SANCTUM_STATEFUL_DOMAINS "$DOMAIN"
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

say "Building (the first time takes a while)"
docker compose pull --ignore-buildable
# One at a time: two builds together do not fit in 2 GB of memory.
COMPOSE_PARALLEL_LIMIT=1 docker compose build app
COMPOSE_PARALLEL_LIMIT=1 docker compose build web

say "Preparing the database's encryption key folder (SR-06)"
docker compose run --rm --no-deps --user root --entrypoint sh mysql \
    -c "chown -R mysql:mysql /var/lib/mysql-keyring"

if [ -n "$(docker compose ps -q --status running mysql backup 2>/dev/null)" ]; then
    say "Backing up before the update"
    docker compose exec -T backup bash /usr/local/bin/backup.sh || stop "the backup failed, so nothing was changed."
fi

say "Starting"
docker compose up -d --remove-orphans

say "Preparing the database"
docker compose exec -T app php artisan migrate --force
# Safety questions and experiments only. The demo accounts never load in production.
if [ "$(docker compose exec -T app php artisan tinker --execute='echo \App\Models\Experiment::count();' | tr -dc 0-9)" = 0 ]; then
    docker compose exec -T app php artisan db:seed --force
fi
docker compose exec -T app php artisan optimize

say "Checking"
NOT_ENCRYPTED=$(docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N -e "SELECT COUNT(*) FROM information_schema.INNODB_TABLESPACES WHERE NAME LIKE '"'"'$MYSQL_DATABASE/%'"'"' AND ENCRYPTION='"'"'N'"'"'"')
[ "$NOT_ENCRYPTED" = 0 ] || stop "$NOT_ENCRYPTED tables are not encrypted (SR-06). Put no student in yet; see deploy/mysql/README.md."
echo "The database is encrypted."
docker compose exec -T web wget -q -O /dev/null http://127.0.0.1/up || stop "the app does not answer. Look at: docker compose logs web app"
echo "The app answers."
docker compose exec -T backup bash /usr/local/bin/backup.sh >/dev/null || stop "the first backup failed. Look at: docker compose logs backup"
echo "A first backup was made."
for _ in $(seq 60); do
    curl -fsS --connect-to "::127.0.0.1:443" "https://$DOMAIN/up" -o /dev/null 2>/dev/null && OK=1 && break
    sleep 3
done
[ "${OK:-}" = 1 ] || stop "no HTTPS certificate yet. Ports 80 and 443 must be open to everyone. Look at: docker compose logs proxy"

echo; echo "BEAKER-READY https://$DOMAIN  (admin panel: https://$DOMAIN/admin)"
