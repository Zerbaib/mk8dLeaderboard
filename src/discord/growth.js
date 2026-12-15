// The bot counts what happens on the Discord server (src/modules/discordStats.js): messages (who, which channel,
// when: never their content), joins and leaves, voice time, member / online / boost counts every hour.
// Every Monday it posts a report of the week in the staff channel (DISCORD_WEEKLY_REPORT=off to stop it).
const { Events } = require('discord.js');
const stats = require('../modules/discordStats');
const store = require('../db');
const E = require('./embeds');
const { PUBLIC_URL } = require('./bot');

let client = null;
let guildId = null;
const inVoice = new Map(); // userId -> since (ms)

function names() {
  const guild = client?.guilds.cache.get(guildId);
  return {
    channel: (id) => guild?.channels.cache.get(id)?.name || client?.channels.cache.get(id)?.name || id,
    member: (id) => guild?.members.cache.get(id)?.displayName || client?.users.cache.get(id)?.username || id,
  };
}

async function snapshot() {
  try {
    const g = await client.guilds.fetch({ guild: guildId, withCounts: true, force: true });
    stats.snapshot({ members: g.approximateMemberCount ?? g.memberCount, online: g.approximatePresenceCount ?? null, boosts: g.premiumSubscriptionCount ?? null });
  } catch (e) { console.warn('[discord-stats] Snapshot failed:', e.message); }
}

// Voice time: counted when someone leaves a channel, and every minute for those still in one
function voiceTick(userId, now = Date.now()) {
  const since = inVoice.get(userId);
  if (!since) return;
  const min = Math.floor((now - since) / 60000);
  if (min > 0) { stats.voice(userId, min, now); inVoice.set(userId, since + min * 60000); }
}

function init({ client: c, getGuild }) {
  client = c;
  getGuild().then(async (guild) => {
    guildId = guild.id;
    await snapshot();
    // members already there (their join date): new members are then followed from their arrival
    if (require('./bot').bot.membersIntent) {
      try { stats.knownMembers([...(await require('./roles').fetchAllMembers(guild)).values()].filter((m) => !m.user.bot)); } catch (e) { console.warn('[discord-stats] Members not read:', e.message); }
    }
    // people already in voice when the bot starts
    guild.voiceStates.cache.forEach((v) => { if (v.channelId && v.channelId !== guild.afkChannelId && !v.member?.user.bot) inVoice.set(v.id, Date.now()); });
  }).catch((e) => console.warn('[discord-stats] No server:', e.message));

  client.on(Events.MessageCreate, (msg) => {
    if (!msg.guildId || msg.guildId !== guildId || msg.author?.bot || msg.system || msg.webhookId) return;
    const channel = msg.channel?.isThread?.() ? msg.channel.parentId : msg.channelId;
    stats.message(msg.author.id, channel || msg.channelId, msg.createdTimestamp);
  });
  client.on(Events.GuildMemberAdd, (m) => { if (m.guild.id === guildId && !m.user.bot) stats.join(m.id, m.joinedAt || new Date()); });
  client.on(Events.GuildMemberRemove, (m) => { if (m.guild.id === guildId && !m.user?.bot) stats.leave(m.id); });
  client.on(Events.VoiceStateUpdate, (before, after) => {
    if ((after.guild?.id || before.guild?.id) !== guildId || after.member?.user.bot) return;
    const afk = after.guild.afkChannelId;
    const was = before.channelId && before.channelId !== afk;
    const is = after.channelId && after.channelId !== afk;
    if (was && !is) { voiceTick(after.id); inVoice.delete(after.id); }
    if (!was && is) inVoice.set(after.id, Date.now());
  });

  setInterval(() => { inVoice.forEach((_, id) => voiceTick(id)); stats.flush(); }, 60 * 1000).unref();
  setInterval(snapshot, 60 * 60 * 1000).unref();
  setInterval(() => { try { stats.purge(); } catch { /* next day */ } weeklyReport().catch((e) => console.error('[discord-stats] Weekly report:', e.message)); }, 60 * 60 * 1000).unref();
  setTimeout(() => weeklyReport().catch(() => {}), 2 * 60 * 1000).unref();
}

