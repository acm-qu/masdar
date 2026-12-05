// One-off: import the old site's R2 files (staged by scripts/r2-prepare.py) into PostgreSQL.
//   node --env-file=<shared/.env> scripts/import-r2.js <manifest.json> [--check]
// Files must already be at FILES_DIR/<id>/<fileName> with the manifest's size; rows whose file
// is missing or differs are skipped. Idempotent: existing courses (same id or same normalized
// code) and resources (same id) are left untouched. --check validates files without writing.
import { readFile, stat } from 'fs/promises';
import path from 'path';
import { query, closePool } from '../public/services/pgService.js';

const [manifestPath, flag] = process.argv.slice(2);
const check = flag === '--check';
const { courses, resources } = JSON.parse(await readFile(manifestPath, 'utf8'));
const ID = /^[0-9a-f]{24}$/;

async function fileOk(r) {
  if (!ID.test(r.id) || r.fileName.includes('/') || r.fileName.startsWith('.')) return 'bad id or file name';
  if (r.fileUrl !== `/files/${r.id}/${r.fileName}`) return 'fileUrl does not match id/fileName';
  const s = await stat(path.join(process.env.FILES_DIR, r.id, r.fileName)).catch(() => null);
  if (!s) return 'file missing';
  return s.size === r.fileSize ? null : `size ${s.size} != ${r.fileSize}`;
}

let added = { courses: 0, resources: 0 };
let problems = 0;
const ready = [];
for (const r of resources) {
  const problem = await fileOk(r);
  if (problem) {
    problems++;
    console.error(`skip ${r.id} (${r.r2Key}): ${problem}`);
  } else ready.push(r);
}

if (!check) {
  const needed = new Set(ready.map((r) => r.courseCode));
  for (const c of courses.filter((c) => needed.has(c.courseCode))) {
    added.courses += (await query(
      `INSERT INTO courses (id, course_code, course_name, college, department, status)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING RETURNING id`,
      [c.id, c.courseCode, c.courseName, c.college, c.department, c.status]
    )).length;
  }
  for (const r of ready) {
    added.resources += (await query(
      `INSERT INTO resources (id, course_code, title, type, description, year, file_url, file_name, file_size,
         upload_date, downloads, tags, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, $11, $12) ON CONFLICT DO NOTHING RETURNING id`,
      [r.id, r.courseCode, r.title, r.type, r.description, r.year, r.fileUrl, r.fileName, r.fileSize,
        r.uploadDate, r.tags, r.status]
    )).length;
  }
}
console.log(`${check ? 'checked' : 'imported'}: ${ready.length}/${resources.length} files ok, ` +
  `${added.courses} courses and ${added.resources} resources added, ${problems} problems`);
await closePool();
if (problems) process.exitCode = 1;
