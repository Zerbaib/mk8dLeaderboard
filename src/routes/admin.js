// Admin page API (/admin, ADMIN_DISCORD_IDS only): times, players, bot, moderation, server.
// Everything answers 404 to anyone else; the changes also need the same origin. Each change is written in the admin log.
const fs = require('fs');
const path = require('path');
const express = require('express');
const store = require('../db');
const tools = require('../db/adminTools');
const { GAME_BY_ID } = require('../game/games');
const { isAdmin, sameOrigin } = require('./auth');

const router = express.Router();
const BACKUP_DIR = process.env.BACKUP_DIR || '/root/backups';

// Admins only (404 for everyone else), changes from this site only
router.use('/api/admin', (req, res, next) => {
  if (!isAdmin(req.user)) return res.status(404).json({ error: 'Not found' });
  if (req.method !== 'GET' && !sameOrigin(req)) return res.status(403).json({ error: 'Forbidden' });
  next();
});
const who = (req) => req.user.discord_name || req.user.discord_id;
const reply = (res, r) => (r?.error ? res.status(r.status || 400).json({ error: r.error }) : res.json({ ok: true, ...r }));
const discord = () => require('../discord');
const approval = () => require('../discord/approval');

// Leaderboard roles again after a change that may move players in or out of the top 10 (once, 20 s after the last one)
let rolesTimer = null;
function resyncRolesSoon() {
  clearTimeout(rolesTimer);
  rolesTimer = setTimeout(() => {
    if (!require('../discord/bot').bot.ready) return; // no bot: the roles are synced at its next start
    Promise.resolve().then(() => discord().syncRoles()).catch((e) => console.warn(`[admin] Role sync skipped: ${e.message}`));
  }, 20000);
  rolesTimer.unref?.();
}

// ---------- Times ----------
router.get('/api/admin/subs', (req, res) => res.json({ subs: tools.searchSubs({ q: req.query.q, status: req.query.status, limit: req.query.limit }) }));

router.get('/api/admin/sub/:id', (req, res) => {
  const d = tools.subDetail(Number(req.params.id));
  return d ? res.json(d) : res.status(404).json({ error: 'Time not found.' });
});

router.post('/api/admin/sub/:id/edit', (req, res) => {
  const r = tools.editSub(Number(req.params.id), req.body || {}, who(req));
  if (!r.error && r.changes.length) {
    approval().refreshReviewMessage(r.sub);
    if (r.sub.status === 'approved' && r.changes.some((k) => ['time_ms', 'track_id', 'cc'].includes(k))) resyncRolesSoon();
  }
  reply(res, r.error ? r : { changes: r.changes, text: r.text });
});

router.post('/api/admin/sub/:id/approve', (req, res) => {
  let result;
  try { result = store.approveSubmission(Number(req.params.id), who(req)); } catch (e) { return res.status(400).json({ error: e.message }); }
  if (!result.changed) return res.status(409).json({ error: `This time is already ${result.sub.status}.` });
  tools.log(who(req), 'approve', `time #${result.sub.id}`, tools.describe(result.sub));
  approval().afterApproval(result);
  approval().refreshReviewMessage(result.sub);
  res.json({ ok: true, rank: result.ranking?.rank || null, kind: result.activity?.kind || null });
});

router.post('/api/admin/sub/:id/reject', (req, res) => {
  const reason = String(req.body?.reason || '').trim().slice(0, 500) || null;
  const r = store.rejectSubmission(Number(req.params.id), who(req), reason);
  if (!r.changed) return res.status(409).json({ error: 'Only a pending time can be rejected.' });
  tools.log(who(req), 'reject', `time #${r.sub.id}`, `${tools.describe(r.sub)}${reason ? ` · ${reason}` : ''}`);
  approval().afterRejection(r.sub);
  approval().refreshReviewMessage(r.sub);
  res.json({ ok: true });
});

