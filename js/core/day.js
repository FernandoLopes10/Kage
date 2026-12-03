import { addDays, audit, ensureDay, recomputeStages, setStageDown, weekStart } from './state.js';
import { grantXp } from './progress.js';
import { weekdayOf } from './missions.js';
import { generateDay, difficultyAdjust, DIFFICULTY_BOUNDS } from './missions.js';
import { recidivismStep, RECIDIVISM_NAMES } from './progress.js';
import { sealStatus, DIMENSIONS, daysBetween } from './rank.js';
import { S_MONTHS } from '../data/characters.js';

const OBLIGATORY = new Set(['obrigatoria', 'equilibrio', 'extra']);
const BEHAVIOR_WINDOW = 14;
const S_STAGE_SCORE = 90;
const DISCIPLINE_B = 10;

/** Fecha um dia: falhas, penalidade, reincidência, sequência, disciplina, Classe S, selos e rank. */
export function closeDay(state, date) {
  let s = ensureDay(state, date);
  const day = s.days[date];
  const rest = !!s.settings.restDays[date];
  const obligatory = day.missions.filter(m => OBLIGATORY.has(m.kind));
  const done = obligatory.filter(m => m.done).length;
  const failed = !rest && done < obligatory.length;
  const perfect = !failed;

  s = { ...s, history: { ...s.history, [date]: { total: rest ? 0 : obligatory.length, done: rest ? 0 : done, rest, perfect } } };

  // Penalidade com prazo hoje: cumprir redime; falhar derruba a Disciplina.
  if (s.penalty && s.penalty.due === date) {
    const pen = day.missions.find(m => m.kind === 'penalidade');
    if (pen && pen.done) {
      s = { ...s, penalty: null, recidivism: 0, titles: s.titles.includes('Ressurgido') ? s.titles : [...s.titles, 'Ressurgido'] };
      s = audit(s, date, 'redencao', { missao: pen.title }, 'Missão de Penalidade cumprida: contador zerado', { titulo: 'Ressurgido' });
    } else {
      const before = s.stages.disciplina;
      s = setStageDown({ ...s, penalty: null }, 'disciplina', Math.max(1, before - 1));
      s = audit(s, date, 'rebaixamento', { missao: 'Penalidade' }, 'Missão de Penalidade não cumprida: Disciplina −1 estágio', { antes: before, depois: s.stages.disciplina });
    }
  }

  const streak = perfect ? (s.streak || 0) + 1 : 0;
  const rec = recidivismStep(s.recidivism || 0, failed, streak);
  s = {
    ...s,
    streak,
    recidivism: rec.level,
    xpDebt: (s.xpDebt || 0) + rec.debt,
    pendingExtra: rec.extraMission,
    bonusBlockedUntil: rec.blockBonusDays ? addDays(date, rec.blockBonusDays) : s.bonusBlockedUntil,
    penalty: rec.penaltyMission && !s.penalty ? { due: addDays(date, 1) } : s.penalty,
  };
  if (failed || rec.debt) {
    s = audit(s, date, 'reincidencia', { cumpridas: done, total: obligatory.length }, 'Escada de reincidência', { nivel: `${rec.level} — ${RECIDIVISM_NAMES[rec.level]}`, divida: rec.debt });
  }

  if (weekdayOf(date) === 0) s = closeWeek(s, date);

  s = behavioralDiscipline(s, date);
  s = adjustDifficulty(s, date);
  s = classSProgress(s);

  const next = addDays(date, 1);
  const sealed = {};
  for (const d of DIMENSIONS) sealed[d] = sealStatus(s.lastActivity[d], next);
  s = recomputeStages({ ...s, sealed });

  return { ...s, days: { ...s.days, [date]: { ...s.days[date], closed: true } }, lastClosed: date };
}

function lastHistory(s, date, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const h = s.history[addDays(date, -i)];
    if (h) out.push(h);
  }
  return out;
}

// Após 14 dias, a Disciplina passa a ser medida pelo comportamento: cumpridas ÷ assumidas (14 dias).
function behavioralDiscipline(s, date) {
  if (daysBetween(s.createdAt, date) + 1 < BEHAVIOR_WINDOW) return s;
  const h = lastHistory(s, date, BEHAVIOR_WINDOW).filter(x => !x.rest);
  const total = h.reduce((a, x) => a + x.total, 0);
  if (!total) return s;
  const score = Math.round((h.reduce((a, x) => a + x.done, 0) / total) * 100);
  return { ...s, scores: { ...s.scores, disciplina: score } };
}

