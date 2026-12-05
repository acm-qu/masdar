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

// Helpful votes on this device: { fileId: true }.
export const helpfulVotes = () => read('helpful', {});
export function setHelpful(id, on) {
  const votes = helpfulVotes();
  if (on) votes[id] = true; else delete votes[id];
  write('helpful', votes);
}
