// Small helpers shared by the routes
const auth = require('./auth');
const { GAME_BY_ID, DEFAULT_GAME } = require('../game/games');

const ccOf = (v) => (Number(v) === 200 ? 200 : 150);
// ?game=mk8 (Mario Kart 8 Deluxe when it is missing or unknown)
const gameOf = (v) => (Object.hasOwn(GAME_BY_ID, String(v)) ? String(v) : DEFAULT_GAME);
const clean = (v, max = 100) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, max);

// Simple rate limit: N requests per IP over a sliding window (kept in memory only, never stored)
const RATE_WINDOW = 10 * 60 * 1000;
function limiter(max) {
  const hits = new Map();
  return (ip) => {
    const now = Date.now();
    const list = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW);
    list.push(now);
    hits.set(ip, list);
    return list.length > max;
  };
}

// Actions of a logged-in player (same site only)
const accountGuard = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please log in with Discord.' });
  if (!auth.sameOrigin(req)) return res.status(403).json({ error: 'Forbidden' });
  next();
};

module.exports = { ccOf, gameOf, clean, limiter, accountGuard };
