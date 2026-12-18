// Teste da visão Números da Gestão de projetos e do "Abrir app" na lista de Clientes (#52), com 40 clientes fictícios
// (?painel=gestao&clientes=40), em 1440, 1024 e 390 px:
//  - A visão "Números" fica ao lado de Lista, Etapas, Agenda, Tarefas e Gantt, tem endereço (#/painel/gestao/numeros) e abre
//    preenchida: cliente com dono, faturamento do mês, ticket médio, CMV (com "real" ou "teórico" e o alvo), meta do mês e estoque.
//  - Os números são os do resumo (organizacoes.kpis v2) de cada cliente; resumo antigo (sem v:2) fica "—" e resumo de outro mês
//    aparece com o mês ao lado. Faturamento e CMV mostram ▲/▼ contra o mês anterior (CMV em p.p.).
//  - Reaproveita a paginação (1–25 de 40) e a busca da Gestão; o cabeçalho ordena (clicar de novo inverte; sem número fica no fim).
//  - "Abrir app" da linha abre o app do cliente sem abrir a ficha; clicar na linha abre a ficha.
//  - No celular são cartões, com "Ordenar por"; sem rolagem lateral em nenhuma largura, sem erro de JavaScript, sem chamada ao banco.
//  - Painel › Clientes: cada linha da lista lateral tem "Abrir app", que não seleciona o cliente.
//  - O kpisDe do app grava a v2 (v, mes, vendas, ticket, meta, est, alvo, ant) e o painel trata resumo sem v:2 como ausente.
// Prints em prints/carteira-numeros-*.png.
//
//   python3 ../preview_build.py && node carteira-numeros.mjs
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
const num = (t) => { const m = /-?[\d.]+(?:,\d+)?/.exec(String(t || "").replace(/\s/g, "")); return m ? parseFloat(m[0].replace(/\./g, "").replace(",", ".")) : null; };

