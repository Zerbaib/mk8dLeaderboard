const fs = require('fs');
const path = require('path');
const paths = require('../config/paths');
const {
  Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder, Events, PermissionFlagsBits, MessageFlags, ActivityType,
  SlashCommandBuilder,
} = require('discord.js');
const store = require('../db');
const PARTS = require('../game/parts');
const webhook = require('../integrations/webhook');
const social = require('../integrations/social');
const eventsBot = require('./events');
const profileBot = require('./profile');
const { COUNTRY_BY_CODE, REGION_BY_ID } = require('../game/countries');
const E = require('./embeds');

const TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID;
const MOD_ROLE_ID = process.env.DISCORD_MOD_ROLE_ID; // optional
// Bot status (custom status shown under the bot's name)
const BOT_STATUS = process.env.DISCORD_BOT_STATUS || '🚀 go on mk8dxtimes.com';
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
const UPLOAD_DIR = paths.UPLOADS;
// Roles given automatically (optional): verified account, current record holder, former record holder, top 10
const ROLE_IDS = {
  verified: process.env.DISCORD_VERIFIED_ROLE_ID,
  wr: process.env.DISCORD_WR_ROLE_ID,
  formerWr: process.env.DISCORD_FORMER_WR_ROLE_ID,
  top10: process.env.DISCORD_TOP10_ROLE_ID,
  mkc: null, // created by the bot itself (see ensureMkcRole)
};
const ROLE_LABELS = { verified: 'Verified', wr: 'WR holder', formerWr: 'Former WR', top10: 'Top 10', mkc: 'MKC' };
const MKC_COLOR = 0x246f4a; // green of the MKCentral logo
const ROLE_SYNC_HOURS = Number(process.env.ROLE_SYNC_HOURS || 48);
const rolesEnabled = () => Object.values(ROLE_IDS).some(Boolean);
let membersIntent = false;
const MAX_ATTACH = 8 * 1024 * 1024; // above this size we send a link instead of the file

const COLORS = { pending: 0xf5b301, approved: 0x2ecc71, rejected: 0xe74c3c };
const LABELS = { pending: '⏳ Pending review', approved: '✅ Approved', rejected: '❌ Rejected' };

let client = null;
let ready = false;

const flag = (code) => (code && code.length === 2
  ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '');

function proofLink(sub) {
  if (sub.proof_url) return sub.proof_url;
  if (sub.proof_file) return `${PUBLIC_URL}/uploads/${sub.proof_file}`;
  return null;
}

function buildEmbed(sub) {
  const track = store.TRACK_BY_ID[sub.track_id];
  const country = COUNTRY_BY_CODE[sub.country];
  const embed = new EmbedBuilder()
    .setTitle(`🏁 ${track ? track.name : sub.track_id} — ${sub.cc}cc`)
    .setColor(COLORS[sub.status])
    .addFields(
      { name: 'Player', value: sub.player_name, inline: true },
      { name: 'Time', value: `**${store.formatTime(sub.time_ms)}**`, inline: true },
      { name: 'Class', value: E.cc(sub.cc), inline: true },
      { name: 'Country', value: `${flag(sub.country)} ${country ? country.name : sub.country}`, inline: true },
      { name: 'Region', value: REGION_BY_ID[country?.region]?.name || '—', inline: true },
      { name: 'Cup', value: track ? track.cup : '—', inline: true },
    )
    .setFooter({ text: `Submission #${sub.id} • ${LABELS[sub.status]}` })
    .setTimestamp(new Date(`${sub.created_at}Z`));

  if (sub.discord_id) {
    embed.addFields({ name: 'Discord account (verified)', value: `<@${sub.discord_id}> (${sub.discord_name || 'unknown'})` });
  }
  const link = proofLink(sub);
  if (link) embed.addFields({ name: 'Proof', value: link });
  const combo = ['character', 'body', 'tires', 'glider'].map((k) => PARTS.byId[sub[k]]?.name).filter(Boolean);
  if (combo.length) embed.addFields({ name: 'Combo', value: combo.join(' · ') });
  if (sub.private_board_id) {
    const board = require('../modules/privateBoards').byId(sub.private_board_id);
    if (board) embed.addFields({ name: '🔒 Private leaderboard', value: `${board.title} — ${PUBLIC_URL}/private/${board.code}` });
  }
  if (sub.comment) embed.addFields({ name: 'Comment', value: sub.comment.slice(0, 1000) });
  if (sub.status !== 'pending') {
    embed.addFields({ name: 'Reviewed by', value: sub.reviewed_by || '—', inline: true });
  }
  if (sub.status === 'rejected' && sub.reject_reason) {
    embed.addFields({ name: 'Rejection reason', value: sub.reject_reason.slice(0, 1000) });
  }
  if (sub.proof_file && /\.(png|jpe?g|gif|webp)$/i.test(sub.proof_file)) {
    embed.setImage(`attachment://${sub.proof_file}`);
  }
  return embed;
}

