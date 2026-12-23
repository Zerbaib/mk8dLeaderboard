// Preview images of the pages (/og/...) and share images of the times (/share/...)
const express = require('express');
const store = require('../db');
const shareImage = require('../images/share');
const { METAS, pages } = require('../views/site');

const router = express.Router();

// ---------- Search engines ----------
// Preview images of the pages for social networks (see src/images/og.js)
router.get(/^\/og\/(.+)\.png$/, async (req, res) => {
  const fallback = () => res.redirect(302, '/og-image.png');
  try {
    const q = new URLSearchParams(req.query); q.delete('v');
    const png = await pages.ogImage(`/${req.params[0]}`, q.toString() ? `?${q}` : '');
    if (!png) return fallback();
    res.set('Cache-Control', 'public, max-age=86400').type('png').send(png);
  } catch (e) {
    console.error('[og] Preview image failed:', e.message);
    fallback();
  }
});
// Share image of an approved time (Share button): /share/123.png?format=post|story&lang=en|fr[&download=1]
router.get(/^\/share\/(\d+)\.png$/, async (req, res) => {
  if (!shareImage.enabled) return res.status(404).end();
  const format = req.query.format === 'story' ? 'story' : 'post';
  const lang = req.query.lang === 'fr' ? 'fr' : 'en';
  try {
    const png = await shareImage.image(Number(req.params[0]), METAS, format, lang);
    if (!png) return res.status(404).end();
    if (req.query.download) res.attachment(`mk8dxtimes-${req.params[0]}-${format}.png`);
    res.set('Cache-Control', 'public, max-age=600').type('png').send(png);
  } catch (e) {
    console.error('[share] Image failed:', e.message);
    res.status(500).end();
  }
});
// What the share window needs to know about a time
router.get('/api/share/:id', (req, res) => {
  const s = store.shareInfo(Number(req.params.id));
  if (!s) return res.status(404).json({ error: 'Time not found.' });
  res.json({ id: s.id, name: s.name, country: s.country, track_id: s.track_id, cc: s.cc, time: store.formatTime(s.time_ms),
    rank: s.rank, total: s.total, tied: s.tied, gap: s.time_ms - s.wr_ms, image: shareImage.enabled });
});

module.exports = router;
