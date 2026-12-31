// Conta recorrente em Contas a Pagar (#354): repetir uma conta, alterar as próximas e cancelar sem mexer nas pagas.
// Usa as funções reais (contaRepCriar, contaRepPropagar, contaRepEncerrar, contaBaixaAplicar) em contas criadas só para o teste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
let seq = 0;
/** conta nova em aberto; devolve o id */
function conta(o = {}) {
  const id = 'tr' + (++seq);
  a.avaliar(`DB.fin.contasPagar.push(Object.assign({id:'${id}',descricao:'Contrato',fornecedor:'Fornecedor A',grupo:'Despesas Gerais',sub:'X',vencimento:'2027-01-10',valor:1000,pago:false,forma:'Boleto'},${JSON.stringify(o)}));true`);
  return id;
}
const serie = (id) => J(`(function(){const g=recConta('${id}').recGrupo;return DB.fin.contasPagar.filter(c=>c.recGrupo===g).sort((x,y)=>x.recK-y.recK);})()`);
const criar = (id, iv, n) => a.avaliar(`contaRepCriar('${id}','${iv}',${n})`);
const pagar = (id, valor) => a.avaliar(`contaBaixaAplicar({key:'contasPagar',id:'${id}'},'PIX',hojeISO(),${valor === undefined ? 'undefined' : valor})`);

test('10 contas mensais de 1.000: o valor não é dividido, tudo em aberto, com fornecedor, categoria e forma', () => {
  const antes = a.avaliar('DB.lancamentos.length');
  const id = conta();
  assert.equal(criar(id, 'M1', 10), 9);
  const s = serie(id);
  assert.equal(s.length, 10);
  assert.ok(s.every((c) => c.valor === 1000 && c.pago === false && c.fornecedor === 'Fornecedor A' && c.grupo === 'Despesas Gerais' && c.sub === 'X' && c.forma === 'Boleto' && c.recN === 10));
  assert.deepEqual(s.map((c) => c.vencimento), ['2027-01-10', '2027-02-10', '2027-03-10', '2027-04-10', '2027-05-10', '2027-06-10', '2027-07-10', '2027-08-10', '2027-09-10', '2027-10-10']);
  assert.equal(new Set(s.map((c) => c.id)).size, 10, 'cada conta tem o seu id');
  assert.equal(a.avaliar('DB.lancamentos.length'), antes, 'conta em aberto não cria lançamento');
});

