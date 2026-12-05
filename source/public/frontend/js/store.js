// Everything Masdar remembers lives on the device (localStorage): theme, language, saved
// courses, the files already seen per course, and helpful votes. No accounts, nothing to sync.
// Storage can be unavailable (private mode, blocked site data), so every access is guarded
// and the app works without it.

const KEY = 'masdar:';

function read(name, fallback) {
  try {
    const v = localStorage.getItem(KEY + name);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
function write(name, value) {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); } catch {}
}

export const getTheme = () => read('theme', null);         // 'paper' | 'night' | null (follow the device)
export const setTheme = (v) => write('theme', v);
export const getLang = () => read('lang', null);            // 'en' | 'ar' | null
export const setLangPref = (v) => write('lang', v);
export const getCollege = () => read('college', null);       // filter for Home and search, null = all
export const setCollege = (v) => write('college', v || null);
export const getMajor = () => read('major', null);           // department within the college, null = all
export const setMajor = (v) => write('major', v || null);

export const savedCodes = () => read('saved', []);
export const isSaved = (code) => savedCodes().includes(code);
export function toggleSaved(code) {
  const list = savedCodes();
  const next = list.includes(code) ? list.filter((c) => c !== code) : [code, ...list];
  write('saved', next);
  return next.includes(code);
}

// File ids seen per course, for the "N new" pill on saved courses.
export const seenIds = (code) => read(`seen:${code}`, null);
export const markSeen = (code, ids) => write(`seen:${code}`, ids);

// Helpful votes on this device: { fileId: { on, pending, gen } }.
//   on:      this device's current vote
//   pending: net change (+1/-1/0) not yet in the static count, which is rebuilt hourly
//   gen:     when the static data this device was looking at was generated
// When newer static data arrives (generated > gen) the pending change is assumed counted.
export const helpfulVotes = () => read('helpful', {});
export function helpfulState(id, generated = 0) {
  const v = helpfulVotes()[id];
  if (!v) return { on: false, pending: 0 };
  return { on: v.on, pending: generated > v.gen ? 0 : v.pending };
}
export function setHelpful(id, on, generated = 0) {
  const votes = helpfulVotes();
  const prev = helpfulState(id, generated);
  votes[id] = { on, pending: prev.pending + (on ? 1 : -1), gen: generated };
  write('helpful', votes);
}

// Courses this device requested ({ code, name }), so the share form knows them while they are
// still in review (only approved courses are in the static data).
export const requestedCourses = () => read('requested', []);
export function addRequested(course) {
  const code = String(course.courseCode || '').replace(/\s+/g, '').toUpperCase();
  const list = requestedCourses().filter((c) => c.code !== code);
  write('requested', [{ code, name: course.courseName }, ...list].slice(0, 20));
}

// A random id for this browser, so a helpful vote counts once per device. Not tied to a person.
export function deviceId() {
  let id = read('device', null);
  if (!id) {
    id = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    write('device', id);
  }
  return id;
}
