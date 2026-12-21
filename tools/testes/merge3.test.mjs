// merge3: mesclagem em 3 vias do salvamento multiusuário (CLAUDE.md → "Modelo de dados e salvamento"). #204.
// Trava o comportamento, inclusive os que parecem bug (marcados com BUG DOCUMENTADO). O #278 trocou o do registro inteiro pela mesclagem campo a campo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from './demo.mjs';

const a = app();
/** merge3(base, mine, theirs) com objetos do Node; devolve objeto do Node (passa por JSON, como o app faz ao gravar). */
const m3 = (base, mine, theirs) => {
  const arg = (v) => (v === undefined ? 'undefined' : `JSON.parse(${JSON.stringify(JSON.stringify(v))})`);
  const r = a.avaliar(`JSON.stringify(merge3(${arg(base)},${arg(mine)},${arg(theirs)}))`);
  return r === undefined ? undefined : JSON.parse(r);
};

test('valor simples: vence o meu se eu mudei; se não mudei, vale o dele', () => {
  assert.equal(m3(1, 2, 3), 2);                 // os dois mudaram: o meu
  assert.equal(m3(1, 1, 3), 3);                 // só ele mudou
  assert.equal(m3(1, 2, 1), 2);                 // só eu mudei
  assert.equal(m3('a', 'a', 'a'), 'a');
  assert.equal(m3(true, false, true), false);
  assert.equal(m3(undefined, 5, undefined), 5);  // ele não tem: fica o meu
  assert.equal(m3(undefined, undefined, 7), 7);  // eu não tenho: fica o dele
});

test('objeto comum (sem id): combina chave a chave', () => {
  const base = { conta: { nome: 'A', tel: '1' }, cmvAlvo: 30 };
  const mine = { conta: { nome: 'B', tel: '1' }, cmvAlvo: 30 };
  const theirs = { conta: { nome: 'A', tel: '2' }, cmvAlvo: 28 };
  assert.deepEqual(m3(base, mine, theirs), { conta: { nome: 'B', tel: '2' }, cmvAlvo: 28 });
});

test('chave que um lado apagou e o outro não mexeu some; se o outro mexeu, fica', () => {
  const base = { x: 1, y: 1 };
  assert.deepEqual(m3(base, { y: 1 }, { x: 1, y: 1 }), { y: 1 });          // eu apaguei x, ele não mexeu
  assert.deepEqual(m3(base, { y: 1 }, { x: 9, y: 1 }), { x: 9, y: 1 });    // eu apaguei x, ele mudou x
});

test('coleção com id (mapa id -> registro): combina por registro', () => {
  const base = { insumos: { i1: { id: 'i1', nome: 'Arroz' }, i2: { id: 'i2', nome: 'Feijao' } } };
  const mine = { insumos: { i1: { id: 'i1', nome: 'Arroz tipo 1' }, i2: { id: 'i2', nome: 'Feijao' }, i3: { id: 'i3', nome: 'Sal' } } };
  const theirs = { insumos: { i1: { id: 'i1', nome: 'Arroz' }, i2: { id: 'i2', nome: 'Feijao preto' }, i4: { id: 'i4', nome: 'Oleo' } } };
  assert.deepEqual(m3(base, mine, theirs).insumos, {
    i1: { id: 'i1', nome: 'Arroz tipo 1' },   // só eu mudei
    i2: { id: 'i2', nome: 'Feijao preto' },   // só ele mudou
    i3: { id: 'i3', nome: 'Sal' },            // novo meu
    i4: { id: 'i4', nome: 'Oleo' },           // novo dele
  });
});

test('coleção com id: apagar de um lado só vale se o outro não mexeu no registro', () => {
  const base = { fichas: { f1: { id: 'f1', n: 1 }, f2: { id: 'f2', n: 1 } } };
  const mine = { fichas: { f2: { id: 'f2', n: 1 } } };                                   // apaguei f1
  const theirs = { fichas: { f1: { id: 'f1', n: 1 }, f2: { id: 'f2', n: 1 } } };         // ele não mexeu
  assert.deepEqual(m3(base, mine, theirs).fichas, { f2: { id: 'f2', n: 1 } });
  const theirs2 = { fichas: { f1: { id: 'f1', n: 2 }, f2: { id: 'f2', n: 1 } } };        // ele mexeu em f1
  assert.deepEqual(m3(base, mine, theirs2).fichas, { f1: { id: 'f1', n: 2 }, f2: { id: 'f2', n: 1 } });
});

