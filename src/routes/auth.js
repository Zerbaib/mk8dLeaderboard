// Login with Discord (OAuth2, "identify" scope only) and account management
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const paths = require('../config/paths');
const store = require('../db');
const discord = require('../discord');
const { COUNTRY_BY_CODE } = require('../game/countries');
const PARTS = require('../game/parts');

const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
const { SITE_URL: PUBLIC_URL } = require('../config/env');
const REDIRECT_URI = `${PUBLIC_URL}/auth/discord/callback`;
const SECURE = PUBLIC_URL.startsWith('https://');
const COOKIE = 'mk8_session';
const STATE_COOKIE = 'mk8_oauth';
const UPLOAD_DIR = paths.UPLOADS;

const isEnabled = () => Boolean(CLIENT_ID && CLIENT_SECRET);

// Discord user IDs allowed to see /admin (comma-separated in ADMIN_DISCORD_IDS)
const ADMINS = new Set(String(process.env.ADMIN_DISCORD_IDS || '').split(/[\s,]+/).filter(Boolean));
const isAdmin = (user) => Boolean(user && ADMINS.has(user.discord_id));

// ---------- Cookies ----------
function readCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}
function setCookie(res, name, value, maxAge) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (SECURE) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

// Adds req.user ({ discord_id, discord_name, discord_avatar }) when logged in
function sessionMiddleware(req, res, next) {
  req.sessionId = readCookies(req)[COOKIE] || null;
  req.user = store.getSession(req.sessionId);
  if (req.user) store.touchSession(req.sessionId);
  next();
}

