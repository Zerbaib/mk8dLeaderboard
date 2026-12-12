// Leaderboard tables: click a column header to sort (again: reverse, third time: back to the ranking),
// the search field above the table filters its rows, the "Show" list keeps the times with a video / splits / combo.
import { tr } from './context.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Sort value of a cell: data-v, a date, a time (1:23.456), a number (1 234, 12/96, 🏆 3), else the text
function value(td) {
  if (!td) return null;
  if (td.dataset.v !== undefined) return Number(td.dataset.v);
  const time = td.querySelector('time[datetime]');
  if (time) return Date.parse(time.getAttribute('datetime'));
  const text = td.textContent.trim();
  if (!text || text === '—') return null;
  const t = text.replace(/[\s\u202f\u00a0]/g, '');
  let m = /^(\d{1,2}):(\d{2})\.(\d{3})/.exec(t);
  if (m) return Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number(m[3]);
  m = /^\+(\d+\.\d+)s?$/.exec(t); // gap
  if (m) return Number(m[1]);
  m = /^(?:🏆)?(\d[\d,]*)(?:\/\d+)?$/.exec(t); // 1,234 · 12/96 · 🏆 3
  if (m) return Number(m[1].replace(/,/g, ''));
  return norm(text);
}

function bindSort(table) {
  const tbody = table.tBodies[0];
  if (!tbody) return;
  const original = [...tbody.rows];
  const ths = [...table.tHead.rows[0].cells];
  ths.forEach((th, col) => {
    if (th.classList.contains('nosort') || !th.textContent.trim()) return;
    th.classList.add('sortable');
    th.tabIndex = 0;
    th.setAttribute('role', 'columnheader');
    th.title = tr('Sort', 'Trier');
    const sort = () => {
      const state = th.getAttribute('aria-sort');
      // Times, ranks, gaps: fastest first; points, records, tracks, dates: biggest first; text: A→Z
      const sample = original.map((r) => value(r.cells[col])).find((v) => v !== null);
      const ascFirst = typeof sample === 'string' || /^(#|time|temps|gap|écart|rank|rang|lap)/i.test(th.textContent.trim());
      const next = !state ? (ascFirst ? 'ascending' : 'descending') : state === (ascFirst ? 'ascending' : 'descending') ? (ascFirst ? 'descending' : 'ascending') : null;
      ths.forEach((x) => x.removeAttribute('aria-sort'));
      let rows = original;
      if (next) {
        th.setAttribute('aria-sort', next);
        const dir = next === 'ascending' ? 1 : -1;
        rows = original.map((r, i) => ({ r, i, v: value(r.cells[col]) })).sort((a, b) => {
          if (a.v === null || b.v === null) return (a.v === null) - (b.v === null) || a.i - b.i; // empty cells last
          if (a.v < b.v) return -dir;
          if (a.v > b.v) return dir;
          return a.i - b.i;
        }).map((x) => x.r);
      }
      tbody.append(...rows);
    };
    th.addEventListener('click', sort);
    th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sort(); } });
  });
}

function bindFilter(root) {
  const tools = root.querySelector('.table-tools');
  const table = root.querySelector('table[data-sort]');
  if (!tools || !table) return;
  const input = tools.querySelector('[data-filter]');
  const has = tools.querySelector('[data-has]');
  const count = tools.querySelector('.table-count');
  const rows = [...table.tBodies[0].rows];
  const texts = new Map(rows.map((r) => [r, norm(r.textContent)]));
  const apply = () => {
    const q = norm(input?.value.trim());
    const need = has?.value;
    let shown = 0;
    rows.forEach((r) => {
      const ok = (!q || texts.get(r).includes(q)) && (!need || (r.dataset.has || '').split(' ').includes(need));
      r.hidden = !ok;
      if (ok) shown += 1;
    });
    if (count) count.textContent = q || need ? tr(`${shown} of ${rows.length}`, `${shown} sur ${rows.length}`) : '';
    let none = table.querySelector('.table-none');
    if (!shown && !none) {
      none = document.createElement('tr'); none.className = 'table-none';
      none.innerHTML = `<td colspan="${table.tHead.rows[0].cells.length}" class="muted">${tr('No match.', 'Aucun résultat.')}</td>`;
      table.tBodies[0].append(none);
    }
    if (none) none.hidden = shown > 0;
  };
  input?.addEventListener('input', apply);
  has?.addEventListener('change', apply);
}

export function bindTables(root) {
  root.querySelectorAll('table[data-sort]').forEach(bindSort);
  bindFilter(root);
}
