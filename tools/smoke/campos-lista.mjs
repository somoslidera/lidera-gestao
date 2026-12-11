// Campos de texto com lista (#317): clicar abre, digitar entra no campo, escolher preenche, campo preenchido reabre com tudo,
// Esc fecha só a lista, texto livre vale. Campos: Embalagem do produto, Fornecedor do 'comprado', Fornecedor da edição de lançamento. 1280 px (mouse) e 390 px (toque).
//
//   python3 ../preview_build.py && node campos-lista.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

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
const PRINTS = join(AQUI, "prints");
await mkdir(PRINTS, { recursive: true });
const checa = (c, m) => { if (!c) falhas.push(m); };
const parada = (pag) => pag.waitForFunction(() => { const m = document.querySelector("#modalRoot .modal"); return !!m && m.getAnimations().length === 0; });

// cada campo: como abrir e qual é o input
const CAMPOS = [
  { nome: "Produto → Embalagem", abre: "editInsumo(Object.keys(DB.insumos).find(k=>DB.insumos[k].tipo!=='preparado'))", sel: "#i_emb_nome" },
  { nome: "Lista de Compras → Fornecedor (comprado)", abre: "estCompraModal(Object.keys(DB.insumos).find(k=>DB.insumos[k].tipo!=='preparado'))", sel: "#cp_f" },
  { nome: "Lançamentos → Editar → Fornecedor", abre: "editLancamento(DB.lancamentos.find(l=>!l.nfe&&l.fornecedor||true).id)", sel: "#el_fornecedor" },
];

async function rodar(largura, toque) {
  const L = `${largura}px${toque ? " toque" : ""}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: toque, isMobile: toque });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  const itens = () => pag.locator("#estSug .est-sug-i").count();
  for (const c of CAMPOS) {
    await pag.evaluate(() => closeModal());
    await pag.evaluate(c.abre);
    await parada(pag);
    const campo = pag.locator(".modal " + c.sel);
    const tap = () => (toque ? campo.tap() : campo.click());
    const total = await pag.evaluate((s) => { const i = document.querySelector(".modal " + s); return document.getElementById(i.getAttribute("list") || i.dataset.ltxt).options.length; }, c.sel);
    checa(total >= 1, `${L} ${c.nome}: sem opções na demo`);
    // 1. clicar abre a lista (campo vazio)
    await campo.fill(""); await campo.blur();
    await tap();
    checa((await itens()) >= 1, `${L} ${c.nome}: clicar não abriu a lista`);
    // 2. digitar entra no campo e filtra
    await campo.fill("");
    await campo.pressSequentially("Zq", { delay: 20 });
    checa((await campo.inputValue()) === "Zq", `${L} ${c.nome}: não deixou digitar`);
    await campo.fill("");
    const inicial = await pag.evaluate((s) => { const i = document.querySelector(".modal " + s); return document.getElementById(i.getAttribute("list")||i.dataset.ltxt).options[0].value.slice(0, 2); }, c.sel);
    await campo.pressSequentially(inicial, { delay: 20 });
    checa((await itens()) >= 1, `${L} ${c.nome}: digitar não abriu a lista`);
    // 3. escolher: texto entra e a lista fecha
    await pag.locator("#estSug .est-sug-i").first().click();
    const v = await campo.inputValue();
    checa(v.length > 0 && (await itens()) === 0, `${L} ${c.nome}: escolher não preencheu/fechou`);
    // 4. campo preenchido: clicar de novo abre com tudo (não só o que combina) e marca o atual
    await tap();
    checa((await itens()) >= Math.min(total, 80), `${L} ${c.nome}: preenchido, clicar não mostrou tudo (${await itens()} de ${total})`);
    // 5. fechar (Esc só fecha a lista) e abrir de novo
    await campo.press("Escape");
    checa((await itens()) === 0 && (await pag.locator("#modalRoot .modal").count()) === 1, `${L} ${c.nome}: Esc não fechou só a lista`);
    await tap();
    checa((await itens()) >= 1, `${L} ${c.nome}: não reabriu`);
    // 6. texto livre vale
    await campo.fill("Texto livre 123");
    await campo.press("Tab");
    checa((await campo.inputValue()) === "Texto livre 123", `${L} ${c.nome}: texto livre perdido`);
    const cx = await pag.evaluate(() => { const b = document.getElementById("estSug"); return b ? 1 : 0; });
    checa(cx === 0, `${L} ${c.nome}: lista ficou aberta ao sair`);
    if (largura < 600 && toque && c === CAMPOS[1]) { await tap(); await pag.screenshot({ path: join(PRINTS, "campos-lista-390.png") }); }
  }
  checa(!(await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), `${L}: rolagem lateral`);
  checa(!erros.length, `${L}: erros de página ${erros.join("|")}`);
  await ctx.close();
}
await rodar(1280, false);
await rodar(390, true);
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: campos de texto com lista");
