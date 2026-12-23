// Service worker of the site, sent at /sw.js by src/routes/app.js.
// It only saves the "No connection" page. Pages, times and images always come from the server: nothing else is kept
// here, so the leaderboards can never be out of date.
const CACHE = 'offline-{{version}}';
const PAGES = ['/offline', '/fr/offline'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(PAGES.map((p) => new Request(p, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    // The page is asked for while the worker starts: it doesn't slow the site down
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  // Only the opening of a page: everything else goes straight to the server, as without a service worker
  if (e.request.mode !== 'navigate' || e.request.method !== 'GET') return;
  const { pathname } = new URL(e.request.url);
  if (/^\/(api|auth|uploads|og|share)\//.test(pathname)) return;
  e.respondWith((async () => {
    try {
      return (await e.preloadResponse) || (await fetch(e.request));
    } catch (err) {
      const page = await caches.match(/^\/fr(\/|$)/.test(pathname) ? '/fr/offline' : '/offline');
      if (!page) throw err;
      return page;
    }
  })());
});
