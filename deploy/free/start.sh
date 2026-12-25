#!/bin/sh
# Starts the free cloud server (docs/free-cloud.md). Runs each time the container wakes.
set -eu
cd /var/www/html

php artisan optimize
# New tables, and row level security on all of them (App\Support\PostgresLockdown).
php artisan migrate --force
# First start, or one that was cut short: the safety questions and the 36 experiments.
# No demo school. The mark is made last, so a half-filled database is filled again.
if [ "$(php artisan tinker --execute="echo Cache::store('database')->get('content-loaded', 'no');" | tail -n 1)" != yes ]; then
    php artisan db:seed --force
    php artisan tinker --execute="Cache::store('database')->forever('content-loaded', 'yes');"
fi

php-fpm &
nginx -e stderr -g 'daemon off;' &
# FR-09.5: there is no separate scheduler on a free plan.
( while true; do php artisan assignments:mark-overdue || true; sleep 900; done ) &

# If PHP or nginx stops, stop the container, so that Render starts a new one.
while pidof php-fpm >/dev/null && pidof nginx >/dev/null; do sleep 5; done
exit 1
