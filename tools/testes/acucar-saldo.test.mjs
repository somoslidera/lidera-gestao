// Investigação do açúcar cristal (cliente piloto, dez/2026): saldo de armazém secundário, cópia do aparelho,
// armazém padrão do Ajuste/Contagem, trava da embalagem (#361) e duas falhas do salvamento achadas no caminho.
// Testes de CARACTERIZAÇÃO: os marcados com "BUG" travam o comportamento de hoje (errado); os do salvamento conferem a correção de 14/12.
// Não tocam banco: o Supabase é um objeto falso com as respostas controladas pelo teste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
a.ctx.performance = { now: () => 0 };

// ---- cenário: um produto com saldo em 4 armazéns, como o açúcar em 07/12 (principal 36, bar 20, cozinha 6, produção 4)
const ID = a.avaliar('Object.values(DB.insumos).find(i=>i.tipo!=="preparado"&&i.uni==="kg").id');
function cenario() {
  a.avaliar(`(function(){
    DB.fin.armazens=[{id:'principal',nome:'Estoque principal'},{id:'bar',nome:'Bar'},{id:'cozinha',nome:'Cozinha'},{id:'producao',nome:'Produção'}];
    const i=DB.insumos['${ID}'];i.estoquePor={principal:36,bar:20,cozinha:6,producao:4};i.estoqueAtual=66;
    DB.estoqueMov=(DB.estoqueMov||[]).filter(m=>m.insumoId!=='${ID}');
    DB=jsonb(DB);
  })()`);
}
// o Postgres devolve jsonb com as chaves reordenadas (tamanho, depois alfabética): objeto criado no app volta em outra ordem
a.avaliar(`function jsonb(v){if(Array.isArray(v))return v.map(jsonb);if(v&&typeof v==='object'){const o={};Object.keys(v).sort((x,y)=>x.length-y.length||(x<y?-1:x>y?1:0)).forEach(k=>{o[k]=jsonb(v[k]);});return o;}return v;}`);
const por = (de) => J(`(${de}).insumos['${ID}'].estoquePor`);
const movs = (de) => J(`((${de}).estoqueMov||[]).filter(m=>m.insumoId==='${ID}').map(m=>({arm:m.arm,q:m.q}))`);
const zerar = (arm) => a.avaliar(`(function(){const i=DB.insumos['${ID}'];estMov('ajuste','${ID}',0,{delta:-estSaldoArm(i,'${arm}'),arm:'${arm}',origem:'manual',motivo:'Ajuste manual'});})()`);

// =====================================================================================================================
// (a) 07/12 19:16: "Restaurar" antigo (DB=bkp.dados, antes do #272) x "Juntar com a nuvem" (bkpJuntar, hoje)
// =====================================================================================================================
test('(a) restaurar antigo (DB=bkp.dados) desfaz a zeragem dos secundários que já estava na nuvem; bkpJuntar preserva', () => {
  cenario();
  a.avaliar(`var __base=_cloneDB(DB);`);
  // a nuvem recebeu a zeragem dos 3 secundários (deste ou de outro aparelho) DEPOIS da versão de onde a cópia partiu
  zerar('bar'); zerar('cozinha'); zerar('producao');
  a.avaliar(`var __nuvem=jsonb(_cloneDB(DB));DB=_cloneDB(__base);`);
  // a cópia do aparelho: a base + uma coisa qualquer que não chegou à nuvem (aqui, a meta de CMV)
  a.avaliar(`DB.cmvAlvo=31;var __bkp={v:2,dados:_cloneDB(DB),ts:1,baseTs:'t0',base:_cloneDB(__base)};`);

  // antes do #272: restaurarBackup fazia DB=bkp.dados e gravava por cima
  a.avaliar(`var __antigo=_cloneDB(__bkp.dados);`);
  assert.deepEqual(por('__antigo'), { principal: 36, bar: 20, cozinha: 6, producao: 4 }, 'o restaurar antigo traz os secundários de volta');
  assert.equal(movs('__antigo').length, 0, 'e apaga os 3 movimentos de ajuste: a volta não deixa rastro nas Movimentações');

  // hoje: junta pela merge3 a partir da base guardada
  a.avaliar(`var __j=bkpJuntar(__bkp,__nuvem,'t1');`);
  assert.equal(a.avaliar('__j.modo'), 'juntar');
  assert.deepEqual(por('__j.dados'), { principal: 36 }, 'bkpJuntar mantém os secundários zerados');
  assert.equal(movs('__j.dados').length, 3, 'e mantém os 3 movimentos');
  assert.equal(a.avaliar('__j.dados.cmvAlvo'), 31, 'e traz o que só estava no aparelho');

  // cópia sem a base (aparelho sem espaço, ou cópia de antes do #272) com a nuvem já mudada: não junta, só descarta
  a.avaliar(`var __semBase={v:2,dados:_cloneDB(__bkp.dados),ts:1,baseTs:'t0'};`);
  assert.equal(a.avaliar(`bkpJuntar(__semBase,__nuvem,'t1').modo`), 'sem_base');
});

