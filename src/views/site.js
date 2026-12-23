// What every page needs: tracks, cups, countries, regions, combo parts, legal information,
// and the page renderer built on them
const trackImages = require('../images/trackImages');
const PARTS = require('../game/parts');
const LEGAL = require('../config/legal');
const createPages = require('./pages');
const { BY_GAME, ALL_TRACKS } = require('../game/tracks');
const { GAMES, OPEN_GAMES, DEFAULT_GAME } = require('../game/games');
const { COUNTRIES, REGIONS } = require('../game/countries');

// ---------- Metadata ----------
// One per open game: its tracks, cups and combo parts (META: Mario Kart 8 Deluxe, the game at the root of the site)
const metaOf = (game) => ({
  tracks: BY_GAME[game].tracks.map((t) => ({ ...t })), cups: BY_GAME[game].cups, cupsFr: BY_GAME[game].cupsFr,
  countries: COUNTRIES, regions: REGIONS, legal: LEGAL, games: GAMES, game,
  parts: Object.fromEntries(Object.entries(PARTS.partsOf(game)).map(([k, list]) => [k, list.map(({ id, name, nameFr, sharedImage, size }) => ({ id, name, nameFr, sharedImage, size }))])),
  // Names of the tracks of the other games (account and admin pages, which list the times of every game)
  otherTracks: ALL_TRACKS.filter((t) => t.game !== game).map(({ id, name, nameFr, laps, game: g }) => ({ id, name, nameFr, laps, game: g })),
  // Parts of the other games that have their own (admin page: { mk7: { character: [{ id, name }], ... } })
  otherParts: Object.fromEntries(Object.entries(PARTS.OWN_PARTS).filter(([g]) => g !== game)
    .map(([g, parts]) => [g, Object.fromEntries(Object.entries(parts).map(([k, list]) => [k, list.map(({ id, name }) => ({ id, name }))]))])),
});
const METAS = Object.fromEntries(OPEN_GAMES.map((g) => [g.id, metaOf(g.id)]));
const META = METAS[DEFAULT_GAME];
// Track images (public/img/tracks): scanned at start and every 2 minutes, so new images appear without a restart
const scanGame = (meta) => ({
  tracks: trackImages.scan(meta.tracks),
  parts: Object.values(meta.parts).reduce((sum, list) => sum + trackImages.scan(list, trackImages.PARTS_DIR, '/img/parts'), 0),
});
const scanTrackImages = () => {
  Object.values(METAS).filter((m) => m !== META).forEach(scanGame);
  const { tracks, parts } = scanGame(META);
  if (tracks !== LEGAL.trackImages) console.log(`[tracks] ${tracks}/${META.tracks.length} track image(s) found in public/img/tracks`);
  LEGAL.trackImages = tracks;
  // Combo part icons (public/img/parts)
  if (parts !== LEGAL.partImages) console.log(`[parts] ${parts} combo part image(s) found in public/img/parts`);
  LEGAL.partImages = parts;
};
scanTrackImages();
setInterval(scanTrackImages, 2 * 60 * 1000).unref();

// pages: the page renderer, ready once init() is done (server.js waits for it before loading the routes)
const site = {
  META,
  METAS,
  LEGAL,
  pages: null,
  async init() {
    const pages = await createPages(METAS);
    site.pages = pages;
    require('../discord/embeds').setPageImageResolver((p) => { const i = p.indexOf('?'); return i < 0 ? pages.ogUrl(p) : pages.ogUrl(p.slice(0, i), p.slice(i)); });
  },
};

module.exports = site;
