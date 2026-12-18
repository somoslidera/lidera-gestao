// Pente fino de 17/12/2026: defeitos de lógica que mexem com dinheiro ou travam a tela.
// Cada teste reproduz o defeito do jeito que ele aparecia (falha na main de antes desta correção).
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, comDB, dbDaDemo, jsonDe, cents } from './demo.mjs';

const a = app();
/** Roda `fn` com "hoje" trocado dentro do app (a demo fica onde está; só a régua do calendário anda). */
function noDia(iso, fn) {
  a.ctx.__hoje = iso; a.avaliar('var __hojeISO=hojeISO;hojeISO=function(){return __hoje;}');
  try { return fn(); } finally { a.avaliar('hojeISO=__hojeISO'); }
}

test('ano errado: a virada do ano não passa a acusar o histórico de dois anos atrás', () => {
  const ruins = (dia) => noDia(dia, () => jsonDe(a, `['2010-03-01','2024-12-31','2025-01-01','2025-06-15','2026-06-15','2027-06-15','2028-06-15','2029-01-01',''].filter(anoErrado)`));
  assert.deepStrictEqual(ruins('2026-12-17'), ['2010-03-01', '2024-12-31', '2028-06-15', '2029-01-01', ''], 'em 2026 a régua é a mesma de antes');
  assert.deepStrictEqual(ruins('2027-01-01'), ['2010-03-01', '2024-12-31', '2029-01-01', ''], 'em 01/01/2027 os lançamentos de 2025 continuam sendo histórico');
  assert.deepStrictEqual(ruins('2028-01-01'), ['2010-03-01', '2024-12-31', ''], 'e em 2028 os de 2026 também');
});

test('ano errado: com um ano de histórico legítimo, o aviso e o botão Corrigir não aparecem na virada', () => {
  const db = dbDaDemo(a);
  db.lancamentos.forEach((l) => { if (l && l.data) l.data = '2025' + l.data.slice(4); });   // restaurante com 2025 inteiro lançado
  comDB(a, db, () => {
    assert.equal(noDia('2026-12-17', () => jsonDe(a, 'datasAnoRuins().length')), 0);
    assert.equal(noDia('2027-01-01', () => jsonDe(a, 'datasAnoRuins().length')), 0);
    assert.equal(noDia('2027-01-01', () => jsonDe(a, 'saudeDados().ano')), 0);
  });
});

test('meio de recebimento novo: dar o nome à bandeira não regrava os lançamentos que estavam sem forma', () => {
  const db = dbDaDemo(a);
  db.lancamentos.slice(0, 40).forEach((l) => { l.forma = ''; });
  db.lancamentos.push({ id: 'pf_rec', tipo: 'receita', grupo: 'Receita', sub: '', valor: 10000, data: '2026-12-05', forma: '' });
  comDB(a, db, () => {
    const antes = jsonDe(a, '({semForma:DB.lancamentos.filter(l=>!l.forma).length,semSub:DB.lancamentos.filter(l=>!l.sub).length})');
    assert.ok(antes.semForma >= 41);
    a.avaliar("(function(){const ms=meiosRec();ms.push({id:'mr_pf',nome:'',tipo:'Crédito',taxa:5});DB.fin.meios=ms;sincronizarMeios();meioSet(ms.length-1,'nome','Visa Teste');})()");
    const depois = jsonDe(a, `({semForma:DB.lancamentos.filter(l=>!l.forma).length,semSub:DB.lancamentos.filter(l=>!l.sub).length,
      naBandeira:DB.lancamentos.filter(l=>l.forma==='Visa Teste'||l.sub==='Visa Teste').length,nome:meioPorId('mr_pf').nome,
      naLista:DB.formasPagamento.includes('Visa Teste'),vazios:DB.formasPagamento.filter(x=>!(''+(x||'')).trim()).length,
      subRec:DB.categorias['Receita'].subs.includes('Visa Teste'),subVazia:DB.categorias['Receita'].subs.filter(x=>!(''+(x||'')).trim()).length})`);
    assert.equal(depois.naBandeira, 0, 'nenhum lançamento antigo passa a constar na bandeira nova');
    assert.equal(depois.semForma, antes.semForma);
    assert.equal(depois.semSub, antes.semSub);
    assert.deepStrictEqual([depois.nome, depois.naLista, depois.subRec, depois.vazios, depois.subVazia], ['Visa Teste', true, true, 0, 0], 'a bandeira entra na lista de formas e nas subcategorias de Receita, sem sobra em branco');
  });
});

test('meio de recebimento que já tinha nome: renomear continua levando os lançamentos junto', () => {
  const db = dbDaDemo(a);
  comDB(a, db, () => {
    const m = jsonDe(a, "(function(){const ms=meiosRec();const i=ms.findIndex(m=>m.nome&&DB.lancamentos.some(l=>l.forma===m.nome));return {i,nome:ms[i].nome,n:DB.lancamentos.filter(l=>l.forma===ms[i].nome).length};})()");
    assert.ok(m.n > 0, 'a demo tem lançamento nessa forma');
    a.ctx.__i = m.i; a.avaliar("meioSet(__i,'nome','Bandeira Renomeada')");
    assert.equal(jsonDe(a, "DB.lancamentos.filter(l=>l.forma==='Bandeira Renomeada').length"), m.n);
    a.ctx.__velho = m.nome; assert.equal(jsonDe(a, 'DB.lancamentos.filter(l=>l.forma===__velho).length'), 0);
  });
});

