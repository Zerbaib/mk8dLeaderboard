// Import of the current world records of every game of the site from https://mkwrs.com
// Used by `npm run import-wrs` and by the admin page (Bot tab).
const fs = require('fs');
const store = require('../db');
const webhook = require('./webhook');
const { BY_GAME } = require('../game/tracks');
const { OPEN_GAMES, GAME_BY_ID, DEFAULT_GAME } = require('../game/games');
const { COUNTRY_BY_CODE } = require('../game/countries');

const SITE = 'https://mkwrs.com/';
const CRAWL_DELAY = 20000; // between two pages, asked by the robots.txt of the site

// The page of each game: https://mkwrs.com/<id>/
//   sections   titles of the tables to read. The others are left out: the ranking of the site has one time per track, so
//              the "Glitch" table of Mario Kart 7 and the "Non-Shortcut" one of Mario Kart Wii are not mixed with it
//   ccs        engine classes listed on the page (Mario Kart 8 on Wii U: 150cc only there)
//   aliases    track names that differ from ours
const PAGES = {
  mkworld: { sections: ['Current World Records', 'DLC World Records'] },
  mk8dx: { sections: ['Mario Kart 8 Deluxe World Records'], ccs: [150, 200],
    aliases: { 'Tour Ninja Hideaway': 'Ninja Hideaway', 'Tour Merry Mountain': 'Merry Mountain', 'Tour Piranha Plant Cove': 'Piranha Plant Cove' } },
  mk8: { sections: ['Mario Kart 8 World Records', 'DLC World Records'] },
  mk7: { sections: ['Current World Records'], aliases: { 'N64 Koopa Troopa Beach': 'N64 Koopa Beach' } },
  mkds: { sections: ['Mario Kart DS World Records'], aliases: { 'Figure 8 Circuit': 'Figure-8 Circuit', 'Tick Tock Clock': 'Tick-Tock Clock' } },
  mkwii: { sections: ['Current World Records'], aliases: { "DK's Snowboard Cross": 'DK Summit', "N64 DK's J.Parkway": "N64 DK's Jungle Parkway" } },
};
const IMPORT_GAMES = OPEN_GAMES.map((g) => g.id).filter((id) => PAGES[id]);
const sourceOf = (game) => `${SITE}${game}/`;

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

// 1'33"628 -> 93628 ms
function parseWrTime(t) {
  const m = /^(\d+)'(\d\d)"(\d{3})$/.exec(t);
  return m ? Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number(m[3]) : null;
}

