import { html } from '../html.js';
import { icon, chevron } from '../icons.js';
import { t, plural, relativeDay, fileSize, fileFormat, typeLabel, typesLabel, semesterLabel } from '../i18n.js';
import { href } from '../router.js';
import { loadCourse, loadCourses, normCode, prettyCode } from '../data.js';
import { collegeName, departmentName, collegeShort, slug } from '../qu.js';
import * as store from '../store.js';
import { stagger } from '../motion.js';
import { toast } from '../sheet.js';
import { code } from '../components.js';
import { helpfulButton, toggleHelpful, shareSheet, reportSheet, fileActionsSheet } from '../actions.js';
import { archivePane } from './archive.js';
import { courseMain as courseMainSkeleton } from '../skeleton.js';
import { stagger as staggerIn, replay } from '../motion.js';

// Course page: /c/:code?type=&year=
//   desktop: archive pane · the department's courses · the course
//   tablet:  the department's courses · the course
//   phone:   the course, with back + search docked above the tab bar

const TYPE_ORDER = ['exam', 'lecture-notes', 'assignment', 'solution', 'other'];

export async function render({ params, query }) {
  const wanted = normCode(params[0]);
  let data;
  try {
    data = await loadCourse(wanted);
  } catch (e) {
    if (e.status === 404) return notFound(wanted);
    throw e;
  }
  const courses = await loadCourses();
  const { course, resources, generated = 0 } = data;
  const c = normCode(course.courseCode);

  const files = [...resources].sort((a, b) =>
    (b.helpful || 0) - (a.helpful || 0) || (b.year || 0) - (a.year || 0) || new Date(b.uploadDate) - new Date(a.uploadDate));
  // The department's courses with files, plus this one even before its first file.
  const deptCourses = courses.filter((x) => x.department === course.department && (x.resourceCount > 0 || normCode(x.courseCode) === c));
  const deptHref = course.college && course.department
    ? href(`/archive/${slug(course.college)}/${slug(course.department)}`) : href('/archive');

  // Seen files, for the "N new" pill on saved courses.
  store.markSeen(c, files.map((f) => f._id));

  const latest = files.reduce((m, f) => (new Date(f.uploadDate) > m ? new Date(f.uploadDate) : m), new Date(0));
  const metaBits = [
    plural('files', files.length),
    files.length ? t('course.lastAdded', { when: relativeDay(latest).toLowerCase() }) : '',
  ].filter(Boolean).join(' · ');
  const placeBits = [collegeName(course.college), departmentName(course.department, course.college)].filter(Boolean).join(' · ');
  const saved = store.isSaved(c);

  const state = {
    type: TYPE_ORDER.includes(query.get('type')) ? query.get('type') : 'all',
    year: query.get('year') || 'all',
  };

  const content = html`
    <div class="course-layout">
      <nav class="pane archive-pane" aria-label="${t('archive.title')}">${archivePane(courses, course)}</nav>
      <section class="pane dept-pane" aria-labelledby="dept-h" data-dept="${course.department || ''}">
        <div class="pane-head">
          <h2 id="dept-h">${departmentName(course.department, course.college) || t('archive.title')}</h2>
          <span class="meta">${plural('courses', deptCourses.length)}</span>
        </div>
        <ul class="course-list" role="list">
          ${deptCourses.map((x) => courseLink(x, normCode(x.courseCode) === c))}
        </ul>
      </section>

      <article class="course-main">
        <nav class="crumbs" aria-label="${t('common.breadcrumb')}">
          <a href="${href('/archive')}">${t('archive.title')}</a>
          ${course.college ? html`${chevron(14)}<a href="${href(`/archive/${slug(course.college)}`)}">${collegeShort(course.college)}</a>` : ''}
          ${course.department ? html`${chevron(14)}<a href="${deptHref}">${departmentName(course.department, course.college)}</a>` : ''}
        </nav>

        <header class="course-head">
          <div class="course-title">
            ${course.courseName ? code(c) : ''}
            <h1>${course.courseName || prettyCode(c)}</h1>
            <p class="meta"><span class="place">${placeBits} · </span>${metaBits}</p>
          </div>
          <div class="course-actions">
            <button type="button" class="btn btn-ghost" data-act="save" aria-pressed="${String(saved)}">${icon(saved ? 'savedFill' : 'saved', 20)}<span>${saved ? t('course.saved') : t('course.save')}</span></button>
            <button type="button" class="btn btn-ghost" data-act="share">${icon('share', 20)}<span>${t('course.share')}</span></button>
            <a class="btn btn-primary add-file" href="${href(`/contribute/file?course=${encodeURIComponent(c)}`)}">${icon('plus', 20)}<span>${t('course.addFile')}</span></a>
          </div>
        </header>

        ${files.length ? html`
          <div class="tabs" role="tablist" aria-label="${t('course.fileTypes')}" data-tabs></div>
          <div class="years" role="radiogroup" aria-label="${t('course.year')}" data-years></div>
          <ul class="file-list" role="list" data-files data-stagger></ul>` : emptyState(c)}
      </article>
    </div>`;

  function mount(root) {
    const tabsEl = root.querySelector('[data-tabs]');
    const yearsEl = root.querySelector('[data-years]');
    const listEl = root.querySelector('[data-files]');

    const draw = (animate) => {
      if (!listEl) return;
      const types = TYPE_ORDER.filter((ty) => files.some((f) => f.type === ty));
      const ofType = state.type === 'all' ? files : files.filter((f) => f.type === state.type);
      const years = [...new Set(ofType.map((f) => f.year).filter(Boolean))].sort((a, b) => b - a);
      if (state.year !== 'all' && !years.includes(Number(state.year))) state.year = 'all';
      const shown = state.year === 'all' ? ofType : ofType.filter((f) => String(f.year) === String(state.year));

      tabsEl.innerHTML = String(html`
        ${tab('all', t('course.all'), files.length)}
        ${types.map((ty) => tab(ty, typesLabel(ty), files.filter((f) => f.type === ty).length))}`);
      yearsEl.hidden = years.length < 2;
      yearsEl.innerHTML = String(html`
        ${yearBtn('all', t('course.allYears'))}${years.map((y) => yearBtn(String(y), String(y)))}`);
      listEl.innerHTML = String(shown.length
        ? html`${shown.map((f) => fileRow(f, course, generated))}`
        : html`<li class="empty-line">${t('course.noFilesForYear')}</li>`);
      if (animate) stagger(root);

      const url = new URL(location.href);
      url.searchParams.delete('type'); url.searchParams.delete('year');
      if (state.type !== 'all') url.searchParams.set('type', state.type);
      if (state.year !== 'all') url.searchParams.set('year', state.year);
      history.replaceState(null, '', url.pathname + url.search);
    };
    const tab = (key, label, n) => html`<button type="button" role="tab" class="tab-btn" data-type="${key}" aria-selected="${String(state.type === key)}">${label} <span class="count">${n}</span></button>`;
    const yearBtn = (key, label) => html`<button type="button" role="radio" class="seg-btn" data-year="${key}" aria-checked="${String(state.year === key)}">${label}</button>`;

    draw(false);

    // On the course column only: it's replaced when moving to another course (see patch below).
    root.querySelector('.course-main').addEventListener('click', (e) => {
      const ty = e.target.closest('[data-type]');
      if (ty) { state.type = ty.dataset.type; state.year = 'all'; return draw(true); }
      const yr = e.target.closest('[data-year]');
      if (yr) { state.year = yr.dataset.year; return draw(true); }
      const act = e.target.closest('[data-act]');
      if (!act) return;
      const f = files.find((x) => x._id === act.closest('[data-file]')?.dataset.file);
      const file = f && asFile(f);
      if (act.dataset.act === 'save') return toggleSave(act, c);
      if (act.dataset.act === 'share') return shareSheet(course, file);
      if (act.dataset.act === 'report' && file) return reportSheet(file);
      if (act.dataset.act === 'more' && file) return fileActionsSheet(file, course, generated);
      if (act.dataset.act === 'helpful' && file) return toggleHelpful(file, generated);
    });
    // Arrow keys move between tabs.
    tabsEl?.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const tabs = [...tabsEl.querySelectorAll('[role="tab"]')];
      const i = tabs.indexOf(document.activeElement);
      const step = (e.key === 'ArrowRight') === (document.documentElement.dir !== 'rtl') ? 1 : -1;
      tabs[(i + step + tabs.length) % tabs.length]?.click();
      tabsEl.querySelector('[aria-selected="true"]')?.focus();
    });
  }

  return { title: [prettyCode(c), course.courseName].filter(Boolean).join(' · '), section: 'archive', dock: true, back: deptHref, content, mount };
}

