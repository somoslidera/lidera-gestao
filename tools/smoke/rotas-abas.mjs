// Abas novas no endereço (#176): Configurações e Lançamentos (sub-aba). Rotas antigas seguem valendo.
// (cabeçalho original:) Teste do endereço por tela. Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node rotas.mjs
//
// Confere: menu e abas (Estoque, Financeiro) atualizam o endereço; voltar/avançar voltam à tela e à aba certas;
// voltar com modal aberto fecha o modal e fica na tela; recarregar em #/estoque/contar abre a Contagem física;
// endereço inválido cai na tela padrão; ?parâmetros ficam; membro (flowSim) com endereço de área proibida cai na
// área liberada e o endereço é corrigido; voltar antes do início sai do app; sem erro de JS e sem rolagem lateral.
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

function checa(cond, msg) { if (!cond) falhas.push(msg); return !!cond; }
const espera = (pag, ms = 350) => pag.waitForTimeout(ms);

async function rodar(largura) {
  const L = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  ctx.setDefaultTimeout(8000);
  ctx.setDefaultNavigationTimeout(45000);
  const pag = await ctx.newPage();
  const erros = [];
  const banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());

  const estado = () => pag.evaluate(() => ({ c: current, ct: contaTab, ft: finTab, la: lancAba, et: estoqueTab, pa: prodAba, h: location.hash }));
  const recarrega = async (h) => { await pag.evaluate((x) => history.replaceState(null, "", location.pathname + location.search + x), h); await pag.reload({ waitUntil: "load" }); await espera(pag, 2200); };
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });   // demo simples
  await espera(pag, 2500);
  // Configurações: cada aba tem endereço e sobrevive ao F5
  const abasConta = { "aparencia": "aparencia", "seguranca": "seg", "privacidade": "priv", "dados-do-negocio": "negocio" };
  for (const [slug, chave] of Object.entries(abasConta)) {
    await recarrega("#/configuracoes/" + slug);
    const e = await estado();
    checa(e.c === "conta" && e.ct === chave && e.h === "#/configuracoes/" + slug, `${L}: F5 em #/configuracoes/${slug}: ${JSON.stringify(e)}`);
  }
  await pag.locator("#view .pill-filter button", { hasText: "Segurança" }).first().click(); await espera(pag);
  checa((await estado()).h === "#/configuracoes/seguranca", `${L}: clicar na aba Segurança não mudou o endereço`);
  await pag.locator("#view .pill-filter button", { hasText: "Privacidade" }).first().click(); await espera(pag);
  await pag.evaluate(() => history.back()); await espera(pag, 450);
  let e = await estado();
  checa(e.ct === "seg" && e.h === "#/configuracoes/seguranca", `${L}: voltar não voltou à aba Segurança: ${JSON.stringify(e)}`);
  await pag.evaluate(() => history.forward()); await espera(pag, 450);
  e = await estado();
  checa(e.ct === "priv", `${L}: avançar não foi para Privacidade: ${JSON.stringify(e)}`);
  await pag.screenshot({ path: join(PRINTS, "rotas-abas-390.png") });
  // Lançamentos: sub-abas
  await recarrega("#/financeiro/lancamentos/realizados");
  e = await estado();
  checa(e.ft === "lanc" && e.la === "feitos" && e.h === "#/financeiro/lancamentos/realizados", `${L}: F5 em Lançamentos Realizados: ${JSON.stringify(e)}`);
  await recarrega("#/financeiro/lancamentos/novo");
  e = await estado();
  checa(e.ft === "lanc" && e.la === "novo" && e.h === "#/financeiro/lancamentos/novo", `${L}: F5 em Novo lançamento: ${JSON.stringify(e)}`);
  await pag.locator("#view .lanc-abas button", { hasText: "Realizados" }).first().click(); await espera(pag);
  checa((await estado()).h === "#/financeiro/lancamentos/realizados", `${L}: clicar na sub-aba não mudou o endereço`);
  // rotas antigas
  await recarrega("#/financeiro/dre");
  e = await estado(); checa(e.ft === "dre", `${L}: rota antiga #/financeiro/dre: ${JSON.stringify(e)}`);
  await recarrega("#/estoque/producao/registradas");
  e = await estado(); checa(e.et === "producao" && e.pa === "registradas", `${L}: rota antiga de produção: ${JSON.stringify(e)}`);
  if (largura < 600) { const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); checa(sobra <= 1, `${L}: rolagem lateral (${sobra}px)`); }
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
console.log(`rotas-abas: ok (prints em ${PRINTS})`);
