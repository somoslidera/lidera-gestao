// Repartição dos smokes entre as partes do CI (#356): tools/smoke/_partes.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { repartir, pesoPadrao } from '../smoke/_partes.mjs';

const duracoes = JSON.parse(readFileSync(new URL('../smoke/_duracoes.json', import.meta.url), 'utf8'));
const nomes = readdirSync(new URL('../smoke/', import.meta.url)).filter((f) => f.endsWith('.mjs') && !f.startsWith('_') && f !== 'rodar.mjs').sort();

test('as 4 partes juntas rodam cada smoke exatamente uma vez', () => {
  const partes = repartir(nomes, 4, duracoes);
  assert.equal(partes.length, 4);
  const todos = partes.flat().sort();
  assert.deepEqual(todos, nomes);
});

test('determinística: mesma lista, mesma divisão (a ordem de entrada não importa)', () => {
  const a = repartir(nomes, 4, duracoes);
  const b = repartir([...nomes].reverse(), 4, duracoes);
  assert.deepEqual(a, b);
});

test('os 3 mais lentos do registro ficam em partes diferentes', () => {
  const top = Object.entries(duracoes).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 3).map(([k]) => k + '.mjs');
  const partes = repartir(nomes, 4, duracoes);
  const onde = top.map((f) => partes.findIndex((p) => p.includes(f)));
  assert.ok(onde.every((i) => i >= 0), 'os mais lentos precisam existir na pasta: ' + top);
  assert.equal(new Set(onde).size, 3);
});

test('smoke novo, sem duração registrada, entra em alguma parte (peso padrão = mediana)', () => {
  const lista = [...nomes, 'smoke-novo-sem-duracao.mjs'];
  const partes = repartir(lista, 4, duracoes);
  assert.equal(partes.flat().filter((f) => f === 'smoke-novo-sem-duracao.mjs').length, 1);
  assert.equal(partes.flat().length, lista.length);
  assert.ok(pesoPadrao(duracoes) > 0);
  assert.equal(pesoPadrao({}), 30);
});

test('equilibra: a parte mais carregada fica perto da média (registro atual)', () => {
  const partes = repartir(nomes, 4, duracoes);
  const carga = partes.map((p) => p.reduce((s, f) => s + (duracoes[f.replace(/\.mjs$/, '')] ?? pesoPadrao(duracoes)), 0));
  const media = carga.reduce((a, b) => a + b, 0) / 4;
  assert.ok(Math.max(...carga) <= media * 1.1, 'cargas: ' + carga);
});

test('lista com menos smokes que partes: nenhuma sobra nem repetição', () => {
  const partes = repartir(['a.mjs', 'b.mjs'], 4, {});
  assert.deepEqual(partes.flat().sort(), ['a.mjs', 'b.mjs']);
});

test('rodar.mjs: --parte inválida continua saindo com erro 2', async () => {
  const { spawnSync } = await import('node:child_process');
  for (const p of ['0/4', '5/4', 'x', '2/0']) {
    const r = spawnSync(process.execPath, [new URL('../smoke/rodar.mjs', import.meta.url).pathname, `--parte=${p}`, '--conferir'], { encoding: 'utf8' });
    assert.equal(r.status, 2, p);
    assert.match(r.stderr, /--parte inválida/);
  }
});
