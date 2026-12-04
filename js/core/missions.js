import { TEMPLATES, XP_BASE, BALANCE_TEMPLATE, BALANCE_LOAD, MAX_EVAL_PER_DAY } from '../data/missions.js';
import { missingCategories } from './evaluation.js';
import { DIM_LABELS } from './rank.js';

export function weekdayOf(dateISO) {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function dayNumber(dateISO) {
  const [y, m, d] = dateISO.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

function make(state, dateISO, tpl, kind, loadFactor = 1) {
  const t = TEMPLATES[tpl];
  const load = ((state.templateLoad && state.templateLoad[tpl]) || 1) * (state.difficulty || 1) * loadFactor;
  const xpKey = kind === 'obrigatoria' ? t.dim : kind;
  return { id: `${dateISO}:${kind}:${tpl}`, tpl, dim: t.dim, kind, xp: XP_BASE[xpKey], progress: 0, done: false, ...t.build(state, load) };
}

/** Gera as missões do dia a partir do Rank, dos dados e das pendências (extra, penalidade, equilíbrio). */
export function generateDay(state, dateISO) {
  const settings = state.settings || {};
  const rest = !!(settings.restDays && settings.restDays[dateISO]);
  const list = [];

  if (!rest) {
    const gym = (settings.gymDays || []).includes(weekdayOf(dateISO));
    const tpl = gym ? 'treino_forca' : dayNumber(dateISO) % 2 === 0 ? 'cardio' : 'flexoes';
    list.push(make(state, dateISO, tpl, 'obrigatoria'));
  }
  list.push(make(state, dateISO, 'foco', 'obrigatoria'));
  list.push(make(state, dateISO, 'tarefas', 'obrigatoria'));

  const ov = state.overall || {};
  if (ov.balance && ov.balance !== 'ok' && ov.weakest) {
    const tpl = BALANCE_TEMPLATE[ov.weakest];
    if (!(rest && (ov.weakest === 'forca' || ov.weakest === 'resistencia'))) {
      list.push(make(state, dateISO, tpl, 'equilibrio', BALANCE_LOAD));
    }
  }

  fitMinutes(list, settings.minutesPerDay);

  if (state.pendingExtra) list.push(make(state, dateISO, 'tarefas', 'extra', 0.5));
  if (state.penalty && state.penalty.due >= dateISO) {
    const pen = make(state, dateISO, rest ? 'foco' : 'flexoes', 'penalidade', 2);
    pen.title = `PENALIDADE — ${pen.title}`;
    list.push(pen);
  }
  for (const c of missingCategories(state).slice(0, MAX_EVAL_PER_DAY)) {
    list.push({
      id: `${dateISO}:avaliacao:${c.cat}`, tpl: 'avaliacao', dim: c.dim, cat: c.cat, kind: 'avaliacao', xp: XP_BASE.avaliacao,
      progress: 0, done: false, target: 1, unit: 'teste', minutes: 0,
      title: `Avaliação de ${DIM_LABELS[c.dim]}: ${c.label}`, hint: c.hint,
    });
  }

  const month = dateISO.slice(0, 7);
  if (Number(dateISO.slice(8, 10)) <= 7 && state.lastRetestMonth !== month && ov.weakest) {
    list.push({
      id: `${dateISO}:mensal:reteste`, tpl: 'reteste', dim: ov.weakest, kind: 'mensal', xp: XP_BASE.mensal, progress: 0, done: false,
      title: `Reteste mensal: refaça as provas de ${DIM_LABELS[ov.weakest]}`, target: 1, unit: 'reteste', minutes: 0,
    });
  }
  return list;
}

// Corta minutos até caber no tempo livre: primeiro o físico, depois o foco.
function fitMinutes(list, cap) {
  if (!cap || cap <= 0) return;
  const total = () => list.reduce((a, m) => a + m.minutes, 0);
  for (const dim of ['forca', 'resistencia', 'foco']) {
    for (let i = 0; i < list.length && total() > cap; i++) {
      const m = list[i];
      const t = TEMPLATES[m.tpl];
      if (m.dim !== dim || !t.shrink) continue;
      const others = total() - m.minutes;
      list[i] = t.shrink({ ...m, minutesCap: Math.max(0, cap - others) });
      delete list[i].minutesCap;
    }
  }
}

/** Conta a conclusão do modelo; a cada 3, carga ×1,05. */
export function onMissionDone(state, tpl) {
  const count = ((state.templateCount && state.templateCount[tpl]) || 0) + 1;
  let load = (state.templateLoad && state.templateLoad[tpl]) || 1;
  if (count % 3 === 0) load = Math.round(load * 1.05 * 1000) / 1000;
  return {
    ...state,
    templateCount: { ...(state.templateCount || {}), [tpl]: count },
    templateLoad: { ...(state.templateLoad || {}), [tpl]: load },
  };
}

export function difficultyAdjust(rate14d) {
  if (rate14d > 0.9) return 1.1;
  if (rate14d < 0.6) return 0.9;
  return 1;
}

export const DIFFICULTY_BOUNDS = [0.5, 2];
