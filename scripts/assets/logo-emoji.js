// Draws the Discord emojis of the site logo, uploaded by the bot (src/discord/emojis.js), handy in announcements:
//   public/img/emojis/logo.png       the stopwatch alone, emoji :MK8DXTimes:
//   public/img/emojis/logo-<n>.png   the "MK8DX Times" text (white + yellow, dark outline so it reads on light Discord
//                                    too), at about the size of the stopwatch, cut into squares: :MK8DXTimes_1: ...
// Full logo in a message: :MK8DXTimes::MK8DXTimes_1::MK8DXTimes_2:... (no spaces). Run again when the logo changes:
//   node scripts/assets/logo-emoji.js
const fs = require('fs');
const path = require('path');
const paths = require('../../src/config/paths');
const og = require('../../src/images/og');

const DIR = path.join(paths.IMG, 'emojis');
const S = 128; // emoji square
const R = 7; // outline width
const LETTER_H = 66; // height of the text in the squares
const OUTLINE = '#0b1220';
const { sharp } = og;
const empty = (width, height) => sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });

async function wordmark() {
  const { FONT_TITLE } = og.fonts();
  const draw = (white, yellow) => og.text(`<span foreground="${white}">MK8DX</span><span foreground="${yellow}"> Times</span>`,
    { font: 'Russo One', fontfile: FONT_TITLE, size: 96 }).then((t) => t.data);
  const fill = await draw('#ffffff', '#ffc928');
  const edge = await draw(OUTLINE, OUTLINE);
  const { width: w, height: h } = await sharp(fill).metadata();
  const stamps = [];
  for (let a = 0; a < 360; a += 15) {
    stamps.push({ input: edge, left: R + Math.round(R * Math.cos(a * Math.PI / 180)), top: R + Math.round(R * Math.sin(a * Math.PI / 180)) });
  }
  const img = await empty(w + 2 * R, h + 2 * R).composite([...stamps, { input: fill, left: R, top: R }]).png().toBuffer();
  return sharp(img).trim().toBuffer();
}

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  // stopwatch: the 128 px logo of the site
  fs.writeFileSync(path.join(DIR, 'logo.png'), await sharp(path.join(paths.PUBLIC, 'logo.png')).resize(S, S, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toBuffer());
  // text, cut into squares put side by side (starts right at the left edge: it follows the stopwatch)
  const text = await sharp(await wordmark()).resize({ height: LETTER_H }).toBuffer({ resolveWithObject: true });
  const n = Math.ceil((text.info.width + 4) / S);
  const full = await empty(n * S, S).composite([{ input: text.data, left: 2, top: Math.round((S - LETTER_H) / 2) }]).png().toBuffer();
  for (const f of fs.readdirSync(DIR)) if (/^logo-\d+\.png$/.test(f)) fs.unlinkSync(path.join(DIR, f));
  for (let i = 0; i < n; i++) {
    fs.writeFileSync(path.join(DIR, `logo-${i + 1}.png`), await sharp(full).extract({ left: i * S, top: 0, width: S, height: S }).png({ compressionLevel: 9 }).toBuffer());
  }
  console.log(`logo.png + ${n} text part(s) in public/img/emojis`);
})();
