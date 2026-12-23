// Admin page tabs: Times, Players, Bot, Moderation, Server (API: src/routes/admin.js)
import { esc, meta, R, url } from './context.js';

const nf = (n) => Number(n || 0).toLocaleString('en-US');
const when = (iso) => {
  if (!iso) return '—';
  const d = new Date(/Z$|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? esc(iso) : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const mb = (b) => (!b ? '0 KB' : b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((b || 0) / 1024))} KB`);
const STATUS = { pending: '⏳ Pending', approved: '✅ Approved', rejected: '❌ Rejected' };
const KIND = { wr: ['pill-wr', 'WR'], rr: ['pill-rr', 'RR'], nr: ['pill-nr', 'NR'], pb: ['pill-cc', 'PB'], new: ['pill-cc', 'New'] };
const status = (s, verified = true) => `<span class="status status-${s}">${s === 'pending' && !verified ? '🔒 Not verified' : STATUS[s] || esc(s)}</span>`;
const empty = (title, text = '') => `<div class="card empty"><b>${title}</b>${text}</div>`;

async function api(path, body) {
  const res = await fetch(path, body === undefined ? { credentials: 'same-origin' }
    : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Error ${res.status}`), { status: res.status });
  return data;
}

// A button that runs an action: busy while it runs, the error in a message under the form
async function run(btn, fn, okText) {
  const msg = btn.closest('[data-msg]')?.querySelector('.admin-msg') || btn.closest('section, .card')?.querySelector('.admin-msg');
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Working…';
  if (msg) { msg.hidden = true; msg.className = 'admin-msg'; }
  try {
    const r = await fn();
    if (msg && okText) { msg.textContent = typeof okText === 'function' ? okText(r) : okText; msg.className = 'admin-msg ok'; msg.hidden = false; }
    return r;
  } catch (e) {
    if (msg) { msg.textContent = e.message; msg.className = 'admin-msg err'; msg.hidden = false; } else alert(e.message);
    return null;
  } finally { btn.disabled = false; btn.textContent = label; }
}
const msgBox = '<p class="admin-msg" hidden></p>';

// Keeps ?tab=…&id=… in the address (Back / reload come back to the same place)
function setQuery(params) {
  const q = new URLSearchParams(location.search);
  Object.entries(params).forEach(([k, v]) => (v === null || v === undefined || v === '' ? q.delete(k) : q.set(k, v)));
  history.replaceState(history.state, '', `${location.pathname}?${q}`);
}

const subRow = (x) => `<tr data-open="${x.id}" tabindex="0">
  <td class="muted">#${x.id}</td>
  <td class="wide nolabel">${R.flag(x.country)}${esc(x.player_name)}${x.discord_name ? ` <span class="muted small">@${esc(x.discord_name)}</span>` : ''}</td>
  <td class="wide nolabel">${esc(R.trackName(x.track_id))} <span class="pill pill-cc">${x.cc}cc</span></td>
  <td class="num time">${R.fmt(x.time_ms)}</td>
  <td>${status(x.status, x.verified)}</td>
  <td class="muted">${when(x.created_at)}</td></tr>`;
const subTable = (subs) => `<div class="card table-wrap"><table class="stack admin-rows">
  <thead><tr><th>#</th><th>Player</th><th>Track</th><th class="num">Time</th><th>Status</th><th>Sent</th></tr></thead>
  <tbody>${subs.map(subRow).join('')}</tbody></table></div>`;
