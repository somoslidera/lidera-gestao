// ============================================================================
// cardapioweb-sync · Edge Function (Supabase / Deno)
// ----------------------------------------------------------------------------
// Puxa os pedidos fechados do Cardápio Web (integracao.cardapioweb.com, API aberta, X-API-KEY legado) e grava no JSON do restaurante:
//   · receita do dia por forma de pagamento  -> dados.lancamentos (grupo Receita, 1 por dia e meio, cwKey "cw|data|meioId")
//   · vendas por item e opções               -> dados.vendasPendentes (o app casa com a ficha e baixa o estoque) + pdv_vendas_produto
// Cada pedido entra UMA vez (tabela pdv_pedidos). Só pedidos com status closed (concluídos); cancelados ficam de fora.
// Limites da API: histórico 5 req/min (100 pedidos por página); detalhes 300 req / 3 min. Por rodada: até 4 páginas + 90 detalhes.
// created_at vem com fuso (-03:00): a data do negócio é a data local, menos "dia_vira" horas (madrugada conta no dia anterior).
// Ações (POST JSON): {acao:'config'|'status'|'sync'|'diagnostico'|'relatorio'|'ligar'|'desligar'|'reprocessar'|'cron', orgId, ...}
// Auth: usuário logado do restaurante (JWT) ou cron (header x-cron = SUITABLE_CRON_SECRET, segredo compartilhado do projeto).
// Deploy: supabase functions deploy cardapioweb-sync --project-ref fvcbxorfstqqeewocxkf --use-api --no-verify-jwt
// ============================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CRON_SECRET = Deno.env.get("CARDAPIOWEB_CRON_SECRET") || Deno.env.get("SUITABLE_CRON_SECRET") || "";
const admin = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

const HOST = "https://integracao.cardapioweb.com";
const UA = "FlowLidera/1.0 (+https://flow.somoslidera.com.br)";
const MAX_PAGINAS = 4;        // histórico: 5 req/min
const MAX_DETALHES = 90;      // detalhes: 300 req / 3 min
const ESPACO_MS = 450;
const LOOKBACK_H = 72;        // relê 72 h para pegar pedidos fechados depois
const JANELA_DIAS = 7;        // tamanho do bloco de histórico lido por rodada
const TIPO = "cardapioweb";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const uid = () => "x" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const num = (v: any) => { const n = Number(v); return isFinite(n) ? n : 0; };
const norm = (s: string) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

// ---------------- Cardápio Web client ----------------
async function api(key: string, path: string, tentativa = 0): Promise<any> {
  const r = await fetch(HOST + "/api/partner/v1" + path, { headers: { "User-Agent": UA, Accept: "application/json", "X-API-KEY": key } });
  if (r.status === 429 && tentativa < 3) { const ra = parseInt(r.headers.get("Retry-After") || "15") || 15; await sleep(Math.min(ra, 40) * 1000); return api(key, path, tentativa + 1); }
  if ((r.status === 500 || r.status === 502 || r.status === 503 || r.status === 504) && tentativa < 2) { await sleep(1500 * (tentativa + 1)); return api(key, path, tentativa + 1); }
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status + ": " + (typeof b.message === "string" ? b.message : typeof b.error === "string" ? b.error : "erro"));
  return b;
}
const isoLocal = (d: Date) => { // AAAA-MM-DDTHH:mm:ss-03:00 (Brasília)
  const x = new Date(d.getTime() - 3 * 3600 * 1000); return x.toISOString().slice(0, 19) + "-03:00"; };

