// Dinheiro: fmtBRL, parseNumBR, dreLanc (competência) e liqDe (caixa). #204.
// Entrada: o restaurante fictício de tools/preview_mock.js, relógio congelado em 2026-12-08.
// A saída de hoje é o golden (tools/testes/golden/), inclusive os bugs (BUG DOCUMENTADO). Não corrige nada.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { app, comDB, dbDaDemo, jsonDe, cents, MESES_DEMO } from './demo.mjs';
import { confere } from './golden.mjs';

const a = app();
const NBSP = ' ';
// Chama a função do app. `const` do script não vira propriedade do contexto, então passa por avaliar() com literais.
const lit = (v) => (v === undefined ? 'undefined' : Number.isNaN(v) ? 'NaN' : v === Infinity ? 'Infinity' : v === -Infinity ? '-Infinity' : JSON.stringify(v));
const chamar = (fn, ...args) => a.avaliar(`${fn}(${args.map(lit).join(',')})`);

// ---------------------------------------------------------------- fmtBRL
test('fmtBRL: formato brasileiro com espaço sem quebra depois do R$', () => {
  assert.equal(chamar('fmtBRL', 0), `R$${NBSP}0,00`);
  assert.equal(chamar('fmtBRL', 1234.5), `R$${NBSP}1.234,50`);
  assert.equal(chamar('fmtBRL', 1234567.891), `R$${NBSP}1.234.567,89`);
  assert.equal(chamar('fmtBRL', -1234.5), `-R$${NBSP}1.234,50`);
  assert.equal(chamar('fmtBRL', 0.1 + 0.2), `R$${NBSP}0,30`);
  assert.equal(chamar('fmtBRL', 2.675), `R$${NBSP}2,68`);
  assert.equal(chamar('fmtBRL', 0.004), `R$${NBSP}0,00`);
});

test('fmtBRL: valor que não é número finito vira R$ 0,00', () => {
  for (const v of [NaN, Infinity, -Infinity, undefined]) assert.equal(chamar('fmtBRL', v), `R$${NBSP}0,00`, String(v));
});

test('BUG DOCUMENTADO: fmtBRL(null) lança TypeError (isFinite(null) é true e null não tem toLocaleString)', () => {
  assert.throws(() => chamar('fmtBRL', null), /toLocaleString/);
});

test('BUG DOCUMENTADO: fmtBRL com texto numérico não formata (devolve o próprio texto)', () => {
  assert.equal(chamar('fmtBRL', '12.5'), '12.5');
  assert.equal(chamar('fmtBRL', '1234'), '1234');
});

test('fmtBRLp: valor pequeno (menor que 10 centavos) mostra 4 casas; o resto é fmtBRL', () => {
  assert.equal(chamar('fmtBRLp', 0.0432), 'R$ 0,0432');
  assert.equal(chamar('fmtBRLp', 0.1), `R$${NBSP}0,10`);
  assert.equal(chamar('fmtBRLp', 0), `R$${NBSP}0,00`);
});

// ---------------------------------------------------------------- parseNumBR
const PARSE = [
  ['1.234,56', 1234.56], ['1234,56', 1234.56], ['1234.56', 1234.56], ['0,5', 0.5], ['R$ 12,50', 12.5], ['  R$ 1.000,00 ', 1000],
  ['-5,5', -5.5], ['1.234.567,89', 1234567.89], ['12', 12], ['', 0], [null, 0], [undefined, 0], ['abc', 0], ['R$', 0], [7.25, 7.25],
  // BUG DOCUMENTADO: ponto sozinho é decimal, nunca milhar. "1.234" é 1,234 e não 1234
  ['1.234', 1.234], ['10.000', 10], ['1,234', 1.234],
  // BUG DOCUMENTADO: vários pontos sem vírgula: parseFloat para no segundo ponto
  ['1.234.567', 1.234],
  // BUG DOCUMENTADO: negativo entre parênteses perde o sinal
  ['(12,50)', 12.5],
  // BUG DOCUMENTADO: sinal no meio não é tratado (parseFloat de "5-3" é 5)
  ['5-3', 5],
  // BUG DOCUMENTADO: milhar com vírgula e decimal com ponto (formato americano) vira outra coisa
  ['1,234.56', 1.23456],
];
for (const [entrada, esperado] of PARSE) {
  test(`parseNumBR(${JSON.stringify(entrada)}) = ${esperado}`, () => {
    assert.equal(chamar('parseNumBR', entrada), esperado);
  });
}

// ---------------------------------------------------------------- DRE e caixa da demo (golden)
const mapaCents = (obj) => Object.fromEntries(Object.entries(obj).map(([g, subs]) => [g, Object.fromEntries(Object.entries(subs).map(([s, v]) => [s, cents(v)]))]));
const dreCents = (d) => ({
  receita: mapaCents(d.receita), despesa: mapaCents(d.despesa),
  recTot: cents(d.recTot), despTot: cents(d.despTot), resultado: cents(d.resultado),
  taxasRec: { total: cents(d.taxasRec.total) },
});

