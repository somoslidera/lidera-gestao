// Ordem das movimentações no kardex e na aba Movimentações: a mais nova em cima, também quando duas caem no mesmo minuto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, comDB, dbDaDemo, jsonDe } from './demo.mjs';

const a = app();
const mov = (id, data, hora) => ({ id, insumoId: 'x1', data, hora, tipo: 'ajuste', q: 1 });
const ordem = (lista) => {
  const db = dbDaDemo(a); db.estoqueMov = lista;
  return comDB(a, db, () => jsonDe(a, 'estMovRecentes(estMovs()).map(m=>m.id)'));
};

test('mesmo minuto: o que entrou por último no livro fica em cima', () => {
  assert.deepEqual(ordem([mov('ajuste', '2026-12-27', '13:14'), mov('saida', '2026-12-27', '13:14')]), ['saida', 'ajuste']);
});

test('data e hora continuam mandando: lançamento retroativo não sobe', () => {
  assert.deepEqual(ordem([mov('b', '2026-12-27', '13:14'), mov('retro', '2026-12-20', '09:00'), mov('c', '2026-12-27', '13:20')]), ['c', 'b', 'retro']);
});

test('não mexe na ordem do livro e aceita movimento antigo sem hora', () => {
  const db = dbDaDemo(a); db.estoqueMov = [mov('v', '2026-12-01'), mov('n', '2026-12-01', '08:00')];
  comDB(a, db, () => {
    assert.deepEqual(jsonDe(a, 'estMovRecentes(estMovs()).map(m=>m.id)'), ['n', 'v']);
    assert.deepEqual(jsonDe(a, 'estMovs().map(m=>m.id)'), ['v', 'n']);
  });
});
