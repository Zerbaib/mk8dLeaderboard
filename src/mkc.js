// MKCentral (mkcentral.com) profiles of the players, found from their Discord account.
// MKCentral checks the Discord account of its players itself, so a match on the Discord ID is reliable.
// Used for the MKC badge on the player pages and to pre-fill the name and country of a new account.
// Public registry API, not documented: every error is ignored and the site works without it. MKCENTRAL=off disables it.
const store = require('./db');

const { db } = store;
const API = 'https://mkcentral.com/api/registry/players';
const ENABLED = String(process.env.MKCENTRAL || 'on').toLowerCase() !== 'off';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // a profile is fetched again after 7 days
const SWEEP_EVERY = 10 * 60 * 1000;      // background refresh of the linked players
const SWEEP_SIZE = 10;                   // profiles per sweep (1.5 s apart)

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

const HEADERS = { 'User-Agent': 'mk8dx-leaderboard (MKC badge, non-commercial fan site)', Accept: 'application/json' };
const profileUrl = (id) => `https://mkcentral.com/en-us/registry/players/profile?id=${id}`;
const teamUrl = (id) => `https://mkcentral.com/en-us/registry/teams/profile?id=${id}`;

// { id, name, country, team, url } or null
function get(discordId) {
  if (!discordId) return null;
  const r = db.prepare('SELECT * FROM mkc_profiles WHERE discord_id = ? AND mkc_id IS NOT NULL').get(String(discordId));
  if (!r) return null;
  return {
    id: r.mkc_id, name: r.name, country: r.country, url: profileUrl(r.mkc_id),
    team: r.team_id ? { name: r.team_name, tag: r.team_tag, url: teamUrl(r.team_id) } : null,
  };
}

// Discord accounts with a visible MKCentral profile (MKC role on the Discord server)
function holders() {
  return new Set(db.prepare('SELECT discord_id FROM mkc_profiles WHERE mkc_id IS NOT NULL').all().map((r) => r.discord_id));
}

let changed = () => {};
const onChange = (fn) => { changed = fn; };

let lastError = 0;
// Fetches the profile of a Discord account and stores it (also "no profile"). Network errors keep the old data.
async function refresh(discordId) {
  if (!ENABLED || !/^\d{5,25}$/.test(String(discordId || ''))) return null;
  try {
    const res = await fetch(`${API}?discord_id=${discordId}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const before = db.prepare('SELECT mkc_id FROM mkc_profiles WHERE discord_id = ?').get(String(discordId));
    let p = (data.player_list || []).find((x) => String(x.discord?.discord_id) === String(discordId));
    const visible = p && !p.is_hidden && !p.is_shadow && !p.is_banned;
    if (visible) {
      // the list has no teams: full profile of the player
      const full = await fetch(`${API}/${Number(p.id)}`, { headers: HEADERS, signal: AbortSignal.timeout(8000) });
      if (full.ok) p = { ...p, ...(await full.json()) };
    }
    // team: the MK8DX roster first (150cc before 200cc), else none
    const rosters = visible ? (p.rosters || []).filter((r) => r.game === 'mk8dx') : [];
    const roster = rosters.find((r) => r.mode === '150cc') || rosters[0] || null;
    db.prepare(`INSERT INTO mkc_profiles (discord_id, mkc_id, name, country, team_id, team_name, team_tag, fetched_at)
      VALUES (@discord_id, @mkc_id, @name, @country, @team_id, @team_name, @team_tag, @fetched_at)
      ON CONFLICT(discord_id) DO UPDATE SET mkc_id = excluded.mkc_id, name = excluded.name, country = excluded.country,
        team_id = excluded.team_id, team_name = excluded.team_name, team_tag = excluded.team_tag, fetched_at = excluded.fetched_at`).run({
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
    return get(discordId);
  } catch (e) {
    if (Date.now() - lastError > 60 * 60 * 1000) console.warn(`[mkc] MKCentral lookup failed: ${e.message}`);
    lastError = Date.now();
    return null;
  }
}

// Refreshes the profile if it was never fetched or is older than 7 days, waiting at most `waitMs`
async function ensure(discordId, waitMs = 3000) {
  if (!ENABLED || !discordId) return get(discordId);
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
    await refresh(r.discord_id);
    await new Promise((ok) => { setTimeout(ok, 1500).unref(); });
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

module.exports = { get, refresh, ensure, forget, start, holders, onChange, ENABLED };