// ---- Mesclagem campo a campo do registro com id (#278) ----
test('mapa com id, os dois mexeram no mesmo registro em campos diferentes: cada campo fica com quem mudou (#278)', () => {
  // Antes (BUG DOCUMENTADO no #204): o registro inteiro do meu vencia e a mudança dele (preco) sumia.
  const base = { insumos: { i1: { id: 'i1', nome: 'Arroz', preco: 5 } } };
  const mine = { insumos: { i1: { id: 'i1', nome: 'Arroz tipo 1', preco: 5 } } };
  const theirs = { insumos: { i1: { id: 'i1', nome: 'Arroz', preco: 6 } } };
  assert.deepEqual(m3(base, mine, theirs).insumos.i1, { id: 'i1', nome: 'Arroz tipo 1', preco: 6 });
});

test('mapa com id: os dois mudaram o MESMO campo, vence o meu; os outros campos seguem quem mudou', () => {
  const base = { insumos: { i1: { id: 'i1', nome: 'Arroz', preco: 5, minimo: 2 } } };
  const mine = { insumos: { i1: { id: 'i1', nome: 'Arroz', preco: 7, minimo: 2 } } };
  const theirs = { insumos: { i1: { id: 'i1', nome: 'Arroz', preco: 6, minimo: 4 } } };
  assert.deepEqual(m3(base, mine, theirs).insumos.i1, { id: 'i1', nome: 'Arroz', preco: 7, minimo: 4 });
});

test('lista com id (lancamentos): campos diferentes do mesmo registro se juntam; no mesmo campo vence o meu (#278)', () => {
  const base = [{ id: 'a', valor: 10, pago: false, obs: '' }];
  const mine = [{ id: 'a', valor: 10, pago: true, obs: '' }];
  const theirs = [{ id: 'a', valor: 12, pago: false, obs: 'conferido' }];
  assert.deepEqual(m3(base, mine, theirs), [{ id: 'a', valor: 12, pago: true, obs: 'conferido' }]);
  const theirs2 = [{ id: 'a', valor: 10, pago: false, obs: 'x' }];
  assert.deepEqual(m3(base, [{ id: 'a', valor: 11, pago: true, obs: 'y' }], theirs2), [{ id: 'a', valor: 11, pago: true, obs: 'y' }]);
});

test('registro com id: campo que um lado apagou e o outro editou fica com a edição; campo que um apagou e o outro nao mexeu some (#278)', () => {
  const base = { insumos: { i1: { id: 'i1', nome: 'Arroz', obs: 'a', marca: 'M' } } };
  const mine = { insumos: { i1: { id: 'i1', nome: 'Arroz 2' } } };                                 // apaguei obs e marca
  const theirs = { insumos: { i1: { id: 'i1', nome: 'Arroz', obs: 'b', marca: 'M' } } };           // ele editou obs
  assert.deepEqual(m3(base, mine, theirs).insumos.i1, { id: 'i1', nome: 'Arroz 2', obs: 'b' });    // obs: edição dele fica; marca: ele nao mexeu, some
  const r = m3(base, { insumos: { i1: { id: 'i1', nome: 'Arroz', obs: 'a', marca: 'M', cor: 'v' } } }, { insumos: { i1: { id: 'i1', nome: 'Arroz', obs: 'a' } } });
  assert.deepEqual(r.insumos.i1, { id: 'i1', nome: 'Arroz', obs: 'a', cor: 'v' });                 // ele apagou marca (eu nao mexi): some; campo novo meu fica
});

test('registro com id: campo aninhado é um valor só; se os dois mudaram, vence o meu inteiro (conservador, #278)', () => {
  const base = { fichas: { f1: { id: 'f1', nome: 'Prato', ing: [{ i: 'a', q: 1 }], tags: { x: 1, y: 1 } } } };
  const mine = { fichas: { f1: { id: 'f1', nome: 'Prato', ing: [{ i: 'a', q: 2 }], tags: { x: 1, y: 1 } } } };
  const theirs = { fichas: { f1: { id: 'f1', nome: 'Prato 2', ing: [{ i: 'a', q: 1 }, { i: 'b', q: 1 }], tags: { x: 1, y: 9 } } } };
  const r = m3(base, mine, theirs).fichas.f1;
  assert.deepEqual(r.ing, [{ i: 'a', q: 2 }]);        // os dois mudaram a lista: a minha, sem misturar
  assert.equal(r.nome, 'Prato 2');                    // só ele mudou
  assert.deepEqual(r.tags, { x: 1, y: 9 });           // só ele mudou o objeto: o dele
});

