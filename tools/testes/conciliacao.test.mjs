// Conciliação bancária (Financeiro › Conciliação, fase 2): a lógica que decide sugestão, baixa da parcela, desfazer, ajuste de
// diferença, lote, transferência e a conferência entre o que o banco guarda e o que o Flow marca.
// Não toca banco: a Edge Function banco-sync é um objeto falso que guarda as chamadas e corta conc_ref em 120, como a de verdade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, `(function(){var __v=(${js});return __v===undefined?null:__v;})()`);
a.ctx.performance = { now: () => 0 };
a.avaliar(`
  var __cham=[],__saves=0,__falha=false,__srv={};   // __falha: true = o banco responde erro; 'rede' = a chamada estoura (sem conexão)
  save=function(){__saves++;};
  // servidor falso: guarda o que foi gravado e devolve cópias no listar, como a Edge Function (conc_ref cortado em 120)
  chamarFn=async function(n,b){__cham.push(b);if(__falha==='rede')throw new TypeError('Failed to fetch');if(__falha)return {status:500,data:{ok:false,erro:'rede'}};
    if(b.acao==='conciliar')(b.itens||[]).forEach(function(it){__srv[it.id]={conc_tipo:it.conc_tipo,conc_ref:it.conc_ref==null?null:String(it.conc_ref).slice(0,120)};var t=concTx(it.id);if(t)t.__srv=__srv[it.id].conc_ref;});
    if(b.acao==='desconciliar')(b.ids||[]).forEach(function(id){__srv[id]={conc_tipo:null,conc_ref:null};});
    if(b.acao==='listar')return {status:200,data:{ok:true,conexoes:concState.dados.conexoes,transacoes:concState.dados.transacoes.map(function(t){return Object.assign({},t,__srv[t.id]||{});})}};
    return {status:200,data:{ok:true}};};
  var G=Object.keys(DB.categorias).filter(function(g){return grupoTipo(g)!=='receita';})[0],GS=DB.categorias[G].subs[0];
  var R=Object.keys(DB.categorias).filter(function(g){return grupoTipo(g)==='receita';})[0],RS=DB.categorias[R].subs[0];
  function __novo(lancs,txs){DB.lancamentos=lancs;DB.baixas={};DB.fin.concRegras={};BAIXA_IX=null;__cham=[];__saves=0;__falha=false;__srv={};txs.forEach(function(t){__srv[t.id]={conc_tipo:t.conc_tipo||null,conc_ref:t.conc_ref||null};});
    concState.dados={conexoes:[{id:'c1',banco:'santander',apelido:'Movimento'},{id:'c2',banco:'outro',apelido:'Delivery'}],transacoes:txs.map(function(t){return Object.assign({conexao_id:'c1',descricao:'',complemento:'',documento:'',conc_tipo:null,conc_ref:null},t);})};
    concState.conta='';concState.sel={};concState.filtro='pend';concState.sentido='';concState.busca='';concState.lote=null;concRender();}
  function __parc(id,valor,venc,extra){return Object.assign({id:id,data:'2026-11-20',grupo:G,sub:GS,descricao:'Compra '+id,fornecedor:'Atacado Modelo Ltda',valor:valor,forma:'Boleto',liquidacoes:[{data:venc,valor:valor,pago:false}]},extra||{});}
  function __vista(id,valor,data,extra){return Object.assign({id:id,data:data,grupo:G,sub:GS,descricao:'Despesa '+id,fornecedor:'',valor:valor,forma:'PIX'},extra||{});}
`);
const novo = (lancs, txs) => { a.ctx.__l = JSON.stringify(lancs); a.ctx.__t = JSON.stringify(txs); a.avaliar('__novo(JSON.parse(__l),JSON.parse(__t))'); };
const P = (id, valor, venc, extra) => J(`__parc(${JSON.stringify(id)},${valor},${JSON.stringify(venc)},${JSON.stringify(extra || {})})`);
const V = (id, valor, data, extra) => J(`__vista(${JSON.stringify(id)},${valor},${JSON.stringify(data)},${JSON.stringify(extra || {})})`);
const sug = (id) => J(`(function(){var s=concState.sug[${JSON.stringify(id)}];return s?{ref:s.c.ref,n:s.n,nome:s.nome,tipo:s.c.tipo}:null;})()`);
const espera = () => new Promise((r) => setTimeout(r, 5));

test('candidatos: permuta, pagamento pendente e taxa automática não passam pelo banco', () => {
  novo([V('a', 100, '2026-12-01'), V('b', 100, '2026-12-01', { forma: 'Permuta' }), V('c', 100, '2026-12-01', { pagtoPendente: true }), V('d', 100, '2026-12-01', { autoTaxa: true })], []);
  assert.deepEqual(J('concCandidatos().map(function(c){return c.ref;})'), ['a']);
});

test('sugestão: mesmo valor e sentido, até 3 dias; 4 dias só quando o nome do banco bate com o fornecedor', () => {
  novo([P('p1', 250, '2026-12-01')], [
    { id: 't3', data: '2026-12-04', valor: -250, descricao: 'PAGAMENTO DE BOLETO' },
  ]);
  assert.equal(sug('t3').ref, 'p1#0');
  novo([P('p1', 250, '2026-12-01')], [{ id: 't4', data: '2026-12-05', valor: -250, descricao: 'PAGAMENTO DE BOLETO' }]);
  assert.equal(sug('t4'), null, '4 dias sem nome não sugere');
  novo([P('p1', 250, '2026-12-01')], [{ id: 't4', data: '2026-12-11', valor: -250, descricao: 'PAGAMENTO DE BOLETO', complemento: 'ATACADO MODELO LT' }]);
  assert.deepEqual(sug('t4'), { ref: 'p1#0', n: 1, nome: 'sim', tipo: 'liq' }, '10 dias com o nome batendo sugere');
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: 250, descricao: 'PIX RECEBIDO' }]);
  assert.equal(sug('t'), null, 'entrada não casa com despesa');
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: -250.02, descricao: 'BOLETO' }]);
  assert.equal(sug('t'), null, '2 centavos de diferença não é o mesmo valor');
});

test('sugestão: entre opções de mesmo valor, o nome do banco decide; nome diferente fica marcado', () => {
  novo([P('perto', 300, '2026-12-02', { fornecedor: 'Padaria Central' }), P('nome', 300, '2026-12-04', { fornecedor: 'Frigorifico Boi Gordo' })],
    [{ id: 't', data: '2026-12-02', valor: -300, descricao: 'PIX ENVIADO', complemento: 'FRIGORIFICO BOI GORDO LTDA' }]);
  assert.deepEqual(sug('t'), { ref: 'nome#0', n: 2, nome: 'sim', tipo: 'liq' });
  novo([P('x', 20, '2026-12-02', { fornecedor: 'Embalagens Canudo' })], [{ id: 't', data: '2026-12-02', valor: -20, descricao: 'RECARGA TELEFONE CELULAR', complemento: 'OPERADORA MOVEL' }]);
  assert.equal(sug('t').nome, 'nao', 'recarga de celular × canudo: sugere, mas avisa que o nome é outro');
});

test('sugestão: parcela usada dentro de um grupo de nota não é oferecida de novo sozinha', () => {
  const itens = [P('n1', 100, '2026-12-01', { nfe: '555' }), P('n2', 60, '2026-12-01', { nfe: '555' })];
  novo(itens, [{ id: 'tg', data: '2026-12-01', valor: -160, descricao: 'BOLETO' }, { id: 'ti', data: '2026-12-02', valor: -100, descricao: 'BOLETO' }]);
  assert.equal(sug('tg').tipo, 'grupo');
  assert.equal(sug('ti'), null, 'o item n1 já está no grupo sugerido para a outra linha');
});

test('conciliar parcela em aberto: paga na data do banco, com baixa; o Fluxo de Caixa conta no dia do banco; Desfazer reabre', async () => {
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-03', valor: -250, descricao: 'PAGAMENTO DE BOLETO' }]);
  await a.avaliar("concAceitar('t')");
  let q = J('DB.lancamentos[0].liquidacoes[0]');
  assert.equal(q.pago, true); assert.equal(q.pagoEm, '2026-12-03'); assert.deepEqual(q.conc, { tx: 't', data: '2026-12-03', pg: 1 });
  assert.equal(J("baixaDe('p1',0).data"), '2026-12-03');
  assert.equal(J('liqDe(DB.lancamentos[0])[0].data'), '2026-12-03', 'Fluxo de Caixa no dia em que o banco debitou');
  assert.deepEqual(J("(function(){var t=concTx('t');return [t.conc_tipo,t.conc_ref];})()"), ['liq', 'p1#0']);
  await a.avaliar("concDesfazer('t')");
  q = J('DB.lancamentos[0].liquidacoes[0]');
  assert.equal(q.pago, false); assert.equal(q.conc, undefined); assert.equal(J("baixaDe('p1',0)"), null);
  assert.equal(J("concTx('t').conc_tipo"), null);
  assert.deepEqual(J('__cham.map(function(c){return c.acao;})'), ['conciliar', 'desconciliar']);
});

test('conciliar parcela que já estava paga: Desfazer não reabre', async () => {
  const l = P('p1', 250, '2026-12-01'); l.liquidacoes[0].pago = true; l.liquidacoes[0].pagoEm = '2026-12-01';
  novo([l], [{ id: 't', data: '2026-12-01', valor: -250, descricao: 'BOLETO' }]);
  await a.avaliar("concAceitar('t')");
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].conc.pg'), null);
  await a.avaliar("concDesfazer('t',{})");
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].pago'), true);
});

test('clique duplo em Conciliar: uma conciliação, uma chamada', async () => {
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: -250, descricao: 'BOLETO' }]);
  a.avaliar("concAceitar('t');concAceitar('t');"); await espera();
  assert.equal(J('__cham.length'), 1); assert.equal(J('Object.keys(DB.baixas).length'), 1);
});

test('valor diferente: juros na parcela iguala a cobrança ao banco; Desfazer devolve', async () => {
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-05', valor: -262.34, descricao: 'BOLETO' }]);
  await a.avaliar("concAceitar('t',concState.cands[0],{campo:'juros',valor:12.34})");
  assert.equal(J('liqCobr(DB.lancamentos[0].liquidacoes[0])'), 262.34);
  assert.equal(J('DB.lancamentos[0].valor'), 250, 'o DRE continua com o valor da nota');
  await a.avaliar("concDesfazer('t')");
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].juros'), null);
  assert.equal(J('liqCobr(DB.lancamentos[0].liquidacoes[0])'), 250);
});

test('valor diferente: desconto soma com o que a parcela já tinha e volta ao que era', async () => {
  const l = P('p1', 250, '2026-12-01'); l.liquidacoes[0].desconto = 10;
  novo([l], [{ id: 't', data: '2026-12-01', valor: -235, descricao: 'BOLETO' }]);
  await a.avaliar("concAceitar('t',concState.cands[0],{campo:'desconto',valor:5})");
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].desconto'), 15);
  await a.avaliar("concDesfazer('t')");
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].desconto'), 10);
});

test('valor diferente em lançamento à vista: corrige o valor e Desfazer devolve o antigo', async () => {
  novo([V('v1', 80, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: -83.5, descricao: 'PIX ENVIADO' }]);
  await a.avaliar("concAceitar('t',concState.cands[0],{campo:'valor',valor:3.5})");
  assert.equal(J('DB.lancamentos[0].valor'), 83.5);
  await a.avaliar("concDesfazer('t')");
  assert.equal(J('DB.lancamentos[0].valor'), 80); assert.equal(J('DB.lancamentos[0].conc'), null);
});

