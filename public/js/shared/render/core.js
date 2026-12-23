// MK8DX Times — helpers of the page rendering that don't depend on the language
// (shared by the server and the browser: plain ES module, no dependency)
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function fmt(ms) {
  const m = Math.floor(ms / 60000); const s = Math.floor((ms % 60000) / 1000); const x = ms % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(x).padStart(3, '0')}`;
}
export const gap = (ms, wr) => (ms === wr ? '' : `+${((ms - wr) / 1000).toFixed(3)}`);

export const DISCORD_ICON = '<svg class="btn-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.44.87-.6 1.25a18.27 18.27 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.74 19.74 0 0 0-4.89 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.89.08.08 0 0 1-.01-.13l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01l.37.29a.08.08 0 0 1-.01.13c-.6.35-1.22.65-1.87.89a.08.08 0 0 0-.04.11c.36.7.78 1.36 1.23 1.99a.08.08 0 0 0 .08.03 19.84 19.84 0 0 0 6-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03zM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42zm7.97 0c-1.18 0-2.15-1.08-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42z"/></svg>';
export const REGION_ICONS = { europe: '🌍', africa: '🌍', 'north-america': '🌎', 'south-america': '🌎', asia: '🌏', oceania: '🌏' };
export const CUP_COLORS = ['#e5352b', '#ff8a00', '#ffc928', '#a855f7', '#2d8cff', '#ffd34d', '#2ecc71', '#f97316', '#38bdf8', '#eab308', '#22c55e', '#f43f5e',
  '#fbbf24', '#ec4899', '#a3e635', '#60a5fa', '#94a3b8', '#818cf8', '#fb7185', '#34d399', '#c084fc', '#f472b6', '#d97706', '#4ade80'];

// ---------- URLs ----------
export const withQuery = (path, params) => {
  const q = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false);
  return q.length ? `${path}?${q.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}` : path;
};
// P is the start of the addresses: language then game ('', '/fr', '/mk8', '/fr/mk8').
// trackPath(id): address of a track, without its engine class
// ccs: engine classes of the game (an address never has a class it does not have)
export const makeUrl = (P, trackPath, ccs = [150, 200]) => {
  const ccParam = (cc) => (Number(cc) === 200 && ccs.includes(200) ? 200 : undefined); // 150cc is the default, no parameter
  return {
    home: () => P || '/',
    tracks: (cc) => withQuery(`${P}/tracks`, { cc: ccParam(cc) }),
    track: (id, cc = 150, f = {}) => withQuery(`${trackPath(id)}/${Number(cc) === 200 ? 200 : 150}cc`, { country: f.country, region: f.region }),
    players: (cc, f = {}) => withQuery(`${P}/players`, { cc: ccParam(cc), country: f.country, region: f.region }),
    // Player pages use the name (lowercase): /player/zerbaib
    player: (name, cc) => withQuery(`${P}/player/${encodeURIComponent(String(name).toLowerCase())}`, { cc: ccParam(cc) }),
    countries: (cc) => withQuery(`${P}/countries`, { cc: ccParam(cc) }),
    regions: (cc) => withQuery(`${P}/regions`, { cc: ccParam(cc) }),
    submit: (track, privateCode, event, cc) => withQuery(`${P}/submit`, { track: track && trackPath(track).split('/').pop(), cc: ccs.length > 1 && ccs.includes(Number(cc)) ? Number(cc) : undefined, private: privateCode, event }),
    private: (code) => (code ? `${P}/private/${encodeURIComponent(code)}` : `${P}/private`),
  };
};
