// World records of mkwrs.com: the page layout of each game (made up records), and the import of all the games.
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');
const { importWorldRecords, parse, IMPORT_GAMES } = require('../src/integrations/mkwrs');
const { OPEN_GAMES } = require('../src/game/games');

const time = (t, video = 'https://youtu.be/x') => `<td>${video ? `<a href="${video}" target="_blank">${t}</a>` : t} <img src="wheel.png"></td>`;
const who = (player, country, date, mii = '') => `
  <td><a href="profile.php?player=${player}">${player}</a></td>${mii}
  <td><div class="center"><img alt="x" title="x" src="../country-flags/${country}.png"></div></td>
  <td>${date}</td><td>12</td></tr>`;
const link = (name) => `<a href="display.php?track=${name.replace(/ /g, '+')}">${name.replace(/'/g, '&#039;')}</a>`;
const page = (...sections) => sections.map(([title, rows]) => `<h2>${title}</h2>\n<table class = "wr"><tr><th>Track</th></tr>${rows}</table>`).join('');

const simple = (name, t, ...rest) => `<tr><td>${link(name)}</td>${time(t)}${who(...rest)}`;
const PAGES = {
  mk8dx: page(['Mario Kart 8 Deluxe World Records', `<tr><td rowspan=2><table class= "track"><tr><td>${link('Water Park')}</td></tr></table>
    ${time("1'38\"000")}${who('Ann', 'FR', '2026-01-01')}<tr>${time("1'38\"000")}${who('Bea', 'JP', '2026-01-02')}
    <tr>${time("1'10\"000", '')}${who('Cid', 'US', '2026-01-03')}`]),
  mk8: page(['Mario Kart 8 World Records', simple('Water Park', "1'39\"000", 'Ann', 'FR', '2026-02-01')],
    ['DLC World Records', simple('Big Blue', "1'20\"000", 'Bea', 'JP', '2026-02-02')]),
  mk7: page(['Current World Records', simple('N64 Koopa Troopa Beach', "1'30\"000", 'Ann', 'FR', '2026-03-01')],
    ['Glitch World Records', simple('Wuhu Loop', "0'30\"000", 'Bea', 'JP', '2026-03-02')]),
  // best lap on a second row, after an empty cell
  mkds: page(['Mario Kart DS World Records', `<tr><td rowspan=2>${link('Figure 8 Circuit')}</td>${time("1'11\"000")}
    <td></td>${who('Ann', 'FR', '2026-04-01')}
    <tr>
    <td></td>
    ${time("0'23\"000")}${who('Bea', 'JP', '2026-04-02')}`]),
  // name of the Mii before the country
  mkwii: page(['Current World Records', `<tr><td>${link("DK's Snowboard Cross")}</td>${time("1'50\"000")}${who('Ann', 'FR', '2026-05-01', '<td>Mii&nbsp;A</td>')}
    <tr><td>${link("N64 DK's Jungle Parkway")}</td>${time("0'40\"000")}${who('Bea', 'JP', '2026-05-02', '<td></td>')}`],
  ['Non-Shortcut World Records', simple("N64 DK's Jungle Parkway", "2'20\"000", 'Cid', 'US', '2026-05-03')]),
  mkworld: page(['Current World Records', `${simple('Great ? Block Ruins', "1'40\"000", 'Ann', 'FR', '2026-06-01')}<tr>${time("1'40\"000")}${who('Bea', 'JP', '2026-06-02')}`],
    ['DLC World Records', simple('Desert Hills 2', "1'33\"000", 'Cid', 'US', '2026-06-03')]),
};
const read = (game) => parse(PAGES[game], game).records.map((r) => [r.track.id, r.cc, r.timeMs, r.player, r.country]);

test('every open game has a page to import', () => {
  assert.deepEqual([...IMPORT_GAMES].sort(), OPEN_GAMES.map((g) => g.id).sort());
});

