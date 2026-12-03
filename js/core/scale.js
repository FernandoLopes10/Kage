import { CHARACTERS, CLASSES } from '../data/characters.js';

export const MAX_REGULAR_STAGE = 15;
export const S_SCORE = 90;

/** Converte nota 0–100 em estágio 1–18. sDaysOk indica se o tempo de disciplina de cada estágio S foi cumprido. */
export function stageFromScore(score, sDaysOk = {}) {
  const s = Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 0;
  let stage = Math.min(MAX_REGULAR_STAGE, Math.floor(s / 6) + 1);
  if (s >= S_SCORE) {
    for (const st of [16, 17, 18]) {
      if (sDaysOk[`s${st}`]) stage = st; else break;
    }
  }
  return stage;
}

export function clampStage(stage) {
  return Math.max(1, Math.min(18, Math.trunc(stage) || 1));
}

export function classIndex(stage) {
  return Math.floor((clampStage(stage) - 1) / 3);
}

export function classOf(stage) {
  return CLASSES[classIndex(stage)];
}

export function stageInfo(stage) {
  const st = clampStage(stage);
  const c = CHARACTERS[st - 1];
  return { stage: st, className: classOf(st), name: c.name, anime: c.anime };
}
