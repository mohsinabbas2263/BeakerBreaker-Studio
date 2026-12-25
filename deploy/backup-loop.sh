#!/bin/bash
# SR-10: decides when backup.sh runs. Looks once a minute and makes a backup
#   - in the hour BACKUP_HOUR_UTC (21 is 02:00 in Pakistan), once a day; or
#   - as soon as the newest backup is 24 hours old, whatever the time. A school's
#     computer is switched off at night and at weekends, so a fixed hour alone would
#     be missed.
# After a failure it waits ten minutes before it tries again.
set -u

BACKUP_DIR="${BACKUP_DIR:-/backups}"
HOUR="${BACKUP_HOUR_UTC:-21}"
HERE=$(cd "$(dirname "$0")" && pwd)

newest() { find "$BACKUP_DIR" -maxdepth 1 -name 'beaker-*.sql.gz.enc' -mmin "-$1" | grep -q .; }

due() {
    newest 1440 || return 0
    [ "$(date -u +%-H)" -eq "$HOUR" ] && ! newest 720
}

while true; do
    if due; then
        bash "$HERE/backup.sh" 2>&1 | tee -a "$BACKUP_DIR/backup.log"
        [ "${PIPESTATUS[0]}" -eq 0 ] || sleep 540
    fi
    sleep 60 & wait $!
done