test('the page of each game is read, on the tracks of that game', () => {
  assert.deepEqual(read('mk8dx'), [['water-park', 150, 98000, 'Ann', 'FR'], ['water-park', 150, 98000, 'Bea', 'JP'], ['water-park', 200, 70000, 'Cid', 'US']]);
  assert.deepEqual(read('mk8'), [['mk8-water-park', 150, 99000, 'Ann', 'FR'], ['mk8-big-blue', 150, 80000, 'Bea', 'JP']]);
  assert.deepEqual(read('mk7'), [['mk7-n64-koopa-beach', 150, 90000, 'Ann', 'FR']]);
  assert.deepEqual(read('mkds'), [['mkds-figure-8-circuit', 150, 71000, 'Ann', 'FR']]);
  assert.deepEqual(read('mkwii'), [['mkwii-dk-summit', 150, 110000, 'Ann', 'FR'], ['mkwii-n64-dks-jungle-parkway', 150, 40000, 'Bea', 'JP']]);
  assert.deepEqual(read('mkworld'), [['mkworld-great-block-ruins', 150, 100000, 'Ann', 'FR'], ['mkworld-great-block-ruins', 150, 100000, 'Bea', 'JP'],
    ['mkworld-desert-hills-2', 150, 93000, 'Cid', 'US']]);
});

test('a record without a video links to the page of its game', () => {
  assert.equal(parse(PAGES.mk8dx, 'mk8dx').records[2].proof, 'https://mkwrs.com/mk8dx/display.php?track=Water+Park&m=200');
});

test('unknown tracks, unexpected times and tracks without a record are reported', () => {
  const html = page(['Current World Records', `${simple('Toad Circuit', "1'18\"000", 'Ann', 'FR', '2026-01-01')}<tr>${time("1'19\"000")}${who('Bea', 'JP', '2026-01-01')}
    ${simple('Nowhere', "1'00\"000", 'Bea', 'JP', '2026-01-01')}`]);
  const { records, problems } = parse(html, 'mk7');
  assert.equal(records.length, 1);
  assert.ok(problems.includes('Unknown track "Nowhere"'));
  assert.ok(problems.includes('Toad Circuit: unexpected time 1\'19"000'));
  assert.ok(problems.includes('Daisy Hills 150cc: no record read'));
  assert.throws(() => parse('<h2>Other</h2>', 'mk7'), /layout may have changed/);
});

test('a tool-assisted time is left out, not a player or a video address that contains "tas"', () => {
  const row = (extra, href, player) => `<tr><td>${link('Toad Circuit')}</td><td><a href="${href}">1'18"000</a>${extra}</td>${who(player, 'FR', '2026-01-01')}`;
  const count = (...args) => parse(page(['Current World Records', row(...args)]), 'mk7').records.length;
  assert.equal(count(' <img src="x.png" title="TAS">', 'https://youtu.be/x', 'Ann'), 0);
  assert.equal(count(' (tool-assisted)', 'https://youtu.be/x', 'Ann'), 0);
  assert.equal(count('', 'https://mkwtas.com/x', 'Ann'), 0);
  assert.equal(count('', 'https://youtu.be/a-TAS-b', 'Tas'), 1);
});

test('all the games are imported; one that fails does not stop the others', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const game = String(url).split('/')[3];
    asked.push(String(url));
    return game === 'mk7' ? new Response('', { status: 503 }) : new Response(PAGES[game]);
  });
  const lines = [];
  const options = { delay: 0, log: (l) => lines.push(l) };
  const count = () => store.db.prepare('SELECT COUNT(*) AS n FROM submissions').get().n;

  const dry = await importWorldRecords({ ...options, dryRun: true });
  assert.equal(count(), 0);
  assert.equal(dry.added, 11);
  assert.deepEqual(dry.failed, ['Mario Kart 7']);
  assert.ok(asked.includes('https://mkwrs.com/mkworld/') && asked.includes('https://mkwrs.com/mkwii/'));

  assert.equal((await importWorldRecords(options)).added, 11);
  assert.equal(store.db.prepare("SELECT time_ms FROM submissions WHERE track_id = 'mkds-figure-8-circuit' AND status = 'approved'").get().time_ms, 71000);
  const again = await importWorldRecords(options);
  assert.deepEqual([again.added, again.skipped], [0, 11]);

  await assert.rejects(importWorldRecords({ ...options, games: ['mk7'] }), /No game could be read/);
  await assert.rejects(importWorldRecords({ ...options, games: ['smk'] }), /Unknown game/);
});
