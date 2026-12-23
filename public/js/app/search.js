// Search window (magnifier of the header, "/" key): players (server) and tracks (in the browser)
import { R, meta, tr, esc, url } from './context.js';
import { track } from './analytics.js';

let box = null;
let timer = null;
let seq = 0;

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function close() {
  if (!box) return;
  box.remove(); box = null;
  document.body.classList.remove('modal-open');
}

function results(players, tracks, q) {
  const list = box.querySelector('.search-results');
  if (!q) { list.innerHTML = `<p class="muted search-tip">${tr('Type a player name (e.g. a part of it) or a track.', 'Tape un pseudo (ou une partie) ou un circuit.')}</p>`; return; }
  const row = (href, icon, name, extra) => `<li><a href="${href}" class="search-row">${icon}<span class="search-name">${name}</span><span class="muted small">${extra}</span></a></li>`;
  const html = [
    players.length ? `<h3>${tr('Players', 'Joueurs')}</h3><ul>${players.map((p) => row(url.player(p.name, 150), R.flag(p.country), esc(p.name),
      tr(`${p.tracks} time${p.tracks > 1 ? 's' : ''}`, `${p.tracks} temps`))).join('')}</ul>` : '',
    tracks.length ? `<h3>${tr('Tracks', 'Circuits')}</h3><ul>${tracks.map((t) => row(url.track(t.id, 150), R.trackImage(t, 'search-thumb'), esc(t.name), esc(t.cup))).join('')}</ul>` : '',
  ].join('');
  list.innerHTML = html || `<p class="muted search-tip">${tr('No player or track found.', 'Aucun joueur ni circuit trouvé.')}</p>`;
  list.querySelector('a')?.classList.add('on');
}

function search(q) {
  const id = ++seq;
  const n = norm(q.trim());
  const tracks = n ? R.TRACKS.filter((t) => norm(`${t.name} ${t.nameEn || ''}`).includes(n)).slice(0, 5) : [];
  clearTimeout(timer);
  if (!n) { results([], [], ''); return; }
  results(box._players || [], tracks, q); // tracks right away, players when the server answers
  timer = setTimeout(async () => {
    try {
      const r = await fetch(`/api/players/search?q=${encodeURIComponent(q.trim())}&game=${meta.game}`);
      const players = r.ok ? (await r.json()).slice(0, 8) : [];
      if (id !== seq || !box) return;
      box._players = players;
      results(players, tracks, q);
    } catch { /* offline: tracks only */ }
  }, 120);
}

export function openSearch() {
  if (box) return;
  document.getElementById('navToggle')?.getAttribute('aria-expanded') === 'true' && document.getElementById('navToggle').click();
  box = document.createElement('div');
  box.className = 'search-overlay';
  box.innerHTML = `<div class="search-box" role="dialog" aria-modal="true" aria-label="${tr('Search', 'Rechercher')}">
    <div class="search-field"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M10 2a8 8 0 0 1 6.32 12.9l5.39 5.4-1.41 1.4-5.4-5.39A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/></svg>
      <input type="search" placeholder="${tr('Search a player or a track…', 'Chercher un joueur ou un circuit…')}" aria-label="${tr('Search a player or a track', 'Chercher un joueur ou un circuit')}" autocomplete="off" spellcheck="false">
      <kbd>Esc</kbd></div>
    <div class="search-results"></div></div>`;
  document.body.appendChild(box);
  document.body.classList.add('modal-open');
  track('search');
  const input = box.querySelector('input');
  results([], [], '');
  input.addEventListener('input', () => search(input.value));
  input.addEventListener('keydown', (e) => {
    const links = [...box.querySelectorAll('.search-results a')];
    const i = links.findIndex((a) => a.classList.contains('on'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!links.length) return;
      const next = links[(i + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length];
      links.forEach((a) => a.classList.toggle('on', a === next));
      next.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      (links[i] || links[0])?.click();
    }
  });
  box.addEventListener('click', (e) => {
    if (e.target === box) close();
    else if (e.target.closest('a')) { track('search_go', e.target.closest('a').textContent.trim().replace(/\s+/g, ' ')); setTimeout(close); } // the router opens the page
  });
  input.focus();
}

document.addEventListener('click', (e) => { if (e.target.closest('[data-search]')) { e.preventDefault(); openSearch(); } });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && box) { close(); return; }
  if (e.key === '/' && !box && !e.ctrlKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && !document.activeElement?.isContentEditable) {
    e.preventDefault(); openSearch();
  }
});
