// Atualização do Flow (#582): que atualização falta na aba, e a guarda do versao.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './carregar.mjs';
import { app, jsonDe } from './demo.mjs';

const a = app();
const MIN = 60e3, T = 1798470000000;
function nivel(j, minha, srv = 0, doc = 0, agora = T) {
  a.ctx.__v = JSON.stringify([j, minha, srv, doc, agora]);
  return jsonDe(a, '(function(){return verNivel.apply(null,JSON.parse(__v));})()');
}

test('versao.json e VER_MAIOR sobem juntos, e a obrigatória nunca passa da versão publicada', () => {
  const v = JSON.parse(fs.readFileSync(path.join(RAIZ, 'versao.json'), 'utf8'));
  const minha = jsonDe(a, 'VER_MAIOR');
  assert.equal(v.maior, minha);
  assert.ok(!v.obrigatoria || v.obrigatoria <= minha, 'obrigatoria à frente do VER_MAIOR bloquearia todo mundo');
  assert.equal(nivel(v, minha), '');
});

test('obrigatória vence a maior; quem já passou da obrigatória só recebe o aviso', () => {
  const v = { maior: '2027-01-10', obrigatoria: '2027-01-05' };
  assert.equal(nivel(v, '2026-12-28'), 'obrigatoria');
  assert.equal(nivel(v, '2027-01-05'), 'maior');
  assert.equal(nivel(v, '2027-01-10'), '');
  assert.equal(nivel({ maior: '2026-12-28b' }, '2026-12-28'), 'maior');
});

test('versao.json sem o campo, vazio ou estragado não avisa nem bloqueia', () => {
  for (const v of [{}, null, { maior: 9 }, { maior: 'zzz', obrigatoria: 'zzz' }]) assert.equal(nivel(v, '2026-12-28'), '');
});

test('versão comum: só com o site mais novo que a aba, fora da folga dos servidores e já espalhada', () => {
  const v = { maior: '2026-12-28' }, m = '2026-12-28';
  assert.equal(nivel(v, m, T - 60 * MIN, T - 600 * MIN), 'comum');
  assert.equal(nivel(v, m, T - 60 * MIN, T - 60 * MIN - 2000), '');   // mesma publicação, servidores diferentes
  assert.equal(nivel(v, m, T - 5 * MIN, T - 600 * MIN), '');          // acabou de sair
  assert.equal(nivel(v, m, 0, T - 600 * MIN), '');                    // sem data do servidor
  assert.equal(nivel(v, m, T - 600 * MIN, T - 60 * MIN), '');         // aba mais nova que o site
});
