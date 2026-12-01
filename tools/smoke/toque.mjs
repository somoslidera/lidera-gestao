// Teste dos alvos de toque e cortes da issue #83, no celular (390 e 375 px, com toque) e na grade de fichas (1024 px):
//  - setas ‹ › do topo e o "Início" do caminho; "⚙ Produzir" e "Receita" (Produção); Hoje / Esta semana / 7 dias /
//    30 dias (Fluxo de Caixa); o × do comprado (Lista de Compras); o ✕ dos custos fixos; o ✕ da reposição (Buffet do dia):
//    todos com pelo menos 38 px de altura e de largura;
//  - janela Nova movimentação: a barra de tipos (Saída, Entrada, Perda, Ajuste, Transferir) cabe inteira na janela;
//  - Fichas Técnicas em 1024 px: com os selos (Revenda/Dose + CMV), o nome do cartão tem pelo menos 140 px;
//  - sem rolagem lateral e sem erro de JS. No computador (1280 px) os botões continuam do tamanho de antes.
//
//   python3 ../preview_build.py && node toque.mjs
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
const checa = (c, m) => { if (!c) falhas.push(m); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

// [endereço, nome, seletor CSS ou /texto/ dos alvos, quantos no mínimo]
const ALVOS = [
  ["#/estoque/posicao", "setas do topo", "#rnVoltar,#rnAvancar", 2],
  ["#/estoque/posicao", "Início do caminho", "toque:.rota-trilha a", 1],   // área de toque (::after), sem aumentar o topo
  ["#/estoque/producao", "Produzir / Receita", "/^(⚙ Produzir|Receita)$/", 2],
  ["#/financeiro/fluxo-de-caixa", "atalhos do Fluxo", "/^(Hoje|Esta semana|7 dias|30 dias)$/", 4],
  ["#/estoque/lista-de-compras", "× do comprado", ".est-compra-x", 1],
  ["#/financeiro/custos-fixos", "✕ dos custos fixos", "button.mini-del", 4],
  ["#/buffet", "✕ da reposição", ".bd-chip button", 1],
];
const MEDE = (sel) => {
  // "toque:<seletor>": mede a área que responde ao dedo (pontos a 19 px do centro, nas 4 direções), não a caixa desenhada
  if (sel.startsWith("toque:")) return [...document.querySelectorAll(sel.slice(6))].filter((e) => e.offsetParent).map((e) => {
    const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const acerta = (x, y) => { const h = document.elementFromPoint(x, y); return !!(h && (h === e || e.contains(h))); };
    const meiaW = Math.max(18.5, r.width / 2 - 1);
    return { t: e.textContent.trim().slice(0, 16), w: acerta(cx - meiaW, cy) && acerta(cx + meiaW, cy) ? Math.max(38, r.width) : r.width, h: acerta(cx, cy - 18.5) && acerta(cx, cy + 18.5) ? 38 : r.height };
  });
  const els = sel.startsWith("/")
    ? [...document.querySelectorAll("#view button, #view a")].filter((e) => new RegExp(sel.slice(1, -1)).test(e.textContent.trim()))
    : [...document.querySelectorAll(sel)];
  return els.filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { t: (e.textContent || e.title).trim().slice(0, 16), w: r.width, h: r.height }; });
};
const lateral = () => document.documentElement.scrollWidth > document.documentElement.clientWidth;

async function abrir(largura) {
  const movel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: movel ? 844 : 900 }, deviceScaleFactor: movel ? 2 : 1, ...(movel ? { isMobile: true, hasTouch: true } : {}) });
  const pag = await ctx.newPage(); const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício: buffet, custos fixos, comprado na Lista)
  await pag.waitForFunction(() => typeof DB === "object" && DB && DB._previewMock);
  return { ctx, pag, erros };
}
async function ir(pag, rota) { await pag.goto(BASE + "/" + rota, { waitUntil: "load" }); await pag.waitForTimeout(900); }   // demo: mock (mesma sessão)

