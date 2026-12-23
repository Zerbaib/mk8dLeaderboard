// Server-side rendering of the pages (so search engines get the full content), sitemap.xml and robots.txt
const fs = require('fs');
const path = require('path');
const paths = require('../config/paths');
const store = require('../db');
const events = require('../modules/events');
const privateBoards = require('../modules/privateBoards');
const og = require('../images/og');
const { pathToFileURL } = require('url');

const crypto = require('crypto');
const theme = require('../config/theme');
const { gameOfTrack } = require('../game/tracks');
const { OPEN_GAMES, DEFAULT_GAME, gamePath } = require('../game/games');

const PUBLIC = paths.PUBLIC;
const version = (file) => crypto.createHash('sha1').update(fs.readFileSync(path.join(PUBLIC, file))).digest('hex').slice(0, 10);

// Browser code: ES modules in public/js, loaded without a build step. Each file gets a version (?v=hash of its content)
// through an import map, so browsers keep them for a year and still get the new ones right after an update.
const ENTRY = 'js/app/main.js';
// Loaded only on the admin page (dynamic import): not preloaded for the visitors
const LAZY = new Set(['js/app/admin.js', 'js/app/adminTools.js', 'js/app/adminGrowth.js', 'js/app/charts.js']);
function moduleFiles(dir = 'js') {
  return fs.readdirSync(path.join(PUBLIC, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return moduleFiles(rel);
    return e.name.endsWith('.js') ? [rel] : [];
  }).sort();
}
function scripts() {
  const files = moduleFiles();
  const v = Object.fromEntries(files.map((f) => [f, `/${f}?v=${version(f)}`]));
  const map = JSON.stringify({ imports: Object.fromEntries(files.map((f) => [`/${f}`, v[f]])) });
  return [
    `<script type="importmap">${map}</script>`,
    // Every module is asked for at once (instead of one import after the other), except the admin page ones
    ...files.filter((f) => f !== ENTRY && !LAZY.has(f)).map((f) => `<link rel="modulepreload" href="${v[f]}">`),
    `<script type="module" src="${v[ENTRY]}"></script>`,
  ].join('\n  ');
}
// The CSS is put directly in the page (no render-blocking request); scripts get a version for long caching
const CSS = require('./styles').read()
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '').replace(/\s{2,}/g, ' ');
const TEMPLATE_EN = fs.readFileSync(path.join(paths.VIEWS, 'template.html'), 'utf8')
  .replace('<!--STYLE-->', () => `<style>${CSS}</style>`)
  .replace('<!--SCRIPTS-->', () => scripts())
  // Logos get a version too, so browsers can keep them for a year
  .replace(/\/(img\/logos\/logo-\d+\.webp)/g, (m, f) => `/${f}?v=${version(f)}`);