async function rodar(largura) {
  const cel = largura < 600, rot = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, hasTouch: cel });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?painel=gestao&clientes=40", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício com 40 clientes, na Gestão
  await pag.waitForTimeout(2800);
  const sobra = () => pag.evaluate(() => { const s = document.getElementById("adminScreen"); return Math.max(s.scrollWidth - s.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth); });

  // a visão existe ao lado das outras e abre pelo clique
  const seg = await pag.evaluate(() => [...document.querySelectorAll("#gp_lay .gp-seg button")].map((b) => b.textContent.trim()));
  checa(seg.join("|") === "Lista|Etapas|Agenda|Tarefas|Gantt|Números", `${rot}: visões da Gestão (${seg.join("|")})`);
  await pag.evaluate(() => { GP.nord = "fat"; GP.ndir = "desc"; [...document.querySelectorAll("#gp_lay .gp-seg button")].find((b) => b.textContent.trim() === "Números").click(); });
  await pag.waitForTimeout(600);
  checa(await pag.evaluate(() => location.hash) === "#/painel/gestao/numeros", `${rot}: endereço da visão (${await pag.evaluate(() => location.hash)})`);

  const ler = () => pag.evaluate(() => {
    const txt = (e) => (e ? e.textContent.replace(/\s+/g, " ").trim() : "");
    const linhas = [...document.querySelectorAll("#gp_res [data-gp-num-lin]")].map((l) => {
      const cols = {}; const tab = l.tagName === "TR";
      if (tab) ["fat", "ticket", "cmv", "meta", "est"].forEach((k, n) => { cols[k] = txt(l.children[n + 1]); });
      else l.querySelectorAll("[data-gp-num-col]").forEach((c) => { cols[c.dataset.gpNumCol] = txt(c).replace(txt(c.querySelector(".k")), "").trim(); });
      return { id: l.dataset.gpNumLin, nome: txt(l.querySelector(".nm")), dono: txt(l.querySelector("[data-gp-num-dono]")), cols, abrir: txt(l.querySelector("[data-gp-num-abrir]")),
        tipo: txt(l.querySelector("[data-gp-num-tipo]")), vars: [...l.querySelectorAll("[data-gp-num-var]")].map(txt) };
    });
    return { linhas, cab: [...document.querySelectorAll("#gp_res table.gp-num thead th")].map(txt), tabela: !!document.querySelector("#gp_res table.gp-num"),
      cartoes: document.querySelectorAll("#gp_res .gp-num-card").length, pag: txt(document.querySelector("#gp_res .gp-pag-n")), rol: !!document.querySelector("#gp_res [data-gp-rol].on"),
      serifa: [...document.querySelectorAll("#gp_res .gp-num-v")].filter((e) => /serif/i.test(getComputedStyle(e).fontFamily.replace(/sans-serif/gi, ""))).length };
  });
  let m = await ler();
  checa(m.linhas.length === 25 && /^1–25 de 40/.test(m.pag), `${rot}: 1ª página da visão Números (${m.linhas.length} linhas, "${m.pag}")`);
  if (cel) checa(!m.tabela && m.cartoes === 25, `${rot}: no celular a visão deveria ser cartões (tabela ${m.tabela}, cartões ${m.cartoes})`);
  else {
    checa(m.tabela && m.rol, `${rot}: tabela dentro da caixa que rola (tabela ${m.tabela}, caixa ${m.rol})`);
    checa(m.cab.slice(0, 6).map((c) => c.replace(/[▲▼]/g, "").trim()).join("|") === "Cliente|Faturamento do mês|Ticket médio|CMV|Meta do mês|Estoque", `${rot}: colunas (${m.cab.join("|")})`);
  }
  checa(m.serifa === 0, `${rot}: número em serifa na visão Números`);
  // preenchida: todo cliente desta página tem faturamento em reais, e as outras colunas aparecem
  const cheias = m.linhas.filter((l) => /^R\$/.test(l.cols.fat));
  checa(cheias.length >= 24, `${rot}: faturamento vazio em ${m.linhas.length - cheias.length} linhas`);
  checa(cheias.every((l) => /^R\$/.test(l.cols.ticket) && /^R\$/.test(l.cols.est) && /%/.test(l.cols.cmv) && /alvo \d+%/.test(l.cols.cmv)), `${rot}: ticket, CMV com alvo ou estoque faltando numa linha com resumo`);
  checa(m.linhas.some((l) => l.tipo === "real") && m.linhas.some((l) => l.tipo === "teórico"), `${rot}: o CMV não diz se é real ou teórico`);
  checa(m.linhas.some((l) => /esperado hoje \d+%/.test(l.cols.meta)) && m.linhas.some((l) => /sem meta no mês/.test(l.cols.meta)), `${rot}: meta contra o ritmo esperado (e o caso sem meta) não aparece`);
  checa(m.linhas.some((l) => l.vars.some((v) => /^[▲▼] [\d.,]+%$/.test(v))) && m.linhas.some((l) => l.vars.some((v) => /^[▲▼] [\d.,]+ p\.p\.$/.test(v))), `${rot}: variação contra o mês anterior (faturamento em %, CMV em p.p.) não aparece`);
  checa(m.linhas.some((l) => /Sócio \d+/.test(l.dono)) && m.linhas.some((l) => /sem dono no cadastro/.test(l.dono)), `${rot}: dono/sócio do cliente não aparece`);
  checa(m.linhas.every((l) => l.abrir === "Abrir app"), `${rot}: falta "Abrir app" em alguma linha`);
  // ordem padrão: maior faturamento primeiro
  const fats = m.linhas.map((l) => num(l.cols.fat)).filter((v) => v != null);
  checa(fats.every((v, n) => n === 0 || fats[n - 1] >= v), `${rot}: ordem padrão não é do maior faturamento`);
  // os números da tela são os do resumo (kpis) de cada cliente
  const conf = await pag.evaluate(() => [...document.querySelectorAll("#gp_res [data-gp-num-lin]")].slice(0, 5).map((l) => { const o = ADMIN_ORGS.find((x) => x.id === l.dataset.gpNumLin); const n = (t) => t.replace(/\s+/g, " "); return { fat: n(fmtBRL(o.kpis.fat)), est: n(fmtBRL(o.kpis.est)), tela: n(l.textContent) }; }));
  checa(conf.every((c) => c.tela.includes(c.fat) && c.tela.includes(c.est)), `${rot}: faturamento ou estoque da tela diferente do resumo do cliente`);
  checa(await sobra() <= 1, `${rot}: rolagem lateral na visão Números (${await sobra()}px)`);
  await pag.screenshot({ path: join(PRINTS, `carteira-numeros-${largura}.png`) });

  // resumo antigo (sem v:2) fica "—"; resumo de outro mês diz o mês
  await pag.evaluate(() => { gpSet("pp", 100); }); await pag.waitForTimeout(500);
  m = await ler();
  checa(m.linhas.length === 40, `${rot}: 100 por página deveria mostrar os 40 (${m.linhas.length})`);
  const antigo = m.linhas.find((l) => l.nome === "Buffet Modelo"), velho = m.linhas.find((l) => l.nome === "Sushi Demonstração");
  checa(antigo && /^—/.test(antigo.cols.fat) && /sem resumo ainda/.test(antigo.cols.fat) && /^—/.test(antigo.cols.est), `${rot}: resumo antigo (sem v:2) deveria ficar "—" (${antigo && JSON.stringify(antigo.cols)})`);
  checa(velho && /^R\$/.test(velho.cols.fat) && /resumo de [a-zç]{3}\/\d\d/i.test(velho.cols.fat) && !velho.vars.some((v) => /%$/.test(v) && !/p\.p\./.test(v)), `${rot}: resumo de outro mês deveria dizer o mês e não comparar (${velho && JSON.stringify(velho.cols)})`);
  checa(m.linhas[m.linhas.length - 1].nome === "Buffet Modelo", `${rot}: cliente sem número deveria ficar no fim (${m.linhas[m.linhas.length - 1].nome})`);

  // ordenar: cabeçalho no computador, "Ordenar por" no celular
  const ordenar = async (col) => { if (cel) await pag.selectOption("#gp_num_ord", col); else await pag.click(`#gp_res th[data-gp-num-col="${col}"] button`); await pag.waitForTimeout(400); };
  const inverter = async (col) => { if (cel) await pag.click("#gp_res [data-gp-num-dir]"); else await pag.click(`#gp_res th[data-gp-num-col="${col}"] button`); await pag.waitForTimeout(400); };
  await ordenar("cmv"); m = await ler();
  let cm = m.linhas.map((l) => num(l.cols.cmv)).filter((v) => v != null);
  checa(cm.length >= 38 && cm.every((v, n) => n === 0 || cm[n - 1] >= v), `${rot}: ordenar por CMV (maior primeiro) falhou`);
  if (!cel) checa(await pag.evaluate(() => document.querySelector('#gp_res th[data-gp-num-col="cmv"]').getAttribute("aria-sort")) === "descending", `${rot}: aria-sort do CMV`);
  await inverter("cmv"); m = await ler();
  cm = m.linhas.map((l) => num(l.cols.cmv)).filter((v) => v != null);
  checa(cm.every((v, n) => n === 0 || cm[n - 1] <= v) && m.linhas[m.linhas.length - 1].nome === "Buffet Modelo", `${rot}: inverter a ordem do CMV falhou (ou o cliente sem número saiu do fim)`);
  await ordenar("nome"); m = await ler();
  const nomes = m.linhas.map((l) => l.nome);
  checa(nomes.every((v, n) => n === 0 || nomes[n - 1].localeCompare(v, "pt", { sensitivity: "base" }) <= 0), `${rot}: ordenar por nome falhou`);

  // a busca da Gestão vale aqui, sem perder o foco
  await pag.click("#gp_q"); await pag.keyboard.type("pizzaria", { delay: 20 }); await pag.waitForTimeout(400);
  m = await ler();
  checa(m.linhas.length > 0 && m.linhas.length < 40 && await pag.evaluate(() => document.activeElement && document.activeElement.id) === "gp_q", `${rot}: busca na visão Números (${m.linhas.length} linhas, foco em ${await pag.evaluate(() => document.activeElement && document.activeElement.id)})`);
  await pag.evaluate(() => { gpSet("q", ""); document.getElementById("gp_q").value = ""; gpSet("pp", 25); GP.nord = "fat"; GP.ndir = "desc"; gpRenderResultados(); }); await pag.waitForTimeout(500);

  // "Abrir app" da linha entra no app do cliente e NÃO abre a ficha; clicar na linha abre a ficha
  await pag.evaluate(() => { window.__abriu = []; const f = window.abrirCliente; window.abrirCliente = function (id) { window.__abriu.push(id); return Promise.resolve(); }; window.__abrirDeVerdade = f; });
  const alvo = await pag.evaluate(() => document.querySelector("#gp_res [data-gp-num-lin]").dataset.gpNumLin);
  await pag.click(`#gp_res [data-gp-num-lin="${alvo}"] [data-gp-num-abrir]`); await pag.waitForTimeout(300);
  let dep = await pag.evaluate(() => ({ abriu: window.__abriu.slice(), sel: adminSel, numeros: !!document.querySelector("#gp_res [data-gp-num]") }));
  checa(dep.abriu.length === 1 && dep.abriu[0] === alvo && !dep.sel && dep.numeros, `${rot}: "Abrir app" da linha abriu a ficha ou não chamou o app (${JSON.stringify(dep)})`);
  if (cel) { const alt = await pag.evaluate(() => Math.round(document.querySelector("#gp_res [data-gp-num-abrir]").getBoundingClientRect().height)); checa(alt >= 38, `${rot}: "Abrir app" com ${alt}px de altura no celular`); }
  await pag.click(`#gp_res [data-gp-num-lin="${alvo}"] .nm`); await pag.waitForTimeout(500);
  dep = await pag.evaluate(() => ({ abriu: window.__abriu.length, sel: adminSel }));
  checa(dep.sel === alvo && dep.abriu === 1, `${rot}: clicar na linha deveria abrir a ficha do cliente (${JSON.stringify(dep)})`);

  // Painel › Clientes: "Abrir app" em cada linha da lista lateral, sem selecionar o cliente
  await pag.evaluate(() => { adminSel = null; admIr("clientes"); }); await pag.waitForTimeout(600);
  const lat = await pag.evaluate(() => ({ linhas: document.querySelectorAll("#admin_listc > div[onclick]").length, botoes: document.querySelectorAll("#admin_listc [data-adm-abrir]").length }));
  checa(lat.linhas >= 40 && lat.botoes === lat.linhas, `${rot}: "Abrir app" na lista de Clientes (${lat.botoes} botões em ${lat.linhas} linhas)`);
  await pag.evaluate(() => { window.__abriu = []; });
  await pag.click("#admin_listc [data-adm-abrir]"); await pag.waitForTimeout(300);
  dep = await pag.evaluate(() => ({ abriu: window.__abriu.length, sel: adminSel }));
  checa(dep.abriu === 1 && !dep.sel, `${rot}: "Abrir app" da lista de Clientes selecionou o cliente ou não abriu o app (${JSON.stringify(dep)})`);
  checa(await sobra() <= 1, `${rot}: rolagem lateral em Painel › Clientes (${await sobra()}px)`);
  await pag.screenshot({ path: join(PRINTS, `carteira-clientes-${largura}.png`) });

  // o "Abrir app" de verdade (do preview) entra no app de demonstração
  await pag.evaluate(() => { window.abrirCliente = window.__abrirDeVerdade; adminSel = null; admIr("gestao"); gpSet("view", "numeros"); }); await pag.waitForTimeout(500);
  await pag.click("#gp_res [data-gp-num-abrir]"); await pag.waitForTimeout(900);
  checa(await pag.evaluate(() => !admOv("adminScreen") && typeof ADMIN_MODE !== "undefined" && ADMIN_MODE === true), `${rot}: "Abrir app" não entrou no app do cliente`);

  checa(!erros.length, `${rot}: erro de JavaScript: ${erros.slice(0, 3).join(" | ")}`);
  checa(!banco.length, `${rot}: chamada ao banco: ${banco.slice(0, 2).join(" | ")}`);
  await ctx.close();
}

