// Pages filled in by the browser (account, admin) and the "page not found" page

export default function accountPages(ctx) {
  const { tr, suffix, SITE, empty, h } = ctx;

  // Personal page: the browser fills it in (js/app/account.js), search engines do not index it
  function account() {
    return {
      title: `${tr('My account', 'Mon compte')}${suffix}`, description: tr(`Log in to ${SITE} with Discord.`, `Connexion à ${SITE} avec Discord.`), crumbs: [], noindex: true,
      html: `<div class="page-head"><div><h1>${tr('My account', 'Mon compte')}</h1><p>${tr('Loading…', 'Chargement…')}</p></div></div>`,
    };
  }

  // Private page filled in by the browser for admins only; looks like any other missing page otherwise
  function admin() {
    return {
      title: `Admin${suffix}`, description: 'Admin', crumbs: [], noindex: true,
      html: '<div class="page-head"><div><h1>Admin</h1><p>Loading…</p></div></div>',
    };
  }

  function notfound() {
    return {
      title: `${tr('Page not found', 'Page introuvable')}${suffix}`, description: tr('This page does not exist.', 'Cette page n’existe pas.'), crumbs: [], noindex: true,
      html: `<div class="page-head"><div><h1>${tr('Page not found', 'Page introuvable')}</h1></div></div>${empty(tr('This page does not exist', 'Cette page n’existe pas'), ` <a href="${h('/')}">${tr('Back to the home page', 'Retour à l’accueil')}</a>`)}`,
    };
  }


  return { account, admin, notfound };
}
