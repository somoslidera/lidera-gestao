// Teste do cabeçalho fixo das tabelas (#125). Em 1280, 1440 e 1024 px, rolando com a roda do mouse por cima da tabela
// (rolagem de verdade: mede o getBoundingClientRect do thead contra o topo de quem rola):
//   - Posição (larga: rola dentro do próprio quadro, com a barra lateral à vista), Movimentações, Produtos, Fluxo de Caixa,
//     Lançamentos realizados (cabeçalho de 2 linhas, com os filtros),
//     Requisições, Histórico de compras e Folha: o <thead> fica no topo da área visível, por cima das linhas, com fundo opaco,
//     alinhado coluna a coluna com as linhas, e ganha a sombra (thf-preso) só depois de rolar;
//   - Posição: clicar num cabeçalho com ele grudado ordena (seta muda) e a rolagem fica onde estava;
//   - claro, escuro e o tema opcional Noite de gala: fundo do cabeçalho opaco e igual ao do cartão;
//   - tabela dentro de tabela (detalhe agrupado) não gruda; impressão: o thead volta a ser comum (position static);
//   - em 390 px nada muda: table.tc sem cabeçalho, nenhum thead sticky, .scroll-x com overflow-x auto, sem rolagem lateral.
// Sem erro de JS e sem chamada ao banco. Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node thead-fixo.mjs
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

async function abrir(largura, opts = {}) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: opts.altura || 800 }, ...(largura <= 640 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/");
  await pag.waitForFunction(() => document.querySelector("#view") && document.querySelector("#view").children.length, null, { timeout: 30000 });
  await pag.waitForTimeout(1200);
  await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
  return { ctx, pag, erros, banco };
}
async function tela(pag, hash, js) {
  await pag.evaluate((h) => { location.hash = h; }, hash);
  await pag.waitForTimeout(700);
  if (js) { await pag.evaluate(js); await pag.waitForTimeout(500); }
  await pag.evaluate(() => { document.getElementById("view").scrollTop = 0; document.scrollingElement.scrollTop = 0; document.querySelectorAll("#view .thf-alto").forEach((e) => { e.scrollTop = 0; }); });
  await pag.waitForTimeout(150);
}

// a maior tabela de #view (fora de tabela) e o retângulo visível de quem a rola
const MEDE = () => {
  const ts = [...document.querySelectorAll("#view table")].filter((t) => t.tHead && !t.parentElement.closest("table") && t.offsetParent);
  const t = ts.sort((a, b) => b.offsetHeight - a.offsetHeight)[0];
  if (!t) return null;
  let r = t.parentElement;
  while (r && r !== document.body) { const cs = getComputedStyle(r); if (/(auto|scroll)/.test(cs.overflowY) && r.scrollHeight > r.clientHeight + 2) break; r = r.parentElement; }
  const vis = r && r !== document.body ? r.getBoundingClientRect() : { top: 0, bottom: innerHeight };
  const h = t.tHead.getBoundingClientRect(), tb = t.getBoundingClientRect();
  const ths = [...t.tHead.rows[t.tHead.rows.length - 1].cells];
  // primeira linha do corpo que está visível logo abaixo do cabeçalho
  const linha = [...t.tBodies].flatMap((b) => [...b.rows]).find((tr) => { const b = tr.getBoundingClientRect(); return b.top >= h.bottom - 1 && tr.cells.length === ths.length && tr.offsetParent; });
  const desalinhadas = linha ? ths.map((th, i) => { const a = th.getBoundingClientRect(), b = linha.cells[i].getBoundingClientRect(); return Math.abs(a.left - b.left) > 1.5 || Math.abs(a.right - b.right) > 1.5 ? (th.textContent.trim() || i) : null; }).filter((x) => x !== null) : ["sem linha"];
  const cx = Math.min(Math.max(h.left + 30, 1), innerWidth - 2), cy = h.top + Math.min(h.height / 2, 10);
  const el = document.elementFromPoint(cx, cy);
  const fundo = getComputedStyle(ths[0]).backgroundColor;
  const card = t.closest(".card") ? getComputedStyle(t.closest(".card")).backgroundColor : null;
  return {
    alturaTab: Math.round(tb.height), visTop: Math.round(vis.top), visBottom: Math.round(vis.bottom),
    cabTop: Math.round(h.top), tabTop: Math.round(tb.top), cabPorCima: !!(el && t.tHead.contains(el)), noPonto: el ? el.tagName + "." + el.className : "nada",
    preso: t.classList.contains("thf-preso"), desalinhadas, fundo, card, rola: r && r !== document.body ? (r.id || r.className) : "página",
    sticky: getComputedStyle(t.tHead).position,
    fimQuadro: !!(r && r.classList && r.classList.contains("thf-alto") && r.scrollTop >= r.scrollHeight - r.clientHeight - 1),
    quadro: r && r.classList && r.classList.contains("thf-alto") ? r.scrollTop : null,
  };
};
const opaco = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ""); if (!m) return false; const p = m[1].split(",").map((x) => parseFloat(x)); return p.length < 4 || p[3] >= 0.99; };

