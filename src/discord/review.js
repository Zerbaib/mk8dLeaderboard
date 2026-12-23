// Review of the submissions: message with Approve / Reject buttons for the moderators, private messages to the players
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder, PermissionFlagsBits } = require('discord.js');
const fs = require('fs');
const path = require('path');
const store = require('../db');
const PARTS = require('../game/parts');
const E = require('./embeds');
const { trackPath, gameName } = require('../game/tracks');
const { COUNTRY_BY_CODE, REGION_BY_ID } = require('../game/countries');
const { bot, CHANNEL_ID, MOD_ROLE_ID, UPLOAD_DIR, MAX_ATTACH, COLORS, LABELS, flag, PUBLIC_URL } = require('./bot');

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
      { name: 'Game', value: gameName(sub.track_id), inline: true },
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
  const splits = store.readSplits(sub.splits);
  if (splits) embed.addFields({ name: 'Lap splits', value: splits.map((ms, i) => `L${i + 1} ${(ms / 1000).toFixed(3)}`).join(' · ') });
  if (sub.private_board_id) {
    const board = require('../modules/privateBoards').byId(sub.private_board_id);
    if (board) embed.addFields({ name: '🔒 Private leaderboard', value: `${board.title} — ${PUBLIC_URL}${require('../modules/privateBoards').boardPath(board)}` });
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

// Sends a direct message to a player (always as an embed); returns false if their DMs are closed.
// Sent whatever the /dm setting: time approved, contest winning code, end of a private leaderboard. The others use notify().
async function dm(discordId, content) {
  if (!bot.ready || !discordId) return false;
  try {
    const user = await bot.client.users.fetch(discordId);
    await user.send(E.toMessage(content));
    return true;
  } catch {
    return false;
  }
}

// Optional direct message (time received, rejected, passed or tied): only to the players who turned them on with /dm (off by default)
async function notify(discordId, content) {
  return store.wantsDm(discordId) ? dm(discordId, content) : false;
}

// Tells the top 10 players overtaken (or tied) by a new time
function notifyOvertaken(sub, ranking) {
  const track = store.TRACK_BY_ID[sub.track_id];
  const where = `**${track ? track.name : sub.track_id}** ${E.cc(sub.cc)} (${gameName(sub.track_id)})`;
  const by = `**${sub.player_name}** ${flag(sub.country)}`;
  const time = store.formatTime(sub.time_ms);
  const link = `${PUBLIC_URL}${trackPath(sub.track_id, sub.cc)}`;
  const thumbnail = E.trackImage(sub.track_id);
  const send = (id, title, color, description) => notify(id, E.card({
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
  return notify(sub.discord_id, E.card({
    title: '⏳ Time waiting for review',
    color: E.COLORS.warn,
    description: `Your time on **${trackLabel(sub)}** is verified and waiting for a moderator.\nYou'll get a DM as soon as it's reviewed.`,
    thumbnail: E.trackImage(sub.track_id),
    timestamp: true,
  }));
}

function trackLabel(sub) {
  const track = store.TRACK_BY_ID[sub.track_id];
  return `${track ? track.name : sub.track_id}** ${E.cc(sub.cc)} · ${gameName(sub.track_id)} **(${store.formatTime(sub.time_ms)})`;
}

async function notifySubmission(sub) {
  if (!bot.ready) {
    console.warn(`[discord] Bot not connected: submission #${sub.id} stays pending.`);
    return;
  }
  const channel = await bot.client.channels.fetch(CHANNEL_ID);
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

module.exports = { dm, notify, notifyOvertaken, trackLabel, canModerate, refreshMessage, buildEmbed, buildButtons, notifyPending, notifySubmission };
