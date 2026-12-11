/* MK8DX Times — browser code: navigation without reload, filters, submission form and Discord verification.
   Pages are rendered by render.js, the same code the server uses to send complete HTML to search engines. */
const $app = document.getElementById('app');
const meta = JSON.parse(document.getElementById('site-meta').textContent);
// The page's language (/fr/... is French): the renderer and the texts below follow it
const LANG = document.documentElement.lang === 'fr' ? 'fr' : 'en';
const R = window.MK8Render(meta, LANG);
const { esc, url, tr, h } = R;
const { DISCORD_ICON } = R;

// ---------- Cookie consent ----------
// The choice itself is stored in the browser (that storage is allowed without consent) and asked again after 6 months.
const CONSENT_KEY = 'cookieConsent';
const CONSENT_DAYS = 180;
const OPTIONAL_KEYS = ['player', 'discordJoined']; // remembered only if cookies are accepted
const consent = {
  get() {
    try {
      const c = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null');
      if (!c || Date.now() - c.at > CONSENT_DAYS * 86400000) return null;
      return c.value;
    } catch { return null; }
  },
  set(value) {
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify({ value, at: Date.now() })); } catch { /* ignore */ }
  },
};

function localGet(k, d) { try { return localStorage.getItem(k) || d; } catch { return d; } }
function localSet(k, v) {
  if (OPTIONAL_KEYS.includes(k) && consent.get() !== 'accepted') return;
  try { localStorage.setItem(k, v); } catch { /* ignore */ }
}
const session = {
  get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
};

// ---------- Logged-in user (login with Discord) ----------
let me = { user: null };
let mePromise = null;
function loadMe() {
  mePromise = fetch('/api/me', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => ({ user: null }))
    .then((m) => { me = m; updateAccountLink(); return m; });
  return mePromise;
}
// Person icon: shown instead of the name on small phones when there is no avatar
const ACCOUNT_ICO = '<svg class="account-ico" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
function updateAccountLink() {
  const a = document.getElementById('accountLink');
  if (!a) return;
  let adminLink = document.getElementById('adminLink');
  if (me.isAdmin && !adminLink) {
    adminLink = document.createElement('a');
    adminLink.id = 'adminLink'; adminLink.href = '/admin'; adminLink.dataset.nav = 'admin'; adminLink.textContent = 'Admin';
    const nav = document.getElementById('nav');
    nav.insertBefore(adminLink, document.getElementById('navLang')); // before the language link (menu on phones)
  } else if (!me.isAdmin && adminLink) {
    adminLink.remove();
  }
  if (me.user) {
    const label = me.player ? me.player.name : me.user.name;
    const pic = me.player?.avatar || me.user.avatar; // profile picture chosen on the site, else the Discord avatar
    a.innerHTML = `${pic ? `<img src="${esc(pic)}" alt="" width="28" height="28">` : ''}${ACCOUNT_ICO}<span>${esc(label)}</span>`;
    a.classList.add('logged');
    a.setAttribute('aria-label', tr('My account', 'Mon compte'));
  } else {
    a.innerHTML = `${ACCOUNT_ICO}<span>${tr('Log in', 'Connexion')}</span>`;
    a.classList.remove('logged');
    a.setAttribute('aria-label', tr('Log in', 'Connexion'));
  }
}
async function postJson(href, body) {
  const r = await fetch(href, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || tr('Something went wrong.', 'Une erreur est survenue.'));
  return data;
}

// ---------- Head (title, description, canonical, social previews) ----------
function setMeta(selector, attr, value) {
  const el = document.head.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}
function updateHead(p) {
  document.title = p.title;
  setMeta('meta[name="description"]', 'content', p.description);
  setMeta('link[rel="canonical"]', 'href', p.canonical);
  setMeta('meta[property="og:title"]', 'content', p.title);
  setMeta('meta[property="og:description"]', 'content', p.description);
  setMeta('meta[property="og:url"]', 'content', p.canonical);
  setMeta('meta[name="twitter:title"]', 'content', p.title);
  setMeta('meta[name="twitter:description"]', 'content', p.description);
  updateLangLinks();
}
// Same page in the other language: the switch in the header and the hreflang links
function updateLangLinks() {
  const other = LANG === 'fr' ? 'en' : 'fr';
  const bare = location.pathname.replace(/^\/fr(?=\/|$)/, '') || '/';
  const path = (l) => (l === 'fr' ? (bare === '/' ? '/fr' : `/fr${bare}`) : bare);
  const sw = document.getElementById('langSwitch');
  const href = path(other) + location.search.replace(/[?&]new=1/, '');
  if (sw) sw.setAttribute('href', href);
  document.getElementById('navLang')?.setAttribute('href', href);
  document.querySelector('.lang-footer')?.setAttribute('href', href);
  ['en', 'fr', 'x-default'].forEach((l) => setMeta(`link[rel="alternate"][hreflang="${l}"]`, 'href', `${meta.legal.siteUrl}${path(l === 'x-default' ? 'en' : l)}`));
}
function updateNav(route) {
  closeMenu();
  // "Submit a time" of the header: on a track page, that track and engine class are pre-filled
  const submitBtn = document.querySelector('.btn-submit');
  if (submitBtn) submitBtn.href = route.view === 'track' && route.id ? url.submit(route.id, '', '', route.cc) : h('/submit');
  const section = { track: 'tracks', player: 'players', event: 'events', eventRules: 'events' }[route.view] || route.view;
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === section;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

// ---------- Menu (phones): three-bar button that drops the links down ----------
function closeMenu() {
  const bar = document.querySelector('.topbar');
  if (!bar || !bar.classList.contains('menu-open')) return;
  bar.classList.remove('menu-open');
  document.getElementById('navToggle')?.setAttribute('aria-expanded', 'false');
}
(function initMenu() {
  const btn = document.getElementById('navToggle');
  const bar = document.querySelector('.topbar');
  if (!btn || !bar) return;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !bar.classList.contains('menu-open');
    bar.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
  });
  // Language switch inside the menu, for small phones (the one in the bar is hidden there)
  const sw = document.getElementById('langSwitch');
  if (sw && !document.getElementById('navLang')) {
    const l = document.createElement('a');
    l.id = 'navLang'; l.className = 'nav-lang'; l.href = sw.getAttribute('href'); l.hreflang = sw.hreflang; l.lang = sw.lang;
    l.textContent = LANG === 'fr' ? '🌐 English version' : '🌐 Version française';
    document.getElementById('nav')?.appendChild(l);
  }
  document.getElementById('nav')?.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.topbar')) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('menu-open')) { closeMenu(); btn.focus(); } });
  window.matchMedia('(min-width: 1141px)').addEventListener('change', (m) => { if (m.matches) closeMenu(); });
})();

