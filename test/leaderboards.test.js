require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');

const TRACK = 'mario-kart-stadium';
const OTHER = 'water-park';
let n = 0;
function approved(name, country, track, cc, time) {
  const sub = store.createSubmission({ player_name: name, country, track_id: track, cc, time_ms: time,
    proof_url: `https://example.com/${++n}`, proof_file: null, comment: null });
  store.approveSubmission(sub.id, 'test');
  return store.getSubmission(sub.id);
}

test('only the best approved time per player counts on a track leaderboard', () => {
  approved('Alice', 'FR', TRACK, 150, 100000);
  approved('Alice', 'FR', TRACK, 150, 98000); // better
  approved('Alice', 'FR', TRACK, 150, 99000); // worse than her best
  approved('Bob', 'JP', TRACK, 150, 99000);
  const pending = store.createSubmission({ player_name: 'Carl', country: 'US', track_id: TRACK, cc: 150, time_ms: 90000,
    proof_url: 'https://example.com/p', proof_file: null, comment: null });

  const board = store.trackLeaderboard({ trackId: TRACK, cc: 150 });
  assert.deepEqual(board.map((r) => [r.name, r.time_ms]), [['Alice', 98000], ['Bob', 99000]]);
  assert.ok(!board.some((r) => r.name === 'Carl'), 'pending times are not shown');
  assert.equal(store.getSubmission(pending.id).status, 'pending');
});

test('points: 1000 for the record, record time / player time otherwise', () => {
  const board = store.trackLeaderboard({ trackId: TRACK, cc: 150 });
  assert.equal(board[0].points, 1000);
  assert.equal(board[1].points, Math.round(1000 * 98000 / 99000));
});

test('engine classes are kept apart', () => {
  approved('Bob', 'JP', TRACK, 200, 85000);
  assert.deepEqual(store.trackLeaderboard({ trackId: TRACK, cc: 200 }).map((r) => r.name), ['Bob']);
  assert.equal(store.trackLeaderboard({ trackId: TRACK, cc: 150 }).length, 2);
});

test('player ranking sums points over tracks', () => {
  approved('Bob', 'JP', OTHER, 150, 110000);
  approved('Alice', 'FR', OTHER, 150, 121000);
  const ranking = store.playerRanking({ cc: 150 });
  const pts = Object.fromEntries(ranking.map((r) => [r.name, r.points]));
  assert.equal(pts.Alice, 1000 + Math.round(1000 * 110000 / 121000));
  assert.equal(pts.Bob, Math.round(1000 * 98000 / 99000) + 1000);
  assert.equal(ranking[0].name, pts.Alice > pts.Bob ? 'Alice' : 'Bob');
});

test('country filter and country ranking', () => {
  assert.deepEqual(store.trackLeaderboard({ trackId: TRACK, cc: 150, country: 'JP' }).map((r) => r.name), ['Bob']);
  const countries = store.countryRanking({ cc: 150 });
  assert.deepEqual(countries.map((c) => c.country).sort(), ['FR', 'JP']);
  assert.ok(countries.every((c) => c.players === 1));
});

test('a rejected time never shows', () => {
  const sub = store.createSubmission({ player_name: 'Dan', country: 'DE', track_id: TRACK, cc: 150, time_ms: 80000,
    proof_url: 'https://example.com/r', proof_file: null, comment: null });
  store.rejectSubmission(sub.id, 'test', 'no proof');
  assert.equal(store.getSubmission(sub.id).status, 'rejected');
  assert.ok(!store.trackLeaderboard({ trackId: TRACK, cc: 150 }).some((r) => r.name === 'Dan'));
});

test('player search finds players by part of their name', () => {
  const found = store.searchPlayers('ali');
  assert.ok(found.some((p) => p.name === 'Alice'));
});
