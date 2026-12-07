import { strengthScore, enduranceScore, focusScore, disciplineInitialScore, epley1RM, cooperFrom3k } from './scoring.js';
import { stageFromScore } from './scale.js';
import { overallRank, applyRetest, DIMENSIONS } from './rank.js';
import { grantXp } from './progress.js';
import { generateDay, onMissionDone } from './missions.js';
import { CATEGORIES, categoryOf, dimensionStatus } from './evaluation.js';
import { LIFT_RATIOS } from '../data/norms.js';

export const STATE_VERSION = 2;
const AUDIT_MAX = 500;

// Exercícios do banco que alimentam as normas de força.
export const LIFT_MAP = {
  'Barbell_Bench_Press_-_Medium_Grip': 'supino',
  Dumbbell_Bench_Press: 'supino_halteres',
  Barbell_Squat: 'agachamento',
  Barbell_Deadlift: 'terra',
  Bent_Over_Barbell_Row: 'remada',
};
export const PUSHUP_ID = 'Pushups';
export const PULLUP_ID = 'Pullups';

// ---------- datas ----------
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function todayISO(now = new Date()) {
  const p = v => String(v).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const isNum = v => typeof v === 'number' && Number.isFinite(v);
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------- auditoria ----------
export function audit(state, date, type, input, rule, result) {
  const entry = { date, type, input, rule, result };
  const log = [...(state.audit || []), entry];
  return { ...state, audit: log.length > AUDIT_MAX ? log.slice(-AUDIT_MAX) : log };
}

// ---------- estágios ----------
/** Menor nota que resulta no estágio informado (para quedas controladas). */
export function scoreForStage(stage) {
  return stage >= 16 ? 90 : Math.max(0, (stage - 1) * 6);
}

/** Nota da dimensão ou null quando não há nenhum teste. */
export function scoreOrNull(result) {
  return Object.keys(result.parts || {}).length ? result.score : null;
}

export function recomputeStages(state) {
  const stages = {};
  const status = {};
  for (const d of DIMENSIONS) {
    const sc = state.scores[d];
    stages[d] = sc === null || sc === undefined ? null : stageFromScore(sc, (state.sProg && state.sProg[d]) || {});
    status[d] = dimensionStatus(state, d);
  }
  const prev = state.overall ? state.overall.stage : 18;
  const overall = { ...overallRank(stages, prev), provisional: DIMENSIONS.some(d => status[d] !== 'avaliada') };
  return { ...state, stages, status, overall };
}

/** Força a dimensão para um estágio menor (penalidade ou reteste). */
export function setStageDown(state, dim, stage) {
  const sProg = { ...(state.sProg || {}) };
  const p = { ...(sProg[dim] || { days: 0 }) };
  for (const st of [16, 17, 18]) if (st > stage) p[`s${st}`] = false;
  sProg[dim] = p;
  const score = Math.min(state.scores[dim], stage >= 16 ? state.scores[dim] : scoreForStage(stage));
  return recomputeStages({ ...state, sProg, scores: { ...state.scores, [dim]: score } });
}

// ---------- criação ----------
export function newState(cal, today) {
  const { profile, tests = {}, focusAnswers, focusMin, discAnswers, trainDays, settings = {} } = cal;
  const scores = {
    forca: scoreOrNull(strengthScore(profile, tests)),
    resistencia: scoreOrNull(enduranceScore(profile, tests)),
    foco: focusScore(focusAnswers, focusMin).score,
    disciplina: disciplineInitialScore(discAnswers, trainDays).score,
  };
  const bestLifts = {};
  for (const l of tests.lifts || []) bestLifts[l.lift] = Math.max(bestLifts[l.lift] || 0, Math.round(epley1RM(l.kg, l.reps) * 10) / 10);
  const cooper = isNum(tests.cooperM) ? tests.cooperM : cooperFrom3k(tests.run3kSec);
  let state = {
    version: STATE_VERSION,
    createdAt: today,
    hunterName: String(cal.hunterName || '').trim().slice(0, 24),
    profile: { ...profile },
    calibration: { tests, focusAnswers, focusMin, discAnswers, trainDays, date: today },
    settings: { minutesPerDay: settings.minutesPerDay || 60, gymDays: settings.gymDays || [], restDays: {} },
    scores,
    maxes: {
      pushups: tests.pushups ?? null, pullups: tests.pullups ?? null, plankSec: tests.plankSec ?? null,
      situps1min: tests.situps1min ?? null, cooperM: isNum(cooper) ? Math.round(cooper) : null, focusMin: focusMin ?? null, bestLifts,
    },
    sProg: {}, sealed: { forca: false, resistencia: false, foco: false, disciplina: false },
    lastActivity: { forca: today, resistencia: today, foco: today, disciplina: today },
    templateLoad: {}, templateCount: {}, difficulty: 1, lastDifficultyAdjust: today,
    xp: 0, xpTotal: 0, xpDebt: 0, streak: 0, recidivism: 0, bonusBlockedUntil: null,
    pendingExtra: false, penalty: null, titles: [], weeklyClosed: {}, lastRetestMonth: today.slice(0, 7),
    tasks: [], goals: [], trainingLog: [], fichas: [], workouts: [], history: {}, days: {}, audit: [],
    lastClosed: addDays(today, -1),
  };
  state = recomputeStages(state);
  state = audit(state, today, 'calibracao', { profile, tests }, 'Calibração inicial (um dia)', { scores, stages: state.stages, overall: state.overall.stage });
  return ensureDay(state, today);
}

export function ensureDay(state, date) {
  if (state.days[date]) return state;
  return { ...state, days: { ...state.days, [date]: { missions: generateDay(state, date), closed: false } } };
}

// ---------- missões ----------
function updateMission(state, date, id, fn) {
  const day = state.days[date];
  return { ...state, days: { ...state.days, [date]: { ...day, missions: day.missions.map(m => (m.id === id ? fn(m) : m)) } } };
}

export function completeMission(state, id, date) {
  const day = state.days[date];
  if (!day || day.closed) return state;
  const m = day.missions.find(x => x.id === id);
  if (!m || m.done) return state;
  const r = grantXp(state, m.xp, m.dim, state.overall, date);
  let s = updateMission(r.state, date, id, x => ({ ...x, done: true, progress: Math.max(x.progress || 0, x.target) }));
  if (m.kind === 'obrigatoria') s = onMissionDone(s, m.tpl);
  s = { ...s, lastActivity: { ...s.lastActivity, [m.dim]: date }, sealed: s.sealed };
  return audit(s, date, 'xp', { missao: m.title, base: m.xp }, 'XP × sequência × equilíbrio; dívida paga primeiro', { ganho: r.gained, dividaPaga: r.debtPaid, xp: s.xp });
}

export function addMissionProgress(state, id, amount, date) {
  const day = state.days[date];
  if (!day || day.closed) return state;
  const m = day.missions.find(x => x.id === id);
  if (!m || m.done) return state;
  const progress = (m.progress || 0) + amount;
  const s = updateMission(state, date, id, x => ({ ...x, progress }));
  return progress >= missionGoal(m) ? completeMission(s, id, date) : s;
}

/** Quantidade total exigida pela missão (flexões: séries × repetições). */
export function missionGoal(m) {
  return m.tpl === 'flexoes' ? m.target * (m.sets || 1) : m.target;
}

/** Progresso automático: tarefas concluídas, séries e minutos de cardio registrados no dia. */
export function autoProgress(state, date) {
  const day = state.days[date];
  if (!day || day.closed) return state;
  const tasksDone = state.tasks.filter(t => t.done && t.doneDate === date).length;
  const logs = state.trainingLog.filter(l => l.date === date);
  const sets = logs.reduce((a, l) => a + (l.sets ? l.sets.length : 0), 0);
  const cardioMin = logs.reduce((a, l) => a + ((l.cardio && l.cardio.min) || 0), 0);
  const pushupReps = logs.filter(l => l.exerciseId === PUSHUP_ID).reduce((a, l) => a + (l.sets || []).reduce((b, x) => b + x.reps, 0), 0);
  let s = state;
  for (const m of day.missions) {
    if (m.done) continue;
    if (m.kind === 'avaliacao') {
      const c = categoryOf(m.cat);
      if (c && c.has(s.maxes || {})) s = completeMission(s, m.id, date);
      continue;
    }
    const value = m.tpl === 'tarefas' ? tasksDone : m.tpl === 'treino_forca' ? sets : m.tpl === 'cardio' ? cardioMin : m.tpl === 'flexoes' ? pushupReps : null;
    if (value === null) continue;
    s = updateMission(s, date, m.id, x => ({ ...x, progress: value }));
    if (value >= missionGoal(m)) s = completeMission(s, m.id, date);
  }
  return s;
}

// ---------- tarefas ----------
let seq = 0;
const uid = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

export function addTask(state, title, date) {
  const t = String(title || '').trim();
  if (!t) return state;
  return { ...state, tasks: [...state.tasks, { id: uid(), title: t.slice(0, 120), date, done: false, doneDate: null }] };
}

export function toggleTask(state, id, date) {
  const tasks = state.tasks.map(t => (t.id === id ? { ...t, done: !t.done, doneDate: t.done ? null : date } : t));
  const s = { ...state, tasks, lastActivity: { ...state.lastActivity, disciplina: date } };
  return autoProgress(s, date);
}

export function removeTask(state, id) {
  return { ...state, tasks: state.tasks.filter(t => t.id !== id) };
}

// ---------- treino ----------
function strengthFromMaxes(state) {
  const lifts = Object.entries(state.maxes.bestLifts || {}).map(([lift, kg]) => ({ lift, kg, reps: 1 }));
  const t = { lifts };
  if (isNum(state.maxes.pushups)) t.pushups = state.maxes.pushups;
  if (isNum(state.maxes.pullups)) t.pullups = state.maxes.pullups;
  return scoreOrNull(strengthScore(state.profile, t));
}

function enduranceFromMaxes(state) {
  const t = {};
  for (const k of ['cooperM', 'plankSec', 'situps1min']) if (isNum(state.maxes[k])) t[k] = state.maxes[k];
  return scoreOrNull(enduranceScore(state.profile, t));
}

/** Registra treino. Atualiza máximos e eleva notas (nunca reduz). */
export function logTraining(state, entry) {
  const e = { id: uid(), ...entry, sets: (entry.sets || []).filter(x => isNum(x.kg) && isNum(x.reps) && x.reps > 0 && x.kg >= 0) };
  let s = { ...state, trainingLog: [...state.trainingLog, e], maxes: { ...state.maxes, bestLifts: { ...state.maxes.bestLifts } } };
  const la = { ...s.lastActivity };
  if (e.sets.length) la.forca = e.date;
  if (e.cardio && e.cardio.min > 0) la.resistencia = e.date;
  s.lastActivity = la;

  const lift = LIFT_MAP[e.exerciseId];
  if (lift) {
    const best = Math.max(0, ...e.sets.filter(x => x.reps <= 30).map(x => epley1RM(x.kg, x.reps)));
    if (best > (s.maxes.bestLifts[lift] || 0)) s.maxes.bestLifts[lift] = Math.round(best * 10) / 10;
  }
  const maxReps = Math.max(0, ...e.sets.map(x => x.reps));
  if (e.exerciseId === PUSHUP_ID && maxReps > (s.maxes.pushups || 0)) s.maxes.pushups = maxReps;
  if (e.exerciseId === PULLUP_ID && maxReps > (s.maxes.pullups || 0)) s.maxes.pullups = maxReps;
  if (e.cardio && e.cardio.km > 0 && e.cardio.min >= 12) {
    const d12 = Math.round((e.cardio.km * 1000 * 12) / e.cardio.min);
    if (d12 > (s.maxes.cooperM || 0)) s.maxes.cooperM = d12;
  }

  const scores = { ...s.scores };
  for (const [d, v] of [['forca', strengthFromMaxes(s)], ['resistencia', enduranceFromMaxes(s)]]) {
    if (v !== null && (scores[d] === null || scores[d] === undefined || v > scores[d])) scores[d] = v;
  }
  const before = { ...s.scores };
  s = recomputeStages({ ...s, scores });
  if (scores.forca !== before.forca || scores.resistencia !== before.resistencia) {
    s = audit(s, e.date, 'nota', { treino: e.name }, 'Registro de treino só eleva a nota', { antes: before, depois: s.scores });
  }
  return autoProgress(s, e.date);
}

// ---------- avaliação / reteste ----------
/**
 * Registra provas de uma dimensão. Dimensão provisória ou não avaliada: recalcula livre.
 * Dimensão já avaliada (reteste): sobe livre, cai no máximo 1 estágio. Tira o selo.
 */
export function applyEvaluation(state, dim, newTests, date) {
  const statusBefore = dimensionStatus(state, dim);
  const m = { ...state.maxes, bestLifts: { ...(state.maxes.bestLifts || {}) } };
  for (const l of newTests.lifts || []) {
    if (LIFT_RATIOS[l.lift] && isNum(l.kg) && isNum(l.reps)) m.bestLifts[l.lift] = Math.round(epley1RM(l.kg, l.reps) * 10) / 10;
  }
  for (const k of ['pushups', 'pullups', 'plankSec', 'situps1min', 'cooperM', 'focusMin']) if (isNum(newTests[k])) m[k] = newTests[k];
  if (isNum(newTests.run3kSec)) m.cooperM = Math.round(cooperFrom3k(newTests.run3kSec));
  let s = { ...state, maxes: m, sealed: { ...state.sealed, [dim]: false }, lastActivity: { ...state.lastActivity, [dim]: date } };

  const cal = state.calibration || {};
  let score;
  if (dim === 'forca') score = strengthFromMaxes(s);
  else if (dim === 'resistencia') score = enduranceFromMaxes(s);
  else if (dim === 'foco') score = focusScore(newTests.focusAnswers || cal.focusAnswers, m.focusMin).score;
  else score = disciplineInitialScore(newTests.discAnswers || cal.discAnswers, isNum(newTests.trainDays) ? newTests.trainDays : cal.trainDays).score;

  const old = state.stages[dim];
  let rule;
  if (score === null) {
    s = recomputeStages(s);
    rule = 'Avaliação sem dados válidos';
  } else if (statusBefore !== 'avaliada' || old === null) {
    s = recomputeStages({ ...s, scores: { ...s.scores, [dim]: score } });
    rule = 'Avaliação de dimensão provisória: nota recalculada livremente';
  } else {
    const target = applyRetest(old, stageFromScore(score, (state.sProg && state.sProg[dim]) || {}));
    if (target >= old) s = recomputeStages({ ...s, scores: { ...s.scores, [dim]: Math.max(score, scoreForStage(target)) } });
    else s = setStageDown(s, dim, target);
    rule = 'Reteste: sobe livre, cai no máximo 1 estágio';
  }
  s = { ...s, lastRetestMonth: date.slice(0, 7) };
  const mensal = s.days[date] && s.days[date].missions.find(x => x.kind === 'mensal' && !x.done);
  if (mensal) s = completeMission(s, mensal.id, date);
  s = autoProgress(s, date);
  return audit(s, date, 'reteste', { dim, newTests }, rule, { antes: old, depois: s.stages[dim] });
}

export const applyRetestResult = applyEvaluation;

// ---------- migração ----------
/** Converte um estado salvo de versões anteriores para a atual. */
export function migrateState(obj) {
  if (!obj || obj.version === STATE_VERSION) return obj;
  const s = { ...obj, scores: { ...obj.scores }, maxes: { bestLifts: {}, ...(obj.maxes || {}) } };
  if (obj.version === 1) {
    for (const d of ['forca', 'resistencia']) {
      if (!CATEGORIES.some(c => c.dim === d && c.has(s.maxes))) s.scores[d] = null;
    }
  }
  s.version = STATE_VERSION;
  s.hunterName = typeof s.hunterName === 'string' ? s.hunterName : '';
  for (const k of ['fichas', 'workouts', 'titles', 'goals', 'tasks', 'trainingLog']) if (!Array.isArray(s[k])) s[k] = [];
  if (!s.weeklyClosed) s.weeklyClosed = {};
  return recomputeStages(s);
}

// ---------- importação ----------
export function validateImport(obj) {
  if (!obj || typeof obj !== 'object') return { ok: false, error: 'Arquivo vazio ou inválido.' };
  if (obj.version !== 1 && obj.version !== STATE_VERSION) return { ok: false, error: 'Versão de backup não suportada.' };
  if (!obj.profile || !ISO_RE.test(obj.lastClosed || '')) return { ok: false, error: 'Backup sem perfil ou datas.' };
  const nullable = d => d === 'forca' || d === 'resistencia';
  if (!obj.scores || !DIMENSIONS.every(d => isNum(obj.scores[d]) || (nullable(d) && obj.scores[d] === null))) return { ok: false, error: 'Notas inválidas no backup.' };
  if (obj.version === STATE_VERSION) for (const k of ['fichas', 'workouts']) if (!Array.isArray(obj[k])) return { ok: false, error: `Campo ${k} inválido.` };
  for (const k of ['tasks', 'trainingLog', 'audit']) if (!Array.isArray(obj[k])) return { ok: false, error: `Campo ${k} inválido.` };
  for (const k of ['days', 'history', 'settings', 'maxes', 'sealed', 'lastActivity', 'stages', 'overall']) if (!obj[k] || typeof obj[k] !== 'object') return { ok: false, error: `Campo ${k} inválido.` };
  return { ok: true };
}

// ---------- descanso declarado ----------
export const MAX_PLANNED_REST_PER_WEEK = 2;

export function weekStart(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // segunda = 0
  return addDays(iso, -wd);
}

/** type: 'descanso' (planejado, com antecedência, máx. 2/semana) ou 'imprevisto' (doença, viagem; pode ser hoje). */
export function declareRest(state, date, type, today) {
  if (!ISO_RE.test(date || '')) return { state, error: 'Data inválida.' };
  if (date < today) return { state, error: 'Não é possível declarar descanso em dia que já passou.' };
  if (type === 'descanso') {
    if (date <= today) return { state, error: 'O descanso planejado deve ser marcado com antecedência.' };
    const ws = weekStart(date);
    const used = Object.entries(state.settings.restDays).filter(([d, t]) => t === 'descanso' && weekStart(d) === ws && d !== date).length;
    if (used >= MAX_PLANNED_REST_PER_WEEK) return { state, error: `Limite de ${MAX_PLANNED_REST_PER_WEEK} dias de descanso planejado por semana.` };
  } else if (type !== 'imprevisto') return { state, error: 'Tipo de descanso inválido.' };

  let s = { ...state, settings: { ...state.settings, restDays: { ...state.settings.restDays, [date]: type } } };
  const day = s.days[date];
  if (day && !day.closed) {
    const missions = day.missions.filter(m => m.done || !(m.dim === 'forca' || m.dim === 'resistencia') || m.kind === 'penalidade');
    s = { ...s, days: { ...s.days, [date]: { ...day, missions } } };
  }
  return { state: audit(s, today, 'descanso', { date, type }, 'Descanso declarado não conta como falha', { ok: true }) };
}

export function cancelRest(state, date, today) {
  if (date <= today) return state;
  const restDays = { ...state.settings.restDays };
  delete restDays[date];
  return { ...state, settings: { ...state.settings, restDays } };
}

// ---------- metas pessoais ----------
export const GOAL_XP = 30;

export function addGoal(state, title, deadline, today) {
  const t = String(title || '').trim();
  if (!t) return state;
  const dl = ISO_RE.test(deadline || '') ? deadline : null;
  return { ...state, goals: [...state.goals, { id: uid(), title: t.slice(0, 120), deadline: dl, created: today, done: false, doneDate: null }] };
}

export function completeGoal(state, id, today) {
  const g = state.goals.find(x => x.id === id);
  if (!g || g.done) return state;
  const r = grantXp(state, GOAL_XP, 'disciplina', state.overall, today);
  const s = { ...r.state, goals: state.goals.map(x => (x.id === id ? { ...x, done: true, doneDate: today } : x)) };
  return audit(s, today, 'meta', { meta: g.title }, 'Meta pessoal concluída: XP sem reincidência', { ganho: r.gained });
}

export function removeGoal(state, id) {
  return { ...state, goals: state.goals.filter(g => g.id !== id) };
}
