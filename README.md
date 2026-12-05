# Masdar · مصدر

Resources for Qatar University courses, in one place, in English and Arabic.
Students search, browse by college and department, and download with one click, with no account.
Anyone can share a file or request a course; a moderator reviews each one before it goes live.

Live at **https://masdar.qu.acm.org** · moderator console at `/admin`.
The original project write-up is kept in [`legacy-readme.md`](legacy-readme.md).

## Tech stack

| Layer | What | Why |
|---|---|---|
| Hosting | cPanel (CloudLinux, LiteSpeed) on the ACM QU account | Shared account with hard limits (CPU, memory, disk I/O, processes) |
| Web server | LiteSpeed serves the frontend, the catalogue JSON and the files directly | Students' reads never start Node or touch the database |
| API | Node.js 24 + Express 5 under cPanel "Setup Node.js App" (`/api` only) | Writes only: uploads, submissions, votes, reports, moderation |
| Database | PostgreSQL 9.6 (`pg`) | Courses, files, reports, decline reasons, helpful votes |
| Files | The account's disk: `files/` (public) and `incoming/done/` (in review) | Free storage; LiteSpeed streams downloads |
| Frontend | Plain ES modules, no build step, no framework | Small, fast, nothing to compile on the server |
| Languages and themes | English and Arabic (right to left); Paper and Night | Built in from the start, not translated afterwards |
| Auth | One moderator password, 30-day httpOnly SameSite cookie (JWT) | Students never sign in |
| Resource limits | [acm-qu/resource-manager](https://github.com/acm-qu/resource-manager) | Uploads pace their disk writes to its live allowance; cron jobs run under `rm-run` |

Runtime dependencies: `express`, `pg`, `jsonwebtoken`, `cookie-parser`. Nothing else.

## High-level system design

```mermaid
flowchart LR
  student([Student browser]) -->|pages, JS, CSS| LS[LiteSpeed]
  student -->|"/data/*.json (catalogue)"| LS
  student -->|"/files/id/name (downloads)"| LS
  student -->|"/api: upload, submit, vote, report"| LS
  moderator([Moderator]) -->|"/admin + /api/admin"| LS
  LS -->|static| DOC[(docroot: frontend, data/, files/)]
  LS -->|/api only| NODE[Node API]
  NODE --> PG[(PostgreSQL 9.6)]
  NODE -->|pieces, finished uploads| INC[(incoming/ + incoming/done/)]
  NODE -->|rebuild after each admin change| BUILD[Catalogue build]
  CRON[cron: hourly / daily / weekly] --> BUILD
  BUILD -->|reads| PG
  BUILD -->|writes JSON| DOC
  BUILD -->|moves approved files public, others private| DOC
  NODE -. paces disk writes .-> RM[resource-manager state.json]
```

**Reads are static.** Everything a student browses comes from three kinds of JSON files that LiteSpeed serves
from disk: `courses.json`, `files.json` and `course/<CODE>.json`. Node writes them after every moderator change
and once an hour. Search, filters, Home's lists and the course pages all work in the browser on that data, so
a busy exam week costs the account almost nothing. Measured: 20 simultaneous 137 MB downloads used 0.4 MB/s of
the account's disk I/O.

**Writes go through Node.** An upload arrives in resumable 8 MB pieces into a private folder. The submission
creates a *pending* file. A moderator approves or declines it in the console; approving moves the file into the
public folder and rebuilds the catalogue. Nothing is public before review.

**The disk always matches the database.** Approved files live in `files/`, everything else in `incoming/done/`.
One function syncs them on every rebuild, so changing a file's status in the console is enough.

**Limits are respected by design.** Upload pieces wait for disk-write budget from resource-manager. Cron jobs run
under its `rm-run` wrapper, and the weekly backup is niced, ioniced, rate-limited and hard-linked. Under 5
simultaneous 300 MB uploads the account averaged 26 MB/s of writes against a 27 MB/s target.

Details for every part are in [`docs/lld/`](docs/lld/README.md).

## Folder structure

```
.
├── README.md                 this file
├── legacy-readme.md          the original project write-up
├── run-local.sh              one command to run Masdar locally (Docker + Node 24)
├── docs/
│   ├── redesign.md           the redesign's scope, milestones and deploy order
│   └── lld/                  low-level design, one file per feature area
├── images/                   screenshots used by legacy-readme.md
└── source/
    ├── server.js             Express app: /api routes (+ static files in development)
    ├── package.json          scripts: start, dev, test, build-data, seed
    ├── deploy/
    │   ├── deploy.sh         upload a release, apply the schema, publish the frontend, restart, rebuild
    │   ├── start.cjs         startup file registered in cPanel "Setup Node.js App"
    │   ├── htaccess          LiteSpeed rules for the docroot (SPA fallback, /admin, old links)
    │   ├── htaccess-data     cache rules for /data
    │   ├── htaccess-files    /files: never executable, immutable caching
    │   └── backup.sh         weekly backup of the database and files (latest only)
    ├── scripts/
    │   ├── schema.sql        PostgreSQL 9.6 schema, safe to apply repeatedly
    │   ├── cron.js           hourly: rebuild the catalogue · daily: delete abandoned uploads
    │   └── seed.js           sample data for an empty local database
    ├── test/                 node --test: upload API, moderation rules, frontend helpers
    └── public/
        ├── routes/           /api endpoints: uploads, resources, courses, auth, admin
        ├── services/         SQL (pgService, *DbService, adminService), catalogue build,
        │                     file visibility (localFileService), disk-write pacing (ioBudget)
        ├── middleware/       session check (jwtMiddleware), per-IP rate limits
        └── frontend/
            ├── index.html    the student app shell
            ├── admin.html    the moderator console shell
            ├── css/          tokens.css (themes), motion.css, app.css, admin.css
            └── js/
                ├── main.js       routing, page transitions, loading skeletons, shared clicks
                ├── views/        one module per page: home, course, search, archive, saved,
                │                 contribute, submit, request, about
                ├── admin/app.js  the moderator console
                └── …             router, i18n, data, store, html escaping, upload, sheets,
                                  dropdowns, suggestions, college/major filter, icons
```

## Running it locally

```bash
./run-local.sh        # needs Node 24+ and Docker
```

The first run creates a PostgreSQL container, `source/.env` (it prints the moderator password), local folders,
and sample courses and files. It then serves http://localhost:3000, with the console at `/admin`.

Tests: `cd source && npm test`. The database tests also run when `TEST_DATABASE_URL` points at a separate test
database; see [`docs/lld/09-operations.md`](docs/lld/09-operations.md).

## Deploying

`source/deploy/deploy.sh` uploads a release to the cPanel account and applies `scripts/schema.sql` *before*
restarting the API. It then publishes the frontend, rebuilds the catalogue and runs a smoke test. Releases are
kept in `~/apps/masdar/releases/` with `current` pointing at the live one, so rolling back means pointing it at
the previous release. See [`docs/lld/09-operations.md`](docs/lld/09-operations.md).
