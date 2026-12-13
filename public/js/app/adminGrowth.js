// Admin page tabs: Discord (growth of the server, counted by the bot) and Visitors (audience of the site)
// API: /api/admin/discord and /api/admin/visitors (src/routes/admin.js)
import { esc } from './context.js';
import { api } from './adminTools.js';
import { chart, bindCharts, bars } from './charts.js';

const nf = (n) => Number(n || 0).toLocaleString('en-US');
const pct = (r) => `${Math.round((r || 0) * 100)}%`;
const dur = (ms) => {
  const s = Math.round((ms || 0) / 1000);
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
  return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
};
const PERIODS = [7, 30, 90];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const sinceText = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null);

// Change against the previous period: an arrow and a word, never the color alone
function delta(cur, prev, { lowerIsBetter = false, fmt } = {}) {
  if (prev === null || prev === undefined || (!prev && !cur)) return '';
  if (!prev) return '<em class="delta">new</em>';
  const d = (cur - prev) / prev;
  if (Math.abs(d) < 0.005) return '<em class="delta">= same as before</em>';
  const good = lowerIsBetter ? d < 0 : d > 0;
  return `<em class="delta ${good ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(Math.round(d * 100))}% <span class="muted">vs ${fmt ? fmt(prev) : nf(prev)} before</span></em>`;
}
const tile = (value, label, extra = '') => `<div class="card stat"><b>${value}</b><span>${label}</span>${extra}</div>`;
const periodBar = (tab, n) => `<nav class="admin-period" aria-label="Period">${PERIODS.map((p) => `<a href="/admin?tab=${tab}&days=${p}"${p === n ? ' class="on" aria-current="true"' : ''}>${p} days</a>`).join('')}</nav>`;
const period = () => { const n = Number(new URLSearchParams(location.search).get('days')); return PERIODS.includes(n) ? n : 30; };
const panel = (title, body) => `<section class="card card-pad"><h3>${title}</h3>${body}</section>`;

