import { html } from '../html.js';
import { icon, chevron } from '../icons.js';
import { t, plural } from '../i18n.js';
import { href } from '../router.js';
import { loadCourses, normCode } from '../data.js';
import { collegeName, departmentName, collegeShort, slug } from '../qu.js';
import * as store from '../store.js';
import { code } from '../components.js';

// Archive: college → department → course. Only courses with at least one file appear here;
// a course without files is found through search.
//   /archive                       every college, departments listed under each
//   /archive/:college              the same, with that college open
//   /archive/:college/:department  the department's courses

export function group(courses) {
  const colleges = new Map();
  for (const c of courses) {
    if (!(c.resourceCount > 0) || !c.college) continue;
    if (!colleges.has(c.college)) colleges.set(c.college, new Map());
    const depts = colleges.get(c.college);
    const d = c.department || '';
    if (!depts.has(d)) depts.set(d, []);
    depts.get(d).push(c);
  }
  return [...colleges.entries()]
    .map(([college, depts]) => ({
      college,
      departments: [...depts.entries()].map(([department, list]) => ({ department, courses: list }))
        .sort((a, b) => departmentName(a.department, college).localeCompare(departmentName(b.department, college))),
    }))
    .sort((a, b) => collegeName(a.college).localeCompare(collegeName(b.college)));
}

const deptHref = (college, department) => href(`/archive/${slug(college)}/${slug(department)}`);

export async function render({ params }) {
  const courses = await loadCourses();
  const tree = group(courses);
  const [cSlug, dSlug] = params;
  const college = cSlug && tree.find((x) => slug(x.college) === cSlug);
  const dept = college && dSlug && college.departments.find((d) => slug(d.department) === dSlug);

  if (dept) return departmentPage(college.college, dept);

  const content = html`
    <div class="page narrow archive">
      <header class="page-head">
        <h1 class="page-title">${t('archive.title')}</h1>
        <p class="muted">${t('archive.intro')}</p>
      </header>
      <ul class="college-list" role="list" data-stagger>
        ${tree.map((x) => html`
          <li>
            <details class="college" ${college ? (x === college ? html`open` : '') : (tree.length <= 2 ? html`open` : '')}>
              <summary>
                <span class="college-text"><span class="college-name">${collegeName(x.college)}</span>
                <span class="meta">${plural('departments', x.departments.length)}</span></span>
                <span class="disclosure" aria-hidden="true">${chevron(18)}</span>
              </summary>
              <ul class="dept-list" role="list">
                ${x.departments.map((d) => html`<li><a class="dept-link" href="${deptHref(x.college, d.department)}">
                  <span>${departmentName(d.department, x.college)}</span>
                  <span class="meta">${plural('courses', d.courses.length)}</span>${chevron(16)}</a></li>`)}
              </ul>
            </details>
          </li>`)}
      </ul>
      <aside class="note-box" data-reveal>
        <strong>${t('archive.missingTitle')}</strong>
        <span>${t('archive.missingBody')} <a href="${href('/contribute')}">${t('archive.shareFirst')}</a></span>
      </aside>
    </div>`;
  return { title: t('archive.title'), section: 'archive', dock: true, content };
}

function departmentPage(college, dept) {
  const content = html`
    <div class="page narrow archive">
      <nav class="crumbs" aria-label="${t('common.breadcrumb')}">
        <a href="${href('/archive')}">${t('archive.title')}</a>${chevron(14)}
        <a href="${href(`/archive/${slug(college)}`)}">${collegeShort(college)}</a>
      </nav>
      <header class="page-head">
        <h1 class="page-title">${departmentName(dept.department, college)}</h1>
        <p class="muted">${collegeName(college)} · ${plural('courses', dept.courses.length)}</p>
      </header>
      <ul class="course-list big" role="list" data-stagger>
        ${dept.courses.sort((a, b) => normCode(a.courseCode).localeCompare(normCode(b.courseCode))).map((c) => html`
          <li><a class="course-link" href="${href(`/c/${encodeURIComponent(normCode(c.courseCode))}`)}">
            ${code(c.courseCode)}<span class="name">${c.courseName}</span>
            <span class="meta">${plural('files', c.resourceCount)}</span>${chevron(16)}</a></li>`)}
      </ul>
    </div>`;
  return {
    title: departmentName(dept.department, college), section: 'archive', dock: true,
    back: href(`/archive/${slug(college)}`), content,
  };
}

// Desktop course page: the left pane with colleges, departments and saved courses.
export function archivePane(courses, current) {
  const tree = group(courses);
  const saved = store.savedCodes();
  const byCode = new Map(courses.map((c) => [normCode(c.courseCode), c]));
  return html`
    <span class="pane-label">${t('archive.title')}</span>
    ${tree.map((x) => html`
      <details class="pane-college" ${x.college === current?.college ? html`open` : ''}>
        <summary>${collegeName(x.college)}</summary>
        ${x.departments.map((d) => html`<a class="pane-link" href="${deptHref(x.college, d.department)}" ${d.department === current?.department && x.college === current?.college ? html`aria-current="true"` : ''}>
          <span>${departmentName(d.department, x.college)}</span><span class="n">${d.courses.length}</span></a>`)}
      </details>`)}
    ${saved.length ? html`
      <span class="pane-label">${t('saved.title')}</span>
      ${saved.slice(0, 6).map((s) => byCode.get(s) && html`<a class="pane-link" href="${href(`/c/${encodeURIComponent(s)}`)}">${code(s)}<span class="name">${byCode.get(s).courseName}</span></a>`)}` : ''}
    <a class="pane-link about" href="${href('/about')}">${t('footer.about')}</a>`;
}
