// Teste do tema visual opcional (#45, protótipo): Configurações → Aparência.
//  1. Seletor DESLIGADO (padrão): o Flow fica idêntico à main, menos a fonte dos números (KPI e dado saem da
//     serifa e passam para o token --font-num, Inter com algarismos tabulares): fora desses elementos, tudo bate.
//  4. Fonte dos números: em cada aparência (Atual e as 3 direções), nas telas principais (Dashboard, Financeiro,
//     DRE, Fluxo, Posição, CMV, Folha, Engenharia, Desperdícios, Buffet…), todo KPI e número de tabela usa a
//     fonte do token --font-num, e nenhum texto que é só número sai em serifa.
//  (1, continuação) Compara, contra um _site montado da main
//     (merge-base), os estilos computados de todos os elementos e o print, no Dashboard, Posição e
//     Contagem física, em 1280 e 390 px, claro e escuro. Também confere que o body não ganha data-tema
//     e que nenhuma fonte extra é carregada.
//  2. Cada direção LIGADA (gala, linho, marinho), nas mesmas telas (e na janela de Nova contagem), em
//     1280 e 390 px, claro e escuro: sem rolagem lateral, sem erro de JavaScript, número do KPI na fonte
//     nova com algarismos tabulares e sem corte (valor na casa dos milhões), contraste mínimo do texto
//     (4,5:1; 3:1 para texto grande), medido nos pixels do print.
//  3. O seletor em Configurações liga, troca e desliga o tema, e a escolha fica no aparelho após recarregar.
//  Com a constante TEMAS_OPCIONAIS=false do index.html (desligado até o lançamento, #167): as partes 2 e 3 viram
//  "o 'flow_tema' salvo é ignorado (sem data-tema, sem fonte extra, chave preservada) e Aparência não mostra a
//  escolha, com o claro/escuro da lua funcionando"; a parte 4 confere só a aparência Atual.
// Prints de cada direção × tela × claro/escuro em prints/tema-*.png.
//
//   python3 ../preview_build.py && node tema.mjs
//   (FLOW_TEMA_BASE=<ref> troca a referência da parte 1; padrão: merge-base com origin/main)
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "../..");
const SITE = join(RAIZ, "_site");
const PRINTS = join(AQUI, "prints");
const TEMAS = ["gala", "linho", "marinho"];
const MODOS = ["light", "dark"];
const LARGURAS = [1280, 390];
const TELAS = ["dashboard", "posicao", "contar"];
const falhas = [];
const avisos = [];
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

// ---------- servidores (_site desta branch e _site da main) ----------
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css" };
async function servir(raiz) {
  const srv = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const arq = resolve(raiz, "." + p);
      if (!arq.startsWith(raiz)) { res.writeHead(403); return res.end(); }
      res.writeHead(200, { "Content-Type": TIPOS[extname(arq)] || "application/octet-stream" });
      res.end(await readFile(arq));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  return { srv, url: `http://127.0.0.1:${srv.address().port}` };
}
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { encoding: "utf8" }).trim();
let ref = process.env.FLOW_TEMA_BASE;
if (!ref) { try { ref = git("merge-base", "HEAD", "origin/main"); } catch { ref = "origin/main"; } }
const TMP = await mkdtemp(join(tmpdir(), "flow-tema-"));
// leva todo tools/preview_* que existir na referência (o preview_mock.js do #56 passou a ser exigido pelo build) e o que o build
// importa: desde o #201 o preview_build.py atualiza o MAPA.md (tools/mapa.py, que usa o cortar.py e o montar.py), e desde o #388 o montar.py importa o arquitetura.py
const prev = git("ls-tree", "-r", "--name-only", ref, "tools/").split("\n").filter((p) => /^tools\/(preview_[^/]+|mapa\.py|cortar\.py|montar\.py|arquitetura\.py)$/.test(p));
// desde o #203 a referência pode não ter o index.html commitado: aí leva o src/ e o build monta a partir dele
const temIndex = git("ls-tree", "--name-only", ref, "index.html") === "index.html";
const temSrc = git("ls-tree", "--name-only", ref, "src") === "src";
const tar = execFileSync("git", ["-C", RAIZ, "archive", ref, ...(temIndex ? ["index.html"] : []), ...(temSrc ? ["src"] : []), "pdv", "versao.json", ...prev], { maxBuffer: 256 * 1024 * 1024 });
execFileSync("tar", ["-x", "-C", TMP], { input: tar });
execFileSync("python3", [join(TMP, "tools/preview_build.py"), "--out", join(TMP, "_site")], { stdio: "ignore" });
const atual = await servir(SITE);
const LIGADOS = !/const TEMAS_OPCIONAIS\s*=\s*false/.test(await readFile(join(SITE, "index.html"), "utf8"));
const base = await servir(join(TMP, "_site"));

const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

