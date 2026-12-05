import { html } from '../html.js';
import { chevron } from '../icons.js';
import { t, plural } from '../i18n.js';
import { href } from '../router.js';
import { loadCourses, loadFiles, normCode } from '../data.js';
import * as store from '../store.js';
import { code } from '../components.js';

// Saved courses, kept on this device only. A course shows "N new" for files added since it
// was last opened here.

export async function render() {
  const codes = store.savedCodes();
  const [courses, files] = await Promise.all([loadCourses(), loadFiles()]);
  const byCode = new Map(courses.map((c) => [normCode(c.courseCode), c]));
  const filesBy = new Map();
  for (const f of files) {
    const c = normCode(f.code);
    if (!filesBy.has(c)) filesBy.set(c, []);
    filesBy.get(c).push(f.id);
  }

  const rows = codes.map((c) => {
    const course = byCode.get(c);
    if (!course) return null;
    const ids = filesBy.get(c) || [];
    const seen = store.seenIds(c);
    const fresh = seen ? ids.filter((id) => !seen.includes(id)).length : 0;
    return html`<li><a class="course-link" href="${href(`/c/${encodeURIComponent(c)}`)}">
      ${code(c)}<span class="name">${course.courseName}</span>
      ${fresh ? html`<span class="pill new">${t('saved.new', { n: fresh })}</span>` : html`<span class="meta">${plural('files', ids.length)}</span>`}
      ${chevron(16)}</a></li>`;
  }).filter(Boolean);

  const content = html`
    <div class="page narrow">
      <header class="page-head">
        <h1 class="page-title">${t('saved.title')}</h1>
        <p class="muted">${t('saved.intro')}</p>
      </header>
      ${rows.length ? html`<ul class="course-list big" role="list" data-stagger>${rows}</ul>` : ''}
      ${rows.length ? html`<p class="meta" style="padding-top:16px">${t('saved.empty')}</p>` : html`
        <section class="empty-state" aria-labelledby="saved-empty">
          <div class="lattice" aria-hidden="true"></div>
          <h2 id="saved-empty">${t('saved.emptyTitle')}</h2>
          <p class="muted">${t('saved.empty')}</p>
          <a class="btn btn-outline" href="${href('/archive')}">${t('saved.browse')}</a>
        </section>`}
    </div>`;
  return { title: t('saved.title'), section: 'saved', dock: true, content };
}
