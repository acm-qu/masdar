# 04 · Search and filters

**Files:** `js/views/search.js` (matching and the search page), `js/typeahead.js` (results under a field),
`js/collegePicker.js` (college and major filter), `js/data.js` (`catalogue`).

All searching happens in the browser on `courses.json` and `files.json` (see [02](02-static-catalogue.md));
there is no search API.

## Matching and ranking: `findMatches(q, courses, files, byCode, limits)`

- **Folding:** lower-case and accents removed. "cmps251" is also split into "cmps" + "251" so it matches titles
  that write the code with a space.
- **Courses:** a query that is a prefix of the normalised code wins (100 minus the length difference).
  Otherwise every word must appear in the code or name (40, +10 if the name starts with the first word, plus up
  to 9 for the file count).
- **Files:** every word must appear in the code, title, type (both languages), year, tags or course name. The
  score adds 30 for a code-prefix match, 20 if the title starts with a word, 10 if it contains one, plus up to
  8 for downloads (log scale).
- **Limits:** 8 courses and 40 files on the search page; 4 and 5 under a field.
- **Highlighting:** `highlight(text, tokens)` wraps matches in `<mark>` with the text escaped piece by piece.

## Results as you type: `typeahead.js`

Attached by delegation to every `[data-search-form] input[name="q"]` (Home's field and the top bar's). From
the first keystroke a panel under the field shows courses and files, plus "See all results for "…"", which
opens `/search?q=`. It's an ARIA combobox: the input has `role=combobox`, `aria-expanded` and
`aria-activedescendant`, and the panel is a `listbox`.

| Key | Effect |
|---|---|
| Arrow down / up | Move through the results |
| Enter | Open the highlighted result; with none highlighted, the form submits and opens the full results |
| Escape, or focus leaving the form | Close |

A sequence number drops results from older keystrokes that arrive late.

## The search page: `/search`

- A live field with Clear and Cancel; the results update the URL with `replaceState`.
- An empty query shows a hint and the courses with the most files.
- `?sort=downloads` lists every file by downloads (Home's "See all").
- No match suggests sharing a file for that code or requesting the course.
- On phones the field sits where the bottom search bar was.

## College and major filter: `collegePicker.js`

Under Home's search field:

- A **college** dropdown with an icon per college, listing colleges that have files.
- Once a college is chosen, a **major** dropdown listing that college's departments with files.

Both are custom select-only comboboxes, remembered on the device (`store.getCollege/getMajor`). Changing the
college resets the major. A remembered college or major that no longer has files counts as "all".

`catalogue(college, major)` narrows courses by college and department, and files by their course. It feeds:

- Home's two lists (re-rendered in place when the filter changes);
- the suggestions under every search field;
- the search page, which then says "Showing <college or major> only" with **Show all colleges**, which clears
  both.

## Tested

Checked in the browser only (code with and without the space, no match, filters narrowing the suggestions and
the search page). There is no unit test for `findMatches` yet; it's a pure function, so one would be cheap to add.
