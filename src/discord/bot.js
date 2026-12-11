// Discord bot settings (.env) and its shared state (client, ready, members intent)
const paths = require('../config/paths');

const TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID;
const MOD_ROLE_ID = process.env.DISCORD_MOD_ROLE_ID; // optional
// Bot status (custom status shown under the bot's name)
const BOT_STATUS = process.env.DISCORD_BOT_STATUS || '🚀 go on mk8dxtimes.com';
const { SITE_URL: PUBLIC_URL } = require('../config/env');
const UPLOAD_DIR = paths.UPLOADS;
// Roles given automatically (optional): verified account, current record holder, former record holder, top 10
const ROLE_IDS = {
  verified: process.env.DISCORD_VERIFIED_ROLE_ID,
  wr: process.env.DISCORD_WR_ROLE_ID,
  formerWr: process.env.DISCORD_FORMER_WR_ROLE_ID,
  top10: process.env.DISCORD_TOP10_ROLE_ID,
  // Created by the bot itself, one per badge that has no role above (see BADGE_ROLES in roles.js)
  mkc: null, rr: null, nr: null, totw: null, progress: null, boc: null,
};
// Roles read instead of given: the badge goes to whoever has the role (src/discord/perks.js), created by the bot
const PERK_ROLE_IDS = { supporter: null };
const ROLE_LABELS = { verified: 'Verified', wr: 'WR holder', formerWr: 'Former WR', top10: 'Top 10', mkc: 'MKC',
  rr: 'Regional record', nr: 'National record', totw: 'Track of the Week', progress: 'Biggest Progress', boc: 'Battle of Countries' };
const ROLE_SYNC_HOURS = Number(process.env.ROLE_SYNC_HOURS || 48);
const rolesEnabled = () => Object.values(ROLE_IDS).some(Boolean);
const MAX_ATTACH = 8 * 1024 * 1024; // above this size we send a link instead of the file

const COLORS = { pending: 0xf5b301, approved: 0x2ecc71, rejected: 0xe74c3c };
const LABELS = { pending: '⏳ Pending review', approved: '✅ Approved', rejected: '❌ Rejected' };


const flag = (code) => (code && code.length === 2
  ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '');
// Shared state: set by start() in index.js
const bot = { client: null, ready: false, membersIntent: false };

module.exports = { bot, CHANNEL_ID, MOD_ROLE_ID, UPLOAD_DIR, MAX_ATTACH, COLORS, LABELS, flag, PUBLIC_URL, ROLE_IDS, PERK_ROLE_IDS, ROLE_LABELS, rolesEnabled, ROLE_SYNC_HOURS, TOKEN, BOT_STATUS };
