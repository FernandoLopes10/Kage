import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateDay, onMissionDone, difficultyAdjust } from '../js/core/missions.js';

// 2026-12-07 é segunda-feira (1); 2026-12-08 terça (2)
function baseState(over = {}) {
  return {
    settings: { minutesPerDay: 90, gymDays: [1, 3, 5], restDays: {} },
    stages: { forca: 7, resistencia: 6, foco: 6, disciplina: 6 },
    overall: { stage: 6, balance: 'ok', weakest: 'foco', strongest: 'forca' },
    maxes: { pushups: 30, pullups: 8, focusMin: 25, cooperM: 2300, plankSec: 90, bestLifts: { agachamento: 110 } },
    templateLoad: {}, templateCount: {}, difficulty: 1,
    pendingExtra: false, penalty: null, lastRetestMonth: '2026-12',
    ...over,
  };
}

const dims = ms => ms.map(m => m.dim);

test('dia de academia tem treino de força, foco e disciplina', () => {
  const ms = generateDay(baseState(), '2026-12-07');
  assert.deepEqual(dims(ms), ['forca', 'foco', 'disciplina']);
  assert.ok(ms.every(m => m.kind === 'obrigatoria'));
});

test('dia de descanso não tem missão física', () => {
  const s = baseState({ settings: { minutesPerDay: 90, gymDays: [1], restDays: { '2026-12-07': 'descanso' } } });
  const ms = generateDay(s, '2026-12-07');
  assert.ok(!ms.some(m => m.dim === 'forca' || m.dim === 'resistencia'));
});

test('flexões = 3 séries de 70% do máximo', () => {
  // terça não é dia de academia; dias de calistenia alternam com cardio
  const days = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-12'];
  const s = baseState({ settings: { minutesPerDay: 90, gymDays: [], restDays: {} } });
  const flex = days.flatMap(d => generateDay(s, d)).find(m => m.tpl === 'flexoes');
  assert.ok(flex, 'alguma missão de flexões');
  assert.equal(flex.target, 21);
  assert.equal(flex.sets, 3);
});

test('aviso de desequilíbrio adiciona missão de equilíbrio na dimensão fraca', () => {
  const s = baseState({ overall: { stage: 6, balance: 'aviso', weakest: 'foco', strongest: 'forca' } });
  const eq = generateDay(s, '2026-12-07').find(m => m.kind === 'equilibrio');
  assert.ok(eq);
  assert.equal(eq.dim, 'foco');
});

test('total de minutos respeita o tempo livre', () => {
  const s = baseState({ settings: { minutesPerDay: 40, gymDays: [1], restDays: {} } });
  const ms = generateDay(s, '2026-12-07');
  const total = ms.reduce((a, m) => a + m.minutes, 0);
  assert.ok(total <= 40, `total ${total}`);
});

test('missão extra e missão de penalidade entram quando pendentes', () => {
  const s = baseState({ pendingExtra: true, penalty: { due: '2026-12-07' } });
  const ms = generateDay(s, '2026-12-07');
  assert.ok(ms.some(m => m.kind === 'extra'));
  assert.ok(ms.some(m => m.kind === 'penalidade'));
});

test('a cada 3 conclusões a carga do modelo sobe 5%', () => {
  let s = baseState();
  for (let i = 0; i < 3; i++) s = onMissionDone(s, 'flexoes');
  assert.equal(s.templateLoad.flexoes, 1.05);
  assert.equal(s.templateCount.flexoes, 3);
});

test('ajuste de dificuldade pela taxa de 14 dias', () => {
  assert.equal(difficultyAdjust(0.95), 1.1);
  assert.equal(difficultyAdjust(0.8), 1);
  assert.equal(difficultyAdjust(0.5), 0.9);
});
