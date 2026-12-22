// DRE (#488, decisão 0002): alternador de análise (nenhuma · A.H. · A.V. · Meta) e coluna de diferença para a meta.
// Só exibição: a DRE continua calculando cada linha como antes (os goldens de dinheiro.test.mjs não mudam). Sem navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe, comDB, dbDaDemo, MESES_DEMO } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
const perto = (x, y, tol = 1e-9) => Math.abs(x - y) < tol;
const NBSP = '\u00a0';

test('A.V.: valor ÷ receita em %; sem receita é null (nunca infinito)', () => {
  assert.equal(J('avPct(30,200)'), 15);
  assert.equal(J('avPct(-50,200)'), -25);
  assert.equal(J('avPct(10,0)'), null);
  assert.equal(J('avPct(10,-5)'), null);
  assert.equal(J('avPct(NaN,100)'), null);
  assert.equal(J('avPct(200,200)'), 100);
});

test('centro: diferença = realizado − teto (p.p. da receita e reais); positivo = gastou acima', () => {
  // receita 10.000, CMV 3.500 (35%) contra teto 30%: +5 p.p. e +R$ 500
  const m = J("dreMetaCentro({id:'cmv',max:30},3500,10000)");
  assert.ok(perto(m.pp, 5)); assert.ok(perto(m.rs, 500)); assert.equal(m.un, 'pp');
  assert.equal(m.cor, 'var(--red)');   // 35% passa de 34,5% (teto + 15%)
});

test('centro: cor é a de dreCentroStatus (dentro, no limite, acima)', () => {
  const cor = (tot) => J(`dreMetaCentro({id:'x',max:30},${tot},10000)`).cor;
  assert.equal(cor(2500), 'var(--green)');   // 25% ≤ 30%
  assert.equal(cor(3000), 'var(--green)');   // no teto
  assert.equal(cor(3400), 'var(--amber)');   // até 15% acima do teto (34,5%)
  assert.equal(cor(3600), 'var(--red)');     // acima
  const abaixo = J("dreMetaCentro({id:'mkt',min:2,max:5},100,10000)");   // 1% < faixa mínima de 2%
  assert.equal(abaixo.cor, 'var(--amber)');
  assert.ok(perto(abaixo.pp, -4)); assert.ok(perto(abaixo.rs, -400));
});

test('centro sem gasto: diferença negativa e verde; sem receita: null', () => {
  const m = J("dreMetaCentro({id:'cmv',max:30},0,10000)");
  assert.ok(perto(m.pp, -30)); assert.equal(m.cor, 'var(--green)');
  assert.equal(J("dreMetaCentro({id:'cmv',max:30},500,0)"), null);
});

test('lucro: realizado − meta de lucro; positivo verde, negativo vermelho', () => {
  const ok = J('dreMetaLucro(2000,10000)');   // 20% contra 15%
  assert.ok(perto(ok.pp, 5)); assert.ok(perto(ok.rs, 500)); assert.equal(ok.cor, 'var(--green)');
  const mal = J('dreMetaLucro(500,10000)');   // 5% contra 15%
  assert.ok(perto(mal.pp, -10)); assert.ok(perto(mal.rs, -1000)); assert.equal(mal.cor, 'var(--red)');
  const igual = J('dreMetaLucro(1500,10000)');
  assert.ok(perto(igual.pp, 0)); assert.equal(igual.cor, 'var(--green)');
  assert.equal(J('dreMetaLucro(-100,0)'), null);
});

test('lucro usa a meta de lucro da régua do restaurante, não a constante', () => {
  const db = dbDaDemo(a); db.fin.reguaPLL = Object.assign({}, db.fin.reguaPLL, { lucro: 20 });
  comDB(a, db, () => {
    const m = J('dreMetaLucro(2000,10000)');
    assert.ok(perto(m.pp, 0));
  });
});

test('centro usa o teto da régua do restaurante e o CMV usa o CMV alvo (dreCentros)', () => {
  const db = dbDaDemo(a); db.cmvAlvo = 28; db.fin.reguaPLL = { cmo: { max: 20 } };
  comDB(a, db, () => {
    const cs = J('dreCentros({despesa:{},receita:{},recTot:0,despTot:0,resultado:0})');
    assert.equal(cs.find((c) => c.id === 'cmv').max, 28);
    assert.equal(cs.find((c) => c.id === 'cmo').max, 20);
    const cmo = J("dreMetaCentro(dreCentros({despesa:{},receita:{}}).find(c=>c.id==='cmo'),2500,10000)");
    assert.ok(perto(cmo.pp, 5));
  });
});

