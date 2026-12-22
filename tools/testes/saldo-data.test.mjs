// Saldo inicial com data por conta (#492, decisão 0004): saldoEm nas duas regras.
// Sem data em alguma conta = regra de sempre (idêntica à de antes). Com todas datadas = saldos iniciais + baixas DEPOIS do corte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, comDB, dbDaDemo, jsonDe } from './demo.mjs';

const a = app();
const mov = (id, data, valor, grupo, pago = true) => ({ id, data, grupo, sub: grupo === 'Receita' ? 'PIX' : 'Limpeza', descricao: id, valor, liquidacoes: [{ data, valor, pago }] });
function cena(contas, lancs, fn) {
  const db = dbDaDemo(a);
  db.lancamentos = lancs;
  db.fin.contasBancarias = contas;
  return comDB(a, db, fn);
}
const saldo = (d) => jsonDe(a, `saldoEm('${d}')`);
const L = [mov('A', '2026-11-20', 500, 'Receita'), mov('B', '2026-12-01', 100, 'Despesas Gerais'), mov('C', '2026-12-05', 200, 'Receita'),
  mov('D', '2026-12-06', 50, 'Despesas Gerais'), mov('E', '2026-12-07', 70, 'Receita', false)];

test('sem data: soma tudo desde o início, igual a antes', () => {
  cena([{ id: 'c1', nome: 'Conta', saldo: 1000 }], L, () => {
    assert.equal(jsonDe(a, 'saldoCorte()'), '');
    assert.equal(jsonDe(a, 'saldoInicialSemData()'), true);
    assert.equal(saldo('2026-11-19'), 1000);
    assert.equal(saldo('2026-12-01'), 1000 + 500 - 100);
    assert.equal(saldo('2026-12-10'), 1000 + 500 - 100 + 200 - 50);   // previsto (E) não conta
  });
});

test('uma conta datada e outra sem data: continua a regra de antes', () => {
  cena([{ id: 'c1', nome: 'A', saldo: 1000, data: '2026-12-01' }, { id: 'c2', nome: 'B', saldo: 0, data: '' }], L, () => {
    assert.equal(jsonDe(a, 'saldoCorte()'), '');
    assert.equal(saldo('2026-12-10'), 1000 + 500 - 100 + 200 - 50);
  });
});

test('sem contas: regra de antes e sem aviso', () => {
  cena([], L, () => {
    assert.equal(jsonDe(a, 'saldoInicialSemData()'), false);
    assert.equal(saldo('2026-12-10'), 500 - 100 + 200 - 50);
  });
});

test('todas com data: soma inicial + baixas depois do corte; antes do corte é null', () => {
  cena([{ id: 'c1', nome: 'A', saldo: 1000, data: '2026-12-01' }, { id: 'c2', nome: 'B', saldo: 300, data: '2026-12-01' }], L, () => {
    assert.equal(jsonDe(a, 'saldoCorte()'), '2026-12-01');
    assert.equal(saldo('2026-11-30'), null);
    assert.equal(saldo('2026-12-01'), 1300);                 // baixa do próprio dia do corte já está no saldo do banco
    assert.equal(saldo('2026-12-05'), 1300 + 200);
    assert.equal(saldo('2026-12-10'), 1300 + 200 - 50);
  });
});

test('datas diferentes: vale a mais recente', () => {
  cena([{ id: 'c1', nome: 'A', saldo: 1000, data: '2026-11-20' }, { id: 'c2', nome: 'B', saldo: 300, data: '2026-12-05' }], L, () => {
    assert.equal(jsonDe(a, 'saldoCorte()'), '2026-12-05');
    assert.deepEqual(jsonDe(a, 'saldoDatas()'), ['2026-11-20', '2026-12-05']);
    assert.equal(saldo('2026-12-04'), null);
    assert.equal(saldo('2026-12-06'), 1300 - 50);
  });
});

test('dado antigo (conta sem o campo data) carrega igual: opcional', () => {
  cena([{ id: 'c1', nome: 'A', saldo: 10 }], [], () => assert.equal(saldo('2026-12-10'), 10));
});
