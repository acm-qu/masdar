# 05 · Browsing courses

**Files:** `js/views/home.js`, `js/views/archive.js`, `js/views/course.js`, `js/views/saved.js`, `js/qu.js`,
`js/data.js`, `js/components.js`.

## Home

- **Hero:** the wordmark, a one-line hint and a big search field (results as you type, see
  [04](04-search-and-filters.md)), then the college (and major) filter. On phones the field is centred in the
  first screen; the wordmark and hint hang 32 px above the field itself, so the filters below can wrap without
  overlap. A lattice pattern fills the space above, sized by `sizePattern()`. The bottom search bar only appears
  once the hero field has scrolled away.
- **Most downloaded:** the top 5 files by downloads.
- **Popular courses:** `data.popularCourses(files, courses, 5)`, courses by the total downloads of their files,
  then by number of files. Each row shows files and downloads and opens the course; "See all" opens Courses.
- Both lists follow the college/major filter.

## Courses (`/archive`)

`archive.group(courses)` builds college → department → courses from `courses.json`, keeping only courses with at
least one file (a course without files is found through search). College and department names come from
`qu.js` (English stored, Arabic shown). URLs use slugs (`/archive/engineering/computer-science-and-engineering`).

## Course page: `/c/:code`

`loadCourse(code)` reads `data/course/<CODE>.json`; a 404 shows "No course X on Masdar yet" with links to share a
file for it or request it.

| Width | Layout |
|---|---|
| Desktop | Three panes: colleges and departments (with Saved), the department's courses, the course |
| Tablet | Two panes |
| Phone | The course only, with a breadcrumb and a back button docked beside the search bar |

- **Files:** sorted by helpful, then year, then upload date.
- **Filters:** type tabs with counts (arrow keys move between tabs) and a year control (shown when there are 2+
  years). Both are kept in the URL (`?type=&year=`).
- **Rows:** title, type stamp, semester and year, format, size, downloads, the helpful pill, share, report and
  download. On phones the row downloads, and "⋯" opens an action sheet.
- **Actions:** Save, Share and "Add a file" (`/contribute/file?course=CODE`).
- **Names:** a course name equal to its code (imported without a real name) is treated as no name in
  `data.js`, so the code shows once and is used as the heading.

### Moving between courses: `course.patch`

When a course page is already shown in the same language, `main.js` calls `patch(ctx, root, current)`:

1. Moves the highlight in the department pane at once.
2. After 150 ms without data, shows the course column's skeleton (`skeleton.courseMain`); the panes stay.
3. Renders the new page off-screen. If the department changed, it replaces the department and colleges panes;
   otherwise it keeps them.
4. Swaps in the new course column and mounts it. Click handling lives on the column, so it leaves with it.
5. Returns `null` for anything it can't patch (e.g. a 404), and `main.js` then does a full render.

## Saved

`store.savedCodes()` lists the courses saved on this device. Opening a course records its file ids
(`store.markSeen`). Saved compares them with `files.json` to show "N new". The rows can't go stale: courses
that disappear are skipped.

## Tested

Covered by the browser checks (desktop, tablet and phone; English and Arabic; Paper and Night), the axe-core pass,
and the popular-courses unit test.
