import express from 'express';
import crypto from 'crypto';
import {
  incrementDownloadCount,
  changeHelpful,
  addReport,
  REPORT_REASONS,
  addResource
} from '../services/resourcesDbService.js';
import rateLimit from '../middleware/rateLimit.js';
import { isLocalFileUrl } from '../services/localFileService.js';
import {
  fetchCourseByCourseCode
} from '../services/coursesDbService.js';

const RESOURCE_TYPES = ['exam', 'lecture-notes', 'assignment', 'solution', 'other'];
const SEMESTERS = ['Fall', 'Spring', 'Summer'];

const resourcesRouter = express.Router();

const submitLimiter = rateLimit({ max: 30, windowMs: 60 * 60 * 1000 });
const downloadLimiter = rateLimit({ max: 600, windowMs: 60 * 60 * 1000 });
const helpfulLimiter = rateLimit({ max: 600, windowMs: 60 * 60 * 1000 }); // campus Wi-Fi is one IP; votes are capped per device and network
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
    // The course must already be on Masdar (approved or waiting for review; rejected ones are deleted).
    const course = await fetchCourseByCourseCode(b.courseCode);
    if (!course) return bad('unknown_course', 'This course is not on Masdar yet. Request it first.');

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
 * POST /api/resources/:id/helpful  { on: boolean, device: string }
 * Anonymous "this helped me" toggle. One vote per device and file, and at most
 * VOTES_PER_NETWORK per network and file. Returns { helpful } with the file's count.
 */
resourcesRouter.post('/:id/helpful', helpfulLimiter, async (req, res) => {
  try {
    const on = req.body?.on;
    if (typeof on !== 'boolean') return res.status(400).json({ error: 'on must be true or false', code: 'bad_request' });
    const device = String(req.body?.device || '');
    if (!/^[A-Za-z0-9-]{8,64}$/.test(device)) return res.status(400).json({ error: 'device is required', code: 'bad_request' });
    // Keyed hash: votes per network can be capped without storing anyone's address.
    const ipHash = crypto.createHmac('sha256', process.env.JWT_SECRET || 'masdar').update(String(req.ip)).digest('hex').slice(0, 32);
    const helpful = await changeHelpful(req.params.id, on, device, ipHash);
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
