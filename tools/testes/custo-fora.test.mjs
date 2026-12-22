// Custo por unidade fora do costume na entrada de nota (#259): só decide se AVISA. Nunca muda valor nem bloqueia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
const dec = (custo, hist, cad) => J(`custoForaDecide(${custo},${JSON.stringify(hist)},${cad})`);

test('constantes nomeadas: 0,4 e 2,5', () => {
  assert.equal(J('CUSTO_FORA_MIN'), 0.4);
  assert.equal(J('CUSTO_FORA_MAX'), 2.5);
});

test('dentro da faixa não avisa (inclusive nas bordas)', () => {
  assert.equal(dec(10, [10, 10, 10], 0), null);
  assert.equal(dec(4, [10, 10, 10], 0), null);      // exatamente 0,4×
  assert.equal(dec(25, [10, 10, 10], 0), null);     // exatamente 2,5×
  assert.equal(dec(12, [10, 9, 11], 0), null);
});

test('abaixo de 0,4× avisa: 10× abaixo (1 fardo de 10 lançado como 10 fardos)', () => {
  const r = dec(1, [10, 10, 10], 0);
  assert.equal(r.acima, false);
  assert.equal(r.fonte, 'historico');
  assert.equal(r.ref, 10);
  assert.ok(Math.abs(r.vezes - 10) < 1e-9);
});

test('acima de 2,5× avisa', () => {
  const r = dec(30, [10, 10, 10], 0);
  assert.equal(r.acima, true);
  assert.ok(Math.abs(r.vezes - 3) < 1e-9);
});

test('a referência é a MEDIANA: um erro antigo no meio não puxa o costume', () => {
  assert.equal(J('custoForaMediana([10,10,0.35,10,11])'), 10);
  assert.equal(J('custoForaMediana([2,4])'), 3);
  const r = dec(1, [10, 0.35, 10, 11, 10], 0);
  assert.equal(r.ref, 10);
});

test('só as últimas entradas contam (CUSTO_FORA_HIST)', () => {
  const antigas = Array(20).fill(100), recentes = Array(10).fill(10);
  assert.equal(dec(10, antigas.concat(recentes), 0), null);
});

test('sem histórico: usa o preço de cadastro; sem nenhum dos dois, não avisa', () => {
  const r = dec(1, [], 10);
  assert.equal(r.fonte, 'cadastro');
  assert.equal(r.ref, 10);
  assert.equal(dec(10, [], 10), null);
  assert.equal(dec(1, [], 0), null);
  assert.equal(dec(1, [], null), null);
});

test('histórico com um valor só vale como referência (e ganha do cadastro)', () => {
  assert.equal(dec(1, [10], 0).ref, 10);
  assert.equal(dec(1, [10], 1).fonte, 'historico');   // o cadastro (1) não esconde o aviso
});

test('custo inválido ou zero não avisa', () => {
  assert.equal(dec(0, [10], 10), null);
  assert.equal(dec(-3, [10], 10), null);
});

// ---- histórico lido do livro: desfeita/estornada e bonificação ficam de fora; na edição, a própria nota também ----
test('custoForaHist: só entradas pagas do produto; bonificação, saída e a própria nota na edição ficam de fora', () => {
  const r = J(`(function(){
    const salvo=DB.estoqueMov,salvoD=DB.estoqueMovDesfeitos;
    DB.insumos.__cf={id:'__cf',nome:'Teste custo',tipo:'pronto',uni:'kg',qtd:1,preco:10};
    DB.estoqueMov=[
      {id:'1',insumoId:'__cf',tipo:'entrada',custo:10,origem:'lanc',refId:'L1'},
      {id:'2',insumoId:'__cf',tipo:'entrada',custo:11,origem:'lanc',refId:'L2'},
      {id:'3',insumoId:'__cf',tipo:'entrada',custo:0,gratis:true,origem:'lanc',refId:'L3'},
      {id:'4',insumoId:'__cf',tipo:'venda',custo:10,origem:'venda',refId:'V'},
      {id:'5',insumoId:'__outro',tipo:'entrada',custo:99,origem:'lanc',refId:'L5'},
      {id:'6',insumoId:'__cf',tipo:'entrada',custo:1,origem:'manual',refId:''}];
    DB.estoqueMovDesfeitos=[{id:'7',insumoId:'__cf',tipo:'entrada',custo:500,origem:'lanc',refId:'L7'}];
    const todos=custoForaHist(DB.insumos.__cf,[]),edit=custoForaHist(DB.insumos.__cf,['L2']);
    DB.estoqueMov=salvo;DB.estoqueMovDesfeitos=salvoD;delete DB.insumos.__cf;
    return {todos,edit};})()`);
  assert.deepEqual(r.todos, [10, 11, 1]);   // a desfeita (500) e a bonificação (0) não entram
  assert.deepEqual(r.edit, [10, 1]);        // na edição, a entrada desta nota (L2) não conta como "anterior"
});

