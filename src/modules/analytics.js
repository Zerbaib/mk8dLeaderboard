// Visitor statistics of the site, without cookies and without storing anything on the visitor's device.
// A visitor is a hash of (IP address + browser + a random key that changes every day): the same person is counted once
// a day, cannot be followed from one day to the next, and the IP address itself is never written anywhere.
// Bots, the admins, and browsers that ask not to be tracked (Do Not Track / Global Privacy Control) are not counted.
// Raw page views are kept 13 months. Read by the admin page (Visitors tab) and the bot's weekly report.
const crypto = require('crypto');
const { db } = require('../db/connection');

db.exec(`
CREATE TABLE IF NOT EXISTS an_views (
  id      TEXT PRIMARY KEY,         -- random id made by the page (to add the time spent on it)
  day     TEXT NOT NULL,            -- YYYY-MM-DD (UTC)
  ts      INTEGER NOT NULL,         -- ms
  vid     TEXT NOT NULL,            -- visitor of the day (hash, see above)
  path    TEXT NOT NULL,
  page    TEXT NOT NULL,            -- kind of page: home, track, player, submit...
  ref     TEXT,                     -- site the visitor came from (host only), or utm_source
  device  TEXT, browser TEXT, os TEXT, lang TEXT, country TEXT,
  logged  INTEGER NOT NULL DEFAULT 0,
  dur     INTEGER NOT NULL DEFAULT 0 -- ms spent on the page (visible)
);
CREATE INDEX IF NOT EXISTS idx_an_views_day ON an_views (day, vid, ts);
CREATE TABLE IF NOT EXISTS an_events (
  day TEXT NOT NULL, ts INTEGER NOT NULL, vid TEXT NOT NULL, name TEXT NOT NULL, page TEXT, detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_an_events_day ON an_events (day, name);
`);

const BOTS = /bot|crawl|spider|slurp|bing|preview|facebookexternalhit|embedly|discord|telegram|whatsapp|headless|lighthouse|pagespeed|curl|wget|python|axios|node-fetch|go-http|java\/|httpclient|okhttp|monitor|uptime|scan/i;
const PAGES = new Set(['home', 'track', 'tracks', 'players', 'player', 'countries', 'regions', 'combos', 'activity', 'events', 'event',
  'submit', 'account', 'private', 'privacy', 'terms', 'legal', 'points', 'notfound', 'other']);
const EVENTS = new Set(['search', 'search_go', 'time', 'video', 'share', 'submit_start', 'submit_done', 'submit_error', 'login', 'lang',
  'sort', 'filter', 'proof', 'discord', 'cc', 'private_create']);

