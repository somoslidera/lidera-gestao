// ============================================================================
// deeliv-sync · Edge Function (Supabase / Deno)
// ----------------------------------------------------------------------------
// Puxa as vendas do Deeliv (vendido pela MPi como "MPi Delivery", o link de pedidos com balcão, mesa e delivery)
// e grava no JSON do restaurante, no mesmo formato das outras integrações de PDV:
//   · receita do dia por forma de pagamento -> dados.lancamentos (grupo Receita, 1 por dia e meio, deelivKey "deeliv|data|meioId")
//   · vendas por produto                    -> dados.vendasPendentes (o app casa com a ficha e baixa o estoque) + pdv_vendas_produto
// API: https://www.deeliv.app/apiv1 (a mesma API responde no domínio da MPi), header Auth-Token com o "Api token" do estabelecimento
// (Portal › Estabelecimento › Integrações & PDVs). Documentação: https://www.deeliv.app/apiv1docs
//
// Como a API funciona (testado em 09/12/2026):
//   · GET /pedidos/{status}/{offset}         lista por status, do pedido mais antigo para o mais novo; offset conta pedidos (não páginas);
//                                             sem filtro de data; 400 "Nenhum pedido foi encontrado." quando acabou.
//   · GET /pedido_completo/{id}              itens (ite_preco já inclui as opções escolhidas) e dados do pedido. NÃO traz o total:
//                                             total = soma dos itens + taxa de entrega + acréscimo − desconto.
//   · GET /fechamentos/{PRE|EFE}/fec_datacadastral/ASC/{offset}   fechamento de mesa/comanda com divisões por forma de pagamento.
//   · Datas na hora local da loja (est_gmt, -03:00 no Brasil).
// Regras:
//   · Pedido de balcão, retirada, consumo no local, drive-thru e entrega conta quando chega a COL, LOC, ENT, RET, COM ou AVA
//     (muito delivery para em COL, "coletado", e nunca vira ENT). ABE, AJU, PEN, ACE e PRE ainda estão em andamento.
//   · Pedido de mesa (mes_id preenchido ou tipo MES) não conta sozinho: entra pelo fechamento efetuado (EFE), que traz o pagamento
//     dividido por forma e o serviço. Os itens vêm dos pedidos do fechamento (ped_ids).
//   · REJ (rejeitado) e DES (desistência) nunca contam; se o pedido já tinha entrado, é estornado.
//   · Cada pedido entra UMA vez (tabela pdv_pedidos, pedido_id = ped_id; fechamento usa pedido_id = −fec_id).
// Leitura incremental: para cada status guarda quantos pedidos já viu (cursor_ate, JSON) e relê só a ponta da lista,
// com uma folga de MARGEM pedidos para trás (pedidos saem de um status para outro e a lista anda).
// Ações (POST JSON): {acao:'config'|'status'|'sync'|'diagnostico'|'relatorio'|'ligar'|'desligar'|'reprocessar'|'cron', orgId, ...}
// Auth: usuário logado do restaurante (JWT) ou cron (header x-cron = DEELIV_CRON_SECRET ou SUITABLE_CRON_SECRET).
// Deploy (depois do merge): supabase functions deploy deeliv-sync --project-ref <ref> --use-api --no-verify-jwt
// ============================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CRON_SECRET = Deno.env.get("DEELIV_CRON_SECRET") || Deno.env.get("SUITABLE_CRON_SECRET") || "";
const admin = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

const HOST_PADRAO = "https://www.deeliv.app/apiv1";
const UA = "FlowLidera/1.0 (+https://flow.somoslidera.com.br)";
const MARGEM = 100;           // relê os últimos 100 pedidos de cada status já vistos
const MAX_REQ = 160;          // por rodada
const TEMPO_MS = 100000;      // orçamento de tempo da rodada
const TIPO = "deeliv";
const NOME_PDV = "MPi Delivery";
const STATUS_VENDA = ["COL", "LOC", "ENT", "RET", "COM", "AVA"];
const STATUS_CANC = ["REJ", "DES"];

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/*<LOGICA>*/
// ---------------- lógica pura (testada fora da função) ----------------
const uid = () => "x" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const num = (v: any) => { const n = Number(v); return isFinite(n) ? n : 0; };
const norm = (s: string) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const titulo = (s: string) => String(s || "").toLowerCase().replace(/(^|[\s\-\/])([a-zà-ú])/g, (_m, a, b) => a + b.toUpperCase()).trim();
const isoLocal = (d: Date) => new Date(d.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 19);

// "2026-12-02 17:14:08" na hora da loja. diaVira = horas da madrugada que contam no dia anterior.
function dataNegocio(dataHora: string, diaVira: number) {
  const d = new Date(String(dataHora || "").replace(" ", "T").slice(0, 19) + "Z"); if (isNaN(d.getTime())) return isoLocal(new Date()).slice(0, 10);
  d.setUTCHours(d.getUTCHours() - (diaVira || 0));
  return d.toISOString().slice(0, 10);
}
const ehMesa = (p: any) => String(p.ped_tipo || "") === "MES" || (p.mes_id != null && String(p.mes_id) !== "" && String(p.mes_id) !== "0");