// ---------- Weekly report (staff channel, Monday from 08:00 UTC) ----------
const pct = (a, b) => (b ? `${a >= b ? '+' : '−'}${Math.abs(Math.round(((a - b) / b) * 100))}%` : '');
const nf = (n) => Number(n || 0).toLocaleString('en-US');
const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`);

function reportEmbed() {
  const s = stats.stats(7, names());
  const delta = s.now.members !== null && s.now.members7 !== null ? s.now.members - s.now.members7 : null;
  const fields = [
    { name: '👥 Members', value: `**${nf(s.now.members)}**${delta !== null ? ` (${delta >= 0 ? '+' : ''}${delta})` : ''}\n+${nf(s.totals.joins)} joined · −${nf(s.totals.leaves)} left`, inline: true },
    { name: '💬 Messages', value: `**${nf(s.totals.messages)}** ${pct(s.totals.messages, s.previous.messages) ? `(${pct(s.totals.messages, s.previous.messages)} vs last week)` : ''}`, inline: true },
    { name: '🙋 Active members', value: `**${nf(s.wau)}** wrote this week ${pct(s.wau, s.previous.active) ? `(${pct(s.wau, s.previous.active)})` : ''}\n${s.dauAvg.toFixed(1)} per day on average`, inline: true },
  ];
  if (s.totals.voice) fields.push({ name: '🎙️ Voice', value: fmtMin(s.totals.voice), inline: true });
  if (s.retention.joined) {
    fields.push({ name: '🆕 New members', value: `${s.retention.wrote}/${s.retention.joined} wrote a message · ${s.retention.joined - s.retention.stayed} already left`, inline: true });
  }
  if (s.channels.length) fields.push({ name: '📈 Busiest channels', value: s.channels.slice(0, 3).map((c, i) => `${i + 1}. <#${c.channel_id}> — ${nf(c.messages)}`).join('\n') });
  if (s.inviters.length) fields.push({ name: '🤝 Brought the most members', value: s.inviters.slice(0, 3).map((r) => `<@${r.inviter_id}> — ${r.n}`).join('\n') });
  try {
    const site = require('../modules/analytics').summary(7);
    fields.push({ name: '🌐 Website', value: `**${nf(site.visitors)}** visitors ${pct(site.visitors, site.prevVisitors) ? `(${pct(site.visitors, site.prevVisitors)})` : ''} · ${nf(site.pageviews)} pages viewed\n`
      + `${fmtMin(Math.round(site.avgSession / 60000))} per visit on average · ${nf(site.submits)} time(s) submitted` });
  } catch { /* no site statistics */ }
  return E.card({
    title: '📊 Week report',
    color: E.COLORS.info,
    description: `The last 7 days on the server${PUBLIC_URL ? ` and on [the site](${PUBLIC_URL})` : ''}. Details on the admin page.`,
    fields,
    timestamp: true,
  });
}

async function weeklyReport({ force = false } = {}) {
  if (!client?.isReady() || !guildId) return false;
  if (!force && String(process.env.DISCORD_WEEKLY_REPORT || 'on').toLowerCase() === 'off') return false;
  const now = new Date();
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)));
  const week = monday.toISOString().slice(0, 10);
  if (!force && (now.getUTCDay() !== 1 || now.getUTCHours() < 8 || store.kvGet('dstat_report_week') === week)) return false;
  stats.flush();
  const channel = await require('./staff').staffChannel(client, async () => client.guilds.fetch(guildId));
  if (!channel) return false;
  await channel.send({ ...E.toMessage(reportEmbed()), allowedMentions: { parse: [] } });
  if (!force) store.kvSet('dstat_report_week', week);
  return true;
}

module.exports = { init, names, weeklyReport, flush: () => stats.flush() };
