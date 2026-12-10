// ============================================================================
// flow-observa · decisão pura (#283, fatia 2 = #285)
// ----------------------------------------------------------------------------
// Sem banco, sem rede, sem Deno e sem Node: só entra dado e sai texto. A Edge Function (index.ts) é o
// adaptador que lê o banco e chama daqui; os testes (tools/testes/observa.test.mjs) chamam com dados à mão.
// Mesmo molde da "decisão pura" da função anexos-limpar.
//
// Régua de tendência = a do Painel Lidera › 📈 Uso (usoAgrega no index.html): usuários-dia ativos nos 30 dias
// até o fim do dia do report contra os 30 anteriores. Nenhum nos 30 dias = parado; queda > 50% = esfriando; nunca apareceu nos 60 dias = sem uso (só a contagem no report).
// Se a régua do painel mudar, esta muda junto.
// ============================================================================

export const ASSINATURA = "— 🤖 *Flow Observa* · mensagem automática · responder não aciona nada";
export const ACOES = {
  salvar_lancamento: ["lançamento", "lançamentos"],
  contagem: ["contagem", "contagens"],
  baixa_vendas: ["baixa por vendas", "baixas por vendas"],
  leitura_ia: ["nota lida pela IA", "notas lidas pela IA"],
};
const FUSO_MIN = -180; // America/Sao_Paulo: UTC−3 o ano todo (sem horário de verão desde 2019)
const DIA = 86400000;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const n = (x) => new Intl.NumberFormat("pt-BR").format(x);
const plural = (q, [um, varios]) => `${n(q)} ${q === 1 ? um : varios}`;
const corta = (s, max) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > max ? s.slice(0, max - 1) + "…" : s; };
// mensagem de erro longa: começo + fim. Os erros de gravação começam todos igual ("Salvar na nuvem falhou (gravar): …")
// e o que distingue um do outro fica no fim; cortar só o começo fazia tipos diferentes parecerem o mesmo.
const rotuloErro = (s, max = 60) => {
  s = String(s || "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const ini = 22;
  return s.slice(0, ini).trim() + "…" + s.slice(s.length - (max - ini - 1)).trim();
};

/** Janela do "dia anterior" no horário de Brasília, em ms UTC: [ini, fim). `agora` = Date ou ms. */
export function janelaOntem(agora) {
  const t = +new Date(agora), off = FUSO_MIN * 60000;
  const hojeLocal0 = Math.floor((t + off) / DIA) * DIA - off; // 00:00 de hoje em Brasília, em UTC
  return { ini: hojeLocal0 - DIA, fim: hojeLocal0 };
}
/** 'seg 07/12' do dia que começa em `ini` (ms UTC da meia-noite de Brasília). */
export function rotuloDia(ini) {
  const d = new Date(ini + FUSO_MIN * 60000); // desloca para ler os campos UTC como se fossem de Brasília
  return `${SEMANA[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
const diaLocal = (t) => Math.floor((t + FUSO_MIN * 60000) / DIA);

/** Tendência por organização, no fim da janela `fim`. Devolve {orgId: {tend, queda}} só para quem tem linha. */
export function tendencias(uso, fim) {
  const a30i = fim - 30 * DIA, p30i = fim - 60 * DIA, orgs = {};
  for (const l of uso || []) {
    const t = Date.parse(l && l.criado_em); if (!(t > 0) || !l.org_id || t >= fim || t < p30i) continue;
    const o = orgs[l.org_id] || (orgs[l.org_id] = { a: new Set(), p: new Set() });
    (t >= a30i ? o.a : o.p).add(l.user_id + "|" + diaLocal(t));
  }
  const out = {};
  for (const [id, o] of Object.entries(orgs)) {
    const a = o.a.size, p = o.p.size;
    out[id] = { tend: !a ? "parado" : !p ? "subindo" : a < p * 0.5 ? "esfriando" : a > p * 1.5 ? "subindo" : "estavel", queda: p ? Math.round((1 - a / p) * 100) : 0 };
  }
  return out;
}

/**
 * Report diário (texto para WhatsApp) do dia anterior a `agora`.
 * entrada: {
 *   agora,                       Date | ms
 *   orgs:   [{id, nome}]         carteira (sem demo, arquivada nem grupo)
 *   uso:    [{org_id, user_id, acao, criado_em}]   ao menos os 60 dias até o fim de ontem (para a tendência)
 *   erros:  [{org_id, usuario, msg, criado_em}]    de ontem (o que vier de fora da janela é ignorado)
 *   ia:     [{org_id, chamadas, ok, criado_em}]    de ontem
 *   destaque: orgId | null       cliente em destaque (configurado fora do código)
 *   link:   string | null        abre o painel
 * }
 * saída: { texto, linhas, periodo: {ini, fim} (ISO), numeros }
 */
export function reportDiario(e) {
  const { ini, fim } = janelaOntem(e.agora);
  const dentro = (x) => { const t = Date.parse(x && x.criado_em); return t >= ini && t < fim; };
  const orgs = Array.isArray(e.orgs) ? e.orgs : [];
  const nome = (id) => corta((orgs.find((o) => o.id === id) || {}).nome || "restaurante sem nome", 28);
  const naCarteira = new Set(orgs.map((o) => o.id));
  const uso = (e.uso || []).filter((l) => naCarteira.has(l.org_id));
  const usoOntem = uso.filter(dentro);
  const erros = (e.erros || []).filter(dentro);
  const ia = (e.ia || []).filter(dentro);

  const L = [`📊 *Flow Observa · ${rotuloDia(ini)}*`];

  // uso do dia
  const orgsAtivas = new Set(usoOntem.map((l) => l.org_id)), usuarios = new Set(usoOntem.map((l) => l.user_id));
  const telas = usoOntem.filter((l) => !l.acao || l.acao === "abrir").length;
  const acoes = {}; for (const l of usoOntem) if (ACOES[l.acao]) acoes[l.acao] = (acoes[l.acao] || 0) + 1;

  // tendência da carteira
  const tend = tendencias(uso, fim);
  const esfriando = orgs.filter((o) => tend[o.id] && tend[o.id].tend === "esfriando").sort((a, b) => tend[b.id].queda - tend[a.id].queda);
  const parados = orgs.filter((o) => tend[o.id] && tend[o.id].tend === "parado");
  // nunca apareceu no uso (60 dias): o painel conta como "sem uso" junto com os parados; aqui vai só a contagem
  const semUso = orgs.filter((o) => !tend[o.id]);
  const lista = (xs, f) => xs.slice(0, 4).map(f).join(", ") + (xs.length > 4 ? ` e mais ${xs.length - 4}` : "");

  // erros: agrupa pela mensagem
  const grupos = {};
  for (const r of erros) { const k = corta(r.msg, 300) || "(sem mensagem)"; const g = grupos[k] || (grupos[k] = { msg: k, n: 0, quem: new Set() }); g.n++; if (r.usuario) g.quem.add(r.usuario); }
  const top = Object.values(grupos).sort((a, b) => b.n - a.n || b.quem.size - a.quem.size).slice(0, 5);
  const linhaErros = erros.length
    ? `⚠️ ${plural(erros.length, ["erro", "erros"])} (${plural(Object.keys(grupos).length, ["tipo", "tipos"])}). Top: ` +
      top.map((g, i) => `${i + 1}) "${rotuloErro(g.msg)}" ×${g.n}, ${plural(g.quem.size, ["usuário", "usuários"])}`).join("; ")
    : "✅ Nenhum erro de tela.";

  const iaCham = ia.reduce((s, r) => s + (+r.chamadas || 1), 0), iaFalha = ia.filter((r) => r.ok === false).length;

  if (!usoOntem.length) {
    L.push("💤 Nenhum uso registrado no dia.");
    if (erros.length) L.push(linhaErros);
  } else {
    L.push(`👥 ${n(orgsAtivas.size)} de ${plural(orgs.length, ["restaurante", "restaurantes"])} usaram · ${plural(usuarios.size, ["usuário", "usuários"])} · ${plural(telas, ["tela aberta", "telas abertas"])}`);
    L.push(esfriando.length || parados.length || semUso.length
      ? [
          esfriando.length ? `📉 Esfriando: ${lista(esfriando, (o) => `${nome(o.id)} (−${tend[o.id].queda}%)`)}` : "",
          parados.length ? `⏸ Parados: ${lista(parados, (o) => nome(o.id))}` : "",
          semUso.length ? `💤 ${n(semUso.length)} sem nenhum uso registrado` : "",
        ].filter(Boolean).join(" · ")
      : "✅ Ninguém esfriando, parado ou sem uso.");
    const partes = Object.keys(ACOES).filter((k) => acoes[k]).map((k) => plural(acoes[k], ACOES[k]));
    L.push(`✍️ ${partes.length ? partes.join(" · ") : "Nenhuma ação-chave"}${iaCham ? ` · IA: ${plural(iaCham, ["chamada", "chamadas"])}${iaFalha ? `, ${n(iaFalha)} com falha` : ""}` : ""}`);
    L.push(linhaErros);
  }

  if (e.destaque) {
    const d = e.destaque, du = usoOntem.filter((l) => l.org_id === d), de = erros.filter((r) => r.org_id === d);
    const rotulo = naCarteira.has(d) ? nome(d) : "cliente em destaque";
    if (!du.length) L.push(`⭐ ${rotulo}: sem uso no dia${de.length ? ` · ${plural(de.length, ["erro", "erros"])}` : ""}.`);
    else {
      const da = {}; for (const l of du) if (ACOES[l.acao]) da[l.acao] = (da[l.acao] || 0) + 1;
      const pa = Object.keys(ACOES).filter((k) => da[k]).map((k) => plural(da[k], ACOES[k]));
      L.push(`⭐ ${rotulo}: ${plural(new Set(du.map((l) => l.user_id)).size, ["usuário", "usuários"])}${pa.length ? " · " + pa.join(" · ") : ""} · ${de.length ? plural(de.length, ["erro", "erros"]) : "sem erros"}${tend[d] ? ` · ${tend[d].tend === "estavel" ? "estável" : tend[d].tend}` : ""}`);
    }
  }
  if (e.link) L.push(`🔗 ${e.link}`);
  L.push(ASSINATURA);

  return {
    texto: L.join("\n"),
    linhas: L.length,
    periodo: { ini: new Date(ini).toISOString(), fim: new Date(fim).toISOString() },
    numeros: { orgs_ativas: orgsAtivas.size, usuarios: usuarios.size, telas, acoes, erros: erros.length, esfriando: esfriando.map((o) => o.id), parados: parados.map((o) => o.id), sem_uso: semUso.map((o) => o.id), ia_chamadas: iaCham },
  };
}

/**
 * O que a conferência (≈ 8h15, depois do envio das 7h30) faz com o report de ontem.
 * r = linha de observa_reports do diário de ontem, ou null se ele nem foi montado.
 * Entregue: nada. Não entregue: tenta de novo e, se ainda falhar, abre UM alerta (alerta_em marca que já abriu).
 */
export function planoConferir(r) {
  if (!r) return { montar: true, enviar: true, alertar: true };
  if (r.enviado_em) return { montar: false, enviar: false, alertar: false };
  return { montar: false, enviar: true, alertar: !r.alerta_em };
}

/**
 * Texto do alerta de "report não entregue", que sai por fora do n8n e do WhatsApp (issue no GitHub).
 * Não leva o texto do report (tem nome de cliente); só o dia, as tentativas e o motivo.
 */
export function alertaNaoEntregue({ ini, tentativas, status, erro }) {
  const dia = rotuloDia(ini);
  const motivo = status ? `HTTP ${status}` : "sem resposta";
  return {
    titulo: `Flow Observa: report de ${dia} não foi entregue`,
    corpo: [
      `O report diário de ${dia} não chegou ao WhatsApp depois de ${plural(tentativas || 0, ["tentativa", "tentativas"])}.`,
      "",
      `Última resposta do envio: ${motivo}${erro ? ` · ${corta(erro, 600)}` : ""}.`,
      "",
      "O que conferir:",
      "1. O fluxo \"Flow · Observa · envio\" no n8n-lidera está ativo e a execução de hoje deu erro?",
      "2. A instância de WhatsApp dos alertas do Flow está conectada? (os outros alertas param junto)",
      "3. O report está guardado em `observa_reports`; reenviar = chamar a flow-observa com `acao: report`.",
      "",
      "— 🤖 Flow Observa · alerta automático",
    ].join("\n"),
  };
}
