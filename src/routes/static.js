// Static files (public/, uploads, flags, fonts), their cache, and the www. redirect
const path = require('path');
const express = require('express');
const paths = require('../config/paths');
const LEGAL = require('../config/legal');

const router = express.Router();

// One address only for search engines: www.<domain> is redirected to <domain> (or the other way round, per LEGAL_SITE_URL)
const CANONICAL_HOST = (() => { try { return new URL(LEGAL.siteUrl).host; } catch { return ''; } })();
router.use((req, res, next) => {
  const host = String(req.headers.host || '').toLowerCase();
  const twin = CANONICAL_HOST.startsWith('www.') ? CANONICAL_HOST.slice(4) : `www.${CANONICAL_HOST}`;
  if (CANONICAL_HOST && host === twin && (req.method === 'GET' || req.method === 'HEAD')) {
    return res.redirect(301, `${LEGAL.siteUrl}${req.originalUrl}`);
  }
  next();
});
// Cache: versioned files (?v=...) for a year, the other static files for a day
router.use((req, res, next) => {
  if (req.method === 'GET' && !/^\/(fonts|flags|uploads)\//.test(req.path) && /\.(js|css|webp|png|jpe?g|avif|svg|ico|woff2)$/.test(req.path)) {
    // Browser code asked for without a version (old browser without import maps): always checked, never out of date
    const plain = req.path.startsWith('/js/') ? 'no-cache' : 'public, max-age=86400';
    res.set('Cache-Control', req.query.v ? 'public, max-age=31536000, immutable' : plain);
  }
  next();
});
// Images moved to /img/ (links already posted on Discord, pages kept in a cache): sent to their new address
router.get(/^\/(badges|tracks|parts)\/([\w.-]+\.(?:png|webp|jpe?g|avif))$/, (req, res) => res.redirect(301, `/img/${req.params[0]}/${req.params[1]}`));
router.get(/^\/(logo-\d+\.webp)$/, (req, res) => res.redirect(301, `/img/logos/${req.params[0]}`));
router.use(express.static(paths.PUBLIC, { index: false, redirect: false, cacheControl: false }));
router.use('/uploads', express.static(paths.UPLOADS, { maxAge: '7d' }));
// Self-hosted flags and fonts: no request is made to third-party servers
router.use('/flags', express.static(path.join(paths.NODE_MODULES, 'flag-icons', 'flags', '4x3'), { maxAge: '30d' }));
router.use('/fonts/inter', express.static(path.join(paths.NODE_MODULES, '@fontsource', 'inter', 'files'), { maxAge: '30d' }));
router.use('/fonts/russo-one', express.static(path.join(paths.NODE_MODULES, '@fontsource', 'russo-one', 'files'), { maxAge: '30d' }));

module.exports = router;