function buildButtons(sub, disabled = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`mk8:approve:${sub.id}`).setLabel('Approve').setEmoji('✅')
      .setStyle(ButtonStyle.Success).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`mk8:reject:${sub.id}`).setLabel('Reject').setEmoji('❌')
      .setStyle(ButtonStyle.Danger).setDisabled(disabled),
  );
}

// Sends a direct message to a player (always as an embed); returns false if their DMs are closed
async function dm(discordId, content) {
  if (!ready || !discordId) return false;
  try {
    const user = await client.users.fetch(discordId);
    await user.send(E.toMessage(content));
    return true;
  } catch {
    return false;
  }
}

// Tells the top 10 players overtaken (or tied) by a new time
function notifyOvertaken(sub, ranking) {
  const track = store.TRACK_BY_ID[sub.track_id];
  const where = `**${track ? track.name : sub.track_id}** ${E.cc(sub.cc)}`;
  const by = `**${sub.player_name}** ${flag(sub.country)}`;
  const time = store.formatTime(sub.time_ms);
  const link = `${PUBLIC_URL}/track/${sub.track_id}/${sub.cc}cc`;
  const thumbnail = E.trackImage(sub.track_id);
  const send = (id, title, color, description) => dm(id, E.card({
    title, color, description: `${description}\n\n[See the leaderboard](${link})`, url: link, thumbnail, timestamp: true,
  }));
  const blue = E.em('blueShell'); const red = E.em('redShell');
  for (const e of ranking.passed) {
    if (!e.discord_id || e.discord_id === sub.discord_id) continue;
    const gap = ((e.time_ms - sub.time_ms) / 1000).toFixed(3);
    if (e.oldRank === 1) {
      // The leader was overtaken: blue shell
      send(e.discord_id, 'Your record was beaten!', E.COLORS.error,
        `${blue} Your record on ${where} (${store.formatTime(e.time_ms)}) was beaten by ${by} with **${time}** (−${gap} s). Time to take it back!`);
    } else if (e.newRank > store.TOP) {
      // A top 10 player (not the leader) falls: red shell
      send(e.discord_id, `You left the top ${store.TOP}`, E.COLORS.alert,
        `${red} ${by} passed you on ${where} with **${time}**: you dropped out of the top ${store.TOP} (now #${e.newRank}).`);
    } else {
      send(e.discord_id, 'You were passed', E.COLORS.alert,
        `${red} ${by} passed you on ${where} with **${time}** (−${gap} s): you're now ${E.medal(e.newRank)} (was ${E.medal(e.oldRank)}).`);
    }
  }
  for (const e of ranking.tiedWith) {
    if (!e.discord_id || e.discord_id === sub.discord_id) continue;
    send(e.discord_id, ranking.rank === 1 ? '🤝 Your record was tied' : '🤝 Your time was tied', E.COLORS.info, ranking.rank === 1
      ? `${by} tied your record on ${where} (${time}). Time to break the tie!`
      : `${by} tied your time on ${where} (${time}): you now share #${ranking.rank}.`);
  }
}

// Confirms to the player that their verified submission is waiting for a moderator
function notifyPending(sub) {
  return dm(sub.discord_id, E.card({
    title: '⏳ Time waiting for review',
    color: E.COLORS.warn,
    description: `Your time on **${trackLabel(sub)}** is verified and waiting for a moderator.\nYou'll get a DM as soon as it's reviewed.`,
    thumbnail: E.trackImage(sub.track_id),
    timestamp: true,
  }));
}

function trackLabel(sub) {
  const track = store.TRACK_BY_ID[sub.track_id];
  return `${track ? track.name : sub.track_id}** ${E.cc(sub.cc)} **(${store.formatTime(sub.time_ms)})`;
}

async function notifySubmission(sub) {
  if (!ready) {
    console.warn(`[discord] Bot not connected: submission #${sub.id} stays pending.`);
    return;
  }
  const channel = await client.channels.fetch(CHANNEL_ID);
  const payload = { embeds: [buildEmbed(sub)], components: [buildButtons(sub)], files: [] };

  if (sub.proof_file) {
    const filePath = path.join(UPLOAD_DIR, sub.proof_file);
    if (fs.existsSync(filePath) && fs.statSync(filePath).size <= MAX_ATTACH) {
      payload.files.push(new AttachmentBuilder(filePath, { name: sub.proof_file }));
    } else {
      payload.embeds[0].setImage(null);
    }
  }
  const message = await channel.send(payload);
  store.setDiscordMessage(sub.id, message.id);
}

function canModerate(interaction) {
  if (MOD_ROLE_ID) return interaction.member?.roles?.cache?.has(MOD_ROLE_ID);
  return interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages);
}

