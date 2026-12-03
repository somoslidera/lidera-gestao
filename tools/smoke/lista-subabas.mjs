// Teste de Estoque → Lista de Compras em subabas: em vez das seções empilhadas, a tela abre na subaba Comprar (fornecedores
// e total) e as outras (Produzir, Comprados, Em espera, Não vou comprar) aparecem só com item, cada uma com a sua seção
// aberta e sem as outras. As subabas ficam presas abaixo das abas. No computador, o cabeçalho de cada tabela de fornecedor
// fica preso abaixo das duas barras; no celular a tabela vira cartões e o nome do fornecedor fica preso. "Imprimir lista"
// de outra subaba volta para Comprar antes de imprimir; a subaba não fica no aparelho (recarregou, abre em Comprar). Sem rolagem lateral nem erro de JS, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node lista-subabas.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" };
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
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();
const SECAO = { produzir: ".lc-porc", comprados: ".lc-comprados", espera: ".lc-espera", pulados: ".lc-pulados" };

for (const w of [1280, 390]) {
  const ctx = await nav.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, hasTouch: w < 600 });
  const pag = await ctx.newPage();
  const erros = []; pag.on("pageerror", (e) => erros.push(String(e))); pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício completo, com itens em todas as seções)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(1500);
  await pag.evaluate(() => { LC.sub = "comprar"; LC.todos = false; estoqueTab = "compras"; go("estoque"); });
  await pag.waitForTimeout(700);
  const ini = await pag.evaluate((SECAO) => ({
    subs: [...document.querySelectorAll("#view>.pill-filter.subabas button")].map((b) => b.dataset.aba),
    on: (document.querySelector("#view>.pill-filter.subabas button.on") || {}).dataset?.aba,
    fixa: !!document.querySelector("#view>.pill-filter.subabas.aba-fixa"),
    outras: Object.values(SECAO).filter((s) => document.querySelector("#view " + s)),
    forn: document.querySelectorAll("#view .lc-card .lc-tab").length,
  }), SECAO);
  checa(ini.on === "comprar" && ini.fixa, `${w}: não abriu em Comprar com a subaba presa (${JSON.stringify(ini)})`);
  checa(["produzir", "comprados", "espera", "pulados"].every((k) => ini.subs.includes(k)), `${w}: faltam subabas (${ini.subs.join(", ")})`);
  checa(!ini.outras.length && ini.forn >= 3, `${w}: Comprar mostra outras seções (${ini.outras.join(", ")}) ou poucos fornecedores (${ini.forn})`);

  for (const k of ["produzir", "comprados", "espera", "pulados"]) {
    await pag.locator(`#view .subabas button[data-aba="${k}"]`).click(); await pag.waitForTimeout(400);
    const r = await pag.evaluate(([k, SECAO]) => ({
      sec: !!document.querySelector("#view " + SECAO[k]),
      outras: Object.entries(SECAO).filter(([x, s]) => x !== k && document.querySelector("#view " + s)).map(([x]) => x),
      forn: document.querySelectorAll("#view .lc-card .lc-tab").length,
      aberto: [...document.querySelectorAll("#view details")].every((d) => d.open),
      lado: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }), [k, SECAO]);
    checa(r.sec && !r.outras.length && !r.forn, `${w} ${k}: seção errada ${JSON.stringify(r)}`);
    checa(r.aberto, `${w} ${k}: seção fechada dentro da subaba`);
    checa(r.lado <= 1, `${w} ${k}: rolagem lateral (${r.lado}px)`);
  }
  // busca em Comprar acha o produto de outra subaba: "Também em: Em espera (1)", com link; lá aparece "Buscando … · limpar a busca"
  await pag.evaluate(() => { LC.sub = "comprar"; viewEstoque(); });
  const nomeEsp = await pag.evaluate(() => _lcSubNomes.espera.find((n) => !_lcSubNomes.comprar.includes(n)));
  await pag.locator("#lcBusca").fill(nomeEsp); await pag.waitForTimeout(250);
  const dica = await pag.locator("#lcBuscaOutras").innerText();
  checa(/Também em: .*Em espera \(1\)/.test(dica), `${w}: a busca por ${nomeEsp} não mostrou "Também em: Em espera (1)" (${dica})`);
  await pag.locator("#lcBuscaOutras a", { hasText: "Em espera" }).click(); await pag.waitForTimeout(400);
  const bus = await pag.evaluate((n) => ({ on: (document.querySelector("#view>.pill-filter.subabas button.on") || {}).dataset?.aba,
    vis: [...document.querySelectorAll("#view .lc-espera tr[data-n]")].filter((t) => t.style.display !== "none").map((t) => t.dataset.n),
    aviso: !!document.querySelector("#view .lc-busca-ativa") }), nomeEsp);
  checa(bus.on === "espera" && bus.vis.length === 1 && bus.vis[0] === nomeEsp && bus.aviso, `${w}: o link da busca não abriu Em espera filtrada (${JSON.stringify(bus)})`);
  await pag.locator("#view .lc-busca-ativa a").click(); await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => !LC_Q && !document.querySelector("#view .lc-busca-ativa")), `${w}: "limpar a busca" não limpou`);

  // a subaba não fica no aparelho: depois de recarregar, a Lista abre em Comprar
  await pag.evaluate(() => { LC.sub = "pulados"; viewEstoque(); lcSet("agrup", LC.agrup); });
  await pag.reload({ waitUntil: "load" }); await pag.waitForFunction(() => typeof go === "function" && DB); await pag.waitForTimeout(1200);
  await pag.evaluate(() => { estoqueTab = "compras"; go("estoque"); }); await pag.waitForTimeout(500);
  const rec = await pag.evaluate(() => ({ on: (document.querySelector("#view>.pill-filter.subabas button.on") || {}).dataset?.aba, salvo: /"sub"/.test(localStorage.getItem("flow_lc") || "") }));
  checa(rec.on === "comprar" && !rec.salvo, `${w}: depois de recarregar não abriu em Comprar ou a subaba foi para o aparelho (${JSON.stringify(rec)})`);

  // imprimir de outra subaba volta para Comprar
  const imp = await pag.evaluate(() => { let n = 0; const o = window.imprimirTela; window.imprimirTela = () => { n++; }; lcImprimir(); window.imprimirTela = o;
    return { n, on: (document.querySelector("#view>.pill-filter.subabas button.on") || {}).dataset?.aba, forn: document.querySelectorAll("#view .lc-card .lc-tab").length }; });
  checa(imp.n === 1 && imp.on === "comprar" && imp.forn >= 3, `${w}: Imprimir lista não voltou para Comprar (${JSON.stringify(imp)})`);

  // rolar: cabeçalho da tabela (computador) ou nome do fornecedor (celular) preso abaixo das barras
  const rol = await pag.evaluate(async () => {
    const r = innerWidth <= 900 ? document.scrollingElement : document.querySelector(".content");
    const cards = [...document.querySelectorAll("#view .lc-card")].filter((c) => c.querySelector(".lc-tab"));
    const c = cards.sort((a, b) => b.offsetHeight - a.offsetHeight)[0];   // o fornecedor com mais itens
    r.scrollTop += c.getBoundingClientRect().top - (r === document.scrollingElement ? 0 : r.getBoundingClientRect().top) + c.offsetHeight / 2;
    await new Promise((ok) => setTimeout(ok, 450));
    const fim = Math.max(...[...document.querySelectorAll("#view>.aba-fixa")].map((b) => b.getBoundingClientRect().bottom));
    const alvo = innerWidth <= 640 ? c.querySelector(".lc-forn-cab") : c.querySelector(".lc-tab").tHead;
    return { fim: Math.round(fim), alvo: Math.round(alvo.getBoundingClientRect().top), cardTop: Math.round(c.getBoundingClientRect().top), lado: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  checa(rol.cardTop < rol.fim && Math.abs(rol.alvo - rol.fim) <= 2, `${w}: ${w <= 640 ? "fornecedor" : "cabeçalho da tabela"} não ficou preso abaixo das barras (${JSON.stringify(rol)})`);
  checa(rol.lado <= 1, `${w}: rolagem lateral em Comprar (${rol.lado}px)`);
  await pag.screenshot({ path: join(PRINTS, `lista-subabas-${w}.png`) });
  checa(!erros.length, `${w}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}
await nav.close();
srv.close();
if (falhas.length) { console.error("lista-subabas: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`lista-subabas: ok (prints em ${PRINTS})`);
