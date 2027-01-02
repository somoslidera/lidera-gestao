// Código do produto (ins.codigo): o código do produto no sistema de compras ou de cotação do restaurante.
// Pedido de cliente (jan/2027): a lista de compras precisa sair com o código para ser ligada a um sistema de cotação.
// Dois caminhos para preencher, para qualquer restaurante: trazer os códigos que já existem em outro sistema (digitar ou
// importar planilha Produto + Código) ou gerar em sequência. A planilha da Lista de Compras leva o código como texto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
a.avaliar(`__C={avisos:[],
  prod(id,o){DB.insumos[id]=Object.assign({id:id,nome:'Produto '+id,tipo:'pronto',uni:'kg',cat:'Mercearia',sub:'Mercearia',grupo:'CMV',preco:10,qtd:1,fornecedor:'Atacado Teste'},o||{});return DB.insumos[id];},
  limpa(){Object.keys(DB.insumos).forEach(function(k){if(k.indexOf('tc_')===0)delete DB.insumos[k];});Object.values(DB.insumos).forEach(function(i){delete i.codigo;});}
};toast=function(m){__C.avisos.push(String(m));};save=function(){};viewInsumos=function(){};insRerender=function(){};editInsumo=function(){};closeModal=function(){};true`);
const limpa = () => a.avaliar('__C.limpa();__C.avisos=[];true');

test('insCod lê o código como texto e sem espaços nas pontas; produto sem código devolve vazio', () => {
  assert.deepEqual(J(`[insCod({codigo:' 10234 '}),insCod({codigo:10234}),insCod({}),insCod(null),insCod({codigo:''}),insCod({codigo:0})]`), ['10234', '10234', '', '', '', '0']);
});

test('insCodLimpa: número de planilha vira texto, espaços repetidos somem e o código para em 40 caracteres', () => {
  assert.deepEqual(J(`[insCodLimpa(10234),insCodLimpa('  AB  12 '),insCodLimpa(null),insCodLimpa(7891234567890),insCodLimpa('x'.repeat(60)).length]`), ['10234', 'AB 12', '', '7891234567890', 40]);
});

test('gerador: começa em 1001 e continua do maior código numérico que já existe', () => {
  assert.equal(J(`insCodProximo([])`), 1001);
  assert.equal(J(`insCodProximo(['5','12'])`), 1001);              // códigos pequenos de outro sistema não puxam a sequência para baixo
  assert.equal(J(`insCodProximo(['1001','1002','1010'])`), 1011);
  assert.equal(J(`insCodProximo(['10234','AB-7','',null])`), 10235);   // texto que não é número não entra na conta
  assert.equal(J(`insCodProximo(['7891234567890'])`), 1001);       // código de barras (mais de 9 dígitos) não vira base da sequência
});

test('código repetido é achado sem diferenciar maiúscula, ignora o próprio produto e os preparados', () => {
  limpa();
  a.avaliar(`__C.prod('tc_a',{nome:'Arroz',codigo:'ab-10'});__C.prod('tc_b',{nome:'Feijão',codigo:'20'});__C.prod('tc_p',{nome:'Molho base',tipo:'preparado',codigo:'30'});true`);
  assert.equal(J(`(insCodRepetido('AB-10','tc_x')||{}).nome`), 'Arroz');
  assert.equal(J(`insCodRepetido('ab-10','tc_a')`), null);
  assert.equal(J(`insCodRepetido('30','tc_x')`), null);
  assert.equal(J(`insCodRepetido('','tc_x')`), null);
  assert.deepEqual(J(`insCodUsados().sort()`), ['20', 'ab-10']);
});

test('coluna do código na planilha: "Código", "Cód." ou "Código do produto"; outras colunas não casam', () => {
  assert.equal(J(`insCodColuna(['Produto','Código'])`), 1);
  assert.equal(J(`insCodColuna(['CÓD.','Produto'])`), 0);
  assert.equal(J(`insCodColuna(['Produto','Código do produto','Qtd'])`), 1);
  assert.equal(J(`insCodColuna(['Produto/Insumo','Grupo','Fornecedor','Peso/Conteúdo','Unidade','Valor Embalagem'])`), -1);
  assert.equal(J(`insCodColuna(['Produto','Codorna','Decodificado'])`), -1);
});

