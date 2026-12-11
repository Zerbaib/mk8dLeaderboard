// Staff channel of the Discord server: DISCORD_STAFF_CHANNEL_ID, or the "Community updates" channel of a Community server.
// Used for the update results (updateNotify.js) and the Track of the Week posters (events.js).
const STAFF_CHANNEL_ID = process.env.DISCORD_STAFF_CHANNEL_ID || '';

async function staffChannel(client, getGuild) {
  if (STAFF_CHANNEL_ID) return client.channels.fetch(STAFF_CHANNEL_ID);
  const guild = await getGuild();
  const id = guild.publicUpdatesChannelId;
  return id ? guild.channels.fetch(id) : null;
}

module.exports = { staffChannel, STAFF_CHANNEL_ID };
