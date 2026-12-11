// Downloads the combo part icons (characters, bodies, tires, gliders) from the Super Mario Wiki into public/img/parts/,
// where the site picks them up automatically (shown in the combo picker and next to the times).
//
//   npm run download-part-images            download the missing images
//   npm run download-part-images -- --force replace the existing ones too
//
// Images © Nintendo, used by a non-commercial fan site to identify the parts.
// The wiki's API is used politely: a few requests to get the URLs, then one download per second.
const fs = require('fs');
const path = require('path');
const { ALL } = require('../../src/game/parts');
const { PARTS_DIR: DIR } = require('../../src/images/trackImages');

const API = 'https://www.mariowiki.com/api.php';
const HEADERS = { 'User-Agent': 'mk8dx-leaderboard part images (non-commercial fan site)' };
const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let sharp = null;
try { sharp = require('sharp'); } catch { /* keep PNG */ }
const existing = (id) => fs.readdirSync(DIR).some((f) => f.toLowerCase().startsWith(`${id}.`));
async function save(id, png) {
  fs.readdirSync(DIR).filter((f) => f.toLowerCase().startsWith(`${id}.`)).forEach((f) => fs.unlinkSync(path.join(DIR, f)));
  // Icons are shown small: 96 px is plenty, and keeps the files tiny (transparency is kept)
  // Transparent borders are trimmed so that every icon fills its box (tire icons have a lot of empty space)
  if (sharp) {
    const trimmed = await sharp(png).trim().toBuffer().catch(() => png);
    fs.writeFileSync(path.join(DIR, `${id}.webp`), await sharp(trimmed).resize(96, 96, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer());
  }
  else fs.writeFileSync(path.join(DIR, `${id}.png`), png);
}

async function main() {
  fs.mkdirSync(DIR, { recursive: true });
  const todo = ALL.filter((p) => force || !existing(p.id));
  if (!todo.length) { console.log(`All ${ALL.length} part images are already there (use --force to download them again).`); return; }
  console.log(`Getting the address of ${todo.length} image(s)...`);
  const urls = {};
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const params = new URLSearchParams({ action: 'query', prop: 'imageinfo', iiprop: 'url', format: 'json', formatversion: '2',
      titles: batch.map((p) => `File:${p.file}`).join('|') });
    const res = await fetch(`${API}?${params}`, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const byTitle = {};
    for (const p of data.query.pages) if (p.imageinfo) byTitle[p.title] = p.imageinfo[0].url;
    for (const n of data.query.normalized || []) if (byTitle[n.to]) byTitle[n.from] = byTitle[n.to];
    for (const p of batch) urls[p.id] = byTitle[`File:${p.file}`] || byTitle[`File:${p.file.replace(/_/g, ' ')}`];
    await sleep(1000);
  }
  let ok = 0; const failed = [];
  for (const p of todo) {
    if (!urls[p.id]) { failed.push(`${p.name} (not found on the wiki)`); continue; }
    try {
      const res = await fetch(urls[p.id], { headers: HEADERS, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 200 || buf.subarray(1, 4).toString() !== 'PNG') throw new Error('not a PNG image');
      await save(p.id, buf);
      ok++;
      process.stdout.write(`\r  ${ok}/${todo.length} ${p.name.padEnd(30)}`);
    } catch (e) { failed.push(`${p.name} (${e.message})`); }
    await sleep(1000);
  }
  console.log(`\nDone: ${ok} image(s) downloaded into public/img/parts/${sharp ? ' (WebP)' : ''}.`);
  if (failed.length) console.log(`Failed: ${failed.join(', ')}\nRun the command again to retry the missing ones.`);
  console.log('The site shows them within 2 minutes (no restart needed).');
}

main().catch((e) => { console.error(`Download failed: ${e.message}`); process.exit(1); });
