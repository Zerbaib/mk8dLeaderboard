// Home page
import { esc, DISCORD_ICON, fmt } from '../core.js';

export default function homePages(ctx) {
  const { tr, SITE, num, L, h, lang, flag, playerLink, url, trackById, empty, ago, activityItem } = ctx;

  function home(route, { recent, records = [], stats: s }) {
    return {
      title: tr(`${SITE} – Mario Kart 8 Deluxe Time Trial Leaderboard & Records`, `${SITE} – Classement et records contre-la-montre Mario Kart 8 Deluxe`),
      description: tr(`Mario Kart 8 Deluxe time trial leaderboard: world records and rankings in 150cc and 200cc on all 96 tracks. ${num(s.approved)} verified times from ${num(s.players)} players in ${num(s.countries)} countries.`,
        `Classement contre-la-montre Mario Kart 8 Deluxe : records du monde et classements en 150cc et 200cc sur les 96 circuits. ${num(s.approved)} temps vérifiés de ${num(s.players)} joueurs dans ${num(s.countries)} pays.`),
      crumbs: [],
      jsonLd: [{
        '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, url: `${L.siteUrl}${h('/')}`, inLanguage: lang,
        description: tr('Community time trial leaderboard for Mario Kart 8 Deluxe (150cc and 200cc).', 'Classement communautaire contre-la-montre pour Mario Kart 8 Deluxe (150cc et 200cc).'),
      }, {
        '@context': 'https://schema.org', '@type': 'Organization', name: SITE, url: `${L.siteUrl}/`, logo: `${L.siteUrl}/logo.png`,
      }],
      html: `
  <section class="hero">
    <div class="card hero-main">
      <h1>${tr('The Mario Kart 8 Deluxe <span>time trial</span> leaderboard', 'Le classement <span>contre-la-montre</span> de Mario Kart 8 Deluxe')}</h1>
      <p>${tr('Submit your best times in 150cc and 200cc on all 96 tracks. Every time is checked by our moderators before it shows up on the leaderboard.',
  'Envoie tes meilleurs temps en 150cc et 200cc sur les 96 circuits. Chaque temps est vérifié par nos modérateurs avant d’apparaître au classement.')}</p>
      <div class="toolbar">
        <a class="btn btn-primary" href="${h('/submit')}">${tr('Submit a time', 'Envoyer un temps')}</a>
        <a class="btn" href="${h('/tracks')}">${tr('Browse tracks', 'Voir les circuits')}</a>
        ${L.discordInvite ? `<a class="btn btn-discord" href="${esc(L.discordInvite)}" target="_blank" rel="noopener">${DISCORD_ICON}${tr('Join the Discord', 'Rejoindre le Discord')}</a>` : ''}
      </div>
    </div>
    <div class="stats">
      <div class="card stat"><b>${num(s.players)}</b><span>${tr('ranked players', 'joueurs classés')}</span></div>
      <div class="card stat"><b>${num(s.approved)}</b><span>${tr('approved times', 'temps validés')}</span></div>
      <div class="card stat"><b>${num(s.countries)}</b><span>${tr('countries', 'pays')}</span></div>
      <div class="card stat"><b>${num(s.pending)}</b><span>${tr('awaiting review', 'en attente')}</span></div>
    </div>
  </section>
  <div class="home-live">
  <section class="home-latest">
  <h2 class="section-title">${tr('Latest approved times', 'Derniers temps validés')}</h2>
  ${recent.length ? `<div class="card table-wrap"><table class="latest">
    <thead><tr><th>${tr('Player', 'Joueur')}</th><th class="hide-sm">${tr('Track', 'Circuit')}</th><th class="num">${tr('Time', 'Temps')}</th><th class="hide-sm">${tr('When', 'Quand')}</th></tr></thead>
    <tbody>${recent.map((r) => `<tr>
      <td class="latest-player">${flag(r.country)}${playerLink(r.player_id, r.name, r.cc)}${r.recent_count > 1
        ? ` <a class="pill pill-more" href="${url.player(r.name, r.cc)}" title="${tr(`${r.recent_count} times approved in the last 24 hours`, `${r.recent_count} temps validés en 24 heures`)}">+${r.recent_count - 1}</a>` : ''}
        <span class="latest-track-sm"><a class="player-link" href="${url.track(r.track_id, r.cc)}">${esc(trackById[r.track_id]?.name)}</a> <span class="pill pill-cc">${r.cc}cc</span></span></td>
      <td class="hide-sm latest-track"><a class="player-link" href="${url.track(r.track_id, r.cc)}">${esc(trackById[r.track_id]?.name)}</a> <span class="pill pill-cc">${r.cc}cc</span></td>
      <td class="num time">${fmt(r.time_ms)}${r.kind === 'wr' ? ' <span class="pill pill-wr" title="' + tr('World record', 'Record du monde') + '">WR</span>' : r.kind === 'rr' ? ' <span class="pill pill-rr" title="' + tr('Regional record', 'Record régional') + '">RR</span>' : r.kind === 'nr' ? ' <span class="pill pill-nr" title="' + tr('National record', 'Record national') + '">NR</span>' : ''}<span class="ago-sm">${ago(r.reviewed_at)}</span></td>
      <td class="hide-sm date-cell">${ago(r.reviewed_at)}</td></tr>`).join('')}</tbody></table></div>
    <p class="latest-note muted">${tr('One line per player: their newest approved time.', 'Une ligne par joueur : son dernier temps validé.')}</p>`
  : empty(tr('No times yet', 'Aucun temps pour l’instant'), tr('Be the first to submit one!', 'Sois le premier à en envoyer un !'))}
  </section>
  <section class="home-records">
  <h2 class="section-title">${tr('New records', 'Nouveaux records')}</h2>
  ${records.length ? `<div class="card activity-list compact">${records.map((a) => activityItem(a, { compact: true })).join('')}
    <a class="activity-more" href="${h('/activity')}">${tr('All the activity', 'Toute l’activité')} →</a></div>`
  : empty(tr('No record yet', 'Aucun record pour l’instant'), tr('World, regional and national records show up here.', 'Les records du monde, régionaux et nationaux apparaissent ici.'))}
  </section>
  </div>
  <section class="about">
    <h2 class="section-title">${tr('A Mario Kart 8 Deluxe leaderboard for every player', 'Un classement Mario Kart 8 Deluxe pour tous les joueurs')}</h2>
    <div class="about-grid">
      <div class="card card-pad">
        <h3>${tr('All 96 tracks, 150cc and 200cc', 'Les 96 circuits, en 150cc et 200cc')}</h3>
        <p>${tr(`Every Mario Kart 8 Deluxe track has its own time trial leaderboard in 150cc and 200cc, from Mario Kart Stadium to the
          Booster Course Pass. See the <a href="${url.tracks(150)}">150cc world records</a> or the <a href="${url.tracks(200)}">200cc world records</a> on every track.`,
  `Chaque circuit de Mario Kart 8 Deluxe a son propre classement contre-la-montre en 150cc et en 200cc, du Mario Kart Stadium au
          Pass circuits additionnels. Découvre les <a href="${url.tracks(150)}">records du monde en 150cc</a> ou les <a href="${url.tracks(200)}">records en 200cc</a> sur chaque circuit.`)}</p>
      </div>
      <div class="card card-pad">
        <h3>${tr('Verified times', 'Des temps vérifiés')}</h3>
        <p>${tr(`Each time is sent with a video or screenshot proof and checked by a moderator before it appears on the leaderboard.
          Players confirm their identity with Discord, so nobody can post times under your name. <a href="${h('/submit')}">Submit your time</a>.`,
  `Chaque temps est envoyé avec une preuve (vidéo ou capture d’écran) et vérifié par un modérateur avant d’apparaître au classement.
          Les joueurs confirment leur identité avec Discord : personne ne peut envoyer de temps sous ton pseudo. <a href="${h('/submit')}">Envoie ton temps</a>.`)}</p>
      </div>
      <div class="card card-pad">
        <h3>${tr('Rankings by player, country and region', 'Classements par joueur, pays et région')}</h3>
        <p>${tr(`Points reward both speed and the number of tracks played. Compare the best <a href="${h('/players')}">Mario Kart 8 Deluxe players</a>,
          <a href="${h('/countries')}">countries</a> and <a href="${h('/regions')}">regions</a> (Europe, the Americas, Asia…). <a href="${h('/points')}">How points work</a>.`,
  `Les points récompensent la vitesse et le nombre de circuits joués. Compare les meilleurs <a href="${h('/players')}">joueurs de Mario Kart 8 Deluxe</a>,
          <a href="${h('/countries')}">pays</a> et <a href="${h('/regions')}">régions</a> (Europe, Amériques, Asie…). <a href="${h('/points')}">Comment marchent les points</a>.`)}</p>
      </div>
    </div>
  </section>`,
    };
  }


  return { home };
}
