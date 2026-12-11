// Site colours, read from the theme blocks of public/style.css (the single place to change them).
// Used where CSS can't reach: preview/share images, the mobile browser colour, and the seasonal theme.
//
// Seasonal themes: a block `:root[data-theme="<name>"] { ... }` in style.css overrides the default colours,
// and the server puts data-theme="<name>" on the pages while the season lasts (see SEASONS).
// THEME=<name> in .env forces a theme (THEME=default: never a seasonal one).
const fs = require('fs');
const path = require('path');
const paths = require('./paths');

const FALLBACK = { bg: '#06181d', text: '#eefbfa', muted: '#8db3b7', red: '#e5352b', yellow: '#ffc928', 'glow-1': '#e5352b', 'glow-2': '#ffc928' };

// Server local time. Ends at 4:00, the time of the nightly update (cron), so the theme changes with it.
const SEASONS = [
  { name: 'christmas', from: { month: 12, day: 1 }, until: { month: 12, day: 26, hour: 4 } },
];

const vars = (block) => {
  const out = {};
  for (const [, name, value] of block.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) out[name] = value;
  return out;
};

const PALETTES = { default: { ...FALLBACK } };
try {
  const css = fs.readFileSync(path.join(paths.PUBLIC, 'style.css'), 'utf8');
  const root = css.match(/:root\s*{([\s\S]*?)}/);
  Object.assign(PALETTES.default, vars(root ? root[1] : ''));
  for (const [, name, block] of css.matchAll(/:root\[data-theme="([\w-]+)"\]\s*{([\s\S]*?)}/g)) {
    PALETTES[name] = { ...PALETTES.default, ...vars(block) };
  }
} catch (e) { /* keep the fallback */ }

function inSeason(s, now) {
  const at = (d) => new Date(now.getFullYear(), d.month - 1, d.day, d.hour || 0);
  return now >= at(s.from) && now < at(s.until);
}

// Name of the theme in use right now ('default' when no season)
function name(now = new Date()) {
  const forced = (process.env.THEME || '').trim().toLowerCase();
  if (forced) return PALETTES[forced] ? forced : 'default';
  const s = SEASONS.find((x) => PALETTES[x.name] && inSeason(x, now));
  return s ? s.name : 'default';
}

// Colours of the theme in use (plain #hex values by variable name, without the --)
const colors = (now) => PALETTES[name(now)];

module.exports = { name, colors, SEASONS, PALETTES };