// roda do mouse por cima da tabela, como a pessoa faz, até a tabela ter subido 300 px além do topo da área visível
async function rolaPorCima(pag) {
  const box = await pag.evaluate(() => {
    const ts = [...document.querySelectorAll("#view table")].filter((t) => t.tHead && !t.parentElement.closest("table") && t.offsetParent);
    const t = ts.sort((a, b) => b.offsetHeight - a.offsetHeight)[0];
    if (t.getBoundingClientRect().top > innerHeight - 200) t.scrollIntoView({ block: "center" });
    const r = t.getBoundingClientRect(); return { x: r.left + Math.min(r.width / 2, 300), y: Math.min(Math.max(r.top + 80, 120), innerHeight - 60) };
  });
  await pag.waitForTimeout(150);
  await pag.mouse.move(box.x, box.y);
  for (let i = 0; i < 40; i++) {
    await pag.mouse.wheel(0, 120); await pag.waitForTimeout(40);
    const m = await pag.evaluate(MEDE); if (m.tabTop < m.visTop - 300 || m.fimQuadro) break;
  }
  await pag.waitForTimeout(250);
}

const TELAS = [
  ["#/estoque/posicao", "posição"], ["#/estoque/movimentacoes", "movimentações"], ["#/produtos", "produtos"],
  ["#/financeiro/fluxo-de-caixa", "fluxo de caixa"], ["#/financeiro/lancamentos", "lançamentos realizados (cabeçalho de 2 linhas, com filtros)", "lancAba='feitos';viewFinanceiro()"], ["#/estoque/requisicoes", "requisições"], ["#/estoque/historico-de-compras", "histórico de compras"], ["#/folha", "folha"],
];

