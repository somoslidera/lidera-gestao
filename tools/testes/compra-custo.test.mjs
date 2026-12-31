// Compra excluída, corrigida ou trocada de produto: o custo do produto acompanha.
// Pedido de cliente (dez/2026): uma nota foi lançada no produto errado e excluída em seguida. O estoque voltou, mas o
// produto ficou com o preço, o fornecedor e o custo médio da nota excluída, e as fichas seguiram com o custo dela.
// Causa: excluir só desfazia o movimento do livro; `preco`/`qtd`/`fornecedor` e `cmp` do produto ficavam como a nota deixou.
// E cada vez que a nota era reaberta e salva, a entrada era refeita em cima do custo médio que já a continha (a média andava).
// Os testes usam as funções reais de lançar, editar e excluir, em produtos criados só para eles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
const perto = (v, esperado, msg) => assert.ok(Math.abs(v - esperado) < 0.00011, `${msg || 'valor'}: ${v} (esperado ${esperado})`);

a.avaliar(`__T={avisos:[],
  prod(id,o){DB.insumos[id]=Object.assign({id:id,nome:'Produto '+id,tipo:'pronto',uni:'kg',grupo:'CMV',sub:'Mercearia',cat:'Mercearia',preco:0,qtd:1,estoqueAtual:0},o||{});return DB.insumos[id];},
  linha(o){return Object.assign(lmBlank(),{grupo:'CMV',sub:'Mercearia',uni:'kg',forma:''},o);},
  // lança uma nota pelo caminho real (lancarModalSalvar); devolve os ids dos lançamentos criados
  lancar(linhas,tipo){const antes=new Set(DB.lancamentos.map(l=>l.id));lmTipoNota=tipo||'compra';lmNfe=null;lmObs='';lmEdit=null;lmPagtoModo='agora';
    lancDraft=linhas.map(o=>__T.linha(o));lancarModalSalvar(true);lmTipoNota='compra';return DB.lancamentos.filter(l=>!antes.has(l.id)).map(l=>l.id);},
  // reabre a nota inteira (editNota), deixa o teste mexer no rascunho e salva (lancarModalSalvarEdicao)
  editar(lancId,mexe){editNota(lancId);if(mexe)mexe(lancDraft);lancarModalSalvarEdicao();},
  saida(id,q){return estMov('saida',id,q,{origem:'manual',motivo:'Produção'});},
  ver(id){const i=DB.insumos[id];return {preco:i.preco,qtd:i.qtd,cmp:i.cmp==null?null:i.cmp,fornecedor:i.fornecedor||'',saldo:i.estoqueAtual,custoKg:custoInsumoBase(i)*1000,
    movs:estMovs().filter(m=>m.insumoId===id).length,compras:DB.lancamentos.filter(l=>l.insumoId===id).length};}
};toast=function(m){__T.avisos.push(String(m));};confirm=function(){return true;};true`);

const D = (n) => a.avaliar(`diasSoma(hojeISO(),${n})`);
const BR = (iso) => iso.split('-').reverse().join('/');

/** Produto com uma compra boa (6 kg a 17,80 do Fornecedor A, há 6 dias) e 3 kg já usados: saldo 3, custo médio 17,80. */
function base(id, extra = '') {
  return J(`(function(){__T.prod('${id}');
    const boa=__T.lancar([{desc:'Farinha',insumoId:'${id}',nf:'100-${id}',fornecedor:'Fornecedor A',qtd:6,vun:17.8,data:diasSoma(hojeISO(),-6)}])[0];
    __T.saida('${id}',3);${extra}
    return {boa:boa,ver:__T.ver('${id}')};})()`);
}
const errada = (id, o = {}) => J(`__T.lancar([Object.assign({desc:'Farinha',insumoId:'${id}',nf:'200-${id}',fornecedor:'Fornecedor B',qtd:10,vun:16,data:hojeISO()},${JSON.stringify(o)})])[0]`);

