import { rm } from 'fs/promises';
import path from 'path';

// Uploaded files live at FILES_DIR/<24-hex id>/<name> and are served by LiteSpeed as /files/<id>/<name>.
const FILE_URL = /^\/files\/([0-9a-f]{24})\//;

export const isLocalFileUrl = (url) => FILE_URL.test(String(url || ''));

// Deletes the upload folder behind a /files/... URL. External URLs are ignored.
export async function deleteFile(fileUrl) {
  const match = FILE_URL.exec(String(fileUrl || ''));
  if (!match || !process.env.FILES_DIR) return;
  await rm(path.join(process.env.FILES_DIR, match[1]), { recursive: true, force: true });
}
