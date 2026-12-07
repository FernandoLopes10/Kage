import { esc, brDate, toast, num, parseTime, $, $$, WEEKDAYS } from './dom.js';
import { icon } from './icons.js';
import { completeMission, addMissionProgress, applyEvaluation, missionGoal } from '../core/state.js';
import { saveWorkout } from '../core/workouts.js';
import { DIM_LABELS } from '../core/rank.js';
import { weeklyGoals, WEEKLY_XP } from '../core/day.js';
import { categoryOf } from '../core/evaluation.js';
import { validateCalibration } from '../core/scoring.js';
import { stageInfo } from '../core/scale.js';
import { weekdayOf } from '../core/missions.js';

const KIND_LABEL = {
  obrigatoria: 'Diária', equilibrio: 'Equilíbrio', extra: 'Extra (reincidência)', penalidade: 'Penalidade · 24 h',
  mensal: 'Mensal · opcional', avaliacao: 'Avaliação · opcional',
};
const AUTO = { tarefas: 'Conclua tarefas na aba Tarefas', treino_forca: 'Registre o treino na aba Treino' };
const CARDIO_TYPES = [
  ['Running_Treadmill', 'Corrida na esteira'], ['Trail_Running_Walking', 'Corrida ou caminhada na rua'], ['Walking_Treadmill', 'Caminhada na esteira'],
  ['Bicycling', 'Bicicleta'], ['Bicycling_Stationary', 'Bicicleta ergométrica'], ['Elliptical_Trainer', 'Elíptico'],
  ['Rowing_Stationary', 'Remo ergométrico'], ['Rope_Jumping', 'Pular corda'],
];
const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const TIMER_KEY = 'kage:timer';
const WEEKDAY_FULL = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

