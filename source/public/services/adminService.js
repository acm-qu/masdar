import { query, run, normCode, normalize, likeTerm } from './pgService.js';
import { deleteFile } from './localFileService.js';

// Queries for the moderator console: everything regardless of status, the review queue,
// reports, declines and the overview numbers. Public pages never use these.

const FILE_COLS = `r.id AS "_id", r.course_code AS "courseCode", r.title, r.type, r.description, r.year, r.semester,
  r.file_url AS "fileUrl", r.file_name AS "fileName", r.file_size AS "fileSize", r.upload_date AS "uploadDate",
  r.downloads, r.helpful, r.tags, r.status,
  c.id AS "courseId", c.course_name AS "courseName", c.status AS "courseStatus",
  c.college, c.department`;
const FILE_FROM = `resources r LEFT JOIN courses c ON ${normCode('c.course_code')} = ${normCode('r.course_code')}`;

const COURSE_COLS = `c.id AS "_id", c.course_code AS "courseCode", c.course_name AS "courseName", c.college,
  c.department, c.status, c.created_at AS "createdAt",
  (SELECT count(*)::int FROM resources r WHERE ${normCode('r.course_code')} = ${normCode('c.course_code')}) AS "files",
  (SELECT count(*)::int FROM resources r WHERE ${normCode('r.course_code')} = ${normCode('c.course_code')}
     AND r.status = 'pending') AS "pendingFiles"`;

export const REASONS = ['duplicate', 'wrong-course', 'not-material', 'copyright', 'other'];

// Files, filtered. q matches title, course code (with or without the space) or a tag.
export function listFiles({ q = '', status = '', type = '', limit = 200 } = {}) {
  const where = [];
  const params = [];
  if (q) {
    params.push(likeTerm(q), likeTerm(normalize(q)), String(q).trim().toLowerCase());
    where.push(`(r.title ILIKE $${params.length - 2} OR ${normCode('r.course_code')} LIKE $${params.length - 1}
      OR $${params.length} = ANY (SELECT lower(t) FROM unnest(r.tags) t))`);
  }
  if (status) { params.push(status); where.push(`r.status = $${params.length}`); }
  if (type) { params.push(type); where.push(`r.type = $${params.length}`); }
  params.push(Math.min(Number(limit) || 200, 500));
  return query(`SELECT ${FILE_COLS} FROM ${FILE_FROM} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY r.upload_date DESC LIMIT $${params.length}`, params);
}

export async function getFile(id) {
  return (await query(`SELECT ${FILE_COLS} FROM ${FILE_FROM} WHERE r.id = $1`, [id]))[0] || null;
}

export function listCourses({ q = '', status = '' } = {}) {
  const where = [];
  const params = [];
  if (q) {
    params.push(likeTerm(q), likeTerm(normalize(q)));
    where.push(`(c.course_name ILIKE $1 OR ${normCode('c.course_code')} LIKE $2)`);
  }
  if (status) { params.push(status); where.push(`c.status = $${params.length}`); }
  return query(`SELECT ${COURSE_COLS} FROM courses c ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY c.course_code LIMIT 1000`, params);
}

export async function getCourse(id) {
  return (await query(`SELECT ${COURSE_COLS} FROM courses c WHERE c.id = $1`, [id]))[0] || null;
}

// The review queue, oldest first.
export async function queue() {
  const [files, courses, reports] = await Promise.all([
    query(`SELECT ${FILE_COLS} FROM ${FILE_FROM} WHERE r.status = 'pending' ORDER BY r.upload_date`),
    query(`SELECT ${COURSE_COLS} FROM courses c WHERE c.status = 'pending' ORDER BY c.created_at`),
    listReports('open'),
  ]);
  return { files, courses, reports };
}

export function listReports(status = 'open') {
  return query(`SELECT p.id AS "_id", p.reason, p.note, p.status, p.created_at AS "createdAt",
      r.id AS "fileId", r.title, r.type, r.course_code AS "courseCode", r.file_url AS "fileUrl", r.status AS "fileStatus",
      (SELECT count(*)::int FROM reports o WHERE o.resource_id = r.id AND o.status = 'open') AS "openOnFile"
    FROM reports p JOIN resources r ON r.id = p.resource_id
    WHERE p.status = $1 ORDER BY p.created_at`, [status]);
}

