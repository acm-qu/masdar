import { html } from './html.js';
import { icon, chevron } from './icons.js';
import { t, plural, relativeDay, fileSize, fileFormat, typeLabel } from './i18n.js';
import { href } from './router.js';
import { normCode, prettyCode } from './data.js';

// Shared pieces of page markup.

export const code = (c) => html`<bdi class="code" dir="ltr">${prettyCode(c)}</bdi>`;

// Download link: direct /files/… URL served by LiteSpeed (resumable, cached), counted by a beacon.
export function downloadButton(f) {
  const label = t('file.download', { title: f.title, format: fileFormat(f.name, f.url), size: fileSize(f.size) || '—' });
  const local = String(f.url || '').startsWith('/files/');
  return html`<a class="dl-btn" href="${f.url}" data-download="${f.id}" aria-label="${label}" ${local ? html`download` : html`target="_blank" rel="noopener noreferrer"`}>${icon('download', 20)}</a>`;
}

// One file in a Home list: links to its course, with a download button beside it.
// meta: 'downloads' (code · N downloads) or 'recent' (code · Type · Today).
export function fileRow(f, { rank = null, meta = 'downloads' } = {}) {
  const info = meta === 'downloads'
    ? html`${code(f.code)} · ${plural('downloads', f.downloads)}`
    : html`${code(f.code)} · ${typeLabel(f.type)} · ${relativeDay(f.added)}`;
  return html`
    <li class="row">
      <a class="row-link" href="${href(`/c/${encodeURIComponent(normCode(f.code))}`)}">
        ${rank != null ? html`<span class="row-rank" aria-hidden="true">${rank}</span>` : ''}
        <span class="row-text"><span class="row-title">${f.title}</span><span class="row-meta">${info}</span></span>
      </a>
      ${downloadButton(f)}
    </li>`;
}

export function sectionHead({ id, title, sub = '', more = null, moreLabel = '' }) {
  return html`
    <div class="section-head">
      <div style="display:flex;flex-direction:column;gap:2px;min-width:0">
        <h2 id="${id}">${title}</h2>
        ${sub ? html`<span class="sub">${sub}</span>` : ''}
      </div>
      ${more ? html`<a class="see-all" href="${more}" aria-label="${moreLabel}">${t('home.seeAll')}${chevron()}</a>` : ''}
    </div>`;
}
