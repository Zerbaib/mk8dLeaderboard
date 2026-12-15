// Automatic roles (verified, WR, former WR, top 10, and one per badge) given from the leaderboard and the badges
const store = require('../db');
const { bot, CHANNEL_ID, ROLE_IDS, PERK_ROLE_IDS, ROLE_LABELS, ROLE_SYNC_HOURS, rolesEnabled } = require('./bot');

// ---------- Automatic roles ----------
// Leaderboard roles + MKC: Discord accounts with a visible MKCentral profile (src/modules/mkc.js)
function roleHolders() {
  const holders = store.roleHolders();
  holders.mkc = require('../modules/mkc').holders();
  return holders;
}

// Badge roles: created by the bot, one per badge that has no role of its own in .env, with the badge's colour and
// icon (when the server can show role icons, boost level 2). No permission, not mentionable, not shown as its own
// group in the member list (no hoist). An existing role with the same name (emoji and case ignored) is used.
// Their settings are enforced at every start; their IDs are kept in the database (kv "<key>_role_id").
// The record roles follow the leaderboards; the contest ones are kept for good, like the badges. The supporter role
// works the other way: the staff gives it, the badge follows it.
const BADGE_ROLES = [
  { key: 'mkc', name: 'MKC', enabled: () => require('../modules/mkc').ENABLED },
  { key: 'rr', name: '🗺️ Regional record holder' },
  { key: 'nr', name: '🏠 National record holder' },
  { key: 'totw', type: 'track' },
  { key: 'progress', type: 'progress' },
  { key: 'boc', type: 'countries' },
  // Given by hand by the staff (donors); the bot reads it for the badge but never gives or removes it (perks.js)
  { key: 'supporter', name: '💖 Supporter', perk: true },
];
const roleName = (def) => def.name || require('../modules/events').TYPES[def.type].role;
const plain = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

async function ensureBadgeRole(guild, def, below) {
  const badges = require('../modules/badges');
  const badge = badges.BADGES.find((b) => b.id === def.key);
  const name = roleName(def);
  const color = parseInt(badge.color.slice(1), 16);
  const reason = `MK8DX Times: role of the players with the ${badge.name} badge`;
  let role = guild.roles.cache.get(store.kvGet(`${def.key}_role_id`) || '')
    || guild.roles.cache.find((r) => !r.managed && plain(r.name) === plain(name));
  let created = false;
  if (!role) {
    role = await guild.roles.create({ name, colors: { primaryColor: color }, permissions: [], hoist: false, mentionable: false, reason });
    created = true;
    console.log(`[roles] Role "${name}" created`);
  } else {
    const edits = {};
    if (role.colors?.primaryColor !== color) edits.colors = { primaryColor: color };
    if (role.permissions.bitfield !== 0n) edits.permissions = [];
    if (role.mentionable) edits.mentionable = false;
    if (role.hoist) edits.hoist = false; // not shown as its own group in the member list
    if (Object.keys(edits).length) await role.edit({ ...edits, reason });
  }
  store.kvSet(`${def.key}_role_id`, role.id);
  (def.perk ? PERK_ROLE_IDS : ROLE_IDS)[def.key] = role.id;
  if (guild.features.includes('ROLE_ICONS') && (!role.icon || store.kvGet(`${def.key}_role_icon`) !== badges.iconVersion(badge))) {
    await role.setIcon(badges.iconFile(badge), reason)
      .then(() => store.kvSet(`${def.key}_role_icon`, badges.iconVersion(badge)))
      .catch((e) => console.warn(`[roles] Could not set the icon of "${role.name}": ${e.message}`));
  }
  // MKC: always just above the verified role; a new badge role: placed there once, then left where the staff puts it
  if ((created || def.key === 'mkc') && below && role.position !== below.position + 1) {
    const me = await guild.members.fetchMe();
    if (below.position + 1 < me.roles.highest.position) {
      await role.setPosition(below.position + 1, { reason }).catch((e) => console.warn(`[roles] Could not move "${role.name}": ${e.message}`));
    }
  }
  return role;
}