test('(a2) cópia do aparelho COM a zeragem pendente: bkpJuntar leva a zeragem para a nuvem', () => {
  cenario();
  a.avaliar(`var __base=_cloneDB(DB);`);
  zerar('bar'); zerar('cozinha'); zerar('producao');
  a.avaliar(`var __bkp={v:2,dados:_cloneDB(DB),ts:1,baseTs:'t0',base:_cloneDB(__base)};var __nuvem=_cloneDB(__base);__nuvem.cmvAlvo=29;var __j=bkpJuntar(__bkp,jsonb(__nuvem),'t1');`);
  assert.deepEqual(por('__j.dados'), { principal: 36 });
  assert.equal(movs('__j.dados').length, 3);
  assert.equal(a.avaliar('__j.dados.cmvAlvo'), 29);
});

// =====================================================================================================================
// (b) H2: armazém padrão do Ajuste e da Contagem
// =====================================================================================================================
test('(b) #352 corrigido: Ajuste não tem armazém padrão com mais de um; zerar o principal não mexe nos secundários', () => {
  cenario();
  assert.equal(a.avaliar(`estMovArmDef('ajuste',DB.insumos['${ID}'])`), '', 'com vários armazéns a pessoa escolhe');
  assert.equal(a.avaliar(`(function(){const f=DB.fin.armazens;DB.fin.armazens=[f[0]];const r=estMovArmDef('ajuste',DB.insumos['${ID}']);DB.fin.armazens=f;return r;})()`), 'principal', 'com um só, como antes');
  zerar('principal');
  assert.deepEqual(por('DB'), { principal: 0, bar: 20, cozinha: 6, producao: 4 });
  assert.equal(a.avaliar(`DB.insumos['${ID}'].estoqueAtual`), 30, 'o total continua 30 = 20+6+4');
  const m = J(`DB.estoqueMov.filter(m=>m.insumoId==='${ID}').map(m=>({arm:m.arm,q:m.q,saldo:m.saldo,saldoArm:m.saldoArm}))`);
  assert.deepEqual(m, [{ arm: 'principal', q: -36, saldo: 30, saldoArm: 0 }], 'assinatura no livro: saldo − saldoArm = 30');
});

