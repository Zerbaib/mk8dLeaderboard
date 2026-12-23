// Combos page: the characters, bodies, tires, gliders and full combos used the most on the whole site
import { esc } from '../core.js';

export default function comboPages(ctx) {
  const { GAME, N_TRACKS, tr, suffix, crumb, h, ccToggle, PART_KINDS, ONE_KART, VEHICLE, partIcon, partById, num, empty, plural } = ctx;

  const SCOPES = [['all', tr('All times', 'Tous les temps')], ['top10', tr('Top 10 times', 'Temps du top 10')], ['wr', tr('Records', 'Records')]];
  const link = (route, change) => {
    const q = new URLSearchParams();
    const cc = change.cc ?? route.cc; const scope = change.scope ?? route.scope;
    if (cc === 200) q.set('cc', '200');
    if (scope !== 'all') q.set('scope', scope);
    const s = q.toString();
    return h(`/combos${s ? `?${s}` : ''}`);
  };
  const pct = (n, total) => (total ? Math.round((100 * n) / total) : 0);
  const KIND_TITLE = {
    character: tr('Characters', 'Personnages'), body: ONE_KART ? `${VEHICLE[0].toUpperCase()}${VEHICLE.slice(1)}s` : tr('Bodies', 'Carrosseries'), tires: tr('Tires', 'Roues'), glider: tr('Gliders', 'Ailes'),
  };

  // One kind of part: a bar per part, as a share of the times with a combo
  function partList(kind, list, total) {
    if (!list.length) return '';
    const max = list[0].count;
    return `<section class="card card-pad cs-kind"><h2>${KIND_TITLE[kind]}</h2><ol class="cs-bars">${list.map((p) => `<li>
      ${partIcon(p.key)}<span class="cs-name">${esc(partById[p.key]?.name || p.key)}</span>
      <span class="cs-bar" aria-hidden="true"><span style="--w:${Math.max(3, Math.round((100 * p.count) / max))}%"></span></span>
      <span class="cs-val" title="${tr(`${p.count} times · ${p.players} players · ${p.records} records`, `${p.count} temps · ${p.players} joueurs · ${p.records} records`)}"><b>${pct(p.count, total)}%</b><span class="muted small">${num(p.count)}</span></span>
    </li>`).join('')}</ol></section>`;
  }

  function combos(route, data) {
    const { cc, scope } = route;
    const s = data.stats || { withCombo: 0, parts: {}, combos: [] };
    const OF = { all: tr('of all times', 'de tous les temps'), top10: tr('of the top 10 times', 'des temps du top 10'), wr: tr('of the records', 'des records') };
    const top = s.combos[0];
    return {
      title: tr(`Best ${GAME.name} ${cc}cc combos – most used in time trials${suffix}`, `Meilleurs combos ${GAME.name} en ${cc}cc – les plus utilisés en contre-la-montre${suffix}`),
      description: tr(`The ${ONE_KART ? `characters and ${VEHICLE}s` : 'characters, karts, tires and gliders'} the fastest ${GAME.name} time trial players use in ${cc}cc, on all ${N_TRACKS} tracks${top ? `: ${partById[top.character]?.name} on ${partById[top.body]?.name} is the most used combo` : ''}.`,
        `Les ${ONE_KART ? `personnages et ${VEHICLE}s` : 'personnages, karts, roues et ailes'} utilisés par les meilleurs joueurs contre-la-montre de ${GAME.name} en ${cc}cc, sur les ${N_TRACKS} circuits${top ? ` : ${partById[top.character]?.name} sur ${partById[top.body]?.name} est le combo le plus utilisé` : ''}.`),
      crumbs: [crumb('Combos', h('/combos'))],
      noindex: scope !== 'all',
      html: `
  <div class="page-head"><div><h1>${tr(`Most used ${cc}cc combos`, `Combos les plus utilisés en ${cc}cc`)}</h1>
    <p>${tr(`Which ${ONE_KART ? `character and ${VEHICLE}` : 'character, kart, tires and glider'} do the fastest players pick? Each player’s best time on each track counts once, when it was sent with its combo.`,
      `${ONE_KART ? `Quel personnage et quel ${VEHICLE}` : 'Quel personnage, kart, roues et aile'} choisissent les joueurs les plus rapides ? Le meilleur temps de chaque joueur sur chaque circuit compte une fois, quand il a été envoyé avec son combo.`)}</p></div>
    <div class="toolbar">${ccToggle(cc, (c) => link(route, { cc: c }))}</div></div>
  <div class="chips">${SCOPES.map(([k, label]) => `<a class="chip ${scope === k ? 'on' : ''}" href="${link(route, { scope: k })}"${scope === k ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</div>
  ${s.withCombo ? `
  <div class="stats cs-stats">
    <div class="card stat"><b>${num(s.withCombo)}</b><span>${tr(`times with a combo (${pct(s.withCombo, s.total)}% ${OF[scope]})`, `temps avec un combo (${pct(s.withCombo, s.total)} % ${OF[scope]})`)}</span></div>
    <div class="card stat"><b>${num(s.players)}</b><span>${plural(s.players, tr('player', 'joueur'), tr('players', 'joueurs'))}</span></div>
    <div class="card stat"><b>${num(s.distinct)}</b><span>${tr('different combos', 'combos différents')}</span></div>
  </div>
  <h2 class="section-title">${tr('Most used full combos', 'Combos complets les plus utilisés')}</h2>
  <div class="card table-wrap"><table class="cs-combos" data-sort>
    <thead><tr><th>#</th><th class="nosort">Combo</th><th class="hide-sm nosort"></th><th class="num">${tr('Times', 'Temps')}</th><th class="num">%</th><th class="num hide-sm">${tr('Players', 'Joueurs')}</th><th class="num">Records</th><th class="num hide-sm">${tr('Avg. points', 'Points moy.')}</th></tr></thead>
    <tbody>${s.combos.map((c, i) => `<tr>
      <td data-v="${i + 1}">${i + 1}</td>
      <td><span class="combo">${PART_KINDS.map(([k]) => partIcon(c[k])).join('')}</span></td>
      <td class="hide-sm cs-combo-name">${PART_KINDS.map(([k]) => esc(partById[c[k]]?.name || '')).join(' · ')}</td>
      <td class="num">${num(c.count)}</td>
      <td class="num time">${pct(c.count, s.withCombo)}%</td>
      <td class="num hide-sm">${num(c.players)}</td>
      <td class="num">${c.records ? `<span class="pill pill-wr">🏆 ${c.records}</span>` : '0'}</td>
      <td class="num hide-sm">${num(c.avg_points)}</td></tr>`).join('')}</tbody></table></div>
  <h2 class="section-title">${tr('Most used parts', 'Pièces les plus utilisées')}</h2>
  <div class="cs-grid">${PART_KINDS.map(([k]) => partList(k, s.parts[k] || [], s.withCombo)).join('')}</div>
  <p class="muted small">${tr('Percentages: share of the times sent with a combo. The combo is optional when sending a time.', 'Pourcentages : part des temps envoyés avec un combo. Le combo est facultatif à l’envoi d’un temps.')}</p>`
  : empty(tr('No combo yet', 'Aucun combo pour l’instant'), tr(`No ${cc}cc time was sent with its combo yet.`, `Aucun temps en ${cc}cc n’a encore été envoyé avec son combo.`))}`,
    };
  }

  return { combos };
}
