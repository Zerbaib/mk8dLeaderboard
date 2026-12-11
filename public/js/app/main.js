// MK8DX Times — browser code. Pages are rendered by js/shared/render (the same code the server uses to send
// complete HTML to search engines); this file starts the interactions of the page the server sent.
import { consent, R, $app } from './context.js';
import { loadMe, updateNav } from './nav.js';
import { bind } from './router.js';
import { showSubmit } from './submit.js';
import { viewAccount } from './account.js';
import { showCookieBanner } from './cookies.js';
import { viewAdmin } from './admin.js';
import './badges.js'; // badge bubbles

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
