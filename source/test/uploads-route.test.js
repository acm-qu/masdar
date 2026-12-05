import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// The upload API end to end on a real HTTP server, with temporary folders and no database.
const root = await mkdtemp(path.join(tmpdir(), 'masdar-uploads-'));
process.env.INCOMING_DIR = path.join(root, 'incoming');
process.env.FILES_DIR = path.join(root, 'files');
process.env.RM_STATE_FILE = path.join(root, 'no-governor.json'); // fallback pacing
const express = (await import('express')).default;
const uploadsRouter = (await import('../public/routes/uploadsRoute.js')).default;

const app = express();
app.use(express.json());
app.use('/api/uploads', uploadsRouter);
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/uploads`;
const json = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const put = (id, offset, bytes) => fetch(`${base}/${id}?offset=${offset}`, { method: 'PUT', body: bytes });

test('upload: start, pieces, resume answer, complete into the private folder', async () => {
  const { id } = await (await json(base, { fileName: 'Final.pdf', size: 10 })).json();
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.equal((await (await put(id, 0, 'abcdef')).json()).received, 6);
  const stale = await put(id, 0, 'abcdef'); // a retry of a piece the server already has
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).received, 6);
  assert.equal((await (await put(id, 6, 'ghij')).json()).received, 10);
  const done = await (await json(`${base}/${id}/complete`, { fileName: 'Final.pdf' })).json();
  assert.equal(done.fileUrl, `/files/${id}/Final.pdf`);
  assert.equal(done.fileSize, 10);
  assert.equal((await stat(path.join(process.env.INCOMING_DIR, 'done', id, 'Final.pdf'))).size, 10);
  assert.deepEqual(await readdir(process.env.FILES_DIR).catch(() => []), []); // nothing public before review
});

test('upload: pieces for an upload nobody started are refused', async () => {
  const res = await put('abcdefabcdefabcdefabcdef', 0, 'x');
  assert.equal(res.status, 404);
  assert.equal((await json(`${base}/abcdefabcdefabcdefabcdef/complete`, { fileName: 'x.pdf' })).status, 404);
});

test('upload: wrong type and too large are refused at the start', async () => {
  assert.equal((await (await json(base, { fileName: 'run.exe', size: 10 })).json()).code, 'bad_file_type');
  assert.equal((await (await json(base, { fileName: 'big.pdf', size: 2 * 1024 ** 3 })).json()).code, 'too_large');
});

test.after(() => server.close());
