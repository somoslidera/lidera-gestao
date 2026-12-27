// Salvar parcial, a virada (#475, #86). Com a chave ligada no aparelho, o cloudCommit manda só a diferença contra
// CLOUD_BASE pela função flow_salvar_parcial, com a impressão digital (SHA-256 do jsonbTexto) do resultado esperado.
// Em qualquer dúvida, volta ao envio inteiro de hoje. O banco é falso: faz o que a função do SQL faz (trava em
// atualizado_em, aplica o patch, confere o SHA-256) usando o difAplicar/jsonbTexto do app; a equivalência com o SQL
// de verdade é conferida por tools/testes/salvar-parcial-sql.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto, createHash } from 'node:crypto';
import { carregar } from './carregar.mjs';

const a = carregar({ globais: { TextEncoder, crypto: webcrypto } });
a.ctx.performance = { now: () => 0 };
a.ctx.__sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const J = (js) => JSON.parse(a.avaliar(`JSON.stringify((function(){return (${js});})())`));

// o Postgres devolve jsonb com as chaves reordenadas (tamanho, depois alfabética)
a.avaliar(`function jsonb(v){if(Array.isArray(v))return v.map(jsonb);if(v&&typeof v==='object'){const o={};Object.keys(v).sort((x,y)=>x.length-y.length||(x<y?-1:x>y?1:0)).forEach(k=>{o[k]=jsonb(v[k]);});return o;}return v;}`);

/** Uma linha de organizacoes. modoRpc: 'ok' (como a função), 'rede' (fetch cai), 'http' (função não existe). */
function banco(dados, { modoRpc = 'ok' } = {}) {
  a.ctx.__dados0 = JSON.stringify(dados);
  a.avaliar(`(function(){
    const srv={dados:jsonb(JSON.parse(__dados0)),ts:'t0',n:0,rpc:[],upd:0,modoRpc:${JSON.stringify(modoRpc)}};globalThis.__srv=srv;
    const sb={
      rpc(nome,args){srv.rpc.push({nome,args:JSON.parse(JSON.stringify(args))});
        if(srv.modoRpc==='rede')return Promise.reject(new TypeError('Failed to fetch'));
        if(srv.modoRpc==='502')return Promise.resolve({data:null,error:{message:'Bad Gateway'},status:502});
        if(srv.modoRpc==='http')return Promise.resolve({data:null,error:{message:'Could not find the function',code:'PGRST202'},status:404});
        if(args.p_ts!==srv.ts)return Promise.resolve({data:{r:'trava'},error:null,status:200});
        const montado=jsonb(difAplicar(_cloneDB(srv.dados),args.p_patch.p));
        if(__sha(jsonbTexto(montado))!==args.p_hash)return Promise.resolve({data:{r:'divergente'},error:null,status:200});
        srv.dados=montado;srv.ts='t'+(++srv.n);return Promise.resolve({data:{r:'ok',ts:srv.ts},error:null,status:200});},
      from(){let corpo=null,trava;const b={
        update(row){corpo=row;return b;},eq(c,v){if(c==='atualizado_em')trava=v;return b;},select(){return b;},
        maybeSingle(){
          if(corpo){srv.upd++;if(trava!==undefined&&trava!==srv.ts)return Promise.resolve({data:null,error:null,status:200});
            srv.dados=jsonb(JSON.parse(JSON.stringify(corpo.dados)));srv.ts='t'+(++srv.n);return Promise.resolve({data:{atualizado_em:srv.ts},error:null,status:200});}
          return Promise.resolve({data:{atualizado_em:srv.ts,dados:_cloneDB(srv.dados)},error:null,status:200});}};return b;}};
    // o sb do app é const (null sem banco): o cloudCommit é recriado aqui, igual, enxergando o sb falso
    globalThis.__commit=eval('('+cloudCommit.toString()+')');
    ORG={id:'org-parcial'};CLOUD=true;ADMIN_MODE=false;CLOUD_CONFLICT=false;CLOUD_TS='t0';_CLOUD_TALVEZ=[];
    CLOUD_BASE=_cloneDB(srv.dados);DB=_cloneDB(srv.dados);localStorage.removeItem(difMedChave());
  })()`);
}
const ligar = (sim = true) => a.avaliar(sim ? `localStorage.removeItem('flow_salvar_parcial')` : `localStorage.setItem('flow_salvar_parcial','0')`);
const srv = () => J('{dados:__srv.dados,ts:__srv.ts,rpc:__srv.rpc.length,upd:__srv.upd}');
const igualNuvem = () => a.avaliar('_igualDado(__srv.dados,DB)');
const medP = () => J('(JSON.parse(localStorage.getItem(difMedChave()))||{}).parcial||null');

function restaurante() {
  const mov = []; for (let i = 0; i < 400; i++) mov.push({ id: 'm' + i, insumoId: 'i' + (i % 20), q: i % 7, obs: 'movimentação de teste número ' + i });
  const insumos = {}; for (let i = 0; i < 20; i++) insumos['i' + i] = { id: 'i' + i, nome: 'Insumo ' + i, estoqueAtual: 10 + i, uni: 'kg' };
  return { estoqueMov: mov, insumos, fin: { armazens: [{ id: 'principal', nome: 'Estoque principal' }] }, cmvAlvo: 30 };
}
const lancar = (id, q) => a.avaliar(`DB.estoqueMov.push({id:'${id}',insumoId:'i1',q:${q},obs:'nova'});DB.insumos.i1.estoqueAtual+=${q};`);

