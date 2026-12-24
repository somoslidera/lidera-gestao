// "Comprado, aguardando chegada": a nota da própria compra tem de tirar a marca, mesmo com data anterior a ela.
// Pedido de cliente (dez/2026): o item chegava, a nota era lançada e ele continuava em "Comprado".
// Causa: a regra separava "nota antiga sendo editada" só pela data do documento. O fornecedor emite a nota
// antes de a compradora marcar "comprado", então a nota nova chegava com data anterior à marca, não limpava
// e ainda recebia o carimbo `chegou`, que impedia de limpar nas edições seguintes.
// Agora a nota só conta como antiga se tem data anterior à marca E foi lançada antes dela (`lancEm`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
const ID = a.avaliar('Object.values(DB.insumos).find(i=>i.tipo!=="preparado"&&i.uni==="kg").id');
const HOJE = a.avaliar('hojeISO()');
const dia = (n) => a.avaliar(`diasSoma(hojeISO(),${n})`);
// instante local de um dia (AAAA-MM-DD) e hora, em ISO, como o app grava em `em` e `lancEm`
const quando = (d, h, m = 0) => { const [y, mo, dd] = d.split('-').map(Number); return new Date(y, mo - 1, dd, h, m).toISOString(); };

let seq = 0;
/** Marca o produto como comprado em `em`, põe as decisões da lista com a mesma hora e faz a nota `nv` dar entrada. */
function caso({ em, nv, decisoes = true }) {
  const nota = Object.assign({ id: 't-cheg-' + (++seq), fornecedor: 'Fornecedor Teste', nfe: String(1000 + seq), insumoId: ID, valor: 50, grupo: 'CMV' }, nv);
  a.ctx.__c = JSON.stringify({ em, nota, decisoes });
  return J(`(function(){const c=JSON.parse(__c);const ins=DB.insumos['${ID}'];
    ins.compra={status:'comprado',qtd:60,fornecedor:'Fornecedor Teste',previsao:'',em:c.em,por:'teste'};
    if(c.decisoes){ins.lcIncluir={qtd:60,em:c.em,por:'teste'};ins.lcPular={saldo:0,critico:false,em:c.em,por:'teste'};}else{delete ins.lcIncluir;delete ins.lcPular;}
    DB.lancamentos.push(c.nota);const nv=DB.lancamentos[DB.lancamentos.length-1];
    estEntradaDeLanc(nv,ins,5,50);
    return {marca:estCompraAtiva(ins),compra:ins.compra,incluir:!!ins.lcIncluir,pular:!!ins.lcPular,carimbo:nv.chegou};})()`);
}

test('nota da compra com data do dia anterior à marca tira a marca (carnes: nota de 22/12, marca de 23/12 às 02h54)', () => {
  const r = caso({ em: quando(HOJE, 2, 54), nv: { data: dia(-1), lancEm: quando(HOJE, 18, 35) } });
  assert.equal(r.marca, false, 'a marca de comprado continuou');
  assert.equal(r.compra, null, 'limpar grava null, não apaga a chave');
  assert.equal(r.incluir, false, '"Adicionado" continuou');
  assert.equal(r.pular, false, '"Não vou comprar" continuou');
  assert.deepEqual(r.carimbo, [ID]);
});

test('nota lançada dias depois da marca, com data de emissão anterior a ela, tira a marca (açúcar e café: marca de 19/12, nota de 18/12 lançada em 23/12)', () => {
  const r = caso({ em: quando(dia(-4), 23, 21), nv: { data: dia(-5), lancEm: quando(HOJE, 10, 22) } });
  assert.equal(r.marca, false);
  assert.equal(r.incluir, false);
});

test('depois de tirar, trocar a data da nota e salvar de novo não mexe numa marca nova', () => {
  const r = J(`(function(){const ins=DB.insumos['${ID}'];const nv=DB.lancamentos[DB.lancamentos.length-1];
    ins.compra={status:'comprado',qtd:1,fornecedor:'',previsao:'',em:new Date().toISOString(),por:'teste'};
    nv.data=hojeISO();estEntradaDeLanc(nv,ins,5,50);const ficou=estCompraAtiva(ins);ins.compra=null;return ficou;})()`);
  assert.equal(r, true, 're-salvar a mesma nota limpou a marca nova');
});

