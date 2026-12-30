// Teste dos indicadores e do Funil da Lista de Compras (#217): na subaba Comprar, os indicadores (presos no topo no computador;
// no celular rolam com a página) (total da compra, orçamento
// da semana, no crítico, pedidos e aguardando chegada) batem com a lista; "No crítico" filtra a lista e "Ver todos" limpa;
// "Aguardando chegada" abre Comprados. O seletor de visões troca Pedido ↔ Funil, e a escolha fica no aparelho. O Funil tem
// 4 colunas (Em espera → Comprar → Comprado → Chegou) com as mesmas contagens, numa altura que enche a tela abaixo das barras
// presas (a coluna comprida rola por dentro); "Incluir na compra", "Comprado" e "Desfazer"
// passam o item de etapa, e arrastar (computador) também; "Imprimir lista" no Funil imprime o pedido e volta ao Funil.
// Sem emoji, sem rolagem lateral e sem erro de JS, em 1280 e 390 px. Prints em prints/lista-funil-*.png.
//
//   python3 ../preview_build.py && node lista-funil.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" };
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
const checa = (c, m) => { if (!c) falhas.push(m); };
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{23F0}-\u{23FF}]/u;
const lado = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const w of [1280, 390]) {
  const ctx = await nav.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, hasTouch: w < 600 });
  const pag = await ctx.newPage();
  const erros = []; pag.on("pageerror", (e) => erros.push(String(e))); pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício completo: lista, espera, comprados e notas da semana)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(1500);
  // indicadores abertos (até 1279 px eles começam recolhidos, #472; a faixa recolhida é conferida no kpi-tablet)
  await pag.evaluate(() => { pgGravar("ind_compras", "0"); LC.sub = "comprar"; LC.visao = "pedido"; LC.todos = false; estoqueTab = "compras"; go("estoque"); });
  await pag.waitForTimeout(700);

  // ---- indicadores ----
  const K = await pag.evaluate(() => {
    const it = estoqueItens(), lista = it.filter((x) => x.naLista && !estCompraAtiva(x.ins)), comp = it.filter((x) => estCompraAtiva(x.ins));
    const val = (k) => (document.querySelector(`#view .lc-kpi[data-kpi="${k}"] .k-val`) || {}).textContent || "";
    return { total: val("total"), totalEsp: fmtBRL(lista.reduce((s, x) => s + x.totalPrevisto, 0)), crit: val("critico"), critEsp: String(lista.filter((x) => lcNivel(x) === 0).length),
      ped: val("pedidos"), pedEsp: String(new Set(lista.map(lcLoteForn)).size), ag: val("aguardando"), agEsp: String(comp.length),
      orc: val("orcamento"), orcEsp: (() => { const m = metaCompraSemana(); return m.meta > 0 ? fmtBRL(Math.max(0, m.saldo)) : "—"; })(),
      entre: (() => { const k = document.querySelector("#view .lc-kpi-sec"), sub = document.querySelector("#view>.pill-filter.subabas"), tools = document.querySelector("#view .lc-tools");
        return !!(k && sub && tools) && !!(sub.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(k.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING); })() };
  });
  checa(K.total === K.totalEsp && K.crit === K.critEsp && K.ped === K.pedEsp && K.ag === K.agEsp && K.orc === K.orcEsp, `${w}: indicadores não batem com a lista ${JSON.stringify(K)}`);
  checa(K.entre, `${w}: os indicadores não ficam entre as subabas e os filtros`);
  checa(+K.crit > 0, `${w}: preview sem item no crítico (${K.crit})`);
  await pag.screenshot({ path: join(PRINTS, `lista-funil-pedido-${w}.png`) });
  // indicadores presos (computador) logo abaixo das subabas; no celular, rolam com a página
  const kp = await pag.evaluate(async () => { const rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector(".content"); rol.scrollTop = 3000; await new Promise((ok) => setTimeout(ok, 450));
    const k = document.querySelector("#view .lc-kpi-sec"), sub = document.querySelector("#view>.pill-filter.subabas"); const r = { fixa: k.classList.contains("aba-fixa"), kTop: Math.round(k.getBoundingClientRect().top), subFim: Math.round(sub.getBoundingClientRect().bottom) };
    rol.scrollTop = 0; await new Promise((ok) => setTimeout(ok, 200)); return r; });
  if (w > 640) checa(kp.fixa && Math.abs(kp.kTop - kp.subFim) <= 2, `${w}: indicadores não ficaram presos abaixo das subabas ${JSON.stringify(kp)}`);
  else checa(!kp.fixa && kp.kTop < kp.subFim, `${w}: no celular os indicadores deviam rolar com a página ${JSON.stringify(kp)}`);
  // No crítico filtra; Ver todos limpa
  await pag.locator('#view .lc-kpi[data-kpi="critico"]').click(); await pag.waitForTimeout(400);
  const fc = await pag.evaluate(() => ({ ids: [...document.querySelectorAll("#view .lc-ped tbody tr[data-id]")].map((tr) => lcNivel(lcItem(tr.dataset.id))), aviso: !!document.querySelector("#view .lc-filtro-crit"), on: document.querySelector('#view .lc-kpi[data-kpi="critico"]').classList.contains("on") }));
  checa(fc.ids.length === +K.crit && fc.ids.every((n) => n === 0) && fc.aviso && fc.on, `${w}: "No crítico" não filtrou só os do crítico ${JSON.stringify(fc)}`);
  await pag.locator("#view .lc-filtro-crit a").click(); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => !LC_CRIT && !document.querySelector("#view .lc-filtro-crit")), `${w}: "Ver todos" não limpou o filtro do crítico`);
  // Aguardando chegada → Comprados
  await pag.locator('#view .lc-kpi[data-kpi="aguardando"]').click(); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => LC.sub === "comprados" && !!document.querySelector("#view .lc-comprados")), `${w}: "Aguardando chegada" não abriu Comprados`);
  await pag.evaluate(() => { LC.sub = "comprar"; viewEstoque(); }); await pag.waitForTimeout(300);

  // ---- visão Funil ----
  await pag.locator('#view .visoes button[data-visao="funil"]').click(); await pag.waitForTimeout(500);
  const F = await pag.evaluate(() => {
    const it = estoqueItens(), n = (e) => document.querySelectorAll(`#view .lc-fcol[data-etapa="${e}"] .lc-fc[data-id]`).length;
    return { cols: [...document.querySelectorAll("#view .lc-fcol")].map((c) => c.dataset.etapa), sub: !!document.querySelector("#view>.pill-filter.subabas"),
      espera: [n("espera"), it.filter((x) => x.espera && !estCompraAtiva(x.ins)).length], comprar: [n("comprar"), it.filter((x) => x.naLista && !estCompraAtiva(x.ins)).length],
      comprado: [n("comprado"), it.filter((x) => estCompraAtiva(x.ins)).length], chegou: document.querySelectorAll('#view .lc-fcol[data-etapa="chegou"] .lc-fc-nota').length, visao: LC.visao };
  });
  checa(JSON.stringify(F.cols) === JSON.stringify(["espera", "comprar", "comprado", "chegou"]) && !F.sub && F.visao === "funil", `${w}: Funil fora do lugar ${JSON.stringify(F)}`);
  checa(F.espera[0] === F.espera[1] && F.comprar[0] === F.comprar[1] && F.comprado[0] === F.comprado[1] && F.chegou > 0, `${w}: contagens do Funil não batem ${JSON.stringify(F)}`);
  checa((await lado(pag)) <= 1, `${w}: Funil com rolagem lateral da página`);
  // o quadro ocupa o que sobra da tela: rolando até o fim, para embaixo das barras presas; a coluna comprida rola por dentro
  const qd = await pag.evaluate(async () => { const rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector(".content"); rol.scrollTop = 99999; await new Promise((ok) => setTimeout(ok, 450));
    const f = document.querySelector("#view .lc-funil"), fixas = [...document.querySelectorAll("#view>.aba-fixa")], tb = document.querySelector(".topbar");
    const pilha = fixas.length ? Math.max(...fixas.map((b) => b.getBoundingClientRect().bottom)) : (innerWidth <= 900 ? tb.getBoundingClientRect().bottom : rol.getBoundingClientRect().top);
    const b = document.querySelector('#view .lc-fcol[data-etapa="espera"] .lc-fcol-b'); const antes = b.scrollTop; b.scrollTop = 200; await new Promise((ok) => setTimeout(ok, 100));
    const r = { fTop: Math.round(f.getBoundingClientRect().top), pilha: Math.round(pilha), fBot: Math.round(f.getBoundingClientRect().bottom), vis: Math.round(innerWidth <= 900 ? innerHeight : rol.getBoundingClientRect().bottom), colRola: b.scrollTop > antes, oy: getComputedStyle(b).overflowY };
    b.scrollTop = 0; rol.scrollTop = 0; return r; });
  checa(qd.fTop >= qd.pilha - 2 && qd.fTop <= qd.pilha + 24 && qd.fBot <= qd.vis + 2 && qd.colRola && qd.oy === "auto", `${w}: o quadro do Funil não para embaixo das barras ou a coluna não rola por dentro ${JSON.stringify(qd)}`);
  checa(!EMO.test(await pag.locator("#view").innerText()), `${w}: emoji no Funil`);
  await pag.screenshot({ path: join(PRINTS, `lista-funil-${w}.png`) });
  // a visão fica no aparelho
  await pag.reload({ waitUntil: "load" }); await pag.waitForFunction(() => typeof go === "function" && DB); await pag.waitForTimeout(1200);
  await pag.evaluate(() => { estoqueTab = "compras"; go("estoque"); }); await pag.waitForTimeout(500);
  checa(await pag.evaluate(() => LC.visao === "funil" && !!document.querySelector("#view .lc-funil")), `${w}: a visão Funil não ficou lembrada depois de recarregar`);

  // ---- passar de etapa pelos botões ----
  const e1 = await pag.evaluate(() => document.querySelector('#view .lc-fcol[data-etapa="espera"] .lc-fc[data-id]').dataset.id);
  await pag.locator(`#view .lc-fcol[data-etapa="espera"] .lc-fc[data-id="${e1}"] button`).click(); await pag.waitForTimeout(400);
  checa(await pag.evaluate((id) => !!document.querySelector(`#view .lc-fcol[data-etapa="comprar"] .lc-fc[data-id="${id}"]`) && !!DB.insumos[id].lcIncluir, e1), `${w}: "Incluir na compra" não levou o item para Comprar`);
  const c1 = await pag.evaluate(() => { const id = document.querySelector('#view .lc-fcol[data-etapa="comprar"] .lc-fc[data-id]').dataset.id; return { id, q: +lcItem(id).qtdPedir }; });
  await pag.locator(`#view .lc-fcol[data-etapa="comprar"] .lc-fc[data-id="${c1.id}"] button`).click(); await pag.waitForTimeout(400);
  const cc = await pag.evaluate((id) => ({ col: !!document.querySelector(`#view .lc-fcol[data-etapa="comprado"] .lc-fc[data-id="${id}"]`), c: DB.insumos[id].compra }), c1.id);
  checa(cc.col && cc.c && cc.c.status === "comprado" && Math.abs(cc.c.qtd - c1.q) < 0.001, `${w}: "Comprado" não levou para Comprado com a quantidade a pedir ${JSON.stringify(cc)}`);
  await pag.locator(`#view .lc-fcol[data-etapa="comprado"] .lc-fc[data-id="${c1.id}"] button`).click(); await pag.waitForTimeout(250);
  await pag.locator('#uxConfirm [data-a="1"]').click(); await pag.waitForTimeout(400);
  checa(await pag.evaluate((id) => !estCompraAtiva(DB.insumos[id]) && !!document.querySelector(`#view .lc-fcol[data-etapa="comprar"] .lc-fc[data-id="${id}"]`), c1.id), `${w}: "Desfazer" não devolveu o item para Comprar`);
  // arrastar (computador): Comprar → Comprado
  if (w > 900) {
    const d1 = await pag.evaluate(() => document.querySelector('#view .lc-fcol[data-etapa="comprar"] .lc-fc[data-id]').dataset.id);
    await pag.locator(`#view .lc-fcol[data-etapa="comprar"] .lc-fc[data-id="${d1}"]`).dragTo(pag.locator('#view .lc-fcol[data-etapa="comprado"]'));
    await pag.waitForTimeout(400);
    checa(await pag.evaluate((id) => estCompraAtiva(DB.insumos[id]), d1), `${w}: arrastar para Comprado não marcou o item`);
  }
  // imprimir no Funil: imprime o pedido e volta ao Funil
  const imp = await pag.evaluate(() => { window.print = () => {}; lcImprimir(); const t = (document.getElementById("printArea") || {}).innerHTML || "";
    const r = { pedido: /lc-ped/.test(t), funil: /lc-funil/.test(t), volta: LC.visao === "funil" && !!document.querySelector("#view .lc-funil") };
    const pa = document.getElementById("printArea"); if (pa) pa.innerHTML = ""; document.body.className = document.body.className.replace(/\bprint-\S+/g, ""); return r; });
  checa(imp.pedido && !imp.funil && imp.volta, `${w}: imprimir no Funil ${JSON.stringify(imp)}`);
  await pag.evaluate(() => { LC.visao = "pedido"; lcVisaoSet("pedido"); });
  checa(!erros.length, `${w}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}
await nav.close();
srv.close();
if (falhas.length) { console.error("lista-funil: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`lista-funil: ok (prints em ${PRINTS})`);