test('o caso do cliente: nota lançada no produto errado e excluída devolve preço, fornecedor, custo médio e custo da ficha', () => {
  const b = base('cc1');
  assert.deepEqual({ preco: b.ver.preco, qtd: b.ver.qtd, cmp: b.ver.cmp, saldo: b.ver.saldo, forn: b.ver.fornecedor }, { preco: 106.8, qtd: 6, cmp: 17.8, saldo: 3, forn: 'Fornecedor A' });
  const id = errada('cc1');
  const com = J(`__T.ver('cc1')`);
  assert.deepEqual({ preco: com.preco, qtd: com.qtd, saldo: com.saldo, forn: com.fornecedor }, { preco: 160, qtd: 10, saldo: 13, forn: 'Fornecedor B' });
  perto(com.cmp, (3 * 17.8 + 160) / 13, 'custo médio com a nota errada');
  perto(com.custoKg, 16, 'custo da ficha com a nota errada');
  const r = J(`(function(){const t=lancExcluirAplicar('${id}');return {t:t,ver:__T.ver('cc1'),existe:DB.lancamentos.some(l=>l.id==='${id}'),desfeito:estMovsDesfeitos().some(m=>m.refId==='${id}')};})()`);
  assert.deepEqual({ preco: r.ver.preco, qtd: r.ver.qtd, cmp: r.ver.cmp, saldo: r.ver.saldo, forn: r.ver.fornecedor }, { preco: 106.8, qtd: 6, cmp: 17.8, saldo: 3, forn: 'Fornecedor A' });
  perto(r.ver.custoKg, 17.8, 'custo da ficha depois de excluir');
  assert.equal(r.existe, false, 'o lançamento continuou');
  assert.equal(r.desfeito, true, 'a entrada desfeita não ficou registrada');
  assert.equal(r.ver.movs, b.ver.movs, 'sobrou movimento da nota excluída no livro');
  assert.equal(r.t, `o preço de compra de Produto cc1 voltou para o da nota de ${BR(D(-6))}`);
});

test('reabrir a nota e salvar sem mudar nada não anda o custo médio (antes, cada salvamento puxava a média)', () => {
  base('cc2');
  const id = errada('cc2');
  const c0 = J(`__T.ver('cc2')`).cmp;
  const c2 = J(`(function(){__T.editar('${id}');__T.editar('${id}');return __T.ver('cc2');})()`);
  assert.equal(c2.cmp, c0, 'o custo médio mudou só de salvar a nota de novo');
  assert.equal(c2.saldo, 13);
  assert.equal(c2.movs, 3, 'a entrada da nota foi duplicada ou perdida');
  const r = J(`(function(){lancExcluirAplicar('${id}');return __T.ver('cc2');})()`);
  assert.equal(r.cmp, 17.8);
  assert.equal(r.preco, 106.8);
});

test('excluir uma compra antiga com outra mais nova depois: o preço fica o da mais nova e o custo médio é refeito sem a excluída', () => {
  base('cc3');
  const id = errada('cc3', { data: D(-3) });
  J(`__T.lancar([{desc:'Farinha',insumoId:'cc3',nf:'300',fornecedor:'Fornecedor C',qtd:5,vun:18,data:diasSoma(hojeISO(),-1)}])`);
  const antes = J(`__T.ver('cc3')`);
  assert.deepEqual({ preco: antes.preco, qtd: antes.qtd, forn: antes.fornecedor, saldo: antes.saldo }, { preco: 90, qtd: 5, forn: 'Fornecedor C', saldo: 18 });
  const r = J(`(function(){const t=lancExcluirAplicar('${id}');return {t:t,ver:__T.ver('cc3')};})()`);
  assert.deepEqual({ preco: r.ver.preco, qtd: r.ver.qtd, forn: r.ver.fornecedor, saldo: r.ver.saldo }, { preco: 90, qtd: 5, forn: 'Fornecedor C', saldo: 8 });
  perto(r.ver.cmp, (3 * 17.8 + 90) / 8, 'custo médio sem a compra excluída');
  assert.equal(r.t, '', 'o aviso falou de preço, mas o produto já tinha compra mais nova');
});

