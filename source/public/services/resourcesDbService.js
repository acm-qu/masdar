import { query, run, buildSet } from './pgService.js';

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
// A network shared by many students (campus Wi-Fi) still gets this many votes per file.
export const VOTES_PER_NETWORK = 50;

// Helpful on/off for one device. Counts once per device and file, and at most VOTES_PER_NETWORK
// times per network and file. Returns the file's count, or null if the file isn't public.
export async function changeHelpful(resourceId, on, device, ipHash) {
  const live = (await query(`SELECT helpful FROM resources WHERE id = $1 AND ${APPROVED}`, [resourceId]))[0];
  if (!live) return null;
  let changed = 0;
  if (on) {
    const [{ n }] = await query(`SELECT count(*)::int AS n FROM helpful_votes WHERE resource_id = $1 AND ip_hash = $2`, [resourceId, ipHash]);
    if (n < VOTES_PER_NETWORK) {
      changed = await run(`INSERT INTO helpful_votes (resource_id, device, ip_hash) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [resourceId, device, ipHash]);
    }
  } else {
    changed = -(await run(`DELETE FROM helpful_votes WHERE resource_id = $1 AND device = $2`, [resourceId, device]));
  }
  if (!changed) return live.helpful;
  return (await query(`UPDATE resources SET helpful = GREATEST(0, helpful + $2) WHERE id = $1 RETURNING helpful`,
    [resourceId, changed]))[0].helpful;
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

