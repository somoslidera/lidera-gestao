// Teste de Produtos › ⋯ Mais › "Mudar categoria de vários" (#252), em 1280 e 390 px, com a demo simples (?demo=base).
// Roda contra o _site/ (sem banco):
//
//   python3 ../preview_build.py && node cat-lote.mjs
//
// Confere: a ação aparece em Produtos para quem acessa o cadastro; a janela abre com a busca da tela; marcar N produtos,
// digitar uma categoria nova e confirmar grava a categoria (cat e sub, o mesmo campo do cadastro) nos N e só neles; a
// confirmação mostra o número de itens e o destino; a categoria nova aparece no filtro de Produtos, na Posição, na Contagem
// física e no agrupamento por categoria da Lista de Compras; sem acesso a Produtos a ação não aparece e a função não grava;
// no celular, sem rolagem lateral.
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
const espera = (p, ms = 250) => p.waitForTimeout(ms);
const sobra = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const DEST = "Proteína bruta";

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });
  await espera(pag, 2500);
  await pag.evaluate(() => { MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_SETORES = null; insumoFiltro = "Todos"; buscaProd = ""; go("insumos"); });
  await espera(pag, 400);

  // a ação existe no ⋯ Mais de Produtos
  checa(await pag.locator("#insCatLoteBtn").count() === 1, `${largura}: Produtos sem a ação "Mudar categoria de vários"`);
  if (!(await pag.locator("#insCatLoteBtn").count())) { await ctx.close(); return; }

  // cenário: os 3 primeiros produtos estocáveis (em ordem de nome), para aparecerem também na Contagem e na Posição
  const antes = await pag.evaluate(() => {
    const l = Object.values(DB.insumos).filter((i) => i.tipo !== "preparado");
    const est = new Set(estoqueItens().map((x) => x.ins.id));
    const alvo = l.filter((i) => est.has(i.id)).sort((a, b) => a.nome.localeCompare(b.nome, "pt")).slice(0, 3).map((i) => i.id);
    const cats = {}; l.forEach((i) => { cats[i.id] = [i.cat, i.sub, i.grupo]; });
    return { alvo, cats, nomes: alvo.map((id) => DB.insumos[id].nome), total: l.length };
  });
  checa(antes.alvo.length === 3 && antes.total >= 6, `${largura}: demo com poucos produtos (${antes.total})`);
  checa(!Object.values(antes.cats).some((c) => c[0] === DEST), `${largura}: a categoria "${DEST}" já existia na demo`);

  // a janela abre com a busca da tela
  await pag.evaluate(() => { buscaProd = "zzz-busca"; });
  await pag.locator("#insCatLoteBtn").evaluate((b) => b.click());
  await espera(pag, 300);
  const ab = await pag.evaluate(() => ({ q: (document.getElementById("ic_q") || {}).value, vis: [...document.querySelectorAll("#ic_lista [data-id]")].filter((e) => e.style.display !== "none").length }));
  checa(ab.q === "zzz-busca" && ab.vis === 0, `${largura}: a janela não abriu com a busca da tela ${JSON.stringify(ab)}`);
  await pag.fill("#ic_q", "");
  await espera(pag, 150);

  // marca os 3 pelo toque na linha
  for (const id of antes.alvo) await pag.locator(`#ic_lista [data-id="${id}"]`).click();
  const n = await pag.evaluate(() => (document.getElementById("ic_n") || {}).textContent);
  checa(n === "3", `${largura}: o resumo não mostra 3 marcados (${n})`);
  // destino: categoria nova digitada
  await pag.selectOption("#ic_dest", "__nova__");
  await pag.fill("#ic_nova", DEST);
  if (mob) {
    checa((await sobra(pag)) <= 1, `${largura}: a janela rola na horizontal`);
    await pag.screenshot({ path: join(PRINTS, "cat-lote-390.png") });
  }
  await pag.click("#ic_aplicar");
  await espera(pag, 300);
  const conf = await pag.evaluate(() => (document.querySelector("#uxConfirm") || {}).textContent || "");
  checa(/\b3\b/.test(conf) && conf.includes("Proteína bruta"), `${largura}: a confirmação não diz o número e o destino: ${conf.slice(0, 160)}`);
  // ainda não gravou antes de confirmar
  const cedo = await pag.evaluate((ids) => ids.some((id) => DB.insumos[id].cat === "Proteína bruta"), antes.alvo);
  checa(!cedo, `${largura}: gravou antes da confirmação`);
  await pag.click('#uxConfirm [data-a="1"]');
  await espera(pag, 400);

  // gravou nos 3 e só neles
  const dep = await pag.evaluate(({ alvo, cats }) => {
    const errados = [], mudou = [];
    Object.values(DB.insumos).filter((i) => i.tipo !== "preparado").forEach((i) => {
      if (alvo.includes(i.id)) { if (i.cat !== "Proteína bruta" || i.sub !== "Proteína bruta" || i.grupo !== cats[i.id][2]) errados.push(i.nome); }
      else if (cats[i.id] && (i.cat !== cats[i.id][0] || i.sub !== cats[i.id][1] || i.grupo !== cats[i.id][2])) mudou.push(i.nome);
    });
    return { errados, mudou, modal: !!document.querySelector(".modal-bg.show, #modal.show, #ic_lista") };
  }, antes);
  checa(!dep.errados.length, `${largura}: não gravou a categoria em: ${dep.errados.join(", ")}`);
  checa(!dep.mudou.length, `${largura}: mudou a categoria de produto não marcado: ${dep.mudou.join(", ")}`);
  checa(!dep.modal, `${largura}: a janela não fechou depois de aplicar`);

  // a categoria nova aparece no filtro de Produtos e filtra os 3
  const filtro = await pag.evaluate(() => { insumoFiltro = "Todos"; buscaProd = ""; viewInsumos(); const ok = (MSEL.insCatDd.ops || []).some((o) => o.k === "Proteína bruta");
    insCatSet("Proteína bruta"); const linhas = document.querySelectorAll("#insumosTbody tr").length; insCatSet(""); return { ok, linhas }; });
  checa(filtro.ok && filtro.linhas === 3, `${largura}: o filtro de Produtos não mostra a categoria nova com 3 itens ${JSON.stringify(filtro)}`);

  // Posição e Contagem física: categoria nova no filtro e nos cabeçalhos; Lista de Compras agrupa por ela
  const est = await pag.evaluate(() => {
    estoqueTab = "contagem"; go("estoque");
    const pos = (MSEL.estCatDd && MSEL.estCatDd.ops || []).some((o) => o.k === "Proteína bruta");
    estoqueTab = "contar"; go("estoque");
    const folha = [...document.querySelectorAll("#ec_print_cat option")].some((o) => o.value === "Proteína bruta");
    estContDraft = null; estContagemNova(); if (!estContDraft.arm) { estContDraft.arm = EST_ARM_PRINCIPAL; estContagemNova(); }
    const cont = folha && [...document.querySelectorAll('[data-cab="1"]')].some((e) => e.textContent.trim() === "Proteína bruta");
    try { closeModal(); } catch (e) {}
    const its = estoqueItens(); const lc = its.filter((x) => LC_AGRUP.categoria.de(x) === "Proteína bruta").length;
    return { pos, cont, lc };
  });
  checa(est.pos, `${largura}: a Posição não tem a categoria nova no filtro`);
  checa(est.cont, `${largura}: a Contagem física não agrupa na categoria nova`);
  checa(est.lc === 3, `${largura}: a Lista de Compras não agrupa os 3 na categoria nova (${est.lc})`);
  await pag.evaluate(() => { try { estContDraft = null; } catch (e) {} go("insumos"); });

  // sem acesso a Produtos: a ação não aparece e a função não grava
  const sem = await pag.evaluate((id) => {
    MEMBRO_PERMS = ["estoque"]; MEMBRO_SUB = null;
    viewInsumos(); const btn = !!document.getElementById("insCatLoteBtn");
    insCatLoteAbrir(); const abriu = !!document.getElementById("ic_lista");
    _icSel = new Set([id]); insCatLoteAplicar(); const conf = !!document.getElementById("uxConfirm");
    MEMBRO_PERMS = null; return { btn, abriu, conf };
  }, antes.alvo[0]);
  checa(!sem.btn && !sem.abriu && !sem.conf, `${largura}: sem acesso a Produtos viu ou usou a ação ${JSON.stringify(sem)}`);

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) {
  try { await rodar(w); } catch (e) { falhas.push(`${w}: o teste quebrou: ${String(e).split("\n")[0]}`); }
}
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: Produtos, mudar a categoria de vários de uma vez, em 1280 e 390 px");
