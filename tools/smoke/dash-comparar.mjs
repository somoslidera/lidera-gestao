// Teste do "Comparar com" do Dashboard (#74): seletor ao lado do período com "Nada" como padrão (o Dashboard fica
// como antes, sem variação); opções novas de período "Últimos 30 dias" e "Últimos 7 dias"; "Período anterior" com a
// variação de Faturamento, Resultado, Ticket e CMV % igual à conta feita com os números que o próprio Dashboard
// mostra ao escolher o período de comparação direto; cor pelo papel (CMV caindo é verde); "sem base" quando o
// período comparado não tem dado (o restaurante fictício só tem ~3 meses, então o "Mesmo período do ano anterior"
// fica sem base); barras do período comparado atrás das atuais nos gráficos; Dashboard sem rolagem em 1280 × 800 e
// sem rolagem lateral em 390 px; sem erro de JS. Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node dash-comparar.mjs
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

// "R$ 12.345,67" / "-R$ 1.234,00" → número
const num = (t) => { const s = String(t || "").replace(/\s/g, ""); const n = parseFloat(s.replace(/[^\d,]/g, "").replace(",", ".")); return /^[-−]/.test(s) ? -n : n; };
const fmt1 = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// lê o que o Dashboard mostra (texto dos cartões e das barras de CMV)
const leDash = () => {
  const kpis = [...document.querySelectorAll("#view .dsh-kpi")];
  const val = (lbl) => { const k = kpis.find((x) => x.querySelector(".lbl").textContent.trim() === lbl); return k ? k.querySelector(".dsh-kpi-val").textContent : ""; };
  const cmvSvg = document.querySelector(".dsh-chart-cmv svg");
  const cmvTxt = cmvSvg ? [...cmvSvg.querySelectorAll("text")].map((t) => t.textContent) : [];
  const cmp = {}; document.querySelectorAll("#view .dsh-cmp").forEach((e) => { cmp[e.dataset.cmp] = { txt: e.textContent.replace(/\s+/g, " ").trim(), var: (e.querySelector(".dsh-var") || {}).className || "", sem: !!e.querySelector(".dsh-sembase"), visivel: e.offsetParent !== null }; });
  return { fat: val("Faturamento"), res: val("Resultado"), cmvTxt, cmp, fantasmas: document.querySelectorAll("#view .dsh-fantasma").length };
};
// rolagem: documento e qualquer caixa rolável em volta do Dashboard
const rolagem = () => {
  const d = document.documentElement; const out = { lat: d.scrollWidth > d.clientWidth, vert: d.scrollHeight > d.clientHeight + 1, caixas: [] };
  let el = document.querySelector("#view .dsh-fit");
  while (el && el !== document.body) { const cs = getComputedStyle(el); if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) out.caixas.push((el.id || el.className || el.tagName) + " " + el.scrollHeight + ">" + el.clientHeight); el = el.parentElement; }
  return out;
};

async function abrir(ctx) {
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.evaluate(() => go("dashboard"));
  await pag.waitForTimeout(500);
  return { pag, erros };
}
const periodoSel = "#topActions select[aria-label='Período']";
async function escolhe(pag, periodo, comparar) {
  await pag.selectOption(periodoSel, periodo); await pag.waitForTimeout(250);
  if (comparar) { await pag.selectOption("#dshComparar", comparar); await pag.waitForTimeout(300); }
}

