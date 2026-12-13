// Buttons, modals, autocomplete and slash commands: sends each interaction to the right place
const { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags } = require('discord.js');
const store = require('../db');
const eventsBot = require('./events');
const profileBot = require('./profile');
const E = require('./embeds');
const { LABELS } = require('./bot');
const { canModerate, refreshMessage } = require('./review');
const adminTools = require('../db/adminTools');
const { afterApproval, afterRejection } = require('./approval');
const { handleCommand } = require('./commands');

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
    const { sub, changed } = result;
    if (!changed) {
      await interaction.reply({ ...E.toMessage(`This submission has already been reviewed (${LABELS[sub.status]}).`), flags: MessageFlags.Ephemeral });
      return;
    }
    await refreshMessage(interaction, sub);
    adminTools.log(`Discord: ${reviewer}`, 'approve', `time #${sub.id}`, adminTools.describe(sub));
    afterApproval(result);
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
    adminTools.log(`Discord: ${reviewer}`, 'reject', `time #${sub.id}`, `${adminTools.describe(sub)}${sub.reject_reason ? ` · ${sub.reject_reason}` : ''}`);
    afterRejection(sub);
  }
}

module.exports = { handleInteraction };
