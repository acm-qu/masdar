// Resumable uploads to /api/uploads (see source/public/routes/uploadsRoute.js), in 8 MB pieces.
// A dropped connection resumes from the last piece the server confirmed. The upload starts as
// soon as a file is chosen; the final name is only given at the end (complete), once the course
// is known.

export const MAX_BYTES = 1024 * 1024 * 1024;
export const EXTS = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'zip', 'rar', 'png', 'jpg', 'jpeg'];
export const extOf = (name) => (String(name).match(/\.([A-Za-z0-9]+)$/)?.[1] || '').toLowerCase();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class UploadError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new UploadError(data.code || (res.status === 429 ? 'rate' : 'server'), data.error), { status: res.status });
  return data;
}

// "CMPS251_2025-12-05_14-03-09_resources.pdf", the name every upload has had on Masdar.
export function standardName(code, ext) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
  return `${String(code).replace(/\s+/g, '').toUpperCase()}_${stamp}_resources.${ext}`;
}

// Several files (or a folder) become one ZIP, keeping folder paths. JSZip loads only when needed.
export async function zipFiles(files, onProgress) {
  if (!window.JSZip) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      s.onload = resolve;
      s.onerror = () => reject(new UploadError('network'));
      document.head.append(s);
    });
  }
  const zip = new window.JSZip();
  for (const f of files) zip.file(f.webkitRelativePath || f.name, f);
  // Level 6: PDFs and images barely shrink further, and 9 is much slower on big folders.
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (meta) => onProgress?.(meta.percent / 100));
  return new File([blob], 'files.zip', { type: 'application/zip' });
}

export function checkFile(file) {
  if (!EXTS.includes(extOf(file.name))) return 'bad_file_type';
  if (file.size > MAX_BYTES) return 'too_large';
  if (!file.size) return 'empty_file';
  return null;
}

// Starts uploading right away. onProgress({ sent, total, retrying }).
// Returns { done, complete(name), abort() }: done resolves when every piece is on the server.
export function startUpload(file, onProgress) {
  let aborted = false;
  let id;
  const done = (async () => {
    let start;
    for (let attempt = 1; ; attempt++) {
      try {
        start = await post('/api/uploads', { fileName: file.name, size: file.size });
        break;
      } catch (e) {
        if (e.status !== 503 || attempt >= 12 || aborted) throw e;
        onProgress?.({ sent: 0, total: file.size, retrying: 'busy' });
        await sleep(5000);
      }
    }
    id = start.id;
    let offset = 0;
    let failures = 0;
    onProgress?.({ sent: 0, total: file.size });
    while (offset < file.size) {
      if (aborted) throw new UploadError('aborted');
      const res = await fetch(`/api/uploads/${id}?offset=${offset}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file.slice(offset, offset + start.chunkSize),
      }).catch(() => null);
      // 200 = piece stored, 409 = the server has a different amount: both report the true size.
      if (res && (res.ok || res.status === 409)) {
        offset = (await res.json()).received;
        failures = 0;
        onProgress?.({ sent: offset, total: file.size });
      } else if (res && res.status < 500 && res.status !== 429) {
        const data = await res.json().catch(() => ({}));
        throw new UploadError(data.code || 'server', data.error);
      } else {
        if (++failures > 30) throw new UploadError('network');
        onProgress?.({ sent: offset, total: file.size, retrying: 'network' });
        await sleep(Math.min(2000 * failures, 15000));
      }
    }
    return id;
  })();
  done.catch(() => {}); // the caller awaits it when submitting
  return {
    done,
    abort() { aborted = true; },
    async complete(name) {
      await done;
      return post(`/api/uploads/${id}/complete`, { fileName: name });
    },
  };
}
