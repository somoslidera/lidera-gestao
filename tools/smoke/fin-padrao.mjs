// Financeiro: o mesmo padrão de indicadores, barra de filtros recolhível e cabeçalho em todas as abas (pedido de cliente, 18/12/2026).
//   Lançamentos Realizados segue o padrão de página do #483 (lateral de filtros e indicadores recolhíveis): ver pagina-padrao.mjs.
//   - indicadores: a faixa .fin-ind existe nas abas com número, com cartões da mesma altura mínima, 4 colunas no computador e 2 no celular;
//   - barra de filtros: Contas a Pagar, Contas a Receber, Fluxo de Caixa e Lançamentos Realizados têm a pesquisa + o botão "Filtros";
//     o painel nasce recolhido, abre e recolhe, o contador conta os filtros em uso, "Limpar filtros" zera sem tirar período nem pesquisa;
//   - nenhuma rolagem lateral da página, sem erro de JS, sem chamada ao banco.
//   python3 ../preview_build.py && node fin-padrao.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "../../_site");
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
const BASE = process.env.FLOW_URL || `http://127.0.0.1:${srv.address().port}`;
const falhas = [], relatorio = [];
const checa = (c, m) => { if (!c) falhas.push(m); };
const nav = await chromium.launch();

const COM_IND = ["#/financeiro/notas-pendentes", "#/financeiro/contas-a-pagar", "#/financeiro/contas-a-receber", "#/financeiro/fluxo-de-caixa", "#/financeiro/lancamentos"];
const COM_BARRA = [["#/financeiro/contas-a-pagar", "Contas a Pagar"], ["#/financeiro/contas-a-receber", "Contas a Receber"], ["#/financeiro/fluxo-de-caixa", "Fluxo de Caixa"], ["#/financeiro/lancamentos", "Lançamentos Realizados", "lancAba='feitos';viewFinanceiro()"]];

