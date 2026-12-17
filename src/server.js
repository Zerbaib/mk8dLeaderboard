require('dotenv').config({ quiet: true });
require('./ops/errorLog').install(); // errors and warnings kept for the admin page
// Starts the site: routes (src/routes), Discord bot (src/discord), background jobs
const fs = require('fs');
const express = require('express');
const compression = require('compression');
const paths = require('./config/paths');
const { PORT } = require('./config/env');
const discord = require('./discord');
const webhook = require('./integrations/webhook');
const auth = require('./routes/auth');

fs.mkdirSync(paths.UPLOADS, { recursive: true });

const app = express();
app.set('trust proxy', true);
// gzip of every text answer (HTML, JSON, SVG flags, CSS, JS, 404 pages); images and backups are left as they are
app.use(compression({ threshold: 1024 }));
app.use(express.json());
auth.mount(app); // login with Discord, /api/me and /api/account/*
app.use(require('./routes/static')); // public/, uploads, flags, fonts (+ www. redirect)

// The page renderer (an ES module shared with the browser) is loaded first: the other routes use it
require('./views/site').init().then(() => {
  app.use(require('./routes/leaderboards')); // /api/meta, leaderboards, players, records, stats
  app.use(require('./routes/images')); // /og/*.png and /share/*.png
  app.use(require('./routes/events')); // /api/events/:id
  app.use(require('./routes/private')); // private leaderboards
  app.use(require('./routes/submit')); // /api/submissions
  app.use(require('./routes/analytics')); // /api/a: visitor statistics (no cookie)
  app.use(require('./routes/admin')); // /api/admin/* (admins only): times, players, bot, moderation, server
  app.use(require('./routes/pages')); // HTML pages, robots.txt, sitemap.xml (last: it answers every other GET)

  // Background jobs
  require('./ops/purge').start(); // rejected / never verified submissions
  setInterval(() => { try { require('./modules/analytics').purge(); } catch { /* next time */ } }, 24 * 3600000).unref(); // visitor statistics: 13 months
  require('./modules/mkc').start(); // MKCentral badges: profiles of the players linked to Discord, refreshed every 7 days
  require('./ops/storage').startChecks(); // empties the WAL file every hour, warns when the disk is almost full

  app.listen(PORT, () => {
    console.log(`🏁 MK8DX Leaderboard running on http://localhost:${PORT}`);
    console.log(`[webhook] Record announcements: ${webhook.isEnabled() ? 'enabled' : 'disabled (DISCORD_RECORDS_WEBHOOK_URL not set)'}`);
    console.log(`[social] Automatic posts: ${require('./integrations/social').status()}`);
    discord.start().catch((e) => console.error('[discord] Could not connect:', e.message));
  });
}).catch((e) => {
  console.error('[pages] Could not load the page renderer:', e);
  process.exit(1);
});
