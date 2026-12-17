// pdvlegal-sync: as regras que transformam as vendas do PDV Legal em receita do dia por forma de pagamento e em
// vendas por produto. Roda o bloco de lógica de verdade (recortado do index.ts da Edge Function) com vendas de
// mentira no formato da API. As regras foram conferidas com o total diário do próprio PDV (ver o cabeçalho da função).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as modulo from 'node:module';
import { RAIZ } from './carregar.mjs';

const semTipos = typeof modulo.stripTypeScriptTypes === 'function';
const t = (titulo, corpo) => test('pdvlegal-sync: ' + titulo, { skip: semTipos ? false : 'este Node não tira os tipos do TypeScript' }, corpo);

function carregar() {
  const src = fs.readFileSync(path.join(RAIZ, 'supabase', 'functions', 'pdvlegal-sync', 'index.ts'), 'utf8');
  const a = src.indexOf('/*<LOGICA>*/'), b = src.indexOf('/*</LOGICA>*/');
  assert.ok(a > 0 && b > a, 'o index.ts perdeu as marcas do bloco de lógica');
  const nomes = 'valida,formaInfo,meioPara,itensVenda,pagamentos,assinar,lerAssinatura,venda,classificar,processar,aplicar,janelas,dataNegocio';
  return new Function('TIPO', 'NOME_PDV', modulo.stripTypeScriptTypes(src.slice(a, b)) + '\nreturn {' + nomes + '};')('pdvlegal', 'PDV Legal');
}
const L = semTipos ? carregar() : null;

// ---- vendas de mentira, no formato da API ----
const FORMAS = { din: [1, 'DINHEIRO', 1], cre: [501, 'CREDITO', 3], deb: [502, 'DEBITO', 4], pix: [503, 'PIX', 17] };
const pg = (qual, valor) => ({ codFormaRecebimentoPdv: FORMAS[qual][0], nome: FORMAS[qual][1], codClassificacao: FORMAS[qual][2], valorTotal: valor });
const it = (ref, nome, qtd, valor, extra = {}) => ({ codProduto: 9000 + Number(ref), codRef: String(ref), nomeProduto: nome, quantidade: qtd, valorTotal: valor, valorDesconto: 0, valorAcrescimo: 0, isCancelado: false, dtCancelamento: '0001-01-01T00:00:00', ...extra });
function cupom(id, hora, total, itens, pgtos, extra = {}) {
  return { codCupom: id, tipoVenda: 'B', valorTotal: total, valorAcrescimo: 0, valorDesconto: 0, isEstornado: false, isCancelado: false,
    dtRecebimento: '2026-12-12T' + hora, dtEstorno: '0001-01-01T00:00:00', itens, formaPgtos: pgtos, ...extra };
}
const v1 = cupom(101, '12:10:00', 97.9, [it(2, 'BUFFET A QUILO', 0.5, 48.95), it(2, 'BUFFET A QUILO', 0.4, 39.16), it(7, 'AGUA COM GAS', 1, 6.5), it(3, 'SOBREMESA', 0.1, 3.29)], [pg('cre', 97.9)]);
const v2 = cupom(102, '12:40:00', 60, [it(2, 'BUFFET A QUILO', 0.6, 58.74), it(9, 'REFRIGERANTE LATA', 1, 9, { isCancelado: true, dtCancelamento: '2026-12-12T12:38:00' })], [pg('din', 30), pg('pix', 30)], { isCancelado: true, valorDesconto: 0 });
const v3 = cupom(103, '13:05:00', 81.9, [it(2, 'BUFFET A QUILO', 0.714, 69.9), it(12, 'CERVEJA LONG NECK', 1, 12)], [pg('cre', 40.95), pg('deb', 40.95)]);
const estornada = (v, quando) => ({ ...v, isEstornado: true, isCancelado: true, dtEstorno: quando, itens: v.itens.map((i) => (i.isCancelado ? i : { ...i, isCancelado: true, dtCancelamento: quando })) });
const zerada = cupom(104, '13:20:00', 0, [it(2, 'BUFFET A QUILO', 0.4, 39.16, { isCancelado: true, dtCancelamento: '2026-12-12T13:19:00' })], [pg('din', 0)], { isCancelado: true });
const comoVisto = (rows) => new Map(rows.map((r) => [r.pedido_id, { contado: r.contado, total: r.total, data: r.data, assinatura: r.assinatura }]));
const restaurante = () => ({ lancamentos: [{ id: 'manual', data: '2026-12-12', grupo: 'Receita', sub: 'PIX', valor: 10 }],
  fin: { meios: [{ id: 'm1', nome: 'Cartão de Crédito', tipo: 'Crédito', taxa: 2.5, prazo: 30 }, { id: 'm3', nome: 'PIX', tipo: 'PIX', taxa: 0, prazo: 0 }] },
  formasPagamento: ['DINHEIRO'], categorias: { Receita: { subs: ['PIX'] } } });
