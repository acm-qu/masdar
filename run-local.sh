#!/usr/bin/env bash
# Runs Masdar on this machine: ./run-local.sh  →  http://localhost:3000 (console at /admin)
# Needs Node 24+ and Docker. The first run creates source/.env, a PostgreSQL container and the
# folders in source/.local/; later runs reuse them. Ctrl+C stops the server (the database keeps
# running: `docker stop masdar-pg`).
set -euo pipefail
cd "$(dirname "$0")/source"

PG=masdar-pg
PG_PORT="${MASDAR_PG_PORT:-5432}"

command -v docker >/dev/null || { echo "Docker is needed: https://docs.docker.com/get-docker/"; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 24 ] || { echo "Node 24 or newer is needed."; exit 1; }

# Database
if [ -z "$(docker ps -aq -f name="^${PG}$")" ]; then
  echo "→ Creating the database container ($PG, port $PG_PORT)"
  docker run -d --name "$PG" -p "$PG_PORT:5432" -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=masdar postgres:9.6 >/dev/null
else
  docker start "$PG" >/dev/null
fi
# A new container first runs a temporary server while it creates the database, then restarts.
until docker logs "$PG" 2>&1 | grep -qE "init process complete|Skipping initialization"; do sleep 1; done
until docker exec "$PG" psql -U postgres -d masdar -qtAc 'select 1' >/dev/null 2>&1; do sleep 1; done

# Settings (only written once; edit source/.env to change them)
if [ ! -f .env ]; then
  pass="$(openssl rand -hex 6)"
  mkdir -p .local/data .local/files .local/incoming
  cat > .env <<ENV
DATABASE_URL=postgres://postgres:dev@localhost:$PG_PORT/masdar
JWT_SECRET=$(openssl rand -hex 32)
ADMIN_PASSWORD=$pass
DATA_DIR=$PWD/.local/data
FILES_DIR=$PWD/.local/files
INCOMING_DIR=$PWD/.local/incoming
PORT=3000
ENV
  echo "→ Created source/.env (moderator password: $pass)"
fi

[ -d node_modules ] || { echo "→ Installing dependencies"; npm install --no-audit --no-fund --loglevel=error; }

echo "→ Applying the database schema"
docker exec -i "$PG" psql -U postgres -d masdar -q -v ON_ERROR_STOP=1 < scripts/schema.sql 2>&1 | grep -v NOTICE || true
npm run --silent seed # sample courses and files, only into an empty database
npm run --silent build-data

echo "→ http://localhost:3000   (console: http://localhost:3000/admin, password in source/.env)"
exec npm run --silent dev
