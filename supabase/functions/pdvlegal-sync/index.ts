// ============================================================================
// pdvlegal-sync · Edge Function (Supabase / Deno)
// ----------------------------------------------------------------------------
// Puxa as vendas do PDV Legal e grava no JSON do restaurante, no mesmo formato das outras integrações de PDV:
//   · receita do dia por forma de pagamento -> dados.lancamentos (grupo Receita, 1 por dia e meio, pdvlegalKey "pl|data|meioId")
//   · vendas por produto                    -> dados.vendasPendentes (o app casa com a ficha e baixa o estoque) + pdv_vendas_produto
// API: https://api.pdvlegal.com.br (descrição em /swagger/v1/swagger.json). Cada filial tem credenciais próprias, só de leitura,
// em Administrativo › Filiais › Acesso API: client_id = código da filial, client_secret = token.
//
// Como a API funciona (testado em 17/12/2026):
//   · POST /token (form: grant_type=client_credentials, client_id, client_secret) -> access_token (JWT de 8 horas).
//   · GET /v1/venda?DataInicial&DataFinal&Filiais&Pagina&MaxRegistros   lista resumida pela data de recebimento, da mais nova
//                                             para a mais antiga; no máximo 10 dias por consulta e 100 vendas por página.
//   · GET /v1/venda/cupom/{codCupom}          a venda inteira: itens (quantidade em kg quando é por peso) e formas de pagamento.
//   · GET /v1/venda/totalporfilial            total do dia calculado pelo próprio PDV Legal (usado só para conferir).
//   · GET /v1/produtos                        catálogo (o grupo do produto vira a categoria do relatório).
//   · Limite: 60 requisições por minuto por filial. Datas na hora local da loja.
// Regras (conferidas com o total diário do próprio PDV Legal, ao centavo):
//   · A venda conta quando NÃO está estornada e o valor total é maior que zero.
//     "isCancelado" quer dizer "tem item cancelado", não "venda cancelada": a venda segue valendo pelos itens que sobraram.
//   · Item cancelado não conta. A receita é a soma das formas de pagamento (igual ao valor total da venda).
//   · Venda estornada depois de ter entrado é desfeita: sai da receita, do relatório e do que ainda não baixou estoque.
//   · Cada venda entra UMA vez (tabela pdv_pedidos, pedido_id = codCupom). O que entrou fica guardado (valor e formas)
//     para o estorno sair exatamente de onde entrou.
// Leitura incremental: cursor_ate guarda o último dia lido por inteiro; cada rodada relê os JANELA_DIAS dias anteriores
// (é quando os estornos acontecem) e segue até hoje. Na carga inicial anda em blocos e continua na rodada seguinte.
// Ações (POST JSON): {acao:'config'|'status'|'sync'|'diagnostico'|'relatorio'|'ligar'|'desligar'|'reprocessar'|'cron', orgId, ...}
// Auth: usuário logado do restaurante (JWT) ou cron (header x-cron = PDVLEGAL_CRON_SECRET ou SUITABLE_CRON_SECRET).
// Deploy (depois do merge): supabase functions deploy pdvlegal-sync --project-ref <ref> --use-api --no-verify-jwt
// ============================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CRON_SECRET = Deno.env.get("PDVLEGAL_CRON_SECRET") || Deno.env.get("SUITABLE_CRON_SECRET") || "";
const admin = createClient(SB_URL, SB_SERVICE);

