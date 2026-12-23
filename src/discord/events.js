// Discord side of the events: /event command, invite tracking, announcements, automatic draw, DMs with codes, roles
const {
  SlashCommandBuilder, PermissionFlagsBits, MessageFlags, EmbedBuilder, Events,
} = require('discord.js');
const ev = require('../modules/events');
const { ALL_TRACKS, TRACK_BY_ID } = require('../game/tracks');
const { OPEN_GAMES, GAME_BY_ID } = require('../game/games');
const E = require('./embeds');

const ANNOUNCE_CHANNEL_ID = process.env.DISCORD_ANNOUNCE_CHANNEL_ID;
const { PUBLIC_URL } = require('../config/env');
const ADMINS = String(process.env.ADMIN_DISCORD_IDS || '').split(/[\s,]+/).filter(Boolean);
const ROLE_COLORS = { track: 0xffc928, progress: 0x2ecc71, invites: 0x5865f2, countries: 0x2d8cff };

let ctx = null; // { client, getGuild, dm }
const invitesCache = new Map(); // code -> { uses, inviterId }

const unix = (sql) => Math.floor(ev.toMs(sql) / 1000);
const eventUrl = (e) => (PUBLIC_URL ? `${PUBLIC_URL}${ev.eventPath(e)}` : null);
// Images of a contest: preview image of its page, track image for a Track of the Week
const eventImage = (e) => E.pageImage(ev.eventPath(e)) || E.trackImage(e.track_id);
const eventThumb = (e) => (e.track_id ? E.trackImage(e.track_id) : null);
const canManageEvents = (i) => i.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || ADMINS.includes(i.user.id);

const EVENT_COMMAND = new SlashCommandBuilder().setName('event')
  .setDescription('Admins: community contests')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand((c) => c.setName('start').setDescription('Start a contest now')
    .addStringOption((o) => o.setName('type').setDescription('Contest').setRequired(true).addChoices(
      { name: '🏁 Track of the Week (best time on one track)', value: 'track' },
      { name: '📈 Biggest Progress (points gained)', value: 'progress' },
      { name: '🤝 Invitation Contest (invited players)', value: 'invites' },
      { name: '🌍 Battle of Countries (points gained by country)', value: 'countries' },
    ))
    .addIntegerOption((o) => o.setName('days').setDescription('Duration in days').setRequired(true).setMinValue(1).setMaxValue(90))
    .addStringOption((o) => o.setName('prize').setDescription('Prize, e.g. "20 € by PayPal"').setRequired(true).setMaxLength(200))
    .addStringOption((o) => o.setName('track').setDescription('Track (Track of the Week only)').setAutocomplete(true))
    .addIntegerOption((o) => o.setName('cc').setDescription('Engine class (Track of the Week only)').addChoices({ name: '150cc', value: 150 }, { name: '200cc', value: 200 }))
    .addStringOption((o) => o.setName('game').setDescription('Game (default: Mario Kart 8 Deluxe; a Track of the Week uses the game of its track)')
      .addChoices(...OPEN_GAMES.map((g) => ({ name: g.name, value: g.id }))))
    .addIntegerOption((o) => o.setName('winners').setDescription('Number of winners (1-3, default 1)').setMinValue(1).setMaxValue(3)))
  .addSubcommand((c) => c.setName('status').setDescription('Running contests and their leaders'))
  .addSubcommand((c) => c.setName('auto').setDescription('Automatic Track of the Week (random track and class, every week)')
    .addStringOption((o) => o.setName('mode').setDescription('Turn it on or off').setRequired(true)
      .addChoices({ name: 'On', value: 'on' }, { name: 'Off', value: 'off' })))
  .addSubcommand((c) => c.setName('poster').setDescription('Post the posters (English + French) of a Track of the Week in the staff channel again')
    .addIntegerOption((o) => o.setName('id').setDescription('Contest number').setRequired(true)))
  .addSubcommand((c) => c.setName('end').setDescription('Close the submissions of a contest now (results after the review time)')
    .addIntegerOption((o) => o.setName('id').setDescription('Contest number').setRequired(true)))
  .addSubcommand((c) => c.setName('draw').setDescription('Draw the results of a contest now (skips the review time)')
    .addIntegerOption((o) => o.setName('id').setDescription('Contest number').setRequired(true)))
  .addSubcommand((c) => c.setName('cancel').setDescription('Cancel a contest (no winner)')
    .addIntegerOption((o) => o.setName('id').setDescription('Contest number').setRequired(true)));

