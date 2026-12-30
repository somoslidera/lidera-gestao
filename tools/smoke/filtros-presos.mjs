// Teste da barra de busca e filtros presa (#306): em toda tela que marca a barra (`data-fixa`), a busca continua à vista e por
// cima de tudo enquanto a lista rola, no computador (1280, 1024 e 768 px) e no celular (390 e 375 px).
//   - rolando a lista em 4 pontos (do começo ao fim dela), o campo de busca está na tela, é o que responde no ponto central dele
//     (`document.elementFromPoint`) e nada preso passa por cima da barra; o cabeçalho da tabela fica logo abaixo dela, sem sobrepor;
//   - a busca presa é utilizável: clique de verdade no campo, digitar, e o texto fica no campo;
//   - a lista suspensa aberta a partir da barra presa fica por cima da tabela e do cabeçalho preso (Lançamentos e Fluxo de Caixa
//     pelo painel "Filtros" do Financeiro; as outras telas pelo filtro delas);
//   - no celular a barra presa é uma faixa fina (até 60 px): busca + botão "Filtros"; os filtros ficam recolhidos, o botão abre os
//     mesmos filtros e fecha de novo, não cobre a busca, e mostra quantos filtros estão ligados;
//   - no computador o botão "Filtros" do celular não existe e a tela não ganha rolagem lateral em nenhuma largura;
//   - o que já prendia continua prendendo: a 2ª barra do Fluxo de Caixa ("Ver por") fica presa logo abaixo da 1ª, e o nome do
//     fornecedor da Lista de Compras logo abaixo da barra, à vista;
//   - a barra só prende se sobrar tela para a lista (celular: 40% da altura; computador: 30% e pelo menos 200 px): com o painel de
//     filtros do Financeiro aberto no celular (passa de 400 px) a barra solta e a tela volta para onde ela está; em janela baixa
//     com os indicadores presos (Lista de Compras em 768×700) ela fica solta, como sempre foi, e prende quando a janela ganha altura.
// Sem erro de JS, sem chamada ao banco. Prints em prints/filtros-presos-*.png.
//
//   python3 ../preview_build.py && node filtros-presos.mjs
import { chromium } from "playwright";
import { fixarRelogio } from "./_relogio.mjs";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };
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

// chave = o valor de data-fixa; filtros = a barra tem filtros além da busca (no celular vira o botão "Filtros");
// msel = id de uma lista suspensa da barra; sel = seletor de um <select> de filtro da barra; fin = barra do Financeiro (botão próprio)
const EST = (aba, mais) => `estoqueTab='${aba}';${mais || ""}go('estoque');viewEstoque()`;
const FIN = (aba, mais) => `finTab='${aba}';${mais || ""}go('financeiro');viewFinanceiro()`;
const TELAS = [
  { n: "Produtos", js: "go('insumos')", chave: "produtos", filtros: true, msel: "insCatDd" },
  { n: "Fichas Técnicas", js: "go('fichas')", chave: "fichas", filtros: true, msel: "fichaCatDd" },
  { n: "Estoque › Posição", js: EST("contagem"), chave: "posicao", filtros: true, msel: "estCatDd" },
  { n: "Estoque › Movimentações", js: EST("mov"), chave: "movimentacoes", filtros: true, sel: "select[data-mov-por]" },
  { n: "Estoque › Lista de Compras", js: EST("compras"), chave: "lista-compras", filtros: true, msel: "lcDd" },
  { n: "Estoque › Histórico de compras", js: EST("historico"), chave: "historico-compras", filtros: true, msel: "histFornDd" },
  { n: "Produção › Porcionamento", js: EST("producao", "prodAba='porcionamento';prodTodos=true;"), chave: "porcionamento", filtros: true },
  { n: "Produção › Ordens", js: EST("producao", "prodAba='ordens';"), chave: "ordens", filtros: true, curta: [1280, 390] },   // poucas ordens na demo: a tela não rola
  { n: "Folha de Pagamento", js: "go('folha')", chave: "busca-lista" },
  { n: "Desperdícios", js: "go('desperdicio')", chave: "busca-lista", curta: [1280] },   // no computador a lista fica no fim da página e a tela acaba antes de a busca chegar ao topo
  { n: "Engenharia de Menu", js: "go('engenharia')", chave: "busca-lista" },
  { n: "Financeiro › Lançamentos Realizados", js: FIN("lanc", "lancAba='feitos';"), chave: "financeiro", fin: true, exige: true, lat: true },   // lat: padrão de página (#483), filtros na lateral direita / gaveta no celular
  { n: "Financeiro › Contas a Pagar", js: FIN("pagar"), chave: "financeiro", fin: true },
  { n: "Financeiro › Contas a Receber", js: FIN("receber"), chave: "financeiro", fin: true },
  { n: "Financeiro › Fluxo de Caixa", js: FIN("fluxo"), chave: "financeiro", fin: true, exige: true, duas: true },
  { n: "Financeiro › Parâmetros", js: FIN("param"), chave: "parametros" },
  { n: "Notificações", js: "go('notificacoes')", chave: "notificacoes" },
];

