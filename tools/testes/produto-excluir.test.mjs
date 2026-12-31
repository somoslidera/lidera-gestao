// "Excluir produto" é permissão da pessoa (Equipe → acesso), como "Cadastrar produto novo".
// Pedido de cliente (dez/2026): um produto em uso foi excluído do cadastro por engano e as fichas ficaram com o ingrediente apagado.
// podeExcluirProd(): dono e administrador sempre; membro segue a caixinha gravada (sub.prod_excluir); quem nunca teve a caixinha
// gravada segue como era (exclui): nenhum restaurante muda sozinho. Vale para produto comprado e preparado, pelos três caminhos
// que apagam produto: a lixeira, a troca por outro produto e "apagar mesmo assim".
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
a.avaliar(`__X={avisos:[],
  como(q,f){var p=MEMBRO_PERMS,s=MEMBRO_SUB,n=MEMBRO_NIVEL;MEMBRO_PERMS=q.perms;MEMBRO_SUB=q.sub;MEMBRO_NIVEL=q.nivel||'';try{return f();}finally{MEMBRO_PERMS=p;MEMBRO_SUB=s;MEMBRO_NIVEL=n;}},
  prod(id,o){DB.insumos[id]=Object.assign({id:id,nome:'Produto '+id,tipo:'pronto',uni:'kg',cat:'Mercearia',preco:10,qtd:1},o||{});return DB.insumos[id];}
};toast=function(m){__X.avisos.push(String(m));};true`);
const DONO = { perms: null, sub: null };
const membro = (sub, nivel) => ({ perms: ['insumos', 'fichas', 'estoque'], sub, nivel: nivel || 'personalizado' });
const pode = (quem) => J(`__X.como(${JSON.stringify(quem)},function(){return podeExcluirProd();})`);

test('dono e administrador sempre excluem, com qualquer marcação', () => {
  assert.equal(pode(DONO), true);
  assert.equal(pode(membro(null, 'admin')), true);
  assert.equal(pode(membro({ prod_excluir: false }, 'admin')), true);
});

test('a caixinha da pessoa manda: marcada exclui, desmarcada não', () => {
  assert.equal(pode(membro({ mov: true, prod_excluir: true })), true);
  assert.equal(pode(membro({ mov: true, prod_excluir: false })), false);
});

test('quem nunca teve a caixinha gravada continua excluindo (nenhum restaurante muda sozinho)', () => {
  assert.equal(pode(membro(null)), true);                                   // membro sem sub
  assert.equal(pode(membro({ mov: true, nota: true, prod_novo: false })), true);   // sub gravado antes de a permissão existir
  assert.equal(pode(membro(null, 'gerente')), true);
});

test('excluir não tem ligação com cadastrar produto novo: uma caixinha não mexe na outra', () => {
  const r = J(`__X.como(${JSON.stringify(membro({ prod_novo: true, prod_excluir: false }))},function(){return [podeCriarProd(),podeExcluirProd()];})`);
  assert.deepEqual(r, [true, false]);
  const s = J(`__X.como(${JSON.stringify(membro({ prod_novo: false, prod_excluir: true }))},function(){return [podeCriarProd(),podeExcluirProd()];})`);
  assert.deepEqual(s, [false, true]);
});

test('lixeira do produto (delInsumo): sem a permissão avisa e não abre confirmação nem troca; o produto fica', () => {
  const r = J(`(function(){__X.prod('px1');__X.avisos.length=0;const conf=uxConfirma;let abriu=0;uxConfirma=function(){abriu++;};
    const troca=insTrocaModal;let trocou=0;insTrocaModal=function(){trocou++;};
    try{__X.como(${JSON.stringify(membro({ prod_excluir: false }))},function(){delInsumo('px1');});
      const sem={abriu:abriu,trocou:trocou,existe:!!DB.insumos.px1,aviso:__X.avisos.slice()};
      __X.como(${JSON.stringify(membro({ prod_excluir: true }))},function(){delInsumo('px1');});
      return {sem:sem,com:{abriu:abriu,existe:!!DB.insumos.px1}};}finally{uxConfirma=conf;insTrocaModal=troca;delete DB.insumos.px1;}})()`);
  assert.deepEqual(r.sem, { abriu: 0, trocou: 0, existe: true, aviso: ['Seu acesso não permite excluir produto. Peça ao administrador.'] });
  assert.equal(r.com.abriu, 1, 'com a permissão, a confirmação de excluir abre como sempre');
});