test('custo do preparado: a mesma base usada por dois caminhos custa nas duas vezes', () => {
  const db = dbDaDemo(a);
  Object.assign(db.insumos, {
    pf_tom: { id: 'pf_tom', nome: 'Tomate PF', tipo: 'pronto', uni: 'kg', preco: 10, qtd: 1 },
    pf_molho: { id: 'pf_molho', nome: 'Molho PF', tipo: 'preparado', uni: 'kg', rendimento: 1, comps: [['pf_tom', 1000]] },                 // R$ 10/kg
    pf_recheio: { id: 'pf_recheio', nome: 'Recheio PF', tipo: 'preparado', uni: 'kg', rendimento: 1, comps: [['pf_molho', 500]] },           // R$ 5/kg
    pf_lasanha: { id: 'pf_lasanha', nome: 'Lasanha PF', tipo: 'preparado', uni: 'kg', rendimento: 2, comps: [['pf_molho', 1000], ['pf_recheio', 1000]] },   // 10 + 5 = R$ 15 em 2 kg
    pf_dobro: { id: 'pf_dobro', nome: 'Dobro PF', tipo: 'preparado', uni: 'kg', rendimento: 1, comps: [['pf_molho', 300], ['pf_molho', 700]] },   // a mesma base em duas linhas = R$ 10
    pf_ciclo_a: { id: 'pf_ciclo_a', nome: 'Ciclo A', tipo: 'preparado', uni: 'kg', rendimento: 1, comps: [['pf_ciclo_b', 1000], ['pf_tom', 1000]] },
    pf_ciclo_b: { id: 'pf_ciclo_b', nome: 'Ciclo B', tipo: 'preparado', uni: 'kg', rendimento: 1, comps: [['pf_ciclo_a', 1000]] },
  });
  comDB(a, db, () => {
    const kg = (id) => cents(jsonDe(a, `custoInsumoBase(DB.insumos['${id}'])*1000`));
    assert.equal(kg('pf_molho'), 1000);
    assert.equal(kg('pf_recheio'), 500);
    assert.equal(kg('pf_lasanha'), 750, 'R$ 15 em 2 kg (antes saía R$ 5,00/kg: o recheio vinha de graça)');
    assert.equal(kg('pf_dobro'), 1000, 'a mesma base em duas linhas soma as duas');
    assert.ok(Number.isFinite(kg('pf_ciclo_a')), 'receita que cita a si mesma por outra continua sem travar');
    assert.equal(kg('pf_ciclo_a'), 1000, 'no ciclo, a volta vale zero e o resto (o tomate direto) é somado');
  });
});

test('nome da porção: rótulo curto, sem sinais de marcação', () => {
  assert.deepStrictEqual(jsonDe(a, `['concha','<b>fatia</b>','copo "grande"','  bolinho ','600','<>'].map(prepPorcaoNomeOk)`), ['concha', 'bfatia/b', 'copo grande', 'bolinho', '', '']);
  const db = dbDaDemo(a);
  db.insumos.pf_p = { id: 'pf_p', nome: 'Feijão PF', tipo: 'preparado', uni: 'kg', rendimento: 2, porcaoBase: 200, porcaoNome: '<i>concha</i>', comps: [] };
  comDB(a, db, () => assert.equal(jsonDe(a, "prepPorcaoTxt(DB.insumos.pf_p,2)"), '10 iconcha/is'));
});

test('permutas: nome de fornecedor com aspas e apóstrofo não quebra os botões', () => {
  const db = dbDaDemo(a);
  const nome = `Padaria D'Ávila "Centro" &#39;x`;
  comDB(a, db, () => {
    a.ctx.__nome = nome;
    a.avaliar("DB.lancamentos.push({id:'pf_perm',tipo:'despesa',grupo:'CMV',sub:'',valor:300,data:'2026-12-02',fornecedor:__nome,forma:permutaFormaNome()})");
    const html = jsonDe(a, 'finPermutas()');
    const attrs = [...html.matchAll(/onclick="([^"]*)"/g)].map((m) => m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
    const lancar = attrs.filter((x) => x.startsWith('permutaLancar(') && x.includes('Padaria'));
    assert.ok(lancar.length >= 1, 'o botão Lançar consumo do fornecedor está na tela');
    for (const js of lancar) {
      const visto = [];
      new Function('permutaLancar', js)((n, r) => visto.push([n, r]));   // o navegador decodifica o atributo e roda como JavaScript
      assert.deepStrictEqual(visto, [[nome, true]], 'o clique recebe o nome exatamente como foi gravado');
    }
    for (const x of attrs) assert.doesNotThrow(() => new Function(x), 'todo onclick da tela é JavaScript válido: ' + x.slice(0, 60));
  });
});

test('abrir para editar um registro que outra pessoa excluiu avisa, em vez de estourar', () => {
  comDB(a, dbDaDemo(a), () => {
    for (const js of ["editPreparado('nao-existe')", "editFicha('nao-existe')", "editInsumo('nao-existe')", "editMembro('nao-existe')"]) assert.doesNotThrow(() => a.avaliar(js), js);
  });
});
