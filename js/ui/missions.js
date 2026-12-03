import { esc, brDate, toast, $, $$ } from './dom.js';
import { completeMission, addMissionProgress } from '../core/state.js';
import { DIM_LABELS } from '../core/rank.js';
import { weeklyGoals, WEEKLY_XP } from '../core/day.js';

const KIND_LABEL = { obrigatoria: 'Diária', equilibrio: 'Equilíbrio', extra: 'Extra (reincidência)', penalidade: 'Penalidade · 24 h', mensal: 'Mensal · opcional' };
const AUTO = { tarefas: 'Conclua tarefas na aba Tarefas', treino_forca: 'Registre as séries na aba Treino', cardio: 'Registre o cardio na aba Treino ou conclua aqui' };
const TIMER_KEY = 'kage:timer';

let tick = null;

function readTimer() {
  try { return JSON.parse(localStorage.getItem(TIMER_KEY) || 'null'); } catch { return null; }
}
function writeTimer(t) {
  try { t ? localStorage.setItem(TIMER_KEY, JSON.stringify(t)) : localStorage.removeItem(TIMER_KEY); } catch { /* ignora */ }
}

export function renderMissions(ctx, root) {
  clearInterval(tick);
  const s = ctx.state;
  const today = ctx.today();
  const day = s.days[today];
  const rest = s.settings.restDays[today];
  const missions = day ? day.missions : [];
  const obligatory = missions.filter(m => m.kind !== 'penalidade' && m.kind !== 'mensal');
  const doneCount = obligatory.filter(m => m.done).length;

  const week = weeklyGoals(s, today);

  const timer = readTimer();
  root.innerHTML = `
    <div class="window ${missions.some(m => m.kind === 'penalidade' && !m.done) ? 'danger' : ''}">
      <div class="window-title">Missões de hoje <span class="muted">${brDate(today)}</span></div>
      ${rest ? `<p class="badge ok">Dia de ${rest === 'imprevisto' ? 'imprevisto' : 'descanso'} declarado: sem missão física e sem falha.</p>` : ''}
      <p class="small muted">${doneCount}/${obligatory.length} concluídas. Missões não cumpridas até a meia-noite contam como falha.</p>
      <div id="mlist">${missions.map(m => missionRow(m, timer)).join('') || '<p class="muted">Nenhuma missão hoje.</p>'}</div>
    </div>
    <div id="timerBox"></div>
    <div class="window violet">
      <div class="window-title">Metas da semana</div>
      <p class="small muted">Fecham no domingo. Cada meta atingida vale ${WEEKLY_XP} XP; não geram penalidade.</p>
      ${week.map(g => `<div class="list-item"><div class="row between"><span>${g.done ? '✓ ' : ''}${esc(g.title)}</span><b>${Math.min(g.progress, g.target)}/${g.target} ${esc(g.unit)}</b></div>
        <div class="bar"><span style="width:${Math.min(100, Math.round((g.progress / g.target) * 100))}%"></span></div></div>`).join('')}
    </div>`;

  $$('[data-done]', root).forEach(b => b.addEventListener('click', () => {
    const m = missions.find(x => x.id === b.dataset.done);
    const prev = ctx.state.xpTotal;
    ctx.set(completeMission(ctx.state, m.id, today));
    toast(`Missão concluída: +${ctx.state.xpTotal - prev} XP`);
    renderMissions(ctx, root);
  }));
  $$('[data-timer]', root).forEach(b => b.addEventListener('click', () => {
    const m = missions.find(x => x.id === b.dataset.timer);
    writeTimer({ id: m.id, date: today, endsAt: Date.now() + m.sessionMin * 60000, min: m.sessionMin });
    renderMissions(ctx, root);
  }));
  $$('[data-session]', root).forEach(b => b.addEventListener('click', () => {
    ctx.set(addMissionProgress(ctx.state, b.dataset.session, 1, today));
    toast('Sessão registrada.');
    renderMissions(ctx, root);
  }));

  if (timer && timer.date === today) runTimer(ctx, root, timer);
}

function missionRow(m, timer) {
  const prog = m.target ? `${Math.min(m.progress || 0, m.target)}/${m.target} ${esc(m.unit)}` : '';
  let actions = '';
  if (!m.done) {
    if (m.tpl === 'foco') {
      const running = timer && timer.id === m.id;
      actions = running ? '<span class="badge info">Sessão em andamento</span>'
        : `<button class="small primary" data-timer="${m.id}">Iniciar sessão</button> <button class="small" data-session="${m.id}">Já fiz 1 sessão</button>`;
    } else if (m.kind === 'mensal') {
      actions = '<a class="btn small" href="#mais" style="text-decoration:none;display:inline-block">Fazer reteste</a>';
    } else if (m.tpl === 'tarefas' || m.tpl === 'treino_forca') {
      actions = `<span class="small muted">${AUTO[m.tpl]}</span>`;
    } else {
      actions = `<button class="small primary" data-done="${m.id}">Concluir</button>${m.tpl === 'cardio' ? ` <span class="small muted">${AUTO.cardio}</span>` : ''}`;
    }
  }
  return `
    <div class="mission ${m.done ? 'done' : ''} kind-${m.kind}">
      <div class="chk">${m.done ? '✓' : ''}</div>
      <div class="grow">
        <div class="mt">${esc(m.title)}</div>
        <div class="meta">${KIND_LABEL[m.kind]} · ${DIM_LABELS[m.dim]} · ${m.xp} XP${prog ? ` · ${prog}` : ''}${m.minutes ? ` · ~${m.minutes} min` : ''}</div>
        ${actions ? `<div style="margin-top:6px">${actions}</div>` : ''}
      </div>
    </div>`;
}

function runTimer(ctx, root, timer) {
  const box = $('#timerBox', root);
  const draw = () => {
    const left = Math.max(0, timer.endsAt - Date.now());
    const mm = String(Math.floor(left / 60000)).padStart(2, '0');
    const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    box.innerHTML = `<div class="window violet"><div class="window-title">Sessão de foco</div>
      <div class="timer">${mm}:${ss}</div>
      <p class="small muted center">Celular de lado. O Sistema está observando.</p>
      <div class="row between"><button class="danger small" id="tCancel">Abandonar</button>${left === 0 ? '' : '<span class="small muted">Não feche o app durante a sessão.</span>'}</div></div>`;
    $('#tCancel', box).onclick = () => { writeTimer(null); clearInterval(tick); renderMissions(ctx, root); };
    if (left === 0) {
      clearInterval(tick);
      writeTimer(null);
      ctx.set(addMissionProgress(ctx.state, timer.id, 1, timer.date));
      try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch { /* ignora */ }
      toast('Sessão de foco concluída!');
      renderMissions(ctx, root);
    }
  };
  draw();
  tick = setInterval(draw, 1000);
}

export function stopMissionTimers() { clearInterval(tick); }
