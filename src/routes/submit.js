// Submissions: form upload, check of the fields, /verif code, status
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const express = require('express');
const paths = require('../config/paths');
const store = require('../db');
const discord = require('../discord');
const mkc = require('../modules/mkc');
const auth = require('./auth');
const PARTS = require('../game/parts');
const privateBoards = require('../modules/privateBoards');
const LEGAL = require('../config/legal');
const { TRACK_BY_ID } = require('../game/tracks');
const { GAME_BY_ID, ccsOf } = require('../game/games');
const { COUNTRY_BY_CODE } = require('../game/countries');
const { clean, limiter } = require('./helpers');

const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 50);

const router = express.Router();

const ALLOWED_EXT = /\.(png|jpe?g|gif|webp|mp4|mov|webm|mkv)$/i;
const upload = multer({
  storage: multer.diskStorage({
    destination: paths.UPLOADS,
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

const RATE_MAX = Number(process.env.RATE_LIMIT || 10);
const rateLimited = limiter(RATE_MAX);
const verifyLimited = limiter(20); // code attempts per IP

// ---------- Submissions ----------
router.post('/api/submissions', (req, res) => {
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
    // Optional combo, but complete if given (character, body, tires and glider; character and kart or vehicle in Mario Kart DS, Wii and World): each part must be a known id of the right kind
    const combo = {};
    for (const [field, prefix] of [['character', 'c'], ['body', 'b'], ['tires', 't'], ['glider', 'g']]) {
      const id = clean(b[field], 40);
      combo[field] = id && PARTS.byId[id] && id.startsWith(`${prefix}-`) ? id : null;
    }

    const track = Object.hasOwn(TRACK_BY_ID, trackId) ? TRACK_BY_ID[trackId] : null;
    if (playerName.length < 2) return fail(400, 'Your player name must be at least 2 characters long.');
    if (!COUNTRY_BY_CODE[country]) return fail(400, 'Invalid country.');
    if (!track) return fail(400, 'Invalid track.');
    const missing = Object.values(combo).find((id) => id && !PARTS.inGame(id, track.game));
    if (missing) return fail(400, `${PARTS.byId[missing].name} is not in ${GAME_BY_ID[track.game].name}.`);
    if (Object.values(combo).some(Boolean) && !PARTS.kindsOf(track.game).every((k) => combo[k])) return fail(400, `Choose the full combo (${PARTS.comboText(track.game)}), or none.`);
    if (PARTS.sizeError(combo)) return fail(400, PARTS.sizeError(combo));
    if (!ccsOf(track.game).includes(cc)) return fail(400, `Invalid engine class (${ccsOf(track.game).map((c) => `${c}cc`).join(' or ')}).`);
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
    // Optional lap splits (lap1 … lap7)
    const laps = store.parseSplits([1, 2, 3, 4, 5, 6, 7].map((i) => clean(b[`lap${i}`], 12)), track.laps || 3, timeMs);
    if (laps.error) return fail(400, laps.error);
    if (b.accept_terms !== 'on' && b.accept_terms !== 'true') {
      return fail(400, 'You must accept the Terms of Use and the Privacy Policy.');
    }

    // The submission is only sent to the moderators once the player has verified it with /verif on Discord.
    // Without a configured bot (local tests), it is sent right away.
    const needsVerification = discord.isEnabled() && !account;
    const token = needsVerification ? crypto.randomBytes(24).toString('hex') : null;
    let sub = store.createSubmission({
      player_name: playerName, country, track_id: trackId, cc, time_ms: timeMs,
      proof_url: proofUrl, proof_file: req.file ? req.file.filename : null, comment, verify_token: token, ...combo, splits: laps.splits,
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

router.post('/api/submissions/:id/verify', async (req, res) => {
  if (verifyLimited(req.ip)) return res.status(429).json({ error: 'Too many attempts, please wait a few minutes.' });
  const code = String(req.body?.code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'The code has 6 digits.' });
  // A world record holder's name: MKCentral may prove it is them (no /link needed)
  const peek = store.peekVerify(Number(req.params.id), req.body?.token, code);
  const proof = peek ? await mkc.provesImported(peek.playerName, peek.discordId) : null;
  const result = store.verifySubmission(Number(req.params.id), req.body?.token, code, proof);
  if (result.error) return res.status(result.status).json({ error: result.error });
  if (proof && !result.already) discord.notifyMkcClaim(result.sub.player_name, result.sub.discord_id, proof);
  if (!result.already) {
    await sendToModerators(result.sub);
    discord.notifyPending(result.sub);
    discord.syncMember(result.sub.discord_id); // verified role
  }
  res.json({ ok: true, discordName: result.sub.discord_name });
});

router.get('/api/submissions/:id', (req, res) => {
  const sub = store.getSubmission(Number(req.params.id));
  if (!sub) return res.status(404).json({ error: 'Not found' });
  res.json({ id: sub.id, status: sub.status, track_id: sub.track_id, cc: sub.cc, time_ms: sub.time_ms, reject_reason: sub.reject_reason });
});

module.exports = router;
