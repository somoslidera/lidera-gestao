// Teste do cabeçalho fixo das tabelas (#125). Rola como a pessoa rola: roda do mouse num ponto fixo da área da tela (na margem
// esquerda, fora da tabela), em 1280, 1440 e 1024 px, e mede com getBoundingClientRect o <thead> contra o topo de quem rola.
// Em cada tela com tabela comprida (lista abaixo), depois de a tabela subir 300 px além do topo:
//   - o thead está no topo da área visível (±2 px) e por cima das linhas (elementFromPoint);
//   - as colunas do cabeçalho alinhadas com as da linha logo abaixo (também depois de rolar de lado, na tabela larga);
//   - fundo opaco e a sombra só depois de rolar;
// Telas obrigatórias (têm de ter tabela comprida no restaurante fictício): Posição, Movimentações, Produtos, Lançamentos realizados
// (cabeçalho de 2 linhas, com filtros), Fluxo de Caixa, Histórico de compras e Folha. As outras entram se tiverem tabela comprida.
// Também: Posição ordena clicando no cabeçalho grudado; tabela dentro de tabela não gruda; impressão com thead comum;
// claro, escuro e Noite de gala; Painel Lidera de mentira; em 390 px nada muda (table.tc sem cabeçalho, nada sticky,
// .scroll-x intacto, sem rolagem lateral). Sem erro de JS e sem chamada ao banco. Roda contra o _site/ (sem banco).
// Imprime a lista de telas conferidas.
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
const BASE = process.env.FLOW_URL || `http://127.0.0.1:${srv.address().port}`;
const falhas = [];
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
function checa(cond, msg) { if (!cond) falhas.push(msg); }

async function abrir(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: 800 }, ...(largura <= 640 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/");
  await pag.waitForFunction(() => document.querySelector("#view") && document.querySelector("#view").children.length, null, { timeout: 30000 });
  await pag.waitForTimeout(1500);
  await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
  return { ctx, pag, erros, banco };
}
async function tela(pag, hash, js) {
  await pag.evaluate((h) => { location.hash = h; }, hash);
  await pag.waitForTimeout(800);
  if (js) { await pag.evaluate(js); await pag.waitForTimeout(600); }
  await pag.evaluate(() => { const v = document.getElementById("view"); v.scrollTop = 0; document.scrollingElement.scrollTop = 0; });
  await pag.waitForTimeout(200);
}

// a maior tabela visível (fora de tabela) da raiz e as medidas do cabeçalho contra o topo de quem rola
const MEDE = (raizSel) => {
  const raiz = document.querySelector(raizSel || "#view");
  const ts = [...raiz.querySelectorAll("table")].filter((t) => t.tHead && !t.parentElement.closest("table") && t.offsetParent);
  // a primeira tabela comprida (mais alta que a área visível), na ordem da tela; senão, a maior
  const t = ts.find((x) => x.offsetHeight > innerHeight) || ts.sort((a, b) => b.offsetHeight - a.offsetHeight)[0];
  if (!t) return null;
  // quem rola a página: o #view (ou a janela, o painel); o invólucro que só rola de lado não conta
  let r = t.closest(".modal-body,#adminScreen,#consScreen,#view");
  if (r && getComputedStyle(r).overflowY === "visible") r = null;
  if (!r) r = document.body;
  const vis = r && r !== document.body ? r.getBoundingClientRect() : { top: 0 };
  const h = t.tHead.getBoundingClientRect(), tb = t.getBoundingClientRect();
  const ths = [...t.tHead.rows[t.tHead.rows.length - 1].cells];
  const linha = [...t.tBodies].flatMap((b) => [...b.rows]).find((tr) => { const b = tr.getBoundingClientRect(); return b.top >= h.bottom - 1 && tr.cells.length === ths.length && tr.offsetParent; });
  const desalinhadas = linha ? ths.map((th, i) => { const a = th.getBoundingClientRect(), b = linha.cells[i].getBoundingClientRect(); return Math.abs(a.left - b.left) > 1.5 || Math.abs(a.right - b.right) > 1.5 ? (th.textContent.trim() || i) : null; }).filter((x) => x !== null) : ["sem linha"];
  const cx = Math.min(Math.max(h.left + 30, 1), innerWidth - 2), cy = h.top + Math.min(h.height / 2, 10);
  const el = document.elementFromPoint(cx, cy);
  const card = t.closest(".card") ? getComputedStyle(t.closest(".card")).backgroundColor : null;
  return {
    alturaTab: Math.round(tb.height), visTop: Math.round(vis.top), cabTop: Math.round(h.top), tabTop: Math.round(tb.top),
    cabPorCima: !!(el && t.tHead.contains(el)), noPonto: el ? el.tagName + "." + String(el.className).slice(0, 40) : "nada",
    preso: t.classList.contains("thf-preso"), larga: t.classList.contains("thf-larga"), desalinhadas,
    fundo: getComputedStyle(ths[0]).backgroundColor, card, rola: r && r !== document.body ? (r.id || r.className) : "página",
    fimPagina: r !== document.body ? r.scrollTop >= r.scrollHeight - r.clientHeight - 1 : innerHeight + scrollY >= document.documentElement.scrollHeight - 1,
  };
};
const opaco = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ""); if (!m) return false; const p = m[1].split(",").map((x) => parseFloat(x)); return p.length < 4 || p[3] >= 0.99; };

