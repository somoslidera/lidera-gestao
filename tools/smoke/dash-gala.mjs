// Teste do Dashboard na Noite de gala (#45 fase 3), no restaurante fictício completo:
// - Gala ligada: a meta é um trilho (preenchido = faturamento, traços = Meta Base, de Referência e Super Meta, anel = onde
//   fecha no ritmo atual), com a tabela das metas, o % no topo em fonte de número e o texto de quanto falta por dia;
//   o "N dias de funcionamento" vai para a descrição do cartão; o CMV vira 3 linhas horizontais contra a meta, com
//   [valor, rótulo] na mesma ordem do gráfico antigo (os smokes de CMV leem assim); o gráfico dos 6 meses tem barras finas.
// - As barras crescem ao abrir (classe dsh-anim, só transform) e a classe sai em menos de 1,5 s; com "reduzir movimento",
//   nenhuma animação roda.
// - Celular (390 px): KPIs em 2 colunas, período e "Comparar com" na mesma linha e com 44 px, sem rolagem lateral.
// - Sem tema: o Dashboard continua o de antes (arco da meta e barras verticais do CMV).
// Claro e escuro, sem erro de JS. Prints em prints/dash-gala-*.png.
//
//   python3 ../preview_build.py && node dash-gala.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp" };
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
const erros = [];

async function abrir({ largura, altura, tema, escuro, reduzir }) {
  const mob = largura <= 640;
  const ctx = await nav.newContext({ viewport: { width: largura, height: altura }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1, reducedMotion: reduzir ? "reduce" : "no-preference" });
  await ctx.addInitScript(([t, e]) => {
    try { if (t) localStorage.setItem("flow_tema", t); else localStorage.removeItem("flow_tema"); } catch (x) {}
    if (e) document.addEventListener("DOMContentLoaded", () => document.body.classList.add("dark"));
  }, [tema, escuro]);
  const pag = await ctx.newPage();
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" }); // demo: restaurante fictício completo (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  if (escuro) await pag.evaluate(() => document.body.classList.add("dark"));
  await pag.evaluate(() => go("dashboard"));
  await pag.waitForTimeout(150);
  return { ctx, pag };
}

const le = () => {
  const card = document.querySelector("#view .dsh-pe-card");
  const cmv = document.querySelector("#view .dsh-chart-cmv svg");
  const cmvTx = cmv ? [...cmv.querySelectorAll("text")].map((t) => t.textContent) : [];
  const rects = cmv ? [...cmv.querySelectorAll("rect:not(.dsh-fantasma)")].map((r) => ({ w: +r.getAttribute("width"), h: +r.getAttribute("height") })) : [];
  const ln = cmv && cmv.querySelector("line"); const metaHoriz = ln ? ln.getAttribute("y1") === ln.getAttribute("y2") : null;
  const meses = [...document.querySelectorAll("#view .dsh-chart:not(.dsh-chart-cmv) svg rect")].map((r) => +r.getAttribute("width"));
  const pct = document.querySelector("#view .dsh-meta-hero .dsh-pe-n");
  const kpis = [...document.querySelectorAll("#view .dsh-kpi")].map((k) => k.getBoundingClientRect());
  const sels = [...document.querySelectorAll("#topActions .per-sel select")].map((s) => s.getBoundingClientRect());
  return {
    meta: !!document.querySelector("#view .dsh-meta"), arco: !!document.querySelector("#view .dsh-arc"),
    trilho: !!document.querySelector("#view .dsh-trilho-fill"), marcos: document.querySelectorAll("#view .dsh-trilho b").length,
    proj: !!document.querySelector("#view .dsh-trilho-proj"), tab: document.querySelectorAll("#view .dsh-meta-tab>div").length,
    chipDias: !!(card && card.querySelector(".dsh-head .chip")), desc: card ? card.querySelector(".dsh-head .desc").textContent : "",
    txt: card ? card.innerText.replace(/\s+/g, " ") : "",
    pctFonte: pct ? getComputedStyle(pct).fontFamily : "", pctNum: pct ? getComputedStyle(pct).fontVariantNumeric : "",
    cmvTx, rects, metaHoriz, meses, larguraMeses: (document.querySelector("#view .dsh-chart:not(.dsh-chart-cmv)") || {}).clientWidth || 0,
    anim: !!document.querySelector("#view .dsh-fit.dsh-anim"),
    animando: document.getAnimations().filter((a) => a.animationName === "dshSobe" || a.animationName === "dshAbre").length,
    lat: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    kpiCols: new Set(kpis.map((r) => Math.round(r.top))).size, kpiN: kpis.length,
    sels: sels.map((r) => ({ top: Math.round(r.top), h: r.height, r: r.right })), w: innerWidth,
  };
};

