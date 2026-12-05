import { query, run, normCode, normalize, likeTerm, buildSet } from './pgService.js';

// Column aliases keep the JSON shape the frontend already reads (_id, camelCase).
// resourceCount is computed, so it can never drift from the real number.
const COLS = `c.id AS "_id", c.course_code AS "courseCode", c.course_name AS "courseName",
  c.college, c.department, c.semester, c.professor, c.description, c.status,
  (SELECT count(*)::int FROM resources r
    WHERE ${normCode('r.course_code')} = ${normCode('c.course_code')} AND r.status = 'approved') AS "resourceCount"`;

const EDITABLE = {
  courseCode: 'course_code', courseName: 'course_name', college: 'college', department: 'department',
  semester: 'semester', professor: 'professor', description: 'description', status: 'status',
};

const one = (rows) => rows[0] || null;

// Fetch all courses (only approved)
export function fetchAllCourses() {
  return query(`SELECT ${COLS} FROM courses c WHERE c.status = 'approved' ORDER BY c.course_code`);
}

export async function fetchCourseById(courseId) {
  return one(await query(`SELECT ${COLS} FROM courses c WHERE c.id = $1`, [courseId]));
}

// "CMPS 151" and "CMPS151" match the same course
export async function fetchCourseByCourseCode(courseCode) {
  return one(await query(`SELECT ${COLS} FROM courses c WHERE ${normCode('c.course_code')} = $1`, [normalize(courseCode)]));
}

export function fetchCoursesByDepartment(department) {
  return query(`SELECT ${COLS} FROM courses c WHERE c.status = 'approved' AND c.department = $1 ORDER BY c.course_code`, [department]);
}

export function fetchCoursesBySemester(semester) {
  return query(`SELECT ${COLS} FROM courses c WHERE c.status = 'approved' AND c.semester = $1 ORDER BY c.course_code`, [semester]);
}

export async function addCourse(courseData) {
  return one(await query(
    `INSERT INTO courses (course_code, course_name, college, department, semester, professor, description, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id AS "_id", course_code AS "courseCode", course_name AS "courseName", college, department,
       semester, professor, description, status, 0 AS "resourceCount"`,
    [courseData.courseCode, courseData.courseName, courseData.college, courseData.department,
      courseData.semester || null, courseData.professor || null, courseData.description || null,
      courseData.status || 'pending']
  ));
}

// Only whitelisted fields can be changed; returns true if the course exists.
export async function updateCourse(courseId, updateData) {
  const { sql, values } = buildSet(updateData, EDITABLE);
  if (!sql) return (await run('SELECT 1 FROM courses WHERE id = $1', [courseId])) > 0;
  const before = one(await query('SELECT course_code FROM courses WHERE id = $1', [courseId]));
  if (!before) return false;
  const ok = (await run(`UPDATE courses SET ${sql} WHERE id = $1`, [courseId, ...values])) > 0;
  // Files point at their course by code: a new code takes the course's files with it.
  if (ok && updateData.courseCode && normalize(updateData.courseCode) !== normalize(before.course_code)) {
    await run(`UPDATE resources SET course_code = $1 WHERE ${normCode('course_code')} = $2`,
      [updateData.courseCode, normalize(before.course_code)]);
  }
  return ok;
}

export async function deleteCourse(courseId) {
  return (await run('DELETE FROM courses WHERE id = $1', [courseId])) > 0;
}

export function searchCourses(searchTerm) {
  return query(
    `SELECT ${COLS} FROM courses c WHERE c.status = 'approved'
       AND (c.course_name ILIKE $1 OR c.course_code ILIKE $1) ORDER BY c.course_code LIMIT 100`,
    [likeTerm(searchTerm)]
  );
}

export async function getUniqueDepartments() {
  return (await query(`SELECT DISTINCT department FROM courses WHERE department IS NOT NULL ORDER BY 1`)).map((r) => r.department);
}

export async function getUniqueSemesters() {
  return (await query(`SELECT DISTINCT semester FROM courses WHERE semester IS NOT NULL ORDER BY 1`)).map((r) => r.semester);
}

export function fetchPendingCourses() {
  return query(`SELECT ${COLS} FROM courses c WHERE c.status = 'pending' ORDER BY c.course_code`);
}

export async function approveCourse(courseId) {
  if (!(await run(`UPDATE courses SET status = 'approved' WHERE id = $1`, [courseId]))) return null;
  return fetchCourseById(courseId);
}

// Reject = delete permanently
export async function rejectCourse(courseId) {
  return deleteCourse(courseId);
}
