// Automatic posts on X (Twitter) and Reddit when a new record is approved.
// Both are optional: each one is enabled only when its keys are set in .env.
//
// X: an app on developer.x.com with "Read and write" permissions; its 4 keys (API key/secret, access token/secret).
// Reddit: a "script" app on reddit.com/prefs/apps, the bot account's username/password, and a subreddit
// you moderate (e.g. your own r/mk8dxtimes): never post automatically in someone else's subreddit.
const crypto = require('crypto');
const store = require('../db');
const { trackPath, gameName, gameOfTrack } = require('../game/tracks');
const { DEFAULT_GAME } = require('../game/games');

const HASHTAGS = { mk8dx: '#MK8DX #MarioKart8Deluxe #MarioKart', mk8: '#MK8 #MarioKart8 #MarioKart', mk7: '#MK7 #MarioKart7 #MarioKart',
  mkds: '#MKDS #MarioKartDS #MarioKart', mkwii: '#MKWii #MarioKartWii #MarioKart',
  mkworld: '#MKWorld #MarioKartWorld #MarioKart' };

const env = (k) => (process.env[k] || '').trim();
const PUBLIC_URL = env('PUBLIC_URL').replace(/\/$/, '');
const SITE_NAME = env('SITE_NAME') || 'MK8DX Times';
// Up to which rank a new time is posted (1 = new world records only, the default)
const MAX_RANK = Math.max(1, Number(env('SOCIAL_POST_MAX_RANK')) || 1);

const X = { key: env('X_API_KEY'), secret: env('X_API_SECRET'), token: env('X_ACCESS_TOKEN'), tokenSecret: env('X_ACCESS_SECRET') };
const REDDIT = {
  id: env('REDDIT_CLIENT_ID'), secret: env('REDDIT_CLIENT_SECRET'), user: env('REDDIT_USERNAME'), password: env('REDDIT_PASSWORD'),
  subreddit: env('REDDIT_SUBREDDIT').replace(/^\/?r\//i, ''), flair: env('REDDIT_FLAIR_ID'),
};
const xEnabled = () => Boolean(X.key && X.secret && X.token && X.tokenSecret);
const redditEnabled = () => Boolean(REDDIT.id && REDDIT.secret && REDDIT.user && REDDIT.password && REDDIT.subreddit);

const flag = (code) => (code && code.length === 2 ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '');
const sec = (ms) => (ms / 1000).toFixed(3);

// ---------- Texts ----------
function texts(sub, ranking) {
  const track = store.TRACK_BY_ID[sub.track_id];
  const name = `${track ? track.name : sub.track_id} ${sub.cc}cc`;
  const game = gameName(sub.track_id);
  const time = store.formatTime(sub.time_ms);
  const link = `${PUBLIC_URL}${trackPath(sub.track_id, sub.cc)}`;
  const who = `${sub.player_name} ${flag(sub.country)}`.trim();
  const isRecord = ranking.rank === 1;
  const tied = ranking.tiedWith.length > 0;
  const prev = ranking.previousRecord;
  const beat = isRecord && !tied && prev && prev.time_ms > sub.time_ms ? ` (−${sec(prev.time_ms - sub.time_ms)}s)` : '';
  const headline = isRecord
    ? (tied ? `🤝 ${who} ties the ${game} world record on ${name}: ${time}` : `🏆 New ${game} world record on ${name}: ${time}${beat} by ${who}`)
    : `🔥 ${who} is now #${ranking.rank} on ${name} (${game}) with ${time}`;
  return {
    x: `${headline}\n\n${link}\n${HASHTAGS[gameOfTrack(sub.track_id)]}`,
    redditTitle: isRecord
      ? `${tied ? 'Tied record' : 'New record'}: ${name} (${game}) – ${time} by ${sub.player_name}${beat}`
      : `${sub.player_name} is now #${ranking.rank} on ${name} (${game}) – ${time}`,
    link,
  };
}

// ---------- X (OAuth 1.0a, user context) ----------
const pct = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
function oauthHeader(method, url) {
  const params = {
    oauth_consumer_key: X.key, oauth_nonce: crypto.randomBytes(16).toString('hex'), oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)), oauth_token: X.token, oauth_version: '1.0',
  };
  // JSON body: not part of the signature
  const base = [method, pct(url), pct(Object.keys(params).sort().map((k) => `${pct(k)}=${pct(params[k])}`).join('&'))].join('&');
  params.oauth_signature = crypto.createHmac('sha1', `${pct(X.secret)}&${pct(X.tokenSecret)}`).update(base).digest('base64');
  return `OAuth ${Object.keys(params).sort().map((k) => `${pct(k)}="${pct(params[k])}"`).join(', ')}`;
}
async function postX(text) {
  const url = 'https://api.x.com/2/tweets';
  const res = await fetch(url, {
    method: 'POST', headers: { Authorization: oauthHeader('POST', url), 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }), signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status} ${body.detail || body.title || JSON.stringify(body).slice(0, 200)}`);
  return `https://x.com/i/web/status/${body.data?.id}`;
}

