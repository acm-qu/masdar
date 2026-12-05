import { html, esc, raw } from '../html.js';
import { icon, chevron } from '../icons.js';
import { t, plural, typeLabel, fileSize, relativeDay } from '../i18n.js';
import { href } from '../router.js';
import { loadCourses, catalogue, normCode, prettyCode } from '../data.js';
import { currentCollege, currentMajor } from '../collegePicker.js';
import { collegeName, departmentName } from '../qu.js';
import { setCollege, setMajor } from '../store.js';
import { code, downloadButton } from '../components.js';

// Search courses and files as you type, entirely in the browser against the static index.
//   /search?q=cmps 251 fin    courses and files matching every word
//   /search?sort=downloads    all files, most downloaded first ("See all" on Home)
//   /search?sort=recent       all files, newest first
// Course codes match with or without the space (cmps251 = CMPS 251). On phones the field sits
// where the search dock is and the best match is listed closest to it.

const MAX_COURSES = 8;
const MAX_FILES = 40;

export async function render({ query }) {
  const all = await loadCourses();
  const college = currentCollege(all); // chosen on Home
  const major = currentMajor(all);
  const { courses, files } = await catalogue(college, major);
  const byCode = new Map(courses.map((c) => [normCode(c.courseCode), c]));
  const sort = query.get('sort');
  let q = query.get('q') || '';

  const content = html`
    <div class="page narrow search-page">
      <h1 class="sr-only">${t('search.title')}</h1>
      <form class="search-box" role="search" data-search-live>
        <div class="search-field big">
          ${icon('search', 24)}
          <input type="search" name="q" value="${q}" aria-label="${t('search.label')}" placeholder="${t('search.placeholder')}"
            autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-controls="search-results">
          <button type="button" class="icon-btn clear" data-clear aria-label="${t('search.clear')}" ${q ? '' : html`hidden`}>${icon('close', 20)}</button>
        </div>
        <a class="cancel" href="${href('/')}" data-cancel>${t('common.cancel')}</a>
      </form>
      ${college ? html`<p class="filter-note">${t('search.inCollege', { college: major ? departmentName(major, college) : collegeName(college) })}
        <button type="button" class="text-btn" data-all-colleges>${t('search.allColleges')}</button></p>` : ''}
      <div id="search-results" class="results" aria-live="polite"></div>
    </div>`;

  function mount(root) {
    const input = root.querySelector('input[name="q"]');
    root.querySelector('[data-all-colleges]')?.addEventListener('click', () => {
      setCollege(null);
      setMajor(null);
      dispatchEvent(new PopStateEvent('popstate')); // re-render this page without the filter
    });
    const out = root.querySelector('#search-results');
    const clear = root.querySelector('[data-clear]');
    const update = (animate) => {
      q = input.value;
      clear.hidden = !q;
      out.innerHTML = String(results(q.trim(), sort, courses, files, byCode));
      const url = new URL(location.href);
      if (q.trim()) url.searchParams.set('q', q.trim()); else url.searchParams.delete('q');
      history.replaceState(null, '', url.pathname + url.search);
      if (animate) out.querySelectorAll('[data-stagger] > *').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 7)));
    };
    input.addEventListener('input', () => update(false));
    root.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      input.blur(); // phones: close the keyboard to read the results
    });
    clear.addEventListener('click', () => { input.value = ''; update(false); input.focus(); });
    root.querySelector('[data-cancel]').addEventListener('click', (e) => {
      if (history.length > 1 && document.referrer.startsWith(location.origin)) { e.preventDefault(); history.back(); }
    });
    update(true);
    if (!sort) input.focus({ preventScroll: true });
  }

  return { title: t('search.title'), section: null, dock: false, content, mount };
}

// ---------- matching ----------

const fold = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

function tokensOf(q) {
  // "cmps251" also as "cmps 251" so it matches titles that mention the code with a space.
  return fold(q).split(/\s+/).filter(Boolean).flatMap((w) => {
    const m = /^([a-z]{2,5})(\d{3}[a-z]?)$/.exec(w);
    return m ? [m[1], m[2]] : [w];
  });
}

function scoreCourse(c, tokens, compactQ) {
  const cc = fold(normCode(c.courseCode));
  const name = fold(c.courseName);
  if (compactQ && cc.startsWith(compactQ)) return 100 - (cc.length - compactQ.length);
  if (!tokens.every((w) => cc.includes(w) || name.includes(w))) return 0;
  return 40 + (name.startsWith(tokens[0]) ? 10 : 0) + Math.min(c.resourceCount || 0, 9);
}

function scoreFile(f, tokens, compactQ, course) {
  const cc = fold(normCode(f.code));
  const title = fold(f.title);
  const hay = `${cc} ${title} ${fold(typeLabel(f.type))} ${fold(f.type)} ${f.year || ''} ${fold((f.tags || []).join(' '))} ${fold(course?.courseName)}`;
  if (!tokens.every((w) => hay.includes(w) || (compactQ && cc.startsWith(compactQ)))) return 0;
  let s = 10;
  if (compactQ && cc.startsWith(compactQ)) s += 30;
  if (tokens.some((w) => title.startsWith(w))) s += 20;
  if (tokens.some((w) => title.includes(w))) s += 10;
  return s + Math.min(Math.log2((f.downloads || 0) + 1), 8);
}

// Best matches first. Shared with the suggestions under the search fields (js/typeahead.js).
export function findMatches(q, courses, files, byCode, { maxCourses = MAX_COURSES, maxFiles = MAX_FILES } = {}) {
  const tokens = tokensOf(q);
  const compactQ = fold(q.replace(/\s+/g, ''));
  const top = (list, score, n) => list.map((x) => ({ x, s: score(x) })).filter((m) => m.s > 0)
    .sort((a, b) => b.s - a.s).slice(0, n).map((m) => m.x);
  return {
    tokens,
    courses: top(courses, (c) => scoreCourse(c, tokens, compactQ), maxCourses),
    files: top(files, (f) => scoreFile(f, tokens, compactQ, byCode.get(normCode(f.code))), maxFiles),
  };
}

