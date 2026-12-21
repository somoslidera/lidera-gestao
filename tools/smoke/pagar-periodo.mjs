// Contas a Pagar (pedido de cliente, 17/12/2026), na tela de verdade, em 1280 e 390 px:
//   01 navegador de período: setas e lista (Hoje, Esta semana, Este mês, Outro mês, Este ano, Últimos 30 dias, Últimos 12 meses,
//      Todo o período, Período personalizado); trocar o período não mexe nos outros filtros;
//   02 pesquisa única dentro do período: filtra a lista e os indicadores sem redesenhar o campo (o teclado do celular não fecha),
//      e tem o próprio "limpar";
//   03 aba Notas Pendentes (N): a fila saiu do Contas a Pagar, com quantidade, valor total e observação longa recolhida.
// Sem rolagem lateral, sem erro de JS e sem chamada ao banco. Prints em tools/smoke/prints/pagar-periodo-*.png.
//
//   python3 ../preview_build.py && node pagar-periodo.mjs
import { chromium } from "playwright";
import { fixarRelogio, HOJE } from "./_relogio.mjs";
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  await fixarRelogio(ctx);  // relógio fixo (#450)
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);
  const L = largura;
  const rolagem = async (onde) => { const r = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); checa(r <= 1, `${L} ${onde}: rolagem lateral de ${r}px`); };
  const rot = async () => (await pag.locator(".fin-nav .msel-btn .v").innerText()).trim();
  const escolhe = async (nome) => { await pag.locator(".fin-nav .msel-btn").click(); await pag.waitForTimeout(250); await pag.locator(".fin-nav .msel-it", { hasText: nome }).first().click(); await pag.waitForTimeout(350); };
  const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const hoje = new Date(HOJE); const mesDe = (d) => `${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  const ant = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1), prox = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);

  /* ---------- 01 navegador de período ---------- */
  await pag.evaluate(() => { go("financeiro"); finTab = "pagar"; viewFinanceiro(); });
  await pag.waitForTimeout(500);
  checa(await pag.locator(".fin-nav").count() === 1, `${L}: Contas a Pagar sem o navegador de período`);
  checa(await pag.locator("#view .card input[type=month]").count() === 0, `${L}: o campo de mês antigo ainda aparece`);
  checa(await rot() === mesDe(hoje), `${L}: deveria abrir em "${mesDe(hoje)}" (veio "${await rot()}")`);
  await pag.locator(".fin-nav-seta").first().click(); await pag.waitForTimeout(350);
  checa(await rot() === mesDe(ant), `${L}: seta para a esquerda deveria ir a "${mesDe(ant)}" (veio "${await rot()}")`);
  await pag.locator(".fin-nav-seta").last().click(); await pag.waitForTimeout(300);
  await pag.locator(".fin-nav-seta").last().click(); await pag.waitForTimeout(350);
  checa(await rot() === mesDe(prox), `${L}: seta para a direita deveria ir a "${mesDe(prox)}" (veio "${await rot()}")`);
  // a lista aberta: 9 opções, sem campo de busca dentro
  await pag.locator(".fin-nav .msel-btn").click(); await pag.waitForTimeout(350);
  const ops = await pag.locator(".fin-nav .msel-it").allInnerTexts();
  checa(ops.map((s) => s.trim()).join("|") === "Hoje|Esta semana|Este mês|Outro mês|Este ano|Últimos 30 dias|Últimos 12 meses|Todo o período|Período personalizado", `${L}: opções da lista de período: ${ops.join("|")}`);
  checa(await pag.locator(".fin-nav .msel-head input").count() === 0, `${L}: a lista de período não deveria ter busca`);
  const caixa = await pag.locator(".fin-nav .msel-pop").boundingBox();
  checa(caixa && caixa.x >= 0 && caixa.x + caixa.width <= largura + 1, `${L}: a lista de período sai da tela (${JSON.stringify(caixa)})`);
  await pag.screenshot({ path: join(PRINTS, `pagar-periodo-lista-${largura}.png`) });
  await pag.locator(".fin-nav .msel-it", { hasText: "Este mês" }).first().click(); await pag.waitForTimeout(350);
  checa(await rot() === mesDe(hoje), `${L}: "Este mês" deveria voltar a "${mesDe(hoje)}" (veio "${await rot()}")`);
  // os outros filtros ficam quando o período muda
  await pag.evaluate(() => ffGrupoSet("CMV")); await pag.waitForTimeout(300);
  for (const [nome, esperado] of [["Hoje", /^Hoje, \d{2}\/\d{2}\/\d{4}$/], ["Esta semana", /^Esta semana, /], ["Este ano", new RegExp("^Ano de " + hoje.getFullYear() + "$")], ["Últimos 30 dias", /^Últimos 30 dias$/], ["Últimos 12 meses", /^Últimos 12 meses$/]]) {
    await escolhe(nome); const r = await rot();
    checa(esperado.test(r), `${L}: "${nome}" mostrou "${r}"`);
    await rolagem(`período ${nome}`);
  }
  await pag.locator(".fin-nav-seta").first().click(); await pag.waitForTimeout(350);
  // o app tira o ano da 1ª data quando as duas caem no mesmo ano (ex.: "01/01 a 31/12/2025"): vale nos dois formatos (#450)
  checa(/^\d{2}\/\d{2}(\/\d{4})? a \d{2}\/\d{2}\/\d{4}$/.test(await rot()), `${L}: 12 meses anteriores deveria mostrar as datas (veio "${await rot()}")`);
  checa(await pag.evaluate(() => lancFiltro.grupo) === "CMV", `${L}: trocar o período apagou o filtro de categoria`);
  checa(/CMV/.test(await pag.locator("#ffGrupoDd .msel-btn").innerText()), `${L}: o filtro de categoria sumiu da tela`);
  await escolhe("Período personalizado");
  checa(await pag.locator(".fin-nav-livre input[type=date]").count() === 2, `${L}: período personalizado sem as duas datas`);
  await rolagem("período personalizado");
  const ini = await pag.evaluate(() => diasSoma(hojeISO(), -10)), fim = await pag.evaluate(() => diasSoma(hojeISO(), 10));
  await pag.locator(".fin-nav-livre input[type=date]").first().fill(ini); await pag.waitForTimeout(350);
  await pag.locator(".fin-nav-livre input[type=date]").last().fill(fim); await pag.waitForTimeout(350);
  checa(await pag.evaluate(([a, b]) => finDe === a && finAte === b && finPerTipo() === "livre", [ini, fim]), `${L}: as datas do período personalizado não valeram`);
  if (!mob) await pag.screenshot({ path: join(PRINTS, `pagar-periodo-personalizado-${largura}.png`) });
  await pag.locator(".fin-nav-seta").last().click(); await pag.waitForTimeout(350);
  checa(await pag.evaluate(([a, b]) => finDe === diasSoma(a, 21) && finAte === diasSoma(b, 21), [ini, fim]), `${L}: a seta no personalizado deveria andar os 21 dias do período`);
  await escolhe("Outro mês");
  checa(await pag.locator(".fin-nav-mes").count() === 1 && await rot() === mesDe(hoje), `${L}: "Outro mês" deveria mostrar o campo de mês`);
  await escolhe("Todo o período");
  checa(await rot() === "Todo o período" && await pag.locator(".fin-nav-seta:disabled").count() === 2, `${L}: "Todo o período" deveria travar as setas`);
  checa(await pag.evaluate(() => lancFiltro.grupo) === "CMV", `${L}: o filtro de categoria não sobreviveu às trocas de período`);
  await pag.evaluate(() => ffGrupoSet("")); await pag.waitForTimeout(300);

  /* ---------- 02 pesquisa ---------- */
  const base = await pag.evaluate(() => { const d = cpDados("contasPagar"); const gs = liqAgrupar(d.parc); const g = gs.find((x) => !x.vendas && nfKey(x.itens[0].lanc.nfe)) || gs[0];
    return { total: d.total, linhas: document.querySelectorAll("#cpLista button.icon-btn[onclick*=Toggle]").length, forn: (g.itens[0].lanc.fornecedor || g.nome).split(" ")[0], nf: g.itens[0].lanc.nfe || "", valor: fmtBRL(g.valor).replace(/^R\$\s*/, ""), n: gs.length }; });
  checa(base.linhas >= 5, `${L}: a demo precisa de contas a pagar para a pesquisa (${base.linhas})`);
  const campo = pag.locator("#finBusca_contasPagar");
  checa(await campo.count() === 1, `${L}: sem o campo de pesquisa`);
  await pag.evaluate(() => { document.getElementById("finBusca_contasPagar").__marca = 1; });
  const pesquisa = async (txt) => { await campo.fill(""); await campo.pressSequentially(txt, { delay: 25 }); await pag.waitForTimeout(500);
    return pag.evaluate(() => { const d = cpDados("contasPagar"); const i = document.getElementById("finBusca_contasPagar");
      return { linhas: document.querySelectorAll("#cpLista button.icon-btn[onclick*=Toggle]").length, n: d.n, total: d.total, mesmo: i.__marca === 1, foco: document.activeElement === i, kpi: document.getElementById("cpKpis").innerText, info: document.getElementById("cpInfo").innerText, x: !document.getElementById("finBuscaX_contasPagar").hidden }; }); };
  const semAcento = base.forn.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().slice(0, Math.max(3, base.forn.length - 1));
  let r = await pesquisa(semAcento);
  checa(r.linhas >= 1 && r.linhas < base.linhas && r.linhas === r.n, `${L}: pesquisa por "${semAcento}" deveria reduzir a lista (${r.linhas} de ${base.linhas}, n=${r.n})`);
  checa(r.mesmo && r.foco, `${L}: o campo de pesquisa foi redesenhado ou perdeu o foco ao digitar (mesmo=${r.mesmo}, foco=${r.foco})`);
  checa(/pela pesquisa/i.test(r.kpi) && r.total < base.total, `${L}: os indicadores não acompanharam a pesquisa (${r.kpi.replace(/\s+/g, " ")})`);
  checa(/resultado/.test(r.info) && /Todo o período/.test(r.info) && r.x, `${L}: faltou o aviso de resultados ou o limpar (${r.info})`);
  await rolagem("pesquisa");
  await pag.screenshot({ path: join(PRINTS, `pagar-pesquisa-${largura}.png`) });
  if (base.nf) { r = await pesquisa(String(base.nf).replace(/\D/g, "")); checa(r.linhas >= 1 && r.linhas < base.linhas, `${L}: pesquisa pelo nº da nota ${base.nf} achou ${r.linhas}`); }
  r = await pesquisa(base.valor); checa(r.linhas >= 1 && r.linhas < base.linhas, `${L}: pesquisa pelo valor ${base.valor} achou ${r.linhas}`);
  r = await pesquisa("zzzz nada disso"); checa(r.linhas === 0 && /Nada encontrado/.test(r.info), `${L}: pesquisa sem resultado deveria avisar (${r.info})`);
  await pag.evaluate(() => ffGrupoSet("CMV")); await pag.waitForTimeout(300);
  await pag.locator("#finBuscaX_contasPagar").click(); await pag.waitForTimeout(350);
  const limpo = await pag.evaluate(() => ({ q: finBuscaQ.contasPagar, v: document.getElementById("finBusca_contasPagar").value, grupo: lancFiltro.grupo, tipo: finPerTipo(), x: document.getElementById("finBuscaX_contasPagar").hidden, info: document.getElementById("cpInfo").innerText.trim() }));
  checa(limpo.q === "" && limpo.v === "" && limpo.x && limpo.info === "", `${L}: limpar a pesquisa não limpou (${JSON.stringify(limpo)})`);
  checa(limpo.grupo === "CMV" && limpo.tipo === "tudo", `${L}: limpar a pesquisa mexeu nos outros filtros (${JSON.stringify(limpo)})`);
  await pag.evaluate(() => { ffGrupoSet(""); finPerEscolhe("mes"); }); await pag.waitForTimeout(350);
  checa(await pag.evaluate(() => document.querySelectorAll("#cpLista button.icon-btn[onclick*=Toggle]").length) > 0, `${L}: a lista do mês deveria voltar`);
  await pag.evaluate(() => window.scrollTo(0, 0));
  await pag.screenshot({ path: join(PRINTS, `pagar-periodo-${largura}.png`) });

  /* ---------- 03 aba Notas Pendentes ---------- */
  const LONGA = "Fornecedor pediu para pagar metade agora e metade em trinta dias, conforme combinado por telefone com o gerente na segunda-feira; aguardar o boleto novo por e-mail.";
  await pag.evaluate((t) => { const g = pagtoPendentes()[0]; g.itens[0].obs = t; viewFinanceiro(); }, LONGA);
  await pag.waitForTimeout(350);
  const nPend = await pag.evaluate(() => pagtoPendentes().length);
  checa(nPend >= 2, `${L}: a demo precisa de notas aguardando definição de pagamento`);
  // 18/12/2026: o aviso das notas pendentes saiu do fluxo da tela e foi para a região de avisos (#toastRoot); tools/smoke/avisos.mjs confere o resto
  checa(await pag.locator("#toastRoot .pend-linha").count() === 1 && await pag.locator("#view .pend-linha").count() === 0, `${L}: Contas a Pagar sem o aviso das notas pendentes na região de avisos`);
  checa(await pag.locator('#view button[onclick*="pagtoDefinirModal"]').count() === 0, `${L}: a fila de notas pendentes ainda está no Contas a Pagar`);
  const abas = await pag.locator("#view .pill-filter.tabs button").evaluateAll((bs) => bs.map((b) => [b.dataset.aba, b.textContent.trim()]));
  const iP = abas.findIndex((x) => x[0] === "pend");
  checa(iP > 0 && abas[iP - 1][0] === "lanc" && abas[iP + 1][0] === "pagar", `${L}: a aba Notas Pendentes deveria ficar entre Lançamentos e Contas a Pagar (${abas.map((x) => x[0]).join(",")})`);
  checa(iP > 0 && abas[iP][1] === `Notas Pendentes (${nPend})`, `${L}: rótulo da aba: "${iP > 0 && abas[iP][1]}"`);
  await pag.locator("#toastRoot .pend-linha .av-c").click(); await pag.waitForTimeout(350); await pag.locator("#toastRoot .pend-linha .av-b").click(); await pag.waitForTimeout(450);
  checa(await pag.evaluate(() => finTab) === "pend" && /notas-pendentes/.test(await pag.evaluate(() => location.hash)), `${L}: "Ver notas pendentes" não abriu a aba (${await pag.evaluate(() => finTab + " " + location.hash)})`);
  checa(await pag.locator('#pendCorpo button[onclick*="pagtoDefinirModal"]').count() === nPend, `${L}: a aba deveria listar as ${nPend} notas`);
  const kp = (await pag.locator("#pendKpis .kpi").allInnerTexts()).map((s) => s.replace(/\s+/g, " ").trim());
  const tot = await pag.evaluate(() => fmtBRL(pagtoPendentes().reduce((s, g) => s + g.valor, 0)));
  checa(kp.length === 3 && kp[0].includes(" " + nPend + " ") && kp[1].includes(tot.replace(/\s+/g, " ")), `${L}: quantidade e valor total da aba: ${kp.join(" | ")} (esperado ${nPend} e ${tot})`);
  checa(await pag.locator("#pendCorpo .obs-c").first().isVisible() && !(await pag.locator("#pendCorpo .obs-f").first().isVisible()), `${L}: a observação longa deveria vir recolhida`);
  checa(!(await pag.locator("#pendCorpo").innerText()).includes("boleto novo por e-mail"), `${L}: a observação longa aparece inteira antes do "ver tudo"`);
  await rolagem("notas pendentes");
  await pag.screenshot({ path: join(PRINTS, `notas-pendentes-${largura}.png`) });
  await pag.locator("#pendCorpo .obs-c a").first().click(); await pag.waitForTimeout(150);
  checa((await pag.locator("#pendCorpo").innerText()).includes("boleto novo por e-mail"), `${L}: "ver tudo" não mostrou a observação inteira`);
  await rolagem("observação aberta");
  await pag.locator("#pendCorpo .obs-f a").first().click(); await pag.waitForTimeout(150);
  checa(await pag.locator("#pendCorpo .obs-c").first().isVisible(), `${L}: "recolher" não recolheu`);
  // pesquisa da aba
  const nf = await pag.evaluate(() => pagtoPendentes()[1].itens[0].nfe);
  await pag.locator("#finBusca_pend").pressSequentially(String(nf), { delay: 25 }); await pag.waitForTimeout(500);
  checa(await pag.locator('#pendCorpo button[onclick*="pagtoDefinirModal"]').count() === 1 && await pag.evaluate(() => document.activeElement && document.activeElement.id) === "finBusca_pend", `${L}: a pesquisa da aba Notas Pendentes não filtrou ou perdeu o foco`);
  await pag.locator("#finBuscaX_pend").click(); await pag.waitForTimeout(300);
  checa(await pag.locator('#pendCorpo button[onclick*="pagtoDefinirModal"]').count() === nPend, `${L}: limpar a pesquisa da aba não devolveu a fila`);
  // definir pagamento abre a mesma janela de antes; fechar não muda nada
  await pag.locator('#pendCorpo button[onclick*="pagtoDefinirModal"]').first().click(); await pag.waitForTimeout(500);
  checa(await pag.locator("#modalRoot .modal").count() === 1, `${L}: "Definir pagamento" não abriu a janela`);
  await pag.evaluate(() => lmParcCancelar(-1)); await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => pagtoPendentes().length) === nPend, `${L}: fechar a janela mudou a fila`);

  /* ---------- Lançamentos e Contas a Receber usam o mesmo navegador; o Fluxo segue como era ---------- */
  await pag.evaluate(() => { finTab = "lanc"; lancAba = "feitos"; viewFinanceiro(); }); await pag.waitForTimeout(450);
  checa(await pag.locator(".fin-nav").count() === 1 && await rot() === mesDe(hoje), `${L}: Lançamentos Realizados sem o navegador de período`);
  await pag.locator(".fin-nav-seta").first().click(); await pag.waitForTimeout(400);
  checa(await rot() === mesDe(ant) && await pag.evaluate(() => curYM()) === `${ant.getFullYear()}-${String(ant.getMonth() + 1).padStart(2, "0")}`, `${L}: a seta em Lançamentos não trocou o mês`);
  await rolagem("lançamentos");
  await pag.screenshot({ path: join(PRINTS, `pagar-periodo-lancamentos-${largura}.png`) });
  await pag.evaluate(() => { finPerEscolhe("mes"); finTab = "receber"; viewFinanceiro(); }); await pag.waitForTimeout(400);
  checa(await pag.locator(".fin-nav").count() === 1 && await pag.locator("#finBusca_contasReceber").count() === 1 && await pag.locator(".pend-linha").count() === 0, `${L}: Contas a Receber deveria ter navegador e pesquisa, sem aviso de notas pendentes`);
  await rolagem("contas a receber");
  await pag.evaluate(() => { finTab = "fluxo"; viewFinanceiro(); }); await pag.waitForTimeout(400);
  checa(await pag.locator(".fin-nav").count() === 1 && await pag.locator("#fxPerDd").count() === 1, `${L}: o Fluxo de Caixa deveria usar o mesmo navegador de período, com os atalhos na lista`);

  checa(erros.length === 0, `${L}: erro de JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${L}: chamada ao banco: ${banco.join(" | ")}`);
  await ctx.close();
}

try { await rodar(1280); await rodar(390); } finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("pagar-periodo: ok (1280 e 390 px)");
