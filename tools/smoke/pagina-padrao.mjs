// Padrão de página único, tela piloto Financeiro → Lançamentos → Lançamentos Realizados (#483). 1280 e 390 px; print em 390 px.
//   - 1280 px: a lateral direita de filtros avançados nasce fechada, abre e fecha pelo botão Filtros; com 2 filtros avançados o
//     botão mostra "2"; recarregar mantém aberta/fechada; subcategoria e fornecedor em lista com busca, mais de um por vez, e o
//     Período da lateral é o mesmo do topo;
//   - 390 px: Filtros abre a gaveta por cima da tela (com todos os filtros), o X e o fundo fecham; sem rolagem lateral;
//   - indicadores: recolher mostra a faixa com Receitas, Despesas e Resultado (os mesmos números dos cartões); recarregar mantém;
//     em 390 px começam recolhidos;
//   - paginação: 25 por página mostra 25 linhas e a navegação; ordenar por Valor ordena o conjunto todo (o maior valor na página 1);
//     a busca acha lançamento que estava na página 3; filtro novo volta à página 1;
//   - imprimir com filtro sai com todas as linhas filtradas, não só a página; o Total filtrado e os indicadores são os de sempre.
//   python3 ../preview_build.py && node pagina-padrao.mjs
import { chromium } from "playwright";
import { fixarRelogio } from "./_relogio.mjs";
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
const BASE = process.env.FLOW_URL || `http://127.0.0.1:${srv.address().port}`;
const falhas = [];
const checa = (c, m) => { if (!c) falhas.push(m); return !!c; };
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();
const nb = (x) => String(x || "").replace(/\s/g, " ").trim();

// abre Lançamentos Realizados no mês anterior ao de hoje (mês inteiro: mais de 100 lançamentos no restaurante fictício)
const abrirLanc = async (pag) => {
  await pag.waitForFunction(() => typeof viewFinanceiro === "function" && document.querySelector("#view") && document.querySelector("#view").children.length, null, { timeout: 30000 });
  await pag.waitForTimeout(1200);
  await pag.evaluate(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); lancYM = d.toISOString().slice(0, 7); finDe = ""; finAte = ""; finTab = "lanc"; lancAba = "feitos";
    lancFiltro = { data: "", grupo: "", sub: "", desc: "", nf: "", fornecedor: "", forma: "" }; go("financeiro"); viewFinanceiro(); });
  await pag.waitForTimeout(700);
};
const recarregar = async (pag) => { await pag.reload(); await abrirLanc(pag); };   // demo: mock (o mesmo endereço do goto)
const visiveis = (pag, sel) => pag.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => (getComputedStyle(e).visibility !== "collapse" && e.getClientRects().length > 0)).length, sel);   // linha fora da página: display:none (cartão) ou visibility:collapse (tabela)
const lado = (pag) => pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const estado = (pag) => pag.evaluate(() => { const a = document.getElementById("finFiltrosPainel"); const r = a && !a.hidden ? a.getBoundingClientRect() : null;
  return { existe: !!a, aberta: !!a && !a.hidden && getComputedStyle(a).display !== "none", bt: (document.getElementById("finFiltrosBt") || {}).getAttribute?.("aria-expanded"), n: (document.getElementById("finFiltrosN") || {}).textContent || "",
    nVis: !!document.getElementById("finFiltrosN") && !document.getElementById("finFiltrosN").hidden, pos: a ? getComputedStyle(a).position : "", r: r && { l: r.left, r: r.right, t: r.top, b: r.bottom },
    card: (() => { const c = document.querySelector("#view .fin-tela"); const q = c && c.getBoundingClientRect(); return q && { l: q.left, r: q.right }; })(),
    fundo: !!document.querySelector("#view [data-pg-lat-fundo]:not([hidden])"), grupo: !!(a && a.querySelector("#ffGrupoDd")) }; });