const HOST_PADRAO = "https://api.pdvlegal.com.br";
const UA = "FlowLidera/1.0 (+https://flow.somoslidera.com.br)";
const PASSO_MS = 1050;        // espaço entre chamadas: o limite é de 60 por minuto por filial
const MAX_REQ = 90;           // por rodada
const TEMPO_MS = 100000;      // orçamento de tempo da rodada
const TIPO = "pdvlegal";
const NOME_PDV = "PDV Legal";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/*<LOGICA>*/
// ---------------- lógica pura (testada fora da função) ----------------
const JANELA_DIAS = 3;        // relê os últimos dias a cada rodada (estorno e venda recebida com atraso)
const DIAS_LISTA = 10;        // máximo de dias por consulta da lista
const uid = () => "x" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const num = (v: any) => { const n = Number(v); return isFinite(n) ? n : 0; };
const norm = (s: string) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const titulo = (s: string) => String(s || "").toLowerCase().replace(/(^|[\s\-\/])([a-zà-ú])/g, (_m, a, b) => a + b.toUpperCase()).trim();
const isoLocal = (d: Date) => new Date(d.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 19);
const somaDias = (iso: string, n: number) => { const d = new Date(iso.slice(0, 10) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function dataNegocio(dataHora: string, diaVira: number) {
  const d = new Date(String(dataHora || "").replace(" ", "T").slice(0, 19) + "Z"); if (isNaN(d.getTime())) return isoLocal(new Date()).slice(0, 10);
  d.setUTCHours(d.getUTCHours() - (diaVira || 0));
  return d.toISOString().slice(0, 10);
}
const temData = (s: any) => { const t = String(s || ""); return t.length >= 10 && !t.startsWith("0001") && !t.startsWith("1900"); };
// venda que conta: recebida, não estornada e com valor (ver as regras no cabeçalho)
const valida = (v: any) => !!v && temData(v.dtRecebimento) && v.isEstornado !== true && num(v.valorTotal) > 0.004;

// Forma de pagamento do PDV Legal -> nome e tipo do meio de recebimento no Flow.
// A classificação é o código de meio de pagamento da nota fiscal (01 dinheiro, 03 crédito, 04 débito, 17 PIX...).
const PRAZO_TIPO: Record<string, number> = { "Crédito": 30, "Débito": 1, "PIX": 0, "Dinheiro": 0, "Voucher": 30, "Marketplace": 30, "Empresa / convênio": 30 };
const CLASSES: Record<number, [string, string]> = {
  1: ["Dinheiro", "Dinheiro"], 2: ["Cheque", "Empresa / convênio"], 3: ["Cartão de Crédito", "Crédito"], 4: ["Cartão de Débito", "Débito"],
  5: ["Conta assinada", "Empresa / convênio"], 10: ["Vale-alimentação", "Voucher"], 11: ["Vale-refeição", "Voucher"], 12: ["Vale-presente", "Voucher"],
  13: ["Vale-combustível", "Voucher"], 15: ["Boleto", "Empresa / convênio"], 16: ["Depósito", "PIX"], 17: ["PIX", "PIX"], 18: ["Transferência", "PIX"],
  19: ["Pontos do cliente", "Voucher"], 20: ["PIX", "PIX"],
};
const GENERICO = /^(dinheiro|especie|credito|debito|pix|cartao( de)? (credito|debito)|vale( |-)?(refeicao|alimentacao)|cheque|boleto)$/;
function formaInfo(codigo: any, nome?: string, classe?: any) {
  const id = String(codigo == null || codigo === "" ? "0" : codigo); const lab = String(nome || "").trim(); const cl = CLASSES[Number(classe)];
  if (!cl) return { id, nome: lab ? titulo(lab) : "A conferir", tipo: "Dinheiro", sub: lab || "Não informada no PDV" };
  // nome genérico da loja ("CREDITO") vira o nome padrão do Flow; nome próprio ("CREDITO STONE") é mantido
  return { id, nome: !lab || GENERICO.test(norm(lab)) ? cl[0] : titulo(lab), tipo: cl[1], sub: lab || cl[0] };
}
function meioPara(dados: any, codigo: any, nome?: string, classe?: any) {
  dados.fin = dados.fin || {}; dados.fin.meios = Array.isArray(dados.fin.meios) ? dados.fin.meios : [];
  dados.fin.pdvlegalMeios = dados.fin.pdvlegalMeios || {}; dados.fin.pdvlegalFormas = Array.isArray(dados.fin.pdvlegalFormas) ? dados.fin.pdvlegalFormas : [];
  const info = formaInfo(codigo, nome, classe);
  if (!dados.fin.pdvlegalFormas.some((f: any) => f.id === info.id)) dados.fin.pdvlegalFormas.push({ id: info.id, nome: info.nome, tipo: info.tipo, sub: info.sub });
  const mId = dados.fin.pdvlegalMeios[info.id];
  let meio = mId ? dados.fin.meios.find((m: any) => m.id === mId) : null;
  if (meio) return meio;
  meio = dados.fin.meios.find((m: any) => norm(m.nome) === norm(info.nome));
  if (!meio) { meio = { id: "mr" + uid(), nome: info.nome, tipo: info.tipo, taxa: 0, prazo: PRAZO_TIPO[info.tipo] ?? 0, fromPdvLegal: true }; dados.fin.meios.push(meio); }
  dados.fin.pdvlegalMeios[info.id] = meio.id;
  dados.formasPagamento = Array.isArray(dados.formasPagamento) ? dados.formasPagamento : [];
  if (!dados.formasPagamento.some((x: string) => norm(x) === norm(meio.nome))) dados.formasPagamento.push(meio.nome);
  dados.categorias = dados.categorias || {}; dados.categorias.Receita = dados.categorias.Receita || { tipo: "receita", subs: [] };
  dados.categorias.Receita.subs = Array.isArray(dados.categorias.Receita.subs) ? dados.categorias.Receita.subs : [];
  if (!dados.categorias.Receita.subs.some((x: string) => norm(x) === norm(meio.nome))) dados.categorias.Receita.subs.push(meio.nome);
  return meio;
}

type Item = { codigo: string; nome: string; qtd: number; valor: number; cat: string };
type Pag = { codigo: string; label: string; classe: number; valor: number };
// Itens da venda, somados por produto. O código é o "código de venda" do produto (o número que o caixa digita);
// sem ele, vale o código interno. modo "atual": só o que não foi cancelado. modo "original": o que valia quando a venda
// foi recebida (o estorno marca todos os itens como cancelados; os cancelados ANTES do recebimento nunca contaram).
function itensVenda(d: any, modo: "atual" | "original", cats: Record<string, string>) {
  const m = new Map<string, Item>(); const rec = String(d.dtRecebimento || "").slice(0, 19);
  for (const it of (d.itens || [])) {
    const qtd = num(it.quantidade); if (!(qtd > 0)) continue;
    if (it.isCancelado === true) { if (modo === "atual") continue; const dc = String(it.dtCancelamento || "").slice(0, 19); if (!temData(dc) || !rec || dc <= rec) continue; }
    const ref = String(it.codRef == null ? "" : it.codRef).trim(); const codigo = ref && ref !== "0" ? ref : "id" + String(it.codProduto || "");
    const nome = String(it.nomeProduto || "").trim() || ("Produto " + codigo);
    const cur = m.get(codigo) || { codigo: codigo.slice(0, 120), nome, qtd: 0, valor: 0, cat: String(cats[String(it.codProduto)] || "") };
    cur.qtd = r3(cur.qtd + qtd); cur.valor = cur.valor + num(it.valorTotal) - num(it.valorDesconto) + num(it.valorAcrescimo); m.set(codigo, cur); }
  return [...m.values()].map((x) => ({ ...x, valor: r2(x.valor) }));
}
// Formas de pagamento da venda, somadas pela forma. Se a soma passar do total, a sobra é troco e sai do dinheiro.
function pagamentos(d: any): Pag[] {
  const total = r2(num(d.valorTotal)); const m = new Map<string, Pag>();
  for (const p of (d.formaPgtos || [])) { const c = String(p.codFormaRecebimentoPdv == null ? "0" : p.codFormaRecebimentoPdv);
    const cur = m.get(c) || { codigo: c, label: String(p.nome || ""), classe: Number(p.codClassificacao) || 0, valor: 0 }; cur.valor = r2(cur.valor + num(p.valorTotal)); m.set(c, cur); }
  let out = [...m.values()].filter((x) => Math.abs(x.valor) >= 0.005);
  const sobra = r2(out.reduce((s, x) => s + x.valor, 0) - total);
  if (sobra > 0.005) { const din = out.find((x) => x.classe === 1); if (din) { din.valor = r2(Math.max(0, din.valor - sobra)); out = out.filter((x) => x.valor >= 0.005); } }
  if (!out.length && total > 0) out = [{ codigo: "0", label: "", classe: 0, valor: total }];
  return out;
}
// O que entrou de cada venda fica em pdv_pedidos.assinatura, para o estorno sair das mesmas formas e do mesmo valor.
const assinar = (pags: Pag[]) => JSON.stringify(pags.map((p) => [p.codigo, p.classe, p.valor, p.label]));
function lerAssinatura(s: any): Pag[] | null {
  try { const a = JSON.parse(String(s || "")); if (!Array.isArray(a) || !a.length) return null;
    return a.map((x: any) => ({ codigo: String(x[0]), classe: Number(x[1]) || 0, valor: r2(num(x[2])), label: String(x[3] || "") })); } catch { return null; }
}
// Uma "venda" pronta para somar: {id, data, tipo, sinal (+1 entra, −1 sai), pags, itens, total, criado, troca}
function venda(d: any, sinal: number, diaVira: number, cats: Record<string, string>, antes?: { data?: string; pags?: Pag[] | null }) {
  const sai = sinal < 0;
  return { id: Number(d.codCupom), data: (sai && antes && antes.data) || dataNegocio(d.dtRecebimento, diaVira), tipo: String(d.tipoVenda || ""), sinal, criado: String(d.dtRecebimento || ""),
    pags: (sai && antes && antes.pags) || pagamentos(d), itens: itensVenda(d, sai ? "original" : "atual", cats), total: r2(num(d.valorTotal)), servico: r2(num(d.valorAcrescimo)), troca: false };
}

// Separa a lista em: venda nova, venda que entrou e foi estornada, venda que entrou e mudou de valor, e o que não conta.
// vistos: pedido_id -> {contado, total, data, assinatura} (o que já está em pdv_pedidos).
function classificar(lista: any[], vistos: Map<number, any>, orgId: string, desde: string, diaVira: number) {
  const tarefas: { tipo: "novo" | "estorno" | "alterado"; v: any; visto: any }[] = []; const semDetalhe: any[] = []; const ids = new Set<number>();
  for (const v of lista) { const id = Number(v.codCupom); if (!id || ids.has(id)) continue; ids.add(id);
    if (!temData(v.dtRecebimento)) continue;
    const data = dataNegocio(v.dtRecebimento, diaVira); const visto = vistos.get(id); const entrou = !!(visto && visto.contado);
    if (!entrou && data < desde) continue;
    if (valida(v)) { if (!entrou) tarefas.push({ tipo: "novo", v, visto }); else if (Math.abs(num(visto.total) - num(v.valorTotal)) >= 0.01) tarefas.push({ tipo: "alterado", v, visto }); }
    else if (entrou) tarefas.push({ tipo: "estorno", v, visto });
    else if (!visto) semDetalhe.push(linhaFora(orgId, v, data));
  }
  tarefas.sort((a, b) => String(a.v.dtRecebimento).localeCompare(String(b.v.dtRecebimento)));
  return { tarefas, semDetalhe };
}
// linha de pdv_pedidos de uma venda que não conta (estornada, ou zerada por cancelamento de todos os itens)
const linhaFora = (orgId: string, v: any, data: string) => ({ org_id: orgId, pedido_id: Number(v.codCupom), data, status: v.isEstornado === true ? "E" : "C", tipo: String(v.tipoVenda || ""), origem: TIPO,
  total: r2(num(v.valorTotal)), recebido: 0, servico: 0, assinatura: null, contado: false, pago: false, criado_em_loja: String(v.dtRecebimento || ""), itens: 0 });

// Junta as vendas por dia e forma e por dia e produto. Devolve os deltas e as linhas de pdv_pedidos.
function processar(vendas: any[], orgId: string) {
  const porDiaForma = new Map<string, { data: string; codigo: string; label: string; classe: number; valor: number; n: number }>();
  const porDiaItem = new Map<string, Map<string, Item>>();       // só o que entra: vira vendasPendentes
  const porDiaProd = new Map<string, { data: string; produto_id: string; nome: string; cat: string; qtd: number; valor: number }>();
  const estornoItens = new Map<string, Map<string, Item>>();     // o que sai: abate do que ainda estiver pendente de baixa
  const porForma: Record<string, number> = {}; const porTipo: Record<string, number> = {}; const linhas = new Map<number, any>();
  let novos = 0, estornos = 0, alterados = 0, recebido = 0, itens = 0;
  for (const v of vendas) {
    const s = v.sinal; const data = v.data; let rec = 0;
    for (const p of v.pags) { const k = data + "|" + p.codigo; const cur = porDiaForma.get(k) || { data, codigo: p.codigo, label: p.label, classe: p.classe, valor: 0, n: 0 }; cur.valor = r2(cur.valor + s * p.valor); cur.n += s; porDiaForma.set(k, cur); porForma[p.codigo] = r2((porForma[p.codigo] || 0) + s * p.valor); rec = r2(rec + p.valor); }
    const alvo = s > 0 ? porDiaItem : estornoItens; const doDia = alvo.get(data) || new Map<string, Item>(); alvo.set(data, doDia); let nIt = 0;
    for (const it of v.itens) { nIt += it.qtd;
      const c = doDia.get(it.codigo) || { ...it, qtd: 0, valor: 0 }; c.qtd = r3(c.qtd + it.qtd); c.valor = r2(c.valor + it.valor); doDia.set(it.codigo, c);
      const pk = data + "|" + it.codigo; const pr = porDiaProd.get(pk) || { data, produto_id: it.codigo, nome: it.nome, cat: it.cat, qtd: 0, valor: 0 }; pr.qtd = r3(pr.qtd + s * it.qtd); pr.valor = r2(pr.valor + s * it.valor); if (s > 0 && it.cat) pr.cat = it.cat; porDiaProd.set(pk, pr); }
    if (v.troca) { if (s > 0) alterados++; } else if (s > 0) { novos++; itens = r3(itens + nIt); } else estornos++;
    recebido = r2(recebido + s * rec); porTipo[v.tipo || "?"] = r2((porTipo[v.tipo || "?"] || 0) + s * rec);
    // uma linha por venda: a última situação vale (a troca de valor manda a saída e depois a entrada da mesma venda)
    linhas.set(v.id, { org_id: orgId, pedido_id: v.id, data, status: s > 0 ? "V" : "E", tipo: v.tipo, origem: TIPO, total: v.total, recebido: s > 0 ? rec : 0, servico: s > 0 ? (v.servico || 0) : 0, assinatura: s > 0 ? assinar(v.pags) : null, contado: s > 0, pago: s > 0, criado_em_loja: v.criado, itens: s > 0 ? Math.round(nIt) : 0 });
  }
  return { porDiaForma, porDiaItem, porDiaProd, estornoItens, porForma, porTipo, rows: [...linhas.values()], novos, estornos, alterados, recebido, itens };
}

// Aplica o resultado de processar() no JSON do restaurante.
function aplicar(dados: any, res: any) {
  dados.lancamentos = Array.isArray(dados.lancamentos) ? dados.lancamentos : [];
  dados.fin = dados.fin || {}; dados.fin.pdvNome = NOME_PDV; dados.fin.pdvTipo = TIPO;
  for (const v of res.porDiaForma.values()) {
    if (Math.abs(v.valor) < 0.005 && !v.n) continue;
    const meio = meioPara(dados, v.codigo, v.label, v.classe); const k = "pl|" + v.data + "|" + meio.id;
    let l = dados.lancamentos.find((x: any) => x.pdvlegalKey === k);
    if (!l) { if (v.valor <= 0) continue; l = { id: uid(), data: v.data, grupo: "Receita", sub: meio.nome, descricao: "Vendas " + NOME_PDV + " · " + meio.nome, valor: 0, forma: meio.nome, meioId: meio.id, fornecedor: "", fromPdvLegal: true, pdvlegalKey: k, nPedidos: 0 }; dados.lancamentos.push(l); }
    l.valor = r2(Math.max(0, (Number(l.valor) || 0) + v.valor)); l.nPedidos = Math.max(0, (l.nPedidos || 0) + v.n); l.sub = meio.nome; l.forma = meio.nome; l.meioId = meio.id;
    delete l.liquidacoes; l.liqAplicada = false;
  }
  // dia que ficou sem venda nenhuma (tudo estornado): o lançamento zerado sai
  dados.lancamentos = dados.lancamentos.filter((x: any) => !(x.fromPdvLegal && !(Number(x.valor) > 0) && !(x.nPedidos > 0)));
  dados.vendasPendentes = Array.isArray(dados.vendasPendentes) ? dados.vendasPendentes : [];
  for (const [data, itens] of res.porDiaItem.entries()) { const arr = [...(itens as Map<string, Item>).values()].filter((x) => x.qtd > 0).map((x) => ({ codigo: x.codigo, nome: x.nome, qtd: x.qtd, valor: x.valor })); if (arr.length) dados.vendasPendentes.push({ id: uid(), data, pdv: NOME_PDV, origem: TIPO, recebidoEm: new Date().toISOString(), chave: "pl-" + data + "-" + uid(), itens: arr }); }
  // o que sai: abate a quantidade das vendas do mesmo dia que ainda não viraram baixa de estoque (o que já foi baixado não é desfeito)
  for (const [data, itens] of res.estornoItens.entries()) {
    for (const it of (itens as Map<string, Item>).values()) { let falta = it.qtd;
      for (const vp of dados.vendasPendentes) { if (falta <= 0) break; if (vp.origem !== TIPO || vp.data !== data) continue;
        for (const x of (vp.itens || [])) { if (falta <= 0) break; if (String(x.codigo) !== String(it.codigo) || !(x.qtd > 0)) continue; const tira = Math.min(x.qtd, falta); const unit = x.qtd ? (num(x.valor) / x.qtd) : 0; x.qtd = r3(x.qtd - tira); x.valor = r2(Math.max(0, num(x.valor) - unit * tira)); falta = r3(falta - tira); }
        vp.itens = (vp.itens || []).filter((x: any) => x.qtd > 0); }
    }
    dados.vendasPendentes = dados.vendasPendentes.filter((vp: any) => vp.origem !== TIPO || (vp.itens || []).length);
  }
}

// Blocos de até DIAS_LISTA dias entre o começo da leitura e hoje. O começo é o cursor menos JANELA_DIAS (nunca antes de "desde").
function janelas(desde: string, cursor: string | null, hoje: string) {
  let a = desde; if (cursor && /^\d{4}-\d{2}-\d{2}$/.test(cursor)) { const volta = somaDias(cursor, -JANELA_DIAS); a = volta > desde ? volta : desde; }
  if (a > hoje) a = hoje;
  const out: { a: string; b: string }[] = [];
  for (let i = 0; i < 400 && a <= hoje; i++) { let b = somaDias(a, DIAS_LISTA - 1); if (b > hoje) b = hoje; out.push({ a, b }); a = somaDias(b, 1); }
  return out;
}
/*</LOGICA>*/

// ---------------- cliente da API ----------------
let REQS = 0; let ULTIMA = 0;
async function passo() { const falta = ULTIMA + PASSO_MS - Date.now(); if (falta > 0) await sleep(falta); ULTIMA = Date.now(); REQS++; }
const ESPERA_MS = 15000;      // limite de cada chamada: API parada não pode consumir a rodada inteira
async function buscar(url: string, init: RequestInit, tentativa = 0): Promise<Response> {
  try { return await fetch(url, { ...init, signal: AbortSignal.timeout(ESPERA_MS) }); }
  catch (_e) { if (tentativa < 1) { await sleep(2000); REQS++; return buscar(url, init, tentativa + 1); } throw new Error("o " + NOME_PDV + " não respondeu (falha de rede); a próxima sincronização continua de onde parou"); }
}
async function pegarToken(host: string, filial: string, segredo: string): Promise<string> {
  await passo();
  const r = await buscar(host + "/token", { method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: filial, client_secret: segredo }).toString() });
  const txt = await r.text(); let b: any = null; try { b = JSON.parse(txt); } catch { b = null; }
  if (!r.ok || !b || !b.access_token) { const motivo = b && (b.error_description || b.error) ? ": " + String(b.error_description || b.error).slice(0, 160) : "";
    throw new Error(r.status === 400 || r.status === 401 || r.status === 403 ? "credenciais recusadas pelo " + NOME_PDV + motivo + ". Confira o código da filial e o token em Administrativo › Filiais › Acesso API" : "token " + r.status + motivo); }
  return String(b.access_token);
}
async function api(host: string, tok: string, path: string, tentativa = 0): Promise<any> {
  await passo();
  const r = await buscar(host + path, { headers: { "User-Agent": UA, Accept: "application/json", Authorization: "Bearer " + tok } });
  if (r.status === 429 && tentativa < 2) { const espera = Math.min(30, Number(r.headers.get("retry-after")) || 15); await sleep(espera * 1000); return api(host, tok, path, tentativa + 1); }
  if ((r.status === 500 || r.status === 502 || r.status === 503 || r.status === 504) && tentativa < 2) { await sleep(1500 * (tentativa + 1)); return api(host, tok, path, tentativa + 1); }
  const txt = await r.text(); let b: any = null; try { b = JSON.parse(txt); } catch { b = txt; }
  if (r.status === 404) return null;
  if (r.status === 401) throw new Error("o " + NOME_PDV + " recusou o acesso (401): confira se o token da filial ainda é o mesmo");
  if (!r.ok) { const msg = Array.isArray(b) ? b.join(" ") : typeof b === "string" ? b : (b && (b.detail || b.title || b.message)) || "erro"; throw new Error(path.split("?")[0].split("/").slice(0, 4).join("/") + " " + r.status + ": " + String(msg).slice(0, 200)); }
  return b;
}
const qs = (o: Record<string, string | number>) => Object.entries(o).map(([k, v]) => k + "=" + encodeURIComponent(String(v))).join("&");
// lista de vendas de um bloco (até 10 dias), todas as páginas
async function listar(host: string, tok: string, filial: string, a: string, b: string) {
  const out: any[] = [];
  for (let pg = 1; pg <= 60; pg++) {
    const r = await api(host, tok, "/v1/venda?" + qs({ DataInicial: a + "T00:00:00", DataFinal: b + "T23:59:59", Filiais: filial, Pagina: pg, MaxRegistros: 100 }));
    const arr = (r && Array.isArray(r.data)) ? r.data : []; out.push(...arr);
    if (!arr.length || pg >= (Number(r && r.total_pages) || 1)) break;
  }
  return out;
}
// catálogo: código do produto -> grupo (categoria do relatório). Se falhar, o relatório sai sem categoria.
async function catalogo(host: string, tok: string) {
  const m: Record<string, string> = {};
  try { for (let pg = 1; pg <= 30; pg++) { const r = await api(host, tok, "/v1/produtos?Pagina=" + pg); const arr = (r && Array.isArray(r.data)) ? r.data : [];
    for (const p of arr) m[String(p.codigo)] = titulo(String(p.nomeGrupo || "")); if (!arr.length || pg >= (Number(r && r.total_pages) || 1)) break; } } catch (_e) { /* sem categoria */ }
  return m;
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
  const vistos = new Map<number, any>();
  for (let i = 0; i < ids.length; i += 400) { const { data, error } = await admin.from("pdv_pedidos").select("pedido_id, contado, total, data, assinatura").eq("org_id", orgId).in("pedido_id", ids.slice(i, i + 400)); if (error) throw new Error("pdv_pedidos: " + error.message);
    (data || []).forEach((x: any) => vistos.set(Number(x.pedido_id), { contado: x.contado !== false, total: num(x.total), data: String(x.data || ""), assinatura: x.assinatura })); }
  return vistos;
}
async function syncInterno(orgId: string, por: string, cfg: any) {
  const ini = Date.now(); REQS = 0; const host = cfg.host || HOST_PADRAO; const filial = String(cfg.client_id || ""); const diaVira = Number(cfg.dia_vira) || 0;
  const hoje = isoLocal(new Date()).slice(0, 10); const desde = String(cfg.desde || hoje).slice(0, 10);
  const semTempo = () => Date.now() - ini > TEMPO_MS || REQS >= MAX_REQ;
  const tok = await pegarToken(host, filial, cfg.client_secret);
  let cats: Record<string, string> | null = null; let novoCursor: string | null = cfg.cursor_ate || null; let parou = false; let lidos = 0;
  const vendas: any[] = []; const semDetalhe: any[] = []; let falha = "";

  try {
  for (const w of janelas(desde, cfg.cursor_ate || null, hoje)) {
    if (semTempo()) { parou = true; break; }
    const lista = await listar(host, tok, filial, w.a, w.b); lidos += lista.length;
    const vistos = await vistosDe(orgId, lista.map((v: any) => Number(v.codCupom)).filter(Boolean));
    const c = classificar(lista, vistos, orgId, desde, diaVira); semDetalhe.push(...c.semDetalhe);
    let primeiroFora = "";
    for (const t of c.tarefas) {
      if (semTempo()) { parou = true; if (!primeiroFora) primeiroFora = dataNegocio(t.v.dtRecebimento, diaVira); continue; }
      if (!cats) cats = await catalogo(host, tok);
      const d = await api(host, tok, "/v1/venda/cupom/" + Number(t.v.codCupom)); if (!d) continue;      // venda sumiu: fica para a próxima leitura
      const antes = t.visto ? { data: t.visto.data, pags: lerAssinatura(t.visto.assinatura) } : undefined;
      if (t.tipo === "novo") { if (valida(d)) vendas.push(venda(d, 1, diaVira, cats)); else semDetalhe.push(linhaFora(orgId, d, dataNegocio(d.dtRecebimento, diaVira))); }
      else if (t.tipo === "estorno") { if (!valida(d)) vendas.push(venda(d, -1, diaVira, cats, antes)); }
      else { const sai = venda(d, -1, diaVira, cats, antes); const fica = valida(d); sai.troca = fica; vendas.push(sai); if (fica) { const e = venda(d, 1, diaVira, cats); e.troca = true; vendas.push(e); } }
    }
    if (parou) { novoCursor = primeiroFora || w.a; break; }
    novoCursor = w.b;
  }
  } catch (e) {
    // falha no meio (rede, limite): o que já foi lido é gravado; o cursor fica no último bloco inteiro e a próxima rodada continua
    if (!vendas.length) throw e;
    falha = String((e as Error).message || e).slice(0, 300); parou = true;
  }

  // grava
  const res = processar(vendas, orgId);
  if (vendas.length) { const ok = await salvar(orgId, (dados: any) => aplicar(dados, res)); if (!ok) throw new Error("conflito ao gravar no restaurante; tente de novo"); }
  const feitos = new Set(res.rows.map((r: any) => r.pedido_id)); const rows = [...res.rows, ...semDetalhe.filter((r) => !feitos.has(r.pedido_id))];
  for (let i = 0; i < rows.length; i += 400) { const { error } = await admin.from("pdv_pedidos").upsert(rows.slice(i, i + 400), { onConflict: "org_id,pedido_id" }); if (error) throw new Error("pdv_pedidos: " + error.message); }
  const chaves = [...res.porDiaProd.values()].filter((c: any) => Math.abs(c.qtd) > 0.0005 || Math.abs(c.valor) > 0.005); const dd = [...new Set(chaves.map((c: any) => c.data))];
  if (chaves.length) {
    const { data: ex } = await admin.from("pdv_vendas_produto").select("data,produto_id,qtd,valor,categoria").eq("org_id", orgId).in("data", dd);
    const exMap = new Map((ex || []).map((r: any) => [r.data + "|" + r.produto_id, r]));
    const up = chaves.map((c: any) => { const pid = String(c.produto_id).slice(0, 120); const e: any = exMap.get(c.data + "|" + pid); return { org_id: orgId, data: c.data, produto_id: pid, nome: String(c.nome).slice(0, 120), categoria: String(c.cat || (e && e.categoria) || "").slice(0, 80), qtd: r3(Math.max(0, c.qtd + (e ? num(e.qtd) : 0))), valor: r2(Math.max(0, c.valor + (e ? num(e.valor) : 0))), pdv: TIPO, atualizado_em: new Date().toISOString() }; });
    for (let i = 0; i < up.length; i += 400) { const { error } = await admin.from("pdv_vendas_produto").upsert(up.slice(i, i + 400), { onConflict: "org_id,data,produto_id" }); if (error) throw new Error("pdv_vendas_produto: " + error.message); }
  }
  const restantes = parou ? 1 : 0;
  const resumo = { em: new Date().toISOString(), por, lidos, novos: res.novos, estornos: res.estornos, alterados: res.alterados, recebido: res.recebido, itens: res.itens, restantes, ate: novoCursor, dias: [...res.porDiaItem.keys()].sort(), porMeio: res.porForma, porTipo: res.porTipo, reqs: REQS, ms: Date.now() - ini };
  const log = Array.isArray(cfg.log) ? cfg.log : []; log.unshift(resumo); if (log.length > 40) log.length = 40;
  await admin.from("pdv_integracoes").update({ cursor_ate: novoCursor, ultimo_sync: new Date().toISOString(), ultimo_erro: falha || null, pendentes: restantes, log }).eq("org_id", orgId);
  return { ok: true, ...resumo, aviso: falha ? "Parou no meio: " + falha : restantes ? "Ainda há vendas para importar (lido até " + String(novoCursor || "").split("-").reverse().join("/") + "): a sincronização automática continua em 15 minutos, ou clique de novo." : "" };
}

