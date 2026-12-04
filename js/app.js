import { loadState, saveState, clearState, requestPersistence } from './store.js';
import { closePendingDays } from './core/day.js';
import { todayISO, migrateState, addDays } from './core/state.js';
import { levelFromXp, RECIDIVISM_NAMES } from './core/progress.js';
import { stageInfo } from './core/scale.js';
import { DIM_LABELS, DIMENSIONS } from './core/rank.js';
import { missingCategories } from './core/evaluation.js';
import { toast, esc } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { renderCalibration, resetCalibrationDraft } from './ui/calibration.js';
import { renderStatus } from './ui/status.js';
import { renderMissions, stopMissionTimers } from './ui/missions.js';
import { renderTraining } from './ui/training.js';
import { renderTasks } from './ui/tasks.js';
import { renderMore } from './ui/more.js';

const VIEWS = { status: renderStatus, missoes: renderMissions, treino: renderTraining, tarefas: renderTasks, mais: renderMore };
const NAV = [['status', 'Status'], ['missoes', 'Missões'], ['treino', 'Treino'], ['tarefas', 'Tarefas'], ['mais', 'Mais']];
const main = document.getElementById('view');
const nav = document.getElementById('nav');
const topLevel = document.getElementById('topLevel');
const ticker = document.getElementById('ticker');

nav.innerHTML = NAV.map(([r, label]) => `<a href="#${r}" aria-label="${label}" title="${label}">${icon(r)}</a>`).join('');

const ctx = {
  state: null,
  today: () => todayISO(),
  set(next, msg) {
    ctx.state = next;
    saveState(next).catch(e => { console.error('[kage] falha ao salvar', e); toast('Não foi possível salvar. Exporte um backup.'); });
    updateChrome();
    if (msg) toast(msg);
  },
  go(route) {
    if (location.hash !== `#${route}`) location.hash = route; else render();
  },
  closePending(state) { return closePendingDays(migrateState(state), todayISO()); },
  async reset() {
    await clearState();
    resetCalibrationDraft();
    ctx.state = null;
    render();
  },
};

/** Mensagens da linha do Sistema, com dados reais. */
function tickerText(s) {
  const today = todayISO();
  const info = stageInfo(s.overall.stage);
  const day = s.days[today];
  const ms = day ? day.missions.filter(m => ['obrigatoria', 'equilibrio', 'extra'].includes(m.kind)) : [];
  const parts = [
    '&gt;&gt; <b>SYS.ONLINE</b>',
    `CAÇADOR: ${esc((s.hunterName || 'Sem nome').toUpperCase())}`,
    `RANK ${info.className}·${String(info.stage).padStart(2, '0')}${s.overall.provisional ? ' (PROV.)' : ''}`,
    `SEQ ${s.streak}`,
    `XP ${s.xpTotal.toLocaleString('pt-BR')}`,
    `MISSÕES ${ms.filter(m => m.done).length}/${ms.length}`,
  ];
  const alerts = [];
  if (s.penalty) alerts.push('ZONA DE PENALIDADE ATIVA');
  else if (s.recidivism >= 1) alerts.push(`REINCIDÊNCIA: ${RECIDIVISM_NAMES[s.recidivism].toUpperCase()}`);
  if (s.overall.balance !== 'ok' && s.overall.weakest) alerts.push(`DESEQUILÍBRIO: ${DIM_LABELS[s.overall.weakest].toUpperCase()}`);
  const sealed = DIMENSIONS.filter(d => s.sealed[d]);
  if (sealed.length) alerts.push(`SELADO: ${sealed.map(d => DIM_LABELS[d].toUpperCase()).join(', ')}`);
  const pend = missingCategories(s).length;
  if (pend) alerts.push(`${pend} TESTE${pend > 1 ? 'S' : ''} PENDENTE${pend > 1 ? 'S' : ''}`);
  if (s.xpDebt) alerts.push(`DÍVIDA ${s.xpDebt} XP`);
  return [...parts, ...alerts.map(a => `<span class="alert">⚠ ${a}</span>`), '▲▲'].join(' // ');
}

function updateChrome() {
  const s = ctx.state;
  nav.style.display = s ? '' : 'none';
  ticker.style.display = s ? '' : 'none';
  document.body.classList.toggle('danger', !!s && s.recidivism >= 4);
  if (!s) { topLevel.innerHTML = ''; return; }
  const lv = levelFromXp(s.xp);
  topLevel.innerHTML = `NÍVEL <span class="lvl-ring" style="--p:${Math.round((lv.into / lv.need) * 100)}"><span>${lv.level}</span></span>`;
  const text = tickerText(s);
  if (ticker.dataset.text !== text) {
    ticker.dataset.text = text;
    ticker.innerHTML = `<span class="ticker-track"><span>${text}</span><span aria-hidden="true">${text}</span></span>`;
  }
}

function render() {
  stopMissionTimers();
  updateChrome();
  if (!ctx.state) { renderCalibration(ctx, main); return; }
  const route = (location.hash || '#status').slice(1);
  const view = VIEWS[route] ? route : 'status';
  [...nav.querySelectorAll('a')].forEach(a => a.classList.toggle('active', a.getAttribute('href') === `#${view}`));
  Promise.resolve(VIEWS[view](ctx, main)).catch(e => {
    console.error('[kage] erro na tela', view, e);
    main.innerHTML = `<div class="window danger"><div class="window-title">Erro</div><p>Erro ao abrir a tela: ${esc(e.message)}</p></div>`;
  });
}

// Fecha os dias pendentes quando o app volta ao primeiro plano (ex.: virou a meia-noite).
function refreshDay() {
  if (!ctx.state) return;
  const today = todayISO();
  if (ctx.state.days[today] && ctx.state.lastClosed >= addDays(today, -1)) return;
  const before = ctx.state;
  ctx.set(closePendingDays(before, today));
  if (ctx.state.recidivism > before.recidivism) toast('Missões não cumpridas. O Sistema registrou a falha.', 4000);
  render();
}

async function boot() {
  try {
    ctx.state = await loadState();
  } catch (e) {
    console.error('[kage] falha ao carregar', e);
    ctx.state = null;
  }
  if (ctx.state) {
    ctx.state = closePendingDays(migrateState(ctx.state), todayISO());
    await saveState(ctx.state);
  }
  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshDay(); });
  render();
  requestPersistence();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('[kage] SW', e));
}

boot();
