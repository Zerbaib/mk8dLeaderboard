// Leaderboards, players, records and stats (best approved time per player, track and engine class)
const { TRACKS } = require('../game/tracks');
const { db } = require('./connection');

// Best approved time per player, track and engine class
const BEST_CTE = `
  WITH best AS (
    SELECT s.*, ROW_NUMBER() OVER (PARTITION BY s.player_id, s.track_id, s.cc ORDER BY s.time_ms, s.reviewed_at) AS rn
    FROM submissions s WHERE s.status = 'approved'
  ),
  pb AS (
    SELECT b.id, b.player_id, b.track_id, b.cc, b.time_ms, b.proof_url, b.proof_file, b.reviewed_at, b.character, b.body, b.tires, b.glider,
           p.name, p.country, COALESCE(cr.region, 'other') AS region
    FROM best b JOIN players p ON p.id = b.player_id
    LEFT JOIN country_regions cr ON cr.code = p.country
    WHERE b.rn = 1
  ),
  scored AS (
    SELECT pb.*,
      RANK() OVER (PARTITION BY track_id, cc ORDER BY time_ms) AS world_rank,
      MIN(time_ms) OVER (PARTITION BY track_id, cc) AS wr_ms
    FROM pb
  )
`;

// Points: 1000 for the record, otherwise proportional to the record time
const POINTS_EXPR = 'CAST(ROUND(1000.0 * wr_ms / time_ms) AS INTEGER)';

function filters({ country, region }, params, alias = '') {
  const clauses = [];
  if (country) { clauses.push(`${alias}country = @country`); params.country = country; }
  if (region) { clauses.push(`${alias}region = @region`); params.region = region; }
  return clauses;
}

function trackLeaderboard({ trackId, cc, country, region, limit = 200 }) {
  const params = { trackId, cc, limit };
  const where = ['track_id = @trackId', 'cc = @cc', ...filters({ country, region }, params)];
  return db.prepare(`${BEST_CTE}
    SELECT id, player_id, name, country, region, time_ms, proof_url, proof_file, reviewed_at, world_rank, wr_ms,
           character, body, tires, glider, ${POINTS_EXPR} AS points
    FROM scored WHERE ${where.join(' AND ')}
    ORDER BY time_ms, reviewed_at LIMIT @limit`).all(params);
}

function playerRanking({ cc, country, region, limit = 500 }) {
  const params = { cc, limit };
  const where = ['cc = @cc', ...filters({ country, region }, params)];
  return db.prepare(`${BEST_CTE}
    SELECT player_id, name, country, region,
           SUM(${POINTS_EXPR}) AS points,
           COUNT(*) AS tracks,
           SUM(CASE WHEN world_rank = 1 THEN 1 ELSE 0 END) AS records
    FROM scored WHERE ${where.join(' AND ')}
    GROUP BY player_id ORDER BY points DESC, records DESC, name LIMIT @limit`).all(params);
}

function countryRanking({ cc }) {
  return db.prepare(`${BEST_CTE},
    per_player AS (
      SELECT player_id, name, country, SUM(${POINTS_EXPR}) AS points,
             SUM(CASE WHEN world_rank = 1 THEN 1 ELSE 0 END) AS records
      FROM scored WHERE cc = @cc GROUP BY player_id
    )
    SELECT country, COUNT(*) AS players, SUM(points) AS points, SUM(records) AS records,
           (SELECT name FROM per_player p2 WHERE p2.country = pp.country ORDER BY points DESC LIMIT 1) AS top_player
    FROM per_player pp GROUP BY country ORDER BY points DESC`).all({ cc });
}

function regionRanking({ cc }) {
  return db.prepare(`${BEST_CTE},
    per_player AS (
      SELECT player_id, name, country, region, SUM(${POINTS_EXPR}) AS points,
             SUM(CASE WHEN world_rank = 1 THEN 1 ELSE 0 END) AS records
      FROM scored WHERE cc = @cc GROUP BY player_id
    )
    SELECT region, COUNT(*) AS players, COUNT(DISTINCT country) AS countries, SUM(points) AS points, SUM(records) AS records,
           (SELECT name FROM per_player p2 WHERE p2.region = pp.region ORDER BY points DESC LIMIT 1) AS top_player,
           (SELECT country FROM per_player p2 WHERE p2.region = pp.region ORDER BY points DESC LIMIT 1) AS top_country
    FROM per_player pp GROUP BY region ORDER BY points DESC`).all({ cc });
}

// Record history of a track: every approved time that beat the record of its time (ties are not new records)
function recordHistory(trackId, cc) {
  const rows = db.prepare(`SELECT s.time_ms, s.created_at AS date, p.id AS player_id, p.name, p.country
    FROM submissions s JOIN players p ON p.id = s.player_id
    WHERE s.track_id = ? AND s.cc = ? AND s.status = 'approved' ORDER BY s.created_at, s.id`).all(trackId, cc);
  const out = [];
  for (const r of rows) {
    const prev = out[out.length - 1];
    if (!prev || r.time_ms < prev.time_ms) out.push({ ...r, improvement: prev ? prev.time_ms - r.time_ms : null });
  }
  return out;
}

function worldRecords({ cc }) {
  return db.prepare(`${BEST_CTE}
    SELECT track_id, name, country, player_id, time_ms FROM scored
    WHERE cc = @cc AND world_rank = 1 GROUP BY track_id`).all({ cc });
}

