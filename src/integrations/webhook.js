// Announces new records and top 10 times on a Discord webhook (DISCORD_RECORDS_WEBHOOK_URL)
const store = require('../db');
const { COUNTRY_BY_CODE, REGION_BY_ID } = require('../game/countries');
const E = require('../discord/embeds');
const { trackPath, gameName } = require('../game/tracks');

const WEBHOOK_URL = process.env.DISCORD_RECORDS_WEBHOOK_URL;
const SITE_NAME = process.env.SITE_NAME || 'MK8DX Times';
const { PUBLIC_URL } = require('../config/env');
const IS_PUBLIC = /^https:\/\//.test(PUBLIC_URL);

const flag = (code) => (code && code.length === 2
  ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const sec = (ms) => (ms / 1000).toFixed(3);

// Regional (rr) and national (nr) records: announced even outside the top 10
const LOCAL = {
  rr: { label: 'regional record', color: 0xa970ff, icon: () => '🌍', where: (a) => REGION_BY_ID[a.region]?.name || a.region },
  nr: { label: 'national record', color: 0x2d8cff, icon: (a) => flag(a.country) || '🏳️', where: (a) => COUNTRY_BY_CODE[a.country]?.name || a.country },
};

// ranking: see rankingChange() in db.js (null outside the top 10); activity: see recordApproval() in db/activity.js
function buildPayload(sub, ranking, { test = false, activity = null } = {}) {
  const local = !(ranking && ranking.rank === 1) && activity && LOCAL[activity.kind];
  const { rank, previousRank, total, recordMs, previousRecord, passed = [], tiedWith = [] } = ranking || {};
  const track = store.TRACK_BY_ID[sub.track_id];
  const trackName = track ? track.name : sub.track_id;
  const time = store.formatTime(sub.time_ms);
  const isRecord = rank === 1;
  const tied = tiedWith.length > 0;
  const who = (e) => `${flag(e.country)} ${e.name}`;

  const fields = [
    { name: 'Player', value: who({ country: sub.country, name: sub.player_name }), inline: true },
    { name: 'Time', value: `**${time}**`, inline: true },
  ];
  if (ranking) fields.push({ name: 'Rank', value: `${rank <= 3 ? `${E.medal(rank)} ` : ''}**#${rank}**${tied ? ' (tied)' : ''} / ${total}`, inline: true });
  if (local) {
    const prev = { name: activity.prev_name, country: activity.prev_country };
    const own = activity.prev_player_id === activity.player_id
      || (activity.prev_name || '').toLowerCase() === sub.player_name.toLowerCase();
    fields.push({
      name: activity.tied ? 'Tied with' : `Previous ${local.label}`,
      value: activity.tied
        ? `${who(prev)} — ${store.formatTime(activity.prev_ms)}`
        : `${who(prev)} — ${store.formatTime(activity.prev_ms)} (−${sec(activity.prev_ms - sub.time_ms)} s${own ? ', own record improved' : ''})`,
    });
  }
  if (!ranking) { /* outside the top 10: only the local record */ } else if (isRecord) {
    if (previousRecord) {
      const samePlayer = previousRecord.name.toLowerCase() === sub.player_name.toLowerCase();
      fields.push({
        name: tied ? 'Tied with' : 'Previous record',
        value: tied
          ? tiedWith.map((e) => `${who(e)} — ${store.formatTime(e.time_ms)}`).join('\n')
          : `${who(previousRecord)} — ${store.formatTime(previousRecord.time_ms)} (−${sec(previousRecord.time_ms - sub.time_ms)} s${samePlayer ? ', own record improved' : ''})`,
      });
    } else {
      fields.push({ name: 'Previous record', value: 'None — first time on this track!' });
    }
  } else {
    fields.push({ name: 'Gap to the record', value: `+${sec(sub.time_ms - recordMs)} s`, inline: true });
    fields.push({ name: 'Progress', value: previousRank ? `#${previousRank} → #${rank}` : 'New entry', inline: true });
    if (tied) fields.push({ name: 'Tied with', value: tiedWith.map(who).join(', ') });
  }
  if (passed.length && !(isRecord && !tied && passed.length === 1 && passed[0].oldRank === 1)) {
    // Blue shell for the overtaken leader, red shell for the other top 10 players who fall
    const list = passed.slice(0, 5).map((e) => `${E.em(e.oldRank === 1 ? 'blueShell' : 'redShell')} ${who(e)} (#${e.oldRank} → #${e.newRank})`);
    if (passed.length > 5) list.push(`and ${passed.length - 5} more`);
    fields.push({ name: 'Overtook', value: list.join('\n') });
  }
  const proof = sub.proof_url || (sub.proof_file && PUBLIC_URL ? `${PUBLIC_URL}/uploads/${sub.proof_file}` : null);
  if (proof) fields.push({ name: 'Proof', value: proof });

  // Custom emojis do not show in embed titles: the title is a big markdown heading at the top of the description
  const leaderHit = isRecord && !tied && previousRecord && previousRecord.name.toLowerCase() !== sub.player_name.toLowerCase();
  let icon; let heading;
  if (local) {
    const what = `${activity.tied ? `${local.label[0].toUpperCase()}${local.label.slice(1)} tied` : `New ${local.label}`}`;
    icon = local.icon(activity); heading = `${what} · ${local.where(activity)}`;
  } else if (isRecord && tied) { icon = `🤝 ${E.medal(1)}`; heading = 'Record tied'; }
  else if (isRecord) { icon = leaderHit ? E.em('blueShell') : E.medal(1); heading = 'New record'; }
  else { icon = rank <= 3 ? E.medal(rank) : '🔥'; heading = `New top ${store.TOP} time — #${rank}`; }
  // Plain title kept for the notifications and the logs (where the emojis cannot show)
  const title = `${test ? '[TEST] ' : ''}${local ? heading.replace(/ · .*/, '') : isRecord ? (tied ? 'Record tied' : 'New record') : `New top ${store.TOP} time — #${rank}`} — ${trackName} ${sub.cc}cc (${gameName(sub.track_id)})`;
  const url = PUBLIC_URL ? `${PUBLIC_URL}${trackPath(sub.track_id, sub.cc)}` : null;
  const description = `## ${icon} ${test ? '[TEST] ' : ''}${heading} ${E.cc(sub.cc)}\n`
    + `### ${url ? `[${trackName}](${url})` : trackName}`
    + (leaderHit ? `\n${E.em('blueShell')} **${sub.player_name}** takes first place from **${previousRecord.name}**!` : '');
  const embed = {
    description,
    color: local ? local.color : isRecord ? (tied ? 0x2d8cff : 0xffc928) : 0xff8a00,
    fields,
    footer: { text: `${gameName(sub.track_id)} • ${track ? track.cup : ''} • ${COUNTRY_BY_CODE[sub.country]?.name || sub.country}` },
    timestamp: new Date().toISOString(),
  };
  if (IS_PUBLIC) {
    // Track image as thumbnail (logo without one), share image of the time as the big image
    embed.thumbnail = { url: E.trackImage(sub.track_id) || `${PUBLIC_URL}/logo.png` };
    const image = sub.id && !test ? E.shareImage(sub.id) : null;
    if (image) embed.image = { url: image };
  }

  return {
    username: SITE_NAME,
    ...(IS_PUBLIC ? { avatar_url: `${PUBLIC_URL}/logo.png` } : {}),
    embeds: [embed],
    logTitle: title,
    allowed_mentions: { parse: [] }, // player names can never ping anyone
  };
}

// Last messages sent (or failed), kept in the database for the admin page
const LOG_KEY = 'webhook_log';
function remember(entry) {
  try {
    const list = JSON.parse(store.kvGet(LOG_KEY) || '[]');
    list.unshift({ at: new Date().toISOString(), ...entry });
    store.kvSet(LOG_KEY, JSON.stringify(list.slice(0, 30)));
  } catch { /* never blocks an announcement */ }
}
function history() {
  try { return JSON.parse(store.kvGet(LOG_KEY) || '[]'); } catch { return []; }
}

// Messages are sent one by one, 2 s apart, to stay under Discord's webhook rate limit
const queue = [];
let running = false;

async function post(payload) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(WEBHOOK_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, logTitle: undefined }),
    });
    if (res.ok) return;
    if (res.status === 429) {
      const body = await res.json().catch(() => ({}));
      await sleep(Math.ceil((body.retry_after || 2) * 1000));
      continue;
    }
    throw new Error(`HTTP ${res.status}`);
  }
}

