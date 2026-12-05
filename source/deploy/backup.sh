#!/usr/bin/env bash
# Weekly masdar backup (cPanel cron, Sundays): the database, the public files, and the files
# waiting for review. Only the newest backup is kept: the previous one is removed once the new
# one is complete. Files are hard-linked against the previous backup, so unchanged files cost
# no disk I/O after the first run; ionice/nice and --bwlimit keep the account under its I/O limit.
set -euo pipefail
set -a; . "$HOME/apps/masdar/shared/.env"; set +a
B="$HOME/backups/masdar"
NEW="$B/next"
mkdir -p "$B"; rm -rf "$NEW"; mkdir -p "$NEW"
SLOW=(ionice -c3 nice -n 19)
"${SLOW[@]}" pg_dump --schema=public --no-owner "$DATABASE_URL" | gzip > "$NEW/masdar-$(date +%F).sql.gz"
for pair in "$HOME/masdar.qu.acm.org/files/:files" "$INCOMING_DIR/done/:review"; do
  src="${pair%:*}"; name="${pair##*:}"
  [ -d "$src" ] || continue
  link=(); [ -d "$B/latest/$name" ] && link=(--link-dest="$B/latest/$name")
  "${SLOW[@]}" rsync -a --bwlimit=8192 "${link[@]}" "$src" "$NEW/$name/"
done
rm -rf "$B/latest"
mv "$NEW" "$B/latest"
find "$B" -maxdepth 1 -name 'masdar-*.sql.gz' -delete # dumps from the old daily schedule
