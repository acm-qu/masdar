import express from 'express';
import {
  fetchAllResources,
  fetchResourceById,
  fetchResourcesByCourseCode,
  fetchResourcesByCourseAndType,
  fetchResourcesByType,
  fetchResourcesBySemester,
  fetchResourcesByTag,
  searchResources,
  getMostDownloadedResources,
  getRecentResources,
  getResourceCountByCourse,
  getUniqueResourceTypes,
  getAllTags,
  incrementDownloadCount,
  changeHelpful,
  addReport,
  REPORT_REASONS,
  addResource
} from '../services/resourcesDbService.js';
import rateLimit from '../middleware/rateLimit.js';
import { isLocalFileUrl } from '../services/localFileService.js';
import { fetchCourseByCourseCode } from '../services/coursesDbService.js';

const RESOURCE_TYPES = ['exam', 'lecture-notes', 'assignment', 'solution', 'other'];
const SEMESTERS = ['Fall', 'Spring', 'Summer'];

const resourcesRouter = express.Router();

const submitLimiter = rateLimit({ max: 30, windowMs: 60 * 60 * 1000 });
const downloadLimiter = rateLimit({ max: 600, windowMs: 60 * 60 * 1000 });
const helpfulLimiter = rateLimit({ max: 120, windowMs: 60 * 60 * 1000 });
const reportLimiter = rateLimit({ max: 20, windowMs: 60 * 60 * 1000 });

// A submission must point at a file uploaded here (/files/<id>/...) or an external http(s) link.
const validFileUrl = (url) => isLocalFileUrl(url) || /^https?:\/\/\S+$/i.test(String(url || ''));

// ============================================================================
// SUBMISSION ROUTES (Public - No authentication required)
// Files are uploaded first through /api/uploads (see uploadsRoute.js).
// ============================================================================

/**
 * POST /api/resources/submit
 * Submit a new resource for review (public endpoint - no authentication)
 * Students can submit resources which will be marked as "pending" until admin approval
 * 
 * Request body: {
 *   courseCode: string (required)
 *   title: string (required)
 *   type: string (required)
 *   semester: 'Fall' | 'Spring' | 'Summer' (optional)
 *   year: number (required)
 *   fileUrl: string (required)
 *   fileName?: string
 *   fileSize?: number
 *   description?: string
 *   tags?: string[] | string (JSON)
 * }
 */
resourcesRouter.post('/submit', submitLimiter, async (req, res) => {
  const bad = (code, error) => res.status(400).json({ error, code });
  try {
    const b = req.body || {};
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    const year = Number.parseInt(b.year, 10);
    const semester = b.semester ? String(b.semester) : null;
    if (!b.courseCode || !title || !b.type || !b.year || !b.fileUrl) {
      return bad('missing', 'Missing required fields. Please provide courseCode, title, type, year, and fileUrl.');
    }
    if (title.length > 200) return bad('title_too_long', 'The title can be at most 200 characters.');
    if (!RESOURCE_TYPES.includes(b.type)) return bad('bad_type', 'Unknown file type.');
    if (!(year >= 1977 && year <= new Date().getFullYear() + 1)) return bad('bad_year', 'Enter the year the material is from.');
    if (semester && !SEMESTERS.includes(semester)) return bad('bad_semester', 'Unknown semester.');
    if (!validFileUrl(b.fileUrl)) return bad('bad_link', 'Invalid file link.');
    // The course must already be on Masdar (approved or waiting for review).
    const course = await fetchCourseByCourseCode(b.courseCode);
    if (!course || course.status === 'declined') return bad('unknown_course', 'This course is not on Masdar yet. Request it first.');

    let tags = b.tags;
    if (typeof tags === 'string') { try { tags = JSON.parse(tags); } catch { tags = []; } }
    if (!Array.isArray(tags)) tags = [];
    const resource = await addResource({
      courseCode: course.courseCode,
      title,
      type: b.type,
      description: typeof b.description === 'string' ? b.description.slice(0, 2000) : '',
      year,
      semester,
      fileUrl: b.fileUrl,
      fileName: b.fileName || String(b.fileUrl).split('/').pop() || 'resource',
      fileSize: b.fileSize || null,
      tags: tags.filter((t) => typeof t === 'string').map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 10),
      status: 'pending', // always reviewed by an admin; clients can't self-approve
    });
    res.status(201).json({ message: 'Resource submitted successfully and is pending review', resource });
  } catch (error) {
    console.error('Submit error:', error);
    res.status(500).json({ error: 'Failed to submit resource', code: 'server' });
  }
});

