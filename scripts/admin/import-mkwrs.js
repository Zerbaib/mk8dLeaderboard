// Imports the current world records of every game of the site from https://mkwrs.com into the database.
//
//   npm run import-wrs                  fetch the page of each game and import
//   npm run import-wrs -- --dry-run     show what would be imported, change nothing
//   npm run import-wrs -- --game mk7    only this game (mkworld, mk8dx, mk8, mk7, mkds, mkwii)
//   npm run import-wrs -- --game mk7 --file page.html   use a saved copy of the page instead of downloading it
//   npm run import-wrs -- --announce    also post each new record on the records webhook
//                                       (only records that beat or tie a time already in the database)
//
// Safe to run again: a record already in the database (same player, track, class and time) is skipped.
// One page per game is downloaded, 20 s apart (the crawl delay asked by the site): about 2 minutes for all of them.
require('dotenv').config({ quiet: true });
const { importWorldRecords } = require('../../src/integrations/mkwrs');

const args = process.argv.slice(2);
const valueOf = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] || '' : null; };
const game = valueOf('--game');

importWorldRecords({
  ...(game !== null ? { games: [game] } : {}),
  file: valueOf('--file'),
  dryRun: args.includes('--dry-run'),
  announce: args.includes('--announce'),
}).catch((e) => { console.error(e.message); process.exit(1); });
