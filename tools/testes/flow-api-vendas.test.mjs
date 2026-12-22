// flow-api · POST /v1/vendas: as regras de validação e de gravação (#379), sem rede nem banco.
// Recorta o bloco /*<LOGICA>*/ do index.ts da Edge Function e roda com dados de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as modulo from 'node:module';
import { RAIZ } from './carregar.mjs';

const semTipos = typeof modulo.stripTypeScriptTypes === 'function';
const t = (titulo, corpo) => test('flow-api vendas: ' + titulo, { skip: semTipos ? false : 'este Node não tira os tipos do TypeScript' }, corpo);

function carregar() {
  const src = fs.readFileSync(path.join(RAIZ, 'supabase', 'functions', 'flow-api', 'index.ts'), 'utf8');
  const a = src.indexOf('/*<LOGICA>*/'), b = src.indexOf('/*</LOGICA>*/');
  assert.ok(a > 0 && b > a, 'o index.ts perdeu as marcas do bloco de lógica');
  return new Function(modulo.stripTypeScriptTypes(src.slice(a, b)) + '\nreturn {validarVendas,aplicarVendas};')();
}
const L = semTipos ? carregar() : null;

let n = 0;
const uid = () => 'id' + (++n);
const HOJE = '2026-12-21';
const restaurante = () => ({ lancamentos: [{ id: 'manual', data: '2026-12-20', grupo: 'Receita', sub: 'PIX', valor: 10 }], fin: { meios: [{ id: 'm1', nome: 'PIX', tipo: 'PIX', taxa: 0, prazo: 0 }] } });
// o que a Edge Function faz numa chamada: valida e aplica
function chamar(d, b) {
  const v = L.validarVendas(b, HOJE);
  return v.erro ? v : { v, ...L.aplicarVendas(d, b, v, uid) };
}
const receitaDo = (d, chave) => d.lancamentos.filter((l) => l.apiChave === chave).map((l) => [l.sub, l.valor]);

t('só receitas: grava a receita, zero itens e nenhum lote', () => {
  const d = restaurante();
  const r = chamar(d, { data: '2026-12-20', chave: 'demo-2026-12-20', pdv: 'Caixa', receitas: [{ forma: 'PIX', valor: 120.5, pedidos: 4 }, { forma: 'Cartão de Crédito', valor: 300 }] });
  assert.equal(r.erro, undefined);
  assert.equal(r.nLanc, 2);
  assert.equal(r.v.itens.length, 0);
  assert.equal(r.lote, null);
  assert.equal(r.loteStatus, 'sem_lote');
  assert.equal(d.vendasPendentes.length, 0);
  assert.equal(d._apiChaves, undefined, 'sem lote não marca a chave como baixada');
  assert.deepEqual(receitaDo(d, 'demo-2026-12-20'), [['PIX', 120.5], ['Cartão de Crédito', 300]]);
  assert.equal(d.lancamentos.find((l) => l.sub === 'PIX' && l.apiChave).nPedidos, 4);
  assert.ok(d.fin.meios.some((m) => m.nome === 'Cartão de Crédito' && m.fromApi), 'forma nova vira meio de recebimento');
  assert.equal(d.fin.meios.filter((m) => m.nome === 'PIX').length, 1, 'forma que já existe não duplica');
});

t('mesma chave duas vezes com valores diferentes: fica só a segunda receita', () => {
  const d = restaurante();
  chamar(d, { data: '2026-12-20', chave: 'demo-1', receitas: [{ forma: 'PIX', valor: 100 }, { forma: 'Dinheiro', valor: 50 }] });
  chamar(d, { data: '2026-12-20', chave: 'demo-1', receitas: [{ forma: 'PIX', valor: 90 }] });
  assert.deepEqual(receitaDo(d, 'demo-1'), [['PIX', 90]]);
  assert.equal(d.lancamentos.find((l) => l.id === 'manual').valor, 10, 'lançamento manual não é tocado');
  assert.equal(d.vendasPendentes.length, 0);
});

t('chaves diferentes (dias diferentes) convivem', () => {
  const d = restaurante();
  chamar(d, { data: '2026-12-19', chave: 'demo-19', receitas: [{ forma: 'PIX', valor: 10 }] });
  chamar(d, { data: '2026-12-20', chave: 'demo-20', receitas: [{ forma: 'PIX', valor: 20 }] });
  assert.equal(receitaDo(d, 'demo-19').length, 1);
  assert.equal(receitaDo(d, 'demo-20').length, 1);
});

