// Every server and browser file must at least parse: the browser code (public/js) has no build step to catch typos
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? files(p) : (p.endsWith('.js') ? [p] : []);
});

for (const dir of ['src', 'public/js', 'scripts']) {
  test(`${dir}: every .js file parses`, () => {
    const bad = files(path.join(ROOT, dir)).map((f) => [f, spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' })])
      .filter(([, r]) => r.status !== 0).map(([f, r]) => `${path.relative(ROOT, f)}\n${r.stderr}`);
    assert.deepEqual(bad, []);
  });
}
