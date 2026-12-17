// Indicadores, gráficos e Gantt da Gestão de projetos (#432, PR 2): gpIndicadores e gpGanttModelo são puras.
// Relógio congelado em 2026-12-08 (terça) por carregar.mjs; o dia vai explícito nos testes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const H = '2026-12-08';
const ind = (grupos, h = H) => jsonDe(a, `gpIndicadores(${JSON.stringify(grupos)},${JSON.stringify(h)})`);
const t = (id, quem, ata, feitoEm, extra) => Object.assign({ id, titulo: id, quem, ataEnvio: ata, feito: !!feitoEm, feitoEm: feitoEm || '' }, extra || {});

test('cumprimento do cliente: concluída até D+3 conta como cumprida; depois de D+3 (feita ou aberta) não; antes de D+3 ainda não se julga', () => {
  const r = ind([{ id: 'g', nome: 'Demo', reun: [], ts: [
    t('c1', 'cliente', '2026-12-01', '2026-12-03'),   // D+3 = 12-04: cumpriu
    t('c2', 'cliente', '2026-12-02', '2026-12-08'),   // D+3 = 12-07: concluiu tarde
    t('c3', 'cliente', '2026-12-07', ''),             // D+3 = 12-10: ainda não dá para julgar
    t('c4', 'cliente', '2026-11-30', ''),             // D+3 = 12-03 passou aberta: não cumpriu
  ] }]);
  assert.deepEqual(r.cumprimento, { n: 3, ok: 1, pct: 33 });
});

test('cumprimento só olha as últimas 4 semanas; o ranking, as últimas 8', () => {
  const r = ind([{ id: 'g', nome: 'Demo', reun: [], ts: [t('velha', 'cliente', '2026-10-20', '2026-10-21'), t('nova', 'cliente', '2026-12-01', '2026-12-02')] }]);
  assert.equal(r.cumprimento.n, 1);
  assert.equal(r.ranking[0].n, 2);
});

test('nossas no prazo: concluída antes da reunião seguinte; sem reunião, até D+5', () => {
  const r = ind([{ id: 'g', nome: 'Demo', reun: ['2026-12-10'], ts: [
    t('n1', 'lidera', '2026-12-01', '2026-12-04'),   // antes da reunião de 12-10
    t('n2', 'lidera', '2026-12-01', '2026-12-11'),   // depois
    t('n3', 'lidera', '2026-12-01', ''),             // aberta: fora da conta
  ] }]);
  assert.deepEqual(r.nossas, { n: 2, ok: 1, pct: 50 });
  const sem = ind([{ id: 'g', nome: 'Demo', reun: [], ts: [t('n4', 'lidera', '2026-12-01', '2026-12-08'), t('n5', 'lidera', '2026-12-01', '2026-12-09')] }]);
  assert.deepEqual(sem.nossas, { n: 2, ok: 1, pct: 50 }, 'D+5 de 12-01 é 12-08');
});

test('tempo de resolução: média de dias úteis entre o envio da ata e a conclusão', () => {
  const r = ind([{ id: 'g', nome: 'Demo', reun: [], ts: [t('a', 'cliente', '2026-12-01', '2026-12-03'), t('b', 'cliente', '2026-12-02', '2026-12-08'), t('c', 'lidera', '2026-12-01', '2026-12-04'), t('d', 'lidera', '2026-12-01', '2026-12-11')] }]);
  assert.deepEqual(r.tempo, { n: 4, media: 4.3 });
  assert.deepEqual(ind([{ id: 'g', nome: 'Demo', reun: [], ts: [] }]).tempo, { n: 0, media: null });
});

test('cobrar hoje, na pauta e bloqueios contam pelo estado calculado; idade em 0–5, 6–10 e >10 dias úteis', () => {
  const r = ind([
    { id: 'a', nome: 'Demo A', reun: ['2026-12-20'], ts: [
      t('hoje1', 'cliente', '2026-12-07', ''),   // D+1 = hoje
      t('hoje3', 'cliente', '2026-12-03', ''),   // D+3 = hoje, e já na pauta
      t('pauta', 'cliente', '2026-12-02', ''),   // passou D+3, reunião só no dia 20: na pauta, sem cobrar hoje
    ] },
    { id: 'b', nome: 'Demo B', reun: ['2026-12-04'], ts: [t('b2', 'cliente', '2026-12-02', ''), t('b6', 'cliente', '2026-11-30', '')] },   // reunião seguinte já passou: bloqueio (idade 4 e 6)
    { id: 'c', nome: 'Demo C', reun: [], ts: [t('b11', 'cliente', '2026-11-23', '')] },                                                      // sem reunião, passou de D+10: bloqueio (idade 11)
  ]);
  assert.equal(r.cobrarHoje, 2);
  assert.equal(r.pauta, 2, 'o que está em bloqueio não conta como pauta');
  assert.equal(r.bloqueios, 3);
  assert.deepEqual(r.idade, { a: 1, b: 1, c: 1 });
});

