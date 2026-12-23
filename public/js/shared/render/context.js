// Everything the pages share for one language: texts, links, flags, tracks, combos, charts, routing.
// createContext(meta, lang) returns them in one object (ctx), given to each page file.
import { makeUrl, esc, CUP_COLORS, fmt } from './core.js';

export function createContext(meta, lang = 'en') {
  // The game of these pages (src/game/games.js) and its number of tracks
  const GAME = meta.games.find((g) => g.id === meta.game);
  const N_TRACKS = meta.tracks.length;
  const CCS = GAME.ccs; // its engine classes: [150, 200], or [150]
  const gameRoot = (g) => g.url.replace(/\/$/, ''); // '' or '/mk8'
  const fr = lang === 'fr';
  // tr('English', 'Français'): the text of the page's language
  const tr = (en, frText) => (fr ? frText : en);
  const LOCALE = fr ? 'fr-FR' : 'en-GB';
  const LP = fr ? '/fr' : '';
  const P = `${LP}${gameRoot(GAME)}`;
  // Pages with the same text for every game: at the root of the site only
  const SHARED = /^\/(terms|privacy|legal|admin|events\/rules)(?=[?#]|$)/;
  // Internal link in the page's language and game
  const h = (path) => (path === '/' ? (P || '/') : `${SHARED.test(path) ? LP : P}${path}`);
  // A track link goes to the game of the track (its id starts with the prefix of the game, not shown in the address)
  const PREFIXED = meta.games.filter((g) => g.url && g.trackPrefix);
  const rootGame = meta.games.find((g) => g.url === '/');
  const trackPart = (L) => (id) => {
    const g = PREFIXED.find((x) => String(id).startsWith(x.trackPrefix)) || rootGame;
    return `${L}${gameRoot(g)}/track/${String(id).slice(g.trackPrefix.length)}`;
  };
  const urlsFor = (L) => makeUrl(`${L}${gameRoot(GAME)}`, trackPart(L), CCS);
  const url = urlsFor(LP);
  // The same page in another game (game choice of the player page)
  const urlInGame = (g) => makeUrl(`${LP}${gameRoot(g)}`, trackPart(LP), g.ccs);
  const num = (n) => Number(n || 0).toLocaleString(fr ? 'fr-FR' : 'en-US');
  const ordinal = (n) => { if (fr) return n === 1 ? '1er' : `${n}e`; const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const longDate = (d) => new Date(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const plural = (n, one, many) => (n === 1 || (fr && n === 0) ? one : many);
  const L = meta.legal;
  // Where the tracks of the game start and end
  const trackRange = tr(GAME.range || `from Mario Kart Stadium to the ${GAME.dlc}`, GAME.rangeFr || `du Mario Kart Stadium au ${GAME.dlcFr}`);
  const countryByCode = Object.fromEntries(meta.countries.map((c) => [c.code, c]));
  // Tracks and cups with their names in the page's language (nameEn kept for the search)
  const TRACKS = fr ? meta.tracks.map((t) => ({ ...t, name: t.nameFr || t.name, cup: t.cupFr || t.cup, nameEn: t.name })) : meta.tracks;
  const CUPS = fr && meta.cupsFr ? meta.cupsFr : meta.cups;
  const trackById = Object.fromEntries(TRACKS.map((t) => [t.id, t]));
  const trackBySlug = Object.fromEntries(TRACKS.map((t) => [t.slug, t]));
  // Tracks of the other games: by name only, followed by their game ("Water Park (MK8)")
  const otherTracks = Object.fromEntries((meta.otherTracks || []).map((t) => [t.id,
    `${fr ? t.nameFr || t.name : t.name} (${meta.games.find((g) => g.id === t.game)?.short})`]));
  const trackName = (id) => trackById[id]?.name || otherTracks[id] || id;
  const searchName = (t) => esc(`${t.name} ${t.nameEn || ''}`.trim().toLowerCase());
  const regionById = Object.fromEntries(meta.regions.map((r) => [r.id, r]));
  // Country names in French come from the browser / Node (Intl), regions from this list
  let frNames = null;
  try { frNames = fr && typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['fr'], { type: 'region' }) : null; } catch { frNames = null; }
  const countryName = (code) => { if (frNames && code) { try { return frNames.of(code) || countryByCode[code]?.name || code; } catch { /* unknown */ } } return countryByCode[code]?.name || code; };
  const REGION_FR = { europe: 'Europe', 'north-america': 'Amérique du Nord', 'south-america': 'Amérique du Sud', asia: 'Asie', africa: 'Afrique', oceania: 'Océanie', other: 'Autre' };
  const regionName = (id) => (fr ? REGION_FR[id] || REGION_FR.other : regionById[id]?.name || 'Other');

  const flag = (code) => (code ? `<img class="flag" src="/flags/${esc(code.toLowerCase())}.svg" alt="${esc(countryName(code))}" title="${esc(countryName(code))}" width="22" height="15" loading="lazy">` : '');
  const rank = (r) => `<span class="rank rank-${r <= 3 ? r : 'x'}">${r}</span>`;
  const playerLink = (id, name, cc) => `<a class="player-link" href="${url.player(name, cc)}">${esc(name)}</a>`;
  const proofHref = (r) => r.proof_url || (r.proof_file ? `/uploads/${r.proof_file}` : null);
  // Share button of a time (opens the share window in the browser)
  const SHARE_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M18 16.1c-.8 0-1.4.3-2 .8l-7.1-4.2c.1-.2.1-.5.1-.7s0-.5-.1-.7L16 7.2c.5.5 1.2.8 2 .8 1.7 0 3-1.3 3-3s-1.3-3-3-3-3 1.3-3 3c0 .2 0 .5.1.7L8 9.8C7.5 9.3 6.8 9 6 9c-1.7 0-3 1.3-3 3s1.3 3 3 3c.8 0 1.5-.3 2-.8l7.1 4.2c-.1.2-.1.4-.1.6 0 1.6 1.3 2.9 2.9 2.9s2.9-1.3 2.9-2.9-1.2-2.9-2.8-2.9z"/></svg>';
  const shareBtn = (r) => (r.id ? `<button type="button" class="share-btn" data-share="${r.id}" title="${tr('Share this time', 'Partager ce temps')}" aria-label="${tr('Share this time', 'Partager ce temps')}">${SHARE_ICON}</button>` : '');
  // "View": opens the time window (proof played on the site, lap splits) in the browser, the proof itself without JavaScript
  // (X / Twitter posts cannot be shown inside the site: their link opens the post directly)
  const xLink = (href) => /^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\//i.test(href);
  const proofCell = (r) => { const href = proofHref(r); return href ? `<a class="proof" href="${esc(href)}"${r.id && !xLink(href) ? ` data-time="${r.id}"` : ''} target="_blank" rel="noopener noreferrer nofollow">${tr('View', 'Voir')}${xLink(href) ? ' ↗' : ' ▸'}</a>` : ''; };
  // Track image, or a placeholder in the cup's colours when public/tracks has no image for it
  const cupColor = (t) => CUP_COLORS[t.cupIndex] || '#e5352b';
  const initials = (name) => name.replace(/^(Wii|GBA|DS|3DS|N64|GCN|SNES|Tour)\s+/, '').split(/[\s-]+/).filter(Boolean)
    .slice(0, 3).map((w) => w[0]).join('').toUpperCase();
  const trackImage = (t, cls = 'track-img') => (t.image
    ? `<span class="${cls}"><img src="${esc(t.image)}" alt="" loading="lazy" decoding="async"></span>`
    : `<span class="${cls} track-ph" style="--c:${cupColor(t)}" aria-hidden="true"><b>${esc(initials(t.name))}</b></span>`);
  // ---------- Combos (character, body, tires, glider; character and kart in Mario Kart DS, or vehicle in Mario Kart Wii and World) ----------
  const ONE_KART = !meta.parts.tires; // karts (and bikes) in one piece
  const VEHICLE = GAME.bikes ? tr('vehicle', 'véhicule') : 'kart'; // its name in the texts
  const PART_KINDS = [['character', tr('Character', 'Personnage')], ['body', ONE_KART ? VEHICLE[0].toUpperCase() + VEHICLE.slice(1) : tr('Body', 'Carrosserie')], ['tires', tr('Tires', 'Roues')], ['glider', tr('Glider', 'Aile')]]
    .filter(([k]) => meta.parts[k]);
  // The parts of a full combo, for the texts
  const comboText = ONE_KART ? tr(`character and ${VEHICLE}`, `personnage et ${VEHICLE}`) : tr('character, body, tires and glider', 'personnage, carrosserie, roues et aile');
  // Combo parts with their names in the page's language; the search accepts both languages
  const PARTS = Object.fromEntries(Object.entries(meta.parts || {}).map(([k, list]) => [k, list.map((p) => ({
    ...p, name: fr ? p.nameFr || p.name : p.name, search: `${p.name} ${p.nameFr || ''}`.toLowerCase(),
  }))]));
  const partById = {};
  Object.values(PARTS).forEach((list) => list.forEach((p) => { partById[p.id] = p; }));
  const partIcon = (id, cls = 'part') => {
    const p = partById[id];
    if (!p) return '';
    return p.image ? `<img class="${cls}" src="${esc(p.image)}" alt="${esc(p.name)}" title="${esc(p.name)}" width="28" height="28" loading="lazy" decoding="async">`
      : `<span class="${cls} part-ph" title="${esc(p.name)}">${esc(p.name.slice(0, 2))}</span>`;
  };
  const hasCombo = (r) => PART_KINDS.some(([k]) => r[k]);
  const comboCell = (r) => (hasCombo(r) ? `<span class="combo">${PART_KINDS.map(([k]) => partIcon(r[k])).join('')}</span>` : '<span class="muted">—</span>');

  const recordsPill = (n) => (n ? `<span class="pill pill-wr">🏆 ${n}</span>` : '0');
  const empty = (title, text) => `<div class="card empty"><b>${title}</b>${text}</div>`;
  const sqlDate = (d) => new Date(`${String(d).replace(' ', 'T')}Z`);
  const shortDate = (d) => sqlDate(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  // Date and time (UTC), for contests that last a few hours
  const shortDateTime = (d) => sqlDate(d).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  const secs = (ms) => `${(ms / 1000).toFixed(3)}s`;
  // When a time was set: "3 days ago" / "il y a 3 jours" (the date after 30 days), full date and time on hover.
  // <time data-ago> is refreshed every minute by the browser (public/js/app/main.js)
  let RTF = null;
  try { RTF = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto', style: 'short' }); } catch { RTF = null; }
  const agoText = (d, now = Date.now()) => {
    const t = sqlDate(d).getTime();
    const s = Math.max(0, (now - t) / 1000);
    if (!RTF || s >= 30 * 86400) return shortDate(d);
    if (s < 60) return tr('just now', 'à l’instant');
    if (s < 3600) return RTF.format(-Math.floor(s / 60), 'minute');
    if (s < 86400) return RTF.format(-Math.floor(s / 3600), 'hour');
    return RTF.format(-Math.floor(s / 86400), 'day');
  };
  const fullDate = (d) => sqlDate(d).toLocaleString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
  const ago = (d) => (d ? `<time class="ago" datetime="${sqlDate(d).toISOString()}" title="${esc(fullDate(d))}" data-ago>${esc(agoText(d))}</time>` : '<span class="muted">—</span>');

  // Time progression as a step line (faster = lower). points: [{ date, time_ms, label }], oldest first.
  // Each point has a tooltip; the same values are listed in a table next to the chart.
  // withTime: hours on the axis and in the tooltips (short contests)
  function progressChart(points, caption, { withTime = false } = {}) {
    if (points.length < 2) return '';
    const when = withTime ? shortDateTime : shortDate;
    const W = 640; const H = 220; const P = { l: 64, r: 16, t: 14, b: 28 };
    const xs = points.map((p) => sqlDate(p.date).getTime());
    // The chart ends at the last time: no line drawn past it
    const x0 = xs[0]; const x1 = xs[xs.length - 1]; const xr = (x1 - x0) || 1;
    const ys = points.map((p) => p.time_ms);
    const lo = Math.min(...ys); const hi = Math.max(...ys); const pad = Math.max((hi - lo) * 0.12, 50);
    const y0 = lo - pad; const y1 = hi + pad;
    const X = (t) => P.l + ((t - x0) / xr) * (W - P.l - P.r);
    const Y = (ms) => P.t + ((y1 - ms) / (y1 - y0)) * (H - P.t - P.b); // faster times lower on the chart
    let d = `M${X(xs[0]).toFixed(1)},${Y(ys[0]).toFixed(1)}`;
    for (let i = 1; i < points.length; i++) d += `H${X(xs[i]).toFixed(1)}V${Y(ys[i]).toFixed(1)}`;
    // Round tick values (0.5 s, 1 s, 2 s, 5 s…)
    const step = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 30000, 60000].find((v) => (y1 - y0) / v <= 5) || 60000;
    const ticks = []; for (let t = Math.ceil(y0 / step) * step; t <= y1; t += step) ticks.push(t);
    const tickLabel = (t) => fmt(t).replace(/\.?0+$/, '');
    const xTicks = xr > (withTime ? 6 * 3600000 : 2 * 86400000) ? [x0, x0 + xr / 2, x1] : xr > 0 ? [x0, x1] : [x0];
    return `<figure class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(caption)}">
      ${ticks.map((t) => `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/><text class="axis" x="${P.l - 8}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end">${tickLabel(t)}</text>`).join('')}
      ${xTicks.map((t, i) => `<text class="axis" x="${X(t).toFixed(1)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}">${when(new Date(t).toISOString().replace('T', ' ').slice(0, 19))}</text>`).join('')}
      <path class="line" d="${d}"/>
      ${points.map((p, i) => `<g class="pt"><circle class="hit" cx="${X(xs[i]).toFixed(1)}" cy="${Y(ys[i]).toFixed(1)}" r="12"/><circle class="dot" cx="${X(xs[i]).toFixed(1)}" cy="${Y(ys[i]).toFixed(1)}" r="4.5"/><title>${esc(`${fmt(p.time_ms)} · ${when(p.date)}${p.label ? ` · ${p.label}` : ''}`)}</title></g>`).join('')}
    </svg><figcaption class="muted small">${esc(caption)}</figcaption></figure>`;
  }

  // Engine class switch: real links, so they work without JavaScript and can be crawled (none with a single class)
  const ccToggle = (cc, hrefFor) => (CCS.length < 2 ? '' : `<nav class="seg" aria-label="${tr('Engine class', 'Cylindrée')}">${CCS.map((c) =>
    `<a href="${hrefFor(c)}" class="${Number(cc) === c ? 'on' : ''}"${Number(cc) === c ? ' aria-current="page"' : ''}>${c}cc</a>`).join('')}</nav>`);
  // "150cc and 200cc", or "150cc"
  const ccList = (and = tr('and', 'et')) => CCS.map((c) => `${c}cc`).join(` ${and} `);
  const sortedCountries = fr ? meta.countries.map((c) => ({ code: c.code, name: countryName(c.code) })).sort((a, b) => a.name.localeCompare(b.name, 'fr')) : meta.countries;
  const countryOptions = (selected, placeholder = tr('All countries', 'Tous les pays')) => `<option value="">${placeholder}</option>${sortedCountries.map((c) =>
    `<option value="${c.code}" ${c.code === selected ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}`;
  const regionSelect = (region) => `<select id="region" aria-label="${tr('Region', 'Région')}"><option value="">${tr('All regions', 'Toutes les régions')}</option>${meta.regions
    .map((r) => `<option value="${r.id}" ${r.id === region ? 'selected' : ''}>${esc(regionName(r.id))}</option>`).join('')}</select>`;

  // ---------- Routing (shared by server and browser) ----------
  function parseRoute(pathname, search) {
    const q = new URLSearchParams(search || '');
    const askedCc = CCS.length > 1 && CCS.includes(Number(q.get('cc'))) ? Number(q.get('cc')) : null; // class given in the address
    const cc = askedCc || 150;
    const country = countryByCode[(q.get('country') || '').toUpperCase()] ? q.get('country').toUpperCase() : '';
    const region = regionById[q.get('region')] ? q.get('region') : '';
    let parts;
    try { parts = pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { return { view: 'notfound' }; }
    // /fr/... : French version of the same page
    const lang = parts[0] === 'fr' ? 'fr' : 'en';
    if (lang === 'fr') parts.shift();
    // /mk8/... : pages of that game (the pages of another game are not known here)
    const root = gameRoot(GAME).slice(1);
    if (root) { if (parts[0] === root) parts.shift(); else return { view: 'notfound', lang, game: meta.game }; }
    const L = lang === 'fr' ? '/fr' : '';
    // Same texts for every game: one address, at the root of the site
    if (root && SHARED.test(`/${parts.join('/')}`)) return { redirect: `${L}/${parts.join('/')}${search || ''}` };
    const u = urlsFor(L);
    const route = parseParts(parts, q, { cc, askedCc, country, region, u });
    return route.redirect ? route : { ...route, lang, game: meta.game };
  }
  const privateCode = (c) => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  function parseParts(parts, q, { cc, askedCc, country, region, u }) {
    const [p0 = '', p1, p2] = parts;
    const n = parts.length;
    if (n === 0) return { view: 'home' };
    if (n === 1 && p0 === 'tracks') return { view: 'tracks', cc };
    if (p0 === 'track' && Object.hasOwn(trackBySlug, p1 || '')) {
      const { id } = trackBySlug[p1];
      if (n === 2) return { redirect: u.track(id, 150) };
      if (n === 3 && CCS.some((c) => p2 === `${c}cc`)) return { view: 'track', id, cc: parseInt(p2, 10), country, region };
    }
    if (n === 1 && p0 === 'players') return { view: 'players', cc, country, region };
    if (n === 2 && p0 === 'player' && p1) return { view: 'player', name: p1, cc };
    if (n === 1 && p0 === 'countries') return { view: 'countries', cc };
    if (n === 1 && p0 === 'regions') return { view: 'regions', cc };
    if (n === 1 && p0 === 'submit') return { view: 'submit', track: Object.hasOwn(trackBySlug, q.get('track') || '') ? trackBySlug[q.get('track')].id : '', fresh: q.has('new'), private: privateCode(q.get('private')),
      event: /^\d{1,9}$/.test(q.get('event') || '') ? Number(q.get('event')) : null, pickCc: askedCc };
    if (n === 1 && p0 === 'private') return { view: 'privateHome' };
    if (n === 2 && p0 === 'private' && privateCode(p1)) {
      // One address per leaderboard: the code in capitals
      if (p1 !== privateCode(p1)) return { redirect: u.private(privateCode(p1)) };
      return { view: 'private', code: p1 };
    }
    if (n === 1 && ['terms', 'privacy', 'legal', 'points'].includes(p0)) return { view: p0 };
    if (n === 1 && p0 === 'account') return { view: 'account', error: q.get('error') || '' };
    if (n === 1 && p0 === 'admin') return { view: 'admin' };
    if (n === 1 && p0 === 'activity') {
      const type = ['records', 'wr', 'rr', 'nr', 'pb', 'new'].includes(q.get('type')) ? q.get('type') : 'all';
      const before = /^\d{1,9}$/.test(q.get('before') || '') ? Number(q.get('before')) : null;
      return { view: 'activity', type, cc: askedCc, before };
    }
    if (n === 1 && p0 === 'combos') {
      return { view: 'combos', cc, scope: ['top10', 'wr'].includes(q.get('scope')) ? q.get('scope') : 'all' };
    }
    if (n === 1 && p0 === 'events') return { view: 'events' };
    if (n === 2 && p0 === 'events' && p1 === 'rules') return { view: 'eventRules' };
    if (n === 2 && p0 === 'events' && /^\d+$/.test(p1)) return { view: 'event', id: Number(p1) };
    return { view: 'notfound' };
  }

  // Canonical URL of a route: filters are not part of it, the engine class is
  function canonicalPath(route) {
    switch (route.view) {
      case 'home': return h('/');
      case 'tracks': return url.tracks(route.cc);
      case 'track': return url.track(route.id, route.cc);
      case 'players': return url.players(route.cc);
      case 'player': return url.player(route.name, route.cc);
      case 'countries': return url.countries(route.cc);
      case 'regions': return url.regions(route.cc);
      case 'combos': return h(route.cc === 200 ? '/combos?cc=200' : '/combos');
      case 'events': return h('/events');
      case 'eventRules': return h('/events/rules');
      case 'event': return h(`/events/${route.id}`);
      case 'submit': return h('/submit');
      case 'private': return url.private(route.code);
      case 'privateHome': return url.private();
      default: return h(`/${route.view}`);
    }
  }

  // Old links of the form /#/track/xxx
  function fromLegacyHash(hash) {
    if (!hash || !hash.startsWith('#/')) return null;
    const [path, query] = hash.slice(1).split('?');
    const m = /^\/track\/([^/]+)$/.exec(path);
    return m ? url.track(m[1], 150) : `${path}${query ? `?${query}` : ''}`;
  }

  // ---------- Pages ----------
  // Each page returns { html, title, description, crumbs, jsonLd, noindex }
  const SITE = GAME.site || L.siteName;
  const suffix = ` | ${SITE}`;
  const crumb = (name, path) => ({ name, path });

  return { GAMES: meta.games.filter((g) => g.url), GAME, N_TRACKS, CCS, ccList, trackRange, urlInGame, LP, lang, fr, tr, LOCALE, P, h, url, num, ordinal, longDate, plural, L, countryByCode, TRACKS, CUPS, trackById,
    trackName, searchName, regionById, frNames, countryName, REGION_FR, regionName, flag, rank, playerLink, proofHref,
    SHARE_ICON, shareBtn, proofCell, cupColor, initials, trackImage, PART_KINDS, ONE_KART, VEHICLE, comboText, PARTS, partById, partIcon, hasCombo,
    comboCell, recordsPill, empty, sqlDate, shortDate, shortDateTime, secs, ago, agoText, fullDate, progressChart, ccToggle, sortedCountries,
    countryOptions, regionSelect, parseRoute, privateCode, parseParts, canonicalPath, fromLegacyHash, SITE, suffix,
    crumb };
}
