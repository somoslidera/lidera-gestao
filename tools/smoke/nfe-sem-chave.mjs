// Caixa da Sefaz quando a integração foi ligada fora da tela (#444): servidor com CNPJ ativo e DB.fin.nfeSefaz vazia.
// - ?nfe=1&nfesemchave=1: ao abrir o Financeiro, a tela pergunta ao servidor (status, UMA vez), liga a chave, salva e a caixa
//   "Notas recebidas da Sefaz" aparece em Lançamentos; o aviso de certificado volta a ter dados (NFE_CERT). Reabrir a tela
//   várias vezes não consulta de novo.
// - Mesmo cenário com o CNPJ desligado no servidor: a chave continua vazia e a caixa NÃO aparece.
// Em 390 px (toque) e 1280 px, sem erro de JS e sem chamar o banco.
//
//   python3 ../preview_build.py && node nfe-sem-chave.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio } from "./_relogio.mjs";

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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

async function abrir(largura, desligar) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  await fixarRelogio(ctx, { andando: true });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?nfe=1&nfesemchave=1", { waitUntil: "load" });   // demo: mock (padrão do preview) + nfe-sync de mentira com chave vazia
  await pag.waitForFunction(() => typeof DB !== "undefined" && DB && DB._previewMock && DB.fin && !!window.__MOCK_NFE && typeof viewFinanceiro === "function", null, { timeout: 15000 });
  await pag.waitForTimeout(600);   // o preview teria ligado a chave aqui; com nfesemchave ela tem de continuar vazia
  await pag.evaluate((deslig) => {
    window.__statusN = 0; const orig = window.__MOCK_NFE;
    window.__MOCK_NFE = (b) => { if (b.acao === "status") window.__statusN++; return orig(b); };
    if (deslig) orig({ acao: "desligar", orgId: "preview", cnpj: "11222333000181" });
  }, desligar);
  return { ctx, pag, erros, banco };
}
const abrirLanc = (pag) => pag.evaluate(() => { go("financeiro"); finTab = "lanc"; if (typeof lancAba !== "undefined") lancAba = "novo"; viewFinanceiro(); });

for (const l of [390, 1280]) {
  const r = l + " px";
  // ---------- integração ativa no servidor, chave vazia ----------
  {
    const { ctx, pag, erros, banco } = await abrir(l, false);
    checa(await pag.evaluate(() => !DB.fin.nfeSefaz), `${r}: o cenário deveria começar com DB.fin.nfeSefaz vazia`);
    await abrirLanc(pag);
    await pag.waitForSelector("#nfeInbox", { timeout: 8000 });
    await pag.waitForFunction(() => !/Consultando/.test(document.getElementById("nfeInbox").textContent), null, { timeout: 8000 });
    const linhas = await pag.$$eval("#nfeInbox button", (bs) => bs.filter((b) => /Revisar e lançar/.test(b.textContent)).length);
    checa(linhas === 3, `${r}: a caixa deveria mostrar as 3 notas novas (${linhas})`);
    checa(await pag.evaluate(() => DB.fin.nfeSefaz === true), `${r}: a tela deveria ter ligado DB.fin.nfeSefaz`);
    await pag.waitForFunction(() => typeof NFE_CERT !== "undefined" && NFE_CERT && NFE_CERT.org === "preview", null, { timeout: 8000 }).catch(() => {});
    checa(await pag.evaluate(() => !!(NFE_CERT && NFE_CERT.validade)), `${r}: o aviso de certificado deveria ter a validade (certChecar rodou)`);
    if (l < 600) { await pag.locator("#nfeInbox").scrollIntoViewIfNeeded(); await pag.locator("#nfeInbox").screenshot({ path: join(PRINTS, "nfe-sem-chave-caixa-390.png") }); }
    // reabrir a tela várias vezes: nenhuma consulta nova de reconciliação
    const antes = await pag.evaluate(() => window.__statusN);
    for (let i = 0; i < 3; i++) { await abrirLanc(pag); await pag.waitForTimeout(400); }
    const depois = await pag.evaluate(() => window.__statusN);
    checa(depois === antes, `${r}: reabrir o Financeiro não deveria consultar o status de novo (${antes} → ${depois})`);
    checa(antes <= 2, `${r}: a reconciliação deveria gastar poucas consultas de status na sessão (${antes})`);
    checa(!erros.length, `${r}: erro de JavaScript: ${erros.join(" | ")}`);
    checa(!banco.length, `${r}: chamou o banco: ${banco.slice(0, 3).join(" ")}`);
    await ctx.close();
  }
  // ---------- CNPJ desligado no servidor: nada é ligado ----------
  {
    const { ctx, pag, erros } = await abrir(l, true);
    await abrirLanc(pag);
    await pag.waitForTimeout(1200);
    checa(await pag.evaluate(() => !DB.fin.nfeSefaz), `${r}: sem CNPJ ativo no servidor a chave deveria continuar vazia`);
    checa(!(await pag.$("#nfeInbox")), `${r}: sem CNPJ ativo a caixa da Sefaz não deveria aparecer`);
    checa(!erros.length, `${r}: erro de JavaScript: ${erros.join(" | ")}`);
    await ctx.close();
  }
}
await nav.close(); srv.close();
if (falhas.length) { console.log("nfe-sem-chave: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`nfe-sem-chave: ok (prints em ${PRINTS})`);
