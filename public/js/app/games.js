// Game window: opened by the game button of the header (or of the menu on phones), to pick another Mario Kart.
// The list comes from src/game/games.js.
import { meta, R, tr, esc } from './context.js';

let box = null;
let opener = null;

function close() {
  if (!box) return;
  box.remove(); box = null;
  document.body.classList.remove('modal-open');
  opener?.focus({ preventScroll: true });
}

function row(g) {
  const current = g.id === meta.game;
  const state = current ? tr('Selected', 'Sélectionné') : g.url ? '' : tr('Coming soon', 'Bientôt');
  const inner = `<span class="game-tag" aria-hidden="true">${esc(g.tag)}</span><span class="game-name">${esc(g.name)}</span>${state ? `<span class="pill">${state}</span>` : ''}`;
  if (current) return `<li><button type="button" class="game-row current" aria-current="true" data-close>${inner}</button></li>`;
  if (g.url) return `<li><a class="game-row" href="${R.LP}${R.LP && g.url === '/' ? '' : esc(g.url)}">${inner}</a></li>`;
  return `<li><button type="button" class="game-row" disabled>${inner}</button></li>`;
}

function open(from) {
  if (box) return;
  // From the phone menu: the menu closes, and the focus comes back to its button
  const toggle = document.getElementById('navToggle');
  const inMenu = toggle?.getAttribute('aria-expanded') === 'true';
  if (inMenu) toggle.click();
  opener = inMenu ? toggle : from;
  box = document.createElement('div');
  box.className = 'share-overlay';
  box.innerHTML = `<div class="share-box game-box" role="dialog" aria-modal="true" aria-labelledby="game-title">
    <button type="button" class="share-close" data-close aria-label="${tr('Close', 'Fermer')}">×</button>
    <h2 id="game-title">${tr('Choose a game', 'Choisir un jeu')}</h2>
    <ul class="game-list">${meta.games.map(row).join('')}</ul></div>`;
  document.body.appendChild(box);
  document.body.classList.add('modal-open');
  box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('[data-close], a')) close(); });
  (box.querySelector('.game-row.current') || box.querySelector('.share-close')).focus();
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-games]');
  if (btn) open(btn);
});
document.addEventListener('keydown', (e) => {
  if (!box) return;
  if (e.key === 'Escape') { close(); return; }
  if (e.key !== 'Tab') return;
  // Tab stays inside the window
  const items = [...box.querySelectorAll('a, button:not(:disabled)')];
  const edge = e.shiftKey ? items[0] : items[items.length - 1];
  if (document.activeElement === edge || !box.contains(document.activeElement)) {
    e.preventDefault();
    (e.shiftKey ? items[items.length - 1] : items[0]).focus();
  }
});
