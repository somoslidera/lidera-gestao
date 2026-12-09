// Teste da parcela sem data em Contas a Pagar (#304), contra o restaurante fictício do preview (_site/, sem banco):
//  - a compra fictícia "Compra com parcela sem data" (#279) tem 2 parcelas e a 2ª não tem vencimento;
//  - em Contas a Pagar, a parcela sem data NÃO some: aparece pendente, com o selo "sem data" (não "vencida"),
//    na data do lançamento, com o atalho para abrir a nota; a parcela datada continua no vencimento;
//  - o filtro de fornecedor esconde a parcela quando não combina;
//  - o detalhe da parcela mostra o aviso; nada é gravado em l.liquidacoes e o saldo de hoje não muda;
//  - em Contas a Receber, a compra (despesa) não aparece;
//  - sem a mudança, a parcela some (este teste falha). 390 px: sem rolagem lateral. Print em prints/pagar-sem-data-390.png.
// Sem erro de JS e sem chamada ao banco. 1280 e 390 px.
//
//   python3 ../preview_build.py && node pagar-sem-data.mjs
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);

  const antes = await pag.evaluate(() => ({ liq: JSON.stringify(DB.lancamentos.find((y) => y.id === "mock-sd-1").liquidacoes), saldo: saldoEm(hojeISO()) }));
  const abre = async (aba) => {
    await pag.evaluate((a) => { go("financeiro"); finTab = a; const h = hojeISO(); finDe = diasSoma(h, -30); finAte = diasSoma(h, 30); viewFinanceiro(); }, aba);
    await pag.waitForTimeout(400);
  };
  const corpo = async () => (await pag.locator("#view").innerText()).replace(/\s+/g, " ");

  await abre("pagar");
  let c = await corpo();
  checa((c.match(/NF 9901/g) || []).length >= 2, `${largura}: as 2 parcelas da compra deviam estar em Contas a Pagar`);
  checa(await pag.locator(".cp-semdata").count() === 1, `${largura}: esperado 1 selo "sem data" na lista`);
  checa(await pag.locator(".cp-semdata-atalho").count() === 1, `${largura}: falta o atalho para abrir a nota`);
  const br = await pag.evaluate(() => fmtDataBR(DB.lancamentos.find((y) => y.id === "mock-sd-1").data));
  checa(c.includes(br), `${largura}: a data do lançamento (${br}) não aparece na lista`);

  // função: só quem pede a vê; sem o pedido, o comportamento antigo (Boletos etc.) não muda
  const comPedido = await pag.evaluate(() => liqDoPeriodo("pagar", "0000-00-00", "9999-12-31", true).filter((x) => x.semData).length);
  const semPedido = await pag.evaluate(() => liqDoPeriodo("pagar", "0000-00-00", "9999-12-31").filter((x) => x.semData).length);
  checa(comPedido >= 1, `${largura}: liqDoPeriodo não devolveu a parcela sem data`);
  checa(semPedido === 0, `${largura}: sem o pedido, liqDoPeriodo não devia trazer a parcela sem data (${semPedido})`);

  // Contas a Receber: despesa não aparece
  await abre("receber");
  checa(!/NF 9901/.test(await corpo()), `${largura}: despesa apareceu em Contas a Receber`);
  checa(await pag.locator(".cp-semdata").count() === 0, `${largura}: selo "sem data" em Contas a Receber`);

  // filtro de fornecedor
  await abre("pagar");
  await pag.evaluate(() => { lancFiltro.fornecedor = "zzzz-nao-existe"; viewFinanceiro(); });
  await pag.waitForTimeout(300);
  checa(!/NF 9901/.test(await corpo()), `${largura}: o filtro não escondeu a parcela sem data`);
  await pag.evaluate(() => { lancFiltro.fornecedor = ""; viewFinanceiro(); });
  await pag.waitForTimeout(300);

  // detalhe da parcela sem data
  await pag.evaluate(() => { const i = (window._liqG || []).findIndex((g) => g.semData); if (i >= 0) liqDetalhe(i); });
  await pag.waitForTimeout(300);
  checa(await pag.locator(".cp-semdata-aviso").count() === 1, `${largura}: o detalhe não mostra o aviso de parcela sem data`);
  const titulos = () => pag.evaluate(() => [...document.querySelectorAll(".modal-head")].filter((e) => e.offsetParent !== null).map((e) => e.innerText).join(" | "));
  // o link do aviso abre a nota (é lá que se informa a data)
  await pag.locator(".cp-semdata-abrir").first().click();
  await pag.waitForTimeout(800);
  let t = await titulos();
  checa(/Parcelamento/.test(t) && !/Parcela \d/.test(t), `${largura}: o link do detalhe não abriu a nota com o parcelamento (abriu: ${t})`);
  checa(await pag.evaluate(() => document.activeElement && document.activeElement.classList.contains("lm-parc-data-vazia")), `${largura}: o link do detalhe: o campo de vencimento vazio não ficou em foco`);
  checa(await pag.locator(".modal-foot .lm-parc-cancelar").count() >= 1, `${largura}: o Parcelamento não tem o botão Cancelar`);
  await pag.locator(".modal-foot .lm-parc-cancelar").last().click(); await pag.waitForTimeout(500);
  t = await titulos();
  checa(/Editar nota/.test(t), `${largura}: ao fechar o parcelamento, a nota não ficou aberta (ficou: ${t})`);
  await pag.evaluate(() => { while (document.querySelector(".modal-head")) { const n = document.querySelectorAll(".modal-head").length; closeModal(); if (document.querySelectorAll(".modal-head").length === n) break; } });
  await abre("pagar");
  // clique de verdade no atalho da lista: abre a nota, não o detalhe da linha (o clique não pode vazar para a linha)
  await pag.locator(".cp-semdata-atalho").first().click();
  await pag.waitForTimeout(800);
  t = await titulos();
  checa(/Parcelamento/.test(t) && !/Parcela \d/.test(t), `${largura}: o atalho da lista não abriu a nota com o parcelamento (abriu: ${t})`);
  checa(await pag.evaluate(() => document.activeElement && document.activeElement.classList.contains("lm-parc-data-vazia")), `${largura}: o atalho da lista: o campo de vencimento vazio não ficou em foco`);
  await pag.locator(".modal-head .x").last().click(); await pag.waitForTimeout(500);
  t = await titulos();
  checa(/Editar nota/.test(t), `${largura}: ao fechar o parcelamento, a nota não ficou aberta (ficou: ${t})`);
  await pag.evaluate(() => { while (document.querySelector(".modal-head")) { const n = document.querySelectorAll(".modal-head").length; closeModal(); if (document.querySelectorAll(".modal-head").length === n) break; } });
  await abre("pagar");

  // nada gravado, saldo igual
  const depois = await pag.evaluate(() => ({ liq: JSON.stringify(DB.lancamentos.find((y) => y.id === "mock-sd-1").liquidacoes), saldo: saldoEm(hojeISO()) }));
  checa(depois.liq === antes.liq, `${largura}: l.liquidacoes mudou (${antes.liq} -> ${depois.liq})`);
  checa(depois.saldo === antes.saldo, `${largura}: o saldo mudou (${antes.saldo} -> ${depois.saldo})`);

  const rolagem = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(rolagem <= 1, `${largura}: rolagem lateral de ${rolagem}px`);
  if (mob) {
    await pag.locator(".cp-semdata").first().scrollIntoViewIfNeeded();
    await pag.screenshot({ path: join(PRINTS, "pagar-sem-data-390.png") });
  }
  checa(erros.length === 0, `${largura}: erro de JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${largura}: chamada ao banco: ${banco.join(" | ")}`);
  await ctx.close();
}

try { await rodar(1280); await rodar(390); } finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("pagar-sem-data: ok (1280 e 390 px)");