// ============================================================================
// SEARCH & DISCOVERY ROUTES
// ============================================================================

/**
 * GET /api/resources/search?q=searchTerm
 * Search resources by keywords in title, description, or tags
 * Must be defined before /:id route to avoid "search" being treated as an ID
 * 
 * Query params: q (search term - required)
 */
resourcesRouter.get('/search', async (req, res) => {
  try {
    const searchTerm = req.query.q;
    
    if (!searchTerm) {
      return res.status(400).json({ 
        error: 'Search term is required' 
      });
    }
    
    const resources = await searchResources(searchTerm);
    res.json(resources);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to search resources', 
      message: error.message 
    });
  }
});

/**
 * GET /api/resources/popular?limit=10
 * Get most downloaded resources ordered by download count
 * 
 * Query params: limit (number, default: 10)
 */
resourcesRouter.get('/popular', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const resources = await getMostDownloadedResources(limit);
    res.json(resources);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch popular resources', 
      message: error.message 
    });
  }
});

/**
 * GET /api/resources/recent?limit=10
 * Get recently uploaded resources ordered by upload date
 * 
 * Query params: limit (number, default: 10)
 */
resourcesRouter.get('/recent', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const resources = await getRecentResources(limit);
    res.json(resources);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch recent resources', 
      message: error.message 
    });
  }
});

// ============================================================================
// FILTERING ROUTES - Get resources by various criteria
// ============================================================================

/**
 * GET /api/resources/course/:courseCode
 * Get all resources for a specific course
 * 
 * URL params: courseCode (e.g., CMPS205)
 */
resourcesRouter.get('/course/:courseCode', async (req, res) => {
  try {
    const resources = await fetchResourcesByCourseCode(req.params.courseCode);
    res.json(resources);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch resources', 
      message: error.message 
    });
  }
});

/**
 * GET /api/resources/course/:courseCode/type/:type
 * Get resources filtered by both course code AND resource type
 * 
 * URL params: 
 *   - courseCode (e.g., CMPS205)
 *   - type (e.g., lectures, assignments, exams)
 */
resourcesRouter.get('/course/:courseCode/type/:type', async (req, res) => {
  try {
    const resources = await fetchResourcesByCourseAndType(
      req.params.courseCode,
      req.params.type
    );
    res.json(resources);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch resources', 
      message: error.message 
    });
  }
});

/**
 * GET /api/resources/type/:type
 * Get all resources of a specific type across all courses
 * 
 * URL params: type (e.g., lectures, assignments, exams, notes)
 */
resourcesRouter.get('/type/:type', async (req, res) => {
  try {
    const resources = await fetchResourcesByType(req.params.type);
    res.json(resources);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch resources', 
      message: error.message 
    });
  }
});

/**
 * GET /api/resources/semester/:semester
 * Get all resources from a specific semester
 * 
 * URL params: semester (e.g., Fall2024, Spring2025)
 */
resourcesRouter.get('/semester/:semester', async (req, res) => {
  try {
    const resources = await fetchResourcesBySemester(req.params.semester);
    res.json(resources);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch resources', 
      message: error.message 
    });
  }
});

/**
 * GET /api/resources/tag/:tag
 * Get all resources with a specific tag
 * 
 * URL params: tag (e.g., midterm, final, quiz)
 */
resourcesRouter.get('/tag/:tag', async (req, res) => {
  try {
    const resources = await fetchResourcesByTag(req.params.tag);
    res.json(resources);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch resources', 
      message: error.message 
    });
  }
});

// ============================================================================
// METADATA & STATISTICS ROUTES
// ============================================================================

/**
 * GET /api/resources/count/:courseCode
 * Get the total number of resources for a specific course
 * 
 * URL params: courseCode (e.g., CMPS205)
 * Response: { courseCode, count }
 */
resourcesRouter.get('/count/:courseCode', async (req, res) => {
  try {
    const count = await getResourceCountByCourse(req.params.courseCode);
    res.json({ 
      courseCode: req.params.courseCode, 
      count 
    });
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to get resource count', 
      message: error.message 
    });
  }
});

