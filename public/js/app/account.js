// Account page: name, country, profile picture, my times, my private leaderboards, logout and deletion
import { LANG, tr, meta, h, $app, R, esc, url, session, postJson } from './context.js';
import { loadMe, me } from './nav.js';
import { navigate } from './router.js';
import { bindTrackPicker } from './submit.js';

const LOGIN_ERRORS = LANG === 'fr' ? {
  cancelled: 'Connexion annulée.',
  state: 'Le lien de connexion a expiré, réessaie.',
  discord: 'Discord n’a pas répondu, réessaie dans un instant.',
  disabled: 'La connexion avec Discord n’est pas encore configurée sur ce site.',
} : {
  cancelled: 'Login cancelled.',
  state: 'The login link expired, please try again.',
  discord: 'Discord did not answer, please try again in a moment.',
  disabled: 'Login with Discord is not configured on this site yet.',
};
const STATUS = LANG === 'fr' ? { pending: '⏳ En attente', approved: '✅ Validé', rejected: '❌ Refusé' } : { pending: '⏳ Pending', approved: '✅ Approved', rejected: '❌ Rejected' };

async function viewAccount(route) {
  await loadMe();
  document.title = `${tr('My account', 'Mon compte')} | ${R.SITE}`;
  const errorBox = route.error && LOGIN_ERRORS[route.error] ? `<div class="alert alert-err">${LOGIN_ERRORS[route.error]}</div>` : '';
  if (route.error) history.replaceState(null, '', h('/account'));

  if (!me.user) {
    $app.innerHTML = `
    <div class="page-head"><div><h1>${tr('My account', 'Mon compte')}</h1><p>${tr('Log in with your Discord account: it is created automatically the first time.', 'Connecte-toi avec ton compte Discord : ton compte est créé automatiquement la première fois.')}</p></div></div>
    <div class="card card-pad form-card account-card">
      ${errorBox}
      <ul class="perks">
        <li>${tr('Submit your times <b>without the <code>/verif</code> step</b>', 'Envoie tes temps <b>sans l’étape <code>/verif</code></b>')}</li>
        <li>${tr('Follow the review of your submissions', 'Suis la validation de tes envois')}</li>
        <li>${tr('Change your player name or country, or delete your account at any time', 'Change ton pseudo ou ton pays, ou supprime ton compte quand tu veux')}</li>
      </ul>
      ${me.loginEnabled === false
    ? `<div class="alert alert-err">${LOGIN_ERRORS.disabled}</div>`
    : `<a class="btn btn-discord btn-lg" href="/auth/discord?next=${h('/account')}">${R.DISCORD_ICON}${tr('Log in with Discord', 'Se connecter avec Discord')}</a>`}
      <p class="muted small">${tr('We only receive your Discord ID, username and avatar — never your email or password. See the <a href="/privacy">Privacy Policy</a>.',
        `Nous recevons seulement ton identifiant, ton nom d’utilisateur et ton avatar Discord — jamais ton e-mail ni ton mot de passe. Voir la <a href="${h('/privacy')}">politique de confidentialité</a>.`)}</p>
    </div>`;
    return;
  }

  const head = `
    <div class="page-head"><div class="profile-head">
      ${me.player?.avatar ? `<img class="avatar avatar-img" src="${esc(me.player.avatar)}" alt="" width="64" height="64">`
    : me.user.avatar ? `<img class="discord-avatar" src="${esc(me.user.avatar)}" alt="" width="64" height="64">` : `<div class="avatar" aria-hidden="true">${esc((me.player ? me.player.name : me.user.name)[0].toUpperCase())}</div>`}
      <div><h1>${esc(me.player ? me.player.name : tr('Welcome!', 'Bienvenue !'))}</h1><p>${tr('Logged in with Discord as', 'Connecté avec Discord en tant que')} <b>@${esc(me.user.name)}</b></p></div>
    </div><button class="btn" id="logout">${tr('Log out', 'Déconnexion')}</button></div>`;

  if (!me.player) {
    $app.innerHTML = `${head}
    <form id="setup" class="card card-pad form-card" novalidate>
      <h2 class="card-title">${tr('Choose your player name', 'Choisis ton pseudo')}</h2>
      <p class="muted">${tr('It is shown on the leaderboards. If you already submitted times with <code>/verif</code>, use the same name to get them back.', 'Il est affiché dans les classements. Si tu as déjà envoyé des temps avec <code>/verif</code>, utilise le même pseudo pour les récupérer.')}</p>
      <div id="msg"></div>
      <div class="row">
        <div class="field"><label for="name">${tr('Player name', 'Pseudo')}</label><input id="name" name="name" required maxlength="32" placeholder="${tr('Your nickname', 'Ton pseudo')}" value="${esc(me.mkc?.name || '')}"></div>
        <div class="field"><label for="country">${tr('Country', 'Pays')}</label><select id="country" name="country" required>${R.countryOptions(me.mkc?.country || '', tr('Select your country', 'Choisis ton pays'))}</select></div>
      </div>
      ${me.mkc ? `<p class="hint mkc-hint"><span class="badge-tag" style="--badge-c:#246f4a" aria-label="MKCentral"><span>MKC</span></span><span>${tr(`Pre-filled from your <a href="${esc(me.mkc.url)}" target="_blank" rel="noopener">MKCentral profile</a>: you can change them.`, `Prérempli depuis ton <a href="${esc(me.mkc.url)}" target="_blank" rel="noopener">profil MKCentral</a> : tu peux les modifier.`)}</span></p>` : ''}
      <button class="btn btn-primary" type="submit">${tr('Create my profile', 'Créer mon profil')}</button>
    </form>`;
    bindLogout();
    $app.querySelector('#setup').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      submitAction(f, '/api/account/setup', { name: f.elements.namedItem('name').value, country: f.elements.namedItem('country').value }, () => navigate(h('/account'), { replace: true }));
    });
    return;
  }

  const p = me.player;
  // Pending and rejected first (they need attention), then the latest approved times
  // (the times of the other games are on the account page of those games)
  const subs = (me.submissions || []).filter((x) => R.trackById[x.track_id]);
  const toCheck = subs.filter((x) => x.status !== 'approved');
  const approved = subs.filter((x) => x.status === 'approved');
  const APPROVED_SHOWN = 10;
  // A complete combo is locked; a time without one (or with an incomplete one) can get it once
  const hasCombo = (x) => R.PART_KINDS.every(([k]) => x[k]);
  const showAllText = (n) => tr(`Show all ${n} approved times`, `Voir les ${n} temps validés`);
  const subRow = (x, hidden) => `<tr${hidden ? ' class="more-row" hidden' : ''}>
        <td><a class="player-link" href="${url.track(x.track_id, x.cc)}">${esc(R.trackName(x.track_id))}</a></td>
        <td><span class="pill pill-cc">${x.cc}cc</span></td>
        <td class="num time">${R.fmt(x.time_ms)}</td>
        <td><span class="status status-${x.status}">${STATUS[x.status]}</span>${x.status === 'approved' ? ` ${R.shareBtn(x)}` : ''}${x.reject_reason ? `<div class="hint">${esc(x.reject_reason)}</div>` : ''}</td>
        <td class="hide-sm muted">${esc((x.reviewed_at || x.created_at).slice(0, 10))}</td>
        <td>${hasCombo(x) ? R.comboCell(x)
    : `<button type="button" class="combo-edit" data-id="${x.id}" title="${tr('Add the combo', 'Ajouter le combo')}">${R.comboCell(x)}<span class="small">${tr('Add', 'Ajouter')}</span></button>`}</td></tr>`;
  const counts = [
    toCheck.filter((x) => x.status === 'pending').length && `${toCheck.filter((x) => x.status === 'pending').length} ${tr('pending', 'en attente')}`,
    toCheck.filter((x) => x.status === 'rejected').length && `${toCheck.filter((x) => x.status === 'rejected').length} ${tr('rejected', 'refusé(s)')}`,
    approved.length && `${approved.length} ${tr('approved', 'validé(s)')}`,
  ].filter(Boolean).join(' · ');
  $app.innerHTML = `${head}
    <div class="account-grid">
      <section class="card card-pad">
        <h2 class="card-title">${tr('Profile', 'Profil')}</h2>
        <p>${R.flag(p.country)}${esc(R.countryName(p.country))} · <a class="player-link" href="${url.player(p.name)}">${tr('View my public profile', 'Voir mon profil public')} ›</a></p>
        <form id="rename" novalidate>
          <div id="msg-name"></div>
          <label for="name">${tr('Player name', 'Pseudo')}</label>
          <div class="inline-form"><input id="name" name="name" maxlength="32" value="${esc(p.name)}" ${me.renameAt ? 'disabled' : ''}>
            <button class="btn" type="submit" ${me.renameAt ? 'disabled' : ''}>${tr('Rename', 'Renommer')}</button></div>
          <div class="hint">${me.renameAt ? tr(`You can change it again on ${esc(me.renameAt.slice(0, 10))}.`, `Tu pourras le changer à nouveau le ${esc(me.renameAt.slice(0, 10))}.`)
    : tr(`Your name can be changed once every ${me.renameDays} days. All your times follow.`, `Ton pseudo peut être changé une fois tous les ${me.renameDays} jours. Tous tes temps suivent.`)}</div>
        </form>
        <div class="avatar-edit">
          <div id="msg-avatar"></div>
          <label>${tr('Profile picture', 'Photo de profil')}</label>
          <div class="avatar-row">
            ${p.avatar ? `<img class="avatar avatar-img" src="${esc(p.avatar)}" alt="" width="64" height="64">` : `<div class="avatar" aria-hidden="true">${esc(p.name[0].toUpperCase())}</div>`}
            <div class="avatar-actions">
              ${me.discordAvatar ? `<button class="btn" type="button" id="avatarDiscord">${R.DISCORD_ICON}${p.avatarSource === 'discord' ? tr('Update from Discord', 'Mettre à jour depuis Discord') : tr('Use my Discord avatar', 'Utiliser mon avatar Discord')}</button>` : ''}
              ${me.mkc?.avatar ? `<button class="btn" type="button" id="avatarMkc"><span class="badge-tag" style="--badge-c:#246f4a" aria-hidden="true"><span>MKC</span></span>${p.avatarSource === 'mkc' ? tr('Update from MKCentral', 'Mettre à jour depuis MKCentral') : tr('Use my MKCentral picture', 'Utiliser ma photo MKCentral')}</button>` : ''}
              <label class="btn" for="avatarFile">${tr('Upload an image', 'Envoyer une image')}</label>
              <input type="file" id="avatarFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
              ${p.avatar ? `<button class="btn" type="button" id="avatarRemove">${tr('Remove', 'Retirer')}</button>` : ''}
            </div>
          </div>
          <div class="hint">${tr('Shown on your public profile. PNG, JPEG, WebP or GIF, max 8 MB, cropped to a square. A Discord or MKCentral picture follows the changes you make there.',
            'Affichée sur ton profil public. PNG, JPEG, WebP ou GIF, 8 Mo max, recadrée en carré. Une photo Discord ou MKCentral suit tes changements là-bas.')}</div>
        </div>
        <form id="country-form" novalidate>
          <div id="msg-country"></div>
          <label for="country">${tr('Country', 'Pays')}</label>
          <div class="inline-form"><select id="country" name="country">${R.countryOptions(p.country, tr('Select your country', 'Choisis ton pays'))}</select>
            <button class="btn" type="submit">${tr('Save', 'Enregistrer')}</button></div>
        </form>
      </section>
      <section class="card card-pad">
        <h2 class="card-title">${tr('Submit', 'Envoyer')}</h2>
        <p class="muted">${tr("You're logged in: your times go straight to the moderators, no <code>/verif</code> needed.", 'Tu es connecté : tes temps partent directement aux modérateurs, sans <code>/verif</code>.')}</p>
        <a class="btn btn-primary" href="${h('/submit')}">${tr('Submit a time', 'Envoyer un temps')}</a>
      </section>
    </div>
    ${privateSection()}
    <div class="section-row"><h2 class="section-title">${tr('My submissions', 'Mes envois')}</h2>${counts ? `<span class="muted small">${counts}</span>` : ''}</div>
    ${subs.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>${tr('Track', 'Circuit')}</th><th>${tr('Class', 'Cylindrée')}</th><th class="num">${tr('Time', 'Temps')}</th><th>${tr('Status', 'Statut')}</th><th class="hide-sm">Date</th><th>Combo</th></tr></thead>
      <tbody>${[...toCheck, ...approved].map((x, i) => subRow(x, x.status === 'approved' && i - toCheck.length >= APPROVED_SHOWN)).join('')}</tbody></table>
      ${approved.length > APPROVED_SHOWN ? `<button class="btn show-all" id="showAll" type="button" aria-expanded="false">${showAllText(approved.length)}</button>` : ''}</div>`
    : `<div class="card empty"><b>${tr('No submissions yet', 'Aucun envoi pour l’instant')}</b><a href="${h('/submit')}">${tr('Submit your first time!', 'Envoie ton premier temps !')}</a></div>`}
    <section class="card card-pad danger-zone">
      <h2 class="card-title">${tr('Delete my account', 'Supprimer mon compte')}</h2>
      <p>${tr('This permanently deletes your profile, <b>all your times</b> (including approved ones and records) and your proof files. This cannot be undone.',
        'Cela supprime définitivement ton profil, <b>tous tes temps</b> (y compris les temps validés et les records) et tes fichiers de preuve. C’est irréversible.')}</p>
      <form id="delete" novalidate>
        <div id="msg-delete"></div>
        <label for="confirm">${tr('Type', 'Tape')} <b>${esc(p.name)}</b> ${tr('to confirm', 'pour confirmer')}</label>
        <div class="inline-form"><input id="confirm" name="confirm" autocomplete="off"><button class="btn btn-danger" type="submit">${tr('Delete my account', 'Supprimer mon compte')}</button></div>
      </form>
    </section>`;
  bindLogout();
  bindPrivateSection();
  // Combo of a time: an editor row opens under the time
  $app.querySelectorAll('.combo-edit').forEach((btn) => btn.addEventListener('click', () => {
    const row = btn.closest('tr');
    if (row.nextElementSibling?.classList.contains('combo-row')) { row.nextElementSibling.remove(); return; }
    $app.querySelectorAll('.combo-row').forEach((r) => r.remove());
    const x = subs.find((s) => String(s.id) === btn.dataset.id);
    const editor = document.createElement('tr');
    editor.className = 'combo-row';
    editor.innerHTML = `<td colspan="6"><form class="combo-form" novalidate><div class="msg"></div>
      <div class="combo-pickers">${R.PART_KINDS.map(([k, label]) => R.partPicker(k, label, x[k])).join('')}</div>
      <p class="hint">${tr('Once saved, the combo of this time can no longer be changed.', 'Une fois enregistré, le combo de ce temps ne pourra plus être modifié.')}</p>
      <div class="inline-form"><button class="btn btn-primary" type="submit">${tr('Save the combo', 'Enregistrer le combo')}</button><button class="btn" type="button" data-cancel>${tr('Cancel', 'Annuler')}</button></div></form></td>`;
    row.after(editor);
    editor.querySelectorAll('.part-picker').forEach(bindTrackPicker);
    editor.querySelector('[data-cancel]').addEventListener('click', () => editor.remove());
    editor.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = { id: x.id, ...Object.fromEntries(R.PART_KINDS.map(([k]) => [k, editor.querySelector(`input[name="${k}"]`).value])) };
      const msg = editor.querySelector('.msg');
      if (!R.PART_KINDS.every(([k]) => body[k])) { msg.innerHTML = `<div class="alert alert-err">${tr('Choose the full combo: character, body, tires and glider.', 'Choisis le combo complet : personnage, carrosserie, roues et aile.')}</div>`; return; }
      try {
        const r = await fetch('/api/account/combo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        R.PART_KINDS.forEach(([k]) => { x[k] = body[k] || null; });
        btn.replaceWith(document.createRange().createContextualFragment(R.comboCell(x)));
        editor.remove();
      } catch (err) {
        editor.querySelector('.msg').innerHTML = `<div class="alert alert-err">${esc(err.message)}</div>`;
      }
    });
  }));
  $app.querySelector('#showAll')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const open = btn.getAttribute('aria-expanded') !== 'true';
    $app.querySelectorAll('.more-row').forEach((row) => { row.hidden = !open; });
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? tr('Show less', 'Voir moins') : showAllText(approved.length);
    if (!open) btn.closest('.card').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  $app.querySelector('#rename').addEventListener('submit', (e) => {
    e.preventDefault();
    submitAction(e.target, '/api/account/name', { name: e.target.elements.namedItem('name').value }, () => viewAccount({ view: 'account' }), '#msg-name');
  });
  // Profile picture: Discord avatar / uploaded image / none
  const avatarBox = $app.querySelector('.avatar-edit');
  const avatarCall = async (href, body, headers) => {
    const msg = avatarBox.querySelector('#msg-avatar');
    avatarBox.querySelectorAll('button, .btn').forEach((b) => b.classList.add('is-busy'));
    msg.innerHTML = `<div class="notice">${tr('Saving…', 'Enregistrement…')}</div>`;
    try {
      const res = await fetch(href, { method: 'POST', credentials: 'same-origin', headers: headers || { 'Content-Type': 'application/json' }, body: body || '{}' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || tr('Something went wrong.', 'Une erreur est survenue.'));
      viewAccount({ view: 'account' });
    } catch (err) {
      msg.innerHTML = `<div class="alert alert-err">${esc(err.message)}</div>`;
      avatarBox.querySelectorAll('.is-busy').forEach((b) => b.classList.remove('is-busy'));
    }
  };
  avatarBox.querySelector('#avatarDiscord')?.addEventListener('click', () => avatarCall('/api/account/avatar/discord'));
  avatarBox.querySelector('#avatarMkc')?.addEventListener('click', () => avatarCall('/api/account/avatar/mkc'));
  avatarBox.querySelector('#avatarRemove')?.addEventListener('click', () => avatarCall('/api/account/avatar/remove'));
  avatarBox.querySelector('#avatarFile').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { avatarBox.querySelector('#msg-avatar').innerHTML = `<div class="alert alert-err">${tr('Image too large (max 8 MB).', 'Image trop lourde (8 Mo max).')}</div>`; return; }
    avatarCall('/api/account/avatar/upload', file, { 'Content-Type': /^image\//.test(file.type) ? file.type : 'image/png' });
  });
  $app.querySelector('#country-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitAction(e.target, '/api/account/country', { country: e.target.elements.namedItem('country').value }, () => viewAccount({ view: 'account' }), '#msg-country');
  });
  $app.querySelector('#delete').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!window.confirm(tr('Delete your account and all your times? This cannot be undone.', 'Supprimer ton compte et tous tes temps ? C’est irréversible.'))) return;
    submitAction(e.target, '/api/account/delete', { confirm: e.target.elements.namedItem('confirm').value }, async () => {
      session.del('pendingVerify');
      try { localStorage.removeItem('player'); } catch { /* ignore */ }
      await loadMe();
      $app.innerHTML = `<div class="page-head"><div><h1>${tr('Account deleted', 'Compte supprimé')}</h1><p>${tr('Your profile and all your times have been deleted.', 'Ton profil et tous tes temps ont été supprimés.')}</p></div></div><a class="btn" href="${h('/')}">${tr('Back to the home page', 'Retour à l’accueil')}</a>`;
    }, '#msg-delete');
  });
}

// ---------- Account: my private leaderboards ----------
const PB_DURATIONS = [[60, '1 h'], [120, '2 h'], [180, '3 h'], [360, '6 h'], [720, '12 h'], [1440, tr('1 day', '1 jour')], [2880, tr('2 days', '2 jours')],
  [4320, tr('3 days', '3 jours')], [10080, tr('7 days', '7 jours')], [20160, tr('14 days', '14 jours')], [43200, tr('30 days', '30 jours')]];
const PB_STATUS = { upcoming: tr('⏳ Planned', '⏳ Programmé'), running: tr('🟢 Running', '🟢 En cours'), ended: tr('🏁 Over', '🏁 Terminé') };
const localDateTime = (sql) => new Date(`${sql.replace(' ', 'T')}Z`).toLocaleString(LANG === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function privateSection() {
  const list = me.privateBoards || [];
  const open = list.some((b) => b.status !== 'ended');
  return `<section class="card card-pad pb-section" id="private">
      <div class="section-row"><h2 class="card-title">🔒 ${tr('My private leaderboards', 'Mes classements privés')}</h2>
        ${open ? '' : `<button class="btn btn-primary" id="pbNew" type="button" aria-expanded="false" aria-controls="pbForm">${tr('Create a private leaderboard', 'Créer un classement privé')}</button>`}</div>
      <p class="muted">${tr('For a stream, a video or a contest between friends: a temporary leaderboard on one track and engine class, with a link to share. The fastest time sent through the link wins.',
    'Pour un stream, une vidéo ou un concours entre amis : un classement temporaire sur un circuit et une cylindrée, avec un lien à partager. Le temps le plus rapide envoyé par le lien gagne.')}
        ${open ? `<br><b>${tr('One private leaderboard at a time: end yours to create another one.', 'Un classement privé à la fois : termine le tien pour en créer un autre.')}</b>` : ''}</p>
      <form id="pbForm" class="pb-form" novalidate hidden>
        <div id="msg-pb"></div>
        <div class="field"><label for="pbTitle">${tr('Title', 'Titre')}</label><input id="pbTitle" name="title" maxlength="60" required placeholder="${tr('e.g. Speedrun night with my viewers', 'ex. Soirée chrono avec mes viewers')}"></div>
        <div class="row">
          <div class="field"><label id="trackLabel">${tr('Track', 'Circuit')}</label>${R.trackPicker('')}</div>
          <div class="field"><label>${tr('Engine class', 'Cylindrée')}</label>
            <div class="seg" id="pbCc">${R.CCS.map((c) => `<button type="button" data-v="${c}" class="${c === R.CCS[0] ? 'on' : ''}">${c}cc</button>`).join('')}</div>
            <input type="hidden" name="cc" value="${R.CCS[0]}"></div>
        </div>
        <div class="row">
          <div class="field"><label for="pbStart">${tr('Start', 'Début')}</label><input id="pbStart" name="starts_at" type="datetime-local">
            <div class="hint">${tr('Empty: starts now. Your local time.', 'Vide : commence tout de suite. Heure de ton appareil.')}</div></div>
          <div class="field"><label for="pbDuration">${tr('Duration', 'Durée')}</label><select id="pbDuration" name="minutes">${PB_DURATIONS.map(([m, l]) => `<option value="${m}" ${m === 1440 ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <div class="hint">${tr('30 days at most.', '30 jours maximum.')}</div></div>
        </div>
        <div class="inline-form"><button class="btn btn-primary" type="submit">${tr('Create and get the link', 'Créer et obtenir le lien')}</button><button class="btn" type="button" id="pbCancel">${tr('Cancel', 'Annuler')}</button></div>
      </form>
      ${list.length ? `<div class="table-wrap pb-list"><table>
        <thead><tr><th>${tr('Leaderboard', 'Classement')}</th><th class="hide-sm">${tr('Status', 'Statut')}</th><th class="hide-sm">${tr('End', 'Fin')}</th><th class="num">${tr('Players', 'Joueurs')}</th><th></th></tr></thead>
        <tbody>${list.map((b) => `<tr>
          <td><a class="player-link" href="${url.private(b.code)}">${esc(b.title)}</a><div class="muted small">${esc(R.trackName(b.track_id))} ${b.cc}cc · <code>${esc(b.code)}</code></div></td>
          <td class="hide-sm">${PB_STATUS[b.status]}</td>
          <td class="hide-sm muted small">${esc(localDateTime(b.ends_at))}</td>
          <td class="num">${b.participants}${b.pending ? ` <span class="muted small">(+${b.pending} ⏳)</span>` : ''}</td>
          <td class="pb-row-actions">
            <button class="btn btn-sm" type="button" data-pb-copy="${esc(b.code)}">${tr('Copy link', 'Copier le lien')}</button>
            ${b.status !== 'ended' ? `<button class="btn btn-sm" type="button" data-pb-end="${b.id}">${tr('End now', 'Terminer')}</button>` : ''}
            <button class="btn btn-sm btn-danger" type="button" data-pb-delete="${b.id}">${tr('Delete', 'Supprimer')}</button></td></tr>`).join('')}</tbody></table></div>` : ''}
    </section>`;
}

function bindPrivateSection() {
  const sec = $app.querySelector('#private');
  if (!sec) return;
  const form = sec.querySelector('#pbForm');
  const newBtn = sec.querySelector('#pbNew');
  const toggle = (show) => { form.hidden = !show; newBtn?.setAttribute('aria-expanded', String(show)); if (show) form.querySelector('#pbTitle').focus(); };
  newBtn?.addEventListener('click', () => toggle(form.hidden));
  sec.querySelector('#pbCancel').addEventListener('click', () => toggle(false));
  bindTrackPicker(form.querySelector('#trackPicker'));
  form.querySelectorAll('#pbCc button').forEach((b) => b.addEventListener('click', () => {
    form.querySelectorAll('#pbCc button').forEach((x) => x.classList.toggle('on', x === b));
    form.elements.namedItem('cc').value = b.dataset.v;
  }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const msg = form.querySelector('#msg-pb');
    const fail = (t) => { msg.innerHTML = `<div class="alert alert-err">${esc(t)}</div>`; };
    const title = f.namedItem('title').value.trim();
    if (title.length < 3) return fail(tr('The title must be at least 3 characters long.', 'Le titre doit faire au moins 3 caractères.'));
    if (!f.namedItem('track_id').value) return fail(tr('Please select a track.', 'Choisis un circuit.'));
    const start = f.namedItem('starts_at').value;
    if (start && new Date(start).getTime() > Date.now() + 30 * 86400000) return fail(tr('The start must be within the next 30 days.', 'Le début doit être dans les 30 prochains jours.'));
    submitAction(form, '/api/account/private', {
      title, track_id: f.namedItem('track_id').value, cc: Number(f.namedItem('cc').value),
      starts_at: start ? new Date(start).toISOString() : '', minutes: Number(f.namedItem('minutes').value),
    }, async (data) => { await loadMe(); navigate(url.private(data.code)); }, '#msg-pb');
  });
  sec.querySelectorAll('[data-pb-copy]').forEach((b) => b.addEventListener('click', async () => {
    const link = `${meta.legal.siteUrl}${url.private(b.dataset.pbCopy)}`;
    try { await navigator.clipboard.writeText(link); b.textContent = tr('Copied ✓', 'Copié ✓'); } catch { prompt(tr('Copy this link:', 'Copie ce lien :'), link); }
  }));
  const action = (attr, href, question) => sec.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener('click', async () => {
    if (!window.confirm(question)) return;
    b.disabled = true;
    try { await postJson(`/api/account/private/${b.getAttribute(attr)}/${href}`); await viewAccount({ view: 'account' }); $app.querySelector('#private')?.scrollIntoView({ block: 'start' }); } catch (err) { b.disabled = false; alert(err.message); }
  }));
  action('data-pb-end', 'end', tr('End this private leaderboard now? Times sent after this will no longer count on it.', 'Terminer ce classement privé maintenant ? Les temps envoyés ensuite ne compteront plus pour lui.'));
  action('data-pb-delete', 'delete', tr('Delete this private leaderboard? Its times stay on the public leaderboard.', 'Supprimer ce classement privé ? Ses temps restent dans le classement public.'));
}

async function submitAction(form, href, body, onSuccess, msgSel = '#msg') {
  const msg = form.querySelector(msgSel);
  const buttons = form.querySelectorAll('button');
  buttons.forEach((b) => { b.disabled = true; });
  try {
    const data = await postJson(href, body);
    await onSuccess(data);
  } catch (err) {
    msg.innerHTML = `<div class="alert alert-err">${esc(err.message)}</div>`;
    buttons.forEach((b) => { b.disabled = false; });
  }
}

function bindLogout() {
  $app.querySelector('#logout').addEventListener('click', async () => {
    try { await postJson('/auth/logout'); } catch { /* ignore */ }
    await loadMe();
    navigate(h('/'));
  });
}

export { viewAccount };
