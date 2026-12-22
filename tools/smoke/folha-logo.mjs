// Folhas impressas sem logo (#485, desfaz a parte de impressão da #154): toda folha de #printArea (ficha técnica, ficha do
// preparado, contagem física, posição do estoque, relatório da tela, desperdício) sai com o NOME do restaurante em texto e
// SEM nenhum <img> / .pg-logo, mesmo com conta.logo cadastrada; nenhuma folha ganha rodapé; o logo segue dentro do app
// (Dados do negócio grava em conta.logo, avatar nos cartões). Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node folha-logo.mjs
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
const cel = (l) => l < 600;
const sobra = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function abrir(largura, url) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel(largura) ? 844 : 900 }, hasTouch: cel(largura) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + (url || "/"), { waitUntil: "load" });   // demo: mock por padrão; quem chama passa ?vazio=1 quando quer a base vazia
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(2500);
  return { ctx, pag, erros, banco };
}
async function fechar(s, rot) {
  checa(!s.erros.length, `${rot}: erro de JavaScript: ${s.erros[0]}`);
  checa(!s.banco.length, `${rot}: requisição ao Supabase: ${s.banco[0]}`);
  await s.ctx.close();
}
const vis = (pag, sel) => pag.locator(sel).first().isVisible();
const LOGO_FICT = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1D3573"/></svg>');

// roda a impressão sem abrir o diálogo e devolve o que foi montado no #printArea
async function folha(pag, chamada) {
  return pag.evaluate((c) => {
    window.print = () => {};
    const r = {};
    try { new Function(c)(); } catch (e) { r.erro = String(e); }
    const pa = document.getElementById("printArea") || document.getElementById("chkPrintArea");
    if (!pa) return Object.assign(r, { html: "" });
    const nome = (DB.conta && DB.conta.restaurante) || "";
    return Object.assign(r, { html: pa.innerHTML.length, nome, temNome: !!nome && pa.textContent.includes(nome),
      imgs: pa.querySelectorAll("img").length, logos: pa.querySelectorAll(".pg-logo").length,
      rodape: /Flow by Lidera|Gerado em/.test(pa.textContent), tfootVazio: [...pa.querySelectorAll("tfoot")].every((t) => t.textContent.trim() === "") });
  }, chamada);
}

async function sessao(largura) {
  const rot = `${largura}`;
  const s = await abrir(largura); const { pag } = s;
  const prep = await pag.evaluate(() => (Object.values(DB.insumos).find((i) => i && i.tipo === "preparado" && (i.comps || []).length) || {}).id);
  checa(prep, `${rot}: o preview não tem preparado com ingredientes`);
  const ficha = await pag.evaluate(() => Object.keys(DB.fichas)[0]);
  checa(ficha, `${rot}: o preview não tem ficha técnica`);
  const chamadas = {
    "ficha técnica": `draftFichaId='${ficha}'; imprimirFicha()`,
    "ficha do preparado": `imprimirPreparado('${prep}')`,
    "contagem física": `imprimirContagem()`,
    "posição do estoque": `go('estoque'); estPosImprimir()`,
    "relatório da tela": `go('dashboard'); imprimirTela()`,
    "desperdício": `imprimirDesperdicio()`,
  };
  // com logo cadastrada (a do preview) a folha NÃO leva logo e leva o nome
  checa(await pag.evaluate(() => /^data:image\//.test(DB.conta.logo || "")), `${rot}: o preview devia ter logo em conta.logo`);
  checa(await pag.evaluate(() => !!(DB.conta.restaurante || "").trim()), `${rot}: o preview devia ter o nome do restaurante`);
  for (const [nome, c] of Object.entries(chamadas)) {
    await pag.waitForTimeout(150);
    const f = await folha(pag, c);
    checa(!f.erro && f.html, `${rot}: ${nome} não montou a folha (${JSON.stringify(f)})`);
    checa(f.temNome, `${rot}: ${nome} sem o nome do restaurante (${JSON.stringify(f)})`);
    checa(f.imgs === 0 && f.logos === 0, `${rot}: ${nome} ainda leva logo/imagem (${JSON.stringify(f)})`);
    checa(!f.rodape && f.tfootVazio, `${rot}: ${nome} ganhou rodapé (${JSON.stringify(f)})`);
    await pag.waitForTimeout(1600);   // deixa o afterprint de segurança limpar a folha
  }
  // sem logo cadastrada: igual
  await pag.evaluate(() => { DB.conta.logo = ""; });
  for (const [nome, c] of Object.entries(chamadas)) {
    const f = await folha(pag, c);
    checa(f.html && f.temNome && f.imgs === 0 && f.logos === 0, `${rot}: ${nome} sem logo cadastrada (${JSON.stringify(f)})`);
    await pag.waitForTimeout(1600);
  }
  await pag.evaluate((l) => { DB.conta.logo = l; }, LOGO_FICT);

  // emulateMedia print: a folha visível na impressão não mostra imagem e mostra o nome
  await pag.evaluate(() => { window.print = () => {}; imprimirContagem(); });
  await pag.emulateMedia({ media: "print" });
  const imp = await pag.evaluate(() => { const pa = document.getElementById("printArea"); const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== "none"; }; return { imgs: [...pa.querySelectorAll("img")].filter(vis).length, nome: pa.textContent.includes(DB.conta.restaurante) }; });
  checa(imp.imgs === 0 && imp.nome, `${rot}: em media print a folha tem logo ou não tem o nome (${JSON.stringify(imp)})`);
  await pag.emulateMedia({ media: "screen" });
  await pag.waitForTimeout(1600);

  // Dados do negócio grava em conta.logo
  await pag.evaluate(() => dnAbrir()); await pag.waitForTimeout(300);
  if (await pag.locator("#dn_todas").count()) { await pag.click("#dn_todas"); await pag.waitForTimeout(200); }   // seções recolhidas (#108)
  checa(await pag.locator(".dn-logo img[src^='data:image'], #dn_identidade img[src^='data:image']").count() >= 1, `${rot}: Dados do negócio não mostra a logo de conta.logo`);
  await pag.locator(".dn-logo input[type=file], #dn_identidade input[type=file]").first().setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await pag.waitForTimeout(1200);
  checa(await pag.evaluate(() => /^data:image\//.test(DB.conta.logo || "") && DB.conta.logo.indexOf("PHN2Zy") < 0 && !("logoEmbutida" in DB.conta)), `${rot}: o logo enviado não ficou em conta.logo`);

  // avatar nos cartões das unidades e na Gestão de Projetos
  const av = await pag.evaluate(() => typeof orgAvatarHTML === "function" && /org-av/.test(orgAvatarHTML("Restaurante Demo", "", 40)) && /<img/.test(orgAvatarHTML("Restaurante Demo", "data:image/png;base64,AAAA", 40)));
  checa(av, `${rot}: avatar com logo ou iniciais`);
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral (${await sobra(pag)}px)`);
  await pag.evaluate((l) => { DB.conta.logo = l; window.print = () => {}; imprimirContagem(); }, LOGO_FICT);
  await pag.setViewportSize({ width: largura, height: 1200 });
  await pag.evaluate(() => { const pa = document.getElementById("printArea"); pa.style.cssText = "display:block;position:absolute;top:0;left:0;width:794px;background:#fff;z-index:99999"; });
  await pag.locator("#printArea").screenshot({ path: join(PRINTS, `folha-logo-${largura}.png`) });
  await fechar(s, rot);
}

for (const l of [1280, 390]) await sessao(l);
await nav.close();
srv.close();
if (falhas.length) { console.error("folha-logo: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`folha-logo: ok (prints em ${PRINTS})`);
