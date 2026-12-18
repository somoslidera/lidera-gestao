// Flow Observa: urgências (#287). Decisão pura, relógio fixo, sem banco e sem rede.
import test from 'node:test';
import assert from 'node:assert/strict';
import { vigiar, feriadosBR, normErro, LIMITES_PADRAO, reportDiario } from '../../supabase/functions/flow-observa/decisao.mjs';

// terça 08/12/2026, 11h05 em Brasília (14h05 UTC)
const AGORA = Date.parse('2026-12-08T14:05:00Z');
const MIN = (m, base = AGORA) => new Date(base - m * 60000).toISOString(); // m minutos antes
const ORGS = [{ id: 'o-piloto', nome: 'Restaurante Demo' }, { id: 'o-b', nome: 'Restaurante B' }];
const base = (extra = {}) => ({ agora: AGORA, orgs: ORGS, erros: [], ia: [], usoHoje: [{ org_id: 'o-piloto', criado_em: MIN(30) }], destaque: 'o-piloto', limites: LIMITES_PADRAO, recentes: [], ...extra });
const tipos = (r) => r.alertas.map((a) => a.tipo).sort();
const erro = (org, usuario, msg, m = 10, origem = null) => ({ org_id: org, usuario, msg, origem, criado_em: MIN(m) });

test('contador "(N vezes)" vira N ocorrências do mesmo erro', () => {
  assert.deepEqual(normErro('Salvar na nuvem falhou (gravar): TypeError: Load failed (4 vezes)'), { chave: 'Salvar na nuvem falhou (gravar): TypeError: Load failed', n: 4 });
  assert.deepEqual(normErro('x is undefined'), { chave: 'x is undefined', n: 1 });
  // o report soma as ocorrências e não separa o mesmo erro em dois tipos
  const ontem = '2026-12-07T15:00:00Z';
  const r = reportDiario({ agora: AGORA, orgs: ORGS, uso: [{ org_id: 'o-b', user_id: 'u', acao: 'abrir', criado_em: ontem }],
    erros: [{ org_id: 'o-b', usuario: 'a', msg: 'Falhou X', criado_em: ontem }, { org_id: 'o-b', usuario: 'a', msg: 'Falhou X (4 vezes)', criado_em: ontem }] });
  assert.match(r.texto, /5 erros \(1 tipo\)\. Top: 1\) "Falhou X" ×5, 1 usuário/);
});

test('mesmo erro em 3 usuários na última hora dispara; em 2 não', () => {
  const tres = [erro('o-b', 'a', 'TypeError: y'), erro('o-b', 'b', 'TypeError: y (2 vezes)'), erro('o-piloto', 'c', 'TypeError: y')];
  const r = vigiar(base({ erros: tres }));
  assert.deepEqual(tipos(r), ['erro_usuarios']);
  assert.match(r.alertas[0].texto, /3 usuários/);
  assert.match(r.alertas[0].texto, /TypeError: y/);
  assert.equal(r.alertas[0].org_id, null); // em 2 restaurantes: alerta da carteira
  assert.deepEqual(tipos(vigiar(base({ erros: tres.slice(0, 2) }))), []);
  // fora da janela de 1 h não conta
  assert.deepEqual(tipos(vigiar(base({ erros: [erro('o-b', 'a', 'z', 10), erro('o-b', 'b', 'z', 20), erro('o-b', 'c', 'z', 61)] }))), []);
});

test('20 erros num restaurante em 1 h dispara; 19 não', () => {
  const r = vigiar(base({ erros: [erro('o-b', 'a', 'falha A (19 vezes)'), erro('o-b', 'a', 'falha B')] }));
  assert.deepEqual(tipos(r), ['erro_volume']);
  assert.equal(r.alertas[0].org_id, 'o-b');
  assert.match(r.alertas[0].texto, /Restaurante B: 20 erros/);
  assert.deepEqual(tipos(vigiar(base({ erros: [erro('o-b', 'a', 'falha A (19 vezes)')] }))), []);
});

