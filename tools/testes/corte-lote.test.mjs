// Conciliação → Corte em lote (#428): prévia sem gravar, baixa das contas vencidas no vencimento, extrato pendente até a data
// vira ignorado (lotes de 100), saldo inicial com a data do corte, DRE igual, desfazer só do que o corte fez e só para administrador.
// Não toca banco: a Edge Function banco-sync é um objeto falso que guarda o que foi gravado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, `(function(){var __v=(${js});return __v===undefined?null:__v;})()`);
a.ctx.performance = { now: () => 0 };
a.avaliar(`
  var __cham=[],__srv=[],__falhaNa=0;   // __falhaNa: a n-ésima chamada conciliar responde erro (0 = nunca)
  save=function(){};
  chamarFn=async function(n,b){__cham.push({acao:b.acao,n:(b.itens||b.ids||[]).length});
    if(b.acao==='listar')return {status:200,data:{ok:true,conexoes:concState.dados.conexoes,transacoes:__srv.filter(function(t){return t.data>=b.de&&t.data<=b.ate;}).map(function(t){return Object.assign({},t);})}};
    if(b.acao==='conciliar'){var nc=__cham.filter(function(c){return c.acao==='conciliar';}).length;if(__falhaNa&&nc>=__falhaNa)return {status:500,data:{ok:false,erro:'rede'}};
      (b.itens||[]).forEach(function(it){var t=__srv.find(function(x){return x.id===it.id;});if(t){t.conc_tipo=it.conc_tipo;t.conc_ref=it.conc_ref;}});}
    if(b.acao==='desconciliar')(b.ids||[]).forEach(function(id){var t=__srv.find(function(x){return x.id===id;});if(t){t.conc_tipo=null;t.conc_ref=null;}});
    return {status:200,data:{ok:true}};};
  var G=Object.keys(DB.categorias).filter(function(g){return grupoTipo(g)!=='receita';})[0],GS=DB.categorias[G].subs[0];
  function __cenario(nLinhas){MEMBRO_PERMS=null;MEMBRO_NIVEL='';__cham=[];__falhaNa=0;
    DB.lancamentos=[];DB.baixas={};BAIXA_IX=null;DB.fin.cortes=[];DB.fin.contasReceber=[];
    DB.fin.contasBancarias=[{id:'cb1',nome:'Santander Movimento',saldo:1000}];
    var cp=[];for(var i=1;i<=20;i++){var d='2026-11-'+(i<10?'0':'')+i;cp.push({id:'cp'+i,descricao:'Conta '+i,grupo:G,sub:GS,valor:10*i,vencimento:d,pago:i<=5,pagoEm:i<=5?d:undefined,pagoForma:i<=5?'PIX':undefined});}
    ['2026-12-01','2026-12-03','2026-12-05'].forEach(function(d,k){cp.push({id:'cpd'+k,descricao:'Depois '+k,grupo:G,sub:GS,valor:77,vencimento:d,pago:false});});
    DB.fin.contasPagar=cp;cp.filter(function(r){return r.pago;}).forEach(function(r){syncContaLanc('contasPagar',r);});
    // parcela de nota: uma em aberto antes do corte, uma paga à mão antes, uma depois
    DB.lancamentos.push({id:'nf1',data:'2026-10-20',grupo:G,sub:GS,descricao:'Compra nota',fornecedor:'Atacado Modelo',valor:300,forma:'Boleto',
      liquidacoes:[{data:'2026-11-10',valor:100,pago:false},{data:'2026-11-20',valor:100,pago:false},{data:'2026-12-20',valor:100,pago:false}]});
    baixaAplicar([{ids:['nf1'],idx:1}],'Boleto','2026-11-21');
    __srv=[];var n=nLinhas||30;for(var j=0;j<n;j++){__srv.push({id:'tx'+j,conexao_id:'c1',data:'2026-11-'+String(1+j%29).padStart(2,'0'),valor:j%3?-(5+j):(20+j),descricao:'LINHA '+j,conc_tipo:null,conc_ref:null});}
    __srv.push({id:'txd1',conexao_id:'c1',data:'2026-12-02',valor:-50,descricao:'DEPOIS 1',conc_tipo:null,conc_ref:null});
    __srv.push({id:'txd2',conexao_id:'c1',data:'2026-12-04',valor:80,descricao:'DEPOIS 2',conc_tipo:null,conc_ref:null});
    __srv.push({id:'txi',conexao_id:'c1',data:'2026-11-15',valor:-1500,descricao:'JA IGNORADA',conc_tipo:'ignorado',conc_ref:''});
    __srv.push({id:'txc',conexao_id:'c1',data:'2026-11-16',valor:-99,descricao:'JA CONCILIADA',conc_tipo:'lanc',conc_ref:'x'});
    __srv.push({id:'txo',conexao_id:'c2',data:'2026-11-16',valor:-40,descricao:'OUTRA CONTA',conc_tipo:null,conc_ref:null});
    concState.dados={conexoes:[{id:'c1',banco:'santander',apelido:'Movimento',saldo:5000},{id:'c2',banco:'outro',apelido:'Delivery'}],transacoes:[]};concState.org='';}
`);
const cenario = (n) => a.avaliar(`__cenario(${n || 0})`);
const srv = (id) => J(`__srv.find(function(t){return t.id===${JSON.stringify(id)};})`);
const pagas = () => J(`DB.fin.contasPagar.filter(function(r){return r.pago;}).map(function(r){return r.id;})`);
const tick = () => new Promise((r) => setTimeout(r, 5));
async function rodar(js) { a.avaliar(`window.__r=null;(async function(){window.__r=await (${js});})()`); for (let i = 0; i < 200 && J('window.__r') === null; i++) await tick(); return J('window.__r'); }

