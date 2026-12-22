// #260: a função que decide o aviso de saldo negativo na Saída e na Perda (sem navegador).
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
const ID = a.avaliar('Object.values(DB.insumos).find(i=>i.tipo!=="preparado"&&i.uni==="kg").id');
function cenario(multi, por) {
  a.avaliar(`(function(){
    DB.fin.armazens=${multi ? "[{id:'principal',nome:'Estoque principal'},{id:'cozinha',nome:'Cozinha'},{id:'bar',nome:'Bar'}]" : "[{id:'principal',nome:'Estoque principal'}]"};
    const i=DB.insumos['${ID}'];i.estoquePor=${JSON.stringify(por)};i.estoqueAtual=${Object.values(por).reduce((s, v) => s + v, 0)};
  })()`);
}
const neg = (tipo, arm, q) => J(`estSaidaNegativa('${tipo}','${arm}',[{insumoId:'${ID}',q:'${q}'}])`);

test('saída igual ao saldo não avisa; maior avisa', () => {
  cenario(true, { principal: 5, cozinha: 0, bar: 0 });
  assert.equal(neg('saida', 'principal', 5).length, 0);
  assert.equal(neg('saida', 'principal', 4).length, 0);
  const r = neg('saida', 'principal', 6);
  assert.equal(r.length, 1);
  assert.equal(r[0].saldo, 5); assert.equal(r[0].sai, 6); assert.equal(r[0].fica, -1);
});
test('armazém já negativo avisa para qualquer saída', () => {
  cenario(true, { principal: -2, cozinha: 3, bar: 0 });
  const r = neg('saida', 'principal', 1);
  assert.equal(r.length, 1); assert.equal(r[0].fica, -3);
});
test('lista os outros armazéns com saldo e quais dá para trocar', () => {
  cenario(true, { principal: 0, cozinha: 41, bar: 0 });
  const r = neg('perda', 'principal', 18);
  assert.equal(r[0].fica, -18);
  assert.deepEqual(r[0].outros.map((o) => [o.id, o.v, o.troca]), [['cozinha', 41, true]]);
});
test('pessoa presa a um setor não recebe oferta de armazém que não pode movimentar', () => {
  cenario(true, { principal: 0, cozinha: 41, bar: 7 });
  a.avaliar(`setorPermitido=function(id){return id!=='cozinha';}`);
  const r = neg('saida', 'principal', 1);
  a.avaliar(`delete globalThis.setorPermitido`);
  assert.deepEqual(r[0].outros.map((o) => [o.id, o.troca]), [['cozinha', false], ['bar', true]]);
});
test('um armazém só: avisa com o saldo total e sem lista de outros', () => {
  cenario(false, { principal: 3 });
  a.avaliar(`DB.insumos['${ID}'].estoqueAtual=3`);
  const r = neg('saida', 'principal', 10);
  assert.equal(r.length, 1); assert.equal(r[0].saldo, 3); assert.deepEqual(r[0].outros, []);
});
test('entrada, ajuste e transferência nunca avisam', () => {
  cenario(true, { principal: 0, cozinha: 4, bar: 0 });
  for (const t of ['entrada', 'ajuste', 'transf', 'venda', 'producao']) assert.equal(neg(t, 'principal', 99).length, 0, t);
});
test('várias linhas do mesmo produto somam; vários produtos viram uma lista só', () => {
  cenario(true, { principal: 5, cozinha: 0, bar: 0 });
  const r = J(`estSaidaNegativa('saida','principal',[{insumoId:'${ID}',q:'3'},{insumoId:'${ID}',q:'3'}])`);
  assert.equal(r.length, 1); assert.equal(r[0].sai, 6);
});
test('estMov com negConf guarda quem e quando; sem negConf não guarda', () => {
  cenario(true, { principal: 0, cozinha: 4, bar: 0 });
  const m = J(`estMov('saida','${ID}',2,{arm:'principal',origem:'manual',negConf:true})`);
  assert.ok(m.negConf && m.negConf.em);
  const n = J(`estMov('saida','${ID}',1,{arm:'principal',origem:'manual'})`);
  assert.equal(n.negConf, undefined);
});
