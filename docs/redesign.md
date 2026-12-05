# Masdar redesign

Source: the "Masdar redesign" design canvas (pages **Desktop v2**, **Tablet v2**, **Phone v2**,
**Design system**, **Admin**, and the **Engineering handoff** board). The "v1 (old Home)" pages
are superseded by v2.

## Scope of this branch (`redesign`)

- New look on every page: Paper and Night themes, Readex Pro, burgundy accent, design tokens
  copied from the handoff, light motion (fades, short staggers, wipes; fades only under
  reduced motion).
- **Arabic and English**, full right-to-left layout for Arabic (`/ar/…`).
- No ads (AdSense script, slots, `adsScript.js`, `ads.txt` removed).
- Saved courses and "new since last visit" counts on the device (localStorage).
- Share to WhatsApp (and the system share sheet / copy link).
- One search for courses and files, as a **static index** built with the catalogue.
- Archive browsing: college → department → course.
- Helpful counter and report a problem (new endpoints, rate-limited).
- Admin console redesign: overview, review queue (files, courses, reports), decline with a
  reason, files and courses tables.

Not in this branch (later): a missing course submitted together with its file, optional email
answers, installable app and offline page, server-rendered share previews, `/f/:id` downloads
(downloads stay direct `/files/…` links served by LiteSpeed, counted by a beacon).

## Routes

| Route | Page |
|---|---|
| `/` | Home: search in the centre, most downloaded, recently added |
| `/search?q=` | Search (phone screen; ⌘K overlay on desktop) |
| `/archive`, `/archive/:college`, `/archive/:college/:department` | Archive |
| `/c/:code?type=` | Course page with type tabs |
| `/saved` | Saved courses |
| `/contribute`, `/contribute/file?course=`, `/contribute/course` | Contribute |
| `/about` | About |
| `/ar/…` | Every route above in Arabic |
| `/login`, `/admin` | Admin console (English) |

Old links keep working: `/views/courseDetail.html?code=X` → `/c/X`, `/submit` →
`/contribute/file`, `/course-submit` → `/contribute/course`.

## Milestones (pushed after each)

1. Foundation: tokens, themes, language and direction, motion, app shell, Home. **Done.**
2. Course page, search, archive, saved, share, helpful, report. **Done.** Helpful
   counts in the static data refresh hourly; a device adds its own not-yet-counted vote.
3. Contribute (share a file, request a course) and About. **Done.** A file can only be
   shared for a course already on Masdar (approved or in review); adding the course in the
   same form stays with the later branch.
4. Admin console with decline reasons and the reports queue. **Done.** Sign-in stays a single
   moderator password (no accounts); the console is English only; decline reasons are kept for
   moderators until email answers arrive with the later branch.
5. Clean-up of the old frontend, accessibility pass, docs. **Done.** axe-core reports no
   violations on any page (both languages, both themes, phone/tablet/desktop, sheets, console).

Previews run locally (dev server + `postgres:9.6` container); this branch is not deployed to
masdar.qu.acm.org until it's reviewed. Before merging: one real browser upload through the new
submit page.

## Deploying (when the redesign is approved)

1. Run `source/scripts/schema.sql` on the production database **before** the new code starts.
   It adds `resources.helpful`, `courses.created_at`, and the `reports` and `declines` tables; the new code reads `helpful` in every
   resource query and the static rebuild, so the old schema would make them fail. The script
   is safe to run twice.
2. Deploy the code, then run `node scripts/cron.js hourly` once to rebuild the static data.
3. Do one real upload from a phone and from a desktop browser against production before merging.
4. Change `JWT_SECRET` on the server when deploying. Sessions are now 30 days, but sign-ins made
   before this change carry 100-year tokens that stay valid until the secret changes.
5. After deploy, open `/login`, sign in, and reload a deep link such as `/admin/files?q=cmps` to
   check the LiteSpeed rewrites for the console (so far only run on the dev server).
