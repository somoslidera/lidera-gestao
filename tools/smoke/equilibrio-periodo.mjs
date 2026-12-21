// Financeiro → Ponto de equilíbrio: o período é o navegador do Financeiro (#487), clicando de verdade, em 390 e 1280 px.
//  - ‹ [mês ▾] › no cabeçalho dos indicadores; nenhum seletor de período no topo;
//  - a seta anda um mês, o menu troca para "Últimos 30 dias" e a linha "Período: …" e o gráfico acompanham;
//  - o período vale também para as outras abas do Financeiro (é o mesmo estado);
//  - sem rolagem lateral e sem erro de JS. Print em prints/equilibrio-periodo-390.png.
//
//   python3 ../preview_build.py && node equilibrio-periodo.mjs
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

async function roda(rotulo, opts) {
  const ctx = await nav.newContext(opts);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.evaluate(() => { finTab = "equilibrio"; go("financeiro"); });
  await pag.waitForTimeout(600);
  const le = () => ({
    rot: (document.querySelector("#view .fin-per .msel-btn, #view .fin-per button[aria-haspopup]") || {}).textContent || "",
    per: ((document.querySelector("#view [data-pe-per]") || {}).textContent || "").trim(),
    barras: document.querySelectorAll("#view [data-pe-graf='dias'] [data-pe-dia]").length,
    topo: !!document.querySelector("#topActions select"),
    setas: document.querySelectorAll("#view .kpi-sec-cab .fin-nav-seta").length,
    lat: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  });
  const a = await pag.evaluate(le);
  checa(a.setas === 2 && !a.topo, `${rotulo}: esperava ‹ › nos indicadores e nada no topo: ${JSON.stringify(a)}`);
  checa(/^Período: /.test(a.per), `${rotulo}: linha do período ausente: ${a.per}`);
  await pag.click("#view .fin-nav-seta[aria-label='Período anterior']"); await pag.waitForTimeout(400);
  const b = await pag.evaluate(le);
  checa(b.per !== a.per && /^Período: /.test(b.per), `${rotulo}: a seta ‹ não mudou o período (${a.per} → ${b.per})`);
  checa(b.barras >= 28 && b.barras <= 31, `${rotulo}: mês anterior com ${b.barras} barras`);
  await pag.click("#view .fin-per [aria-haspopup], #view .fin-per .msel-btn");
  await pag.getByText("Últimos 30 dias", { exact: true }).first().click(); await pag.waitForTimeout(500);
  const c = await pag.evaluate(le);
  checa(/Últimos 30 dias/.test(c.per) && c.barras === 30, `${rotulo}: últimos 30 dias: ${c.per} com ${c.barras} barras`);
  const outraAba = await pag.evaluate(() => { finTab = "pagar"; viewFinanceiro(); return (document.querySelector("#view .fin-per") || {}).textContent || ""; });
  checa(/Últimos 30 dias/.test(outraAba), `${rotulo}: Contas a Pagar não herdou o período (${outraAba})`);
  await pag.evaluate(() => { finTab = "equilibrio"; viewFinanceiro(); }); await pag.waitForTimeout(400);
  checa(!(await pag.evaluate(le)).lat, `${rotulo}: rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, `equilibrio-periodo-${rotulo}.png`) });
  checa(!erros.length, `${rotulo}: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
try {
  await roda("1280", { viewport: { width: 1280, height: 900 } });
  await roda("390", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
} finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("FALHOU equilibrio-periodo:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("ok equilibrio-periodo");