// Files from course JSON use API field names; actions work on the compact shape.
const asFile = (f) => ({
  id: f._id, code: f.courseCode, title: f.title, type: f.type, year: f.year, semester: f.semester,
  url: f.fileUrl, name: f.fileName, size: f.fileSize, downloads: f.downloads, helpful: f.helpful,
});

function fileRow(r, course, generated) {
  const f = asFile(r);
  const local = String(f.url || '').startsWith('/files/');
  const dl = local ? html`download` : html`target="_blank" rel="noopener noreferrer"`;
  const meta = [
    [semesterLabel(f.semester), f.year].filter(Boolean).join(' '),
    fileFormat(f.name, f.url), fileSize(f.size), plural('downloads', f.downloads),
  ].filter(Boolean);
  return html`
    <li class="file-row" data-file="${f.id}">
      <span class="file-icon" aria-hidden="true">${icon('file', 22)}</span>
      <a class="file-main" href="${f.url}" data-download="${f.id}" ${dl} aria-label="${t('file.download', { title: f.title, format: fileFormat(f.name, f.url), size: fileSize(f.size) || '—' })}">
        <span class="file-text">
          <span class="file-title"><span>${f.title}</span><span class="stamp">${typeLabel(f.type)}</span></span>
          <span class="file-meta">${meta.map((m, i) => html`${i ? ' · ' : ''}<bdi>${m}</bdi>`)}</span>
        </span>
        <span class="file-dl-icon" aria-hidden="true">${icon('download', 20)}</span>
      </a>
      <div class="file-tools">
        ${helpfulButton(f, generated)}
        <button type="button" class="icon-btn" data-act="share" aria-label="${t('course.shareFile', { title: f.title })}">${icon('share', 20)}</button>
        <button type="button" class="icon-btn" data-act="report" aria-label="${t('course.reportFile', { title: f.title })}">${icon('flag', 20)}</button>
        <a class="btn btn-outline dl" href="${f.url}" data-download="${f.id}" ${dl}>${icon('download', 20)}${t('course.download')}</a>
      </div>
      <button type="button" class="icon-btn more" data-act="more" aria-label="${t('course.moreFor', { title: f.title })}">${icon('more', 22)}</button>
    </li>`;
}

