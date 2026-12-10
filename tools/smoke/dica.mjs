// Teste da dica (i) (#269): dicaHTML(texto,{titulo}) abre no mouse (hover), no toque e no teclado (Enter; Esc fecha),
// fecha ao tocar fora, o texto passa por esc(), o balão não sai da tela em 390 px (texto longo vira folha de baixo),
// acompanha o tema escuro e o Dashboard troca as explicações em title= dos KPIs por (i).
// Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node dica.mjs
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

const BT = ".dsh-kpis .dica-bt";
// estado do balão: visível, aria-expanded do botão, texto e caixa na tela
const estado = (pag, i = 0) => pag.evaluate(([sel, i]) => {
  const b = document.querySelectorAll(sel)[i], bal = document.getElementById("dicaBal");
  const vis = !!bal && !bal.hidden && getComputedStyle(bal).display !== "none";
  const r = vis ? bal.getBoundingClientRect() : null;
  return { vis, exp: b && b.getAttribute("aria-expanded"), desc: b && b.getAttribute("aria-describedby"), role: bal && bal.getAttribute("role"),
    texto: vis ? bal.textContent.trim() : "", folha: !!bal && bal.classList.contains("folha"),
    dentro: r ? r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 : null,
    foco: document.activeElement === b };
}, [BT, i]);

async function abre(largura, toque) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: toque, isMobile: toque });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });   // demo simples (sem tools/preview_mock.js)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.evaluate(() => go("dashboard"));
  await pag.waitForTimeout(500);
  return { ctx, pag, erros };
}