test('dia 31 cai no último dia do mês curto e volta para o 31', () => {
  const id = conta({ vencimento: '2027-01-31' }); criar(id, 'M1', 5);
  assert.deepEqual(serie(id).map((c) => c.vencimento), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
});

test('frequências: semana, 15 dias, trimestre e ano', () => {
  const v = (iv) => { const id = conta(); criar(id, iv, 3); return serie(id).map((c) => c.vencimento); };
  assert.deepEqual(v('7'), ['2027-01-10', '2027-01-17', '2027-01-24']);
  assert.deepEqual(v('15'), ['2027-01-10', '2027-01-25', '2027-02-09']);
  assert.deepEqual(v('M3'), ['2027-01-10', '2027-04-10', '2027-07-10']);
  assert.deepEqual(v('M12'), ['2027-01-10', '2028-01-10', '2029-01-10']);
});

test('não cria sem valor, sem vencimento, com quantidade fora do limite, em conta de custo fixo nem duas vezes', () => {
  assert.equal(criar(conta({ valor: 0 }), 'M1', 3), 0);
  assert.equal(criar(conta({ vencimento: '' }), 'M1', 3), 0);
  assert.equal(criar(conta(), 'M1', 1), 0);
  assert.equal(criar(conta(), 'M1', 121), 0);
  assert.equal(criar(conta(), 'M9', 3), 0);
  assert.equal(criar(conta({ fromRec: 'cf_1' }), 'M1', 3), 0);
  const id = conta(); assert.equal(criar(id, 'M1', 3), 2); assert.equal(criar(id, 'M1', 3), 0);
  assert.equal(serie(id).length, 3);
});

test('editar uma conta não muda as outras', () => {
  const id = conta(); criar(id, 'M1', 4); const s = serie(id);
  a.avaliar(`recConta('${s[1].id}').valor=1200;true`);
  assert.deepEqual(serie(id).map((c) => c.valor), [1000, 1200, 1000, 1000]);
});

test('aplicar às próximas: valor e dados seguem, as anteriores e as pagas ficam, e a data não anda se não mudou', () => {
  const id = conta(); criar(id, 'M1', 5); const s = serie(id);
  pagar(s[0].id); pagar(s[3].id);
  a.avaliar(`Object.assign(recConta('${s[1].id}'),{valor:1100,fornecedor:'Fornecedor B',forma:'PIX'});recConta('${s[4].id}').vencimento='2027-05-20';true`);
  assert.equal(a.avaliar(`contaRepPropagar('${s[1].id}')`), 2);
  const d = serie(id);
  assert.deepEqual(d.map((c) => c.valor), [1000, 1100, 1100, 1000, 1100]);
  assert.deepEqual(d.map((c) => c.fornecedor), ['Fornecedor A', 'Fornecedor B', 'Fornecedor B', 'Fornecedor A', 'Fornecedor B']);
  assert.equal(d[4].vencimento, '2027-05-20', 'data ajustada à mão continua quando só o valor mudou');
});

test('aplicar com o vencimento mudado: as próximas acompanham, e aplicar a partir de fevereiro não troca o dia 31 pelo 28', () => {
  const id = conta(); criar(id, 'M1', 4); const s = serie(id);
  a.avaliar(`recConta('${s[1].id}').vencimento='2027-02-15';contaRepPropagar('${s[1].id}')`);
  assert.deepEqual(serie(id).map((c) => c.vencimento), ['2027-01-10', '2027-02-15', '2027-03-15', '2027-04-15']);
  const id2 = conta({ vencimento: '2027-01-31' }); criar(id2, 'M1', 4); const s2 = serie(id2);
  a.avaliar(`recConta('${s2[1].id}').valor=900;contaRepPropagar('${s2[1].id}')`);
  assert.deepEqual(serie(id2).map((c) => c.vencimento), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});

test('conta paga com juros: o valor que segue para as próximas é o combinado, não o que saiu', () => {
  const id = conta(); criar(id, 'M1', 3); pagar(id, 1050);
  a.avaliar(`contaRepPropagar('${id}')`);
  assert.deepEqual(serie(id).map((c) => c.valor), [1050, 1000, 1000]);
});

test('cancelar: saem esta e as próximas em aberto; as pagas e os lançamentos delas ficam', () => {
  const id = conta(); criar(id, 'M1', 6); const s = serie(id);
  pagar(s[0].id); pagar(s[4].id);
  const lanc = () => J(`DB.lancamentos.filter(l=>['${s[0].id}','${s[4].id}'].includes(l.fromConta)).map(l=>[l.fromConta,l.valor,l.data,l.fornecedor])`);
  const antes = lanc(); assert.equal(antes.length, 2); assert.equal(antes[0][3], 'Fornecedor A', 'o fornecedor vai para o lançamento');
  assert.equal(a.avaliar(`contaRepEncerrar('${s[2].id}',true)`), 3);
  assert.deepEqual(serie(id).map((c) => c.recK), [1, 2, 5]);
  assert.deepEqual(lanc(), antes);
  assert.equal(a.avaliar(`contaRepEncerrar('${s[0].id}',true)`), 1, 'a partir de uma paga, só saem as próximas em aberto');
  assert.deepEqual(serie(id).map((c) => c.recK), [1, 5]);
});

test('a opção vem desligada em restaurante novo', () => {
  assert.equal(a.avaliar('!!emptyDB().fin.contaRepetir'), false);
});
