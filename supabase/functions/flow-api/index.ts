// ============================================================================
// Flow API · v1  ·  Edge Function (Supabase / Deno)
// ----------------------------------------------------------------------------
// API pública do Flow. Cada restaurante usa um TOKEN próprio (gerado no painel
// admin, tabela public.flow_api_keys). A função valida o token, descobre de qual
// organização é, e só mexe naquele restaurante.
//
// Endpoints (prefixo: /functions/v1/flow-api):
//   POST /v1/lancamentos   -> lança uma venda/compra (entrada de dados)
//   POST /v1/produtos      -> cria/atualiza um produto
//   GET  /v1/lancamentos   -> lista lançamentos (filtro ?de=YYYY-MM-DD&ate=...)
//   GET  /v1/resumo        -> faturamento, CMV e lucro do mês (?mes=YYYY-MM)
//   GET  /v1/produtos      -> lista de produtos/preços
//   POST /v1/vendas        -> vendas por prato vindas do PDV (qualquer sistema): {data, itens:[{codigo|nome, qtd}], receitas:[{forma, valor}], chave}
//                             'itens' e/ou 'receitas': só 'receitas' grava a receita do dia, sem lote e sem baixa de estoque
//                             o Flow casa com a ficha técnica (código no PDV, vínculo salvo ou nome) e dá baixa no estoque
//                             'servico' (opcional, >= 0): total BRUTO da taxa de serviço do dia (a gorjeta do salão). O total pago de 'receitas'
//                             já inclui essa taxa e fica como está; a API lança uma DESPESA em Mão-de-Obra › Taxa de Serviço =
//                             servico × pct / 100, com pct = fin.servicoRepassePct (padrão 90; faixa 0–100; 0 não lança). A despesa leva
//                             a mesma 'chave': reenviar a chave troca receita e despesa juntas. A resposta traz 'servicoRepasse' (valor lançado)
//   GET  /v1/fichas        -> pratos (fichas técnicas) com código no PDV, para o integrador mapear
//
// Autenticação: header  Authorization: Bearer <TOKEN>   (ou ?token=<TOKEN>)
// ============================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// service_role: ignora o RLS. Fica SÓ no servidor, nunca é exposto ao cliente.
const admin = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (msg: string, status = 400) => json({ ok: false, erro: msg }, status);

function uid() {
  return "x" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}
function grupoTipo(dados: any, grupo: string): string {
  const c = dados?.categorias?.[grupo];
  if (c?.tipo) return c.tipo;
  return grupo === "Receita" ? "receita" : "despesa";
}

// Lê o token, retorna { org, dados } ou null.
async function autenticar(req: Request) {
  const url = new URL(req.url);
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const token = bearer || url.searchParams.get("token") || "";
  if (!token) return null;
  const { data } = await admin
    .from("flow_api_keys")
    .select("org_id, revogado")
    .eq("token", token)
    .maybeSingle();
  if (!data || data.revogado) return null;
  const { data: org } = await admin
    .from("organizacoes")
    .select("id, nome, status, dados, atualizado_em")
    .eq("id", data.org_id)
    .maybeSingle();
  if (!org) return null;
  return org;
}

// Grava as alterações no dados do restaurante com trava de versão (evita
// sobrescrever quem edita no app ao mesmo tempo). Tenta de novo em conflito.
// Só grava em cima do que acabou de LER: leitura com erro ou sem o restaurante não
// grava nada. Aplicar a mudança num objeto vazio e gravar apagaria o restaurante inteiro.
async function salvar(orgId: string, mutar: (d: any) => void) {
  for (let i = 0; i < 3; i++) {
    const { data: cur, error } = await admin
      .from("organizacoes").select("dados, atualizado_em").eq("id", orgId).maybeSingle();
    if (error || !cur || !cur.dados || typeof cur.dados !== "object" || Array.isArray(cur.dados)) {
      await new Promise((r) => setTimeout(r, 300));   // leitura falhou: espera e lê de novo
      continue;
    }
    const dados = cur.dados;
    mutar(dados);
    const agora = new Date().toISOString();
    let q = admin.from("organizacoes").update({ dados, atualizado_em: agora }).eq("id", orgId);
    q = cur.atualizado_em ? q.eq("atualizado_em", cur.atualizado_em) : q.is("atualizado_em", null);   // sempre com a trava
    const { data: ok } = await q.select("id").maybeSingle();
    if (ok) return true;              // gravou
  }                                   // conflito: relê e tenta de novo
  return false;
}

