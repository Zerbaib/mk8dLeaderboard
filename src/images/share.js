// Image of a single time, made to be shared on Instagram, Snapchat, X, TikTok... (Share button of the site).
// Two formats: "post" (1080x1350, 4:5) and "story" (1080x1920, 9:16). English or French texts.
const theme = require('../config/theme');
const fs = require('fs');
const path = require('path');
const og = require('./og');
const store = require('../db');
const { gameOfTrack } = require('../game/tracks');
const { GAME_BY_ID } = require('../game/games');

const { sharp, text, xml, ROOT, FLAGS } = og;
const W = 1080;
const SIZES = { post: 1350, story: 1920 };
const fmtTime = (ms) => store.formatTime(ms);
const gapText = (ms) => `+${(ms / 1000).toFixed(3)}`;
const pub = (url) => (url ? path.join(ROOT, 'public', decodeURIComponent(url.split('?')[0])) : null);

const TEXTS = {
  en: { wr: 'WORLD RECORD', of: (r, n) => `#${r} OF ${n}`, players: (n) => `${n} player${n > 1 ? 's' : ''} ranked`, gap: 'to the record', tie: 'TIED WORLD RECORD' },
  fr: { wr: 'RECORD DU MONDE', of: (r, n) => `${r}${r === 1 ? 'er' : 'e'} SUR ${n}`, players: (n) => `${n} joueur${n > 1 ? 's' : ''} classé${n > 1 ? 's' : ''}`, gap: 'du record', tie: 'RECORD DU MONDE (ÉGALITÉ)' },
};

