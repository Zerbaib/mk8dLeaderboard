// Fixes the combo of a time (a player can fill in a missing combo from their account, but not change one already set):
//   npm run set-combo -- <submission id>                       shows the time and its combo
//   npm run set-combo -- <submission id> tires=azure-roller    changes one or more parts (character= body= tires= glider=)
// A part is given by its id (t-azure-roller) or its name (azure-roller, "Azure Roller"), of the right kind.
require('dotenv').config({ path: require('path').join(__dirname, '../../.env'), quiet: true }); // same database as the site
const { db } = require('../../src/db');
const { ALL: EVERY_PART, inGame } = require('../../src/game/parts');
const { TRACK_BY_ID, gameOfTrack } = require('../../src/game/tracks');

const FIELDS = { character: 'c', body: 'b', tires: 't', glider: 'g' };
const [idArg, ...changes] = process.argv.slice(2);
const id = Number(idArg);
if (!Number.isInteger(id) || id <= 0) {
  console.error('Usage: npm run set-combo -- <submission id> [character=...] [body=...] [tires=...] [glider=...]');
  process.exit(1);
}
const show = (s) => {
  const name = (pid) => (pid ? `${EVERY_PART.find((p) => p.id === pid)?.name || '?'} (${pid})` : '—');
  console.log(`#${s.id} ${s.player_name} — ${TRACK_BY_ID[s.track_id]?.name || s.track_id} ${s.cc}cc — ${(s.time_ms / 1000).toFixed(3)}s — ${s.status}`);
  for (const f of Object.keys(FIELDS)) console.log(`  ${f.padEnd(9)} ${name(s[f])}`);
};
const get = () => db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);
const sub = get();
if (!sub) { console.error(`No submission #${id}.`); process.exit(1); }
const ALL = EVERY_PART.filter((p) => inGame(p.id, gameOfTrack(sub.track_id))); // the parts of the game of the time
if (!changes.length) { show(sub); process.exit(0); }

const slug = (x) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const set = {};
for (const c of changes) {
  const [field, ...rest] = c.split('=');
  const value = rest.join('=');
  if (!FIELDS[field] || !value) { console.error(`Not understood: "${c}" (use character=, body=, tires= or glider=)`); process.exit(1); }
  const prefix = `${FIELDS[field]}-`;
  const want = value.startsWith(prefix) ? value : `${prefix}${slug(value)}`;
  const part = ALL.find((p) => p.id === want) || ALL.find((p) => p.id.startsWith(prefix) && slug(p.name) === slug(value));
  if (!part) {
    const close = ALL.filter((p) => p.id.startsWith(prefix) && slug(p.name).includes(slug(value).split('-')[0])).map((p) => p.id);
    console.error(`Unknown ${field} "${value}".${close.length ? ` Did you mean: ${close.join(', ')}?` : ''}`);
    process.exit(1);
  }
  set[field] = part.id;
}
console.log('Before:'); show(sub);
db.prepare(`UPDATE submissions SET ${Object.keys(set).map((f) => `${f} = @${f}`).join(', ')} WHERE id = @id`).run({ ...set, id });
console.log('After:'); show(get());
