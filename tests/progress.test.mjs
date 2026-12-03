import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levelFromXp, grantXp, streakMultiplier, recidivismStep } from '../js/core/progress.js';

test('curva de nível 100·N^1,5', () => {
  assert.deepEqual(levelFromXp(0), { level: 1, into: 0, need: 100 });
  assert.equal(levelFromXp(99).level, 1);
  assert.equal(levelFromXp(100).level, 2);
  assert.equal(levelFromXp(283).level, 3);
  assert.equal(levelFromXp(282).level, 2);
});

test('sequência: +10% a cada 7 dias perfeitos, teto x1,5, bloqueável', () => {
  assert.equal(streakMultiplier(6, false), 1);
  assert.equal(streakMultiplier(7, false), 1.1);
  assert.equal(streakMultiplier(70, false), 1.5);
  assert.equal(streakMultiplier(70, true), 1);
});

test('XP paga a dívida antes de contar para o nível; histórico nunca cai', () => {
  const s = { xp: 50, xpTotal: 500, xpDebt: 15, streak: 0, bonusBlockedUntil: null };
  const r = grantXp(s, 20, 'foco', { balance: 'ok' }, '2026-12-01');
  assert.equal(r.gained, 20);
  assert.equal(r.debtPaid, 15);
  assert.equal(r.state.xp, 55);
  assert.equal(r.state.xpDebt, 0);
  assert.equal(r.state.xpTotal, 520);
  assert.equal(s.xp, 50, 'não muta o estado original');
});

test('XP aplica equilíbrio e sequência', () => {
  const s = { xp: 0, xpTotal: 0, xpDebt: 0, streak: 14, bonusBlockedUntil: null };
  const info = { balance: 'aviso', weakest: 'foco', strongest: 'forca' };
  assert.equal(grantXp(s, 20, 'foco', info, '2026-12-01').gained, 36); // 20 × 1,2 × 1,5
  assert.equal(grantXp(s, 20, 'forca', info, '2026-12-01').gained, 12); // 20 × 1,2 × 0,5
  const bloqueado = { ...s, bonusBlockedUntil: '2026-12-03' };
  assert.equal(grantXp(bloqueado, 20, 'resistencia', { balance: 'ok' }, '2026-12-02').gained, 20);
});

test('escada de reincidência', () => {
  assert.deepEqual(recidivismStep(0, true, 0), { level: 1, debt: 0, extraMission: true, blockBonusDays: 0, penaltyMission: false });
  assert.deepEqual(recidivismStep(1, true, 0), { level: 2, debt: 10, extraMission: true, blockBonusDays: 0, penaltyMission: false });
  assert.deepEqual(recidivismStep(2, true, 0), { level: 3, debt: 25, extraMission: false, blockBonusDays: 0, penaltyMission: false });
  assert.deepEqual(recidivismStep(3, true, 0), { level: 4, debt: 50, extraMission: false, blockBonusDays: 3, penaltyMission: false });
  assert.deepEqual(recidivismStep(4, true, 0), { level: 5, debt: 0, extraMission: false, blockBonusDays: 0, penaltyMission: true });
  assert.equal(recidivismStep(5, true, 0).level, 5);
});

test('dia perfeito desce 1 nível; 3 seguidos zeram', () => {
  assert.equal(recidivismStep(4, false, 1).level, 3);
  assert.equal(recidivismStep(4, false, 3).level, 0);
  assert.equal(recidivismStep(0, false, 1).level, 0);
});