// ---------- Navigation ----------
function navigate(href, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', href); else history.pushState(null, '', href);
  render({ scroll: !replace });
}

document.addEventListener('click', (e) => {
  const share = e.target.closest('[data-share]');
  if (share) { e.preventDefault(); openShare(share.dataset.share, share); return; }
  // Logging in sets a cookie: only once cookies are accepted
  const login = e.target.closest('a[href^="/auth/discord"]');
  if (login && consent.get() !== 'accepted') {
    e.preventDefault();
    showCookieBanner({ reason: 'login', next: login.getAttribute('href') });
    return;
  }
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.target || a.hasAttribute('download')) return;
  const href = a.getAttribute('href');
  if (!href.startsWith('/') || href.startsWith('//') || /^\/(api|uploads|flags|fonts|auth|og|share)\//.test(href)) return;
  if ((/^\/fr(\/|$|\?)/.test(href) ? 'fr' : 'en') !== LANG) return; // other language: full page load
  e.preventDefault();
  if (href !== location.pathname + location.search) navigate(href);
});
window.addEventListener('popstate', () => {
  // Back to a page of the other language: reload it in that language
  if ((/^\/fr(\/|$)/.test(location.pathname) ? 'fr' : 'en') !== LANG) { location.reload(); return; }
  render({ scroll: false });
});

let renderId = 0;
async function render({ scroll = true } = {}) {
  const id = ++renderId;
  let route = R.parseRoute(location.pathname, location.search);
  if (route.redirect) { history.replaceState(null, '', route.redirect); route = R.parseRoute(location.pathname, location.search); }
  updateNav(route);

  if (route.view === 'submit') {
    await showSubmit(route);
  } else if (route.view === 'account') {
    await viewAccount(route);
  } else if (route.view === 'admin') {
    await viewAdmin();
  } else {
    $app.classList.add('loading');
    let data = {};
    try {
      const res = await fetch(`/api/page?path=${encodeURIComponent(location.pathname + location.search)}`);
      const body = await res.json();
      if (body.redirect) { navigate(body.redirect, { replace: true }); return; }
      if (body.route) route = body.route;
      data = body.data || {};
    } catch (err) {
      if (id !== renderId) return;
      $app.classList.remove('loading');
      $app.innerHTML = `<div class="card empty"><b>${tr('Connection error', 'Erreur de connexion')}</b>${esc(err.message)}</div>`;
      return;
    }
    if (id !== renderId) return; // a newer navigation started meanwhile
    $app.classList.remove('loading');
    const p = R.page(route, data);
    $app.innerHTML = p.html;
    updateHead(p);
    bind(route);
  }
  if (scroll) window.scrollTo(0, 0);
}

// ---------- Private leaderboards ----------
// Time left: "2 d 03:12:05" (or "03:12:05" under a day)
function remaining(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(t / 86400); const hh = String(Math.floor((t % 86400) / 3600)).padStart(2, '0');
  const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0'); const ss = String(t % 60).padStart(2, '0');
  return `${d ? `${d} ${tr('d', 'j')} ` : ''}${hh}:${mm}:${ss}`;
}
let countdownTimer = null;
function bindCountdown() {
  clearInterval(countdownTimer);
  const el = $app.querySelector('[data-countdown]');
  if (!el) return;
  const end = new Date(el.dataset.countdown).getTime();
  const tickDown = () => {
    if (!document.body.contains(el)) { clearInterval(countdownTimer); return; }
    const left = end - Date.now();
    el.textContent = remaining(left);
    if (left <= 0) { clearInterval(countdownTimer); setTimeout(() => render({ scroll: false }), 1500); } // started or over: reload the page
  };
  tickDown();
  countdownTimer = setInterval(tickDown, 1000);
}
async function sharePrivateLink(code, button) {
  const link = `${meta.legal.siteUrl}${url.private(code)}`;
  const title = document.querySelector('.pb-hero h1')?.textContent || '';
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ title, text: tr(`Join my Mario Kart 8 Deluxe private leaderboard "${title}"`, `Rejoins mon classement privé Mario Kart 8 Deluxe « ${title} »`), url: link }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(link);
    const old = button.innerHTML; button.textContent = tr('Link copied ✓', 'Lien copié ✓'); setTimeout(() => { button.innerHTML = old; }, 2000);
  } catch { prompt(tr('Copy this link:', 'Copie ce lien :'), link); }
}

// ---------- Interactions of each page ----------
function bind(route) {
  // Moderation: an admin can remove the profile picture of a player
  if (route.view === 'player' && me && me.isAdmin) {
    const img = $app.querySelector('img.avatar-img[data-player]');
    if (img) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn btn-danger btn-sm avatar-mod'; btn.textContent = tr('Remove picture (admin)', 'Retirer la photo (admin)');
      img.insertAdjacentElement('afterend', btn);
      btn.addEventListener('click', async () => {
        if (!window.confirm(tr('Remove the profile picture of this player?', 'Retirer la photo de profil de ce joueur ?'))) return;
        try { await postJson(`/api/admin/player/${img.dataset.player}/avatar/remove`); render({ scroll: false }); } catch (e) { alert(e.message); }
      });
    }
  }
  if (route.view === 'private') {
    bindCountdown();
    const btn = $app.querySelector('#pbShare');
    btn?.addEventListener('click', () => sharePrivateLink(btn.dataset.code, btn));
  }
  if (route.view === 'privateHome') {
    const open = (code) => { const c = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c) navigate(url.private(c), { replace: true }); };
    if (location.hash.length > 1) { open(decodeURIComponent(location.hash.slice(1))); return; } // old links: /private#CODE
    $app.querySelector('#pbOpen').addEventListener('submit', (e) => { e.preventDefault(); open(e.target.elements.namedItem('code').value); });
  }
  if (route.view === 'tracks') {
    $app.querySelector('#q').addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      $app.querySelectorAll('.track').forEach((el) => { el.style.display = el.dataset.name.includes(q) ? '' : 'none'; });
      $app.querySelectorAll('[data-cup]').forEach((c) => { c.style.display = [...c.querySelectorAll('.track')].some((t) => t.style.display !== 'none') ? '' : 'none'; });
    });
  }
  if (route.view === 'track' || route.view === 'players') {
    const go = (country, region) => navigate(route.view === 'track'
      ? url.track(route.id, route.cc, { country, region })
      : url.players(route.cc, { country, region }));
    $app.querySelector('#country').addEventListener('change', (e) => go(e.target.value, route.region));
    $app.querySelector('#region').addEventListener('change', (e) => go(route.country, e.target.value));
  }
}