router.post('/api/admin/sub/:id/unapprove', async (req, res) => {
  const r = tools.unapproveSub(Number(req.params.id), who(req));
  if (r.error) return reply(res, r);
  // back in the moderators' channel with its buttons (a new message if it never had one, e.g. imported records)
  const updated = await approval().refreshReviewMessage(r.sub);
  if (!updated) discord().notifySubmission?.(r.sub)?.catch?.(() => {});
  if (r.was === 'approved') resyncRolesSoon();
  res.json({ ok: true });
});

router.post('/api/admin/sub/:id/delete', async (req, res) => {
  const r = tools.deleteSub(Number(req.params.id), who(req));
  if (r.error) return reply(res, r);
  approval().deleteReviewMessage(r.sub);
  if (r.sub.status === 'approved') resyncRolesSoon();
  res.json({ ok: true });
});

// Announces an approved time again on the records channel (when the first announcement did not go out)
router.post('/api/admin/sub/:id/announce', async (req, res) => {
  const webhook = require('../integrations/webhook');
  if (!webhook.isEnabled()) return res.status(400).json({ error: 'DISCORD_RECORDS_WEBHOOK_URL is not set in .env.' });
  const sub = store.getSubmission(Number(req.params.id));
  if (!sub || sub.status !== 'approved') return res.status(400).json({ error: 'Only an approved time can be announced.' });
  // the leaderboard as it was without this time (the player's other times included)
  const board = store.db.prepare(`SELECT p.id, p.name, p.country, p.discord_id, MIN(s.time_ms) AS time_ms
    FROM submissions s JOIN players p ON p.id = s.player_id
    WHERE s.status = 'approved' AND s.track_id = ? AND s.cc = ? AND s.id != ? GROUP BY p.id`).all(sub.track_id, sub.cc, sub.id);
  const ranking = store.rankingChange(board, sub.player_id, sub.time_ms);
  const a = store.db.prepare(`SELECT a.*, pp.name AS prev_name, pp.country AS prev_country FROM activity a
    LEFT JOIN players pp ON pp.id = a.prev_player_id WHERE a.sub_id = ?`).get(sub.id);
  const player = store.db.prepare('SELECT country FROM players WHERE id = ?').get(sub.player_id);
  const country = player?.country || sub.country;
  const region = store.db.prepare('SELECT region FROM country_regions WHERE code = ?').get(country)?.region || 'other';
  const activity = a ? { ...a, tied: Boolean(a.tied), player_id: sub.player_id, country, region } : null;
  if (!ranking && !webhook.LOCAL[activity?.kind]) {
    return res.status(400).json({ error: 'This time is not in the top 10, nor a national or regional record: there is nothing to announce.' });
  }
  await webhook.announceRecord(sub, ranking, { activity });
  const last = webhook.history()[0];
  tools.log(who(req), 'announce', `time #${sub.id}`, `${tools.describe(sub)}${last && !last.ok ? ` · failed: ${last.error}` : ''}`);
  if (last && last.subId === sub.id && !last.ok) return res.status(502).json({ error: `Discord refused the message: ${last.error}` });
  res.json({ ok: true });
});

