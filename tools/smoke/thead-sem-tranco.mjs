// Teste do tranco do cabeçalho de tabela ao rolar a tela (pedido de cliente, 18/12/2026).
// Tabela mais larga que o cartão (rola de lado: Folha, Ponto de equilíbrio, Fluxo de Caixa em tela estreita) não pode usar
// position:sticky no <thead>, porque o invólucro que rola de lado prende o sticky nele. No Chrome o thead desce por uma animação
// ligada à rolagem; em navegador sem ela (Safari até o 18, Firefox) descia por JS a cada rolagem: o cabeçalho subia junto com as
// linhas e voltava no quadro seguinte. Agora, nesses navegadores, uma cópia do thead fica presa por sticky (thfFlut).
//
// O teste abre o Flow dizendo ao app que o navegador NÃO tem animação ligada à rolagem (CSS.supports devolve falso, o mesmo que
// o Safari antigo e o Firefox respondem) e rola como a pessoa rola, a roda do mouse em passos de 40 px. A cada evento de rolagem
// e a cada quadro mede o topo do cabeçalho que a pessoa vê:
//   - parado na rolagem, o cabeçalho não muda de lugar de um quadro para o outro (antes: subia até 40 px e voltava);
//   - depois de preso, fica no mesmo ponto em todas as medidas, logo abaixo das abas e da barra de filtros;
//   - as colunas do cabeçalho preso alinhadas com as da linha logo abaixo, também depois de rolar a tabela de lado;
//   - o cabeçalho por cima das linhas (elementFromPoint), clique nele vale no cabeçalho de verdade;
//   - a barra de filtros presa continua lá (Folha, Fluxo).
// Com a animação ligada à rolagem (Chrome de hoje) nada muda: não aparece cópia e também não há tranco.
// Em 390 px nada é preso: sem cópia e sem rolagem lateral da página. Sem erro de JS e sem chamada ao banco.
// Tabela com campo de filtro na própria linha de títulos não ganha cópia (a cópia teria um campo morto): é só relatada.
//
//   python3 ../preview_build.py && node thead-sem-tranco.mjs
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
const BASE = process.env.FLOW_URL || `http://127.0.0.1:${srv.address().port}`;
const falhas = [], relatorio = [];
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
function checa(cond, msg) { if (!cond) falhas.push(msg); }

async function abrir(largura, semAnim) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: 800 }, ...(largura <= 640 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  // o navegador "sem animação ligada à rolagem": é o que o Safari até o 18 e o Firefox respondem ao CSS.supports
  if (semAnim) await pag.addInitScript(() => { const o = CSS.supports.bind(CSS); CSS.supports = (a, b) => (/animation-(timeline|range)/.test(String(a)) ? false : o(a, b)); });
  await pag.goto(BASE + "/");   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => document.querySelector("#view") && document.querySelector("#view").children.length, null, { timeout: 30000 });
  await pag.waitForTimeout(1500);
  await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
  return { ctx, pag, erros, banco };
}
async function tela(pag, hash) {
  await pag.evaluate((h) => { location.hash = h; }, hash);
  await pag.waitForTimeout(900);
  await pag.evaluate(() => { const c = document.querySelector(".content"); if (c) c.scrollTop = 0; document.getElementById("view").scrollTop = 0; document.scrollingElement.scrollTop = 0; });
  await pag.waitForTimeout(300);
}

