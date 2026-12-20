// Teste do "Mínimo" e do Crítico opcional (30/11/2026): "Ideal" passou a se chamar "Mínimo" e a coluna
// Crítico fica escondida por padrão na Posição, na Lista de Compras, na impressão e no cadastro do produto.
// "Mostrar crítico" liga a coluna, por usuário, e fica lembrado. Escondido é só visual: o crítico
// cadastrado continua valendo na Lista (o item só entra ao chegar nele) e a linha mostra "crítico X".
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node minimo.mjs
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


async function rodar(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });
  await pag.waitForTimeout(2500);

  // caso: A com mínimo 60 e crítico 12, saldo 40 (pode esperar); B com mínimo 10, sem crítico, saldo 2 (entra)
  const ids = await pag.evaluate(() => {
    const ins = Object.values(DB.insumos).filter((i) => estEstocavel(i) && i.noEstoque !== false && i.tipo !== "preparado");
    const [a, b] = ins;
    a.estoqueMin = 60; a.estoqueCrit = 12; a.estoqueAtual = 40;
    b.estoqueMin = 10; b.estoqueCrit = 0; b.estoqueAtual = 2;
    estoqueTab = "compras"; go("estoque");
    return { a: a.id, an: a.nome, b: b.id, bn: b.nome };
  });
  await pag.waitForTimeout(400);
  // Lista de Compras (#217): o mínimo está na barra do estoque ("X de <mínimo>"); o crítico, quando ligado, como "crítico N" e um traço na barra
  const linhaLC = (id) => pag.evaluate((id) => { const tr = document.querySelector(`#view .lc-ped tr[data-id="${id}"]`); return tr ? { t: tr.querySelector(".lc-est-t").textContent.replace(/\s+/g, " "), crit: !!tr.querySelector(".lc-crit-t"), traco: !!tr.querySelector(".lc-barra-crit") } : null; }, id);
  // no celular o menu Opções fica com os filtros, atrás do botão "Filtros" da barra (#306, filtros-presos.mjs)
  const abreFiltros = async () => { await pag.waitForTimeout(150); /* o botão nasce no quadro seguinte ao redesenho da tela */ const f = pag.locator("#view .bfx-bt[aria-expanded=false]"); if (await f.count()) { await f.first().click(); await pag.waitForTimeout(250); } };
  const critBt = async () => { await abreFiltros(); await pag.locator("#view .lc-opcoes-bt").click(); await pag.waitForTimeout(150); return pag.locator("#view .lc-opcoes .est-crit-bt"); };

  // ---- Lista de Compras, padrão: Mínimo sem Crítico; o crítico de A continua valendo ----
  let lb = await linhaLC(ids.b);
  checa(lb && / de 10 /.test(lb.t) && !lb.crit && !lb.traco, `${largura}: linha da Lista por padrão (mínimo na barra, sem crítico): ${JSON.stringify(lb)}`);
  const lista = await pag.evaluate(() => [...document.querySelectorAll(".lc-card:not(.lc-det) tbody tr")].map((tr) => tr.innerText).join("\n"));
  checa(lista.includes(ids.bn), `${largura}: ${ids.bn} (abaixo do mínimo, sem crítico) não entrou na lista`);
  checa(!lista.includes(ids.an), `${largura}: ${ids.an} (acima do crítico) entrou na lista com o Crítico escondido`);
  // "pode esperar" fica na subaba Em espera da Lista (lista-subabas.mjs)
  await pag.evaluate(() => { LC.sub = "espera"; viewEstoque(); }); await pag.waitForTimeout(250);
  const espera = await pag.locator(".lc-espera").innerText().catch(() => "");
  await pag.evaluate(() => { LC.sub = "comprar"; viewEstoque(); }); await pag.waitForTimeout(250);
  checa(/abaixo do mínimo, acima do crítico/.test(espera) && espera.includes(ids.an) && /mínimo 60/.test(espera) && /crítico 12/.test(espera), `${largura}: bloco "pode esperar" sem ${ids.an}, "mínimo 60" ou "crítico 12": ${JSON.stringify(espera.slice(0, 300))}`);
  checa(!/\bideal\b/i.test(await pag.locator("#view").innerText()), `${largura}: ainda aparece "ideal" na Lista de Compras`);
  { const cb = await critBt(); checa(await cb.count() === 1 && (await cb.getAttribute("aria-checked")) === "false", `${largura}: Lista sem "Mostrar o crítico" desmarcado em Opções`); await pag.keyboard.press("Escape"); await pag.evaluate(() => ddFechar()); }
  await pag.screenshot({ path: join(PRINTS, `minimo-lista-${largura}.png`), fullPage: largura < 600 });

  // ---- cadastro do produto: Estoque mínimo; crítico só aparece em quem tem crítico ----
  const cad = await pag.evaluate(({ a, b }) => {
    const ler = (id) => { editInsumo(id); const m = document.querySelector("#i_estmin"); const t = m ? m.closest(".field").innerText : ""; const r = { min: !!m, crit: !!document.querySelector("#i_estcrit"), txt: t }; closeModal(); return r; };
    return { a: ler(a), b: ler(b) };
  }, ids);
  checa(cad.b.min && !cad.b.crit && /Estoque mínimo/.test(cad.b.txt) && !/ideal/i.test(cad.b.txt), `${largura}: cadastro sem crítico: ${JSON.stringify(cad.b)}`);
  checa(cad.a.crit, `${largura}: produto com crítico cadastrado escondeu o campo Crítico no cadastro`);
  // salvar o cadastro de B sem o campo não apaga nada; salvar A mantém o crítico
  const salvo = await pag.evaluate(({ a }) => { editInsumo(a); document.querySelector("#i_estmin").value = "60"; saveInsumo(a); return DB.insumos[a].estoqueCrit; }, ids).catch((e) => "erro: " + e);
  checa(salvo === 12, `${largura}: salvar o cadastro mudou o crítico de ${ids.an} (${salvo})`);

  // ---- "Mostrar crítico" na Lista: coluna aparece, fica lembrada e vale para a Posição ----
  await pag.evaluate(() => { estoqueTab = "compras"; go("estoque"); });
  await pag.waitForTimeout(300);
  await (await critBt()).click();
  await pag.waitForTimeout(300);
  await pag.evaluate(() => { LC.todos = true; viewEstoque(); });   // A (acima do crítico) só aparece em "Mostrar todos"
  await pag.waitForTimeout(300);
  const la = await linhaLC(ids.a);
  checa(la && / de 60 /.test(la.t) && la.crit && /crítico 12/.test(la.t) && la.traco, `${largura}: Lista com "Mostrar o crítico" ligado: ${JSON.stringify(la)}`);
  await pag.evaluate(() => { LC.todos = false; lcTodosSet(false); });
  await pag.reload({ waitUntil: "load" });
  await pag.waitForTimeout(2500);
  const lembrou = await pag.evaluate(() => { estoqueTab = "contagem"; go("estoque"); return [...document.querySelectorAll("table.est-pos thead th")].map((th) => th.textContent.replace(/[↑↓]/g, "").trim()); });
  checa(lembrou.includes("Crítico") && lembrou.includes("Mínimo"), `${largura}: depois de recarregar, a Posição não lembrou "Mostrar crítico": ${JSON.stringify(lembrou)}`);

  // ---- impressão da Posição: com e sem Crítico ----
  const impr = await pag.evaluate(() => {
    const p = window.print; window.print = () => {}; const cab = () => [...document.querySelectorAll("#printArea .posr-t thead th")].map((th) => th.textContent.trim());
    try { estCritSet(true); estPosImprimir(); const com = cab(); estCritSet(false); estPosImprimir(); const sem = cab();
      const tr = document.querySelector("#printArea .posr-t tbody tr:not(.cat):not(.tot)"); return { com, sem, cols: tr ? tr.children.length : -1, leg: document.querySelector("#printArea").innerText }; } finally { window.print = p; }
  });
  checa(impr.com.includes("Crítico") && impr.com.includes("Mínimo"), `${largura}: impressão com crítico: ${JSON.stringify(impr.com)}`);
  checa(!impr.sem.includes("Crítico") && impr.sem.includes("Mínimo") && impr.cols === impr.sem.length, `${largura}: impressão sem crítico: ${JSON.stringify(impr.sem)} (${impr.cols} células)`);
  checa(!/\bideal\b/i.test(impr.leg), `${largura}: impressão ainda fala em "ideal"`);

  // ---- permissão: rótulo novo ----
  checa(await pag.evaluate(() => ESTOQUE_SUBS.some(([k, n]) => k === "ideal_editar" && /mínimo e crítico/.test(n))), `${largura}: permissão sem "mínimo e crítico"`);

  if (largura < 600) {
    await pag.evaluate(() => { estoqueTab = "compras"; go("estoque"); });
    await pag.waitForTimeout(300);
    const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    checa(sobra <= 1, `${largura}: a Lista de Compras rola na horizontal (${sobra}px)`);
    // "Mostrar o crítico" fica no menu Opções da barra: o botão Opções tem a altura de toque dos vizinhos (busca, Agrupar)
    await abreFiltros();   // no celular o Opções e o Agrupar ficam atrás do botão "Filtros" da barra (#306)
    const alt = await pag.evaluate(() => { const h = (el) => el ? Math.round(el.getBoundingClientRect().height) : 0;
      return { op: h(document.querySelector("#view .lc-opcoes-bt")), viz: Math.max(h(document.querySelector("#lcBusca")), h(document.querySelector("#view .lc-agrup"))) }; });
    checa(alt.op >= 38 && alt.op >= alt.viz - 4, `${largura}: botão Opções mais baixo que os vizinhos (${alt.op} px × ${alt.viz} px)`);
  }
  checa(!erros.length, `${largura}: erro de JS: ${erros.join(" | ")}`);
  checa(!banco.length, `${largura}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}

try {
  for (const l of [1280, 390]) { try { await rodar(l); } catch (e) { falhas.push(`${l}: o teste quebrou: ${e}`); } }
} finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("minimo: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`minimo: ok (prints em ${PRINTS})`);
