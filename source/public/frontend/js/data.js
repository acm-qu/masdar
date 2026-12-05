// Catalogue data. All of it is static JSON written by the server's buildStaticData and served
// by LiteSpeed, so browsing never runs server code. Each file is fetched once per page load.

const cache = new Map();

function getJson(url) {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then((r) => {
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
      return r.json();
    }).catch((e) => {
      cache.delete(url); // allow a retry
      throw e;
    }));
  }
  return cache.get(url);
}

export const normCode = (code) => String(code || '').replace(/\s+/g, '').toUpperCase();
// "CMPS251" → "CMPS 251" for display.
export const prettyCode = (code) => String(code || '').toUpperCase().replace(/^([A-Z]+)\s*(\d)/, '$1 $2');

// Courses imported without a real name carry their code as the name ("CMPS360"); showing it
// would repeat the code, so such a name counts as no name.
const named = (c) => (normCode(c.courseName) === normCode(c.courseCode) ? { ...c, courseName: '' } : c);
export const loadCourses = () => getJson('/data/courses.json').then((list) => list.map(named));
export const loadFiles = () => getJson('/data/files.json');
export const loadCourse = (code) => getJson(`/data/course/${encodeURIComponent(normCode(code))}.json`)
  .then((d) => ({ ...d, course: named(d.course) }));

// The catalogue, optionally narrowed to one college and major (files take both from their course).
export async function catalogue(college = null, major = null) {
  const [courses, files] = await Promise.all([loadCourses(), loadFiles()]);
  if (!college) return { courses, files };
  const mine = courses.filter((c) => c.college === college && (!major || c.department === major));
  const codes = new Set(mine.map((c) => normCode(c.courseCode)));
  return { courses: mine, files: files.filter((f) => codes.has(normCode(f.code))) };
}

// Count a download without delaying it (survives the page navigating away).
export function countDownload(id) {
  try { navigator.sendBeacon(`/api/resources/${encodeURIComponent(id)}/download`); } catch {}
}

// Courses by how much students use them: total downloads of their files first, then how many
// files they have. Courses without files are left out.
export function popularCourses(files, courses, n = 5) {
  const stats = new Map();
  for (const f of files) {
    const k = normCode(f.code);
    const s = stats.get(k) || { downloads: 0, files: 0 };
    s.downloads += f.downloads || 0;
    s.files += 1;
    stats.set(k, s);
  }
  return courses
    .filter((c) => stats.has(normCode(c.courseCode)))
    .map((c) => ({ ...c, ...stats.get(normCode(c.courseCode)) }))
    .sort((a, b) => b.downloads - a.downloads || b.files - a.files || normCode(a.courseCode).localeCompare(normCode(b.courseCode)))
    .slice(0, n);
}
