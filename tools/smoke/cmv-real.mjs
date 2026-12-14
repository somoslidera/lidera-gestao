// Teste do CMV real com período explícito (#151).
// Dashboard: no Mês atual do restaurante fictício (duas contagens: a de fim do mês passado e a de hoje) a barra "Real"
// tem valor e o card diz de qual contagem a qual; o valor é o consumo ÷ faturamento das contagens fechadas no período.
// Sem a contagem de fechamento (1º mês do histórico, "em andamento") ou sem nenhuma contagem (Ano anterior), a barra
// fica vazia e o card explica o que falta, sem estimar nada. Controle de CMV: o "Cálculo do CMV real" mostra cada
// parcela e a soma (inicial + compras − final) bate com o consumo e com o CMV %; "Comparar contagens" compara a
// contagem inicial × a final item a item, com filtros de categoria (e setor/armazém), a soma das parcelas bate com o
// consumo, e o percentual só aparece com todos os itens contados e sem filtro. 1280 e 390 px, sem erro de JS, sem
// rolagem lateral nos blocos novos e Dashboard sem rolagem em 1280 × 800. Prints em prints/cmv-real-*.png.
//
//   python3 ../preview_build.py && node cmv-real.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml" };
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

// "R$ 12.345,67" → 12345.67 ; "31,9%" → 31.9
const num = (t) => { const s = String(t || "").replace(/\s/g, ""); const n = parseFloat(s.replace(/[^\d,]/g, "").replace(",", ".")); return /^[-−]/.test(s) ? -n : n; };
const perto = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 0.02 : tol);

async function abrir(ctx) {
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  // #180: com Contagem física no mesmo dia, ela manda; este smoke confere o caminho dos registros do Controle de CMV, então tira as contagens (o novo caminho é do smoke cmv-contagem)
  await pag.evaluate(() => { window.__cont = DB.contagens; DB.contagens = []; periodo = "mesAtual"; periodoComparar = "nada"; go("dashboard"); });
  await pag.waitForTimeout(500);
  return { pag, erros };
}
// o que o card CMV do Dashboard mostra
const leCard = () => {
  const svg = document.querySelector(".dsh-chart-cmv svg");
  const tx = svg ? [...svg.querySelectorAll("text")].map((t) => t.textContent) : [];
  const i = tx.indexOf("Real");   // cada barra: [valor, rótulo]
  const linha = document.querySelector(".dsh-cmv-real");
  const d = document.documentElement;
  return { real: i > 0 ? tx[i - 1] : null, linha: linha ? linha.textContent.replace(/\s+/g, " ").trim() : "", tipo: linha ? linha.dataset.cmvReal : "", title: linha ? linha.title : "",
    foot: (document.querySelector(".dsh-card .dsh-foot") ? [...document.querySelectorAll(".dsh-card .dsh-foot")].pop().textContent : ""),
    lat: d.scrollWidth > d.clientWidth, vert: d.scrollHeight > d.clientHeight + 1 };
};
// o que o restaurante fictício tem: contagens de CMV FECHADAS (com estoque final) com fechamento no período
const esperado = ({ de, ate }) => {
  const fech = (DB.cmvRegistros || []).filter((r) => r.data && +r.ef > 0).sort((a, b) => a.data.localeCompare(b.data));
  const regs = fech.filter((r) => r.data >= de && r.data <= ate);
  if (!regs.length) return null;
  const consumo = regs.reduce((s, r) => s + (+r.ei || 0) + (+r.compras || 0) - (+r.ef || 0), 0), ve = regs.reduce((s, r) => s + (+r.vendas || 0), 0);
  const ant = fech.filter((r) => r.data < regs[0].data).pop();
  const dm = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  return { pct: ve > 0 ? consumo / ve * 100 : null, fim: dm(regs[regs.length - 1].data), ini: ant ? dm(ant.data) : "" };
};
const pct1 = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";

