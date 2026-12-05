import express from 'express';
import {
  fetchAllCourses,
  fetchCourseById,
  fetchCourseByCourseCode,
  fetchCoursesByDepartment,
  fetchCoursesBySemester,
  searchCourses,
  getUniqueDepartments,
  getUniqueSemesters,
  addCourse
} from '../services/coursesDbService.js';
import rateLimit from '../middleware/rateLimit.js';

const coursesRouter = express.Router();
const requestLimiter = rateLimit({ max: 20, windowMs: 60 * 60 * 1000 });

// POST /api/courses/request - Submit a new course request (adds directly)
// MUST be before /:id route to avoid conflict
coursesRouter.post('/request', requestLimiter, async (req, res) => {
  const bad = (code, error) => res.status(400).json({ error, code });
  try {
    const b = req.body || {};
    const clean = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
    const courseName = clean(b.courseName, 150);
    const college = clean(b.college, 120);
    const department = clean(b.department, 120);
    // "cmps405" / "CMPS 405" → "CMPS 405", the form every course code is stored in.
    const m = /^([A-Za-z]{2,5})\s*(\d{3}[A-Za-z]?)$/.exec(clean(b.courseCode, 20));
    if (!courseName || !college || !department || !b.courseCode) {
      return bad('missing', 'Missing required fields: courseCode, courseName, department, college');
    }
    if (!m) return bad('bad_code', 'Enter a course code like CMPS 405.');
    const courseCode = `${m[1].toUpperCase()} ${m[2].toUpperCase()}`;

    const existing = await fetchCourseByCourseCode(courseCode);
    if (existing) {
      return res.status(409).json({
        error: 'Course already exists',
        code: existing.status === 'approved' ? 'course_exists' : 'course_pending',
        courseCode: existing.courseCode,
      });
    }
    const course = await addCourse({ courseCode, courseName, college, department, status: 'pending' });
    res.status(201).json({ message: 'Your course request is under review. An admin will approve it soon.', course });
  } catch (error) {
    console.error('Error adding course:', error);
    res.status(500).json({ error: 'Failed to add course', code: 'server' });
  }
});

// GET /api/courses - Get all courses
coursesRouter.get('/', async (req, res) => {
  try {
    const courses = await fetchAllCourses();
    res.json(courses);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch courses', message: error.message });
  }
});

// GET /api/courses/search?q=searchTerm - Search courses
// MUST be before /:id to avoid treating "search" as an id
coursesRouter.get('/search', async (req, res) => {
  try {
    const searchTerm = req.query.q;
    if (!searchTerm) {
      return res.status(400).json({ error: 'Search term is required' });
    }
    const courses = await searchCourses(searchTerm);
    res.json(courses);
  } catch (error) {
    res.status(500).json({ error: 'Failed to search courses', message: error.message });
  }
});

// GET /api/courses/code/:courseCode - Get course by course code
coursesRouter.get('/code/:courseCode', async (req, res) => {
  try {
    const course = await fetchCourseByCourseCode(req.params.courseCode);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }
    res.json(course);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch course', message: error.message });
  }
});

// GET /api/courses/department/:department - Get courses by department
coursesRouter.get('/department/:department', async (req, res) => {
  try {
    const courses = await fetchCoursesByDepartment(req.params.department);
    res.json(courses);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch courses', message: error.message });
  }
});

// GET /api/courses/semester/:semester - Get courses by semester
coursesRouter.get('/semester/:semester', async (req, res) => {
  try {
    const courses = await fetchCoursesBySemester(req.params.semester);
    res.json(courses);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch courses', message: error.message });
  }
});

// GET /api/courses/meta/departments - Get unique departments
coursesRouter.get('/meta/departments', async (req, res) => {
  try {
    const departments = await getUniqueDepartments();
    res.json(departments);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch departments', message: error.message });
  }
});

// GET /api/courses/meta/semesters - Get unique semesters
coursesRouter.get('/meta/semesters', async (req, res) => {
  try {
    const semesters = await getUniqueSemesters();
    res.json(semesters);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch semesters', message: error.message });
  }
});

// GET /api/courses/:id - Get course by ID
// MUST be LAST among GET routes to avoid conflicts
coursesRouter.get('/:id', async (req, res) => {
  try {
    const course = await fetchCourseById(req.params.id);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }
    res.json(course);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch course', message: error.message });
  }
});

export default coursesRouter;
