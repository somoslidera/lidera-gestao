// Avisos que ainda ficavam dentro da página (#464), contra o restaurante fictício do preview, em 1280 e 390 px:
//  - Fluxo de Caixa: nenhuma caixa de aviso (.alert) no miolo da tela; caixa negativo, vencidos sem baixa, parcela sem data
//    e falta de saldo inicial aparecem na região de avisos (#toastRoot), com título que diz o assunto e ação;
//  - abrir e fechar esses avisos não mexe na posição da barra e da tabela do Fluxo;
//  - "Dar baixa" leva a Contas a Pagar com o período voltado até a parcela vencida; ao sair da aba os avisos do Fluxo somem;
//  - o X lembra neste aparelho e o aviso volta quando a quantidade ou o total muda;
//  - na folha impressa os textos continuam (print-only), porque a região de avisos não imprime;
//  - Contas a Pagar: as atrasadas de antes do período também vão para a região, com "Ver as atrasadas";
//  - Conciliação, Baixa por vendas e Gestão de projetos não desenham mais a caixa âmbar de pendência na página.
// Prints em prints/avisos-pagina-*.png.
//
//   python3 ../preview_build.py && node avisos-pagina.mjs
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); return cond; };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

const vivos = (pag, sel) => pag.evaluate((s) => [...document.querySelectorAll("#toastRoot > .av" + s + ":not(.av-sai)")].map((e) => ({ id: e.id, t: (e.querySelector(".av-t") || {}).textContent || "", txt: e.textContent.replace(/\s+/g, " ").trim(), bot: [...e.querySelectorAll(".av-b")].map((b) => b.textContent.trim()), aVista: e.getBoundingClientRect().height > 0 })), sel || "");
const caixas = (pag) => pag.evaluate(() => [...document.querySelectorAll("#view .alert")].filter((e) => !e.closest(".print-only") && e.getBoundingClientRect().height > 0).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 70)));
// abre um aviso (se estiver recolhido na etiqueta "+N avisos", abre a lista) e clica no botão de rótulo dado
async function acao(pag, id, rotulo) {
  if (await pag.evaluate((i) => document.getElementById(i).classList.contains("av-oc"), id)) { await pag.locator("#avMais").click(); await pag.waitForTimeout(450); }
  if (await pag.evaluate((i) => document.getElementById(i).classList.contains("av-min"), id)) { await pag.locator(`#${id} .av-c`).click(); await pag.waitForTimeout(350); }
  await pag.locator(`#${id} .av-b`, { hasText: rotulo }).first().click(); await pag.waitForTimeout(600);
}
const medir = (pag) => pag.evaluate(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10) / 10).join(","); };
  return { kpis: r("#view .kpi-sec"), cartao: r("#view .fin-tela"), barra: r("#view .fx-bar"), tabela: r("#view .fin-tela table"), alt: document.documentElement.scrollHeight }; });

