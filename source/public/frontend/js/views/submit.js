import { html } from '../html.js';
import { icon } from '../icons.js';
import { t, typeLabel, fileSize, semesterLabel } from '../i18n.js';
import { href, setLeaveGuard } from '../router.js';
import { postJson } from '../api.js';
import { loadCourses, normCode, prettyCode } from '../data.js';
import { departmentName } from '../qu.js';
import * as store from '../store.js';
import { stagger } from '../motion.js';
import { startUpload, zipFiles, checkFile, standardName, extOf, MAX_BYTES } from '../upload.js';

// /contribute/file?course=CODE: share a file for a course already on Masdar.
// The upload starts as soon as a file is chosen and runs while the rest is filled in; several
// files (or a folder) are packed into one ZIP first. A link can be given instead of a file.

const TYPES = ['exam', 'lecture-notes', 'assignment', 'solution', 'other'];
const SEMESTERS = ['Fall', 'Spring', 'Summer'];

export async function render({ query }) {
  const courses = await loadCourses();
  const known = new Map(courses.map((c) => [normCode(c.courseCode), { code: c.courseCode, name: c.courseName, dept: c.department, college: c.college }]));
  for (const r of store.requestedCourses()) if (!known.has(r.code)) known.set(r.code, { code: prettyCode(r.code), name: r.name, pending: true });
  const pre = query.get('course') ? known.get(normCode(query.get('course')))?.code || prettyCode(query.get('course')) : '';
  const year = new Date().getFullYear();

  const content = html`
    <div class="page submit-page">
      <nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="${href('/contribute')}">${t('contribute.title')}</a></nav>
      <header class="page-head">
        <h1 class="page-title">${t('submit.title')}</h1>
        <p class="muted">${t('submit.intro')}</p>
      </header>
      <form class="form submit-form" novalidate data-submit>
        <div class="form-cols">
          <section class="form-section" aria-labelledby="s-course">
            <h2 id="s-course" class="group-label">${t('submit.course')}</h2>
            <label class="field"><span class="sr-only">${t('submit.course')}</span>
              <input name="course" required list="course-options" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false"
                placeholder="${t('submit.coursePh')}" value="${pre}" aria-describedby="course-hint"></label>
            <datalist id="course-options">
              ${[...known.values()].map((c) => html`<option value="${c.code}">${c.name}</option>`)}
            </datalist>
            <p id="course-hint" class="field-hint" aria-live="polite"></p>

            <h2 class="group-label details-label">${t('submit.details')}</h2>
            <label class="field"><span class="label">${t('submit.fileTitle')}</span>
              <input name="title" required maxlength="200" placeholder="${t('submit.fileTitlePh')}"></label>
            <div class="field-row">
              <label class="field grow"><span class="label">${t('submit.type')}</span>
                <select name="type" required>
                  <option value="">${t('submit.choose')}</option>
                  ${TYPES.map((ty) => html`<option value="${ty}">${typeLabel(ty)}</option>`)}
                </select></label>
              <label class="field year-field"><span class="label">${t('submit.year')}</span>
                <input name="year" type="number" inputmode="numeric" required min="1977" max="${year + 1}" placeholder="${year}" dir="ltr"></label>
              <label class="field grow"><span class="label">${t('submit.semester')}</span>
                <select name="semester">
                  <option value="">${t('submit.anySemester')}</option>
                  ${SEMESTERS.map((s) => html`<option value="${s}">${semesterLabel(s)}</option>`)}
                </select></label>
            </div>
            <details class="more-fields">
              <summary>${t('submit.more')}</summary>
              <label class="field"><span class="label">${t('submit.description')}</span>
                <textarea name="description" rows="3" maxlength="2000" placeholder="${t('submit.descriptionPh')}"></textarea></label>
              <label class="field"><span class="label">${t('submit.tags')}</span>
                <input name="tags" maxlength="300" placeholder="${t('submit.tagsPh')}" aria-describedby="tags-hint"></label>
              <p id="tags-hint" class="meta">${t('submit.tagsHint')}</p>
            </details>
          </section>

          <section class="form-section" aria-labelledby="s-file">
            <h2 id="s-file" class="group-label">${t('submit.file')}</h2>
            <div class="dropzone" data-drop>
              <span class="drop-icon" aria-hidden="true">${icon('upload', 24)}</span>
              <span class="drop-text"><strong>${t('submit.drop')}</strong><span class="meta">${t('submit.dropSub')}</span></span>
              <span class="drop-buttons">
                <label class="btn btn-outline">${t('submit.chooseFiles')}<input type="file" multiple class="sr-only" data-files
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg"></label>
                <label class="btn btn-ghost">${t('submit.chooseFolder')}<input type="file" webkitdirectory multiple class="sr-only" data-folder></label>
              </span>
            </div>
            <div class="upload-card" data-card hidden>
              <div class="upload-head">
                <span class="upload-name" data-name></span>
                <button type="button" class="icon-btn" data-remove aria-label="${t('submit.remove')}">${icon('close', 20)}</button>
              </div>
              <span class="upload-status meta" data-status></span>
              <span class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span data-bar></span></span>
              <span class="meta" data-note>${t('submit.keepGoing')}</span>
            </div>
            <label class="field" data-link-field hidden><span class="label">${t('submit.link')}</span>
              <input name="link" type="url" dir="ltr" inputmode="url" placeholder="${t('submit.linkPh')}"></label>
            <button type="button" class="text-btn" data-toggle-link>${t('submit.useLink')}</button>
          </section>
        </div>
        <div class="form-error" role="alert" hidden></div>
        <div class="form-actions">
          <a class="btn btn-ghost" href="${href('/contribute')}">${t('common.cancel')}</a>
          <button type="submit" class="btn btn-primary" data-send>${t('submit.send')}</button>
        </div>
      </form>
    </div>`;

  function mount(root) {
    const form = root.querySelector('[data-submit]');
    const $ = (sel) => form.querySelector(sel);
    const courseIn = form.elements.course;
    const hint = $('#course-hint');
    const card = $('[data-card]');
    const err = $('.form-error');
    const send = $('[data-send]');
    const state = { upload: null, file: null, ext: '', pct: 0, completed: null, failed: null, useLink: false };

    // ----- course -----
    const matchCourse = () => known.get(normCode(courseIn.value));
    function courseHint() {
      const c = matchCourse();
      const v = courseIn.value.trim();
      if (c) {
        hint.innerHTML = String(html`${icon('check', 16)} <span>${c.name}${c.pending ? html` · ${t('submit.inReview')}` : c.dept ? html` · ${departmentName(c.dept, c.college)}` : ''}</span>`);
        hint.dataset.tone = 'ok';
      } else if (/^[a-z]{2,5}\s*\d{3}[a-z]?$/i.test(v)) {
        hint.innerHTML = String(html`${t('submit.courseMissing')} <a href="${href(`/contribute/course?code=${encodeURIComponent(normCode(v))}`)}">${t('submit.requestFirst')}</a>`);
        hint.dataset.tone = 'warn';
      } else {
        hint.textContent = '';
        delete hint.dataset.tone;
      }
    }
    courseIn.addEventListener('input', courseHint);
    courseIn.addEventListener('blur', () => { const c = matchCourse(); if (c) courseIn.value = c.code; });
    courseHint();

    // ----- file -----
    const setStatus = (text, pct) => {
      $('[data-status]').textContent = text;
      if (pct != null) {
        state.pct = pct;
        $('[data-bar]').style.width = `${pct}%`;
        $('.bar').setAttribute('aria-valuenow', String(pct));
      }
    };
    function reset() {
      state.upload?.abort();
      Object.assign(state, { upload: null, file: null, ext: '', pct: 0, completed: null, failed: null });
      card.hidden = true;
      card.classList.remove('failed', 'done');
      $('[data-drop]').hidden = state.useLink;
      for (const i of form.querySelectorAll('input[type=file]')) i.value = '';
    }
    async function choose(fileList) {
      const files = [...fileList].filter((f) => f.size > 0 || f.name);
      if (!files.length) return;
      reset();
      err.hidden = true;
      $('[data-drop]').hidden = true;
      card.hidden = false;
      $('[data-name]').textContent = files.length > 1 ? t('submit.files', { n: files.length }) : files[0].name;
      let file = files[0];
      if (files.length > 1) {
        if (files.reduce((s, f) => s + f.size, 0) > MAX_BYTES) return fail('too_large');
        try {
          file = await zipFiles(files, (p) => setStatus(t('submit.zipping', { pct: Math.floor(p * 100) }), 0));
        } catch { return fail('network'); }
      }
      const bad = checkFile(file);
      if (bad) return fail(bad);
      state.file = file;
      state.ext = extOf(file.name);
      setStatus(t('submit.progress', { sent: fileSize(0) || '0', total: fileSize(file.size) }), 0);
      const up = startUpload(file, ({ sent, total, retrying }) => {
        if (!form.isConnected) return up.abort(); // left the page
        const pct = Math.floor((sent / total) * 100);
        if (retrying) return setStatus(t(retrying === 'busy' ? 'submit.busy' : 'submit.retrying') + (pct ? ` ${pct}%` : ''), pct);
        setStatus(`${t('submit.progress', { sent: fileSize(sent) || '0', total: fileSize(total) })} · ${pct}%`, pct);
        if (state.sending) send.textContent = t('submit.finishing', { pct });
      });
      state.upload = up;
      up.done.then(() => {
        if (state.upload !== up) return;
        card.classList.add('done');
        setStatus(`${t('submit.uploaded')} · ${fileSize(file.size)}`, 100);
      }, (e) => { if (state.upload === up && e.code !== 'aborted') fail(e.code); });
    }
    function fail(code) {
      state.failed = code;
      card.classList.add('failed');
      setStatus(errorText(code), 0);
    }
    $('[data-files]').addEventListener('change', (e) => choose(e.target.files));
    $('[data-folder]').addEventListener('change', (e) => choose(e.target.files));
    $('[data-remove]').addEventListener('click', reset);
    const drop = $('[data-drop]');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      // shortcut: a dropped folder arrives with no files; "Choose a folder" handles folders.
      choose(e.dataTransfer.files);
    });
    $('[data-toggle-link]').addEventListener('click', (e) => {
      state.useLink = !state.useLink;
      reset();
      $('[data-link-field]').hidden = !state.useLink;
      e.currentTarget.textContent = state.useLink ? t('submit.useFile') : t('submit.useLink');
      if (state.useLink) form.elements.link.focus();
    });

    // Leaving mid-upload loses it; ask first, both for links inside Masdar and for closing the tab.
    const uploading = () => !!(state.upload && !state.completed && state.pct < 100 && !state.failed);
    setLeaveGuard(() => (form.isConnected && uploading() ? t('submit.leave') : null));
    const guard = (e) => {
      if (!form.isConnected) return window.removeEventListener('beforeunload', guard);
      if (uploading()) { e.preventDefault(); e.returnValue = t('submit.leave'); }
    };
    window.addEventListener('beforeunload', guard);

    // ----- submit -----
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.hidden = true;
      if (!form.checkValidity()) {
        form.querySelector(':invalid')?.focus();
        return showError(t('error.missing'));
      }
      const link = form.elements.link.value.trim();
      if (state.useLink ? !link : !state.upload) return showError(t('submit.needFile'));
      if (state.useLink && !/^https?:\/\/\S+$/i.test(link)) return showError(t('error.bad_link'));
      if (!state.useLink && state.failed) return showError(errorText(state.failed));

      const course = matchCourse();
      const code = course?.code || courseIn.value.trim();
      send.disabled = true;
      state.sending = true;
      let file;
      try {
        if (state.useLink) {
          file = { fileUrl: link, fileName: link.split('/').pop() || 'link', fileSize: 0 };
        } else {
          send.textContent = t('submit.finishing', { pct: state.pct });
          state.completed ||= await state.upload.complete(standardName(code, state.ext));
          file = state.completed;
        }
      } catch (e2) {
        state.sending = false;
        send.disabled = false;
        send.textContent = t('submit.send');
        if (e2.code !== 'aborted') fail(e2.code);
        return showError(errorText(e2.code));
      }
      send.textContent = t('submit.sending');
      const f = form.elements;
      const res = await postJson('/api/resources/submit', {
        courseCode: code, title: f.title.value.trim(), type: f.type.value, year: f.year.value,
        semester: f.semester.value || undefined, ...file,
        description: f.description.value.trim(),
        tags: f.tags.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean),
      });
      state.sending = false;
      send.disabled = false;
      send.textContent = t('submit.send');
      if (!res.ok) {
        return showError(res.data?.code === 'unknown_course'
          ? html`${res.message} <a href="${href(`/contribute/course?code=${encodeURIComponent(normCode(code))}`)}">${t('submit.requestFirst')}</a>`
          : res.message);
      }
      window.removeEventListener('beforeunload', guard);
      sent(root, res.data.resource, course, file);
    });
    function showError(msg) {
      err.innerHTML = String(html`${msg}`);
      err.hidden = false;
      err.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  return { title: t('submit.title'), section: 'contribute', dock: true, back: href('/contribute'), content, mount };
}

