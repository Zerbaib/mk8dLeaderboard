require('dotenv').config({ quiet: true });
const path = require('path');
const paths = require('./config/paths');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const store = require('./db');
const discord = require('./discord');
const E = require('./discord/embeds');
const webhook = require('./integrations/webhook');
const createPages = require('./views/pages');
const trackImages = require('./images/trackImages');
const PARTS = require('./game/parts');
const auth = require('./routes/auth');
const privateBoards = require('./modules/privateBoards');
const { TRACKS, TRACK_BY_ID, CUPS, CUPS_FR } = require('./game/tracks');
const { COUNTRIES, COUNTRY_BY_CODE, REGIONS, REGION_BY_ID } = require('./game/countries');

const PORT = Number(process.env.PORT || 3000);
const UPLOAD_DIR = paths.UPLOADS;
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 50);
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Information displayed on the legal pages (set them in .env)
const LEGAL = {
  siteName: process.env.SITE_NAME || 'MK8DX Times',
  // URL shown on the legal pages; falls back to PUBLIC_URL
  siteUrl: (process.env.LEGAL_SITE_URL || process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, ''),
  owner: process.env.LEGAL_OWNER_NAME || '[Publisher name]',
  ownerAddress: process.env.LEGAL_OWNER_ADDRESS || '[Postal address]',
  contactEmail: process.env.LEGAL_CONTACT_EMAIL || '[contact@example.com]',
  hostName: process.env.LEGAL_HOST_NAME || '[Hosting provider]',
  hostAddress: process.env.LEGAL_HOST_ADDRESS || '[Hosting provider address]',
  discordInvite: process.env.DISCORD_INVITE_URL || '',
  rejectedRetentionDays: Number(process.env.REJECTED_RETENTION_DAYS || 30),
  updated: '2026-12-11',
};

const ALLOWED_EXT = /\.(png|jpe?g|gif|webp|mp4|mov|webm|mkv)$/i;
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_EXT.test(file.originalname)) cb(null, true);
    else cb(new Error('File type not allowed (images or videos only).'));
  },
});

// Simple rate limit: N submissions per IP over a sliding window (kept in memory only, never stored)
const RATE_WINDOW = 10 * 60 * 1000;
const RATE_MAX = Number(process.env.RATE_LIMIT || 10);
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
const rateLimited = limiter(RATE_MAX);
const verifyLimited = limiter(20); // code attempts per IP

