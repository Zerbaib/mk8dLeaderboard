// Times: "1:23.456" <-> milliseconds
function parseTime(str) {
  const m = /^\s*(\d{1,2}):([0-5]\d)[.,:](\d{3})\s*$/.exec(String(str || ''));
  if (!m) return null;
  const ms = Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number(m[3]);
  return ms > 0 ? ms : null;
}

function formatTime(ms) {
  const min = Math.floor(ms / 60000);
  const sec = Math.floor((ms % 60000) / 1000);
  const milli = ms % 1000;
  return `${min}:${String(sec).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
}

// One lap: "35.123" or "0:35.123"
function parseLap(str) {
  const v = String(str || '').trim();
  if (/^\d{1,2}[.,]\d{3}$/.test(v)) return parseTime(`0:${v.padStart(6, '0')}`);
  return parseTime(v);
}

// Lap splits of a time: all laps or none. Their sum must be the time (the game rounds each lap: up to
// 1 ms per lap of difference). Returns { splits } (null when none given) or { error }.
function parseSplits(values, laps, timeMs) {
  const list = values.slice(0, laps).map((v) => String(v || '').trim());
  if (list.every((v) => !v)) return { splits: null };
  if (list.length < laps || list.some((v) => !v)) return { error: `Give the ${laps} lap times, or none.` };
  const splits = list.map(parseLap);
  if (splits.some((ms) => !ms || ms < 5000 || ms > 200000)) return { error: 'Invalid lap time. Expected format: 35.123' };
  const sum = splits.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - timeMs) > laps) return { error: `The lap times add up to ${formatTime(sum)}, not to the time ${formatTime(timeMs)}.` };
  return { splits };
}

// Stored splits (JSON) -> array of milliseconds, or null
const readSplits = (json) => { try { const a = JSON.parse(json || 'null'); return Array.isArray(a) && a.length ? a : null; } catch { return null; } };

module.exports = { parseTime, formatTime, parseLap, parseSplits, readSplits };
