// Submissions: creation, review (approve / reject), Discord verification codes, purge
const crypto = require('crypto');
const { db } = require('./connection');

const insertSubmission = db.prepare(`
  INSERT INTO submissions (player_name, country, track_id, cc, time_ms, proof_url, proof_file, comment, verify_token, verified_at, character, body, tires, glider, splits)
  VALUES (@player_name, @country, @track_id, @cc, @time_ms, @proof_url, @proof_file, @comment, @verify_token, @verified_at, @character, @body, @tires, @glider, @splits)
`);

// `verify_token` is null for submissions that do not need a Discord verification (imports, bot disabled)
function createSubmission(data) {
  const info = insertSubmission.run({
    verify_token: null, character: null, body: null, tires: null, glider: null, ...data,
    splits: Array.isArray(data.splits) && data.splits.length ? JSON.stringify(data.splits) : null, verified_at: data.verify_token ? null : new Date().toISOString().slice(0, 19).replace('T', ' '),
  });
  return getSubmission(info.lastInsertRowid);
}

// Deletes rejected submissions older than `days` days and returns their proof files to remove
function purgeRejected(days) {
  const rows = db.prepare(`SELECT id, proof_file FROM submissions
    WHERE status = 'rejected' AND reviewed_at < datetime('now', ?)`).all(`-${days} days`);
  const del = db.prepare('DELETE FROM submissions WHERE id = ?');
  db.transaction(() => rows.forEach((r) => del.run(r.id)))();
  return rows.map((r) => r.proof_file).filter(Boolean);
}

// Deletes submissions that were never verified on Discord after `hours` hours
function purgeUnverified(hours) {
  const rows = db.prepare(`SELECT id, proof_file FROM submissions
    WHERE verified_at IS NULL AND status = 'pending' AND created_at < datetime('now', ?)`).all(`-${hours} hours`);
  const del = db.prepare('DELETE FROM submissions WHERE id = ?');
  db.transaction(() => rows.forEach((r) => del.run(r.id)))();
  db.prepare('DELETE FROM verification_codes WHERE expires_at < ?').run(Date.now());
  return rows.map((r) => r.proof_file).filter(Boolean);
}

function getSubmission(id) {
  return db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);
}

// Verified submissions that never reached the moderators (bot was offline)
function unsentSubmissions() {
  return db.prepare(`SELECT * FROM submissions WHERE status = 'pending' AND verified_at IS NOT NULL
    AND discord_message_id IS NULL ORDER BY id`).all();
}

// Links a submission made from a logged-in account to its Discord account
function setSubmissionDiscord(id, discordId, discordName) {
  db.prepare('UPDATE submissions SET discord_id = ?, discord_name = ? WHERE id = ?').run(discordId, discordName, id);
  return getSubmission(id);
}

function setDiscordMessage(id, messageId) {
  db.prepare('UPDATE submissions SET discord_message_id = ? WHERE id = ?').run(messageId, id);
}

const findPlayer = db.prepare('SELECT id, name, discord_id FROM players WHERE name = ?');
const insertPlayer = db.prepare('INSERT INTO players (name, country, discord_id) VALUES (?, ?, ?)');
const updatePlayer = db.prepare('UPDATE players SET country = ?, discord_id = COALESCE(discord_id, ?) WHERE id = ?');
function upsertPlayer(name, country, discordId = null) {
  const existing = findPlayer.get(name);
  if (existing) {
    if (existing.discord_id && discordId && existing.discord_id !== discordId) {
      throw new Error(`The player name "${existing.name}" is linked to another Discord account.`);
    }
    updatePlayer.run(country, discordId, existing.id);
    return existing.id;
  }
  return insertPlayer.run(name, country, discordId).lastInsertRowid;
}

// Number of places that trigger announcements and notifications
const TOP = 10;