// ---- leituras dentro da página ----
const SEL_BARRA = (chave) => `#view [data-fixa="${chave}"]`;
// quem rola: a página até 900 px, o .content no computador
const rolar = (pag, y) => pag.evaluate(async (y) => { const rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector("#view").closest(".content"); rol.scrollTop = y; await new Promise((r) => setTimeout(r, 220)); return Math.round(rol.scrollTop); }, y);
// de onde até onde a lista da barra rola: do ponto em que a barra já prendeu até o fim do bloco em que ela prende (o pai dela)
const faixaDeRolagem = (pag, chave) => pag.evaluate((sel) => {
  const b = [...document.querySelectorAll(sel)].find((e) => e.offsetParent); if (!b) return null;
  const rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector("#view").closest(".content");
  const rt = innerWidth <= 900 ? 0 : rol.getBoundingClientRect().top, alt = innerWidth <= 900 ? innerHeight : rol.clientHeight;
  const br = b.getBoundingClientRect(), pr = b.parentElement.getBoundingClientRect();
  const ini = Math.round(br.bottom - rt + rol.scrollTop);                          // a barra inteira já passou do topo
  const pai = b.parentElement, fimBloco = pai === rol || pai.contains(rol) || pai.id === "view" ? rol.scrollHeight : pr.bottom - rt + rol.scrollTop;   // barra filha direta da tela: o bloco dela é a tela toda
  const fim = Math.round(fimBloco - alt * 0.6);                                   // o fim do bloco ainda ocupa mais de meia tela
  return { ini, fim, max: Math.round(rol.scrollHeight - alt) };
}, SEL_BARRA(chave));
const medir = (pag, chave) => pag.evaluate((sel) => {
  const b = [...document.querySelectorAll(sel)].find((e) => e.offsetParent); if (!b) return null;
  const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const rc = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, b: r.bottom, r: r.right }; };
  const busEl = b.matches("input") ? b : (b.querySelector("[data-fixa-busca]") || b.querySelector("input[type=search],input.ux-busca,.fin-busca,.gp-search"));
  const inp = !busEl ? null : busEl.matches("input") ? busEl : busEl.querySelector("input");
  const corte = thfCorte(b), br = rc(b), topoVista = br.y + corte;
  const out = { presa: getComputedStyle(b).position === "sticky" && b.classList.contains("thf-barra"), y: Math.round(topoVista), fim: Math.round(br.b), vista: Math.round(br.h - corte), w: Math.round(br.w), temBusca: !!inp };
  if (inp) { const q = rc(inp), cx = q.x + q.w / 2, cy = q.y + q.h / 2, t = cy > 0 && cy < innerHeight ? document.elementFromPoint(cx, cy) : null;
    out.busca = { y: Math.round(q.y), w: Math.round(q.w), naTela: q.y >= 0 && q.b <= innerHeight, responde: !!t && (t === inp || (busEl !== inp && busEl.contains(t))), cx: Math.round(cx), cy: Math.round(cy), por: t ? (t.tagName + "." + String(t.className).slice(0, 40)) : "" }; }
  // nada preso por cima da barra: 3 pontos na faixa à vista (só dentro da largura dela)
  out.cobre = []; const ym = topoVista + Math.min(br.b - topoVista, 60) / 2;
  if (ym > 0 && ym < innerHeight) for (const f of [0.12, 0.5, 0.88]) { const x = br.x + br.w * f, t = document.elementFromPoint(x, ym); if (t && !b.contains(t) && t !== b) out.cobre.push(t.tagName + "." + String(t.className).slice(0, 40) + "@" + Math.round(x)); }
  // cabeçalho de tabela preso no mesmo bloco: logo abaixo da barra, sem sobrepor
  out.cab = [];
  [...b.parentElement.querySelectorAll("table")].filter((t) => vis(t) && t.tHead && !t.closest(".thf-flut") && t.dataset.thf !== "nao" && !t.parentElement.closest("table")).forEach((t) => {
    const h = (t._thfFlut && t._thfFlut.querySelector("thead")) || t.tHead, hr = rc(h), tr = rc(t);
    if (getComputedStyle(t).display !== "table" || hr.h < 4) return;                              // no celular a tabela vira cartões
    if (innerWidth <= 640 || !(t.classList.contains("thf-preso") || t._thfFlut || getComputedStyle(h).position === "sticky")) return;   // no celular o cabeçalho não prende: rola por baixo da faixa, como as linhas
    if (!(tr.y < br.b - 2 && tr.b > br.b + hr.h + 4)) return;
    let pilha = br.b; [...b.parentElement.querySelectorAll(".thf-barra,.lc-forn-cab")].filter((e) => e !== b && vis(e) && getComputedStyle(e).position === "sticky" && (e.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING)).map(rc).sort((x, y) => x.y - y.y).forEach((q) => { if (q.y <= pilha + 2 && q.b > pilha) pilha = q.b; });
    out.cab.push({ y: Math.round(hr.y), sobrepoe: hr.y < br.b - 2, longe: hr.y > pilha + 2, pilha: Math.round(pilha) }); });
  // celular: botão Filtros e o que está recolhido
  const bt = b.querySelector(".bfx-bt"), lin = busEl && busEl.parentElement;
  if (bt) { const q = rc(bt), s = rc(busEl); out.bt = { vis: vis(bt), aberto: bt.getAttribute("aria-expanded") === "true", n: (bt.querySelector(".fin-filtros-n") || {}).hidden ? 0 : parseInt((bt.querySelector(".fin-filtros-n") || {}).textContent, 10) || 0,
    naTela: q.x >= 0 && q.r <= innerWidth + 0.5, sobreBusca: !(q.x >= s.r - 0.5 || q.r <= s.x + 0.5 || q.y >= s.b - 0.5 || q.b <= s.y + 0.5), mesmaLinha: Math.abs(q.y - s.y) <= 2 && Math.abs(q.h - s.h) <= 2, h: Math.round(q.h), w: Math.round(q.w) };
    out.recolhidos = [...lin.children].filter((c) => c !== busEl && c !== bt && !c.hasAttribute("data-fixa-antes") && !c.hasAttribute("data-fixa-fica") && vis(c)).length; }
  out.rolaLado = document.documentElement.scrollWidth > innerWidth + 1; out.alt = innerHeight; out.cabe = bfxCabe(b);
  const fb = getComputedStyle(b).backgroundColor, m = /rgba?\(([^)]+)\)/.exec(fb), p = m ? m[1].split(",").map(parseFloat) : [];
  out.fundoOpaco = b.matches("input") || (p.length >= 3 && (p.length < 4 || p[3] >= 0.99));
  return out;
}, SEL_BARRA(chave));
// lista suspensa aberta: os pontos centrais das opções à vista pertencem a ela
const listaPorCima = (pag, id) => pag.evaluate((id) => {
  const dd = document.getElementById(id), pop = dd && dd.querySelector(".msel-pop"); if (!pop || getComputedStyle(pop).display === "none") return { aberta: false, pontos: [] };
  const lista = pop.querySelector(".msel-list") || pop, lr = lista.getBoundingClientRect(), pontos = [];
  for (const el of pop.querySelectorAll(".msel-it")) { const r = el.getBoundingClientRect(); const y0 = Math.max(r.top, lr.top, 0), y1 = Math.min(r.bottom, lr.bottom, innerHeight); if (y1 - y0 < 8) continue;
    const x = Math.min(Math.max(r.left + r.width / 2, 2), innerWidth - 2), y = (y0 + y1) / 2, t = document.elementFromPoint(x, y);
    pontos.push({ ok: !!t && pop.contains(t), por: t ? (t.closest(".thf-barra,.aba-fixa,thead,.thf-cab,.thf-flut,.kpi-sec,.topbar,.lc-forn-cab") || t).className || t.tagName : "nada", y: Math.round(y) }); }
  return { aberta: true, pontos };
}, id);

