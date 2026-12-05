import { html } from '../html.js';
import { t } from '../i18n.js';
import { wordmark } from '../shell.js';

// /about
export function render() {
  const content = html`
    <div class="page narrow about">
      <header class="page-head">
        <h1 class="page-title">${t('about.title')}</h1>
      </header>
      <div class="about-mark" aria-hidden="true">${wordmark()}</div>
      <p class="lead">${t('about.intro')}</p>
      <div class="about-sections" data-stagger>
        <section>
          <h2>${t('about.howTitle')}</h2>
          <ul><li>${t('about.how1')}</li><li>${t('about.how2')}</li><li>${t('about.how3')}</li></ul>
        </section>
        <section>
          <h2>${t('about.independent')}</h2>
          <p class="muted">${t('about.independentBody')}</p>
        </section>
        <section>
          <h2>${t('about.free')}</h2>
          <p class="muted">${t('about.freeBody')}</p>
          <a class="btn btn-outline" href="https://ko-fi.com/masdar" target="_blank" rel="noopener noreferrer">${t('about.kofi')}</a>
        </section>
        <section>
          <h2>${t('about.contact')}</h2>
          <p class="muted">${t('about.contactBody')} <a href="mailto:contact@masdarqu.com" dir="ltr">contact@masdarqu.com</a></p>
        </section>
      </div>
    </div>`;
  return { title: t('about.title'), section: null, dock: true, content };
}
