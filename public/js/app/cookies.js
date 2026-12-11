// Cookie banner
import { consent, tr, OPTIONAL_KEYS, postJson, R } from './context.js';
import { me, loadMe } from './nav.js';
import { render } from './router.js';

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

export { showCookieBanner };
