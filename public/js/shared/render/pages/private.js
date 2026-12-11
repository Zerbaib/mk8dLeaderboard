// Private leaderboards (made by a player for a stream, a video…)
import { esc, fmt, gap } from '../core.js';

export default function privatePages(ctx) {
  const { tr, notfound, trackById, suffix, utc, trackImage, flag, url, SHARE_ICON, playerLink, rank, comboCell,
    proofCell, shareBtn, empty, progressChart, shortDateTime, secs, h } = ctx;

  const PB_STATUS = { upcoming: tr('⏳ Starts soon', '⏳ Commence bientôt'), running: tr('🟢 Running', '🟢 En cours'), ended: tr('🏁 Over', '🏁 Terminé') };
  const isoOf = (sql) => `${sql.replace(' ', 'T')}Z`;

  function privateBoard(route, { board: b }) {
    if (!b) return notfound();
    const t = trackById[b.track_id] || { name: b.track_id, cup: '' };
    const done = b.status === 'ended';
    const rows = b.standings || [];
    const top = rows.slice(0, 3);
    const medal = ['🥇', '🥈', '🥉'];
    const countdown = b.status === 'ended' ? ''
      : `<p class="pb-countdown"><span class="muted">${b.status === 'upcoming' ? tr('Starts in', 'Commence dans') : tr('Ends in', 'Se termine dans')}</span>
        <b data-countdown="${isoOf(b.status === 'upcoming' ? b.starts_at : b.ends_at)}">…</b></p>`;
    return {
      title: `${b.title} — ${t.name} ${b.cc}cc | ${tr('Private leaderboard', 'Classement privé')}${suffix}`,
      description: tr(`Private Mario Kart 8 Deluxe leaderboard on ${t.name} ${b.cc}cc${b.owner ? ` by ${b.owner}` : ''}: ${done ? 'final standings' : `submit your time before ${utc(b.ends_at)}`}.`,
        `Classement privé Mario Kart 8 Deluxe sur ${t.name} ${b.cc}cc${b.owner ? ` par ${b.owner}` : ''} : ${done ? 'classement final' : `envoie ton temps avant le ${utc(b.ends_at)}`}.`),
      crumbs: [], noindex: true, og: true,
      html: `
  <section class="card pb-hero">
    ${trackImage(t, 'pb-img')}
    <div class="pb-info">
      <p class="pb-kicker">🔒 ${tr('Private leaderboard', 'Classement privé')}${b.owner ? ` · ${tr('by', 'par')} ${flag(b.owner_country)}<b>${esc(b.owner)}</b>` : ''}</p>
      <h1>${esc(b.title)}</h1>
      <p class="pb-track">${esc(t.name)} <span class="pill pill-cc">${b.cc}cc</span> <span class="muted small">${esc(t.cup)}</span></p>
      <p class="pb-status">${PB_STATUS[b.status]}${b.ended_early ? ` · ${tr('ended early', 'terminé plus tôt')}` : ''}</p>
      ${countdown}
      <p class="muted small">${tr('Start', 'Début')} : ${esc(utc(b.starts_at))}<br>${tr('End', 'Fin')} : <b>${esc(utc(b.ends_at))}</b></p>
      <div class="pb-actions">
        ${b.status === 'running' ? `<a class="btn btn-primary" href="${url.submit(b.track_id, b.code)}">${tr('Submit my time', 'Envoyer mon temps')}</a>` : ''}
        <button type="button" class="btn" id="pbShare" data-code="${esc(b.code)}">${SHARE_ICON} ${tr('Share the link', 'Partager le lien')}</button>
      </div>
    </div>
  </section>
  ${done && top.length ? `<h2 class="section-title">${tr('Podium', 'Podium')}</h2>
  <div class="card table-wrap"><table class="winners-table"><tbody>${top.map((r, i) => `<tr>
    <td>${medal[i]}</td><td>${flag(r.country)}${playerLink(r.player_id, r.name, b.cc)}</td><td class="num time">${fmt(r.time_ms)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <div class="section-row"><h2 class="section-title">${done ? tr('Final standings', 'Classement final') : tr('Live standings', 'Classement en direct')}
    <span class="muted small">(${rows.length} participant${rows.length === 1 ? '' : 's'})</span></h2>
    ${b.pending ? `<span class="muted small">⏳ ${tr(`${b.pending} time${b.pending === 1 ? '' : 's'} waiting for a moderator`, `${b.pending} temps en attente de validation`)}</span>` : ''}</div>
  ${rows.length ? `<div class="card table-wrap"><table>
    <thead><tr><th>#</th><th>${tr('Player', 'Joueur')}</th><th class="hide-sm">Combo</th><th class="num">${tr('Time', 'Temps')}</th><th class="num hide-sm">${tr('Gap', 'Écart')}</th><th>${tr('Proof', 'Preuve')}</th></tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <td>${rank(r.rank)}</td>
      <td>${flag(r.country)}${playerLink(r.player_id, r.name, b.cc)}</td>
      <td class="hide-sm">${comboCell(r)}</td>
      <td class="num time">${fmt(r.time_ms)}</td>
      <td class="num gap hide-sm">${gap(r.time_ms, rows[0].time_ms)}</td>
      <td class="proof-cell">${proofCell(r)}${shareBtn(r)}</td></tr>`).join('')}</tbody></table></div>`
  : empty(tr('No time yet', 'Aucun temps pour l’instant'), b.status === 'running' ? `<a href="${url.submit(b.track_id, b.code)}">${tr('Be the first!', 'Sois le premier !')}</a>` : '')}
  ${(b.history || []).length ? `<h2 class="section-title">${tr('Evolution of the first place', 'Évolution de la 1re place')}</h2>
  <div class="card card-pad history pb-history">${progressChart(b.history.map((x) => ({ ...x, label: x.name })), tr(`First place of "${b.title}" during the contest (UTC)`, `1re place de « ${b.title} » pendant le concours (heure UTC)`), { withTime: true })}
    <div class="table-wrap"><table><thead><tr><th>${tr('When (UTC)', 'Quand (UTC)')}</th><th>${tr('Player', 'Joueur')}</th><th class="num">${tr('Time', 'Temps')}</th><th class="num hide-sm">${tr('Improvement', 'Amélioration')}</th></tr></thead>
    <tbody>${b.history.slice().reverse().map((x) => `<tr><td class="muted">${esc(shortDateTime(x.date))}</td>
      <td>${flag(x.country)}${playerLink(x.player_id, x.name, b.cc)}</td><td class="num time">${fmt(x.time_ms)}</td>
      <td class="num gap hide-sm">${x.improvement ? `−${secs(x.improvement)}` : tr('First time', 'Premier temps')}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`,
    };
  }

  // /private (also reached by old links /private#CODE): open a leaderboard with its code
  function privateHome() {
    return {
      title: `${tr('Private leaderboard', 'Classement privé')}${suffix}`, crumbs: [], noindex: true,
      description: tr('Open a private Mario Kart 8 Deluxe leaderboard with its code.', 'Ouvre un classement privé Mario Kart 8 Deluxe avec son code.'),
      html: `
  <div class="page-head"><div><h1>🔒 ${tr('Private leaderboard', 'Classement privé')}</h1><p>${tr('Enter the code you were given to open the leaderboard.', 'Entre le code qu’on t’a donné pour ouvrir le classement.')}</p></div></div>
  <form class="card card-pad form-card" id="pbOpen" novalidate>
    <label for="pbCode">Code</label>
    <div class="inline-form"><input id="pbCode" name="code" maxlength="16" autocomplete="off" autocapitalize="characters" placeholder="ABCD2345">
      <button class="btn btn-primary" type="submit">${tr('Open', 'Ouvrir')}</button></div>
    <p class="hint">${tr('Want your own? Create one from <a href="/account">your account page</a>.', `Tu veux le tien ? Crée-le depuis <a href="${h('/account')}">ta page compte</a>.`)}</p>
  </form>`,
    };
  }


  return { PB_STATUS, isoOf, privateBoard, privateHome };
}
