// DRE (#489): Recolher tudo / Expandir tudo na lista e na planilha, no Fluxo em planilha (pelo gancho do componente de sanfona), e o
// "Baixar PDF (12 meses)": só na visão por mês e só na planilha (computador); gera de verdade um PDF A4 paisagem, sem imagem (sem logo),
// com o nome do restaurante, 12 meses + Total + % da receita, que acompanha o que está recolhido na tela. 390 px: lista, botões, sem rolagem lateral.
// Precisa de internet (a biblioteca de PDF vem do CDN no clique).
//
//   python3 ../preview_build.py && node dre-pdf.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" };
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
const fmtBR = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const falhas = [];
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
const espera = (pag, ms = 350) => pag.waitForTimeout(ms);

for (const largura of [1280, 390]) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 }, acceptDownloads: true });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock por padrão (restaurante fictício completo)
  await pag.waitForFunction(() => typeof sanfonaGancho === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(2500);
  await pag.waitForFunction(() => { try { return typeof go === "function" && typeof finTab === "string"; } catch (e) { return false; } }, null, { timeout: 30000 });
  const L = `${largura}`;
  const abrirDre = async (modo) => { await pag.evaluate((m) => { localStorage.setItem("flow_dre_modo", m); localStorage.setItem("flow_dre_agr", "mes"); finTab = "dre"; go("financeiro"); }, modo); await espera(pag, 500); };
  const semRolagem = () => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  // ---- DRE em lista (celular e computador): Recolher tudo / Expandir tudo ----
  await abrirDre("lista");
  const bt = (t) => pag.locator(`[data-sanf-acoes="dre-lista"] button`, { hasText: t });
  checa(await bt("Expandir tudo").count() === 1 && await bt("Recolher tudo").count() === 1, `${L}/DRE lista: faltam os botões Expandir/Recolher tudo`);
  await bt("Expandir tudo").click(); await espera(pag);
  const aberta = await pag.locator(".dre-table tr.ind").count();
  const centrosAbertos = await pag.evaluate(() => reguaCentros().filter((c) => dreOpen.has(c.id)).length);
  checa(centrosAbertos === 5 || centrosAbertos >= 4, `${L}/DRE lista: Expandir tudo deveria abrir os centros (abriu ${centrosAbertos})`);
  checa(aberta > 3, `${L}/DRE lista: Expandir tudo sem linhas de detalhe (${aberta})`);
  await bt("Recolher tudo").click(); await espera(pag);
  checa(await pag.locator(".dre-table tr.ind").count() === 0, `${L}/DRE lista: Recolher tudo deixou linhas de detalhe`);
  checa(await pag.locator(".dre-table tr.dre-cat").count() >= 4, `${L}/DRE lista: os centros sumiram ao recolher`);
  checa(await pag.evaluate(() => dreCollapsed.has("__rec__")), `${L}/DRE lista: Recolher tudo não recolheu a Receita bruta`);
  await bt("Expandir tudo").click(); await espera(pag);
  checa(await pag.evaluate(() => !dreCollapsed.has("__rec__")), `${L}/DRE lista: Expandir tudo não abriu a Receita bruta`);
  const sobra = await semRolagem(); checa(sobra <= 1, `${L}/DRE lista: rolagem lateral de ${sobra}px`);
  checa(!(await pag.evaluate(() => Object.keys(localStorage).some((k) => /flow_sanf_dre/.test(k)))), `${L}/DRE lista: o estado não deveria ir para o aparelho nem a base`);
  await pag.screenshot({ path: join(PRINTS, `dre-expandir-${largura}.png`) });

  // ---- Prime cost (#547): CMV + CMO num nível acima dos dois; começa aberto e recolhe pela própria linha ----
  const pcL = await pag.evaluate(() => { const cs = dreCentros(dreDe(drePerAtual())), t = cs.filter((c) => c.id === "cmv" || c.id === "cmo").reduce((s, c) => s + c.total, 0);
    const tr = document.querySelector(".dre-table tr.dre-pc"); if (!tr) return null; const nx = tr.nextElementSibling;
    return { txt: tr.cells[1].textContent.trim(), esp: fmtBRL(-t), prox: nx ? nx.getAttribute("onclick") || "" : "" }; });
  checa(!!pcL, `${L}/DRE lista: sem a linha Prime cost`);
  if (pcL) {
    checa(pcL.txt === pcL.esp, `${L}/DRE lista: Prime cost ${pcL.txt} ≠ CMV + CMO ${pcL.esp}`);
    checa(/'cmv'/.test(pcL.prox), `${L}/DRE lista: o CMV deveria vir logo abaixo do Prime cost (veio ${pcL.prox})`);
    await pag.evaluate(() => { const tr = document.querySelector(".dre-table tr.dre-pc"); document.documentElement.style.scrollBehavior = "auto"; tr.scrollIntoView({ block: "center" }); }); await espera(pag, 250);
    await pag.screenshot({ path: join(PRINTS, `dre-prime-cost-${largura}.png`) });
    await pag.locator(".dre-table tr.dre-pc").click(); await espera(pag);
    checa(await pag.locator(".dre-table tr.dre-cat").count() === 5, `${L}/DRE lista: recolher o Prime cost deveria esconder CMV e CMO`);
    await pag.locator(".dre-table tr.dre-pc").click(); await espera(pag);
    checa(await pag.locator(".dre-table tr.dre-cat").count() === 7, `${L}/DRE lista: abrir o Prime cost deveria mostrar CMV e CMO de novo`);
  }

  if (mob) {
    // celular: planilha não existe (sempre a lista); então também não há o botão do PDF
    await abrirDre("planilha");
    checa(await pag.locator("#drePdfBtn").count() === 0, `${L}: o botão do PDF não deveria aparecer no celular (sem planilha)`);
    checa(await pag.locator(".fxp-tab").count() === 0, `${L}: a planilha não deveria abrir no celular`);
  } else {
    // ---- DRE em planilha ----
    await abrirDre("planilha");
    const pb = (t) => pag.locator(`[data-sanf-acoes="dre-planilha"] button`, { hasText: t });
    const subsVisiveis = () => pag.evaluate(() => [...document.querySelectorAll("#view .fxp-box .fxp-tab tr.fxp-sub")].filter((tr) => getComputedStyle(tr).display !== "none").length);
    const nGrupos = await pag.locator("#view .fxp-box .fxp-tab tr[data-g]").count();
    checa(nGrupos >= 5, `${L}/DRE planilha: poucos grupos recolhíveis (${nGrupos})`);
    await pb("Recolher tudo").click(); await espera(pag, 200);
    checa(await subsVisiveis() === 0, `${L}/DRE planilha: Recolher tudo deixou subcategorias à mostra`);
    checa(await pag.locator("#view .fxp-box button.fx-tg[aria-expanded=true]").count() === 0, `${L}/DRE planilha: seta ainda aberta depois de recolher tudo`);
    const pdfFechado = await pag.evaluate(() => drePdfModelo(drePerAtual()).linhas.length);
    await pb("Expandir tudo").click(); await espera(pag, 200);
    const vis = await subsVisiveis(); checa(vis > 5, `${L}/DRE planilha: Expandir tudo sem subcategorias à mostra (${vis})`);
    checa(await pag.locator("#view .fxp-box button.fx-tg[aria-expanded=false]").count() === 0, `${L}/DRE planilha: seta fechada depois de expandir tudo`);
    // o PDF acompanha a tela: aberto tem mais linhas que fechado
    const m = await pag.evaluate(() => { const x = drePdfModelo(drePerAtual()); return { n: x.linhas.length, cols: x.colunas.map((c) => c.cab), de: x.de, ate: x.ate, per: drePerAtual().ym, ult: x.linhas[x.linhas.length - 1].cels }; });
    checa(m.n > pdfFechado, `${L}/PDF: aberto (${m.n}) deveria ter mais linhas que recolhido (${pdfFechado})`);
    checa(m.cols.length === 15 && m.cols[13] === "Total" && /receita/.test(m.cols[14]), `${L}/PDF: colunas esperadas (12 meses + Total + % receita), veio ${m.cols.join("|")}`);
    checa(m.ate === m.per, `${L}/PDF: deveria terminar no mês escolhido (${m.per}), terminou em ${m.ate}`);
    // Total e % conferem com dreDe dos 12 meses
    const conf = await pag.evaluate(() => { const per = drePerAtual(); let p = per, soma = 0; for (let i = 0; i < 12; i++) { soma += dreDe(p).recTot; p = agrAnterior(p); } const x = drePdfModelo(per); const rec = x.linhas.find((l) => l.cels[0] === "Receita bruta"); return { soma: +soma.toFixed(2), cel: rec.cels[13], pct: rec.cels[14] }; });
    checa(conf.cel === fmtBR(conf.soma), `${L}/PDF: Total da receita ${conf.cel} ≠ soma dos 12 meses ${fmtBR(conf.soma)}`);
    checa(conf.pct === "100,0%", `${L}/PDF: receita deveria ser 100,0% da receita (veio ${conf.pct})`);
    // botão só na visão por mês
    checa(await pag.locator("#drePdfBtn").count() === 1, `${L}/DRE planilha: sem o botão Baixar PDF (12 meses) na visão por mês`);
    // os três botões na mesma altura (#547: o PDF ficava mais baixo que Recolher/Expandir tudo)
    const alt = await pag.evaluate(() => [...document.querySelectorAll(".dre-acoes button")].map((b) => Math.round(b.getBoundingClientRect().top)));
    checa(alt.length === 3 && new Set(alt).size === 1, `${L}/DRE planilha: botões desnivelados (topos ${alt.join(", ")})`);
    // Prime cost na planilha: CMV e CMO ficam dentro dele (recolher o Prime cost esconde os dois)
    const pcP = await pag.evaluate(() => { const st = (s) => { const tr = document.querySelector(`#view .fxp-box tr${s}`); return tr ? getComputedStyle(tr).display !== "none" : null; };
      const b = document.querySelector('#view .fxp-box button.fx-tg[data-k="dre|pc"]'); const antes = [st('[data-g="dre|c|cmv"]'), st('[data-g="dre|c|cmo"]')]; b.click();
      const fechado = [st('[data-g="dre|c|cmv"]'), st('[data-g="dre|c|cmo"]'), st('[data-g="dre|c|fixas"]')]; b.click(); return { antes, fechado }; });
    checa(pcP.antes.every((x) => x === true), `${L}/DRE planilha: CMV e CMO deveriam aparecer com o Prime cost aberto (${pcP.antes})`);
    checa(pcP.fechado[0] === false && pcP.fechado[1] === false && pcP.fechado[2] === true, `${L}/DRE planilha: recolher o Prime cost deveria esconder só CMV e CMO (${pcP.fechado})`);
    await pag.locator('.dre-agr button[data-dreagr="tri"]').click(); await espera(pag);
    checa(await pag.locator("#drePdfBtn").count() === 0, `${L}/DRE planilha: o botão do PDF deveria sumir fora da visão por mês`);
    await pag.locator('.dre-agr button[data-dreagr="mes"]').click(); await espera(pag);
    // baixar o PDF de verdade
    const [dl] = await Promise.all([pag.waitForEvent("download", { timeout: 60000 }), pag.locator("#drePdfBtn").click()]);
    const arq = join(PRINTS, "dre-12-meses.pdf"); await dl.saveAs(arq);
    const bin = (await readFile(arq)).toString("latin1");
    checa(bin.startsWith("%PDF"), `${L}/PDF: o arquivo não é um PDF`);
    checa(/dre-12-meses-\d{4}-\d{2}\.pdf$/i.test(dl.suggestedFilename()), `${L}/PDF: nome do arquivo estranho (${dl.suggestedFilename()})`);
    const mb = bin.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
    checa(mb && +mb[1] > +mb[2] && Math.abs(+mb[1] - 841.89) < 1, `${L}/PDF: deveria ser A4 paisagem (MediaBox ${mb && mb[1]}x${mb && mb[2]})`);
    checa(!/\/Subtype\s*\/Image/.test(bin), `${L}/PDF: tem imagem (logo) — a folha leva só o nome do restaurante (#485)`);
    const nomeRest = await pag.evaluate(() => footNome() || "Restaurante");
    checa(bin.includes(nomeRest.slice(0, 12)), `${L}/PDF: sem o nome do restaurante no topo`);
    checa(/Total/.test(bin) && /receita/.test(bin), `${L}/PDF: faltam os cabeçalhos Total e % receita`);
    const pags = (bin.match(/\/Type\s*\/Page[^s]/g) || []).length;
    checa(pags >= 1, `${L}/PDF: sem página`);
    // PDF com várias páginas: número da página no topo (sem rodapé) e cabeçalho repetido
    const multi = await pag.evaluate(async () => { const x = drePdfModelo(drePerAtual()); const lin = []; for (let i = 0; i < 4; i++) x.linhas.forEach((l) => lin.push(l)); return relatorioPDF({ arquivo: "teste.pdf", titulo: "teste", colunas: x.colunas, linhas: lin, fonte: 8 }); });
    checa(multi.fonte >= 7 && multi.fonte <= 8, `${L}/PDF: letra de ${multi.fonte} pt (esperado 8 pt, no mínimo 7 para caber os números)`);
    checa(multi.paginas > 1, `${L}/PDF: relatório longo deveria ter várias páginas (${multi.paginas})`);
    await pag.screenshot({ path: join(PRINTS, `dre-pdf-${largura}.png`) });
    // folha impressa (emulateMedia print) da tela: os botões de expandir não saem no papel
    await pag.emulateMedia({ media: "print" });
    checa(await pag.evaluate(() => [...document.querySelectorAll("[data-sanf-acoes]")].every((e) => getComputedStyle(e).display === "none")), `${L}/impressão: botões Expandir/Recolher saíram na folha`);
    await pag.emulateMedia({ media: "screen" });

    // ---- Fluxo de caixa em planilha ----
    await pag.evaluate(() => { localStorage.setItem("flow_fluxo_modo", "planilha"); finTab = "fluxo"; go("financeiro"); }); await espera(pag, 500);
    await pag.evaluate(() => { const h = hojeISO(); finDe = diasSoma(h, -150); finAte = diasSoma(h, 95); viewFinanceiro(); }); await espera(pag, 500);
    const fb = (t) => pag.locator(`[data-sanf-acoes="fluxo-planilha"] button`, { hasText: t });
    checa(await fb("Expandir tudo").count() === 1, `${L}/Fluxo planilha: faltam os botões`);
    await fb("Expandir tudo").click(); await espera(pag, 200);
    checa(await pag.locator("#view .fxp-box button.fx-tg[aria-expanded=false]").count() === 0, `${L}/Fluxo planilha: Expandir tudo deixou grupo fechado`);
    checa(await pag.locator("#view .fxp-box tr.fxp-sub.on").count() > 0, `${L}/Fluxo planilha: Expandir tudo sem subcategorias abertas`);
    await fb("Recolher tudo").click(); await espera(pag, 200);
    checa(await pag.locator("#view .fxp-box tr.fxp-sub.on").count() === 0, `${L}/Fluxo planilha: Recolher tudo deixou subcategoria aberta`);
  }
  checa(erros.length === 0, `${L}: erro de JS: ${erros.slice(0, 2).join(" | ")}`);
  checa(banco.length === 0, `${L}: chamou o banco: ${banco[0]}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("dre-pdf: ok");
