// Contas a Pagar (pedido de cliente, 17/12/2026): navegador de período, pesquisa única e aba Notas Pendentes.
// Roda com a demo (tools/preview_mock.js) e o relógio fixo em 08/12/2026, uma terça-feira (carregar.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, comDB, dbDaDemo, jsonDe, cents } from './demo.mjs';

const a = app();
a.avaliar("var __toasts=[];toast=function(m){__toasts.push(String(m));};");
const J = (js) => jsonDe(a, js);
const HOJE = '2026-12-08';
const zera = () => a.avaliar("finDe='';finAte='';finPerK='';finPerRef='';finPerAberto='';lancYM=null;lancFiltro={data:'',grupo:'',sub:'',desc:'',nf:'',fornecedor:'',forma:''};finBuscaQ.contasPagar='';finBuscaQ.contasReceber='';finBuscaQ.pend='';finTab='pagar';localStorage.setItem(cpSitChave('contasPagar'),'todas');localStorage.setItem(cpSitChave('contasReceber'),'todas');");  // #491: estes testes olham a lista inteira; o padrão novo (Em aberto) tem teste próprio abaixo
const per = () => J("({de:finDe,ate:finAte,tipo:finPerTipo(),rot:finPerRotulo(),ym:curYM()})");
const escolhe = (k) => { a.avaliar(`finPerEscolhe('${k}')`); return per(); };
const move = (n) => { a.avaliar(`finPerMover(${n})`); return per(); };

/* ---------- 01 navegador de período ---------- */
test('período: abre no mês atual, com o nome por extenso', () => {
  zera();
  assert.deepEqual(per(), { de: '', ate: '', tipo: 'mes', rot: 'Dezembro de 2026', ym: '2026-12' });
  assert.equal(J('hojeISO()'), HOJE);
});

test('período: seta para a esquerda em dezembro vai a novembro; para a direita, a janeiro do ano seguinte', () => {
  zera();
  assert.equal(move(-1).rot, 'Novembro de 2026');
  zera();
  const p = move(1);
  assert.equal(p.rot, 'Janeiro de 2027'); assert.equal(p.ym, '2027-01'); assert.equal(p.tipo, 'mes');
  assert.equal(move(-1).rot, 'Dezembro de 2026');
  assert.equal(J("finRange().de+'|'+finRange().ate"), '2026-12-01|2026-12-31');
  zera();
});

test('período: cada opção da lista põe o intervalo certo', () => {
  zera();
  assert.deepEqual(escolhe('hoje'), { de: HOJE, ate: HOJE, tipo: 'hoje', rot: 'Hoje, 08/12/2026', ym: '2026-12' });
  let p = escolhe('semana'); assert.equal(p.de, '2026-12-07'); assert.equal(p.ate, '2026-12-13'); assert.equal(p.rot, 'Esta semana, 07/12 a 13/12/2026');
  p = escolhe('ano'); assert.equal(p.de, '2026-01-01'); assert.equal(p.ate, '2026-12-31'); assert.equal(p.rot, 'Ano de 2026');
  p = escolhe('30'); assert.equal(p.de, '2026-11-09'); assert.equal(p.ate, HOJE); assert.equal(p.rot, 'Últimos 30 dias');
  assert.equal(J("finDiasEntre(finDe,finAte)+1"), 30);
  p = escolhe('12m'); assert.equal(p.de, '2025-12-09'); assert.equal(p.ate, HOJE); assert.equal(p.rot, 'Últimos 12 meses');
  p = escolhe('tudo'); assert.equal(p.tipo, 'tudo'); assert.equal(p.rot, 'Todo o período'); assert.ok(p.de <= HOJE && p.ate >= HOJE);
  p = escolhe('mes'); assert.deepEqual(p, { de: '', ate: '', tipo: 'mes', rot: 'Dezembro de 2026', ym: '2026-12' });
  zera();
});

test('período: "Este mês" volta ao mês de hoje mesmo depois de navegar para outro mês', () => {
  zera(); move(-1); move(-1);
  assert.equal(per().ym, '2026-10');
  assert.equal(escolhe('mes').ym, '2026-12');
  zera();
});

test('período: as setas andam uma unidade do período em uso', () => {
  zera(); escolhe('hoje');
  let p = move(-1); assert.equal(p.de, '2026-12-07'); assert.equal(p.ate, '2026-12-07'); assert.equal(p.rot, '07/12/2026'); assert.equal(p.tipo, 'hoje');
  escolhe('semana'); p = move(1); assert.equal(p.de, '2026-12-14'); assert.equal(p.ate, '2026-12-20'); assert.equal(p.rot, 'Semana de 14/12 a 20/12/2026');
  escolhe('semana'); p = move(-1); move(-1); move(-1); move(-1); p = per(); assert.equal(p.de, '2026-11-09'); assert.equal(p.ate, '2026-11-15');
  escolhe('ano'); p = move(1); assert.equal(p.de, '2027-01-01'); assert.equal(p.ate, '2027-12-31'); assert.equal(p.rot, 'Ano de 2027');
  escolhe('30'); p = move(-1); assert.equal(p.de, '2026-10-10'); assert.equal(p.ate, '2026-11-08'); assert.equal(p.rot, '10/10 a 08/11/2026');
  p = move(1); assert.equal(p.rot, 'Últimos 30 dias');
  escolhe('12m'); p = move(-1); assert.equal(p.de, '2024-12-09'); assert.equal(p.ate, '2025-12-08'); assert.equal(p.rot, '09/12/2024 a 08/12/2025');
  zera();
});

test('período: "Todo o período" não anda com as setas', () => {
  zera(); const antes = escolhe('tudo'); assert.deepEqual(move(1), antes); assert.deepEqual(move(-1), antes); zera();
});

