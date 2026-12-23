// Player page: records, badges, progression
import { esc, fmt, gap } from '../core.js';

export default function playerPages(ctx) {
  const { GAME, N_TRACKS, GAMES, urlInGame, tr, regionName, countryName, trackName, shortDate, suffix, num, crumb, url, flag, ccToggle, trackById,
    comboCell, proofCell, shareBtn, empty, trackImage, secs, progressChart } = ctx;

  const times = (n) => (n > 1 ? ` (×${n})` : '');
  // b.count is missing for a badge given by hand (no tracks behind it)
  const nTracks = (n) => (n ? tr(`${n} track${n > 1 ? 's' : ''}`, `${n} circuit${n > 1 ? 's' : ''}`) : tr('given by the staff', 'donné par le staff'));
  const BADGE_TITLES = {
    mkc: (b) => [tr(`MKCentral profile: ${b.text}`, `Profil MKCentral : ${b.text}`)],
    wr: (b) => [tr(`World record holder: ${nTracks(b.count)}`, `Détient le record du monde : ${nTracks(b.count)}`)],
    top10: (b) => [tr(`World top 10: ${nTracks(b.count)}`, `Top 10 mondial : ${nTracks(b.count)}`)],
    rr: (b) => [tr(`Regional record (${regionName(b.region)}): ${nTracks(b.count)}`, `Record régional (${regionName(b.region)}) : ${nTracks(b.count)}`)],
    nr: (b) => [tr(`National record (${countryName(b.country)}): ${nTracks(b.count)}`, `Record national (${countryName(b.country)}) : ${nTracks(b.count)}`)],
    exwr: (b) => [tr(`Former world record holder: ${nTracks(b.count)}`, `Ancien détenteur du record du monde : ${nTracks(b.count)}`)],
    totw: (b) => [tr(`Track of the Week winner${times(b.count)}`, `Vainqueur du circuit de la semaine${times(b.count)}`)],
    boc: (b) => [tr(`Battle of Countries winner${times(b.count)}`, `Vainqueur de la bataille des pays${times(b.count)}`)],
    progress: (b) => [tr(`Biggest Progress winner${times(b.count)}`, `Vainqueur de la plus grosse progression${times(b.count)}`)],
    booster: () => [tr('Boosts the MK8DX Times Discord server', 'Booste le serveur Discord MK8DX Times')],
    supporter: () => [tr('Supports MK8DX Times: thank you!', 'Soutient MK8DX Times : merci !')],
  };
  // Hover details of a badge: one row per record / contest won ("#2 · Rainbow Road 150cc" + its date), newest first;
  // for the Discord badges, "Booster since" + the date
  const CONTEST_NAMES = {
    totw: tr('Track of the Week', 'Circuit de la semaine'),
    boc: tr('Battle of Countries', 'Bataille des pays'),
    progress: tr('Biggest Progress', 'Plus grosse progression'),
    booster: tr('Booster since', 'Booster depuis'),
    supporter: tr('Supporter since', 'Supporter depuis'),
  };
  const MAX_DETAILS = 12;
  function badgeDetails(b) {
    // MKC: its teams ("[TAG] Team name" + 150cc / 200cc)
    if (b.teams) return b.teams.map((t) => ({ what: [t.tag ? `[${t.tag}]` : '', t.text].filter(Boolean).join(' '), when: (t.modes || []).join(' · ') }));
    const list = (b.details || []).slice().reverse(); // newest first
    const lines = list.slice(0, MAX_DETAILS).map((d) => ({
      what: [d.n ? `#${d.n}` : '', d.track_id ? `${trackName(d.track_id)}${d.cc ? ` ${d.cc}cc` : ''}` : ''].filter(Boolean).join(' · ')
        || CONTEST_NAMES[b.id] || b.name,
      when: d.at ? shortDate(d.at) : '',
    }));
    if (list.length > MAX_DETAILS) lines.push({ what: tr(`+ ${list.length - MAX_DETAILS} more`, `+ ${list.length - MAX_DETAILS} autres`), when: '' });
    return lines;
  }
  // Colours of the combo counter, like the podium: bronze at ×2, silver around ×6, gold from ×10.
  // Each metal: 4 stops of the letters (top gloss → bottom) + its outline; blended between the two nearest metals.
  const METALS = [
    ['#ffe3c8', '#f0a066', '#b45a22', '#d98a4e', '#2b1104'], // bronze
    ['#ffffff', '#e3e8ef', '#9ba6b5', '#c9d0da', '#1b222c'], // silver
    ['#fffbe0', '#ffe45c', '#ff9a00', '#ffb13b', '#2a1600'], // gold
  ];
  const mix = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
    .toString(16).padStart(2, '0')).join('')}`;
  function comboColors(count) {
    const t = Math.min(1, Math.max(0, (count - 2) / 8)) * (METALS.length - 1); // ×2 → 0 (bronze), ×10 and more → 2 (gold)
    const i = Math.min(Math.floor(t), METALS.length - 2);
    const c = METALS[i].map((x, k) => mix(x, METALS[i + 1][k], t - i));
    return `--c1:${c[0]};--c2:${c[1]};--c3:${c[2]};--c4:${c[3]};--co:${c[4]}`;
  }
  // A badge: its tag and its count (×2, ×3...), as a link when it has one. Hover (or tap): a bubble with its title and
  // details (tracks, contests, dates, MKCentral teams).
  function badge(b) {
    const [title = b.name] = BADGE_TITLES[b.id] ? BADGE_TITLES[b.id](b) : [];
    const link = (href, cls, tip, inner) => {
      const [head, ...rows] = tip;
      const bubble = `<span class="badge-tip" role="tooltip"><b>${esc(head)}</b>${rows.map((r) => `<span class="badge-tip-row"><span>${esc(r.what)}</span>${
        r.when ? `<time>${esc(r.when)}</time>` : ''}</span>`).join('')}</span>`;
      const aria = [head, ...rows.map((r) => [r.what, r.when].filter(Boolean).join(', '))].join(' – ');
      return href
        ? `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(aria)}">${inner}${bubble}</a>`
        : `<span class="${cls}" tabindex="0" aria-label="${esc(aria)}">${inner}${bubble}</span>`;
    };
    const tag = `<span class="badge-tag" style="--badge-c:${/^#[0-9a-f]{3,8}$/i.test(b.color || '') ? b.color : 'var(--text)'}" aria-label="${esc(b.name)}"><span>${esc(b.tag)}</span></span>`;
    // No text after the tag: the MKC name, the country / region of RR / NR are in the bubble (and the country / region
    // under the player's name)
    // Count (×2, ×3...): a game-like combo counter stuck to the tag (gloss + outline layer drawn from data-n in CSS)
    const combo = b.count > 1 ? `<span class="badge-combo" style="${comboColors(b.count)}" data-n="×${b.count}" aria-label="×${b.count}"><span aria-hidden="true">×${b.count}</span></span>` : '';
    return `<span class="badge" data-badge="${esc(b.id)}">${link(b.url, 'badge-main', [title, ...badgeDetails(b)], `${tag}${combo}`)}</span>`;
  }
  const badgesRow = (list) => (list && list.length ? `<div class="badges">${list.map(badge).join('')}</div>` : '');

  // Choice of the game whose times are shown, with the player's number of times in each: only the open games
  const gameTabs = (p, cc, counts) => (GAMES.length < 2 ? '' : `<nav class="seg game-seg" aria-label="${tr('Game', 'Jeu')}">${GAMES.map((g) => {
    const n = counts[g.id] || 0;
    return `<a href="${urlInGame(g).player(p.name, cc)}" class="${g === GAME ? 'on' : ''}"${g === GAME ? ' aria-current="page"' : ''} title="${tr(`${num(n)} time${n === 1 ? '' : 's'}`, `${num(n)} temps`)}"><span class="seg-long">${esc(g.name)}</span><span class="seg-short">${esc(g.short)}</span> <span class="seg-n">${num(n)}</span></a>`;
  }).join('')}</nav>`);

  function player(route, { player: p, records, history = [], badges = [], gameTimes = {} }) {
    const { cc } = route;
    const list = records.filter((r) => r.cc === cc);
    const pts = list.reduce((a, r) => a + r.points, 0);
    const wrs = list.filter((r) => r.world_rank === 1).length;
    const allWrs = records.filter((r) => r.world_rank === 1).length;
    return {
      title: tr(`${p.name} – ${GAME.name} ${cc}cc Times & Records${suffix}`, `${p.name} – Temps et records ${GAME.name} en ${cc}cc${suffix}`),
      description: tr(`${p.name} (${countryName(p.country)}) on the ${GAME.name} time trial leaderboard: ${list.length} track${list.length === 1 ? '' : 's'} in ${cc}cc, ${wrs} record${wrs === 1 ? '' : 's'}, ${num(pts)} points.`,
        `${p.name} (${countryName(p.country)}) au classement contre-la-montre de ${GAME.name} : ${list.length} circuit${list.length > 1 ? 's' : ''} en ${cc}cc, ${wrs} record${wrs > 1 ? 's' : ''}, ${num(pts)} points.`),
      crumbs: [crumb(tr('Players', 'Joueurs'), url.players(cc)), crumb(p.name, url.player(p.name, cc))],
      jsonLd: [{
        '@context': 'https://schema.org', '@type': 'ProfilePage', dateCreated: `${p.created_at.replace(' ', 'T')}Z`,
        mainEntity: {
          '@type': 'Person', name: p.name, nationality: { '@type': 'Country', name: countryName(p.country) },
          description: tr(`${GAME.name} time trial player – ${allWrs} record${allWrs === 1 ? '' : 's'}`, `Joueur contre-la-montre ${GAME.name} – ${allWrs} record${allWrs > 1 ? 's' : ''}`),
        },
      }],
      html: `
  <div class="page-head"><div class="profile-head">
      ${p.avatar ? `<img class="avatar avatar-img" src="${esc(p.avatar)}" alt="${esc(p.name)}" width="64" height="64" data-player="${p.id}">` : `<div class="avatar" aria-hidden="true">${esc(p.name[0].toUpperCase())}</div>`}
      <div><h1>${esc(p.name)}</h1><p>${flag(p.country)}${esc(countryName(p.country))} · ${esc(regionName(p.region))}</p>${badgesRow(badges)}</div>
    </div>${ccToggle(cc, (c) => url.player(p.name, c))}</div>
  ${gameTabs(p, cc, gameTimes)}
  <div class="stats" style="grid-template-columns:repeat(3,1fr);margin-bottom:20px">
    <div class="card stat"><b>${num(pts)}</b><span>${tr(`${cc}cc points`, `points en ${cc}cc`)}</span></div>
    <div class="card stat"><b>${list.length}/${N_TRACKS}</b><span>${tr('tracks played', 'circuits joués')}</span></div>
    <div class="card stat"><b>${wrs}</b><span>records</span></div>
  </div>
  ${list.length > 1 ? `<div class="table-tools"><input type="search" class="table-filter" data-filter placeholder="${tr('Find a track…', 'Chercher un circuit…')}" aria-label="${tr('Find a track', 'Chercher un circuit')}"><span class="muted small table-count" aria-live="polite"></span></div>` : ''}
  ${list.length ? `<div class="card table-wrap"><table data-sort>
    <thead><tr><th>${tr('Track', 'Circuit')}</th><th class="hide-sm nosort">Combo</th><th class="num">${tr('Time', 'Temps')}</th><th class="num">${tr('Rank', 'Rang')}</th><th class="num hide-sm">${tr('Gap to record', 'Écart au record')}</th><th class="num">Points</th><th class="nosort">${tr('Proof', 'Preuve')}</th></tr></thead>
    <tbody>${list.map((r) => `<tr>
      <td><a class="player-link" href="${url.track(r.track_id, cc)}">${esc(trackById[r.track_id]?.name)}</a></td>
      <td class="hide-sm">${comboCell(r)}</td>
      <td class="num time">${fmt(r.time_ms)}</td>
      <td class="num" data-v="${r.world_rank}">${r.world_rank === 1 ? '<span class="pill pill-wr">🏆 Record</span>' : `${r.world_rank}/${r.total}`}</td>
      <td class="num gap hide-sm" data-v="${r.time_ms - r.wr_ms}">${gap(r.time_ms, r.wr_ms) || '—'}</td>
      <td class="num">${num(r.points)}</td>
      <td class="proof-cell">${proofCell(r)}${shareBtn(r)}</td></tr>`).join('')}</tbody></table></div>`
  : empty(tr(`No ${cc}cc times`, `Aucun temps en ${cc}cc`), tr('This player has no approved time in this class yet.', 'Ce joueur n’a pas encore de temps validé dans cette cylindrée.'))}
  ${progression(p, list, history.filter((h) => h.cc === cc), cc)}`,
    };
  }

  // Personal progression: tracks where the player improved their time at least once
  function progression(p, list, history, cc) {
    const byTrack = {};
    history.forEach((h) => { (byTrack[h.track_id] = byTrack[h.track_id] || []).push(h); });
    // Personal bests only (each time that beat the previous best)
    const pbs = (id) => { const st = []; (byTrack[id] || []).forEach((h) => { if (!st.length || h.time_ms < st[st.length - 1].time_ms) st.push(h); }); return st; };
    const tracksWithProgress = list.map((r) => r.track_id).filter((id) => pbs(id).length >= 2);
    if (!tracksWithProgress.length) return '';
    return `<h2 class="section-title">${tr(`${esc(p.name)}'s progression`, `Progression de ${esc(p.name)}`)}</h2>
  <div class="progress-list">${tracksWithProgress.map((id, i) => {
      const steps = pbs(id);
      const gain = steps[0].time_ms - steps[steps.length - 1].time_ms;
      const t = trackById[id];
      return `<details class="card progress"${i === 0 ? ' open' : ''}><summary>${t ? trackImage(t, 'tp-thumb') : ''}<span class="progress-name">${esc(t?.name || id)}</span>
        <span class="muted small">${tr(`${steps.length} personal best${steps.length > 1 ? 's' : ''}`, `${steps.length} record${steps.length > 1 ? 's' : ''} perso`)}</span><span class="gap">${gain ? `−${secs(gain)}` : ''}</span></summary>
        ${progressChart(steps, tr(`${p.name}'s personal bests on ${t?.name || id} ${cc}cc`, `Records personnels de ${p.name} sur ${t?.name || id} ${cc}cc`))}
        <div class="table-wrap"><table><tbody>${steps.slice().reverse().map((h, j, arr) => `<tr><td class="muted">${shortDate(h.date)}</td>
          <td class="num time">${fmt(h.time_ms)}</td><td class="num gap">${j < arr.length - 1 ? `−${secs(arr[j + 1].time_ms - h.time_ms)}` : tr('First time', 'Premier temps')}</td></tr>`).join('')}</tbody></table></div>
      </details>`;
    }).join('')}</div>`;
  }


  return { times, nTracks, BADGE_TITLES, CONTEST_NAMES, MAX_DETAILS, badgeDetails, badge, badgesRow, player, progression };
}
