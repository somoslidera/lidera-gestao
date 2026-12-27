// #355: mínimo de alta temporada. Com o modo ligado, só a Lista de Compras calcula por ele (e ignora o crítico para a entrada);
// produto sem mínimo de alta, preparados, Posição e alertas não mudam. Roda contra o _site/ (sem banco), em 1280 e 390 px.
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
const checa = (c, m) => { if (!c) falhas.push(m); return c; };
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();

async function rodar(largura) {
  const L = `${largura}px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/#/estoque", { waitUntil: "load" });   // demo: restaurante fictício completo (padrão)
  await pag.waitForTimeout(900);
  const U = (f, a) => pag.evaluate(f, a);
  const lateral = () => U(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  const print = async (nome) => { if (largura >= 600) return; await U(() => { document.getElementById("toastRoot").innerHTML = ""; document.documentElement.style.scrollBehavior = "auto"; }); await pag.waitForTimeout(500); await pag.screenshot({ path: join(PRINTS, nome) }); };

  checa(await U(() => Object.values(DB.insumos).some((i) => +i.estoqueMinAlta > 0)), `${L}: o demo não tem produto com mínimo de alta`);
  // A: mínimo 10, crítico 4, alta 30, saldo 8. B: igual, sem alta. Nenhum entra em preparado, para a conta sair limpa
  await U(() => {
    const usados = new Set(Object.keys(estNecDerivada()));
    const L = Object.values(DB.insumos).filter((x) => estEstocavel(x) && x.noEstoque !== false && x.tipo !== "preparado" && !usados.has(x.id)).slice(0, 2);
    L.forEach((i) => { ["lcIncluir", "lcPular", "qtdPedir", "compra", "embNome", "embQtd", "estoqueMinAlta"].forEach((k) => delete i[k]); i.estoqueMin = 10; i.estoqueCrit = 4; i.estoqueAtual = 8; i.estoquePor = { [EST_ARM_PRINCIPAL]: 8 }; });
    L[0].estoqueMinAlta = 30; window.__A = L[0].id; window.__B = L[1].id; delete estCfg().altaTemporada;
    window.__foto = (alta) => JSON.stringify(estoqueItens(alta).filter((x) => !(x.minAlta > 0)).map((x) => [x.ins.id, x.naLista, x.necessidade, x.sugerido, x.produzir, x.derivado]));
    window.__comum = JSON.stringify(estoqueItens().map((x) => [x.ins.id, x.min, x.crit, x.comprar, x.necessidade]));
    LC.sub = "comprar"; LC.visao = "pedido"; LC.todos = false; LC.sel = []; estoqueTab = "compras"; viewEstoque();
  });
  const linha = () => U(() => { const t = document.querySelector(`#view tr[data-id="${__A}"]`); return t ? { q: t.querySelector("input.lc-q").value, est: t.querySelector(".lc-est-t").textContent } : null; });
  checa((await linha()) === null && !(await U(() => !!document.querySelector(".lc-alta"))), `${L}: modo desligado: o produto entrou na Lista ou a faixa apareceu`);

  // (1) liga pela tela
  const abreFiltros = async () => { await pag.waitForTimeout(150); /* o botão nasce no quadro seguinte ao redesenho da tela */ const f = pag.locator("#view .bfx-bt[aria-expanded=false]"); if (await f.count()) { await f.first().click(); await pag.waitForTimeout(250); } };
  await abreFiltros();
  await pag.locator("#view .lc-opcoes-bt").click();
  await pag.locator(".lc-alta-op").click();
  await pag.waitForTimeout(200);
  checa(await U(() => DB.fin.estoqueCfg.altaTemporada === true), `${L}: o modo não ficou no estoqueCfg`);
  checa(/Modo alta temporada ligado/.test(await U(() => (document.querySelector(".lc-alta") || {}).textContent || "")), `${L}: sem a faixa do modo`);
  let l = await linha();
  checa(l && l.q === "22" && /de 30/.test(l.est), `${L}: ligado: esperado pedir 22 de 30, veio ${JSON.stringify(l)}`);
  checa(!(await lateral()), `${L}: rolagem lateral na Lista`);
  await print("minimo-alta-lista-390.png");
  // embalagem de 12 arredonda 22 para 24
  checa(await U(() => { const i = DB.insumos[__A]; i.embNome = "caixa"; i.embQtd = 12; const s = lcItem(__A).sugerido; delete i.embNome; delete i.embQtd; return s; }) === 24, `${L}: não arredondou para a embalagem`);

  // (2) sem mínimo de alta e porcionados: igual; alertas, Posição e saúde pelo comum
  checa(await U(() => __foto(true) === __foto(false)), `${L}: o modo mudou produto sem mínimo de alta ou preparado`);
  checa(await U(() => JSON.stringify(estoqueItens().map((x) => [x.ins.id, x.min, x.crit, x.comprar, x.necessidade])) === __comum), `${L}: o cálculo comum mudou com o modo ligado`);
  checa(await U(() => { const p = Object.values(DB.insumos).find((x) => x.tipo === "preparado" && estEstocavel(x) && x.noEstoque !== false); p.estoqueMinAlta = 999999; const x = estoqueItens(true).find((y) => y.ins.id === p.id), y = estoqueItens().find((z) => z.ins.id === p.id); delete p.estoqueMinAlta; return x.produzir === y.produzir && !x.alta; }), `${L}: o modo mexeu no produzir`);

  // (3) Funil também mostra; Posição tem a coluna editável
  await U(() => { LC.visao = "funil"; viewEstoque(); });
  checa(await U(() => !!document.querySelector(".lc-alta")), `${L}: o Funil sem a faixa`);
  await U(() => { LC.visao = "pedido"; estoqueFiltro = "Todos"; estoqueCmvF = "todos"; estoqueTab = "contagem"; viewEstoque(); });
  const cel = pag.locator(`#estoqueTbody tr[data-ins="${await U(() => __B)}"] [data-min-alta] input`);
  checa(await cel.count() === 1, `${L}: a Posição sem o campo Mínimo alta`);
  await cel.fill("25");
  checa(await U(() => DB.insumos[__B].estoqueMinAlta) === 25, `${L}: editar na Posição não gravou`);
  checa(!(await lateral()), `${L}: rolagem lateral na Posição`);
  await cel.scrollIntoViewIfNeeded(); await print("minimo-alta-posicao-390.png");
  // sem a permissão: só leitura
  const so = await U(() => { const f = podeIdeal; podeIdeal = () => false; viewEstoque(); const c = document.querySelector(`#estoqueTbody tr[data-ins="${__A}"] [data-min-alta]`); const r = { inp: !!c.querySelector("input"), t: c.textContent.trim() }; podeIdeal = f; return r; });
  checa(!so.inp && /^30/.test(so.t), `${L}: sem permissão devia ser só leitura ${JSON.stringify(so)}`);

  // (4) cadastro do produto
  await U(() => editInsumo(__A));
  checa(await pag.locator("#i_estminalta").inputValue() === "30", `${L}: o cadastro não mostra o mínimo de alta`);
  await pag.locator("#i_estminalta").scrollIntoViewIfNeeded(); await print("minimo-alta-cadastro-390.png");
  await pag.locator("#i_estminalta").fill("40");
  await pag.locator("#modalRoot .modal-foot .btn-primary").last().click(); await pag.waitForTimeout(300);
  checa(await U(() => DB.insumos[__A].estoqueMinAlta) === 40, `${L}: salvar o cadastro não gravou o mínimo de alta`);

  // (5) desligar pela faixa
  await U(() => { closeModal(); estoqueTab = "compras"; viewEstoque(); });
  await pag.locator(".lc-alta a").click();
  checa((await linha()) === null && await U(() => !estAltaLigada()), `${L}: desligar não voltou ao cálculo comum`);
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}
await rodar(1280);
await rodar(390);
await nav.close(); srv.close();
if (falhas.length) { console.error("minimo-alta: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("minimo-alta: ok");
