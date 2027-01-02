// Código do produto (ins.codigo): o código do produto no sistema de compras ou de cotação do restaurante (pedido de cliente, jan/2027).
// (1) cadastro: campo Código com Gerar, grava sem espaços, aparece na lista de Produtos e entra na busca; repetido avisa e não bloqueia;
// (2) Produtos › Mais › "Códigos dos produtos": digitar, marcar repetido, filtros, importar planilha (Produto + Código, casa sem acento),
//     gerar para os sem código a partir do maior número, sair sem salvar pergunta, salvar com repetido pergunta, salvar grava tudo;
// (3) Lista de Compras: código ao lado do nome (tela e impressão), busca pelo código, e "Planilha" (CSV) igual à tela: itens com
//     quantidade, a quantidade digitada na hora, o filtro da busca, e também pela visão Funil.
// 1280 e 390 px. Prints: produto-codigo-cadastro-<w>, produto-codigo-janela-<w>, produto-codigo-lista-<w>, produto-codigo-menu-<w>.
//
//   python3 ../preview_build.py && node produto-codigo.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "../../_site");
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
await mkdir(resolve(dirname(fileURLToPath(import.meta.url)), "prints"), { recursive: true });
const PRINTS = resolve(dirname(fileURLToPath(import.meta.url)), "prints");
function checa(cond, msg) { if (!cond) falhas.push(msg); return cond; }

const toasts = (pag) => pag.evaluate(() => [...document.querySelectorAll("#toastRoot > *")].map((e) => e.textContent.replace(/\s+/g, " ").trim()).join(" | "));
const limpaToasts = (pag) => pag.evaluate(() => document.querySelectorAll("#toastRoot > *").forEach((e) => e.remove()));
const semRolagemLateral = (pag) => pag.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

