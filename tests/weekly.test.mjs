import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState, completeMission, logTraining, applyRetestResult, validateImport, addDays } from '../js/core/state.js';
import { weeklyGoals, closePendingDays } from '../js/core/day.js';

const cal = {
  profile: { age: 30, sex: 'M', weightKg: 80, heightCm: 178 },
  tests: { pushups: 30, cooperM: 2300 }, focusAnswers: Array(10).fill(3), focusMin: 25, discAnswers: Array(5).fill(3), trainDays: 3,
  settings: { minutesPerDay: 120, gymDays: [1, 3] },
};
const MON = '2026-12-07';

test('metas semanais medem treinos, sessões de foco e taxa de missões', () => {
  let s = newState(cal, MON);
  s = logTraining(s, { date: MON, exerciseId: 'Pushups', name: 'Flexão', sets: [{ kg: 0, reps: 20 }] });
  const g = weeklyGoals(s, MON);
  assert.deepEqual(g.map(x => x.id), ['treinos', 'foco', 'missoes']);
  assert.equal(g[0].target, 2);
  assert.equal(g[0].progress, 1);
});

test('domingo fecha a semana e paga XP pelas metas atingidas, uma única vez', () => {
  let s = newState(cal, MON);
  for (let i = 0; i < 7; i++) {
    const d = addDays(MON, i);
    s = closePendingDays(s, d);
    s = logTraining(s, { date: d, exerciseId: 'Pushups', name: 'Flexão', sets: [{ kg: 0, reps: 20 }] });
    for (const m of s.days[d].missions) s = completeMission(s, m.id, d);
  }
  const before = s.xpTotal;
  s = closePendingDays(s, addDays(MON, 7)); // fecha o domingo
  assert.ok(s.weeklyClosed[MON]);
  assert.ok(s.xpTotal >= before + 120, `ganhou ${s.xpTotal - before}`);
  const again = closePendingDays(s, addDays(MON, 7));
  assert.equal(again.xpTotal, s.xpTotal);
});

test('calibração conta como teste do mês', () => {
  const s = newState(cal, '2027-01-04');
  assert.equal(s.lastRetestMonth, '2027-01');
  assert.ok(!s.days['2027-01-04'].missions.some(x => x.kind === 'mensal'));
});

test('primeira semana do mês tem missão de reteste mensal; reteste a conclui', () => {
  let s = newState(cal, '2026-12-31');
  s = closePendingDays(s, '2027-01-04');
  const m = s.days['2027-01-04'].missions.find(x => x.kind === 'mensal');
  assert.ok(m, 'missão mensal');
  assert.equal(m.dim, s.overall.weakest);
  s = applyRetestResult(s, m.dim, m.dim === 'resistencia' ? { cooperM: 2400 } : m.dim === 'forca' ? { pushups: 32 } : m.dim === 'foco' ? { focusMin: 30 } : { trainDays: 3 }, '2027-01-04');
  assert.equal(s.lastRetestMonth, '2027-01');
  assert.ok(s.days['2027-01-04'].missions.find(x => x.kind === 'mensal').done);
  // depois do reteste no mês, não aparece de novo
  s = closePendingDays(s, '2027-01-05');
  assert.ok(!s.days['2027-01-05'].missions.some(x => x.kind === 'mensal'));
});

test('missão mensal não conta como falha', () => {
  let s = newState(cal, '2026-12-31');
  for (const m of s.days['2026-12-31'].missions) s = completeMission(s, m.id, '2026-12-31');
  s = closePendingDays(s, '2027-01-01');
  assert.ok(s.days['2027-01-01'].missions.some(x => x.kind === 'mensal'));
  for (const m of s.days['2027-01-01'].missions.filter(x => x.kind !== 'mensal')) s = completeMission(s, m.id, '2027-01-01');
  s = closePendingDays(s, '2027-01-02');
  assert.equal(s.recidivism, 0);
});

test('backup sem campos essenciais é rejeitado', () => {
  const ok = JSON.parse(JSON.stringify(newState(cal, MON)));
  for (const k of ['sealed', 'lastActivity', 'stages', 'overall']) {
    const bad = { ...ok };
    delete bad[k];
    assert.equal(validateImport(bad).ok, false, k);
  }
});
