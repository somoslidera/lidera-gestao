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

/**
 * O app junta repetições do mesmo erro numa linha só e escreve o contador no fim da mensagem: "… (4 vezes)".
 * Devolve a mensagem sem o contador (para agrupar) e quantas ocorrências a linha representa.
 */
export function normErro(msg) {
  const s = String(msg || "").replace(/\s+/g, " ").trim();
  const m = /^(.*?)\s*\((\d+) vezes\)$/.exec(s);
  return m ? { chave: m[1], n: Math.max(1, parseInt(m[2], 10)) } : { chave: s, n: 1 };
}
const ORIGEM_FUNDO = "salvar-fundo"; // app_erros.origem da gravação cortada em segundo plano (src/js/nucleo/05-…, salvarFalhaDeFundo)
// app_erros.origem da medida diária do salvar parcial em modo sombra (#393, difMedir): é medida, não erro. Fica fora de tudo.
const ORIGEM_MEDIDA = "salvar-medida";
const semMedida = (xs) => (xs || []).filter((r) => r.origem !== ORIGEM_MEDIDA);
const ocorrencias = (xs) => (xs || []).reduce((t, r) => t + normErro(r.msg).n, 0);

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
 *   erros:  [{org_id, usuario, msg, origem, criado_em}]    de ontem (fora da janela é ignorado; origem salvar-fundo vai à parte)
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
  // 'salvar-fundo' (18/12/2026): gravação cortada pelo celular em segundo plano, que salvou ao voltar. Não é erro de
  // tela nem de gravação: fica fora da contagem e aparece numa linha própria (o tamanho do envio ajuda a ver o JSON crescer).
  const doDia = semMedida(e.erros).filter(dentro);
  const erros = doDia.filter((r) => r.origem !== ORIGEM_FUNDO), fundo = doDia.filter((r) => r.origem === ORIGEM_FUNDO);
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
  for (const r of erros) { const e = normErro(r.msg), k = corta(e.chave, 300) || "(sem mensagem)"; const g = grupos[k] || (grupos[k] = { msg: k, n: 0, quem: new Set() }); g.n += e.n; if (r.usuario) g.quem.add(r.usuario); }
  const nErros = ocorrencias(erros);
  const top = Object.values(grupos).sort((a, b) => b.n - a.n || b.quem.size - a.quem.size).slice(0, 5);
  const linhaErros = erros.length
    ? `⚠️ ${plural(nErros, ["erro", "erros"])} (${plural(Object.keys(grupos).length, ["tipo", "tipos"])}). Top: ` +
      top.map((g, i) => `${i + 1}) "${rotuloErro(g.msg)}" ×${g.n}, ${plural(g.quem.size, ["usuário", "usuários"])}`).join("; ")
    : "✅ Nenhum erro de tela.";
  const nFundo = ocorrencias(fundo);
  const linhaFundo = nFundo
    ? `🌙 ${plural(nFundo, ["gravação interrompida", "gravações interrompidas"])} com o app em segundo plano, todas salvas ao voltar (${plural(new Set(fundo.map((r) => r.org_id).filter(Boolean)).size, ["restaurante", "restaurantes"])})`
    : "";

  const iaCham = ia.reduce((s, r) => s + (+r.chamadas || 1), 0), iaFalha = ia.filter((r) => r.ok === false).length;

  if (!usoOntem.length) {
    L.push("💤 Nenhum uso registrado no dia.");
    if (erros.length) L.push(linhaErros);
    if (linhaFundo) L.push(linhaFundo);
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
    if (linhaFundo) L.push(linhaFundo);
  }

  if (e.destaque) {
    const d = e.destaque, du = usoOntem.filter((l) => l.org_id === d), de = erros.filter((r) => r.org_id === d);
    const rotulo = naCarteira.has(d) ? nome(d) : "cliente em destaque";
    if (!du.length) L.push(`⭐ ${rotulo}: sem uso no dia${de.length ? ` · ${plural(ocorrencias(de), ["erro", "erros"])}` : ""}.`);
    else {
      const da = {}; for (const l of du) if (ACOES[l.acao]) da[l.acao] = (da[l.acao] || 0) + 1;
      const pa = Object.keys(ACOES).filter((k) => da[k]).map((k) => plural(da[k], ACOES[k]));
      L.push(`⭐ ${rotulo}: ${plural(new Set(du.map((l) => l.user_id)).size, ["usuário", "usuários"])}${pa.length ? " · " + pa.join(" · ") : ""} · ${de.length ? plural(ocorrencias(de), ["erro", "erros"]) : "sem erros"}${tend[d] ? ` · ${tend[d].tend === "estavel" ? "estável" : tend[d].tend}` : ""}`);
    }
  }
  if (e.link) L.push(`🔗 ${e.link}`);
  L.push(ASSINATURA);

  return {
    texto: L.join("\n"),
    linhas: L.length,
    periodo: { ini: new Date(ini).toISOString(), fim: new Date(fim).toISOString() },
    numeros: { orgs_ativas: orgsAtivas.size, usuarios: usuarios.size, telas, acoes, erros: nErros, gravacoes_fundo: nFundo, esfriando: esfriando.map((o) => o.id), parados: parados.map((o) => o.id), sem_uso: semUso.map((o) => o.id), ia_chamadas: iaCham },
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

// ============================================================================
// Urgências (#287, fatia 4). Mesma regra: só entra dado e sai a lista de alertas.
// ============================================================================

/**
 * Limites padrão, um por tipo. A tabela observa_limites (mesmos nomes) sobrepõe estes valores sem deploy;
 * tipo ausente na tabela usa o padrão. valor = o gatilho; janela_min = quanto tempo para trás olhar;
 * silencio_min = o mesmo alerta (mesma chave) não repete antes disso; ativo = false desliga o tipo.
 */
export const LIMITES_PADRAO = {
  erro_usuarios:    { valor: 3,  janela_min: 60, silencio_min: 120, ativo: true }, // mesmo erro em N usuários
  erro_volume:      { valor: 20, janela_min: 60, silencio_min: 120, ativo: true }, // N erros num restaurante
  salvar_falha:     { valor: 3,  janela_min: 60, silencio_min: 120, ativo: true }, // N falhas de gravação numa organização
  destaque_sem_uso: { valor: 11, janela_min: 0,  silencio_min: 1440, ativo: true }, // sem uso até a hora N (dia útil); 1 vez por dia
  ia_falha_seq:     { valor: 3,  janela_min: 60, silencio_min: 120, ativo: true }, // N leituras de nota seguidas falhando
};
const URGENTE = "🚨 *Flow Observa · urgente*";

/** Páscoa (algoritmo de Meeus/Jones/Butcher), em ms UTC do dia. */
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(ano, mes - 1, dia);
}
/** Feriados nacionais (e Carnaval/Corpus Christi, em que o comércio para) como 'AAAA-MM-DD'. */
export function feriadosBR(ano) {
  const iso = (t) => new Date(t).toISOString().slice(0, 10), p = pascoa(ano);
  const fixos = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"].map((d) => `${ano}-${d}`);
  return new Set([...fixos, iso(p - 48 * DIA), iso(p - 47 * DIA), iso(p - 2 * DIA), iso(p + 60 * DIA)]);
}