test('produto com uma compra só: excluir tira o custo médio dela e avisa para conferir o preço do cadastro', () => {
  J(`__T.prod('cc4',{preco:20,qtd:1})`);
  const id = errada('cc4');
  assert.equal(J(`__T.ver('cc4')`).cmp, 16);
  const r = J(`(function(){const t=lancExcluirAplicar('${id}');return {t:t,ver:__T.ver('cc4')};})()`);
  assert.equal(r.ver.cmp, null, 'o custo médio da compra excluída continuou no produto');
  assert.equal(r.ver.saldo, 0);
  assert.deepEqual({ preco: r.ver.preco, qtd: r.ver.qtd }, { preco: 160, qtd: 10 }, 'sem compra anterior não há para onde voltar: o preço fica e o aviso manda conferir');
  assert.equal(r.t, 'Produto cc4 ficou com o preço desta nota: confira no cadastro do produto');
});

test('editar a nota tirando um item: só o produto do item que saiu volta para a compra anterior', () => {
  base('cc5a'); base('cc5b');
  const ids = J(`__T.lancar([{desc:'Item A',insumoId:'cc5a',nf:'500',fornecedor:'Fornecedor B',qtd:10,vun:16,data:hojeISO()},{desc:'Item B',insumoId:'cc5b',nf:'500',fornecedor:'Fornecedor B',qtd:4,vun:20,data:hojeISO()}])`);
  assert.equal(ids.length, 2);
  const r = J(`(function(){__T.avisos.length=0;__T.editar('${ids[0]}',d=>{d.splice(d.findIndex(x=>x.insumoId==='cc5a'),1);});
    return {a:__T.ver('cc5a'),b:__T.ver('cc5b'),aviso:__T.avisos.slice(-1)[0],nLanc:DB.lancamentos.filter(l=>l.nfe==='500').length};})()`);
  assert.equal(r.nLanc, 1);
  assert.deepEqual({ preco: r.a.preco, qtd: r.a.qtd, cmp: r.a.cmp, saldo: r.a.saldo, forn: r.a.fornecedor }, { preco: 106.8, qtd: 6, cmp: 17.8, saldo: 3, forn: 'Fornecedor A' });
  assert.deepEqual({ preco: r.b.preco, qtd: r.b.qtd, saldo: r.b.saldo, forn: r.b.fornecedor }, { preco: 80, qtd: 4, saldo: 7, forn: 'Fornecedor B' });
  perto(r.b.cmp, (3 * 17.8 + 80) / 7, 'custo médio do item que ficou');
  assert.match(r.aviso, /1 excluído\(s\)/);
  assert.match(r.aviso, /o preço de compra de Produto cc5a voltou para o da nota de/);
});

test('editar a nota trocando o produto do item (lançado no produto errado): o errado volta, o certo recebe a entrada', () => {
  base('cc6x'); base('cc6y');
  const id = errada('cc6x');
  const r = J(`(function(){__T.avisos.length=0;__T.editar('${id}',d=>{d[0].insumoId='cc6y';d[0].desc='Item certo';});
    return {x:__T.ver('cc6x'),y:__T.ver('cc6y'),l:DB.lancamentos.find(l=>l.id==='${id}').insumoId,aviso:__T.avisos.slice(-1)[0],
      movX:estMovs().some(m=>m.refId==='${id}'&&m.insumoId==='cc6x'),movY:estMovs().filter(m=>m.refId==='${id}'&&m.insumoId==='cc6y').length};})()`);
  assert.equal(r.l, 'cc6y');
  assert.equal(r.movX, false, 'a entrada continuou no produto errado');
  assert.equal(r.movY, 1);
  assert.deepEqual({ preco: r.x.preco, qtd: r.x.qtd, cmp: r.x.cmp, saldo: r.x.saldo, forn: r.x.fornecedor }, { preco: 106.8, qtd: 6, cmp: 17.8, saldo: 3, forn: 'Fornecedor A' });
  assert.deepEqual({ preco: r.y.preco, qtd: r.y.qtd, saldo: r.y.saldo, forn: r.y.fornecedor }, { preco: 160, qtd: 10, saldo: 13, forn: 'Fornecedor B' });
  perto(r.y.cmp, (3 * 17.8 + 160) / 13, 'custo médio do produto certo');
  assert.match(r.aviso, /o preço de compra de Produto cc6x voltou para o da nota de/);
});

