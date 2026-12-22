// normData e dbDaOrg: não perder nem duplicar dado ao abrir o restaurante (#204).
// Trava o comportamento de HOJE, inclusive os que parecem bug (BUG DOCUMENTADO).
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, comDB, dbDaDemo } from './demo.mjs';

const a = app();
const ler = (js) => JSON.parse(a.avaliar(`JSON.stringify(${js})`));
const dbDaOrg = (org) => { a.ctx.__org = JSON.stringify(org); return JSON.parse(a.avaliar('JSON.stringify(dbDaOrg(JSON.parse(__org)))')); };

/** Roda normData() três vezes no DB dado e devolve o estado depois de cada rodada. */
function normRodadas(db) {
  return comDB(a, db, () => {
    const out = [];
    for (let i = 0; i < 3; i++) { a.avaliar('normData()'); out.push(JSON.parse(a.avaliar('JSON.stringify(DB)'))); }
    return out;
  });
}
const subsFin = (db) => db.categorias['Despesas Financeiras'].subs;

test('normData é idempotente no DB da demo', () => {
  const [um, dois, tres] = normRodadas(dbDaDemo(a));
  assert.deepStrictEqual(dois, um);
  assert.deepStrictEqual(tres, um);
});

test('BUG DOCUMENTADO: num DB vazio (restaurante novo) o normData NÃO é idempotente na 1ª repetição: a 2ª rodada acrescenta a subcategoria "Taxas de recebimento"; da 2ª em diante estabiliza', () => {
  const [um, dois, tres] = normRodadas(ler('emptyDB()'));
  assert.ok(Array.isArray(um.estoqueMov) && Array.isArray(um.lancamentos), 'completa as listas que faltavam');
  assert.equal(subsFin(um).includes('Taxas de recebimento'), false);
  assert.equal(subsFin(dois).includes('Taxas de recebimento'), true);
  // fora essa subcategoria, as duas rodadas são iguais
  subsFin(dois).splice(subsFin(dois).indexOf('Taxas de recebimento'), 1);
  assert.deepStrictEqual(dois, um);
  assert.equal(subsFin(tres).filter((x) => x === 'Taxas de recebimento').length, 1, 'a 3ª rodada não duplica a subcategoria');
});

test('BUG DOCUMENTADO: o mesmo num DB antigo (só insumos e fichas): estabiliza só a partir da 2ª rodada', () => {
  const antigo = { insumos: { x1: { id: 'x1', nome: 'Arroz', uni: 'kg', preco: 5, qtd: 1 } }, fichas: {} };
  const [um, dois, tres] = normRodadas(antigo);
  assert.equal(subsFin(um).includes('Taxas de recebimento'), false);
  assert.equal(subsFin(dois).includes('Taxas de recebimento'), true);
  assert.deepStrictEqual(tres, dois);
  assert.deepStrictEqual(Object.keys(um.insumos), ['x1']);
});

test('normData não apaga lançamento, insumo nem ficha da demo', () => {
  const antes = dbDaDemo(a);
  const [um] = normRodadas(antes);
  assert.equal(um.lancamentos.length, antes.lancamentos.length);
  assert.deepStrictEqual(Object.keys(um.insumos).sort(), Object.keys(antes.insumos).sort());
  assert.deepStrictEqual(Object.keys(um.fichas).sort(), Object.keys(antes.fichas).sort());
  const ids = um.lancamentos.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length, 'nenhum lançamento duplicado por id');
});

