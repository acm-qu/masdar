# 01 · Data model

**Files:** `scripts/schema.sql`, `public/services/pgService.js`, `coursesDbService.js`, `resourcesDbService.js`,
`adminService.js`.

PostgreSQL 9.6 (cPanel). Every id is a 24-character hex string generated in SQL
(`substr(md5(random()::text || clock_timestamp()::text), 1, 24)`), so the API keeps the `_id` shape the frontend
has always used. The schema only uses `CREATE … IF NOT EXISTS` and `ADD COLUMN IF NOT EXISTS`, so applying it
again is a no-op. `deploy.sh` applies it on every deploy, before the new code starts.

## Tables

| Table | Columns that matter | Notes |
|---|---|---|
| `courses` | `course_code`, `course_name`, `college`, `department`, `status`, `created_at` | `college` and `department` use the English names in `js/qu.js`. `created_at` orders the review queue. |
| `resources` | `course_code`, `title`, `type`, `year`, `semester`, `file_url`, `file_name`, `file_size`, `upload_date`, `downloads`, `helpful`, `tags text[]`, `description`, `status` | One row per shared file or link. `file_url` is always the public address (`/files/<id>/<name>`) or an external `https://` link. |
| `reports` | `resource_id → resources ON DELETE CASCADE`, `reason`, `note`, `status` (`open`/`dismissed`), `created_at` | Deleting a file closes its reports. |
| `declines` | `kind` (`file`/`course`), `course_code`, `title`, `reason`, `note`, `created_at` | Declined items are deleted; this keeps why. |
| `helpful_votes` | `resource_id → resources ON DELETE CASCADE`, `device`, `ip_hash`, primary key (`resource_id`, `device`) | One vote per device and file; see [06](06-file-actions.md). |

## Status

`courses.status` and `resources.status` are `pending` or `approved`. Rejecting deletes the row, so there is no
"declined" status. A file is public only when it is `approved` **and** its course is `approved`; see
[02](02-static-catalogue.md). Allowed values elsewhere:

- `type`: `exam`, `lecture-notes`, `assignment`, `solution`, `other`
- `semester`: `Fall`, `Spring`, `Summer`, or NULL
- report `reason`: `wrong-course`, `broken`, `copyright`, `other`
- decline `reason`: `duplicate`, `wrong-course`, `not-material`, `copyright`, `other`

## Course codes

Codes are stored as typed (`"CMPS 251"`) and always compared normalised: `upper(replace(code, ' ', ''))`.
Expression indexes on both tables match that (`courses_code_norm` is unique, so "CMPS251" and "CMPS 251" can't
both exist). `pgService.normCode(col)` builds the SQL side and `normalize(code)` the JavaScript side. Files point
at their course by code, so renaming a course also rewrites its files' `course_code`
(`coursesDbService.updateCourse`).

## Safe SQL

All queries are parameterised. `buildSet(data, whitelist)` builds `UPDATE … SET` from a whitelist of editable
fields, so a request can't write columns it shouldn't. `likeTerm()` escapes `%` and `_` in search text.

## Tested

`test/moderation.test.js` (against a test database) covers the rename cascade, the decline cascade and logging,
and helpful votes. `test/uploads.test.js` covers `buildSet`, `likeTerm` and `normalize`.