test('chave desligada no aparelho (?parcial=0): manda o JSON inteiro, como hoje, e não chama a função', async () => {
  banco(restaurante()); ligar(false);
  lancar('n1', 2);
  assert.equal(await a.avaliar('__commit()'), 'saved');
  assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 0, upd: 1 });
  assert.equal(igualNuvem(), true);
});

test('ligada: manda só a diferença, a nuvem fica igual ao aparelho e a base/versão avançam', async () => {
  banco(restaurante()); ligar();
  lancar('n1', 2);
  assert.equal(await a.avaliar('__commit()'), 'saved');
  const s = srv();
  assert.deepEqual({ rpc: s.rpc, upd: s.upd }, { rpc: 1, upd: 0 });
  assert.equal(igualNuvem(), true);
  assert.equal(a.avaliar('CLOUD_TS'), s.ts);
  assert.equal(a.avaliar('_igualDado(CLOUD_BASE,DB)'), true);
  const args = J('__srv.rpc[0].args');
  assert.equal(args.p_org, 'org-parcial'); assert.equal(args.p_ts, 't0'); assert.equal(args.p_patch.v, '1');
  assert.match(args.p_hash, /^[0-9a-f]{64}$/);
  assert.ok(JSON.stringify(args.p_patch).length * 20 < JSON.stringify(s.dados).length, 'o patch é bem menor que o inteiro');
  // a gravação seguinte parte da base nova (versão t1) e também vai em remendo
  lancar('n2', 3);
  assert.equal(await a.avaliar('__commit()'), 'saved');
  assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 2, upd: 0 });
  assert.equal(J('__srv.rpc[1].args.p_ts'), 't1');
  assert.equal(igualNuvem(), true);
  const m = medP(); assert.equal(m.ok, 2); assert.equal(m.n, 2);
});

test('trava: outra gravação entrou no meio → relê, mescla pela merge3 e remenda sobre a versão nova', async () => {
  banco(restaurante()); ligar();
  a.avaliar(`__srv.dados.estoqueMov.push({id:'outro',insumoId:'i3',q:5,obs:'de outro aparelho'});__srv.dados=jsonb(__srv.dados);__srv.ts='t9';`);
  lancar('meu', 1);
  assert.equal(await a.avaliar('__commit()'), 'saved');
  const s = srv();
  assert.deepEqual({ rpc: s.rpc, upd: s.upd }, { rpc: 2, upd: 0 }, '1ª chamada trava, 2ª grava em remendo');
  const ids = s.dados.estoqueMov.map((x) => x.id);
  assert.deepEqual(ids.slice(-2), ['outro', 'meu'], 'os dois lançamentos ficam, na ordem da nuvem e depois o meu');
  assert.equal(igualNuvem(), true);
  assert.equal(medP().trava, 1);
});

test('divergente: base do aparelho diferente da nuvem na mesma versão → nada gravado pelo remendo, vai o JSON inteiro', async () => {
  banco(restaurante()); ligar();
  // a base do aparelho não é a da nuvem: ele acha que a nuvem já tem 'fantasma' (o que a conferência da base pega).
  // O patch não leva 'fantasma', o banco monta sem ela, a impressão não bate e o remendo não grava nada.
  a.avaliar(`CLOUD_BASE.fantasma={id:'f',v:1};DB.fantasma={id:'f',v:1};`);
  lancar('n1', 2);
  assert.equal(await a.avaliar('__commit()'), 'saved');
  const s = srv();
  assert.deepEqual({ rpc: s.rpc, upd: s.upd }, { rpc: 1, upd: 1 }, 'remendo recusado, depois o inteiro');
  assert.equal(igualNuvem(), true);
  assert.deepEqual(s.dados.fantasma, { id: 'f', v: 1 }, 'o inteiro leva o que o remendo teria perdido');
  assert.equal(medP().div, 1);
});

test('volta ao inteiro: sem base, sem versão ou sem crypto.subtle', async () => {
  for (const [nome, prep] of [
    ['sem base', 'CLOUD_BASE=null;'],
    ['sem versão', 'CLOUD_TS=null;'],
  ]) {
    banco(restaurante()); ligar(); a.avaliar(prep); lancar('n1', 2);
    assert.equal(await a.avaliar('__commit()'), 'saved', nome);
    assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 0, upd: 1 }, nome);
    assert.equal(igualNuvem(), true, nome);
  }
  const cr = a.ctx.crypto; delete a.ctx.crypto;
  try {
    banco(restaurante()); ligar(); lancar('n1', 2);
    assert.equal(await a.avaliar('__commit()'), 'saved');
    assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 0, upd: 1 }, 'sem crypto.subtle');
  } finally { a.ctx.crypto = cr; }
});