async function computador() {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
  const { pag, erros } = await abrir(ctx);
  const L = "1280";

  // 1) seletor existe, "Nada" é o padrão e o Dashboard fica sem variação
  const ini = await pag.evaluate(() => {
    const s = document.querySelector("#dshComparar");
    const per = document.querySelector("#topActions select[aria-label='Período']");
    return { tem: !!s, val: s && s.value, ops: s ? [...s.options].map((o) => o.textContent) : [], per: per ? [...per.options].map((o) => o.value) : [],
      cmp: document.querySelectorAll("#view .dsh-cmp, #view .dsh-var, #view .dsh-fantasma").length };
  });
  checa(ini.tem, `${L}: sem o seletor "Comparar com" no Dashboard`);
  checa(ini.val === "nada", `${L}: "Comparar com" não começa em "Nada" (${ini.val})`);
  checa(JSON.stringify(ini.ops) === JSON.stringify(["Nada", "Período anterior", "Mesmo período do ano anterior"]), `${L}: opções do "Comparar com": ${ini.ops.join(" · ")}`);
  checa(ini.per.includes("ult30") && ini.per.includes("ult7"), `${L}: período sem "Últimos 30 dias"/"Últimos 7 dias" (${ini.per.join(",")})`);
  checa(ini.cmp === 0, `${L}: com "Nada", o Dashboard mostra ${ini.cmp} elemento(s) de comparação`);
  if (!ini.tem) { await ctx.close(); return erros; }

  // 2) Período anterior: Mês anterior × o mês antes dele; a conta bate com o Dashboard aberto direto no mês comparado
  await escolhe(pag, "mesAnterior", "anterior");
  const at = await pag.evaluate(leDash);
  const B = await pag.evaluate(() => periodoComparado(periodoRange(), "anterior"));
  await pag.screenshot({ path: join(PRINTS, "dash-comparar-anterior-1280.png") });
  // direto no período comparado, sem comparar
  await pag.selectOption("#dshComparar", "nada"); await pag.waitForTimeout(200);
  await pag.selectOption(periodoSel, "custom"); await pag.waitForTimeout(250);
  await pag.evaluate(([de, ate]) => { periodoCustom = { de, ate }; ROUTES[current].render(); }, [B.de, B.ate]);
  await pag.waitForTimeout(300);
  const base = await pag.evaluate(leDash);
  const fA = num(at.fat), fB = num(base.fat), rA = num(at.res), rB = num(base.res);
  checa(fB > 0 && fA > 0, `${L}: o mock não tem faturamento nos dois meses (${at.fat} × ${base.fat})`);
  const pctF = fmt1(Math.abs((fA - fB) / fB * 100)), pctR = fmt1(Math.abs((rA - rB) / Math.abs(rB) * 100));
  const cf = at.cmp.fat || {}, cr = at.cmp.lucro || {}, ct = at.cmp.ticket || {}, cc = at.cmp.cmv || {};
  checa(cf.txt && cf.txt.includes(pctF + "%") && cf.txt.includes((fA >= fB ? "▲" : "▼")), `${L}: variação do Faturamento "${cf.txt}" ≠ ${fA >= fB ? "▲" : "▼"} ${pctF}% (${at.fat} × ${base.fat})`);
  checa(cf.var.includes(fA >= fB ? "bom" : "ruim"), `${L}: cor da variação do Faturamento (${cf.var})`);
  checa(cr.txt && cr.txt.includes(pctR + "%") && cr.txt.includes((rA >= rB ? "▲" : "▼")), `${L}: variação do Resultado "${cr.txt}" ≠ ${rA >= rB ? "▲" : "▼"} ${pctR}% (${at.res} × ${base.res})`);
  checa(cf.txt && cf.txt.includes("vs " + B.rot), `${L}: a variação não diz contra o quê compara ("${cf.txt}", esperado "vs ${B.rot}")`);
  // ticket = faturamento ÷ pratos baixados, nos dois períodos (conta feita aqui, direto no DB)
  const tk = await pag.evaluate(([B]) => {
    const R = { de: B.de, ate: B.ate }; const Ra = periodoRange("mesAnterior");
    const rec = (r) => DB.lancamentos.filter((l) => l.data >= r.de && l.data <= r.ate && grupoTipo(l.grupo) === "receita").reduce((s, l) => s + (l.valor || 0), 0);
    const pr = (r) => (DB.vendasBaixa || []).filter((b) => b.data >= r.de && b.data <= r.ate).reduce((s, b) => s + (b.pratos || 0), 0);
    return { a: rec(Ra) / pr(Ra), b: rec(R) / pr(R) };
  }, [B]);
  const pctT = fmt1(Math.abs((tk.a - tk.b) / tk.b * 100));
  checa(isFinite(tk.a) && isFinite(tk.b), `${L}: o mock não tem pratos baixados nos dois meses (${JSON.stringify(tk)})`);
  checa(ct.txt && ct.txt.includes(tk.a.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\s+/g, " ")) && ct.txt.includes(pctT + "%"), `${L}: Ticket "${ct.txt}" ≠ ${tk.a.toFixed(2)} com ${pctT}%`);
  // CMV %: diferença em pontos percentuais; caiu = verde
  const cmvA = cc.txt && cc.txt.match(/CMV (real|lançado) ([\d.,]+)%/);
  checa(!!cmvA, `${L}: linha do CMV sem o valor ("${cc.txt}")`);
  if (cmvA) {
    // cada barra tem o valor e, logo depois, o nome (Teórico, Real, Lançado)
    const vA = parseFloat(cmvA[2].replace(",", ".")); const tB = base.cmvTxt[base.cmvTxt.indexOf(cmvA[1] === "real" ? "Real" : "Lançado") - 1] || "";
    const vB = parseFloat(tB.replace(",", "."));
    checa(isFinite(vB), `${L}: barra de CMV ${cmvA[1]} no período comparado sem valor (${base.cmvTxt.join(" | ")})`);
    if (isFinite(vB)) {
      // o app faz a conta com os percentuais sem arredondar; aqui só dá para ler os dois já arredondados em 1 casa,
      // então a diferença refeita pode ficar 0,1 p.p. longe da que o app mostra (30,84 − 26,56 = 4,28 → "4,3"; 30,8 − 26,6 = 4,2)
      const ppM = cc.txt.match(/([\d.,]+) p\.p\./); const pp = ppM ? parseFloat(ppM[1].replace(/\./g, "").replace(",", ".")) : NaN;
      checa(isFinite(pp) && Math.abs(pp - Math.abs(vA - vB)) <= 0.1001, `${L}: variação do CMV "${cc.txt}" ≠ ${fmt1(Math.abs(vA - vB))} p.p. com tolerância de 0,1 (${vA} × ${vB})`);
      // direção e cor só se conferem quando a diferença passa da margem do arredondamento
      if (Math.abs(vA - vB) > 0.1001) {
        checa(cc.txt.includes(vA < vB ? "▼" : "▲"), `${L}: CMV ${vA < vB ? "caiu" : "subiu"} e a seta é outra ("${cc.txt}")`);
        checa(cc.var.includes(vA < vB ? "bom" : "ruim"), `${L}: CMV ${vA < vB ? "caiu" : "subiu"} e a cor é ${cc.var} (CMV caindo é bom)`);
      }
    }
  }
  checa(at.fantasmas >= 1, `${L}: sem a barra do período comparado atrás das barras de CMV`);
  // a cor segue o papel do indicador
  const papel = await pag.evaluate(() => ({ cmvCai: dashVar(28, 31, { pp: true, menorMelhor: true }), cmvSobe: dashVar(33, 31, { pp: true, menorMelhor: true }), fatSobe: dashVar(110, 100, {}), lucroCai: dashVar(-50, 100, { brl: true }) }));
  checa(/bom/.test(papel.cmvCai) && /▼/.test(papel.cmvCai), `${L}: CMV caindo não é verde: ${papel.cmvCai}`);
  checa(/ruim/.test(papel.cmvSobe) && /▲/.test(papel.cmvSobe), `${L}: CMV subindo não é vermelho: ${papel.cmvSobe}`);
  checa(/bom/.test(papel.fatSobe), `${L}: faturamento subindo não é verde: ${papel.fatSobe}`);
  checa(/ruim/.test(papel.lucroCai) && /150,0%/.test(papel.lucroCai), `${L}: lucro caindo: ${papel.lucroCai}`);

  // 3) Mesmo período do ano anterior: o fictício não tem dado há um ano → "sem base" discreto, sem sumir
  await escolhe(pag, "mesAnterior", "ano");
  const ano = await pag.evaluate(leDash);
  for (const k of ["fat", "lucro", "ticket", "cmv"]) checa(ano.cmp[k] && ano.cmp[k].sem && /sem base/.test(ano.cmp[k].txt), `${L}: ano anterior sem dado: ${k} não mostra "sem base" (${JSON.stringify(ano.cmp[k])})`);
  checa(!/NaN|Infinity|undefined/.test(JSON.stringify(ano.cmp)), `${L}: valor inválido no "sem base": ${JSON.stringify(ano.cmp)}`);
  await pag.screenshot({ path: join(PRINTS, "dash-comparar-ano-1280.png") });

  // 4) Últimos 30 e 7 dias com Período anterior: variação real, sem NaN
  for (const p of ["ult30", "ult7"]) {
    await escolhe(pag, p, "anterior");
    const r = await pag.evaluate(leDash);
    checa(r.cmp.fat && !r.cmp.fat.sem && /[▲▼=]/.test(r.cmp.fat.txt), `${L} ${p}: Faturamento sem variação ("${r.cmp.fat && r.cmp.fat.txt}")`);
    checa(!/NaN|Infinity|undefined/.test(JSON.stringify(r)), `${L} ${p}: valor inválido: ${JSON.stringify(r.cmp)}`);
    if (p === "ult30") await pag.screenshot({ path: join(PRINTS, "dash-comparar-ult30-1280.png") });
  }

  // 5) uma tela sem rolagem no computador, nos 3 modos e com o período mais longo
  // O espaço no fim da tela da faixa PREVIEW (html.fsim-faixa, #84/#111) só existe no preview e soma 42 px embaixo do
  // Dashboard; a regra "sem rolagem" é do app, então a medida é feita sem ele (como o tema.mjs faz ao comparar com a main).
  await pag.evaluate(() => { document.documentElement.classList.remove("fsim-faixa"); window.dispatchEvent(new Event("resize")); });
  await pag.waitForTimeout(300);
  for (const [p, c] of [["mesAtual", "nada"], ["mesAtual", "anterior"], ["ano", "ano"], ["ult30", "anterior"]]) {
    await escolhe(pag, p, c);
    const r = await pag.evaluate(rolagem);
    const cortes = await pag.evaluate(() => [...document.querySelectorAll("#view .dsh-cmp")].filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.querySelector(".dsh-vs")).map((e) => e.textContent));
    checa(!r.vert && !r.lat && !r.caixas.length, `${L} ${p}/${c}: Dashboard com rolagem ${JSON.stringify(r)}`);
    checa(!cortes.length, `${L} ${p}/${c}: variação cortada: ${cortes.join(" | ")}`);
  }
  await ctx.close();
  return erros;
}

