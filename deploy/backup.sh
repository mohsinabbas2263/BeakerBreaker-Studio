#!/bin/bash
# SR-10: a recoverable copy of all retained data at least every 24 hours, each kept
# for at least 30 days. Runs inside the backup container (deploy/docker-compose.yml),
# started by backup-loop.sh, or by hand (docs/deploy.md, step 8).
#
# The dump is compressed and encrypted (AES-256, key from BACKUP_PASSPHRASE), because
# the data inside the encrypted tables (SR-06) comes out of mysqldump as plain text.
#
# pipefail: without it a dump that failed (a wrong password, a stopped database) still
# left a small file behind and was reported as a good backup.
set -euo pipefail

: "${DB_DATABASE:?}" "${DB_USERNAME:?}" "${DB_PASSWORD?}" "${BACKUP_PASSPHRASE:?}"
DB_HOST="${DB_HOST:-mysql}"
DB_PORT="${DB_PORT:-3306}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
KEYRING_DIR="${KEYRING_DIR:-/keyring}"
MYSQLDUMP="${MYSQLDUMP:-mysqldump}"

STAMP=$(date -u +%Y-%m-%dT%H%MZ)
OUT="${BACKUP_DIR}/beaker-${STAMP}.sql.gz.enc"
PART="${OUT}.part"

failed() {
    rm -f "$PART"
    echo "$(date -u) backup FAILED: nothing was saved. Read the lines above for the reason."
    exit 1
}

# MYSQL_PWD, not --password: a command line can be read by every process.
MYSQL_PWD="$DB_PASSWORD" "$MYSQLDUMP" --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USERNAME" \
    --single-transaction --routines --triggers --no-tablespaces "$DB_DATABASE" \
  | gzip -9 \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$PART" \
  || failed

# Read it back: it must open with the passphrase and end the way a finished dump ends.
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$PART" \
  | gunzip | tail -n 1 | grep -q 'Dump completed' || failed

mv "$PART" "$OUT"

# With the cloud server, a copy of the MySQL keyring goes next to the dumps, so the live
# database can be opened again after its keyring volume is lost. A school server's
# backups go on a USB stick, where the key must not travel with the data: it sets
# BACKUP_KEYRING=0. A restore never needs the keyring; the dump is plain SQL inside.
if [ "${BACKUP_KEYRING:-1}" = 1 ] && [ -d "$KEYRING_DIR" ]; then
    cp -a "$KEYRING_DIR" "${BACKUP_DIR}/keyring-${STAMP}"
fi

# Keep 30 days, plus one so that day 30 is never the only copy.
find "$BACKUP_DIR" -maxdepth 1 -name 'beaker-*.sql.gz.enc' -mtime +31 -delete
find "$BACKUP_DIR" -maxdepth 1 -name 'keyring-*' -type d -mtime +31 -exec rm -rf {} +

echo "$(date -u) backup ok: $OUT ($(wc -c < "$OUT") bytes)"
