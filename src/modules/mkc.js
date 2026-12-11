// MKCentral (mkcentral.com) profiles of the players, found from their Discord account.
// MKCentral checks the Discord account of its players itself, so a match on the Discord ID is reliable.
// Used for the MKC badge on the player pages and to pre-fill the name and country of a new account.
// Public registry API, not documented: every error is ignored and the site works without it. MKCENTRAL=off disables it.
const store = require('../db');

const { db } = store;
const API = 'https://mkcentral.com/api/registry/players';
const ENABLED = String(process.env.MKCENTRAL || 'on').toLowerCase() !== 'off';
// Cache: every page (badge, form, Discord role) reads the database, never MKCentral. MKCentral is only asked
// when a profile is missing or older than MAX_AGE, within an hourly budget, and not at all for a while after an error.
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;  // a profile (or "no profile") is fetched again after 7 days
const SWEEP_EVERY = 10 * 60 * 1000;       // background refresh of the linked players
const SWEEP_SIZE = 5;                     // profiles per sweep (2 s apart): 30 per hour at most
const MAX_PER_HOUR = Number(process.env.MKCENTRAL_MAX_PER_HOUR || 60); // HTTP requests to MKCentral per hour, everything included
const PAUSE_MIN = 30 * 60 * 1000;         // after an error: no request for 30 min, doubled at each new error (6 h max)
const PAUSE_MAX = 6 * 60 * 60 * 1000;

db.exec(`CREATE TABLE IF NOT EXISTS mkc_profiles (
  discord_id TEXT PRIMARY KEY,
  mkc_id     INTEGER,          -- NULL: no visible MKCentral profile for this Discord account
  name       TEXT,
  country    TEXT,
  team_id    INTEGER,
  team_name  TEXT,
  team_tag   TEXT,
  fetched_at INTEGER NOT NULL
)`);

// Profile picture path on MKCentral (/img/avatars/...), offered as a profile picture on the account page
if (!db.prepare('PRAGMA table_info(mkc_profiles)').all().some((c) => c.name === 'avatar')) {
  db.exec('ALTER TABLE mkc_profiles ADD COLUMN avatar TEXT');
  db.exec('UPDATE mkc_profiles SET fetched_at = 0 WHERE mkc_id IS NOT NULL'); // fetched again soon, to get their pictures
}
// MK8DX teams (up to 2: 150cc and 200cc rosters when they are different teams), JSON [{ id, name, tag, modes }].
// The team_* columns keep the first one. Profiles fetched before: fetched again soon, to get their second team.
if (!db.prepare('PRAGMA table_info(mkc_profiles)').all().some((c) => c.name === 'teams')) {
  db.exec('ALTER TABLE mkc_profiles ADD COLUMN teams TEXT');
  db.exec('UPDATE mkc_profiles SET fetched_at = 0 WHERE mkc_id IS NOT NULL');
}
const MKC_AVATAR = /^\/img\/avatars\/[\w.-]{1,120}\.(png|jpe?g|webp|gif)$/i;

const HEADERS = { 'User-Agent': 'mk8dx-leaderboard (MKC badge, non-commercial fan site)', Accept: 'application/json' };
const profileUrl = (id) => `https://mkcentral.com/en-us/registry/players/profile?id=${id}`;
const teamUrl = (id) => `https://mkcentral.com/en-us/registry/teams/profile?id=${id}`;

// { id, name, country, team, teams, url } or null. teams: [{ name, tag, url, modes }] (team = the first one)
function get(discordId) {
  if (!discordId) return null;
  const r = db.prepare('SELECT * FROM mkc_profiles WHERE discord_id = ? AND mkc_id IS NOT NULL').get(String(discordId));
  if (!r) return null;
  let teams = [];
  try { teams = JSON.parse(r.teams || '[]'); } catch { teams = []; }
  if (!teams.length && r.team_id) teams = [{ id: r.team_id, name: r.team_name, tag: r.team_tag, modes: [] }];
  teams = teams.map((t) => ({ name: t.name, tag: t.tag, url: teamUrl(t.id), modes: t.modes || [] }));
  return {
    id: r.mkc_id, name: r.name, country: r.country, url: profileUrl(r.mkc_id),
    team: teams[0] || null, teams,
    avatar: r.avatar ? `https://mkcentral.com${r.avatar}` : null,
  };
}

// Discord accounts with a visible MKCentral profile (MKC role on the Discord server)
function holders() {
  return new Set(db.prepare('SELECT discord_id FROM mkc_profiles WHERE mkc_id IS NOT NULL').all().map((r) => r.discord_id));
}

let changed = () => {};
const onChange = (fn) => { changed = fn; };

// ---------- Requests to MKCentral: hourly budget + pause after errors ----------
const sent = [];         // times of the requests of the last hour
let pausedUntil = 0;
let pause = PAUSE_MIN;
const stats = { requests: 0, skipped: 0, errors: 0 };
const available = () => {
  while (sent.length && sent[0] < Date.now() - 3600000) sent.shift();
  return Date.now() >= pausedUntil && sent.length < MAX_PER_HOUR;
};

