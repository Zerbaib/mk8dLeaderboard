// What follows a review, the same from the Discord buttons and from the admin page: announcements (records channel,
// X / Reddit), private messages, roles, and the review message in the moderators' channel kept up to date.
const store = require('../db');
const webhook = require('../integrations/webhook');
const social = require('../integrations/social');
const E = require('./embeds');
const { trackPath } = require('../game/tracks');
const { bot, CHANNEL_ID, PUBLIC_URL } = require('./bot');
const { dm, notify, notifyOvertaken, trackLabel, buildEmbed, buildButtons } = require('./review');
const { syncMember } = require('./roles');

// result of store.approveSubmission(): { sub, ranking, activity }
function afterApproval({ sub, ranking, activity }) {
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
  const trackUrl = `${PUBLIC_URL}${trackPath(sub.track_id, sub.cc)}`;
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
}

function afterRejection(sub) {
  notify(sub.discord_id, E.card({
    title: '❌ Time rejected',
    color: E.COLORS.error,
    description: `Your time on **${trackLabel(sub)}** was rejected.`,
    fields: [{ name: 'Reason', value: sub.reject_reason }],
    thumbnail: E.trackImage(sub.track_id),
    timestamp: true,
  }));
}

// The review message of a time in the moderators' channel (sent by notifySubmission), or null
async function reviewMessage(sub) {
  if (!bot.ready || !sub?.discord_message_id) return null;
  try {
    const channel = await bot.client.channels.fetch(CHANNEL_ID);
    return await channel.messages.fetch(sub.discord_message_id);
  } catch { return null; }
}

// Shows the new status of a time reviewed or changed on the admin page (buttons again when it is back to pending)
async function refreshReviewMessage(sub) {
  const message = await reviewMessage(sub);
  if (!message) return false;
  try {
    const embed = buildEmbed(sub);
    if (!message.attachments.size) embed.setImage(null); // keep the attachment already on the message
    await message.edit({ embeds: [embed], components: sub.status === 'pending' ? [buildButtons(sub)] : [] });
    return true;
  } catch (e) {
    console.warn(`[discord] Could not update the review message of #${sub.id}: ${e.message}`);
    return false;
  }
}

async function deleteReviewMessage(sub) {
  const message = await reviewMessage(sub);
  if (!message) return false;
  try { await message.delete(); return true; } catch { return false; }
}

module.exports = { afterApproval, afterRejection, refreshReviewMessage, deleteReviewMessage };
