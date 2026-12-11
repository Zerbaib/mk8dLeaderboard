// /profil: public card of a player in Discord (points, ranking, top 5 times by points), with a button that switches
// between 150cc and 200cc. The button works for 5 minutes, then it is removed (no work for the bot afterwards).
const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const store = require('../db');
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
const E = require('./embeds');
const { COUNTRY_BY_CODE, REGION_BY_ID } = require('../game/countries');

const BUTTON_LIFE = 5 * 60 * 1000;
const PREFIX = 'mk8p:'; // mk8p:<playerId>:<cc>:<Discord ID of the author of the command>

const COMMAND = new SlashCommandBuilder().setName('profil')
  .setDescription('Show a player\'s profile and best times (150cc / 200cc)')
  .addUserOption((o) => o.setName('user').setDescription('Discord member linked to a player on the site'))
  .addStringOption((o) => o.setName('player').setDescription('Player name on the site').setAutocomplete(true).setMaxLength(32));

// 🇫🇷 from "FR"
const flag = (code) => (/^[A-Z]{2}$/.test(code || '') ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '🏳️');
const num = (n) => Math.round(n).toLocaleString('en-US');
const playerPath = (name, cc) => `/player/${encodeURIComponent(String(name).toLowerCase())}${cc === 200 ? '?cc=200' : ''}`;

// Button showing the other engine class, with its server emoji when there is one
function toggleRow(playerId, cc, authorId) {
  const other = cc === 150 ? 200 : 150;
  const button = new ButtonBuilder().setCustomId(`${PREFIX}${playerId}:${other}:${authorId}`).setStyle(ButtonStyle.Secondary).setLabel(`Show ${other}cc`);
  const emoji = E.em(String(other));
  if (/^<a?:\w+:\d+>$/.test(emoji)) button.setEmoji(emoji);
  return new ActionRowBuilder().addComponents(button);
}

function buildMessage(playerId, cc, { avatar = null, withButton = true, authorId = '' } = {}) {
  const profile = store.playerProfile(playerId);
  if (!profile) return null;
  const { player: p, records, badges = [] } = profile;
  const list = records.filter((r) => r.cc === cc).sort((a, b) => b.points - a.points);
  const top = list.slice(0, 5);
  const points = list.reduce((a, r) => a + r.points, 0);
  const wrs = list.filter((r) => r.world_rank === 1).length;
  const top10 = list.filter((r) => r.world_rank <= 10).length;
  const ranking = store.playerRanking({ cc, limit: 100000 });
  const rank = ranking.findIndex((r) => r.player_id === p.id) + 1;

  const country = COUNTRY_BY_CODE[p.country];
  const lines = [
    `${flag(p.country)} ${country ? country.name : p.country} · ${REGION_BY_ID[p.region]?.name || 'Other'}`,
  ];
  // Badges (src/modules/badges.js): server emoji of the badge (named like the badge), then its text and count.
  // One line per badge: its emojis side by side with no space (a long tag is cut into several emojis), so that
  // Discord never wraps the tag in the middle.
  const label = (b) => [b.text || (b.country ? COUNTRY_BY_CODE[b.country]?.name || b.country : '') || (b.region ? REGION_BY_ID[b.region]?.name || '' : ''),
    b.count > 1 ? `×${b.count}` : ''].filter(Boolean).join(' ');
  const icon = (b) => {
    const parts = (b.emojis || [b.emoji]).map((n) => E.em(n));
    return parts.every(Boolean) ? parts.join('') : b.fallback || b.tag;
  };
  for (const b of badges.filter((x) => x.extra || x.url)) {
    const main = b.url ? `[${label(b)}](${b.url})` : label(b);
    const extra = b.extra ? ` · ${b.extra.url ? `[${[b.extra.tag, b.extra.text].filter(Boolean).join(' ')}](${b.extra.url})` : [b.extra.tag, b.extra.text].filter(Boolean).join(' ')}` : '';
    lines.push(`${icon(b)} ${main}${extra}`);
  }
  const others = badges.filter((x) => !x.extra && !x.url);
  for (const b of others) lines.push(`${icon(b)}${label(b) ? ` ${label(b)}` : ''}`);
  lines.push('', `### ${E.cc(cc)} Best times`);
  if (top.length) {
    for (const r of top) {
      const place = r.world_rank <= 3 ? E.medal(r.world_rank) : `\`#${r.world_rank}\``;
      const track = store.TRACK_BY_ID[r.track_id];
      const tName = track ? track.name : r.track_id;
      const tUrl = E.absolute(`/track/${r.track_id}/${cc}cc`);
      lines.push(`${place} ${tUrl ? `[${tName}](${tUrl})` : `**${tName}**`} · **${store.formatTime(r.time_ms)}** · ${num(r.points)} pts`);
    }
    if (list.length > 5) lines.push(`*…and ${list.length - 5} more track${list.length - 5 > 1 ? 's' : ''}*`);
  } else {
    lines.push(`No approved time in ${cc}cc yet.`);
  }

  const url = E.absolute(playerPath(p.name, cc));
  const embed = E.card({
    title: `${p.name} — ${cc}cc`,
    url,
    description: lines.join('\n'),
    color: E.COLORS.brand,
    // profile picture chosen on the site (src/modules/avatars.js), else the Discord avatar
    thumbnail: p.avatar ? `${PUBLIC_URL}${p.avatar}` : avatar,
    image: list.length ? E.pageImage(playerPath(p.name, cc)) : null,
    fields: [
      { name: 'Points', value: `${E.cc(cc)} **${num(points)}**`, inline: true },
      { name: 'Ranking', value: rank ? `**#${rank}** of ${num(ranking.length)}` : '—', inline: true },
      { name: 'Tracks', value: `**${list.length}**/96`, inline: true },
      { name: 'Records', value: `${wrs ? `${E.medal(1)} ` : ''}**${wrs}**`, inline: true },
      { name: 'Top 10', value: `**${top10}** track${top10 === 1 ? '' : 's'}`, inline: true },
    ],
    footer: withButton ? 'The class button works for 5 minutes, for the author of the command' : 'mk8dxtimes.com',
  });
  return { embeds: [embed], components: withButton ? [toggleRow(p.id, cc, authorId)] : [] };
}

