// Saldo inicial com data por conta (#492, decisão 0004), contra o restaurante fictício do preview (sem banco):
//  - conta sem data (como as de hoje): o Fluxo segue a regra de sempre e mostra o aviso "Saldo inicial sem data" com a ação "Informar data";
//  - todas com data: o aviso some; antes da data o acumulado é "—" (com a nota); depois dela, saldo inicial + baixas posteriores;
//  - datas diferentes: Parâmetros › Contas bancárias avisa qual data vale; sem data, Parâmetros pede a data;
//  - o campo de data aparece em Parâmetros e grava na conta.
// Relógio fixo (#450). Sem erro de JS e sem chamada ao banco. 1280 e 390 px.
//
//   python3 ../preview_build.py && node saldo-data.mjs
import { chromium } from "playwright";
import { fixarRelogio } from "./_relogio.mjs";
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
const checa = (c, m) => { if (!c) falhas.push(m); };

const vivos = (pag) => pag.evaluate(() => [...document.querySelectorAll("#toastRoot > .av:not(.av-sai)")].map((e) => ({ id: e.id, t: (e.querySelector(".av-t") || {}).textContent || "", txt: e.textContent.replace(/\s+/g, " ").trim() })));
// Movimentos fixos: 20/11 +500 · 05/12 +200 · 06/12 −50 (todos com baixa). Nada mais no livro.
async function cena(pag, contas) {
  await pag.evaluate((cs) => {
    const mk = (id, data, valor, grupo) => ({ id, data, grupo, sub: grupo === "Receita" ? "PIX" : "Limpeza", descricao: "Mov " + id, valor, liquidacoes: [{ data, valor, pago: true }] });
    DB.lancamentos = [mk("sd1", "2026-11-20", 500, "Receita"), mk("sd2", "2026-12-05", 200, "Receita"), mk("sd3", "2026-12-06", 50, "Despesas Gerais")];
    DB.fin.contasBancarias = cs;
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (/^flow_aviso_ign:/.test(k)) localStorage.removeItem(k); }
    finDe = "2026-11-01"; finAte = "2026-12-31"; finTab = "fluxo"; go("financeiro"); viewFinanceiro();
  }, contas);
  await pag.waitForTimeout(700);
}
const acumulados = (pag) => pag.evaluate(() => [...document.querySelectorAll("table:not(.fx-sub) tbody tr")].filter((tr) => tr.children.length === 6).map((tr) => ({ d: tr.children[0].textContent.trim().slice(0, 10), acc: tr.children[4].textContent.replace(/\s/g, " ").trim() })));

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);
  const L = largura + " px";

  // 1) conta sem data: regra de sempre + aviso fixo
  await cena(pag, [{ id: "cx1", nome: "Conta Demo", saldo: 1000 }]);
  let av = await vivos(pag);
  const aviso = av.find((a) => a.id === "avFxSaldoData");
  checa(aviso && aviso.t === "Saldo inicial sem data" && /Informar data/.test(aviso.txt), `${L}: sem data devia mostrar o aviso "Saldo inicial sem data" com a ação "Informar data" (${JSON.stringify(av.map((a) => a.t))})`);
  checa(await pag.evaluate(() => saldoEm("2026-12-10")) === 1000 + 500 + 200 - 50, `${L}: sem data, o saldo devia somar tudo como antes`);
  checa(await pag.locator(".fx-nota-corte").count() === 0, `${L}: sem data não pode ter a nota do corte`);
  if (!mob) {
    const ac = await acumulados(pag);
    checa(ac.length === 3 && ac.every((x) => x.acc !== "—"), `${L}: sem data nenhum acumulado vira "—" (${JSON.stringify(ac)})`);
  }
  // a ação leva a Parâmetros › Contas bancárias, que pede a data
  await pag.evaluate(() => prmIr("contas")); await pag.waitForTimeout(400);
  checa(/Saldo inicial sem data/.test(await pag.locator("#prmContasAviso").textContent()), `${L}: Parâmetros não pediu a data`);
  checa(await pag.locator('#view input[type="date"]').count() === 1, `${L}: faltou o campo de data da conta`);
  // preencher a data grava na conta e troca o aviso
  await pag.locator('#view input[type="date"]').fill("2026-12-01");
  await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => DB.fin.contasBancarias[0].data) === "2026-12-01", `${L}: a data não gravou na conta`);
  checa(/começa em .*01\/12\/2026/.test((await pag.locator("#prmContasAviso").textContent()).replace(/\s+/g, " ")), `${L}: o texto de Parâmetros não trocou depois da data`);
  if (!mob) await pag.screenshot({ path: join(PRINTS, "saldo-data-parametros-1280.png") }); else await pag.screenshot({ path: join(PRINTS, "saldo-data-parametros-390.png") });

  // 2) todas com data: regra nova
  await cena(pag, [{ id: "cx1", nome: "Conta Demo", saldo: 1000, data: "2026-12-01" }, { id: "cx2", nome: "Caixa", saldo: 300, data: "2026-12-01" }]);
  av = await vivos(pag);
  checa(!av.some((a) => a.id === "avFxSaldoData"), `${L}: com todas as datas o aviso devia sumir`);
  checa(await pag.evaluate(() => saldoEm("2026-11-30")) === null && await pag.evaluate(() => saldoEm("2026-12-01")) === 1300, `${L}: saldoEm no corte/antes do corte`);
  checa(await pag.evaluate(() => saldoEm("2026-12-10")) === 1300 + 200 - 50, `${L}: saldoEm depois do corte`);
  checa(await pag.locator(".fx-nota-corte").count() === 1 && /01\/12\/2026/.test(await pag.locator(".fx-nota-corte").textContent()), `${L}: faltou a nota "o saldo das contas só fecha a partir de 01/12/2026"`);
  if (!mob) {
    const ac = await acumulados(pag);
    checa(ac.length === 3 && ac[0].acc === "—", `${L}: o movimento de 20/11 devia ter acumulado "—" (${JSON.stringify(ac)})`);
    checa(/1\.500,00/.test(ac[1].acc) && /1\.450,00/.test(ac[2].acc), `${L}: depois do corte o acumulado devia ser 1.500,00 e 1.450,00 (${JSON.stringify(ac)})`);
  }
  checa(await pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${L}: rolagem lateral no Fluxo`);
  await pag.screenshot({ path: join(PRINTS, `saldo-data-fluxo-${largura}.png`) });

  // 3) datas diferentes: Parâmetros avisa qual vale
  await cena(pag, [{ id: "cx1", nome: "Conta Demo", saldo: 1000, data: "2026-11-25" }, { id: "cx2", nome: "Caixa", saldo: 300, data: "2026-12-03" }]);
  await pag.evaluate(() => prmIr("contas")); await pag.waitForTimeout(400);
  const txt = (await pag.locator("#prmContasAviso").textContent()).replace(/\s+/g, " ");
  checa(/datas diferentes/.test(txt) && /03\/12\/2026/.test(txt) && /mesma data/.test(txt), `${L}: aviso das datas diferentes (${txt})`);

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${L}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("saldo-data: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`saldo-data: ok (prints em ${PRINTS})`);