for (const largura of [1280, 1440, 1024]) {
  const { ctx, pag, erros, banco } = await abrir(largura);
  for (const [h, nome, js] of TELAS) {
    await tela(pag, h, js);
    const antes = await pag.evaluate(MEDE);
    if (!antes) { checa(false, `${largura} ${nome}: sem tabela`); continue; }
    if (antes.alturaTab < 700) { checa(!/lançamentos/.test(nome), `${largura} ${nome}: tabela curta (${antes.alturaTab} px), o teste não rolou`); continue; }
    checa(!antes.preso, `${largura} ${nome}: sombra antes de rolar`);
    await rolaPorCima(pag);
    const m = await pag.evaluate(MEDE);
    checa(m.tabTop < m.visTop - 50, `${largura} ${nome}: a tabela não rolou (topo ${m.tabTop}, área ${m.visTop})`);
    checa(Math.abs(m.cabTop - m.visTop) <= 2, `${largura} ${nome}: cabeçalho fora do topo (cabeçalho ${m.cabTop}, área visível ${m.visTop}, rola ${m.rola})`);
    checa(m.cabPorCima, `${largura} ${nome}: cabeçalho coberto pelas linhas (${m.noPonto})`);
    checa(m.preso, `${largura} ${nome}: sem a sombra com o cabeçalho grudado`);
    checa(!m.desalinhadas.length, `${largura} ${nome}: colunas desalinhadas: ${m.desalinhadas.join(", ")}`);
    checa(opaco(m.fundo), `${largura} ${nome}: fundo do cabeçalho transparente (${m.fundo})`);
    if (largura === 1280 && nome === "posição") await pag.screenshot({ path: join(PRINTS, `thead-fixo-posicao-${largura}.png`) });
    if (largura === 1280 && nome === "fluxo de caixa") await pag.screenshot({ path: join(PRINTS, `thead-fixo-fluxo-${largura}.png`) });
  }

  // Posição (larga): a roda do mouse primeiro encosta o quadro no topo da área visível, só depois a tabela rola por dentro
  await tela(pag, "#/estoque/posicao");
  {
    const p0 = await pag.evaluate(() => { const w = document.querySelector("#view table.est-pos").closest(".thf-alto"); const r = w && w.getBoundingClientRect(); return w ? { x: r.left + 200, y: Math.min(r.top + 60, innerHeight - 40), off: r.top - document.getElementById("view").getBoundingClientRect().top } : null; });
    checa(!!p0, `${largura} posição: a tabela larga não ganhou o quadro com altura própria (thf-alto)`);
    if (p0) {
      checa(p0.off > 100, `${largura} posição: o quadro já começa no topo (${p0.off})`);
      await pag.mouse.move(p0.x, p0.y);
      const fora = [];
      for (let i = 0; i < 25; i++) {
        await pag.mouse.wheel(0, 100); await pag.waitForTimeout(40);
        const e = await pag.evaluate(() => { const w = document.querySelector("#view .thf-alto"), v = document.getElementById("view"); return { st: w.scrollTop, off: Math.round(w.getBoundingClientRect().top - v.getBoundingClientRect().top), resta: v.scrollHeight - v.clientHeight - v.scrollTop }; });
        // rolou por dentro com o quadro cortado em cima, ou abaixo do topo quando a página ainda podia subir
        if (e.st > 0 && (e.off < -2 || (e.off > 2 && e.resta > 1))) fora.push(`${e.st}@${e.off}`);
        if (e.st > 400) break;
      }
      const fim = await pag.evaluate(() => document.querySelector("#view .thf-alto").scrollTop);
      checa(!fora.length, `${largura} posição: a tabela rolou por dentro com o quadro fora do topo (${fora.slice(0, 3).join(", ")})`);
      checa(fim > 0, `${largura} posição: a roda do mouse não rolou a tabela por dentro`);
    }
  }

  // Posição: ordenar clicando no cabeçalho grudado
  await tela(pag, "#/estoque/posicao");
  await rolaPorCima(pag);
  const alvo = await pag.evaluate(() => { const t = document.querySelector("#view table.est-pos"); const th = [...t.tHead.querySelectorAll("th.th-sort")].find((x) => /produto/i.test(x.textContent)) || t.tHead.querySelector("th.th-sort"); const r = th.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, txt: th.textContent.trim() }; });
  const r0 = await pag.evaluate(MEDE);
  await pag.mouse.click(alvo.x, alvo.y); await pag.waitForTimeout(500);
  const depois = await pag.evaluate((txt) => { const t = document.querySelector("#view table.est-pos"); const th = [...t.tHead.querySelectorAll("th.th-sort")].find((x) => x.textContent.trim().replace(/[ ↑↓]+$/, "") === txt.replace(/[ ↑↓]+$/, "")); return th ? th.textContent.trim() : null; }, alvo.txt);
  const r1 = await pag.evaluate(MEDE);
  checa(depois && depois !== alvo.txt, `${largura} posição: clicar no cabeçalho grudado não ordenou (${alvo.txt} → ${depois})`);
  // a rolagem de dentro do quadro fica; a do #view pode andar 28 px em 1024 px, como já anda na main (não é deste PR)
  checa(Math.abs(r1.cabTop - r1.visTop) <= 2 && r1.cabPorCima && r1.quadro === r0.quadro, `${largura} posição: depois de ordenar, cabeçalho ou rolagem do quadro mudaram (quadro ${r0.quadro} → ${r1.quadro}, cabeçalho ${r1.cabTop}/${r1.visTop})`);

  // tabela dentro de tabela não gruda
  const aninhada = await pag.evaluate(() => { const t = document.querySelector("#view table"); const td = t.tBodies[0].rows[0].cells[0]; const d = document.createElement("table"); d.innerHTML = "<thead><tr><th>x</th></tr></thead><tbody><tr><td>1</td></tr></tbody>"; td.appendChild(d); const p = getComputedStyle(d.tHead).position; d.remove(); return p; });
  checa(aninhada === "static", `${largura}: tabela dentro de tabela com cabeçalho ${aninhada}`);

  // impressão: thead comum
  await pag.emulateMedia({ media: "print" });
  const imp = await pag.evaluate(() => [...document.querySelectorAll("#view table")].filter((t) => t.tHead).map((t) => getComputedStyle(t.tHead).position).filter((p) => p !== "static"));
  checa(!imp.length, `${largura}: na impressão o cabeçalho continua ${imp[0]}`);
  await pag.emulateMedia({ media: "screen" });

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

