// Accounts (login with Discord): sessions, player name and country, deletion
const crypto = require('crypto');
const { db } = require('./connection');
const { findPlayer, claimError } = require('./submissions');
const PARTS = require('../game/parts');
const { gameOfTrack, gameName } = require('../game/tracks');

const SESSION_DAYS = 30;
const RENAME_COOLDOWN_DAYS = 7;
const hashId = (id) => crypto.createHash('sha256').update(id).digest('hex');

// Returns the session id to put in the cookie
function createSession(user) {
  const id = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare(`INSERT INTO sessions (id_hash, discord_id, discord_name, discord_avatar, created_at, expires_at)
              VALUES (?, ?, ?, ?, ?, ?)`).run(hashId(id), user.id, user.name, user.avatar || null, now, now + SESSION_DAYS * 86400000);
  return { id, maxAge: SESSION_DAYS * 86400 };
}

function getSession(id) {
  if (!id) return null;
  return db.prepare('SELECT discord_id, discord_name, discord_avatar FROM sessions WHERE id_hash = ? AND expires_at > ?')
    .get(hashId(id), Date.now()) || null;
}

// Remembers when a logged-in user was last active (at most once a minute)
// Never blocks the page: if it cannot be written (e.g. disk full) the activity time is simply skipped
let touchErrorAt = 0;
function touchSession(id) {
  if (!id) return;
  const now = Date.now();
  try {
    db.prepare('UPDATE sessions SET last_seen = ? WHERE id_hash = ? AND (last_seen IS NULL OR last_seen < ?)').run(now, hashId(id), now - 60000);
  } catch (e) {
    if (now - touchErrorAt > 10 * 60000) { touchErrorAt = now; console.error(`[db] Could not save session activity: ${e.message}`); }
  }
}

// Writes the WAL file back into the database and empties it
function checkpoint() {
  db.pragma('wal_checkpoint(TRUNCATE)');
}

function deleteSession(id) {
  if (id) db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(hashId(id));
}

const accountPlayer = (discordId) => db.prepare('SELECT * FROM players WHERE discord_id = ?').get(discordId) || null;