async function celular() {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const { pag, erros } = await abrir(ctx);
  const L = "390";
  const tem = await pag.evaluate(() => !!document.querySelector("#dshComparar"));
  checa(tem, `${L}: sem o seletor "Comparar com"`);
  if (tem) {
    for (const [p, c] of [["mesAnterior", "anterior"], ["mesAnterior", "ano"], ["ult30", "anterior"]]) {
      await escolhe(pag, p, c);
      const r = await pag.evaluate(rolagem);
      const sel = await pag.evaluate(() => { const s = document.querySelector("#dshComparar").getBoundingClientRect(); return { r: s.right, w: innerWidth, h: s.height }; });
      checa(!r.lat, `${L} ${p}/${c}: rolagem lateral`);
      checa(sel.r <= sel.w + 0.5 && sel.h >= 38, `${L} ${p}/${c}: seletor fora da tela ou baixo ${JSON.stringify(sel)}`);
      const d = await pag.evaluate(leDash);
      checa(d.cmp.fat && d.cmp.fat.visivel, `${L} ${p}/${c}: variação do Faturamento não aparece`);
    }
    await escolhe(pag, "mesAnterior", "anterior");
    await pag.screenshot({ path: join(PRINTS, "dash-comparar-anterior-390.png"), fullPage: true });
    await escolhe(pag, "mesAnterior", "ano");
    await pag.screenshot({ path: join(PRINTS, "dash-comparar-ano-390.png"), fullPage: true });
  }
  await ctx.close();
  return erros;
}

const e1 = await computador();
const e2 = await celular();
checa(!e1.length && !e2.length, `erro de JavaScript: ${[...e1, ...e2].slice(0, 3).join(" | ")}`);
await nav.close(); srv.close();
if (falhas.length) { console.log("dash-comparar: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`dash-comparar: ok (prints em ${PRINTS})`);
