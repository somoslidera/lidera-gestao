// Teste do Controle de CMV no padrão da Lista de Compras (#221): subabas (Contagens · Cálculo · Comparar · Mês a mês) →
// indicadores (presos no topo no computador; no celular rolam com a página) → filtro de período → tabela.
// A Evolução do CMV e a Classificação estão nos indicadores e batem com as contagens fechadas do período; clicar numa classe
// filtra as Contagens e "Ver todas" limpa. O filtro de período (chips 3/6/12 meses, Este ano, Tudo e Escolher datas) muda a
// lista e os indicadores pelo mesmo cálculo. O indicador "CMV real · última" e a linha da tabela abrem o Cálculo daquela
// contagem. Sem emoji, sem fonte serifada nos números, valores cabem nos cartões, sem rolagem lateral e sem erro de JS,
// em 1280 e 390 px. Prints em prints/cmv-topo-*.png.
//
//   python3 ../preview_build.py && node cmv-topo.mjs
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

// o que a tela deveria mostrar, calculado aqui do zero (mesma regra: só contagens fechadas, dentro do período)
const ESPERADO = () => {
  const R = cmvPerRange(), regs = (DB.cmvRegistros || []).map(cmvRegCalc).filter((r) => (!R.de || r.data >= R.de) && (!R.ate || r.data <= R.ate));
  const fech = regs.filter((r) => !r.aberta).sort((a, b) => b.data.localeCompare(a.data));
  const cons = fech.reduce((s, r) => s + r.cmvRS, 0), ven = fech.reduce((s, r) => s + r.ve, 0);
  const n = { Excelente: 0, "Aceitável": 0, "Crítico": 0 }; fech.forEach((r) => n[r.cls]++);
  return { todas: regs.length, fech: fech.length, ultima: fech[0] ? fmtPct(fech[0].pct) : "—", ultimaId: fech[0] ? fech[0].id : "", media: fech.length ? fmtPct(ven ? cons / ven * 100 : 0) : "—",
    barras: Math.min(12, fech.length), cls: n, meses: new Set(fech.map((r) => r.data.slice(0, 7))).size };
};
const TELA = () => {
  const v = document.getElementById("view"), val = (k) => ((v.querySelector(`.cmv-kpi[data-kpi="${k}"] .k-val`) || {}).textContent || "").trim();
  const cls = {}; v.querySelectorAll(".cmv-cls-b").forEach((b) => { cls[b.dataset.cls] = +b.querySelector("b").textContent; });
  const sub = v.querySelector(":scope>.pill-filter.subabas"), kpi = v.querySelector(":scope>.kpi-sec.cmv-kpi-sec"), per = v.querySelector(":scope>.cmv-per");
  const depois = (a, b) => !!(a && b) && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const tb = v.querySelector("table.cmv-regs, table.cmv-mensal, #cmvCalc, #cmvCmp");
  const cabe = [...v.querySelectorAll(".cmv-kpi .k-val, .cmv-cls-b b")].every((e) => e.scrollWidth <= e.clientWidth + 1);
  const serif = [...v.querySelectorAll(".cmv-kpi .k-val, .cmv-cls-b b, .cmv-per-n")].some((e) => /Fraunces|(^|,)\s*"?serif"?\s*(,|$)/i.test(getComputedStyle(e).fontFamily));
  return { primeiro: v.firstElementChild === sub, ordem: depois(sub, kpi) && (per ? depois(kpi, per) && depois(per, tb) : depois(kpi, tb)), aba: (v.querySelector(".cmv-abas button.on") || {}).dataset?.aba,
    ultima: val("ultima"), media: val("media"), barras: v.querySelectorAll(".cmv-evo .cmv-evo-c").length, meta: !!v.querySelector(".cmv-evo .cmv-evo-meta"), cls,
    linhas: v.querySelectorAll("table.cmv-regs tbody tr").length, meses: v.querySelectorAll("table.cmv-mensal tbody tr").length, perN: ((v.querySelector("[data-cmv-per-n]") || {}).textContent || ""),
    cabe, serif, evoNoKpi: !!kpi && !!kpi.querySelector('[data-kpi="evolucao"]'), clsNoKpi: !!kpi && !!kpi.querySelector('[data-kpi="classificacao"]') };
};