const ind = (pag) => pag.evaluate(() => { const s = document.querySelector("#view .kpi-sec.pg-ind-lanc"); if (!s) return null; const f = s.querySelector(".pg-ind-faixa");
  return { rec: s.classList.contains("pg-ind-rec"), grade: getComputedStyle(s.querySelector(".kpi-grid")).display !== "none", faixa: !!f && getComputedStyle(f).display !== "none",
    faixaTxt: f ? [...f.querySelectorAll(".pg-ind-it")].map((i) => i.textContent.replace(/\s+/g, " ").trim()) : [], cartoes: [...s.querySelectorAll(".fin-ind .kpi")].map((k) => [k.querySelector(".k-lbl").textContent.trim(), k.querySelector(".k-val").textContent.trim()]),
    alt: s.getBoundingClientRect().height, bt: (s.querySelector(".pg-ind-bt") || {}).textContent || "" }; });

for (const largura of [1280, 390]) {
  const mob = largura <= 640, L = `${largura}px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: 800 }, ...(mob ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/#/financeiro/lancamentos");   // demo: mock (padrão do preview)
  await pag.evaluate(() => { try { Object.keys(localStorage).filter((k) => k.startsWith("flow_pg_")).forEach((k) => localStorage.removeItem(k)); } catch (e) {} });
  await recarregar(pag);

  // ---- totais de sempre (antes de mexer em nada) ----
  const tot = await pag.evaluate(() => { const d = dreLanc(curYM()); return { n: lancFiltrados(curYM()).ls.length, t: [fmtBRL(d.recTot), fmtBRL(d.despTot), fmtBRL(d.resultado)] }; });
  checa(tot.n > 100, `${L}: o mês do teste devia ter mais de 100 lançamentos (tem ${tot.n})`);

  // ---- indicadores recolhíveis ----
  let i0 = await ind(pag);
  if (checa(i0, `${L}: indicadores sem o botão de recolher (.kpi-sec.pg-ind-lanc)`)) {
    checa(i0.rec === mob, `${L}: indicadores deviam começar ${mob ? "recolhidos" : "abertos"} (rec=${i0.rec})`);
    if (i0.rec) { await pag.locator("#view .pg-ind-bt").click(); await pag.waitForTimeout(250); i0 = await ind(pag); }
    checa(!i0.rec && i0.grade && !i0.faixa, `${L}: abrir os indicadores não mostrou os cartões ${JSON.stringify(i0)}`);
    checa(JSON.stringify(i0.cartoes.map((c) => nb(c[1]))) === JSON.stringify(tot.t.map(nb)), `${L}: cartões ${JSON.stringify(i0.cartoes)} ≠ regra do DRE ${tot.t}`);
    await pag.locator("#view .pg-ind-bt").click(); await pag.waitForTimeout(250);
    const i1 = await ind(pag);
    checa(i1.rec && !i1.grade && i1.faixa, `${L}: Recolher não trocou os cartões pela faixa ${JSON.stringify(i1)}`);
    checa(i1.faixaTxt.length === 3 && ["Receitas", "Despesas", "Resultado"].every((r, k) => (i1.faixaTxt[k] || "").startsWith(r) && nb(i1.faixaTxt[k]).endsWith(nb(tot.t[k]))), `${L}: a faixa devia ter Receitas, Despesas e Resultado com os números dos cartões (${JSON.stringify(i1.faixaTxt)})`);
    checa(i1.alt < i0.alt - 40, `${L}: a faixa recolhida não é mais baixa que os cartões (${Math.round(i1.alt)} × ${Math.round(i0.alt)})`);
    await recarregar(pag);
    const i2 = await ind(pag);
    checa(i2 && i2.rec, `${L}: recarregar não manteve os indicadores recolhidos`);
    if (!mob) { await pag.locator("#view .pg-ind-bt").click(); await pag.waitForTimeout(250); await recarregar(pag); checa(!(await ind(pag)).rec, `${L}: recarregar não manteve os indicadores abertos`); }
  }

  // ---- lateral direita / gaveta ----
  let e = await estado(pag);
  checa(e.existe && !e.aberta && e.bt === "false", `${L}: a lateral de filtros devia nascer fechada ${JSON.stringify(e)}`);
  await pag.locator("#finFiltrosBt").click(); await pag.waitForTimeout(300);
  e = await estado(pag);
  checa(e.aberta && e.bt === "true", `${L}: Filtros não abriu a lateral ${JSON.stringify(e)}`);
  if (!mob) {
    checa(e.r && e.card && e.r.l >= e.card.r - 1, `${L}: a lateral devia ficar à direita da tabela, sem cobrir (${JSON.stringify(e)})`);
    checa(!e.fundo && !e.grupo, `${L}: no computador a lateral não tem fundo escuro e Categoria fica na barra (${JSON.stringify(e)})`);
    checa(await pag.locator("#view .fin-barra #ffGrupoDd").count() === 1 && await pag.locator("#view .fin-barra #ffFormaDd").count() === 1, `${L}: Categoria e Forma deviam ficar presas na barra`);
    checa(nb(await pag.locator("#finFiltrosBt [data-pg-lat-txt]").textContent()) === "Recolher filtros" && /Recolher/.test(await pag.locator("#pgLatFechar").textContent()), `${L}: com a lateral aberta os botões deviam dizer "Recolher"`);
    // subcategoria e fornecedor: lista com busca e caixas de marcar, mais de um por vez
    const dois = await pag.evaluate(() => { const ls = lancFiltrados(curYM()).ls; const u = (k) => [...new Set(ls.map((l) => (l[k] || "").trim()).filter(Boolean))].slice(0, 2); return { sub: u("sub"), forn: u("fornecedor") }; });
    const marcar = async (id, nomes) => { await pag.locator(`#${id} .msel-btn`).click(); await pag.waitForTimeout(200);
      for (const n of nomes) { await pag.locator(`#${id}Q`).fill(n.toUpperCase()); await pag.waitForTimeout(120); await pag.evaluate(([i, k]) => [...document.querySelectorAll(`#${i} .msel-it`)].find((x) => x.dataset.k === k)?.click(), [id, n]); }
      const pop = await pag.evaluate((i) => { const p = document.querySelector(`#${i} .msel-pop`), r = p.getBoundingClientRect(), b = p.querySelector(".msel-foot .btn").getBoundingClientRect(), f = p.querySelector(".msel-head input").getBoundingClientRect(); const topo = (q) => p.contains(document.elementFromPoint(q.left + 6, q.top + q.height / 2)); return { ok: r.left >= 0 && r.right <= innerWidth && topo(b) && topo(f), r: [r.left, r.right, r.top, r.bottom] }; }, id);
      checa(pop.ok, `${L}: a lista de ${id} ficou cortada ou coberta (${JSON.stringify(pop)})`);
      if (id === "ffSubDd") await pag.screenshot({ path: join(PRINTS, "pagina-padrao-lista-1280.png") });
      await pag.locator(`#${id} .msel-foot .btn`).click(); await pag.waitForTimeout(400); };
    await marcar("ffSubDd", dois.sub);
    const s2 = await pag.evaluate((d) => { const r = lancFiltrados(curYM()).ls; return { subs: [...new Set(r.map((l) => l.sub))].sort(), n: r.length, tela: document.querySelectorAll("#lancTbody > tr").length }; }, dois);
    checa(JSON.stringify(s2.subs) === JSON.stringify([...dois.sub].sort()) && s2.tela === s2.n, `${L}: marcar 2 subcategorias devia listar só as duas (${JSON.stringify(s2)})`);
    await pag.evaluate(() => ffSubSet([])); await marcar("ffFornDd", dois.forn);
    checa(await pag.evaluate((f) => { const r = lancFiltrados(curYM()).ls; return r.length > 0 && r.every((l) => f.includes((l.fornecedor || "").trim())) && f.every((x) => r.some((l) => (l.fornecedor || "").trim() === x)); }, dois.forn), `${L}: marcar 2 fornecedores devia listar só os dois`);
    await pag.evaluate((x) => ffSubSet(x), dois.sub); await pag.waitForTimeout(300);
    e = await estado(pag);
    checa(e.n === "2" && e.nVis, `${L}: com 2 filtros avançados o botão devia mostrar "2" (mostra "${e.n}")`);
    // o mesmo filtro continua valendo (e legível) nas outras abas do Financeiro
    for (const tab of ["pagar", "fluxo"]) { const o = await pag.evaluate((t) => { finTab = t; viewFinanceiro(); const b = document.querySelector("#ffFornDd .msel-btn"); return { q: b && (b.querySelector(".q") || {}).textContent, l: JSON.stringify(lancFiltro.fornecedor) }; }, tab); checa(o.q === "2", `${L}: em ${tab} o filtro de 2 fornecedores não aparece na lista (${JSON.stringify(o)})`); }
    await pag.evaluate(() => { finTab = "lanc"; lancLimparFiltro(); }); await pag.waitForTimeout(300);
    // período na lateral = o do topo
    checa(await pag.locator('#finFiltrosPainel [data-ff="data"]').count() === 0, `${L}: o campo "Dia" devia ter saído`);
    const ym = await pag.evaluate(() => curYM());
    await pag.locator('#finFiltrosPainel [data-ff-per="de"]').fill(ym + "-05"); await pag.locator('#finFiltrosPainel [data-ff-per="de"]').dispatchEvent("change"); await pag.waitForTimeout(300);
    await pag.locator('#finFiltrosPainel [data-ff-per="ate"]').fill(ym + "-12"); await pag.locator('#finFiltrosPainel [data-ff-per="ate"]').dispatchEvent("change"); await pag.waitForTimeout(300);
    const per = await pag.evaluate(() => ({ de: finDe, ate: finAte, topo: document.querySelector("#finPerDd .v").textContent, lat: document.querySelector("#ffPerDd .v").textContent, fora: lancFiltrados(curYM()).ls.filter((l) => l.data < finDe || l.data > finAte).length, n: lancFiltrados(curYM()).ls.length }));
    checa(per.de === ym + "-05" && per.ate === ym + "-12" && per.topo === per.lat && !per.fora && per.n > 0, `${L}: o período da lateral devia valer na lista e no topo (${JSON.stringify(per)})`);
    await pag.screenshot({ path: join(PRINTS, "pagina-padrao-lateral-1280.png") });
    await recarregar(pag);
    e = await estado(pag);
    checa(e.aberta, `${L}: recarregar não manteve a lateral aberta`);
    await pag.locator("#finFiltrosBt").click(); await pag.waitForTimeout(250);
    checa(!(await estado(pag)).aberta, `${L}: Filtros não fechou a lateral`);
    checa(nb(await pag.locator("#finFiltrosBt [data-pg-lat-txt]").textContent()) === "Mais filtros", `${L}: com a lateral fechada o botão devia dizer "Mais filtros"`);
    await recarregar(pag);
    checa(!(await estado(pag)).aberta, `${L}: recarregar não manteve a lateral fechada`);
  } else {
    checa(e.pos === "fixed" && e.fundo && e.grupo && e.r && Math.abs(e.r.r - largura) <= 1 && e.r.t <= 1, `${L}: a gaveta devia abrir por cima da tela, com fundo e todos os filtros ${JSON.stringify(e)}`);
    checa(!(await lado(pag)), `${L}: a página rola de lado com a gaveta aberta`);
    await pag.screenshot({ path: join(PRINTS, "pagina-padrao-gaveta-390.png") });
    await pag.locator("#pgLatFechar").click(); await pag.waitForTimeout(250);
    e = await estado(pag);
    checa(!e.aberta && !e.fundo && e.bt === "false", `${L}: o X não fechou a gaveta ${JSON.stringify(e)}`);
    await pag.locator("#finFiltrosBt").click(); await pag.waitForTimeout(250);
    await pag.mouse.click(10, 400); await pag.waitForTimeout(250);
    checa(!(await estado(pag)).aberta, `${L}: tocar no fundo não fechou a gaveta`);
    checa(await visiveis(pag, "#lancTbodyM > div") > 0, `${L}: fechar a gaveta não voltou à lista`);
  }

  // ---- paginação ----
  await pag.evaluate(() => { for (const k of Object.keys(ORD)) delete ORD[k]; viewFinanceiro(); });
  await pag.waitForTimeout(400);
  await pag.locator("#lancPag select").selectOption("25"); await pag.waitForTimeout(300);
  const linhaSel = mob ? "#lancTbodyM > div" : "#lancTbody > tr";
  const p1 = await pag.evaluate((s) => ({ dom: document.querySelectorAll(s).length, nums: document.querySelectorAll("#lancPag .pg-pag-bt").length, info: (document.querySelector("#lancPag .pg-pag-info") || {}).textContent || "" }), linhaSel);
  checa(await visiveis(pag, linhaSel) === 25, `${L}: 25 por página devia mostrar 25 linhas (mostra ${await visiveis(pag, linhaSel)})`);
  checa(p1.dom === tot.n, `${L}: a lista devia ter todas as ${tot.n} linhas filtradas (tem ${p1.dom})`);
  checa(p1.nums >= 4 && /^1–25 de /.test(nb(p1.info)), `${L}: sem a navegação entre páginas (${p1.nums} botões, "${p1.info}")`);
  await pag.locator('#lancPag .pg-pag-bt[aria-label="Página 2"]').click(); await pag.waitForTimeout(250);
  checa(/^26–50 de /.test(nb(await pag.locator("#lancPag .pg-pag-info").textContent())), `${L}: a página 2 não mostra 26–50`);
  checa(await visiveis(pag, linhaSel) === 25, `${L}: a página 2 devia mostrar 25 linhas`);

  // busca: um lançamento que está na página 3 (posição 51 a 75 na ordem da tela)
  const alvo = await pag.evaluate(() => { const ls = lancFiltrados(curYM()).ls; const cont = {}; ls.forEach((l) => { const k = lmNorm(l.descricao); cont[k] = (cont[k] || 0) + 1; });
    const l = ls.slice(50, 75).find((x) => (x.descricao || "").length > 6 && cont[lmNorm(x.descricao)] <= 3); return l ? l.descricao : ""; });
  if (checa(alvo, `${L}: não achei lançamento com descrição própria na página 3`)) {
    await pag.locator("#finBuscaDesc").fill(alvo); await pag.waitForTimeout(900);
    const achou = await pag.evaluate(([s, a]) => [...document.querySelectorAll(s)].filter((e) => (getComputedStyle(e).visibility !== "collapse" && e.getClientRects().length > 0)).some((e) => e.textContent.includes(a)), [linhaSel, alvo]);
    checa(achou, `${L}: a busca não achou "${alvo}" (estava na página 3)`);
    checa(/^1–|^\s*$/.test(nb(await pag.locator("#lancPag").textContent())), `${L}: a busca devia voltar à página 1`);
    await pag.evaluate(() => finBuscaDescLimpa()); await pag.waitForTimeout(600);
  }

  // ordenar por Valor (só a tabela do computador tem cabeçalho): o maior valor do conjunto todo aparece na página 1
  if (!mob) {
    // a coluna mostra o valor com sinal (+ receita, − despesa): crescente começa pela maior despesa, decrescente pela maior receita
    const ext = await pag.evaluate(() => { const v = lancFiltrados(curYM()).ls.map((l) => (grupoTipo(l.grupo) === "receita" ? 1 : -1) * (l.valor || 0)); return [Math.min(...v), Math.max(...v)].map((x) => fmtBRL(Math.abs(x))); });
    const th = pag.locator("#view .fin-tela table thead th", { hasText: "Valor" }).first();
    const prim = () => pag.evaluate(() => { const tr = [...document.querySelectorAll("#lancTbody > tr")].find((e) => (getComputedStyle(e).visibility !== "collapse" && e.getClientRects().length > 0)); return tr ? tr.children[7].textContent : ""; });
    await th.click(); await pag.waitForTimeout(400);
    const p1v = nb(await prim());
    checa(p1v.startsWith("−") && p1v.endsWith(nb(ext[0])), `${L}: ordenar por Valor (crescente) devia pôr a maior despesa do mês (− ${ext[0]}) na 1ª linha da página 1 (veio "${p1v}")`);
    await th.click(); await pag.waitForTimeout(400);
    const p2v = nb(await prim());
    checa(p2v.startsWith("+") && p2v.endsWith(nb(ext[1])), `${L}: ordenar por Valor (decrescente) devia pôr a maior receita do mês (+ ${ext[1]}) na 1ª linha da página 1 (veio "${p2v}")`);
    checa(/^1–25 de /.test(nb(await pag.locator("#lancPag .pg-pag-info").textContent())), `${L}: depois de ordenar devia estar na página 1`);
    await pag.evaluate(() => { for (const k of Object.keys(ORD)) delete ORD[k]; viewFinanceiro(); }); await pag.waitForTimeout(400);
  }

  // filtro com mais de uma página + impressão completa + total filtrado de sempre
  const g = await pag.evaluate(() => { const c = {}; lancFiltrados(curYM()).ls.forEach((l) => { c[l.grupo] = (c[l.grupo] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; });
  await pag.evaluate((x) => ffGrupoSet(x), g); await pag.waitForTimeout(400);
  const fil = await pag.evaluate(() => { const r = lancFiltrados(curYM()); return { n: r.ls.length, tot: fmtBRL(r.filtTot) }; });
  checa(fil.n > 25, `${L}: a categoria "${g}" devia ter mais de 25 lançamentos para testar a impressão (tem ${fil.n})`);
  checa(await visiveis(pag, linhaSel) === Math.min(25, fil.n), `${L}: com filtro, a página devia mostrar ${Math.min(25, fil.n)} linhas`);
  const totTela = nb(await pag.evaluate((m) => (document.querySelector(m ? "#lancFootM" : "#lancFoot") || {}).textContent || "", mob));
  checa(totTela.endsWith(nb(fil.tot)), `${L}: Total filtrado na tela ("${totTela}") ≠ ${fil.tot}`);
  const imp = await pag.evaluate((m) => { window.print = () => {}; imprimirTela(); const pa = document.getElementById("printArea");
    const n = m ? pa.querySelectorAll("#lancTbodyM > div").length : pa.querySelectorAll("#lancTbody > tr").length;
    const esc = [...pa.querySelectorAll(m ? "#lancTbodyM > div" : "#lancTbody > tr")].filter((e) => getComputedStyle(e).display === "none" || getComputedStyle(e).visibility === "collapse").length;
    return { n, esc, nav: !!pa.querySelector(".pg-pag-bt"), cartoes: pa.querySelectorAll(".fin-ind .kpi").length, cartoesVis: [...pa.querySelectorAll(".fin-ind")].some((x) => getComputedStyle(x).display !== "none") }; }, mob);
  checa(imp.n === fil.n && imp.esc === 0, `${L}: a impressão devia sair com as ${fil.n} linhas filtradas (saiu com ${imp.n}, ${imp.esc} escondidas)`);
  checa(!imp.nav, `${L}: a navegação de páginas foi para a impressão`);
  checa(imp.cartoes >= 1 && imp.cartoesVis, `${L}: indicadores recolhidos deviam sair abertos na impressão (${JSON.stringify(imp)})`);
  await pag.evaluate(() => { document.body.classList.remove("print-rel", "print-rel-l", "print-rel-dense"); const pa = document.getElementById("printArea"); if (pa) pa.innerHTML = ""; });
  await pag.evaluate(() => lancLimparFiltro()); await pag.waitForTimeout(400);

  checa(!(await lado(pag)), `${L}: a página rola de lado`);
  if (mob) { await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; scrollTo(0, 0); }); await pag.waitForTimeout(200); await pag.screenshot({ path: join(PRINTS, "pagina-padrao-390.png") }); }
  checa(!erros.length, `${L}: erro de JS: ${erros.slice(0, 2).join(" | ")}`);
  checa(!banco.length, `${L}: chamou o banco: ${banco.slice(0, 1)}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHAS:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("pagina-padrao: ok (lateral de filtros, indicadores recolhíveis, paginação e impressão completa em Lançamentos, 1280 e 390 px)");
