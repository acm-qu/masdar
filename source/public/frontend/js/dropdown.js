import { icon } from './icons.js';

// Every <select> on the page gets a custom dropdown (a select-only combobox) in place of the
// browser's. The real <select> stays in the form, invisible: form values, `required`, change
// listeners and code that refills its options keep working; the dropdown mirrors and drives it.
// Keys: arrows, Home and End move, Enter or Space picks, Escape closes, letters jump.

let n = 0;

function enhance(select) {
  if (select.dataset.enhanced || select.multiple) return;
  select.dataset.enhanced = '1';
  const id = `dd-${++n}`;
  const wrap = document.createElement('div');
  wrap.className = 'dd';
  select.before(wrap);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'dd-button';
  button.id = `${id}-button`;
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  const value = document.createElement('span');
  value.className = 'dd-value';
  button.append(value);
  button.insertAdjacentHTML('beforeend', `<span class="dd-caret" aria-hidden="true">${icon('chevron', 16)}</span>`);
  const list = document.createElement('ul');
  list.className = 'dd-list';
  list.id = `${id}-list`;
  list.setAttribute('role', 'listbox');
  list.tabIndex = -1;
  list.hidden = true;
  // The button comes first, so a wrapping <label> labels and opens it, not the hidden select.
  wrap.append(button, list, select);
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select.classList.add('dd-native');
  const name = select.closest('label')?.querySelector('.label, .sr-only')?.textContent || select.getAttribute('aria-label') || '';
  button.setAttribute('aria-label', name);
  list.setAttribute('aria-label', name);

  let opts = [];
  let active = 0;
  const show = (i) => {
    if (!opts.length) return;
    active = (i + opts.length) % opts.length;
    opts.forEach((o, k) => o.classList.toggle('active', k === active));
    list.setAttribute('aria-activedescendant', opts[active].id);
    opts[active].scrollIntoView({ block: 'nearest' });
  };
  const label = () => {
    const o = select.selectedOptions[0];
    value.textContent = o ? o.textContent : '';
    button.classList.toggle('placeholder', !select.value);
    button.setAttribute('aria-label', `${name}${name && o ? ': ' : ''}${o ? o.textContent : ''}`);
    opts.forEach((li) => li.setAttribute('aria-selected', String(li.dataset.value === select.value)));
  };
  const render = () => {
    list.replaceChildren(...[...select.options].map((o, i) => {
      const li = document.createElement('li');
      li.id = `${id}-${i}`;
      li.setAttribute('role', 'option');
      li.dataset.value = o.value;
      li.innerHTML = `<span class="dd-name"></span><span class="dd-check" aria-hidden="true">${icon('check', 18)}</span>`;
      li.firstChild.textContent = o.textContent;
      if (o.disabled) li.setAttribute('aria-disabled', 'true');
      return li;
    }));
    opts = [...list.children];
    button.disabled = select.disabled;
    label();
  };
  const open = () => {
    if (select.disabled) return;
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    show(Math.max(0, select.selectedIndex));
    list.focus();
  };
  const close = (refocus = true) => {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (refocus) button.focus();
  };
  const pick = (i) => {
    if (!opts[i] || opts[i].getAttribute('aria-disabled')) return;
    const changed = select.value !== opts[i].dataset.value;
    select.value = opts[i].dataset.value;
    close();
    label();
    if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
  };

  render();
  new MutationObserver(render).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
  select.addEventListener('change', label);
  select.focus = (options) => button.focus(options); // forms focus their first invalid field this way
  button.addEventListener('click', () => (list.hidden ? open() : close()));
  button.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); open(); }
  });
  list.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); show(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); show(active - 1); }
    else if (e.key === 'Home') { e.preventDefault(); show(0); }
    else if (e.key === 'End') { e.preventDefault(); show(opts.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } // don't also close a sheet
    else if (e.key === 'Tab') close(false);
    else if (e.key.length === 1) {
      const k = opts.findIndex((o, j) => j > active && o.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase()));
      const first = opts.findIndex((o) => o.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase()));
      if (k >= 0 || first >= 0) show(k >= 0 ? k : first);
    }
  });
  list.addEventListener('click', (e) => {
    e.preventDefault(); // inside a <label>, a click would also "click" the button and reopen the list
    const li = e.target.closest('[role="option"]');
    if (li) pick(opts.indexOf(li));
  });
  const outside = (e) => {
    if (!wrap.isConnected) return document.removeEventListener('pointerdown', outside);
    if (!list.hidden && !wrap.contains(e.target)) close(false);
  };
  document.addEventListener('pointerdown', outside);
}

// Enhance every select now and whenever one is added (pages, sheets, forms filled in later).
const enhanceAll = () => document.querySelectorAll('select:not([data-enhanced])').forEach(enhance);
new MutationObserver(enhanceAll).observe(document.documentElement, { childList: true, subtree: true });
enhanceAll();
