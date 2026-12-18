// @ts-nocheck
// ============================================================================
// flow-observa · Edge Function (Supabase / Deno) · spec #283 · fatias 2 (#285) e 3 (#286)
// ----------------------------------------------------------------------------
// Report diário do uso do Flow para o time interno. Esta função é só o adaptador: lê o banco com a chave de
// serviço, chama a decisão pura (decisao.mjs), entrega pelo webhook do n8n e registra se chegou.
// Ações (POST JSON):
//   {acao:'simular', agora?:'AAAA-MM-DDTHH:MM:SSZ'}  devolve o report do dia anterior a "agora", sem gravar nem enviar
//   {acao:'report'}    monta o report de ontem (ou reaproveita o guardado), guarda em observa_reports e envia;
//                      se já foi entregue, não envia de novo
//   {acao:'vigiar', agora?}  urgências (#287): devolve os alertas que sairiam agora, SEM gravar nem enviar
//                      (o envio real é a fatia 5, #288). Limites de observa_limites; silêncio por observa_alertas.
//   {acao:'conferir'}  ≈ 45 min depois do envio: se o report de ontem não chegou, tenta de novo e, se ainda falhar,
//                      abre UM alerta por fora do n8n e do WhatsApp (issue no GitHub)
// Auth: header x-cron = OBSERVA_CRON_SECRET. Não tem acesso por usuário.
// Ambiente: OBSERVA_CRON_SECRET (obrigatório), OBSERVA_DESTAQUE_ORG (id do cliente em destaque, opcional),
//           OBSERVA_LINK (link do painel no fim do report, opcional), OBSERVA_WEBHOOK_URL (envio pelo n8n),
//           OBSERVA_GITHUB_TOKEN e OBSERVA_GITHUB_REPO ("dono/repo", onde abre o alerta de não entregue).
// Agendamento: supabase/observa-envio.sql (pg_cron + pg_net, segredo no Vault).
// Deploy: supabase functions deploy flow-observa --remote=fvcbxorfstqqeewocxkf --use-api --no-verify-jwt
// ============================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { reportDiario, janelaOntem, planoConferir, alertaNaoEntregue, vigiar, LIMITES_PADRAO } from "./decisao.mjs";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("OBSERVA_CRON_SECRET") || "";
const DESTAQUE = Deno.env.get("OBSERVA_DESTAQUE_ORG") || null;
const LINK = Deno.env.get("OBSERVA_LINK") || null;
const WEBHOOK = Deno.env.get("OBSERVA_WEBHOOK_URL") || "";
const GH_TOKEN = Deno.env.get("OBSERVA_GITHUB_TOKEN") || "";
const GH_REPO = Deno.env.get("OBSERVA_GITHUB_REPO") || "";
const admin = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
const DIA = 86400000;
const PAGINA = 1000, MAX_LINHAS = 300000; // teto de segurança da leitura do uso (60 dias)
const COLS = "id, texto, periodo_ini, periodo_fim, numeros, enviado_em, envio_status, envio_erro, envio_tentativas, alerta_em, alerta_ref";

const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const curto = (s: unknown, max = 500) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Lê todas as linhas de uma consulta, de PAGINA em PAGINA, em ordem de id (estável entre páginas). */
async function todas(montar: (q: any) => any, tabela: string, colunas: string) {
  const out: any[] = [];
  for (let de = 0; de < MAX_LINHAS; de += PAGINA) {
    const { data, error } = await montar(admin.from(tabela).select(colunas)).order("id", { ascending: true }).range(de, de + PAGINA - 1);
    if (error) throw new Error(tabela + ": " + error.message);
    out.push(...(data || []));
    if (!data || data.length < PAGINA) return out;
  }
  throw new Error(tabela + ": passou de " + MAX_LINHAS + " linhas; a leitura precisa ser agregada no banco");
}

/** Carteira do painel: sem demo, arquivada nem grupo. */
async function carteira() {
  const { data: os, error } = await admin.from("organizacoes").select("id, nome, demo:dados->_demo, arq:dados->_arquivado, grupo:dados->_grupo");
  if (error) throw new Error("organizacoes: " + error.message);
  return (os || []).filter((o) => o.demo !== true && o.arq !== true && o.grupo !== true).map((o) => ({ id: o.id, nome: o.nome }));
}

