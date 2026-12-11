// Discord bot: starts it and gives the rest of the site what it needs (review, private messages, roles)
const { Client, GatewayIntentBits, Events, MessageFlags, ActivityType } = require('discord.js');
const store = require('../db');
const eventsBot = require('./events');
const { bot, TOKEN, CHANNEL_ID, BOT_STATUS } = require('./bot');
const { buildEmbed, buildButtons, dm, notifyPending, notifySubmission } = require('./review');
const { handleInteraction } = require('./interactions');
const { COMMANDS } = require('./commands');
const { ensureBadgeRoles, getGuild, syncRoles, syncMember, scheduleRoleSync } = require('./roles');
const { ensureBadgeEmojis, loadServerEmojis } = require('./emojis');

// Sends the verified submissions that arrived while the bot was offline
async function sendBacklog() {
  const subs = store.unsentSubmissions();
  for (const sub of subs) await notifySubmission(sub);
  if (subs.length) console.log(`[discord] ${subs.length} waiting submission(s) sent to the moderators.`);
}

async function registerCommands() {
  const channel = await bot.client.channels.fetch(CHANNEL_ID);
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
  bot.membersIntent = withMembers;
  bot.client = new Client({
    intents: withMembers ? [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildInvites]
      : [GatewayIntentBits.Guilds, GatewayIntentBits.GuildInvites],
    // Set at login and re-sent automatically on every reconnection
    presence: { status: 'online', activities: [{ type: ActivityType.Custom, name: 'Custom Status', state: BOT_STATUS }] },
  });
  bot.client.once(Events.ClientReady, (c) => {
    bot.ready = true;
    console.log(`[discord] Logged in as ${c.user.tag}`);
    registerCommands().catch((e) => console.error('[discord] Could not register slash commands:', e.message));
    sendBacklog().catch((e) => console.error('[discord] Could not send waiting submissions:', e.message));
    ensureBadgeRoles().finally(() => { scheduleRoleSync(); require('./perks').refresh(); });
    require('./perks').watch(bot.client); // booster / supporter badges kept up to date
    require('./roles').watchManualRoles(bot.client); // badge roles given / taken by hand on Discord: the badge follows
    require('../modules/mkc').onChange((discordId) => syncMember(discordId)); // MKC profile found or gone: role at once
    eventsBot.init({ client: bot.client, getGuild, dm });
    require('./updateNotify').init({ client: bot.client, getGuild }); // update results in the staff channel
    ensureBadgeEmojis().finally(loadServerEmojis);
    setInterval(loadServerEmojis, 10 * 60 * 1000).unref();
  });
  // Someone joins the server: if they already have an account on the site, they get their roles right away
  bot.client.on(Events.GuildMemberAdd, (member) => { syncMember(member.id); });
  bot.client.on(Events.InteractionCreate, (interaction) => {
    handleInteraction(interaction).catch((err) => {
      console.error('[discord] Interaction error:', err);
      if (interaction.isRepliable() && !interaction.replied) {
        interaction.reply({ ...E.toMessage('⚠️ Something went wrong.'), flags: MessageFlags.Ephemeral }).catch(() => {});
      }
    });
  });
  try {
    await bot.client.login(TOKEN);
  } catch (e) {
    if (withMembers && /disallowed intents/i.test(e.message)) {
      console.error('[roles] The bot is not allowed to see the server members. Enable "Server Members Intent" in the Developer Portal '
        + '(your application > Bot > Privileged Gateway Intents). The bot starts without automatic roles.');
      bot.client.destroy();
      return start(false);
    }
    throw e;
  }
}

const isEnabled = () => Boolean(TOKEN && CHANNEL_ID);

module.exports = { start, isEnabled, dm, notifySubmission, notifyPending, syncMember, syncRoles, buildEmbed, buildButtons, handleInteraction, COMMANDS };
