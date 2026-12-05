#!/usr/bin/env bash
# Daily PostgreSQL backup for masdar (run by cPanel cron). Keeps 14 days in ~/backups/masdar.
set -euo pipefail
set -a; . "$HOME/apps/masdar/shared/.env"; set +a
mkdir -p "$HOME/backups/masdar"
pg_dump --schema=public --no-owner "$DATABASE_URL" | gzip > "$HOME/backups/masdar/masdar-$(date +%F).sql.gz"
find "$HOME/backups/masdar" -name 'masdar-*.sql.gz' -mtime +14 -delete
