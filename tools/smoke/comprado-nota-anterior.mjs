// "Comprado, aguardando chegada": a nota da compra tem de tirar o item da coluna Comprado mesmo
// quando a data da nota é anterior à marca (pedido de cliente, dez/2026).
// O fornecedor emite a nota antes de a compradora marcar "comprado"; a regra antiga olhava só a
// data do documento, tratava a nota nova como "nota antiga sendo editada" e a marca ficava presa.
// Roda contra o _site/ (sem banco), em 1280 e 390 px, pelas janelas de verdade do app:
//   1. marca de hoje, nota lançada agora com data de ontem                → sai de Comprado
//   2. marca de 4 dias atrás, nota lançada agora com data de 5 dias atrás → sai; trocar a data da nota depois não muda nada
//   3. item novo acrescentado numa nota que já existe (janela de edição)  → sai
//   4. nota lançada ANTES da marca, sem produto, com data antiga; ligar o produto depois → a marca fica
//
//   python3 ../preview_build.py && node comprado-nota-anterior.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json" };
const srv = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const arq = resolve(SITE, "." + p);
    if (!arq.startsWith(SITE)) { res.writeHead(403); return res.end(); }
    res.writeHead(200, { "Content-Type": TIPOS[extname(arq)] || "application/octet-stream" });
    res.end(await readFile(arq));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const falhas = [];
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
function checa(cond, msg) { if (!cond) falhas.push(msg); }
let conferidos = 0;

// o cartão do produto está na coluna Comprado do funil da Lista de Compras?
const naColuna = (pag, id) => pag.evaluate((id) => {
  estoqueTab = "compras"; LC.visao = "funil"; LC_Q = ""; viewEstoque();
  return !!document.querySelector(`#view .lc-fcol[data-etapa="comprado"] .lc-fc[data-id="${id}"]`);
}, id);

// print com a coluna Comprado à vista (no celular o funil rola de lado) e sem o aviso de "salvo" por cima
async function foto(pag, nome) {
  await pag.evaluate(() => { document.querySelectorAll(".toast").forEach((t) => t.remove()); const c = document.querySelector('#view .lc-fcol[data-etapa="comprado"]'); if (c) c.scrollIntoView({ inline: "center", block: "center" }); });
  await pag.waitForTimeout(250);
  await pag.screenshot({ path: join(PRINTS, nome) });
}