// 1) Gala, computador e celular, claro e escuro
for (const [largura, altura] of [[1280, 800], [390, 844]]) {
  for (const escuro of [false, true]) {
    const L = `gala ${largura} ${escuro ? "escuro" : "claro"}`;
    const { ctx, pag } = await abrir({ largura, altura, tema: "gala", escuro });
    const a = await pag.evaluate(le);
    checa(a.anim && a.animando > 0, `${L}: o gráfico não anima ao abrir (classe ${a.anim}, animações ${a.animando})`);
    await pag.waitForTimeout(1500);
    const d = await pag.evaluate(le);
    checa(!d.anim, `${L}: a classe dsh-anim não saiu depois da animação`);
    checa(d.meta && !d.arco, `${L}: a meta não virou trilho (trilho ${d.meta}, arco ${d.arco})`);
    checa(d.trilho && d.marcos === 3 && d.tab >= 3, `${L}: trilho incompleto (preenchido ${d.trilho}, marcos ${d.marcos}, linhas ${d.tab})`);
    checa(d.proj && /No ritmo atual/.test(d.txt), `${L}: falta o "No ritmo atual" (o mês de hoje está em andamento)`);
    for (const n of ["Meta Base", "Meta de Referência", "Super Meta"]) checa(d.txt.includes(n), `${L}: cartão da meta sem "${n}"`);
    checa(/Faltam .* por dia/.test(d.txt), `${L}: cartão da meta sem quanto falta por dia: ${d.txt.slice(0, 160)}`);
    checa(!d.chipDias && /dias de funcionamento/.test(d.desc), `${L}: "dias de funcionamento" deveria ir para a descrição (chip ${d.chipDias}, desc "${d.desc}")`);
    checa(!/serif/i.test(d.pctFonte.replace(/sans-serif/gi, "")) && /tabular/.test(d.pctNum), `${L}: % da meta fora da fonte de número (${d.pctFonte} / ${d.pctNum})`);
    const iR = d.cmvTx.indexOf("Real");
    checa(d.cmvTx.length === 6 && iR > 0 && /%|—/.test(d.cmvTx[iR - 1]), `${L}: textos do CMV fora do contrato [valor, rótulo]: ${d.cmvTx.join(" | ")}`);
    checa(d.metaHoriz === false && d.rects.length === 3 && d.rects.every((r) => r.w >= r.h), `${L}: as barras do CMV não estão na horizontal ${JSON.stringify(d.rects)}`);
    checa(d.meses.length > 0 && Math.max(...d.meses) <= 24, `${L}: barras dos 6 meses grossas (${Math.max(...d.meses)} px)`);
    checa(!d.lat, `${L}: rolagem lateral`);
    if (largura === 390) {
      checa(d.kpiN === 4 && d.kpiCols === 2, `${L}: KPIs deveriam ficar em 2 colunas (${d.kpiN} cartões em ${d.kpiCols} linhas)`);
      checa(d.sels.length === 2 && d.sels[0].top === d.sels[1].top, `${L}: período e "Comparar com" fora da mesma linha ${JSON.stringify(d.sels)}`);
      checa(d.sels.every((s) => s.h >= 44 && s.r <= d.w + 0.5), `${L}: seletor com menos de 44 px ou fora da tela ${JSON.stringify(d.sels)}`);
    }
    await pag.screenshot({ path: join(PRINTS, `dash-gala-${largura}-${escuro ? "escuro" : "claro"}.png`), fullPage: largura === 390 });
    await ctx.close();
  }
}

// 2) Gala com "reduzir movimento": nada anima
{
  const { ctx, pag } = await abrir({ largura: 1280, altura: 800, tema: "gala", reduzir: true });
  const d = await pag.evaluate(le);
  checa(d.animando === 0, `gala reduzir movimento: ${d.animando} animação(ões) rodando`);
  await ctx.close();
}

// 3) Sem tema: o Dashboard de antes
for (const largura of [1280, 390]) {
  const { ctx, pag } = await abrir({ largura, altura: largura > 640 ? 800 : 844, tema: "" });
  await pag.waitForTimeout(300);
  const d = await pag.evaluate(le);
  checa(!d.meta && d.arco, `sem tema ${largura}: o cartão da meta mudou (trilho ${d.meta}, arco ${d.arco})`);
  checa(d.metaHoriz === true, `sem tema ${largura}: o CMV deveria continuar em barras verticais (linha da meta na horizontal)`);
  checa(!d.anim && d.animando === 0, `sem tema ${largura}: animação ligada fora da Gala`);
  await ctx.close();
}

checa(!erros.length, `erro de JavaScript: ${erros.slice(0, 3).join(" | ")}`);
await nav.close(); srv.close();
if (falhas.length) { console.log("dash-gala: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`dash-gala: ok (prints em ${PRINTS})`);
