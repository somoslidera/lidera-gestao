// #180: a lista da Contagem física mostra UMA linha por dia e armazém (parciais somadas, mesma regra do CMV real),
// com as parciais ao abrir (editar/excluir cada uma), aviso de item repetido e atalho para fechar o mês anterior. Roda contra o _site/ (sem banco), em 1280 e 390 px.
//   python3 tools/preview_build.py && node tools/smoke/contagem-consolida.mjs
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
  const info = await pag.evaluate(() => {
    const gs = estContGrupos(estContagens());
    const g = gs.find((x) => x.ps.length > 1);
    if (!g) return null;
    const dia = cmvContagemDias().find((d) => d.data === g.c.data);
    return { n: g.ps.length, chave: g.chave, itens: g.c.itens.length, nDup: g.nDup, linhas: gs.length, total: estContagens().length,
      cmvItens: dia ? dia.nContados : -1, cmvParciais: dia ? dia.parciais : -1 };
  });
  checa(!!info, `${L}: a demo não tem parciais no mesmo dia`);
  if (info) {
    checa(info.n === 3, `${L}: esperava 3 parciais, veio ${info.n}`);
    checa(info.linhas < info.total, `${L}: a lista não consolidou (${info.linhas} linhas, ${info.total} contagens)`);
    checa(info.nDup >= 1, `${L}: item repetido não foi detectado`);
    checa(info.cmvItens === info.itens, `${L}: lista (${info.itens} itens) e CMV real (${info.cmvItens}) não batem`);
    checa(info.cmvParciais === info.n, `${L}: CMV real vê ${info.cmvParciais} parciais`);
    const sel = `[data-cont-parcial="${info.chave}"]`;
    checa(await pag.locator(`${sel}:visible`).count() === 0, `${L}: parciais já abertas`);
    await pag.locator(`[data-cont-abre="${info.chave}"]`).click();
    checa(await pag.locator(`${sel}:visible`).count() === info.n + 1, `${L}: ao abrir esperava ${info.n} parciais + aviso`);
    checa(await pag.locator("[data-cont-dup]:visible").count() === 1, `${L}: sem aviso de item repetido`);
    if (largura < 600) checa(await pag.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, `${L}: rolagem lateral`);
    await pag.screenshot({ path: join(PRINTS, `contagem-consolida-${largura}.png`) });
    // editar uma parcial abre os detalhes dela
    await pag.locator(`${sel} button[title="Ver e editar esta parcial"]`).first().click();
    await pag.waitForTimeout(200);
    checa(await pag.locator(".modal-body table").count() >= 1, `${L}: a parcial não abriu`);
    await pag.evaluate(() => closeModal());
    // excluir só uma parcial: a linha continua, com 2
    await pag.locator(`${sel} [data-cont-del]`).first().click();
    await pag.waitForTimeout(200);
    await pag.locator("#uxConfirm [data-a='1']").click();
    await pag.waitForTimeout(400);
    const dep = await pag.evaluate((k) => { const g = estContGrupos(estContagens()).find((x) => x.chave === k); return g ? g.ps.length : 0; }, info.chave);
    checa(dep === 2, `${L}: depois de excluir uma parcial restaram ${dep}`);
    // fechar o mês anterior: contagem do dia 1 passa a valer no último dia do mês anterior, todas as parciais juntas
    const fm = await pag.evaluate(() => {
      const ym = hojeISO().slice(0, 7) + "-01", arm = EST_ARM_PRINCIPAL, ins = Object.values(DB.insumos).find((i) => estEstocavel(i));
      const mk = (h) => ({ id: uid(), data: ym, arm, itens: [{ insumoId: ins.id, teorico: 1, contado: 1, dif: 0, valorDif: 0, valorCont: 10 }], totalDif: 0, por: "Colab", em: ym + "T" + h + ":00:00.000Z" });
      const a = mk("10"), b = mk("11"); estContagens().push(a, b);
      estoqueTab = "contar"; go("estoque");
      return a.id;
    });
    await pag.waitForTimeout(300);
    const mes = await pag.evaluate(() => hojeISO().slice(0, 7));
    checa(await pag.locator("[data-cont-fecha]").count() >= 1, `${L}: sem o atalho "Fechar mês anterior"`);
    await pag.evaluate((id) => { cmvFechaMesPerguntar(id); }, fm);
    await pag.waitForTimeout(200);
    await pag.evaluate((id) => { const r = document.querySelector("[data-fecha-mes] input:checked"); if (r) cmvFechaMesAplicar(id); }, fm);
    await pag.waitForTimeout(200);
    const fx = await pag.evaluate((m) => estContagens().filter((c) => c.data === m + "-01" && c.fechaMes).length, mes);
    checa(fx === 2, `${L}: o fechamento não valeu para as duas parciais do dia (${fx})`);
  }
  checa(erros.length === 0, `${L}: erro de página: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK contagem-consolida");