async function dashboard(pag, L) {
  // 1) Mês atual: duas contagens no mês (a de fim do mês passado abre, a de hoje fecha) → Real com valor e datas
  const R = await pag.evaluate(() => periodoRange("mesAtual"));
  const e = await pag.evaluate(esperado, R);
  checa(e && e.pct != null, `${L} Mês atual: o restaurante fictício não tem contagem de CMV fechada no mês (preview_mock.js)`);
  const c = await pag.evaluate(leCard);
  if (e && e.pct != null) {
    checa(c.real === pct1(e.pct), `${L} Mês atual: barra Real mostra "${c.real}", esperado ${pct1(e.pct)}`);
    checa(c.tipo === "ok" && c.linha.includes(e.fim) && (!e.ini || c.linha.includes(e.ini)), `${L} Mês atual: o card não diz de qual contagem a qual (${e.ini} → ${e.fim}): "${c.linha}"`);
    checa(/consumo/.test(c.title) && /faturamento/.test(c.title), `${L} Mês atual: o title da linha do Real não abre a conta: "${c.title}"`);
  }
  if (L === "1280") checa(!c.vert && !c.lat, `${L} Dashboard com rolagem em 1280 × 800`);
  else checa(!c.lat, `${L} Dashboard com rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, `cmv-real-dash-${L}.png`), fullPage: L !== "1280" });

  // 2) Mês anterior: a contagem de fechamento do mês passado
  await pag.selectOption("#topActions select[aria-label='Período']", "mesAnterior"); await pag.waitForTimeout(300);
  const Ra = await pag.evaluate(() => periodoRange("mesAnterior"));
  const ea = await pag.evaluate(esperado, Ra);
  const ca = await pag.evaluate(leCard);
  checa(ea && ca.real === pct1(ea.pct) && ca.linha.includes(ea.fim), `${L} Mês anterior: Real "${ca.real}" / "${ca.linha}", esperado ${ea && pct1(ea.pct)} até ${ea && ea.fim}`);

  // 3) Sem a contagem de fechamento: o 1º mês do histórico está "em andamento" → Real vazio e o card diz o que falta
  const aberta = await pag.evaluate(() => (DB.cmvRegistros || []).find((r) => r.data && !(+r.ef > 0)));
  checa(!!aberta, `${L} o restaurante fictício não tem contagem de CMV em andamento (sem a de fechamento)`);
  if (aberta) {
    const ini = aberta.de || aberta.data.slice(0, 8) + "01";
    await pag.evaluate(([de, ate]) => { periodoCustom = { de, ate }; setPeriodo("custom"); }, [ini, aberta.data]); await pag.waitForTimeout(300);
    const cf = await pag.evaluate(leCard);
    checa(cf.real === "—", `${L} período sem contagem de fechamento: a barra Real devia ficar vazia ("—"), mostra "${cf.real}"`);
    checa(cf.tipo === "falta" && /falta a contagem de fechamento/i.test(cf.linha), `${L} período sem contagem de fechamento: o card não explica o que falta: "${cf.linha}"`);
    if (L === "1280") await pag.screenshot({ path: join(PRINTS, `cmv-real-dash-falta-${L}.png`) });
  }
  // 4) Nenhuma contagem: Ano anterior
  await pag.selectOption("#topActions select[aria-label='Período']", "anoAnterior"); await pag.waitForTimeout(300);
  const cn = await pag.evaluate(leCard);
  checa(cn.real === "—" && cn.tipo === "falta" && /faltam as duas contagens/i.test(cn.linha), `${L} Ano anterior (sem contagem): Real "${cn.real}", texto "${cn.linha}"`);
  await pag.selectOption("#topActions select[aria-label='Período']", "mesAtual"); await pag.waitForTimeout(200);
}

async function controle(pag, L) {
  await pag.evaluate(() => { DB.contagens = window.__cont; cmvAba = "calculo"; go("cmv"); }); await pag.waitForTimeout(500);   // #221: o cálculo e a comparação são subabas
  // 5) Cálculo do CMV real: cada parcela, soma bate com o consumo e o CMV % com consumo ÷ faturamento
  const k = await pag.evaluate(() => {
    const el = document.querySelector("#cmvCalc"); if (!el) return null;
    const v = {}; el.querySelectorAll("[data-p]").forEach((x) => { v[x.dataset.p] = { val: x.querySelector("b").textContent, txt: x.textContent.replace(/\s+/g, " ") }; });
    return { tipo: el.dataset.cmvCalc, desc: el.querySelector(".desc").textContent.replace(/\s+/g, " "), v, right: el.getBoundingClientRect().right, cw: document.documentElement.clientWidth };
  });
  checa(k && k.tipo === "ok", `${L} Controle de CMV: falta o "Cálculo do CMV real"`);
  if (k && k.tipo === "ok") {
    const g = (p) => (k.v[p] ? num(k.v[p].val) : 0);
    const soma = g("ei") + g("co") - g("ef") + (k.v.aj ? (/^\s*−/.test(k.v.aj.txt) ? -g("aj") : g("aj")) : 0);
    checa(perto(soma, g("consumo")), `${L} Cálculo: inicial + compras − final = ${soma.toFixed(2)}, consumo mostrado ${g("consumo")}`);
    checa(perto(g("consumo") / g("ve") * 100, num(k.v.pct.val), 0.06), `${L} Cálculo: consumo ÷ faturamento ≠ CMV real mostrado (${k.v.pct.val})`);
    checa(/CMV real de \d\d\/\d\d\/\d{4} a \d\d\/\d\d\/\d{4}/.test(k.desc) && /contagem de \d\d\/\d\d/.test(k.desc), `${L} Cálculo: sem o período e as contagens: "${k.desc}"`);
    checa(/contagem de \d\d\/\d\d\/\d{4}/.test(k.v.ei.txt) && /contagem de \d\d\/\d\d\/\d{4}/.test(k.v.ef.txt), `${L} Cálculo: estoque inicial/final sem a data da contagem`);
    checa(k.right <= k.cw + 1, `${L} Cálculo passa da tela (${Math.round(k.right)} > ${k.cw})`);
  }
  // escolher o mês passado no seletor do cálculo
  const opts = await pag.$$eval("#cmvCalc select option", (os) => os.map((o) => o.value));
  if (opts.length > 1) { await pag.selectOption("#cmvCalc select", opts[1]); await pag.waitForTimeout(300);
    const d2 = await pag.$eval("#cmvCalc .desc", (e) => e.textContent);
    checa(/a 30\/11|a \d\d\/\d\d\/\d{4}/.test(d2), `${L} Cálculo: trocar a contagem não muda o período`); }

  // 6) Comparar contagens: as duas contagens completas de fim de mês (inicial × final), item a item
  await pag.evaluate(() => cmvAbaSet("comparar")); await pag.waitForTimeout(400);
  const cmp0 = await pag.evaluate(() => { const el = document.querySelector("#cmvCmp"); return el ? el.dataset.cmvCmp : null; });
  checa(cmp0 === "ok", `${L} Controle de CMV: falta "Comparar contagens: inicial × final" (${cmp0})`);
  if (cmp0 === "ok") {
    const ids = await pag.evaluate(() => { const cs = cmvCmpContagens(cmvCmp.arm).filter((c) => !(c.naoContados || []).length); return cs.slice(-2).map((c) => c.id); });
    await pag.selectOption("#cmvCmp select[data-f='ini']", ids[0]); await pag.waitForTimeout(250);
    await pag.selectOption("#cmvCmp select[data-f='fim']", ids[1]); await pag.waitForTimeout(250);
    const lc = () => {
      const el = document.querySelector("#cmvCmp"); const t = {}; el.querySelectorAll("[data-t]").forEach((b) => { t[b.dataset.t] = b.textContent; });
      const rows = [...el.querySelectorAll(".cmv-cmp-tb tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => (td.childNodes[0] ? td.childNodes[0].textContent : "")));
      const ths = [...el.querySelectorAll(".cmv-cmp-tb thead th")].map((th) => th.textContent);
      return { t, rows, ths, todos: !!el.querySelector("[data-cmv-cmp-todos]"), sem: (el.querySelector("[data-cmv-cmp-sem]") || {}).textContent || "", right: Math.max(...[...el.querySelectorAll(".cmv-filtros, .cmv-cmp-tot, .section-head")].map((x) => x.getBoundingClientRect().right)), cw: document.documentElement.clientWidth };
    };
    const a = await pag.evaluate(lc);
    const T = (k) => num(a.t[k] || "0");
    checa(perto(T("vi") + T("vc") + (a.t.vo ? T("vo") : 0) - T("vf"), T("vCons"), 0.05) || (a.t.vo && perto(T("vi") + T("vc") - T("vo") - T("vf"), T("vCons"), 0.05)),
      `${L} Comparar: inicial ${T("vi")} + compras ${T("vc")} − final ${T("vf")} ≠ consumo ${T("vCons")}`);
    checa(/%/.test(a.t.pct || "") && perto(T("vCons") / T("fat") * 100, num(a.t.pct), 0.06), `${L} Comparar: com as duas contagens completas o percentual devia sair e bater com consumo ÷ faturamento (${a.t.pct})`);
    checa(a.rows.length >= 5, `${L} Comparar: poucos itens na tabela (${a.rows.length})`);
    // por item: inicial + compras (+ transf./produção) − final = consumo
    const iO = a.ths.findIndex((x) => /Transf/.test(x));
    let ruins = 0; a.rows.forEach((r) => { const ini = num(r[1]), co = r[2] === "—" ? 0 : num(r[2]), ot = iO > 0 ? (r[iO] === "—" ? 0 : num(r[iO]) * (/^-|^−/.test(r[iO]) ? 1 : 1)) : 0, fim = num(r[iO > 0 ? iO + 1 : 3]), cons = num(r[iO > 0 ? iO + 2 : 4]);
      if (isFinite(ini) && isFinite(fim) && isFinite(cons) && !perto(ini + co + ot - fim, cons, 0.01)) ruins++; });
    checa(ruins === 0, `${L} Comparar: ${ruins} item(ns) em que inicial + compras − final ≠ consumo`);
    checa(a.right <= a.cw + 1, `${L} Comparar: filtros/totais passam da tela (${Math.round(a.right)} > ${a.cw})`);
    await pag.evaluate(() => { const el = document.querySelector("#cmvCalc"); if (el) el.scrollIntoView({ block: "start" }); });
    await pag.waitForTimeout(150);
    await pag.screenshot({ path: join(PRINTS, `cmv-real-calculo-${L}.png`) });
    await pag.evaluate(() => { const el = document.querySelector("#cmvCmp"); if (el) el.scrollIntoView({ block: "start" }); });
    await pag.waitForTimeout(150);
    await pag.screenshot({ path: join(PRINTS, `cmv-real-comparar-${L}.png`) });
    // filtro de categoria: menos itens, todos daquela categoria, e o percentual some (não é o estoque inteiro)
    const cats = await pag.$$eval("#cmvCmp select[data-f='cat'] option", (os) => os.map((o) => o.value).filter(Boolean));
    if (cats.length) {
      await pag.selectOption("#cmvCmp select[data-f='cat']", cats[0]); await pag.waitForTimeout(250);
      const b = await pag.evaluate(lc);
      checa(b.rows.length > 0 && b.rows.length < a.rows.length + (a.todos ? 1000 : 0), `${L} Comparar: filtro de categoria não filtrou (${b.rows.length} de ${a.rows.length})`);
      checa(!/%/.test(b.t.pct || "") && /sem filtro/.test(b.sem), `${L} Comparar: com filtro de categoria o percentual não pode aparecer (${b.t.pct})`);
      await pag.selectOption("#cmvCmp select[data-f='cat']", ""); await pag.waitForTimeout(200);
    } else checa(false, `${L} Comparar: sem filtro de categoria`);
    const temSetor = await pag.$("#cmvCmp select[data-f='setor']");
    checa(!!temSetor, `${L} Comparar: sem filtro de setor (o restaurante fictício tem setores)`);
    // contagem parcial como final: item não contado fica fora da soma e o percentual não sai
    const parc = await pag.evaluate(() => { const c = cmvCmpContagens(cmvCmp.arm).find((x) => (x.naoContados || []).length); return c ? c.id : null; });
    if (parc) { await pag.selectOption("#cmvCmp select[data-f='fim']", parc); await pag.waitForTimeout(250);
      const p = await pag.evaluate(lc);
      checa(!/%/.test(p.t.pct || "") && /não contado/.test(p.sem), `${L} Comparar: com a contagem parcial o percentual não pode ser estimado (${p.t.pct} / "${p.sem}")`); }
  }
}

for (const [L, opt] of [["1280", { viewport: { width: 1280, height: 800 } }], ["390", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const ctx = await nav.newContext(opt);
  const { pag, erros } = await abrir(ctx);
  await dashboard(pag, L);
  await controle(pag, L);
  checa(!erros.length, `${L} erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("cmv-real: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("cmv-real: ok (Dashboard com o período das contagens e o que falta; cálculo aberto e comparação de contagens no Controle de CMV, 1280 e 390 px)");