// ======================================================================
// Discord
// ======================================================================
async function discordTab(box) {
  const n = period();
  const d = await api(`/api/admin/discord?days=${n}`);
  const k = d.now; const t = d.totals; const p = d.previous;
  const nothing = !d.since;
  const r = d.retention;
  const hoursMax = Math.max(1, ...d.hours.map((h) => h.messages));
  box.innerHTML = `
    <div class="admin-head">${periodBar('discord', n)}
      <span class="muted small">${nothing ? 'No data yet' : `Counting since ${sinceText(d.since)}`} · times in UTC</span></div>
    ${d.ready ? '' : '<p class="admin-note">⚠️ The bot is not connected right now: nothing new is counted until it is back.</p>'}
    ${nothing ? `<div class="card empty"><b>Nothing counted yet</b>The bot starts counting members, messages and voice time as soon as it runs with this version.
      The member count is saved every hour, the other numbers every minute.</div>` : ''}
    <div class="stats stats-4">
      ${tile(k.members === null ? '—' : nf(k.members), 'members', `<em>${k.members7 !== null && k.members !== null ? `${k.members - k.members7 >= 0 ? '+' : ''}${nf(k.members - k.members7)} in 7 days` : ''}${k.members30 !== null && k.members !== null ? ` · ${k.members - k.members30 >= 0 ? '+' : ''}${nf(k.members - k.members30)} in 30 days` : ''}</em>`)}
      ${tile(k.online === null ? '—' : nf(k.online), 'online at the last count', `<em>${k.boosts ? `${nf(k.boosts)} boost(s)` : 'no boost'}</em>`)}
      ${tile(nf(k.linked), 'members with a site account', k.members ? `<em>${pct(k.linked / k.members)} of the server</em>` : '')}
      ${tile(`+${nf(t.joins)} / −${nf(t.leaves)}`, `joined / left in ${n} days`, delta(t.joins, p.joins))}
      ${tile(nf(t.messages), `messages in ${n} days`, delta(t.messages, p.messages))}
      ${tile(nf(t.active), `members who wrote (${n} days)`, delta(t.active, p.active))}
      ${tile(`${nf(Math.round(d.dauAvg))} · ${nf(d.wau)}`, 'active per day (avg) · in the last 7 days', `<em>stickiness ${pct(d.stickiness)} <span class="muted">(per day ÷ period)</span></em>`)}
      ${tile(dur(t.voice * 60000), `in voice channels (${n} days)`, delta(t.voice, p.voice, { fmt: (v) => dur(v * 60000) }))}
    </div>
    <div class="charts">
      ${chart('dc-members', 'Members', d.perDay.map((x) => ({ x: x.day, v: x.members })), { kind: 'line', zoom: true, unit: ['member', 'members'] })}
      ${chart('dc-messages', 'Messages per day', d.perDay.map((x) => ({ x: x.day, v: x.messages })), { unit: ['message', 'messages'], sub: `${nf(t.messages)} in ${n} days` })}
      ${chart('dc-active', 'Members who wrote, per day', d.perDay.map((x) => ({ x: x.day, v: x.active })), { unit: ['member', 'members'], sub: `${nf(Math.round(d.dauAvg))} per day on average` })}
      ${chart('dc-joins', 'New members per day', d.perDay.map((x) => ({ x: x.day, v: x.joins })), { unit: ['member', 'members'], sub: `${nf(t.joins)} joined, ${nf(t.leaves)} left` })}
    </div>
    <div class="admin-cards admin-cards-2">
      ${panel('Most active channels', bars(d.channels.map((c) => ({ key: `#${c.name}`, n: c.messages }))))}
      ${panel('Most active members', d.top.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>Member</th><th class="num">Messages</th><th class="num">Days</th><th class="num">Voice</th></tr></thead>
        <tbody>${d.top.map((u) => `<tr><td class="wide nolabel">${esc(u.name)}</td><td class="num">${nf(u.messages)}</td><td class="num">${nf(u.days)}</td><td class="num">${u.voice ? dur(u.voice * 60000) : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Nothing yet</p>')}
      ${panel('New members: do they stay?', r.joined ? `<ul class="admin-funnel">
        <li><b>${nf(r.joined)}</b> joined in ${n} days</li>
        <li><b>${nf(r.stayed)}</b> are still here <span class="muted">(${pct(r.stayed / r.joined)})</span></li>
        <li><b>${nf(r.leftWithinDay)}</b> left within a day <span class="muted">(${pct(r.leftWithinDay / r.joined)})</span></li>
        <li><b>${nf(r.wrote)}</b> wrote at least one message <span class="muted">(${pct(r.wrote / r.joined)})</span></li>
        <li><b>${nf(r.wroteWithin7d)}</b> wrote in their first week <span class="muted">(${pct(r.wroteWithin7d / r.joined)})</span></li></ul>` : '<p class="muted small">No new member counted in this period.</p>')}
      ${panel('Who invited them', d.inviters.length ? bars(d.inviters.map((x) => ({ key: x.name, n: x.n }))) : '<p class="muted small">No join through a tracked invite link.</p>')}
      ${panel('Busiest hours <span class="muted small">(UTC)</span>', `<div class="admin-hours">${d.hours.map((h) => `<span title="${h.hour}:00 · ${nf(h.messages)} messages" style="--v:${(h.messages / hoursMax).toFixed(2)}"><i></i><small>${h.hour % 3 === 0 ? h.hour : ''}</small></span>`).join('')}</div>`)}
      ${panel('Busiest days of the week', bars(d.weekdays.map((w) => ({ key: WEEKDAYS[w.day], n: w.messages })), { empty: 'Nothing yet' }))}
    </div>
    <section class="card card-pad admin-report" data-msg>
      <h3>Weekly report</h3>
      <p class="small">Every Monday morning the bot posts a summary of the week (members, messages, visitors of the site) in the staff channel.
        <code>DISCORD_WEEKLY_REPORT=off</code> turns it off.</p>
      <button class="btn btn-sm" type="button" data-act="report">Send the report now</button>
      <p class="admin-msg" hidden></p>
    </section>
    <p class="muted small">Only counts are kept: the bot never reads nor saves the content of the messages. The per-member counts are deleted after 90 days.</p>`;
  bindCharts(box);
  stackLabels(box);
  box.querySelector('[data-act=report]').addEventListener('click', async (e) => {
    const btn = e.currentTarget; const msg = btn.parentElement.querySelector('.admin-msg');
    btn.disabled = true;
    try { await api('/api/admin/discord/report', {}); msg.textContent = 'Report sent in the staff channel.'; msg.className = 'admin-msg ok'; } catch (err) { msg.textContent = err.message; msg.className = 'admin-msg err'; }
    msg.hidden = false; btn.disabled = false;
  });
}

// ======================================================================
// Visitors
// ======================================================================
const PAGE_LABEL = { home: 'Home', track: 'Track', tracks: 'Tracks', player: 'Player', players: 'Players', countries: 'Countries', regions: 'Regions',
  combos: 'Combos', activity: 'Activity', events: 'Contests', event: 'A contest', submit: 'Submit a time', account: 'My account', private: 'Private board',
  privacy: 'Privacy Policy', terms: 'Terms of Use', legal: 'Legal Notice', points: 'How points work', notfound: 'Page not found', other: 'Other' };
const EVENT_LABEL = {
  search: 'Opened the search', search_go: 'Picked a search result', time: 'Opened a time', video: 'Watched a proof video', share: 'Shared a page',
  submit_start: 'Started filling the submit form', submit_done: 'Sent a time', submit_error: 'Got an error on the submit form', login: 'Clicked “Log in with Discord”',
  lang: 'Changed the language', sort: 'Sorted a table', filter: 'Used a filter', proof: 'Opened a proof', discord: 'Clicked the Discord invite', cc: 'Switched 150cc / 200cc',
  private_create: 'Created a private board',
};
const pageName = (p) => PAGE_LABEL[p] || (p ? p[0].toUpperCase() + p.slice(1) : 'Other');

async function visitorsTab(box) {
  const n = period();
  const d = await api(`/api/admin/visitors?days=${n}`);
  const t = d.totals; const p = d.previous;
  const f = d.funnel;
  const step = (v, of) => (of ? ` <span class="muted">(${pct(v / of)})</span>` : '');
  box.innerHTML = `
    <div class="admin-head">${periodBar('visitors', n)}
      <span class="muted small">${d.since ? `Counting since ${sinceText(d.since)}` : 'No data yet'} · times in UTC · bots and admins are not counted</span></div>
    ${d.since ? '' : '<div class="card empty"><b>No visit counted yet</b>The site starts counting as soon as this version is online.</div>'}
    <div class="stats stats-4">
      ${tile(nf(t.visitors), `visitors in ${n} days`, delta(t.visitors, p.visitors))}
      ${tile(nf(t.sessions), 'visits', delta(t.sessions, p.sessions))}
      ${tile(nf(t.pageviews), 'pages viewed', `${delta(t.pageviews, p.pageviews)}`)}
      ${tile(`${d.live}`, 'on the site now', '<em class="muted">in the last 5 minutes</em>')}
      ${tile(dur(t.avgSession), 'average visit length', delta(t.avgSession, p.avgSession, { fmt: dur }))}
      ${tile(dur(t.medianSession), 'median visit length', '<em class="muted">half of the visits are shorter</em>')}
      ${tile((t.pagesPerVisit || 0).toFixed(1), 'pages per visit')}
      ${tile(pct(t.bounce), 'left at once', '<em class="muted">one page, under 10 s</em>' + delta(t.bounce, p.bounce, { lowerIsBetter: true, fmt: pct }))}
    </div>
    <div class="charts">
      ${chart('vi-visitors', 'Visitors per day', d.perDay.map((x) => ({ x: x.day, v: x.visitors })), { unit: ['visitor', 'visitors'], sub: `${nf(Math.round(t.visitors / n))} per day on average` })}
      ${chart('vi-views', 'Pages viewed per day', d.perDay.map((x) => ({ x: x.day, v: x.pageviews })), { unit: ['page', 'pages'], sub: `${nf(t.pageviews)} in ${n} days` })}
      ${chart('vi-length', 'Average visit length per day', d.perDay.map((x) => ({ x: x.day, v: x.sessions ? x.avgSession / 60000 : null })), { kind: 'line', unit: ['', ''], fmt: (v) => dur(v * 60000), tick: (v) => `${v} min` })}
      ${chart('vi-hours', 'Pages viewed per hour of the day (UTC)', d.hours.map((h) => ({ x: `${h.hour}h`, v: h.n })), { unit: ['page', 'pages'], every: 3 })}
    </div>
    <div class="admin-cards admin-cards-2">
      ${panel('How long do visits last?', bars(d.lengths, { empty: 'No visit yet' }))}
      ${panel('What people do', d.events.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>Action</th><th class="num">Times</th><th class="num">Visitors</th></tr></thead>
        <tbody>${d.events.map((e) => `<tr><td class="wide nolabel">${esc(EVENT_LABEL[e.name] || e.name)}</td><td class="num">${nf(e.n)}</td><td class="num">${nf(e.visitors)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Nothing yet</p>')}
      ${panel('Pages and time spent', d.pages.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>Page</th><th class="num">Views</th><th class="num">Avg. time</th></tr></thead>
        <tbody>${d.pages.map((x) => `<tr><td class="wide nolabel">${esc(pageName(x.page))}</td><td class="num">${nf(x.views)}</td><td class="num">${dur(x.avg)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Nothing yet</p>')}
      ${panel('Submitting a time', `<ul class="admin-funnel">
        <li><b>${nf(f.visitors)}</b> visitors</li>
        <li><b>${nf(f.submitPage)}</b> opened the submit page${step(f.submitPage, f.visitors)}</li>
        <li><b>${nf(f.started)}</b> started filling the form${step(f.started, f.submitPage)}</li>
        <li><b>${nf(f.sent)}</b> sent a time${step(f.sent, f.started)}</li></ul>
        <p class="muted small">${nf(d.logged)} page views by logged-in players.</p>`)}
      ${panel('Most viewed addresses', bars(d.paths, { link: (r) => `<a class="player-link" href="${esc(r.key)}">${esc(decodeURIComponent(r.key))}</a>` }))}
      ${panel('Where visits start', bars(d.entries, { link: (r) => `<a class="player-link" href="${esc(r.key)}">${esc(decodeURIComponent(r.key))}</a>` }))}
      ${panel('Where visitors come from', bars(d.referrers))}
      ${panel('Searches', d.searches.length ? bars(d.searches.map((s) => ({ key: s.detail, n: s.n }))) : '<p class="muted small">No search result picked yet.</p>')}
      ${panel('Devices', bars(d.devices))}
      ${panel('Countries', bars(d.countries, { empty: 'Unknown (the country comes from Cloudflare)' }))}
      ${panel('Browsers', bars(d.browsers))}
      ${panel('Systems', bars(d.os))}
      ${panel('Languages', bars(d.langs))}
    </div>
    <p class="muted small">No cookie and no IP address are stored: a visitor is a random code that changes every day, so a person who comes back on two days counts twice.
      Visitors who ask not to be tracked (Do Not Track / GPC) are not counted. Data older than 13 months is deleted.</p>`;
  bindCharts(box);
  stackLabels(box);
}

function stackLabels(root) {
  root.querySelectorAll('table.stack').forEach((tb) => {
    const names = [...tb.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    tb.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { td.dataset.label = names[i] || ''; }));
  });
}

export const GROWTH_TABS = { discord: discordTab, visitors: visitorsTab };
