import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overallRank, xpBalanceMultiplier, sealStatus, applyRetest, daysBetween } from '../js/core/rank.js';

test('rank geral é a média dos estágios arredondada para baixo', () => {
  const r = overallRank({ forca: 7, resistencia: 8, foco: 8, disciplina: 8 }, 1);
  assert.equal(r.stage, 7);
  assert.equal(r.balance, 'ok');
});

test('diferença de 2 classes gera aviso, mas promove', () => {
  // forca B(10) vs foco D(4) = 2 classes
  const r = overallRank({ forca: 10, resistencia: 7, foco: 4, disciplina: 7 }, 1);
  assert.equal(r.balance, 'aviso');
  assert.equal(r.weakest, 'foco');
  assert.equal(r.strongest, 'forca');
  assert.equal(r.stage, 7);
});

test('diferença de 3 classes trava a promoção, sem cair', () => {
  // B(10), C(7), C(7), E(1) → média 6, mas travado no anterior 5
  const r = overallRank({ forca: 10, resistencia: 7, foco: 1, disciplina: 7 }, 5);
  assert.equal(r.balance, 'travado');
  assert.equal(r.stage, 5);
  // se a média for menor que o anterior, o rank cai normalmente (só a promoção trava)
  const r2 = overallRank({ forca: 10, resistencia: 7, foco: 1, disciplina: 7 }, 9);
  assert.equal(r2.stage, 6);
});

test('multiplicador de XP do equilíbrio', () => {
  const info = { balance: 'aviso', weakest: 'foco', strongest: 'forca' };
  assert.equal(xpBalanceMultiplier('forca', info), 0.5);
  assert.equal(xpBalanceMultiplier('foco', info), 1.5);
  assert.equal(xpBalanceMultiplier('resistencia', info), 1);
  assert.equal(xpBalanceMultiplier('forca', { balance: 'ok' }), 1);
});

test('selo após 14 dias sem registro', () => {
  assert.equal(daysBetween('2026-12-01', '2026-12-15'), 14);
  assert.equal(sealStatus('2026-12-01', '2026-12-15'), true);
  assert.equal(sealStatus('2026-12-01', '2026-12-14'), false);
  assert.equal(sealStatus(null, '2026-12-14'), false);
});

test('reteste: queda máxima de 1 estágio, subida livre', () => {
  assert.equal(applyRetest(12, 8), 11);
  assert.equal(applyRetest(12, 15), 15);
  assert.equal(applyRetest(12, 12), 12);
});