async function rodar(largura) {
  const L = `${largura}px`;
  const movel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: movel ? 844 : 900 }, isMobile: movel, hasTouch: movel, acceptDownloads: true });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", async (d) => { await d.dismiss(); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  const U = (f, a) => pag.evaluate(f, a);

  // produtos do teste: os 5 primeiros da Lista de Compras com "Mostrar todos" (A a E), em ordem de tela
  const P = await U(() => { estoqueTab = "compras"; LC.todos = true; LC.visao = "pedido"; LC.sub = "comprar"; LC.sel = []; go("estoque");
    const ids = [...document.querySelectorAll("#view .lc-ped-card tbody tr[data-id]")].map((t) => t.dataset.id).filter((id, k, a) => a.indexOf(id) === k).slice(0, 5);
    return { ids, nomes: ids.map((id) => DB.insumos[id].nome), total: Object.values(DB.insumos).filter((i) => i.tipo !== "preparado").length, comCod: Object.values(DB.insumos).filter((i) => insCod(i)).length }; });
  if (!checa(P.ids.length === 5, `${L}: a demo não tem 5 produtos na Lista de Compras (${P.ids.length})`)) { await ctx.close(); return; }
  checa(P.comCod === 0, `${L}: a demo já nasceu com código em ${P.comCod} produto(s)`);
  const [A, B, C, D, E] = P.ids;

  // ---------- 1) cadastro do produto: campo Código, Gerar, salvar, lista de Produtos e busca ----------
  await U((id) => { go("insumos"); editInsumo(id); }, A);
  await pag.waitForSelector("#i_codigo");
  checa((await pag.inputValue("#i_codigo")) === "", `${L} cadastro: o campo Código não abriu vazio`);
  checa(await U(() => { const m = document.querySelector("#modalRoot .modal"); return m.scrollWidth <= m.clientWidth + 1; }), `${L} cadastro: a janela do produto ganhou rolagem lateral`);
  await pag.click("#i_codigo_gerar");
  checa((await pag.inputValue("#i_codigo")) === "1001", `${L} cadastro: Gerar não deu 1001 (${await pag.inputValue("#i_codigo")})`);
  await limpaToasts(pag); await pag.click("#i_codigo_gerar");
  checa(/já tem código/.test(await toasts(pag)) && (await pag.inputValue("#i_codigo")) === "1001", `${L} cadastro: Gerar com o campo preenchido trocou o código ou não avisou`);
  await pag.fill("#i_codigo", "  A-55  ");
  await pag.screenshot({ path: join(PRINTS, `produto-codigo-cadastro-${largura}.png`) });
  await limpaToasts(pag); await U((id) => saveInsumo(id), A); await pag.waitForTimeout(250);
  checa(await U((id) => DB.insumos[id].codigo === "A-55", A), `${L} cadastro: o código não foi gravado sem os espaços`);
  checa(!(await pag.$("#modalRoot .modal")), `${L} cadastro: a janela não fechou ao salvar`);
  const lin = await U((nome) => { const tr = [...document.querySelectorAll("#insumosTbody tr")].find((t) => t.querySelector("td b").textContent === nome); return tr ? tr.querySelector("td").textContent.replace(/\s+/g, " ").trim() : ""; }, P.nomes[0]);
  checa(lin.includes("cód. A-55"), `${L} Produtos: a linha não mostra o código (${lin})`);
  await pag.fill("#prodBusca", "a-55"); await pag.waitForTimeout(150);
  checa(await U(() => [...document.querySelectorAll("#insumosTbody tr")].filter((t) => t.style.display !== "none").length === 1), `${L} Produtos: a busca pelo código não deixou só o produto`);
  await pag.fill("#prodBusca", ""); await pag.waitForTimeout(100);
  // outro produto com o mesmo código: salva e avisa, sem bloquear
  await U((id) => editInsumo(id), B); await pag.waitForSelector("#i_codigo"); await pag.fill("#i_codigo", "a-55");
  await limpaToasts(pag); await U((id) => saveInsumo(id), B); await pag.waitForTimeout(200);
  checa(/também está em/.test(await toasts(pag)) && await U((id) => DB.insumos[id].codigo === "a-55", B), `${L} cadastro: código repetido não avisou ou não salvou (${await toasts(pag)})`);
  await U((id) => { DB.insumos[id].codigo = ""; }, B);

  // ---------- 2) janela "Códigos dos produtos": digitar, repetido, filtros, importar planilha, gerar, sair sem salvar, salvar ----------
  checa(await U(() => { viewInsumos(); return !!document.getElementById("insCodLoteBtn"); }), `${L} Produtos: o menu Mais não tem "Códigos dos produtos"`);
  await U(() => insCodLoteAbrir()); await pag.waitForSelector("#icod_lista .icod-l");
  const ab = await U((A) => ({ n: document.querySelectorAll("#icod_lista .icod-l").length, a: document.getElementById("icod_" + A).value, res: document.getElementById("icod_resumo").textContent.replace(/\s+/g, " ").trim() }), A);
  checa(ab.n === P.total && ab.a === "A-55" && ab.res === `1 de ${P.total} produtos com código`, `${L} janela: abriu com ${ab.n} de ${P.total} produtos, A="${ab.a}", resumo "${ab.res}"`);
  await pag.fill("#icod_" + B, "2001");
  checa((await pag.textContent("#icod_resumo")).replace(/\s+/g, " ").includes("1 alteração por salvar"), `${L} janela: digitar um código não contou 1 alteração`);
  await pag.fill("#icod_" + C, "a-55");
  const rep = await U(([A, C]) => ({ a: document.getElementById("icod_" + A).classList.contains("icod-rep"), c: document.getElementById("icod_" + C).classList.contains("icod-rep"), t: (document.getElementById("icod_rep") || {}).textContent }), [A, C]);
  checa(rep.a && rep.c && rep.t === "2 com código repetido", `${L} janela: o código repetido não foi marcado (${JSON.stringify(rep)})`);
  await pag.selectOption("#icod_f", "sem");
  checa(await U(() => [...document.querySelectorAll("#icod_lista .icod-l")].filter((e) => e.style.display !== "none").length) === P.total - 3, `${L} janela: o filtro Sem código não deixou ${P.total - 3} produtos`);
  await pag.selectOption("#icod_f", ""); await pag.fill("#icod_q", "A-55");
  checa(await U(() => [...document.querySelectorAll("#icod_lista .icod-l")].filter((e) => e.style.display !== "none").length) === 2, `${L} janela: a busca pelo código não deixou os 2 produtos`);
  await pag.fill("#icod_q", "");
  // importar planilha (CSV): nome em maiúsculas e sem acento casa; produto que não existe fica de fora e é listado
  const semAcento = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const csv = `Produto;Código;Obs\r\n${P.nomes[3]};7001;\r\n${semAcento(P.nomes[4])};0702;\r\nProduto Fantasma;9;\r\n`;
  await limpaToasts(pag);
  await pag.setInputFiles("#icod_arq", { name: "codigos.csv", mimeType: "text/csv", buffer: Buffer.from("\ufeff" + csv, "utf8") });
  await pag.waitForTimeout(300);
  const imp = await U(([D, E]) => ({ d: document.getElementById("icod_" + D).value, e: document.getElementById("icod_" + E).value, aviso: document.getElementById("icod_aviso").textContent.replace(/\s+/g, " ").trim(), gravou: !!insCod(DB.insumos[D]) }), [D, E]);
  checa(imp.d === "7001" && imp.e === "0702" && /1 linha da planilha não bateu.*Produto Fantasma/.test(imp.aviso) && !imp.gravou, `${L} importar: ${JSON.stringify(imp)}`);
  checa(/2 produtos encontrados na planilha · 1 sem correspondência/.test(await toasts(pag)), `${L} importar: aviso "${await toasts(pag)}"`);
  await pag.screenshot({ path: join(PRINTS, `produto-codigo-janela-${largura}.png`) });
  checa(await U(() => { const m = document.querySelector("#modalRoot .modal"); return m.scrollWidth <= m.clientWidth + 1; }), `${L} janela: rolagem lateral`);
  // planilha sem as colunas: avisa e não mexe em nada
  await limpaToasts(pag);
  await pag.setInputFiles("#icod_arq", { name: "errada.csv", mimeType: "text/csv", buffer: Buffer.from("Item;Quantidade\r\nArroz;3\r\n", "utf8") });
  await pag.waitForTimeout(250);
  checa(/coluna Produto e uma coluna Código/.test(await toasts(pag)) && (await pag.inputValue("#icod_" + D)) === "7001", `${L} importar: planilha sem as colunas não avisou (${await toasts(pag)})`);
  // gerar para os sem código: continua do maior número (7001) e deixa todos com código
  await limpaToasts(pag); await pag.click("#icod_gerar"); await pag.waitForTimeout(200);
  const ger = await U(([A, B, D]) => { const v = [...document.querySelectorAll("#icod_lista .icod-in")].map((i) => i.value); const nums = v.filter((x) => /^\d+$/.test(x)).map(Number).filter((n) => n > 7001).sort((a, b) => a - b);
    return { vazios: v.filter((x) => !x).length, prim: nums[0], ult: nums[nums.length - 1], qtd: nums.length, a: document.getElementById("icod_" + A).value, b: document.getElementById("icod_" + B).value, d: document.getElementById("icod_" + D).value, desl: document.getElementById("icod_gerar").disabled, unicos: new Set(nums).size === nums.length }; }, [A, B, D]);
  checa(ger.vazios === 0 && ger.prim === 7002 && ger.qtd === P.total - 5 && ger.ult === 7001 + ger.qtd && ger.unicos && ger.a === "A-55" && ger.b === "2001" && ger.d === "7001" && ger.desl, `${L} gerar: ${JSON.stringify(ger)} (total ${P.total})`);
  checa(new RegExp(`${P.total - 5} códigos gerados`).test(await toasts(pag)), `${L} gerar: aviso "${await toasts(pag)}"`);
  // sair sem salvar pede confirmação e "Continuar editando" mantém tudo
  await pag.click("#modalRoot .modal-head .x"); await pag.waitForSelector("#uxConfirm");
  checa(/Sair sem salvar/.test(await pag.textContent("#uxConfirm")), `${L} janela: fechar com alterações não perguntou`);
  checa(await U(() => { const u = document.getElementById("uxConfirm"), m = document.querySelector("#modalRoot .modal-overlay"); const r = u.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return u.contains(el); }), `${L} janela: a confirmação ficou atrás da janela`);
  await pag.click("#uxConfirm .btn:not(.btn-primary):not(.btn-danger)"); await pag.waitForTimeout(150);
  checa(!!(await pag.$("#icod_lista")) && (await pag.inputValue("#icod_" + D)) === "7001" && !(await U((D) => insCod(DB.insumos[D]), D)), `${L} janela: "Continuar editando" fechou a janela ou perdeu o que estava digitado`);
  // salvar com repetido pergunta; "Voltar e corrigir" não grava
  await pag.click("#icod_salvar"); await pag.waitForSelector("#uxConfirm");
  checa(/código repetido/.test(await pag.textContent("#uxConfirm")), `${L} janela: salvar com repetido não perguntou`);
  await pag.click("#uxConfirm .btn:not(.btn-primary):not(.btn-danger)"); await pag.waitForTimeout(150);
  checa(!(await U((D) => insCod(DB.insumos[D]), D)) && !!(await pag.$("#icod_lista")), `${L} janela: "Voltar e corrigir" gravou ou fechou`);
  await pag.fill("#icod_" + C, "2002");
  checa(!(await pag.$("#icod_rep")), `${L} janela: corrigido o repetido, o aviso continuou`);
  await limpaToasts(pag); await pag.click("#icod_salvar"); await pag.waitForTimeout(300);
  const grav = await U(([A, B, C, D, E]) => ({ aberta: !!document.querySelector("#modalRoot .modal"), cods: [A, B, C, D, E].map((id) => DB.insumos[id].codigo), todos: Object.values(DB.insumos).filter((i) => i.tipo !== "preparado").every((i) => insCod(i)), prep: Object.values(DB.insumos).filter((i) => i.tipo === "preparado").some((i) => insCod(i)),
    unicos: new Set(Object.values(DB.insumos).map(insCod).filter(Boolean).map((c) => c.toLowerCase())).size, tela: document.querySelectorAll("#insumosTbody .ins-cod").length }), P.ids);
  checa(!grav.aberta && JSON.stringify(grav.cods) === JSON.stringify(["A-55", "2001", "2002", "7001", "0702"]) && grav.todos && !grav.prep && grav.unicos === P.total && grav.tela === P.total, `${L} salvar: ${JSON.stringify(grav)}`);
  checa(new RegExp(`${P.total - 1} códigos gravados`).test(await toasts(pag)), `${L} salvar: aviso "${await toasts(pag)}"`);
  // reabrir sem mexer: fecha direto, sem pergunta, e "Salvar" diz que nada mudou
  await U(() => insCodLoteAbrir()); await pag.waitForSelector("#icod_lista"); await pag.click("#modalRoot .modal-head .x"); await pag.waitForTimeout(150);
  checa(!(await pag.$("#uxConfirm")) && !(await pag.$("#modalRoot .modal")), `${L} janela: fechar sem alteração perguntou ou não fechou`);

  // ---------- 3) Lista de Compras: código na linha, busca, impressão e planilha ----------
  await U(() => { estoqueTab = "compras"; LC.todos = false; LC.visao = "pedido"; LC.sub = "comprar"; LC.sel = []; LC_Q = ""; go("estoque"); });
  await pag.waitForTimeout(300);
  const lc = await U(() => { const trs = [...document.querySelectorAll("#view .lc-ped-card tbody tr[data-id]")]; return { n: trs.length, comQ: trs.filter((t) => +t.querySelector("input.lc-q").value > 0).length, semCod: trs.filter((t) => !t.querySelector(".lc-cod")).length,
    certo: trs.every((t) => (t.querySelector(".lc-cod") || {}).textContent === "cód. " + insCod(DB.insumos[t.dataset.id])), prim: trs[0] ? { id: trs[0].dataset.id, cod: insCod(DB.insumos[trs[0].dataset.id]) } : null, btn: !!document.getElementById("lcPlanCsv") && !!document.getElementById("lcPlanXlsx") }; });
  checa(lc.n > 0 && lc.comQ > 0 && lc.semCod === 0 && lc.certo && lc.btn, `${L} Lista: ${JSON.stringify(lc)}`);
  checa(await semRolagemLateral(pag), `${L} Lista: rolagem lateral com o código e o botão Planilha`);
  await pag.screenshot({ path: join(PRINTS, `produto-codigo-lista-${largura}.png`) });
  await pag.emulateMedia({ media: "print" });
  checa(await U(() => { const c = document.querySelector("#view .lc-ped-card tbody tr.lc-sim .lc-cod"); return !!c && getComputedStyle(c).display !== "none" && c.getBoundingClientRect().width > 0; }), `${L} Lista: o código não aparece na impressão`);
  await pag.emulateMedia({ media: "screen" });
  // planilha CSV: o mesmo que a tela (itens com quantidade), com o código na primeira coluna
  const baixa = async (fmt) => { const [d] = await Promise.all([pag.waitForEvent("download", { timeout: 8000 }), U((f) => { lcPlanilha(f); }, fmt)]); const arq = await d.path(); return { nome: d.suggestedFilename(), txt: (await readFile(arq)).toString("utf8") }; };
  const tela = () => U(() => [...document.querySelectorAll("#view .lc-ped-card")].filter((c) => c.style.display !== "none").flatMap((c) => [...c.querySelectorAll("tbody tr[data-id]")]).filter((t) => t.style.display !== "none" && +t.querySelector("input.lc-q").value > 0)
    .map((t) => [insCod(DB.insumos[t.dataset.id]), DB.insumos[t.dataset.id].nome, String(+t.querySelector("input.lc-q").value).replace(".", ","), t.querySelector(".lc-qu").textContent.trim()]));
  const confere = (b, esp, onde) => { const ls = b.txt.replace(/^\ufeff/, "").split("\r\n").map((l) => l.split(";"));
    checa(/^lista-de-compras-\d{4}-\d{2}-\d{2}\.csv$/.test(b.nome), `${L} planilha ${onde}: nome do arquivo ${b.nome}`);
    checa(b.txt.charCodeAt(0) === 0xfeff && ls[0].join("|") === "Código|Produto|Quantidade|Unidade|Fornecedor|Categoria|Preço|Total", `${L} planilha ${onde}: cabeçalho ${ls[0].join("|")}`);
    checa(ls.length - 1 === esp.length && esp.every((e, k) => ls[k + 1] && e.every((v, j) => ls[k + 1][j] === v)), `${L} planilha ${onde}: ${ls.length - 1} linhas, a tela tem ${esp.length}; 1ª linha ${JSON.stringify(ls[1])} × ${JSON.stringify(esp[0])}`); return ls; };
  // pelo botão de verdade: "Planilha" abre o menu (inteiro dentro da tela) e "CSV" baixa
  await limpaToasts(pag); let esp = await tela();
  await pag.locator("#topActions .dd > button", { hasText: "Planilha" }).scrollIntoViewIfNeeded(); await pag.locator("#topActions .dd > button", { hasText: "Planilha" }).click(); await pag.waitForTimeout(200);
  const menu = await U(() => { const b = document.getElementById("lcPlanCsv"), r = b.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { vis: r.width > 0 && r.height >= 36, dentro: r.left >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight, emCima: b.contains(el) || el === b }; });
  checa(menu.vis && menu.dentro && menu.emCima, `${L} Lista: o menu da Planilha não abriu inteiro e clicável (${JSON.stringify(menu)})`);
  await pag.screenshot({ path: join(PRINTS, `produto-codigo-menu-${largura}.png`) });
  const [dl] = await Promise.all([pag.waitForEvent("download", { timeout: 8000 }), pag.click("#lcPlanCsv")]);
  const ls1 = confere({ nome: dl.suggestedFilename(), txt: (await readFile(await dl.path())).toString("utf8") }, esp, "inteira");
  checa(new RegExp(`Lista baixada: ${esp.length} ite`).test(await toasts(pag)), `${L} planilha: aviso "${await toasts(pag)}"`);
  checa(ls1.slice(1).every((l) => l[0] && l.length === 8 && l[6] !== "" && l[7] !== ""), `${L} planilha: linha sem código, preço ou total`);
  // quantidade digitada na hora entra na planilha (a tela não é redesenhada ao digitar)
  const idQ = lc.prim.id; await pag.fill(`#view .lc-ped-card tr[data-id="${idQ}"] input.lc-q`, "7.5"); await pag.waitForTimeout(150);
  esp = await tela(); const ls2 = confere(await baixa("csv"), esp, "com quantidade digitada");
  checa(ls2.some((l) => l[0] === lc.prim.cod && l[2] === "7,5"), `${L} planilha: a quantidade digitada (7,5) não entrou`);
  // a busca pelo código filtra a tela e a planilha
  await pag.fill("#lcBusca", lc.prim.cod); await pag.waitForTimeout(200);
  esp = await tela(); checa(esp.length === 1 && esp[0][0] === lc.prim.cod, `${L} Lista: a busca pelo código deixou ${esp.length} linha(s)`);
  confere(await baixa("csv"), esp, "com busca");
  await pag.fill("#lcBusca", ""); await pag.waitForTimeout(200);
  // pela visão Funil: baixa a mesma lista e volta para o Funil
  esp = await tela(); await U(() => { LC.visao = "funil"; viewEstoque(); }); await pag.waitForTimeout(200);
  confere(await baixa("csv"), esp, "pelo Funil"); await pag.waitForTimeout(200);
  checa(await U(() => LC.visao === "funil" && !document.querySelector("#view .lc-ped-card")), `${L} planilha: depois de baixar pelo Funil, a tela não voltou para o Funil`);
  await U(() => { LC.visao = "pedido"; viewEstoque(); });
  // sem nada com quantidade: avisa e não baixa
  await limpaToasts(pag);
  const nada = await U(async () => { const q = lmNorm; document.querySelectorAll("#view .lc-ped-card tbody tr[data-id]").forEach((t) => { t.style.display = "none"; }); let clicou = false; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { clicou = true; }; try { await lcPlanilha("csv"); } finally { HTMLAnchorElement.prototype.click = o; } return clicou; });
  checa(!nada && /Nada para baixar/.test(await toasts(pag)), `${L} planilha: lista vazia baixou arquivo ou não avisou (${await toasts(pag)})`);

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("produto-codigo: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("produto-codigo: ok");