/**
 * GET /api/resources/meta/types
 * Get a list of all unique resource types in the system
 * Used for populating filter dropdowns
 * 
 * Response: Array of unique type strings
 */
resourcesRouter.get('/meta/types', async (req, res) => {
  try {
    const types = await getUniqueResourceTypes();
    res.json(types);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch resource types', 
      message: error.message 
    });
  }
});

/**
 * GET /api/resources/meta/tags
 * Get a list of all tags used across all resources
 * Used for tag-based filtering and suggestions
 * 
 * Response: Array of unique tag strings
 */
resourcesRouter.get('/meta/tags', async (req, res) => {
  try {
    const tags = await getAllTags();
    res.json(tags);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch tags', 
      message: error.message 
    });
  }
});

// ============================================================================
// GENERAL RESOURCE RETRIEVAL ROUTES
// ============================================================================

/**
 * GET /api/resources
 * Get all resources in the system
 * Note: This returns ALL resources. Consider using filtered endpoints for better performance.
 */
resourcesRouter.get('/', async (req, res) => {
  try {
    const resources = await fetchAllResources();
    res.json(resources);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch resources', 
      message: error.message 
    });
  }
});

/**
 * GET /api/resources/:id
 * Get a single resource by its unique ID
 * 
 * IMPORTANT: Must be defined LAST among GET routes to prevent conflicts
 * (Otherwise "search", "popular", etc. would be interpreted as IDs)
 * 
 * URL params: id (24-hex resource id). Called with navigator.sendBeacon.
 */
resourcesRouter.get('/:id', async (req, res) => {
  try {
    const resource = await fetchResourceById(req.params.id);
    
    if (!resource) {
      return res.status(404).json({ 
        error: 'Resource not found' 
      });
    }
    
    res.json(resource);
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch resource', 
      message: error.message 
    });
  }
});

// ============================================================================
// RESOURCE ACTIONS
// ============================================================================

/**
 * POST /api/resources/:id/download
 * Increment the download counter for a resource
 * Call this endpoint when a user downloads a resource
 * 
 * URL params: id (24-hex resource id). Called with navigator.sendBeacon.
 */
resourcesRouter.post('/:id/download', downloadLimiter, async (req, res) => {
  try {
    const success = await incrementDownloadCount(req.params.id);
    
    if (!success) {
      return res.status(404).json({ 
        error: 'Resource not found' 
      });
    }
    
    res.json({ 
      message: 'Download count incremented' 
    });
    
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to increment download count', 
      message: error.message 
    });
  }
});

/**
 * POST /api/resources/:id/helpful  { on: boolean }
 * Anonymous "this helped me" toggle: on adds one, off removes one. The device remembers its own
 * vote; the server only rate-limits per IP. Returns { helpful } with the new count.
 */
resourcesRouter.post('/:id/helpful', helpfulLimiter, async (req, res) => {
  try {
    const on = req.body?.on;
    if (typeof on !== 'boolean') return res.status(400).json({ error: 'on must be true or false', code: 'bad_request' });
    const helpful = await changeHelpful(req.params.id, on ? 1 : -1);
    if (helpful === null) return res.status(404).json({ error: 'Resource not found', code: 'not_found' });
    res.json({ helpful });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update', code: 'server' });
  }
});

/**
 * POST /api/resources/:id/report  { reason, note? }
 * Anonymous problem report, reviewed by admins. reason is one of REPORT_REASONS; note is optional
 * plain text up to 500 characters.
 */
resourcesRouter.post('/:id/report', reportLimiter, async (req, res) => {
  try {
    const { reason } = req.body || {};
    const note = typeof req.body?.note === 'string'
      ? req.body.note.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
      : '';
    if (!REPORT_REASONS.includes(reason)) return res.status(400).json({ error: 'Choose what is wrong', code: 'bad_reason' });
    if (note.length > 500) return res.status(400).json({ error: 'Details can be at most 500 characters', code: 'note_too_long' });
    if (!(await addReport(req.params.id, reason, note))) return res.status(404).json({ error: 'Resource not found', code: 'not_found' });
    res.status(201).json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to send report', code: 'server' });
  }
});

// ============================================================================
// EXPORT
// ============================================================================

export default resourcesRouter;