// A row of a record: time (with or without video), player, country, date. Between them, the layout of the older games has
// an empty cell (best lap, Mario Kart DS) or the Mii name (Mario Kart Wii). A time after an empty cell is a best lap: not read.
const ROW = new RegExp([
  /(?<!<td><\/td>\s*)<td>(?:<a href="([^"]+)"[^>]*>)?(\d+'\d\d"\d{3})(?:<\/a>)?(?:(?!<\/td>)[^])*<\/td>\s*(?:<td><\/td>\s*)?/,
  /<td>(?:<a href="[^"]*">)?([^<]*)(?:<\/a>)?<\/td>\s*(?:<td>[^<]*<\/td>\s*)?/,
  /<td><div class="center"><img alt="[^"]*" title="[^"]*" src="\.\.\/country-flags\/([A-Za-z_]+)\.png"><\/div><\/td>\s*/,
  /<td>([\d-]+)<\/td>/,
].map((r) => r.source).join(''), 'g');
// Tool-assisted times are never imported. mkwrs.com does not list any in the tables read: this is a second lock, on what is
// written next to the time (text, icon) and on the video link
const isTas = (cell) => /\bTAS\b|tool[- ]assisted/i.test(cell.replace(/(href|src)="[^"]*"/g, '')) || /href="[^"]*(mkwtas\.com|tasvideos\.org)/i.test(cell);
const TRACK_LINK = /display\.php\?track=([^"&]+)">([^<]+)<\/a>/g;

// { records, problems } of the page of a game
function parse(html, game = DEFAULT_GAME) {
  const { sections, ccs = [150], aliases = {} } = PAGES[game];
  const { tracks } = BY_GAME[game];
  const byName = Object.fromEntries(tracks.map((t) => [t.name.toLowerCase(), t]));
  const parts = html.split(/<h2>/).slice(1).map((part) => {
    const end = part.indexOf('</h2>');
    return { title: decode(part.slice(0, end)), body: part.slice(end) };
  });

  const records = [];
  const problems = [];
  for (const title of sections) {
    const section = parts.find((p) => p.title === title && /<table class ?= ?"wr">/.test(p.body));
    if (!section) throw new Error(`Table "${title}" not found on ${sourceOf(game)}: the page layout may have changed.`);
    // from the name of a track to the next one
    const names = [...section.body.matchAll(TRACK_LINK)];
    names.forEach((name, i) => {
      const siteName = decode(name[2]);
      const track = byName[(aliases[siteName] || siteName).toLowerCase()];
      if (!track) { problems.push(`Unknown track "${siteName}"`); return; }

      // Rows are listed 150cc first, then 200cc. Tied records repeat the same time on extra rows.
      let cc = 150;
      let prevTime = null;
      for (const m of section.body.slice(name.index, names[i + 1]?.index).matchAll(ROW)) {
        const [, video, rawTime, rawPlayer, rawCountry, date] = m;
        const timeMs = parseWrTime(rawTime);
        if (isTas(m[0].slice(0, m[0].indexOf('</td>')))) { problems.push(`${track.name}: tool-assisted time ${rawTime} left out`); continue; }
        if (prevTime !== null && timeMs !== prevTime) {
          if (!ccs.includes(200) || cc === 200) { problems.push(`${track.name}: unexpected time ${rawTime}`); continue; }
          cc = 200;
        }
        prevTime = timeMs;
        const country = rawCountry.toUpperCase();
        if (!COUNTRY_BY_CODE[country]) { problems.push(`${track.name} ${cc}cc: unknown country "${rawCountry}"`); continue; }
        records.push({
          track, cc, timeMs, player: decode(rawPlayer), country, date,
          proof: video || `${sourceOf(game)}display.php?track=${name[1]}${cc === 200 ? '&m=200' : ''}`,
        });
      }
    });
  }
  const read = new Set(records.map((r) => `${r.track.id}:${r.cc}`));
  for (const t of tracks) for (const cc of ccs) if (!read.has(`${t.id}:${cc}`)) problems.push(`${t.name} ${cc}cc: no record read`);
  return { records, problems };
}

const help = (game) => `The site may be down or may not accept requests from your server.
Alternative: open ${sourceOf(game)} in your browser, save the page (Ctrl+S, "Web page, HTML only"),
copy the file to the server, then run (same for the other games):
  npm run import-wrs -- --game ${game} --file ${game}.html`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One retry after the crawl delay
async function download(game, log, delay) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(sourceOf(game), {
        headers: { 'User-Agent': 'mk8dx-leaderboard-import' },
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) return await res.text();
      log(`Download failed: HTTP ${res.status} ${res.statusText}`);
    } catch (e) {
      log(`Download failed: ${e.cause?.code || e.message}`);
    }
    if (attempt === 1) {
      log(`Retrying in ${delay / 1000} s...`);
      await sleep(delay);
    }
  }
  throw Object.assign(new Error(`Could not download ${sourceOf(game)}`), { download: true });
}

// Adds the records of one game (all or none). toAnnounce: filled with the ones to post.
function addRecords(records, { dryRun, announce, log, toAnnounce }) {
  const exists = store.db.prepare(`SELECT 1 FROM submissions
    WHERE player_name = ? COLLATE NOCASE AND track_id = ? AND cc = ? AND time_ms = ? AND status = 'approved'`);
  const setDate = store.db.prepare('UPDATE submissions SET created_at = ?, reviewed_at = ? WHERE id = ?');
  let added = 0;
  let skipped = 0;
  const posts = [];
  store.db.transaction(() => {
    for (const r of records) {
      if (exists.get(r.player, r.track.id, r.cc, r.timeMs)) { skipped++; continue; }
      if (dryRun) {
        log(`  + ${r.track.name} ${r.cc}cc  ${store.formatTime(r.timeMs)}  ${r.player} (${r.country})  ${r.date}`);
        added++;
        continue;
      }
      const sub = store.createSubmission({
        player_name: r.player, country: r.country, track_id: r.track.id, cc: r.cc, time_ms: r.timeMs,
        proof_url: r.proof, proof_file: null, comment: `World record imported from mkwrs.com (set on ${r.date})`,
      });
      const { sub: approved, ranking } = store.approveSubmission(sub.id, 'mkwrs.com import');
      // An empty track is not announced: only records that beat or tie an existing time
      if (announce && ranking && ranking.rank === 1 && ranking.previousRecord) posts.push([approved, ranking]);
      const when = `${r.date} 12:00:00`;
      setDate.run(when, when, sub.id);
      added++;
    }
  })();
  toAnnounce.push(...posts);
  return { added, skipped };
}

/**
 * Imports the records, one page per game. A game that fails does not stop the others. Options:
 *  - games: ids of the games (default: all of them)
 *  - file: read a saved copy of the page instead of downloading it (one game only)
 *  - dryRun: only list what would be added
 *  - announce: post records that beat or tie an existing time on the records webhook
 *  - log: logging function
 *  - delay: pause between two pages, in ms
 * Returns { found, added, skipped, announced, failed } (failed: names of the games that could not be read).
 */
async function importWorldRecords({ games = IMPORT_GAMES, file = null, dryRun = false, announce = false, log = console.log, delay = CRAWL_DELAY } = {}) {
  const unknown = games.find((id) => !IMPORT_GAMES.includes(id));
  if (unknown !== undefined) throw new Error(`Unknown game "${unknown}". Games: ${IMPORT_GAMES.join(', ')}`);
  if (file && games.length !== 1) throw new Error('A saved page is for one game: add --game.');

  const total = { found: 0, added: 0, skipped: 0, announced: 0, failed: [] };
  const toAnnounce = [];
  let notDownloaded = null; // first game whose page could not be downloaded
  for (const [i, game] of games.entries()) {
    const { name } = GAME_BY_ID[game];
    if (i > 0) await sleep(delay);
    try {
      const { records, problems } = parse(file ? fs.readFileSync(file, 'utf8') : await download(game, log, delay), game);
      const per = (cc) => records.filter((r) => r.cc === cc).length;
      log(`${name}: ${records.length} records (${(PAGES[game].ccs || [150]).map((cc) => `${per(cc)} in ${cc}cc`).join(', ')}).`);
      problems.forEach((p) => log(`  ! ${p}`));
      const { added, skipped } = addRecords(records, { dryRun, announce, log, toAnnounce });
      log(`  ${added} ${dryRun ? 'would be added' : 'added'}, ${skipped} already present.`);
      total.found += records.length; total.added += added; total.skipped += skipped;
    } catch (e) {
      log(`${name}: failed. ${e.message}`);
      total.failed.push(name);
      if (e.download) notDownloaded ??= game;
    }
  }

  if (toAnnounce.length) {
    if (!webhook.isEnabled()) {
      log('Announcement skipped: DISCORD_RECORDS_WEBHOOK_URL is not set.');
    } else {
      log(`Announcing ${toAnnounce.length} new record(s) on the webhook (2 s apart)...`);
      await Promise.all(toAnnounce.map(([s, r]) => webhook.announceRecord(s, r)));
      total.announced = toAnnounce.length;
    }
  }
  if (notDownloaded) log(help(notDownloaded));
  if (total.failed.length === games.length) throw new Error(`No game could be read (${total.failed.join(', ')}).`);
  log(dryRun
    ? `Dry run: ${total.added} record(s) would be added, ${total.skipped} already present. Nothing was changed.`
    : `Done: ${total.added} record(s) added, ${total.skipped} already present.`);
  if (total.failed.length) log(`Not read: ${total.failed.join(', ')}.`);
  return total;
}

module.exports = { importWorldRecords, parse, IMPORT_GAMES };
