// Games offered by the game switch of the header (window: public/js/app/games.js), in the order shown.
//   short        text of the header button
//   tag          text of the tile in the window
//   url          address of that game's leaderboard; null = not open yet (shown as "Coming soon", not clickable)
//   brand        first word of the logo in the header ("MK8" + "Times")
//   site         name of the site in the page titles (null = SITE_NAME of .env)
//   trackPrefix  start of the track ids of the game in the database: the same track in two games has two ids, so its
//                times are never mixed (the addresses use the id without the prefix: /mk8/track/water-park/150cc)
//   dlc          name of the paid tracks (dlcPill: short name, next to their cups); missing = the game has none, then
//                range / rangeFr say where its tracks start and end in the texts
//   ccs          engine classes of its time trials (Mario Kart World, 7, DS and Wii have 150cc only: no class switch on their pages)
//   bikes        true = its vehicles in one piece are karts and bikes (and more in World): the texts say "vehicle" instead of "kart"
// A game with an url is open: its tracks are in tracks.js, its combo parts in parts.js.
const GAMES = [
  { id: 'mkworld', name: 'Mario Kart World', short: 'MKWorld', tag: 'World', url: '/mkworld', brand: 'MKWorld', site: 'MKWorld Times', trackPrefix: 'mkworld-', ccs: [150], bikes: true,
    range: 'from Mario Bros. Circuit to Rainbow Road, with the 18 tracks added by the free updates', rangeFr: 'du Circuit Mario Bros. à la Route Arc-en-ciel, avec les 18 circuits ajoutés par les mises à jour gratuites' },
  { id: 'mk8dx', name: 'Mario Kart 8 Deluxe', short: 'MK8DX', tag: '8DX', url: '/', brand: 'MK8DX', site: null, trackPrefix: '', ccs: [150, 200],
    dlc: 'Booster Course Pass', dlcFr: 'Pass circuits additionnels', dlcPill: 'Booster Pass' },
  { id: 'mk8', name: 'Mario Kart 8', short: 'MK8', tag: '8', url: '/mk8', brand: 'MK8', site: 'MK8 Times', trackPrefix: 'mk8-', ccs: [150, 200],
    dlc: 'DLC Pass', dlcFr: 'DLC Pass', dlcPill: 'DLC Pass' },
  { id: 'mk7', name: 'Mario Kart 7', short: 'MK7', tag: '7', url: '/mk7', brand: 'MK7', site: 'MK7 Times', trackPrefix: 'mk7-', ccs: [150],
    range: 'from Toad Circuit to SNES Rainbow Road', rangeFr: 'du Circuit Toad à la Route Arc-en-ciel (SNES)' },
  { id: 'mkds', name: 'Mario Kart DS', short: 'MKDS', tag: 'DS', url: '/mkds', brand: 'MKDS', site: 'MKDS Times', trackPrefix: 'mkds-', ccs: [150],
    range: 'from Figure-8 Circuit to GCN Yoshi Circuit', rangeFr: 'du Circuit en 8 au Circuit Yoshi (GCN)' },
  { id: 'mkwii', name: 'Mario Kart Wii', short: 'MKWii', tag: 'Wii', url: '/mkwii', brand: 'MKWii', site: 'MKWii Times', trackPrefix: 'mkwii-', ccs: [150], bikes: true,
    range: "from Luigi Circuit to N64 Bowser's Castle", rangeFr: 'du Circuit Luigi au Château de Bowser (N64)' },
];
const OPEN_GAMES = GAMES.filter((g) => g.url);
const GAME_BY_ID = Object.fromEntries(OPEN_GAMES.map((g) => [g.id, g]));
// The game at the root of the site, used wherever no game is given
const DEFAULT_GAME = 'mk8dx';
// Engine classes of a game: [150, 200], or [150]
const ccsOf = (id) => (GAME_BY_ID[id] || GAME_BY_ID[DEFAULT_GAME]).ccs;
// Start of the addresses of a game: '' or '/mk8'
const gamePath = (id) => (GAME_BY_ID[id]?.url || '/').replace(/\/$/, '');

module.exports = { GAMES, OPEN_GAMES, GAME_BY_ID, DEFAULT_GAME, ccsOf, gamePath };
