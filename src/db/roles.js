// Discord roles: who should have which role, roles given by hand, private messages turned on, small key/value store
const { db } = require('./connection');
const { TOP } = require('./submissions');
const { BEST_CTE } = require('./leaderboards');

const kvGet = (key) => db.prepare('SELECT value FROM kv WHERE key = ?').get(key)?.value ?? null;
const kvSet = (key, value) => db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));

// Discord accounts that should have each role, computed from the approved times
function roleHolders() {
  const ids = (sql) => new Set(db.prepare(sql).all().map((r) => r.discord_id));
  // Verified: a player linked to Discord, or someone who proved their Discord with /verif on a time not rejected
  // (a first time is still pending: the player is only created when it is approved)
  const verified = ids(`SELECT discord_id FROM players WHERE discord_id IS NOT NULL
    UNION SELECT discord_id FROM submissions WHERE discord_id IS NOT NULL AND verified_at IS NOT NULL AND status != 'rejected'`);
  // Current record (rank 1, ties included) / top 10 on at least one track and class
  const wr = ids(`${BEST_CTE} SELECT DISTINCT p.discord_id FROM scored JOIN players p ON p.id = scored.player_id
    WHERE world_rank = 1 AND p.discord_id IS NOT NULL`);
  const top10 = ids(`${BEST_CTE} SELECT DISTINCT p.discord_id FROM scored JOIN players p ON p.id = scored.player_id
    WHERE world_rank <= ${TOP} AND p.discord_id IS NOT NULL`);
  // Held a record at some point. An imported world record (mkwrs.com) always counts; a time submitted on the site
  // only counts if another player had a time on the track meanwhile (being alone on a track is not a record).
  const everWr = new Set();
  const rows = db.prepare(`SELECT s.track_id, s.cc, s.player_id, s.time_ms, p.discord_id,
      s.reviewed_by = 'mkwrs.com import' AS imported FROM submissions s
    JOIN players p ON p.id = s.player_id WHERE s.status = 'approved' ORDER BY s.track_id, s.cc, s.reviewed_at, s.id`).all();
  let key = null; let best = Infinity; let holders = new Map(); let players = new Set();
  // holders: playerId -> { discordId, imported }
  const closeReign = () => holders.forEach((h, playerId) => {
    if (h.discordId && (h.imported || [...players].some((p) => p !== playerId))) everWr.add(h.discordId);
  });
  for (const r of rows) {
    const k = `${r.track_id}:${r.cc}`;
    if (k !== key) { closeReign(); key = k; best = Infinity; holders = new Map(); players = new Set(); }
    if (r.time_ms < best) {
      closeReign(); // the time that ends the reign is not counted as competition for it
      best = r.time_ms; holders = new Map([[r.player_id, { discordId: r.discord_id, imported: Boolean(r.imported) }]]);
    } else if (r.time_ms === best) {
      holders.set(r.player_id, { discordId: r.discord_id, imported: Boolean(r.imported) || holders.get(r.player_id)?.imported });
    }
    players.add(r.player_id);
  }
  closeReign();
  const formerWr = new Set([...everWr].filter((id) => !wr.has(id)));
  // Regional / national record (rank 1 among the players of the region / country), like the RR / NR badges
  const localRecord = (by, extra = '') => ids(`${BEST_CTE}, local AS (
      SELECT scored.*, RANK() OVER (PARTITION BY track_id, cc, ${by} ORDER BY time_ms) AS local_rank FROM scored)
    SELECT DISTINCT p.discord_id FROM local JOIN players p ON p.id = local.player_id
    WHERE local_rank = 1 AND p.discord_id IS NOT NULL ${extra}`);
  const rr = localRecord('region', "AND local.region != 'other'");
  const nr = localRecord('country');
  // Contest badges (kept for good): the players who have the badge, and the Discord accounts drawn as winners
  const contest = (badge, type) => {
    try {
      require('../modules/events'); // creates the contest tables and gives the badges of the old contests
      return ids(`SELECT p.discord_id FROM player_badges pb JOIN players p ON p.id = pb.player_id
          WHERE pb.badge = '${badge}' AND p.discord_id IS NOT NULL
        UNION SELECT w.discord_id FROM event_winners w JOIN events e ON e.id = w.event_id
          WHERE e.type = '${type}' AND e.status = 'ended' AND w.discord_id IS NOT NULL`);
    } catch { return new Set(); } // contest tables not created yet
  };
  const result = { verified, wr, formerWr, top10, rr, nr,
    totw: contest('totw', 'track'), progress: contest('progress', 'progress'), boc: contest('boc', 'countries') };
  // Roles added by hand are always kept
  db.prepare('SELECT discord_id, role_key FROM manual_roles').all()
    .forEach((m) => result[m.role_key]?.add(m.discord_id));
  return result;
}

