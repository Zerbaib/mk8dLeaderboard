// Social preview images (Open Graph, 1200x630) generated for each page: track record, player stats, contest...
// Shown by Discord, Reddit, X, WhatsApp... when a link is shared. Needs the optional "sharp" package;
// without it, the site keeps using the static public/og-image.png.
const theme = require('../config/theme');
const fs = require('fs');
const path = require('path');
const paths = require('../config/paths');
const crypto = require('crypto');

let sharp = null;
try { sharp = require('sharp'); } catch { /* static image only */ }

const ROOT = paths.ROOT;
const zlib = require('zlib');

// The text renderer (fontconfig) does not read WOFF files: the site's fonts are converted once to TTF in data/fonts
function woffToTtf(woffPath, ttfPath) {
  if (fs.existsSync(ttfPath)) return ttfPath;
  const w = fs.readFileSync(woffPath);
  if (w.toString('ascii', 0, 4) !== 'wOFF') throw new Error(`${woffPath} is not a WOFF file`);
  const n = w.readUInt16BE(12);
  const tables = [];
  for (let i = 0; i < n; i++) {
    const e = 44 + i * 20;
    const off = w.readUInt32BE(e + 4); const comp = w.readUInt32BE(e + 8); const orig = w.readUInt32BE(e + 12);
    const raw = w.subarray(off, off + comp);
    tables.push({ tag: w.subarray(e, e + 4), checksum: w.readUInt32BE(e + 16), data: comp < orig ? zlib.inflateSync(raw) : raw });
  }
  const pow = 2 ** Math.floor(Math.log2(n));
  const head = Buffer.alloc(12 + 16 * n);
  w.copy(head, 0, 4, 8); // sfnt version
  head.writeUInt16BE(n, 4); head.writeUInt16BE(pow * 16, 6); head.writeUInt16BE(Math.log2(pow), 8); head.writeUInt16BE(n * 16 - pow * 16, 10);
  let offset = head.length; const parts = [head];
  tables.forEach((t, i) => {
    const r = 12 + i * 16;
    t.tag.copy(head, r); head.writeUInt32BE(t.checksum, r + 4); head.writeUInt32BE(offset, r + 8); head.writeUInt32BE(t.data.length, r + 12);
    const padded = Buffer.alloc((t.data.length + 3) & ~3); t.data.copy(padded);
    parts.push(padded); offset += padded.length;
  });
  fs.mkdirSync(path.dirname(ttfPath), { recursive: true });
  fs.writeFileSync(ttfPath, Buffer.concat(parts));
  return ttfPath;
}
const FONT_DIR = path.join(ROOT, 'data', 'fonts');
let FONT_TITLE; let FONT_TEXT;
try {
  FONT_TITLE = woffToTtf(path.join(ROOT, 'node_modules/@fontsource/russo-one/files/russo-one-latin-400-normal.woff'), path.join(FONT_DIR, 'RussoOne-Regular.ttf'));
  FONT_TEXT = woffToTtf(path.join(ROOT, 'node_modules/@fontsource/inter/files/inter-latin-700-normal.woff'), path.join(FONT_DIR, 'Inter-Bold.ttf'));
} catch (e) { console.error('[og] Fonts:', e.message); }
// Emojis typed by the players (🔥, 🏁…). Best: a colour emoji font installed on the server
// (sudo apt install fonts-noto-color-emoji), used only if a test emoji really comes out in colour (some builds
// of the image library cannot draw it). Otherwise the one-colour font shipped with the site (Noto Emoji), which
// comes in several files (parts of the emoji list), all registered before the first text.
function systemEmojiFont() {
  try {
    const families = require('child_process').execFileSync('fc-list', [':', 'family'], { encoding: 'utf8', timeout: 5000 });
    return ['Noto Color Emoji', 'Twemoji', 'JoyPixels', 'Apple Color Emoji'].find((f) => families.includes(f)) || null;
  } catch { return null; }
}
let EMOJI_FILES = [];
try {
  const dir = path.join(ROOT, 'node_modules/@fontsource/noto-emoji/files');
  EMOJI_FILES = fs.readdirSync(dir).filter((f) => /^noto-emoji-.+-700-normal\.woff$/.test(f))
    .map((f) => woffToTtf(path.join(dir, f), path.join(FONT_DIR, f.replace(/\.woff$/, '.ttf'))));
} catch (e) { console.error('[og] Emoji font:', e.message); }
// Chosen font: one-colour until the colour one has passed its test (see loadEmojiFont)
let EMOJI_FONT = EMOJI_FILES.length ? 'Noto Emoji' : null;
const FLAGS = path.join(ROOT, 'node_modules/flag-icons/flags/4x3');
const W = 1200; const H = 630;

