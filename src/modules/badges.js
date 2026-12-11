// Player badges: shown under the name on the player page and in the /profil command.
//
// Look: a text tag (`tag` + `color`): slanted racing letters, white with an outline in the colour, drawn in CSS.
// On Discord the tag is a server emoji, drawn by `node scripts/assets/badge-icon.js` into public/img/badges/ two ways:
//   split (default)       <id>-1.png, <id>-2.png...: the tag at the size of the text, cut into squares put side by
//                         side; emojis named <EMOJI>_1, <EMOJI>_2...
//   single                <id>.png: the whole tag in one square, long tags on two lines (`lines`); emoji <EMOJI>
// BADGE_EMOJIS=single|split chooses which ones the bot writes in its messages. It uploads both with split (the single
// one for the members), only the single ones with single, and replaces them when the files change.
//
// To add a badge: its entry below (order = display order) with `get` returning its data for a player, or null when
// the player doesn't have it, then `node scripts/assets/badge-icon.js <id>`, and its tooltip in BADGE_TITLES in
// public/js/shared/render/pages/player.js (English + French).
//
// Data a badge can return: { count, country, region, text, url, teams: [{ tag, text, url, modes }], details }
//   count              shown as x2, x3... when above 1
//   country / region   code of the country / region (in the hover bubble on the site, before the count in /profil)
//   text / teams       MKCentral name and teams (in the hover bubble on the site, as links in /profil)
//   details            what the badge was won with, shown when hovering it on the site:
//                      [{ track_id, cc, at }] for the records, [{ n, track_id, cc, at }] for the contests (#n),
//                      [{ at }] for the Discord ones (since when)
const fs = require('fs');
const path = require('path');
const paths = require('../config/paths');
const crypto = require('crypto');

const PUBLIC = paths.PUBLIC;
// Count + details of a list of records / contest wins (null when empty)
const some = (list, more = {}) => (list.length ? { count: list.length, ...more, details: list } : null);
const rec = (r) => ({ track_id: r.track_id, cc: r.cc, at: r.reviewed_at || r.at });

const BADGES = [
  {
    id: 'mkc', name: 'MKCentral', tag: 'MKC', color: '#246f4a', emoji: 'MKC', fallback: '🟢',
    // MKCentral profile of the linked Discord account (src/modules/mkc.js)
    get: ({ mkc }) => (mkc ? {
      text: mkc.name,
      url: mkc.url,
      teams: (mkc.teams || []).map((t) => ({ tag: t.tag || '', text: t.name, url: t.url, modes: t.modes || [] })),
    } : null),
  },
  // ----- Records (live: they follow the leaderboards, 150cc and 200cc together) -----
  {
    id: 'wr', name: 'World record holder', tag: 'WR', color: '#c99400', emoji: 'WR', fallback: '👑',
    get: ({ records }) => some(records.filter((r) => r.world_rank === 1).map(rec)),
  },
  {
    id: 'top10', name: 'Top 10 holder', tag: 'TOP 10', lines: 'TOP|10', color: '#1f6fd1', emoji: 'TOP10', fallback: '🔟',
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
    id: 'exwr', name: 'Former world record holder', tag: 'EX-WR', lines: 'EX|WR', color: '#6b7280', emoji: 'EX_WR', fallback: '🕰️',
    get: ({ records, heldWrs = [] }) => {
      const now = new Set(records.filter((r) => r.world_rank === 1).map((r) => `${r.track_id}:${r.cc}`));
      return some(heldWrs.filter((h) => !now.has(`${h.track_id}:${h.cc}`)).map(rec));
    },
  },
  // ----- Contests (given when the results are drawn, kept for good: src/modules/events.js) -----
  {
    id: 'totw', name: 'Track of the Week winner', tag: 'TOTW', lines: 'TO|TW', color: '#e8590c', emoji: 'TOTW', fallback: '🏁',
    get: ({ awards = {} }) => some(awards.totw || []),
  },
  {
    id: 'boc', name: 'Battle of Countries winner', tag: 'BOC', color: '#0f8b8d', emoji: 'BOC', fallback: '🌍',
    get: ({ awards = {} }) => some(awards.boc || []),
  },
  {
    id: 'progress', name: 'Biggest Progress winner', tag: 'PROGRESS', lines: 'PRO|GRESS', color: '#c2255c', emoji: 'PROGRESS', fallback: '📈',
    get: ({ awards = {} }) => some(awards.progress || []),
  },
  // ----- Discord server (read from the server: src/discord/perks.js) -----
  {
    // Boosts the Discord server (Discord's own "Server Booster" role)
    id: 'booster', name: 'Server Booster', tag: 'BOOST', color: '#d63fd0', emoji: 'BOOST', fallback: '💎',
    get: ({ perks = {} }) => (perks.booster ? { details: [{ at: perks.booster }] } : null),
  },
  {
    // Has the supporter role (given by the staff to the donors: src/discord/roles.js)
    id: 'supporter', name: 'Supporter', tag: 'SUPPORTER', lines: 'SUPP|ORTER', color: '#e8364f', emoji: 'SUPPORTER', fallback: '💖',
    get: ({ perks = {} }) => (perks.supporter ? { details: [{ at: perks.supporter }] } : null),
  },
];

