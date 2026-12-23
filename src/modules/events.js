// Community events (contests): track of the week, biggest progress, invitations, battle of countries.
// This file holds the data and the rules; the Discord side (commands, announcements, roles, DMs) is in eventsBot.js.
const crypto = require('crypto');
const store = require('../db');
const { TRACKS, TRACK_BY_ID } = require('../game/tracks');
const { DEFAULT_GAME, GAME_BY_ID, ccsOf, gamePath } = require('../game/games');
const { COUNTRY_BY_CODE } = require('../game/countries');

const { db } = store;

db.exec(`
CREATE TABLE IF NOT EXISTS events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  type          TEXT NOT NULL CHECK (type IN ('track', 'progress', 'invites', 'countries')),
  title         TEXT NOT NULL,
  track_id      TEXT,
  cc            INTEGER,
  prize         TEXT NOT NULL,
  winners_count INTEGER NOT NULL DEFAULT 1,
  starts_at     TEXT NOT NULL,              -- UTC, 'YYYY-MM-DD HH:MM:SS'
  ends_at       TEXT NOT NULL,              -- end of submissions
  results_at    TEXT NOT NULL,              -- results drawn (end + review time)
  status        TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'reviewing', 'ended', 'cancelled')),
  created_by    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Points of every player when an event starts (progress and countries events)
CREATE TABLE IF NOT EXISTS event_snapshots (
  event_id  INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  points    INTEGER NOT NULL,
  PRIMARY KEY (event_id, player_id)
);
CREATE TABLE IF NOT EXISTS event_winners (
  event_id    INTEGER NOT NULL,
  rank        INTEGER NOT NULL,
  discord_id  TEXT,
  player_id   INTEGER,
  name        TEXT NOT NULL,
  country     TEXT,
  score       TEXT NOT NULL,
  code        TEXT UNIQUE,                   -- unique code proving the win (NULL for honour-only places)
  dm_sent     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (event_id, rank)
);
-- Who invited whom on the Discord server (filled by the bot when someone joins)
CREATE TABLE IF NOT EXISTS invite_joins (
  member_id  TEXT NOT NULL,
  inviter_id TEXT,
  code       TEXT,
  joined_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_invite_joins ON invite_joins (inviter_id, joined_at);
-- Contest badges won by the players (kept for good; shown as x2, x3... on the profile), see src/modules/badges.js
CREATE TABLE IF NOT EXISTS player_badges (
  player_id  INTEGER NOT NULL,
  badge      TEXT NOT NULL,                 -- totw, boc, progress
  event_id   INTEGER NOT NULL,
  awarded_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (player_id, badge, event_id)
);
`);

// Game of the contest: its standings only look at the times of this game
store.addColumn('events', 'game', `TEXT NOT NULL DEFAULT '${DEFAULT_GAME}'`);

const TYPES = {
  track: { label: 'Track of the Week', emoji: '🏁', role: '🏁 Track of the Week Winner' },
  progress: { label: 'Biggest Progress', emoji: '📈', role: '📈 Biggest Progress Winner' },
  invites: { label: 'Invitation Contest', emoji: '🤝', role: '🤝 Top Recruiter' },
  countries: { label: 'Battle of Countries', emoji: '🌍', role: '🌍 Battle of Countries Champion' },
};
const REVIEW_HOURS = Number(process.env.EVENT_REVIEW_HOURS || 24);

const sqlDate = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const toMs = (sql) => new Date(`${sql.replace(' ', 'T')}Z`).getTime();

// Total points of every player in a game (all its engine classes), from the same formula as the rankings
function playerPoints(game) {
  const map = new Map();
  for (const cc of ccsOf(game)) {
    for (const r of store.playerRanking({ cc, game, limit: 100000 })) {
      const p = map.get(r.player_id) || { player_id: r.player_id, name: r.name, country: r.country, points: 0 };
      p.points += r.points;
      map.set(r.player_id, p);
    }
  }
  return map;
}

