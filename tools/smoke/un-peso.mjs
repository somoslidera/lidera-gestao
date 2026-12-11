// Preparado em unidade (#185): o campo "1 un equivale a X" fica sempre à vista quando o rendimento é em un,
// grava o peso e a Posição mostra "N un (peso)". Demo: restaurante fictício completo (padrão do preview).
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
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();
for (const [w, h, mobile] of [[1280, 900, false], [390, 844, true]]) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  const pag = await ctx.newPage();
  await pag.goto(BASE + "/"); // demo: restaurante fictício completo (padrão)
  await pag.waitForFunction(() => typeof editPreparado === "function" && typeof DB !== "undefined" && DB.insumos && DB.insumos["mock-maminha"]);
  await pag.evaluate(() => editPreparado("mock-maminha"));
  const box = () => pag.evaluate(() => { const b = document.getElementById("pp_unpeso_box"); return b ? getComputedStyle(b).display !== "none" : false; });
  checa(await box(), `${w}: campo "1 un equivale a" deveria estar visível com rendimento em un`);
  checa((await pag.inputValue("#pp_unpeso")) === "360", `${w}: peso 360 não carregou`);
  await pag.selectOption("#i_uni", "g");
  checa(!(await box()), `${w}: campo deveria sumir com rendimento em gr`);
  await pag.selectOption("#i_uni", "un");
  checa(await box(), `${w}: campo deveria voltar com un`);
  await pag.fill("#pp_unpeso", "0.5"); await pag.selectOption("#pp_unpeso_u", "kg");
  await pag.evaluate(() => savePreparado("mock-maminha"));
  checa((await pag.evaluate(() => DB.insumos["mock-maminha"].unG)) === 500, `${w}: unG deveria ser 500`);
  const txt = await pag.evaluate(() => { const i = DB.insumos["mock-maminha"]; return estQReqOrig(50, i).replace(/<[^>]+>/g, ""); });
  checa(/50 un \(25 kg\)/.test(txt), `${w}: posição deveria mostrar "50 un (25 kg)", veio "${txt}"`);
  // a tela da Posição de verdade (não só a função): a célula Total mostra o peso ao lado
  await pag.evaluate(() => { location.hash = "#/estoque/posicao"; });
  await pag.waitForSelector('#estoqueTbody tr[data-ins="mock-maminha"]');
  const linha = await pag.textContent('#estoqueTbody tr[data-ins="mock-maminha"]');
  checa(/\(25 kg\)/.test(linha || ""), `${w}: a linha da Posição deveria mostrar "(25 kg)", veio "${(linha || "").replace(/\s+/g, " ").trim()}"`);
  const sw = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!sw, `${w}: rolagem lateral`);
  if (mobile) await pag.screenshot({ path: join(PRINTS, "un-peso-390.png") });
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error(falhas.join("\n")); process.exit(1); }
console.log("un-peso ok");
