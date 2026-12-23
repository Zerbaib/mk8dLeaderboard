// Activity feed: what each approved time changed when it went live (world record, regional record, national record,
// personal best, first time on a track). Filled at each approval (approveTx in submissions.js); the times approved before this
// table existed are replayed once in their approval order. Read by the /activity page, the home page and the bot.
const { db } = require('./connection');
const { inGame } = require('./leaderboards');
const { DEFAULT_GAME } = require('../game/games');

db.exec(`CREATE TABLE IF NOT EXISTS activity (
  sub_id         INTEGER PRIMARY KEY,   -- the approved time (submissions.id)
  kind           TEXT NOT NULL,         -- wr | rr | nr | pb | new (first time of the player on this track and class)
  tied           INTEGER NOT NULL DEFAULT 0,
  prev_ms        INTEGER,               -- time beaten: the previous record (wr, rr, nr) or the player's previous best (pb)
  prev_player_id INTEGER,
  prev_name      TEXT,
  prev_country   TEXT
)`);

// Region of each country (Europe, Asia...), like the RR badge; 'other' has no regional record
const regionOf = (code) => db.prepare('SELECT region FROM country_regions WHERE code = ?').get(code)?.region || 'other';

// What a time of `playerId` (country `country`) does, given the best times before it on its track and class:
// board = [{ player_id, name, country, time_ms }] (best time of each other player and of this one).
// The highest one wins: world record, then regional record, then national record, then personal best.
function classify(board, playerId, country, timeMs) {
  const own = board.find((e) => e.player_id === playerId);
  if (own && timeMs >= own.time_ms) return null; // not a personal best: nothing changes
  const others = board.filter((e) => e.player_id !== playerId);
  const best = (list) => list.reduce((a, e) => (!a || e.time_ms < a.time_ms ? e : a), null);
  const prevOf = (e) => (e ? { prev_ms: e.time_ms, prev_player_id: e.player_id, prev_name: e.name, prev_country: e.country } : {});
  // record before this time (this player's own old best counts: improving your own record is still a record)
  const record = best(board);
  if (!record || timeMs <= record.time_ms) {
    return { kind: 'wr', tied: Boolean(record && timeMs === record.time_ms && record.player_id !== playerId), ...prevOf(record) };
  }
  // Regional / national record: the best time of the region / country before, beaten or tied (a record of
  // someone else, or the player's own record when other players of the region / country have a time)
  const local = (kind, same) => {
    const rec = best(board.filter(same));
    if (rec && timeMs <= rec.time_ms && (rec.player_id !== playerId || others.some(same))) {
      return { kind, tied: timeMs === rec.time_ms && rec.player_id !== playerId, ...prevOf(rec) };
    }
    return null;
  };
  const region = regionOf(country);
  const rr = region !== 'other' ? local('rr', (e) => regionOf(e.country) === region) : null;
  if (rr) return rr;
  const nr = local('nr', (e) => e.country === country);
  if (nr) return nr;
  if (own) return { kind: 'pb', tied: false, ...prevOf(own) };
  return { kind: 'new', tied: false };
}

const insert = db.prepare(`INSERT OR REPLACE INTO activity (sub_id, kind, tied, prev_ms, prev_player_id, prev_name, prev_country)
  VALUES (@sub_id, @kind, @tied, @prev_ms, @prev_player_id, @prev_name, @prev_country)`);
const save = (subId, c) => insert.run({ sub_id: subId, prev_ms: null, prev_player_id: null, prev_name: null, prev_country: null, ...c, tied: c.tied ? 1 : 0 });

// At the approval of a time (before its status changes): stores what it does. Returns the stored kind or null.
function recordApproval(sub, playerId) {
  const country = db.prepare('SELECT country FROM players WHERE id = ?').get(playerId)?.country || sub.country;
  const board = db.prepare(`SELECT p.id AS player_id, p.name, p.country, MIN(s.time_ms) AS time_ms
    FROM submissions s JOIN players p ON p.id = s.player_id
    WHERE s.status = 'approved' AND s.track_id = ? AND s.cc = ? AND s.id != ? GROUP BY p.id`).all(sub.track_id, sub.cc, sub.id);
  const c = classify(board, playerId, country, sub.time_ms);
  if (c) save(sub.id, c);
  // The webhook names the country / region of a national / regional record
  return c && { ...c, player_id: playerId, country, region: regionOf(country) };
}