async function abrir(url, largura, modo, tema) {
  const movel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: movel ? 844 : 900 }, ...(movel ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(([m, t]) => { try { localStorage.setItem("flow_theme", m); if (t) localStorage.setItem("flow_tema", t); } catch (e) {} }, [modo, tema || ""]);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(url + "/?demo=base", { waitUntil: "load" });   // demo simples (sem tools/preview_mock.js)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  // sem transições nem animações: o menu (#57) anima seta e submenu, e medir no meio da animação dá centésimos de px de diferença
  await pag.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
  await pag.evaluate(() => document.fonts.ready);
  await pag.waitForTimeout(400);
  return { ctx, pag, erros };
}
// abre a tela; a faixa PREVIEW e o botão Simular (só do preview) ficam escondidos para o print e o contraste
async function irPara(pag, tela) {
  await pag.evaluate((t) => {
    if (document.querySelector(".modal-overlay")) closeModal();
    if (t === "dashboard") go("dashboard");
    else { go("estoque"); estoqueTab = t === "posicao" ? "contagem" : "contar"; viewEstoque(); if (t === "contar-janela") { estContagemNova(); if (!estContDraft.arm) { estContDraft.arm = EST_ARM_PRINCIPAL; estContagemNova(); } } }
    document.documentElement.style.scrollBehavior = "auto";
    ["flowPreviewFaixa", "fsimBtn"].forEach((id) => { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; });
    document.documentElement.classList.remove("fsim-faixa");   // espaço da faixa no fim da tela (#84): só do preview, a main de comparação pode não ter
  }, tela);
  await pag.waitForTimeout(500);
  await pag.evaluate(() => document.fonts.ready);
  await pag.waitForTimeout(150);
}