// forma de pagamento do Deeliv (enum técnico) → nome e tipo do meio de recebimento no Flow
const PRAZO_TIPO: Record<string, number> = { "Crédito": 30, "Débito": 1, "PIX": 0, "Dinheiro": 0, "Voucher": 30, "Marketplace": 30, "Empresa / convênio": 30 };
function formaInfo(codigo: string, label?: string) {
  const c = String(codigo || "indefinido"); const lab = String(label || "");
  let nome = "", tipo = "";
  if (c === "dinheiro") { nome = "Dinheiro"; tipo = "Dinheiro"; }
  else if (c === "pix" || c === "infopago" || c === "stone" || c === "whatsapppay") { nome = "PIX"; tipo = "PIX"; }
  else if (c === "transferencia") { nome = "Transferência"; tipo = "PIX"; }
  else if (c === "cartao_debito" || /^cartao_debito_/.test(c) || c === "getnet_debito") { nome = "Cartão de Débito"; tipo = "Débito"; }
  else if (c === "ifood") { nome = "iFood"; tipo = "Marketplace"; }
  else if (/^vale_/.test(c) || c === "voucher" || c === "cartao_pat" || c === "cartao_mumbuca") { nome = "Vale-refeição"; tipo = "Voucher"; }
  else if (c === "cartao_credito" || /^cartao_/.test(c) || ["mercadopago_cartao", "pagseguro", "picpay_online", "picpay_offline", "cielo", "getnet_credito", "stripe"].includes(c)) { nome = "Cartão de Crédito"; tipo = "Crédito"; }
  else if (["convenio", "boleto", "cheque"].includes(c)) { nome = titulo(lab || c); tipo = "Empresa / convênio"; }
  else if (c === "pontos_acumulados") { nome = "Pontos do cliente"; tipo = "Voucher"; }
  else { nome = "A conferir"; tipo = "Dinheiro"; }   // "indefinido": o pedido foi fechado sem marcar a forma
  return { id: c, nome, tipo, sub: lab || (c === "indefinido" ? "Não informada no PDV" : c) };
}
function meioPara(dados: any, codigo: string, label?: string) {
  dados.fin = dados.fin || {}; dados.fin.meios = Array.isArray(dados.fin.meios) ? dados.fin.meios : [];
  dados.fin.deelivMeios = dados.fin.deelivMeios || {}; dados.fin.deelivFormas = Array.isArray(dados.fin.deelivFormas) ? dados.fin.deelivFormas : [];
  const info = formaInfo(codigo, label);
  if (!dados.fin.deelivFormas.some((f: any) => f.id === info.id)) dados.fin.deelivFormas.push({ id: info.id, nome: info.nome, tipo: info.tipo, sub: info.sub });
  const mId = dados.fin.deelivMeios[info.id];
  let meio = mId ? dados.fin.meios.find((m: any) => m.id === mId) : null;
  if (meio) return meio;
  meio = dados.fin.meios.find((m: any) => norm(m.nome) === norm(info.nome));
  if (!meio) { meio = { id: "mr" + uid(), nome: info.nome, tipo: info.tipo, taxa: 0, prazo: PRAZO_TIPO[info.tipo] ?? 0, fromDeeliv: true }; dados.fin.meios.push(meio); }
  dados.fin.deelivMeios[info.id] = meio.id;
  dados.formasPagamento = Array.isArray(dados.formasPagamento) ? dados.formasPagamento : [];
  if (!dados.formasPagamento.some((x: string) => norm(x) === norm(meio.nome))) dados.formasPagamento.push(meio.nome);
  dados.categorias = dados.categorias || {}; dados.categorias.Receita = dados.categorias.Receita || { tipo: "receita", subs: [] };
  dados.categorias.Receita.subs = Array.isArray(dados.categorias.Receita.subs) ? dados.categorias.Receita.subs : [];
  if (!dados.categorias.Receita.subs.some((x: string) => norm(x) === norm(meio.nome))) dados.categorias.Receita.subs.push(meio.nome);
  return meio;
}

