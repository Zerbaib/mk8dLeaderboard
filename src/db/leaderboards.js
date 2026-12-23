// Leaderboards, players, records and stats (best approved time per player, track and engine class)
const { ALL_TRACKS } = require('../game/tracks');
const { DEFAULT_GAME } = require('../game/games');
const { db } = require('./connection');
const { readSplits } = require('./time');

// The times of one game: condition on a track id (a game never sees the times of another one)
const inGame = (column, param = '@game') => `${column} IN (SELECT track_id FROM track_games WHERE game = ${param})`;

// Best approved time per player, track and engine class (every game: the queries over several tracks filter on "game")
const BEST_CTE = `
  WITH best AS (
    SELECT s.*, ROW_NUMBER() OVER (PARTITION BY s.player_id, s.track_id, s.cc ORDER BY s.time_ms, s.reviewed_at) AS rn
    FROM submissions s WHERE s.status = 'approved'
  ),
  pb AS (
    SELECT b.id, b.player_id, b.track_id, b.cc, b.time_ms, b.proof_url, b.proof_file, b.reviewed_at, b.created_at, b.character, b.body, b.tires, b.glider, b.splits,
           p.name, p.country, COALESCE(cr.region, 'other') AS region,
           COALESCE(tg.game, '${DEFAULT_GAME}') AS game
    FROM best b JOIN players p ON p.id = b.player_id
    LEFT JOIN country_regions cr ON cr.code = p.country
    LEFT JOIN track_games tg ON tg.track_id = b.track_id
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
    SELECT id, player_id, name, country, region, time_ms, proof_url, proof_file, reviewed_at, created_at, world_rank, wr_ms,
           character, body, tires, glider, splits, ${POINTS_EXPR} AS points
    FROM scored WHERE ${where.join(' AND ')}
    ORDER BY time_ms, reviewed_at LIMIT @limit`).all(params);
}

function playerRanking({ cc, game = DEFAULT_GAME, country, region, limit = 500 }) {
  const params = { cc, game, limit };
  const where = ['cc = @cc', 'game = @game', ...filters({ country, region }, params)];
  return db.prepare(`${BEST_CTE}
    SELECT player_id, name, country, region,
           SUM(${POINTS_EXPR}) AS points,
           COUNT(*) AS tracks,
           SUM(CASE WHEN world_rank = 1 THEN 1 ELSE 0 END) AS records,
           MAX(created_at) AS last_at
    FROM scored WHERE ${where.join(' AND ')}
    GROUP BY player_id ORDER BY points DESC, records DESC, name LIMIT @limit`).all(params);
}

function countryRanking({ cc, game = DEFAULT_GAME }) {
  return db.prepare(`${BEST_CTE},
    per_player AS (
      SELECT player_id, name, country, SUM(${POINTS_EXPR}) AS points,
             SUM(CASE WHEN world_rank = 1 THEN 1 ELSE 0 END) AS records
      FROM scored WHERE cc = @cc AND game = @game GROUP BY player_id
    )
    SELECT country, COUNT(*) AS players, SUM(points) AS points, SUM(records) AS records,
           (SELECT name FROM per_player p2 WHERE p2.country = pp.country ORDER BY points DESC LIMIT 1) AS top_player
    FROM per_player pp GROUP BY country ORDER BY points DESC`).all({ cc, game });
}