// ---------- Players ----------
router.get('/api/admin/players', (req, res) => res.json({ players: tools.searchPlayersAdmin(req.query.q) }));
router.get('/api/admin/player/:id', (req, res) => {
  const d = tools.playerDetail(Number(req.params.id));
  return d ? res.json(d) : res.status(404).json({ error: 'Player not found.' });
});
router.post('/api/admin/player/:id/rename', (req, res) => reply(res, tools.renamePlayer(Number(req.params.id), req.body?.name, who(req))));
router.post('/api/admin/player/:id/country', (req, res) => {
  const r = tools.setPlayerCountry(Number(req.params.id), req.body?.country, who(req));
  if (!r.error) resyncRolesSoon();
  reply(res, r);
});
router.post('/api/admin/player/:id/discord', (req, res) => {
  const r = tools.setPlayerDiscord(Number(req.params.id), req.body?.discord_id || null, who(req));
  if (!r.error) [r.old, r.player.discord_id].filter(Boolean).forEach((d) => discord().syncMember(d));
  reply(res, r.error ? r : {});
});
router.post('/api/admin/player/:id/merge', (req, res) => {
  const target = String(req.body?.into || '').trim();
  const into = /^#?\d+$/.test(target) ? Number(target.replace('#', ''))
    : store.db.prepare('SELECT id FROM players WHERE name = ?').get(target)?.id;
  if (!into) return res.status(400).json({ error: `No player "${target}".` });
  const r = tools.mergePlayers(Number(req.params.id), into, who(req));
  if (!r.error) { r.discordIds.forEach((d) => discord().syncMember(d)); resyncRolesSoon(); }
  reply(res, r.error ? r : { into, moved: r.moved });
});
router.post('/api/admin/player/:id/delete', (req, res) => {
  const p = store.db.prepare('SELECT name, discord_id FROM players WHERE id = ?').get(Number(req.params.id));
  if (!p) return res.status(404).json({ error: 'Player not found.' });
  if (String(req.body?.confirm || '').trim().toLowerCase() !== p.name.toLowerCase()) return res.status(400).json({ error: `Type "${p.name}" to confirm.` });
  const r = tools.deletePlayer(Number(req.params.id), who(req));
  if (!r.error) {
    if (p.discord_id) discord().syncMember(p.discord_id);
    r.messages.forEach((m) => approval().deleteReviewMessage({ discord_message_id: m }));
    resyncRolesSoon();
  }
  reply(res, r.error ? r : { deleted: r.deleted });
});
// Badge given by hand (a role kept by the sync, its badge shows on the site): needs a linked Discord account
const BADGE_KEYS = ['wr', 'formerWr', 'top10', 'rr', 'nr', 'totw', 'progress', 'boc'];
router.post('/api/admin/player/:id/badge', (req, res) => {
  const p = store.db.prepare('SELECT id, name, discord_id FROM players WHERE id = ?').get(Number(req.params.id));
  if (!p) return res.status(404).json({ error: 'Player not found.' });
  if (!p.discord_id) return res.status(400).json({ error: 'Link a Discord account to this player first: badges given by hand follow the Discord account.' });
  const key = String(req.body?.badge || '');
  if (!BADGE_KEYS.includes(key)) return res.status(400).json({ error: 'Unknown badge.' });
  const on = Boolean(req.body?.on);
  if (on) store.addManualRole(p.discord_id, key, who(req)); else store.removeManualRole(p.discord_id, key);
  tools.log(who(req), 'badge', `player #${p.id}`, `${p.name}: ${key} ${on ? 'given' : 'removed'}`);
  discord().syncMember(p.discord_id);
  res.json({ ok: true });
});

