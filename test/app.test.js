// Starts the real app (src/app.js) on a random port with an empty temp database and no Discord bot,
// then calls it over HTTP like a browser would.
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');
const { createApp } = require('../src/app');

const TRACK = 'mario-kart-stadium';
let server;
let base;

test.before(async () => {
  const sub = store.createSubmission({ player_name: 'Alice', country: 'FR', track_id: TRACK, cc: 150, time_ms: 98000,
    proof_url: 'https://example.com/a', proof_file: null, comment: null });
  store.approveSubmission(sub.id, 'test');
  const app = await createApp();
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));

const get = (path, headers = {}) => fetch(base + path, { headers, redirect: 'manual' });
function submit(fields) {
  const form = new FormData();
  const all = { player_name: 'Newbie', country: 'FR', track_id: TRACK, cc: '150', time: '1:40.000',
    proof_url: 'https://example.com/proof', accept_terms: 'on', ...fields };
  for (const [k, v] of Object.entries(all)) if (v !== undefined) form.append(k, v);
  return fetch(`${base}/api/submissions`, { method: 'POST', body: form });
}

// ---------- HTML pages, English and French ----------
const PAGES = ['/', '/tracks', `/track/${TRACK}/150cc`, `/track/${TRACK}/200cc`, '/players', '/player/alice', '/countries',
  '/regions', '/combos', '/activity', '/events', '/events/rules', '/submit', '/account', '/private', '/terms', '/privacy', '/legal', '/points'];

for (const lang of ['', '/fr']) {
  for (const p of PAGES) {
    const path = lang && p === '/' ? lang : lang + p;
    test(`GET ${path} renders an HTML page`, async () => {
      const res = await get(path);
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type'), /text\/html/);
      const html = await res.text();
      assert.match(html, /<html[^>]*lang="(en|fr)"/);
      assert.equal(html.match(/<html[^>]*lang="(en|fr)"/)[1], lang ? 'fr' : 'en');
    });
  }
}

for (const [path, label] of [['/', 'Change game'], ['/fr', 'Changer de jeu']]) {
  test(`GET ${path} has the game switch and its list of games`, async () => {
    const html = await (await get(path)).text();
    assert.equal(html.match(/<button[^>]*data-games[^>]*>/g).length, 2); // top bar + phone menu
    assert.ok(html.includes(`aria-label="${label} (Mario Kart 8 Deluxe)"`));
    const meta = JSON.parse(html.match(/<script id="site-meta"[^>]*>(.*?)<\/script>/s)[1]);
    assert.ok(meta.games.some((g) => g.id === meta.game && g.url));
  });
}

test('the track page shows the approved time', async () => {
  const html = await (await get(`/track/${TRACK}/150cc`)).text();
  assert.match(html, /Alice/);
  assert.match(html, /1:38\.000/);
});

test('player pages have one lowercase address', async () => {
  const res = await get('/fr/player/Alice');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/fr/player/alice');
});

test('unknown pages answer 404, /track/:id redirects to 150cc, trailing slash is removed', async () => {
  assert.equal((await get('/no-such-page')).status, 404);
  const r1 = await get(`/track/${TRACK}`);
  assert.ok([301, 302].includes(r1.status));
  assert.match(r1.headers.get('location'), new RegExp(`/track/${TRACK}/150cc$`));
  const r2 = await get('/tracks/?cc=200');
  assert.equal(r2.status, 301);
  assert.equal(r2.headers.get('location'), '/tracks?cc=200');
});

test('admin page and API are hidden from visitors', async () => {
  const page = await (await get('/api/page?path=/admin')).json();
  assert.equal(page.route.view, 'notfound');
  assert.equal((await get('/api/admin/subs')).status, 404);
});

test('large text answers are gzipped', async () => {
  const res = await get('/', { 'accept-encoding': 'gzip' });
  assert.equal(res.headers.get('content-encoding'), 'gzip');
});

