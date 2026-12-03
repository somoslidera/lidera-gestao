// #181: grupo e subcategoria sempre combinam. Editar um lançamento trocando o grupo (com a sub do grupo antigo ainda no campo)
// não pode gravar a sub de outro grupo. Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node subgrupo.mjs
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

function checa(cond, msg) { if (!cond) falhas.push(msg); }

async function rodar(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.evaluate(() => {
    go("financeiro");
    const gs = Object.keys(DB.categorias).filter((x) => x !== "CMV" && grupoTipo(x) !== "receita" && (DB.categorias[x].subs || []).length);
    window._gA = gs[0]; window._gB = gs[1]; window._sA = DB.categorias[gs[0]].subs[0];
    DB.lancamentos = (DB.lancamentos || []).filter((l) => l.id !== "t181");
    DB.lancamentos.push({ id: "t181", data: "2026-11-02", grupo: window._gA, sub: window._sA, descricao: "Teste 181", valor: 50, forma: "Boleto" });
  });
  // editar: troca o grupo e deixa a sub antiga nos campos escondidos
  await pag.evaluate(() => editLancamento("t181"));
  await pag.waitForTimeout(400);
  await pag.evaluate(() => { document.querySelector("#el_grupo").value = window._gB; });
  await pag.locator(".modal-foot .btn-primary").last().click();
  await pag.waitForTimeout(500);
  const r = await pag.evaluate(() => { const l = DB.lancamentos.find((x) => x.id === "t181"); return { g: l.grupo, s: l.sub, okB: window._gB, sA: window._sA, ok: !l.sub || DB.categorias[l.grupo].subs.includes(l.sub) }; });
  checa(r.g === r.okB, `${largura}: grupo nao trocou (${r.g})`);
  checa(r.ok, `${largura}: gravou sub "${r.s}" que nao pertence ao grupo "${r.g}"`);
  checa(await pag.evaluate(() => subDoGrupo(window._gB, window._sA) === ""), `${largura}: subDoGrupo aceitou sub de outro grupo`);
  checa(await pag.evaluate(() => subDoGrupo(window._gA, window._sA) === window._sA), `${largura}: subDoGrupo recusou sub valida`);
  await pag.screenshot({ path: join(PRINTS, "subgrupo-390.png") });
  checa(erros.length === 0, `${largura}: erro JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${largura}: chamou o banco`);
  await ctx.close();
}
await rodar(1280);
await rodar(390);
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("subgrupo OK");
