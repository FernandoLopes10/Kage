import { loadState, saveState, clearState, requestPersistence } from './store.js';
import { closePendingDays } from './core/day.js';
import { todayISO } from './core/state.js';
import { levelFromXp } from './core/progress.js';
import { stageInfo } from './core/scale.js';
import { toast, esc } from './ui/dom.js';
import { renderCalibration, resetCalibrationDraft } from './ui/calibration.js';
import { renderStatus } from './ui/status.js';
import { renderMissions, stopMissionTimers } from './ui/missions.js';
import { renderTraining } from './ui/training.js';
import { renderTasks } from './ui/tasks.js';
import { renderMore } from './ui/more.js';

const VIEWS = { status: renderStatus, missoes: renderMissions, treino: renderTraining, tarefas: renderTasks, mais: renderMore };
const main = document.getElementById('view');
const nav = document.getElementById('nav');
const topLevel = document.getElementById('topLevel');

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
  closePending(state) { return closePendingDays(state, todayISO()); },
  async reset() {
    await clearState();
    resetCalibrationDraft();
    ctx.state = null;
    render();
  },
};

function updateChrome() {
  const s = ctx.state;
  nav.style.display = s ? '' : 'none';
  document.body.classList.toggle('danger', !!s && s.recidivism >= 4);
  if (!s) { topLevel.textContent = ''; return; }
  const info = stageInfo(s.overall.stage);
  topLevel.innerHTML = `${esc(info.className)} · ${esc(info.name)}<br>Nível ${levelFromXp(s.xp).level}`;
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
    main.innerHTML = `<div class="window danger"><p>Erro ao abrir a tela: ${esc(e.message)}</p></div>`;
  });
}

// Fecha os dias pendentes quando o app volta ao primeiro plano (ex.: virou a meia-noite).
function refreshDay() {
  if (!ctx.state) return;
  const today = todayISO();
  if (ctx.state.days[today] && ctx.state.lastClosed >= addDaysSafe(today, -1)) return;
  const before = ctx.state;
  ctx.set(closePendingDays(before, today));
  if (ctx.state.recidivism > before.recidivism) toast('Missões não cumpridas. O Sistema registrou a falha.', 4000);
  render();
}

function addDaysSafe(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

async function boot() {
  try {
    ctx.state = await loadState();
  } catch (e) {
    console.error('[kage] falha ao carregar', e);
    ctx.state = null;
  }
  if (ctx.state) ctx.state = closePendingDays(ctx.state, todayISO()), await saveState(ctx.state);
  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshDay(); });
  render();
  requestPersistence();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('[kage] SW', e));
}

boot();
