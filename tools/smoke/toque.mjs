// Alvos de toque no celular (#83), contra o restaurante fictício do preview, em 390 e 375 px (e 1280 para conferir que
// o computador não muda). Mede a área que de fato responde ao dedo: do centro do controle, quantos pixels para cada lado
// ainda caem nele (document.elementFromPoint), o que conta a área estendida por ::before/::after e desconta o que estiver
// coberto por um vizinho. Cada item da lista tem de responder em 38 px ou mais nos dois eixos:
//  - setas ‹ › do topo e o link "Início" do caminho;
//  - Estoque › Produção: "Produzir" e "Receita";
//  - Financeiro › Fluxo de Caixa: setas e lista do período, botões "Ver por";
//  - Estoque › Lista de Compras: o × do "comprado";
//  - Buffet do dia: "Tirar esta reposição" e o botão de excluir (.mini-del, o mesmo que media 2×40 nos Custos Fixos);
//  - Estoque › Requisições › Nova requisição: "Separar" e × de "Itens a separar" ficam dentro da tela, sem rolagem lateral
//    (cartões no celular; em 768, 1024, 1180 e 1280 px a tabela cabe no cartão), e o aviso não cobre "Gerar lista de itens".
// Nenhuma área de toque invade o controle vizinho. A altura do topo (4 temas) e a das linhas não cresce. Em 1280 px os
// tamanhos ficam como eram. Imprime a tabela de medidas (MEDIDAS …).
//
//   python3 ../preview_build.py && node toque.mjs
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
const falhas = [], medidas = [];
const checa = (cond, msg) => { if (!cond) falhas.push(msg); return cond; };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
const MIN = 38;

// mede no navegador: caixa do elemento (w×h) e área que responde ao toque (tw×th), a partir do centro
const medir = (pag, sel, texto) => pag.evaluate(async ([sel, texto]) => {
  let els = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden");
  if (texto) els = els.filter((e) => new RegExp(texto).test(e.textContent.trim()));
  const el = els[0]; if (!el) return null;
  document.documentElement.style.scrollBehavior = "auto";
  el.scrollIntoView({ block: "center", inline: "center" }); await new Promise((ok) => setTimeout(ok, 120));
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const pega = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && (t === el || el.contains(t)); };
  let l = 0, d = 0, c = 0, b = 0;
  while (l < 40 && pega(cx - l - 1, cy)) l++; while (d < 40 && pega(cx + d + 1, cy)) d++; while (c < 40 && pega(cx, cy - c - 1)) c++; while (b < 40 && pega(cx, cy + b + 1)) b++;
  // vizinhos invadidos: outro controle cujo centro (ou um ponto 3 px para dentro de cada borda) responde a este aqui
  const inv = [];
  // controle dentro de uma camada por cima da tela (a lista suspensa aberta, que no celular sobe como folha): o que ficou
  // debaixo da camada não é vizinho, está coberto de propósito. Dentro da mesma camada a conferência continua valendo.
  let camada = null; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).position === "fixed") { camada = p; break; }
  const kc = camada && camada.getBoundingClientRect();
  for (const o of document.querySelectorAll("a[onclick], a[href], button, input, select, textarea, summary, [role=button], [role=link]")) {
    if (o === el || el.contains(o) || o.contains(el) || !o.getClientRects().length || o.disabled) continue;
    const q = o.getBoundingClientRect(); if (q.right < cx - 60 || q.left > cx + 60 || q.bottom < cy - 60 || q.top > cy + 60) continue;
    const pts = [[q.left + q.width / 2, q.top + q.height / 2], [q.left + 3, q.top + q.height / 2], [q.right - 3, q.top + q.height / 2], [q.left + q.width / 2, q.top + 3], [q.left + q.width / 2, q.bottom - 3]];
    // ponto escondido por uma caixa com rolagem própria (lista que rola dentro do cartão) não conta: ali o vizinho nem aparece
    const aVista = (x, y) => { for (let p = o.parentElement; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.overflowX !== "visible" || c.overflowY !== "visible") { const k = p.getBoundingClientRect(); if (x < k.left || x > k.right || y < k.top || y > k.bottom) return false; } } return true; };
    const sobCamada = (x, y) => !!camada && !camada.contains(o) && x >= kc.left && x <= kc.right && y >= kc.top && y <= kc.bottom;
    if (pts.some(([x, y]) => aVista(x, y) && !sobCamada(x, y) && pega(x, y))) inv.push((o.getAttribute("aria-label") || o.title || o.textContent.trim() || o.tagName).trim().slice(0, 40) + " [" + o.tagName + " " + Math.round(q.left) + "," + Math.round(q.top) + " " + Math.round(q.width) + "x" + Math.round(q.height) + "]");
  }
  return { n: els.length, w: Math.round(r.width), h: Math.round(r.height), tw: pega(cx, cy) ? l + d + 1 : 0, th: pega(cx, cy) ? c + b + 1 : 0, esq: Math.round(r.left), dir: Math.round(r.right), tela: innerWidth, inv };
}, [sel, texto || ""]);

