import { xpBalanceMultiplier } from './rank.js';

/** XP acumulado para passar do nível N para o N+1. */
export function levelThreshold(n) {
  return n <= 0 ? 0 : Math.round(100 * Math.pow(n, 1.5));
}

export function levelFromXp(xp) {
  let level = 1;
  while (xp >= levelThreshold(level)) level++;
  const base = levelThreshold(level - 1);
  return { level, into: xp - base, need: levelThreshold(level) - base };
}

export function streakMultiplier(perfectStreak, bonusBlocked) {
  if (bonusBlocked) return 1;
  return Math.min(1.5, Math.round((1 + 0.1 * Math.floor(perfectStreak / 7)) * 10) / 10);
}

/**
 * Concede XP de uma missão. Retorna um novo estado (não muta).
 * xp = XP efetivo (nível); xpTotal = histórico, nunca cai; xpDebt é paga primeiro.
 */
export function grantXp(state, base, dim, balanceInfo, todayISO) {
  const blocked = !!state.bonusBlockedUntil && todayISO <= state.bonusBlockedUntil;
  const mult = streakMultiplier(state.streak || 0, blocked) * xpBalanceMultiplier(dim, balanceInfo);
  const gained = Math.max(0, Math.round(base * mult));
  const debtPaid = Math.min(state.xpDebt || 0, gained);
  return {
    gained,
    debtPaid,
    state: {
      ...state,
      xp: (state.xp || 0) + gained - debtPaid,
      xpTotal: (state.xpTotal || 0) + gained,
      xpDebt: (state.xpDebt || 0) - debtPaid,
    },
  };
}

const LADDER = {
  1: { debt: 0, extraMission: true, blockBonusDays: 0, penaltyMission: false },
  2: { debt: 10, extraMission: true, blockBonusDays: 0, penaltyMission: false },
  3: { debt: 25, extraMission: false, blockBonusDays: 0, penaltyMission: false },
  4: { debt: 50, extraMission: false, blockBonusDays: 3, penaltyMission: false },
  5: { debt: 0, extraMission: false, blockBonusDays: 0, penaltyMission: true },
};

export const RECIDIVISM_NAMES = { 0: 'Limpo', 1: 'Aviso', 2: 'Advertência', 3: 'Punição', 4: 'Perigo', 5: 'Zona de Penalidade' };

/** Um passo da escada de reincidência ao fechar um dia. perfectStreak já inclui o dia fechado. */
export function recidivismStep(level, failedToday, perfectStreak) {
  if (failedToday) {
    const next = Math.min(5, level + 1);
    return { level: next, ...LADDER[next] };
  }
  const next = perfectStreak >= 3 ? 0 : Math.max(0, level - 1);
  return { level: next, debt: 0, extraMission: false, blockBonusDays: 0, penaltyMission: false };
}
