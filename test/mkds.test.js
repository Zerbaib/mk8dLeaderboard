// Mario Kart DS at /mkds and /fr/mkds: its own tracks, characters, karts and times, in 150cc only.
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');
const events = require('../src/modules/events');
const PARTS = require('../src/game/parts');
const { trackPath } = require('../src/game/tracks');
const { createApp } = require('../src/app');

const TRACK = 'mkds-rainbow-road';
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

const PAGES = ['', '/tracks', '/track/figure-8-circuit/150cc', '/track/gcn-baby-park/150cc', '/players', '/player/alice', '/countries',
  '/regions', '/combos', '/activity', '/events', '/submit', '/account', '/private', '/points'];
for (const lang of ['', '/fr']) {
  for (const p of PAGES) {
    test(`GET ${lang}/mkds${p} is a Mario Kart DS page`, async () => {
      const res = await get(`${lang}/mkds${p}`);
      assert.equal(res.status, 200);
      const page = visible(await res.text());
      assert.match(page, /<title>[^<]*MKDS Times/);
      // (the badges are shared: their list names the tracks of every game, "Rainbow Road (MK8)")
      assert.ok(!/Mario Kart 8|MK8(?!(DX)?\))|Mario Kart Stadium|undefined/.test(page), 'no text of another game');
      assert.ok(!/200 ?cc|cc=200/.test(page), '150cc only');
      const links = [...page.matchAll(/<a[^>]* href="(\/[^"]*)"/g)].map((m) => m[1]);
      assert.deepEqual(links.filter((l) => !/^(\/fr)?\/mkds(\/|\?|$)/.test(l) && !/^(\/fr)?\/(terms|privacy|legal|events\/rules)(#|$)/.test(l)
        && !/^\/(auth|uploads|share)\//.test(l)), []);
    });
  }
}

test('Mario Kart DS has 32 tracks, no paid content', async () => {
  const meta = await json('/api/meta?game=mkds');
  assert.equal(meta.tracks.length, 32);
  assert.equal(new Set(meta.tracks.map((t) => t.id)).size, 32);
  assert.equal(meta.cups.length, 8);
  assert.ok(meta.tracks.every((t) => t.id === `mkds-${t.slug}` && !t.dlc && t.nameFr));
  // 5 laps on Baby Park in this game, 7 in the others
  assert.deepEqual(meta.tracks.filter((t) => t.laps !== 3).map((t) => [t.slug, t.laps]), [['gcn-baby-park', 5]]);
  assert.equal((await json('/api/meta')).tracks.find((t) => t.slug === 'gcn-baby-park').laps, 7);
});

test('a combo of Mario Kart DS is a character and a kart', async () => {
  const { parts } = await json('/api/meta?game=mkds');
  assert.deepEqual(Object.entries(parts).map(([k, l]) => [k, l.length]), [['character', 12], ['body', 36]]);
  assert.equal(new Set(PARTS.ALL.map((p) => p.id)).size, PARTS.ALL.length);
  assert.ok(!PARTS.inGame('c-mkds-mario', 'mk7') && !PARTS.inGame('c-mk7-mario', 'mkds') && !PARTS.inGame('c-mario', 'mkds'));
  const page = await text('/mkds/submit');
  assert.ok(page.includes('name="character"') && page.includes('name="body"'));
  assert.ok(!page.includes('name="tires"') && !page.includes('name="glider"'));
});

test('the image of a track is never the one of another track with the same name', async () => {
  const shared = Object.fromEntries((await json('/api/meta?game=mkds')).tracks.map((t) => [t.slug, t.sharedImage]));
  assert.equal(shared['rainbow-road'], 'ds-rainbow-road');
  assert.equal(shared['mario-circuit'], 'ds-mario-circuit');
  assert.equal(shared['n64-choco-mountain'], 'n64-choco-mountain');
});

test('no 200cc in Mario Kart DS', async () => {
  assert.equal((await get('/mkds/track/figure-8-circuit/200cc')).status, 404);
  assert.equal((await get('/mkds/track/figure-8-circuit')).headers.get('location'), '/mkds/track/figure-8-circuit/150cc');
  assert.ok((await text('/mkds/player/bob?cc=200')).includes('1:40.000'));
  assert.ok(events.createEvent({ type: 'track', trackId: TRACK, cc: 200, days: 5, prize: '10' }).error);
  assert.ok((await submit({ cc: '200' })).status === 400);
  const xml = await text('/sitemap.xml');
  assert.ok(xml.includes('/fr/mkds/track/figure-8-circuit/150cc</loc>') && !/\/mkds[^<]*200/.test(xml));
});

test('times are never mixed, the profile and badges are shared', async () => {
  assert.deepEqual((await json('/api/leaderboard/players?game=mkds')).map((r) => r.name), ['Bob', 'Alice']);
  assert.equal((await json('/api/stats?game=mkds')).approved, 2);
  assert.equal((await json('/api/stats?game=mk8')).approved, 1);
  const page = await text('/mkds/player/alice');
  assert.ok(page.includes('1:41.000') && !page.includes('1:39.000') && !page.includes('1:38.000'));
  // From a 200cc page, the link to Mario Kart DS has no class
  assert.match(await text('/player/bob?cc=200'), /<a href="\/mkds\/player\/bob" class="" title="1 time"><span class="seg-long">Mario Kart DS</);
  const id = store.db.prepare("SELECT id FROM players WHERE name = 'Alice'").get().id;
  const badges = (game) => store.playerProfile(id, game).badges.map((b) => b.id);
  assert.deepEqual(badges('mkds'), badges('mk8dx'));
});

function submit(fields) {
  const form = new FormData();
  const all = { player_name: 'Newbie', country: 'FR', track_id: TRACK, cc: '150', time: '1:45.000', proof_url: 'https://example.com/proof', accept_terms: 'on', ...fields };
  for (const [k, v] of Object.entries(all)) form.append(k, v);
  return fetch(`${base}/api/submissions`, { method: 'POST', body: form });
}
test('a time is sent with a character and a kart of Mario Kart DS only', async () => {
  const combo = { character: 'c-mkds-dry-bones', body: 'b-mkds-dry-bomber' };
  assert.equal((await submit({ character: combo.character })).status, 400);
  assert.equal((await submit({ ...combo, body: 'b-mk7-b-dasher' })).status, 400);
  assert.equal((await submit({ ...combo, tires: 't-standard', glider: 'g-super-glider' })).status, 400);
  assert.equal((await submit({ ...combo, track_id: 'mk7-rainbow-road' })).status, 400);
  const res = await submit(combo);
  assert.ok(res.ok);
  const sub = store.getSubmission((await res.json()).id);
  assert.deepEqual([sub.character, sub.body, sub.tires, sub.glider], [combo.character, combo.body, null, null]);
  assert.equal(trackPath(sub.track_id, 150), '/mkds/track/rainbow-road/150cc');
  // The other games still need their 4 parts
  assert.equal((await submit({ track_id: 'rainbow-road', character: 'c-mario', body: 'b-standard-kart' })).status, 400);
});

test('Baby Park takes 5 laps', async () => {
  const laps = { track_id: 'mkds-gcn-baby-park', time: '0:50.000', lap1: '10.000', lap2: '10.000', lap3: '10.000', lap4: '10.000' };
  assert.equal((await submit(laps)).status, 400);
  assert.ok((await submit({ ...laps, lap5: '10.000' })).ok);
});

test('the combo is shown on the combos and track pages, and set only once', async () => {
  const id = approved('Carol', TRACK, 99000);
  store.db.prepare("UPDATE players SET discord_id = '42' WHERE name = 'Carol'").run();
  const combo = { character: 'c-mkds-r-o-b', body: 'b-mkds-rob-bls', tires: null, glider: null };
  assert.ok(store.setSubmissionCombo('42', id, { ...combo, body: null }).error);
  assert.ok(store.setSubmissionCombo('42', id, combo).ok);
  assert.equal(store.setSubmissionCombo('42', id, { ...combo, body: 'b-mkds-egg-1' }).status, 409);
  for (const p of ['/fr/mkds/combos', '/fr/mkds/track/rainbow-road/150cc']) {
    const page = visible(await text(p));
    assert.ok(page.includes('R.O.B. Mobile') && page.includes('Kart'), p);
    assert.ok(!/Carrosserie|Roues|Aile|undefined|null/.test(page), p);
  }
});

test('the admin page edits a combo without tires nor glider', () => {
  const { editSub } = require('../src/db/adminTools');
  const id = approved('Dave', TRACK, 104000);
  assert.ok(editSub(id, { character: 'c-mkds-toad', body: '', tires: '', glider: '' }, 'test').error);
  assert.deepEqual(editSub(id, { character: 'c-mkds-toad', body: 'b-mkds-mushmellow', tires: '', glider: '' }, 'test').changes, ['character', 'body']);
});
