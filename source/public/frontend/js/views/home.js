import { html } from '../html.js';
import { icon } from '../icons.js';
import { t } from '../i18n.js';
import { href } from '../router.js';
import { loadFiles } from '../data.js';
import { wordmark, footer } from '../shell.js';
import { fileRow, sectionHead } from '../components.js';

// Home: the search in the centre (desktop and tablet; on phones it's the dock above the tabs),
// then the most downloaded and the most recently added files.

const LIST = 5;

export async function render() {
  const files = await loadFiles();
  const top = [...files].filter((f) => f.downloads > 0).sort((a, b) => b.downloads - a.downloads).slice(0, LIST);
  const recent = [...files].sort((a, b) => new Date(b.added) - new Date(a.added)).slice(0, LIST);
  const empty = html`<li class="empty-line">${t('home.empty')}</li>`;

  const content = html`
    <section class="home-hero" aria-label="${t('search.label')}">
      <div style="display:flex;flex-direction:column;align-items:center;gap:12px">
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
    </section>
    <div class="page">
      <div class="lattice home-phone-lattice" aria-hidden="true"></div>
      <div class="home-lists">
        <section class="section" aria-labelledby="h-top">
          ${sectionHead({ id: 'h-top', title: t('home.mostDownloaded'), sub: t('home.allTime'), more: `${href('/search')}?sort=downloads`, moreLabel: t('home.seeAllTop') })}
          <ol class="rows" role="list" aria-labelledby="h-top" data-stagger>
            ${top.length ? top.map((f, i) => fileRow(f, { rank: i + 1, meta: 'downloads' })) : empty}
          </ol>
        </section>
        <section class="section" aria-labelledby="h-recent">
          ${sectionHead({ id: 'h-recent', title: t('home.recent'), more: `${href('/search')}?sort=recent`, moreLabel: t('home.seeAllRecent') })}
          <ul class="rows" role="list" aria-labelledby="h-recent" data-stagger>
            ${recent.length ? recent.map((f) => fileRow(f, { meta: 'recent' })) : empty}
          </ul>
        </section>
      </div>
      <div class="home-foot">
        <div class="lattice" aria-hidden="true" data-reveal></div>
        ${footer()}
      </div>
    </div>`;

  return { title: '', section: 'home', dock: true, content };
}

// "Type a QU course code, like MATH 101, to …" with the code isolated left-to-right.
function hint() {
  const [before, after = ''] = t('home.hint', { code: '\u0000' }).split('\u0000');
  return html`${before}<bdi class="code" dir="ltr">MATH&nbsp;101</bdi>${after}`;
}
