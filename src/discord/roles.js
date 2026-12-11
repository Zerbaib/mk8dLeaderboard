// Automatic roles (verified, WR, former WR, top 10, MKC) given from the leaderboard
const store = require('../db');
const { bot, CHANNEL_ID, ROLE_IDS, ROLE_LABELS, MKC_COLOR, ROLE_SYNC_HOURS, rolesEnabled } = require('./bot');

// ---------- Automatic roles ----------
// Leaderboard roles + MKC: Discord accounts with a visible MKCentral profile (src/modules/mkc.js)
function roleHolders() {
  const holders = store.roleHolders();
  holders.mkc = require('../modules/mkc').holders();
  return holders;
}

// MKC role: created by the bot, MKCentral green, no permission, not mentionable, not shown as its own group in the
// member list (no hoist), just above the verified role.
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
      if (role.hoist) edits.hoist = false; // not shown as its own group in the member list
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
  const channel = await bot.client.channels.fetch(CHANNEL_ID);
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
  if (!bot.ready || !rolesEnabled() || !discordId) return;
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
  if (!rolesEnabled() || !bot.membersIntent) return;
  const check = () => {
    const last = Number(store.kvGet('roles_synced_at') || 0);
    if (Date.now() - last >= ROLE_SYNC_HOURS * 3600000) {
      syncRoles().catch((e) => console.error('[roles] Sync failed:', e.message));
    }
  };
  setTimeout(check, 30 * 1000).unref();
  setInterval(check, 60 * 60 * 1000).unref();
}

module.exports = { syncMember, roleHolders, getGuild, syncRoles, ensureMkcRole, scheduleRoleSync };