// roda do mouse num ponto fixo da área da tela (margem esquerda, fora da tabela) até a tabela subir 300 px além do topo
async function rolaPagina(pag, raizSel) {
  const p = await pag.evaluate((sel) => { const v = document.querySelector(sel || "#view").getBoundingClientRect(); return { x: v.left + 10, y: Math.round(v.top + Math.min(v.height, innerHeight - v.top) / 2) }; }, raizSel);
  await pag.mouse.move(p.x, p.y);
  let m = null;
  for (let i = 0; i < 60; i++) {
    await pag.mouse.wheel(0, 120); await pag.waitForTimeout(30);
    m = await pag.evaluate(MEDE, raizSel); if (!m || m.tabTop < m.visTop - 300 || m.fimPagina) break;
  }
  await pag.waitForTimeout(300);
  return pag.evaluate(MEDE, raizSel);
}

function confere(m, rot) {
  checa(m.tabTop < m.visTop - 50, `${rot}: a tabela não rolou (topo ${m.tabTop}, área ${m.visTop})`);
  checa(Math.abs(m.cabTop - m.visTop) <= 2, `${rot}: cabeçalho fora do topo (cabeçalho ${m.cabTop}, área visível ${m.visTop}, rola ${m.rola}${m.larga ? ", larga" : ""})`);
  checa(m.cabPorCima, `${rot}: cabeçalho coberto (${m.noPonto})`);
  checa(m.preso, `${rot}: sem a sombra com o cabeçalho grudado`);
  checa(!m.desalinhadas.length, `${rot}: colunas desalinhadas: ${m.desalinhadas.join(", ")}`);
  checa(opaco(m.fundo), `${rot}: fundo do cabeçalho transparente (${m.fundo})`);
}

const OBRIG = true;
const TELAS = [
  ["#/estoque/posicao", "Estoque › Posição", OBRIG], ["#/estoque/movimentacoes", "Estoque › Movimentações", OBRIG],
  ["#/estoque/contar", "Estoque › Contagem física"], ["#/estoque/producao", "Estoque › Produção"], ["#/estoque/requisicoes", "Estoque › Requisições"],
  ["#/estoque/baixa-por-vendas", "Estoque › Baixa por vendas"], ["#/estoque/vendas-por-produto", "Estoque › Vendas por produto"],
  ["#/estoque/lista-de-compras", "Estoque › Lista de Compras"], ["#/estoque/historico-de-compras", "Estoque › Histórico de compras", OBRIG],
  ["#/produtos", "Produtos", OBRIG], ["#/fichas-tecnicas", "Fichas Técnicas"],
  ["#/financeiro/lancamentos", "Financeiro › Lançamentos realizados", OBRIG, "lancAba='feitos';viewFinanceiro()"],
  ["#/financeiro/contas-a-pagar", "Financeiro › Contas a Pagar"], ["#/financeiro/contas-a-receber", "Financeiro › Contas a Receber"],
  ["#/financeiro/fluxo-de-caixa", "Financeiro › Fluxo de Caixa", OBRIG], ["#/financeiro/dre", "Financeiro › DRE"],
  ["#/financeiro/custos-fixos", "Financeiro › Custos Fixos"], ["#/financeiro/conciliacao", "Financeiro › Conciliação"],
  ["#/folha", "Folha de Pagamento", OBRIG], ["#/cmv", "Controle de CMV"], ["#/desperdicios", "Desperdícios"], ["#/engenharia-de-menu", "Engenharia de Menu"],
  ["#/buffet", "Buffet"], ["#/equipe", "Equipe"], ["#/checklists", "Checklists"],
];
const relatorio = new Map();
const nota = (nome, txt) => { if (!relatorio.has(nome)) relatorio.set(nome, new Set()); relatorio.get(nome).add(txt); };

