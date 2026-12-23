// Mario Kart 8 (Wii U) at /mk8 and /fr/mk8: same pages as Mario Kart 8 Deluxe, its own tracks, parts and times.
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');
const events = require('../src/modules/events');
const { BY_GAME, gameOfTrack, trackPath } = require('../src/game/tracks');
const { createApp } = require('../src/app');

const DX = 'mario-kart-stadium';
const WIIU = 'mk8-mario-kart-stadium';
let server;
let base;

function approved(name, track, time, combo = {}) {
  const sub = store.createSubmission({ player_name: name, country: 'FR', track_id: track, cc: 150, time_ms: time,
    proof_url: 'https://example.com/a', proof_file: null, comment: null, ...combo });
  store.approveSubmission(sub.id, 'test');
  return sub.id;
}
test.before(async () => {
  approved('Alice', DX, 98000, { character: 'c-inkling-girl' });
  approved('Alice', WIIU, 101000);
  approved('Bob', WIIU, 100000);
  approved('Dan', 'tour-paris-promenade', 99000);
  const app = await createApp();
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));

const get = (path) => fetch(base + path, { redirect: 'manual' });
const text = async (path) => (await get(path)).text();
const json = async (path) => (await get(path)).json();

const PAGES = ['', '/tracks', '/track/mario-kart-stadium/150cc', '/track/dragon-driftway/200cc', '/players', '/player/alice', '/countries',
  '/regions', '/combos', '/activity', '/events', '/submit', '/account', '/private', '/points'];
for (const lang of ['', '/fr']) {
  for (const p of PAGES) {
    test(`GET ${lang}/mk8${p} is a Mario Kart 8 page`, async () => {
      const res = await get(`${lang}/mk8${p}`);
      assert.equal(res.status, 200);
      const html = await res.text();
      assert.equal(html.match(/<html[^>]*lang="(en|fr)"/)[1], lang ? 'fr' : 'en');
      const page = html.replace(/<script[^>]*>.*?<\/script>/gs, '').replace(/<nav class="seg game-seg".*?<\/nav>/s, '');
      // (the badges are shared: their list names the tracks of every game, "Water Park (MK8DX)")
      assert.ok(!/Mario Kart 8 Deluxe|MK8DX(?!\))/.test(page), 'no text of the other game');
      assert.match(page, new RegExp(`<title>[^<]*MK8 Times`));
      const canonical = page.match(/rel="canonical" href="([^"]*)"/); // (none on the account and private pages)
      if (canonical) assert.equal(new URL(canonical[1]).pathname, `${lang}/mk8${p}`);
      // Every internal link stays in the game and language, except the legal pages and the language switch
      const other = lang ? '' : '/fr';
      const links = [...page.matchAll(/<a[^>]* href="(\/[^"]*)"/g)].map((m) => m[1]);
      const outside = links.filter((l) => !new RegExp(`^${lang}/mk8(/|\\?|$)`).test(l) && !new RegExp(`^${other}/mk8(/|\\?|$)`).test(l)
        && !/^(\/fr)?\/(terms|privacy|legal|events\/rules)(#|$)/.test(l) && !/^\/(auth|uploads|share)\//.test(l));
      assert.deepEqual(outside, []);
    });
  }
}

test('the two games are linked by the game list', async () => {
  const { games } = await json('/api/meta');
  assert.equal(games.find((g) => g.id === 'mk8').url, '/mk8');
  assert.equal(games.find((g) => g.id === 'mk8dx').url, '/');
});

test('Mario Kart 8 has the 48 tracks of the Wii U, 16 of them in the DLC Pass', async () => {
  const meta = await json('/api/meta?game=mk8');
  assert.equal(meta.tracks.length, 48);
  assert.equal(meta.cups.length, 12);
  assert.equal(meta.tracks.filter((t) => t.dlc).length, 16);
  assert.ok(meta.tracks.every((t) => t.id === `mk8-${t.slug}`));
  assert.ok(!meta.tracks.some((t) => /^tour-/.test(t.slug)));
  assert.equal((await json('/api/meta')).tracks.length, 96);
  assert.equal((await text('/mk8/tracks')).match(/<span class="pill">DLC Pass<\/span>/g).length, 4);
});

test('Mario Kart 8 has no character or part added by Deluxe', async () => {
  const { parts } = await json('/api/meta?game=mk8');
  const ids = Object.values(parts).flat().map((p) => p.id);
  for (const id of ['c-inkling-girl', 'c-king-boo', 'c-dry-bones', 'c-bowser-jr', 'c-birdo', 'c-diddy-kong', 'c-pauline', 'c-peachette']) assert.ok(!ids.includes(id), id);
  for (const id of ['c-mario', 'c-link', 'c-villager', 'c-isabelle', 'c-dry-bowser', 'c-cat-peach', 'c-tanooki-mario']) assert.ok(ids.some((x) => x.startsWith(id)), id);
  assert.ok(!/inkling|diddy/i.test((await text('/mk8/submit')).replace(/<script id="site-meta".*?<\/script>/s, '')));
});

test('tracks of the other game and unknown pages answer 404', async () => {
  for (const p of ['/mk8/track/tour-paris-promenade/150cc', '/mk8/nope', '/fr/mk8/track/nope/150cc', '/mk8dx', '/mk8/mk8', '/track/mk8-water-park/150cc']) {
    assert.equal((await get(p)).status, 404, p);
  }
});