/** Urgências: lê o recente e chama a decisão pura. Tabelas da #287 ausentes = limites padrão e sem silêncio. */
async function urgencias(agora: number) {
  const limites: Record<string, any> = {};
  const lr = await admin.from("observa_limites").select("tipo, valor, janela_min, silencio_min, ativo");
  if (!lr.error) for (const l of lr.data || []) limites[l.tipo] = l;
  const lim = (t: string) => ({ ...(LIMITES_PADRAO as any)[t], ...(limites[t] || {}) });
  const janelaMax = Math.max(...Object.keys(LIMITES_PADRAO).map((t) => +lim(t).janela_min || 0), 60);
  const silMax = Math.max(...Object.keys(LIMITES_PADRAO).map((t) => +lim(t).silencio_min || 0), 120);
  const desde = new Date(agora - janelaMax * 60000).toISOString(), ate = new Date(agora).toISOString();
  const hoje0 = new Date(janelaOntem(agora).fim).toISOString(); // 00:00 de hoje em Brasília
  const [orgs, erros, ia, usoHoje, rec] = await Promise.all([
    carteira(),
    todas((q) => q.gte("criado_em", desde).lte("criado_em", ate), "app_erros", "id, org_id, usuario, msg, origem, criado_em"),
    todas((q) => q.gte("criado_em", desde).lte("criado_em", ate), "ia_uso", "id, org_id, modo, ok, criado_em"),
    DESTAQUE ? admin.from("app_uso").select("org_id, criado_em").eq("org_id", DESTAQUE).gte("criado_em", hoje0).lte("criado_em", ate).limit(1) : Promise.resolve({ data: [] }),
    admin.from("observa_alertas").select("chave, criado_em").gte("criado_em", new Date(agora - silMax * 60000).toISOString()),
  ]);
  if ((usoHoje as any).error) throw new Error("app_uso: " + (usoHoje as any).error.message);
  const r = vigiar({ agora, orgs, erros, ia, usoHoje: (usoHoje as any).data || [], destaque: DESTAQUE, limites, recentes: rec.error ? [] : rec.data || [] });
  return { ...r, limites_da_tabela: !lr.error, silencio_da_tabela: !rec.error };
}

async function montar(agora: number) {
  const { ini, fim } = janelaOntem(agora);
  const desde = new Date(fim - 60 * DIA).toISOString(), ateIso = new Date(fim).toISOString(), iniIso = new Date(ini).toISOString();
  // carteira = a mesma do painel 📈 Uso (usoOrgsCarteira): sem demo, arquivada nem grupo
  const orgs = await carteira();
  const [uso, erros, ia] = await Promise.all([
    todas((q) => q.gte("criado_em", desde).lt("criado_em", ateIso), "app_uso", "id, org_id, user_id, acao, criado_em"),
    todas((q) => q.gte("criado_em", iniIso).lt("criado_em", ateIso), "app_erros", "id, org_id, usuario, msg, origem, criado_em"),
    todas((q) => q.gte("criado_em", iniIso).lt("criado_em", ateIso), "ia_uso", "id, org_id, chamadas, ok, criado_em"),
  ]);
  return reportDiario({ agora, orgs, uso, erros, ia, destaque: DESTAQUE, link: LINK });
}

/** O diário de ontem já guardado, ou null. */
async function reportDeOntem(agora: number) {
  const { ini } = janelaOntem(agora);
  const r = await admin.from("observa_reports").select(COLS).eq("tipo", "diario").is("org_id", null).eq("periodo_ini", new Date(ini).toISOString()).maybeSingle();
  if (r.error) throw new Error("observa_reports: " + r.error.message);
  return r.data;
}

/** Devolve o diário de ontem, montando e guardando se ainda não existe. */
async function garantirReport(agora: number) {
  const ja = await reportDeOntem(agora);
  if (ja) return { linha: ja, gravou: false };
  const r = await montar(agora);
  const ins = await admin.from("observa_reports").insert({ tipo: "diario", periodo_ini: r.periodo.ini, periodo_fim: r.periodo.fim, org_id: null, texto: r.texto, numeros: r.numeros }).select(COLS).single();
  if (ins.error) throw new Error("gravar report: " + ins.error.message);
  return { linha: ins.data, gravou: true };
}

/** Entrega pelo webhook do n8n. O fluxo responde quando o WhatsApp respondeu; erro no envio = HTTP de erro. */
async function enviar(texto: string) {
  if (!WEBHOOK) return { ok: false, status: 0, erro: "OBSERVA_WEBHOOK_URL não configurado" };
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 45000);
  try {
    const res = await fetch(WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }), signal: ctrl.signal });
    const corpo = await res.text().catch(() => "");
    return { ok: res.ok, status: res.status, erro: res.ok ? null : curto(corpo, 300) || "sem corpo" };
  } catch (e) {
    return { ok: false, status: 0, erro: curto((e as Error)?.message || e, 300) };
  } finally { clearTimeout(t); }
}

