// Small single-series charts of the admin page: thin bars or a 2px line, recessive grid, hover / tap tooltip,
// and the same data as a table under each chart. One series per chart: the title names it (no legend).
import { esc } from './context.js';

const nf = (n) => Number(n || 0).toLocaleString('en-US');
const shortDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const store = new Map(); // chart id -> { rows, label, fmt }

// rows: [{ x, v }] (x: a day YYYY-MM-DD or any label). o: { kind: 'bar' | 'line', unit: [one, many], fmt, sub, every }
export function chart(id, title, rows, o = {}) {
  const kind = o.kind || 'bar';
  const fmt = o.fmt || nf;
  const label = (x) => (/^\d{4}-\d\d-\d\d$/.test(x) ? shortDay(x) : String(x));
  const W = 720; const H = 220; const pad = { l: o.tick ? 56 : 44, r: 10, t: 12, b: 26 };
  const vals = rows.map((r) => r.v).filter((v) => v !== null && v !== undefined);
  const hi = Math.max(1, ...vals);
  let lo = 0;
  if (o.zoom && vals.length) { // a line like the member count zooms on its range
    const min = Math.min(...vals);
    if (min > hi * 0.5) lo = Math.max(0, min - Math.max(1, (hi - min) * 0.3));
  }
  const step = niceStep((hi - lo) / 4);
  lo = Math.floor(lo / step) * step;
  const top = lo + step * Math.max(1, Math.ceil((hi - lo) / step));
  const iw = W - pad.l - pad.r; const ih = H - pad.t - pad.b;
  const slot = iw / Math.max(1, rows.length); const bw = Math.max(2, Math.min(28, slot - 2)); // 2px gap between bars
  const y = (v) => pad.t + ih - ((v - lo) / (top - lo)) * ih;
  const ticks = []; for (let v = lo; v <= top + 1e-9; v += step) ticks.push(v);
  let marks = '';
  if (kind === 'bar') {
    marks = rows.map((r, i) => {
      const h = Math.max(0, (r.v || 0) - lo) / (top - lo) * ih;
      if (!h) return '';
      const x = pad.l + i * slot + (slot - bw) / 2; const rad = Math.min(4, bw / 2, h);
      return `<path class="bar" d="M${x},${pad.t + ih} v${-(h - rad)} q0,${-rad} ${rad},${-rad} h${bw - 2 * rad} q${rad},0 ${rad},${rad} v${h - rad} z"/>`;
    }).join('');
  } else {
    const pts = rows.map((r, i) => (r.v === null || r.v === undefined ? null : [pad.l + i * slot + slot / 2, y(r.v)]));
    let d = ''; let pen = false;
    pts.forEach((p) => { if (!p) { pen = false; return; } d += `${pen ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`; pen = true; });
    marks = `<path class="line" d="${d}"/>`;
  }
  const every = o.every || Math.ceil(rows.length / 7);
  const xl = rows.map((r, i) => ((rows.length - 1 - i) % every === 0
    ? `<text x="${pad.l + i * slot + slot / 2}" y="${H - 8}" text-anchor="middle">${esc(label(r.x))}</text>` : '')).join('');
  const hits = rows.map((r, i) => `<rect class="hit" x="${pad.l + i * slot}" y="${pad.t}" width="${slot}" height="${ih}" data-i="${i}"/>`).join('');
  store.set(id, { rows, label, fmt, unit: o.unit || ['', ''], kind, y, slot, pad });
  const total = o.sub ?? '';
  return `<figure class="chart card card-pad" id="${id}">
    <figcaption><b>${esc(title)}</b><span class="muted small">${total}</span></figcaption>
    <div class="chart-wrap">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">
        ${ticks.map((v) => `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${esc((o.tick || short)(v))}</text>`).join('')}
        ${marks}<circle class="dot" r="5" cx="-20" cy="-20" hidden/><g class="xlabels">${xl}</g>${hits}
      </svg>
      <div class="chart-tip" hidden></div>
    </div>
    <details class="chart-table"><summary>View as table</summary><div class="table-wrap"><table>
      <thead><tr><th>${/^\d{4}-/.test(rows[0]?.x || '') ? 'Day' : ''}</th><th class="num">${esc(o.unit ? o.unit[1] : title)}</th></tr></thead>
      <tbody>${rows.slice().reverse().map((r) => `<tr><td>${esc(label(r.x))}</td><td class="num">${r.v === null || r.v === undefined ? '—' : esc(fmt(r.v))}</td></tr>`).join('')}</tbody></table></div></details>
  </figure>`;
}
const niceStep = (raw) => {
  if (raw <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(raw)); const f = raw / p;
  return Math.max(1, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p);
};
const short = (v) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1).replace('.0', '')}k` : String(Math.round(v)));

export function bindCharts(root) {
  root.querySelectorAll('figure.chart[id]').forEach((fig) => {
    const c = store.get(fig.id);
    if (!c) return;
    const tip = fig.querySelector('.chart-tip'); const wrap = fig.querySelector('.chart-wrap'); const dot = fig.querySelector('.dot');
    const show = (hit) => {
      const r = c.rows[Number(hit.dataset.i)];
      fig.querySelectorAll('.hit.on').forEach((h) => h.classList.remove('on'));
      hit.classList.add('on');
      const unit = r.v === 1 ? c.unit[0] : c.unit[1];
      tip.innerHTML = `<b>${r.v === null || r.v === undefined ? '—' : esc(c.fmt(r.v))}</b> ${esc(unit)}<span>${esc(c.label(r.x))}</span>`;
      tip.hidden = false;
      if (c.kind === 'line' && r.v !== null && r.v !== undefined) {
        dot.setAttribute('cx', c.pad.l + Number(hit.dataset.i) * c.slot + c.slot / 2); dot.setAttribute('cy', c.y(r.v)); dot.hidden = false;
      }
      const box = hit.getBoundingClientRect(); const w = wrap.getBoundingClientRect();
      tip.style.left = `${Math.min(Math.max(box.left - w.left + box.width / 2, 60), w.width - 60)}px`;
    };
    fig.querySelectorAll('.hit').forEach((hit) => { hit.addEventListener('mouseenter', () => show(hit)); hit.addEventListener('click', () => show(hit)); });
    wrap.addEventListener('mouseleave', () => { tip.hidden = true; dot.hidden = true; fig.querySelectorAll('.hit.on').forEach((h) => h.classList.remove('on')); });
  });
}

// Horizontal bars for a ranking (top pages, channels...): label, bar, value
export function bars(list, { fmt = nf, empty = 'Nothing yet', link } = {}) {
  if (!list.length) return `<p class="muted small">${empty}</p>`;
  const max = Math.max(1, ...list.map((r) => r.n));
  return `<ul class="hbars">${list.map((r) => `<li><span class="hb-label">${link ? link(r) : esc(r.key)}</span>
    <span class="hb-track"><span class="hb-bar" style="width:${Math.max(1, (r.n / max) * 100).toFixed(1)}%"></span></span>
    <span class="hb-val">${esc(fmt(r.n))}</span></li>`).join('')}</ul>`;
}
