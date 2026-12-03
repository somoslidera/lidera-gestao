// Teste de Configurações → Integrações e MCP (vitrine em 2 subabas): a subaba Integrações mostra as 9 integrações com o
// estado deste restaurante (corrente fechada/aberta, os estados do preview_mock), sem selo verde e sem o MCP junto; a subaba
// MCP mostra os 15 conectores "Em breve"; nada das fases internas da Lidera aparece no app do cliente; todo logo de
// assets/integracoes/ carrega (app sem logo mostra as iniciais); "Configurar" leva a Financeiro › Parâmetros na seção certa; sem rolagem lateral, sem erro de JS e sem chamada ao banco, em 1280 e 390 px (e 1280 escuro).
// Prints em prints/integracoes-*.png.
//
//   python3 ../preview_build.py && node integracoes.mjs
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
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const cel = (l) => l < 600;
const sobra = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function rodar(largura, escuro) {
  const rot = `${largura}${escuro ? " escuro" : ""}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel(largura) ? 844 : 900 }, hasTouch: cel(largura) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock por padrão (restaurante fictício completo)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(2000);
  if (escuro) await pag.evaluate(() => document.body.classList.add("dark"));

  await pag.evaluate(() => { contaTab = "conta"; go("conta"); });
  await pag.waitForTimeout(300);
  const aba = pag.locator("#view .pill-filter button", { hasText: "Integrações e MCP" });
  checa(await aba.count() === 1, `${rot}: a aba "Integrações e MCP" não aparece em Configurações`);
  await aba.click(); await pag.waitForTimeout(600);

  const esperaImgs = () => pag.evaluate(() => Promise.all([...document.querySelectorAll("#view .ig-logo img")].map((i) => i.complete ? 0 : new Promise((ok) => { i.onload = i.onerror = ok; }))));
  const subOn = () => pag.evaluate(() => (document.querySelector("#view .pill-filter.subabas button.on") || {}).textContent);

  // subaba Integrações (padrão): estado deste restaurante com a corrente, nunca verde
  checa(await subOn() === "Integrações", `${rot}: a subaba aberta não é Integrações (${await subOn()})`);
  const r = await pag.evaluate(() => {
    const apps = [...document.querySelectorAll("[data-integracoes] .ig-app")];
    const st = Object.fromEntries(apps.map((a) => [a.dataset.integ, (a.querySelector("[data-integ-st]") || {}).dataset?.integSt]));
    return {
      n: apps.length, mcpJunto: !!document.querySelector("[data-mcp]"), fases: !!document.querySelector(".ig-fase"),
      st, corrente: apps.every((a) => a.querySelector(".ig-st svg")),
      verde: apps.some((a) => a.querySelector(".tag-green")),
      config: document.querySelectorAll("[data-integracoes] .gp-link").length,
      interno: /uso interno|para os clientes/i.test(document.getElementById("view").textContent),
    };
  });
  checa(r.n === 9 && !r.mcpJunto, `${rot}: subaba Integrações (${r.n} cartões, MCP junto: ${r.mcpJunto})`);
  checa(r.st.cardapioweb === "on" && r.st.sefaz === "on" && r.st.santander === "on" && r.st.takeat === "off" && r.st.suitable === "nao" && r.st.ofx === "nao", `${rot}: estados do preview ${JSON.stringify(r.st)}`);
  checa(r.corrente && !r.verde, `${rot}: estado sem corrente ou com selo verde`);
  checa(r.config === 9, `${rot}: dono sem o "Configurar" em todas (${r.config}/9)`);
  checa(!r.fases && !r.interno, `${rot}: fases internas da Lidera aparecem no app do cliente`);
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral em Integrações (${await sobra(pag)}px)`);
  await pag.screenshot({ path: join(PRINTS, `integracoes-${largura}${escuro ? "-escuro" : ""}.png`), fullPage: true });

  // subaba MCP: só "Em breve", logos carregam
  await pag.locator("#view .pill-filter.subabas button", { hasText: "MCP" }).click(); await pag.waitForTimeout(400); await esperaImgs();
  const m = await pag.evaluate(() => {
    const apps = [...document.querySelectorAll("[data-mcp] .ig-app")], imgs = [...document.querySelectorAll("#view .ig-logo img")];
    return { n: apps.length, breve: apps.every((a) => /Em breve/.test(a.textContent)), integJunto: !!document.querySelector("[data-integracoes]"),
      imgs: imgs.length, quebradas: imgs.filter((i) => !i.naturalWidth).map((i) => i.getAttribute("src")),
      semLogo: [...document.querySelectorAll("#view .ig-logo.ig-ini")].filter((e) => !e.textContent.trim()).length,
      interno: /uso interno|para os clientes/i.test(document.getElementById("view").textContent) };
  });
  checa(m.n === 15 && m.breve && !m.integJunto, `${rot}: subaba MCP ${JSON.stringify(m)}`);
  checa(m.imgs >= 12 && !m.quebradas.length, `${rot}: logo não carregou: ${m.quebradas.join(", ")}`);
  checa(!m.semLogo && !m.interno, `${rot}: cartão sem logo/iniciais ou fase interna no MCP`);
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral em MCP (${await sobra(pag)}px)`);
  await pag.screenshot({ path: join(PRINTS, `integracoes-mcp-${largura}${escuro ? "-escuro" : ""}.png`), fullPage: true });
  await pag.locator("#view .pill-filter.subabas button", { hasText: "Integrações" }).click(); await pag.waitForTimeout(300);

  // Configurar → Financeiro › Parâmetros › Bancos e conciliação
  await pag.locator('[data-integ="ofx"] .gp-link').click(); await pag.waitForTimeout(500);
  const f = await pag.evaluate(() => ({ tela: current, aba: finTab, sec: paramSec }));
  checa(f.tela === "financeiro" && f.aba === "param" && f.sec === "bancos", `${rot}: Configurar do OFX abriu ${JSON.stringify(f)}`);

  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${rot}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const [l, e] of [[1280, false], [390, false], [1280, true]]) await rodar(l, e);
await nav.close();
srv.close();
if (falhas.length) { console.error("integracoes: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`integracoes: ok (prints em ${PRINTS})`);
