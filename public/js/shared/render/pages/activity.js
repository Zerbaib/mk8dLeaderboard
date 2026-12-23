// Activity: every approved time that changed something (world record, national record, personal best, first time),
// newest first, grouped by day. activityItem is also used by the home page ("New records").
import { esc, fmt } from '../core.js';

export default function activityPages(ctx) {
  const { GAME, CCS, tr, h, url, flag, playerLink, trackById, ago, sqlDate, longDate, num, empty, secs, crumb, suffix } = ctx;

  const KINDS = {
    wr: { tag: 'WR', name: tr('World record', 'Record du monde'), many: tr('World records', 'Records du monde') },
    rr: { tag: 'RR', name: tr('Regional record', 'Record régional'), many: tr('Regional records', 'Records régionaux') },
    nr: { tag: 'NR', name: tr('National record', 'Record national'), many: tr('National records', 'Records nationaux') },
    pb: { tag: 'PB', name: tr('Personal best', 'Record perso'), many: tr('Personal bests', 'Records perso') },
    new: { tag: tr('NEW', 'NOUV.'), name: tr('First time on the track', 'Premier temps sur le circuit'), many: tr('First times', 'Premiers temps') },
  };

  // What the time did, in words
  function detail(a) {
    const prev = a.prev_name ? `${flag(a.prev_country)}${esc(a.prev_name)}` : '';
    const same = a.prev_player_id === a.player_id;
    if (a.kind === 'wr' || a.kind === 'rr' || a.kind === 'nr') {
      if (a.prev_ms == null) return a.kind === 'wr' ? tr('First record on this track', 'Premier record sur ce circuit') : '';
      if (a.tied) return `${tr('Ties', 'Égale')} ${prev}`;
      const by = `−${secs(a.prev_ms - a.time_ms)}`;
      if (same) return `${by} · ${tr('own record improved', 'son propre record amélioré')}`;
      return `${by} · ${tr('beats', 'bat')} ${prev || fmt(a.prev_ms)}${prev ? ` (${fmt(a.prev_ms)})` : ''}`;
    }
    if (a.kind === 'pb') return `−${secs(a.prev_ms - a.time_ms)} · ${tr('was', 'avant')} ${fmt(a.prev_ms)}`;
    return tr('First time on this track', 'Premier temps sur ce circuit');
  }

  function activityItem(a, { compact = false } = {}) {
    const k = KINDS[a.kind] || KINDS.new;
    const t = trackById[a.track_id];
    return `<div class="act act-${esc(a.kind)}">
      <span class="act-tag" title="${esc(k.name)}${a.tied ? ` (${tr('tied', 'égalité')})` : ''}">${a.tied ? '=' : ''}${k.tag}</span>
      <div class="act-main">
        <div class="act-line">${flag(a.country)}${playerLink(a.player_id, a.name, a.cc)}
          <span class="act-on">${tr('on', 'sur')}</span> <span class="act-where"><a class="player-link act-track" href="${url.track(a.track_id, a.cc)}">${esc(t ? t.name : a.track_id)}</a>
          <span class="pill pill-cc">${a.cc}cc</span></span></div>
        ${detail(a) ? `<div class="act-sub">${detail(a)}</div>` : ''}
      </div>
      <div class="act-side"><b class="time">${fmt(a.time_ms)}</b>${ago(a.reviewed_at)}</div>
    </div>`;
  }

  // ---------- /activity ----------
  const TYPES = { all: null, records: ['wr', 'rr', 'nr'], wr: ['wr'], rr: ['rr'], nr: ['nr'], pb: ['pb'], new: ['new'] };
  const dayKey = (d) => String(d).slice(0, 10);

  function activity(route, { rows = [], counts = {}, limit = 50 }) {
    const { type = 'all', cc = null } = route;
    const link = (q) => {
      const p = new URLSearchParams();
      const t = q.type ?? type; const c = q.cc === undefined ? cc : q.cc;
      if (t && t !== 'all') p.set('type', t);
      if (c) p.set('cc', c);
      if (q.before) p.set('before', q.before);
      const s = p.toString();
      return `${h('/activity')}${s ? `?${s}` : ''}`;
    };
    const tab = (on, href, label) => `<a class="chip${on ? ' on' : ''}" href="${href}"${on ? ' aria-current="true"' : ''}>${label}</a>`;
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const dayName = (k) => (k === today ? tr('Today', 'Aujourd’hui') : k === yesterday ? tr('Yesterday', 'Hier') : longDate(sqlDate(`${k} 00:00:00`)));
    // Grouped by day; a run of entries of the same player shows its first SHOWN, the rest folded
    const SHOWN = 3;
    const groups = [];
    for (const a of rows) {
      const day = dayKey(a.reviewed_at);
      const g = groups[groups.length - 1];
      if (g && g.day === day && g.player_id === a.player_id) g.items.push(a);
      else groups.push({ day, player_id: a.player_id, name: a.name, items: [a] });
    }
    let lastDay = null;
    const list = groups.map((g) => {
      const head = g.day !== lastDay ? `<h3 class="act-day">${esc(dayName(g.day))}</h3>` : '';
      lastDay = g.day;
      const rest = g.items.slice(SHOWN);
      return head + g.items.slice(0, SHOWN).map((a) => activityItem(a)).join('')
        + (rest.length ? `<details class="act-fold"><summary>${tr(`${rest.length} more by ${esc(g.name)}`, `${rest.length} de plus par ${esc(g.name)}`)}</summary>${rest.map((a) => activityItem(a)).join('')}</details>` : '');
    }).join('');
    const stat = (k, n) => `<a class="card stat stat-${k}" href="${link({ type: k, before: null })}"><b>${num(n)}</b><span>${KINDS[k].many}</span></a>`;
    return {
      title: tr(`Activity – new ${GAME.name} records${suffix}`, `Activité – nouveaux records ${GAME.name}${suffix}`),
      description: tr(`Every new world record, regional and national record and personal best approved on the ${GAME.name} time trial leaderboard, as it happens.`,
        `Chaque nouveau record du monde, régional, national et record perso validé sur le classement contre-la-montre de ${GAME.name}, en direct.`),
      crumbs: [crumb(tr('Activity', 'Activité'), h('/activity'))],
      noindex: Boolean(route.before),
      html: `
  <div class="page-head"><div><h1>${tr('Activity', 'Activité')}</h1>
    <p>${tr('Every approved time that changed the leaderboard: world records, regional records, national records, personal bests and first times on a track. Newest first.',
    'Chaque temps validé qui a changé le classement : records du monde, régionaux et nationaux, records perso et premiers temps sur un circuit. Les plus récents d’abord.')}</p></div></div>
  <div class="stats act-stats">${['wr', 'rr', 'nr', 'pb', 'new'].map((k) => stat(k, counts[k] || 0)).join('')}</div>
  <p class="muted act-stats-note">${tr('Last 30 days', '30 derniers jours')}</p>
  <div class="act-filters">
    <div class="chips">${tab(type === 'all', link({ type: 'all', before: null }), tr('Everything', 'Tout'))}${tab(type === 'records', link({ type: 'records', before: null }), tr('Records', 'Records'))}${['wr', 'rr', 'nr', 'pb', 'new'].map((k) => tab(type === k, link({ type: k, before: null }), KINDS[k].many)).join('')}</div>
    ${CCS.length > 1 ? `<div class="chips">${tab(!cc, link({ cc: null, before: null }), tr('All classes', 'Toutes'))}${CCS.map((c) => tab(cc === c, link({ cc: c, before: null }), `${c}cc`)).join('')}</div>` : ''}
  </div>
  ${rows.length ? `<div class="card activity-list">${list}</div>
    ${rows.length >= limit ? `<p class="act-older"><a class="btn" href="${link({ before: rows[rows.length - 1].id })}">${tr('Older', 'Plus ancien')} →</a></p>` : ''}`
  : empty(tr('Nothing here yet', 'Rien pour l’instant'), tr('No approved time matches this filter.', 'Aucun temps validé ne correspond à ce filtre.'))}`,
    };
  }

  return { activityItem, activity, ACTIVITY_TYPES: TYPES };
}