// ---------- Announcements ----------
async function announce(embed) {
  if (!ANNOUNCE_CHANNEL_ID) { console.warn('[events] DISCORD_ANNOUNCE_CHANNEL_ID is not set: announcement not posted.'); return; }
  try {
    const channel = await ctx.client.channels.fetch(ANNOUNCE_CHANNEL_ID);
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
  } catch (e) {
    console.error('[events] Could not post the announcement:', e.message);
  }
}

// Track of the Week posters (English + French, src/images/totwPoster.js) sent to the staff channel, ready to share.
// Returns the channel they were posted in, or throws.
async function sendPosters(e) {
  const poster = require('../images/totwPoster');
  if (!poster.enabled) throw new Error('the image library (sharp) is not installed');
  const channel = await require('./staff').staffChannel(ctx.client, ctx.getGuild).catch(() => null);
  if (!channel) throw new Error('no staff channel (set DISCORD_STAFF_CHANNEL_ID or enable "Community" on the server)');
  const files = (await poster.posters(e)).map((p) => ({ attachment: p.png, name: p.name }));
  await channel.send({
    content: `🖼️ **Posters — ${e.title}** (contest #${e.id}, English + French), ready to share.${eventUrl(e) ? `\n${eventUrl(e)}` : ''}`,
    files, allowedMentions: { parse: [] },
  });
  return channel;
}
// After the start of a Track of the Week: never blocks nor breaks the announcement
async function postersOnStart(e) {
  if (e.type !== 'track') return;
  try {
    const channel = await sendPosters(e);
    console.log(`[events] Posters of #${e.id} posted in #${channel.name}.`);
  } catch (err) {
    console.error(`[events] Could not post the posters of #${e.id}: ${err.message}`);
  }
}

const HOW_TO = {
  track: (e) => `Set your best time on **${TRACK_BY_ID[e.track_id].name}** ${E.cc(e.cc)} and submit it on the site. The fastest approved time submitted during the contest wins.`,
  progress: () => 'Submit new times and improve your records: the player who **gains the most points** during the contest wins.',
  invites: () => 'Invite your friends with **your own Discord invite link**. Each invited player who links an account on the site and gets **an approved time** counts.',
  countries: () => 'Every point gained by the players of a country counts for that country. The country that **gains the most points** wins; its **top contributor** receives the prize and all its contributors get the champion role.',
};

function startEmbed(e) {
  const embed = new EmbedBuilder()
    .setTitle(`${ev.TYPES[e.type].emoji} ${e.title}`)
    .setColor(ROLE_COLORS[e.type])
    .setDescription(`${HOW_TO[e.type](e)}\n\nFree to enter, no purchase needed. You need an account on the site linked to Discord.`)
    .addFields(
      { name: 'Game', value: GAME_BY_ID[e.game].name, inline: true },
      { name: 'Prize', value: `${E.em('coin')} ${e.prize}${e.winners_count > 1 ? ` (${e.winners_count} winners)` : ''}`, inline: true },
      { name: 'Ends', value: `<t:${unix(e.ends_at)}:F> (<t:${unix(e.ends_at)}:R>)`, inline: true },
      { name: 'Results', value: `<t:${unix(e.results_at)}:R>`, inline: true },
    )
    .setFooter({ text: `Contest #${e.id} · Rules: ${PUBLIC_URL || ''}/events/rules` });
  if (eventUrl(e)) embed.setURL(eventUrl(e));
  const image = eventImage(e);
  if (image) embed.setImage(image);
  return embed;
}

function resultsEmbed(e, result) {
  const lines = result.winners.map((w, i) => `${E.medal(i + 1)} <@${w.discord_id}> — **${w.name}** · ${w.display}`);
  let description = lines.length ? lines.join('\n') : 'No eligible participant this time.';
  if (e.type === 'countries' && result.winners.length) {
    description = `🏆 **${result.winners[0].countryWinner}** wins with ${result.top.display}!\n\nPrize for the top contributor: <@${result.winners[0].discord_id}> — **${result.winners[0].name}** (${result.winners[0].display}).`;
  }
  const embed = new EmbedBuilder()
    .setTitle(`🏆 Results — ${e.title}`)
    .setColor(ROLE_COLORS[e.type])
    .setDescription(`${description}\n\nWinners receive a private message with their unique winning code.`)
    .setFooter({ text: `Contest #${e.id}` });
  if (eventUrl(e)) embed.setURL(eventUrl(e));
  const image = eventImage(e);
  if (image) embed.setImage(image);
  return embed;
}