let cabecalhos = 0, soltas = 0, soltasJanela = 0, fornecedores = 0, presasComRolagem = 0, listasConferidas = 0, faixasCelular = 0, abertos = 0, contagens = 0, digitadas = 0;

async function conferirTela(pag, T, largura, completo, esperaSolta) {
  const cel = largura <= 640, id = `${T.n}, ${largura} px`;
  await pag.evaluate((js) => { try { closeModal(); } catch (e) {} try { mselFechar(); } catch (e) {} if (typeof BFX_AB === "object") Object.keys(BFX_AB).forEach((k) => delete BFX_AB[k]); try { finFiltrosAberto = false; localStorage.removeItem("flow_fin_filtros"); } catch (e) {} (0, eval)(js); const rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector("#view").closest(".content"); rol.scrollTop = 0; }, T.js);
  await pag.waitForTimeout(450);
  let m = await medir(pag, T.chave);
  if (!m) { checa(!T.exige && !completo ? true : false, `${id}: a barra marcada (data-fixa="${T.chave}") não está na tela`); return; }
  checa(m.temBusca, `${id}: a barra não tem campo de busca`);
  checa(!m.rolaLado, `${id}: a tela ganhou rolagem lateral`);
  // ---- no topo ----
  if (cel && T.filtros) {
    checa(!!m.bt && m.bt.vis, `${id}: sem o botão "Filtros" na faixa`);
    if (m.bt) { checa(!m.bt.aberto, `${id}: os filtros abriram sozinhos`); checa(m.recolhidos === 0, `${id}: ${m.recolhidos} filtro(s) à vista com o botão fechado`);
      checa(m.bt.naTela, `${id}: o botão "Filtros" passa da largura da tela`); checa(!m.bt.sobreBusca, `${id}: o botão "Filtros" cobre a busca`); checa(m.bt.mesmaLinha, `${id}: o botão "Filtros" não está na linha da busca`);
      checa(m.bt.h >= 38, `${id}: botão "Filtros" com ${m.bt.h} px de altura (mínimo 38)`); checa(m.busca.w >= 120, `${id}: busca com ${m.busca.w} px de largura ao lado do botão`); }
  }
  if (!cel) checa(!m.bt, `${id}: o botão "Filtros" do celular apareceu no computador`);
  // ---- rolando a lista ----
  const fx = await faixaDeRolagem(pag, T.chave);
  const rola = fx && fx.fim - fx.ini >= 120 && fx.max >= fx.ini + 20;
  if (esperaSolta) {
    // janela em que os indicadores presos já ocupam a tela: a barra tem de ficar solta (como sempre foi) e rolar para fora com a página
    checa(rola, `${id}: a lista da demo não rola o bastante para o teste (${JSON.stringify(fx)})`);
    if (rola) { await rolar(pag, Math.min(fx.max, Math.round(fx.ini + (fx.fim - fx.ini) * 0.34))); m = await medir(pag, T.chave);
      checa(!m.cabe && !m.presa, `${id}: a barra prendeu sem sobrar tela para a lista (${JSON.stringify({ cabe: m.cabe, presa: m.presa, fim: m.fim, alt: m.alt })})`);
      checa(!m.rolaLado, `${id}: rolagem lateral`); if (!m.presa) soltasJanela++; }
    return;
  }
  if (rola) checa(!(T.curta && T.curta.includes(largura)), `${id}: a tela está marcada como curta, mas a demo já rola: tirar a marca para o teste cobrir`);
  if (!rola) { checa(!!T.curta && T.curta.includes(largura) && !T.exige, `${id}: a lista da demo não rola o bastante para o teste (${JSON.stringify(fx)})`); }
  else {
    presasComRolagem++;
    for (const f of [0, 0.34, 0.67, 1]) {
      const y = Math.min(fx.max, Math.round(fx.ini + (fx.fim - fx.ini) * f)); await rolar(pag, y);
      m = await medir(pag, T.chave); const em = `${id}, rolado a ${Math.round(f * 100)}% da lista`;
      checa(m.presa, `${em}: a barra não está presa`);
      checa(m.busca && m.busca.naTela, `${em}: a busca saiu da tela (y ${m.busca && m.busca.y})`);
      checa(m.busca && m.busca.responde, `${em}: a busca está coberta por ${m.busca && m.busca.por}`);
      checa(!m.cobre.length, `${em}: algo passa por cima da barra: ${m.cobre.join(", ")}`);
      checa(m.fundoOpaco, `${em}: a barra presa não tem fundo (as linhas aparecem por trás)`);
      m.cab.forEach((c) => { checa(!c.sobrepoe, `${em}: o cabeçalho da tabela (y ${c.y}) sobrepõe a barra (fim em ${m.fim})`); checa(!c.longe, `${em}: o cabeçalho da tabela (y ${c.y}) não está logo abaixo da barra (fim em ${m.fim}, pilha presa até ${c.pilha})`); if (!c.sobrepoe && !c.longe) cabecalhos++; });
      if (cel) { checa(m.vista <= 60, `${em}: a faixa presa tem ${m.vista} px (máximo 60)`); faixasCelular++; }
      checa(!m.rolaLado, `${em}: rolagem lateral`);
    }
    // ---- busca presa utilizável: clique de verdade, digitar, o texto fica ----
    await rolar(pag, Math.min(fx.max, Math.round(fx.ini + (fx.fim - fx.ini) * 0.34)));
    m = await medir(pag, T.chave);
    if (m.busca && m.busca.responde) {
      await pag.mouse.click(m.busca.cx, m.busca.cy); await pag.keyboard.type("ar", { delay: 30 }); await pag.waitForTimeout(650);
      const dep = await pag.evaluate((sel) => { const b = [...document.querySelectorAll(sel)].find((e) => e.offsetParent); if (!b) return null; const i = b.matches("input") ? b : b.querySelector("[data-fixa-busca] input, input[data-fixa-busca], input[type=search], .fin-busca input, .gp-search input, input.ux-busca"); return i ? i.value : null; }, SEL_BARRA(T.chave));
      checa(dep === "ar", `${id}: digitar na busca presa não ficou no campo (ficou "${dep}")`); if (dep === "ar") digitadas++;
      // limpa pelo próprio campo
      await pag.evaluate((sel) => { const b = [...document.querySelectorAll(sel)].find((e) => e.offsetParent); const i = b && (b.matches("input") ? b : b.querySelector("[data-fixa-busca] input, input[data-fixa-busca], input[type=search], .fin-busca input, .gp-search input, input.ux-busca")); if (i) { i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); i.blur(); } }, SEL_BARRA(T.chave));
      await pag.waitForTimeout(650);
    }
  }
  if (!completo) return;
  // ---- lista suspensa a partir da barra presa: por cima da tabela e do cabeçalho ----
  const yMeio = rola ? Math.min(fx.max, Math.round(fx.ini + (fx.fim - fx.ini) * 0.34)) : 0;
  await pag.evaluate((js) => { (0, eval)(js); }, T.js); await pag.waitForTimeout(400); await rolar(pag, yMeio);
  const gaveta = !!T.lat && cel;   // #483: no celular os filtros de Lançamentos abrem numa gaveta por cima da tela (Categoria vai dentro dela, não na barra)
  const idLista = gaveta ? "" : T.fin ? "ffGrupoDd" : T.msel;
  if (T.fin) {
    checa(await pag.locator("#finFiltrosBt").count() === 1, `${id}: sem o botão "Filtros" do Financeiro`);
    await pag.locator("#finFiltrosBt").click(); await pag.waitForTimeout(400);
    m = await medir(pag, T.chave);
    checa(await pag.evaluate(() => document.getElementById("finFiltrosBt").getAttribute("aria-expanded") === "true" && !document.getElementById("finFiltrosPainel").hidden), `${id}: o botão "Filtros" não abriu o painel`);
    if (gaveta) {
      const g = await pag.evaluate(() => { const a = document.getElementById("finFiltrosPainel"), r = a.getBoundingClientRect(); return { fixa: getComputedStyle(a).position === "fixed", dir: Math.round(innerWidth - r.right), alto: Math.round(innerHeight - r.height), grupo: !!a.querySelector("#ffGrupoDd") }; });
      checa(g.fixa && g.dir <= 1 && g.alto <= 2 && g.grupo, `${id}: a gaveta de filtros devia abrir por cima da tela, com Categoria dentro (${JSON.stringify(g)})`);
    } else if (cel) {
      // painel alto (passa de 45% da tela): a barra solta e a tela volta para onde ela está; aberta, ela rola junto, como sempre foi
      checa(m.vista > m.alt * 0.5, `${id}: o painel aberto do Financeiro tem só ${m.vista} px (o teste espera o caso alto)`);
      checa(!m.presa && !m.cabe, `${id}: com o painel aberto (${m.vista} px de ${m.alt}) a barra continuou presa`);
      checa(m.y >= 0 && m.y < m.alt * 0.4 && m.busca && m.busca.naTela && m.busca.responde, `${id}: depois de abrir os filtros no meio da lista, a barra não ficou à vista (y ${m.y}, busca ${JSON.stringify(m.busca)})`);
      if (!m.presa) soltas++;
    } else checa(m.presa && m.busca && m.busca.responde, `${id}: com o painel aberto a barra deixou de prender`);
  }
  if (cel && T.filtros) {
    // abre os filtros pelo botão (clique de verdade no ponto do botão)
    await pag.locator(`${SEL_BARRA(T.chave)} .bfx-bt`).click(); await pag.waitForTimeout(350);
    m = await medir(pag, T.chave);
    checa(m.bt && m.bt.aberto, `${id}: o botão "Filtros" não abriu`);
    checa(m.recolhidos >= 1, `${id}: aberto, nenhum filtro apareceu`);
    checa(m.bt && !m.bt.sobreBusca && m.bt.mesmaLinha, `${id}: aberto, o botão "Filtros" saiu do lugar`);
    checa(m.busca && m.busca.responde, `${id}: aberto, a busca ficou coberta por ${m.busca && m.busca.por}`);
    checa(!m.cobre.length, `${id}: aberto, algo passa por cima da barra: ${m.cobre.join(", ")}`);
    checa(!m.rolaLado, `${id}: aberto, rolagem lateral`);
    checa(m.busca && m.busca.naTela, `${id}: aberto, a busca saiu da tela`);
    checa(m.cabe === m.presa, `${id}: aberto com ${m.vista} px de ${m.alt}, a barra ${m.presa ? "continuou presa sem sobrar 40% da tela" : "soltou tendo espaço"}`);
    if (m.presa && rola) checa(m.alt - m.fim >= m.alt * 0.4 - 1, `${id}: aberto e preso, a lista ficou com ${m.alt - m.fim} px de ${m.alt}`);
    if (m.bt && m.bt.aberto) abertos++;
  }
  const temLista = !!idLista && await pag.evaluate((i) => { const d = document.getElementById(i); return !!d && d.getClientRects().length > 0; }, idLista);
  if (idLista) checa(temLista, `${id}: a lista suspensa #${idLista} não está à vista na barra`);
  if (temLista) {
    await pag.locator(`#${idLista} .msel-btn`).first().click(); await pag.waitForTimeout(250);
    const L = await listaPorCima(pag, idLista);
    checa(L.aberta && L.pontos.length >= 1, `${id}: a lista suspensa da barra presa não abriu (${JSON.stringify(L).slice(0, 200)})`);
    L.pontos.filter((p) => !p.ok).slice(0, 2).forEach((p) => checa(false, `${id}: a lista suspensa aberta da barra presa fica por baixo de "${String(p.por).slice(0, 50)}" (y ${p.y})`));
    if (L.aberta && L.pontos.length) listasConferidas++;
    // ---- contagem de filtros ligados no botão (celular): escolhe a 1ª opção e confere o "1" ----
    if (cel && T.filtros && T.msel) {
      const multi = await pag.evaluate((i) => !!MSEL[i].multi, idLista);
      await pag.locator(`#${idLista} .msel-it[data-k]`).first().click(); if (multi) await pag.locator(`#${idLista} .msel-foot button`).click();
      await pag.waitForTimeout(500); m = await medir(pag, T.chave);
      checa(m && m.bt && m.bt.n === 1, `${id}: com 1 filtro ligado o botão "Filtros" mostra ${m && m.bt ? m.bt.n : "nada"}`);
      checa(m && m.bt && m.bt.aberto, `${id}: escolher um filtro fechou o painel de filtros`);
      if (m && m.bt && m.bt.n === 1) contagens++;
      await pag.evaluate((i) => { const c = MSEL[i]; window[c.cb](c.multi ? [] : ""); }, idLista); await pag.waitForTimeout(450);
      m = await medir(pag, T.chave); checa(m && m.bt && m.bt.n === 0, `${id}: sem filtro, o botão "Filtros" ainda mostra ${m && m.bt ? m.bt.n : "nada"}`);
    } else await pag.evaluate(() => mselFechar());
  }
  if (cel && T.filtros && T.sel) {
    // filtro em <select>: liga pela própria lista e confere a contagem
    const temSel = await pag.evaluate(([b, s]) => { const e = document.querySelector(b + " " + s); return !!e && e.getClientRects().length > 0 && e.options.length > 1; }, [SEL_BARRA(T.chave), T.sel]);
    checa(temSel, `${id}: aberto, o filtro ${T.sel} não está à vista`);
    if (temSel) { await pag.locator(`${SEL_BARRA(T.chave)} ${T.sel}`).selectOption({ index: 1 }); await pag.waitForTimeout(600); m = await medir(pag, T.chave);
      checa(m && m.bt && m.bt.n === 1, `${id}: com 1 filtro ligado o botão "Filtros" mostra ${m && m.bt ? m.bt.n : "nada"}`); if (m && m.bt && m.bt.n === 1) contagens++;
      await pag.locator(`${SEL_BARRA(T.chave)} ${T.sel}`).selectOption({ index: 0 }); await pag.waitForTimeout(600); }
  }
  if (cel && T.filtros) {
    // fecha de novo: volta a faixa fina
    await pag.locator(`${SEL_BARRA(T.chave)} .bfx-bt`).click(); await pag.waitForTimeout(350); m = await medir(pag, T.chave);
    checa(m && m.bt && !m.bt.aberto && m.recolhidos === 0, `${id}: o botão "Filtros" não fechou os filtros`);
    if (rola) checa(m.vista <= 60, `${id}: depois de fechar, a faixa ficou com ${m.vista} px`);
  }
  if (T.chave === "lista-compras" && rola) {
    // o nome do fornecedor prende logo abaixo da barra, à vista (nem por cima da busca, nem escondido atrás da faixa)
    await pag.evaluate((js) => { try { mselFechar(); } catch (e) {} (0, eval)(js); }, T.js); await pag.waitForTimeout(450);
    const f = await pag.evaluate(async (sel) => {
      const b = [...document.querySelectorAll(sel)].find((e) => e.offsetParent), rol = innerWidth <= 900 ? document.scrollingElement : document.querySelector("#view").closest(".content");
      const c = [...document.querySelectorAll("#view .lc-card")].filter((x) => x.offsetParent && x.querySelector(".lc-forn-cab") && x.offsetHeight > 280)[0]; if (!c) return null;
      for (let i = 0; i < 3; i++) { rol.scrollTop += c.getBoundingClientRect().top - b.getBoundingClientRect().bottom + 70; await new Promise((r) => setTimeout(r, 300)); }
      const br = b.getBoundingClientRect(), cab = c.querySelector(".lc-forn-cab"), cr = cab.getBoundingClientRect(), t = document.elementFromPoint(cr.left + 40, cr.top + cr.height / 2);
      return { barFim: Math.round(br.bottom), cabTop: Math.round(cr.top), porCima: !!t && cab.contains(t), cardTop: Math.round(c.getBoundingClientRect().top), presa: b.classList.contains("thf-barra") };
    }, SEL_BARRA(T.chave));
    checa(!!f, `${id}: a demo não tem um fornecedor com lista comprida para o teste`);
    if (f) { checa(f.presa && f.cardTop < f.barFim && Math.abs(f.cabTop - f.barFim) <= 2 && f.porCima, `${id}: o nome do fornecedor não ficou preso logo abaixo da barra, à vista (${JSON.stringify(f)})`); if (f.porCima && Math.abs(f.cabTop - f.barFim) <= 2) fornecedores++; }
  }
  if (T.fin && cel) {
    await pag.locator(gaveta ? "#pgLatFechar" : "#finFiltrosBt").click(); await pag.waitForTimeout(400);
    if (rola) await rolar(pag, yMeio);
    m = await medir(pag, T.chave);
    checa(m.presa && m.vista <= 60 && m.busca && m.busca.naTela && m.busca.responde, `${id}: depois de recolher o painel, a faixa fina não voltou a prender (${JSON.stringify({ presa: m.presa, vista: m.vista })})`);
  }
  if (T.duas && !cel) {
    await pag.evaluate((js) => { (0, eval)(js); }, T.js); await pag.waitForTimeout(400); await rolar(pag, yMeio);
    const d = await pag.evaluate(() => { const a = document.querySelector("#view .fin-barra"), b = document.querySelector("#view .fx-bar"); if (!a || !b) return null; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return { presa: b.classList.contains("thf-barra"), y: Math.round(rb.top), fimA: Math.round(ra.bottom), naTela: rb.top >= 0 && rb.bottom <= innerHeight }; });
    checa(d && d.presa && d.naTela, `${id}: a 2ª barra ("Ver por") deixou de prender (${JSON.stringify(d)})`);
    checa(d && d.y >= d.fimA - 2, `${id}: a 2ª barra ("Ver por", y ${d && d.y}) sobrepõe a 1ª (fim em ${d && d.fimA})`);
  }
}