const receitaPdv = (d) => Math.round(d.lancamentos.filter((l) => l.fromPdvLegal).reduce((s, l) => s + l.valor, 0) * 100) / 100;
const entra = (lista, dia = 0) => L.processar(lista.map((d) => L.venda(d, 1, dia, { 9002: 'Buffet' })), 'org');

t('a venda conta quando foi recebida, não foi estornada e tem valor', () => {
  assert.equal(L.valida(v1), true);
  assert.equal(L.valida(v2), true, 'venda com item cancelado segue valendo pelo que sobrou');
  assert.equal(L.valida(estornada(v3, '2026-12-12T13:40:00')), false);
  assert.equal(L.valida(zerada), false);
  assert.equal(L.valida({ ...v1, dtRecebimento: '0001-01-01T00:00:00' }), false);
  assert.equal(L.valida(null), false);
});

t('itens: cancelado fica de fora, mesmo produto soma, quantidade por peso em kg', () => {
  const a = L.itensVenda(v1, 'atual', { 9002: 'Buffet' });
  const buffet = a.find((x) => x.codigo === '2');
  assert.deepEqual([buffet.qtd, buffet.valor, buffet.cat, buffet.nome], [0.9, 88.11, 'Buffet', 'BUFFET A QUILO']);
  assert.equal(a.length, 3);
  assert.deepEqual(L.itensVenda(v2, 'atual', {}).map((x) => x.codigo), ['2']);
  const semRef = cupom(1, '12:00:00', 10, [{ ...it(0, 'ITEM AVULSO', 1, 12), codRef: '', valorDesconto: 2.5, valorAcrescimo: 0.5 }], [pg('din', 10)]);
  assert.deepEqual(L.itensVenda(semRef, 'atual', {}).map((x) => [x.codigo, x.valor]), [['id9000', 10]]);
});

t('estorno: voltam os itens que valiam no recebimento, não os cancelados antes', () => {
  const e = estornada(v2, '2026-12-12T13:00:00');
  assert.deepEqual(L.itensVenda(e, 'atual', {}), []);
  assert.deepEqual(L.itensVenda(e, 'original', {}).map((x) => [x.codigo, x.qtd]), [['2', 0.6]]);
});

t('formas de pagamento: nome genérico da loja vira o padrão do Flow, nome próprio é mantido', () => {
  assert.deepEqual(L.formaInfo(501, 'CREDITO', 3), { id: '501', nome: 'Cartão de Crédito', tipo: 'Crédito', sub: 'CREDITO' });
  assert.deepEqual(L.formaInfo(502, 'Cartão de Débito', 4), { id: '502', nome: 'Cartão de Débito', tipo: 'Débito', sub: 'Cartão de Débito' });
  assert.deepEqual(L.formaInfo(503, 'PIX', 17).nome, 'PIX');
  assert.deepEqual(L.formaInfo(1, 'DINHEIRO', 1).tipo, 'Dinheiro');
  assert.deepEqual(L.formaInfo(700, 'CREDITO MAQUININHA 2', 3), { id: '700', nome: 'Credito Maquininha 2', tipo: 'Crédito', sub: 'CREDITO MAQUININHA 2' });
  assert.equal(L.formaInfo(800, 'VR', 11).tipo, 'Voucher');
  assert.equal(L.formaInfo(900, '', 99).nome, 'A conferir');
});

t('pagamentos: soma por forma, troco sai do dinheiro, venda sem forma fica "a conferir"', () => {
  assert.deepEqual(L.pagamentos(v2).map((p) => [p.codigo, p.valor]), [['1', 30], ['503', 30]]);
  const troco = cupom(2, '12:00:00', 45, [], [pg('pix', 20), pg('din', 50)]);
  assert.deepEqual(L.pagamentos(troco).map((p) => [p.codigo, p.valor]), [['503', 20], ['1', 25]]);
  const sem = cupom(3, '12:00:00', 33, [], []);
  assert.deepEqual(L.pagamentos(sem).map((p) => [p.codigo, p.valor]), [['0', 33]]);
  const ida = L.lerAssinatura(L.assinar(L.pagamentos(v3)));
  assert.deepEqual(ida.map((p) => [p.codigo, p.classe, p.valor, p.label]), [['501', 3, 40.95, 'CREDITO'], ['502', 4, 40.95, 'DEBITO']]);
  assert.equal(L.lerAssinatura('lixo'), null);
});

