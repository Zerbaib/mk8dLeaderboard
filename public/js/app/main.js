// MK8DX Times — browser code. Pages are rendered by js/shared/render (the same code the server uses to send
// complete HTML to search engines); this file starts the interactions of the page the server sent.
import { consent, R, $app } from './context.js';
import { loadMe, updateNav } from './nav.js';
import { bind } from './router.js';
import { showSubmit } from './submit.js';
import { viewAccount } from './account.js';
import { showCookieBanner } from './cookies.js';
import './badges.js'; // badge bubbles
import './search.js'; // search window
import './time.js'; // time window
import './games.js'; // game window
import { pageview } from './analytics.js'; // visitor statistics (no cookie)
// The admin page is only for the admins: its code (admin, adminTools, adminGrowth, charts) is loaded when it is opened
const viewAdmin = () => import('./admin.js').then((m) => m.viewAdmin());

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
  pageview();
}());

// Service worker (src/views/sw.js): shows a "No connection" page when the site can't be reached
if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => { /* the site works without it */ }));
}

// "3 min ago" dates stay right while the page is open (also after a page change: the router renders new ones)
setInterval(() => {
  document.querySelectorAll('time[data-ago]').forEach((t) => {
    const d = t.getAttribute('datetime');
    if (d) t.textContent = R.agoText(d.slice(0, 19).replace('T', ' '));
  });
}, 60 * 1000);