test('período: virada de semana entre anos mostra as duas datas com o ano', () => {
  zera(); a.avaliar("finPerPoe('semana','2026-12-28','2027-01-03')");
  assert.equal(per().rot, 'Semana de 28/12/2026 a 03/01/2027');
  zera();
});

test('período personalizado: parte do que está na tela e as setas andam o tamanho dele', () => {
  zera();
  let p = escolhe('livre'); assert.equal(p.tipo, 'livre'); assert.equal(p.de, '2026-12-01'); assert.equal(p.ate, '2026-12-31'); assert.equal(p.rot, 'Dezembro de 2026');
  p = move(-1); assert.equal(p.de, '2026-11-01'); assert.equal(p.ate, '2026-11-30');           // um mês inteiro anda de mês em mês
  a.avaliar("finSetDe('2026-10-01')"); p = per(); assert.equal(p.tipo, 'livre'); assert.equal(p.rot, '01/10 a 30/11/2026');
  p = move(-1); assert.equal(p.de, '2026-08-01'); assert.equal(p.ate, '2026-09-30');           // dois meses inteiros andam de dois em dois
  p = move(1); p = move(1); assert.equal(p.de, '2026-12-01'); assert.equal(p.ate, '2027-01-31');
  a.avaliar("finSetDe('2026-12-03');finSetAte('2026-12-12')"); p = move(1);                    // 10 dias soltos andam 10 dias
  assert.equal(p.de, '2026-12-13'); assert.equal(p.ate, '2026-12-22'); assert.equal(p.tipo, 'livre');
  zera();
});

test('período: fevereiro e ano bissexto não quebram as contas de mês', () => {
  assert.equal(J("ymUltDia('2028-02')"), '2028-02-29'); assert.equal(J("ymUltDia('2027-02')"), '2027-02-28');
  assert.equal(J("ymSoma('2026-12',1)"), '2027-01'); assert.equal(J("ymSoma('2026-01',-1)"), '2025-12'); assert.equal(J("ymSoma('2026-03',-15)"), '2024-12'); assert.equal(J("ymSoma('2026-03',22)"), '2028-01');
  assert.equal(J("finPerMesesInteiros('2028-02-01','2028-02-29')"), 1); assert.equal(J("finPerMesesInteiros('2028-02-01','2028-02-28')"), 0);
  assert.equal(J("finPerMesesInteiros('2026-11-01','2027-01-31')"), 3); assert.equal(J("finPerMesesInteiros('2026-11-02','2026-11-30')"), 0);
  zera(); a.avaliar("finPerPoe('livre','2027-01-01','2027-01-31')");
  let p = move(1); assert.equal(p.de, '2027-02-01'); assert.equal(p.ate, '2027-02-28');
  p = move(1); assert.equal(p.de, '2027-03-01'); assert.equal(p.ate, '2027-03-31');
  zera();
});

test('período: mexer nas datas por outro caminho vira personalizado (o rótulo nunca mente)', () => {
  zera(); escolhe('ano');
  a.avaliar("finDe='2026-12-01';finAte='2026-12-05'");            // como os atalhos antigos e os smokes fazem
  const p = per(); assert.equal(p.tipo, 'livre'); assert.equal(p.rot, '01/12 a 05/12/2026');
  a.avaliar("finLimparPeriodo()"); assert.equal(per().tipo, 'mes');
  zera();
});

test('período: trocar de período não mexe nos outros filtros nem na pesquisa', () => {
  zera();
  a.avaliar("lancFiltro.grupo='CMV';lancFiltro.fornecedor='atac';lancFiltro.nf='88';finBuscaQ.contasPagar='boleto'");
  for (const k of ['hoje', 'semana', 'ano', '30', '12m', 'tudo', 'livre', 'mes']) escolhe(k);
  move(1); move(-1);
  assert.deepEqual(J('lancFiltro'), { data: '', grupo: 'CMV', sub: '', desc: '', nf: '88', fornecedor: 'atac', forma: '' });
  assert.equal(J('finBuscaQ.contasPagar'), 'boleto');
  zera();
});