test('nota antiga reaberta e salva não passa por cima do preço e do fornecedor de uma compra mais nova', () => {
  const b = base('cc7');
  J(`__T.lancar([{desc:'Farinha',insumoId:'cc7',nf:'700',fornecedor:'Fornecedor C',qtd:5,vun:18,data:diasSoma(hojeISO(),-1)}])`);
  const antes = J(`__T.ver('cc7')`);
  const r = J(`(function(){__T.avisos.length=0;__T.editar('${b.boa}');const um=__T.ver('cc7');__T.editar('${b.boa}');return {um:um,dois:__T.ver('cc7'),aviso:__T.avisos.slice(-1)[0]};})()`);
  assert.deepEqual({ preco: r.um.preco, qtd: r.um.qtd, forn: r.um.fornecedor, saldo: r.um.saldo }, { preco: 90, qtd: 5, forn: 'Fornecedor C', saldo: antes.saldo });
  perto(r.um.cmp, antes.cmp, 'custo médio depois de salvar a nota antiga');
  perto(r.dois.cmp, r.um.cmp, 'custo médio no segundo salvamento');
  assert.doesNotMatch(r.aviso, /preço atualizado/);
});

test('nota antiga reaberta com o valor corrigido, sendo ela a última compra do produto: o preço acompanha', () => {
  const b = base('cc8');
  const r = J(`(function(){__T.editar('${b.boa}',d=>{d[0].vun=18;d[0].vunStr='18,00';});return __T.ver('cc8');})()`);
  assert.deepEqual({ preco: r.preco, qtd: r.qtd, forn: r.fornecedor, saldo: r.saldo }, { preco: 108, qtd: 6, forn: 'Fornecedor A', saldo: 3 });
  assert.equal(r.cmp, 18, 'saldo de antes zerado: o custo médio é o da própria entrada, no valor novo');
});

test('valor corrigido na edição do item: a entrada no livro, o custo médio e o preço do produto acompanham', () => {
  base('cc9');
  const id = errada('cc9');
  const r = J(`(function(){const l=DB.lancamentos.find(x=>x.id==='${id}');const antes=l.valor;l.valor=178;const mudou=compraValorMudou(l,antes);
    const m=estMovs().find(x=>x.refId==='${id}');return {mudou:mudou,ver:__T.ver('cc9'),custo:m.custo,valor:m.valor,q:m.q};})()`);
  assert.equal(r.mudou, true);
  assert.deepEqual({ custo: r.custo, valor: r.valor, q: r.q }, { custo: 17.8, valor: 178, q: 10 });
  assert.deepEqual({ preco: r.ver.preco, qtd: r.ver.qtd, cmp: r.ver.cmp, saldo: r.ver.saldo }, { preco: 178, qtd: 10, cmp: 17.8, saldo: 13 });
  // segunda correção, agora com compra mais nova no meio: o preço do produto é o da mais nova e não muda; o custo médio é refeito
  const s = J(`(function(){__T.lancar([{desc:'Farinha',insumoId:'cc9',nf:'900',fornecedor:'Fornecedor C',qtd:5,vun:18,data:hojeISO()}]);
    const l=DB.lancamentos.find(x=>x.id==='${id}');const antes=l.valor;l.valor=160;const mudou=compraValorMudou(l,antes);return {mudou:mudou,ver:__T.ver('cc9')};})()`);
  assert.equal(s.mudou, false);
  assert.deepEqual({ preco: s.ver.preco, qtd: s.ver.qtd, forn: s.ver.fornecedor }, { preco: 90, qtd: 5, forn: 'Fornecedor C' });
  perto(s.ver.cmp, (13 * ((3 * 17.8 + 160) / 13) + 90) / 18, 'custo médio refeito com o valor corrigido');
});

test('bonificação excluída: o custo médio volta ao de antes e o preço de compra não é tocado', () => {
  base('cc10');
  const id = J(`__T.lancar([{desc:'Farinha',insumoId:'cc10',nf:'1000',fornecedor:'Fornecedor B',qtd:3,vun:17.8,data:hojeISO()}],'bonif')[0]`);
  const com = J(`__T.ver('cc10')`);
  assert.deepEqual({ cmp: com.cmp, saldo: com.saldo, preco: com.preco, qtd: com.qtd }, { cmp: 8.9, saldo: 6, preco: 106.8, qtd: 6 });
  const r = J(`(function(){const t=lancExcluirAplicar('${id}');return {t:t,ver:__T.ver('cc10')};})()`);
  assert.deepEqual({ cmp: r.ver.cmp, saldo: r.ver.saldo, preco: r.ver.preco, qtd: r.ver.qtd }, { cmp: 17.8, saldo: 3, preco: 106.8, qtd: 6 });
  assert.equal(r.t, '');
});

