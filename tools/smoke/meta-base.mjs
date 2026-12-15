// Teste da Meta Base pelo ponto de equilíbrio (#400), no card "Meta de faturamento" do Dashboard.
// Alternador "Meta Base: Manual · Equilíbrio", com Manual como padrão (o card fica como antes: os mesmos marcos, valores
// e textos, sem nada do equilíbrio). Em Equilíbrio, o marco da Meta Base vira "Equilíbrio" com o valor = fixos do período
// ÷ (1 − variáveis %), com o CMV % do último mês fechado (real da contagem; sem ele, o lançado; sem os dois, a fonte do
// ponto de equilíbrio), conferido aqui por uma conta independente; a faixa de cor, o "batida" e a meta do card (sem Meta de
// Referência) usam esse valor; mexer no CMV do mês atual não muda nada, mexer no do mês anterior muda; a dica diz a conta
// e o CMV usado; restaurante sem metas ganha Meta Base em Equilíbrio; sem despesa fixa aparece a mesma mensagem do ponto
// de equilíbrio; escolha por pessoa (duas pessoas, dois modos) e guardada ao recarregar; funciona com o "Comparar com".
// Em 1280 e 390 px, claro e escuro, sem rolagem lateral e sem erro de JS. Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node meta-base.mjs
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

// "R$ 12.345,67" → número
const num = (t) => parseFloat(String(t || "").replace(/[^\d,]/g, "").replace(",", "."));

// o que o card da Meta mostra (sem o alternador e a dica, que são novos)
const leCard = () => {
  const c = document.querySelector("#view .dsh-pe-card");
  if (!c) return null;
  const cl = c.cloneNode(true); cl.querySelectorAll(".dsh-mb-alt").forEach((e) => e.remove());
  const leg = [...c.querySelectorAll(".dsh-marcos-leg > span")].map((s) => ({ n: s.firstChild && s.childNodes[1] ? s.childNodes[1].textContent.trim() : "", v: (s.querySelector("b") || {}).textContent || "", txt: s.textContent.trim() }));
  const bar = c.querySelector(".dsh-marcos-bar > i");
  const alt = c.querySelector(".dsh-mb-alt");
  const dica = c.querySelector(".dsh-mb-alt .dica-bt");
  return {
    txt: cl.innerText.replace(/\s+/g, " ").trim(), leg, cor: bar ? bar.style.background : "", desc: (c.querySelector(".dsh-head .desc") || {}).textContent || "",
    n: (c.querySelector(".dsh-pe-n") || {}).textContent || "", frase: [...c.querySelectorAll(".dsh-pe-txt")].map((e) => e.textContent).join(" | "),
    vazio: (c.querySelector(".dsh-vazio") || {}).textContent || "", aviso: (c.querySelector("[data-mb-aviso]") || {}).textContent || "",
    fonte: (c.querySelector("[data-mb-fonte]") || {}).textContent || "", origem: (c.querySelector("[data-mb-origem]") || { getAttribute: () => "" }).getAttribute("data-mb-origem") || "", origemTxt: (c.querySelector("[data-mb-origem]") || {}).textContent || "", temEq: !!c.querySelector("[data-mb-marco],[data-mb-fonte],[data-mb-aviso]"),
    alt: alt ? [...alt.querySelectorAll(".visoes button")].map((b) => b.textContent.trim() + (b.classList.contains("on") ? "*" : "")).join("|") : "",
    dica: dica ? dica.getAttribute("data-dica") : "", barDica: (c.querySelector(".dsh-marcos-bar") || { getAttribute: () => "" }).getAttribute("data-dica") || "",
  };
};
// conta independente: fixos do período (os mesmos do ponto de equilíbrio) ÷ (1 − variáveis), com o CMV do mês anterior
const contaEq = (fonte) => {
  const R = periodoRange(); const t = totaisGerais(R);
  const h = hojeISO(); const ref = R.ate < h ? R.ate : h; const d0 = new Date(+ref.slice(0, 4), +ref.slice(5, 7) - 2, 1);
  const ym = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0"); const ult = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
  const Rm = { de: ym + "-01", ate: ym + "-" + String(ult).padStart(2, "0") };
  let cmv;
  if (fonte === "real") cmv = cmvRealDetalhe(Rm).pct;
  else if (fonte === "lanc") { const ls = DB.lancamentos.filter((l) => l.data >= Rm.de && l.data <= Rm.ate); const c = ls.filter((l) => l.grupo === "CMV").reduce((s, l) => s + l.valor, 0); const r = ls.filter((l) => grupoTipo(l.grupo) === "receita").reduce((s, l) => s + l.valor, 0); cmv = c / r * 100; }
  else cmv = t.cmvEqPct;
  const V = cmv + t.impostosPct + t.taxasPct + t.comissaoPct;
  return { ym, F: t.fixosPE, V, cmv, eq: t.fixosPE / (1 - V / 100), fat: t.faturamento, arco: t.faturamentoEq };
};
// metas do card arredondadas para cima: R$ 1.000 a partir de R$ 10 mil, R$ 100 abaixo (mesma regra do metaArred do app)
const arr = (v) => { if (!(v > 0)) return v; const p = v >= 10000 ? 1000 : 100; return Math.ceil(v / p - 1e-9) * p; };
const rolLat = () => document.documentElement.scrollWidth > document.documentElement.clientWidth;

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
const modo = async (pag, m) => { await pag.click(`.dsh-pe-card .dsh-mb-alt button[data-mb='${m}']`); await pag.waitForTimeout(250); };
const redesenha = async (pag) => { await pag.evaluate(() => viewDashboard()); await pag.waitForTimeout(200); };

