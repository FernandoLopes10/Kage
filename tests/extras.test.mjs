import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState, declareRest, addGoal, completeGoal } from '../js/core/state.js';

const cal = {
  profile: { age: 30, sex: 'M', weightKg: 80, heightCm: 178 },
  tests: { pushups: 30 }, focusAnswers: Array(10).fill(3), focusMin: 25, discAnswers: Array(5).fill(3), trainDays: 3,
  settings: { minutesPerDay: 60, gymDays: [1, 3, 5] },
};
const D0 = '2026-12-07'; // segunda

test('descanso planejado precisa ser com antecedência e no máximo 2 por semana', () => {
  let s = newState(cal, D0);
  assert.equal(declareRest(s, D0, 'descanso', D0).error, 'O descanso planejado deve ser marcado com antecedência.');
  let r = declareRest(s, '2026-12-08', 'descanso', D0); assert.ok(!r.error); s = r.state;
  r = declareRest(s, '2026-12-10', 'descanso', D0); assert.ok(!r.error); s = r.state;
  r = declareRest(s, '2026-12-12', 'descanso', D0);
  assert.match(r.error, /2 dias/);
  // semana seguinte libera de novo
  assert.ok(!declareRest(s, '2026-12-14', 'descanso', D0).error);
});

test('imprevisto pode ser hoje e não conta no limite', () => {
  const s = newState(cal, D0);
  const r = declareRest(s, D0, 'imprevisto', D0);
  assert.ok(!r.error);
  assert.equal(r.state.settings.restDays[D0], 'imprevisto');
  // missões físicas de hoje são removidas
  assert.ok(!r.state.days[D0].missions.some(m => m.dim === 'forca' || m.dim === 'resistencia'));
});

test('dia passado não pode ser declarado', () => {
  const s = newState(cal, D0);
  assert.ok(declareRest(s, '2026-12-01', 'imprevisto', D0).error);
});

test('meta pessoal concluída dá XP uma única vez', () => {
  let s = newState(cal, D0);
  s = addGoal(s, 'Ler um livro', '2026-12-31', D0);
  const id = s.goals[0].id;
  s = completeGoal(s, id, D0);
  assert.equal(s.xpTotal, 30);
  s = completeGoal(s, id, D0);
  assert.equal(s.xpTotal, 30);
  assert.equal(s.goals[0].done, true);
});