t('itens + receitas: igual ao de hoje (lote novo, chave marcada, receita gravada)', () => {
  const d = restaurante();
  const r = chamar(d, { data: '2026-12-20', chave: 'demo-2', receitas: [{ forma: 'PIX', valor: 80 }], itens: [{ codigo: 'P1', nome: 'Prato do dia', qtd: 3 }, { nome: 'Sem qtd', qtd: 0 }] });
  assert.equal(r.v.itens.length, 1);
  assert.equal(r.loteStatus, 'novo');
  assert.equal(d.vendasPendentes.length, 1);
  assert.equal(d.vendasPendentes[0].chave, 'demo-2');
  assert.deepEqual(d._apiChaves, ['demo-2']);
  assert.equal(r.nLanc, 1);
});

t('itens + receitas reenviados: substitui o lote e a receita, sem duplicar', () => {
  const d = restaurante();
  const b = (q, val) => ({ data: '2026-12-20', chave: 'demo-3', receitas: [{ forma: 'PIX', valor: val }], itens: [{ codigo: 'P1', qtd: q }] });
  chamar(d, b(3, 80));
  const r = chamar(d, b(5, 95));
  assert.equal(r.loteStatus, 'substituido');
  assert.equal(d.vendasPendentes.length, 1);
  assert.equal(d.vendasPendentes[0].itens[0].qtd, 5);
  assert.deepEqual(receitaDo(d, 'demo-3'), [['PIX', 95]]);
});

t('lote já baixado não é refeito, mas a receita é trocada', () => {
  const d = restaurante();
  d._apiChaves = ['demo-4'];
  const r = chamar(d, { data: '2026-12-20', chave: 'demo-4', receitas: [{ forma: 'PIX', valor: 70 }], itens: [{ codigo: 'P1', qtd: 2 }] });
  assert.equal(r.loteStatus, 'ja_baixado');
  assert.equal(d.vendasPendentes.length, 0);
  assert.deepEqual(receitaDo(d, 'demo-4'), [['PIX', 70]]);
});

t('só itens (sem receitas): continua aceito, como hoje', () => {
  const d = restaurante();
  const r = chamar(d, { itens: [{ nome: 'Prato do dia', qtd: 2 }] });
  assert.equal(r.erro, undefined);
  assert.equal(r.nLanc, 0);
  assert.equal(d.vendasPendentes.length, 1);
  assert.equal(r.v.data, HOJE, 'sem data usa o dia de hoje');
});

t('só receita depois de itens com a mesma chave não derruba o lote pendente', () => {
  const d = restaurante();
  chamar(d, { chave: 'demo-5', itens: [{ codigo: 'P1', qtd: 1 }] });
  chamar(d, { chave: 'demo-5', receitas: [{ forma: 'PIX', valor: 10 }] });
  assert.equal(d.vendasPendentes.length, 1);
});

t('nem itens nem receitas: erro que cita os dois', () => {
  for (const b of [{}, null, { itens: [] }, { receitas: [] }, { itens: [{ nome: 'x', qtd: 0 }] }, { receitas: [{ forma: 'PIX', valor: 0 }] }, { receitas: [{ forma: 'PIX', valor: 'abc' }] }, { receitas: [null] }]) {
    const v = L.validarVendas(b, HOJE);
    assert.match(v.erro, /itens/, JSON.stringify(b));
    assert.match(v.erro, /receitas/, JSON.stringify(b));
  }
});

t('data inválida continua sendo erro', () => {
  assert.match(L.validarVendas({ data: '20/12/2026', receitas: [{ forma: 'PIX', valor: 1 }] }, HOJE).erro, /YYYY-MM-DD/);
});

t('receita com valor zero ou inválido no meio das boas é ignorada', () => {
  const d = restaurante();
  const r = chamar(d, { data: '2026-12-20', chave: 'demo-6', receitas: [{ forma: 'PIX', valor: 0 }, { forma: 'Dinheiro', valor: 30 }, { forma: 'Vale', valor: 'x' }] });
  assert.equal(r.nLanc, 1);
  assert.deepEqual(receitaDo(d, 'demo-6'), [['Dinheiro', 30]]);
});

// ---- taxa de serviço: a receita fica inteira, o repasse à equipe vira despesa ----
const despesaServico = (d, chave) => d.lancamentos.filter((l) => l.apiChave === chave && l.grupo === 'Mão-de-Obra').map((l) => [l.sub, l.valor]);
const bodyServ = (extra) => ({ data: '2026-12-20', chave: 'srv-1', pdv: 'Caixa', receitas: [{ forma: 'PIX', valor: 1100 }], ...extra });