test('boleto de nota com 14 itens: conc_ref cabe no servidor sem cortar referência e Desfazer solta os 14', async () => {
  const itens = []; let soma = 0; for (let i = 1; i <= 14; i++) { const v = 10 + i; soma += v; itens.push(P('item' + String(i).padStart(3, '0'), v, '2026-12-01', { nfe: '777' })); }
  novo(itens, [{ id: 't', data: '2026-12-01', valor: -soma, descricao: 'PAGAMENTO DE BOLETO' }]);
  assert.equal(sug('t').tipo, 'grupo');
  await a.avaliar("concAceitar('t')");
  const ref = J("concTx('t').conc_ref");
  assert.ok(ref.length <= 120, 'cabe em 120'); assert.ok(ref.split(',').every((r) => /^item\d{3}#0$/.test(r)), 'nenhuma referência cortada no meio: ' + ref);
  assert.equal(J("concTx('t').__srv"), ref, 'o servidor guardou exatamente o que o Flow mandou');
  assert.equal(J('DB.lancamentos.filter(function(l){return l.liquidacoes[0].conc&&l.liquidacoes[0].pago;}).length'), 14);
  assert.equal(J('Object.keys(concState.prob).length'), 0, 'grupo grande não vira "a conferir"');
  await a.avaliar("concDesfazer('t')");
  assert.equal(J('DB.lancamentos.filter(function(l){return l.liquidacoes[0].conc||l.liquidacoes[0].pago;}).length'), 0, 'os 14 voltaram a ficar em aberto, não só os 13 que cabem no conc_ref');
});

test('a conferir: lançamento excluído, marca perdida e gravação que não chegou ao banco', async () => {
  novo([V('vivo', 50, '2026-12-01'), V('orf', 70, '2026-12-02', { conc: { tx: 'to', data: '2026-12-02' } })], [
    { id: 'tr', data: '2026-12-01', valor: -99, descricao: 'X', conc_tipo: 'lanc', conc_ref: 'sumiu' },
    { id: 'tm', data: '2026-12-01', valor: -50, descricao: 'Y', conc_tipo: 'lanc', conc_ref: 'vivo' },
    { id: 'to', data: '2026-12-02', valor: -70, descricao: 'Z' },
  ]);
  assert.deepEqual(J('Object.keys(concState.prob).sort().map(function(k){return k+":"+concState.prob[k].tipo;})'), ['tm:semMarca', 'to:orfa', 'tr:removido']);
  assert.equal(sug('to'), null, 'linha com marca órfã não recebe outra sugestão (evita lançar em dobro)');
  await a.avaliar("concRemarcar('tm')");
  assert.deepEqual(J('DB.lancamentos[0].conc'), { tx: 'tm', data: '2026-12-01' });
  await a.avaliar("concRemarcar('to')");
  assert.deepEqual(J("(function(){var t=concTx('to');return [t.conc_tipo,t.conc_ref];})()"), ['lanc', 'orf']);
  await a.avaliar("concDesfazer('tr')");
  assert.equal(J("concTx('tr').conc_tipo"), null);
  assert.equal(J('Object.keys(concState.prob).length'), 0);
});

test('rede caiu ao gravar: a linha reaparece em "a conferir" e não aceita Lançar em dobro', async () => {
  for (const modo of ['true', "'rede'"]) {   // resposta de erro e chamada que estoura (sem conexão)
    novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: -250, descricao: 'BOLETO' }]);
    a.avaliar('__falha=' + modo); await a.avaliar("concAceitar('t')");
    assert.equal(J("concTx('t').conc_tipo"), null, modo + ': a linha volta a pendente na tela, sem recarregar');
    assert.equal(J('concState.prob.t.tipo'), 'orfa', modo);
    assert.equal(sug('t'), null, modo + ': não sugere nem deixa lançar de novo');
    a.avaliar('__falha=false'); await a.avaliar("concRemarcar('t')");
    assert.equal(J("concTx('t').conc_tipo"), 'liq', modo);
    assert.equal(J('__srv.t.conc_ref'), 'p1#0', modo);
  }
  // carregar o extrato sem rede não deixa a promessa estourar
  a.avaliar("__falha='rede'"); await a.avaliar('concCarregar()'); a.avaliar('__falha=false');
});

test('excluir lançamento conciliado: a linha do banco volta para pendentes só quando era o único casado', async () => {
  novo([V('a', 50, '2026-12-01', { conc: { tx: 't1', data: '2026-12-01' } }), V('b', 30, '2026-12-01', { conc: { tx: 't2', data: '2026-12-01' } }), V('c', 20, '2026-12-01', { conc: { tx: 't2', data: '2026-12-01' } })], [
    { id: 't1', data: '2026-12-01', valor: -50, descricao: 'X', conc_tipo: 'lanc', conc_ref: 'a' }, { id: 't2', data: '2026-12-01', valor: -50, descricao: 'Y', conc_tipo: 'lanc', conc_ref: 'b,c' }]);
  a.avaliar('window.__concPreview=true;concAoExcluir(DB.lancamentos[0]);concAoExcluir(DB.lancamentos[1]);'); await espera();
  assert.equal(J("concTx('t1').conc_tipo"), null); assert.equal(J("concTx('t2').conc_tipo"), 'lanc');
  assert.deepEqual(J('__cham.map(function(c){return c.acao+":"+c.ids.join(",");})'), ['desconciliar:t1']);
});

test('regra aprendida: vale para o favorecido; regra geral de "PIX enviado" não dá certeza para outra pessoa', () => {
  novo([], [{ id: 'j', data: '2026-12-01', valor: -180, descricao: 'PIX ENVIADO', complemento: 'JOAQUIM DIARISTA SOUZA' }, { id: 'b', data: '2026-12-01', valor: -90, descricao: 'PIX ENVIADO', complemento: 'BERENICE OUTRA' }, { id: 'r', data: '2026-12-01', valor: 45, descricao: 'PIX RECEBIDO', complemento: '01234567800010' }]);
  a.avaliar("DB.fin.concRegras={'pix enviado':{grupo:G,sub:GS,forma:'PIX'},'pix enviado | joaquim diarista souza':{grupo:G,sub:GS,forma:'PIX',fornecedor:'Joaquim',descricao:'Diária'},'pix recebido':{grupo:R,sub:RS,forma:'PIX'}};");
  assert.deepEqual(J("['j','b','r'].map(function(i){var p=concLancPadrao(concTx(i));return [p.origem,p.certo];})"), [['regra', true], ['regra-geral', false], ['regra', true]]);
  assert.equal(J("concLancPadrao(concTx('b')).fornecedor"), 'BERENICE OUTRA', 'o favorecido do banco vem preenchido');
  assert.equal(J("concLancPadrao(concTx('j')).descricao"), 'Diária');
  a.avaliar("concAprender(concTx('b'),{grupo:G,sub:GS,forma:'PIX',fornecedor:'Berenice',descricao:'x'})");
  assert.ok(J("!!DB.fin.concRegras['pix enviado | berenice outra']"), 'aprende na chave do favorecido, sem pisar na regra geral');
  assert.equal(J("DB.fin.concRegras['pix enviado'].fornecedor"), null);
});

test('lançar com competência em outro mês: DRE na competência, caixa na data do banco, Desfazer com exclusão limpa', async () => {
  novo([], [{ id: 't', data: '2026-12-03', valor: -400, descricao: 'ALUGUEL' }]);
  const r = J("(function(){var r=concNovoLanc(concTx('t'),{data:'2026-11-30',valor:400,grupo:G,sub:GS,descricao:'Aluguel nov',fornecedor:'',forma:'Boleto'});DB.lancamentos.push(r.novo);var t=concTx('t');t.conc_tipo=r.conc_tipo;t.conc_ref=r.conc_ref;return {tipo:r.conc_tipo,data:r.novo.data,caixa:liqDe(r.novo)[0].data,pago:liqDe(r.novo)[0].pago,ref:r.conc_ref===r.novo.id+'#0'};})()");
  assert.deepEqual(r, { tipo: 'liq', data: '2026-11-30', caixa: '2026-12-03', pago: true, ref: true });
  await a.avaliar("concDesfazer('t',{excluir:true})");
  assert.equal(J('DB.lancamentos.length'), 0);
  const v = J("(function(){var r=concNovoLanc(concTx('t'),{data:'2026-12-03',valor:400,grupo:G,sub:GS});return [r.conc_tipo,!!r.novo.conc,!!r.novo.liquidacoes];})()");
  assert.deepEqual(v, ['lanc', true, false], 'mesma data = à vista, como antes');
});

test('transferência: par só entre contas diferentes, sinais opostos, mesmo valor, até 3 dias; Desfazer solta as duas pontas', async () => {
  novo([], [
    { id: 's', data: '2026-12-01', valor: -800, descricao: 'TRANSF ENVIADA' }, { id: 'e', data: '2026-12-02', valor: 800, descricao: 'TRANSF RECEBIDA', conexao_id: 'c2' },
    { id: 'm', data: '2026-12-01', valor: 800, descricao: 'MESMA CONTA' }, { id: 'l', data: '2026-12-09', valor: -55, descricao: 'LONGE' }, { id: 'l2', data: '2026-12-01', valor: 55, descricao: 'LONGE 2', conexao_id: 'c2' },
  ]);
  assert.deepEqual(J('concState.pares'), { s: 'e', e: 's' });
  await a.avaliar("concTransfAplicar('s','par:e')");
  assert.deepEqual(J("['s','e'].map(function(i){return concTx(i).conc_ref;})"), ['transf:c2:e', 'transf:c1:s']);
  assert.equal(J('__cham[0].itens.length'), 2, 'as duas pontas numa gravação só');
  assert.ok(J("concTx('s').conc_ref.length<=120"));
  await a.avaliar("concDesfazer('e')");
  assert.deepEqual(J("['s','e'].map(function(i){return concTx(i).conc_tipo;})"), [null, null]);
});

test('transferência marcada sem par: quando a outra ponta aparece, o Flow oferece o casamento', () => {
  novo([], [{ id: 's', data: '2026-12-01', valor: -800, descricao: 'TRANSF', conc_tipo: 'ignorado', conc_ref: 'transf:c2:' }, { id: 'e', data: '2026-12-02', valor: 800, descricao: 'TRANSF RECEBIDA', conexao_id: 'c2' }]);
  assert.deepEqual(J('concState.pares'), { e: 's' });
  assert.deepEqual(J("concTransfOps(concTx('e')).map(function(t){return t.id;})"), ['s']);
});

test('lote: sugestão única concilia, ambígua e de nome diferente pedem conferência, categoria conhecida lança, o resto fica de fora', async () => {
  novo([P('u', 111, '2026-12-01'), P('d1', 222, '2026-12-01'), P('d2', 222, '2026-12-02'), P('n', 333, '2026-12-01', { fornecedor: 'Padaria Central' })], [
    { id: 'tu', data: '2026-12-01', valor: -111, descricao: 'BOLETO' }, { id: 'td', data: '2026-12-01', valor: -222, descricao: 'BOLETO' },
    { id: 'tn', data: '2026-12-01', valor: -333, descricao: 'PIX ENVIADO', complemento: 'ZULMIRA QUEXADA' },
    { id: 'tp', data: '2026-12-01', valor: 45, descricao: 'PIX RECEBIDO', complemento: '0123' }, { id: 'tp2', data: '2026-12-01', valor: 55, descricao: 'PIX RECEBIDO', complemento: '0456' },
    { id: 'tf', data: '2026-12-01', valor: -9.99, descricao: 'COISA DESCONHECIDA' },
  ]);
  a.avaliar("DB.fin.concRegras={'pix recebido':{grupo:R,sub:RS,forma:'PIX'}};concState.sel={tu:1,td:1,tn:1,tp:1,tp2:1,tf:1};concRender();window._concLote=concLotePlano();");
  assert.deepEqual(J("(function(){var p=window._concLote;var f=function(a){return a.map(function(x){return x.t.id;}).sort();};return {conc:f(p.conc),atencao:f(p.atencao),lancar:f(p.lancar),fora:f(p.fora)};})()"),
    { conc: ['tu'], atencao: ['td', 'tn'], lancar: ['tp', 'tp2'], fora: ['tf'] });
  a.avaliar('__cham=[];__saves=0;'); await a.avaliar('concLoteAplicar(false)');
  assert.equal(J('__saves'), 1, 'uma gravação só no aparelho'); assert.equal(J('__cham.length'), 1, 'uma chamada só ao banco'); assert.equal(J('__cham[0].itens.length'), 3);
  assert.deepEqual(J("['tu','td','tn','tp','tp2','tf'].map(function(i){return concTx(i).conc_tipo;})"), ['liq', null, null, 'lanc', 'lanc', null]);
  assert.equal(J('DB.lancamentos.filter(function(l){return l.fromLote===concState.lote.id;}).length'), 2);
  // desfazer o lote: os lançamentos criados saem e a parcela reabre
  a.avaliar("uxConfirma=function(o,ok){return ok();};__cham=[];"); await a.avaliar('concLoteDesfazer()'); await espera();
  assert.equal(J('DB.lancamentos.filter(function(l){return l.fromBanco;}).length'), 0);
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].pago'), false);
  assert.deepEqual(J('__cham.map(function(c){return c.acao+":"+c.ids.length;})'), ['desconciliar:3']);
});

