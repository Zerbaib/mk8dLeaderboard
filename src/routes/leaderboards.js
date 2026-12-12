// Leaderboards, players, records and stats (JSON)
const express = require('express');
const store = require('../db');
const { META } = require('../views/site');
const { TRACK_BY_ID } = require('../game/tracks');
const { REGION_BY_ID } = require('../game/countries');
const { ccOf, clean } = require('./helpers');

const router = express.Router();

router.get('/api/meta', (req, res) => res.json(META));

// ---------- Leaderboards ----------
const filt = (q) => ({
  country: clean(q.country, 2).toUpperCase() || undefined,
  region: REGION_BY_ID[clean(q.region, 30)] ? clean(q.region, 30) : undefined,
});

router.get('/api/leaderboard/track/:trackId', (req, res) => {
  if (!TRACK_BY_ID[req.params.trackId]) return res.status(404).json({ error: 'Unknown track' });
  res.json(store.trackLeaderboard({ trackId: req.params.trackId, cc: ccOf(req.query.cc), ...filt(req.query) }));
});

router.get('/api/leaderboard/players', (req, res) => {
  res.json(store.playerRanking({ cc: ccOf(req.query.cc), ...filt(req.query) }));
});

router.get('/api/leaderboard/countries', (req, res) => {
  res.json(store.countryRanking({ cc: ccOf(req.query.cc) }));
});

router.get('/api/leaderboard/regions', (req, res) => {
  res.json(store.regionRanking({ cc: ccOf(req.query.cc) }));
});

router.get('/api/players/search', (req, res) => {
  res.json(store.searchPlayers(clean(req.query.q, 32)));
});

// Details of an approved time (time window: embedded proof, lap splits)
router.get('/api/time/:id', (req, res) => {
  const t = store.timeInfo(Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'Time not found.' });
  res.json(t);
});

router.get('/api/players/:id', (req, res) => {
  const profile = store.playerProfile(Number(req.params.id));
  if (!profile) return res.status(404).json({ error: 'Player not found' });
  res.json(profile);
});

router.get('/api/records', (req, res) => res.json(store.worldRecords({ cc: ccOf(req.query.cc) })));
router.get('/api/stats', (req, res) => res.json(store.stats()));
router.get('/api/recent', (req, res) => res.json(store.recentRecords(12)));

module.exports = router;
