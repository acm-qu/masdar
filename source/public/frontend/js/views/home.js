import { html } from '../html.js';
import { icon, chevron } from '../icons.js';
import { t, plural } from '../i18n.js';
import { href } from '../router.js';
import { catalogue, loadCourses, popularCourses, normCode, prettyCode } from '../data.js';
import { collegePicker, currentCollege, currentMajor, mountCollegePicker } from '../collegePicker.js';
import { stagger } from '../motion.js';
import { wordmark, footer } from '../shell.js';
import { fileRow, sectionHead, code } from '../components.js';

// Home: the search in the centre, then the most downloaded and the most recently added files.
// On phones the search field sits in the dead centre of the first screen (the wordmark and hint
// above it, the lists right below), and the floating search dock only appears once that field
// has scrolled out of view.

const LIST = 5;

export async function render() {
  const all = await loadCourses();
  const college = currentCollege(all);
  const { files, courses } = await catalogue(college, currentMajor(all));

  const content = html`
    ${hero(collegePicker(all))}
    <div class="page">
      <div class="home-lists">${lists(files, courses, college)}</div>
      <div class="home-foot">
        <div class="lattice" aria-hidden="true" data-reveal></div>
        ${footer()}
      </div>
    </div>`;

  // Picking a college or major re-renders just the two lists.
  const mountAll = (root) => {
    mount(root);
    mountCollegePicker(root, all, async () => {
      const c = currentCollege(all);
      const box = root.querySelector('.home-lists');
      const picked = await catalogue(c, currentMajor(all));
      box.innerHTML = String(lists(picked.files, picked.courses, c));
      stagger(box);
    });
  };
  return { title: '', section: 'home', dock: true, content, mount: mountAll };
}

function lists(files, courses, college) {
  const top = [...files].filter((f) => f.downloads > 0).sort((a, b) => b.downloads - a.downloads).slice(0, LIST);
  const popular = popularCourses(files, courses, LIST);
  const empty = html`<li class="empty-line">${college ? t('home.emptyCollege') : t('home.empty')}</li>`;
  return html`
        <section class="section" aria-labelledby="h-top">
          ${sectionHead({ id: 'h-top', title: t('home.mostDownloaded'), sub: t('home.allTime'), more: `${href('/search')}?sort=downloads`, moreLabel: t('home.seeAllTop') })}
          <ol class="rows" role="list" aria-labelledby="h-top" data-stagger>
            ${top.length ? top.map((f, i) => fileRow(f, { rank: i + 1, meta: 'downloads' })) : empty}
          </ol>
        </section>
        <section class="section" aria-labelledby="h-popular">
          ${sectionHead({ id: 'h-popular', title: t('home.popular'), sub: t('home.byDownloads'), more: href('/archive'), moreLabel: t('home.seeAllCourses') })}
          <ol class="rows" role="list" aria-labelledby="h-popular" data-stagger>
            ${popular.length ? popular.map((c, i) => html`
              <li class="row"><a class="row-link" href="${href(`/c/${encodeURIComponent(normCode(c.courseCode))}`)}">
                <span class="row-rank" aria-hidden="true">${i + 1}</span>
                <span class="row-text"><span class="row-title">${c.courseName || prettyCode(c.courseCode)}</span>
                  <span class="row-meta">${code(c.courseCode)} · ${plural('files', c.files)} · ${plural('downloads', c.downloads)}</span></span>
                ${chevron(18)}</a></li>`) : empty}
          </ol>
        </section>`;
}

// Show the floating dock only while the hero's search field is off screen, and size the
// phone's lattice pattern to the empty space above the wordmark.
let observer;
let sizer;
function mount(root) {
  observer?.disconnect();
  sizePattern(root);
  const form = root.querySelector('.home-hero form');
  if (!form || !('IntersectionObserver' in window)) return document.body.classList.add('dock-on');
  observer = new IntersectionObserver(([entry]) => {
    if (document.body.classList.contains('page-home')) document.body.classList.toggle('dock-on', !entry.isIntersecting);
  });
  observer.observe(form);
}

// The lattice above the wordmark (phones) runs from the top of the screen down to the title.
// Also used by the loading skeleton, which shows the same hero.
export function sizePattern(root) {
  sizer?.disconnect();
  const hero = root.querySelector('.home-hero');
  const intro = root.querySelector('.home-intro');
  if (!hero || !intro || !('ResizeObserver' in window)) return;
  const fit = () => {
    hero.style.setProperty('--pattern-top', `${Math.max(0, hero.getBoundingClientRect().top + window.scrollY)}px`);
    hero.style.setProperty('--pattern-h', `${Math.max(0, intro.getBoundingClientRect().top - hero.getBoundingClientRect().top - 8)}px`);
  };
  sizer = new ResizeObserver(fit); // also catches the web font arriving and the hint rewrapping
  sizer.observe(hero);
  sizer.observe(intro);
  fit();
}

// The part of Home that needs no data; the loading skeleton shows it as is.
export function hero(picker = '') {
  return html`
    <section class="home-hero" aria-label="${t('search.label')}">
      <div class="hero-search">
      <div class="home-intro">
        <h1>${wordmark()}</h1>
        <p class="hint">${hint()}</p>
      </div>
      <form role="search" action="${href('/search')}" data-search-form>
        <div class="search-field big">
          ${icon('search', 26)}
          <input type="search" name="q" aria-label="${t('search.label')}" placeholder="${t('search.placeholder')}" autocomplete="off" enterkeyhint="search">
          <kbd aria-hidden="true" dir="ltr">⌘K</kbd>
        </div>
      </form>
      </div>
      ${picker}
    </section>`;
}

// "Type a QU course code, like MATH 101, to …" with the code isolated left-to-right.
function hint() {
  const [before, after = ''] = t('home.hint', { code: '\u0000' }).split('\u0000');
  // Keep the punctuation right after the code on its line: browsers may break after an isolate.
  const [, punct = '', rest = ''] = /^([,.،؛:]*)([\s\S]*)$/.exec(after);
  return html`${before}<span class="nowrap"><bdi class="code" dir="ltr">MATH&nbsp;101</bdi>${punct}</span>${rest}`;
}
