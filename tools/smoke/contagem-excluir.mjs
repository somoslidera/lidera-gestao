// #184: a lista da Contagem física tem o botão "Excluir contagem" (lixeira), com confirmação do Flow,
// que desfaz os ajustes de saldo, tira a contagem da lista e registra quem excluiu e quando.
// Sem a permissão de contagem, o botão não aparece. Roda contra o _site/ (sem banco), em 1280 e 390 px.
//   python3 tools/preview_build.py && node tools/smoke/contagem-excluir.mjs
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
const checa = (c, m) => { if (!c) falhas.push(m); return c; };

for (const largura of [1280, 390]) {
  const L = `${largura}px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: restaurante fictício completo (preview_mock.js)
  await pag.waitForTimeout(2500);
  await pag.evaluate(() => { estoqueTab = "contar"; go("estoque"); });
  await pag.waitForTimeout(500);
  const antes = await pag.evaluate(() => estContagens().length);
  checa(antes >= 1, `${L}: a demo não tem contagem`);
  const nBtn = await pag.locator("[data-cont-del]").count();
  checa(nBtn === antes, `${L}: ${nBtn} lixeiras para ${antes} contagens`);
  if (largura < 600) checa(await pag.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, `${L}: rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, `contagem-excluir-${largura}.png`) });
  const alvo = await pag.locator("[data-cont-del]").first().evaluate((b) => b.getAttribute("onclick").match(/'([^']+)'/)[1]);
  const movs = await pag.evaluate((id) => estMovs().filter((m) => m.refId === id).length, alvo);
  await pag.locator("[data-cont-del]").first().click();
  await pag.waitForTimeout(200);
  checa(await pag.locator("#uxConfirm").count() === 1, `${L}: sem confirmação`);
  await pag.locator("#uxConfirm [data-a='1']").click();
  await pag.waitForTimeout(400);
  const r = await pag.evaluate((id) => ({ n: estContagens().length, ainda: estMovs().filter((m) => m.refId === id).length, log: (DB.contagensApagadas || [])[0] }), alvo);
  checa(r.n === antes - 1, `${L}: a contagem não saiu da lista`);
  checa(r.ainda === 0, `${L}: sobraram ${r.ainda} de ${movs} ajustes no livro`);
  checa(r.log && r.log.id === alvo && r.log.apagadoPor && r.log.apagadoEm, `${L}: sem registro de quem excluiu`);
  // sem permissão de contagem: sem lixeira
  await pag.evaluate(() => { window.pode = (k) => k !== "contagem"; estoqueTab = "contar"; go("estoque"); });
  await pag.waitForTimeout(400);
  checa(await pag.locator("[data-cont-del]").count() === 0, `${L}: lixeira aparece sem permissão`);
  checa(erros.length === 0, `${L}: erros de página ${erros.join("|")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU:\n" + falhas.join("\n")); process.exit(1); }
console.log("contagem-excluir: ok");
