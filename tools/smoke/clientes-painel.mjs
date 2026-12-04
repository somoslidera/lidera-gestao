// Teste da página de Clientes do painel Lidera (04/12/2026), com 40 clientes fictícios (?painel=clientes&clientes=40):
//  - sem a lista lateral antiga: título, subabas (Carteira, Arquivados, Demonstrações, Novos cadastros), indicadores da
//    carteira, filtros e a lista; 7 indicadores, e os que filtram ou ordenam mudam a lista (CMV acima do alvo, Dados para revisar,
//    Faturamento ordena do maior para o menor);
//  - Lista paginada (25 por página) com cabeçalho que ordena; busca pelo nome do dono; filtros com chips e "Limpar filtros";
//  - Grade (cartões) e, no celular (390 px), sempre cartões, sem rolagem lateral;
//  - "Abrir app" em cada linha e cartão abre o app sem abrir a ficha; clicar na linha abre a ficha na largura toda, com
//    "Abrir app" no topo, e Voltar volta à lista; Novos cadastros lista as contas esperando vínculo.
//
//   python3 ../preview_build.py && node clientes-painel.mjs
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
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, ...(cel ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/?painel=clientes&clientes=40", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício com 40 clientes, em Clientes
  await pag.waitForTimeout(2800);
  const itens = () => pag.evaluate(() => [...document.querySelectorAll("#cli_res [data-cli-id]")].map((e) => e.dataset.cliId));
  const sobra = () => pag.evaluate(() => { const s = document.getElementById("adminScreen"); return Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, s.scrollWidth - s.clientWidth); });

  const p0 = await pag.evaluate(() => ({ lateral: getComputedStyle(document.getElementById("admin_side")).display, kpis: document.querySelectorAll("#cli_ind [data-cli-kpi]").length,
    abas: [...document.querySelectorAll("#admin_modo .cli-abas [data-aba]")].map((b) => b.dataset.aba).join(","), tabela: !!document.querySelector("#cli_res table.cli-tbl"),
    cartoes: document.querySelectorAll("#cli_res .cli-cartao").length, pag: (document.querySelector("#cli_res .gp-pag-n") || {}).textContent || "" }));
  checa(p0.lateral === "none", `${rot}: a lista lateral antiga continua à vista`);
  checa(p0.kpis === 7, `${rot}: ${p0.kpis} indicadores da carteira (esperado 7)`);
  checa(p0.abas === "ativos,arquivados,demo,novos", `${rot}: subabas de Clientes (${p0.abas})`);
  checa(/^1–25 de 40/.test(p0.pag), `${rot}: paginação da carteira (${p0.pag})`);
  checa(cel ? (!p0.tabela && p0.cartoes === 25) : (p0.tabela && (await itens()).length === 25), `${rot}: ${cel ? "no celular a lista deveria vir em cartões" : "a Lista deveria ser uma tabela com 25 linhas"} (${JSON.stringify(p0)})`);
  checa(await sobra() <= 1, `${rot}: rolagem lateral na página de Clientes (${await sobra()}px)`);
  await pag.screenshot({ path: join(PRINTS, `clientes-${largura}.png`) });

  // indicador do CMV: "acima" filtra; todos os itens ficam acima do alvo, com o chip e o "Limpar filtros"
  const nAcima = await pag.evaluate(() => +((document.querySelector('[data-cli-cmv="acima"]') || {}).textContent || "0").trim().split(" ")[0]);
  await pag.click('[data-cli-cmv="acima"]'); await pag.waitForTimeout(300);
  const f1 = await pag.evaluate(() => ({ n: document.querySelectorAll("#cli_res [data-cli-id]").length, chip: !!document.querySelector('#cli_chips [data-cli-chip="cmv"]'),
    todos: [...document.querySelectorAll("#cli_res [data-cli-id]")].every((e) => { const o = ADMIN_ORGS.find((x) => x.id === e.dataset.cliId); return cliFaixaCmv(cliK(o)) === "acima"; }) }));
  checa(nAcima > 0 && f1.n === Math.min(25, nAcima) && f1.todos && f1.chip, `${rot}: CMV acima do alvo (${nAcima} no indicador, ${JSON.stringify(f1)})`);
  await pag.click("#cli_chips [data-cli-limpar]"); await pag.waitForTimeout(300);
  checa((await itens()).length === 25 && !(await pag.locator("#cli_chips [data-cli-chip]").count()), `${rot}: "Limpar filtros" não voltou à carteira inteira`);

  // busca pelo nome do dono
  await pag.fill("#cli_q", "Sócio 12"); await pag.waitForTimeout(300);
  const b = await pag.evaluate(() => [...document.querySelectorAll("#cli_res [data-cli-id]")].map((e) => ADMIN_ORGS.find((x) => x.id === e.dataset.cliId).responsavel));
  checa(b.length === 1 && b[0] === "Sócio 12", `${rot}: busca pelo dono "Sócio 12" (${JSON.stringify(b)})`);
  checa(await pag.evaluate(() => document.activeElement && document.activeElement.id === "cli_q"), `${rot}: a busca perdeu o foco ao digitar`);
  await pag.fill("#cli_q", ""); await pag.waitForTimeout(300);

  // Faturamento (indicador) ordena do maior para o menor
  await pag.click('#cli_ind [data-cli-kpi="fat"]'); await pag.waitForTimeout(300);
  const fats = await pag.evaluate(() => [...document.querySelectorAll("#cli_res [data-cli-id]")].map((e) => cliK(ADMIN_ORGS.find((x) => x.id === e.dataset.cliId)).fat));
  checa(fats.length > 2 && fats.every((v, k) => k === 0 || fats[k - 1] >= v), `${rot}: o indicador Faturamento não ordenou do maior para o menor`);
  if (!cel) {
    await pag.click('#cli_res [data-cli-ord="nome"]'); await pag.waitForTimeout(250);
    const nomes = await pag.evaluate(() => [...document.querySelectorAll("#cli_res .cli-nome .nm")].map((e) => e.textContent));
    checa(nomes.length > 2 && nomes.every((v, k) => k === 0 || nomes[k - 1].localeCompare(v, "pt", { sensitivity: "base" }) <= 0), `${rot}: o cabeçalho Restaurante não ordenou pelo nome`);
    await pag.click('[data-cli-view="grade"]'); await pag.waitForTimeout(300);
    checa(await pag.evaluate(() => document.querySelectorAll("#cli_res .cli-cartao").length === 25 && !document.querySelector("#cli_res table")), `${rot}: a visão Grade não mostrou os cartões`);
    checa(await sobra() <= 1, `${rot}: rolagem lateral na Grade`);
    await pag.screenshot({ path: join(PRINTS, `clientes-grade-${largura}.png`) });
    await pag.click('[data-cli-view="lista"]'); await pag.waitForTimeout(300);
  }

  // "Abrir app" na linha/cartão: abre o app sem abrir a ficha
  await pag.evaluate(() => { window.__abriu = null; window.abrirCliente = (id) => { window.__abriu = id; }; });
  const primeiro = (await itens())[0];
  await pag.locator(`#cli_res [data-cli-app="${primeiro}"]`).click(); await pag.waitForTimeout(200);
  checa(await pag.evaluate((id) => window.__abriu === id && !adminSel, primeiro), `${rot}: "Abrir app" da lista não abriu o app (ou abriu a ficha junto)`);

  // clicar no cliente: ficha na largura toda, com "Abrir app" no topo; Voltar volta à lista
  await pag.locator("#cli_res [data-cli-id]").first().click(); await pag.waitForTimeout(500);
  const fic = await pag.evaluate(() => ({ sel: !!adminSel, app: !!document.querySelector("#admin_main [data-cli-app-ficha]"), lista: !!document.getElementById("cli_res"), larg: document.getElementById("admin_main").getBoundingClientRect().width }));
  checa(fic.sel && fic.app && !fic.lista && fic.larg > largura * (cel ? 0.85 : 0.6), `${rot}: a ficha do cliente (${JSON.stringify(fic)})`);
  await pag.screenshot({ path: join(PRINTS, `clientes-ficha-${largura}.png`) });
  await pag.click("#adminScreen [data-adm-voltar]"); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => !adminSel && document.querySelectorAll("#cli_res [data-cli-id]").length > 0), `${rot}: Voltar não voltou à lista de clientes`);

  // Dados para revisar filtra; Novos cadastros lista as contas sem restaurante
  await pag.click('#cli_ind [data-cli-kpi="rev"]'); await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => [...document.querySelectorAll("#cli_res [data-cli-id]")].every((e) => cliK(ADMIN_ORGS.find((x) => x.id === e.dataset.cliId)).rev > 0) && !!document.querySelector('#cli_chips [data-cli-chip="rev"]')), `${rot}: "Dados para revisar" não filtrou`);
  await pag.click('#admin_modo .cli-abas [data-aba="novos"]'); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => document.querySelectorAll("#admin_main .cli-novo").length === 2 && !document.getElementById("cli_ind")), `${rot}: Novos cadastros`);
  await pag.evaluate(() => cliLimpar());   // os filtros valem em todas as subabas
  await pag.click('#admin_modo .cli-abas [data-aba="arquivados"]'); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => document.querySelectorAll("#cli_res [data-cli-id]").length === 1 && !document.getElementById("cli_ind")), `${rot}: Arquivados`);
  checa(await sobra() <= 1, `${rot}: rolagem lateral nas subabas`);
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

for (const l of [1440, 1024, 390]) await rodar(l);
await nav.close();
srv.close();
if (falhas.length) { console.error("clientes-painel: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`clientes-painel: ok (prints em ${PRINTS})`);