export async function closeReport(id) {
  return (await run(`UPDATE reports SET status = 'dismissed' WHERE id = $1 AND status = 'open'`, [id])) > 0;
}

// Approve a file; with withCourse, its course (if still pending) goes live with it.
// A file only goes live with a live course: anything else would be "approved" yet hidden from
// the public data. Returns { error } when that isn't possible.
export async function approveFile(id, { withCourse = false } = {}) {
  const f = await getFile(id);
  if (!f) return null;
  if (!f.courseId) return { error: `${f.courseCode} is not on Masdar. Fix the course code or decline the file.` };
  if (f.courseStatus !== 'approved' && !withCourse) return { error: `${f.courseCode} is still in review. Approve it with the file ("Approve both").` };
  if (withCourse && f.courseStatus === 'pending') {
    await run(`UPDATE courses SET status = 'approved' WHERE id = $1`, [f.courseId]);
  }
  await run(`UPDATE resources SET status = 'approved' WHERE id = $1`, [id]);
  return getFile(id);
}

async function logDecline(kind, courseCode, title, reason, note) {
  await run(`INSERT INTO declines (kind, course_code, title, reason, note) VALUES ($1, $2, $3, $4, $5)`,
    [kind, courseCode, title, reason, note || null]);
}

// Decline = keep the reason, delete the item and its upload.
export async function declineFile(id, reason, note) {
  const f = (await query(`DELETE FROM resources WHERE id = $1 RETURNING course_code, title, file_url`, [id]))[0];
  if (!f) return false;
  await logDecline('file', f.course_code, f.title, reason, note);
  await deleteFile(f.file_url);
  return true;
}

// Declining a course also declines the files that were waiting on it (or approved before it).
export async function declineCourse(id, reason, note) {
  const c = (await query(`DELETE FROM courses WHERE id = $1 AND status = 'pending'
    RETURNING course_code, course_name`, [id]))[0];
  if (!c) return null;
  await logDecline('course', c.course_code, c.course_name, reason, note);
  const files = await query(`DELETE FROM resources WHERE ${normCode('course_code')} = $1 RETURNING title, file_url`,
    [normalize(c.course_code)]);
  for (const f of files) {
    await logDecline('file', c.course_code, f.title, reason, note);
    await deleteFile(f.file_url);
  }
  return { files: files.length };
}

export function recentDeclines(limit = 10) {
  return query(`SELECT kind, course_code AS "courseCode", title, reason, note, created_at AS "createdAt"
    FROM declines ORDER BY created_at DESC LIMIT $1`, [limit]);
}

// Whether a file may be marked approved by an edit (its course must be live).
export async function courseIsLive(courseCode) {
  return (await run(`SELECT 1 FROM courses WHERE ${normCode('course_code')} = $1 AND status = 'approved'`,
    [normalize(courseCode)])) > 0;
}

export async function courseFileCount(courseId) {
  return (await query(`SELECT count(*)::int AS n FROM resources r JOIN courses c ON c.id = $1
    AND ${normCode('r.course_code')} = ${normCode('c.course_code')}`, [courseId]))[0].n;
}

export async function stats() {
  const [row] = await query(`SELECT
      (SELECT count(*)::int FROM resources WHERE status = 'pending') AS "pendingFiles",
      (SELECT min(upload_date) FROM resources WHERE status = 'pending') AS "oldestFile",
      (SELECT count(*)::int FROM courses WHERE status = 'pending') AS "pendingCourses",
      (SELECT count(*)::int FROM reports WHERE status = 'open') AS "openReports",
      (SELECT count(*)::int FROM reports WHERE status = 'open' AND reason = 'copyright') AS "copyrightReports",
      (SELECT count(*)::int FROM resources WHERE status = 'approved') AS "liveFiles",
      (SELECT count(*)::int FROM courses WHERE status = 'approved') AS "liveCourses",
      (SELECT coalesce(sum(downloads), 0)::bigint FROM resources) AS "downloads",
      (SELECT coalesce(sum(file_size), 0)::bigint FROM resources WHERE file_url LIKE '/files/%') AS "storage"`);
  const byType = await query(`SELECT type, count(*)::int AS n FROM resources WHERE status = 'approved'
    GROUP BY type ORDER BY n DESC`);
  return { ...row, downloads: Number(row.downloads), storage: Number(row.storage), byType };
}
