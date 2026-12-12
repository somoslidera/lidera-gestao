// Estoque → Posição: card "CMV real" do último período fechado (#180). Mesmo número do cálculo único (cmvRealDetalhe), clique abre o Controle de CMV.
// Contagens fictícias no mês passado (inicial no dia 1, final no último dia), em 1280 e 390 px.
//   python3 tools/preview_build.py && node tools/smoke/pos-cmv-real.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml" };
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
const checa = (c, m) => { if (!c) falhas.push(m); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

for (const [L, opt] of [["1280", { viewport: { width: 1280, height: 800 } }], ["390", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const ctx = await nav.newContext(opt);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  const r = await pag.evaluate(() => {
    const h = hojeISO(); let a = +h.slice(0, 4), m = +h.slice(5, 7) - 1; if (m < 1) { m = 12; a--; }
    const ym = a + "-" + String(m).padStart(2, "0"), ini = ym + "-01", fim = cmvUltimoDiaMes(ym);
    const ids = Object.values(DB.insumos).filter((i) => ehInsumoCMV(i)).slice(0, 2).map((i) => i.id);
    DB.contagens = []; DB.cmvRegistros = [];
    const it = (id, v) => ({ insumoId: id, teorico: v, contado: v, dif: 0, valorDif: 0, valorCont: v * 10 });
    const c = (data, itens) => DB.contagens.push({ id: "t" + DB.contagens.length, data, arm: EST_ARM_PRINCIPAL, itens, naoContados: [], em: data + "T09:00", por: "Colaborador 1" });
    c(ini, [it(ids[0], 10), it(ids[1], 5)]);
    c(fim, [it(ids[0], 8), it(ids[1], 4)]);
    estoqueTab = "contagem"; go("estoque"); viewEstoque();
    const el = document.querySelector("[data-pos-cmv-real]");
    const R = { de: ini, ate: fim };
    const u = cmvRealUltimoFechado();
    return { achou: !!el, txt: el ? el.textContent : "", attr: el ? el.getAttribute("data-pos-cmv-real") : null,
      pct: cmvRealPeriodo(R), ym: u && u.ym, linha: dashCmvRealLinha(cmvRealDetalhe(R)).replace(/<[^>]+>/g, ""),
      lat: document.documentElement.scrollWidth > document.documentElement.clientWidth, ini, fim, ym0: ym };
  });
  checa(r.achou, `${L}: o card "CMV real" não apareceu na Posição`);
  if (r.achou) {
    checa(r.pct != null && r.attr === r.pct.toFixed(2), `${L}: Posição ${r.attr} ≠ cálculo único ${r.pct}`);
    checa(r.ym === r.ym0, `${L}: período do card ${r.ym}, esperado ${r.ym0}`);
    checa(r.txt.includes(r.ini.slice(8, 10) + "/" + r.ini.slice(5, 7)) && /contagens/.test(r.txt), `${L}: o card não diz as datas das contagens: ${r.txt}`);
    checa(r.linha.includes(r.ini.slice(8, 10) + "/" + r.ini.slice(5, 7)), `${L}: Dashboard não bate com as datas: ${r.linha}`);
  }
  checa(!r.lat, `${L}: rolagem lateral na Posição`);
  await pag.screenshot({ path: join(PRINTS, `pos-cmv-real-${L}.png`) });
  if (r.achou) {
    await pag.click("[data-pos-cmv-real]");
    await pag.waitForTimeout(300);
    const rota = await pag.evaluate(() => current);
    checa(rota === "cmv", `${L}: o clique no card abriu "${rota}", esperado cmv`);
  }
  // sem contagem de fechamento: o card some (não estima)
  const sem = await pag.evaluate(() => { DB.contagens = DB.contagens.filter((c) => c.data.endsWith("-01")); estoqueTab = "contagem"; go("estoque"); viewEstoque(); return !document.querySelector("[data-pos-cmv-real]"); });
  checa(sem, `${L}: sem contagem de fechamento o card não deveria aparecer`);
  checa(!erros.length, `${L} erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("pos-cmv-real: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("pos-cmv-real: ok (card CMV real na Posição bate com o cálculo único, abre o Controle de CMV, 1280 e 390 px)");
