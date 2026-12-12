// Header: logged-in user, account link, menu, language links, active section, title and description of the page
import { esc, tr, LANG, meta, url, h } from './context.js';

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
  window.matchMedia('(min-width: 1341px)').addEventListener('change', (m) => { if (m.matches) closeMenu(); });
})();

export { updateNav, updateHead, me, mePromise, loadMe };