const iconPath = (b) => `/img/badges/${b.id}.png`;
const hash = (file) => {
  try { return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 8); } catch { return '1'; }
};
// Version of the emoji files: the bot replaces an emoji when its file changes
const versions = {};
for (const b of BADGES) versions[b.id] = hash(path.join(PUBLIC, iconPath(b)));

// Discord emojis the bot writes for a badge: [{ name, file, version }], in the order they are written.
// split: the cut squares, always numbered (<EMOJI>_1, <EMOJI>_2...) so that <EMOJI> stays free for the single one.
const SPLIT = (process.env.BADGE_EMOJIS || 'split').toLowerCase() !== 'single';
const emojiCache = {};
const singleEmoji = (b) => ({ name: b.emoji, file: path.join(PUBLIC, iconPath(b)), version: versions[b.id] });
function emojis(b) {
  if (!b.emoji) return [];
  if (emojiCache[b.id]) return emojiCache[b.id];
  let list = [];
  if (SPLIT) {
    const files = [];
    for (let i = 1; fs.existsSync(path.join(paths.IMG, 'badges', `${b.id}-${i}.png`)); i++) files.push(path.join(paths.IMG, 'badges', `${b.id}-${i}.png`));
    list = files.map((file, i) => ({ name: `${b.emoji}_${i + 1}`, file, version: hash(file) }));
  }
  if (!list.length) list = [singleEmoji(b)];
  return (emojiCache[b.id] = list);
}
// Every emoji the bot uploads for a badge: the ones it writes, plus (split) the whole tag in one square named like the
// badge (:WR:, :TOTW:...), easy for the members to use in their own messages
function uploadedEmojis(b) {
  const list = emojis(b);
  return !b.emoji || list.some((e) => e.name === b.emoji) ? list : [...list, singleEmoji(b)];
}
// Every emoji name a badge may have used (both ways), to remove the ones the bot made that are not used any more
const emojiNames = (b) => (b.emoji ? [b.emoji, ...Array.from({ length: 9 }, (_, i) => `${b.emoji}_${i + 1}`)] : []);

// Roles given by hand (/manual-role) -> badge they give (the badge then shows even without the records / wins)
const BADGE_OF_ROLE = { wr: 'wr', formerWr: 'exwr', top10: 'top10', rr: 'rr', nr: 'nr', totw: 'totw', progress: 'progress', boc: 'boc' };

// Badges of a player. ctx: { player, records, mkc, heldWrs, awards, perks, manualRoles }
function forPlayer(ctx) {
  const out = [];
  const manual = new Set((ctx.manualRoles || []).map((k) => BADGE_OF_ROLE[k]).filter(Boolean));
  for (const b of BADGES) {
    let data = null;
    try { data = b.get(ctx); } catch { data = null; }
    // given by hand: the badge alone (no count), with the player's region / country for RR / NR
    if (!data && manual.has(b.id)) {
      data = { manual: true, ...(b.id === 'rr' && ctx.player.region !== 'other' ? { region: ctx.player.region } : {}),
        ...(b.id === 'nr' ? { country: ctx.player.country } : {}) };
    }
    if (!data) continue;
    out.push({ id: b.id, name: b.name, tag: b.tag, color: b.color, icon: `${iconPath(b)}?v=${versions[b.id]}`,
      emoji: b.emoji, emojis: emojis(b).map((e) => e.name), fallback: b.fallback, ...data });
  }
  return out;
}

// Whole-tag file on disk (MKC role icon) and its version
const iconFile = (b) => path.join(PUBLIC, iconPath(b));
const iconVersion = (b) => versions[b.id];

module.exports = { BADGES, BADGE_OF_ROLE, forPlayer, iconFile, iconVersion, emojis, uploadedEmojis, emojiNames };