test('gravação falhando 3 vezes numa organização dispara; 2 não; e não conta como erro comum', () => {
  const s = (msg, u = 'a') => erro('o-b', u, msg, 10, 'salvar');
  const r = vigiar(base({ erros: [s('Salvar na nuvem falhou (gravar): Load failed (2 vezes)'), s('Salvar na nuvem falhou (reler): x', 'b'), s('Salvar…', 'c')] }));
  assert.deepEqual(tipos(r), ['salvar_falha']); // 3 usuários com origem salvar não viram erro_usuarios
  assert.match(r.alertas[0].texto, /Restaurante B: gravação falhando/);
  assert.deepEqual(tipos(vigiar(base({ erros: [s('Salvar na nuvem falhou (gravar): Load failed (2 vezes)')] }))), []);
});

test('cliente em destaque sem uso até 11h: dispara em dia útil, não antes das 11h, nem no fim de semana ou feriado', () => {
  const semUso = { usoHoje: [] };
  const r = vigiar(base(semUso));
  assert.deepEqual(tipos(r), ['destaque_sem_uso']);
  assert.match(r.alertas[0].texto, /Restaurante Demo: nenhum uso hoje até as 11h/);
  assert.deepEqual(tipos(vigiar(base({ ...semUso, agora: Date.parse('2026-12-08T13:59:00Z') }))), []); // 10h59
  assert.deepEqual(tipos(vigiar(base({ ...semUso, agora: Date.parse('2026-12-12T14:05:00Z') }))), []); // sábado
  assert.deepEqual(tipos(vigiar(base({ ...semUso, agora: Date.parse('2026-12-13T14:05:00Z') }))), []); // domingo
  assert.deepEqual(tipos(vigiar(base({ ...semUso, agora: Date.parse('2026-12-25T14:05:00Z') }))), []); // Natal (sexta)
  // uso de ontem não conta como uso de hoje
  assert.deepEqual(tipos(vigiar(base({ usoHoje: [{ org_id: 'o-piloto', criado_em: '2026-12-08T02:59:00Z' }] }))), ['destaque_sem_uso']);
  assert.deepEqual(tipos(vigiar(base({ destaque: null, usoHoje: [] }))), []);
});