t('servico com o percentual padrão (90): despesa de 90% em Mão-de-Obra › Taxa de Serviço', () => {
  const d = restaurante();
  const r = chamar(d, bodyServ({ servico: 100 }));
  assert.equal(r.erro, undefined);
  assert.equal(r.servicoRepasse, 90);
  assert.deepEqual(despesaServico(d, 'srv-1'), [['Taxa de Serviço', 90]]);
  assert.deepEqual(receitaDo(d, 'srv-1').filter(([s]) => s === 'PIX'), [['PIX', 1100]], 'a receita não muda');
  const l = d.lancamentos.find((x) => x.grupo === 'Mão-de-Obra');
  assert.equal(l.data, '2026-12-20');
  assert.equal(l.forma, 'Dinheiro');
  assert.equal(l.liquidacoes, undefined, 'à vista: sem parcela');
  assert.match(l.descricao, /^Taxa de serviço repassada à equipe · Caixa 2026-12-20$/);
  assert.equal(r.nLanc, 1, 'nLanc continua contando só receitas');
});

t('servico com fin.servicoRepassePct customizado', () => {
  const d = restaurante(); d.fin.servicoRepassePct = 85;
  const r = chamar(d, bodyServ({ servico: 100.5 }));
  assert.equal(r.servicoRepasse, 85.43); // 100,50 × 85% = 85,425 → centavos
  d.fin.servicoRepassePct = '70';
  assert.equal(chamar(d, bodyServ({ servico: 200 })).servicoRepasse, 140);
  d.fin.servicoRepassePct = 100;
  assert.equal(chamar(d, bodyServ({ servico: 200 })).servicoRepasse, 200);
});

t('percentual 0 não lança despesa; ausente ou inválido volta ao padrão 90', () => {
  const d = restaurante(); d.fin.servicoRepassePct = 0;
  const r = chamar(d, bodyServ({ servico: 100 }));
  assert.equal(r.servicoRepasse, 0);
  assert.deepEqual(despesaServico(d, 'srv-1'), []);
  for (const ruim of [null, '', 'abc', -5, 101, NaN]) {
    const e = restaurante(); e.fin.servicoRepassePct = ruim;
    assert.equal(chamar(e, bodyServ({ servico: 100 })).servicoRepasse, 90, String(ruim));
  }
});

t('reenviar a mesma chave troca receita e despesa, sem duplicar', () => {
  const d = restaurante();
  chamar(d, bodyServ({ servico: 100 }));
  const r = chamar(d, bodyServ({ servico: 120 }));
  assert.equal(r.servicoRepasse, 108);
  assert.deepEqual(despesaServico(d, 'srv-1'), [['Taxa de Serviço', 108]]);
  assert.equal(receitaDo(d, 'srv-1').length, 2, 'uma receita + a despesa com a mesma chave');
  chamar(d, bodyServ({})); // reenvio sem servico: a despesa antiga sai
  assert.deepEqual(despesaServico(d, 'srv-1'), []);
  assert.equal(d.lancamentos.find((l) => l.id === 'manual').valor, 10);
});

t('servico inválido: erro 400 claro', () => {
  for (const s of [-1, 'abc', '', NaN, Infinity, true, [], {}]) {
    const v = L.validarVendas(bodyServ({ servico: s }), HOJE);
    assert.match(v.erro, /servico/, JSON.stringify(s));
  }
  const v = L.validarVendas(bodyServ({ servico: '12,5' }), HOJE);
  assert.match(v.erro, /servico/, 'vírgula decimal não é aceita: a API recebe número');
});

t('servico aceita número ou texto numérico e arredonda a centavos', () => {
  assert.equal(L.validarVendas(bodyServ({ servico: '10.126' }), HOJE).servico, 10.13);
  assert.equal(L.validarVendas(bodyServ({ servico: 0 }), HOJE).servico, 0);
  const d = restaurante();
  assert.equal(chamar(d, bodyServ({ servico: 0 })).servicoRepasse, 0);
  assert.deepEqual(despesaServico(d, 'srv-1'), []);
});

t('servico sozinho, sem receitas nem itens, continua sendo erro', () => {
  const v = L.validarVendas({ data: '2026-12-20', servico: 50 }, HOJE);
  assert.match(v.erro, /itens/); assert.match(v.erro, /receitas/);
});

t('servico ausente: comportamento igual ao de hoje', () => {
  const d = restaurante();
  const r = chamar(d, bodyServ({}));
  assert.equal(r.servicoRepasse, 0);
  assert.equal(r.v.servico, 0);
  assert.equal(d.lancamentos.filter((l) => l.grupo === 'Mão-de-Obra').length, 0);
  assert.equal(chamar(restaurante(), bodyServ({ servico: null })).servicoRepasse, 0);
});
