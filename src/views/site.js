// What every page needs: tracks, cups, countries, regions, combo parts, legal information,
// and the page renderer built on them
const trackImages = require('../images/trackImages');
const PARTS = require('../game/parts');
const LEGAL = require('../config/legal');
const createPages = require('./pages');
const { TRACKS, CUPS, CUPS_FR } = require('../game/tracks');
const { GAMES, CURRENT } = require('../game/games');
const { COUNTRIES, REGIONS } = require('../game/countries');

// ---------- Metadata ----------
const META = { tracks: TRACKS.map((t) => ({ ...t })), cups: CUPS, cupsFr: CUPS_FR, countries: COUNTRIES, regions: REGIONS, legal: LEGAL,
  games: GAMES, game: CURRENT.id,
  parts: Object.fromEntries(Object.entries(PARTS.PARTS).map(([k, list]) => [k, list.map(({ id, name, nameFr }) => ({ id, name, nameFr }))])) };
// Track images (public/img/tracks): scanned at start and every 2 minutes, so new images appear without a restart
const scanTrackImages = () => {
  const n = trackImages.scan(META.tracks);
  if (n !== LEGAL.trackImages) console.log(`[tracks] ${n}/${META.tracks.length} track image(s) found in public/img/tracks`);
  LEGAL.trackImages = n;
  // Combo part icons (public/img/parts)
  const parts = Object.values(META.parts).reduce((sum, list) => sum + trackImages.scan(list, trackImages.PARTS_DIR, '/img/parts'), 0);
  if (parts !== LEGAL.partImages) console.log(`[parts] ${parts} combo part image(s) found in public/img/parts`);
  LEGAL.partImages = parts;
};
scanTrackImages();
setInterval(scanTrackImages, 2 * 60 * 1000).unref();

// pages: the page renderer, ready once init() is done (server.js waits for it before loading the routes)
const site = {
  META,
  LEGAL,
  pages: null,
  async init() {
    const pages = await createPages(META);
    site.pages = pages;
    require('../discord/embeds').setPageImageResolver((p) => { const i = p.indexOf('?'); return i < 0 ? pages.ogUrl(p) : pages.ogUrl(p.slice(0, i), p.slice(i)); });
  },
};

module.exports = site;
