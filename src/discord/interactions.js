// Buttons, modals, autocomplete and slash commands: sends each interaction to the right place
const { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags } = require('discord.js');
const store = require('../db');
const webhook = require('../integrations/webhook');
const social = require('../integrations/social');
const eventsBot = require('./events');
const profileBot = require('./profile');
const E = require('./embeds');
const { LABELS, PUBLIC_URL } = require('./bot');
const { dm, notifyOvertaken, trackLabel, canModerate, refreshMessage } = require('./review');
const { handleCommand } = require('./commands');
const { syncMember } = require('./roles');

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
    const { sub, changed, ranking, activity } = result;
    if (!changed) {
      await interaction.reply({ ...E.toMessage(`This submission has already been reviewed (${LABELS[sub.status]}).`), flags: MessageFlags.Ephemeral });
      return;
    }
    await refreshMessage(interaction, sub);
    // A time entering the top 10 is announced, and the players it overtakes are notified
    // Top 10 times and world records, plus national and regional records (even outside the top 10)
    if (ranking || ['nr', 'rr'].includes(activity?.kind)) webhook.announceRecord(sub, ranking, { activity });
    if (ranking) social.announceRecord(sub, ranking);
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

module.exports = { handleInteraction };