test('registro com id: se só um lado mexeu, vale o registro dele inteiro (nada muda no que já funcionava)', () => {
  const base = { insumos: { i1: { id: 'i1', preco: 5 } } };
  assert.deepEqual(m3(base, base, { insumos: { i1: { id: 'i1', preco: 6, nova: 1 } } }).insumos.i1, { id: 'i1', preco: 6, nova: 1 });
  assert.deepEqual(m3(base, { insumos: { i1: { id: 'i1', preco: 7 } } }, base).insumos.i1, { id: 'i1', preco: 7 });
});

test('registro apagado de um lado e editado do outro: a edição mantém o registro (igual a antes, #278 não muda)', () => {
  const base = { insumos: { i1: { id: 'i1', preco: 5, minimo: 1 } } };
  assert.deepEqual(m3(base, { insumos: {} }, { insumos: { i1: { id: 'i1', preco: 6, minimo: 1 } } }).insumos, { i1: { id: 'i1', preco: 6, minimo: 1 } });
  assert.deepEqual(m3(base, { insumos: { i1: { id: 'i1', preco: 6, minimo: 1 } } }, { insumos: {} }).insumos, { i1: { id: 'i1', preco: 6, minimo: 1 } });
});

test('registro com id: tipo diferente de um lado (objeto contra valor): vence o meu, sem quebrar (#278)', () => {
  const base = { insumos: { i1: { id: 'i1', a: 1 } } };
  const mine = { insumos: { i1: { id: 'i1', a: 2 } } };
  const theirs = { insumos: { i1: null } };
  assert.deepEqual(m3(base, mine, theirs).insumos.i1, { id: 'i1', a: 2 });
});

// Ordem mudou em 21/12/2026 (#86): antes, meus primeiro e depois os dele. Agora a ordem da nuvem (dele) primeiro e
// depois os que só eu tenho, para a gravação seguinte à mescla ser um remendo pequeno, não a lista inteira.
test('lista de registros com id: união por id, na ordem dele (a nuvem) primeiro, depois os que só eu tenho', () => {
  const base = [{ id: 'a', v: 1 }, { id: 'b', v: 1 }];
  const mine = [{ id: 'a', v: 2 }, { id: 'b', v: 1 }, { id: 'c', v: 1 }];
  const theirs = [{ id: 'b', v: 3 }, { id: 'd', v: 1 }];                                 // ele apagou a (eu mexi: fica) e mudou b
  assert.deepEqual(m3(base, mine, theirs), [{ id: 'b', v: 3 }, { id: 'd', v: 1 }, { id: 'a', v: 2 }, { id: 'c', v: 1 }]);
});

test('lista de registros com id: dois mexeram no mesmo id, vence o meu', () => {
  const base = [{ id: 'a', v: 1 }];
  assert.deepEqual(m3(base, [{ id: 'a', v: 2 }], [{ id: 'a', v: 3 }]), [{ id: 'a', v: 2 }]);
});

