import express from 'express';
import {
  addCourse,
  updateCourse,
  deleteCourse,
  fetchPendingCourses,
  approveCourse,
  rejectCourse
} from '../services/coursesDbService.js';
import {
  addResource,
  updateResource,
  deleteResource,
  fetchResourceById,
  addTagToResource,
  removeTagFromResource,
  fetchPendingResources,
  approveResource,
  rejectResource
} from '../services/resourcesDbService.js';
import authenticateJWT from '../middleware/jwtMiddleware.js';
import { scheduleRebuild } from '../services/buildStaticData.js';
import { deleteFile } from '../services/localFileService.js';
import * as admin from '../services/adminService.js';

const adminRouter = express.Router();

// Apply JWT authentication to all admin routes
adminRouter.use(authenticateJWT);

// Any successful admin write changes the public catalogue: rebuild the static JSON students read.
adminRouter.use((req, res, next) => {
  if (req.method !== 'GET') res.on('finish', () => res.statusCode < 400 && scheduleRebuild());
  next();
});

// Duplicate course code (unique index) -> 409 instead of a generic 500
const sendError = (res, error, what) => error.code === '23505'
  ? res.status(409).json({ error: 'A course with this code already exists' })
  : res.status(500).json({ error: `Failed to ${what}`, message: error.message });

// ==================== COURSE ROUTES ====================

// POST /api/admin/courses - Add a new course
adminRouter.post('/courses', async (req, res) => {
  try {
    const { courseCode, courseName, department, college } = req.body;

    if (!courseCode || !courseName || !department || !college) {
      return res.status(400).json({ 
        error: 'Missing required fields: courseCode, courseName, department, college' 
      });
    }

    const course = await addCourse(req.body);
    res.status(201).json({ message: 'Course created successfully', course });
  } catch (error) {
    sendError(res, error, 'create course');
  }
});

// PUT /api/admin/courses/:id - Update a course
adminRouter.put('/courses/:id', async (req, res) => {
  try {
    const success = await updateCourse(req.params.id, req.body);
    if (!success) {
      return res.status(404).json({ error: 'Course not found or not modified' });
    }
    res.json({ message: 'Course updated successfully' });
  } catch (error) {
    sendError(res, error, 'update course');
  }
});

// DELETE /api/admin/courses/:id - Delete a course
adminRouter.delete('/courses/:id', async (req, res) => {
  try {
    const n = await admin.courseFileCount(req.params.id);
    if (n) return res.status(409).json({ error: `This course still has ${n} file${n === 1 ? '' : 's'}. Move or delete them first.` });
    const success = await deleteCourse(req.params.id);
    if (!success) {
      return res.status(404).json({ error: 'Course not found' });
    }
    res.json({ message: 'Course deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete course', message: error.message });
  }
});

// ==================== RESOURCE ROUTES ====================

// POST /api/admin/resources - Add a new resource
adminRouter.post('/resources', async (req, res) => {
  try {
    const { courseCode, title, type, fileUrl, fileName, fileSize, semester } = req.body;

    if (!courseCode || !title || !type || !fileUrl || !fileName || !fileSize || !semester) {
      return res.status(400).json({ 
        error: 'Missing required fields: courseCode, title, type, fileUrl, fileName, fileSize, semester' 
      });
    }

    const resource = await addResource(req.body);
    res.status(201).json({ message: 'Resource created successfully', resource });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create resource', message: error.message });
  }
});

// PUT /api/admin/resources/:id - Update a resource
adminRouter.put('/resources/:id', async (req, res) => {
  try {
    // Going live needs a live course, or the file would be "approved" yet hidden from the site.
    if (req.body?.status === 'approved') {
      const current = await fetchResourceById(req.params.id);
      const code = req.body.courseCode || current?.courseCode;
      if (current && !(await admin.courseIsLive(code))) {
        return res.status(409).json({ error: `${code} isn't a live course, so the file can't go live yet.` });
      }
    }
    const success = await updateResource(req.params.id, req.body);
    if (!success) {
      return res.status(404).json({ error: 'Resource not found or not modified' });
    }
    res.json({ message: 'Resource updated successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update resource', message: error.message });
  }
});

// DELETE /api/admin/resources/:id - Delete a resource
adminRouter.delete('/resources/:id', async (req, res) => {
  try {
    const deleted = await deleteResource(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Resource not found' });
    }
    await deleteFile(deleted.fileUrl);

    res.json({ message: 'Resource deleted successfully', success: true });
  } catch (error) {
    console.error('Error deleting resource:', error);
    res.status(500).json({ error: 'Failed to delete resource', message: error.message });
  }
});

// POST /api/admin/resources/:id/tags - Add tag to resource
adminRouter.post('/resources/:id/tags', async (req, res) => {
  try {
    const { tag } = req.body;
    if (!tag) {
      return res.status(400).json({ error: 'Tag is required' });
    }

    const success = await addTagToResource(req.params.id, tag);
    if (!success) {
      return res.status(404).json({ error: 'Resource not found' });
    }
    res.json({ message: 'Tag added successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to add tag', message: error.message });
  }
});

// DELETE /api/admin/resources/:id/tags - Remove tag from resource
adminRouter.delete('/resources/:id/tags', async (req, res) => {
  try {
    const { tag } = req.body;
    if (!tag) {
      return res.status(400).json({ error: 'Tag is required' });
    }

    const success = await removeTagFromResource(req.params.id, tag);
    if (!success) {
      return res.status(404).json({ error: 'Resource not found' });
    }
    res.json({ message: 'Tag removed successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove tag', message: error.message });
  }
});