// ---------- 1. desligado = igual à main, menos a fonte dos números ----------
// A ÚNICA diferença aceita entre a aparência Atual e a main: KPI e número de dado saem da Fraunces (serifada)
// e passam para o token --font-num (Inter), com algarismos tabulares. Nesses elementos (NUM_SEL) a fonte, os
// algarismos e a largura/altura da caixa do texto podem mudar; cor, tamanho da letra, peso, espaçamento e todo
// o resto têm de bater. Em qualquer outro elemento, tudo tem de bater. O print é comparado com os números
// escondidos nas duas páginas: fora deles, a tela é idêntica pixel a pixel.
const NUM_SEL = '.kpi .k-val,.dsh-kpi-val,.dsh-pe-n,.dsh-pe-comp b,.be-num,.calc-box .big b,.dot,.eng-rank,.mod-cost .v,.gp-stat .v,svg text[font-family="var(--font-num)"],[style*="--font-num"]';
const PROPS = ["color", "background-color", "background-image", "font-family", "font-size", "font-weight", "letter-spacing", "text-transform", "line-height", "padding", "margin", "border-top", "border-bottom", "border-left", "border-right", "border-radius", "box-shadow", "width", "height", "display", "opacity", "backdrop-filter", "font-variant-numeric"];
const LIVRES = ["font-family", "font-variant-numeric", "width", "height"].map((p) => PROPS.indexOf(p));
const SERIFA = /fraunces|georgia|times|(^|,)\s*serif\s*$/i;
// Ruído de medição (#65): sob carga, a mesma página mede larguras e alturas com diferença de 1/64 px (0,015625).
// Só em width e height, aceita até 0,05 px; cor, fonte, espaçamento e todo o resto continuam exigindo igualdade.
const TOL_PX = 0.05;
const MEDIDAS = ["width", "height"].map((p) => PROPS.indexOf(p));
const pertoPx = (a, b) => { const m = /^(-?[\d.]+)px$/, x = m.exec(a), y = m.exec(b); return !!(x && y) && Math.abs(+x[1] - +y[1]) <= TOL_PX; };
// No print, o mesmo ruído desloca o antisserrilhado de algumas letras. Aceita até PIX_TOL pixels diferentes
// (canal com diferença acima de 24 de 255); uma mudança de verdade (cor, borda, bloco que mudou de lugar) passa disso.
const PIX_TOL = 40;
async function difPixels(pa, pb) {
  if (pa.equals(pb)) return 0;
  const pg = await nav.newPage();
  try {
    return await pg.evaluate(async ([a, b]) => {
      const img = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); return i; };
      const [ia, ib] = [await img(a), await img(b)];
      if (ia.width !== ib.width || ia.height !== ib.height) return Infinity;
      const dados = (i) => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
      const da = dados(ia), db = dados(ib);
      let n = 0;
      for (let k = 0; k < da.length; k += 4) if (Math.abs(da[k] - db[k]) > 24 || Math.abs(da[k + 1] - db[k + 1]) > 24 || Math.abs(da[k + 2] - db[k + 2]) > 24) n++;
      return n;
    }, [pa.toString("base64"), pb.toString("base64")]);
  } finally { await pg.close(); }
}
const elsDe = () => [document.body, ...document.body.querySelectorAll("*")].filter((e) => !["SCRIPT", "STYLE", "LINK"].includes(e.tagName) && !e.closest("#fsimPainel") && !(window.__semMoldura && e.closest(".topbar,#sidebar .brand")) && !(window.__semTopoToque && e.closest("#rotaSetas,.topbar .tt-wrap")));
async function retrato(pag) {
  return pag.evaluate(([props, sel, fn]) => {
    const els = new Function("return (" + fn + ")()")();
    return {
      tema: document.body.getAttribute("data-tema"),
      fontes: [...document.querySelectorAll('link[id^="temaFonte"]')].length,
      token: getComputedStyle(document.body).getPropertyValue("--font-num").trim(),
      num: els.map((e, i) => (e.matches(sel) ? i : -1)).filter((i) => i >= 0),
      linhas: els.map((e) => { const cs = getComputedStyle(e); return [e.tagName + (e.id && !e.closest("svg") ? "#" + e.id : ""), ...props.map((p) => cs.getPropertyValue(p))]; }),
    };
  }, [PROPS, NUM_SEL, elsDe.toString()]);
}
const esconder = (pag, idx) => pag.evaluate(([idx, fn]) => { const els = new Function("return (" + fn + ")()")(); idx.forEach((i) => { if (els[i]) els[i].style.visibility = "hidden"; }); }, [idx, elsDe.toString()]);
// Cabeçalho fixo das tabelas (#125, conferido em thead-fixo.mjs): o thead ficou sticky (o navegador o desenha numa camada
// própria, e o texto muda de suavização), o th ganhou o fundo do cartão (antes transparente, sobre o mesmo cartão) e, na tabela
// mais larga que a tela, o thead desce com a rolagem (animação ligada à rolagem); a barra de filtros logo acima da tabela também
// ficou presa (thf-barra), assim como a linha de títulos sem <thead> (thf-cab-linha) e a das listas em grade (thf-cab).
// Na comparação com a main, esses efeitos são
// desfeitos nas DUAS páginas (um <style> não entra no retrato); todo o resto continua tendo de bater. Desde que o #138 entrou,
// a main de comparação também tem o cabeçalho fixo: desfazer só aqui fazia a Posição diferir da própria main (#164).
const neutro125 = (pag) => pag.evaluate(() => {
  // Dica (i) (#269): o botão (i) e o invólucro do rótulo dos KPIs do Dashboard são novos; saem das DUAS páginas para o resto da tela continuar tendo de bater.
  document.querySelectorAll(".dica-bt").forEach((e) => e.remove());
  document.querySelectorAll(".dsh-lblw").forEach((e) => e.replaceWith(...e.childNodes));
  // Dica dos gráficos (#376): as barras do Dashboard trocaram o <title> nativo do SVG pela dica própria; o <title> (invisível) sai das DUAS páginas.
  document.querySelectorAll("#view .dsh-chart title").forEach((e) => e.remove());
  // Indicadores de saúde da Posição (#159): o card "Dias de estoque" e a classe kpi7 (7 cartões = 4+3) são novos, e a faixa de alertas
  // ganha o "(há N dias)" da última contagem (num <span> que na main não existe). Saem das DUAS páginas; o resto continua tendo de bater.
  // Sem o card, a grade volta a ter a classe da main: com CMV real (kpi7 → kpi5 kpi6); sem ele, só kpi5 (o kpi6 passou a valer com 6 cartões).
  document.querySelectorAll("#view [data-pos-dias]").forEach((e) => { const g = e.parentElement; e.remove(); if (g) g.classList.contains("kpi7") ? g.classList.remove("kpi7") : g.classList.remove("kpi6"); });
  document.querySelectorAll("#view [data-cont-prazo]").forEach((e) => { e.childNodes.forEach((n) => { if (n.nodeType === 3) n.textContent = n.textContent.replace(/\s*\((hoje|há [^)]*)\)/, ""); }); e.replaceWith(...e.childNodes); });
  // Meta Piso: Manual · Equilíbrio (#400): o alternador no rodapé do card da Meta é novo; sai das DUAS páginas (na main não tira nada).
  // Sem meta lançada, o rodapé do card só existe para o alternador: sai junto, se ficar vazio.
  document.querySelectorAll("#view .dsh-mb-alt").forEach((e) => { const pai = e.parentElement; e.remove(); if (pai && pai.classList.contains("dsh-pe-base") && !pai.textContent.trim()) pai.remove(); });
  // a barra de filtros presa (thf-barra) volta a ser comum: sem a classe, sem top, sem o fundo estendido
  // Custos Fixos religado (22/12/2026): o subitem do Financeiro volta ao menu; some das DUAS páginas, senão a main de comparação
  // (ainda sem ele) difere em 2 elementos. Depois que a main tiver a volta, esta linha pode sair.
  document.querySelectorAll('.nav-sa[data-sub="financeiro:custosfixos"]').forEach((e) => e.remove());
  // Barra de busca e filtros marcada (#306, 19/12/2026): no celular a barra da Posição vira, de propósito, uma faixa fina e presa
  // (busca + botão "Filtros", com os filtros recolhidos), e a altura da tela cai junto (a barra ia a 240 px, fica em 44 px).
  // tools/smoke/filtros-presos.mjs confere esse desenho. Aqui a marcação sai das DUAS páginas (na main não tira nada): sem data-fixa
  // o botão não é recriado, a barra volta aberta e solta, como na main, e todo o resto da tela continua tendo de bater.
  document.querySelectorAll("#view [data-fixa]").forEach((e) => { [e, ...e.querySelectorAll("*")].forEach((x) => { for (const at of ["data-fixa", "data-fixa-n", "data-fixa-de", "data-fixa-busca", "data-fixa-antes", "data-fixa-fica"]) x.removeAttribute(at); }); });
  document.querySelectorAll("#view .bfx-bt").forEach((e) => e.remove());
  document.querySelectorAll("#view .bfx-linha").forEach((e) => { e.classList.remove("bfx-linha", "bfx-ab"); e.style.removeProperty("--bfx-w"); });
  document.querySelectorAll(".thf-corta,.thf-bfc").forEach((e) => e.classList.remove("thf-corta", "thf-bfc"));
  { const v = document.getElementById("view"); if (v) v.style.removeProperty("--bfx-alt"); }
  document.querySelectorAll(".thf-barra").forEach((e) => { e.classList.remove("thf-barra", "thf-barra-estreita"); e.style.top = ""; e.style.removeProperty("--thf-lados"); e.style.removeProperty("--thf-fundo"); });
  if (document.getElementById("neutro125")) return; const st = document.createElement("style"); st.id = "neutro125";
  st.textContent = "@media screen and (min-width:641px){#view table.thf-larga{border-collapse:collapse!important}#view table>thead{position:static!important;animation:none!important;transform:none!important}#view table>thead>tr>th{background-color:transparent!important}#view tr.thf-cab-linha>*{position:static!important;background-color:transparent!important;box-shadow:none!important}#view .thf-cab{position:static!important;background-color:transparent!important;box-shadow:none!important}}"; document.head.appendChild(st); });
