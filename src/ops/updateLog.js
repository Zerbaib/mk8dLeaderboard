// Log of scripts/update.sh (server + site update), shown on the admin page.
// Each run starts with "[date] ===== Mise a jour (cron|manuel) =====" and ends with
// "[date] Termine en Ns, N avertissement(s)" or "[date] Abandon apres Ns" (no end line: still running,
// or killed: "failed" after an hour).
const fs = require('fs');
const { execFile, spawn } = require('child_process');

const LOG_PATH = process.env.UPDATE_LOG || '/var/log/mk8dxtimes-update.log';
const READ_BYTES = 2 * 1024 * 1024; // only the end of the file is read
const MAX_LINES = 3000;             // lines sent for the last run
const RUNNING_FOR = 60 * 60 * 1000; // a run without an end line is "running" for 1 h, then "failed"

const START = /^\[([\d-]+ [\d:]+)\] ===== Mise a jour(?: \((\w+)\))? =====/;
const STAMPED = /^\[([\d-]+ [\d:]+)\] (OK|WARN|FAIL|RUN) {0,3}(.*)$/;
const END = /^\[([\d-]+ [\d:]+)\] Termine en (\d+)s, (\d+) avertissement/;
const ABORT = /^\[([\d-]+ [\d:]+)\] Abandon apres (\d+)s/;

// "2026-12-10 04:00:03" (server local time) -> ISO
const toIso = (s) => { const d = new Date(s.replace(' ', 'T')); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };

function readTail() {
  let fd;
  try {
    fd = fs.openSync(LOG_PATH, 'r');
    const { size } = fs.fstatSync(fd);
    const len = Math.min(size, READ_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    let text = buf.toString('utf8');
    if (len < size) text = text.slice(text.indexOf('\n') + 1); // drop the cut line
    return text;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function clean(text) {
  return text
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '') // colours of the terminal
    .replace(/\x1b[()][A-Z0-9]/g, '')
    .split('\n')
    .map((l) => { const parts = l.split('\r'); return parts[parts.length - 1].trimEnd(); }) // progress bars: last state only
    .filter((l) => l !== '');
}

function summarize(run, now) {
  const end = run.lines.map((l) => l.match(END)).find(Boolean);
  const aborted = run.lines.map((l) => l.match(ABORT)).find(Boolean);
  const fails = run.lines.filter((l) => /^\[[^\]]+\] FAIL /.test(l)).map((l) => l.replace(STAMPED, '$3'));
  const warnings = run.lines.filter((l) => /^\[[^\]]+\] WARN /.test(l)).map((l) => l.replace(STAMPED, '$3'));
  const started = toIso(run.start);
  let status;
  if (end) status = Number(end[3]) > 0 ? 'warning' : 'ok';
  else if (!aborted && started && now - new Date(started).getTime() < RUNNING_FOR) status = 'running';
  else status = 'failed';
  const version = run.lines.map((l) => l.match(/(?:Version en ligne : |Site deja a jour \()(\w{7})/)).filter(Boolean).pop();
  // what was updated: "PKGS name name..." and "COMMIT hash subject" lines
  const packages = run.lines.map((l) => l.match(/^\[[^\]]+\] PKGS (.*)$/)).filter(Boolean)
    .flatMap((m) => m[1].trim().split(/\s+/)).filter(Boolean);
  const commits = run.lines.map((l) => l.match(/^\[[^\]]+\] COMMIT (\w+) (.*)$/)).filter(Boolean)
    .map((m) => ({ hash: m[1], subject: m[2] }));
  const endLine = end || aborted;
  return {
    started,
    mode: run.mode || null,
    status,
    duration: end ? Number(end[2]) : aborted ? Number(aborted[2]) : null,
    version: version ? version[1] : null,
    warnings,
    fails,
    packages,
    commits,
    ended: endLine ? toIso(endLine[1]) : null,
  };
}

// { available, path, last: {..., lines}, history: [...] }
function latest() {
  const text = readTail();
  if (text === null) return { available: false, path: LOG_PATH };
  const runs = [];
  for (const line of clean(text)) {
    const m = line.match(START);
    if (m) runs.push({ start: m[1], mode: m[2], lines: [line] });
    else if (runs.length) runs[runs.length - 1].lines.push(line);
  }
  if (!runs.length) return { available: true, path: LOG_PATH, last: null, history: [] };
  const now = Date.now();
  const last = runs[runs.length - 1];
  const lines = last.lines.length > MAX_LINES
    ? [`... (${last.lines.length - MAX_LINES} lines hidden)`, ...last.lines.slice(-MAX_LINES)]
    : last.lines;
  return {
    available: true,
    path: LOG_PATH,
    last: { ...summarize(last, now), lines },
    history: runs.slice(-11, -1).reverse().map((r) => summarize(r, now)),
  };
}

// Starts the update script from the admin page. It runs in its own systemd unit (systemd-run): the script restarts
// this site's service, which would otherwise kill it with the rest of the service's processes.
const SCRIPT = process.env.UPDATE_SCRIPT || '/root/update.sh';
const UNIT = 'mk8dxtimes-update';

function start() {
  return new Promise((resolve) => {
    if (!fs.existsSync(SCRIPT)) return resolve({ error: `Update script not found (${SCRIPT}).`, status: 500 });
    if (latest().last?.status === 'running') return resolve({ error: 'An update is already running.', status: 409 });
    const args = [`--unit=${UNIT}`, '--collect', '--quiet', '--setenv=UPDATE_MODE=admin', '--setenv=HOME=/root', '/bin/bash', SCRIPT];
    if (!fs.existsSync('/run/systemd/system')) {
      // no systemd (development): detached process
      const child = spawn('/bin/bash', [SCRIPT], { detached: true, stdio: 'ignore', env: { ...process.env, UPDATE_MODE: 'admin' } });
      child.on('error', () => {});
      child.unref();
      return resolve({ ok: true });
    }
    execFile('systemd-run', args, { timeout: 15000 }, (err, stdout, stderr) => {
      if (!err) return resolve({ ok: true });
      const msg = String(stderr || err.message).trim();
      if (/already (exists|loaded|active)/i.test(msg)) return resolve({ error: 'An update is already running.', status: 409 });
      console.error(`[update] systemd-run failed: ${msg}`);
      return resolve({ error: `Could not start the update: ${msg.slice(0, 200)}`, status: 500 });
    });
  });
}

module.exports = { latest, start, LOG_PATH, SCRIPT };
