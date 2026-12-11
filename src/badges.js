// Player badges: shown under the name on the player page and in the /profil command.
//
// Look: a text tag (`tag` + `color`): slanted racing letters, white with an outline in the colour, drawn in CSS.
// public/badges/<id>.png is the same tag as a Discord emoji (named `emoji`, the exact name of the badge), made with
//   node scripts/badge-icon.js "<TAG>" "<#colour>" public/badges/<id>.png
// The bot uploads it to the server (and replaces it when the file changes).
//
// To add a badge: its entry below (order = display order) with `get` returning its data for a player, or null when
// the player doesn't have it, its emoji file, and its tooltip in BADGE_TITLES in public/render.js (English + French).
//
// Data a badge can return: { count, country, region, text, url, extra: { tag, text, url }, details }
//   count              shown as x2, x3... when above 1
//   country / region   code of the country / region shown before the count (translated on the site)
//   details            what the badge was won with, shown when hovering it on the site:
//                      [{ track_id, cc, at }] for the records, [{ n, track_id, cc, at }] for the contests (#n)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PUBLIC = path.join(__dirname, '..', 'public');
// Count + details of a list of records / contest wins (null when empty)
const some = (list, more = {}) => (list.length ? { count: list.length, ...more, details: list } : null);
const rec = (r) => ({ track_id: r.track_id, cc: r.cc, at: r.reviewed_at || r.at });

const BADGES = [
  {
    id: 'mkc', name: 'MKCentral', tag: 'MKC', color: '#246f4a', emoji: 'MKC', fallback: '🟢',
    // MKCentral profile of the linked Discord account (src/mkc.js)
    get: ({ mkc }) => (mkc ? {
      text: mkc.name,
      url: mkc.url,
      extra: mkc.team ? { tag: mkc.team.tag || '', text: mkc.team.name, url: mkc.team.url } : null,
    } : null),
  },
  // ----- Records (live: they follow the leaderboards, 150cc and 200cc together) -----
  {
    id: 'wr', name: 'World record holder', tag: 'WR', color: '#c99400', emoji: 'WR', fallback: '👑',
    get: ({ records }) => some(records.filter((r) => r.world_rank === 1).map(rec)),
  },
  {
    id: 'top10', name: 'Top 10 holder', tag: 'TOP 10', color: '#1f6fd1', emoji: 'TOP10', fallback: '🔟',
    get: ({ records }) => some(records.filter((r) => r.world_rank <= 10).map(rec)),
  },
  {
    id: 'rr', name: 'Regional record holder', tag: 'RR', color: '#7b3fc4', emoji: 'RR', fallback: '🗺️',
    get: ({ records, player }) => {
      if (player.region === 'other') return null;
      return some(records.filter((r) => r.region_rank === 1).map(rec), { region: player.region });
    },
  },
  {
    id: 'nr', name: 'National record holder', tag: 'NR', color: '#c8102e', emoji: 'NR', fallback: '🏠',
    get: ({ records, player }) => {
      return some(records.filter((r) => r.country_rank === 1).map(rec), { country: player.country });
    },
  },
  {
    // Held the world record on a track (record history) and lost it since
    id: 'exwr', name: 'Former world record holder', tag: 'EX-WR', color: '#6b7280', emoji: 'EX_WR', fallback: '🕰️',
    get: ({ records, heldWrs = [] }) => {
      const now = new Set(records.filter((r) => r.world_rank === 1).map((r) => `${r.track_id}:${r.cc}`));
      return some(heldWrs.filter((h) => !now.has(`${h.track_id}:${h.cc}`)).map(rec));
    },
  },
  // ----- Contests (given when the results are drawn, kept for good: src/events.js) -----
  {
    id: 'totw', name: 'Track of the Week winner', tag: 'TOTW', color: '#e8590c', emoji: 'TOTW', fallback: '🏁',
    get: ({ awards = {} }) => some(awards.totw || []),
  },
  {
    id: 'boc', name: 'Battle of Countries winner', tag: 'BOC', color: '#0f8b8d', emoji: 'BOC', fallback: '🌍',
    get: ({ awards = {} }) => some(awards.boc || []),
  },
  {
    id: 'progress', name: 'Biggest Progress winner', tag: 'PROGRESS', color: '#c2255c', emoji: 'PROGRESS', fallback: '📈',
    get: ({ awards = {} }) => some(awards.progress || []),
  },
];

const iconPath = (b) => `/badges/${b.id}.png`;
// Version of the emoji files: the bot replaces an emoji when its file changes
const versions = {};
for (const b of BADGES) {
  try { versions[b.id] = crypto.createHash('sha1').update(fs.readFileSync(path.join(PUBLIC, iconPath(b)))).digest('hex').slice(0, 8); } catch { versions[b.id] = '1'; }
}

// Badges of a player. ctx: { player, records, mkc, heldWrs, awards }
function forPlayer(ctx) {
  const out = [];
  for (const b of BADGES) {
    let data = null;
    try { data = b.get(ctx); } catch { data = null; }
    if (!data) continue;
    out.push({ id: b.id, name: b.name, tag: b.tag, color: b.color, icon: `${iconPath(b)}?v=${versions[b.id]}`, emoji: b.emoji, fallback: b.fallback, ...data });
  }
  return out;
}

// Emoji file on disk (Discord emoji, MKC role icon) and its version
const iconFile = (b) => path.join(PUBLIC, iconPath(b));
const iconVersion = (b) => versions[b.id];

module.exports = { BADGES, forPlayer, iconFile, iconVersion };
