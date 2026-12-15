// Teste da dica dos gráficos do Dashboard (#376, parte de #91): barras (Últimos 6 meses e CMV), a barra das metas
// de faturamento e as barrinhas dos KPIs usam o balão da dica (i) (#dicaBal), não o title= nativo. No computador,
// o mouse abre ao passar e o foco pelo teclado (Tab) abre; Esc fecha e o foco fica na barra; Enter prende. Em 390 px,
// tocar na barra abre a dica dentro da tela e tocar fora fecha. O texto traz o mês por extenso e o valor; com
// "Comparar com" ligado, os dois períodos e a diferença. Nenhum elemento de gráfico fica com title= e dica juntos.
// Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node dash-dica-graf.mjs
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

const REC = ".dsh-chart:not(.dsh-chart-cmv) rect[fill='var(--navy)']:not(.dsh-fantasma)";
const CMV = ".dsh-chart-cmv rect:not(.dsh-fantasma)";
const MARCOS = ".dsh-marcos-bar";
const bal = (pag) => pag.evaluate(() => {
  const b = document.getElementById("dicaBal");
  const vis = !!b && !b.hidden && getComputedStyle(b).display !== "none";
  const r = vis ? b.getBoundingClientRect() : null;
  const a = document.activeElement;
  return { vis, t: vis ? b.querySelector(".dica-t").textContent : "", x: vis ? b.querySelector(".dica-x").textContent : "",
    dentro: r ? r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 : null,
    focoAlvo: !!(a && a.hasAttribute && a.hasAttribute("data-dica-alvo")) };
});
// nenhum title= (atributo ou <title> do SVG) nos gráficos do Dashboard
const titulos = (pag) => pag.evaluate(() => {
  const q = "#view .dsh-chart title, #view .dsh-chart [title], #view .dsh-marcos-bar [title], #view .dsh-marcos-bar[title], #view .dsh-bullet [title], #view .dsh-bullet[title], #view [data-dica-alvo][title]";
  return document.querySelectorAll(q).length;
});

async function abrir(largura, toque) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: toque, isMobile: toque });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.evaluate(() => go("dashboard"));
  await pag.waitForTimeout(600);
  return { ctx, pag, erros };
}
const periodoSel = "#topActions select[aria-label='Período']";
async function escolhe(pag, periodo, comparar) {
  await pag.selectOption(periodoSel, periodo); await pag.waitForTimeout(250);
  await pag.selectOption("#dshComparar", comparar); await pag.waitForTimeout(400);
}

