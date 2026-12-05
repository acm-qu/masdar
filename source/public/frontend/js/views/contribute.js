import { html } from '../html.js';
import { icon, chevron } from '../icons.js';
import { t } from '../i18n.js';
import { href } from '../router.js';

// /contribute: the two ways to add to Masdar.
export function render() {
  const card = (path, ic, title, sub) => html`
    <a class="choice-card" href="${href(path)}">
      <span class="choice-icon" aria-hidden="true">${icon(ic, 22)}</span>
      <span class="choice-text"><span class="choice-title">${title}</span><span class="muted">${sub}</span></span>
      ${chevron(18)}
    </a>`;
  const content = html`
    <div class="page narrow">
      <header class="page-head">
        <h1 class="page-title">${t('contribute.title')}</h1>
        <p class="muted">${t('contribute.intro')}</p>
      </header>
      <div class="choice-cards" data-stagger>
        ${card('/contribute/file', 'upload', t('contribute.file'), t('contribute.fileSub'))}
        ${card('/contribute/course', 'plus', t('contribute.course'), t('contribute.courseSub'))}
      </div>
      <section class="rules" aria-labelledby="rules-h" data-reveal>
        <h2 id="rules-h">${t('contribute.rules')}</h2>
        <ul>
          <li>${t('contribute.rule1')}</li>
          <li>${t('contribute.rule2')}</li>
          <li>${t('contribute.rule3')}</li>
        </ul>
      </section>
    </div>`;
  return { title: t('contribute.title'), section: 'contribute', dock: true, content };
}