type Item = { codigo: string; nome: string; qtd: number; valor: number; cat: string };
// Opção que muda o produto (tamanho/porção, ou qualquer escolha única que custa a mais) entra no nome: "Arroz (Meia Porção)".
// Escolha grátis (tipo de queijo, sabor do refri) e observação ficam de fora, para não espalhar o mesmo produto em vários nomes.
function nomeItem(it: any) {
  const base = String(it.ite_titulo || "").trim() || ("Produto " + (it.ite_sku || it.ite_id || ""));
  const extra: string[] = [];
  for (const p of (it.perguntas || [])) {
    if (String(p.per_formato || "") !== "UNI") continue;
    const tam = /tamanho|por[cç][aã]o|peso/i.test(String(p.per_label || "") + " " + String(p.per_titulo || ""));
    for (const r of (p.respostas || [])) { const t = String(r.res_titulo || "").trim(); if (t && (tam || num(r.res_preco) > 0)) extra.push(t); }
  }
  return extra.length ? base + " (" + extra.join(", ") + ")" : base;
}
function itensPedido(p: any) {
  const m = new Map<string, Item>();
  for (const it of (p.pedidos_itens || [])) { const qtd = num(it.ite_quantidade); if (!(qtd > 0)) continue;
    const nome = nomeItem(it); const k = norm(nome);
    const cur = m.get(k) || { codigo: ("dl:" + k).slice(0, 120), nome, qtd: 0, valor: 0, cat: "" };
    cur.qtd = r3(cur.qtd + qtd); cur.valor = r2(cur.valor + num(it.ite_preco) * qtd); m.set(k, cur); }
  return [...m.values()];
}
// total do pedido: a API não traz; soma itens + entrega + acréscimo − desconto
function totalPedido(p: any) {
  const itens = (p.pedidos_itens || []).reduce((s: number, it: any) => s + num(it.ite_preco) * num(it.ite_quantidade), 0);
  return r2(Math.max(0, itens + num(p.ped_custoentrega) + num(p.ped_acrescimo_taxa) - num(p.ped_desconto)));
}
// pagamentos do fechamento de mesa, agrupados pela forma; sem divisão, o total inteiro fica "a conferir"
function pagamentosFechamento(f: any) {
  const m = new Map<string, { codigo: string; label: string; valor: number }>();
  for (const d of (f.divisoes || [])) { const c = String(d.div_formapagamento || "indefinido"); const cur = m.get(c) || { codigo: c, label: String(d.div_formapagamento_label || ""), valor: 0 }; cur.valor = r2(cur.valor + num(d.div_valor)); m.set(c, cur); }
  let out = [...m.values()].filter((x) => Math.abs(x.valor) >= 0.005);
  if (!out.length && num(f.fec_total) > 0) out = [{ codigo: "indefinido", label: "", valor: r2(num(f.fec_total)) }];
  return out;
}
const idsFechamento = (f: any) => { const out: number[] = []; for (const x of (f.ped_ids || [])) { String(x).replace(/[\[\]\s"]/g, "").split(",").forEach((s) => { const n = Number(s); if (n) out.push(n); }); } return out; };

// Uma "venda" já detalhada: {id, data, tipo, sinal (+1 nova, −1 estorno), pags:[{codigo,label,valor}], itens, total, criado}
function venda(p: any, sinal: number, diaVira: number) {
  const total = totalPedido(p);
  return { id: Number(p.ped_id), data: dataNegocio(p.ped_datacadastral, diaVira), tipo: String(p.ped_tipo || ""), sinal, criado: String(p.ped_datacadastral || ""),
    pags: [{ codigo: String(p.ped_formapagamento || "indefinido"), label: String(p.ped_formapagamento_label || ""), valor: total }], itens: itensPedido(p), total };
}
function vendaFechamento(f: any, pedidos: any[], sinal: number, diaVira: number) {
  const m = new Map<string, Item>();
  for (const p of pedidos) for (const it of itensPedido(p)) { const c = m.get(it.codigo) || { ...it, qtd: 0, valor: 0 }; c.qtd = r3(c.qtd + it.qtd); c.valor = r2(c.valor + it.valor); m.set(it.codigo, c); }
  return { id: -Number(f.fec_id), data: dataNegocio(f.fec_datacadastral, diaVira), tipo: "MES", sinal, criado: String(f.fec_datacadastral || ""), pags: pagamentosFechamento(f), itens: [...m.values()], total: r2(num(f.fec_total)), servico: r2(num(f.fec_servico)) };
}

// Junta as vendas por dia e forma e por dia e produto. Devolve os deltas e as linhas de pdv_pedidos.
function processar(vendas: any[], orgId: string) {
  const porDiaForma = new Map<string, { data: string; codigo: string; label: string; valor: number; n: number }>();
  const porDiaItem = new Map<string, Map<string, Item>>();       // só vendas novas: vira vendasPendentes
  const porDiaProd = new Map<string, { data: string; produto_id: string; nome: string; cat: string; qtd: number; valor: number }>();
  const estornoItens = new Map<string, Map<string, Item>>();     // estornos: abate do que ainda estiver pendente de baixa
  const porForma: Record<string, number> = {}; const porTipo: Record<string, number> = {}; const rows: any[] = [];
  let novos = 0, estornos = 0, recebido = 0, itens = 0;
  for (const v of vendas) {
    const s = v.sinal; const data = v.data; let rec = 0;
    for (const p of v.pags) { const k = data + "|" + p.codigo; const cur = porDiaForma.get(k) || { data, codigo: p.codigo, label: p.label, valor: 0, n: 0 }; cur.valor = r2(cur.valor + s * p.valor); cur.n += s; porDiaForma.set(k, cur); porForma[p.codigo] = r2((porForma[p.codigo] || 0) + s * p.valor); rec = r2(rec + p.valor); }
    const alvo = s > 0 ? porDiaItem : estornoItens; const doDia = alvo.get(data) || new Map<string, Item>(); alvo.set(data, doDia); let nIt = 0;
    for (const it of v.itens) { nIt += it.qtd;
      const c = doDia.get(it.codigo) || { ...it, qtd: 0, valor: 0 }; c.qtd = r3(c.qtd + it.qtd); c.valor = r2(c.valor + it.valor); doDia.set(it.codigo, c);
      const pk = data + "|" + it.codigo; const pr = porDiaProd.get(pk) || { data, produto_id: it.codigo, nome: it.nome, cat: it.cat, qtd: 0, valor: 0 }; pr.qtd = r3(pr.qtd + s * it.qtd); pr.valor = r2(pr.valor + s * it.valor); porDiaProd.set(pk, pr); }
    if (s > 0) { novos++; itens = r3(itens + nIt); } else estornos++;
    recebido = r2(recebido + s * rec); porTipo[v.tipo || "?"] = r2((porTipo[v.tipo || "?"] || 0) + s * rec);
    rows.push({ org_id: orgId, pedido_id: v.id, data, status: s > 0 ? "V" : "C", tipo: v.tipo, origem: TIPO, total: v.total, recebido: s > 0 ? rec : 0, servico: v.servico || 0, assinatura: v.pags.map((p: any) => p.codigo).join(","), contado: s > 0, pago: s > 0, criado_em_loja: v.criado, itens: Math.round(nIt) });
  }
  return { porDiaForma, porDiaItem, porDiaProd, estornoItens, porForma, porTipo, rows, novos, estornos, recebido, itens };
}

// Aplica o resultado de processar() no JSON do restaurante.
function aplicar(dados: any, res: any) {
  dados.lancamentos = Array.isArray(dados.lancamentos) ? dados.lancamentos : [];
  dados.fin = dados.fin || {}; dados.fin.pdvNome = NOME_PDV; dados.fin.pdvTipo = TIPO;
  for (const v of res.porDiaForma.values()) {
    if (Math.abs(v.valor) < 0.005 && !v.n) continue;
    const meio = meioPara(dados, v.codigo, v.label); const k = "deeliv|" + v.data + "|" + meio.id;
    let l = dados.lancamentos.find((x: any) => x.deelivKey === k);
    if (!l) { if (v.valor <= 0) continue; l = { id: uid(), data: v.data, grupo: "Receita", sub: meio.nome, descricao: "Vendas " + NOME_PDV + " · " + meio.nome, valor: 0, forma: meio.nome, meioId: meio.id, fornecedor: "", fromDeeliv: true, deelivKey: k, nPedidos: 0 }; dados.lancamentos.push(l); }
    l.valor = r2(Math.max(0, (Number(l.valor) || 0) + v.valor)); l.nPedidos = Math.max(0, (l.nPedidos || 0) + v.n); l.sub = meio.nome; l.forma = meio.nome; l.meioId = meio.id;
    delete l.liquidacoes; l.liqAplicada = false;
  }
  dados.vendasPendentes = Array.isArray(dados.vendasPendentes) ? dados.vendasPendentes : [];
  for (const [data, itens] of res.porDiaItem.entries()) { const arr = [...(itens as Map<string, Item>).values()].filter((x) => x.qtd > 0).map((x) => ({ codigo: x.codigo, nome: x.nome, qtd: x.qtd, valor: x.valor })); if (arr.length) dados.vendasPendentes.push({ id: uid(), data, pdv: NOME_PDV, origem: TIPO, recebidoEm: new Date().toISOString(), chave: "deeliv-" + data + "-" + uid(), itens: arr }); }
  // estornos: abate a quantidade das vendas do mesmo dia que ainda não viraram baixa de estoque (o que já foi baixado não é desfeito)
  for (const [data, itens] of res.estornoItens.entries()) {
    for (const it of (itens as Map<string, Item>).values()) { let falta = it.qtd;
      for (const vp of dados.vendasPendentes) { if (falta <= 0) break; if (vp.origem !== TIPO || vp.data !== data) continue;
        for (const x of (vp.itens || [])) { if (falta <= 0) break; if (String(x.codigo) !== String(it.codigo) || !(x.qtd > 0)) continue; const tira = Math.min(x.qtd, falta); const unit = x.qtd ? (num(x.valor) / x.qtd) : 0; x.qtd = r3(x.qtd - tira); x.valor = r2(Math.max(0, num(x.valor) - unit * tira)); falta = r3(falta - tira); }
        vp.itens = (vp.itens || []).filter((x: any) => x.qtd > 0); }
    }
    dados.vendasPendentes = dados.vendasPendentes.filter((vp: any) => vp.origem !== TIPO || (vp.itens || []).length);
  }
}

// Cursor: quantos pedidos de cada lista já foram vistos. Guardado como JSON em pdv_integracoes.cursor_ate.
function lerCursor(s: any): Record<string, number> { try { const o = JSON.parse(String(s || "{}")); return o && typeof o === "object" ? o : {}; } catch { return {}; } }
const inicioLista = (cur: Record<string, number>, k: string) => Math.max(0, (Number(cur[k]) || 0) - MARGEM);
/*</LOGICA>*/

// ---------------- cliente da API ----------------
let REQS = 0;
async function api(host: string, key: string, path: string, tentativa = 0): Promise<any> {
  REQS++;
  const r = await fetch(host + path, { headers: { "User-Agent": UA, Accept: "application/json", "Content-Type": "application/json", "Auth-Token": key } });
  if (r.status === 429 && tentativa < 2) { await sleep(5000 * (tentativa + 1)); return api(host, key, path, tentativa + 1); }
  if ((r.status === 500 || r.status === 502 || r.status === 503 || r.status === 504) && tentativa < 2) { await sleep(1500 * (tentativa + 1)); return api(host, key, path, tentativa + 1); }
  const txt = await r.text(); let b: any = null; try { b = JSON.parse(txt); } catch { b = txt; }
  if (r.status === 400 && b && b.erro && /nenhum .* encontrad/i.test(String((b.descricao || []).join(" ")))) return [];   // lista acabou
  if (!r.ok) { const msg = typeof b === "string" ? (r.status === 403 ? "token recusado (confira o Api token no painel)" : b) : (b && ((b.descricao || []).join(" ") || b.message)) || "erro"; throw new Error(path.split("/").slice(0, 2).join("/") + " " + r.status + ": " + String(msg).slice(0, 200)); }
  return b;
}
// lê uma lista a partir de "ini" até o fim. Cada item ganha _pos (posição na lista) para o cursor não pular o que ficou sem processar.
async function lerLista(host: string, key: string, base: string, ini: number) {
  const out: any[] = []; let off = ini;
  for (let i = 0; i < 40; i++) { const b = await api(host, key, base + off); const arr = Array.isArray(b) ? b : []; if (!arr.length) break; arr.forEach((x: any, j: number) => { x._pos = off + j; out.push(x); }); off += arr.length; }
  return { itens: out, fim: off };
}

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
// Só grava em cima do que acabou de LER: leitura com erro ou sem o restaurante não grava nada.
// Aplicar a mudança num objeto vazio e gravar apagaria o restaurante inteiro. A trava de versão vai sempre.
async function salvar(orgId: string, mutar: (d: any) => void) {
  for (let i = 0; i < 4; i++) {
    const { data: cur, error } = await admin.from("organizacoes").select("dados, atualizado_em").eq("id", orgId).maybeSingle();
    if (error || !cur || !cur.dados || typeof cur.dados !== "object" || Array.isArray(cur.dados)) { await sleep(300); continue; }
    const dados = cur.dados;
    mutar(dados);
    let q = admin.from("organizacoes").update({ dados, atualizado_em: new Date().toISOString() }).eq("id", orgId);
    q = cur.atualizado_em ? q.eq("atualizado_em", cur.atualizado_em) : q.is("atualizado_em", null);
    const { data: ok } = await q.select("id").maybeSingle();
    if (ok) return true;
    await sleep(300);
  }
  return false;
}

// ---------------- sync ----------------
async function sync(orgId: string, por: string) {
  const { data: cfg } = await admin.from("pdv_integracoes").select("*").eq("org_id", orgId).maybeSingle();
  if (!cfg || cfg.tipo !== TIPO) throw new Error(NOME_PDV + " não configurado para este restaurante");
  if (!cfg.ativo) return { ok: true, pulado: "integração desligada" };
  const { data: lock } = await admin.from("pdv_integracoes").update({ rodando_desde: new Date().toISOString() }).eq("org_id", orgId).or(`rodando_desde.is.null,rodando_desde.lt.${new Date(Date.now() - 4 * 60 * 1000).toISOString()}`).select("org_id").maybeSingle();
  if (!lock) return { ok: true, pulado: "já há uma sincronização em andamento", novos: 0, restantes: cfg.pendentes || 0 };
  try { return await syncInterno(orgId, por, cfg); }
  finally { await admin.from("pdv_integracoes").update({ rodando_desde: null }).eq("org_id", orgId); }
}
async function vistosDe(orgId: string, ids: number[]) {
  const vistos = new Map<number, boolean>();
  for (let i = 0; i < ids.length; i += 500) { const { data, error } = await admin.from("pdv_pedidos").select("pedido_id, contado").eq("org_id", orgId).in("pedido_id", ids.slice(i, i + 500)); if (error) throw new Error("pdv_pedidos: " + error.message); (data || []).forEach((x: any) => vistos.set(Number(x.pedido_id), x.contado !== false)); }
  return vistos;
}
async function syncInterno(orgId: string, por: string, cfg: any) {
  const ini = Date.now(); REQS = 0; const key = cfg.client_secret; const host = cfg.host || HOST_PADRAO; const diaVira = Number(cfg.dia_vira) || 0;
  const desde = String(cfg.desde || isoLocal(new Date()).slice(0, 10));
  const cursor = lerCursor(cfg.cursor_ate); const novoCursor: Record<string, number> = { ...cursor };
  const semTempo = () => Date.now() - ini > TEMPO_MS || REQS >= MAX_REQ;

  // 1) listas: vendas, cancelados e fechamentos de mesa (só a ponta de cada uma)
  const listas: Record<string, any[]> = {}; const fins: Record<string, number> = {};
  for (const st of [...STATUS_VENDA, ...STATUS_CANC]) { const l = await lerLista(host, key, `/pedidos/${st}/`, inicioLista(cursor, st)); listas[st] = l.itens; fins[st] = l.fim; }
  const fl = await lerLista(host, key, "/fechamentos/EFE/fec_datacadastral/ASC/", inicioLista(cursor, "FEC")); listas.FEC = fl.itens; fins.FEC = fl.fim;

  const noPeriodo = (dh: string) => dataNegocio(dh, diaVira) >= desde;
  const vendaIds = new Set<number>(); const cands: any[] = [];
  for (const st of STATUS_VENDA) for (const p of listas[st]) { const id = Number(p.ped_id); if (!id || vendaIds.has(id) || ehMesa(p) || !noPeriodo(p.ped_datacadastral)) continue; vendaIds.add(id); cands.push({ st, p }); }
  const cancs = STATUS_CANC.flatMap((st) => listas[st].map((p: any) => ({ st, p }))).filter((x) => Number(x.p.ped_id) && noPeriodo(x.p.ped_datacadastral));
  const fecs = listas.FEC.filter((f: any) => Number(f.fec_id) && noPeriodo(f.fec_datacadastral));
  const vistos = await vistosDe(orgId, [...cands.map((x) => Number(x.p.ped_id)), ...cancs.map((x) => Number(x.p.ped_id)), ...fecs.map((f: any) => -Number(f.fec_id))]);

  // 2) detalhes só do que é novo (ou do que precisa ser estornado). Se o tempo acabar, o cursor para antes do primeiro que ficou de fora.
  const vendas: any[] = []; const semDetalhe: any[] = []; const travaPos: Record<string, number> = {};
  const trava = (lista: string, pos: number) => { travaPos[lista] = Math.min(travaPos[lista] ?? Infinity, pos); };
  for (const { st, p } of cands) { const id = Number(p.ped_id); if (vistos.has(id)) continue;
    if (semTempo()) { trava(st, p._pos); continue; }
    const pc = await api(host, key, "/pedido_completo/" + id); if (ehMesa(pc)) continue; vendas.push(venda(pc, 1, diaVira)); }
  for (const { st, p } of cancs) { const id = Number(p.ped_id); const v = vistos.get(id);
    if (v === undefined) { semDetalhe.push({ org_id: orgId, pedido_id: id, data: dataNegocio(p.ped_datacadastral, diaVira), status: st, tipo: String(p.ped_tipo || ""), origem: TIPO, total: 0, recebido: 0, servico: 0, assinatura: null, contado: false, pago: false, criado_em_loja: String(p.ped_datacadastral || ""), itens: 0 }); continue; }
    if (!v) continue;                                                  // já registrado como não contado
    if (semTempo()) { trava(st, p._pos); continue; }
    const pc = await api(host, key, "/pedido_completo/" + id); vendas.push(venda(pc, -1, diaVira)); }
  for (const f of fecs) { if (vistos.has(-Number(f.fec_id))) continue;
    if (semTempo()) { trava("FEC", f._pos); continue; }
    const peds: any[] = []; for (const id of idsFechamento(f)) { try { peds.push(await api(host, key, "/pedido_completo/" + id)); } catch (_e) { /* pedido sumiu: o fechamento entra sem esses itens */ } }
    vendas.push(vendaFechamento(f, peds, 1, diaVira)); }
  for (const k of Object.keys(fins)) novoCursor[k] = Math.min(fins[k], travaPos[k] ?? Infinity);

  // 3) grava
  const res = processar(vendas, orgId);
  if (res.novos || res.estornos) { const ok = await salvar(orgId, (dados: any) => aplicar(dados, res)); if (!ok) throw new Error("conflito ao gravar no restaurante; tente de novo"); }
  const rows = [...res.rows, ...semDetalhe];
  for (let i = 0; i < rows.length; i += 400) { const { error } = await admin.from("pdv_pedidos").upsert(rows.slice(i, i + 400), { onConflict: "org_id,pedido_id" }); if (error) throw new Error("pdv_pedidos: " + error.message); }
  const chaves = [...res.porDiaProd.values()].filter((c: any) => Math.abs(c.qtd) > 0.0005 || Math.abs(c.valor) > 0.005); const dd = [...new Set(chaves.map((c: any) => c.data))];
  if (chaves.length) {
    const { data: ex } = await admin.from("pdv_vendas_produto").select("data,produto_id,qtd,valor").eq("org_id", orgId).in("data", dd);
    const exMap = new Map((ex || []).map((r: any) => [r.data + "|" + r.produto_id, r]));
    const up = chaves.map((c: any) => { const pid = String(c.produto_id).slice(0, 120); const e: any = exMap.get(c.data + "|" + pid); return { org_id: orgId, data: c.data, produto_id: pid, nome: String(c.nome).slice(0, 120), categoria: String(c.cat || "").slice(0, 80), qtd: r3(Math.max(0, c.qtd + (e ? num(e.qtd) : 0))), valor: r2(Math.max(0, c.valor + (e ? num(e.valor) : 0))), pdv: TIPO, atualizado_em: new Date().toISOString() }; });
    for (let i = 0; i < up.length; i += 400) { const { error } = await admin.from("pdv_vendas_produto").upsert(up.slice(i, i + 400), { onConflict: "org_id,data,produto_id" }); if (error) throw new Error("pdv_vendas_produto: " + error.message); }
  }
  const restantes = Object.keys(travaPos).length ? 1 : 0;
  const resumo = { em: new Date().toISOString(), por, lidos: Object.values(listas).reduce((s, l) => s + l.length, 0), novos: res.novos, estornos: res.estornos, recebido: res.recebido, itens: res.itens, restantes, dias: [...res.porDiaItem.keys()].sort(), porMeio: Object.fromEntries(Object.entries(res.porForma).map(([k, v]) => [formaInfo(k).sub, v])), porTipo: res.porTipo, reqs: REQS, ms: Date.now() - ini };
  const log = Array.isArray(cfg.log) ? cfg.log : []; log.unshift(resumo); if (log.length > 40) log.length = 40;
  await admin.from("pdv_integracoes").update({ cursor_ate: JSON.stringify(novoCursor), ultimo_sync: new Date().toISOString(), ultimo_erro: null, pendentes: restantes, log }).eq("org_id", orgId);
  return { ok: true, ...resumo, aviso: restantes ? "Ainda há pedidos para importar: a sincronização automática continua em 15 minutos, ou clique de novo." : "" };
}

async function diagnostico(orgId: string) {
  const { data: cfg } = await admin.from("pdv_integracoes").select("*").eq("org_id", orgId).maybeSingle();
  if (!cfg || cfg.tipo !== TIPO) throw new Error(NOME_PDV + " não configurado");
  const key = cfg.client_secret; const host = cfg.host || HOST_PADRAO;
  const est = await api(host, key, "/estabelecimento/pagamentos");
  const aceita = Object.keys(est || {}).filter((k) => k.startsWith("est_aceita_") && est[k] === true).map((k) => k.replace("est_aceita_", ""));
  const status: Record<string, { n: number; ultimo: string }> = {};
  const horas: Record<string, number> = {}; const tipos: Record<string, number> = {}; const formas: Record<string, number> = {};
  const limite = isoLocal(new Date(Date.now() - 7 * 86400000)).replace("T", " ");
  for (const st of [...STATUS_VENDA, ...STATUS_CANC, "ABE", "PEN", "ACE", "PRE"]) {
    const cur = lerCursor(cfg.cursor_ate); const l = await lerLista(host, key, `/pedidos/${st}/`, inicioLista(cur, st));
    const ult = l.itens.reduce((m: string, p: any) => (String(p.ped_datacadastral) > m ? String(p.ped_datacadastral) : m), "");
    status[st] = { n: l.fim, ultimo: ult };
    if (STATUS_VENDA.includes(st)) for (const p of l.itens) { if (String(p.ped_datacadastral) < limite) continue; const h = String(p.ped_datacadastral || "").slice(11, 13); horas[h] = (horas[h] || 0) + 1; tipos[String(p.ped_tipo)] = (tipos[String(p.ped_tipo)] || 0) + 1; const f = formaInfo(String(p.ped_formapagamento)).sub; formas[f] = (formas[f] || 0) + 1; }
  }
  return { ok: true, loja: cfg.loja || ("estabelecimento " + (est.est_id || "")), fuso: est.est_gmt || "-03:00", aceita, status, por_hora: Object.fromEntries(Object.entries(horas).sort()), tipos, formas_7d: formas };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: true, fn: "deeliv-sync" });
  const body = await req.json().catch(() => ({}));
  const acao = String(body.acao || "status");
  try {
    if (acao === "cron") {
      if (!CRON_SECRET || req.headers.get("x-cron") !== CRON_SECRET) return json({ erro: "não autorizado" }, 401);
      const { data: ativos } = await admin.from("pdv_integracoes").select("org_id").eq("ativo", true).eq("tipo", TIPO);
      const out: any[] = [];
      for (const r of (ativos || [])) { try { const x: any = await sync(r.org_id, "cron"); out.push({ org: r.org_id, novos: x.novos, estornos: x.estornos, restantes: x.restantes, pulado: x.pulado }); } catch (e) { await admin.from("pdv_integracoes").update({ ultimo_erro: String((e as Error).message).slice(0, 400), rodando_desde: null }).eq("org_id", r.org_id); out.push({ org: r.org_id, erro: String((e as Error).message) }); } }
      return json({ ok: true, rodadas: out });
    }
    const orgId = String(body.orgId || ""); if (!orgId) return json({ erro: "orgId obrigatório" }, 400);
    const user = await usuarioAutorizado(req, orgId); if (!user) return json({ erro: "não autorizado" }, 401);

    if (acao === "status") {
      const { data: cfg } = await admin.from("pdv_integracoes").select("org_id, tipo, ativo, desde, ultimo_sync, ultimo_erro, pendentes, log, loja, dia_vira, client_id").eq("org_id", orgId).maybeSingle();
      const { count } = await admin.from("pdv_pedidos").select("pedido_id", { count: "exact", head: true }).eq("org_id", orgId).eq("contado", true);
      return json({ ok: true, cfg: cfg && cfg.tipo === TIPO ? cfg : null, outroPdv: cfg && cfg.tipo !== TIPO ? cfg.tipo : null, pedidos: count || 0 });
    }
    if (acao === "config") {
      const { data: atual } = await admin.from("pdv_integracoes").select("*").eq("org_id", orgId).maybeSingle();
      const key = String(body.token || "").trim() || (atual && atual.tipo === TIPO ? atual.client_secret : "") || "";
      if (key.length < 20) return json({ erro: "Informe o Api token do " + NOME_PDV + " (Portal › Estabelecimento › Integrações & PDVs)" }, 400);
      const host = (atual && atual.tipo === TIPO && atual.host) || HOST_PADRAO;
      const est = await api(host, key, "/estabelecimento/pagamentos");
      if (!est || !est.est_id) throw new Error("o token não devolveu o estabelecimento");
      const nomeLoja = String(body.loja || "").trim() || (atual && atual.tipo === TIPO && atual.loja) || "";
      const row: any = { org_id: orgId, tipo: TIPO, host, client_id: String(est.est_id), client_secret: key, ativo: body.ativo === false ? false : true, loja: nomeLoja, ambiente: "producao", fuso: String(est.est_gmt || "-03:00"), ultimo_erro: null, horas_ajuste: 0 };
      if (body.desde) row.desde = String(body.desde).slice(0, 10); else if (!atual || atual.tipo !== TIPO) row.desde = isoLocal(new Date()).slice(0, 8) + "01";
      if (body.dia_vira != null) row.dia_vira = Number(body.dia_vira) || 0;
      if (!atual || atual.tipo !== TIPO) { row.cursor_ate = null; row.pendentes = 0; row.log = []; }
      const { error } = await admin.from("pdv_integracoes").upsert(row, { onConflict: "org_id" });
      if (error) throw new Error(error.message);
      await salvar(orgId, (d: any) => { d.fin = d.fin || {}; d.fin.pdvNome = NOME_PDV; d.fin.pdvTipo = TIPO; });
      return json({ ok: true, loja: row.loja, estabelecimento: row.client_id, desde: row.desde || (atual && atual.desde) || null, ativo: row.ativo });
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
      const ok = await salvar(orgId, (d: any) => { d.lancamentos = (d.lancamentos || []).filter((l: any) => !l.fromDeeliv); d.vendasPendentes = (d.vendasPendentes || []).filter((v: any) => v.origem !== TIPO); });
      if (!ok) throw new Error("conflito ao gravar");
      await admin.from("pdv_pedidos").delete().eq("org_id", orgId); await admin.from("pdv_vendas_produto").delete().eq("org_id", orgId);
      await admin.from("pdv_integracoes").update({ cursor_ate: null, pendentes: 0, ultimo_erro: null }).eq("org_id", orgId);
      return json({ ok: true, aviso: "Dados do " + NOME_PDV + " apagados do Flow. A próxima sincronização importa tudo de novo desde a data inicial (as baixas de estoque já feitas não são desfeitas)." });
    }
    if (acao === "sync") {
      try { return json(await sync(orgId, user.email || "app")); }
      catch (e) { await admin.from("pdv_integracoes").update({ ultimo_erro: String((e as Error).message).slice(0, 400), rodando_desde: null }).eq("org_id", orgId); throw e; }
    }
    return json({ erro: "ação desconhecida" }, 400);
  } catch (e) { return json({ ok: false, erro: String((e as Error).message || e) }, 500); }
});
