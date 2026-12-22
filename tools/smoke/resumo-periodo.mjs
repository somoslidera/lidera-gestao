// Resumo Receitas/Despesas/Resultado de Lançamentos (#374): mês inteiro escolhido como período dá o mesmo que o filtro de mês. 1280 e 390 px.
//   python3 ../preview_build.py && node resumo-periodo.mjs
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
const BASE = `http://127.0.0.1:${srv.address().port}`;
const falhas = [];
const checa = (c, m) => { if (!c) falhas.push(m); };
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{23F0}-\u{23FF}]/u;
const lado = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const linhas = (pag) => pag.evaluate(() => [...document.querySelectorAll("#view table.hc-tab tbody tr")].filter((tr) => tr.style.display !== "none").length);
const tela = async (pag, js, arg) => { await pag.evaluate(js, arg); await pag.waitForTimeout(350); };


// Marcas da Visão Geral do Financeiro no miolo da tela (não podem aparecer fora do Financeiro).

const nb = (x) => x.replace(/\s/g, " ").trim();
const resumoTela = (pag) => pag.evaluate(() => [...document.querySelectorAll("#view .fin-ind .k-val")].slice(0, 3).map((b) => b.textContent));
for (const w of [1280, 390]) {
  const mob = w < 600;
  const ctx = await nav.newContext({ viewport: { width: w, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
  await fixarRelogio(ctx);  // relógio fixo (#450)
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/#/financeiro/lancamentos", { waitUntil: "load" });   // demo: mock (restaurante fictício completo)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(1500);
  const ym = await pag.evaluate(() => { const ms = [...new Set(DB.lancamentos.map((l) => l.data.slice(0, 7)))].sort(); return ms[ms.length - 2]; });
  const ult = await pag.evaluate((m) => { const [y, n] = m.split("-").map(Number); return m + "-" + String(new Date(y, n, 0).getDate()).padStart(2, "0"); }, ym);
  // mês pelo filtro de mês
  await pag.evaluate((m) => { finDe = ""; finAte = ""; if (typeof setYM === "function") setYM(m); lancAba = "feitos"; finTab = "lanc"; go("financeiro"); viewFinanceiro(); }, ym);
  await pag.waitForTimeout(400);
  const mesTela = await pag.evaluate(() => { const d = dreLanc(curYM()); return { ym: curYM(), t: [fmtBRL(d.recTot), fmtBRL(d.despTot), fmtBRL(d.resultado)] }; });
  // o mesmo mês pelo filtro de período
  await pag.evaluate(([m, a, b]) => { finDe = a; finAte = b; viewFinanceiro(); }, [ym, ym + "-01", ult]);
  await pag.waitForTimeout(400);
  const per = await resumoTela(pag);
  const esperado = await pag.evaluate(([a, b]) => { const d = dreLancIntervalo(a, b); return [fmtBRL(d.recTot), fmtBRL(d.despTot), fmtBRL(d.resultado)]; }, [ym + "-01", ult]);
  const mesFiltro = await pag.evaluate(([m]) => { const d = dreLanc(m); return [fmtBRL(d.recTot), fmtBRL(d.despTot), fmtBRL(d.resultado)]; }, [ym]);
  checa(per.length === 3, `${w}: resumo não apareceu`);
  checa(JSON.stringify(per.map(nb)) === JSON.stringify(esperado.map(nb)), `${w}: resumo do período ${per} ≠ regra do DRE ${esperado}`);
  checa(JSON.stringify(per.map(nb)) === JSON.stringify(mesFiltro.map(nb)), `${w}: resumo do período ${per} ≠ resumo do mês ${mesFiltro}`);
  const sobra = await lado(pag); checa(sobra <= 1, `${w}: rolagem lateral de ${sobra}px`);
  if (mob) await pag.screenshot({ path: join(PRINTS, "resumo-periodo-390.png") });
  checa(erros.length === 0, `${w}: erros de página: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU:\n" + falhas.join("\n")); process.exit(1); }
console.log("resumo-periodo: ok");