test('prévia: 15 contas vencidas (5 já pagas ficam fora), 30 linhas pendentes, sem gravar nada', () => {
  cenario();
  const antes = a.avaliar('JSON.stringify(DB)');
  const p = J(`cortePrevia('2026-11-30',__srv,'c1')`);
  // 15 contas fixas (6..20) + 1 parcela em aberto da nota
  assert.equal(p.pagar.n, 16);
  assert.equal(p.pagar.contas, 15);
  assert.equal(p.pagar.parcelas, 1);
  const somaContas = Array.from({ length: 15 }, (_, k) => 10 * (k + 6)).reduce((s, v) => s + v, 0);
  assert.equal(p.pagar.total, somaContas + 100);
  assert.equal(p.receber.n, 0);
  assert.equal(p.linhas.n, 30, 'a linha já ignorada, a conciliada, as de dezembro e a da outra conta ficam fora');
  const ls = J(`__srv.filter(function(t){return t.conexao_id==='c1'&&t.data<='2026-11-30'&&!t.conc_tipo;})`);
  assert.equal(p.linhas.ent, +ls.filter((t) => t.valor > 0).reduce((s, t) => s + t.valor, 0).toFixed(2));
  assert.equal(p.linhas.sai, +(-ls.filter((t) => t.valor < 0).reduce((s, t) => s + t.valor, 0)).toFixed(2));
  assert.equal(a.avaliar('JSON.stringify(DB)'), antes, 'a prévia não mexe no DB');
  assert.equal(J('__cham.length'), 0, 'a prévia não chama o banco');
});

