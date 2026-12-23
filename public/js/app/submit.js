// Submit form: track and combo pickers, time keypad, file paste, Discord verification
import { meta, tr, $app, esc, DISCORD_ICON, h, session, localSet, localGet, R, url } from './context.js';
import { mePromise, me, updateHead } from './nav.js';
import { navigate } from './router.js';
import { track } from './analytics.js';

function viewVerify(p) {
  const invite = p.discordInvite || meta.legal.discordInvite;
  document.title = `${tr('Verify your submission', 'Vérifie ton envoi')} | ${R.SITE}`;
  $app.innerHTML = `
    <div class="page-head"><div><h1>${tr("Verify it's you", 'Vérifie que c’est toi')}</h1><p>${tr(`Your time <b>${esc(p.time)}</b> as <b>${esc(p.player)}</b> is saved. Confirm it with Discord to send it to the moderators.`,
      `Ton temps <b>${esc(p.time)}</b> au nom de <b>${esc(p.player)}</b> est enregistré. Confirme-le avec Discord pour l’envoyer aux modérateurs.`)}</p></div></div>
    <div class="card card-pad form-card verify">
      <ol class="steps">
        <li><span class="step-n">1</span><div><b>${tr('Join our Discord server', 'Rejoins notre serveur Discord')}</b>
          <p class="muted">${tr('A new tab opened with the invitation. Already a member? Skip this step.', 'Un nouvel onglet s’est ouvert avec l’invitation. Déjà membre ? Passe cette étape.')}</p>
          ${invite ? `<a class="btn btn-discord" href="${esc(invite)}" target="_blank" rel="noopener">${DISCORD_ICON}${tr('Join the Discord', 'Rejoindre le Discord')}</a>` : ''}</div></li>
        <li><span class="step-n">2</span><div><b>${tr('Type <code>/verif</code> in any channel', 'Tape <code>/verif</code> dans n’importe quel salon')}</b>
          <p class="muted">${tr('The bot gives you a 6-digit code that only you can see (valid 10 minutes).', 'Le bot te donne un code à 6 chiffres que toi seul peux voir (valable 10 minutes).')}</p></div></li>
        <li><span class="step-n">3</span><div><b>${tr('Enter the code here', 'Entre le code ici')}</b>
          <form id="vform" class="code-row" novalidate>
            <input id="code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" aria-label="${tr('6-digit code', 'Code à 6 chiffres')}">
            <button class="btn btn-primary" id="vbtn" type="submit">${tr('Verify', 'Vérifier')}</button>
          </form></div></li>
      </ol>
      <div id="vmsg"></div>
      <p class="muted small">${tr('Your player name will be linked to this Discord account: only you will be able to submit times under it. Unverified submissions are deleted after 24 hours.',
        'Ton pseudo sera lié à ce compte Discord : toi seul pourras envoyer des temps à ce nom. Les envois non vérifiés sont supprimés après 24 heures.')}
        <a href="${h('/submit')}?new=1" id="vcancel">${tr('Cancel and submit another time', 'Annuler et envoyer un autre temps')}</a></p>
    </div>`;
  const input = $app.querySelector('#code');
  input.focus();
  input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 6); });
  $app.querySelector('#vcancel').addEventListener('click', () => session.del('pendingVerify'));
  $app.querySelector('#vform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $app.querySelector('#vmsg'); const btn = $app.querySelector('#vbtn');
    if (!/^\d{6}$/.test(input.value)) { msg.innerHTML = `<div class="alert alert-err">${tr('The code has 6 digits.', 'Le code fait 6 chiffres.')}</div>`; return; }
    btn.disabled = true; btn.textContent = tr('Checking…', 'Vérification…');
    try {
      const r = await fetch(`/api/submissions/${p.id}/verify`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: p.token, code: input.value }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      session.del('pendingVerify');
      localSet('discordJoined', '1');
      $app.querySelector('.verify').innerHTML = `
        <div class="alert alert-ok">✅ ${tr(`Verified as <b>@${esc(data.discordName)}</b>. Your time <b>${esc(p.time)}</b> has been sent to the moderators.
          You'll get a Discord DM when it's approved. To also be told if it's rejected, type <code>/dm mode:On</code> on our server.`, `Vérifié en tant que <b>@${esc(data.discordName)}</b>. Ton temps <b>${esc(p.time)}</b> a été envoyé aux modérateurs.
          Tu recevras un message privé Discord quand il sera validé. Pour être aussi prévenu s’il est refusé, tape <code>/dm mode:On</code> sur notre serveur.`)}</div>
        <a class="btn btn-primary" href="${h('/submit')}?new=1">${tr('Submit another time', 'Envoyer un autre temps')}</a>`;
    } catch (err) {
      msg.innerHTML = `<div class="alert alert-err">${esc(err.message)}</div>`;
      btn.disabled = false; btn.textContent = tr('Verify', 'Vérifier');
    }
  });
}

