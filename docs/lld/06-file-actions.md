# 06 · File actions

**Files:** `js/actions.js`, `js/api.js`, `js/data.js` (`countDownload`), `js/store.js`,
`public/routes/resourcesRoute.js`, `public/services/resourcesDbService.js`.

## Download counting

Downloads are plain links to `/files/<id>/<name>` served by LiteSpeed (`download` attribute for our files,
`target=_blank` for external links). A delegated click on `[data-download]` sends `navigator.sendBeacon` to
`POST /api/resources/:id/download`, which survives the page navigating away and never delays the download. The
server adds one to approved files only (600 per hour per IP). Counts reach the public JSON at the next hourly
rebuild.

## Helpful votes

`POST /api/resources/:id/helpful { on: boolean, device }`. The rate limit is 600 per hour per IP, since campus
Wi-Fi is one IP.

**Server (`changeHelpful`):**

1. Only approved files (404 otherwise).
2. `on`:
   - if this network already gave the file 50 votes (`VOTES_PER_NETWORK`), nothing changes;
   - otherwise insert `(resource_id, device, ip_hash)` with `ON CONFLICT DO NOTHING`.
3. Off: delete this device's row.
4. Change the counter only when a row was actually inserted or deleted (`GREATEST(0, …)`), and return the count.

`ip_hash` is an HMAC of the IP with the server secret, so networks can be capped without storing addresses.
`device` is a random id kept in the browser (`store.deviceId()`), validated as `[A-Za-z0-9-]{8,64}`.

**Client:**

- `toggleHelpful` flips the device's vote and updates every control for that file at once, then calls the API.
  On failure it reverts and shows a toast.
- The count shown is the static count plus the device's own change not yet counted. Each vote records the
  `generated` time of the data it was made against. Once newer data arrives, the pending change is assumed
  counted (`store.helpfulState`), so the number is right before and after the hourly rebuild.

## Share

A sheet with a two-line message: English and Arabic, each naming the semester in its own language, plus the course
link.

| Button | What it does |
|---|---|
| Share to WhatsApp | Opens `wa.me/?text=` with the message |
| Copy link | Copies the course link (clipboard API) |
| More options | `navigator.share`, where available |

Shared links are always the course page, never a file URL, so they keep working when files change.

## Report

`POST /api/resources/:id/report { reason, note? }`.

- `reason` is one of `wrong-course`, `broken`, `copyright`, `other`, and nothing is preselected in the sheet.
- The note is at most 500 characters, with control characters stripped.
- 20 per hour per IP, approved files only.
- Errors come back with a code the client translates (`bad_reason`, `note_too_long`, `not_found`).
- Reports land in the console's queue; see [08](08-moderator-console.md).

## Tested

`test/frontend.test.js` (vote reconciliation on the device) and `test/moderation.test.js` (one vote per device;
on, then again, then another device, then off).
