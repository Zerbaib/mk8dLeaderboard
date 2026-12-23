// Admin page tools: find, edit, move back or delete times; rename, merge, link or delete players; moderation lists;
// log of the admin actions. Routes: src/routes/admin.js. Every change that touches the approved times replays the
// activity feed (src/db/activity.js), so the records, PBs and the /activity page stay right.
const fs = require('fs');
const path = require('path');
const { db } = require('./connection');
const { ALL_TRACKS, TRACK_BY_ID, gameOfTrack, ccsOfTrack } = require('../game/tracks');
const { DEFAULT_GAME, GAME_BY_ID } = require('../game/games');
const PARTS = require('../game/parts');
const { COUNTRY_BY_CODE } = require('../game/countries');
const { parseTime, formatTime, parseSplits, readSplits } = require('./time');
const activity = require('./activity');
const paths = require('../config/paths');

db.exec(`CREATE TABLE IF NOT EXISTS admin_log (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  at      TEXT NOT NULL DEFAULT (datetime('now')),
  admin   TEXT NOT NULL,           -- who did it (Discord name), or "Discord: <name>" for the review buttons
  action  TEXT NOT NULL,           -- approve, reject, edit, unapprove, delete, rename, country, merge, discord, badge...
  target  TEXT,                    -- "time #12", "player Grant"
  details TEXT
)`);

const log = (admin, action, target, details = '') => {
  try {
    db.prepare('INSERT INTO admin_log (admin, action, target, details) VALUES (?, ?, ?, ?)').run(admin, action, target, String(details || '').slice(0, 1000));
  } catch (e) { console.error('[admin] Could not write the log:', e.message); }
};
const logList = (limit = 200) => db.prepare('SELECT * FROM admin_log ORDER BY id DESC LIMIT ?').all(limit);

const partName = (id) => (id ? PARTS.byId[id]?.name || id : '—');
// (with its game when it is not the default one)
const trackName = (id) => `${TRACK_BY_ID[id]?.name || id}${gameOfTrack(id) === DEFAULT_GAME ? '' : ` (${GAME_BY_ID[gameOfTrack(id)].short})`}`;
// "Grant, Mario Kart Stadium 150cc, 1:52.345" for the log
const describe = (s) => `${s.player_name}, ${trackName(s.track_id)} ${s.cc}cc, ${formatTime(s.time_ms)}`;

// ---------- Times ----------
const SUB_COLS = `s.id, s.player_name, s.player_id, s.country, s.track_id, s.cc, s.time_ms, s.status, s.created_at, s.reviewed_at,
  s.reviewed_by, s.discord_name, s.verified_at IS NOT NULL AS verified`;

// Search by number (#12 or 12), player name, Discord name or track name
function searchSubs({ q = '', status = '', limit = 50 } = {}) {
  const where = [];
  const params = { limit: Math.min(200, Math.max(1, Number(limit) || 50)) };
  const text = String(q).trim();
  if (/^#?\d+$/.test(text)) { where.push('s.id = @id'); params.id = Number(text.replace('#', '')); } else if (text) {
    const tracks = ALL_TRACKS.filter((t) => `${t.name} ${t.nameFr}`.toLowerCase().includes(text.toLowerCase())).map((t) => t.id);
    params.like = `%${text}%`;
    where.push(`(s.player_name LIKE @like OR s.discord_name LIKE @like${tracks.length ? ` OR s.track_id IN (${tracks.map((_, i) => `@t${i}`).join(', ')})` : ''})`);
    tracks.forEach((t, i) => { params[`t${i}`] = t; });
  }
  if (['pending', 'approved', 'rejected'].includes(status)) { where.push('s.status = @status'); params.status = status; }
  return db.prepare(`SELECT ${SUB_COLS} FROM submissions s ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY s.id DESC LIMIT @limit`).all(params);
}