// ---------- computador ----------
{
  const L = "1280";
  const { ctx, pag, erros } = await abrir(1280, false);
  const n = await pag.evaluate(() => document.querySelectorAll("#view [data-dica-alvo]").length);
  checa(n >= 9, `${L}: esperava dica própria nas barras e marcos do Dashboard e achei ${n} elemento(s)`);
  checa((await titulos(pag)) === 0, `${L}: elemento de gráfico ainda com title= (dica nativa do navegador)`);

  // mouse: passar na barra de receita do último mês abre o balão com o mês por extenso e o valor
  const nRec = await pag.locator(REC).count();
  checa(nRec >= 2, `${L}: gráfico dos últimos 6 meses sem barras de receita (${nRec})`);
  if (nRec) {
    await pag.locator(REC).last().hover();
    let b = await bal(pag);
    checa(b.vis && /^Receita · \S+ de \d{4}$/.test(b.t) && /R\$/.test(b.x), `${L} mouse: a barra de receita não abriu a dica com o mês por extenso e o valor (${JSON.stringify(b)})`);
    checa(b.dentro, `${L} mouse: o balão sai da tela`);
    await pag.mouse.move(5, 5); await pag.waitForTimeout(400);
    checa(!(await bal(pag)).vis, `${L} mouse: o balão não fechou ao tirar o mouse`);
    // clique prende e clicar fora fecha
    await pag.locator(REC).last().click();
    await pag.mouse.move(5, 5); await pag.waitForTimeout(400);
    checa((await bal(pag)).vis, `${L} clique: o balão fechou ao tirar o mouse depois de clicar`);
    await pag.mouse.click(640, 30);
    checa(!(await bal(pag)).vis, `${L} clique: clicar fora não fechou`);
  }
  // marcos da meta e CMV também têm dica
  if (await pag.locator(MARCOS).count()) {
    await pag.locator(MARCOS).hover();
    const b = await bal(pag);
    checa(b.vis && /Meta de faturamento/.test(b.t) && /R\$/.test(b.x), `${L}: a barra das metas não abriu a dica (${JSON.stringify(b)})`);
    await pag.mouse.move(5, 5); await pag.waitForTimeout(400);
  } else checa(false, `${L}: o restaurante fictício não mostra a barra das metas de faturamento`);
  await pag.locator(CMV).nth(1).hover();
  let b = await bal(pag);
  checa(b.vis && b.t === "CMV real" && /Meta: até/.test(b.x), `${L}: a barra do CMV real não abriu a dica (${JSON.stringify(b)})`);
  await pag.mouse.move(5, 5); await pag.waitForTimeout(400);

  // teclado: Tab chega nas barras e abre a dica; Esc fecha com o foco na barra; Enter prende
  await pag.locator("#dshComparar").focus();
  let achou = false;
  for (let i = 0; i < 60 && !achou; i++) {
    await pag.keyboard.press("Tab");
    achou = (await bal(pag)).focoAlvo;
  }
  checa(achou, `${L} teclado: o Tab não chega nas barras dos gráficos`);
  if (achou) {
    b = await bal(pag);
    checa(b.vis && b.x.length > 5, `${L} teclado: o foco na barra não abriu a dica (${JSON.stringify(b)})`);
    await pag.keyboard.press("Escape");
    b = await bal(pag);
    checa(!b.vis && b.focoAlvo, `${L} teclado: Esc não fechou com o foco na barra (${JSON.stringify(b)})`);
    await pag.keyboard.press("Enter");
    checa((await bal(pag)).vis, `${L} teclado: Enter não abriu de novo`);
    await pag.keyboard.press("Escape");
  }

  // Comparar com: período anterior → os dois meses e a diferença; CMV com os dois períodos
  await escolhe(pag, "mesAnterior", "anterior");
  checa((await titulos(pag)) === 0, `${L} comparando: elemento de gráfico com title=`);
  await pag.locator(REC).last().hover();
  b = await bal(pag);
  const linhas = b.x.split("\n");
  checa(b.vis && linhas.filter((l) => /\S+ de \d{4}: R\$/.test(l)).length >= 2 && /Diferença:/.test(b.x), `${L} comparando: a dica da receita não traz os dois meses e a diferença (${JSON.stringify(b)})`);
  await pag.mouse.move(5, 5); await pag.waitForTimeout(400);
  await pag.locator(CMV).nth(1).hover();
  b = await bal(pag);
  checa(b.vis && /Período anterior \(/.test(b.x) && /Mês anterior: /.test(b.x), `${L} comparando: a dica do CMV real não traz os dois períodos (${JSON.stringify(b)})`);
  await pag.mouse.move(5, 5); await pag.waitForTimeout(400);
  if (await pag.locator(MARCOS).count()) {
    await pag.locator(MARCOS).hover();
    b = await bal(pag);
    checa(b.vis && /Período anterior \(.*R\$/.test(b.x) && /Diferença:/.test(b.x), `${L} comparando: a dica das metas não traz o período comparado (${JSON.stringify(b)})`);
    await pag.screenshot({ path: join(PRINTS, "dash-dica-graf-1280.png") });
    await pag.mouse.move(5, 5); await pag.waitForTimeout(400);
  }
  await escolhe(pag, "mesAtual", "ano");
  await pag.locator(REC).last().hover();
  b = await bal(pag);
  checa(b.vis && b.x.split("\n").filter((l) => /\S+ de \d{4}: R\$/.test(l)).length >= 2, `${L} ano anterior: a dica da receita não traz o mesmo mês do ano anterior (${JSON.stringify(b)})`);
  checa(!erros.length, `${L}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

// ---------- celular ----------
{
  const L = "390";
  const { ctx, pag, erros } = await abrir(390, true);
  checa((await titulos(pag)) === 0, `${L}: elemento de gráfico ainda com title=`);
  const alvo = pag.locator(REC).last();
  if (await alvo.count()) {
    await alvo.scrollIntoViewIfNeeded(); await pag.waitForTimeout(200);
    await alvo.tap();
    let b = await bal(pag);
    checa(b.vis && /^Receita · /.test(b.t) && b.dentro, `${L} toque: tocar na barra não abriu a dica dentro da tela (${JSON.stringify(b)})`);
    await pag.screenshot({ path: join(PRINTS, "dash-dica-graf-390.png") });
    await pag.locator(".dsh-card .ttl").nth(1).tap();
    checa(!(await bal(pag)).vis, `${L} toque: tocar fora não fechou`);
    // tocar de novo na mesma barra fecha
    await alvo.tap(); await alvo.tap();
    checa(!(await bal(pag)).vis, `${L} toque: o segundo toque na mesma barra não fechou`);
    // CMV
    await pag.locator(CMV).nth(2).scrollIntoViewIfNeeded();
    await pag.locator(CMV).nth(2).tap();
    b = await bal(pag);
    checa(b.vis && b.t === "CMV lançado" && b.dentro, `${L} toque: a barra do CMV lançado não abriu a dica dentro da tela (${JSON.stringify(b)})`);
    // rolar fecha
    await pag.evaluate(() => window.scrollBy(0, 40)); await pag.mouse.wheel(0, 60); await pag.waitForTimeout(300);
    checa(!(await bal(pag)).vis, `${L}: rolar a tela não fechou a dica`);
  } else checa(false, `${L}: gráfico dos últimos 6 meses sem barras`);
  const sl = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!sl, `${L}: rolagem lateral`);
  checa(!erros.length, `${L}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

await nav.close(); srv.close();
if (falhas.length) { console.log("dash-dica-graf: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`dash-dica-graf: ok (print em ${PRINTS})`);
