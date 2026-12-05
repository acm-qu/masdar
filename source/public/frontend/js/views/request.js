import { html } from '../html.js';
import { t } from '../i18n.js';
import { href } from '../router.js';
import { postJson } from '../api.js';
import { prettyCode, normCode } from '../data.js';
import { COLLEGES, collegeName, departmentName } from '../qu.js';
import { stagger } from '../motion.js';
import * as store from '../store.js';

// /contribute/course?code=: ask for a course to be added (reviewed by a moderator).
export function render({ query }) {
  const code = query.get('code') ? prettyCode(query.get('code')) : '';
  const [before, after = ''] = t('request.intro', { link: '\u0000' }).split('\u0000');
  const content = html`
    <div class="page narrow">
      <nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="${href('/contribute')}">${t('contribute.title')}</a></nav>
      <header class="page-head">
        <h1 class="page-title">${t('request.title')}</h1>
        <p class="muted">${before}<a href="${href(`/contribute/file${code ? `?course=${encodeURIComponent(normCode(code))}` : ''}`)}">${t('request.shareLink')}</a>${after}</p>
      </header>
      <form class="form" novalidate data-request>
        <label class="field"><span class="label">${t('request.college')}</span>
          <select name="college" required>
            <option value="">${t('submit.choose')}</option>
            ${Object.keys(COLLEGES).map((c) => html`<option value="${c}">${collegeName(c)}</option>`)}
          </select></label>
        <label class="field"><span class="label">${t('request.department')}</span>
          <select name="department" required disabled><option value="">${t('submit.choose')}</option></select></label>
        <div class="field-row">
          <label class="field code-field"><span class="label">${t('request.code')}</span>
            <input name="code" required dir="ltr" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="${t('request.codePh')}" value="${code}" maxlength="12"></label>
          <label class="field grow"><span class="label">${t('request.name')}</span>
            <input name="name" required maxlength="150" placeholder="${t('request.namePh')}"></label>
        </div>
        <div class="form-error" role="alert" hidden></div>
        <div class="form-actions">
          <a class="btn btn-ghost" href="${href('/contribute')}">${t('common.cancel')}</a>
          <button type="submit" class="btn btn-primary">${t('request.send')}</button>
        </div>
      </form>
    </div>`;

  function mount(root) {
    const form = root.querySelector('[data-request]');
    const college = form.elements.college;
    const dept = form.elements.department;
    const err = form.querySelector('.form-error');
    college.addEventListener('change', () => {
      const depts = COLLEGES[college.value]?.departments || {};
      dept.innerHTML = String(html`<option value="">${t('submit.choose')}</option>
        ${Object.keys(depts).map((d) => html`<option value="${d}">${departmentName(d, college.value)}</option>`)}`);
      dept.disabled = !college.value;
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.hidden = true;
      if (!form.checkValidity()) {
        form.querySelector(':invalid')?.focus();
        return showError(t('error.missing'));
      }
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      const res = await postJson('/api/courses/request', {
        courseCode: form.elements.code.value, courseName: form.elements.name.value,
        college: college.value, department: dept.value,
      });
      button.disabled = false;
      if (res.ok) {
        store.addRequested(res.data.course);
        return sent(root, res.data.course);
      }
      const c = res.data?.courseCode;
      if (res.data?.code === 'course_exists' || res.data?.code === 'course_pending') {
        return showError(html`${t(`error.${res.data.code}`, { code: c })}
          ${res.data.code === 'course_exists'
            ? html` <a href="${href(`/c/${encodeURIComponent(normCode(c))}`)}">${t('error.openCourse', { code: c })}</a>`
            : html` <a href="${href(`/contribute/file?course=${encodeURIComponent(normCode(c))}`)}">${t('request.shareFor', { code: c })}</a>`}`);
      }
      showError(res.message);
    });
    function showError(msg) {
      err.innerHTML = String(html`${msg}`);
      err.hidden = false;
    }
  }

  return { title: t('request.title'), section: 'contribute', dock: true, back: href('/contribute'), content, mount };
}

function sent(root, course) {
  const c = course.courseCode;
  root.querySelector('.page').innerHTML = String(html`
    <section class="sent" aria-labelledby="sent-h" data-stagger>
      <div class="lattice" aria-hidden="true"></div>
      <h1 id="sent-h" class="page-title" tabindex="-1">${t('request.sentTitle')}</h1>
      <p class="muted">${t('request.sentBody')}</p>
      <dl class="summary">
        <div><dt>${t('sent.course')}</dt><dd><bdi class="code">${c}</bdi> ${course.courseName}</dd></div>
      </dl>
      <div class="form-actions start">
        <a class="btn btn-primary" href="${href(`/contribute/file?course=${encodeURIComponent(normCode(c))}`)}">${t('request.shareFor', { code: c })}</a>
        <a class="btn btn-ghost" href="${href('/')}">${t('nav.home')}</a>
      </div>
    </section>`);
  stagger(root);
  root.querySelector('#sent-h').focus();
}
