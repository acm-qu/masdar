# 02 · Static catalogue

**Files:** `public/services/buildStaticData.js`, `public/services/localFileService.js`, `scripts/cron.js`,
`deploy/htaccess-data`, `deploy/htaccess-files`.

Students never read from Node or the database. Everything they browse is JSON that LiteSpeed serves from
`~/masdar.qu.acm.org/data/`:

| File | Contents | Used by |
|---|---|---|
| `courses.json` | Every approved course, with `resourceCount` (its approved files) | Home, search, Courses, Saved, share form |
| `files.json` | Every public file in a compact form (`id, code, title, type, year, semester, url, name, size, downloads, helpful, added, tags`; about 200 bytes each) | Home's lists, search, suggestions, Saved's "N new" |
| `course/<CODE>.json` | `{ course, resources, generated }` for one course (`CODE` without spaces) | The course page |

## When it's rebuilt

- After every successful admin write. A middleware on `/api/admin` calls `scheduleRebuild()`, which runs 300 ms
  after the last change, so a burst of approvals becomes one rebuild.
- Hourly, by cron (`cron.js hourly`). This also picks up download and helpful counts, which are written to the
  database without a rebuild.
- On every deploy.

## How it's built

1. `syncFileVisibility()`: make the disk match the database (below).
2. Read approved courses and approved files.
3. Keep only files whose course is live, so a file approved before its course never links to a missing page.
4. Write `courses.json`, `files.json` and one `course/<CODE>.json` per course. Codes that aren't
   `[A-Z0-9-]+` are skipped, so a code can never become a path.
5. Delete `course/*.json` files for courses that are gone (only `.json` files are touched).

Each file is written to a temp name of its own (`<file>.<pid>.<time>.tmp`) and renamed into place, which is
atomic. Two rebuilds at once (an admin change and the hourly job) can't publish each other's half-written
file.

`generated` (a timestamp) in each course file tells a device whether its own helpful vote is already counted;
see [06](06-file-actions.md).

## Which files are public

An uploaded file lives in one of two folders, by its status:

| Status | Folder | Reachable |
|---|---|---|
| approved | `FILES_DIR/<id>/<name>` (`~/masdar.qu.acm.org/files/`) | Publicly, at `/files/<id>/<name>` |
| anything else | `INCOMING_DIR/done/<id>/<name>` | Only through the signed-in `/api/admin/files/:id/raw` |

`syncFileVisibility()` reads every local `file_url` and its status, and moves folders (a rename on the same disk,
so it's instant) until each one is where its status says. Approving, editing a file back to pending, or holding
an imported file for privacy all take effect at the next rebuild, which an admin change triggers within a
second. `localPath(url)` finds a file in either folder; `deleteFile(url)` removes both.

`files/.htaccess` makes uploads non-executable (no PHP, CGI, HTML, SVG or JS) and serves them with
`Cache-Control: immutable` and `nosniff`. Every upload has its own random folder, so a URL never changes
content.

## Tested

`test/moderation.test.js`: files are public exactly when approved (private → public → private).
