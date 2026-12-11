// Contests: what the submit form needs (/submit?event=<id>)
const express = require('express');
const events = require('../modules/events');

const router = express.Router();

router.get('/api/events/:id', (req, res) => {
  const e = events.getEvent(Number(req.params.id));
  if (!e || e.status === 'cancelled') return res.status(404).json({ error: 'This contest does not exist.' });
  res.set('Cache-Control', 'no-store').json({ id: e.id, type: e.type, title: e.title, track_id: e.track_id, cc: e.cc, status: e.status, ends_at: e.ends_at,
    emoji: events.TYPES[e.type].emoji, label: events.TYPES[e.type].label });
});

module.exports = router;