/** Hash curto e estável (djb2) para a chave de deduplicação de um texto. */
const hash = (s) => { let h = 5381; for (const ch of String(s)) h = ((h << 5) + h + ch.codePointAt(0)) >>> 0; return h.toString(36); };

/**
 * Quais alertas sairiam agora.
 * entrada: {
 *   agora, orgs: [{id, nome}], destaque: orgId | null,
 *   erros:   [{org_id, usuario, msg, origem, criado_em}]   recentes (pelo menos a maior janela)
 *   ia:      [{org_id, modo, ok, criado_em}]                recentes
 *   usoHoje: [{org_id, criado_em}]                          uso desde 00:00 de hoje em Brasília (basta o do destaque)
 *   limites: {tipo: {valor, janela_min, silencio_min, ativo}} (parcial ou vazio = padrão)
 *   recentes: [{chave, criado_em}]                          alertas já registrados (para o silêncio)
 * }
 * saída: { alertas: [{tipo, org_id, chave, texto}], silenciados: [chave] }
 */
export function vigiar(e) {
  const agora = +new Date(e.agora);
  const lim = (t) => ({ ...LIMITES_PADRAO[t], ...((e.limites || {})[t] || {}) });
  const orgs = Array.isArray(e.orgs) ? e.orgs : [];
  const nome = (id) => corta((orgs.find((o) => o.id === id) || {}).nome || "restaurante sem nome", 28);
  const naJanela = (x, min) => { const t = Date.parse(x && x.criado_em); return t > agora - min * 60000 && t <= agora; };
  const quando = (min) => (min === 60 ? "na última hora" : `nos últimos ${min} min`);
  const candidatos = [];
  const add = (tipo, org_id, chave, linha) => candidatos.push({ tipo, org_id, chave: `${tipo}:${chave}`, texto: [URGENTE, linha, ASSINATURA].join("\n") });
  const erros = semMedida(e.erros);

  // 1. o mesmo erro em N usuários (a gravação tem regra própria, não entra aqui)
  let L = lim("erro_usuarios");
  if (L.ativo) {
    const g = {};
    for (const r of erros) {
      if (r.origem === "salvar" || r.origem === ORIGEM_FUNDO || !naJanela(r, L.janela_min)) continue;
      const k = normErro(r.msg).chave; const x = g[k] || (g[k] = { quem: new Set(), orgs: new Set(), n: 0 });
      if (r.usuario) x.quem.add(r.usuario); if (r.org_id) x.orgs.add(r.org_id); x.n += normErro(r.msg).n;
    }
    for (const [k, x] of Object.entries(g)) if (x.quem.size >= L.valor) {
      const um = x.orgs.size === 1 ? [...x.orgs][0] : null;
      add("erro_usuarios", um, hash(k), `Mesmo erro em ${n(x.quem.size)} usuários ${quando(L.janela_min)}${um ? ` · ${nome(um)}` : ` · ${plural(x.orgs.size, ["restaurante", "restaurantes"])}`}: "${rotuloErro(k)}" (×${n(x.n)})`);
    }
  }
  // 2. volume de erros num restaurante
  L = lim("erro_volume");
  if (L.ativo) {
    const por = {};
    for (const r of erros) if (r.origem !== "salvar" && r.origem !== ORIGEM_FUNDO && r.org_id && naJanela(r, L.janela_min)) por[r.org_id] = (por[r.org_id] || 0) + normErro(r.msg).n;
    for (const [org, q] of Object.entries(por)) if (q >= L.valor) add("erro_volume", org, org, `${nome(org)}: ${n(q)} erros ${quando(L.janela_min)}`);
  }
  // 3. gravação falhando repetida numa organização (o que o cliente digitou pode estar ficando só no aparelho)
  L = lim("salvar_falha");
  if (L.ativo) {
    const por = {};
    for (const r of erros) if (r.origem === "salvar" && r.org_id && naJanela(r, L.janela_min)) por[r.org_id] = (por[r.org_id] || 0) + normErro(r.msg).n;
    for (const [org, q] of Object.entries(por)) if (q >= L.valor) add("salvar_falha", org, org, `${nome(org)}: gravação falhando (${plural(q, ["falha", "falhas"])} ${quando(L.janela_min)}). O que estão digitando pode estar ficando só no aparelho.`);
  }
  // 4. cliente em destaque sem nenhum uso até a hora do limite, em dia útil
  L = lim("destaque_sem_uso");
  if (L.ativo && e.destaque) {
    const local = new Date(agora + FUSO_MIN * 60000), hora = local.getUTCHours(), dow = local.getUTCDay();
    const dia = local.toISOString().slice(0, 10), util = dow >= 1 && dow <= 5 && !feriadosBR(local.getUTCFullYear()).has(dia);
    const hoje0 = Math.floor((agora + FUSO_MIN * 60000) / DIA) * DIA - FUSO_MIN * 60000;
    const usou = (e.usoHoje || []).some((l) => l.org_id === e.destaque && Date.parse(l.criado_em) >= hoje0 && Date.parse(l.criado_em) <= agora);
    if (util && hora >= L.valor && !usou) add("destaque_sem_uso", e.destaque, `${e.destaque}:${dia}`, `${nome(e.destaque)}: nenhum uso hoje até as ${L.valor}h (dia útil).`);
  }
  // 5. leitura de nota pela IA falhando em sequência (as N mais recentes da janela, todas com falha)
  L = lim("ia_falha_seq");
  if (L.ativo) {
    const por = {};
    for (const r of e.ia || []) if (r.modo === "nota" && r.org_id && naJanela(r, L.janela_min)) (por[r.org_id] = por[r.org_id] || []).push(r);
    for (const [org, xs] of Object.entries(por)) {
      const ult = xs.sort((a, b) => Date.parse(b.criado_em) - Date.parse(a.criado_em)).slice(0, L.valor);
      if (ult.length >= L.valor && ult.every((r) => r.ok === false)) add("ia_falha_seq", org, org, `${nome(org)}: leitura de nota pela IA falhou ${n(L.valor)} vezes seguidas.`);
    }
  }

  // silêncio: a mesma chave registrada há menos de silencio_min não sai de novo
  const alertas = [], silenciados = [];
  for (const a of candidatos) {
    const s = lim(a.tipo).silencio_min;
    const ja = (e.recentes || []).some((r) => r.chave === a.chave && Date.parse(r.criado_em) > agora - s * 60000);
    (ja ? silenciados.push(a.chave) : alertas.push(a));
  }
  return { alertas, silenciados };
}
