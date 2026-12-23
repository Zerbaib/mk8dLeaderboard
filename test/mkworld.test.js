// Mario Kart World at /mkworld and /fr/mkworld: its own tracks, characters, vehicles and times, in 150cc only.
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');
const events = require('../src/modules/events');
const PARTS = require('../src/game/parts');
const SOURCES = require('../src/game/trackImageSources');
const { trackPath } = require('../src/game/tracks');
const { createApp } = require('../src/app');

const TRACK = 'mkworld-rainbow-road';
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
  approved('Alice', 'mkwii-rainbow-road', 99000);
  approved('Alice', TRACK, 241000);
  approved('Bob', TRACK, 240000);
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

const PAGES = ['', '/tracks', '/track/mario-bros-circuit/150cc', '/track/salty-salty-speedway-2/150cc', '/players', '/player/alice', '/countries',
  '/regions', '/combos', '/activity', '/events', '/submit', '/account', '/private', '/points'];
for (const lang of ['', '/fr']) {
  for (const p of PAGES) {
    test(`GET ${lang}/mkworld${p} is a Mario Kart World page`, async () => {
      const res = await get(`${lang}/mkworld${p}`);
      assert.equal(res.status, 200);
      const page = visible(await res.text());
      assert.match(page, /<title>[^<]*MKWorld Times/);
      // (the badges are shared: their list names the tracks of every game, "Rainbow Road (MK8)")
      assert.ok(!/Mario Kart 8|MK8(?!(DX)?\))|Mario Kart Stadium|undefined|DLC/.test(page), 'no text of another game');
      assert.ok(!/200 ?cc|cc=200/.test(page), '150cc only');
      const links = [...page.matchAll(/<a[^>]* href="(\/[^"]*)"/g)].map((m) => m[1]);
      assert.deepEqual(links.filter((l) => !/^(\/fr)?\/mkworld(\/|\?|$)/.test(l) && !/^(\/fr)?\/(terms|privacy|legal|events\/rules)(#|$)/.test(l)
        && !/^\/(auth|uploads|share)\//.test(l)), []);
    });
  }
}

test('Mario Kart World has the 48 tracks of its time trials, with their laps or sections', async () => {
  const meta = await json('/api/meta?game=mkworld');
  assert.equal(meta.tracks.length, 48);
  assert.equal(new Set(meta.tracks.map((t) => t.id)).size, 48);
  assert.equal(meta.cups.length, 10);
  assert.ok(meta.tracks.every((t) => t.id === `mkworld-${t.slug}` && !t.dlc && t.nameFr && SOURCES[t.id]));
  const bySlug = Object.fromEntries(meta.tracks.map((t) => [t.slug, t]));
  const others = Object.fromEntries(meta.tracks.filter((t) => t.laps !== 3).map((t) => [t.slug, t.laps]));
  const snes = meta.tracks.filter((t) => t.slug.startsWith('snes-'));
  assert.equal(snes.length, 10);
  assert.deepEqual(others, { 'dk-spaceport': 6, 'rainbow-road': 4, 'koopa-troopa-beach': 5, 'koopa-troopa-beach-2': 5, 'airship-fortress-2': 5,
    ...Object.fromEntries(snes.map((t) => [t.slug, 5])) });
  // French names of this version of the game, without changing the ones of the older games
  assert.equal(bySlug['wario-shipyard'].nameFr, 'Galion de Wario');
  assert.equal(bySlug['desert-hills-2'].nameFr, 'Désert du Soleil 2');
  assert.equal((await json('/api/meta?game=mk7')).tracks.find((t) => t.slug === 'wario-shipyard').nameFr, 'Galion Wario');
  // Never the image of another track with the same name
  assert.equal(bySlug['rainbow-road'].sharedImage, null);
  assert.equal(bySlug['mario-circuit'].sharedImage, null);
  assert.equal(bySlug['snes-mario-circuit-3'].sharedImage, 'snes-mario-circuit-3');
});

test('a combo of Mario Kart World is a character and any vehicle', async () => {
  const { parts } = await json('/api/meta?game=mkworld');
  assert.deepEqual(Object.entries(parts).map(([k, l]) => [k, l.length]), [['character', 50], ['body', 40]]);
  assert.ok([...parts.character, ...parts.body].every((p) => p.nameFr && !p.size));
  assert.equal(new Set(PARTS.ALL.map((p) => p.id)).size, PARTS.ALL.length);
  assert.ok(!PARTS.inGame('c-mkworld-mario', 'mkwii') && !PARTS.inGame('c-mkwii-mario', 'mkworld') && !PARTS.inGame('c-mario', 'mkworld'));
  const page = await text('/fr/mkworld/submit');
  assert.ok(page.includes('name="character"') && page.includes('name="body"') && page.includes('Le personnage et le véhicule'));
  assert.ok(!page.includes('name="tires"') && !page.includes('name="glider"'));
});

test('no 200cc in Mario Kart World', async () => {
  assert.equal((await get('/mkworld/track/crown-city/200cc')).status, 404);
  assert.equal((await get('/mkworld/track/crown-city')).headers.get('location'), '/mkworld/track/crown-city/150cc');
  assert.ok((await text('/mkworld/player/bob?cc=200')).includes('4:00.000'));
  assert.ok(events.createEvent({ type: 'track', trackId: TRACK, cc: 200, days: 5, prize: '10' }).error);
  assert.equal((await submit({ cc: '200' })).status, 400);
  const xml = await text('/sitemap.xml');
  assert.ok(xml.includes('/fr/mkworld/track/crown-city/150cc</loc>') && !/\/mkworld[^<]*200/.test(xml));
});

test('times are never mixed, the profile and badges are shared', async () => {
  assert.deepEqual((await json('/api/leaderboard/players?game=mkworld')).map((r) => r.name), ['Bob', 'Alice']);
  assert.equal((await json('/api/stats?game=mkworld')).approved, 2);
  assert.equal((await json('/api/stats?game=mkwii')).approved, 1);
  const page = await text('/mkworld/player/alice');
  assert.ok(page.includes('4:01.000') && !page.includes('1:39.000') && !page.includes('1:38.000'));
  assert.match(await text('/player/bob?cc=200'), /<a href="\/mkworld\/player\/bob" class="" title="1 time"><span class="seg-long">Mario Kart World</);
  const id = store.db.prepare("SELECT id FROM players WHERE name = 'Alice'").get().id;
  const badges = (game) => store.playerProfile(id, game).badges.map((b) => b.id);
  assert.deepEqual(badges('mkworld'), badges('mk8dx'));
});

function submit(fields) {
  const form = new FormData();
  const all = { player_name: 'Newbie', country: 'FR', track_id: TRACK, cc: '150', time: '4:05.000', proof_url: 'https://example.com/proof', accept_terms: 'on', ...fields };
  for (const [k, v] of Object.entries(all)) form.append(k, v);
  return fetch(`${base}/api/submissions`, { method: 'POST', body: form });
}
test('a time is sent with a character and a vehicle of the game', async () => {
  const combo = { character: 'c-mkworld-cow', body: 'b-mkworld-dread-sled' };
  assert.equal((await submit({ character: combo.character })).status, 400);
  assert.equal((await submit({ ...combo, body: 'b-mkwii-mach-bike' })).status, 400);
  assert.equal((await submit({ ...combo, tires: 't-standard', glider: 'g-super-glider' })).status, 400);
  assert.equal((await submit({ ...combo, track_id: 'mkwii-rainbow-road' })).status, 400);
  const res = await submit(combo);
  assert.ok(res.ok);
  const sub = store.getSubmission((await res.json()).id);
  assert.deepEqual([sub.character, sub.body, sub.tires, sub.glider], [combo.character, combo.body, null, null]);
  assert.equal(trackPath(sub.track_id, 150), '/mkworld/track/rainbow-road/150cc');
});

test('the lap splits are the 6 sections of DK Spaceport', async () => {
  const laps = ['24.101', '12.550', '12.764', '12.565', '13.054', '13.193'];
  const splits = (n) => Object.fromEntries(laps.slice(0, n).map((v, i) => [`lap${i + 1}`, v]));
  const run = { track_id: 'mkworld-dk-spaceport', time: '1:28.227' };
  assert.equal((await submit({ ...run, ...splits(3) })).status, 400);
  const res = await submit({ ...run, ...splits(6) });
  assert.ok(res.ok);
  assert.equal(JSON.parse(store.getSubmission((await res.json()).id).splits).length, 6);
  assert.equal((await text('/mkworld/submit?track=dk-spaceport')).match(/name="lap\d"/g)?.length, 6);
});

test('the combo is shown on the combos and track pages', async () => {
  const id = approved('Carol', TRACK, 239000);
  store.db.prepare("UPDATE players SET discord_id = '42' WHERE name = 'Carol'").run();
  assert.ok(store.setSubmissionCombo('42', id, { character: 'c-mkworld-wiggler', body: 'b-mkworld-big-horn', tires: null, glider: null }).ok);
  for (const p of ['/fr/mkworld/combos', '/fr/mkworld/track/rainbow-road/150cc']) {
    const page = visible(await text(p));
    assert.ok(page.includes('Turbison') && page.includes('Véhicule'), p);
    assert.ok(!/Carrosserie|Roues|Aile|undefined|null/.test(page), p);
  }
});