async function avatarOf(client, discordId) {
  if (!discordId) return null;
  try { return (await client.users.fetch(discordId)).displayAvatarURL({ size: 128 }); } catch { return null; }
}

async function handle(interaction) {
  const user = interaction.options.getUser('user');
  const name = interaction.options.getString('player');
  let player;
  if (name) player = store.db.prepare('SELECT id, discord_id FROM players WHERE name = ? COLLATE NOCASE').get(name.trim());
  else {
    const target = user || interaction.user;
    player = store.db.prepare('SELECT id, discord_id FROM players WHERE discord_id = ?').get(target.id);
  }
  if (!player) {
    const who = name ? `No player named **${name}** on the site.`
      : user ? `<@${user.id}> has no player linked to their Discord account.`
        : 'Your Discord account is not linked to a player yet: log in on the site or use `/verif` with a time.';
    await interaction.reply({ ...E.toMessage(`⚠️ ${who}`), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    return;
  }
  // 150cc by default, 200cc when the player has no 150cc time
  const has150 = store.db.prepare(`SELECT 1 FROM submissions WHERE player_id = ? AND status = 'approved' AND cc = 150 LIMIT 1`).get(player.id);
  const has200 = store.db.prepare(`SELECT 1 FROM submissions WHERE player_id = ? AND status = 'approved' AND cc = 200 LIMIT 1`).get(player.id);
  const cc = !has150 && has200 ? 200 : 150;
  const avatar = await avatarOf(interaction.client, player.discord_id);
  await interaction.reply({ ...buildMessage(player.id, cc, { avatar, authorId: interaction.user.id }), allowedMentions: { parse: [] } });
  // the button is removed after 5 minutes (the reply can be edited for 15 minutes)
  setTimeout(async () => {
    try {
      const msg = await interaction.fetchReply();
      const cur = msg.embeds[0]?.url?.includes('cc=200') ? 200 : 150;
      await interaction.editReply({ ...buildMessage(player.id, cur, { avatar, withButton: false }) });
    } catch { /* message deleted */ }
  }, BUTTON_LIFE).unref();
}

async function button(interaction) {
  const [, rawId, rawCc, authorId] = interaction.customId.split(':');
  // only the member who ran /profil can switch the class
  if (authorId && interaction.user.id !== authorId) {
    await interaction.reply({ ...E.toMessage('⛔ Only the member who used this command can switch the class: use `/profil` yourself.'), flags: MessageFlags.Ephemeral });
    return;
  }
  if (Date.now() - interaction.message.createdTimestamp > BUTTON_LIFE) {
    await interaction.update({ components: [] }).catch(() => {});
    await interaction.followUp({ ...E.toMessage('⏳ This button has expired: use `/profil` again.'), flags: MessageFlags.Ephemeral });
    return;
  }
  const cc = Number(rawCc) === 200 ? 200 : 150;
  const thumb = interaction.message.embeds[0]?.thumbnail?.url;
  const msg = buildMessage(Number(rawId), cc, { avatar: /^https:\/\//.test(thumb || '') ? thumb : null, authorId: interaction.user.id });
  if (!msg) { await interaction.update({ components: [] }); return; }
  await interaction.update(msg);
}

async function autocomplete(interaction) {
  const q = String(interaction.options.getFocused() || '').trim();
  const rows = store.searchPlayers(q).slice(0, 25);
  await interaction.respond(rows.map((r) => ({ name: `${r.name} (${r.country})`.slice(0, 100), value: r.name.slice(0, 100) }))).catch(() => {});
}

module.exports = { COMMAND, PREFIX, handle, button, autocomplete, buildMessage };
