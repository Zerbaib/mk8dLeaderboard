// Contests: list, one contest, rules
import { esc } from '../core.js';

export default function eventPages(ctx) {
  const { GAME, CCS, LOCALE, fr, url, trackById, trackName, h, tr, suffix, crumb, empty, notfound, flag, playerLink, rank, v, L,
    mail, SITE, longDate } = ctx;

  const utc = (sql) => `${new Date(`${sql.replace(' ', 'T')}Z`).toLocaleString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`;
  const EVENT_HOW = fr ? {
    track: (e) => `Fais ton meilleur temps sur <a href="${url.track(e.track_id, e.cc)}">${esc(trackById[e.track_id]?.name)} ${e.cc}cc</a> et <a href="${url.submit('', '', e.id)}">envoie-le</a> pendant le concours. Le meilleur temps validé gagne ; en cas d’égalité, le premier envoyé gagne.`,
    progress: () => `Envoie de nouveaux temps et améliore tes records : le joueur qui <b>gagne le plus de points</b>${CCS.length > 1 ? ' (150cc et 200cc confondus)' : ''} pendant le concours l’emporte. Il faut au moins un temps validé envoyé pendant le concours.`,
    invites: () => 'Invite tes amis sur notre serveur Discord avec <b>ton propre lien d’invitation</b>. Chaque joueur invité qui arrive pendant le concours, lie un compte sur le site et obtient <b>un temps validé</b> compte pour toi.',
    countries: () => 'Chaque point gagné pendant le concours par les joueurs d’un pays compte pour ce pays. Le pays qui <b>gagne le plus de points</b> l’emporte : son <b>meilleur contributeur</b> reçoit le lot et tous ses contributeurs obtiennent le rôle de champion sur Discord.',
  } : {
    track: (e) => `Set your best time on <a href="${url.track(e.track_id, e.cc)}">${esc(trackById[e.track_id]?.name)} ${e.cc}cc</a> and <a href="${url.submit('', '', e.id)}">submit it</a> during the contest. The fastest approved time wins; in case of a tie, the time submitted first wins.`,
    progress: () => `Submit new times and improve your records: the player who <b>gains the most points</b>${CCS.length > 1 ? ' (150cc and 200cc together)' : ''} during the contest wins. At least one approved time submitted during the contest is required.`,
    invites: () => 'Invite your friends to our Discord server with <b>your own invite link</b>. Each invited player who joins during the contest, links an account on the site and gets <b>an approved time</b> counts for you.',
    countries: () => 'Every point gained during the contest by the players of a country counts for that country. The country that <b>gains the most points</b> wins: its <b>top contributor</b> receives the prize and all its contributors get the champion role on Discord.',
  };
  const STATUS_LABEL = fr ? { running: '🟢 En cours', reviewing: '⏱️ Envois fermés — résultats bientôt', ended: '🏁 Terminé', cancelled: '❌ Annulé' }
    : { running: '🟢 Running', reviewing: '⏱️ Submissions closed — results soon', ended: '🏁 Ended', cancelled: '❌ Cancelled' };
  // Contest titles are stored in English; the French pages rebuild the title of a Track of the Week with the French track name
  const FR_TYPE = { track: 'Circuit de la semaine', progress: 'Plus grosse progression', invites: 'Concours d’invitations', countries: 'Bataille des pays' };
  const eventTitle = (e) => {
    if (!fr) return e.title;
    if (e.type === 'track' && trackById[e.track_id] && e.title.startsWith('Track of the Week')) return `${FR_TYPE.track} : ${trackName(e.track_id)} ${e.cc}cc`;
    return e.title === e.label && FR_TYPE[e.type] ? FR_TYPE[e.type] : e.title;
  };
  const prizeText = (e) => (fr ? String(e.prize).replace(/^€(\d+) Nintendo eShop gift card$/, 'Carte cadeau Nintendo eShop de $1 €') : e.prize);
  const eventCard = (e) => `<a class="card event-card" href="${h(`/events/${e.id}`)}">
      <span class="event-emoji" aria-hidden="true">${e.emoji}</span>
      <span class="event-body"><b>${esc(eventTitle(e))}</b>
        <span class="muted small">${STATUS_LABEL[e.status]} · ${e.status === 'running' ? `${tr('ends', 'fin le')} ${esc(utc(e.ends_at))}` : e.status === 'reviewing' ? `${tr('results', 'résultats le')} ${esc(utc(e.results_at))}` : esc(utc(e.ends_at))}</span>
        <span class="small">${tr('Prize', 'Lot')} : <b>${esc(prizeText(e))}</b>${e.winners.length ? ` · ${tr('Winner', 'Gagnant')} : <b>${esc(e.winners[0].name)}</b>` : ''}</span></span></a>`;

  function events(route, { list = [] }) {
    const live = list.filter((e) => e.status === 'running' || e.status === 'reviewing');
    const past = list.filter((e) => e.status === 'ended');
    return {
      title: tr(`${GAME.name} contests and prizes${suffix}`, `Concours ${GAME.name} avec lots${suffix}`),
      description: tr(`Free ${GAME.name} time trial contests: track of the week, biggest progress, invitations and battle of countries, with prizes.`,
        `Concours contre-la-montre ${GAME.name} gratuits : circuit de la semaine, plus grosse progression, invitations et bataille des pays, avec des lots.`),
      crumbs: [crumb(tr('Events', 'Concours'), h('/events'))],
      html: `
  <div class="page-head"><div><h1>${tr('Contests', 'Concours')}</h1><p>${tr('Free contests with prizes for the community. No purchase needed.', 'Des concours gratuits avec des lots pour la communauté. Sans obligation d’achat.')} <a class="player-link" href="${h('/events/rules')}">${tr('Official rules', 'Règlement officiel')}</a></p></div></div>
  <h2 class="section-title">${tr('Running now', 'En cours')}</h2>
  ${live.length ? `<div class="event-list">${live.map(eventCard).join('')}</div>` : empty(tr('No contest right now', 'Aucun concours en ce moment'), tr('Join our Discord to be told when the next one starts!', 'Rejoins notre Discord pour être prévenu du prochain !'))}
  ${past.length ? `<h2 class="section-title">${tr('Past contests', 'Concours passés')}</h2><div class="event-list">${past.map(eventCard).join('')}</div>` : ''}`,
    };
  }

  function event(route, { event: e }) {
    if (!e) return notfound();
    const done = e.status === 'ended';
    const medal = ['🥇', '🥈', '🥉'];
    const scoreHead = fr ? { track: 'Temps', progress: 'Points gagnés', invites: 'Joueurs invités', countries: 'Points gagnés' }[e.type]
      : { track: 'Time', progress: 'Points gained', invites: 'Invited players', countries: 'Points gained' }[e.type];
    return {
      title: tr(`${eventTitle(e)} — ${GAME.name} contest${suffix}`, `${eventTitle(e)} — Concours ${GAME.name}${suffix}`),
      description: tr(`${eventTitle(e)}: free ${GAME.name} contest, prize ${prizeText(e)}. ${e.status === 'running' ? `Ends ${utc(e.ends_at)}.` : ''}`,
        `${eventTitle(e)} : concours ${GAME.name} gratuit, lot ${prizeText(e)}. ${e.status === 'running' ? `Fin le ${utc(e.ends_at)}.` : ''}`),
      crumbs: [crumb(tr('Events', 'Concours'), h('/events')), crumb(eventTitle(e), h(`/events/${e.id}`))],
      html: `
  <div class="page-head"><div><p class="crumbs"><a class="player-link" href="${h('/events')}">← ${tr('Contests', 'Concours')}</a> · ${tr('Contest', 'Concours')} #${e.id}</p>
    <h1>${e.emoji} ${esc(eventTitle(e))}</h1><p>${STATUS_LABEL[e.status]}</p></div>
    ${e.status === 'running' && e.type !== 'invites' ? `<div class="page-actions"><a class="btn btn-primary" href="${url.submit('', '', e.id)}">${tr('Submit my time', 'Envoyer mon temps')}</a></div>` : ''}</div>
  <div class="account-grid event-info">
    <section class="card card-pad"><h2 class="card-title">${tr('How to take part', 'Comment participer')}</h2><p>${EVENT_HOW[e.type](e)}</p>
      <p class="muted small">${tr('Free, no purchase needed. You need an account on the site linked to Discord to win.', 'Gratuit, sans obligation d’achat. Il faut un compte sur le site lié à Discord pour gagner.')} <a href="${h('/events/rules')}">${tr('Official rules', 'Règlement officiel')}</a></p></section>
    <section class="card card-pad"><h2 class="card-title">${tr('Prize', 'Lot')}</h2><p class="event-prize">${esc(prizeText(e))}</p>
      <p class="muted small">${e.type === 'countries' ? tr('For the top contributor of the winning country.', 'Pour le meilleur contributeur du pays gagnant.') : tr(`${e.winners_count} winner${e.winners_count > 1 ? 's' : ''}.`, `${e.winners_count} gagnant${e.winners_count > 1 ? 's' : ''}.`)}</p>
      <p class="small">${tr('Start', 'Début')} : ${esc(utc(e.starts_at))}<br>${tr('End of submissions', 'Fin des envois')} : <b>${esc(utc(e.ends_at))}</b><br>${tr('Results', 'Résultats')} : ${esc(utc(e.results_at))}</p></section>
  </div>
  ${done ? `<h2 class="section-title">${tr('Winners', 'Gagnants')}</h2>${e.winners.length ? `<div class="card table-wrap"><table class="winners-table"><tbody>${e.winners.map((w) => `<tr>
      <td>${medal[w.rank - 1] || w.rank}</td><td>${flag(w.country)}${w.player_id ? playerLink(w.player_id, w.name) : esc(w.name)}</td><td class="num time">${esc(w.score)}</td></tr>`).join('')}</tbody></table></div>`
  : empty(tr('No winner', 'Aucun gagnant'), tr('No eligible participant.', 'Aucun participant éligible.'))}` : ''}
  <h2 class="section-title">${done ? tr('Final standings', 'Classement final') : tr('Live standings', 'Classement en direct')} <span class="muted small">(${e.participants} participant${e.participants === 1 ? '' : 's'})</span></h2>
  ${e.standings.length ? `<div class="card table-wrap"><table>
    <thead><tr><th>#</th><th>${e.type === 'countries' ? tr('Country', 'Pays') : tr('Player', 'Joueur')}</th><th class="num">${scoreHead}</th>${e.type === 'countries' ? `<th class="hide-sm">${tr('Players', 'Joueurs')}</th>` : ''}</tr></thead>
    <tbody>${e.standings.map((r) => `<tr><td>${rank(r.rank)}</td>
      <td>${flag(r.country)}${r.player_id ? playerLink(r.player_id, r.name) : esc(r.name)}</td>
      <td class="num time">${esc(r.display)}</td>${e.type === 'countries' ? `<td class="hide-sm muted">${esc(r.detail || '')}</td>` : ''}</tr>`).join('')}</tbody></table></div>`
  : empty(tr('No participant yet', 'Aucun participant pour l’instant'), e.status === 'running' ? tr('Be the first!', 'Sois le premier !') : '')}`,
    };
  }


  function eventRules(route, { reviewHours = 24 }) {
    const o = v(L.owner); const contact = mail(L.contactEmail);
    return {
      title: `${tr('Contest rules', 'Règlement des concours')}${suffix}`, noindex: fr,
      description: tr(`Official rules of the ${SITE} contests: free entry, no purchase, cash prizes.`, `Règlement officiel des concours ${SITE} : gratuits, sans obligation d’achat, lots en argent.`),
      crumbs: [crumb(tr('Events', 'Concours'), h('/events')), crumb(tr('Contest rules', 'Règlement'), h('/events/rules'))],
      html: `
  <div class="page-head"><div><h1>${tr('Contest rules', 'Règlement des concours')}</h1><p>${tr('Last updated', 'Dernière mise à jour')} : ${longDate(L.updated)} · <a class="player-link" href="#fr">Version française</a></p></div></div>
  <article class="card legal">
  <h2>1. Organizer</h2>
  <p>The contests are organized by ${o}, ${v(L.ownerAddress)} (contact: ${contact}), publisher of ${esc(L.siteName)} (${esc(L.siteUrl)}), a free, non-commercial, fan-made website. They are not sponsored, endorsed or administered by Nintendo, Discord or Reddit.</p>
  <h2>2. Free entry, no purchase</h2>
  <p>Taking part is <b>completely free</b>. <b>No purchase, payment or fee of any kind</b> is required, and nothing can be bought on the Site or on our Discord server. Entrants keep their usual internet costs, which are not refunded.</p>
  <h2>3. Who can take part</h2>
  <ul>
    <li>Any natural person with an account on the Site linked to a Discord account, and a member of our Discord server.</li>
    <li>Minors must have the permission of a parent or legal guardian, who may be asked to confirm it before the prize is paid.</li>
    <li>One account per person. The organizer and the people who run a contest (e.g. moderators reviewing its times) cannot win that contest.</li>
  </ul>
  <h2>4. The contests</h2>
  <p>Each contest is announced on our Discord server and on the <a href="/events">Contests page</a> with its type, dates, prize and number of winners.</p>
  <ul>
    <li><b>Track of the Week</b>: the fastest approved time on the chosen track and engine class, submitted during the contest. Tie: the time submitted first wins. It can run automatically: a new one starts each week as soon as the previous one closes, on a track and engine class drawn at random (never the same track twice in a row).</li>
    <li><b>Biggest Progress</b>: the most leaderboard points gained during the contest (150cc and 200cc together), with at least one approved time submitted during the contest.</li>
    <li><b>Invitation Contest</b>: the most players invited with the entrant's own Discord invite link who join during the contest, link an account on the Site and have at least one approved time. Tie: the earliest invitation wins.</li>
    <li><b>Battle of Countries</b>: the country whose players gain the most points during the contest. The prize goes to the player of that country who gained the most points (the "top contributor"); the other contributors of that country receive a Discord role only.</li>
  </ul>
  <p>Points are calculated as explained on <a href="/points">How points work</a>. Only times approved by the moderators count, after checking their proof.</p>
  <h2>5. Dates and results</h2>
  <p>Submissions are accepted until the end date shown in the announcement. The moderators then have up to ${reviewHours} hours to review the last submissions; the results are calculated automatically at the time shown on the contest page and published on Discord and on the Site. The standings shown during the contest are provisional.</p>
  <h2>6. Prizes and winning code</h2>
  <ul>
    <li>Prizes are <b>sums of money</b> or <b>digital gift cards</b> (e.g. a Nintendo eShop gift card) stated in the announcement of each contest. They are personal, not transferable and cannot be exchanged for anything else (a gift card cannot be exchanged for money).</li>
    <li>Each winner receives a <b>unique winning code</b> by Discord private message. This code is the proof of the win: keep it private.</li>
    <li>To receive the prize, the winner sends their code to the organizer (Discord private message to an admin, or ${contact}) <b>within 30 days</b> after the results, with the details needed for the payment (bank transfer or PayPal) or, for a gift card, the country of their Nintendo account (gift cards only work in the eShop of their region). The organizer may check the winner's identity and, for a minor, the parental permission.</li>
    <li>The prize is paid within 30 days after the code and payment details have been received; a gift card is sent as a code by Discord private message. A prize not claimed within 30 days is lost.</li>
    <li>If a winner's Discord private messages are closed, they must contact an admin within the same 30 days.</li>
    <li>The winner is responsible for any tax obligation that may apply in their country.</li>
  </ul>
  <h2>7. Fair play</h2>
  <p>Cheating, modified games, false proofs, several accounts, fake or automated invitations, or any attempt to manipulate a contest leads to disqualification, the removal of the times concerned and, if needed, a ban. The organizer may withhold or reclaim a prize obtained in breach of these rules.</p>
  <h2>8. Changes and cancellation</h2>
  <p>The organizer may shorten, extend, change or cancel a contest in case of force majeure, fraud or technical problems. Any change is announced on Discord and on the Site. No compensation is due if a contest is cancelled before its results.</p>
  <h2>9. Personal data</h2>
  <p>The contests use the data described in the <a href="/privacy">Privacy Policy</a> (player name, country, times, Discord account and, for invitations, who invited whom on Discord). The payment details of a winner are used only to pay the prize and deleted once the payment is made, except where the law requires keeping proof of the payment.</p>
  <h2>10. Applicable law</h2>
  <p>These rules are governed by French law. Any question or complaint should be sent to ${contact}; we will look for an amicable solution first. These rules are available free of charge on this page.</p>

  <h2 id="fr">Règlement des concours (version française)</h2>
  <p><b>Organisateur</b> : ${o}, ${v(L.ownerAddress)} (contact : ${contact}), éditeur de ${esc(L.siteName)}, site gratuit, non commercial et réalisé par des fans. Les concours ne sont ni organisés, ni parrainés, ni approuvés par Nintendo, Discord ou Reddit.</p>
  <p><b>Participation gratuite et sans obligation d'achat</b> : aucun achat, paiement ou frais n'est demandé, et rien n'est en vente sur le Site ou sur notre serveur Discord. Les frais de connexion internet habituels ne sont pas remboursés.</p>
  <p><b>Participants</b> : toute personne physique ayant un compte sur le Site lié à un compte Discord et membre de notre serveur Discord. Les mineurs doivent avoir l'autorisation d'un parent ou tuteur légal, qui pourra être demandée avant le versement du lot. Un seul compte par personne. L'organisateur et les personnes qui gèrent un concours (par exemple les modérateurs qui valident ses temps) ne peuvent pas le gagner.</p>
  <p><b>Les concours</b> : « Track of the Week » (meilleur temps validé sur le circuit imposé ; en cas d'égalité, le premier envoyé gagne ; il peut être automatique : un nouveau commence chaque semaine dès la fin du précédent, sur un circuit et une cylindrée tirés au sort, jamais le même circuit deux fois de suite) ; « Biggest Progress » (le plus de points gagnés, 150cc et 200cc confondus, avec au moins un temps validé envoyé pendant le concours) ; « Invitation Contest » (le plus de joueurs invités avec son propre lien d'invitation Discord, arrivés pendant le concours, avec un compte lié et au moins un temps validé) ; « Battle of Countries » (le pays dont les joueurs gagnent le plus de points ; le lot revient au joueur de ce pays qui a gagné le plus de points, les autres contributeurs reçoivent seulement un rôle Discord). Seuls les temps validés par les modérateurs comptent.</p>
  <p><b>Dates et résultats</b> : les envois sont acceptés jusqu'à la date de fin annoncée. Les modérateurs disposent ensuite de ${reviewHours} heures au plus pour valider les derniers temps ; les résultats sont calculés automatiquement et publiés sur Discord et sur le Site. Les classements affichés pendant le concours sont provisoires.</p>
  <p><b>Lots et code gagnant</b> : les lots sont des <b>sommes d'argent</b> ou des <b>cartes cadeaux numériques</b> (par exemple une carte cadeau Nintendo eShop) indiquées dans l'annonce de chaque concours, personnelles, non cessibles et non échangeables (une carte cadeau ne peut pas être échangée contre de l'argent). Chaque gagnant reçoit en message privé Discord un <b>code gagnant unique</b>, qui est la preuve de son gain et doit rester confidentiel. Pour recevoir son lot, le gagnant envoie son code à l'organisateur (message privé à un administrateur ou ${contact}) <b>dans les 30 jours</b> suivant les résultats, avec les informations nécessaires au paiement (virement ou PayPal) ou, pour une carte cadeau, le pays de son compte Nintendo (une carte ne fonctionne que sur l'eShop de sa région). L'organisateur peut vérifier l'identité du gagnant et, pour un mineur, l'autorisation parentale. Le lot est versé dans les 30 jours suivant la réception du code et des informations de paiement ; une carte cadeau est envoyée sous forme de code en message privé Discord. Un lot non réclamé dans les 30 jours est perdu. Le gagnant est responsable de ses éventuelles obligations fiscales.</p>
  <p><b>Fair-play</b> : triche, jeu modifié, fausses preuves, comptes multiples, invitations fictives ou automatisées, ou toute tentative de manipulation entraînent la disqualification, la suppression des temps concernés et, si nécessaire, un bannissement. L'organisateur peut refuser ou réclamer un lot obtenu en violation du règlement.</p>
  <p><b>Modification et annulation</b> : l'organisateur peut écourter, prolonger, modifier ou annuler un concours en cas de force majeure, de fraude ou de problème technique ; toute modification est annoncée sur Discord et sur le Site. Aucune indemnité n'est due en cas d'annulation avant les résultats.</p>
  <p><b>Données personnelles</b> : voir la <a href="/privacy">politique de confidentialité</a>. Les informations de paiement d'un gagnant servent uniquement au versement du lot et sont supprimées une fois le paiement effectué, sauf obligation légale de conservation d'une preuve de paiement.</p>
  <p><b>Droit applicable</b> : le présent règlement est soumis au droit français. Toute question ou réclamation est à adresser à ${contact} ; une solution amiable sera recherchée en priorité. Le règlement est consultable gratuitement sur cette page.</p>
  </article>`,
    };
  }


  return { utc, EVENT_HOW, STATUS_LABEL, FR_TYPE, eventTitle, prizeText, eventCard, events, event, eventRules };
}
