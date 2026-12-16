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
  var __cham=[],__saves=0,__falha=false;
  save=function(){__saves++;};
  chamarFn=async function(n,b){__cham.push(b);if(__falha)return {status:500,data:{ok:false,erro:'rede'}};
    if(b.acao==='conciliar')(b.itens||[]).forEach(function(it){var t=concTx(it.id);if(t)t.__srv=it.conc_ref?String(it.conc_ref).slice(0,120):null;});
    return {status:200,data:{ok:true}};};
  var G=Object.keys(DB.categorias).filter(function(g){return grupoTipo(g)!=='receita';})[0],GS=DB.categorias[G].subs[0];
  var R=Object.keys(DB.categorias).filter(function(g){return grupoTipo(g)==='receita';})[0],RS=DB.categorias[R].subs[0];
  function __novo(lancs,txs){DB.lancamentos=lancs;DB.baixas={};DB.fin.concRegras={};BAIXA_IX=null;__cham=[];__saves=0;__falha=false;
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
  novo([P('p1', 250, '2026-12-01')], [{ id: 't', data: '2026-12-01', valor: -250, descricao: 'BOLETO' }]);
  a.avaliar('__falha=true'); await a.avaliar("concAceitar('t')");
  a.avaliar("__falha=false;var t=concTx('t');t.conc_tipo=null;t.conc_ref=null;concRender();");   // o que o servidor devolve ao recarregar
  assert.equal(J("concState.prob.t.tipo"), 'orfa');
  a.avaliar("concLancar('t')");   // não abre: a linha não está livre... a marca do Flow segura
  await a.avaliar("concRemarcar('t')");
  assert.equal(J("concTx('t').conc_tipo"), 'liq');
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