test('importar planilha de códigos: casa pelo nome (sem acento e sem maiúscula) e pelo apelido de nota, nunca cria produto', () => {
  limpa();
  a.avaliar(`__C.prod('tc_a',{nome:'Farinha Zeta Tipo 9'});__C.prod('tc_b',{nome:'Açúcar Zeta',apelidos:['ACUCAR ZETA 5KG FARDO']});__C.prod('tc_p',{nome:'Molho zeta base',tipo:'preparado'});true`);
  const n0 = J(`Object.keys(DB.insumos).length`);
  const r = J(`insCodLoteCasar([['Produto','Código','Obs'],['FARINHA ZETA TIPO 9',10234,''],['acucar zeta 5kg fardo','A-77',''],['Produto que não existe','9',''],['Molho zeta base','55',''],['Sem código aqui','',''],['','123','']])`);
  assert.deepEqual(r.porId, { tc_a: '10234', tc_b: 'A-77' });
  assert.deepEqual(r.fora, ['Produto que não existe', 'Molho zeta base']);   // preparado não recebe código
  assert.equal(r.n, 2);
  assert.equal(J(`Object.keys(DB.insumos).length`), n0);
  assert.equal(J(`insCod(DB.insumos.tc_a)`), '');                       // casar não grava: quem grava é "Salvar códigos"
});

test('importar planilha de códigos: o nome do produto vence o apelido de outro produto', () => {
  limpa();
  a.avaliar(`__C.prod('tc_a',{nome:'Leite Zeta Integral',apelidos:['LEITE ZETA DESNATADO']});__C.prod('tc_b',{nome:'Leite Zeta Desnatado'});true`);
  assert.deepEqual(J(`insCodLoteCasar([['Nome','Cód.'],['Leite Zeta Desnatado','2'],['Leite Zeta Integral','1']]).porId`), { tc_b: '2', tc_a: '1' });
});

test('importar planilha de códigos: sem as colunas Produto e Código, ou vazia, devolve o aviso e não casa nada', () => {
  assert.match(J(`insCodLoteCasar([['Produto','Quantidade'],['Arroz',3]]).erro`), /coluna Produto e uma coluna Código/);
  assert.match(J(`insCodLoteCasar([['Referência','Código'],['Arroz',3]]).erro`), /coluna Produto e uma coluna Código/);
  assert.equal(J(`insCodLoteCasar([]).erro`), 'Planilha vazia');
  assert.equal(J(`insCodLoteCasar([['',''],['','']]).erro`), 'Planilha vazia');
});

test('a planilha "Meus insumos" do Flow serve de planilha de códigos: baixar, preencher a coluna Código e importar', () => {
  limpa();
  a.avaliar(`__C.prod('tc_a',{nome:'Óleo Zeta'});true`);
  const aoa = J(`insumoAOA('dados')`);
  assert.equal(aoa[0][aoa[0].length - 1], 'Código');
  const linha = aoa.find((r) => r[0] === 'Óleo Zeta');
  linha[linha.length - 1] = '4410';
  assert.deepEqual(J(`insCodLoteCasar(${JSON.stringify([aoa[0], linha])}).porId`), { tc_a: '4410' });
});

test('planilha de produtos: a coluna Código sai no fim, com o código de cada produto, e o modelo em branco também traz a coluna', () => {
  limpa();
  a.avaliar(`__C.prod('tc_a',{nome:'Arroz Branco',codigo:'00123'});true`);
  const aoa = J(`insumoAOA('dados')`);
  assert.deepEqual(aoa[0], ['Produto/Insumo', 'Grupo', 'Fornecedor', 'Peso/Conteúdo', 'Unidade', 'Valor Embalagem', 'Código']);
  assert.equal(aoa.find((r) => r[0] === 'Arroz Branco')[6], '00123');
  assert.deepEqual(J(`insumoAOA('modelo')`), [aoa[0]]);
});

test('importar planilha de produtos: produto novo nasce com o código da coluna Código; planilha antiga, sem a coluna, segue igual', () => {
  limpa();
  a.avaliar(`aplicarImportInsumos([['Produto/Insumo','Grupo','Fornecedor','Peso/Conteúdo','Unidade','Valor Embalagem','Código'],['tc Polvilho','Mercearia','Atacado',1,'kg',8.5,3301],['tc Fubá','Mercearia','Atacado',1,'kg',4,'']]);true`);
  const novos = J(`Object.values(DB.insumos).filter(function(i){return /^tc /.test(i.nome);}).map(function(i){return [i.nome,insCod(i),i.preco,i.uni];}).sort()`);
  assert.deepEqual(novos, [['tc Fubá', '', 4, 'kg'], ['tc Polvilho', '3301', 8.5, 'kg']]);
  a.avaliar(`Object.keys(DB.insumos).forEach(function(k){if(/^tc /.test(DB.insumos[k].nome))delete DB.insumos[k];});
    aplicarImportInsumos([['Produto/Insumo','Grupo','Fornecedor','Peso/Conteúdo','Unidade','Valor Embalagem'],['tc Sal','Mercearia','Atacado',1,'kg',2]]);true`);
  assert.deepEqual(J(`Object.values(DB.insumos).filter(function(i){return /^tc /.test(i.nome);}).map(function(i){return [i.nome,insCod(i),i.preco,'codigo' in i];})`), [['tc Sal', '', 2, false]]);
  a.avaliar(`Object.keys(DB.insumos).forEach(function(k){if(/^tc /.test(DB.insumos[k].nome))delete DB.insumos[k];});true`);
});

