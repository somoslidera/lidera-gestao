// Teste das telas médias (#76, #78, #80): notebook pequeno, tablet deitado e monitor em pé.
// - Topo (#76): em cada tela principal, o título não fica cortado nem coberto pelos ícones,
//   as ações do topo ficam numa linha só e o topo não passa de 72 px.
// - Buffet do dia (#78): a tabela "Pratos do dia" cabe no cartão (ou rola só dentro dele),
//   com as ações visíveis; no celular o cartão não vaza.
// - Novo lançamento (#80): a linha do item cabe na janela sem rolagem lateral.
// Em todas: sem rolagem lateral da página e sem erro de JS. Claro e escuro, com o menu aberto.
// Prints em prints/medias-*.png.
//
//   python3 ../preview_build.py && node telas-medias.mjs            (só mede)
//   node telas-medias.mjs --relatorio                                (imprime todas as medidas)
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const RELATORIO = process.argv.includes("--relatorio");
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

// [rota, aba]: telas com topo cheio (ações, caminho, título longo)
const TELAS = [
  ["dashboard"], ["fichas"], ["insumos"], ["estoque", "contagem"], ["estoque", "vendaspdv"], ["estoque", "compras"],
  ["financeiro", "visao"], ["financeiro", "lanc"], ["financeiro", "receber"], ["financeiro", "permuta"], ["financeiro", "dre"],
  ["faturamento"], ["checklists"], ["buffet"], ["folha"], ["cmv"], ["desperdicio"], ["engenharia"], ["pops"], ["cargos"],
];
const TAMANHOS = [
  [1024, 768], [1180, 820], [1280, 800], [1280, 832], [1366, 768], [1440, 900], [1470, 956], [1080, 1920],
];

async function abrir(pag, rota, aba) {
  await pag.evaluate(([r, a]) => {
    if (r === "estoque" && a) { try { estoqueTab = a; } catch (e) {} }
    if (r === "financeiro" && a) { try { finTab = a; } catch (e) {} }
    go(r);
  }, [rota, aba]);
  await pag.waitForTimeout(350);
}

async function medirTopo(pag) {
  return pag.evaluate(() => {
    const tb = document.querySelector(".topbar"), h1 = document.getElementById("pageTitle");
    const acts = document.getElementById("topActions"), dir = document.getElementById("topRight");
    const rh = h1.getBoundingClientRect(), rt = tb.getBoundingClientRect();
    const filhos = [...acts.querySelectorAll(":scope > *, :scope > div > *")].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 0);
    // linhas de ações: um item começa linha nova quando fica inteiro abaixo do anterior
    const tops = []; let fundo = -1e9;
    filhos.map((e) => e.getBoundingClientRect()).sort((x, y) => x.top - y.top).forEach((r) => { if (r.top >= fundo - 2) { tops.push(r.top); fundo = r.bottom; } else fundo = Math.max(fundo, r.bottom); });
    // largura natural do texto do título (numa linha), para saber se cabe
    const rg = document.createRange(); rg.selectNodeContents(h1);
    const rtx = rg.getBoundingClientRect();   // o texto em si (sai da caixa se não couber)
    // algo cobre o título? (ícones da direita, ações)
    const cobre = [...tb.querySelectorAll("#topRight .bell, #topActions > *")].filter((e) => e.offsetParent).some((e) => {
      const r = e.getBoundingClientRect();
      return r.left < rh.right - 1 && r.right > rh.left + 1 && r.top < rh.bottom - 1 && r.bottom > rh.top + 1;
    }) || [...tb.querySelectorAll("#topRight .bell, #topActions > *")].filter((e) => e.offsetParent).some((e) => {
      const r = e.getBoundingClientRect(), t = rg.getBoundingClientRect();
      return r.left < t.right - 1 && r.right > t.left + 1 && r.top < t.bottom - 1 && r.bottom > t.top + 1;
    });
    const trilha = document.getElementById("rotaTrilha");
    const natural = Math.ceil(rtx.width);
    const linhas = rg.getClientRects().length;
    return {
      titulo: h1.textContent, tituloW: Math.round(rh.width), natural,
      cortado: h1.scrollWidth > h1.clientWidth + 1 || rtx.right > rh.right + 1, linhasTitulo: linhas,
      cobre, linhasAcoes: tops.length, topoH: Math.round(rt.height),
      trilhaCortada: !!(trilha && trilha.offsetParent && trilha.scrollWidth > trilha.clientWidth + 1),
      lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      dirLeft: dir ? Math.round(dir.getBoundingClientRect().left) : 0, cls: tb.className,
    };
  });
}