const app = express();
app.set('trust proxy', true);
app.use(express.json());
auth.mount(app); // login with Discord, /api/me and /api/account/*
// One address only for search engines: www.<domain> is redirected to <domain> (or the other way round, per LEGAL_SITE_URL)
const CANONICAL_HOST = (() => { try { return new URL(LEGAL.siteUrl).host; } catch { return ''; } })();
app.use((req, res, next) => {
  const host = String(req.headers.host || '').toLowerCase();
  const twin = CANONICAL_HOST.startsWith('www.') ? CANONICAL_HOST.slice(4) : `www.${CANONICAL_HOST}`;
  if (CANONICAL_HOST && host === twin && (req.method === 'GET' || req.method === 'HEAD')) {
    return res.redirect(301, `${LEGAL.siteUrl}${req.originalUrl}`);
  }
  next();
});
// Cache: versioned files (?v=...) for a year, the other static files for a day
app.use((req, res, next) => {
  if (req.method === 'GET' && !/^\/(fonts|flags|uploads)\//.test(req.path) && /\.(js|css|webp|png|jpe?g|avif|svg|ico|woff2)$/.test(req.path)) {
    res.set('Cache-Control', req.query.v ? 'public, max-age=31536000, immutable' : 'public, max-age=86400');
  }
  next();
});
app.use(express.static(paths.PUBLIC, { index: false, redirect: false, cacheControl: false }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
// Self-hosted flags and fonts: no request is made to third-party servers
app.use('/flags', express.static(path.join(paths.NODE_MODULES, 'flag-icons', 'flags', '4x3'), { maxAge: '30d' }));
app.use('/fonts/inter', express.static(path.join(paths.NODE_MODULES, '@fontsource', 'inter', 'files'), { maxAge: '30d' }));
app.use('/fonts/russo-one', express.static(path.join(paths.NODE_MODULES, '@fontsource', 'russo-one', 'files'), { maxAge: '30d' }));

const ccOf = (v) => (Number(v) === 200 ? 200 : 150);
const clean = (v, max = 100) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, max);

// ---------- Metadata ----------
const META = { tracks: TRACKS.map((t) => ({ ...t })), cups: CUPS, cupsFr: CUPS_FR, countries: COUNTRIES, regions: REGIONS, legal: LEGAL,
  parts: Object.fromEntries(Object.entries(PARTS.PARTS).map(([k, list]) => [k, list.map(({ id, name, nameFr }) => ({ id, name, nameFr }))])) };
// Track images (public/tracks): scanned at start and every 2 minutes, so new images appear without a restart
const scanTrackImages = () => {
  const n = trackImages.scan(META.tracks);
  if (n !== LEGAL.trackImages) console.log(`[tracks] ${n}/${META.tracks.length} track image(s) found in public/tracks`);
  LEGAL.trackImages = n;
  // Combo part icons (public/parts)
  const parts = Object.values(META.parts).reduce((sum, list) => sum + trackImages.scan(list, trackImages.PARTS_DIR, '/parts'), 0);
  if (parts !== LEGAL.partImages) console.log(`[parts] ${parts} combo part image(s) found in public/parts`);
  LEGAL.partImages = parts;
};
scanTrackImages();
setInterval(scanTrackImages, 2 * 60 * 1000).unref();
const pages = createPages(META);
require('./discord/embeds').setPageImageResolver((p) => { const i = p.indexOf('?'); return i < 0 ? pages.ogUrl(p) : pages.ogUrl(p.slice(0, i), p.slice(i)); });
app.get('/api/meta', (req, res) => res.json(META));

// ---------- Search engines ----------
// Preview images of the pages for social networks (see src/images/og.js)
app.get(/^\/og\/(.+)\.png$/, async (req, res) => {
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
const shareImage = require('./images/share');
app.get(/^\/share\/(\d+)\.png$/, async (req, res) => {
  if (!shareImage.enabled) return res.status(404).end();
  const format = req.query.format === 'story' ? 'story' : 'post';
  const lang = req.query.lang === 'fr' ? 'fr' : 'en';
  try {
    const png = await shareImage.image(Number(req.params[0]), META, format, lang);
    if (!png) return res.status(404).end();
    if (req.query.download) res.attachment(`mk8dxtimes-${req.params[0]}-${format}.png`);
    res.set('Cache-Control', 'public, max-age=600').type('png').send(png);
  } catch (e) {
    console.error('[share] Image failed:', e.message);
    res.status(500).end();
  }
});
// What the share window needs to know about a time
app.get('/api/share/:id', (req, res) => {
  const s = store.shareInfo(Number(req.params.id));
  if (!s) return res.status(404).json({ error: 'Time not found.' });
  res.json({ id: s.id, name: s.name, country: s.country, track_id: s.track_id, cc: s.cc, time: store.formatTime(s.time_ms),
    rank: s.rank, total: s.total, tied: s.tied, gap: s.time_ms - s.wr_ms, image: shareImage.enabled });
});
// ---------- Contests: what the submit form needs (/submit?event=<id>) ----------
app.get('/api/events/:id', (req, res) => {
  const e = require('./modules/events').getEvent(Number(req.params.id));
  if (!e || e.status === 'cancelled') return res.status(404).json({ error: 'This contest does not exist.' });
  res.set('Cache-Control', 'no-store').json({ id: e.id, type: e.type, title: e.title, track_id: e.track_id, cc: e.cc, status: e.status, ends_at: e.ends_at,
    emoji: require('./modules/events').TYPES[e.type].emoji, label: require('./modules/events').TYPES[e.type].label });
});
// ---------- Private leaderboards ----------
app.get('/api/private/:code', (req, res) => {
  const b = privateBoards.byCode(req.params.code);
  if (!b) return res.status(404).json({ error: 'This private leaderboard does not exist (any more).' });
  res.set('Cache-Control', 'no-store').json(privateBoards.publicBoard(b));
});
const accountGuard = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please log in with Discord.' });
  if (!auth.sameOrigin(req)) return res.status(403).json({ error: 'Forbidden' });
  next();
};
const replyBoard = (res, r) => (r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r));
app.post('/api/account/private', accountGuard, (req, res) => {
  const b = req.body || {};
  const r = privateBoards.create(req.user.discord_id, {
    title: clean(b.title, 60), trackId: clean(b.track_id, 60), cc: Number(b.cc), startsAt: clean(b.starts_at, 40), minutes: Number(b.minutes),
  });
  if (r.error) return replyBoard(res, r);
  console.log(`[private] Leaderboard ${r.board.code} created on ${r.board.track_id} ${r.board.cc}cc until ${r.board.ends_at}.`);
  res.status(201).json({ ok: true, code: r.board.code });
});
app.post('/api/account/private/:id/end', accountGuard, (req, res) => {
  replyBoard(res, privateBoards.endNow(req.params.id, req.user.discord_id, auth.isAdmin(req.user)));
});
app.post('/api/account/private/:id/delete', accountGuard, (req, res) => {
  replyBoard(res, privateBoards.remove(req.params.id, req.user.discord_id, auth.isAdmin(req.user)));
});

// When a private leaderboard ends, its creator gets the podium by Discord private message
async function privateBoardsEnded() {
  for (const b of privateBoards.justEnded()) {
    privateBoards.markNotified(b.id);
    const pb = privateBoards.publicBoard(b);
    const track = TRACK_BY_ID[b.track_id];
    const podium = pb.standings.slice(0, 3).map((r, i) => `${E.medal(i + 1)} **${r.name}** — ${store.formatTime(r.time_ms)}`).join('\n');
    const link = `${LEGAL.siteUrl}/private/${b.code}`;
    await discord.dm(b.owner_discord_id, E.card({
      title: `🏁 Your private leaderboard is over: ${b.title}`,
      color: E.COLORS.brand,
      url: link,
      description: `**${track ? track.name : b.track_id}** ${E.cc(b.cc)}\n\n${podium || 'No approved time.'}\n\n[See the final standings](${link})`,
      fields: [
        { name: 'Participants', value: String(pb.participants), inline: true },
        pb.pending ? { name: 'Still waiting for a moderator', value: `${pb.pending} time${pb.pending === 1 ? '' : 's'}: the standings can still change`, inline: true } : null,
      ],
      thumbnail: E.trackImage(b.track_id),
      // Preview image of the private page (winner and podium)
      image: E.pageImage(`/private/${b.code}`),
      timestamp: true,
    }));
  }
}
setInterval(() => privateBoardsEnded().catch((e) => console.error('[private]', e.message)), 60 * 1000).unref();

app.get('/robots.txt', (req, res) => res.type('text/plain').send(pages.robots()));
app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(pages.sitemap()));

