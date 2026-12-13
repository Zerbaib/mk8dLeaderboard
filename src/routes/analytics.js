// Visitor statistics: the pages send what is viewed and done (src/modules/analytics.js, public/js/app/analytics.js)
const express = require('express');
const analytics = require('../modules/analytics');
const { isAdmin } = require('./auth');

const router = express.Router();
router.post('/api/a', (req, res) => {
  try {
    analytics.record(req.body, {
      ip: req.ip, ua: String(req.headers['user-agent'] || ''), host: String(req.headers.host || ''),
      country: /^[A-Z]{2}$/.test(req.headers['cf-ipcountry'] || '') ? req.headers['cf-ipcountry'] : null, // behind Cloudflare
      skip: isAdmin(req.user), // the admins are not counted
    });
  } catch (e) { console.warn('[analytics]', e.message); }
  res.status(204).end();
});

module.exports = router;