// a tabela larga da tela (a 1ª com thf-larga) e o cabeçalho que a pessoa vê (a cópia presa, se houver)
const INSTALA = () => {
  const v = document.getElementById("view");
  const tabela = () => [...v.querySelectorAll("table.thf-larga")].find((t) => t.offsetParent && t.dataset.thf !== "nao");
  const rolador = () => { const c = v.closest(".content"); return innerWidth <= 900 ? document.scrollingElement : c; };
  window.__tab = tabela;
  window.__rec = []; window.__on = true;
  const tira = (q) => { const t = tabela(); if (!t) return; const r = rolador(), cab = t._thfFlut ? t._thfFlut.querySelector("thead") : t.tHead;
    window.__rec.push({ q, st: Math.round(r.scrollTop), cab: Math.round(cab.getBoundingClientRect().top * 10) / 10, tab: Math.round(t.getBoundingClientRect().top * 10) / 10 }); };
  document.addEventListener("scroll", () => { if (window.__on) tira("rolagem"); }, true);
  const laco = () => { if (!window.__on) return; tira("quadro"); requestAnimationFrame(laco); }; requestAnimationFrame(laco);
};
const ESTADO = () => {
  const t = window.__tab(); if (!t) return null;
  const f = t._thfFlut, cab = f ? f.querySelector("thead") : t.tHead, h = cab.getBoundingClientRect();
  const ths = [...cab.rows[cab.rows.length - 1].cells];
  const linha = [...t.tBodies].flatMap((b) => [...b.rows]).find((tr) => { const b = tr.getBoundingClientRect(); return b.top >= h.bottom - 1 && tr.cells.length === ths.length && tr.offsetParent; });
  const inv = t.parentElement.closest(".scroll-x,.folha-scroll") || t.parentElement, ir = inv.getBoundingClientRect();
  const desalinhadas = linha ? ths.map((th, i) => { const a = th.getBoundingClientRect(), b = linha.cells[i].getBoundingClientRect(); return Math.abs(a.left - b.left) > 1.5 || Math.abs(a.right - b.right) > 1.5 ? (th.textContent.trim() || i) : null; }).filter((x) => x !== null) : ["sem linha para comparar"];
  const cx = Math.min(Math.max(ir.left + 30, 1), innerWidth - 2), cy = h.top + Math.min(h.height / 2, 10);
  const el = document.elementFromPoint(cx, cy);
  const barras = [...document.querySelectorAll(".thf-barra")].filter((b) => b.offsetParent && b.parentElement.contains(t)).map((b) => b.getBoundingClientRect()).sort((a, b) => a.top - b.top);
  const abas = [...document.querySelectorAll("#view>.aba-fixa")].filter((b) => b.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING).map((b) => b.getBoundingClientRect().bottom);
  const rol = innerWidth <= 900 ? null : document.querySelector(".content");
  const base = barras.length ? barras[barras.length - 1].bottom : abas.length ? Math.max(...abas) : rol ? rol.getBoundingClientRect().top : (document.querySelector(".topbar") || { offsetHeight: 0 }).offsetHeight;
  return { copia: !!f, campos: !!t.tHead.querySelector("input,select,textarea,.msel"), cabTop: Math.round(h.top), esperado: Math.round(base), barras: barras.length,
    porCima: !!(el && cab.contains(el)), noPonto: el ? el.tagName + "." + String(el.className).slice(0, 30) : "nada", desalinhadas, rolaLado: inv.scrollWidth - inv.clientWidth,
    fundo: getComputedStyle(ths[0]).backgroundColor, tabTop: Math.round(t.getBoundingClientRect().top) };
};
const opaco = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ""); if (!m) return false; const p = m[1].split(",").map((x) => parseFloat(x)); return p.length < 4 || p[3] >= 0.99; };

async function rolaEConfere(pag, rot, querBarra, semAnim) {
  const tem = await pag.evaluate(() => !![...document.querySelectorAll("#view table.thf-larga")].find((t) => t.offsetParent && t.dataset.thf !== "nao"));
  if (!tem) return null;
  await pag.evaluate(INSTALA);
  const p = await pag.evaluate(() => { const v = document.getElementById("view").getBoundingClientRect(); return { x: Math.max(v.left + 6, 6), y: 520 }; });
  await pag.mouse.move(p.x, p.y);
  for (let i = 0; i < 45; i++) { await pag.mouse.wheel(0, 40); await pag.waitForTimeout(34); }
  for (let i = 0; i < 12; i++) { await pag.mouse.wheel(0, -40); await pag.waitForTimeout(34); }
  for (let i = 0; i < 12; i++) { await pag.mouse.wheel(0, 40); await pag.waitForTimeout(34); }
  await pag.waitForTimeout(350);
  const rec = await pag.evaluate(() => { window.__on = false; return window.__rec; });
  const e = await pag.evaluate(ESTADO);
  if (semAnim && e.campos) { relatorio.push(`${rot}: cabeçalho com campo de filtro, sem cópia (caminho antigo), não medido`); return e; }
  // 1) tranco: com a rolagem parada entre duas medidas seguidas, o cabeçalho não pode mudar de lugar
  const trancos = [];
  for (let i = 1; i < rec.length; i++) { const a = rec[i - 1], b = rec[i]; if (a.st === b.st && Math.abs(a.cab - b.cab) > 1) trancos.push(`rolagem em ${b.st}px: topo ${a.cab} → ${b.cab}`); }
  checa(!trancos.length, `${rot}: o cabeçalho deu ${trancos.length} tranco(s) ao rolar (ex.: ${trancos.slice(0, 2).join("; ")})`);
  // 2) preso: enquanto a tabela está bem acima do ponto de prender, o cabeçalho fica num ponto só
  const presas = rec.filter((s) => s.tab < e.esperado - 60 && s.q === "quadro");
  const pontos = [...new Set(presas.map((s) => Math.round(s.cab)))];
  checa(presas.length > 5, `${rot}: a tabela não rolou o bastante para prender o cabeçalho (${presas.length} medidas)`);
  checa(pontos.length <= 1, `${rot}: o cabeçalho preso mudou de lugar durante a rolagem (${pontos.join(", ")})`);
  checa(Math.abs(e.cabTop - e.esperado) <= 2, `${rot}: cabeçalho preso em ${e.cabTop}, esperado ${e.esperado} (abaixo das abas e da barra de filtros)`);
  checa(e.porCima, `${rot}: o cabeçalho não está por cima das linhas (no ponto: ${e.noPonto})`);
  checa(opaco(e.fundo), `${rot}: fundo do cabeçalho preso não é opaco (${e.fundo})`);
  checa(!e.desalinhadas.length, `${rot}: colunas desalinhadas do cabeçalho preso: ${e.desalinhadas.join(", ")}`);
  if (querBarra) checa(e.barras > 0, `${rot}: sem a barra de filtros presa`);
  checa(e.copia === !!semAnim, `${rot}: ${semAnim ? "sem a cópia presa do cabeçalho" : "apareceu a cópia do cabeçalho num navegador que não precisa dela"}`);
  // 3) rolar a tabela de lado: a cópia acompanha e segue alinhada
  if (e.rolaLado > 20) {
    await pag.evaluate(() => { const t = window.__tab(), inv = t.parentElement.closest(".scroll-x,.folha-scroll") || t.parentElement; inv.scrollLeft = Math.min(140, inv.scrollWidth - inv.clientWidth); });
    await pag.waitForTimeout(250);
    const e2 = await pag.evaluate(ESTADO);
    checa(!e2.desalinhadas.length, `${rot}: depois de rolar de lado, colunas desalinhadas: ${e2.desalinhadas.join(", ")}`);
    checa(Math.abs(e2.cabTop - e.cabTop) <= 1, `${rot}: rolar de lado tirou o cabeçalho do lugar (${e.cabTop} → ${e2.cabTop})`);
  }
  // 4) clique na cópia vale no cabeçalho de verdade
  if (semAnim) {
    const clicou = await pag.evaluate(() => { const t = window.__tab(), f = t._thfFlut; if (!f) return null; let n = 0; const real = t.tHead.rows[t.tHead.rows.length - 1].cells[0]; const ouv = () => { n++; }; real.addEventListener("click", ouv);
      f.querySelector("thead").rows[t.tHead.rows.length - 1].cells[0].click(); real.removeEventListener("click", ouv); return n; });
    checa(clicou === 1, `${rot}: clique na cópia do cabeçalho não chegou ao cabeçalho de verdade (${clicou})`);
  }
  relatorio.push(`${rot}: ${rec.length} medidas, ${trancos.length} tranco(s), preso em ${e.cabTop}px${e.copia ? " (cópia)" : ""}${e.barras ? ", com barra" : ""}`);
  return e;
}