test('rede caiu e o envio NÃO chegou: a nova tentativa continua em remendo, nunca o JSON inteiro', async () => {
  banco(restaurante(), { modoRpc: 'rede' }); ligar(); lancar('n1', 2);
  assert.equal(await a.avaliar('__commit()'), 'error');
  lancar('n2', 3);
  assert.equal(await a.avaliar('__commit()'), 'error', 'segunda queda seguida');
  a.avaliar(`__srv.modoRpc='ok'`);
  assert.equal(await a.avaliar('__commit()'), 'saved');
  assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 3, upd: 0 });
  assert.equal(igualNuvem(), true);
  assert.equal(a.avaliar('_CLOUD_TALVEZ.length'), 0);
  assert.equal(srv().dados.insumos.i1.estoqueAtual, 16, '11 + 2 + 3');
});

test('rede caiu mas o envio CHEGOU: a trava reconhece o meu envio e o saldo não soma duas vezes', async () => {
  banco(restaurante()); ligar(); lancar('n1', 2);
  // o banco grava, a resposta se perde
  a.avaliar(`(function(){const c=_cloneDB(DB);__srv.dados=jsonb(c);__srv.ts='t1';__srv.n=1;talvezAnotar(c);})()`);
  lancar('n2', 3);
  assert.equal(await a.avaliar('__commit()'), 'saved');
  const s = srv();
  assert.deepEqual({ rpc: s.rpc, upd: s.upd }, { rpc: 2, upd: 0 }, '1ª trava, 2ª grava só o que faltava');
  assert.equal(s.dados.insumos.i1.estoqueAtual, 16, '11 + 2 + 3, sem dobrar os 2');
  assert.deepEqual(s.dados.estoqueMov.slice(-2).map((x) => x.id), ['n1', 'n2']);
  assert.equal(igualNuvem(), true);
});

test('salvar sem nada mudado: remendo vazio, não o JSON inteiro', async () => {
  banco(restaurante()); ligar();
  assert.equal(await a.avaliar('__commit()'), 'saved');
  assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 1, upd: 0 });
  assert.deepEqual(J('__srv.rpc[0].args.p_patch.p'), { t: 'obj', k: {} });
  assert.equal(a.avaliar('CLOUD_TS'), srv().ts);
  assert.equal(igualNuvem(), true);
});

test('volta ao inteiro: patch maior que o JSON inteiro', async () => {
  banco({ x: [{ id: 'a', v: 1 }] }); ligar();
  a.avaliar(`DB={y:'tudo novo '.repeat(3000)};`);
  assert.equal(await a.avaliar('__commit()'), 'saved');
  assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 0, upd: 1 });
});

test('função com erro do servidor (ex.: não existe) → manda o JSON inteiro na mesma tentativa', async () => {
  banco(restaurante(), { modoRpc: 'http' }); ligar(); lancar('n1', 2);
  assert.equal(await a.avaliar('__commit()'), 'saved');
  assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 1, upd: 1 });
  assert.equal(igualNuvem(), true);
  assert.equal(medP().erro, 1);
});

test('rede caiu no remendo → erro como hoje, envio anotado como "em dúvida" (#391) e nada de envio inteiro em seguida', async () => {
  banco(restaurante(), { modoRpc: 'rede' }); ligar(); lancar('n1', 2);
  assert.equal(await a.avaliar('__commit()'), 'error');
  assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 1, upd: 0 });
  assert.equal(a.avaliar('_CLOUD_TALVEZ.length'), 1);
  assert.equal(a.avaliar('_igualDado(_CLOUD_TALVEZ[0],DB)'), true);
});

test('resposta 5xx no remendo (pode ter gravado) → erro e "em dúvida", sem envio inteiro em seguida', async () => {
  banco(restaurante(), { modoRpc: '502' }); ligar(); lancar('n1', 2);
  assert.equal(await a.avaliar('__commit()'), 'error');
  assert.deepEqual({ rpc: srv().rpc, upd: srv().upd }, { rpc: 1, upd: 0 });
  assert.equal(a.avaliar('_CLOUD_TALVEZ.length'), 1);
});

test('chave: ligada por padrão; ?parcial=0 desliga neste aparelho e ?parcial=1 volta ao padrão', () => {
  a.avaliar(`localStorage.removeItem('flow_salvar_parcial')`);
  a.ctx.location.search = ''; assert.equal(a.avaliar('parcialLigado()'), true, 'sem marca = ligado');
  a.ctx.location.search = '?x=2&parcial=0'; assert.equal(a.avaliar('parcialLigado()'), false);
  a.ctx.location.search = ''; assert.equal(a.avaliar('parcialLigado()'), false, 'fica desligado depois');
  a.ctx.location.search = '?parcial=1'; assert.equal(a.avaliar('parcialLigado()'), true);
  a.ctx.location.search = ''; assert.equal(a.avaliar('parcialLigado()'), true, 'volta ao padrão');
  a.avaliar(`localStorage.setItem('flow_salvar_parcial','1')`);
  assert.equal(a.avaliar('parcialLigado()'), true, "marca '1' antiga (piloto) continua ligada");
});
