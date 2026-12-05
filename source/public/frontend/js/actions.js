import { html } from './html.js';
import { icon } from './icons.js';
import { t, lang, plural, fileSize, fileFormat, semesterLabel } from './i18n.js';
import { href } from './router.js';
import { openSheet, toast } from './sheet.js';
import { postJson } from './api.js';
import { normCode, prettyCode } from './data.js';
import * as store from './store.js';
import { downloadButton, code } from './components.js';
import { replay } from './motion.js';

// File and course actions shared by the course page and search: helpful, share, report, and
// the phone's "⋯" sheet that groups them.

const REASONS = ['wrong-course', 'broken', 'copyright', 'other'];
const SEMESTERS = {
  en: { fall: 'Fall', spring: 'Spring', summer: 'Summer' },
  ar: { fall: 'خريف', spring: 'ربيع', summer: 'صيف' },
};

// ---------- helpful ----------

// The count shown = the static count (rebuilt hourly) + this device's change not counted yet.
export function helpfulCount(f, generated) {
  return Math.max(0, (f.helpful || 0) + store.helpfulState(f.id, generated).pending);
}

export async function toggleHelpful(f, generated) {
  const on = !store.helpfulState(f.id, generated).on;
  store.setHelpful(f.id, on, generated);
  refreshHelpful(f, generated);
  const res = await postJson(`/api/resources/${encodeURIComponent(f.id)}/helpful`, { on });
  if (!res.ok) {
    store.setHelpful(f.id, !on, generated); // undo locally
    refreshHelpful(f, generated);
    return toast(res.message, { tone: 'danger' });
  }
  if (on) toast(t('helpful.thanks'));
}

// Every helpful control for this file on the page: [data-helpful="<id>"].
function refreshHelpful(f, generated) {
  const on = store.helpfulState(f.id, generated).on;
  const n = helpfulCount(f, generated);
  for (const el of document.querySelectorAll(`[data-helpful="${CSS.escape(f.id)}"]`)) {
    el.setAttribute('aria-pressed', String(on));
    const count = el.querySelector('[data-helpful-count]');
    if (count) count.textContent = el.dataset.style === 'sheet' ? (n ? plural('helpful', n) : t('helpful.none')) : String(n);
    replay(el.querySelector('svg') || el, 'm-pop');
  }
}

export function helpfulButton(f, generated, style = 'pill') {
  const on = store.helpfulState(f.id, generated).on;
  const n = helpfulCount(f, generated);
  if (style === 'sheet') {
    return html`<button type="button" class="sheet-row" data-helpful="${f.id}" data-style="sheet" aria-pressed="${String(on)}">
      ${icon('helpful')}<span class="sheet-row-text"><span>${t('helpful.mark')}</span><span class="sub" data-helpful-count>${n ? plural('helpful', n) : t('helpful.none')}</span></span>
      <span class="check" aria-hidden="true">${icon('check', 20)}</span></button>`;
  }
  return html`<button type="button" class="helpful-pill" data-act="helpful" data-helpful="${f.id}" aria-pressed="${String(on)}">${icon('helpful', 18)}<span>${t('helpful.label')} · <span data-helpful-count>${n}</span></span></button>`;
}

// ---------- share ----------

export function shareSheet(course, file = null) {
  const c = normCode(course.courseCode || course.code);
  const url = `${location.origin}${href(`/c/${encodeURIComponent(c)}`)}`;
  // Both lines are sent whatever the interface language, so each names the semester in its own.
  const when = (l) => (file ? [SEMESTERS[l][String(file.semester).toLowerCase()] || file.semester, file.year].filter(Boolean).join(' ') : '');
  const en = `${file ? `${file.title}${when('en') ? `, ${when('en')}` : ''} · ` : ''}${prettyCode(c)} ${course.courseName || ''}, free on Masdar`.trim();
  const ar = `${file ? `${file.title}${when('ar') ? `، ${when('ar')}` : ''} · ` : ''}${prettyCode(c)} ${course.courseName || ''}، مجانًا على مصدر`.trim();
  const message = `${lang() === 'ar' ? `${ar}\n${en}` : `${en}\n${ar}`}\n${url}`;

  openSheet({
    label: t('share.title'),
    body: html`
      <div class="sheet-head"><h2>${t('share.title')}</h2><p class="sub">${file ? html`${file.title} · ` : course.courseName ? html`${course.courseName} · ` : ''}${code(c)}</p></div>
      <div class="share-preview">
        <p lang="en" dir="ltr">${en}</p>
        <p lang="ar" dir="rtl">${ar}</p>
        <p class="share-url" dir="ltr">${url.replace(/^https?:\/\//, '')}</p>
      </div>
      <div class="sheet-actions">
        <a class="btn btn-primary btn-block" href="https://wa.me/?text=${encodeURIComponent(message)}" target="_blank" rel="noopener noreferrer" data-close>${t('share.whatsapp')}</a>
        <button type="button" class="btn btn-outline btn-block" data-copy>${icon('link', 20)}${t('share.copy')}</button>
        ${navigator.share ? html`<button type="button" class="btn btn-ghost btn-block" data-native>${icon('share', 20)}${t('share.more')}</button>` : ''}
      </div>`,
    onMount(d, close) {
      d.querySelector('[data-copy]').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(url); toast(t('share.copied')); close(); } catch { toast(url); }
      });
      d.querySelector('[data-native]')?.addEventListener('click', async () => {
        try { await navigator.share({ title: 'Masdar', text: message.replace(url, '').trim(), url }); close(); } catch {}
      });
    },
  });
}

