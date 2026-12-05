import { html } from '../html.js';
import { icon, chevron } from '../icons.js';
import { setLang, typeLabel, fileSize, semesterLabel, plural } from '../i18n.js';
import { openSheet, toast } from '../sheet.js';
import { stagger, replay } from '../motion.js';
import { COLLEGES, departmentName } from '../qu.js';
import { getTheme, setTheme } from '../store.js';
import '../dropdown.js';

// Moderator console at /admin (English only). Everything goes through /api/admin, which checks
// the httpOnly session cookie; a 401 anywhere shows the sign-in form.
//   /admin                         overview
//   /admin/review?tab=files|courses|reports
//   /admin/review/file/:id         one file: edit, approve (with its new course), decline
//   /admin/review/course/:id       one course: edit, approve, decline
//   /admin/courses?q=              every course
//   /admin/files?q=&status=&type=  every file

setLang('en');

const TYPES = ['exam', 'lecture-notes', 'assignment', 'solution', 'other'];
const SEMESTERS = ['Fall', 'Spring', 'Summer'];
const STATUSES = ['pending', 'approved'];
const DECLINE = {
  duplicate: 'Duplicate of a file already live',
  'wrong-course': 'Wrong course or type',
  'not-material': 'Not course material',
  copyright: 'Copyright problem',
  other: 'Something else',
};
const REPORT = {
  'wrong-course': 'Wrong course or type', broken: 'Broken or empty', copyright: 'Copyright problem', other: 'Something else',
};

const view = () => document.getElementById('view');
let counts = { files: 0, courses: 0, reports: 0 };
let currentSection = null;

// ---------- API ----------

