// Placar do cliente, fase 1 (#412): kpis.hist guarda o resultado dos últimos 13 meses fechados, com os números da DRE de cada mês.
// Em cima do restaurante fictício de tools/preview_mock.js, com o relógio congelado em 08/12/2026 (carregar.mjs). Sem navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe, comDB, dbDaDemo } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
const r2 = (v) => Math.round((+v || 0) * 100) / 100;

const k = J('kpisDe(DB)');
const meses = Object.keys(k.hist);

test('hist: os 13 meses fechados, do mais antigo ao mais novo; o mês corrente não entra', () => {
  assert.equal(meses.length, 13);
  assert.equal(meses[0], '2025-11');
  assert.equal(meses[12], '2026-11');
  assert.ok(!('2026-12' in k.hist), 'o mês aberto (dezembro) não pode estar no hist');
});

test('hist: faturamento, CMV da DRE, margem e lucro iguais aos da DRE de cada mês', () => {
  const comDados = meses.filter((ym) => k.hist[ym]);
  assert.ok(comDados.includes('2026-10') && comDados.includes('2026-11'), 'a demo tem outubro e novembro lançados');
  for (const ym of comDados) {
    const d = J(`(function(){const d=dreLanc('${ym}'),c=dreCentros(d).find(x=>x.id==='cmv');return {rec:d.recTot,res:d.resultado,cmv:c.total,n:lancMes('${ym}').length,
      real:cmvRealPeriodo({de:'${ym}-01',ate:cmvUltimoDiaMes('${ym}')})};})()`);
    const h = k.hist[ym];
    assert.equal(h.fat, r2(d.rec), `${ym} faturamento`);
    assert.equal(h.lucro, r2(d.res), `${ym} lucro`);
    assert.equal(h.margem, d.rec > 0 ? r2(d.res / d.rec * 100) : null, `${ym} margem`);
    assert.equal(h.cmvDre, d.rec > 0 ? r2(d.cmv / d.rec * 100) : null, `${ym} CMV da DRE`);
    assert.equal(h.cmv, d.real == null ? null : r2(d.real), `${ym} CMV real pela contagem`);
    assert.equal(h.lanc, d.n, `${ym} nº de lançamentos`);
    assert.equal(typeof h.contagem, 'boolean');
    assert.ok(h.diasSemRec >= 0 && h.diasSemRec <= 31);
  }
});

test('hist: mês sem nenhum lançamento é null (nunca zero)', () => {
  assert.equal(k.hist['2025-11'], null);
  const db = dbDaDemo(a);
  db.lancamentos = db.lancamentos.filter((l) => !String(l.data || '').startsWith('2026-10'));
  comDB(a, db, () => { assert.equal(J('kpisDe(DB)').hist['2026-10'], null); });
});

test('hist: no máximo 13 meses; o mais antigo sai quando um mês novo fecha', () => {
  assert.deepEqual(J("kpisHistMeses('2027-01-02')").slice(-2), ['2026-11', '2026-12']);
  const m = J("kpisHistMeses('2027-01-02')");
  assert.equal(m.length, 13);
  assert.equal(m[0], '2025-12');
  assert.deepEqual(J("kpisHistMeses('2026-01-31')"), ['2024-12','2025-01','2025-02','2025-03','2025-04','2025-05','2025-06','2025-07','2025-08','2025-09','2025-10','2025-11','2025-12']);
});

test('hist: controle do mês (dias sem receita, notas da Sefaz, contagem)', () => {
  const db = dbDaDemo(a);
  db.lancamentos = db.lancamentos.filter((l) => !String(l.data || '').startsWith('2026-09'));
  const base = { grupo: 'CMV', sub: 'Hortifruti', fornecedor: 'Fornecedor Demo' };
  db.lancamentos.push(
    { id: 'kh1', data: '2026-09-02', grupo: 'Receita', sub: 'Dinheiro', valor: 1000 },
    { id: 'kh2', data: '2026-09-02', grupo: 'Receita', sub: 'PIX', valor: 500 },
    { id: 'kh3', data: '2026-09-15', grupo: 'Receita', sub: 'Dinheiro', valor: 500 },
    Object.assign({ id: 'kh4', data: '2026-09-03', valor: 300, nfe: '123', nfeChave: 'CHAVE-DEMO' }, base),
    Object.assign({ id: 'kh5', data: '2026-09-03', valor: 100, nfe: '123', nfeChave: 'CHAVE-DEMO' }, base),
    Object.assign({ id: 'kh6', data: '2026-09-04', valor: 200, nfe: '456' }, base),
    Object.assign({ id: 'kh7', data: '2026-09-05', valor: 50, nfe: 'INT-0009' }, base));
  db.contagens = (db.contagens || []).filter((c) => !String(c.data || '').startsWith('2026-09'));
  db.cmvRegistros = (db.cmvRegistros || []).filter((r) => !String(r.data || '').startsWith('2026-09'));
  comDB(a, db, () => {
    const h = J('kpisDe(DB)').hist['2026-09'];
    assert.equal(h.fat, 2000);
    assert.equal(h.lanc, 7);
    assert.equal(h.diasSemRec, 28);        // setembro tem 30 dias; receita em 2 deles
    assert.equal(h.notasAuto, 50);         // NF 123 veio da Sefaz, a 456 não; nota interna não conta
    assert.equal(h.contagem, false);
  });
});

test('entradaPLL: mês em que o Onboarding abriu; sem projeto, null', () => {
  assert.equal(J('kpisDe(Object.assign({},DB,{_projeto:undefined})).entradaPLL'), null);
  const db = dbDaDemo(a);
  db._projeto = { tarefas: [], aberturas: { Onboarding: '2026-03-17' } };
  comDB(a, db, () => { assert.equal(J('kpisDe(DB).entradaPLL'), '2026-03'); });
});

test('kpisResumo continua com os campos de hoje (o cockpit atual não quebra)', () => {
  const r = J('kpisResumo()');
  for (const c of ['fat', 'cmv', 'real', 'lucro', 'nf', 'ni', 'v', 'mes', 'vendas', 'ticket', 'meta', 'est', 'alvo', 'ant', 'em', 'saude']) assert.ok(c in r, `campo ${c}`);
  assert.equal(r.v, J('KPIS_V'));
  assert.equal(r.mes, '2026-12');
  assert.ok(r.hist && typeof r.hist === 'object');
});
