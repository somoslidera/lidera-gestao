// Financeiro → Ponto de equilíbrio: filtros avançados no padrão de página (#487, #483), em 1280 e 390 px, contra o restaurante fictício.
//  - botão Filtros abre a lateral (no celular, a gaveta), com Dia da semana e Situação do dia;
//  - escolher "Segunda" deixa no dia a dia só as segundas, apaga os outros dias no calendário e a tabela por dia da semana fica com
//    uma linha com dias; o contador do botão diz 1 e o resumo aparece;
//  - o equilíbrio do período e o equilíbrio por dia NÃO mudam com o filtro (são do período inteiro);
//  - Situação "Abaixo do equilíbrio" deixa só barras vermelhas; "Limpar filtros" volta tudo;
//  - roda no cenário "Dias fracos" do Simular, para haver dias no vermelho;
//  - indicadores recolhíveis (Recolher/Mostrar); sem rolagem lateral e sem erro de JS. Print em prints/pe-filtros-390.png.
//
//   python3 ../preview_build.py && node pe-filtros.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio } from "./_relogio.mjs";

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

const le = () => {
  const v = document.querySelector("#view");
  const kv = (rot) => { const k = [...v.querySelectorAll(".kpi-sec .kpi")].find((x) => x.querySelector(".k-lbl").textContent.includes(rot)); return k ? k.querySelector(".k-val").textContent.trim() : null; };
  const lat = v.querySelector("#peFiltrosPainel");
  const barras = [...v.querySelectorAll("[data-pe-graf='dias'] [data-pe-dia]")];
  return {
    bt: !!v.querySelector("#peFiltrosBt"),
    latAberta: !!lat && !lat.hidden && lat.offsetWidth > 0,
    n: ((v.querySelector("#peFiltrosN") || {}).textContent || "").trim(),
    res: ((v.querySelector("[data-pe-f-res]") || {}).textContent || "").trim(),
    eqPer: kv("Equilíbrio do período"), eqDia: kv("Equilíbrio por dia"),
    dows: [...new Set(barras.map((b) => new Date(b.dataset.peDia + "T12:00:00").getDay()))],
    sts: [...new Set(barras.map((b) => b.dataset.peSt))],
    nBarras: barras.length,
    cal: v.querySelectorAll("[data-pe-cal]").length,
    calFora: v.querySelectorAll("[data-pe-cal].pe-fora").length,
    linhasComDias: [...v.querySelectorAll("tr[data-pe-linha]")].filter((tr) => !/—/.test(tr.children[2].textContent)).length,
    indRec: !!v.querySelector(".kpi-sec.pg-ind-pe.pg-ind-rec"),
    lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
};

async function escolhe(pag, dd, rotulo) {
  await pag.click(`#${dd} .msel-btn`);
  await pag.click(`#${dd} .msel-it:has-text("${rotulo}")`);
  await pag.click(`#${dd} .msel-foot .btn-primary`);
  await pag.waitForTimeout(400);
}

async function roda(rotulo, opts) {
  const ctx = await nav.newContext(opts);
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.evaluate(() => { try { Object.keys(localStorage).filter((k) => k.startsWith("flow_pg_")).forEach((k) => localStorage.removeItem(k)); } catch (e) {} flowSim.diasFracos();   // cenário do Simular: custo fixo maior deixa dias abaixo do equilíbrio (a demo pura fecha tudo no verde)
    ["flowPreviewFaixa", "fsimBtn"].forEach((id) => { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; }); });   // só do preview: cobre o Aplicar da folha
  await pag.waitForTimeout(500);
  await pag.click("#view .fin-nav-seta[aria-label='Período anterior']"); await pag.waitForTimeout(500);   // mês inteiro (novembro)
  const a = await pag.evaluate(le);
  checa(a.bt && !a.latAberta && !a.n, `${rotulo}: botão Filtros ausente ou lateral aberta de início: ${JSON.stringify(a)}`);
  checa(a.nBarras >= 28 && a.calFora === 0, `${rotulo}: sem filtro, esperava o mês inteiro: ${a.nBarras} barras, ${a.calFora} apagados`);
  checa(a.indRec === (rotulo === "390"), `${rotulo}: indicadores deviam começar ${rotulo === "390" ? "recolhidos" : "abertos"}`);
  if (a.indRec) { await pag.click("#view .pg-ind-pe .pg-ind-bt"); await pag.waitForTimeout(200); }
  const a2 = await pag.evaluate(le);
  checa(!a2.indRec, `${rotulo}: Mostrar não abriu os indicadores`);

  await pag.click("#peFiltrosBt"); await pag.waitForTimeout(300);
  checa((await pag.evaluate(le)).latAberta, `${rotulo}: o botão Filtros não abriu a lateral`);
  await escolhe(pag, "peDowDd", "Segunda");
  const b = await pag.evaluate(le);
  checa(b.n === "1" && /dias/.test(b.res), `${rotulo}: contador ou resumo do filtro: ${JSON.stringify({ n: b.n, res: b.res })}`);
  checa(b.dows.length === 1 && b.dows[0] === 1 && b.nBarras >= 4 && b.nBarras <= 5, `${rotulo}: com Segunda, o dia a dia devia ter só segundas: ${JSON.stringify(b.dows)} em ${b.nBarras}`);
  checa(b.cal === a.cal && b.calFora === a.cal - b.nBarras, `${rotulo}: calendário devia apagar os outros dias: ${b.calFora} de ${b.cal}`);
  checa(b.linhasComDias === 1, `${rotulo}: tabela por dia da semana com ${b.linhasComDias} linhas com dias`);
  checa(b.eqPer === a2.eqPer && b.eqDia === a2.eqDia, `${rotulo}: o filtro mudou o equilíbrio (${a2.eqPer} → ${b.eqPer}; ${a2.eqDia} → ${b.eqDia})`);

  if (rotulo === "390") { const g = await pag.evaluate(le); if (!g.latAberta) { await pag.click("#peFiltrosBt"); await pag.waitForTimeout(300); } }
  await pag.click("#view .pg-lat-pe .gp-link"); await pag.waitForTimeout(400);   // Limpar filtros
  if (rotulo === "390") { const g = await pag.evaluate(le); if (!g.latAberta) { await pag.click("#peFiltrosBt"); await pag.waitForTimeout(300); } }
  await escolhe(pag, "peStDd", "Abaixo do equilíbrio");
  const c = await pag.evaluate(le);
  checa(c.nBarras > 0 && c.sts.length === 1 && c.sts[0] === "vermelho", `${rotulo}: "Abaixo do equilíbrio" devia deixar só vermelhos: ${JSON.stringify(c.sts)} (${c.nBarras})`);
  if (rotulo === "390") {
    checa(c.latAberta, "390: a gaveta devia continuar aberta depois de aplicar");
    await pag.screenshot({ path: join(PRINTS, "pe-filtros-390-gaveta.png") });
    await pag.click("#peLatVer"); await pag.waitForTimeout(300);
    checa(!(await pag.evaluate(le)).latAberta, "390: Ver N dias não fechou a gaveta");
  }
  checa(!c.lateral, `${rotulo}: rolagem lateral`);
  await pag.evaluate(() => scrollTo(0, 0));
  await pag.screenshot({ path: join(PRINTS, `pe-filtros-${rotulo}.png`) });
  await pag.click("#peFiltrosLimpar"); await pag.waitForTimeout(400);
  const d = await pag.evaluate(le);
  checa(!d.n && d.nBarras === a.nBarras && d.calFora === 0, `${rotulo}: Limpar filtros não voltou ao período inteiro: ${JSON.stringify({ n: d.n, b: d.nBarras, f: d.calFora })}`);
  checa(!erros.length, `${rotulo}: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
try {
  await roda("1280", { viewport: { width: 1280, height: 900 } });
  await roda("390", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
} finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("FALHOU pe-filtros:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("ok pe-filtros");