// Blocks requests coming from other websites (protection against CSRF)
function sameOrigin(req) {
  const origin = req.headers.origin || req.headers.referer || '';
  if (!origin) return false;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

const avatarUrl = (u) => (u.discord_avatar
  ? `https://cdn.discordapp.com/avatars/${u.discord_id}/${u.discord_avatar}.png?size=64` : null);

// Only local paths are accepted as "where to go after login"
const safeNext = (n) => (typeof n === 'string' && /^\/(?!\/)[\w\-/?=&.%]*$/.test(n) ? n : '/account');

function mount(app) {
  app.use(sessionMiddleware);

  // ---------- OAuth2 ----------
  app.get('/auth/discord', (req, res) => {
    if (!isEnabled()) return res.redirect('/account?error=disabled');
    const state = crypto.randomBytes(16).toString('hex');
    setCookie(res, STATE_COOKIE, `${state}|${safeNext(req.query.next)}`, 600);
    const params = new URLSearchParams({
      client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, response_type: 'code', scope: 'identify', state, prompt: 'none',
    });
    res.redirect(`https://discord.com/oauth2/authorize?${params}`);
  });

  app.get('/auth/discord/callback', async (req, res) => {
    const [state, next] = (readCookies(req)[STATE_COOKIE] || '').split('|');
    setCookie(res, STATE_COOKIE, '', 0);
    if (req.query.error) return res.redirect('/account?error=cancelled');
    if (!state || state !== req.query.state || !req.query.code) return res.redirect('/account?error=state');
    try {
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'authorization_code',
          code: String(req.query.code), redirect_uri: REDIRECT_URI,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!tokenRes.ok) throw new Error(`token HTTP ${tokenRes.status}`);
      const { access_token: accessToken } = await tokenRes.json();
      const meRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000),
      });
      if (!meRes.ok) throw new Error(`users/@me HTTP ${meRes.status}`);
      const me = await meRes.json();
      // The access token is not kept: we only needed the Discord identity
      const session = store.createSession({ id: me.id, name: me.username, avatar: me.avatar });
      setCookie(res, COOKIE, session.id, session.maxAge);
      await require('../modules/mkc').ensure(me.id); // MKCentral profile (badge, pre-filled name and country), 3 s max
      await require('../modules/avatars').refreshDiscord(me.id, me.avatar).catch(() => {}); // profile picture = Discord avatar: follows it
      res.redirect(safeNext(next));
    } catch (e) {
      console.error('[auth] Discord login failed:', e.message);
      res.redirect('/account?error=discord');
    }
  });

  app.post('/auth/logout', (req, res) => {
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Forbidden' });
    store.deleteSession(req.sessionId);
    setCookie(res, COOKIE, '', 0);
    res.json({ ok: true });
  });

  // ---------- Account API ----------
  app.get('/api/me', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!req.user) return res.json({ user: null, loginEnabled: isEnabled() });
    const info = store.accountInfo(req.user.discord_id);
    res.json({
      user: { id: req.user.discord_id, name: req.user.discord_name, avatar: avatarUrl(req.user) },
      player: info.player && { id: info.player.id, name: info.player.name, country: info.player.country,
        avatar: require('../modules/avatars').url(info.player), avatarSource: String(info.player.avatar_source || '').split(':')[0] || null },
      discordAvatar: Boolean(req.user.discord_avatar),
      submissions: info.submissions,
      renameAt: info.renameAt,
      renameDays: store.RENAME_COOLDOWN_DAYS,
      loginEnabled: true,
      isAdmin: isAdmin(req.user),
      mkc: require('../modules/mkc').get(req.user.discord_id),
      privateBoards: require('../modules/privateBoards').listMine(req.user.discord_id),
    });
  });

  // Statistics for the admin panel. Anyone else gets a plain 404, as if the page did not exist.
  app.get('/api/admin/stats', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!isAdmin(req.user)) return res.status(404).json({ error: 'Not found' });
    res.json({ ...store.adminStats(), storage: require('../ops/storage').info(), mkc: require('../modules/mkc').status() });
  });

  // Log of the last server/site update (scripts/update.sh, cron or by hand)
  app.get('/api/admin/update-log', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!isAdmin(req.user)) return res.status(404).json({ error: 'Not found' });
    res.json(require('../ops/updateLog').latest());
  });

  // Start the update script now (it restarts the site: the page follows the log and waits for it to come back)
  app.post('/api/admin/update/start', async (req, res) => {
    if (!isAdmin(req.user)) return res.status(404).json({ error: 'Not found' });
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Forbidden' });
    const r = await require('../ops/updateLog').start();
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    console.log(`[update] Started from the admin page by ${req.user.discord_name}`);
    res.json({ ok: true });
  });

  // All account changes: logged in + same origin
  const guard = (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Please log in with Discord.' });
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
  const clean = (v, max) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, max);
  const reply = (res, r) => (r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json({ ok: true }));

  app.post('/api/account/setup', guard, async (req, res) => {
    const country = clean(req.body?.country, 2).toUpperCase();
    if (!COUNTRY_BY_CODE[country]) return res.status(400).json({ error: 'Please select your country.' });
    const name = clean(req.body?.name, 32);
    // A world record holder's name: MKCentral may prove it is them (no /link needed)
    const proof = await require('../modules/mkc').provesImported(name, req.user.discord_id);
    const r = store.setupAccount(req.user.discord_id, name, country, proof);
    if (!r.error) discord.syncMember(req.user.discord_id); // verified role (+ leaderboard roles of a reclaimed name)
    if (!r.error && proof) discord.notifyMkcClaim(r.player.name, req.user.discord_id, proof);
    reply(res, r);
  });

  app.post('/api/account/name', guard, (req, res) => {
    reply(res, store.renameAccount(req.user.discord_id, clean(req.body?.name, 32)));
  });

  app.post('/api/account/country', guard, (req, res) => {
    const country = clean(req.body?.country, 2).toUpperCase();
    if (!COUNTRY_BY_CODE[country]) return res.status(400).json({ error: 'Invalid country.' });
    reply(res, store.setAccountCountry(req.user.discord_id, country));
  });

  // Combo of one of my times (optional parts; unknown ids are ignored)
  app.post('/api/account/combo', guard, (req, res) => {
    const b = req.body || {};
    const combo = {};
    for (const [field, prefix] of [['character', 'c'], ['body', 'b'], ['tires', 't'], ['glider', 'g']]) {
      const id = clean(b[field], 40);
      combo[field] = id && PARTS.byId[id] && id.startsWith(`${prefix}-`) ? id : null;
    }
    reply(res, store.setSubmissionCombo(req.user.discord_id, Number(b.id), combo));
  });

  // Profile picture: the Discord avatar, an uploaded image (raw body, max 8 MB) or none
  const avatars = require('../modules/avatars');
  const needPlayer = (req, res) => {
    const player = store.accountPlayer(req.user.discord_id);
    if (!player) res.status(400).json({ error: 'Create your player profile first.' });
    return player;
  };
  const replyAvatar = (res, r) => (r.error ? res.status(400).json({ error: r.error }) : res.json(r));
  app.post('/api/account/avatar/discord', guard, async (req, res) => {
    const player = needPlayer(req, res); if (!player) return;
    replyAvatar(res, await avatars.fromDiscord(player.id, req.user.discord_id, req.user.discord_avatar));
  });
  const rawImage = require('express').raw({ type: 'image/*', limit: '8mb' });
  const readImage = (req, res, next) => rawImage(req, res, (err) => (err ? res.status(400).json({ error: err.type === 'entity.too.large' ? 'Image too large (max 8 MB).' : 'Please choose an image.' }) : next()));
  app.post('/api/account/avatar/mkc', guard, async (req, res) => {
    const player = needPlayer(req, res); if (!player) return;
    replyAvatar(res, await avatars.fromMkc(player.id, req.user.discord_id));
  });
  app.post('/api/account/avatar/upload', guard, readImage, async (req, res) => {
    const player = needPlayer(req, res); if (!player) return;
    if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'Please choose an image.' });
    const r = await avatars.save(player.id, req.body, 'upload');
    if (!r.error) console.log(`[avatars] ${player.name} uploaded a profile picture.`);
    replyAvatar(res, r);
  });
  app.post('/api/account/avatar/remove', guard, (req, res) => {
    const player = needPlayer(req, res); if (!player) return;
    replyAvatar(res, avatars.remove(player.id));
  });
  // Moderation: an admin removes the picture of any player (from the player page)
  app.post('/api/admin/player/:id/avatar/remove', (req, res) => {
    if (!isAdmin(req.user)) return res.status(404).json({ error: 'Not found' });
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Forbidden' });
    avatars.remove(Number(req.params.id));
    console.log(`[avatars] Picture of player #${Number(req.params.id)} removed by ${req.user.discord_name}`);
    res.json({ ok: true });
  });

  app.post('/api/account/delete', guard, (req, res) => {
    const player = store.accountPlayer(req.user.discord_id);
    const expected = player ? player.name : req.user.discord_name;
    if (clean(req.body?.confirm, 64).toLowerCase() !== expected.toLowerCase()) {
      return res.status(400).json({ error: `Type "${expected}" to confirm.` });
    }
    require('../modules/privateBoards').removeAllOf(req.user.discord_id);
    require('../modules/mkc').forget(req.user.discord_id);
    if (player) fs.unlink(require('../modules/avatars').file(player.id), () => {}); // profile picture
    const { deleted, files } = store.deleteAccount(req.user.discord_id);
    discord.syncMember(req.user.discord_id); // removes the roles
    files.forEach((f) => fs.unlink(path.join(UPLOAD_DIR, path.basename(f)), () => {}));
    setCookie(res, COOKIE, '', 0);
    console.log(`[auth] Account deleted (${deleted} submission(s)).`);
    res.json({ ok: true, deleted });
  });
}

module.exports = { mount, isEnabled, sameOrigin, isAdmin };