async function rodar(largura) {
  const L = `${largura}px`, cel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, hasTouch: cel });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview) + lançamentos de teste criados aqui, só na memória da página
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  // o cenário: sem saldo nas contas, uma despesa grande vencida (o caixa fura), uma receita vencida e uma parcela sem data
  const cen = await pag.evaluate(() => {
    const h = hojeISO(), desp = DB.lancamentos.find((l) => grupoTipo(l.grupo) !== "receita" && l.grupo), rec = DB.lancamentos.find((l) => grupoTipo(l.grupo) === "receita" && l.grupo);
    DB.fin.contasBancarias = [];
    const novo = (base, id, desc, valor, liq) => { const l = JSON.parse(JSON.stringify(base)); Object.assign(l, { id, descricao: desc, valor, data: diasSoma(h, -20), fornecedor: "", nfe: "", liquidacoes: liq }); delete l.parcelasLista; DB.lancamentos.push(l); };
    const venc = diasSoma(h.slice(0, 7) + "-01", -5);   // vencida no mês passado: fica antes do período de Contas a Pagar
    novo(desp, "smk464venc", "Boleto vencido do teste", 987654.32, [{ data: venc, valor: 987654.32, pago: false }]);
    novo(rec, "smk464rec", "Recebimento vencido do teste", 150, [{ data: diasSoma(h, -3), valor: 150, pago: false }]);
    novo(desp, "smk464sd", "Compra com parcela sem data do teste", 80, [{ data: diasSoma(h, 5), valor: 40, pago: false }, { data: "", valor: 40, pago: false }]);
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (/^flow_aviso_ign:/.test(k)) localStorage.removeItem(k); }
    finDe = ""; finAte = ""; finTab = "fluxo"; go("financeiro"); return { venc, mes: h.slice(0, 7) + "-01" };
  });
  await pag.waitForTimeout(700);

  /* ---------- 1) Fluxo de Caixa: nada de caixa de aviso na página; os quatro avisos na região ---------- */
  checa((await pag.evaluate(() => finTab)) === "fluxo" && await pag.locator("#view .fx-bar").count() === 1, `${L}: não abriu o Fluxo de Caixa`);
  const cx = await caixas(pag);
  checa(cx.length === 0, `${L}: o Fluxo de Caixa ainda tem caixa de aviso dentro da página: ${JSON.stringify(cx)}`);
  const av = await vivos(pag, ".fx-av");
  const acha = (id) => av.find((a) => a.id === id);
  checa(acha("avFxNeg") && /^Caixa negativo em \d\d\/\d\d\/\d{4}: /.test(acha("avFxNeg").t), `${L}: falta o aviso de caixa negativo na região (${JSON.stringify(av.map((a) => a.t))})`);
  checa(acha("avFxVenc") && /^\d+ movimentos vencidos sem baixa · R\$/.test(acha("avFxVenc").t) && acha("avFxVenc").bot.length === 2 && /^Dar baixa a pagar \(\d+\)$/.test(acha("avFxVenc").bot[0]) && /^A receber \(\d+\)$/.test(acha("avFxVenc").bot[1]), `${L}: aviso dos vencidos sem título ou sem as duas ações (${JSON.stringify(acha("avFxVenc"))})`);
  checa(acha("avFxSemData") && /parcelas? sem data de vencimento · R\$/.test(acha("avFxSemData").t) && acha("avFxSemData").bot.some((b) => /Informar vencimento|Ver a nota/.test(b)), `${L}: aviso da parcela sem data sem título ou sem ação (${JSON.stringify(acha("avFxSemData"))})`);
  checa(acha("avFxSaldo") && acha("avFxSaldo").t === "Fluxo de Caixa sem saldo inicial" && acha("avFxSaldo").bot[0] === "Informar saldo", `${L}: aviso do saldo inicial sem título ou sem ação (${JSON.stringify(acha("avFxSaldo"))})`);
  const aVista = av.filter((a) => a.aVista).length, mais = await pag.locator("#avMais").count();
  checa(aVista <= (cel ? 2 : 3) && mais === 1, `${L}: a pilha devia mostrar no máximo ${cel ? 2 : 3} avisos e recolher o resto (à vista ${aVista}, etiqueta ${mais})`);
  const lat = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!lat, `${L}: rolagem lateral no Fluxo com os avisos`);
  await pag.screenshot({ path: join(PRINTS, `avisos-pagina-fluxo-${largura}.png`) });

  // folha impressa: os textos continuam na página, escondidos na tela
  const pr = await pag.evaluate(() => { const e = document.querySelector("#view .fx-avisos-pr"); return e ? { linhas: e.children.length, txt: e.textContent, some: getComputedStyle(e).display === "none" } : null; });
  checa(pr && pr.linhas === 4 && pr.some && /Caixa negativo/.test(pr.txt) && /sem baixa/.test(pr.txt) && /sem data de vencimento/.test(pr.txt) && /sem saldo inicial/.test(pr.txt), `${L}: a folha impressa perdeu os avisos do Fluxo (${JSON.stringify(pr)})`);

  // abrir e fechar os avisos não mexe no conteúdo
  const m1 = await medir(pag);
  await pag.evaluate(() => { document.querySelectorAll("#toastRoot > .av").forEach((e) => avisoFechar(e, "teste")); });
  await pag.waitForTimeout(450);
  const m2 = await medir(pag);
  checa(JSON.stringify(m1) === JSON.stringify(m2) && m1.barra, `${L}: fechar os avisos mexeu no Fluxo (${JSON.stringify(m1)} → ${JSON.stringify(m2)})`);
  await pag.evaluate(() => viewFinanceiro()); await pag.waitForTimeout(500);
  checa((await vivos(pag, ".fx-av")).length === 4, `${L}: redesenhar o Fluxo devia trazer os 4 avisos de volta`);

  /* ---------- 2) o X lembra neste aparelho; o aviso volta quando o número muda ---------- */
  if (av.length === 4) {   // sem os avisos na região (o que este teste existe para pegar), os passos 2 e 3 não têm o que conferir
  if (await pag.evaluate(() => document.getElementById("avFxSemData").classList.contains("av-oc"))) { await pag.locator("#avMais").click(); await pag.waitForTimeout(450); }
  await pag.locator("#avFxSemData .av-x").click(); await pag.waitForTimeout(450);
  await pag.evaluate(() => viewFinanceiro()); await pag.waitForTimeout(500);
  const ign = await pag.evaluate(() => ({ tem: !!document.querySelector("#toastRoot > #avFxSemData:not(.av-sai)"), chaves: Object.keys(localStorage).filter((k) => /^flow_aviso_ign:fxSemData:/.test(k)).length }));
  checa(!ign.tem && ign.chaves === 1, `${L}: ignorar o aviso da parcela sem data não ficou guardado no aparelho (${JSON.stringify(ign)})`);
  await pag.evaluate(() => { const l = DB.lancamentos.find((x) => x.id === "smk464sd"); l.liquidacoes.push({ data: "", valor: 15, pago: false }); viewFinanceiro(); });
  await pag.waitForTimeout(500);
  checa(await pag.locator("#toastRoot > #avFxSemData:not(.av-sai)").count() === 1, `${L}: com outra parcela sem data, o aviso ignorado devia voltar`);

  /* ---------- 3) "Dar baixa" abre Contas a Pagar no período das vencidas; os avisos do Fluxo somem ---------- */
  await acao(pag, "avFxVenc", "Dar baixa a pagar");
  const pg = await pag.evaluate(() => ({ tab: finTab, de: finDe, ate: finAte, hoje: hojeISO(), linha: /Boleto vencido do teste/.test(document.querySelector("#view").textContent), fx: document.querySelectorAll("#toastRoot > .fx-av:not(.av-sai)").length }));
  checa(pg.tab === "pagar" && pg.de && pg.de <= cen.venc && pg.ate >= pg.hoje && pg.linha, `${L}: "Dar baixa" não abriu Contas a Pagar com a parcela vencida à vista (${JSON.stringify(pg)})`);
  checa(pg.fx === 0, `${L}: ao sair do Fluxo, os avisos dele deviam sumir (ficaram ${pg.fx})`);
  }

  /* ---------- 4) Contas a Pagar: atrasadas de antes do período vão para a região ---------- */
  await pag.evaluate(() => { finDe = ""; finAte = ""; finTab = "pagar"; viewFinanceiro(); });
  await pag.waitForTimeout(600);
  const cp = (await vivos(pag, ".cp-antes-aviso"))[0];
  checa(cp && /^\d+ parcelas? em atraso antes de 01\/\d\d\/\d{4} · R\$/.test(cp.t) && cp.bot[0] === "Ver as atrasadas", `${L}: Contas a Pagar sem o aviso das atrasadas na região (${JSON.stringify(cp)})`);
  const cxP = await caixas(pag);
  checa(!cxP.some((t) => /seguem sem baixa|em atraso antes/.test(t)), `${L}: Contas a Pagar ainda desenha o aviso das atrasadas na página (${JSON.stringify(cxP)})`);
  if (cp) {
    await pag.screenshot({ path: join(PRINTS, `avisos-pagina-pagar-${largura}.png`) });
    await acao(pag, "avCpAntes", "Ver as atrasadas");
    const v = await pag.evaluate(() => ({ tab: finTab, de: finDe, linha: /Boleto vencido do teste/.test(document.querySelector("#view").textContent), av: document.querySelectorAll("#toastRoot > .cp-antes-aviso:not(.av-sai)").length }));
    checa(v.tab === "pagar" && v.de && v.de < cen.mes && v.linha && v.av === 0, `${L}: "Ver as atrasadas" não voltou o período (${JSON.stringify(v)})`);
  }

  /* ---------- 5) Baixa por vendas: pratos sem setor de venda vão para a região, com os nomes como link ---------- */
  const ss = await pag.evaluate(() => { estCfg().vendasNuncaPrincipal = true; const n = fichasSemSetorVenda().length; estoqueTab = "vendas"; go("estoque"); return n; });
  await pag.waitForTimeout(600);
  checa(ss > 0, `${L}: o cenário não tem prato sem setor de venda para conferir o aviso`);
  const sv = (await vivos(pag, ".est-semsetor-aviso"))[0];
  checa(sv && /^\d+ pratos? sem setor de venda$/.test(sv.t) && sv.bot[0] === "Definir em lote" && await pag.locator("#avSemSetor .av-m a").count() >= 1, `${L}: Baixa por vendas sem o aviso na região (${JSON.stringify(sv)})`);
  const cxV = await caixas(pag);
  checa(!cxV.some((t) => /sem setor de venda/.test(t)), `${L}: Baixa por vendas ainda desenha a caixa "sem setor de venda" na página (${JSON.stringify(cxV)})`);
  await pag.evaluate(() => { estoqueTab = "contagem"; viewEstoque(); }); await pag.waitForTimeout(500);
  checa(await pag.locator("#toastRoot > .est-semsetor-aviso:not(.av-sai)").count() === 0, `${L}: ao sair da Baixa por vendas, o aviso devia sumir`);

  checa(!erros.length, `${L}: erro de JS: ${erros.join(" | ")}`);

  /* ---------- 6) Gestão de projetos (Painel Lidera): os avisos da carteira saem de cima dos indicadores ---------- */
  const pg2 = await ctx.newPage();
  const erros2 = [];
  pg2.on("pageerror", (e) => erros2.push(String(e)));
  pg2.on("dialog", (d) => d.dismiss());
  await pg2.goto(BASE + "/?painel=gestao&clientes=40", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício com 40 clientes, na Gestão
  await pg2.waitForTimeout(2800);
  const g = await pg2.evaluate(() => ({ caixas: [...document.querySelectorAll("#admin_main .alert-amber")].filter((e) => e.getBoundingClientRect().height > 0).length, semPlano: !!document.getElementById("gp_kpis"),
    av: [...document.querySelectorAll("#toastRoot > .gp-semplano-aviso:not(.av-sai)")].map((e) => ({ t: (e.querySelector(".av-t") || {}).textContent, b: [...e.querySelectorAll(".av-b")].map((x) => x.textContent) }))[0], topo: Math.round(document.getElementById("gp_kpis").getBoundingClientRect().top) }));
  checa(g.semPlano && g.caixas === 0, `${L}: a Gestão de projetos ainda desenha caixa âmbar de aviso na página (${g.caixas})`);
  checa(g.av && /^\d+ unidades? da carteira Lidera sem plano de projeto$/.test(g.av.t) && g.av.b[0] === "Aplicar o Onboarding", `${L}: Gestão sem o aviso "sem plano de projeto" na região (${JSON.stringify(g.av)})`);
  await pg2.evaluate(() => { document.querySelectorAll("#toastRoot > .av").forEach((e) => avisoFechar(e, "teste")); }); await pg2.waitForTimeout(450);
  checa(await pg2.evaluate(() => Math.round(document.getElementById("gp_kpis").getBoundingClientRect().top)) === g.topo, `${L}: fechar o aviso mexeu nos indicadores da Gestão`);
  // a paginação da lista fica no rodapé da tela: a pilha de avisos sobe acima dela, o botão de próxima página fica livre
  await pg2.evaluate(() => renderGestao()); await pg2.waitForTimeout(600);
  if (cel) { await pg2.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; const c = document.getElementById("adminScreen"); if (c) c.scrollTop = c.scrollHeight; window.scrollTo(0, document.documentElement.scrollHeight); }); await pg2.waitForTimeout(500); }   // fim da página: a paginação para no rodapé
  const pgB = await pg2.evaluate(() => { const bt = document.querySelector("#gp_res [data-gp-pag-prox]"); if (!bt) return null; const b = bt.getBoundingClientRect(), topo = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), av = document.querySelector("#toastRoot > .gp-semplano-aviso:not(.av-sai)");
    return { naTela: b.top >= 0 && b.bottom <= innerHeight, livre: !!topo && topo === bt, aviso: !!av && av.getBoundingClientRect().height > 0, avBaixo: av ? Math.round(av.getBoundingClientRect().bottom) : 0, pagTopo: Math.round(document.querySelector("#gp_res [data-gp-pag]").getBoundingClientRect().top) }; });
  checa(pgB && pgB.naTela && pgB.aviso && pgB.livre && pgB.avBaixo <= pgB.pagTopo + 1, `${L}: o aviso cobre a paginação da lista da Gestão (${JSON.stringify(pgB)})`);
  await pg2.screenshot({ path: join(PRINTS, `avisos-pagina-gestao-pag-${largura}.png`) });
  if (cel) { await pg2.evaluate(() => { const c = document.getElementById("adminScreen"); if (c) c.scrollTop = 0; window.scrollTo(0, 0); }); await pg2.waitForTimeout(400); }
  // no celular a folha de filtros abre por baixo: com ela aberta os avisos com ação saem da frente e o "Ver N clientes" fica livre
  if (cel) {
    await pg2.evaluate(() => renderGestao()); await pg2.waitForTimeout(500);
    checa(await pg2.locator("#toastRoot > .gp-semplano-aviso:not(.av-sai)").count() === 1, `${L}: redesenhar a Gestão devia trazer o aviso de volta`);
    await pg2.click("#gp_fbtn"); await pg2.waitForTimeout(600);
    const fo = await pg2.evaluate(() => { const b = document.getElementById("gp_ver").getBoundingClientRect(), topo = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { folha: !!document.querySelector(".gp-lay.sheet-on"), aVista: [...document.querySelectorAll("#toastRoot > .av-fixo, #avMais")].filter((e) => e.getBoundingClientRect().height > 0).length, livre: !!topo && !!topo.closest("#gp_ver") }; });
    checa(fo.folha && fo.aVista === 0 && fo.livre, `${L}: com a folha de filtros aberta o aviso cobre o botão "Ver N clientes" (${JSON.stringify(fo)})`);
    await pg2.screenshot({ path: join(PRINTS, `avisos-pagina-gestao-folha-${largura}.png`) });
    await pg2.click("#gp_ver"); await pg2.waitForTimeout(600);
    const fe = await pg2.evaluate(() => ({ folha: !!document.querySelector(".gp-lay.sheet-on"), aVista: [...document.querySelectorAll("#toastRoot > .av-fixo")].filter((e) => e.getBoundingClientRect().height > 0).length }));
    checa(!fe.folha && fe.aVista >= 1, `${L}: ao fechar a folha de filtros o aviso devia voltar (${JSON.stringify(fe)})`);
  }
  await pg2.screenshot({ path: join(PRINTS, `avisos-pagina-gestao-${largura}.png`) });
  checa(!erros2.length, `${L}: erro de JS na Gestão: ${erros2.join(" | ")}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU avisos-pagina:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("OK avisos-pagina: Fluxo de Caixa e demais telas sem caixa de aviso no miolo (1280 e 390 px)");