test('produto em uso numa ficha: a troca que apaga e o "apagar mesmo assim" também pedem a permissão', () => {
  const r = J(`(function(){__X.prod('px2');__X.prod('px3');const f=Object.values(DB.fichas).find(x=>Array.isArray(x.comps)&&x.comps.length&&!fRev(x));
    const antes=JSON.stringify(f.comps);f.comps.push(['px2',0.1]);__X.avisos.length=0;const fim=insTrocaFim;let fins=0;insTrocaFim=function(){fins++;};
    const render=insTrocaRender;insTrocaRender=function(){};
    try{const usos=insUsos('px2').length;_troca={id:'px2',para:'',volta:''};
      __X.como(${JSON.stringify(membro({ prod_excluir: false }))},function(){insTrocaSem();});
      const sem1={existe:!!DB.insumos.px2,fins:fins,lapide:!!(DB.insApagados||{}).px2};
      _troca={id:'px2',para:'px3',volta:''};
      __X.como(${JSON.stringify(membro({ prod_excluir: false }))},function(){insTrocaAplicar();});
      const sem2={existe:!!DB.insumos.px2,fins:fins,naFicha:f.comps.some(c=>c[0]==='px2'),trocou:f.comps.some(c=>c[0]==='px3')};
      const avisos=__X.avisos.slice();
      _troca={id:'px2',para:'px3',volta:''};
      __X.como(${JSON.stringify(membro({ prod_excluir: true }))},function(){insTrocaAplicar();});
      const com={existe:!!DB.insumos.px2,fins:fins,trocou:f.comps.some(c=>c[0]==='px3')};
      return {usos:usos,sem1:sem1,sem2:sem2,avisos:avisos,com:com};}
    finally{insTrocaFim=fim;insTrocaRender=render;_troca=null;f.comps=JSON.parse(antes);delete DB.insumos.px2;delete DB.insumos.px3;if(DB.insApagados)delete DB.insApagados.px2;}})()`);
  assert.equal(r.usos, 1);
  assert.deepEqual(r.sem1, { existe: true, fins: 0, lapide: false }, '"apagar mesmo assim" sem a permissão não apaga');
  assert.deepEqual(r.sem2, { existe: true, fins: 0, naFicha: true, trocou: false }, 'a troca que apaga, sem a permissão, não troca nem apaga');
  assert.equal(r.avisos.length, 2);
  assert.deepEqual(r.com, { existe: false, fins: 1, trocou: true }, 'com a permissão, troca e apaga como sempre');
});

test('religar um ingrediente já apagado (troca sem apagar nada) não depende da permissão de excluir', () => {
  const r = J(`(function(){__X.prod('px5');const f=Object.values(DB.fichas).find(x=>Array.isArray(x.comps)&&x.comps.length&&!fRev(x));
    const antes=JSON.stringify(f.comps);f.comps.push(['px4',0.1]);DB.insApagados=DB.insApagados||{};DB.insApagados.px4={nome:'Apagado',uni:'kg',em:hoje()};
    const fim=insTrocaFim;let fins=0;insTrocaFim=function(){fins++;};const render=insTrocaRender;insTrocaRender=function(){};
    try{_troca={id:'px4',para:'px5',volta:''};__X.como(${JSON.stringify(membro({ prod_excluir: false }))},function(){insTrocaAplicar();});
      return {fins:fins,trocou:f.comps.some(c=>c[0]==='px5'),velho:f.comps.some(c=>c[0]==='px4')};}
    finally{insTrocaFim=fim;insTrocaRender=render;_troca=null;f.comps=JSON.parse(antes);delete DB.insumos.px5;delete DB.insApagados.px4;}})()`);
  assert.deepEqual(r, { fins: 1, trocou: true, velho: false });
});

test('caixinha na janela do acesso: mostra o gravado; membro de antes da caixinha aparece marcado (salvar não tira a permissão por engano)', () => {
  const marcado = (m) => J(`subMarcado(${JSON.stringify(m)},'prod_excluir')`);
  assert.equal(marcado({}), true);
  assert.equal(marcado({ sub: { mov: true, prod_novo: false } }), true);
  assert.equal(marcado({ sub: { prod_excluir: true } }), true);
  assert.equal(marcado({ sub: { prod_excluir: false } }), false);
});

test('modelos de acesso: quem vê Produtos nasce podendo excluir, como hoje; chefe de setor, produção e financeiro, sem', () => {
  const n = J(`Object.fromEntries(Object.keys(NIVEIS).map(function(k){return [k,NIVEIS[k].sub?NIVEIS[k].sub.prod_excluir:null];}))`);
  assert.deepEqual(n, { admin: true, gerente: true, operador: true, estoquista: true, estoquista_compras: true, chefe: false, producao: false,
    compras: true, fiscal: true, financeiro: false, personalizado: null });
  assert.equal(J(`ESTOQUE_SUBS.filter(function(x){return x[0]==='prod_excluir';})[0][1]`), 'Excluir produto');
  assert.equal(J(`SUB_MARCAR.indexOf('prod_excluir')`), -1);
});

test('versão maior sobe junto: aba aberta com o código antigo é obrigada a atualizar (lá a lixeira ainda aparece)', () => {
  assert.ok(J('VER_MAIOR') >= '2026-12-30');
});