test('compra em embalagem: a quantidade que volta é a da compra anterior na unidade do produto', () => {
  const r = J(`(function(){__T.prod('cc11',{embNome:'pacote',embQtd:1.02});
    __T.lancar([{desc:'Farinha',insumoId:'cc11',nf:'1100',fornecedor:'Fornecedor A',qtd:6,vun:17.8,uni:'un',data:diasSoma(hojeISO(),-6)}]);
    const um=__T.ver('cc11');__T.saida('cc11',3.12);
    const id=__T.lancar([{desc:'Farinha',insumoId:'cc11',nf:'1101',fornecedor:'Fornecedor B',qtd:10,vun:16,uni:'kg',data:hojeISO()}])[0];
    const dois=__T.ver('cc11');lancExcluirAplicar(id);return {um:um,dois:dois,tres:__T.ver('cc11')};})()`);
  assert.deepEqual({ preco: r.um.preco, qtd: r.um.qtd }, { preco: 106.8, qtd: 6.12 });
  assert.deepEqual({ preco: r.dois.preco, qtd: r.dois.qtd }, { preco: 160, qtd: 10 });
  assert.deepEqual({ preco: r.tres.preco, qtd: r.tres.qtd, saldo: r.tres.saldo, forn: r.tres.fornecedor }, { preco: 106.8, qtd: 6.12, saldo: 3, forn: 'Fornecedor A' });
  perto(r.tres.cmp, r.um.cmp, 'custo médio de antes da nota errada');
});

test('restaurante sem entrada automática no estoque: o preço e o fornecedor voltam mesmo sem livro', () => {
  const r = J(`(function(){const c=estCfg();c.entradas=false;try{__T.prod('cc12');
    __T.lancar([{desc:'Farinha',insumoId:'cc12',nf:'1200',fornecedor:'Fornecedor A',qtd:6,vun:17.8,data:diasSoma(hojeISO(),-6)}]);
    const id=__T.lancar([{desc:'Farinha',insumoId:'cc12',nf:'1201',fornecedor:'Fornecedor B',qtd:10,vun:16,data:hojeISO()}])[0];
    const com=__T.ver('cc12');const t=lancExcluirAplicar(id);return {com:com,t:t,ver:__T.ver('cc12')};}finally{c.entradas=true;}})()`);
  assert.deepEqual({ preco: r.com.preco, qtd: r.com.qtd, movs: r.com.movs }, { preco: 160, qtd: 10, movs: 0 });
  assert.deepEqual({ preco: r.ver.preco, qtd: r.ver.qtd, forn: r.ver.fornecedor, cmp: r.ver.cmp }, { preco: 106.8, qtd: 6, forn: 'Fornecedor A', cmp: null });
  assert.match(r.t, /voltou para o da nota de/);
});

test('preço digitado no cadastro depois da nota não é desfeito: só o fornecedor volta', () => {
  base('cc13');
  const id = errada('cc13');
  const r = J(`(function(){DB.insumos['cc13'].preco=19;DB.insumos['cc13'].qtd=1;const t=lancExcluirAplicar('${id}');return {t:t,ver:__T.ver('cc13')};})()`);
  assert.deepEqual({ preco: r.ver.preco, qtd: r.ver.qtd, forn: r.ver.fornecedor, cmp: r.ver.cmp, saldo: r.ver.saldo }, { preco: 19, qtd: 1, forn: 'Fornecedor A', cmp: 17.8, saldo: 3 });
  assert.equal(r.t, '');
});

