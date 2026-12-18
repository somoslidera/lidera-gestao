// Regra de cobrança pela data de envio da ata (#432, no lugar da regra de prazo do #415): marcos D+1/D+3/D+10 e as
// nossas antes da reunião, estado cobrar/pauta/bloqueio, dependência sem ciclo. Tudo calculado, nada gravado.
// Dia útil = segunda a sexta; feriado conta como dia útil. Relógio congelado em 2026-12-08 (terça) por carregar.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const marcos = (ata, prox) => jsonDe(a, `gpMarcos(${JSON.stringify(ata)},${JSON.stringify(prox || '')})`);
const estado = (t, h, reun) => jsonDe(a, `(function(){var r=gpCobrarEstado(${JSON.stringify(t)},${JSON.stringify(h)},${JSON.stringify(reun || [])});return {marco:r.marco,hoje:r.hoje,pauta:r.pauta,bloqueio:r.bloqueio,idade:r.idade};})()`);
const cli = (ata, extra) => Object.assign({ id: 't1', quem: 'cliente', feito: false, ataEnvio: ata }, extra || {});

test('o relógio do teste está congelado numa terça', () => {
  assert.equal(jsonDe(a, 'hojeISO()'), '2026-12-08');
});

test('marcos do cliente: D+1, D+3 e o teto D+10 em dias úteis, atravessando o fim de semana', () => {
  const m = marcos('2026-12-14');   // segunda
  assert.deepEqual([m.d1, m.d3, m.d10], ['2026-12-15', '2026-12-17', '2026-12-28']);
  const s = marcos('2026-12-17');   // quinta: D+1 sexta, D+3 terça
  assert.deepEqual([s.d1, s.d3], ['2026-12-18', '2026-12-22']);
  const sab = marcos('2026-12-19'); // ata num sábado conta a partir de segunda
  assert.deepEqual([sab.d1, sab.d3], ['2026-12-21', '2026-12-23']);
});

test('nossa: 1 dia útil antes da próxima reunião; sem reunião marcada, D+5', () => {
  assert.equal(marcos('2026-12-14', '2026-12-23').nossa, '2026-12-22');   // reunião na quarta: terça
  assert.equal(marcos('2026-12-14', '2026-12-21').nossa, '2026-12-18');   // reunião na segunda: sexta anterior
  assert.equal(marcos('2026-12-14').nossa, '2026-12-21');                 // sem reunião: D+5
  assert.equal(marcos('2026-12-14', '2026-12-10').nossa, '2026-12-21');   // reunião antes da ata não vale
  assert.equal(marcos('2026-12-14', '2026-12-15').nossa, '2026-12-14', 'nunca antes da própria ata');
});

test('gpReuniaoPrazos devolve as datas das demandas criadas pela reunião', () => {
  const r = jsonDe(a, `gpReuniaoPrazos('2026-12-14','2026-12-23')`);
  assert.equal(r.cliente, '2026-12-17');
  assert.equal(r.lidera, '2026-12-22');
});

test('dias úteis entre duas datas', () => {
  assert.equal(jsonDe(a, `diasUteisEntre('2026-12-14','2026-12-21')`), 5);
  assert.equal(jsonDe(a, `diasUteisEntre('2026-12-18','2026-12-21')`), 1);
  assert.equal(jsonDe(a, `diasUteisEntre('2026-12-21','2026-12-14')`), 0);
  assert.equal(jsonDe(a, `diasUteisAntes('2026-12-21',1)`), '2026-12-18');
});

test('estado: D+1 e D+3 são "cobrar hoje"; entre eles nada; depois de D+3, na pauta', () => {
  const ata = '2026-12-14', reun = ['2026-12-30'];
  const e = (h) => estado(cli(ata), h, reun);
  assert.deepEqual(e('2026-12-14'), { marco: '', hoje: false, pauta: false, bloqueio: false, idade: 0 });
  assert.equal(e('2026-12-15').hoje, true);
  assert.equal(e('2026-12-15').marco, 'd1');
  assert.equal(e('2026-12-15').pauta, false);
  assert.equal(e('2026-12-16').hoje, false);
  assert.equal(e('2026-12-17').hoje, true);
  assert.equal(e('2026-12-17').marco, 'd3');
  assert.equal(e('2026-12-17').pauta, true, 'o lembrete de D+3 também leva para a pauta');
  assert.equal(e('2026-12-18').hoje, false);
  assert.equal(e('2026-12-18').pauta, true);
});

