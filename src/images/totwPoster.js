// Poster of a Track of the Week (1080x1350, English and French), drawn with sharp like the preview images (og.js):
// track picture, 150cc/200cc icon, end date, prize, how to enter. Sent to the staff channel when a contest starts
// (src/discord/events.js), ready to be shared on the social networks.
//
// The 150cc / 200cc icons (Nintendo artwork, not in git) are downloaded once from the Super Mario Wiki and their
// yellow background is removed; they are kept in data/cc-icons/<150|200>cc.png. A file placed there by hand is used as it is.
// Without them, the poster shows the class in text only.
const fs = require('fs');
const path = require('path');
const og = require('./og');
const paths = require('../config/paths');
const trackImages = require('./trackImages');
const { TRACK_BY_ID } = require('../game/tracks');
const { GAME_BY_ID } = require('../game/games');

const { sharp, text, xml, ROOT } = og;
const W = 1080; const H = 1350; const M = 80;
const C = {
  bg: '#06181d', text: '#eefbfa', soft: '#c6dfe0', muted: '#8db3b7', yellow: '#ffc928', gold: '#ffd34d',
  red: '#e5352b', redDark: '#9c1f17', orange: '#e8590c', card: '#0e2b33', line: '#1e4955',
};
const CC_COLOR = { 150: '#4d8bff', 200: '#ff4d3d' };

// ---------- 150cc / 200cc icons ----------
const ICON_DIR = path.join(paths.DATA, 'cc-icons');
const ICON_URL = {
  150: 'https://mario.wiki.gallery/images/a/a4/150cc_MK8.png',
  200: 'https://mario.wiki.gallery/images/0/07/200cc_MK8.png',
};
const iconTries = {};

