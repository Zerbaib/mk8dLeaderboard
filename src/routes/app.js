// The site as an app on the home screen: manifests, service worker and the page shown without a connection
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const paths = require('../config/paths');
const theme = require('../config/theme');
const { OPEN_GAMES, gamePath } = require('../game/games');

const router = express.Router();
const COLORS = theme.PALETTES.default; // not the seasonal ones: phones keep them for a long time

// ---------- Manifests ----------
// One per game and language, linked by their pages: the app opens on the game and in the language it was installed from.
// Its scope is the whole site, so the game switch and the language switch stay in the app.
// The id is what phones recognise the app by: never change it.
for (const lang of ['en', 'fr']) {
  for (const g of OPEN_GAMES) {
    const home = `${lang === 'fr' ? '/fr' : ''}${gamePath(g.id)}`;
    const manifest = JSON.stringify({
      id: home || '/',
      name: `${g.brand} Times`,
      short_name: `${g.brand} Times`,
      description: lang === 'fr' ? `Classement contre-la-montre de ${g.name}` : `${g.name} time trial leaderboard`,
      lang,
      start_url: home || '/',
      scope: '/',
      display: 'standalone',
      background_color: COLORS.bg,
      theme_color: COLORS.bg,
      icons: [
        { src: '/img/icons/app-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/img/icons/app-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/img/icons/app-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    });
    router.get(`${home}/manifest.webmanifest`, (req, res) => {
      res.set('Cache-Control', 'no-cache').type('application/manifest+json').send(manifest);
    });
  }
}

// ---------- Page shown without a connection ----------
const TEXTS = {
  en: { title: 'No connection', message: 'The leaderboard could not be loaded. Check your internet connection and try again.', retry: 'Try again' },
  fr: { title: 'Pas de connexion', message: 'Le classement n’a pas pu être chargé. Vérifie ta connexion internet et réessaie.', retry: 'Réessayer' },
};
const TEMPLATE = fs.readFileSync(path.join(paths.VIEWS, 'offline.html'), 'utf8');
const offline = (lang) => TEMPLATE.replace(/{{([\w-]+)}}/g, (m, k) => ({ lang, ...COLORS, ...TEXTS[lang] })[k]);
const OFFLINE = { '/offline': offline('en'), '/fr/offline': offline('fr') };
for (const [url, html] of Object.entries(OFFLINE)) {
  router.get(url, (req, res) => res.set({ 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' }).type('html').send(html));
}

// ---------- Service worker ----------
// The version changes with the offline pages, so the browsers save the new ones
const VERSION = crypto.createHash('sha1').update(Object.values(OFFLINE).join('')).digest('hex').slice(0, 10);
const WORKER = fs.readFileSync(path.join(paths.VIEWS, 'sw.js'), 'utf8').replace('{{version}}', VERSION);
router.get('/sw.js', (req, res) => res.set('Cache-Control', 'no-cache').type('text/javascript').send(WORKER));

module.exports = router;
