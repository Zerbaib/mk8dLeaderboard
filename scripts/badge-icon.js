// Draws the Discord emojis of the badges (src/badges.js): slanted racing letters, white with an outline in the badge
// colour, on transparent 128x128 squares. On the site the same look is drawn in CSS (.badge-tag).
//   node scripts/badge-icon.js          redraws every badge
//   node scripts/badge-icon.js totw     redraws one badge
//
// Discord shows emojis in a small square (22px in a message), so each badge is drawn two ways:
//   public/badges/<id>.png        the whole tag in one square, long tags on two lines (`lines`, e.g. "TOP|10");
//                                 also the MKC role icon. Used with BADGE_EMOJIS=single
//   public/badges/<id>-<n>.png    the tag at the size of the text, cut into squares put side by side in the
//                                 message (TOTW -> 2 emojis). Used with BADGE_EMOJIS=split (default)
const fs = require('fs');
const path = require('path');
const og = require('../src/og');
const { BADGES } = require('../src/badges');

const DIR = path.join(__dirname, '..', 'public', 'badges');
const S = 128; // emoji square
const R = 6; // outline width
const LETTER_H = 64; // height of the letters in the cut emojis (about the size of the message text)
const { sharp, xml } = og;
const empty = (width, height) => sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });

// One line of text: the coloured letters stamped all around (outline), then the white letters on top; trimmed
async function word(line, color) {
  const { FONT_TITLE } = og.fonts();
  const draw = async (c) => {
    const t = await og.text(`<span foreground="${c}">${xml(line)}</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size: 48 });
    return sharp(t.data).affine([[1, -0.2], [0, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  };
  const fill = await draw('#ffffff');
  const edge = await draw(color);
  const { width: w, height: h } = await sharp(fill).metadata();
  const stamps = [];
  for (let a = 0; a < 360; a += 15) {
    stamps.push({ input: edge, left: R + Math.round(R * Math.cos(a * Math.PI / 180)), top: R + Math.round(R * Math.sin(a * Math.PI / 180)) });
  }
  const img = await empty(w + 2 * R, h + 2 * R).composite([...stamps, { input: fill, left: R, top: R }]).png().toBuffer();
  return sharp(img).trim().toBuffer({ resolveWithObject: true });
}

// Whole tag in one square: lines stacked and centred, as big as the square allows
async function single(b) {
  const lines = await Promise.all((b.lines || b.tag).split('|').map((l) => word(l, b.color)));
  const GAP = 2;
  const W = Math.max(...lines.map((l) => l.info.width));
  const H = lines.reduce((a, l) => a + l.info.height, 0) + GAP * (lines.length - 1);
  let y = 0;
  const block = await empty(W, H).composite(lines.map((l) => {
    const top = y; y += l.info.height + GAP;
    return { input: l.data, left: Math.round((W - l.info.width) / 2), top };
  })).png().toBuffer();
  const sized = await sharp(block).resize({ width: S - 4, height: S - 4, fit: 'inside' }).toBuffer({ resolveWithObject: true });
  return empty(S, S).composite([{ input: sized.data, left: Math.round((S - sized.info.width) / 2), top: Math.round((S - sized.info.height) / 2) }])
    .png({ compressionLevel: 9 }).toBuffer();
}

// Tag at the size of the text, cut into squares. The word is shifted so that the cuts fall between letters
// (where there is no white fill), since Discord leaves a thin space between two emojis.
async function parts(b) {
  const w = await word(b.tag, b.color);
  const scaled = await sharp(w.data).resize({ height: LETTER_H }).toBuffer({ resolveWithObject: true });
  const ww = scaled.info.width;
  const n = Math.max(1, Math.ceil((ww + 4) / S));
  const W = n * S;
  const raw = await sharp(scaled.data).ensureAlpha().raw().toBuffer();
  const white = new Array(ww).fill(0);
  for (let x = 0; x < ww; x++) {
    for (let y = 0; y < LETTER_H; y++) {
      const i = (y * ww + x) * 4;
      if (raw[i + 3] > 40 && Math.min(raw[i], raw[i + 1], raw[i + 2]) > 170) white[x] += 1;
    }
  }
  const cost = (left) => {
    let c = 0;
    for (let k = 1; k < n; k++) for (let d = -2; d <= 1; d++) c += white[k * S - left + d] || 0;
    return c * 100 + Math.abs(left - (W - ww) / 2); // fewest white pixels cut, then as centred as possible
  };
  let left = Math.round((W - ww) / 2);
  for (let l = 2; l <= W - ww - 2; l++) if (cost(l) < cost(left)) left = l;
  const full = await empty(W, S).composite([{ input: scaled.data, left, top: Math.round((S - LETTER_H) / 2) }]).png().toBuffer();
  const out = [];
  for (let i = 0; i < n; i++) out.push(await sharp(full).extract({ left: i * S, top: 0, width: S, height: S }).png({ compressionLevel: 9 }).toBuffer());
  return out;
}

(async () => {
  const only = process.argv[2];
  const list = only ? BADGES.filter((b) => b.id === only) : BADGES;
  if (!list.length) { console.log(`Unknown badge "${only}". Badges: ${BADGES.map((b) => b.id).join(', ')}`); process.exit(1); }
  for (const b of list) {
    fs.writeFileSync(path.join(DIR, `${b.id}.png`), await single(b));
    for (const f of fs.readdirSync(DIR)) if (new RegExp(`^${b.id}-\\d+\\.png$`).test(f)) fs.unlinkSync(path.join(DIR, f));
    const p = await parts(b);
    p.forEach((buf, i) => fs.writeFileSync(path.join(DIR, `${b.id}-${i + 1}.png`), buf));
    console.log(`${b.id}: ${b.id}.png + ${p.length} part(s)`);
  }
})();