// Without the emoji font, most emojis would show as boxes with their code: they are then removed from the texts
// (country flags, pairs of regional indicator letters, are drawn fine and kept).
const noEmoji = (s) => (EMOJI_FONT ? s : s.replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, '').replace(/ {2,}/g, ' ').trim());
const xml = (s) => noEmoji(String(s ?? '')).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

// Description of the image of a page: { brand, kicker, title, big, lines[], flag, image, initial }
const specFor = (route, data, page, R, meta) => ({ ...pageSpec(route, data, page, R, meta), brand: R.GAME.brand });
function pageSpec(route, data, page, R, meta) {
  const site = R.SITE;
  const game = R.GAME.name;
  const total = meta.tracks.length;
  const tr = R.tr || ((en) => en);
  const strip = (t) => String(t).replace(/\s*[|–—-]\s*MK8(DX)? Times$/, '').replace(` | ${site}`, '');
  switch (route.view) {
    case 'track': {
      const t = (R.trackById && R.trackById[route.id]) || meta.tracks.find((x) => x.id === route.id);
      const wr = data.rows?.[0];
      return {
        kicker: `${game} · ${t.cup}`, title: `${t.name} ${route.cc}cc`, image: t.image,
        big: wr ? R.fmt(wr.time_ms) : null,
        lines: wr ? [tr(`World record by ${wr.name}`, `Record du monde de ${wr.name}`), tr(`${data.rows.length} player${data.rows.length > 1 ? 's' : ''} ranked`, `${data.rows.length} joueur${data.rows.length > 1 ? 's' : ''} classé${data.rows.length > 1 ? 's' : ''}`)]
          : [tr('No time yet: set the first record!', 'Aucun temps : établis le premier record !')],
        flag: wr?.country,
      };
    }
    case 'player': {
      const p = data.player; const list = (data.records || []).filter((r) => r.cc === route.cc);
      const pts = list.reduce((a, r) => a + r.points, 0); const wrs = list.filter((r) => r.world_rank === 1).length;
      return {
        kicker: tr(`${game} ${route.cc}cc player`, `Joueur ${game} ${route.cc}cc`), title: p.name, initial: p.name[0].toUpperCase(), avatar: p.avatar || null, flag: p.country,
        big: `${Math.round(pts).toLocaleString(tr('en-US', 'fr-FR'))} pts`,
        lines: [tr(`${list.length}/${total} tracks · ${wrs} record${wrs === 1 ? '' : 's'}`, `${list.length}/${total} circuits · ${wrs} record${wrs > 1 ? 's' : ''}`), R.countryName(p.country)],
      };
    }
    case 'home': {
      const s = data.stats || {};
      const n = (v) => Number(v || 0).toLocaleString(tr('en-US', 'fr-FR'));
      return tr({ kicker: 'Free community leaderboard', title: `The ${game} time trial leaderboard`, lines: [`${n(s.approved)} verified times · ${n(s.players)} players · ${n(s.countries)} countries`, `All ${total} tracks · ${R.ccList('&')}`] },
        { kicker: 'Classement communautaire gratuit', title: `Le classement contre-la-montre de ${game}`, lines: [`${n(s.approved)} temps vérifiés · ${n(s.players)} joueurs · ${n(s.countries)} pays`, `Les ${total} circuits · ${R.ccList('et')}`] });
    }
    case 'event': {
      const e = data.event;
      return { kicker: tr('Free contest · no purchase needed', 'Concours gratuit · sans obligation d’achat'), title: `${e.title}`, big: e.prize,
        lines: [e.status === 'ended' && e.winners[0] ? tr(`Winner: ${e.winners[0].name}`, `Gagnant : ${e.winners[0].name}`) : tr('Join on mk8dxtimes.com', 'Participe sur mk8dxtimes.com')] };
    }
    case 'private': {
      const b = data.board;
      const t = (R.trackById && R.trackById[b.track_id]) || meta.tracks.find((x) => x.id === b.track_id) || { name: b.track_id };
      const lead = b.standings[0];
      const end = new Date(`${b.ends_at.replace(' ', 'T')}Z`).toLocaleString(tr('en-GB', 'fr-FR'), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
      return {
        kickerIcon: 'lock', kicker: `${tr('Private leaderboard', 'Classement privé')}${b.owner ? ` · ${tr('by', 'par')} ${b.owner}` : ''}`, title: b.title, image: t.image,
        big: `${t.name} ${b.cc}cc`,
        // While it runs, the end date comes first (the title can take two lines and push the last one out)
        lines: b.status === 'ended'
          ? [lead ? tr(`Winner: ${lead.name} (${R.fmt(lead.time_ms)})`, `Gagnant : ${lead.name} (${R.fmt(lead.time_ms)})`) : tr('Over', 'Terminé'), tr(`Over · ${b.participants} participant${b.participants === 1 ? '' : 's'}`, `Terminé · ${b.participants} participant${b.participants === 1 ? '' : 's'}`)]
          : [tr(`Until ${end} UTC · ${b.participants} participant${b.participants === 1 ? '' : 's'}`, `Jusqu’au ${end} UTC · ${b.participants} participant${b.participants === 1 ? '' : 's'}`),
            lead ? tr(`Leader: ${lead.name} (${R.fmt(lead.time_ms)})`, `En tête : ${lead.name} (${R.fmt(lead.time_ms)})`) : tr('No time yet: be the first!', 'Aucun temps : sois le premier !')],
        flag: b.status === 'ended' ? lead?.country : null,
      };
    }
    default:
      return { kicker: game, title: strip(page.title).replace(`${game} `, ''), lines: [cut(page.description, 120)] };
  }
}

// Shortens a text at a word boundary
function cut(t, max) {
  const s = String(t || '');
  return s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

// Bump when the drawing changes, so social networks fetch the new images (their cache follows the URL).
// The theme colours are part of the hash: a new palette gives new URLs on its own.
const LAYOUT_VERSION = 7;
const hash = (spec) => crypto.createHash('sha1').update(JSON.stringify([LAYOUT_VERSION, theme.colors(), spec])).digest('hex').slice(0, 10);

// Text layer (Pango markup) rendered with the site's fonts
// Emojis with their modifiers (skin tone, variation, zero-width joiner sequences); the spaces stay in the text font
const EMOJI_RUN = /(?:\p{Extended_Pictographic}(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic})*)+/gu;
let emojiReady = null;
// Draws 🔥 in white with this font: true if it comes out in colour (a real colour emoji, not a box)
async function drawsInColour(family) {
  try {
    const { data } = await sharp({ text: { text: `<span foreground="#ffffff" font_family="${family}">🔥</span>`, font: `${family} 40`, rgba: true, dpi: 72 } })
      .raw().toBuffer({ resolveWithObject: true });
    let coloured = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 128 && Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 60) coloured++;
    }
    return coloured > 50;
  } catch { return false; }
}

