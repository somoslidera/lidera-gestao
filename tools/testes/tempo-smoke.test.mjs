// Tempo esgotado × falha real no rodar.mjs dos smokes (#436): tools/smoke/_tempo.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { classificar, merecePrimeiraRepeticao, veredito, textoCarga } from '../smoke/_tempo.mjs';

test('estouro do tempo-limite do runner é "tempo", mesmo que o smoke tenha imprimido ok', () => {
  assert.equal(classificar({ estourou: true, codigo: null, saida: 'gestao-filtros: ok' }), 'tempo');
  assert.equal(classificar({ estourou: true, codigo: 0 }), 'tempo');
});

test('código 0 sem estouro é ok', () => {
  assert.equal(classificar({ codigo: 0, saida: '' }), 'ok');
});

test('código ≠ 0 com "page.goto: Timeout" na saída é "tempo"', () => {
  const saida = 'Error: page.goto: Timeout 30000ms exceeded.\n  - navigating to "http://127.0.0.1:1/?demo=base", waiting until "load"';
  assert.equal(classificar({ codigo: 1, saida }), 'tempo');
});

test('código ≠ 0 sem estouro de tempo é falha, inclusive com outro Timeout na saída', () => {
  assert.equal(classificar({ codigo: 1, saida: 'x: FALHOU\n - a tabela passa da caixa' }), 'falha');
  assert.equal(classificar({ codigo: 2, saida: '' }), 'falha');
  assert.equal(classificar({ codigo: null, saida: '' }), 'falha');            // parou por sinal
  assert.equal(classificar({ codigo: 1, saida: 'locator.click: Timeout 5000ms exceeded' }), 'falha');   // elemento que não apareceu = bug, não máquina lenta
});

test('só "tempo" ganha segunda tentativa', () => {
  assert.equal(merecePrimeiraRepeticao('tempo'), true);
  assert.equal(merecePrimeiraRepeticao('falha'), false);
  assert.equal(merecePrimeiraRepeticao('ok'), false);
});

test('veredito: passou na primeira, na segunda (sobrecarga) ou falhou', () => {
  assert.deepEqual(veredito('ok'), { passou: true, sobrecarga: false, tentou: false });
  assert.deepEqual(veredito('tempo', 'ok'), { passou: true, sobrecarga: true, tentou: true });
  assert.deepEqual(veredito('tempo', 'tempo'), { passou: false, sobrecarga: false, tentou: true });
  assert.deepEqual(veredito('tempo', 'falha'), { passou: false, sobrecarga: false, tentou: true });
  assert.deepEqual(veredito('falha'), { passou: false, sobrecarga: false, tentou: false });
  assert.deepEqual(veredito('falha', 'ok'), { passou: false, sobrecarga: false, tentou: false });   // falha real nunca é reabilitada
  assert.deepEqual(veredito('tempo'), { passou: false, sobrecarga: false, tentou: false });
});

test('textoCarga formata com vírgula', () => {
  assert.equal(textoCarga([1.234, 5, 9.56]), '1,2 · 5,0 · 9,6');
});