// Diagnóstico dos últimos 7 dias: total de cada dia pelo próprio PDV Legal × o que entrou no Flow, relógio das vendas e formas.
async function diagnostico(orgId: string) {
  const { data: cfg } = await admin.from("pdv_integracoes").select("*").eq("org_id", orgId).maybeSingle();
  if (!cfg || cfg.tipo !== TIPO) throw new Error(NOME_PDV + " não configurado");
  const host = cfg.host || HOST_PADRAO; const filial = String(cfg.client_id || ""); const diaVira = Number(cfg.dia_vira) || 0;
  const hoje = isoLocal(new Date()).slice(0, 10); const de = somaDias(hoje, -6);
  const tok = await pegarToken(host, filial, cfg.client_secret);
  const periodo = qs({ DataInicial: de + "T00:00:00", DataFinal: hoje + "T23:59:59", Filiais: filial });
  const tot = await api(host, tok, "/v1/venda/totalporfilial?" + periodo + "&Pagina=1&MaxRegistros=100");
  const formas = await api(host, tok, "/v1/venda/forma-pagamento?" + periodo);
  const lista = await listar(host, tok, filial, de, hoje);
  const { data: imp } = await admin.from("pdv_pedidos").select("data, recebido").eq("org_id", orgId).eq("contado", true).gte("data", de).lte("data", hoje).limit(5000);
  const dias: Record<string, { pdv: number; n: number; estornado: number; flow: number; nFlow: number }> = {};
  const dia = (k: string) => (dias[k] = dias[k] || { pdv: 0, n: 0, estornado: 0, flow: 0, nFlow: 0 });
  for (const r of ((tot && tot.data) || [])) { const k = String(r.dataRecebimento || "").slice(0, 10); if (!k) continue; const o = dia(k); if (r.isEstornado) o.estornado = r2(o.estornado + num(r.valorTotal)); else { o.pdv = r2(o.pdv + num(r.valorTotal)); o.n += Number(r.numRegistros) || 0; } }
  for (const r of (imp || [])) { const o = dia(String(r.data)); o.flow = r2(o.flow + num(r.recebido)); o.nFlow++; }
  const horas: Record<string, number> = {}; const tipos: Record<string, number> = {}; let comItemCancelado = 0;
  for (const v of lista) { if (!valida(v)) continue; const h = String(v.dtRecebimento || "").slice(11, 13); horas[h] = (horas[h] || 0) + 1; const t = String(v.tipoVenda || "?"); tipos[t] = (tipos[t] || 0) + 1; if (v.isCancelado === true) comItemCancelado++; }
  return { ok: true, loja: cfg.loja || ("filial " + filial), filial, desde: cfg.desde, dia_vira: diaVira, de, ate: hoje, dias: Object.fromEntries(Object.entries(dias).sort()),
    por_hora: Object.fromEntries(Object.entries(horas).sort()), tipos, com_item_cancelado: comItemCancelado,
    formas_7d: (Array.isArray(formas) ? formas : []).map((f: any) => ({ nome: String(f.nomeForma || ""), total: r2(num(f.total)), n: Number(f.numVendas) || 0 })) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: true, fn: "pdvlegal-sync" });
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
      const { data: cfg } = await admin.from("pdv_integracoes").select("org_id, tipo, ativo, desde, ultimo_sync, ultimo_erro, pendentes, log, loja, dia_vira, client_id, cursor_ate").eq("org_id", orgId).maybeSingle();
      const { count } = await admin.from("pdv_pedidos").select("pedido_id", { count: "exact", head: true }).eq("org_id", orgId).eq("contado", true);
      return json({ ok: true, cfg: cfg && cfg.tipo === TIPO ? cfg : null, outroPdv: cfg && cfg.tipo !== TIPO ? cfg.tipo : null, pedidos: count || 0 });
    }
    if (acao === "config") {
      const { data: atual } = await admin.from("pdv_integracoes").select("*").eq("org_id", orgId).maybeSingle();
      const meu = !!(atual && atual.tipo === TIPO);
      const filial = String(body.client_id || "").replace(/\D/g, "") || (meu ? String(atual.client_id || "") : "");
      const segredo = String(body.token || "").trim() || (meu ? atual.client_secret : "") || "";
      if (!filial) return json({ erro: "Informe o código da filial (client_id) do " + NOME_PDV + ": Administrativo › Filiais › Acesso API" }, 400);
      if (segredo.length < 16) return json({ erro: "Informe o token de acesso (client_secret) do " + NOME_PDV + ": Administrativo › Filiais › Acesso API" }, 400);
      const host = (meu && atual.host) || HOST_PADRAO;
      const tok = await pegarToken(host, filial, segredo);
      const fl = await api(host, tok, "/v1/filial"); const lojas = (fl && Array.isArray(fl.data)) ? fl.data : [];
      const f = lojas.find((x: any) => String(x.codigo) === filial) || lojas[0];
      if (!f) throw new Error("as credenciais não devolveram a filial");
      const trocouFilial = meu && String(atual.client_id || "") !== filial;
      const row: any = { org_id: orgId, tipo: TIPO, host, client_id: filial, client_secret: segredo, ativo: body.ativo === false ? false : true, loja: String(f.nome || "").trim() || String(body.loja || "").trim() || ("filial " + filial), ambiente: "producao", fuso: String(f.timeZone ?? "-3"), ultimo_erro: null, horas_ajuste: 0 };
      if (body.desde) row.desde = String(body.desde).slice(0, 10); else if (!meu) row.desde = isoLocal(new Date()).slice(0, 8) + "01";
      if (body.dia_vira != null) row.dia_vira = Math.max(0, Math.min(12, Number(body.dia_vira) || 0));
      // filial nova ou data inicial mais antiga: a leitura recomeça da data inicial (o que já entrou não entra de novo)
      const recomeca = !meu || trocouFilial || (row.desde && atual.desde && row.desde < String(atual.desde));
      if (recomeca) { row.cursor_ate = null; row.pendentes = 0; } if (!meu) row.log = [];
      const { error } = await admin.from("pdv_integracoes").upsert(row, { onConflict: "org_id" });
      if (error) throw new Error(error.message);
      await salvar(orgId, (d: any) => { d.fin = d.fin || {}; d.fin.pdvNome = NOME_PDV; d.fin.pdvTipo = TIPO; });
      return json({ ok: true, loja: row.loja, filial, desde: row.desde || (atual && atual.desde) || null, ativo: row.ativo });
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
      const { data: cfg } = await admin.from("pdv_integracoes").select("tipo").eq("org_id", orgId).maybeSingle();
      if (!cfg || cfg.tipo !== TIPO) throw new Error(NOME_PDV + " não configurado para este restaurante");
      const ok = await salvar(orgId, (d: any) => { d.lancamentos = (d.lancamentos || []).filter((l: any) => !l.fromPdvLegal); d.vendasPendentes = (d.vendasPendentes || []).filter((v: any) => v.origem !== TIPO); });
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