test('"Todo o período" cobre da data mais antiga à mais nova e ignora data com erro de digitação', () => {
  const db = dbDaDemo(a);
  db.lancamentos.push({ id: 'T-velho', data: '2024-03-10', grupo: 'CMV', sub: 'Mercearia', descricao: 'antiga', valor: 10, forma: 'Boleto', liquidacoes: [{ data: '2028-01-15', valor: 10, pago: false }] });
  db.lancamentos.push({ id: 'T-erro1', data: '0202-01-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'erro', valor: 10 });
  db.lancamentos.push({ id: 'T-erro2', data: '2026-12-01', grupo: 'CMV', sub: 'Mercearia', descricao: 'erro', valor: 10, forma: 'Boleto', liquidacoes: [{ data: '2206-12-01', valor: 10, pago: false }] });
  comDB(a, db, () => {
    assert.deepEqual(J('finPerTudo()'), { de: '2024-03-10', ate: '2028-01-15' });
  });
  comDB(a, Object.assign(dbDaDemo(a), { lancamentos: [], fin: { contasPagar: [], contasReceber: [] } }), () => {
    assert.deepEqual(J('finPerTudo()'), { de: HOJE, ate: HOJE });
  });
  // só passado: termina hoje; só futuro: começa hoje (hoje nunca fica de fora)
  comDB(a, Object.assign(dbDaDemo(a), { lancamentos: [{ id: 'p1', data: '2026-03-02', grupo: 'CMV', valor: 5 }], fin: { contasPagar: [{ id: 'c0', vencimento: '2026-05-20', valor: 9 }], contasReceber: [] } }), () => {
    assert.deepEqual(J('finPerTudo()'), { de: '2026-03-02', ate: HOJE });
  });
  comDB(a, Object.assign(dbDaDemo(a), { lancamentos: [], fin: { contasPagar: [{ id: 'c1', vencimento: '2027-02-10', valor: 9 }], contasReceber: [{ id: 'c2', vencimento: '2027-04-01', valor: 9 }] } }), () => {
    assert.deepEqual(J('finPerTudo()'), { de: HOJE, ate: '2027-04-01' });
  });
});

test('período: a tela traz as setas, a lista com as 9 opções e só mostra datas no personalizado', () => {
  zera();
  let h = J('finPeriodoHTML()');
  assert.match(h, /fin-nav/); assert.match(h, /Dezembro de 2026/); assert.match(h, /finPerMover\(-1\)/); assert.match(h, /finPerMover\(1\)/);
  assert.doesNotMatch(h, /type="date"/); assert.doesNotMatch(h, /type="month"/);
  assert.deepEqual(J("MSEL.finPerDd.ops.map(o=>o.label)"), ['Hoje', 'Esta semana', 'Este mês', 'Outro mês', 'Este ano', 'Últimos 30 dias', 'Últimos 12 meses', 'Todo o período', 'Período personalizado']);
  assert.equal(J('MSEL.finPerDd.sel'), 'mes');
  escolhe('outro'); h = J('finPeriodoHTML()'); assert.match(h, /type="month"/); assert.equal(J('MSEL.finPerDd.sel'), 'outro');
  escolhe('livre'); h = J('finPeriodoHTML()'); assert.equal((h.match(/type="date"/g) || []).length, 2); assert.match(h, /value="2026-12-01"/); assert.match(h, /value="2026-12-31"/);
  escolhe('tudo'); h = J('finPeriodoHTML()'); assert.equal((h.match(/ disabled /g) || []).length, 2);
  for (const k of ['hoje', 'semana', 'ano', '30', '12m', 'tudo']) { escolhe(k); assert.doesNotMatch(J('finPeriodoHTML()'), /type="date"|type="month"/, k + ': as datas só aparecem no personalizado'); }
  escolhe('ano'); assert.equal((J('finPeriodoHTML()').match(/ disabled /g) || []).length, 0);
  zera();
  assert.match(J("finPeriodoHTML('fluxo')"), /fluxoPerEscolhe|fxPerDd/);   // o Fluxo de Caixa usa o mesmo navegador (‹ lista ›); os atalhos dele viraram opções da lista
  assert.ok(J("FLUXO_PER_OPS.some(function(o){return o[0]==='hoje';})") && J("FLUXO_PER_OPS.some(function(o){return o[0]==='30';})"));
});

/* ---------- 02 pesquisa ---------- */
const G = `({nome:'Padaria São José · NF 977.199',cat:'CMV · Mercearia',obs:'',vendas:false,semData:false,data:'2026-12-17',idx:1,n:2,valor:1716.72,base:1716.72,ids:['x1'],
  itens:[{lanc:{id:'x1',fornecedor:'Padaria São José',descricao:'Farinha de trigo especial',grupo:'CMV',sub:'Mercearia',forma:'Boleto',nfe:'977.199',data:'2026-11-17',valor:3433.44,obs:'entrega pela manhã'},liq:{data:'2026-12-17',valor:1716.72,pago:false}}]})`;
const acha = (q, alvo = G) => J(`buscaOk(buscaAlvoG(${alvo}),${JSON.stringify(q)})`);

test('pesquisa: acha por fornecedor, descrição, categoria e observação, sem ligar para maiúscula nem acento', () => {
  for (const q of ['padaria', 'PADARIA', 'sao jose', 'São José', 'JOSÉ', 'farinha', 'trigo esp', 'mercearia', 'cmv', 'boleto', 'manha', 'Manhã', 'pad jos']) assert.equal(acha(q), true, q);
  for (const q of ['padoca', 'acougue', 'padaria acougue']) assert.equal(acha(q), false, q);
});

test('pesquisa: nº da nota com e sem ponto, inteiro ou em parte', () => {
  for (const q of ['977.199', '977199', '977', '7.199', '199', 'nf 977.199', 'NF 977']) assert.equal(acha(q), true, q);
  for (const q of ['977.198', '977198', '9771990']) assert.equal(acha(q), false, q);
  const semPonto = G.replace("nfe:'977.199'", "nfe:'000977199'").replace('· NF 977.199', '· NF 000977199');   // gravada sem ponto e com zeros: acha dos dois jeitos
  for (const q of ['977.199', '977199', '000977199']) assert.equal(acha(q, semPonto), true, 'sem ponto: ' + q);
  assert.equal(acha('977.198', semPonto), false);
});

test('pesquisa: valor do jeito que a pessoa digita', () => {
  for (const q of ['1.716,72', '1716,72', '1716.72', 'R$ 1.716,72', 'r$ 1.716', '716,72', '1.716', '3.433,44']) assert.equal(acha(q), true, q);
  for (const q of ['1.716,73', '1.816,72', '17.167,2']) assert.equal(acha(q), false, q);
});

test('pesquisa: parcela "2/2" acha a parcela, não as datas de dezembro', () => {
  assert.equal(acha('2/2'), true); assert.equal(acha('02/02'), true);
  assert.equal(acha('1/2'), false); assert.equal(acha('2/3'), false);
  const semParc = G.replace('idx:1,n:2', 'idx:0,n:1');
  assert.equal(acha('2/2', semParc), false, 'nota de parcela única em 17/12/2026 não é "2/2"');
  assert.equal(acha('1/1', semParc), false);
  assert.equal(J(`buscaOk(buscaAlvoConta('contasPagar',{id:'c1',descricao:'Empréstimo · 2/48',grupo:'Despesas Gerais',sub:'Juros',valor:900,vencimento:'2026-12-10'}),'2/48')`), true);
  assert.equal(J(`buscaOk(buscaAlvoConta('contasPagar',{id:'c1',descricao:'Empréstimo · 12/48',grupo:'Despesas Gerais',sub:'Juros',valor:900,vencimento:'2026-12-10'}),'2/48')`), true, 'pedaço do texto da descrição também vale');
});

test('pesquisa: datas (vencimento, data da nota) inteiras, dia/mês e mês/ano', () => {
  for (const q of ['17/12/2026', '17/12/26', '17/12', '17/11/2026', '17/11', '12/2026', '11/2026', '/2026']) assert.equal(acha(q), true, q);
  for (const q of ['18/12/2026', '18/12', '17/10', '01/2027', '17/12/2025']) assert.equal(acha(q), false, q);
});

test('pesquisa: várias palavras precisam aparecer todas; vazio não filtra', () => {
  assert.equal(acha('padaria 2/2 1.716,72'), true); assert.equal(acha('padaria 1/2'), false); assert.equal(acha('padaria 17/12 boleto'), true);
  assert.equal(acha(''), true); assert.equal(acha('   '), true);
});

test('pesquisa: texto com marcação não quebra a tela (escape)', () => {
  zera(); a.avaliar(`finBuscaQ.contasPagar='<img src=x onerror=1> "a&b"'`);
  const h = J("finContas('contasPagar')");
  assert.doesNotMatch(h, /<img src=x/); assert.match(h, /&lt;img src=x onerror=1&gt; &quot;a&amp;b&quot;/);
  zera();
});

const cp = (extra = '') => J(`(function(){${extra};var d=cpDados('contasPagar');return {total:d.total,aberto:d.aberto,feito:d.feito,n:d.n,q:d.q,parc:d.parc.length,grupos:liqAgrupar(d.parc).map(function(g){return {nome:g.nome,valor:g.valor,pago:g.pago,data:g.data};})};})()`);

test('pesquisa no Contas a Pagar: lista e indicadores passam a ser só o resultado, dentro do período', () => {
  zera(); escolhe('tudo');
  const tudo = cp();
  assert.ok(tudo.grupos.length >= 4, 'a demo precisa de contas a pagar');
  const alvo = tudo.grupos.find((g) => !g.pago) || tudo.grupos[0];
  const br = J(`fmtBRL(${alvo.valor})`).replace(/^R\$\s*/, '');
  const r = cp(`finBuscaQ.contasPagar=${JSON.stringify(br)}`);
  assert.ok(r.grupos.length >= 1 && r.grupos.length < tudo.grupos.length, 'a pesquisa por valor reduz a lista');
  assert.ok(r.grupos.some((g) => g.nome === alvo.nome && g.data === alvo.data));
  assert.equal(r.q, br); assert.ok(r.n >= r.grupos.length);
  const contas = J(`(DB.fin.contasPagar||[]).filter(function(c){return buscaOk(buscaAlvoConta('contasPagar',c),${JSON.stringify(br)})&&finFiltroOk(c);}).map(function(c){return {v:+c.valor||0,pago:!!c.pago};})`);
  const soma = r.grupos.reduce((s, g) => s + cents(g.valor), 0) + contas.reduce((s, c) => s + cents(c.v), 0);
  assert.equal(cents(r.total), soma, 'o total é a soma do que ficou na lista');
  assert.equal(cents(r.aberto) + cents(r.feito), cents(r.total));
  assert.ok(cents(r.total) < cents(tudo.total));
  // fora do período escolhido não acha, mesmo existindo
  a.avaliar("finPerPoe('livre','2019-01-01','2019-01-31')");
  const fora = cp(); assert.equal(fora.grupos.length, 0); assert.equal(fora.total, 0);
  zera();
});

test('pesquisa: soma-se aos outros filtros, e limpar a pesquisa não limpa os filtros', () => {
  zera(); escolhe('tudo');
  const tudo = cp();
  const comFiltro = cp("lancFiltro.grupo='CMV'");
  assert.ok(comFiltro.grupos.length > 0 && comFiltro.grupos.length <= tudo.grupos.length);
  const nome = comFiltro.grupos[0].nome.split(' · ')[0];
  const dois = cp(`finBuscaQ.contasPagar=${JSON.stringify(nome)}`);
  assert.ok(dois.grupos.length > 0 && dois.grupos.every((g) => g.nome.indexOf(nome) === 0));
  assert.ok(dois.grupos.length <= comFiltro.grupos.length);
  a.avaliar("finBuscaLimpa('contasPagar')");
  assert.equal(J('finBuscaQ.contasPagar'), ''); assert.equal(J('lancFiltro.grupo'), 'CMV'); assert.equal(J('finPerTipo()'), 'tudo');
  assert.deepEqual(cp(), comFiltro);
  a.avaliar("lancFiltro.grupo=''"); assert.deepEqual(cp(), tudo);
  zera();
});

test('contas digitadas à mão respeitam os filtros e a pesquisa nos números (não só na lista)', () => {
  const db = dbDaDemo(a); db.lancamentos = [];
  db.fin.contasPagar = [{ id: 'm1', descricao: 'Aluguel do salão', grupo: 'Despesas Gerais', sub: 'Aluguel', vencimento: '2026-12-10', valor: 3000, pago: true },
    { id: 'm2', descricao: 'Contador', grupo: 'Terceiros', sub: 'Contabilidade', vencimento: '2026-12-15', valor: 800, pago: false },
    { id: 'm3', descricao: 'Aluguel do depósito', grupo: 'Despesas Gerais', sub: 'Aluguel', vencimento: '2026-12-20', valor: 1200, pago: false },
    { id: 'm4', descricao: 'Aluguel de janeiro', grupo: 'Despesas Gerais', sub: 'Aluguel', vencimento: '2027-01-10', valor: 3000, pago: false }];
  comDB(a, db, () => {
    zera();
    const d = (js = '') => J(`(function(){${js};var d=cpDados('contasPagar');return [d.total,d.aberto,d.feito,d.n];})()`);
    assert.deepEqual(d(), [5000, 2000, 3000, 0]);
    assert.deepEqual(d("lancFiltro.grupo='Despesas Gerais'"), [4200, 1200, 3000, 0]);
    assert.deepEqual(d("finBuscaQ.contasPagar='deposito'"), [1200, 1200, 0, 1]);
    assert.deepEqual(d("lancFiltro.grupo='';finBuscaQ.contasPagar='aluguel'"), [4200, 1200, 3000, 2]);
    assert.deepEqual(d("finBuscaQ.contasPagar='800,00'"), [800, 800, 0, 1]);
    assert.deepEqual(d("finBuscaQ.contasPagar='15/12'"), [800, 800, 0, 1]);
    assert.deepEqual(d("finBuscaQ.contasPagar='manual aluguel';finPerEscolhe('ano')"), [4200, 1200, 3000, 2]);
    assert.deepEqual(d("finPerEscolhe('tudo')"), [7200, 4200, 3000, 3]);
    const lista = J("(function(){var d=cpDados('contasPagar');return cpListaHTML('contasPagar',d.parc,d.all,d.noPer,d.okB);})()");
    assert.match(lista, /Aluguel do salão/); assert.match(lista, /Aluguel de janeiro/); assert.doesNotMatch(lista, /Contador/);
  });
  zera();
});

test('pesquisa: sem nada digitado os números são os de antes', () => {
  zera();
  const r = J(`(function(){var d=cpDados('contasPagar');var PR=finRange();var all=DB.fin.contasPagar||[];var noMes=all.filter(function(c){return !c.vencimento||ymOf(c.vencimento)===curYM();});
    var parc=liqDoPeriodo('pagar',PR.de,PR.ate,true);var t=noMes.reduce(function(s,c){return s+(c.valor||0);},0)+parc.reduce(function(s,x){return s+liqCobr(x.liq);},0);
    return {a:Math.round(d.total*100),b:Math.round(t*100),n:d.n,parc:d.parc.length,p2:parc.length};})()`);
  assert.equal(r.a, r.b); assert.equal(r.n, 0); assert.equal(r.parc, r.p2);
});

test('pesquisa: o aviso conta os resultados, tem o limpar e oferece todo o período quando nada aparece', () => {
  zera(); a.avaliar("finBuscaQ.contasPagar='zzzz-nao-existe'");
  let h = J("cpBuscaInfoHTML('contasPagar',cpDados('contasPagar'))");
  assert.match(h, /Nada encontrado/); assert.match(h, /Dezembro de 2026/); assert.match(h, /finBuscaLimpa\('contasPagar'\)/); assert.match(h, /finPerEscolhe\('tudo'\)/);
  escolhe('tudo'); h = J("cpBuscaInfoHTML('contasPagar',cpDados('contasPagar'))"); assert.doesNotMatch(h, /finPerEscolhe\('tudo'\)/);
  zera(); assert.equal(J("cpBuscaInfoHTML('contasPagar',cpDados('contasPagar'))"), '');
});

test('pesquisa: também vale no Contas a Receber, com texto próprio', () => {
  zera(); escolhe('tudo');
  const h = J("finContas('contasReceber')"); assert.match(h, /id="finBusca_contasReceber"/); assert.match(h, /Pesquisar por cliente|Pesquisar nota, valor/);
  const r = J(`(function(){finBuscaQ.contasReceber='evento corporativo';var d=cpDados('contasReceber');finBuscaQ.contasReceber='';return {n:d.n,total:d.total};})()`);
  assert.equal(r.n, 1); assert.equal(r.total, 4800);
  zera();
});

/* ---------- 03 aba Notas Pendentes ---------- */
test('notas pendentes: a aba fica entre Lançamentos e Contas a Pagar, com o número na fileira de abas', () => {
  zera();
  const n = J('pagtoPendentes().length'); assert.ok(n >= 2, 'a demo traz notas aguardando definição de pagamento');
  const abas = J('finTabsLista().map(function(t){return t[0];})');
  assert.equal(abas[abas.indexOf('lanc') + 1], 'pend'); assert.equal(abas[abas.indexOf('pend') + 1], 'pagar');
  assert.equal(J("finTabsLista().find(function(t){return t[0]==='pend';})[1]"), 'Notas Pendentes');
  assert.match(J('finTabsHTML()'), new RegExp(`Notas Pendentes <span class="aba-n">\\(${n}\\)</span>`));
  assert.equal(J("ROTA_ABAS.financeiro.pend"), 'notas-pendentes'); assert.equal(J("rotaLer('#/financeiro/notas-pendentes').aba"), 'pend');
});

test('notas pendentes: o selo do menu sai de Contas a Pagar e vai para a aba nova', () => {
  const c = J("navContadores('financeiro')"); const n = J('pagtoPendentes().length');
  assert.equal(c.pend[0], n); assert.match(c.pend[1], /aguardando definição de pagamento/); assert.equal('pagar' in c, false);
});

// 18/12/2026 (avisos numa região só): o aviso das notas pendentes deixou de ser uma linha dentro do Contas a Pagar e da Visão Geral
// (empurrava os indicadores e a tabela) e passou a ser pedido à região de avisos (avisoDaTela), com "Ver notas pendentes" como ação.
const avisosDe = (expr) => { a.avaliar('var __av=[];var __avReal=avisoDaTela;avisoDaTela=function(o){__av.push(o);return "";};'); try { const html = J(expr); return { html, av: J('__av.map(function(o){return {id:o.id,classe:o.classe,titulo:o.titulo,acao:o.acoes[0].rotulo,fixo:o.fixo,ignorar:o.ignorar};})') }; } finally { a.avaliar('avisoDaTela=__avReal;'); } };
test('notas pendentes: a fila saiu do Contas a Pagar (fica só um aviso, na região de avisos) e está inteira na aba', () => {
  zera();
  const pend = J('pagtoPendentes().map(function(g){return {nome:g.nome,valor:g.valor,ids:g.ids};})');
  const { html: pagar, av } = avisosDe("finContas('contasPagar')");
  assert.doesNotMatch(pagar, /pagtoDefinirModal/); assert.doesNotMatch(pagar, /pend-linha|aguardando definição/, 'o aviso não entra mais no fluxo da tela');
  assert.equal(av.length, 1); assert.equal(av[0].id, 'avPagtoPend'); assert.equal(av[0].classe, 'pend-linha'); assert.equal(av[0].acao, 'Ver notas pendentes'); assert.equal(av[0].fixo, true); assert.equal(av[0].ignorar, 'aparelho');
  assert.match(av[0].titulo, new RegExp(`${pend.length} notas? aguardando definição de pagamento`));
  a.avaliar("finTab='pagar';var __vf=viewFinanceiro;viewFinanceiro=function(){};pagtoPendentes();var __o=null;var __r=avisoDaTela;avisoDaTela=function(o){__o=o;return '';};pagtoPendAviso();avisoDaTela=__r;__o.acoes[0].fn();viewFinanceiro=__vf;");
  assert.equal(J('finTab'), 'pend', 'a ação do aviso abre a aba Notas Pendentes'); a.avaliar("finTab='pagar'");
  const aba = J('finPendentes()');
  for (const g of pend) { assert.ok(aba.includes(J(`esc(${JSON.stringify(g.nome)})`)), g.nome); assert.ok(aba.includes(`pagtoDefinirModal('${g.ids.join(',')}')`)); }
  const tot = pend.reduce((s, g) => s + cents(g.valor), 0) / 100;
  assert.ok(aba.includes(J(`fmtBRL(${tot})`)), 'valor total das pendentes'); assert.match(aba, new RegExp(`class="k-val">${pend.length}</div>`));
  assert.equal(avisosDe("finContas('contasReceber')").av.length, 0);
  assert.equal(avisosDe('finVisao(totaisGerais(periodoRange()))').av[0].id, 'avPagtoPend');
});

test('notas pendentes: sem fila e sem separar fiscal e financeiro a aba não existe; com o parâmetro ligado ela fica, vazia', () => {
  const db = dbDaDemo(a); db.lancamentos.forEach((l) => { delete l.pagtoPendente; }); db.fin.sepFiscalFin = false;
  comDB(a, db, () => {
    assert.equal(J('pendTabVisivel()'), false); assert.ok(!J('finTabsLista().map(function(t){return t[0];})').includes('pend'));
    a.avaliar("finTab='pend';finTabAjustar()"); assert.equal(J('finTab'), 'pagar');
    assert.equal(J("navContadores('financeiro').pend||null"), null); assert.equal(avisosDe("finContas('contasPagar')").av.length, 0);
    a.avaliar('DB.fin.sepFiscalFin=true');
    assert.equal(J('pendTabVisivel()'), true); a.avaliar("finTab='pend';finTabAjustar()"); assert.equal(J('finTab'), 'pend');
    const h = J('finPendentes()'); assert.match(h, /Nenhuma nota aguardando/); assert.doesNotMatch(J('finTabsHTML()'), /aba-n/);
  });
  zera();
});

test('notas pendentes: quem só vê Lançamentos continua sem a aba', () => {
  const abas = J("(function(){var p=MEMBRO_PERMS,s=MEMBRO_SUB;MEMBRO_PERMS=['financeiro'];MEMBRO_SUB={fin_nota:true,fin_pagto:false,fin_completo:false};var r={abas:finTabsPermitidas(finTabsLista()).map(function(t){return t[0];}),selo:navContadores('financeiro').pend||null};MEMBRO_PERMS=p;MEMBRO_SUB=s;return r;})()");
  assert.deepEqual(abas.abas, ['lanc']); assert.equal(abas.selo, null);
});

test('notas pendentes: a pesquisa filtra a fila e os números da aba', () => {
  zera();
  const pend = J('pagtoPendentes().map(function(g){return {nome:g.nome,valor:g.valor,nf:g.itens[0].nfe};})');
  a.avaliar(`finBuscaQ.pend=${JSON.stringify(pend[0].nf)}`);
  const r = J('(function(){var f=pendFiltradas();return {n:f.pend.length,t:f.todas.length,nome:f.pend[0]&&f.pend[0].nome};})()');
  assert.equal(r.n, 1); assert.equal(r.t, pend.length); assert.equal(r.nome, pend[0].nome);
  assert.match(J('pendKpisHTML()'), /de \d+ · pela pesquisa/); const h = J('pendCorpoHTML()'); assert.match(h, /finBuscaLimpa\('pend'\)/);
  assert.ok(!h.includes(J(`esc(${JSON.stringify(pend[1].nome)})`)));
  a.avaliar("finBuscaQ.pend='zzzz'"); assert.match(J('pendCorpoHTML()'), /Nada encontrado/);
  zera();
});

test('notas pendentes: observação longa vem recolhida, com o texto inteiro disponível e escapado', () => {
  assert.equal(J("obsRecolhidaHTML('')"), '');
  const curta = J("obsRecolhidaHTML('boleto chega por e-mail')"); assert.match(curta, /boleto chega por e-mail/); assert.doesNotMatch(curta, /ver tudo/);
  const txt = 'Fornecedor pediu para pagar metade agora e metade em trinta dias, conforme combinado por telefone com o gerente <b>João</b> na segunda-feira passada.';
  const longa = J(`obsRecolhidaHTML(${JSON.stringify(txt)})`);
  assert.match(longa, /ver tudo/); assert.match(longa, /recolher/); assert.match(longa, /class="obs-f" hidden/);
  assert.ok(longa.includes(J(`esc(${JSON.stringify(txt)})`)), 'o texto inteiro está na tela, só escondido'); assert.doesNotMatch(longa, /<b>João/);
  const corte = /class="obs-c">📝 ([^…]*)…/.exec(longa)[1]; assert.ok(corte.length <= 90 && corte.length > 40); assert.ok(txt.startsWith(corte.replace(/&lt;/g, '<')));
  const db = dbDaDemo(a); db.lancamentos.find((l) => l.pagtoPendente).obs = txt;
  comDB(a, db, () => { const h = J('pendCorpoHTML()'); assert.match(h, /ver tudo/); });
});

test('notas pendentes: definir o pagamento a prazo tira da fila, leva a Contas a Pagar e não muda o DRE', () => {
  comDB(a, dbDaDemo(a), () => {
    zera(); a.avaliar("__toasts=[];modal=function(){};closeModal=function(){};");
    const g = J('(function(){var g=pagtoPendentes()[0];return {ids:g.ids,valor:g.valor,nome:g.nome,n:pagtoPendentes().length};})()');
    const dre = (ym) => J(`(function(){var d=dreLanc('${ym}');return [Math.round(d.recTot*100),Math.round(d.despTot*100),Math.round(d.resultado*100)];})()`);
    const antes = ['2026-11', '2026-12', '2027-01'].map(dre);
    const naLista = () => J(`(function(){finPerPoe('livre','2027-01-01','2027-02-28');var d=cpDados('contasPagar');finDe='';finAte='';return liqAgrupar(d.parc).filter(function(x){return x.ids.some(function(i){return ${JSON.stringify(g.ids)}.indexOf(i)>=0;});}).map(function(x){return [x.data,Math.round(x.valor*100)];});})()`);
    assert.deepEqual(naLista(), []);
    const m1 = Math.round(g.valor * 50) / 100, m2 = +(g.valor - m1).toFixed(2);
    a.avaliar(`pagtoDefinirModal(${JSON.stringify(g.ids.join(','))});lmNotaRow.forma='Boleto';pagtoSalvar([{data:'2027-01-10',valor:${m1}},{data:'2027-02-10',valor:${m2}}]);`);
    assert.equal(J('pagtoPendentes().length'), g.n - 1);
    assert.deepEqual(naLista(), [['2027-01-10', cents(m1)], ['2027-02-10', cents(m2)]]);
    assert.match(J('__toasts[__toasts.length-1]'), /2x\. As parcelas já estão em Contas a Pagar/);
    assert.deepEqual(['2026-11', '2026-12', '2027-01'].map(dre), antes, 'o DRE segue pela data da nota');
    assert.equal(J("navContadores('financeiro').pend[0]"), g.n - 1);
  });
  zera();
});

/* Pedido do cliente pede "fornecedor, beneficiário…": o CNPJ/CPF do beneficiário (cadastro do fornecedor ou emitente das notas)
   e o valor de cada item de uma nota de vários itens também são achados (18/12/2026). */
test('pesquisa: acha pelo CNPJ do beneficiário, com e sem pontuação, do cadastro ou da chave da nota', () => {
  const CNPJ = '11222333000181', CHAVE = '43' + '2612' + CNPJ + '55' + '001' + '000977199' + '1' + '00000000' + '0';
  assert.equal(CHAVE.length, 44);
  const db = dbDaDemo(a);
  db.fin = db.fin || {}; db.fin.fornecedores = (db.fin.fornecedores || []).filter((f) => (f.nome || '').toLowerCase() !== 'padaria são josé');
  comDB(a, db, () => {
    a.avaliar('_buscaDocC=null');
    assert.equal(acha('11.222.333'), false, 'sem cadastro nem nota, não há CNPJ');
  });
  db.fin.fornecedores.push({ nome: 'Padaria São José', cnpj: '11.222.333/0001-81' });
  comDB(a, db, () => {
    a.avaliar('_buscaDocC=null');
    for (const q of ['11.222.333/0001-81', '11222333000181', '11.222.333', '0001-81', '11222333']) assert.equal(acha(q), true, 'cadastro: ' + q);
    for (const q of ['11.222.334', '99222333000181']) assert.equal(acha(q), false, q);
    assert.equal(J(`buscaOk(buscaAlvoConta('contasPagar',{id:'c1',descricao:'Pão',fornecedor:'Padaria São José',grupo:'CMV',sub:'Padaria',valor:90,vencimento:'2026-12-10'}),'11.222.333/0001-81')`), true, 'conta manual');
    assert.equal(J(`buscaOk(buscaAlvoPend({nome:'Padaria São José',cat:'CMV',obs:'',valor:90,data:'2026-12-10',itens:[{fornecedor:'Padaria São José',descricao:'Pão',valor:90,data:'2026-12-10'}]}),'11222333000181')`), true, 'nota pendente');
  });
  db.fin.fornecedores = db.fin.fornecedores.filter((f) => f.nome !== 'Padaria São José');
  db.lancamentos.push({ id: 'nf-benef', data: '2026-11-17', fornecedor: 'Padaria São José', descricao: 'Farinha', grupo: 'CMV', sub: 'Mercearia', valor: 10, nfeChave: CHAVE });
  comDB(a, db, () => {
    a.avaliar('_buscaDocC=null');
    assert.equal(acha('11.222.333/0001-81'), true, 'emitente da nota');
  });
  a.avaliar('_buscaDocC=null');
});

test('pesquisa: valor de cada item de uma nota de vários itens', () => {
  const dois = G.replace("obs:'entrega pela manhã'},liq:{data:'2026-12-17',valor:1716.72,pago:false}}]",
    "obs:'entrega pela manhã'},liq:{data:'2026-12-17',valor:1716.72,pago:false}},{lanc:{id:'x2',fornecedor:'Padaria São José',descricao:'Fermento',grupo:'CMV',sub:'Mercearia',nfe:'977.199',data:'2026-11-17',valor:245.9},liq:{data:'2026-12-17',valor:0,pago:false}}]");
  assert.notEqual(dois, G);
  for (const q of ['245,90', '245.90', 'R$ 245,90', '3.679,34']) assert.equal(acha(q, dois), true, q);
  assert.equal(acha('245,91', dois), false);
  assert.equal(acha('245,90'), false, 'nota de um item só não inventa valor');
});

test('Situação da lista (#491): padrão Em aberto, Pagas e Todas mudam a lista e os indicadores', () => {
  const db = dbDaDemo(a); db.lancamentos = [];
  db.fin.contasPagar = [
    { id: 's1', descricao: 'Conta paga', grupo: 'Despesas Gerais', sub: 'Aluguel', vencimento: '2026-12-05', valor: 3000, pago: true },
    { id: 's2', descricao: 'Conta aberta', grupo: 'Terceiros', sub: 'Contabilidade', vencimento: '2026-12-15', valor: 800, pago: false }];
  comDB(a, db, () => {
    zera();
    a.avaliar("localStorage.removeItem(cpSitChave('contasPagar'))");
    const d = (js = '') => J(`(function(){${js};var d=cpDados('contasPagar');return [d.sit,d.total,d.aberto,d.feito];})()`);
    assert.deepEqual(d("finPerEscolhe('mes')"), ['aberto', 800, 800, 0]);
    assert.deepEqual(d("localStorage.setItem(cpSitChave('contasPagar'),'pagas')"), ['pagas', 3000, 0, 3000]);
    assert.deepEqual(d("localStorage.setItem(cpSitChave('contasPagar'),'todas')"), ['todas', 3800, 800, 3000]);
    assert.match(J("cpKpisHTML('contasPagar',cpDados('contasPagar'))"), /todas/);
    zera();
  });
});

/* ---------- atraso e DRE da conta em aberto (31/12/2026) ---------- */
test('atraso: num período futuro só conta o que venceu antes de hoje; num passado, o que venceu antes dele', () => {
  zera(); comDB(a, dbDaDemo(a), () => {
  const n = (data) => jsonDe(a, `liqAtrasadasAntes('pagar','${data}')`);
  a.avaliar("DB.lancamentos=[{id:'at1',data:'2026-11-01',grupo:'CMV',sub:'',valor:60,liquidacoes:[{data:'2026-11-20',valor:10,pago:false},{data:'2026-12-07',valor:20,pago:false},{data:'2026-12-08',valor:5,pago:false},{data:'2027-01-15',valor:25,pago:false}]}];true");
  assert.deepEqual(n('2027-02-01'), { n: 2, v: 30 }, 'vence hoje ou depois de hoje não é atraso');
  assert.deepEqual(n('2026-12-01'), { n: 1, v: 10 });
  assert.deepEqual(n('2026-11-01'), { n: 0, v: 0 });
  assert.equal(jsonDe(a, "liqAtrasoCorte('2027-02')"), HOJE);
  });
  zera();
});

test('a conta a pagar em aberto já soma no DRE do vencimento, e a tela diz isso; a receber, não', () => {
  zera(); comDB(a, dbDaDemo(a), () => {
  const dre = () => jsonDe(a, "(function(){const d=dreLanc('2027-05');return {desp:Math.round(d.despTot*100),rec:Math.round(d.recTot*100)};})()");
  const antes = dre();
  a.avaliar("DB.fin.contasPagar.push({id:'dre1',descricao:'Conta em aberto',grupo:'Despesas Gerais',sub:'X',vencimento:'2027-05-10',valor:100,pago:false});DB.fin.contasReceber=(DB.fin.contasReceber||[]);DB.fin.contasReceber.push({id:'dre2',descricao:'A receber em aberto',grupo:'Receita',sub:'X',vencimento:'2027-05-10',valor:70,recebido:false});true");
  assert.deepEqual(dre(), { desp: antes.desp + 10000, rec: antes.rec });
  a.avaliar("finDe='2027-05-01';finAte='2027-05-31'");
  const lista = (k) => String(a.avaliar(`cpListaHTML('${k}',[],DB.fin.${k}.filter(c=>/em aberto$/.test(c.descricao)),()=>true)`));
  assert.match(lista('contasPagar'), /no DRE, fora do Fluxo/); assert.doesNotMatch(lista('contasPagar'), /ainda fora do DRE|Ainda não está no DRE/);
  assert.match(lista('contasReceber'), /ainda fora do DRE/);
  });
  zera();
});
