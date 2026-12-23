// Leaderboards: all tracks, one track, players, countries, regions
import { CUP_COLORS, esc, fmt, gap, REGION_ICONS } from '../core.js';

export default function leaderboardPages(ctx) {
  const { GAME, CCS, trackRange, N_TRACKS, CUPS, TRACKS, tr, suffix, crumb, url, ccToggle, searchName, trackImage, flag, trackById, countryName, L,
    countryOptions, regionSelect, rank, playerLink, shareBtn, ordinal, comboCell, num, proofCell, empty,
    progressChart, shortDate, secs, ago, hasCombo, PART_KINDS, ONE_KART, VEHICLE, partIcon, partById, h, regionName, recordsPill,
    countryByCode, splitsLine, bestLapsOf, proofPlayer, proofHref, embedOf, splitsOf, splitsTable } = ctx;
  const dlc = tr(GAME.dlc, GAME.dlcFr); // "Booster Course Pass", "DLC Pass" (none in Mario Kart World, 7, DS and Wii)
  const HOST = (() => { try { return new URL(L.siteUrl).hostname; } catch { return ''; } })();

  function tracks(route, { records }) {
    const { cc } = route;
    const wr = Object.fromEntries(records.map((r) => [r.track_id, r]));
    const byCup = CUPS.map((cup, i) => ({ cup, i, list: TRACKS.filter((t) => t.cupIndex === i) }));
    return {
      title: tr(`${GAME.name} ${cc}cc World Records – All ${N_TRACKS} Tracks${suffix}`, `Records du monde ${GAME.name} en ${cc}cc – Les ${N_TRACKS} circuits${suffix}`),
      description: tr(`Current ${cc}cc time trial record on every ${GAME.name} track, ${trackRange}. Click a track for the full leaderboard.`,
        `Le record contre-la-montre actuel en ${cc}cc sur chaque circuit de ${GAME.name}, ${trackRange}. Clique sur un circuit pour voir son classement complet.`),
      crumbs: [crumb(tr('Tracks', 'Circuits'), url.tracks(cc))],
      html: `
  <div class="page-head"><div><h1>${tr(`${GAME.name} ${cc}cc world records`, `Records du monde ${GAME.name} en ${cc}cc`)}</h1><p>${tr(`The current ${cc}cc time trial record on all ${N_TRACKS} tracks${dlc ? `, base game and ${dlc}` : ''}. Click a track to see its full leaderboard.`,
    `Le record contre-la-montre actuel en ${cc}cc sur les ${N_TRACKS} circuits${dlc ? `, jeu de base et ${dlc}` : ''}. Clique sur un circuit pour voir son classement complet.`)}</p></div>
    <div class="toolbar"><input id="q" type="search" placeholder="${tr('Search a track…', 'Chercher un circuit…')}" aria-label="${tr('Search a track', 'Chercher un circuit')}">${ccToggle(cc, url.tracks)}</div></div>
  <div id="cups">${byCup.map(({ cup, i, list }) => `
    <section class="cup" data-cup>
      <h2><span style="color:${CUP_COLORS[i]}" aria-hidden="true">●</span>${esc(cup)}${list[0]?.dlc ? ` <span class="pill">${GAME.dlcPill}</span>` : ''}</h2>
      <div class="tracks">${list.map((t) => {
        const r = wr[t.id];
        return `<a class="track" href="${url.track(t.id, cc)}" style="--c:${CUP_COLORS[i]}" data-name="${searchName(t)}">
          ${trackImage(t)}
          <span class="track-body">
            <span class="track-name">${esc(t.name)}</span>
            <span class="track-wr">${r ? `<span>${flag(r.country)}${esc(r.name)}</span><span class="time">${fmt(r.time_ms)}</span>` : `<span>${tr('No time yet', 'Aucun temps')}</span>`}</span>
            ${r ? `<span class="track-date">${ago(r.created_at)}</span>` : ''}
          </span>
        </a>`;
      }).join('')}</div>
    </section>`).join('')}</div>`,
    };
  }

  function track(route, { rows, history }) {
    const t = trackById[route.id];
    const { cc, country, region } = route;
    const filtered = Boolean(country || region);
    const top = rows.slice(0, 3);
    const wr = rows[0];
    const other = CCS.find((c) => c !== cc); // the other engine class, if the game has one
    const bestLaps = bestLapsOf(rows);
    // Video of the record, played on the page (click to play)
    const wrVideo = wr && !filtered ? proofPlayer(proofHref(wr), HOST) : '';
    const intro = wr && !filtered
      ? tr(`Current ${cc}cc record: <b>${fmt(wr.time_ms)}</b> by ${flag(wr.country)}<b>${esc(wr.name)}</b>. ${rows.length} player${rows.length > 1 ? 's' : ''} ranked.`,
        `Record actuel en ${cc}cc : <b>${fmt(wr.time_ms)}</b> par ${flag(wr.country)}<b>${esc(wr.name)}</b>. ${rows.length} joueur${rows.length > 1 ? 's' : ''} classé${rows.length > 1 ? 's' : ''}.`)
      : `${esc(t.cup)}${dlc ? ` · ${t.dlc ? dlc : tr('Base game', 'Jeu de base')}` : ''}`;
    return {
      title: tr(`${t.name} ${cc}cc World Record – ${GAME.name}${suffix}`, `Record du monde ${t.name} ${cc}cc – ${GAME.name}${suffix}`),
      description: wr
        ? tr(`${t.name} ${cc}cc record in ${GAME.name}: ${fmt(wr.time_ms)} by ${wr.name} (${countryName(wr.country)}). Full time trial leaderboard with ${rows.length} ranked player${rows.length > 1 ? 's' : ''} and video proofs.`,
          `Record de ${t.name} en ${cc}cc dans ${GAME.name} : ${fmt(wr.time_ms)} par ${wr.name} (${countryName(wr.country)}). Classement contre-la-montre complet avec ${rows.length} joueur${rows.length > 1 ? 's' : ''} classé${rows.length > 1 ? 's' : ''} et preuves vidéo.`)
        : tr(`${t.name} ${cc}cc time trial leaderboard for ${GAME.name} (${t.cup}). No time yet: submit yours and set the first record!`,
          `Classement contre-la-montre ${t.name} ${cc}cc de ${GAME.name} (${t.cup}). Aucun temps pour l’instant : envoie le tien et établis le premier record !`),
      crumbs: [crumb(tr('Tracks', 'Circuits'), url.tracks(cc)), crumb(`${t.name} ${cc}cc`, url.track(t.id, cc))],
      jsonLd: rows.length ? [{
        '@context': 'https://schema.org', '@type': 'ItemList', name: tr(`${t.name} ${cc}cc leaderboard – ${GAME.name}`, `Classement ${t.name} ${cc}cc – ${GAME.name}`),
        numberOfItems: rows.length,
        itemListElement: rows.slice(0, 10).map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: `${r.name} – ${fmt(r.time_ms)}`, url: `${L.siteUrl}${url.player(r.name, cc)}` })),
      }] : [],
      html: `
  <div class="page-head"><div><p class="crumbs"><a class="player-link" href="${url.tracks(cc)}">← ${tr('Tracks', 'Circuits')}</a> · ${GAME.name} · ${esc(t.cup)}</p>
      <h1>${esc(t.name)} <span class="h1-cc">${cc}cc</span></h1><p>${intro}</p></div>
    <div class="toolbar"><select id="country" aria-label="${tr('Country', 'Pays')}">${countryOptions(country)}</select>${regionSelect(region)}${ccToggle(cc, (c) => url.track(t.id, c, { country, region }))}</div></div>
  ${rows.length >= 3 ? `<div class="podium">${[1, 0, 2].map((i) => `<div class="card ${i === 0 ? 'p1' : ''}">
      ${rank(i + 1)}<div class="name">${flag(top[i].country)}${playerLink(top[i].player_id, top[i].name, cc)}</div>
      <div class="time">${fmt(top[i].time_ms)}</div><div class="gap">${gap(top[i].time_ms, top[0].time_ms) || tr('Record', 'Record')}${shareBtn(top[i])}</div>
      <div class="podium-date">${ago(top[i].created_at)}</div></div>`).join('')}</div>` : ''}
  ${rows.length > 1 ? `<div class="table-tools"><input type="search" class="table-filter" data-filter placeholder="${tr('Find a player…', 'Chercher un joueur…')}" aria-label="${tr('Find a player…', 'Chercher un joueur…')}">
    <select data-has aria-label="${tr('Show', 'Afficher')}"><option value="">${tr('All times', 'Tous les temps')}</option><option value="video">${tr('With a video', 'Avec une vidéo')}</option><option value="splits">${tr('With lap splits', 'Avec temps au tour')}</option><option value="combo">${tr('With a combo', 'Avec un combo')}</option></select>
    <span class="muted small table-count" aria-live="polite"></span></div>` : ''}
  ${rows.length ? `<div class="card table-wrap"><table data-sort>
    <thead><tr><th>#</th><th>${tr('Player', 'Joueur')}</th><th class="hide-sm nosort">Combo</th><th class="num">${tr('Time', 'Temps')}</th><th class="num hide-sm">${tr('Gap', 'Écart')}</th><th class="num">Points</th><th>Date</th><th class="nosort">${tr('Proof', 'Preuve')}</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr data-has="${[embedOf(proofHref(r)) ? 'video' : '', splitsOf(r) ? 'splits' : '', hasCombo(r) ? 'combo' : ''].join(' ').trim()}">
      <td data-v="${filtered ? i + 1 : r.world_rank}">${rank(filtered ? i + 1 : r.world_rank)}</td>
      <td>${flag(r.country)}${playerLink(r.player_id, r.name, cc)}${filtered ? ` <span class="pill">${tr(`${ordinal(r.world_rank)} worldwide`, `${ordinal(r.world_rank)} mondial`)}</span>` : ''}</td>
      <td class="hide-sm">${comboCell(r)}</td>
      <td class="num time">${fmt(r.time_ms)}${splitsLine(r, bestLaps)}</td>
      <td class="num gap hide-sm" data-v="${r.time_ms - rows[0].time_ms}">${gap(r.time_ms, rows[0].time_ms)}</td>
      <td class="num">${num(r.points)}</td>
      <td class="date-cell">${ago(r.created_at)}</td>
      <td class="proof-cell">${proofCell(r)}${shareBtn(r)}</td></tr>`).join('')}</tbody></table></div>`
  : empty(tr('No approved times', 'Aucun temps validé'), tr(`No ${cc}cc time yet${filtered ? ' for this filter' : ''}. <a href="${url.submit(t.id, '', '', cc)}">Submit yours!</a>`,
    `Aucun temps en ${cc}cc pour l’instant${filtered ? ' avec ce filtre' : ''}. <a href="${url.submit(t.id, '', '', cc)}">Envoie le tien !</a>`))}
  ${wrVideo ? `<section class="wr-video card card-pad section-gap"><div class="wr-video-media">${wrVideo}</div>
    <div class="wr-video-side"><h2>${tr('Watch the record', 'Regarder le record')}</h2>
      <p class="wr-video-who">${flag(wr.country)}${playerLink(wr.player_id, wr.name, cc)} <b class="time">${fmt(wr.time_ms)}</b></p>
      <p class="muted small">${ago(wr.created_at)}</p>
      ${splitsOf(wr) ? splitsTable(splitsOf(wr), bestLaps) : ''}
      ${hasCombo(wr) ? `<div class="wr-video-combo">${comboCell(wr)}</div>` : ''}
      ${proofCell(wr) ? `<p>${proofCell(wr).replace(`${tr('View', 'Voir')} ▸`, tr('Details', 'Détails'))}</p>` : ''}</div></section>` : ''}
  ${!filtered ? topCombos(t, cc, rows) : ''}
  ${!filtered && history && history.length ? `<h2 class="section-title">${tr(`${esc(t.name)} ${cc}cc record history`, `Historique du record ${esc(t.name)} ${cc}cc`)}</h2>
  <div class="card card-pad history">${progressChart(history.map((h) => ({ ...h, label: h.name })), tr(`World record progression on ${t.name} ${cc}cc`, `Évolution du record du monde sur ${t.name} ${cc}cc`))}
    <div class="table-wrap"><table><thead><tr><th>Date</th><th>${tr('Player', 'Joueur')}</th><th class="num">Record</th><th class="num">${tr('Improvement', 'Amélioration')}</th></tr></thead>
    <tbody>${history.slice().reverse().map((h) => `<tr><td class="muted">${shortDate(h.date)}</td>
      <td>${flag(h.country)}${playerLink(h.player_id, h.name, cc)}</td><td class="num time">${fmt(h.time_ms)}</td>
      <td class="num gap">${h.improvement ? `−${secs(h.improvement)}` : tr('First record', 'Premier record')}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
  <p class="see-also">${tr('See also', 'Voir aussi')} : ${other ? `<a href="${url.track(t.id, other)}">${tr(`${esc(t.name)} ${other}cc leaderboard`, `classement ${esc(t.name)} ${other}cc`)}</a> · ` : ''}<a href="${url.tracks(cc)}">${tr(`all ${cc}cc track records`, `tous les records en ${cc}cc`)}</a></p>`,
    };
  }

  // Combos used by the fastest players of a track (full combos, then the most used part of each kind)
  // Most used part of each kind among the top 10 times of the track
  function topCombos(t, cc, rows) {
    const top = rows.slice(0, 10).filter(hasCombo);
    if (!top.length) return '';
    const count = (k) => { const c = {}; top.forEach((r) => { if (r[k]) c[r[k]] = (c[r[k]] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]; };
    const MOST = { character: 'Personnage le plus utilisé', body: ONE_KART ? `${VEHICLE[0].toUpperCase()}${VEHICLE.slice(1)} le plus utilisé` : 'Carrosserie la plus utilisée', tires: 'Roues les plus utilisées', glider: 'Aile la plus utilisée' };
    return `<h2 class="section-title">${tr(`Best combo for ${esc(t.name)} ${cc}cc`, `Meilleur combo sur ${esc(t.name)} ${cc}cc`)} <span class="muted small">${tr('(top 10)', '(top 10)')}</span> <a class="section-link" href="${h(cc === 200 ? '/combos?cc=200' : '/combos')}">${tr('All tracks →', 'Tous les circuits →')}</a></h2>
  <div class="combo-grid">${PART_KINDS.map(([k, label]) => { const best = count(k); return best ? `<div class="card combo-stat">${partIcon(best[0], 'part part-lg')}
      <span><span class="muted small">${tr(`Most used ${label.toLowerCase()}`, MOST[k])}</span><b>${esc(partById[best[0]]?.name)}</b><span class="muted small">${tr(`${best[1]} of ${top.length} player${top.length > 1 ? 's' : ''} in the top 10`, `${best[1]} joueur${best[1] > 1 ? 's' : ''} sur ${top.length} du top 10`)}</span></span></div>` : ''; }).join('')}</div>`;
  }

  function players(route, { rows }) {
    const { cc, country, region } = route;
    return {
      title: tr(`${GAME.name} ${cc}cc Player Rankings${suffix}`, `Classement des joueurs ${GAME.name} en ${cc}cc${suffix}`),
      description: tr(`Best ${GAME.name} time trial players in ${cc}cc, ranked by points over all ${N_TRACKS} tracks: records held, tracks played and total points.`,
        `Les meilleurs joueurs contre-la-montre de ${GAME.name} en ${cc}cc, classés par points sur les ${N_TRACKS} circuits : records, circuits joués et total de points.`),
      crumbs: [crumb(tr('Players', 'Joueurs'), url.players(cc))],
      html: `
  <div class="page-head"><div><h1>${tr(`${GAME.name} ${cc}cc player rankings`, `Classement des joueurs ${GAME.name} en ${cc}cc`)}</h1><p>${tr(`The best ${GAME.name} time trial players, ranked by points on all tracks (1,000 points per record).`, `Les meilleurs joueurs contre-la-montre de ${GAME.name}, classés par points sur tous les circuits (1 000 points par record).`)} <a class="player-link" href="${h('/points')}">${tr('How points work', 'Comment marchent les points')}</a></p></div>
    <div class="toolbar"><select id="country" aria-label="${tr('Country', 'Pays')}">${countryOptions(country)}</select>${regionSelect(region)}${ccToggle(cc, (c) => url.players(c, { country, region }))}</div></div>
  ${rows.length > 1 ? `<div class="table-tools"><input type="search" class="table-filter" data-filter placeholder="${tr('Find a player…', 'Chercher un joueur…')}" aria-label="${tr('Find a player…', 'Chercher un joueur…')}"><span class="muted small table-count" aria-live="polite"></span></div>` : ''}
  ${rows.length ? `<div class="card table-wrap"><table data-sort>
    <thead><tr><th>#</th><th>${tr('Player', 'Joueur')}</th><th class="hide-sm">${tr('Region', 'Région')}</th><th class="num">${tr('Tracks', 'Circuits')}</th><th class="num">Records</th><th class="num">Points</th><th class="hide-sm">${tr('Last time', 'Dernier temps')}</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr>
      <td>${rank(i + 1)}</td>
      <td>${flag(r.country)}${playerLink(r.player_id, r.name, cc)}</td>
      <td class="hide-sm muted">${esc(regionName(r.region))}</td>
      <td class="num">${r.tracks}/${N_TRACKS}</td>
      <td class="num">${recordsPill(r.records)}</td>
      <td class="num time">${num(r.points)}</td>
      <td class="hide-sm date-cell">${ago(r.last_at)}</td></tr>`).join('')}</tbody></table></div>`
  : empty(tr('No ranked players', 'Aucun joueur classé'), tr('No approved times for this filter.', 'Aucun temps validé avec ce filtre.'))}`,
    };
  }

  function countries(route, { rows }) {
    const { cc } = route;
    return {
      title: tr(`${GAME.name} ${cc}cc Country Rankings${suffix}`, `Classement des pays ${GAME.name} en ${cc}cc${suffix}`),
      description: tr(`Which country has the best ${GAME.name} time trial players? ${cc}cc ranking by country: players, records and total points.`,
        `Quel pays a les meilleurs joueurs contre-la-montre de ${GAME.name} ? Classement par pays en ${cc}cc : joueurs, records et total de points.`),
      crumbs: [crumb(tr('Countries', 'Pays'), url.countries(cc))],
      html: `
  <div class="page-head"><div><h1>${tr(`${GAME.name} ${cc}cc country rankings`, `Classement des pays ${GAME.name} en ${cc}cc`)}</h1><p>${tr(`Which country has the fastest ${GAME.name} players? Sum of the points of every player from each country.`, `Quel pays a les joueurs de ${GAME.name} les plus rapides ? Somme des points de tous les joueurs de chaque pays.`)}</p></div>${ccToggle(cc, url.countries)}</div>
  ${rows.length > 1 ? `<div class="table-tools"><input type="search" class="table-filter" data-filter placeholder="${tr('Find a country…', 'Chercher un pays…')}" aria-label="${tr('Find a country…', 'Chercher un pays…')}"><span class="muted small table-count" aria-live="polite"></span></div>` : ''}
  ${rows.length ? `<div class="card table-wrap"><table data-sort>
    <thead><tr><th>#</th><th>${tr('Country', 'Pays')}</th><th class="hide-sm">${tr('Region', 'Région')}</th><th class="num">${tr('Players', 'Joueurs')}</th><th class="num">Records</th><th class="hide-sm">${tr('Top player', 'Meilleur joueur')}</th><th class="num">Points</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr>
      <td>${rank(i + 1)}</td>
      <td><a class="player-link" href="${url.players(cc, { country: r.country })}">${flag(r.country)}${esc(countryName(r.country))}</a></td>
      <td class="hide-sm muted">${esc(regionName(countryByCode[r.country]?.region))}</td>
      <td class="num">${r.players}</td>
      <td class="num">${recordsPill(r.records)}</td>
      <td class="hide-sm">${esc(r.top_player)}</td>
      <td class="num time">${num(r.points)}</td></tr>`).join('')}</tbody></table></div>`
  : empty(tr('No ranked countries', 'Aucun pays classé'), tr('No approved times yet.', 'Aucun temps validé pour l’instant.'))}`,
    };
  }

  function regions(route, { rows }) {
    const { cc } = route;
    return {
      title: tr(`${GAME.name} ${cc}cc Rankings by Region${suffix}`, `Classement par région ${GAME.name} en ${cc}cc${suffix}`),
      description: tr(`Europe vs North America vs Asia and the rest of the world: ${GAME.name} ${cc}cc time trial ranking by region.`,
        `Europe contre Amérique du Nord, Asie et reste du monde : classement contre-la-montre ${GAME.name} en ${cc}cc par région.`),
      crumbs: [crumb(tr('Regions', 'Régions'), url.regions(cc))],
      html: `
  <div class="page-head"><div><h1>${tr(`${GAME.name} ${cc}cc region rankings`, `Classement par région ${GAME.name} en ${cc}cc`)}</h1><p>${tr('Europe vs the Americas vs the rest of the world: sum of the points of every player from each region.', 'Europe contre Amériques et reste du monde : somme des points de tous les joueurs de chaque région.')}</p></div>${ccToggle(cc, url.regions)}</div>
  ${rows.length ? `<div class="card table-wrap"><table data-sort>
    <thead><tr><th>#</th><th>${tr('Region', 'Région')}</th><th class="num">${tr('Countries', 'Pays')}</th><th class="num">${tr('Players', 'Joueurs')}</th><th class="num">Records</th><th class="hide-sm">${tr('Top player', 'Meilleur joueur')}</th><th class="num">Points</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr>
      <td>${rank(i + 1)}</td>
      <td><a class="player-link" href="${url.players(cc, { region: r.region })}"><span class="region-icon" aria-hidden="true">${REGION_ICONS[r.region] || '🌐'}</span>${esc(regionName(r.region))}</a></td>
      <td class="num">${r.countries}</td>
      <td class="num">${r.players}</td>
      <td class="num">${recordsPill(r.records)}</td>
      <td class="hide-sm">${flag(r.top_country)}${esc(r.top_player)}</td>
      <td class="num time">${num(r.points)}</td></tr>`).join('')}</tbody></table></div>`
  : empty(tr('No ranked regions', 'Aucune région classée'), tr('No approved times yet.', 'Aucun temps validé pour l’instant.'))}`,
    };
  }

  return { tracks, track, topCombos, players, countries, regions };
}
