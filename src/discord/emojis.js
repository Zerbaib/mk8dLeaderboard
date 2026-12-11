// Badge emojis created by the bot, and the custom emojis of the server used in the messages
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const paths = require('../config/paths');
const store = require('../db');
const E = require('./embeds');
const { bot } = require('./bot');
const { getGuild } = require('./roles');

// Badge emojis (src/modules/badges.js): created from the badge files. With BADGE_EMOJIS=split (default), the cut ones the
// bot writes (TOTW_1 + TOTW_2) and the single one for the members (TOTW); with single, only the single ones.
// kv badge_emoji_<name> = "<emoji id>:<file version>" of each emoji the bot made: replaced when the file changes,
// removed when the badge doesn't use it any more (e.g. TOTW after switching to TOTW_1 + TOTW_2).
// Site logo emojis (drawn by scripts/assets/logo-emoji.js): the stopwatch :MK8DXTimes: and the "MK8DX Times" text cut
// into squares :MK8DXTimes_1: ... (full logo: the stopwatch then the text squares, no spaces)
const LOGO = { name: 'MK8DX Times logo', emoji: 'MK8DXTimes' };
function logoEmojis() {
  const dir = path.join(paths.IMG, 'emojis');
  const version = (file) => crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 8);
  const list = [];
  if (fs.existsSync(path.join(dir, 'logo.png'))) list.push({ name: LOGO.emoji, file: path.join(dir, 'logo.png') });
  for (let i = 1; fs.existsSync(path.join(dir, `logo-${i}.png`)); i++) list.push({ name: `${LOGO.emoji}_${i}`, file: path.join(dir, `logo-${i}.png`) });
  return list.map((e) => ({ ...e, version: version(e.file) }));
}
// Full logo to paste in a message (empty when the emojis are missing)
const logoText = () => logoEmojis().map((e) => `:${e.name}:`).join('');

async function ensureBadgeEmojis() {
  try {
    const guild = await getGuild();
    const list = [...(await guild.emojis.fetch()).values()];
    const badges = require('../modules/badges');
    const made = (name) => { const [id, version] = String(store.kvGet(`badge_emoji_${name}`) || '').split(':'); return { id, version }; };
    const isOurs = async (e, name) => e.id === made(name).id || (await e.fetchAuthor().catch(() => null))?.id === bot.client.user.id;
    const find = (name) => list.find((e) => e.name.toLowerCase() === name.toLowerCase());

    // Emojis the bot made that no badge uses now: removed first (frees their slots)
    const wanted = new Set([...badges.BADGES.flatMap((b) => badges.uploadedEmojis(b).map((e) => e.name.toLowerCase())),
      ...logoEmojis().map((e) => e.name.toLowerCase())]);
    for (const b of [...badges.BADGES, LOGO]) {
      for (const name of badges.emojiNames(b)) {
        if (wanted.has(name.toLowerCase())) continue;
        const e = find(name);
        if (e && (await isOurs(e, name))) {
          await e.delete(`MK8DX Times: ${b.name} badge emoji not used any more`);
          list.splice(list.indexOf(e), 1);
          console.log(`[discord] Emoji :${e.name}: removed (not used by the ${b.name} badge any more)`);
        }
        if (made(name).id) store.kvSet(`badge_emoji_${name}`, '');
      }
    }

    // The emojis the bot writes first (they matter most when the server runs out of slots), then the logo, then the
    // single badge ones
    const todo = [
      ...badges.BADGES.flatMap((b) => badges.emojis(b).map((e) => ({ b, ...e }))),
      ...logoEmojis().map((e) => ({ b: LOGO, ...e })),
      ...badges.BADGES.flatMap((b) => badges.uploadedEmojis(b).filter((e) => !badges.emojis(b).includes(e)).map((e) => ({ b, ...e }))),
    ];
    for (const { b, name, file, version } of todo) {
      try {
        const existing = find(name);
        if (existing) {
          if (!(await isOurs(existing, name))) continue; // someone else's emoji of that name: left alone
          if (existing.id === made(name).id && made(name).version === version) {
            // up to date: only the name is fixed (exact badge name, e.g. an old "mkc" becomes "MKC")
            if (existing.name !== name) {
              const old = existing.name;
              await existing.setName(name, `MK8DX Times: ${b.name} badge`);
              console.log(`[discord] Emoji :${old}: renamed :${name}:`);
            }
            continue;
          }
          await existing.delete(`MK8DX Times: new ${b.name} badge emoji`);
          list.splice(list.indexOf(existing), 1);
        }
        const emoji = await guild.emojis.create({ attachment: file, name, reason: `MK8DX Times: ${b.name} badge` });
        list.push(emoji);
        store.kvSet(`badge_emoji_${name}`, `${emoji.id}:${version}`);
        console.log(`[discord] Emoji :${name}: ${existing ? 'updated' : 'created'} for the ${b.name} badge`);
      } catch (e) {
        console.warn(`[discord] Emoji :${name}: not created (the bot needs "Manage Expressions" and a free emoji slot): ${e.message}`);
      }
    }
  } catch (e) {
    console.warn(`[discord] Badge emojis not created (the bot needs "Manage Expressions" and free emoji slots): ${e.message}`);
  }
}

// Custom emojis of the server used in the messages (blueShell, redShell, first, second, third, coin, 150, 200)
async function loadServerEmojis() {
  try {
    const guild = await getGuild();
    const list = await guild.emojis.fetch();
    E.setServerEmojis(new Map([...list.values()].filter((e) => e.available !== false).map((e) => [e.name.toLowerCase(), e.toString()])));
  } catch (e) {
    console.error('[discord] Could not read the server emojis:', e.message);
  }
}

module.exports = { loadServerEmojis, ensureBadgeEmojis, logoText };