async function computador() {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
  const { pag, erros } = await abrir(ctx);
  const L = "1280";

  // 1) Manual é o padrão e o card é o de antes: Meta Base digitada, nada do equilíbrio
  const man = await pag.evaluate(leCard);
  const MT = await pag.evaluate(() => metaPeriodo(periodoRange()));
  checa(man && man.alt === "Manual*|Equilíbrio", `${L}: alternador "Meta Base: Manual · Equilíbrio" ausente ou fora do padrão Manual (${man && man.alt})`);
  checa(man && !man.temEq && !man.dica, `${L}: em Manual o card mostra algo do equilíbrio`);
  checa(man && (!MT.minimo || (man.origem === "manual" && /^definida$/.test(man.origemTxt.trim()))), `${L}: em Manual o card não diz que a Meta Base é a definida (${man && man.origemTxt})`);
  checa(man && man.leg[0] && man.leg[0].n === "Meta Base" && num(man.leg[0].v) === MT.minimo, `${L}: em Manual o 1º marco não é a Meta Base digitada (${JSON.stringify(man && man.leg[0])} × ${MT.minimo})`);
  checa(man && num(man.n) === arr(MT.realista || MT.minimo), `${L}: meta do card em Manual ${man && man.n} ≠ ${MT.realista}`);

  // 2) Equilíbrio: o marco vale F ÷ (1 − V/100), com o CMV real do mês anterior
  await modo(pag, "eq");
  const eq = await pag.evaluate(leCard);
  const c1 = await pag.evaluate(contaEq, "real");
  checa(eq.alt === "Manual|Equilíbrio*", `${L}: o alternador não marcou Equilíbrio (${eq.alt})`);
  checa(eq.origem === "eq" && /^CMV real \w{3}\/\d{2}$/.test(eq.origemTxt.trim()) && /^R\$\s[\d.]+$/.test(eq.leg[0].v.trim()), `${L}: em Equilíbrio o card não diz de onde vem a Meta Base (${eq.origemTxt})`);
  checa(c1.F > 0 && c1.cmv > 0, `${L}: o mock não tem fixos ou CMV real no mês anterior (${JSON.stringify(c1)})`);
  checa(eq.leg[0] && eq.leg[0].n === "Equilíbrio", `${L}: o marco da Meta Base não se chama "Equilíbrio" (${eq.leg[0] && eq.leg[0].txt})`);
  checa(eq.leg[0] && num(eq.leg[0].v) === arr(c1.eq), `${L}: Equilíbrio ${eq.leg[0] && eq.leg[0].v} ≠ arredondado de ${c1.F.toFixed(2)} ÷ (1 − ${c1.V.toFixed(2)}%) = ${c1.eq.toFixed(2)}`);
  checa(Math.abs(c1.eq - c1.arco) > 1, `${L}: o mock não distingue o CMV do mês anterior do CMV do período (${c1.eq} = ${c1.arco})`);
  checa(/CMV real/.test(eq.fonte) && /CMV real de \w+ de \d{4}/.test(eq.dica) && /Despesas fixas/.test(eq.dica) && /variáveis/.test(eq.dica), `${L}: a dica/fonte não mostra a conta e o CMV real usado (${eq.fonte} · ${eq.dica})`);
  checa(/Despesas fixas/.test(eq.barDica), `${L}: a dica da barra não mostra a conta do equilíbrio`);
  checa(eq.leg.slice(1).map((x) => num(x.v)).join() === man.leg.slice(1).map((x) => num(x.v)).join(), `${L}: Meta de Referência/Super Meta mudaram em Equilíbrio (${JSON.stringify(eq.leg)})`);
  checa(num(eq.n) === MT.realista, `${L}: com Meta de Referência, a meta do card mudou em Equilíbrio (${eq.n})`);
  await pag.screenshot({ path: join(PRINTS, "meta-base-eq-1280.png") });

  // 3) CMV do mês ATUAL não mexe no Equilíbrio; o do mês anterior mexe (sem contagem, cai no lançado e diz)
  await pag.evaluate(() => { const h = hojeISO(); DB.lancamentos.push({ id: "smk-cmv-atual", data: h, grupo: "CMV", sub: "Insumos", valor: 50000, desc: "smoke" }); });
  await redesenha(pag);
  const eqA = await pag.evaluate(leCard);
  checa(eqA.leg[0].v === eq.leg[0].v, `${L}: CMV do mês atual mudou o Equilíbrio (${eq.leg[0].v} → ${eqA.leg[0].v})`);
  await pag.evaluate(() => { DB.contagens = []; DB.cmvRegistros = []; });   // sem contagem: o mês anterior perde o CMV real
  await redesenha(pag);
  const eqL = await pag.evaluate(leCard); const cL = await pag.evaluate(contaEq, "lanc");
  checa(cL.cmv > 0 && num(eqL.leg[0].v) === arr(cL.eq), `${L}: sem CMV real, o Equilíbrio ${eqL.leg[0].v} ≠ conta com o CMV lançado ${cL.eq.toFixed(2)}`);
  checa(/CMV lançado/.test(eqL.fonte) && /CMV lançado de/.test(eqL.dica), `${L}: sem CMV real, a dica não diz que usou o lançado (${eqL.fonte} · ${eqL.dica})`);
  await pag.evaluate((ym) => { DB.lancamentos.push({ id: "smk-cmv-ant", data: ym + "-10", grupo: "CMV", sub: "Insumos", valor: 20000, desc: "smoke" }); }, cL.ym);
  await redesenha(pag);
  const eqL2 = await pag.evaluate(leCard); const cL2 = await pag.evaluate(contaEq, "lanc");
  checa(num(eqL2.leg[0].v) > num(eqL.leg[0].v) && num(eqL2.leg[0].v) === arr(cL2.eq), `${L}: CMV do mês anterior subiu e o Equilíbrio não acompanhou (${eqL.leg[0].v} → ${eqL2.leg[0].v}, esperado ${cL2.eq.toFixed(2)})`);
  await pag.evaluate((ym) => { DB.lancamentos = DB.lancamentos.filter((l) => !(l.grupo === "CMV" && l.data.startsWith(ym))); }, cL.ym);
  await redesenha(pag);
  const eqT = await pag.evaluate(leCard); const cT = await pag.evaluate(contaEq, "arco");
  checa(num(eqT.leg[0].v) === arr(cT.eq) && num(eqT.leg[0].v) === arr(cT.arco), `${L}: sem CMV no mês anterior, o Equilíbrio ${eqT.leg[0].v} ≠ o do ponto de equilíbrio ${cT.arco.toFixed(2)}`);
  checa(/do período/.test(eqT.fonte) && /sem CMV real nem lançado/.test(eqT.dica), `${L}: sem CMV no mês anterior, o card não diz qual fonte usou (${eqT.fonte} · ${eqT.dica})`);

  // 4) sem Meta de Referência: a meta do card é o equilíbrio; "batida" e a cor usam ele (Mês anterior, Meta Base digitada alta)
  await pag.selectOption(periodoSel, "mesAnterior"); await pag.waitForTimeout(250);
  await pag.evaluate(() => { const R = periodoRange(); const ym = R.de.slice(0, 7); const cfg = metasAno(ym.slice(0, 4)); cfg.meses[ym] = { minimo: 9000000, realista: "", desafiador: "" }; });
  await redesenha(pag);
  const bt = await pag.evaluate(leCard); const cB = await pag.evaluate(contaEq, "arco");
  checa(cB.fat > num(bt.n) && Math.abs(num(bt.n) - num(bt.leg[0].v)) < 0.011, `${L}: sem Meta de Referência, a meta do card (${bt.n}) não é o equilíbrio (${bt.leg[0] && bt.leg[0].v}) ou o faturamento ${cB.fat} não passou dele`);
  checa(/Meta Base \(equilíbrio\) batida/.test(bt.frase) && /Meta Base \(equilíbrio\)/.test(bt.desc), `${L}: equilíbrio batido sem o texto "Meta Base (equilíbrio) batida" (${bt.frase} · ${bt.desc})`);
  checa(/green/.test(bt.cor), `${L}: equilíbrio batido e a barra não ficou verde (${bt.cor})`);
  await modo(pag, "manual");
  const btM = await pag.evaluate(leCard);
  checa(num(btM.n) === 9000000 && !/batida/.test(btM.frase) && !/green/.test(btM.cor), `${L}: em Manual a Meta Base digitada não voltou (${btM.n} · ${btM.frase} · ${btM.cor})`);
  await modo(pag, "eq");

  // 5) com o "Comparar com" ligado, o card continua certo e sem erro
  await pag.selectOption("#dshComparar", "anterior"); await pag.waitForTimeout(300);
  const cmp = await pag.evaluate(leCard);
  checa(cmp.leg[0] && cmp.leg[0].n === "Equilíbrio" && cmp.leg[0].v === bt.leg[0].v && /Despesas fixas/.test(cmp.barDica), `${L}: com "Comparar com" o Equilíbrio mudou ou sumiu (${JSON.stringify(cmp.leg[0])})`);
  checa(!/NaN|Infinity|undefined/.test(cmp.txt), `${L}: valor inválido com "Comparar com": ${cmp.txt}`);
  await pag.selectOption("#dshComparar", "nada"); await pag.waitForTimeout(200);

  // 6) a escolha fica ao recarregar e é por pessoa: outra pessoa no mesmo aparelho vê Manual
  await pag.reload({ waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && DB && DB._previewMock);
  await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(400);
  const rec = await pag.evaluate(leCard);
  checa(rec.alt === "Manual|Equilíbrio*" && rec.leg[0] && rec.leg[0].n === "Equilíbrio", `${L}: ao recarregar, voltou para Manual (${rec.alt})`);
  const outra = await pag.evaluate(() => { const ant = PERFIL; PERFIL = Object.assign({}, PERFIL || {}, { id: "pessoa-2-smoke" }); viewDashboard(); const a = document.querySelector(".dsh-mb-alt button.on").dataset.mb; metaBaseSet("eq"); metaBaseSet("manual"); PERFIL = Object.assign({}, PERFIL, { id: "pessoa-3-smoke" }); metaBaseSet("eq"); PERFIL = Object.assign({}, PERFIL, { id: "pessoa-2-smoke" }); viewDashboard(); const b = document.querySelector(".dsh-mb-alt button.on").dataset.mb; PERFIL = ant; viewDashboard(); return { a, b, eu: document.querySelector(".dsh-mb-alt button.on").dataset.mb }; });
  checa(outra.a === "manual" && outra.b === "manual" && outra.eu === "eq", `${L}: a escolha não é por pessoa (${JSON.stringify(outra)})`);

  // 7) restaurante sem metas: Manual pede para definir; Equilíbrio já tem Meta Base
  await pag.selectOption(periodoSel, "mesAtual"); await pag.waitForTimeout(250);
  await pag.evaluate(() => { DB.fin.metasFat = {}; });
  await modo(pag, "manual");
  const sm = await pag.evaluate(leCard);
  checa(/Sem meta de faturamento/.test(sm.vazio) && /Defina/.test(sm.desc) && sm.alt === "Manual*|Equilíbrio", `${L}: sem metas, em Manual o card não pede para definir (${sm.vazio} · ${sm.desc})`);
  await modo(pag, "eq");
  const se = await pag.evaluate(leCard); const cS = await pag.evaluate(contaEq, "arco");
  checa(!se.vazio && se.leg.length === 1 && se.leg[0].n === "Equilíbrio" && Math.abs(num(se.n) - num(se.leg[0].v)) < 0.011 && num(se.n) > 0, `${L}: sem metas, em Equilíbrio o card não tem a Meta Base (${se.n} · ${JSON.stringify(se.leg)} · ${se.vazio})`);
  checa(cS.F > 0, `${L}: conta de conferência sem fixos`);

  // 8) sem despesa fixa: a mesma mensagem do ponto de equilíbrio, sem dividir por zero
  await pag.evaluate(() => { DB.lancamentos = DB.lancamentos.filter((l) => grupoTipo(l.grupo) === "receita" || l.grupo === "CMV"); DB.fin.custosFixos = []; DB.fin.funcionarios = []; DB.fin.provisoes = []; DB.fin.contasPagar = []; DB.fin.mei = false; });
  await redesenha(pag);
  const sf = await pag.evaluate(leCard); const tf = await pag.evaluate(() => totaisGerais(periodoRange()));
  checa(tf.peSemFixos, `${L}: o cenário sem despesa fixa ainda tem fixos (${tf.fixosPE})`);
  checa(/Nenhuma despesa fixa encontrada/.test(sf.aviso) && !/NaN|Infinity|undefined/.test(sf.txt), `${L}: sem despesa fixa, o card não mostra a mensagem do ponto de equilíbrio (${sf.aviso} · ${sf.txt})`);

  // 9) escuro: sem rolagem lateral, alternador visível
  await pag.evaluate(() => applyTheme("dark")); await pag.waitForTimeout(200);
  checa(!(await pag.evaluate(rolLat)), `${L} escuro: rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, "meta-base-escuro-1280.png") });
  await ctx.close();
  return erros;
}

async function celular() {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const { pag, erros } = await abrir(ctx);
  const L = "390";
  const man = await pag.evaluate(leCard);
  checa(man && man.alt === "Manual*|Equilíbrio", `${L}: alternador ausente ou fora do padrão Manual (${man && man.alt})`);
  await pag.locator(".dsh-pe-card .dsh-mb-alt").scrollIntoViewIfNeeded();
  await pag.tap(".dsh-pe-card .dsh-mb-alt button[data-mb='eq']"); await pag.waitForTimeout(300);
  const eq = await pag.evaluate(leCard); const c1 = await pag.evaluate(contaEq, "real");
  checa(eq.leg[0] && eq.leg[0].n === "Equilíbrio" && num(eq.leg[0].v) === arr(c1.eq), `${L}: Equilíbrio ${eq.leg[0] && eq.leg[0].v} ≠ arredondado de ${c1.eq.toFixed(2)}`);
  const bt = await pag.evaluate(() => [...document.querySelectorAll(".dsh-mb-alt .visoes button")].map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, r: r.right, txt: b.textContent }; }));
  checa(bt.every((b) => b.h >= 36 && b.r <= 390.5 && b.txt.trim()), `${L}: botões do alternador baixos, sem texto ou fora da tela ${JSON.stringify(bt)}`);
  checa(!(await pag.evaluate(rolLat)), `${L}: rolagem lateral`);
  await pag.tap(".dsh-pe-card .dsh-mb-alt .dica-bt"); await pag.waitForTimeout(300);
  const bal = await pag.evaluate(() => { const b = document.querySelector("#dicaBal"); return b ? b.textContent : ""; });
  checa(/Despesas fixas/.test(bal), `${L}: tocar no (i) não mostra a conta do equilíbrio (${bal.slice(0, 80)})`);
  await pag.mouse.click(5, 5).catch(() => {}); await pag.evaluate(() => typeof dicaFechar === "function" && dicaFechar());
  await pag.waitForTimeout(200);
  await pag.locator(".dsh-pe-card").scrollIntoViewIfNeeded();
  await pag.screenshot({ path: join(PRINTS, "meta-base-390.png") });
  await pag.evaluate(() => applyTheme("dark")); await pag.waitForTimeout(200);
  checa(!(await pag.evaluate(rolLat)), `${L} escuro: rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, "meta-base-escuro-390.png") });
  await ctx.close();
  return erros;
}

const e1 = await computador();
const e2 = await celular();
checa(!e1.length && !e2.length, `erro de JavaScript: ${[...e1, ...e2].slice(0, 3).join(" | ")}`);
await nav.close(); srv.close();
if (falhas.length) { console.log("meta-base: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`meta-base: ok (prints em ${PRINTS})`);