test('lançamento que não é compra de produto (despesa, receita) exclui como sempre, sem mexer em produto', () => {
  const r = J(`(function(){const l={id:'cc-desp',data:hojeISO(),grupo:'CMV',sub:'Mercearia',descricao:'Sem produto',valor:50,fornecedor:'Fornecedor A'};DB.lancamentos.push(l);
    const n=DB.lancamentos.length;const t=lancExcluirAplicar('cc-desp');return {t:t,saiu:DB.lancamentos.length===n-1,nada:lancExcluirAplicar('nao-existe')};})()`);
  assert.deepEqual(r, { t: '', saiu: true, nada: '' });
});

test('estCmpRefaz: o livro começa com estoque que ele não viu entrar (conta de volta só na última entrada)', () => {
  const r = J(`(function(){__T.prod('cc15',{preco:20,qtd:1,estoqueAtual:5,estoquePor:{principal:5},cmp:20});
    estMov('entrada','cc15',5,{custo:10,origem:'lanc',refId:'cc15-a'});const com=DB.insumos['cc15'].cmp;
    estReverter('lanc','cc15-a');const um=__T.ver('cc15');
    estMov('entrada','cc15',5,{custo:10,origem:'lanc',refId:'cc15-b'});estMov('entrada','cc15',5,{custo:30,origem:'lanc',refId:'cc15-c'});const antes=DB.insumos['cc15'].cmp;
    const i=estMovs().findIndex(m=>m.refId==='cc15-b');const semB=estCmpRefaz(estMovs(),i);estReverter('lanc','cc15-b');
    return {com:com,um:um,antes:antes,semB:semB,dois:__T.ver('cc15')};})()`);
  assert.equal(r.com, 15);
  assert.deepEqual({ cmp: r.um.cmp, saldo: r.um.saldo }, { cmp: 20, saldo: 5 });
  assert.equal(r.semB, null, 'com entrada depois e sem ponto de partida no livro, a conta não é feita');
  assert.equal(r.dois.cmp, r.antes, 'sem de onde tirar, o custo médio fica como estava');
  assert.equal(r.dois.saldo, 10);
});

test('estCmpRefaz: entradas seguidas sem saída no meio são refeitas a partir do último custo médio que o livro registrou', () => {
  const r = J(`(function(){__T.prod('cc16');estMov('entrada','cc16',10,{custo:10,origem:'lanc',refId:'cc16-a'});__T.saida('cc16',4);
    estMov('entrada','cc16',6,{custo:20,origem:'lanc',refId:'cc16-b'});estMov('entrada','cc16',12,{custo:30,origem:'lanc',refId:'cc16-c'});
    const cheio=DB.insumos['cc16'].cmp;estReverter('lanc','cc16-c');const semC=__T.ver('cc16');
    estMov('entrada','cc16',12,{custo:30,origem:'lanc',refId:'cc16-c'});const deNovo=DB.insumos['cc16'].cmp;
    estReverter('lanc','cc16-b');const semB=__T.ver('cc16');return {cheio:cheio,semC:semC,deNovo:deNovo,semB:semB};})()`);
  perto(r.cheio, (12 * 15 + 12 * 30) / 24, 'três entradas');
  assert.deepEqual({ cmp: r.semC.cmp, saldo: r.semC.saldo }, { cmp: 15, saldo: 12 });
  assert.equal(r.deNovo, r.cheio, 'desfazer e refazer a mesma entrada tem de dar o mesmo custo médio');
  assert.deepEqual({ cmp: r.semB.cmp, saldo: r.semB.saldo }, { cmp: +((6 * 10 + 12 * 30) / 18).toFixed(4), saldo: 18 });
});

