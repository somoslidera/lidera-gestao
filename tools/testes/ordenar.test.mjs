// Ordenar por qualquer cabeçalho (#105): os leitores de valor que decidem a ordem de uma coluna.
// ordNum (número, moeda, percentual, hora), ordData (datas nos formatos que as telas mostram), ordTipo (tipo da coluna)
// e ordIso (instante para a célula que mostra tempo relativo). Sem navegador: a parte de tela é do smoke tools/smoke/ordenar.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from './demo.mjs';

const a = app();
const lit = (v) => JSON.stringify(v);
const num = (s) => a.avaliar(`ordNum(${lit(s)})`);
const data = (s) => a.avaliar(`ordData(${lit(s)})`);
const tipo = (vs) => a.avaliar(`ordTipo(${lit(vs)})`);
const NBSP = '\u00a0';

test('ordNum: moeda brasileira pelo valor, não pelo texto', () => {
  assert.equal(num('R$ 980,00'), 980);
  assert.equal(num('R$ 1.200,00'), 1200);
  assert.equal(num(`R$${NBSP}1.234.567,89`), 1234567.89);
  assert.ok(num('R$ 980,00') < num('R$ 1.200,00'), 'R$ 980 vem antes de R$ 1.200 (como texto viria depois)');
  assert.equal(num('R$ 0,03'), 0.03);
});

test('ordNum: negativo em todas as formas que as telas usam', () => {
  assert.equal(num(`-R$${NBSP}1.234,50`), -1234.5);       // fmtBRL de valor negativo
  assert.equal(num('R$ -10,00'), -10);
  assert.equal(num('- R$ 10,00'), -10);
  assert.equal(num('\u2212 25,4%'), -25.4);               // sinal de menos tipográfico
  assert.equal(num('\u221225,4%'), -25.4);
  assert.equal(num('(1.500,00)'), -1500);                 // negativo contábil
  assert.equal(num('+ R$ 2.033,10'), 2033.1);
  assert.equal(num('+43,3%'), 43.3);
});

test('ordNum: quantidade com unidade, percentual e estimado', () => {
  assert.equal(num('31,5 kg'), 31.5);
  assert.equal(num('+372 un'), 372);
  assert.equal(num('-30,84 kg'), -30.84);
  assert.equal(num('12,1%'), 12.1);
  assert.equal(num('~R$ 9,90'), 9.9);
  assert.equal(num('≈ 3 un'), 3);
  assert.equal(num('46,924'), 46.924);                    // saldo com 3 casas: vírgula é decimal
  assert.equal(num('1.000'), 1000);                       // ponto é milhar
  assert.equal(num('0'), 0);
});

test('ordNum: hora e duração viram minutos (16:06 vem antes de 16:30)', () => {
  assert.equal(num('16:06'), 16 * 60 + 6);
  assert.equal(num('16:30'), 16 * 60 + 30);
  assert.equal(num('9:05'), 9 * 60 + 5);
  assert.equal(num('08h30'), 8 * 60 + 30);
  assert.ok(num('16:06') < num('16:30'));
  assert.ok(num('9:59') < num('10:00'));
});

test('ordNum: texto não é número', () => {
  for (const s of ['', 'Contrafilé', 'há 3 dias', 'R$', '—', 'Sócio 1', 'kg']) assert.equal(num(s), null, s);
});

test('ordData: os formatos de data das telas, em ordem de tempo', () => {
  const seq = ['20/12/2025', '05/01/2026', '19/12/2026', '19/12/2026 16:06', '19/12/2026 16:30', '20/12/2026', '05/01/2027'];
  const vs = seq.map(data);
  vs.forEach((v, i) => assert.ok(v != null, seq[i]));
  for (let i = 1; i < vs.length; i++) assert.ok(vs[i - 1] < vs[i], `${seq[i - 1]} antes de ${seq[i]}`);
  // como texto, 05/01/2027 viria ANTES de 20/12/2026: pelo valor vem depois
  assert.ok(data('05/01/2027') > data('20/12/2026'));
});