test('robots.txt and sitemap.xml', async () => {
  const robots = await get('/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Sitemap:/i);
  const sitemap = await get('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.match(await sitemap.text(), /<urlset/);
});

// ---------- JSON API ----------
test('GET /api/meta lists the 96 tracks', async () => {
  const meta = await (await get('/api/meta')).json();
  assert.equal(meta.tracks.length, 96);
});

test('GET /api/leaderboard/track/:id returns the approved times', async () => {
  const res = await get(`/api/leaderboard/track/${TRACK}?cc=150`);
  assert.equal(res.status, 200);
  const body = await res.json();
  const rows = Array.isArray(body) ? body : body.rows || body.leaderboard || body.entries;
  assert.ok(Array.isArray(rows), `unexpected shape: ${Object.keys(body)}`);
  assert.equal(rows[0].name, 'Alice');
  assert.equal(rows[0].points, 1000);
});

test('rankings, records, stats and search answer', async () => {
  for (const p of ['/api/leaderboard/players?cc=150', '/api/leaderboard/countries?cc=150', '/api/leaderboard/regions?cc=150',
    '/api/records?cc=150', '/api/stats', '/api/recent', '/api/players/search?q=ali']) {
    const res = await get(p);
    assert.equal(res.status, 200, p);
    await res.json();
  }
});

test('GET /api/page returns the route and its data', async () => {
  const body = await (await get(`/api/page?path=/fr/track/${TRACK}/200cc`)).json();
  assert.equal(body.route.view, 'track');
  assert.equal(body.route.cc, 200);
  assert.equal(body.route.lang, 'fr');
});

test('GET /api/me without a session is not logged in', async () => {
  const res = await get('/api/me');
  assert.equal(res.status, 200);
  const me = await res.json();
  assert.ok(!me.user && !me.discord_id, JSON.stringify(me));
});

// ---------- Submissions ----------
test('POST /api/submissions refuses invalid forms', async () => {
  const cases = [
    [{ time: '1:40' }, /Invalid time/],
    [{ time: '0:10.000' }, /out of range/],
    [{ track_id: 'nope' }, /Invalid track/],
    [{ country: 'ZZ' }, /Invalid country/],
    [{ cc: '100' }, /engine class/],
    [{ player_name: 'A' }, /at least 2/],
    [{ proof_url: undefined }, /proof/],
    [{ proof_url: 'ftp://x' }, /http/],
    [{ accept_terms: undefined }, /Terms/],
    [{ character: 'c-mario' }, /full combo/],
    [{ lap1: '33.333' }, /3 lap times/],
  ];
  for (const [fields, msg] of cases) {
    const res = await submit(fields);
    assert.equal(res.status, 400, JSON.stringify(fields));
    assert.match((await res.json()).error, msg, JSON.stringify(fields));
  }
});

test('POST /api/submissions: the honeypot field blocks bots', async () => {
  const res = await submit({ website: 'spam' });
  assert.equal(res.status, 400);
});

test('POST /api/submissions accepts a valid time, pending until approved', async () => {
  const res = await submit({ lap1: '33.333', lap2: '33.333', lap3: '33.334',
    character: 'c-mario', body: 'b-standard-kart', tires: 't-standard', glider: 'g-super-glider' });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.time, '1:40.000');
  assert.equal(body.verifyRequired, false); // no Discord bot in tests
  const sub = store.getSubmission(body.id);
  assert.equal(sub.status, 'pending');
  assert.equal(sub.character, 'c-mario');
  assert.deepEqual(JSON.parse(sub.splits), [33333, 33333, 33334]);
  const board = await (await get(`/api/leaderboard/track/${TRACK}?cc=150`)).json();
  const rows = Array.isArray(board) ? board : board.rows || board.leaderboard || board.entries;
  assert.ok(!rows.some((r) => r.name === 'Newbie'));
});

test('POST /api/a (visitor statistics) answers 204', async () => {
  const res = await fetch(`${base}/api/a`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 test' },
    body: JSON.stringify({ t: 'view', p: '/' }) });
  assert.equal(res.status, 204);
});