test('vários lançamentos para uma linha: grupo montado à mão concilia todos e Desfazer solta todos', async () => {
  novo([P('a', 100, '2026-12-01'), V('b', 40, '2026-12-02'), P('c', 10, '2026-12-03')], [{ id: 't', data: '2026-12-03', valor: -150, descricao: 'PIX ENVIADO' }]);
  a.avaliar("concState._escId='t';concState._escSel={};concState.cands.forEach(function(c){concState._escSel[c.ref]=c;});");
  assert.equal(J('concEscolherFolhas().length'), 3);
  a.avaliar("closeModal=function(){};concEscolherVarios();"); await espera();
  assert.deepEqual(J("[concTx('t').conc_tipo,concTx('t').conc_ref]"), ['liq', 'a#0,b,c#0']);
  assert.equal(J('(concIndiceFlow().get("t")||[]).length'), 3);
  await a.avaliar("concDesfazer('t')");
  assert.equal(J('(concIndiceFlow().get("t")||[]).length'), 0);
  assert.deepEqual(J('[DB.lancamentos[0].liquidacoes[0].pago,DB.lancamentos[2].liquidacoes[0].pago]'), [false, false]);
});

test('nome no banco: nome cortado pelo banco ainda bate; palavras genéricas não contam', () => {
  const bate = (comp, desc, forn, ldesc) => J(`concNomeBate({complemento:${JSON.stringify(comp)},descricao:${JSON.stringify(desc)}},{tipo:'liq',lanc:{fornecedor:${JSON.stringify(forn)},descricao:${JSON.stringify(ldesc || '')}}})`);
  assert.equal(bate('ATACADO FICTICIO IMPORTADORA DE ALIM', 'PAGAMENTO DE BOLETO', 'Atacado Ficticio Importadora de Alimentos Ltda'), 'sim');
  assert.equal(bate('COMERCIO DE ALIMENTOS LTDA', 'PAGAMENTO DE BOLETO', 'Outro Comercio de Alimentos Ltda'), '', 'só palavras genéricas em comum: não dá para afirmar');
  assert.equal(bate('JOSE DA SILVA', 'PIX ENVIADO', 'Maria Souza'), 'nao');
  assert.equal(bate('01234567800010', 'PIX RECEBIDO', 'Cliente'), '', 'banco sem nome: não compara');
  assert.equal(bate('', 'PAGTO CONTA ENERGIA ELETRICA', '', 'Conta de energia'), 'sim');
});

test('conc_ref curto: nunca passa de 120 nem corta uma referência', () => {
  const refs = Array.from({ length: 30 }, (_, i) => 'abcdefg' + String(i).padStart(2, '0') + '#0');
  const r = J(`concRefCurto(${JSON.stringify(refs)})`);
  assert.ok(r.length <= 120); assert.ok(r.split(',').every((x) => refs.includes(x)));
  assert.equal(J("concRefCurto(['a','b#1'])"), 'a,b#1');
});

// ---------- achados da revisão independente (16/12/2026) ----------

test('troca de restaurante: o extrato do anterior é descartado, e a resposta que chega atrasada também', async () => {
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: -250, descricao: 'BOLETO' }]);
  a.avaliar("ORG={id:'orgA'};concState.org='orgA';concState.em=Date.now();concState.sel={t:1};concState.lote={id:'x',ids:[],feito:[]};finConciliacao();");
  assert.equal(J('!!concState.dados'), true, 'mesmo restaurante: mantém');
  a.avaliar("ORG={id:'orgB'};finConciliacao();");
  assert.deepEqual(J('[concState.dados,Object.keys(concState.sel).length,concState.lote,concState.org]'), [null, 0, null, 'orgB']);
  // resposta do restaurante A chegando depois da troca para o B
  a.avaliar("ORG={id:'orgA'};concState.dados={conexoes:[],transacoes:[{id:'a1',data:'2026-12-01',valor:-1,descricao:'A'}]};var __p=concCarregar();ORG={id:'orgB'};concState.dados=null;");
  await a.avaliar('__p');
  assert.equal(J('concState.dados'), null, 'a lista do restaurante A não entra na tela do B');
  a.avaliar('ORG=null;concState.org="";');
});

test('a nuvem troca o DB com a tela aberta: conciliar marca o lançamento de agora, com baixa e ajuste', async () => {
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-05', valor: -262.34, descricao: 'BOLETO' }]);
  a.avaliar('DB.lancamentos=JSON.parse(JSON.stringify(DB.lancamentos));');   // o que o cloudPoll faz: objetos novos, sem redesenhar a conciliação
  await a.avaliar("concAceitar('t',concState.cands[0],{campo:'juros',valor:12.34})");
  assert.deepEqual(J('DB.lancamentos[0].liquidacoes[0].conc'), { tx: 't', data: '2026-12-05', pg: 1, aj: { campo: 'juros', valor: 12.34 } });
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].juros'), 12.34);
  assert.equal(J('Object.keys(concState.prob).length'), 0);
  // lançamento que sumiu na troca: não concilia nada
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: -250, descricao: 'BOLETO' }]);
  a.avaliar('DB.lancamentos=[];'); await a.avaliar("concAceitar('t')");
  assert.equal(J("concTx('t').conc_tipo"), null); assert.equal(J('__cham.length'), 0);
});

test('lote com o DB trocado e o resumo aberto: resolve linha e lançamento de novo', async () => {
  novo([P('u', 111, '2026-12-01')], [{ id: 'tu', data: '2026-12-01', valor: -111, descricao: 'BOLETO' }]);
  a.avaliar("concState.sel={tu:1};window._concLote=concLotePlano();DB.lancamentos=JSON.parse(JSON.stringify(DB.lancamentos));");
  await a.avaliar('concLoteAplicar(false)');
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].conc.pg'), 1); assert.equal(J('DB.lancamentos[0].liquidacoes[0].pago'), true);
});

test('receita lançada a partir do extrato já é o que entrou na conta: sem taxa de cartão e sem prazo', () => {
  novo([], [{ id: 't', data: '2026-12-03', valor: 980, descricao: 'CIELO VENDAS CREDITO' }]);
  const r = J(`(function(){DB.fin.meios=[{id:'mrCred',nome:'Cartão de Crédito',taxa:3.2,prazo:30}];DB.fin.receitaBruta=true;
    var sub=(DB.categorias[R].subs||[]).indexOf('Cartão de Crédito')>=0?'Cartão de Crédito':(DB.categorias[R].subs.push('Cartão de Crédito'),'Cartão de Crédito');
    var n=concNovoLanc(concTx('t'),{data:'2026-12-03',valor:980,grupo:R,sub:sub,forma:'Cartão de Crédito'}).novo;DB.lancamentos.push(n);
    var manual={id:'m1',data:'2026-12-03',grupo:R,sub:sub,descricao:'venda',valor:1000,forma:'Cartão de Crédito'};
    return {taxaBanco:taxasRecebimento([n]).total,caixa:liqDe(n)[0],taxaManual:taxasRecebimento([manual]).total};})()`);
  assert.equal(r.taxaBanco, 0); assert.equal(r.caixa.valor, 980); assert.equal(r.caixa.data, '2026-12-03');
  assert.equal(r.taxaManual, 32, 'venda lançada à mão continua pagando a taxa');
  a.avaliar('DB.fin.meios=[];');
});

test('receita à vista em meio com taxa: o candidato vale o líquido, que é o que o banco credita, e não se "corrige" o valor dela', async () => {
  a.avaliar("DB.fin.meios=[{id:'mrPix',nome:'PIX',taxa:1,prazo:0}];DB.fin.receitaBruta=true;if(DB.categorias[R].subs.indexOf('PIX')<0)DB.categorias[R].subs.push('PIX');");
  novo([{ id: 'v', data: '2026-12-01', grupo: J('R'), sub: 'PIX', descricao: 'Venda balcão', valor: 1000, forma: 'PIX' }], [{ id: 't', data: '2026-12-01', valor: 990, descricao: 'PIX RECEBIDO', complemento: '0123' }]);
  assert.equal(J('concState.cands[0].valor'), 990);
  assert.equal(sug('t').ref, 'v');
  await a.avaliar("concAceitar('t')");
  assert.equal(J('DB.lancamentos[0].valor'), 1000, 'o DRE continua com o bruto');
  a.avaliar('DB.fin.meios=[];');
});

test('baixa desfeita em Contas a Pagar depois da conciliação: cai em A conferir e dá para dar baixa de novo', async () => {
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-03', valor: -250, descricao: 'BOLETO' }]);
  await a.avaliar("concAceitar('t')");
  a.avaliar("baixaDesfazer(['p1'],0);concRender();");
  assert.equal(J('concState.prob.t.tipo'), 'reaberta');
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].conc.pg'), null, 'deixou de ser "paga pela conciliação"');
  // a pessoa paga de novo à mão e depois desfaz a conciliação: a parcela que ela pagou continua paga
  a.avaliar("baixaAplicar([{ids:['p1'],idx:0}],'PIX','2026-12-04');concRender();");
  assert.equal(J('Object.keys(concState.prob).length'), 0);
  await a.avaliar("concDesfazer('t')");
  assert.equal(J('DB.lancamentos[0].liquidacoes[0].pago'), true);
  // e o caminho do botão "Dar baixa de novo"
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-03', valor: -250, descricao: 'BOLETO' }]);
  await a.avaliar("concAceitar('t')"); a.avaliar("baixaDesfazer(['p1'],0);concRender();");
  await a.avaliar("concRemarcar('t')");
  assert.deepEqual(J("[DB.lancamentos[0].liquidacoes[0].pago,DB.lancamentos[0].liquidacoes[0].conc.pg,baixaDe('p1',0).data,Object.keys(concState.prob).length]"), [true, 1, '2026-12-03', 0]);
});

test('Desfazer o lote só devolve o que o lote fez: linha refeita à mão depois fica como está', async () => {
  novo([P('u', 111, '2026-12-01')], [{ id: 'tu', data: '2026-12-01', valor: -111, descricao: 'BOLETO' }, { id: 'tp', data: '2026-12-01', valor: 45, descricao: 'PIX RECEBIDO', complemento: '0123' }]);
  a.avaliar("DB.fin.concRegras={'pix recebido':{grupo:R,sub:RS,forma:'PIX'}};concState.sel={tu:1,tp:1};concRender();window._concLote=concLotePlano();");
  await a.avaliar('concLoteAplicar(false)');
  assert.equal(J('concState.lote.feito.length'), 2);
  // a pessoa desfaz a linha do PIX (excluindo o lançamento do lote) e lança de novo à mão, em outra categoria
  await a.avaliar("concDesfazer('tp',{excluir:true})");
  a.avaliar("var r=concNovoLanc(concTx('tp'),{data:'2026-12-01',valor:45,grupo:R,sub:RS,descricao:'à mão'});DB.lancamentos.push(r.novo);var t=concTx('tp');t.conc_tipo=r.conc_tipo;t.conc_ref=r.conc_ref;concRender();");
  a.avaliar('uxConfirma=function(o,ok){return ok();};__cham=[];'); await a.avaliar('concLoteDesfazer()'); await espera();
  assert.equal(J("DB.lancamentos.filter(function(l){return l.descricao==='à mão';}).length"), 1, 'o lançamento feito à mão não é do lote');
  assert.equal(J("concTx('tp').conc_tipo"), 'lanc');
  assert.equal(J("concTx('tu').conc_tipo"), null, 'o que o lote fez e ninguém mexeu volta');
  assert.deepEqual(J('__cham.map(function(c){return c.acao+":"+c.ids.join(",");})'), ['desconciliar:tu']);
});

