// Filtros da Gestão de projetos numa barra lateral (#417), com 40 clientes fictícios (?painel=gestao&clientes=40):
//  - Computador (1280 e 1024 px): os filtros (Situação, Etapa, Reuniões e prazos, Segmento, Grupo, Responsável da tarefa…) ficam numa barra
//    à ESQUERDA da lista, não mais na caixa do topo; escolher um filtro filtra a lista e põe o contador; "Limpar" tira; o X recolhe a barra
//    (a lista ganha largura, a escolha fica no aparelho) e o botão "Filtros" do topo traz de volta; a página não rola (a caixa [data-gp-rol] rola).
//  - Celular (390 px): a barra vira uma folha de baixo aberta pelo botão "Filtros", que mostra o contador de filtros ativos; a lista de opções
//    de um filtro abre como folha por cima; sem rolagem lateral; "Ver N clientes" fecha a folha.
//  - Sem erro de JavaScript. Prints em prints/gestao-filtros-*.png.
//
//   python3 ../preview_build.py && node gestao-filtros.mjs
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
  const cel = largura < 600, rot = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/?painel=gestao&clientes=40&certs=0", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício com 40 clientes, na Gestão, sem os certificados fictícios (#420: a faixa de aviso toma ~9 px e a lista passa do limite de 420 px; mesmo critério do gestao-rolagem)
  await pag.waitForTimeout(2800);
  const espera = (ms = 450) => pag.waitForTimeout(ms);
  const caixa = (sel) => pag.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, vis: cs.visibility !== "hidden" && cs.display !== "none" && r.width > 0 }; }, sel);
  const pagina = () => pag.evaluate(() => { const s = document.getElementById("adminScreen"); return { rola: s.scrollHeight - s.clientHeight, sobra: s.scrollWidth - s.clientWidth, doc: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  const cont = () => pag.evaluate(() => (document.getElementById("gp_cont") || {}).textContent || "");
  const escolhe = async (id, k) => { await pag.click(`#${id} .msel-btn`); await espera(250); await pag.click(k === "" ? `#${id} .msel-it.todos` : `#${id} .msel-it[data-k="${k}"]`); await espera(500); };

  // computador (#438): filtros em chips na barra do topo (#gp_frow), sem barra lateral; celular: folha de baixo (#gp_side)
  const ondeFiltros = cel ? "#gp_side" : "#gp_frow";
  const chaves = await pag.evaluate((s) => [...document.querySelectorAll(s + " .msel")].map((m) => m.id), ondeFiltros);
  checa(chaves.length >= 5 && ["gpf_sit", "gpf_etapa", "gpf_reun", "gpf_seg", "gpf_resp"].every((i) => chaves.includes(i)), `${rot}: filtros esperados em ${ondeFiltros} (${chaves})`);
  checa((await pag.evaluate(() => document.querySelectorAll("#gp_lay .gp-main .gp-seg button").length)) === 6, `${rot}: as 6 visões deviam continuar no topo da lista`);   // 6 desde a visão Números (#52)

  if (!cel) {
    // ---- computador: uma caixa só no topo (visões, busca, ordem, exportar + fileira de filtros), lista com a largura toda
    checa(!(await pag.evaluate(() => !!document.getElementById("gp_side"))), `${rot}: sobrou a barra lateral de filtros`);
    checa(!(await pag.evaluate(() => { const b = document.getElementById("gp_fbtn"); return !!b && b.offsetParent !== null; })), `${rot}: o botão Filtros não devia aparecer no computador (os filtros estão à vista)`);
    const tool = await caixa("#gp_lay .gp-tool"), m = await caixa("#gp_lay .gp-main"), fr = await caixa("#gp_frow");
    checa(tool && m && Math.abs(tool.w - m.w) <= 2, `${rot}: a caixa do topo devia ocupar a largura da lista (${JSON.stringify(tool)} ${JSON.stringify(m)})`);
    if (largura >= 1200) checa(fr && fr.h <= 46, `${rot}: os filtros deviam caber numa fileira (${fr && Math.round(fr.h)}px)`);
    if (largura >= 1200) checa(await pag.evaluate(() => { const bx = document.querySelector("#gp_res [data-gp-rol]"), bt = document.querySelector("#gp_res tbody tr td:last-child button"); if (!bx || !bt) return false; const a = bx.getBoundingClientRect(), b = bt.getBoundingClientRect(); return b.right <= a.right + 1 && bx.scrollWidth - bx.clientWidth <= 1; }), `${rot}: a tabela passa da caixa e esconde os botões da linha`);
    const topo = await pag.evaluate(() => Math.round(document.querySelector("#gp_res [data-gp-rol]").getBoundingClientRect().top));
    if (largura >= 1200) checa(topo <= 420, `${rot}: a lista começa baixo demais (${topo}px do topo)`);
    let p = await pagina();
    checa(p.rola <= 2 && p.sobra <= 1, `${rot}: a página rola (${JSON.stringify(p)})`);
    checa(await pag.evaluate(() => { const b = document.querySelector("#gp_res [data-gp-rol]"); return !!b && b.classList.contains("on"); }), `${rot}: a lista perdeu a caixa que rola`);
    await pag.screenshot({ path: join(PRINTS, `gestao-filtros-${largura}-topo.png`) });

    // escolher um filtro filtra a lista e liga o contador
    await escolhe("gpf_seg", "Pizzaria");
    const g = await pag.evaluate(() => ({ seg: GP.seg, q: (document.querySelector("#gp_frow .gp-frow-t .q") || {}).textContent, limpar: !!document.querySelector("#gp_frow .gp-link") }));
    checa(g.seg === "Pizzaria" && g.q === "1" && g.limpar, `${rot}: filtro Segmento (${JSON.stringify(g)})`);
    const c1 = await cont(); const n1 = +(/^(\d+) de (\d+)/.exec(c1) || [])[1], tot = +(/^(\d+) de (\d+)/.exec(c1) || [])[2];
    checa(n1 > 0 && n1 < tot, `${rot}: o filtro não reduziu a lista (${c1})`);
    await escolhe("gpf_sit", "critico"); await escolhe("gpf_sit", "");   // dois filtros e volta um
    checa(await pag.evaluate(() => GP.sit === "" && GP.seg === "Pizzaria"), `${rot}: "Todas" não limpou só a Situação`);
    checa(/Segmento: ?Pizzaria/.test(await pag.evaluate(() => document.querySelector("#gpf_seg .msel-btn").textContent)), `${rot}: o chip não mostra o filtro escolhido`);
    await pag.screenshot({ path: join(PRINTS, `gestao-filtros-${largura}-filtrado.png`) });

    // "Limpar filtros" na fileira
    await pag.click("#gp_frow .gp-link"); await espera(500);
    checa(await pag.evaluate(() => !GP.seg && !GP.sit && !GP.etapa), `${rot}: Limpar não tirou os filtros`);
    checa(/^40 de 40/.test(await cont()), `${rot}: depois de Limpar a lista não voltou aos 40 (${await cont()})`);
    // a rolagem da Gestão segue valendo (caixa rola, cabeçalho preso)
    const th = await pag.evaluate(() => { const bx = document.querySelector("#gp_res [data-gp-rol]"); bx.scrollTop = 600; const b = bx.getBoundingClientRect(), t = document.querySelector("#gp_res .gp-tbl thead th").getBoundingClientRect(); return Math.round(t.top - b.top); });
    checa(Math.abs(th) <= 1, `${rot}: cabeçalho da tabela não ficou preso (${th}px)`);
    // as outras visões também cabem; na Tarefas a fileira dela entra na caixa do topo (#gp_bar2), sem caixa própria
    for (const v of ["kanban", "agenda", "tarefas", "gantt"]) {
      await pag.evaluate((x) => gpSet("view", x), v); await espera(500);
      p = await pagina(); checa(p.rola <= 2 && p.sobra <= 1, `${rot}: visão ${v} (${JSON.stringify(p)})`);
      const b2 = await caixa("#gp_bar2");
      if (v === "tarefas") { checa(b2 && b2.vis, `${rot}: a fileira da Tarefas devia estar na caixa do topo`); if (largura >= 1200) checa(b2.h <= 46, `${rot}: a fileira da Tarefas devia caber numa linha (${Math.round(b2.h)}px)`); checa(!(await pag.evaluate(() => !!document.querySelector("#gp_res > .card .gp-bar"))), `${rot}: a Tarefas ainda tem a caixa própria de controles`); }
      else checa(!b2 || !b2.vis, `${rot}: visão ${v} mostrou a fileira da Tarefas`);
    }
    await pag.evaluate(() => gpSet("view", "tabela"));
  } else {
    // ---- celular: folha de baixo aberta pelo botão Filtros
    const b0 = await caixa("#gp_fbtn"), s0 = await caixa("#gp_side");
    checa(b0 && b0.vis, `${rot}: botão Filtros não aparece`);
    checa(s0 === null || !s0.vis, `${rot}: a folha de filtros devia começar fechada (${JSON.stringify(s0)})`);
    let p = await pagina(); checa(p.sobra <= 1 && p.doc <= 1, `${rot}: rolagem lateral (${JSON.stringify(p)})`);
    await pag.screenshot({ path: join(PRINTS, `gestao-filtros-${largura}-lista.png`) });
    await pag.click("#gp_fbtn"); await espera(600);
    const s1 = await caixa("#gp_side");
    checa(s1 && s1.vis && Math.abs(s1.b - 844) <= 2 && s1.w >= 388, `${rot}: a folha não abriu colada embaixo (${JSON.stringify(s1)})`);
    await pag.screenshot({ path: join(PRINTS, `gestao-filtros-${largura}-folha.png`) });
    await escolhe("gpf_seg", "Pizzaria");
    checa(await pag.evaluate(() => GP.seg === "Pizzaria"), `${rot}: filtro escolhido na folha`);
    checa((await pag.evaluate(() => (document.querySelector("#gp_fbtn .q") || {}).textContent)) === "1", `${rot}: contador do botão Filtros`);
    checa(await caixa("#gp_side").then((x) => x && x.vis), `${rot}: a folha fechou ao escolher um filtro (devia ficar aberta)`);
    const ver = await pag.evaluate(() => (document.getElementById("gp_ver") || {}).textContent);
    checa(/^Ver \d+ clientes?$/.test(ver || ""), `${rot}: botão "Ver N clientes" (${ver})`);
    await pag.screenshot({ path: join(PRINTS, `gestao-filtros-${largura}-folha-filtrado.png`) });
    p = await pagina(); checa(p.sobra <= 1 && p.doc <= 1, `${rot}: rolagem lateral com a folha (${JSON.stringify(p)})`);
    await pag.click("#gp_ver"); await espera(500);
    const s2 = await caixa("#gp_side"); checa(s2 === null || !s2.vis, `${rot}: "Ver" não fechou a folha`);
    checa(/^\d+ de 40/.test(await cont()) && !/^40 de 40/.test(await cont()), `${rot}: a lista não ficou filtrada (${await cont()})`);
    await pag.screenshot({ path: join(PRINTS, `gestao-filtros-${largura}-filtrado.png`) });
    p = await pagina(); checa(p.sobra <= 1 && p.doc <= 1, `${rot}: rolagem lateral depois de filtrar (${JSON.stringify(p)})`);
  }
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

for (const l of [1280, 1024, 390]) await rodar(l);
await nav.close();
srv.close();
if (falhas.length) { console.error("gestao-filtros: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`gestao-filtros: ok (prints em ${PRINTS})`);
