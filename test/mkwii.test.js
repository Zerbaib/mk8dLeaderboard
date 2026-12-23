// Mario Kart Wii at /mkwii and /fr/mkwii: its own tracks, characters, vehicles and times, in 150cc only.
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');
const events = require('../src/modules/events');
const PARTS = require('../src/game/parts');
const { trackPath } = require('../src/game/tracks');
const { createApp } = require('../src/app');

const TRACK = 'mkwii-rainbow-road';
let server;
let base;

function approved(name, track, time, cc = 150) {
  const sub = store.createSubmission({ player_name: name, country: 'FR', track_id: track, cc, time_ms: time,
    proof_url: 'https://example.com/a', proof_file: null, comment: null });
  store.approveSubmission(sub.id, 'test');
  return sub.id;
}
test.before(async () => {
  approved('Alice', 'rainbow-road', 98000);
  approved('Alice', 'mk8-rainbow-road', 99000);
  approved('Alice', TRACK, 101000);
  approved('Bob', TRACK, 100000);
  approved('Bob', 'rainbow-road', 80000, 200);
  const app = await createApp();
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));

const get = (path) => fetch(base + path, { redirect: 'manual' });
const text = async (path) => (await get(path)).text();
const json = async (path) => (await get(path)).json();
const visible = (html) => html.replace(/<script[^>]*>.*?<\/script>/gs, '').replace(/<nav class="seg game-seg".*?<\/nav>/s, '');

const PAGES = ['', '/tracks', '/track/luigi-circuit/150cc', '/track/n64-bowsers-castle/150cc', '/players', '/player/alice', '/countries',
  '/regions', '/combos', '/activity', '/events', '/submit', '/account', '/private', '/points'];
