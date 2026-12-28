// #187: Estoque & Compras → Movimentações mostra quem lançou (coluna "Por") e filtra por pessoa.
// Lança um ajuste como membro da equipe pelo modal de movimentação e confere a coluna; o filtro por pessoa mostra só as
// dela; movimentos antigos sem autor aparecem como "—" e têm opção própria no filtro; desfazer registra quem desfez e quando
// (tabela "Desfeitas no mês"). Roda contra o _site/ (sem banco), em 1280 e 390 px.
//   python3 tools/preview_build.py && node tools/smoke/mov-autor.mjs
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
  pag.on("dialog", (d) => d.accept());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: restaurante fictício completo (preview_mock.js)
  await pag.waitForTimeout(2500);
  const abrir = () => pag.evaluate(() => { estoqueTab = "mov"; go("estoque"); });
  await abrir();
  await pag.waitForTimeout(400);
  const ths = await pag.locator("#view table").first().locator("thead th").allTextContents();
  checa(ths.map((t) => t.trim()).includes("Por"), `${L}: sem a coluna "Por" (${ths.join("|")})`);
  checa(await pag.locator("[data-mov-por]").count() === 1, `${L}: sem o filtro por pessoa`);

  // ajuste lançado por um membro da equipe, pelo modal
  const alvo = await pag.evaluate(() => {
    MEMBRO_NOME = "Colaborador 7";
    const ins = Object.values(DB.insumos).find((i) => estEstocavel(i) && i.tipo !== "preparado" && (+i.estoqueAtual || 0) > 0);
    estMovDraft = null; estMovModal("ajuste", ins.id); if (estMultiArm()) estMovUsarArm(EST_ARM_PRINCIPAL);
    const atual = estMultiArm() ? estSaldoArm(ins, estMovDraft.arm || EST_ARM_PRINCIPAL) : (+ins.estoqueAtual || 0);
    estMovBulkSet(ins.id, String(Math.round(atual) + 3));
    return { id: ins.id, nome: ins.nome, n: estMovs().length };
  });
  await pag.locator('#modalRoot button[onclick^="estMovSalvar"]').first().click();
  await pag.waitForTimeout(400);
  const novo = await pag.evaluate((n) => estMovs().slice(n), alvo.n);
  checa(novo.length === 1 && novo[0].por === "Colaborador 7", `${L}: o ajuste não gravou o autor (${JSON.stringify(novo.map((m) => m.por))})`);
  await abrir();
  await pag.waitForTimeout(300);
  const linha = pag.locator(`#view tr:has(button[onclick*="${novo[0] && novo[0].id}"])`).first();
  checa((await linha.locator("[data-mov-por-cel]").innerText()).trim() === "Colaborador 7", `${L}: a linha do ajuste não mostra "Colaborador 7"`);
  if (largura < 600) checa(await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, `${L}: rolagem lateral`);
  if (largura < 600) {
    checa((await linha.locator("[data-mov-por-mob]").innerText()).trim() === "por Colaborador 7", `${L}: no celular o autor não aparece embaixo do produto`);
    await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; document.querySelectorAll(".toast,#toast").forEach((t) => t.remove()); });
    await linha.scrollIntoViewIfNeeded();
    await pag.evaluate(() => scrollBy(0, 120));
    await pag.waitForTimeout(200);
    await pag.screenshot({ path: join(PRINTS, "mov-autor-390.png") });
  } else checa(!(await linha.locator("[data-mov-por-mob]").isVisible()), `${L}: a linha extra do celular aparece no computador`);

  // filtro por pessoa (no celular os filtros ficam atrás do botão "Filtros" da barra: #306, filtros-presos.mjs)
  const abreFiltros = async () => { await pag.waitForTimeout(150); /* o botão nasce no quadro seguinte ao redesenho da tela */ const f = pag.locator("#view .bfx-bt[aria-expanded=false]"); if (await f.count()) { await f.first().click(); await pag.waitForTimeout(250); } };
  await abreFiltros();
  await pag.locator("[data-mov-por]").selectOption("Colaborador 7");
  await pag.waitForTimeout(300);
  const cel = (await pag.locator("[data-mov-por-cel]").allInnerTexts()).map((t) => t.trim());
  checa(cel.length >= 1 && cel.every((t) => t === "Colaborador 7"), `${L}: o filtro mostra outras pessoas (${[...new Set(cel)].join("|")})`);
  await pag.locator("[data-mov-por]").selectOption("Sócio 1");
  await pag.waitForTimeout(300);
  const cel2 = (await pag.locator("[data-mov-por-cel]").allInnerTexts()).map((t) => t.trim());
  checa(cel2.length >= 1 && cel2.every((t) => t === "Sócio 1"), `${L}: filtro "Sócio 1" errado (${[...new Set(cel2)].join("|")})`);

  // movimentos antigos, sem autor: "—" e opção no filtro
  const ymVelho = await pag.evaluate(() => { const m = estMovs().find((x) => !x.por); return m ? ymOf(m.data) : ""; });
  checa(!!ymVelho, `${L}: a demo não tem movimento sem autor`);
  await pag.evaluate((ym) => { estMovF.ym = ym; estMovF.por = ""; estoqueTab = "mov"; go("estoque"); }, ymVelho);
  await pag.waitForTimeout(300);
  await pag.locator("[data-mov-por]").selectOption("-");
  await pag.waitForTimeout(300);
  const cel3 = (await pag.locator("[data-mov-por-cel]").allInnerTexts()).map((t) => t.trim());
  checa(cel3.length >= 1 && cel3.every((t) => t === "—"), `${L}: "sem autor" errado (${[...new Set(cel3)].join("|")})`);

  // desfazer: quem desfez e quando
  await pag.evaluate(() => { MEMBRO_NOME = ""; estMovF.ym = ""; estMovF.por = "Colaborador 7"; estoqueTab = "mov"; go("estoque"); });
  await pag.waitForTimeout(300);
  await pag.locator(`#view tr button.del[onclick*="${novo[0] && novo[0].id}"]`).first().click();
  await pag.waitForTimeout(400);
  const desf = await pag.evaluate((id) => (DB.estoqueMovDesfeitos || []).find((m) => m.id === id), novo[0] && novo[0].id);
  checa(desf && desf.por === "Colaborador 7" && desf.desfeitoPor === "Sócio 1" && desf.desfeitoEm, `${L}: desfazer não registrou quem desfez (${JSON.stringify(desf)})`);
  await abrir();
  await pag.waitForTimeout(300);
  const tDesf = await pag.locator("[data-mov-desfeitos]").innerText().catch(() => "");
  checa(tDesf.includes("Colaborador 7") && tDesf.includes("Sócio 1") && tDesf.includes(alvo.nome), `${L}: "Desfeitas no mês" não mostra o ajuste desfeito`);
  if (largura < 600) checa(await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, `${L}: rolagem lateral com desfeitas`);
  checa(erros.length === 0, `${L}: erros de página ${erros.join("|")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU:\n" + falhas.join("\n")); process.exit(1); }
console.log("mov-autor: ok");
