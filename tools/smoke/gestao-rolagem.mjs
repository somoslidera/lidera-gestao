// Teste da rolagem da Gestão de projetos (painel Lidera, 03/12/2026), com 40 clientes fictícios (?painel=gestao&clientes=40):
//  - Computador (1280 e 1024 px): na Lista, Etapas, Agenda e Tarefas a PÁGINA não rola; quem rola é a caixa de dados
//    ([data-gp-rol]). Na Lista, o cabeçalho da tabela fica preso no topo da caixa depois de rolar e a paginação mostra
//    25 por página ("1–25 de 40", › leva a "26–40 de 40", 50 por página mostra todos). No kanban, a coluna rola por dentro
//    e o título da etapa continua à vista.
//  - Celular (390 px): a página rola normalmente (sem caixa com altura fixa), sem rolagem lateral, e a paginação aparece.
// Também confere o visual do painel (fundo orbital e cartões de vidro) fora do Início. Prints em prints/gestao-*.png.
//
//   python3 ../preview_build.py && node gestao-rolagem.mjs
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
  await pag.goto(BASE + "/?painel=gestao&clientes=40&certs=0", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício com 40 clientes, na Gestão, sem os certificados fictícios (#420: a faixa de aviso tomaria a altura)
  await pag.waitForTimeout(2800);
  const estado = () => pag.evaluate(() => {
    const scr = document.getElementById("adminScreen"), box = document.querySelector("#gp_res [data-gp-rol]");
    return { pagRola: scr.scrollHeight - scr.clientHeight, sobra: scr.scrollWidth - scr.clientWidth, box: !!box, on: !!box && box.classList.contains("on"),
      boxRola: box ? box.scrollHeight - box.clientHeight : 0, fundo: getComputedStyle(scr, "::after").borderTopWidth, vidro: getComputedStyle(document.querySelector("#adminScreen .card")).backdropFilter };
  });
  const vista = async (v) => { await pag.evaluate((v) => gpSet("view", v), v); await pag.waitForTimeout(500); };

  // Lista
  await vista("tabela");
  const pgN = () => pag.evaluate(() => (document.querySelector("#gp_res .gp-pag-n") || {}).textContent || "");
  checa(/^1–25 de 40/.test(await pgN()), `${rot}: paginação da Lista (${await pgN()})`);
  const linhas = await pag.evaluate(() => document.querySelectorAll("#gp_res .gp-tbl tbody tr, #gp_res .gp-card").length);
  checa(linhas === 25, `${rot}: a 1ª página mostra ${linhas} clientes (esperado 25)`);
  const e1 = await estado();
  checa(e1.fundo === "1px" && /blur/.test(e1.vidro || ""), `${rot}: Gestão sem o visual do painel (fundo ${e1.fundo}, vidro ${e1.vidro})`);
  checa(e1.sobra <= 1, `${rot}: rolagem lateral (${e1.sobra}px)`);
  if (!cel) {
    checa(e1.on && e1.pagRola <= 2 && e1.boxRola > 50, `${rot}: Lista — a página rola ou a tabela não rola por dentro (${JSON.stringify(e1)})`);
    await pag.evaluate(() => { document.querySelector("#gp_res [data-gp-rol]").scrollTop = 600; }); await pag.waitForTimeout(200);
    const th = await pag.evaluate(() => { const b = document.querySelector("#gp_res [data-gp-rol]").getBoundingClientRect(), t = document.querySelector("#gp_res .gp-tbl thead th").getBoundingClientRect(); return Math.round(t.top - b.top); });
    checa(Math.abs(th) <= 1, `${rot}: cabeçalho da tabela não ficou preso no topo da caixa (${th}px)`);
  } else {
    checa(!e1.on, `${rot}: no celular a caixa não deveria ter altura fixa`);
  }
  await pag.screenshot({ path: join(PRINTS, `gestao-lista-${largura}.png`) });
  await pag.click("#gp_res [data-gp-pag-prox]"); await pag.waitForTimeout(400);
  checa(/^26–40 de 40/.test(await pgN()), `${rot}: › não levou à página 2 (${await pgN()})`);
  checa(await pag.evaluate(() => document.querySelector("#gp_res [data-gp-pag-prox]").disabled), `${rot}: › ativo na última página`);
  await pag.selectOption("#gp_res .gp-pag select", "50"); await pag.waitForTimeout(400);
  checa(/^1–40 de 40/.test(await pgN()), `${rot}: 50 por página (${await pgN()})`);
  await pag.selectOption("#gp_res .gp-pag select", "25"); await pag.waitForTimeout(300);

  // Etapas (kanban)
  await vista("kanban");
  const kb = await pag.evaluate(() => { const c = [...document.querySelectorAll("#gp_res .gp-kb-corpo")].sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; if (!c) return null;
    c.scrollTop = 400; const hd = c.parentElement.querySelector(".hd").getBoundingClientRect(), col = c.parentElement.getBoundingClientRect();
    return { rola: c.scrollHeight - c.clientHeight, top: c.scrollTop, hdVisivel: hd.top >= col.top - 1 && hd.bottom <= col.bottom }; });
  const e2 = await estado();
  if (!cel) {
    checa(kb && kb.rola > 50 && kb.top > 0 && kb.hdVisivel, `${rot}: kanban — a coluna não rola por dentro com o título à vista (${JSON.stringify(kb)})`);
    checa(e2.pagRola <= 2, `${rot}: kanban — a página rola (${e2.pagRola}px)`);
  }
  checa(e2.sobra <= 1, `${rot}: kanban com rolagem lateral da página (${e2.sobra}px)`);
  await pag.screenshot({ path: join(PRINTS, `gestao-kanban-${largura}.png`) });

  // Agenda e Tarefas
  for (const v of ["agenda", "tarefas"]) {
    await vista(v);
    const e = await estado();
    checa(e.box && e.sobra <= 1, `${rot}: ${v} sem a caixa de dados ou com rolagem lateral (${JSON.stringify(e)})`);
    if (!cel) checa(e.on && e.pagRola <= 2, `${rot}: ${v} — a página rola (${JSON.stringify(e)})`);
    await pag.screenshot({ path: join(PRINTS, `gestao-${v}-${largura}.png`) });
  }
  await vista("tabela");
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

for (const l of [1280, 1024, 390]) await rodar(l);
await nav.close();
srv.close();
if (falhas.length) { console.error("gestao-rolagem: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`gestao-rolagem: ok (prints em ${PRINTS})`);