function subDetail(id) {
  const s = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);
  if (!s) return null;
  delete s.verify_token;
  const a = db.prepare('SELECT kind, tied, prev_ms, prev_name FROM activity WHERE sub_id = ?').get(id) || null;
  const player = s.player_id ? db.prepare('SELECT id, name, country, discord_id FROM players WHERE id = ?').get(s.player_id) : null;
  const history = db.prepare("SELECT * FROM admin_log WHERE target = ? ORDER BY id DESC LIMIT 30").all(`time #${id}`);
  // other times of the player on the same track and class
  const others = db.prepare(`SELECT id, time_ms, status, created_at FROM submissions
    WHERE id != ? AND track_id = ? AND cc = ? AND (player_name = ? COLLATE NOCASE OR (player_id IS NOT NULL AND player_id = ?))
    ORDER BY time_ms LIMIT 20`).all(id, s.track_id, s.cc, s.player_name, s.player_id ?? -1);
  return { sub: { ...s, splits: readSplits(s.splits) }, activity: a, player, history, others, laps: TRACK_BY_ID[s.track_id]?.laps || 3 };
}

// Edits a time. body: { track_id, cc, time, proof_url, comment, character, body, tires, glider, splits: [..] }
// Returns { sub, changes } or { error }
function editSub(id, body, admin) {
  const s = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);
  if (!s) return { status: 404, error: 'Time not found.' };
  const next = {};
  if (body.track_id !== undefined) {
    if (!TRACK_BY_ID[body.track_id]) return { error: 'Unknown track.' };
    next.track_id = body.track_id;
  }
  if (body.cc !== undefined) {
    next.cc = Number(body.cc);
  }
  if (body.time !== undefined) {
    const ms = parseTime(body.time);
    if (!ms || ms < 30000 || ms > 600000) return { error: 'Invalid time. Expected format: 1:23.456' };
    next.time_ms = ms;
  }
  if (body.proof_url !== undefined) {
    const url = String(body.proof_url || '').trim();
    if (url && !/^https?:\/\/\S+$/i.test(url)) return { error: 'The proof link must start with https://' };
    if (url.length > 500) return { error: 'The proof link is too long.' };
    next.proof_url = url || null;
  }
  if (body.comment !== undefined) next.comment = String(body.comment || '').trim().slice(0, 500) || null;
  const combo = {};
  for (const [field, prefix] of [['character', 'c'], ['body', 'b'], ['tires', 't'], ['glider', 'g']]) {
    if (body[field] === undefined) continue;
    const v = String(body[field] || '');
    if (v && !(PARTS.byId[v] && v.startsWith(`${prefix}-`))) return { error: `Unknown ${field}.` };
    combo[field] = v || null;
  }
  Object.assign(next, combo);
  const parts = ['character', 'body', 'tires', 'glider'].map((f) => (f in next ? next[f] : s[f]));
  const trackId = next.track_id || s.track_id;
  const missing = parts.find((id) => id && !PARTS.inGame(id, gameOfTrack(trackId)));
  if (missing) return { error: `${PARTS.byId[missing]?.name || missing} is not in ${GAME_BY_ID[gameOfTrack(trackId)].name}.` };
  if (parts.some(Boolean) && parts.filter(Boolean).length < PARTS.kindsOf(gameOfTrack(trackId)).length) return { error: `Choose the full combo (${PARTS.comboText(gameOfTrack(trackId))}), or none.` };
  const wrongSize = PARTS.sizeError({ character: parts[0], body: parts[1] });
  if (wrongSize) return { error: wrongSize };
  const ccs = ccsOfTrack(trackId);
  if (!ccs.includes(next.cc || s.cc)) return { error: `The class is ${ccs.map((c) => `${c}cc`).join(' or ')}.` };
  const timeMs = next.time_ms || s.time_ms;
  if (body.splits !== undefined) {
    const laps = TRACK_BY_ID[trackId]?.laps || 3;
    const r = parseSplits(Array.isArray(body.splits) ? body.splits : [], laps, timeMs);
    if (r.error) return { error: r.error };
    next.splits = r.splits ? JSON.stringify(r.splits) : null;
  } else if (s.splits && (next.time_ms || next.track_id)) {
    // the time or the track changed: the old splits do not add up any more
    const old = readSplits(s.splits);
    if (old && (old.length !== (TRACK_BY_ID[trackId]?.laps || 3) || Math.abs(old.reduce((a, b) => a + b, 0) - timeMs) > old.length)) next.splits = null;
  }
  // only what really changes
  const changes = Object.entries(next).filter(([k, v]) => (s[k] ?? null) !== (v ?? null));
  if (!changes.length) return { sub: s, changes: [] };
  const show = (k, v) => {
    if (v === null || v === undefined || v === '') return '—';
    if (k === 'time_ms') return formatTime(v);
    if (k === 'track_id') return trackName(v);
    if (['character', 'body', 'tires', 'glider'].includes(k)) return partName(v);
    if (k === 'splits') return (readSplits(v) || []).map((ms) => formatTime(ms).replace(/^0:/, '')).join(' / ') || '—';
    return String(v);
  };
  const text = changes.map(([k, v]) => `${k.replace('_ms', '').replace('_id', '')}: ${show(k, s[k])} → ${show(k, v)}`).join(' · ');
  db.transaction(() => {
    db.prepare(`UPDATE submissions SET ${changes.map(([k]) => `${k} = @${k}`).join(', ')} WHERE id = @id`)
      .run({ ...Object.fromEntries(changes), id });
    if (s.status === 'approved' && changes.some(([k]) => ['time_ms', 'track_id', 'cc'].includes(k))) activity.rebuild();
  })();
  log(admin, 'edit', `time #${id}`, text);
  return { sub: db.prepare('SELECT * FROM submissions WHERE id = ?').get(id), changes: changes.map(([k]) => k), text };
}

