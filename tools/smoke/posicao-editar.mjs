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

// Teste da Posição (#99): editar Mínimo e Crítico na tabela não reordena a lista enquanto a pessoa preenche.
// Preenche Mínimo e Crítico de 3 produtos seguidos com Tab (valores que os jogariam para o topo da ordem padrão,
// "por necessidade de compra") e confere que cada valor caiu no produto certo, que o foco segue na mesma linha,
// que os totais do topo se atualizam, que a tabela reordena quando o foco sai dela e que ordenar pelo cabeçalho
// com um campo em edição continua funcionando. Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node posicao-editar.mjs
//
async function rodar(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: largura < 600 });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });
  await pag.waitForTimeout(2500);

  // Crítico visível; ninguém na lista de compras; ordem padrão. Os 3 últimos da tabela são os alvos.
  const alvo = await pag.evaluate(() => {
    Object.values(DB.insumos).forEach((i) => { i.estoqueMin = 0; i.estoqueCrit = 0; });
    estCritSet(true); SORT.estoque = { k: "comprar", d: -1 }; estoqueTab = "contagem"; go("estoque");
    const ids = [...document.querySelectorAll("#estoqueTbody tr[data-ins]")].map((tr) => tr.dataset.ins);
    return { ids: ids.slice(-3), total: ids.length };
  });
  checa(alvo.total >= 6, `${largura}: a Posição tem poucos produtos (${alvo.total})`);
  const kpiAntes = await pag.evaluate(() => [...document.querySelectorAll("#view .kpi")].find((k) => /Itens a comprar/.test(k.textContent))?.querySelector(".k-val")?.textContent.trim());

  const linhaDe = (id) => pag.locator(`#estoqueTbody tr[data-ins="${id}"]`);
  const valores = [[900, 300], [800, 200], [700, 100]];
  // começa no Mínimo do 1º alvo e segue só com Tab: Mínimo → Mínimo alta (fica vazio, #355) → Crítico → (próximo produto) Mínimo → …
  await linhaDe(alvo.ids[0]).locator(`input[oninput*="'estoqueMin'"]`).click();
  for (let n = 0; n < 3; n++) {
    const id = alvo.ids[n];
    const [mn, cr] = valores[n];
    const noMin = await pag.evaluate(() => { const a = document.activeElement; return { ins: a?.closest("tr")?.dataset.ins, campo: /'estoqueMin'/.test(a?.getAttribute("oninput") || "") }; });
    checa(noMin.ins === id && noMin.campo, `${largura}: antes do Mínimo do produto ${n + 1}, o foco estava em ${JSON.stringify(noMin)}`);
    await pag.keyboard.press("ControlOrMeta+A"); await pag.keyboard.type(String(mn)); await pag.keyboard.press("Tab");
    const naAlta = await pag.evaluate(() => { const a = document.activeElement; return { ins: a?.closest("tr")?.dataset.ins, campo: /estoqueMinAlta/.test(a?.getAttribute("oninput") || "") }; });
    checa(naAlta.ins === id && naAlta.campo, `${largura}: depois do Mínimo do produto ${n + 1}, o foco foi para ${JSON.stringify(naAlta)} e não para o Mínimo alta da mesma linha`);
    await pag.keyboard.press("Tab");
    await pag.waitForTimeout(150);
    const noCrit = await pag.evaluate(() => { const a = document.activeElement; return { ins: a?.closest("tr")?.dataset.ins, campo: /estoqueCrit/.test(a?.getAttribute("oninput") || "") }; });
    checa(noCrit.ins === id && noCrit.campo, `${largura}: depois do Mínimo alta do produto ${n + 1}, o foco foi para ${JSON.stringify(noCrit)} e não para o Crítico da mesma linha`);
    // no último, volta com Shift+Tab: o Tab sairia da tabela (e aí reordenar é o esperado)
    await pag.keyboard.press("ControlOrMeta+A"); await pag.keyboard.type(String(cr)); await pag.keyboard.press(n < 2 ? "Tab" : "Shift+Tab");
    await pag.waitForTimeout(150);
    if (n < 2) {
      // a próxima linha da tabela (sem reordenar) é a do próximo alvo; o foco precisa chegar no Mínimo dela
      for (let k = 0; k < 6; k++) {
        const ok = await pag.evaluate((prox) => { const a = document.activeElement; return a?.closest("tr")?.dataset.ins === prox && /'estoqueMin'/.test(a?.getAttribute("oninput") || ""); }, alvo.ids[n + 1]);
        if (ok) break; await pag.keyboard.press("Tab");
      }
    }
  }
  const gravado = await pag.evaluate((ids) => ids.map((id) => [DB.insumos[id].estoqueMin, DB.insumos[id].estoqueCrit]), alvo.ids);
  // porcionado grava na unidade-base; aqui os alvos não são porcionados na demo base, então o número é o digitado
  gravado.forEach(([mn, cr], n) => checa(mn === valores[n][0] && cr === valores[n][1], `${largura}: produto ${n + 1} gravou Mínimo ${mn} e Crítico ${cr}, esperado ${valores[n].join(" e ")}`));

  // enquanto edita, a ordem não mudou, mas o total do topo sim
  const ordemEditando = await pag.evaluate(() => [...document.querySelectorAll("#estoqueTbody tr[data-ins]")].map((tr) => tr.dataset.ins).slice(-3));
  checa(JSON.stringify(ordemEditando) === JSON.stringify(alvo.ids), `${largura}: a tabela reordenou durante a edição: ${JSON.stringify(ordemEditando)}`);
  const kpiDepois = await pag.evaluate(() => [...document.querySelectorAll("#view .kpi")].find((k) => /Itens a comprar/.test(k.textContent))?.querySelector(".k-val")?.textContent.trim());
  if (kpiAntes != null) checa(kpiDepois !== kpiAntes, `${largura}: "Itens a comprar" não atualizou durante a edição (${kpiAntes} → ${kpiDepois})`);

  // sair da tabela: reordena e os 3 (agora a comprar) sobem
  await pag.locator(".page-title, h1, #view .section-head").first().click({ position: { x: 2, y: 2 } }).catch(async () => { await pag.mouse.click(5, 5); });
  await pag.evaluate(() => document.activeElement?.blur());
  await pag.waitForTimeout(400);
  const topo = await pag.evaluate(() => [...document.querySelectorAll("#estoqueTbody tr[data-ins]")].map((tr) => tr.dataset.ins).slice(0, 3));
  checa(alvo.ids.every((id) => topo.includes(id)), `${largura}: depois de sair da tabela, os produtos a comprar não subiram (topo ${JSON.stringify(topo)})`);

  // ordenar pelo cabeçalho com um campo em edição
  const linha0 = await pag.locator("#estoqueTbody tr[data-ins]").first();
  await linha0.locator(`input[oninput*="'estoqueMin'"]`).click();
  await pag.keyboard.press("ControlOrMeta+A"); await pag.keyboard.type("950");
  if (largura >= 600) {
    await pag.locator("table.est-pos thead th", { hasText: "Insumo" }).click();
    await pag.waitForTimeout(400);
    const ord = await pag.evaluate(() => ({ k: SORT.estoque.k, nomes: [...document.querySelectorAll("#estoqueTbody tr[data-ins] td:first-child a")].map((a) => a.textContent.trim()) }));
    const ordenado = ord.nomes.slice().sort((a, b) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; });   // como o applySort
    checa(ord.k === "nome", `${largura}: clicar em "Insumo" com campo em edição não ordenou (SORT ${ord.k})`);
    checa(ord.nomes.length > 3 && (JSON.stringify(ord.nomes) === JSON.stringify(ordenado) || JSON.stringify(ord.nomes) === JSON.stringify(ordenado.slice().reverse())), `${largura}: lista não ficou em ordem de nome: ${ord.nomes.slice(0, 6).join(", ")}…`);
  } else {
    await pag.evaluate(() => document.activeElement?.blur()); await pag.waitForTimeout(300);
  }

  const lateral = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!lateral, `${largura}: rolagem lateral na Posição`);
  await pag.screenshot({ path: join(PRINTS, `posicao-editar-${largura}.png`) });
  checa(!erros.length, `${largura}: erro de JS: ${erros.join(" | ")}`);
  checa(!banco.length, `${largura}: chamou o banco: ${banco[0]}`);
  await ctx.close();
}

try {
  for (const l of [1280, 390]) { try { await rodar(l); } catch (e) { falhas.push(`${l}: o teste quebrou: ${e}`); } }
} finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("posicao-editar: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("posicao-editar: OK (1280 e 390 px)");
