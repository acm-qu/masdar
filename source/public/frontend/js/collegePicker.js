import { html } from './html.js';
import { icon } from './icons.js';
import { t } from './i18n.js';
import { collegeName, departmentName, COLLEGES } from './qu.js';
import { getCollege, setCollege, getMajor, setMajor } from './store.js';

// College and major filters under Home's search: buttons that open styled lists (select-only
// comboboxes). The major list appears once a college is chosen and lists that college's
// departments with files. Arrow keys move, Enter or Space picks, Escape closes. Both choices are
// remembered on this device and also narrow the suggestions and the search page.

const byName = (name) => (a, b) => name(a).localeCompare(name(b));

// Colleges and majors that have at least one file; a remembered one that no longer has any
// counts as all.
export function collegesWithFiles(courses) {
  return [...new Set(courses.filter((c) => c.resourceCount > 0 && c.college).map((c) => c.college))].sort(byName(collegeName));
}
export function majorsWithFiles(courses, college) {
  return [...new Set(courses.filter((c) => c.college === college && c.resourceCount > 0 && c.department).map((c) => c.department))]
    .sort(byName((d) => departmentName(d, college)));
}
export function currentCollege(courses) {
  const c = getCollege();
  return c && collegesWithFiles(courses).includes(c) ? c : null;
}
export function currentMajor(courses) {
  const college = currentCollege(courses);
  const m = getMajor();
  return college && m && majorsWithFiles(courses, college).includes(m) ? m : null;
}

function picker(kind, name, current, values, label, mark = null) {
  const list = ['', ...values];
  return html`
    <div class="college-picker" data-picker="${kind}">
      <span id="${kind}-label" class="sr-only">${name}</span>
      <button type="button" class="cp-button" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="${kind}-label ${kind}-value">
        ${mark ? html`<span class="cp-icon">${mark(current)}</span>` : ''}<span id="${kind}-value" class="cp-value">${label(current)}</span><span class="cp-caret" aria-hidden="true">${icon('chevron', 16)}</span>
      </button>
      <ul class="cp-list" role="listbox" tabindex="-1" aria-labelledby="${kind}-label" hidden>
        ${list.map((v, i) => html`<li id="${kind}-opt-${i}" role="option" data-value="${v}" aria-selected="${String((v || null) === current)}">
          ${mark ? html`<span class="cp-icon">${mark(v)}</span>` : ''}<span class="cp-name">${label(v)}</span><span class="cp-check" aria-hidden="true">${icon('check', 18)}</span></li>`)}
      </ul>
    </div>`;
}

function inner(courses) {
  const college = currentCollege(courses);
  return html`
    ${picker('college', t('home.college'), college, collegesWithFiles(courses),
      (c) => (c ? collegeName(c) : t('home.allColleges')), (c) => icon(COLLEGES[c]?.icon || 'colleges', 20))}
    ${college ? picker('major', t('home.major'), currentMajor(courses), majorsWithFiles(courses, college),
      (d) => (d ? departmentName(d, college) : t('home.allMajors'))) : ''}`;
}

export const collegePicker = (courses) => html`<div class="pickers" data-pickers>${inner(courses)}</div>`;

export function mountCollegePicker(root, courses, onChange) {
  const box = root.querySelector('[data-pickers]');
  if (!box) return;
  const wire = () => box.querySelectorAll('[data-picker]').forEach((el) => mountOne(el, (value) => {
    if (el.dataset.picker === 'college') {
      setCollege(value);
      setMajor(null); // a new college starts with all its majors
      box.innerHTML = String(inner(courses)); // the major list appears, changes or goes
      wire();
      box.querySelector('[data-picker="college"] .cp-button').focus();
    } else {
      setMajor(value);
    }
    onChange();
  }));
  wire();
}

function mountOne(box, pick) {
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
  const choose = (i) => {
    opts.forEach((o, k) => o.setAttribute('aria-selected', String(k === i)));
    box.querySelector('.cp-value').textContent = opts[i].querySelector('.cp-name').textContent.trim();
    const mark = box.querySelector('.cp-button .cp-icon');
    if (mark) mark.innerHTML = opts[i].querySelector('.cp-icon').innerHTML;
    close();
    pick(opts[i].dataset.value || null);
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
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') close(false);
  });
  listEl.addEventListener('click', (e) => {
    const o = e.target.closest('[role="option"]');
    if (o) choose(opts.indexOf(o));
  });
  const outside = (e) => {
    if (!box.isConnected) return document.removeEventListener('pointerdown', outside);
    if (!listEl.hidden && !box.contains(e.target)) close(false);
  };
  document.addEventListener('pointerdown', outside);
}
