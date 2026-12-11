// What every part of the browser code shares: site data, renderer (R), language, cookie consent, storage
import { createRenderer } from '../shared/render/index.js';

const $app = document.getElementById('app');
const meta = JSON.parse(document.getElementById('site-meta').textContent);
// The page's language (/fr/... is French): the renderer and the texts below follow it
const LANG = document.documentElement.lang === 'fr' ? 'fr' : 'en';
const R = createRenderer(meta, LANG);
const { esc, url, tr, h } = R;
const { DISCORD_ICON } = R;

// ---------- Cookie consent ----------
// The choice itself is stored in the browser (that storage is allowed without consent) and asked again after 6 months.
const CONSENT_KEY = 'cookieConsent';
const CONSENT_DAYS = 180;
const OPTIONAL_KEYS = ['player', 'discordJoined']; // remembered only if cookies are accepted
const consent = {
  get() {
    try {
      const c = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null');
      if (!c || Date.now() - c.at > CONSENT_DAYS * 86400000) return null;
      return c.value;
    } catch { return null; }
  },
  set(value) {
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify({ value, at: Date.now() })); } catch { /* ignore */ }
  },
};

function localGet(k, d) { try { return localStorage.getItem(k) || d; } catch { return d; } }
function localSet(k, v) {
  if (OPTIONAL_KEYS.includes(k) && consent.get() !== 'accepted') return;
  try { localStorage.setItem(k, v); } catch { /* ignore */ }
}
const session = {
  get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
};

async function postJson(href, body) {
  const r = await fetch(href, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || tr('Something went wrong.', 'Une erreur est survenue.'));
  return data;
}

export { esc, tr, LANG, meta, url, h, consent, R, $app, postJson, DISCORD_ICON, session, localSet, localGet, OPTIONAL_KEYS };
