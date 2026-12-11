// Badge bubbles (js/shared/render/pages/player.js): fixed on the screen, under the badge (above it when there is no room),
// never outside the screen. Hidden until placed; follow the badge when the page scrolls.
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