async function rodar(largura, soReq) {
  const L = `${largura}px`, cel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, hasTouch: cel }); await fixarRelogio(ctx);  // relógio fixo (#450): mock e medidas não dependem de hoje
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview) + uma compra marcada, uma reposição e uma requisição criadas aqui, só na memória da página
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.waitForTimeout(500);
  const item = async (rot, sel, texto, obrig = true) => {
    const m = await medir(pag, sel, texto);
    medidas.push({ largura, item: rot, ...(m || { falta: true }) });
    if (!m) { checa(!obrig, `${L} ${rot}: controle não achado na tela (${sel})`); return null; }
    if (cel) checa(m.tw >= MIN && m.th >= MIN, `${L} ${rot}: área de toque de ${m.tw}×${m.th} px (caixa ${m.w}×${m.h}); o mínimo é ${MIN}×${MIN}`);
    checa(!m.inv.length, `${L} ${rot}: a área de toque invade outro controle (${m.inv.join(" | ")})`);
    return m;
  };
  const alt = (sel) => pag.evaluate((s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().height) : 0; }, sel);

  if (!soReq) {
  /* ---------- topo: setas e caminho (em todas as telas) ---------- */
  await pag.evaluate(() => { finTab = "lanc"; go("financeiro"); }); await pag.waitForTimeout(400);
  await pag.evaluate(() => { estoqueTab = "contagem"; go("estoque"); }); await pag.waitForTimeout(500);
  for (const tema of ["", "gala", "linho", "marinho"]) {
    const T = tema || "padrão";
    await pag.evaluate((t) => { if (t) document.body.dataset.tema = t; else delete document.body.dataset.tema; window.dispatchEvent(new Event("resize")); }, tema);
    await pag.waitForTimeout(250);
    await item(`Topo (${T}): seta voltar`, "#rnVoltar");
    await item(`Topo (${T}): seta avançar`, "#rnAvancar");
    await item(`Topo (${T}): "Início" do caminho`, "#rotaTrilha a", "^Início$");
    const topo = await alt(".topbar");
    medidas.push({ largura, item: `Altura do topo (${T})`, h: topo });
    checa(topo > 0 && topo <= TOPO[T][largura], `${L} tema ${T}: o topo cresceu (${topo} px; era ${TOPO[T][largura]})`);
    // o toque no "Início" não rouba os botões de ação da linha de baixo
    if (cel) { const rouba = await pag.evaluate(() => { const a = document.querySelector("#rotaTrilha a"), b = document.querySelector("#topActions .btn, #topActions button"); if (!a || !b) return null; const r = b.getBoundingClientRect(), q = a.getBoundingClientRect(); const t = document.elementFromPoint(Math.max(r.left + 20, Math.min(r.right - 20, q.left + q.width / 2)), r.top + 2); return !(t === b || b.contains(t)); });
      checa(rouba === false, `${L} tema ${T}: o canto do primeiro botão de ação não responde a ele (${rouba})`); }
    if (cel && tema === "gala") await pag.screenshot({ path: join(PRINTS, `toque-topo-gala-${largura}.png`), clip: { x: 0, y: 0, width: largura, height: 140 } });
  }
  await pag.evaluate(() => { delete document.body.dataset.tema; window.dispatchEvent(new Event("resize")); }); await pag.waitForTimeout(200);
  if (cel) await pag.screenshot({ path: join(PRINTS, `toque-topo-${largura}.png`), clip: { x: 0, y: 0, width: largura, height: 140 } });
  /* ---------- o aviso flutuante não cobre a ação principal ---------- */

  /* ---------- Estoque › Produção ---------- */
  await pag.evaluate(() => { estoqueTab = "producao"; prodAba = "porcionamento"; prodTodos = true; go("estoque"); viewEstoque(); }); await pag.waitForTimeout(600);
  for (const vis of ["lista", "cartoes"]) {
    await pag.evaluate((v) => prodVis(v), vis); await pag.waitForTimeout(250);
    await item(`Produção (${vis}): Produzir`, "#pc_itens .btn", "Produzir$");
    await item(`Produção (${vis}): Receita`, "#pc_itens .btn", "^Receita$");
  }
  await pag.evaluate(() => prodVis("lista"));
  medidas.push({ largura, item: "Altura da linha (Produção, lista)", h: await alt("#pc_itens .pl-row[data-sub]") });

  /* ---------- Financeiro › Fluxo de Caixa ---------- */
  await pag.evaluate(() => { finTab = "fluxo"; go("financeiro"); }); await pag.waitForTimeout(600);
  await item("Fluxo: seta do período", "#view .fin-nav-seta");
  await item("Fluxo: lista do período (no lugar de Hoje, Esta semana, 7 dias, 30 dias)", "#view .fin-nav .msel-btn");
  await item('Fluxo: botão "Ver por"', "#view .fx-visao button");
  await pag.locator("#view .fin-nav .msel-btn").click(); await pag.waitForTimeout(300);
  await item("Fluxo: opção da lista do período", ".msel.open .msel-op, .msel.open [role=option], .msel.open .msel-lista button, .msel.open label", "Esta semana");
  await pag.keyboard.press("Escape"); await pag.waitForTimeout(200);
  await pag.evaluate(() => document.querySelectorAll(".msel.open").forEach((m) => m.classList.remove("open")));

  /* ---------- Estoque › Lista de Compras: × do comprado ---------- */
  await pag.evaluate(() => { estoqueTab = "compras"; go("estoque"); }); await pag.waitForTimeout(600);
  const marc = await pag.evaluate(() => { const ins = Object.values(DB.insumos).filter((i) => i.tipo !== "preparado" && (+i.estoqueMin || 0) > 0).sort((a, b) => a.nome.localeCompare(b.nome))[0]; if (!ins) return null;
    estCompraModal(ins.id); const d = document.getElementById("cp_d"); if (d) d.value = ""; estCompraSalvar(ins.id); closeModal(); return { id: ins.id, ativa: estCompraAtiva(DB.insumos[ins.id]) }; });
  checa(marc && marc.ativa, `${L}: não consegui marcar um produto como comprado (${JSON.stringify(marc)})`);
  // o × aparece junto do nome na Posição do estoque (a subaba Comprados da Lista tem botão próprio)
  await pag.evaluate(() => { estoqueTab = "contagem"; go("estoque"); viewEstoque(); }); await pag.waitForTimeout(600);
  const xis = await item("Posição: × do comprado", ".est-compra-x");
  const linhaLC = await pag.evaluate(() => { const x = document.querySelector(".est-compra-x"); const tr = x && x.closest("tr"); return tr ? Math.round(tr.getBoundingClientRect().height) : 0; });
  medidas.push({ largura, item: "Altura da linha com o × (Posição)", h: linhaLC });
  const semArea = await pag.evaluate(() => { const st = document.createElement("style"); st.id = "smkSemArea"; st.textContent = ".est-compra-x::after{display:none!important}"; document.head.appendChild(st);
    const x = document.querySelector(".est-compra-x"), tr = x && x.closest("tr"); const h = tr ? Math.round(tr.getBoundingClientRect().height) : 0; st.remove(); return h; });
  checa(linhaLC > 0 && linhaLC === semArea, `${L}: a área de toque do × mudou a altura da linha (${semArea} → ${linhaLC})`);
  await pag.evaluate(() => { LC.sub = "comprados"; estoqueTab = "compras"; go("estoque"); viewEstoque(); }); await pag.waitForTimeout(600);
  await item("Lista de Compras › Comprados: × do comprado", ".est-compra-x", "", false);
  await item("Lista de Compras › Comprados: botões da linha", "#view .lc-comprados button, #view .lc-comprados .btn", "", false);
  if (cel && xis) await pag.screenshot({ path: join(PRINTS, `toque-compras-${largura}.png`) });

  /* ---------- Buffet do dia: tirar a reposição ---------- */
  await pag.evaluate(() => { buffetSub = "dia"; go("buffet"); }); await pag.waitForTimeout(700);
  await pag.evaluate(() => { const i = document.querySelector("input.bd-num[id^=bd_rep_]"); if (!i) return; i.value = "2"; bdRepAdd(i.id.replace("bd_rep_", "")); });
  await pag.waitForTimeout(500);
  await item("Buffet: tirar esta reposição", ".bd-chip button");
  await item("Buffet: tirar o prato (botão mini-del, o mesmo dos Custos Fixos)", "#view .mini-del", "", false);
  const bdLin = await pag.evaluate(() => { const alt = () => { const b = document.querySelector(".bd-chip button"), l = b && b.closest(".bd-row, tr, .bd-item, li, .card"); return l ? Math.round(l.getBoundingClientRect().height) : 0; };
    const com = alt(); const st = document.createElement("style"); st.textContent = ".bd-chip button::after{display:none!important}"; document.head.appendChild(st); const sem = alt(); st.remove(); return { com, sem }; });
  medidas.push({ largura, item: "Altura da linha com a reposição (Buffet)", h: bdLin.com });
  checa(bdLin.com > 0 && bdLin.com === bdLin.sem, `${L}: a área de toque da reposição mudou a altura da linha (${JSON.stringify(bdLin)})`);
  if (cel) await pag.screenshot({ path: join(PRINTS, `toque-buffet-${largura}.png`) });

  }
  /* ---------- Estoque › Requisições › Nova requisição ---------- */
  const rq = await pag.evaluate(() => {
    if (!estMultiArm()) DB.fin.armazens = [{ id: EST_ARM_PRINCIPAL, nome: "Estoque principal" }, { id: "cozinha", nome: "Cozinha" }];
    location.hash = "#/estoque/requisicoes"; return true; });
  await pag.waitForTimeout(700);
  const titulo = await pag.evaluate(() => ({ t: document.getElementById("pageTitle").textContent.trim(), cur: current, tab: estoqueTab, hash: location.hash }));
  medidas.push({ largura, item: "Título ao abrir #/estoque/requisicoes", texto: titulo.t + " (" + titulo.cur + "/" + titulo.tab + ")" });
  checa(titulo.cur === "estoque" && titulo.tab === "requisicoes" && !/^Dashboard$/.test(titulo.t), `${L}: abrir Requisições pelo endereço deixou o título "${titulo.t}" (${JSON.stringify(titulo)})`);
  const feito = await pag.evaluate(() => {
    estReqNova(); const r = DB.requisicoes.find((x) => x.id === estReqSel); if (!r) return { erro: "sem requisição" };
    r.pratos = fichasVendaveis().slice(0, 3).map((f) => [f.id, 12]); viewEstoque(); return { id: r.id };
  });
  await pag.waitForTimeout(400);
  const gerar = pag.getByRole("button", { name: /Gerar lista de itens/ });
  await gerar.evaluate((e) => e.scrollIntoView({ block: "center" })); await pag.waitForTimeout(250);
  await gerar.click();
  feito.itens = await pag.evaluate((id) => ((DB.requisicoes.find((x) => x.id === id) || {}).itens || []).length, feito.id);
  await pag.waitForTimeout(450);
  medidas.push({ largura, item: "Nova requisição: itens gerados", texto: JSON.stringify(feito) });
  // o aviso "N item(ns) para separar" não fica em cima do botão de gerar a lista
  const avx = await pag.evaluate(() => { const b = [...document.querySelectorAll("#view button")].find((x) => /Gerar lista/.test(x.textContent)), a = document.querySelector("#toastRoot .av, #toastRoot > *");
    const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return { x0: Math.round(q.left), x1: Math.round(q.right), y0: Math.round(q.top), y1: Math.round(q.bottom) }; };
    const B = r(b), A = r(a); return { botao: B, aviso: A, texto: a ? a.textContent.trim().slice(0, 40) : "", cobre: !!(A && B && A.x0 < B.x1 && A.x1 > B.x0 && A.y0 < B.y1 && A.y1 > B.y0 && B.y1 > 0 && B.y0 < innerHeight) }; });
  medidas.push({ largura, item: "Nova requisição: aviso × botão Gerar lista", texto: JSON.stringify(avx) });
  checa(!avx.cobre, `${L}: o aviso "${avx.texto}" cobre o botão "Gerar lista de itens" (${JSON.stringify(avx)})`);
  await item("Nova requisição: Média do dia da semana", "#view button", "^Média do dia da semana$");
  await item("Nova requisição: Repetir a última", "#view button", "^Repetir a última$");
  await item("Nova requisição: Gerar lista de itens", "#view button", "Gerar lista de itens");
  const tab = await pag.evaluate(() => {
    const tb = document.getElementById("rq_itens"); if (!tb) return null; const t = tb.closest("table"), cx = t.closest(".scroll-x") || t.parentElement;
    const r = (e) => { const b = e.getBoundingClientRect(); return { esq: Math.round(b.left), dir: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; };
    const linhas = [...tb.querySelectorAll("tr")].filter((tr) => tr.querySelector("input[onchange*='estReqQtd(']"));
    const fora = linhas.map((tr) => ({ sep: r(tr.querySelector("input[onchange*='estReqQtd(']")), x: r(tr.querySelector(".icon-btn.del")), nome: r(tr.children[0]) }))
      .filter((o) => !(o.sep.w > 0 && o.sep.esq >= cx.getBoundingClientRect().left - 1 && o.sep.dir <= cx.getBoundingClientRect().right + 1 && o.x.w > 0 && o.x.esq >= cx.getBoundingClientRect().left - 1 && o.x.dir <= cx.getBoundingClientRect().right + 1));
    return { tela: innerWidth, tabela: r(t), caixa: r(cx), rolaDentro: cx.scrollWidth > cx.clientWidth + 1, linhas: linhas.length, fora, nomeMin: Math.min(...linhas.map((tr) => r(tr.children[0]).w)),
      cabecalho2linhas: [...t.querySelectorAll("thead th")].filter((h) => h.getClientRects().length && h.getBoundingClientRect().height > 46).map((h) => h.textContent.trim()), pagRola: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
  });
  medidas.push({ largura, item: "Nova requisição: tabela Itens a separar", texto: JSON.stringify(tab) });
  if (checa(!!tab && tab.linhas >= 1, `${L}: a Nova requisição não gerou a tabela "Itens a separar" (${JSON.stringify(feito)})`)) {
    checa(!tab.fora.length, `${L}: na Nova requisição, "Separar" ou × ficam fora da área visível em ${tab.fora.length} de ${tab.linhas} linhas (${JSON.stringify(tab.fora[0])}; caixa ${JSON.stringify(tab.caixa)})`);
    checa(!tab.rolaDentro, `${L}: a tabela "Itens a separar" rola de lado dentro do cartão (tabela ${tab.tabela.w} px numa caixa de ${tab.caixa.w} px)`);
    checa(!tab.pagRola, `${L}: rolagem lateral da página na Nova requisição`);
    checa(tab.nomeMin >= 140, `${L}: a coluna Produto ficou com ${tab.nomeMin} px (espremida; na main eram 94 px em 1280)`);
    await item("Nova requisição: campo Separar", "#rq_itens input[onchange*='estReqQtd(']");
    await item("Nova requisição: × do item", "#rq_itens .icon-btn.del");
    await pag.evaluate(() => { const c = document.getElementById("rq_itens"); if (c) c.closest(".card").scrollIntoView({ block: "start" }); }); await pag.waitForTimeout(200);
    await pag.screenshot({ path: join(PRINTS, `toque-requisicao-${largura}.png`) });
    if (largura === 390) { await pag.evaluate(() => document.body.classList.add("dark")); await pag.waitForTimeout(250); await pag.screenshot({ path: join(PRINTS, "toque-requisicao-escuro-390.png") }); await pag.evaluate(() => document.body.classList.remove("dark")); }
  }

  checa(!erros.length, `${L}: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
const T0 = { 390: 105, 375: 105, 1280: 64 }, TOPO = { "padrão": T0, gala: T0, linho: T0, marinho: T0 };   // medida da main: o topo não pode crescer

for (const l of [390, 375, 1280]) await rodar(l);
for (const l of [768, 1024, 1180]) await rodar(l, true);   // tablet e notebook estreito: só a Nova requisição (a tabela tem de caber)
await nav.close(); srv.close();
console.log("MEDIDAS");
for (const m of medidas) console.log(" " + JSON.stringify(m));
if (falhas.length) { console.error("FALHOU toque:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("OK toque: alvos de toque de 38 px ou mais no celular (390 e 375 px), topo e linhas sem crescer");