// o resumo que o app grava (kpisDe) é a v2, e o painel trata resumo sem v:2 como ausente
async function resumo() {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(2500);
  const r = await pag.evaluate(() => {
    const k = kpisResumo(), t = totaisGerais(), R = periodoRange("mesAnterior"), a = totaisGerais(R), h = hojeISO();
    const dia = R.de.slice(0, 8) + h.slice(8, 10), ate = dia < R.ate ? dia : R.ate;
    const meta = metaMesCru(h.slice(0, 7));
    const antes = JSON.stringify(DB);
    kpisDe(DB);
    return { k, mesmoDB: antes === JSON.stringify(DB), esp: { fat: t.faturamento, vendas: t.vendas, ticket: t.ticket, cmv: t.cmv, est: +estoqueValorTotal().toFixed(2), alvo: cmvAlvoRef(), mes: h.slice(0, 7),
        meta: meta && +meta.realista > 0 ? +meta.realista : null, antFat: a.faturamento, antCmv: a.cmv, ate, antFatAte: totaisGerais({ de: R.de, ate, nm: 1 }).faturamento },
      antigo: adminKpis({ id: "x1", kpis: { fat: 10, cmv: 30, real: null, lucro: 1, nf: 2, ni: 3 } }), novo: adminKpis({ id: "x2", kpis: { fat: 10, v: 2, mes: h.slice(0, 7) } }), vazio: adminKpis({ id: "x3", kpis: {} }) };
  });
  const { k, esp } = r, perto = (a, b) => Math.abs((+a || 0) - (+b || 0)) < 0.005;
  checa(k && k.v === 2 && k.mes === esp.mes, `resumo: v e mes (${JSON.stringify({ v: k && k.v, mes: k && k.mes })})`);
  checa(perto(k.fat, esp.fat) && perto(k.vendas, esp.vendas) && perto(k.ticket, esp.ticket) && perto(k.cmv, esp.cmv), `resumo: fat, vendas, ticket ou cmv diferente do totaisGerais`);
  checa(perto(k.est, esp.est) && k.est > 0 && k.alvo === esp.alvo && k.meta === esp.meta, `resumo: estoque, alvo de CMV ou meta (${JSON.stringify({ est: k.est, alvo: k.alvo, meta: k.meta })} × ${JSON.stringify({ est: esp.est, alvo: esp.alvo, meta: esp.meta })})`);
  checa(k.ant && perto(k.ant.fat, esp.antFat) && k.ant.fat > 0 && perto(k.ant.cmv, esp.antCmv) && k.ant.ate === esp.ate && perto(k.ant.fatAte, esp.antFatAte) && k.ant.fatAte <= k.ant.fat + 0.005, `resumo: bloco ant (${JSON.stringify(k.ant)} × ${JSON.stringify(esp)})`);
  checa("real" in k.ant && "lucro" in k && "nf" in k && "ni" in k && "real" in k && k.em, `resumo: campos que já existiam sumiram (${Object.keys(k).join(",")})`);
  checa(r.mesmoDB, "resumo: o kpisDe alterou o DB");
  checa(r.antigo.pendente === true && r.antigo.fat === 10 && r.vazio.pendente === true && r.vazio.fat === 0, `resumo: sem v:2 deveria contar como ausente, mantendo o que já havia (${JSON.stringify(r.antigo)} · ${JSON.stringify(r.vazio)})`);
  checa(!r.novo.pendente && r.novo.v === 2, `resumo: a v2 deveria ser usada como está (${JSON.stringify(r.novo)})`);
  checa(!erros.length, `resumo: erro de JavaScript: ${erros.slice(0, 3).join(" | ")}`);
  await ctx.close();
}

for (const largura of [1440, 1024, 390]) await rodar(largura);
await resumo();
await nav.close();
srv.close();
if (falhas.length) { console.error("carteira-numeros: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`carteira-numeros: ok (prints em ${PRINTS})`);
