import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET ||= 'test';
const { safeFileName, extOf, ALLOWED_EXTS } = await import('../public/routes/uploadsRoute.js');
const { buildSet, likeTerm, normalize } = await import('../public/services/pgService.js');
const { isLocalFileUrl } = await import('../public/services/localFileService.js');

test('extOf reads the real extension, case-insensitively', () => {
  assert.equal(extOf('Notes.Final.PDF'), 'pdf');
  assert.equal(extOf('no-extension'), '');
  assert.equal(ALLOWED_EXTS.has(extOf('evil.pdf.php')), false);
});

test('safeFileName keeps a readable ASCII name and the extension', () => {
  assert.equal(safeFileName('CMPS 151 Midterm (2024).pdf'), 'CMPS 151 Midterm (2024).pdf');
  assert.equal(safeFileName('../../etc/passwd.pdf'), 'etc_passwd.pdf');
  assert.equal(safeFileName('ملخص.pdf'), 'file.pdf');
  assert.ok(!safeFileName('a/b\\c.pdf').includes('/'));
});

test('buildSet only uses whitelisted fields and numbers params after $1', () => {
  const { sql, values } = buildSet({ title: 'T', evil: 'x', type: 'exam' }, { title: 'title', type: 'type' });
  assert.equal(sql, 'title = $2, type = $3');
  assert.deepEqual(values, ['T', 'exam']);
});

test('likeTerm escapes wildcards; normalize strips spaces', () => {
  assert.equal(likeTerm('50%_off'), '%50\\%\\_off%');
  assert.equal(normalize('cmps 151'), 'CMPS151');
});

test('isLocalFileUrl only accepts /files/<24-hex>/...', () => {
  assert.ok(isLocalFileUrl('/files/0123456789abcdef01234567/a.pdf'));
  assert.ok(!isLocalFileUrl('/files/../x'));
  assert.ok(!isLocalFileUrl('https://example.com/a.pdf'));
});