const approveTx = db.transaction((id, reviewer) => {
  const sub = getSubmission(id);
  if (!sub) throw new Error('Submission not found');
  if (sub.status !== 'pending') return { sub, changed: false };
  const playerId = upsertPlayer(sub.player_name, sub.country, sub.discord_id);
  // Activity feed: world / national record, personal best... (src/db/activity.js)
  const activity = require('./activity').recordApproval(sub, playerId);
  // Best time of every player on this track and class, before this approval
  const board = db.prepare(`SELECT p.id, p.name, p.country, p.discord_id, MIN(s.time_ms) AS time_ms
    FROM submissions s JOIN players p ON p.id = s.player_id
    WHERE s.status = 'approved' AND s.track_id = ? AND s.cc = ? GROUP BY p.id`).all(sub.track_id, sub.cc);
  db.prepare(`UPDATE submissions SET status = 'approved', player_id = ?, reviewed_by = ?, reviewed_at = datetime('now')
              WHERE id = ?`).run(playerId, reviewer, id);
  return { sub: getSubmission(id), changed: true, ranking: rankingChange(board, playerId, sub.time_ms), activity };
});

// What this new time changes in the top 10 of the track, or null if it does not enter it
// (or does not improve the player's best time). { rank, previousRank, total, recordMs, previousRecord, passed, tiedWith }
function rankingChange(board, playerId, timeMs) {
  const rankOf = (t, list) => 1 + list.filter((e) => e.time_ms < t).length;
  const own = board.find((e) => e.id === playerId);
  const others = board.filter((e) => e.id !== playerId);
  if (own && timeMs >= own.time_ms) return null; // not a personal best: the leaderboard does not change
  const rank = rankOf(timeMs, others);
  if (rank > TOP) return null;
  const oldBest = own ? own.time_ms : Infinity;
  const leader = board.reduce((a, e) => (!a || e.time_ms < a.time_ms ? e : a), null);
  const pick = (e) => ({ name: e.name, country: e.country, discord_id: e.discord_id, time_ms: e.time_ms });
  return {
    rank,
    previousRank: own ? rankOf(own.time_ms, board) : null,
    total: others.length + 1,
    recordMs: Math.min(timeMs, ...others.map((e) => e.time_ms)),
    previousRecord: leader ? pick(leader) : null,
    // Players this time overtakes (each goes down one place)
    passed: others.filter((e) => e.time_ms > timeMs && e.time_ms <= oldBest)
      .map((e) => ({ ...pick(e), oldRank: rankOf(e.time_ms, board), newRank: rankOf(e.time_ms, board) + 1 }))
      .filter((e) => e.oldRank <= TOP)
      .sort((a, b) => a.time_ms - b.time_ms),
    tiedWith: others.filter((e) => e.time_ms === timeMs).map(pick),
  };
}

function approveSubmission(id, reviewer) {
  return approveTx(id, reviewer);
}

function rejectSubmission(id, reviewer, reason) {
  const sub = getSubmission(id);
  if (!sub) throw new Error('Submission not found');
  if (sub.status !== 'pending') return { sub, changed: false };
  db.prepare(`UPDATE submissions SET status = 'rejected', reject_reason = ?, reviewed_by = ?, reviewed_at = datetime('now')
              WHERE id = ?`).run(reason || null, reviewer, id);
  return { sub: getSubmission(id), changed: true };
}

// ---------- Discord verification ----------
const CODE_TTL = 10 * 60 * 1000;
const CODE_COOLDOWN = 30 * 1000;
const MAX_ATTEMPTS = 5;

// Creates a 6-digit code for a Discord user (replaces their previous one)
function issueCode(discordId, discordName) {
  const now = Date.now();
  const last = db.prepare('SELECT created_at FROM verification_codes WHERE discord_id = ?').get(discordId);
  if (last && now - last.created_at < CODE_COOLDOWN) {
    return { cooldown: Math.ceil((CODE_COOLDOWN - (now - last.created_at)) / 1000) };
  }
  return db.transaction(() => {
    db.prepare('DELETE FROM verification_codes WHERE discord_id = ? OR expires_at < ?').run(discordId, now);
    let code;
    do { code = String(crypto.randomInt(0, 1000000)).padStart(6, '0'); }
    while (db.prepare('SELECT 1 FROM verification_codes WHERE code = ?').get(code));
    db.prepare(`INSERT INTO verification_codes (code, discord_id, discord_name, created_at, expires_at)
                VALUES (?, ?, ?, ?, ?)`).run(code, discordId, discordName, now, now + CODE_TTL);
    return { code, minutes: CODE_TTL / 60000 };
  })();
}

const isImported = (playerId) => !!db.prepare(`SELECT 1 FROM submissions
  WHERE player_id = ? AND reviewed_by = 'mkwrs.com import' LIMIT 1`).get(playerId);

