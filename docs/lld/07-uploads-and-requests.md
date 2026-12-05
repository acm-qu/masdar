# 07 · Sharing files and requesting courses

**Files:** `js/upload.js`, `js/views/submit.js`, `js/views/request.js`, `js/views/contribute.js`,
`public/routes/uploadsRoute.js`, `public/routes/resourcesRoute.js` (`/submit`), `public/routes/coursesRoute.js`
(`/request`), `public/services/ioBudget.js`, `public/services/localFileService.js`.

## Upload protocol (resumable, 8 MB pieces)

| Step | Request | Answer |
|---|---|---|
| Start | `POST /api/uploads { fileName, size }` | `{ id, chunkSize }`; creates the empty piece file `INCOMING_DIR/<id>.part` |
| Piece | `PUT /api/uploads/:id?offset=N` (raw bytes) | `{ received }`. `409 { received }` when the offset doesn't match what the server has. `404` for an id that was never started |
| Finish | `POST /api/uploads/:id/complete { fileName }` | `{ fileUrl: /files/<id>/<name>, fileName, fileSize }`; the file moves to the **private** `INCOMING_DIR/done/<id>/<name>` |

- **Start checks:** the extension (pdf, doc, docx, ppt, pptx, zip, rar, png, jpg, jpeg) and size ≤ 1 GB
  (`MAX_UPLOAD_BYTES`). When resource-manager reports `critical` pressure, start answers 503 and the client waits
  5 s and retries.
- **Pacing:** each piece first waits for its share of the account's disk-write allowance
  (`ioBudget.take('masdar', bytes)`; see [09](09-operations.md)), then appends.
- **File names:** `safeFileName` keeps a readable ASCII name; the random folder guarantees uniqueness.
- **Rate limits:** 20 starts per hour and 3,000 pieces per hour per IP.
- **Not public yet:** the file stays private until a moderator approves the submission
  ([02](02-static-catalogue.md)).

**Client (`upload.js`):** `startUpload(file, onProgress)` begins immediately and returns `done`, `abort()` and
`complete(name)`.

- **Retries:** network errors and 5xx/429 retry the same piece with backoff (up to 30 times). 409 resumes from
  the server's size.
- **Several files or a folder:** packed into one ZIP with JSZip (loaded from cdnjs only when needed, level 6,
  folder paths kept).
- **Final name:** `CODE_YYYY-MM-DD_HH-MM-SS_resources.ext`, given at `complete`, once the course is known.

## Share a file: `/contribute/file?course=CODE`

1. **Course:** the field suggests every course, plus courses this device requested (still in review), and
   confirms the match with its name and department. An unknown code links to requesting it.
2. **File:** choosing a file starts the upload at once, so it runs while the form is filled in. The card shows
   progress, "resuming…" and errors. A link can be pasted instead.
3. **Details:** title, type (required), year (required; the current year is only a placeholder), semester,
   and an optional description and tags.
4. **Submit:** waits for the upload, completes it with the standard name, then
   `POST /api/resources/submit`.
5. **Leaving:** leaving mid-upload asks first, for links inside Masdar and for closing the tab.

**Server (`/submit`, 30 per hour per IP):**

- **Validates:** the fields are present; `type` and `semester` are allowed values; the year is between 1977
  and next year; the title is at most 200 characters; the link is ours or `https://`.
- **Course:** it must exist (approved or pending); the file is stored under that course's own code.
- **Status:** always `pending`.
- **Errors:** come back as codes the client translates.

## Request a course: `/contribute/course?code=`

College and department dropdowns (from `qu.js`), then code and name. `POST /api/courses/request`, 20 per hour
per IP:

- normalises the code (`cmps405` → `CMPS 405`) and rejects anything that isn't a course code;
- answers `409` with `course_exists` (links to the course) or `course_pending` (links to sharing a file for it,
  which the server accepts);
- otherwise creates a `pending` course.

The device remembers the request (`store.addRequested`) so the share form recognises the course right away.

## Tested

`test/uploads-route.test.js`:

- start, pieces and the 409 resume answer;
- complete lands in the private folder and nothing is public;
- an unstarted id is refused;
- wrong type and too large are refused.

`test/frontend.test.js` checks the standard name and the client-side file checks. The resume path was also
checked by restarting the server mid-upload of a 40 MB file; the stored file matched byte for byte.
