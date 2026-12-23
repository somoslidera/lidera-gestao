// #159: a conta do card "Dias de estoque" da Posição (sem navegador).
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);

test('conta pura: valor ÷ (consumo da janela ÷ 30)', () => {
  const r = J('estDiasEstoqueCalc(3000,3000,30)');
  assert.equal(r.dias, 30);          // consumo 100 por dia
  assert.equal(r.diario, 100);
  assert.equal(r.motivo, '');
});
test('menos de 7 dias de movimento não estima', () => {
  assert.equal(J('estDiasEstoqueCalc(3000,600,6)').dias, null);
  assert.equal(J('estDiasEstoqueCalc(3000,600,6)').motivo, 'curto');
  assert.equal(J('estDiasEstoqueCalc(3000,600,7)').dias, 150);   // 7 dias já vale: 600 ÷ 30 = 20 por dia
  assert.equal(J('estDiasEstoqueCalc(3000,600,0)').motivo, 'curto');
});
test('sem consumo na janela não divide por zero', () => {
  const r = J('estDiasEstoqueCalc(3000,0,40)');
  assert.equal(r.dias, null); assert.equal(r.motivo, 'semConsumo');
});

// cenário controlado: um insumo do CMV e um fora do CMV, movimentos montados à mão
function cenario(movs) {
  a.ctx.__movs = JSON.stringify(movs);
  a.avaliar(`(function(){
    const ids=Object.values(DB.insumos).filter(i=>estEstocavel(i)&&i.tipo!=='preparado');
    globalThis.__cmv=ids.find(i=>ehInsumoCMV(i));globalThis.__fora=ids.find(i=>i!==__cmv&&(i.grupo='Limpeza'));
    const h=hojeISO();DB.estoqueMov=JSON.parse(__movs).map(m=>Object.assign({},m,{
      insumoId:m.alvo==='fora'?(__fora||__cmv).id:__cmv.id,data:diasSoma(h,-m.dias)}));})()`);
}
const dias = (v) => J(`estDiasEstoque(${v})`);

test('consumo = venda, perda, saída e produção a custo; entrada, ajuste e transferência não contam', () => {
  cenario([
    { tipo: 'venda', q: -2, custo: 10, valor: 20, dias: 20 },
    { tipo: 'perda', q: -1, custo: 10, valor: 10, dias: 10 },
    { tipo: 'saida', q: -1, custo: 10, valor: 10, dias: 5 },
    { tipo: 'producao', q: -3, custo: 10, valor: 30, dias: 8 },
    { tipo: 'entrada', q: 50, custo: 10, valor: 500, dias: 9 },
    { tipo: 'ajuste', q: -4, custo: 10, valor: 40, dias: 3 },
    { tipo: 'transf', q: -6, custo: 10, valor: 60, dias: 2 },
  ]);
  const r = dias(700);
  assert.equal(r.consumo, 70);                       // 20 + 10 + 10 + 30
  assert.equal(r.hist, 21);                          // primeira saída há 20 dias, contando hoje
  assert.ok(Math.abs(r.dias - 700 / (70 / 30)) < 1e-9);   // 300 dias
});
test('movimento de antes da janela de 30 dias não entra no consumo, mas conta como histórico', () => {
  cenario([
    { tipo: 'venda', q: -9, custo: 10, valor: 90, dias: 45 },
    { tipo: 'venda', q: -3, custo: 10, valor: 30, dias: 12 },
  ]);
  const r = dias(300);
  assert.equal(r.consumo, 30);
  assert.equal(r.hist, 46);
  assert.equal(r.dias, 300 / (30 / 30));
});
test('só histórico de 3 dias: "curto", mesmo com consumo', () => {
  cenario([{ tipo: 'venda', q: -2, custo: 10, valor: 20, dias: 2 }]);
  const r = dias(300);
  assert.equal(r.dias, null); assert.equal(r.motivo, 'curto'); assert.equal(r.hist, 3);
});
test('livro sem nenhuma saída: histórico 0, "curto"', () => {
  cenario([{ tipo: 'entrada', q: 5, custo: 10, valor: 50, dias: 3 }]);
  assert.equal(dias(300).motivo, 'curto');
});
test('item fora do CMV não entra', () => {
  cenario([
    { tipo: 'venda', q: -2, custo: 10, valor: 20, dias: 20 },
    { tipo: 'venda', q: -50, custo: 10, valor: 500, dias: 20, alvo: 'fora' },
  ]);
  assert.ok(a.avaliar('!!__fora&&!ehInsumoCMV(__fora)'));
  assert.equal(dias(100).consumo, 20);
});
test('mesma base da coluna Cobertura: o consumo em quantidade de um item é o mesmo', () => {
  cenario([
    { tipo: 'venda', q: -2, custo: 10, valor: 20, dias: 20 },
    { tipo: 'transf', q: -7, custo: 10, valor: 70, dias: 4 },
    { tipo: 'ajuste', q: -1, custo: 10, valor: 10, dias: 4 },
  ]);
  assert.equal(J('estConsumo(__cmv.id,30).total'), 2);
  assert.equal(J('estMovs().filter(estMovConsome).reduce((s,m)=>s-m.q,0)'), 2);
});
