// HTML pages rendered on the server, and the page data used when navigating without reloading
const express = require('express');
const auth = require('./auth');
const { pages } = require('../views/site');

const router = express.Router();

router.get('/robots.txt', (req, res) => res.type('text/plain').send(pages.robots()));
router.get('/sitemap.xml', (req, res) => res.type('application/xml').send(pages.sitemap()));

// Data of a page, used by the browser when navigating without reloading
router.get('/api/page', (req, res) => {
  const target = new URL(String(req.query.path || '/'), 'http://x');
  let r = pages.resolve(target.pathname, target.search);
  if (r.route?.view === 'admin' && !auth.isAdmin(req.user)) r = pages.resolve('/404', '');
  if (r.redirect) return res.json({ redirect: r.redirect });
  res.status(r.status).json({ route: r.route, data: r.data });
});

// ---------- HTML pages (rendered on the server) ----------
router.get('/index.html', (req, res) => res.redirect(301, '/'));
// One address per page: /tracks/ -> /tracks (the query string is kept)
router.use((req, res, next) => {
  if ((req.method === 'GET' || req.method === 'HEAD') && req.path.length > 1 && req.path.endsWith('/')
    && !/^\/(api|uploads|flags|fonts)\//.test(req.path)) {
    const q = req.url.indexOf('?');
    return res.redirect(301, req.path.replace(/\/+$/, '') + (q >= 0 ? req.url.slice(q) : ''));
  }
  next();
});
router.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (/^\/(api|uploads|flags|fonts)\//.test(req.path)) return next();
  let r = pages.resolve(req.path, req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
  // The admin page does not exist for anyone but the admins
  if (r.route?.view === 'admin' && !auth.isAdmin(req.user)) r = pages.resolve('/404', '');
  if (r.redirect) return res.redirect(301, r.redirect);
  res.status(r.status).set('Cache-Control', 'no-cache').type('html').send(pages.html(r));
});

module.exports = router;
