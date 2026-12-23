// ============================================================================
// nfe-sync · saúde da NF-e por CNPJ · decisão pura (#435)
// ----------------------------------------------------------------------------
// Sem banco, sem rede, sem Deno: entra o estado de uma integração (linha de nfe_integracoes) e sai o sinal
// (verde, amarelo, vermelho ou desligado) com o motivo. A Edge Function (index.ts, ação 'saude') é só o adaptador que lê o banco e chama daqui;
// os testes (tools/testes/nfe-saude.test.mjs) chamam com dados à mão, no mesmo molde da flow-observa/decisao.mjs.
//
// Régua (issue #435):
//   verde: consultou nas últimas 2 h, sem erro;
//   amarelo: cStat 656, ou nota aguardando XML há mais de 24 h;
//   vermelho: erro de certificado ou SSL, cStat inesperado, ou nenhuma consulta há 3 h.
//   desligado (cinza, decisão do dono em 23/12): integração com ativo=false. Estado neutro, fora do aviso.
// Sem emoji na interface (regra do dono): o sinal é só o nome do estado; a tela desenha o ícone.
// Três lacunas que a issue não cobre, decididas aqui (e dizem no PR):
//   · consulta entre 2 h e 3 h atrás, ou erro genérico (rede, tempo esgotado) → amarelo, nunca verde;
//   · certificado vencido e nunca consultou → vermelho (integração desligada é "desligado", não vermelho);
//   · nota aguardando XML só conta se ainda dá para receber a ciência: recusa definitiva (575/596) e emissão com
//     mais de 11 dias ficam de fora, senão o amarelo nunca sairia (a fila da ciência já ignora as mesmas notas).
// ============================================================================

export const LIMITES = { verdeMin: 120, vermelhoMin: 180, xmlHoras: 24, prazoCienciaDias: 10 };
export const SINAIS = ["verde", "amarelo", "vermelho", "desligado"];
const PESO = { verde: 0, amarelo: 1, vermelho: 2 };
const NOME = { verde: "VERDE", amarelo: "AMARELO", vermelho: "VERMELHO", desligado: "DESLIGADO" };
export const ASSINATURA = "— Flow · mensagem automática · responder não aciona nada";

// cStat que a nfe-sync espera: 138 (achou documento) e 137 (nada novo). 656 = Sefaz pediu espera de 1 h (amarelo).
const CSTAT_OK = ["137", "138"];
const CIENCIA_DEFINITIVO = /^(575|596)/;
// erro de certificado ou de canal seguro (mTLS): certificado sem a cadeia (CA), vencido, senha/arquivo errado
const ERRO_CERT = /cert|ssl|tls|handshake|unknownissuer|unknown ca|self.?signed|unable to verify|pfx|pem\b|bad decrypt|invalid peer|untrusted|key values mismatch|\bca\b/i;

const DIA = 86400000, MIN = 60000;
const FUSO_MIN = -180; // America/Sao_Paulo: UTC−3 o ano todo

