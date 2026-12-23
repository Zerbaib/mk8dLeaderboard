// Opens the SQLite database, creates the tables and adds the columns of newer versions
const path = require('path');
const paths = require('../config/paths');
const fs = require('fs');
const Database = require('better-sqlite3');
const { COUNTRIES } = require('../game/countries');
const { ALL_TRACKS } = require('../game/tracks');

const DB_PATH = process.env.DB_PATH || path.join(paths.DATA, 'leaderboard.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS players (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  country    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS submissions (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  player_name        TEXT NOT NULL,
  player_id          INTEGER REFERENCES players(id),
  country            TEXT NOT NULL,
  track_id           TEXT NOT NULL,
  cc                 INTEGER NOT NULL CHECK (cc IN (150, 200)),
  time_ms            INTEGER NOT NULL,
  proof_url          TEXT,
  proof_file         TEXT,
  comment            TEXT,
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reject_reason      TEXT,
  reviewed_by        TEXT,
  discord_message_id TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at        TEXT
);

CREATE INDEX IF NOT EXISTS idx_sub_board ON submissions (track_id, cc, status, time_ms);
CREATE INDEX IF NOT EXISTS idx_sub_player ON submissions (player_id, status);

-- Country -> world region lookup (rebuilt at every start from src/game/countries.js)
CREATE TABLE IF NOT EXISTS country_regions (
  code   TEXT PRIMARY KEY,
  region TEXT NOT NULL
);

-- Track -> game lookup (rebuilt at every start from src/game/tracks.js)
CREATE TABLE IF NOT EXISTS track_games (
  track_id TEXT PRIMARY KEY,
  game     TEXT NOT NULL
);
`);

// ---------- Migrations (add columns to databases created by older versions) ----------
function addColumn(table, column, definition) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  return !exists;
}
// Discord verification of submissions
addColumn('submissions', 'verify_token', 'TEXT');
addColumn('submissions', 'verify_attempts', 'INTEGER NOT NULL DEFAULT 0');
addColumn('submissions', 'discord_id', 'TEXT');
// Combo used (optional): ids from src/game/parts.js
for (const c of ['character', 'body', 'tires', 'glider']) addColumn('submissions', c, 'TEXT');
addColumn('submissions', 'discord_name', 'TEXT');
// Lap splits (optional): JSON array of milliseconds, one per lap, their sum is the time
addColumn('submissions', 'splits', 'TEXT');
if (addColumn('submissions', 'verified_at', 'TEXT')) {
  // Submissions made before verification existed are considered verified
  db.exec('UPDATE submissions SET verified_at = created_at');
}
addColumn('players', 'discord_id', 'TEXT');
addColumn('players', 'name_changed_at', 'TEXT');
addColumn('players', 'account_created_at', 'TEXT');
// Profile picture (src/modules/avatars.js): version of the file, and where it comes from
addColumn('players', 'avatar', 'TEXT');
addColumn('players', 'avatar_source', 'TEXT');
db.exec(`
CREATE UNIQUE INDEX IF NOT EXISTS idx_players_discord ON players (discord_id) WHERE discord_id IS NOT NULL;
-- Login sessions (Discord accounts). Only a hash of the session id is stored.
CREATE TABLE IF NOT EXISTS sessions (
  id_hash        TEXT PRIMARY KEY,
  discord_id     TEXT NOT NULL,
  discord_name   TEXT NOT NULL,
  discord_avatar TEXT,
  created_at     INTEGER NOT NULL,
  expires_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_discord ON sessions (discord_id);
CREATE TABLE IF NOT EXISTS verification_codes (
  code         TEXT PRIMARY KEY,
  discord_id   TEXT NOT NULL,
  discord_name TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);
`);

addColumn('sessions', 'last_seen', 'INTEGER');
// Small key/value store (e.g. date of the last Discord role sync)
db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT)');
// Roles given by hand by an admin (/manual-role): never removed by the automatic sync
db.exec(`CREATE TABLE IF NOT EXISTS manual_roles (
  discord_id TEXT NOT NULL,
  role_key   TEXT NOT NULL,
  added_by   TEXT,
  added_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (discord_id, role_key)
)`);
// Read from the Discord server (src/discord/perks.js): members who boost it (booster) or have the supporter role
// (supporter), with the date since when. Shown as badges on the player page.
db.exec(`CREATE TABLE IF NOT EXISTS discord_perks (
  discord_id TEXT NOT NULL,
  perk       TEXT NOT NULL,
  since      TEXT NOT NULL,
  PRIMARY KEY (discord_id, perk)
)`);
// Members who turned on the optional private messages of the bot (/dm): nobody by default
db.exec(`CREATE TABLE IF NOT EXISTS dm_optin (
  discord_id TEXT PRIMARY KEY,
  since      TEXT NOT NULL DEFAULT (datetime('now'))
)`);

db.transaction(() => {
  db.prepare('DELETE FROM country_regions').run();
  const ins = db.prepare('INSERT INTO country_regions (code, region) VALUES (?, ?)');
  COUNTRIES.forEach((c) => ins.run(c.code, c.region));
  db.prepare('DELETE FROM track_games').run();
  const insTrack = db.prepare('INSERT INTO track_games (track_id, game) VALUES (?, ?)');
  ALL_TRACKS.forEach((t) => insTrack.run(t.id, t.game));
})();

module.exports = { db, DB_PATH, addColumn };