test('lmCustoForaLinhas: nota normal e nota com embalagem errada; bonificação e produto sem estoque não geram aviso', () => {
  const r = J(`(function(){
    const salvo={m:DB.estoqueMov,cfg:DB.fin.estoqueCfg,ld:typeof lancDraft!=='undefined'?lancDraft:null,tn:lmTipoNota,le:lmEdit};
    DB.insumos.__cf2={id:'__cf2',nome:'Farinha teste',tipo:'pronto',uni:'kg',qtd:1,preco:10,embNome:'fardo',embQtd:10};
    DB.estoqueMov=[{id:'a',insumoId:'__cf2',tipo:'entrada',custo:10,origem:'lanc',refId:'A'},{id:'b',insumoId:'__cf2',tipo:'entrada',custo:10,origem:'lanc',refId:'B'}];
    const mk=(o)=>Object.assign(lmBlank(),{grupo:'CMV',sub:'Mercearia',insumoId:'__cf2',desc:'Farinha',uni:'un'},o);
    lmTipoNota='compra';lmEdit=null;const out={};
    lancDraft=[mk({qtd:1,vun:100,vunStr:'100,00'})];out.normal=lmCustoForaLinhas().length;          // 1 fardo de 10 kg a 100 = 10/kg
    lancDraft=[mk({qtd:10,vun:100,vunStr:'100,00'})];out.fardoX10=lmCustoForaLinhas().map(x=>+x.vezes.toFixed(2));  // 10 fardos = 100 kg a 10/kg
    lancDraft=[mk({qtd:1,vun:10,vunStr:'10,00',embLanc:{nome:'unidade',qtd:1}})];out.avulsa=lmCustoForaLinhas().length;
    lancDraft=[mk({qtd:1,vun:10,vunStr:'10,00'})];out.fardoBarato=lmCustoForaLinhas().map(x=>[x.acima,+x.vezes.toFixed(2)]);  // 1 fardo a 10 = 1/kg
    lancDraft=[mk({qtd:1,vun:10,vunStr:'10,00'}),mk({qtd:2,vun:100,vunStr:'100,00'})];out.dois=lmCustoForaLinhas().length;
    lmTipoNota='bonif';out.bonif=lmCustoForaLinhas().length;lmTipoNota='compra';
    lancDraft=[mk({qtd:1,vun:10,vunStr:'10,00',insumoId:''})];out.semProduto=lmCustoForaLinhas().length;
    lancDraft=[mk({qtd:1,vun:10,vunStr:'10,00',embOk:true})];out.embOk=lmCustoForaLinhas().length;
    DB.fin.estoqueCfg=Object.assign({},DB.fin.estoqueCfg,{entradas:false});lancDraft=[mk({qtd:1,vun:10,vunStr:'10,00'})];out.semEntradas=lmCustoForaLinhas().length;
    DB.estoqueMov=salvo.m;DB.fin.estoqueCfg=salvo.cfg;lancDraft=salvo.ld;lmTipoNota=salvo.tn;lmEdit=salvo.le;delete DB.insumos.__cf2;
    return out;})()`);
  assert.equal(r.normal, 0);
  assert.deepEqual(r.fardoX10, []);
  assert.equal(r.avulsa, 0);
  assert.deepEqual(r.fardoBarato, [[false, 10]]);
  assert.equal(r.dois, 1);
  assert.equal(r.bonif, 0);
  assert.equal(r.semProduto, 0);
  assert.equal(r.embOk, 0);
  assert.equal(r.semEntradas, 0);
});
