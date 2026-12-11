// Profile pictures of the players (optional, chosen on the account page):
//   - their Discord avatar (copied here, so visitors never load anything from Discord), refreshed at each login
//   - their MKCentral profile picture, refreshed with the MKCentral profile (every 7 days)
//   - or an image they upload
// Stored as uploads/avatars/<player id>.webp (256x256), served with ?v=<version>.
// players.avatar = version, players.avatar_source = 'upload', 'discord:<Discord avatar hash>' or 'mkc:<MKCentral URL>'
// (NULL = initial).
const fs = require('fs');
const path = require('path');
const paths = require('../config/paths');
const crypto = require('crypto');
const sharp = require('sharp');
const store = require('../db');

const DIR = path.join(paths.UPLOADS, 'avatars');
fs.mkdirSync(DIR, { recursive: true });
const SIZE = 256;
const MAX_BYTES = 8 * 1024 * 1024;
const db = store.db;

const file = (playerId) => path.join(DIR, `${Number(playerId)}.webp`);
const url = (p) => (p && p.avatar ? `/uploads/avatars/${p.id}.webp?v=${p.avatar}` : null);

// Any image (first frame of an animation) -> 256x256 webp, cropped to a square
async function save(playerId, buffer, source) {
  if (!buffer || !buffer.length) return { error: 'Please choose an image.' };
  if (buffer.length > MAX_BYTES) return { error: 'Image too large (max 8 MB).' };
  let out;
  try {
    out = await sharp(buffer, { limitInputPixels: 50e6, failOn: 'error' }).rotate()
      .resize(SIZE, SIZE, { fit: 'cover', position: 'attention' }).webp({ quality: 85 }).toBuffer();
  } catch {
    return { error: 'This file is not an image we can read (PNG, JPEG, WebP or GIF).' };
  }
  fs.writeFileSync(file(playerId), out);
  const version = crypto.createHash('sha1').update(out).digest('hex').slice(0, 10);
  db.prepare('UPDATE players SET avatar = ?, avatar_source = ? WHERE id = ?').run(version, source, playerId);
  return { ok: true, avatar: url({ id: playerId, avatar: version }) };
}

const discordCdn = (discordId, hash) => `https://cdn.discordapp.com/avatars/${discordId}/${hash}.png?size=${SIZE}`;
async function fromDiscord(playerId, discordId, hash) {
  if (!hash) return { error: 'Your Discord account has no avatar.' };
  return fetchImage(discordCdn(discordId, hash), `discord:${hash}`, playerId, 'Discord');
}

async function fetchImage(link, source, playerId, what) {
  try {
    const res = await fetch(link, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return save(playerId, Buffer.from(await res.arrayBuffer()), source);
  } catch (e) {
    console.warn(`[avatars] ${what} picture not fetched:`, e.message);
    return { error: `Could not get your ${what} picture, please try again.` };
  }
}

// MKCentral profile picture (src/modules/mkc.js)
async function fromMkc(playerId, discordId) {
  const mkc = require('./mkc').get(discordId);
  if (!mkc || !mkc.avatar) return { error: 'Your MKCentral profile has no picture.' };
  return fetchImage(mkc.avatar, `mkc:${mkc.avatar}`, playerId, 'MKCentral');
}
async function refreshMkc(discordId) {
  const p = db.prepare('SELECT id, avatar_source FROM players WHERE discord_id = ?').get(discordId);
  if (!p || !String(p.avatar_source || '').startsWith('mkc:')) return;
  const mkc = require('./mkc').get(discordId);
  if (!mkc || !mkc.avatar) return remove(p.id);
  if (p.avatar_source !== `mkc:${mkc.avatar}`) await fromMkc(p.id, discordId);
}

// At login: a player who uses their Discord avatar gets the new one when it changed
async function refreshDiscord(discordId, hash) {
  const p = db.prepare('SELECT id, avatar_source FROM players WHERE discord_id = ?').get(discordId);
  if (!p || !String(p.avatar_source || '').startsWith('discord:')) return;
  if (!hash) return remove(p.id);
  if (p.avatar_source !== `discord:${hash}`) await fromDiscord(p.id, discordId, hash);
}

function remove(playerId) {
  fs.unlink(file(playerId), () => {});
  db.prepare('UPDATE players SET avatar = NULL, avatar_source = NULL WHERE id = ?').run(playerId);
  return { ok: true };
}

module.exports = { save, fromDiscord, refreshDiscord, fromMkc, refreshMkc, remove, url, file };
