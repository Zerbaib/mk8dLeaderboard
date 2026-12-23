// Navigation without reloading: links, back button, page data, events attached to each page
import { consent, LANG, R, $app, tr, esc, meta, url, postJson } from './context.js';
import { updateNav, updateHead, me, mePromise } from './nav.js';
import { showSubmit } from './submit.js';
import { viewAccount } from './account.js';
import { openShare } from './share.js';
import { openTime } from './time.js';
import { bindTables } from './tables.js';
import { showCookieBanner } from './cookies.js';
import { pageview } from './analytics.js';
// The admin page is only for the admins: its code (admin, adminTools, adminGrowth, charts) is loaded when it is opened
const viewAdmin = () => import('./admin.js').then((m) => m.viewAdmin());

// The pages of another language or another game have their own texts, tracks and menu: opened with a full page load
const samePages = (pathname) => {
  if ((/^\/fr(\/|$)/.test(pathname) ? 'fr' : 'en') !== LANG) return false;
  const first = pathname.replace(/^\/fr(?=\/|$)/, '').split('/')[1];
  const game = meta.games.find((g) => g.url && g.url !== '/' && g.url === `/${first}`) || meta.games.find((g) => g.url === '/');
  return game.id === meta.game;
};

function navigate(href, { replace = false } = {}) {
  if (!samePages(new URL(href, location.href).pathname)) { if (replace) location.replace(href); else location.assign(href); return; }
  if (replace) history.replaceState(null, '', href); else history.pushState(null, '', href);
  render({ scroll: !replace });
}

document.addEventListener('click', (e) => {
  const share = e.target.closest('[data-share]');
  if (share) { e.preventDefault(); openShare(share.dataset.share, share); return; }
  // "View" of a time: the time window (a new tab with the proof itself on Ctrl / middle click)
  const time = e.target.closest('a[data-time]');
  if (time && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); openTime(time.dataset.time, time); return; }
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
  if (!samePages(new URL(href, location.href).pathname)) return;
  e.preventDefault();
  if (href !== location.pathname + location.search) navigate(href);
});
window.addEventListener('popstate', () => {
  // Back to a page of another language or game: reload it
  if (!samePages(location.pathname)) { location.reload(); return; }
  render({ scroll: false });
});

let renderId = 0;
async function render({ scroll = true } = {}) {
  const id = ++renderId;
  let route = R.parseRoute(location.pathname, location.search);
  if (route.redirect && !samePages(route.redirect.split('?')[0])) { location.replace(route.redirect); return; }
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
  if (id === renderId) pageview();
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
    try { await navigator.share({ title, text: tr(`Join my ${R.GAME.name} private leaderboard "${title}"`, `Rejoins mon classement privé ${R.GAME.name} « ${title} »`), url: link }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(link);
    const old = button.innerHTML; button.textContent = tr('Link copied ✓', 'Lien copié ✓'); setTimeout(() => { button.innerHTML = old; }, 2000);
  } catch { prompt(tr('Copy this link:', 'Copie ce lien :'), link); }
}

// ---------- Interactions of each page ----------
function bind(route) {
  bindTables($app); // sortable columns, filters above the tables
  // Moderation: an admin can remove the profile picture of a player. Waits for /api/me (still loading right after
  // the page opens), then puts the button under the page head, so it never covers the badges.
  if (route.view === 'player') {
    const img = $app.querySelector('img.avatar-img[data-player]');
    if (img) {
      (mePromise || Promise.resolve(me)).then((m) => {
        if (!m || !m.isAdmin || !img.isConnected || $app.querySelector('.avatar-mod')) return;
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'btn btn-danger btn-sm avatar-mod'; btn.textContent = tr('Remove picture (admin)', 'Retirer la photo (admin)');
        $app.querySelector('.page-head')?.insertAdjacentElement('afterend', btn);
        btn.addEventListener('click', async () => {
          if (!window.confirm(tr('Remove the profile picture of this player?', 'Retirer la photo de profil de ce joueur ?'))) return;
          try { await postJson(`/api/admin/player/${img.dataset.player}/avatar/remove`); render({ scroll: false }); } catch (e) { alert(e.message); }
        });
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

export { navigate, render, bind };
