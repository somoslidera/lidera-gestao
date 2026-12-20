// Teste da tela Estoque → Produção em sub-abas (#126), contra o restaurante fictício do preview, em 1280 e 390 px (com toque):
//  - #/estoque/producao abre a sub-aba Ordens (#/estoque/producao/ordens), sem as outras seções empilhadas;
//    cada sub-aba tem o seu endereço e o voltar do navegador volta à sub-aba anterior;
//  - ordens em cartões resumidos (nº, data, setor, itens, status em pílula, ação principal); tocar no cartão abre o detalhe;
//  - filtros de status (no lugar das colunas), setor, período e busca (a busca não perde o foco) e ordenação por data e status;
//  - ordem nova: sem "Cancelar ordem" e nada gravado até salvar; com setor de produção e permissão o botão principal é
//    "Gerar requisição", com um armazém só é "Salvar ordem"; "Registrar produzido" só na ordem já gravada;
//    o rascunho da ordem fica no aparelho (Continuar) e some ao salvar;
//  - Produção e porcionamento: por padrão só os preparados com ordem aberta; "Mostrar todos" traz o resto; ícone (foto ou
//    placeholder da categoria), status em pílula; ordenar por Crítico, Mínimo e Nome; lista ampla ou cartões, lembrado
//    depois de recarregar; "⚙ Produzir" e "Receita" com pelo menos 38 px no celular (critério do #83 / PR #116);
//  - Produções registradas: a tabela (Subproduto, Custo total) fica em #/estoque/producao/registradas (o smoke ordenar.mjs
//    do PR #115 precisa desse endereço);
//  - nada disso mexe no estoque: o livro (estoqueMov) não muda ao filtrar, trocar de aba, salvar a ordem ou gerar a requisição;
//  - sem rolagem lateral, sem erro de JS e sem chamada ao banco.
//
//   python3 ../preview_build.py && node producao-abas.mjs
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
  const mob = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co|preview-sem-banco\.invalid/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.accept());
  const L = `${largura}px`;
  const espera = (ms = 250) => pag.waitForTimeout(ms);
  const lateral = async (onde) => {
    if (!mob) return;
    const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    checa(sobra <= 1, `${L} ${onde}: rolagem lateral (${sobra}px)`);
  };

  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview): 1ª visita monta o restaurante fictício
  await pag.waitForFunction(() => typeof DB === "object" && DB._previewMock, null, { timeout: 15000 }).catch(() => {});
  await espera(1500);
  await pag.goto(BASE + "/#/estoque/producao", { waitUntil: "load" });   // demo: mesma sessão (restaurante fictício já montado)
  await espera(1200);
  const livro0 = await pag.evaluate(() => (DB.estoqueMov || []).length);

  // ---------- sub-abas e endereço ----------
  let e = await pag.evaluate(() => ({
    h: location.hash, abas: [...document.querySelectorAll("#view .prod-abas button")].map((b) => b.dataset.aba),
    on: (document.querySelector("#view .prod-abas button.on") || {}).dataset?.aba,
    tabela: [...document.querySelectorAll("#view th")].some((t) => /Custo total/.test(t.textContent)),
    secoes: [...document.querySelectorAll("#view .ttl")].map((t) => t.textContent.trim()),
  }));
  checa(e.abas.length >= 3 && ["ordens", "porcionamento", "registradas"].every((k) => e.abas.includes(k)), `${L}: sub-abas ${JSON.stringify(e.abas)}`);
  checa(e.on === "ordens" && e.h === "#/estoque/producao/ordens", `${L}: #/estoque/producao abriu ${e.on} em ${e.h}`);
  checa(!e.tabela && e.secoes.length === 1, `${L}: a aba Ordens ainda empilha outras seções ${JSON.stringify(e.secoes)}`);
  await pag.screenshot({ path: join(PRINTS, `producao-abas-ordens-${largura}.png`), fullPage: mob });
  await lateral("ordens");
  if (!e.abas.length) { await ctx.close(); return; }   // sem as sub-abas (ex.: na main) o resto não tem o que testar

  // ---------- cartões das ordens ----------
  const cartoes = () => pag.evaluate(() => [...document.querySelectorAll("#op_lista .op-card")].map((c) => ({
    id: c.dataset.op, st: c.dataset.st, txt: c.innerText, pill: !!c.querySelector(".tag"),
    btn: (c.querySelector(".op-card-acts .btn") || {}).textContent || "", h: c.getBoundingClientRect().height,
  })));
  let cs = await cartoes();
  const esperadas = await pag.evaluate(() => estOrdens().filter((o) => !["concluida", "cancelada"].includes(o.status)).length);
  checa(cs.length >= 3 && cs.length === esperadas, `${L}: ${cs.length} cartões em aberto (esperado ${esperadas})`);
  checa(cs.every((c) => c.pill && /Nº \d+/.test(c.txt) && /\d+ ite(m|ns)/.test(c.txt)), `${L}: cartão sem nº, itens ou pílula de status`);
  checa(cs.every((c) => c.h < 240), `${L}: cartão de ordem grande demais (${Math.max(...cs.map((c) => c.h))}px)`);
  const c5 = cs.find((c) => c.id === "mock-op-5"), c3 = cs.find((c) => c.id === "mock-op-3");
  checa(c5 && /Gerar requisição/.test(c5.btn), `${L}: ordem planejada sem "Gerar requisição" no cartão (${c5 && c5.btn})`);
  checa(c3 && /Registrar produzido/.test(c3.btn), `${L}: ordem em produção sem "Registrar produzido" no cartão (${c3 && c3.btn})`);

  // filtro de status
  const todas = await pag.evaluate(() => estOrdens().length);   // 6 no mock desde a #249 (a Nº 6 tem a unidade antiga)
  for (const [st, n] of [["concluida", 1], ["cancelada", 1], ["todas", todas], ["producao", 1], ["abertas", esperadas]]) {
    await pag.locator(`#op_st button[data-st="${st}"]`).click(); await espera(120);
    cs = await cartoes();
    checa(cs.length === n, `${L}: status ${st} mostrou ${cs.length} (esperado ${n})`);
    if (!["todas", "abertas"].includes(st)) checa(cs.every((c) => c.st === st), `${L}: status ${st} mostrou outro status`);
  }
  // busca: filtra sem perder o foco
  await pag.locator("#op_q").click();
  await pag.locator("#op_q").pressSequentially("feijoada de sab", { delay: 25 });
  cs = await cartoes();
  let foco = await pag.evaluate(() => document.activeElement && document.activeElement.id);
  checa(cs.length === 1 && cs[0].id === "mock-op-3" && foco === "op_q", `${L}: busca deu ${cs.map((c) => c.id)} (foco ${foco})`);
  await pag.locator("#op_q").fill(""); await pag.evaluate(() => opFiltro("q", ""));
  // setor (no celular os filtros ficam atrás do botão "Filtros" da barra: #306, filtros-presos.mjs)
  const abreFiltros = async () => { await pag.waitForTimeout(150); /* o botão nasce no quadro seguinte ao redesenho da tela */ const f = pag.locator("#view .bfx-bt[aria-expanded=false]"); if (await f.count()) { await f.first().click(); await pag.waitForTimeout(250); } };
  await abreFiltros();
  await pag.selectOption("#op_setor", "bar"); await espera(120);
  cs = await cartoes();
  const vazio = await pag.evaluate(() => !!document.querySelector("#op_lista .op-vazio"));
  checa(cs.length === 0 && vazio, `${L}: setor Bar mostrou ${cs.length} ordens`);
  await pag.selectOption("#op_setor", "producao"); await espera(120);
  checa((await cartoes()).length === esperadas, `${L}: setor Produção não mostra as ordens dela`);
  await pag.selectOption("#op_setor", "");
  // período
  const hoje = await pag.evaluate(() => hojeISO());
  await pag.locator("#op_de").fill(hoje); await pag.locator("#op_de").dispatchEvent("change"); await espera(120);
  cs = await cartoes();
  const deHoje = await pag.evaluate((h) => estOrdens().filter((o) => !["concluida", "cancelada"].includes(o.status) && o.data >= h).map((o) => o.id).sort(), hoje);
  checa(JSON.stringify(cs.map((c) => c.id).sort()) === JSON.stringify(deHoje) && deHoje.length >= 1 && deHoje.length < esperadas, `${L}: período a partir de hoje deu ${cs.map((c) => c.id)} (esperado ${deHoje})`);
  await pag.locator("#op_de").fill(""); await pag.locator("#op_de").dispatchEvent("change");
  // ordenação
  await pag.locator('#op_st button[data-st="todas"]').click();
  for (const ord of ["recentes", "antigas", "status"]) {
    await pag.selectOption("#op_ord", ord); await espera(120);
    const ok = await pag.evaluate((ord) => {
      const R = { aberta: 0, requisitada: 1, producao: 2, concluida: 3, cancelada: 4 };
      const os = [...document.querySelectorAll("#op_lista .op-card")].map((c) => estOrdens().find((o) => o.id === c.dataset.op));
      for (let i = 1; i < os.length; i++) {
        const a = os[i - 1], b = os[i];
        if (ord === "recentes" && a.data < b.data) return false;
        if (ord === "antigas" && a.data > b.data) return false;
        if (ord === "status" && R[a.status] > R[b.status]) return false;
      }
      return os.length === estOrdens().length;
    }, ord);
    checa(ok, `${L}: ordenação "${ord}" fora de ordem`);
  }
  await pag.selectOption("#op_ord", "recentes");
  await pag.locator('#op_st button[data-st="abertas"]').click();

  // tocar no cartão abre o detalhe da ordem gravada (com Cancelar ordem e Registrar produzido)
  await pag.locator('#op_lista .op-card[data-op="mock-op-3"]').click(); await espera();
  e = await pag.evaluate(() => ({ h: (document.querySelector(".modal-head h3") || {}).textContent || "", b: [...document.querySelectorAll(".modal-foot button")].map((b) => b.textContent.trim()) }));
  checa(/Ordem de produção/.test(e.h) && e.b.includes("Cancelar ordem") && e.b.some((t) => /Registrar produzido/.test(t)), `${L}: detalhe da ordem gravada ${JSON.stringify(e)}`);
  await pag.evaluate(() => closeModal());

  // ---------- ordem nova ----------
  const nOrd = await pag.evaluate(() => estOrdens().length);
  await pag.locator("#topActions .btn-primary", { hasText: "Planejar produção" }).click(); await espera();
  const foot = () => pag.evaluate(() => ({
    h: (document.querySelector(".modal-head h3") || {}).textContent || "", b: [...document.querySelectorAll(".modal-foot button")].map((b) => b.textContent.trim()),
    prim: [...document.querySelectorAll(".modal-foot .btn-primary")].map((b) => b.textContent.trim()), n: estOrdens().length,
  }));
  e = await foot();
  checa(/Nova ordem/.test(e.h), `${L}: ordem nova com título "${e.h}"`);
  checa(!e.b.includes("Cancelar ordem"), `${L}: ordem nova mostra "Cancelar ordem"`);
  checa(e.prim.length === 1 && /Gerar requisição/.test(e.prim[0]), `${L}: principal da ordem nova é ${JSON.stringify(e.prim)}`);
  checa(!e.b.some((t) => /Registrar produzido/.test(t)), `${L}: ordem nova mostra "Registrar produzido"`);
  checa(e.n === nOrd, `${L}: abrir a ordem nova já gravou (${e.n} × ${nOrd})`);
  const subs = await pag.evaluate(() => estSubprodutos().map((s) => s.id));
  await pag.evaluate((id) => opAddItem(opSel, id), subs[0]); await espera();
  e = await foot();
  checa(e.n === nOrd && !e.b.includes("Cancelar ordem") && /Gerar requisição/.test(e.prim[0] || ""), `${L}: com item, a ordem nova ${JSON.stringify(e)}`);
  if (mob) await pag.screenshot({ path: join(PRINTS, `producao-abas-nova-${largura}.png`) });
  else await pag.screenshot({ path: join(PRINTS, `producao-abas-nova-${largura}.png`) });
  // rascunho no aparelho: recarregar e continuar
  await pag.evaluate(() => rascTick());
  await pag.reload({ waitUntil: "load" }); await espera(1200);
  let r = await pag.evaluate(() => { const v = rascLer("op"); if (!v) return null; rascContinuar("op"); return { n: (opAchar(opSel) || { itens: [] }).itens.length, novo: !!(opAchar(opSel) || {})._novo, h: (document.querySelector(".modal-head h3") || {}).textContent }; });
  checa(r && r.n === 1 && r.novo && /Nova ordem/.test(r.h), `${L}: rascunho da ordem não voltou ${JSON.stringify(r)}`);
  await pag.locator(".modal-foot button", { hasText: "Salvar ordem" }).click(); await espera();
  r = await pag.evaluate(() => ({ n: estOrdens().length, modal: !!document.querySelector("#modalRoot .modal"), rasc: !!rascLer("op"), ult: estOrdens()[estOrdens().length - 1] }));
  checa(r.n === nOrd + 1 && !r.modal && !r.rasc && r.ult && !r.ult._novo && r.ult.status === "aberta" && r.ult.criadoEm, `${L}: Salvar ordem ${JSON.stringify({ n: r.n, modal: r.modal, rasc: r.rasc })}`);
  // Gerar requisição grava a ordem e cria a requisição
  await pag.evaluate(() => { estoqueTab = "producao"; prodAba = "ordens"; go("estoque"); viewEstoque(); opNova(); });
  await pag.evaluate((id) => opAddItem(opSel, id), subs[1]); await espera();
  const nReq = await pag.evaluate(() => estRequisicoes().length);
  await pag.locator(".modal-foot .btn-primary", { hasText: "Gerar requisição" }).click(); await espera(400);
  r = await pag.evaluate(() => { const o = estOrdens()[estOrdens().length - 1]; return { n: estOrdens().length, st: o.status, req: !!o.reqId, nReq: estRequisicoes().length, tab: estoqueTab }; });
  checa(r.n === nOrd + 2 && r.st === "requisitada" && r.req && r.nReq === nReq + 1 && r.tab === "requisicoes", `${L}: Gerar requisição ${JSON.stringify(r)}`);
  // com um armazém só: o principal é "Salvar ordem"
  r = await pag.evaluate(() => {
    const arms = DB.fin.armazens; DB.fin.armazens = arms.filter((a) => a.id === EST_ARM_PRINCIPAL);
    estoqueTab = "producao"; go("estoque"); viewEstoque(); opNova();
    const prim = [...document.querySelectorAll(".modal-foot .btn-primary")].map((b) => b.textContent.trim()); const b = [...document.querySelectorAll(".modal-foot button")].map((b) => b.textContent.trim());
    closeModal(); opRasc = null; DB.fin.armazens = arms; viewEstoque(); return { prim, b };
  });
  checa(r.prim.length === 1 && r.prim[0] === "Salvar ordem" && !r.b.some((t) => /Gerar requisição|Cancelar ordem/.test(t)), `${L}: um armazém só ${JSON.stringify(r)}`);

  // ---------- Produção e porcionamento ----------
  await pag.evaluate(() => { estoqueTab = "producao"; go("estoque"); viewEstoque(); });
  await pag.locator('#view .prod-abas button[data-aba="porcionamento"]').click(); await espera();
  const linhas = () => pag.evaluate(() => [...document.querySelectorAll("#pc_itens [data-sub]")].map((x) => x.dataset.sub));
  e = await pag.evaluate(() => {
    const ab = new Set(); estOrdens().filter((o) => !["concluida", "cancelada"].includes(o.status)).forEach((o) => (o.itens || []).forEach((it) => ab.add(it.subId)));
    return { h: location.hash, ab: [...ab].sort(), todos: estSubprodutos().length };
  });
  checa(e.h === "#/estoque/producao/porcionamento", `${L}: aba Porcionamento em ${e.h}`);
  let ls = await linhas();
  checa(JSON.stringify(ls.slice().sort()) === JSON.stringify(e.ab) && ls.length < e.todos, `${L}: padrão mostra ${ls.length} (com ordem aberta: ${e.ab.length}, todos: ${e.todos})`);
  const row = await pag.evaluate(() => [...document.querySelectorAll("#pc_itens .pl-row[data-sub]")].map((x) => ({ av: !!x.querySelector(".pav"), ph: !!x.querySelector(".pav-ph,.pav img"), pill: !!x.querySelector(".pl-pills .tag") })));
  checa(row.length && row.every((x) => x.av && x.ph && x.pill), `${L}: linha sem ícone/foto ou pílula de status`);
  await pag.screenshot({ path: join(PRINTS, `producao-abas-porcionamento-${largura}.png`), fullPage: mob });
  await lateral("porcionamento (lista)");
  await abreFiltros();
  await pag.locator("#pc_todos").click(); await espera(150);
  ls = await linhas();
  checa(ls.length === e.todos, `${L}: "Mostrar todos" mostrou ${ls.length} de ${e.todos}`);
  // ordenar por Crítico, Mínimo e Nome
  for (const ord of ["critico", "minimo", "nome"]) {
    await pag.selectOption("#pc_ord", ord); await espera(120);
    const ok = await pag.evaluate((ord) => {
      const ids = [...document.querySelectorAll("#pc_itens [data-sub]")].map((x) => x.dataset.sub); const S = ids.map((id) => DB.insumos[id]);
      const k = (s) => { const sal = +s.estoqueAtual || 0, min = +s.estoqueMin || 0, crit = +s.estoqueCrit || 0;
        return ord === "critico" ? (crit > 0 ? sal / crit : min > 0 ? 1e6 + sal / min : 2e6) : ord === "minimo" ? (min > 0 ? sal / min : 1e6) : 0; };
      for (let i = 1; i < S.length; i++) { if (ord === "nome") { if (S[i - 1].nome.localeCompare(S[i].nome) > 0) return false; } else if (k(S[i - 1]) > k(S[i]) + 1e-9) return false; }
      return S.length > 1;
    }, ord);
    checa(ok, `${L}: ordenar por ${ord} fora de ordem`);
  }
  // botões de toque (#83) e visão em cartões lembrada
  const toque = await pag.evaluate(() => [...document.querySelectorAll("#pc_itens .btn")].filter((b) => /Produzir|Receita/.test(b.textContent)).map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, w: r.width, tq: b.classList.contains("btn-tq") }; }));
  checa(toque.length >= 2 && toque.every((t) => t.tq), `${L}: "Produzir"/"Receita" sem a classe btn-tq`);
  if (mob) checa(toque.every((t) => t.h >= 38 && t.w >= 38), `${L}: "Produzir"/"Receita" menor que 38 px (${JSON.stringify(toque[0])})`);
  await pag.locator('#pc_vis button[data-vis="cartoes"]').click(); await espera(150);
  const nCards = await pag.evaluate(() => document.querySelectorAll("#pc_itens .pc-card").length);
  checa(nCards === e.todos, `${L}: visão Cartões com ${nCards} cartões`);
  await pag.screenshot({ path: join(PRINTS, `producao-abas-cartoes-${largura}.png`), fullPage: mob });
  await lateral("porcionamento (cartões)");
  await pag.reload({ waitUntil: "load" }); await espera(1200);
  e = await pag.evaluate(() => ({ h: location.hash, vis: (document.querySelector("#pc_vis button.on") || {}).dataset?.vis, cards: document.querySelectorAll("#pc_itens .pc-card").length, todos: prodTodos }));
  checa(e.h === "#/estoque/producao/porcionamento" && e.vis === "cartoes" && e.cards > 0 && !e.todos, `${L}: depois de recarregar ${JSON.stringify(e)}`);
  await abreFiltros();
  await pag.locator('#pc_vis button[data-vis="lista"]').click(); await espera(150);

  // ---------- Produções registradas e voltar ----------
  await pag.locator('#view .prod-abas button[data-aba="registradas"]').click(); await espera();
  e = await pag.evaluate(() => ({ h: location.hash, ths: [...document.querySelectorAll("#view th")].map((t) => t.textContent.trim()), n: document.querySelectorAll("#view tbody tr").length }));
  checa(e.h === "#/estoque/producao/registradas" && e.ths.includes("Subproduto") && e.ths.includes("Custo total") && e.n >= 5, `${L}: Produções registradas ${JSON.stringify({ h: e.h, n: e.n })}`);
  await lateral("registradas");
  await pag.evaluate(() => history.back()); await espera(500);
  e = await pag.evaluate(() => ({ h: location.hash, aba: prodAba }));
  checa(e.h === "#/estoque/producao/porcionamento" && e.aba === "porcionamento", `${L}: voltar deu ${JSON.stringify(e)}`);
  await pag.goto(BASE + "/#/estoque/producao/requisitado-x-devolvido", { waitUntil: "load" }); await espera(1200);   // demo: mesma sessão (restaurante fictício já montado)
  e = await pag.evaluate(() => ({ on: (document.querySelector("#view .prod-abas button.on") || {}).dataset?.aba, t: document.querySelector("#view").innerText }));
  checa(e.on === "comparacao" && /Requisitado × devolvido/.test(e.t), `${L}: endereço da aba Requisitado × devolvido abriu ${e.on}`);
  await lateral("requisitado × devolvido");

  const livro1 = await pag.evaluate(() => (DB.estoqueMov || []).length);
  checa(livro1 === livro0, `${L}: o livro do estoque mudou (${livro0} → ${livro1})`);
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${L}: requisição ao banco: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("producao-abas: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`producao-abas: ok (prints em ${PRINTS})`);