const TELAS = [
  ["#/folha", "Folha de Pagamento", true, true],
  ["#/financeiro/ponto-de-equilibrio", "Ponto de equilíbrio", false, true],
  ["#/financeiro/fluxo-de-caixa", "Fluxo de Caixa", true, false],
  ["#/financeiro/lancamentos", "Lançamentos realizados", false, false, "realizados"],
];
for (const semAnim of [true, false]) {
  for (const largura of [1280, 1024]) {
    const { ctx, pag, erros, banco } = await abrir(largura, semAnim);
    let medidas = 0;
    for (const [hash, nome, querBarra, obrig, extra] of TELAS) {
      await tela(pag, hash);
      if (extra === "realizados") { await pag.evaluate(() => { const b = [...document.querySelectorAll("#view .subabas [role=tab]")].find((x) => /Realizad/.test(x.textContent)); if (b) b.click(); }); await pag.waitForTimeout(700); }
      const rot = `${nome} ${largura}px ${semAnim ? "sem animação de rolagem" : "com animação de rolagem"}`;
      const e = await rolaEConfere(pag, rot, querBarra, semAnim);
      if (!e) { checa(!obrig, `${rot}: era para ter tabela larga no restaurante fictício`); continue; }
      medidas++;
      if (semAnim && /Folha/.test(nome)) await pag.screenshot({ path: join(PRINTS, `thead-sem-tranco-folha-${largura}.png`) });
    }
    checa(medidas >= 2, `${largura}px: só ${medidas} tela(s) com tabela larga conferida(s)`);
    checa(!erros.length, `${largura}px: erro de JavaScript: ${erros[0]}`);
    checa(!banco.length, `${largura}px: requisição ao Supabase: ${banco[0]}`);
    await ctx.close();
  }
}
// celular: nada preso, nenhuma cópia, sem rolagem lateral da página
{
  const { ctx, pag, erros } = await abrir(390, true);
  for (const [hash, nome] of TELAS) {
    await tela(pag, hash);
    const m = await pag.evaluate(() => ({ copias: document.querySelectorAll(".thf-flut").length, lado: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
    checa(m.copias === 0, `${nome} 390px: apareceu cópia de cabeçalho no celular`);
    checa(!m.lado, `${nome} 390px: rolagem lateral na página`);
  }
  checa(!erros.length, `390px: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await nav.close(); srv.close();
console.log("Telas:");
for (const l of relatorio) console.log("  " + l);
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: cabeçalho de tabela larga sem tranco ao rolar (com e sem animação ligada à rolagem, 1280, 1024 e 390 px)");