function regionRanking({ cc, game = DEFAULT_GAME }) {
  return db.prepare(`${BEST_CTE},
    per_player AS (
      SELECT player_id, name, country, region, SUM(${POINTS_EXPR}) AS points,
             SUM(CASE WHEN world_rank = 1 THEN 1 ELSE 0 END) AS records
      FROM scored WHERE cc = @cc AND game = @game GROUP BY player_id
    )
    SELECT region, COUNT(*) AS players, COUNT(DISTINCT country) AS countries, SUM(points) AS points, SUM(records) AS records,
           (SELECT name FROM per_player p2 WHERE p2.region = pp.region ORDER BY points DESC LIMIT 1) AS top_player,
           (SELECT country FROM per_player p2 WHERE p2.region = pp.region ORDER BY points DESC LIMIT 1) AS top_country
    FROM per_player pp GROUP BY region ORDER BY points DESC`).all({ cc, game });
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

function worldRecords({ cc, game = DEFAULT_GAME }) {
  return db.prepare(`${BEST_CTE}
    SELECT track_id, name, country, player_id, time_ms, created_at FROM scored
    WHERE cc = @cc AND game = @game AND world_rank = 1 GROUP BY track_id`).all({ cc, game });
}

// The times and records of a player in one game. The profile itself (name, country, picture) and the badges are the
// same in every game: the badges count the records and contests of all of them.
function playerProfile(playerId, game = DEFAULT_GAME) {
  const player = db.prepare(`SELECT p.id, p.name, p.country, p.created_at, p.avatar, COALESCE(cr.region, 'other') AS region
    FROM players p LEFT JOIN country_regions cr ON cr.code = p.country WHERE p.id = ?`).get(playerId);
  if (!player) return null;
  // Rank in the world, the player's country and region (national / regional records: badges)
  const everyRecord = db.prepare(`${BEST_CTE},
    ranked AS (
      SELECT scored.*,
        RANK() OVER (PARTITION BY track_id, cc, country ORDER BY time_ms) AS country_rank,
        RANK() OVER (PARTITION BY track_id, cc, region ORDER BY time_ms) AS region_rank
      FROM scored
    )
    SELECT id, track_id, game, cc, time_ms, proof_url, proof_file, reviewed_at, world_rank, country_rank, region_rank, wr_ms,
           character, body, tires, glider, splits, ${POINTS_EXPR} AS points,
           (SELECT COUNT(*) FROM scored s2 WHERE s2.track_id = ranked.track_id AND s2.cc = ranked.cc) AS total
    FROM ranked WHERE player_id = ?`).all(playerId);
  const order = Object.fromEntries(ALL_TRACKS.map((t, i) => [t.id, i]));
  everyRecord.sort((a, b) => (order[a.track_id] - order[b.track_id]) || a.cc - b.cc);
  const records = everyRecord.filter((r) => r.game === game);
  // Number of times in each game (game choice of the player page)
  const gameTimes = {};
  everyRecord.forEach((r) => { gameTimes[r.game] = (gameTimes[r.game] || 0) + 1; });
  // Every approved time, oldest first: personal progression on each track
  const history = db.prepare(`SELECT track_id, cc, time_ms, created_at AS date FROM submissions
    WHERE player_id = ? AND status = 'approved' AND ${inGame('track_id', '?')} ORDER BY created_at, id`).all(playerId, game);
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
  const badges = require('../modules/badges').forPlayer({ player, records: everyRecord, mkc, heldWrs, awards, perks, manualRoles });
  // Profile picture (src/modules/avatars.js): its URL, or null for the initial
  player.avatar = player.avatar ? `/uploads/avatars/${player.id}.webp?v=${player.avatar}` : null;
  return { player, records, history, mkc, badges, gameTimes };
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

// Details of an approved time for the time window (embedded proof, lap splits, combo, rank).
// best_laps: fastest time of each lap among the leaderboard times (best time of each player) with splits, as on the track page.
function timeInfo(id) {
  const s = shareInfo(id);
  if (!s) return null;
  const extra = db.prepare('SELECT proof_url, proof_file, splits, reviewed_at FROM submissions WHERE id = ?').get(id);
  const laps = db.prepare(`${BEST_CTE} SELECT b.splits FROM pb JOIN submissions b ON b.id = pb.id
    WHERE pb.track_id = @track AND pb.cc = @cc AND b.splits IS NOT NULL`)
    .all({ track: s.track_id, cc: s.cc }).map((r) => readSplits(r.splits)).filter(Boolean);
  const n = Math.max(0, ...laps.map((l) => l.length));
  const bestLaps = Array.from({ length: n }, (_, i) => Math.min(...laps.map((l) => l[i] ?? Infinity)));
  return { ...s, ...extra, splits: readSplits(extra.splits), best_laps: bestLaps };
}

// Combos used site-wide: the best time of each player on each track (with a combo), all of them, the top 10 of
// each track or the records only. Parts and full combos by number of times, with their records and average points.
const COMBO_KINDS = ['character', 'body', 'tires', 'glider'];
function comboStats({ cc, game = DEFAULT_GAME, scope = 'all' }) {
  const where = ['cc = @cc', 'game = @game', 'character IS NOT NULL'];
  if (scope === 'top10') where.push('world_rank <= 10');
  if (scope === 'wr') where.push('world_rank = 1');
  const rows = db.prepare(`${BEST_CTE}
    SELECT player_id, track_id, world_rank, character, body, tires, glider, ${POINTS_EXPR} AS points
    FROM scored WHERE ${where.join(' AND ')}`).all({ cc, game });
  const total = db.prepare(`${BEST_CTE} SELECT COUNT(*) AS n FROM scored WHERE cc = @cc AND game = @game ${scope === 'top10' ? 'AND world_rank <= 10' : scope === 'wr' ? 'AND world_rank = 1' : ''}`).get({ cc, game }).n;
  const tally = (keyOf) => {
    const m = new Map();
    rows.forEach((r) => {
      const k = keyOf(r);
      const e = m.get(k) || { key: k, count: 0, records: 0, points: 0, players: new Set(), tracks: new Set() };
      e.count += 1; e.points += r.points; if (r.world_rank === 1) e.records += 1;
      e.players.add(r.player_id); e.tracks.add(r.track_id);
      m.set(k, e);
    });
    return [...m.values()].sort((a, b) => b.count - a.count || b.records - a.records)
      .map((e) => ({ key: e.key, count: e.count, records: e.records, players: e.players.size, tracks: e.tracks.size, avg_points: Math.round(e.points / e.count) }));
  };
  const parts = Object.fromEntries(COMBO_KINDS.map((k) => [k, tally((r) => r[k]).slice(0, 10)]));
  const combos = tally((r) => COMBO_KINDS.map((k) => r[k]).join('|')).slice(0, 12)
    .map((c) => ({ ...c, ...Object.fromEntries(COMBO_KINDS.map((k, i) => [k, c.key.split('|')[i]])) }));
  return { cc, scope, withCombo: rows.length, total, players: new Set(rows.map((r) => r.player_id)).size,
    distinct: new Set(rows.map((r) => COMBO_KINDS.map((k) => r[k]).join('|'))).size, parts, combos };
}

// Player search (header search box): names starting with the text first, players with approved times only
// (in any game: the profiles are shared; the number of times is the one of the game)
function searchPlayers(q, game = DEFAULT_GAME, limit = 20) {
  const like = String(q || '').replace(/[\\%_]/g, (c) => `\\${c}`);
  if (!like) return [];
  return db.prepare(`SELECT p.id, p.name, p.country,
      (SELECT COUNT(DISTINCT track_id || cc) FROM submissions s WHERE s.player_id = p.id AND s.status = 'approved' AND ${inGame('s.track_id')}) AS tracks
    FROM players p
    WHERE p.name LIKE @any ESCAPE '\\' AND EXISTS (SELECT 1 FROM submissions s WHERE s.player_id = p.id AND s.status = 'approved')
    ORDER BY (p.name LIKE @start ESCAPE '\\') DESC, length(p.name), p.name LIMIT @limit`).all({ any: `%${like}%`, start: `${like}%`, game, limit });
}

function stats(game = DEFAULT_GAME) {
  return db.prepare(`SELECT
      (SELECT COUNT(DISTINCT player_id) FROM submissions WHERE status = 'approved' AND ${inGame('track_id')}) AS players,
      (SELECT COUNT(*) FROM submissions WHERE status = 'approved' AND ${inGame('track_id')}) AS approved,
      (SELECT COUNT(*) FROM submissions WHERE status = 'pending' AND verified_at IS NOT NULL AND ${inGame('track_id')}) AS pending,
      (SELECT COUNT(DISTINCT p.country) FROM players p
        WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.player_id = p.id AND s.status = 'approved' AND ${inGame('s.track_id')})) AS countries`).get({ game });
}

// Latest approved times, one per player (their newest), so one busy player does not fill the list
function recentRecords(limit = 10, game = DEFAULT_GAME) {
  return db.prepare(`WITH last AS (
      SELECT s.id, s.track_id, s.cc, s.time_ms, s.reviewed_at, s.created_at, s.player_id,
        ROW_NUMBER() OVER (PARTITION BY s.player_id ORDER BY s.reviewed_at DESC, s.id DESC) AS rn
      FROM submissions s WHERE s.status = 'approved' AND ${inGame('s.track_id')}
    )
    SELECT l.id, l.track_id, l.cc, l.time_ms, l.reviewed_at, l.created_at, p.name, p.country, p.id AS player_id,
      (SELECT COUNT(*) FROM submissions s2 WHERE s2.player_id = l.player_id AND s2.status = 'approved' AND ${inGame('s2.track_id')}
        AND s2.reviewed_at >= datetime(l.reviewed_at, '-1 day')) AS recent_count,
      a.kind
    FROM last l JOIN players p ON p.id = l.player_id LEFT JOIN activity a ON a.sub_id = l.id
    WHERE l.rn = 1 ORDER BY l.reviewed_at DESC, l.id DESC LIMIT @limit`).all({ limit, game });
}

module.exports = { BEST_CTE, inGame, trackLeaderboard, playerRanking, countryRanking, regionRanking, recordHistory, worldRecords, playerProfile, shareInfo, timeInfo, comboStats, searchPlayers, stats, recentRecords };
