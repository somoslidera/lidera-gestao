// Teste da quantidade fora da média na Produção e porcionamento (#127), contra o restaurante fictício do preview, em 1280 e 390 px (com toque):
//  - dentro do limite (Nº 4: 200 porções de estrogonofe = 44 kg, média do histórico 45 kg): sem aviso e grava em 1 passo;
//  - fora do limite (2000 porções = 440 kg, um zero a mais): etapa 1, o campo fica destacado com "N% acima da média (média: …)";
//    etapa 2, "Registrar produção" abre a confirmação do Flow (uxConfirma, nunca o confirm() do navegador) que repete o número;
//    "Voltar e corrigir" não grava e devolve o foco ao campo; "Sim, a quantidade está certa" grava normalmente;
//  - abaixo da média também avisa; voltar para dentro do limite tira o aviso;
//  - item sem histórico (menos de PROD_MEDIA_MIN_REG produções) não avisa;
//  - sem rolagem lateral, sem erro de JS e sem chamada ao banco.
//
//   python3 ../preview_build.py && node producao-confirma.mjs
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
  const mob = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
  const pag = await ctx.newPage();
  const erros = [], banco = [], dialogos = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co|preview-sem-banco\.invalid/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => { dialogos.push(d.message()); d.dismiss(); });
  const L = `${largura}px`;
  const espera = (ms = 250) => pag.waitForTimeout(ms);
  const lateral = async (onde) => {
    if (!mob) return;
    const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    checa(sobra <= 1, `${L} ${onde}: rolagem lateral (${sobra}px)`);
  };
  const nProd = () => pag.evaluate(() => estProducoes().length);
  const aviso = () => pag.evaluate(() => {
    const b = document.querySelector("#pr_media"); const q = document.querySelector("#pr_qtd"); const pz = document.querySelector("#pr_porc");
    return { existe: !!b, visivel: !!b && b.style.display !== "none" && b.offsetHeight > 0, txt: b ? b.innerText : "",
      qtdDestaque: !!q && q.classList.contains("pr-fora"), porcDestaque: !!pz && pz.classList.contains("pr-fora") };
  });
  const ux = () => pag.evaluate(() => { const c = document.getElementById("uxConfirm"); return c ? c.innerText : null; });
  const registrar = () => pag.locator(".modal-foot .btn-primary", { hasText: "Registrar produção" }).click();

  await pag.goto(BASE + "/#/estoque/producao/ordens", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof DB === "object" && DB.producoes && DB.producoes.length > 0 && estOrdens().some((o) => o.id === "mock-op-4"), null, { timeout: 30000 });
  await espera(600);
  const estId = await pag.evaluate(() => estOrdens().find((o) => o.id === "mock-op-4").itens[0].subId);
  const media = await pag.evaluate((id) => { const m = prodMedia(id); return m && m.media; }, estId);
  checa(media > 0, `${L}: o restaurante fictício não tem histórico suficiente do estrogonofe (${media})`);

  // ---------- 1) dentro do limite: Nº 4 → Registrar produzido, grava em 1 passo ----------
  await pag.evaluate(() => { closeModal(); estProdDraft = null; opProduzir("mock-op-4", 0); });
  await pag.waitForSelector("#pr_qtd");
  let a = await aviso();
  checa(a.existe && !a.visivel && !a.qtdDestaque, `${L} dentro: apareceu aviso ${JSON.stringify(a)}`);
  let n0 = await nProd();
  await registrar(); await espera(400);
  checa(await ux() === null, `${L} dentro: pediu a 2ª confirmação`);
  checa(await nProd() === n0 + 1, `${L} dentro: não gravou em 1 passo`);

  // ---------- 2) fora do limite (acima): aviso no campo + confirmação; Voltar não grava ----------
  await pag.evaluate((id) => { closeModal(); estProdDraft = null; estProducaoModal(id); }, estId);
  await pag.waitForSelector("#pr_porc");
  await pag.fill("#pr_porc", "2000"); await espera();
  a = await aviso();
  checa(a.visivel && /acima da média/.test(a.txt) && /\d+% acima/.test(a.txt) && /média: 4[45](,\d)? kg/.test(a.txt) && /440 kg/.test(a.txt),
    `${L} acima: texto do aviso ${JSON.stringify(a.txt)}`);
  checa(a.qtdDestaque && a.porcDestaque, `${L} acima: campo sem destaque ${JSON.stringify(a)}`);
  await lateral("aviso no campo");
  if (mob) await pag.screenshot({ path: join(PRINTS, `producao-confirma-aviso-${largura}.png`) });
  n0 = await nProd();
  await registrar(); await espera(450);
  let t = await ux();
  checa(t !== null && /440 kg/.test(t) && /Sim, a quantidade está certa/.test(t) && /acima da média/.test(t), `${L} acima: confirmação ${JSON.stringify(t)}`);
  checa(await nProd() === n0, `${L} acima: gravou antes da 2ª confirmação`);
  await lateral("confirmação");
  await pag.screenshot({ path: join(PRINTS, `producao-confirma-${largura}.png`) });
  await pag.locator('#uxConfirm [data-a="0"]').click(); await espera(300);
  const volta = await pag.evaluate(() => ({ ux: !!document.getElementById("uxConfirm"), modal: !!document.querySelector("#pr_qtd"), foco: (document.activeElement || {}).id || "" }));
  checa(!volta.ux && volta.modal && volta.foco === "pr_porc", `${L} Voltar: ${JSON.stringify(volta)}`);
  checa(await nProd() === n0, `${L} Voltar: gravou`);

  // ---------- 3) confirma: grava normalmente ----------
  await registrar(); await espera(450);
  checa(await ux() !== null, `${L} 2ª vez: não pediu confirmação`);
  await pag.locator('#uxConfirm [data-a="1"]').click(); await espera(450);
  const g = await pag.evaluate((n0) => { const p = estProducoes()[estProducoes().length - 1]; return { n: estProducoes().length - n0, qtd: p && p.qtd, modal: !!document.querySelector("#pr_qtd") }; }, n0);
  checa(g.n === 1 && Math.abs(g.qtd - 440000) < 1 && !g.modal, `${L} Sim: ${JSON.stringify(g)}`);

  // ---------- 4) abaixo da média também avisa; corrigir tira o aviso ----------
  await pag.evaluate((id) => { closeModal(); estProdDraft = null; estProducaoModal(id); }, estId);
  await pag.waitForSelector("#pr_porc");
  await pag.fill("#pr_porc", "20"); await espera();
  a = await aviso();
  checa(a.visivel && /abaixo da média/.test(a.txt), `${L} abaixo: ${JSON.stringify(a.txt)}`);
  await pag.fill("#pr_qtd", "45000"); await pag.dispatchEvent("#pr_qtd", "input"); await espera();
  a = await aviso();
  checa(!a.visivel && !a.qtdDestaque && !a.porcDestaque, `${L} corrigido: o aviso ficou ${JSON.stringify(a)}`);

  // ---------- 5) item sem histórico não avisa ----------
  const semHist = await pag.evaluate(() => { const s = estSubprodutos().find((x) => !prodMedia(x.id)); return s && s.id; });
  checa(!!semHist, `${L}: nenhum preparado sem histórico no restaurante fictício`);
  if (semHist) {
    await pag.evaluate((id) => { closeModal(); estProdDraft = null; estProducaoModal(id); }, semHist);
    await pag.waitForSelector("#pr_qtd");
    await pag.fill("#pr_qtd", "999"); await pag.dispatchEvent("#pr_qtd", "input"); await espera();
    a = await aviso();
    checa(!a.visivel && !a.qtdDestaque, `${L} sem histórico: avisou ${JSON.stringify(a)}`);
  }
  await pag.evaluate(() => { closeModal(); estProdDraft = null; });

  checa(!dialogos.length, `${L}: usou o diálogo do navegador: ${dialogos[0]}`);
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${L}: requisição ao banco: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) {
  try { await rodar(w); } catch (e) { falhas.push(`${w}px: parou em ${String(e.message || e).split("\n")[0]}`); }
}
await nav.close();
srv.close();
if (falhas.length) { console.error("producao-confirma: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`producao-confirma: ok (prints em ${PRINTS})`);