async function refreshMessage(interaction, sub) {
  const embed = buildEmbed(sub);
  // Keep the attachment already on the message
  if (!interaction.message.attachments.size) embed.setImage(null);
  await interaction.update({ embeds: [embed], components: [] });
}

async function handleInteraction(interaction) {
  if (interaction.isAutocomplete()) {
    if (interaction.commandName === 'event') await eventsBot.autocomplete(interaction);
    if (interaction.commandName === 'profil') await profileBot.autocomplete(interaction);
    return;
  }
  if (interaction.isChatInputCommand()) {
    await handleCommand(interaction);
    return;
  }
  const id = interaction.customId || '';
  // public /profil button (150cc <-> 200cc), anyone can use it
  if (interaction.isButton() && id.startsWith(profileBot.PREFIX)) { await profileBot.button(interaction); return; }
  if (!id.startsWith('mk8:')) return;
  const [, action, rawId] = id.split(':');
  const subId = Number(rawId);

  if (!canModerate(interaction)) {
    await interaction.reply({ ...E.toMessage('⛔ You are not allowed to review submissions.'), flags: MessageFlags.Ephemeral });
    return;
  }

  const reviewer = interaction.user.globalName || interaction.user.username;

  if (interaction.isButton() && action === 'approve') {
    let result;
    try {
      result = store.approveSubmission(subId, reviewer);
    } catch (e) {
      await interaction.reply({ ...E.toMessage(`⚠️ ${e.message}`), flags: MessageFlags.Ephemeral });
      return;
    }
    const { sub, changed, ranking } = result;
    if (!changed) {
      await interaction.reply({ ...E.toMessage(`This submission has already been reviewed (${LABELS[sub.status]}).`), flags: MessageFlags.Ephemeral });
      return;
    }
    await refreshMessage(interaction, sub);
    // A time entering the top 10 is announced, and the players it overtakes are notified
    if (ranking) { webhook.announceRecord(sub, ranking); social.announceRecord(sub, ranking); }
    let extra = '';
    if (ranking?.rank === 1) {
      const tookIt = !ranking.tiedWith.length && ranking.previousRecord
        && ranking.previousRecord.name.toLowerCase() !== sub.player_name.toLowerCase();
      extra = ranking.tiedWith.length ? `\n🤝 **You tied the record!** ${E.medal(1)}`
        : `\n${tookIt ? `${E.em('blueShell')} ` : ''}**It is the new record!** ${E.medal(1)}`;
    } else if (ranking) extra = `\n🔥 **You're now ${E.medal(ranking.rank)} on this track!**`;
    const trackUrl = `${PUBLIC_URL}/track/${sub.track_id}/${sub.cc}cc`;
    dm(sub.discord_id, E.card({
      title: ranking?.rank === 1 && !ranking.tiedWith.length ? '🏆 New record approved!' : '✅ Time approved',
      color: ranking?.rank === 1 ? E.COLORS.brand : E.COLORS.success,
      description: `Your time on **${trackLabel(sub)}** has been approved and is now on the leaderboard!${extra}\n\n[See the leaderboard](${trackUrl})`,
      url: trackUrl,
      thumbnail: E.trackImage(sub.track_id),
      // The share image of the time (the same as the Share button on the site)
      image: E.shareImage(sub.id),
      timestamp: true,
    }));
    if (ranking) notifyOvertaken(sub, ranking);
    // Roles right away (verified for a new player, WR / Top 10) for the submitter and the players it overtook
    syncMember(sub.discord_id);
    (ranking?.passed || []).forEach((o) => o.discord_id && syncMember(o.discord_id));
    return;
  }

  if (interaction.isButton() && action === 'reject') {
    const sub = store.getSubmission(subId);
    if (!sub || sub.status !== 'pending') {
      await interaction.reply({ ...E.toMessage('This submission has already been reviewed.'), flags: MessageFlags.Ephemeral });
      return;
    }
    const modal = new ModalBuilder().setCustomId(`mk8:rejectmodal:${subId}`).setTitle(`Reject submission #${subId}`)
      .addComponents(new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('reason').setLabel('Rejection reason (optional)')
          .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500),
      ));
    await interaction.showModal(modal);
    return;
  }

  if (interaction.isModalSubmit() && action === 'rejectmodal') {
    const reason = interaction.fields.getTextInputValue('reason')?.trim();
    const { sub, changed } = store.rejectSubmission(subId, reviewer, reason);
    if (!changed) {
      await interaction.reply({ ...E.toMessage('This submission has already been reviewed.'), flags: MessageFlags.Ephemeral });
      return;
    }
    await refreshMessage(interaction, sub);
    dm(sub.discord_id, E.card({
      title: '❌ Time rejected',
      color: E.COLORS.error,
      description: `Your time on **${trackLabel(sub)}** was rejected.`,
      fields: [{ name: 'Reason', value: sub.reject_reason }],
      thumbnail: E.trackImage(sub.track_id),
      timestamp: true,
    }));
  }
}

