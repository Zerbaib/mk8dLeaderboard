// MK8DX Times — page rendering shared by the server (HTML for search engines) and the browser.
// Every function is pure: data in, HTML string out. Plain ES modules, no build step:
// the browser imports them directly, the server with import().
import { esc, fmt, DISCORD_ICON } from './core.js';
import { createContext } from './context.js';
import timePages from './pages/time.js';
import activityPages from './pages/activity.js';
import comboPages from './pages/combos.js';
import homePages from './pages/home.js';
import leaderboardPages from './pages/leaderboards.js';
import playerPages from './pages/player.js';
import legalPages from './pages/legal.js';
import accountPages from './pages/account.js';
import eventPages from './pages/events.js';
import submitPages from './pages/submit.js';
import privatePages from './pages/private.js';

// The order matters: a page file can use what the files before it give (e.g. contests use the legal helpers)
const PAGE_FILES = [timePages, activityPages, comboPages, homePages, leaderboardPages, playerPages, legalPages, accountPages, eventPages, submitPages, privatePages];

export function createRenderer(meta, lang = 'en') {
  const ctx = createContext(meta, lang);
  for (const pages of PAGE_FILES) Object.assign(ctx, pages(ctx));
  const {
    tr, h, L, crumb, trackById, trackName, parseRoute, canonicalPath, fromLegacyHash, url, regionName, countryName, countryOptions,
    flag, comboCell, partPicker, trackPicker, PART_KINDS, comboText, shareBtn, SHARE_ICON, agoText,
    home, tracks, track, players, player, countries, regions, submit, terms, privacy, legal, points, account, admin, events, event,
    eventRules, notfound, privateBoard, privateHome, activity, combos,
  } = ctx;

  const VIEWS = { home, tracks, track, players, player, countries, regions, submit, terms, privacy, legal, points, account, admin, events, event, eventRules, notfound, private: privateBoard, privateHome, activity, combos };

  // Renders a route with its data
  function page(route, data, extra) {
    const p = VIEWS[route.view](route, data || {}, extra);
    const crumbs = p.crumbs || [];
    const jsonLd = [...(p.jsonLd || [])];
    if (crumbs.length) {
      jsonLd.push({
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: [crumb(tr('Home', 'Accueil'), h('/')), ...crumbs].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${L.siteUrl}${c.path}` })),
      });
    }
    return { ...p, jsonLd, canonical: `${L.siteUrl}${canonicalPath(route)}` };
  }

  // Everything the pages share (ctx) is also used by the browser code (R.xxx)
  return { ...ctx, page, esc, fmt, DISCORD_ICON };
}

export default createRenderer;