test('a semana a semana tem 8 pontos e junta pela semana do envio da ata', () => {
  const r = ind([{ id: 'g', nome: 'Demo', reun: [], ts: [t('c1', 'cliente', '2026-12-01', '2026-12-03'), t('c2', 'cliente', '2026-12-02', '2026-12-08')] }]);
  assert.equal(r.semanal.length, 8);
  assert.equal(r.semanal[0].ini, '2026-10-19');
  assert.equal(r.semanal[7].ini, '2026-12-07');
  const sem = r.semanal.find((s) => s.ini === '2026-11-30');
  assert.deepEqual([sem.n, sem.ok, sem.pct], [2, 1, 50]);
  assert.equal(r.semanal[0].pct, null, 'semana sem demanda fica vazia, não zero');
});

test('ranking de clientes: maior cumprimento primeiro, empate pelo maior número de demandas', () => {
  const r = ind([
    { id: 'a', nome: 'Restaurante Demo 01', reun: [], ts: [t('x1', 'cliente', '2026-12-01', '2026-12-02'), t('x2', 'cliente', '2026-12-01', '2026-12-09')] },
    { id: 'b', nome: 'Restaurante Demo 02', reun: [], ts: [t('y1', 'cliente', '2026-12-01', '2026-12-02')] },
    { id: 'c', nome: 'Restaurante Demo 03', reun: [], ts: [] },
  ]);
  assert.deepEqual(r.ranking.map((x) => [x.id, x.pct]), [['b', 100], ['a', 50]]);
});

test('Gantt: janela de 7 semanas desde a segunda de 3 semanas atrás; barra do envio ao prazo, marcos, reuniões e dependência', () => {
  const g = { id: 'g', nome: 'Demo', reun: ['2026-12-15', '2026-10-01'], ts: [
    { id: 'A', titulo: 'Enviar as notas', quem: 'cliente', ataEnvio: '2026-11-30', prazo: '2026-12-03', feito: false },
    { id: 'B', titulo: 'Lançar as notas', quem: 'lidera', ataEnvio: '2026-11-30', prazo: '2026-12-14', feito: false, dependeDe: 'A' },
    { id: 'C', titulo: 'Fora da janela', quem: 'lidera', ataEnvio: '2027-03-01', prazo: '2027-03-05', feito: false },
    { id: 'D', titulo: 'Concluída antes', quem: 'cliente', ataEnvio: '2026-10-01', prazo: '2026-10-05', feito: true, feitoEm: '2026-10-04' },
  ] };
  const m = jsonDe(a, `gpGanttModelo([${JSON.stringify(g)}],${JSON.stringify(H)})`);
  assert.equal(m.ini, '2026-11-16');
  assert.equal(m.fim, '2027-01-03');
  assert.equal(m.dias, 49);
  assert.equal(m.semanas.length, 7);
  assert.equal(m.linhas.length, 1);
  const L = m.linhas[0];
  assert.deepEqual(L.lanes.map((x) => x.id), ['A', 'B'], 'só as que cruzam a janela');
  const A = L.lanes[0], B = L.lanes[1];
  assert.equal(Math.round(A.l * 100) / 100, Math.round((14 / 49) * 10000) / 100);
  assert.ok(A.w > 0 && A.l + A.w <= 100);
  assert.equal(A.d1iso, '2026-12-01');
  assert.equal(A.d3iso, '2026-12-03');
  assert.ok(A.d1 > A.l && A.d3 > A.d1, 'D+1 e D+3 dentro da barra, em ordem');
  assert.equal(B.d1, null, 'a nossa não tem marcos de cobrança');
  assert.equal(B.dep, 'A');
  assert.deepEqual(L.reun.map((r) => r.d), ['2026-12-15'], 'só as reuniões da janela');
  assert.ok(L.hoje > 0 && L.hoje < 100);
});

test('Gantt: demanda do cliente em bloqueio sai marcada para ficar vermelha', () => {
  const g = { id: 'g', nome: 'Demo', reun: ['2026-12-04'], ts: [{ id: 'A', titulo: 'Assinar', quem: 'cliente', ataEnvio: '2026-12-01', prazo: '2026-12-04', feito: false }] };
  const m = jsonDe(a, `gpGanttModelo([${JSON.stringify(g)}],${JSON.stringify(H)})`);
  assert.equal(m.linhas[0].lanes[0].bloq, true);
});
