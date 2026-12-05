import { html } from './html.js';
import { t } from './i18n.js';
import { sectionHead } from './components.js';
import { hero, sizePattern } from './views/home.js';
import { href } from './router.js';
import { icon } from './icons.js';
import { savedCodes, getCollege } from './store.js';

// Loading placeholders, one per page. Each uses the page's own layout classes, so it lines up
// with the real page on phone, tablet and desktop, and shows straight away whatever needs no
// data (Home's wordmark and search, page titles). Grey shapes stand in only for what is loading,
// so nothing jumps when the content arrives.

const bar = (w, h = 14) => html`<span class="skel" style="width:${w};height:${h}px"></span>`;
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const widths = ['62%', '48%', '70%', '55%', '66%', '44%'];

// A list row like Home's file rows: optional rank, two lines, a round download button.
const fileRow = (i, rank) => html`
  <li class="row skel-row">
    <span class="row-link">
      ${rank ? html`<span class="row-rank skel-rank">${bar('18px', 26)}</span>` : ''}
      <span class="row-text">${bar(widths[i % 6], 17)}${bar('38%', 12)}</span>
    </span>
    <span class="skel skel-circle"></span>
  </li>`;

// A course row: code, name, count.
const courseRow = (i) => html`
  <li><span class="course-link skel-row">${bar('64px', 13)}<span class="name">${bar(widths[(i + 2) % 6], 15)}</span>${bar('36px', 12)}</span></li>`;

const head = (title, lines = 1) => html`
  <header class="page-head">
    ${title ? html`<h1 class="page-title">${title}</h1>` : bar('40%', 30)}
    ${repeat(lines, (i) => bar(i ? '58%' : '88%', 15))}
  </header>`;

const field = (w = '100%') => html`<span class="field skel-field">${bar('30%', 12)}<span class="skel skel-input" style="width:${w}"></span></span>`;

// The course page's own column; also shown alone when moving between courses.
export const courseMain = () => html`
      <article class="course-main">
        <nav class="crumbs">${bar('180px', 12)}</nav>
        <header class="course-head">
          <div class="course-title">${bar('72px', 14)}${bar('260px', 30)}${bar('200px', 13)}</div>
          <div class="course-actions">${bar('84px', 44)}${bar('84px', 44)}${bar('120px', 44)}</div>
        </header>
        <div class="tabs skel-tabs">${repeat(3, (i) => bar(['48px', '72px', '96px'][i], 14))}</div>
        <ul class="file-list" role="list">${repeat(4, (i) => html`
          <li class="file-row">
            <span class="file-icon"></span>
            <span class="file-main"><span class="file-text">${bar(widths[i], 17)}${bar('52%', 12)}</span></span>
            <span class="file-tools">${bar('92px', 36)}${bar('120px', 44)}</span>
          </li>`)}</ul>
      </article>`;

