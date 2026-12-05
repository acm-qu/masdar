// Tiny HTML templating. Every interpolated value is escaped unless it was produced by
// html`` itself or wrapped in raw() (for trusted markup such as icons). File titles, course
// names, tags and file names come from anonymous submissions, so escaping is the default.

const SAFE = Symbol('safe');

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const raw = (s) => ({ [SAFE]: true, toString: () => String(s) });

function part(v) {
  if (v == null || v === false) return '';
  if (Array.isArray(v)) return v.map(part).join('');
  if (v[SAFE]) return String(v);
  return esc(v);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += part(values[i]) + strings[i + 1];
  return raw(out);
}
