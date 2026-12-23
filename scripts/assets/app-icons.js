// Draws the icons of the installed app (home screen of phones, desktop) from assets/logo-icon.svg: public/img/icons
//   app-192.png, app-512.png   the logo on the background of the site
//   app-maskable-512.png       same with more margin: Android cuts it into a circle, a square... and only keeps
//                              for sure the middle circle (80% of the width)
// The iPhone uses public/apple-touch-icon.png. Run again when the logo changes:
//   node scripts/assets/app-icons.js
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const paths = require('../../src/config/paths');
const { PALETTES } = require('../../src/config/theme');

const DIR = path.join(paths.IMG, 'icons');
const LOGO = path.join(paths.ROOT, 'assets', 'logo-icon.svg');

async function icon(name, size, logoSize) {
  const logo = await sharp(LOGO).trim().resize(logoSize, logoSize, { fit: 'inside' }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: PALETTES.default.bg } })
    .composite([{ input: logo }]).png({ compressionLevel: 9 }).toFile(path.join(DIR, name));
}

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  await icon('app-192.png', 192, 160);
  await icon('app-512.png', 512, 426);
  await icon('app-maskable-512.png', 512, 340);
  console.log('3 icons in public/img/icons');
})();
