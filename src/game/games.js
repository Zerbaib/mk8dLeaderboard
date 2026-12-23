// Games offered by the game switch of the header (window: public/js/app/games.js), in the order shown.
//   short  text of the header button
//   tag    text of the tile in the window
//   url    address of that game's leaderboard; null = not open yet (shown as "Coming soon", not clickable)
// CURRENT is the game this site is about.
const GAMES = [
  { id: 'mk8dx', name: 'Mario Kart 8 Deluxe', short: 'MK8DX', tag: '8DX', url: '/' },
  { id: 'mkworld', name: 'Mario Kart World', short: 'MKWorld', tag: 'World', url: null },
];
const CURRENT = GAMES.find((g) => g.id === 'mk8dx');

module.exports = { GAMES, CURRENT };
