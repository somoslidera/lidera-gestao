// Teste da parcela sem data no Fluxo de Caixa (#279), contra o restaurante fictício do preview (_site/, sem banco):
//  - a compra fictícia "Compra com parcela sem data" tem 2 parcelas e a 2ª não tem vencimento;
//  - no Fluxo (visão Dia), a parcela sem data NÃO some: aparece como pendente, com o selo "sem data" (não "vencida"), e o botão de baixa;
//  - o aviso no topo conta a parcela e soma o valor; a parcela datada da mesma compra continua no vencimento, como "previsto";
//  - sem a mudança, a parcela some do Fluxo (este teste falha);
//  - a parcela sem data não é paga sozinha: o saldo de hoje não muda por causa dela;
//  - salvar a nota com uma parcela sem data é barrado (lancarModalSalvar), com aviso;
//  - 390 px: cartão com o selo, sem rolagem lateral. Print em prints/parcela-sem-data-390.png.
// Sem erro de JS e sem chamada ao banco. 1280 e 390 px.
//
//   python3 ../preview_build.py && node parcela-sem-data.mjs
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

  // dado de partida: a compra fictícia tem a 2ª parcela sem data
  const l = await pag.evaluate(() => { const x = DB.lancamentos.find((y) => y.id === "mock-sd-1"); return x ? { n: x.liquidacoes.length, semData: x.liquidacoes.filter((q) => !q.data).length, v: x.liquidacoes.map((q) => q.valor) } : null; });
  checa(l && l.n === 2 && l.semData === 1, `${largura}: a compra fictícia sem data não está no mock (${JSON.stringify(l)})`);

  // liqDe: a parcela sem data existe, pendente, marcada
  const liq = await pag.evaluate(() => liqDe(DB.lancamentos.find((y) => y.id === "mock-sd-1")).map((x) => ({ idx: x.idx, pago: x.pago, sem: !!x.semData, data: x.data, valor: x.valor })));
  checa(liq.length === 2, `${largura}: liqDe devolveu ${liq.length} parcela(s), esperado 2`);
  const sd = liq.find((x) => x.sem);
  checa(sd && sd.pago === false && sd.valor === 40, `${largura}: parcela sem data deve ser pendente de 40 (${JSON.stringify(sd)})`);
  checa(liq.filter((x) => !x.sem).every((x) => !x.pago), `${largura}: a parcela com data também devia estar pendente`);

  const saldo0 = await pag.evaluate(() => saldoEm(hojeISO()));

  await pag.evaluate(() => { finTab = "fluxo"; go("financeiro"); });
  await pag.waitForTimeout(300);
  await pag.evaluate(() => { const h = hojeISO(); finDe = diasSoma(h, -30); finAte = diasSoma(h, 30); viewFinanceiro(); });
  await pag.waitForTimeout(300);
  if (!mob) await pag.evaluate(() => fluxoSetVisao("dia"));
  else await pag.evaluate(() => fluxoSetVisao("dia"));
  await pag.waitForTimeout(300);

  // #464: o aviso saiu do miolo do Fluxo e fica na região de avisos (#toastRoot)
  const aviso = await pag.locator("#toastRoot > .fx-semdata-aviso:not(.av-sai)").count();
  checa(aviso === 1 && await pag.locator("#view .fx-semdata-aviso").count() === 0, `${largura}: falta o aviso de parcela sem data na região de avisos`);
  if (aviso) {
    const t = ((await pag.locator("#toastRoot > .fx-semdata-aviso").textContent()) || "").replace(/\s+/g, " ");
    checa(/1 parcela sem data/.test(t) && /40,00/.test(t), `${largura}: aviso sem a conta certa: ${t}`);
  }
  const selos = await pag.locator(".fx-semdata").count();
  checa(selos === 1, `${largura}: esperado 1 selo "sem data" na lista, achei ${selos}`);
  const corpo = (await pag.locator("#view").innerText()).replace(/\s+/g, " ");
  checa(/Compra com parcela sem data/.test(corpo), `${largura}: a compra não aparece no Fluxo`);
  checa((corpo.match(/Compra com parcela sem data/g) || []).length === 2, `${largura}: as 2 parcelas da compra deviam aparecer no Fluxo`);
  checa(/parcela 2\/2/.test(corpo) && /parcela 1\/2/.test(corpo), `${largura}: faltam os rótulos parcela 1/2 e 2/2`);

  // a parcela sem data não foi paga: saldo igual, e continua com o botão de baixa
  const saldo1 = await pag.evaluate(() => saldoEm(hojeISO()));
  checa(saldo0 === saldo1, `${largura}: o saldo mudou (${saldo0} → ${saldo1})`);
  const botoes = await pag.locator(`#view button[onclick*="liqTogglePago('mock-sd-1'"]`).count();
  checa(botoes === 2, `${largura}: as 2 parcelas deviam ter botão de baixa (achei ${botoes})`);

  // salvar a nota com parcela sem data é barrado
  const barrou = await pag.evaluate(() => {
    lancDraft = [Object.assign(lmBlank(), { grupo: "CMV", sub: "Mercearia", desc: "x", vun: 50, qtd: 1, parcelasLista: [{ data: "2026-12-20", valor: 25 }, { data: "", valor: 25 }] })];
    const antes = DB.lancamentos.length; lancarModalSalvar(); return DB.lancamentos.length === antes;
  });
  checa(barrou, `${largura}: salvou a nota com parcela sem data`);
  const toast = await pag.evaluate(() => (document.querySelector(".toast") || {}).textContent || "");
  checa(/sem data de vencimento/.test(toast), `${largura}: faltou o aviso ao barrar o salvamento (${toast})`);

  // visual
  await pag.evaluate(() => { lancDraft = []; closeModal(); viewFinanceiro(); });
  await pag.waitForTimeout(300);
  const rolagem = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(rolagem <= 1, `${largura}: rolagem lateral de ${rolagem}px`);
  if (mob) {
    await pag.locator(".fx-semdata").first().scrollIntoViewIfNeeded();
    await pag.screenshot({ path: join(PRINTS, "parcela-sem-data-390.png") });
  }
  checa(erros.length === 0, `${largura}: erro de JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${largura}: chamada ao banco: ${banco.join(" | ")}`);
  await ctx.close();
}

try { await rodar(1280); await rodar(390); } finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("parcela-sem-data: ok (1280 e 390 px)");
