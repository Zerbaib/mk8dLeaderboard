// Admin page: statistics, charts, server update
import { esc, meta, R, $app, url } from './context.js';
import { updateHead } from './nav.js';
import { TABS } from './adminTools.js';

const nf = (n) => Number(n || 0).toLocaleString('en-US');
const shortDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const ago = (ms) => {
  if (!ms) return '—';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
};

// Single-series bar chart (one value per day): thin bars, recessive grid, hover tooltip, table view
// unit: [singular, plural]
const plural = (n, unit) => (n === 1 ? unit[0] : unit[1]);
function barChart(id, title, rows, unit) {
  const W = 720; const H = 220; const pad = { l: 34, r: 8, t: 12, b: 26 };
  const max = Math.max(1, ...rows.map((r) => r.n));
  const step = Math.max(1, Math.ceil(max / 4));
  const top = step * Math.ceil(max / step);
  const iw = W - pad.l - pad.r; const ih = H - pad.t - pad.b;
  const slot = iw / rows.length; const bw = Math.max(2, slot - 2); // 2px gap between bars
  const y = (v) => pad.t + ih - (v / top) * ih;
  const ticks = []; for (let v = 0; v <= top; v += step) ticks.push(v);
  const total = rows.reduce((a, r) => a + r.n, 0);
  const bars = rows.map((r, i) => {
    const x = pad.l + i * slot + 1; const h = (r.n / top) * ih;
    const radius = Math.min(4, bw / 2, h);
    const path = h > 0
      ? `M${x},${pad.t + ih} v${-(h - radius)} q0,${-radius} ${radius},${-radius} h${bw - 2 * radius} q${radius},0 ${radius},${radius} v${h - radius} z`
      : '';
    return `${path ? `<path d="${path}" class="bar"/>` : ''}<rect class="hit" x="${pad.l + i * slot}" y="${pad.t}" width="${slot}" height="${ih}" data-i="${i}"/>`;
  }).join('');
  const labels = rows.map((r, i) => (i % 5 === 4 || i === rows.length - 1)
    ? `<text x="${pad.l + i * slot + slot / 2}" y="${H - 8}" text-anchor="middle">${shortDay(r.day)}</text>` : '').join('');
  return `<figure class="chart card card-pad" id="${id}">
    <figcaption><b>${title}</b><span class="muted small">${nf(total)} in 30 days</span></figcaption>
    <div class="chart-wrap">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}: ${nf(total)} in the last 30 days">
        ${ticks.map((v) => `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
        ${bars}<g class="xlabels">${labels}</g>
      </svg>
      <div class="chart-tip" hidden></div>
    </div>
    <details class="chart-table"><summary>View as table</summary><div class="table-wrap"><table>
      <thead><tr><th>Day</th><th class="num">${esc(unit[1])}</th></tr></thead>
      <tbody>${rows.slice().reverse().map((r) => `<tr><td>${shortDay(r.day)}</td><td class="num">${r.n}</td></tr>`).join('')}</tbody></table></div></details>
  </figure>`;
}

function bindChart(id, rows, unit) {
  const fig = document.getElementById(id);
  const tip = fig.querySelector('.chart-tip');
  const wrap = fig.querySelector('.chart-wrap');
  fig.querySelectorAll('.hit').forEach((hit) => {
    const show = () => {
      const r = rows[Number(hit.dataset.i)];
      fig.querySelectorAll('.hit.on').forEach((h) => h.classList.remove('on'));
      hit.classList.add('on');
      tip.innerHTML = `<b>${r.n}</b> ${esc(plural(r.n, unit))}<span>${shortDay(r.day)}</span>`;
      tip.hidden = false;
      const box = hit.getBoundingClientRect(); const w = wrap.getBoundingClientRect();
      const left = Math.min(Math.max(box.left - w.left + box.width / 2, 50), w.width - 50);
      tip.style.left = `${left}px`;
    };
    hit.addEventListener('mouseenter', show);
    hit.addEventListener('click', show);
  });
  wrap.addEventListener('mouseleave', () => { tip.hidden = true; fig.querySelectorAll('.hit.on').forEach((h) => h.classList.remove('on')); });
}

// Tabs of the admin page (?tab=…): the overview below, the others in adminTools.js
const TAB_LABELS = [['overview', 'Overview'], ['times', 'Times'], ['players', 'Players'], ['bot', 'Bot'], ['moderation', 'Moderation'], ['server', 'Server']];
const notFound = () => { const p = R.page({ view: 'notfound' }, {}); $app.innerHTML = p.html; updateHead(p); };

async function viewAdmin() {
  document.title = `Admin | ${meta.legal.siteName}`;
  const tab = TAB_LABELS.some(([k]) => k === new URLSearchParams(location.search).get('tab')) ? new URLSearchParams(location.search).get('tab') : 'overview';
  $app.innerHTML = `<div class="page-head admin-head"><div><h1>Admin</h1><p>Only visible to the admins</p></div>
      <nav class="admin-tabs" aria-label="Admin sections">${TAB_LABELS.map(([k, l]) => `<a href="/admin${k === 'overview' ? '' : `?tab=${k}`}" data-tab="${k}"${k === tab ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('')}</nav></div>
    <div id="admin-tab"><div class="card empty"><b>Loading…</b></div></div>`;
  $app.querySelectorAll('[data-tab]').forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); e.stopPropagation();
    history.pushState(null, '', a.getAttribute('href'));
    viewAdmin();
  }));
  const box = $app.querySelector('#admin-tab');
  if (tab === 'overview') { await viewOverview(box); return; }
  try { await TABS[tab](box); } catch (e) {
    if (e.status === 404) notFound(); else box.innerHTML = `<div class="card empty"><b>Could not load</b>${esc(e.message)}</div>`;
  }
}