async function mkcFetch(url) {
  if (!available()) { stats.skipped += 1; throw Object.assign(new Error('skipped (budget or pause)'), { skipped: true }); }
  sent.push(Date.now());
  stats.requests += 1;
  let res = null; let netError = null;
  try {
    res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(8000) });
  } catch (e) {
    netError = e;
  }
  if (!res || res.status === 429 || res.status >= 500) {
    // MKCentral unreachable, overloaded or asking to slow down: stop asking for a while
    const retryAfter = res ? Number(res.headers.get('retry-after')) : 0;
    const wait = retryAfter > 0 ? Math.min(retryAfter * 1000, PAUSE_MAX) : pause;
    pausedUntil = Date.now() + wait;
    pause = Math.min(pause * 2, PAUSE_MAX);
    stats.errors += 1;
    const why = res ? `HTTP ${res.status}` : `unreachable (${netError.message})`;
    console.warn(`[mkc] MKCentral ${why}: no request for ${Math.round(wait / 60000)} min`);
    throw new Error(why);
  }
  pause = PAUSE_MIN;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const inFlight = new Map(); // one request at a time per Discord account
// Fetches the profile of a Discord account and stores it (also "no profile"). Errors keep the old data.
function refresh(discordId) {
  if (!ENABLED || !/^\d{5,25}$/.test(String(discordId || ''))) return Promise.resolve(null);
  const key = String(discordId);
  if (!inFlight.has(key)) inFlight.set(key, doRefresh(key).finally(() => inFlight.delete(key)));
  return inFlight.get(key);
}

let lastError = 0;
async function doRefresh(discordId) {
  try {
    const data = await mkcFetch(`${API}?discord_id=${discordId}`);
    const before = db.prepare('SELECT mkc_id FROM mkc_profiles WHERE discord_id = ?').get(String(discordId));
    let p = (data.player_list || []).find((x) => String(x.discord?.discord_id) === String(discordId));
    const visible = p && !p.is_hidden && !p.is_shadow && !p.is_banned;
    if (visible) {
      // the list has no teams: full profile of the player
      p = { ...p, ...(await mkcFetch(`${API}/${Number(p.id)}`)) };
    }
    // teams: the MK8DX rosters (150cc before 200cc), the same team only once, 2 at most
    const rosters = visible ? (p.rosters || []).filter((r) => r.game === 'mk8dx')
      .sort((a, b) => (a.mode === '150cc' ? 0 : 1) - (b.mode === '150cc' ? 0 : 1)) : [];
    const teams = [];
    for (const r of rosters) {
      const known = teams.find((t) => t.id === r.team_id);
      if (known) { if (r.mode && !known.modes.includes(r.mode)) known.modes.push(r.mode); continue; }
      if (teams.length < 2) {
        teams.push({ id: r.team_id, name: String(r.team_name).trim().slice(0, 64), tag: String(r.team_tag || '').trim().slice(0, 16),
          modes: r.mode ? [r.mode] : [] });
      }
    }
    const roster = rosters[0] || null;
    const avatar = visible && MKC_AVATAR.test(p.user_settings?.avatar || '') ? p.user_settings.avatar : null;
    db.prepare(`INSERT INTO mkc_profiles (discord_id, mkc_id, name, country, team_id, team_name, team_tag, teams, avatar, fetched_at)
      VALUES (@discord_id, @mkc_id, @name, @country, @team_id, @team_name, @team_tag, @teams, @avatar, @fetched_at)
      ON CONFLICT(discord_id) DO UPDATE SET mkc_id = excluded.mkc_id, name = excluded.name, country = excluded.country,
        team_id = excluded.team_id, team_name = excluded.team_name, team_tag = excluded.team_tag, teams = excluded.teams,
        avatar = excluded.avatar, fetched_at = excluded.fetched_at`).run({
      avatar, teams: teams.length ? JSON.stringify(teams) : null,
      discord_id: String(discordId),
      mkc_id: visible ? p.id : null,
      name: visible ? String(p.name).trim().slice(0, 64) : null,
      country: visible && /^[A-Z]{2}$/.test(p.country_code || '') ? p.country_code : null,
      team_id: roster ? roster.team_id : null,
      team_name: roster ? String(roster.team_name).trim().slice(0, 64) : null,
      team_tag: roster ? String(roster.team_tag || '').trim().slice(0, 16) : null,
      fetched_at: Date.now(),
    });
    if (Boolean(before?.mkc_id) !== Boolean(visible)) changed(String(discordId));
    // profile picture = MKCentral one: follows it (or goes when the profile is hidden)
    await require('./avatars').refreshMkc(String(discordId)).catch(() => {});
    return get(discordId);
  } catch (e) {
    if (!e.skipped && Date.now() - lastError > 60 * 60 * 1000) console.warn(`[mkc] MKCentral lookup failed: ${e.message}`);
    if (!e.skipped) lastError = Date.now();
    return null;
  }
}

