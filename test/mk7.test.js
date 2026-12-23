// Mario Kart 7 (3DS) at /mk7 and /fr/mk7: its own tracks, parts and times, in 150cc only.
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');
const events = require('../src/modules/events');
const PARTS = require('../src/game/parts');
const { trackPath } = require('../src/game/tracks');
const { createApp } = require('../src/app');

const TRACK = 'mk7-rainbow-road';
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

const PAGES = ['', '/tracks', '/track/toad-circuit/150cc', '/track/wii-koopa-cape/150cc', '/players', '/player/alice', '/countries',
  '/regions', '/combos', '/activity', '/events', '/submit', '/account', '/private', '/points'];
for (const lang of ['', '/fr']) {
  for (const p of PAGES) {
    test(`GET ${lang}/mk7${p} is a Mario Kart 7 page`, async () => {
      const res = await get(`${lang}/mk7${p}`);
      assert.equal(res.status, 200);
      const page = visible(await res.text());
      assert.match(page, /<title>[^<]*MK7 Times/);
      // (the badges are shared: their list names the tracks of every game, "Rainbow Road (MK8)")
      assert.ok(!/Mario Kart 8|MK8(?!(DX)?\))|Mario Kart Stadium|undefined/.test(page), 'no text of another game');
      assert.ok(!/200 ?cc|cc=200/.test(page), '150cc only');
      const links = [...page.matchAll(/<a[^>]* href="(\/[^"]*)"/g)].map((m) => m[1]);
      assert.deepEqual(links.filter((l) => !/^(\/fr)?\/mk7(\/|\?|$)/.test(l) && !/^(\/fr)?\/(terms|privacy|legal|events\/rules)(#|$)/.test(l)
        && !/^\/(auth|uploads|share)\//.test(l)), []);
    });
  }
}

test('Mario Kart 7 has 32 tracks, no paid content', async () => {
  const meta = await json('/api/meta?game=mk7');
  assert.equal(meta.tracks.length, 32);
  assert.equal(new Set(meta.tracks.map((t) => t.id)).size, 32);
  assert.equal(meta.cups.length, 8);
  assert.ok(meta.tracks.every((t) => t.id === `mk7-${t.slug}` && !t.dlc && t.nameFr));
  assert.ok(meta.games.find((g) => g.id === 'mk7').url === '/mk7');
});

test('Mario Kart 7 has its own characters and parts', async () => {
  const { parts } = await json('/api/meta?game=mk7');
  assert.deepEqual(Object.values(parts).map((l) => l.length), [17, 17, 10, 7]);
  assert.ok(parts.character.some((p) => p.name === 'Honey Queen'));
  assert.equal(new Set(PARTS.ALL.map((p) => p.id)).size, PARTS.ALL.length);
  assert.ok(PARTS.inGame('c-mk7-mario', 'mk7') && !PARTS.inGame('c-mario', 'mk7'));
  assert.ok(!PARTS.inGame('c-mk7-mario', 'mk8dx') && !PARTS.inGame('c-mk7-mario', 'mk8'));
  // The admin page (at the root) can edit the combo of a Mario Kart 7 time
  assert.equal((await json('/api/meta')).otherParts.mk7.character.length, 17);
});

test('the image of a track is never the one of another track with the same name', async () => {
  const shared = Object.fromEntries((await json('/api/meta?game=mk7')).tracks.map((t) => [t.slug, t.sharedImage]));
  assert.equal(shared['rainbow-road'], '3ds-rainbow-road');
  assert.equal(shared['mario-circuit'], '3ds-mario-circuit');
  assert.equal(shared['wii-koopa-cape'], 'wii-koopa-cape');
});

test('no 200cc in Mario Kart 7', async () => {
  assert.equal((await get('/mk7/track/toad-circuit/200cc')).status, 404);
  assert.equal((await get('/mk7/track/toad-circuit')).headers.get('location'), '/mk7/track/toad-circuit/150cc');
  assert.ok((await text('/mk7/player/bob?cc=200')).includes('1:40.000'));
  assert.ok(events.createEvent({ type: 'track', trackId: TRACK, cc: 200, days: 5, prize: '10' }).error);
  assert.ok((await submit({ cc: '200' })).status === 400);
  const xml = await text('/sitemap.xml');
  assert.ok(xml.includes('/fr/mk7/track/toad-circuit/150cc</loc>') && !/\/mk7[^<]*200/.test(xml));
});

test('times are never mixed, the profile and badges are shared', async () => {
  assert.deepEqual((await json('/api/leaderboard/players?game=mk7')).map((r) => r.name), ['Bob', 'Alice']);
  assert.equal((await json('/api/stats?game=mk7')).approved, 2);
  assert.equal((await json('/api/stats?game=mk8')).approved, 1);
  const page = await text('/mk7/player/alice');
  assert.ok(page.includes('1:41.000') && !page.includes('1:39.000') && !page.includes('1:38.000'));
  // From a 200cc page, the link to Mario Kart 7 has no class
  assert.match(await text('/player/bob?cc=200'), /<a href="\/mk7\/player\/bob" class="" title="1 time"><span class="seg-long">Mario Kart 7</);
  const id = store.db.prepare("SELECT id FROM players WHERE name = 'Alice'").get().id;
  const badges = (game) => store.playerProfile(id, game).badges.map((b) => b.id);
  assert.deepEqual(badges('mk7'), badges('mk8dx'));
});

function submit(fields) {
  const form = new FormData();
  const all = { player_name: 'Newbie', country: 'FR', track_id: TRACK, cc: '150', time: '1:45.000', proof_url: 'https://example.com/proof', accept_terms: 'on', ...fields };
  for (const [k, v] of Object.entries(all)) form.append(k, v);
  return fetch(`${base}/api/submissions`, { method: 'POST', body: form });
}
test('a time is sent with the parts of Mario Kart 7 only', async () => {
  const { parts } = await json('/api/meta?game=mk7');
  const combo = Object.fromEntries(Object.entries(parts).map(([k, list]) => [k, list[0].id]));
  assert.equal((await submit({ ...combo, character: 'c-mario' })).status, 400);
  assert.equal((await submit({ ...combo, track_id: 'rainbow-road' })).status, 400);
  const res = await submit(combo);
  assert.ok(res.ok);
  const sub = store.getSubmission((await res.json()).id);
  assert.equal(sub.character, 'c-mk7-mario');
  assert.equal(trackPath(sub.track_id, 150), '/mk7/track/rainbow-road/150cc');
});
