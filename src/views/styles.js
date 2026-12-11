// The stylesheets of public/css, put together in their order: theme first (colours), then the seasonal themes,
// then the rest. Inlined in every page (src/views/pages.js) and read for the colours (src/config/theme.js).
const fs = require('fs');
const path = require('path');
const paths = require('../config/paths');

const DIR = path.join(paths.PUBLIC, 'css');

function files() {
  const themes = fs.readdirSync(path.join(DIR, 'themes')).filter((f) => f.endsWith('.css')).sort().map((f) => `themes/${f}`);
  return ['theme.css', ...themes, 'base.css', 'components.css', 'pages.css'];
}

const read = () => files().map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('');

module.exports = { read, files, DIR };
