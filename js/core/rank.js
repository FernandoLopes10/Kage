import { classIndex, clampStage } from './scale.js';

export const DIMENSIONS = ['forca', 'resistencia', 'foco', 'disciplina'];
export const DIM_LABELS = { forca: 'Força', resistencia: 'Resistência', foco: 'Foco', disciplina: 'Disciplina' };
export const SEAL_DAYS = 14;

/**
 * Rank geral = média dos estágios das dimensões avaliadas (arredondada para baixo), com regra de equilíbrio:
 * diferença de 2 classes → aviso; 3+ → a promoção trava no rank anterior. Dimensões nulas ficam de fora.
 */
export function overallRank(stages, prevOverall = 1) {
  const dims = DIMENSIONS.filter(d => stages[d] !== null && stages[d] !== undefined);
  const vals = dims.map(d => clampStage(stages[d]));
  if (!vals.length) return { stage: 1, balance: 'ok', weakest: null, strongest: null, gap: 0 };
  const avg = Math.floor(vals.reduce((a, b) => a + b, 0) / vals.length);
  let weakest = dims[0];
  let strongest = dims[0];
  dims.forEach((d, i) => {
    if (vals[i] < clampStage(stages[weakest])) weakest = d;
    if (vals[i] > clampStage(stages[strongest])) strongest = d;
  });
  const gap = classIndex(stages[strongest]) - classIndex(stages[weakest]);
  const balance = gap >= 3 ? 'travado' : gap === 2 ? 'aviso' : 'ok';
  const stage = balance === 'travado' ? Math.min(avg, clampStage(prevOverall)) : avg;
  return { stage, balance, weakest, strongest, gap };
}

/** Missões da dimensão mais forte rendem −50% e as da mais fraca +50% enquanto houver desequilíbrio. */
export function xpBalanceMultiplier(dim, info) {
  if (!info || info.balance === 'ok') return 1;
  if (dim === info.strongest) return 0.5;
  if (dim === info.weakest) return 1.5;
  return 1;
}

/** Dias inteiros entre duas datas ISO (AAAA-MM-DD). */
export function daysBetween(fromISO, toISO) {
  const a = Date.UTC(...fromISO.split('-').map((v, i) => (i === 1 ? v - 1 : +v)));
  const b = Date.UTC(...toISO.split('-').map((v, i) => (i === 1 ? v - 1 : +v)));
  return Math.round((b - a) / 86400000);
}

export function sealStatus(lastActivityISO, todayISO) {
  if (!lastActivityISO) return false;
  return daysBetween(lastActivityISO, todayISO) >= SEAL_DAYS;
}

/** Resultado de reavaliação: sobe livremente, cai no máximo 1 estágio. */
export function applyRetest(currentStage, newStage) {
  return newStage >= currentStage ? newStage : Math.max(newStage, currentStage - 1);
}