test('receita: só no mês, contra a Meta de Referência; fora do mês ou sem meta é null', () => {
  const ym = MESES_DEMO[2];
  const db = dbDaDemo(a);
  db.fin.metasFat = { [ym.slice(0, 4)]: { ipca: '', meses: { [ym]: { minimo: 80000, realista: 100000, desafiador: 120000 } } } };
  comDB(a, db, () => {
    const mes = `{agr:'mes',ym:'${ym}'}`;
    const acima = J(`dreMetaReceita(110000,${mes})`);
    assert.ok(perto(acima.pp, 10)); assert.ok(perto(acima.rs, 10000)); assert.equal(acima.un, '%'); assert.equal(acima.cor, 'var(--green)');
    const entre = J(`dreMetaReceita(90000,${mes})`);   // abaixo da Referência, acima da Meta Base
    assert.ok(perto(entre.pp, -10)); assert.equal(entre.cor, 'var(--amber)');
    assert.equal(J(`dreMetaReceita(70000,${mes})`).cor, 'var(--red)');
    assert.equal(J(`dreMetaReceita(110000,{agr:'tri',ym:'${ym}'})`), null);
    assert.equal(J(`dreMetaReceita(110000,{agr:'dia',ym:'${ym}'})`), null);
    assert.equal(J("dreMetaReceita(110000,{agr:'mes',ym:'2020-01'})"), null);   // mês sem meta
    assert.equal(J(`dreMetaReceita(0,${mes})`), null);
  });
});

test('receita: só a Meta Base cadastrada não vira meta (a decisão é a Meta de Referência)', () => {
  const ym = MESES_DEMO[2];
  const db = dbDaDemo(a);
  db.fin.metasFat = { [ym.slice(0, 4)]: { ipca: '', meses: { [ym]: { minimo: 80000 } } } };
  comDB(a, db, () => assert.equal(J(`dreMetaReceita(90000,{agr:'mes',ym:'${ym}'})`), null));
});

test('texto da diferença: sinal, p.p. e reais; zero não leva sinal', () => {
  const t = (pp, rs, un = 'pp') => J(`dreMetaTxt({pp:${pp},rs:${rs},un:'${un}'})`);
  assert.deepEqual(t(5, 500), { pp: '+5,0 p.p.', rs: `+R$${NBSP}500,00` });
  assert.deepEqual(t(-2.25, -1234.5), { pp: '−2,3 p.p.', rs: `−R$${NBSP}1.234,50` });
  assert.deepEqual(t(0, 0), { pp: '0,0 p.p.', rs: `R$${NBSP}0,00` });
  assert.deepEqual(t(10, 10000, '%'), { pp: '+10,0%', rs: `+R$${NBSP}10.000,00` });
});

test('dreMetaHTML: null vira "—"; com valor guarda o número cru e a cor', () => {
  assert.match(a.avaliar('dreMetaHTML(null)'), />—</);
  const h = a.avaliar("dreMetaHTML({pp:5,rs:500,un:'pp',cor:'var(--red)'})");
  assert.match(h, /data-meta="5\.0000"/); assert.match(h, /data-meta-rs="500\.00"/); assert.match(h, /color:var\(--red\)/); assert.match(h, /\+5,0 p\.p\./);
});

test('planilha: linhas de receita, centros e lucro trazem a meta por período; subcategoria e margem não', () => {
  const r = J(`(function(){const per=agrPeriodo('${MESES_DEMO[2]}-01','mes');const {D,L}=drePlanilhaDados(per,3,true);
    return {ks:D.map(x=>x.p.k),L:L.map(ln=>({l:ln.l,meta:ln.meta?Object.keys(ln.meta):null}))};})()`);
  for (const ln of r.L) {
    if (['rec', 'cen', 'lucro'].includes(ln.l)) assert.deepEqual(ln.meta, r.ks, ln.l);
    else assert.equal(ln.meta, null, ln.l);
  }
});

test('planilha: a diferença de cada centro bate com (total ÷ receita − teto) do mesmo período', () => {
  const r = J(`(function(){const per=agrPeriodo('${MESES_DEMO[2]}-01','mes');const {D,L}=drePlanilhaDados(per,3,true);const out=[];
    D.forEach(x=>{const rec=x.d.recTot;if(!(rec>0))return;dreCentros(x.d).forEach(c=>{const ln=L.find(l=>l.l==='cen'&&l.k==='dre|c|'+c.id);const m=ln.meta[x.p.k];
      out.push({id:c.id,pp:m.pp,esp:c.total/rec*100-c.max,rs:m.rs,espRs:c.total-c.max*rec/100});});});return out;})()`);
  assert.ok(r.length >= 7);
  for (const x of r) { assert.ok(perto(x.pp, x.esp, 1e-6), x.id); assert.ok(perto(x.rs, x.espRs, 1e-6), x.id); }
});

test('exibição: o alternador não muda o cálculo da DRE (mesmos números com e sem análise)', () => {
  const antes = a.avaliar(`JSON.stringify(dreLanc('${MESES_DEMO[2]}'))`);
  a.avaliar(`dreMetaCentro({max:30},100,1000);dreMetaLucro(1,10);dreMetaReceita(1,{agr:'mes',ym:'${MESES_DEMO[2]}'})`);
  assert.equal(a.avaliar(`JSON.stringify(dreLanc('${MESES_DEMO[2]}'))`), antes);
});
