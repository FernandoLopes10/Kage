import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState, completeMission, logTraining, validateImport, addDays, applyRetestResult, addTask, toggleTask } from '../js/core/state.js';
import { closePendingDays } from '../js/core/day.js';

const cal = {
  profile: { age: 30, sex: 'M', weightKg: 80, heightCm: 178, waistCm: 85 },
  tests: { lifts: [{ lift: 'supino', kg: 80, reps: 5 }], pushups: 30, cooperM: 2300, plankSec: 90 },
  focusAnswers: Array(10).fill(3), focusMin: 25,
  discAnswers: Array(5).fill(3), trainDays: 3,
  settings: { minutesPerDay: 90, gymDays: [1, 3, 5] },
};
const D0 = '2026-12-07';

function doAll(s, date) {
  for (const m of s.days[date].missions) s = completeMission(s, m.id, date);
  return s;
}

test('novo estado calcula notas, estágios e missões de hoje', () => {
  const s = newState(cal, D0);
  assert.ok(s.scores.forca > 0 && s.scores.resistencia > 0);
  assert.ok(s.stages.forca >= 1);
  assert.equal(s.lastClosed, '2026-12-06');
  assert.ok(s.days[D0].missions.length >= 3);
});

test('5 dias sem abrir o app → 5 fechamentos, sem duplicar', () => {
  let s = newState(cal, D0);
  s = closePendingDays(s, addDays(D0, 5));
  assert.equal(s.lastClosed, addDays(D0, 4));
  assert.equal(Object.keys(s.history).length, 5);
  assert.equal(s.recidivism, 5);
  const again = closePendingDays(s, addDays(D0, 5));
  assert.equal(Object.keys(again.history).length, 5);
  assert.equal(again.recidivism, 5);
});

test('dia com tudo cumprido é perfeito e conta sequência', () => {
  let s = newState(cal, D0);
  s = doAll(s, D0);
  assert.ok(s.xpTotal > 0);
  s = closePendingDays(s, addDays(D0, 1));
  assert.equal(s.streak, 1);
  assert.equal(s.recidivism, 0);
});

test('descanso declarado conta como perfeito', () => {
  let s = newState(cal, D0);
  s.settings.restDays[D0] = 'descanso';
  s = closePendingDays(s, addDays(D0, 1));
  assert.equal(s.streak, 1);
  assert.equal(s.recidivism, 0);
});

test('falha gera missão extra no dia seguinte e dívida na segunda', () => {
  let s = newState(cal, D0);
  s = closePendingDays(s, addDays(D0, 1));
  assert.equal(s.recidivism, 1);
  assert.ok(s.days[addDays(D0, 1)].missions.some(m => m.kind === 'extra'));
  s = closePendingDays(s, addDays(D0, 2));
  assert.equal(s.xpDebt, 10);
});

test('missão de penalidade: cumprir redime, falhar derruba a Disciplina', () => {
  let s = newState(cal, D0);
  s = closePendingDays(s, addDays(D0, 5)); // nível 5, penalidade criada
  const pd = s.penalty.due;
  assert.ok(s.days[pd].missions.some(m => m.kind === 'penalidade'));
  const redimido = closePendingDays(doAll(structuredClone(s), pd), addDays(pd, 1));
  assert.equal(redimido.recidivism, 0);
  assert.ok(redimido.titles.includes('Ressurgido'));
  const antes = s.stages.disciplina;
  const falhou = closePendingDays(s, addDays(pd, 1));
  assert.equal(falhou.stages.disciplina, Math.max(1, antes - 1));
});

test('registro de treino eleva a nota de força, nunca reduz', () => {
  let s = newState(cal, D0);
  const antes = s.scores.forca;
  s = logTraining(s, { date: D0, exerciseId: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Supino', sets: [{ kg: 110, reps: 3 }] });
  assert.ok(s.scores.forca > antes);
  const depois = s.scores.forca;
  s = logTraining(s, { date: D0, exerciseId: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Supino', sets: [{ kg: 40, reps: 3 }] });
  assert.equal(s.scores.forca, depois);
  assert.equal(s.lastActivity.forca, D0);
});

test('séries registradas completam o treino de força do dia', () => {
  let s = newState(cal, D0); // segunda = dia de academia
  const m = s.days[D0].missions.find(x => x.tpl === 'treino_forca');
  const sets = Array.from({ length: m.target }, () => ({ kg: 20, reps: 10 }));
  s = logTraining(s, { date: D0, exerciseId: 'Dumbbell_Bench_Press', name: 'Supino com Halteres', sets });
  assert.equal(s.days[D0].missions.find(x => x.tpl === 'treino_forca').done, true);
});

test('tarefas concluídas completam a missão de disciplina', () => {
  let s = newState(cal, D0);
  const m = s.days[D0].missions.find(x => x.tpl === 'tarefas');
  for (let i = 0; i < m.target; i++) {
    s = addTask(s, `t${i}`, D0);
    s = toggleTask(s, s.tasks[s.tasks.length - 1].id, D0);
  }
  assert.equal(s.days[D0].missions.find(x => x.tpl === 'tarefas').done, true);
});

test('reteste com queda limita a 1 estágio e tira o selo', () => {
  let s = newState(cal, D0);
  s.sealed.resistencia = true;
  const antes = s.stages.resistencia;
  s = applyRetestResult(s, 'resistencia', { cooperM: 800 }, D0);
  assert.equal(s.stages.resistencia, Math.max(1, antes - 1));
  assert.equal(s.sealed.resistencia, false);
});

test('importação inválida é rejeitada', () => {
  assert.equal(validateImport(null).ok, false);
  assert.equal(validateImport({ version: 99 }).ok, false);
  assert.equal(validateImport({ ...newState(cal, D0), scores: { forca: 'x' } }).ok, false);
  assert.equal(validateImport(JSON.parse(JSON.stringify(newState(cal, D0)))).ok, true);
});