t('classificar: venda nova entra, estornada e zerada nunca vistas ficam de fora, repetida na lista conta uma vez', () => {
  const lista = [v3, v2, v1, v1, estornada(cupom(105, '13:30:00', 50, [], []), '2026-12-12T13:35:00'), zerada];
  const c = L.classificar(lista, new Map(), 'org', '2026-12-01', 0);
  assert.deepEqual(c.tarefas.map((x) => [x.tipo, x.v.codCupom]), [['novo', 101], ['novo', 102], ['novo', 103]], 'da mais antiga para a mais nova');
  assert.deepEqual(c.semDetalhe.map((r) => [r.pedido_id, r.status, r.contado]), [[105, 'E', false], [104, 'C', false]]);
  assert.equal(L.classificar([v1], new Map(), 'org', '2026-12-13', 0).tarefas.length, 0, 'antes da data inicial não entra');
});

t('classificar: o que já entrou só volta se foi estornado ou mudou de valor', () => {
  const vistos = comoVisto(entra([v1, v2, v3]).rows);
  assert.equal(L.classificar([v1, v2, v3], vistos, 'org', '2026-12-01', 0).tarefas.length, 0);
  const c = L.classificar([v1, { ...v2, valorTotal: 51 }, estornada(v3, '2026-12-12T13:40:00')], vistos, 'org', '2026-12-01', 0);
  assert.deepEqual(c.tarefas.map((x) => [x.tipo, x.v.codCupom]), [['alterado', 102], ['estorno', 103]]);
  assert.equal(c.semDetalhe.length, 0);
  // estorno do que já entrou é desfeito mesmo se a data inicial foi adiantada depois
  assert.equal(L.classificar([estornada(v3, '2026-12-12T13:40:00')], vistos, 'org', '2026-12-20', 0).tarefas.length, 1);
});

t('receita do dia por forma: um lançamento por dia e meio, usando o meio que o restaurante já tem', () => {
  const d = restaurante();
  L.aplicar(d, entra([v1, v2, v3]));
  const lanc = d.lancamentos.filter((l) => l.fromPdvLegal).map((l) => [l.data, l.sub, l.valor, l.nPedidos, l.meioId]).sort((a, b) => a[1].localeCompare(b[1]));
  assert.equal(lanc.length, 4);
  assert.deepEqual(lanc.find((x) => x[1] === 'Cartão de Crédito'), ['2026-12-12', 'Cartão de Crédito', 138.85, 2, 'm1']);
  assert.deepEqual(lanc.find((x) => x[1] === 'PIX'), ['2026-12-12', 'PIX', 30, 1, 'm3']);
  assert.equal(receitaPdv(d), 239.8, 'a soma é o total das três vendas');
  assert.equal(d.lancamentos.find((l) => l.id === 'manual').valor, 10, 'lançamento manual não é tocado');
  assert.deepEqual(d.fin.meios.map((m) => m.nome), ['Cartão de Crédito', 'PIX', 'Dinheiro', 'Cartão de Débito']);
  assert.deepEqual(d.formasPagamento, ['DINHEIRO', 'Cartão de Crédito', 'PIX', 'Cartão de Débito'], '"DINHEIRO" já existia: não duplica');
  assert.equal(d.fin.pdvTipo, 'pdvlegal');
  assert.equal(d.fin.pdvlegalFormas.length, 4);
  const vp = d.vendasPendentes[0];
  assert.deepEqual([vp.origem, vp.pdv, vp.data], ['pdvlegal', 'PDV Legal', '2026-12-12']);
  assert.deepEqual(vp.itens.find((x) => x.codigo === '2'), { codigo: '2', nome: 'BUFFET A QUILO', qtd: 2.214, valor: 216.75 });
});

t('segunda rodada soma no mesmo lançamento do dia', () => {
  const d = restaurante();
  L.aplicar(d, entra([v1]));
  L.aplicar(d, entra([v3]));
  const cre = d.lancamentos.filter((l) => l.fromPdvLegal && l.sub === 'Cartão de Crédito');
  assert.deepEqual(cre.map((l) => [l.valor, l.nPedidos]), [[138.85, 2]]);
});

t('o mapa de formas escolhido no cartão manda no meio do lançamento', () => {
  const d = restaurante();
  d.fin.pdvlegalMeios = { 503: 'm1' };
  L.aplicar(d, entra([v2]));
  assert.deepEqual(d.lancamentos.filter((l) => l.fromPdvLegal).map((l) => [l.sub, l.valor]).sort(), [['Cartão de Crédito', 30], ['Dinheiro', 30]]);
});