// Every leaderboard role but MKC (read from MKCentral) can be given by hand (/manual-role, admin page)
const MANUAL_ROLE_KEYS = ['verified', 'wr', 'formerWr', 'top10', 'rr', 'nr', 'totw', 'progress', 'boc'];
function addManualRole(discordId, roleKey, addedBy) {
  if (!MANUAL_ROLE_KEYS.includes(roleKey)) throw new Error('Unknown role');
  return db.prepare(`INSERT INTO manual_roles (discord_id, role_key, added_by) VALUES (?, ?, ?)
    ON CONFLICT(discord_id, role_key) DO NOTHING`).run(discordId, roleKey, addedBy).changes > 0;
}
function removeManualRole(discordId, roleKey) {
  return db.prepare('DELETE FROM manual_roles WHERE discord_id = ? AND role_key = ?').run(discordId, roleKey).changes > 0;
}
function listManualRoles() {
  return db.prepare('SELECT discord_id, role_key, added_by, added_at FROM manual_roles ORDER BY role_key, added_at').all();
}

// ---------- Discord perks (booster, supporter) ----------
// { booster: since, supporter: since } of a Discord account (missing = doesn't have it)
function perksOf(discordId) {
  return Object.fromEntries(db.prepare('SELECT perk, since FROM discord_perks WHERE discord_id = ?').all(discordId)
    .map((r) => [r.perk, r.since]));
}
// One member: has the perk (since a date) or not
function setPerk(discordId, perk, since) {
  if (since) {
    db.prepare(`INSERT INTO discord_perks (discord_id, perk, since) VALUES (?, ?, ?)
      ON CONFLICT(discord_id, perk) DO UPDATE SET since = excluded.since`).run(discordId, perk, since);
  } else {
    db.prepare('DELETE FROM discord_perks WHERE discord_id = ? AND perk = ?').run(discordId, perk);
  }
}
// Whole server: exactly these members have the perk (Map discordId -> since, or null to keep the known date)
const setPerkHolders = db.transaction((perk, holders) => {
  const known = new Map(db.prepare('SELECT discord_id, since FROM discord_perks WHERE perk = ?').all(perk).map((r) => [r.discord_id, r.since]));
  db.prepare('DELETE FROM discord_perks WHERE perk = ?').run(perk);
  const ins = db.prepare('INSERT INTO discord_perks (discord_id, perk, since) VALUES (?, ?, ?)');
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  for (const [id, since] of holders) ins.run(id, perk, since || known.get(id) || now);
});

// ---------- Private messages of the bot (/dm) ----------
// Off by default: only the accounts in dm_optin get the optional ones (see src/discord/review.js)
const wantsDm = (discordId) => Boolean(discordId && db.prepare('SELECT 1 FROM dm_optin WHERE discord_id = ?').get(discordId));
function setDm(discordId, on) {
  if (on) db.prepare('INSERT INTO dm_optin (discord_id) VALUES (?) ON CONFLICT(discord_id) DO NOTHING').run(discordId);
  else db.prepare('DELETE FROM dm_optin WHERE discord_id = ?').run(discordId);
}

module.exports = { wantsDm, setDm, kvGet, kvSet, roleHolders, addManualRole, removeManualRole, listManualRoles, perksOf, setPerk, setPerkHolders };