// Once: registers the one-colour font files (sharp adds each fontfile to the fonts known by the process),
// then switches to the colour font of the server if it really works
function loadEmojiFont() {
  emojiReady ??= (async () => {
    for (const file of EMOJI_FILES) {
      await sharp({ text: { text: 'x', font: 'Noto Emoji 10', fontfile: file, rgba: true } }).png().toBuffer().catch(() => {});
    }
    const system = systemEmojiFont();
    if (system && await drawsInColour(system)) EMOJI_FONT = system;
    console.log(`[og] Emojis in the images: ${EMOJI_FONT === system && system ? `${system} (colour)`
      : EMOJI_FONT ? `Noto Emoji (one colour${system ? `: ${system} is installed but cannot be drawn by the image library` : ': install fonts-noto-color-emoji for colour'})`
        : 'none (removed from the texts)'}`);
  })();
  return emojiReady;
}

async function text(markup, { font, fontfile, width, size }) {
  await loadEmojiFont();
  // Emojis are drawn with the emoji font; country flags are left to the system fonts (which draw them in colour)
  const withEmojis = EMOJI_FONT ? markup.replace(EMOJI_RUN, (m) => `<span font_family="${EMOJI_FONT}">${m}</span>`) : markup;
  return sharp({ text: { text: withEmojis, font: `${font} ${size}`, fontfile, width, rgba: true, dpi: 72, wrap: 'word' } }).png().toBuffer({ resolveWithObject: true });
}

// Vertical centre of the capital letters in a text image of this font and size (to centre a flag on a name)
const capCache = new Map();
async function capCenter(font, fontfile, size) {
  const key = `${font} ${size}`;
  if (!capCache.has(key)) {
    const ref = await text('<span foreground="#ffffff">H</span>', { font, fontfile, size });
    const { info } = await sharp(ref.data).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
    capCache.set(key, -info.trimOffsetTop + info.height / 2);
  }
  return capCache.get(key);
}
// Tops of a flag of height flagH and of the text next to it, so that the flag is centred on the capitals
async function alignFlag(y, flagH, font, fontfile, size) {
  const shift = Math.round(flagH / 2 - await capCenter(font, fontfile, size));
  return shift >= 0 ? { flagTop: y, textTop: y + shift } : { flagTop: y - shift, textTop: y };
}

