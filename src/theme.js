// Site colours, read from the theme block of public/style.css (the single place to change them).
// Used where CSS can't reach: preview/share images and the mobile browser colour.
const fs = require('fs');
const path = require('path');

const FALLBACK = { bg: '#06181d', text: '#eefbfa', muted: '#8db3b7', red: '#e5352b', yellow: '#ffc928', 'glow-1': '#e5352b', 'glow-2': '#ffc928' };

function read() {
  const theme = { ...FALLBACK };
  try {
    const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'style.css'), 'utf8');
    const root = css.match(/:root\s*{([\s\S]*?)}/);
    for (const [, name, value] of (root ? root[1] : '').matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) theme[name] = value;
  } catch (e) { /* keep the fallback */ }
  return theme;
}

module.exports = read();
