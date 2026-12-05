import { test } from 'node:test';
import assert from 'node:assert/strict';

// The frontend modules are plain ES modules; give them the bits of a browser they touch.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const store = await import('../public/frontend/js/store.js');
const i18n = await import('../public/frontend/js/i18n.js');
const router = await import('../public/frontend/js/router.js');
const upload = await import('../public/frontend/js/upload.js');

test('a helpful vote shows on this device until the hourly data includes it', () => {
  store.setHelpful('f1', true, 1000);                                   // voted while looking at data from t=1000
  assert.deepEqual(store.helpfulState('f1', 1000), { on: true, pending: 1 });
  assert.deepEqual(store.helpfulState('f1', 2000), { on: true, pending: 0 }); // newer data counts it
  store.setHelpful('f1', false, 2000);                                  // un-vote against the newer data
  assert.deepEqual(store.helpfulState('f1', 2000), { on: false, pending: -1 });
  store.setHelpful('f2', true, 1000);
  store.setHelpful('f2', false, 1000);                                  // on and off before a rebuild
  assert.deepEqual(store.helpfulState('f2', 1000), { on: false, pending: 0 });
});

test('Arabic plurals pick the right form', () => {
  i18n.setLang('ar');
  assert.equal(i18n.plural('files', 1), 'ملف واحد');
  assert.equal(i18n.plural('courses', 2), 'مقرران');
  assert.equal(i18n.plural('courses', 5), '5 مقررات');
  assert.equal(i18n.plural('courses', 14), '14 مقررًا');
  i18n.setLang('en');
  assert.equal(i18n.plural('files', 1), '1 file');
  assert.equal(i18n.plural('files', 3), '3 files');
});

test('routes, the Arabic prefix and old links', () => {
  const at = (p) => router.parse(new URL(`http://x${p}`));
  assert.deepEqual(router.match(at('/c/CMPS%20251').path), { view: 'course', section: null, params: ['CMPS 251'] });
  assert.equal(at('/ar/archive/engineering').lang, 'ar');
  assert.equal(router.match(at('/ar/archive/engineering').path).params[0], 'engineering');
  assert.equal(router.legacyRedirect(at('/views/courseDetail.html?code=cmps%20251'), 'en'), '/c/CMPS251');
  assert.equal(router.legacyRedirect(at('/submit'), 'ar'), '/ar/contribute/file');
  assert.equal(router.match('/nope').view, 'notFound');
});

test('uploads keep the standard name and refuse what the server would', () => {
  assert.match(upload.standardName('cmps 251', 'pdf'), /^CMPS251_\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d_resources\.pdf$/);
  assert.equal(upload.checkFile({ name: 'a.PDF', size: 10 }), null);
  assert.equal(upload.checkFile({ name: 'setup.exe', size: 10 }), 'bad_file_type');
  assert.equal(upload.checkFile({ name: 'a.pdf', size: 0 }), 'empty_file');
  assert.equal(upload.checkFile({ name: 'a.pdf', size: upload.MAX_BYTES + 1 }), 'too_large');
});

test('html escapes values, renders false as nothing, and keeps "false" when asked', async () => {
  const { html } = await import('../public/frontend/js/html.js');
  assert.equal(String(html`<b>${'<img onerror=x>'}</b>`), '<b>&lt;img onerror=x&gt;</b>');
  assert.equal(String(html`<i>${false}</i>`), '<i></i>');
  assert.equal(String(html`<button aria-pressed="${String(false)}">`), '<button aria-pressed="false">');
});

test('popular courses rank by downloads first, then by number of files', async () => {
  const { popularCourses } = await import('../public/frontend/js/data.js');
  const courses = [{ courseCode: 'A 101' }, { courseCode: 'B 101' }, { courseCode: 'C 101' }, { courseCode: 'D 101' }];
  const files = [
    { code: 'A 101', downloads: 10 }, { code: 'A 101', downloads: 0 },           // 10 downloads, 2 files
    { code: 'B 101', downloads: 30 },                                          // 30 downloads, 1 file
    { code: 'C101', downloads: 5 }, { code: 'C 101', downloads: 5 },             // 10 downloads, 2 files (code without space)
    { code: 'A 101', downloads: 0 },                                           // A: 10 downloads, 3 files
  ];
  const ranked = popularCourses(files, courses);
  assert.deepEqual(ranked.map((c) => c.courseCode), ['B 101', 'A 101', 'C 101']); // D has no files
  assert.deepEqual([ranked[1].downloads, ranked[1].files], [10, 3]);
});
