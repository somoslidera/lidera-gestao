// Endereço do Painel Lidera (#417): painelLer (hash -> tela) e painelHashDe (tela -> hash) são funções puras; ida e volta devem fechar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';

const a = app();
const ler = (h) => jsonDe(a, `painelLer(${JSON.stringify(h)})`);
const hash = (e) => a.avaliar(`painelHashDe(${JSON.stringify(e)})`);

test('as telas do painel viram endereço e voltam iguais', () => {
  const casos = [
    [{ tela: 'inicio' }, '#/painel'],
    [{ tela: 'gestao', view: 'tabela' }, '#/painel/gestao/lista'],
    [{ tela: 'gestao', view: 'kanban' }, '#/painel/gestao/etapas'],
    [{ tela: 'gestao', view: 'agenda' }, '#/painel/gestao/agenda'],
    [{ tela: 'gestao', view: 'tarefas' }, '#/painel/gestao/tarefas'],
    [{ tela: 'gestao', view: 'gantt' }, '#/painel/gestao/gantt'],
    [{ tela: 'clientes' }, '#/painel/clientes'],
    [{ tela: 'clientes', cli: 'abc-123', aba: 'cadastro' }, '#/painel/clientes/abc-123/cadastro'],
    [{ tela: 'uso' }, '#/painel/uso'],
    [{ tela: 'config' }, '#/painel/configuracoes'],
    [{ tela: 'consultores' }, '#/painel/configuracoes/consultores'],
    [{ tela: 'educacao' }, '#/painel/educacao'],
  ];
  for (const [estado, h] of casos) {
    assert.equal(hash(estado), h);
    const volta = ler(h);
    assert.equal(volta.tela, estado.tela);
    if (estado.view) assert.equal(volta.view, estado.view);
    if (estado.cli) { assert.equal(volta.cli, estado.cli); assert.equal(volta.aba, estado.aba); }
  }
});

test('cliente aberto sem aba, aba inválida e visão desconhecida', () => {
  assert.deepEqual(ler('#/painel/clientes/abc-123'), { tela: 'clientes', cli: 'abc-123', aba: null });
  assert.equal(ler('#/painel/clientes/abc-123/xyz').aba, null);
  assert.equal(ler('#/painel/gestao').view, null);
  assert.equal(ler('#/painel/gestao/qualquer').view, null);
  assert.equal(hash({ tela: 'clientes', cli: 'abc-123', aba: 'invalida' }), '#/painel/clientes/abc-123');
});

test('endereço desconhecido do painel é o Início; endereço do app não é do painel', () => {
  assert.deepEqual(ler('#/painel/qualquer-coisa'), { tela: 'inicio' });
  assert.deepEqual(ler('#/painel/'), { tela: 'inicio' });
  assert.equal(ler('#/dashboard'), null);
  assert.equal(ler('#/estoque/contar'), null);
  assert.equal(ler(''), null);
  assert.equal(ler('#/paineis'), null);
});

test('as rotas do app do cliente não reconhecem o painel (e continuam as mesmas)', () => {
  assert.equal(a.avaliar(`rotaLer('#/painel/gestao/lista')`), null);
  assert.equal(jsonDe(a, `rotaLer('#/estoque/contar')`).aba, 'contar');
});
