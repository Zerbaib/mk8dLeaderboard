// Draws the Discord emoji of a text badge: slanted racing letters, white with an outline in the badge colour,
// on a transparent 128x128 square. On the site the same look is drawn in CSS (.badge-tag).
//   node scripts/badge-icon.js MKC "#246f4a" public/badges/mkc.png
// Discord shows emojis in a small square (22px in a message): a long tag is cut in lines with "|" so that it fills
// the square instead of being a thin strip, e.g. "TOP|10", "PRO|GRESS".
const og = require('../src/og');

const [text, color = '#246f4a', out] = process.argv.slice(2);
if (!text || !out) {
  console.log('Usage: node scripts/badge-icon.js <TEXT|LINE 2> <#colour> <out.png>');
  process.exit(1);
}

(async () => {
  const { sharp, xml } = og;
  const { FONT_TITLE } = og.fonts();
  const S = 128; const R = 6; // outline width
  const draw = async (line, c) => {
    const t = await og.text(`<span foreground="${c}">${xml(line)}</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size: 48 });
    return sharp(t.data).affine([[1, -0.2], [0, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  };
  // One line: the coloured letters stamped all around (outline), then the white letters on top
  const word = async (line) => {
    const fill = await draw(line, '#ffffff');
    const edge = await draw(line, color);
    const { width: w, height: h } = await sharp(fill).metadata();
    const stamps = [];
    for (let a = 0; a < 360; a += 15) {
      stamps.push({ input: edge, left: R + Math.round(R * Math.cos(a * Math.PI / 180)), top: R + Math.round(R * Math.sin(a * Math.PI / 180)) });
    }
    const img = await sharp({ create: { width: w + 2 * R, height: h + 2 * R, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([...stamps, { input: fill, left: R, top: R }]).png().toBuffer();
    return sharp(img).trim().toBuffer({ resolveWithObject: true });
  };
  // Lines stacked and centred
  const lines = await Promise.all(text.split('|').map(word));
  const GAP = 2;
  const W = Math.max(...lines.map((l) => l.info.width));
  const H = lines.reduce((a, l) => a + l.info.height, 0) + GAP * (lines.length - 1);
  let y = 0;
  const trimmed = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(lines.map((l) => { const top = y; y += l.info.height + GAP; return { input: l.data, left: Math.round((W - l.info.width) / 2), top }; }))
    .png().toBuffer();
  const sized = await sharp(trimmed).resize({ width: S - 4, height: S - 4, fit: 'inside' }).toBuffer();
  const m = await sharp(sized).metadata();
  await sharp({ create: { width: S, height: S, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: sized, left: Math.round((S - m.width) / 2), top: Math.round((S - m.height) / 2) }])
    .png({ compressionLevel: 9 }).toFile(out);
  console.log(`${out}: ${text.replace(/\|/g, ' / ')} badge emoji`);
})();
