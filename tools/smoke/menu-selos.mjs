// Teste dos contadores do Financeiro no menu lateral (#135). Antes: duas bolinhas douradas com números coladas ao lado de
// "Financeiro", sem dizer o que eram. Agora: cada número fica no subitem a que pertence, com a explicação no title:
//   - notas aguardando definição de pagamento → Notas Pendentes (onde fica a fila desde 17/12/2026; antes era Contas a Pagar);
//   - notas da Sefaz para revisar → Lançamentos (onde fica a caixa da Sefaz).
// O item de 1º nível mostra no máximo UM ponto, sem número, e só quando algum número não está à vista (grupo recolhido ou
// subitem oculto), com as duas explicações no title. Cor pela cor do próprio menu (nada de dourado), no claro, no escuro e
// nos 3 temas opcionais; menu escondido no computador (body.side-off) sem erro. Sem rolagem lateral e sem erro de JS, em
// 1280 e 390 px (menu aberto no celular). Prints em tools/smoke/prints/menu-selos-*.png.
//
//   python3 ../preview_build.py && node menu-selos.mjs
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

// estado do menu do Financeiro, lido da tela
const estado = (pag) => pag.evaluate(() => {
  const a = document.querySelector('#nav a[data-route="financeiro"]');
  const sub = (k) => document.querySelector(`#nav [data-sub="financeiro:${k}"]`);
  const cont = (k) => { const s = sub(k); const c = s && s.querySelector(".nav-cont"); return c ? { n: c.textContent.trim(), title: s.getAttribute("title") || "", cor: getComputedStyle(c).color, corItem: getComputedStyle(s).color, fundo: getComputedStyle(c).backgroundColor, visivel: c.getBoundingClientRect().width > 0 } : null; };
  const pontos = [...a.querySelectorAll(".nav-ponto")];
  const p = pontos[0];
  const box = a.getBoundingClientRect();
  return {
    selosAntigos: a.querySelectorAll(".nav-badge").length,
    numerosNoItem: [...a.querySelectorAll("span")].filter((s) => /\d/.test(s.textContent || "")).length,
    pontos: pontos.length,
    pontoTitle: p ? p.title : "",
    pontoCor: p ? getComputedStyle(p).backgroundColor : "",
    itemCor: getComputedStyle(a).color,
    pontoDentro: p ? (() => { const r = p.getBoundingClientRect(); return r.width > 0 && r.right <= box.right + 0.5 && r.left >= box.left; })() : true,
    pend: cont("pend"), lanc: cont("lanc"),
    esperadoPend: pagtoPendentes().length,
    esperadoLanc: (NFE_CACHE || []).filter((x) => x.status === "nova").length,
  };
});
const DOURADO = /rgba?\(164, 138, 87/;

async function abrir(largura) {
  const ctx = await nav.newContext(largura < 600
    ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview): restaurante fictício completo (tools/preview_mock.js)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.waitForTimeout(1500);
  await pag.evaluate(() => { go("financeiro"); });
  await pag.waitForTimeout(400);
  if (largura < 600) { await pag.evaluate(() => toggleSidebar(true)); await pag.waitForTimeout(400); }
  return { ctx, pag, erros, banco };
}
const sobra = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const print = async (pag, nome, largura) => {
  const el = largura < 600 ? pag : pag.locator("#sidebar");
  await el.screenshot({ path: join(PRINTS, `menu-selos-${nome}-${largura}.png`) });
};

for (const largura of [1280, 390]) {
  const rot = `${largura} px`;
  const s = await abrir(largura);
  const { pag } = s;

  // grupo aberto: cada número no seu subitem, nenhum selo no item de 1º nível
  await pag.evaluate(() => navSubAlterna("financeiro", true));
  await pag.waitForTimeout(250);
  let e = await estado(pag);
  checa(e.esperadoPend >= 1, `${rot}: o preview precisa de nota aguardando definição de pagamento (preview_mock.js)`);
  checa(e.esperadoLanc >= 1, `${rot}: o preview precisa de nota da Sefaz para revisar (preview_mock.js)`);
  checa(e.selosAntigos === 0, `${rot}: ainda há ${e.selosAntigos} selo(s) com número colado(s) em "Financeiro"`);
  checa(e.numerosNoItem === 0, `${rot}: o item "Financeiro" mostra número`);
  checa(e.pontos === 0, `${rot}: com o grupo aberto e os números à vista, o item não deveria ter ponto`);
  checa(e.pend && e.pend.n === String(e.esperadoPend) && e.pend.visivel, `${rot}: Notas Pendentes deveria mostrar ${e.esperadoPend} (veio ${e.pend && e.pend.n})`);
  checa(e.pend && /aguardando definição de pagamento/.test(e.pend.title), `${rot}: Notas Pendentes sem a explicação do número`);
  checa(e.lanc && e.lanc.n === String(e.esperadoLanc) && e.lanc.visivel, `${rot}: Lançamentos deveria mostrar ${e.esperadoLanc} (veio ${e.lanc && e.lanc.n})`);
  checa(e.lanc && /Sefaz para revisar/.test(e.lanc.title), `${rot}: Lançamentos sem a explicação do número`);
  for (const k of ["pend", "lanc"]) if (e[k]) {
    checa(e[k].cor === e[k].corItem, `${rot}: número de ${k} com cor diferente do subitem (${e[k].cor} × ${e[k].corItem})`);
    checa(!DOURADO.test(e[k].fundo), `${rot}: número de ${k} com fundo dourado`);
  }
  await print(pag, "aberto", largura);

  // grupo recolhido: um ponto só, sem número, com as duas explicações
  await pag.evaluate(() => navSubAlterna("financeiro", false));
  await pag.waitForTimeout(250);
  e = await estado(pag);
  checa(e.pontos === 1, `${rot}: grupo recolhido deveria mostrar 1 ponto em "Financeiro" (veio ${e.pontos})`);
  checa(e.numerosNoItem === 0, `${rot}: grupo recolhido mostra número no item`);
  checa(/aguardando definição de pagamento/.test(e.pontoTitle) && /Sefaz para revisar/.test(e.pontoTitle), `${rot}: o ponto não explica os números (title: "${e.pontoTitle}")`);
  checa(e.pontoCor === e.itemCor, `${rot}: ponto com cor diferente do item (${e.pontoCor} × ${e.itemCor})`);
  checa(e.pontoDentro, `${rot}: ponto fora do item`);
  await print(pag, "recolhido", largura);

  // subitem oculto pelo "Editar menu": o número dele não está à vista → ponto
  await pag.evaluate(() => { navSubAlterna("financeiro", true); navOcultoSet("financeiro:pend", true); });
  await pag.waitForTimeout(250);
  e = await estado(pag);
  checa(e.pontos === 1, `${rot}: Notas Pendentes oculto deveria pôr o ponto em "Financeiro"`);
  // no modo de edição os números saem (fica só o olho)
  await pag.evaluate(() => navEditar(true));
  await pag.waitForTimeout(200);
  const nEdit = await pag.evaluate(() => document.querySelectorAll('#nav [data-sub^="financeiro:"] .nav-cont').length);
  checa(nEdit === 0, `${rot}: modo de edição mostra número junto do olho`);
  await pag.evaluate(() => { navEditar(false); navOcultoSet("financeiro:pend", false); });
  await pag.waitForTimeout(200);
  e = await estado(pag);
  checa(e.pontos === 0 && e.pend, `${rot}: Notas Pendentes de volta deveria tirar o ponto e mostrar o número`);

  // definir o pagamento de uma nota diminui o número sozinho
  const antes = e.esperadoPend;
  await pag.evaluate(() => { const g = pagtoPendentes()[0]; g.ids.forEach((id) => { const l = DB.lancamentos.find((x) => x.id === id); delete l.pagtoPendente; }); pagtoNavBadge(); });
  await pag.waitForTimeout(200);
  e = await estado(pag);
  checa(e.esperadoPend === antes - 1 && (antes - 1 === 0 ? !e.pend : e.pend && e.pend.n === String(antes - 1)), `${rot}: depois de definir um pagamento o número não baixou`);

  // escuro e temas opcionais: número e ponto com a cor do menu, nunca dourado
  for (const [tema, escuro] of [["", true], ["gala", false], ["gala", true], ["linho", false], ["linho", true], ["marinho", false]]) {
    await pag.evaluate(([t, d]) => { applyTheme(d ? "dark" : "light"); aplicarTema(t, false); navSubAlterna("financeiro", true); }, [tema, escuro]);
    await pag.waitForTimeout(250);
    e = await estado(pag);
    const r = `${rot} ${tema || "padrão"}${escuro ? " escuro" : ""}`;
    checa(e.lanc && e.lanc.cor === e.lanc.corItem && !DOURADO.test(e.lanc.fundo), `${r}: número de Lançamentos fora da cor do menu`);
    await pag.evaluate(() => navSubAlterna("financeiro", false));
    await pag.waitForTimeout(200);
    e = await estado(pag);
    checa(e.pontos === 1 && e.pontoCor === e.itemCor, `${r}: ponto fora da cor do menu`);
    if (escuro && (tema === "" || tema === "gala")) { await pag.evaluate(() => navSubAlterna("financeiro", true)); await pag.waitForTimeout(200); await print(pag, `${tema || "escuro"}${tema && escuro ? "-escuro" : ""}`, largura); }
  }
  await pag.evaluate(() => { applyTheme("light"); aplicarTema("", false); navSubAlterna("financeiro", true); });

  // menu escondido no computador
  if (largura >= 901) {
    await pag.evaluate(() => sideAplica(true));
    await pag.waitForTimeout(400);
    const vis = await pag.evaluate(() => getComputedStyle(document.getElementById("sidebar")).visibility);
    checa(vis === "hidden", `${rot}: menu escondido (side-off) ainda visível`);
    await pag.evaluate(() => sideAplica(false));
    await pag.waitForTimeout(400);
  }
  checa(await sobra(pag) <= 0, `${rot}: rolagem lateral`);
  checa(!s.erros.length, `${rot}: erro de JavaScript: ${s.erros[0]}`);
  checa(!s.banco.length, `${rot}: requisição ao Supabase: ${s.banco[0]}`);
  await s.ctx.close();
}

await nav.close();
srv.close();
if (falhas.length) { console.error("FALHOU (menu-selos):\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok (menu-selos): contadores do Financeiro nos subitens, um ponto discreto no item, em 1280 e 390 px");
