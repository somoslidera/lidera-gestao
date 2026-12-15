// Resumo da tela de Lançamentos (#374): com o filtro de período, Receitas/Despesas/Resultado seguem a regra do DRE
// (contas em aberto + taxa de recebimento calculada), igual ao filtro de mês.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, comDB, dbDaDemo, jsonDe, cents, MESES_DEMO } from './demo.mjs';

const a = app();
const ult = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };
const resumo = (de, ate) => jsonDe(a, `(function(){finDe='${de}';finAte='${ate}';var d=lancTotaisPeriodo();finDe='';finAte='';return {recTot:d.recTot,despTot:d.despTot,resultado:d.resultado};})()`);
const mes = (ym) => jsonDe(a, `(function(){var d=dreLanc('${ym}');return {recTot:d.recTot,despTot:d.despTot,resultado:d.resultado};})()`);
const c = (d) => ({ rec: cents(d.recTot), desp: cents(d.despTot), res: cents(d.resultado) });

function comContaAberta(fn) {
  const db = dbDaDemo(a);
  db.fin = db.fin || {};
  db.fin.contasPagar = (db.fin.contasPagar || []).concat([{ id: 'cp-teste-374', grupo: 'Despesas Gerais', sub: 'Teste', valor: 1234.56, vencimento: MESES_DEMO[1] + '-20', pago: false }]);
  return comDB(a, db, fn);
}

test('resumo do período de um mês inteiro = resumo do filtro de mês (com conta em aberto)', () => {
  comContaAberta(() => {
    for (const ym of MESES_DEMO) assert.deepEqual(c(resumo(ym + '-01', ult(ym))), c(mes(ym)), ym);
  });
});

test('período de 2 meses = soma dos 2 meses', () => {
  comContaAberta(() => {
    const [m1, m2] = MESES_DEMO;
    const r = c(resumo(m1 + '-01', ult(m2))), x = c(mes(m1)), y = c(mes(m2));
    assert.deepEqual(r, { rec: x.rec + y.rec, desp: x.desp + y.desp, res: x.res + y.res });
  });
});