// French template: same page with the menus translated and the links under /fr
const FR_TEXT = [
  ['<html lang="en">', '<html lang="fr">'],
  ['rel="manifest" href="/manifest.webmanifest"', 'rel="manifest" href="/fr/manifest.webmanifest"'],
  ['aria-label="MK8DX Times home"', 'aria-label="Accueil MK8DX Times"'],
  ['class="brand" href="/"', 'class="brand" href="/fr"'],
  ['aria-label="Main"', 'aria-label="Menu principal"'],
  ['href="/tracks" data-nav="tracks">Tracks', 'href="/fr/tracks" data-nav="tracks">Circuits'],
  ['href="/players" data-nav="players">Players', 'href="/fr/players" data-nav="players">Joueurs'],
  ['href="/countries" data-nav="countries">Countries', 'href="/fr/countries" data-nav="countries">Pays'],
  ['href="/regions" data-nav="regions">Regions', 'href="/fr/regions" data-nav="regions">Régions'],
  ['href="/combos" data-nav="combos">Combos', 'href="/fr/combos" data-nav="combos">Combos'],
  ['href="/activity" data-nav="activity">Activity', 'href="/fr/activity" data-nav="activity">Activité'],
  ['href="/events" data-nav="events">Events', 'href="/fr/events" data-nav="events">Concours'],
  ['href="/account" id="accountLink" data-nav="account">Log in', 'href="/fr/account" id="accountLink" data-nav="account">Connexion'],
  ['href="/submit"><span class="long">Submit a time</span><span class="short">+ Time</span>', 'href="/fr/submit"><span class="long">Envoyer un temps</span><span class="short">+ Temps</span>'],
  ['data-search><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M10 2a8 8 0 0 1 6.32 12.9l5.39 5.4-1.41 1.4-5.4-5.39A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/></svg><span>Search a player or a track</span>', 'data-search><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M10 2a8 8 0 0 1 6.32 12.9l5.39 5.4-1.41 1.4-5.4-5.39A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/></svg><span>Chercher un joueur ou un circuit</span>'],
  ['data-search aria-label="Search a player or a track" title="Search (/)"', 'data-search aria-label="Chercher un joueur ou un circuit" title="Rechercher (/)"'],
  ['aria-label="Legal"', 'aria-label="Informations légales"'],
  ['href="/terms">Terms of Use', 'href="/fr/terms">Conditions d’utilisation'],
  ['href="/privacy">Privacy Policy', 'href="/fr/privacy">Confidentialité'],
  ['href="/legal">Legal Notice', 'href="/fr/legal">Mentions légales'],
  ['href="/points">How points work', 'href="/fr/points">Calcul des points'],
  ['id="cookieSettings">Cookie settings', 'id="cookieSettings">Gestion des cookies'],
  ['Unofficial fan-made community leaderboard. Not affiliated with, endorsed or sponsored by Nintendo.', 'Classement communautaire non officiel, réalisé par des fans. Non affilié à Nintendo, ni approuvé ou sponsorisé par Nintendo.'],
  ['Mario Kart is a trademark of Nintendo. All trademarks belong to their respective owners.', 'Mario Kart est une marque de Nintendo. Toutes les marques appartiennent à leurs propriétaires respectifs.'],
];
const TEMPLATE_FR = FR_TEXT.reduce((t, [en, fr]) => {
  if (!t.includes(en)) throw new Error(`template.html: "${en}" not found for the French version`);
  return t.replace(en, fr);
}, TEMPLATE_EN);
// Same pages for each game: its name in the logo and the installed app, and the menu links under its address (/mk8/tracks, /fr/mk8/tracks).
// The legal pages are the same for every game: they stay at the root.
const GAME_LINKS = /href="(\/fr)?\/(tracks|players|countries|regions|combos|activity|events|account|submit|points|manifest\.webmanifest)"/g;
const forGame = (template, g) => {
  const path = gamePath(g.id);
  if (!path) return template;
  return template
    .replace(GAME_LINKS, (m, lang = '', page) => `href="${lang}${path}/${page}"`)
    .replace(/class="brand" href="(\/fr|\/)"/, (m, home) => `class="brand" href="${home === '/' ? '' : home}${path}"`)
    .replaceAll('MK8DX Times', () => `${g.brand} Times`)
    .replace('<span>MK8DX<b>', () => `<span>${g.brand}<b>`);
};
const TEMPLATES = Object.fromEntries(OPEN_GAMES.map((g) => [g.id, { en: forGame(TEMPLATE_EN, g), fr: forGame(TEMPLATE_FR, g) }]));