let tick = null;
let openEval = null;
let openQuick = null;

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
  const required = missions.filter(m => ['obrigatoria', 'equilibrio', 'extra'].includes(m.kind));
  const optional = missions.filter(m => ['avaliacao', 'mensal'].includes(m.kind));
  const penalty = missions.filter(m => m.kind === 'penalidade');
  const doneCount = required.filter(m => m.done).length;
  const week = weeklyGoals(s, today);
  const timer = readTimer();

  const sys = [];
  if (penalty.some(m => !m.done)) sys.push('<div class="window danger"><div class="window-title">Zona de Penalidade</div><p>Cumpra a missão de penalidade até o fim do dia ou a sua Disciplina cai 1 estágio.</p></div>');
  if (rest) sys.push(`<div class="window warn"><div class="window-title">Sistema</div><p>Dia de ${rest === 'imprevisto' ? 'imprevisto' : 'descanso'} declarado: sem missão física e sem falha.</p></div>`);
  else if (s.overall.balance !== 'ok' && s.overall.weakest) sys.push(`<div class="window warn"><div class="window-title">Sistema</div><p>Desequilíbrio detectado: ${esc(DIM_LABELS[s.overall.weakest])} está ${s.overall.gap} classes abaixo de ${esc(DIM_LABELS[s.overall.strongest])}. Missão de equilíbrio adicionada.</p></div>`);

  root.innerHTML = `
    <div class="page-head">
      <h1 class="page-title">Missões de hoje</h1>
      <div class="page-sub">${WEEKDAY_FULL[weekdayOf(today)]}, ${brDate(today).slice(0, 5)} · ${doneCount} de ${required.length} concluídas</div>
    </div>
    <div class="mseg">${required.map(m => `<i class="${m.done ? 'on' : ''}"></i>`).join('')}</div>
    ${sys.join('')}
    ${penalty.length ? `<div class="card">${penalty.map(m => missionRow(m, timer)).join('')}</div>` : ''}
    <div class="card">${required.map(m => missionRow(m, timer)).join('') || '<p class="muted">Nenhuma missão obrigatória hoje.</p>'}
      <p class="small muted" style="margin-top:8px">Missões não cumpridas até a meia-noite contam como falha.</p></div>
    <div id="timerBox"></div>
    ${optional.length ? `<div class="card"><div class="window-title"><span>Opcionais</span><b>sem penalidade</b></div>${optional.map(m => missionRow(m, timer)).join('')}</div>` : ''}
    <div class="card">
      <div class="window-title"><span>Metas da semana</span><b>${WEEKLY_XP} XP cada</b></div>
      ${week.map(g => `<div class="list-item"><div class="row between"><span>${g.done ? '✓ ' : ''}${esc(g.title)}</span><span class="mono small">${Math.min(g.progress, g.target)}/${g.target} ${esc(g.unit)}</span></div>
        <div class="bar"><span style="width:${Math.min(100, Math.round((g.progress / g.target) * 100))}%"></span></div></div>`).join('')}
      <p class="small muted">Fecham no domingo e não geram penalidade.</p>
    </div>`;

  $$('[data-done]', root).forEach(b => b.addEventListener('click', () => {
    const prev = ctx.state.xpTotal;
    ctx.set(completeMission(ctx.state, b.dataset.done, today));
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
  $$('[data-eval]', root).forEach(b => b.addEventListener('click', () => {
    openEval = openEval === b.dataset.eval ? null : b.dataset.eval;
    renderMissions(ctx, root);
  }));
  $$('[data-evalsave]', root).forEach(b => b.addEventListener('click', () => saveEval(ctx, root, missions.find(m => m.id === b.dataset.evalsave), today)));
  $$('[data-quick]', root).forEach(b => b.addEventListener('click', () => {
    openQuick = openQuick === b.dataset.quick ? null : b.dataset.quick;
    renderMissions(ctx, root);
  }));
  $$('[data-quicksave]', root).forEach(b => b.addEventListener('click', () => saveQuick(ctx, root, missions.find(m => m.id === b.dataset.quicksave), today)));

  if (timer && timer.date === today) runTimer(ctx, root, timer);
}

function evalForm(m) {
  const c = categoryOf(m.cat);
  return `<div class="eval-form" style="margin-top:10px">
    <p class="small muted">Faça o teste e informe o resultado de pelo menos uma das opções.</p>
    ${c.fields.map(f => f.type === 'lift'
      ? `<label>${esc(f.label)}</label><div class="field-row"><input data-f="${f.key}" data-part="kg" inputmode="decimal" placeholder="kg"><input data-f="${f.key}" data-part="reps" inputmode="numeric" placeholder="repetições"></div>`
      : `<label>${esc(f.label)}</label><input data-f="${f.key}" ${f.type === 'time' ? 'placeholder="mm:ss"' : 'inputmode="numeric"'}>`).join('')}
    <div class="errors" data-err="${m.id}"></div>
    <button class="small primary" data-evalsave="${m.id}">Registrar resultado</button>
  </div>`;
}

function quickForm(m) {
  if (m.tpl === 'flexoes') {
    const n = m.sets || 3;
    return `<div class="quick-form" style="margin-top:10px">
      <p class="small muted">Repetições de cada série. Fica registrado no treino de hoje.</p>
      ${Array.from({ length: n }, (_, i) => `<div class="set"><span class="k">S${i + 1}</span><input data-qrep inputmode="numeric" value="${m.target}" aria-label="Série ${i + 1}"><span></span></div>`).join('')}
      <div class="errors" data-qerr="${m.id}"></div>
      <button class="small primary" data-quicksave="${m.id}">Registrar flexões</button></div>`;
  }
  return `<div class="quick-form" style="margin-top:10px">
    <label>Tipo</label><select data-qtype>${CARDIO_TYPES.map(([id, n]) => `<option value="${id}">${n}</option>`).join('')}</select>
    <div class="field-row"><div><label>Minutos</label><input data-qmin inputmode="decimal" value="${m.target}"></div><div><label>Km (opcional)</label><input data-qkm inputmode="decimal"></div></div>
    <div class="errors" data-qerr="${m.id}"></div>
    <button class="small primary" data-quicksave="${m.id}" style="margin-top:8px">Registrar cardio</button></div>`;
}

function saveQuick(ctx, root, m, today) {
  const box = $(`[data-quicksave="${m.id}"]`, root).closest('.quick-form');
  const err = $(`[data-qerr="${m.id}"]`, box);
  let entries;
  if (m.tpl === 'flexoes') {
    const sets = $$('[data-qrep]', box).map(i => num(i)).filter(v => v !== undefined);
    if (!sets.length || sets.some(v => !Number.isInteger(v) || v < 1 || v > 200)) { err.textContent = 'Cada série: de 1 a 200 repetições.'; return; }
    entries = [{ exId: 'Pushups', name: 'Flexão', sets: sets.map(reps => ({ kg: 0, reps })) }];
  } else {
    const type = $('[data-qtype]', box);
    const min = num($('[data-qmin]', box)), km = num($('[data-qkm]', box));
    if (!(min > 0 && min <= 600)) { err.textContent = 'Minutos: de 1 a 600.'; return; }
    if (km !== undefined && !(km > 0 && km <= 100)) { err.textContent = 'Km: de 0 a 100.'; return; }
    entries = [{ exId: type.value, name: type.selectedOptions[0].textContent, sets: [], cardio: { min, km: km || 0 } }];
  }
  const before = ctx.state.xpTotal;
  const r = saveWorkout(ctx.state, { date: today, time: nowHHMM(), fichaId: null, entries }, today);
  if (r.error) { err.textContent = r.error; return; }
  ctx.set(r.state);
  openQuick = null;
  const done = ctx.state.days[today].missions.find(x => x.id === m.id).done;
  toast(done ? `Missão concluída: +${ctx.state.xpTotal - before} XP` : 'Registrado no treino de hoje. Ainda falta para concluir a missão.');
  renderMissions(ctx, root);
}

function saveEval(ctx, root, m, today) {
  const c = categoryOf(m.cat);
  const box = $(`[data-evalsave="${m.id}"]`, root).closest('.eval-form');
  const err = $(`[data-err="${m.id}"]`, box);
  const tests = {};
  const lifts = [];
  const errors = [];
  for (const f of c.fields) {
    if (f.type === 'lift') {
      const kg = num($(`[data-f="${f.key}"][data-part="kg"]`, box)), reps = num($(`[data-f="${f.key}"][data-part="reps"]`, box));
      if (kg === undefined && reps === undefined) continue;
      if (kg === undefined || reps === undefined) { errors.push(`${f.label}: informe carga e repetições.`); continue; }
      lifts.push({ lift: f.key, kg, reps });
    } else {
      const el = $(`[data-f="${f.key}"]`, box);
      const v = f.type === 'time' ? parseTime(el.value) : num(el);
      if (v !== undefined) tests[f.key] = v;
    }
  }
  if (lifts.length) tests.lifts = lifts;
  errors.push(...validateCalibration(ctx.state.profile, tests));
  if (!errors.length && !Object.keys(tests).length) errors.push('Informe o resultado de pelo menos um teste.');
  if (errors.length) { err.innerHTML = errors.map(esc).join('<br>'); return; }
  const before = ctx.state.stages[m.dim];
  ctx.set(applyEvaluation(ctx.state, m.dim, tests, today));
  const after = ctx.state.stages[m.dim];
  openEval = null;
  toast(after ? `${DIM_LABELS[m.dim]}: ${stageInfo(after).className}${after} · ${stageInfo(after).name}${before === null ? ' (avaliada)' : ''}` : 'Resultado registrado.');
  renderMissions(ctx, root);
}

function missionRow(m, timer) {
  const goal = missionGoal(m);
  const prog = m.target && m.kind !== 'avaliacao' && m.kind !== 'mensal' ? `${Math.min(m.progress || 0, goal)}/${goal} ${esc(m.unit)}` : '';
  let actions = '';
  if (!m.done) {
    if (m.kind === 'avaliacao') {
      actions = `<span class="small muted">${esc(m.hint || '')}</span><div style="margin-top:6px"><button class="small ${openEval === m.id ? '' : 'primary'}" data-eval="${m.id}">${openEval === m.id ? 'Fechar' : 'Fazer o teste'}</button></div>${openEval === m.id ? evalForm(m) : ''}`;
    } else if (m.kind === 'mensal') {
      actions = '<a class="btn small primary" href="#mais">Fazer reteste</a>';
    } else if (m.tpl === 'foco') {
      const running = timer && timer.id === m.id;
      actions = running ? '<span class="badge info">Sessão em andamento</span>'
        : `<button class="small primary" data-timer="${m.id}">${icon('play')} Iniciar sessão</button> <button class="small" data-session="${m.id}">Já fiz 1 sessão</button>`;
    } else if (m.tpl === 'tarefas' || m.tpl === 'treino_forca') {
      actions = `<span class="small muted">${AUTO[m.tpl]}</span>`;
    } else if (m.tpl === 'flexoes' || m.tpl === 'cardio') {
      actions = `<span class="small muted">Conclui ao registrar no treino de hoje (aqui ou na aba Treino).</span>
        <div style="margin-top:6px"><button class="small ${openQuick === m.id ? '' : 'primary'}" data-quick="${m.id}">${openQuick === m.id ? 'Fechar' : 'Registrar agora'}</button></div>${openQuick === m.id ? quickForm(m) : ''}`;
    } else {
      actions = `<button class="small primary" data-done="${m.id}">Concluir</button>`;
    }
  }
  return `
    <div class="mission ${m.done ? 'done' : ''} kind-${m.kind}">
      <div class="chk">${m.done ? '✓' : ''}</div>
      <div class="grow">
        <div class="mt">${esc(m.title)}</div>
        <div class="meta">${KIND_LABEL[m.kind]} · ${DIM_LABELS[m.dim]}${prog ? ` · ${prog}` : ''}${m.minutes ? ` · ~${m.minutes} min` : ''}</div>
        ${actions ? `<div style="margin-top:8px">${actions}</div>` : ''}
      </div>
      <div class="xpb">+${m.xp}</div>
    </div>`;
}

function runTimer(ctx, root, timer) {
  const box = $('#timerBox', root);
  const draw = () => {
    const left = Math.max(0, timer.endsAt - Date.now());
    const mm = String(Math.floor(left / 60000)).padStart(2, '0');
    const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    box.innerHTML = `<div class="window warn"><div class="window-title">Sessão de foco</div>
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
export { WEEKDAYS };