// Removes the yellow background, its glow and the yellow outline around the shield: flood fill from the edges through
// every pixel of that yellow, stopped by the bright gold rim of the shield; only the shield is kept (no stray pixel),
// its edge is smoothed and a clean dark gold outline is drawn around it.
async function cutout(input, size = 320) {
  const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, N = w * h;
  // background + glow + dark outline: all of the same yellow hue; the bright gold rim of the shield stops the fill
  const bg = (p) => { const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2];
    return b < 70 && r < 242 && r - g >= 10 && r - g <= 38 && 0.3 * r + 0.59 * g + 0.11 * b > 100; };
  const out = new Uint8Array(N), st = [];
  for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
  while (st.length) { const p = st.pop(); if (out[p] || !bg(p)) continue; out[p] = 1; const x = p % w;
    if (x > 0) st.push(p - 1); if (x < w - 1) st.push(p + 1); if (p >= w) st.push(p - w); if (p < N - w) st.push(p + w); }
  // shield = largest piece left (no specks), with its holes filled
  const comp = new Int32Array(N).fill(-1); let best = -1, bestN = 0, id = 0;
  for (let p = 0; p < N; p++) { if (out[p] || comp[p] !== -1) continue; let n = 0; const s2 = [p]; comp[p] = id;
    while (s2.length) { const q = s2.pop(); n++; const x = q % w;
      for (const m of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q >= w ? q - w : -1, q < N - w ? q + w : -1]) if (m >= 0 && !out[m] && comp[m] === -1) { comp[m] = id; s2.push(m); } }
    if (n > bestN) { bestN = n; best = id; } id++; }
  const mask = Buffer.alloc(N); for (let p = 0; p < N; p++) mask[p] = comp[p] === best ? 255 : 0;
  // smooth edges at 4x: enlarged mask, blurred, sharpened back to a clean antialiased edge
  const K = 4, W = w * K, H = h * K;
  const soft = await sharp(mask, { raw: { width: w, height: h, channels: 1 } }).resize(W, H, { kernel: 'cubic' }).blur(K * 1.1).extractChannel(0).raw().toBuffer();
  const edge = (v, at) => Math.max(0, Math.min(255, (v - at) * 6 + 128));
  const img = await sharp(data, { raw: { width: w, height: h, channels: 3 } }).resize(W, H, { kernel: 'lanczos3' }).raw().toBuffer();
  const rgba = Buffer.alloc(W * H * 4);
  const ring = [92, 66, 8]; // dark gold outline drawn around the shield
  for (let p = 0; p < W * H; p++) {
    // inside: the picture; the band between the two edges: the outline colour
    const inner = edge(soft[p], 150) / 255; const outer = edge(soft[p], 40) / 255;
    for (let c = 0; c < 3; c++) rgba[p * 4 + c] = Math.round(img[p * 3 + c] * inner + ring[c] * (1 - inner));
    rgba[p * 4 + 3] = Math.round(Math.max(inner, outer) * 255);
  }
  return sharp(await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer()).trim({ threshold: 0 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}

// Path of the icon of this class, downloaded the first time (one try per start of the site)
async function ccIcon(cc) {
  const file = path.join(ICON_DIR, `${cc}cc.png`);
  if (fs.existsSync(file)) return file;
  if (iconTries[cc] || !ICON_URL[cc]) return null;
  iconTries[cc] = true;
  try {
    const res = await fetch(ICON_URL[cc], { headers: { 'User-Agent': 'MK8DXTimes/1.0' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const png = await cutout(Buffer.from(await res.arrayBuffer()));
    fs.mkdirSync(ICON_DIR, { recursive: true });
    fs.writeFileSync(file, png);
    console.log(`[poster] ${cc}cc icon downloaded to data/cc-icons/${cc}cc.png`);
    return file;
  } catch (e) {
    console.warn(`[poster] Could not download the ${cc}cc icon (${e.message}): place it by hand in data/cc-icons/${cc}cc.png`);
    return null;
  }
}

// ---------- Texts ----------
const prizeFr = (p) => String(p).replace(/^€(\d+) Nintendo eShop gift card$/, 'Carte cadeau Nintendo eShop de $1 €');
const TEXTS = {
  en: (t, e) => ({
    kicker: 'WEEKLY TIME TRIAL CONTEST', title1: 'TRACK', title2: 'OF THE WEEK', week: 'THIS WEEK', track: t.name,
    ends: `Ends ${new Date(`${e.ends_at.replace(' ', 'T')}Z`).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`,
    prizeLabel: 'PRIZE', prize: e.prize, prizeSub: '+ the TOTW badge and the 🏁 Track of the Week Winner role',
    steps: [['Set your best time', `Time trial mode, ${t.name} ${e.cc}cc`],
      ['Submit it with proof', 'A video or a screenshot, from the contest page on mk8dxtimes.com/events'],
      ['Results after the review', 'The winner is announced on our Discord']],
    rule: 'The fastest approved time wins • Tie: the first one submitted wins',
    cta: 'JOIN THE RACE', free: 'Free • Open to everyone • Every week',
  }),
  fr: (t, e) => {
    const end = new Date(`${e.ends_at.replace(' ', 'T')}Z`);
    const day = end.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
    const hour = end.toLocaleString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', 'h');
    const name = t.nameFr || t.name;
    return {
      kicker: 'CONCOURS CONTRE-LA-MONTRE HEBDOMADAIRE', title1: 'CIRCUIT', title2: 'DE LA SEMAINE', week: 'CETTE SEMAINE', track: name,
      ends: `Fin le ${day} à ${hour} (heure de Paris)`,
      prizeLabel: 'À GAGNER', prize: prizeFr(e.prize), prizeSub: '+ le badge TOTW et le rôle 🏁 Track of the Week Winner',
      steps: [['Fais ton meilleur temps', `En contre-la-montre, ${name} ${e.cc}cc`],
        ['Envoie-le avec une preuve', 'Une vidéo ou une capture, depuis la page du concours sur mk8dxtimes.com/events'],
        ['Résultats après la vérification', 'Le gagnant est annoncé sur notre Discord']],
      rule: 'Le meilleur temps validé gagne • Égalité : le premier envoyé gagne',
      cta: 'PRENDS LE DÉPART', free: 'Gratuit • Ouvert à tous • Chaque semaine',
    };
  },
};

// ---------- Drawing helpers ----------
const svg = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
// One text layer; opts: font ('title' | 'text'), size, color, alpha (%), width (wraps), spacing (letter spacing in px),
// raw (str is already Pango markup)
async function label(str, { font = 'text', size, color = C.text, width, spacing = 0, alpha, raw = false, weight = 'bold', lineHeight }) {
  const { FONT_TITLE, FONT_TEXT } = og.fonts();
  // a word with a hyphen is never cut at the hyphen ("Arc-en-ciel")
  const body = spacing ? (raw ? str : xml(str)) : (raw ? str : xml(str)).replace(/(\p{L})-(?=\p{L})/gu, '$1-\u2060');
  const attrs = `foreground="${color}"${font === 'text' ? ` weight="${weight}"` : ''}${lineHeight ? ` line_height="${lineHeight}"` : ''}${alpha ? ` alpha="${alpha}%"` : ''}${spacing ? ` letter_spacing="${Math.round(spacing * 1024)}"` : ''}`;
  const markup = `<span ${attrs}>${body}</span>`;
  const r = await text(markup, font === 'title' ? { font: 'Russo One', fontfile: FONT_TITLE, size, width } : { font: 'Inter', fontfile: FONT_TEXT, size, width });
  return { data: r.data, w: r.info.width, h: r.info.height };
}
// Slants a layer like CSS skewX(deg) (negative: leaning forward)
async function skew(layer, deg) {
  const k = Math.tan((deg * Math.PI) / 180);
  const { data, info } = await sharp(layer.data).affine([[1, k], [0, 1]], { background: CLEAR }).png().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, dx: Math.round((info.width - layer.w) / 2) };
}
async function rotate(buf, deg) {
  const { data, info } = await sharp(buf).rotate(deg, { background: CLEAR }).png().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

// ---------- Poster ----------
async function render(e, lang = 'en') {
  const track = TRACK_BY_ID[e.track_id];
  if (!track) throw new Error(`Unknown track ${e.track_id}`);
  const T = TEXTS[lang === 'fr' ? 'fr' : 'en'](track, e);
  const L = [];
  const put = (input, left, top) => L.push({ input, left: Math.round(left), top: Math.round(top) });

  // Background: glows, diagonal lines, checkered bands at the top and the bottom
  const sq = 44;
  const checks = `<pattern id="ck" width="${sq * 2}" height="${sq * 2}" patternUnits="userSpaceOnUse"><rect width="${sq * 2}" height="${sq * 2}" fill="#0b0b0b"/><rect width="${sq}" height="${sq}" fill="#fff"/><rect x="${sq}" y="${sq}" width="${sq}" height="${sq}" fill="#fff"/></pattern>`;
  const base = sharp(svg(W, H, `<defs>
    <radialGradient id="g1" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="900"><stop offset="0" stop-color="${C.red}" stop-opacity=".35"/><stop offset=".6" stop-color="${C.red}" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" gradientUnits="userSpaceOnUse" cx="${W}" cy="135" r="800"><stop offset="0" stop-color="${C.yellow}" stop-opacity=".22"/><stop offset=".6" stop-color="${C.yellow}" stop-opacity="0"/></radialGradient>
    <radialGradient id="g3" gradientUnits="userSpaceOnUse" cx="${W / 2}" cy="${H * 1.2}" r="900"><stop offset="0" stop-color="#2d8cff" stop-opacity=".18"/><stop offset=".6" stop-color="#2d8cff" stop-opacity="0"/></radialGradient>
    <pattern id="ln" width="48" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)"><rect x="46" width="2" height="48" fill="#fff" fill-opacity=".035"/></pattern>
    ${checks}</defs>
    <rect width="${W}" height="${H}" fill="${C.bg}"/><rect width="${W}" height="${H}" fill="url(#g1)"/><rect width="${W}" height="${H}" fill="url(#g2)"/>
    <rect width="${W}" height="${H}" fill="url(#g3)"/><rect width="${W}" height="${H}" fill="url(#ln)"/>
    <g transform="skewY(-2)"><rect y="-14" width="${W}" height="58" fill="url(#ck)"/></g>
    <g transform="translate(0 ${(W * Math.tan(Math.PI / 90)).toFixed(1)}) skewY(-2)"><rect y="${H - 44}" width="${W}" height="58" fill="url(#ck)"/></g>`));

  // Brand
  let y = 78;
  const logo = path.join(ROOT, 'public', 'logo.png');
  if (fs.existsSync(logo)) put(await sharp(logo).resize(64, 64, { fit: 'contain', background: CLEAR }).png().toBuffer(), M, y);
  const brand = await label(`<span foreground="${C.text}">${GAME_BY_ID[track.game].brand}</span><span size="4pt"> </span><span foreground="${C.yellow}">Times</span>`, { font: 'title', size: 34, raw: true });
  put(brand.data, M + 78, y + 32 - brand.h / 2);
  y += 64 + 30;

  // Kicker: yellow slanted label
  const kick = await label(`🏁 ${xml(T.kicker)}`, { size: 22, color: '#1b1400', spacing: 3, raw: true });
  const kw = kick.w + 36; const kh = kick.h + 20; const sl = Math.round(kh * Math.tan(Math.PI / 18));
  put(svg(kw + sl, kh, `<polygon points="${sl},0 ${kw + sl},0 ${kw},${kh} 0,${kh}" fill="${C.yellow}"/>`), M, y);
  put(kick.data, M + 18 + sl / 2, y + 10);
  y += kh + 18;

  // Title: white with a red shadow, then yellow with a dark red shadow
  for (const [str, size, color, shadow, off] of [[T.title1, 118, '#ffffff', C.red, 8], [T.title2, T.title2.length > 12 ? 82 : 90, C.yellow, '#b3261e', 7]]) {
    const front = await skew(await label(str, { font: 'title', size, color }), -10);
    const back = await skew(await label(str, { font: 'title', size, color: shadow }), -10);
    put(back.data, M, y + off);
    put(front.data, M, y);
    y += Math.round(size * 0.92) + 8;
  }

  // "TOTW" sticker on the right
  const tagFront = await skew(await label('TOTW', { font: 'title', size: 76, color: '#ffffff' }), -12);
  const tagBack = await skew(await label('TOTW', { font: 'title', size: 76, color: C.orange }), -12);
  const tagShadow = await skew(await label('TOTW', { font: 'title', size: 76, color: '#000000', alpha: 45 }), -12);
  const pad = 14;
  const tw = tagFront.w + pad * 2 + 6; const th = tagFront.h + pad * 2 + 10;
  const stick = [{ input: tagShadow.data, left: pad + 6, top: pad + 10 }];
  for (let a = 0; a < 16; a++) stick.push({ input: tagBack.data, left: Math.round(pad + 5 * Math.cos(a * Math.PI / 8)), top: Math.round(pad + 5 * Math.sin(a * Math.PI / 8)) });
  stick.push({ input: tagFront.data, left: pad, top: pad });
  const tagImg = await sharp({ create: { width: tw, height: th, channels: 4, background: CLEAR } }).composite(stick).png().toBuffer();
  const tag = await rotate(tagImg, -8);
  put(tag.data, W - M - tag.w + 10, 236);

  // Track picture with the class icon, and the details next to it
  y += 26;
  const shotW = 460; const shotH = 259; const R = 22;
  const t = { id: track.id };
  trackImages.scan([t]);
  const trackFile = t.image && path.join(ROOT, 'public', decodeURIComponent(t.image.split('?')[0]));
  const frame = svg(shotW + 8, shotH + 8, `<rect x="2" y="2" width="${shotW + 4}" height="${shotH + 4}" rx="${R + 2}" fill="none" stroke="${C.yellow}" stroke-width="4"/>`);
  let shot;
  if (trackFile && fs.existsSync(trackFile)) {
    const pic = await sharp(trackFile).resize(shotW, shotH, { fit: 'cover' })
      .composite([{ input: svg(shotW, shotH, `<rect width="${shotW}" height="${shotH}" rx="${R}"/>`), blend: 'dest-in' }]).png().toBuffer();
    shot = await sharp({ create: { width: shotW + 8, height: shotH + 8, channels: 4, background: CLEAR } }).composite([{ input: pic, left: 4, top: 4 }, { input: frame }]).png().toBuffer();
  } else {
    shot = await sharp(svg(shotW + 8, shotH + 8, `<rect x="4" y="4" width="${shotW}" height="${shotH}" rx="${R}" fill="${C.card}"/>`)).composite([{ input: frame }]).png().toBuffer();
  }
  const glow = svg(shotW + 60, shotH + 80, `<defs><filter id="b"><feGaussianBlur stdDeviation="18"/></filter></defs><rect x="30" y="44" width="${shotW}" height="${shotH}" rx="${R}" fill="#000" fill-opacity=".55" filter="url(#b)"/>`);
  put(glow, M - 30, y - 30);
  const shotR = await rotate(shot, -2);
  put(shotR.data, M - (shotR.w - shotW) / 2, y - (shotR.h - shotH) / 2);
  const icon = await ccIcon(e.cc);
  if (icon) {
    const ic = await rotate(await sharp(icon).resize(160, 160, { fit: 'contain', background: CLEAR }).png().toBuffer(), -6);
    const shadow = await sharp(ic.data).ensureAlpha().linear([0, 0, 0, 0.6], [0, 0, 0, 0]).blur(8).png().toBuffer();
    put(shadow, M - 38, y + shotH + 46 - ic.h + 10);
    put(ic.data, M - 38, y + shotH + 46 - ic.h);
  }
  const infoX = M + shotW + 34; const infoW = W - M - infoX;
  const parts = [
    [await label(T.week, { size: 20, color: C.gold, spacing: 3 }), 0],
    [await skew(await label(T.track, { font: 'title', size: 50, width: infoW - 20, lineHeight: 0.95 }), -8), 8],
    [await skew(await label(`${e.cc}cc`, { font: 'title', size: 34, color: CC_COLOR[e.cc] || C.yellow }), -8), 8],
    [await label(T.ends, { size: 21, color: C.soft, width: infoW }), 16],
  ];
  const infoH = parts.reduce((s, [p, gap]) => s + p.h + gap, 0);
  let iy = y + shotH / 2 - infoH / 2;
  for (const [p, gap] of parts) { iy += gap; put(p.data, infoX, iy); iy += p.h; }
  y += shotH + 44;

  // Prize box
  const boxW = W - 2 * M;
  const pl = await label(T.prizeLabel, { size: 18, color: C.gold, spacing: 3 });
  const pv = await label(T.prize, { font: 'title', size: 32, width: boxW - 160 });
  const psFull = await label(T.prizeSub.split('🏁').map(xml).join('🏁'), { size: 19, color: C.soft, width: boxW - 160, raw: true });
  const boxH = Math.max(120, pl.h + pv.h + psFull.h + 12 + 40);
  put(svg(boxW, boxH, `<defs><linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a" stop-opacity=".16"/><stop offset="1" stop-color="#e9b100" stop-opacity=".08"/></linearGradient>
    <linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#e9b100"/></linearGradient></defs>
    <rect x="1" y="1" width="${boxW - 2}" height="${boxH - 2}" rx="24" fill="url(#p)" stroke="${C.gold}" stroke-opacity=".55" stroke-width="2"/>
    <rect x="26" y="${boxH / 2 - 40}" width="80" height="80" rx="22" fill="url(#t)"/><rect x="26" y="${boxH / 2 + 34}" width="80" height="6" fill="#000" fill-opacity=".12"/>`), M, y);
  const trophy = await label('🏆', { size: 50, raw: true });
  put(trophy.data, M + 66 - trophy.w / 2, y + boxH / 2 - trophy.h / 2);
  let py = y + boxH / 2 - (pl.h + pv.h + psFull.h + 12) / 2;
  put(pl.data, M + 130, py); py += pl.h + 6;
  put(pv.data, M + 130, py); py += pv.h + 6;
  put(psFull.data, M + 130, py);
  y += boxH + 18;

  // Steps
  for (const [i, [b, s]] of T.steps.entries()) {
    const sb = await label(b, { size: 22, width: boxW - 110 });
    const si = await label(s, { size: 18, color: C.muted, width: boxW - 110 });
    const rh = Math.max(68, sb.h + si.h + 3 + 20);
    put(svg(boxW, rh, `<rect x=".5" y=".5" width="${boxW - 1}" height="${rh - 1}" rx="18" fill="${C.card}" fill-opacity=".85" stroke="${C.line}"/>
      <defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff4d3d"/><stop offset="1" stop-color="${C.red}"/></linearGradient></defs>
      <polygon points="${24 + 4},${rh / 2 - 24} ${24 + 52},${rh / 2 - 24} ${24 + 44},${rh / 2 + 24} ${24 - 4},${rh / 2 + 24}" fill="url(#n)"/>`), M, y);
    const n = await label(String(i + 1), { font: 'title', size: 30, color: '#ffffff' });
    put(n.data, M + 48 - n.w / 2, y + rh / 2 - n.h / 2);
    put(sb.data, M + 90, y + rh / 2 - (sb.h + si.h + 3) / 2);
    put(si.data, M + 90, y + rh / 2 - (sb.h + si.h + 3) / 2 + sb.h + 3);
    y += rh + 10;
  }
  const rule = await label(T.rule, { size: 19, color: C.muted, width: boxW });
  put(rule.data, W / 2 - rule.w / 2, y + 2);

  // Footer: call to action and address
  const fy = H - 86;
  const cta = await label(`${xml(T.cta)} ➜`, { font: 'title', size: 30, color: '#ffffff', raw: true });
  const cw = cta.w + 60; const ch = cta.h + 44; const cs = Math.round(ch * Math.tan(Math.PI / 22.5));
  put(svg(cw + cs, ch + 8, `<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff4d3d"/><stop offset="1" stop-color="${C.red}"/></linearGradient></defs>
    <polygon points="${cs},8 ${cw + cs},8 ${cw},${ch + 8} 0,${ch + 8}" fill="${C.redDark}"/>
    <polygon points="${cs},0 ${cw + cs},0 ${cw},${ch} 0,${ch}" fill="url(#c)"/>`), M, fy - ch - 8);
  put(cta.data, M + 30 + cs / 2, fy - ch - 8 + 22);
  const url = await label('mk8dxtimes.com', { font: 'title', size: 44, color: C.yellow });
  const free = await label(T.free, { size: 20, color: C.soft });
  put(free.data, W - M - free.w, fy - 4 - free.h - 8);
  put(url.data, W - M - url.w, fy - 4 - free.h - 8 - url.h - 12);

  return base.composite(L).png({ compressionLevel: 9 }).toBuffer();
}

// Both posters of a contest: [{ lang, name, png }]
async function posters(e) {
  const out = [];
  for (const lang of ['en', 'fr']) {
    out.push({ lang, name: `totw-${e.id}-${e.track_id}-${e.cc}cc-${lang}.png`, png: await render(e, lang) });
  }
  return out;
}

module.exports = { enabled: Boolean(sharp), render, posters, cutout, ccIcon };