test('linha com lançamento do Flow de mesmo valor é pagamento, não "possível transferência"', () => {
  novo([P('p1', 500, '2026-12-01', { fornecedor: 'Frigorifico Boi Gordo' })], [
    { id: 's', data: '2026-12-01', valor: -500, descricao: 'PIX ENVIADO', complemento: 'FRIGORIFICO BOI GORDO' },
    { id: 'e', data: '2026-12-02', valor: 500, descricao: 'PIX RECEBIDO', complemento: '0999', conexao_id: 'c2' }]);
  assert.equal(sug('s').ref, 'p1#0'); assert.deepEqual(J('concState.pares'), {});
  a.avaliar("concState.sel={s:1};"); assert.equal(J('concLotePlano().conc.length'), 1);
});

test('categoria provável não casa pedaço de palavra e nunca entra no lote sem ter sido aprendida', () => {
  a.avaliar("var __g=Object.keys(DB.categorias).filter(function(g){return grupoTipo(g)!=='receita';});DB.categorias[__g[0]].subs=['Descartáveis de cozinha','Energia Elétrica','Gás','Água / Esgoto','Telefonia / Internet','Tarifas Bancárias'];");
  novo([], [['COMPRA CARTAO DEB SUPERMERCADO', ''], ['SERVICE CHARGE', ''], ['PAGTO TITULO SALAO GASPAR', ''], ['TED ENVIADA', 'PARAGUAI IMPORT'], ['TRANSF ULTIMA PARCELA', ''], ['PAGTO BOLETO INTIMUS', ''], ['TARIFA PACOTE SERVICOS', ''], ['PAGTO CONTA ENERGIA ELETRICA', '']].map(([d, c], i) => ({ id: 'k' + i, data: '2026-12-01', valor: -10 - i, descricao: d, complemento: c })));
  const r = J("concState.dados.transacoes.map(function(t){var p=concLancPadrao(t);return [p.origem,p.origem==='palavra'?p.sub:'',p.certo];})");
  assert.deepEqual(r.slice(0, 6).map((x) => x[0]), ['padrao', 'padrao', 'padrao', 'padrao', 'padrao', 'padrao'], 'cartão × descartáveis, charge × RGE, Gaspar × gás, Paraguai × água, última × TIM');
  assert.deepEqual(r.slice(6), [['palavra', 'Tarifas Bancárias', false], ['palavra', 'Energia Elétrica', false]]);
  a.avaliar("concState.sel={k6:1,k7:1};"); const pl = J('(function(){var p=concLotePlano();return [p.lancar.length,p.fora.map(function(x){return x.motivo;})];})()');
  assert.equal(pl[0], 0); assert.match(pl[1][0], /categoria provável \(Tarifas Bancárias\)/);
  a.avaliar('DB.categorias[__g[0]].subs=[GS];');
});

test('marcar de novo um boleto de 14 itens remonta os 14, não só os que cabem em conc_ref', async () => {
  const itens = []; let soma = 0; for (let i = 1; i <= 14; i++) { const v = 10 + i; soma += v; itens.push(P('item' + String(i).padStart(3, '0'), v, '2026-12-01', { nfe: '777' })); }
  novo(itens, [{ id: 't', data: '2026-12-01', valor: -soma, descricao: 'PAGAMENTO DE BOLETO' }]);
  await a.avaliar("concAceitar('t')");
  a.avaliar("DB.lancamentos.forEach(function(l){delete l.liquidacoes[0].conc;});concRender();");   // a marca se perdeu (nota regravada)
  assert.equal(J('concState.prob.t.tipo'), 'semMarca'); assert.ok(J('concState.prob.t.its.length') < 14);
  await a.avaliar("concRemarcar('t')");
  assert.equal(J('(concIndiceFlow().get("t")||[]).length'), 14);
  // quando não fecha com o banco, não remarca pela metade
  novo([P('x1', 100, '2026-12-01'), P('x2', 60, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: -160, descricao: 'BOLETO', conc_tipo: 'liq', conc_ref: 'x1#0' }]);
  await a.avaliar("concRemarcar('t')");
  assert.equal(J('(concIndiceFlow().get("t")||[]).length'), 0);
});

test('desfazer transferência com a outra ponta fora do período: as duas voltam no banco', async () => {
  novo([], [{ id: 'e', data: '2026-12-01', valor: 800, descricao: 'TRANSF RECEBIDA', conexao_id: 'c2', conc_tipo: 'ignorado', conc_ref: 'transf:c1:sForaDoPeriodo' }]);
  await a.avaliar("concDesfazer('e')");
  assert.deepEqual(J('__cham[0].ids'), ['e', 'sForaDoPeriodo']);
});

test('parcela paga com atraso: o candidato usa a data da baixa, que é quando o banco debitou', () => {
  const l = P('p1', 250, '2026-11-20');
  novo([l], [{ id: 't', data: '2026-12-01', valor: -250, descricao: 'PAGAMENTO DE BOLETO' }]);
  assert.equal(sug('t'), null, 'em aberto, 11 dias do vencimento: sem sugestão');
  a.avaliar("baixaAplicar([{ids:['p1'],idx:0}],'Boleto','2026-12-01');concRender();");
  assert.equal(sug('t').ref, 'p1#0');
  assert.deepEqual(J('[concState.cands[0].data,concState.cands[0].venc]'), ['2026-12-01', '2026-11-20']);
});

test('lançamento à vista já conciliado que ganha parcela depois não volta a ser candidato', () => {
  novo([V('v', 80, '2026-12-01', { conc: { tx: 't1', data: '2026-12-01' }, liquidacoes: [{ data: '2026-12-31', valor: 80, pago: false }] })], [{ id: 't1', data: '2026-12-01', valor: -80, descricao: 'X', conc_tipo: 'lanc', conc_ref: 'v' }, { id: 't2', data: '2026-12-30', valor: -80, descricao: 'Y' }]);
  assert.equal(J('concState.cands.length'), 0); assert.equal(sug('t2'), null);
});

test('desconto maior que a parcela não deixa a cobrança negativa; em grupo, o ajuste vai na maior', async () => {
  novo([P('a', 30, '2026-12-01'), P('b', 200, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: -180, descricao: 'PIX ENVIADO' }]);
  a.avaliar("var fs=concState.cands.filter(function(c){return c.tipo==='liq';});window.__g={tipo:'grupo',multi:true,itens:fs,ref:'a#0,b#0',data:'2026-12-01',valor:-230,nome:'2 lançamentos',rec:false};");
  await a.avaliar("concAceitar('t',window.__g,{campo:'desconto',valor:50})");
  assert.deepEqual(J('[DB.lancamentos[0].liquidacoes[0].desconto||0,DB.lancamentos[1].liquidacoes[0].desconto]'), [0, 50]);
  assert.ok(J('DB.lancamentos.every(function(l){return liqCobr(l.liquidacoes[0])>0;})'));
});

// ----- Favorecidos aprendidos: lista, edição e exclusão do que a conciliação guardou -----
const TXF = [
  { id: 'j', data: '2026-12-02', valor: -150, descricao: 'PIX ENVIADO', complemento: 'JOAQUIM DIARISTA SOUZA' },
  { id: 'b', data: '2026-12-02', valor: -90, descricao: 'PIX ENVIADO', complemento: 'BERENICE OUTRA' },
  { id: 'r', data: '2026-12-02', valor: 300, descricao: 'PIX RECEBIDO', complemento: '' },
];
const KJ = 'pix enviado | joaquim diarista souza';
const regrasF = () => a.avaliar("DB.fin.concRegras={'pix enviado':{grupo:G,sub:GS,forma:'PIX'},'pix enviado | joaquim diarista souza':{grupo:G,sub:GS,forma:'PIX',fornecedor:'Joaquim',descricao:'Diária'},'pix recebido':{grupo:R,sub:RS,forma:'PIX'}};");
// outro grupo de despesa com subcategoria, e um grupo de despesa sem subcategoria nenhuma (criado só para o teste)
const G2 = J("Object.keys(DB.categorias).filter(function(g){return grupoTipo(g)!=='receita'&&g!==G&&(DB.categorias[g].subs||[]).length;})[0]");
const S2 = J(`DB.categorias[${JSON.stringify(G2)}].subs[0]`);
a.avaliar("DB.categorias['Grupo sem sub (teste)']={tipo:'despesa',subs:[]};");
const padrao = (id) => J(`(function(){var p=concLancPadrao(concTx(${JSON.stringify(id)}));return [p.grupo,p.sub,p.origem,p.certo];})()`);

test('favorecidos: a lista separa nome e tipo de linha, põe favorecido antes de regra geral e busca sem acento', () => {
  novo([], TXF); regrasF();
  assert.deepEqual(J("concRegrasLista('').map(function(x){return [x.nome,x.linha,x.geral,x.semCat,x.contra,x.sent];})"), [
    ['joaquim diarista souza', 'pix enviado', false, false, false, 'pag'], ['', 'pix enviado', true, false, false, 'pag'], ['', 'pix recebido', true, false, false, 'rec']]);
  assert.deepEqual(J("concRegrasLista('JOAQUÍM').map(function(x){return x.k;})"), [KJ]);
  assert.deepEqual(J("concRegrasLista('diaria').map(function(x){return x.k;})"), [KJ], 'busca também na descrição guardada');
  assert.deepEqual(J("concRegrasLista('nada disso')"), []);
  a.avaliar("DB.fin.concRegras.lixo=null;DB.fin.concRegras.texto='x';DB.fin.concRegras.lista=[1,2];");
  assert.equal(J("concRegrasLista('').length"), 3, 'entrada estragada não quebra a lista');
  assert.equal(J("concRegraGravar('texto',{grupo:G,sub:GS})"), false, 'entrada estragada não é editável');
});

test('favorecidos: editar troca o que o Flow propõe na próxima linha e não mexe em lançamento já feito', () => {
  novo([V('feito', 150, '2026-11-02', { fornecedor: 'Joaquim', fromBanco: 'antiga' })], TXF); regrasF();
  const antes = J('JSON.stringify(DB.lancamentos)');
  assert.deepEqual(padrao('j'), [J('G'), J('GS'), 'regra', true]);
  assert.equal(J(`concRegraGravar(${JSON.stringify(KJ)},{grupo:${JSON.stringify(G2)},sub:${JSON.stringify(S2)},forma:'Transferência',fornecedor:'  Joaquim Souza ',descricao:' Diarista ',sent:'pag'})`), true);
  const p = J("(function(){var p=concLancPadrao(concTx('j'));return [p.grupo,p.sub,p.forma,p.fornecedor,p.descricao,p.origem,p.certo];})()");
  assert.deepEqual(p, [G2, S2, 'Transferência', 'Joaquim Souza', 'Diarista', 'regra', true]);
  assert.equal(J(`DB.fin.concRegras[${JSON.stringify(KJ)}].sent`), 'pag');
  assert.equal(J('JSON.stringify(DB.lancamentos)'), antes, 'o lançamento antigo fica como estava');
  assert.deepEqual(padrao('b'), [J('G'), J('GS'), 'regra-geral', false], 'o outro favorecido não é afetado');
  assert.equal(J("Object.keys(DB.fin.concRegras).length"), 3, 'editar não cria chave nova');
});

test('favorecidos: editar recusa grupo que não existe, chave que não existe, subcategoria de outro grupo e grupo do sentido errado', () => {
  novo([], TXF); regrasF();
  const antes = J('JSON.stringify(DB.fin.concRegras)');
  const g = (o) => J(`concRegraGravar(${JSON.stringify(KJ)},${o})`);
  assert.equal(g("{grupo:'Grupo que não existe',sub:'x'}"), false);
  assert.equal(J("concRegraGravar('pix enviado | ninguem',{grupo:G,sub:GS})"), false);
  assert.equal(J("concRegraGravar('',{grupo:G,sub:GS})"), false);
  assert.equal(g('null'), false);
  assert.equal(g("{grupo:G,sub:'Subcategoria de outro grupo'}"), false, 'subcategoria que não é do grupo');
  assert.equal(g("{grupo:G,sub:''}"), false, 'grupo com subcategorias exige uma');
  assert.equal(g("{grupo:R,sub:RS,sent:'pag'}"), false, 'grupo de receita numa linha de saída');
  assert.equal(g("{grupo:G,sub:GS,sent:'rec'}"), false, 'grupo de despesa numa linha de entrada');
  assert.equal(J('JSON.stringify(DB.fin.concRegras)'), antes, 'nada mudou');
  assert.equal(g("{grupo:'Grupo sem sub (teste)',sub:'',sent:'pag'}"), true, 'grupo sem subcategoria aceita vazio');
  assert.deepEqual(padrao('j'), ['Grupo sem sub (teste)', '', 'regra', true]);
});