// claro, escuro e Noite de gala: fundo do cabeçalho opaco e igual ao do cartão
for (const [tema, escuro] of [["", false], ["", true], ["gala", false], ["gala", true]]) {
  const { ctx, pag, erros } = await abrir(1280);
  await pag.evaluate(([tm, esc]) => { if (tm) document.body.dataset.tema = tm; document.body.classList.toggle("dark", esc); }, [tema, escuro]);
  await tela(pag, "#/financeiro/fluxo-de-caixa");
  await rolaPorCima(pag);
  const m = await pag.evaluate(MEDE);
  const rot = `${tema || "atual"} ${escuro ? "escuro" : "claro"}`;
  checa(m.cabPorCima && Math.abs(m.cabTop - m.visTop) <= 2, `${rot}: cabeçalho do Fluxo fora do topo`);
  checa(opaco(m.fundo) && (!m.card || m.fundo === m.card), `${rot}: fundo do cabeçalho ${m.fundo}, cartão ${m.card}`);
  if (escuro && !tema) await pag.screenshot({ path: join(PRINTS, "thead-fixo-fluxo-escuro-1280.png") });
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

// 390 px: nada muda
{
  const { ctx, pag, erros, banco } = await abrir(390);
  for (const [h, nome, js] of TELAS) {
    await tela(pag, h, js);
    const m = await pag.evaluate(() => ({
      sticky: [...document.querySelectorAll("#view table")].filter((t) => t.tHead && getComputedStyle(t.tHead).position === "sticky").length,
      tcCab: [...document.querySelectorAll("#view table.tc")].filter((t) => t.tHead && getComputedStyle(t.tHead).display !== "none").length,
      sx: [...document.querySelectorAll("#view .scroll-x")].filter((e) => getComputedStyle(e).overflowX !== "auto").length,
      lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    checa(!m.sticky, `390 ${nome}: ${m.sticky} cabeçalho(s) sticky no celular`);
    checa(!m.tcCab, `390 ${nome}: table.tc com cabeçalho à vista`);
    checa(!m.sx, `390 ${nome}: .scroll-x sem overflow-x auto`);
    checa(!m.lateral, `390 ${nome}: rolagem lateral`);
    if (nome === "posição") await pag.screenshot({ path: join(PRINTS, "thead-fixo-posicao-390.png") });
  }
  checa(!erros.length, `390: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `390: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: cabeçalho fixo nas tabelas (1280, 1440, 1024, temas, impressão e 390 px)");