// Wrap the parts of a title that match any word in <mark>.
export function highlight(text, tokens) {
  const words = tokens.filter((w) => w.length > 1).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return esc(text);
  const re = new RegExp(`(${words.join('|')})`, 'gi');
  return raw(String(text).split(re).map((part, i) => (i % 2 ? `<mark>${esc(part)}</mark>` : esc(part))).join(''));
}

// ---------- rendering ----------

function results(q, sort, courses, files, byCode) {
  if (!q) {
    if (sort === 'downloads' || sort === 'recent') {
      const list = [...files].sort(sort === 'downloads'
        ? (a, b) => (b.downloads || 0) - (a.downloads || 0)
        : (a, b) => new Date(b.added) - new Date(a.added));
      return html`<section class="result-group">
        <h2 class="page-title">${sort === 'downloads' ? t('search.allDownloads') : t('search.allRecent')}</h2>
        <ul class="rows" role="list" data-stagger>${list.map((f) => fileResult(f, [], byCode, sort))}</ul></section>`;
    }
    const [before, after = ''] = t('search.hint', { code: '\u0000' }).split('\u0000');
    const [, punct = '', rest = ''] = /^([,.،؛:]*)([\s\S]*)$/.exec(after);
    // Not a dead end: suggest the courses with the most files.
    const popular = [...courses].filter((c) => c.resourceCount > 0).sort((a, b) => b.resourceCount - a.resourceCount).slice(0, 6);
    return html`<p class="search-hint">${before}<span class="nowrap"><bdi class="code" dir="ltr">CMPS&nbsp;251</bdi>${punct}</span>${rest}</p>
      ${popular.length ? html`<section class="result-group" aria-labelledby="r-popular">
        <h2 id="r-popular" class="group-label">${t('search.popular')}</h2>
        <ul class="course-list" role="list" data-stagger>${popular.map((c) => html`<li><a class="course-link" href="${href(`/c/${encodeURIComponent(normCode(c.courseCode))}`)}">
          ${code(c.courseCode)}<span class="name">${c.courseName}</span><span class="meta">${plural('files', c.resourceCount)}</span>${chevron(16)}</a></li>`)}</ul>
      </section>` : ''}`;
  }

  const { tokens, courses: foundCourses, files: foundFiles } = findMatches(q, courses, files, byCode);
  const total = foundCourses.length + foundFiles.length;

  if (!total) return noMatch(q);

  return html`
    <p class="result-count meta">${plural('results', total)}</p>
    ${foundCourses.length ? html`<section class="result-group" aria-labelledby="r-courses">
      <h2 id="r-courses" class="group-label">${t('search.courses')}</h2>
      <ul class="course-list" role="list" data-stagger>
        ${foundCourses.map((c, i) => html`<li><a class="course-link ${i === 0 && !foundFiles.length ? 'best' : ''}" href="${href(`/c/${encodeURIComponent(normCode(c.courseCode))}`)}">
          ${code(c.courseCode)}<span class="name">${highlight(c.courseName, tokens)}</span>
          <span class="meta">${plural('files', c.resourceCount || 0)}</span>${chevron(16)}</a></li>`)}
      </ul></section>` : ''}
    ${foundFiles.length ? html`<section class="result-group" aria-labelledby="r-files">
      <h2 id="r-files" class="group-label">${t('search.files')}</h2>
      <ul class="rows" role="list" data-stagger>${foundFiles.map((f, i) => fileResult(f, tokens, byCode, null, i === 0))}</ul>
    </section>` : ''}`;
}

function fileResult(f, tokens, byCode, sort, best = false) {
  const c = normCode(f.code);
  const extra = sort === 'recent' ? relativeDay(f.added) : sort === 'downloads' ? plural('downloads', f.downloads) : fileSize(f.size);
  return html`
    <li class="row ${best ? 'best' : ''}">
      <a class="row-link" href="${href(`/c/${encodeURIComponent(c)}`)}">
        <span class="row-text">
          <span class="row-title">${highlight(f.title, tokens)} <span class="stamp">${typeLabel(f.type)}</span></span>
          <span class="row-meta">${code(c)}${f.year ? html` · <bdi>${f.year}</bdi>` : ''}${extra ? html` · <bdi>${extra}</bdi>` : ''}${best ? html` · <span class="best-label">${t('search.bestMatch')}</span>` : ''}</span>
        </span>
      </a>
      ${downloadButton(f)}
    </li>`;
}

function noMatch(q) {
  const looksLikeCode = /^[a-z]{2,5}\s*\d{3}[a-z]?$/i.test(q.trim());
  const c = normCode(q);
  return html`
    <section class="empty-state" aria-labelledby="nomatch-h">
      <div class="lattice" aria-hidden="true"></div>
      <h2 id="nomatch-h">${t('search.noneTitle', { q })}</h2>
      <p class="muted">${t('search.noneBody')}</p>
      <a class="btn btn-primary btn-block" href="${href(`/contribute/file${looksLikeCode ? `?course=${encodeURIComponent(c)}` : ''}`)}">${looksLikeCode ? t('search.shareFor', { code: prettyCode(c) }) : t('search.shareFile')}</a>
      <a class="btn btn-outline btn-block" href="${href(`/contribute/course${looksLikeCode ? `?code=${encodeURIComponent(c)}` : ''}`)}">${t('search.request')}</a>
    </section>`;
}