// Data of a page, used by the browser when navigating without reloading
app.get('/api/page', (req, res) => {
  const target = new URL(String(req.query.path || '/'), 'http://x');
  let r = pages.resolve(target.pathname, target.search);
  if (r.route?.view === 'admin' && !auth.isAdmin(req.user)) r = pages.resolve('/404', '');
  if (r.redirect) return res.json({ redirect: r.redirect });
  res.status(r.status).json({ route: r.route, data: r.data });
});

// ---------- Submissions ----------
app.post('/api/submissions', (req, res) => {
  upload.single('proof_file')(req, res, async (err) => {
    const fail = (status, message) => {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(status).json({ error: message });
    };
    if (err) return fail(400, err.code === 'LIMIT_FILE_SIZE' ? `File too large (max ${MAX_UPLOAD_MB} MB).` : err.message);
    const b = req.body || {};
    if (b.website) return fail(400, 'Invalid request.'); // anti-spam honeypot
    if (rateLimited(req.ip)) return fail(429, 'Too many submissions, please try again in a few minutes.');

    // Logged-in players submit under their account: no /verif needed
    const account = req.user ? store.accountPlayer(req.user.discord_id) : null;
    if (req.user && !account) return fail(400, 'Choose your player name on your account page first.');
    if (account && !auth.sameOrigin(req)) return fail(403, 'Forbidden');
    const playerName = account ? account.name : clean(b.player_name, 32);
    const country = account ? account.country : clean(b.country, 2).toUpperCase();
    const trackId = clean(b.track_id, 60);
    const cc = Number(b.cc);
    const timeMs = store.parseTime(b.time);
    const proofUrl = clean(b.proof_url, 500) || null;
    const comment = clean(b.comment, 500) || null;
    // Optional combo, but complete if given (character, body, tires and glider): each part must be a known id of the right kind
    const combo = {};
    for (const [field, prefix] of [['character', 'c'], ['body', 'b'], ['tires', 't'], ['glider', 'g']]) {
      const id = clean(b[field], 40);
      combo[field] = id && PARTS.byId[id] && id.startsWith(`${prefix}-`) ? id : null;
    }

    const parts = Object.values(combo).filter(Boolean).length;
    if (parts && parts < 4) return fail(400, 'Choose the full combo (character, body, tires and glider), or none.');
    if (playerName.length < 2) return fail(400, 'Your player name must be at least 2 characters long.');
    if (!COUNTRY_BY_CODE[country]) return fail(400, 'Invalid country.');
    if (!TRACK_BY_ID[trackId]) return fail(400, 'Invalid track.');
    if (cc !== 150 && cc !== 200) return fail(400, 'Invalid engine class (150cc or 200cc).');
    // Time sent through the link of a private leaderboard: it must be running, on the same track and class
    let board = null;
    if (b.private_code) {
      const r = privateBoards.forSubmission(b.private_code, trackId, cc);
      if (r.error) return fail(r.status || 400, r.error);
      board = r.board;
    }
    if (!timeMs) return fail(400, 'Invalid time. Expected format: 1:23.456');
    if (timeMs < 30000 || timeMs > 600000) return fail(400, 'Time out of range.');
    if (proofUrl && !/^https?:\/\/\S+$/i.test(proofUrl)) return fail(400, 'The proof link must start with http(s)://');
    if (!proofUrl && !req.file) return fail(400, 'A proof (link or file) is required.');
    if (b.accept_terms !== 'on' && b.accept_terms !== 'true') {
      return fail(400, 'You must accept the Terms of Use and the Privacy Policy.');
    }

    // The submission is only sent to the moderators once the player has verified it with /verif on Discord.
    // Without a configured bot (local tests), it is sent right away.
    const needsVerification = discord.isEnabled() && !account;
    const token = needsVerification ? crypto.randomBytes(24).toString('hex') : null;
    let sub = store.createSubmission({
      player_name: playerName, country, track_id: trackId, cc, time_ms: timeMs,
      proof_url: proofUrl, proof_file: req.file ? req.file.filename : null, comment, verify_token: token, ...combo,
    });
    if (board) { privateBoards.attach(sub.id, board.id); sub = store.getSubmission(sub.id); }
    if (account) {
      sub = store.setSubmissionDiscord(sub.id, req.user.discord_id, req.user.discord_name);
      discord.notifyPending(sub);
    }

    if (!needsVerification) await sendToModerators(sub);
    res.status(201).json({
      id: sub.id, time: store.formatTime(sub.time_ms), player: sub.player_name,
      verifyRequired: needsVerification, token, discordInvite: LEGAL.discordInvite, privateCode: board ? board.code : null,
    });
  });
});

