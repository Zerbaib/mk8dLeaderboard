// Builds the Express app (middlewares and routes) without starting it: used by src/server.js and the tests
const fs = require('fs');
const express = require('express');
const compression = require('compression');
const paths = require('./config/paths');
const auth = require('./routes/auth');

async function createApp() {
  fs.mkdirSync(paths.UPLOADS, { recursive: true });

  const app = express();
  app.set('trust proxy', true);
  // gzip of every text answer (HTML, JSON, SVG flags, CSS, JS, 404 pages); images and backups are left as they are
  app.use(compression({ threshold: 1024 }));
  app.use(express.json());
  auth.mount(app); // login with Discord, /api/me and /api/account/*
  app.use(require('./routes/static')); // public/, uploads, flags, fonts (+ www. redirect)

  // The page renderer (an ES module shared with the browser) is loaded first: the other routes use it
  await require('./views/site').init();
  app.use(require('./routes/leaderboards')); // /api/meta, leaderboards, players, records, stats
  app.use(require('./routes/images')); // /og/*.png and /share/*.png
  app.use(require('./routes/events')); // /api/events/:id
  app.use(require('./routes/private')); // private leaderboards
  app.use(require('./routes/submit')); // /api/submissions
  app.use(require('./routes/analytics')); // /api/a: visitor statistics (no cookie)
  app.use(require('./routes/admin')); // /api/admin/* (admins only): times, players, bot, moderation, server
  app.use(require('./routes/app')); // app on the home screen: manifests, /sw.js, /offline
  app.use(require('./routes/pages')); // HTML pages, robots.txt, sitemap.xml (last: it answers every other GET)
  return app;
}

module.exports = { createApp };