// ---------- Time field ----------
// "145123" -> "1:45.123", "1 45 123" -> "1:45.123"; anything else is left as typed
function normalizeTime(value) {
  const v = String(value || '').trim();
  const digits = v.replace(/\D/g, '');
  if (/^\d{5,6}$/.test(digits) && !/[:.,]/.test(v)) return `${digits.slice(0, -5)}:${digits.slice(-5, -3)}.${digits.slice(-3)}`;
  return v;
}

// On phones and tablets the system keyboard is replaced by our own keypad (digits, ":" and "."):
// some keyboards (e.g. the iPhone decimal pad) have no ":" nor "."
function bindTimeKeypad(input) {
  if (!input || !window.matchMedia('(pointer: coarse)').matches) return;
  input.setAttribute('inputmode', 'none');
  input.setAttribute('autocomplete', 'off');
  const pad = document.createElement('div');
  pad.className = 'time-pad';
  pad.hidden = true;
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', tr('Time keypad', 'Pavé de saisie du temps'));
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ':', '0', '.'];
  pad.innerHTML = `${keys.map((k) => `<button type="button" data-key="${k}" class="${/\d/.test(k) ? '' : 'sym'}">${k}</button>`).join('')}
    <button type="button" data-key="back" class="back" aria-label="${tr('Delete', 'Effacer')}">⌫</button>
    <button type="button" data-key="ok" class="ok">OK</button>`;
  input.closest('.field').insertBefore(pad, input.nextSibling);

  const insert = (text) => {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.setRangeText(text, start, end, 'end');
  };
  const back = () => {
    let start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    if (start === end && start > 0) start -= 1;
    input.setRangeText('', start, end, 'end');
  };
  const show = () => { pad.hidden = false; };
  const close = () => {
    if (pad.hidden) return;
    pad.hidden = true;
    input.value = normalizeTime(input.value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  // Keep the focus (and the caret) in the field while tapping the keys. A phone may still take the focus away
  // (Safari on iPhone): losing it must not close the keypad, or it would be gone before the key is read
  pad.addEventListener('mousedown', (e) => e.preventDefault());
  pad.addEventListener('click', (e) => {
    const key = e.target.closest('[data-key]')?.dataset.key;
    if (!key) return;
    if (key === 'ok') { close(); input.blur(); return; }
    if (key === 'back') back(); else if (input.value.length < 9) insert(key);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (document.activeElement !== input) input.focus({ preventScroll: true });
    if (navigator.vibrate) navigator.vibrate(8);
  });
  input.addEventListener('focus', show);
  input.addEventListener('click', show);
  // Closed by OK, or by using anything else on the page
  const onOutside = (e) => {
    if (!document.body.contains(input)) {
      document.removeEventListener('focusin', onOutside);
      document.removeEventListener('click', onOutside);
      return;
    }
    if (e.target !== input && !pad.contains(e.target) && !e.target.closest?.('label[for="time"]')) close();
  };
  document.addEventListener('focusin', onOutside);
  document.addEventListener('click', onOutside);
}

// ---------- Lap splits ----------
// Lap fields follow the chosen track (7 laps on Baby Park, 5 in Mario Kart DS) and show the sum next to the time
function bindLaps(form) {
  const box = form.querySelector('#laps');
  const hint = form.querySelector('#lapHint');
  if (!box) return;
  const baseHint = hint.innerHTML;
  const lap = (v) => {
    const t = String(v || '').trim();
    let m = /^(\d{1,2})[.,](\d{3})$/.exec(t);
    if (m) return Number(m[1]) * 1000 + Number(m[2]);
    m = /^(\d{1,2}):([0-5]\d)[.,](\d{3})$/.exec(t);
    return m ? Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number(m[3]) : null;
  };
  const check = () => {
    const values = [...box.querySelectorAll('input')].map((i) => i.value);
    if (values.every((v) => !v.trim())) { hint.innerHTML = baseHint; hint.classList.remove('hint-err', 'hint-ok'); return; }
    const ms = values.map(lap);
    const total = (() => { const m = /^(\d{1,2}):([0-5]\d)[.,](\d{3})$/.exec(normalizeTime(form.time.value)); return m ? Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number(m[3]) : null; })();
    if (ms.some((x) => x === null)) { hint.textContent = tr('Lap format: 35.123', 'Format d’un tour : 35.123'); hint.className = 'hint hint-err'; return; }
    const sum = ms.reduce((a, b) => a + b, 0);
    const ok = total !== null && Math.abs(sum - total) <= ms.length;
    hint.textContent = `${tr('Sum of the laps', 'Somme des tours')} : ${R.fmt(sum)}${total === null ? '' : ok ? ' ✓' : ` ≠ ${R.fmt(total)}`}`;
    hint.className = `hint ${ok ? 'hint-ok' : 'hint-err'}`;
  };
  const setLaps = (n) => {
    if (box.querySelectorAll('input').length === n) return;
    box.innerHTML = R.lapInputs(n);
  };
  form.querySelector('input[name="track_id"]')?.addEventListener('change', (e) => setLaps(R.trackById[e.target.value]?.laps || 3));
  box.addEventListener('input', check);
  form.time.addEventListener('blur', check);
  form.time.addEventListener('input', check);
  // Pasting "35.123 34.987 35.001" in the first field fills every lap
  box.addEventListener('paste', (e) => {
    const parts = (e.clipboardData?.getData('text') || '').trim().split(/[\s;|/]+/).filter(Boolean);
    const inputs = [...box.querySelectorAll('input')];
    if (parts.length < 2 || !inputs.includes(e.target)) return;
    e.preventDefault();
    parts.slice(0, inputs.length).forEach((p, i) => { inputs[i].value = p; });
    check();
  });
}

// ---------- Track picker (submission form) ----------
// Track picker, also used for the combo part pickers
function bindTrackPicker(root) {
  const input = root.querySelector('input[type="hidden"]');
  const button = root.querySelector('.tp-button');
  const panel = root.querySelector('.tp-panel');
  const search = root.querySelector('.tp-search');
  const options = [...root.querySelectorAll('.tp-option')];
  const cups = [...root.querySelectorAll('.tp-cup')];
  const emptyRow = root.querySelector('.tp-empty');
  let active = -1;
  // Mario Kart Wii: only the vehicles of the size of the chosen character (root.dataset.size, set by bindCombo)
  const fits = (o) => !root.dataset.size || !o.dataset.size || o.dataset.size === root.dataset.size;
  const visible = () => options.filter((o) => !o.hidden);

  const setActive = (i) => {
    const list = visible();
    if (!list.length) { active = -1; return; }
    active = (i + list.length) % list.length;
    options.forEach((o) => o.classList.remove('active'));
    list[active].classList.add('active');
    list[active].scrollIntoView({ block: 'nearest' });
    search.setAttribute('aria-activedescendant', list[active].id);
  };
  const filter = () => {
    const q = search.value.trim().toLowerCase();
    options.forEach((o) => { o.hidden = (Boolean(q) && !o.dataset.name.includes(q)) || !fits(o); });
    // Hide cup titles with no visible track
    cups.forEach((c) => {
      let el = c.nextElementSibling; let any = false;
      while (el && el.classList.contains('tp-option')) { if (!el.hidden) any = true; el = el.nextElementSibling; }
      c.hidden = !any;
    });
    if (emptyRow) emptyRow.hidden = visible().length > 0;
    setActive(0);
  };
  const open = () => {
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    search.value = ''; filter();
    const sel = options.findIndex((o) => o.dataset.id === input.value);
    if (sel >= 0) setActive(visible().indexOf(options[sel]));
    search.focus();
  };
  const close = (focusButton = true) => {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focusButton) button.focus();
  };
  const choose = (o) => {
    input.value = o.dataset.id;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    options.forEach((x) => x.setAttribute('aria-selected', String(x === o)));
    // "Not specified" shows the placeholder only
    root.querySelector('.tp-current').innerHTML = o.dataset.id ? o.innerHTML : `<span class="muted">${esc(button.getAttribute('aria-label'))}</span>`;
    close();
  };

  button.addEventListener('click', () => (panel.hidden ? open() : close()));
  search.addEventListener('input', filter);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); const o = visible()[active]; if (o) choose(o); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  options.forEach((o) => o.addEventListener('click', () => choose(o)));
  document.addEventListener('click', (e) => { if (!panel.hidden && !root.contains(e.target)) close(false); });
}

