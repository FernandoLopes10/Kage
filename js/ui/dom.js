// Utilitários de interface.
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function brDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** Índices dos dias na ordem de exibição (segunda a domingo). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function toast(msg, ms = 2600) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/** Lê um número de um input; vazio → undefined; vírgula aceita como decimal. */
export function num(el) {
  if (!el) return undefined;
  const v = String(el.value).trim().replace(',', '.');
  if (v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

/** "mm:ss" ou minutos → segundos. */
export function parseTime(text) {
  const t = String(text || '').trim();
  if (!t) return undefined;
  if (t.includes(':')) {
    const [m, s] = t.split(':').map(Number);
    return Number.isFinite(m) && Number.isFinite(s) ? m * 60 + s : NaN;
  }
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 60) : NaN;
}

export function $(sel, root = document) { return root.querySelector(sel); }
export function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }
