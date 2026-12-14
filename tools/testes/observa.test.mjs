// Flow Observa: report diário da decisão pura (#285). Dados à mão, relógio fixo, sem banco e sem rede.
import test from 'node:test';
import assert from 'node:assert/strict';
import { reportDiario, janelaOntem, rotuloDia, tendencias, ASSINATURA, planoConferir, alertaNaoEntregue } from '../../supabase/functions/flow-observa/decisao.mjs';

// "agora" = terça 08/12/2026 às 7h30 em Brasília (10h30 UTC); o report é de segunda 07/12
const AGORA = Date.parse('2026-12-08T10:30:00Z');
const ONTEM = (h, m = 0) => new Date(Date.parse('2026-12-07T03:00:00Z') + (h * 60 + m) * 60000).toISOString(); // h:m de 07/12 em Brasília
const DIAS_ATRAS = (d, h = 12) => new Date(Date.parse('2026-12-07T03:00:00Z') - d * 86400000 + h * 3600000).toISOString();

const ORGS = [
  { id: 'o-piloto', nome: 'Restaurante Demo' },
  { id: 'o-b', nome: 'Restaurante B' },
  { id: 'o-c', nome: 'Restaurante C' },
  { id: 'o-d', nome: 'Restaurante D' },
];
// histórico: B usou muito há 31-59 dias e pouco agora (esfriando); C só há 40 dias (parado); piloto estável; D nunca
function historico() {
  const u = [];
  for (let d = 1; d <= 59; d++) {
    u.push({ org_id: 'o-piloto', user_id: 'u1', acao: 'abrir', criado_em: DIAS_ATRAS(d) });
    if (d > 30) for (const x of ['u2', 'u3', 'u4']) u.push({ org_id: 'o-b', user_id: x, acao: 'abrir', criado_em: DIAS_ATRAS(d) });
  }
  u.push({ org_id: 'o-b', user_id: 'u2', acao: 'abrir', criado_em: DIAS_ATRAS(3) });
  u.push({ org_id: 'o-c', user_id: 'u5', acao: 'abrir', criado_em: DIAS_ATRAS(40) });
  return u;
}
function diaNormal() {
  return [
    ...historico(),
    { org_id: 'o-piloto', user_id: 'u1', acao: 'abrir', criado_em: ONTEM(9) },
    { org_id: 'o-piloto', user_id: 'u6', acao: 'abrir', criado_em: ONTEM(9, 5) },
    { org_id: 'o-piloto', user_id: 'u1', acao: 'salvar_lancamento', criado_em: ONTEM(9, 10) },
    { org_id: 'o-piloto', user_id: 'u6', acao: 'contagem', criado_em: ONTEM(10) },
    { org_id: 'o-piloto', user_id: 'u6', acao: 'contagem', criado_em: ONTEM(23, 59) },
    { org_id: 'o-b', user_id: 'u2', acao: 'abrir', criado_em: ONTEM(15) },
    { org_id: 'fora-da-carteira', user_id: 'u9', acao: 'abrir', criado_em: ONTEM(15) },
    { org_id: 'o-piloto', user_id: 'u1', acao: 'abrir', criado_em: '2026-12-08T03:00:00Z' }, // 00:00 de hoje: fora
  ];
}
const ERROS = [
  ...Array.from({ length: 4 }, (_, i) => ({ org_id: 'o-piloto', usuario: 'a@x', msg: 'TypeError: x is undefined', criado_em: ONTEM(10, i) })),
  { org_id: 'o-b', usuario: 'b@x', msg: 'TypeError: x is undefined', criado_em: ONTEM(11) },
  { org_id: 'o-b', usuario: 'b@x', msg: 'Falha ao salvar', criado_em: ONTEM(12) },
  { org_id: 'o-b', usuario: 'b@x', msg: 'erro antigo', criado_em: DIAS_ATRAS(2) }, // fora da janela
];
const base = (extra = {}) => ({ agora: AGORA, orgs: ORGS, uso: diaNormal(), erros: ERROS, ia: [{ org_id: 'o-piloto', chamadas: 2, ok: true, criado_em: ONTEM(9) }, { org_id: 'o-piloto', chamadas: 1, ok: false, criado_em: ONTEM(9) }], destaque: 'o-piloto', link: 'https://flow.exemplo/painel', ...extra });

test('janela de ontem é o dia de Brasília inteiro, e o rótulo diz o dia', () => {
  const { ini, fim } = janelaOntem(AGORA);
  assert.equal(new Date(ini).toISOString(), '2026-12-07T03:00:00.000Z');
  assert.equal(new Date(fim).toISOString(), '2026-12-08T03:00:00.000Z');
  assert.equal(rotuloDia(ini), 'seg 07/12');
  // 00:30 em Brasília de terça ainda é terça: ontem = segunda
  assert.equal(new Date(janelaOntem(Date.parse('2026-12-08T03:30:00Z')).ini).toISOString(), '2026-12-07T03:00:00.000Z');
});

test('tendência segue a régua do painel 📈 Uso', () => {
  const t = tendencias(diaNormal(), janelaOntem(AGORA).fim);
  assert.equal(t['o-b'].tend, 'esfriando');
  assert.ok(t['o-b'].queda > 50);
  assert.equal(t['o-c'].tend, 'parado');
  assert.equal(t['o-piloto'].tend, 'estavel');
  assert.equal(t['o-d'], undefined);
});

test('dia normal: 5 a 8 linhas, com carteira, ações, top de erros, destaque, link e assinatura', () => {
  const r = reportDiario(base());
  const L = r.texto.split('\n');
  assert.ok(r.linhas >= 5 && r.linhas <= 8, `linhas = ${r.linhas}\n${r.texto}`);
  assert.equal(L[0], '📊 *Flow Observa · seg 07/12*');
  assert.match(r.texto, /2 de 4 restaurantes usaram · 3 usuários/);
  assert.match(r.texto, /📉 Esfriando: Restaurante B \(−\d+%\)/);
  assert.match(r.texto, /⏸ Parados: Restaurante C/);
  assert.match(r.texto, /1 lançamento · 2 contagens/);
  assert.match(r.texto, /IA: 3 chamadas, 1 com falha/);
  assert.match(r.texto, /6 erros \(2 tipos\)\. Top: 1\) "TypeError: x is undefined" ×5, 2 usuários; 2\) "Falha ao salvar" ×1, 1 usuário/);
  assert.match(r.texto, /⭐ Restaurante Demo: 2 usuários · 1 lançamento · 2 contagens · 4 erros · estável/);
  assert.equal(L.at(-2), '🔗 https://flow.exemplo/painel');
  assert.equal(L.at(-1), ASSINATURA);
  assert.equal(ASSINATURA, '— 🤖 *Flow Observa* · mensagem automática · responder não aciona nada');
  assert.doesNotMatch(r.texto, /fora-da-carteira|erro antigo/);
});

test('top de erros mostra no máximo 5 tipos', () => {
  const erros = Array.from({ length: 8 }, (_, i) => ({ org_id: 'o-b', usuario: 'b@x', msg: `erro ${i}`, criado_em: ONTEM(8) }));
  const r = reportDiario(base({ erros }));
  assert.match(r.texto, /8 erros \(8 tipos\)/);
  assert.match(r.texto, /5\) "erro \d"/);
  assert.doesNotMatch(r.texto, /6\) /);
});

test('dia sem dados: report curto e sem quebrar', () => {
  const r = reportDiario({ agora: AGORA, orgs: ORGS, uso: [], erros: [], ia: [] });
  assert.equal(r.texto, ['📊 *Flow Observa · seg 07/12*', '💤 Nenhum uso registrado no dia.', ASSINATURA].join('\n'));
  // sem nada mesmo (nem carteira, nem listas)
  const v = reportDiario({ agora: AGORA });
  assert.equal(v.linhas, 3);
  assert.equal(v.numeros.erros, 0);
});

test('dia sem uso mas com erro: o erro aparece', () => {
  const r = reportDiario({ agora: AGORA, orgs: ORGS, uso: [], erros: ERROS.slice(5, 6), ia: [] });
  assert.match(r.texto, /💤 Nenhum uso registrado no dia\.\n⚠️ 1 erro \(1 tipo\)/);
});