test('nota antiga de verdade (data anterior e lançada antes da marca) ganhando entrada agora não tira a marca', () => {
  const r = caso({ em: quando(HOJE, 9), nv: { data: dia(-30), lancEm: quando(dia(-30), 15) } });
  assert.equal(r.marca, true, 'nota de 30 dias atrás limpou a marca de hoje');
  assert.equal(r.incluir, true);
  assert.equal(r.pular, true);
  assert.deepEqual(r.carimbo, [ID], 'o carimbo entra de qualquer jeito, para a nota não ser reavaliada');
});

test('nota sem lancEm (lançada antes desta versão) segue só pela data, como era', () => {
  assert.equal(caso({ em: quando(HOJE, 9), nv: { data: dia(-30) } }).marca, true, 'data anterior à marca: não limpa');
  assert.equal(caso({ em: quando(HOJE, 9), nv: { data: HOJE } }).marca, false, 'data do dia da marca: limpa');
  assert.equal(caso({ em: quando(dia(-2), 9), nv: { data: dia(-1) } }).marca, false, 'data depois da marca: limpa');
});

test('nota com data do dia da marca ou depois limpa mesmo lançada antes dela (o que já limpava continua limpando)', () => {
  assert.equal(caso({ em: quando(HOJE, 15), nv: { data: HOJE, lancEm: quando(HOJE, 8) } }).marca, false);
  assert.equal(caso({ em: quando(dia(-3), 15), nv: { data: dia(-1), lancEm: quando(dia(-5), 8) } }).marca, false);
});

test('lancEm ilegível com data anterior à marca: fica com a regra da data (não limpa)', () => {
  assert.equal(caso({ em: quando(HOJE, 9), nv: { data: dia(-3), lancEm: 'ontem' } }).marca, true);
});

test('fuso: marca às 23h30 (em UTC já é o dia seguinte) e nota com a data de hoje limpam', () => {
  const r = caso({ em: quando(HOJE, 23, 30), nv: { data: HOJE } });
  assert.equal(r.marca, false);
  assert.equal(r.incluir, false);
});

test('nota que já tinha carimbo de outro produto, trocada para este, limpa (como era)', () => {
  assert.equal(caso({ em: quando(HOJE, 9), nv: { data: dia(-30), lancEm: quando(dia(-30), 15), chegou: ['outro-produto'] } }).marca, false);
});

test('estNotaAntesDe: tabela da regra', () => {
  const T = (nv, em) => { a.ctx.__n = JSON.stringify([nv, em]); return a.avaliar('(function(){const x=JSON.parse(__n);return estNotaAntesDe(x[0],x[1]);})()'); };
  const em = quando(HOJE, 9);
  assert.equal(T(null, em), false);
  assert.equal(T({ data: dia(-1) }, ''), false, 'sem marca não há o que comparar');
  assert.equal(T({ data: dia(-1) }, em), true, 'sem lancEm: só a data');
  assert.equal(T({ data: HOJE }, em), false);
  assert.equal(T({ data: dia(-1), lancEm: quando(HOJE, 10) }, em), false, 'lançada depois da marca');
  assert.equal(T({ data: dia(-1), lancEm: quando(HOJE, 8) }, em), true, 'lançada antes da marca');
  assert.equal(T({ data: dia(-1), lancEm: em }, em), false, 'mesmo instante: conta como chegada');
  assert.equal(T({ lancEm: quando(dia(-9), 8) }, em), false, 'nota sem data não é tratada como antiga');
  assert.equal(T({ data: dia(-1), lancEm: quando(HOJE, 10) }, HOJE), false, 'marca gravada só com o dia');
});

test('entrada manual (sem nota) tira as decisões da lista', () => {
  const r = J(`(function(){const ins=DB.insumos['${ID}'];ins.lcIncluir={qtd:1,em:new Date().toISOString(),por:'t'};ins.lcPular={saldo:0,critico:false,em:new Date().toISOString(),por:'t'};
    const m=lcChegou(ins);return {m,incluir:!!ins.lcIncluir,pular:!!ins.lcPular};})()`);
  assert.deepEqual(r, { m: true, incluir: false, pular: false });
});
