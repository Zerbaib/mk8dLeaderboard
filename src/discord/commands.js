// Slash commands of the bot (except /event: src/discord/events.js, /profil: src/discord/profile.js)
const { PermissionFlagsBits, MessageFlags, SlashCommandBuilder } = require('discord.js');
const store = require('../db');
const eventsBot = require('./events');
const profileBot = require('./profile');
const E = require('./embeds');
const { bot, ROLE_IDS, ROLE_LABELS, rolesEnabled } = require('./bot');
const { dm, canModerate } = require('./review');
const { roleHolders, getGuild, syncRoles, syncMember } = require('./roles');
const { loadServerEmojis } = require('./emojis');

// ---------- Slash commands ----------
const ROLE_CHOICES = Object.entries(ROLE_LABELS).filter(([k]) => k !== 'mkc').map(([value, name]) => ({ name, value }));
// Admin commands: members with "Manage Roles" (or the admins of the site)
const canManageRoles = (interaction) => interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)
  || String(process.env.ADMIN_DISCORD_IDS || '').split(/[\s,]+/).includes(interaction.user.id);

const COMMANDS = [
  new SlashCommandBuilder().setName('verif')
    .setDescription('Get a 6-digit code to verify your time submission on the website'),
  new SlashCommandBuilder().setName('dm')
    .setDescription('Turn the optional private messages of the bot on or off (off by default)')
    .addStringOption((o) => o.setName('mode').setDescription('On or off (empty: show your current setting)')
      .addChoices({ name: 'On', value: 'on' }, { name: 'Off', value: 'off' })),
  new SlashCommandBuilder().setName('sync-roles')
    .setDescription('Moderators: update the leaderboard roles (WR, former WR, top 10, verified) now')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),
  new SlashCommandBuilder().setName('roles-check')
    .setDescription('Moderators: show which leaderboard roles a member should have and why they do not')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addUserOption((o) => o.setName('user').setDescription('Discord member to check').setRequired(true)),
  new SlashCommandBuilder().setName('manual-role')
    .setDescription('Admins: give a leaderboard role by hand (kept by the sync, its badge shows on the site)')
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
    if (!store.wantsDm(user.id)) {
      // Optional private messages off (default): the code in a reply only this user sees
      await ephemeral(codeCard());
    } else if (await dm(user.id, codeCard())) {
      await ephemeral('📩 I sent you a 6-digit code by DM. Enter it on the website.');
    } else {
      // DMs closed: show the code only to this user
      await ephemeral(codeCard("\n\n_(I couldn't DM you: your direct messages are closed for this server.)_"));
    }
    return;
  }

  if (interaction.commandName === 'dm') {
    const { user } = interaction;
    const mode = interaction.options.getString('mode');
    if (!mode) {
      await ephemeral(store.wantsDm(user.id)
        ? '🔔 Optional private messages are **on**. Use `/dm mode:Off` to stop them.'
        : '🔕 Optional private messages are **off**. Use `/dm mode:On` to be told when a time is received or rejected, or when someone passes you.');
      return;
    }
    store.setDm(user.id, mode === 'on');
    if (mode === 'off') {
      await ephemeral('🔕 Optional private messages are now **off**. You still get a DM when a time is approved, when you win a contest and when your private leaderboard ends.');
      return;
    }
    // A first message, to know at once if the DMs of this user are closed
    const sent = await dm(user.id, E.card({
      title: '🔔 Optional private messages turned on',
      color: E.COLORS.success,
      description: "You'll also get a message here when your times are received or rejected, and when someone passes or ties you "
        + `in the top ${store.TOP} of a track. \`/verif\` codes come here too.\n\nUse \`/dm mode:Off\` on the server to stop them.`,
    }));
    await ephemeral(sent ? '✅ Optional private messages are now **on**: I just sent you one.'
      : '⚠️ Optional private messages are now **on**, but I can\'t write to you: allow direct messages from this server in its privacy settings.');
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
    if (!ROLE_IDS[key]) { await ephemeral(`⚠️ The ${ROLE_LABELS[key]} role is not configured (.env, or the bot could not create it).`); return; }
    if (sub === 'add') {
      const added = store.addManualRole(target.id, key, interaction.user.username);
      await syncMember(target.id);
      await ephemeral(added
        ? `✅ <@${target.id}> now has **${ROLE_LABELS[key]}**, given by hand: the automatic sync will never remove it, and its badge shows on their player page.`
        : `<@${target.id}> already had **${ROLE_LABELS[key]}** given by hand.`);
    } else {
      const removed = store.removeManualRole(target.id, key);
      await syncMember(target.id);
      await ephemeral(removed
        ? `🗑️ Manual **${ROLE_LABELS[key]}** removed for <@${target.id}>: they keep it (and its badge) only if the leaderboard gives it to them.`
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
      `**Members intent:** ${bot.membersIntent ? '✅' : '❌'}`,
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
    if (!bot.membersIntent) { await ephemeral('⚠️ The "Server Members Intent" is not enabled for the bot: roles cannot be synced.'); return; }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await syncRoles();
    await interaction.editReply(E.toMessage({ title: '🔄 Roles updated', color: E.COLORS.success, description: r.summary }));
  }
}

module.exports = { handleCommand, COMMANDS };