test('cliente em destaque presente, sem uso no dia, ausente da carteira e não configurado', () => {
  assert.match(reportDiario(base()).texto, /⭐ Restaurante Demo: 2 usuários/);
  assert.match(reportDiario(base({ destaque: 'o-d' })).texto, /⭐ Restaurante D: sem uso no dia\./);
  assert.match(reportDiario(base({ destaque: 'o-sumiu' })).texto, /⭐ cliente em destaque: sem uso no dia\./);
  const sem = reportDiario(base({ destaque: null }));
  assert.doesNotMatch(sem.texto, /⭐/);
  assert.ok(sem.linhas >= 5 && sem.linhas <= 8);
});

test('ninguém esfriando, parado ou sem uso vira uma linha de "tudo certo"', () => {
  const uso = diaNormal().filter((l) => l.org_id === 'o-piloto');
  assert.match(reportDiario(base({ uso, orgs: [ORGS[0]] })).texto, /✅ Ninguém esfriando, parado ou sem uso\./);
});

test('restaurante sem nenhum uso registrado entra na conta, como "sem uso" no painel', () => {
  // D nunca usou: o painel conta como "Parados ou sem uso"; o report diz quantos, sem listar nomes
  const r = reportDiario(base());
  assert.match(r.texto, /📉 Esfriando: Restaurante B \(−\d+%\) · ⏸ Parados: Restaurante C · 💤 1 sem nenhum uso registrado/);
  assert.deepEqual(r.numeros.sem_uso, ['o-d']);
  // só o piloto usou: os outros 3 nunca apareceram, e a linha não diz "tudo certo"
  const s = reportDiario(base({ uso: diaNormal().filter((l) => l.org_id === 'o-piloto') }));
  assert.match(s.texto, /💤 3 sem nenhum uso registrado/);
  assert.doesNotMatch(s.texto, /✅ Ninguém/);
});

test('erros com o mesmo começo continuam distinguíveis no top', () => {
  const pre = 'Salvar na nuvem falhou (gravar): ';
  const erros = [
    { org_id: 'o-b', usuario: 'b@x', msg: pre + 'TypeError: Load failed', criado_em: ONTEM(8) },
    { org_id: 'o-b', usuario: 'b@x', msg: pre + 'TypeError: Failed to fetch', criado_em: ONTEM(8) },
    { org_id: 'o-b', usuario: 'b@x', msg: pre + 'conflito sem fim depois de 5 tentativas, desistiu de gravar a versão', criado_em: ONTEM(8) },
  ];
  const r = reportDiario(base({ erros }));
  assert.match(r.texto, /Load failed/);
  assert.match(r.texto, /Failed to fetch/);
  assert.match(r.texto, /desistiu de gravar a versão"/); // mensagem longa: mostra o fim
  assert.match(r.texto, /"Salvar na nuvem falhou…/);    // e o começo, cortado
});

test('conferir: monta e envia se não há report, reenvia se não chegou, alerta uma vez só', () => {
  assert.deepEqual(planoConferir(null), { montar: true, enviar: true, alertar: true });
  assert.deepEqual(planoConferir({ enviado_em: '2026-12-08T10:30:05Z' }), { montar: false, enviar: false, alertar: false });
  assert.deepEqual(planoConferir({ enviado_em: null, alerta_em: null }), { montar: false, enviar: true, alertar: true });
  // já abriu o alerta hoje: tenta de novo, mas não abre outro
  assert.deepEqual(planoConferir({ enviado_em: null, alerta_em: '2026-12-08T11:15:00Z' }), { montar: false, enviar: true, alertar: false });
});

test('alerta de report não entregue: diz o dia, as tentativas e o motivo, sem o texto do report', () => {
  const ini = janelaOntem(AGORA).ini;
  const a = alertaNaoEntregue({ ini, tentativas: 2, status: 500, erro: 'Workflow could not be started' });
  assert.equal(a.titulo, 'Flow Observa: report de seg 07/12 não foi entregue');
  assert.match(a.corpo, /2 tentativas/);
  assert.match(a.corpo, /HTTP 500/);
  assert.match(a.corpo, /Workflow could not be started/);
  assert.match(a.corpo, /n8n-lidera/);
  const s = alertaNaoEntregue({ ini, tentativas: 1, status: 0, erro: null });
  assert.match(s.corpo, /1 tentativa\b/);
  assert.match(s.corpo, /sem resposta/);
  assert.ok(alertaNaoEntregue({ ini, tentativas: 1, status: 0, erro: 'x'.repeat(2000) }).corpo.length < 1500);
});