t('venda estornada depois de entrar sai das mesmas formas, do relatório e do que ainda não baixou estoque', () => {
  const d = restaurante();
  const r1 = entra([v1, v2, v3]);
  L.aplicar(d, r1);
  const e = estornada(v3, '2026-12-12T13:40:00');
  const c = L.classificar([e], comoVisto(r1.rows), 'org', '2026-12-01', 0);
  const sai = c.tarefas.map((x) => L.venda(e, -1, 0, {}, { data: x.visto.data, pags: L.lerAssinatura(x.visto.assinatura) }));
  const r2 = L.processar(sai, 'org');
  L.aplicar(d, r2);
  assert.equal(receitaPdv(d), 157.9, 'volta ao total das duas vendas que ficaram');
  assert.equal(d.lancamentos.some((l) => l.fromPdvLegal && l.sub === 'Cartão de Débito'), false, 'o lançamento que zerou sai');
  assert.deepEqual([r2.estornos, r2.novos], [1, 0]);
  assert.deepEqual(r2.rows.map((x) => [x.pedido_id, x.status, x.contado, x.recebido]), [[103, 'E', false, 0]]);
  const itens = d.vendasPendentes.flatMap((v) => v.itens);
  assert.equal(itens.some((x) => x.codigo === '12'), false, 'a cerveja da venda estornada sai da baixa pendente');
  assert.equal(itens.find((x) => x.codigo === '2').qtd, 1.5);
  const prod = [...r2.porDiaProd.values()].find((p) => p.produto_id === '2');
  assert.deepEqual([prod.qtd, prod.valor], [-0.714, -69.9]);
});

t('venda que mudou de valor depois de entrar: sai o valor antigo e entra o novo, numa linha só', () => {
  const d = restaurante();
  const r1 = entra([v1]);
  L.aplicar(d, r1);
  const novo = { ...v1, valorTotal: 91.4, isCancelado: true, formaPgtos: [pg('cre', 91.4)],
    itens: v1.itens.map((i) => (i.codRef === '7' ? { ...i, isCancelado: true, dtCancelamento: '2026-12-12T12:30:00' } : i)) };
  const visto = comoVisto(r1.rows).get(101);
  const sai = L.venda(novo, -1, 0, {}, { data: visto.data, pags: L.lerAssinatura(visto.assinatura) }); sai.troca = true;
  const ent = L.venda(novo, 1, 0, {}); ent.troca = true;
  const r2 = L.processar([sai, ent], 'org');
  L.aplicar(d, r2);
  assert.equal(receitaPdv(d), 91.4);
  assert.deepEqual([r2.novos, r2.estornos, r2.alterados], [0, 0, 1]);
  assert.deepEqual(r2.rows.map((x) => [x.pedido_id, x.contado, x.total]), [[101, true, 91.4]]);
  assert.equal(d.lancamentos.find((l) => l.fromPdvLegal).nPedidos, 1);
  const agua = [...r2.porDiaProd.values()].find((p) => p.produto_id === '7');
  assert.deepEqual([agua.qtd, agua.valor], [-1, -6.5], 'só o item cancelado depois sai do relatório');
});

t('dia do negócio: venda da madrugada conta no dia anterior quando "dia vira às" está preenchido', () => {
  assert.equal(L.dataNegocio('2026-12-13T01:30:00', 0), '2026-12-13');
  assert.equal(L.dataNegocio('2026-12-13T01:30:00', 4), '2026-12-12');
  assert.equal(L.dataNegocio('2026-12-13T05:00:00', 4), '2026-12-13');
});

t('blocos de leitura: até 10 dias por consulta, relendo os 3 dias antes do cursor', () => {
  assert.deepEqual(L.janelas('2026-11-25', null, '2026-12-17'), [{ a: '2026-11-25', b: '2026-12-04' }, { a: '2026-12-05', b: '2026-12-14' }, { a: '2026-12-15', b: '2026-12-17' }]);
  assert.deepEqual(L.janelas('2026-11-01', '2026-12-17', '2026-12-17'), [{ a: '2026-12-14', b: '2026-12-17' }]);
  assert.deepEqual(L.janelas('2026-12-16', '2026-12-17', '2026-12-17'), [{ a: '2026-12-16', b: '2026-12-17' }], 'nunca antes da data inicial');
  assert.deepEqual(L.janelas('2027-01-01', null, '2026-12-17'), [{ a: '2026-12-17', b: '2026-12-17' }], 'data inicial no futuro: lê só hoje e nada entra');
});
