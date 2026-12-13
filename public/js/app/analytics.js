// Visitor statistics (src/modules/analytics.js): the page viewed, the time spent on it while visible, and a few actions
// (search, time window, share, submit...). No cookie and nothing stored on the device; nothing is sent when the browser
// asks not to be tracked (Do Not Track / Global Privacy Control). Admin pages are not counted.
import { R, LANG } from './context.js';
import { me, mePromise } from './nav.js';

const off = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;
let view = null; // { id, page, visibleMs, since }
let firstRef = document.referrer;

const send = (body, beacon = false) => {
  if (off) return;
  const data = JSON.stringify(body);
  try {
    if (beacon && navigator.sendBeacon) { navigator.sendBeacon('/api/a', new Blob([data], { type: 'application/json' })); return; }
    fetch('/api/a', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: data, keepalive: true, credentials: 'same-origin' }).catch(() => {});
  } catch { /* never breaks the page */ }
};
const spent = () => (view ? view.visibleMs + (view.since ? Date.now() - view.since : 0) : 0);
function heartbeat(beacon = false) {
  if (view && spent() > 0) send({ t: 'hb', id: view.id, ms: spent() }, beacon);
}

// Called once the page is shown (first load and every page change)
export async function pageview() {
  if (off) return;
  // logged in or not (the first page waits a moment for the answer)
  if (mePromise) await Promise.race([mePromise, new Promise((r) => { setTimeout(r, 1500); })]);
  const route = R.parseRoute(location.pathname, location.search);
  if (route.view === 'admin' || route.redirect) { heartbeat(true); view = null; return; }
  const path = location.pathname.replace(/^\/fr(?=\/|$)/, '') || '/';
  if (view && view.path === path) return; // same page (filters, sorting)
  heartbeat(true);
  view = { id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36), page: route.view || 'other', path, visibleMs: 0,
    since: document.visibilityState === 'visible' ? Date.now() : null };
  const q = new URLSearchParams(location.search);
  send({ t: 'pv', id: view.id, path: location.pathname + (q.get('cc') ? `?cc=${q.get('cc')}` : ''), page: view.page,
    ref: firstRef, utm: q.get('utm_source') || q.get('ref') || '', lang: navigator.language || LANG,
    logged: Boolean(me?.user) });
  firstRef = ''; // only the first page of the visit comes from another site
}

// An action: search, time, video, share, submit_start, submit_done, submit_error, login, lang, sort, filter, proof, discord
export function track(name, detail = '') {
  send({ t: 'ev', name, page: view?.page || 'other', detail: String(detail || '').slice(0, 80) });
}

document.addEventListener('visibilitychange', () => {
  if (!view) return;
  if (document.visibilityState === 'hidden') { view.visibleMs = spent(); view.since = null; heartbeat(true); } else if (!view.since) view.since = Date.now();
});
window.addEventListener('pagehide', () => heartbeat(true));
setInterval(() => { if (document.visibilityState === 'visible') heartbeat(); }, 30000);

// Actions seen from the clicks (the rest is sent by the modules: search, submit)
document.addEventListener('click', (e) => {
  const t = e.target;
  if (t.closest('a[data-time]')) track('time');
  else if (t.closest('[data-embed]')) track('video');
  else if (t.closest('[data-share]')) track('share');
  else if (t.closest('a.proof')) track('proof');
  else if (t.closest('a[href^="/auth/discord"]')) track('login');
  else if (t.closest('#navLang')) track('lang');
  else if (t.closest('a[href*="discord.gg"], a[href*="discord.com/invite"]')) track('discord');
  else if (t.closest('th[data-sort-key], table[data-sort] th:not(.nosort)')) track('sort');
}, true);
let filterSent = 0;
document.addEventListener('input', (e) => {
  if (e.target.closest('.table-tools') && Date.now() - filterSent > 30000) { filterSent = Date.now(); track('filter'); }
}, true);
