// Parcela sem data no Fluxo de Caixa (#279): não some, não vira paga, e o Fluxo avisa.
//   python3 ../preview_build.py && node fluxo-semdata.mjs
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
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/?semdata=1", { waitUntil: "load" });   // demo: mock + parcela sem data (?semdata=1)
  await pag.waitForTimeout(3000);
  await pag.evaluate(() => { finTab = "fluxo"; go("financeiro"); });
  await pag.waitForTimeout(500);
  const r = await pag.evaluate(() => {
    const l = DB.lancamentos.find((x) => x.id === "prev-sem-data");
    const q = liqDe(l);
    return { n: q.length, pago: q[0] && q[0].pago, semData: q[0] && q[0].semData, aviso: !!document.querySelector("[data-liq-semdata]"), fora: liqEntreDatas("2000-01-01", "2100-01-01").some((x) => x.lanc.id === "prev-sem-data") };
  });
  checa(r.n === 1 && r.pago === false && r.semData === true, `${largura}: parcela sem data deve ficar pendente sem data`);
  checa(r.aviso, `${largura}: Fluxo sem o aviso de parcela sem data`);
  checa(!r.fora, `${largura}: parcela sem data entrou numa faixa de datas`);
  checa(await pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${largura}: rolagem lateral`);
  checa(erros.length === 0, `${largura}: erro de JS ${erros[0]}`);
  if (mob) await pag.screenshot({ path: join(PRINTS, "fluxo-semdata-390.png") });
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU:\n" + falhas.join("\n")); process.exit(1); }
console.log("ok fluxo-semdata");