test('DRE (competência) dos 3 meses da demo bate com o golden, centavo a centavo', () => {
  const dre = {};
  for (const ym of MESES_DEMO) dre[ym] = dreCents(jsonDe(a, `dreLanc('${ym}')`));
  confere('dre-3-meses', dre);
});

test('DRE: o resultado é receita menos despesa em cada mês (a soma dos grupos fecha com o total)', () => {
  for (const ym of MESES_DEMO) {
    const d = jsonDe(a, `dreLanc('${ym}')`);
    const soma = (m) => Object.values(m).reduce((s, subs) => s + Object.values(subs).reduce((x, v) => x + cents(v), 0), 0);
    assert.equal(soma(d.receita), cents(d.recTot), `receita ${ym}`);
    assert.equal(soma(d.despesa), cents(d.despTot), `despesa ${ym}`);
    assert.equal(cents(d.resultado), cents(d.recTot) - cents(d.despTot), `resultado ${ym}`);
  }
});

test('DRE em centros da Estrutura PLL (dreCentros) dos 3 meses bate com o golden', () => {
  const out = {};
  for (const ym of MESES_DEMO) {
    out[ym] = jsonDe(a, `dreCentros(dreLanc('${ym}'))`).map((c) => ({ id: c.id, total: cents(c.total), itens: c.itens.length }));
  }
  confere('dre-centros', out);
});

const CAIXA_MESES = [...MESES_DEMO, '2027-01', '2027-02'];
function resumoCaixa() {
  return jsonDe(a, `(function(){
    const todas=liqTodas();
    return {n:todas.length, itens:todas.map(x=>({data:x.data,valor:x.valor,pago:!!x.pago,rec:grupoTipo(x.lanc.grupo)==='receita',grupo:x.lanc.grupo,sub:x.lanc.sub||'',desc:x.lanc.descricao||'',idx:x.idx}))};
  })()`);
}

test('Fluxo de caixa (liqTodas/saldoEm) dos 3 meses da demo bate com o golden, centavo a centavo', () => {
  const { n, itens } = resumoCaixa();
  const porMes = {};
  for (const ym of CAIXA_MESES) porMes[ym] = { entradaPaga: 0, entradaPrevista: 0, saidaPaga: 0, saidaPrevista: 0, movimentos: 0 };
  for (const x of itens) {
    const m = porMes[x.data.slice(0, 7)];
    if (!m) continue;
    const k = (x.rec ? 'entrada' : 'saida') + (x.pago ? 'Paga' : 'Prevista');
    m[k] += cents(x.valor); m.movimentos++;
  }
  const saldos = {};
  for (const ym of MESES_DEMO) {
    const ultimo = jsonDe(a, `(function(){const [y,m]='${ym}'.split('-');return y+'-'+m+'-'+String(new Date(+y,+m,0).getDate()).padStart(2,'0');})()`);
    saldos[ym] = cents(jsonDe(a, `saldoEm('${ultimo}')`));
  }
  const digest = crypto.createHash('sha256').update(itens.map((x) => [x.data, cents(x.valor), x.pago ? 1 : 0, x.rec ? 'R' : 'D', x.grupo, x.sub, x.desc, x.idx].join('|')).sort().join('\n')).digest('hex');
  confere('caixa-3-meses', {
    hoje: jsonDe(a, 'hojeISO()'), aberturaContas: cents(jsonDe(a, 'saldoContas()')), saldoHoje: cents(jsonDe(a, 'saldoEm(hojeISO())')),
    movimentosNoTotal: n, porMes, saldoNoFimDoMes: saldos, digestDeTodosOsMovimentos: digest,
  });
});

// ---------------------------------------------------------------- liqDe: as regras, uma a uma (lançamentos sintéticos sobre a demo)
/** Roda `fn` num DB da demo com `lancs` acrescentados (e `ajusta` aplicado). liqDe lê o lançamento do DB global. */
function comLancs(lancs, fn, ajusta) {
  const db = dbDaDemo(a);
  db.lancamentos.push(...lancs);
  if (ajusta) ajusta(db);
  return comDB(a, db, fn);
}
const liq = (l) => { a.ctx.__l = JSON.stringify(l); return JSON.parse(a.avaliar('JSON.stringify(liqDe(DB.lancamentos.find(x=>x.id===JSON.parse(__l).id)).map(x=>{const o=Object.assign({},x);delete o.lanc;return o;}))')); };

