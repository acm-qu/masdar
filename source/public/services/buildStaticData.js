import { writeFile, rename, mkdir, readdir, rm } from 'fs/promises';
import path from 'path';
import { fetchAllCourses } from './coursesDbService.js';
import { fetchAllResources } from './resourcesDbService.js';
import { normalize } from './pgService.js';
import { syncFileVisibility } from './localFileService.js';

// Writes the public catalogue as static JSON so LiteSpeed serves every student read
// without running Node or touching PostgreSQL:
//   data/courses.json        approved courses (with resourceCount)
//   data/files.json          every approved file in a compact form, for Home's lists and search
//   data/course/<CODE>.json  { course, resources } for one course, CODE = "CMPS151"
async function writeJson(file, value) {
  // A temp name of its own: two rebuilds at once (an admin change and the hourly job) must
  // never rename each other's half-written file into place.
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(value));
  await rename(tmp, file); // atomic swap: readers never see half a file
}

export async function buildStaticData(dataDir = process.env.DATA_DIR) {
  if (!dataDir) return;
  const courseDir = path.join(dataDir, 'course');
  await mkdir(courseDir, { recursive: true });

  await syncFileVisibility(); // publish newly approved files, hide anything no longer approved
  const [courses, all] = await Promise.all([fetchAllCourses(), fetchAllResources()]);
  // A file can be approved before its course (files may be shared for a course still in review);
  // it goes public only once the course does, so nothing links to a course page that isn't there.
  const live = new Set(courses.map((c) => normalize(c.courseCode)));
  const resources = all.filter((r) => live.has(normalize(r.courseCode)));
  const byCode = new Map();
  for (const r of resources) {
    const code = normalize(r.courseCode);
    if (!byCode.has(code)) byCode.set(code, []);
    byCode.get(code).push(r);
  }

  await writeJson(path.join(dataDir, 'courses.json'), courses);
  await writeJson(path.join(dataDir, 'files.json'), resources.map(fileEntry));
  const written = new Set();
  for (const course of courses) {
    const code = normalize(course.courseCode);
    if (!/^[A-Z0-9-]+$/.test(code)) continue; // never let a code become a path
    // generated: lets the device tell whether its latest helpful vote is already in the counts.
    await writeJson(path.join(courseDir, `${code}.json`), { course, resources: byCode.get(code) || [], generated: Date.now() });
    written.add(`${code}.json`);
  }
  // Remove files for courses that were deleted or unapproved
  for (const f of await readdir(courseDir)) {
    if (f.endsWith('.json') && !written.has(f)) await rm(path.join(courseDir, f), { force: true });
  }
}

// One file in files.json: short keys keep the index small (~200 bytes per file).
export function fileEntry(r) {
  return {
    id: r._id, code: r.courseCode, title: r.title, type: r.type, year: r.year, semester: r.semester,
    url: r.fileUrl, name: r.fileName, size: r.fileSize, downloads: r.downloads, helpful: r.helpful,
    added: r.uploadDate, tags: r.tags,
  };
}

// Admin actions come in bursts; coalesce them into one rebuild shortly after.
let timer;
export function scheduleRebuild() {
  clearTimeout(timer);
  timer = setTimeout(() => buildStaticData().catch((e) => console.error('Static data rebuild failed:', e.message)), 300);
}
