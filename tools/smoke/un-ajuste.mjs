// Porcionado em unidade (#185, parte 2): Ajuste e Contagem mostram "1 un = X g" e o peso ao lado de saldo, digitado e diferença.
// Demo: restaurante fictício completo (padrão do preview); "Maminha porção 360 g" tem 50 un e 1 un = 360 g.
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
    res.writeHead(200, { "Content-Type": TIPOS[extname(arq)] || "application/octet-stream" });
    res.end(await readFile(arq));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const falhas = [];
const checa = (c, m) => { if (!c) falhas.push(m); };
const limpa = (t) => (t || "").replace(/\s+/g, " ").trim();
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();
for (const [w, h, mobile] of [[1280, 900, false], [390, 844, true]]) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  const pag = await ctx.newPage();
  await pag.goto(BASE + "/"); // demo: restaurante fictício completo (padrão)
  await pag.waitForFunction(() => typeof estMovModal === "function" && typeof DB !== "undefined" && DB.insumos && DB.insumos["mock-maminha"]);
  // Ajuste: saldo com peso e equivalência; digitar mostra o peso do novo saldo
  await pag.evaluate(() => { estMovModal("ajuste", "mock-maminha"); estMovUsarArm(EST_ARM_PRINCIPAL); });
  await pag.waitForSelector("#em_linhas .em-saldo");
  const saldo = limpa(await pag.textContent("#em_linhas .em-saldo"));
  checa(/saldo 50 un/.test(saldo) && /\(18 kg\)/.test(saldo), `${w}: saldo do Ajuste deveria trazer "50 un (18 kg)", veio "${saldo}"`);
  checa(/1 un = 360 gr/.test(saldo), `${w}: Ajuste deveria mostrar "1 un = 360 gr", veio "${saldo}"`);
  await pag.fill("#em_linhas .em-q", "31");
  const dig = limpa(await pag.textContent("#em_linhas .em-saldo"));
  checa(/novo saldo \(11,16 kg\)/.test(dig), `${w}: digitar 31 deveria mostrar "novo saldo (11,16 kg)", veio "${dig}"`);
  checa(/un/.test(await pag.getAttribute("#em_linhas .em-q", "placeholder") || ""), `${w}: Novo saldo deveria pedir em un`);
  if (mobile) await pag.screenshot({ path: join(PRINTS, "un-ajuste-390.png") });
  await pag.evaluate(() => { estMovDraft = null; closeModal(); });
  // Contagem: a diferença ganha o peso
  await pag.evaluate(() => { estContagemNova(); if (!estContDraft.arm) { estContDraft.arm = EST_ARM_PRINCIPAL; estContagemNova(); } });
  await pag.waitForSelector('#ec_rows [data-id="mock-maminha"]');
  await pag.fill('#ec_rows [data-id="mock-maminha"] input', "48");
  const dif = limpa(await pag.textContent("#ec_dif_mock-maminha"));
  checa(/-2 un/.test(dif.replace("−", "-")) && /\(-?720 gr\)/.test(dif.replace("−", "-")), `${w}: diferença da Contagem deveria ser "-2 un (-720 gr)", veio "${dif}"`);
  const sw = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!sw, `${w}: rolagem lateral`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error(falhas.join("\n")); process.exit(1); }
console.log("un-ajuste ok");