// ---------- Roles ----------
async function ensureRole(guild, type) {
  const name = ev.TYPES[type].role;
  await guild.roles.fetch();
  let role = guild.roles.cache.find((r) => r.name === name);
  if (!role) {
    role = await guild.roles.create({ name, colors: { primaryColor: ROLE_COLORS[type] }, hoist: true, mentionable: false, reason: 'MK8DX Times contest winners' });
    console.log(`[events] Role "${name}" created.`);
  }
  return role;
}

// Contests with a badge (Track of the Week, Biggest Progress, Battle of Countries): the badge role, kept for good
// like the badge (src/discord/roles.js). Invitation contest: its role goes to the new winners and the previous
// winners lose it.
async function giveWinnerRoles(e, discordIds) {
  if (ev.BADGE_OF_TYPE[e.type]) {
    const roles = require('./roles');
    await roles.ensureBadgeRoles();
    for (const id of discordIds) await roles.syncMember(id);
    return;
  }
  try {
    const guild = await ctx.getGuild();
    const role = await ensureRole(guild, e.type);
    for (const id of ev.previousWinnersOfType(e.type, e.id)) {
      if (discordIds.includes(id)) continue;
      const m = await guild.members.fetch(id).catch(() => null);
      if (m?.roles.cache.has(role.id)) await m.roles.remove(role, 'New contest winners').catch(() => {});
    }
    for (const id of discordIds) {
      const m = await guild.members.fetch(id).catch(() => null);
      if (m && !m.roles.cache.has(role.id)) await m.roles.add(role, `Winner of contest #${e.id}`).catch((err) => console.error('[events] Role:', err.message));
    }
  } catch (err) {
    console.error('[events] Could not give the winner roles (bot needs "Manage Roles", its role above the others):', err.message);
  }
}

// ---------- Draw ----------
async function finalize(id) {
  const result = ev.finalizeEvent(id);
  if (!result) return null;
  const e = result.event;
  await announce(resultsEmbed(e, result));
  const place = ['1st', '2nd', '3rd'];
  for (const w of result.winners) {
    const ok = await ctx.dm(w.discord_id, E.card({
      title: '🏆 Congratulations!',
      color: E.COLORS.brand,
      description: `You won the contest **${e.title}** (${e.type === 'countries' ? `top contributor of ${w.countryWinner}` : `${E.medal(w.rank)} ${place[w.rank - 1]} place`}).`,
      fields: [
        { name: 'Prize', value: `${E.em('coin')} **${e.prize}**` },
        { name: 'Your unique winning code', value: `**\`${w.code}\`**` },
        { name: 'How to get your prize', value: `Keep the code private: send it to the organizer within 30 days (reply here or contact a server admin). [Rules](${PUBLIC_URL}/events/rules)` },
      ],
      url: eventUrl(e),
      thumbnail: eventThumb(e),
      image: E.pageImage(ev.eventPath(e)),
      timestamp: true,
    }));
    if (ok) ev.markDmSent(e.id, w.rank);
    w.dmSent = ok;
  }
  const adminText = E.card({
    title: `🧾 Contest #${e.id} ended — ${e.title}`,
    color: E.COLORS.info,
    url: eventUrl(e),
    thumbnail: eventThumb(e),
    fields: [{ name: 'Prize', value: `${E.em('coin')} ${e.prize}` }],
    description: (result.winners.length
      ? result.winners.map((w) => `${E.medal(w.rank)} <@${w.discord_id}> **${w.name}** (${w.country || '—'}) · ${w.display} · code \`${w.code}\` · DM ${w.dmSent ? 'sent' : '**NOT delivered** (DMs closed)'}`).join('\n')
      : 'No eligible participant.'),
  });
  for (const admin of ADMINS) await ctx.dm(admin, adminText);
  const roleHolders = [...result.winners.map((w) => w.discord_id), ...result.honour.map((h) => h.discord_id)].filter(Boolean);
  await giveWinnerRoles(e, [...new Set(roleHolders)]);
  console.log(`[events] Contest #${e.id} drawn: ${result.winners.map((w) => w.name).join(', ') || 'no winner'}`);
  return result;
}