async function rodar(largura, altura, completo, telas, escuro, soltasEsperadas) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: largura <= 640, deviceScaleFactor: 1 }); await fixarRelogio(ctx, { andando: true });  // data fixa (#450), relógio andando: a rolagem espera o tempo passar
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (rq) => { if (/supabase\.co/.test(rq.url())) banco.push(rq.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(`${BASE}/`, { waitUntil: "load" }); // demo: mock padrão (Produtos, Posição, Movimentações, Lista e Histórico de compras, Produção, Folha, Financeiro e Notificações já vêm com lista longa)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.waitForTimeout(500);
  // o botão "Simular" só existe no preview e flutua no canto de baixo, por cima da gaveta de opções do celular
  await pag.evaluate(() => { const e = document.getElementById("fsimBtn"); if (e) e.style.visibility = "hidden"; });
  // o caso "solta" depende dos indicadores abertos (cartões altos): até 1279 px eles começam recolhidos numa faixa fina (#472),
  // e aí a barra cabe e prende (kpi-tablet confere); aqui a pessoa abriu os cartões
  if (soltasEsperadas) await pag.evaluate(() => { pgGravar("ind_compras", "0"); pgGravar("ind_historico", "0"); });
  if (escuro) { await pag.evaluate(() => { if (!document.body.classList.contains("dark")) (typeof toggleTheme === "function" ? toggleTheme() : document.body.classList.add("dark")); }); await pag.waitForTimeout(300); }
  for (const T of TELAS) { if (telas && !telas.includes(T.n)) continue; await conferirTela(pag, T, largura, completo, !!soltasEsperadas && soltasEsperadas.includes(T.n)); }
  // prints: Posição presa (faixa fina no celular) e Lista de Compras presa
  if (completo || escuro) {
    const foto = async (T, nome, abre) => { await pag.evaluate((js) => { try { mselFechar(); } catch (e) {} if (typeof BFX_AB === "object") Object.keys(BFX_AB).forEach((k) => delete BFX_AB[k]); (0, eval)(js); }, T.js); await pag.waitForTimeout(450); const fx = await faixaDeRolagem(pag, T.chave); if (fx) await rolar(pag, Math.min(fx.max, fx.ini + 240));
      if (abre && await pag.locator(`${SEL_BARRA(T.chave)} .bfx-bt`).count()) { await pag.locator(`${SEL_BARRA(T.chave)} .bfx-bt`).click(); await pag.waitForTimeout(350); } await pag.screenshot({ path: join(PRINTS, nome) }); };
    const pos = TELAS.find((t) => t.chave === "posicao"), lc = TELAS.find((t) => t.chave === "lista-compras");
    if (escuro) { await foto(pos, `filtros-presos-escuro-${largura}.png`, largura <= 640); }
    else { await foto(pos, `filtros-presos-${largura}.png`); if (largura <= 640) await foto(pos, `filtros-presos-${largura}-aberto.png`, true); await foto(lc, `filtros-presos-lista-${largura}.png`); }
  }
  checa(!erros.length, `${largura}${escuro ? " escuro" : ""}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}

// janela baixa: os indicadores presos da Lista de Compras já ocupam boa parte da tela; a barra não pode prender por cima do pouco que sobra
let baixas = 0;
async function janelaBaixa() {
  const T = TELAS.find((t) => t.chave === "lista-compras"), id = "janela baixa (768×700), Lista de Compras";
  const ctx = await nav.newContext({ viewport: { width: 768, height: 700 }, deviceScaleFactor: 1 }); await fixarRelogio(ctx, { andando: true });  // data fixa (#450), relógio andando: a rolagem espera o tempo passar
  const pag = await ctx.newPage(); const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(`${BASE}/`, { waitUntil: "load" }); // demo: mock padrão (a Lista de Compras tem indicadores presos e vários fornecedores)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.waitForTimeout(500);
  await pag.evaluate(() => pgGravar("ind_compras", "0"));   // indicadores abertos pela pessoa (até 1279 px começam recolhidos, #472)
  await pag.evaluate((js) => { (0, eval)(js); }, T.js); await pag.waitForTimeout(450);
  const ler = () => pag.evaluate((sel) => { const b = document.querySelector(sel), r = b.getBoundingClientRect(), c = thfCorte(b);
    const abas = Math.max(0, ...[...document.querySelectorAll("#view>.aba-fixa")].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().bottom + (e.classList.contains("kpi-sec") ? parseFloat(getComputedStyle(e).marginBottom) || 0 : 0)));   // os indicadores cobrem também a folga de baixo
    const forn = [...document.querySelectorAll("#view .lc-forn-cab")].map((e) => e.getBoundingClientRect()).filter((q) => q.bottom > abas + 4 && q.top < innerHeight)[0];
    return { presa: b.classList.contains("thf-barra"), cabe: bfxCabe(b), fim: Math.round(r.bottom), y: Math.round(r.top + c), abas: Math.round(abas), forn: forn ? Math.round(forn.top) : null, alt: innerHeight, lado: document.documentElement.scrollWidth > innerWidth + 1 }; }, SEL_BARRA(T.chave));
  const fx = await faixaDeRolagem(pag, T.chave);
  if (!fx) { checa(false, `${id}: a barra marcada (data-fixa="${T.chave}") não está na tela`); await ctx.close(); return; }
  await rolar(pag, Math.min(fx.max, fx.ini + 500));
  let m = await ler();
  checa(m.abas > m.alt * 0.5, `${id}: o teste espera os indicadores presos ocupando mais de metade da tela (vão até ${m.abas} de ${m.alt})`);
  checa(!m.cabe && !m.presa, `${id}: a barra prendeu mesmo sem sobrar 200 px de tela para a lista (${JSON.stringify(m)})`);
  checa(m.fim < m.abas, `${id}: a barra solta deveria ter rolado para fora (fim em ${m.fim}, abas até ${m.abas})`);
  checa(m.forn !== null && Math.abs(m.forn - m.abas) <= 2, `${id}: o cabeçalho do fornecedor não ficou logo abaixo das abas (${m.forn}/${m.abas})`);
  checa(!m.lado, `${id}: rolagem lateral`);
  if (!m.presa) baixas++;
  // a janela ganha altura: a mesma barra passa a prender, logo abaixo dos indicadores, e o fornecedor desce para baixo dela
  await pag.setViewportSize({ width: 768, height: 1100 }); await pag.waitForTimeout(500);
  const fx2 = await faixaDeRolagem(pag, T.chave); await rolar(pag, Math.min(fx2.max, fx2.ini + 300));
  m = await ler();
  checa(m.cabe && m.presa && Math.abs(m.y - m.abas) <= 10, `${id}: com 1100 px de altura a barra não prendeu logo abaixo dos indicadores (${JSON.stringify(m)})`);
  checa(m.alt - m.fim >= Math.max(200, m.alt * 0.3) - 1, `${id}: presa, a barra vai até ${m.fim} de ${m.alt} (a lista tem de ficar com 30% e pelo menos 200 px)`);
  await pag.screenshot({ path: join(PRINTS, "filtros-presos-janela-baixa.png") });
  checa(!erros.length, `${id}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280, 640, true);
await rodar(390, 700, true);
await janelaBaixa();
// larguras do meio e o celular menor: só prender e rolar (sem repetir as listas suspensas)
const MEIO = ["Produtos", "Estoque › Posição", "Estoque › Lista de Compras", "Estoque › Histórico de compras", "Financeiro › Lançamentos Realizados", "Financeiro › Fluxo de Caixa"];
// 1024×768 (tablet deitado), com os indicadores abertos pela pessoa: os indicadores presos da Lista de Compras vão até 456 px e a barra dela tem 121 px; sobrariam 191 px
// para a lista, então ela fica solta. As outras telas prendem.
await rodar(1024, 768, false, MEIO, false, ["Estoque › Lista de Compras"]);
await rodar(768, 1024, false, MEIO);
await rodar(375, 667, false, MEIO.concat(["Estoque › Movimentações", "Produção › Porcionamento"]));
// tema escuro: a faixa presa continua com fundo e por cima das linhas
await rodar(390, 700, false, ["Estoque › Posição", "Estoque › Lista de Compras", "Financeiro › Fluxo de Caixa"], true);
await rodar(1280, 640, false, ["Estoque › Posição", "Estoque › Lista de Compras", "Financeiro › Fluxo de Caixa"], true);

checa(presasComRolagem >= 40, `só ${presasComRolagem} conferências com a lista rolando (esperado 40 ou mais, somando as larguras)`);
checa(listasConferidas >= 16, `só ${listasConferidas} listas suspensas conferidas a partir da barra presa (esperado 16 ou mais)`);
checa(faixasCelular >= 60, `só ${faixasCelular} medições da faixa fina no celular (esperado 60 ou mais)`);
checa(cabecalhos >= 20, `só ${cabecalhos} cabeçalhos de tabela conferidos logo abaixo da barra (esperado 20 ou mais)`);
checa(soltas >= 3, `só ${soltas} telas do Financeiro com o painel alto solto no celular (esperado 3; Lançamentos usa a gaveta do #483)`);
checa(baixas === 1, `o caso da janela baixa não foi conferido`);
checa(fornecedores === 2, `o nome do fornecedor preso abaixo da barra da Lista de Compras foi conferido ${fornecedores} vez(es) (esperado 2: computador e celular)`);
checa(soltasJanela === 1, `o caso da Lista de Compras solta em 1024×768 não foi conferido (${soltasJanela})`);
checa(abertos >= 8, `só ${abertos} telas com o botão "Filtros" aberto no celular (esperado 8)`);
checa(contagens >= 6, `só ${contagens} telas com a contagem de filtros conferida (esperado 6 ou mais)`);
checa(digitadas >= 20, `só ${digitadas} buscas presas digitadas (esperado 20 ou mais)`);
await nav.close();
srv.close();
if (falhas.length) { console.error("filtros-presos: FALHOU\n - " + [...new Set(falhas)].join("\n - ")); process.exit(1); }
console.log(`filtros-presos: ok, ${presasComRolagem} barras conferidas com a lista rolando, ${listasConferidas} listas suspensas por cima, ${faixasCelular} medições da faixa do celular, ${abertos} botões "Filtros" abertos, ${contagens} contagens, ${digitadas} buscas digitadas (prints em ${PRINTS})`);
