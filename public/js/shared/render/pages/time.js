// Time window: the proof video played on the site (YouTube, Twitch, Streamable, Google Drive, uploaded files),
// the lap splits and the combo of one time. Opened from the "View" links of the leaderboards (public/js/app/time.js).
import { esc, fmt, gap } from '../core.js';

// Stored splits: JSON text (from the database) or already an array
export const splitsOf = (r) => {
  if (Array.isArray(r?.splits)) return r.splits;
  try { const a = JSON.parse(r?.splits || 'null'); return Array.isArray(a) && a.length ? a : null; } catch { return null; }
};

// Player for a proof link, or null when the site cannot play it (the link then opens in a new tab).
// host: the site's host name (Twitch only plays on the pages of the sites it is told about).
export function embedOf(href, host = '') {
  if (!href) return null;
  if (/^\/uploads\/[\w.-]+\.(mp4|webm|mov|m4v|mkv)$/i.test(href)) return { kind: 'video', src: href };
  if (/^\/uploads\/[\w.-]+\.(png|jpe?g|webp|gif|avif)$/i.test(href)) return { kind: 'image', src: href };
  let u;
  try { u = new URL(href); } catch { return null; }
  const hostName = u.hostname.replace(/^(www\.|m\.)/, '');
  const startOf = (t) => { const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t || ''); return m ? (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0) : 0; };
  // YouTube: watch?v=, youtu.be/, shorts/, live/, embed/ (privacy-enhanced player, no cookie until played)
  let yt = null;
  if (hostName === 'youtu.be') yt = u.pathname.slice(1).split('/')[0];
  else if (/(^|\.)youtube\.com$/.test(hostName)) yt = u.searchParams.get('v') || (/^\/(shorts|live|embed)\/([\w-]{6,})/.exec(u.pathname) || [])[2];
  if (yt && /^[\w-]{6,20}$/.test(yt)) {
    const start = startOf(u.searchParams.get('t') || u.searchParams.get('start'));
    return { kind: 'iframe', provider: 'YouTube', id: yt, thumb: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`,
      src: `https://www.youtube-nocookie.com/embed/${yt}?rel=0&autoplay=1${start ? `&start=${start}` : ''}` };
  }
  if (/(^|\.)twitch\.tv$/.test(hostName)) {
    const parent = encodeURIComponent(host || 'localhost');
    const video = /^\/videos\/(\d+)/.exec(u.pathname);
    if (video) return { kind: 'iframe', provider: 'Twitch', src: `https://player.twitch.tv/?video=${video[1]}&parent=${parent}&autoplay=true${u.searchParams.get('t') ? `&time=${encodeURIComponent(u.searchParams.get('t'))}` : ''}` };
    const clip = hostName === 'clips.twitch.tv' ? u.pathname.slice(1).split('/')[0] : (/^\/[\w-]+\/clip\/([\w-]+)/.exec(u.pathname) || [])[1];
    if (clip && /^[\w-]+$/.test(clip)) return { kind: 'iframe', provider: 'Twitch', src: `https://clips.twitch.tv/embed?clip=${clip}&parent=${parent}&autoplay=true` };
  }
  if (hostName === 'streamable.com') {
    const id = (/^\/(?:e\/)?(\w+)$/.exec(u.pathname) || [])[1];
    if (id) return { kind: 'iframe', provider: 'Streamable', src: `https://streamable.com/e/${id}?autoplay=1` };
  }
  if (hostName === 'drive.google.com') {
    const id = (/\/file\/d\/([\w-]+)/.exec(u.pathname) || [])[1] || u.searchParams.get('id');
    if (id && /^[\w-]+$/.test(id)) return { kind: 'iframe', provider: 'Google Drive', src: `https://drive.google.com/file/d/${id}/preview` };
  }
  if (/(^|\.)tiktok\.com$/.test(hostName)) {
    const id = (/\/video\/(\d+)/.exec(u.pathname) || [])[1];
    if (id) return { kind: 'iframe', provider: 'TikTok', tall: true, src: `https://www.tiktok.com/embed/v2/${id}` };
  }
  if (hostName === 'instagram.com') {
    const id = (/^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/.exec(u.pathname) || [])[2];
    if (id) return { kind: 'iframe', provider: 'Instagram', tall: true, src: `https://www.instagram.com/p/${id}/embed/` };
  }
  if (hostName === 'medal.tv') {
    const id = (/\/clips?\/([\w-]+)/.exec(u.pathname) || [])[1];
    if (id) return { kind: 'iframe', provider: 'Medal', src: `https://medal.tv/clip/${id}?autoplay=1` };
  }
  if (u.protocol !== 'https:') return null;
  // Image hosts: imgur, Gyazo, Discord attachments, X / Twitter pictures, Dropbox, and any link to an image or video file
  if (hostName === 'imgur.com' && /^\/[a-zA-Z0-9]{5,8}$/.test(u.pathname)) return { kind: 'image', src: `https://i.imgur.com${u.pathname}.png` };
  if (hostName === 'gyazo.com' && /^\/[a-f0-9]{32}$/.test(u.pathname)) return { kind: 'image', src: `https://i.gyazo.com${u.pathname}.png` };
  if (hostName === 'pbs.twimg.com' && u.pathname.startsWith('/media/')) return { kind: 'image', src: href };
  if (hostName === 'dropbox.com' && /\.(png|jpe?g|webp|gif|mp4|webm|mov)$/i.test(u.pathname)) {
    const raw = new URL(href); raw.searchParams.delete('dl'); raw.searchParams.set('raw', '1');
    return { kind: /\.(mp4|webm|mov)$/i.test(u.pathname) ? 'video' : 'image', src: raw.toString() };
  }
  if (/\.(png|jpe?g|webp|gif|avif)$/i.test(u.pathname)) return { kind: 'image', src: href };
  if (/\.(mp4|webm|mov|m4v)$/i.test(u.pathname)) return { kind: 'video', src: href };
  return null;
}

