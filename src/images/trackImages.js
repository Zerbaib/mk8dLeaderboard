// Track preview images placed in public/img/tracks/<track id>.<webp|jpg|jpeg|png|avif>
// A track of another game (id mk8-water-park) uses mk8-water-park.<ext>, else the image of the same track in Deluxe
// (sharedImage, set in src/game/tracks.js and parts.js).
// They are optional: without an image, the site shows a placeholder in the cup's colours.
const fs = require('fs');
const path = require('path');
const paths = require('../config/paths');

const DIR = path.join(paths.IMG, 'tracks');
const EXTS = ['webp', 'avif', 'jpg', 'jpeg', 'png'];

// Fills track.image ('/img/tracks/<file>?v=<mtime>' or null) on the given track objects; returns how many were found
// (also used for the combo part images: scan(parts, PARTS_DIR, '/img/parts'))
function scan(tracks, dir = DIR, base = '/img/tracks') {
  let files = [];
  try { files = fs.readdirSync(dir); } catch { /* no folder yet */ }
  const byId = {};
  for (const f of files) {
    const m = /^(.+)\.([a-z0-9]+)$/i.exec(f);
    if (!m || !EXTS.includes(m[2].toLowerCase())) continue;
    const id = m[1].toLowerCase();
    const prev = byId[id];
    // If several formats exist for one track, the first in EXTS wins
    if (!prev || EXTS.indexOf(m[2].toLowerCase()) < EXTS.indexOf(prev.ext)) {
      let v = 0;
      try { v = Math.round(fs.statSync(path.join(dir, f)).mtimeMs); } catch { /* ignore */ }
      byId[id] = { file: f, ext: m[2].toLowerCase(), v };
    }
  }
  let count = 0;
  for (const t of tracks) {
    const img = byId[t.id] || byId[t.sharedImage];
    t.image = img ? `${base}/${encodeURIComponent(img.file)}?v=${img.v}` : null;
    if (img) count++;
  }
  return count;
}

const PARTS_DIR = path.join(paths.IMG, 'parts');

// These images used to be in public/tracks and public/parts (not in git, copied on the server by hand):
// the missing ones are copied into public/img/ at start. The old folders are left as they were (they can be deleted).
for (const [old, dir] of [[path.join(paths.PUBLIC, 'tracks'), DIR], [path.join(paths.PUBLIC, 'parts'), PARTS_DIR]]) {
  try {
    const files = fs.readdirSync(old).filter((f) => EXTS.includes(path.extname(f).slice(1).toLowerCase()));
    let copied = 0;
    fs.mkdirSync(dir, { recursive: true });
    for (const f of files) if (!fs.existsSync(path.join(dir, f))) { fs.copyFileSync(path.join(old, f), path.join(dir, f)); copied++; }
    if (copied) console.log(`[images] ${copied} image(s) copied from public/${path.basename(old)} to public/img/${path.basename(dir)}`);
  } catch { /* no old folder */ }
}
module.exports = { scan, DIR, PARTS_DIR, EXTS };
