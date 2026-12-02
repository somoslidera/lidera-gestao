// Teste das cores do cliente (dados.conta.tema, #45 fase 2): sem escolha nada muda; cada paleta troca menu, botão e acento
// com contraste conferido no navegador (claro e escuro); o tema opcional (data-tema) continua mandando; o seletor aparece em
// Configurações → Aparência e no Cadastro do cliente. Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node marca.mjs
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
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
function checa(cond, msg) { if (!cond) falhas.push(msg); }

// contraste WCAG calculado na página, a partir das cores computadas
const MEDIR = () => {
  const lum = (c) => { const v = c.match(/\d+(\.\d+)?/g).slice(0, 3).map((x) => { x = +x / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const cor = (v) => { const d = document.createElement("div"); d.style.color = `var(${v})`; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
  const card = cor("--card"), navy = cor("--navy"), gold = cor("--gold");
  return { navy, gold, branco_navy: cr("rgb(255,255,255)", navy), gold_card: cr(gold, card), sb: getComputedStyle(document.querySelector(".sidebar")).backgroundImage };
};

async function rodar(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(3000);

  // sem escolha: nada de data-marca, azul Lidera
  const pad = await pag.evaluate((m) => { renderFoot(); return { attr: document.body.getAttribute("data-marca"), ...eval("(" + m + ")")() }; }, MEDIR.toString());
  checa(pad.attr === null, `${largura}: data-marca sem escolha (${pad.attr})`);
  checa(/29, 53, 115/.test(pad.navy), `${largura}: --navy mudou sem escolha (${pad.navy})`);

  // cada paleta, claro e escuro
  const ids = await pag.evaluate(() => Object.keys(MARCAS));
  checa(ids.length === 10, `${largura}: esperava 10 paletas, veio ${ids.length}`);
  for (const id of ids) {
    for (const escuro of [false, true]) {
      const r = await pag.evaluate(({ id, escuro, m }) => {
        document.body.classList.toggle("dark", escuro); DB.conta.tema = id; renderFoot();
        return { attr: document.body.getAttribute("data-marca"), meta: document.querySelector('meta[name="theme-color"]').content, ...eval("(" + m + ")")() };
      }, { id, escuro, m: MEDIR.toString() });
      const tag = `${largura} ${id} ${escuro ? "escuro" : "claro"}`;
      checa(r.attr === id, `${tag}: data-marca=${r.attr}`);
      checa(!/29, 53, 115/.test(r.navy), `${tag}: --navy continua azul Lidera`);
      checa(r.branco_navy >= (escuro ? 4.5 : 7), `${tag}: branco sobre a primária ${r.branco_navy.toFixed(2)}`);
      checa(r.gold_card >= (escuro ? 4.5 : 3), `${tag}: acento sobre o cartão ${r.gold_card.toFixed(2)}`);
      checa(!/29, 53, 115/.test(r.sb), `${tag}: menu lateral continua azul`);
      if (!escuro) checa(r.meta !== "#1D3573", `${tag}: barra do navegador não mudou`);
    }
  }
  await pag.evaluate(() => document.body.classList.remove("dark"));

  // tema opcional escolhido: ele manda
  const opc = await pag.evaluate((m) => { DB.conta.tema = "brasa"; renderFoot(); document.body.setAttribute("data-tema", "gala"); const r = eval("(" + m + ")")(); document.body.removeAttribute("data-tema"); return r; }, MEDIR.toString());
  checa(!/43, 30, 24/.test(opc.navy), `${largura}: com tema opcional a marca ainda mandou (${opc.navy})`);

  // Aparência: seletor com 11 opções, escolher grava e aplica, voltar à Lidera limpa
  await pag.evaluate(() => { DB.conta.tema = ""; renderFoot(); contaTab = "aparencia"; go("conta"); });
  await pag.waitForTimeout(300);
  const ap = await pag.evaluate(() => ({ n: document.querySelectorAll(".marca-op").length, on: (document.querySelector(".marca-op.on b") || {}).textContent }));
  checa(ap.n === 11 && ap.on === "Lidera", `${largura}: seletor em Aparência (${JSON.stringify(ap)})`);
  await pag.click('.marca-op:has-text("Horta")');
  await pag.waitForTimeout(300);
  const esc = await pag.evaluate(() => ({ tema: DB.conta.tema, attr: document.body.getAttribute("data-marca"), on: (document.querySelector(".marca-op.on b") || {}).textContent }));
  checa(esc.tema === "horta" && esc.attr === "horta" && esc.on === "Horta", `${largura}: escolher Horta (${JSON.stringify(esc)})`);
  if (largura < 600) {
    const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    checa(sobra <= 1, `${largura}: Aparência rola na horizontal (${sobra}px)`);
    await pag.screenshot({ path: join(PRINTS, `marca-aparencia-${largura}.png`) });
  }
  await pag.click('.marca-op:has-text("Lidera")');
  await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => DB.conta.tema === "" && !document.body.hasAttribute("data-marca")), `${largura}: voltar às cores da Lidera não limpou`);

  // prints do Dashboard em 4 paletas (só no computador)
  if (largura >= 600) {
    for (const id of ["brasa", "rubi", "horta", "cobalto"]) {
      await pag.evaluate((id) => { DB.conta.tema = id; renderFoot(); go("dashboard"); }, id);
      await pag.waitForTimeout(500);
      await pag.screenshot({ path: join(PRINTS, `marca-${id}-${largura}.png`) });
    }
    await pag.evaluate(() => { DB.conta.tema = ""; renderFoot(); });
  }

  // Cadastro do cliente (admin): seletor com a escolha marcada
  const cad = await pag.evaluate(() => { const h = cadastroHTML({ id: "x1", nome: "Restaurante Demo", dados: { conta: { tema: "vinho" }, _cadastro: {} } }); return { n: (h.match(/class="marca-op/g) || []).length, on: /marca-op on"[^>]*cadMarcaSet\('x1','vinho'\)/.test(h) }; });
  checa(cad.n === 11 && cad.on, `${largura}: seletor no Cadastro (${JSON.stringify(cad)})`);

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("marca: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`marca: ok (10 paletas, claro e escuro; prints em ${PRINTS})`);