test('compra anterior em outra escala (produto trocou de caixa para unidade depois dela): o preço não é tocado e o aviso pede para conferir', () => {
  // a compra antiga foi lançada quando o produto era contado em caixa (5 caixas a 37,90); hoje ele é contado em unidade
  const r = J(`(function(){__T.prod('cc19',{uni:'un'});
    __T.lancar([{desc:'Luva',insumoId:'cc19',nf:'100-cc19',fornecedor:'Fornecedor A',uni:'un',qtd:5,vun:37.9,data:diasSoma(hojeISO(),-20)}]);
    const i=DB.insumos['cc19'];i.cmp=0.379;estMov('ajuste','cc19',0,{delta:495,origem:'contagem'});estMov('saida','cc19',300,{origem:'manual',motivo:'Produção'});   // a troca de unidade: 500 unidades a 0,379
    const nova=__T.lancar([{desc:'Luva',insumoId:'cc19',nf:'200-cc19',fornecedor:'Fornecedor B',uni:'un',qtd:200,vun:0.299,data:hojeISO()}])[0];
    const antes=__T.ver('cc19');const p=compraSaiPrevia(DB.lancamentos.find(l=>l.id===nova),[nova]);const t=lancExcluirAplicar(nova);
    return {antes:antes,p:p,t:t,ver:__T.ver('cc19')};})()`);
  assert.deepEqual({ preco: r.antes.preco, qtd: r.antes.qtd }, { preco: 59.8, qtd: 200 });
  assert.equal(r.p.semAnterior, true, 'a compra antiga custa 100× a de hoje por unidade: não serve de preço');
  assert.equal(r.p.preco, undefined);
  assert.deepEqual({ preco: r.ver.preco, qtd: r.ver.qtd, saldo: r.ver.saldo }, { preco: 59.8, qtd: 200, saldo: 200 }, 'o preço fica como estava, sem gravar 37,90 por unidade');
  assert.equal(r.ver.cmp, r.antes.cmp, 'livro em duas escalas (entrada antiga a 37,90, custo de hoje a 0,38): o custo médio não é refeito');
  assert.equal(r.ver.fornecedor, 'Fornecedor A', 'o fornecedor volta para o da compra anterior');
  assert.equal(r.t, 'Produto cc19 ficou com o preço desta nota: confira no cadastro do produto');
});

test('compra anterior sem quantidade no lançamento e sem entrada no livro: não inventa quantidade 1', () => {
  const r = J(`(function(){__T.prod('cc20');
    DB.lancamentos.push({id:'cc20-velha',data:diasSoma(hojeISO(),-9),grupo:'CMV',sub:'Mercearia',descricao:'Farinha',valor:273.49,insumoId:'cc20',fornecedor:'Fornecedor A',liquidacoes:[]});
    const nova=__T.lancar([{desc:'Farinha',insumoId:'cc20',nf:'200-cc20',fornecedor:'Fornecedor B',qtd:10,vun:16,data:hojeISO()}])[0];
    const q=compraQtd(DB.lancamentos.find(l=>l.id==='cc20-velha'),DB.insumos['cc20']);const t=lancExcluirAplicar(nova);
    return {q:q,t:t,ver:__T.ver('cc20')};})()`);
  assert.equal(r.q, 0, 'lançamento sem quantidade não vira 1 kg');
  assert.deepEqual({ preco: r.ver.preco, qtd: r.ver.qtd, saldo: r.ver.saldo, cmp: r.ver.cmp }, { preco: 160, qtd: 10, saldo: 0, cmp: null }, 'o preço não vira 273,49 por kg');
  assert.equal(r.ver.fornecedor, 'Fornecedor A');
  assert.equal(r.t, 'Produto cc20 ficou com o preço desta nota: confira no cadastro do produto');
});

test('custo médio de hoje fora do que o livro explica (produto em outra escala): excluir a compra não refaz a conta', () => {
  const r = J(`(function(){__T.prod('cc21');
    __T.lancar([{desc:'Farinha',insumoId:'cc21',nf:'100-cc21',fornecedor:'Fornecedor A',qtd:10,vun:5,data:diasSoma(hojeISO(),-6)}]);__T.saida('cc21',2);
    const nova=__T.lancar([{desc:'Farinha',insumoId:'cc21',nf:'200-cc21',fornecedor:'Fornecedor A',qtd:10,vun:6,data:hojeISO()}])[0];
    const certo=DB.insumos['cc21'].cmp;const i=estMovs().findIndex(m=>m.refId===nova);const dentro=estCmpRefaz(estMovs(),i);
    DB.insumos['cc21'].cmp=0.5556;const fora=estCmpRefaz(estMovs(),i);const t=lancExcluirAplicar(nova);
    return {certo:certo,dentro:dentro,fora:fora,t:t,ver:__T.ver('cc21')};})()`);
  perto(r.certo, 5.5556, 'custo médio com as duas compras');
  assert.equal(r.dentro, 5, 'com o custo médio dentro do que o livro explica, a conta é refeita');
  assert.equal(r.fora, null, 'com o custo médio em outra escala, o livro não serve de base');
  assert.deepEqual({ cmp: r.ver.cmp, saldo: r.ver.saldo, preco: r.ver.preco, qtd: r.ver.qtd }, { cmp: 0.5556, saldo: 8, preco: 50, qtd: 10 }, 'o custo médio fica como estava; o preço volta para a compra anterior');
});