// ---------- Slash commands ----------
const ROLE_CHOICES = Object.entries(ROLE_LABELS).filter(([k]) => k !== 'mkc').map(([value, name]) => ({ name, value }));
// Admin commands: members with "Manage Roles" (or the admins of the site)
const canManageRoles = (interaction) => interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)
  || String(process.env.ADMIN_DISCORD_IDS || '').split(/[\s,]+/).includes(interaction.user.id);

const COMMANDS = [
  new SlashCommandBuilder().setName('verif')
    .setDescription('Get a 6-digit code by DM to verify your time submission on the website'),
  new SlashCommandBuilder().setName('sync-roles')
    .setDescription('Moderators: update the leaderboard roles (WR, former WR, top 10, verified) now')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),
  new SlashCommandBuilder().setName('roles-check')
    .setDescription('Moderators: show which leaderboard roles a member should have and why they do not')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addUserOption((o) => o.setName('user').setDescription('Discord member to check').setRequired(true)),
  new SlashCommandBuilder().setName('manual-role')
    .setDescription('Admins: give a leaderboard role by hand (kept by the automatic sync)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((c) => c.setName('add').setDescription('Give a role by hand (never removed by the sync)')
      .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
      .addStringOption((o) => o.setName('role').setDescription('Role').setRequired(true).addChoices(...ROLE_CHOICES)))
    .addSubcommand((c) => c.setName('remove').setDescription('Remove a role given by hand (the sync decides again)')
      .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
      .addStringOption((o) => o.setName('role').setDescription('Role').setRequired(true).addChoices(...ROLE_CHOICES)))
    .addSubcommand((c) => c.setName('list').setDescription('List the roles given by hand')),
  new SlashCommandBuilder().setName('link')
    .setDescription('Moderators: link a player name to a Discord account')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((o) => o.setName('player').setDescription('Player name on the leaderboard').setRequired(true))
    .addUserOption((o) => o.setName('user').setDescription('Discord account').setRequired(true)),
  new SlashCommandBuilder().setName('emoji')
    .setDescription('Admins: add an emoji (from any server) to this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuildExpressions)
    .addStringOption((o) => o.setName('emoji').setDescription('The emoji (e.g. :myEmoji: from another server), its ID or an image link').setRequired(true))
    .addStringOption((o) => o.setName('name').setDescription('Name on this server (2-32 letters, digits or _)').setRequired(true).setMinLength(2).setMaxLength(32)),
  profileBot.COMMAND,
];

// Reads a custom emoji (<:name:id>, <a:name:id>), an emoji ID, an emoji link or an image link: { url, animated } or null
function parseEmoji(input) {
  const s = String(input || '').trim();
  let m = /<(a?):\w{2,32}:(\d{15,25})>/.exec(s);
  if (m) return { url: `https://cdn.discordapp.com/emojis/${m[2]}.${m[1] ? 'gif' : 'png'}`, animated: Boolean(m[1]) };
  m = /^(\d{15,25})$/.exec(s);
  if (m) return { url: `https://cdn.discordapp.com/emojis/${m[1]}.png`, animated: false };
  if (/^https:\/\/\S+$/i.test(s)) return { url: s, animated: /\.gif(\?|$)/i.test(s) || /[?&]animated=true/i.test(s) };
  return null;
}

