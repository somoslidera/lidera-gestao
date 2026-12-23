// Saúde da NF-e por CNPJ (#435): decisão pura, relógio fixo, sem banco e sem rede.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classificar, contarAguardandoXml, decidirAvisos, textoAviso, resumo } from '../../supabase/functions/nfe-sync/saude.mjs';

// terça 08/12/2026, 11h00 em Brasília (14h00 UTC)
const AGORA = Date.parse('2026-12-08T14:00:00Z');
const MIN = (m) => new Date(AGORA - m * 60000).toISOString();
const integ = (extra = {}) => ({ ativo: true, ultimo_sync: MIN(20), ultimo_erro: null, cert_validade: '2027-06-01', log: [{ cStat: '137', xMotivo: 'Nenhum documento localizado' }], ...extra });
const c = (extra = {}, ctx = {}) => classificar(integ(extra), { agora: AGORA, ...ctx });

test('🟢 consultou há menos de 2 h, sem erro', () => {
  const r = c();
  assert.equal(r.sinal, 'verde');
  assert.equal(r.minutos, 20);
  assert.equal(c({ ultimo_sync: MIN(119) }).sinal, 'verde');
  assert.equal(c({ log: [{ cStat: '138' }] }).sinal, 'verde');
});

test('🟡 cStat 656, nota aguardando XML ou consulta entre 2 h e 3 h', () => {
  assert.equal(c({ log: [{ cStat: '656', xMotivo: 'Consumo indevido' }] }).sinal, 'amarelo');
  const x = c({}, { aguardandoXml: 2 });
  assert.equal(x.sinal, 'amarelo');
  assert.match(x.motivo, /2 notas aguardando o XML/);
  assert.equal(c({ ultimo_sync: MIN(121) }).sinal, 'amarelo');
  assert.equal(c({ ultimo_sync: MIN(179) }).sinal, 'amarelo');
  assert.equal(c({ ultimo_erro: 'fetch failed: timeout' }).sinal, 'amarelo');
});

test('🔴 erro de certificado ou SSL', () => {
  for (const e of ['error trying to connect: invalid peer certificate: UnknownIssuer', 'SSL handshake failed', 'unable to verify the first certificate', 'bad decrypt (pfx)']) {
    const r = c({ ultimo_erro: e });
    assert.equal(r.sinal, 'vermelho', e);
    assert.match(r.motivo, /certificado ou SSL/);
  }
  // erro de certificado vence 656 e notas aguardando
  assert.equal(c({ ultimo_erro: 'SSL error', log: [{ cStat: '656' }] }, { aguardandoXml: 3 }).sinal, 'vermelho');
});

test('🔴 cStat inesperado', () => {
  assert.equal(c({ log: [{ cStat: '999', xMotivo: 'Rejeição' }] }).sinal, 'vermelho');
  const r = c({ ultimo_erro: 'Sefaz 280: Certificado Transmissor inválido' });
  assert.equal(r.sinal, 'vermelho');
  // 656 dito como erro continua 🟡
  assert.equal(c({ ultimo_erro: 'Sefaz 656 Consumo Indevido', log: [{ cStat: '656' }] }).sinal, 'amarelo');
});

test('desligado: estado neutro, nunca vermelho (mesmo sem consulta há dias)', () => {
  const r = c({ ativo: false, ultimo_sync: MIN(5000) });
  assert.equal(r.sinal, 'desligado');
  assert.match(r.motivo, /desligada/);
  assert.equal(c({ ativo: false, ultimo_sync: null, log: [] }).sinal, 'desligado');
});

test('vermelho: nenhuma consulta há 3 h, nunca consultou, certificado vencido', () => {
  const r = c({ ultimo_sync: MIN(180) });
  assert.equal(r.sinal, 'vermelho');
  assert.match(r.motivo, /Nenhuma consulta há 3 h/);
  assert.equal(c({ ultimo_sync: null, log: [] }).sinal, 'vermelho');
  assert.match(c({ cert_validade: '2026-12-07' }).motivo, /vencido em 07\/12\/2026/);
  assert.equal(c({ cert_validade: '2026-12-08' }).sinal, 'verde'); // vence hoje ainda vale
});

test('o pior sinal vence e todos os motivos ficam na lista', () => {
  const r = c({ ultimo_sync: MIN(200), log: [{ cStat: '656' }] }, { aguardandoXml: 1 });
  assert.equal(r.sinal, 'vermelho');
  assert.deepEqual(r.motivos.map((m) => m.sinal), ['vermelho', 'amarelo', 'amarelo']);
});

