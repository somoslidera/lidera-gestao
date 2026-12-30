// Teste do Histórico de compras (#220), contra o restaurante fictício do preview, em 1280 e 390 px:
//  - ordem da tela: abas → subabas (Compras · Produtos · Fornecedores · Sem produto) → indicadores → filtros → tabela;
//  - indicadores (total comprado, notas, fornecedores, produtos, preço subiu) batem com as compras do período; presos no
//    topo no computador, rolando com a página no celular; "Notas", "Fornecedores" e "Produtos" abrem a subaba;
//    "Preço subiu" é recorte: mostra só os produtos com a última compra mais cara e "Ver todos" limpa;
//  - visões de Compras (Notas · Item a item): uma linha por nota ou por item; a escolha fica no aparelho;
//  - busca filtra as linhas sem redesenhar (e refaz a contagem); período e fornecedor mudam as linhas;
//  - menu ⋯ da linha abre o detalhe e "Ver todas as compras deste produto" filtra o Item a item;
//  - Sem produto lista os lançamentos de CMV sem produto do período;
//  - no computador, o cabeçalho de cada tabela (Notas, Item a item, Produtos, Fornecedores, Sem produto) fica preso logo abaixo
//    da pilha presa ao rolar até o meio dela;
//  - sem emoji, sem fonte serifada nos números, sem rolagem lateral e sem erro de JS. Prints em prints/hist-compras-*.png.
//
//   python3 ../preview_build.py && node hist-compras.mjs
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
const linhas = (pag) => pag.evaluate(() => [...document.querySelectorAll("#view table.hc-tab tbody tr")].filter((tr) => tr.style.display !== "none").length);
const tela = async (pag, js, arg) => { await pag.evaluate(js, arg); await pag.waitForTimeout(350); };

