/* MK8DX Times — page rendering shared by the server (HTML for search engines) and the browser.
   Every function is pure: data in, HTML string out. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MK8Render = factory();
}(typeof self !== 'undefined' ? self : this, () => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fmt(ms) {
    const m = Math.floor(ms / 60000); const s = Math.floor((ms % 60000) / 1000); const x = ms % 1000;
    return `${m}:${String(s).padStart(2, '0')}.${String(x).padStart(3, '0')}`;
  }
  const gap = (ms, wr) => (ms === wr ? '' : `+${((ms - wr) / 1000).toFixed(3)}`);
  const num = (n) => Number(n || 0).toLocaleString('en-US');
  const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const longDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  const DISCORD_ICON = '<svg class="btn-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.44.87-.6 1.25a18.27 18.27 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.74 19.74 0 0 0-4.89 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.89.08.08 0 0 1-.01-.13l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01l.37.29a.08.08 0 0 1-.01.13c-.6.35-1.22.65-1.87.89a.08.08 0 0 0-.04.11c.36.7.78 1.36 1.23 1.99a.08.08 0 0 0 .08.03 19.84 19.84 0 0 0 6-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03zM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42zm7.97 0c-1.18 0-2.15-1.08-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42z"/></svg>';
  const REGION_ICONS = { europe: '🌍', africa: '🌍', 'north-america': '🌎', 'south-america': '🌎', asia: '🌏', oceania: '🌏' };
  const CUP_COLORS = ['#e5352b', '#ff8a00', '#ffc928', '#a855f7', '#2d8cff', '#ffd34d', '#2ecc71', '#f97316', '#38bdf8', '#eab308', '#22c55e', '#f43f5e',
    '#fbbf24', '#ec4899', '#a3e635', '#60a5fa', '#94a3b8', '#818cf8', '#fb7185', '#34d399', '#c084fc', '#f472b6', '#d97706', '#4ade80'];

  // ---------- URLs ----------
  const withQuery = (path, params) => {
    const q = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false);
    return q.length ? `${path}?${q.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}` : path;
  };
  const ccParam = (cc) => (Number(cc) === 200 ? 200 : undefined); // 150cc is the default, no parameter
  // P is the language prefix: '' for English, '/fr' for French
  const makeUrl = (P) => ({
    home: () => P || '/',
    tracks: (cc) => withQuery(`${P}/tracks`, { cc: ccParam(cc) }),
    track: (id, cc = 150, f = {}) => withQuery(`${P}/track/${id}/${Number(cc) === 200 ? 200 : 150}cc`, { country: f.country, region: f.region }),
    players: (cc, f = {}) => withQuery(`${P}/players`, { cc: ccParam(cc), country: f.country, region: f.region }),
    // Player pages use the name (lowercase): /player/zerbaib
    player: (name, cc) => withQuery(`${P}/player/${encodeURIComponent(String(name).toLowerCase())}`, { cc: ccParam(cc) }),
    countries: (cc) => withQuery(`${P}/countries`, { cc: ccParam(cc) }),
    regions: (cc) => withQuery(`${P}/regions`, { cc: ccParam(cc) }),
    submit: (track, privateCode, event, cc) => withQuery(`${P}/submit`, { track, cc: [150, 200].includes(Number(cc)) ? Number(cc) : undefined, private: privateCode, event }),
    private: (code) => (code ? `${P}/private/${encodeURIComponent(code)}` : `${P}/private`),
  });
  const LANGS = ['en', 'fr'];
  // Language of a path (/fr/... is French) and the same page in the other language
  const langOf = (pathname) => (/^\/fr(\/|$)/.test(pathname) ? 'fr' : 'en');
  const switchLang = (pathname, lang) => {
    const bare = pathname.replace(/^\/fr(?=\/|$)/, '') || '/';
    return lang === 'fr' ? (bare === '/' ? '/fr' : `/fr${bare}`) : bare;
  };

  return function createRenderer(meta, lang = 'en') {
    const fr = lang === 'fr';
    // tr('English', 'Français'): the text of the page's language
    const tr = (en, frText) => (fr ? frText : en);
    const LOCALE = fr ? 'fr-FR' : 'en-GB';
    const P = fr ? '/fr' : '';
    const h = (path) => (path === '/' ? (P || '/') : `${P}${path}`); // internal link in the page's language
    const url = makeUrl(P);
    const num = (n) => Number(n || 0).toLocaleString(fr ? 'fr-FR' : 'en-US');
    const ordinal = (n) => { if (fr) return n === 1 ? '1er' : `${n}e`; const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
    const longDate = (d) => new Date(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const plural = (n, one, many) => (n === 1 || (fr && n === 0) ? one : many);
    const L = meta.legal;
    const countryByCode = Object.fromEntries(meta.countries.map((c) => [c.code, c]));
    // Tracks and cups with their names in the page's language (nameEn kept for the search)
    const TRACKS = fr ? meta.tracks.map((t) => ({ ...t, name: t.nameFr || t.name, cup: t.cupFr || t.cup, nameEn: t.name })) : meta.tracks;
    const CUPS = fr && meta.cupsFr ? meta.cupsFr : meta.cups;
    const trackById = Object.fromEntries(TRACKS.map((t) => [t.id, t]));
    const trackName = (id) => trackById[id]?.name || id;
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
    const proofCell = (r) => { const href = proofHref(r); return href ? `<a class="proof" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow">${tr('View', 'Voir')} ▸</a>` : ''; };
    // Track image, or a placeholder in the cup's colours when public/tracks has no image for it
    const cupColor = (t) => CUP_COLORS[t.cupIndex] || '#e5352b';
    const initials = (name) => name.replace(/^(Wii|GBA|DS|3DS|N64|GCN|SNES|Tour)\s+/, '').split(/[\s-]+/).filter(Boolean)
      .slice(0, 3).map((w) => w[0]).join('').toUpperCase();
    const trackImage = (t, cls = 'track-img') => (t.image
      ? `<span class="${cls}"><img src="${esc(t.image)}" alt="" loading="lazy" decoding="async"></span>`
      : `<span class="${cls} track-ph" style="--c:${cupColor(t)}" aria-hidden="true"><b>${esc(initials(t.name))}</b></span>`);
    // ---------- Combos (character, body, tires, glider) ----------
    const PART_KINDS = [['character', tr('Character', 'Personnage')], ['body', tr('Body', 'Carrosserie')], ['tires', tr('Tires', 'Roues')], ['glider', tr('Glider', 'Aile')]];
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

    // Engine class switch: real links, so they work without JavaScript and can be crawled
    const ccToggle = (cc, hrefFor) => `<nav class="seg" aria-label="${tr('Engine class', 'Cylindrée')}">${[150, 200].map((c) =>
      `<a href="${hrefFor(c)}" class="${Number(cc) === c ? 'on' : ''}"${Number(cc) === c ? ' aria-current="page"' : ''}>${c}cc</a>`).join('')}</nav>`;
    const sortedCountries = fr ? meta.countries.map((c) => ({ code: c.code, name: countryName(c.code) })).sort((a, b) => a.name.localeCompare(b.name, 'fr')) : meta.countries;
    const countryOptions = (selected, placeholder = tr('All countries', 'Tous les pays')) => `<option value="">${placeholder}</option>${sortedCountries.map((c) =>
      `<option value="${c.code}" ${c.code === selected ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}`;
    const regionSelect = (region) => `<select id="region" aria-label="${tr('Region', 'Région')}"><option value="">${tr('All regions', 'Toutes les régions')}</option>${meta.regions
      .map((r) => `<option value="${r.id}" ${r.id === region ? 'selected' : ''}>${esc(regionName(r.id))}</option>`).join('')}</select>`;

    // ---------- Routing (shared by server and browser) ----------
    function parseRoute(pathname, search) {
      const q = new URLSearchParams(search || '');
      const cc = q.get('cc') === '200' ? 200 : 150;
      const country = countryByCode[(q.get('country') || '').toUpperCase()] ? q.get('country').toUpperCase() : '';
      const region = regionById[q.get('region')] ? q.get('region') : '';
      let parts;
      try { parts = pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { return { view: 'notfound' }; }
      // /fr/... : French version of the same page
      const lang = parts[0] === 'fr' ? 'fr' : 'en';
      if (lang === 'fr') parts.shift();
      const u = makeUrl(lang === 'fr' ? '/fr' : '');
      const route = parseParts(parts, q, { cc, country, region, u });
      return route.redirect ? route : { ...route, lang };
    }
    const privateCode = (c) => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    function parseParts(parts, q, { cc, country, region, u }) {
      const [p0 = '', p1, p2] = parts;
      const n = parts.length;
      if (n === 0) return { view: 'home' };
      if (n === 1 && p0 === 'tracks') return { view: 'tracks', cc };
      if (p0 === 'track' && trackById[p1]) {
        if (n === 2) return { redirect: u.track(p1, 150) };
        if (n === 3 && /^(150|200)cc$/.test(p2)) return { view: 'track', id: p1, cc: parseInt(p2, 10), country, region };
      }
      if (n === 1 && p0 === 'players') return { view: 'players', cc, country, region };
      if (n === 2 && p0 === 'player' && p1) return { view: 'player', name: p1, cc };
      if (n === 1 && p0 === 'countries') return { view: 'countries', cc };
      if (n === 1 && p0 === 'regions') return { view: 'regions', cc };
      if (n === 1 && p0 === 'submit') return { view: 'submit', track: trackById[q.get('track')] ? q.get('track') : '', fresh: q.has('new'), private: privateCode(q.get('private')),
        event: /^\d{1,9}$/.test(q.get('event') || '') ? Number(q.get('event')) : null, pickCc: ['150', '200'].includes(q.get('cc')) ? Number(q.get('cc')) : null };
      if (n === 1 && p0 === 'private') return { view: 'privateHome' };
      if (n === 2 && p0 === 'private' && privateCode(p1)) {
        // One address per leaderboard: the code in capitals
        if (p1 !== privateCode(p1)) return { redirect: u.private(privateCode(p1)) };
        return { view: 'private', code: p1 };
      }
      if (n === 1 && ['terms', 'privacy', 'legal', 'points'].includes(p0)) return { view: p0 };
      if (n === 1 && p0 === 'account') return { view: 'account', error: q.get('error') || '' };
      if (n === 1 && p0 === 'admin') return { view: 'admin' };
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
    const SITE = L.siteName;
    const suffix = ` | ${SITE}`;
    const crumb = (name, path) => ({ name, path });

    function home(route, { recent, stats: s }) {
      return {
        title: tr(`${SITE} – Mario Kart 8 Deluxe Time Trial Leaderboard & Records`, `${SITE} – Classement et records contre-la-montre Mario Kart 8 Deluxe`),
        description: tr(`Mario Kart 8 Deluxe time trial leaderboard: world records and rankings in 150cc and 200cc on all 96 tracks. ${num(s.approved)} verified times from ${num(s.players)} players in ${num(s.countries)} countries.`,
          `Classement contre-la-montre Mario Kart 8 Deluxe : records du monde et classements en 150cc et 200cc sur les 96 circuits. ${num(s.approved)} temps vérifiés de ${num(s.players)} joueurs dans ${num(s.countries)} pays.`),
        crumbs: [],
        jsonLd: [{
          '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, url: `${L.siteUrl}${h('/')}`, inLanguage: lang,
          description: tr('Community time trial leaderboard for Mario Kart 8 Deluxe (150cc and 200cc).', 'Classement communautaire contre-la-montre pour Mario Kart 8 Deluxe (150cc et 200cc).'),
        }, {
          '@context': 'https://schema.org', '@type': 'Organization', name: SITE, url: `${L.siteUrl}/`, logo: `${L.siteUrl}/logo.png`,
        }],
        html: `
    <section class="hero">
      <div class="card hero-main">
        <h1>${tr('The Mario Kart 8 Deluxe <span>time trial</span> leaderboard', 'Le classement <span>contre-la-montre</span> de Mario Kart 8 Deluxe')}</h1>
        <p>${tr('Submit your best times in 150cc and 200cc on all 96 tracks. Every time is checked by our moderators before it shows up on the leaderboard.',
    'Envoie tes meilleurs temps en 150cc et 200cc sur les 96 circuits. Chaque temps est vérifié par nos modérateurs avant d’apparaître au classement.')}</p>
        <div class="toolbar">
          <a class="btn btn-primary" href="${h('/submit')}">${tr('Submit a time', 'Envoyer un temps')}</a>
          <a class="btn" href="${h('/tracks')}">${tr('Browse tracks', 'Voir les circuits')}</a>
          ${L.discordInvite ? `<a class="btn btn-discord" href="${esc(L.discordInvite)}" target="_blank" rel="noopener">${DISCORD_ICON}${tr('Join the Discord', 'Rejoindre le Discord')}</a>` : ''}
        </div>
      </div>
      <div class="stats">
        <div class="card stat"><b>${num(s.players)}</b><span>${tr('ranked players', 'joueurs classés')}</span></div>
        <div class="card stat"><b>${num(s.approved)}</b><span>${tr('approved times', 'temps validés')}</span></div>
        <div class="card stat"><b>${num(s.countries)}</b><span>${tr('countries', 'pays')}</span></div>
        <div class="card stat"><b>${num(s.pending)}</b><span>${tr('awaiting review', 'en attente')}</span></div>
      </div>
    </section>
    <h2 class="section-title">${tr('Latest approved times', 'Derniers temps validés')}</h2>
    ${recent.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>${tr('Player', 'Joueur')}</th><th>${tr('Track', 'Circuit')}</th><th>${tr('Class', 'Cylindrée')}</th><th class="num">${tr('Time', 'Temps')}</th></tr></thead>
      <tbody>${recent.map((r) => `<tr>
        <td>${flag(r.country)}${playerLink(r.player_id, r.name, r.cc)}</td>
        <td><a class="player-link" href="${url.track(r.track_id, r.cc)}">${esc(trackById[r.track_id]?.name)}</a></td>
        <td><span class="pill pill-cc">${r.cc}cc</span></td>
        <td class="num time">${fmt(r.time_ms)}</td></tr>`).join('')}</tbody></table></div>`
    : empty(tr('No times yet', 'Aucun temps pour l’instant'), tr('Be the first to submit one!', 'Sois le premier à en envoyer un !'))}
    <section class="about">
      <h2 class="section-title">${tr('A Mario Kart 8 Deluxe leaderboard for every player', 'Un classement Mario Kart 8 Deluxe pour tous les joueurs')}</h2>
      <div class="about-grid">
        <div class="card card-pad">
          <h3>${tr('All 96 tracks, 150cc and 200cc', 'Les 96 circuits, en 150cc et 200cc')}</h3>
          <p>${tr(`Every Mario Kart 8 Deluxe track has its own time trial leaderboard in 150cc and 200cc, from Mario Kart Stadium to the
            Booster Course Pass. See the <a href="${url.tracks(150)}">150cc world records</a> or the <a href="${url.tracks(200)}">200cc world records</a> on every track.`,
    `Chaque circuit de Mario Kart 8 Deluxe a son propre classement contre-la-montre en 150cc et en 200cc, du Mario Kart Stadium au
            Pass circuits additionnels. Découvre les <a href="${url.tracks(150)}">records du monde en 150cc</a> ou les <a href="${url.tracks(200)}">records en 200cc</a> sur chaque circuit.`)}</p>
        </div>
        <div class="card card-pad">
          <h3>${tr('Verified times', 'Des temps vérifiés')}</h3>
          <p>${tr(`Each time is sent with a video or screenshot proof and checked by a moderator before it appears on the leaderboard.
            Players confirm their identity with Discord, so nobody can post times under your name. <a href="${h('/submit')}">Submit your time</a>.`,
    `Chaque temps est envoyé avec une preuve (vidéo ou capture d’écran) et vérifié par un modérateur avant d’apparaître au classement.
            Les joueurs confirment leur identité avec Discord : personne ne peut envoyer de temps sous ton pseudo. <a href="${h('/submit')}">Envoie ton temps</a>.`)}</p>
        </div>
        <div class="card card-pad">
          <h3>${tr('Rankings by player, country and region', 'Classements par joueur, pays et région')}</h3>
          <p>${tr(`Points reward both speed and the number of tracks played. Compare the best <a href="${h('/players')}">Mario Kart 8 Deluxe players</a>,
            <a href="${h('/countries')}">countries</a> and <a href="${h('/regions')}">regions</a> (Europe, the Americas, Asia…). <a href="${h('/points')}">How points work</a>.`,
    `Les points récompensent la vitesse et le nombre de circuits joués. Compare les meilleurs <a href="${h('/players')}">joueurs de Mario Kart 8 Deluxe</a>,
            <a href="${h('/countries')}">pays</a> et <a href="${h('/regions')}">régions</a> (Europe, Amériques, Asie…). <a href="${h('/points')}">Comment marchent les points</a>.`)}</p>
        </div>
      </div>
    </section>`,
      };
    }

    function tracks(route, { records }) {
      const { cc } = route;
      const wr = Object.fromEntries(records.map((r) => [r.track_id, r]));
      const byCup = CUPS.map((cup, i) => ({ cup, i, list: TRACKS.filter((t) => t.cupIndex === i) }));
      return {
        title: tr(`Mario Kart 8 Deluxe ${cc}cc World Records – All 96 Tracks${suffix}`, `Records du monde Mario Kart 8 Deluxe en ${cc}cc – Les 96 circuits${suffix}`),
        description: tr(`Current ${cc}cc time trial record on every Mario Kart 8 Deluxe track, from Mario Kart Stadium to the Booster Course Pass. Click a track for the full leaderboard.`,
          `Le record contre-la-montre actuel en ${cc}cc sur chaque circuit de Mario Kart 8 Deluxe, du Mario Kart Stadium au Pass circuits additionnels. Clique sur un circuit pour voir son classement complet.`),
        crumbs: [crumb(tr('Tracks', 'Circuits'), url.tracks(cc))],
        html: `
    <div class="page-head"><div><h1>${tr(`Mario Kart 8 Deluxe ${cc}cc world records`, `Records du monde Mario Kart 8 Deluxe en ${cc}cc`)}</h1><p>${tr(`The current ${cc}cc time trial record on all 96 tracks, base game and Booster Course Pass. Click a track to see its full leaderboard.`,
      `Le record contre-la-montre actuel en ${cc}cc sur les 96 circuits, jeu de base et Pass circuits additionnels. Clique sur un circuit pour voir son classement complet.`)}</p></div>
      <div class="toolbar"><input id="q" type="search" placeholder="${tr('Search a track…', 'Chercher un circuit…')}" aria-label="${tr('Search a track', 'Chercher un circuit')}">${ccToggle(cc, url.tracks)}</div></div>
    <div id="cups">${byCup.map(({ cup, i, list }) => `
      <section class="cup" data-cup>
        <h2><span style="color:${CUP_COLORS[i]}" aria-hidden="true">●</span>${esc(cup)}${i >= 12 ? ' <span class="pill">Booster Pass</span>' : ''}</h2>
        <div class="tracks">${list.map((t) => {
          const r = wr[t.id];
          return `<a class="track" href="${url.track(t.id, cc)}" style="--c:${CUP_COLORS[i]}" data-name="${searchName(t)}">
            ${trackImage(t)}
            <span class="track-body">
              <span class="track-name">${esc(t.name)}</span>
              <span class="track-wr">${r ? `<span>${flag(r.country)}${esc(r.name)}</span><span class="time">${fmt(r.time_ms)}</span>` : `<span>${tr('No time yet', 'Aucun temps')}</span>`}</span>
            </span>
          </a>`;
        }).join('')}</div>
      </section>`).join('')}</div>`,
      };
    }

    function track(route, { rows, history }) {
      const t = trackById[route.id];
      const { cc, country, region } = route;
      const filtered = Boolean(country || region);
      const top = rows.slice(0, 3);
      const wr = rows[0];
      const other = cc === 200 ? 150 : 200;
      const intro = wr && !filtered
        ? tr(`Current ${cc}cc record: <b>${fmt(wr.time_ms)}</b> by ${flag(wr.country)}<b>${esc(wr.name)}</b>. ${rows.length} player${rows.length > 1 ? 's' : ''} ranked.`,
          `Record actuel en ${cc}cc : <b>${fmt(wr.time_ms)}</b> par ${flag(wr.country)}<b>${esc(wr.name)}</b>. ${rows.length} joueur${rows.length > 1 ? 's' : ''} classé${rows.length > 1 ? 's' : ''}.`)
        : `${esc(t.cup)} · ${t.dlc ? tr('Booster Course Pass', 'Pass circuits additionnels') : tr('Base game', 'Jeu de base')}`;
      return {
        title: tr(`${t.name} ${cc}cc World Record – Mario Kart 8 Deluxe${suffix}`, `Record du monde ${t.name} ${cc}cc – Mario Kart 8 Deluxe${suffix}`),
        description: wr
          ? tr(`${t.name} ${cc}cc record in Mario Kart 8 Deluxe: ${fmt(wr.time_ms)} by ${wr.name} (${countryName(wr.country)}). Full time trial leaderboard with ${rows.length} ranked player${rows.length > 1 ? 's' : ''} and video proofs.`,
            `Record de ${t.name} en ${cc}cc dans Mario Kart 8 Deluxe : ${fmt(wr.time_ms)} par ${wr.name} (${countryName(wr.country)}). Classement contre-la-montre complet avec ${rows.length} joueur${rows.length > 1 ? 's' : ''} classé${rows.length > 1 ? 's' : ''} et preuves vidéo.`)
          : tr(`${t.name} ${cc}cc time trial leaderboard for Mario Kart 8 Deluxe (${t.cup}). No time yet: submit yours and set the first record!`,
            `Classement contre-la-montre ${t.name} ${cc}cc de Mario Kart 8 Deluxe (${t.cup}). Aucun temps pour l’instant : envoie le tien et établis le premier record !`),
        crumbs: [crumb(tr('Tracks', 'Circuits'), url.tracks(cc)), crumb(`${t.name} ${cc}cc`, url.track(t.id, cc))],
        jsonLd: rows.length ? [{
          '@context': 'https://schema.org', '@type': 'ItemList', name: tr(`${t.name} ${cc}cc leaderboard – Mario Kart 8 Deluxe`, `Classement ${t.name} ${cc}cc – Mario Kart 8 Deluxe`),
          numberOfItems: rows.length,
          itemListElement: rows.slice(0, 10).map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: `${r.name} – ${fmt(r.time_ms)}`, url: `${L.siteUrl}${url.player(r.name, cc)}` })),
        }] : [],
        html: `
    <div class="page-head"><div><p class="crumbs"><a class="player-link" href="${url.tracks(cc)}">← ${tr('Tracks', 'Circuits')}</a> · Mario Kart 8 Deluxe · ${esc(t.cup)}</p>
        <h1>${esc(t.name)} <span class="h1-cc">${cc}cc</span></h1><p>${intro}</p></div>
      <div class="toolbar"><select id="country" aria-label="${tr('Country', 'Pays')}">${countryOptions(country)}</select>${regionSelect(region)}${ccToggle(cc, (c) => url.track(t.id, c, { country, region }))}</div></div>
    ${rows.length >= 3 ? `<div class="podium">${[1, 0, 2].map((i) => `<div class="card ${i === 0 ? 'p1' : ''}">
        ${rank(i + 1)}<div class="name">${flag(top[i].country)}${playerLink(top[i].player_id, top[i].name, cc)}</div>
        <div class="time">${fmt(top[i].time_ms)}</div><div class="gap">${gap(top[i].time_ms, top[0].time_ms) || tr('Record', 'Record')}${shareBtn(top[i])}</div></div>`).join('')}</div>` : ''}
    ${rows.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>#</th><th>${tr('Player', 'Joueur')}</th><th class="hide-sm">Combo</th><th class="num">${tr('Time', 'Temps')}</th><th class="num hide-sm">${tr('Gap', 'Écart')}</th><th class="num">Points</th><th>${tr('Proof', 'Preuve')}</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr>
        <td>${rank(filtered ? i + 1 : r.world_rank)}</td>
        <td>${flag(r.country)}${playerLink(r.player_id, r.name, cc)}${filtered ? ` <span class="pill">${tr(`${ordinal(r.world_rank)} worldwide`, `${ordinal(r.world_rank)} mondial`)}</span>` : ''}</td>
        <td class="hide-sm">${comboCell(r)}</td>
        <td class="num time">${fmt(r.time_ms)}</td>
        <td class="num gap hide-sm">${gap(r.time_ms, rows[0].time_ms)}</td>
        <td class="num">${num(r.points)}</td>
        <td class="proof-cell">${proofCell(r)}${shareBtn(r)}</td></tr>`).join('')}</tbody></table></div>`
    : empty(tr('No approved times', 'Aucun temps validé'), tr(`No ${cc}cc time yet${filtered ? ' for this filter' : ''}. <a href="${url.submit(t.id, '', '', cc)}">Submit yours!</a>`,
      `Aucun temps en ${cc}cc pour l’instant${filtered ? ' avec ce filtre' : ''}. <a href="${url.submit(t.id, '', '', cc)}">Envoie le tien !</a>`))}
    ${!filtered ? topCombos(t, cc, rows) : ''}
    ${!filtered && history && history.length ? `<h2 class="section-title">${tr(`${esc(t.name)} ${cc}cc record history`, `Historique du record ${esc(t.name)} ${cc}cc`)}</h2>
    <div class="card card-pad history">${progressChart(history.map((h) => ({ ...h, label: h.name })), tr(`World record progression on ${t.name} ${cc}cc`, `Évolution du record du monde sur ${t.name} ${cc}cc`))}
      <div class="table-wrap"><table><thead><tr><th>Date</th><th>${tr('Player', 'Joueur')}</th><th class="num">Record</th><th class="num">${tr('Improvement', 'Amélioration')}</th></tr></thead>
      <tbody>${history.slice().reverse().map((h) => `<tr><td class="muted">${shortDate(h.date)}</td>
        <td>${flag(h.country)}${playerLink(h.player_id, h.name, cc)}</td><td class="num time">${fmt(h.time_ms)}</td>
        <td class="num gap">${h.improvement ? `−${secs(h.improvement)}` : tr('First record', 'Premier record')}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
    <p class="see-also">${tr('See also', 'Voir aussi')} : <a href="${url.track(t.id, other)}">${tr(`${esc(t.name)} ${other}cc leaderboard`, `classement ${esc(t.name)} ${other}cc`)}</a> · <a href="${url.tracks(cc)}">${tr(`all ${cc}cc track records`, `tous les records en ${cc}cc`)}</a></p>`,
      };
    }

    // Combos used by the fastest players of a track (full combos, then the most used part of each kind)
    // Most used part of each kind among the top 10 times of the track
    function topCombos(t, cc, rows) {
      const top = rows.slice(0, 10).filter(hasCombo);
      if (!top.length) return '';
      const count = (k) => { const c = {}; top.forEach((r) => { if (r[k]) c[r[k]] = (c[r[k]] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]; };
      const MOST = { character: 'Personnage le plus utilisé', body: 'Carrosserie la plus utilisée', tires: 'Roues les plus utilisées', glider: 'Aile la plus utilisée' };
      return `<h2 class="section-title">${tr(`Best combo for ${esc(t.name)} ${cc}cc`, `Meilleur combo sur ${esc(t.name)} ${cc}cc`)} <span class="muted small">${tr('(top 10)', '(top 10)')}</span></h2>
    <div class="combo-grid">${PART_KINDS.map(([k, label]) => { const best = count(k); return best ? `<div class="card combo-stat">${partIcon(best[0], 'part part-lg')}
        <span><span class="muted small">${tr(`Most used ${label.toLowerCase()}`, MOST[k])}</span><b>${esc(partById[best[0]]?.name)}</b><span class="muted small">${tr(`${best[1]} of ${top.length} player${top.length > 1 ? 's' : ''} in the top 10`, `${best[1]} joueur${best[1] > 1 ? 's' : ''} sur ${top.length} du top 10`)}</span></span></div>` : ''; }).join('')}</div>`;
    }

    function players(route, { rows }) {
      const { cc, country, region } = route;
      return {
        title: tr(`Mario Kart 8 Deluxe ${cc}cc Player Rankings${suffix}`, `Classement des joueurs Mario Kart 8 Deluxe en ${cc}cc${suffix}`),
        description: tr(`Best Mario Kart 8 Deluxe time trial players in ${cc}cc, ranked by points over all 96 tracks: records held, tracks played and total points.`,
          `Les meilleurs joueurs contre-la-montre de Mario Kart 8 Deluxe en ${cc}cc, classés par points sur les 96 circuits : records, circuits joués et total de points.`),
        crumbs: [crumb(tr('Players', 'Joueurs'), url.players(cc))],
        html: `
    <div class="page-head"><div><h1>${tr(`Mario Kart 8 Deluxe ${cc}cc player rankings`, `Classement des joueurs Mario Kart 8 Deluxe en ${cc}cc`)}</h1><p>${tr('The best Mario Kart 8 Deluxe time trial players, ranked by points on all tracks (1,000 points per record).', 'Les meilleurs joueurs contre-la-montre de Mario Kart 8 Deluxe, classés par points sur tous les circuits (1 000 points par record).')} <a class="player-link" href="${h('/points')}">${tr('How points work', 'Comment marchent les points')}</a></p></div>
      <div class="toolbar"><select id="country" aria-label="${tr('Country', 'Pays')}">${countryOptions(country)}</select>${regionSelect(region)}${ccToggle(cc, (c) => url.players(c, { country, region }))}</div></div>
    ${rows.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>#</th><th>${tr('Player', 'Joueur')}</th><th class="hide-sm">${tr('Region', 'Région')}</th><th class="num">${tr('Tracks', 'Circuits')}</th><th class="num">Records</th><th class="num">Points</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr>
        <td>${rank(i + 1)}</td>
        <td>${flag(r.country)}${playerLink(r.player_id, r.name, cc)}</td>
        <td class="hide-sm muted">${esc(regionName(r.region))}</td>
        <td class="num">${r.tracks}/96</td>
        <td class="num">${recordsPill(r.records)}</td>
        <td class="num time">${num(r.points)}</td></tr>`).join('')}</tbody></table></div>`
    : empty(tr('No ranked players', 'Aucun joueur classé'), tr('No approved times for this filter.', 'Aucun temps validé avec ce filtre.'))}`,
      };
    }

    // Badges under the player's name (list and data in src/modules/badges.js). Tooltip of each badge (and of its extra part):
    const times = (n) => (n > 1 ? ` (×${n})` : '');
    const nTracks = (n) => tr(`${n} track${n > 1 ? 's' : ''}`, `${n} circuit${n > 1 ? 's' : ''}`);
    const BADGE_TITLES = {
      mkc: () => [tr('MKCentral profile', 'Profil MKCentral'), tr('Team on MKCentral', 'Équipe sur MKCentral')],
      wr: (b) => [tr(`World record holder: ${nTracks(b.count)}`, `Détient le record du monde : ${nTracks(b.count)}`)],
      top10: (b) => [tr(`World top 10: ${nTracks(b.count)}`, `Top 10 mondial : ${nTracks(b.count)}`)],
      rr: (b) => [tr(`Regional record (${regionName(b.region)}): ${nTracks(b.count)}`, `Record régional (${regionName(b.region)}) : ${nTracks(b.count)}`)],
      nr: (b) => [tr(`National record (${countryName(b.country)}): ${nTracks(b.count)}`, `Record national (${countryName(b.country)}) : ${nTracks(b.count)}`)],
      exwr: (b) => [tr(`Former world record holder: ${nTracks(b.count)}`, `Ancien détenteur du record du monde : ${nTracks(b.count)}`)],
      totw: (b) => [tr(`Track of the Week winner${times(b.count)}`, `Vainqueur du circuit de la semaine${times(b.count)}`)],
      boc: (b) => [tr(`Battle of Countries winner${times(b.count)}`, `Vainqueur de la bataille des pays${times(b.count)}`)],
      progress: (b) => [tr(`Biggest Progress winner${times(b.count)}`, `Vainqueur de la plus grosse progression${times(b.count)}`)],
    };
    // Hover details of a badge: one row per record / contest won ("#2 · Rainbow Road 150cc" + its date), newest first
    const CONTEST_NAMES = {
      totw: tr('Track of the Week', 'Circuit de la semaine'),
      boc: tr('Battle of Countries', 'Bataille des pays'),
      progress: tr('Biggest Progress', 'Plus grosse progression'),
    };
    const MAX_DETAILS = 12;
    function badgeDetails(b) {
      const list = (b.details || []).slice().reverse(); // newest first
      const lines = list.slice(0, MAX_DETAILS).map((d) => ({
        what: [d.n ? `#${d.n}` : '', d.track_id ? `${trackName(d.track_id)}${d.cc ? ` ${d.cc}cc` : ''}` : ''].filter(Boolean).join(' · ')
          || CONTEST_NAMES[b.id] || b.name,
        when: d.at ? shortDate(d.at) : '',
      }));
      if (list.length > MAX_DETAILS) lines.push({ what: tr(`+ ${list.length - MAX_DETAILS} more`, `+ ${list.length - MAX_DETAILS} autres`), when: '' });
      return lines;
    }
    // A badge: its tag, then its text (MKC name, country / region) and its count (×2, ×3...), as a link when it has one;
    // an optional extra part (e.g. the MKC team). Hover (or tap): a bubble with its title and details.
    function badge(b) {
      const [title = b.name, extraTitle = ''] = BADGE_TITLES[b.id] ? BADGE_TITLES[b.id](b) : [];
      const link = (href, cls, tip, inner) => {
        const [head, ...rows] = tip;
        const bubble = `<span class="badge-tip" role="tooltip"><b>${esc(head)}</b>${rows.map((r) => `<span class="badge-tip-row"><span>${esc(r.what)}</span>${
          r.when ? `<time>${esc(r.when)}</time>` : ''}</span>`).join('')}</span>`;
        const aria = [head, ...rows.map((r) => [r.what, r.when].filter(Boolean).join(', '))].join(' – ');
        return href
          ? `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(aria)}">${inner}${bubble}</a>`
          : `<span class="${cls}" tabindex="0" aria-label="${esc(aria)}">${inner}${bubble}</span>`;
      };
      const tag = `<span class="badge-tag" style="--badge-c:${/^#[0-9a-f]{3,8}$/i.test(b.color || '') ? b.color : 'var(--text)'}" aria-label="${esc(b.name)}"><span>${esc(b.tag)}</span></span>`;
      const label = [b.text || (b.country ? countryName(b.country) : '') || (b.region ? regionName(b.region) : ''), b.count > 1 ? `×${b.count}` : '']
        .filter(Boolean).join(' ');
      return `<span class="badge" data-badge="${esc(b.id)}">${link(b.url, 'badge-main', [title, ...badgeDetails(b)], `${tag}${label ? `<span class="badge-label">${esc(label)}</span>` : ''}`)}${
        b.extra ? link(b.extra.url, 'badge-extra', [extraTitle], `${b.extra.tag ? `<b>${esc(b.extra.tag)}</b>` : ''}<span class="badge-label">${esc(b.extra.text)}</span>`) : ''}</span>`;
    }
    const badgesRow = (list) => (list && list.length ? `<div class="badges">${list.map(badge).join('')}</div>` : '');

    function player(route, { player: p, records, history = [], badges = [] }) {
      const { cc } = route;
      const list = records.filter((r) => r.cc === cc);
      const pts = list.reduce((a, r) => a + r.points, 0);
      const wrs = list.filter((r) => r.world_rank === 1).length;
      const allWrs = records.filter((r) => r.world_rank === 1).length;
      return {
        title: tr(`${p.name} – Mario Kart 8 Deluxe ${cc}cc Times & Records${suffix}`, `${p.name} – Temps et records Mario Kart 8 Deluxe en ${cc}cc${suffix}`),
        description: tr(`${p.name} (${countryName(p.country)}) on the Mario Kart 8 Deluxe time trial leaderboard: ${list.length} track${list.length === 1 ? '' : 's'} in ${cc}cc, ${wrs} record${wrs === 1 ? '' : 's'}, ${num(pts)} points.`,
          `${p.name} (${countryName(p.country)}) au classement contre-la-montre de Mario Kart 8 Deluxe : ${list.length} circuit${list.length > 1 ? 's' : ''} en ${cc}cc, ${wrs} record${wrs > 1 ? 's' : ''}, ${num(pts)} points.`),
        crumbs: [crumb(tr('Players', 'Joueurs'), url.players(cc)), crumb(p.name, url.player(p.name, cc))],
        jsonLd: [{
          '@context': 'https://schema.org', '@type': 'ProfilePage', dateCreated: `${p.created_at.replace(' ', 'T')}Z`,
          mainEntity: {
            '@type': 'Person', name: p.name, nationality: { '@type': 'Country', name: countryName(p.country) },
            description: tr(`Mario Kart 8 Deluxe time trial player – ${allWrs} record${allWrs === 1 ? '' : 's'}`, `Joueur contre-la-montre Mario Kart 8 Deluxe – ${allWrs} record${allWrs > 1 ? 's' : ''}`),
          },
        }],
        html: `
    <div class="page-head"><div class="profile-head">
        ${p.avatar ? `<img class="avatar avatar-img" src="${esc(p.avatar)}" alt="${esc(p.name)}" width="64" height="64" data-player="${p.id}">` : `<div class="avatar" aria-hidden="true">${esc(p.name[0].toUpperCase())}</div>`}
        <div><h1>${esc(p.name)}</h1><p>${flag(p.country)}${esc(countryName(p.country))} · ${esc(regionName(p.region))}</p>${badgesRow(badges)}</div>
      </div>${ccToggle(cc, (c) => url.player(p.name, c))}</div>
    <div class="stats" style="grid-template-columns:repeat(3,1fr);margin-bottom:20px">
      <div class="card stat"><b>${num(pts)}</b><span>${tr(`${cc}cc points`, `points en ${cc}cc`)}</span></div>
      <div class="card stat"><b>${list.length}/96</b><span>${tr('tracks played', 'circuits joués')}</span></div>
      <div class="card stat"><b>${wrs}</b><span>records</span></div>
    </div>
    ${list.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>${tr('Track', 'Circuit')}</th><th class="hide-sm">Combo</th><th class="num">${tr('Time', 'Temps')}</th><th class="num">${tr('Rank', 'Rang')}</th><th class="num hide-sm">${tr('Gap to record', 'Écart au record')}</th><th class="num">Points</th><th>${tr('Proof', 'Preuve')}</th></tr></thead>
      <tbody>${list.map((r) => `<tr>
        <td><a class="player-link" href="${url.track(r.track_id, cc)}">${esc(trackById[r.track_id]?.name)}</a></td>
        <td class="hide-sm">${comboCell(r)}</td>
        <td class="num time">${fmt(r.time_ms)}</td>
        <td class="num">${r.world_rank === 1 ? '<span class="pill pill-wr">🏆 Record</span>' : `${r.world_rank}/${r.total}`}</td>
        <td class="num gap hide-sm">${gap(r.time_ms, r.wr_ms) || '—'}</td>
        <td class="num">${num(r.points)}</td>
        <td class="proof-cell">${proofCell(r)}${shareBtn(r)}</td></tr>`).join('')}</tbody></table></div>`
    : empty(tr(`No ${cc}cc times`, `Aucun temps en ${cc}cc`), tr('This player has no approved time in this class yet.', 'Ce joueur n’a pas encore de temps validé dans cette cylindrée.'))}
    ${progression(p, list, history.filter((h) => h.cc === cc), cc)}`,
      };
    }

    // Personal progression: tracks where the player improved their time at least once
    function progression(p, list, history, cc) {
      const byTrack = {};
      history.forEach((h) => { (byTrack[h.track_id] = byTrack[h.track_id] || []).push(h); });
      // Personal bests only (each time that beat the previous best)
      const pbs = (id) => { const st = []; (byTrack[id] || []).forEach((h) => { if (!st.length || h.time_ms < st[st.length - 1].time_ms) st.push(h); }); return st; };
      const tracksWithProgress = list.map((r) => r.track_id).filter((id) => pbs(id).length >= 2);
      if (!tracksWithProgress.length) return '';
      return `<h2 class="section-title">${tr(`${esc(p.name)}'s progression`, `Progression de ${esc(p.name)}`)}</h2>
    <div class="progress-list">${tracksWithProgress.map((id, i) => {
        const steps = pbs(id);
        const gain = steps[0].time_ms - steps[steps.length - 1].time_ms;
        const t = trackById[id];
        return `<details class="card progress"${i === 0 ? ' open' : ''}><summary>${t ? trackImage(t, 'tp-thumb') : ''}<span class="progress-name">${esc(t?.name || id)}</span>
          <span class="muted small">${tr(`${steps.length} personal best${steps.length > 1 ? 's' : ''}`, `${steps.length} record${steps.length > 1 ? 's' : ''} perso`)}</span><span class="gap">${gain ? `−${secs(gain)}` : ''}</span></summary>
          ${progressChart(steps, tr(`${p.name}'s personal bests on ${t?.name || id} ${cc}cc`, `Records personnels de ${p.name} sur ${t?.name || id} ${cc}cc`))}
          <div class="table-wrap"><table><tbody>${steps.slice().reverse().map((h, j, arr) => `<tr><td class="muted">${shortDate(h.date)}</td>
            <td class="num time">${fmt(h.time_ms)}</td><td class="num gap">${j < arr.length - 1 ? `−${secs(arr[j + 1].time_ms - h.time_ms)}` : tr('First time', 'Premier temps')}</td></tr>`).join('')}</tbody></table></div>
        </details>`;
      }).join('')}</div>`;
    }

    function countries(route, { rows }) {
      const { cc } = route;
      return {
        title: tr(`Mario Kart 8 Deluxe ${cc}cc Country Rankings${suffix}`, `Classement des pays Mario Kart 8 Deluxe en ${cc}cc${suffix}`),
        description: tr(`Which country has the best Mario Kart 8 Deluxe time trial players? ${cc}cc ranking by country: players, records and total points.`,
          `Quel pays a les meilleurs joueurs contre-la-montre de Mario Kart 8 Deluxe ? Classement par pays en ${cc}cc : joueurs, records et total de points.`),
        crumbs: [crumb(tr('Countries', 'Pays'), url.countries(cc))],
        html: `
    <div class="page-head"><div><h1>${tr(`Mario Kart 8 Deluxe ${cc}cc country rankings`, `Classement des pays Mario Kart 8 Deluxe en ${cc}cc`)}</h1><p>${tr('Which country has the fastest Mario Kart 8 Deluxe players? Sum of the points of every player from each country.', 'Quel pays a les joueurs de Mario Kart 8 Deluxe les plus rapides ? Somme des points de tous les joueurs de chaque pays.')}</p></div>${ccToggle(cc, url.countries)}</div>
    ${rows.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>#</th><th>${tr('Country', 'Pays')}</th><th class="hide-sm">${tr('Region', 'Région')}</th><th class="num">${tr('Players', 'Joueurs')}</th><th class="num">Records</th><th class="hide-sm">${tr('Top player', 'Meilleur joueur')}</th><th class="num">Points</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr>
        <td>${rank(i + 1)}</td>
        <td><a class="player-link" href="${url.players(cc, { country: r.country })}">${flag(r.country)}${esc(countryName(r.country))}</a></td>
        <td class="hide-sm muted">${esc(regionName(countryByCode[r.country]?.region))}</td>
        <td class="num">${r.players}</td>
        <td class="num">${recordsPill(r.records)}</td>
        <td class="hide-sm">${esc(r.top_player)}</td>
        <td class="num time">${num(r.points)}</td></tr>`).join('')}</tbody></table></div>`
    : empty(tr('No ranked countries', 'Aucun pays classé'), tr('No approved times yet.', 'Aucun temps validé pour l’instant.'))}`,
      };
    }

    function regions(route, { rows }) {
      const { cc } = route;
      return {
        title: tr(`Mario Kart 8 Deluxe ${cc}cc Rankings by Region${suffix}`, `Classement par région Mario Kart 8 Deluxe en ${cc}cc${suffix}`),
        description: tr(`Europe vs North America vs Asia and the rest of the world: Mario Kart 8 Deluxe ${cc}cc time trial ranking by region.`,
          `Europe contre Amérique du Nord, Asie et reste du monde : classement contre-la-montre Mario Kart 8 Deluxe en ${cc}cc par région.`),
        crumbs: [crumb(tr('Regions', 'Régions'), url.regions(cc))],
        html: `
    <div class="page-head"><div><h1>${tr(`Mario Kart 8 Deluxe ${cc}cc region rankings`, `Classement par région Mario Kart 8 Deluxe en ${cc}cc`)}</h1><p>${tr('Europe vs the Americas vs the rest of the world: sum of the points of every player from each region.', 'Europe contre Amériques et reste du monde : somme des points de tous les joueurs de chaque région.')}</p></div>${ccToggle(cc, url.regions)}</div>
    ${rows.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>#</th><th>${tr('Region', 'Région')}</th><th class="num">${tr('Countries', 'Pays')}</th><th class="num">${tr('Players', 'Joueurs')}</th><th class="num">Records</th><th class="hide-sm">${tr('Top player', 'Meilleur joueur')}</th><th class="num">Points</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr>
        <td>${rank(i + 1)}</td>
        <td><a class="player-link" href="${url.players(cc, { region: r.region })}"><span class="region-icon" aria-hidden="true">${REGION_ICONS[r.region] || '🌐'}</span>${esc(regionName(r.region))}</a></td>
        <td class="num">${r.countries}</td>
        <td class="num">${r.players}</td>
        <td class="num">${recordsPill(r.records)}</td>
        <td class="hide-sm">${flag(r.top_country)}${esc(r.top_player)}</td>
        <td class="num time">${num(r.points)}</td></tr>`).join('')}</tbody></table></div>`
    : empty(tr('No ranked regions', 'Aucune région classée'), tr('No approved times yet.', 'Aucun temps validé pour l’instant.'))}`,
      };
    }

    // The form is rendered on the server too; the browser fills in the saved player name and handles it
    // Track picker with thumbnails (the browser makes it interactive, see app.js)
    function trackPicker(selected) {
      const sel = trackById[selected];
      const current = (t) => (t ? `${trackImage(t, 'tp-thumb')}<span>${esc(t.name)}</span>` : `<span class="muted">${tr('Select a track', 'Choisis un circuit')}</span>`);
      return `<div class="track-picker" id="trackPicker">
        <input type="hidden" name="track_id" value="${sel ? sel.id : ''}">
        <button type="button" class="tp-button" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="trackLabel tpCurrent">
          <span class="tp-current" id="tpCurrent">${current(sel)}</span><span class="tp-caret" aria-hidden="true">▾</span></button>
        <div class="tp-panel" hidden>
          <input class="tp-search" type="search" placeholder="${tr('Search a track…', 'Chercher un circuit…')}" aria-label="${tr('Search a track', 'Chercher un circuit')}" autocomplete="off">
          <ul class="tp-list" role="listbox" aria-labelledby="trackLabel">${CUPS.map((cup, i) => `
            <li class="tp-cup" role="presentation">${esc(cup)}</li>${TRACKS.filter((t) => t.cupIndex === i).map((t) => `
            <li class="tp-option" role="option" id="tp-${t.id}" data-id="${t.id}" data-name="${searchName(t)}" aria-selected="${t.id === selected}" tabindex="-1">
              ${trackImage(t, 'tp-thumb')}<span>${esc(t.name)}</span></li>`).join('')}`).join('')}
            <li class="tp-empty" role="presentation" hidden>${tr('No track found', 'Aucun circuit trouvé')}</li>
          </ul>
        </div>
      </div>`;
    }

    // Combo part picker: same behaviour as the track picker, with a grid of icons and a "not specified" choice
    function partPicker(kind, label, selected) {
      const list = PARTS[kind] || [];
      const sel = partById[selected];
      const opt = (p) => `<li class="tp-option" role="option" id="pp-${p.id}" data-id="${p.id}" data-name="${esc(p.search)}" aria-selected="${p.id === selected}" tabindex="-1">
              ${partIcon(p.id, 'part part-lg')}<span>${esc(p.name)}</span></li>`;
      return `<div class="track-picker part-picker" data-kind="${kind}">
        <input type="hidden" name="${kind}" value="${sel ? sel.id : ''}">
        <button type="button" class="tp-button" aria-haspopup="listbox" aria-expanded="false" aria-label="${esc(label)}">
          <span class="tp-current">${sel ? `${partIcon(sel.id, 'part part-lg')}<span>${esc(sel.name)}</span>` : `<span class="muted">${esc(label)}</span>`}</span><span class="tp-caret" aria-hidden="true">▾</span></button>
        <div class="tp-panel" hidden>
          <input class="tp-search" type="search" placeholder="${tr('Search…', 'Chercher…')}" aria-label="${tr('Search', 'Chercher')} : ${esc(label.toLowerCase())}" autocomplete="off">
          <ul class="tp-list part-grid" role="listbox" aria-label="${esc(label)}">
            <li class="tp-option tp-none" role="option" id="pp-none-${kind}" data-id="" data-name="" aria-selected="${!sel}" tabindex="-1"><span class="muted">${tr('Not specified', 'Non précisé')}</span></li>
            ${list.map(opt).join('')}
            <li class="tp-empty" role="presentation" hidden>${tr('Nothing found', 'Aucun résultat')}</li>
          </ul>
        </div>
      </div>`;
    }

    // extra: { saved: last values typed in this browser, account: logged-in player }
    function submit(route, data, extra = {}) {
      const saved = extra.saved || {};
      const account = extra.account || null;
      // Time sent through the link of a running private leaderboard, or of a running Track of the Week:
      // its track and engine class are fixed
      const board = extra.board && extra.board.status === 'running' ? extra.board : null;
      const ev = extra.event && extra.event.status === 'running' ? extra.event : null;
      const fixed = board || (ev && ev.type === 'track' && trackById[ev.track_id] ? ev : null);
      // engine class: fixed by the contest / private leaderboard, else the one of the link (track page), else the last one used
      const cc = fixed ? fixed.cc : route.pickCc || (saved.cc === 200 ? 200 : 150);
      const lockedTrack = fixed && trackById[fixed.track_id];
      const backTo = board ? url.submit(board.track_id, board.code) : ev ? url.submit('', '', ev.id) : h('/submit');
      const context = board ? `<p>🔒 ${tr('Private leaderboard', 'Classement privé')} <a class="player-link" href="${url.private(board.code)}">${esc(board.title)}</a></p>`
        : ev ? `<p>${esc(ev.emoji || '🏆')} ${tr('Contest', 'Concours')} <a class="player-link" href="${h(`/events/${ev.id}`)}">${esc(eventTitle(ev))}</a>${ev.type === 'track' ? ''
          : ` · ${tr('every track counts', 'tous les circuits comptent')}`} · ${tr('until', 'jusqu’au')} ${esc(utc(ev.ends_at))}</p>` : '';
      const identity = account
        ? `<div class="notice account-notice">${tr('Submitting as', 'Envoi en tant que')} ${flag(account.country)}<b>${esc(account.name)}</b> (${esc(countryName(account.country))}).
            ${tr('Your time goes straight to the moderators, no <code>/verif</code> needed.', 'Ton temps part directement aux modérateurs, pas besoin de <code>/verif</code>.')} <a href="${h('/account')}">${tr('Change on your account page', 'Modifier sur ta page compte')}</a></div>`
        : `<div class="notice login-hint">${DISCORD_ICON}<span><a href="/auth/discord?next=${encodeURIComponent(backTo)}">${tr('Log in with Discord', 'Connecte-toi avec Discord')}</a> ${tr('to skip the <code>/verif</code> step on every submission.', 'pour éviter l’étape <code>/verif</code> à chaque envoi.')}</span></div>
      <div class="row">
        <div class="field"><label for="player_name">${tr('Player name', 'Pseudo')}</label><input id="player_name" name="player_name" required maxlength="32" value="${esc(saved.player_name || '')}" placeholder="${tr('Your nickname', 'Ton pseudo')}" autocomplete="nickname"></div>
        <div class="field"><label for="countrySel">${tr('Country', 'Pays')}</label><select id="countrySel" name="country" required>${countryOptions(saved.country || '', tr('Select your country', 'Choisis ton pays'))}</select>
          <div class="hint" id="regionHint"></div></div>
      </div>`;
      return {
        title: tr(`Submit a Mario Kart 8 Deluxe time trial record${suffix}`, `Envoyer un temps contre-la-montre Mario Kart 8 Deluxe${suffix}`),
        description: tr('Submit your Mario Kart 8 Deluxe time trial time (150cc or 200cc) with a video or screenshot proof. Verified by our moderators.',
          'Envoie ton temps contre-la-montre Mario Kart 8 Deluxe (150cc ou 200cc) avec une preuve vidéo ou capture d’écran. Vérifié par nos modérateurs.'),
        crumbs: [crumb(tr('Submit a time', 'Envoyer un temps'), h('/submit'))],
        html: `
    <div class="page-head"><div><h1>${tr('Submit a time', 'Envoyer un temps')}</h1>${context}<p>${account ? tr('A moderator checks your time before it appears on the leaderboard.', 'Un modérateur vérifie ton temps avant qu’il apparaisse au classement.')
      : tr("After sending, you'll confirm it's you on our Discord server with <code>/verif</code>. A moderator then checks your time before it appears on the leaderboard.",
        'Après l’envoi, tu confirmes que c’est bien toi sur notre serveur Discord avec <code>/verif</code>. Un modérateur vérifie ensuite ton temps avant qu’il apparaisse au classement.')}</p></div></div>
    <form id="form" class="card card-pad form-card" novalidate>
      <div id="msg"></div>
      <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      ${identity}
      <div class="row">
        <div class="field"><label id="trackLabel">${tr('Track', 'Circuit')}</label>${lockedTrack
    ? `<div class="tp-button tp-locked"><span class="tp-current">${trackImage(lockedTrack, 'tp-thumb')}<span>${esc(lockedTrack.name)}</span></span><span aria-hidden="true">🔒</span></div>
          <input type="hidden" name="track_id" value="${lockedTrack.id}">${board ? `<input type="hidden" name="private_code" value="${esc(board.code)}">` : ''}`
    : trackPicker(route.track)}</div>
        <div class="field"><label>${tr('Engine class', 'Cylindrée')}</label>
          <div class="seg" id="ccSeg">${(fixed ? [cc] : [150, 200]).map((c) => `<button type="button" data-v="${c}" class="${cc === c ? 'on' : ''}">${c}cc</button>`).join('')}</div>
          <input type="hidden" name="cc" value="${cc}"></div>
      </div>
      <div class="field"><label for="time">${tr('Time', 'Temps')}</label><input id="time" name="time" required placeholder="1:45.123" inputmode="decimal">
        <div class="hint">${tr('Format minutes:seconds.milliseconds — e.g. 1:45.123', 'Format minutes:secondes.millisecondes — ex. 1:45.123')}</div></div>
      <div class="field"><label>${tr('Proof', 'Preuve')}</label>
        <div class="proof-switch seg" id="proofSeg"><button type="button" data-p="url" class="on">${tr('Link', 'Lien')}</button><button type="button" data-p="file">${tr('File', 'Fichier')}</button></div>
        <div id="proofUrl"><input name="proof_url" type="url" placeholder="${tr('https://youtu.be/… or https://x.com/…', 'https://youtu.be/… ou https://x.com/…')}" aria-label="${tr('Proof link', 'Lien de la preuve')}"></div>
        <label id="proofFile" class="dropzone" style="display:none"><input type="file" name="proof_file" accept="image/*,video/*">
          <span id="fileLabel">${tr('Drop a screenshot or video here, paste it (Ctrl+V) or click to choose one (max 50 MB)', 'Dépose une capture ou une vidéo ici, colle-la (Ctrl+V) ou clique pour en choisir une (50 Mo max)')}</span></label>
        <div class="hint">${tr('Screenshot of the ghost / results screen, or a YouTube, Twitch or X video.', 'Capture de l’écran du fantôme / des résultats, ou vidéo YouTube, Twitch ou X.')}</div></div>
      <div class="field"><label>Combo <span class="muted">(${tr('optional', 'facultatif')})</span></label>
        <div class="combo-pickers">${PART_KINDS.map(([k, label]) => partPicker(k, label, saved.combo?.[k])).join('')}</div>
        ${saved.combo && saved.combo.character ? `<div class="hint">♻️ ${tr('Pre-filled with your last combo.', 'Prérempli avec ton dernier combo.')}</div>` : ''}
        <div class="hint">${tr('All 4 parts, or none. Shown next to your time and used for the "best combos" of each track. It cannot be changed once the time is sent.', 'Les 4 pièces, ou aucune. Affiché à côté de ton temps et utilisé pour les « meilleurs combos » de chaque circuit. Il ne pourra plus être modifié une fois le temps envoyé.')}</div></div>
      <div class="field"><label for="comment">${tr('Comment', 'Commentaire')} <span class="muted">(${tr('optional', 'facultatif')})</span></label><textarea id="comment" name="comment" rows="2" maxlength="500" placeholder="${tr('Useful info for the moderators…', 'Infos utiles pour les modérateurs…')}"></textarea></div>
      <div class="notice">${tr('Once approved, your <b>player name, country, time and proof</b> are shown publicly on this site.', 'Une fois validés, ton <b>pseudo, ton pays, ton temps et ta preuve</b> sont affichés publiquement sur ce site.')} ${account
    ? tr('Your submission is sent to our moderators through Discord, with your Discord account.', 'Ton envoi est transmis à nos modérateurs via Discord, avec ton compte Discord.')
    : tr("You'll need a Discord account to confirm your submission; it is then sent to our moderators through Discord.", 'Il te faut un compte Discord pour confirmer ton envoi ; il est ensuite transmis à nos modérateurs via Discord.')} ${tr('See the <a href="/privacy">Privacy Policy</a>.', `Voir la <a href="${h('/privacy')}">politique de confidentialité</a>.`)}</div>
      <div class="field"><label class="consent"><input type="checkbox" name="accept_terms" required>
        <span>${tr('I confirm this time was set by me, without cheats or modifications, and I accept the <a href="/terms" target="_blank">Terms of Use</a> and the <a href="/privacy" target="_blank">Privacy Policy</a>.',
          `Je confirme avoir réalisé ce temps moi-même, sans triche ni modification, et j’accepte les <a href="${h('/terms')}" target="_blank">conditions d’utilisation</a> et la <a href="${h('/privacy')}" target="_blank">politique de confidentialité</a>.`)}</span></label></div>
      <button class="btn btn-primary" id="sendBtn" type="submit">${tr('Send for review', 'Envoyer pour validation')}</button>
    </form>`,
      };
    }

    // ---------- Legal pages ----------
    // Values come from the server configuration (.env); placeholders are highlighted until they are filled in
    const v = (val) => (/^\[.*\]$/.test(val) ? `<span class="ph">${esc(val)}</span>` : esc(val));
    const mail = (m) => (/^\[.*\]$/.test(m) ? v(m) : `<a href="mailto:${esc(m)}">${esc(m)}</a>`);
    const legalPage = (title, description, path, body, frTitle) => ({
      title: `${fr && frTitle ? frTitle : title}${suffix}`, description, crumbs: [crumb(fr && frTitle ? frTitle : title, h(path))], noindex: fr,
      html: `
    <div class="page-head"><div><h1>${fr && frTitle ? frTitle : title}</h1><p>${tr('Last updated', 'Dernière mise à jour')} : ${longDate(L.updated)}</p></div></div>
    ${fr ? `<div class="notice">Ce document n’existe qu’en anglais, qui est la version de référence. <a href="${path}">Ouvrir la version anglaise</a></div>` : ''}
    <article class="card legal">${body}</article>`,
    });

    const terms = () => legalPage('Terms of Use', `Terms of Use of ${SITE}, the Mario Kart 8 Deluxe time trial leaderboard.`, '/terms', `
    <h2>1. Purpose</h2>
    <p>These Terms of Use govern access to and use of <b>${esc(L.siteName)}</b> (${esc(L.siteUrl)}), a free, unofficial, community-run leaderboard for Mario Kart 8 Deluxe time trials (the "Site"), published by ${v(L.owner)} (the "Publisher").</p>
    <h2>2. Acceptance</h2>
    <p>By browsing the Site you agree to these Terms. Submitting a time requires you to explicitly accept them together with the <a href="/privacy">Privacy Policy</a>. If you do not agree, please do not use the Site.</p>
    <h2>3. Access to the Site</h2>
    <p>The Site is free. Browsing does not require an account; an optional account can be created by logging in with Discord. The Publisher makes reasonable efforts to keep it available but does not guarantee uninterrupted access and may suspend, modify or close it at any time, in particular for maintenance.</p>
    <p>If you are under the age of digital consent in your country (15 in France, 13 to 16 elsewhere in the EU), you must have the permission of a parent or legal guardian before submitting a time.</p>
    <h2>4. Submitting times</h2>
    <p>When you submit a time, you confirm that:</p>
    <ul>
      <li>the time was set by you, personally, on an unmodified copy of Mario Kart 8 Deluxe running on a Nintendo Switch console;</li>
      <li>no cheat, hacked save, modified game file, emulator speed-up, macro or any other unfair tool was used;</li>
      <li>the proof you provide is genuine, unedited and shows the submitted time;</li>
      <li>you have the right to share the proof (e.g. you made the video or screenshot yourself) and it does not infringe anyone else's rights.</li>
    </ul>
    <p>Each submission must be confirmed with a Discord account: either by logging in with Discord on the Site, or by using the <code>/verif</code> command on our Discord server. The first verified submission links your player name to your Discord account: afterwards, only this account can submit times under that name, and each Discord account can only be linked to one player name. Your player name can be changed from your account page (once every 7 days); to link it to another Discord account, contact a moderator. You can delete your account and all your times at any time from your account page.</p>
    <p>Only one player name may be used per person. Do not submit times under someone else's name.</p>
    <h2>5. Moderation</h2>
    <p>Every submission is reviewed by volunteer moderators before publication. Moderators may approve or reject any submission at their sole discretion, may ask for additional proof, and may remove an approved time or a player from the leaderboard at any time if a rule appears to have been broken. Moderation decisions are not subject to any compensation.</p>
    <h2>6. Content you submit</h2>
    <p>You remain the owner of the proofs you submit. By submitting them, you grant the Publisher a free, non-exclusive, worldwide licence to store, reproduce and display them on the Site and to share them with moderators, for as long as the time is displayed, solely for the purpose of running the leaderboard.</p>
    <p>You must not submit content that is illegal, offensive, hateful, sexually explicit, violent, defamatory, contains personal data of other people, or is unrelated to the submitted time. The same applies to player names, comments and profile pictures; moderators may remove a profile picture at any time.</p>
    <h2>7. Prohibited behaviour</h2>
    <ul>
      <li>Attempting to disrupt, overload or gain unauthorised access to the Site or its database;</li>
      <li>Sending spam or automated submissions;</li>
      <li>Impersonating another player or a moderator;</li>
      <li>Harassing other players or moderators.</li>
    </ul>
    <p>Any breach may lead to the removal of your times and a ban from submitting.</p>
    <h2>8. Intellectual property</h2>
    <p>Mario Kart, Nintendo Switch and the names of tracks and cups are trademarks of Nintendo. The Site is a fan project, is not affiliated with, endorsed or sponsored by Nintendo${L.trackImages || L.partImages
    ? '. Track preview images and combo icons (characters, vehicle parts) come from Mario Kart 8 Deluxe, © Nintendo, and are shown only to help identify the tracks and combos; they will be removed on request of the rights holder'
    : ', and does not use any game assets'}. All other elements of the Site (design, code, texts) belong to the Publisher, unless stated otherwise.</p>
    <h2>9. Liability</h2>
    <p>The Site and the leaderboards are provided "as is", for entertainment purposes only. The Publisher does not guarantee that the rankings are complete or error-free and cannot be held liable for any indirect damage resulting from the use of the Site. External links (videos, social networks) are under the sole responsibility of their publishers.</p>
    <h2>10. Personal data</h2>
    <p>The processing of your personal data is described in the <a href="/privacy">Privacy Policy</a>.</p>
    <h2>11. Changes</h2>
    <p>These Terms may be updated at any time. The date of the last update is shown at the top of this page. Continuing to use the Site after a change means you accept the new version.</p>
    <h2>12. Governing law</h2>
    <p>These Terms are governed by French law. In the event of a dispute, please contact us first so we can try to find an amicable solution. If no solution is found, the competent French courts will have jurisdiction, without prejudice to any mandatory consumer protection rules of your country of residence.</p>
    <h2>13. Contact</h2>
    <p>Any question about these Terms: ${mail(L.contactEmail)}${L.discordInvite ? ` or on our <a href="${esc(L.discordInvite)}" target="_blank" rel="noopener">Discord server</a>` : ''}.</p>`, 'Conditions d’utilisation');
    const privacy = () => legalPage('Privacy Policy', `How ${SITE} handles your personal data (GDPR).`, '/privacy', `
    <p>This policy explains what personal data <b>${esc(L.siteName)}</b> collects, why, and what your rights are, in accordance with the EU General Data Protection Regulation (GDPR).</p>
    <h2>1. Data controller</h2>
    <p>${v(L.owner)}, ${v(L.ownerAddress)} — contact: ${mail(L.contactEmail)}.</p>
    <h2>2. Data we collect</h2>
    <p><b>When you submit a time</b> (all provided by you):</p>
    <ul>
      <li>player name and country (your world region, e.g. Europe, is deduced from your country);</li>
      <li>track, engine class, time and, if you give it, the combo you used;</li>
      <li>your proof: a link or an uploaded image/video — note that a proof may contain your in-game name, your voice or your image if you include them;</li>
      <li>an optional comment;</li>
      <li>your <b>Discord user ID and username</b>, when you confirm the submission with <code>/verif</code>;</li>
      <li>if you <b>log in with Discord</b>: your Discord user ID, username and avatar. We never receive your email address or password, and we do not keep the access token Discord gives us. While you are logged in, we also record the time of your last activity on the Site (at most once a minute), used only for the Site's internal statistics (e.g. number of players online) and deleted with your session;</li>
      <li>if you <b>choose a profile picture</b> on your account page (optional): your Discord avatar, your MKCentral profile picture or an image you upload. A copy is stored on our server and shown publicly on your player page, in its preview image and in the Discord <code>/profil</code> command. A Discord or MKCentral picture is updated when you change it there. You can remove it at any time; it is deleted with your account;</li>
      <li>if your Discord account is linked to a public profile on <b>MKCentral</b> (mkcentral.com): the public information of that profile (MKCentral player name, country and team), refreshed every 7 days;</li>
      <li>the date of submission, and the review result (approved/rejected, moderator name, optional reason).</li>
      <li>if you take part in a <a href="/events">contest</a>: when you join our Discord server, the invite link you used and who created it (to count the invitations), and, if you win, your winning code and the payment details you send us to receive the prize (deleted once the prize is paid, except where the law requires keeping a proof of payment).</li>
    </ul>
    <p><b>Technical data:</b> your IP address is used temporarily, in memory only, to limit the number of submissions (anti-spam). It is never written to our database and is forgotten within 10 minutes. Our hosting provider may keep standard server logs for security purposes.</p>
    <p>We do not ask for your email address or real name, and we do not use any analytics or advertising tools.</p>
    <h2>3. Purposes and legal bases</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Purpose</th><th>Legal basis</th></tr></thead>
      <tbody>
        <tr><td>Reviewing your submission and publishing it on the leaderboards</td><td>Performance of the service you request by accepting the Terms of Use (Art. 6(1)(b) GDPR)</td></tr>
        <tr><td>Checking that you own your player name (Discord verification) and sending you notifications by Discord direct message (review status, overtaken in a top 10)</td><td>Performance of the service you request (Art. 6(1)(b) GDPR) and our legitimate interest in preventing impersonation (Art. 6(1)(f) GDPR)</td></tr>
        <tr><td>Showing a link to your public MKCentral profile and team on your player page, and pre-filling your player name and country when you create your account</td><td>Our legitimate interest in connecting the Site with the competitive community (Art. 6(1)(f) GDPR)</td></tr>
        <tr><td>Preventing spam and abuse</td><td>Our legitimate interest in keeping the Site working (Art. 6(1)(f) GDPR)</td></tr>
        <tr><td>Answering your requests</td><td>Our legitimate interest / legal obligations</td></tr>
      </tbody></table></div>
    <h2>4. What is public</h2>
    <p>Once a time is approved, the following are <b>publicly visible</b> on the Site: player name, country and world region, times, rankings, points and proof (link or file). Rejected and pending submissions are never public. The link between your player name and your Discord account is <b>not</b> displayed on the Site; it is only visible to the moderators.</p>
    <p>If your Discord account is linked to a public MKCentral profile, your player page also shows a link to it, with your MKCentral name and team.</p>
    <h2>5. Who receives your data</h2>
    <ul>
      <li><b>Moderators</b>: each submission is sent, with the Discord account that confirmed it, to a private channel of our Discord server, where volunteer moderators review it. Our Discord bot also sends you direct messages: your verification code, confirmation that your time is waiting for review, the result of the review, and a notice when someone overtakes or ties you in the top 10 of a track. Discord is operated by Discord Inc. (United States); data transferred to it is covered by the EU-US Data Privacy Framework and/or the European Commission's Standard Contractual Clauses. See <a href="https://discord.com/privacy" target="_blank" rel="noopener">Discord's privacy policy</a>.</li>
      <li><b>MKCentral</b> (mkcentral.com): to find your public MKCentral profile, the Site sends your Discord user ID to the public MKCentral registry, and nothing else. If you have no visible profile there, nothing is shown.</li>
      <li><b>Our hosting provider</b>: ${v(L.hostName)}, which stores the Site and its database.</li>
    </ul>
    <p>Your data is never sold or used for advertising.</p>
    <h2>6. Retention</h2>
    <ul>
      <li><b>Approved times</b>: kept as long as they are displayed on the leaderboard, or until you ask for their deletion.</li>
      <li><b>Rejected submissions</b>: automatically deleted, including any uploaded file, ${L.rejectedRetentionDays} days after the review.</li>
      <li><b>Pending submissions</b>: kept until they are reviewed. Submissions that are never confirmed on Discord are deleted, including any uploaded file, after 24 hours.</li>
      <li><b>Verification codes</b>: valid for 10 minutes, then deleted.</li>
      <li><b>Link between your player name and your Discord account</b>: kept as long as your player profile exists.</li>
      <li><b>Account</b>: kept until you delete it from your account page, which immediately deletes your profile, all your times and your proof files.</li>
      <li><b>Login sessions</b>: 30 days, or until you log out.</li>
      <li>The Discord review message may remain in the moderators' private channel; it is deleted on request.</li>
    </ul>
    <h2 id="cookies">7. Cookies and local storage</h2>
    <p>The Site uses no tracking or advertising cookies. Only if you log in with Discord, it sets two <b>strictly necessary</b> cookies (which do not require consent): <code>mk8_session</code>, which keeps you logged in for 30 days or until you log out, and <code>mk8_oauth</code>, which lasts 10 minutes during the login and protects it against forged requests. On your account page, your Discord avatar is loaded from Discord's servers.</p>
    <p>When you first visit the Site, a banner lets you <b>accept or refuse</b> these cookies; refusing is as easy as accepting. If you refuse, you can still browse and submit times with <code>/verif</code>, but you cannot log in, and your player name and country are not remembered in the form. Your choice is stored in your browser for 6 months, then asked again; you can change it at any time with the <b>Cookie settings</b> link at the bottom of every page. Logging out or refusing deletes the login cookie.</p>
    <p> It uses your browser's local storage, only on your device, to remember your player name and country (to pre-fill the form). You can clear it at any time from your browser settings. Fonts and flags are hosted on our own server: no third-party service is contacted while you browse, except external proof links you choose to open.</p>
    <h2>8. Your rights</h2>
    <p>You have the right to access, rectify and erase your data, to restrict or object to its processing, and to data portability. If you log in with Discord, you can change your player name and country, and delete your account and all your times yourself, on your account page. Otherwise, or for any other request, contact ${mail(L.contactEmail)}, indicating your player name. As we have no accounts, we may ask you to prove that you own the player name, for example by contacting us from the Discord account linked to it. We answer within one month.</p>
    <p>You also have the right to lodge a complaint with a supervisory authority, such as the CNIL in France (<a href="https://www.cnil.fr" target="_blank" rel="noopener">cnil.fr</a>) or the authority of your country of residence.</p>
    <h2>9. Security</h2>
    <p>We take reasonable measures to protect your data (restricted access to the server and database, moderation limited to authorised Discord members). No system is perfectly secure, however.</p>
    <h2>10. Children</h2>
    <p>If you are under the age of digital consent in your country (15 in France), please ask a parent or legal guardian before submitting a time. A parent can ask us to delete a child's data at any time.</p>
    <h2>11. Changes</h2>
    <p>We may update this policy. The date of the last update is shown at the top of this page.</p>`, 'Politique de confidentialité');
    const legal = () => legalPage('Legal Notice', `Legal notice of ${SITE}: publisher, hosting and credits.`, '/legal', `
    <h2>Publisher</h2>
    <p><b>${v(L.owner)}</b><br>${v(L.ownerAddress)}<br>Email: ${mail(L.contactEmail)}</p>
    <p>Publication director: ${v(L.owner)}</p>
    <h2>Hosting</h2>
    <p><b>${v(L.hostName)}</b><br>${v(L.hostAddress)}</p>
    <h2>Nature of the site</h2>
    <p>${esc(L.siteName)} is a free, non-commercial, fan-made community leaderboard. It is not affiliated with, endorsed or sponsored by Nintendo. Mario Kart and Nintendo Switch are trademarks of Nintendo. Track and cup names${L.trackImages || L.partImages ? ', the track preview screenshots and the combo icons (© Nintendo),' : ''} are used only to identify the leaderboards and combos.</p>
    <h2>User content</h2>
    <p>Times and proofs are submitted by players and reviewed by volunteer moderators before publication. To report content that you believe is unlawful or infringes your rights, contact ${mail(L.contactEmail)} with the link to the page concerned and the reason for your request; it will be handled promptly.</p>
    <h2>Credits</h2>
    <p>World record data: <a href="https://mkwrs.com/mk8dx/" target="_blank" rel="noopener">mkwrs.com</a>.</p>${L.trackImages ? `
    <p>Track images: in-game course icons of Mario Kart 8 Deluxe, © Nintendo, obtained from the <a href="https://www.mariowiki.com" target="_blank" rel="noopener">Super Mario Wiki</a>.</p>` : ''}${L.partImages ? `
    <p>Combo icons (characters, bodies, tires, gliders): Mario Kart 8 Deluxe artwork, © Nintendo, obtained from the <a href="https://www.mariowiki.com" target="_blank" rel="noopener">Super Mario Wiki</a>.</p>` : ''}
    <p>Flags: <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noopener">flag-icons</a> (MIT licence). Fonts: Inter and Russo One (SIL Open Font License).</p>
    <p>See also the <a href="/terms">Terms of Use</a> and the <a href="/privacy">Privacy Policy</a>.</p>`, 'Mentions légales');
    const pointsEn = () => legalPage('How points work', 'How the Mario Kart 8 Deluxe leaderboard points are calculated: 1,000 points for a record, proportional to the record time otherwise.', '/points', `
    <h2>On a track</h2>
    <p>For each track and engine class, only your <b>best approved time</b> counts. You earn:</p>
    <p style="font-size:17px"><b>points = 1,000 × record time ÷ your time</b></p>
    <ul>
      <li>The record holder gets <b>1,000</b> points.</li>
      <li>A time 1% slower than the record is worth about <b>990</b> points.</li>
      <li>A time 10% slower is worth about <b>909</b> points.</li>
    </ul>
    <p>Every track is worth the same, whether it lasts 1:30 or 2:30.</p>
    <h2>Rankings</h2>
    <ul>
      <li><b>Players</b>: sum of your points on all tracks — being fast <i>and</i> playing many tracks both pay off.</li>
      <li><b>Countries</b>: sum of the points of all players from that country.</li>
      <li><b>Regions</b> (Europe, North America, South America, Asia, Africa, Oceania): sum of the points of all players from that part of the world. Your region is deduced from your country.</li>
    </ul>
    <p>When a new record is set, everyone's points on that track are recalculated.</p>`);

    const points = () => (fr ? {
      title: `Comment marchent les points${suffix}`,
      description: 'Comment sont calculés les points du classement Mario Kart 8 Deluxe : 1 000 points pour un record, proportionnels au temps du record sinon.',
      crumbs: [crumb('Comment marchent les points', h('/points'))],
      html: `
    <div class="page-head"><div><h1>Comment marchent les points</h1></div></div>
    <article class="card legal">
    <h2>Sur un circuit</h2>
    <p>Pour chaque circuit et chaque cylindrée, seul ton <b>meilleur temps validé</b> compte. Tu gagnes :</p>
    <p style="font-size:17px"><b>points = 1 000 × temps du record ÷ ton temps</b></p>
    <ul>
      <li>Le détenteur du record gagne <b>1 000</b> points.</li>
      <li>Un temps 1 % plus lent que le record vaut environ <b>990</b> points.</li>
      <li>Un temps 10 % plus lent vaut environ <b>909</b> points.</li>
    </ul>
    <p>Chaque circuit vaut autant, qu’il dure 1:30 ou 2:30.</p>
    <h2>Classements</h2>
    <ul>
      <li><b>Joueurs</b> : somme de tes points sur tous les circuits — être rapide <i>et</i> jouer beaucoup de circuits sont tous les deux récompensés.</li>
      <li><b>Pays</b> : somme des points de tous les joueurs de ce pays.</li>
      <li><b>Régions</b> (Europe, Amérique du Nord, Amérique du Sud, Asie, Afrique, Océanie) : somme des points de tous les joueurs de cette partie du monde. Ta région est déduite de ton pays.</li>
    </ul>
    <p>Quand un nouveau record est établi, les points de tout le monde sur ce circuit sont recalculés.</p>
    </article>`,
    } : pointsEn());

    // Personal page: the browser fills it in (see app.js), search engines do not index it
    function account() {
      return {
        title: `${tr('My account', 'Mon compte')}${suffix}`, description: tr(`Log in to ${SITE} with Discord.`, `Connexion à ${SITE} avec Discord.`), crumbs: [], noindex: true,
        html: `<div class="page-head"><div><h1>${tr('My account', 'Mon compte')}</h1><p>${tr('Loading…', 'Chargement…')}</p></div></div>`,
      };
    }

    // Private page filled in by the browser for admins only; looks like any other missing page otherwise
    function admin() {
      return {
        title: `Admin${suffix}`, description: 'Admin', crumbs: [], noindex: true,
        html: '<div class="page-head"><div><h1>Admin</h1><p>Loading…</p></div></div>',
      };
    }

    function notfound() {
      return {
        title: `${tr('Page not found', 'Page introuvable')}${suffix}`, description: tr('This page does not exist.', 'Cette page n’existe pas.'), crumbs: [], noindex: true,
        html: `<div class="page-head"><div><h1>${tr('Page not found', 'Page introuvable')}</h1></div></div>${empty(tr('This page does not exist', 'Cette page n’existe pas'), ` <a href="${h('/')}">${tr('Back to the home page', 'Retour à l’accueil')}</a>`)}`,
      };
    }

    // ---------- Events (contests) ----------
    const utc = (sql) => `${new Date(`${sql.replace(' ', 'T')}Z`).toLocaleString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`;
    const EVENT_HOW = fr ? {
      track: (e) => `Fais ton meilleur temps sur <a href="${url.track(e.track_id, e.cc)}">${esc(trackById[e.track_id]?.name)} ${e.cc}cc</a> et <a href="${url.submit('', '', e.id)}">envoie-le</a> pendant le concours. Le meilleur temps validé gagne ; en cas d’égalité, le premier envoyé gagne.`,
      progress: () => 'Envoie de nouveaux temps et améliore tes records : le joueur qui <b>gagne le plus de points</b> (150cc et 200cc confondus) pendant le concours l’emporte. Il faut au moins un temps validé envoyé pendant le concours.',
      invites: () => 'Invite tes amis sur notre serveur Discord avec <b>ton propre lien d’invitation</b>. Chaque joueur invité qui arrive pendant le concours, lie un compte sur le site et obtient <b>un temps validé</b> compte pour toi.',
      countries: () => 'Chaque point gagné pendant le concours par les joueurs d’un pays compte pour ce pays. Le pays qui <b>gagne le plus de points</b> l’emporte : son <b>meilleur contributeur</b> reçoit le lot et tous ses contributeurs obtiennent le rôle de champion sur Discord.',
    } : {
      track: (e) => `Set your best time on <a href="${url.track(e.track_id, e.cc)}">${esc(trackById[e.track_id]?.name)} ${e.cc}cc</a> and <a href="${url.submit('', '', e.id)}">submit it</a> during the contest. The fastest approved time wins; in case of a tie, the time submitted first wins.`,
      progress: () => 'Submit new times and improve your records: the player who <b>gains the most points</b> (150cc and 200cc together) during the contest wins. At least one approved time submitted during the contest is required.',
      invites: () => 'Invite your friends to our Discord server with <b>your own invite link</b>. Each invited player who joins during the contest, links an account on the site and gets <b>an approved time</b> counts for you.',
      countries: () => 'Every point gained during the contest by the players of a country counts for that country. The country that <b>gains the most points</b> wins: its <b>top contributor</b> receives the prize and all its contributors get the champion role on Discord.',
    };
    const STATUS_LABEL = fr ? { running: '🟢 En cours', reviewing: '⏱️ Envois fermés — résultats bientôt', ended: '🏁 Terminé', cancelled: '❌ Annulé' }
      : { running: '🟢 Running', reviewing: '⏱️ Submissions closed — results soon', ended: '🏁 Ended', cancelled: '❌ Cancelled' };
    // Contest titles are stored in English; the French pages rebuild the title of a Track of the Week with the French track name
    const FR_TYPE = { track: 'Circuit de la semaine', progress: 'Plus grosse progression', invites: 'Concours d’invitations', countries: 'Bataille des pays' };
    const eventTitle = (e) => {
      if (!fr) return e.title;
      if (e.type === 'track' && trackById[e.track_id] && e.title.startsWith('Track of the Week')) return `${FR_TYPE.track} : ${trackName(e.track_id)} ${e.cc}cc`;
      return e.title === e.label && FR_TYPE[e.type] ? FR_TYPE[e.type] : e.title;
    };
    const prizeText = (e) => (fr ? String(e.prize).replace(/^€(\d+) Nintendo eShop gift card$/, 'Carte cadeau Nintendo eShop de $1 €') : e.prize);
    const eventCard = (e) => `<a class="card event-card" href="${h(`/events/${e.id}`)}">
        <span class="event-emoji" aria-hidden="true">${e.emoji}</span>
        <span class="event-body"><b>${esc(eventTitle(e))}</b>
          <span class="muted small">${STATUS_LABEL[e.status]} · ${e.status === 'running' ? `${tr('ends', 'fin le')} ${esc(utc(e.ends_at))}` : e.status === 'reviewing' ? `${tr('results', 'résultats le')} ${esc(utc(e.results_at))}` : esc(utc(e.ends_at))}</span>
          <span class="small">${tr('Prize', 'Lot')} : <b>${esc(prizeText(e))}</b>${e.winners.length ? ` · ${tr('Winner', 'Gagnant')} : <b>${esc(e.winners[0].name)}</b>` : ''}</span></span></a>`;

    function events(route, { list = [] }) {
      const live = list.filter((e) => e.status === 'running' || e.status === 'reviewing');
      const past = list.filter((e) => e.status === 'ended');
      return {
        title: tr(`Mario Kart 8 Deluxe contests and prizes${suffix}`, `Concours Mario Kart 8 Deluxe avec lots${suffix}`),
        description: tr('Free Mario Kart 8 Deluxe time trial contests: track of the week, biggest progress, invitations and battle of countries, with prizes.',
          'Concours contre-la-montre Mario Kart 8 Deluxe gratuits : circuit de la semaine, plus grosse progression, invitations et bataille des pays, avec des lots.'),
        crumbs: [crumb(tr('Events', 'Concours'), h('/events'))],
        html: `
    <div class="page-head"><div><h1>${tr('Contests', 'Concours')}</h1><p>${tr('Free contests with prizes for the community. No purchase needed.', 'Des concours gratuits avec des lots pour la communauté. Sans obligation d’achat.')} <a class="player-link" href="${h('/events/rules')}">${tr('Official rules', 'Règlement officiel')}</a></p></div></div>
    <h2 class="section-title">${tr('Running now', 'En cours')}</h2>
    ${live.length ? `<div class="event-list">${live.map(eventCard).join('')}</div>` : empty(tr('No contest right now', 'Aucun concours en ce moment'), tr('Join our Discord to be told when the next one starts!', 'Rejoins notre Discord pour être prévenu du prochain !'))}
    ${past.length ? `<h2 class="section-title">${tr('Past contests', 'Concours passés')}</h2><div class="event-list">${past.map(eventCard).join('')}</div>` : ''}`,
      };
    }

    function event(route, { event: e }) {
      if (!e) return notfound();
      const done = e.status === 'ended';
      const medal = ['🥇', '🥈', '🥉'];
      const scoreHead = fr ? { track: 'Temps', progress: 'Points gagnés', invites: 'Joueurs invités', countries: 'Points gagnés' }[e.type]
        : { track: 'Time', progress: 'Points gained', invites: 'Invited players', countries: 'Points gained' }[e.type];
      return {
        title: tr(`${eventTitle(e)} — Mario Kart 8 Deluxe contest${suffix}`, `${eventTitle(e)} — Concours Mario Kart 8 Deluxe${suffix}`),
        description: tr(`${eventTitle(e)}: free Mario Kart 8 Deluxe contest, prize ${prizeText(e)}. ${e.status === 'running' ? `Ends ${utc(e.ends_at)}.` : ''}`,
          `${eventTitle(e)} : concours Mario Kart 8 Deluxe gratuit, lot ${prizeText(e)}. ${e.status === 'running' ? `Fin le ${utc(e.ends_at)}.` : ''}`),
        crumbs: [crumb(tr('Events', 'Concours'), h('/events')), crumb(eventTitle(e), h(`/events/${e.id}`))],
        html: `
    <div class="page-head"><div><p class="crumbs"><a class="player-link" href="${h('/events')}">← ${tr('Contests', 'Concours')}</a> · ${tr('Contest', 'Concours')} #${e.id}</p>
      <h1>${e.emoji} ${esc(eventTitle(e))}</h1><p>${STATUS_LABEL[e.status]}</p></div>
      ${e.status === 'running' && e.type !== 'invites' ? `<div class="page-actions"><a class="btn btn-primary" href="${url.submit('', '', e.id)}">${tr('Submit my time', 'Envoyer mon temps')}</a></div>` : ''}</div>
    <div class="account-grid event-info">
      <section class="card card-pad"><h2 class="card-title">${tr('How to take part', 'Comment participer')}</h2><p>${EVENT_HOW[e.type](e)}</p>
        <p class="muted small">${tr('Free, no purchase needed. You need an account on the site linked to Discord to win.', 'Gratuit, sans obligation d’achat. Il faut un compte sur le site lié à Discord pour gagner.')} <a href="${h('/events/rules')}">${tr('Official rules', 'Règlement officiel')}</a></p></section>
      <section class="card card-pad"><h2 class="card-title">${tr('Prize', 'Lot')}</h2><p class="event-prize">${esc(prizeText(e))}</p>
        <p class="muted small">${e.type === 'countries' ? tr('For the top contributor of the winning country.', 'Pour le meilleur contributeur du pays gagnant.') : tr(`${e.winners_count} winner${e.winners_count > 1 ? 's' : ''}.`, `${e.winners_count} gagnant${e.winners_count > 1 ? 's' : ''}.`)}</p>
        <p class="small">${tr('Start', 'Début')} : ${esc(utc(e.starts_at))}<br>${tr('End of submissions', 'Fin des envois')} : <b>${esc(utc(e.ends_at))}</b><br>${tr('Results', 'Résultats')} : ${esc(utc(e.results_at))}</p></section>
    </div>
    ${done ? `<h2 class="section-title">${tr('Winners', 'Gagnants')}</h2>${e.winners.length ? `<div class="card table-wrap"><table class="winners-table"><tbody>${e.winners.map((w) => `<tr>
        <td>${medal[w.rank - 1] || w.rank}</td><td>${flag(w.country)}${w.player_id ? playerLink(w.player_id, w.name) : esc(w.name)}</td><td class="num time">${esc(w.score)}</td></tr>`).join('')}</tbody></table></div>`
    : empty(tr('No winner', 'Aucun gagnant'), tr('No eligible participant.', 'Aucun participant éligible.'))}` : ''}
    <h2 class="section-title">${done ? tr('Final standings', 'Classement final') : tr('Live standings', 'Classement en direct')} <span class="muted small">(${e.participants} participant${e.participants === 1 ? '' : 's'})</span></h2>
    ${e.standings.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>#</th><th>${e.type === 'countries' ? tr('Country', 'Pays') : tr('Player', 'Joueur')}</th><th class="num">${scoreHead}</th>${e.type === 'countries' ? `<th class="hide-sm">${tr('Players', 'Joueurs')}</th>` : ''}</tr></thead>
      <tbody>${e.standings.map((r) => `<tr><td>${rank(r.rank)}</td>
        <td>${flag(r.country)}${r.player_id ? playerLink(r.player_id, r.name) : esc(r.name)}</td>
        <td class="num time">${esc(r.display)}</td>${e.type === 'countries' ? `<td class="hide-sm muted">${esc(r.detail || '')}</td>` : ''}</tr>`).join('')}</tbody></table></div>`
    : empty(tr('No participant yet', 'Aucun participant pour l’instant'), e.status === 'running' ? tr('Be the first!', 'Sois le premier !') : '')}`,
      };
    }

    // ---------- Private leaderboards (made by a player for a stream, a video…) ----------
    const PB_STATUS = { upcoming: tr('⏳ Starts soon', '⏳ Commence bientôt'), running: tr('🟢 Running', '🟢 En cours'), ended: tr('🏁 Over', '🏁 Terminé') };
    const isoOf = (sql) => `${sql.replace(' ', 'T')}Z`;

    function privateBoard(route, { board: b }) {
      if (!b) return notfound();
      const t = trackById[b.track_id] || { name: b.track_id, cup: '' };
      const done = b.status === 'ended';
      const rows = b.standings || [];
      const top = rows.slice(0, 3);
      const medal = ['🥇', '🥈', '🥉'];
      const countdown = b.status === 'ended' ? ''
        : `<p class="pb-countdown"><span class="muted">${b.status === 'upcoming' ? tr('Starts in', 'Commence dans') : tr('Ends in', 'Se termine dans')}</span>
          <b data-countdown="${isoOf(b.status === 'upcoming' ? b.starts_at : b.ends_at)}">…</b></p>`;
      return {
        title: `${b.title} — ${t.name} ${b.cc}cc | ${tr('Private leaderboard', 'Classement privé')}${suffix}`,
        description: tr(`Private Mario Kart 8 Deluxe leaderboard on ${t.name} ${b.cc}cc${b.owner ? ` by ${b.owner}` : ''}: ${done ? 'final standings' : `submit your time before ${utc(b.ends_at)}`}.`,
          `Classement privé Mario Kart 8 Deluxe sur ${t.name} ${b.cc}cc${b.owner ? ` par ${b.owner}` : ''} : ${done ? 'classement final' : `envoie ton temps avant le ${utc(b.ends_at)}`}.`),
        crumbs: [], noindex: true, og: true,
        html: `
    <section class="card pb-hero">
      ${trackImage(t, 'pb-img')}
      <div class="pb-info">
        <p class="pb-kicker">🔒 ${tr('Private leaderboard', 'Classement privé')}${b.owner ? ` · ${tr('by', 'par')} ${flag(b.owner_country)}<b>${esc(b.owner)}</b>` : ''}</p>
        <h1>${esc(b.title)}</h1>
        <p class="pb-track">${esc(t.name)} <span class="pill pill-cc">${b.cc}cc</span> <span class="muted small">${esc(t.cup)}</span></p>
        <p class="pb-status">${PB_STATUS[b.status]}${b.ended_early ? ` · ${tr('ended early', 'terminé plus tôt')}` : ''}</p>
        ${countdown}
        <p class="muted small">${tr('Start', 'Début')} : ${esc(utc(b.starts_at))}<br>${tr('End', 'Fin')} : <b>${esc(utc(b.ends_at))}</b></p>
        <div class="pb-actions">
          ${b.status === 'running' ? `<a class="btn btn-primary" href="${url.submit(b.track_id, b.code)}">${tr('Submit my time', 'Envoyer mon temps')}</a>` : ''}
          <button type="button" class="btn" id="pbShare" data-code="${esc(b.code)}">${SHARE_ICON} ${tr('Share the link', 'Partager le lien')}</button>
        </div>
      </div>
    </section>
    ${done && top.length ? `<h2 class="section-title">${tr('Podium', 'Podium')}</h2>
    <div class="card table-wrap"><table class="winners-table"><tbody>${top.map((r, i) => `<tr>
      <td>${medal[i]}</td><td>${flag(r.country)}${playerLink(r.player_id, r.name, b.cc)}</td><td class="num time">${fmt(r.time_ms)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="section-row"><h2 class="section-title">${done ? tr('Final standings', 'Classement final') : tr('Live standings', 'Classement en direct')}
      <span class="muted small">(${rows.length} participant${rows.length === 1 ? '' : 's'})</span></h2>
      ${b.pending ? `<span class="muted small">⏳ ${tr(`${b.pending} time${b.pending === 1 ? '' : 's'} waiting for a moderator`, `${b.pending} temps en attente de validation`)}</span>` : ''}</div>
    ${rows.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>#</th><th>${tr('Player', 'Joueur')}</th><th class="hide-sm">Combo</th><th class="num">${tr('Time', 'Temps')}</th><th class="num hide-sm">${tr('Gap', 'Écart')}</th><th>${tr('Proof', 'Preuve')}</th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td>${rank(r.rank)}</td>
        <td>${flag(r.country)}${playerLink(r.player_id, r.name, b.cc)}</td>
        <td class="hide-sm">${comboCell(r)}</td>
        <td class="num time">${fmt(r.time_ms)}</td>
        <td class="num gap hide-sm">${gap(r.time_ms, rows[0].time_ms)}</td>
        <td class="proof-cell">${proofCell(r)}${shareBtn(r)}</td></tr>`).join('')}</tbody></table></div>`
    : empty(tr('No time yet', 'Aucun temps pour l’instant'), b.status === 'running' ? `<a href="${url.submit(b.track_id, b.code)}">${tr('Be the first!', 'Sois le premier !')}</a>` : '')}
    ${(b.history || []).length ? `<h2 class="section-title">${tr('Evolution of the first place', 'Évolution de la 1re place')}</h2>
    <div class="card card-pad history pb-history">${progressChart(b.history.map((x) => ({ ...x, label: x.name })), tr(`First place of "${b.title}" during the contest (UTC)`, `1re place de « ${b.title} » pendant le concours (heure UTC)`), { withTime: true })}
      <div class="table-wrap"><table><thead><tr><th>${tr('When (UTC)', 'Quand (UTC)')}</th><th>${tr('Player', 'Joueur')}</th><th class="num">${tr('Time', 'Temps')}</th><th class="num hide-sm">${tr('Improvement', 'Amélioration')}</th></tr></thead>
      <tbody>${b.history.slice().reverse().map((x) => `<tr><td class="muted">${esc(shortDateTime(x.date))}</td>
        <td>${flag(x.country)}${playerLink(x.player_id, x.name, b.cc)}</td><td class="num time">${fmt(x.time_ms)}</td>
        <td class="num gap hide-sm">${x.improvement ? `−${secs(x.improvement)}` : tr('First time', 'Premier temps')}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`,
      };
    }

    // /private (also reached by old links /private#CODE): open a leaderboard with its code
    function privateHome() {
      return {
        title: `${tr('Private leaderboard', 'Classement privé')}${suffix}`, crumbs: [], noindex: true,
        description: tr('Open a private Mario Kart 8 Deluxe leaderboard with its code.', 'Ouvre un classement privé Mario Kart 8 Deluxe avec son code.'),
        html: `
    <div class="page-head"><div><h1>🔒 ${tr('Private leaderboard', 'Classement privé')}</h1><p>${tr('Enter the code you were given to open the leaderboard.', 'Entre le code qu’on t’a donné pour ouvrir le classement.')}</p></div></div>
    <form class="card card-pad form-card" id="pbOpen" novalidate>
      <label for="pbCode">Code</label>
      <div class="inline-form"><input id="pbCode" name="code" maxlength="16" autocomplete="off" autocapitalize="characters" placeholder="ABCD2345">
        <button class="btn btn-primary" type="submit">${tr('Open', 'Ouvrir')}</button></div>
      <p class="hint">${tr('Want your own? Create one from <a href="/account">your account page</a>.', `Tu veux le tien ? Crée-le depuis <a href="${h('/account')}">ta page compte</a>.`)}</p>
    </form>`,
      };
    }

    function eventRules(route, { reviewHours = 24 }) {
      const o = v(L.owner); const contact = mail(L.contactEmail);
      return {
        title: `${tr('Contest rules', 'Règlement des concours')}${suffix}`, noindex: fr,
        description: tr(`Official rules of the ${SITE} contests: free entry, no purchase, cash prizes.`, `Règlement officiel des concours ${SITE} : gratuits, sans obligation d’achat, lots en argent.`),
        crumbs: [crumb(tr('Events', 'Concours'), h('/events')), crumb(tr('Contest rules', 'Règlement'), h('/events/rules'))],
        html: `
    <div class="page-head"><div><h1>${tr('Contest rules', 'Règlement des concours')}</h1><p>${tr('Last updated', 'Dernière mise à jour')} : ${longDate(L.updated)} · <a class="player-link" href="#fr">Version française</a></p></div></div>
    <article class="card legal">
    <h2>1. Organizer</h2>
    <p>The contests are organized by ${o}, ${v(L.ownerAddress)} (contact: ${contact}), publisher of ${esc(L.siteName)} (${esc(L.siteUrl)}), a free, non-commercial, fan-made website. They are not sponsored, endorsed or administered by Nintendo, Discord or Reddit.</p>
    <h2>2. Free entry, no purchase</h2>
    <p>Taking part is <b>completely free</b>. <b>No purchase, payment or fee of any kind</b> is required, and nothing can be bought on the Site or on our Discord server. Entrants keep their usual internet costs, which are not refunded.</p>
    <h2>3. Who can take part</h2>
    <ul>
      <li>Any natural person with an account on the Site linked to a Discord account, and a member of our Discord server.</li>
      <li>Minors must have the permission of a parent or legal guardian, who may be asked to confirm it before the prize is paid.</li>
      <li>One account per person. The organizer and the people who run a contest (e.g. moderators reviewing its times) cannot win that contest.</li>
    </ul>
    <h2>4. The contests</h2>
    <p>Each contest is announced on our Discord server and on the <a href="/events">Contests page</a> with its type, dates, prize and number of winners.</p>
    <ul>
      <li><b>Track of the Week</b>: the fastest approved time on the chosen track and engine class, submitted during the contest. Tie: the time submitted first wins. It can run automatically: a new one starts each week as soon as the previous one closes, on a track and engine class drawn at random (never the same track twice in a row).</li>
      <li><b>Biggest Progress</b>: the most leaderboard points gained during the contest (150cc and 200cc together), with at least one approved time submitted during the contest.</li>
      <li><b>Invitation Contest</b>: the most players invited with the entrant's own Discord invite link who join during the contest, link an account on the Site and have at least one approved time. Tie: the earliest invitation wins.</li>
      <li><b>Battle of Countries</b>: the country whose players gain the most points during the contest. The prize goes to the player of that country who gained the most points (the "top contributor"); the other contributors of that country receive a Discord role only.</li>
    </ul>
    <p>Points are calculated as explained on <a href="/points">How points work</a>. Only times approved by the moderators count, after checking their proof.</p>
    <h2>5. Dates and results</h2>
    <p>Submissions are accepted until the end date shown in the announcement. The moderators then have up to ${reviewHours} hours to review the last submissions; the results are calculated automatically at the time shown on the contest page and published on Discord and on the Site. The standings shown during the contest are provisional.</p>
    <h2>6. Prizes and winning code</h2>
    <ul>
      <li>Prizes are <b>sums of money</b> or <b>digital gift cards</b> (e.g. a Nintendo eShop gift card) stated in the announcement of each contest. They are personal, not transferable and cannot be exchanged for anything else (a gift card cannot be exchanged for money).</li>
      <li>Each winner receives a <b>unique winning code</b> by Discord private message. This code is the proof of the win: keep it private.</li>
      <li>To receive the prize, the winner sends their code to the organizer (Discord private message to an admin, or ${contact}) <b>within 30 days</b> after the results, with the details needed for the payment (bank transfer or PayPal) or, for a gift card, the country of their Nintendo account (gift cards only work in the eShop of their region). The organizer may check the winner's identity and, for a minor, the parental permission.</li>
      <li>The prize is paid within 30 days after the code and payment details have been received; a gift card is sent as a code by Discord private message. A prize not claimed within 30 days is lost.</li>
      <li>If a winner's Discord private messages are closed, they must contact an admin within the same 30 days.</li>
      <li>The winner is responsible for any tax obligation that may apply in their country.</li>
    </ul>
    <h2>7. Fair play</h2>
    <p>Cheating, modified games, false proofs, several accounts, fake or automated invitations, or any attempt to manipulate a contest leads to disqualification, the removal of the times concerned and, if needed, a ban. The organizer may withhold or reclaim a prize obtained in breach of these rules.</p>
    <h2>8. Changes and cancellation</h2>
    <p>The organizer may shorten, extend, change or cancel a contest in case of force majeure, fraud or technical problems. Any change is announced on Discord and on the Site. No compensation is due if a contest is cancelled before its results.</p>
    <h2>9. Personal data</h2>
    <p>The contests use the data described in the <a href="/privacy">Privacy Policy</a> (player name, country, times, Discord account and, for invitations, who invited whom on Discord). The payment details of a winner are used only to pay the prize and deleted once the payment is made, except where the law requires keeping proof of the payment.</p>
    <h2>10. Applicable law</h2>
    <p>These rules are governed by French law. Any question or complaint should be sent to ${contact}; we will look for an amicable solution first. These rules are available free of charge on this page.</p>

    <h2 id="fr">Règlement des concours (version française)</h2>
    <p><b>Organisateur</b> : ${o}, ${v(L.ownerAddress)} (contact : ${contact}), éditeur de ${esc(L.siteName)}, site gratuit, non commercial et réalisé par des fans. Les concours ne sont ni organisés, ni parrainés, ni approuvés par Nintendo, Discord ou Reddit.</p>
    <p><b>Participation gratuite et sans obligation d'achat</b> : aucun achat, paiement ou frais n'est demandé, et rien n'est en vente sur le Site ou sur notre serveur Discord. Les frais de connexion internet habituels ne sont pas remboursés.</p>
    <p><b>Participants</b> : toute personne physique ayant un compte sur le Site lié à un compte Discord et membre de notre serveur Discord. Les mineurs doivent avoir l'autorisation d'un parent ou tuteur légal, qui pourra être demandée avant le versement du lot. Un seul compte par personne. L'organisateur et les personnes qui gèrent un concours (par exemple les modérateurs qui valident ses temps) ne peuvent pas le gagner.</p>
    <p><b>Les concours</b> : « Track of the Week » (meilleur temps validé sur le circuit imposé ; en cas d'égalité, le premier envoyé gagne ; il peut être automatique : un nouveau commence chaque semaine dès la fin du précédent, sur un circuit et une cylindrée tirés au sort, jamais le même circuit deux fois de suite) ; « Biggest Progress » (le plus de points gagnés, 150cc et 200cc confondus, avec au moins un temps validé envoyé pendant le concours) ; « Invitation Contest » (le plus de joueurs invités avec son propre lien d'invitation Discord, arrivés pendant le concours, avec un compte lié et au moins un temps validé) ; « Battle of Countries » (le pays dont les joueurs gagnent le plus de points ; le lot revient au joueur de ce pays qui a gagné le plus de points, les autres contributeurs reçoivent seulement un rôle Discord). Seuls les temps validés par les modérateurs comptent.</p>
    <p><b>Dates et résultats</b> : les envois sont acceptés jusqu'à la date de fin annoncée. Les modérateurs disposent ensuite de ${reviewHours} heures au plus pour valider les derniers temps ; les résultats sont calculés automatiquement et publiés sur Discord et sur le Site. Les classements affichés pendant le concours sont provisoires.</p>
    <p><b>Lots et code gagnant</b> : les lots sont des <b>sommes d'argent</b> ou des <b>cartes cadeaux numériques</b> (par exemple une carte cadeau Nintendo eShop) indiquées dans l'annonce de chaque concours, personnelles, non cessibles et non échangeables (une carte cadeau ne peut pas être échangée contre de l'argent). Chaque gagnant reçoit en message privé Discord un <b>code gagnant unique</b>, qui est la preuve de son gain et doit rester confidentiel. Pour recevoir son lot, le gagnant envoie son code à l'organisateur (message privé à un administrateur ou ${contact}) <b>dans les 30 jours</b> suivant les résultats, avec les informations nécessaires au paiement (virement ou PayPal) ou, pour une carte cadeau, le pays de son compte Nintendo (une carte ne fonctionne que sur l'eShop de sa région). L'organisateur peut vérifier l'identité du gagnant et, pour un mineur, l'autorisation parentale. Le lot est versé dans les 30 jours suivant la réception du code et des informations de paiement ; une carte cadeau est envoyée sous forme de code en message privé Discord. Un lot non réclamé dans les 30 jours est perdu. Le gagnant est responsable de ses éventuelles obligations fiscales.</p>
    <p><b>Fair-play</b> : triche, jeu modifié, fausses preuves, comptes multiples, invitations fictives ou automatisées, ou toute tentative de manipulation entraînent la disqualification, la suppression des temps concernés et, si nécessaire, un bannissement. L'organisateur peut refuser ou réclamer un lot obtenu en violation du règlement.</p>
    <p><b>Modification et annulation</b> : l'organisateur peut écourter, prolonger, modifier ou annuler un concours en cas de force majeure, de fraude ou de problème technique ; toute modification est annoncée sur Discord et sur le Site. Aucune indemnité n'est due en cas d'annulation avant les résultats.</p>
    <p><b>Données personnelles</b> : voir la <a href="/privacy">politique de confidentialité</a>. Les informations de paiement d'un gagnant servent uniquement au versement du lot et sont supprimées une fois le paiement effectué, sauf obligation légale de conservation d'une preuve de paiement.</p>
    <p><b>Droit applicable</b> : le présent règlement est soumis au droit français. Toute question ou réclamation est à adresser à ${contact} ; une solution amiable sera recherchée en priorité. Le règlement est consultable gratuitement sur cette page.</p>
    </article>`,
      };
    }

    const VIEWS = { home, tracks, track, players, player, countries, regions, submit, terms, privacy, legal, points, account, admin, events, event, eventRules, notfound, private: privateBoard, privateHome };

    // Renders a route with its data
    function page(route, data, extra) {
      const p = VIEWS[route.view](route, data || {}, extra);
      const crumbs = p.crumbs || [];
      const jsonLd = [...(p.jsonLd || [])];
      if (crumbs.length) {
        jsonLd.push({
          '@context': 'https://schema.org', '@type': 'BreadcrumbList',
          itemListElement: [crumb(tr('Home', 'Accueil'), h('/')), ...crumbs].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${L.siteUrl}${c.path}` })),
        });
      }
      return { ...p, jsonLd, canonical: `${L.siteUrl}${canonicalPath(route)}` };
    }

    return { lang, tr, h, trackById, trackName, parseRoute, canonicalPath, fromLegacyHash, page, url, esc, fmt, regionName, countryName, countryOptions, flag, DISCORD_ICON, comboCell, partPicker, trackPicker, PART_KINDS, shareBtn, SHARE_ICON };
  };
}));