/*<LOGICA>*/
// Regras do POST /v1/vendas, sem rede nem banco (testadas em tools/testes/flow-api-vendas.test.mjs).
// Aceita itens (baixa de estoque), receitas (receita do dia por forma de pagamento) ou os dois. Sem itens, só a
// receita entra: nenhum lote em vendasPendentes e nada em _apiChaves (que marca lote já baixado).
function validarVendas(b: any, hoje: string): any {
  b = b && typeof b === "object" ? b : {};
  const data = String(b.data || hoje).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: "Informe 'data' no formato YYYY-MM-DD." };
  // 'servico' opcional: ausente (ou null) = como antes; presente tem de ser número >= 0, em centavos.
  let servico = 0;
  if (b.servico !== undefined && b.servico !== null) {
    const bruto = typeof b.servico === "number" || (typeof b.servico === "string" && b.servico.trim() !== "") ? Number(b.servico) : NaN;
    if (!isFinite(bruto) || bruto < 0) return { erro: "'servico' deve ser um número maior ou igual a zero (total bruto da taxa de serviço do dia)." };
    servico = Math.round(bruto * 100) / 100;
  }
  const itensIn = Array.isArray(b.itens) ? b.itens : [];
  const itens = itensIn.map((it: any) => ({
    codigo: String(it?.codigo ?? it?.sku ?? it?.id ?? "").trim().slice(0, 40),
    nome: String(it?.nome ?? it?.descricao ?? it?.produto ?? "").trim().slice(0, 120),
    qtd: Number(it?.qtd ?? it?.quantidade ?? 0),
    valor: Number(it?.valor ?? it?.total ?? 0) || 0,
  })).filter((it: any) => (it.codigo || it.nome) && isFinite(it.qtd) && it.qtd > 0);
  const receitasIn = Array.isArray(b.receitas) ? b.receitas : [];
  const receitas = receitasIn.filter((r: any) => r && isFinite(Number(r.valor)) && Math.round(Number(r.valor) * 100) / 100 > 0);
  if (!itens.length && !receitas.length) {
    return { erro: "Envie 'itens' com {codigo ou nome, qtd} e/ou 'receitas' com {forma, valor} maior que zero." };
  }
  const chave = b.chave ? String(b.chave).slice(0, 80) : "";
  return { data, itens, receitas, chave, servico };
}

