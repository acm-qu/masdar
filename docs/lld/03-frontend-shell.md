# 03 · Frontend shell

**Files:** `public/frontend/index.html`, `js/main.js`, `js/router.js`, `js/shell.js`, `js/html.js`, `js/i18n.js`,
`js/store.js`, `js/motion.js`, `js/skeleton.js`, `js/dropdown.js`, `js/sheet.js`, `js/icons.js`,
`css/tokens.css`, `css/motion.css`, `css/app.css`.

Plain ES modules with no build step. `index.html` sets the theme, language and direction before the first paint
(no flash), then loads `main.js`.

## Routing

`router.js` holds the routes. Arabic is the same path under `/ar`.

| Path | View |
|---|---|
| `/` | home |
| `/search?q=&sort=` | search |
| `/archive[/college[/department]]` | archive (labelled "Courses") |
| `/c/:code` | course |
| `/saved` | saved |
| `/contribute`, `/contribute/file?course=`, `/contribute/course?code=` | contribute, submit, request |
| `/about` | about |

Old links are redirected both by LiteSpeed (`deploy/htaccess`) and by `legacyRedirect()`:
`/views/courseDetail.html?code=X`, `/submit`, `/course-submit`, `/index.html`. Internal link clicks are
intercepted and use `history.pushState`; `/api`, `/files`, `/data`, `/admin`, links with `target` and
`download` links are left to the browser.

## Views

A view module exports `render(ctx)` → `{ title, section, dock, back, content, mount }`. `content` is HTML from the
`html` tagged template, and `mount(root)` attaches behaviour once it's in the page. `main.render()`:

1. Applies the language and finds the route.
2. Same kind of page in the same language, and the view exports `patch`? Lets it swap only what changes. Used
   by the course page; see [05](05-browsing-courses.md).
3. Otherwise, after 150 ms without data, shows that page's skeleton inside that page's frame (body class, active
   tab, dock).
4. Renders: a short fade out, then a **fresh** `#view` element (so the previous page's listeners leave with it),
   staggered fade-in, focus on `#main`, `mount`.

Pages can register a leave guard (`setLeaveGuard`). Share a file uses it so leaving mid-upload asks first; the
back button is undone if the person stays.

## Skeletons

`skeleton.js` has one per page, built from the page's own layout classes so it lines up on every screen size.
It shows the static parts for real (Home's wordmark, hint, search field and list headers; page titles) and grey
shapes only for the data. Saved knows from the device how many rows there will be.

## Escaping

`html.js`: every interpolated value is escaped unless it was produced by `html` itself or wrapped in `raw()`
(icons only). Titles, names, tags and notes come from anonymous submissions, so this is the XSS boundary.
`false`, `null` and `undefined` render as nothing, so ARIA state is always written as `${String(on)}`.

## Languages, direction, numbers

`i18n.js` holds the English and Arabic dictionaries, `t(key, params)`, and Arabic plural forms (zero, one, two,
few, many, other) for files, downloads, courses, departments, results and "found it helpful". Numbers use
Western digits (`ar-u-nu-latn`). Layout uses logical CSS properties (`inset-inline`, `margin-inline`), so Arabic
mirrors without separate styles. Chevrons mirror; search, download and upload icons don't. Course codes are
`<bdi dir="ltr">` so "CMPS 251" never reverses inside Arabic text.

## Themes and motion

`tokens.css` defines Paper and Night as CSS variables; the choice is stored per device, defaulting to the
system's. Motion is opacity and transform only, at 120/200/320 ms on one easing curve. Lists stagger by 40 ms (at
most 8 items). With reduced motion it's a plain fade.

## Dropdowns

`dropdown.js` enhances every `<select>` (pages, sheets, the console) with a custom select-only combobox and
keeps the real `<select>` in the form, invisible. Form values, `required`, change listeners and code that refills
options keep working. A MutationObserver enhances new selects and re-renders options when they change. Keys:
arrows, Home/End, Enter/Space, Escape (without closing a surrounding sheet), letters jump. `select.focus()` is
forwarded to the button, so "focus the first invalid field" works. Clicks inside the list call `preventDefault`
so a wrapping `<label>` doesn't re-click the button.

## Sheets and toasts

`sheet.js` opens a `<dialog>` with `showModal()` (focus trapping, Escape and an inert background come from the
browser): a bottom sheet on phones, a centred dialog elsewhere. `toast()` is a polite status message.

## Device storage

`store.js`, under the key prefix `masdar:`, with every read and write guarded (private mode or blocked storage
just means nothing is remembered). It holds the theme, language, saved courses, seen file ids per course,
helpful votes, the device id, courses requested from this device, and the Home college and major.

## Tested

`test/frontend.test.js`: helpful-vote reconciliation, Arabic plurals, routes and old links, upload helpers, the
escaping helper, popular-course ranking. Accessibility: axe-core reports no violations on any page (both
languages, both themes, three widths, open sheets, console).
