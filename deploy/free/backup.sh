#!/bin/bash
# SR-10 for the free cloud server (docs/free-cloud.md). Supabase's free plan makes no
# backups, so this does: one encrypted file each time, checked after it is written.
#
#   DB_URL=... BACKUP_PASSPHRASE=... backup.sh save    <folder>
#   DB_URL=... BACKUP_PASSPHRASE=... backup.sh restore <file>     into an EMPTY database
#
# Needs pg_dump 17 and openssl. backup-workflow.yml runs it every day.
set -euo pipefail

: "${DB_URL:?}" "${BACKUP_PASSPHRASE:?}"
WHAT="${1:?usage: backup.sh save <folder> | restore <file>}"
WHERE="${2:?usage: backup.sh save <folder> | restore <file>}"
CIPHER=(-aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

# Everything in the dump except the `public` schema itself, which is there already.
contents() { pg_restore --list "$1" | grep -v ' SCHEMA - public ' | grep -v ' COMMENT - SCHEMA public '; }

case "$WHAT" in
save)
    mkdir -p "$WHERE"
    OUT="$WHERE/beaker-$(date -u +%Y-%m-%dT%H%MZ).pgdump.enc"
    pg_dump "$DB_URL" --format=custom --schema=public --no-owner --no-privileges --file="$WORK/dump"
    openssl enc "${CIPHER[@]}" -salt -in "$WORK/dump" -out "$WORK/enc"
    # Read it back: it must open with the passphrase and hold the students' table.
    openssl enc -d "${CIPHER[@]}" -in "$WORK/enc" -out "$WORK/again"
    contents "$WORK/again" | grep 'TABLE DATA public users' >/dev/null
    mv "$WORK/enc" "$OUT"
    echo "backup ok: $OUT ($(wc -c < "$OUT") bytes)"
    ;;
restore)
    TABLES=$(psql "$DB_URL" -Atc "select count(*) from pg_tables where schemaname = 'public'")
    if [ "$TABLES" != 0 ]; then
        echo "This database already holds $TABLES tables. Restore into an empty one, so nothing is overwritten." >&2
        exit 1
    fi
    openssl enc -d "${CIPHER[@]}" -in "$WHERE" -out "$WORK/dump"
    contents "$WORK/dump" > "$WORK/list"
    pg_restore --dbname="$DB_URL" --use-list="$WORK/list" --no-owner --no-privileges \
        --single-transaction --exit-on-error "$WORK/dump"
    echo "restored. People in it: $(psql "$DB_URL" -Atc 'select count(*) from public.users')"
    ;;
*)
    echo "usage: backup.sh save <folder> | restore <file>" >&2
    exit 1
    ;;
esac