test('livro com entrada antiga na unidade errada: excluir a compra de hoje não devolve o custo médio ruim de antes', () => {
  // 1.010 "kg" a 0,03 (a nota era em gramas) e 8 kg a 30,24 no mesmo dia; o ajuste de estoque registrou o custo médio ruim (0,27)
  const r = J(`(function(){__T.prod('cc22');const d=diasSoma(hojeISO(),-8);
    __T.lancar([{desc:'Chocolate',insumoId:'cc22',nf:'100-cc22',fornecedor:'Fornecedor A',qtd:1010,vun:0.0332,data:d}]);
    __T.lancar([{desc:'Chocolate',insumoId:'cc22',nf:'101-cc22',fornecedor:'Fornecedor A',qtd:8,vun:30.24,data:d}]);
    estMov('ajuste','cc22',0,{delta:-1016,origem:'manual'});const ruim=DB.insumos['cc22'].cmp;
    const nova=__T.lancar([{desc:'Chocolate',insumoId:'cc22',nf:'200-cc22',fornecedor:'Fornecedor A',qtd:8,vun:30.23,data:hojeISO()}])[0];
    const antes=__T.ver('cc22');const i=estMovs().findIndex(m=>m.refId===nova);const refaz=estCmpRefaz(estMovs(),i);const t=lancExcluirAplicar(nova);
    return {ruim:ruim,antes:antes,refaz:refaz,t:t,ver:__T.ver('cc22')};})()`);
  assert.ok(r.ruim < 0.3, 'o custo médio de antes era o ruim: ' + r.ruim);
  assert.ok(r.antes.cmp > 24 && r.antes.cmp < 25, 'a compra de hoje trouxe o custo médio para perto do real: ' + r.antes.cmp);
  assert.equal(r.refaz, null, 'o resultado (0,27) fica 100× fora das entradas a 30: o livro não serve de base');
  assert.equal(r.ver.cmp, r.antes.cmp, 'o custo médio fica como estava');
  assert.deepEqual({ preco: r.ver.preco, qtd: r.ver.qtd, saldo: r.ver.saldo }, { preco: 241.92, qtd: 8, saldo: 2 }, 'o preço volta para a compra anterior (8 kg a 30,24)');
});

test('produção desfeita: o custo médio do subproduto volta ao de antes', () => {
  const r = J(`(function(){__T.prod('cc17',{tipo:'preparado',estocavel:true,rendimento:1,comps:[]});
    estMov('producao','cc17',0,{delta:4,custo:10,origem:'producao',refId:'cc17-p1'});estMov('saida','cc17',1,{origem:'manual'});
    estMov('producao','cc17',0,{delta:3,custo:17,origem:'producao',refId:'cc17-p2'});const com=DB.insumos['cc17'].cmp;
    estReverter('producao','cc17-p2',true);return {com:com,ver:__T.ver('cc17')};})()`);
  perto(r.com, (3 * 10 + 3 * 17) / 6, 'custo médio com a segunda produção');
  assert.deepEqual({ cmp: r.ver.cmp, saldo: r.ver.saldo }, { cmp: 10, saldo: 3 });
});

test('os outros produtos da demo não mudam: desfazer movimento que não é entrada não toca no custo médio', () => {
  const r = J(`(function(){const id=Object.values(DB.insumos).find(i=>i.tipo!=='preparado'&&+i.cmp>0&&+i.estoqueAtual>5).id;const ins=DB.insumos[id];const c=ins.cmp,s=ins.estoqueAtual;
    const m=estMov('perda',id,1,{origem:'desp',refId:'cc18-d'});estReverter('desp','cc18-d',true);return {igual:ins.cmp===c&&ins.estoqueAtual===s,m:!!m};})()`);
  assert.deepEqual(r, { igual: true, m: true });
});
