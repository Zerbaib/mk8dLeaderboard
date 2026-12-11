// Player badges: small icons shown under the name on the player page and in the /profil command.
//
// To add a badge:
//   1. its look: either a text tag (`tag` + `color`: white tag, coloured outline and letters, drawn in CSS) or an image
//      icon; in both cases public/badges/<id>.png is the Discord emoji (128x128; for a text tag:
//      node scripts/badge-icon.js <TAG> "<#colour>" public/badges/<id>.png)
//   2. add it to BADGES below (order = display order)
//   3. give it a test in `get` that returns its text/link for a player, or null when the player doesn't have it
//   4. add its tooltip in BADGE_TITLES in public/render.js (English + French)
// The bot creates the server emoji `emoji` from the icon if the server doesn't have it (Discord messages).
const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '..', 'public');

const BADGES = [
  {
    id: 'mkc',
    name: 'MKCentral',
    tag: 'MKC',              // text tag drawn on the site
    color: '#246f4a',        // MKCentral green
    icon: '/badges/mkc.png', // Discord emoji (same look)
    emoji: 'mkc',            // server emoji used in Discord messages
    fallback: '🟢',          // when the server has no such emoji
    // MKCentral profile of the linked Discord account (src/mkc.js)
    get: ({ mkc }) => (mkc ? {
      text: mkc.name,
      url: mkc.url,
      extra: mkc.team ? { tag: mkc.team.tag || '', text: mkc.team.name, url: mkc.team.url } : null,
    } : null),
  },
];

// Version of the icon files, so browsers fetch a new icon when it changes
const versions = {};
for (const b of BADGES) {
  try { versions[b.id] = require('crypto').createHash('sha1').update(fs.readFileSync(path.join(PUBLIC, b.icon))).digest('hex').slice(0, 8); } catch { versions[b.id] = '1'; }
}

// Badges of a player: [{ id, name, icon, emoji, fallback, text?, url?, extra? }]
// ctx: { player, records, mkc }
function forPlayer(ctx) {
  const out = [];
  for (const b of BADGES) {
    let data = null;
    try { data = b.get(ctx); } catch { data = null; }
    if (!data) continue;
    out.push({ id: b.id, name: b.name, tag: b.tag || null, color: b.color || null, icon: `${b.icon}?v=${versions[b.id]}`, emoji: b.emoji, fallback: b.fallback, ...data });
  }
  return out;
}

// Icon file on disk (to create the Discord emoji)
const iconFile = (b) => path.join(PUBLIC, b.icon);

// Version (hash) of a badge's icon file: the bot replaces its emoji / role icon when it changes
const iconVersion = (b) => versions[b.id];

module.exports = { BADGES, forPlayer, iconFile, iconVersion };