test('dbDaOrg: dados sem a chave insumos (só integração) completam o padrão sem perder nenhuma chave', () => {
  const dados = { _projeto: { fase: 1 }, _cadastro: { n: 'x' }, suitable: { ultima: '2026-12-01' }, vendasPendentes: [{ id: 'v1' }], fin: { regime: 'lucro', fornecedores: [{ id: 'f1', nome: 'Forn' }] } };
  const r = dbDaOrg({ dados });
  for (const k of Object.keys(dados)) assert.ok(k in r, `perdeu a chave ${k}`);
  assert.deepStrictEqual(r._projeto, { fase: 1 });
  assert.deepStrictEqual(r.suitable, { ultima: '2026-12-01' });
  assert.deepStrictEqual(r.vendasPendentes, [{ id: 'v1' }]);
  assert.equal(r.fin.regime, 'lucro');                       // o que veio vence o padrão
  assert.deepStrictEqual(r.fin.fornecedores, [{ id: 'f1', nome: 'Forn' }]);
  assert.equal(r.fin.aliquota, 6);                           // o que faltava no fin vem do padrão
  assert.deepStrictEqual(r.insumos, {});                     // e as chaves de topo que faltavam vêm do padrão
  assert.equal(r.cmvAlvo, 30);
});

test('dbDaOrg: dados com insumos voltam como estão, sem perder nem acrescentar chave', () => {
  const dados = { insumos: { i1: { id: 'i1' } }, extra: { a: 1 }, lancamentos: [{ id: 'l1' }] };
  const r = dbDaOrg({ dados });
  assert.deepStrictEqual(r, dados);
});

test('dbDaOrg: a demo inteira passa sem perder chave', () => {
  const demo = dbDaDemo(a);
  const r = dbDaOrg({ dados: demo });
  assert.deepStrictEqual(r, demo);
});

test('dbDaOrg: organização sem dados, dados nulos ou lista viram o DB padrão', () => {
  const padrao = ler('emptyDB()');
  assert.deepStrictEqual(dbDaOrg(null), padrao);
  assert.deepStrictEqual(dbDaOrg({}), padrao);
  assert.deepStrictEqual(dbDaOrg({ dados: null }), padrao);
  assert.deepStrictEqual(dbDaOrg({ dados: [1, 2] }), padrao);
  assert.deepStrictEqual(dbDaOrg({ dados: 'texto' }), padrao);
});

test('dbDaOrg: dados vazios {} viram o DB padrão (sem chave nenhuma para perder)', () => {
  assert.deepStrictEqual(dbDaOrg({ dados: {} }), ler('emptyDB()'));
});

test('BUG DOCUMENTADO: dbDaOrg com insumos NÃO completa as chaves padrão que faltam (isso fica para o normData)', () => {
  const r = dbDaOrg({ dados: { insumos: {} } });
  assert.equal('fin' in r, false);
  assert.equal('cmvAlvo' in r, false);
});

test('BUG DOCUMENTADO: dbDaOrg sem insumos e com fin que não é objeto: o fin dele vence e quebra o padrão', () => {
  const r = dbDaOrg({ dados: { fin: 'lixo' } });
  assert.equal(r.fin, 'lixo');
});

test('normData: lançamento da API com liqAplicada:false ganha o prazo do meio uma vez; o antigo (sem a chave) não muda', () => {
  const db = dbDaDemo(a);
  db.fin.meios = [{ id: 'mcc', nome: 'Cartão de Crédito', tipo: 'Crédito', taxa: 0, prazo: 30 }];
  const base = { grupo: 'Receita', sub: 'Cartão de Crédito', forma: 'Cartão de Crédito', meioId: 'mcc', valor: 300, data: '2026-12-01', fromApi: true };
  db.lancamentos = [{ ...base, id: 'novo', liqAplicada: false }, { ...base, id: 'antigo' }];
  const [um, dois] = normRodadas(db);
  const novo = um.lancamentos.find((l) => l.id === 'novo'), antigo = um.lancamentos.find((l) => l.id === 'antigo');
  assert.strictEqual(novo.liqAplicada, true);
  assert.equal(novo.liquidacoes.length, 1); assert.equal(novo.liquidacoes[0].data, '2026-12-31'); assert.equal(novo.liquidacoes[0].pago, false);
  assert.equal(antigo.liquidacoes, undefined); assert.equal('liqAplicada' in antigo, false);
  assert.deepStrictEqual(dois.lancamentos.find((l) => l.id === 'novo'), novo, 'segunda rodada não reaplica');
});