test('legal pages have one address for every game', async () => {
  for (const p of ['/terms', '/privacy', '/legal', '/admin', '/events/rules']) {
    for (const lang of ['', '/fr']) {
      const res = await get(`${lang}/mk8${p}`);
      assert.equal(res.status, 301, p);
      assert.equal(new URL(res.headers.get('location'), base).pathname, `${lang}${p}`);
    }
  }
});

test('times are never mixed', async () => {
  assert.deepEqual(store.trackLeaderboard({ trackId: DX, cc: 150 }).map((r) => r.name), ['Alice']);
  assert.deepEqual(store.trackLeaderboard({ trackId: WIIU, cc: 150 }).map((r) => r.name), ['Bob', 'Alice']);
  assert.deepEqual((await json('/api/leaderboard/players?game=mk8')).map((r) => r.name), ['Bob', 'Alice']);
  assert.deepEqual((await json('/api/leaderboard/players')).map((r) => r.name).sort(), ['Alice', 'Dan']);
  assert.equal((await json('/api/leaderboard/players')).find((r) => r.name === 'Alice').points, 1000);
  assert.equal((await json('/api/stats?game=mk8')).approved, 2);
  assert.equal((await json('/api/stats')).approved, 2);
  assert.ok((await json('/api/recent?game=mk8')).every((r) => gameOfTrack(r.track_id) === 'mk8'));
  assert.ok((await json('/api/recent')).every((r) => gameOfTrack(r.track_id) === 'mk8dx'));
  const page = await text('/mk8/track/mario-kart-stadium/150cc');
  assert.ok(page.includes('1:40.000') && !page.includes('1:38.000'));
  const player = await text('/mk8/player/alice');
  assert.ok(player.includes('1:41.000') && !player.includes('1:38.000'));
});

test('profiles and badges are shared by the games', async () => {
  const id = store.db.prepare("SELECT id FROM players WHERE name = 'Bob'").get().id; // record on Mario Kart 8 only
  const badgesOf = (game) => store.playerProfile(id, game).badges.map((b) => b.id);
  assert.ok(badgesOf('mk8').includes('wr'));
  assert.deepEqual(badgesOf('mk8dx'), badgesOf('mk8'));
  assert.equal(store.playerProfile(id, 'mk8').records.length, 1);
  assert.equal(store.playerProfile(id, 'mk8dx').records.length, 0);
  const dx = await text('/player/bob'); // profile page without a time in this game
  assert.ok(dx.includes('(MK8)') && !dx.includes('1:40.000'));
  // The times of the other game are one click away, in the same engine class
  assert.match(dx, /<a href="\/mk8\/player\/bob" class="" title="1 time"><span class="seg-long">Mario Kart 8<\/span>.*?<span class="seg-n">1</);
  assert.match(await text('/fr/mk8/player/bob?cc=200'), /<a href="\/fr\/player\/bob\?cc=200" class="" title="0 temps"><span class="seg-long">Mario Kart 8 Deluxe<\/span>.*?<span class="seg-n">0</);
  assert.deepEqual((await json('/api/players/search?q=bob')).map((p) => [p.name, p.tracks]), [['Bob', 0]]);
});

function submit(fields) {
  const form = new FormData();
  const all = { player_name: 'Newbie', country: 'FR', track_id: WIIU, cc: '150', time: '1:45.000', proof_url: 'https://example.com/proof', accept_terms: 'on', ...fields };
  for (const [k, v] of Object.entries(all)) form.append(k, v);
  return fetch(`${base}/api/submissions`, { method: 'POST', body: form });
}
test('a time can be sent on a Mario Kart 8 track, not with a part of Deluxe', async () => {
  const { parts } = await json('/api/meta?game=mk8');
  const combo = Object.fromEntries(Object.entries(parts).map(([k, list]) => [k.replace(/s$/, (s) => (k === 'tires' ? s : '')), list[0].id]));
  const refused = await submit({ ...combo, character: 'c-inkling-girl' });
  assert.equal(refused.status, 400);
  assert.match((await refused.json()).error, /not in Mario Kart 8\.$/);
  const res = await submit(combo);
  assert.ok(res.ok, JSON.stringify(await res.clone().json()));
  const sub = store.getSubmission((await res.json()).id);
  assert.equal(sub.track_id, WIIU);
  assert.equal(trackPath(sub.track_id, 150), '/mk8/track/mario-kart-stadium/150cc');
});

test('contests belong to one game', async () => {
  const created = events.createEvent({ type: 'progress', game: 'mk8', days: 5, prize: '10' });
  const e = created.event || created;
  assert.ok(events.listEvents(30, 'mk8').some((x) => x.id === e.id));
  assert.ok(!events.listEvents(30, 'mk8dx').some((x) => x.id === e.id));
  const res = await get(`/fr/events/${e.id}`);
  assert.ok([301, 302].includes(res.status));
  assert.equal(res.headers.get('location'), `/fr/mk8/events/${e.id}`);
  assert.equal((await get(`/mk8/events/${e.id}`)).status, 200);
});

test('the sitemap has the pages of both games', async () => {
  const xml = await text('/sitemap.xml');
  assert.ok(xml.includes('/mk8/track/water-park/150cc</loc>'));
  assert.ok(xml.includes('/fr/mk8/tracks'));
  assert.equal(xml.match(/<loc>[^<]*\/mk8\/track\/[^<]*150cc<\/loc>/g).length % BY_GAME.mk8.tracks.length, 0);
  assert.ok(!xml.includes('mk8-water-park'));
});