// info: from store.shareInfo; meta: the META of the game (track and part images); lang: 'en' | 'fr'
async function render(info, meta, format = 'post', lang = 'en') {
  const THEME = theme.colors();
  const H = SIZES[format] || SIZES.post;
  const story = format === 'story';
  const T = TEXTS[lang] || TEXTS.en;
  const { FONT_TITLE, FONT_TEXT } = og.fonts();
  const { brand: brandName } = GAME_BY_ID[meta.game];
  const track = meta.tracks.find((t) => t.id === info.track_id) || { name: info.track_id, cup: '' };
  const trackName = lang === 'fr' ? track.nameFr || track.name : track.name;
  const cupName = lang === 'fr' ? track.cupFr || track.cup : track.cup;
  const M = 64; const inner = W - 2 * M;
  const layers = [];

  // Background: the site's colours, with the track image blurred behind
  const bg = Buffer.from(`<svg width="${W}" height="${H}"><defs>
    <radialGradient id="a" cx=".05" cy="0" r=".9"><stop offset="0" stop-color="${THEME['glow-1']}" stop-opacity=".40"/><stop offset="1" stop-color="${THEME['glow-1']}" stop-opacity="0"/></radialGradient>
    <radialGradient id="b" cx="1" cy="1" r=".9"><stop offset="0" stop-color="${THEME['glow-2']}" stop-opacity=".18"/><stop offset="1" stop-color="${THEME['glow-2']}" stop-opacity="0"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="${THEME.bg}"/><rect width="${W}" height="${H}" fill="url(#a)"/><rect width="${W}" height="${H}" fill="url(#b)"/></svg>`);
  const base = sharp(bg);
  const trackImg = pub(track.image);
  const hasImg = trackImg && fs.existsSync(trackImg);
  if (hasImg) {
    const blurred = await sharp(trackImg).resize(W, H, { fit: 'cover' }).blur(30).modulate({ brightness: 0.45 }).png().toBuffer();
    layers.push({ input: blurred, blend: 'over' });
    layers.push({ input: Buffer.from(`<svg width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${THEME.bg}" fill-opacity=".55"/></svg>`) });
  }

  // Header: logo, brand, domain
  let y = story ? 120 : 56;
  const logo = path.join(ROOT, 'public', 'logo.png');
  if (fs.existsSync(logo)) layers.push({ input: await sharp(logo).resize(76, 76, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(), left: M, top: y });
  const brand = await text('<span foreground="' + THEME.text + '">' + brandName + '</span><span foreground="' + THEME.yellow + '">Times</span>', { font: 'Russo One', fontfile: FONT_TITLE, size: 42 });
  layers.push({ input: brand.data, left: M + 92, top: y + 38 - Math.round(brand.info.height / 2) });
  const domain = await text('<span foreground="' + THEME['text-2'] + '">mk8dxtimes.com</span>', { font: 'Inter', fontfile: FONT_TEXT, size: 30 });
  layers.push({ input: domain.data, left: W - M - domain.info.width, top: y + 38 - Math.round(domain.info.height / 2) });
  y += story ? 150 : 116;
  const contentFrom = layers.length;

  // Track picture, rounded, with the engine class
  const imgH = Math.round(inner * 9 / 16);
  const radius = 32;
  const mask = Buffer.from(`<svg width="${inner}" height="${imgH}"><rect width="${inner}" height="${imgH}" rx="${radius}" ry="${radius}"/></svg>`);
  const card = hasImg
    ? await sharp(trackImg).resize(inner, imgH, { fit: 'cover' }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
    : await sharp(Buffer.from(`<svg width="${inner}" height="${imgH}"><rect width="${inner}" height="${imgH}" rx="${radius}" fill="${THEME.card}"/></svg>`)).png().toBuffer();
  layers.push({ input: card, left: M, top: y });
  layers.push({ input: Buffer.from(`<svg width="${inner}" height="${imgH}"><rect x="1.5" y="1.5" width="${inner - 3}" height="${imgH - 3}" rx="${radius}" fill="none" stroke="#ffffff" stroke-opacity=".18" stroke-width="3"/></svg>`), left: M, top: y });
  const ccText = await text(`<span foreground="${THEME.bg}">${info.cc}cc</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size: 36 });
  const pillW = ccText.info.width + 44; const pillH = ccText.info.height + 22;
  layers.push({ input: Buffer.from(`<svg width="${pillW}" height="${pillH}"><rect width="${pillW}" height="${pillH}" rx="${pillH / 2}" fill="${THEME.yellow}"/></svg>`), left: M + 24, top: y + 24 });
  layers.push({ input: ccText.data, left: M + 24 + 22, top: y + 24 + 11 });
  y += imgH + (story ? 70 : 40);

  // Cup and track name
  const kicker = await text(`<span foreground="${THEME.yellow}">${xml(String(cupName).toUpperCase())}</span>`, { font: 'Inter', fontfile: FONT_TEXT, size: 30, width: inner });
  layers.push({ input: kicker.data, left: M, top: y }); y += kicker.info.height + 10;
  const titleSize = trackName.length > 26 ? 54 : 66;
  const title = await text(`<span foreground="#ffffff">${xml(trackName)}</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size: titleSize, width: inner });
  layers.push({ input: title.data, left: M, top: y }); y += title.info.height + (story ? 40 : 18);

  // The time
  const time = await text(`<span foreground="${THEME.yellow}">${fmtTime(info.time_ms)}</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size: story ? 190 : 160 });
  layers.push({ input: time.data, left: M - 6, top: y }); y += time.info.height + (story ? 46 : 24);

  // Player: flag and name
  let nameLeft = M; let nameTop = y; let flagBottom = y;
  const flagFile = info.country && path.join(FLAGS, `${info.country.toLowerCase()}.svg`);
  if (flagFile && fs.existsSync(flagFile)) {
    const { flagTop, textTop } = await og.alignFlag(y, 54, 'Inter', FONT_TEXT, 52);
    layers.push({ input: await sharp(flagFile, { density: 300 }).resize(72, 54).png().toBuffer(), left: M, top: flagTop });
    nameLeft = M + 92; nameTop = textTop; flagBottom = flagTop + 54;
  }
  const name = await text(`<span foreground="${THEME.text}">${xml(info.name)}</span>`, { font: 'Inter', fontfile: FONT_TEXT, size: 52, width: W - nameLeft - M });
  layers.push({ input: name.data, left: nameLeft, top: nameTop }); y = Math.max(nameTop + name.info.height, flagBottom) + (story ? 44 : 26);

  // Rank badge (+ gap to the record)
  const isWr = info.rank === 1;
  const tie = isWr && info.tied;
  const badgeLabel = isWr ? (tie ? T.tie : T.wr) : T.of(info.rank, info.total);
  const badgeText = await text(`<span foreground="${isWr ? THEME.bg : THEME.text}">${xml(badgeLabel)}</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size: 38 });
  const bW = badgeText.info.width + 56; const bH = badgeText.info.height + 30;
  layers.push({ input: Buffer.from(`<svg width="${bW}" height="${bH}"><rect width="${bW}" height="${bH}" rx="18" fill="${isWr ? THEME.yellow : THEME['card-2']}" ${isWr ? '' : `stroke="${THEME.line}" stroke-width="2"`}/></svg>`), left: M, top: y });
  layers.push({ input: badgeText.data, left: M + 28, top: y + 15 });
  const sub = await text(`<span foreground="${THEME['text-2']}">${xml(isWr ? T.players(info.total) : `${gapText(info.time_ms - info.wr_ms)} ${T.gap}`)}</span>`, { font: 'Inter', fontfile: FONT_TEXT, size: 32 });
  layers.push({ input: sub.data, left: M + bW + 24, top: y + Math.round((bH - sub.info.height) / 2) });
  y += bH + (story ? 60 : 34);

  // Combo icons
  const parts = ['character', 'body', 'tires', 'glider'].map((k) => (meta.parts?.[k] || []).find((p) => p.id === info[k])).filter(Boolean);
  if (parts.length) {
    const size = story ? 130 : 104; const gap = 22;
    let x = M;
    for (const p of parts) {
      layers.push({ input: Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="22" fill="${THEME.card}" stroke="${THEME.line}" stroke-width="2"/></svg>`), left: x, top: y });
      const file = pub(p.image);
      if (file && fs.existsSync(file)) {
        layers.push({ input: await sharp(file).resize(size - 20, size - 20, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(), left: x + 10, top: y + 10 });
      }
      x += size + gap;
    }
    y += (story ? 130 : 104);
  }

  // Story: centre the content between the header and the chequered strip
  if (story) {
    const free = H - 36 - 60 - y;
    if (free > 0) for (let i = contentFrom; i < layers.length; i++) layers[i].top += Math.round(free / 2);
  }

  // Chequered strip at the bottom
  const c = 18; const cols = Math.ceil(W / c);
  const cells = Array.from({ length: 2 * cols }, (_, i) => { const cx = (i % cols) * c; const cy = Math.floor(i / cols) * c;
    return (cx / c + cy / c) % 2 ? '' : `<rect x="${cx}" y="${H - 2 * c + cy}" width="${c}" height="${c}" fill="${THEME.text}" fill-opacity=".85"/>`; }).join('');
  layers.push({ input: Buffer.from(`<svg width="${W}" height="${H}"><rect y="${H - 2 * c}" width="${W}" height="${2 * c}" fill="${THEME.bg}"/>${cells}</svg>`) });

  return base.composite(layers).png({ compressionLevel: 9 }).toBuffer();
}

// Small cache: the same image is often asked several times (preview, download, share)
const cache = new Map();
async function image(id, metas, format, lang) {
  const info = store.shareInfo(id);
  if (!info) return null;
  const meta = metas[gameOfTrack(info.track_id)];
  const key = JSON.stringify([theme.name(), id, format, lang, info.rank, info.total, info.wr_ms, info.character, info.body, info.tires, info.glider, info.name, info.country]);
  if (cache.has(key)) return cache.get(key);
  const png = await render(info, meta, format, lang);
  cache.set(key, png);
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  return png;
}

module.exports = { enabled: Boolean(sharp), image, render, SIZES };