test('favorecidos: subcategoria que deixou de existir no grupo tira a certeza da regra e a linha fica fora do lote', () => {
  novo([], TXF); regrasF();
  a.avaliar("concState.sel={j:1};concRender();window._concLote=concLotePlano();");
  assert.deepEqual(J("window._concLote.lancar.map(function(x){return x.t.id;})"), ['j'], 'com a regra sã, a linha entra no lote');
  a.avaliar(`DB.fin.concRegras[${JSON.stringify(KJ)}].sub='Subcategoria apagada';`);
  assert.deepEqual(padrao('j'), [J('G'), '', 'regra', false], 'mantém o grupo, sem subcategoria e sem certeza');
  a.avaliar(`DB.fin.concRegras[${JSON.stringify(KJ)}]={grupo:${JSON.stringify(G2)},sub:GS,forma:'PIX'};`);   // o que uma mescla campo a campo pode produzir: grupo de um, subcategoria do outro
  assert.equal(padrao('j')[3], false);
  assert.equal(J(`concRegrasLista('').find(function(x){return x.k===${JSON.stringify(KJ)};}).semCat`), true, 'a lista avisa');
  a.avaliar("window._concLote=concLotePlano();");
  assert.deepEqual(J("[window._concLote.lancar.length,window._concLote.fora.map(function(x){return x.t.id;})]"), [0, ['j']]);
});

test('favorecidos: excluir o favorecido devolve a linha para a regra geral; excluir a geral deixa sem categoria conhecida', () => {
  novo([], TXF); regrasF();
  a.avaliar("concState.sel={j:1,r:1};concRender();window._concLote=concLotePlano();");
  assert.deepEqual(J("window._concLote.lancar.map(function(x){return x.t.id;}).sort()"), ['j', 'r'], 'antes de excluir, as duas linhas entram no lote');
  assert.equal(J(`concRegraApagar(${JSON.stringify(KJ)})`), true);
  assert.deepEqual(padrao('j').slice(2), ['regra-geral', false]);
  assert.equal(J(`concRegraApagar(${JSON.stringify(KJ)})`), false, 'excluir de novo não faz nada');
  assert.equal(J("concRegraApagar('pix enviado')"), true);
  assert.equal(padrao('j')[3], false);
  assert.ok(padrao('j')[2].indexOf('regra') < 0);
  assert.deepEqual(J("concRegrasLista('').map(function(x){return x.k;})"), ['pix recebido'], 'a regra de recebimento continua');
  assert.equal(J("concRegraApagar('toString')"), false, 'nome de método do objeto não é regra');
  a.avaliar("window._concLote=concLotePlano();");
  assert.deepEqual(J("[window._concLote.lancar.map(function(x){return x.t.id;}),window._concLote.fora.map(function(x){return x.t.id;})]"), [['r'], ['j']], 'sem a regra, a linha sai do lote');
});

test('favorecidos: sentido da regra vem do que foi aprendido, depois do extrato aberto, depois do grupo guardado', () => {
  novo([], TXF.concat([{ id: 'e', data: '2026-12-03', valor: 80, descricao: 'TRANSFERENCIA PIX', complemento: 'MARIA SILVA' }, { id: 's', data: '2026-12-03', valor: -80, descricao: 'TRANSFERENCIA PIX', complemento: 'MARIA SILVA' }]));
  a.avaliar(`DB.fin.concRegras={
    'pix enviado | joaquim diarista souza':{grupo:'Grupo apagado',sub:'Sub',forma:'PIX'},
    'pix recebido':{grupo:R,sub:RS,forma:'PIX'},
    'pix enviado | berenice outra':{grupo:R,sub:RS,forma:'PIX'},
    'tarifa avulsa':{grupo:'Grupo apagado',sub:''},
    'tarifa conhecida':{grupo:G,sub:GS},
    'tarifa marcada':{grupo:G,sub:GS,sent:'?'},
    'boleto aprendido':{grupo:'Grupo apagado',sub:'',sent:'rec'},
    'transferencia pix | maria silva':{grupo:R,sub:RS}};`);
  const s = (k) => J(`concRegraSentido(${JSON.stringify(k)})`);
  assert.equal(s(KJ), 'pag', 'grupo apagado: vale a linha do extrato');
  assert.equal(s('pix recebido'), 'rec');
  assert.equal(s('pix enviado | berenice outra'), 'pag', 'o extrato vale mais que o grupo guardado');
  assert.equal(s('tarifa avulsa'), '', 'sem grupo e sem linha no extrato: não dá para saber');
  assert.equal(s('tarifa conhecida'), 'pag', 'regra antiga fora do extrato: vale o tipo do grupo');
  assert.equal(s('tarifa marcada'), '', 'editada sem saber o sentido: o grupo guardado não prende a próxima edição');
  assert.equal(s('boleto aprendido'), 'rec', 'o que a linha ensinou vale mesmo com o grupo apagado');
  assert.equal(s('transferencia pix | maria silva'), '', 'a mesma chave entra e sai no extrato: não restringe');
  assert.equal(s('não existe'), '');
  const L = J("concRegrasLista('').reduce(function(o,x){o[x.k]=[x.semCat,x.contra];return o;},{})");
  assert.deepEqual(L[KJ], [true, false]);
  assert.deepEqual(L['pix enviado | berenice outra'], [false, true], 'grupo de receita numa linha de saída é avisado');
  assert.deepEqual(L['pix recebido'], [false, false]);
  assert.deepEqual(padrao('b').slice(2), ['padrao', false], 'e o leitor de fato não usa essa regra');
});

test('favorecidos: aprender pela linha guarda o sentido, e editar sem saber o sentido marca a regra', async () => {
  novo([], TXF);
  a.avaliar("concAprender(concTx('j'),{grupo:G,sub:GS,forma:'PIX',fornecedor:'J',descricao:'D'});concAprender(concTx('r'),{grupo:R,sub:RS,forma:'PIX',fornecedor:'',descricao:'P'});");
  assert.deepEqual(J(`[DB.fin.concRegras[${JSON.stringify(KJ)}].sent,DB.fin.concRegras['pix recebido'].sent]`), ['pag', 'rec']);
  a.avaliar("DB.fin.concRegras['tarifa avulsa']={grupo:'Grupo apagado',sub:''};");
  assert.equal(J("concRegraGravar('tarifa avulsa',{grupo:R,sub:RS,sent:''})"), true, 'sem sentido conhecido, aceita qualquer tipo de grupo');
  assert.equal(J("DB.fin.concRegras['tarifa avulsa'].sent"), '?');
  assert.equal(J("concRegraSentido('tarifa avulsa')"), '', 'e a próxima edição continua oferecendo os dois tipos');
});

test('favorecidos: a janela lista e filtra, e nenhum texto guardado sai sem escape', () => {
  novo([], TXF); regrasF();
  a.avaliar('concRegrasAbrir()');
  assert.equal(J("window._concRg.length"), 3);
  a.avaliar("concRegrasFiltra('joaquim')");
  assert.deepEqual(J('window._concRg'), [KJ]);
  a.avaliar("concRegrasFiltra('')");
  assert.ok(J("concRegrasRows('').indexOf('JOAQUIM DIARISTA SOUZA')>=0"));
  a.avaliar("DB.fin.concRegras={'pix <i>linha | <b>nome':{grupo:'<u>grupo',sub:'<s>sub',forma:'<em>forma',fornecedor:'<p>forn',descricao:'x'}};");
  const h = J("concRegrasRows('')");
  for (const cru of ['<b>nome', '<B>NOME', '<i>linha', '<u>grupo', '<s>sub', '<em>forma', '<p>forn']) assert.equal(h.indexOf(cru), -1, 'saiu sem escape: ' + cru);
  for (const esc of ['&lt;B&gt;NOME', '&lt;i&gt;linha', '&lt;u&gt;grupo', '&lt;s&gt;sub', '&lt;em&gt;forma', '&lt;p&gt;forn']) assert.ok(h.indexOf(esc) >= 0, 'faltou na lista: ' + esc);
});

// ----- PDV integrado: a entrada do banco casa com a venda do PDV; o extrato não cria receita (duplicaria a venda) -----
a.avaliar("var __modal='',__toasts=[];modal=function(h){__modal=String(h);};toast=function(m){__toasts.push(String(m));};closeModal=function(){__modal='';};");
const vendaPdv = (id, data, valor, marca = 'fromPdvLegal', extra = {}) => ({ id, data, grupo: J('R'), sub: J('RS'), descricao: 'Vendas PDV · ' + id, valor, forma: 'Cartão de Débito', [marca]: true, ...extra });
const linhaHTML = (id) => J(`concLinhaHTML(concTx(${JSON.stringify(id)}))`);
const TXP = [
  { id: 'antes', data: '2027-01-01', valor: 300, descricao: 'PIX RECEBIDO', complemento: '0001' },
  { id: 'dia', data: '2027-01-02', valor: 410, descricao: 'PIX RECEBIDO', complemento: '0002' },
  { id: 'depois', data: '2027-01-05', valor: 520, descricao: 'CRED CARTAO DEBITO' },
  { id: 'saida', data: '2027-01-05', valor: -80, descricao: 'TARIFA PACOTE SERVICOS' },
];

test('PDV integrado: sem venda do PDV ainda (integração marcada para depois), o extrato segue podendo lançar receita', () => {
  novo([V('d1', 50, '2027-01-03')], TXP);
  assert.equal(J('concPdvDesde()'), '');
  assert.deepEqual(TXP.map((t) => J(`concPdvTrava(concTx('${t.id}'))`)), [false, false, false, false]);
  assert.match(linhaHTML('depois'), /concLancar\('depois'\)/);
});