// Refreshes the profile if it was never fetched or is older than 7 days, waiting at most `waitMs`
async function ensure(discordId, waitMs = 3000) {
  if (!ENABLED || !discordId || !available()) return get(discordId);
  const r = db.prepare('SELECT fetched_at FROM mkc_profiles WHERE discord_id = ?').get(String(discordId));
  if (r && Date.now() - r.fetched_at < MAX_AGE) return get(discordId);
  await Promise.race([refresh(discordId), new Promise((ok) => { setTimeout(ok, waitMs).unref(); })]);
  return get(discordId);
}

// Players linked to a Discord account (login or /verif) whose profile is missing or old
async function sweep() {
  const rows = db.prepare(`SELECT p.discord_id FROM players p LEFT JOIN mkc_profiles m ON m.discord_id = p.discord_id
    WHERE p.discord_id IS NOT NULL AND (m.fetched_at IS NULL OR m.fetched_at < ?)
    ORDER BY m.fetched_at IS NOT NULL, m.fetched_at LIMIT ?`).all(Date.now() - MAX_AGE, SWEEP_SIZE);
  for (const r of rows) {
    if (!available()) break; // budget used or MKCentral paused: next sweep
    await refresh(r.discord_id);
    await new Promise((ok) => { setTimeout(ok, 2000).unref(); });
  }
}

// ---------- World record holders imported from mkwrs.com ----------
// mkwrs.com gives a name and a country, never an account: such a name normally needs a moderator (/link).
// It is claimed without /link when MKCentral proves it: exactly one MKCentral profile has this exact name
// (hidden ones included, so a homonym blocks it), it is visible, linked to this same Discord account
// (MKCentral checks it), has the same country as on mkwrs.com and is at least MIN_PROFILE_DAYS old.
// Anything else (no profile, several, MKCentral unreachable...) keeps /link.
const MIN_PROFILE_DAYS = Number(process.env.MKCENTRAL_CLAIM_MIN_DAYS || 30);
const MAX_PAGES = 4; // 50 names per page: a name found more than 200 times is too common to be proof
const sameName = (a, b) => String(a || '').normalize('NFKC').trim().toLowerCase() === String(b || '').normalize('NFKC').trim().toLowerCase();

// { mkcId, url } if MKCentral proves this Discord account is the imported player `playerName`, else null
async function provesImported(playerName, discordId) {
  if (!ENABLED || !/^\d{5,25}$/.test(String(discordId || ''))) return null;
  const { isImported } = require('../db/submissions');
  const player = db.prepare('SELECT id, name, country, discord_id FROM players WHERE name = ?').get(String(playerName || '').trim());
  if (!player || player.discord_id || !isImported(player.id)) return null;
  if (db.prepare('SELECT 1 FROM players WHERE discord_id = ?').get(String(discordId))) return null;
  try {
    const found = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const data = await mkcFetch(`${API}?name=${encodeURIComponent(player.name)}&page=${page}`);
      found.push(...(data.player_list || []).filter((p) => sameName(p.name, player.name)));
      if (page === 1 && Number(data.page_count) > MAX_PAGES) return null;
      if (page >= Number(data.page_count || 1)) break;
    }
    if (found.length !== 1) return null;
    const p = found[0];
    if (p.is_hidden || p.is_shadow || p.is_banned) return null;
    if (String(p.discord?.discord_id) !== String(discordId)) return null;
    if (!player.country || player.country !== p.country_code) return null;
    if (!(p.join_date > 0) || Date.now() / 1000 - p.join_date < MIN_PROFILE_DAYS * 86400) return null;
    return { mkcId: p.id, url: profileUrl(p.id) };
  } catch {
    return null; // MKCentral unreachable or paused: /link as before
  }
}

// Account deleted: its MKCentral data goes too
function forget(discordId) {
  db.prepare('DELETE FROM mkc_profiles WHERE discord_id = ?').run(String(discordId));
}

function start() {
  if (!ENABLED) { console.log('[mkc] MKCentral badges: disabled (MKCENTRAL=off)'); return; }
  setTimeout(() => sweep().catch(() => {}), 30 * 1000).unref();
  setInterval(() => sweep().catch(() => {}), SWEEP_EVERY).unref();
}

// For the admin page: cache size and requests of the last hour
function status() {
  available();
  const c = db.prepare(`SELECT COUNT(*) AS cached, SUM(mkc_id IS NOT NULL) AS found,
    SUM(fetched_at < ?) AS stale FROM mkc_profiles`).get(Date.now() - MAX_AGE);
  const waiting = db.prepare(`SELECT COUNT(*) AS n FROM players p LEFT JOIN mkc_profiles m ON m.discord_id = p.discord_id
    WHERE p.discord_id IS NOT NULL AND m.discord_id IS NULL`).get().n;
  return {
    enabled: ENABLED, cached: c.cached, found: c.found || 0, stale: c.stale || 0, waiting,
    lastHour: sent.length, maxPerHour: MAX_PER_HOUR, pausedUntil: pausedUntil > Date.now() ? new Date(pausedUntil).toISOString() : null, ...stats,
  };
}

module.exports = { get, refresh, ensure, forget, start, holders, onChange, status, provesImported, ENABLED };