// The renderer is shared with the browser, so it is an ES module: loaded with import() (works on every Node 22)
module.exports = async function createPages(metas) {
  const { createRenderer } = await import(pathToFileURL(path.join(PUBLIC, 'js', 'shared', 'render', 'index.js')).href);
  // One renderer per game and language; the English one parses the routes of both languages
  const RENDERERS = Object.fromEntries(OPEN_GAMES.map((g) => [g.id, { en: createRenderer(metas[g.id], 'en'), fr: createRenderer(metas[g.id], 'fr') }]));
  const R = RENDERERS[DEFAULT_GAME].en;
  const meta = metas[DEFAULT_GAME]; // what does not depend on the game: legal information, countries
  const rendererOf = (route) => RENDERERS[route.game || DEFAULT_GAME][langOf(route)];
  const langOf = (route) => (route && route.lang === 'fr' ? 'fr' : 'en');
  const base = meta.legal.siteUrl;
  const esc = R.esc;

  // The same address in the language of a route
  const langPath = (route, path) => (langOf(route) === 'fr' ? `/fr${path}` : path);

  // Data needed by each view (the same data is served to the browser by /api/page)
  function loadData(route) {
    const RL = rendererOf(route);
    const { game } = route;
    switch (route.view) {
      case 'home': return { recent: store.recentRecords(12, game), records: store.latestRecords(8, game), stats: store.stats(game) };
      case 'activity': {
        const KINDS = { all: null, records: ['wr', 'rr', 'nr'], wr: ['wr'], rr: ['rr'], nr: ['nr'], pb: ['pb'], new: ['new'] };
        return { rows: store.activityFeed({ game, kinds: KINDS[route.type], cc: route.cc, before: route.before, limit: 50 }), counts: store.activityCounts(30, game), limit: 50 };
      }
      case 'combos': return { stats: store.comboStats({ game, cc: route.cc, scope: route.scope }) };
      case 'tracks': return { records: store.worldRecords({ game, cc: route.cc }) };
      case 'track': return { rows: store.trackLeaderboard({ trackId: route.id, cc: route.cc, country: route.country || undefined, region: route.region || undefined }), history: store.recordHistory(route.id, route.cc) };
      case 'players': return { rows: store.playerRanking({ game, cc: route.cc, country: route.country || undefined, region: route.region || undefined }) };
      case 'player': {
        // By name (case-insensitive); old numeric URLs (/player/1) are redirected to the name
        let p = store.db.prepare('SELECT id, name FROM players WHERE name = ? COLLATE NOCASE').get(route.name);
        // Non-ASCII names (é, ö…): SQLite only ignores the case of ASCII letters
        if (!p) p = store.db.prepare('SELECT id, name FROM players').all().find((x) => x.name.toLowerCase() === route.name.toLowerCase());
        if (!p && /^\d+$/.test(route.name)) p = store.db.prepare('SELECT id, name FROM players WHERE id = ?').get(Number(route.name));
        if (!p) return null;
        if (p.name.toLowerCase() !== route.name.toLowerCase() || route.name !== route.name.toLowerCase()) return { redirect: RL.url.player(p.name, route.cc) };
        return store.playerProfile(p.id, game);
      }
      case 'countries': return { rows: store.countryRanking({ game, cc: route.cc }) };
      case 'regions': return { rows: store.regionRanking({ game, cc: route.cc }) };
      case 'events': return { list: events.listEvents(30, game).map((e) => events.publicEvent(e, 0)) };
      case 'event': { const e = events.getEvent(route.id); if (e && e.game !== game) return { redirect: langPath(route, events.eventPath(e)) }; return e && e.status !== 'cancelled' ? { event: events.publicEvent(e, 50) } : null; }
      case 'eventRules': return { reviewHours: events.REVIEW_HOURS };
      case 'private': { const b = privateBoards.byCode(route.code); if (b && gameOfTrack(b.track_id) !== game) return { redirect: langPath(route, privateBoards.boardPath(b)) }; return b ? { board: privateBoards.publicBoard(b) } : null; }
      default: return {};
    }
  }

  // Resolves a URL into { status, redirect } or { status, route, data }
  function resolve(pathname, search) {
    // The game is the start of the address: /mk8/..., /fr/mk8/...
    const first = pathname.replace(/^\/fr(?=\/|$)/, '').split('/')[1];
    const game = OPEN_GAMES.find((g) => gamePath(g.id) === `/${first}`)?.id || DEFAULT_GAME;
    let route = RENDERERS[game].en.parseRoute(pathname, search);
    if (route.redirect) return { status: 301, redirect: route.redirect };
    let data = loadData(route);
    if (data?.redirect) return { status: 301, redirect: data.redirect };
    if (!data) { route = { view: 'notfound', lang: route.lang, game }; data = {}; }
    return { status: route.view === 'notfound' ? 404 : 200, route, data, search: search || '' };
  }

  // JSON inside <script>: "<" is escaped so the content can never close the tag
  const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

  function html(resolved) {
    const { route, data } = resolved;
    const lang = langOf(route);
    const RL = rendererOf(route);
    const Rs = RENDERERS[route.game || DEFAULT_GAME];
    const meta = metas[route.game || DEFAULT_GAME];
    const p = RL.page(route, data);
    // The same page in the other language (hreflang for search engines, and the language switch)
    const paths = { en: Rs.en.canonicalPath(route), fr: Rs.fr.canonicalPath(route) };
    const other = lang === 'fr' ? 'en' : 'fr';
    // Preview image made for this page (track record, player stats…), or the generic one
    let ogImage = `${base}/og-image.png`;
    // Private leaderboards are not indexed, but get their own preview when their link is shared
    if (og.enabled && (!p.noindex || p.og)) {
      try { ogImage = `${base}${og.urlFor(RL.canonicalPath(route), og.specFor(route, data, p, RL, meta))}`; } catch (e) { console.error('[og]', e.message); }
    }
    const head = [
      `<title>${esc(p.title)}</title>`,
      `<meta name="description" content="${esc(p.description)}">`,
      p.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(p.canonical)}">`,
      ...(p.noindex || route.view === 'notfound' ? [] : [
        `<link rel="alternate" hreflang="en" href="${esc(base + paths.en)}">`,
        `<link rel="alternate" hreflang="fr" href="${esc(base + paths.fr)}">`,
        `<link rel="alternate" hreflang="x-default" href="${esc(base + paths.en)}">`,
      ]),
      '<meta property="og:type" content="website">',
      `<meta property="og:locale" content="${lang === 'fr' ? 'fr_FR' : 'en_US'}">`,
      `<meta property="og:site_name" content="${esc(RL.SITE)}">`,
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
    // Language switch: same page (filters included) in the other language
    const q = resolved.search || '';
    const switchHref = (route.view === 'notfound' ? Rs[other].url.home() : paths[other].split('?')[0]) + q;
    const langLink = `<a class="lang-link" id="langSwitch" href="${esc(switchHref)}" hreflang="${other}" lang="${other}" title="${other === 'fr' ? 'Version française' : 'English version'}" aria-label="${other === 'fr' ? 'Version française' : 'English version'}">${other.toUpperCase()}</a>`;
    // Game switch: opens the window of public/js/app/games.js (in the bar, and in the menu on phones)
    const game = meta.games.find((g) => g.id === meta.game);
    const gameLabel = lang === 'fr' ? 'Changer de jeu' : 'Change game';
    const gameButton = (cls, text) => `<button class="${cls}" type="button" data-games aria-haspopup="dialog" title="${gameLabel}" aria-label="${gameLabel} (${esc(game.name)})">${text}</button>`;
    // Theme of the moment (seasonal themes): attribute on <html> + mobile browser bar colour
    const themeName = theme.name();
    return TEMPLATES[meta.game][lang]
      .replace('<html ', () => (themeName === 'default' ? '<html ' : `<html data-theme="${themeName}" `))
      .replace(/(<meta name="theme-color" content=")[^"]*/, (m, start) => start + theme.colors().bg)
      .replace('<!--GAME-->', () => gameButton('game-btn', `${esc(game.short)}<span aria-hidden="true">▾</span>`))
      .replace('<!--GAME_MENU-->', () => gameButton('nav-game', `🎮 ${gameLabel}`))
      .replace('<!--LANG-->', () => langLink)
      .replace('<!--LANG_FOOTER-->', () => `<a class="lang-footer" href="${esc(switchHref)}" hreflang="${other}" lang="${other}">${other === 'fr' ? 'Version française' : 'English version'}</a>`)
      .replace('<!--HEAD-->', () => head)
      .replace(`data-nav="${section}"`, `data-nav="${section}" class="active" aria-current="page"`)
      .replace('<!--APP-->', () => p.html)
      .replace('<!--META-->', () => safeJson(meta));
  }

  // ---------- sitemap.xml ----------
  function sitemap() {
    const urls = [];
    // Each page in English and in French, each listing both versions (hreflang)
    const fr = (loc) => (loc === '/' ? '/fr' : `/fr${loc}`);
    const add = (loc, lastmod, priority, frToo = true) => {
      const alt = frToo ? [['en', loc], ['fr', fr(loc)], ['x-default', loc]] : [];
      urls.push({ loc: `${base}${loc}`, lastmod, priority, alt });
      if (frToo) urls.push({ loc: `${base}${fr(loc)}`, lastmod, priority, alt });
    };
    const day = (d) => (d ? d.slice(0, 10) : undefined);

    const lastByTrack = Object.fromEntries(store.db.prepare(`SELECT track_id || ':' || cc AS k, MAX(reviewed_at) AS d
      FROM submissions WHERE status = 'approved' GROUP BY track_id, cc`).all().map((r) => [r.k, r.d]));
    for (const { id: game } of OPEN_GAMES) {
      const { url, h, GAME } = RENDERERS[game].en;
      const lastAll = store.db.prepare(`SELECT MAX(reviewed_at) AS d FROM submissions WHERE status = 'approved' AND ${store.inGame('track_id')}`).get({ game }).d;

      add(url.home(), day(lastAll), '1.0');
      for (const cc of GAME.ccs) {
        add(url.tracks(cc), day(lastAll), '0.9');
        add(url.players(cc), day(lastAll), '0.8');
        add(url.countries(cc), day(lastAll), '0.6');
        add(url.regions(cc), day(lastAll), '0.6');
        metas[game].tracks.forEach((t) => add(url.track(t.id, cc), day(lastByTrack[`${t.id}:${cc}`]), '0.8'));
      }
      store.db.prepare(`SELECT p.id, p.name, MAX(s.reviewed_at) AS d FROM players p
        JOIN submissions s ON s.player_id = p.id AND s.status = 'approved' AND ${store.inGame('s.track_id')} GROUP BY p.id ORDER BY p.id`).all({ game })
        .forEach((p) => add(url.player(p.name), day(p.d), '0.5'));
      // The 200cc profile is a page of its own: only for the players with a 200cc time
      if (GAME.ccs.includes(200)) {
        store.db.prepare(`SELECT p.id, p.name, MAX(s.reviewed_at) AS d FROM players p
          JOIN submissions s ON s.player_id = p.id AND s.status = 'approved' AND s.cc = 200 AND ${store.inGame('s.track_id')} GROUP BY p.id ORDER BY p.id`).all({ game })
          .forEach((p) => add(url.player(p.name, 200), day(p.d), '0.4'));
      }
      add(h('/activity'), day(lastAll), '0.6');
      add(h('/combos'), day(lastAll), '0.6');
      if (GAME.ccs.includes(200)) add(h('/combos?cc=200'), day(lastAll), '0.5');
      ['/submit', '/points', '/events'].forEach((u) => add(h(u), undefined, '0.3'));
    }
    // One page per contest, in its game (cancelled ones have no page)
    store.db.prepare("SELECT id, game FROM events WHERE status != 'cancelled' ORDER BY id").all()
      .forEach((e) => add(events.eventPath(e), undefined, '0.4'));
    // Legal texts and contest rules only exist in English (the French pages are not indexed)
    ['/terms', '/privacy', '/legal', '/events/rules'].forEach((u) => add(u, undefined, '0.3', false));

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.alt.map(([l, h]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(base + h)}"/>`).join('')}${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<priority>${u.priority}</priority></url>`).join('\n')}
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
    const RL = rendererOf(resolved.route);
    const p = RL.page(resolved.route, resolved.data);
    if (p.noindex && !p.og) return null;
    return og.image(og.specFor(resolved.route, resolved.data, p, RL, metas[resolved.route.game || DEFAULT_GAME]));
  }

  // Address (path) of the preview image of a page, or null: used by the Discord bot to put it in its embeds
  function ogUrl(pathname, search = '') {
    if (!og.enabled) return null;
    const resolved = resolve(pathname, search);
    if (resolved.status !== 200 || resolved.redirect) return null;
    const RL = rendererOf(resolved.route);
    const p = RL.page(resolved.route, resolved.data);
    if (p.noindex && !p.og) return null;
    return og.urlFor(RL.canonicalPath(resolved.route), og.specFor(resolved.route, resolved.data, p, RL, metas[resolved.route.game || DEFAULT_GAME]));
  }

  return { resolve, html, sitemap, robots, ogImage, ogUrl };
};
