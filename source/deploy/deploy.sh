#!/usr/bin/env bash
# Deploys source/ to masdar.qu.acm.org on the ACM cPanel account.
#   source/deploy/deploy.sh
# Layout on the server (same pattern as ~/apps/acm-media):
#   ~/apps/masdar/app/start.cjs        registered in Setup Node.js App (Node 24, URL /api)
#   ~/apps/masdar/releases/<rel>/      one folder per deploy, `current` points at the live one
#   ~/apps/masdar/shared/.env          secrets (DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD, ...)
#   ~/masdar.qu.acm.org/               docroot: frontend + data/ (generated) + files/ (uploads)
set -euo pipefail

HOST="${DEPLOY_HOST:-quhosting@190.92.158.4}"
SSH=(ssh -i "${DEPLOY_KEY:-$HOME/.ssh/qu_cpanel}" -o IdentitiesOnly=yes -p "${DEPLOY_PORT:-22}")
SRC="$(cd "$(dirname "$0")/.." && pwd)"
REL="$(date +%Y%m%d-%H%M%S)-$(git -C "$SRC" rev-parse --short HEAD)"

echo "→ Uploading release $REL"
"${SSH[@]}" "$HOST" mkdir -p "apps/masdar/releases/$REL/source"
rsync -az --delete -e "${SSH[*]}" --exclude node_modules --exclude .env --exclude package-lock.json \
  "$SRC/" "$HOST:apps/masdar/releases/$REL/source/"

"${SSH[@]}" "$HOST" bash -s "$REL" <<'REMOTE'
set -euo pipefail
REL="$1"; APP="$HOME/apps/masdar"; DOC="$HOME/masdar.qu.acm.org"
export PATH="/opt/alt/alt-nodejs24/root/usr/bin:$PATH"
cd "$APP/releases/$REL/source"

echo "→ Installing dependencies"
npm install --omit=dev --no-audit --no-fund --loglevel=error

echo "→ Applying schema"
set -a; . "$APP/shared/.env"; set +a
psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 -f scripts/schema.sql

echo "→ Publishing frontend"
# Keep cPanel's api/ (Node config), generated data/, uploads in files/, and cPanel folders.
rsync -a --delete --exclude api --exclude data --exclude files --exclude .well-known --exclude cgi-bin \
  public/frontend/ "$DOC/"
cp deploy/htaccess "$DOC/.htaccess"
mkdir -p "$DOC/data" "$DOC/files" "$APP/shared/incoming" "$APP/app/tmp"
cp deploy/htaccess-data "$DOC/data/.htaccess"
cp deploy/htaccess-files "$DOC/files/.htaccess"

echo "→ Switching to release and restarting"
cp deploy/start.cjs "$APP/app/start.cjs"
ln -sfn "releases/$REL" "$APP/current"
touch "$APP/app/tmp/restart.txt"

echo "→ Building static data"
node --env-file="$APP/shared/.env" scripts/cron.js hourly

echo "→ Pruning old releases (keeping 5)"
ls -1dt "$APP"/releases/*/ | tail -n +6 | xargs -r rm -rf
echo "✓ Deployed $REL"
REMOTE

echo "→ Smoke test"
curl -fsS -o /dev/null -w "  /                 %{http_code}\n" https://masdar.qu.acm.org/
curl -fsS -o /dev/null -w "  /data/courses.json %{http_code}\n" https://masdar.qu.acm.org/data/courses.json
curl -sS -o /dev/null -w "  /api/admin/me     %{http_code} (401 = API up)\n" https://masdar.qu.acm.org/api/admin/me
