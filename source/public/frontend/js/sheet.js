import { reducedMotion } from './motion.js';

// Bottom sheets (phones) / dialogs (tablet and desktop) built on <dialog>, which gives focus
// trapping, Escape to close and inert background for free. Plus a small status toast.

export function openSheet({ label, body, onMount }) {
  const d = document.createElement('dialog');
  d.className = 'sheet';
  d.setAttribute('aria-label', label);
  d.innerHTML = `<div class="sheet-grip" aria-hidden="true"></div>${String(body)}`;
  document.body.append(d);
  d.showModal();
  document.body.classList.add('sheet-open');

  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    d.classList.add('closing');
    setTimeout(() => {
      d.close();
      d.remove();
      if (!document.querySelector('dialog.sheet[open]')) document.body.classList.remove('sheet-open');
    }, reducedMotion() ? 0 : 200);
  }
  d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  d.addEventListener('click', (e) => {
    if (e.target === d) close(); // a click on the backdrop
    if (e.target.closest('[data-close]')) close();
  });
  onMount?.(d, close);
  return { el: d, close };
}

let toastTimer;
export function toast(message, { tone = 'info' } = {}) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.dataset.tone = tone;
  el.textContent = message;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
