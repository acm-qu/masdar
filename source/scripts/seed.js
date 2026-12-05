// Sample data for local development: npm run seed (run-local.sh does it for you).
// Only runs on an empty database, so it never touches real data. Adds 10 courses in 3 colleges,
// 12 live files with placeholder files on disk, and a course and a file waiting for review with
// an open report, so the moderator console has something to show.
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { query, run, closePool } from '../public/services/pgService.js';

const ENG = ['College of Engineering', 'Computer Science & Engineering Department'];
const SCI = (dept) => ['College of Arts and Sciences', dept];
const COURSES = [
  ['CMPS 151', 'Programming Concepts', ...ENG],
  ['CMPS 205', 'Discrete Structures for Computing', ...ENG],
  ['CMPS 251', 'Object-Oriented Programming', ...ENG],
  ['CMPS 303', 'Data Structures', ...ENG],
  ['MATH 101', 'Calculus I', ...SCI('Mathematics and Statistics Department')],
  ['MATH 102', 'Calculus II', ...SCI('Mathematics and Statistics Department')],
  ['PHYS 191', 'General Physics For Engineering I', ...SCI('Physics and Material Sciences Department')],
  ['ENGL 203', 'English Language II Post Foundation', ...SCI('English Literature and Linguistics Department')],
  ['CHEM 101', 'General Chemistry I', ...SCI('Chemistry & Earth Sciences Department')],
  ['ACCT 211', 'Principles of Financial Accounting', 'College of Business and Economics', 'Accounting and Information Systems Department'],
];
// code, title, type, year, semester, file name, downloads, days ago, tags
const FILES = [
  ['CMPS 251', 'Final exam', 'exam', 2025, 'Fall', 'Final.pdf', 64, 20, ['final']],
  ['CMPS 251', 'Midterm 2', 'exam', 2025, 'Fall', 'Midterm 2.pdf', 87, 35, ['midterm']],
  ['CMPS 251', 'Lecture notes, weeks 1–14', 'lecture-notes', 2025, 'Fall', 'Notes.zip', 45, 0, ['notes']],
  ['CMPS 205', 'Midterm 2', 'exam', 2025, 'Fall', 'Midterm 2.pdf', 41, 30, ['midterm']],
  ['CMPS 151', 'Assignment 3 solution', 'solution', 2025, 'Fall', 'A3 solution.pdf', 18, 3, ['assignment']],
  ['CMPS 303', 'Midterm 1', 'exam', 2025, 'Spring', 'Midterm 1.pdf', 12, 9, ['midterm']],
  ['MATH 101', 'Midterm 2 with answers', 'exam', 2025, 'Fall', 'Midterm 2.pdf', 22, 1, ['midterm', 'answers']],
  ['MATH 101', 'Formula sheet', 'other', 2025, 'Fall', 'Formula sheet.pdf', 29, 40, []],
  ['MATH 102', 'Final exam', 'exam', 2024, 'Fall', 'Final.pdf', 33, 90, ['final']],
  ['PHYS 191', 'Final exam', 'exam', 2024, 'Spring', 'Final.pdf', 17, 60, ['final']],
  ['ENGL 203', 'Essay rubric', 'other', 2025, 'Spring', 'Rubric.pdf', 4, 5, []],
  ['ACCT 211', 'Chapter summaries', 'lecture-notes', 2025, 'Fall', 'Summaries.pdf', 9, 12, []],
];

// A one-page PDF that says what it is, and an empty ZIP: enough for downloads to open.
const pdf = (text) => {
  const body = `BT /F1 18 Tf 72 720 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const at = objs.map((o, i) => { const pos = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return pos; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  return Buffer.from(`${out}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
};
const emptyZip = Buffer.from([0x50, 0x4b, 0x05, 0x06, ...new Array(18).fill(0)]);

const [{ n }] = await query('SELECT count(*)::int AS n FROM courses');
if (n > 0) {
  console.log(`Seed skipped: the database already has ${n} courses.`);
} else {
  for (const [code, name, college, dept] of COURSES) {
    await run(`INSERT INTO courses (course_code, course_name, college, department, status) VALUES ($1, $2, $3, $4, 'approved')`,
      [code, name, college, dept]);
  }
  await run(`INSERT INTO courses (course_code, course_name, college, department, status)
    VALUES ('CMPS 405', 'Operating Systems', $1, $2, 'pending')`, ENG);

  const add = async ([code, title, type, year, semester, name, downloads, days, tags], status) => {
    const id = crypto.randomBytes(12).toString('hex'); // same shape as real uploads
    const fileName = `${code.replace(' ', '')} ${name}`;
    const bytes = name.endsWith('.zip') ? emptyZip : pdf(`${code} ${title} (sample file)`);
    const dir = status === 'approved' ? path.join(process.env.FILES_DIR, id) : path.join(process.env.INCOMING_DIR, 'done', id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, fileName), bytes);
    const [r] = await query(`INSERT INTO resources (course_code, title, type, year, semester, file_url, file_name, file_size,
        downloads, upload_date, tags, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now() - ($10 || ' days')::interval, $11, $12) RETURNING id`,
      [code, title, type, year, semester, `/files/${id}/${encodeURIComponent(fileName)}`, fileName, bytes.length,
        downloads, String(days), tags, status]);
    return r.id;
  };
  const ids = [];
  for (const f of FILES) ids.push(await add(f, 'approved'));
  await add(['CMPS 405', 'Final exam', 'exam', 2025, 'Fall', 'Final.pdf', 0, 2, []], 'pending');
  await run(`INSERT INTO reports (resource_id, reason, note) VALUES ($1, 'broken', 'Pages 3 and 4 are missing')`, [ids[0]]);
  console.log(`Seeded ${COURSES.length + 1} courses, ${FILES.length + 1} files and 1 report.`);
}
await closePool();