for (const w of [1280, 390]) {
  const movel = w < 600;
  const ctx = await nav.newContext({ viewport: { width: w, height: movel ? 844 : 720 }, ...(movel ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {}) });
  const pag = await ctx.newPage();
  const erros = []; pag.on("pageerror", (e) => erros.push(String(e))); pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício: 11 contagens de CMV, uma em andamento, e contagens físicas)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.waitForTimeout(1200);
  await pag.evaluate(() => { cmvAba = "contagens"; cmvPer = { k: "tudo", de: "", ate: "" }; cmvClsF = ""; go("cmv"); });
  await pag.waitForTimeout(500);

  // ---- ordem da tela e indicadores ----
  let E = await pag.evaluate(ESPERADO), T = await pag.evaluate(TELA);
  checa(T.primeiro && T.ordem, `${w}: ordem da tela não é subabas → indicadores → filtro → tabela ${JSON.stringify(T)}`);
  checa(T.evoNoKpi && T.clsNoKpi, `${w}: Evolução e Classificação deviam estar nos indicadores do topo`);
  checa(E.fech >= 6 && E.todas > E.fech, `${w}: o restaurante fictício devia ter contagens fechadas e uma em andamento ${JSON.stringify(E)}`);
  checa(T.ultima === E.ultima && T.media === E.media, `${w}: indicadores não batem (última ${T.ultima}/${E.ultima}, médio ${T.media}/${E.media})`);
  checa(T.barras === E.barras && T.meta, `${w}: Evolução com ${T.barras} barras, esperado ${E.barras} (linha da meta: ${T.meta})`);
  checa(JSON.stringify(T.cls) === JSON.stringify(E.cls), `${w}: Classificação ${JSON.stringify(T.cls)} ≠ ${JSON.stringify(E.cls)}`);
  checa(T.linhas === E.todas && T.perN.startsWith(`${E.todas} contagens`), `${w}: a tabela tem ${T.linhas} linhas, esperado ${E.todas} ("${T.perN}")`);
  checa(T.cabe && !T.serif, `${w}: número cortado no cartão (${T.cabe}) ou em fonte serifada (${T.serif})`);
  checa(!EMO.test(await pag.locator("#view").innerText()), `${w}: emoji no Controle de CMV`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral em Contagens`);
  await pag.screenshot({ path: join(PRINTS, `cmv-topo-${w}.png`) });
  if (movel) await pag.screenshot({ path: join(PRINTS, `cmv-topo-${w}-inteira.png`), fullPage: true });

  // ---- indicadores presos (computador), logo abaixo das subabas; no celular, rolam com a página ----
  const kp = await pag.evaluate(async () => { const rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector(".content"); rol.scrollTop = 3000; await new Promise((ok) => setTimeout(ok, 450));
    const k = document.querySelector("#view>.kpi-sec.cmv-kpi-sec"), sub = document.querySelector("#view>.pill-filter.subabas");
    const r = { rolou: rol.scrollTop > 0, fixa: k.classList.contains("aba-fixa"), subFixa: sub.classList.contains("aba-fixa"), kTop: Math.round(k.getBoundingClientRect().top), subFim: Math.round(sub.getBoundingClientRect().bottom) };
    rol.scrollTop = 0; await new Promise((ok) => setTimeout(ok, 200)); return r; });
  checa(kp.rolou, `${w}: a tela não rolou (o teste dos indicadores presos não vale) ${JSON.stringify(kp)}`);
  checa(kp.subFixa, `${w}: as subabas não ficaram presas ${JSON.stringify(kp)}`);
  if (!movel) checa(kp.fixa && Math.abs(kp.kTop - kp.subFim) <= 2, `${w}: indicadores não ficaram presos abaixo das subabas ${JSON.stringify(kp)}`);
  else checa(!kp.fixa && kp.kTop < kp.subFim, `${w}: no celular os indicadores deviam rolar com a página ${JSON.stringify(kp)}`);

  // ---- Classificação filtra as Contagens ----
  const classe = Object.entries(E.cls).sort((a, b) => b[1] - a[1])[0][0];
  await pag.locator(`#view .cmv-cls-b[data-cls="${classe}"]`).click(); await pag.waitForTimeout(350);
  const fc = await pag.evaluate(() => ({ n: document.querySelectorAll("#view table.cmv-regs tbody tr").length, tags: [...document.querySelectorAll("#view table.cmv-regs tbody tr td .tag")].map((t) => t.className),
    aviso: !!document.querySelector("#view .cmv-filtro-cls"), on: (document.querySelector("#view .cmv-cls-b.on") || {}).dataset?.cls, f: cmvClsF }));
  const tagEsp = classe === "Excelente" ? "tag-green" : classe === "Aceitável" ? "tag-amber" : "tag-red";
  checa(fc.n === E.cls[classe] && fc.tags.every((c) => c.includes(tagEsp)) && fc.aviso && fc.on === classe, `${w}: clicar em ${classe} não filtrou as contagens ${JSON.stringify(fc)}`);
  await pag.locator("#view .cmv-filtro-cls a").click(); await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => !cmvClsF && !document.querySelector("#view .cmv-filtro-cls")), `${w}: "Ver todas" não limpou a Classificação`);

  // ---- filtro de período ----
  for (const k of ["3m", "6m", "ano", "tudo"]) {
    await pag.locator(`#view .cmv-per-chips button[data-per="${k}"]`).click(); await pag.waitForTimeout(300);
    E = await pag.evaluate(ESPERADO); T = await pag.evaluate(TELA);
    const on = await pag.evaluate(() => (document.querySelector("#view .cmv-per-chips button.on") || {}).dataset?.per);
    checa(on === k && T.linhas === E.todas && T.ultima === E.ultima && T.media === E.media && T.barras === E.barras && JSON.stringify(T.cls) === JSON.stringify(E.cls),
      `${w}: período "${k}" não bate ${JSON.stringify({ on, linhas: [T.linhas, E.todas], ultima: [T.ultima, E.ultima], media: [T.media, E.media], barras: [T.barras, E.barras] })}`);
    if (k === "3m") checa(E.todas < (await pag.evaluate(() => DB.cmvRegistros.length)), `${w}: "3 meses" não recortou nada`);
  }
  // Escolher datas: só a penúltima contagem fechada
  const alvo = await pag.evaluate(() => (DB.cmvRegistros || []).map(cmvRegCalc).filter((r) => !r.aberta).sort((a, b) => b.data.localeCompare(a.data))[1].data);
  await pag.locator('#view .cmv-per-chips button[data-per="custom"]').click(); await pag.waitForTimeout(300);
  checa(await pag.locator("#view [data-per-de]").count() === 1 && await pag.locator("#view [data-per-ate]").count() === 1, `${w}: "Escolher datas" não abriu os campos De e Até`);
  await pag.locator("#view [data-per-de]").fill(alvo); await pag.locator("#view [data-per-de]").dispatchEvent("change"); await pag.waitForTimeout(250);
  await pag.locator("#view [data-per-ate]").fill(alvo); await pag.locator("#view [data-per-ate]").dispatchEvent("change"); await pag.waitForTimeout(300);
  E = await pag.evaluate(ESPERADO); T = await pag.evaluate(TELA);
  checa(E.todas === 1 && T.linhas === 1 && T.barras === 1 && T.ultima === E.ultima, `${w}: período de um dia (${alvo}) devia mostrar 1 contagem ${JSON.stringify({ E, linhas: T.linhas, barras: T.barras })}`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral com as datas abertas`);
  if (movel) await pag.screenshot({ path: join(PRINTS, `cmv-topo-${w}-datas.png`) });
  await pag.locator('#view .cmv-per-chips button[data-per="tudo"]').click(); await pag.waitForTimeout(300);
  E = await pag.evaluate(ESPERADO);

  // ---- "CMV real · última" e a linha da tabela abrem o Cálculo ----
  await pag.locator('#view .cmv-kpi[data-kpi="ultima"]').click(); await pag.waitForTimeout(350);
  const c1 = await pag.evaluate(() => ({ aba: cmvAba, calc: (document.querySelector("#cmvCalc") || {}).dataset?.cmvCalc, sel: (document.querySelector("#cmvCalc select") || {}).value }));
  checa(c1.aba === "calculo" && c1.calc === "ok" && c1.sel === E.ultimaId, `${w}: o indicador da última contagem não abriu o cálculo dela ${JSON.stringify(c1)}`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral no Cálculo`);
  await pag.screenshot({ path: join(PRINTS, `cmv-topo-calculo-${w}.png`) });
  await pag.locator('#view .cmv-abas button[data-aba="contagens"]').click(); await pag.waitForTimeout(300);
  const id2 = await pag.evaluate(() => (DB.cmvRegistros || []).map(cmvRegCalc).filter((r) => !r.aberta).sort((a, b) => b.data.localeCompare(a.data))[2].id);
  await pag.locator(`#view tr[data-cmv-reg="${id2}"] td:first-child`).click(); await pag.waitForTimeout(350);
  checa(await pag.evaluate((id) => cmvAba === "calculo" && (document.querySelector("#cmvCalc select") || {}).value === id, id2), `${w}: tocar na linha não abriu o cálculo daquela contagem`);

  // ---- Comparar e Mês a mês ----
  await pag.locator('#view .cmv-abas button[data-aba="comparar"]').click(); await pag.waitForTimeout(350);
  T = await pag.evaluate(TELA);
  checa(await pag.evaluate(() => (document.querySelector("#cmvCmp") || {}).dataset?.cmvCmp === "ok") && T.ordem && T.aba === "comparar", `${w}: subaba Comparar sem a comparação de contagens`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral em Comparar`);
  await pag.screenshot({ path: join(PRINTS, `cmv-topo-comparar-${w}.png`) });
  await pag.locator('#view .cmv-abas button[data-aba="mensal"]').click(); await pag.waitForTimeout(350);
  T = await pag.evaluate(TELA);
  checa(T.meses === E.meses && T.meses > 0 && T.ordem, `${w}: Mês a mês com ${T.meses} meses, esperado ${E.meses}`);
  checa((await lado(pag)) <= 1, `${w}: rolagem lateral em Mês a mês`);
  checa(!EMO.test(await pag.locator("#view").innerText()), `${w}: emoji em Mês a mês`);

  // ---- sem contagens: nada quebra ----
  await pag.evaluate(() => { DB.cmvRegistros = []; cmvAba = "contagens"; viewCMV(); }); await pag.waitForTimeout(250);
  T = await pag.evaluate(TELA);
  checa(T.ultima === "—" && T.barras === 0 && !!(await pag.$("#view .empty")), `${w}: sem contagens, os indicadores deviam ficar vazios e a tabela mostrar o começo ${JSON.stringify(T)}`);

  checa(!erros.length, `${w}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}
await nav.close();
srv.close();
if (falhas.length) { console.error("cmv-topo: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`cmv-topo: ok (prints em ${PRINTS})`);