// An approved (or rejected) time goes back to the review queue
function unapproveSub(id, admin) {
  const s = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);
  if (!s) return { status: 404, error: 'Time not found.' };
  if (s.status === 'pending') return { error: 'This time is already pending.' };
  db.transaction(() => {
    db.prepare(`UPDATE submissions SET status = 'pending', reviewed_by = NULL, reviewed_at = NULL, reject_reason = NULL,
      verified_at = COALESCE(verified_at, datetime('now')) WHERE id = ?`).run(id);
    db.prepare('DELETE FROM activity WHERE sub_id = ?').run(id);
    if (s.status === 'approved') activity.rebuild();
  })();
  log(admin, 'unapprove', `time #${id}`, `${s.status} → pending (${s.player_name}, ${trackName(s.track_id)} ${s.cc}cc, ${formatTime(s.time_ms)})`);
  return { sub: db.prepare('SELECT * FROM submissions WHERE id = ?').get(id), was: s.status };
}

function deleteSub(id, admin) {
  const s = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);
  if (!s) return { status: 404, error: 'Time not found.' };
  db.transaction(() => {
    db.prepare('DELETE FROM submissions WHERE id = ?').run(id);
    db.prepare('DELETE FROM activity WHERE sub_id = ?').run(id);
    if (s.status === 'approved') activity.rebuild();
  })();
  if (s.proof_file) fs.rm(path.join(paths.UPLOADS, path.basename(s.proof_file)), { force: true }, () => {});
  log(admin, 'delete', `time #${id}`, `${s.status} · ${s.player_name}, ${trackName(s.track_id)} ${s.cc}cc, ${formatTime(s.time_ms)}`);
  return { sub: s };
}

