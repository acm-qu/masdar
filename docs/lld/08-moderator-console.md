# 08 · Moderator console

**Files:** `public/frontend/admin.html`, `js/admin/app.js`, `css/admin.css`, `public/routes/adminRoute.js`,
`public/routes/authRoute.js`, `public/middleware/jwtMiddleware.js`, `public/services/adminService.js`.

A separate small app at `/admin` (English only), built on the site's tokens, components, sheets and dropdowns.
LiteSpeed serves `admin.html` for `/login`, `/admin` and `/admin/*`. The app shows its own sign-in whenever an API
call answers 401.

## Sign-in

`POST /api/auth/login { password }` (10 per 15 minutes per IP):

- compares SHA-256 digests with `crypto.timingSafeEqual`;
- sets an httpOnly, SameSite=strict, Secure cookie holding a JWT for 30 days;
- never returns the token in the body.

`jwtMiddleware` protects every `/api/admin` route. Changing `JWT_SECRET` signs everyone out.
`POST /api/auth/logout` clears the cookie.

## Endpoints (`/api/admin`)

| Endpoint | Purpose |
|---|---|
| `GET /me` | 200 when signed in |
| `GET /stats` | Counts to review, open and copyright reports, live files and courses, downloads, storage, oldest items, live files by type, recent declines |
| `GET /queue` | Pending files (with course status), pending courses (with files waiting), open reports; oldest first |
| `GET /files?q=&status=&type=`, `GET /files/:id` | Files of any status; `q` matches title, code (with or without the space) or a tag |
| `GET /files/:id/raw` | The uploaded file itself, public or private, `Cache-Control: private, no-store` |
| `POST /files/:id/approve { withCourse }` | Approve; `withCourse` also approves its pending course |
| `POST /files/:id/decline`, `POST /courses/:id/decline` `{ reason, note }` | Log the reason in `declines`, delete the item and its upload |
| `GET /course-list?q=&status=` | Courses with total and pending file counts |
| `POST /courses`, `PUT /courses/:id`, `PUT /courses/:id/approve`, `DELETE /courses/:id` | Add, edit, approve, delete |
| `PUT /resources/:id`, `DELETE /resources/:id` | Edit (whitelisted fields), delete (with its upload; its reports cascade) |
| `GET /reports`, `POST /reports/:id/dismiss` | Reports |

Every successful write schedules a catalogue rebuild, which also syncs which files are public.

## Rules

- **Approving a file:** only with a live course. If the course is still pending, it's "Approve both"
  (`withCourse`). If the course is missing, it's refused with an explanation. `PUT /resources/:id` with
  `status=approved` follows the same rule.
- **Declining a course:** also declines the files waiting on it, logging each with the same reason.
- **Renaming a course code:** moves its files to the new code.
- **Deleting a course:** refused while it still has files.

Without these rules a file could look "live" in the console but never appear on the site.

## Screens

- **Overview:** the stats cards, the oldest in the queue, live files by type, recently declined.
- **Review:**
  - Files, Courses and Reports tabs, and "Review the oldest".
  - **One file:** editable title, type, year, semester, code, description and tags; "Open the file to check it"
    (through `/raw`, so private files open); Decline (a reason plus an optional note) and Approve or Approve
    both. After each decision the next item opens.
  - **One course:** edit, Approve, or Decline, with a warning about the files waiting on it.
  - **Reports:** open the file, edit it, remove it (closes its reports), or dismiss.
- **Courses and Files tables:**
  - search and filters kept in the URL (typing doesn't lose focus);
  - edit in a sheet;
  - delete with confirmation;
  - Add a course goes live at once; Add a file opens the public form.
- **Phones:** a bottom tab bar, tables become stacked rows, and the approve/decline bar stays in reach.

Everything is rendered with the escaping `html` helper. A submitted `<img onerror>`, `<script>` or markup in tags
shows as text (checked).

## Tested

`test/moderation.test.js`: approve only with a live course, approve both, rename moves files, the decline cascade
and logging, visibility follows status.
