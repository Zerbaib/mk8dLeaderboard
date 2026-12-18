// Test setup: a fresh SQLite database in a temp folder and no Discord / webhook / social settings,
// so nothing leaves the machine. Require this file before anything from src/.
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mk8dx-test-'));
process.env.DB_PATH = path.join(dir, 'leaderboard.db');
for (const k of Object.keys(process.env)) {
  if (/^(DISCORD_|X_|TWITTER_|REDDIT_|MKC_)/.test(k)) delete process.env[k];
}
process.env.RATE_LIMIT = '1000'; // many submissions from 127.0.0.1 in the route tests
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp folder */ } });

module.exports = { dir };