test('corte: contas pagas no vencimento, linhas ignoradas, saldo inicial com a data, DRE igual, Fluxo começa no saldo', async () => {
  cenario();
  const dreAntes = J(`dreLanc('2026-11').resultado`);
  const r = await rodar(`corteExecutar({conta:'c1',data:'2026-11-30',saldo:{valor:4321.5,contaFlow:'cb1',fica:'corte'}})`);
  assert.equal(r.erro, undefined, r.erro);
  assert.equal(r.fora, 0);
  assert.equal(r.corte.contas.length, 15);
  assert.deepEqual(r.corte.parcelas, ['nf1#0']);
  assert.equal(r.corte.linhas.length, 30);
  const cp = J('DB.fin.contasPagar');
  cp.filter((x) => /^cp\d+$/.test(x.id)).forEach((x) => { assert.equal(x.pago, true, x.id); assert.equal(x.pagoEm, x.vencimento, x.id); });
  cp.filter((x) => /^cp([6-9]|1\d|20)$/.test(x.id)).forEach((x) => assert.equal(x.pagoForma, 'Corte'));
  cp.filter((x) => /^cpd/.test(x.id)).forEach((x) => assert.equal(x.pago, false, 'depois da data não muda'));
  assert.equal(J(`(function(){var l=DB.lancamentos.find(function(x){return x.id==='nf1';});return [l.liquidacoes[0].pago,l.liquidacoes[0].pagoEm,baixaDe('nf1',0).forma,l.liquidacoes[2].pago];})()`).join('|'), 'true|2026-11-10|Corte|false');
  for (let j = 0; j < 30; j++) assert.equal(srv('tx' + j).conc_tipo, 'ignorado');
  assert.equal(srv('txd1').conc_tipo, null);
  assert.equal(srv('txd2').conc_tipo, null);
  assert.equal(srv('txo').conc_tipo, null, 'outra conta não muda');
  assert.equal(srv('txc').conc_tipo, 'lanc');
  assert.equal(J(`__cham.filter(function(c){return c.acao==='conciliar';}).length`), 1);
  assert.equal(J(`dreLanc('2026-11').resultado`), dreAntes, 'o resultado do mês no DRE não muda');
  assert.deepEqual(J('DB.fin.contasBancarias'), [{ id: 'cb1', nome: 'Santander Movimento', saldo: 4321.5, data: '2026-11-30' }]);
  assert.equal(J('saldoCorte()'), '2026-11-30');
  assert.equal(J(`saldoEm('2026-12-08')`), 4321.5, 'as baixas até a data não somam de novo no Fluxo');
  assert.equal(J('DB.fin.cortes.length'), 1);
  assert.equal(J('DB.fin.cortes[0].saldo.antes.saldo'), 1000);
});

test('desfazer: as 15 voltam abertas, as 5 pagas antes continuam, linhas voltam a pendentes, saldo volta', async () => {
  cenario();
  const r = await rodar(`corteExecutar({conta:'c1',data:'2026-11-30',saldo:{valor:4321.5,contaFlow:'cb1',fica:'corte'}})`);
  // uma linha do corte foi conciliada à mão depois: o desfazer não toca
  a.avaliar(`(function(){var t=__srv.find(function(x){return x.id==='tx0';});t.conc_tipo='lanc';t.conc_ref='manual';})()`);
  const d = await rodar(`corteDesfazerExec(${JSON.stringify(r.corte.id)})`);
  assert.equal(d.erro, undefined, d.erro);
  assert.equal(d.contas, 15);
  assert.equal(d.parcelas, 1);
  assert.equal(d.linhas, 29);
  assert.deepEqual(pagas().sort(), ['cp1', 'cp2', 'cp3', 'cp4', 'cp5'].sort());
  assert.equal(J(`DB.lancamentos.filter(function(l){return l.fromConta;}).length`), 5, 'só os espelhos das pagas à mão ficam');
  assert.equal(J(`DB.lancamentos.find(function(x){return x.id==='nf1';}).liquidacoes.map(function(q){return !!q.pago;}).join()`), 'false,true,false', 'a parcela paga à mão continua paga');
  for (let j = 1; j < 30; j++) assert.equal(srv('tx' + j).conc_tipo, null);
  assert.equal(srv('tx0').conc_tipo, 'lanc');
  assert.equal(srv('txi').conc_tipo, 'ignorado', 'ignorada antes do corte continua ignorada');
  assert.deepEqual(J('DB.fin.contasBancarias'), [{ id: 'cb1', nome: 'Santander Movimento', saldo: 1000 }]);
  assert.equal(J('DB.fin.cortes.length'), 0);
});

