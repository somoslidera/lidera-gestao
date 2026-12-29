// #496 (fase 1): o mesmo produto de fornecedores diferentes vira um só.
// - lmAcharInsumo: a nota de outro fornecedor vincula ao produto que já existe (não leva mais a cadastrar outro).
// - insUnificar: estoque somado por armazém, custo médio ponderado pelo estoque, receitas e movimentações apontando para o que fica,
//   os outros arquivados com registro, CMV de mês fechado igual antes e depois; un × kg só com a conversão informada.
// - insDuplicadoDe: aviso de duplicado (mesmo nome pela lmNorm e mesma categoria).
// - insUnifPode: só o administrador da conta.
// Sobre a demo de tools/preview_mock.js ("Cream cheese" 2 kg a R$ 40 e "Cream cheese B" 1 kg a R$ 46, torta usando o B).
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, comDB, dbDaDemo, jsonDe } from './demo.mjs';

const a = app();
const A = 'mock-cream-cheese', B = 'mock-cream-cheese-b';
const comDemo = (fn) => comDB(a, dbDaDemo(a), fn);
const js = (x) => jsonDe(a, x);

test('a demo tem o par de duplicados', () => comDemo(() => {
  const r = js(`[DB.insumos['${A}'].estoqueAtual, estCustoAtual(DB.insumos['${A}']), DB.insumos['${B}'].estoqueAtual, estCustoAtual(DB.insumos['${B}'])]`);
  assert.deepEqual(r, [2, 40, 1, 46]);
}));

test('nota de outro fornecedor vincula ao produto que já existe, como vínculo normal', () => comDemo(() => {
  const m = js(`lmAcharInsumo('CREAM CHEESE MARCA X 1,2KG','Frios Exemplo')`);
  assert.equal(m.id, A);
  assert.equal(m.mesmoForn, true);      // os chamadores vinculam direto (antes: só sugeria, com "outro fornec.")
  assert.equal(m.outroForn, true);
  // do mesmo fornecedor continua vencendo o do mesmo fornecedor
  assert.equal(js(`lmAcharInsumo('Cream cheese B','Frios Exemplo')`).id, B);
  assert.equal(js(`lmAcharInsumo('Cream cheese','Laticínios Exemplo')`).outroForn, undefined);
}));

test('unificar 2 kg a 40 com 1 kg a 46 dá 3 kg a 42; a ficha passa a usar o que fica; o outro é arquivado com registro', () => comDemo(() => {
  const antes = js(`{dre:dreLanc('2026-11'),cmv:cmvRealDetalhe({de:'2026-10-31',ate:'2026-11-30'}),movsB:DB.estoqueMov.filter(m=>m.insumoId==='${B}').length}`);
  a.avaliar(`DB.fin.nfeCodigos=Object.assign(DB.fin.nfeCodigos||{},{'11111111000111|CC12':'${B}'});`);
  const p = js(`(function(){var p=insUnifPrevia('${A}',['${A}','${B}'],{});return {ok:p.ok,total:p.total,cmp:p.cmp,movs:p.movs,rec:p.receitas.map(function(r){return r.id;})};})()`);
  assert.equal(p.ok, true);
  assert.equal(p.total, 3);
  assert.equal(p.cmp, 42);
  assert.equal(p.movs, antes.movsB);
  assert.ok(p.rec.includes('mock-ficha-torta-cream'));
  const reg = js(`insUnificar('${A}',['${A}','${B}'],{})`);
  assert.equal(reg.para, A);
  assert.deepEqual(reg.de.map((d) => d.id), [B]);
  const r = js(`{saldo:DB.insumos['${A}'].estoqueAtual,por:DB.insumos['${A}'].estoquePor,cmp:estCustoAtual(DB.insumos['${A}']),temB:!!DB.insumos['${B}'],
    arq:DB.insArquivados['${B}'].arquivado,hist:DB.insUnificacoes.length,torta:DB.fichas['mock-ficha-torta-cream'].comps,
    movsB:DB.estoqueMov.filter(m=>m.insumoId==='${B}').length,ap:DB.insumos['${A}'].apelidos,cod:DB.fin.nfeCodigos['11111111000111|CC12'],
    lista:insUnifLista().some(i=>i.id==='${B}'),dre:dreLanc('2026-11'),cmv:cmvRealDetalhe({de:'2026-10-31',ate:'2026-11-30'})}`);
  assert.equal(r.saldo, 3);
  assert.equal(r.por.principal, 3);
  assert.equal(r.cmp, 42);
  assert.equal(r.temB, false);
  assert.equal(r.lista, false);
  assert.equal(r.arq.para, A);
  assert.equal(r.hist, 1);
  assert.deepEqual(r.torta, [[A, 400]]);
  assert.equal(r.movsB, 0);
  assert.ok(r.ap.includes('Cream cheese B'));
  assert.equal(r.cod, A);                 // a próxima nota do fornecedor do B casa pelo código com o que fica
  assert.deepEqual(r.dre, antes.dre);     // CMV do DRE (lançamentos) do mês fechado igual
  assert.deepEqual(r.cmv, antes.cmv);     // CMV real por contagem do mês fechado igual
}));