function getEvent(id) {
  return db.prepare('SELECT * FROM events WHERE id = ?').get(id) || null;
}
const activeEvents = () => db.prepare("SELECT * FROM events WHERE status IN ('running', 'reviewing') ORDER BY ends_at").all();
const listEvents = (limit = 30, game = DEFAULT_GAME) => db.prepare("SELECT * FROM events WHERE status != 'cancelled' AND game = ? ORDER BY id DESC LIMIT ?").all(game, limit);
// Address of the page of a contest: /events/12, /mk8/events/12
const eventPath = (e) => `${gamePath(e.game)}/events/${e.id}`;

function makeTitle(type, trackId, cc) {
  if (type === 'track') return `${TYPES.track.label}: ${TRACK_BY_ID[trackId].name} ${cc}cc`;
  return TYPES[type].label;
}

// Starts an event now, for `days` days. Returns the event or { error }. A Track of the Week is in the game of its track.
function createEvent({ type, days, prize, game = DEFAULT_GAME, trackId = null, cc = null, winners = 1, createdBy }) {
  if (!TYPES[type]) return { error: 'Unknown event type.' };
  if (!(days > 0 && days <= 90)) return { error: 'The duration must be between 1 and 90 days.' };
  if (!GAME_BY_ID[game]) return { error: 'Unknown game.' };
  if (!prize || !prize.trim()) return { error: 'Please describe the prize.' };
  if (type === 'track') {
    if (!TRACK_BY_ID[trackId]) return { error: 'Please choose a track.' };
    game = TRACK_BY_ID[trackId].game;
    if (!ccsOf(game).includes(cc)) return { error: `Please choose ${ccsOf(game).map((c) => `${c}cc`).join(' or ')}.` };
  } else { trackId = null; cc = null; }
  if (type === 'countries') winners = 1;
  winners = Math.min(Math.max(Number(winners) || 1, 1), 3);
  // One running contest of each type in each game (the previous one may still be in its review time)
  const clash = activeEvents().find((e) => e.type === type && e.game === game && e.status === 'running');
  if (clash) return { error: `A ${TYPES[type].label} event is already running (#${clash.id}). End or cancel it first.` };

  const now = Date.now();
  const ends = now + days * 86400000;
  return db.transaction(() => {
    const info = db.prepare(`INSERT INTO events (type, title, game, track_id, cc, prize, winners_count, starts_at, ends_at, results_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(type, makeTitle(type, trackId, cc), game, trackId, cc, prize.trim().slice(0, 200), winners,
      sqlDate(now), sqlDate(ends), sqlDate(ends + REVIEW_HOURS * 3600000), createdBy || null);
    if (type === 'progress' || type === 'countries') {
      const ins = db.prepare('INSERT INTO event_snapshots (event_id, player_id, points) VALUES (?, ?, ?)');
      for (const p of playerPoints(game).values()) ins.run(info.lastInsertRowid, p.player_id, p.points);
    }
    return getEvent(info.lastInsertRowid);
  })();
}

// ---------- Automatic Track of the Week ----------
// (Mario Kart 8 Deluxe) When it is on, a new Track of the Week starts as soon as the previous one closes: random track (never the same
// track twice in a row), random engine class, AUTO_TRACK_DAYS days, prize AUTO_TRACK_PRIZE.
const AUTO_KEY = 'auto_track_of_the_week';
const AUTO_PRIZE = (process.env.AUTO_TRACK_PRIZE || '€15 Nintendo eShop gift card').trim();
const AUTO_DAYS = Math.min(Math.max(Number(process.env.AUTO_TRACK_DAYS) || 7, 1), 90);
const autoTrackEnabled = () => store.kvGet(AUTO_KEY) === '1';
const setAutoTrack = (on) => store.kvSet(AUTO_KEY, on ? '1' : '0');

function pickRandomTrack() {
  const last = db.prepare("SELECT track_id FROM events WHERE type = 'track' AND track_id IS NOT NULL AND game = ? ORDER BY id DESC LIMIT 1").get(DEFAULT_GAME);
  const pool = TRACKS.filter((t) => t.id !== last?.track_id);
  return { trackId: pool[crypto.randomInt(pool.length)].id, cc: crypto.randomInt(2) ? 200 : 150 };
}

// Starts the next automatic Track of the Week if it is on and none is running. Returns the new event or null.
function startAutoTrack() {
  if (!autoTrackEnabled()) return null;
  if (activeEvents().some((e) => e.type === 'track' && e.game === DEFAULT_GAME && e.status === 'running')) return null;
  const e = createEvent({ type: 'track', days: AUTO_DAYS, prize: AUTO_PRIZE, ...pickRandomTrack(), winners: 1, createdBy: 'auto' });
  return e.error ? null : e;
}

// Ends the submissions now (results after the review time)
function closeEvent(id) {
  const e = getEvent(id);
  if (!e || e.status !== 'running') return null;
  const now = Date.now();
  db.prepare("UPDATE events SET status = 'reviewing', ends_at = ?, results_at = ? WHERE id = ?")
    .run(sqlDate(now), sqlDate(now + REVIEW_HOURS * 3600000), id);
  return getEvent(id);
}
function cancelEvent(id) {
  const e = getEvent(id);
  if (!e || (e.status !== 'running' && e.status !== 'reviewing')) return null;
  db.prepare("UPDATE events SET status = 'cancelled' WHERE id = ?").run(id);
  return getEvent(id);
}

// ---------- Live standings ----------
// Each row: { name, country, discord_id, player_id, score (number, higher or lower is better), display, detail }
function standings(e) {
  const inWindow = 's.created_at >= @start AND s.created_at <= @end';
  const params = { start: e.starts_at, end: e.ends_at };

  if (e.type === 'track') {
    // Best approved time on the track, submitted during the event; ties: the earliest submission wins
    return db.prepare(`SELECT p.id AS player_id, p.name, p.country, p.discord_id, MIN(s.time_ms) AS score,
        MIN(s.created_at) AS first_at
      FROM submissions s JOIN players p ON p.id = s.player_id
      WHERE s.status = 'approved' AND s.track_id = @track AND s.cc = @cc AND ${inWindow}
      GROUP BY p.id ORDER BY score, first_at`).all({ ...params, track: e.track_id, cc: e.cc })
      .map((r) => ({ ...r, display: store.formatTime(r.score) }));
  }

  if (e.type === 'progress' || e.type === 'countries') {
    const active = new Set(db.prepare(`SELECT DISTINCT s.player_id FROM submissions s
      WHERE s.status = 'approved' AND s.player_id IS NOT NULL AND ${store.inGame('s.track_id')} AND ${inWindow}`).all({ ...params, game: e.game }).map((r) => r.player_id));
    const before = new Map(db.prepare('SELECT player_id, points FROM event_snapshots WHERE event_id = ?').all(e.id)
      .map((r) => [r.player_id, r.points]));
    const discordOf = new Map(db.prepare('SELECT id, discord_id FROM players').all().map((r) => [r.id, r.discord_id]));
    const players = [...playerPoints(e.game).values()]
      .filter((p) => active.has(p.player_id))
      .map((p) => ({ ...p, discord_id: discordOf.get(p.player_id) || null, score: p.points - (before.get(p.player_id) || 0) }))
      .filter((p) => p.score > 0)
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    if (e.type === 'progress') return players.map((p) => ({ ...p, display: `+${p.score.toLocaleString('en-US')} pts` }));

    // Countries: sum of the gains of their players; the top contributor receives the prize
    const byCountry = new Map();
    for (const p of players) {
      const c = byCountry.get(p.country) || { country: p.country, score: 0, contributors: [] };
      c.score += p.score;
      c.contributors.push(p);
      byCountry.set(p.country, c);
    }
    return [...byCountry.values()].sort((a, b) => b.score - a.score).map((c) => ({
      name: COUNTRY_BY_CODE[c.country]?.name || c.country, country: c.country, score: c.score,
      display: `+${c.score.toLocaleString('en-US')} pts`, contributors: c.contributors,
      detail: `${c.contributors.length} player${c.contributors.length > 1 ? 's' : ''} · top: ${c.contributors[0].name}`,
    }));
  }

  if (e.type === 'invites') {
    // Members who joined through the player's invite during the event, with a linked account and an approved time
    const rows = db.prepare(`SELECT j.inviter_id, COUNT(DISTINCT j.member_id) AS score FROM invite_joins j
      JOIN players inv ON inv.discord_id = j.member_id
      WHERE j.inviter_id IS NOT NULL AND j.inviter_id != j.member_id AND j.joined_at >= @start AND j.joined_at <= @end
        AND EXISTS (SELECT 1 FROM submissions s WHERE s.player_id = inv.id AND s.status = 'approved')
      GROUP BY j.inviter_id ORDER BY score DESC, MIN(j.joined_at)`).all(params);
    const playerOf = db.prepare('SELECT id, name, country FROM players WHERE discord_id = ?');
    return rows.map((r) => {
      const p = playerOf.get(r.inviter_id);
      return { discord_id: r.inviter_id, player_id: p?.id || null, name: p?.name || null, country: p?.country || null,
        score: r.score, display: `${r.score} player${r.score > 1 ? 's' : ''}` };
    });
  }
  return [];
}

// ---------- Results ----------
const newCode = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = () => Array.from(crypto.randomBytes(4), (b) => alphabet[b % alphabet.length]).join('');
  return `MK8-${part()}-${part()}-${part()}`;
};

// Badge won with each contest type (the invitation contest gives none)
const BADGE_OF_TYPE = { track: 'totw', progress: 'progress', countries: 'boc' };
const awardBadge = (playerId, type, eventId) => {
  if (playerId && BADGE_OF_TYPE[type]) {
    db.prepare('INSERT OR IGNORE INTO player_badges (player_id, badge, event_id) VALUES (?, ?, ?)').run(playerId, BADGE_OF_TYPE[type], eventId);
  }
};
// Contests that ended before the badges existed: their winners get the badge too
db.prepare(`INSERT OR IGNORE INTO player_badges (player_id, badge, event_id, awarded_at)
  SELECT w.player_id, CASE e.type WHEN 'track' THEN 'totw' WHEN 'progress' THEN 'progress' ELSE 'boc' END, e.id, MIN(e.results_at, datetime('now'))
  FROM event_winners w JOIN events e ON e.id = w.event_id
  WHERE e.status = 'ended' AND e.type IN ('track', 'progress', 'countries') AND w.player_id IS NOT NULL`).run();
// Contest badges won by a player (in every game: the badges are shared): { totw: [{ n, track_id, cc, at }], ... }, oldest first.
// n = number of the contest among those of its type (Track of the Week #2...), at = date it was won.
function badgeAwards(playerId) {
  const out = {};
  for (const r of db.prepare(`SELECT pb.badge, e.track_id, e.cc, pb.awarded_at AS at,
      (SELECT COUNT(*) FROM events e2 WHERE e2.type = e.type AND e2.status = 'ended' AND e2.id <= e.id) AS n
    FROM player_badges pb JOIN events e ON e.id = pb.event_id
    WHERE pb.player_id = ? ORDER BY pb.awarded_at, e.id`).all(playerId)) {
    (out[r.badge] ||= []).push({ n: r.n, track_id: r.track_id || undefined, cc: r.cc || undefined, at: r.at });
  }
  return out;
}
const forgetBadges = (playerId) => db.prepare('DELETE FROM player_badges WHERE player_id = ?').run(playerId);

// Draws the winners (once). Returns { event, winners, honour } where honour lists the other players of a winning country.
const finalizeTx = db.transaction((id) => {
  const e = getEvent(id);
  if (!e || e.status === 'ended' || e.status === 'cancelled') return null;
  const rows = standings(e);
  let winners = [];
  let honour = [];
  if (e.type === 'countries') {
    if (rows.length) {
      const top = rows[0].contributors[0];
      winners = [{ ...top, display: rows[0].display, countryWinner: rows[0].name }];
      honour = rows[0].contributors.slice(1);
    }
  } else {
    // Only players with a Discord account can receive the code
    winners = rows.filter((r) => r.discord_id).slice(0, e.winners_count);
  }
  const ins = db.prepare(`INSERT INTO event_winners (event_id, rank, discord_id, player_id, name, country, score, code)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  winners.forEach((w, i) => {
    let code; do { code = newCode(); } while (db.prepare('SELECT 1 FROM event_winners WHERE code = ?').get(code));
    w.code = code; w.rank = i + 1;
    ins.run(id, i + 1, w.discord_id, w.player_id || null, w.name || `<@${w.discord_id}>`, w.country || null, w.display, code);
  });
  db.prepare("UPDATE events SET status = 'ended' WHERE id = ?").run(id);
  // Badges on the winners' profiles; Battle of Countries: every player who scored for the winning country
  for (const w of winners) awardBadge(w.player_id, e.type, id);
  for (const h of honour) awardBadge(h.player_id, e.type, id);
  return { event: getEvent(id), winners, honour, top: rows[0] || null };
});
const finalizeEvent = (id) => finalizeTx(id);

const eventWinners = (id) => db.prepare('SELECT * FROM event_winners WHERE event_id = ? ORDER BY rank').all(id);
const markDmSent = (id, rank) => db.prepare('UPDATE event_winners SET dm_sent = 1 WHERE event_id = ? AND rank = ?').run(id, rank);
const previousWinnersOfType = (type, exceptId) => db.prepare(`SELECT DISTINCT w.discord_id FROM event_winners w
  JOIN events e ON e.id = w.event_id WHERE e.type = ? AND e.id != ? AND w.discord_id IS NOT NULL`).all(type, exceptId).map((r) => r.discord_id);

// Events whose submissions or review period are over
function dueEvents() {
  const now = sqlDate(Date.now());
  return {
    toClose: db.prepare("SELECT * FROM events WHERE status = 'running' AND ends_at <= ?").all(now),
    toFinalize: db.prepare("SELECT * FROM events WHERE status = 'reviewing' AND results_at <= ?").all(now),
  };
}
const setReviewing = (id) => db.prepare("UPDATE events SET status = 'reviewing' WHERE id = ? AND status = 'running'").run(id);

function recordJoin(memberId, inviterId, code) {
  db.prepare('INSERT INTO invite_joins (member_id, inviter_id, code) VALUES (?, ?, ?)').run(memberId, inviterId || null, code || null);
}

// Public data of the events page (no codes, no Discord IDs)
function publicEvent(e, limit = 20) {
  const rows = e.status === 'cancelled' ? [] : standings(e);
  const winners = eventWinners(e.id).map((w) => ({ rank: w.rank, name: w.name, country: w.country, score: w.score, player_id: w.player_id }));
  return {
    id: e.id, type: e.type, title: e.title, game: e.game, track_id: e.track_id, cc: e.cc, prize: e.prize, winners_count: e.winners_count,
    starts_at: e.starts_at, ends_at: e.ends_at, results_at: e.results_at, status: e.status, label: TYPES[e.type].label, emoji: TYPES[e.type].emoji,
    participants: rows.length,
    standings: rows.slice(0, limit).map((r, i) => ({
      rank: i + 1, name: r.name || 'Discord member', country: r.country || null, player_id: r.player_id || null,
      display: r.display, detail: r.detail || null,
    })),
    winners,
  };
}

module.exports = {
  TYPES, REVIEW_HOURS, AUTO_PRIZE, AUTO_DAYS, autoTrackEnabled, setAutoTrack, pickRandomTrack, startAutoTrack, toMs, getEvent, activeEvents, listEvents, eventPath, createEvent, closeEvent, cancelEvent, standings,
  finalizeEvent, badgeAwards, forgetBadges, BADGE_OF_TYPE, eventWinners, markDmSent, previousWinnersOfType, dueEvents, setReviewing, recordJoin, publicEvent,
};