test('corte: conta nova no Flow e "fica o saldo que já está"', async () => {
  cenario();
  let r = await rodar(`corteExecutar({conta:'c1',data:'2026-11-30',saldo:{valor:10,contaFlow:'cb1',fica:'atual'}})`);
  assert.equal(r.corte.saldo, null);
  assert.deepEqual(J('DB.fin.contasBancarias'), [{ id: 'cb1', nome: 'Santander Movimento', saldo: 1000 }]);
  cenario();
  r = await rodar(`corteExecutar({conta:'c1',data:'2026-11-30',saldo:{valor:250,contaFlow:'',nome:'Santander · Movimento',fica:'corte'}})`);
  assert.equal(J('DB.fin.contasBancarias.length'), 2);
  assert.equal(J('DB.fin.contasBancarias[1].data'), '2026-11-30');
  await rodar(`corteDesfazerExec(${JSON.stringify(r.corte.id)})`);
  assert.equal(J('DB.fin.contasBancarias.length'), 1, 'desfazer tira a conta criada pelo corte');
});

test('falha no meio do lote: o que não gravou volta a pendente e fica fora do corte', async () => {
  cenario(130);
  a.avaliar('__falhaNa=2');
  const r = await rodar(`corteExecutar({conta:'c1',data:'2026-11-30',saldo:null})`);
  assert.equal(r.corte.linhas.length, 100);
  assert.equal(r.fora, 30);
  assert.equal(J(`__srv.filter(function(t){return t.conc_tipo==='ignorado'&&/^tx\\d/.test(t.id);}).length`), 100);
  assert.equal(J('DB.fin.cortes[0].linhas.length'), 100);
});

test('saldo pelo extrato: saldo de hoje menos o que entrou e saiu depois da data', () => {
  assert.equal(J(`corteSaldoExtrato({saldo:5000},[{valor:-50},{valor:80}])`), 4970);
  assert.equal(J(`corteSaldoExtrato({},[])`), null);
});

test('só administrador: membro sem nível de administrador não vê o botão nem faz o corte', async () => {
  cenario();
  assert.match(J('corteBotaoHTML()'), /Corte em lote/);
  a.avaliar(`MEMBRO_PERMS={fin:true};MEMBRO_NIVEL='gerente';`);
  assert.equal(J('corteBotaoHTML()'), '');
  const r = await rodar(`corteExecutar({conta:'c1',data:'2026-11-30',saldo:null})`);
  assert.match(r.erro, /administrador/);
  assert.equal(J('DB.fin.cortes.length'), 0);
  a.avaliar(`MEMBRO_PERMS=null;MEMBRO_NIVEL='';`);
});

test('linhas escondidas depois do corte: só da conta do corte e até a data; Ver tudo mostra', () => {
  cenario();
  a.avaliar(`DB.fin.cortes=[{id:'k',conta:'c1',data:'2026-11-30',contas:[],parcelas:[],linhas:[]}];concState.corteVer=false;`);
  assert.equal(J(`corteEsconde({conexao_id:'c1',data:'2026-11-30'})`), true);
  assert.equal(J(`corteEsconde({conexao_id:'c1',data:'2026-12-01'})`), false);
  assert.equal(J(`corteEsconde({conexao_id:'c2',data:'2026-11-01'})`), false);
  a.avaliar('concState.corteVer=true');
  assert.equal(J(`corteEsconde({conexao_id:'c1',data:'2026-11-01'})`), false);
  a.avaliar('concState.corteVer=false;DB.fin.cortes=[];');
});