for (const largura of [1280, 1440, 1024]) {
  const { ctx, pag, erros, banco } = await abrir(largura);
  for (const [h, nome, obrig, js] of TELAS) {
    await tela(pag, h, js);
    const antes = await pag.evaluate(MEDE);
    if (!antes) { checa(!obrig, `${largura} ${nome}: sem tabela`); nota(nome, "sem tabela com cabeçalho"); continue; }
    const vista = await pag.evaluate(() => document.getElementById("view").clientHeight);
    if (antes.alturaTab < vista) { checa(!obrig, `${largura} ${nome}: tabela curta (${antes.alturaTab} px)`); nota(nome, `tabela cabe na tela (${antes.alturaTab} px), nada a fixar`); continue; }
    checa(!antes.preso, `${largura} ${nome}: sombra antes de rolar`);
    const m = await rolaPagina(pag);
    confere(m, `${largura} ${nome}`);
    // tabela larga: rolar de lado mantém cabeçalho e colunas alinhados
    if (m.larga) {
      await pag.evaluate(() => { const t = [...document.querySelectorAll("#view table.thf-larga")].find((x) => x.offsetHeight > innerHeight); const w = t.parentElement.closest(".scroll-x,.folha-scroll,.bf-scroll") || t.parentElement; w.scrollLeft = 150; });
      await pag.waitForTimeout(200);
      const m2 = await pag.evaluate(MEDE);
      checa(!m2.desalinhadas.length && Math.abs(m2.cabTop - m2.visTop) <= 2, `${largura} ${nome}: depois de rolar de lado, cabeçalho ${m2.cabTop}/${m2.visTop}, desalinhadas ${m2.desalinhadas.join(", ")}`);
    }
    nota(nome, m.larga ? "conferida (tabela larga, rola de lado)" : "conferida");
    if (largura === 1280 && /Posição|Fluxo|Lançamentos/.test(nome)) await pag.screenshot({ path: join(PRINTS, `thead-fixo-${nome.replace(/\W+/g, "-").toLowerCase()}-${largura}.png`) });
  }

  // Posição: ordenar clicando no cabeçalho grudado
  await tela(pag, "#/estoque/posicao");
  await rolaPagina(pag);
  const alvo = await pag.evaluate(() => { const t = document.querySelector("#view table.est-pos"); const th = t.tHead.querySelector("th.th-sort"); const r = th.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, txt: th.textContent.trim() }; });
  await pag.mouse.click(alvo.x, alvo.y); await pag.waitForTimeout(600);
  const depois = await pag.evaluate(() => document.querySelector("#view table.est-pos th.th-sort").textContent.trim());
  const r1 = await pag.evaluate(MEDE);
  checa(depois !== alvo.txt, `${largura} posição: clicar no cabeçalho grudado não ordenou (${alvo.txt} → ${depois})`);
  checa(Math.abs(r1.cabTop - r1.visTop) <= 2 && r1.cabPorCima, `${largura} posição: depois de ordenar, cabeçalho fora do topo (${r1.cabTop}/${r1.visTop})`);

  // tabela dentro de tabela não gruda
  const aninhada = await pag.evaluate(() => { const t = document.querySelector("#view table"); const td = t.tBodies[0].rows[0].cells[0]; const d = document.createElement("table"); d.innerHTML = "<thead><tr><th>x</th></tr></thead><tbody><tr><td>1</td></tr></tbody>"; td.appendChild(d); const p = getComputedStyle(d.tHead).position; d.remove(); return p; });
  checa(aninhada === "static", `${largura}: tabela dentro de tabela com cabeçalho ${aninhada}`);

  // impressão: thead comum, sem deslocamento
  await pag.emulateMedia({ media: "print" });
  const imp = await pag.evaluate(() => [...document.querySelectorAll("#view table")].filter((t) => t.tHead).map((t) => getComputedStyle(t.tHead)).filter((cs) => cs.position !== "static" || (cs.transform !== "none" && cs.animationName !== "none")).length);
  checa(!imp, `${largura}: na impressão ${imp} cabeçalho(s) continuam fixos`);
  await pag.emulateMedia({ media: "screen" });

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