test('estado: passou a reunião seguinte ao envio e continua aberta = bloqueio, no máximo D+10', () => {
  const ata = '2026-12-14';
  assert.equal(estado(cli(ata), '2026-12-22', ['2026-12-21']).bloqueio, true, 'a reunião de segunda já passou');
  assert.equal(estado(cli(ata), '2026-12-21', ['2026-12-21']).bloqueio, false, 'no dia da reunião ainda não');
  assert.equal(estado(cli(ata), '2026-12-28', []).bloqueio, false, 'sem reunião, D+10 ainda é o limite');
  assert.equal(estado(cli(ata), '2026-12-29', []).bloqueio, true, 'sem reunião, passou de D+10');
  assert.equal(estado(cli(ata), '2026-12-29', ['2027-02-01']).bloqueio, true, 'reunião longe: D+10 manda');
  assert.equal(estado(cli(ata), '2026-12-22', ['2026-12-10']).bloqueio, false, 'reunião anterior ao envio não conta');
  const b = estado(cli(ata), '2026-12-29', []);
  assert.equal(b.hoje, false);
  assert.equal(b.pauta, false, 'bloqueio sai da pauta');
  assert.equal(b.idade, 11);
});

test('estado: só vale para demanda do cliente, aberta e com ataEnvio', () => {
  const zero = { marco: '', hoje: false, pauta: false, bloqueio: false, idade: 0 };
  assert.deepEqual(estado(cli('2026-12-14', { feito: true }), '2026-12-15', []), zero);
  assert.deepEqual(estado(cli('2026-12-14', { quem: 'lidera' }), '2026-12-15', []), zero);
  assert.deepEqual(estado(cli(''), '2026-12-15', []), zero, 'demanda antiga, sem ataEnvio, continua com o prazo que já tem');
});

test('dependência: não aceita ciclo e destaca quem está bloqueada', () => {
  const ts = [{ id: 'a', feito: false }, { id: 'b', feito: false, dependeDe: 'a' }, { id: 'c', feito: false, dependeDe: 'b' }];
  const ciclo = (id, dep) => jsonDe(a, `gpDepCiclo(${JSON.stringify(ts)},${JSON.stringify(id)},${JSON.stringify(dep)})`);
  assert.equal(ciclo('a', 'a'), true, 'ela mesma');
  assert.equal(ciclo('a', 'b'), true, 'a depende de b que depende de a');
  assert.equal(ciclo('a', 'c'), true, 'ciclo indireto');
  assert.equal(ciclo('c', 'a'), false);
  assert.equal(ciclo('b', ''), false);
  const por = (id, lista) => jsonDe(a, `(function(){var ts=${JSON.stringify(lista || ts)};var r=gpBloqueadaPor(ts,ts.find(function(x){return x.id===${JSON.stringify(id)};}));return r?r.id:null;})()`);
  assert.equal(por('b'), 'a');
  assert.equal(por('a'), null);
  const feita = [{ id: 'a', feito: true }, { id: 'b', feito: false, dependeDe: 'a' }];
  assert.equal(por('b', feita), null, 'quando a anterior conclui, deixa de estar bloqueada');
});

test('demandas criadas pela reunião gravam ataEnvio e herdam o prazo (cliente D+3, nossa antes da próxima reunião)', () => {
  const r = jsonDe(a, `(function(){
    var o={id:'org-teste-432',nome:'Restaurante Demo'};ADMIN_CRM[o.id]={reunioes:[],tarefas:[]};
    var reu={id:'reu-432',data:'2026-12-14'};
    var n=gpOpCriarItens(o,[{quem:'lidera',t:'Revisar as fichas',p:''},{quem:'cliente',t:'Enviar as notas',p:''},{quem:'cliente',t:'Contar o estoque',p:'2027-01-30'}],reu,'2026-12-23');
    n+=gpOpCriarItens(o,[{quem:'cliente',t:'Mandar o cardápio',p:''}],reu,'2026-12-23');
    var ts=gpTarefasOp(o);delete ADMIN_CRM[o.id];
    return {n:n,ts:ts.map(function(t){return {quem:t.quem,ata:t.ataEnvio,prazo:t.prazo,subs:t.subs.map(function(s){return s.prazo;})};})};
  })()`);
  assert.equal(r.n, 4);
  assert.equal(r.ts.length, 2, 'editar a reunião acrescenta na mesma demanda');
  assert.deepEqual(r.ts.find((t) => t.quem === 'cliente'), { quem: 'cliente', ata: '2026-12-14', prazo: '2026-12-17', subs: ['2026-12-17', '2026-12-17', '2026-12-17'] });
  assert.deepEqual(r.ts.find((t) => t.quem === 'lidera'), { quem: 'lidera', ata: '2026-12-14', prazo: '2026-12-22', subs: ['2026-12-22'] });
});