const validName = (name) => {
  if (name.length < 2 || name.length > 32) return 'Your player name must be between 2 and 32 characters long.';
  if (/[<>@#`]|^\s|\s$/.test(name)) return 'Your player name contains forbidden characters.';
  return null;
};

// What the account page needs
function accountInfo(discordId) {
  const player = accountPlayer(discordId);
  const submissions = db.prepare(`SELECT id, track_id, cc, time_ms, status, reject_reason, created_at, reviewed_at, character, body, tires, glider
    FROM submissions WHERE discord_id = ? OR (player_id IS NOT NULL AND player_id = ?)
    ORDER BY id DESC LIMIT 2000`).all(discordId, player ? player.id : -1);
  let renameAt = null;
  if (player && player.name_changed_at) {
    const next = new Date(`${player.name_changed_at.replace(' ', 'T')}Z`).getTime() + RENAME_COOLDOWN_DAYS * 86400000;
    if (next > Date.now()) renameAt = new Date(next).toISOString();
  }
  return { player, submissions, renameAt };
}

// Sets the combo of one of the account's own submissions
// The combo of a time is complete (every kind of part of its game: PARTS.kindsOf) and can be added once, to a time without
// a complete combo: it cannot be changed afterwards
function setSubmissionCombo(discordId, id, combo) {
  const player = accountPlayer(discordId);
  const own = db.prepare(`SELECT track_id, character, body, tires, glider FROM submissions
    WHERE id = ? AND (discord_id = ? OR (player_id IS NOT NULL AND player_id = ?))`).get(id, discordId, player ? player.id : -1);
  if (!own) return { status: 404, error: 'Submission not found.' };
  const game = gameOfTrack(own.track_id);
  const kinds = PARTS.kindsOf(game);
  if (!kinds.every((k) => combo[k])) return { error: `Choose the full combo: ${PARTS.comboText(game)}.` };
  const missing = Object.values(combo).find((part) => part && !PARTS.inGame(part, game));
  if (missing) return { error: `${PARTS.byId[missing]?.name || missing} is not in ${gameName(own.track_id)}.` };
  if (PARTS.sizeError(combo)) return { error: PARTS.sizeError(combo) };
  if (kinds.every((k) => own[k])) return { status: 409, error: 'The combo of this time is already set and cannot be changed.' };
  const r = db.prepare(`UPDATE submissions SET character = @character, body = @body, tires = @tires, glider = @glider
    WHERE id = @id AND (${kinds.map((k) => `${k} IS NULL`).join(' OR ')})`).run({ ...combo, id });
  return r.changes ? { ok: true } : { status: 409, error: 'The combo of this time is already set and cannot be changed.' };
}

// First login: chooses a player name (or claims an existing one, with the same rules as /verif)
const setupTx = db.transaction((discordId, name, country, mkcProof) => {
  if (accountPlayer(discordId)) return { error: 'Your account already has a player name.' };
  const invalid = validName(name);
  if (invalid) return { error: invalid };
  const err = claimError(name, discordId, mkcProof);
  if (err) return { error: err };
  const existing = findPlayer.get(name);
  if (existing) {
    db.prepare("UPDATE players SET discord_id = ?, country = ?, account_created_at = datetime('now') WHERE id = ?").run(discordId, country, existing.id);
  } else {
    db.prepare("INSERT INTO players (name, country, discord_id, account_created_at) VALUES (?, ?, ?, datetime('now'))").run(name, country, discordId);
  }
  return { player: accountPlayer(discordId) };
});
const setupAccount = (discordId, name, country, mkcProof = null) => setupTx(discordId, name, country, mkcProof);

const renameTx = db.transaction((discordId, name) => {
  const player = accountPlayer(discordId);
  if (!player) return { error: 'Choose a player name first.' };
  const invalid = validName(name);
  if (invalid) return { error: invalid };
  if (name === player.name) return { player };
  const { renameAt } = accountInfo(discordId);
  if (renameAt) return { error: `You can change your player name again on ${renameAt.slice(0, 10)}.` };
  const taken = db.prepare('SELECT 1 FROM players WHERE name = ? AND id != ?').get(name, player.id)
    || db.prepare(`SELECT 1 FROM submissions WHERE player_name = ? COLLATE NOCASE AND status = 'pending'
                   AND (discord_id IS NULL OR discord_id != ?) LIMIT 1`).get(name, discordId);
  if (taken) return { error: `The player name "${name}" is already taken.` };
  db.prepare("UPDATE players SET name = ?, name_changed_at = datetime('now') WHERE id = ?").run(name, player.id);
  db.prepare('UPDATE submissions SET player_name = ? WHERE player_id = ? OR discord_id = ?').run(name, player.id, discordId);
  return { player: accountPlayer(discordId) };
});
const renameAccount = (discordId, name) => renameTx(discordId, name);

function setAccountCountry(discordId, country) {
  const player = accountPlayer(discordId);
  if (!player) return { error: 'Choose a player name first.' };
  db.prepare('UPDATE players SET country = ? WHERE id = ?').run(country, player.id);
  db.prepare("UPDATE submissions SET country = ? WHERE (player_id = ? OR discord_id = ?) AND status = 'pending'").run(country, player.id, discordId);
  return { player: accountPlayer(discordId) };
}

// Deletes the player, all their submissions, sessions and codes; returns the proof files to remove
const deleteTx = db.transaction((discordId) => {
  const player = accountPlayer(discordId);
  const subs = db.prepare('SELECT id, proof_file FROM submissions WHERE discord_id = ? OR (player_id IS NOT NULL AND player_id = ?)')
    .all(discordId, player ? player.id : -1);
  const del = db.prepare('DELETE FROM submissions WHERE id = ?');
  subs.forEach((r) => del.run(r.id));
  if (player) db.prepare('DELETE FROM players WHERE id = ?').run(player.id);
  // contest badges (table made by src/modules/events.js)
  if (player) db.prepare('DELETE FROM player_badges WHERE player_id = ?').run(player.id);
  db.prepare('DELETE FROM sessions WHERE discord_id = ?').run(discordId);
  db.prepare('DELETE FROM verification_codes WHERE discord_id = ?').run(discordId);
  db.prepare('DELETE FROM dm_optin WHERE discord_id = ?').run(discordId);
  return { deleted: subs.length, files: subs.map((r) => r.proof_file).filter(Boolean) };
});
const deleteAccount = (discordId) => deleteTx(discordId);

module.exports = { RENAME_COOLDOWN_DAYS, createSession, getSession, touchSession, checkpoint, deleteSession, accountPlayer, accountInfo, setSubmissionCombo, setupAccount, renameAccount, setAccountCountry, deleteAccount };
