// Games offered by the game switch of the header (window: public/js/app/games.js), in the order shown.
//   short        text of the header button
//   tag          text of the tile in the window
//   url          address of that game's leaderboard; null = not open yet (shown as "Coming soon", not clickable)
//   brand        first word of the logo in the header ("MK8" + "Times")
//   site         name of the site in the page titles (null = SITE_NAME of .env)
//   trackPrefix  start of the track ids of the game in the database: the same track in two games has two ids, so its
//                times are never mixed (the addresses use the id without the prefix: /mk8/track/water-park/150cc)
//   dlc          name of the paid tracks (dlcPill: short name, next to their cups)
// A game with an url is open: its tracks are in tracks.js, its combo parts in parts.js.
const GAMES = [
  { id: 'mkworld', name: 'Mario Kart World', short: 'MKWorld', tag: 'World', url: null },
  { id: 'mk8dx', name: 'Mario Kart 8 Deluxe', short: 'MK8DX', tag: '8DX', url: '/', brand: 'MK8DX', site: null, trackPrefix: '',
    dlc: 'Booster Course Pass', dlcFr: 'Pass circuits additionnels', dlcPill: 'Booster Pass' },
  { id: 'mk8', name: 'Mario Kart 8', short: 'MK8', tag: '8', url: '/mk8', brand: 'MK8', site: 'MK8 Times', trackPrefix: 'mk8-',
    dlc: 'DLC Pass', dlcFr: 'DLC Pass', dlcPill: 'DLC Pass' },
  { id: 'mk7', name: 'Mario Kart 7', short: 'MK7', tag: '7', url: null },
  { id: 'mkds', name: 'Mario Kart DS', short: 'MKDS', tag: 'DS', url: null },
  { id: 'mkwii', name: 'Mario Kart Wii', short: 'MKWii', tag: 'Wii', url: null },
];
const OPEN_GAMES = GAMES.filter((g) => g.url);
const GAME_BY_ID = Object.fromEntries(OPEN_GAMES.map((g) => [g.id, g]));
// The game at the root of the site, used wherever no game is given
const DEFAULT_GAME = 'mk8dx';
// Start of the addresses of a game: '' or '/mk8'
const gamePath = (id) => (GAME_BY_ID[id]?.url || '/').replace(/\/$/, '');

module.exports = { GAMES, OPEN_GAMES, GAME_BY_ID, DEFAULT_GAME, gamePath };