test('PDV integrado: a trava vale do dia da primeira venda do PDV em diante, só para entradas', () => {
  novo([vendaPdv('p2', '2027-01-04', 900), vendaPdv('p1', '2027-01-02', 700), V('d1', 50, '2027-01-03')], TXP);
  assert.equal(J('concPdvDesde()'), '2027-01-02');
  assert.deepEqual(TXP.map((t) => J(`concPdvTrava(concTx('${t.id}'))`)), [false, true, true, false]);
  assert.match(linhaHTML('antes'), /concLancar\('antes'\)/, 'entrada de antes da integração continua podendo ser lançada');
  assert.match(linhaHTML('saida'), /concLancar\('saida'\)/, 'despesa nunca é travada');
  for (const id of ['dia', 'depois']) {
    const h = linhaHTML(id);
    assert.doesNotMatch(h, /concLancar\(/, id + ': sem botão Lançar');
    assert.match(h, new RegExp(`concEscolher\\('${id}'\\)`)); assert.match(h, /concTransf\(/); assert.match(h, /concIgnorar\(/);
    assert.match(h, /A receita entra pelo/);
  }
});

test('PDV integrado: toda integração conta (a marca que cada uma deixa no lançamento)', () => {
  for (const marca of J('CONC_PDV_MARCAS')) {
    novo([vendaPdv('p1', '2027-01-02', 700, marca)], TXP);
    assert.equal(J("concPdvTrava(concTx('depois'))"), true, marca);
  }
  assert.equal(J('CONC_PDV_MARCAS.length'), 8);
  novo([{ ...vendaPdv('p1', '2027-01-02', 700), fromPdvLegal: undefined, fromBanco: 'x' }], TXP);
  assert.equal(J("concPdvTrava(concTx('depois'))"), false, 'receita lançada pelo banco ou à mão não liga a trava');
});

test('PDV integrado: venda que entrou pela API (fromApi) também liga a trava', () => {
  novo([vendaPdv('a1', '2027-01-02', 700, 'fromApi', { apiChave: 'dia-2027-01-02' })], TXP);
  assert.equal(J('concPdvDesde()'), '2027-01-02');
  assert.deepEqual(TXP.map((t) => J(`concPdvTrava(concTx('${t.id}'))`)), [false, true, true, false]);
  assert.doesNotMatch(linhaHTML('depois'), /concLancar\(/);
});

test('PDV integrado: Lançar é recusado com aviso e não abre a janela; nada é criado', () => {
  novo([vendaPdv('p1', '2027-01-02', 700)], TXP);
  a.avaliar("__modal='';__toasts=[];DB.fin.pdvNome='PDV Demo';concLancar('depois');");
  assert.equal(J('__modal'), ''); assert.match(J('__toasts[0]'), /entra pelo PDV Demo/); assert.match(J('__toasts[0]'), /duplicaria/);
  assert.equal(J('DB.lancamentos.length'), 1); assert.equal(J('__cham.length'), 0);
  a.avaliar("__modal='';concLancar('saida');"); assert.match(J('__modal'), /Lançar a partir do extrato/, 'despesa abre a janela normalmente');
  a.avaliar("__modal='';concLancar('antes');"); assert.match(J('__modal'), /Lançar a partir do extrato/, 'entrada de antes da integração também');
  a.avaliar("delete DB.fin.pdvNome;__modal='';");
});

test('PDV integrado: a janela Escolher não oferece Criar lançamento, e a linha com sugestão não promete criar', () => {
  novo([vendaPdv('p1', '2027-01-02', 410)], TXP);
  assert.equal(sug('dia').ref, 'p1', 'a venda do PDV é a sugestão da entrada do banco');
  assert.doesNotMatch(linhaHTML('dia'), /criar um novo/);
  a.avaliar("__modal='';concEscolher('depois');");
  assert.match(J('__modal'), /Casar com um lançamento do Flow/); assert.doesNotMatch(J('__modal'), /conc_criar/);
  a.avaliar("__modal='';concEscolher('saida');"); assert.match(J('__modal'), /conc_criar/, 'despesa continua podendo criar');
  a.avaliar("__modal='';concEscolher('antes');"); assert.match(J('__modal'), /conc_criar/);
  assert.match(J("concEscolherRows([],'zzz','depois')"), /Daqui não se cria receita/);
  assert.match(J("concEscolherRows([],'zzz','saida')"), /Criar lançamento/);
  a.avaliar("__modal='';");
});

test('PDV integrado: casar a entrada do banco com a venda do PDV concilia sem criar lançamento', async () => {
  novo([vendaPdv('p1', '2027-01-02', 410)], TXP);
  await a.avaliar("concAceitar('dia')");
  assert.equal(J('DB.lancamentos.length'), 1); assert.equal(J("DB.lancamentos[0].conc.tx"), 'dia'); assert.equal(J("concTx('dia').conc_tipo"), 'lanc');
});

test('PDV integrado: o lote não lança receita mesmo com categoria aprendida; despesa aprendida segue no lote', async () => {
  novo([vendaPdv('p1', '2027-01-02', 700)], TXP);
  a.avaliar("DB.fin.concRegras={'pix recebido':{grupo:R,sub:RS,forma:'PIX'},'cred cartao debito':{grupo:R,sub:RS,forma:'Cartão de Débito'},'tarifa pacote servicos':{grupo:G,sub:GS,forma:'Débito'}};concState.sel={antes:1,dia:1,depois:1,saida:1};");
  const pl = J('(function(){var p=concLotePlano();return {lancar:p.lancar.map(function(x){return x.t.id;}).sort(),fora:p.fora.map(function(x){return [x.t.id,x.motivo];})};})()');
  assert.deepEqual(pl.lancar, ['antes', 'saida']);
  assert.deepEqual(pl.fora.map((x) => x[0]).sort(), ['depois', 'dia']); assert.match(pl.fora[0][1], /a receita entra pelo/);
  // plano feito antes de a primeira venda do PDV chegar: na hora de aplicar, a receita já não é criada
  novo([], TXP);
  a.avaliar("DB.fin.concRegras={'cred cartao debito':{grupo:R,sub:RS,forma:'Cartão de Débito'},'tarifa pacote servicos':{grupo:G,sub:GS,forma:'Débito'}};concState.sel={depois:1,saida:1};window._concLote=concLotePlano();");
  assert.equal(J('window._concLote.lancar.length'), 2);
  a.ctx.__v = JSON.stringify(vendaPdv('p9', '2027-01-03', 123)); a.avaliar('DB.lancamentos.push(JSON.parse(__v));');
  await a.avaliar('concLoteAplicar(false)');
  assert.deepEqual(J('DB.lancamentos.filter(function(l){return l.fromBanco;}).map(function(l){return l.fromBanco;})'), ['saida']);
  assert.equal(J("concTx('depois').conc_tipo"), null);
  a.avaliar('DB.fin.concRegras={};');
});

// ----- várias linhas do banco para UMA venda (o PDV lança um total por dia e forma; o banco credita em várias linhas) -----
// l.concPartes=[{tx,data,valor}] na receita à vista; a venda segue aparecendo pelo que resta; l.concFim = fechada com diferença.
const vendaDia = (id, valor, extra = {}) => ({ id, data: '2027-01-04', grupo: J('R'), sub: J('RS'), descricao: 'Vendas PDV · PIX', valor, forma: 'PIX', meioId: 'mrPix', fromPdvLegal: true, ...extra });
const pix = (id, valor, extra = {}) => ({ id, data: '2027-01-04', valor, descricao: 'PIX RECEBIDO', complemento: id, ...extra });
const partes = (id) => J(`(function(){var l=DB.lancamentos.find(function(x){return x.id===${JSON.stringify(id)};});return l&&l.concPartes?l.concPartes.map(function(p){return [p.tx,p.valor];}):null;})()`);
const lanc = (id, campo) => J(`(function(){var l=DB.lancamentos.find(function(x){return x.id===${JSON.stringify(id)};});return l?l[${JSON.stringify(campo)}]:'sumiu';})()`);
const marcar = (...ids) => a.avaliar(`concState.sel=${JSON.stringify(Object.fromEntries(ids.map((i) => [i, true])))};concRender();`);
const casarVarias = async (venda, fechar = false) => { a.avaliar("__modal='';__toasts=[];concVarias();"); const i = J(`(window._concVOps||[]).findIndex(function(o){return o.c.ref===${JSON.stringify(venda)};})`); assert.ok(i >= 0, 'a venda ' + venda + ' aparece na janela'); await a.avaliar(`concVariasAplicar(${i},${fechar})`); await espera(); };
const cand = (id) => J(`(function(){var c=concCandidatos().find(function(x){return x.ref===${JSON.stringify(id)};});return c?{valor:c.valor,parcial:!!c.parcial,nome:c.nome,tipo:c.tipo}:null;})()`);
const opcoesAjuste = () => [...J('__modal').matchAll(/name="conc_aj" value="([^"]*)"/g)].map((m) => m[1]);
const escolherAjuste = async (campo) => { await a.avaliar(`concAjusteOk(${JSON.stringify(campo)})`); await espera(); };   // o DOM dos testes não guarda a opção marcada: a escolha vai direto

test('várias linhas: três créditos que fecham a venda ficam ligados a ela, sem mexer no valor nem criar lançamento', async () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200), pix('c', 300), pix('d', 55)]);
  marcar('a', 'b', 'c');
  assert.equal(J('concVariasPode()'), true);
  a.avaliar("__modal='';concVarias();");
  assert.match(J('__modal'), /Casar várias linhas com uma venda/); assert.match(J('__modal'), /as linhas marcadas fecham a venda/); assert.match(J('__modal'), /R\$\s?600,00/);
  a.avaliar('__cham=[];__saves=0;__toasts=[];'); await a.avaliar('concVariasAplicar(0,false)'); await espera();
  assert.deepEqual(partes('v'), [['a', 100], ['b', 200], ['c', 300]]);
  assert.equal(lanc('v', 'conc'), null); assert.equal(lanc('v', 'valor'), 600); assert.equal(lanc('v', 'concFim'), null); assert.equal(J('DB.lancamentos.length'), 1);
  for (const id of ['a', 'b', 'c']) { assert.equal(J(`concTx('${id}').conc_tipo`), 'lanc'); assert.equal(J(`concTx('${id}').conc_ref`), 'v'); assert.deepEqual(J(`__srv['${id}']`), { conc_tipo: 'lanc', conc_ref: 'v' }); }
  assert.equal(J("concTx('d').conc_tipo"), null);
  const grav = J("__cham.filter(function(c){return c.acao==='conciliar';})"); assert.equal(grav.length, 1, 'uma gravação só'); assert.equal(grav[0].itens.length, 3);
  assert.equal(J('__saves'), 1);
  assert.equal(cand('v'), null, 'venda fechada não aparece mais para casar');
  assert.deepEqual(J('Object.keys(concState.prob)'), [], 'nada a conferir');
  const h = linhaHTML('b'); assert.match(h, /parte de Vendas PDV · PIX/); assert.match(h, /3 linhas do banco nesta venda/); assert.match(h, /venda fechada/); assert.match(h, /concDesfazer\('b'\)/);
  assert.equal(J('concState.lote.ids.length'), 3);
  assert.match(J('__toasts[0]'), /3 linha\(s\) casadas com Vendas PDV · PIX · venda fechada/);
});

test('várias linhas: casada em parte, a venda segue aparecendo só pelo que resta e a linha que completa recebe sugestão', async () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200), pix('c', 300), pix('d', 55)]);
  marcar('a', 'b'); a.avaliar("__modal='';concVarias();"); assert.match(J('__modal'), /ainda ficam faltando R\$\s?300,00/); assert.match(J('__modal'), /Casar em parte/); assert.match(J('__modal'), /Casar e fechar/);
  await casarVarias('v');
  assert.deepEqual(partes('v'), [['a', 100], ['b', 200]]); assert.equal(lanc('v', 'concFim'), null);
  const c = cand('v'); assert.equal(c.parcial, true); assert.equal(c.valor, 300); assert.match(c.nome, /o que resta de R\$\s?600,00/);
  assert.match(linhaHTML('c'), /fecha o que resta da venda, já casada com 2 linha\(s\) do banco/);
  assert.match(linhaHTML('a'), /resta R\$\s?300,00/);
  assert.deepEqual(sug('c'), { ref: 'v', n: 1, nome: sug('c').nome, tipo: 'lanc' }); assert.equal(sug('d'), null);
  // sugestão que completa uma venda casada em parte nunca entra sozinha no "conciliar tudo": pede a caixa marcada
  a.avaliar("__toasts=[];concAuto();"); assert.match(J('__toasts[0]'), /Nenhuma sugestão segura/);
  a.avaliar("concState.sel={c:true};"); const pl = J('(function(){var p=concLotePlano();return {conc:p.conc.length,at:p.atencao.map(function(x){return x.t.id;})};})()'); assert.deepEqual(pl, { conc: 0, at: ['c'] });
  a.avaliar('concState.sel={};__cham=[];'); await a.avaliar("concAceitar('c')"); await espera();
  assert.deepEqual(partes('v'), [['a', 100], ['b', 200], ['c', 300]]); assert.equal(lanc('v', 'conc'), null); assert.equal(cand('v'), null);
  assert.deepEqual(J("__srv['c']"), { conc_tipo: 'lanc', conc_ref: 'v' }); assert.match(J('__toasts[__toasts.length-1]'), /Casada como parte de .* venda fechada/);
});

test('várias linhas: o lote aplica como parte a sugestão marcada e não usa a mesma venda duas vezes', async () => {
  novo([vendaDia('v', 600, { concPartes: [{ tx: 'a', data: '2027-01-04', valor: 300 }] })], [pix('a', 300, { conc_tipo: 'lanc', conc_ref: 'v' }), pix('b', 300), pix('c', 300, { data: '2027-01-05' })]);
  assert.equal(cand('v').valor, 300);
  a.avaliar("concState.sel={b:true,c:true};window._concLote=concLotePlano();");
  assert.equal(J('window._concLote.atencao.length'), 1, 'a venda é sugerida a uma linha só');
  await a.avaliar('concLoteAplicar(true)'); await espera();
  assert.equal(partes('v').length, 2); assert.equal(J('concPartesSoma(DB.lancamentos[0])'), 600);
  assert.equal(J("[concTx('b').conc_tipo,concTx('c').conc_tipo].filter(Boolean).length"), 1);
});