test('lista simples (sem registros): união, sem duplicar o que já existe', () => {
  assert.deepEqual(m3(['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'd']), ['a', 'b', 'c', 'd']);
  assert.deepEqual(m3(['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'c']), ['a', 'b', 'c']);
});

test('lista simples: item que ele apagou e eu não mexi sai; item que eu apaguei não volta', () => {
  assert.deepEqual(m3(['a', 'b', 'c'], ['a', 'b', 'c', 'x'], ['a', 'c']), ['a', 'c', 'x']);   // ele apagou b
  assert.deepEqual(m3(['a', 'b', 'c'], ['a', 'c'], ['a', 'b', 'c', 'y']), ['a', 'c', 'y']);   // eu apaguei b
});

test('lista simples: se só um lado mexeu, vale esse lado inteiro', () => {
  assert.deepEqual(m3(['a'], ['a'], ['a', 'z']), ['a', 'z']);
  assert.deepEqual(m3(['a'], ['q'], ['a']), ['q']);
});

test('BUG DOCUMENTADO: registro SEM id que os dois editaram duplica (por isso todo registro precisa de id)', () => {
  const base = [{ nome: 'Pao', qtd: 1 }];
  const mine = [{ nome: 'Pao', qtd: 2 }];
  const theirs = [{ nome: 'Pao', qtd: 3 }];
  assert.deepEqual(m3(base, mine, theirs), [{ nome: 'Pao', qtd: 2 }, { nome: 'Pao', qtd: 3 }]);
});

test('BUG DOCUMENTADO: basta UM registro sem id na lista para ela inteira virar união e duplicar', () => {
  const base = [{ id: 'a', v: 1 }, { v: 0 }];
  const mine = [{ id: 'a', v: 2 }, { v: 0 }];
  const theirs = [{ id: 'a', v: 3 }, { v: 0 }];
  assert.deepEqual(m3(base, mine, theirs), [{ id: 'a', v: 2 }, { v: 0 }, { id: 'a', v: 3 }]);
});

test('lista contra objeto (tipos diferentes): vale o meu se mudei, senão o dele', () => {
  assert.deepEqual(m3({ k: 1 }, ['x'], { k: 1 }), ['x']);
  assert.deepEqual(m3(['x'], ['x'], { k: 1 }), { k: 1 });
});

// ---- Saldo de estoque soma, não vence (#255): _mergeRegSaldo ----
const reg = (extra) => Object.assign({ id: 'p1', nome: 'Arroz' }, extra);
const cole = (r) => ({ insumos: { p1: r } });

test('saldo de estoque soma: servidor + a diferença que eu fiz', () => {
  const base = cole(reg({ estoqueAtual: 10 }));
  const mine = cole(reg({ estoqueAtual: 7 }));      // eu baixei 3
  const theirs = cole(reg({ estoqueAtual: 15 }));   // ele deu entrada de 5
  assert.equal(m3(base, mine, theirs).insumos.p1.estoqueAtual, 12);
});

test('saldo de estoque soma armazém por armazém (estoquePor) e estoqueAtual é a soma deles', () => {
  const base = cole(reg({ estoqueAtual: 10, estoquePor: { principal: 8, bar: 2 } }));
  const mine = cole(reg({ estoqueAtual: 9, estoquePor: { principal: 5, bar: 4 } }));      // principal -3, bar +2
  const theirs = cole(reg({ estoqueAtual: 12, estoquePor: { principal: 10, bar: 2 } }));  // principal +2
  const r = m3(base, mine, theirs).insumos.p1;
  assert.deepEqual(r.estoquePor, { principal: 7, bar: 4 });
  assert.equal(r.estoqueAtual, 11);
});

test('saldo de estoque: os outros campos do produto vencem campo a campo (o meu, se os dois mudaram)', () => {
  const base = cole(reg({ estoqueAtual: 10, preco: 5, forn: 'X' }));
  const mine = cole(reg({ estoqueAtual: 8, preco: 5, forn: 'Y' }));
  const theirs = cole(reg({ estoqueAtual: 11, preco: 6, forn: 'Z' }));
  const r = m3(base, mine, theirs).insumos.p1;
  assert.equal(r.estoqueAtual, 9);
  assert.equal(r.preco, 6);      // só ele mudou
  assert.equal(r.forn, 'Y');     // os dois mudaram: o meu
});

test('saldo de estoque: arredonda em 3 casas', () => {
  const base = cole(reg({ estoqueAtual: 1 }));
  const mine = cole(reg({ estoqueAtual: 0.7 }));
  const theirs = cole(reg({ estoqueAtual: 1.1 }));
  assert.equal(m3(base, mine, theirs).insumos.p1.estoqueAtual, 0.8);
});

test('saldo de estoque: se só um lado mexeu no produto, não soma nada (vale o lado que mexeu)', () => {
  const base = cole(reg({ estoqueAtual: 10 }));
  assert.equal(m3(base, cole(reg({ estoqueAtual: 4 })), base).insumos.p1.estoqueAtual, 4);
  assert.equal(m3(base, base, cole(reg({ estoqueAtual: 14 }))).insumos.p1.estoqueAtual, 14);
});

test('BUG DOCUMENTADO: o registro sem base (os dois criaram o mesmo id) não soma saldo: vence o meu', () => {
  const mine = cole(reg({ estoqueAtual: 3 }));
  const theirs = cole(reg({ estoqueAtual: 9 }));
  assert.equal(m3({ insumos: {} }, mine, theirs).insumos.p1.estoqueAtual, 3);
});
