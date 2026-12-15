// Prazos da reunião registrada na Gestão de projetos (#415): a demanda "Do cliente" vence em reunião + 5 dias úteis
// e a "Nossa" 3 dias úteis depois; as subtarefas herdam o prazo da demanda. Dia útil = sem sábado e domingo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const prazos = (data) => jsonDe(a, `gpReuniaoPrazos('${data}')`);

test('reunião na segunda: cliente na segunda seguinte, Nossa na quinta seguinte', () => {
  assert.deepEqual(prazos('2026-12-14'), { cliente: '2026-12-21', lidera: '2026-12-24' });
});

test('reunião na quinta e na sexta atravessam o fim de semana', () => {
  assert.deepEqual(prazos('2026-12-17'), { cliente: '2026-12-24', lidera: '2026-12-29' });
  assert.deepEqual(prazos('2026-12-18'), { cliente: '2026-12-25', lidera: '2026-12-30' });
});

test('reunião no sábado conta a partir de segunda', () => {
  assert.deepEqual(prazos('2026-12-19'), { cliente: '2026-12-25', lidera: '2026-12-30' });
});

test('demandas e subtarefas criadas pela reunião herdam o prazo, mesmo com prazo na linha', () => {
  const r = jsonDe(a, `(function(){
    var o={id:'org-teste-415',nome:'Restaurante Demo'};ADMIN_CRM[o.id]={reunioes:[],tarefas:[]};
    var reu={id:'reu-415',data:'2026-12-14'};
    var n=gpOpCriarItens(o,[{quem:'lidera',t:'Revisar as fichas',p:'2026-12-15'},{quem:'cliente',t:'Enviar as notas',p:''},{quem:'cliente',t:'Contar o estoque',p:'2027-01-30'}],reu);
    n+=gpOpCriarItens(o,[{quem:'cliente',t:'Mandar o cardápio',p:''}],reu);
    var ts=gpTarefasOp(o);delete ADMIN_CRM[o.id];
    return {n:n,ts:ts.map(function(t){return {quem:t.quem,prazo:t.prazo,ordem:gpOpPrazo(t),subs:t.subs.map(function(s){return s.prazo;})};})};
  })()`);
  assert.equal(r.n, 4);
  const cli = r.ts.find((t) => t.quem === 'cliente'), nos = r.ts.find((t) => t.quem === 'lidera');
  assert.equal(r.ts.length, 2, 'editar a reunião acrescenta na mesma demanda');
  assert.deepEqual(cli, { quem: 'cliente', prazo: '2026-12-21', ordem: '2026-12-21', subs: ['2026-12-21', '2026-12-21', '2026-12-21'] });
  assert.deepEqual(nos, { quem: 'lidera', prazo: '2026-12-24', ordem: '2026-12-24', subs: ['2026-12-24'] });
  assert.ok(cli.ordem < nos.ordem, 'na lista de Tarefas o cliente vem antes da Nossa');
});