const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
// The key of the day: random, kept only for the day (in the database so a restart keeps the same visitors)
let salt = null;
function saltOf(day) {
  if (salt?.day === day) return salt.key;
  let saved = null;
  try { saved = JSON.parse(db.prepare("SELECT value FROM kv WHERE key = 'an_salt'").get()?.value || 'null'); } catch { saved = null; }
  salt = saved?.day === day ? saved : { day, key: crypto.randomBytes(16).toString('hex') };
  if (saved?.day !== day) db.prepare("INSERT INTO kv (key, value) VALUES ('an_salt', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(salt));
  return salt.key;
}
const visitor = (ip, ua, day) => crypto.createHash('sha256').update(`${saltOf(day)}|${ip}|${ua}`).digest('hex').slice(0, 16);

function parseUa(ua) {
  const device = /iPad|Tablet|(Android(?!.*Mobile))/i.test(ua) ? 'tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'mobile' : 'desktop';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad|iOS/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android'
    : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  return { device, browser, os };
}
const clean = (v, n) => String(v || '').slice(0, n);

// Limits per visitor and day (a broken page cannot fill the database)
const counts = new Map();
let countsDay = null;
function allowed(vid, day) {
  if (countsDay !== day) { counts.clear(); countsDay = day; }
  const n = (counts.get(vid) || 0) + 1;
  counts.set(vid, n);
  return n <= 600;
}

// One message from a page: { t: 'pv' | 'hb' | 'ev', ... }. req: Express request (IP, user agent, admin)
function record(body, { ip, ua, host, country, skip }) {
  if (!body || typeof body !== 'object' || skip || !ua || BOTS.test(ua)) return;
  const now = Date.now();
  const day = dayOf(now);
  const vid = visitor(ip, ua, day);
  if (!allowed(vid, day)) return;
  const page = PAGES.has(body.page) ? body.page : 'other';
  if (body.t === 'pv') {
    const id = clean(body.id, 24);
    if (!/^[a-z0-9]{8,24}$/i.test(id)) return;
    let ref = clean(body.utm, 60).toLowerCase() || null;
    if (!ref && body.ref) { try { const h = new URL(body.ref).hostname.replace(/^www\./, ''); if (h && h !== host.replace(/^www\./, '')) ref = h; } catch { /* not a link */ } }
    const { device, browser, os } = parseUa(ua);
    db.prepare(`INSERT OR IGNORE INTO an_views (id, day, ts, vid, path, page, ref, device, browser, os, lang, country, logged)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, day, now, vid, clean(body.path, 200) || '/', page, ref, device, browser, os, clean(body.lang, 12) || null, country || null, body.logged ? 1 : 0);
  } else if (body.t === 'hb') {
    // time spent on a page (only grows, at most 2 hours)
    const ms = Math.min(2 * 3600000, Math.max(0, Number(body.ms) || 0));
    db.prepare('UPDATE an_views SET dur = MAX(dur, ?) WHERE id = ? AND vid = ?').run(ms, clean(body.id, 24), vid);
  } else if (body.t === 'ev' && EVENTS.has(body.name)) {
    db.prepare('INSERT INTO an_events (day, ts, vid, name, page, detail) VALUES (?, ?, ?, ?, ?, ?)')
      .run(day, now, vid, body.name, page, clean(body.detail, 80) || null);
  }
}

function purge() {
  const before = dayOf(Date.now() - 400 * 86400000);
  db.prepare('DELETE FROM an_views WHERE day < ?').run(before);
  db.prepare('DELETE FROM an_events WHERE day < ?').run(before);
}

// ---------- Reading ----------
const SESSION_GAP = 30 * 60000;
// Visits: the page views of a visitor of the day, cut after 30 minutes without anything
function sessionsOf(views) {
  const out = [];
  let cur = null;
  for (const v of views) { // sorted by vid, ts
    if (!cur || cur.vid !== v.vid || v.ts - cur.end > SESSION_GAP) {
      cur = { vid: v.vid, day: v.day, start: v.ts, end: v.ts + v.dur, pages: 0, entry: v.page, entryPath: v.path, ref: v.ref };
      out.push(cur);
    }
    cur.pages++;
    cur.end = Math.max(cur.end, v.ts + v.dur);
  }
  return out;
}
const days = (n, end = Date.now()) => Array.from({ length: n }, (_, i) => dayOf(end - (n - 1 - i) * 86400000));
const median = (list) => { if (!list.length) return 0; const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

function periodStats(from, to) {
  const views = db.prepare('SELECT day, ts, vid, path, page, ref, dur FROM an_views WHERE day >= ? AND day <= ? ORDER BY vid, ts').all(from, to);
  const sessions = sessionsOf(views);
  const visitors = new Set(views.map((v) => `${v.day}|${v.vid}`)).size; // visitors counted per day
  const lengths = sessions.map((s) => s.end - s.start);
  return {
    views, sessions, visitors, pageviews: views.length,
    avgSession: lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0,
    medianSession: median(lengths),
    bounce: sessions.length ? sessions.filter((s) => s.pages === 1 && s.end - s.start < 10000).length / sessions.length : 0,
  };
}

function stats(n = 30) {
  const list = days(n);
  const from = list[0]; const to = list[list.length - 1];
  const prevList = days(n, Date.now() - n * 86400000);
  const cur = periodStats(from, to);
  const prev = periodStats(prevList[0], prevList[prevList.length - 1]);
  const byDay = Object.fromEntries(list.map((d) => [d, { day: d, visitors: new Set(), pageviews: 0, sessions: 0, time: 0 }]));
  cur.views.forEach((v) => { const d = byDay[v.day]; if (d) { d.visitors.add(v.vid); d.pageviews++; } });
  cur.sessions.forEach((s) => { const d = byDay[s.day]; if (d) { d.sessions++; d.time += s.end - s.start; } });
  const perDay = list.map((d) => { const o = byDay[d]; return { day: d, visitors: o.visitors.size, pageviews: o.pageviews, sessions: o.sessions, avgSession: o.sessions ? o.time / o.sessions : 0 }; });
  const group = (rows, key, limit = 10) => {
    const m = new Map();
    rows.forEach((r) => { const k = typeof key === 'function' ? key(r) : r[key]; if (k) m.set(k, (m.get(k) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k, v]) => ({ key: k, n: v }));
  };
  const viewsDetail = db.prepare('SELECT device, browser, os, lang, country, logged, page, path, dur FROM an_views WHERE day >= ?').all(from);
  // time spent per kind of page
  const pageTime = new Map();
  viewsDetail.forEach((v) => { const o = pageTime.get(v.page) || { page: v.page, views: 0, time: 0 }; o.views++; o.time += v.dur; pageTime.set(v.page, o); });
  const buckets = [[10000, '< 10 s'], [30000, '10-30 s'], [60000, '30 s - 1 min'], [180000, '1-3 min'], [600000, '3-10 min'], [1800000, '10-30 min'], [Infinity, '30 min +']];
  const lengths = buckets.map(([, label]) => ({ key: label, n: 0 }));
  cur.sessions.forEach((s) => { const i = buckets.findIndex(([max]) => s.end - s.start < max); lengths[i].n++; });
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, n: 0 }));
  cur.views.forEach((v) => { hours[new Date(v.ts).getUTCHours()].n++; });
  const events = db.prepare('SELECT name, COUNT(*) AS n, COUNT(DISTINCT day || vid) AS visitors FROM an_events WHERE day >= ? GROUP BY name ORDER BY n DESC').all(from);
  const ev = Object.fromEntries(events.map((e) => [e.name, e]));
  const fiveMin = db.prepare('SELECT COUNT(DISTINCT vid) AS n FROM an_views WHERE ts > ? OR (ts + dur) > ?').get(Date.now() - 5 * 60000, Date.now() - 5 * 60000).n;
  return {
    days: n, since: db.prepare('SELECT MIN(day) AS d FROM an_views').get().d,
    live: fiveMin,
    totals: { visitors: cur.visitors, sessions: cur.sessions.length, pageviews: cur.pageviews, avgSession: cur.avgSession, medianSession: cur.medianSession, bounce: cur.bounce,
      pagesPerVisit: cur.sessions.length ? cur.pageviews / cur.sessions.length : 0 },
    previous: { visitors: prev.visitors, sessions: prev.sessions.length, pageviews: prev.pageviews, avgSession: prev.avgSession, bounce: prev.bounce },
    perDay,
    pages: [...pageTime.values()].sort((a, b) => b.views - a.views).map((p) => ({ ...p, avg: p.views ? p.time / p.views : 0 })),
    paths: group(viewsDetail, 'path', 15),
    entries: group(cur.sessions, 'entryPath', 10),
    referrers: group(cur.sessions, (s) => s.ref || '(direct)', 10),
    devices: group(viewsDetail, 'device'), browsers: group(viewsDetail, 'browser'), os: group(viewsDetail, 'os'),
    langs: group(viewsDetail, (v) => (v.lang || '').split('-')[0] || null), countries: group(viewsDetail, 'country'),
    logged: viewsDetail.filter((v) => v.logged).length,
    lengths, hours, events,
    funnel: { visitors: cur.visitors, submitPage: new Set(cur.views.filter((v) => v.page === 'submit').map((v) => `${v.day}|${v.vid}`)).size,
      started: ev.submit_start?.visitors || 0, sent: ev.submit_done?.visitors || 0 },
    searches: db.prepare("SELECT detail, COUNT(*) AS n FROM an_events WHERE day >= ? AND name = 'search_go' AND detail IS NOT NULL GROUP BY LOWER(detail) ORDER BY n DESC LIMIT 10").all(from),
  };
}

// Short summary for the bot's weekly report
function summary(n = 7) {
  const list = days(n);
  const cur = periodStats(list[0], list[list.length - 1]);
  const pl = days(n, Date.now() - n * 86400000);
  const prev = periodStats(pl[0], pl[pl.length - 1]);
  const submits = db.prepare("SELECT COUNT(*) AS n FROM an_events WHERE day >= ? AND name = 'submit_done'").get(list[0]).n;
  return { visitors: cur.visitors, prevVisitors: prev.visitors, pageviews: cur.pageviews, avgSession: cur.avgSession, submits };
}

module.exports = { record, purge, stats, summary, parseUa, BOTS };
