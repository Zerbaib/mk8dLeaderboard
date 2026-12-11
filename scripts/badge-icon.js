// Draws the Discord emoji of a text badge: slanted racing letters, white with an outline in the badge colour,
// on a transparent 128x128 square. On the site the same look is drawn in CSS (.badge-tag).
//   node scripts/badge-icon.js MKC "#246f4a" public/badges/mkc.png
const og = require('../src/og');

const [text, color = '#246f4a', out] = process.argv.slice(2);
if (!text || !out) {
  console.log('Usage: node scripts/badge-icon.js <TEXT> <#colour> <out.png>');
  process.exit(1);
}

(async () => {
  const { sharp, xml } = og;
  const { FONT_TITLE } = og.fonts();
  const S = 128; const R = 6; // outline width
  const draw = async (c) => {
    const t = await og.text(`<span foreground="${c}">${xml(text)}</span>`, { font: 'Russo One', fontfile: FONT_TITLE, size: 48 });
    return sharp(t.data).affine([[1, -0.2], [0, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  };
  const fill = await draw('#ffffff');
  const line = await draw(color);
  const { width: w, height: h } = await sharp(fill).metadata();
  // Outline: the coloured letters stamped all around, then the white letters on top
  const stamps = [];
  for (let a = 0; a < 360; a += 15) {
    stamps.push({ input: line, left: R + Math.round(R * Math.cos(a * Math.PI / 180)), top: R + Math.round(R * Math.sin(a * Math.PI / 180)) });
  }
  const word = await sharp({ create: { width: w + 2 * R, height: h + 2 * R, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([...stamps, { input: fill, left: R, top: R }]).png().toBuffer();
  const trimmed = await sharp(word).trim().toBuffer();
  const sized = await sharp(trimmed).resize({ width: S - 8, height: S - 8, fit: 'inside' }).toBuffer();
  const m = await sharp(sized).metadata();
  await sharp({ create: { width: S, height: S, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: sized, left: Math.round((S - m.width) / 2), top: Math.round((S - m.height) / 2) }])
    .png({ compressionLevel: 9 }).toFile(out);
  console.log(`${out}: ${text} badge emoji`);
})();