function errorText(code) {
  const key = `error.${code}`;
  return t(key) !== key ? t(key) : t('error.network');
}

function sent(root, r, course, file) {
  const c = r.courseCode;
  root.querySelector('.page').innerHTML = String(html`
    <section class="sent page narrow" aria-labelledby="sent-h" data-stagger>
      <div class="lattice" aria-hidden="true"></div>
      <h1 id="sent-h" class="page-title" tabindex="-1">${t('sent.title')}</h1>
      <p class="muted">${t('sent.body')}</p>
      <dl class="summary">
        <div><dt>${t('sent.file')}</dt><dd>${r.title} · ${typeLabel(r.type)} · <bdi>${[semesterLabel(r.semester), r.year].filter(Boolean).join(' ')}</bdi></dd></div>
        <div><dt>${t('sent.course')}</dt><dd><bdi class="code">${c}</bdi>${course?.name ? html` ${course.name}` : ''}</dd></div>
        ${file.fileSize ? html`<div><dt>${t('sent.size')}</dt><dd><bdi>${fileSize(file.fileSize)}</bdi></dd></div>` : ''}
      </dl>
      <div class="form-actions start">
        <a class="btn btn-primary" href="${href(`/contribute/file?course=${encodeURIComponent(normCode(c))}`)}">${t('sent.another')}</a>
        ${course && !course.pending ? html`<a class="btn btn-ghost" href="${href(`/c/${encodeURIComponent(normCode(c))}`)}">${t('sent.toCourse', { code: c })}</a>` : ''}
      </div>
    </section>`);
  stagger(root);
  root.querySelector('#sent-h').focus();
}
