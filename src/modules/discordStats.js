// Growth of the Discord server: members, joins and leaves, messages, active members, voice, channels, busy hours,
// what new members do. Counted by the bot (src/discord/growth.js) from the events it receives: no message content is
// read, only who wrote in which channel and when. Per-member counts are kept 90 days; daily totals are kept for good.
// Shown on the admin page (Discord tab) and in the weekly report of the staff channel.
const { db } = require('../db/connection');

db.exec(`
CREATE TABLE IF NOT EXISTS dstat_daily (
  day       TEXT PRIMARY KEY,          -- YYYY-MM-DD (UTC)
  members   INTEGER,                   -- member count (last snapshot of the day)
  online    INTEGER,                   -- members online (Discord's approximate count, last snapshot)
  boosts    INTEGER,
  joins     INTEGER NOT NULL DEFAULT 0,
  leaves    INTEGER NOT NULL DEFAULT 0,
  messages  INTEGER NOT NULL DEFAULT 0,
  voice_min INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS dstat_user_day (
  day TEXT NOT NULL, user_id TEXT NOT NULL, messages INTEGER NOT NULL DEFAULT 0, voice_min INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, user_id)
);
CREATE TABLE IF NOT EXISTS dstat_channel_day (
  day TEXT NOT NULL, channel_id TEXT NOT NULL, messages INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, channel_id)
);
CREATE TABLE IF NOT EXISTS dstat_hour (
  day TEXT NOT NULL, hour INTEGER NOT NULL, messages INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, hour)
);
-- Members seen joining since the counting started (and the members already there, joined_at from Discord)
CREATE TABLE IF NOT EXISTS dstat_members (
  user_id      TEXT PRIMARY KEY,
  joined_at    TEXT,                    -- ISO date
  left_at      TEXT,
  first_msg_at TEXT,
  tracked      INTEGER NOT NULL DEFAULT 0   -- 1: joined while the bot was counting (retention is measured on these)
);
`);

const today = () => new Date().toISOString().slice(0, 10);
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// ---------- Counting (in memory, written every minute) ----------
let pending = { daily: new Map(), users: new Map(), channels: new Map(), hours: new Map() };
const inc = (map, key, field, n = 1) => {
  const o = map.get(key) || {};
  o[field] = (o[field] || 0) + n;
  map.set(key, o);
};

function message(userId, channelId, at = Date.now()) {
  const day = dayOf(at);
  inc(pending.daily, day, 'messages');
  inc(pending.users, `${day}|${userId}`, 'messages');
  inc(pending.channels, `${day}|${channelId}`, 'messages');
  inc(pending.hours, `${day}|${new Date(at).getUTCHours()}`, 'messages');
  firstMessage(userId, at);
}
const firstMsgStmt = db.prepare('UPDATE dstat_members SET first_msg_at = ? WHERE user_id = ? AND first_msg_at IS NULL');
const seenFirst = new Set();
function firstMessage(userId, at) {
  if (seenFirst.has(userId)) return;
  seenFirst.add(userId);
  try { firstMsgStmt.run(new Date(at).toISOString(), userId); } catch { /* next time */ }
}

function voice(userId, minutes, at = Date.now()) {
  if (minutes <= 0) return;
  const day = dayOf(at);
  inc(pending.daily, day, 'voice_min', minutes);
  inc(pending.users, `${day}|${userId}`, 'voice_min', minutes);
}

function join(userId, joinedAt = new Date()) {
  inc(pending.daily, today(), 'joins');
  db.prepare(`INSERT INTO dstat_members (user_id, joined_at, tracked) VALUES (?, ?, 1)
    ON CONFLICT(user_id) DO UPDATE SET joined_at = excluded.joined_at, left_at = NULL, tracked = 1, first_msg_at = NULL`)
    .run(userId, joinedAt.toISOString());
  seenFirst.delete(userId);
}
function leave(userId) {
  inc(pending.daily, today(), 'leaves');
  db.prepare('UPDATE dstat_members SET left_at = ? WHERE user_id = ?').run(new Date().toISOString(), userId);
}

// Members already on the server when the counting starts (their join date comes from Discord)
function knownMembers(list) {
  const ins = db.prepare('INSERT OR IGNORE INTO dstat_members (user_id, joined_at, tracked) VALUES (?, ?, 0)');
  db.transaction(() => list.forEach((m) => ins.run(m.id, m.joinedAt ? m.joinedAt.toISOString() : null)))();
}

function snapshot({ members, online, boosts }) {
  db.prepare(`INSERT INTO dstat_daily (day, members, online, boosts) VALUES (@day, @members, @online, @boosts)
    ON CONFLICT(day) DO UPDATE SET members = excluded.members, online = COALESCE(excluded.online, online), boosts = excluded.boosts`)
    .run({ day: today(), members, online: online ?? null, boosts: boosts ?? null });
}

