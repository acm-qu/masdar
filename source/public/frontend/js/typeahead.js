import { html } from './html.js';
import { t, plural, typeLabel } from './i18n.js';
import { href } from './router.js';
import { loadCourses, catalogue, normCode } from './data.js';
import { currentCollege, currentMajor } from './collegePicker.js';
import { code } from './components.js';
import { findMatches, highlight } from './views/search.js';

// Results under a search field (Home and the top bar) as you type, before any Enter.
// A combobox: arrow keys move through the options, Enter opens the highlighted one (or, with
// none highlighted, the form's own submit opens the full results page), Escape closes.

let seq = 0;
let n = 0;

const inputs = '[data-search-form] input[name="q"]';
const panelOf = (input) => input.form.querySelector('.typeahead');
const options = (panel) => [...panel.querySelectorAll('[role="option"]')];

function close(input) {
  const panel = panelOf(input);
  if (panel) panel.hidden = true;
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
}

function setActive(input, i) {
  const panel = panelOf(input);
  const list = options(panel);
  list.forEach((o, k) => o.setAttribute('aria-selected', String(k === i)));
  if (list[i]) {
    input.setAttribute('aria-activedescendant', list[i].id);
    list[i].scrollIntoView({ block: 'nearest' });
  } else input.removeAttribute('aria-activedescendant');
}

async function update(input) {
  const q = input.value.trim();
  const mine = ++seq;
  if (!q) return close(input);
  const all = await loadCourses();
  const { courses, files } = await catalogue(currentCollege(all), currentMajor(all)); // Home's filters
  if (mine !== seq || !input.isConnected) return; // a newer keystroke won
  const byCode = new Map(courses.map((c) => [normCode(c.courseCode), c]));
  const found = findMatches(q, courses, files, byCode, { maxCourses: 4, maxFiles: 5 });

  let panel = panelOf(input);
  if (!panel) {
    panel = document.createElement('div');
    panel.className = 'typeahead';
    panel.id = `typeahead-${++n}`;
    panel.setAttribute('role', 'listbox');
    panel.setAttribute('aria-label', t('search.label'));
    input.form.append(panel);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', panel.id);
  }
  let i = 0;
  const id = () => `${panel.id}-${i++}`;
  const courseHref = (c) => href(`/c/${encodeURIComponent(normCode(c))}`);
  panel.innerHTML = String(html`
    ${found.courses.length ? html`<div class="ta-label" aria-hidden="true">${t('search.courses')}</div>
      ${found.courses.map((c) => html`<a class="ta-option" role="option" id="${id()}" aria-selected="false" href="${courseHref(c.courseCode)}">
        ${code(c.courseCode)}<span class="ta-text">${highlight(c.courseName, found.tokens)}</span>
        <span class="meta">${plural('files', c.resourceCount || 0)}</span></a>`)}` : ''}
    ${found.files.length ? html`<div class="ta-label" aria-hidden="true">${t('search.files')}</div>
      ${found.files.map((f) => html`<a class="ta-option" role="option" id="${id()}" aria-selected="false" href="${courseHref(f.code)}">
        <span class="ta-text">${highlight(f.title, found.tokens)} <span class="stamp">${typeLabel(f.type)}</span></span>
        <span class="meta">${code(f.code)}${f.year ? html` · <bdi>${f.year}</bdi>` : ''}</span></a>`)}` : ''}
    ${found.courses.length || found.files.length ? '' : html`<p class="ta-empty">${t('search.noneTitle', { q })}</p>`}
    <a class="ta-option ta-all" role="option" id="${id()}" aria-selected="false" href="${href('/search')}?q=${encodeURIComponent(q)}">${t('search.seeAll', { q })}</a>`);
  panel.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  input.removeAttribute('aria-activedescendant');
}

document.addEventListener('input', (e) => { if (e.target.matches?.(inputs)) update(e.target); });
document.addEventListener('focusin', (e) => { if (e.target.matches?.(inputs) && e.target.value.trim()) update(e.target); });

document.addEventListener('keydown', (e) => {
  const input = e.target.matches?.(inputs) ? e.target : null;
  const panel = input && panelOf(input);
  if (!panel || panel.hidden) return;
  const list = options(panel);
  const at = list.findIndex((o) => o.getAttribute('aria-selected') === 'true');
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    setActive(input, e.key === 'ArrowDown' ? (at + 1) % list.length : (at <= 0 ? list.length : at) - 1);
  } else if (e.key === 'Enter' && at >= 0) {
    e.preventDefault();
    list[at].click();
  } else if (e.key === 'Escape') {
    close(input);
  }
});

// Close when focus leaves the field and its results (a click on a result still lands first).
document.addEventListener('focusout', (e) => {
  if (!e.target.matches?.(inputs)) return;
  const input = e.target;
  setTimeout(() => { if (!input.form?.contains(document.activeElement)) close(input); }, 150);
});
