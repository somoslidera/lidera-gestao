// Teste do "Mostrar todos" da Lista de Compras (#97): lista de pedido por fornecedor.
// Roda contra o _site/ (sem banco), com o restaurante fictício completo, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node compras-todos.mjs
//
// Confere: o padrão é "Só sugeridos" (igual ao de antes); "Mostrar todos" lista por fornecedor todos os produtos comprados
// (não os porcionados nem os já comprados), do crítico ao abaixo do mínimo e ao acima; a quantidade vem preenchida (a sugestão
// de quem está na lista, 0 para os outros); há produtos acima do mínimo em pelo menos dois fornecedores; digitar 5 num produto
// acima do mínimo põe no total, no "N de M com quantidade", em "Itens a comprar" e na impressão, sem redesenhar a tela (o campo
// continua o mesmo e com o foco); voltar a 0 tira; a marca é ins.lcIncluir e cai quando a nota do produto é lançada; a escolha
// "Mostrar todos" fica no aparelho depois de recarregar; voltar a "Só sugeridos" mostra a mesma lista de antes; quem não tem a
// permissão "Lista de compras" não inclui; no celular, sem rolagem lateral e campo com 16 px e 44 px.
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
const brl = (t) => { const m = String(t || "").replace(/\s/g, "").match(/-?R\$-?([\d.]+,\d{2})/); return m ? +m[1].replace(/\./g, "").replace(",", ".") : NaN; };

