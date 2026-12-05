import { html } from './html.js';
import { icon } from './icons.js';
import { t, setLang, lang } from './i18n.js';
import { parse, match, href, legacyRedirect, mayLeave, setLeaveGuard } from './router.js';
import { renderShell } from './shell.js';
import { stagger, reveal, replay, wait, reducedMotion } from './motion.js';
import * as store from './store.js';
import { countDownload } from './data.js';
import { skeleton, afterSkeleton } from './skeleton.js';
import './typeahead.js';
import './dropdown.js';

// App entry: routing, page transitions, theme and language, and the shared interactions.

const VIEWS = {
  home: () => import('./views/home.js'),
  course: () => import('./views/course.js'),
  search: () => import('./views/search.js'),
  archive: () => import('./views/archive.js'),
  saved: () => import('./views/saved.js'),
  contribute: () => import('./views/contribute.js'),
  submit: () => import('./views/submit.js'),
  request: () => import('./views/request.js'),
  about: () => import('./views/about.js'),
};

const view = () => document.getElementById('view');
let renderId = 0;
let first = true;

let shownUrl = location.pathname + location.search;
let shownView = null; // the kind of page on screen, for swapping only what changes
let shownLang = null;

async function render() {
  const id = ++renderId;
  setLeaveGuard(null);
  shownUrl = location.pathname + location.search;
  const loc = parse(location);
  setLang(loc.lang);
  const redirect = legacyRedirect(loc, loc.lang);
  if (redirect) { history.replaceState(null, '', redirect); return render(); }

  applyLang();
  const route = match(loc.path);
  const ctx = { params: route.params, query: loc.query, path: loc.path };

  // Same kind of page again (one course to another): let the page swap only what changes.
  if (route.view === shownView && loc.lang === shownLang && VIEWS[route.view]) {
    const mod = await VIEWS[route.view]();
    const patched = mod.patch && (await mod.patch(ctx, view(), () => id === renderId).catch(() => null));
    if (id !== renderId) return;
    if (patched) {
      const brand = lang() === 'ar' ? 'مصدر' : 'Masdar';
      document.title = patched.title ? `${patched.title} · ${brand}` : brand;
      renderShell(patched.section ?? route.section, { query: ctx.query.get('q') || '', back: patched.back });
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
  }

  // Show a skeleton only if the page takes a moment (cached data renders instantly).
  // It mirrors the page coming in, inside that page's own frame (body class, active tab, dock).
  const slow = setTimeout(() => {
    if (id !== renderId) return;
    document.body.className = [`page-${route.view}`, route.view === 'search' ? '' : 'has-dock'].join(' ');
    renderShell(route.section, { query: ctx.query.get('q') || '' });
    view().classList.remove('m-page-out');
    view().innerHTML = skeleton({ ...route, query: ctx.query });
    afterSkeleton(route, view());
  }, 150);
  let page;
  try {
    const mod = VIEWS[route.view] ? await VIEWS[route.view]() : null;
    page = mod ? await mod.render(ctx) : placeholder(route.view);
  } catch (e) {
    console.error(e);
    page = errorPage();
  }
  clearTimeout(slow);
  if (id !== renderId) return; // a newer navigation won

  if (!first) {
    view().classList.add('m-page-out');
    await wait(120);
    if (id !== renderId) return;
  }

  const brand = lang() === 'ar' ? 'مصدر' : 'Masdar';
  document.title = page.title ? `${page.title} · ${brand}` : (lang() === 'ar' ? 'مصدر · Masdar' : 'Masdar · مصدر');
  document.body.className = [`page-${route.view}`, page.dock ? 'has-dock' : ''].join(' ');
  renderShell(page.section ?? route.section, { query: ctx.query.get('q') || '', back: page.back });

  // A fresh element per page: listeners a page attached to its root leave with it, instead of
  // piling up and firing once per earlier visit.
  const el = view().cloneNode(false);
  view().replaceWith(el);
  el.classList.remove('m-page-out');
  el.innerHTML = String(page.content);
  stagger(el);
  replay(el, 'm-page');
  if (!first) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.getElementById('main').focus({ preventScroll: true });
  }
  page.mount?.(el);
  reveal(el);
  first = false;
  shownView = route.view;
  shownLang = loc.lang;
}

