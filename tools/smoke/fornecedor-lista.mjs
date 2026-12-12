// Fornecedor da nota (Financeiro → Lançar nota): lista própria no lugar da datalist; abre ao focar, clicar e digitar,
// busca sem acento, setas + Enter escolhem, Esc fecha só a lista, texto livre vale. 1280 e 390 px.
//
//   python3 ../preview_build.py && node fornecedor-lista.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "../../_site");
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
await mkdir(resolve(dirname(fileURLToPath(import.meta.url)), "prints"), { recursive: true });
function checa(cond, msg) { if (!cond) falhas.push(msg); return cond; }
const janelaParada = (pag) => pag.waitForFunction(() => { const m = document.querySelector("#modalRoot .modal"); return !!m && m.getAnimations().length === 0; });
const PRINTS = resolve(dirname(fileURLToPath(import.meta.url)), "prints");

async function rodar(largura) {
  const L = `${largura}px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  await pag.evaluate(() => { go("financeiro"); lancarModal(); });
  await janelaParada(pag);
  const campo = pag.locator('.modal input[placeholder="opcional"]').first();
  const total = await pag.evaluate(() => (DB.fin.fornecedores || []).length);
  checa(total > 3, `${L}: demo sem fornecedores`);
  const itens = () => pag.locator("#estSug .est-sug-i").count();
  checa(await pag.evaluate(() => !document.querySelector("datalist#lm_forn")), `${L}: ainda há datalist do fornecedor`);
  // foco abre com tudo
  await campo.click();
  checa((await itens()) >= Math.min(total, 50), `${L}: foco não abriu a lista completa (${await itens()})`);
  // digitando sem acento/maiúscula filtra
  const nome = await pag.evaluate(() => (DB.fin.fornecedores.find((f) => /[áéíóúãõçÁÉÍÓÚ]/.test(f.nome)) || DB.fin.fornecedores[0]).nome);
  const sem = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().slice(0, 4);
  await campo.fill("");
  await campo.pressSequentially(sem, { delay: 30 });
  const n1 = await itens();
  checa(n1 >= 1 && n1 < total, `${L}: digitar "${sem}" não filtrou (${n1} de ${total})`);
  // não escolhe sozinho
  checa((await campo.inputValue()) === sem, `${L}: o campo mudou sozinho`);
  // setas + Enter escolhem
  await campo.press("ArrowDown"); await campo.press("Enter");
  const v = await campo.inputValue();
  checa(v !== sem && (await pag.evaluate(() => DB.fin.fornecedores.some((f) => f.nome)) ), `${L}: Enter não escolheu`);
  checa((await pag.evaluate(() => lancDraft[0].fornecedor)) === v, `${L}: rascunho não recebeu o fornecedor`);
  checa((await itens()) === 0, `${L}: lista não fechou ao escolher`);
  // campo preenchido: clicar mostra tudo e marca o atual
  await campo.click();
  checa((await itens()) >= Math.min(total, 50) && (await pag.locator("#estSug .cur").count()) === 1, `${L}: campo preenchido não mostrou tudo com o atual marcado`);
  // Esc fecha só a lista
  await campo.press("Escape");
  checa((await itens()) === 0 && (await pag.locator("#modalRoot .modal").count()) === 1, `${L}: Esc não fechou só a lista`);
  // texto livre vale
  await campo.fill("Fornecedor Novo Teste");
  await campo.press("Tab");
  checa((await pag.evaluate(() => lancDraft[0].fornecedor)) === "Fornecedor Novo Teste", `${L}: texto livre não valeu`);
  // lista dentro da tela
  await campo.fill("");
  await campo.click();
  const cx = await pag.evaluate(() => { const r = document.getElementById("estSug").getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight }; });
  checa(cx.l >= 0 && cx.r <= cx.w + 1 && cx.b <= cx.h + 1, `${L}: lista fora da tela ${JSON.stringify(cx)}`);
  if (largura < 600) await pag.screenshot({ path: join(PRINTS, "fornecedor-lista-390.png") });
  checa(!(await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), `${L}: rolagem lateral`);
  checa(!erros.length, `${L}: erros de página ${erros.join("|")}`);
  await ctx.close();
}
await rodar(1280);
await rodar(390);
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: lista própria de fornecedor");
