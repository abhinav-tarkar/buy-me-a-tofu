#!/usr/bin/env bash
# Exports the database to a private folder on your own machine. Supabase's free plan has no automatic backups.
# Needs pg_dump, the same major version as your database or newer.
#
#   DATABASE_URL='postgresql://…' scripts/backup-db.sh
#
# Copy the "Session pooler" address from Supabase > Connect. BACKUP_DIR and KEEP_DAYS are optional.
# The export holds personal and payment records. Never commit it, and never upload it as a GitHub Actions artifact:
# on a public repository, anyone signed in to GitHub can download those.
set -euo pipefail
umask 077

: "${DATABASE_URL:?Set DATABASE_URL to your Postgres connection address}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/tofu-backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"
[[ "$KEEP_DAYS" =~ ^[0-9]+$ ]] || { echo "KEEP_DAYS must be a whole number" >&2; exit 1; }

mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/tofu-$(date -u +%Y%m%dT%H%M%SZ).dump"
trap 'rm -f "$file.part"' EXIT

pg_dump "$DATABASE_URL" --format=custom --no-owner --schema=public --schema=auth --file="$file.part"
pg_restore --list "$file.part" >/dev/null # proves the file is readable before old ones are removed
mv "$file.part" "$file"
find "$BACKUP_DIR" -maxdepth 1 -name 'tofu-*.dump' -mtime "+$KEEP_DAYS" -delete
echo "Saved $file ($(du -h "$file" | cut -f1))"
