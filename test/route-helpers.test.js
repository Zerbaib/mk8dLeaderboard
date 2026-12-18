require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ccOf, clean, limiter } = require('../src/routes/helpers');

test('ccOf: 200 only when asked, 150 otherwise', () => {
  assert.equal(ccOf('200'), 200);
  assert.equal(ccOf(200), 200);
  assert.equal(ccOf('150'), 150);
  assert.equal(ccOf(undefined), 150);
  assert.equal(ccOf('999'), 150);
});

test('clean trims, squeezes spaces and cuts to the max length', () => {
  assert.equal(clean('  a   b \n c  '), 'a b c');
  assert.equal(clean(null), '');
  assert.equal(clean('abcdef', 3), 'abc');
});

test('limiter lets N requests through per IP, then blocks, and keeps IPs apart', () => {
  const limited = limiter(3);
  assert.deepEqual([1, 2, 3].map(() => limited('1.1.1.1')), [false, false, false]);
  assert.equal(limited('1.1.1.1'), true);
  assert.equal(limited('2.2.2.2'), false);
});

test('limiter forgets hits older than 10 minutes', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const limited = limiter(1);
  assert.equal(limited('ip'), false);
  assert.equal(limited('ip'), true);
  t.mock.timers.tick(10 * 60 * 1000 + 1);
  assert.equal(limited('ip'), false);
});