export default function timePages(ctx) {
  const { tr, flag, url, trackById, PART_KINDS, partIcon, partById, hasCombo, ago, proofHref, SHARE_ICON, secs } = ctx;

  // The player: an image, a video, or a click-to-play cover for the iframes (nothing is loaded from the
  // video site before the click)
  function proofPlayer(href, host) {
    const e = embedOf(href, host);
    if (!e) return '';
    if (e.kind === 'image') return `<div class="tw-media"><a href="${esc(e.src)}" target="_blank" rel="noopener noreferrer nofollow" title="${tr('Full size', 'Taille réelle')}"><img src="${esc(e.src)}" alt="${tr('Proof screenshot', 'Capture de la preuve')}" referrerpolicy="no-referrer"></a></div>`;
    if (e.kind === 'video') return `<div class="tw-media"><video src="${esc(e.src)}" controls playsinline preload="metadata"></video></div>`;
    return `<div class="tw-media tw-video${e.tall ? ' tw-tall' : ''}"><button type="button" class="tw-play" data-embed="${esc(e.src)}" aria-label="${tr(`Play the video (${e.provider})`, `Lire la vidéo (${e.provider})`)}">
      ${e.thumb ? `<img src="${esc(e.thumb)}" alt="" loading="lazy">` : ''}<span class="tw-play-btn" aria-hidden="true">▶</span>
      <span class="tw-provider">${esc(e.provider)}${e.thumb ? '' : ` · ${tr('click to play', 'clique pour lire')}`}</span></button></div>`;
  }

  // Lap splits: one row per lap, the fastest lap of the time and the best lap on the track (all times)
  function splitsTable(splits, bestLaps = []) {
    if (!splits) return '';
    const fastest = Math.min(...splits);
    const max = Math.max(...splits);
    return `<table class="tw-laps"><thead><tr><th>${tr('Lap', 'Tour')}</th><th class="num">${tr('Time', 'Temps')}</th><th class="hide-xs"></th><th class="num"><span class="hide-xs">${tr('Best lap on the track', 'Meilleur tour du circuit')}</span><span class="show-xs">${tr('Best', 'Meilleur')}</span></th></tr></thead><tbody>
      ${splits.map((ms, i) => {
    const best = bestLaps[i];
    const isBest = best && ms <= best;
    return `<tr class="${isBest ? 'lap-record' : ms === fastest ? 'lap-fast' : ''}"><td>${tr('Lap', 'Tour')} ${i + 1}</td>
        <td class="num time">${secs(ms).replace('s', '')}</td>
        <td class="hide-xs"><span class="lap-bar" style="--w:${Math.max(8, Math.round(100 * (ms / max) ** 6))}%"></span></td>
        <td class="num">${best ? (isBest ? `<span class="pill pill-lap">${tr('Best lap', 'Meilleur tour')}</span>` : `<span class="muted">${secs(best).replace('s', '')}</span> <span class="gap">+${((ms - best) / 1000).toFixed(3)}</span>`) : ''}</td></tr>`;
  }).join('')}</tbody></table>`;
  }

  // Lap splits under a time in a leaderboard (best lap of the board in purple)
  function splitsLine(r, bestLaps = []) {
    const s = splitsOf(r);
    if (!s) return '';
    return `<span class="splits" title="${tr('Lap splits', 'Temps au tour')}">${s.map((ms, i) => `<span class="${bestLaps[i] && ms <= bestLaps[i] ? 'lap-best' : ''}">${secs(ms).replace('s', '')}</span>`).join('')}</span>`;
  }

  // Best lap of each lap number among the rows of a leaderboard
  function bestLapsOf(rows) {
    const all = rows.map(splitsOf).filter(Boolean);
    const n = Math.max(0, ...all.map((l) => l.length));
    return Array.from({ length: n }, (_, i) => Math.min(...all.map((l) => l[i] ?? Infinity)));
  }

  // Content of the time window. info: /api/time/:id
  function timeWindow(info, host) {
    const t = trackById[info.track_id];
    const href = proofHref(info);
    const player = proofPlayer(href, host);
    const splits = splitsOf(info);
    const rankText = info.rank === 1 ? tr('World record', 'Record du monde') : `#${info.rank} / ${info.total}`;
    return `<div class="tw-head">
        <div><h2 id="tw-title">${flag(info.country)}<a class="player-link" href="${url.player(info.name, info.cc)}">${esc(info.name)}</a></h2>
          <p class="muted"><a class="player-link" href="${url.track(info.track_id, info.cc)}">${esc(t ? t.name : info.track_id)}</a> · ${info.cc}cc · ${ago(info.created_at)}</p></div>
        <div class="tw-time"><b class="time">${fmt(info.time_ms)}</b><span class="${info.rank === 1 ? 'pill pill-wr' : 'muted'}">${rankText}${info.rank !== 1 ? ` · ${gap(info.time_ms, info.wr_ms)}` : ''}</span></div>
      </div>
      ${player || (href ? `<a class="tw-external" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow">${tr('This proof cannot be played here: open it', 'Cette preuve ne peut pas être lue ici : l’ouvrir')} ↗</a>` : '')}
      ${splits ? `<h3>${tr('Lap splits', 'Temps au tour')}</h3>${splitsTable(splits, info.best_laps)}` : ''}
      ${hasCombo(info) ? `<h3>Combo</h3><div class="tw-combo">${PART_KINDS.map(([k, label]) => (info[k] ? `<span class="tw-part">${partIcon(info[k], 'part part-lg')}<span><span class="muted small">${label}</span><b>${esc(partById[info[k]]?.name || '')}</b></span></span>` : '')).join('')}</div>` : ''}
      <div class="tw-actions">${href ? `<a class="btn btn-sm" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow">${tr('Open the original', 'Ouvrir l’original')} ↗</a>` : ''}
        <button type="button" class="btn btn-sm" data-share="${info.id}">${SHARE_ICON} ${tr('Share', 'Partager')}</button></div>`;
  }

  return { proofPlayer, splitsTable, splitsLine, bestLapsOf, timeWindow, embedOf, splitsOf };
}