// ---------- Reddit (script app) ----------
const UA = () => `server:mk8dxtimes-records:1.0 (by /u/${REDDIT.user})`;
let redditToken = null;
async function redditAuth() {
  if (redditToken && redditToken.expires > Date.now() + 60000) return redditToken.value;
  const res = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${REDDIT.id}:${REDDIT.secret}`).toString('base64')}`, 'User-Agent': UA(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'password', username: REDDIT.user, password: REDDIT.password }), signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new Error(`login failed (HTTP ${res.status} ${body.error || ''})`);
  redditToken = { value: body.access_token, expires: Date.now() + (body.expires_in || 3600) * 1000 };
  return redditToken.value;
}
async function postReddit(title, link) {
  const token = await redditAuth();
  const form = { sr: REDDIT.subreddit, kind: 'link', title: title.slice(0, 300), url: link, resubmit: 'true', api_type: 'json', sendreplies: 'false' };
  if (REDDIT.flair) form.flair_id = REDDIT.flair;
  const res = await fetch('https://oauth.reddit.com/api/submit', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'User-Agent': UA(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form), signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  const errors = body.json?.errors || [];
  if (!res.ok || errors.length) throw new Error(`HTTP ${res.status} ${errors.map((e) => e.join(' ')).join('; ')}`);
  return body.json?.data?.url;
}

// Last posts (or failures), kept for the admin page
function remember(where, sub, ok, error) {
  try {
    const list = JSON.parse(store.kvGet('social_log') || '[]');
    list.unshift({ at: new Date().toISOString(), where, subId: sub.id, ok, ...(error ? { error } : {}) });
    store.kvSet('social_log', JSON.stringify(list.slice(0, 20)));
  } catch { /* never blocks a post */ }
}
const history = () => { try { return JSON.parse(store.kvGet('social_log') || '[]'); } catch { return []; } };

// ---------- Entry point ----------
// Called after an approval that changed the top 10 (same `ranking` as the Discord webhook). Never throws.
async function announceRecord(sub, ranking) {
  if (!ranking || ranking.rank > MAX_RANK || !/^https:\/\//.test(PUBLIC_URL)) return;
  // First time on an empty track of a new game: not posted as a "new world record" (same rule as the mkwrs.com import)
  if (gameOfTrack(sub.track_id) !== DEFAULT_GAME && !ranking.previousRecord) return;
  const t = texts(sub, ranking);
  if (xEnabled()) {
    try { console.log(`[social] Posted on X: ${await postX(t.x)}`); remember('x', sub, true); } catch (e) { console.error(`[social] X post failed: ${e.message}`); remember('x', sub, false, e.message); }
  }
  if (redditEnabled()) {
    try { console.log(`[social] Posted on r/${REDDIT.subreddit}: ${await postReddit(t.redditTitle, t.link)}`); remember('reddit', sub, true); } catch (e) { console.error(`[social] Reddit post failed: ${e.message}`); remember('reddit', sub, false, e.message); }
  }
}

function status() {
  return `X ${xEnabled() ? 'on' : 'off'}, Reddit ${redditEnabled() ? `on (r/${REDDIT.subreddit})` : 'off'}, ranks 1-${MAX_RANK}`;
}

module.exports = { announceRecord, texts, status, history, oauthHeader, xEnabled, redditEnabled, MAX_RANK, REDDIT_SUBREDDIT: REDDIT.subreddit, SITE_NAME };