async function rodar(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.accept());
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });   // demo simples (sem tools/preview_mock.js)
  await pag.waitForTimeout(2500);

  const ids = await pag.evaluate(() => {
    MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_SETORES = null;
    const L = Object.values(DB.insumos).filter((i) => estEstocavel(i) && i.noEstoque !== false && i.tipo !== "preparado").slice(0, 4);
    L.forEach((i) => { i.estoqueMin = 10; i.estoqueCrit = 0; i.estoqueAtual = 0; delete i.estoquePor; delete i.compra; delete i.lcIncluir; delete i.lcPular; delete i.embNome; delete i.embQtd; i.qtdPedir = ""; });
    estCfg().entradas = true;
    // helpers do teste: marcar comprado numa hora escolhida e lançar/editar nota pelas janelas do app
    window.tMarca = (id, em) => { const i = DB.insumos[id]; i.compra = { status: "comprado", qtd: 60, fornecedor: "Fornecedor Teste", previsao: "", em, por: "teste" }; i.lcIncluir = { qtd: 60, em, por: "teste" }; };
    window.tLinha = (id, data, nf) => { const i = id && DB.insumos[id]; return Object.assign(lmBlank(), { fromIA: !!i, insumoId: id || "", desc: i ? i.nome : "Item sem produto", descOrig: i ? i.nome : "Item sem produto", grupo: "CMV", sub: "", fornecedor: "Fornecedor Teste", nf, qtd: 5, vun: 10, vunStr: "10,00", uni: i ? i.uni : "", data }); };
    window.tLanca = (id, data, nf) => { const n0 = DB.lancamentos.length; lancarModal(); lmTipoSet("compra"); lancDraft = [tLinha(id, data, nf)]; renderLmRows(); lmParcPerguntou = true; lancarModalSalvar(true); closeModal();
      const nv = DB.lancamentos.slice(n0).find((l) => l.nfe === nf); return nv ? JSON.parse(JSON.stringify(nv)) : null; };
    window.tEstado = (id) => { const i = DB.insumos[id]; return { marca: estCompraAtiva(i), compraNull: i.compra === null, incluir: !!i.lcIncluir, saldo: +i.estoqueAtual || 0 }; };
    go("estoque");
    return L.map((i) => ({ id: i.id, nome: i.nome }));
  });
  const [A, B, C, D] = ids;
  checa(ids.length === 4, `${largura}: a demo não tem 4 produtos de estoque`);
  await pag.waitForTimeout(300);

  // ---- 1. marca de hoje (há um minuto), nota nova com data do dia anterior ao da marca ----
  const c1 = await pag.evaluate(({ a }) => {
    const em = new Date(Date.now() - 60000); tMarca(a, em.toISOString());
    return { ontem: diasSoma(diaLocalDe(em.toISOString()), -1) };
  }, { a: A.id });
  checa(await naColuna(pag, A.id), `${largura} caso 1: ${A.nome} não apareceu na coluna Comprado depois de marcar`);
  if (largura === 390) await foto(pag, "comprado-nota-anterior-390-antes.png");
  const r1 = await pag.evaluate(({ a, ontem }) => { const nv = tLanca(a, ontem, "T-ANT-1"); return { nv, e: tEstado(a) }; }, { a: A.id, ontem: c1.ontem });
  checa(r1.nv && r1.nv.data === c1.ontem, `${largura} caso 1: a nota não foi gravada com a data de ontem (${JSON.stringify(r1.nv && r1.nv.data)})`);
  checa(r1.nv && /^\d{4}-\d\d-\d\dT/.test(r1.nv.lancEm || ""), `${largura} caso 1: a nota nova não guardou quando foi lançada (lancEm=${JSON.stringify(r1.nv && r1.nv.lancEm)})`);
  checa(r1.e.saldo === 5, `${largura} caso 1: a nota não deu entrada de 5 no estoque (saldo ${r1.e.saldo})`);
  checa(!r1.e.marca && r1.e.compraNull, `${largura} caso 1: nota com data de ontem não tirou a marca de comprado feita hoje`);
  checa(!r1.e.incluir, `${largura} caso 1: nota com data de ontem não tirou o "Adicionado" da lista`);
  checa(!(await naColuna(pag, A.id)), `${largura} caso 1: ${A.nome} continua na coluna Comprado depois da nota`);
  if (largura === 390) await foto(pag, "comprado-nota-anterior-390-depois.png");
  conferidos++;

  // ---- 2. marca de 4 dias atrás, nota nova com data de 5 dias atrás; depois a data da nota é corrigida para hoje ----
  const r2 = await pag.evaluate(({ b }) => {
    const h = diasSoma(hojeISO(), -4).split("-"); tMarca(b, new Date(+h[0], +h[1] - 1, +h[2], 23, 21).toISOString());
    const nv = tLanca(b, diasSoma(hojeISO(), -5), "T-ANT-2"); const depois = tEstado(b);
    // a marca só é refeita aqui para provar que re-salvar a nota não mexe numa marca nova
    tMarca(b, new Date().toISOString());
    editNota(nv.id); lancDraft[0].data = hojeISO(); renderLmRows(); lancarModalSalvarEdicao(); closeModal();
    const l = DB.lancamentos.find((x) => x.id === nv.id);
    const r = { nv, depois, editada: tEstado(b), dataNova: l && l.data, lancEmIgual: l && l.lancEm === nv.lancEm, entradas: DB.estoqueMov.filter((m) => m.refId === nv.id && m.tipo === "entrada").length };
    DB.insumos[b].compra = null; delete DB.insumos[b].lcIncluir; return r;
  }, { b: B.id });
  checa(r2.nv && !r2.depois.marca && r2.depois.compraNull && !r2.depois.incluir, `${largura} caso 2: nota lançada hoje com data anterior à marca de 4 dias atrás não tirou a marca (${JSON.stringify(r2.depois)})`);
  checa(r2.dataNova && r2.dataNova !== (r2.nv && r2.nv.data), `${largura} caso 2: a edição não trocou a data da nota`);
  checa(r2.lancEmIgual, `${largura} caso 2: editar a nota mudou o lancEm dela`);
  checa(r2.editada.marca, `${largura} caso 2: re-salvar a nota tirou uma marca feita depois dela`);
  checa(r2.entradas === 1 && r2.editada.saldo === 5, `${largura} caso 2: a edição duplicou a entrada (entradas ${r2.entradas}, saldo ${r2.editada.saldo})`);
  checa(!(await naColuna(pag, B.id)), `${largura} caso 2: ${B.nome} continua na coluna Comprado`);
  conferidos++;

  // ---- 3. item novo acrescentado pela janela de edição numa nota que já existe ----
  const r3 = await pag.evaluate(({ c, nfId }) => {
    const em = new Date(Date.now() - 60000); tMarca(c, em.toISOString());
    const n0 = DB.lancamentos.length;
    editNota(nfId); lancDraft.push(tLinha(c, diasSoma(diaLocalDe(em.toISOString()), -2), lancDraft[0].nf)); renderLmRows(); lancarModalSalvarEdicao(); closeModal();
    const nv = DB.lancamentos.slice(n0).find((l) => l.insumoId === c);
    return { nv: nv ? JSON.parse(JSON.stringify(nv)) : null, e: tEstado(c) };
  }, { c: C.id, nfId: r2.nv && r2.nv.id });
  checa(r3.nv && /^\d{4}-\d\d-\d\dT/.test(r3.nv.lancEm || ""), `${largura} caso 3: o item novo da nota editada não guardou o lancEm (${JSON.stringify(r3.nv)})`);
  checa(!r3.e.marca && r3.e.compraNull && !r3.e.incluir && r3.e.saldo === 5, `${largura} caso 3: item acrescentado na edição da nota não tirou a marca (${JSON.stringify(r3.e)})`);
  checa(!(await naColuna(pag, C.id)), `${largura} caso 3: ${C.nome} continua na coluna Comprado`);
  conferidos++;

  // ---- 4. nota antiga de verdade: lançada antes da marca, sem produto, com data de 10 dias atrás; o produto é ligado depois ----
  const r4 = await pag.evaluate(({ d }) => {
    const nv = tLanca("", diasSoma(hojeISO(), -10), "T-ANT-4");
    tMarca(d, new Date(Date.now() + 2000).toISOString());   // a marca é feita depois do lançamento da nota
    editNota(nv.id); Object.assign(lancDraft[0], { insumoId: d, fromIA: true, uni: DB.insumos[d].uni }); renderLmRows(); lancarModalSalvarEdicao(); closeModal();
    const l = DB.lancamentos.find((x) => x.id === nv.id);
    return { nv, ligou: l && l.insumoId === d, carimbo: l && l.chegou, e: tEstado(d) };
  }, { d: D.id });
  checa(r4.nv && r4.ligou && r4.e.saldo === 5, `${largura} caso 4: a nota antiga não ficou ligada ao produto com entrada (${JSON.stringify(r4)})`);
  checa(r4.e.marca && r4.e.incluir, `${largura} caso 4: nota lançada antes da marca, com data antiga, tirou a marca ao ser editada`);
  checa(await naColuna(pag, D.id), `${largura} caso 4: ${D.nome} saiu da coluna Comprado`);
  conferidos++;

  // ---- o lançamento pelo XML da NF-e também guarda quando a nota entrou ----
  checa(await pag.evaluate(() => /lancEm:new Date\(\)\.toISOString\(\)/.test(String(nfeAplicar))), `${largura}: a importação do XML da NF-e não grava o lancEm na nota`);

  if (largura < 600) checa(await pag.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) <= 1, `${largura}: a Lista de Compras rola na horizontal`);
  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) {
  try { await rodar(w); } catch (e) { falhas.push(`${w}: o teste quebrou: ${String(e).split("\n")[0]}`); }
}
await nav.close();
srv.close();
if (falhas.length) { console.error("comprado-nota-anterior: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`comprado-nota-anterior: ok, ${conferidos} casos conferidos em 2 larguras (prints em ${PRINTS})`);