async function abrirLista(pag) {
  await pag.evaluate(() => { MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_SETORES = null; estoqueTab = "compras"; go("estoque"); });
  await espera(pag, 400);
}
const linhasSug = (pag) => pag.evaluate(() => [...document.querySelectorAll(".lc-card:not(.lc-det):not(.lc-comprados):not(.lc-todos) tbody tr[data-n]")].map((t) => t.dataset.n).sort());
const folha = (pag) => pag.evaluate(() => { window.print = () => {}; imprimirTela(); const t = (document.getElementById("printArea") || {}).innerText || ""; const pa = document.getElementById("printArea"); if (pa) pa.innerHTML = ""; document.body.className = document.body.className.replace(/\bprint-\S+/g, ""); return t; });

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await espera(pag, 3000);
  await abrirLista(pag);

  // ---- padrão: só sugeridos, igual ao de antes ----
  const padrao = await pag.evaluate(() => ({ todos: !!LC.todos, cards: document.querySelectorAll(".lc-todos").length, bt: !!document.querySelector(".lc-opcoes .lc-todos-op") }));
  checa(!padrao.todos && padrao.cards === 0, `${largura}: o padrão não é "Só sugeridos" ${JSON.stringify(padrao)}`);
  checa(padrao.bt, `${largura}: sem o botão "Mostrar todos"`);
  const antes = await linhasSug(pag);
  const esperado = await pag.evaluate(() => estoqueItens().filter((x) => x.naLista && !estCompraAtiva(x.ins)).map((x) => x.nome).sort());
  checa(JSON.stringify(antes) === JSON.stringify(esperado), `${largura}: "Só sugeridos" mudou (${antes.length} linhas, esperado ${esperado.length})`);

  // ---- Mostrar todos ----
  // "Mostrar todos os produtos" fica no menu Opções da barra (lista-subabas.mjs); no celular a barra recolhe os filtros
  // atrás do botão "Filtros" (#306, filtros-presos.mjs): abre antes de chegar no Opções
  const abreFiltros = async () => { await pag.waitForTimeout(150); /* o botão nasce no quadro seguinte ao redesenho da tela */ const f = pag.locator("#view .bfx-bt[aria-expanded=false]"); if (await f.count()) { await f.first().click(); await pag.waitForTimeout(250); } };
  await abreFiltros();
  await pag.locator(".lc-opcoes-bt").click(); await espera(pag, 150);
  const bt = pag.locator(".lc-opcoes .lc-todos-op").first();
  if (!(await bt.count())) throw new Error('sem o botão "Mostrar todos"');
  await bt.click();
  await espera(pag, 400);
  const T = await pag.evaluate(() => {
    const it = estoqueItens(); const por = {}; it.forEach((x) => { por[x.ins.id] = x; });
    const cards = [...document.querySelectorAll(".lc-todos")].map((c) => ({
      forn: c.querySelector(".ttl").textContent.trim(),
      linhas: [...c.querySelectorAll("tbody tr[data-id]")].map((tr) => { const x = por[tr.dataset.id]; return { id: tr.dataset.id, nome: x.nome, nivel: lcNivel(x), valor: +tr.querySelector("input.lc-q").value, esperado: x.naLista ? +(+x.qtdPedir).toFixed(3) : 0, forn: x.fornecedor, acima: lcNivel(x) === 2 && !x.naLista, custo: x.custo }; }),
    }));
    const ids = cards.flatMap((c) => c.linhas.map((l) => l.id));
    const devia = it.filter((x) => x.ins.tipo !== "preparado" && !estCompraAtiva(x.ins)).map((x) => x.ins.id);
    return { cards, ids, devia, porc: it.filter((x) => x.ins.tipo === "preparado").map((x) => x.ins.id), comprados: it.filter((x) => estCompraAtiva(x.ins)).map((x) => x.ins.id) };
  });
  checa(T.cards.length >= 2, `${largura}: "Mostrar todos" não abriu os fornecedores (${T.cards.length})`);
  checa(T.ids.length === new Set(T.ids).size, `${largura}: produto repetido em "Mostrar todos"`);
  checa(JSON.stringify([...T.ids].sort()) === JSON.stringify([...T.devia].sort()), `${largura}: "Mostrar todos" não tem todos os produtos comprados (${T.ids.length} de ${T.devia.length})`);
  checa(!T.ids.some((id) => T.porc.includes(id) || T.comprados.includes(id)), `${largura}: porcionado ou já comprado em "Mostrar todos"`);
  T.cards.forEach((c) => {
    const nv = c.linhas.map((l) => l.nivel);
    checa(nv.every((v, i) => !i || nv[i - 1] <= v), `${largura}: ${c.forn} fora da ordem crítico → abaixo do mínimo → acima (${nv.join("")})`);
    c.linhas.forEach((l) => checa(Math.abs(l.valor - l.esperado) < 0.001, `${largura}: ${l.nome} com quantidade ${l.valor}, esperado ${l.esperado}`));
  });
  const acimaPorForn = new Set(T.cards.flatMap((c) => c.linhas.filter((l) => l.acima).map((l) => l.forn)));
  checa(acimaPorForn.size >= 2, `${largura}: dados do preview sem produtos acima do mínimo em dois fornecedores (${[...acimaPorForn].join(", ")})`);
  checa(T.cards.some((c) => c.linhas.some((l) => l.nivel === 0)) && T.cards.some((c) => c.linhas.some((l) => l.nivel === 1)), `${largura}: preview sem produto no crítico e abaixo do mínimo para mostrar a ordem`);

  // ---- celular: sem rolagem lateral, campo de 16 px e 44 px ----
  if (mob) {
    const m = await pag.evaluate(() => { const i = document.querySelector(".lc-todos input.lc-q"); const r = i.getBoundingClientRect(); const cs = getComputedStyle(i);
      const fora = [...document.querySelectorAll(".lc-todos input.lc-q")].filter((x) => { const b = x.getBoundingClientRect(); return b.right > innerWidth + 1 || b.left < -1; }).length;
      return { sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth, h: r.height, fs: parseFloat(cs.fontSize), fora }; });
    checa(m.sobra <= 1, `${largura}: a Lista rola na horizontal (${m.sobra}px)`);
    checa(m.h >= 44 && m.fs >= 16, `${largura}: campo da quantidade com ${m.h}px de altura e fonte ${m.fs}px`);
    checa(m.fora === 0, `${largura}: ${m.fora} campos de quantidade fora da tela`);
  }
  await pag.screenshot({ path: join(PRINTS, `compras-todos-${largura}.png`), fullPage: false });

  // ---- digitar 5 num produto acima do mínimo ----
  const alvo = T.cards.flatMap((c) => c.linhas).find((l) => l.acima && l.custo > 0);
  if (!alvo) throw new Error("sem produto acima do mínimo com custo");
  const sel = `.lc-todos tr[data-id="${alvo.id}"] input.lc-q`;
  const ini = await pag.evaluate(() => ({ tot: document.querySelector(".lc-total").textContent, n: +document.getElementById("lcTodosN").textContent, kpi: estoqueItens().filter((x) => x.naLista && !estCompraAtiva(x.ins) && +x.qtdPedir > 0).length }));
  const f0 = await folha(pag);
  checa(!f0.includes(alvo.nome), `${largura}: ${alvo.nome} com 0 saiu na impressão`);
  await pag.evaluate((s) => document.querySelector(s).setAttribute("data-teste", "q"), sel);
  await pag.locator(sel).scrollIntoViewIfNeeded();
  await pag.locator(sel).click();
  await pag.locator(sel).fill("5");
  await espera(pag, 300);
  const d5 = await pag.evaluate(({ id, s }) => { const el = document.querySelector(s); const ins = DB.insumos[id];
    return { mesmo: !!el && el.getAttribute("data-teste") === "q", foco: document.activeElement === el, tot: document.querySelector(".lc-total").textContent, totTodos: [...document.querySelectorAll(".lc-total")].map((e) => e.textContent),
      n: +document.getElementById("lcTodosN").textContent, marca: ins.lcIncluir ? +ins.lcIncluir.qtd : null, kpi: estoqueItens().filter((x) => x.naLista && !estCompraAtiva(x.ins) && +x.qtdPedir > 0).length,
      linha: document.querySelector(`.lc-todos tr[data-id="${id}"]`).classList.contains("no-print") }; }, { id: alvo.id, s: sel });
  checa(d5.mesmo && d5.foco, `${largura}: digitar redesenhou a tela ou tirou o foco do campo`);
  checa(Math.abs(brl(d5.tot) - brl(ini.tot) - alvo.custo * 5) < 0.02, `${largura}: total não subiu ${alvo.custo * 5} (${ini.tot} → ${d5.tot})`);
  checa(new Set(d5.totTodos).size === 1, `${largura}: os totais do topo e do rodapé não batem (${d5.totTodos.join(" / ")})`);
  checa(d5.n === ini.n + 1, `${largura}: "com quantidade" não subiu (${ini.n} → ${d5.n})`);
  checa(d5.marca === 5, `${largura}: a quantidade não virou a marca lcIncluir (${d5.marca})`);
  checa(d5.kpi === ini.kpi + 1, `${largura}: "Itens a comprar" não subiu (${ini.kpi} → ${d5.kpi})`);
  checa(!d5.linha, `${largura}: a linha com 5 continua fora da impressão`);
  const f5 = await folha(pag);
  checa(f5.includes(alvo.nome), `${largura}: ${alvo.nome} com 5 não saiu na impressão`);
  await espera(pag, 600);   // finTouch grava
  const kpiPos = await pag.evaluate(() => { estoqueTab = "contagem"; viewEstoque(); const k = [...document.querySelectorAll(".kpi")].find((e) => /Itens a comprar/.test(e.textContent)); const v = k ? +k.querySelector(".k-val").textContent : null; estoqueTab = "compras"; viewEstoque(); return v; });
  checa(kpiPos === d5.kpi, `${largura}: "Itens a comprar" da Posição (${kpiPos}) diferente de ${d5.kpi}`);
  const sug = await linhasSug(pag);   // ainda em "Mostrar todos": nenhuma linha da visão antiga
  checa(sug.length === 0, `${largura}: "Mostrar todos" desenhou a tabela antiga junto`);

  // ---- voltar a 0 tira ----
  await pag.locator(sel).fill("0");
  await espera(pag, 300);
  const d0 = await pag.evaluate(({ id }) => ({ tot: document.querySelector(".lc-total").textContent, n: +document.getElementById("lcTodosN").textContent, marca: !!DB.insumos[id].lcIncluir, kpi: estoqueItens().filter((x) => x.naLista && !estCompraAtiva(x.ins) && +x.qtdPedir > 0).length }), { id: alvo.id });
  checa(Math.abs(brl(d0.tot) - brl(ini.tot)) < 0.02 && d0.n === ini.n && !d0.marca && d0.kpi === ini.kpi, `${largura}: voltar a 0 não tirou da compra ${JSON.stringify(d0)}`);
  const fz = await folha(pag);
  checa(!fz.includes(alvo.nome), `${largura}: ${alvo.nome} voltou a 0 e continua na impressão`);

  // ---- a marca cai quando a nota do produto é lançada ----
  await pag.locator(sel).fill("5");
  await espera(pag, 300);
  const nota = await pag.evaluate((id) => { const a = DB.insumos[id]; const tinha = !!a.lcIncluir;
    const nv = { id: "t-nf-todos", data: hojeISO(), fornecedor: "F", nfe: "97", insumoId: id, valor: 50, grupo: "CMV" };
    DB.lancamentos.push(nv); estEntradaDeLanc(nv, a, 5, 50); return { tinha, ficou: !!a.lcIncluir }; }, alvo.id);
  checa(nota.tinha && !nota.ficou, `${largura}: a nota lançada não tirou a marca ${JSON.stringify(nota)}`);
  await pag.evaluate(() => viewEstoque());
  await espera(pag);
  const depoisNota = await pag.evaluate((id) => +document.querySelector(`.lc-todos tr[data-id="${id}"] input.lc-q`).value, alvo.id);
  checa(depoisNota === 0, `${largura}: depois da nota a quantidade devia voltar a 0 (${depoisNota})`);

  // ---- sem a permissão "Lista de compras": não vê a aba e a função não inclui ----
  const sem = await pag.evaluate(() => {
    MEMBRO_PERMS = ["estoque"]; MEMBRO_SETORES = null; MEMBRO_SUB = { posicao: true, compras: false };
    estoqueTab = "compras"; viewEstoque();
    const aba = estoqueTab === "compras";
    const x = estoqueItens().find((y) => !y.naLista && y.ins.tipo !== "preparado" && !estCompraAtiva(y.ins));
    const el = document.createElement("input"); el.value = "3"; lcTodosQtd(x.ins.id, el);
    const r = { aba, mexeu: !!DB.insumos[x.ins.id].lcIncluir };
    MEMBRO_PERMS = null; MEMBRO_SUB = null; estoqueTab = "compras"; viewEstoque(); return r;
  });
  checa(!sem.aba && !sem.mexeu, `${largura}: sem permissão incluiu na compra ${JSON.stringify(sem)}`);

  // ---- a escolha fica no aparelho ----
  await espera(pag, 600);
  await pag.reload({ waitUntil: "load" });
  await espera(pag, 2500);
  await abrirLista(pag);
  const lembrou = await pag.evaluate(() => ({ todos: !!LC.todos, cards: document.querySelectorAll(".lc-todos").length }));
  checa(lembrou.todos && lembrou.cards > 0, `${largura}: "Mostrar todos" não ficou lembrado depois de recarregar ${JSON.stringify(lembrou)}`);

  // ---- voltar a "Só sugeridos" ----
  await abreFiltros();
  await pag.locator(".lc-opcoes-bt").click(); await espera(pag, 150);
  await pag.locator(".lc-opcoes .lc-todos-op").first().click();
  await espera(pag, 400);
  const volta = await linhasSug(pag);
  const esperado2 = await pag.evaluate(() => estoqueItens().filter((x) => x.naLista && !estCompraAtiva(x.ins)).map((x) => x.nome).sort());
  checa(JSON.stringify(volta) === JSON.stringify(esperado2) && !(await pag.evaluate(() => document.querySelectorAll(".lc-todos").length)), `${largura}: "Só sugeridos" não voltou à lista de antes`);
  if (mob) {
    const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    checa(sobra <= 1, `${largura}: "Só sugeridos" rola na horizontal (${sobra}px)`);
  }

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) {
  try { await rodar(w); } catch (e) { falhas.push(`${w}: o teste quebrou: ${String(e).split("\n")[0]}`); }
}
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log('ok: "Mostrar todos" da Lista de Compras em 1280 e 390 px');