for (const lang of ['', '/fr']) {
  for (const p of PAGES) {
    test(`GET ${lang}/mkwii${p} is a Mario Kart Wii page`, async () => {
      const res = await get(`${lang}/mkwii${p}`);
      assert.equal(res.status, 200);
      const page = visible(await res.text());
      assert.match(page, /<title>[^<]*MKWii Times/);
      // (the badges are shared: their list names the tracks of every game, "Rainbow Road (MK8)")
      assert.ok(!/Mario Kart 8|MK8(?!(DX)?\))|Mario Kart Stadium|undefined/.test(page), 'no text of another game');
      assert.ok(!/200 ?cc|cc=200/.test(page), '150cc only');
      const links = [...page.matchAll(/<a[^>]* href="(\/[^"]*)"/g)].map((m) => m[1]);
      assert.deepEqual(links.filter((l) => !/^(\/fr)?\/mkwii(\/|\?|$)/.test(l) && !/^(\/fr)?\/(terms|privacy|legal|events\/rules)(#|$)/.test(l)
        && !/^\/(auth|uploads|share)\//.test(l)), []);
    });
  }
}

test('Mario Kart Wii has 32 tracks of 3 laps, no paid content', async () => {
  const meta = await json('/api/meta?game=mkwii');
  assert.equal(meta.tracks.length, 32);
  assert.equal(new Set(meta.tracks.map((t) => t.id)).size, 32);
  assert.equal(meta.cups.length, 8);
  assert.ok(meta.tracks.every((t) => t.id === `mkwii-${t.slug}` && !t.dlc && t.nameFr && t.laps === 3));
  // The image used while a track has none of its own is the one of the same track
  const shared = Object.fromEntries(meta.tracks.map((t) => [t.slug, t.sharedImage]));
  assert.equal(shared['rainbow-road'], 'wii-rainbow-road');
  assert.equal(shared['ds-peach-gardens'], 'ds-peach-gardens');
});

test('a combo of Mario Kart Wii is a character and a kart or bike', async () => {
  const { parts } = await json('/api/meta?game=mkwii');
  assert.deepEqual(Object.entries(parts).map(([k, l]) => [k, l.length]), [['character', 25], ['body', 36]]);
  for (const size of ['S', 'M', 'L']) {
    assert.equal(parts.character.filter((p) => p.size === size).length, 8);
    assert.equal(parts.body.filter((p) => p.size === size).length, 12);
  }
  assert.equal(new Set(PARTS.ALL.map((p) => p.id)).size, PARTS.ALL.length);
  assert.ok(!PARTS.inGame('c-mkwii-mario', 'mkds') && !PARTS.inGame('c-mkds-mario', 'mkwii') && !PARTS.inGame('c-mario', 'mkwii'));
  const page = await text('/fr/mkwii/submit');
  assert.ok(page.includes('name="character"') && page.includes('name="body"') && page.includes('Le personnage et le véhicule'));
  assert.ok(!page.includes('name="tires"') && !page.includes('name="glider"'));
  assert.ok((await text('/fr/mkds/submit')).includes('Le personnage et le kart'));
});

test('no 200cc in Mario Kart Wii', async () => {
  assert.equal((await get('/mkwii/track/luigi-circuit/200cc')).status, 404);
  assert.equal((await get('/mkwii/track/luigi-circuit')).headers.get('location'), '/mkwii/track/luigi-circuit/150cc');
  assert.ok((await text('/mkwii/player/bob?cc=200')).includes('1:40.000'));
  assert.ok(events.createEvent({ type: 'track', trackId: TRACK, cc: 200, days: 5, prize: '10' }).error);
  assert.equal((await submit({ cc: '200' })).status, 400);
  const xml = await text('/sitemap.xml');
  assert.ok(xml.includes('/fr/mkwii/track/luigi-circuit/150cc</loc>') && !/\/mkwii[^<]*200/.test(xml));
});

test('times are never mixed, the profile and badges are shared', async () => {
  assert.deepEqual((await json('/api/leaderboard/players?game=mkwii')).map((r) => r.name), ['Bob', 'Alice']);
  assert.equal((await json('/api/stats?game=mkwii')).approved, 2);
  assert.equal((await json('/api/stats?game=mk8')).approved, 1);
  const page = await text('/mkwii/player/alice');
  assert.ok(page.includes('1:41.000') && !page.includes('1:39.000') && !page.includes('1:38.000'));
  assert.match(await text('/player/bob?cc=200'), /<a href="\/mkwii\/player\/bob" class="" title="1 time"><span class="seg-long">Mario Kart Wii</);
  const id = store.db.prepare("SELECT id FROM players WHERE name = 'Alice'").get().id;
  const badges = (game) => store.playerProfile(id, game).badges.map((b) => b.id);
  assert.deepEqual(badges('mkwii'), badges('mk8dx'));
});

function submit(fields) {
  const form = new FormData();
  const all = { player_name: 'Newbie', country: 'FR', track_id: TRACK, cc: '150', time: '1:45.000', proof_url: 'https://example.com/proof', accept_terms: 'on', ...fields };
  for (const [k, v] of Object.entries(all)) form.append(k, v);
  return fetch(`${base}/api/submissions`, { method: 'POST', body: form });
}
test('a time is sent with a character and a vehicle of its size', async () => {
  const combo = { character: 'c-mkwii-funky-kong', body: 'b-mkwii-flame-runner' };
  assert.equal((await submit({ character: combo.character })).status, 400);
  assert.equal((await submit({ ...combo, body: 'b-mkds-b-dasher' })).status, 400);
  assert.equal((await submit({ ...combo, tires: 't-standard', glider: 'g-super-glider' })).status, 400);
  assert.equal((await submit({ ...combo, track_id: 'mkds-rainbow-road' })).status, 400);
  const wrong = await submit({ ...combo, body: 'b-mkwii-mach-bike' });
  assert.equal(wrong.status, 400);
  assert.equal((await wrong.json()).error, 'Funky Kong cannot drive this vehicle: Mach Bike.');
  const res = await submit(combo);
  assert.ok(res.ok);
  const sub = store.getSubmission((await res.json()).id);
  assert.deepEqual([sub.character, sub.body, sub.tires, sub.glider], [combo.character, combo.body, null, null]);
  assert.equal(trackPath(sub.track_id, 150), '/mkwii/track/rainbow-road/150cc');
  // A Mii can be of any size
  for (const body of ['b-mkwii-bullet-bike', 'b-mkwii-mach-bike', 'b-mkwii-spear']) assert.equal(PARTS.sizeError({ character: 'c-mkwii-mii', body }), null);
});

test('the combo is shown on the combos and track pages, and set only once', async () => {
  const id = approved('Carol', TRACK, 99000);
  store.db.prepare("UPDATE players SET discord_id = '42' WHERE name = 'Carol'").run();
  const combo = { character: 'c-mkwii-daisy', body: 'b-mkwii-mach-bike', tires: null, glider: null };
  assert.ok(store.setSubmissionCombo('42', id, { ...combo, body: null }).error);
  assert.ok(store.setSubmissionCombo('42', id, { ...combo, body: 'b-mkwii-spear' }).error);
  assert.ok(store.setSubmissionCombo('42', id, combo).ok);
  assert.equal(store.setSubmissionCombo('42', id, { ...combo, body: 'b-mkwii-wild-wing' }).status, 409);
  for (const p of ['/fr/mkwii/combos', '/fr/mkwii/track/rainbow-road/150cc']) {
    const page = visible(await text(p));
    assert.ok(page.includes('Moto Mach') && page.includes('Véhicule'), p);
    assert.ok(!/Carrosserie|Roues|Aile|undefined|null/.test(page), p);
  }
});

test('the admin page edits a combo without tires nor glider, of one size', () => {
  const { editSub } = require('../src/db/adminTools');
  const id = approved('Dave', TRACK, 104000);
  assert.ok(editSub(id, { character: 'c-mkwii-toad', body: '', tires: '', glider: '' }, 'test').error);
  assert.ok(editSub(id, { character: 'c-mkwii-toad', body: 'b-mkwii-spear', tires: '', glider: '' }, 'test').error);
  assert.deepEqual(editSub(id, { character: 'c-mkwii-toad', body: 'b-mkwii-bullet-bike', tires: '', glider: '' }, 'test').changes, ['character', 'body']);
});
