import express from 'express';
import {
  fetchCourseByCourseCode,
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

export default coursesRouter;
