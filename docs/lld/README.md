# Low-level design

One document per feature area. Each covers the files involved, the data and endpoints, the flow step by step,
the rules and edge cases, and how it's tested. Paths are relative to `source/`.

| # | Area | What it covers |
|---|---|---|
| 01 | [Data model](01-data-model.md) | Tables, statuses, ids, course-code matching, schema changes |
| 02 | [Static catalogue](02-static-catalogue.md) | The JSON students read, when and how it's rebuilt, which files are public |
| 03 | [Frontend shell](03-frontend-shell.md) | Routing, views, page swaps, skeletons, escaping, languages, themes, motion, dropdowns |
| 04 | [Search and filters](04-search-and-filters.md) | Matching and ranking, results as you type, the search page, the college and major filter |
| 05 | [Browsing courses](05-browsing-courses.md) | Home's lists, the Courses tree, the course page, Saved and "N new" |
| 06 | [File actions](06-file-actions.md) | Download counting, helpful votes, share, report |
| 07 | [Sharing files and requesting courses](07-uploads-and-requests.md) | Resumable uploads, ZIP packing, submission, privacy until review, course requests |
| 08 | [Moderator console](08-moderator-console.md) | Sign-in, review queue, approve and decline with reasons, reports, tables, private file preview |
| 09 | [Operations](09-operations.md) | Deploy, cron jobs, backups, resource-manager, local development, tests |
