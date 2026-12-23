// Games offered by the game switch of the header (window: public/js/app/games.js), in the order shown.
//   short  text of the header button
//   tag    text of the tile in the window
//   url    address of that game's leaderboard; null = not open yet (shown as "Coming soon", not clickable)
// CURRENT is the game this site is about.
const GAMES = [
  { id: 'mkworld', name: 'Mario Kart World', short: 'MKWorld', tag: 'World', url: null },
  { id: 'mk8dx', name: 'Mario Kart 8 Deluxe', short: 'MK8DX', tag: '8DX', url: '/' },
  { id: 'mk8', name: 'Mario Kart 8', short: 'MK8', tag: '8', url: null },
  { id: 'mk7', name: 'Mario Kart 7', short: 'MK7', tag: '7', url: null },
  { id: 'mkds', name: 'Mario Kart DS', short: 'MKDS', tag: 'DS', url: null },
  { id: 'mkwii', name: 'Mario Kart Wii', short: 'MKWii', tag: 'Wii', url: null },
];
const CURRENT = GAMES.find((g) => g.id === 'mk8dx');

module.exports = { GAMES, CURRENT };
