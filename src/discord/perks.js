// Discord badges read from the server (src/modules/badges.js): who boosts the server (Discord's own booster status) and
// who has the supporter role (given by hand by the staff to the donors, role created in roles.js).
// Kept in the database (table discord_perks) so the site can show them: read again from every member at start and
// at each role sync, and for one member when their roles or boost change, or when they leave.
// Needs the Server Members Intent: without it, nothing is read.
const store = require('../db');
const { bot, PERK_ROLE_IDS } = require('./bot');

const sqlDate = (d) => new Date(d).toISOString().slice(0, 19).replace('T', ' ');
const hasSupporter = (member) => Boolean(PERK_ROLE_IDS.supporter && member.roles.cache.has(PERK_ROLE_IDS.supporter));

// Every member of the server (Collection of GuildMember)
function fromMembers(members) {
  const humans = [...members.values()].filter((m) => !m.user.bot);
  store.setPerkHolders('booster', new Map(humans.filter((m) => m.premiumSince).map((m) => [m.id, sqlDate(m.premiumSince)])));
  if (PERK_ROLE_IDS.supporter) store.setPerkHolders('supporter', new Map(humans.filter(hasSupporter).map((m) => [m.id, null])));
}

// One member (left the server: member = null)
function fromMember(discordId, member) {
  store.setPerk(discordId, 'booster', member?.premiumSince ? sqlDate(member.premiumSince) : null);
  if (!PERK_ROLE_IDS.supporter) return;
  if (!member || !hasSupporter(member)) store.setPerk(discordId, 'supporter', null);
  else if (!store.perksOf(discordId).supporter) store.setPerk(discordId, 'supporter', sqlDate(Date.now()));
}

async function refresh() {
  if (!bot.membersIntent) return;
  try {
    const { getGuild } = require('./roles');
    const guild = await getGuild();
    fromMembers(await guild.members.fetch());
  } catch (e) {
    console.error('[perks] Could not read the boosters / supporters:', e.message);
  }
}

// Live updates (boost started / ended, supporter role given / removed, member left)
function watch(client) {
  if (!bot.membersIntent) return;
  const { Events } = require('discord.js');
  const ours = async (member) => member.guild.id === (await require('./roles').getGuild()).id;
  const safe = (fn) => (...args) => fn(...args).catch((e) => console.error('[perks]', e.message));
  client.on(Events.GuildMemberUpdate, safe(async (_, member) => { if (!member.user.bot && await ours(member)) fromMember(member.id, member); }));
  client.on(Events.GuildMemberRemove, safe(async (member) => { if (await ours(member)) fromMember(member.id, null); }));
}

module.exports = { refresh, watch, fromMembers, fromMember };
