import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { appendFile, mkdir, rename, stat, writeFile } from 'fs/promises';
import rateLimit from '../middleware/rateLimit.js';
import { take, pressure } from '../services/ioBudget.js';
import { privateDir } from '../services/localFileService.js';

// Resumable chunked uploads. Each request is small, so server request-size limits and
// timeouts never apply, and a dropped connection resumes from the last chunk.
//   POST /api/uploads                  { fileName, size }  -> { id, chunkSize }
//   PUT  /api/uploads/:id?offset=N     raw bytes           -> { received }  (409 + received on mismatch)
//   POST /api/uploads/:id/complete     { fileName }        -> { fileUrl, fileName, fileSize }
// Only ids handed out by POST are accepted. Finished files land in the private
// INCOMING_DIR/done/<id>/<name>; they become public at /files/<id>/<name> only once a moderator
// approves the submission (see services/localFileService.js).
// Chunk writes are paced to the disk I/O allowance published by the ACM resource manager, so a
// burst of uploads can never push the account over its I/O limit.

export const CHUNK_SIZE = 8 * 1024 * 1024;
const MAX_SIZE = () => Number(process.env.MAX_UPLOAD_BYTES) || 1024 * 1024 * 1024;
export const ALLOWED_EXTS = new Set(['pdf', 'doc', 'docx', 'ppt', 'pptx', 'zip', 'rar', 'png', 'jpg', 'jpeg']);
const ID = /^[0-9a-f]{24}$/;

export const extOf = (name) => (String(name).match(/\.([A-Za-z0-9]+)$/)?.[1] || '').toLowerCase();

// Keep a readable ASCII name; the random folder already guarantees uniqueness.
export function safeFileName(name) {
  const ext = extOf(name);
  const base = String(name).slice(0, -(ext.length + 1)).replace(/[^A-Za-z0-9._ ()-]+/g, '_').replace(/^[._ ]+/, '').slice(0, 100);
  return `${base || 'file'}.${ext}`;
}

const partPath = (id) => path.join(process.env.INCOMING_DIR, `${id}.part`);
const sizeOf = (file) => stat(file).then((s) => s.size, () => null); // null: never started

const uploadsRouter = express.Router();
const startLimiter = rateLimit({ max: 20, windowMs: 60 * 60 * 1000 });
const chunkLimiter = rateLimit({ max: 3000, windowMs: 60 * 60 * 1000 }); // ~24 GB/hour per IP

uploadsRouter.param('id', (req, res, next, id) => (ID.test(id) ? next() : res.status(404).json({ error: 'Unknown upload' })));

uploadsRouter.post('/', startLimiter, async (req, res) => {
  // Account near a limit: ask the client to retry shortly instead of starting more work now.
  if (pressure() === 'critical') {
    res.set('Retry-After', '5');
    return res.status(503).json({ error: 'The server is busy. Retrying shortly…', code: 'busy' });
  }
  const { fileName, size } = req.body || {};
  if (!ALLOWED_EXTS.has(extOf(fileName))) {
    return res.status(400).json({ error: 'Invalid file type. Only PDF, DOC, DOCX, PPT, PPTX, ZIP, RAR, PNG, and JPG files are allowed.', code: 'bad_file_type' });
  }
  if (!(Number(size) > 0 && Number(size) <= MAX_SIZE())) {
    return res.status(400).json({ error: `File is too large. The maximum is ${Math.round(MAX_SIZE() / 1024 / 1024)} MB.`, code: 'too_large' });
  }
  const id = crypto.randomBytes(12).toString('hex');
  try {
    await mkdir(process.env.INCOMING_DIR, { recursive: true });
    await writeFile(partPath(id), ''); // the upload exists from now on; pieces need it
  } catch (error) {
    console.error('Upload start failed:', error.message);
    return res.status(500).json({ error: 'Upload failed. Please retry.', code: 'server' });
  }
  res.json({ id, chunkSize: CHUNK_SIZE });
});

uploadsRouter.put('/:id', chunkLimiter, express.raw({ type: () => true, limit: CHUNK_SIZE + 1024 }), async (req, res) => {
  try {
    const part = partPath(req.params.id);
    const have = await sizeOf(part);
    if (have === null) return res.status(404).json({ error: 'Unknown upload', code: 'unknown_upload' });
    if (Number(req.query.offset) !== have) return res.status(409).json({ received: have });
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (have + body.length > MAX_SIZE()) return res.status(413).json({ error: 'File is too large.' });
    await take('masdar', body.length); // waits if the account's disk budget is used up
    await appendFile(part, body);
    res.json({ received: have + body.length });
  } catch (error) {
    console.error('Chunk upload failed:', error.message);
    res.status(500).json({ error: 'Upload failed. Please retry.' });
  }
});

uploadsRouter.post('/:id/complete', async (req, res) => {
  try {
    const fileName = req.body?.fileName;
    if (!ALLOWED_EXTS.has(extOf(fileName))) return res.status(400).json({ error: 'Invalid file type.' });
    const part = partPath(req.params.id);
    const size = await sizeOf(part);
    if (!size) return res.status(404).json({ error: 'Unknown upload' });

    const name = safeFileName(fileName);
    const dir = privateDir(req.params.id);
    await mkdir(dir, { recursive: true });
    await rename(part, path.join(dir, name)); // same disk: instant, no extra I/O
    res.json({ fileUrl: `/files/${req.params.id}/${encodeURIComponent(name)}`, fileName: name, fileSize: size });
  } catch (error) {
    console.error('Upload completion failed:', error.message);
    res.status(500).json({ error: 'Upload failed. Please retry.' });
  }
});

export default uploadsRouter;
