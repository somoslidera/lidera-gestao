// Abas e sub-abas no endereço (#176): Configurações, Buffet, Controle de CMV e Financeiro › Lançamentos.
// Abre uma aba, recarrega (F5) e confere que continua nela; o voltar/avançar do navegador troca de aba.
//
//   python3 ../preview_build.py && node rotas-abas.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio } from "./_relogio.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); return !!cond; };
const espera = (pag, ms = 350) => pag.waitForTimeout(ms);

async function rodar(largura) {
  const L = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  await fixarRelogio(ctx, { andando: true });
  ctx.setDefaultTimeout(8000);
  ctx.setDefaultNavigationTimeout(45000);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  const est = () => pag.evaluate(() => ({ c: current, h: location.hash, conta: contaTab, buf: buffetSub, cmv: cmvAba, ft: finTab, la: lancAba }));
  const voltar = async () => { await pag.evaluate(() => history.back()); await espera(pag, 450); };
  const avancar = async () => { await pag.evaluate(() => history.forward()); await espera(pag, 450); };
  const recarrega = async () => { await pag.reload({ waitUntil: "load" }); await espera(pag, 2500); };
  const irPara = async (rota) => { await pag.evaluate((r) => go(r), rota); await espera(pag); };
  const clica = async (seletor, texto) => { await pag.locator(seletor, { hasText: texto }).first().click(); await espera(pag); };

  await pag.goto(BASE + "/?demo=base&v=1", { waitUntil: "load" });
  await espera(pag, 2500);

  // Configurações › Aparência: o clique escreve a aba no endereço, o F5 continua nela
  await irPara("conta");
  let e = await est();
  checa(e.c === "conta" && /^#\/configuracoes(\/conta)?$/.test(e.h), `${L}: Configurações abriu em ${e.h}`);
  await clica("#view .pill-filter button", "Aparência");
  e = await est();
  checa(e.h === "#/configuracoes/aparencia" && e.conta === "aparencia", `${L}: aba Aparência deu ${e.h} (contaTab ${e.conta})`);
  await recarrega();
  e = await est();
  checa(e.c === "conta" && e.conta === "aparencia" && e.h === "#/configuracoes/aparencia", `${L}: F5 em Aparência voltou para ${JSON.stringify(e)}`);
  checa(await pag.locator("#view .pill-filter button.on", { hasText: "Aparência" }).count() === 1, `${L}: depois do F5 a aba Aparência não está marcada`);

  // voltar/avançar do navegador entre abas
  await clica("#view .pill-filter button", "Segurança");
  e = await est();
  checa(e.h === "#/configuracoes/seguranca" && e.conta === "seg", `${L}: aba Segurança deu ${e.h}`);
  await voltar();
  e = await est();
  checa(e.conta === "aparencia" && e.h === "#/configuracoes/aparencia", `${L}: voltar de Segurança deveria dar Aparência: ${JSON.stringify(e)}`);
  checa(await pag.locator("#view .pill-filter button.on", { hasText: "Aparência" }).count() === 1, `${L}: voltar não remarcou a aba Aparência`);
  await avancar();
  e = await est();
  checa(e.conta === "seg" && e.h === "#/configuracoes/seguranca", `${L}: avançar deveria dar Segurança: ${JSON.stringify(e)}`);

  // Buffet: abrir sem endereço de aba não empilha entrada a mais e a aba escolhida sobrevive ao F5
  await irPara("buffet");
  e = await est();
  checa(e.c === "buffet" && /^#\/buffet\/[a-z-]+$/.test(e.h), `${L}: Buffet abriu em ${e.h}`);
  await clica("#view .pill-filter.tabs button", "Semana");
  e = await est();
  checa(e.h === "#/buffet/semana" && e.buf === "sem", `${L}: aba Semana do Buffet deu ${e.h}`);
  await recarrega();
  e = await est();
  checa(e.c === "buffet" && e.buf === "sem" && e.h === "#/buffet/semana", `${L}: F5 em Buffet › Semana voltou para ${JSON.stringify(e)}`);
  await voltar();
  e = await est();
  checa(e.c === "buffet" && e.buf !== "sem" && /^#\/buffet\/[a-z-]+$/.test(e.h), `${L}: voltar de Buffet › Semana deveria ir para a aba anterior: ${JSON.stringify(e)}`);

  // Controle de CMV
  await irPara("cmv");
  await clica("#view .subabas button", "Cálculo");
  e = await est();
  checa(e.c === "cmv" && e.h === "#/cmv/calculo" && e.cmv === "calculo", `${L}: CMV › Cálculo deu ${e.h}`);
  await recarrega();
  e = await est();
  checa(e.c === "cmv" && e.cmv === "calculo", `${L}: F5 em CMV › Cálculo voltou para ${JSON.stringify(e)}`);

  // Financeiro › Lançamentos: a sub-aba (Novo Lançamento / Realizados) é o 3º trecho do endereço
  await pag.evaluate(() => { finTab = "lanc"; lancAba = "feitos"; go("financeiro"); });
  await espera(pag);
  e = await est();
  checa(e.h === "#/financeiro/lancamentos/realizados", `${L}: Lançamentos › Realizados deu ${e.h}`);
  await recarrega();
  e = await est();
  checa(e.c === "financeiro" && e.ft === "lanc" && e.la === "feitos" && e.h === "#/financeiro/lancamentos/realizados", `${L}: F5 em Lançamentos › Realizados voltou para ${JSON.stringify(e)}`);
  const temSub = await pag.locator("#view .lanc-abas button").count();
  if (temSub) {   // a sub-aba só aparece quando a conta lança nota
    await clica("#view .lanc-abas button", "Novo Lançamento");
    e = await est();
    checa(e.h === "#/financeiro/lancamentos" && e.la === "novo", `${L}: sub-aba Novo Lançamento deu ${e.h}`);
    await voltar();
    e = await est();
    checa(e.la === "feitos" && e.h === "#/financeiro/lancamentos/realizados", `${L}: voltar de Novo Lançamento deveria dar Realizados: ${JSON.stringify(e)}`);
  }

  // endereço com aba inexistente cai na tela, sem erro
  await pag.evaluate(() => history.replaceState(null, "", location.pathname + location.search + "#/configuracoes/nao-existe"));
  await recarrega();
  e = await est();
  checa(e.c === "conta", `${L}: aba inexistente em Configurações deu tela ${e.c}`);

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${L}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const largura of [1280, 390]) {
  try { await rodar(largura); } catch (err) { falhas.push(`${largura}: o teste parou: ${String(err).split("\n").slice(0, 4).join(" / ")}`); }
}
await nav.close();
srv.close();
if (falhas.length) { console.error("rotas-abas: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("rotas-abas: ok");
