// Server-side rendering of the pages (so search engines get the full content), sitemap.xml and robots.txt
const fs = require('fs');
const path = require('path');
const store = require('./db');
const events = require('./events');
const og = require('./og');
const createRenderer = require('../public/render');

const crypto = require('crypto');

const PUBLIC = path.join(__dirname, '..', 'public');
const version = (file) => crypto.createHash('sha1').update(fs.readFileSync(path.join(PUBLIC, file))).digest('hex').slice(0, 10);
// The CSS is put directly in the page (no render-blocking request); scripts get a version for long caching
const CSS = fs.readFileSync(path.join(PUBLIC, 'style.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '').replace(/\s{2,}/g, ' ');
const TEMPLATE = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8')
  .replace('<!--STYLE-->', () => `<style>${CSS}</style>`)
  .replace('<!--V_RENDER-->', version('render.js'))
  .replace('<!--V_APP-->', version('app.js'))
  // Logos get a version too, so browsers can keep them for a year
  .replace(/\/(logo-\d+\.webp)/g, (m, f) => `/${f}?v=${version(f)}`);

module.exports = function createPages(meta) {
  const R = createRenderer(meta);
  const base = meta.legal.siteUrl;
  const esc = R.esc;

  // Data needed by each view (the same data is served to the browser by /api/page)
  function loadData(route) {
    switch (route.view) {
      case 'home': return { recent: store.recentRecords(12), stats: store.stats() };
      case 'tracks': return { records: store.worldRecords({ cc: route.cc }) };
      case 'track': return { rows: store.trackLeaderboard({ trackId: route.id, cc: route.cc, country: route.country || undefined, region: route.region || undefined }), history: store.recordHistory(route.id, route.cc) };
      case 'players': return { rows: store.playerRanking({ cc: route.cc, country: route.country || undefined, region: route.region || undefined }) };
      case 'player': {
        // By name (case-insensitive); old numeric URLs (/player/1) are redirected to the name
        let p = store.db.prepare('SELECT id, name FROM players WHERE name = ? COLLATE NOCASE').get(route.name);
        // Non-ASCII names (é, ö…): SQLite only ignores the case of ASCII letters
        if (!p) p = store.db.prepare('SELECT id, name FROM players').all().find((x) => x.name.toLowerCase() === route.name.toLowerCase());
        if (!p && /^\d+$/.test(route.name)) p = store.db.prepare('SELECT id, name FROM players WHERE id = ?').get(Number(route.name));
        if (!p) return null;
        if (p.name.toLowerCase() !== route.name.toLowerCase() || route.name !== route.name.toLowerCase()) return { redirect: R.url.player(p.name, route.cc) };
        return store.playerProfile(p.id);
      }
      case 'countries': return { rows: store.countryRanking({ cc: route.cc }) };
      case 'regions': return { rows: store.regionRanking({ cc: route.cc }) };
      case 'events': return { list: events.listEvents(30).map((e) => events.publicEvent(e, 0)) };
      case 'event': { const e = events.getEvent(route.id); return e && e.status !== 'cancelled' ? { event: events.publicEvent(e, 50) } : null; }
      case 'eventRules': return { reviewHours: events.REVIEW_HOURS };
      default: return {};
    }
  }

  // Resolves a URL into { status, redirect } or { status, route, data }
  function resolve(pathname, search) {
    let route = R.parseRoute(pathname, search);
    if (route.redirect) return { status: 301, redirect: route.redirect };
    let data = loadData(route);
    if (data?.redirect) return { status: 301, redirect: data.redirect };
    if (!data) { route = { view: 'notfound' }; data = {}; }
    return { status: route.view === 'notfound' ? 404 : 200, route, data };
  }

  // JSON inside <script>: "<" is escaped so the content can never close the tag
  const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

  function html(resolved) {
    const { route, data } = resolved;
    const p = R.page(route, data);
    // Preview image made for this page (track record, player stats…), or the generic one
    let ogImage = `${base}/og-image.png`;
    if (og.enabled && !p.noindex) {
      try { ogImage = `${base}${og.urlFor(R.canonicalPath(route), og.specFor(route, data, p, R, meta))}`; } catch (e) { console.error('[og]', e.message); }
    }
    const head = [
      `<title>${esc(p.title)}</title>`,
      `<meta name="description" content="${esc(p.description)}">`,
      p.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(p.canonical)}">`,
      '<meta property="og:type" content="website">',
      `<meta property="og:site_name" content="${esc(meta.legal.siteName)}">`,
      `<meta property="og:title" content="${esc(p.title)}">`,
      `<meta property="og:description" content="${esc(p.description)}">`,
      `<meta property="og:url" content="${esc(p.canonical)}">`,
      `<meta property="og:image" content="${ogImage}">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="twitter:title" content="${esc(p.title)}">`,
      `<meta name="twitter:description" content="${esc(p.description)}">`,
      `<meta name="twitter:image" content="${ogImage}">`,
      ...p.jsonLd.map((j) => `<script type="application/ld+json">${safeJson(j)}</script>`),
    ].join('\n  ');
    const section = { track: 'tracks', player: 'players', event: 'events', eventRules: 'events' }[route.view] || route.view;
    return TEMPLATE
      .replace('<!--HEAD-->', () => head)
      .replace(`data-nav="${section}"`, `data-nav="${section}" class="active" aria-current="page"`)
      .replace('<!--APP-->', () => p.html)
      .replace('<!--META-->', () => safeJson(meta));
  }

  // ---------- sitemap.xml ----------
  function sitemap() {
    const urls = [];
    const add = (loc, lastmod, priority) => urls.push({ loc: `${base}${loc}`, lastmod, priority });
    const day = (d) => (d ? d.slice(0, 10) : undefined);

    const lastByTrack = Object.fromEntries(store.db.prepare(`SELECT track_id || ':' || cc AS k, MAX(reviewed_at) AS d
      FROM submissions WHERE status = 'approved' GROUP BY track_id, cc`).all().map((r) => [r.k, r.d]));
    const lastAll = store.db.prepare("SELECT MAX(reviewed_at) AS d FROM submissions WHERE status = 'approved'").get().d;

    add('/', day(lastAll), '1.0');
    for (const cc of [150, 200]) {
      add(R.url.tracks(cc), day(lastAll), '0.9');
      add(R.url.players(cc), day(lastAll), '0.8');
      add(R.url.countries(cc), day(lastAll), '0.6');
      add(R.url.regions(cc), day(lastAll), '0.6');
      meta.tracks.forEach((t) => add(R.url.track(t.id, cc), day(lastByTrack[`${t.id}:${cc}`]), '0.8'));
    }
    store.db.prepare(`SELECT p.id, p.name, MAX(s.reviewed_at) AS d FROM players p
      JOIN submissions s ON s.player_id = p.id AND s.status = 'approved' GROUP BY p.id ORDER BY p.id`).all()
      .forEach((p) => add(R.url.player(p.name), day(p.d), '0.5'));
    ['/submit', '/points', '/terms', '/privacy', '/legal', '/events', '/events/rules'].forEach((u) => add(u, undefined, '0.3'));

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<priority>${u.priority}</priority></url>`).join('\n')}
</urlset>
`;
  }

  function robots() {
    return `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${base}/sitemap.xml
`;
  }

  // PNG preview of a page, for /og/<path>.png
  async function ogImage(pathname, search) {
    const resolved = resolve(pathname === '/home' ? '/' : pathname, search);
    if (resolved.status !== 200) return null;
    const p = R.page(resolved.route, resolved.data);
    if (p.noindex) return null;
    return og.image(og.specFor(resolved.route, resolved.data, p, R, meta));
  }

  return { resolve, html, sitemap, robots, R, ogImage };
};