async function render(spec) {
  const THEME = theme.colors();
  const layers = [];
  // Background: the track image, darkened, or the site's colours
  let base;
  const img = spec.image && path.join(ROOT, 'public', decodeURIComponent(spec.image.split('?')[0]));
  if (img && fs.existsSync(img)) {
    base = sharp(await sharp(img).resize(W, H, { fit: 'cover' }).blur(2).toBuffer());
    layers.push({ input: Buffer.from(`<svg width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${THEME.bg}" stop-opacity=".96"/><stop offset=".65" stop-color="${THEME.bg}" stop-opacity=".82"/><stop offset="1" stop-color="${THEME.bg}" stop-opacity=".45"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/></svg>`) });
  } else {
    base = sharp(Buffer.from(`<svg width="${W}" height="${H}"><defs>
      <radialGradient id="a" cx=".1" cy="-.1" r=".9"><stop offset="0" stop-color="${THEME['glow-1']}" stop-opacity=".35"/><stop offset="1" stop-color="${THEME['glow-1']}" stop-opacity="0"/></radialGradient>
      <radialGradient id="b" cx="1" cy="0" r=".8"><stop offset="0" stop-color="${THEME['glow-2']}" stop-opacity=".18"/><stop offset="1" stop-color="${THEME['glow-2']}" stop-opacity="0"/></radialGradient></defs>
      <rect width="${W}" height="${H}" fill="${THEME.bg}"/><rect width="${W}" height="${H}" fill="url(#a)"/><rect width="${W}" height="${H}" fill="url(#b)"/></svg>`));
  }
  // Chequered strip at the bottom, like the site's header
  const cells = Array.from({ length: 2 * (W / 15) }, (_, i) => { const x = (i % (W / 15)) * 15; const y = Math.floor(i / (W / 15)) * 15;
    return (x / 15 + y / 15) % 2 ? '' : `<rect x="${x}" y="${H - 30 + y}" width="15" height="15" fill="${THEME.text}" fill-opacity=".85"/>`; }).join('');
  layers.push({ input: Buffer.from(`<svg width="${W}" height="${H}"><rect y="${H - 30}" width="${W}" height="30" fill="${THEME.bg}"/>${cells}</svg>`) });

  // Logo + site name
  const logo = path.join(ROOT, 'public', 'logo.png');
  if (fs.existsSync(logo)) layers.push({ input: await sharp(logo).resize(72, 72, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(), left: 64, top: 52 });
  const brand = await text('<span foreground="' + THEME.text + '">' + xml(spec.brand || 'MK8DX') + '</span><span foreground="' + THEME.yellow + '">Times</span>', { font: 'Russo One', fontfile: FONT_TITLE, size: 38 });
  layers.push({ input: brand.data, left: 150, top: 88 - Math.round(brand.info.height / 2) });
  const domain = await text('<span foreground="' + THEME.muted + '">mk8dxtimes.com</span>', { font: 'Inter', fontfile: FONT_TEXT, size: 26 });
  layers.push({ input: domain.data, left: W - 64 - domain.info.width, top: 88 - Math.round(domain.info.height / 2) });

  let y = 190;
  const left = 64;
  // Player initial in a circle
  let textLeft = left;
  // Profile picture of the player (src/modules/avatars.js) in a circle, else the initial
  let picture = null;
  if (spec.avatar) {
    const m = /^\/uploads\/avatars\/(\d+)\.webp/.exec(spec.avatar);
    try {
      if (m) {
        const round = Buffer.from('<svg width="144" height="144"><circle cx="72" cy="72" r="72" fill="#fff"/></svg>');
        picture = await sharp(path.join(paths.UPLOADS, 'avatars', `${m[1]}.webp`)).resize(144, 144)
          .composite([{ input: round, blend: 'dest-in' }]).png().toBuffer();
      }
    } catch { picture = null; }
  }
  if (picture) {
    layers.push({ input: Buffer.from(`<svg width="150" height="150"><circle cx="75" cy="75" r="74" fill="${THEME.line}"/></svg>`), left, top: y });
    layers.push({ input: picture, left: left + 3, top: y + 3 });
    textLeft = left + 180;
  } else if (spec.initial) {
    layers.push({ input: Buffer.from(`<svg width="150" height="150"><defs><linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${THEME.red}"/><stop offset="1" stop-color="#ff8a00"/></linearGradient></defs><circle cx="75" cy="75" r="72" fill="url(#c)"/></svg>`), left, top: y });
    const ini = await text(`<span foreground="#ffffff">${xml(spec.initial)}</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size: 80 });
    layers.push({ input: ini.data, left: left + 75 - Math.round(ini.info.width / 2), top: y + 75 - Math.round(ini.info.height / 2) });
    textLeft = left + 180;
  }
  const maxW = W - textLeft - 64;
  if (spec.kicker) {
    // Icon before the kicker: the real emoji, or drawn when the server has no emoji font
    const icon = spec.kickerIcon === 'lock' && !EMOJI_FONT ? 34 : 0;
    const kicker = `${spec.kickerIcon === 'lock' && EMOJI_FONT ? '🔒 ' : ''}${spec.kicker.toUpperCase()}`;
    const k = await text(`<span foreground="${THEME.yellow}">${xml(kicker)}</span>`, { font: 'Inter', fontfile: FONT_TEXT, size: 26, width: maxW - icon });
    if (icon) {
      const lock = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="28" viewBox="0 0 24 28"><path d="M6 12V8a6 6 0 0 1 12 0v4" fill="none" stroke="' + THEME.yellow + '" stroke-width="3.2"/>'
        + '<rect x="1.5" y="11.5" width="21" height="15" rx="3.5" fill="' + THEME.yellow + '"/><circle cx="12" cy="18.2" r="2.4" fill="' + THEME.bg + '"/><rect x="10.9" y="19" width="2.2" height="4.5" rx="1" fill="' + THEME.bg + '"/></svg>';
      // Centred on the capital letters of the first line
      const { flagTop, textTop } = await alignFlag(y, 28, 'Inter', FONT_TEXT, 26);
      layers.push({ input: Buffer.from(lock), left: textLeft, top: flagTop });
      y = textTop;
    }
    layers.push({ input: k.data, left: textLeft + icon, top: y }); y += k.info.height + 14;
  }
  const size = spec.title.length > 34 ? 60 : spec.title.length > 22 ? 72 : 88;
  const title = await text(`<span foreground="#ffffff">${xml(spec.title)}</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size, width: maxW });
  layers.push({ input: title.data, left: textLeft, top: y }); y += title.info.height + 22;
  if (spec.big) {
    const big = await text(`<span foreground="${THEME.yellow}">${xml(spec.big)}</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size: 64, width: maxW });
    layers.push({ input: big.data, left: textLeft, top: y }); y += big.info.height + 18;
  }
  let lineLeft = textLeft;
  let flagBottom = 0;
  if (spec.flag && fs.existsSync(path.join(FLAGS, `${spec.flag.toLowerCase()}.svg`))) {
    const f = await sharp(path.join(FLAGS, `${spec.flag.toLowerCase()}.svg`), { density: 200 }).resize(48, 36).png().toBuffer();
    const { flagTop, textTop } = await alignFlag(y, 36, 'Inter', FONT_TEXT, 32);
    layers.push({ input: f, left: textLeft, top: flagTop }); lineLeft = textLeft + 62; flagBottom = flagTop + 36; y = textTop;
  }
  for (const [i, line] of (spec.lines || []).filter(Boolean).entries()) {
    if (y > H - 110) break;
    const l = await text(`<span foreground="${i === 0 ? THEME.text : THEME.muted}">${xml(line)}</span>`, { font: 'Inter', fontfile: FONT_TEXT, size: 32, width: W - (i === 0 ? lineLeft : textLeft) - 64 });
    layers.push({ input: l.data, left: i === 0 ? lineLeft : textLeft, top: y }); y += l.info.height + 10;
    // The next lines start well below the flag, which is taller than the text next to it
    if (i === 0 && flagBottom) y = Math.max(y, flagBottom + 16);
  }
  return base.composite(layers).png({ compressionLevel: 9, palette: false }).toBuffer();
}

// Small in-memory cache: the same image is asked again by every platform the link is shared on
const cache = new Map();
async function image(spec) {
  const key = hash(spec);
  if (cache.has(key)) return cache.get(key);
  const png = await render(spec);
  cache.set(key, png);
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  return png;
}

// URL of the image of a page: /og/<path>.png (the home page is /og/home.png); v changes with the content
function urlFor(canonicalPath, spec) {
  const [p, q] = canonicalPath.split('?');
  return `/og${p === '/' ? '/home' : p}.png?${q ? `${q}&` : ''}v=${hash(spec)}`;
}

module.exports = {
  enabled: Boolean(sharp), specFor, image, urlFor,
  // Shared with src/images/share.js
  sharp, text, xml, ROOT, FLAGS, alignFlag, fonts: () => ({ FONT_TITLE, FONT_TEXT }),
};