// ---------- Discord verification ----------
function viewVerify(p) {
  const invite = p.discordInvite || meta.legal.discordInvite;
  document.title = `${tr('Verify your submission', 'Vérifie ton envoi')} | ${meta.legal.siteName}`;
  $app.innerHTML = `
    <div class="page-head"><div><h1>${tr("Verify it's you", 'Vérifie que c’est toi')}</h1><p>${tr(`Your time <b>${esc(p.time)}</b> as <b>${esc(p.player)}</b> is saved. Confirm it with Discord to send it to the moderators.`,
      `Ton temps <b>${esc(p.time)}</b> au nom de <b>${esc(p.player)}</b> est enregistré. Confirme-le avec Discord pour l’envoyer aux modérateurs.`)}</p></div></div>
    <div class="card card-pad form-card verify">
      <ol class="steps">
        <li><span class="step-n">1</span><div><b>${tr('Join our Discord server', 'Rejoins notre serveur Discord')}</b>
          <p class="muted">${tr('A new tab opened with the invitation. Already a member? Skip this step.', 'Un nouvel onglet s’est ouvert avec l’invitation. Déjà membre ? Passe cette étape.')}</p>
          ${invite ? `<a class="btn btn-discord" href="${esc(invite)}" target="_blank" rel="noopener">${DISCORD_ICON}${tr('Join the Discord', 'Rejoindre le Discord')}</a>` : ''}</div></li>
        <li><span class="step-n">2</span><div><b>${tr('Type <code>/verif</code> in any channel', 'Tape <code>/verif</code> dans n’importe quel salon')}</b>
          <p class="muted">${tr('The bot sends you a 6-digit code by private message (valid 10 minutes).', 'Le bot t’envoie un code à 6 chiffres en message privé (valable 10 minutes).')}</p></div></li>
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
          You'll get a Discord DM when it's reviewed.`, `Vérifié en tant que <b>@${esc(data.discordName)}</b>. Ton temps <b>${esc(p.time)}</b> a été envoyé aux modérateurs.
          Tu recevras un message privé Discord une fois qu’il sera vérifié.`)}</div>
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
  // Keep the focus (and the caret) in the field while tapping the keys
  pad.addEventListener('pointerdown', (e) => e.preventDefault());
  pad.addEventListener('click', (e) => {
    const key = e.target.closest('[data-key]')?.dataset.key;
    if (!key) return;
    if (key === 'ok') { input.value = normalizeTime(input.value); input.blur(); return; }
    if (key === 'back') back(); else if (input.value.length < 9) insert(key);
    if (navigator.vibrate) navigator.vibrate(8);
  });
  input.addEventListener('focus', () => { pad.hidden = false; });
  input.addEventListener('blur', () => { pad.hidden = true; input.value = normalizeTime(input.value); });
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
    options.forEach((o) => { o.hidden = Boolean(q) && !o.dataset.name.includes(q); });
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

// ---------- Submission form ----------
async function showSubmit(route) {
  await mePromise;
  const account = me.user ? me.player : null;
  if (me.user && !me.player) { navigate(h('/account'), { replace: true }); return; }
  const pending = session.get('pendingVerify');
  if (pending && !route.fresh && !account) { viewVerify(pending); return; }
  const saved = (() => { try { return JSON.parse(localGet('player', '{}')); } catch { return {}; } })();
  // Combo: the last one used in this browser, else (logged in, other device) the one of the latest time sent with a full combo
  if (account && !(saved.combo && saved.combo.character)) {
    const last = (me.submissions || []).find((x) => R.PART_KINDS.every(([k]) => x[k]));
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
  form.querySelectorAll('.part-picker').forEach(bindTrackPicker);
  bindTimeKeypad(form.querySelector('#time'));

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

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = form.querySelector('#msg'); const btn = form.querySelector('#sendBtn');
    const fd = new FormData(form);
    if (proofMode === 'url') fd.delete('proof_file'); else fd.delete('proof_url');
    const error = (t) => { msg.innerHTML = `<div class="alert alert-err">${esc(t)}</div>`; msg.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    if (!account && !fd.get('country')) return error(tr('Please select your country.', 'Choisis ton pays.'));
    if (!fd.get('track_id')) return error(tr('Please select a track.', 'Choisis un circuit.'));
    const time = normalizeTime(fd.get('time'));
    form.time.value = time; fd.set('time', time);
    if (!/^\d{1,2}:[0-5]\d[.,]\d{3}$/.test(time)) return error(tr('Invalid time. Expected format: 1:45.123', 'Temps invalide. Format attendu : 1:45.123'));
    const parts = ['character', 'body', 'tires', 'glider'].filter((k) => fd.get(k)).length;
    if (parts && parts < 4) return error(tr('Choose the full combo (character, body, tires and glider), or none.', 'Choisis le combo complet (personnage, carrosserie, roues et aile), ou aucun.'));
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
      const combo = Object.fromEntries(['character', 'body', 'tires', 'glider'].map((k) => [k, fd.get(k) || '']));
      localSet('player', JSON.stringify(account ? { ...saved, cc: Number(fd.get('cc')), combo }
        : { player_name: fd.get('player_name'), country: fd.get('country'), cc: Number(fd.get('cc')), combo }));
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
        It will appear on the leaderboard once approved${account ? ': follow it on <a href="/account">your account page</a>' : ''}.`,
        `Temps <b>${esc(data.time)}</b> envoyé aux modérateurs (envoi n°${data.id}).
        Il apparaîtra au classement une fois validé${account ? ` : suis-le sur <a href="${h('/account')}">ta page compte</a>` : ''}.`)}${data.privateCode
  ? ` <a href="${url.private(data.privateCode)}">${tr('Back to the private leaderboard', 'Retour au classement privé')} ›</a>` : ''}</div>`;
      form.time.value = ''; form.proof_url.value = ''; fileInput.value = ''; showFile(); form.comment.value = '';
      msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      if (tab) tab.close();
      error(err.message);
    } finally { btn.disabled = false; btn.textContent = tr('Send for review', 'Envoyer pour validation'); }
  });
}

// ---------- Account page ----------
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
  document.title = `${tr('My account', 'Mon compte')} | ${meta.legal.siteName}`;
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
  const subs = me.submissions || [];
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
            <div class="seg" id="pbCc">${[150, 200].map((c) => `<button type="button" data-v="${c}" class="${c === 150 ? 'on' : ''}">${c}cc</button>`).join('')}</div>
            <input type="hidden" name="cc" value="150"></div>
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