const SKELETONS = {
  home: () => html`
    ${hero(html`<div class="pickers"><span class="skel cp-skel"></span>${getCollege() ? html`<span class="skel cp-skel"></span>` : ''}</div>`)}
    <div class="page"><div class="home-lists">
      <section class="section">
        ${sectionHead({ id: 'sk-top', title: t('home.mostDownloaded'), sub: t('home.allTime'), more: `${href('/search')}?sort=downloads`, moreLabel: t('home.seeAllTop') })}
        <ol class="rows" role="list">${repeat(5, (i) => fileRow(i, true))}</ol>
      </section>
      <section class="section">
        ${sectionHead({ id: 'sk-popular', title: t('home.popular'), sub: t('home.byDownloads'), more: href('/archive'), moreLabel: t('home.seeAllCourses') })}
        <ul class="rows" role="list">${repeat(5, (i) => fileRow(i + 1, false))}</ul>
      </section>
    </div></div>`,

  course: () => html`
    <div class="course-layout">
      <nav class="pane archive-pane"><span class="pane-label">${t('archive.title')}</span>${repeat(5, (i) => html`<span class="pane-link">${bar(widths[i], 13)}</span>`)}</nav>
      <section class="pane dept-pane">
        <div class="pane-head">${bar('70%', 20)}${bar('30%', 12)}</div>
        <ul class="course-list" role="list">${repeat(5, (i) => courseRow(i))}</ul>
      </section>
      ${courseMain()}
    </div>`,

  search: (route) => html`
    <div class="page narrow search-page">
      <div class="search-box"><span class="search-field big skel-search">${icon('search', 24)}<span class="skel-query">${route.query?.get('q') || ''}</span></span></div>
      <div class="results">
        <section class="result-group">${bar('90px', 11)}<ul class="course-list" role="list">${repeat(2, courseRow)}</ul></section>
        <section class="result-group">${bar('60px', 11)}<ul class="rows" role="list">${repeat(4, (i) => fileRow(i, false))}</ul></section>
      </div>
    </div>`,

  archive: (route) => (route.params.length > 1
    ? html`<div class="page narrow archive"><nav class="crumbs">${bar('140px', 12)}</nav>${head('', 1)}
        <ul class="course-list big" role="list">${repeat(5, courseRow)}</ul></div>`
    : html`<div class="page narrow archive">${head(t('archive.title'), 2)}
        <ul class="college-list" role="list">${repeat(3, (i) => html`<li class="college skel-college">${bar(widths[i], 18)}${bar('90px', 12)}</li>`)}</ul></div>`),

  // Saved courses live on this device, so the skeleton knows how many rows there will be,
  // and shows the real empty state when there are none.
  saved: () => {
    const n = savedCodes().length;
    return html`<div class="page narrow">
      <header class="page-head"><h1 class="page-title">${t('saved.title')}</h1><p class="muted">${t('saved.intro')}</p></header>
      ${n ? html`<ul class="course-list big" role="list">${repeat(Math.min(n, 8), courseRow)}</ul>
        <p class="meta" style="padding-top:16px">${t('saved.empty')}</p>` : html`
        <section class="empty-state"><div class="lattice" aria-hidden="true"></div><h2>${t('saved.emptyTitle')}</h2>
          <p class="muted">${t('saved.empty')}</p><a class="btn btn-outline" href="${href('/archive')}">${t('saved.browse')}</a></section>`}
    </div>`;
  },

  contribute: () => html`<div class="page narrow">${head(t('contribute.title'), 2)}
    <div class="choice-cards">${repeat(2, () => html`<span class="choice-card skel-card"><span class="choice-icon"></span><span class="choice-text">${bar('40%', 17)}${bar('70%', 13)}</span></span>`)}</div></div>`,

  submit: () => html`<div class="page submit-page"><nav class="crumbs">${bar('80px', 12)}</nav>${head(t('submit.title'), 1)}
    <div class="form"><div class="form-cols">
      <div class="form-section">${field()}${field()}<div class="field-row">${field()}${field()}${field()}</div></div>
      <div class="form-section">${bar('100%', 180)}</div>
    </div></div></div>`,

  request: () => html`<div class="page narrow"><nav class="crumbs">${bar('80px', 12)}</nav>${head(t('request.title'), 2)}
    <div class="form">${field()}${field()}<div class="field-row">${field()}${field()}</div></div></div>`,

  about: () => html`<div class="page narrow about">${head(t('about.title'), 0)}${repeat(4, (i) => bar(i === 3 ? '60%' : '100%', 16))}</div>`,
};

// Anything a skeleton needs after it is in the page.
export function afterSkeleton(route, el) {
  if (route.view === 'home') sizePattern(el);
}

export function skeleton(route) {
  const make = SKELETONS[route.view];
  const body = make ? make(route)
    : html`<div class="page narrow">${head('', 1)}<ul class="rows" role="list">${repeat(4, (i) => fileRow(i, false))}</ul></div>`;
  return String(html`<div class="skeleton" aria-busy="true" aria-label="${t('common.loading')}">${body}</div>`);
}
