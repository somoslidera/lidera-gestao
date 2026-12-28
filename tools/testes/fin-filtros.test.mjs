// Filtros do Financeiro com mais de um valor (#483): lista = qualquer um dos marcados, pelo nome inteiro; texto solto = como antes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
const VAZIO = "lancFiltro={data:'',grupo:'',sub:'',desc:'',nf:'',fornecedor:'',forma:''};";
const ok = (filtro, o) => { a.avaliar(VAZIO + filtro); return J(`finFiltroOk(${JSON.stringify(o)})`); };
const X = { grupo: 'CMV', sub: 'Carnes', fornecedor: 'Açougue Central', forma: 'Boleto' };

test('lista: passa quem é qualquer um dos marcados, sem diferença de acento ou maiúscula', () => {
  assert.equal(ok("lancFiltro.fornecedor=['ACOUGUE CENTRAL','Outro'];", X), true);
  assert.equal(ok("lancFiltro.sub=['Bebidas','Carnes'];lancFiltro.grupo=['CMV'];lancFiltro.forma=['PIX','Boleto'];", X), true);
  assert.equal(ok("lancFiltro.sub=['Bebidas'];", X), false);
});
test('lista compara o nome inteiro: "Carne" marcado não traz "Carnes"', () => {
  assert.equal(ok("lancFiltro.sub=['Carne'];", X), false);
  assert.equal(ok("lancFiltro.fornecedor=['Outro'];", { ...X, fornecedor: undefined }), false);
});
test('texto solto continua como antes: contém na subcategoria e no fornecedor, igual na categoria', () => {
  assert.equal(ok("lancFiltro.fornecedor='acougue';", X), true);
  assert.equal(ok("lancFiltro.grupo='CM';", X), false);
});
test('desmarcar tudo volta a ser "todos", sem contar como filtro ligado', () => {
  a.avaliar(VAZIO + "lancRefreshTabela=function(){};ffFornSet(['X']);");
  assert.equal(J('finFiltroAtivo()'), true);
  a.avaliar('ffFornSet([]);');
  assert.equal(J('lancFiltro.fornecedor'), ''); assert.equal(J('finFiltroAtivo()'), false); assert.equal(J('finFiltroN()'), 0);
});
test('opções: subcategorias do cadastro e fornecedores usados aparecem uma vez só', () => {
  a.avaliar(VAZIO);
  for (const k of ['sub', 'fornecedor', 'forma', 'grupo']) {
    const ops = J(`finFOps('${k}').map(o=>finFNorm(o.k))`);
    assert.ok(ops.length > 1, k); assert.equal(new Set(ops).size, ops.length, k);
  }
  const usados = J("[...new Set(DB.lancamentos.map(l=>finFNorm(l.fornecedor)).filter(Boolean))]");
  const ops = new Set(J("finFOps('fornecedor').map(o=>finFNorm(o.k))"));
  assert.ok(usados.every((u) => ops.has(u)));
});