// Painel Lidera (clientes fictícios do botão Simular): a tela do painel rola e as tabelas dele seguem a regra
{
  const { ctx, pag, erros } = await abrir(1280);
  await pag.click("#fsimBtn"); await pag.click("#fsimLidera"); await pag.waitForTimeout(1500);
  const info = await pag.evaluate(() => { const b = document.getElementById("adminScreen"); const ts = b ? [...b.querySelectorAll("table")].filter((t) => t.tHead && t.offsetParent) : []; return { n: ts.length, maior: ts.length ? Math.max(...ts.map((t) => t.offsetHeight)) : 0, sticky: ts.filter((t) => getComputedStyle(t.tHead).position === "sticky").length }; });
  nota("Painel Lidera", info.n ? `${info.n} tabela(s), ${info.sticky} com cabeçalho sticky${info.maior < 700 ? ", todas cabem na tela" : ""}` : "sem tabela com cabeçalho na lista");
  checa(info.sticky === info.n, `painel Lidera: ${info.n - info.sticky} tabela(s) sem cabeçalho sticky`);
  if (info.n && info.maior >= 700) { const m = await rolaPagina(pag, "#adminScreen"); confere(m, "painel Lidera"); }
  checa(!erros.length, `painel Lidera: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

// claro, escuro e Noite de gala: fundo do cabeçalho opaco e igual ao do cartão, na tabela que cabe e na larga
for (const [tema, escuro] of [["", false], ["", true], ["gala", false], ["gala", true]]) {
  const { ctx, pag, erros } = await abrir(1280);
  await pag.evaluate(([tm, esc]) => { if (tm) document.body.dataset.tema = tm; document.body.classList.toggle("dark", esc); }, [tema, escuro]);
  const rot = `${tema || "atual"} ${escuro ? "escuro" : "claro"}`;
  for (const h of ["#/financeiro/fluxo-de-caixa", "#/estoque/posicao"]) {
    await tela(pag, h);
    const m = await rolaPagina(pag);
    checa(m.cabPorCima && Math.abs(m.cabTop - m.visTop) <= 2, `${rot} ${h}: cabeçalho fora do topo (${m.cabTop}/${m.visTop})`);
    checa(opaco(m.fundo) && (!m.card || m.fundo === m.card), `${rot} ${h}: fundo do cabeçalho ${m.fundo}, cartão ${m.card}`);
    if (escuro && !tema && /fluxo/.test(h)) await pag.screenshot({ path: join(PRINTS, "thead-fixo-fluxo-escuro-1280.png") });
  }
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

// 390 px: nada muda
{
  const { ctx, pag, erros, banco } = await abrir(390);
  for (const [h, nome, , js] of TELAS.filter((x) => x[2])) {
    await tela(pag, h, js);
    const m = await pag.evaluate(() => ({
      sticky: [...document.querySelectorAll("#view table")].filter((t) => t.tHead && (getComputedStyle(t.tHead).position === "sticky" || getComputedStyle(t.tHead).animationName !== "none")).length,
      tcCab: [...document.querySelectorAll("#view table.tc")].filter((t) => t.tHead && getComputedStyle(t.tHead).display !== "none").length,
      sx: [...document.querySelectorAll("#view .scroll-x")].filter((e) => getComputedStyle(e).overflowX !== "auto").length,
      lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    checa(!m.sticky, `390 ${nome}: ${m.sticky} cabeçalho(s) fixo(s) no celular`);
    checa(!m.tcCab, `390 ${nome}: table.tc com cabeçalho à vista`);
    checa(!m.sx, `390 ${nome}: .scroll-x sem overflow-x auto`);
    checa(!m.lateral, `390 ${nome}: rolagem lateral`);
    if (/Posição/.test(nome)) await pag.screenshot({ path: join(PRINTS, "thead-fixo-posicao-390.png") });
  }
  checa(!erros.length, `390: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `390: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await nav.close(); srv.close();
console.log("Telas:");
for (const [nome, s] of relatorio) console.log(`  ${nome}: ${[...s].join(" · ")}`);
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: cabeçalho fixo nas tabelas (1280, 1440, 1024, painel, temas, impressão e 390 px)");