function flush() {
  const p = pending;
  pending = { daily: new Map(), users: new Map(), channels: new Map(), hours: new Map() };
  try {
    db.transaction(() => {
      const d = db.prepare(`INSERT INTO dstat_daily (day, joins, leaves, messages, voice_min) VALUES (@day, @joins, @leaves, @messages, @voice_min)
        ON CONFLICT(day) DO UPDATE SET joins = joins + @joins, leaves = leaves + @leaves, messages = messages + @messages, voice_min = voice_min + @voice_min`);
      p.daily.forEach((o, day) => d.run({ day, joins: o.joins || 0, leaves: o.leaves || 0, messages: o.messages || 0, voice_min: o.voice_min || 0 }));
      const u = db.prepare(`INSERT INTO dstat_user_day (day, user_id, messages, voice_min) VALUES (?, ?, ?, ?)
        ON CONFLICT(day, user_id) DO UPDATE SET messages = messages + excluded.messages, voice_min = voice_min + excluded.voice_min`);
      p.users.forEach((o, k) => { const [day, id] = k.split('|'); u.run(day, id, o.messages || 0, o.voice_min || 0); });
      const c = db.prepare(`INSERT INTO dstat_channel_day (day, channel_id, messages) VALUES (?, ?, ?)
        ON CONFLICT(day, channel_id) DO UPDATE SET messages = messages + excluded.messages`);
      p.channels.forEach((o, k) => { const [day, id] = k.split('|'); c.run(day, id, o.messages); });
      const h = db.prepare(`INSERT INTO dstat_hour (day, hour, messages) VALUES (?, ?, ?)
        ON CONFLICT(day, hour) DO UPDATE SET messages = messages + excluded.messages`);
      p.hours.forEach((o, k) => { const [day, hour] = k.split('|'); h.run(day, Number(hour), o.messages); });
    })();
  } catch (e) { console.error('[discord-stats] Could not save the counts:', e.message); }
}

// Per-member counts are only kept 90 days (the daily totals stay)
function purge() {
  const before = dayOf(Date.now() - 90 * 86400000);
  db.prepare('DELETE FROM dstat_user_day WHERE day < ?').run(before);
  db.prepare('DELETE FROM dstat_channel_day WHERE day < ?').run(before);
  db.prepare('DELETE FROM dstat_hour WHERE day < ?').run(before);
  db.prepare('DELETE FROM dstat_members WHERE left_at IS NOT NULL AND left_at < ?').run(new Date(Date.now() - 90 * 86400000).toISOString());
}

// ---------- Reading ----------
const days = (n, end = Date.now()) => Array.from({ length: n }, (_, i) => dayOf(end - (n - 1 - i) * 86400000));
const sum = (list, k) => list.reduce((a, r) => a + (r[k] || 0), 0);
const distinct = (from, to, field = 'messages') => db.prepare(`SELECT COUNT(DISTINCT user_id) AS n FROM dstat_user_day
  WHERE day >= ? AND day <= ? AND ${field} > 0`).get(from, to).n;

