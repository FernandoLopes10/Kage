import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  epley1RM, interp, strengthScore, enduranceScore, focusScore,
  disciplineInitialScore, bodyMetrics, validateCalibration,
} from '../js/core/scoring.js';

const homem = { age: 30, sex: 'M', weightKg: 80, heightCm: 178, waistCm: 85 };
const homem25 = { ...homem, age: 25 };

test('epley estima 1RM', () => {
  assert.ok(Math.abs(epley1RM(100, 5) - 116.67) < 0.01);
  assert.equal(epley1RM(100, 1), 100);
  assert.equal(epley1RM(0, 5), 0);
});

test('interp é linear entre âncoras e satura nas pontas', () => {
  const a = [[0, 0], [10, 50], [20, 100]];
  assert.equal(interp(5, a), 25);
  assert.equal(interp(-3, a), 0);
  assert.equal(interp(99, a), 100);
});

test('supino 98 kg com 80 kg de peso corporal fica no nível intermediário (~50)', () => {
  const r = strengthScore(homem, { lifts: [{ lift: 'supino', kg: 98, reps: 1 }] });
  assert.ok(Math.abs(r.score - 50) <= 1, `nota ${r.score}`);
});

test('47 flexões aos 25 anos é excelente (85)', () => {
  assert.equal(strengthScore(homem25, { pushups: 47 }).parts.flexoes, 85);
});

test('Cooper 2200 m, homem 25 anos, é média (40)', () => {
  assert.equal(enduranceScore(homem25, { cooperM: 2200 }).score, 40);
});

test('tempo de 3 km vira distância equivalente de Cooper', () => {
  // 3 km em 12 min = 3000 m em 12 min
  const a = enduranceScore(homem25, { run3kSec: 720 }).score;
  const b = enduranceScore(homem25, { cooperM: 3000 }).score;
  assert.equal(a, b);
});

test('sem testes a nota é 0, sem NaN', () => {
  assert.equal(strengthScore(homem, {}).score, 0);
  assert.equal(enduranceScore(homem, {}).score, 0);
  assert.equal(focusScore([], undefined).score, 0);
});

test('foco máximo: respostas 5 e 120 min = 100', () => {
  assert.equal(focusScore(Array(10).fill(5), 120).score, 100);
  assert.equal(focusScore(Array(10).fill(1), 0).score, 0);
});

test('disciplina inicial combina questionário e frequência de treino', () => {
  assert.equal(disciplineInitialScore(Array(5).fill(5), 7).score, 100);
  assert.equal(disciplineInitialScore(Array(5).fill(1), 0).score, 0);
});

test('IMC e relação cintura/altura', () => {
  const m = bodyMetrics(homem);
  assert.equal(m.imc, 25.2);
  assert.equal(m.rce, 0.48);
  assert.equal(m.rceLabel, 'Saudável');
});

test('validação rejeita entradas absurdas', () => {
  assert.ok(validateCalibration({ ...homem, weightKg: 0 }, {}).length > 0);
  assert.ok(validateCalibration(homem, { pushups: 500 }).length > 0);
  assert.ok(validateCalibration({ ...homem, sex: 'X' }, {}).length > 0);
  assert.deepEqual(validateCalibration(homem, { pushups: 30, cooperM: 2400 }), []);
});
