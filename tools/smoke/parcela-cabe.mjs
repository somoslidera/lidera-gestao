// Parcelamento (#321): a linha da parcela cabe na janela, com o X de excluir visível e sem rolagem lateral.
// Abre as parcelas da compra fictícia mock-sd-1 (2 parcelas). 1280 e 390 px. Print em prints/parcela-cabe-390.png.
//   python3 ../preview_build.py && node parcela-cabe.mjs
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
const checa = (c, m) => { if (!c) falhas.push(m); };

for (const largura of [1280, 390]) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);
  await pag.evaluate(() => { editLancamento("mock-sd-1"); document.querySelector(".el-semdata-aviso .sd-informar").click(); });
  await pag.waitForTimeout(400);
  const r = await pag.evaluate(() => {
    const body = document.querySelector("#modalRoot .modal-body");
    const m = body.getBoundingClientRect();
    const xs = [...document.querySelectorAll('#modalRoot .pc-row button[title="Remover parcela"]')].map((b) => { const q = b.getBoundingClientRect(); return { n: 1, esq: q.left >= m.left - 0.5, dir: q.right <= m.right + 0.5 }; });
    return { xs, rolaLado: body.scrollWidth > body.clientWidth + 1, doc: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  checa(r.xs.length === 2, `${largura}: esperava 2 parcelas, vieram ${r.xs.length}`);
  checa(r.xs.every((x) => x.esq && x.dir), `${largura}: X de excluir fora da janela ${JSON.stringify(r.xs)}`);
  checa(!r.rolaLado, `${largura}: corpo da janela rola de lado`);
  checa(!r.doc, `${largura}: página com rolagem lateral`);
  checa(erros.length === 0, `${largura}: erro de JS ${erros[0]}`);
  checa(banco.length === 0, `${largura}: chamou o banco`);
  if (mob) await pag.screenshot({ path: join(PRINTS, "parcela-cabe-390.png") });
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n" + falhas.join("\n")); process.exit(1); }
console.log("parcela-cabe: ok");