for (const [largura, toque] of [[1280, false], [390, true]]) {
  const rot = `${largura} px`;
  const { ctx, pag, erros } = await abre(largura, toque);
  const n = await pag.locator(BT).count();
  checa(n >= 4, `${rot}: esperava (i) nos 4 KPIs do Dashboard e achei ${n}`);
  if (n >= 4) {
    // atributos de acessibilidade e fechado de saída
    const a = await pag.evaluate((sel) => [...document.querySelectorAll(sel)].map((b) => ({ tag: b.tagName, tipo: b.type, rot: b.getAttribute("aria-label"), exp: b.getAttribute("aria-expanded") })), BT);
    a.forEach((x, i) => checa(x.tag === "BUTTON" && x.tipo === "button" && x.rot && x.exp === "false", `${rot}: (i) ${i + 1} sem button/aria-label/aria-expanded=false (${JSON.stringify(x)})`));
    checa(!(await estado(pag)).vis, `${rot}: balão já aberto antes de qualquer ação`);
    // as explicações saíram do title= (que não aparece no toque)
    const tit = await pag.evaluate(() => document.querySelectorAll(".dsh-kpi-foot[title],.dsh-cmp[title]").length);
    checa(tit === 0, `${rot}: ${tit} rodapé(s) de KPI ainda com a explicação em title=`);
    // cada KPI explica algo de verdade
    for (let i = 0; i < n; i++) {
      await pag.locator(BT).nth(i).scrollIntoViewIfNeeded();
      if (toque) await pag.locator(BT).nth(i).tap(); else await pag.locator(BT).nth(i).click();
      const e = await estado(pag, i);
      checa(e.vis && e.exp === "true" && e.desc === "dicaBal" && e.role === "tooltip" && e.texto.length > 20, `${rot}: (i) ${i + 1} não abriu com role=tooltip e texto (${JSON.stringify(e)})`);
      checa(e.dentro, `${rot}: balão do (i) ${i + 1} sai da tela`);
      await pag.keyboard.press("Escape");
      checa(!(await estado(pag, i)).vis, `${rot}: Esc não fechou o (i) ${i + 1}`);
    }
    const sl = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    checa(!sl, `${rot}: rolagem lateral`);

    if (!toque) {
      // mouse: abre ao passar, fecha ao sair
      await pag.locator(BT).nth(1).hover();
      let e = await estado(pag, 1);
      checa(e.vis && e.exp === "true", `${rot} hover: não abriu ao passar o mouse`);
      await pag.mouse.move(5, 5);
      await pag.waitForTimeout(400);
      checa(!(await estado(pag, 1)).vis, `${rot} hover: não fechou ao tirar o mouse`);
      // clique prende; sair com o mouse não fecha; clicar de novo fecha
      await pag.locator(BT).nth(1).hover();
      await pag.locator(BT).nth(1).click();
      await pag.mouse.move(5, 5);
      await pag.waitForTimeout(400);
      checa((await estado(pag, 1)).vis, `${rot} clique: fechou ao tirar o mouse depois de clicar`);
      await pag.locator(BT).nth(1).click();
      checa(!(await estado(pag, 1)).vis, `${rot} clique: o segundo clique não fechou`);
      // fora fecha
      await pag.locator(BT).nth(0).click();
      await pag.mouse.click(640, 700);
      checa(!(await estado(pag)).vis, `${rot} fora: clicar fora não fechou`);
      // teclado: foco + Enter abre, Esc fecha e o foco fica no botão
      await pag.locator(BT).nth(2).focus();
      checa(!(await estado(pag, 2)).vis, `${rot} teclado: só o foco já abriu o balão`);
      await pag.keyboard.press("Enter");
      e = await estado(pag, 2);
      checa(e.vis && e.exp === "true", `${rot} teclado: Enter não abriu`);
      await pag.keyboard.press("Escape");
      e = await estado(pag, 2);
      checa(!e.vis && e.exp === "false" && e.foco, `${rot} teclado: Esc não fechou com o foco no botão (${JSON.stringify(e)})`);
      // tema escuro: balão com fundo e texto do tema
      await pag.evaluate(() => document.body.classList.add("dark"));
      await pag.locator(BT).nth(0).click();
      const cor = await pag.evaluate(() => { const b = document.getElementById("dicaBal"), s = getComputedStyle(b); return { fundo: s.backgroundColor, texto: s.color, card: getComputedStyle(document.body).getPropertyValue("--card").trim() }; });
      checa(cor.fundo !== "rgb(255, 255, 255)" && cor.fundo !== cor.texto, `${rot} escuro: balão com cor fixa (${JSON.stringify(cor)})`);
      await pag.keyboard.press("Escape");
      await pag.evaluate(() => document.body.classList.remove("dark"));
      // texto vindo de dado nunca vira marcação
      const x = await pag.evaluate(() => { window.__x = 0; const d = document.createElement("div"); d.id = "dicaXss"; d.innerHTML = dicaHTML('<img src=x onerror="window.__x=1"> <b>negrito</b>', { titulo: 'a" onmouseover="window.__x=2' }); document.body.appendChild(d); const b = d.querySelector(".dica-bt"); b.click(); const bal = document.getElementById("dicaBal"); const r = { imgs: bal.querySelectorAll("img,b:not(.dica-t)").length, x: window.__x, txt: bal.querySelector(".dica-x").textContent, lab: b.getAttribute("aria-label"), ons: b.getAttributeNames().filter((n) => n.startsWith("on")).join(",") }; dicaFechar(); d.remove(); return r; });
      checa(x.imgs === 0 && x.x === 0 && x.txt.includes("<img") && x.lab.includes('a" onmouseover'), `${rot} esc(): texto virou marcação (${JSON.stringify(x)})`);
      checa(x.ons === "onclick,onpointerenter,onpointerleave", `${rot} esc(): atributos on* inesperados (${x.ons})`);
    } else {
      // toque: abre, texto longo vira folha de baixo dentro da tela, tocar fora fecha
      await pag.locator(BT).nth(3).tap();
      let e = await estado(pag, 3);
      checa(e.vis && e.folha && e.dentro, `${rot} toque: texto longo deveria abrir como folha dentro da tela (${JSON.stringify(e)})`);
      const bx = await pag.evaluate(() => { const r = document.getElementById("dicaBal").getBoundingClientRect(); return { b: r.bottom, h: innerHeight, l: r.left, r: r.right }; });
      checa(Math.abs(bx.h - bx.b) <= 16 && bx.l >= 0 && bx.r <= 390, `${rot} toque: a folha não está colada embaixo (${JSON.stringify(bx)})`);
      await pag.screenshot({ path: join(PRINTS, "dica-390.png") });
      await pag.locator("#dicaBal .dica-fx").tap();
      checa(!(await estado(pag, 3)).vis, `${rot} toque: o botão Fechar da folha não fechou`);
      await pag.locator(BT).nth(0).tap();
      checa((await estado(pag, 0)).vis, `${rot} toque: não abriu`);
      await pag.locator(".dsh-kpi-val").first().tap();
      checa(!(await estado(pag, 0)).vis, `${rot} toque: tocar fora não fechou`);
      // toque no mesmo (i) de novo fecha
      await pag.locator(BT).nth(0).tap();
      await pag.locator(BT).nth(0).tap();
      checa(!(await estado(pag, 0)).vis, `${rot} toque: o segundo toque não fechou`);
      // texto curto abre como balão (não folha) e fica dentro da tela
      const c = await pag.evaluate(() => { const d = document.createElement("div"); d.style.cssText = "position:fixed;right:4px;top:80px;z-index:50;background:#fff"; d.id = "dicaCurto"; d.innerHTML = dicaHTML("Texto curto.", { titulo: "Curto" }); document.body.appendChild(d); d.querySelector(".dica-bt").click(); const b = document.getElementById("dicaBal"), r = b.getBoundingClientRect(); const o = { folha: b.classList.contains("folha"), dentro: r.left >= 0 && r.right <= innerWidth }; dicaFechar(); d.remove(); return o; });
      checa(!c.folha && c.dentro, `${rot} toque: texto curto na borda direita deveria abrir como balão dentro da tela (${JSON.stringify(c)})`);
    }
  }
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("dica: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`dica: ok (print em ${PRINTS})`);
