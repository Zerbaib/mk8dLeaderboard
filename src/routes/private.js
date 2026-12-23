// Private leaderboards: public standings, creation from the account page, podium sent by DM at the end
const express = require('express');
const store = require('../db');
const discord = require('../discord');
const E = require('../discord/embeds');
const auth = require('./auth');
const privateBoards = require('../modules/privateBoards');
const LEGAL = require('../config/legal');
const { TRACK_BY_ID } = require('../game/tracks');
const { clean, accountGuard } = require('./helpers');

const router = express.Router();

router.get('/api/private/:code', (req, res) => {
  const b = privateBoards.byCode(req.params.code);
  if (!b) return res.status(404).json({ error: 'This private leaderboard does not exist (any more).' });
  res.set('Cache-Control', 'no-store').json(privateBoards.publicBoard(b));
});
const replyBoard = (res, r) => (r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r));
router.post('/api/account/private', accountGuard, (req, res) => {
  const b = req.body || {};
  const r = privateBoards.create(req.user.discord_id, {
    title: clean(b.title, 60), trackId: clean(b.track_id, 60), cc: Number(b.cc), startsAt: clean(b.starts_at, 40), minutes: Number(b.minutes),
  });
  if (r.error) return replyBoard(res, r);
  console.log(`[private] Leaderboard ${r.board.code} created on ${r.board.track_id} ${r.board.cc}cc until ${r.board.ends_at}.`);
  res.status(201).json({ ok: true, code: r.board.code });
});
router.post('/api/account/private/:id/end', accountGuard, (req, res) => {
  replyBoard(res, privateBoards.endNow(req.params.id, req.user.discord_id, auth.isAdmin(req.user)));
});
router.post('/api/account/private/:id/delete', accountGuard, (req, res) => {
  replyBoard(res, privateBoards.remove(req.params.id, req.user.discord_id, auth.isAdmin(req.user)));
});

// When a private leaderboard ends, its creator gets the podium by Discord private message
async function privateBoardsEnded() {
  for (const b of privateBoards.justEnded()) {
    privateBoards.markNotified(b.id);
    const pb = privateBoards.publicBoard(b);
    const track = TRACK_BY_ID[b.track_id];
    const podium = pb.standings.slice(0, 3).map((r, i) => `${E.medal(i + 1)} **${r.name}** — ${store.formatTime(r.time_ms)}`).join('\n');
    const link = `${LEGAL.siteUrl}${privateBoards.boardPath(b)}`;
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
      image: E.pageImage(privateBoards.boardPath(b)),
      timestamp: true,
    }));
  }
}
setInterval(() => privateBoardsEnded().catch((e) => console.error('[private]', e.message)), 60 * 1000).unref();

module.exports = router;
