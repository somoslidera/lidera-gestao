// #407: parcial lançada no dia 1 DEPOIS de "Fechar mês anterior": a lista da Contagem física e o CMV real contam do mesmo jeito.
// A parcial antiga (fecha o mês anterior) e a nova (vale o mês atual) aparecem em linhas separadas, com aviso na nova;
// ao escolher "mês anterior" na nova, viram uma linha só e o total bate com o CMV real. Roda contra o _site/ (sem banco), em 1280 e 390 px.
//   python3 tools/preview_build.py && node tools/smoke/contagem-fecha-parcial.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio } from "./_relogio.mjs";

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
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: restaurante fictício completo (preview_mock.js)
  await pag.waitForTimeout(2500);
  // cenário: dia 1 do mês atual, parcial A já fechando o mês anterior, parcial B lançada depois (sem fechaMes)
  const ids = await pag.evaluate(() => {
    DB.contagens = [];
    const ym = hojeISO().slice(0, 7), dia = ym + "-01", ant = (() => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 2, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); })();
    const ins = Object.values(DB.insumos).filter((i) => estEstocavel(i)).slice(0, 2);
    const mk = (i, h, v, fm) => { const c = { id: uid(), data: dia, arm: EST_ARM_PRINCIPAL, itens: [{ insumoId: ins[i].id, teorico: 1, contado: 1, dif: 0, valorDif: 0, valorCont: v }], totalDif: 0, por: "Colab", em: dia + "T" + h + ":00:00.000Z" }; if (fm) c.fechaMes = fm; return c; };
    const a = mk(0, "10", 100, ant), b = mk(1, "11", 50, "");
    DB.contagens.push(a, b);
    estoqueTab = "contar"; go("estoque");
    return { a: a.id, b: b.id, ant, dia };
  });
  await pag.waitForTimeout(400);
  const antes = await pag.evaluate(() => ({ linhas: document.querySelectorAll("[data-cont-grupo]").length, irma: document.querySelectorAll("[data-cont-irma]").length,
    lista: estContGrupos(estContagens()).map((g) => g.ps.map((p) => p.id).sort().join("+")).sort(), cmv: cmvContagemDias().map((d) => d.ids.slice().sort().join("+")).sort() }));
  checa(antes.linhas === 2, `${L}: esperava 2 linhas (parcial que fecha o mês anterior e a nova), veio ${antes.linhas}`);
  checa(antes.irma === 1, `${L}: sem o aviso na parcial nova`);
  checa(JSON.stringify(antes.lista) === JSON.stringify(antes.cmv), `${L}: lista ${antes.lista} ≠ CMV real ${antes.cmv}`);
  if (largura < 600) checa(await pag.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, `${L}: rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, `contagem-fecha-parcial-${largura}.png`) });
  // escolher "mês anterior" na parcial nova: as duas viram uma linha
  await pag.evaluate((id) => { cmvFechaMesPerguntar(id); }, ids.b);
  await pag.waitForTimeout(200);
  await pag.evaluate((m) => { const r = document.querySelector(`[data-fecha-mes] input[value="${m}"]`); r.checked = true; }, ids.ant);
  await pag.evaluate((id) => { cmvFechaMesAplicar(id); }, ids.b);
  await pag.waitForTimeout(300);
  const depois = await pag.evaluate(() => ({ linhas: document.querySelectorAll("[data-cont-grupo]").length, irma: document.querySelectorAll("[data-cont-irma]").length,
    lista: estContGrupos(estContagens()).map((g) => g.ps.length + ":" + g.c.itens.length), cmv: cmvContagemDias().map((d) => d.parciais + ":" + d.nContados) }));
  checa(depois.linhas === 1, `${L}: depois de escolher o mês anterior esperava 1 linha, veio ${depois.linhas}`);
  checa(depois.irma === 0, `${L}: o aviso devia sumir`);
  checa(JSON.stringify(depois.lista) === JSON.stringify(depois.cmv) && depois.lista[0] === "2:2", `${L}: lista ${depois.lista} ≠ CMV real ${depois.cmv}`);
  checa(erros.length === 0, `${L}: erro de página: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK contagem-fecha-parcial");