// Creates / checks every badge role (at start, and before a contest gives its role)
async function ensureBadgeRoles() {
  try {
    const guild = await getGuild();
    await guild.roles.fetch();
    const below = ROLE_IDS.verified && guild.roles.cache.get(ROLE_IDS.verified);
    // last ones first: each new role goes just above the verified role, so they end up in this list's order
    for (const def of [...BADGE_ROLES].reverse()) {
      if (def.enabled && !def.enabled()) continue;
      await ensureBadgeRole(guild, def, below)
        .catch((e) => console.error(`[roles] Role "${roleName(def)}" not available (the bot needs "Manage Roles"): ${e.message}`));
    }
  } catch (e) {
    console.error(`[roles] Badge roles not available: ${e.message}`);
  }
}
async function getGuild() {
  const channel = await bot.client.channels.fetch(CHANNEL_ID);
  return channel.guild;
}

// Every member of the server, in one request shared by everyone who asks at the same time (role sync, booster badges,
// server statistics): Discord allows this request (gateway opcode 8) only about once every 30 s per server.
// A fresh list is reused for 60 s; when Discord asks to wait anyway, the request is sent again after that wait.
let membersReq = null;
let membersAt = 0;
let membersList = null;
function fetchAllMembers(guild) {
  if (membersList && Date.now() - membersAt < 60 * 1000) return Promise.resolve(membersList);
  if (membersReq) return membersReq;
  membersReq = (async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        membersList = await guild.members.fetch();
        membersAt = Date.now();
        return membersList;
      } catch (e) {
        const wait = /rate limited/i.test(e.message) ? Number(e.data?.retry_after ?? (e.message.match(/after ([\d.]+)/) || [])[1]) : NaN;
        if (attempt >= 2 || !Number.isFinite(wait)) throw e;
        await new Promise((r) => { setTimeout(r, Math.ceil(wait * 1000) + 1000); });
      }
    }
  })().finally(() => { membersReq = null; });
  return membersReq;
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
    const members = await fetchAllMembers(guild);
    require('./perks').fromMembers(members); // booster / supporter badges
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

// Roles given or taken by hand in Discord (not by the bot): a badge role given to someone the leaderboard doesn't give it
// to becomes a role given by hand (like /manual-role: kept for good, and its badge shows on the site); removing a role
// given by hand removes it from the list (the leaderboard decides again).
const LINKED_ROLES = ['wr', 'formerWr', 'top10', 'rr', 'nr', 'totw', 'progress', 'boc'];
async function onMemberRoles(before, member) {
  if (member.user.bot || before.partial || member.guild.id !== (await getGuild()).id) return;
  const changed = LINKED_ROLES.filter((k) => ROLE_IDS[k] && before.roles.cache.has(ROLE_IDS[k]) !== member.roles.cache.has(ROLE_IDS[k]));
  if (!changed.length) return;
  const holders = roleHolders();
  const manual = new Set(store.listManualRoles().filter((r) => r.discord_id === member.id).map((r) => r.role_key));
  for (const key of changed) {
    if (member.roles.cache.has(ROLE_IDS[key])) {
      if (holders[key].has(member.id)) continue; // given by the bot (or already given by hand)
      store.addManualRole(member.id, key, 'Discord');
      console.log(`[roles] ${ROLE_LABELS[key]} given by hand to ${member.user.tag} on Discord: kept, badge shown`);
    } else if (manual.has(key)) {
      store.removeManualRole(member.id, key);
      console.log(`[roles] ${ROLE_LABELS[key]} removed by hand from ${member.user.tag} on Discord: no longer given by hand`);
    }
  }
}
function watchManualRoles(client) {
  if (!bot.membersIntent) return;
  const { Events } = require('discord.js');
  client.on(Events.GuildMemberUpdate, (before, member) => { onMemberRoles(before, member).catch((e) => console.error('[roles] Manual role:', e.message)); });
}

module.exports = { syncMember, roleHolders, getGuild, fetchAllMembers, syncRoles, ensureBadgeRoles, scheduleRoleSync, watchManualRoles };