for (const largura of [1280, 390]) {
  const mob = largura <= 640;
  const ctx = await nav.newContext({ viewport: { width: largura, height: 800 }, ...(mob ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/");   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => document.querySelector("#view") && document.querySelector("#view").children.length, null, { timeout: 30000 });
  await pag.waitForTimeout(1500);
  const vai = async (h, pre) => { await pag.evaluate((x) => { location.hash = x; }, h); await pag.waitForTimeout(1000); if (pre) { await pag.evaluate(pre); await pag.waitForTimeout(600); } };
  await pag.evaluate(() => { try { localStorage.removeItem("flow_fin_filtros"); } catch (e) {} });

  // indicadores
  const alturas = [];
  for (const h of COM_IND) {
    await vai(h, h.endsWith("lancamentos") ? "lancAba='feitos';pgIndDefine('lanc',false);viewFinanceiro()" : "");   // Lançamentos: indicadores recolhíveis (#483), no celular nascem recolhidos
    const m = await pag.evaluate(() => {
      const g = document.querySelector("#view .fin-ind"); if (!g) return null;
      const ks = [...g.querySelectorAll(".kpi")], cols = getComputedStyle(g).gridTemplateColumns.split(" ").length;
      return { n: ks.length, cols, altMin: Math.min(...ks.map((k) => k.getBoundingClientRect().height)), altMax: Math.max(...ks.map((k) => k.getBoundingClientRect().height)), larg: g.getBoundingClientRect().width, lado: document.scrollingElement.scrollWidth > document.documentElement.clientWidth };
    });
    checa(!!m, `${largura}px ${h}: sem a faixa de indicadores (.fin-ind)`);
    if (!m) continue;
    checa(m.cols === (mob ? 2 : 4), `${largura}px ${h}: indicadores em ${m.cols} colunas (esperado ${mob ? 2 : 4})`);
    checa(m.altMax - m.altMin <= 2, `${largura}px ${h}: cartões de alturas diferentes (${m.altMin} a ${m.altMax})`);
    checa(!m.lado, `${largura}px ${h}: a página rola de lado`);
    alturas.push(Math.round(m.altMin));
  }
  relatorio.push(`${largura}px indicadores: altura mínima por aba ${alturas.join("/")}`);

  // barra de filtros recolhível
  for (const [h, nome, pre] of COM_BARRA) {
    await vai(h, pre);
    await pag.evaluate(() => lancLimparFiltro());
    await pag.waitForTimeout(300);
    const bt = pag.locator("#finFiltrosBt");
    checa((await bt.count()) === 1, `${largura}px ${nome}: sem o botão Filtros`);
    if (!(await bt.count())) continue;
    checa(!!(await pag.locator("#view .fin-busca input").count()), `${largura}px ${nome}: sem a pesquisa na barra`);
    const ini = await pag.evaluate(() => ({ ab: document.getElementById("finFiltrosBt").getAttribute("aria-expanded"), pn: document.getElementById("finFiltrosPainel").hidden, n: document.getElementById("finFiltrosN").hidden, l: document.getElementById("finFiltrosLimpar").hidden }));
    checa(ini.ab === "false" && ini.pn && ini.n && ini.l, `${nome} ${largura}px: o painel devia nascer recolhido, sem contador e sem Limpar (${JSON.stringify(ini)})`);
    await bt.click(); await pag.waitForTimeout(250);
    checa(await pag.evaluate(() => !document.getElementById("finFiltrosPainel").hidden && document.getElementById("finFiltrosBt").getAttribute("aria-expanded") === "true"), `${nome} ${largura}px: Filtros não abriu o painel`);
    await pag.evaluate(() => ffGrupoSet(Object.keys(DB.categorias)[1])); await pag.waitForTimeout(400);
    const dep = await pag.evaluate(() => ({ n: document.getElementById("finFiltrosN").textContent, v: !document.getElementById("finFiltrosN").hidden, l: !document.getElementById("finFiltrosLimpar").hidden, painel: !document.getElementById("finFiltrosPainel").hidden }));
    checa(dep.n === "1" && dep.v && dep.l, `${nome} ${largura}px: contador/Limpar não apareceram com 1 filtro (${JSON.stringify(dep)})`);
    checa(dep.painel, `${nome} ${largura}px: escolher um filtro fechou o painel`);
    // Lançamentos no celular (#483): os filtros abrem numa gaveta por cima da tela, que fecha pelo X
    const fechar = mob && (await pag.locator("#pgLatFechar:visible").count()) ? pag.locator("#pgLatFechar") : pag.locator("#finFiltrosBt");
    await fechar.click(); await pag.waitForTimeout(200);
    checa(await pag.evaluate(() => document.getElementById("finFiltrosPainel").hidden && document.getElementById("finFiltrosN").textContent === "1"), `${nome} ${largura}px: recolher devia manter o contador`);
    const per = await pag.evaluate(() => (document.querySelector("#view .fin-per") || {}).outerHTML || "");
    await pag.evaluate(() => lancLimparFiltro()); await pag.waitForTimeout(400);
    checa(await pag.evaluate(() => document.getElementById("finFiltrosN").hidden && document.getElementById("finFiltrosLimpar").hidden), `${nome} ${largura}px: Limpar filtros não zerou o contador`);
    checa(per === (await pag.evaluate(() => (document.querySelector("#view .fin-per") || {}).outerHTML || "")), `${nome} ${largura}px: limpar os filtros mexeu no período`);
    checa(!(await pag.evaluate(() => document.scrollingElement.scrollWidth > document.documentElement.clientWidth)), `${nome} ${largura}px: a página rola de lado`);
  }
  checa(!erros.length, `${largura}px: erro de JS: ${erros.slice(0, 2).join(" | ")}`);
  checa(!banco.length, `${largura}px: chamou o banco: ${banco.slice(0, 1)}`);
  await ctx.close();
}
await nav.close(); srv.close();
console.log(relatorio.join("\n"));
if (falhas.length) { console.log("FALHAS:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: indicadores, barra de filtros recolhível e cabeçalho no mesmo padrão nas abas do Financeiro (1280 e 390 px)");