async function viewOverview(box) {
  const res = await fetch('/api/admin/stats', { credentials: 'same-origin' });
  if (!res.ok) { notFound(); return; }
  const st = await res.json();
  const tile = (value, label, note) => `<div class="card stat"><b>${nf(value)}</b><span>${label}</span>${note ? `<em>${note}</em>` : ''}</div>`;
  const trackName = R.trackName;
  const STATUS_LABEL = { pending: '⏳ Pending', approved: '✅ Approved', rejected: '❌ Rejected' };
  box.innerHTML = `
    <div class="admin-refresh"><span class="muted small">Updated ${new Date(st.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
      <button class="btn btn-sm" id="refresh" type="button">Refresh</button></div>

    <h2 class="section-title">Logged-in players</h2>
    <div class="stats stats-4">
      ${tile(st.users.online, 'online now', 'active in the last 5 min')}
      ${tile(st.users.active24h, 'active in 24 h')}
      ${tile(st.users.logins24h, 'logins in 24 h')}
      ${tile(st.users.sessions, 'with an open session')}
    </div>

    <h2 class="section-title">Accounts</h2>
    <div class="stats stats-4">
      ${tile(st.accounts.total, 'accounts')}
      ${tile(st.accounts.new24h, 'new in 24 h')}
      ${tile(st.accounts.new7d, 'new in 7 days')}
      ${tile(st.accounts.new30d, 'new in 30 days')}
    </div>

    <h2 class="section-title">Times</h2>
    <div class="stats stats-4">
      ${tile(st.submissions.new24h, 'submitted in 24 h', `${nf(st.submissions.new7d)} in 7 days`)}
      ${tile(st.submissions.pending, 'awaiting review', st.submissions.unverified ? `+ ${nf(st.submissions.unverified)} not verified yet` : '')}
      ${tile(st.submissions.approved, 'approved', `${nf(st.submissions.approved7d)} in 7 days`)}
      ${tile(st.submissions.rejected, 'rejected')}
    </div>
    ${st.storage ? (() => {
    const mb = (b) => (b === null || b === undefined ? '—' : b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1048576))} MB`);
    const low = st.storage.disk.free !== null && st.storage.disk.free < 500 * 1048576;
    return `<h2 class="section-title">Storage</h2>
    <div class="stats stats-4">
      <div class="card stat${low ? ' stat-alert' : ''}"><b>${mb(st.storage.disk.free)}</b><span>free on the disk</span>${st.storage.disk.size ? `<em>of ${mb(st.storage.disk.size)}</em>` : ''}${low ? '<em>⚠️ almost full</em>' : ''}</div>
      <div class="card stat"><b>${mb(st.storage.database.file + st.storage.database.wal)}</b><span>database</span><em>WAL ${mb(st.storage.database.wal)}</em></div>
      <div class="card stat"><b>${mb(st.storage.uploads.bytes)}</b><span>proof files</span><em>${nf(st.storage.uploads.files)} files</em></div>
    </div>`;
  })() : ''}
    ${st.mkc?.enabled ? `<h2 class="section-title">MKCentral <span class="muted small">(cache)</span></h2>
    <div class="stats stats-4">
      ${tile(st.mkc.found, 'players with an MKC profile', `${nf(st.mkc.cached)} Discord accounts checked`)}
      ${tile(st.mkc.waiting, 'not checked yet', st.mkc.stale ? `${nf(st.mkc.stale)} to refresh (> 7 days)` : 'the others are up to date')}
      ${tile(st.mkc.lastHour, 'requests to MKCentral in the last hour', `max ${nf(st.mkc.maxPerHour)} per hour`)}
      <div class="card stat${st.mkc.pausedUntil ? ' stat-alert' : ''}"><b>${st.mkc.pausedUntil ? 'Paused' : 'OK'}</b><span>MKCentral access</span><em>${st.mkc.pausedUntil ? `after an error, until ${new Date(st.mkc.pausedUntil).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : `${nf(st.mkc.errors)} error(s) since the start`}</em></div>
    </div>` : ''}

    <h2 class="section-title">Server update</h2>
    <div id="update-log"><div class="card empty"><b>Loading…</b></div></div>

    <p class="muted small">Leaderboard: ${nf(st.leaderboard.players)} ranked players from ${nf(st.leaderboard.countries)} countries · ${nf(st.submissions.total)} submissions in total.</p>

    <div class="charts">
      ${barChart('chart-subs', 'Times submitted per day', st.perDay.submissions, ['time', 'times'])}
      ${barChart('chart-accounts', 'New accounts per day', st.perDay.accounts, ['account', 'accounts'])}
    </div>

    <div class="account-grid admin-grid">
      <section>
        <h2 class="section-title">Latest accounts</h2>
        ${st.latestAccounts.length ? `<div class="card table-wrap"><table class="stack">
          <thead><tr><th>Player</th><th>Discord</th><th>Created</th><th>Last seen</th></tr></thead>
          <tbody>${st.latestAccounts.map((a) => `<tr>
            <td class="wide nolabel">${R.flag(a.country)}<a class="player-link" href="${url.player(a.name)}">${esc(a.name)}</a></td>
            <td class="muted">${a.discord_name ? `@${esc(a.discord_name)}` : '—'}</td>
            <td class="muted">${esc((a.created || '').slice(0, 10))}</td>
            <td class="muted">${ago(a.last_seen)}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="card empty"><b>No accounts yet</b></div>'}
      </section>
      <section>
        <h2 class="section-title">Most submitted tracks <span class="muted small">(30 days)</span></h2>
        ${st.topTracks.length ? `<div class="card table-wrap"><table>
          <thead><tr><th>Track</th><th>Class</th><th class="num">Times</th></tr></thead>
          <tbody>${st.topTracks.map((t) => `<tr><td><a class="player-link" href="${url.track(t.track_id, t.cc)}">${esc(trackName(t.track_id))}</a></td>
            <td><span class="pill pill-cc">${t.cc}cc</span></td><td class="num">${t.n}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="card empty"><b>No submissions in 30 days</b></div>'}
      </section>
    </div>

    <h2 class="section-title">Latest submissions</h2>
    ${st.latestSubmissions.length ? `<div class="card table-wrap"><table class="stack">
      <thead><tr><th>#</th><th>Player</th><th>Track</th><th class="num">Time</th><th>Status</th><th>Sent</th></tr></thead>
      <tbody>${st.latestSubmissions.map((x) => `<tr>
        <td class="muted"><a class="player-link" href="/admin?tab=times&id=${x.id}">#${x.id}</a></td>
        <td class="wide nolabel">${R.flag(x.country)}${esc(x.player_name)}${x.discord_name ? ` <span class="muted small">@${esc(x.discord_name)}</span>` : ''}</td>
        <td class="wide nolabel"><a class="player-link" href="${url.track(x.track_id, x.cc)}">${esc(trackName(x.track_id))}</a> <span class="pill pill-cc">${x.cc}cc</span></td>
        <td class="num time">${R.fmt(x.time_ms)}</td>
        <td><span class="status status-${x.status}">${x.status === 'pending' && !x.verified ? '🔒 Not verified' : STATUS_LABEL[x.status]}</span></td>
        <td class="muted">${esc(x.created_at.slice(0, 16))}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="card empty"><b>No submissions yet</b></div>'}`;
  stackLabels(box);
  bindChart('chart-subs', st.perDay.submissions, ['time', 'times']);
  bindChart('chart-accounts', st.perDay.accounts, ['account', 'accounts']);
  box.querySelector('#refresh').addEventListener('click', () => viewOverview(box));
  loadUpdateLog();
}

// Tables of the admin page on phones: each row becomes a small card, every cell with its column name
function stackLabels(root) {
  root.querySelectorAll('table.stack').forEach((t) => {
    const names = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { td.dataset.label = names[i] || ''; }));
  });
}

// Last run of scripts/update.sh (nightly cron or by hand): summary, full log, previous runs
const UPDATE_STATUS = {
  ok: ['ok', '✅ Up to date'], warning: ['warn', '⚠️ Done with warnings'],
  failed: ['fail', '❌ Failed'], running: ['run', '⏳ Running'],
};
const MODE_LABEL = { cron: 'Nightly (cron)', manuel: 'By hand (SSH)', admin: 'Admin page' };
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const dur = (s) => (s === null || s === undefined ? '—' : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
function logLineClass(l) {
  if (/^\[[^\]]+\] =====/.test(l)) return 'll-head';
  const m = l.match(/^\[[^\]]+\] (OK|WARN|FAIL|RUN)\b/);
  if (m) return `ll-${m[1].toLowerCase()}`;
  if (/^\[[^\]]+\] (Termine|Abandon)/.test(l)) return 'll-head';
  return 'll-out';
}
// Live follow-up: while a run is going (or just after "Run update now"), the log is fetched again every 2 s.
// The update restarts the site: failed fetches during the restart are expected and simply retried.
const upd = { timer: null, waitFor: undefined, waitUntil: 0, offline: 0 };
function scheduleUpdateLog(ms) { clearTimeout(upd.timer); upd.timer = setTimeout(() => loadUpdateLog(), ms); }

async function startUpdate(btn) {
  if (!confirm('Run the server and site update now?\n\nThe site restarts for a few seconds during the update.')) return;
  btn.disabled = true; btn.textContent = 'Starting…';
  try {
    const res = await fetch('/api/admin/update/start', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(r.error || `Error ${res.status}`);
    upd.waitFor = btn.dataset.last || null; // the new run is the first one started after this one
    upd.waitUntil = Date.now() + 60000;
    loadUpdateLog();
  } catch (err) {
    alert(err.message);
    btn.disabled = false; btn.textContent = 'Run update now';
  }
}

async function loadUpdateLog() {
  const box = $app.querySelector('#update-log');
  clearTimeout(upd.timer);
  if (!box) return; // left the admin page
  const polling = upd.waitFor !== undefined || box.dataset.live === '1';
  let d;
  try {
    const res = await fetch('/api/admin/update-log', { credentials: 'same-origin' });
    if (!res.ok) throw new Error();
    d = await res.json();
    upd.offline = 0;
  } catch {
    if (polling && upd.offline < 150) { // up to 5 min without an answer: the site is restarting
      upd.offline += 1;
      const note = box.querySelector('.update-live');
      if (note) note.textContent = 'Site restarting… reconnecting';
      scheduleUpdateLog(2000);
    } else {
      box.innerHTML = '<div class="card empty"><b>Could not load the update log</b></div>';
    }
    return;
  }
  const L = d.last;
  const waitingNew = upd.waitFor !== undefined && (!L || L.started === upd.waitFor) && Date.now() < upd.waitUntil;
  if (!waitingNew) upd.waitFor = undefined;
  const live = waitingNew || L?.status === 'running';
  box.dataset.live = live ? '1' : '';

  if (!d.available || !L) {
    box.innerHTML = `<div class="card empty"><b>${waitingNew ? '⏳ Starting the update…' : 'No update yet'}</b>${waitingNew ? '' : `The log <code>${esc(d.path)}</code> ${d.available ? 'has no run' : 'does not exist'} yet.`}
      ${waitingNew ? '' : '<p><button class="btn btn-sm" id="update-run" type="button">Run update now</button></p>'}</div>`;
    box.querySelector('#update-run')?.addEventListener('click', (e) => startUpdate(e.currentTarget));
    if (live) scheduleUpdateLog(2000);
    return;
  }

  // keep what the reader is doing: log opened / closed, scrolled up or following the end
  const oldPre = box.querySelector('.update-log');
  const oldDetails = box.querySelector('.update-details');
  const follow = !oldPre || oldPre.scrollTop + oldPre.clientHeight >= oldPre.scrollHeight - 30;
  const oldTop = oldPre ? oldPre.scrollTop : 0;
  const open = oldDetails && box.dataset.run === L.started ? oldDetails.open : (live || L.status !== 'ok');
  box.dataset.run = L.started;

  const [cls, label] = waitingNew ? UPDATE_STATUS.running : (UPDATE_STATUS[L.status] || UPDATE_STATUS.failed);
  const issues = waitingNew ? [] : [...L.fails.map((t) => ['fail', t]), ...L.warnings.map((t) => ['warn', t])];
  box.innerHTML = `
    <div class="card update-card">
      <div class="update-head">
        <span class="update-badge ub-${cls}">${label}</span>
        ${waitingNew ? '<span><b>Starting the update…</b></span>'
    : `<span><b>${when(L.started)}</b> <span class="muted">· ${esc(MODE_LABEL[L.mode] || 'Unknown')} · ${L.status === 'running' ? 'running' : dur(L.duration)}${L.version ? ` · version <code>${esc(L.version)}</code>` : ''}</span></span>`}
        <span class="update-actions">
          ${live ? '<span class="update-live">● Live</span>' : ''}
          <button class="btn btn-sm" id="update-refresh" type="button">Reload</button>
          <button class="btn btn-sm btn-primary" id="update-run" type="button" data-last="${esc(L.started || '')}"${live ? ' disabled' : ''}>${live ? 'Update running…' : 'Run update now'}</button>
        </span>
      </div>
      ${issues.length ? `<ul class="update-issues">${issues.map(([c, t]) => `<li class="ll-${c}">${esc(t)}</li>`).join('')}</ul>` : ''}
      ${waitingNew ? '' : `<details class="update-details"${open ? ' open' : ''}>
        <summary>Full log <span class="muted">(${nf(L.lines.length)} lines)</span></summary>
        <pre class="update-log">${L.lines.map((l) => `<span class="${logLineClass(l)}">${esc(l.replace(/^\[\d{4}-\d\d-\d\d (\d\d:\d\d:\d\d)\]/, '$1'))}</span>`).join('\n')}</pre>
      </details>`}
    </div>
    ${d.history.length ? `<div class="card table-wrap update-history"><table class="stack">
      <thead><tr><th>Previous runs</th><th>Result</th><th>Started by</th><th class="num">Duration</th></tr></thead>
      <tbody>${d.history.map((h) => { const [c, t] = UPDATE_STATUS[h.status] || UPDATE_STATUS.failed; return `<tr>
        <td class="wide nolabel"><b>${when(h.started)}</b></td><td><span class="update-badge ub-${c}">${t}</span>${h.warnings.length ? ` <span class="muted small">${h.warnings.length} warning${h.warnings.length > 1 ? 's' : ''}</span>` : ''}</td>
        <td class="muted">${esc(MODE_LABEL[h.mode] || 'Unknown')}</td><td class="num muted">${dur(h.duration)}</td></tr>`; }).join('')}</tbody></table></div>` : ''}`;
  stackLabels(box);
  const pre = box.querySelector('.update-log');
  if (pre) pre.scrollTop = follow ? pre.scrollHeight : oldTop;
  box.querySelector('#update-refresh').addEventListener('click', () => loadUpdateLog());
  box.querySelector('#update-run').addEventListener('click', (e) => startUpdate(e.currentTarget));
  if (live) scheduleUpdateLog(2000);
}

export { viewAdmin };
