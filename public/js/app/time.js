// Time window: opened by the "View" links of the leaderboards (data-time="<id>"): the proof played on the site,
// the lap splits and the combo. The video sites are only contacted when the visitor clicks play.
import { R, tr } from './context.js';

let lastFocus = null;

function close() {
  const box = document.getElementById('time-modal');
  if (!box) return;
  box.remove();
  document.body.classList.remove('modal-open');
  lastFocus?.focus?.();
}

export async function openTime(id, opener) {
  lastFocus = opener || document.activeElement;
  close();
  const box = document.createElement('div');
  box.id = 'time-modal';
  box.className = 'share-overlay';
  box.innerHTML = `<div class="share-box time-box" role="dialog" aria-modal="true" aria-labelledby="tw-title">
    <button type="button" class="share-close" aria-label="${tr('Close', 'Fermer')}">×</button>
    <div class="tw-body"><p class="muted">${tr('Loading…', 'Chargement…')}</p></div></div>`;
  document.body.appendChild(box);
  document.body.classList.add('modal-open');
  box.addEventListener('click', (e) => {
    if (e.target === box || e.target.closest('.share-close')) { close(); return; }
    // Links to another page of the site close the window (the router opens the page)
    if (e.target.closest('a[href^="/"]')) close();
  });
  box.querySelector('.share-close').focus();
  try {
    const r = await fetch(`/api/time/${encodeURIComponent(id)}`);
    if (!r.ok) throw new Error();
    const info = await r.json();
    if (!document.body.contains(box)) return;
    box.querySelector('.tw-body').innerHTML = R.timeWindow(info, location.hostname);
  } catch {
    box.querySelector('.tw-body').innerHTML = `<p>${tr('Could not load this time.', 'Impossible de charger ce temps.')}</p>`;
  }
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.getElementById('time-modal')) close(); });

// Click-to-play covers (time window and record video of a track page): the iframe replaces the cover only now,
// so nothing is requested from YouTube / Twitch before the click
document.addEventListener('click', (e) => {
  const play = e.target.closest('[data-embed]');
  if (!play) return;
  const frame = document.createElement('iframe');
  frame.src = play.dataset.embed;
  frame.title = play.getAttribute('aria-label') || 'Video';
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  play.replaceWith(frame);
});