const curto = (s, max = 160) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > max ? s.slice(0, max - 1) + "…" : s; };
const dh = (ms) => { const d = new Date(ms + FUSO_MIN * MIN); const p = (n) => String(n).padStart(2, "0"); return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`; };
const dBR = (iso) => { const p = String(iso || "").slice(0, 10).split("-"); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : "—"; };
const horas = (min) => (min < 120 ? `${Math.round(min)} min` : `${Math.floor(min / 60)} h`);
export const fmtCnpj = (c) => String(c || "").replace(/\D/g, "").replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");

/** Notas ainda sem XML (status 'resumo') há mais de 24 h e que ainda podem receber a ciência. `notas`: {recebido_em, dh_emi, ciencia_cstat}. */
export function contarAguardandoXml(notas, agora) {
  const corteRecebida = agora - LIMITES.xmlHoras * 3600000, corteEmissao = agora - (LIMITES.prazoCienciaDias + 1) * DIA;
  return (notas || []).filter((n) => {
    if (CIENCIA_DEFINITIVO.test(String(n.ciencia_cstat || ""))) return false;
    if (n.dh_emi && Date.parse(n.dh_emi) < corteEmissao) return false;
    const r = Date.parse(n.recebido_em);
    return r > 0 && r < corteRecebida;
  }).length;
}

/**
 * Sinal de uma integração.
 * `i`: {ativo, ultimo_sync, ultimo_erro, cert_validade, log:[{cStat,xMotivo,em}]} (log[0] = a rodada mais recente).
 * `ctx`: {agora (ms), aguardandoXml (número de notas, de contarAguardandoXml)}.
 * Devolve {sinal, motivo, motivos:[{sinal,texto}], cstat, minutos (desde a última consulta, ou null)}.
 */
export function classificar(i, { agora, aguardandoXml = 0 }) {
  const motivos = [];
  const add = (sinal, texto) => motivos.push({ sinal, texto });
  const ult = i.ultimo_sync ? Date.parse(i.ultimo_sync) : NaN;
  const minutos = isFinite(ult) ? Math.max(0, (agora - ult) / MIN) : null;
  const log0 = Array.isArray(i.log) && i.log[0] ? i.log[0] : null;
  const cstat = log0 && log0.cStat ? String(log0.cStat) : "";
  const erro = String(i.ultimo_erro || "").trim();
  const hojeIso = new Date(agora + FUSO_MIN * MIN).toISOString().slice(0, 10);

  if (i.ativo === false) return { sinal: "desligado", motivo: "Integração desligada: não está consultando a Sefaz", motivos: [{ sinal: "desligado", texto: "Integração desligada: não está consultando a Sefaz" }], cstat, minutos: minutos === null ? null : Math.round(minutos) };
  if (i.cert_validade && String(i.cert_validade).slice(0, 10) < hojeIso) add("vermelho", `Certificado vencido em ${dBR(i.cert_validade)}`);
  if (erro && ERRO_CERT.test(erro)) add("vermelho", `Erro de certificado ou SSL: ${curto(erro)}`);
  else if (/^Sefaz\s+(\d+)/.test(erro) && !/^Sefaz\s+656\b/.test(erro)) add("vermelho", `A Sefaz devolveu um código inesperado: ${curto(erro)}`);
  else if (cstat && !CSTAT_OK.includes(cstat) && cstat !== "656") add("vermelho", `cStat inesperado da Sefaz: ${cstat}${log0.xMotivo ? " " + curto(log0.xMotivo, 80) : ""}`);
  if (minutos === null) add("vermelho", "Nunca consultou a Sefaz");
  else if (minutos >= LIMITES.vermelhoMin) add("vermelho", `Nenhuma consulta há ${horas(minutos)}`);

  if (cstat === "656") add("amarelo", "Sefaz pediu espera (cStat 656: consultas demais)");
  if (aguardandoXml > 0) add("amarelo", `${aguardandoXml} nota${aguardandoXml > 1 ? "s" : ""} aguardando o XML há mais de ${LIMITES.xmlHoras} h`);
  if (erro && !ERRO_CERT.test(erro) && !/^Sefaz\s+\d+/.test(erro)) add("amarelo", `Erro na última rodada: ${curto(erro)}`);
  if (minutos !== null && minutos >= LIMITES.verdeMin && minutos < LIMITES.vermelhoMin) add("amarelo", `Última consulta há ${horas(minutos)} (atrasada)`);

  motivos.sort((a, b) => PESO[b.sinal] - PESO[a.sinal]);
  const sinal = motivos.length ? motivos[0].sinal : "verde";
  const motivo = motivos.length ? motivos[0].texto : `Consultou há ${horas(minutos)}, sem erro`;
  return { sinal, motivo, motivos, cstat, minutos: minutos === null ? null : Math.round(minutos) };
}

/**
 * Quem avisar no WhatsApp. `linhas`: [{chave, sinal, org, rotulo, motivo, ultimo_sync}] (chave = org|cnpj);
 * `estados`: {chave: último sinal registrado}. Regra: avisa quando o CNPJ VIRA vermelho e quando SAI do vermelho; trocar
 * entre verde e amarelo, e entrar ou sair de "desligado", só registra, sem mensagem. Sinal igual ao registrado não faz nada (nada repete a cada rodada).
 * Sem estado registrado (primeira rodada): só avisa se já está vermelho.
 * Devolve {avisar:[{chave, de, para, linha}], registrar:[{chave, para}]}: `registrar` é só o que não pede mensagem;
 * o que pede mensagem só deve ser gravado depois que a mensagem saiu.
 */
export function decidirAvisos(linhas, estados) {
  const avisar = [], registrar = [];
  for (const l of linhas) {
    const de = estados ? estados[l.chave] : undefined, para = l.sinal;
    if (de === para) continue;
    const pede = para !== "desligado" && de !== "desligado" && (para === "vermelho" || de === "vermelho");
    if (pede) avisar.push({ chave: l.chave, de: de || null, para, linha: l });
    else registrar.push({ chave: l.chave, para });
  }
  return { avisar, registrar };
}

/** Texto único do WhatsApp para as mudanças da rodada (uma mensagem só, mesmo com vários CNPJs). Só texto, sem emoji. */
/** @param {any[]} avisos @param {{link?: string | null}} [opc] */
export function textoAviso(avisos, { link = null } = {}) {
  if (!avisos.length) return "";
  const lin = avisos.map((a) => {
    const l = a.linha, quem = `${l.org || "Cliente"}${l.rotulo ? " · " + l.rotulo : ""}`;
    const ult = l.ultimo_sync ? ` Última consulta: ${dh(Date.parse(l.ultimo_sync))}.` : "";
    return a.para === "vermelho"
      ? `VERMELHO: *${quem}*: ${l.motivo}.${ult}`
      : `VOLTOU AO NORMAL (${NOME[a.para]}): *${quem}*. ${l.motivo}.`;
  });
  const n = avisos.filter((a) => a.para === "vermelho").length;
  const cab = n ? `*Saúde da NF-e*: ${n} CNPJ${n > 1 ? "s" : ""} em VERMELHO` : "*Saúde da NF-e*: VOLTOU AO NORMAL";
  return [cab, "", ...lin, ...(link ? ["", link] : []), "", ASSINATURA].join("\n");
}

/** Resumo para o cabeçalho da tela: {verde, amarelo, vermelho}. */
export function resumo(linhas) {
  const r = { verde: 0, amarelo: 0, vermelho: 0, desligado: 0 };
  for (const l of linhas) r[l.sinal]++;
  return r;
}