test('feriados nacionais, inclusive os móveis', () => {
  const f = feriadosBR(2026);
  for (const d of ['2026-01-01', '2026-02-16', '2026-02-17', '2026-04-03', '2026-04-21', '2026-05-01', '2026-06-04', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-15', '2026-11-20', '2026-12-25']) assert.ok(f.has(d), d);
  assert.ok(!f.has('2026-12-08'));
});

test('leitura de nota pela IA falhando 3 vezes seguidas dispara; com sucesso no meio não', () => {
  const ia = (ok, m, modo = 'nota', org = 'o-b') => ({ org_id: org, modo, ok, criado_em: MIN(m) });
  const r = vigiar(base({ ia: [ia(false, 5), ia(false, 10), ia(false, 15), ia(true, 20)] }));
  assert.deepEqual(tipos(r), ['ia_falha_seq']);
  assert.match(r.alertas[0].texto, /Restaurante B: leitura de nota pela IA falhou 3 vezes seguidas/);
  assert.deepEqual(tipos(vigiar(base({ ia: [ia(false, 5), ia(true, 10), ia(false, 15), ia(false, 20)] }))), []);
  assert.deepEqual(tipos(vigiar(base({ ia: [ia(false, 5, 'orientacao'), ia(false, 10, 'orientacao'), ia(false, 15, 'orientacao')] }))), []);
});

test('silêncio de 2 h: o mesmo alerta não repete, outro sai', () => {
  const erros = [erro('o-b', 'a', 'falha A (20 vezes)')];
  const primeiro = vigiar(base({ erros }));
  const chave = primeiro.alertas[0].chave;
  const cedo = vigiar(base({ erros, recentes: [{ chave, criado_em: MIN(60) }] }));
  assert.deepEqual(tipos(cedo), []);
  assert.deepEqual(cedo.silenciados, [chave]);
  assert.deepEqual(tipos(vigiar(base({ erros, recentes: [{ chave, criado_em: MIN(121) }] }))), ['erro_volume']);
  // outro problema no mesmo período sai normalmente
  assert.deepEqual(tipos(vigiar(base({ erros, usoHoje: [], recentes: [{ chave, criado_em: MIN(60) }] }))), ['destaque_sem_uso']);
});

test('limites vêm da tabela: mudar o valor muda o resultado; desligado não alerta', () => {
  const dois = [erro('o-b', 'a', 'TypeError: y'), erro('o-b', 'b', 'TypeError: y')];
  const lim = { ...LIMITES_PADRAO, erro_usuarios: { ...LIMITES_PADRAO.erro_usuarios, valor: 2 } };
  assert.deepEqual(tipos(vigiar(base({ erros: dois, limites: lim }))), ['erro_usuarios']);
  const off = { ...LIMITES_PADRAO, destaque_sem_uso: { ...LIMITES_PADRAO.destaque_sem_uso, ativo: false } };
  assert.deepEqual(tipos(vigiar(base({ usoHoje: [], limites: off }))), []);
  // tabela vazia ou parcial: vale o padrão
  assert.deepEqual(tipos(vigiar(base({ usoHoje: [], limites: {} }))), ['destaque_sem_uso']);
});

test('cada alerta tem tipo, organização, chave e texto assinado', () => {
  const r = vigiar(base({ usoHoje: [], erros: [erro('o-b', 'a', 'falha A (20 vezes)')] }));
  for (const a of r.alertas) {
    assert.ok(a.tipo && a.chave && a.texto);
    assert.ok('org_id' in a);
    assert.match(a.texto, /^🚨 \*Flow Observa · urgente\*/);
    assert.match(a.texto, /— 🤖 \*Flow Observa\* · mensagem automática/);
  }
});

test('cliente em destaque sem uso sai uma vez por dia, não a cada 2 h', () => {
  const r = vigiar(base({ usoHoje: [] }));
  const chave = r.alertas[0].chave;
  // 3 h depois, no mesmo dia: silenciado
  assert.deepEqual(tipos(vigiar(base({ usoHoje: [], agora: AGORA + 3 * 3600000, recentes: [{ chave, criado_em: MIN(0) }] }))), []);
  // no dia útil seguinte: sai de novo (chave do dia é outra)
  assert.deepEqual(tipos(vigiar(base({ usoHoje: [], agora: AGORA + 86400000, recentes: [{ chave, criado_em: MIN(0) }] }))), ['destaque_sem_uso']);
});

test('gravação interrompida em segundo plano (salvar-fundo) não dispara alerta nem conta como erro do dia', () => {
  const msg = 'Gravação interrompida com o app em segundo plano; salvou ao voltar (5 vezes)';
  const muitos = Array.from({ length: 6 }, (_, i) => erro('o-b', 'u' + i, msg, 10, 'salvar-fundo'));
  assert.deepEqual(tipos(vigiar(base({ erros: muitos }))), [], 'nem erro_usuarios, nem erro_volume, nem salvar_falha');
  const ontem = '2026-12-07T15:00:00Z';
  const r = reportDiario({ agora: AGORA, orgs: ORGS, uso: [{ org_id: 'o-b', user_id: 'u', acao: 'abrir', criado_em: ontem }],
    erros: [{ org_id: 'o-b', usuario: 'a', msg: 'Falhou X', origem: 'tela', criado_em: ontem },
            { org_id: 'o-b', usuario: 'a', msg, origem: 'salvar-fundo', criado_em: ontem },
            { org_id: 'o-piloto', usuario: 'b', msg: 'Gravação interrompida com o app em segundo plano; salvou ao voltar', origem: 'salvar-fundo', criado_em: ontem }] });
  assert.match(r.texto, /⚠️ 1 erro \(1 tipo\)\. Top: 1\) "Falhou X" ×1/);
  assert.match(r.texto, /🌙 6 gravações interrompidas com o app em segundo plano, todas salvas ao voltar \(2 restaurantes\)/);
  assert.equal(r.numeros.erros, 1);
  assert.equal(r.numeros.gravacoes_fundo, 6);
  // sem nenhuma, a linha não aparece
  assert.doesNotMatch(reportDiario({ agora: AGORA, orgs: ORGS, uso: [], erros: [], ia: [] }).texto, /🌙/);
});