function courseLink(x, current) {
  const c = normCode(x.courseCode);
  return html`<li><a class="course-link" href="${href(`/c/${encodeURIComponent(c)}`)}" ${current ? html`aria-current="page"` : ''}>
    ${code(c)}<span class="name">${x.courseName}</span><span class="n">${x.resourceCount}</span></a></li>`;
}

function emptyState(c) {
  return html`
    <section class="empty-state" aria-labelledby="empty-h">
      <div class="lattice" aria-hidden="true"></div>
      <h2 id="empty-h">${t('course.emptyTitle')}</h2>
      <p class="muted">${t('course.emptyBody')}</p>
      <a class="btn btn-primary" href="${href(`/contribute/file?course=${encodeURIComponent(c)}`)}">${icon('plus', 20)}${t('course.emptyCta')}</a>
      <p class="meta">${t('course.emptyShare')}</p>
    </section>`;
}

function notFound(c) {
  return {
    title: prettyCode(c),
    section: 'archive',
    dock: true,
    back: href('/search'),
    content: html`
      <div class="page narrow">
        <section class="empty-state" aria-labelledby="none-h">
          <div class="lattice" aria-hidden="true"></div>
          <h1 id="none-h">${t('course.noneTitle', { code: prettyCode(c) })}</h1>
          <p class="muted">${t('course.noneBody')}</p>
          <a class="btn btn-primary btn-block" href="${href(`/contribute/file?course=${encodeURIComponent(c)}`)}">${t('search.shareFor', { code: prettyCode(c) })}</a>
          <a class="btn btn-outline btn-block" href="${href(`/contribute/course?code=${encodeURIComponent(c)}`)}">${t('search.request')}</a>
        </section>
      </div>`,
  };
}

function toggleSave(btn, c) {
  const on = store.toggleSaved(c);
  btn.setAttribute('aria-pressed', String(on));
  btn.innerHTML = String(html`${icon(on ? 'savedFill' : 'saved', 20)}<span>${on ? t('course.saved') : t('course.save')}</span>`);
  toast(on ? t('course.savedToast') : t('course.unsavedToast'));
}

// Moving from one course page to another: only the course column changes. The side panes stay
// (the department pane is replaced only when the department changes) and only the column shows
// a loading state. Returns the page, or null to fall back to a full render (e.g. no such course).
export async function patch(ctx, root, current) {
  const main = root.querySelector('.course-main');
  if (!main || !root.querySelector('.course-layout')) return null;
  // The clicked course is highlighted at once, not after it loads.
  const here = location.pathname.replace(/^\/ar/, '');
  root.querySelectorAll('.dept-pane .course-link').forEach((a) => {
    if (a.getAttribute('href').replace(/^\/ar/, '') === here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const slow = setTimeout(() => { if (current()) main.innerHTML = String(courseMainSkeleton()); }, 150);
  let page;
  try { page = await render(ctx); } finally { clearTimeout(slow); }
  if (!current()) return page; // a newer navigation won; it does the rendering
  const next = document.createElement('div');
  next.innerHTML = String(page.content);
  const nextMain = next.querySelector('.course-main');
  if (!nextMain) return null;
  const dept = (el) => el.querySelector('.dept-pane')?.dataset.dept;
  if (dept(next) !== dept(root)) {
    root.querySelector('.dept-pane').replaceWith(next.querySelector('.dept-pane'));
    root.querySelector('.archive-pane').replaceWith(next.querySelector('.archive-pane'));
  }
  main.replaceWith(nextMain);
  replay(nextMain, 'm-page');
  staggerIn(nextMain);
  page.mount?.(root);
  return page;
}
