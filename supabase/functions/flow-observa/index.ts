// @ts-nocheck
// ============================================================================
// flow-observa · Edge Function (Supabase / Deno) · 08/12/2026 · spec #283, fatia 2 (#285)
// ----------------------------------------------------------------------------
// Report diário do uso do Flow para o time interno. Esta função é só o adaptador: lê o banco com a chave de
// serviço e chama a decisão pura (decisao.mjs), que monta o texto. Não envia nada: o envio pelo WhatsApp é a #286.
// Ações (POST JSON):
//   {acao:'simular', agora?:'AAAA-MM-DDTHH:MM:SSZ'}  devolve o report do dia anterior a "agora", sem gravar
//   {acao:'report'}                                  monta o report de ontem e guarda em observa_reports
//                                                    (se o de ontem já existe, devolve o guardado e não grava de novo)
// Auth: header x-cron = OBSERVA_CRON_SECRET. Não tem acesso por usuário.
// Ambiente: OBSERVA_CRON_SECRET (obrigatório), OBSERVA_DESTAQUE_ORG (id do cliente em destaque, opcional),
//           OBSERVA_LINK (link do painel no fim do report, opcional).
// Deploy (depois do merge, na #286): supabase functions deploy flow-observa --project-ref fvcbxorfstqqeewocxkf --use-api --no-verify-jwt
// ============================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { reportDiario, janelaOntem } from "./decisao.mjs";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("OBSERVA_CRON_SECRET") || "";
const DESTAQUE = Deno.env.get("OBSERVA_DESTAQUE_ORG") || null;
const LINK = Deno.env.get("OBSERVA_LINK") || null;
const admin = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
const DIA = 86400000;
const PAGINA = 1000, MAX_LINHAS = 300000; // teto de segurança da leitura do uso (60 dias)

const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });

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

async function montar(agora: number) {
  const { ini, fim } = janelaOntem(agora);
  const desde = new Date(fim - 60 * DIA).toISOString(), ateIso = new Date(fim).toISOString(), iniIso = new Date(ini).toISOString();
  const { data: os, error } = await admin.from("organizacoes").select("id, nome, demo:dados->_demo, arq:dados->_arquivado, grupo:dados->_grupo");
  if (error) throw new Error("organizacoes: " + error.message);
  // carteira = a mesma do painel 📈 Uso (usoOrgsCarteira): sem demo, arquivada nem grupo
  const orgs = (os || []).filter((o) => o.demo !== true && o.arq !== true && o.grupo !== true).map((o) => ({ id: o.id, nome: o.nome }));
  const [uso, erros, ia] = await Promise.all([
    todas((q) => q.gte("criado_em", desde).lt("criado_em", ateIso), "app_uso", "id, org_id, user_id, acao, criado_em"),
    todas((q) => q.gte("criado_em", iniIso).lt("criado_em", ateIso), "app_erros", "id, org_id, usuario, msg, criado_em"),
    todas((q) => q.gte("criado_em", iniIso).lt("criado_em", ateIso), "ia_uso", "id, org_id, chamadas, ok, criado_em"),
  ]);
  return reportDiario({ agora, orgs, uso, erros, ia, destaque: DESTAQUE, link: LINK });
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
      return json({ ok: true, acao: "simular", gravou: false, ...r });
    }
    if (body.acao === "report") {
      const agora = Date.now(), { ini } = janelaOntem(agora);
      const ja = await admin.from("observa_reports").select("id, texto, periodo_ini, periodo_fim, numeros").eq("tipo", "diario").is("org_id", null).eq("periodo_ini", new Date(ini).toISOString()).maybeSingle();
      if (ja.error) throw new Error("observa_reports: " + ja.error.message);
      if (ja.data) return json({ ok: true, acao: "report", gravou: false, ja_existia: true, id: ja.data.id, texto: ja.data.texto, periodo: { ini: ja.data.periodo_ini, fim: ja.data.periodo_fim }, numeros: ja.data.numeros });
      const r = await montar(agora);
      const ins = await admin.from("observa_reports").insert({ tipo: "diario", periodo_ini: r.periodo.ini, periodo_fim: r.periodo.fim, org_id: null, texto: r.texto, numeros: r.numeros }).select("id").single();
      if (ins.error) throw new Error("gravar report: " + ins.error.message);
      return json({ ok: true, acao: "report", gravou: true, id: ins.data.id, ...r });
    }
    return json({ erro: "acao deve ser 'simular' ou 'report'" }, 400);
  } catch (e) {
    return json({ ok: false, erro: String((e as Error)?.message || e) }, 500);
  }
});