// ---------------- auth ----------------
async function usuarioAutorizado(req: Request, orgId: string) {
  if (CRON_SECRET && req.headers.get("x-cron") === CRON_SECRET) return { email: "cron", cron: true };
  const auth = req.headers.get("Authorization") || "";
  const t = auth.replace(/^Bearer\s+/i, "");
  if (!t) return null;
  const sb = createClient(SB_URL, SB_ANON, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await sb.auth.getUser(t);
  if (!user) return null;
  const { data: perfil } = await admin.from("perfis").select("papel, org_id").eq("id", user.id).maybeSingle();
  if (perfil && (perfil.papel === "admin" || perfil.papel === "consultor")) return { email: user.email, cron: false };
  if (perfil && perfil.org_id === orgId) return { email: user.email, cron: false };
  const { data: org } = await admin.from("organizacoes").select("dados").eq("id", orgId).maybeSingle();
  const email = (user.email || "").toLowerCase();
  const dono = ((org?.dados?.conta?.email) || "").toLowerCase();
  const membro = (org?.dados?.equipe || []).some((m: any) => (m.email || "").toLowerCase() === email);
  if (email && (email === dono || membro)) return { email: user.email, cron: false };
  return null;
}
async function salvar(orgId: string, mutar: (d: any) => void) {
  for (let i = 0; i < 4; i++) {
    const { data: cur } = await admin.from("organizacoes").select("dados, atualizado_em").eq("id", orgId).maybeSingle();
    const dados = cur?.dados || {};
    mutar(dados);
    let q = admin.from("organizacoes").update({ dados, atualizado_em: new Date().toISOString() }).eq("id", orgId);
    if (cur?.atualizado_em) q = q.eq("atualizado_em", cur.atualizado_em);
    const { data: ok } = await q.select("id").maybeSingle();
    if (ok) return true;
    await sleep(300);
  }
  return false;
}

// ---------------- datas ----------------
// created_at "2026-11-01T18:33:42.760-03:00": a parte local já é a hora de Brasília. diaVira = horas da madrugada que contam no dia anterior.
function dataNegocio(createdAt: string, diaVira: number) {
  const s = String(createdAt || "");
  const local = s.slice(0, 19);
  const d = new Date(local + "Z"); if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  d.setUTCHours(d.getUTCHours() - (diaVira || 0));
  return d.toISOString().slice(0, 10);
}

// ---------------- formas de pagamento → meio do Flow ----------------
const FORMAS: Record<string, [string, string]> = { // código do Cardápio Web → [nome no Flow, tipo]
  money: ["Dinheiro", "Dinheiro"], cash: ["Dinheiro", "Dinheiro"],
  pix: ["PIX", "PIX"], pix_auto: ["PIX", "PIX"], pix_manual: ["PIX", "PIX"], picpay: ["PicPay", "PIX"],
  credit_card: ["Cartão de crédito", "Crédito"], online_credit_card: ["Cartão de crédito online", "Crédito"], debit_card: ["Cartão de débito", "Débito"],
  meal_voucher: ["Vale refeição", "Voucher"], food_voucher: ["Vale alimentação", "Voucher"],
  ifood: ["iFood", "Marketplace"], ifood_voucher: ["iFood voucher", "Marketplace"], food99: ["99Food", "Marketplace"], food99_voucher: ["99Food voucher", "Marketplace"],
  keeta: ["Keeta", "Marketplace"], aiqfome: ["Aiqfome", "Marketplace"], rappi: ["Rappi", "Marketplace"],
  debt_book: ["Fiado", "Empresa / convênio"], debit_book: ["Fiado", "Empresa / convênio"],
};
const PRAZO_TIPO: Record<string, number> = { "Crédito": 30, "Débito": 1, "PIX": 0, "Dinheiro": 0, "Voucher": 30, "Marketplace": 30, "Empresa / convênio": 30 };
function formaInfo(codigo: string) { const c = norm(codigo || "outros").replace(/ /g, "_"); const f = FORMAS[c]; if (f) return { id: c, nome: f[0], tipo: f[1] }; const nome = (codigo || "Outros").replace(/_/g, " ").replace(/^\w/, (m) => m.toUpperCase()); return { id: c || "outros", nome, tipo: /ifood|rappi|99|keeta|aiqfome|online/.test(c) ? "Marketplace" : "Crédito" }; }
function meioPara(dados: any, pmId: string) {
  dados.fin = dados.fin || {}; dados.fin.meios = Array.isArray(dados.fin.meios) ? dados.fin.meios : [];
  dados.fin.cwMeios = dados.fin.cwMeios || {}; dados.fin.cwFormas = Array.isArray(dados.fin.cwFormas) ? dados.fin.cwFormas : [];
  const info = formaInfo(pmId);
  if (!dados.fin.cwFormas.some((f: any) => f.id === info.id)) dados.fin.cwFormas.push({ id: info.id, nome: info.nome, tipo: info.tipo, sub: pmId });
  const mId = dados.fin.cwMeios[info.id];
  let meio = mId ? dados.fin.meios.find((m: any) => m.id === mId) : null;
  if (meio) return meio;
  meio = dados.fin.meios.find((m: any) => norm(m.nome) === norm(info.nome));
  if (!meio) { meio = { id: "mr" + uid(), nome: info.nome, tipo: info.tipo, taxa: 0, prazo: PRAZO_TIPO[info.tipo] ?? 0, fromCardapioWeb: true }; dados.fin.meios.push(meio); }
  dados.fin.cwMeios[info.id] = meio.id;
  dados.formasPagamento = Array.isArray(dados.formasPagamento) ? dados.formasPagamento : [];
  if (!dados.formasPagamento.some((x: string) => norm(x) === norm(meio.nome))) dados.formasPagamento.push(meio.nome);
  dados.categorias = dados.categorias || {}; dados.categorias.Receita = dados.categorias.Receita || { tipo: "receita", subs: [] };
  if (!(dados.categorias.Receita.subs || []).some((x: string) => norm(x) === norm(meio.nome))) dados.categorias.Receita.subs.push(meio.nome);
  return meio;
}

// ---------------- itens do pedido ----------------
// Itens viram vendas pelo nome (o Cardápio Web não manda código). Opções: as pagas e as que consomem estoque (pão, batata, hambúrguer do combo,
// refri) viram "Adicional · nome"; grupos de ponto da carne, guardanapo, gelo e observações ficam de fora.
const GRUPO_IGNORAR = /ponto|guardanapo|gelo|observa|talher|precisa de/i;
const GRUPO_ESTOQUE = /p[aã]o|batata|hamb|burg|refri|bebid|acompanh|escolha seu|selecione|sabor|molho|turbine|extra|adicion/i;
type Item = { codigo: string; nome: string; qtd: number; valor: number };
function coletarItens(items: any[], mult: number, acc: Map<string, Item>) {
  for (const it of (items || [])) {
    const q = num(it.quantity) * mult; if (!(q > 0)) continue;
    const nome = String(it.name || "").trim(); if (!nome) continue;
    const k = norm(nome);
    const cur = acc.get(k) || { codigo: nome, nome, qtd: 0, valor: 0 };
    cur.qtd = r3(cur.qtd + q); cur.valor = r2(cur.valor + num(it.total_price ?? (num(it.unit_price) * q))); acc.set(k, cur);
    for (const op of (it.options || [])) {
      const g = String(op.option_group_name || "");
      if (GRUPO_IGNORAR.test(g)) continue;
      const pago = num(op.unit_price) > 0 || num(op.total_price) > 0;
      if (!pago && !GRUPO_ESTOQUE.test(g)) continue;
      const on = String(op.name || "").trim(); if (!on || /^(sem|nao|não) /i.test(on)) continue;
      const oq = (num(op.quantity) || 1) * q;
      const nk = "Adicional · " + on; const kk = norm(nk);
      const c2 = acc.get(kk) || { codigo: nk, nome: nk, qtd: 0, valor: 0 };
      c2.qtd = r3(c2.qtd + oq); c2.valor = r2(c2.valor + (num(op.total_price) || num(op.unit_price) * oq)); acc.set(kk, c2);
    }
    if (Array.isArray(it.items) && it.items.length) coletarItens(it.items, q, acc); // combos
  }
}

// ---------------- sync ----------------
async function sync(orgId: string, por: string) {
  const { data: cfg } = await admin.from("pdv_integracoes").select("*").eq("org_id", orgId).maybeSingle();
  if (!cfg || cfg.tipo !== TIPO) throw new Error("Cardápio Web não configurado para este restaurante");
  if (!cfg.ativo) return { ok: true, pulado: "integração desligada" };
  if (cfg.rodando_desde && Date.now() - new Date(cfg.rodando_desde).getTime() < 4 * 60 * 1000) return { ok: true, pulado: "já há uma sincronização em andamento", novos: 0, restantes: cfg.pendentes || 0 };
  const { data: lock } = await admin.from("pdv_integracoes").update({ rodando_desde: new Date().toISOString() }).eq("org_id", orgId).or(`rodando_desde.is.null,rodando_desde.lt.${new Date(Date.now() - 4 * 60 * 1000).toISOString()}`).select("org_id").maybeSingle();
  if (!lock) return { ok: true, pulado: "já há uma sincronização em andamento", novos: 0, restantes: cfg.pendentes || 0 };
  try { return await syncInterno(orgId, por, cfg); }
  finally { await admin.from("pdv_integracoes").update({ rodando_desde: null }).eq("org_id", orgId); }
}
async function syncInterno(orgId: string, por: string, cfg: any) {
  const ini = Date.now(); const key = cfg.client_secret; const diaVira = Number(cfg.dia_vira) || 0;
  // janela: anda por blocos de até JANELA_DIAS a partir do cursor (menos 72 h) ou da data inicial. Cada bloco é lido inteiro
  // (todas as páginas) antes de avançar; se o bloco tiver mais de 4 páginas, encolhe pela metade nesta rodada. Assim o cursor
  // sempre anda e nunca relê os mesmos pedidos (o histórico tem limite de 5 req/min).
  const desde = new Date((cfg.desde || "2026-10-01") + "T03:00:00Z");
  let from = desde;
  if (cfg.cursor_ate) { const d = new Date(cfg.cursor_ate); if (!isNaN(d.getTime())) { d.setTime(d.getTime() - LOOKBACK_H * 3600 * 1000); if (d > from) from = d; } }
  const agora = new Date();
  let dias = JANELA_DIAS; let ate = new Date(Math.min(from.getTime() + dias * 86400000, agora.getTime()));
  const candidatos: any[] = []; let paginas = 0; let truncado = false;
  for (let tent = 0; tent < 3; tent++) {
    candidatos.length = 0;
    const pg1 = await api(key, `/orders/history?start_date=${encodeURIComponent(isoLocal(from))}&end_date=${encodeURIComponent(isoLocal(ate))}&status[]=closed&per_page=100&page=1`);
    paginas++;
    const tp = Math.max(1, num(pg1.pagination?.total_pages) || 1);
    if (tp > MAX_PAGINAS && ate < agora && dias > 1) { dias = Math.max(1, Math.ceil(dias / 2)); ate = new Date(Math.min(from.getTime() + dias * 86400000, agora.getTime())); continue; }
    (pg1.orders || []).forEach((o: any) => candidatos.push(o));
    for (let p = 2; p <= Math.min(tp, MAX_PAGINAS); p++) { const pg = await api(key, `/orders/history?start_date=${encodeURIComponent(isoLocal(from))}&end_date=${encodeURIComponent(isoLocal(ate))}&status[]=closed&per_page=100&page=${p}`); paginas++; (pg.orders || []).forEach((o: any) => candidatos.push(o)); }
    truncado = tp > MAX_PAGINAS;
    break;
  }
  const blocoFechado = ate < agora;   // ainda há período depois desta janela: a próxima rodada continua dali
  const ids = candidatos.map((o) => Number(o.id)); const vistos = new Set<number>();
  for (let i = 0; i < ids.length; i += 500) { const { data } = await admin.from("pdv_pedidos").select("pedido_id").eq("org_id", orgId).in("pedido_id", ids.slice(i, i + 500)); (data || []).forEach((x: any) => vistos.add(Number(x.pedido_id))); }
  const novos = candidatos.filter((o) => !vistos.has(Number(o.id))).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const lote = novos.slice(0, MAX_DETALHES);

  const porDiaMeio = new Map<string, { data: string; pmId: string; valor: number; n: number }>();
  const porDiaItem = new Map<string, Map<string, Item>>();
  const porDiaProd = new Map<string, { data: string; produto_id: string; nome: string; qtd: number; valor: number }>();
  const porMeio: Record<string, number> = {}; const rows: any[] = []; let recebidoTotal = 0, vendidoTotal = 0, itensTotal = 0;
  for (const o of lote) {
    const d = await api(key, `/orders/${o.id}`);
    const data = dataNegocio(d.created_at || o.created_at, diaVira);
    const pags = (d.payments || []).filter((p: any) => num(p.total) > 0 && !["cancelled", "canceled", "refunded", "abandoned"].includes(String(p.status || "")));
    let recebido = r2(pags.reduce((s: number, p: any) => s + num(p.total), 0));
    if (!pags.length && num(d.total) > 0) { recebido = r2(num(d.total)); pags.push({ payment_method: "outros", total: recebido }); }
    for (const p of pags) { const pmId = String(p.payment_method || "outros"); const k = data + "|" + pmId; const cur = porDiaMeio.get(k) || { data, pmId, valor: 0, n: 0 }; cur.valor = r2(cur.valor + num(p.total)); cur.n++; porDiaMeio.set(k, cur); porMeio[pmId] = r2((porMeio[pmId] || 0) + num(p.total)); }
    const itensDia = porDiaItem.get(data) || new Map<string, Item>(); porDiaItem.set(data, itensDia);
    const antes = new Map([...itensDia].map(([k, v]) => [k, { ...v }])); coletarItens(d.items || [], 1, itensDia);   // cópia profunda: o delta por pedido alimenta pdv_vendas_produto
    let nIt = 0;
    for (const [k, it] of itensDia.entries()) { const a = antes.get(k); const dq = r3(it.qtd - (a ? a.qtd : 0)), dv = r2(it.valor - (a ? a.valor : 0)); if (!(dq > 0)) continue; nIt += dq; const pk = data + "|" + k; const pr = porDiaProd.get(pk) || { data, produto_id: it.codigo, nome: it.nome, qtd: 0, valor: 0 }; pr.qtd = r3(pr.qtd + dq); pr.valor = r2(pr.valor + dv); porDiaProd.set(pk, pr); }
    itensTotal += nIt; recebidoTotal = r2(recebidoTotal + recebido); vendidoTotal = r2(vendidoTotal + num(d.total));
    rows.push({ org_id: orgId, pedido_id: Number(o.id), data, status: d.status, tipo: d.order_type || o.order_type, origem: d.sales_channel || o.sales_channel || "cardapioweb", total: r2(num(d.total)), recebido, servico: r2(num(d.service_fee)), assinatura: null, contado: true, pago: true, criado_em_loja: d.created_at || o.created_at, itens: Math.round(nIt) });
    await sleep(ESPACO_MS);
  }

  if (lote.length) {
    const ok = await salvar(orgId, (dados: any) => {
      dados.lancamentos = Array.isArray(dados.lancamentos) ? dados.lancamentos : [];
      dados.fin = dados.fin || {}; dados.fin.pdvNome = dados.fin.pdvNome || "Cardápio Web"; dados.fin.pdvTipo = TIPO;
      for (const v of porDiaMeio.values()) {
        const meio = meioPara(dados, v.pmId); const k = "cw|" + v.data + "|" + meio.id;
        let l = dados.lancamentos.find((x: any) => x.cwKey === k);
        if (!l) { l = { id: uid(), data: v.data, grupo: "Receita", sub: meio.nome, descricao: "Vendas Cardápio Web · " + meio.nome, valor: 0, forma: meio.nome, meioId: meio.id, fornecedor: "", fromCardapioWeb: true, cwKey: k, nPedidos: 0 }; dados.lancamentos.push(l); }
        l.valor = r2((Number(l.valor) || 0) + v.valor); l.nPedidos = (l.nPedidos || 0) + v.n; l.sub = meio.nome; l.forma = meio.nome; l.meioId = meio.id;
        delete l.liquidacoes; l.liqAplicada = false;
      }
      dados.vendasPendentes = Array.isArray(dados.vendasPendentes) ? dados.vendasPendentes : [];
      for (const [data, itens] of porDiaItem.entries()) { const arr = [...itens.values()].filter((x) => x.qtd > 0); if (arr.length) dados.vendasPendentes.push({ id: uid(), data, pdv: "Cardápio Web", origem: TIPO, recebidoEm: new Date().toISOString(), chave: "cw-" + data + "-" + uid(), itens: arr }); }
    });
    if (!ok) throw new Error("conflito ao gravar no restaurante; tente de novo");
    for (let i = 0; i < rows.length; i += 400) { const { error } = await admin.from("pdv_pedidos").upsert(rows.slice(i, i + 400), { onConflict: "org_id,pedido_id" }); if (error) throw new Error("pdv_pedidos: " + error.message); }
    const chaves = [...porDiaProd.values()]; const dias = [...new Set(chaves.map((c) => c.data))];
    if (chaves.length) {
      const { data: ex } = await admin.from("pdv_vendas_produto").select("data,produto_id,qtd,valor").eq("org_id", orgId).in("data", dias);
      const exMap = new Map((ex || []).map((r: any) => [r.data + "|" + r.produto_id, r]));
      const up = chaves.map((c) => { const e = exMap.get(c.data + "|" + c.produto_id); return { org_id: orgId, data: c.data, produto_id: c.produto_id.slice(0, 120), nome: c.nome.slice(0, 120), categoria: /^Adicional · /.test(c.nome) ? "Adicionais" : "", qtd: r3(c.qtd + (e ? num(e.qtd) : 0)), valor: r2(c.valor + (e ? num(e.valor) : 0)), pdv: TIPO, atualizado_em: new Date().toISOString() }; });
      for (let i = 0; i < up.length; i += 400) { const { error } = await admin.from("pdv_vendas_produto").upsert(up.slice(i, i + 400), { onConflict: "org_id,data,produto_id" }); if (error) throw new Error("pdv_vendas_produto: " + error.message); }
    }
  }
  // cursor: se todos os novos da janela foram detalhados, anda até o fim da janela; senão fica (os não detalhados entram na próxima)
  const tudoDetalhado = lote.length === novos.length && !truncado;
  const novoCursor = tudoDetalhado ? isoLocal(ate) : (lote.length ? String(lote[lote.length - 1].created_at) : cfg.cursor_ate);
  const filaDepois = (novos.length - lote.length) + (truncado ? 1 : 0) + ((tudoDetalhado && blocoFechado) ? 1 : 0);
  const restantes = filaDepois;
  const resumo = { em: new Date().toISOString(), por, lidos: candidatos.length, novos: lote.length, restantes, recebido: recebidoTotal, vendido: vendidoTotal, itens: r3(itensTotal), dias: [...porDiaItem.keys()].sort(), paginas, truncado, porMeio, ms: Date.now() - ini, janela: [isoLocal(from), isoLocal(ate)] };
  const log = Array.isArray(cfg.log) ? cfg.log : []; log.unshift(resumo); if (log.length > 40) log.length = 40;
  await admin.from("pdv_integracoes").update({ cursor_ate: novoCursor || cfg.cursor_ate, ultimo_sync: new Date().toISOString(), ultimo_erro: null, pendentes: restantes, log }).eq("org_id", orgId);
  return { ok: true, ...resumo, aviso: restantes ? `Ainda há período ou pedidos na fila: a sincronização automática continua em 15 minutos, ou clique de novo.` : "" };
}

async function diagnostico(orgId: string) {
  const { data: cfg } = await admin.from("pdv_integracoes").select("*").eq("org_id", orgId).maybeSingle();
  if (!cfg || cfg.tipo !== TIPO) throw new Error("Cardápio Web não configurado");
  const loja = await api(cfg.client_secret, "/merchant");
  const ate = new Date(), de = new Date(Date.now() - 7 * 86400000);
  const pg = await api(cfg.client_secret, `/orders/history?start_date=${encodeURIComponent(isoLocal(de))}&end_date=${encodeURIComponent(isoLocal(ate))}&status[]=closed&per_page=100&page=1`);
  const horas: Record<string, number> = {}; const canais: Record<string, number> = {};
  (pg.orders || []).forEach((o: any) => { const h = String(o.created_at || "").slice(11, 13); horas[h] = (horas[h] || 0) + 1; const c = (o.sales_channel || "?") + "/" + (o.order_type || ""); canais[c] = (canais[c] || 0) + 1; });
  return { ok: true, loja: loja.name, fuso: "Brasília (UTC-3)", pedidos: num(pg.pagination?.total_orders) || (pg.orders || []).length, por_hora: Object.fromEntries(Object.entries(horas).sort()), canais, formas: (loja.payment_methods || []).filter((p: any) => p.active !== false).map((p: any) => { const f = formaInfo(p.payment_method); return { id: f.id, nome: f.nome, tipo: f.tipo, sub: p.payment_method }; }) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: true, fn: "cardapioweb-sync" });
  const body = await req.json().catch(() => ({}));
  const acao = String(body.acao || "status");
  try {
    if (acao === "cron") {
      if (!CRON_SECRET || req.headers.get("x-cron") !== CRON_SECRET) return json({ erro: "não autorizado" }, 401);
      const { data: ativos } = await admin.from("pdv_integracoes").select("org_id").eq("ativo", true).eq("tipo", TIPO);
      const out: any[] = [];
      for (const r of (ativos || [])) { try { out.push({ org: r.org_id, ...(await sync(r.org_id, "cron")) }); } catch (e) { await admin.from("pdv_integracoes").update({ ultimo_erro: String((e as Error).message).slice(0, 400), rodando_desde: null }).eq("org_id", r.org_id); out.push({ org: r.org_id, erro: String((e as Error).message) }); } }
      return json({ ok: true, rodadas: out });
    }
    const orgId = String(body.orgId || ""); if (!orgId) return json({ erro: "orgId obrigatório" }, 400);
    const user = await usuarioAutorizado(req, orgId); if (!user) return json({ erro: "não autorizado" }, 401);

    if (acao === "status") {
      const { data: cfg } = await admin.from("pdv_integracoes").select("org_id, tipo, ativo, desde, cursor_ate, ultimo_sync, ultimo_erro, pendentes, log, loja, dia_vira, client_id").eq("org_id", orgId).maybeSingle();
      const { count } = await admin.from("pdv_pedidos").select("pedido_id", { count: "exact", head: true }).eq("org_id", orgId);
      return json({ ok: true, cfg: cfg && cfg.tipo === TIPO ? cfg : null, outroPdv: cfg && cfg.tipo !== TIPO ? cfg.tipo : null, pedidos: count || 0 });
    }
    if (acao === "config") {
      const { data: atual } = await admin.from("pdv_integracoes").select("*").eq("org_id", orgId).maybeSingle();
      const key = String(body.token || body.api_key || "").trim() || (atual && atual.tipo === TIPO ? atual.client_secret : "") || "";
      if (key.length < 20) return json({ erro: "Informe o token da API do Cardápio Web (Portal › Configurações › Integrações › API)" }, 400);
      const loja = await api(key, "/merchant");
      const row: any = { org_id: orgId, tipo: TIPO, host: HOST, client_id: String(loja.id || body.loja || ""), client_secret: key, ativo: true, loja: loja.name || "", ambiente: "producao", fuso: "-03", ultimo_erro: null, horas_ajuste: 0 };
      if (body.desde) row.desde = String(body.desde).slice(0, 10);
      if (body.dia_vira != null) row.dia_vira = Number(body.dia_vira) || 0;
      if (!atual || atual.tipo !== TIPO) { row.cursor_ate = null; row.pendentes = 0; row.log = []; }
      const { error } = await admin.from("pdv_integracoes").upsert(row, { onConflict: "org_id" });
      if (error) throw new Error(error.message);
      await salvar(orgId, (d: any) => { d.fin = d.fin || {}; d.fin.pdvNome = "Cardápio Web"; d.fin.pdvTipo = TIPO; });
      return json({ ok: true, loja: loja.name, loja_id: loja.id, formas: (loja.payment_methods || []).filter((p: any) => p.active !== false).length });
    }
    if (acao === "desligar") { await admin.from("pdv_integracoes").update({ ativo: false }).eq("org_id", orgId).eq("tipo", TIPO); return json({ ok: true }); }
    if (acao === "ligar") { await admin.from("pdv_integracoes").update({ ativo: true }).eq("org_id", orgId).eq("tipo", TIPO); return json({ ok: true }); }
    if (acao === "diagnostico") return json(await diagnostico(orgId));
    if (acao === "relatorio") {
      const de = String(body.de || "").slice(0, 10), ate = String(body.ate || "").slice(0, 10);
      let q = admin.from("pdv_vendas_produto").select("data,produto_id,nome,categoria,qtd,valor").eq("org_id", orgId).order("data"); if (de) q = q.gte("data", de); if (ate) q = q.lte("data", ate);
      const { data, error } = await q.limit(20000); if (error) throw new Error(error.message);
      return json({ ok: true, de, ate, linhas: data || [] });
    }
    if (acao === "reprocessar") {
      const ok = await salvar(orgId, (d: any) => { d.lancamentos = (d.lancamentos || []).filter((l: any) => !l.fromCardapioWeb); d.vendasPendentes = (d.vendasPendentes || []).filter((v: any) => v.origem !== TIPO); });
      if (!ok) throw new Error("conflito ao gravar");
      await admin.from("pdv_pedidos").delete().eq("org_id", orgId); await admin.from("pdv_vendas_produto").delete().eq("org_id", orgId);
      await admin.from("pdv_integracoes").update({ cursor_ate: null, pendentes: 0, ultimo_erro: null }).eq("org_id", orgId);
      return json({ ok: true, aviso: "Dados do Cardápio Web apagados do Flow. A próxima sincronização importa tudo de novo desde a data inicial (as baixas de estoque já feitas não são desfeitas)." });
    }
    if (acao === "sync") {
      try { return json(await sync(orgId, user.email || "app")); }
      catch (e) { await admin.from("pdv_integracoes").update({ ultimo_erro: String((e as Error).message).slice(0, 400), rodando_desde: null }).eq("org_id", orgId); throw e; }
    }
    return json({ erro: "ação desconhecida" }, 400);
  } catch (e) { return json({ ok: false, erro: String((e as Error).message || e) }, 500); }
});
