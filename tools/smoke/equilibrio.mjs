// Financeiro → Ponto de equilíbrio (15/12/2026), contra o restaurante fictício do preview, em 1280 e 390 px:
//  - a aba existe no Financeiro e no endereço #/financeiro/ponto-de-equilibrio;
//  - indicadores na .kpi-sec (equilíbrio do período, por dia, dias no vermelho, resultado acumulado);
//  - gráfico dia a dia com uma barra por dia que já passou e a linha do equilíbrio; por dia da semana com 7 rótulos;
//    calendário com um quadrinho por dia; últimos 12 meses com barras;
//  - a conta fecha: dias verdes + vermelhos = dias com venda; o resultado de cada dia é venda × MC − fixo do dia;
//    no mês anterior (fechado) a soma dos dias bate com faturamento × MC − fixos do período;
//  - trocar o período redesenha; sem rolagem lateral no celular; sem erro de JS. Prints em prints/equilibrio-*.png.
//
//   python3 ../preview_build.py && node equilibrio.mjs
import { chromium } from "playwright";
import { fixarRelogio } from "./_relogio.mjs";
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

async function abrir(ctx) {
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.evaluate(() => { finTab = "equilibrio"; go("financeiro"); });
  await pag.waitForTimeout(600);
  return { pag, erros };
}
const le = () => {
  const v = document.querySelector("#view");
  return {
    hash: location.hash,
    aba: !!v.querySelector(".pill-filter.tabs [aria-selected='true']") && v.querySelector(".pill-filter.tabs [aria-selected='true']").textContent.trim(),
    kpis: [...v.querySelectorAll(".kpi-sec .kpi .k-lbl")].map((k) => k.textContent.trim()),
    barrasDia: v.querySelectorAll("[data-pe-graf='dias'] [data-pe-dia]").length,
    linhaPE: [...v.querySelectorAll("[data-pe-graf='dias'] text")].some((t) => /equilíbrio/.test(t.textContent)),
    dow: v.querySelectorAll("[data-pe-graf='dow'] text").length,
    linhasDow: v.querySelectorAll("[data-pe-linha]").length,
    cal: v.querySelectorAll("[data-pe-cal]").length,
    meses: v.querySelectorAll("[data-pe-graf='meses'] [data-pe-mes]").length,
    lat: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
};
// a conta, direto nas funções do app
const conta = () => {
  const R = periodoRange("mesAnterior"); const t = totaisGerais(R); const P = peDias(R, t);
  const soma = P.dias.filter((x) => x.res != null).reduce((s, x) => s + x.res, 0);
  const esperado = t.faturamento * (t.mcPctEq / 100) - t.fixosPE;
  const dias = new Date(R.ate + "T12:00:00").getDate();
  const umDia = P.dias.find((x) => x.st === "verde" || x.st === "vermelho");
  return { ok: P.ok, nDias: P.dias.length, dias, verdes: P.verdes, verm: P.vermelhos, cont: P.contados, soma, esperado,
    diaOk: umDia ? Math.abs(umDia.res - (umDia.rec * P.mc - umDia.fixo)) < 0.01 : false,
    peDiaOk: isFinite(P.peDia) && Math.abs(P.peDia * P.mc - P.fixoDia) < 0.01, nAb: P.nAb };
};

async function computador() {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
  await fixarRelogio(ctx);  // relógio fixo (#450)
  const { pag, erros } = await abrir(ctx);
  let s = await pag.evaluate(le);
  checa(s.hash === "#/financeiro/ponto-de-equilibrio", "1280: endereço da aba = " + s.hash);
  checa(s.aba === "Ponto de equilíbrio", "1280: aba ativa = " + s.aba);
  checa(s.kpis.length === 4 && s.kpis.some((k) => /Dias no vermelho/.test(k)), "1280: indicadores = " + JSON.stringify(s.kpis));
  checa(s.barrasDia > 0 && s.linhaPE, `1280: gráfico dia a dia sem barras (${s.barrasDia}) ou sem a linha do equilíbrio (${s.linhaPE})`);
  checa(s.linhasDow === 7, "1280: tabela por dia da semana com " + s.linhasDow + " linhas");
  checa(s.cal >= 28, "1280: calendário com " + s.cal + " dias");
  checa(s.meses >= 3, "1280: últimos 12 meses com " + s.meses + " barras");
  await pag.screenshot({ path: join(PRINTS, "equilibrio-1280.png"), fullPage: true });

  const c = await pag.evaluate(conta);
  checa(c.ok, "conta: equilíbrio não calculado no mês anterior da demo");
  checa(c.nDias === c.dias, `conta: ${c.nDias} dias no mês anterior, esperado ${c.dias}`);
  checa(c.verdes + c.verm === c.cont && c.cont > 0, `conta: verdes ${c.verdes} + vermelhos ${c.verm} ≠ ${c.cont}`);
  checa(Math.abs(c.soma - c.esperado) < 0.05, `conta: soma dos dias ${c.soma.toFixed(2)} ≠ faturamento × MC − fixos ${c.esperado.toFixed(2)}`);
  checa(c.diaOk && c.peDiaOk, "conta: resultado ou equilíbrio do dia fora da fórmula");

  // trocar o período redesenha (Últimos 3 meses = mais dias)
  await pag.selectOption("#topActions select[aria-label='Período']", "ult3"); await pag.waitForTimeout(500);
  const s3 = await pag.evaluate(le);
  checa(s3.barrasDia > s.barrasDia, `1280: últimos 3 meses com ${s3.barrasDia} barras, não mais que o mês (${s.barrasDia})`);
  await pag.screenshot({ path: join(PRINTS, "equilibrio-1280-3meses.png"), fullPage: true });

  // #408: a aba diz qual CMV usou, nos 4 tipos de fonte, com o mesmo nome do cartão da Meta (PE_FONTE_NOME)
  for (const fonte of ["lanc", "real", "teorico", "manual"]) {
    const c = await pag.evaluate((fo) => { DB.fin.peCmvFonte = fo; if (fo === "manual") DB.fin.peCmvManual = 33.5; setPeriodo("mes"); finTab = "equilibrio"; viewFinanceiro();
      const el = document.querySelector("#view [data-pe-cmv]"), R = periodoRange(), t = totaisGerais(R), u = peCmvUsado(R, t);
      return { txt: el ? el.textContent.replace(/\s+/g, " ").trim() : "", marca: el && el.getAttribute("data-pe-cmv"), u, nome: PE_FONTE_NOME[u.fonte], pct: fmtPct(t.cmvEqPct), rot: R.label, dica: el ? (el.querySelector("[data-dica]") || { getAttribute: () => "" }).getAttribute("data-dica") : "" }; }, fonte);
    checa(c.txt.startsWith("CMV usado: " + c.nome + " " + c.pct), `fonte ${fonte}: texto da aba = "${c.txt}", esperado começar por "CMV usado: ${c.nome} ${c.pct}"`);
    checa(c.marca === c.u.fonte, `fonte ${fonte}: marca ${c.marca} ≠ fonte usada ${c.u.fonte}`);
    if (fonte === "manual") { checa(c.u.fonte === "manual" && /33,5%/.test(c.txt), `fonte manual: "${c.txt}" sem os 33,5% digitados`); checa(!c.txt.includes(c.rot), `fonte manual: valor digitado não tem período ("${c.txt}")`); }
    else checa(c.txt.includes("(" + c.rot + ")"), `fonte ${fonte}: sem o período (${c.rot}) em "${c.txt}"`);
    if (fonte === "lanc" || fonte === "teorico") checa(c.u.fonte === fonte, `fonte ${fonte}: a demo tinha de usar a própria fonte, usou ${c.u.fonte}`);
    checa(c.u.caiu === (c.u.fonte !== fonte) && (!c.u.caiu || /sem .+ no período/.test(c.txt)), `fonte ${fonte}: troca de fonte sem aviso ("${c.txt}")`);
    checa(/último mês fechado/.test(c.dica) && /Dashboard/.test(c.dica), `fonte ${fonte}: a dica não explica a diferença para o Dashboard`);
  }
  await pag.evaluate(() => { DB.fin.peCmvFonte = "lanc"; viewFinanceiro(); }); await pag.waitForTimeout(300);
  await pag.screenshot({ path: join(PRINTS, "equilibrio-1280-cmv.png") });
  // cenário "Dias fracos" do Simular: custo fixo maior deixa dias abaixo do equilíbrio (vermelho no gráfico e no calendário)
  await pag.evaluate(() => flowSim.diasFracos()); await pag.waitForTimeout(600);
  const f = await pag.evaluate(() => ({ verm: document.querySelectorAll("#view [data-pe-graf='dias'] [data-pe-st='vermelho']").length,
    cal: document.querySelectorAll("#view .pe-cal-d.st-vermelho").length, hash: location.hash }));
  checa(f.verm > 0 && f.cal === f.verm, `dias fracos: ${f.verm} barras vermelhas e ${f.cal} dias vermelhos no calendário`);
  checa(f.hash === "#/financeiro/ponto-de-equilibrio", "dias fracos: abriu " + f.hash);
  await pag.screenshot({ path: join(PRINTS, "equilibrio-1280-fracos.png"), fullPage: true });
  checa(!erros.length, "1280: erro de JS: " + erros.join(" | "));
  await ctx.close();
}
async function celular() {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await fixarRelogio(ctx);  // relógio fixo (#450)
  const { pag, erros } = await abrir(ctx);
  const s = await pag.evaluate(le);
  checa(!s.lat, "390: rolagem lateral");
  checa(s.barrasDia > 0 && s.cal >= 28, "390: gráfico ou calendário vazio");
  const cm = await pag.evaluate(() => { const el = document.querySelector("#view [data-pe-cmv]"); if (!el) return null; const r = el.getBoundingClientRect(); return { txt: el.textContent.replace(/\s+/g, " ").trim(), dir: Math.round(r.right), larg: innerWidth }; });
  checa(cm && /^CMV usado: /.test(cm.txt) && cm.dir <= cm.larg, "390: linha do CMV usado ausente ou cortada: " + JSON.stringify(cm));
  await pag.screenshot({ path: join(PRINTS, "equilibrio-390-cmv.png") });
  await pag.evaluate(() => flowSim.diasFracos()); await pag.waitForTimeout(600);
  checa(!(await pag.evaluate(le)).lat, "390: rolagem lateral com dias fracos");
  await pag.screenshot({ path: join(PRINTS, "equilibrio-390.png"), fullPage: true });
  checa(!erros.length, "390: erro de JS: " + erros.join(" | "));
  await ctx.close();
}
try { await computador(); await celular(); }
catch (e) { falhas.push("exceção: " + (e && e.stack || e)); }
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU equilibrio:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("ok equilibrio: aba, indicadores, dia a dia, dia da semana, calendário, 12 meses, conta e celular");