// The pickers of a combo. In Mario Kart Wii the character sets the size of the vehicles: one of another size is cleared
function bindCombo(root) {
  root.querySelectorAll('.part-picker').forEach(bindTrackPicker);
  const character = root.querySelector('input[name="character"]');
  const body = root.querySelector('input[name="body"]');
  if (!character || !body) return;
  const picker = body.closest('.part-picker');
  const update = () => {
    const size = R.partById[character.value]?.size || '';
    picker.dataset.size = size;
    const chosen = R.partById[body.value]?.size;
    if (!size || !chosen || chosen === size) return;
    body.value = '';
    picker.querySelectorAll('.tp-option').forEach((o) => o.setAttribute('aria-selected', String(!o.dataset.id)));
    picker.querySelector('.tp-current').innerHTML = `<span class="muted">${esc(picker.querySelector('.tp-button').getAttribute('aria-label'))}</span>`;
  };
  character.addEventListener('change', update);
  update();
}

// ---------- Submission form ----------
async function showSubmit(route) {
  await mePromise;
  const account = me.user ? me.player : null;
  if (me.user && !me.player) { navigate(h('/account'), { replace: true }); return; }
  const pending = session.get('pendingVerify');
  if (pending && !route.fresh && !account) { viewVerify(pending); return; }
  const saved = (() => { try { return JSON.parse(localGet('player', '{}')); } catch { return {}; } })();
  // The combo used in another game may have a part this one does not have
  const complete = (combo) => R.PART_KINDS.every(([k]) => R.partById[combo?.[k]]);
  if (saved.combo && !complete(saved.combo)) delete saved.combo;
  // Combo: the last one used in this browser, else (logged in, other device) the one of the latest time sent with a full combo
  if (account && !saved.combo) {
    const last = (me.submissions || []).find(complete);
    if (last) saved.combo = Object.fromEntries(R.PART_KINDS.map(([k]) => [k, last[k]]));
  }
  // Link of a private leaderboard: its track and engine class are fixed while it is running
  let board = null; let boardError = '';
  if (route.private) {
    try {
      const r = await fetch(`/api/private/${encodeURIComponent(route.private)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      board = data;
      if (board.status === 'upcoming') boardError = tr('This private leaderboard has not started yet.', 'Ce classement privé n’a pas encore commencé.');
      if (board.status === 'ended') boardError = tr('This private leaderboard is over: your time will only count on the public leaderboard.', 'Ce classement privé est terminé : ton temps ne comptera que pour le classement public.');
    } catch {
      boardError = tr('This private leaderboard does not exist (any more).', 'Ce classement privé n’existe pas (ou plus).');
    }
  }
  // Link of a contest (/submit?event=<id>): a Track of the Week fixes its track and engine class
  let event = null;
  if (route.event && !route.private) {
    try {
      const r = await fetch(`/api/events/${route.event}`);
      if (r.ok) event = await r.json();
      if (event && event.status !== 'running') {
        boardError = tr('This contest is not accepting times any more: your time will only count on the leaderboard.', 'Ce concours n’accepte plus de temps : ton temps ne comptera que pour le classement.');
      }
    } catch { event = null; }
  }
  const p = R.page(route, {}, { saved, account, board, event });
  $app.innerHTML = p.html;
  updateHead(p);

  const form = $app.querySelector('#form');
  if (boardError) form.querySelector('#msg').innerHTML = `<div class="alert alert-err">${esc(boardError)}</div>`;
  const countrySel = form.querySelector('#countrySel');
  if (countrySel) {
    const showRegion = () => {
      const c = meta.countries.find((x) => x.code === countrySel.value);
      form.querySelector('#regionHint').textContent = c ? `${tr('Region', 'Région')} : ${R.regionName(c.region)}` : '';
    };
    countrySel.addEventListener('change', showRegion); showRegion();
  }

  if (form.querySelector('#trackPicker')) bindTrackPicker(form.querySelector('#trackPicker'));
  bindCombo(form);
  bindTimeKeypad(form.querySelector('#time'));
  bindLaps(form);

  form.querySelectorAll('#ccSeg button').forEach((b) => b.addEventListener('click', () => {
    form.querySelectorAll('#ccSeg button').forEach((x) => x.classList.toggle('on', x === b));
    form.cc.value = b.dataset.v;
  }));
  let proofMode = 'url';
  form.querySelectorAll('#proofSeg button').forEach((b) => b.addEventListener('click', () => {
    proofMode = b.dataset.p;
    form.querySelectorAll('#proofSeg button').forEach((x) => x.classList.toggle('on', x === b));
    form.querySelector('#proofUrl').style.display = proofMode === 'url' ? '' : 'none';
    form.querySelector('#proofFile').style.display = proofMode === 'file' ? '' : 'none';
  }));
  const drop = form.querySelector('#proofFile'); const fileInput = drop.querySelector('input');
  const showFile = () => { form.querySelector('#fileLabel').textContent = fileInput.files[0] ? `📎 ${fileInput.files[0].name}` : tr('Drop a screenshot or video here, paste it (Ctrl+V) or click to choose one (max 50 MB)', 'Dépose une capture ou une vidéo ici, colle-la (Ctrl+V) ou clique pour en choisir une (50 Mo max)'); };
  // A screenshot copied to the clipboard (Ctrl+V anywhere on the page, except in a text field): becomes the proof file
  const onPaste = (e) => {
    if (!document.body.contains(form)) { document.removeEventListener('paste', onPaste); return; }
    const item = [...(e.clipboardData?.items || [])].find((i) => i.kind === 'file' && /^(image|video)\//.test(i.type));
    if (!item) return; // text: normal paste (e.g. a link in the proof field)
    const blob = item.getAsFile();
    if (!blob) return;
    e.preventDefault();
    const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '');
    const file = new File([blob], blob.name && blob.name !== 'image.png' ? blob.name : `screenshot-${Date.now()}.${ext}`, { type: blob.type });
    const dt = new DataTransfer(); dt.items.add(file);
    fileInput.files = dt.files;
    form.querySelector('#proofSeg button[data-p="file"]').click();
    showFile();
  };
  document.addEventListener('paste', onPaste);
  fileInput.addEventListener('change', showFile);
  ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('drag')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); fileInput.files = e.dataTransfer.files; showFile(); });

  form.addEventListener('input', () => track('submit_start'), { once: true });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = form.querySelector('#msg'); const btn = form.querySelector('#sendBtn');
    const fd = new FormData(form);
    if (proofMode === 'url') fd.delete('proof_file'); else fd.delete('proof_url');
    const error = (t) => { track('submit_error', t); msg.innerHTML = `<div class="alert alert-err">${esc(t)}</div>`; msg.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    if (!account && !fd.get('country')) return error(tr('Please select your country.', 'Choisis ton pays.'));
    if (!fd.get('track_id')) return error(tr('Please select a track.', 'Choisis un circuit.'));
    const time = normalizeTime(fd.get('time'));
    form.time.value = time; fd.set('time', time);
    if (!/^\d{1,2}:[0-5]\d[.,]\d{3}$/.test(time)) return error(tr('Invalid time. Expected format: 1:45.123', 'Temps invalide. Format attendu : 1:45.123'));
    const parts = R.PART_KINDS.filter(([k]) => fd.get(k)).length;
    if (parts && parts < R.PART_KINDS.length) return error(tr(`Choose the full combo (${R.comboText}), or none.`, `Choisis le combo complet (${R.comboText}), ou aucun.`));
    if (!form.accept_terms.checked) return error(tr('You must accept the Terms of Use and the Privacy Policy.', 'Tu dois accepter les conditions d’utilisation et la politique de confidentialité.'));
    btn.disabled = true; btn.textContent = tr('Sending…', 'Envoi…');
    // Open the Discord invite in a new tab. The tab must be opened during the click (popup blockers),
    // so it starts blank and is pointed at the invite once the submission is accepted.
    const invite = meta.legal.discordInvite;
    const tab = !account && invite && !localGet('discordJoined', '') ? window.open('', '_blank') : null;
    try {
      const r = await fetch('/api/submissions', { method: 'POST', body: fd });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      // The combo is remembered too: most players use the same one on many tracks
      const combo = Object.fromEntries(R.PART_KINDS.map(([k]) => [k, fd.get(k) || '']));
      localSet('player', JSON.stringify(account ? { ...saved, cc: Number(fd.get('cc')), combo }
        : { player_name: fd.get('player_name'), country: fd.get('country'), cc: Number(fd.get('cc')), combo }));
      track('submit_done', fd.get('track_id'));
      if (data.verifyRequired) {
        if (tab) { tab.opener = null; tab.location.href = invite; }
        const pending = { id: data.id, token: data.token, time: data.time, player: data.player, discordInvite: data.discordInvite };
        session.set('pendingVerify', pending);
        if (location.search) history.replaceState(null, '', h('/submit'));
        viewVerify(pending);
        window.scrollTo(0, 0);
        return;
      }
      if (tab) tab.close();
      msg.innerHTML = `<div class="alert alert-ok">✅ ${tr(`Time <b>${esc(data.time)}</b> sent to the moderators (submission #${data.id}).
        It will appear on the leaderboard once approved${account ? `: follow it on <a href="${h('/account')}">your account page</a>` : ''}.`,
        `Temps <b>${esc(data.time)}</b> envoyé aux modérateurs (envoi n°${data.id}).
        Il apparaîtra au classement une fois validé${account ? ` : suis-le sur <a href="${h('/account')}">ta page compte</a>` : ''}.`)}${data.privateCode
  ? ` <a href="${url.private(data.privateCode)}">${tr('Back to the private leaderboard', 'Retour au classement privé')} ›</a>` : ''}</div>`;
      form.time.value = ''; form.querySelectorAll('#laps input').forEach((i) => { i.value = ''; }); form.proof_url.value = ''; fileInput.value = ''; showFile(); form.comment.value = '';
      msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      if (tab) tab.close();
      error(err.message);
    } finally { btn.disabled = false; btn.textContent = tr('Send for review', 'Envoyer pour validation'); }
  });
}

export { showSubmit, bindTrackPicker, bindCombo };