for (const largura of [390, 375]) {
  const { ctx, pag, erros } = await abrir(largura);
  for (const [rota, nome, sel, min] of ALVOS) {
    await ir(pag, rota);
    const m = await pag.evaluate(MEDE, sel);
    const L = `${largura}px ${nome}`;
    checa(m.length >= min, `${L}: achei ${m.length} (esperava ${min} ou mais)`);
    const peq = m.filter((x) => x.h < 37.5 || x.w < 37.5);
    checa(!peq.length, `${L}: menor que 38 px: ${peq.map((x) => `"${x.t}" ${Math.round(x.w)}×${Math.round(x.h)}`).join(", ")}`);
    checa(!(await pag.evaluate(lateral)), `${L}: rolagem lateral`);
  }
  // topo: setas e título cabem
  await ir(pag, "#/estoque/posicao");
  const topo = await pag.evaluate(() => { const t = document.querySelector(".topbar"); return { cabe: t.scrollWidth <= t.clientWidth + 1, h: t.getBoundingClientRect().height }; });
  checa(topo.cabe, `${largura}px: o topo passa da largura com as setas maiores`);
  checa(topo.h <= 106, `${largura}px: o topo cresceu (${topo.h} px; na main, 105 px)`);
  if (largura === 390) await pag.screenshot({ path: join(PRINTS, `toque-topo-${largura}.png`), clip: { x: 0, y: 0, width: largura, height: 160 } });
  // janela Nova movimentação
  await ir(pag, "#/estoque/movimentacoes");
  await pag.evaluate(() => estMovModal());
  await pag.waitForTimeout(500);
  const mov = await pag.evaluate(() => {
    const bar = document.querySelector(".modal .pill-filter"); const m = document.querySelector(".modal");
    const rm = m.getBoundingClientRect();
    return { n: bar.querySelectorAll("button").length, fora: [...bar.querySelectorAll("button")].filter((b) => { const r = b.getBoundingClientRect(); return r.left < rm.left - 0.5 || r.right > rm.right + 0.5; }).map((b) => b.textContent.trim()),
      rola: bar.scrollWidth > bar.clientWidth + 1, baixos: [...bar.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().height < 37.5).length };
  });
  checa(mov.n >= 4, `${largura}px movimentação: barra de tipos com ${mov.n} botões`);
  checa(!mov.fora.length && !mov.rola, `${largura}px movimentação: tipos cortados: ${mov.fora.join(", ") || "barra rola de lado"}`);
  checa(!mov.baixos, `${largura}px movimentação: ${mov.baixos} tipos com menos de 38 px`);
  if (largura === 390) await pag.screenshot({ path: join(PRINTS, `toque-movimentacao-${largura}.png`) });
  checa(!erros.length, `${largura}px: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}

// Fichas em 1024 px: o nome não fica espremido pelos selos
{
  const { ctx, pag, erros } = await abrir(1024);
  await ir(pag, "#/fichas-tecnicas");
  const f = await pag.evaluate(() => [...document.querySelectorAll(".fcard")].filter((c) => c.querySelectorAll(".fcard-badge").length >= 2)
    .map((c) => ({ nome: c.querySelector(".fcard-nm").textContent.trim(), w: c.querySelector(".fcard-nm").getBoundingClientRect().width, top: c.querySelector(".fcard-top").scrollWidth <= c.querySelector(".fcard-top").clientWidth + 1 })));
  checa(f.length >= 1, `1024px fichas: nenhum cartão com 2 selos (revenda + CMV) no restaurante fictício`);
  const espremidos = f.filter((x) => x.w < 140);
  checa(!espremidos.length, `1024px fichas: nome espremido: ${espremidos.map((x) => `${x.nome} (${Math.round(x.w)} px)`).join(", ")}`);
  checa(f.every((x) => x.top), `1024px fichas: selos passam da borda do cartão`);
  await pag.screenshot({ path: join(PRINTS, `toque-fichas-1024.png`) });
  checa(!erros.length, `1024px: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
// computador: os botões do Fluxo e da Produção não mudam de tamanho
{
  const { ctx, pag } = await abrir(1280);
  await ir(pag, "#/financeiro/fluxo-de-caixa");
  const m = await pag.evaluate(MEDE, "/^(Hoje|Esta semana|7 dias|30 dias)$/");
  checa(m.length === 4 && m.every((x) => x.h < 34), `1280px: atalhos do Fluxo mudaram no computador (${m.map((x) => Math.round(x.h)).join(",")})`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("toque: FALHOU"); falhas.forEach((f) => console.log(" - " + f)); process.exit(1); }
console.log("toque: ok (alvos da #83 com 38 px ou mais em 390 e 375 px, tipos da movimentação inteiros, nome da ficha folgado em 1024 px)");