test('liqDe: à vista (sem parcelas) cai inteira na data do lançamento, já paga', () => {
  const l = { id: 'T1', data: '2026-12-02', grupo: 'Despesas Gerais', sub: 'Limpeza', descricao: 'x', valor: 100, forma: 'PIX' };
  comLancs([l], () => assert.deepStrictEqual(liq(l), [{ data: '2026-12-02', valor: 100, pago: true, idx: null }]));
});

test('liqDe: espelho de conta paga usa a data do caixa (caixaEm) e não a da competência', () => {
  const l = { id: 'T2', data: '2026-11-30', grupo: 'Despesas Gerais', sub: 'Limpeza', descricao: 'x', valor: 80, fromConta: true, caixaEm: '2026-12-05' };
  comLancs([l], () => assert.equal(liq(l)[0].data, '2026-12-05'));
});

test('liqDe: parcelas viram uma saída por parcela, com juros, multa e desconto no valor do caixa (liqCobr)', () => {
  const l = { id: 'T3', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'x', valor: 300, forma: 'Boleto',
    liquidacoes: [{ data: '2026-12-10', valor: 100, pago: false }, { data: '2027-01-10', valor: 100, juros: 2.5, multa: 1, desconto: 0.5, pago: false }, { data: '2027-02-10', valor: 100, pago: true }] };
  comLancs([l], () => assert.deepStrictEqual(liq(l), [
    { data: '2026-12-10', venc: '2026-12-10', valor: 100, base: 100, extras: false, obs: '', pago: false, idx: 0 },
    { data: '2027-01-10', venc: '2027-01-10', valor: 103, base: 100, extras: true, obs: '', pago: false, idx: 1 },
    { data: '2027-02-10', venc: '2027-02-10', valor: 100, base: 100, extras: false, obs: '', pago: true, idx: 2 },
  ]));
});

test('liqDe: parcela paga com baixa registrada usa a data real do pagamento (baixa), não o vencimento', () => {
  const l = { id: 'T4', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'x', valor: 100, forma: 'Boleto', liquidacoes: [{ data: '2026-12-10', valor: 100, pago: true }] };
  comLancs([l], () => {
    const r = liq(l)[0];
    assert.equal(r.data, '2026-12-08'); assert.equal(r.venc, '2026-12-10'); assert.equal(r.pago, true);
  }, (db) => { db.baixas = { b1: { ids: ['T4'], idx: 0, data: '2026-12-08' } }; });
});

test('liqDe: parcela NÃO paga ignora a baixa e fica no vencimento', () => {
  const l = { id: 'T5', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'x', valor: 100, forma: 'Boleto', liquidacoes: [{ data: '2026-12-10', valor: 100, pago: false }] };
  comLancs([l], () => assert.equal(liq(l)[0].data, '2026-12-10'), (db) => { db.baixas = { b1: { ids: ['T5'], idx: 0, data: '2026-12-08' } }; });
});

test('liqDe: nota com pagamento pendente (fiscal separado do financeiro) fica fora do caixa', () => {
  const l = { id: 'T6', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'x', valor: 100, pagtoPendente: true };
  comLancs([l], () => assert.deepStrictEqual(liq(l), []));
});

test('liqDe: permuta, bonificação e troca ficam fora do caixa', () => {
  const ls = [
    { id: 'T7', data: '2026-12-01', grupo: 'Publicidade', sub: 'Influenciador', descricao: 'x', valor: 100, forma: 'Permuta' },
    { id: 'T8', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'x', valor: 100, tipoNota: 'bonif' },
    { id: 'T9', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'x', valor: 100, tipoNota: 'troca' },
  ];
  comLancs(ls, () => ls.forEach((l) => assert.deepStrictEqual(liq(l), [], l.id)));
});

test('liqDe: receita no cartão entra líquida da taxa do meio (padrão: receita bruta)', () => {
  const taxa = jsonDe(a, "meioTaxa(DB.fin.meios.find(m=>m.id==='mrCred'))");
  assert.equal(taxa, 3.2);
  const l = { id: 'T10', data: '2026-12-02', grupo: 'Receita', sub: 'Cartão de Crédito', descricao: 'x', valor: 1000, forma: 'Cartão de Crédito', meioId: 'mrCred' };
  comLancs([l], () => assert.equal(liq(l)[0].valor, 968));                                  // 1000 x (1 - 3,2%)
});

test('liqDe: receita no cartão com a receita bruta desligada entra cheia', () => {
  const l = { id: 'T11', data: '2026-12-02', grupo: 'Receita', sub: 'Cartão de Crédito', descricao: 'x', valor: 1000, forma: 'Cartão de Crédito', meioId: 'mrCred' };
  comLancs([l], () => assert.equal(liq(l)[0].valor, 1000), (db) => { db.fin.receitaBruta = false; });
});

test('liqDe: lançamento nulo ou sem dados devolve lista vazia', () => {
  assert.deepStrictEqual(JSON.parse(a.avaliar('JSON.stringify([liqDe(null),liqDe(undefined)])')), [[], []]);
});