for (const w of (process.env.HC_LARGURAS || "1280,1024,390").split(",").map(Number)) {
  const mob = w < 600;
  const ctx = await nav.newContext({ viewport: { width: w, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e))); pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/#/estoque/historico-de-compras", { waitUntil: "load" });   // demo: mock (restaurante fictício completo: 3 meses de notas)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(1500);
  // indicadores abertos (até 1279 px eles começam recolhidos, #472; a faixa recolhida é conferida no kpi-tablet)
  await tela(pag, () => { pgGravar("ind_historico", "0"); localStorage.removeItem("flow_hist"); Object.assign(estHist, { sub: "compras", visao: "notas", q: "", forn: "", per: "90", de: "", ate: "", alta: false }); estoqueTab = "historico"; go("estoque"); });

  // ---- ordem da tela e subabas ----
  const O = await pag.evaluate(() => {
    const v = document.getElementById("view"), q = (s) => v.querySelector(s);
    const ab = q(":scope>.pill-filter.tabs"), sub = q(":scope>.pill-filter.subabas"), k = q(":scope>.kpi-sec"), f = q(":scope>.hc-tools"), t = q("table.hc-tab");
    const antes = (a, b) => !!(a && b) && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { ordem: antes(ab, sub) && antes(sub, k) && antes(k, f) && antes(f, t), subs: sub ? [...sub.querySelectorAll("button")].map((b) => b.dataset.aba) : [],
      abaOn: (ab && ab.querySelector("button.on") || {}).textContent, semEsp: hcSemProduto().length, hash: location.hash };
  });
  checa(O.ordem, `${w}: a ordem não é abas → subabas → indicadores → filtros → tabela`);
  checa(/Histórico de compras/.test(O.abaOn || "") && O.hash === "#/estoque/historico-de-compras", `${w}: aba/endereço errados (${O.abaOn}, ${O.hash})`);
  const subEsp = ["compras", "produtos", "fornecedores"].concat(O.semEsp ? ["semproduto"] : []);
  checa(JSON.stringify(O.subs) === JSON.stringify(subEsp), `${w}: subabas ${JSON.stringify(O.subs)} (esperado ${JSON.stringify(subEsp)})`);
  checa(O.semEsp > 0, `${w}: o preview não tem lançamento de CMV sem produto para a subaba Sem produto`);

  // ---- indicadores ----
  const K = await pag.evaluate(() => {
    const rows = estHistLinhas(), prods = hcProdutos(rows), val = (k) => ((document.querySelector(`#view .hc-kpi[data-kpi="${k}"] .k-val`) || {}).textContent || "").trim();
    return { total: val("total"), totalEsp: fmtBRL(rows.reduce((s, x) => s + x.valor, 0)), notas: val("notas"), notasEsp: String(hcNotas(rows).length),
      forn: val("fornecedores"), fornEsp: String(hcForns(rows).length), prod: val("produtos"), prodEsp: String(prods.length),
      alta: val("alta"), altaEsp: String(prods.filter((g) => g.vr != null && g.vr >= 0.5).length), n: rows.length,
      fonte: getComputedStyle(document.querySelector("#view .hc-kpi .k-val")).fontFamily, fonteTab: getComputedStyle(document.querySelector("#view table.hc-tab .c-tot b")).fontFamily };
  });
  checa(K.n > 20, `${w}: preview com poucas compras no período (${K.n})`);
  checa(K.total === K.totalEsp && K.notas === K.notasEsp && K.forn === K.fornEsp && K.prod === K.prodEsp && K.alta === K.altaEsp, `${w}: indicadores não batem ${JSON.stringify(K)}`);
  checa(+K.alta > 0, `${w}: o preview não tem produto com preço em alta (${K.alta})`);
  checa(!/Fraunces|(^|,\s*)serif/i.test(K.fonte) && !/Fraunces|(^|,\s*)serif/i.test(K.fonteTab), `${w}: número em fonte serifada (${K.fonte} / ${K.fonteTab})`);
  // presos no topo (computador) logo abaixo das subabas; no celular rolam com a página
  const kp = await pag.evaluate(async () => { const rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector(".content"); rol.scrollTop = 3000; await new Promise((ok) => setTimeout(ok, 450));
    const k = document.querySelector("#view>.kpi-sec"), sub = document.querySelector("#view>.pill-filter.subabas"); const r = { fixa: k.classList.contains("aba-fixa"), kTop: Math.round(k.getBoundingClientRect().top), subFim: Math.round(sub.getBoundingClientRect().bottom) };
    rol.scrollTop = 0; await new Promise((ok) => setTimeout(ok, 200)); return r; });
  if (!mob) checa(kp.fixa && Math.abs(kp.kTop - kp.subFim) <= 2, `${w}: indicadores não ficaram presos abaixo das subabas ${JSON.stringify(kp)}`);
  else checa(!kp.fixa && kp.kTop < kp.subFim, `${w}: no celular os indicadores deviam rolar com a página ${JSON.stringify(kp)}`);

  // ---- visões de Compras ----
  checa((await linhas(pag)) === +K.notas, `${w}: a visão Notas não tem uma linha por nota (${await linhas(pag)} × ${K.notas})`);
  checa(!EMO.test(await pag.locator("#view").innerText()), `${w}: emoji no Histórico (Notas)`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral (Notas)`);
  await pag.screenshot({ path: join(PRINTS, `hist-compras-notas-${w}.png`) });
  await pag.locator('#view .visoes button[data-visao="itens"]').click(); await pag.waitForTimeout(400);
  checa((await linhas(pag)) === K.n && await pag.evaluate(() => estHist.visao === "itens"), `${w}: Item a item não mostra uma linha por compra (${await linhas(pag)} × ${K.n})`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral (Item a item)`);
  await pag.screenshot({ path: join(PRINTS, `hist-compras-itens-${w}.png`) });
  await pag.reload({ waitUntil: "load" }); await pag.waitForFunction(() => typeof go === "function" && DB); await pag.waitForTimeout(1200);
  await tela(pag, () => { estoqueTab = "historico"; go("estoque"); });
  checa(await pag.evaluate(() => estHist.visao === "itens" && !!document.querySelector("#view table.hc-itens")), `${w}: a visão Item a item não ficou lembrada depois de recarregar`);

  // ---- cabeçalho da tabela preso (#125, pedido na homologação): no computador, rolando até o meio da tabela, o thead fica
  //      visível logo abaixo da pilha presa (abas, subabas e indicadores), por cima das linhas; vale para toda subaba e visão
  //      cuja tabela é mais alta que a área livre. No celular as linhas são cartões (sem cabeçalho).
  if (!mob) {
    let presas = 0;
    for (const [s, v] of [["compras", "notas"], ["compras", "itens"], ["produtos"], ["fornecedores"], ["semproduto"]]) {
      await tela(pag, ([s, v]) => { estHist.sub = s; if (v) estHist.visao = v; viewEstoque(); }, [s, v]);
      const H = await pag.evaluate(async () => {
        const rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector(".content");
        const t = document.querySelector("#view table.hc-tab"), r0 = t.getBoundingClientRect(), base = innerWidth <= 900 ? 0 : rol.getBoundingClientRect().top;
        rol.scrollTop = rol.scrollTop + (r0.top - base) + r0.height / 2; await new Promise((ok) => setTimeout(ok, 500));
        const pilha = Math.max(...[...document.querySelectorAll("#view>.aba-fixa")].map((b) => b.getBoundingClientRect().bottom + (b.classList.contains("kpi-sec") ? parseFloat(getComputedStyle(b).marginBottom) || 0 : 0)),   // os indicadores cobrem também a folga de baixo
          ...[...document.querySelectorAll("#view [data-fixa].thf-barra")].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect().bottom));   // e a barra de busca e filtros presa (#306) fica entre eles e o cabeçalho
        const h = t.tHead.getBoundingClientRect(), tb = t.getBoundingClientRect(), el = document.elementFromPoint(h.left + 40, h.top + h.height / 2);
        const r = { alta: tb.top < pilha - 50 && tb.bottom > h.bottom + 100, cab: Math.round(h.top), pilha: Math.round(pilha), porCima: !!(el && t.tHead.contains(el)), preso: t.classList.contains("thf-preso"),
          rotulos: [...t.tHead.rows[0].cells].filter((c) => c.offsetParent).map((c) => c.textContent.trim()).filter(Boolean).join(" · ") };
        return r; });
      const R = `${w} ${s}${v ? "/" + v : ""}`;
      if (s === "compras" && v === "notas") await pag.screenshot({ path: join(PRINTS, `hist-compras-cabecalho-${w}.png`) });
      await tela(pag, () => { (innerWidth <= 900 ? document.scrollingElement : document.querySelector(".content")).scrollTop = 0; });
      if (!H.alta) continue;   // tabela curta: a página não rola o bastante para o cabeçalho descolar
      presas++;
      checa(Math.abs(H.cab - H.pilha) <= 2 && H.porCima && H.preso, `${R}: cabeçalho (${H.rotulos}) não ficou preso logo abaixo da pilha ${JSON.stringify(H)}`);
    }
    checa(presas >= 3, `${w}: só ${presas} tabela(s) alta(s) o bastante para conferir o cabeçalho preso`);
    await tela(pag, () => { estHist.sub = "compras"; estHist.visao = "itens"; viewEstoque(); });
  }

  // ---- busca: filtra sem redesenhar ----
  const alvo = await pag.evaluate(() => estHistLinhas()[0].ins.nome);
  await pag.locator("#hcBusca").fill(alvo); await pag.waitForTimeout(300);
  const B = await pag.evaluate((n) => { const vis = [...document.querySelectorAll("#view table.hc-tab tbody tr")].filter((tr) => tr.style.display !== "none");
    return { n: vis.length, esp: estHistLinhas().filter((x) => lmNorm([x.ins.nome, x.forn, x.nf, x.nf ? nfKey(x.nf) : ""].join(" ")).includes(lmNorm(n))).length, foco: document.activeElement && document.activeElement.id, resumo: document.getElementById("hcResumo").textContent }; }, alvo);
  checa(B.n > 0 && B.n === B.esp && B.foco === "hcBusca" && new RegExp("^" + B.n + " ").test(B.resumo), `${w}: busca por "${alvo}" ${JSON.stringify(B)}`);
  await pag.locator("#hcBusca").fill(""); await pag.waitForTimeout(200);

  // ---- menu ⋯ da linha ----
  await pag.locator("#view table.hc-itens tbody tr:first-child .lc-mais-bt").click(); await pag.waitForTimeout(300);
  const M = await pag.evaluate(() => { const m = document.querySelector(".modal .hc-acoes-m"); return m ? [...m.querySelectorAll(".lc-acoes-b button")].map((b) => b.textContent.trim()) : null; });
  checa(M && M.includes("Abrir lançamento") && M.includes("Ver todas as compras deste produto"), `${w}: menu ⋯ do item ${JSON.stringify(M)}`);
  if (mob) await pag.screenshot({ path: join(PRINTS, `hist-compras-menu-${w}.png`) });
  await pag.locator(".modal .hc-acoes-m button", { hasText: "Ver todas as compras deste produto" }).click(); await pag.waitForTimeout(400);
  const P = await pag.evaluate((n) => { const vis = [...document.querySelectorAll("#view table.hc-tab tbody tr")].filter((tr) => tr.style.display !== "none").map((tr) => tr.querySelector(".c-nome").textContent.trim());
    return { q: estHist.q, n: vis.length, ok: vis.every((x) => lmNorm(x).includes(lmNorm(n))), itens: estHist.visao === "itens" }; }, alvo);
  checa(P.q === alvo && P.n > 0 && P.ok && P.itens, `${w}: "Ver todas as compras deste produto" ${JSON.stringify(P).slice(0, 300)}`);
  await tela(pag, () => hcLimpar());

  // ---- indicadores que levam às subabas ----
  await pag.locator('#view .hc-kpi[data-kpi="fornecedores"]').click(); await pag.waitForTimeout(400);
  const F = await pag.evaluate(() => ({ sub: estHist.sub, n: document.querySelectorAll("#view table.hc-fornecedores tbody tr").length, pct: [...document.querySelectorAll("#view .hc-part-n")].reduce((s, e) => s + parseFloat(e.textContent.replace(",", ".")), 0) }));
  checa(F.sub === "fornecedores" && F.n === +K.forn && Math.abs(F.pct - 100) < 2, `${w}: "Fornecedores" ${JSON.stringify(F)}`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral (Fornecedores)`);
  await pag.screenshot({ path: join(PRINTS, `hist-compras-fornecedores-${w}.png`) });
  await pag.locator('#view .hc-kpi[data-kpi="produtos"]').click(); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => estHist.sub === "produtos") && (await linhas(pag)) === +K.prod, `${w}: "Produtos" não abriu a subaba com ${K.prod} linhas`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral (Produtos)`);
  await pag.screenshot({ path: join(PRINTS, `hist-compras-produtos-${w}.png`) });
  // Preço subiu: recorte
  await pag.locator('#view .hc-kpi[data-kpi="alta"]').click(); await pag.waitForTimeout(400);
  const A = await pag.evaluate(() => ({ sub: estHist.sub, alta: estHist.alta, on: document.querySelector('#view .hc-kpi[data-kpi="alta"]').classList.contains("on"), aviso: !!document.querySelector("#view .hc-filtro"),
    n: document.querySelectorAll("#view table.hc-produtos tbody tr").length, up: document.querySelectorAll("#view table.hc-produtos tbody tr .c-var .hc-up").length }));
  checa(A.sub === "produtos" && A.alta && A.on && A.aviso && A.n === +K.alta && A.up === A.n, `${w}: "Preço subiu" não filtrou só os produtos em alta ${JSON.stringify(A)}`);
  await pag.locator("#view .hc-filtro a").click(); await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => !estHist.alta && !document.querySelector("#view .hc-filtro")) && (await linhas(pag)) === +K.prod, `${w}: "Ver todos" não limpou o recorte`);
  await pag.locator('#view .hc-kpi[data-kpi="notas"]').click(); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => estHist.sub === "compras" && estHist.visao === "notas" && !!document.querySelector("#view table.hc-notas")), `${w}: "Notas" não abriu Compras na visão Notas`);

  // ---- período e fornecedor ----
  await pag.locator("#view select.hc-per").selectOption("30"); await pag.waitForTimeout(400);
  const D = await pag.evaluate(() => ({ n: document.querySelectorAll("#view table.hc-notas tbody tr").length, esp: hcNotas(estHistLinhas()).length, de: estHistPeriodo().de, limpar: !!document.querySelector("#view .hc-limpar") }));
  checa(D.n === D.esp && D.n < +K.notas && D.limpar, `${w}: período de 30 dias ${JSON.stringify(D)}`);
  await tela(pag, () => { const f = hcForns(estHistLinhas())[0].nome; histFornSet(f); });
  const FN = await pag.evaluate(() => ({ f: estHist.forn, ok: [...document.querySelectorAll("#view table.hc-notas tbody tr .c-nome")].every((td) => td.textContent.trim() === estHist.forn), n: document.querySelectorAll("#view table.hc-notas tbody tr").length }));
  checa(FN.f && FN.ok && FN.n > 0, `${w}: filtro de fornecedor ${JSON.stringify(FN)}`);
  await tela(pag, () => hcLimpar());

  // ---- Sem produto ----
  await pag.locator('#view>.pill-filter.subabas button[data-aba="semproduto"]').click(); await pag.waitForTimeout(400);
  const S = await pag.evaluate(() => ({ n: document.querySelectorAll("#view table.hc-semproduto tbody tr").length, esp: hcSemProduto().length, kpi: !!document.querySelector("#view .kpi-sec") }));
  checa(S.n === S.esp && S.n > 0 && !S.kpi, `${w}: Sem produto ${JSON.stringify(S)}`);
  checa(!EMO.test(await pag.locator("#view").innerText()), `${w}: emoji no Histórico (Sem produto)`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral (Sem produto)`);

  checa(!(await pag.locator("#topActions").innerText()).match(/Imprimir/) || !EMO.test(await pag.locator("#topActions button", { hasText: "Imprimir" }).first().innerText()), `${w}: emoji no botão Imprimir`);
  await tela(pag, () => { localStorage.removeItem("flow_hist"); estHist.visao = "notas"; estHist.sub = "compras"; });
  checa(!erros.length, `${w}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${w}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}
await nav.close();
srv.close();
if (falhas.length) { console.error("hist-compras: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`hist-compras: ok (prints em ${PRINTS})`);
