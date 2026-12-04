import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState, applyEvaluation, migrateState, validateImport, logTraining, completeMission } from '../js/core/state.js';
import { missingCategories, dimensionStatus } from '../js/core/evaluation.js';
import { overallRank } from '../js/core/rank.js';
import { closePendingDays } from '../js/core/day.js';

const base = {
  hunterName: 'Fernando',
  profile: { age: 30, sex: 'M', weightKg: 80, heightCm: 178 },
  focusAnswers: Array(10).fill(3), focusMin: 25, discAnswers: Array(5).fill(3), trainDays: 3,
  settings: { minutesPerDay: 120, gymDays: [1, 3, 5] },
};
const D0 = '2026-12-07';
const completo = { lifts: [{ lift: 'supino', kg: 80, reps: 5 }, { lift: 'agachamento', kg: 100, reps: 5 }], pullups: 8, cooperM: 2300, plankSec: 90 };

test('dimensão sem nenhum teste fica não avaliada e fora da média', () => {
  const s = newState({ ...base, tests: { lifts: [{ lift: 'supino', kg: 80, reps: 5 }] } }, D0);
  assert.equal(s.scores.resistencia, null);
  assert.equal(s.stages.resistencia, null);
  assert.equal(dimensionStatus(s, 'resistencia'), 'nao_avaliada');
  const avg = Math.floor((s.stages.forca + s.stages.foco + s.stages.disciplina) / 3);
  assert.equal(s.overall.stage, avg);
  assert.equal(s.overall.provisional, true);
  assert.equal(s.hunterName, 'Fernando');
});

test('overallRank ignora dimensões nulas no equilíbrio', () => {
  const r = overallRank({ forca: 12, resistencia: null, foco: 10, disciplina: 11 }, 18);
  assert.equal(r.balance, 'ok');
  assert.notEqual(r.weakest, 'resistencia');
});

test('dados parciais deixam a dimensão provisória com as categorias pendentes', () => {
  const s = newState({ ...base, tests: { lifts: [{ lift: 'supino', kg: 80, reps: 5 }], cooperM: 2300, plankSec: 60 } }, D0);
  assert.equal(dimensionStatus(s, 'forca'), 'provisoria');
  assert.equal(dimensionStatus(s, 'resistencia'), 'avaliada');
  assert.deepEqual(missingCategories(s).map(c => c.cat), ['puxar', 'pernas']);
});

test('tudo informado: nenhuma pendência e rank não provisório', () => {
  const s = newState({ ...base, tests: completo }, D0);
  assert.deepEqual(missingCategories(s), []);
  assert.equal(s.overall.provisional, false);
});

test('avaliação de dimensão provisória recalcula livre, sem limite de queda', () => {
  let s = newState({ ...base, tests: { lifts: [{ lift: 'supino', kg: 120, reps: 5 }] } }, D0);
  const antes = s.stages.forca;
  s = applyEvaluation(s, 'forca', { pullups: 0, lifts: [{ lift: 'agachamento', kg: 40, reps: 3 }] }, D0);
  assert.equal(dimensionStatus(s, 'forca'), 'avaliada');
  assert.ok(s.stages.forca < antes - 1, `${antes} -> ${s.stages.forca}`);
});

test('reavaliação de dimensão já avaliada mantém o limite de 1 estágio', () => {
  let s = newState({ ...base, tests: completo }, D0);
  const antes = s.stages.resistencia;
  s = applyEvaluation(s, 'resistencia', { cooperM: 800, plankSec: 5 }, D0);
  assert.equal(s.stages.resistencia, Math.max(1, antes - 1));
});

test('não avaliada passa a avaliada quando recebe dados', () => {
  let s = newState({ ...base, tests: completo }, D0);
  s = newState({ ...base, tests: { lifts: completo.lifts, pullups: 8 } }, D0);
  s = applyEvaluation(s, 'resistencia', { cooperM: 2300, plankSec: 90 }, D0);
  assert.equal(dimensionStatus(s, 'resistencia'), 'avaliada');
  assert.ok(s.scores.resistencia > 0);
});

test('treino registrado também resolve pendência', () => {
  let s = newState({ ...base, tests: { lifts: [{ lift: 'supino', kg: 80, reps: 5 }], pullups: 5 } }, D0);
  assert.deepEqual(missingCategories(s).map(c => c.cat).filter(c => c === 'pernas'), ['pernas']);
  s = logTraining(s, { date: D0, exerciseId: 'Barbell_Squat', name: 'Agachamento', sets: [{ kg: 90, reps: 5 }] });
  assert.ok(!missingCategories(s).some(c => c.cat === 'pernas'));
});

test('migração v1 → v2: dimensão sem dados vira nula; XP e histórico preservados', () => {
  const v1 = JSON.parse(JSON.stringify(newState({ ...base, tests: { lifts: [{ lift: 'supino', kg: 80, reps: 5 }] } }, D0)));
  v1.version = 1; v1.scores.resistencia = 0; v1.stages.resistencia = 1; v1.xp = 120; v1.xpTotal = 300;
  delete v1.hunterName; delete v1.fichas; delete v1.workouts;
  assert.equal(validateImport(v1).ok, true);
  const s = migrateState(v1);
  assert.equal(s.version, 2);
  assert.equal(s.scores.resistencia, null);
  assert.equal(s.xpTotal, 300);
  assert.deepEqual(s.fichas, []);
  assert.deepEqual(s.workouts, []);
  assert.equal(typeof s.hunterName, 'string');
});

test('validação aceita null só em força e resistência', () => {
  const s = JSON.parse(JSON.stringify(newState({ ...base, tests: {} }, D0)));
  assert.equal(validateImport(s).ok, true);
  s.scores.foco = null;
  assert.equal(validateImport(s).ok, false);
});

// ---------- Task 2: missões de avaliação ----------
test('pendências geram até 2 missões de avaliação, opcionais', () => {
  const s = newState({ ...base, tests: { lifts: [{ lift: 'supino', kg: 80, reps: 5 }] } }, D0);
  const av = s.days[D0].missions.filter(m => m.kind === 'avaliacao');
  assert.equal(av.length, 2);
  assert.ok(av.every(m => m.xp === 30));
});

test('missões de avaliação não contam como falha', () => {
  let s = newState({ ...base, tests: { lifts: [{ lift: 'supino', kg: 80, reps: 5 }] } }, D0);
  for (const m of s.days[D0].missions.filter(x => x.kind !== 'avaliacao')) s = completeMission(s, m.id, D0);
  s = closePendingDays(s, '2026-12-08');
  assert.equal(s.recidivism, 0);
});

test('avaliação conclui a missão da categoria resolvida', () => {
  let s = newState({ ...base, tests: { lifts: [{ lift: 'supino', kg: 80, reps: 5 }], cooperM: 2300, plankSec: 60 } }, D0);
  const puxar = s.days[D0].missions.find(m => m.kind === 'avaliacao' && m.cat === 'puxar');
  assert.ok(puxar);
  const before = s.xpTotal;
  s = applyEvaluation(s, 'forca', { pullups: 6 }, D0);
  assert.equal(s.days[D0].missions.find(m => m.id === puxar.id).done, true);
  assert.ok(s.xpTotal > before);
});
