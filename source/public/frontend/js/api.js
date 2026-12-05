import { t } from './i18n.js';

// JSON POST to the API. Never throws: returns { ok, data, message } where message is already
// translated (the server answers with an English message and a machine-readable code).
export async function postJson(url, body) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, data: null, message: t('error.network') };
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return { ok: true, data, message: '' };
  const key = res.status === 429 ? 'error.rate' : `error.${data.code}`;
  const message = t(key) !== key ? t(key) : (data.error || t('error.network'));
  return { ok: false, data, message, status: res.status };
}
