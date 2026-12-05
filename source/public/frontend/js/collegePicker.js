import { html } from './html.js';
import { icon } from './icons.js';
import { t } from './i18n.js';
import { collegeName, COLLEGES } from './qu.js';
import { getCollege, setCollege } from './store.js';

// College filter under Home's search: a button that opens a styled list (a "select-only
// combobox"). Arrow keys move, Enter or Space picks, Escape closes. The choice is remembered on
// this device and also narrows the suggestions and the search page.

// Colleges that have at least one file; a remembered college that no longer has any counts as all.
export function collegesWithFiles(courses) {
  return [...new Set(courses.filter((c) => c.resourceCount > 0 && c.college).map((c) => c.college))]
    .sort((a, b) => collegeName(a).localeCompare(collegeName(b)));
}
export function currentCollege(courses) {
  const c = getCollege();
  return c && collegesWithFiles(courses).includes(c) ? c : null;
}

export function collegePicker(courses) {
  const current = currentCollege(courses);
  const list = ['', ...collegesWithFiles(courses)];
  const label = (c) => (c ? collegeName(c) : t('home.allColleges'));
  const mark = (c) => icon(COLLEGES[c]?.icon || 'colleges', 20);
  return html`
    <div class="college-picker" data-college-picker>
      <span id="cp-label" class="sr-only">${t('home.college')}</span>
      <button type="button" class="cp-button" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="cp-label cp-value">
        <span class="cp-icon">${mark(current)}</span><span id="cp-value">${label(current)}</span><span class="cp-caret" aria-hidden="true">${icon('chevron', 16)}</span>
      </button>
      <ul class="cp-list" role="listbox" tabindex="-1" aria-labelledby="cp-label" hidden>
        ${list.map((c, i) => html`<li id="cp-opt-${i}" role="option" data-value="${c}" aria-selected="${String((c || null) === current)}">
          <span class="cp-icon">${mark(c)}</span><span class="cp-name">${label(c)}</span><span class="cp-check" aria-hidden="true">${icon('check', 18)}</span></li>`)}
      </ul>
    </div>`;
}

export function mountCollegePicker(root, onChange) {
  const box = root.querySelector('[data-college-picker]');
  if (!box) return;
  const button = box.querySelector('.cp-button');
  const listEl = box.querySelector('.cp-list');
  const opts = [...listEl.querySelectorAll('[role="option"]')];
  let active = 0;

  const show = (i) => {
    active = (i + opts.length) % opts.length;
    opts.forEach((o, k) => o.classList.toggle('active', k === active));
    listEl.setAttribute('aria-activedescendant', opts[active].id);
    opts[active].scrollIntoView({ block: 'nearest' });
  };
  const open = () => {
    listEl.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    show(Math.max(0, opts.findIndex((o) => o.getAttribute('aria-selected') === 'true')));
    listEl.focus();
  };
  const close = (refocus = true) => {
    listEl.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (refocus) button.focus();
  };
  const pick = (i) => {
    const value = opts[i].dataset.value || null;
    opts.forEach((o, k) => o.setAttribute('aria-selected', String(k === i)));
    box.querySelector('#cp-value').textContent = opts[i].querySelector('.cp-name').textContent.trim();
    box.querySelector('.cp-button .cp-icon').innerHTML = opts[i].querySelector('.cp-icon').innerHTML;
    setCollege(value);
    close();
    onChange(value);
  };

  button.addEventListener('click', () => (listEl.hidden ? open() : close()));
  button.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); open(); }
  });
  listEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); show(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); show(active - 1); }
    else if (e.key === 'Home') { e.preventDefault(); show(0); }
    else if (e.key === 'End') { e.preventDefault(); show(opts.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') close(false);
  });
  listEl.addEventListener('click', (e) => {
    const o = e.target.closest('[role="option"]');
    if (o) pick(opts.indexOf(o));
  });
  // Close when clicking anywhere else.
  const outside = (e) => {
    if (!box.isConnected) return document.removeEventListener('pointerdown', outside);
    if (!listEl.hidden && !box.contains(e.target)) close(false);
  };
  document.addEventListener('pointerdown', outside);
}