test('liqDe: parcela sem data não some e não vira paga: fica pendente na data do lançamento, marcada semData (#279)', () => {
  // única parcela, sem data: antes caía no "à vista" e virava paga
  const l = { id: 'T12', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'x', valor: 100, liquidacoes: [{ valor: 100, pago: false }] };
  comLancs([l], () => assert.deepStrictEqual(liq(l), [{ data: '2026-12-01', venc: '', semData: true, valor: 100, base: 100, extras: false, obs: '', pago: false, idx: 0 }]));
});

test('liqDe: parcela sem data convive com as outras, que continuam no vencimento', () => {
  const l = { id: 'T13', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'x', valor: 200, liquidacoes: [{ data: '2026-12-20', valor: 100, pago: false }, { valor: 100, pago: false }] };
  comLancs([l], () => {
    const r = liq(l);
    assert.equal(r.length, 2);
    assert.deepStrictEqual(r.map((x) => [x.idx, x.data, x.pago, !!x.semData]), [[0, '2026-12-20', false, false], [1, '2026-12-01', false, true]]);
    assert.equal(r.reduce((s, x) => s + x.valor, 0), 200);   // o dinheiro da nota inteira segue no caixa
  });
});

test('liqDe: parcela sem data e sem baixa não conta no saldo real (só pago move o saldo)', () => {
  const l = { id: 'T14', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'x', valor: 100, liquidacoes: [{ valor: 100, pago: false }] };
  const antes = comDB(a, dbDaDemo(a), () => jsonDe(a, "saldoEm('2026-12-08')"));
  comLancs([l], () => assert.equal(jsonDe(a, "saldoEm('2026-12-08')"), antes));
});

// ---------------------------------------------------------------- dreLanc: regras (lançamentos sintéticos em mês vazio)
const dreEm = (lancs, ym, ajusta) => comLancs(lancs, () => dreCents(jsonDe(a, `dreLanc('${ym}')`)), ajusta);

test('dreLanc: soma por grupo e subcategoria; sem subcategoria cai em "(sem subcategoria)"', () => {
  const ls = [
    { id: 'D1', data: '2031-03-02', grupo: 'Receita', sub: 'PIX', valor: 1000.1, forma: 'PIX' },
    { id: 'D2', data: '2031-03-03', grupo: 'Receita', sub: 'PIX', valor: 0.2, forma: 'PIX' },
    { id: 'D3', data: '2031-03-04', grupo: 'CMV', sub: 'Grãos', valor: 300.05, forma: 'PIX' },
    { id: 'D4', data: '2031-03-05', grupo: 'CMV', valor: 10, forma: 'PIX' },
  ];
  const r = dreEm(ls, '2031-03');
  assert.deepStrictEqual(r.receita, { Receita: { PIX: 100030 } });
  assert.deepStrictEqual(r.despesa, { CMV: { Grãos: 30005, '(sem subcategoria)': 1000 } });
  assert.equal(r.recTot, 100030); assert.equal(r.despTot, 31005); assert.equal(r.resultado, 69025);
});

test('dreLanc: o DRE lê a COMPETÊNCIA (data do fato), não o vencimento da parcela', () => {
  const l = { id: 'D5', data: '2031-04-28', grupo: 'CMV', sub: 'Grãos', valor: 600, liquidacoes: [{ data: '2031-05-28', valor: 300, pago: false }, { data: '2031-06-28', valor: 300, pago: false }] };
  assert.equal(dreEm([l], '2031-04').despTot, 60000);
  assert.equal(dreEm([l], '2031-05').despTot, 0);
});

test('dreLanc: categoria desconhecida conta como despesa', () => {
  const l = { id: 'D6', data: '2031-07-02', grupo: 'Grupo que não existe', sub: 'x', valor: 50 };
  const r = dreEm([l], '2031-07');
  assert.deepStrictEqual(r.despesa, { 'Grupo que não existe': { x: 5000 } });
});

test('dreLanc: a taxa das bandeiras entra na despesa, calculada na hora a partir das receitas', () => {
  const l = { id: 'D7', data: '2031-08-02', grupo: 'Receita', sub: 'Cartão de Crédito', valor: 1000, forma: 'Cartão de Crédito', meioId: 'mrCred' };
  const r = dreEm([l], '2031-08');
  assert.equal(r.taxasRec.total, 3200);
  assert.deepStrictEqual(r.despesa['Despesas Financeiras'], { 'Taxas de recebimento': 3200 });
  assert.equal(r.despTot, 3200);
});

test('dreLanc: mês sem nada devolve tudo zerado', () => {
  const r = dreEm([], '2031-09');
  assert.deepStrictEqual(r, { receita: {}, despesa: {}, recTot: 0, despTot: 0, resultado: 0, taxasRec: { total: 0 } });
});