test('várias linhas: casar e fechar guarda que a diferença não passa pelo banco; desfazer uma linha solta só ela e reabre a venda', async () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200), pix('c', 300)]);
  marcar('a', 'b'); await casarVarias('v', true);
  assert.equal(lanc('v', 'concFim'), true); assert.equal(cand('v'), null, 'fechada com diferença não aparece para casar');
  assert.match(linhaHTML('a'), /fechada com diferença de R\$\s?300,00/); assert.equal(sug('c'), null);
  a.avaliar('__cham=[];'); await a.avaliar("concDesfazer('a')"); await espera();
  assert.deepEqual(partes('v'), [['b', 200]]); assert.equal(lanc('v', 'concFim'), null); assert.equal(lanc('v', 'valor'), 600);
  assert.equal(J("concTx('a').conc_tipo"), null); assert.equal(J("concTx('b').conc_tipo"), 'lanc');
  assert.deepEqual(J("__cham.filter(function(c){return c.acao==='desconciliar';}).map(function(c){return c.ids;})"), [['a']]);
  assert.equal(cand('v').valor, 400); assert.equal(J('DB.lancamentos.length'), 1, 'desfazer nunca exclui a venda do PDV');
  // desfazer a última parte: a venda volta inteira, como se nunca tivesse sido casada
  await a.avaliar("concDesfazer('b')"); await espera();
  assert.equal(partes('v'), null); const c = cand('v'); assert.equal(c.parcial, false); assert.equal(c.valor, 600); assert.doesNotMatch(c.nome, /resta/);
});

test('várias linhas: fechar com a soma exata não marca diferença; fechar só vale quando falta', async () => {
  novo([vendaDia('v', 300)], [pix('a', 100), pix('b', 200)]);
  marcar('a', 'b'); await casarVarias('v', true);
  assert.equal(lanc('v', 'concFim'), null); assert.match(linhaHTML('a'), /venda fechada/);
});

test('várias linhas: Desfazer o lote solta todas as linhas da venda de uma vez', async () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200), pix('c', 300)]);
  marcar('a', 'b', 'c'); await casarVarias('v');
  a.avaliar('uxConfirma=function(o,ok){return ok();};__cham=[];'); await a.avaliar('concLoteDesfazer()'); await espera();
  assert.equal(partes('v'), null); assert.equal(lanc('v', 'valor'), 600); assert.equal(J('DB.lancamentos.length'), 1);
  assert.deepEqual(J("['a','b','c'].map(function(i){return concTx(i).conc_tipo;})"), [null, null, null]);
  assert.deepEqual(J("__cham.filter(function(c){return c.acao==='desconciliar';})[0].ids.slice().sort()"), ['a', 'b', 'c']);
  // linha desfeita e refeita à mão depois do lote não é mais do lote
  marcar('a', 'b'); await casarVarias('v'); await a.avaliar("concDesfazer('a')"); await espera(); await a.avaliar("concIgnorar('a')"); await espera();
  await a.avaliar('concLoteDesfazer()'); await espera();
  assert.equal(J("concTx('a').conc_tipo"), 'ignorado'); assert.equal(J("concTx('b').conc_tipo"), null); assert.equal(partes('v'), null);
});

test('várias linhas: uma linha menor que a venda do PDV oferece "é parte desta venda" e não deixa corrigir o valor da venda', async () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200), pix('c', 300)]);
  a.avaliar("__modal='';concEscolher('a');"); const i = J("window._concOps.findIndex(function(o){return o.c.ref==='v';})"); assert.ok(i >= 0);
  await a.avaliar(`concEscolherUm(${i})`);
  assert.match(J('__modal'), /O valor do banco é diferente/); assert.deepEqual(opcoesAjuste(), ['parte', '']);
  assert.match(J('__modal'), /ficam faltando R\$\s?500,00/);
  await escolherAjuste('parte');
  assert.deepEqual(partes('v'), [['a', 100]]); assert.equal(lanc('v', 'conc'), null); assert.equal(lanc('v', 'valor'), 600); assert.deepEqual(J("__srv['a']"), { conc_tipo: 'lanc', conc_ref: 'v' });
  // segunda linha: a janela fala do que resta e oferece fechar; não há mais "conciliar sem ajustar" (que marcaria a venda inteira)
  a.avaliar("__modal='';concEscolher('b');"); await a.avaliar("concEscolherUm(window._concOps.findIndex(function(o){return o.c.ref==='v';}))");
  assert.match(J('__modal'), /Resta no Flow/); assert.match(J('__modal'), /Já casada com 1 linha\(s\) do banco/); assert.deepEqual(opcoesAjuste(), ['parte', 'parteFim']);
  await escolherAjuste('parteFim');
  assert.deepEqual(partes('v'), [['a', 100], ['b', 200]]); assert.equal(lanc('v', 'concFim'), true); assert.equal(cand('v'), null);
});

test('várias linhas: linha maior que o que resta fecha a venda com o banco a mais, sem mudar o valor', async () => {
  novo([vendaDia('v', 600, { concPartes: [{ tx: 'a', data: '2027-01-04', valor: 500 }] })], [pix('a', 500, { conc_tipo: 'lanc', conc_ref: 'v' }), pix('b', 130)]);
  a.avaliar("__modal='';concEscolher('b');"); await a.avaliar("concEscolherUm(window._concOps.findIndex(function(o){return o.c.ref==='v';}))");
  assert.deepEqual(opcoesAjuste(), ['']); assert.match(J('__modal'), /R\$\s?30,00 a mais no banco/);
  await escolherAjuste('');
  assert.deepEqual(partes('v'), [['a', 500], ['b', 130]]); assert.equal(lanc('v', 'conc'), null); assert.equal(lanc('v', 'valor'), 600);
  assert.match(linhaHTML('b'), /as linhas passam R\$\s?30,00 do que a venda vale/); assert.equal(cand('v'), null);
});

test('várias linhas: receita à vista lançada à mão também pode receber em partes; despesa e parcela não', async () => {
  novo([{ ...vendaDia('m', 600), fromPdvLegal: undefined, meioId: undefined, forma: 'Outro', descricao: 'Venda do evento' }, V('d', 600, '2027-01-04'), P('p', 600, '2027-01-04', { grupo: J('R'), sub: J('RS') })], [pix('a', 100), pix('s', -100)]);
  a.avaliar("__modal='';concEscolher('a');"); await a.avaliar("concEscolherUm(window._concOps.findIndex(function(o){return o.c.ref==='m';}))");
  assert.deepEqual(opcoesAjuste(), ['valor', 'parte', ''], 'venda à mão: corrigir o valor vem primeiro');
  a.avaliar("__modal='';concEscolher('a');"); await a.avaliar("concEscolherUm(window._concOps.findIndex(function(o){return o.c.ref==='p#0';}))");
  assert.deepEqual(opcoesAjuste(), ['desconto', ''], 'parcela: nada de partes');
  a.avaliar("__modal='';concEscolher('s');"); await a.avaliar("concEscolherUm(window._concOps.findIndex(function(o){return o.c.ref==='d';}))");
  assert.deepEqual(opcoesAjuste(), ['valor', ''], 'despesa: nada de partes');
  // e a janela de várias linhas só lista receita à vista
  a.avaliar("__modal='';concState.sel={a:true};concRender();"); a.avaliar("concState.dados.transacoes.push({id:'a2',conexao_id:'c1',data:'2027-01-04',valor:50,descricao:'PIX RECEBIDO',complemento:'',documento:'',conc_tipo:null,conc_ref:null});concState.sel={a:true,a2:true};concRender();");
  assert.deepEqual(J("concVariasOps('').map(function(o){return o.c.ref;})"), ['m']);
});

test('várias linhas: a janela só abre com duas entradas ou mais; saída marcada esconde o botão e é recusada', () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200), pix('s', -40), pix('i', 10, { conc_tipo: 'ignorado', conc_ref: '' })]);
  const pode = () => J('concVariasPode()');   // é o que decide se o botão "Casar com uma venda" aparece na barra
  marcar('a'); assert.equal(pode(), false); a.avaliar("__modal='';__toasts=[];concVarias();"); assert.equal(J('__modal'), ''); assert.match(J('__toasts[0]'), /ao menos duas entradas/);
  marcar('a', 'b', 's'); assert.equal(pode(), false); a.avaliar("__modal='';__toasts=[];concVarias();"); assert.equal(J('__modal'), ''); assert.match(J('__toasts[0]'), /Desmarque as saídas/);
  marcar('a', 'i'); assert.deepEqual(J('concVariasIds()'), ['a'], 'linha já resolvida não conta'); assert.equal(pode(), false);
  marcar('a', 'b'); assert.equal(pode(), true);
});

test('várias linhas: a venda em meio com taxa é comparada pelo líquido que cai na conta', async () => {
  const antes = J('DB.fin.receitaBruta'); a.avaliar("DB.fin.receitaBruta=true;DB.fin.meios=[{id:'mrDeb',nome:'Cartão de Débito',taxa:1.99,prazo:1}];");
  novo([vendaDia('v', 1000, { forma: 'Cartão de Débito', meioId: 'mrDeb', descricao: 'Vendas PDV · Débito' })], [pix('a', 480.1, { descricao: 'CRED DEBITO MASTER' }), pix('b', 500, { descricao: 'CRED DEBITO VISA' })]);
  assert.equal(J('concEsperado(DB.lancamentos[0])'), 980.1);
  marcar('a', 'b'); a.avaliar("__modal='';concVarias();"); assert.match(J('__modal'), /as linhas marcadas fecham a venda/); assert.match(J('__modal'), /R\$\s?980,10/);
  await a.avaliar('concVariasAplicar(0,false)'); await espera();
  assert.equal(lanc('v', 'valor'), 1000, 'o valor bruto da venda (DRE) não muda'); assert.equal(lanc('v', 'concFim'), null); assert.equal(cand('v'), null); assert.match(linhaHTML('a'), /venda fechada/);
  a.avaliar(`DB.fin.meios=[];DB.fin.receitaBruta=${JSON.stringify(antes)};if(DB.fin.receitaBruta===null)delete DB.fin.receitaBruta;`);
});

test('várias linhas: o PDV muda o valor da venda depois (venda nova no dia, estorno): o que resta é sempre recalculado', async () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200), pix('c', 300), pix('e', 80)]);
  marcar('a', 'b', 'c'); await casarVarias('v'); assert.equal(cand('v'), null);
  a.avaliar('DB.lancamentos[0].valor=680;delete DB.lancamentos[0].liquidacoes;DB.lancamentos[0].liqAplicada=false;concRender();');   // o que a sincronização do PDV faz ao somar uma venda atrasada
  assert.deepEqual(partes('v'), [['a', 100], ['b', 200], ['c', 300]], 'as partes sobrevivem à atualização do PDV');
  assert.equal(cand('v').valor, 80); assert.match(linhaHTML('a'), /resta R\$\s?80,00/); assert.equal(sug('e').ref, 'v');
  a.avaliar('DB.lancamentos[0].valor=550;concRender();');   // estorno
  assert.equal(cand('v'), null); assert.match(linhaHTML('a'), /as linhas passam R\$\s?50,00 do que a venda vale/); assert.deepEqual(J('Object.keys(concState.prob)'), []);
  // fechada com diferença continua fechada mesmo se o valor subir
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200)]); marcar('a', 'b'); await casarVarias('v', true);
  a.avaliar('DB.lancamentos[0].valor=700;concRender();'); assert.equal(cand('v'), null); assert.match(linhaHTML('a'), /fechada com diferença de R\$\s?400,00/);
});

test('várias linhas: venda excluída no Flow devolve todas as linhas; venda removida pelo PDV aparece em A conferir', async () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200)]);
  marcar('a', 'b'); await casarVarias('v');
  a.avaliar("__cham=[];window.__concPreview=true;var __l=DB.lancamentos[0];DB.lancamentos=[];concAoExcluir(__l);window.__concPreview=false;"); await espera();
  assert.deepEqual(J("['a','b'].map(function(i){return concTx(i).conc_tipo;})"), [null, null]);
  assert.deepEqual(J("__cham.filter(function(c){return c.acao==='desconciliar';})[0].ids.slice().sort()"), ['a', 'b']);
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200)]); marcar('a', 'b'); await casarVarias('v');
  a.avaliar('DB.lancamentos=[];concRender();');   // estorno total: a sincronização do PDV tira o lançamento
  assert.deepEqual(J("['a','b'].map(function(i){return concState.prob[i].tipo;})"), ['removido', 'removido']); assert.match(linhaHTML('a'), /Voltar para pendentes/);
  await a.avaliar("concDesfazer('a')"); await espera(); assert.equal(J("concTx('a').conc_tipo"), null);
});