async function sendToModerators(sub) {
  try {
    await discord.notifySubmission(sub);
  } catch (e) {
    console.error('[discord] Could not send submission:', e.message);
  }
}

app.post('/api/submissions/:id/verify', async (req, res) => {
  if (verifyLimited(req.ip)) return res.status(429).json({ error: 'Too many attempts, please wait a few minutes.' });
  const code = String(req.body?.code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'The code has 6 digits.' });
  const result = store.verifySubmission(Number(req.params.id), req.body?.token, code);
  if (result.error) return res.status(result.status).json({ error: result.error });
  if (!result.already) {
    await sendToModerators(result.sub);
    discord.notifyPending(result.sub);
    discord.syncMember(result.sub.discord_id); // verified role
  }
  res.json({ ok: true, discordName: result.sub.discord_name });
});

app.get('/api/submissions/:id', (req, res) => {
  const sub = store.getSubmission(Number(req.params.id));
  if (!sub) return res.status(404).json({ error: 'Not found' });
  res.json({ id: sub.id, status: sub.status, track_id: sub.track_id, cc: sub.cc, time_ms: sub.time_ms, reject_reason: sub.reject_reason });
});

// ---------- Leaderboards ----------
const filt = (q) => ({
  country: clean(q.country, 2).toUpperCase() || undefined,
  region: REGION_BY_ID[clean(q.region, 30)] ? clean(q.region, 30) : undefined,
});

