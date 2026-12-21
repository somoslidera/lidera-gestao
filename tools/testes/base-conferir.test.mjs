// Salvar parcial, preparação (#475, #86). (1) Depois de uma mescla em que os dois aparelhos incluíram registros, a
// gravação seguinte é um remendo pequeno, não a lista inteira ('set'). (2) A medida diz por que uma lista caiu em 'set'.
// (3) A conferência diária da base (modo sombra): compara CLOUD_BASE com a nuvem relida só quando a versão é a mesma,
// anota o resultado na medida do dia e nunca grava.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);

test('mescla com inclusões dos dois lados: a gravação seguinte remenda a lista, sem mandá-la inteira', () => {
  const r = J(`(function(){
    const base={estoqueMov:[{id:'a',q:1},{id:'b',q:2}]};
    const meu={estoqueMov:[{id:'a',q:1},{id:'b',q:2},{id:'m1',q:3}]};
    const dele={estoqueMov:[{id:'a',q:1},{id:'b',q:2},{id:'d1',q:4}]};
    const mesclado=merge3(base,meu,dele);           // vai para a nuvem; a base do app passa a ser a versão dele
    const p=diferenca(dele,mesclado);
    return {ordem:mesclado.estoqueMov.map(x=>x.id),p,volta:_igualDado(difAplicar(dele,p),mesclado)};})()`);
  assert.deepEqual(r.ordem, ['a', 'b', 'd1', 'm1']);
  assert.equal(r.p.k.estoqueMov.t, 'arr');
  assert.deepEqual(r.p.k.estoqueMov.put.map(x => x.id), ['m1']);
  assert.equal(r.volta, true);
});

test('motivo do set: ordem, id repetido, sem id, vazia', () => {
  assert.equal(J(`_difArrMotivo([{id:1},{id:2}],[{id:2},{id:1}])`), 'ordem');
  assert.equal(J(`_difArrMotivo([{id:1},{id:2}],[{id:1},{id:3},{id:2}])`), 'ordem');
  assert.equal(J(`_difArrMotivo([{id:1}],[{id:1},{id:1}])`), 'id-repetido');
  assert.equal(J(`_difArrMotivo([{id:1}],[{id:1},{x:2}])`), 'sem-id');
  assert.equal(J(`_difArrMotivo([{id:1}],[])`), 'vazia');
});

test('medida: lista grande em set anota o motivo por chave', () => {
  a.avaliar(`ORG={id:'org-mot'};localStorage.removeItem(difMedChave());`);
  a.ctx.performance = { now: () => 0 };
  a.avaliar(`(function(){const big=[];for(let i=0;i<2000;i++)big.push({id:'e'+i,txt:'movimentação de teste '+i});
    const atual=big.slice(1).concat([big[0]]);difMedir({estoqueMov:big},{estoqueMov:atual});})()`);
  const m = J('JSON.parse(localStorage.getItem(difMedChave()))');
  assert.equal(m.setGrande.estoqueMov, 1);
  assert.equal(m.setMotivo['estoqueMov:ordem'], 1);
});

// conferência da base: ambiente simulado (aba visível, nada em voo)
const docOrig = a.ctx.document;
function prepara(base, ts) {
  a.ctx.document = { visibilityState: 'visible' };              // o DOM falso do harness não diz 'visible'
  a.avaliar(`ORG={id:'org-conf'};localStorage.removeItem(difMedChave());CLOUD=true;_CLOUD_VOO=false;
    CLOUD_TS=${JSON.stringify(ts)};CLOUD_BASE=${JSON.stringify(base)};var __lidos=0;`);
}
const med = () => J('JSON.parse(localStorage.getItem(difMedChave())).base');
const ler = (ts, dados) => `(id=>{__lidos++;return Promise.resolve({data:{atualizado_em:${JSON.stringify(ts)},dados:${JSON.stringify(dados)}},error:null});})`;

test('conferência da base: igual à nuvem (com as chaves reordenadas pelo jsonb) conta ok', async () => {
  prepara({b: 1, a: [{ id: 1, x: 2 }]}, 'T1');
  await a.avaliar(`baseConferir(${ler('T1', { a: [{ x: 2, id: 1 }], b: 1 })})`);
  assert.deepEqual({ n: med().n, ok: med().ok, dif: med().dif }, { n: 1, ok: 1, dif: 0 });
});

test('conferência da base: diferente da nuvem na mesma versão conta dif e diz as chaves', async () => {
  prepara({ a: 1, b: 2 }, 'T1');
  await a.avaliar(`baseConferir(${ler('T1', { a: 1, b: 3 })})`);
  assert.equal(med().dif, 1);
  assert.deepEqual(med().chaves, ['b']);
});

test('conferência da base: versão mudou no meio não compara (mudou) e tenta de novo, até 3 vezes no dia', async () => {
  prepara({ a: 1 }, 'T1');
  await a.avaliar(`baseConferir(${ler('T2', { a: 9 })})`);
  assert.deepEqual({ n: med().n, mudou: med().mudou, dif: med().dif }, { n: 0, mudou: 1, dif: 0 });
  // agendar não roda quando já comparou ou desistiu; aqui só confere a regra das tentativas
  a.avaliar(`(function(){const m=JSON.parse(localStorage.getItem(difMedChave()));m.base.tent=3;localStorage.setItem(difMedChave(),JSON.stringify(m));})();window._baseConfT=null;`);
  a.avaliar('baseConferirAgendar()');
  assert.equal(J('window._baseConfT'), null);
});

test('conferência da base: erro de leitura só anota erro, nada quebra', async () => {
  prepara({ a: 1 }, 'T1');
  await a.avaliar(`baseConferir(()=>Promise.reject(new Error('Failed to fetch')))`);
  assert.equal(med().erro, 1);
});

test('conferência da base: sem base (sessão nova) ou com gravação em voo não lê', async () => {
  prepara({ a: 1 }, 'T1');
  a.avaliar('CLOUD_BASE=null;');
  await a.avaliar(`baseConferir(${ler('T1', { a: 1 })})`);
  a.avaliar(`CLOUD_BASE={a:1};_CLOUD_VOO=true;`);
  await a.avaliar(`baseConferir(${ler('T1', { a: 1 })})`);
  assert.equal(J('__lidos'), 0);
  a.avaliar('_CLOUD_VOO=false;CLOUD=false;');
  a.ctx.document = docOrig;
});

test('a medida com só a conferência (sem gravação no dia) também vai no dia seguinte, uma vez', () => {
  a.avaliar(`ORG={id:'org-dia'};var __reg=[];var __errOrig=errRegistrar;errRegistrar=function(m,o,p){__reg.push({o,p:JSON.parse(p)});};
    localStorage.setItem(difMedChave(),JSON.stringify({dia:'2026-12-07',n:0,base:{n:1,ok:1,dif:0,mudou:0,erro:0,tent:1},setGrande:{},ult:[]}));`);
  a.avaliar(`difMedDia('2026-12-08');difMedDia('2026-12-08');`);
  const reg = J('__reg');
  assert.equal(reg.length, 1);
  assert.equal(reg[0].o, 'salvar-medida');
  assert.equal(reg[0].p.base.ok, 1);
  a.avaliar('errRegistrar=__errOrig;');
});