// A cada 14 dias, ajusta a dificuldade global pela taxa de conclusão.
function adjustDifficulty(s, date) {
  if (daysBetween(s.lastDifficultyAdjust, date) < BEHAVIOR_WINDOW) return s;
  const h = lastHistory(s, date, BEHAVIOR_WINDOW).filter(x => !x.rest);
  const total = h.reduce((a, x) => a + x.total, 0);
  if (!total) return { ...s, lastDifficultyAdjust: date };
  const rate = h.reduce((a, x) => a + x.done, 0) / total;
  const [lo, hi] = DIFFICULTY_BOUNDS;
  const difficulty = Math.min(hi, Math.max(lo, Math.round(s.difficulty * difficultyAdjust(rate) * 100) / 100));
  return audit({ ...s, difficulty, lastDifficultyAdjust: date }, date, 'dificuldade', { taxa14d: Math.round(rate * 100) }, '>90% sobe, <60% desce', { dificuldade: difficulty });
}

// Classe S: dias seguidos com nota ≥ 90 e Disciplina na Classe B+; zera a cada estágio conquistado.
function classSProgress(s) {
  const sProg = { ...(s.sProg || {}) };
  for (const d of DIMENSIONS) {
    const p = { days: 0, ...(sProg[d] || {}) };
    if (s.scores[d] >= S_STAGE_SCORE && s.stages.disciplina >= DISCIPLINE_B) {
      p.days += 1;
      const nextSt = [16, 17, 18].find(st => !p[`s${st}`]);
      if (nextSt && p.days >= S_MONTHS[nextSt] * 30) { p[`s${nextSt}`] = true; p.days = 0; }
    } else p.days = 0;
    sProg[d] = p;
  }
  return { ...s, sProg };
}

export const WEEKLY_XP = 40;
export const WEEKLY_FOCUS_SESSIONS = 8;
export const WEEKLY_MISSION_RATE = 80;

/** Metas semanais (segunda a domingo) até a data informada. */
export function weeklyGoals(s, date) {
  const ws = weekStart(date);
  const inWeek = d => d >= ws && d <= date;
  const trainDays = new Set(s.trainingLog.filter(l => inWeek(l.date) && ((l.sets && l.sets.length) || (l.cardio && l.cardio.min > 0))).map(l => l.date)).size;
  let focus = 0, done = 0, total = 0;
  for (let d = ws; d <= date; d = addDays(d, 1)) {
    const day = s.days[d];
    if (day) for (const m of day.missions) if (m.tpl === 'foco' && m.kind !== 'penalidade') focus += Math.min(m.progress || 0, m.target);
    const h = s.history[d];
    if (h) { done += h.done; total += h.total; } else if (day && !s.settings.restDays[d]) {
      const ob = day.missions.filter(m => OBLIGATORY.has(m.kind));
      total += ob.length; done += ob.filter(m => m.done).length;
    }
  }
  const rate = total ? Math.round((done / total) * 100) : 0;
  const goals = [
    { id: 'treinos', title: 'Dias com treino registrado', target: Math.max(1, (s.settings.gymDays || []).length), progress: trainDays, unit: 'dias' },
    { id: 'foco', title: 'Sessões de foco', target: WEEKLY_FOCUS_SESSIONS, progress: focus, unit: 'sessões' },
    { id: 'missoes', title: 'Missões diárias cumpridas', target: WEEKLY_MISSION_RATE, progress: rate, unit: '%' },
  ];
  return goals.map(g => ({ ...g, done: g.progress >= g.target }));
}

// Domingo: paga XP por meta semanal atingida (uma vez por semana).
function closeWeek(s, date) {
  const ws = weekStart(date);
  if (s.weeklyClosed && s.weeklyClosed[ws]) return s;
  const goals = weeklyGoals(s, date);
  let out = { ...s, weeklyClosed: { ...(s.weeklyClosed || {}), [ws]: true } };
  let gained = 0;
  for (const g of goals.filter(x => x.done)) {
    const r = grantXp(out, WEEKLY_XP, null, out.overall, date);
    out = r.state;
    gained += r.gained;
  }
  return audit(out, date, 'semana', goals.map(g => `${g.title}: ${g.progress}/${g.target}`), `${WEEKLY_XP} XP por meta semanal atingida`, { atingidas: goals.filter(g => g.done).length, ganho: gained });
}

/** Fecha todos os dias pendentes até ontem (em ordem, sem repetir) e prepara as missões de hoje. */
export function closePendingDays(state, today) {
  let s = state;
  for (let d = addDays(s.lastClosed, 1); d < today; d = addDays(d, 1)) s = closeDay(s, d);
  if (!s.days[today]) s = { ...s, days: { ...s.days, [today]: { missions: generateDay(s, today), closed: false } } };
  return pruneDays(s, today);
}

// Mantém o detalhe das missões só dos últimos 60 dias (o resumo fica em history).
function pruneDays(s, today) {
  const cutoff = addDays(today, -60);
  const days = Object.fromEntries(Object.entries(s.days).filter(([d]) => d >= cutoff));
  return Object.keys(days).length === Object.keys(s.days).length ? s : { ...s, days };
}
