import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState, addDays } from '../js/core/state.js';
import { saveWorkout } from '../js/core/workouts.js';
import { closePendingDays } from '../js/core/day.js';

const cal = {
  hunterName: 'F', profile: { age: 30, sex: 'M', weightKg: 80, heightCm: 178 },
  tests: { lifts: [{ lift: 'supino', kg: 70, reps: 5 }, { lift: 'agachamento', kg: 90, reps: 5 }], pushups: 30, pullups: 6, cooperM: 2200, plankSec: 60 },
  focusAnswers: Array(10).fill(3), focusMin: 25, discAnswers: Array(5).fill(3), trainDays: 3,
  settings: { minutesPerDay: 120, gymDays: [] },
};

// Sem dias de academia: o físico alterna flexões e cardio pela paridade do dia.
function dayWith(tpl) {
  for (let i = 0; i < 4; i++) {
    const d = addDays('2026-12-07', i);
    const s = newState(cal, d);
    if (s.days[d].missions.some(m => m.tpl === tpl && m.kind === 'obrigatoria')) return { s, d };
  }
  throw new Error(`sem dia com ${tpl}`);
}

const pushups = (reps, n = 3) => [{ exId: 'Pushups', name: 'Flexão', sets: Array.from({ length: n }, () => ({ kg: 0, reps })) }];

test('flexões só concluem com as repetições registradas no treino do dia', () => {
  const { s, d } = dayWith('flexoes');
  const m = s.days[d].missions.find(x => x.tpl === 'flexoes');
  const pouco = saveWorkout(s, { date: d, time: '07:00', fichaId: null, entries: pushups(m.target - 5) }, d).state;
  const mp = pouco.days[d].missions.find(x => x.id === m.id);
  assert.equal(mp.done, false);
  assert.equal(mp.progress, (m.target - 5) * 3);
  const ok = saveWorkout(s, { date: d, time: '07:00', fichaId: null, entries: pushups(m.target) }, d).state;
  assert.equal(ok.days[d].missions.find(x => x.id === m.id).done, true);
});

test('flexões em treinos separados no mesmo dia somam', () => {
  const { s, d } = dayWith('flexoes');
  const m = s.days[d].missions.find(x => x.tpl === 'flexoes');
  let st = saveWorkout(s, { date: d, time: '07:00', fichaId: null, entries: pushups(m.target, 2) }, d).state;
  assert.equal(st.days[d].missions.find(x => x.id === m.id).done, false);
  st = saveWorkout(st, { date: d, time: '19:00', fichaId: null, entries: pushups(m.target, 1) }, d).state;
  assert.equal(st.days[d].missions.find(x => x.id === m.id).done, true);
});

test('cardio conclui pelos minutos registrados', () => {
  const { s, d } = dayWith('cardio');
  const m = s.days[d].missions.find(x => x.tpl === 'cardio');
  const st = saveWorkout(s, { date: d, time: '07:00', fichaId: null, entries: [{ exId: 'Running_Treadmill', name: 'Corrida', sets: [], cardio: { min: m.target, km: 0 } }] }, d).state;
  assert.equal(st.days[d].missions.find(x => x.id === m.id).done, true);
});

test('sem registro, a missão física fica pendente e conta como falha', () => {
  const { s, d } = dayWith('flexoes');
  const st = closePendingDays(s, addDays(d, 1));
  assert.equal(st.history[d].perfect, false);
});
