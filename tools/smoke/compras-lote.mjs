// Teste da Lista de Compras (#128): porcionados abaixo do mínimo em tabela e "Marcar comprados em lote".
// Roda contra o _site/ (sem banco), com o restaurante fictício completo, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node compras-lote.mjs
//
// Confere: o bloco "Porcionados abaixo do mínimo" é uma tabela (Produto · Falta · Equivale a), uma linha por porcionado, sem
// texto corrido; recolhe e abre pelo título, e a escolha fica lembrada depois de recarregar; "Planejar a produção" abre a ordem
// sem recolher o bloco. "☑ Marcar comprados" abre a visão própria com um checkbox por item da lista; o filtro por fornecedor
// mostra só os dele; "Selecionar todos" e "Limpar" valem para o que está à vista; marcar 5 e clicar uma vez grava a marca
// "comprado" (ins.compra, quantidade 0) nos 5 e só neles, sem movimento no livro do estoque, sem mudar o saldo, a quantidade a
// pedir nem a marca da lista (lcIncluir); os 5 saem da visão e aparecem em "comprados aguardando chegada"; os outros setores veem
// o status (Posição e "Itens a comprar"); a nota lançada tira a marca; sem a permissão "Lista de compras" não há o botão e a
// função não marca; no celular, sem rolagem lateral e linha do checkbox com pelo menos 44 px.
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

