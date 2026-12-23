// Submit form (track picker and combo picker included)
import { esc, DISCORD_ICON } from '../core.js';

export default function submitPages(ctx) {
  const { GAME, CCS, ccList, trackById, trackImage, tr, CUPS, TRACKS, searchName, PARTS, partById, partIcon, url, h, eventTitle, utc,
    flag, countryName, countryOptions, suffix, crumb, PART_KINDS, ONE_KART, VEHICLE } = ctx;

  // The form is rendered on the server too; the browser fills in the saved player name and handles it (js/app/submit.js)
  // Track picker with thumbnails (the browser makes it interactive)
  function trackPicker(selected) {
    const sel = trackById[selected];
    const current = (t) => (t ? `${trackImage(t, 'tp-thumb')}<span>${esc(t.name)}</span>` : `<span class="muted">${tr('Select a track', 'Choisis un circuit')}</span>`);
    return `<div class="track-picker" id="trackPicker">
      <input type="hidden" name="track_id" value="${sel ? sel.id : ''}">
      <button type="button" class="tp-button" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="trackLabel tpCurrent">
        <span class="tp-current" id="tpCurrent">${current(sel)}</span><span class="tp-caret" aria-hidden="true">▾</span></button>
      <div class="tp-panel" hidden>
        <input class="tp-search" type="search" placeholder="${tr('Search a track…', 'Chercher un circuit…')}" aria-label="${tr('Search a track', 'Chercher un circuit')}" autocomplete="off">
        <ul class="tp-list" role="listbox" aria-labelledby="trackLabel">${CUPS.map((cup, i) => `
          <li class="tp-cup" role="presentation">${esc(cup)}</li>${TRACKS.filter((t) => t.cupIndex === i).map((t) => `
          <li class="tp-option" role="option" id="tp-${t.id}" data-id="${t.id}" data-name="${searchName(t)}" aria-selected="${t.id === selected}" tabindex="-1">
            ${trackImage(t, 'tp-thumb')}<span>${esc(t.name)}</span></li>`).join('')}`).join('')}
          <li class="tp-empty" role="presentation" hidden>${tr('No track found', 'Aucun circuit trouvé')}</li>
        </ul>
      </div>
    </div>`;
  }

  // Combo part picker: same behaviour as the track picker, with a grid of icons and a "not specified" choice
  function partPicker(kind, label, selected) {
    const list = PARTS[kind] || [];
    const sel = partById[selected];
    const opt = (p) => `<li class="tp-option" role="option" id="pp-${p.id}" data-id="${p.id}" data-name="${esc(p.search)}"${p.size ? ` data-size="${p.size}"` : ''} aria-selected="${p.id === selected}" tabindex="-1">
            ${partIcon(p.id, 'part part-lg')}<span>${esc(p.name)}</span></li>`;
    return `<div class="track-picker part-picker" data-kind="${kind}">
      <input type="hidden" name="${kind}" value="${sel ? sel.id : ''}">
      <button type="button" class="tp-button" aria-haspopup="listbox" aria-expanded="false" aria-label="${esc(label)}">
        <span class="tp-current">${sel ? `${partIcon(sel.id, 'part part-lg')}<span>${esc(sel.name)}</span>` : `<span class="muted">${esc(label)}</span>`}</span><span class="tp-caret" aria-hidden="true">▾</span></button>
      <div class="tp-panel" hidden>
        <input class="tp-search" type="search" placeholder="${tr('Search…', 'Chercher…')}" aria-label="${tr('Search', 'Chercher')} : ${esc(label.toLowerCase())}" autocomplete="off">
        <ul class="tp-list part-grid" role="listbox" aria-label="${esc(label)}">
          <li class="tp-option tp-none" role="option" id="pp-none-${kind}" data-id="" data-name="" aria-selected="${!sel}" tabindex="-1"><span class="muted">${tr('Not specified', 'Non précisé')}</span></li>
          ${list.map(opt).join('')}
          <li class="tp-empty" role="presentation" hidden>${tr('Nothing found', 'Aucun résultat')}</li>
        </ul>
      </div>
    </div>`;
  }

  // extra: { saved: last values typed in this browser, account: logged-in player }
  // One field per lap (7 on Baby Park, 5 in Mario Kart DS, 3 elsewhere)
  const lapInputs = (n) => Array.from({ length: n }, (_, i) => `<label class="lap"><span>${tr('Lap', 'Tour')} ${i + 1}</span><input name="lap${i + 1}" placeholder="${n > 3 ? '9.876' : '35.123'}" inputmode="decimal" autocomplete="off" maxlength="9"></label>`).join('');

  function submit(route, data, extra = {}) {
    const saved = extra.saved || {};
    const account = extra.account || null;
    // Time sent through the link of a running private leaderboard, or of a running Track of the Week:
    // its track and engine class are fixed
    const board = extra.board && extra.board.status === 'running' ? extra.board : null;
    const ev = extra.event && extra.event.status === 'running' ? extra.event : null;
    const fixed = board || (ev && ev.type === 'track' && trackById[ev.track_id] ? ev : null);
    // engine class: fixed by the contest / private leaderboard, else the one of the link (track page), else the last one used
    const cc = fixed ? fixed.cc : route.pickCc || (CCS.includes(saved.cc) ? saved.cc : CCS[0]);
    const lockedTrack = fixed && trackById[fixed.track_id];
    const backTo = board ? url.submit(board.track_id, board.code) : ev ? url.submit('', '', ev.id) : h('/submit');
    const context = board ? `<p>🔒 ${tr('Private leaderboard', 'Classement privé')} <a class="player-link" href="${url.private(board.code)}">${esc(board.title)}</a></p>`
      : ev ? `<p>${esc(ev.emoji || '🏆')} ${tr('Contest', 'Concours')} <a class="player-link" href="${h(`/events/${ev.id}`)}">${esc(eventTitle(ev))}</a>${ev.type === 'track' ? ''
        : ` · ${tr('every track counts', 'tous les circuits comptent')}`} · ${tr('until', 'jusqu’au')} ${esc(utc(ev.ends_at))}</p>` : '';
    const identity = account
      ? `<div class="notice account-notice">${tr('Submitting as', 'Envoi en tant que')} ${flag(account.country)}<b>${esc(account.name)}</b> (${esc(countryName(account.country))}).
          ${tr('Your time goes straight to the moderators, no <code>/verif</code> needed.', 'Ton temps part directement aux modérateurs, pas besoin de <code>/verif</code>.')} <a href="${h('/account')}">${tr('Change on your account page', 'Modifier sur ta page compte')}</a></div>`
      : `<div class="notice login-hint">${DISCORD_ICON}<span><a href="/auth/discord?next=${encodeURIComponent(backTo)}">${tr('Log in with Discord', 'Connecte-toi avec Discord')}</a> ${tr('to skip the <code>/verif</code> step on every submission.', 'pour éviter l’étape <code>/verif</code> à chaque envoi.')}</span></div>
    <div class="row">
      <div class="field"><label for="player_name">${tr('Player name', 'Pseudo')}</label><input id="player_name" name="player_name" required maxlength="32" value="${esc(saved.player_name || '')}" placeholder="${tr('Your nickname', 'Ton pseudo')}" autocomplete="nickname"></div>
      <div class="field"><label for="countrySel">${tr('Country', 'Pays')}</label><select id="countrySel" name="country" required>${countryOptions(saved.country || '', tr('Select your country', 'Choisis ton pays'))}</select>
        <div class="hint" id="regionHint"></div></div>
    </div>`;
    return {
      title: tr(`Submit a ${GAME.name} time trial record${suffix}`, `Envoyer un temps contre-la-montre ${GAME.name}${suffix}`),
      description: tr(`Submit your ${GAME.name} time trial time (${ccList('or')}) with a video or screenshot proof. Verified by our moderators.`,
        `Envoie ton temps contre-la-montre ${GAME.name} (${ccList('ou')}) avec une preuve vidéo ou capture d’écran. Vérifié par nos modérateurs.`),
      crumbs: [crumb(tr('Submit a time', 'Envoyer un temps'), h('/submit'))],
      html: `
  <div class="page-head"><div><h1>${tr('Submit a time', 'Envoyer un temps')}</h1>${context}<p>${account ? tr('A moderator checks your time before it appears on the leaderboard.', 'Un modérateur vérifie ton temps avant qu’il apparaisse au classement.')
    : tr("After sending, you'll confirm it's you on our Discord server with <code>/verif</code>. A moderator then checks your time before it appears on the leaderboard.",
      'Après l’envoi, tu confirmes que c’est bien toi sur notre serveur Discord avec <code>/verif</code>. Un modérateur vérifie ensuite ton temps avant qu’il apparaisse au classement.')}</p></div></div>
  <form id="form" class="card card-pad form-card" novalidate>
    <div id="msg"></div>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    ${identity}
    <div class="row">
      <div class="field"><label id="trackLabel">${tr('Track', 'Circuit')}</label>${lockedTrack
  ? `<div class="tp-button tp-locked"><span class="tp-current">${trackImage(lockedTrack, 'tp-thumb')}<span>${esc(lockedTrack.name)}</span></span><span aria-hidden="true">🔒</span></div>
        <input type="hidden" name="track_id" value="${lockedTrack.id}">${board ? `<input type="hidden" name="private_code" value="${esc(board.code)}">` : ''}`
  : trackPicker(route.track)}</div>
      <div class="field"><label>${tr('Engine class', 'Cylindrée')}</label>
        <div class="seg" id="ccSeg">${(fixed ? [cc] : CCS).map((c) => `<button type="button" data-v="${c}" class="${cc === c ? 'on' : ''}">${c}cc</button>`).join('')}</div>
        <input type="hidden" name="cc" value="${cc}"></div>
    </div>
    <div class="field"><label for="time">${tr('Time', 'Temps')}</label><input id="time" name="time" required placeholder="1:45.123" inputmode="decimal">
      <div class="hint">${tr('Format minutes:seconds.milliseconds — e.g. 1:45.123', 'Format minutes:secondes.millisecondes — ex. 1:45.123')}</div></div>
    <div class="field"><label>${tr('Lap splits', 'Temps au tour')} <span class="muted">(${tr('optional', 'facultatif')})</span></label>
      <div class="laps" id="laps">${lapInputs((lockedTrack || trackById[route.track])?.laps || 3)}</div>
      <div class="hint" id="lapHint">${tr('The lap times of the results screen, e.g. 35.123. All laps or none: their sum must match the time.', 'Les temps au tour de l’écran des résultats, ex. 35.123. Tous les tours ou aucun : leur somme doit faire le temps.')}</div></div>
    <div class="field"><label>${tr('Proof', 'Preuve')}</label>
      <div class="proof-switch seg" id="proofSeg"><button type="button" data-p="url" class="on">${tr('Link', 'Lien')}</button><button type="button" data-p="file">${tr('File', 'Fichier')}</button></div>
      <div id="proofUrl"><input name="proof_url" type="url" placeholder="${tr('https://youtu.be/… or https://x.com/…', 'https://youtu.be/… ou https://x.com/…')}" aria-label="${tr('Proof link', 'Lien de la preuve')}"></div>
      <label id="proofFile" class="dropzone" style="display:none"><input type="file" name="proof_file" accept="image/*,video/*">
        <span id="fileLabel">${tr('Drop a screenshot or video here, paste it (Ctrl+V) or click to choose one (max 50 MB)', 'Dépose une capture ou une vidéo ici, colle-la (Ctrl+V) ou clique pour en choisir une (50 Mo max)')}</span></label>
      <div class="hint">${tr('Screenshot of the ghost / results screen, or a YouTube, Twitch or X video.', 'Capture de l’écran du fantôme / des résultats, ou vidéo YouTube, Twitch ou X.')}</div></div>
    <div class="field"><label>Combo <span class="muted">(${tr('optional', 'facultatif')})</span></label>
      <div class="combo-pickers">${PART_KINDS.map(([k, label]) => partPicker(k, label, saved.combo?.[k])).join('')}</div>
      ${saved.combo && saved.combo.character ? `<div class="hint">♻️ ${tr('Pre-filled with your last combo.', 'Prérempli avec ton dernier combo.')}</div>` : ''}
      <div class="hint">${ONE_KART ? tr(`Character and ${VEHICLE}, or none.`, `Le personnage et le ${VEHICLE}, ou aucun.`) : tr('All 4 parts, or none.', 'Les 4 pièces, ou aucune.')} ${tr('Shown next to your time and used for the "best combos" of each track. It cannot be changed once the time is sent.', 'Affiché à côté de ton temps et utilisé pour les « meilleurs combos » de chaque circuit. Il ne pourra plus être modifié une fois le temps envoyé.')}</div></div>
    <div class="field"><label for="comment">${tr('Comment', 'Commentaire')} <span class="muted">(${tr('optional', 'facultatif')})</span></label><textarea id="comment" name="comment" rows="2" maxlength="500" placeholder="${tr('Useful info for the moderators…', 'Infos utiles pour les modérateurs…')}"></textarea></div>
    <div class="notice">${tr('Once approved, your <b>player name, country, time and proof</b> are shown publicly on this site.', 'Une fois validés, ton <b>pseudo, ton pays, ton temps et ta preuve</b> sont affichés publiquement sur ce site.')} ${account
  ? tr('Your submission is sent to our moderators through Discord, with your Discord account.', 'Ton envoi est transmis à nos modérateurs via Discord, avec ton compte Discord.')
  : tr("You'll need a Discord account to confirm your submission; it is then sent to our moderators through Discord.", 'Il te faut un compte Discord pour confirmer ton envoi ; il est ensuite transmis à nos modérateurs via Discord.')} ${tr('See the <a href="/privacy">Privacy Policy</a>.', `Voir la <a href="${h('/privacy')}">politique de confidentialité</a>.`)}</div>
    <div class="field"><label class="consent"><input type="checkbox" name="accept_terms" required>
      <span>${tr('I confirm this time was set by me, without tool assistance (TAS), cheats or modifications, and I accept the <a href="/terms" target="_blank">Terms of Use</a> and the <a href="/privacy" target="_blank">Privacy Policy</a>.',
        `Je confirme avoir réalisé ce temps moi-même, sans assistance d’outils (TAS), triche ni modification, et j’accepte les <a href="${h('/terms')}" target="_blank">conditions d’utilisation</a> et la <a href="${h('/privacy')}" target="_blank">politique de confidentialité</a>.`)}</span></label></div>
    <button class="btn btn-primary" id="sendBtn" type="submit">${tr('Send for review', 'Envoyer pour validation')}</button>
  </form>`,
    };
  }


  return { trackPicker, partPicker, submit, lapInputs };
}
