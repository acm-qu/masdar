import { html } from './html.js';
import { icon, backArrow } from './icons.js';
import { t, lang } from './i18n.js';
import { href } from './router.js';

// The navigation chrome around every page, rendered for the current route and language:
//   desktop (≥ 1200): top bar with the wordmark, a search field and the main links
//   tablet  (720–1199): side rail
//   phone   (< 720): top bar with the wordmark, a search dock above a 4-tab bar
// CSS decides which one shows; all three are in the page so the layout never jumps.

const TABS = [
  { key: 'home', path: '/', icon: 'home' },
  { key: 'archive', path: '/archive', icon: 'archive' },
  { key: 'saved', path: '/saved', icon: 'saved' },
  { key: 'contribute', path: '/contribute', icon: 'plus' },
];

export const wordmark = (cls = '') => html`<span class="wordmark ${cls}"><span lang="en">Masdar</span><span class="margin m-wipe-y" aria-hidden="true"></span><span lang="ar">مصدر</span></span>`;

function toggles() {
  const ar = lang() === 'ar';
  const night = document.documentElement.dataset.theme === 'night';
  return html`
    <button type="button" class="icon-btn ar" data-action="toggle-lang" lang="${ar ? 'en' : 'ar'}" aria-label="${ar ? t('nav.toEnglish') : t('nav.toArabic')}">${ar ? 'EN' : 'ع'}</button>
    <button type="button" class="icon-btn" data-action="toggle-theme" aria-label="${night ? t('nav.toPaper') : t('nav.toNight')}">${icon(night ? 'sun' : 'moon')}</button>`;
}

export function renderShell(section, { query = '', back = null } = {}) {
  const current = (key) => (key === section ? 'page' : null);
  const attr = (key) => (current(key) ? html` aria-current="page"` : '');

  document.getElementById('topbar').innerHTML = String(html`
    <a class="brand" href="${href('/')}" aria-label="Masdar, ${t('nav.home')}">${wordmark()}</a>
    <form class="search-field search-mini" role="search" action="${href('/search')}" data-search-form>
      ${icon('search', 20)}
      <input type="search" name="q" value="${query}" aria-label="${t('search.label')}" placeholder="${t('search.placeholder')}" autocomplete="off">
      <kbd aria-hidden="true" dir="ltr">⌘K</kbd>
    </form>
    <nav class="nav" aria-label="${t('nav.main')}">
      <a class="nav-link" href="${href('/archive')}"${attr('archive')}>${t('nav.archive')}</a>
      <a class="nav-link" href="${href('/saved')}"${attr('saved')}>${t('nav.saved')}</a>
      <a class="nav-link contribute" href="${href('/contribute')}"${attr('contribute')}>${icon('plus', 18)}${t('nav.contribute')}</a>
    </nav>
    <span class="sep" aria-hidden="true"></span>
    ${toggles()}`);

  document.getElementById('rail').innerHTML = String(html`
    <a class="meem" href="${href('/')}" aria-label="Masdar, ${t('nav.home')}"><span lang="ar" aria-hidden="true">م</span></a>
    ${TABS.map((tab) => html`<a class="rail-link" href="${href(tab.path)}"${attr(tab.key)}>${icon(tab.icon)}<span>${t(`nav.${tab.key}`)}</span></a>`)}
    <span class="spacer"></span>
    ${toggles()}`);
  document.getElementById('rail').setAttribute('aria-label', t('nav.main'));

  document.getElementById('tabbar').innerHTML = String(html`
    ${TABS.map((tab) => html`<a class="tab" href="${href(tab.path)}"${attr(tab.key)}>${icon(tab.icon)}<span>${t(`nav.${tab.key}`)}</span></a>`)}`);
  document.getElementById('tabbar').setAttribute('aria-label', t('nav.main'));

  document.getElementById('dock').innerHTML = String(html`
    ${back ? html`<a class="dock-back" href="${back}" aria-label="${t('common.back')}">${backArrow(22)}</a>` : ''}
    <a class="search-field" href="${href('/search')}" aria-label="${t('search.label')}">
      ${icon('search')}<span class="placeholder">${t('search.placeholder')}</span>
    </a>`);

  document.getElementById('dock').setAttribute('aria-label', t('search.label'));
  document.getElementById('skip').textContent = t('nav.skip');
}

export function footer() {
  return html`
    <footer class="site-footer" data-reveal>
      ${wordmark()}
      <p>${t('footer.disclaimer')}</p>
      <nav aria-label="${t('footer.about')}">
        <a href="${href('/about')}">${t('footer.about')}</a>
        <a href="mailto:contact@masdarqu.com">${t('footer.contact')}</a>
        <a href="https://ko-fi.com/masdar" target="_blank" rel="noopener noreferrer">${t('footer.kofi')}</a>
      </nav>
      <span class="copy">${t('footer.copy', { year: new Date().getFullYear() })}</span>
    </footer>`;
}
