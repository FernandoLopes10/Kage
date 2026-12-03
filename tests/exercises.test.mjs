import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIFT_MAP, PUSHUP_ID, PULLUP_ID } from '../js/core/state.js';

const ex = JSON.parse(readFileSync(new URL('../js/data/exercises.json', import.meta.url)));
const byId = Object.fromEntries(ex.map(e => [e.id, e]));
const byEn = Object.fromEntries(ex.map(e => [e.en, e]));

test('banco completo com ids únicos', () => {
  assert.equal(ex.length, 876);
  assert.equal(new Set(ex.map(e => e.id)).size, 876);
});

test('traduções principais', () => {
  assert.equal(byEn['Dumbbell Bench Press'].pt, 'Supino com Halteres');
  assert.match(byEn['Incline Dumbbell Curl'].pt, /Rosca/);
  assert.match(byEn['Incline Dumbbell Curl'].pt, /Inclinada/);
  assert.match(byEn['Barbell Squat'].pt, /Agachamento/);
  assert.match(byEn['Barbell Deadlift'].pt, /Levantamento Terra/);
});

test('exercícios usados pelas normas existem no banco', () => {
  for (const id of [...Object.keys(LIFT_MAP), PUSHUP_ID, PULLUP_ID]) assert.ok(byId[id], id);
});

test('todo exercício tem nome em PT e grupo muscular', () => {
  assert.ok(ex.every(e => e.pt && e.pt.length > 1 && Array.isArray(e.mus)));
});

test('sem palavras soltas ou ordem quebrada nas pegadas', () => {
  assert.equal(byEn['Triceps Pushdown'].pt, 'Tríceps Pulley');
  assert.equal(byEn['Barbell Bench Press - Medium Grip'].pt, 'Supino Pegada Média com Barra');
  assert.ok(ex.every(e => !/\s(de|com|no|na)$/.test(e.pt)), 'nenhum nome termina em preposição');
});
