import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Moderation rules against a real PostgreSQL. Runs only when TEST_DATABASE_URL points at a
// database with scripts/schema.sql applied (never the live one); its rows use codes ZZT 9xx.
const url = process.env.TEST_DATABASE_URL;
const skip = !url && 'set TEST_DATABASE_URL to run';

let svc;
if (url) {
  process.env.DATABASE_URL = url;
  const root = await mkdtemp(path.join(tmpdir(), 'masdar-mod-'));
  process.env.FILES_DIR = path.join(root, 'files');
  process.env.INCOMING_DIR = path.join(root, 'incoming');
  svc = {
    ...(await import('../public/services/coursesDbService.js')),
    ...(await import('../public/services/resourcesDbService.js')),
    ...(await import('../public/services/adminService.js')),
    ...(await import('../public/services/localFileService.js')),
    pg: await import('../public/services/pgService.js'),
  };
  await svc.pg.run(`DELETE FROM resources WHERE course_code LIKE 'ZZT%'`);
  await svc.pg.run(`DELETE FROM courses WHERE course_code LIKE 'ZZT%'`);
  await svc.pg.run(`DELETE FROM declines WHERE course_code LIKE 'ZZT%'`);
}

const course = (code, status) => svc.addCourse({ courseCode: code, courseName: 'Test', college: 'College of Law', department: 'Public Law Department', status });
const file = (code, status = 'pending', id = null) => svc.addResource({
  courseCode: code, title: 'T', type: 'exam', year: 2025, status,
  fileUrl: id ? `/files/${id}/t.pdf` : 'https://example.com/t.pdf',
});

test('a file only goes live with a live course', { skip }, async () => {
  await course('ZZT 901', 'pending');
  const f = await file('ZZT 901');
  assert.match((await svc.approveFile(f._id)).error, /still in review/);
  const both = await svc.approveFile(f._id, { withCourse: true });
  assert.equal(both.status, 'approved');
  assert.equal(both.courseStatus, 'approved');
});

test('renaming a course moves its files', { skip }, async () => {
  const c = await course('ZZT 902', 'approved');
  const f = await file('ZZT 902', 'approved');
  await svc.updateCourse(c._id, { courseCode: 'ZZT 903' });
  assert.equal((await svc.getFile(f._id)).courseCode, 'ZZT 903');
});

test('declining a course declines the files waiting on it', { skip }, async () => {
  const c = await course('ZZT 904', 'pending');
  const f = await file('ZZT 904');
  assert.deepEqual(await svc.declineCourse(c._id, 'not-material', ''), { files: 1 });
  assert.equal(await svc.getFile(f._id), null);
  const [{ n }] = await svc.pg.query(`SELECT count(*)::int AS n FROM declines WHERE course_code = 'ZZT 904'`);
  assert.equal(n, 2); // the course and its file, each with the reason
});

test('files are public exactly when approved', { skip }, async () => {
  await course('ZZT 905', 'approved');
  const id = 'abcdef0123456789abcdef01';
  const f = await file('ZZT 905', 'pending', id);
  await mkdir(svc.privateDir(id), { recursive: true });
  await writeFile(path.join(svc.privateDir(id), 't.pdf'), 'x');
  await svc.approveFile(f._id);
  await svc.syncFileVisibility();
  assert.ok(await stat(path.join(svc.publicDir(id), 't.pdf')));
  await svc.updateResource(f._id, { status: 'pending' });
  await svc.syncFileVisibility();
  assert.ok(await stat(path.join(svc.privateDir(id), 't.pdf')));
  await assert.rejects(stat(svc.publicDir(id)));
});

test('a helpful vote counts once per device', { skip }, async () => {
  await course('ZZT 906', 'approved');
  const f = await file('ZZT 906', 'approved');
  assert.equal(await svc.changeHelpful(f._id, true, 'device-aaaa', 'net1'), 1);
  assert.equal(await svc.changeHelpful(f._id, true, 'device-aaaa', 'net1'), 1); // again: no change
  assert.equal(await svc.changeHelpful(f._id, true, 'device-bbbb', 'net1'), 2);
  assert.equal(await svc.changeHelpful(f._id, false, 'device-aaaa', 'net1'), 1);
});

test.after(async () => {
  if (!url) return;
  await svc.pg.run(`DELETE FROM resources WHERE course_code LIKE 'ZZT%'`);
  await svc.pg.run(`DELETE FROM courses WHERE course_code LIKE 'ZZT%'`);
  await svc.pg.run(`DELETE FROM declines WHERE course_code LIKE 'ZZT%'`);
  await svc.pg.closePool();
});