async function abrirLista(pag) {
  await pag.evaluate(() => { MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_SETORES = null; estoqueTab = "compras"; go("estoque"); });
  await espera(pag, 400);
}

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
  // cenário do teste: desde o #112 o restaurante fictício produz com folga e só os porcionados sem produção ficam abaixo do
  // mínimo (3). Para a tabela ter linhas variadas, os porcionados com saldo ganham um Mínimo acima do saldo (só o parâmetro,
  // pelo campo do cadastro; o saldo e o livro não mudam) e ficam abaixo do mínimo como num dia de muito movimento.
  await pag.evaluate(() => {
    Object.values(DB.insumos).filter((i) => i.tipo === "preparado" && i.estocavel && +i.porcaoBase > 0 && (+i.estoqueAtual || 0) >= (+i.estoqueMin || 0))
      .forEach((i) => { i.estoqueMin = Math.round(((+i.estoqueAtual || 0) * 1.5 + 1) * 1000) / 1000; });
    save();
  });
  await abrirLista(pag);

  // ---- porcionados abaixo do mínimo: tabela, uma linha por produto ----
  const P = await pag.evaluate(() => {
    const ps = estoqueItens().filter((x) => x.produzir > 0.0005).map((x) => x.nome).sort();
    const b = document.querySelector("details.lc-porc");
    if (!b) return { ps, bloco: false };
    const th = [...b.querySelectorAll("thead th")].map((t) => t.textContent.trim());
    const linhas = [...b.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((td) => td.textContent.trim()));
    return { ps, bloco: true, aberto: b.open, th, linhas, plan: !!b.querySelector("summary button") && /Planejar a produção/.test(b.querySelector("summary").textContent) };
  });
  checa(P.ps.length >= 4, `${largura}: preview com poucos porcionados abaixo do mínimo (${P.ps.length})`);
  checa(P.bloco, `${largura}: sem o bloco "Porcionados abaixo do mínimo" em tabela (details.lc-porc)`);
  if (P.bloco) {
    checa(JSON.stringify(P.th) === JSON.stringify(["Produto", "Falta", "Equivale a"]), `${largura}: colunas do bloco de porcionados: ${P.th.join(" · ")}`);
    checa(JSON.stringify(P.linhas.map((l) => l[0]).sort()) === JSON.stringify(P.ps), `${largura}: uma linha por porcionado (${P.linhas.length} de ${P.ps.length})`);
    checa(P.linhas.every((l) => l.length === 3 && /\d/.test(l[1])), `${largura}: linha do porcionado sem a quantidade que falta`);
    checa(P.linhas.some((l) => /porç|concha|colher/.test(l[1]) && /kg/.test(l[2])), `${largura}: porcionado sem "porções" e o equivalente em kg`);
    checa(P.aberto, `${largura}: o bloco de porcionados devia abrir aberto`);
    checa(P.plan, `${largura}: sem o atalho "Planejar a produção"`);
    if (mob) {
      checa((await sobra(pag)) <= 1, `${largura}: a Lista rola na horizontal com o bloco de porcionados`);
      const larg = await pag.evaluate(() => { const t = document.querySelector(".lc-porc table").getBoundingClientRect(); return t.right <= innerWidth + 1; });
      checa(larg, `${largura}: a tabela de porcionados passa da tela`);
    }
    await pag.locator("details.lc-porc").screenshot({ path: join(PRINTS, `compras-lote-porc-${largura}.png`) });
    // "Planejar a produção" abre a ordem e não recolhe o bloco
    await pag.locator("details.lc-porc summary button").click();
    await espera(pag, 400);
    const pl = await pag.evaluate(() => ({ modal: !!document.querySelector(".modal-bg.show, .modal.show, #modal.show, .modal-wrap.show") || /ordem/i.test((document.querySelector(".modal-head h3") || {}).textContent || ""), aberto: (document.querySelector("details.lc-porc") || {}).open }));
    checa(pl.modal, `${largura}: "Planejar a produção" não abriu a ordem`);
    await pag.evaluate(() => { try { closeModal(); } catch (e) {} opRasc = null; estoqueTab = "compras"; go("estoque"); });
    await espera(pag, 400);
    // recolher pelo título fica lembrado
    await pag.locator("details.lc-porc > summary .ttl").click();
    await espera(pag, 300);
    const fechou = await pag.evaluate(() => ({ open: document.querySelector("details.lc-porc").open, lc: LC.porc }));
    checa(!fechou.open && fechou.lc === false, `${largura}: clicar no título não recolheu o bloco ${JSON.stringify(fechou)}`);
    await espera(pag, 300);
    await pag.reload({ waitUntil: "load" });
    await espera(pag, 2500);
    await abrirLista(pag);
    const lembrou = await pag.evaluate(() => document.querySelector("details.lc-porc").open);
    checa(!lembrou, `${largura}: o bloco recolhido não ficou lembrado depois de recarregar`);
    await pag.locator("details.lc-porc > summary .ttl").click();
    await espera(pag, 200);
  }

  // ---- visão "Marcar comprados em lote" ----
  const bt = pag.locator(".lc-lote-abrir").first();
  if (!(await bt.count())) throw new Error('sem o botão "☑ Marcar comprados"');
  await bt.click();
  await espera(pag, 400);
  const V = await pag.evaluate(() => {
    const lista = estoqueItens().filter((x) => x.naLista && !estCompraAtiva(x.ins));
    const rows = [...document.querySelectorAll(".lc-lote-it")];
    return { esperado: lista.map((x) => x.ins.id).sort(), ids: rows.map((r) => r.dataset.id).sort(), cb: rows.every((r) => r.querySelector('input[type="checkbox"]')),
      forns: [...new Set(lista.map((x) => x.fornecedor || "Sem fornecedor"))], qtdInputs: document.querySelectorAll("#view .lc-lote-card input:not([type=checkbox])").length,
      ok: document.getElementById("lcLoteOk") && document.getElementById("lcLoteOk").disabled, tabelaVelha: document.querySelectorAll(".lc-card:not(.lc-comprados) tbody tr").length };
  });
  checa(V.ids.length >= 8, `${largura}: preview com poucos itens para marcar (${V.ids.length})`);
  checa(JSON.stringify(V.ids) === JSON.stringify(V.esperado), `${largura}: a visão em lote não tem os itens da lista (${V.ids.length} de ${V.esperado.length})`);
  checa(V.cb, `${largura}: item sem checkbox`);
  checa(V.qtdInputs === 0, `${largura}: a visão em lote tem campo de quantidade`);
  checa(V.ok, `${largura}: o botão de marcar devia começar desligado`);
  checa(V.tabelaVelha === 0, `${largura}: a visão em lote desenhou a lista de antes junto`);
  checa(V.forns.length >= 3, `${largura}: preview com itens de poucos fornecedores (${V.forns.length})`);
  if (mob) {
    checa((await sobra(pag)) <= 1, `${largura}: a visão em lote rola na horizontal`);
    const h = await pag.evaluate(() => Math.min(...[...document.querySelectorAll(".lc-lote-it")].map((r) => r.getBoundingClientRect().height)));
    checa(h >= 44, `${largura}: linha do checkbox com ${h}px (mín. 44)`);
  }

  // filtro por fornecedor
  const f1 = V.forns.sort()[0];
  await pag.evaluate((f) => lcLoteFornSet([f]), f1);
  await espera(pag, 300);
  const F = await pag.evaluate((f) => ({ ids: [...document.querySelectorAll(".lc-lote-it")].map((r) => r.dataset.id).sort(),
    devia: estoqueItens().filter((x) => x.naLista && !estCompraAtiva(x.ins) && (x.fornecedor || "Sem fornecedor") === f).map((x) => x.ins.id).sort(),
    rot: (document.querySelector("#lcLoteDd .msel-btn") || {}).textContent || "" }), f1);
  checa(F.ids.length > 0 && JSON.stringify(F.ids) === JSON.stringify(F.devia), `${largura}: o filtro por fornecedor (${f1}) não mostrou só os dele`);
  checa(F.rot.includes(f1), `${largura}: o filtro não mostra o fornecedor escolhido`);
  await pag.locator(".lc-lote-bar button", { hasText: "Selecionar todos" }).click();
  await espera(pag, 150);
  const st = await pag.evaluate(() => ({ sel: LC_LOTE_SEL.length, mar: document.querySelectorAll(".lc-lote-it input:checked").length, n: document.getElementById("lcLoteN").textContent }));
  checa(st.sel === F.ids.length && st.mar === F.ids.length, `${largura}: "Selecionar todos" não marcou os ${F.ids.length} do fornecedor ${JSON.stringify(st)}`);
  await pag.locator(".lc-lote-bar button", { hasText: "Limpar" }).click();
  await espera(pag, 150);
  const lp = await pag.evaluate(() => ({ sel: LC_LOTE_SEL.length, mar: document.querySelectorAll(".lc-lote-it input:checked").length, ok: document.getElementById("lcLoteOk").disabled }));
  checa(lp.sel === 0 && lp.mar === 0 && lp.ok, `${largura}: "Limpar" não desmarcou ${JSON.stringify(lp)}`);
  await pag.evaluate(() => lcLoteFornSet([]));
  await espera(pag, 300);

  // marcar 5 (clicando na linha) e uma ação só
  const alvo = V.ids.slice(0, 5);
  const antes = await pag.evaluate((ids) => {
    let saves = 0; const s0 = window.save; window.save = function () { saves++; return s0.apply(this, arguments); }; window.__saves = () => saves;
    return { mov: (DB.estoqueMov || []).length, por: Object.fromEntries(Object.values(DB.insumos).map((i) => [i.id, JSON.stringify([i.estoqueAtual, i.estoquePor, i.qtdPedir, i.lcIncluir, i.lcPular, ids.includes(i.id) ? null : i.compra])])) };
  }, alvo);
  for (const id of alvo) {
    await pag.locator(`.lc-lote-it[data-id="${id}"]`).scrollIntoViewIfNeeded();
    await pag.locator(`.lc-lote-it[data-id="${id}"] input`).click();
  }
  await espera(pag, 150);
  const sel = await pag.evaluate(() => ({ n: document.getElementById("lcLoteN").textContent, bt: document.getElementById("lcLoteOk").textContent, dis: document.getElementById("lcLoteOk").disabled }));
  checa(/5 selecionados/.test(sel.n) && /Marcar 5/.test(sel.bt) && !sel.dis, `${largura}: contagem dos marcados ${JSON.stringify(sel)}`);
  if (!mob) await pag.screenshot({ path: join(PRINTS, `compras-lote-sel-${largura}.png`), fullPage: false });
  else { await pag.evaluate(() => window.scrollTo(0, 0)); await pag.screenshot({ path: join(PRINTS, `compras-lote-sel-${largura}.png`), fullPage: false }); }
  await pag.locator("#lcLoteOk").scrollIntoViewIfNeeded();
  await pag.locator("#lcLoteOk").click();
  await espera(pag, 500);
  const D = await pag.evaluate(({ ids, antes }) => {
    const marcados = ids.map((id) => DB.insumos[id].compra);
    const mudou = Object.values(DB.insumos).filter((i) => antes.por[i.id] !== JSON.stringify([i.estoqueAtual, i.estoquePor, i.qtdPedir, i.lcIncluir, i.lcPular, ids.includes(i.id) ? null : i.compra])).map((i) => i.nome);
    const rows = [...document.querySelectorAll(".lc-lote-it")].map((r) => r.dataset.id);
    const comp = [...document.querySelectorAll(".lc-comprados tbody tr")].map((r) => r.dataset.n);
    return { marcados, mudou, mov: (DB.estoqueMov || []).length, saves: window.__saves(), ainda: ids.filter((id) => rows.includes(id)).length,
      comp: ids.every((id) => comp.includes(DB.insumos[id].nome)), lote: LC_LOTE };
  }, { ids: alvo, antes });
  checa(D.marcados.every((c) => c && c.status === "comprado" && c.qtd === 0 && c.em && c.por), `${largura}: os 5 não ficaram "comprado" sem quantidade ${JSON.stringify(D.marcados)}`);
  checa(D.mudou.length === 0, `${largura}: a ação mexeu em saldo, quantidade a pedir ou marca da lista: ${D.mudou.join(", ")}`);
  checa(D.mov === antes.mov, `${largura}: a ação gravou movimento no estoque (${antes.mov} → ${D.mov})`);
  checa(D.saves === 1, `${largura}: marcar 5 devia ser uma gravação só (${D.saves})`);
  checa(D.ainda === 0, `${largura}: os marcados continuam na visão em lote`);
  checa(D.comp, `${largura}: os marcados não aparecem em "comprados aguardando chegada"`);
  checa(D.lote, `${largura}: depois de marcar devia ficar na visão em lote`);
  await pag.evaluate(() => window.scrollTo(0, 0));
  await pag.screenshot({ path: join(PRINTS, `compras-lote-feito-${largura}.png`), fullPage: false });

  // os outros setores veem: Posição com a marca e "Itens a comprar" sem os 5
  const pos = await pag.evaluate((ids) => {
    estoqueTab = "contagem"; viewEstoque();
    const tags = ids.filter((id) => { const tr = document.querySelector(`#estoqueTbody tr[data-ins="${id}"]`); return tr && /Comprado/.test(tr.textContent); }).length;
    const lista = estoqueItens().filter((x) => x.naLista && !estCompraAtiva(x.ins)).map((x) => x.ins.id);
    estoqueTab = "compras"; viewEstoque(); return { tags, fora: ids.every((id) => !lista.includes(id)), lote: LC_LOTE };
  }, alvo);
  checa(pos.tags === 5, `${largura}: a Posição mostra "Comprado" em ${pos.tags} de 5`);
  checa(pos.fora, `${largura}: os comprados continuam em "Itens a comprar"`);
  checa(!pos.lote, `${largura}: trocar de aba devia sair da visão em lote`);
  // a lista normal mostra o status e não tem mais os 5
  const ln = await pag.evaluate((ids) => { const rows = [...document.querySelectorAll(".lc-card:not(.lc-det):not(.lc-comprados) tbody tr[data-n]")].map((r) => r.dataset.n); return ids.filter((id) => rows.includes(DB.insumos[id].nome)).length; }, alvo);
  checa(ln === 0, `${largura}: ${ln} dos comprados continuam na lista de compras`);

  // a nota lançada tira a marca (a mesma do ✓ Marcar como comprado)
  const nota = await pag.evaluate((id) => { const a = DB.insumos[id]; const nv = { id: "t-nf-lote", data: hojeISO(), fornecedor: "F", nfe: "128", insumoId: id, valor: 10, grupo: "CMV" };
    DB.lancamentos.push(nv); estEntradaDeLanc(nv, a, 1, 10); return estCompraAtiva(a); }, alvo[0]);
  checa(!nota, `${largura}: a nota lançada não tirou a marca de comprado`);

  // sem a permissão "Lista de compras": sem botão e a função não marca
  const sem = await pag.evaluate(() => {
    MEMBRO_PERMS = ["estoque"]; MEMBRO_SETORES = null; MEMBRO_SUB = { posicao: true, compras: false };
    estoqueTab = "compras"; viewEstoque();
    const botao = !!document.querySelector(".lc-lote-abrir");
    const x = estoqueItens().find((y) => y.naLista && !estCompraAtiva(y.ins));
    LC_LOTE_SEL = [x.ins.id]; lcLoteAplicar(); const marcou = estCompraAtiva(DB.insumos[x.ins.id]);
    lcLoteAbrir(true); const abriu = LC_LOTE;
    LC_LOTE_SEL = []; MEMBRO_PERMS = null; MEMBRO_SUB = null; LC_LOTE = false; estoqueTab = "compras"; viewEstoque(); return { botao, marcou, abriu };
  });
  checa(!sem.botao && !sem.marcou && !sem.abriu, `${largura}: sem permissão marcou ou viu o lote ${JSON.stringify(sem)}`);

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) {
  try { await rodar(w); } catch (e) { falhas.push(`${w}: o teste quebrou: ${String(e).split("\n")[0]}`); }
}
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: Lista de Compras, porcionados em tabela e marcar comprados em lote, em 1280 e 390 px");