function applyLang() {
  const root = document.documentElement;
  root.lang = lang();
  root.dir = lang() === 'ar' ? 'rtl' : 'ltr';
}

export function navigate(url, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', url); else history.pushState(null, '', url);
  render();
}

function errorPage() {
  return {
    title: '',
    content: html`<div class="page state" role="alert" style="padding-top:64px;display:flex;flex-direction:column;gap:16px;align-items:flex-start">
      <div class="lattice" style="width:100%" aria-hidden="true"></div>
      <p class="lead">${t('error.load')}</p>
      <button type="button" class="btn btn-outline" data-action="retry">${t('error.retry')}</button></div>`,
  };
}

function placeholder(viewName) {
  const notFound = viewName === 'notFound';
  return {
    title: notFound ? t('notFound.title') : '',
    dock: !notFound,
    content: html`<div class="page" style="padding-top:64px;display:flex;flex-direction:column;gap:16px;align-items:flex-start">
      <div class="lattice" style="width:100%" aria-hidden="true"></div>
      <h1 class="page-title">${notFound ? t('notFound.title') : t('soon.title')}</h1>
      ${notFound ? html`<p class="lead">${t('notFound.body')}</p>` : ''}
      <a class="btn btn-outline" href="${href('/')}">${t('notFound.home')}</a></div>`,
  };
}

// ---------- theme & language ----------

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'night' ? 'paper' : 'night';
  document.documentElement.dataset.theme = next;
  store.setTheme(next);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'night' ? '#13100D' : '#F5EFE6');
  renderShell(match(parse(location).path).section, { query: parse(location).query.get('q') || '' });
  document.querySelectorAll('[data-action="toggle-theme"]').forEach((b) => replay(b, 'm-pop'));
}

function toggleLang() {
  const loc = parse(location);
  const next = loc.lang === 'ar' ? 'en' : 'ar';
  store.setLangPref(next);
  const path = loc.path === '/' ? '' : loc.path;
  const url = (next === 'ar' ? `/ar${path}` : path || '/') + location.search;
  navigate(url);
}

// ---------- events ----------

document.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]');
  if (action) {
    const a = action.dataset.action;
    if (a === 'toggle-theme') return toggleTheme();
    if (a === 'toggle-lang') return toggleLang();
    if (a === 'retry') return render();
  }
  const dl = e.target.closest('[data-download]');
  if (dl) countDownload(dl.dataset.download);

  const link = e.target.closest('a[href]');
  if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (link.target || link.hasAttribute('download') || link.dataset.download) return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || /^\/(api|files|data)\//.test(url.pathname) || /^\/(login|admin)/.test(url.pathname)) return;
  e.preventDefault();
  if (!mayLeave()) return;
  // The same address again (e.g. "Share another file") starts the page over.
  if (url.pathname + url.search === location.pathname + location.search) render();
  else navigate(url.pathname + url.search);
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-search-form]');
  if (!form) return;
  e.preventDefault();
  const q = new FormData(form).get('q')?.toString().trim() || '';
  navigate(`${href('/search')}${q ? `?q=${encodeURIComponent(q)}` : ''}`);
});

// ⌘K / Ctrl+K focuses search (or opens the search page on phones).
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey)) return;
  e.preventDefault();
  const input = [...document.querySelectorAll('#view input[type="search"], #topbar input[type="search"]')].find((i) => i.offsetParent);
  if (input) { input.focus(); input.select(); } else navigate(href('/search'));
});

window.addEventListener('popstate', () => {
  // Back/forward can't be cancelled, so undo it when the page asks to stay.
  if (!mayLeave()) return history.pushState(null, '', shownUrl);
  render();
});

// Phones: the tab bar slides away while scrolling down and returns on the way up.
let lastY = 0;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  if (Math.abs(y - lastY) < 6) return;
  document.body.classList.toggle('bars-hidden', y > lastY && y > 80 && !reducedMotion());
  lastY = y;
}, { passive: true });

// First visit to "/" from someone who chose Arabic before: open the Arabic home.
const start = parse(location);
if (start.path === '/' && start.lang === 'en' && store.getLang() === 'ar' && !document.referrer.startsWith(location.origin)) {
  history.replaceState(null, '', '/ar');
}
render();
