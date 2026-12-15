// Teste da sub-aba Gráfico do DRE e do Fluxo de Caixa (#318), contra o restaurante fictício do preview (_site/, sem banco).
// Só exibição: nada é gravado.
//  - as duas telas têm as sub-abas Tabela · Gráfico (subabasHTML, filhas diretas do #view);
//  - o gráfico tem um ponto por período do "Ver por" e os valores saem das mesmas funções da tabela (dreDe; movimentos de liqDe);
//  - Comparar com (período anterior, mesmo período do ano anterior) acrescenta a segunda série, tracejada, com o mesmo número de pontos;
//  - escolher as linhas tira e põe a série; a escolha fica no aparelho;
//  - 1280 px e 390 px, sem rolagem lateral e sem erro de JS.
//
//   python3 ../preview_build.py && node grafico.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };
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

const checa = (c, m) => { if (!c) falhas.push(m); };
const semRolagem = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const espera = (pag, ms = 300) => pag.waitForTimeout(ms);


async function abrir(pag, tab) {
  await pag.evaluate((t) => { finTab = t; go("financeiro"); }, tab); await espera(pag, 400);
  if (tab === "fluxo") { await pag.evaluate(() => { const h = hojeISO(); finDe = diasSoma(h, -150); finAte = diasSoma(h, 95); viewFinanceiro(); }); await espera(pag); }
}
// pontos de cada série no SVG
const leSvg = (pag) => pag.evaluate(() => {
  const svg = document.querySelector("#view svg.graf-svg"); if (!svg) return null;
  const gs = [...svg.querySelectorAll("g[data-graf-serie]")].map((g) => ({ s: g.getAttribute("data-graf-serie"), cmp: g.getAttribute("data-graf-cmp") === "1",
    pts: [...g.querySelectorAll("circle")].map((c) => ({ k: c.getAttribute("data-graf-k"), v: +c.getAttribute("data-graf-v") })) }));
  return { tela: svg.getAttribute("data-graf"), n: +svg.getAttribute("data-graf-n"), gs };
});

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);

  // ================= DRE =================
  await abrir(pag, "dre");
  const sub = await pag.evaluate(() => { const b = document.querySelector("#view > .subabas.graf-subabas"); return b ? [...b.querySelectorAll("button")].map((x) => x.getAttribute("data-aba")) : null; });
  checa(JSON.stringify(sub) === '["tabela","grafico"]', `${largura}/DRE: sem as sub-abas Tabela · Gráfico filhas do #view (${JSON.stringify(sub)})`);
  checa(await pag.locator(".dre-table, .fxp-tab").count() > 0, `${largura}/DRE: a sub-aba Tabela deveria abrir por padrão`);
  await pag.locator('.graf-subabas button[data-aba="grafico"]').click(); await espera(pag, 400);
  checa(await pag.locator(".dre-table").count() === 0, `${largura}/DRE: a tabela continua aparecendo no Gráfico`);
  for (const agr of ["mes", "tri", "semana"]) {
    await pag.locator(`.dre-agr button[data-dreagr="${agr}"]`).click(); await espera(pag, 350);
    const G = await leSvg(pag);
    const esp = await pag.evaluate(() => dreGrafPontos().map((pt) => ({ k: pt.p.k, rec: +(+dreDe(pt.p).recTot).toFixed(2), luc: +(+dreDe(pt.p).resultado).toFixed(2) })));
    checa(!!G && G.tela === "dre", `${largura}/DRE ${agr}: sem o gráfico`);
    if (!G) continue;
    const rec = G.gs.find((g) => g.s === "rec" && !g.cmp), luc = G.gs.find((g) => g.s === "lucro" && !g.cmp);
    checa(!!rec && !!luc && !!G.gs.find((g) => g.s === "cmv" && !g.cmp), `${largura}/DRE ${agr}: linhas padrão (Receita, CMV, Lucro) ausentes`);
    checa(G.gs.every((g) => !g.cmp), `${largura}/DRE ${agr}: série de comparação sem pedir`);
    checa(esp.length >= 2 && G.n === esp.length, `${largura}/DRE ${agr}: ${G.n} pontos para ${esp.length} períodos`);
    if (rec && luc) {
      checa(rec.pts.length === esp.length && rec.pts.every((p, i) => p.k === esp[i].k && Math.abs(p.v - esp[i].rec) < 0.02), `${largura}/DRE ${agr}: a receita do gráfico não bate com o dreDe de cada período`);
      checa(luc.pts.every((p, i) => Math.abs(p.v - esp[i].luc) < 0.02), `${largura}/DRE ${agr}: o lucro do gráfico não bate com o dreDe`);
    }
    checa(await semRolagem(pag) <= 1, `${largura}/DRE ${agr}: rolagem lateral`);
  }
  await pag.locator('.dre-agr button[data-dreagr="mes"]').click(); await espera(pag, 350);
  // Comparar com: período anterior
  await pag.selectOption("#graf_cmp_dre", "ant"); await espera(pag, 350);
  let G = await leSvg(pag);
  const espAnt = await pag.evaluate(() => dreGrafPontos().map((pt) => +(+dreDe(agrAnterior(pt.p)).recTot).toFixed(2)));
  const recC = G && G.gs.find((g) => g.s === "rec" && g.cmp);
  checa(!!recC && recC.pts.length === G.n, `${largura}/DRE: Comparar com o período anterior não acrescentou a segunda série`);
  if (recC) checa(recC.pts.every((p, i) => Math.abs(p.v - espAnt[i]) < 0.02), `${largura}/DRE: a comparação não é a receita do período anterior`);
  checa(await pag.locator("#view svg.graf-svg path[stroke-dasharray]").count() >= 3, `${largura}/DRE: a comparação deveria ser tracejada`);
  // mesmo período do ano anterior
  await pag.selectOption("#graf_cmp_dre", "ano"); await espera(pag, 350);
  G = await leSvg(pag);
  const espAno = await pag.evaluate(() => dreGrafPontos().map((pt) => pt.cp.de.slice(0, 4) * 1 === pt.p.de.slice(0, 4) - 1 ? +(+dreDe(pt.cp).recTot).toFixed(2) : null));
  const recA = G && G.gs.find((g) => g.s === "rec" && g.cmp);
  checa(!!recA && recA.pts.length === G.n && recA.pts.every((p, i) => espAno[i] != null && Math.abs(p.v - espAno[i]) < 0.02), `${largura}/DRE: Comparar com o ano anterior errado`);
  // tirar e pôr uma linha
  await pag.locator('.graf-series button[data-graf-s="cmv"]').click(); await espera(pag, 350);
  G = await leSvg(pag);
  checa(G && !G.gs.some((g) => g.s === "cmv"), `${largura}/DRE: desligar CMV não tirou a linha`);
  await pag.locator('.graf-series button[data-graf-s="cmv"]').click(); await espera(pag, 350);
  await pag.selectOption("#graf_cmp_dre", "ant"); await espera(pag, 350);
  checa(await semRolagem(pag) <= 1, `${largura}/DRE gráfico: rolagem lateral`);
  if (mob) await pag.screenshot({ path: join(PRINTS, "grafico-390.png"), fullPage: true });
  else await pag.screenshot({ path: join(PRINTS, `grafico-dre-${largura}.png`), fullPage: true });
  // a escolha fica no aparelho: volta no Gráfico ao reabrir
  await abrir(pag, "visao"); await abrir(pag, "dre");
  checa(await pag.locator("#view svg.graf-svg").count() === 1, `${largura}/DRE: a sub-aba Gráfico não ficou lembrada`);
  await pag.locator('.graf-subabas button[data-aba="tabela"]').click(); await espera(pag, 350);
  checa(await pag.locator("#view svg.graf-svg").count() === 0 && await pag.locator(".dre-table, .fxp-tab").count() > 0, `${largura}/DRE: voltar à Tabela não mostrou a tabela`);

  // ================= Fluxo de Caixa =================
  await abrir(pag, "fluxo");
  const subF = await pag.evaluate(() => !!document.querySelector("#view > .subabas.graf-subabas"));
  checa(subF, `${largura}/Fluxo: sem as sub-abas Tabela · Gráfico filhas do #view`);
  await pag.locator('.graf-subabas button[data-aba="grafico"]').click(); await espera(pag, 400);
  for (const v of ["semana", "mes"]) {
    await pag.locator(`.fx-visao button[data-fxv="${v}"]`).click(); await espera(pag, 400);
    const F = await leSvg(pag);
    checa(!!F && F.tela === "fluxo", `${largura}/Fluxo ${v}: sem o gráfico`);
    if (!F) continue;
    // a tabela agrupada desta visão: um ponto por linha de período, mesmas entradas e saídas
    const T = await pag.evaluate(async () => {
      localStorage.setItem("flow_graf_fluxo", "tabela"); localStorage.setItem("flow_fluxo_modo", "lista"); viewFinanceiro();
      const rows = [...document.querySelectorAll("#view table.fx-tab tr.fx-grp")].map((tr) => { const n = (x) => { x = (x || "").replace(/\s/g, ""); if (!x || x === "—") return 0; const neg = /[-−]/.test(x); const val = parseFloat(x.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -val : val; };
        const tds = tr.querySelectorAll(":scope > td.num"); return { k: tr.getAttribute("data-fxg"), ent: n(tds[0].textContent), sai: n(tds[1].textContent) }; });
      localStorage.setItem("flow_graf_fluxo", "grafico"); viewFinanceiro(); return rows;
    });
    const ent = F.gs.find((g) => g.s === "ent" && !g.cmp), sai = F.gs.find((g) => g.s === "sai" && !g.cmp);
    checa(!!ent && !!sai && !!F.gs.find((g) => g.s === "sal" && !g.cmp), `${largura}/Fluxo ${v}: linhas Entradas, Saídas e Saldo ausentes`);
    checa(T.length >= 1 && F.n === T.length, `${largura}/Fluxo ${v}: ${F.n} pontos para ${T.length} períodos da tabela`);
    if (ent && sai) checa(ent.pts.every((p, i) => T[i] && p.k === T[i].k && Math.abs(p.v - T[i].ent) < 0.02) && sai.pts.every((p, i) => Math.abs(p.v - T[i].sai) < 0.02), `${largura}/Fluxo ${v}: entradas/saídas do gráfico não batem com a tabela`);
    checa(await semRolagem(pag) <= 1, `${largura}/Fluxo ${v}: rolagem lateral`);
  }
  await pag.selectOption("#graf_cmp_fluxo", "ant"); await espera(pag, 400);
  const FC = await leSvg(pag);
  const espF = await pag.evaluate(() => { const t = liqTodas().filter((x) => x.data && finFiltroOk(x.lanc));
    return [...document.querySelectorAll('#view svg.graf-svg g[data-graf-serie="ent"][data-graf-cmp="0"] circle')].map((c) => { const p = agrAnterior(agrPeriodo(c.getAttribute("data-graf-k").slice(1) + (c.getAttribute("data-graf-k").length === 8 ? "-01" : ""), "mes"));
      return +t.filter((x) => x.data >= p.de && x.data <= p.ate && grupoTipo(x.lanc.grupo) === "receita").reduce((s, x) => s + x.valor, 0).toFixed(2); }); });
  const entC = FC && FC.gs.find((g) => g.s === "ent" && g.cmp);
  checa(!!entC && entC.pts.length === FC.n, `${largura}/Fluxo: Comparar com não acrescentou a segunda série`);
  if (entC) checa(entC.pts.every((p, i) => Math.abs(p.v - espF[i]) < 0.02), `${largura}/Fluxo: a comparação não soma as entradas do mês anterior`);
  checa(await semRolagem(pag) <= 1, `${largura}/Fluxo gráfico: rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, `grafico-fluxo-${largura}.png`), fullPage: true });

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("grafico: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`grafico: ok (prints em ${PRINTS})`);