test('(b) #352 corrigido: Contagem física abre sem armazém para o dono; no armazém secundário, contar 0 zera e apaga a chave', () => {
  cenario();
  a.avaliar(`estContDraft=null;MEMBRO_PERMS=null;estContagemNova();`);
  assert.equal(a.avaliar('estContDraft.arm'), '');
  for (const arm of ['bar', 'cozinha', 'producao']) {
    a.avaliar(`estContDraft={filtro:estContFiltro,data:hojeISO(),arm:'${arm}',vals:{'${ID}':'0'},obs:'',fora:true};estContagemSalvar('manter');`);
  }
  assert.deepEqual(por('DB'), { principal: 36 });
  assert.deepEqual(movs('DB'), [{ arm: 'bar', q: -20 }, { arm: 'cozinha', q: -6 }, { arm: 'producao', q: -4 }]);
  // apagar a contagem devolve o saldo E tira o movimento (estReverter): "voltou sem movimento novo" por ação de usuário
  a.avaliar(`(function(){const c=DB.contagens.filter(c=>c.arm==='bar').pop();estReverter('contagem',c.id);})()`);
  assert.equal(por('DB').bar, 20);
  assert.equal(movs('DB').filter((m) => m.arm === 'bar').length, 0);
});

// =====================================================================================================================
// (c) #361: embalagem lembrada que multiplica demais (10 kg a R$ 35 lançados como 10 fardos de 10 kg)
// =====================================================================================================================
function linhaAcucar(cmp) {
  a.avaliar(`(function(){DB.insumos.__ac={id:'__ac',nome:'AÇÚCAR CRISTAL',tipo:'pronto',uni:'kg',qtd:10,preco:36.7,cmp:${cmp},embNome:'fardo',embQtd:10,grupo:'CMV',sub:'Mercearia',cat:'Mercearia',estoqueAtual:4,estoquePor:{principal:4}};
    lmTipoNota='compra';globalThis.__r=Object.assign(lmBlank(),{grupo:'CMV',sub:'Mercearia',desc:'ACUCAR CRISTAL',qtd:10,vun:3.5,vunStr:'3,50',uni:'un',insumoId:'__ac',fornecedor:'Fornecedor'});})()`);
  return J(`(function(){const i=DB.insumos.__ac;const f=lmCustoEmbFora(__r,i);return {qi:lmQtdNaUnidade(__r,i),total:lmTotalLinha(__r),fora:f?{cEmb:f.cEmb,ref:f.ref}:null};})()`);
}
test('(c) #361 barra o caso quando o custo médio ainda é o normal (R$ 3,67/kg)', () => {
  const r = linhaAcucar(3.67);
  assert.equal(r.qi, 100, 'a embalagem lembrada multiplica: 10 un viram 100 kg');
  assert.ok(r.fora, 'avisa na linha e pede confirmação ao lançar');
  assert.equal(Math.round(r.fora.cEmb * 100), 35);
});
test('(c) #361 corrigido: barra mesmo com o custo médio já contaminado (referência = última compra / entradas)', () => {
  // estoque 4 kg a 3,67 + entrada errada de 100 kg a 0,35 (episódio de 05/12) → custo médio ≈ 0,48
  const cmp = (4 * 3.67 + 100 * 0.35) / 104;
  const r = linhaAcucar(+cmp.toFixed(4));
  assert.equal(r.qi, 100);
  assert.ok(r.fora, 'o preço da última compra (R$ 36,70 o fardo de 10 kg = 3,67/kg) ainda acusa');
  assert.equal(Math.round(r.fora.ref * 100), 367);
});
test('(c) #361 corrigido: o importador de XML/PDF (nfeAplicar) passa pela mesma trava', () => {
  const src = a.avaliar('nfeAplicar.toString()');
  assert.match(src, /custoEmbSuspeito\(/, 'o importador consulta a trava');
  assert.match(a.avaliar('lmCustoEmbFora.toString()'), /custoEmbSuspeito\(/, 'e a janela de lançamento usa a mesma regra');
  // a regra pura: 10 un a R$ 3,50 que viram 100 kg
  const cf = J(`(function(){const i=DB.insumos.__ac;i.cmp=0.48;return custoEmbSuspeito(i,10,100,35);})()`);
  assert.ok(cf && cf.cEmb < 0.36);
  assert.equal(J(`custoEmbSuspeito(DB.insumos.__ac,10,10,35)`), null, 'sem a embalagem multiplicar, não acusa');
});
test('(c) referência: mediana das últimas entradas do livro entra quando custo médio e preço estão errados', () => {
  a.avaliar(`(function(){const i=DB.insumos.__ac;i.cmp=0.48;i.preco=3.5;i.qtd=10;
    DB.estoqueMov=(DB.estoqueMov||[]).filter(m=>m.insumoId!=='__ac').concat([3.6,3.7,3.65].map((c,k)=>({id:'e'+k,insumoId:'__ac',tipo:'entrada',custo:c,q:5})));})()`);
  assert.ok(J(`custoEmbSuspeito(DB.insumos.__ac,10,100,35)`), 'mediana 3,65 acusa');
});

// =====================================================================================================================
// Salvamento: duas falhas achadas lendo cloudCommit (não são a causa do açúcar segundo o histórico, mas perdem/dobram ajuste)
// =====================================================================================================================
// Supabase falso: uma linha de organizacoes com trava em atualizado_em. Cada chamada fica pendente até o teste entregar.
function banco() {
  a.avaliar(`(function(){
    const srv={dados:jsonb(_cloneDB(DB)),ts:'t0',n:0},fila=[];globalThis.__srv=srv;globalThis.__fila=fila;
    const sb={from(){let corpo=null,trava;const b={
      update(row){corpo=row;return b;},eq(c,v){if(c==='atualizado_em')trava=v;return b;},select(){return b;},single(){return b.maybeSingle();},
      insert(){return Promise.resolve({error:null});},
      maybeSingle(){const snap=corpo?JSON.stringify(corpo.dados):null;   // o corpo é montado na hora do envio, como no postgrest-js
        return new Promise((ok,erro)=>{fila.push({grava:!!snap,
          chega(){ if(snap){ if(trava!==undefined&&trava!==srv.ts)return {data:null,error:null,status:200};
                             srv.dados=jsonb(JSON.parse(snap));srv.ts='t'+(++srv.n);return {data:{atualizado_em:srv.ts},error:null,status:200}; }
                   return {data:{atualizado_em:srv.ts,dados:_cloneDB(srv.dados)},error:null,status:200}; },
          ok,erro});});}};return b;}};
    // o sb do app é const (null sem banco): as duas funções do salvamento são recriadas aqui, iguais, enxergando o sb falso
    globalThis.__flush=eval('('+cloudCommit.toString()+');('+cloudFlush.toString().replace('cloudCommit()','__commit()')+')');
    var __commit=eval('('+cloudCommit.toString()+')');
    ORG={id:'org-teste'};CLOUD=true;ADMIN_MODE=false;CLOUD_CONFLICT=false;CLOUD_TS='t0';CLOUD_BASE=_cloneDB(srv.dados);DB=_cloneDB(srv.dados);SAVE_STATE='saved';
  })()`);
}
const tick = () => new Promise((r) => setImmediate(r));
/** entrega a chamada n da fila: o servidor processa e a resposta volta (ou se perde, com 'perdida') */
async function entrega(n, perdida) {
  a.avaliar(`(function(){const p=__fila[${n}];const r=p.chega();${perdida ? `p.erro(new TypeError('Failed to fetch'))` : 'p.ok(r)'};})()`);
  await tick(); await tick();
}
const fila = () => a.avaliar('__fila.length');

test('salvamento 1 (corrigido): gravação que CHEGOU mas a resposta se perdeu ("Failed to fetch") não dobra o ajuste na nova tentativa', async () => {
  cenario(); banco();
  zerar('bar');                                  // bar 20 → 0, um movimento de −20
  const f1 = a.avaliar('__flush()'); await tick();
  await entrega(0, 'perdida'); await f1;         // o servidor gravou; o aparelho recebeu "Failed to fetch"
  assert.equal(a.avaliar('SAVE_STATE'), 'error');
  assert.equal(por('__srv.dados').bar, undefined, 'na nuvem o bar já está zerado');
  const f2 = a.avaliar('__flush()'); await tick();   // nova tentativa (scheduleRetry)
  await entrega(1);                              // trava velha → 0 linhas
  await entrega(2); await f2;                    // relê: a nuvem já é igual ao meu DB → salvo, sem mesclar
  assert.equal(fila(), 3, 'nenhuma gravação a mais');
  assert.equal(a.avaliar('SAVE_STATE'), 'saved');
  assert.deepEqual(por('__srv.dados'), { principal: 36, cozinha: 6, producao: 4 }, 'bar zerado uma vez só (antes: −20)');
  assert.equal(movs('__srv.dados').length, 1);
});

test('salvamento 1c: resposta perdida e EU mudei outra coisa depois → reconhece a própria gravação e manda só o resto', async () => {
  cenario(); banco();
  zerar('bar');
  const f1 = a.avaliar('__flush()'); await tick();
  await entrega(0, 'perdida'); await f1;
  zerar('cozinha');
  const f2 = a.avaliar('__flush()'); await tick();
  await entrega(1); await entrega(2); await entrega(3); await f2;
  assert.equal(a.avaliar('SAVE_STATE'), 'saved');
  assert.deepEqual(por('__srv.dados'), { principal: 36, producao: 4 }, 'bar e cozinha zerados uma vez cada');
  assert.equal(movs('__srv.dados').length, 2);
});

test('salvamento 1b: resposta perdida e outra pessoa gravou no meio → mescla normal (a nuvem não é a minha cópia)', async () => {
  cenario(); banco();
  zerar('bar');
  const f1 = a.avaliar('__flush()'); await tick();
  await entrega(0, 'perdida'); await f1;
  a.avaliar(`(function(){__srv.dados=jsonb(Object.assign(_cloneDB(__srv.dados),{cmvAlvo:27}));__srv.ts='tX';})()`);
  const f2 = a.avaliar('__flush()'); await tick();
  await entrega(1); await entrega(2); await entrega(3); await f2;
  assert.equal(a.avaliar('SAVE_STATE'), 'saved');
  assert.equal(a.avaliar('__srv.dados.cmvAlvo'), 27, 'a mudança da outra pessoa fica');
});

test('salvamento 2 (corrigido): ajuste feito com a gravação anterior em voo não é desfeito', async () => {
  cenario(); banco();
  zerar('bar');
  const f1 = a.avaliar('__flush()'); await tick();   // gravação 1 em voo (2,8 MB: segundos a minutos)
  zerar('cozinha'); zerar('producao');                  // a pessoa segue zerando os outros armazéns
  const f2 = a.avaliar('__flush()'); await tick();   // 800 ms depois pede outra gravação
  assert.equal(fila(), 1, 'não sai uma segunda gravação com a mesma trava enquanto a primeira está em voo');
  await f2;
  await entrega(0);                              // a 1 grava; a base vira o que foi ENVIADO
  assert.deepEqual(por('CLOUD_BASE'), { principal: 36, cozinha: 6, producao: 4 });
  assert.equal(fila(), 2, 'e a mesma rotina manda o resto logo em seguida');
  await entrega(1); await f1;
  assert.equal(a.avaliar('SAVE_STATE'), 'saved');
  assert.deepEqual(por('DB'), { principal: 36 });
  assert.deepEqual(por('__srv.dados'), { principal: 36 });
  assert.equal(movs('__srv.dados').length, 3, 'os 3 ajustes ficam no livro');
});

test('salvamento 3: mudança salva (save → pushCloud) durante o voo também é regravada, sem novo pedido de gravação', async () => {
  cenario(); banco();
  zerar('bar');
  const f1 = a.avaliar('__flush()'); await tick();
  zerar('cozinha'); a.avaliar('pushCloud()');   // sem banco real o pushCloud só conta a mudança
  await entrega(0);
  assert.equal(fila(), 2);
  await entrega(1); await f1;
  assert.deepEqual(por('__srv.dados'), { principal: 36, producao: 4 });
  assert.equal(a.avaliar('SAVE_STATE'), 'saved');
});

// =====================================================================================================================
// #391: a gravação que CHEGOU com a resposta perdida ainda dobrava o ajuste em dois casos que o #367 não cobria
// =====================================================================================================================
// "recarregar" = o que o app tem na memória depois de abrir de novo: a nuvem lida agora e nada do envio em dúvida
const recarregar = () => a.avaliar(`(function(){DB=_cloneDB(__srv.dados);CLOUD_BASE=_cloneDB(__srv.dados);CLOUD_TS=__srv.ts;
  _CLOUD_TALVEZ=Array.isArray(_CLOUD_TALVEZ)?[]:null;SAVE_STATE='saved';})()`);

test('#391 caso 1: gravação chegou, resposta perdida e a página recarregou antes da nova tentativa → Juntar não dobra', async () => {
  cenario(); banco(); a.avaliar('bkpLimpar()');
  zerar('bar'); a.avaliar('bkpGravar()');           // save(): a cópia do aparelho com a base de onde partiu
  const f1 = a.avaliar('__flush()'); await tick();
  await entrega(0, 'perdida'); await f1;              // o servidor gravou; o aparelho recebeu "Failed to fetch"
  assert.equal(por('__srv.dados').bar, undefined, 'na nuvem o bar já está zerado');
  recarregar();                                       // iPhone matou a aba: a memória se perdeu, a cópia ficou
  const av = await a.avaliar(`(async()=>bkpAvaliar(await bkpLer(),CLOUD_BASE,CLOUD_TS).modo)()`);
  await a.avaliar(`(async()=>{globalThis.__j=bkpJuntar(await bkpLer(),_cloneDB(__srv.dados),__srv.ts);})()`);
  assert.equal(por('__j.dados').bar, undefined, 'bar zerado uma vez só (antes: −20, o ajuste somado de novo)');
  assert.equal(movs('__j.dados').length, 1);
  assert.equal(av, 'vazio', 'a cópia é a própria gravação que chegou: some sem perguntar');
});

test('#391 caso 1b: depois da gravação que chegou, outra mudança ficou só no aparelho → Juntar leva só ela', async () => {
  cenario(); banco(); a.avaliar('bkpLimpar()');
  zerar('bar'); a.avaliar('bkpGravar()');
  const f1 = a.avaliar('__flush()'); await tick();
  await entrega(0, 'perdida'); await f1;
  zerar('cozinha'); a.avaliar('bkpGravar()');        // a pessoa seguiu trabalhando sem rede
  recarregar();
  await a.avaliar(`(async()=>{globalThis.__j=bkpJuntar(await bkpLer(),_cloneDB(__srv.dados),__srv.ts);})()`);
  assert.equal(a.avaliar('__j.modo'), 'juntar');
  assert.deepEqual(por('__j.dados'), { principal: 36, producao: 4 }, 'bar e cozinha zerados uma vez cada');
  assert.equal(movs('__j.dados').length, 2);
});

test('#391 caso 2: duas falhas seguidas com uma edição no meio, a primeira tendo chegado → não dobra', async () => {
  cenario(); banco(); a.avaliar('bkpLimpar()');
  zerar('bar');
  const f1 = a.avaliar('__flush()'); await tick();
  await entrega(0, 'perdida'); await f1;              // envio 1 chegou, resposta perdida
  zerar('cozinha');
  const f2 = a.avaliar('__flush()'); await tick();
  await entrega(1, 'perdida'); await f2;              // envio 2 com a trava velha (não grava) e também sem resposta
  const f3 = a.avaliar('__flush()'); await tick();
  await entrega(2); await entrega(3); await entrega(4); await f3;
  assert.equal(a.avaliar('SAVE_STATE'), 'saved');
  assert.deepEqual(por('__srv.dados'), { principal: 36, producao: 4 }, 'bar e cozinha zerados uma vez cada (antes: bar −20)');
  assert.equal(movs('__srv.dados').length, 2);
});
