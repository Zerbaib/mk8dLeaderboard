const test = require('node:test');
const assert = require('node:assert/strict');
const { parseTime, formatTime, parseLap, parseSplits, readSplits } = require('../src/db/time');

test('parseTime reads m:ss.mmm and accepts , or : before the milliseconds', () => {
  assert.equal(parseTime('1:23.456'), 83456);
  assert.equal(parseTime(' 1:23,456 '), 83456);
  assert.equal(parseTime('1:23:456'), 83456);
  assert.equal(parseTime('12:00.001'), 720001);
});

test('parseTime refuses badly formed or empty times', () => {
  for (const bad of ['', null, undefined, '1:60.000', '1:2.345', '1:23.45', '123:00.000', 'abc', '0:00.000']) {
    assert.equal(parseTime(bad), null, String(bad));
  }
});

test('formatTime pads seconds and milliseconds and round-trips with parseTime', () => {
  assert.equal(formatTime(83456), '1:23.456');
  assert.equal(formatTime(60005), '1:00.005');
  for (const t of ['0:35.123', '1:59.999', '2:05.010']) assert.equal(formatTime(parseTime(t)), t);
});

test('parseLap accepts a lap with or without minutes', () => {
  assert.equal(parseLap('35.123'), 35123);
  assert.equal(parseLap('5.123'), 5123);
  assert.equal(parseLap('35,123'), 35123);
  assert.equal(parseLap('0:35.123'), 35123);
  assert.equal(parseLap('nope'), null);
});

test('parseSplits: none given is fine', () => {
  assert.deepEqual(parseSplits(['', '', ''], 3, 100000), { splits: null });
});

test('parseSplits: laps adding up to the time (1 ms rounding per lap allowed)', () => {
  assert.deepEqual(parseSplits(['33.333', '33.333', '33.333'], 3, 99999), { splits: [33333, 33333, 33333] });
  assert.deepEqual(parseSplits(['33.333', '33.333', '33.333'], 3, 100001), { splits: [33333, 33333, 33333] });
  assert.ok(parseSplits(['33.333', '33.333', '33.333'], 3, 100003).error);
});

test('parseSplits: all laps or none, and each lap in range', () => {
  assert.match(parseSplits(['33.333', '', '33.333'], 3, 99999).error, /3 lap times/);
  assert.match(parseSplits(['4.999', '47.500', '47.500'], 3, 99999).error, /Invalid lap/);
  // Baby Park: 7 laps
  const seven = Array(7).fill('10.000');
  assert.deepEqual(parseSplits(seven, 7, 70000), { splits: Array(7).fill(10000) });
});

test('readSplits reads stored JSON and ignores anything else', () => {
  assert.deepEqual(readSplits('[1,2,3]'), [1, 2, 3]);
  assert.equal(readSplits('[]'), null);
  assert.equal(readSplits(null), null);
  assert.equal(readSplits('{bad'), null);
  assert.equal(readSplits('{"a":1}'), null);
});
