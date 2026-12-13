// Errors and warnings of the site (console.error / console.warn), kept in a small file next to the database so they
// survive the restarts: shown on the admin page (Server tab) without journalctl. Never blocks or throws.
const fs = require('fs');
const path = require('path');
const util = require('util');

const DB_PATH = process.env.DB_PATH || path.join(require('../config/paths').DATA, 'leaderboard.db');
const FILE = path.join(path.dirname(DB_PATH), 'errors.jsonl');
const KEEP = 300; // lines kept when the file is trimmed (at start and every 100 new lines)
let added = 0;

function trim() {
  try {
    const lines = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean);
    if (lines.length > KEEP) fs.writeFileSync(FILE, `${lines.slice(-KEEP).join('\n')}\n`);
  } catch { /* no file yet */ }
}

function write(level, args) {
  try {
    const msg = util.format(...args).slice(0, 4000);
    fs.appendFileSync(FILE, `${JSON.stringify({ at: new Date().toISOString(), level, msg })}\n`);
    if (++added % 100 === 0) trim();
  } catch { /* disk full, read-only...: the message is still printed */ }
}

// Called once, first thing at start
function install() {
  trim();
  for (const level of ['error', 'warn']) {
    const original = console[level].bind(console);
    console[level] = (...args) => { original(...args); write(level, args); };
  }
}

// Newest first
function list(limit = 200) {
  try {
    return fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).slice(-limit).reverse()
      .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

function clear() {
  try { fs.writeFileSync(FILE, ''); } catch { /* nothing */ }
}

module.exports = { install, list, clear, FILE };