test('várias linhas: marca de uma parte perdida (dois aparelhos casando a mesma venda) volta como parte em "Marcar de novo"', async () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200), pix('c', 300)]);
  marcar('a', 'b', 'c'); await casarVarias('v');
  a.avaliar("DB.lancamentos[0].concPartes=DB.lancamentos[0].concPartes.filter(function(p){return p.tx!=='b';});concRender();");   // a mescla ficou com a lista do outro aparelho
  assert.deepEqual(J('Object.keys(concState.prob)'), ['b']); assert.equal(J('concState.prob.b.tipo'), 'semMarca'); assert.equal(cand('v').valor, 200);
  assert.equal(sug('b'), null, 'linha a conferir não recebe outra sugestão');
  await a.avaliar("concRemarcar('b')"); await espera();
  assert.deepEqual(partes('v').map((p) => p[0]).sort(), ['a', 'b', 'c']); assert.equal(lanc('v', 'conc'), null); assert.deepEqual(J('Object.keys(concState.prob)'), []); assert.equal(cand('v'), null);
  // perdeu todas as partes: a primeira linha (menor que a venda) volta como parte, não como a venda inteira
  a.avaliar('delete DB.lancamentos[0].concPartes;concRender();'); assert.equal(J('Object.keys(concState.prob).length'), 3);
  await a.avaliar("concRemarcar('a')"); await espera(); assert.deepEqual(partes('v'), [['a', 100]]); assert.equal(lanc('v', 'conc'), null);
  // "Voltar para pendentes" numa linha sem marca não mexe nas partes que ficaram
  await a.avaliar("concDesfazer('c')"); await espera(); assert.deepEqual(partes('v'), [['a', 100]]); assert.equal(J("concTx('c').conc_tipo"), null);
});

test('várias linhas: gravação que não chegou ao banco deixa as linhas em A conferir; confirmar grava, soltar tira só a parte', async () => {
  for (const modo of ['true', "'rede'"]) {
    novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200)]);
    marcar('a', 'b'); a.avaliar('__falha=' + modo); await casarVarias('v'); a.avaliar('__falha=false;concRender();');
    assert.deepEqual(partes('v'), [['a', 100], ['b', 200]]); assert.deepEqual(J("['a','b'].map(function(i){return [concTx(i).conc_tipo,concState.prob[i]&&concState.prob[i].tipo];})"), [[null, 'orfa'], [null, 'orfa']], modo);
    assert.equal(cand('v').valor, 300, 'a venda não fica livre inteira enquanto há marca dela');
    await a.avaliar("concRemarcar('a')"); await espera(); assert.equal(J("concTx('a').conc_tipo"), 'lanc'); assert.deepEqual(J("__srv['a']"), { conc_tipo: 'lanc', conc_ref: 'v' });
    await a.avaliar("concSoltarOrfa('b')"); await espera(); assert.deepEqual(partes('v'), [['a', 100]]); assert.equal(J("concTx('b').conc_tipo"), null); assert.deepEqual(J('Object.keys(concState.prob)'), []);
  }
});

test('várias linhas: a tela aberta com dado velho não grava por cima (a nuvem trocou o DB, outra pessoa já conciliou)', async () => {
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200)]);
  marcar('a', 'b'); a.avaliar("__modal='';__toasts=[];concVarias();");
  a.avaliar("DB.lancamentos=[Object.assign(JSON.parse(JSON.stringify(DB.lancamentos[0])),{conc:{tx:'zz',data:'2027-01-04'}})];__cham=[];");   // outro aparelho casou a venda inteira
  await a.avaliar('concVariasAplicar(0,false)'); await espera();
  assert.equal(partes('v'), null); assert.match(J('__toasts[0]'), /mudou ou já foi conciliada/); assert.equal(J("__cham.filter(function(c){return c.acao==='conciliar';}).length"), 0); assert.equal(J("concTx('a').conc_tipo"), null);
  // a venda sumiu
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200)]); marcar('a', 'b'); a.avaliar("__modal='';__toasts=[];concVarias();DB.lancamentos=[];");
  await a.avaliar('concVariasAplicar(0,false)'); await espera(); assert.match(J('__toasts[0]'), /mudou ou já foi conciliada/); assert.equal(J("concTx('a').conc_tipo"), null);
  // uma das linhas foi resolvida por outra pessoa enquanto a janela estava aberta: entra só a que continua pendente
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200)]); marcar('a', 'b'); a.avaliar("__modal='';concVarias();concTx('a').conc_tipo='ignorado';");
  await a.avaliar('concVariasAplicar(0,false)'); await espera(); assert.deepEqual(partes('v'), [['b', 200]]); assert.equal(J("concTx('a').conc_tipo"), 'ignorado');
  // a DB trocada por cópia: a parte vai para o lançamento de agora, não para o objeto velho que a janela guardava
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200)]); marcar('a', 'b'); a.avaliar("__modal='';concVarias();DB.lancamentos=JSON.parse(JSON.stringify(DB.lancamentos));");
  await a.avaliar('concVariasAplicar(0,false)'); await espera(); assert.equal(partes('v').length, 2);
});

test('várias linhas: venda casada em parte não entra em grupo com outros lançamentos (cada conta ficaria errada)', async () => {
  novo([vendaDia('v', 600, { concPartes: [{ tx: 'a', data: '2027-01-04', valor: 100 }] }), vendaDia('w', 250, { descricao: 'Vendas PDV · outra' })], [pix('a', 100, { conc_tipo: 'lanc', conc_ref: 'v' }), pix('g', 750)]);
  a.avaliar("__modal='';__toasts=[];concEscolher('g');");
  a.avaliar("window._concOps.forEach(function(o,i){concEscolherSel(i,true);});concEscolherVarios();"); await espera();
  assert.match(J('__toasts[0]'), /Uma das marcadas já está casada em parte/); assert.equal(J('__toasts.length'), 1); assert.equal(J("concTx('g').conc_tipo"), null); assert.equal(partes('v').length, 1); assert.equal(lanc('w', 'conc'), null);
  // direto pela função (sugestão velha guardada na tela)
  a.avaliar("__toasts=[];"); await a.avaliar("(function(){var cs=concCandidatos();return concAceitar('g',{tipo:'grupo',multi:true,itens:cs,ref:'v,w',data:'2027-01-04',valor:750,nome:'2 lançamentos',cat:'',rec:true},null);})()"); await espera();
  assert.match(J('__toasts[0]'), /Uma dessas vendas já está casada em parte/); assert.equal(J("concTx('g').conc_tipo"), null);
});

test('várias linhas: só receita à vista que passa pelo caixa recebe em partes', async () => {
  const cabe = (o) => { a.ctx.__o = JSON.stringify(o); return J('concParteCabe(JSON.parse(__o))'); };
  assert.equal(cabe(vendaDia('v', 600)), true);
  assert.equal(cabe({ ...vendaDia('v', 600), fromPdvLegal: undefined }), true, 'venda lançada à mão também');
  assert.equal(cabe(V('d', 600, '2027-01-04')), false, 'despesa');
  assert.equal(cabe(vendaDia('v', 600, { liquidacoes: [{ data: '2027-02-04', valor: 600, pago: false }] })), false, 'venda com vencimento (parcela)');
  assert.equal(cabe(vendaDia('v', 600, { conc: { tx: 'z', data: '2027-01-04' } })), false, 'já conciliada inteira com uma linha');
  assert.equal(cabe(vendaDia('v', 600, { forma: 'Permuta' })), false, 'permuta não passa pelo banco');
  assert.equal(cabe(vendaDia('v', 600, { pagtoPendente: true })), false); assert.equal(cabe(vendaDia('v', 600, { autoTaxa: true })), false); assert.equal(J('concParteCabe(null)'), false);
  // "Marcar de novo" numa linha cujo lançamento virou parcelado (ou é despesa) não inventa partes
  novo([vendaDia('v', 600, { liquidacoes: [{ data: '2027-02-04', valor: 600, pago: false }] }), V('d', 600, '2027-01-04')], [pix('a', 100, { conc_tipo: 'lanc', conc_ref: 'v' }), pix('b', 100, { conc_tipo: 'lanc', conc_ref: 'd' })]);
  assert.equal(J('concState.prob.a.tipo'), 'semMarca'); a.avaliar('__toasts=[];');
  await a.avaliar("concRemarcar('a')"); await espera(); assert.equal(partes('v'), null); assert.match(J('__toasts[0]'), /Não deu para remontar/);
  await a.avaliar("concRemarcar('b')"); await espera(); assert.equal(partes('d'), null); assert.equal(lanc('d', 'conc'), null);
});

test('várias linhas: sugestão ou escolha guardada na tela de uma venda que já fechou é recusada', async () => {
  novo([vendaDia('v', 600, { concPartes: [{ tx: 'a', data: '2027-01-04', valor: 300 }] })], [pix('a', 300, { conc_tipo: 'lanc', conc_ref: 'v' }), pix('b', 300), pix('c', 300, { data: '2027-01-05' })]);
  a.avaliar("window.__velho=concCandidatos().find(function(c){return c.ref==='v';});");
  await a.avaliar("concAceitar('b',window.__velho)"); await espera(); assert.equal(partes('v').length, 2); assert.equal(cand('v'), null);
  a.avaliar("__toasts=[];__cham=[];"); await a.avaliar("concAceitar('c',window.__velho)"); await espera();
  assert.match(J('__toasts[0]'), /já está conciliado com outra linha/); assert.equal(partes('v').length, 2); assert.equal(J("concTx('c').conc_tipo"), null); assert.equal(J('__cham.length'), 0);
  // na janela de várias linhas também: a venda fechou enquanto a janela estava aberta
  novo([vendaDia('v', 600)], [pix('a', 100), pix('b', 200), pix('c', 600)]); marcar('a', 'b'); a.avaliar("__modal='';__toasts=[];concVarias();");
  a.avaliar("DB.lancamentos[0].concPartes=[{tx:'c',data:'2027-01-04',valor:600}];__cham=[];");
  await a.avaliar('concVariasAplicar(0,false)'); await espera(); assert.match(J('__toasts[0]'), /mudou ou já foi conciliada/); assert.deepEqual(partes('v'), [['c', 600]]); assert.equal(J('__cham.length'), 0);
});

test('várias linhas: estados fora do esperado não quebram a tela (marca inteira e partes juntas, venda que virou parcelada)', () => {
  novo([vendaDia('v', 600, { conc: { tx: 'a', data: '2027-01-04' }, concPartes: [{ tx: 'b', data: '2027-01-04', valor: 200 }] }), vendaDia('w', 400, { descricao: 'Vendas PDV · parcelada', concPartes: [{ tx: 'c', data: '2027-01-04', valor: 100 }, null, { tx: '', valor: 5 }, { tx: 'x', valor: 0 }], liquidacoes: [{ data: '2027-02-04', valor: 200, pago: false }, { data: '2027-03-04', valor: 200, pago: false }] })],
    [pix('a', 600, { conc_tipo: 'lanc', conc_ref: 'v' }), pix('b', 200, { conc_tipo: 'lanc', conc_ref: 'v' }), pix('c', 100, { conc_tipo: 'lanc', conc_ref: 'w' }), pix('d', 300)]);
  assert.deepEqual(J('concCandidatos().map(function(c){return c.ref;})'), [], 'nenhuma das duas volta a ser candidata');
  for (const id of ['a', 'b', 'c', 'd']) assert.equal(typeof linhaHTML(id), 'string');
  assert.equal(J('concPartesDe(DB.lancamentos[1]).length'), 1, 'parte malformada é ignorada'); assert.equal(J('concEsperado(DB.lancamentos[1])'), 400);
  assert.match(linhaHTML('c'), /parte de Vendas PDV · parcelada/);
  marcar('d'); assert.deepEqual(J("concVariasOps('').map(function(o){return o.c.ref;})"), []);
});