test('contarAguardandoXml: só nota recebida há mais de 24 h e que ainda pode ter ciência', () => {
  const dh = (d) => new Date(AGORA - d * 86400000).toISOString();
  const notas = [
    { recebido_em: dh(0.5), dh_emi: dh(1) },                         // recente: não
    { recebido_em: dh(1.2), dh_emi: dh(2) },                         // sim
    { recebido_em: dh(3), dh_emi: dh(4), ciencia_cstat: '135 ok' },  // sim (ciência feita, XML não veio)
    { recebido_em: dh(3), dh_emi: dh(4), ciencia_cstat: '596 prazo' }, // recusa definitiva: não
    { recebido_em: dh(20), dh_emi: dh(15) },                         // emitida há mais de 11 dias: não
  ];
  assert.equal(contarAguardandoXml(notas, AGORA), 2);
  assert.equal(contarAguardandoXml([], AGORA), 0);
});

const L = (chave, sinal, extra = {}) => ({ chave, sinal, org: 'Restaurante Demo', rotulo: '', motivo: 'Nenhuma consulta há 4 h', ultimo_sync: MIN(240), ...extra });

test('aviso: sai ao virar 🔴 e ao sair do 🔴, uma vez só', () => {
  const r1 = decidirAvisos([L('a', 'vermelho')], { a: 'verde' });
  assert.equal(r1.avisar.length, 1);
  assert.equal(r1.avisar[0].de, 'verde');
  // próxima rodada, ainda 🔴 e já registrado: nada repete
  assert.deepEqual(decidirAvisos([L('a', 'vermelho')], { a: 'vermelho' }), { avisar: [], registrar: [] });
  // voltou
  const r2 = decidirAvisos([L('a', 'verde')], { a: 'vermelho' });
  assert.equal(r2.avisar.length, 1);
  assert.equal(r2.avisar[0].para, 'verde');
  // 🔴 → 🟡 também avisa (saiu do vermelho)
  assert.equal(decidirAvisos([L('a', 'amarelo')], { a: 'vermelho' }).avisar.length, 1);
});

test('aviso: entrar em desligado ou sair dele só registra, sem mensagem', () => {
  assert.deepEqual(decidirAvisos([L('a', 'desligado')], { a: 'vermelho' }), { avisar: [], registrar: [{ chave: 'a', para: 'desligado' }] });
  assert.deepEqual(decidirAvisos([L('a', 'desligado')], { a: 'verde' }).avisar, []);
  assert.deepEqual(decidirAvisos([L('a', 'verde')], { a: 'desligado' }), { avisar: [], registrar: [{ chave: 'a', para: 'verde' }] });
  assert.deepEqual(decidirAvisos([L('a', 'vermelho')], { a: 'desligado' }).avisar.length, 0);   // sair de desligado também só registra, mesmo que volte vermelho (decisão do dono)
});

test('aviso: verde<->amarelo só registra; primeira rodada só avisa se já está 🔴', () => {
  assert.deepEqual(decidirAvisos([L('a', 'amarelo')], { a: 'verde' }), { avisar: [], registrar: [{ chave: 'a', para: 'amarelo' }] });
  assert.deepEqual(decidirAvisos([L('a', 'verde')], {}).avisar, []);
  assert.deepEqual(decidirAvisos([L('a', 'verde')], {}).registrar, [{ chave: 'a', para: 'verde' }]);
  const p = decidirAvisos([L('a', 'vermelho'), L('b', 'verde')], {});
  assert.equal(p.avisar.length, 1);
  assert.equal(p.avisar[0].chave, 'a');
  assert.equal(p.avisar[0].de, null);
});

test('texto do WhatsApp: uma mensagem só, com o 2º CNPJ identificado', () => {
  const t = textoAviso([
    { chave: 'a', de: 'verde', para: 'vermelho', linha: L('a', 'vermelho', { rotulo: 'Delivery' }) },
    { chave: 'b', de: 'vermelho', para: 'verde', linha: L('b', 'verde', { org: 'Restaurante B', motivo: 'Consultou há 10 min, sem erro' }) },
  ]);
  assert.match(t, /1 CNPJ em VERMELHO/);
  assert.match(t, /VERMELHO: \*Restaurante Demo · Delivery\*: Nenhuma consulta há 4 h\. Última consulta: 08\/12 07:00/);
  assert.match(t, /VOLTOU AO NORMAL \(VERDE\): \*Restaurante B\*/);
  assert.doesNotMatch(t, /\p{Extended_Pictographic}/u);   // regra do dono: sem emoji, nem no WhatsApp
  assert.match(t, /mensagem automática/);
  assert.equal(textoAviso([]), '');
});

test('resumo conta por sinal', () => {
  assert.deepEqual(resumo([L('a', 'verde'), L('b', 'verde'), L('c', 'vermelho')]), { verde: 2, amarelo: 0, vermelho: 1, desligado: 0 });
});
