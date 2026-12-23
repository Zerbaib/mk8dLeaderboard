// sitemap.xml: every page that search engines may index is in it, for every open game, and it lists nothing else.
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');
const events = require('../src/modules/events');
const { OPEN_GAMES, gamePath } = require('../src/game/games');
const { BY_GAME } = require('../src/game/tracks');
const { createApp } = require('../src/app');

let server;
let base;
let locs;
const contests = {};
let cancelled;

const unescape = (s) => s.replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const local = (address) => { const u = new URL(unescape(address)); return u.pathname + u.search; };
const get = (path) => fetch(base + path, { redirect: 'manual' });
const readSitemap = async () => [...(await (await get('/sitemap.xml')).text()).matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => local(m[1]));
const isTrack = (path) => /\/track\//.test(path);

function approved(name, track, cc) {
  const sub = store.createSubmission({ player_name: name, country: 'FR', track_id: track, cc, time_ms: 100000,
    proof_url: 'https://example.com/a', proof_file: null, comment: null });
  store.approveSubmission(sub.id, 'test');
}
function contest(type, game) {
  const e = events.createEvent({ type, days: 7, prize: 'A prize', game, createdBy: 'test' });
  assert.ok(!e.error, e.error);
  return e;
}
test.before(async () => {
  for (const g of OPEN_GAMES) {
    for (const cc of g.ccs) approved(`Alice${cc}`, BY_GAME[g.id].tracks[0].id, cc);
    contests[g.id] = contest('countries', g.id);
  }
  const type = Object.keys(events.TYPES).find((t) => t !== 'countries' && t !== 'track');
  cancelled = contest(type, OPEN_GAMES[0].id);
  events.cancelEvent(cancelled.id);
  const app = await createApp();
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
  locs = await readSitemap();
});
test.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));

// { indexed, canonical, links } of a page
async function visit(path) {
  const res = await get(path);
  if (res.status !== 200) return { status: res.status, links: [] };
  const html = await res.text();
  const canonical = html.match(/rel="canonical" href="([^"]*)"/);
  return { status: 200, canonical: canonical && local(canonical[1]),
    links: [...html.matchAll(/<a[^>]* href="(\/[^"#]*)/g)].map((m) => unescape(m[1])).filter((l) => !/^\/(auth|uploads|share|og|api)\//.test(l)) };
}

test('no address is listed twice', () => assert.equal(new Set(locs).size, locs.length));

test('every game has all its tracks, in each class and language', () => {
  for (const g of OPEN_GAMES) {
    for (const lang of ['', '/fr']) {
      const start = `${lang}${gamePath(g.id)}`;
      assert.ok(locs.includes(start || '/'), start);
      assert.equal(locs.filter((l) => l.startsWith(`${start}/track/`)).length, BY_GAME[g.id].tracks.length * g.ccs.length, start);
    }
  }
});

test('contests have their page, except the cancelled ones', () => {
  for (const g of OPEN_GAMES) {
    for (const lang of ['', '/fr']) assert.ok(locs.includes(`${lang}${gamePath(g.id)}/events/${contests[g.id].id}`), g.id);
  }
  assert.ok(!locs.some((l) => l.endsWith(`/events/${cancelled.id}`)));
});

test('the 200cc profile is listed for the players with a 200cc time only', () => {
  assert.ok(locs.includes('/player/alice200?cc=200') && locs.includes('/fr/mk8/player/alice200?cc=200'));
  assert.ok(!locs.includes('/player/alice150?cc=200') && !locs.some((l) => /\/mk7\/.*cc=200/.test(l)));
});

// Profiles without any time in the game or class are left out on purpose (Alice200 only plays the games with 200cc)
const EMPTY_PROFILE = /^(\/fr)?(\/mk8)?\/player\/alice150\?cc=200$|^(\/fr)?\/(mkworld|mk7|mkds|mkwii)\/player\/alice200$/;

// Follows the links of the site (one track page per game, class and language: they are all the same).
// A new kind of page that is not in the sitemap makes this test fail.
test('the pages found by following the links are in the sitemap, and its pages can be indexed', async () => {
  const listed = new Set(locs);
  const seen = new Set();
  const tracksSeen = new Set();
  const missing = new Set();
  const queue = [...locs];
  while (queue.length) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    if (isTrack(path)) {
      const kind = path.replace(/\/track\/[^/]+/, '/track');
      if (tracksSeen.has(kind)) continue;
      tracksSeen.add(kind);
    }
    const page = await visit(path);
    if (listed.has(path)) assert.deepEqual([path, page.status, page.canonical], [path, 200, path]);
    if (page.canonical && !listed.has(page.canonical) && !EMPTY_PROFILE.test(page.canonical)) missing.add(page.canonical);
    queue.push(...page.links);
  }
  assert.deepEqual([...missing], []);
});

test('a new player is in the sitemap right after the approval', async () => {
  approved('Newcomer', BY_GAME.mkworld.tracks[1].id, 150);
  const now = await readSitemap();
  assert.ok(now.includes('/mkworld/player/newcomer') && now.includes('/fr/mkworld/player/newcomer'));
  assert.ok(!now.includes('/mk7/player/newcomer'));
});