// Once: replays every approved time in its approval order
function backfill() {
  // v2: with the regional records (a new kind replays everything again)
  const done = db.prepare("SELECT value FROM kv WHERE key = 'activity_backfilled_v2'").get();
  if (done) return;
  db.prepare('DELETE FROM activity').run();
  const rows = db.prepare(`SELECT s.id, s.track_id, s.cc, s.time_ms, s.player_id, p.name, p.country
    FROM submissions s JOIN players p ON p.id = s.player_id
    WHERE s.status = 'approved' ORDER BY s.reviewed_at, s.id`).all();
  const boards = new Map(); // "track:cc" -> Map(player_id -> entry)
  db.transaction(() => {
    for (const r of rows) {
      const key = `${r.track_id}:${r.cc}`;
      if (!boards.has(key)) boards.set(key, new Map());
      const b = boards.get(key);
      const c = classify([...b.values()], r.player_id, r.country, r.time_ms);
      if (c) {
        save(r.id, c);
        b.set(r.player_id, { player_id: r.player_id, name: r.name, country: r.country, time_ms: r.time_ms });
      }
    }
    db.prepare("INSERT OR REPLACE INTO kv (key, value) VALUES ('activity_backfilled_v2', ?)").run(new Date().toISOString());
  })();
  if (rows.length) console.log(`[activity] ${rows.length} approved times replayed for the activity feed.`);
}
backfill();

// Replays everything again (after an admin edits, deletes or moves an approved time)
function rebuild() {
  db.prepare("DELETE FROM kv WHERE key = 'activity_backfilled_v2'").run();
  backfill();
}

// Latest activity, newest first. kinds: list of kinds; cc; country; playerId; before: sub_id cursor (older entries)
function activityFeed({ game = DEFAULT_GAME, kinds = null, cc = null, country = null, playerId = null, limit = 50, before = null } = {}) {
  const where = ["s.status = 'approved'", inGame('s.track_id')];
  const params = { limit, game };
  if (kinds && kinds.length) { where.push(`a.kind IN (${kinds.map((k, i) => `@k${i}`).join(', ')})`); kinds.forEach((k, i) => { params[`k${i}`] = k; }); }
  if (cc) { where.push('s.cc = @cc'); params.cc = cc; }
  if (country) { where.push('p.country = @country'); params.country = country; }
  if (playerId) { where.push('s.player_id = @playerId'); params.playerId = playerId; }
  if (before) {
    where.push('(s.reviewed_at < (SELECT reviewed_at FROM submissions WHERE id = @before) OR (s.reviewed_at = (SELECT reviewed_at FROM submissions WHERE id = @before) AND s.id < @before))');
    params.before = before;
  }
  // the beaten player under their current name (renamed or deleted accounts follow)
  return db.prepare(`SELECT a.sub_id, a.kind, a.tied, a.prev_ms, a.prev_player_id, pp.name AS prev_name, pp.country AS prev_country,
      s.id, s.track_id, s.cc, s.time_ms, s.reviewed_at, s.created_at, s.proof_url, s.proof_file,
      p.id AS player_id, p.name, p.country
    FROM activity a JOIN submissions s ON s.id = a.sub_id JOIN players p ON p.id = s.player_id
    LEFT JOIN players pp ON pp.id = a.prev_player_id
    WHERE ${where.join(' AND ')} ORDER BY s.reviewed_at DESC, s.id DESC LIMIT @limit`).all(params);
}

// Newest world, regional and national records for the home page, at most `perPlayer` of each player (one busy player
// does not fill the list; the /activity page has them all)
function latestRecords(limit = 8, game = DEFAULT_GAME, perPlayer = 2) {
  const seen = new Map();
  const out = [];
  for (const a of activityFeed({ game, kinds: ['wr', 'rr', 'nr'], limit: 200 })) {
    const n = seen.get(a.player_id) || 0;
    if (n >= perPlayer) continue;
    seen.set(a.player_id, n + 1);
    out.push(a);
    if (out.length >= limit) break;
  }
  return out;
}

// Counts of the last `days` days, for the head of the activity page
function activityCounts(days = 30, game = DEFAULT_GAME) {
  const rows = db.prepare(`SELECT a.kind, COUNT(*) AS n FROM activity a JOIN submissions s ON s.id = a.sub_id
    WHERE s.status = 'approved' AND ${inGame('s.track_id')} AND s.reviewed_at >= datetime('now', @since) GROUP BY a.kind`).all({ game, since: `-${days} days` });
  const out = { wr: 0, rr: 0, nr: 0, pb: 0, new: 0 };
  rows.forEach((r) => { out[r.kind] = r.n; });
  return out;
}

module.exports = { classify, recordApproval, activityFeed, latestRecords, activityCounts, backfill, rebuild };
