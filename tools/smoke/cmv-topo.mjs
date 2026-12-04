// Teste do Controle de CMV no padrão da Lista de Compras (#221): subabas presas (Contagens · Cálculo · Comparar · Mês a mês) →
// indicadores em 2 linhas de 3 (rolam com a página) → filtro de período → tabela. Análise vertical/horizontal em R$ ou % nas tabelas.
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

  // ---- indicadores em 2 linhas de 3 no computador (no celular, 2 colunas) ----
  const lin = await pag.evaluate(() => [...document.querySelectorAll("#view .cmv-kpis>.kpi")].map((k) => ({ id: k.dataset.kpi, top: Math.round(k.getBoundingClientRect().top) })));
  checa(lin.length === 6, `${w}: devia haver 6 indicadores ${JSON.stringify(lin)}`);
  if (!movel) checa(lin[0].top === lin[1].top && lin[1].top === lin[2].top && lin[3].top === lin[4].top && lin[4].top === lin[5].top && lin[3].top > lin[0].top,
    `${w}: indicadores deviam ficar em 2 linhas de 3 ${JSON.stringify(lin)}`);
  // ---- só as subabas ficam presas; os indicadores (2 andares) rolam com a página ----
  const kp = await pag.evaluate(async () => { const rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector(".content"); rol.scrollTop = 3000; await new Promise((ok) => setTimeout(ok, 450));
    const k = document.querySelector("#view>.kpi-sec.cmv-kpi-sec"), sub = document.querySelector("#view>.pill-filter.subabas");
    const r = { rolou: rol.scrollTop > 0, fixa: k.classList.contains("aba-fixa"), subFixa: sub.classList.contains("aba-fixa"), kTop: Math.round(k.getBoundingClientRect().top), subFim: Math.round(sub.getBoundingClientRect().bottom) };
    rol.scrollTop = 0; await new Promise((ok) => setTimeout(ok, 200)); return r; });
  checa(kp.rolou, `${w}: a tela não rolou (o teste dos indicadores presos não vale) ${JSON.stringify(kp)}`);
  checa(kp.subFixa, `${w}: as subabas não ficaram presas ${JSON.stringify(kp)}`);
  checa(!kp.fixa && kp.kTop < kp.subFim, `${w}: os indicadores deviam rolar com a página ${JSON.stringify(kp)}`);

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

  // ---- análise vertical × horizontal, em R$ ou % (Mês a mês, Contagens e Comparar) ----
  const LE = (sel) => pag.evaluate((sel) => { const n = (t) => { t = (t || "").replace(/−/g, "-").replace(/[^-0-9,.]/g, "").replace(/\./g, "").replace(",", "."); return t === "" || t === "-" ? null : +t; };
    return [...document.querySelectorAll(sel + " tbody tr")].map((tr) => { const o = { aberta: !!tr.querySelector(".tag-amber") }; tr.querySelectorAll("td[data-c]").forEach((td) => { const x = td.cloneNode(true); x.querySelectorAll(".gp-mini").forEach((m) => m.remove()); o[td.dataset.c] = n(x.textContent); }); return o; }); }, sel);
  const VIS = async (t, a, u) => { await pag.locator(`#view [data-cmv-vis="${t}"] .visoes button[data-visao="${a}"]`).click(); await pag.waitForTimeout(250);
    await pag.locator(`#view [data-cmv-vis="${t}"] .cmv-un button[data-un="${u}"]`).click(); await pag.waitForTimeout(250); };
  const perto = (a, b, tol) => a != null && b != null && Math.abs(a - b) <= tol;
  for (const [t, aba, sel] of [["mensal", "mensal", "table.cmv-mensal"], ["contagens", "contagens", "table.cmv-regs"]]) {
    await pag.locator(`#view .cmv-abas button[data-aba="${aba}"]`).click(); await pag.waitForTimeout(300);
    checa(await pag.evaluate((sel) => document.querySelector("#view " + sel).dataset.vis, sel) === "av-rs", `${w} ${t}: a visão padrão devia ser vertical em R$`);
    const base = (await LE("#view " + sel)).filter((r) => !r.aberta);
    const tot = (k) => base.reduce((s, r) => s + r[k], 0);
    checa(base.length >= 2 && base.every((r) => perto(r.ei + r.co - r.ef, r.cons, 0.05)), `${w} ${t}: consumo ≠ inicial + compras − final ${JSON.stringify(base[0])}`);
    await VIS(t, "av", "pct");
    let x = (await LE("#view " + sel)).filter((r) => !r.aberta);
    checa(x.every((r, i) => perto(r.co, base[i].co / tot("co") * 100, 0.06) && perto(r.ve, base[i].ve / tot("ve") * 100, 0.06) && r.ei == null), `${w} ${t}: vertical em % não é a participação no total ${JSON.stringify(x[0])}`);
    checa(await pag.locator(`#view ${sel} tfoot [data-cmv-tot]`).count() === 1, `${w} ${t}: vertical sem a linha de total`);
    if (t === "mensal" && !movel) { await pag.evaluate(() => { const rol = document.querySelector(".content"); rol.scrollTop = 0; }); await pag.screenshot({ path: join(PRINTS, `cmv-topo-mensal-av-pct-${w}.png`) }); }
    await VIS(t, "ah", "rs");
    x = (await LE("#view " + sel)).filter((r) => !r.aberta);
    checa(perto(x[0].ve, base[0].ve - base[1].ve, 0.02) && perto(x[0].co, base[0].co - base[1].co, 0.02) && perto(x[0].pct, base[0].pct - base[1].pct, 0.06) && x[x.length - 1].ve == null,
      `${w} ${t}: horizontal em R$ não é a variação para o período anterior ${JSON.stringify({ x0: x[0], b0: base[0], b1: base[1] })}`);
    checa(await pag.locator(`#view ${sel} tfoot`).count() === 0, `${w} ${t}: horizontal não leva linha de total`);
    if (t === "mensal") await pag.screenshot({ path: join(PRINTS, `cmv-topo-mensal-ah-rs-${w}.png`) });
    await VIS(t, "ah", "pct");
    x = (await LE("#view " + sel)).filter((r) => !r.aberta);
    checa(perto(x[0].ve, (base[0].ve - base[1].ve) / base[1].ve * 100, 0.06), `${w} ${t}: horizontal em % não bate ${JSON.stringify({ x0: x[0].ve })}`);
    checa((await lado(pag)) <= 1 && !EMO.test(await pag.locator("#view").innerText()), `${w} ${t}: rolagem lateral ou emoji nas visões`);
  }
  // a escolha fica no aparelho, por tabela
  await pag.reload({ waitUntil: "load" }); await pag.waitForFunction(() => typeof go === "function" && DB && DB._previewMock); await pag.waitForTimeout(900);
  await pag.evaluate(() => { cmvAba = "mensal"; go("cmv"); }); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => document.querySelector("#view table.cmv-mensal").dataset.vis) === "ah-pct", `${w}: a visão do Mês a mês não ficou lembrada no aparelho`);
  await pag.evaluate(() => cmvAbaSet("comparar")); await pag.waitForTimeout(400);
  const c0 = await pag.evaluate(() => ({ ths: [...document.querySelectorAll("#cmvCmp thead th")].map((t) => t.textContent), vis: !!document.querySelector('#view [data-cmv-vis="comparar"]') }));
  checa(c0.vis && !c0.ths.some((t) => /Final × inicial/.test(t)), `${w} Comparar: a visão padrão devia ser a tabela de sempre ${JSON.stringify(c0)}`);
  const cb = await pag.evaluate(() => [...document.querySelectorAll("#cmvCmp tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => (td.querySelector(".gp-mini") || {}).textContent || "")));
  await VIS("comparar", "ah", "rs");
  const ca = await pag.evaluate(() => ({ ths: [...document.querySelectorAll("#cmvCmp thead th")].map((t) => t.textContent), v: [...document.querySelectorAll('#cmvCmp tbody td[data-c="var"]')].map((td) => td.textContent) }));
  const num = (t) => +((t || "").replace(/−/g, "-").replace(/[^-0-9,]/g, "").replace(",", "."));
  const iF = ca.ths.findIndex((t) => /^Final ·/.test(t)), okRows = cb.map((r, i) => [r, ca.v[i]]).filter(([r, v]) => r[1] && r[iF] && /\d/.test(v));
  checa(ca.ths.some((t) => /Final × inicial/.test(t)) && okRows.length > 0 && okRows.every(([r, v]) => perto(num(v), num(r[iF]) - num(r[1]), 0.02)),
    `${w} Comparar: horizontal em R$ devia mostrar final − inicial ${JSON.stringify(okRows.slice(0, 2))}`);
  await VIS("comparar", "av", "pct");
  const cp = await pag.evaluate(() => [...document.querySelectorAll("#cmvCmp tbody td[data-l='Consumo'] b")].map((b) => b.textContent));
  checa(cp.length > 0 && cp.filter((t) => /\d/.test(t)).every((t) => /%$/.test(t.trim())), `${w} Comparar: vertical em % devia mostrar a participação ${JSON.stringify(cp.slice(0, 3))}`);
  checa((await lado(pag)) <= 1, `${w} Comparar: rolagem lateral nas visões`);
  await VIS("comparar", "av", "rs");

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
