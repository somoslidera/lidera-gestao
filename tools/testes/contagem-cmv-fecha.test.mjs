// #407: a lista da Contagem física e o CMV real agrupam as parciais do mesmo jeito, também quando uma parcial
// é lançada no dia 1 DEPOIS de "Fechar mês anterior" (a antiga fica com fechaMes, a nova não).
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);

function cenario() {
  a.avaliar(`(function(){
    const ids=Object.values(DB.insumos).filter(i=>i.tipo!=='preparado').slice(0,3).map(i=>i.id);
    const it=(id,v)=>({insumoId:id,teorico:0,contado:1,dif:0,valorDif:0,valorCont:v});
    DB.fin.armazens=[{id:'principal',nome:'Estoque principal'}];
    DB.contagens=[
      {id:'cA',data:'2026-12-01',arm:'principal',itens:[it(ids[0],100)],em:'2026-12-01T08:00:00.000Z',fechaMes:'2026-11'},
      {id:'cB',data:'2026-12-01',arm:'principal',itens:[it(ids[1],50)],em:'2026-12-01T09:00:00.000Z'}
    ];
  })()`);
}
const lista = () => J(`estContGrupos(estContagens()).map(g=>({ids:g.ps.map(p=>p.id).sort(),n:g.ps.length,itens:g.c.itens.length}))`);
const cmv = () => J(`cmvContagemDias().map(d=>({data:d.data,ids:d.ids.slice().sort(),itens:d.nContados}))`);

test('#407: cada linha da lista é exatamente um dia do CMV real (mesmas parciais)', () => {
  cenario();
  const chaves = (xs) => xs.map((x) => x.ids.join('+')).sort();
  assert.deepEqual(chaves(lista()), chaves(cmv()));
});
test('#407: a parcial lançada depois de fechar o mês anterior não entra na linha do mês fechado', () => {
  cenario();
  const l = lista();
  assert.equal(l.length, 2);
  assert.ok(l.every((g) => g.n === 1));
});
test('#407: depois de escolher "mês anterior" para a parcial nova, as duas viram uma linha e batem com o CMV', () => {
  cenario();
  a.avaliar(`cmvFechaMesAplicarPara(['cB'],'2026-11')`);
  const l = lista(), c = cmv();
  assert.equal(l.length, 1);
  assert.deepEqual(l[0].ids, ['cA', 'cB']);
  assert.deepEqual(c.map((x) => x.ids), [['cA', 'cB']]);
  assert.equal(c[0].data, '2026-11-30');
});
test('#407: escolher "mês atual" na parcial nova não mexe na parcial que já fechava o mês anterior', () => {
  cenario();
  a.avaliar(`cmvFechaMesAplicarPara(['cB'],'2026-12')`);
  const fm = J(`estContagens().map(c=>[c.id,c.fechaMes||''])`);
  assert.deepEqual(fm, [['cA', '2026-11'], ['cB', '']]);
});