// Returns an error message if this Discord account may not submit under this player name.
// mkcProof: MKCentral proved that this Discord account is the imported world record holder (mkc.provesImported)
function claimError(playerName, discordId, mkcProof = null) {
  const player = findPlayer.get(playerName);
  if (player && player.discord_id && player.discord_id !== discordId) {
    return `The player name "${player.name}" is already linked to another Discord account.`;
  }
  const own = db.prepare('SELECT name FROM players WHERE discord_id = ?').get(discordId);
  if (own && own.name.toLowerCase() !== playerName.toLowerCase()) {
    return `Your Discord account is already linked to the player "${own.name}". Submit your times under that name.`;
  }
  if (player && !player.discord_id && isImported(player.id) && !mkcProof) {
    return `"${player.name}" is a world record holder imported from mkwrs.com. If it's you, ask a moderator to link this name to your Discord account `
      + '(or link this Discord account to your MKCentral profile with the same name and country, then try again).';
  }
  const otherPending = db.prepare(`SELECT 1 FROM submissions WHERE player_name = ? COLLATE NOCASE
    AND discord_id IS NOT NULL AND discord_id != ? AND status = 'pending' LIMIT 1`).get(playerName, discordId);
  if (!player && otherPending) return `The player name "${playerName}" is already used by another Discord account.`;
  return null;
}

// Checks the code typed on the website and links the submission to the Discord account
const verifyTx = db.transaction((id, token, code, mkcProof) => {
  const sub = getSubmission(id);
  const sameToken = sub && sub.verify_token && token && sub.verify_token.length === token.length
    && crypto.timingSafeEqual(Buffer.from(sub.verify_token), Buffer.from(token));
  if (!sameToken) return { status: 404, error: 'Submission not found.' };
  if (sub.verified_at) return { sub, already: true };
  if (sub.verify_attempts >= MAX_ATTEMPTS) return { status: 429, error: 'Too many wrong codes. Please submit your time again.' };
  db.prepare('UPDATE submissions SET verify_attempts = verify_attempts + 1 WHERE id = ?').run(id);

  const row = db.prepare('SELECT * FROM verification_codes WHERE code = ? AND expires_at > ?').get(code, Date.now());
  if (!row) return { status: 400, error: 'Invalid or expired code. Type /verif again on Discord to get a new one.' };
  const err = claimError(sub.player_name, row.discord_id, mkcProof);
  if (err) return { status: 409, error: err };

  db.prepare('DELETE FROM verification_codes WHERE code = ?').run(code);
  db.prepare(`UPDATE submissions SET verified_at = datetime('now'), discord_id = ?, discord_name = ? WHERE id = ?`)
    .run(row.discord_id, row.discord_name, id);
  // Claim an existing player name right away
  db.prepare('UPDATE players SET discord_id = ? WHERE name = ? AND discord_id IS NULL').run(row.discord_id, sub.player_name);
  return { sub: getSubmission(id) };
});

function verifySubmission(id, token, code, mkcProof = null) {
  return verifyTx(id, String(token || ''), String(code || ''), mkcProof);
}

// Before verifySubmission, without changing anything: the player name and the Discord account of a valid code
// (to ask MKCentral first, see claimError)
function peekVerify(id, token, code) {
  const sub = getSubmission(id);
  if (!sub || sub.verified_at || !sub.verify_token || sub.verify_token !== String(token || '')) return null;
  const row = db.prepare('SELECT discord_id FROM verification_codes WHERE code = ? AND expires_at > ?').get(String(code || ''), Date.now());
  return row ? { playerName: sub.player_name, discordId: row.discord_id } : null;
}

// Moderator command: link a player name to a Discord account
function linkPlayer(playerName, discordId) {
  const player = findPlayer.get(playerName);
  if (!player) return { error: `No player named "${playerName}".` };
  const other = db.prepare('SELECT name FROM players WHERE discord_id = ? AND id != ?').get(discordId, player.id);
  if (other) return { error: `This Discord account is already linked to "${other.name}".` };
  db.prepare('UPDATE players SET discord_id = ? WHERE id = ?').run(discordId, player.id);
  return { player: player.name };
}

module.exports = { createSubmission, purgeRejected, purgeUnverified, getSubmission, unsentSubmissions, setSubmissionDiscord, setDiscordMessage, findPlayer, TOP, rankingChange, approveSubmission, rejectSubmission, issueCode, claimError, verifySubmission, peekVerify, isImported, linkPlayer };