async function handleCommand(interaction) {
  if (interaction.commandName === 'event') { await eventsBot.handle(interaction); return; }
  if (interaction.commandName === 'profil') { await profileBot.handle(interaction); return; }
  const ephemeral = (content) => interaction.reply({ ...E.toMessage(content), flags: MessageFlags.Ephemeral });

  if (interaction.commandName === 'verif') {
    const { user } = interaction;
    const result = store.issueCode(user.id, user.username);
    if (result.cooldown) {
      await ephemeral(`⏳ Please wait ${result.cooldown} s before asking for a new code.`);
      return;
    }
    const codeCard = (note) => E.card({
      title: '🔐 Your verification code',
      color: E.COLORS.info,
      description: `# \`${result.code}\`\nEnter it on the website within **${result.minutes} minutes** to confirm your submission. Never share this code.${note || ''}`,
    });
    if (await dm(user.id, codeCard())) {
      await ephemeral('📩 I sent you a 6-digit code by DM. Enter it on the website.');
    } else {
      // DMs closed: show the code only to this user
      await ephemeral(codeCard("\n\n_(I couldn't DM you: your direct messages are closed for this server.)_"));
    }
    return;
  }

  if (interaction.commandName === 'link') {
    if (!canModerate(interaction)) {
      await ephemeral('⛔ Only moderators can use this command.');
      return;
    }
    const name = interaction.options.getString('player', true).trim();
    const target = interaction.options.getUser('user', true);
    const result = store.linkPlayer(name, target.id);
    await ephemeral(result.error ? `⚠️ ${result.error}` : `🔗 "${result.player}" is now linked to <@${target.id}>.`);
    if (!result.error) syncMember(target.id);
    return;
  }

  if (interaction.commandName === 'emoji') {
    const allowed = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuildExpressions)
      || String(process.env.ADMIN_DISCORD_IDS || '').split(/[\s,]+/).includes(interaction.user.id);
    if (!allowed) { await ephemeral('⛔ Only admins (Manage Expressions permission) can use this command.'); return; }
    if (!interaction.guild) { await ephemeral('⚠️ Use this command in the server.'); return; }
    const raw = interaction.options.getString('emoji', true);
    const name = interaction.options.getString('name', true).trim();
    if (!/^\w{2,32}$/.test(name)) { await ephemeral('⚠️ The name must be 2 to 32 characters: letters, digits or _ (no spaces).'); return; }
    const src = parseEmoji(raw);
    if (!src) {
      await ephemeral('⚠️ I can\'t read this emoji. Send a custom emoji (e.g. `:myEmoji:` from another server, needs Nitro), '
        + 'its ID (right click > Copy ID… or `\\:myEmoji:`) or an image link.');
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const emoji = await interaction.guild.emojis.create({ attachment: src.url, name, reason: `/emoji by ${interaction.user.username}` });
      loadServerEmojis();
      await interaction.editReply(E.toMessage({
        title: '✅ Emoji added',
        color: E.COLORS.success,
        description: `${emoji} is now available on this server as \`:${emoji.name}:\`.`,
        thumbnail: emoji.imageURL(),
      }));
    } catch (e) {
      let why = e.message;
      if (e.code === 50013) why = 'The bot needs the **Manage Expressions** permission on this server.';
      else if (e.code === 30008) why = 'This server has no free emoji slot left (static or animated).';
      else if (e.code === 50045 || /256/.test(e.message)) why = 'The image is too big (max 256 KB).';
      else if (e.code === 50035) why = `Invalid emoji or name: ${e.message}`;
      await interaction.editReply(E.toMessage(`⚠️ Could not add the emoji. ${why}`));
    }
    return;
  }

  if (interaction.commandName === 'manual-role') {
    if (!canManageRoles(interaction)) {
      await ephemeral('⛔ Only admins (Manage Roles permission) can use this command.');
      return;
    }
    const sub = interaction.options.getSubcommand();
    if (sub === 'list') {
      const rows = store.listManualRoles();
      await ephemeral(rows.length
        ? `✋ Roles given by hand:\n${rows.map((r) => `• **${ROLE_LABELS[r.role_key]}** — <@${r.discord_id}> (by ${r.added_by || '?'}, ${r.added_at.slice(0, 10)})`).join('\n')}`
        : 'No role given by hand.');
      return;
    }
    const target = interaction.options.getUser('user', true);
    const key = interaction.options.getString('role', true);
    if (!ROLE_IDS[key]) { await ephemeral(`⚠️ The ${ROLE_LABELS[key]} role is not configured in .env.`); return; }
    if (sub === 'add') {
      const added = store.addManualRole(target.id, key, interaction.user.username);
      await syncMember(target.id);
      await ephemeral(added
        ? `✅ <@${target.id}> now has **${ROLE_LABELS[key]}**, given by hand: the automatic sync will never remove it.`
        : `<@${target.id}> already had **${ROLE_LABELS[key]}** given by hand.`);
    } else {
      const removed = store.removeManualRole(target.id, key);
      await syncMember(target.id);
      await ephemeral(removed
        ? `🗑️ Manual **${ROLE_LABELS[key]}** removed for <@${target.id}>: they keep it only if the leaderboard gives it to them.`
        : `<@${target.id}> had no **${ROLE_LABELS[key]}** given by hand.`);
    }
    return;
  }

  if (interaction.commandName === 'roles-check') {
    if (!canModerate(interaction)) { await ephemeral('⛔ Only moderators can use this command.'); return; }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const target = interaction.options.getUser('user', true);
    const guild = await getGuild();
    const member = await guild.members.fetch(target.id).catch(() => null);
    const me = await guild.members.fetchMe();
    const holders = roleHolders();
    const player = store.db.prepare('SELECT id, name FROM players WHERE discord_id = ?').get(target.id);
    const lines = [
      `**Server used for roles:** ${guild.name} (${guild.memberCount} members)`,
      `**Site player:** ${player ? `${player.name} (#${player.id})` : 'none linked to this Discord account'}`,
      `**Member of this server:** ${member ? 'yes' : '❌ no'}`,
      `**Bot:** Manage Roles ${me.permissions.has(PermissionFlagsBits.ManageRoles) ? '✅' : '❌'}, highest role "${me.roles.highest.name}"`,
      `**Members intent:** ${membersIntent ? '✅' : '❌'}`,
      '',
    ];
    for (const [key, roleId] of Object.entries(ROLE_IDS)) {
      if (!roleId) { lines.push(`• ${ROLE_LABELS[key]}: not configured`); continue; }
      const role = guild.roles.cache.get(roleId);
      const want = holders[key].has(target.id);
      const has = member ? member.roles.cache.has(roleId) : false;
      let note = '';
      if (!role) note = ' ⚠️ role ID not found on this server (check .env)';
      else if (role.position >= me.roles.highest.position) note = ' ⚠️ this role is above the bot\'s role: move the bot\'s role higher';
      else if (role.managed) note = ' ⚠️ managed role (integration), cannot be given';
      lines.push(`• ${ROLE_LABELS[key]} → ${role ? `"${role.name}"` : `\`${roleId}\``}: should have ${want ? '✅' : '—'}, has ${has ? '✅' : '—'}${note}`);
    }
    await interaction.editReply(E.toMessage({ title: `🔎 Roles check — ${target.username}`, color: E.COLORS.info, description: lines.join('\n') }));
    return;
  }

  if (interaction.commandName === 'sync-roles') {
    if (!canModerate(interaction)) {
      await ephemeral('⛔ Only moderators can use this command.');
      return;
    }
    if (!rolesEnabled()) { await ephemeral('No role is configured (DISCORD_*_ROLE_ID in .env).'); return; }
    if (!membersIntent) { await ephemeral('⚠️ The "Server Members Intent" is not enabled for the bot: roles cannot be synced.'); return; }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await syncRoles();
    await interaction.editReply(E.toMessage({ title: '🔄 Roles updated', color: E.COLORS.success, description: r.summary }));
  }
}

// ---------- Automatic roles ----------
// Leaderboard roles + MKC: Discord accounts with a visible MKCentral profile (src/modules/mkc.js)
function roleHolders() {
  const holders = store.roleHolders();
  holders.mkc = require('../modules/mkc').holders();
  return holders;
}

// MKC role: created by the bot, MKCentral green, no permission, not mentionable, just above the verified role.
// Its settings are enforced at every start; its ID is kept in the database (kv "mkc_role_id").
async function ensureMkcRole() {
  if (!require('../modules/mkc').ENABLED) return;
  try {
    const guild = await getGuild();
    await guild.roles.fetch();
    let role = guild.roles.cache.get(store.kvGet('mkc_role_id') || '')
      || guild.roles.cache.find((r) => r.name === 'MKC' && !r.managed);
    const reason = 'MK8DX Times: role of the players with an MKCentral profile';
    if (!role) {
      role = await guild.roles.create({ name: 'MKC', colors: { primaryColor: MKC_COLOR }, permissions: [], hoist: false, mentionable: false, reason });
      console.log('[roles] MKC role created');
    } else {
      const edits = {};
      if (role.colors?.primaryColor !== MKC_COLOR) edits.colors = { primaryColor: MKC_COLOR };
      if (role.permissions.bitfield !== 0n) edits.permissions = [];
      if (role.mentionable) edits.mentionable = false;
      if (Object.keys(edits).length) await role.edit({ ...edits, reason });
    }
    store.kvSet('mkc_role_id', role.id);
    ROLE_IDS.mkc = role.id;
    // Badge icon on the role, when the server can show role icons (boost level 2)
    const badges = require('../modules/badges');
    const mkcBadge = badges.BADGES.find((b) => b.id === 'mkc');
    if (guild.features.includes('ROLE_ICONS') && (!role.icon || store.kvGet('mkc_role_icon') !== badges.iconVersion(mkcBadge))) {
      await role.setIcon(badges.iconFile(mkcBadge), reason)
        .then(() => store.kvSet('mkc_role_icon', badges.iconVersion(mkcBadge)))
        .catch((e) => console.warn(`[roles] Could not set the MKC role icon: ${e.message}`));
    }
    // just above the verified role (when the bot's own role is high enough)
    const verified = ROLE_IDS.verified && guild.roles.cache.get(ROLE_IDS.verified);
    const me = await guild.members.fetchMe();
    if (verified && role.position !== verified.position + 1 && verified.position + 1 < me.roles.highest.position) {
      await role.setPosition(verified.position + 1, { reason }).catch((e) => console.warn(`[roles] Could not move the MKC role: ${e.message}`));
    }
  } catch (e) {
    console.error(`[roles] MKC role not available (the bot needs "Manage Roles"): ${e.message}`);
  }
}
async function getGuild() {
  const channel = await client.channels.fetch(CHANNEL_ID);
  return channel.guild;
}

// Adds / removes the configured roles of one member; returns the number of changes
async function applyRoles(member, holders, counts) {
  if (member.user.bot) return;
  for (const [key, roleId] of Object.entries(ROLE_IDS)) {
    if (!roleId) continue;
    const want = holders[key].has(member.id);
    const has = member.roles.cache.has(roleId);
    if (want === has) continue;
    try {
      if (want) await member.roles.add(roleId, 'MK8DX Times leaderboard');
      else await member.roles.remove(roleId, 'MK8DX Times leaderboard');
      if (counts) counts[key][want ? 'added' : 'removed'] += 1;
    } catch (e) {
      console.error(`[roles] Could not ${want ? 'give' : 'remove'} ${ROLE_LABELS[key]} for ${member.user.tag}: ${e.message}`);
      if (counts) counts.errors += 1;
    }
  }
}

let syncing = null;
// Full sync: every member of the server gets exactly the roles the leaderboard says
function syncRoles() {
  if (syncing) return syncing;
  syncing = (async () => {
    const guild = await getGuild();
    const missing = Object.entries(ROLE_IDS).filter(([, id]) => id && !guild.roles.cache.has(id)).map(([k]) => ROLE_LABELS[k]);
    if (missing.length) console.warn(`[roles] Role(s) not found on the server: ${missing.join(', ')} — check the IDs in .env`);
    const members = await guild.members.fetch();
    const holders = roleHolders();
    const counts = { errors: 0 };
    Object.keys(ROLE_IDS).forEach((k) => { counts[k] = { added: 0, removed: 0 }; });
    for (const member of members.values()) await applyRoles(member, holders, counts);
    store.kvSet('roles_synced_at', Date.now());
    const summary = Object.entries(ROLE_IDS).filter(([, id]) => id)
      .map(([k]) => `${ROLE_LABELS[k]} +${counts[k].added}/−${counts[k].removed}`).join(', ')
      + (counts.errors ? ` (${counts.errors} error(s): check that the bot's role is above these roles and has "Manage Roles")` : '');
    console.log(`[roles] Sync done on ${members.size} members: ${summary}`);
    return { counts, summary };
  })().finally(() => { syncing = null; });
  return syncing;
}

// One member only (new member, account linked or deleted): called without waiting
async function syncMember(discordId) {
  if (!ready || !rolesEnabled() || !discordId) return;
  try {
    const guild = await getGuild();
    const member = await guild.members.fetch(discordId).catch(() => null);
    if (member) await applyRoles(member, roleHolders());
  } catch (e) {
    console.error('[roles] Member sync failed:', e.message);
  }
}

// Runs the full sync when the last one is older than ROLE_SYNC_HOURS (checked every hour)
function scheduleRoleSync() {
  if (!rolesEnabled() || !membersIntent) return;
  const check = () => {
    const last = Number(store.kvGet('roles_synced_at') || 0);
    if (Date.now() - last >= ROLE_SYNC_HOURS * 3600000) {
      syncRoles().catch((e) => console.error('[roles] Sync failed:', e.message));
    }
  };
  setTimeout(check, 30 * 1000).unref();
  setInterval(check, 60 * 60 * 1000).unref();
}

// Badge emojis (src/modules/badges.js): created from the badge files, one or several per badge (BADGE_EMOJIS=split|single).
// kv badge_emoji_<name> = "<emoji id>:<file version>" of each emoji the bot made: replaced when the file changes,
// removed when the badge doesn't use it any more (e.g. TOTW after switching to TOTW_1 + TOTW_2).
async function ensureBadgeEmojis() {
  try {
    const guild = await getGuild();
    const list = [...(await guild.emojis.fetch()).values()];
    const badges = require('../modules/badges');
    const made = (name) => { const [id, version] = String(store.kvGet(`badge_emoji_${name}`) || '').split(':'); return { id, version }; };
    const isOurs = async (e, name) => e.id === made(name).id || (await e.fetchAuthor().catch(() => null))?.id === client.user.id;
    const find = (name) => list.find((e) => e.name.toLowerCase() === name.toLowerCase());

    // Emojis the bot made that no badge uses now: removed first (frees their slots)
    const wanted = new Set(badges.BADGES.flatMap((b) => badges.emojis(b).map((e) => e.name.toLowerCase())));
    for (const b of badges.BADGES) {
      for (const name of badges.emojiNames(b)) {
        if (wanted.has(name.toLowerCase())) continue;
        const e = find(name);
        if (e && (await isOurs(e, name))) {
          await e.delete(`MK8DX Times: ${b.name} badge emoji not used any more`);
          list.splice(list.indexOf(e), 1);
          console.log(`[discord] Emoji :${e.name}: removed (not used by the ${b.name} badge any more)`);
        }
        if (made(name).id) store.kvSet(`badge_emoji_${name}`, '');
      }
    }

    for (const b of badges.BADGES) {
      for (const { name, file, version } of badges.emojis(b)) {
        const existing = find(name);
        if (existing) {
          if (!(await isOurs(existing, name))) continue; // someone else's emoji of that name: left alone
          if (existing.id === made(name).id && made(name).version === version) {
            // up to date: only the name is fixed (exact badge name, e.g. an old "mkc" becomes "MKC")
            if (existing.name !== name) {
              const old = existing.name;
              await existing.setName(name, `MK8DX Times: ${b.name} badge`);
              console.log(`[discord] Emoji :${old}: renamed :${name}:`);
            }
            continue;
          }
          await existing.delete(`MK8DX Times: new ${b.name} badge emoji`);
        }
        const emoji = await guild.emojis.create({ attachment: file, name, reason: `MK8DX Times: ${b.name} badge` });
        store.kvSet(`badge_emoji_${name}`, `${emoji.id}:${version}`);
        console.log(`[discord] Emoji :${name}: ${existing ? 'updated' : 'created'} for the ${b.name} badge`);
      }
    }
  } catch (e) {
    console.warn(`[discord] Badge emojis not created (the bot needs "Manage Expressions" and free emoji slots): ${e.message}`);
  }
}

// Custom emojis of the server used in the messages (blueShell, redShell, first, second, third, coin, 150, 200)
async function loadServerEmojis() {
  try {
    const guild = await getGuild();
    const list = await guild.emojis.fetch();
    E.setServerEmojis(new Map([...list.values()].filter((e) => e.available !== false).map((e) => [e.name.toLowerCase(), e.toString()])));
  } catch (e) {
    console.error('[discord] Could not read the server emojis:', e.message);
  }
}

// Sends the verified submissions that arrived while the bot was offline
async function sendBacklog() {
  const subs = store.unsentSubmissions();
  for (const sub of subs) await notifySubmission(sub);
  if (subs.length) console.log(`[discord] ${subs.length} waiting submission(s) sent to the moderators.`);
}

async function registerCommands() {
  const channel = await client.channels.fetch(CHANNEL_ID);
  if (!channel.guild) throw new Error('DISCORD_CHANNEL_ID must be a channel of a server.');
  // Registered on the server only: available instantly
  await channel.guild.commands.set([...COMMANDS, eventsBot.EVENT_COMMAND].map((c) => c.toJSON()));
  console.log(`[discord] Slash commands registered on "${channel.guild.name}".`);
}

// The members intent (privileged) is needed for automatic roles and invitation contests; without it, the bot still starts
async function start(withMembers = true) {
  if (!TOKEN || !CHANNEL_ID) {
    console.warn('[discord] DISCORD_TOKEN or DISCORD_CHANNEL_ID missing: bot disabled.');
    return;
  }
  membersIntent = withMembers;
  client = new Client({
    intents: withMembers ? [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildInvites]
      : [GatewayIntentBits.Guilds, GatewayIntentBits.GuildInvites],
    // Set at login and re-sent automatically on every reconnection
    presence: { status: 'online', activities: [{ type: ActivityType.Custom, name: 'Custom Status', state: BOT_STATUS }] },
  });
  client.once(Events.ClientReady, (c) => {
    ready = true;
    console.log(`[discord] Logged in as ${c.user.tag}`);
    registerCommands().catch((e) => console.error('[discord] Could not register slash commands:', e.message));
    sendBacklog().catch((e) => console.error('[discord] Could not send waiting submissions:', e.message));
    ensureMkcRole().finally(scheduleRoleSync);
    require('../modules/mkc').onChange((discordId) => syncMember(discordId)); // MKC profile found or gone: role at once
    eventsBot.init({ client, getGuild, dm });
    require('./updateNotify').init({ client, getGuild }); // update results in the staff channel
    ensureBadgeEmojis().finally(loadServerEmojis);
    setInterval(loadServerEmojis, 10 * 60 * 1000).unref();
  });
  // Someone joins the server: if they already have an account on the site, they get their roles right away
  client.on(Events.GuildMemberAdd, (member) => { syncMember(member.id); });
  client.on(Events.InteractionCreate, (interaction) => {
    handleInteraction(interaction).catch((err) => {
      console.error('[discord] Interaction error:', err);
      if (interaction.isRepliable() && !interaction.replied) {
        interaction.reply({ ...E.toMessage('⚠️ Something went wrong.'), flags: MessageFlags.Ephemeral }).catch(() => {});
      }
    });
  });
  try {
    await client.login(TOKEN);
  } catch (e) {
    if (withMembers && /disallowed intents/i.test(e.message)) {
      console.error('[roles] The bot is not allowed to see the server members. Enable "Server Members Intent" in the Developer Portal '
        + '(your application > Bot > Privileged Gateway Intents). The bot starts without automatic roles.');
      client.destroy();
      return start(false);
    }
    throw e;
  }
}

const isEnabled = () => Boolean(TOKEN && CHANNEL_ID);

module.exports = { start, isEnabled, dm, notifySubmission, notifyPending, syncMember, syncRoles, buildEmbed, buildButtons, handleInteraction, COMMANDS };
