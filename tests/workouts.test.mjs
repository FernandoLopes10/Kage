import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../js/core/state.js';
import { createFicha, updateFicha, deleteFicha, suggestedFicha, lastSets, saveWorkout, deleteWorkout, weekSummary } from '../js/core/workouts.js';

const cal = {
  hunterName: 'F', profile: { age: 30, sex: 'M', weightKg: 80, heightCm: 178 },
  tests: { lifts: [{ lift: 'supino', kg: 70, reps: 5 }, { lift: 'agachamento', kg: 90, reps: 5 }], pullups: 6, cooperM: 2200, plankSec: 60 },
  focusAnswers: Array(10).fill(3), focusMin: 25, discAnswers: Array(5).fill(3), trainDays: 3,
  settings: { minutesPerDay: 120, gymDays: [1, 3, 5] },
};
const MON = '2026-12-07';
const fichaA = { name: 'Ficha A — Peito', weekdays: [1], exercises: [
  { exId: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Supino', sets: 3, reps: 8 },
  { exId: 'Dumbbell_Bench_Press', name: 'Supino com Halteres', sets: 3, reps: 10 },
] };

function withFicha() {
  const r = createFicha(newState(cal, MON), fichaA);
  assert.ok(!r.error, r.error);
  return r.state;
}

test('cria, sugere pelo dia, edita e exclui ficha', () => {
  let s = withFicha();
  const f = s.fichas[0];
  assert.equal(suggestedFicha(s, MON).id, f.id);
  assert.equal(suggestedFicha(s, '2026-12-08'), null);
  s = updateFicha(s, f.id, { ...fichaA, name: 'Ficha A', weekdays: [2] }).state;
  assert.equal(s.fichas[0].name, 'Ficha A');
  assert.equal(suggestedFicha(s, '2026-12-08').id, f.id);
  s = deleteFicha(s, f.id);
  assert.equal(s.fichas.length, 0);
});

test('ficha precisa de nome e de exercícios', () => {
  const s = newState(cal, MON);
  assert.ok(createFicha(s, { name: '', exercises: fichaA.exercises }).error);
  assert.ok(createFicha(s, { name: 'X', exercises: [] }).error);
});

test('salvar treino registra séries, eleva a nota e conclui o treino de força', () => {
  let s = withFicha();
  const f = s.fichas[0];
  const target = s.days[MON].missions.find(m => m.tpl === 'treino_forca').target;
  const sets = Array.from({ length: target }, () => ({ kg: 100, reps: 5 }));
  const antes = s.scores.forca;
  const r = saveWorkout(s, { date: MON, time: '19:30', fichaId: f.id, entries: [{ exId: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Supino', sets }] }, MON);
  assert.ok(!r.error, r.error);
  s = r.state;
  assert.equal(s.workouts.length, 1);
  assert.equal(s.workouts[0].fichaName, 'Ficha A — Peito');
  assert.ok(s.scores.forca > antes);
  assert.equal(s.days[MON].missions.find(m => m.tpl === 'treino_forca').done, true);
  assert.equal(s.trainingLog.filter(l => l.workoutId === s.workouts[0].id).length, 1);
});

test('última carga: da mesma ficha, com fallback para qualquer registro', () => {
  let s = withFicha();
  const f = s.fichas[0];
  s = saveWorkout(s, { date: MON, time: '07:00', fichaId: null, entries: [{ exId: 'Dumbbell_Bench_Press', name: 'Supino com Halteres', sets: [{ kg: 24, reps: 10 }] }] }, MON).state;
  assert.deepEqual(lastSets(s, 'Dumbbell_Bench_Press', f.id), [{ kg: 24, reps: 10 }]);
  s = saveWorkout(s, { date: MON, time: '19:00', fichaId: f.id, entries: [{ exId: 'Dumbbell_Bench_Press', name: 'Supino com Halteres', sets: [{ kg: 26, reps: 8 }] }] }, MON).state;
  assert.deepEqual(lastSets(s, 'Dumbbell_Bench_Press', f.id), [{ kg: 26, reps: 8 }]);
  assert.equal(lastSets(s, 'Barbell_Squat', f.id), null);
});

test('datas válidas: até 6 dias para trás, nunca no futuro', () => {
  const s = withFicha();
  const e = [{ exId: 'Pushups', name: 'Flexão', sets: [{ kg: 0, reps: 20 }] }];
  assert.ok(saveWorkout(s, { date: '2026-12-08', time: '10:00', fichaId: null, entries: e }, MON).error);
  assert.ok(saveWorkout(s, { date: '2026-11-30', time: '10:00', fichaId: null, entries: e }, MON).error);
  assert.ok(!saveWorkout(s, { date: '2026-12-01', time: '10:00', fichaId: null, entries: e }, MON).error);
  assert.ok(saveWorkout(s, { date: MON, time: '25:00', fichaId: null, entries: e }, MON).error);
  assert.ok(saveWorkout(s, { date: MON, time: '10:00', fichaId: null, entries: [{ exId: 'Pushups', name: 'Flexão', sets: [] }] }, MON).error);
});

test('excluir treino remove o registro, mantém as notas; excluir ficha mantém o nome no treino', () => {
  let s = withFicha();
  const f = s.fichas[0];
  s = saveWorkout(s, { date: MON, time: '19:30', fichaId: f.id, entries: [{ exId: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Supino', sets: [{ kg: 100, reps: 5 }] }] }, MON).state;
  const nota = s.scores.forca;
  s = deleteFicha(s, f.id);
  assert.equal(s.workouts[0].fichaName, 'Ficha A — Peito');
  s = deleteWorkout(s, s.workouts[0].id);
  assert.equal(s.workouts.length, 0);
  assert.equal(s.trainingLog.filter(l => l.workoutId).length, 0);
  assert.equal(s.scores.forca, nota);
});

test('resumo da semana marca os dias treinados', () => {
  let s = withFicha();
  s = saveWorkout(s, { date: MON, time: '19:30', fichaId: null, entries: [{ exId: 'Pushups', name: 'Flexão', sets: [{ kg: 0, reps: 20 }] }] }, MON).state;
  const w = weekSummary(s, MON);
  assert.equal(w.length, 7);
  assert.equal(w[0].date, MON);
  assert.equal(w[0].workouts.length, 1);
  assert.equal(w[1].workouts.length, 0);
});
