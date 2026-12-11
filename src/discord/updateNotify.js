// Posts the result of each server/site update (scripts/update.sh) in the staff channel of the Discord server.
// The update restarts the site, so the result is not sent by the script: the bot reads the log every 30 s
// and posts each finished run once (the last posted run is kept in the database).
const store = require('../db');
const updateLog = require('../ops/updateLog');
const E = require('./embeds');

const KEY = 'update_notified';
const STAFF_CHANNEL_ID = process.env.DISCORD_STAFF_CHANNEL_ID || '';
const MAX_AGE = 6 * 60 * 60 * 1000; // on the very first check, older runs are not posted
const MODE_LABEL = { cron: 'Nightly (cron)', manuel: 'By hand (SSH)', admin: 'Admin page' };

let client = null;
let getGuild = null;
let warned = false;
let failedFor = null; // run whose posting error was already logged

// Staff channel: DISCORD_STAFF_CHANNEL_ID, or the "Community updates" channel of a Community server
async function staffChannel() {
  if (STAFF_CHANNEL_ID) return client.channels.fetch(STAFF_CHANNEL_ID);
  const guild = await getGuild();
  const id = guild.publicUpdatesChannelId;
  return id ? guild.channels.fetch(id) : null;
}

const dur = (s) => (s === null || s === undefined ? '—' : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
const list = (items, max, fmt) => {
  const shown = items.slice(0, max).map(fmt);
  if (items.length > max) shown.push(`*…and ${items.length - max} more*`);
  return shown.join('\n');
};

function buildMessage(run, lines) {
  const changed = run.commits.length > 0 || run.packages.length > 0;
  let title; let color;
  if (run.status === 'failed') { title = '❌ Update failed'; color = E.COLORS.error; }
  else if (run.status === 'warning') { title = '⚠️ Update done with warnings'; color = E.COLORS.warn; }
  else if (changed) { title = '🔄 Update installed'; color = E.COLORS.success; }
  else { title = '✅ Update check: nothing new'; color = E.COLORS.info; }

  const parts = [];
  parts.push(`**🌐 Website**\n${run.commits.length
    ? `${run.commits.length} new commit${run.commits.length > 1 ? 's' : ''}${run.version ? `, now on \`${run.version}\`` : ''}:\n${list(run.commits, 10, (c) => `\`${c.hash}\` ${c.subject}`)}`
    : `Already up to date${run.version ? ` (\`${run.version}\`)` : ''}`}`);
  parts.push(`**📦 Server packages**\n${run.packages.length
    ? `${run.packages.length} updated: ${list(run.packages, 40, (p) => `\`${p}\``).replace(/\n(?!\*)/g, ', ')}`
    : 'Already up to date'}`);
  if (run.fails.length) parts.push(`**❌ Errors**\n${list(run.fails, 8, (t) => `• ${t}`)}`);
  if (run.warnings.length) parts.push(`**⚠️ Warnings**\n${list(run.warnings, 8, (t) => `• ${t}`)}`);

  const fields = [
    { name: 'Started by', value: MODE_LABEL[run.mode] || 'Unknown', inline: true },
    { name: 'Duration', value: dur(run.duration), inline: true },
  ];
  if (run.status === 'failed') {
    const tail = lines.slice(-12).map((l) => l.replace(/^\[\d{4}-\d\d-\d\d (\d\d:\d\d:\d\d)\]/, '$1')).join('\n');
    fields.push({ name: 'Last log lines', value: `\`\`\`\n${tail.slice(-1000).replace(/```/g, "'''")}\n\`\`\`` });
  }
  return E.toMessage(E.card({
    title,
    description: parts.join('\n\n'),
    color,
    url: E.absolute('/admin'),
    fields,
    footer: 'Full log on the admin page',
    timestamp: new Date(run.ended || run.started),
  }));
}

async function check() {
  if (!client) return;
  const d = updateLog.latest();
  const run = d.last;
  if (!run || !run.started || run.status === 'running') return;
  const done = store.kvGet(KEY);
  if (done === run.started) return;
  if (done === null && Date.now() - new Date(run.ended || run.started).getTime() > MAX_AGE) {
    store.kvSet(KEY, run.started); // first start with this feature: old runs are not posted
    return;
  }
  let channel;
  try { channel = await staffChannel(); } catch (e) { channel = null; }
  if (!channel) {
    if (!warned) console.warn('[update] No staff channel: enable "Community" on the server (Community updates channel) or set DISCORD_STAFF_CHANNEL_ID.');
    warned = true;
    return;
  }
  try {
    await channel.send(buildMessage(run, run.lines || []));
    store.kvSet(KEY, run.started);
    console.log(`[update] Result posted in #${channel.name} (${run.status}).`);
  } catch (e) {
    if (failedFor !== run.started) console.error(`[update] Could not post the result in #${channel.name}: ${e.message}`);
    failedFor = run.started;
  }
}

function init(opts) {
  ({ client, getGuild } = opts);
  setTimeout(check, 15 * 1000).unref();
  setInterval(check, 30 * 1000).unref();
}

module.exports = { init, check, buildMessage };
