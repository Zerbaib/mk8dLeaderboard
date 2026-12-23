// Private leaderboards: a player (streamer, YouTuber…) opens a temporary leaderboard on one track and engine class.
// Times sent through its link count on it AND on the public leaderboard, like any other time.
const crypto = require('crypto');
const store = require('../db');

const { gameOfTrack, ccsOfTrack } = require('../game/tracks');
const { gamePath } = require('../game/games');

const { db } = store;
const MAX_DAYS = 30; // longest duration, and furthest start
const MIN_MINUTES = 60; // shortest duration
const MAX_PER_DAY = 5; // creations per account in 24 hours
// Codes without letters that look alike (0/O, 1/I/L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LEN = 8;

db.exec(`
CREATE TABLE IF NOT EXISTS private_boards (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  code             TEXT NOT NULL UNIQUE,
  title            TEXT NOT NULL,
  track_id         TEXT NOT NULL,
  cc               INTEGER NOT NULL CHECK (cc IN (150, 200)),
  owner_discord_id TEXT NOT NULL,
  starts_at        TEXT NOT NULL,
  ends_at          TEXT NOT NULL,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  ended_early      INTEGER NOT NULL DEFAULT 0,
  end_notified     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_private_owner ON private_boards (owner_discord_id);
`);
// Times sent through the link of a private leaderboard
if (!db.prepare('PRAGMA table_info(submissions)').all().some((c) => c.name === 'private_board_id')) {
  db.exec('ALTER TABLE submissions ADD COLUMN private_board_id INTEGER');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_sub_private ON submissions (private_board_id, status)');

// SQLite dates are stored as 'YYYY-MM-DD HH:MM:SS' in UTC (like datetime('now'))
const sqlDate = (d) => new Date(d).toISOString().slice(0, 19).replace('T', ' ');
const fromSql = (s) => new Date(`${s.replace(' ', 'T')}Z`);
const now = () => sqlDate(Date.now());

function newCode() {
  for (;;) {
    const code = Array.from(crypto.randomBytes(CODE_LEN), (b) => ALPHABET[b % ALPHABET.length]).join('');
    if (!db.prepare('SELECT 1 FROM private_boards WHERE code = ?').get(code)) return code;
  }
}

const normCode = (code) => String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
const byCode = (code) => db.prepare('SELECT * FROM private_boards WHERE code = ?').get(normCode(code));
// Address of the page of a private leaderboard, in the game of its track
const boardPath = (b) => `${gamePath(gameOfTrack(b.track_id))}/private/${b.code}`;
const byId = (id) => db.prepare('SELECT * FROM private_boards WHERE id = ?').get(id);

function status(b, at = now()) {
  if (at < b.starts_at) return 'upcoming';
  if (at < b.ends_at) return 'running';
  return 'ended';
}

// Best approved time of each player sent through the link during the leaderboard; tie: the earliest submission wins
function standings(b) {
  return db.prepare(`SELECT s.id, s.player_id, p.name, p.country, s.time_ms, s.created_at, s.proof_url, s.proof_file,
      s.character, s.body, s.tires, s.glider
    FROM submissions s JOIN players p ON p.id = s.player_id
    WHERE s.private_board_id = @id AND s.status = 'approved' AND s.created_at >= @start AND s.created_at < @end
    ORDER BY s.time_ms, s.created_at, s.id`).all({ id: b.id, start: b.starts_at, end: b.ends_at })
    .filter((r, i, all) => all.findIndex((x) => x.player_id === r.player_id) === i)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

// Every change of the first place during the leaderboard (approved times sent through the link, in the order they were sent)
function leaderHistory(b) {
  const out = [];
  db.prepare(`SELECT s.time_ms, s.created_at AS date, p.id AS player_id, p.name, p.country
    FROM submissions s JOIN players p ON p.id = s.player_id
    WHERE s.private_board_id = @id AND s.status = 'approved' AND s.created_at >= @start AND s.created_at < @end
    ORDER BY s.created_at, s.id`).all({ id: b.id, start: b.starts_at, end: b.ends_at }).forEach((r) => {
    const prev = out[out.length - 1];
    if (!prev || r.time_ms < prev.time_ms) out.push({ ...r, improvement: prev ? prev.time_ms - r.time_ms : null });
  });
  return out;
}

const pendingCount = (b) => db.prepare(`SELECT COUNT(*) AS n FROM submissions
  WHERE private_board_id = ? AND status = 'pending' AND verified_at IS NOT NULL`).get(b.id).n;

const ownerName = (b) => {
  const p = db.prepare('SELECT name, country FROM players WHERE discord_id = ?').get(b.owner_discord_id);
  return p ? { name: p.name, country: p.country } : { name: null, country: null };
};

// What the page and the API show (never the owner's Discord id)
function publicBoard(b) {
  const rows = standings(b);
  const owner = ownerName(b);
  return {
    code: b.code, title: b.title, track_id: b.track_id, cc: b.cc, starts_at: b.starts_at, ends_at: b.ends_at,
    status: status(b), ended_early: Boolean(b.ended_early), owner: owner.name, owner_country: owner.country,
    standings: rows, participants: rows.length, pending: pendingCount(b), history: leaderHistory(b),
  };
}

// The boards of an account (account page), newest first
function listMine(discordId) {
  return db.prepare('SELECT * FROM private_boards WHERE owner_discord_id = ? ORDER BY created_at DESC, id DESC').all(discordId)
    .map((b) => ({ id: b.id, code: b.code, title: b.title, track_id: b.track_id, cc: b.cc, starts_at: b.starts_at, ends_at: b.ends_at,
      status: status(b), participants: standings(b).length, pending: pendingCount(b) }));
}

// { title, trackId, cc, startsAt (ISO date or empty = now), minutes } -> { board } or { error, status }
function create(discordId, { title, trackId, cc, startsAt, minutes }) {
  if (!store.accountPlayer(discordId)) return { error: 'Choose your player name on your account page first.', status: 400 };
  const t = String(title || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (t.length < 3) return { error: 'The title must be at least 3 characters long.' };
  if (!store.TRACK_BY_ID[trackId]) return { error: 'Choose a track.' };
  if (!ccsOfTrack(trackId).includes(cc)) return { error: `Invalid engine class (${ccsOfTrack(trackId).map((c) => `${c}cc`).join(' or ')}).` };
  const mins = Math.round(Number(minutes));
  if (!Number.isFinite(mins) || mins < MIN_MINUTES || mins > MAX_DAYS * 24 * 60) return { error: `The duration must be between 1 hour and ${MAX_DAYS} days.` };
  let start = Date.now();
  if (startsAt) {
    const d = new Date(startsAt).getTime();
    if (!Number.isFinite(d)) return { error: 'Invalid start date.' };
    if (d > Date.now() + MAX_DAYS * 86400000) return { error: `The start must be within the next ${MAX_DAYS} days.` };
    start = Math.max(d, Date.now());
  }
  const open = db.prepare('SELECT COUNT(*) AS n FROM private_boards WHERE owner_discord_id = ? AND ends_at > ?').get(discordId, now()).n;
  if (open) return { error: 'You already have a private leaderboard running or planned: end it before creating another one.', status: 409 };
  const recent = db.prepare("SELECT COUNT(*) AS n FROM private_boards WHERE owner_discord_id = ? AND created_at > datetime('now', '-1 day')").get(discordId).n;
  if (recent >= MAX_PER_DAY) return { error: `You can create up to ${MAX_PER_DAY} private leaderboards per day.`, status: 429 };
  const info = db.prepare(`INSERT INTO private_boards (code, title, track_id, cc, owner_discord_id, starts_at, ends_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(newCode(), t, trackId, cc, discordId, sqlDate(start), sqlDate(start + mins * 60000));
  return { board: byId(info.lastInsertRowid) };
}

// Only the owner (or an admin) can end or delete a board
function owned(id, discordId, admin) {
  const b = byId(Number(id));
  if (!b || (b.owner_discord_id !== discordId && !admin)) return null;
  return b;
}

function endNow(id, discordId, admin = false) {
  const b = owned(id, discordId, admin);
  if (!b) return { error: 'Private leaderboard not found.', status: 404 };
  if (status(b) === 'ended') return { error: 'This private leaderboard is already over.', status: 409 };
  const at = now();
  // A planned board that never started is over right away (and stays empty)
  db.prepare('UPDATE private_boards SET starts_at = MIN(starts_at, @at), ends_at = @at, ended_early = 1 WHERE id = @id').run({ at, id: b.id });
  return { ok: true };
}

// The times stay on the public leaderboard; they just no longer belong to a private one
function remove(id, discordId, admin = false) {
  const b = owned(id, discordId, admin);
  if (!b) return { error: 'Private leaderboard not found.', status: 404 };
  db.transaction(() => {
    db.prepare('UPDATE submissions SET private_board_id = NULL WHERE private_board_id = ?').run(b.id);
    db.prepare('DELETE FROM private_boards WHERE id = ?').run(b.id);
  })();
  return { ok: true };
}

function removeAllOf(discordId) {
  db.prepare('SELECT id FROM private_boards WHERE owner_discord_id = ?').all(discordId).forEach((b) => remove(b.id, discordId));
}

// Checks a code sent with a time: the board must be running, on the same track and engine class
function forSubmission(code, trackId, cc) {
  const b = byCode(code);
  if (!b) return { error: 'This private leaderboard does not exist (any more).', status: 404 };
  const s = status(b);
  if (s === 'upcoming') return { error: 'This private leaderboard has not started yet.', status: 409 };
  if (s === 'ended') return { error: 'This private leaderboard is over: your time was not sent.', status: 409 };
  if (b.track_id !== trackId || b.cc !== cc) return { error: 'This private leaderboard is on another track or engine class.' };
  return { board: b };
}

const attach = (submissionId, boardId) => db.prepare('UPDATE submissions SET private_board_id = ? WHERE id = ?').run(boardId, submissionId);

// Boards that just ended and whose owner was not told yet
const justEnded = () => db.prepare('SELECT * FROM private_boards WHERE ends_at <= ? AND end_notified = 0').all(now());
const markNotified = (id) => db.prepare('UPDATE private_boards SET end_notified = 1 WHERE id = ?').run(id);

module.exports = {
  MAX_DAYS, normCode, boardPath, byCode, byId, status, standings, leaderHistory, publicBoard, listMine, create, endNow, remove, removeAllOf,
  forSubmission, attach, justEnded, markNotified, fromSql,
};