function playerProfile(playerId) {
  const player = db.prepare(`SELECT p.id, p.name, p.country, p.created_at, p.avatar, COALESCE(cr.region, 'other') AS region
    FROM players p LEFT JOIN country_regions cr ON cr.code = p.country WHERE p.id = ?`).get(playerId);
  if (!player) return null;
  // Rank in the world, the player's country and region (national / regional records: badges)
  const records = db.prepare(`${BEST_CTE},
    ranked AS (
      SELECT scored.*,
        RANK() OVER (PARTITION BY track_id, cc, country ORDER BY time_ms) AS country_rank,
        RANK() OVER (PARTITION BY track_id, cc, region ORDER BY time_ms) AS region_rank
      FROM scored
    )
    SELECT id, track_id, cc, time_ms, proof_url, proof_file, reviewed_at, world_rank, country_rank, region_rank, wr_ms,
           character, body, tires, glider, ${POINTS_EXPR} AS points,
           (SELECT COUNT(*) FROM scored s2 WHERE s2.track_id = ranked.track_id AND s2.cc = ranked.cc) AS total
    FROM ranked WHERE player_id = ?`).all(playerId);
  const order = Object.fromEntries(TRACKS.map((t, i) => [t.id, i]));
  records.sort((a, b) => (order[a.track_id] - order[b.track_id]) || a.cc - b.cc);
  // Every approved time, oldest first: personal progression on each track
  const history = db.prepare(`SELECT track_id, cc, time_ms, created_at AS date FROM submissions
    WHERE player_id = ? AND status = 'approved' ORDER BY created_at, id`).all(playerId);
  // MKCentral profile of the linked Discord account (badge), see src/modules/mkc.js
  const { discord_id: discordId } = db.prepare('SELECT discord_id FROM players WHERE id = ?').get(playerId);
  const mkc = discordId ? require('../modules/mkc').get(discordId) : null;
  // Tracks where one of the player's times was the world record when it was approved (record history)
  const heldWrs = db.prepare(`SELECT s.track_id, s.cc, MIN(s.created_at) AS at FROM submissions s
    WHERE s.player_id = ? AND s.status = 'approved' AND NOT EXISTS (
      SELECT 1 FROM submissions o WHERE o.track_id = s.track_id AND o.cc = s.cc AND o.status = 'approved'
        AND o.time_ms <= s.time_ms AND (o.created_at < s.created_at OR (o.created_at = s.created_at AND o.id < s.id)))
    GROUP BY s.track_id, s.cc`).all(playerId);
  // Contest badges won (table of src/modules/events.js)
  let awards = {};
  try { awards = require('../modules/events').badgeAwards(playerId); } catch { awards = {}; }
  // Discord server booster / supporter (table read from the server by src/discord/perks.js)
  const perks = discordId ? require('./roles').perksOf(discordId) : {};
  // Badges under the name (MKCentral, records, contests, Discord), see src/modules/badges.js
  // Roles given by hand (/manual-role): their badge shows too
  const manualRoles = discordId ? db.prepare('SELECT role_key FROM manual_roles WHERE discord_id = ?').all(discordId).map((r) => r.role_key) : [];
  const badges = require('../modules/badges').forPlayer({ player, records, mkc, heldWrs, awards, perks, manualRoles });
  // Profile picture (src/modules/avatars.js): its URL, or null for the initial
  player.avatar = player.avatar ? `/uploads/avatars/${player.id}.webp?v=${player.avatar}` : null;
  return { player, records, history, mkc, badges };
}

// A single approved time, for its share image: rank of this time among the players' best times on the track
function shareInfo(id) {
  const s = db.prepare(`SELECT s.id, s.track_id, s.cc, s.time_ms, s.created_at, s.character, s.body, s.tires, s.glider,
      p.id AS player_id, p.name, p.country
    FROM submissions s JOIN players p ON p.id = s.player_id WHERE s.id = ? AND s.status = 'approved'`).get(id);
  if (!s) return null;
  const others = db.prepare(`SELECT player_id, MIN(time_ms) AS best FROM submissions
    WHERE status = 'approved' AND track_id = ? AND cc = ? AND player_id != ? GROUP BY player_id`).all(s.track_id, s.cc, s.player_id);
  const rank = 1 + others.filter((o) => o.best < s.time_ms).length;
  const wr = Math.min(s.time_ms, ...others.map((o) => o.best));
  return { ...s, rank, total: others.length + 1, wr_ms: wr, tied: others.some((o) => o.best === s.time_ms) };
}

function searchPlayers(q) {
  return db.prepare('SELECT id, name, country FROM players WHERE name LIKE ? ORDER BY name LIMIT 20')
    .all(`%${q}%`);
}

function stats() {
  return db.prepare(`SELECT
      (SELECT COUNT(DISTINCT player_id) FROM submissions WHERE status = 'approved') AS players,
      (SELECT COUNT(*) FROM submissions WHERE status = 'approved') AS approved,
      (SELECT COUNT(*) FROM submissions WHERE status = 'pending' AND verified_at IS NOT NULL) AS pending,
      (SELECT COUNT(DISTINCT p.country) FROM players p
        WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.player_id = p.id AND s.status = 'approved')) AS countries`).get();
}

function recentRecords(limit = 10) {
  return db.prepare(`SELECT s.id, s.track_id, s.cc, s.time_ms, s.reviewed_at, p.name, p.country, p.id AS player_id
    FROM submissions s JOIN players p ON p.id = s.player_id
    WHERE s.status = 'approved' ORDER BY s.reviewed_at DESC, s.id DESC LIMIT ?`).all(limit);
}

module.exports = { BEST_CTE, trackLeaderboard, playerRanking, countryRanking, regionRanking, recordHistory, worldRecords, playerProfile, shareInfo, searchPlayers, stats, recentRecords };
