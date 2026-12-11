// Share a time: image for Instagram, Snapchat, X, TikTok…
import { R, meta, url, tr, esc, LANG } from './context.js';

// Logos of the networks of the share window: [colour, SVG path (24×24)]
const SOCIAL_ICONS = {
  X: ['#ffffff', 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z'],
  Facebook: ['#0866ff', 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z'],
  Reddit: ['#ff4500', 'M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z'],
  WhatsApp: ['#25d366', 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z'],
  Bluesky: ['#1185fe', 'M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z'],
  Instagram: ['#ff0069', 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077'],
  TikTok: ['#ffffff', 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z'],
  link: ['#aab4c8', 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z'],
};

// ---------- Share a time (image for Instagram, Snapchat, X, TikTok...) ----------
async function openShare(id, opener) {
  let info;
  try {
    const r = await fetch(`/api/share/${encodeURIComponent(id)}`);
    if (!r.ok) throw new Error();
    info = await r.json();
  } catch { return; }
  document.getElementById('share-modal')?.remove();
  const track = R.trackName(info.track_id);
  const link = `${meta.legal.siteUrl}${url.track(info.track_id, info.cc)}`;
  const rankText = info.rank === 1 ? tr('world record', 'record du monde') : tr(`#${info.rank} of ${info.total}`, `${info.rank}${info.rank === 1 ? 'er' : 'e'} sur ${info.total}`);
  const text = tr(`🏁 ${info.time} on ${track} ${info.cc}cc in Mario Kart 8 Deluxe (${rankText}) by ${info.name} on MK8DX Times`,
    `🏁 ${info.time} sur ${track} ${info.cc}cc dans Mario Kart 8 Deluxe (${rankText}) par ${info.name} sur MK8DX Times`);
  const canNative = typeof navigator.share === 'function';
  const enc = encodeURIComponent;
  const links = [
    ['X', `https://x.com/intent/post?text=${enc(text)}&url=${enc(link)}`],
    ['Instagram', ''],
    ['TikTok', ''],
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${enc(link)}`],
    ['Reddit', `https://www.reddit.com/submit?url=${enc(link)}&title=${enc(text)}`],
    ['WhatsApp', `https://wa.me/?text=${enc(`${text} ${link}`)}`],
    ['Bluesky', `https://bsky.app/intent/compose?text=${enc(`${text} ${link}`)}`],
  ];
  const icon = (n) => `<svg class="share-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="${SOCIAL_ICONS[n][0]}" d="${SOCIAL_ICONS[n][1]}"/></svg>`;
  const box = document.createElement('div');
  box.id = 'share-modal';
  box.className = 'share-overlay';
  box.innerHTML = `<div class="share-box" role="dialog" aria-modal="true" aria-labelledby="share-title">
    <button type="button" class="share-close" aria-label="${tr('Close', 'Fermer')}">×</button>
    <h2 id="share-title">${tr('Share this time', 'Partager ce temps')}</h2>
    <div class="share-formats" role="group" aria-label="${tr('Image format', 'Format de l’image')}">
      <button type="button" data-fmt="post" aria-pressed="true">${tr('Post', 'Post')} <span class="muted small">4:5</span></button>
      <button type="button" data-fmt="story" aria-pressed="false">Story <span class="muted small">9:16</span></button>
    </div>
    <div class="share-preview"><img alt="${esc(tr(`Image of ${info.name}'s time on ${track}`, `Image du temps de ${info.name} sur ${track}`))}"></div>
    <div class="share-actions">
      ${canNative ? `<button type="button" class="btn btn-primary" id="shareNative">${R.SHARE_ICON} ${tr('Share…', 'Partager…')}</button>` : ''}
      <a class="btn ${canNative ? '' : 'btn-primary'}" id="shareDl" download>⬇ ${tr('Download the image', 'Télécharger l’image')}</a>
    </div>
    <div class="share-links">${links.map(([n, href]) => (!href
    ? `<button type="button" class="share-link" id="share${n}"${n === 'Instagram' ? ' aria-expanded="false" aria-controls="shareIgChoice"' : ''}>${icon(n)}<span>${n}</span></button>`
    : `<a class="share-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${icon(n)}<span>${n}</span></a>`)).join('')}
      <button type="button" class="share-link share-copy" id="shareCopy">${icon('link')}<span>${tr('Copy link', 'Copier le lien')}</span></button></div>
    <div class="share-ig" id="shareIgChoice" hidden><span>${icon('Instagram')} ${tr('Post on Instagram as:', 'Publier sur Instagram en :')}</span>
      <button type="button" class="share-link" data-ig="story">Story <span class="muted small">9:16</span></button>
      <button type="button" class="share-link" data-ig="post">Post <span class="muted small">4:5</span></button></div>
    <p class="alert alert-ok share-msg" id="shareMsg" role="status" hidden></p>
    <p class="hint">${tr('Instagram, Snapchat, TikTok: download the image (or use Share… on your phone) and post it from the app. The Story format fits stories.',
      'Instagram, Snapchat, TikTok : télécharge l’image (ou utilise Partager… sur ton téléphone) et publie-la depuis l’appli. Le format Story est fait pour les stories.')}</p>
  </div>`;
  document.body.appendChild(box);
  document.body.classList.add('modal-open');
  const img = box.querySelector('img');
  const dl = box.querySelector('#shareDl');
  let file = null; let fmt = 'post';
  const src = (f, extra = '') => `/share/${info.id}.png?format=${f}&lang=${LANG}${extra}`;
  // The image is fetched ahead, so that the Share button can hand it to the phone right away
  const setFormat = (f) => {
    fmt = f; file = null;
    box.querySelectorAll('[data-fmt]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fmt === f)));
    box.querySelector('.share-preview').classList.toggle('story', f === 'story');
    img.src = src(f);
    dl.href = src(f, '&download=1');
    const want = f;
    if (canNative) fetch(src(f)).then((r) => r.blob()).then((b) => { if (fmt === want) file = new File([b], `mk8dxtimes-${info.id}-${want}.png`, { type: 'image/png' }); }).catch(() => {});
  };
  setFormat('post');
  // Instagram and TikTok have no share link for websites: the image goes to the phone's share menu, or is downloaded
  const files = {};
  if (canNative) ['post', 'story'].forEach((f) => fetch(src(f)).then((r) => r.blob())
    .then((b) => { files[f] = new File([b], `mk8dxtimes-${info.id}-${f}.png`, { type: 'image/png' }); }).catch(() => {}));
  const msg = box.querySelector('#shareMsg');
  const shareImageTo = async (f, openUrl, message) => {
    msg.hidden = true;
    const fl = files[f];
    if (fl && navigator.canShare?.({ files: [fl] })) {
      try { await navigator.share({ files: [fl], text: `${text} ${link}` }); } catch { /* cancelled */ }
      return;
    }
    const a = document.createElement('a');
    a.href = src(f, '&download=1'); a.download = ''; document.body.appendChild(a); a.click(); a.remove();
    if (openUrl) window.open(openUrl, '_blank', 'noopener');
    msg.textContent = message;
    msg.hidden = false;
  };
  box.querySelector('#shareTikTok').addEventListener('click', () => shareImageTo('story', 'https://www.tiktok.com/upload',
    tr('The Story image has been downloaded: add it to your TikTok post (photo), from the app or the TikTok page that just opened.',
      'L’image Story a été téléchargée : ajoute-la à ta publication TikTok (photo), depuis l’appli ou la page TikTok qui vient de s’ouvrir.')));
  const igChoice = box.querySelector('#shareIgChoice');
  const igBtn = box.querySelector('#shareInstagram');
  igBtn.addEventListener('click', () => {
    igChoice.hidden = !igChoice.hidden;
    igBtn.setAttribute('aria-expanded', String(!igChoice.hidden));
    if (!igChoice.hidden) igChoice.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  igChoice.querySelectorAll('[data-ig]').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.ig;
    setFormat(f);
    shareImageTo(f, f === 'post' ? 'https://www.instagram.com/' : null, f === 'post'
      ? tr('The Post image has been downloaded: on Instagram (the page that just opened, or the app), tap + then pick the image.',
        'L’image Post a été téléchargée : sur Instagram (la page qui vient de s’ouvrir, ou l’appli), appuie sur + puis choisis l’image.')
      : tr('The Story image has been downloaded: stories are posted from the Instagram app on your phone (+ then Story).',
        'L’image Story a été téléchargée : les stories se publient depuis l’appli Instagram sur ton téléphone (+ puis Story).'));
  }));
  const close = () => { box.remove(); document.body.classList.remove('modal-open'); document.removeEventListener('keydown', onKey); opener?.focus?.({ preventScroll: true }); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  box.querySelector('.share-close').addEventListener('click', close);
  box.querySelectorAll('[data-fmt]').forEach((b) => b.addEventListener('click', () => setFormat(b.dataset.fmt)));
  box.querySelector('#shareNative')?.addEventListener('click', async () => {
    try {
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: `${text} ${link}` });
      else await navigator.share({ text, url: link });
    } catch { /* cancelled */ }
  });
  const copy = box.querySelector('#shareCopy');
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link); copy.querySelector('span').textContent = tr('Link copied ✓', 'Lien copié ✓'); } catch { prompt(tr('Copy this link:', 'Copie ce lien :'), link); }
  });
  requestAnimationFrame(() => box.querySelector('.share-close').focus({ preventScroll: true }));
}

export { openShare };