let comparacoes = 0, numsTrocados = 0;
// uma combinação (largura × modo): devolve as falhas e quantos números trocaram de fonte
async function compararModo(largura, modo) {
  const f = []; let nums = 0;
  const checa = (cond, msg) => { if (!cond) f.push(msg); };
  const a = await abrir(atual.url, largura, modo, "");
  const b = await abrir(base.url, largura, modo, "");
  // Topo novo (03/12/2026): ações da tela antes de Salvo · impressora · sino · sol, e o esconder-menu no lugar do sol.
  // Enquanto a main de comparação ainda tem o topo antigo (sem #sideBtnTopo), a barra do topo e o cabeçalho do menu
  // ficam fora da comparação nas DUAS páginas (o resto da tela continua tendo de bater). Com a main nova, volta tudo.
  if (!(await b.pag.evaluate(() => !!document.getElementById("sideBtnTopo"))))
    for (const p of [a.pag, b.pag]) await p.evaluate(() => { window.__semMoldura = true; const st = document.createElement("style"); st.textContent = ".topbar,#sidebar .brand{visibility:hidden!important}"; document.head.appendChild(st); });
  // Alvos de toque do topo (#83, 19/12/2026): no celular as setas ‹ › passam de 26×34 para 38×38 e o caminho ganha área de toque,
  // de propósito (tools/smoke/toque.mjs confere as medidas e que o topo não cresce). Enquanto a main de comparação tiver as setas
  // de 26 px, as setas, o título e o caminho ficam fora da comparação nas DUAS páginas; o resto do topo e da tela continua tendo de bater.
  if (largura <= 640 && (await b.pag.evaluate(() => { const e = document.getElementById("rnVoltar"); return !!e && getComputedStyle(e).width === "26px"; })))
    for (const p of [a.pag, b.pag]) await p.evaluate(() => { window.__semTopoToque = true; const st = document.createElement("style"); st.textContent = "#rotaSetas,.topbar .tt-wrap{visibility:hidden!important}"; document.head.appendChild(st); });
  for (const tela of TELAS) {
    await irPara(a.pag, tela); await irPara(b.pag, tela); await neutro125(a.pag); await neutro125(b.pag); await a.pag.waitForTimeout(100);
    // #159: tirar o card novo muda a altura da Posição depois do primeiro neutro125, e o observador da barra presa a prende de novo (só aqui);
    // repetir a neutralização nas DUAS páginas, idempotente, solta a barra outra vez. Nada é afrouxado: a mesma limpeza roda nas duas.
    await neutro125(a.pag); await neutro125(b.pag); await a.pag.waitForTimeout(100);
    const ra = await retrato(a.pag), rb = await retrato(b.pag);
    const nome = `desligado ${largura} ${modo} ${tela}`;
    checa(ra.tema === null, `${nome}: body ganhou data-tema="${ra.tema}"`);
    checa(ra.fontes === 0, `${nome}: carregou fonte do tema sem ninguém escolher`);
    checa(/^'?Inter/.test(ra.token), `${nome}: na aparência Atual o --font-num deveria ser Inter (${ra.token})`);
    checa(ra.linhas.length === rb.linhas.length, `${nome}: ${ra.linhas.length} elementos aqui, ${rb.linhas.length} na main`);
    // sem serifa (03/12/2026): o que na main sai em serifa (títulos em Fraunces) passa a sair em sans; nesses
    // elementos a fonte e a caixa do texto podem mudar, como nos números, e o print os esconde nas duas páginas
    const famI = PROPS.indexOf("font-family") + 1;
    const exSerifa = rb.linhas.map((m, k) => (m && SERIFA.test(m[famI]) && ra.linhas[k] && !SERIFA.test(ra.linhas[k][famI]) ? k : -1)).filter((k) => k >= 0);
    const ehNum = new Set([...ra.num, ...exSerifa]);
    ra.linhas.forEach((l, k) => checa(!SERIFA.test(l[famI]), `${nome}: ${l[0]} ainda em serifa (${l[famI]})`));
    const difs = [];
    ra.linhas.forEach((l, k) => {
      const m = rb.linhas[k]; if (!m) return;
      // Região de avisos (18/12/2026): o #toastRoot vazio mudou de propósito (pilha fixa, flex, com largura própria); enquanto a main
      // de comparação tiver a caixa antiga ele fica fora da conta. Não é tema: tools/smoke/avisos.mjs confere a região.
      if (/#toastRoot$/.test(l[0])) return;
      l.forEach((v, j) => {
        if (v === m[j]) return;
        if (ehNum.has(k) && LIVRES.includes(j - 1)) return;
        if (MEDIDAS.includes(j - 1) && pertoPx(v, m[j])) return;
        difs.push(`elemento ${k} ${l[0]}${ehNum.has(k) ? " (número)" : ""}: ${PROPS[j - 1] || "tag"} aqui "${v}", na main "${m[j]}"`);
      });
    });
    checa(!difs.length, `${nome}: ${difs.length} diferença(s) além da fonte dos números:\n     ${difs.slice(0, 5).join("\n     ")}`);
    const fam = PROPS.indexOf("font-family") + 1, tab = PROPS.indexOf("font-variant-numeric") + 1;
    ra.num.forEach((k) => {
      const l = ra.linhas[k];
      checa(!SERIFA.test(l[fam]) && /^"?Inter/.test(l[fam]), `${nome}: número ${l[0]} fora do token (${l[fam]})`);
      checa(/tabular-nums/.test(l[tab]), `${nome}: número ${l[0]} sem algarismos tabulares`);
    });
    nums += ra.num.length;
    if (tela === "dashboard" && largura === 1280 && modo === "light") { await a.pag.screenshot({ path: join(PRINTS, "fonte-atual-dashboard-depois.png") }); await b.pag.screenshot({ path: join(PRINTS, "fonte-atual-dashboard-antes.png") }); }
    await esconder(a.pag, [...ehNum]); await esconder(b.pag, [...ehNum]);
    const pa = await a.pag.screenshot(), pb = await b.pag.screenshot();
    const npx = await difPixels(pa, pb);
    checa(npx <= PIX_TOL, `${nome}: fora dos números, o print difere da main (${npx === Infinity ? "tamanho diferente" : npx + " pixels; tolerância " + PIX_TOL})`);
  }
  checa(!a.erros.length, `desligado ${largura} ${modo}: erro de JavaScript: ${a.erros.join(" | ")}`);
  await a.ctx.close(); await b.ctx.close();
  return { f, nums };
}
for (const largura of LARGURAS) for (const modo of MODOS) {
  // a fonte chega da internet: se uma das duas páginas mediu antes de a Inter assentar, a largura dos textos difere
  // em centésimos de pixel. Uma segunda tentativa tira esse ruído; diferença de verdade falha nas duas.
  let r = await compararModo(largura, modo);
  if (r.f.length) { avisos.push(`desligado ${largura} ${modo}: 1ª comparação diferiu (${r.f.length}); repetida`); r = await compararModo(largura, modo); }
  falhas.push(...r.f); numsTrocados += r.nums; comparacoes += TELAS.length;
}

// ---------- 2. cada direção ligada ----------
// mede contraste nos pixels do print: fundo = cor que mais aparece em 4 pontos ao redor do texto
async function contraste(ctx, pag, nome) {
  const itens = await pag.evaluate(() => {
    const vis = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const cs = getComputedStyle(x); if (cs.visibility === "hidden" || cs.display === "none" || parseFloat(cs.opacity) < 1) return false; } return true; };
    const out = [];
    const raizes = [document.getElementById("view"), document.querySelector(".topbar"), document.querySelector(".modal")].filter(Boolean);
    const W = innerWidth, H = innerHeight;
    raizes.forEach((r) => r.querySelectorAll("*").forEach((e) => {
      if (e.closest("svg,select,option,textarea,.tc-vazio")) return;
      const tn = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
      if (!tn.length || !vis(e)) return;
      const rg = document.createRange(); rg.selectNodeContents(tn[0]);
      const q = rg.getClientRects()[0]; if (!q || q.width < 2) return;
      if (q.left < 6 || q.top < 4 || q.right > W - 6 || q.bottom > H - 4) return;
      const cs = getComputedStyle(e);
      // texto por cima de outro elemento posicionado (ex.: rótulo sobre gráfico) fica de fora
      const topo = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      if (!topo || !(topo === e || e.contains(topo))) return;
      out.push({ txt: tn[0].textContent.trim().slice(0, 40), cor: cs.color, fs: parseFloat(cs.fontSize), fw: parseInt(cs.fontWeight) || 400,
        pts: [[q.left - 4, q.top + q.height / 2], [q.right + 4, q.top + q.height / 2], [q.left + q.width / 2, q.top - 2], [q.left + q.width / 2, q.bottom + 2],
          [q.left - 4, q.top + 2], [q.left - 4, q.bottom - 2], [q.right + 4, q.top + 2], [q.right + 4, q.bottom - 2], [q.left + q.width / 4, q.top - 2], [q.right - q.width / 4, q.bottom + 2]] });
    }));
    return out;
  });
  const png = (await pag.screenshot()).toString("base64");
  const aux = await ctx.newPage();
  const vw = await pag.evaluate(() => innerWidth);
  const res = await aux.evaluate(async ({ png, itens, vw }) => {
    const img = new Image(); img.src = "data:image/png;base64," + png; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const k = img.width / vw || 1;
    const px = (x, y) => { const d = g.getImageData(Math.max(0, Math.min(img.width - 1, Math.round(x * k))), Math.max(0, Math.min(img.height - 1, Math.round(y * k))), 1, 1).data; return [d[0], d[1], d[2]]; };
    const lum = ([r, gg, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b); };
    const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return m; };
    const ruins = [];
    for (const it of itens) {
      const ps = it.pts.map(([x, y]) => px(x, y));
      const perto = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 24;
      let fundo = ps[0], melhor = -1;
      ps.forEach((p) => { const n = ps.filter((q) => perto(p, q)).length; if (n > melhor) { melhor = n; fundo = p; } });
      const m = rgb(it.cor); let cor = m.slice(0, 3); const al = m.length > 3 ? m[3] : 1;
      if (al < 1) cor = cor.map((v, i) => v * al + fundo[i] * (1 - al));
      const l1 = lum(cor), l2 = lum(fundo), cr = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const grande = it.fs >= 24 || (it.fs >= 18.66 && it.fw >= 700);
      if (cr < (grande ? 3 : 4.5)) ruins.push(`"${it.txt}" ${cr.toFixed(2)}:1 (${it.cor} sobre rgb(${fundo.join(",")}))`);
    }
    return { n: itens.length, ruins };
  }, { png, itens, vw });
  await aux.close();
  checa(res.n > 5, `${nome}: contraste sem texto para medir (${res.n})`);
  checa(!res.ruins.length, `${nome}: contraste baixo em ${res.ruins.length} texto(s): ${res.ruins.slice(0, 6).join("; ")}`);
  return res.n;
}
async function kpi(pag, nome, tema) {
  await pag.evaluate(async (tema) => { const fam = { gala: "Geist", linho: "Figtree", marinho: "Geist" }[tema]; try { await document.fonts.load(`600 20px "${fam}"`, "0123"); } catch (e) {} kpiFit(document.getElementById("view")); }, tema);
  const r = await pag.evaluate((tema) => {
    const vals = [...document.querySelectorAll("#view .kpi .k-val, #view .dsh-kpi-val")].filter((e) => e.offsetParent);
    if (!vals.length) return { n: 0 };
    const cs = getComputedStyle(vals[0]);
    const fonte = cs.fontFamily, tab = cs.fontVariantNumeric;
    const fam = { gala: "Geist", linho: "Figtree", marinho: "Geist" }[tema];
    const carregada = document.fonts.check(`600 20px "${fam}"`, "0123456789");
    const textos = ["R$ 9.999.999,99", "R$ 13.860,00", "-R$ 276.988,23"];
    const orig = vals.map((e) => e.textContent);
    let cortados = 0;
    for (const txt of textos) {
      vals.forEach((e) => { e.textContent = txt; });
      kpiFit(document.getElementById("view"));
      cortados += vals.filter((e) => {
        const k = e.closest(".kpi,.dsh-kpi").getBoundingClientRect(), v = e.getBoundingClientRect();
        return e.scrollWidth > e.clientWidth || v.right > k.right + 0.5 || parseFloat(getComputedStyle(e).fontSize) < 12;
      }).length;
    }
    vals.forEach((e, i) => { e.textContent = orig[i]; }); kpiFit(document.getElementById("view"));
    return { n: vals.length, cortados, fonte, tab, fam, carregada };
  }, tema);
  if (!r.n) return;
  checa(r.fonte.startsWith(`"${r.fam}"`) || r.fonte.startsWith(r.fam), `${nome}: número do KPI não está na fonte do tema (${r.fonte})`);
  checa(/tabular-nums/.test(r.tab), `${nome}: número do KPI sem algarismos tabulares (${r.tab})`);
  if (!r.carregada) avisos.push(`${nome}: a fonte ${r.fam} não carregou (sem internet?); medido com a fonte reserva`);
  checa(r.cortados === 0, `${nome}: ${r.cortados} valor(es) de KPI cortado(s) com valor longo`);
}
let medidos = 0, telasLigadas = 0, ignorados = 0;
if (!LIGADOS) for (const tema of TEMAS) for (const modo of MODOS) for (const largura of LARGURAS) {
  // desligado até o lançamento (#167): quem já tinha escolhido volta ao padrão, sem perder a escolha salva
  const { ctx, pag, erros } = await abrir(atual.url, largura, modo, tema);
  for (const tela of TELAS) {
    await irPara(pag, tela);
    const nome = `${tema} salvo (desligado) ${modo} ${largura} ${tela}`;
    const est = await pag.evaluate(() => ({ tema: document.body.getAttribute("data-tema"), dark: document.body.classList.contains("dark"),
      fontes: document.querySelectorAll('link[id^="temaFonte"]').length, salvo: localStorage.getItem("flow_tema"),
      lateral: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    checa(est.tema === null, `${nome}: body ganhou data-tema="${est.tema}" com o tema desligado`);
    checa(est.fontes === 0, `${nome}: carregou fonte do tema desligado`);
    checa(est.salvo === tema, `${nome}: a escolha salva sumiu do aparelho (${est.salvo})`);
    checa(est.dark === (modo === "dark"), `${nome}: modo claro/escuro trocado`);
    checa(est.lateral <= 0, `${nome}: rolagem lateral de ${est.lateral}px`);
    ignorados++;
  }
  checa(!erros.length, `${tema} salvo (desligado) ${modo} ${largura}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}
if (LIGADOS) for (const tema of TEMAS) for (const modo of MODOS) for (const largura of LARGURAS) {
  const { ctx, pag, erros } = await abrir(atual.url, largura, modo, tema);
  for (const tela of [...TELAS, "contar-janela"]) {
    await irPara(pag, tela);
    const nome = `${tema} ${modo} ${largura} ${tela}`;
    const est = await pag.evaluate(() => ({ tema: document.body.getAttribute("data-tema"), dark: document.body.classList.contains("dark"),
      lateral: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    checa(est.tema === tema, `${nome}: body sem data-tema="${tema}" (${est.tema})`);
    checa(est.dark === (modo === "dark"), `${nome}: modo claro/escuro trocado`);
    checa(est.lateral <= 0, `${nome}: rolagem lateral de ${est.lateral}px`);
    await pag.screenshot({ path: join(PRINTS, `tema-${tema}-${modo === "dark" ? "escuro" : "claro"}-${tela}-${largura}.png`) });
    medidos += await contraste(ctx, pag, nome);
    if (tela !== "contar-janela") await kpi(pag, nome, tema);
    telasLigadas++;
  }
  checa(!erros.length, `${tema} ${modo} ${largura}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

// ---------- 3. o seletor em Configurações ----------
if (!LIGADOS) for (const largura of LARGURAS) {
  // desligado: Aparência sem a escolha de tema; o claro/escuro (botão da lua) continua e funciona
  const { ctx, pag, erros } = await abrir(atual.url, largura, "light", "gala");
  await pag.evaluate(() => { go("conta"); contaTab = "aparencia"; viewConta(); });
  await pag.waitForTimeout(300);
  checa(await pag.locator(".tm-op, .tm-grid").count() === 0, `aparência ${largura}: ainda mostra a escolha de tema`);
  checa(await pag.locator("#view .ttl", { hasText: "Cores do restaurante" }).count() === 1, `aparência ${largura}: sumiu o cartão Cores do restaurante`);
  checa(await pag.evaluate(() => !document.body.hasAttribute("data-tema")), `aparência ${largura}: body com data-tema`);
  await pag.evaluate(() => toggleTheme());
  checa(await pag.evaluate(() => document.body.classList.contains("dark") && localStorage.getItem("flow_theme") === "dark"), `aparência ${largura}: o botão da lua não ligou o escuro`);
  await pag.evaluate(() => toggleTheme());
  checa(await pag.evaluate(() => !document.body.classList.contains("dark")), `aparência ${largura}: o botão da lua não voltou ao claro`);
  await pag.screenshot({ path: join(PRINTS, `tema-aparencia-desligado-${largura}.png`) });
  const lat = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(lat <= 0, `aparência ${largura}: rolagem lateral de ${lat}px`);
  checa(!erros.length, `aparência ${largura}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}
if (LIGADOS) for (const largura of LARGURAS) {
  const { ctx, pag, erros } = await abrir(atual.url, largura, "light", "");
  await pag.evaluate(() => { go("conta"); contaTab = "aparencia"; viewConta(); });
  await pag.waitForTimeout(300);
  const ops = await pag.locator(".tm-op").count();
  checa(ops === 4, `seletor ${largura}: ${ops} opções (esperado Atual + 3 direções)`);
  checa(await pag.locator(".tm-op.on").first().innerText().then((t) => t.includes("Atual")), `seletor ${largura}: "Atual" não vem marcado por padrão`);
  await pag.locator(".tm-op", { hasText: "Noite de gala" }).click();
  checa(await pag.evaluate(() => document.body.dataset.tema === "gala" && localStorage.getItem("flow_tema") === "gala"), `seletor ${largura}: escolher Noite de gala não ligou o tema`);
  await pag.screenshot({ path: join(PRINTS, `tema-seletor-${largura}.png`) });
  await pag.reload({ waitUntil: "load" });
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  checa(await pag.evaluate(() => document.body.dataset.tema === "gala"), `seletor ${largura}: a escolha não ficou após recarregar`);
  await pag.evaluate(() => { go("conta"); contaTab = "aparencia"; viewConta(); });
  await pag.locator(".tm-op", { hasText: "Marinho moderno" }).click();
  checa(await pag.evaluate(() => document.body.dataset.tema === "marinho"), `seletor ${largura}: trocar para Marinho moderno não funcionou`);
  await pag.locator(".tm-op", { hasText: "Atual" }).click();
  checa(await pag.evaluate(() => !document.body.hasAttribute("data-tema") && localStorage.getItem("flow_tema") === null), `seletor ${largura}: voltar para Atual não desligou o tema`);
  const lat = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(lat <= 0, `seletor ${largura}: rolagem lateral de ${lat}px`);
  checa(!erros.length, `seletor ${largura}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

// ---------- 4. fonte dos números: uma só por aparência, nunca serifada ----------
// Em cada aparência (Atual e as 3 direções), nas telas principais: todo KPI (NUM_SEL) e todo número de tabela
// (td.num) usa a fonte do token --font-num; e nenhum texto que é só número (valor, %, quantidade) sai em serifa.
const TELAS_FONTE = [["dashboard", () => go("dashboard")], ["financeiro", () => { finTab = "visao"; go("financeiro"); }], ["dre", () => { finTab = "dre"; go("financeiro"); }],
  ["fluxo", () => { finTab = "fluxo"; go("financeiro"); }], ["custos-fixos", () => { finTab = "custosfixos"; go("financeiro"); }], ["posicao", () => { estoqueTab = "contagem"; go("estoque"); }],
  ["lista-de-compras", () => { estoqueTab = "compras"; go("estoque"); }], ["cmv", () => go("cmv")], ["folha", () => go("folha")], ["engenharia", () => go("engenharia")],
  ["desperdicio", () => go("desperdicio")], ["buffet", () => go("buffet")], ["fichas", () => go("fichas")]];
let numsFonte = 0;
for (const tema of LIGADOS ? ["", ...TEMAS] : [""]) for (const largura of LARGURAS) {
  const { ctx, pag, erros } = await abrir(atual.url, largura, "light", tema);
  for (const [tela, ir] of TELAS_FONTE) {
    await pag.evaluate("(" + ir.toString() + ")()");
    await pag.waitForTimeout(450);
    const r = await pag.evaluate((sel) => {
      const prim = (f) => f.split(",")[0].trim().replace(/["']/g, "");
      const token = prim(getComputedStyle(document.body).getPropertyValue("--font-num"));
      const vis = (e) => e.getClientRects().length > 0;
      const alvo = [...document.querySelectorAll("#view " + sel.split(",").join(",#view ") + ",#view td.num")].filter(vis);
      const fora = alvo.filter((e) => prim(getComputedStyle(e).fontFamily) !== token).map((e) => `${e.className || e.tagName}: ${prim(getComputedStyle(e).fontFamily)}`);
      const semTab = alvo.filter((e) => !e.matches("td.num") && !/tabular-nums/.test(getComputedStyle(e).fontVariantNumeric)).map((e) => String(e.className || e.tagName));
      // texto que é só número, em qualquer lugar da tela: não pode estar em serifa
      const serif = [];
      document.querySelectorAll("#view *").forEach((e) => {
        if (!vis(e) || e.closest("script,style")) return;
        const t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
        if (!/\d/.test(t) || t.replace(/R\$|[\d\s.,%+\-−–—:/x×]/g, "").length > 3) return;
        const f = getComputedStyle(e).fontFamily;
        if (/fraunces|georgia|times/i.test(f) || /^\s*serif/i.test(f)) serif.push(`"${t.slice(0, 20)}" (${prim(f)})`);
      });
      // o número não pode vazar da caixa em que está (a fonte nova é um pouco mais larga que a serifada)
      const vaza = alvo.filter((e) => !e.matches("td.num") && !e.closest("svg")).filter((e) => {
        const rg = document.createRange(); rg.selectNodeContents(e); const q = rg.getBoundingClientRect(); if (!q.width) return false;
        const p = e.parentElement, pr = p.getBoundingClientRect(), pd = parseFloat(getComputedStyle(p).paddingRight) || 0;
        return q.right > pr.right - pd + 1 || e.scrollWidth > e.clientWidth + 1;
      }).map((e) => `"${e.textContent.trim().slice(0, 18)}"`);
      return { token, n: alvo.length, vaza: [...new Set(vaza)], fora: [...new Set(fora)], semTab: [...new Set(semTab)], serif: [...new Set(serif)], rota: location.hash };
    }, NUM_SEL);
    const nome = `fonte ${tema || "atual"} ${largura} ${tela}`;
    checa(r.token && !SERIFA.test(r.token), `${nome}: o token --font-num está serifado ou vazio (${r.token})`);
    checa(!r.fora.length, `${nome}: número fora do token ${r.token}: ${r.fora.slice(0, 6).join("; ")}`);
    checa(!r.semTab.length, `${nome}: KPI sem algarismos tabulares: ${r.semTab.slice(0, 6).join("; ")}`);
    checa(!r.serif.length, `${nome}: número em fonte serifada: ${r.serif.slice(0, 6).join("; ")}`);
    checa(!r.vaza.length, `${nome}: número vazando da caixa: ${r.vaza.slice(0, 6).join("; ")}`);
    numsFonte += r.n;
    if (largura === 1280 && ["financeiro", "dre", "folha", "engenharia", "cmv"].includes(tela) && (tema === "" || tema === "gala")) await pag.screenshot({ path: join(PRINTS, `fonte-${tema || "atual"}-${tela}.png`) });
  }
  checa(!erros.length, `fonte ${tema || "atual"} ${largura}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

await nav.close(); atual.srv.close(); base.srv.close();
await rm(TMP, { recursive: true, force: true });
avisos.forEach((a) => console.log("aviso: " + a));
if (falhas.length) { console.log(`tema: FALHOU (${falhas.length})\n - ` + falhas.join("\n - ")); process.exit(1); }
console.log(`tema: ok (desligado = main em ${comparacoes} telas, menos a fonte de ${numsTrocados} números; fonte dos números conferida em ${numsFonte} elementos nas ${LIGADOS ? 4 : 1} aparência(s); ${LIGADOS ? "" : `temas DESLIGADOS (#167): escolha salva ignorada em ${ignorados} telas; `}${telasLigadas} telas com tema, ${medidos} textos com contraste medido; prints em ${PRINTS})`);
