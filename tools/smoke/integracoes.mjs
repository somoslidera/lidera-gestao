// Teste de Configurações → Integrações e MCP (vitrine): a aba aparece em Configurações, lista as integrações em uso
// (vendas e PDV, fiscal, bancos) como "Disponível" e os conectores MCP (assistentes de IA e apps do mercado) como "Em breve";
// todo logo de assets/integracoes/ carrega (app sem logo mostra as iniciais); "Configurar" leva a Financeiro › Parâmetros na
// seção certa; sem rolagem lateral, sem erro de JS e sem chamada ao banco, em 1280 e 390 px (e 1280 escuro).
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
  await pag.evaluate(() => Promise.all([...document.querySelectorAll("#view .ig-logo img")].map((i) => i.complete ? 0 : new Promise((ok) => { i.onload = i.onerror = ok; }))));

  const r = await pag.evaluate(() => {
    const uso = [...document.querySelectorAll("[data-integracoes] .ig-app")], mcp = [...document.querySelectorAll("[data-mcp] .ig-app")];
    const imgs = [...document.querySelectorAll("#view .ig-logo img")];
    return {
      uso: uso.length, mcp: mcp.length, apps: INTEG_APPS.length,
      usoDisp: uso.every((a) => /Disponível/.test(a.textContent)), mcpBreve: mcp.every((a) => /Em breve/.test(a.textContent)),
      imgs: imgs.length, quebradas: imgs.filter((i) => !i.naturalWidth).map((i) => i.getAttribute("src")),
      semLogo: [...document.querySelectorAll("#view .ig-logo.ig-ini")].filter((e) => !e.textContent.trim()).length,
      config: document.querySelectorAll("[data-integracoes] .gp-link").length,
    };
  });
  checa(r.uso >= 9 && r.mcp >= 10 && r.uso + r.mcp === r.apps, `${rot}: cartões (${JSON.stringify(r)})`);
  checa(r.usoDisp && r.mcpBreve, `${rot}: selo errado (Disponível nas em uso, Em breve no MCP)`);
  checa(r.imgs >= 12 && !r.quebradas.length, `${rot}: logo não carregou: ${r.quebradas.join(", ")}`);
  checa(!r.semLogo, `${rot}: cartão sem logo nem iniciais`);
  checa(r.config === r.uso, `${rot}: dono sem o "Configurar" em todas as integrações em uso (${r.config}/${r.uso})`);
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral (${await sobra(pag)}px)`);
  await pag.screenshot({ path: join(PRINTS, `integracoes-${largura}${escuro ? "-escuro" : ""}.png`), fullPage: true });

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
