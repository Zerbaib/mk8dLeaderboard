// Every message of the Discord bot is an embed: helpers shared by discord.js, eventsBot.js, webhook.js and server.js
const { EmbedBuilder } = require('discord.js');
const trackImages = require('../images/trackImages');

const { TRACK_BY_ID } = require('../game/tracks');
const { PUBLIC_URL } = require('../config/env');
// Discord downloads the images itself: only a public https address works
const IS_PUBLIC = /^https:\/\//.test(PUBLIC_URL);

const COLORS = {
  brand: 0xffc928, info: 0x2d8cff, success: 0x2ecc71, warn: 0xf5b301, error: 0xe74c3c, alert: 0xff8a00,
};

const absolute = (u) => (u && IS_PUBLIC ? (/^https?:\/\//.test(u) ? u : `${PUBLIC_URL}${u}`) : null);

// Public address of the track image (public/img/tracks/<id>.<ext>), or null
function trackImage(trackId) {
  if (!trackId) return null;
  const t = { id: trackId, sharedImage: TRACK_BY_ID[trackId]?.sharedImage };
  trackImages.scan([t]);
  return absolute(t.image);
}

// Public address of the share image of an approved time (/share/<id>.png), or null
function shareImage(subId, format = 'post') {
  let enabled = false;
  try { enabled = require('../images/share').enabled; } catch { /* sharp missing */ }
  return enabled ? absolute(`/share/${subId}.png?format=${format}&lang=en&v=${Date.now().toString(36)}`) : null;
}

// Preview image of a page (/og/...png), given by server.js once the pages are ready
let pageImageResolver = () => null;
const setPageImageResolver = (fn) => { pageImageResolver = fn; };
function pageImage(pathname) {
  try { return absolute(pageImageResolver(pathname)); } catch { return null; }
}

// Custom emojis of the server (blueShell, redShell, first, second, third, coin, 150, 200), filled by discord.js.
// Custom emojis only show in the description and the field values of an embed (not in titles, field names or footers).
const FALLBACK = {
  blueshell: '🔵', redshell: '🔴', first: '🥇', second: '🥈', third: '🥉', coin: '🪙',
};
let serverEmojis = new Map(); // lowercase name -> '<:name:id>'
const setServerEmojis = (map) => { serverEmojis = map; };
function em(name) {
  return serverEmojis.get(String(name).toLowerCase()) || FALLBACK[String(name).toLowerCase()] || '';
}
// "150cc" with the emoji of the class when the server has it
const cc = (value) => (serverEmojis.has(String(value)) ? `${em(value)}` : `${value}cc`);
// Medal of a place (1, 2, 3), or "#4"
const medal = (rank) => ({ 1: em('first'), 2: em('second'), 3: em('third') }[rank] || `**#${rank}**`);

// Color guessed from the first emoji of a text (for the short replies)
function colorOf(text) {
  const s = String(text || '').trim();
  if (/^(⛔|❌)/u.test(s)) return COLORS.error;
  if (/^⚠️/u.test(s)) return COLORS.warn;
  if (/^(✅|🔗|🔄|📩|🏆|🗑️)/u.test(s)) return COLORS.success;
  if (/^⏳/u.test(s)) return COLORS.warn;
  return COLORS.info;
}

const cut = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s);

// Builds an embed: { title, description, color, url, image, thumbnail, fields, footer, timestamp }
function card(o = {}) {
  const e = new EmbedBuilder().setColor(o.color ?? colorOf(o.title || o.description));
  if (o.title) e.setTitle(cut(o.title, 256));
  if (o.description) e.setDescription(cut(o.description, 4096));
  if (o.url) e.setURL(o.url);
  if (o.image) e.setImage(o.image);
  if (o.thumbnail) e.setThumbnail(o.thumbnail);
  if (o.fields?.length) e.addFields(o.fields.filter((f) => f && f.value).slice(0, 25).map((f) => ({ ...f, name: cut(f.name, 256), value: cut(String(f.value), 1024) })));
  if (o.footer) e.setFooter({ text: cut(o.footer, 2048) });
  if (o.timestamp) e.setTimestamp(o.timestamp === true ? new Date() : o.timestamp);
  return e;
}

// Turns anything (text, embed, card options or a full message) into a message with embeds only
function toMessage(content) {
  if (content instanceof EmbedBuilder) return { embeds: [content] };
  if (typeof content === 'string') return { embeds: [card({ description: content })] };
  if (content && (content.embeds || content.files || content.components)) {
    if (content.content && !content.embeds) return { ...content, content: undefined, embeds: [card({ description: content.content })] };
    return content;
  }
  return { embeds: [card(content)] };
}

module.exports = {
  COLORS, IS_PUBLIC, PUBLIC_URL, card, em, cc, medal, setServerEmojis, toMessage, colorOf, absolute, trackImage, shareImage, pageImage, setPageImageResolver,
};