// ==================== PENDING SUBMISSIONS ROUTES ====================

// GET /api/admin/courses/pending - Get all pending course requests
adminRouter.get('/courses/pending', async (req, res) => {
  try {
    const pendingCourses = await fetchPendingCourses();
    res.json(pendingCourses);
  } catch (error) {
    console.error('❌ Error fetching pending courses:', error);
    res.status(500).json({ error: 'Failed to fetch pending courses', message: error.message });
  }
});

// PUT /api/admin/courses/:id/approve - Approve a pending course
adminRouter.put('/courses/:id/approve', async (req, res) => {
  try {
    const course = await approveCourse(req.params.id);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }
    
    res.json({ message: 'Course approved successfully', course });
  } catch (error) {
    res.status(500).json({ error: 'Failed to approve course', message: error.message });
  }
});

// DELETE /api/admin/courses/:id/reject - Reject a pending course
adminRouter.delete('/courses/:id/reject', async (req, res) => {
  try {
    const success = await rejectCourse(req.params.id);
    if (!success) {
      return res.status(404).json({ error: 'Course not found' });
    }
    
    res.json({ message: 'Course rejected successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to reject course', message: error.message });
  }
});

// GET /api/admin/resources/pending - Get all pending submissions
adminRouter.get('/resources/pending', async (req, res) => {
  try {
    const pendingResources = await fetchPendingResources();
    res.json(pendingResources);
  } catch (error) {
    console.error('❌ Error fetching pending resources:', error);
    res.status(500).json({ error: 'Failed to fetch pending resources', message: error.message });
  }
});

// POST /api/admin/resources/:id/approve - Approve a pending submission
adminRouter.post('/resources/:id/approve', async (req, res) => {
  try {
    const resource = await approveResource(req.params.id);
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found' });
    }

    res.json({ message: 'Resource approved successfully', resource });
  } catch (error) {
    res.status(500).json({ error: 'Failed to approve resource', message: error.message });
  }
});

// POST /api/admin/resources/:id/reject - Reject a pending submission
adminRouter.post('/resources/:id/reject', async (req, res) => {
  try {
    const rejected = await rejectResource(req.params.id);
    if (!rejected) {
      return res.status(404).json({ error: 'Resource not found' });
    }
    await deleteFile(rejected.fileUrl);
    
    res.json({ message: 'Resource rejected successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to reject resource', message: error.message });
  }
});

// ==================== MODERATOR CONSOLE ====================
// The /admin app (public/frontend/admin.html) reads and acts through these.

const wrap = (fn) => async (req, res) => {
  try { await fn(req, res); } catch (error) {
    console.error('Admin error:', error);
    res.status(500).json({ error: 'Something went wrong', message: error.message });
  }
};
const declineInput = (req, res) => {
  const reason = req.body?.reason;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
  if (!admin.REASONS.includes(reason)) { res.status(400).json({ error: 'Choose why it is declined' }); return null; }
  return { reason, note };
};

// GET /api/admin/me: 200 when signed in (the app uses it to decide between sign-in and console)
adminRouter.get('/me', (req, res) => res.json({ ok: true }));

adminRouter.get('/stats', wrap(async (req, res) => {
  const [stats, q, declines] = await Promise.all([admin.stats(), admin.queue(), admin.recentDeclines(5)]);
  res.json({ ...stats, oldest: q.files.slice(0, 3), declines });
}));

adminRouter.get('/queue', wrap(async (req, res) => res.json(await admin.queue())));

adminRouter.get('/files', wrap(async (req, res) => {
  const { q, status, type } = req.query;
  res.json(await admin.listFiles({ q: q || '', status: status || '', type: type || '' }));
}));

adminRouter.get('/files/:id', wrap(async (req, res) => {
  const f = await admin.getFile(req.params.id);
  return f ? res.json(f) : res.status(404).json({ error: 'File not found' });
}));

// { withCourse: true } also approves the file's course when it is still waiting for review.
adminRouter.post('/files/:id/approve', wrap(async (req, res) => {
  const f = await admin.approveFile(req.params.id, { withCourse: req.body?.withCourse === true });
  if (!f) return res.status(404).json({ error: 'File not found' });
  return f.error ? res.status(409).json({ error: f.error }) : res.json(f);
}));

adminRouter.post('/files/:id/decline', wrap(async (req, res) => {
  const input = declineInput(req, res);
  if (!input) return;
  return (await admin.declineFile(req.params.id, input.reason, input.note))
    ? res.json({ ok: true }) : res.status(404).json({ error: 'File not found' });
}));

adminRouter.get('/course-list', wrap(async (req, res) => {
  res.json(await admin.listCourses({ q: req.query.q || '', status: req.query.status || '' }));
}));

adminRouter.post('/courses/:id/decline', wrap(async (req, res) => {
  const input = declineInput(req, res);
  if (!input) return;
  const done = await admin.declineCourse(req.params.id, input.reason, input.note);
  return done ? res.json({ ok: true, ...done }) : res.status(404).json({ error: 'No pending course with this id' });
}));

adminRouter.get('/reports', wrap(async (req, res) => res.json(await admin.listReports(req.query.status || 'open'))));

adminRouter.post('/reports/:id/dismiss', wrap(async (req, res) => (
  (await admin.closeReport(req.params.id)) ? res.json({ ok: true }) : res.status(404).json({ error: 'No open report with this id' })
)));

export default adminRouter;
