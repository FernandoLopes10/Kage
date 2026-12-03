import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stageFromScore, classOf, classIndex, stageInfo } from '../js/core/scale.js';
import { CHARACTERS } from '../js/data/characters.js';

test('escala tem 18 personagens, um por anime', () => {
  assert.equal(CHARACTERS.length, 18);
  assert.equal(new Set(CHARACTERS.filter(c => c.anime).map(c => c.anime)).size, 17); // Figurante não tem anime
  assert.equal(CHARACTERS[17].name, 'Shadow');
  assert.equal(CHARACTERS[7].name, 'Asta');
});

test('nota vira estágio 1–15 em faixas de 6 pontos', () => {
  assert.equal(stageFromScore(0), 1);
  assert.equal(stageFromScore(5), 1);
  assert.equal(stageFromScore(6), 2);
  assert.equal(stageFromScore(89), 15);
});

test('Classe S exige nota ≥ 90 e tempo de disciplina em sequência', () => {
  assert.equal(stageFromScore(95, {}), 15);
  assert.equal(stageFromScore(95), 15);
  assert.equal(stageFromScore(95, { s16: true }), 16);
  assert.equal(stageFromScore(95, { s16: true, s17: true }), 17);
  assert.equal(stageFromScore(95, { s16: true, s17: true, s18: true }), 18);
  assert.equal(stageFromScore(95, { s17: true, s18: true }), 15);
  assert.equal(stageFromScore(80, { s16: true, s17: true, s18: true }), 14);
});

test('notas inválidas viram estágio 1', () => {
  assert.equal(stageFromScore(NaN), 1);
  assert.equal(stageFromScore(-10), 1);
});

test('classes agrupam 3 estágios', () => {
  assert.equal(classOf(1), 'E');
  assert.equal(classOf(9), 'C');
  assert.equal(classOf(10), 'B');
  assert.equal(classOf(18), 'S');
  assert.equal(classIndex(10), 3);
  assert.deepEqual(stageInfo(8), { stage: 8, className: 'C', name: 'Asta', anime: 'Black Clover' });
});