// rows open their detail (click or Enter)
function bindRows(box, open) {
  box.querySelectorAll('tr[data-open]').forEach((tr) => {
    tr.addEventListener('click', (e) => { if (!e.target.closest('a, button')) open(Number(tr.dataset.open)); });
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(Number(tr.dataset.open)); });
  });
}
const logTable = (rows) => (rows.length ? `<div class="card table-wrap"><table class="stack">
  <thead><tr><th>When</th><th>By</th><th>Action</th><th>On</th><th>Details</th></tr></thead>
  <tbody>${rows.map((l) => `<tr><td class="muted">${when(l.at)}</td><td>${esc(l.admin)}</td><td><span class="pill pill-cc">${esc(l.action)}</span></td>
    <td>${/^time #\d+$/.test(l.target) ? `<a class="player-link" href="/admin?tab=times&id=${l.target.slice(6)}">${esc(l.target)}</a>`
    : /^player #\d+$/.test(l.target) ? `<a class="player-link" href="/admin?tab=players&id=${l.target.slice(8)}">${esc(l.target)}</a>` : esc(l.target || '')}</td>
    <td class="admin-details">${esc(l.details || '')}</td></tr>`).join('')}</tbody></table></div>` : empty('Nothing yet'));

// ======================================================================
// Times
// ======================================================================
const otherTrack = (id) => meta.otherTracks.find((t) => t.id === id);
const trackOptions = (selected) => (R.trackById[selected] ? trackGroups(selected)
  // A time of another game: the tracks of that game
  : meta.otherTracks.filter((t) => t.game === otherTrack(selected)?.game).map((t) => `<option value="${t.id}"${t.id === selected ? ' selected' : ''}>${esc(R.trackName(t.id))}</option>`).join(''));
const trackGroups = (selected) => meta.cups.map((cup, i) => `<optgroup label="${esc(cup)}">${meta.tracks.filter((t) => t.cupIndex === i)
  .map((t) => `<option value="${t.id}"${t.id === selected ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</optgroup>`).join('');
// Parts and engine classes of the game of a track
const gameIdOf = (trackId) => otherTrack(trackId)?.game || meta.game;
const ccsOf = (trackId) => meta.games.find((g) => g.id === gameIdOf(trackId)).ccs;
const partsOf = (trackId) => meta.otherParts[gameIdOf(trackId)] || R.PARTS;
const partOptions = (kind, selected, trackId) => `<option value="">—</option>${partsOf(trackId)[kind].map((p) => `<option value="${p.id}"${p.id === selected ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}`;
const lapValue = (ms) => (ms ? R.fmt(ms).replace(/^0:/, '') : '');
const lapsOf = (trackId) => (R.trackById[trackId] || otherTrack(trackId))?.laps || 3;
const lapInputs = (n, splits) => Array.from({ length: n }, (_, i) => `<input name="lap" inputmode="decimal" placeholder="Lap ${i + 1}" value="${esc(lapValue(splits?.[i]))}" aria-label="Lap ${i + 1}">`).join('');

async function timesTab(box) {
  const q = new URLSearchParams(location.search);
  box.innerHTML = `
    <form class="card card-pad admin-search" id="subSearch">
      <input name="q" placeholder="Time #, player, Discord name or track" value="${esc(q.get('q') || '')}" aria-label="Search">
      <select name="status" aria-label="Status">
        ${[['', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']].map(([v, l]) => `<option value="${v}"${(q.get('status') || '') === v ? ' selected' : ''}>${l}</option>`).join('')}
      </select>
      <button class="btn btn-primary btn-sm" type="submit">Search</button>
    </form>
    <div id="subDetail"></div>
    <div id="subResults"><div class="card empty"><b>Loading…</b></div></div>`;
  const form = box.querySelector('#subSearch');
  const results = box.querySelector('#subResults');
  const open = (id) => { setQuery({ id }); loadSub(box.querySelector('#subDetail'), id, search); };
  async function search() {
    const f = new FormData(form);
    setQuery({ q: f.get('q'), status: f.get('status') });
    try {
      const { subs } = await api(`/api/admin/subs?q=${encodeURIComponent(f.get('q'))}&status=${f.get('status')}`);
      results.innerHTML = subs.length ? `<h2 class="section-title">${subs.length === 50 ? 'Latest 50 results' : `${subs.length} result${subs.length > 1 ? 's' : ''}`}</h2>${subTable(subs)}` : empty('No time found', 'Search by number (#305), player, Discord name or track.');
      stack(results);
      bindRows(results, open);
      // a number: opens it directly
      if (/^#?\d+$/.test(f.get('q').trim()) && subs.length === 1) open(subs[0].id);
    } catch (e) { results.innerHTML = empty('Could not search', esc(e.message)); }
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); search(); });
  await search();
  if (q.get('id')) open(Number(q.get('id')));
}

async function loadSub(box, id, refreshList) {
  box.innerHTML = '<div class="card empty"><b>Loading…</b></div>';
  let d;
  try { d = await api(`/api/admin/sub/${id}`); } catch (e) { box.innerHTML = empty(`Time #${id}`, esc(e.message)); return; }
  const s = d.sub;
  const href = R.proofHref(s);
  const kind = d.activity && KIND[d.activity.kind];
  const proof = href ? R.proofPlayer(href, location.host) || `<p><a class="player-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow">${esc(href)} ↗</a></p>` : '<p class="muted">No proof.</p>';
  const actions = [];
  if (s.status === 'pending') {
    actions.push('<button class="btn btn-primary btn-sm" data-act="approve" type="button">✅ Approve</button>');
    actions.push('<input class="admin-inline" name="reason" placeholder="Rejection reason (optional)" maxlength="500"><button class="btn btn-danger btn-sm" data-act="reject" type="button">❌ Reject</button>');
  }
  if (s.status === 'approved') actions.push('<button class="btn btn-sm" data-act="announce" type="button">📣 Announce again</button>');
  if (s.status !== 'pending') actions.push('<button class="btn btn-sm" data-act="unapprove" type="button">↩️ Back to pending</button>');
  actions.push('<button class="btn btn-sm admin-danger" data-act="delete" type="button">🗑️ Delete</button>');
  box.innerHTML = `
    <section class="card card-pad admin-detail" data-msg>
      <div class="admin-detail-head">
        <div>
          <h2>#${s.id} · ${R.flag(s.country)}${esc(s.player_name)} ${kind ? `<span class="pill ${kind[0]}">${kind[1]}</span>` : ''}</h2>
          <p>${esc(R.trackName(s.track_id))} <span class="pill pill-cc">${s.cc}cc</span> · <b class="time">${R.fmt(s.time_ms)}</b> · ${status(s.status, Boolean(s.verified_at))}</p>
        </div>
        <button class="btn btn-sm" type="button" data-close>Close</button>
      </div>
      <dl class="admin-facts">
        <div><dt>Sent</dt><dd>${when(s.created_at)}</dd></div>
        <div><dt>Discord</dt><dd>${s.discord_name ? `@${esc(s.discord_name)}` : '—'}${s.discord_id ? ` <span class="muted small">${esc(s.discord_id)}</span>` : ''}</dd></div>
        <div><dt>Reviewed</dt><dd>${s.reviewed_by ? `${esc(s.reviewed_by)} · ${when(s.reviewed_at)}` : '—'}</dd></div>
        ${s.reject_reason ? `<div><dt>Reason</dt><dd>${esc(s.reject_reason)}</dd></div>` : ''}
        ${d.activity ? `<div><dt>Activity</dt><dd>${esc(d.activity.kind.toUpperCase())}${d.activity.prev_ms ? ` · before: ${esc(d.activity.prev_name || '')} ${R.fmt(d.activity.prev_ms)}` : ''}</dd></div>` : ''}
        <div><dt>Links</dt><dd><a class="player-link" href="${url.track(s.track_id, s.cc)}">Leaderboard</a>${d.player ? ` · <a class="player-link" href="${url.player(d.player.name)}">Player page</a> · <a class="player-link" href="/admin?tab=players&id=${d.player.id}">Edit player</a>` : ''}</dd></div>
      </dl>
      <div class="admin-cols">
        <form class="admin-edit" id="subEdit">
          <h3>Edit</h3>
          <div class="row">
            <div class="field"><label for="ae-track">Track</label><select id="ae-track" name="track_id">${trackOptions(s.track_id)}</select></div>
            <div class="row">
              <div class="field"><label for="ae-cc">Class</label><select id="ae-cc" name="cc">${ccsOf(s.track_id).map((c) => `<option value="${c}"${s.cc === c ? ' selected' : ''}>${c}cc</option>`).join('')}</select></div>
              <div class="field"><label for="ae-time">Time</label><input id="ae-time" name="time" value="${R.fmt(s.time_ms)}" inputmode="decimal"></div>
            </div>
          </div>
          <div class="field"><label>Lap splits <span class="muted small">(all or none)</span></label><div class="laps" id="ae-laps">${lapInputs(lapsOf(s.track_id), s.splits)}</div></div>
          <div class="field"><label for="ae-proof">Proof link</label><input id="ae-proof" name="proof_url" value="${esc(s.proof_url || '')}" placeholder="https://…">${s.proof_file ? `<p class="hint">Uploaded file: <a class="player-link" href="/uploads/${esc(s.proof_file)}" target="_blank" rel="noopener">${esc(s.proof_file)}</a></p>` : ''}</div>
          <div class="admin-combo">${R.PART_KINDS.filter(([k]) => partsOf(s.track_id)[k]).map(([k, label]) => `<div class="field"><label for="ae-${k}">${label}</label><select id="ae-${k}" name="${k}">${partOptions(k, s[k], s.track_id)}</select></div>`).join('')}</div>
          <div class="field"><label for="ae-comment">Comment</label><input id="ae-comment" name="comment" value="${esc(s.comment || '')}" maxlength="500"></div>
          <button class="btn btn-primary btn-sm" type="submit">Save changes</button>
        </form>
        <div class="admin-proof"><h3>Proof</h3>${proof}</div>
      </div>
      <div class="admin-actions">${actions.join('')}</div>
      ${msgBox}
      ${d.others.length ? `<h3>Other times of this player here</h3><div class="table-wrap"><table class="stack admin-rows"><tbody>${d.others.map((o) => `<tr data-open="${o.id}" tabindex="0"><td class="muted">#${o.id}</td><td class="num time">${R.fmt(o.time_ms)}</td><td>${status(o.status)}</td><td class="muted">${when(o.created_at)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${d.history.length ? `<h3>History</h3>${logTable(d.history)}` : ''}
    </section>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  stack(box);
  const reopen = () => loadSub(box, id, refreshList);
  bindRows(box, (other) => { setQuery({ id: other }); loadSub(box, other, refreshList); });
  box.querySelector('[data-close]').addEventListener('click', () => { box.innerHTML = ''; setQuery({ id: null }); });
  const form = box.querySelector('#subEdit');
  form.querySelector('#ae-track').addEventListener('change', (e) => {
    const old = [...form.querySelectorAll('[name=lap]')].map((i) => i.value);
    form.querySelector('#ae-laps').innerHTML = lapInputs(lapsOf(e.target.value));
    form.querySelectorAll('[name=lap]').forEach((i, n) => { i.value = old[n] || ''; });
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const body = Object.fromEntries(['track_id', 'cc', 'time', 'proof_url', 'comment', 'character', 'body', 'tires', 'glider'].map((k) => [k, f.get(k)]));
    body.splits = f.getAll('lap');
    run(form.querySelector('[type=submit]'), async () => {
      const r = await api(`/api/admin/sub/${id}/edit`, body);
      if (r.changes.length) { await reopen(); refreshList(); }
      return r;
    }, (r) => (r.changes.length ? `Saved: ${r.text}` : 'Nothing changed.'));
  });
  const act = (name, fn, ok) => box.querySelector(`[data-act=${name}]`)?.addEventListener('click', (e) => run(e.currentTarget, fn, ok));
  act('approve', async () => { const r = await api(`/api/admin/sub/${id}/approve`, {}); await reopen(); refreshList(); return r; });
  act('reject', async () => { await api(`/api/admin/sub/${id}/reject`, { reason: box.querySelector('[name=reason]').value }); await reopen(); refreshList(); });
  act('announce', () => api(`/api/admin/sub/${id}/announce`, {}), 'Sent to the records channel.');
  act('unapprove', async () => {
    if (!confirm(`Put time #${id} back in the review queue? It leaves the leaderboards until it is approved again.`)) return null;
    await api(`/api/admin/sub/${id}/unapprove`, {}); await reopen(); refreshList(); return null;
  });
  act('delete', async () => {
    if (!confirm(`Delete time #${id} for good (and its proof file)? This cannot be undone.`)) return null;
    await api(`/api/admin/sub/${id}/delete`, {});
    box.innerHTML = '<div class="card empty"><b>Time deleted</b></div>'; setQuery({ id: null }); refreshList(); return null;
  });
}

// ======================================================================
// Players
// ======================================================================
const BADGES = [['wr', 'WR holder'], ['formerWr', 'Former WR'], ['top10', 'Top 10'], ['rr', 'Regional record'], ['nr', 'National record'],
  ['totw', 'Track of the Week'], ['progress', 'Biggest Progress'], ['boc', 'Battle of Countries']];

async function playersTab(box) {
  const q = new URLSearchParams(location.search);
  box.innerHTML = `
    <form class="card card-pad admin-search" id="plSearch">
      <input name="q" placeholder="Player name, #number or Discord ID" value="${esc(q.get('q') || '')}" aria-label="Search">
      <button class="btn btn-primary btn-sm" type="submit">Search</button>
    </form>
    <div id="plDetail"></div>
    <div id="plResults"><div class="card empty"><b>Loading…</b></div></div>`;
  const form = box.querySelector('#plSearch');
  const results = box.querySelector('#plResults');
  const open = (id) => { setQuery({ id }); loadPlayer(box.querySelector('#plDetail'), id, search); };
  async function search() {
    const text = new FormData(form).get('q');
    setQuery({ q: text });
    try {
      const { players } = await api(`/api/admin/players?q=${encodeURIComponent(text)}`);
      results.innerHTML = players.length ? `<h2 class="section-title">${text ? `${players.length} result${players.length > 1 ? 's' : ''}` : 'Newest players'}</h2>
        <div class="card table-wrap"><table class="stack admin-rows">
        <thead><tr><th>#</th><th>Player</th><th>Discord</th><th class="num">Approved</th><th class="num">All times</th><th>Created</th></tr></thead>
        <tbody>${players.map((p) => `<tr data-open="${p.id}" tabindex="0"><td class="muted">#${p.id}</td>
          <td class="wide nolabel">${R.flag(p.country)}${esc(p.name)}</td><td>${p.discord_id ? '🔗 linked' : '<span class="muted">—</span>'}</td>
          <td class="num">${nf(p.approved)}</td><td class="num">${nf(p.total)}</td><td class="muted">${when(p.created_at)}</td></tr>`).join('')}</tbody></table></div>`
        : empty('No player found');
      stack(results);
      bindRows(results, open);
    } catch (e) { results.innerHTML = empty('Could not search', esc(e.message)); }
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); search(); });
  await search();
  if (q.get('id')) open(Number(q.get('id')));
}

async function loadPlayer(box, id, refreshList) {
  box.innerHTML = '<div class="card empty"><b>Loading…</b></div>';
  let d;
  try { d = await api(`/api/admin/player/${id}`); } catch (e) { box.innerHTML = empty(`Player #${id}`, esc(e.message)); return; }
  const p = d.player;
  const manual = new Set(d.manual.map((m) => m.role_key));
  box.innerHTML = `
    <section class="card card-pad admin-detail">
      <div class="admin-detail-head">
        <div>
          <h2>${R.flag(p.country)}${esc(p.name)} <span class="muted small">#${p.id}</span></h2>
          <p>${nf(d.counts.approved)} approved · ${nf(d.counts.pending)} pending · ${nf(d.counts.rejected)} rejected · created ${when(p.created_at)}
            · <a class="player-link" href="${url.player(p.name)}">Player page</a></p>
        </div>
        <button class="btn btn-sm" type="button" data-close>Close</button>
      </div>
      <div class="admin-forms">
        <form data-form="rename" data-msg><h3>Name</h3><div class="admin-line"><input name="name" value="${esc(p.name)}" maxlength="32" aria-label="Name"><button class="btn btn-sm btn-primary">Rename</button></div>
          <p class="hint">No 7-day wait here. The old name is free again afterwards.</p>${msgBox}</form>
        <form data-form="country" data-msg><h3>Country</h3><div class="admin-line"><select name="country" aria-label="Country">${R.countryOptions(p.country, 'Country')}</select><button class="btn btn-sm btn-primary">Save</button></div>
          <p class="hint">Changes the national and regional records of the player.</p>${msgBox}</form>
        <form data-form="discord" data-msg><h3>Discord account</h3>
          <p class="small">${p.discord_id ? `Linked: ${d.discordName ? `<b>@${esc(d.discordName)}</b> ` : ''}<code>${esc(p.discord_id)}</code>${d.lastSeen ? ` · last seen ${when(new Date(d.lastSeen).toISOString())}` : ''}` : 'Not linked.'}</p>
          <div class="admin-line"><input name="discord_id" placeholder="Discord user ID (17-20 digits)" inputmode="numeric" value="${esc(p.discord_id || '')}" aria-label="Discord ID"><button class="btn btn-sm btn-primary">Link</button>${p.discord_id ? '<button class="btn btn-sm" type="button" data-unlink>Unlink</button>' : ''}</div>${msgBox}</form>
        <div data-msg><h3>Badges given by hand</h3>
          ${p.discord_id ? `<div class="admin-badges">${BADGES.map(([k, l]) => `<label class="admin-check"><input type="checkbox" data-badge="${k}"${manual.has(k) ? ' checked' : ''}> ${l}</label>`).join('')}</div>
          <p class="hint">Shown on the site even without the records, and the Discord role is kept by the sync.</p>` : '<p class="hint">Link a Discord account first: badges given by hand follow the Discord account.</p>'}
          ${d.contests.length ? `<p class="small">Contest badges won: ${d.contests.map((c) => `<span class="pill pill-cc">${esc(c.badge.toUpperCase())}</span> ${esc(c.title || `#${c.event_id}`)}`).join(' · ')}</p>` : ''}
          ${msgBox}</div>
        <form data-form="merge" data-msg><h3>Merge</h3><div class="admin-line"><input name="into" placeholder="Other player's name or #number" aria-label="Merge into"><button class="btn btn-sm">Merge into</button></div>
          <p class="hint">Moves all the times and badges of <b>${esc(p.name)}</b> to the other player, then deletes ${esc(p.name)}.</p>${msgBox}</form>
        <form data-form="delete" data-msg><h3>Delete</h3><div class="admin-line"><input name="confirm" placeholder="Type ${esc(p.name)} to confirm" aria-label="Confirm"><button class="btn btn-sm admin-danger">Delete player</button></div>
          <p class="hint">Deletes the player, all their times and proof files, badges and picture. Cannot be undone.</p>${msgBox}</form>
      </div>
      ${d.latest.length ? `<h3>Latest times</h3>${subTable(d.latest)}` : ''}
      ${d.history.length ? `<h3>History</h3>${logTable(d.history)}` : ''}
    </section>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  stack(box);
  bindRows(box, (sub) => { location.href = `/admin?tab=times&id=${sub}`; });
  const reopen = () => { loadPlayer(box, id, refreshList); refreshList(); };
  box.querySelector('[data-close]').addEventListener('click', () => { box.innerHTML = ''; setQuery({ id: null }); });
  const on = (name, fn) => {
    const form = box.querySelector(`[data-form=${name}]`);
    form.addEventListener('submit', (e) => { e.preventDefault(); run(form.querySelector('button:not([type=button])'), () => fn(new FormData(form))); });
  };
  on('rename', async (f) => { await api(`/api/admin/player/${id}/rename`, { name: f.get('name') }); reopen(); });
  on('country', async (f) => { await api(`/api/admin/player/${id}/country`, { country: f.get('country') }); reopen(); });
  on('discord', async (f) => { await api(`/api/admin/player/${id}/discord`, { discord_id: f.get('discord_id') }); reopen(); });
  box.querySelector('[data-unlink]')?.addEventListener('click', (e) => run(e.currentTarget, async () => {
    if (!confirm(`Unlink the Discord account of ${p.name}? They lose their account on the site until it is linked again.`)) return;
    await api(`/api/admin/player/${id}/discord`, { discord_id: null }); reopen();
  }));
  on('merge', async (f) => {
    if (!confirm(`Move everything of ${p.name} to "${f.get('into')}" and delete ${p.name}?`)) return;
    const r = await api(`/api/admin/player/${id}/merge`, { into: f.get('into') });
    setQuery({ id: r.into }); loadPlayer(box, r.into, refreshList); refreshList();
  });
  on('delete', async (f) => {
    if (!confirm(`Delete ${p.name} and all their times for good?`)) return;
    await api(`/api/admin/player/${id}/delete`, { confirm: f.get('confirm') });
    box.innerHTML = '<div class="card empty"><b>Player deleted</b></div>'; setQuery({ id: null }); refreshList();
  });
  box.querySelectorAll('[data-badge]').forEach((cb) => cb.addEventListener('change', async () => {
    cb.disabled = true;
    try { await api(`/api/admin/player/${id}/badge`, { badge: cb.dataset.badge, on: cb.checked }); } catch (e) { cb.checked = !cb.checked; alert(e.message); }
    cb.disabled = false;
  }));
}

// ======================================================================
// Bot and announcements
// ======================================================================
async function botTab(box) {
  const d = await api('/api/admin/bot');
  const ok = (v, yes = 'On', no = 'Off') => `<span class="update-badge ${v ? 'ub-ok' : 'ub-fail'}">${v ? yes : no}</span>`;
  const sentRows = (list) => list.map((h) => `<tr><td class="muted">${when(h.at)}</td><td>${h.ok ? '✅' : '❌'}</td>
    <td>${h.subId ? `<a class="player-link" href="/admin?tab=times&id=${h.subId}">#${h.subId}</a> ` : ''}${esc(h.title || h.where || '')}</td>
    <td class="admin-details">${h.error ? `<span class="status-rejected">${esc(h.error)}</span>` : ''}</td></tr>`).join('');
  box.innerHTML = `
    <div class="admin-cards">
      <section class="card card-pad" data-msg>
        <h3>Discord bot ${ok(d.bot.ready, 'Connected', 'Offline')}</h3>
        <p class="small">${d.bot.tag ? `Logged in as <b>${esc(d.bot.tag)}</b>` : 'Not logged in (DISCORD_TOKEN / DISCORD_CHANNEL_ID).'}<br>
          Members intent ${d.bot.membersIntent ? '✅' : '❌'} · ${nf(d.bot.roles)} leaderboard role(s) configured<br>
          Last role sync: ${d.bot.rolesSyncedAt ? when(new Date(d.bot.rolesSyncedAt).toISOString()) : '—'}</p>
        <button class="btn btn-sm" type="button" data-act="roles"${d.bot.ready ? '' : ' disabled'}>Sync roles now</button>${msgBox}
      </section>
      <section class="card card-pad" data-msg>
        <h3>Records channel ${ok(d.webhook.enabled, 'Configured', 'Not set')}</h3>
        <p class="small">${d.webhook.enabled ? 'World records, top 10 times, national and regional records are announced there.' : 'Set DISCORD_RECORDS_WEBHOOK_URL in .env, then restart.'}</p>
        <button class="btn btn-sm" type="button" data-act="test"${d.webhook.enabled ? '' : ' disabled'}>Send a test message</button>
        <form class="admin-line" data-form="announce"><input name="id" placeholder="Time #" inputmode="numeric" aria-label="Time number"><button class="btn btn-sm btn-primary"${d.webhook.enabled ? '' : ' disabled'}>Announce again</button></form>
        ${msgBox}
      </section>
      <section class="card card-pad">
        <h3>X ${ok(d.social.x)} · Reddit ${ok(d.social.reddit)}</h3>
        <p class="small">Posts the times up to rank ${d.social.maxRank}${d.social.reddit ? ` · r/${esc(d.social.subreddit)}` : ''}. Keys in .env (see README).</p>
        ${d.social.history.length ? `<div class="table-wrap"><table class="stack"><tbody>${sentRows(d.social.history.map((h) => ({ ...h, title: h.where === 'x' ? 'X' : 'Reddit' })))}</tbody></table></div>` : '<p class="muted small">No post yet.</p>'}
      </section>
      <section class="card card-pad" data-msg>
        <h3>mkwrs.com world records</h3>
        <p class="small">${nf(d.mkwrs.imported)} imported record(s)${d.mkwrs.newest ? `, newest set on ${esc(d.mkwrs.newest.slice(0, 10))}` : ''}.<br>
          Last import from here: ${d.mkwrs.last ? `${when(d.mkwrs.last.at)} by ${esc(d.mkwrs.last.by)} (${nf(d.mkwrs.last.added)} added)` : '—'}</p>
        <p class="small">Every game of the site: ${d.mkwrs.games.map(esc).join(', ')}. About 2 minutes (mkwrs.com asks for 20 s between two pages).</p>
        <button class="btn btn-sm" type="button" data-act="dry">Check (changes nothing)</button>
        <button class="btn btn-sm btn-primary" type="button" data-act="import">Import now</button>
        ${msgBox}<pre class="update-log admin-pre" hidden></pre>
      </section>
    </div>
    <h2 class="section-title">Last announcements on the records channel</h2>
    ${d.webhook.history.length ? `<div class="card table-wrap"><table class="stack"><thead><tr><th>When</th><th>Sent</th><th>Message</th><th>Error</th></tr></thead>
      <tbody>${sentRows(d.webhook.history)}</tbody></table></div>` : empty('Nothing sent yet', 'The announcements made from now on are listed here.')}`;
  stack(box);
  const act = (name, fn, okText) => box.querySelector(`[data-act=${name}]`)?.addEventListener('click', (e) => run(e.currentTarget, fn, okText));
  act('roles', () => api('/api/admin/bot/sync-roles', {}), (r) => `Done: ${r.summary}`);
  act('test', async () => { await api('/api/admin/bot/test-webhook', {}); botTab(box); }, 'Test message sent.');
  const pre = box.querySelector('.admin-pre');
  const wrButtons = [...box.querySelectorAll('[data-act=dry], [data-act=import]')];
  // Follows the check or the import running on the server until its end
  const followImport = async () => {
    wrButtons.forEach((b) => { b.disabled = true; });
    try {
      while (document.body.contains(pre)) {
        const st = await api('/api/admin/bot/import-wrs');
        pre.textContent = st.lines.join('\n'); pre.hidden = !st.lines.length;
        if (st.error) throw new Error(st.error);
        if (!st.running) {
          if (!st.result) throw new Error('Interrupted: the site was restarted. Start it again.');
          return st;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      return null;
    } finally { wrButtons.forEach((b) => { b.disabled = false; }); }
  };
  const importDone = (st) => (st ? `${st.result.added} record(s) ${st.dryRun ? 'would be added' : 'added'}, ${st.result.skipped} already present.${st.result.failed.length ? ` Not read: ${st.result.failed.join(', ')}.` : ''}` : '');
  const importRun = (dryRun) => async () => { await api('/api/admin/bot/import-wrs', { dryRun }); return followImport(); };
  act('dry', importRun(true), importDone);
  act('import', async () => {
    if (!confirm('Import the world records of every game from mkwrs.com now? New records are announced on the records channel.')) return null;
    return importRun(false)();
  }, importDone);
  // Started before this tab was opened
  if (d.mkwrs.running) run(box.querySelector(`[data-act=${d.mkwrs.dryRun ? 'dry' : 'import'}]`), followImport, importDone);
  const form = box.querySelector('[data-form=announce]');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = String(new FormData(form).get('id')).replace('#', '').trim();
    run(form.querySelector('button'), async () => { await api(`/api/admin/sub/${id}/announce`, {}); setTimeout(() => botTab(box), 2500); }, `Time #${id} sent to the records channel.`);
  });
}

// ======================================================================
// Moderation
// ======================================================================
async function moderationTab(box) {
  const [d, { log }] = await Promise.all([api('/api/admin/moderation'), api('/api/admin/log')]);
  const rows = (list, extra = () => '') => `<div class="card table-wrap"><table class="stack admin-rows">
    <thead><tr><th>#</th><th>Player</th><th>Track</th><th class="num">Time</th><th>Status</th><th>Why</th></tr></thead>
    <tbody>${list.map((x) => `<tr data-open="${x.id}" tabindex="0"><td class="muted">#${x.id}</td>
      <td class="wide nolabel">${R.flag(x.country)}${esc(x.player_name)}</td>
      <td class="wide nolabel">${esc(R.trackName(x.track_id))} <span class="pill pill-cc">${x.cc}cc</span></td>
      <td class="num time">${R.fmt(x.time_ms)}</td><td>${status(x.status)}</td><td class="admin-details">${extra(x)}</td></tr>`).join('')}</tbody></table></div>`;
  const links = (st) => {
    if (!st.startedAt) return '<p class="muted small">Not checked yet. YouTube links are checked with YouTube itself (removed or private videos); X links cannot be checked.</p>';
    const head = st.running ? `<p class="small">⏳ Checking… ${nf(st.done)} / ${nf(st.total)}</p>`
      : `<p class="small">Checked ${when(st.finishedAt)}: ${nf(st.total)} link(s), <b>${nf(st.dead.length)}</b> dead.</p>`;
    return head + (st.dead.length ? rows(st.dead.map((x) => ({ ...x, status: 'approved' })), (x) => `${esc(x.why)} · <a class="player-link" href="${esc(x.proof_url)}" target="_blank" rel="noopener noreferrer nofollow">link ↗</a>`) : '');
  };
  box.innerHTML = `
    <h2 class="section-title">Suspicious times <span class="muted small">(${nf(d.suspicious.length)})</span></h2>
    <p class="muted small">More than 2% faster than the best time of the other players, or lap splits that do not add up.</p>
    ${d.suspicious.length ? rows(d.suspicious, (x) => x.reasons.map(esc).join('<br>')) : empty('Nothing suspicious')}
    <h2 class="section-title">Duplicates <span class="muted small">(${nf(d.duplicates.length)})</span></h2>
    <p class="muted small">Same player, track, class and time more than once (rejected times not counted).</p>
    ${d.duplicates.length ? `<div class="card table-wrap"><table class="stack"><thead><tr><th>Player</th><th>Track</th><th class="num">Time</th><th>Times</th></tr></thead>
      <tbody>${d.duplicates.map((x) => `<tr><td>${esc(x.player_name)}</td><td>${esc(R.trackName(x.track_id))} <span class="pill pill-cc">${x.cc}cc</span></td><td class="num time">${R.fmt(x.time_ms)}</td>
      <td>${x.ids.map((i) => `<a class="player-link" href="/admin?tab=times&id=${i.id}">#${i.id}</a> ${status(i.status)}`).join(' · ')}</td></tr>`).join('')}</tbody></table></div>` : empty('No duplicates')}
    <h2 class="section-title">Dead proof links</h2>
    <section class="card card-pad" data-msg><button class="btn btn-sm btn-primary" type="button" data-act="links">Check the proof links</button>${msgBox}<div id="linkResult">${links(d.links)}</div></section>
    <h2 class="section-title">Approved without proof <span class="muted small">(${nf(d.noProofCount)})</span></h2>
    <p class="muted small">Imported mkwrs.com records are not counted.</p>
    ${d.noProof.length ? rows(d.noProof) : empty('Every approved time has a proof')}
    ${d.missingFile.length ? `<h2 class="section-title">Proof file missing on the disk <span class="muted small">(${nf(d.missingFile.length)})</span></h2>${rows(d.missingFile, (x) => esc(x.proof_file))}` : ''}
    <h2 class="section-title">Admin log</h2>
    <p class="muted small">Every review (Discord buttons included) and every change made on this page.</p>
    <input class="admin-filter" placeholder="Filter the log" aria-label="Filter the log">
    <div id="adminLog">${logTable(log)}</div>`;
  stack(box);
  const open = (id) => { location.href = `/admin?tab=times&id=${id}`; };
  bindRows(box, open);
  const result = box.querySelector('#linkResult');
  let timer = null;
  const poll = async () => {
    clearTimeout(timer);
    if (!document.body.contains(result)) return;
    const { links: st } = await api('/api/admin/moderation').catch(() => ({ links: null }));
    if (!st) return;
    result.innerHTML = links(st); stack(result); bindRows(result, open);
    if (st.running) timer = setTimeout(poll, 2000);
  };
  if (d.links.running) poll();
  box.querySelector('[data-act=links]').addEventListener('click', (e) => run(e.currentTarget, async () => { await api('/api/admin/moderation/check-links', {}); poll(); }));
  const filter = box.querySelector('.admin-filter');
  filter.addEventListener('input', () => {
    const t = filter.value.toLowerCase();
    box.querySelectorAll('#adminLog tbody tr').forEach((tr) => { tr.hidden = t && !tr.textContent.toLowerCase().includes(t); });
  });
}

// ======================================================================
// Server
// ======================================================================
async function serverTab(box) {
  const d = await api('/api/admin/server');
  box.innerHTML = `
    <h2 class="section-title">Database backups</h2>
    <section class="card card-pad">
      <p class="small">The update script keeps a copy before each update in <code>${esc(d.backupDir)}</code>.</p>
      <p><a class="btn btn-primary btn-sm" href="/api/admin/backup/new" download>⬇️ Download a backup made now</a></p>
      ${d.backups === null ? `<p class="muted small">The folder ${esc(d.backupDir)} does not exist yet (no update run here, or BACKUP_DIR elsewhere).</p>`
    : d.backups.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>Backup</th><th>Made</th><th class="num">Size</th><th></th></tr></thead>
      <tbody>${d.backups.map((b) => `<tr><td><code>${esc(b.name)}</code></td><td class="muted">${when(b.at)}</td><td class="num">${mb(b.size)}</td>
        <td><a class="player-link" href="/api/admin/backup/file/${encodeURIComponent(b.name)}" download>Download</a></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted small">No backup yet.</p>'}
    </section>
    <h2 class="section-title">Errors and warnings <span class="muted small">(${nf(d.errors.length)})</span></h2>
    <section class="card card-pad" data-msg>
      ${d.errors.length ? `<div class="admin-errors">${d.errors.map((e) => `<div class="admin-error ae-${e.level}"><span>${when(e.at)}</span><pre>${esc(e.msg)}</pre></div>`).join('')}</div>
        <button class="btn btn-sm" type="button" data-act="clear">Clear the list</button>` : '<p class="muted small">No error since the list was cleared. 🎉</p>'}
      ${msgBox}
    </section>
    <h2 class="section-title">Cleanup</h2>
    <div class="admin-cards">
      <section class="card card-pad" data-msg>
        <h3>Proof files without a time</h3>
        <p class="small"><b>${nf(d.orphans.count)}</b> file(s), ${mb(d.orphans.bytes)}. Left behind by deleted times. Profile pictures are not counted.</p>
        ${d.orphans.count ? '<button class="btn btn-sm" type="button" data-act="orphans">Delete them</button>' : ''}${msgBox}
      </section>
      <section class="card card-pad" data-msg>
        <h3>Rejected times</h3>
        <p class="small"><b>${nf(d.rejected.n)}</b> rejected time(s)${d.rejected.oldest ? `, the oldest from ${esc(d.rejected.oldest.slice(0, 10))}` : ''}. They are deleted automatically after ${nf(d.retentionDays)} days.</p>
        ${d.rejected.n ? `<form class="admin-line" data-form="rejected"><label class="admin-inline-label">Older than <input name="days" type="number" min="0" max="3650" value="7" aria-label="Days"> days</label><button class="btn btn-sm">Delete now</button></form>` : ''}${msgBox}
      </section>
    </div>`;
  box.querySelector('[data-act=clear]')?.addEventListener('click', (e) => run(e.currentTarget, async () => { await api('/api/admin/errors/clear', {}); serverTab(box); }));
  box.querySelector('[data-act=orphans]')?.addEventListener('click', (e) => run(e.currentTarget, async () => {
    if (!confirm('Delete the proof files that no time uses any more?')) return null;
    const r = await api('/api/admin/cleanup/orphans', {}); setTimeout(() => serverTab(box), 1500); return r;
  }, (r) => (r ? `${r.deleted} file(s) deleted (files added in the last hour are kept).` : '')));
  const form = box.querySelector('[data-form=rejected]');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const days = new FormData(form).get('days');
    run(form.querySelector('button'), async () => {
      if (!confirm(`Delete the rejected times older than ${days} day(s), with their proof files?`)) return null;
      const r = await api('/api/admin/cleanup/rejected', { days }); setTimeout(() => serverTab(box), 1500); return r;
    }, (r) => (r ? `${r.deleted} rejected time(s) deleted.` : ''));
  });
}

// Tables on phones: each row becomes a small card, every cell with its column name
function stack(root) {
  root.querySelectorAll('table.stack').forEach((t) => {
    const names = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { td.dataset.label = names[i] || ''; }));
  });
}

const TABS = { times: timesTab, players: playersTab, bot: botTab, moderation: moderationTab, server: serverTab };
export { TABS, api };