// Logos of the networks of the share window: [colour, SVG path (24×24)]
const SOCIAL_ICONS = {
  X: ['#ffffff', 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z'],
  Facebook: ['#0866ff', 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z'],
  Reddit: ['#ff4500', 'M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z'],
  WhatsApp: ['#25d366', 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z'],
  Bluesky: ['#1185fe', 'M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z'],
  Instagram: ['#ff0069', 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077'],
  TikTok: ['#ffffff', 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z'],
  link: ['#aab4c8', 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z'],
};

// ---------- Share a time (image for Instagram, Snapchat, X, TikTok...) ----------
async function openShare(id, opener) {
  let info;
  try {
    const r = await fetch(`/api/share/${encodeURIComponent(id)}`);
    if (!r.ok) throw new Error();
    info = await r.json();
  } catch { return; }
  document.getElementById('share-modal')?.remove();
  const track = R.trackName(info.track_id);
  const link = `${meta.legal.siteUrl}${url.track(info.track_id, info.cc)}`;
  const rankText = info.rank === 1 ? tr('world record', 'record du monde') : tr(`#${info.rank} of ${info.total}`, `${info.rank}${info.rank === 1 ? 'er' : 'e'} sur ${info.total}`);
  const text = tr(`🏁 ${info.time} on ${track} ${info.cc}cc in Mario Kart 8 Deluxe (${rankText}) by ${info.name} on MK8DX Times`,
    `🏁 ${info.time} sur ${track} ${info.cc}cc dans Mario Kart 8 Deluxe (${rankText}) par ${info.name} sur MK8DX Times`);
  const canNative = typeof navigator.share === 'function';
  const enc = encodeURIComponent;
  const links = [
    ['X', `https://x.com/intent/post?text=${enc(text)}&url=${enc(link)}`],
    ['Instagram', ''],
    ['TikTok', ''],
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${enc(link)}`],
    ['Reddit', `https://www.reddit.com/submit?url=${enc(link)}&title=${enc(text)}`],
    ['WhatsApp', `https://wa.me/?text=${enc(`${text} ${link}`)}`],
    ['Bluesky', `https://bsky.app/intent/compose?text=${enc(`${text} ${link}`)}`],
  ];
  const icon = (n) => `<svg class="share-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="${SOCIAL_ICONS[n][0]}" d="${SOCIAL_ICONS[n][1]}"/></svg>`;
  const box = document.createElement('div');
  box.id = 'share-modal';
  box.className = 'share-overlay';
  box.innerHTML = `<div class="share-box" role="dialog" aria-modal="true" aria-labelledby="share-title">
    <button type="button" class="share-close" aria-label="${tr('Close', 'Fermer')}">×</button>
    <h2 id="share-title">${tr('Share this time', 'Partager ce temps')}</h2>
    <div class="share-formats" role="group" aria-label="${tr('Image format', 'Format de l’image')}">
      <button type="button" data-fmt="post" aria-pressed="true">${tr('Post', 'Post')} <span class="muted small">4:5</span></button>
      <button type="button" data-fmt="story" aria-pressed="false">Story <span class="muted small">9:16</span></button>
    </div>
    <div class="share-preview"><img alt="${esc(tr(`Image of ${info.name}'s time on ${track}`, `Image du temps de ${info.name} sur ${track}`))}"></div>
    <div class="share-actions">
      ${canNative ? `<button type="button" class="btn btn-primary" id="shareNative">${R.SHARE_ICON} ${tr('Share…', 'Partager…')}</button>` : ''}
      <a class="btn ${canNative ? '' : 'btn-primary'}" id="shareDl" download>⬇ ${tr('Download the image', 'Télécharger l’image')}</a>
    </div>
    <div class="share-links">${links.map(([n, href]) => (!href
    ? `<button type="button" class="share-link" id="share${n}"${n === 'Instagram' ? ' aria-expanded="false" aria-controls="shareIgChoice"' : ''}>${icon(n)}<span>${n}</span></button>`
    : `<a class="share-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${icon(n)}<span>${n}</span></a>`)).join('')}
      <button type="button" class="share-link share-copy" id="shareCopy">${icon('link')}<span>${tr('Copy link', 'Copier le lien')}</span></button></div>
    <div class="share-ig" id="shareIgChoice" hidden><span>${icon('Instagram')} ${tr('Post on Instagram as:', 'Publier sur Instagram en :')}</span>
      <button type="button" class="share-link" data-ig="story">Story <span class="muted small">9:16</span></button>
      <button type="button" class="share-link" data-ig="post">Post <span class="muted small">4:5</span></button></div>
    <p class="alert alert-ok share-msg" id="shareMsg" role="status" hidden></p>
    <p class="hint">${tr('Instagram, Snapchat, TikTok: download the image (or use Share… on your phone) and post it from the app. The Story format fits stories.',
      'Instagram, Snapchat, TikTok : télécharge l’image (ou utilise Partager… sur ton téléphone) et publie-la depuis l’appli. Le format Story est fait pour les stories.')}</p>
  </div>`;
  document.body.appendChild(box);
  document.body.classList.add('modal-open');
  const img = box.querySelector('img');
  const dl = box.querySelector('#shareDl');
  let file = null; let fmt = 'post';
  const src = (f, extra = '') => `/share/${info.id}.png?format=${f}&lang=${LANG}${extra}`;
  // The image is fetched ahead, so that the Share button can hand it to the phone right away
  const setFormat = (f) => {
    fmt = f; file = null;
    box.querySelectorAll('[data-fmt]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fmt === f)));
    box.querySelector('.share-preview').classList.toggle('story', f === 'story');
    img.src = src(f);
    dl.href = src(f, '&download=1');
    const want = f;
    if (canNative) fetch(src(f)).then((r) => r.blob()).then((b) => { if (fmt === want) file = new File([b], `mk8dxtimes-${info.id}-${want}.png`, { type: 'image/png' }); }).catch(() => {});
  };
  setFormat('post');
  // Instagram and TikTok have no share link for websites: the image goes to the phone's share menu, or is downloaded
  const files = {};
  if (canNative) ['post', 'story'].forEach((f) => fetch(src(f)).then((r) => r.blob())
    .then((b) => { files[f] = new File([b], `mk8dxtimes-${info.id}-${f}.png`, { type: 'image/png' }); }).catch(() => {}));
  const msg = box.querySelector('#shareMsg');
  const shareImageTo = async (f, openUrl, message) => {
    msg.hidden = true;
    const fl = files[f];
    if (fl && navigator.canShare?.({ files: [fl] })) {
      try { await navigator.share({ files: [fl], text: `${text} ${link}` }); } catch { /* cancelled */ }
      return;
    }
    const a = document.createElement('a');
    a.href = src(f, '&download=1'); a.download = ''; document.body.appendChild(a); a.click(); a.remove();
    if (openUrl) window.open(openUrl, '_blank', 'noopener');
    msg.textContent = message;
    msg.hidden = false;
  };
  box.querySelector('#shareTikTok').addEventListener('click', () => shareImageTo('story', 'https://www.tiktok.com/upload',
    tr('The Story image has been downloaded: add it to your TikTok post (photo), from the app or the TikTok page that just opened.',
      'L’image Story a été téléchargée : ajoute-la à ta publication TikTok (photo), depuis l’appli ou la page TikTok qui vient de s’ouvrir.')));
  const igChoice = box.querySelector('#shareIgChoice');
  const igBtn = box.querySelector('#shareInstagram');
  igBtn.addEventListener('click', () => {
    igChoice.hidden = !igChoice.hidden;
    igBtn.setAttribute('aria-expanded', String(!igChoice.hidden));
    if (!igChoice.hidden) igChoice.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  igChoice.querySelectorAll('[data-ig]').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.ig;
    setFormat(f);
    shareImageTo(f, f === 'post' ? 'https://www.instagram.com/' : null, f === 'post'
      ? tr('The Post image has been downloaded: on Instagram (the page that just opened, or the app), tap + then pick the image.',
        'L’image Post a été téléchargée : sur Instagram (la page qui vient de s’ouvrir, ou l’appli), appuie sur + puis choisis l’image.')
      : tr('The Story image has been downloaded: stories are posted from the Instagram app on your phone (+ then Story).',
        'L’image Story a été téléchargée : les stories se publient depuis l’appli Instagram sur ton téléphone (+ puis Story).'));
  }));
  const close = () => { box.remove(); document.body.classList.remove('modal-open'); document.removeEventListener('keydown', onKey); opener?.focus?.({ preventScroll: true }); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  box.querySelector('.share-close').addEventListener('click', close);
  box.querySelectorAll('[data-fmt]').forEach((b) => b.addEventListener('click', () => setFormat(b.dataset.fmt)));
  box.querySelector('#shareNative')?.addEventListener('click', async () => {
    try {
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: `${text} ${link}` });
      else await navigator.share({ text, url: link });
    } catch { /* cancelled */ }
  });
  const copy = box.querySelector('#shareCopy');
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link); copy.querySelector('span').textContent = tr('Link copied ✓', 'Lien copié ✓'); } catch { prompt(tr('Copy this link:', 'Copie ce lien :'), link); }
  });
  requestAnimationFrame(() => box.querySelector('.share-close').focus({ preventScroll: true }));
}

// ---------- Cookie banner ----------
function showCookieBanner({ reason, next } = {}) {
  document.getElementById('cookie-banner')?.remove();
  const current = consent.get();
  const box = document.createElement('div');
  box.id = 'cookie-banner';
  box.className = 'cookie-banner';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'cookie-title');
  box.innerHTML = `
    <h2 id="cookie-title">🍪 Cookies</h2>
    ${reason === 'login' ? `<p class="cookie-alert">${tr('Logging in with Discord needs a login cookie. Accept cookies to continue.', 'La connexion avec Discord a besoin d’un cookie de connexion. Accepte les cookies pour continuer.')}</p>` : ''}
    <p>${tr("We only use cookies to <b>keep you logged in with Discord</b>, and your browser's storage to <b>remember your player name and country</b> in the form.\n      No tracking, no advertising, no statistics.",
      'Nous utilisons des cookies uniquement pour <b>te garder connecté avec Discord</b>, et le stockage de ton navigateur pour <b>retenir ton pseudo et ton pays</b> dans le formulaire. Aucun pistage, aucune publicité, aucune statistique.')}</p>
    <p class="muted small">${tr("If you refuse, you can still browse and submit times with <code>/verif</code>, but you can't log in.", 'Si tu refuses, tu peux quand même naviguer et envoyer des temps avec <code>/verif</code>, mais pas te connecter.')}
      ${current ? `${tr('Current choice', 'Choix actuel')} : <b>${current === 'accepted' ? tr('accepted', 'accepté') : tr('refused', 'refusé')}</b>. ` : ''}<a href="/privacy#cookies">${tr('Learn more', 'En savoir plus')}</a></p>
    <div class="cookie-actions">
      <button class="btn btn-choice" type="button" data-choice="refused">${tr('Refuse', 'Refuser')}</button>
      <button class="btn btn-choice" type="button" data-choice="accepted">${tr('Accept', 'Accepter')}</button>
    </div>`;
  document.body.appendChild(box);
  // Focus after the next paint: avoids forcing a layout while the page is being built
  requestAnimationFrame(() => box.querySelector(reason === 'login' ? '[data-choice="accepted"]' : '[data-choice]')
    .focus({ preventScroll: true }));
  box.querySelectorAll('[data-choice]').forEach((btn) => btn.addEventListener('click', async () => {
    const value = btn.dataset.choice;
    consent.set(value);
    box.remove();
    if (value === 'accepted') {
      if (next) location.href = next;
      return;
    }
    // Refused: forget what was remembered and log out
    OPTIONAL_KEYS.forEach((k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
    if (me.user) {
      try { await postJson('/auth/logout'); } catch { /* ignore */ }
      await loadMe();
      const route = R.parseRoute(location.pathname, location.search);
      if (route.view === 'account' || route.view === 'submit') render({ scroll: false });
    }
  }));
}

document.getElementById('cookieSettings')?.addEventListener('click', () => showCookieBanner());

// ---------- Admin panel ----------
const nf = (n) => Number(n || 0).toLocaleString('en-US');
const shortDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const ago = (ms) => {
  if (!ms) return '—';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
};

// Single-series bar chart (one value per day): thin bars, recessive grid, hover tooltip, table view
// unit: [singular, plural]
const plural = (n, unit) => (n === 1 ? unit[0] : unit[1]);
function barChart(id, title, rows, unit) {
  const W = 720; const H = 220; const pad = { l: 34, r: 8, t: 12, b: 26 };
  const max = Math.max(1, ...rows.map((r) => r.n));
  const step = Math.max(1, Math.ceil(max / 4));
  const top = step * Math.ceil(max / step);
  const iw = W - pad.l - pad.r; const ih = H - pad.t - pad.b;
  const slot = iw / rows.length; const bw = Math.max(2, slot - 2); // 2px gap between bars
  const y = (v) => pad.t + ih - (v / top) * ih;
  const ticks = []; for (let v = 0; v <= top; v += step) ticks.push(v);
  const total = rows.reduce((a, r) => a + r.n, 0);
  const bars = rows.map((r, i) => {
    const x = pad.l + i * slot + 1; const h = (r.n / top) * ih;
    const radius = Math.min(4, bw / 2, h);
    const path = h > 0
      ? `M${x},${pad.t + ih} v${-(h - radius)} q0,${-radius} ${radius},${-radius} h${bw - 2 * radius} q${radius},0 ${radius},${radius} v${h - radius} z`
      : '';
    return `${path ? `<path d="${path}" class="bar"/>` : ''}<rect class="hit" x="${pad.l + i * slot}" y="${pad.t}" width="${slot}" height="${ih}" data-i="${i}"/>`;
  }).join('');
  const labels = rows.map((r, i) => (i % 5 === 4 || i === rows.length - 1)
    ? `<text x="${pad.l + i * slot + slot / 2}" y="${H - 8}" text-anchor="middle">${shortDay(r.day)}</text>` : '').join('');
  return `<figure class="chart card card-pad" id="${id}">
    <figcaption><b>${title}</b><span class="muted small">${nf(total)} in 30 days</span></figcaption>
    <div class="chart-wrap">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}: ${nf(total)} in the last 30 days">
        ${ticks.map((v) => `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
        ${bars}<g class="xlabels">${labels}</g>
      </svg>
      <div class="chart-tip" hidden></div>
    </div>
    <details class="chart-table"><summary>View as table</summary><div class="table-wrap"><table>
      <thead><tr><th>Day</th><th class="num">${esc(unit[1])}</th></tr></thead>
      <tbody>${rows.slice().reverse().map((r) => `<tr><td>${shortDay(r.day)}</td><td class="num">${r.n}</td></tr>`).join('')}</tbody></table></div></details>
  </figure>`;
}

function bindChart(id, rows, unit) {
  const fig = document.getElementById(id);
  const tip = fig.querySelector('.chart-tip');
  const wrap = fig.querySelector('.chart-wrap');
  fig.querySelectorAll('.hit').forEach((hit) => {
    const show = () => {
      const r = rows[Number(hit.dataset.i)];
      fig.querySelectorAll('.hit.on').forEach((h) => h.classList.remove('on'));
      hit.classList.add('on');
      tip.innerHTML = `<b>${r.n}</b> ${esc(plural(r.n, unit))}<span>${shortDay(r.day)}</span>`;
      tip.hidden = false;
      const box = hit.getBoundingClientRect(); const w = wrap.getBoundingClientRect();
      const left = Math.min(Math.max(box.left - w.left + box.width / 2, 50), w.width - 50);
      tip.style.left = `${left}px`;
    };
    hit.addEventListener('mouseenter', show);
    hit.addEventListener('click', show);
  });
  wrap.addEventListener('mouseleave', () => { tip.hidden = true; fig.querySelectorAll('.hit.on').forEach((h) => h.classList.remove('on')); });
}

async function viewAdmin() {
  document.title = `Admin | ${meta.legal.siteName}`;
  const res = await fetch('/api/admin/stats', { credentials: 'same-origin' });
  if (!res.ok) {
    const p = R.page({ view: 'notfound' }, {});
    $app.innerHTML = p.html; updateHead(p);
    return;
  }
  const st = await res.json();
  const tile = (value, label, note) => `<div class="card stat"><b>${nf(value)}</b><span>${label}</span>${note ? `<em>${note}</em>` : ''}</div>`;
  const trackName = R.trackName;
  const STATUS_LABEL = { pending: '⏳ Pending', approved: '✅ Approved', rejected: '❌ Rejected' };
  $app.innerHTML = `
    <div class="page-head"><div><h1>Admin</h1><p>Updated ${new Date(st.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · only visible to you</p></div>
      <button class="btn" id="refresh" type="button">Refresh</button></div>

    <h2 class="section-title">Logged-in players</h2>
    <div class="stats stats-4">
      ${tile(st.users.online, 'online now', 'active in the last 5 min')}
      ${tile(st.users.active24h, 'active in 24 h')}
      ${tile(st.users.logins24h, 'logins in 24 h')}
      ${tile(st.users.sessions, 'with an open session')}
    </div>

    <h2 class="section-title">Accounts</h2>
    <div class="stats stats-4">
      ${tile(st.accounts.total, 'accounts')}
      ${tile(st.accounts.new24h, 'new in 24 h')}
      ${tile(st.accounts.new7d, 'new in 7 days')}
      ${tile(st.accounts.new30d, 'new in 30 days')}
    </div>

    <h2 class="section-title">Times</h2>
    <div class="stats stats-4">
      ${tile(st.submissions.new24h, 'submitted in 24 h', `${nf(st.submissions.new7d)} in 7 days`)}
      ${tile(st.submissions.pending, 'awaiting review', st.submissions.unverified ? `+ ${nf(st.submissions.unverified)} not verified yet` : '')}
      ${tile(st.submissions.approved, 'approved', `${nf(st.submissions.approved7d)} in 7 days`)}
      ${tile(st.submissions.rejected, 'rejected')}
    </div>
    ${st.storage ? (() => {
    const mb = (b) => (b === null || b === undefined ? '—' : b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1048576))} MB`);
    const low = st.storage.disk.free !== null && st.storage.disk.free < 500 * 1048576;
    return `<h2 class="section-title">Storage</h2>
    <div class="stats stats-4">
      <div class="card stat${low ? ' stat-alert' : ''}"><b>${mb(st.storage.disk.free)}</b><span>free on the disk</span>${st.storage.disk.size ? `<em>of ${mb(st.storage.disk.size)}</em>` : ''}${low ? '<em>⚠️ almost full</em>' : ''}</div>
      <div class="card stat"><b>${mb(st.storage.database.file + st.storage.database.wal)}</b><span>database</span><em>WAL ${mb(st.storage.database.wal)}</em></div>
      <div class="card stat"><b>${mb(st.storage.uploads.bytes)}</b><span>proof files</span><em>${nf(st.storage.uploads.files)} files</em></div>
    </div>`;
  })() : ''}
    ${st.mkc?.enabled ? `<h2 class="section-title">MKCentral <span class="muted small">(cache)</span></h2>
    <div class="stats stats-4">
      ${tile(st.mkc.found, 'players with an MKC profile', `${nf(st.mkc.cached)} Discord accounts checked`)}
      ${tile(st.mkc.waiting, 'not checked yet', st.mkc.stale ? `${nf(st.mkc.stale)} to refresh (> 7 days)` : 'the others are up to date')}
      ${tile(st.mkc.lastHour, 'requests to MKCentral in the last hour', `max ${nf(st.mkc.maxPerHour)} per hour`)}
      <div class="card stat${st.mkc.pausedUntil ? ' stat-alert' : ''}"><b>${st.mkc.pausedUntil ? 'Paused' : 'OK'}</b><span>MKCentral access</span><em>${st.mkc.pausedUntil ? `after an error, until ${new Date(st.mkc.pausedUntil).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : `${nf(st.mkc.errors)} error(s) since the start`}</em></div>
    </div>` : ''}

    <h2 class="section-title">Server update</h2>
    <div id="update-log"><div class="card empty"><b>Loading…</b></div></div>

    <p class="muted small">Leaderboard: ${nf(st.leaderboard.players)} ranked players from ${nf(st.leaderboard.countries)} countries · ${nf(st.submissions.total)} submissions in total.</p>

    <div class="charts">
      ${barChart('chart-subs', 'Times submitted per day', st.perDay.submissions, ['time', 'times'])}
      ${barChart('chart-accounts', 'New accounts per day', st.perDay.accounts, ['account', 'accounts'])}
    </div>

    <div class="account-grid admin-grid">
      <section>
        <h2 class="section-title">Latest accounts</h2>
        ${st.latestAccounts.length ? `<div class="card table-wrap"><table class="stack">
          <thead><tr><th>Player</th><th>Discord</th><th>Created</th><th>Last seen</th></tr></thead>
          <tbody>${st.latestAccounts.map((a) => `<tr>
            <td class="wide nolabel">${R.flag(a.country)}<a class="player-link" href="${url.player(a.name)}">${esc(a.name)}</a></td>
            <td class="muted">${a.discord_name ? `@${esc(a.discord_name)}` : '—'}</td>
            <td class="muted">${esc((a.created || '').slice(0, 10))}</td>
            <td class="muted">${ago(a.last_seen)}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="card empty"><b>No accounts yet</b></div>'}
      </section>
      <section>
        <h2 class="section-title">Most submitted tracks <span class="muted small">(30 days)</span></h2>
        ${st.topTracks.length ? `<div class="card table-wrap"><table>
          <thead><tr><th>Track</th><th>Class</th><th class="num">Times</th></tr></thead>
          <tbody>${st.topTracks.map((t) => `<tr><td><a class="player-link" href="${url.track(t.track_id, t.cc)}">${esc(trackName(t.track_id))}</a></td>
            <td><span class="pill pill-cc">${t.cc}cc</span></td><td class="num">${t.n}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="card empty"><b>No submissions in 30 days</b></div>'}
      </section>
    </div>

    <h2 class="section-title">Latest submissions</h2>
    ${st.latestSubmissions.length ? `<div class="card table-wrap"><table class="stack">
      <thead><tr><th>#</th><th>Player</th><th>Track</th><th class="num">Time</th><th>Status</th><th>Sent</th></tr></thead>
      <tbody>${st.latestSubmissions.map((x) => `<tr>
        <td class="muted">${x.id}</td>
        <td class="wide nolabel">${R.flag(x.country)}${esc(x.player_name)}${x.discord_name ? ` <span class="muted small">@${esc(x.discord_name)}</span>` : ''}</td>
        <td class="wide nolabel"><a class="player-link" href="${url.track(x.track_id, x.cc)}">${esc(trackName(x.track_id))}</a> <span class="pill pill-cc">${x.cc}cc</span></td>
        <td class="num time">${R.fmt(x.time_ms)}</td>
        <td><span class="status status-${x.status}">${x.status === 'pending' && !x.verified ? '🔒 Not verified' : STATUS_LABEL[x.status]}</span></td>
        <td class="muted">${esc(x.created_at.slice(0, 16))}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="card empty"><b>No submissions yet</b></div>'}`;
  stackLabels($app);
  bindChart('chart-subs', st.perDay.submissions, ['time', 'times']);
  bindChart('chart-accounts', st.perDay.accounts, ['account', 'accounts']);
  $app.querySelector('#refresh').addEventListener('click', () => viewAdmin());
  loadUpdateLog();
}

// Tables of the admin page on phones: each row becomes a small card, every cell with its column name
function stackLabels(root) {
  root.querySelectorAll('table.stack').forEach((t) => {
    const names = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { td.dataset.label = names[i] || ''; }));
  });
}

// Last run of scripts/update.sh (nightly cron or by hand): summary, full log, previous runs
const UPDATE_STATUS = {
  ok: ['ok', '✅ Up to date'], warning: ['warn', '⚠️ Done with warnings'],
  failed: ['fail', '❌ Failed'], running: ['run', '⏳ Running'],
};
const MODE_LABEL = { cron: 'Nightly (cron)', manuel: 'By hand (SSH)', admin: 'Admin page' };
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const dur = (s) => (s === null || s === undefined ? '—' : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
function logLineClass(l) {
  if (/^\[[^\]]+\] =====/.test(l)) return 'll-head';
  const m = l.match(/^\[[^\]]+\] (OK|WARN|FAIL|RUN)\b/);
  if (m) return `ll-${m[1].toLowerCase()}`;
  if (/^\[[^\]]+\] (Termine|Abandon)/.test(l)) return 'll-head';
  return 'll-out';
}
// Live follow-up: while a run is going (or just after "Run update now"), the log is fetched again every 2 s.
// The update restarts the site: failed fetches during the restart are expected and simply retried.
const upd = { timer: null, waitFor: undefined, waitUntil: 0, offline: 0 };
function scheduleUpdateLog(ms) { clearTimeout(upd.timer); upd.timer = setTimeout(() => loadUpdateLog(), ms); }

async function startUpdate(btn) {
  if (!confirm('Run the server and site update now?\n\nThe site restarts for a few seconds during the update.')) return;
  btn.disabled = true; btn.textContent = 'Starting…';
  try {
    const res = await fetch('/api/admin/update/start', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(r.error || `Error ${res.status}`);
    upd.waitFor = btn.dataset.last || null; // the new run is the first one started after this one
    upd.waitUntil = Date.now() + 60000;
    loadUpdateLog();
  } catch (err) {
    alert(err.message);
    btn.disabled = false; btn.textContent = 'Run update now';
  }
}

async function loadUpdateLog() {
  const box = $app.querySelector('#update-log');
  clearTimeout(upd.timer);
  if (!box) return; // left the admin page
  const polling = upd.waitFor !== undefined || box.dataset.live === '1';
  let d;
  try {
    const res = await fetch('/api/admin/update-log', { credentials: 'same-origin' });
    if (!res.ok) throw new Error();
    d = await res.json();
    upd.offline = 0;
  } catch {
    if (polling && upd.offline < 150) { // up to 5 min without an answer: the site is restarting
      upd.offline += 1;
      const note = box.querySelector('.update-live');
      if (note) note.textContent = 'Site restarting… reconnecting';
      scheduleUpdateLog(2000);
    } else {
      box.innerHTML = '<div class="card empty"><b>Could not load the update log</b></div>';
    }
    return;
  }
  const L = d.last;
  const waitingNew = upd.waitFor !== undefined && (!L || L.started === upd.waitFor) && Date.now() < upd.waitUntil;
  if (!waitingNew) upd.waitFor = undefined;
  const live = waitingNew || L?.status === 'running';
  box.dataset.live = live ? '1' : '';

  if (!d.available || !L) {
    box.innerHTML = `<div class="card empty"><b>${waitingNew ? '⏳ Starting the update…' : 'No update yet'}</b>${waitingNew ? '' : `The log <code>${esc(d.path)}</code> ${d.available ? 'has no run' : 'does not exist'} yet.`}
      ${waitingNew ? '' : '<p><button class="btn btn-sm" id="update-run" type="button">Run update now</button></p>'}</div>`;
    box.querySelector('#update-run')?.addEventListener('click', (e) => startUpdate(e.currentTarget));
    if (live) scheduleUpdateLog(2000);
    return;
  }

  // keep what the reader is doing: log opened / closed, scrolled up or following the end
  const oldPre = box.querySelector('.update-log');
  const oldDetails = box.querySelector('.update-details');
  const follow = !oldPre || oldPre.scrollTop + oldPre.clientHeight >= oldPre.scrollHeight - 30;
  const oldTop = oldPre ? oldPre.scrollTop : 0;
  const open = oldDetails && box.dataset.run === L.started ? oldDetails.open : (live || L.status !== 'ok');
  box.dataset.run = L.started;

  const [cls, label] = waitingNew ? UPDATE_STATUS.running : (UPDATE_STATUS[L.status] || UPDATE_STATUS.failed);
  const issues = waitingNew ? [] : [...L.fails.map((t) => ['fail', t]), ...L.warnings.map((t) => ['warn', t])];
  box.innerHTML = `
    <div class="card update-card">
      <div class="update-head">
        <span class="update-badge ub-${cls}">${label}</span>
        ${waitingNew ? '<span><b>Starting the update…</b></span>'
    : `<span><b>${when(L.started)}</b> <span class="muted">· ${esc(MODE_LABEL[L.mode] || 'Unknown')} · ${L.status === 'running' ? 'running' : dur(L.duration)}${L.version ? ` · version <code>${esc(L.version)}</code>` : ''}</span></span>`}
        <span class="update-actions">
          ${live ? '<span class="update-live">● Live</span>' : ''}
          <button class="btn btn-sm" id="update-refresh" type="button">Reload</button>
          <button class="btn btn-sm btn-primary" id="update-run" type="button" data-last="${esc(L.started || '')}"${live ? ' disabled' : ''}>${live ? 'Update running…' : 'Run update now'}</button>
        </span>
      </div>
      ${issues.length ? `<ul class="update-issues">${issues.map(([c, t]) => `<li class="ll-${c}">${esc(t)}</li>`).join('')}</ul>` : ''}
      ${waitingNew ? '' : `<details class="update-details"${open ? ' open' : ''}>
        <summary>Full log <span class="muted">(${nf(L.lines.length)} lines)</span></summary>
        <pre class="update-log">${L.lines.map((l) => `<span class="${logLineClass(l)}">${esc(l.replace(/^\[\d{4}-\d\d-\d\d (\d\d:\d\d:\d\d)\]/, '$1'))}</span>`).join('\n')}</pre>
      </details>`}
    </div>
    ${d.history.length ? `<div class="card table-wrap update-history"><table class="stack">
      <thead><tr><th>Previous runs</th><th>Result</th><th>Started by</th><th class="num">Duration</th></tr></thead>
      <tbody>${d.history.map((h) => { const [c, t] = UPDATE_STATUS[h.status] || UPDATE_STATUS.failed; return `<tr>
        <td class="wide nolabel"><b>${when(h.started)}</b></td><td><span class="update-badge ub-${c}">${t}</span>${h.warnings.length ? ` <span class="muted small">${h.warnings.length} warning${h.warnings.length > 1 ? 's' : ''}</span>` : ''}</td>
        <td class="muted">${esc(MODE_LABEL[h.mode] || 'Unknown')}</td><td class="num muted">${dur(h.duration)}</td></tr>`; }).join('')}</tbody></table></div>` : ''}`;
  stackLabels(box);
  const pre = box.querySelector('.update-log');
  if (pre) pre.scrollTop = follow ? pre.scrollHeight : oldTop;
  box.querySelector('#update-refresh').addEventListener('click', () => loadUpdateLog());
  box.querySelector('#update-run').addEventListener('click', (e) => startUpdate(e.currentTarget));
  if (live) scheduleUpdateLog(2000);
}

// ---------- Start ----------
// The server already sent the complete page: only the interactions are attached
(function start() {
  loadMe();
  if (!consent.get()) showCookieBanner();
  const route = R.parseRoute(location.pathname, location.search);
  if (!route.redirect) updateNav(route); // header links that depend on the page (submit button of a track page)
  delete $app.dataset.ssr;
  if (route.view === 'submit') showSubmit(route);
  else if (route.view === 'account') viewAccount(route);
  else if (route.view === 'admin') viewAdmin();
  else if (!route.redirect) bind(route);
}());

// Badge bubbles (render.js): fixed on the screen, under the badge (above it when there is no room), never outside
// the screen. Hidden until placed; follow the badge when the page scrolls.
let badgeHost = null;
document.addEventListener('mouseover', (ev) => placeBadgeTip(ev.target));
document.addEventListener('focusin', (ev) => placeBadgeTip(ev.target));
window.addEventListener('scroll', () => badgeHost && placeBadgeTip(badgeHost), { passive: true });
window.addEventListener('resize', () => badgeHost && placeBadgeTip(badgeHost));
function placeBadgeTip(target) {
  const host = target && target.closest && target.closest('.badge-main, .badge-extra');
  const tip = host && host.querySelector('.badge-tip');
  if (!tip) return;
  badgeHost = host;
  if (getComputedStyle(tip).display === 'none') { tip.classList.remove('placed'); return; }
  const M = 12;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const b = host.getBoundingClientRect();
  const { width, height } = tip.getBoundingClientRect();
  const left = Math.max(M, Math.min(b.left, vw - M - width));
  const below = b.bottom + 8;
  const top = below + height > vh - M && b.top - 8 - height >= M ? b.top - 8 - height : below;
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
  tip.classList.add('placed');
}