class SignedOut extends Error {}
async function api(method, url, body) {
  const res = await fetch(`/api/admin${url}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) throw new SignedOut();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// ---------- helpers ----------

const code = (c) => html`<bdi class="code">${c || '—'}</bdi>`;
const pill = (status) => html`<span class="pill status-${status}">${status === 'approved' ? 'Live' : status === 'pending' ? 'In review' : status}</span>`;
const a = (path) => path; // admin paths are never language-prefixed
function ago(date) {
  const s = (Date.now() - new Date(date)) / 1000;
  if (!date || Number.isNaN(s)) return '';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
// Our own uploads open through the API (they stay private until approved); links open as they are.
const fileHref = (id, url) => (String(url).startsWith('/files/') ? `/api/admin/files/${id}/raw` : url);
const options = (list, value, label = (x) => x) => list.map((x) => html`<option value="${x}" ${String(x) === String(value ?? '') ? html`selected` : ''}>${label(x)}</option>`);

// ---------- shell ----------

const NAV = [
  ['overview', '/admin', 'Overview', 'home'],
  ['review', '/admin/review', 'Review', 'check'],
  ['courses', '/admin/courses', 'Courses', 'archive'],
  ['files', '/admin/files', 'Files', 'file'],
];
function shell(section, signedIn = true) {
  currentSection = signedIn ? section : null;
  const total = counts.files + counts.courses + counts.reports;
  const link = ([key, path, label, ic], tab) => html`<a class="${tab ? 'admin-tab' : 'nav-link'}" href="${path}" ${key === section ? html`aria-current="page"` : ''}>
    ${tab ? icon(ic, 22) : ''}<span>${label}</span>${key === 'review' && total ? html`<span class="count-badge">${total}</span>` : ''}</a>`;
  const night = document.documentElement.dataset.theme === 'night';
  document.getElementById('admin-top').innerHTML = String(html`
    <a class="brand" href="/admin" aria-label="Masdar admin"><span class="wordmark"><span lang="en">Masdar</span><span class="margin" aria-hidden="true"></span><span lang="ar">مصدر</span></span><span class="admin-badge">Admin</span></a>
    ${signedIn ? html`<nav class="nav admin-nav" aria-label="Admin">${NAV.map((n) => link(n, false))}</nav>` : ''}
    <span class="spacer"></span>
    <a class="icon-btn" href="/" aria-label="Open the site" target="_blank" rel="noopener">${icon('link', 20)}</a>
    <button type="button" class="icon-btn" data-theme-toggle aria-label="${night ? 'Switch to Paper theme' : 'Switch to Night theme'}">${icon(night ? 'sun' : 'moon')}</button>
    ${signedIn ? html`<button type="button" class="btn btn-ghost sign-out" data-sign-out>Sign out</button>` : ''}`);
  const tabs = document.getElementById('admin-tabs');
  tabs.hidden = !signedIn;
  tabs.innerHTML = signedIn ? String(html`${[NAV[1], NAV[2], NAV[3], NAV[0]].map((n) => link(n, true))}`) : '';
}

// ---------- routing ----------

let renderId = 0;
async function render() {
  const id = ++renderId;
  if (location.pathname === '/login' || location.pathname === '/login/') history.replaceState(null, '', '/admin');
  const path = location.pathname.replace(/\/+$/, '') || '/admin';
  const q = new URLSearchParams(location.search);
  let m;
  let page;
  try {
    const queue = await api('GET', '/queue');
    counts = { files: queue.files.length, courses: queue.courses.length, reports: queue.reports.length };
    if (path === '/admin') page = await overview();
    else if (path === '/admin/review') page = reviewList(queue, q.get('tab') || firstTab(queue));
    else if ((m = /^\/admin\/review\/file\/([0-9a-f]{24})$/.exec(path))) page = await fileItem(m[1], queue);
    else if ((m = /^\/admin\/review\/course\/([0-9a-f]{24})$/.exec(path))) page = await courseItem(m[1], queue);
    else if (path === '/admin/courses') page = await coursesTable(q);
    else if (path === '/admin/files') page = await filesTable(q);
    else page = { section: null, title: 'Not found', content: html`<div class="page narrow"><h1 class="page-title">Not found</h1><p><a href="/admin">Back to the overview</a></p></div>` };
  } catch (e) {
    if (id !== renderId) return;
    if (e instanceof SignedOut) return signIn();
    page = { section: null, title: 'Error', content: html`<div class="page narrow"><h1 class="page-title">Couldn’t load this</h1><p class="muted">${e.message}</p><button type="button" class="btn btn-outline" data-retry>Try again</button></div>` };
  }
  if (id !== renderId) return;
  document.title = `${page.title} · Masdar admin`;
  shell(page.section);
  const fresh = view().cloneNode(false); // drops the previous page's listeners
  view().replaceWith(fresh);
  fresh.innerHTML = String(page.content);
  stagger(view());
  replay(view(), 'm-page');
  page.mount?.(view());
}
const firstTab = (queue) => (queue.files.length ? 'files' : queue.courses.length ? 'courses' : queue.reports.length ? 'reports' : 'files');

function go(url, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', url); else history.pushState(null, '', url);
  if (!replace) window.scrollTo(0, 0);
  render();
}

document.addEventListener('click', async (e) => {
  if (e.target.closest('[data-retry]')) return render();
  if (e.target.closest('[data-theme-toggle]')) {
    const next = document.documentElement.dataset.theme === 'night' ? 'paper' : 'night';
    document.documentElement.dataset.theme = next;
    setTheme(next);
    return shell(currentSection, !!document.querySelector('.admin-nav'));
  }
  if (e.target.closest('[data-sign-out]')) {
    await fetch('/api/auth/logout', { method: 'POST' });
    return signIn();
  }
  const link = e.target.closest('a[href^="/admin"]');
  if (!link || link.target || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  go(link.getAttribute('href'));
});
window.addEventListener('popstate', render);

// ---------- sign in ----------

function signIn() {
  shell(null, false);
  document.title = 'Sign in · Masdar admin';
  view().innerHTML = String(html`
    <div class="page signin">
      <h1 class="page-title">Moderator sign in</h1>
      <p class="muted">Only for Masdar moderators. Students never need an account.</p>
      <form class="form" data-signin>
        <label class="field"><span class="label">Password</span>
          <span class="password"><input name="password" type="password" required autocomplete="current-password">
          <button type="button" class="btn btn-ghost small" data-show aria-pressed="false">Show</button></span></label>
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="btn btn-primary btn-block">Sign in</button>
      </form>
    </div>`);
  const form = view().querySelector('[data-signin]');
  form.elements.password.focus();
  form.querySelector('[data-show]').addEventListener('click', (e) => {
    const shown = form.elements.password.type === 'text';
    form.elements.password.type = shown ? 'password' : 'text';
    e.currentTarget.setAttribute('aria-pressed', String(!shown));
    e.currentTarget.textContent = shown ? 'Show' : 'Hide';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = form.querySelector('.form-error');
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    const res = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: form.elements.password.value }),
    }).catch(() => null);
    button.disabled = false;
    if (res?.ok) return render();
    err.textContent = res?.status === 429 ? 'Too many tries. Wait 15 minutes and try again.'
      : res?.status === 401 ? 'That password isn’t right.' : 'Couldn’t reach Masdar. Try again.';
    err.hidden = false;
    form.elements.password.select();
  });
}

// ---------- overview ----------

async function overview() {
  const s = await api('GET', '/stats');
  const card = (href, label, value, sub, tone = '') => html`
    <a class="stat ${tone}" href="${href}"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="meta">${sub}</span></a>`;
  const maxType = Math.max(1, ...s.byType.map((x) => x.n));
  return {
    section: 'overview',
    title: 'Overview',
    content: html`
      <div class="page admin-page">
        <h1 class="page-title">Overview</h1>
        <div class="stats" data-stagger>
          ${card('/admin/review?tab=files', 'Files to review', s.pendingFiles, s.oldestFile ? `oldest: ${ago(s.oldestFile)}` : 'all caught up', s.pendingFiles ? 'attn' : '')}
          ${card('/admin/review?tab=courses', 'Courses to review', s.pendingCourses, s.pendingCourses ? 'requested by students' : 'all caught up', s.pendingCourses ? 'attn' : '')}
          ${card('/admin/review?tab=reports', 'Open reports', s.openReports, s.copyrightReports ? `${s.copyrightReports} copyright` : 'none about copyright', s.copyrightReports ? 'danger' : s.openReports ? 'attn' : '')}
          ${card('/admin/files?status=approved', 'Live files', s.liveFiles, `in ${s.liveCourses} courses`)}
          ${card('/admin/files', 'Downloads', s.downloads.toLocaleString('en'), 'all time')}
          ${card('/admin/files', 'Storage used', fileSize(s.storage) || '0 MB', 'uploads up to 1 GB each')}
        </div>
        <div class="overview-cols">
          <section class="admin-section" aria-labelledby="oldest-h">
            <h2 id="oldest-h">Oldest in the queue</h2>
            ${s.oldest.length ? html`<ul class="admin-rows" role="list">${s.oldest.map((f) => html`
              <li><a class="admin-row" href="/admin/review/file/${f._id}">
                <span class="row-text"><span class="row-title">${f.title} <span class="stamp">${typeLabel(f.type)}</span></span>
                <span class="row-meta">${code(f.courseCode)} · ${f.courseName || 'unknown course'} · ${f.fileSize ? fileSize(f.fileSize) : 'link'} · ${ago(f.uploadDate)}</span></span>
                <span class="btn btn-outline small">Review</span></a></li>`)}</ul>` : html`<p class="muted">Nothing waiting. 🎉</p>`}
          </section>
          <section class="admin-section" aria-labelledby="types-h">
            <h2 id="types-h">Live files by type</h2>
            <ul class="bars" role="list">${s.byType.map((x) => html`
              <li><span>${typeLabel(x.type)}</span><span class="track"><span style="width:${Math.round((x.n / maxType) * 100)}%"></span></span><span class="n">${x.n}</span></li>`)}</ul>
          </section>
          <section class="admin-section" aria-labelledby="declines-h">
            <h2 id="declines-h">Recently declined</h2>
            ${s.declines.length ? html`<ul class="admin-rows" role="list">${s.declines.map((d) => html`
              <li class="admin-row static"><span class="row-text"><span class="row-title">${d.title || d.courseCode}</span>
                <span class="row-meta">${d.kind === 'course' ? 'Course' : 'File'} · ${code(d.courseCode)} · ${DECLINE[d.reason] || d.reason}${d.note ? html` · “${d.note}”` : ''} · ${ago(d.createdAt)}</span></span></li>`)}</ul>`
              : html`<p class="muted">Nothing declined yet.</p>`}
          </section>
        </div>
      </div>`,
  };
}

// ---------- review queue ----------

function reviewList(queue, tab) {
  const seg = (key, label, n) => html`<a class="seg-btn" role="radio" href="/admin/review?tab=${key}" aria-checked="${String(tab === key)}">${label} <span class="count">${n}</span></a>`;
  const oldest = tab === 'files' ? queue.files[0] && `/admin/review/file/${queue.files[0]._id}`
    : tab === 'courses' ? queue.courses[0] && `/admin/review/course/${queue.courses[0]._id}` : null;
  let list;
  if (tab === 'courses') {
    list = queue.courses.map((c) => html`<li><a class="admin-row" href="/admin/review/course/${c._id}">
      <span class="row-text"><span class="row-title">${code(c.courseCode)} ${c.courseName}</span>
      <span class="row-meta">${departmentName(c.department, c.college)} · ${c.pendingFiles ? plural('files', c.pendingFiles) + ' waiting on it' : 'no files yet'} · ${ago(c.createdAt)}</span></span>${chevron(18)}</a></li>`);
  } else if (tab === 'reports') {
    list = queue.reports.map((r) => html`<li class="admin-row static report" data-report="${r._id}" data-file="${r.fileId}">
      <span class="row-text">
        <span class="row-title"><span class="pill ${r.reason === 'copyright' ? 'danger' : 'warn'}">${REPORT[r.reason] || r.reason}</span> ${r.title}</span>
        <span class="row-meta">${code(r.courseCode)} · ${ago(r.createdAt)}${r.openOnFile > 1 ? html` · ${r.openOnFile} open reports on this file` : ''}${r.fileStatus !== 'approved' ? ' · not live' : ''}</span>
        ${r.note ? html`<span class="report-note">“${r.note}”</span>` : ''}
      </span>
      <span class="report-actions">
        <a class="btn btn-ghost small" href="${fileHref(r.fileId, r.fileUrl)}" target="_blank" rel="noopener">Open file</a>
        <button type="button" class="btn btn-ghost small" data-edit-file="${r.fileId}">Edit</button>
        <button type="button" class="btn btn-ghost small danger-text" data-remove-file="${r.fileId}">Remove file</button>
        <button type="button" class="btn btn-outline small" data-dismiss="${r._id}">Dismiss</button>
      </span></li>`);
  } else {
    list = queue.files.map((f) => html`<li><a class="admin-row" href="/admin/review/file/${f._id}">
      <span class="row-text"><span class="row-title">${f.title} <span class="stamp">${typeLabel(f.type)}</span></span>
      <span class="row-meta">${code(f.courseCode)} · ${f.courseName || html`<span class="danger-text">course not on Masdar</span>`}
        ${f.courseStatus === 'pending' ? html` <span class="pill new">New course</span>` : ''}</span>
      <span class="row-meta">${f.fileSize ? fileSize(f.fileSize) : 'link'} · ${ago(f.uploadDate)}</span></span>${chevron(18)}</a></li>`);
  }
  return {
    section: 'review',
    title: 'Review',
    content: html`
      <div class="page admin-page narrow">
        <div class="admin-head"><h1 class="page-title">Review</h1>
          ${oldest ? html`<a class="btn btn-primary" href="${oldest}">Review the oldest</a>` : ''}</div>
        <div class="years" role="radiogroup" aria-label="Queue">
          ${seg('files', 'Files', queue.files.length)}${seg('courses', 'Courses', queue.courses.length)}${seg('reports', 'Reports', queue.reports.length)}
        </div>
        <p class="meta queue-note">${tab === 'reports' ? 'Oldest first. Dismiss when nothing needs to change; removing the file closes its reports.'
          : tab === 'courses' ? 'Oldest first. Declining a course also declines the files waiting on it.'
            : 'Oldest first. A file that brings a new course is approved together with it.'}</p>
        ${list.length ? html`<ul class="admin-rows" role="list" data-stagger>${list}</ul>`
          : html`<div class="empty-state"><div class="lattice" aria-hidden="true"></div><h2>All caught up</h2><p class="muted">Nothing in this queue.</p></div>`}
      </div>`,
    mount(root) {
      root.addEventListener('click', async (e) => {
        const dismiss = e.target.closest('[data-dismiss]');
        const edit = e.target.closest('[data-edit-file]');
        const remove = e.target.closest('[data-remove-file]');
        try {
          if (dismiss) {
            await api('POST', `/reports/${dismiss.dataset.dismiss}/dismiss`);
            toast('Report dismissed');
            render();
          } else if (edit) {
            editFile(await api('GET', `/files/${edit.dataset.editFile}`), render);
          } else if (remove) {
            removeFile(await api('GET', `/files/${remove.dataset.removeFile}`), render);
          }
        } catch (err) { failed(err); }
      });
    },
  };
}

function failed(err) {
  if (err instanceof SignedOut) return signIn();
  toast(err.message, { tone: 'danger' });
}

// One pending file.
async function fileItem(id, queue) {
  const f = await api('GET', `/files/${id}`);
  const i = queue.files.findIndex((x) => x._id === id);
  const next = queue.files[i + 1] || queue.files[i - 1];
  const newCourse = f.courseStatus === 'pending';
  const local = String(f.fileUrl).startsWith('/files/');
  return {
    section: 'review',
    title: f.title,
    content: html`
      <div class="page admin-page item-page">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="/admin/review?tab=files">Review</a>${chevron(14)}<a href="/admin/review?tab=files">Files</a>
          ${i >= 0 ? html`<span class="meta">· ${i + 1} of ${queue.files.length}</span>` : ''}</nav>
        <h1 class="page-title">${f.title}</h1>
        ${f.status !== 'pending' ? html`<p class="note-box">This file is already ${f.status === 'approved' ? 'live' : f.status}.</p>` : ''}
        ${newCourse ? html`<div class="new-course">
          <span class="group-label">New course in this submission</span>
          <strong>${code(f.courseCode)} ${f.courseName}</strong>
          <span class="muted">${f.college || ''}${f.department ? `, ${departmentName(f.department, f.college)}` : ''}</span>
          <span class="meta">Approving adds the course and the file together.</span></div>` : ''}
        ${!f.courseId ? html`<p class="form-error">The course ${f.courseCode} is not on Masdar (it may have been declined). Fix the course code below or decline the file.</p>` : ''}
        <div class="item-cols">
          <form class="form" data-file-form>${fileFields(f)}</form>
          <aside class="item-facts">
            <dl class="summary">
              <div><dt>File</dt><dd>${f.fileName || '—'}</dd></div>
              <div><dt>Size</dt><dd>${f.fileSize ? fileSize(f.fileSize) : local ? '—' : 'External link'}</dd></div>
              <div><dt>Sent</dt><dd>${ago(f.uploadDate)}</dd></div>
              <div><dt>Answer by email</dt><dd>Not yet available</dd></div>
            </dl>
            <a class="btn btn-outline btn-block" href="${fileHref(f._id, f.fileUrl)}" target="_blank" rel="noopener">${icon('link', 20)}Open the file to check it</a>
          </aside>
        </div>
        <div class="item-actions">
          <button type="button" class="btn btn-outline" data-decline>Decline</button>
          <button type="button" class="btn btn-primary" data-approve>${newCourse ? 'Approve both' : 'Approve'}</button>
        </div>
      </div>`,
    mount(root) {
      const form = root.querySelector('[data-file-form]');
      const after = (msg) => { toast(msg); go(next ? `/admin/review/file/${next._id}` : '/admin/review?tab=files', { replace: true }); window.scrollTo(0, 0); };
      root.querySelector('[data-approve]').addEventListener('click', async (e) => {
        const button = e.currentTarget; // currentTarget is gone after the first await
        if (!form.reportValidity()) return;
        button.disabled = true;
        try {
          await saveFile(f, form);
          // The course code may just have changed: decide "approve both" on the saved file.
          const saved = await api('GET', `/files/${id}`);
          const withCourse = saved.courseStatus === 'pending';
          await api('POST', `/files/${id}/approve`, { withCourse });
          after(withCourse ? `${saved.courseCode} and the file are live` : 'Approved. It goes live within a minute.');
        } catch (err) { button.disabled = false; failed(err); }
      });
      root.querySelector('[data-decline]').addEventListener('click', () => declineSheet({
        label: `${f.title} · ${f.courseCode}${newCourse ? ' (new course)' : ''}`,
        url: `/files/${id}/decline`,
        done: () => after('Declined'),
      }));
    },
  };
}

function fileFields(f) {
  const year = new Date().getFullYear();
  return html`
    <label class="field"><span class="label">Title</span><input name="title" required maxlength="200" value="${f.title}"></label>
    <div class="field-row">
      <label class="field grow"><span class="label">Type</span><select name="type" required>${options(TYPES, f.type, typeLabel)}</select></label>
      <label class="field year-field"><span class="label">Year</span><input name="year" type="number" min="1977" max="${year + 1}" value="${f.year ?? ''}" dir="ltr"></label>
      <label class="field grow"><span class="label">Semester</span><select name="semester"><option value="">Not set</option>${options(SEMESTERS, f.semester, semesterLabel)}</select></label>
    </div>
    <label class="field"><span class="label">Course code</span><input name="courseCode" required value="${f.courseCode}" dir="ltr"></label>
    <label class="field"><span class="label">Description</span><textarea name="description" rows="2" maxlength="2000">${f.description || ''}</textarea></label>
    <label class="field"><span class="label">Tags</span><input name="tags" value="${(f.tags || []).join(', ')}" placeholder="Separated by commas"></label>`;
}

// PUT only what changed.
async function saveFile(f, form, extra = {}) {
  const v = Object.fromEntries(new FormData(form));
  const next = {
    title: v.title.trim(), type: v.type, year: v.year ? Number(v.year) : null, semester: v.semester || null,
    courseCode: v.courseCode.trim(), description: v.description.trim(),
    tags: v.tags.split(',').map((x) => x.trim()).filter(Boolean), ...extra,
  };
  const changed = Object.fromEntries(Object.entries(next).filter(([k, val]) => JSON.stringify(val) !== JSON.stringify(k === 'description' ? f[k] || '' : f[k] ?? null)));
  if (Object.keys(changed).length) await api('PUT', `/resources/${f._id}`, changed);
  return changed;
}

function declineSheet({ label, url, warn, done }) {
  openSheet({
    label: 'Why decline?',
    body: html`
      <form class="report-form" novalidate>
        <div class="sheet-head"><h2>Why decline?</h2><p class="sub">${label}</p></div>
        ${warn ? html`<p class="note-box warn">${warn}</p>` : ''}
        <fieldset class="choices"><legend class="sr-only">Reason</legend>
          ${Object.entries(DECLINE).map(([k, l]) => html`<label class="choice"><input type="radio" name="reason" value="${k}" required><span>${l}</span></label>`)}
        </fieldset>
        <label class="field"><span class="sr-only">Note (optional)</span>
          <textarea name="note" rows="3" maxlength="500" placeholder="Note for other moderators (optional)"></textarea></label>
        <p class="meta">The reason is kept with the decision. Emailing it to the contributor comes later.</p>
        <p class="form-error" role="alert" hidden></p>
        <div class="sheet-actions">
          <button type="submit" class="btn btn-danger btn-block">Decline</button>
          <button type="button" class="btn btn-ghost btn-block" data-close>Cancel</button>
        </div>
      </form>`,
    onMount(d, close) {
      const form = d.querySelector('form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = form.querySelector('.form-error');
        const data = new FormData(form);
        if (!data.get('reason')) { err.textContent = 'Choose why it is declined.'; err.hidden = false; return; }
        form.querySelector('[type=submit]').disabled = true;
        try {
          await api('POST', url, { reason: data.get('reason'), note: String(data.get('note') || '') });
          close();
          done();
        } catch (e2) {
          form.querySelector('[type=submit]').disabled = false;
          if (e2 instanceof SignedOut) { close(); return signIn(); }
          err.textContent = e2.message; err.hidden = false;
        }
      });
    },
  });
}

// One pending course.
async function courseItem(id, queue) {
  const list = await api('GET', '/course-list?status=pending');
  const c = list.find((x) => x._id === id) || (await api('GET', '/course-list')).find((x) => x._id === id);
  if (!c) return { section: 'review', title: 'Not found', content: html`<div class="page narrow"><h1 class="page-title">This course is gone</h1><p><a href="/admin/review?tab=courses">Back to the queue</a></p></div>` };
  const i = queue.courses.findIndex((x) => x._id === id);
  const next = queue.courses[i + 1] || queue.courses[i - 1];
  const waiting = queue.files.filter((f) => f.courseId === id);
  return {
    section: 'review',
    title: c.courseCode,
    content: html`
      <div class="page admin-page item-page narrow">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="/admin/review?tab=courses">Review</a>${chevron(14)}<a href="/admin/review?tab=courses">Courses</a>
          ${i >= 0 ? html`<span class="meta">· ${i + 1} of ${queue.courses.length}</span>` : ''}</nav>
        <h1 class="page-title">${code(c.courseCode)} ${c.courseName}</h1>
        ${c.status !== 'pending' ? html`<p class="note-box">This course is already live.</p>` : ''}
        <form class="form" data-course-form>${courseFields(c)}</form>
        ${waiting.length ? html`<section class="admin-section"><h2>Files waiting on this course</h2><ul class="admin-rows" role="list">
          ${waiting.map((f) => html`<li><a class="admin-row" href="/admin/review/file/${f._id}"><span class="row-text"><span class="row-title">${f.title} <span class="stamp">${typeLabel(f.type)}</span></span>
          <span class="row-meta">${f.fileSize ? fileSize(f.fileSize) : 'link'} · ${ago(f.uploadDate)}</span></span>${chevron(18)}</a></li>`)}</ul>
          <p class="meta">Approving the course alone doesn’t publish these; review each file (or use “Approve both” on a file).</p></section>` : ''}
        <div class="item-actions">
          <button type="button" class="btn btn-outline" data-decline>Decline</button>
          <button type="button" class="btn btn-primary" data-approve>Approve course</button>
        </div>
      </div>`,
    mount(root) {
      const form = root.querySelector('[data-course-form]');
      const after = (msg) => { toast(msg); go(next ? `/admin/review/course/${next._id}` : '/admin/review?tab=courses', { replace: true }); window.scrollTo(0, 0); };
      root.querySelector('[data-approve]').addEventListener('click', async (e) => {
        const button = e.currentTarget;
        if (!form.reportValidity()) return;
        button.disabled = true;
        try {
          await saveCourse(c, form);
          await api('PUT', `/courses/${id}/approve`);
          after(`${c.courseCode} is live`);
        } catch (err) { button.disabled = false; failed(err); }
      });
      root.querySelector('[data-decline]').addEventListener('click', () => declineSheet({
        label: `${c.courseCode} ${c.courseName}`,
        url: `/courses/${id}/decline`,
        warn: waiting.length ? `This also declines ${plural('files', waiting.length)} waiting on this course.` : '',
        done: () => after('Course declined'),
      }));
    },
  };
}

function courseFields(c) {
  const depts = Object.keys(COLLEGES[c.college]?.departments || {});
  return html`
    <div class="field-row">
      <label class="field code-field"><span class="label">Code</span><input name="courseCode" required value="${c.courseCode}" dir="ltr"></label>
      <label class="field grow"><span class="label">Name</span><input name="courseName" required maxlength="150" value="${c.courseName}"></label>
    </div>
    <label class="field"><span class="label">College</span><select name="college" required data-college>
      <option value="">Choose…</option>${options(Object.keys(COLLEGES), c.college)}</select></label>
    <label class="field"><span class="label">Department</span><select name="department" required data-dept>
      <option value="">Choose…</option>${options(depts.includes(c.department) || !c.department ? depts : [c.department, ...depts], c.department, (d) => departmentName(d, c.college))}</select></label>`;
}

function wireCollege(form) {
  const college = form.querySelector('[data-college]');
  college?.addEventListener('change', () => {
    const depts = Object.keys(COLLEGES[college.value]?.departments || {});
    form.querySelector('[data-dept]').innerHTML = String(html`<option value="">Choose…</option>${options(depts, '', (d) => departmentName(d, college.value))}`);
  });
}

async function saveCourse(c, form) {
  const v = Object.fromEntries(new FormData(form));
  const changed = Object.fromEntries(['courseCode', 'courseName', 'college', 'department']
    .map((k) => [k, String(v[k] || '').trim()]).filter(([k, val]) => val !== (c[k] || '')));
  if (Object.keys(changed).length) await api('PUT', `/courses/${c._id}`, changed);
}

// ---------- tables ----------

async function coursesTable(q) {
  const params = new URLSearchParams({ q: q.get('q') || '', status: q.get('status') || '' });
  const list = await api('GET', `/course-list?${params}`);
  return {
    section: 'courses',
    title: 'Courses',
    content: html`
      <div class="page admin-page">
        <div class="admin-head"><h1 class="page-title">Courses</h1><button type="button" class="btn btn-primary" data-add-course>${icon('plus', 20)}Add a course</button></div>
        <form class="form filters" data-filters>
          <label class="field grow"><span class="label">Search courses</span><input name="q" type="search" value="${q.get('q') || ''}" placeholder="Code or name"></label>
          <label class="field"><span class="label">Status</span><select name="status"><option value="">All</option>${options(STATUSES, q.get('status'), (s) => (s === 'approved' ? 'Live' : 'In review'))}</select></label>
        </form>
        <p class="meta">${plural('courses', list.length)}</p>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Code</th><th>Name</th><th>Department</th><th class="num">Files</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${list.map((c) => html`<tr data-id="${c._id}">
            <td>${code(c.courseCode)}</td>
            <td class="strong" data-label="Name">${c.courseName}</td>
            <td data-label="Department">${departmentName(c.department, c.college) || '—'}</td>
            <td class="num" data-label="Files">${c.files}${c.pendingFiles ? html` <span class="meta">(${c.pendingFiles} in review)</span>` : ''}</td>
            <td>${pill(c.status)}</td>
            <td class="actions">
              ${c.status === 'approved' ? html`<a class="icon-btn" href="/c/${encodeURIComponent(c.courseCode.replace(/\s+/g, ''))}" target="_blank" rel="noopener" aria-label="Open ${c.courseCode} on the site">${icon('link', 18)}</a>` : ''}
              <button type="button" class="btn btn-ghost small" data-edit aria-label="Edit ${c.courseCode}">Edit</button>
              <button type="button" class="btn btn-ghost small danger-text" data-delete aria-label="Delete ${c.courseCode}">Delete</button>
            </td></tr>`)}</tbody>
        </table></div>
      </div>`,
    mount(root) {
      filters(root, '/admin/courses');
      root.querySelector('[data-add-course]').addEventListener('click', () => courseSheet(null));
      root.querySelector('tbody').addEventListener('click', (e) => {
        const row = e.target.closest('tr');
        const c = row && list.find((x) => x._id === row.dataset.id);
        if (!c) return;
        if (e.target.closest('[data-edit]')) courseSheet(c);
        if (e.target.closest('[data-delete]')) {
          if (c.files) return toast(`${c.courseCode} still has ${plural('files', c.files)}. Move or delete them first.`, { tone: 'danger' });
          if (!confirm(`Delete ${c.courseCode} ${c.courseName}? This can’t be undone.`)) return;
          api('DELETE', `/courses/${c._id}`).then(() => { toast('Course deleted'); render(); }, failed);
        }
      });
    },
  };
}

function courseSheet(c) {
  openSheet({
    label: c ? `Edit ${c.courseCode}` : 'Add a course',
    body: html`<form class="form" novalidate>
      <div class="sheet-head"><h2>${c ? html`Edit ${code(c.courseCode)}` : 'Add a course'}</h2>${c ? '' : html`<p class="sub">It goes live right away.</p>`}</div>
      ${courseFields(c || { courseCode: '', courseName: '', college: '', department: '' })}
      <p class="form-error" role="alert" hidden></p>
      <div class="sheet-actions"><button type="submit" class="btn btn-primary btn-block">${c ? 'Save' : 'Add course'}</button>
        <button type="button" class="btn btn-ghost btn-block" data-close>Cancel</button></div></form>`,
    onMount(d, close) {
      const form = d.querySelector('form');
      wireCollege(form);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!form.reportValidity()) return;
        try {
          if (c) await saveCourse(c, form);
          else await api('POST', '/courses', { ...Object.fromEntries(new FormData(form)), status: 'approved' });
          close();
          toast(c ? 'Saved' : 'Course added');
          render();
        } catch (err) {
          if (err instanceof SignedOut) { close(); return signIn(); }
          const el = form.querySelector('.form-error'); el.textContent = err.message; el.hidden = false;
        }
      });
    },
  });
}

async function filesTable(q) {
  const params = new URLSearchParams({ q: q.get('q') || '', status: q.get('status') || '', type: q.get('type') || '' });
  const list = await api('GET', `/files?${params}`);
  return {
    section: 'files',
    title: 'Files',
    content: html`
      <div class="page admin-page">
        <div class="admin-head"><h1 class="page-title">Files</h1><a class="btn btn-primary" href="/contribute/file" target="_blank" rel="noopener">${icon('plus', 20)}Add a file</a></div>
        <form class="form filters" data-filters>
          <label class="field grow"><span class="label">Search files</span><input name="q" type="search" value="${q.get('q') || ''}" placeholder="Title, course code or tag"></label>
          <label class="field"><span class="label">Status</span><select name="status"><option value="">All</option>${options(STATUSES, q.get('status'), (s) => (s === 'approved' ? 'Live' : 'In review'))}</select></label>
          <label class="field"><span class="label">Type</span><select name="type"><option value="">All types</option>${options(TYPES, q.get('type'), typeLabel)}</select></label>
        </form>
        <p class="meta">${plural('files', list.length)}${list.length >= 200 ? ' (first 200; search to narrow down)' : ''}</p>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Title</th><th>Course</th><th>Type</th><th class="num">Year</th><th class="num">Size</th><th class="num">Downloads</th><th class="num">Helped</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${list.map((f) => html`<tr data-id="${f._id}">
            <td class="strong">${f.title}</td>
            <td>${code(f.courseCode)}</td>
            <td data-label="Type">${typeLabel(f.type)}</td>
            <td class="num" data-label="Year">${f.year || '–'}</td>
            <td class="num" data-label="Size">${f.fileSize ? fileSize(f.fileSize) : 'link'}</td>
            <td class="num" data-label="Downloads">${f.downloads}</td>
            <td class="num" data-label="Helped">${f.helpful}</td>
            <td>${pill(f.status)}</td>
            <td class="actions">
              <a class="icon-btn" href="${fileHref(f._id, f.fileUrl)}" target="_blank" rel="noopener" aria-label="Open ${f.title}">${icon('link', 18)}</a>
              <button type="button" class="btn btn-ghost small" data-edit aria-label="Edit ${f.title}">Edit</button>
              <button type="button" class="btn btn-ghost small danger-text" data-delete aria-label="Delete ${f.title}">Delete</button>
            </td></tr>`)}</tbody>
        </table></div>
      </div>`,
    mount(root) {
      filters(root, '/admin/files');
      root.querySelector('tbody').addEventListener('click', (e) => {
        const row = e.target.closest('tr');
        const f = row && list.find((x) => x._id === row.dataset.id);
        if (!f) return;
        if (e.target.closest('[data-edit]')) editFile(f, render);
        if (e.target.closest('[data-delete]')) removeFile(f, render);
      });
    },
  };
}

// Filters update the URL (so the view can be shared and survives a reload) as you type.
function filters(root, base) {
  const form = root.querySelector('[data-filters]');
  let timer;
  const apply = () => {
    const p = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
    go(`${base}${p.toString() ? `?${p}` : ''}`, { replace: true });
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); apply(); });
  form.addEventListener('change', apply);
  form.querySelector('[name=q]').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(apply, 350); });
  // Keep the caret in the search field after the list re-renders.
  if (document.activeElement === document.body && form.elements.q.value) {
    form.elements.q.focus();
    form.elements.q.setSelectionRange(form.elements.q.value.length, form.elements.q.value.length);
  }
}

function editFile(f, after) {
  openSheet({
    label: `Edit ${f.title}`,
    body: html`<form class="form" novalidate>
      <div class="sheet-head"><h2>Edit file</h2><p class="sub">${f.fileName || f.fileUrl}</p></div>
      ${fileFields(f)}
      <label class="field"><span class="label">Status</span><select name="status">${options(STATUSES, f.status, (s) => (s === 'approved' ? 'Live' : 'In review'))}</select></label>
      <p class="form-error" role="alert" hidden></p>
      <div class="sheet-actions"><button type="submit" class="btn btn-primary btn-block">Save</button>
        <button type="button" class="btn btn-ghost btn-block" data-close>Cancel</button></div></form>`,
    onMount(d, close) {
      const form = d.querySelector('form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!form.reportValidity()) return;
        try {
          const changed = await saveFile(f, form, { status: form.elements.status.value });
          close();
          toast(Object.keys(changed).length ? 'Saved' : 'Nothing changed');
          after();
        } catch (err) {
          if (err instanceof SignedOut) { close(); return signIn(); }
          const el = form.querySelector('.form-error'); el.textContent = err.message; el.hidden = false;
        }
      });
    },
  });
}

function removeFile(f, after) {
  if (!confirm(`Delete “${f.title}” (${f.courseCode})? The upload is removed too and its reports close. This can’t be undone.`)) return;
  api('DELETE', `/resources/${f._id}`).then(() => { toast('File deleted'); after(); }, failed);
}

// Let theme follow the saved choice and go.
if (getTheme()) document.documentElement.dataset.theme = getTheme();
render();
