import { query, run, normCode, normalize, likeTerm, buildSet } from './pgService.js';

// Column aliases keep the JSON shape the frontend already reads (_id, camelCase).
const COLS = `id AS "_id", course_code AS "courseCode", title, type, description, year, semester,
  file_url AS "fileUrl", file_name AS "fileName", file_size AS "fileSize", upload_date AS "uploadDate",
  downloads, helpful, tags, status`;

const APPROVED = `status = 'approved'`;

const EDITABLE = {
  courseCode: 'course_code', title: 'title', type: 'type', description: 'description', year: 'year',
  semester: 'semester', fileUrl: 'file_url', fileName: 'file_name', fileSize: 'file_size', tags: 'tags', status: 'status',
};

const one = (rows) => rows[0] || null;
const toInt = (v) => (v === undefined || v === null || v === '' || isNaN(parseInt(v)) ? null : parseInt(v));
export const capLimit = (v, def = 10) => Math.min(Math.max(parseInt(v) || def, 1), 50);

export function fetchAllResources() {
  return query(`SELECT ${COLS} FROM resources WHERE ${APPROVED} ORDER BY upload_date DESC`);
}

export async function fetchResourceById(resourceId) {
  return one(await query(`SELECT ${COLS} FROM resources WHERE id = $1`, [resourceId]));
}

// "CMPS 151" and "CMPS151" match the same course
export function fetchResourcesByCourseCode(courseCode) {
  return query(
    `SELECT ${COLS} FROM resources WHERE ${normCode('course_code')} = $1 AND ${APPROVED} ORDER BY upload_date DESC`,
    [normalize(courseCode)]
  );
}

export function fetchResourcesByCourseAndType(courseCode, type) {
  return query(
    `SELECT ${COLS} FROM resources WHERE ${normCode('course_code')} = $1 AND type = $2 AND ${APPROVED} ORDER BY upload_date DESC`,
    [normalize(courseCode), type]
  );
}

export function fetchResourcesByType(type) {
  return query(`SELECT ${COLS} FROM resources WHERE type = $1 AND ${APPROVED} ORDER BY upload_date DESC`, [type]);
}

export function fetchResourcesBySemester(semester) {
  return query(`SELECT ${COLS} FROM resources WHERE semester = $1 AND ${APPROVED} ORDER BY upload_date DESC`, [semester]);
}

export function fetchResourcesByTag(tag) {
  return query(`SELECT ${COLS} FROM resources WHERE $1 = ANY(tags) AND ${APPROVED} ORDER BY upload_date DESC`, [tag]);
}

export async function addResource(resourceData) {
  return one(await query(
    `INSERT INTO resources (course_code, title, type, description, year, semester, file_url, file_name, file_size, tags, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING ${COLS}`,
    [resourceData.courseCode, resourceData.title, resourceData.type, resourceData.description || null,
      toInt(resourceData.year), resourceData.semester || null, resourceData.fileUrl, resourceData.fileName || null,
      toInt(resourceData.fileSize), resourceData.tags || [], resourceData.status || 'pending']
  ));
}

// Only whitelisted fields can be changed; returns true if the resource exists.
export async function updateResource(resourceId, updateData) {
  const data = { ...updateData };
  if (data.year !== undefined) data.year = toInt(data.year);
  if (data.fileSize !== undefined) data.fileSize = toInt(data.fileSize);
  const { sql, values } = buildSet(data, EDITABLE);
  if (!sql) return (await run('SELECT 1 FROM resources WHERE id = $1', [resourceId])) > 0;
  return (await run(`UPDATE resources SET ${sql} WHERE id = $1`, [resourceId, ...values])) > 0;
}

// Returns the deleted row (so the caller can remove its file), or null.
export async function deleteResource(resourceId) {
  return one(await query(`DELETE FROM resources WHERE id = $1 RETURNING ${COLS}`, [resourceId]));
}

export async function incrementDownloadCount(resourceId) {
  return (await run(`UPDATE resources SET downloads = downloads + 1 WHERE id = $1 AND ${APPROVED}`, [resourceId])) > 0;
}

// Helpful counter: +1 or -1 (never below zero). Returns the new count, or null if the file
// isn't public.
export async function changeHelpful(resourceId, delta) {
  const row = (await query(
    `UPDATE resources SET helpful = GREATEST(0, helpful + $2) WHERE id = $1 AND ${APPROVED} RETURNING helpful`,
    [resourceId, delta > 0 ? 1 : -1]
  ))[0];
  return row ? row.helpful : null;
}

export const REPORT_REASONS = ['wrong-course', 'broken', 'copyright', 'other'];

// Returns true if the report was stored (the file exists and is public).
export async function addReport(resourceId, reason, note) {
  return (await run(
    `INSERT INTO reports (resource_id, reason, note)
     SELECT id, $2, $3 FROM resources WHERE id = $1 AND ${APPROVED}`,
    [resourceId, reason, note || null]
  )) > 0;
}

export function searchResources(searchTerm) {
  return query(
    `SELECT ${COLS} FROM resources WHERE ${APPROVED} AND (title ILIKE $1 OR description ILIKE $1)
     ORDER BY upload_date DESC LIMIT 100`,
    [likeTerm(searchTerm)]
  );
}

export function getMostDownloadedResources(limit = 10) {
  return query(`SELECT ${COLS} FROM resources WHERE ${APPROVED} ORDER BY downloads DESC LIMIT $1`, [capLimit(limit)]);
}

export function getRecentResources(limit = 10) {
  return query(`SELECT ${COLS} FROM resources WHERE ${APPROVED} ORDER BY upload_date DESC LIMIT $1`, [capLimit(limit)]);
}

export async function getResourceCountByCourse(courseCode) {
  return (await query(
    `SELECT count(*)::int AS n FROM resources WHERE ${normCode('course_code')} = $1 AND ${APPROVED}`,
    [normalize(courseCode)]
  ))[0].n;
}

export async function getUniqueResourceTypes() {
  return (await query(`SELECT DISTINCT type FROM resources WHERE ${APPROVED} ORDER BY 1`)).map((r) => r.type);
}

export async function getAllTags() {
  return (await query(`SELECT DISTINCT unnest(tags) AS tag FROM resources WHERE ${APPROVED} ORDER BY 1`)).map((r) => r.tag);
}

export async function addTagToResource(resourceId, tag) {
  return (await run(
    `UPDATE resources SET tags = CASE WHEN $2 = ANY(tags) THEN tags ELSE array_append(tags, $2) END WHERE id = $1`,
    [resourceId, tag]
  )) > 0;
}

export async function removeTagFromResource(resourceId, tag) {
  return (await run(`UPDATE resources SET tags = array_remove(tags, $2) WHERE id = $1`, [resourceId, tag])) > 0;
}

export function fetchPendingResources() {
  return query(`SELECT ${COLS} FROM resources WHERE status = 'pending' ORDER BY upload_date`);
}

export async function approveResource(resourceId) {
  return one(await query(`UPDATE resources SET status = 'approved' WHERE id = $1 RETURNING ${COLS}`, [resourceId]));
}

// Reject = delete; returns the deleted row or null
export function rejectResource(resourceId) {
  return deleteResource(resourceId);
}