// ---------- report ----------

export function reportSheet(file) {
  openSheet({
    label: t('report.title'),
    body: html`
      <form class="report-form" novalidate>
        <div class="sheet-head"><h2>${t('report.title')}</h2><p class="sub">${file.title} · ${code(file.code || file.courseCode)}</p></div>
        <fieldset class="choices">
          <legend class="sr-only">${t('report.title')}</legend>
          ${REASONS.map((r) => html`<label class="choice"><input type="radio" name="reason" value="${r}" required><span>${t(`report.${r}`)}</span></label>`)}
        </fieldset>
        <label class="field"><span class="sr-only">${t('report.details')}</span>
          <textarea name="note" rows="3" maxlength="500" placeholder="${t('report.details')}"></textarea></label>
        <p class="form-error" role="alert" hidden></p>
        <div class="sheet-actions">
          <button type="submit" class="btn btn-primary btn-block">${t('report.send')}</button>
          <button type="button" class="btn btn-ghost btn-block" data-close>${t('common.cancel')}</button>
        </div>
      </form>`,
    onMount(d, close) {
      const form = d.querySelector('form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const button = form.querySelector('[type="submit"]');
        button.disabled = true;
        const data = new FormData(form);
        const err = form.querySelector('.form-error');
        if (!data.get('reason')) {
          button.disabled = false;
          err.textContent = t('error.bad_reason');
          err.hidden = false;
          return;
        }
        const res = await postJson(`/api/resources/${encodeURIComponent(file.id || file._id)}/report`, {
          reason: data.get('reason'), note: String(data.get('note') || '').trim(),
        });
        button.disabled = false;
        if (!res.ok) {
          err.textContent = res.message;
          err.hidden = false;
          return;
        }
        close();
        toast(t('report.sent'));
      });
    },
  });
}

// ---------- the phone's "⋯" sheet ----------

export function fileActionsSheet(file, course, generated) {
  const meta = [fileFormat(file.name, file.url), fileSize(file.size)].filter(Boolean).join(' · ');
  openSheet({
    label: file.title,
    body: html`
      <div class="sheet-head"><h2>${file.title}</h2><p class="sub">${code(file.code)} · ${[semesterLabel(file.semester), file.year].filter(Boolean).join(' ')}</p></div>
      <div class="sheet-list">
        <a class="sheet-row" href="${file.url}" data-download="${file.id}" data-close ${String(file.url).startsWith('/files/') ? html`download` : html`target="_blank" rel="noopener noreferrer"`}>
          ${icon('download')}<span class="sheet-row-text"><span>${t('actions.download')}</span><span class="sub">${meta}</span></span></a>
        ${helpfulButton(file, generated, 'sheet')}
        <button type="button" class="sheet-row" data-act="share">${icon('share')}<span class="sheet-row-text"><span>${t('course.share')}</span><span class="sub">${t('share.sub')}</span></span></button>
        <button type="button" class="sheet-row" data-act="report">${icon('flag')}<span class="sheet-row-text"><span>${t('report.label')}</span></span></button>
      </div>
      <div class="sheet-actions"><button type="button" class="btn btn-ghost btn-block" data-close>${t('common.cancel')}</button></div>`,
    onMount(d, close) {
      d.querySelector('[data-helpful]').addEventListener('click', () => toggleHelpful(file, generated));
      d.querySelector('[data-act="share"]').addEventListener('click', () => { close(); shareSheet(course, file); });
      d.querySelector('[data-act="report"]').addEventListener('click', () => { close(); reportSheet(file); });
    },
  });
}

export { downloadButton };