async function drain() {
  if (running) return;
  running = true;
  while (queue.length) {
    const { payload, resolve, subId } = queue.shift();
    const title = payload.logTitle || payload.embeds[0].title;
    try {
      await post(payload);
      console.log(`[webhook] Announced: ${title}`);
      remember({ subId, title, ok: true });
    } catch (e) {
      console.error('[webhook] Could not announce record:', e.message);
      remember({ subId, title, ok: false, error: e.message });
    }
    resolve();
    if (queue.length) await sleep(2000);
  }
  running = false;
}

// Announces a time that enters the top 10 (ranking from db.rankingChange), or a regional / national record
// (options.activity from recordApproval) even outside the top 10.
// Returns a promise resolved once the message has been sent (or failed).
function announceRecord(sub, ranking, options = {}) {
  if (!WEBHOOK_URL || !(ranking || LOCAL[options.activity?.kind])) return Promise.resolve();
  return new Promise((resolve) => {
    let payload;
    try { payload = buildPayload(sub, ranking, options); } catch (e) {
      console.error('[webhook] Could not build the announcement:', e.message);
      remember({ subId: sub.id, title: `#${sub.id}`, ok: false, error: `Message not built: ${e.message}` });
      resolve(); return;
    }
    queue.push({ payload, resolve, subId: sub.id });
    drain();
  });
}

// Sends a test message; throws with the reason if it fails
async function sendTest() {
  if (!WEBHOOK_URL) throw new Error('DISCORD_RECORDS_WEBHOOK_URL is not set in .env');
  try {
    await post({
      username: SITE_NAME,
      ...(IS_PUBLIC ? { avatar_url: `${PUBLIC_URL}/logo.png` } : {}),
      embeds: [{ title: '✅ Records webhook connected', description: 'New records will be announced in this channel.', color: 0x2ecc71 }],
    });
  } catch (e) { remember({ title: 'Test message', ok: false, error: e.message }); throw e; }
  remember({ title: 'Test message', ok: true });
}

module.exports = { announceRecord, buildPayload, sendTest, history, LOCAL, isEnabled: () => Boolean(WEBHOOK_URL) };