test('duplicar produto não leva o código (a cópia é outro produto)', () => {
  limpa();
  a.avaliar(`__C.prod('tc_a',{nome:'Azeite',codigo:'900'});insDuplicar('tc_a');true`);
  const copia = J(`Object.values(DB.insumos).filter(function(i){return i.nome==='Azeite (cópia)';}).map(function(i){return ['codigo' in i,insCod(i)];})`);
  assert.deepEqual(copia, [[false, '']]);
  assert.equal(J(`insCod(DB.insumos.tc_a)`), '900');
  a.avaliar(`Object.keys(DB.insumos).forEach(function(k){if(DB.insumos[k].nome==='Azeite (cópia)')delete DB.insumos[k];});true`);
});

test('planilha da Lista de Compras: Código em texto na primeira coluna, quantidade e unidade da tela; preço e total só para quem vê valores', () => {
  limpa();
  a.avaliar(`__C.prod('tc_a',{nome:'Tomate',codigo:'00456',uni:'kg',fornecedor:'Hortifruti Sol',sub:'Hortifruti'});__C.prod('tc_b',{nome:'Cebola',uni:'kg',fornecedor:''});true`);
  const linhas = [{ id: 'tc_a', q: 12.5, uni: 'kg', custo: 6.4 }, { id: 'tc_b', q: 3, uni: 'kg', custo: 4 }];
  const comV = J(`lcPlanilhaAOA(${JSON.stringify(linhas)},true)`);
  assert.deepEqual(comV[0], ['Código', 'Produto', 'Quantidade', 'Unidade', 'Fornecedor', 'Categoria', 'Preço', 'Total']);
  assert.deepEqual(comV[1], ['00456', 'Tomate', 12.5, 'kg', 'Hortifruti Sol', 'Hortifruti', 6.4, 80]);
  assert.deepEqual(comV[2], ['', 'Cebola', 3, 'kg', '', 'Mercearia', 4, 12]);       // sem código e sem fornecedor: células vazias, nunca "Sem fornecedor"
  assert.equal(typeof comV[1][0], 'string');                                       // texto: o Excel não come o zero à esquerda
  const semV = J(`lcPlanilhaAOA(${JSON.stringify(linhas)},false)`);
  assert.deepEqual(semV[0], ['Código', 'Produto', 'Quantidade', 'Unidade', 'Fornecedor', 'Categoria']);
  assert.deepEqual(semV[1], ['00456', 'Tomate', 12.5, 'kg', 'Hortifruti Sol', 'Hortifruti']);
  assert.deepEqual(J(`lcPlanilhaAOA([],true)`), [comV[0]]);
});

test('planilha da Lista em CSV: ponto e vírgula, número com vírgula, aspas em texto com ponto e vírgula', () => {
  const csv = J(`lcPlanilhaCSV([['Código','Produto','Quantidade'],['00456','Tomate; italiano',12.5],['A"1','Cebola',3]])`);
  assert.equal(csv, 'Código;Produto;Quantidade\r\n00456;"Tomate; italiano";12,5\r\n"A""1";Cebola;3');
});

test('linha da Lista de Compras: o código aparece ao lado do nome e entra na busca; produto sem código segue igual', () => {
  limpa();
  const x = `(function(){var it=estoqueItens().filter(function(x){return x.ins&&x.ins.tipo!=='preparado';})[0];return it;})()`;
  const sem = a.avaliar(`lcLinhaHTML(${x},{V:true,CR:false,pc:true,TODOS:true})`);
  assert.ok(!/lc-cod/.test(sem) && !/data-busca=/.test(sem));
  const com = a.avaliar(`(function(){var it=${x};it.ins.codigo='77<1';return lcLinhaHTML(it,{V:true,CR:false,pc:true,TODOS:true});})()`);
  assert.match(com, /<span class="lc-cod">cód\. 77&lt;1<\/span>/);
  assert.match(com, / data-busca="77&lt;1"/);
  assert.match(com, / data-n="[^"]+" data-id="/);                                  // o nome da linha segue sozinho no data-n
  limpa();
});

test('cadastro do produto: o nome do campo é o mesmo para ler e gravar, e nada lê ins.codigo por fora do insCod', () => {
  const n = J(`(function(){var f=[saveInsumo,insCodLoteSalvar,aplicarImportInsumos].map(String).join('');return [/obj\\.codigo=insCodLimpa/.test(f),/i\\.codigo=c/.test(f),/\\.codigo=codImp/.test(f)];})()`);
  assert.deepEqual(n, [true, true, true]);
});