// ---------- Bot and announcements ----------
router.get('/api/admin/bot', (req, res) => {
  const { bot, ROLE_IDS } = require('../discord/bot');
  const webhook = require('../integrations/webhook');
  const social = require('../integrations/social');
  const { IMPORT_GAMES } = require('../integrations/mkwrs');
  const imported = store.db.prepare(`SELECT COUNT(*) AS n, MAX(reviewed_at) AS newest FROM submissions
    WHERE reviewed_by = 'mkwrs.com import' AND status = 'approved'`).get();
  const lastImport = store.kvGet('mkwrs_last_import');
  res.json({
    bot: { ready: Boolean(bot.ready), tag: bot.client?.user?.tag || null, membersIntent: Boolean(bot.membersIntent),
      roles: Object.values(ROLE_IDS).filter(Boolean).length, rolesSyncedAt: Number(store.kvGet('roles_synced_at')) || null },
    webhook: { enabled: webhook.isEnabled(), history: webhook.history() },
    social: { x: social.xEnabled(), reddit: social.redditEnabled(), subreddit: social.REDDIT_SUBREDDIT, maxRank: social.MAX_RANK, history: social.history() },
    mkwrs: { imported: imported.n, newest: imported.newest, last: lastImport ? JSON.parse(lastImport) : null,
      games: IMPORT_GAMES.map((id) => GAME_BY_ID[id].short), running: wrImport.running, dryRun: wrImport.dryRun },
  });
});
router.post('/api/admin/bot/test-webhook', async (req, res) => {
  try {
    await require('../integrations/webhook').sendTest();
    tools.log(who(req), 'webhook', 'records channel', 'test message sent');
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
router.post('/api/admin/bot/sync-roles', async (req, res) => {
  try {
    const r = await discord().syncRoles();
    tools.log(who(req), 'roles', 'Discord', r?.summary || 'sync');
    res.json({ ok: true, summary: r?.summary || '' });
  } catch (e) { res.status(400).json({ error: `Role sync failed: ${e.message}` }); }
});
// World records of every game: in the background (20 s between two pages of mkwrs.com), the page follows the progress
let wrImport = { running: false, dryRun: false, lines: [], result: null, error: null, startedAt: null };
router.get('/api/admin/bot/import-wrs', (req, res) => res.json(wrImport));
router.post('/api/admin/bot/import-wrs', (req, res) => {
  if (wrImport.running) return res.status(409).json({ error: 'A check or an import is already running.' });
  const dryRun = Boolean(req.body?.dryRun);
  const by = who(req);
  const st = { running: true, dryRun, lines: [], result: null, error: null, startedAt: new Date().toISOString() };
  wrImport = st;
  (async () => {
    const r = await require('../integrations/mkwrs').importWorldRecords({ dryRun, announce: !dryRun, log: (l) => st.lines.push(l) });
    st.result = r;
    if (!dryRun) {
      store.kvSet('mkwrs_last_import', JSON.stringify({ at: new Date().toISOString(), by, ...r }));
      tools.log(by, 'import', 'mkwrs.com', `${r.added} record(s) added, ${r.skipped} already present${r.failed.length ? `, not read: ${r.failed.join(', ')}` : ''}`);
      if (r.added) resyncRolesSoon();
    }
  })().catch((e) => { st.error = `Import failed: ${e.message}`; console.error('[admin] World record import failed:', e.message); })
    .finally(() => { st.running = false; });
  res.json({ ok: true, ...st });
});

// ---------- Moderation ----------
router.get('/api/admin/moderation', (req, res) => res.json({ ...tools.moderation(), links: linkCheck.public() }));
router.get('/api/admin/log', (req, res) => res.json({ log: tools.logList(Math.min(500, Number(req.query.limit) || 200)) }));

// Dead proof links: checked in the background (a few at a time), the page follows the progress
const linkCheck = {
  state: { running: false, done: 0, total: 0, dead: [], skipped: 0, startedAt: null, finishedAt: null },
  public() { return this.state; },
};
async function probe(url) {
  const ctl = AbortSignal.timeout(10000);
  const headers = { 'User-Agent': 'Mozilla/5.0 (compatible; proof-link-check)' };
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\.|^m\./, ''); } catch { return 'invalid link'; }
  if (/^(x|twitter)\.com$/.test(host)) return null; // X hides everything from robots: cannot be checked
  try {
    if (/youtube\.com$|youtu\.be$/.test(host)) {
      // removed or private videos: the oEmbed answer says it (the video page itself always answers 200)
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: ctl, headers });
      return [400, 401, 403, 404].includes(r.status) ? `YouTube: video unavailable (${r.status})` : null;
    }
    let r = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ctl, headers });
    if (r.status === 405 || r.status === 403) r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(10000), headers });
    return [404, 410].includes(r.status) ? `HTTP ${r.status}` : null;
  } catch (e) {
    return e.name === 'TimeoutError' ? null : `unreachable (${e.cause?.code || e.message})`;
  }
}
router.post('/api/admin/moderation/check-links', (req, res) => {
  if (linkCheck.state.running) return res.json({ ok: true, ...linkCheck.state });
  const links = tools.proofLinks();
  const st = { running: true, done: 0, total: links.length, dead: [], skipped: 0, startedAt: new Date().toISOString(), finishedAt: null };
  linkCheck.state = st;
  tools.log(who(req), 'check', 'proof links', `${links.length} link(s) checked`);
  (async () => {
    let i = 0;
    const worker = async () => {
      while (i < links.length) {
        const l = links[i++];
        const why = await probe(l.proof_url);
        if (why) st.dead.push({ ...l, why });
        st.done++;
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    st.running = false; st.finishedAt = new Date().toISOString();
  })().catch((e) => { st.running = false; console.error('[admin] Link check failed:', e.message); });
  res.json({ ok: true, ...st });
});

// ---------- Growth: Discord server and site visitors ----------
const period = (req) => [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
router.get('/api/admin/discord', (req, res) => {
  const growth = require('../discord/growth');
  growth.flush(); // the counts of the last minute too
  res.json({ ready: Boolean(require('../discord/bot').bot.ready), ...require('../modules/discordStats').stats(period(req), growth.names()) });
});
router.post('/api/admin/discord/report', async (req, res) => {
  try {
    const sent = await require('../discord/growth').weeklyReport({ force: true });
    if (!sent) return res.status(400).json({ error: 'The bot is not connected, or there is no staff channel (DISCORD_STAFF_CHANNEL_ID).' });
    tools.log(who(req), 'report', 'staff channel', 'week report sent by hand');
    res.json({ ok: true });
  } catch (e) { res.status(502).json({ error: e.message }); }
});
router.get('/api/admin/visitors', (req, res) => res.json(require('../modules/analytics').stats(period(req))));

// ---------- Server ----------
function backups() {
  try {
    return fs.readdirSync(BACKUP_DIR).filter((n) => /^leaderboard_.*\.db$/.test(n)).map((n) => {
      const st = fs.statSync(path.join(BACKUP_DIR, n));
      return { name: n, size: st.size, at: st.mtime.toISOString() };
    }).sort((a, b) => b.at.localeCompare(a.at));
  } catch { return null; }
}
router.get('/api/admin/server', (req, res) => {
  const orphans = tools.orphanFiles();
  res.json({
    backupDir: BACKUP_DIR,
    backups: backups(),
    errors: require('../ops/errorLog').list(200),
    orphans: { count: orphans.length, bytes: orphans.reduce((a, f) => a + f.size, 0), list: orphans.slice(0, 20) },
    rejected: tools.rejectedStats(),
    retentionDays: require('../config/legal').rejectedRetentionDays,
  });
});
// A backup made now (same as the update script: SQLite online backup), downloaded and not kept
router.get('/api/admin/backup/new', async (req, res) => {
  const tmp = path.join(require('os').tmpdir(), `leaderboard_${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  try {
    await store.db.backup(tmp);
    tools.log(who(req), 'backup', 'database', 'fresh backup downloaded');
    res.download(tmp, path.basename(tmp), () => fs.rm(tmp, { force: true }, () => {}));
  } catch (e) {
    fs.rm(tmp, { force: true }, () => {});
    res.status(500).json({ error: `Backup failed: ${e.message}` });
  }
});
router.get('/api/admin/backup/file/:name', (req, res) => {
  const name = path.basename(req.params.name);
  if (!/^leaderboard_.*\.db$/.test(name) || !fs.existsSync(path.join(BACKUP_DIR, name))) return res.status(404).json({ error: 'Backup not found.' });
  tools.log(who(req), 'backup', 'database', `${name} downloaded`);
  res.download(path.join(BACKUP_DIR, name), name);
});
router.post('/api/admin/errors/clear', (req, res) => {
  require('../ops/errorLog').clear();
  tools.log(who(req), 'cleanup', 'error log', 'cleared');
  res.json({ ok: true });
});
router.post('/api/admin/cleanup/orphans', (req, res) => res.json({ ok: true, ...tools.deleteOrphans(who(req)) }));
router.post('/api/admin/cleanup/rejected', (req, res) => res.json({ ok: true, ...tools.purgeRejectedOlder(req.body?.days, who(req)) }));

module.exports = router;
