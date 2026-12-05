import { rename, rm, mkdir, stat, readdir } from 'fs/promises';
import path from 'path';
import { query } from './pgService.js';

// Uploads live in one of two places, by the file's review status:
//   FILES_DIR/<id>/<name>           approved: served by LiteSpeed as /files/<id>/<name>
//   INCOMING_DIR/done/<id>/<name>   anything else: private, moderators open it through /api/admin
// The database's file_url is always the public address; syncFileVisibility() moves folders so
// the disk matches each file's status.
const FILE_URL = /^\/files\/([0-9a-f]{24})\//;

export const isLocalFileUrl = (url) => FILE_URL.test(String(url || ''));
const idOf = (url) => FILE_URL.exec(String(url || ''))?.[1] || null;
export const publicDir = (id) => path.join(process.env.FILES_DIR, id);
export const privateRoot = () => path.join(process.env.INCOMING_DIR, 'done');
export const privateDir = (id) => path.join(privateRoot(), id);
const exists = (p) => stat(p).then(() => true, () => false);

// Deletes the upload folder behind a /files/... URL, wherever it is. External URLs are ignored.
export async function deleteFile(fileUrl) {
  const id = idOf(fileUrl);
  if (!id || !process.env.FILES_DIR) return;
  await rm(publicDir(id), { recursive: true, force: true });
  if (process.env.INCOMING_DIR) await rm(privateDir(id), { recursive: true, force: true });
}

// The file on disk behind a /files/... URL (public or private), or null.
export async function localPath(fileUrl) {
  const id = idOf(fileUrl);
  if (!id) return null;
  const name = decodeURIComponent(String(fileUrl).slice(`/files/${id}/`.length));
  if (!name || name.includes('/') || name.includes('..')) return null;
  for (const dir of [publicDir(id), privateDir(id)]) {
    const p = path.join(dir, name);
    if (await exists(p)) return p;
  }
  return null;
}

// Approved files public, everything else private. Cheap: a stat per local file.
export async function syncFileVisibility() {
  if (!process.env.FILES_DIR || !process.env.INCOMING_DIR) return { published: 0, hidden: 0 };
  const rows = await query(`SELECT file_url, status FROM resources WHERE file_url LIKE '/files/%'`);
  let published = 0;
  let hidden = 0;
  await mkdir(privateRoot(), { recursive: true });
  for (const { file_url: url, status } of rows) {
    const id = idOf(url);
    if (!id) continue;
    const [from, to] = status === 'approved' ? [privateDir(id), publicDir(id)] : [publicDir(id), privateDir(id)];
    if ((await exists(from)) && !(await exists(to))) {
      await mkdir(path.dirname(to), { recursive: true });
      await rename(from, to); // same disk: instant
      if (status === 'approved') published++; else hidden++;
    }
  }
  return { published, hidden };
}

// Finished uploads that no submission points at, older than maxAgeMs (daily cleanup).
export async function removeOrphanUploads(maxAgeMs) {
  if (!process.env.INCOMING_DIR) return 0;
  const used = new Set((await query(`SELECT file_url FROM resources WHERE file_url LIKE '/files/%'`)).map((r) => idOf(r.file_url)));
  const cutoff = Date.now() - maxAgeMs;
  let removed = 0;
  for (const id of await readdir(privateRoot()).catch(() => [])) {
    if (used.has(id)) continue;
    if ((await stat(privateDir(id))).mtimeMs < cutoff) {
      await rm(privateDir(id), { recursive: true, force: true });
      removed++;
    }
  }
  return removed;
}