app.get('/api/leaderboard/track/:trackId', (req, res) => {
  if (!TRACK_BY_ID[req.params.trackId]) return res.status(404).json({ error: 'Unknown track' });
  res.json(store.trackLeaderboard({ trackId: req.params.trackId, cc: ccOf(req.query.cc), ...filt(req.query) }));
});

app.get('/api/leaderboard/players', (req, res) => {
  res.json(store.playerRanking({ cc: ccOf(req.query.cc), ...filt(req.query) }));
});

app.get('/api/leaderboard/countries', (req, res) => {
  res.json(store.countryRanking({ cc: ccOf(req.query.cc) }));
});

app.get('/api/leaderboard/regions', (req, res) => {
  res.json(store.regionRanking({ cc: ccOf(req.query.cc) }));
});

app.get('/api/players/search', (req, res) => {
  res.json(store.searchPlayers(clean(req.query.q, 32)));
});

app.get('/api/players/:id', (req, res) => {
  const profile = store.playerProfile(Number(req.params.id));
  if (!profile) return res.status(404).json({ error: 'Player not found' });
  res.json(profile);
});

app.get('/api/records', (req, res) => res.json(store.worldRecords({ cc: ccOf(req.query.cc) })));
app.get('/api/stats', (req, res) => res.json(store.stats()));
app.get('/api/recent', (req, res) => res.json(store.recentRecords(12)));

// Data retention: rejected submissions (and their files) are deleted after N days,
// submissions never verified on Discord after 24 hours
function purge() {
  try {
    const files = [...store.purgeRejected(LEGAL.rejectedRetentionDays), ...store.purgeUnverified(24)];
    files.forEach((f) => fs.unlink(path.join(UPLOAD_DIR, path.basename(f)), () => {}));
    if (files.length) console.log(`[purge] ${files.length} proof file(s) of rejected or unverified submissions deleted.`);
  } catch (e) { console.error('[purge]', e.message); }
}
purge();
setInterval(purge, 60 * 60 * 1000).unref();
require('./modules/mkc').start(); // MKCentral badges: profiles of the players linked to Discord, refreshed every 7 days
require('./ops/storage').startChecks(); // empties the WAL file every hour, warns when the disk is almost full

// ---------- HTML pages (rendered on the server) ----------
app.get('/index.html', (req, res) => res.redirect(301, '/'));
// One address per page: /tracks/ -> /tracks (the query string is kept)
app.use((req, res, next) => {
  if ((req.method === 'GET' || req.method === 'HEAD') && req.path.length > 1 && req.path.endsWith('/')
    && !/^\/(api|uploads|flags|fonts)\//.test(req.path)) {
    const q = req.url.indexOf('?');
    return res.redirect(301, req.path.replace(/\/+$/, '') + (q >= 0 ? req.url.slice(q) : ''));
  }
  next();
});
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (/^\/(api|uploads|flags|fonts)\//.test(req.path)) return next();
  let r = pages.resolve(req.path, req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
  // The admin page does not exist for anyone but the admins
  if (r.route?.view === 'admin' && !auth.isAdmin(req.user)) r = pages.resolve('/404', '');
  if (r.redirect) return res.redirect(301, r.redirect);
  res.status(r.status).set('Cache-Control', 'no-cache').type('html').send(pages.html(r));
});

app.listen(PORT, () => {
  console.log(`🏁 MK8DX Leaderboard running on http://localhost:${PORT}`);
  console.log(`[webhook] Record announcements: ${webhook.isEnabled() ? 'enabled' : 'disabled (DISCORD_RECORDS_WEBHOOK_URL not set)'}`);
  console.log(`[social] Automatic posts: ${require('./integrations/social').status()}`);
  discord.start().catch((e) => console.error('[discord] Could not connect:', e.message));
});
