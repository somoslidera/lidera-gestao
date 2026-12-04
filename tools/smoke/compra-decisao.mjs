// Teste da decisão de quem compra na Lista de Compras (30/11/2026):
// "pode esperar" (abaixo do mínimo e acima do crítico) com "+ Incluir na compra", "Não vou comprar"
// com o bloco dos pulados, e "+ Adicionar produto" para qualquer produto (reserva grande, evento).
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node compra-decisao.mjs
//
// Confere: quem entra na lista e no bloco, incluir/tirar, quantidade editada, pular (com confirmação no
// crítico), a marca de pulado cai quando o saldo sobe ou o produto chega no crítico, adicionar pelo
// formulário, impressão só com o que vai ser comprado, nota/entrada limpam as marcas, busca abre os
// blocos, "Itens a comprar" e permissão.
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

  // 6 produtos com ideal 10 e crítico 3 (P3 sem crítico); o resto do estoque fora da conta
  const P = await pag.evaluate(() => {
    MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_SETORES = null;
    const todos = Object.values(DB.insumos).filter((i) => estEstocavel(i) && i.noEstoque !== false && i.tipo !== "preparado");
    todos.forEach((i) => { i.estoqueMin = 0; i.estoqueCrit = 0; });
    const L = todos.slice(0, 6);
    const cfg = [[1, 3], [6, 3], [2, 0], [12, 3], [5, 3], [2, 3]];   // [atual, crítico]
    L.forEach((i, k) => { i.estoqueMin = 10; i.estoqueCrit = cfg[k][1]; i.estoqueAtual = cfg[k][0]; delete i.estoquePor; delete i.compra; delete i.lcIncluir; delete i.lcPular; delete i.embNome; delete i.embQtd; i.qtdPedir = ""; if (!(+i.preco > 0)) { i.preco = 10; i.qtd = 1; } });
    estCfg().entradas = true; LC.sel = []; LC.agrup = "fornecedor"; LC.espera = true; LC.pulados = false; LC_Q = "";
    estoqueTab = "compras"; go("estoque");
    return L.map((i) => ({ id: i.id, nome: i.nome }));
  });
  const [P1, P2, P3, P4, P5, P6] = P;
  await espera(pag);
  // ações da linha ficam no menu ⋯ da Lista (lista-subabas.mjs)
  const acao = async (id, txt) => { await pag.locator(`#view tr[data-id="${id}"] .lc-mais-bt`).click(); await espera(pag, 150); await pag.locator(".lc-acoes-m button", { hasText: txt }).click(); };
  const sub = async (k) => { await pag.evaluate((k) => { LC.sub = k; viewEstoque(); }, k); await espera(pag, 150); };
  const estado = () => pag.evaluate((ids) => {
    const it = estoqueItens(); const m = {}; ids.forEach((id) => { const x = it.find((y) => y.ins.id === id); m[id] = { naLista: x.naLista, espera: x.espera, pulado: x.pulado, incluido: x.incluido, qtd: x.qtdPedir }; });
    // a Lista é em subabas (lista-subabas.mjs): lê Comprar, Em espera e Não vou comprar e volta para a subaba de antes
    const ant = LC.sub; const pega = (k, sel) => { LC.sub = k; viewEstoque(); return [...document.querySelectorAll(sel)].map((t) => t.dataset.n); };
    const lista = pega("comprar", ".lc-card:not(.lc-det):not(.lc-comprados) tbody tr[data-n]");
    const band = pega("espera", ".lc-espera tbody tr");
    const pul = pega("pulados", ".lc-pulados tbody tr");
    LC.sub = ant; viewEstoque();
    return { m, lista, band, pul };
  }, P.map((p) => p.id));

  // ---- situação inicial ----
  let e = await estado();
  checa(e.lista.includes(P1.nome) && e.lista.includes(P3.nome) && e.lista.includes(P6.nome), `${largura}: lista sem os do crítico/sem crítico: ${JSON.stringify(e.lista)}`);
  checa(!e.lista.includes(P2.nome) && !e.lista.includes(P5.nome) && !e.lista.includes(P4.nome), `${largura}: lista com item que pode esperar ou acima do ideal`);
  checa(e.band.includes(P2.nome) && e.band.includes(P5.nome) && !e.band.includes(P4.nome) && !e.band.includes(P1.nome), `${largura}: bloco "pode esperar" errado: ${JSON.stringify(e.band)}`);
  await sub("espera");
  checa(/2 abaixo do mínimo, acima do crítico/.test(await pag.locator(".lc-espera summary").innerText().catch(() => "")), `${largura}: título do bloco sem a contagem`);
  checa(/Em espera\s*2/.test(await pag.locator('#view .subabas button[data-aba="espera"]').innerText().catch(() => "")), `${largura}: subaba Em espera sem a contagem`);
  checa(await pag.locator('#topActions button[onclick="lcAddModal()"]').count() === 1, `${largura}: falta "Adicionar produto" no topo`);
  await pag.screenshot({ path: join(PRINTS, `lc-decisao-inicio-${largura}.png`), fullPage: true });

  // ---- incluir P2 pelo bloco ----
  await sub("espera");
  await pag.locator(`.lc-espera button[onclick="lcIncluir('${P2.id}')"]`).click();
  await espera(pag);
  e = await estado();
  checa(e.lista.includes(P2.nome) && !e.band.includes(P2.nome), `${largura}: P2 incluído não subiu para a lista`);
  checa(e.m[P2.id].incluido && e.m[P2.id].qtd === 4, `${largura}: P2 incluído com quantidade ${e.m[P2.id].qtd}, esperado 4`);
  await sub("comprar");
  const rowP2 = pag.locator(`.lc-card:not(.lc-det) tr[data-n="${P2.nome}"]`);
  checa(/Incluído/.test(await rowP2.innerText()), `${largura}: P2 sem a marca "Incluído"`);
  // quantidade editada vai para a inclusão
  await rowP2.locator("input.lc-q").fill("7");
  await rowP2.locator("input.lc-q").dispatchEvent("change");
  await espera(pag);
  checa(await pag.evaluate((id) => DB.insumos[id].lcIncluir.qtd === 7 && estoqueItens().find((y) => y.ins.id === id).qtdPedir === 7, P2.id), `${largura}: quantidade editada de P2 não ficou na inclusão`);

  // ---- não vou comprar: P3 (sem crítico) direto; P1 (no crítico) pede confirmação; P5 pelo bloco ----
  await acao(P3.id, "Não vou comprar");
  await espera(pag);
  await acao(P1.id, "Não vou comprar");
  await espera(pag, 150);
  const conf = await pag.locator("#uxConfirm").innerText().catch(() => "");
  checa(/crítico/i.test(conf), `${largura}: pular item no crítico não pediu confirmação`);
  await pag.locator('#uxConfirm [data-a="1"]').click();
  await espera(pag);
  await sub("espera");
  await pag.locator(`.lc-espera button[onclick="lcPular('${P5.id}')"]`).click();
  await espera(pag);
  e = await estado();
  checa(!e.lista.includes(P3.nome) && !e.lista.includes(P1.nome) && !e.band.includes(P5.nome), `${largura}: pulados continuam na lista/bloco`);
  checa([P1, P3, P5].every((p) => e.pul.includes(p.nome)) && e.pul.length === 3, `${largura}: bloco dos pulados errado: ${JSON.stringify(e.pul)}`);
  checa(/Não vou comprar\s*3/.test(await pag.locator('#view .subabas button[data-aba="pulados"]').innerText().catch(() => "")), `${largura}: subaba Não vou comprar sem os 3`);
  const p1 = await pag.evaluate((id) => DB.insumos[id].lcPular, P1.id);
  checa(p1 && p1.critico === true && p1.saldo === 1 && p1.em && "por" in p1, `${largura}: marca de P1 errada ${JSON.stringify(p1)}`);
  const kpi = await pag.evaluate(() => estoqueItens().filter((x) => x.naLista && !estCompraAtiva(x.ins)).length);
  const alerta = await pag.evaluate(() => estAlertasHTML(estoqueItens(), ""));
  checa(new RegExp(`${kpi} para comprar`).test(alerta), `${largura}: aviso da Posição não conta igual à lista (${kpi})`);

  // ---- impressão: só o que vai ser comprado ----
  await sub("espera");   // o Imprimir lista de outra subaba volta para Comprar
  const folha = await pag.evaluate(() => { window.print = () => {}; lcImprimir(); const t = (document.getElementById("printArea") || {}).innerText || ""; return t; });
  checa(folha.includes(P2.nome) && folha.includes(P6.nome), `${largura}: impressão sem os itens da compra`);
  checa(!folha.includes(P1.nome) && !folha.includes(P3.nome) && !folha.includes(P5.nome) && !/abaixo do mínimo, acima/.test(folha), `${largura}: impressão com pulado ou com o bloco "pode esperar"`);
  await pag.evaluate(() => { const pa = document.getElementById("printArea"); if (pa) pa.innerHTML = ""; document.body.className = document.body.className.replace(/\bprint-\S+/g, ""); viewEstoque(); });
  await espera(pag);

  // ---- a marca de pulado cai sozinha ----
  const caiu = await pag.evaluate(({ p3, p5 }) => {
    const a = DB.insumos[p3], b = DB.insumos[p5];
    a.estoqueAtual = 1; const continua = estoqueItens().find((y) => y.ins.id === p3).pulado;   // gastou mais: continua pulado
    a.estoqueAtual = 4; const subiu = estoqueItens().find((y) => y.ins.id === p3);            // contagem achou mais: volta
    b.estoqueAtual = 3; const crit = estoqueItens().find((y) => y.ins.id === p5);             // chegou no crítico: volta
    return { continua, subiuVolta: subiu.naLista && !subiu.pulado && !a.lcPular, critVolta: crit.naLista && !crit.pulado && !b.lcPular };
  }, { p3: P3.id, p5: P5.id });
  checa(caiu.continua, `${largura}: pulado voltou só porque o saldo caiu`);
  checa(caiu.subiuVolta, `${largura}: pulado não voltou quando o saldo subiu`);
  checa(caiu.critVolta, `${largura}: pulado não voltou ao chegar no crítico`);
  const p1fica = await pag.evaluate((id) => { DB.insumos[id].estoqueAtual = 0; return estoqueItens().find((y) => y.ins.id === id).pulado; }, P1.id);
  checa(p1fica, `${largura}: P1 (pulado já no crítico) voltou sem o saldo subir`);
  await pag.evaluate(() => viewEstoque());
  await espera(pag);

  // ---- voltar para a lista ----
  await sub("pulados");
  await pag.locator(`button[onclick="lcVoltar('${P1.id}')"]`).click();
  await espera(pag);
  e = await estado();
  checa(e.lista.includes(P1.nome) && !e.pul.includes(P1.nome), `${largura}: "Voltar para a lista" não devolveu P1`);

  // ---- + Adicionar produto: P4 (acima do ideal) ----
  await pag.locator('#topActions button[onclick="lcAddModal()"]').click();
  await espera(pag);
  await pag.locator("#lca_prod").click();
  await pag.locator("#lca_prod").pressSequentially(P4.nome.slice(0, 4), { delay: 40 });
  await espera(pag, 200);
  const sug = pag.locator("#estSug .est-sug-i", { hasText: P4.nome });
  checa(await sug.count() >= 1, `${largura}: a lista de produtos não mostrou ${P4.nome}`);
  if (await sug.count()) await sug.first().click();
  await espera(pag, 150);
  checa(/Atual/.test(await pag.locator("#lca_info").innerText()), `${largura}: formulário sem o saldo do produto`);
  if (mob) await pag.screenshot({ path: join(PRINTS, `lc-decisao-add-${largura}.png`) });
  await pag.locator("#lca_q").fill("6");
  await pag.locator("#lca_obs").fill("Reserva grande");
  await pag.locator('#modalRoot button[onclick="lcAddSalvar()"]').click();
  await espera(pag);
  const add = await pag.evaluate((id) => { const i = DB.insumos[id]; const x = estoqueItens().find((y) => y.ins.id === id); return { m: i.lcIncluir, naLista: x.naLista, qtd: x.qtdPedir }; }, P4.id);
  checa(add.m && add.m.manual && add.m.qtd === 6 && add.m.obs === "Reserva grande" && add.naLista && add.qtd === 6, `${largura}: adicionar P4 gravou errado ${JSON.stringify(add)}`);
  await sub("comprar");
  checa(/Adicionado[\s\S]*Reserva grande/.test(await pag.locator(`.lc-card:not(.lc-det) tr[data-n="${P4.nome}"]`).innerText().catch(() => "")), `${largura}: P4 sem "Adicionado · motivo" na lista`);
  // sem quantidade não salva; porcionado não aparece no formulário
  const val = await pag.evaluate(() => { lcAddModal(); lcAddSel = Object.values(DB.insumos).find((i) => estEstocavel(i) && i.tipo !== "preparado").id; document.getElementById("lca_q").value = ""; lcAddSalvar(); const aberto = !!document.getElementById("lca_q"); closeModal(); return { aberto, prep: Object.values(DB.insumos).filter((i) => i.tipo === "preparado" && estEstocavel(i)).every((i) => !lcAddCandidato(i)) }; });
  checa(val.aberto, `${largura}: salvou sem quantidade`);
  checa(val.prep, `${largura}: porcionado aparece para adicionar à compra`);
  await pag.screenshot({ path: join(PRINTS, `lc-decisao-depois-${largura}.png`), fullPage: true });

  // ---- tirar da compra: P2 volta para "pode esperar" ----
  await sub("comprar");
  await acao(P2.id, "Tirar da compra");
  await espera(pag);
  e = await estado();
  checa(!e.lista.includes(P2.nome) && e.band.includes(P2.nome) && !e.m[P2.id].incluido, `${largura}: "Tirar da compra" não devolveu P2 ao bloco`);

  // ---- busca em Comprar acha o que está em Em espera: "Também em: Em espera (1)" ----
  await sub("comprar");
  await pag.locator("#lcBusca").fill(P2.nome);
  await espera(pag, 150);
  checa(/Também em: .*Em espera \(1\)/.test(await pag.locator("#lcBuscaOutras").innerText().catch(() => "")), `${largura}: a busca não apontou P2 em Em espera`);
  await pag.locator("#lcBusca").fill("");
  await pag.evaluate(() => { LC_Q = ""; LC.sub = "comprar"; viewEstoque(); });

  // ---- nota e entrada limpam as marcas ----
  const nota = await pag.evaluate(({ p4, p1 }) => {
    const a = DB.insumos[p4];
    const nv = { id: "t-nf-lc", data: hojeISO(), fornecedor: "F", nfe: "9", insumoId: p4, valor: 60, grupo: "CMV" };
    DB.lancamentos.push(nv); estEntradaDeLanc(nv, a, 6, 60);
    const limpouNota = !a.lcIncluir;
    a.lcIncluir = { qtd: 2, manual: true, em: new Date().toISOString(), por: "t" };
    const velha = { id: "t-nf-lc-velha", data: diasSoma(hojeISO(), -30), fornecedor: "F", insumoId: p4, valor: 10, grupo: "CMV" };
    DB.lancamentos.push(velha); estEntradaDeLanc(velha, a, 1, 10);
    const manteveVelha = !!a.lcIncluir;
    DB.insumos[p1].lcPular = { saldo: 0, critico: true, em: new Date().toISOString(), por: "t" };
    return { limpouNota, manteveVelha };
  }, { p4: P4.id, p1: P1.id });
  checa(nota.limpouNota, `${largura}: nota lançada não limpou "Adicionado"`);
  checa(nota.manteveVelha, `${largura}: editar nota antiga limpou "Adicionado"`);
  await pag.evaluate((id) => { estMovModal("entrada", id); estMovBulkSet(id, "4"); }, P1.id);
  await espera(pag, 200);
  await pag.locator('#modalRoot button[onclick^="estMovSalvar"]').first().click();
  await espera(pag);
  checa(await pag.evaluate((id) => !DB.insumos[id].lcPular, P1.id), `${largura}: entrada manual não limpou "Não vou comprar"`);

  // ---- celular: sem rolagem lateral ----
  if (mob) {
    await pag.evaluate(() => { estoqueTab = "compras"; viewEstoque(); });
    await espera(pag);
    const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    checa(sobra <= 1, `${largura}: a Lista rola na horizontal (${sobra}px)`);
  }

  // ---- sem a permissão "Lista de compras": não vê os botões nem consegue mexer ----
  const sem = await pag.evaluate(({ p2, p6 }) => {
    MEMBRO_PERMS = ["estoque"]; MEMBRO_SETORES = null; MEMBRO_SUB = { posicao: true, compras: false };
    estoqueTab = "compras"; viewEstoque();
    const botoes = document.querySelectorAll('button[onclick^="lcIncluir"],button[onclick^="lcPular"],button[onclick="lcAddModal()"]').length;
    lcIncluir(p2); lcPular(p6); lcAddModal();
    const r = { botoes, mexeu: !!DB.insumos[p2].lcIncluir || !!DB.insumos[p6].lcPular, abriu: !!document.getElementById("lca_q") };
    closeModal(); MEMBRO_PERMS = null; MEMBRO_SUB = null; return r;
  }, { p2: P2.id, p6: P6.id });
  checa(sem.botoes === 0 && !sem.mexeu && !sem.abriu, `${largura}: sem permissão mexeu na lista ${JSON.stringify(sem)}`);

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) {
  try { await rodar(w); } catch (e) { falhas.push(`${w}: o teste quebrou: ${String(e).split("\n")[0]}`); }
}
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: decisão da Lista de Compras (incluir, pular, adicionar) em 1280 e 390 px");