// Every minute: closes the submissions of finished contests, then draws them after the review time
async function tick() {
  const { toClose, toFinalize } = ev.dueEvents();
  for (const e of toClose) {
    ev.setReviewing(e.id);
    await announce(E.card({
      title: `⏱️ Submissions closed — ${e.title}`, color: ROLE_COLORS[e.type], url: eventUrl(e), thumbnail: eventThumb(e),
      description: `Moderators are checking the last times. Results <t:${unix(e.results_at)}:R>.`, footer: `Contest #${e.id}`,
    }));
  }
  for (const e of toFinalize) await finalize(e.id);
  // Automatic Track of the Week: the next one starts as soon as the previous one closes
  const next = ev.startAutoTrack();
  if (next) {
    console.log(`[events] Automatic Track of the Week #${next.id} started: ${next.title}`);
    await announce(startEmbed(next));
    postersOnStart(next); // not awaited: drawing takes a few seconds (/event auto replies after this tick)
  }
}

// ---------- Invite tracking ----------
async function cacheInvites() {
  try {
    const guild = await ctx.getGuild();
    const invites = await guild.invites.fetch();
    invitesCache.clear();
    invites.forEach((i) => invitesCache.set(i.code, { uses: i.uses || 0, inviterId: i.inviterId }));
  } catch (e) {
    console.warn('[events] Cannot read the server invites (the bot needs "Manage Server"): invitation contests will not count.', e.message);
  }
}

async function onMemberJoin(member) {
  let inviterId = null; let code = null;
  try {
    const invites = await member.guild.invites.fetch();
    for (const i of invites.values()) {
      const before = invitesCache.get(i.code)?.uses ?? 0;
      if ((i.uses || 0) > before) { inviterId = i.inviterId; code = i.code; }
      invitesCache.set(i.code, { uses: i.uses || 0, inviterId: i.inviterId });
    }
  } catch { /* no permission */ }
  ev.recordJoin(member.id, inviterId, code);
}

