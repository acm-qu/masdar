# 09 · Operations

**Files:** `deploy/deploy.sh`, `deploy/start.cjs`, `deploy/htaccess*`, `deploy/backup.sh`, `scripts/cron.js`,
`scripts/seed.js`, `public/services/ioBudget.js`, `public/middleware/rateLimit.js`, `run-local.sh`, `test/`.

## Layout on the server (`quhosting@190.92.158.4`)

```
~/apps/masdar/
  app/start.cjs            registered in cPanel "Setup Node.js App" (Node 24, URL /api); loads the env, imports current
  releases/<time>-<sha>/   one folder per deploy (the newest 5 are kept)
  current -> releases/…    the live release
  shared/.env              DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD, DATA_DIR, FILES_DIR, INCOMING_DIR, MAX_UPLOAD_BYTES, NODE_ENV
  shared/incoming/         upload pieces; done/ holds finished uploads waiting for review
~/masdar.qu.acm.org/       docroot: the frontend, data/ (catalogue), files/ (public uploads)
~/backups/masdar/latest/   the latest weekly backup
```

## Deploy: `source/deploy/deploy.sh`

1. rsync the local `source/` to a new release folder (without `node_modules` and `.env`).
2. `npm install --omit=dev`.
3. Apply `scripts/schema.sql`, before the new code starts.
4. Publish the frontend to the docroot (keeping `api/`, `data/` and `files/`) and install the `.htaccess` files.
5. Point `current` at the release and touch `tmp/restart.txt`.
6. Rebuild the catalogue.
7. Prune old releases.
8. Smoke test: `/` 200, `/data/courses.json` 200, `/api/admin/me` 401.

Rollback: point `current` at the previous release and touch `tmp/restart.txt`.

## Cron jobs (cPanel → Cron Jobs)

| Schedule | Job |
|---|---|
| `17 * * * *` | `rm-run masdar … cron.js hourly`: sync file visibility, rebuild the catalogue (refreshes counts) |
| `29 4 * * *` | `rm-run masdar … cron.js daily`: delete upload pieces and finished-but-unsubmitted uploads older than 24 h |
| `47 3 * * 0` | `rm-run masdar … backup.sh`: weekly backup |

`rm-run` is resource-manager's wrapper, which attributes a job's usage to masdar.

## Backup: `deploy/backup.sh`

Weekly. It writes the database dump, the public files and the files waiting for review into
`~/backups/masdar/next`, which replaces `latest` only once it's complete, so there is always exactly one whole
backup.

- **Hard links:** files are hard-linked against the previous backup (`rsync --link-dest`), so unchanged files cost
  no disk I/O.
- **Low impact:** `ionice -c3`, `nice -n 19` and `--bwlimit=8192` keep it inside the account's I/O limit.
- **First run:** 249 s for 2 GB.
- **Coverage:** it protects against a mistaken delete or a bad deploy, not against losing the server's disk.

## Resource limits

The account has CPU 400%, 4 GB memory, 30 MB/s disk I/O, 4,096 IOPS, 200 processes and 150 entry processes.

- **resource-manager:** its governor writes `~/apps/resource-manager/shared/state.json` every second, with
  account usage, pressure (`normal`/`high`/`critical`) and per-app disk-write allowances.
- **Upload pacing:** `ioBudget.js` (vendored from resource-manager) paces upload pieces with a token bucket per
  process at the app's allowance divided by its workers. It falls back to 10 MB/s when the governor is silent,
  and upload start answers 503 at `critical`.
- **Pool:** the PostgreSQL pool is 3 connections per worker.
- **Rate limits:** per IP, in memory, per worker. This is a known shortcut documented in `rateLimit.js`.

Stress test (Dec 2026), run from the server through the public site:

| Load | Result |
|---|---|
| 20 × 137 MB downloads | All complete in ~3 s; the account's disk I/O stayed at 0.4 MB/s (LiteSpeed serves files outside the account's limits) |
| 5 × 300 MB uploads | 59 s; 26 MB/s average against the 27 MB/s target |
| 3 uploads and 15 downloads at once | All complete |

During the upload phases, at pressure `critical` the governor cut masdar's allowance (to 1.4 MB/s at one
point). Uploads slowed down instead of failing.

## Local development

`./run-local.sh` (Node 24+, Docker): creates a `postgres:9.6` container and `source/.env` (printing the moderator
password) and the `source/.local/` folders. It then applies the schema, seeds an empty database
(`npm run seed`: 10 courses in 3 colleges, 12 files with real placeholder PDFs and a ZIP, a pending course and
file, and an open report), builds the catalogue and runs `npm run dev`.

## Tests

`cd source && npm test` (`node --test`):

| Test file | Covers |
|---|---|
| `uploads.test.js` | File names, URL checks, SQL helpers |
| `uploads-route.test.js` | The upload API over HTTP, with temp folders |
| `frontend.test.js` | The frontend's plain modules, with an in-memory localStorage |
| `moderation.test.js` | Only with `TEST_DATABASE_URL` (a separate database with the schema applied; never the live one) |

```bash
docker exec masdar-pg createdb -U postgres masdar_test
docker exec -i masdar-pg psql -U postgres -d masdar_test < scripts/schema.sql
TEST_DATABASE_URL=postgres://postgres:dev@localhost:5432/masdar_test npm test
```
