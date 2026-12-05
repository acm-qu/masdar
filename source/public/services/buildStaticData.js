import { writeFile, rename, mkdir, readdir, rm } from 'fs/promises';
import path from 'path';
import { fetchAllCourses } from './coursesDbService.js';
import { fetchAllResources } from './resourcesDbService.js';
import { normalize } from './pgService.js';

// Writes the public catalogue as static JSON so LiteSpeed serves every student read
// without running Node or touching PostgreSQL:
//   data/courses.json        approved courses (with resourceCount)
//   data/course/<CODE>.json  { course, resources } for one course, CODE = "CMPS151"
async function writeJson(file, value) {
  await writeFile(file + '.tmp', JSON.stringify(value));
  await rename(file + '.tmp', file); // atomic swap: readers never see half a file
}

export async function buildStaticData(dataDir = process.env.DATA_DIR) {
  if (!dataDir) return;
  const courseDir = path.join(dataDir, 'course');
  await mkdir(courseDir, { recursive: true });

  const [courses, resources] = await Promise.all([fetchAllCourses(), fetchAllResources()]);
  const byCode = new Map();
  for (const r of resources) {
    const code = normalize(r.courseCode);
    if (!byCode.has(code)) byCode.set(code, []);
    byCode.get(code).push(r);
  }

  await writeJson(path.join(dataDir, 'courses.json'), courses);
  const written = new Set();
  for (const course of courses) {
    const code = normalize(course.courseCode);
    if (!/^[A-Z0-9-]+$/.test(code)) continue; // never let a code become a path
    await writeJson(path.join(courseDir, `${code}.json`), { course, resources: byCode.get(code) || [] });
    written.add(`${code}.json`);
  }
  // Remove files for courses that were deleted or unapproved
  for (const f of await readdir(courseDir)) {
    if (!written.has(f)) await rm(path.join(courseDir, f), { force: true });
  }
}

// Admin actions come in bursts; coalesce them into one rebuild shortly after.
let timer;
export function scheduleRebuild() {
  clearTimeout(timer);
  timer = setTimeout(() => buildStaticData().catch((e) => console.error('Static data rebuild failed:', e.message)), 300);
}