// Aplica a venda no dados do restaurante (pode rodar de novo em conflito de gravação: parte sempre do dados lido).
function aplicarVendas(d: any, b: any, v: any, uid: () => string): any {
  const { data, itens, receitas, chave, servico } = v;
  const norm = (x: any) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  let nLanc = 0, loteStatus = itens.length ? "novo" : "sem_lote";
  let lote: any = null;
  d.vendasPendentes = Array.isArray(d.vendasPendentes) ? d.vendasPendentes : [];
  d.lancamentos = Array.isArray(d.lancamentos) ? d.lancamentos : [];
  d.fin = d.fin || {}; if (!Array.isArray(d.fin.meios)) d.fin.meios = [];
  if (b.pdv && !d.fin.pdvNome) d.fin.pdvNome = String(b.pdv).slice(0, 40);
  if (itens.length) {
    lote = { id: uid(), data, pdv: String(b.pdv || "").slice(0, 40), origem: "api", recebidoEm: new Date().toISOString(), itens };
    d._apiChaves = Array.isArray(d._apiChaves) ? d._apiChaves : [];
    if (chave) {
      lote.chave = chave;
      const idx = d.vendasPendentes.findIndex((x: any) => x.chave === chave);
      if (idx >= 0) { d.vendasPendentes[idx] = lote; loteStatus = "substituido"; }
      else if (d._apiChaves.includes(chave)) { loteStatus = "ja_baixado"; }
      else d.vendasPendentes.push(lote);
      if (!d._apiChaves.includes(chave)) d._apiChaves.push(chave);
      if (d._apiChaves.length > 600) d._apiChaves = d._apiChaves.slice(-600);
    } else d.vendasPendentes.push(lote);
  }
  // Reenviar a MESMA chave atualiza a receita daquele dia (não duplica) SEM recriar: o lançamento da mesma forma/meio
  // mantém id, conciliação (conc, concPartes) e baixas. Forma que sumiu no reenvio é removida; forma nova é criada.
  const anteriores: any[] = chave ? d.lancamentos.filter((l: any) => l.apiChave === chave) : [];
  const usados = new Set<any>();
  const casar = (pred: (l: any) => boolean) => { const p = anteriores.find((l: any) => !usados.has(l) && pred(l)); if (p) usados.add(p); return p; };
  const temBaixa = (l: any) => !!(l.conc || (Array.isArray(l.concPartes) && l.concPartes.length) || (Array.isArray(l.liquidacoes) && l.liquidacoes.some((q: any) => q && (q.pago || q.conc))));
  // Valor mudou: com baixa/conciliação o lançamento fica como está (só o valor e um aviso visível); sem elas, as parcelas
  // são zeradas e o app recalcula pelo prazo do meio (liqAplicada:false), se o lançamento nasceu com essa marca.
  const atualizar = (l: any, valor: number, desc: string) => {
    if (Math.round((Number(l.valor) || 0) * 100) !== Math.round(valor * 100)) {
      if (temBaixa(l)) { if (l.apiValorAnterior == null) l.apiValorAnterior = Number(l.valor) || 0; }
      else if (l.liqAplicada === true) { delete l.liquidacoes; l.liqAplicada = false; }
      l.valor = valor;
    }
    l.data = data;
    l.descricao = desc + (l.apiValorAnterior != null && temBaixa(l) ? " · valor mudou após conciliar (era " + Number(l.apiValorAnterior).toFixed(2).replace(".", ",") + ")" : "");
  };
  const novos: any[] = [];
  for (const r of receitas) {
    const valor = Math.round((Number(r.valor) || 0) * 100) / 100; if (!(valor > 0)) continue;
    const nome = String(r.forma || "Outras Receitas").trim().slice(0, 40) || "Outras Receitas";
    let meio = d.fin.meios.find((m: any) => norm(m.nome) === norm(nome));
    if (!meio) { meio = { id: "mr" + uid(), nome, tipo: "Outros", taxa: 0, prazo: 0, fromApi: true }; d.fin.meios.push(meio); }
    const desc = "Vendas " + (b.pdv ? b.pdv + " " : "") + data;
    const ant = chave ? casar((l: any) => !l.servicoRepasse && l.meioId === meio.id) : null;
    if (ant) {
      atualizar(ant, valor, desc); ant.sub = meio.nome; ant.forma = meio.nome;
      if (Number(r.pedidos) > 0) ant.nPedidos = Number(r.pedidos); else delete ant.nPedidos;
      nLanc++; continue;
    }
    // liqAplicada:false = o app aplica o prazo/taxa do meio uma vez (só lançamentos novos da API; os antigos não têm a chave)
    const l: any = { id: uid(), data, grupo: "Receita", sub: meio.nome, descricao: desc, valor, forma: meio.nome, meioId: meio.id, fornecedor: "", fromApi: true, liqAplicada: false };
    if (chave) l.apiChave = chave; if (Number(r.pedidos) > 0) l.nPedidos = Number(r.pedidos);
    novos.push(l); nLanc++;
  }
  // Taxa de serviço: a receita fica inteira; o repasse à equipe vira despesa (à vista, na data do dia, sem parcela:
  // o DRE lê pela competência e o Fluxo de Caixa lê a saída no mesmo dia). Forma "Dinheiro" existe nas duas pontas.
  let servicoRepasse = 0;
  const pctIn = d.fin.servicoRepassePct;
  const pctNum = pctIn === undefined || pctIn === null || (typeof pctIn === "string" && pctIn.trim() === "") ? NaN : Number(pctIn);
  const pct = isFinite(pctNum) && pctNum >= 0 && pctNum <= 100 ? pctNum : 90;
  if (servico > 0 && pct > 0) {
    const valor = Math.round(Math.round(servico * 100) * pct / 100) / 100;
    if (valor > 0) {
      const desc = "Taxa de serviço repassada à equipe · " + (b.pdv ? b.pdv + " " : "") + data;
      const ant = chave ? casar((l: any) => !!l.servicoRepasse) : null;
      if (ant) atualizar(ant, valor, desc);
      else {
        const l: any = { id: uid(), data, grupo: "Mão-de-Obra", sub: "Taxa de Serviço", descricao: desc, valor, forma: "Dinheiro", fornecedor: "", fromApi: true, servicoRepasse: true };
        if (chave) l.apiChave = chave;
        novos.push(l);
      }
      servicoRepasse = valor;
    }
  }
  if (chave) d.lancamentos = d.lancamentos.filter((l: any) => l.apiChave !== chave || usados.has(l));
  for (const l of novos) d.lancamentos.push(l);
  return { lote, loteStatus, nLanc, servicoRepasse };
}
/*</LOGICA>*/

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url);
  // rota = tudo depois de /flow-api
  const rota = url.pathname.replace(/^.*\/flow-api/, "").replace(/\/+$/, "") || "/";

  const org: any = await autenticar(req);
  if (!org) return erro("Token inválido ou ausente.", 401);
  if (org.status === "suspenso") return erro("Acesso suspenso para este restaurante.", 403);
  const dados = org.dados || {};

  try {
    // ---------------- ENTRADA: lançar venda/compra ----------------
    if (req.method === "POST" && rota === "/v1/lancamentos") {
      const b = await req.json().catch(() => ({}));
      const valor = Number(b.valor);
      if (!isFinite(valor)) return erro("Informe 'valor' numérico.");
      // atalho: tipo:'venda' -> Receita ; senão usa grupo/sub informados
      let grupo = b.grupo, sub = b.sub;
      if (b.tipo === "venda") { grupo = "Receita"; sub = sub || b.forma || "Outras Receitas"; }
      if (b.tipo === "compra") { grupo = "CMV"; sub = sub || "Entrada de Produtos"; }
      if (!grupo) return erro("Informe 'grupo' (ex.: Receita, CMV) ou 'tipo' (venda/compra).");
      const lanc = {
        id: uid(),
        data: (b.data || new Date().toISOString().slice(0, 10)),
        grupo, sub: sub || "",
        descricao: b.descricao || (b.tipo === "venda" ? "Venda (API)" : "Lançamento (API)"),
        valor, forma: b.forma || "", fornecedor: b.fornecedor || "",
      };
      const ok = await salvar(org.id, (d: any) => { d.lancamentos = d.lancamentos || []; d.lancamentos.push(lanc); });
      if (!ok) return erro("Não foi possível gravar (tente de novo).", 409);
      return json({ ok: true, lancamento: lanc });
    }

    // ---------------- ENTRADA: vendas por prato (PDV) ----------------
    // Fica em dados.vendasPendentes; o app processa ao abrir o Estoque: acha a ficha, explode a ficha técnica
    // até os itens com estoque (subprodutos ou brutos) e baixa no armazém de vendas. Item sem ficha fica
    // aguardando vínculo na tela "Baixa por vendas" (vincula uma vez, as próximas entram sozinhas).
    if (req.method === "POST" && rota === "/v1/vendas") {
      const b = await req.json().catch(() => ({}));
      const v = validarVendas(b, new Date().toISOString().slice(0, 10));
      if (v.erro) return erro(v.erro);
      // Resultado da última tentativa de gravar (o salvar() pode repetir a mutação em conflito).
      let res: any = null;
      const ok = await salvar(org.id, (d: any) => { res = aplicarVendas(d, b, v, uid); });
      if (!ok) return erro("Não foi possível gravar (tente de novo).", 409);
      return json({
        ok: true, lote: res.lote ? res.lote.id : null, loteStatus: res.loteStatus, itens: v.itens.length, receitas: res.nLanc, servicoRepasse: res.servicoRepasse,
        aviso: res.lote
          ? "As baixas de estoque acontecem quando o restaurante abre o Flow; itens sem ficha vinculada ficam aguardando na aba Baixa por vendas."
          : "Só a receita do dia foi gravada. Sem 'itens', nenhuma baixa de estoque é criada.",
      });
    }

    // ---------------- SAÍDA: fichas técnicas (pratos) ----------------
    if (req.method === "GET" && rota === "/v1/fichas") {
      const lista = Object.values(dados.fichas || {}).map((f: any) => ({ id: f.id, nome: f.nome, categoria: f.cat || "", codigo_pdv: f.codPdv || "", preco_venda: f.precoVenda || 0 }));
      return json({ ok: true, total: lista.length, fichas: lista });
    }

    // ---------------- ENTRADA: criar/atualizar produto ----------------
    if (req.method === "POST" && rota === "/v1/produtos") {
      const b = await req.json().catch(() => ({}));
      const nome = (b.nome || "").trim();
      if (!nome) return erro("Informe 'nome' do produto.");
      const sub = (b.subcategoria || b.categoria || b.sub || "").trim();
      const item = {
        id: uid(), nome, cat: sub || "Mercearia", grupo: "CMV", sub: sub || "Mercearia",
        tipo: "pronto", uni: (b.unidade || b.uni || "un"),
        preco: Number(b.preco) || 0, qtd: Number(b.quantidade || b.qtd) || 1,
        fornecedor: b.fornecedor || "", noEstoque: true,
      };
      const ok = await salvar(org.id, (d: any) => {
        d.insumos = d.insumos || {};
        // atualiza se já existir produto com o mesmo nome (evita duplicar)
        const existente = Object.values(d.insumos).find((x: any) => x && x.tipo !== "preparado" && (x.nome || "").toLowerCase() === nome.toLowerCase()) as any;
        if (existente) { existente.preco = item.preco; existente.uni = item.uni; if (item.fornecedor) existente.fornecedor = item.fornecedor; if (sub) { existente.sub = sub; existente.cat = sub; existente.grupo = "CMV"; } item.id = existente.id; }
        else d.insumos[item.id] = item;
      });
      if (!ok) return erro("Não foi possível gravar (tente de novo).", 409);
      return json({ ok: true, produto: item });
    }

    // ---------------- SAÍDA: lançamentos por período ----------------
    if (req.method === "GET" && rota === "/v1/lancamentos") {
      const de = url.searchParams.get("de") || "0000-00-00";
      const ate = url.searchParams.get("ate") || "9999-99-99";
      const lista = (dados.lancamentos || [])
        .filter((l: any) => (l.data || "") >= de && (l.data || "") <= ate)
        .map((l: any) => ({ id: l.id, data: l.data, grupo: l.grupo, sub: l.sub, descricao: l.descricao, valor: l.valor, forma: l.forma, fornecedor: l.fornecedor }));
      return json({ ok: true, total: lista.length, lancamentos: lista });
    }

    // ---------------- SAÍDA: resumo do mês ----------------
    if (req.method === "GET" && rota === "/v1/resumo") {
      const mes = url.searchParams.get("mes") || new Date().toISOString().slice(0, 7);
      const doMes = (dados.lancamentos || []).filter((l: any) => (l.data || "").slice(0, 7) === mes);
      let faturamento = 0, cmv = 0, despesas = 0;
      for (const l of doMes) {
        const v = Number(l.valor) || 0;
        if (grupoTipo(dados, l.grupo) === "receita") faturamento += v;
        else { despesas += v; if (l.grupo === "CMV") cmv += v; }
      }
      const lucro = faturamento - despesas;
      const cmvPct = faturamento > 0 ? +(100 * cmv / faturamento).toFixed(2) : null;
      return json({ ok: true, mes, faturamento: +faturamento.toFixed(2), despesas: +despesas.toFixed(2), cmv_valor: +cmv.toFixed(2), cmv_pct: cmvPct, lucro: +lucro.toFixed(2), lancamentos_no_mes: doMes.length });
    }

    // ---------------- SAÍDA: produtos ----------------
    if (req.method === "GET" && rota === "/v1/produtos") {
      const lista = Object.values(dados.insumos || {})
        .filter((i: any) => i && i.tipo !== "preparado")
        .map((i: any) => ({ id: i.id, nome: i.nome, categoria: i.grupo || "CMV", subcategoria: i.sub || i.cat || "", preco: i.preco || 0, unidade: i.uni || "un", fornecedor: i.fornecedor || "" }));
      return json({ ok: true, total: lista.length, produtos: lista });
    }

    // ---------------- raiz: ping ----------------
    if (req.method === "GET" && (rota === "/" || rota === "/v1")) {
      return json({ ok: true, api: "Flow API v1", restaurante: dados?.conta?.restaurante || org.nome, endpoints: ["POST /v1/lancamentos", "POST /v1/vendas", "POST /v1/produtos", "GET /v1/lancamentos", "GET /v1/resumo", "GET /v1/produtos", "GET /v1/fichas"] });
    }

    return erro("Rota não encontrada: " + req.method + " " + rota, 404);
  } catch (e) {
    return erro("Erro interno: " + ((e as Error)?.message || e), 500);
  }
});