test('contagem com os dois produtos: os itens viram um só, com o valor congelado, e o CMV real do mês não muda', () => comDemo(() => {
  // a contagem de fim de outubro (ou a primeira de novembro) ganha os dois produtos, sem valorCont (como as contagens antigas)
  a.avaliar(`(function(){var c=DB.contagens.filter(function(c){return c.data<'2026-12-01';}).sort(function(x,y){return y.data.localeCompare(x.data);})[0];
    c.itens.push({insumoId:'${A}',teorico:1,contado:1.5,dif:0.5,valorDif:20},{insumoId:'${B}',teorico:0.5,contado:0.5,dif:0,valorDif:0});__cid=c.id;})()`);
  const R = `{de:'2026-10-31',ate:'2026-11-30'}`;
  const antes = js(`cmvRealDetalhe(${R})`);
  js(`insUnificar('${A}',['${A}','${B}'],{})`);
  const depois = js(`cmvRealDetalhe(${R})`);
  // o dinheiro é o mesmo; só o número de itens contados cai um (os dois viraram um)
  const din = (d) => ({ pct: d.pct, ei: d.ei, co: d.co, ef: d.ef, consumo: d.consumo, ini: d.ini.valor, fim: d.fim.valor });
  assert.deepEqual(din(depois), din(antes));
  assert.ok(antes.fim.nContados + antes.ini.nContados - depois.fim.nContados - depois.ini.nContados === 1);
  const it = js(`DB.contagens.find(function(c){return c.id===__cid;}).itens.filter(function(x){return x.insumoId==='${A}'||x.insumoId==='${B}';})`);
  assert.equal(it.length, 1);
  assert.equal(it[0].insumoId, A);
  assert.equal(it[0].contado, 2);
  assert.equal(it[0].teorico, 1.5);
}));

test('un × kg: sem a conversão não unifica; com "1 un = 1,2 kg" converte estoque, livro e receita', () => comDemo(() => {
  a.avaliar(`DB.insumos['mock-cc-pote']={id:'mock-cc-pote',nome:'Cream cheese pote',cat:'Laticínios',grupo:'CMV',sub:'Laticínios',tipo:'pronto',uni:'un',preco:60,qtd:1,fornecedor:'Outro Exemplo',noEstoque:true};
    estMov('entrada','mock-cc-pote',2,{custo:60,origem:'manual',data:'2026-12-05'});
    DB.fichas['mock-ficha-torta-cream'].comps.push(['mock-cc-pote',1]);`);
  const sem = js(`(function(){var p=insUnifPrevia('${A}',['${A}','mock-cc-pote'],{});return {ok:p.ok,erros:p.erros};})()`);
  assert.equal(sem.ok, false);
  assert.match(sem.erros.join(' '), /1 un/);
  assert.equal(js(`insUnificar('${A}',['${A}','mock-cc-pote'],{})`), null);
  assert.equal(js(`!!DB.insumos['mock-cc-pote']`), true);
  const reg = js(`insUnificar('${A}',['${A}','mock-cc-pote'],{'mock-cc-pote':'1,2'})`);
  assert.equal(reg.de[0].fator, 1.2);
  const r = js(`{saldo:DB.insumos['${A}'].estoqueAtual,cmp:estCustoAtual(DB.insumos['${A}']),comps:DB.fichas['mock-ficha-torta-cream'].comps,
    mov:DB.estoqueMov.filter(function(m){return m.unifDe==='mock-cc-pote';}).map(function(m){return [m.insumoId,m.q,m.custo,m.valor];})}`);
  assert.equal(r.saldo, 4.4);                                   // 2 kg + 2 un × 1,2 kg
  assert.equal(r.cmp, +((2 * 40 + 2.4 * 50) / 4.4).toFixed(4));  // R$ 60/un = R$ 50/kg
  assert.deepEqual(r.mov, [[A, 2.4, 50, 120]]);                 // o valor do movimento não muda
  assert.deepEqual(r.comps, [['mock-cream-cheese-b', 400], [A, 1200]]);   // 1 un = 1.200 g; o B (não unificado aqui) fica
}));

test('preparado e revenda ficam de fora', () => comDemo(() => {
  a.avaliar(`DB.insumos['${B}'].revenda=true;`);
  const p = js(`insUnifPrevia('${A}',['${A}','${B}'],{}).ok`);
  assert.equal(p, false);
}));

test('aviso de duplicado: mesmo nome pela lmNorm e mesma categoria', () => comDemo(() => {
  assert.equal(js(`(insDuplicadoDe('cream cheese','Laticínios')||{}).id`), A);
  assert.equal(js(`(insDuplicadoDe('CREAM  CHEESE','laticinios')||{}).id`), A);
  assert.equal(js(`insDuplicadoDe('cream cheese','Mercearia')`), null);
  assert.equal(js(`insDuplicadoDe('cream cheese light','Laticínios')`), null);
}));

test('só o administrador da conta vê e usa a unificação', () => comDemo(() => {
  const quem = (perms, nivel) => js(`(function(){var p=MEMBRO_PERMS,n=MEMBRO_NIVEL;MEMBRO_PERMS=${JSON.stringify(perms)};MEMBRO_NIVEL=${JSON.stringify(nivel)};var r=insUnifPode();MEMBRO_PERMS=p;MEMBRO_NIVEL=n;return r;})()`);
  assert.equal(quem(null, ''), true);                        // dono (e a Lidera no app do cliente)
  assert.equal(quem(['insumos', 'estoque'], 'admin'), true);
  assert.equal(quem(['insumos', 'estoque'], 'gerente'), false);
  assert.equal(quem(['insumos', 'estoque'], 'estoquista'), false);
}));