// names: { channel(id), member(id) } from the bot's cache (ids when unknown)
function stats(n = 30, names = {}) {
  const list = days(n);
  const from = list[0]; const to = list[list.length - 1];
  const prevFrom = dayOf(Date.now() - (2 * n - 1) * 86400000); const prevTo = dayOf(Date.now() - n * 86400000);
  const rows = Object.fromEntries(db.prepare('SELECT * FROM dstat_daily WHERE day >= ?').all(prevFrom).map((r) => [r.day, r]));
  const active = Object.fromEntries(db.prepare(`SELECT day, COUNT(*) AS n FROM dstat_user_day WHERE day >= ? AND messages > 0 GROUP BY day`).all(prevFrom).map((r) => [r.day, r.n]));
  const voiceUsers = Object.fromEntries(db.prepare(`SELECT day, COUNT(*) AS n FROM dstat_user_day WHERE day >= ? AND voice_min > 0 GROUP BY day`).all(from).map((r) => [r.day, r.n]));
  // member count: last known value carried over the days without a snapshot
  let last = null;
  const firstKnown = db.prepare('SELECT members FROM dstat_daily WHERE day < ? AND members IS NOT NULL ORDER BY day DESC LIMIT 1').get(from);
  last = firstKnown ? firstKnown.members : null;
  const perDay = list.map((day) => {
    const r = rows[day] || {};
    if (r.members !== null && r.members !== undefined) last = r.members;
    return { day, members: last, online: r.online ?? null, joins: r.joins || 0, leaves: r.leaves || 0, net: (r.joins || 0) - (r.leaves || 0),
      messages: r.messages || 0, active: active[day] || 0, voice: r.voice_min || 0, voiceUsers: voiceUsers[day] || 0 };
  });
  const prev = days(n, Date.now() - n * 86400000).map((day) => ({ ...(rows[day] || {}), active: active[day] || 0 }));
  const now = db.prepare('SELECT * FROM dstat_daily WHERE members IS NOT NULL ORDER BY day DESC LIMIT 1').get() || {};
  const membersAgo = (d) => db.prepare('SELECT members FROM dstat_daily WHERE day <= ? AND members IS NOT NULL ORDER BY day DESC LIMIT 1').get(dayOf(Date.now() - d * 86400000))?.members ?? null;
  const wau = distinct(dayOf(Date.now() - 6 * 86400000), to);
  const mau = distinct(from, to);
  const dauAvg = perDay.reduce((a, r) => a + r.active, 0) / n;
  const channels = db.prepare(`SELECT channel_id, SUM(messages) AS messages FROM dstat_channel_day WHERE day >= ? GROUP BY channel_id ORDER BY messages DESC LIMIT 10`).all(from)
    .map((c) => ({ ...c, name: names.channel ? names.channel(c.channel_id) : c.channel_id }));
  const top = db.prepare(`SELECT user_id, SUM(messages) AS messages, SUM(voice_min) AS voice, COUNT(CASE WHEN messages > 0 THEN 1 END) AS days
    FROM dstat_user_day WHERE day >= ? GROUP BY user_id ORDER BY messages DESC LIMIT 10`).all(from)
    .map((u) => ({ ...u, name: names.member ? names.member(u.user_id) : u.user_id }));
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, messages: 0 }));
  db.prepare('SELECT hour, SUM(messages) AS m FROM dstat_hour WHERE day >= ? GROUP BY hour').all(from).forEach((r) => { hours[r.hour].messages = r.m; });
  const weekdays = Array.from({ length: 7 }, (_, d) => ({ day: d, messages: 0 })); // 0 = Monday
  perDay.forEach((r) => { weekdays[(new Date(`${r.day}T12:00:00Z`).getUTCDay() + 6) % 7].messages += r.messages; });
  // New members of the period (joined while counting): still here, wrote at least once, wrote within 7 days
  const fresh = db.prepare(`SELECT joined_at, left_at, first_msg_at FROM dstat_members WHERE tracked = 1 AND joined_at >= ?`).all(`${from}T00:00:00`);
  const within = (a, b, ms) => a && b && new Date(b) - new Date(a) <= ms;
  const retention = {
    joined: fresh.length,
    stayed: fresh.filter((m) => !m.left_at).length,
    leftWithinDay: fresh.filter((m) => within(m.joined_at, m.left_at, 86400000)).length,
    wrote: fresh.filter((m) => m.first_msg_at).length,
    wroteWithin7d: fresh.filter((m) => within(m.joined_at, m.first_msg_at, 7 * 86400000)).length,
  };
  // Members with an account on the site (their Discord is linked to a player)
  const linked = db.prepare(`SELECT COUNT(*) AS n FROM players p JOIN dstat_members m ON m.user_id = p.discord_id WHERE m.left_at IS NULL`).get().n;
  const sinceRow = db.prepare('SELECT MIN(day) AS d FROM dstat_daily').get();
  const totals = (list) => ({ joins: sum(list, 'joins'), leaves: sum(list, 'leaves'), messages: sum(list, 'messages'), voice: sum(list, 'voice_min') || sum(list, 'voice') });
  return {
    since: sinceRow.d, days: n,
    now: { members: now.members ?? null, online: now.online ?? null, boosts: now.boosts ?? null,
      members7: membersAgo(7), members30: membersAgo(30), linked },
    totals: { ...totals(perDay.map((r) => ({ ...r, voice_min: r.voice }))), active: mau },
    previous: { ...totals(prev), active: distinct(prevFrom, prevTo) },
    dauAvg, wau, mau, stickiness: mau ? dauAvg / mau : 0,
    perDay, channels, top, hours, weekdays, retention,
    inviters: inviters(from, names),
  };
}

// Who brought the new members of the period (from the invite links, recorded by src/discord/events.js)
function inviters(from, names) {
  try {
    return db.prepare(`SELECT inviter_id, COUNT(DISTINCT member_id) AS n FROM invite_joins
      WHERE joined_at >= ? AND inviter_id IS NOT NULL GROUP BY inviter_id ORDER BY n DESC LIMIT 5`).all(`${from} 00:00:00`)
      .map((r) => ({ ...r, name: names.member ? names.member(r.inviter_id) : r.inviter_id }));
  } catch { return []; }
}

module.exports = { message, voice, join, leave, knownMembers, snapshot, flush, purge, stats, today, dayOf };