// ---------- Command ----------
async function handle(interaction) {
  const reply = (content) => interaction.reply({ ...E.toMessage(content), flags: MessageFlags.Ephemeral });
  if (!canManageEvents(interaction)) { await reply('⛔ Only admins (Manage Server permission) can manage contests.'); return; }
  const sub = interaction.options.getSubcommand();

  if (sub === 'start') {
    const type = interaction.options.getString('type', true);
    if (type === 'invites' && !invitesCache.size) await cacheInvites();
    const e = ev.createEvent({
      type, days: interaction.options.getInteger('days', true), prize: interaction.options.getString('prize', true),
      game: interaction.options.getString('game') || undefined, trackId: interaction.options.getString('track'), cc: interaction.options.getInteger('cc'),
      winners: interaction.options.getInteger('winners') || 1, createdBy: interaction.user.username,
    });
    if (e.error) { await reply(`⚠️ ${e.error}`); return; }
    await announce(startEmbed(e));
    await reply(`✅ Contest #${e.id} started: **${e.title}**. Announced${ANNOUNCE_CHANNEL_ID ? ` in <#${ANNOUNCE_CHANNEL_ID}>` : ' (no announcement channel set!)'}${eventUrl(e) ? ` · ${eventUrl(e)}` : ''}`);
    postersOnStart(e);
    return;
  }
  if (sub === 'auto') {
    const on = interaction.options.getString('mode', true) === 'on';
    ev.setAutoTrack(on);
    if (!on) { await reply('⏹️ Automatic Track of the Week turned **off**. The current one (if any) still runs until its end.'); return; }
    const running = ev.activeEvents().find((e) => e.type === 'track' && e.game === 'mk8dx' && e.status === 'running');
    await tick();
    await reply(`🔁 Automatic Track of the Week turned **on**: a random track and class every ${ev.AUTO_DAYS} days, never the same track twice in a row. Prize: ${E.em('coin')} **${ev.AUTO_PRIZE}**.
`
      + (running ? `The first automatic one starts when #${running.id} (${running.title}) closes.` : 'The first one has just started and been announced.'));
    return;
  }
  if (sub === 'status') {
    const active = ev.activeEvents();
    const autoLine = `🔁 Automatic Track of the Week: **${ev.autoTrackEnabled() ? 'on' : 'off'}**`;
    if (!active.length) { await reply({ title: '📋 Contests', color: E.COLORS.info, description: `No contest running.\n${autoLine}` }); return; }
    const fields = active.map((e) => {
      const top = ev.standings(e).slice(0, 3).map((r, i) => `${E.medal(i + 1)} ${r.name || 'Discord member'} (${r.display})`).join('\n') || 'no participant yet';
      return { name: `#${e.id} ${e.title}`, value: `${e.status === 'running' ? `Ends <t:${unix(e.ends_at)}:R>` : `Results <t:${unix(e.results_at)}:R>`}\n${top}` };
    });
    await reply({ title: '📋 Running contests', color: E.COLORS.info, description: autoLine, fields });
    return;
  }
  const id = interaction.options.getInteger('id', true);
  if (sub === 'end') {
    const e = ev.closeEvent(id);
    if (!e) { await reply('⚠️ No running contest with this number.'); return; }
    await tick();
    await reply(`⏱️ Submissions of contest #${id} closed. Results <t:${unix(e.results_at)}:R> (or use \`/event draw\`).`);
    return;
  }
  if (sub === 'poster') {
    const e = ev.getEvent(id);
    if (!e || e.type !== 'track') { await reply('⚠️ No Track of the Week with this number.'); return; }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const channel = await sendPosters(e);
      await interaction.editReply(E.toMessage(`🖼️ Posters of #${id} posted in <#${channel.id}>.`));
    } catch (err) {
      await interaction.editReply(E.toMessage(`⚠️ Could not make the posters: ${err.message}`));
    }
    return;
  }
  if (sub === 'draw') {
    const e = ev.getEvent(id);
    if (!e || (e.status !== 'running' && e.status !== 'reviewing')) { await reply('⚠️ No running contest with this number.'); return; }
    if (e.status === 'running') ev.closeEvent(id);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await finalize(id);
    await interaction.editReply(E.toMessage(r ? `🏆 Contest #${id} drawn: ${r.winners.map((w) => w.name).join(', ') || 'no eligible participant'}. Codes sent to the winners and to the admins.` : '⚠️ Could not draw this contest.'));
    return;
  }
  if (sub === 'cancel') {
    const e = ev.cancelEvent(id);
    if (!e) { await reply('⚠️ No running contest with this number.'); return; }
    await announce(E.card({ title: `❌ Contest cancelled — ${e.title}`, color: 0xe5352b, thumbnail: eventThumb(e), footer: `Contest #${e.id}` }));
    await reply(`🗑️ Contest #${id} cancelled.`);
  }
}

async function autocomplete(interaction) {
  const q = String(interaction.options.getFocused() || '').toLowerCase();
  // "rainbow mk8" or "mk8 rainbow": the tracks of that game only
  const words = q.split(/\s+/).filter(Boolean);
  const label = (t) => `${t.name} (${t.cup}) · ${GAME_BY_ID[t.game].short}`;
  const list = ALL_TRACKS.filter((t) => { const text = label(t).toLowerCase(); return words.every((w) => (GAME_BY_ID[w] ? t.game === w : text.includes(w))); })
    .slice(0, 25).map((t) => ({ name: label(t), value: t.id }));
  await interaction.respond(list);
}

function init(context) {
  ctx = context;
  cacheInvites();
  ctx.client.on(Events.InviteCreate, (i) => invitesCache.set(i.code, { uses: i.uses || 0, inviterId: i.inviterId }));
  ctx.client.on(Events.InviteDelete, (i) => invitesCache.delete(i.code));
  ctx.client.on(Events.GuildMemberAdd, (m) => { onMemberJoin(m).catch((e) => console.error('[events] Join:', e.message)); });
  setTimeout(() => tick().catch((e) => console.error('[events]', e.message)), 20 * 1000).unref();
  setInterval(() => tick().catch((e) => console.error('[events]', e.message)), 60 * 1000).unref();
}

module.exports = { EVENT_COMMAND, handle, autocomplete, init, finalize, tick, onMemberJoin, startEmbed, resultsEmbed, sendPosters };
