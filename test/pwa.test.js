// The site as an app on the home screen: manifests, service worker, offline page
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const paths = require('../src/config/paths');
const { OPEN_GAMES, gamePath } = require('../src/game/games');
const { createApp } = require('../src/app');

let server;
let base;
test.before(async () => {
  const app = await createApp();
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));
const get = (url) => fetch(base + url, { redirect: 'manual' });

for (const lang of ['', '/fr']) {
  for (const g of OPEN_GAMES) {
    const home = `${lang}${gamePath(g.id)}` || '/';
    test(`${home} can be installed and opens on itself`, async () => {
      const html = await (await get(home)).text();
      const href = html.match(/<link rel="manifest" href="([^"]+)"/)[1];
      assert.equal(href, `${home === '/' ? '' : home}/manifest.webmanifest`);
      assert.ok(html.includes(`<meta name="apple-mobile-web-app-title" content="${g.brand} Times">`));
      const res = await get(href);
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type'), /application\/manifest\+json/);
      const m = await res.json();
      assert.equal(m.name, `${g.brand} Times`);
      assert.equal(m.id, home);
      assert.equal(m.start_url, home);
      assert.equal(m.scope, '/');
      assert.equal(m.display, 'standalone');
      assert.equal((await get(m.start_url)).status, 200);
      for (const i of m.icons) {
        const png = fs.readFileSync(path.join(paths.PUBLIC, i.src));
        assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src);
      }
    });
  }
}

test('the service worker is always checked and its offline pages exist', async () => {
  const res = await get('/sw.js');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /javascript/);
  assert.equal(res.headers.get('cache-control'), 'no-cache');
  assert.doesNotMatch(await res.text(), /{{/);
  for (const [url, lang] of [['/offline', 'en'], ['/fr/offline', 'fr']]) {
    const page = await get(url);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes(`<html lang="${lang}">`));
    assert.doesNotMatch(html, /{{|undefined/);
    assert.match(html, /background: #\w+; color: #\w+;/); // colours of the theme, not the texts
  }
});
