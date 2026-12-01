// Teste de Produtos → ≡ Categorias / Fornecedores e condições (#134): as etiquetas de setor de cada subcategoria
// viram checkbox (role="checkbox", caixa com ✓ quando marcada e vazia quando não: o estado não depende só da cor);
// busca que filtra na hora (sem acento, sem redesenhar a janela, com "Mostrando N de M"); filtro "Todas / Só marcadas";
// marcar e desmarcar grava o mesmo de antes (ids dos setores em DB.fin.catSetores) sem a linha sumir na hora;
// busca e filtro continuam depois que a janela é redesenhada; Fornecedores com busca por nome e CNPJ.
// 1280 e 390 px (com toque), sem rolagem lateral e sem erro de JS. Na main falha (não há busca nem checkbox).
//
//   python3 ../preview_build.py && node prod-tags.mjs
//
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

const linhas = (pag) => pag.evaluate(() => [...document.querySelectorAll("#catLista>.cat-row")]
  .map((r) => ({ n: r.dataset.n, vis: r.style.display !== "none" })));

async function rodar(largura, altura, celular) {
  const tag = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: !!celular, isMobile: !!celular });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });
  await pag.waitForTimeout(2500);
  await pag.evaluate(() => go("insumos"));   // a 1ª visita monta o restaurante fictício e abre o Dashboard
  await pag.waitForTimeout(400);

  // abre pelo botão "≡ Categorias" do topo de Produtos
  const abriu = await pag.evaluate(() => {
    const b = [...document.querySelectorAll("#topActions button")].find((x) => /Categorias/.test(x.textContent));
    if (!b) return false; b.click(); return true;
  });
  checa(abriu, `${tag}: botão "≡ Categorias" não está no topo de Produtos`);
  await pag.waitForTimeout(400);

  const base = await pag.evaluate(() => {
    const busca = document.getElementById("catBusca");
    const filtro = document.getElementById("catFiltro");
    const linha = (n) => [...document.querySelectorAll("#catLista>.cat-row")].find((r) => r.dataset.n === n);
    const chk = (n, nomeSetor) => { const r = linha(n); return r && [...r.querySelectorAll(".cat-chk")].find((b) => b.textContent.trim() === nomeSetor); };
    const depois = (b) => { const box = b && b.querySelector(".cat-chk-box"); return box ? getComputedStyle(box, "::after").content : null; };
    const bar = chk("Bebidas", "Bar"), prod = chk("Bebidas", "Produção");
    return {
      busca: !!busca, filtro: filtro ? filtro.textContent.replace(/\s+/g, " ").trim() : null,
      n: document.querySelectorAll("#catLista>.cat-row").length,
      barRole: bar && bar.getAttribute("role"), barMarc: bar && bar.getAttribute("aria-checked"), barDepois: depois(bar),
      prodMarc: prod && prod.getAttribute("aria-checked"), prodDepois: depois(prod),
      caixas: document.querySelectorAll("#catLista .cat-chk .cat-chk-box").length,
      chks: document.querySelectorAll("#catLista .cat-chk").length,
      tagsVelhas: document.querySelectorAll("#catLista button.tag").length,
      fonteBusca: busca ? parseFloat(getComputedStyle(busca).fontSize) : 0,
      altChk: Math.min(...[...document.querySelectorAll("#catLista .cat-chk")].map((b) => b.getBoundingClientRect().height)),
      altFiltro: filtro ? Math.min(...[...filtro.querySelectorAll("button")].map((b) => b.getBoundingClientRect().height)) : 0,
    };
  });
  checa(base.busca, `${tag}: sem campo de busca na lista de subcategorias`);
  checa(base.filtro && /Todas\s*\d+/.test(base.filtro) && /Só marcadas\s*\d+/.test(base.filtro), `${tag}: filtro "Todas / Só marcadas" com contagem ausente (${base.filtro})`);
  checa(base.n >= 20, `${tag}: o preview devia ter uma lista longa de subcategorias (tem ${base.n})`);
  checa(base.barRole === "checkbox" && base.barMarc === "true", `${tag}: Bebidas → Bar devia ser checkbox marcado (${base.barRole}, ${base.barMarc})`);
  checa(base.prodMarc === "false", `${tag}: Bebidas → Produção devia estar desmarcado (${base.prodMarc})`);
  checa(/✓/.test(base.barDepois || "") && !/✓/.test(base.prodDepois || ""), `${tag}: marcado × desmarcado não aparece na caixa (✓) (${base.barDepois} × ${base.prodDepois})`);
  checa(base.chks > 0 && base.caixas === base.chks, `${tag}: toda etiqueta de setor tem caixa (${base.caixas} de ${base.chks})`);
  checa(base.tagsVelhas === 0, `${tag}: ainda há etiquetas antigas só de cor (${base.tagsVelhas})`);
  if (celular) {
    checa(base.fonteBusca >= 16, `${tag}: busca com fonte ${base.fonteBusca} px (zoom no iPhone)`);
    checa(base.altChk >= 38, `${tag}: etiqueta de setor com ${Math.round(base.altChk)} px de altura (< 38)`);
    checa(base.altFiltro >= 38, `${tag}: botão do filtro com ${Math.round(base.altFiltro)} px de altura (< 38)`);
  }
  await pag.screenshot({ path: join(PRINTS, `prod-tags-1-categorias-${tag}.png`) });

  // busca: filtra na hora, sem acento, sem redesenhar (mesmo campo, com foco)
  await pag.evaluate(() => { const b = document.getElementById("catBusca"); b.dataset.marca = "x"; });
  await pag.click("#catBusca");
  await pag.keyboard.type("cafes", { delay: 30 });
  const b1 = await pag.evaluate(() => ({ mesmo: document.getElementById("catBusca").dataset.marca === "x", foco: document.activeElement && document.activeElement.id, conta: document.getElementById("catConta").textContent }));
  const l1 = (await linhas(pag)).filter((x) => x.vis).map((x) => x.n);
  checa(JSON.stringify(l1) === JSON.stringify(["Cafés e chás"]), `${tag}: busca "cafes" mostrou ${JSON.stringify(l1)}`);
  checa(b1.mesmo && b1.foco === "catBusca", `${tag}: a busca redesenhou a janela ou perdeu o foco`);
  checa(/Mostrando 1 de \d+/.test(b1.conta), `${tag}: contagem da busca "${b1.conta}"`);
  await pag.fill("#catBusca", "proteina");
  const l2 = (await linhas(pag)).filter((x) => x.vis).map((x) => x.n);
  checa(l2.length === 4 && l2.every((n) => /^Proteína/.test(n)), `${tag}: busca "proteina" mostrou ${JSON.stringify(l2)}`);
  await pag.screenshot({ path: join(PRINTS, `prod-tags-3-busca-${tag}.png`) });
  await pag.fill("#catBusca", "zzz-nada");
  const vazio = await pag.evaluate(() => { const v = document.getElementById("catVazio"); return v && v.style.display !== "none" ? v.textContent : ""; });
  checa(/Nenhuma subcategoria/.test(vazio), `${tag}: sem aviso quando a busca não acha nada ("${vazio}")`);
  await pag.fill("#catBusca", "");

  // filtro "Só marcadas": só as que têm algum setor marcado
  await pag.evaluate(() => [...document.querySelectorAll("#catFiltro button")].find((b) => /Só marcadas/.test(b.textContent)).click());
  const esperado = await pag.evaluate(() => [...document.querySelectorAll("#catLista>.cat-row")].filter((r) => catSetoresDe(r.dataset.g, r.dataset.s).length).map((r) => r.dataset.n));
  const l3 = (await linhas(pag)).filter((x) => x.vis).map((x) => x.n);
  checa(esperado.length >= 3 && JSON.stringify(l3) === JSON.stringify(esperado), `${tag}: "Só marcadas" mostrou ${JSON.stringify(l3)}, esperado ${JSON.stringify(esperado)}`);
  const pres = await pag.evaluate(() => [...document.querySelectorAll("#catFiltro button")].map((b) => b.getAttribute("aria-pressed")).join(","));
  checa(pres === "false,true", `${tag}: aria-pressed do filtro (${pres})`);
  await pag.screenshot({ path: join(PRINTS, `prod-tags-2-so-marcadas-${tag}.png`) });

  // desmarcar Vinhos → Bar com "Só marcadas": grava (sem a chave), a linha não some na hora, contagem cai
  const antesN = await pag.evaluate(() => +document.getElementById("catNMarc").textContent);
  await pag.evaluate(() => { const r = [...document.querySelectorAll("#catLista>.cat-row")].find((x) => x.dataset.n === "Vinhos"); [...r.querySelectorAll(".cat-chk")].find((b) => b.textContent.trim() === "Bar").click(); });
  await pag.waitForTimeout(150);
  const t1 = await pag.evaluate(() => {
    const r = [...document.querySelectorAll("#catLista>.cat-row")].find((x) => x.dataset.n === "Vinhos");
    const b = [...r.querySelectorAll(".cat-chk")].find((x) => x.textContent.trim() === "Bar");
    return { marc: b.getAttribute("aria-checked"), vis: r.style.display !== "none", gravado: (DB.fin.catSetores || {})["CMV|Vinhos"], n: +document.getElementById("catNMarc").textContent, todos: r.querySelector(".cat-todos").style.display };
  });
  checa(t1.marc === "false" && t1.gravado === undefined, `${tag}: desmarcar Vinhos → Bar (${t1.marc}, gravado ${JSON.stringify(t1.gravado)})`);
  checa(t1.vis, `${tag}: a linha sumiu na hora ao desmarcar com "Só marcadas"`);
  checa(t1.n === antesN - 1, `${tag}: contagem de marcadas ${antesN} → ${t1.n}`);
  checa(t1.todos !== "none", `${tag}: sem setor marcado devia mostrar "todos"`);
  // marcar de novo: grava o id do setor (não o nome)
  await pag.evaluate(() => { const r = [...document.querySelectorAll("#catLista>.cat-row")].find((x) => x.dataset.n === "Vinhos"); [...r.querySelectorAll(".cat-chk")].find((b) => b.textContent.trim() === "Bar").click(); });
  const t2 = await pag.evaluate(() => ({ gravado: (DB.fin.catSetores || {})["CMV|Vinhos"], salvo: JSON.parse(localStorage.getItem(STORE_KEY) || "{}") }));
  checa(JSON.stringify(t2.gravado) === '["bar"]', `${tag}: marcar gravou ${JSON.stringify(t2.gravado)} (esperado o id ["bar"])`);
  const salvoKey = t2.salvo && t2.salvo.fin && t2.salvo.fin.catSetores ? t2.salvo.fin.catSetores["CMV|Vinhos"] : null;
  checa(JSON.stringify(salvoKey) === '["bar"]', `${tag}: não ficou salvo no aparelho (${JSON.stringify(salvoKey)})`);

  // a janela redesenhada (ex.: incluir subcategoria) mantém busca e filtro
  await pag.fill("#catBusca", "vin");
  await pag.evaluate(() => gerenciarCategorias("insumo"));
  await pag.waitForTimeout(150);
  const r1 = await pag.evaluate(() => ({ q: document.getElementById("catBusca").value, so: document.querySelector("#catFiltro button.on").textContent }));
  const l4 = (await linhas(pag)).filter((x) => x.vis).map((x) => x.n);
  checa(r1.q === "vin" && /Só marcadas/.test(r1.so) && JSON.stringify(l4) === '["Vinhos"]', `${tag}: ao redesenhar perdeu busca/filtro (${JSON.stringify(r1)}, ${JSON.stringify(l4)})`);
  await pag.fill("#catBusca", "");
  await pag.evaluate(() => catSoMarc(false));

  // Fornecedores: busca por nome e por CNPJ, sem o filtro de marcadas
  await pag.evaluate(() => [...document.querySelectorAll("#modalRoot .chan-tabs button")].find((b) => /Fornecedores/.test(b.textContent)).click());
  await pag.waitForTimeout(250);
  await pag.evaluate(() => { const f = DB.fin.fornecedores.find((x) => x.nome === "Gelo Demo"); f.cnpj = "00000000000191"; gerenciarCategorias("fornecedor"); });
  const f0 = await pag.evaluate(() => ({ n: document.querySelectorAll("#catLista>.cat-row").length, busca: !!document.getElementById("catBusca"), filtro: !!document.getElementById("catFiltro") }));
  checa(f0.busca && !f0.filtro, `${tag}: Fornecedores devia ter busca e não o filtro de marcadas (${JSON.stringify(f0)})`);
  checa(f0.n >= 15, `${tag}: o preview devia ter uma lista longa de fornecedores (tem ${f0.n})`);
  await pag.fill("#catBusca", "hortifruti");
  const f1 = (await linhas(pag)).filter((x) => x.vis).map((x) => x.n);
  checa(JSON.stringify(f1) === '["Hortifrúti Demo"]', `${tag}: busca "hortifruti" em Fornecedores mostrou ${JSON.stringify(f1)}`);
  await pag.fill("#catBusca", "000191");
  const f2 = (await linhas(pag)).filter((x) => x.vis).map((x) => x.n);
  checa(JSON.stringify(f2) === '["Gelo Demo"]', `${tag}: busca pelo CNPJ mostrou ${JSON.stringify(f2)}`);
  await pag.fill("#catBusca", "exemplo");
  await pag.waitForTimeout(3500);   // o aviso (toast) e a animação da janela somem antes do print
  await pag.screenshot({ path: join(PRINTS, `prod-tags-4-fornecedores-${tag}.png`) });
  await pag.fill("#catBusca", "");

  const lateral = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!lateral, `${tag}: rolagem lateral`);
  checa(!erros.length, `${tag}: erro de JS: ${erros.join(" | ")}`);
  checa(!banco.length, `${tag}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}

try {
  await rodar(1280, 800, false);
  await rodar(390, 844, true);
} catch (e) { falhas.push("exceção: " + (e && e.stack || e)); }
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU (" + falhas.length + "):\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("prod-tags: ok (1280 e 390 px)");