test('ordData: ISO, com dia da semana, ano de 2 dígitos e hora com "h"', () => {
  assert.equal(data('2026-12-19'), data('19/12/2026'));
  assert.equal(data('2026-12-19T16:06:00.000Z'), data('19/12/2026 16:06'));
  assert.equal(data('2026-12-19 16:06'), data('19/12/2026 16:06'));
  assert.equal(data('sáb, 19/12/2026'), data('19/12/2026'));
  assert.equal(data('Sábado 19/12/2026'), data('19/12/2026'));
  assert.equal(data('19/12/26'), data('19/12/2026'));
  assert.equal(data('19/12/2026 às 16h06'), data('19/12/2026 16:06'));
});

test('ordData: mês e ano', () => {
  assert.ok(data('11/2026') < data('12/2026'));
  assert.ok(data('12/2026') < data('01/2027'));
  assert.ok(data('nov/26') < data('dez/26'));
  assert.ok(data('dez/26') < data('jan/27'));
  assert.equal(data('Novembro de 2026'), data('11/2026'));
  assert.ok(data('Março') < data('Abril'));
});

test('ordData: dia e mês sem ano usam o ano mais perto de hoje (a virada do ano não embaralha)', () => {
  // relógio do teste: 08/12/2026
  assert.ok(data('20/12') < data('05/01'), '05/01 é do ano que vem, não de 11 meses atrás');
  assert.ok(data('01/12') < data('08/12'));
});

test('ordData: o que parece data e não é', () => {
  assert.equal(data('1/3'), null);            // parcela 1 de 3
  assert.equal(data('2/12'), null);
  assert.equal(data('32/01/2026'), null);
  assert.equal(data('10/13/2026'), null);
  assert.equal(data('R$ 10,00'), null);
  assert.equal(data('Contrafilé'), null);
  assert.equal(data('Marco do caixa'), null);  // nome de pessoa não é mês
  assert.equal(data(''), null);
});

test('ordTipo: a coluna é do tipo da maioria (60%), ignorando os vazios', () => {
  assert.equal(tipo(['19/12/2026', '20/12/2026', '', '']), 'd');
  assert.equal(tipo(['R$ 10,00', 'R$ 9,00', '', 'R$ 1,00']), 'n');
  assert.equal(tipo(['Arroz', 'Feijão', '7 Grãos']), 't');
  assert.equal(tipo(['', '', '']), 't');
  assert.equal(tipo(['12', '13', 'sem nota', '15', '16']), 'n');     // 80% número
  assert.equal(tipo(['12', 'a', 'b', 'c']), 't');                    // 25% número
});

test('ordIso: instante para a célula de tempo relativo, sem estourar com valor inválido', () => {
  assert.equal(a.avaliar(`ordIso('2026-12-08T10:00:00.000Z')`), '2026-12-08T10:00:00.000Z');
  assert.equal(a.avaliar(`ordIso(${Date.UTC(2026, 11, 8, 10)})`), '2026-12-08T10:00:00.000Z');
  for (const v of ['', null, undefined, 'não é data', 0]) assert.equal(a.avaliar(`ordIso(${v === undefined ? 'undefined' : lit(v)})`), '');
});

test('ordenação de texto: sem diferenciar acento nem maiúscula, e número dentro do texto pelo valor', () => {
  const ord = (vs) => JSON.parse(a.avaliar(`JSON.stringify(${lit(vs)}.slice().sort(ORD_COLL.compare))`));
  assert.deepEqual(ord(['Óleo', 'abacaxi', 'Zimbro', 'água', 'Batata']), ['abacaxi', 'água', 'Batata', 'Óleo', 'Zimbro']);
  assert.deepEqual(ord(['Mesa 10', 'Mesa 2', 'Mesa 1']), ['Mesa 1', 'Mesa 2', 'Mesa 10']);
});