// ---------- Players ----------
function searchPlayersAdmin(q = '', limit = 50) {
  const text = String(q).trim();
  const params = { limit: Math.min(200, Number(limit) || 50) };
  let where = '';
  if (/^#?\d+$/.test(text) && text.length < 10) { where = 'WHERE p.id = @id'; params.id = Number(text.replace('#', '')); } else if (/^\d{15,22}$/.test(text)) { where = 'WHERE p.discord_id = @d'; params.d = text; } else if (text) { where = 'WHERE p.name LIKE @like'; params.like = `%${text}%`; }
  return db.prepare(`SELECT p.id, p.name, p.country, p.discord_id, p.created_at,
      (SELECT COUNT(*) FROM submissions s WHERE s.player_id = p.id AND s.status = 'approved') AS approved,
      (SELECT COUNT(*) FROM submissions s WHERE s.player_id = p.id) AS total
    FROM players p ${where} ORDER BY ${text ? 'LENGTH(p.name), p.name' : 'p.id DESC'} LIMIT @limit`).all(params);
}

function playerDetail(id) {
  const player = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (!player) return null;
  const counts = db.prepare(`SELECT status, COUNT(*) AS n FROM submissions WHERE player_id = ? GROUP BY status`).all(id)
    .reduce((o, r) => ({ ...o, [r.status]: r.n }), {});
  const discordName = player.discord_id ? db.prepare('SELECT discord_name FROM sessions WHERE discord_id = ? ORDER BY created_at DESC LIMIT 1').get(player.discord_id)?.discord_name
    || db.prepare('SELECT discord_name FROM submissions WHERE discord_id = ? AND discord_name IS NOT NULL ORDER BY id DESC LIMIT 1').get(player.discord_id)?.discord_name : null;
  const lastSeen = player.discord_id ? db.prepare('SELECT MAX(last_seen) AS t FROM sessions WHERE discord_id = ?').get(player.discord_id)?.t : null;
  const manual = player.discord_id ? db.prepare('SELECT role_key, added_by, added_at FROM manual_roles WHERE discord_id = ?').all(player.discord_id) : [];
  let contests = [];
  try {
    contests = db.prepare(`SELECT pb.badge, pb.event_id, pb.awarded_at, e.title FROM player_badges pb LEFT JOIN events e ON e.id = pb.event_id
      WHERE pb.player_id = ? ORDER BY pb.awarded_at`).all(id);
  } catch { contests = []; }
  const latest = db.prepare(`SELECT ${SUB_COLS} FROM submissions s WHERE s.player_id = ? ORDER BY s.id DESC LIMIT 15`).all(id);
  const history = db.prepare('SELECT * FROM admin_log WHERE target = ? ORDER BY id DESC LIMIT 30').all(`player #${id}`);
  return { player, counts, discordName, lastSeen, manual, contests, latest, history };
}

const validName = (name) => {
  if (name.length < 2 || name.length > 32) return 'The player name must be between 2 and 32 characters long.';
  if (/[<>@#`]|^\s|\s$/.test(name)) return 'The player name contains forbidden characters.';
  return null;
};

function renamePlayer(id, name, admin) {
  const p = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (!p) return { status: 404, error: 'Player not found.' };
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  const bad = validName(clean);
  if (bad) return { error: bad };
  if (clean === p.name) return { player: p };
  if (db.prepare('SELECT 1 FROM players WHERE name = ? AND id != ?').get(clean, id)) {
    return { error: `"${clean}" is already used by another player: merge them instead.` };
  }
  db.transaction(() => {
    db.prepare('UPDATE players SET name = ? WHERE id = ?').run(clean, id);
    db.prepare('UPDATE submissions SET player_name = ? WHERE player_id = ?').run(clean, id);
  })();
  log(admin, 'rename', `player #${id}`, `${p.name} → ${clean}`);
  return { player: db.prepare('SELECT * FROM players WHERE id = ?').get(id) };
}

function setPlayerCountry(id, country, admin) {
  const p = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (!p) return { status: 404, error: 'Player not found.' };
  const code = String(country || '').toUpperCase();
  if (!COUNTRY_BY_CODE[code]) return { error: 'Unknown country.' };
  if (code === p.country) return { player: p };
  db.transaction(() => {
    db.prepare('UPDATE players SET country = ? WHERE id = ?').run(code, id);
    db.prepare('UPDATE submissions SET country = ? WHERE player_id = ?').run(code, id);
    activity.rebuild(); // national / regional records change with the country
  })();
  log(admin, 'country', `player #${id}`, `${p.name}: ${p.country} → ${code}`);
  return { player: db.prepare('SELECT * FROM players WHERE id = ?').get(id) };
}

// Links a Discord account (id) to the player, or unlinks it (null)
function setPlayerDiscord(id, discordId, admin) {
  const p = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (!p) return { status: 404, error: 'Player not found.' };
  const d = discordId ? String(discordId).trim() : null;
  if (d && !/^\d{15,22}$/.test(d)) return { error: 'A Discord ID is a number of 17 to 20 digits (right click on the member → Copy User ID).' };
  if (d === p.discord_id) return { player: p, old: p.discord_id };
  if (d) {
    const other = db.prepare('SELECT name FROM players WHERE discord_id = ? AND id != ?').get(d, id);
    if (other) return { error: `This Discord account is already linked to "${other.name}".` };
  }
  db.prepare('UPDATE players SET discord_id = ? WHERE id = ?').run(d, id);
  log(admin, 'discord', `player #${id}`, `${p.name}: ${p.discord_id || 'none'} → ${d || 'none'}`);
  return { player: db.prepare('SELECT * FROM players WHERE id = ?').get(id), old: p.discord_id };
}

// Moves everything of player `fromId` to player `intoId`, then deletes `fromId`
function mergePlayers(fromId, intoId, admin) {
  if (fromId === intoId) return { error: 'Choose two different players.' };
  const from = db.prepare('SELECT * FROM players WHERE id = ?').get(fromId);
  const into = db.prepare('SELECT * FROM players WHERE id = ?').get(intoId);
  if (!from || !into) return { status: 404, error: 'Player not found.' };
  if (from.discord_id && into.discord_id && from.discord_id !== into.discord_id) {
    return { error: `Both players are linked to a different Discord account. Unlink "${from.name}" first.` };
  }
  let moved = 0;
  db.transaction(() => {
    moved = db.prepare('UPDATE submissions SET player_id = ?, player_name = ?, country = ? WHERE player_id = ?').run(into.id, into.name, into.country, from.id).changes;
    // pending times sent under the old name (no player yet)
    db.prepare("UPDATE submissions SET player_name = ? WHERE player_id IS NULL AND player_name = ? COLLATE NOCASE").run(into.name, from.name);
    try {
      db.prepare('INSERT OR IGNORE INTO player_badges (player_id, badge, event_id, awarded_at) SELECT ?, badge, event_id, awarded_at FROM player_badges WHERE player_id = ?').run(into.id, from.id);
      db.prepare('DELETE FROM player_badges WHERE player_id = ?').run(from.id);
      db.prepare('UPDATE event_winners SET player_id = ? WHERE player_id = ?').run(into.id, from.id);
      db.prepare('DELETE FROM event_snapshots WHERE player_id = ?').run(from.id);
    } catch { /* contest tables not created yet */ }
    db.prepare('UPDATE activity SET prev_player_id = ? WHERE prev_player_id = ?').run(into.id, from.id);
    const discordId = into.discord_id || from.discord_id;
    db.prepare('DELETE FROM players WHERE id = ?').run(from.id);
    if (discordId !== into.discord_id) db.prepare('UPDATE players SET discord_id = ? WHERE id = ?').run(discordId, into.id);
    activity.rebuild();
  })();
  fs.rm(path.join(paths.UPLOADS, 'avatars', `${Number(from.id)}.webp`), { force: true }, () => {});
  const text = `${from.name} (#${from.id}) → ${into.name} (#${into.id}): ${moved} time(s) moved`;
  log(admin, 'merge', `player #${into.id}`, text);
  log(admin, 'merge', `player #${from.id}`, text);
  return { player: db.prepare('SELECT * FROM players WHERE id = ?').get(into.id), moved, discordIds: [from.discord_id, into.discord_id].filter(Boolean) };
}

// Like npm run delete-player: the player, all their times, contest badges, MKC profile and picture
function deletePlayer(id, admin) {
  const p = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (!p) return { status: 404, error: 'Player not found.' };
  const subs = db.prepare('SELECT id, proof_file, discord_message_id FROM submissions WHERE player_id = ? OR (player_id IS NULL AND player_name = ? COLLATE NOCASE)').all(id, p.name);
  db.transaction(() => {
    const del = db.prepare('DELETE FROM submissions WHERE id = ?');
    const delA = db.prepare('DELETE FROM activity WHERE sub_id = ?');
    subs.forEach((s) => { del.run(s.id); delA.run(s.id); });
    db.prepare('DELETE FROM players WHERE id = ?').run(id);
    try { db.prepare('DELETE FROM player_badges WHERE player_id = ?').run(id); } catch { /* no contest table */ }
    if (p.discord_id) {
      try { db.prepare('DELETE FROM mkc_profiles WHERE discord_id = ?').run(p.discord_id); } catch { /* no MKC table */ }
      db.prepare('DELETE FROM manual_roles WHERE discord_id = ?').run(p.discord_id);
      db.prepare('DELETE FROM dm_optin WHERE discord_id = ?').run(p.discord_id);
    }
    activity.rebuild();
  })();
  subs.filter((s) => s.proof_file).forEach((s) => fs.rm(path.join(paths.UPLOADS, path.basename(s.proof_file)), { force: true }, () => {}));
  fs.rm(path.join(paths.UPLOADS, 'avatars', `${Number(id)}.webp`), { force: true }, () => {});
  log(admin, 'delete', `player #${id}`, `${p.name} and ${subs.length} time(s)`);
  return { player: p, deleted: subs.length, messages: subs.map((s) => s.discord_message_id).filter(Boolean) };
}

// ---------- Moderation ----------
function moderation() {
  const approved = db.prepare(`SELECT s.id, s.player_name, s.player_id, s.country, s.track_id, s.cc, s.time_ms, s.status, s.splits,
      s.proof_url, s.proof_file, s.reviewed_by, s.created_at FROM submissions s WHERE s.status IN ('approved', 'pending')`).all();
  // best approved time of each track and class
  const best = new Map();
  for (const r of approved) {
    if (r.status !== 'approved') continue;
    const k = `${r.track_id}:${r.cc}`;
    const list = best.get(k) || [];
    list.push(r);
    best.set(k, list);
  }
  const suspicious = [];
  for (const r of approved) {
    const reasons = [];
    // much faster than the best time of the other players
    const others = (best.get(`${r.track_id}:${r.cc}`) || []).filter((o) => o.id !== r.id && o.player_id !== r.player_id && o.player_name.toLowerCase() !== r.player_name.toLowerCase());
    const same = (o) => o.id !== r.id && (o.player_id ? o.player_id === r.player_id : o.player_name.toLowerCase() === r.player_name.toLowerCase());
    // an old time of the player already beaten by their own better time: only their best one is looked at
    const beatenByOwn = r.status === 'approved' && (best.get(`${r.track_id}:${r.cc}`) || []).some((o) => same(o) && o.time_ms < r.time_ms);
    if (others.length && !beatenByOwn && r.reviewed_by !== 'mkwrs.com import') {
      const rec = Math.min(...others.map((o) => o.time_ms));
      if (r.time_ms < rec * 0.98) reasons.push(`${((rec - r.time_ms) / 1000).toFixed(3)} s faster than the best other time (${formatTime(rec)})`);
    }
    const laps = TRACK_BY_ID[r.track_id]?.laps || 3;
    const sp = readSplits(r.splits);
    if (sp) {
      const sum = sp.reduce((a, b) => a + b, 0);
      if (sp.length !== laps) reasons.push(`${sp.length} lap splits instead of ${laps}`);
      else if (Math.abs(sum - r.time_ms) > laps) reasons.push(`lap splits add up to ${formatTime(sum)}`);
    }
    if (reasons.length) suspicious.push({ ...r, splits: sp, reasons });
  }
  const imported = (r) => r.reviewed_by === 'mkwrs.com import';
  const noProof = approved.filter((r) => r.status === 'approved' && !r.proof_url && !r.proof_file && !imported(r));
  const missingFile = approved.filter((r) => r.proof_file && !fs.existsSync(path.join(paths.UPLOADS, path.basename(r.proof_file))));
  const duplicates = db.prepare(`SELECT player_name, track_id, cc, time_ms, COUNT(*) AS n, GROUP_CONCAT(id || ':' || status) AS ids
    FROM submissions WHERE status != 'rejected' GROUP BY LOWER(player_name), track_id, cc, time_ms HAVING n > 1 ORDER BY MAX(id) DESC LIMIT 100`).all()
    .map((d) => ({ ...d, ids: d.ids.split(',').map((x) => { const [id, status] = x.split(':'); return { id: Number(id), status }; }) }));
  const strip = (r) => ({ id: r.id, player_name: r.player_name, country: r.country, track_id: r.track_id, cc: r.cc, time_ms: r.time_ms, status: r.status, proof_url: r.proof_url, proof_file: r.proof_file });
  return {
    suspicious: suspicious.slice(0, 100).map((r) => ({ ...strip(r), reasons: r.reasons })),
    noProof: noProof.slice(0, 100).map(strip), noProofCount: noProof.length,
    missingFile: missingFile.slice(0, 100).map(strip),
    duplicates,
  };
}

// Proof links of the approved times, for the dead link check
const proofLinks = () => db.prepare(`SELECT id, player_name, country, track_id, cc, time_ms, proof_url FROM submissions
  WHERE status = 'approved' AND proof_url IS NOT NULL ORDER BY id DESC`).all();

// ---------- Cleanup ----------
// Files in uploads/ that no time points to any more (profile pictures are in uploads/avatars and are not counted)
function orphanFiles() {
  let names = [];
  try { names = fs.readdirSync(paths.UPLOADS, { withFileTypes: true }).filter((d) => d.isFile() && !d.name.startsWith('.')).map((d) => d.name); } catch { return []; }
  const used = new Set(db.prepare('SELECT proof_file FROM submissions WHERE proof_file IS NOT NULL').all().map((r) => path.basename(r.proof_file)));
  return names.filter((n) => !used.has(n)).map((n) => {
    let st = null;
    try { st = fs.statSync(path.join(paths.UPLOADS, n)); } catch { /* gone */ }
    return st ? { name: n, size: st.size, at: st.mtime.toISOString() } : null;
  }).filter(Boolean);
}
// Files older than one hour only: a time being sent right now has its file written before its row
function deleteOrphans(admin) {
  const old = orphanFiles().filter((f) => Date.now() - new Date(f.at).getTime() > 3600000);
  let bytes = 0;
  old.forEach((f) => { try { fs.rmSync(path.join(paths.UPLOADS, f.name)); bytes += f.size; } catch { /* nothing */ } });
  log(admin, 'cleanup', 'uploads', `${old.length} file(s) without a time deleted (${Math.round(bytes / 1048576)} MB)`);
  return { deleted: old.length, bytes };
}
function rejectedStats() {
  return db.prepare(`SELECT COUNT(*) AS n, MIN(reviewed_at) AS oldest,
    SUM(CASE WHEN proof_file IS NOT NULL THEN 1 ELSE 0 END) AS files FROM submissions WHERE status = 'rejected'`).get();
}
function purgeRejectedOlder(days, admin) {
  const d = Math.max(0, Math.min(3650, Number(days) || 0));
  const n = db.prepare("SELECT COUNT(*) AS n FROM submissions WHERE status = 'rejected' AND reviewed_at < datetime('now', ?)").get(`-${d} days`).n;
  const files = require('./submissions').purgeRejected(d);
  files.forEach((f) => fs.rm(path.join(paths.UPLOADS, path.basename(f)), { force: true }, () => {}));
  log(admin, 'cleanup', 'rejected times', `${n} rejected time(s) older than ${d} day(s) deleted (${files.length} proof file(s))`);
  return { deleted: n, files: files.length };
}

module.exports = {
  log, logList, describe, searchSubs, subDetail, editSub, unapproveSub, deleteSub,
  searchPlayersAdmin, playerDetail, renamePlayer, setPlayerCountry, setPlayerDiscord, mergePlayers, deletePlayer,
  moderation, proofLinks, orphanFiles, deleteOrphans, rejectedStats, purgeRejectedOlder,
};