async function rodar(w, h, modo) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript((m) => { try { localStorage.setItem("flow_theme", m); localStorage.removeItem("flow_menu_escondido"); } catch (e) {} }, modo);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && document.querySelector(".topbar"));
  await pag.waitForTimeout(600);
  const rot = `${w}x${h} ${modo}`;
  const celular = w <= 640;

  // ---- #76 topo
  for (const [rota, aba] of TELAS) {
    await abrir(pag, rota, aba);
    const m = await medirTopo(pag);
    const nome = `${rot} ${rota}${aba ? "/" + aba : ""}`;
    if (RELATORIO) console.log(nome.padEnd(40), JSON.stringify(m));
    if (!(celular && rota === "cmv")) checa(!m.lateral, `${nome}: rolagem lateral na página`);   // CMV no celular é a issue #77
    if (celular) continue;   // no celular o topo já tem regra própria (título numa linha, ações roláveis)
    checa(!m.cobre, `${nome}: algo cobre o título "${m.titulo}"`);
    checa(!m.cortado && m.linhasTitulo <= 1, `${nome}: título "${m.titulo}" cortado ou quebrado (${m.tituloW}px de ${m.natural}px, ${m.linhasTitulo} linhas)`);
    checa(m.linhasAcoes <= 1, `${nome}: ações do topo em ${m.linhasAcoes} linhas`);
    checa(m.topoH <= 72, `${nome}: topo com ${m.topoH}px`);
    checa(!m.trilhaCortada, `${nome}: caminho cortado`);
    if (["fichas", "estoque", "financeiro"].includes(rota) && (w === 1024 || w === 1280) && modo === "light")
      await pag.screenshot({ path: join(PRINTS, `medias-topo-${rota}${aba ? "-" + aba : ""}-${w}x${h}.png`), clip: { x: 0, y: 0, width: w, height: 140 } });
  }

  // ---- #78 buffet do dia
  await pag.evaluate(() => { buffetSub = "dia"; go("buffet"); });
  await pag.waitForTimeout(400);
  const bd = await pag.evaluate(() => {
    const v = document.getElementById("view");
    const linha = v.querySelector(".bd-row");
    if (!linha) return { semTabela: true, lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    const card = linha.closest(".card");
    const rc = card.getBoundingClientRect();
    // as ações (⋯ e Tirar do buffet) ficam visíveis dentro do cartão, sem rolar
    const acoes = [...v.querySelectorAll(".bd-row button, .bd-row .mini-del, .bd-row .bd-mais")].filter((b) => b.offsetParent);
    const fora = acoes.filter((b) => { const r = b.getBoundingClientRect(); return r.right > rc.right + 1 || r.left < rc.left - 1; }).length;
    const cel = [...card.querySelectorAll(".bd-row > *, .bd-row label, .bd-head > *")].filter((e) => e.offsetParent);
    const vazaLbl = cel.filter((e) => { const r = e.getBoundingClientRect(); return r.right > rc.right + 1; }).length
      + [...card.querySelectorAll(".bd-row .bd-l, .bd-row label")].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).length;
    return {
      viewW: Math.round(v.clientWidth), viewScroll: v.scrollWidth, linhaW: Math.round(linha.scrollWidth), cardW: Math.round(rc.width),
      cardScroll: card.scrollWidth > card.clientWidth + 1, acoes: acoes.length, fora, vazaLbl,
      lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
  if (RELATORIO) console.log(`${rot} buffet-dia`.padEnd(40), JSON.stringify(bd));
  checa(!bd.semTabela, `${rot} buffet do dia: tabela "Pratos do dia" não apareceu`);
  checa(!bd.lateral, `${rot} buffet do dia: rolagem lateral na página`);
  if (!bd.semTabela) {
    checa(bd.viewScroll <= bd.viewW + 1 && !bd.cardScroll, `${rot} buffet do dia: conteúdo mais largo que a área (${bd.viewScroll}/${bd.viewW}, linha ${bd.linhaW}, cartão ${bd.cardW})`);
    checa(bd.fora === 0, `${rot} buffet do dia: ${bd.fora} ações fora do cartão`);
    checa(bd.vazaLbl === 0, `${rot} buffet do dia: ${bd.vazaLbl} rótulos vazando no cartão`);
  }
  if ((w === 1024 || w === 1180 || w === 390) && modo === "light") await pag.locator(".bd-pratos").screenshot({ path: join(PRINTS, `medias-buffet-dia-${w}x${h}.png`) });

  // ---- #80 novo lançamento
  if (!celular || w === 390) {
    for (const via of ["lanc", "permuta"]) {
      await pag.evaluate(() => { try { closeModal(); } catch (e) {} });
      await abrir(pag, "financeiro", via);
      const ok = await pag.evaluate((v) => {
        if (v === "permuta") { permutaLancar("", false); return true; }
        lancarModal(); return true;
      }, via);
      await pag.waitForTimeout(350);
      const lm = await pag.evaluate(() => {
        const mb = document.querySelector("#modalRoot .modal-body");
        if (!mb) return { semModal: true };
        const roladores = [...mb.querySelectorAll("*")].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX));
        const modal = document.querySelector("#modalRoot .modal");
        const rm = modal.getBoundingClientRect();
        const ths = [...mb.querySelectorAll("[data-lm-th], .lm-th, .lm-head > *")].filter((e) => e.offsetParent);
        const thsFora = ths.filter((e) => { const r = e.getBoundingClientRect(); return r.right > rm.right + 1; }).length;
        const datas = [...mb.querySelectorAll('input[type="date"]')].filter((e) => e.offsetParent);
        const dataEstreita = datas.filter((e) => e.getBoundingClientRect().width < 128).length;   // dd/mm/aaaa + ícone sem encostar
        return {
          roladores: roladores.map((e) => `${e.className || e.tagName}:${e.scrollWidth}/${e.clientWidth}`),
          modalW: Math.round(rm.width), thsFora, dataEstreita, datas: datas.length,
          lateral: mb.scrollWidth > mb.clientWidth + 1 || document.documentElement.scrollWidth > document.documentElement.clientWidth,
        };
      });
      if (RELATORIO) console.log(`${rot} novo-lanc ${via}`.padEnd(40), JSON.stringify(lm));
      checa(ok && !lm.semModal, `${rot} novo lançamento (${via}): janela não abriu`);
      if (!lm.semModal) {
        checa(!lm.roladores.length, `${rot} novo lançamento (${via}): linha rola para o lado (${lm.roladores.join(", ")})`);
        checa(!lm.lateral, `${rot} novo lançamento (${via}): rolagem lateral`);
        checa(!celular ? lm.dataEstreita === 0 : true, `${rot} novo lançamento (${via}): ${lm.dataEstreita} campos de data estreitos demais`);
        checa(lm.thsFora === 0, `${rot} novo lançamento (${via}): ${lm.thsFora} cabeçalhos fora da janela`);
      }
      if ((w === 1280 || w === 1024 || w === 390) && modo === "light" && h !== 832) await pag.screenshot({ path: join(PRINTS, `medias-novo-lanc-${via}-${w}x${h}.png`) });
    }
    await pag.evaluate(() => { try { closeModal(); } catch (e) {} });
  }

  checa(!erros.length, `${rot}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

for (const modo of ["light", "dark"]) {
  for (const [w, h] of TAMANHOS) await rodar(w, h, modo);
  await rodar(390, 844, modo);
}
await nav.close(); srv.close();
if (falhas.length) { console.log(`telas-medias: FALHOU (${falhas.length})\n - ` + falhas.join("\n - ")); process.exit(1); }
console.log(`telas-medias: ok (prints em ${PRINTS})`);