/** Registra a tentativa na linha do report. Só marca enviado_em quando chegou. */
async function registrarEnvio(linha: any, res: { ok: boolean; status: number; erro: string | null }) {
  const upd: Record<string, unknown> = { envio_status: res.status, envio_erro: res.erro, envio_tentativas: (linha.envio_tentativas || 0) + 1 };
  if (res.ok) upd.enviado_em = new Date().toISOString();
  const u = await admin.from("observa_reports").update(upd).eq("id", linha.id).select(COLS).single();
  if (u.error) throw new Error("registrar envio: " + u.error.message);
  return u.data;
}

/** Alerta por fora do n8n e do WhatsApp: uma issue no GitHub. Marca alerta_em para não abrir outra. */
async function alertar(linha: any) {
  if (!GH_TOKEN || !GH_REPO) return { ok: false, erro: "OBSERVA_GITHUB_TOKEN ou OBSERVA_GITHUB_REPO não configurado" };
  const a = alertaNaoEntregue({ ini: Date.parse(linha.periodo_ini), tentativas: linha.envio_tentativas, status: linha.envio_status, erro: linha.envio_erro });
  const res = await fetch(`https://api.github.com/repos/${GH_REPO}/issues`, {
    method: "POST",
    headers: { Authorization: `Bearer ${GH_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "flow-observa" },
    body: JSON.stringify({ title: a.titulo, body: a.corpo }),
  }).catch((e) => ({ ok: false, status: 0, json: async () => ({ message: String(e) }) } as any));
  const j = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, erro: `GitHub HTTP ${res.status}: ${curto(j.message, 200)}` };
  const u = await admin.from("observa_reports").update({ alerta_em: new Date().toISOString(), alerta_ref: curto(j.html_url, 300) }).eq("id", linha.id);
  if (u.error) throw new Error("registrar alerta: " + u.error.message);
  return { ok: true, url: j.html_url };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  if (!CRON_SECRET || req.headers.get("x-cron") !== CRON_SECRET) return json({ erro: "não autorizado" }, 401);
  let body: { acao?: string; agora?: string } = {}; try { body = await req.json(); } catch (_) { /* vazio */ }
  try {
    if (body.acao === "simular") {
      const t = body.agora ? Date.parse(body.agora) : Date.now();
      if (!(t > 0)) return json({ erro: "agora inválido" }, 400);
      const r = await montar(t);
      return json({ ok: true, acao: "simular", gravou: false, enviou: false, ...r });
    }
    if (body.acao === "vigiar") {
      const t = body.agora ? Date.parse(body.agora) : Date.now();
      if (!(t > 0)) return json({ erro: "agora inválido" }, 400);
      const r = await urgencias(t);
      return json({ ok: true, acao: "vigiar", simulado: true, gravou: false, enviou: false, ...r });
    }
    if (body.acao === "report") {
      const { linha, gravou } = await garantirReport(Date.now());
      if (linha.enviado_em) return json({ ok: true, acao: "report", gravou, enviou: false, ja_entregue: true, id: linha.id, enviado_em: linha.enviado_em });
      const res = await enviar(linha.texto);
      const l2 = await registrarEnvio(linha, res);
      return json({ ok: res.ok, acao: "report", gravou, enviou: res.ok, id: l2.id, envio: { status: res.status, erro: res.erro, tentativas: l2.envio_tentativas } }, res.ok ? 200 : 502);
    }
    if (body.acao === "conferir") {
      const agora = Date.now();
      const plano = planoConferir(await reportDeOntem(agora));
      if (!plano.enviar) return json({ ok: true, acao: "conferir", entregue: true });
      const { linha } = await garantirReport(agora);
      const res = await enviar(linha.texto);
      const l2 = await registrarEnvio(linha, res);
      if (res.ok) return json({ ok: true, acao: "conferir", entregue: true, reenviou: true, tentativas: l2.envio_tentativas });
      const alerta = plano.alertar ? await alertar(l2) : { ok: false, erro: "alerta já aberto" };
      return json({ ok: false, acao: "conferir", entregue: false, envio: { status: res.status, erro: res.erro }, alerta }, 502);
    }
    return json({ erro: "acao deve ser 'simular', 'report', 'conferir' ou 'vigiar'" }, 400);
  } catch (e) {
    return json({ ok: false, erro: String((e as Error)?.message || e) }, 500);
  }
});
