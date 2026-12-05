import { lang } from './i18n.js';

// Clean routes, identical in both languages; Arabic lives under /ar/…
//   /  /search?q=  /archive[/college[/department]]  /c/:code  /saved
//   /contribute  /contribute/file?course=  /contribute/course  /about

const ROUTES = [
  [/^\/$/, 'home', 'home'],
  [/^\/search$/, 'search', null],
  [/^\/archive(?:\/([^/]+))?(?:\/([^/]+))?$/, 'archive', 'archive'],
  [/^\/c\/([^/]+)$/, 'course', null],
  [/^\/saved$/, 'saved', 'saved'],
  [/^\/contribute$/, 'contribute', 'contribute'],
  [/^\/contribute\/file$/, 'submit', 'contribute'],
  [/^\/contribute\/course$/, 'request', 'contribute'],
  [/^\/about$/, 'about', null],
];

// Old links that are still shared around (WhatsApp groups, bookmarks).
const ALIASES = {
  '/submit': '/contribute/file',
  '/course-submit': '/contribute/course',
  '/index.html': '/',
};

export function href(path) {
  if (lang() !== 'ar') return path;
  return path === '/' ? '/ar' : `/ar${path}`;
}

export function parse(url = location) {
  const u = url instanceof URL ? url : new URL(url.href);
  let p = decodeURIComponent(u.pathname);
  const ar = p === '/ar' || p.startsWith('/ar/');
  if (ar) p = p.slice(3) || '/';
  p = p.length > 1 ? p.replace(/\/+$/, '') : p;
  return { lang: ar ? 'ar' : 'en', path: p, query: u.searchParams };
}

// Returns the canonical URL for an old link, or null.
export function legacyRedirect({ path, query }, l) {
  const prefix = l === 'ar' ? '/ar' : '';
  if (path === '/views/courseDetail.html' && query.get('code')) {
    return `${prefix}/c/${encodeURIComponent(query.get('code').replace(/\s+/g, '').toUpperCase())}`;
  }
  if (ALIASES[path]) return `${prefix}${ALIASES[path] === '/' && prefix ? '' : ALIASES[path]}` || '/';
  return null;
}

export function match(path) {
  for (const [re, view, section] of ROUTES) {
    const m = re.exec(path);
    if (m) return { view, section, params: m.slice(1).filter(Boolean).map(decodeURIComponent) };
  }
  return { view: 'notFound', section: null, params: [] };
}

// A page can ask to be confirmed before leaving (an upload in progress). The guard returns
// the question to ask, or nothing when leaving is fine. Cleared on every page change.
let leaveGuard = null;
export const setLeaveGuard = (fn) => { leaveGuard = fn; };
export function mayLeave() {
  const question = leaveGuard?.();
  return !question || window.confirm(question);
}
