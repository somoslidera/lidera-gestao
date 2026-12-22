// DRE (#488, decisão 0002): alternador de análise (nenhuma · A.H. · A.V. · Meta) e coluna de diferença para a meta da categoria,
// contra o restaurante fictício do preview (_site/, sem banco). Só exibição: nada é gravado.
//  - 1280 px, Planilha: o alternador tem as 4 opções; cada uma acrescenta uma subcoluna por período (A.H., A.V. = % da receita do período,
//    Meta = diferença para a régua PLL em p.p. e reais); desligado, nenhuma coluna a mais;
//  - 1280 px, Lista: 3 opções (sem A.V.: a coluna "% da receita" já é a A.V.); Meta acrescenta a coluna "Dif. meta";
//  - 390 px: Lista com 3 opções, Meta cabe sem rolagem lateral; planilha não existe;
//  - Meta: centros = realizado − teto (p.p. da receita e reais), cor de dreCentroStatus; lucro contra a meta de lucro; receita bruta contra a
//    Meta de Referência no mês; subcategorias "—"; os números da tela batem com o cálculo feito aqui no Node a partir do dreDe;
//  - a escolha fica no aparelho (sobrevive a recarregar); o Gráfico não tem alternador; o Fluxo de caixa segue com o botão A.H. de sempre;
//  - Expandir/Recolher (#489) continua funcionando com a análise ligada.
//
//   python3 ../preview_build.py && node dre-analise.mjs
import { chromium } from "playwright";
import { fixarRelogio } from "./_relogio.mjs";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };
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
const checa = (c, m) => { if (!c) falhas.push(m); };
const semRolagem = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const espera = (pag, ms = 300) => pag.waitForTimeout(ms);
const perto = (x, y, tol = 0.011) => Math.abs(x - y) <= tol;

async function abrirDre(pag) { await pag.evaluate(() => { finTab = "dre"; go("financeiro"); }); await espera(pag, 400); }
const escolhe = async (pag, an) => { await pag.locator(`.dre-an button[data-dre-an="${an}"]`).click(); await espera(pag, 350); };
const opcoes = (pag) => pag.locator(".dre-an button").evaluateAll((bs) => bs.map((b) => b.getAttribute("data-dre-an")));
const ativa = (pag) => pag.locator(".dre-an button.on").getAttribute("data-dre-an");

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
  const L = String(largura);

  // ---------- Lista ----------
  await abrirDre(pag);
  checa(JSON.stringify(await opcoes(pag)) === JSON.stringify(["nenhuma", "ah", "meta"]), `${L}/lista: o alternador deveria ter nenhuma · A.H. · Meta, tem ${JSON.stringify(await opcoes(pag))}`);
  checa(await ativa(pag) === "nenhuma", `${L}/lista: sem escolha deveria abrir em "nenhuma"`);
  checa(await pag.locator("#view .dre-meta, #view .ah, #view .dre-meta-c").count() === 0, `${L}/lista: nenhuma análise aparecendo sem escolher`);
  const colsOff = await pag.evaluate(() => document.querySelector(".dre-table tr.total").children.length);
  checa(colsOff === (mob ? 3 : 4), `${L}/lista: sem análise a tabela deveria ter ${mob ? 3 : 4} colunas e tem ${colsOff}`);
  checa(await pag.locator(".dre-table td.num", { hasText: "100%" }).count() >= 1, `${L}/lista: a coluna "% receita" (A.V. da lista) tem de continuar`);

  // Meta na lista
  await escolhe(pag, "meta");
  checa(await ativa(pag) === "meta", `${L}/lista: Meta não ficou ativa`);
  const colsMeta = await pag.evaluate(() => document.querySelector(".dre-table tr.total").children.length);
  checa(colsMeta === colsOff + 1, `${L}/lista: Meta deveria acrescentar uma coluna (${colsOff}→${colsMeta})`);
  await pag.evaluate(() => { dreCentros(dreDe(drePerAtual())).forEach((c) => dreOpen.add(c.id)); viewDRE(); }); await espera(pag);
  const lista = await pag.evaluate(() => {
    const per = drePerAtual(), d = dreDe(per), rec = d.recTot;
    const m = (tr) => { const e = tr.querySelector(".dre-meta"); return e ? { pp: +e.getAttribute("data-meta"), rs: +e.getAttribute("data-meta-rs"), cor: getComputedStyle(e).color, t: e.textContent.trim() } : null; };
    const nd = (tr) => !!tr.querySelector(".dre-meta-nd") && /—/.test(tr.querySelector(".dre-meta-c").textContent);
    const linhas = [...document.querySelectorAll(".dre-table tbody tr")];
    const cats = linhas.filter((tr) => tr.classList.contains("dre-cat")).map((tr) => ({ id: (tr.getAttribute("onclick").match(/'(\w+)'/) || [])[1], m: m(tr) }));
    const esp = {}; dreCentros(d).forEach((c) => { const p = rec ? c.total / rec * 100 : 0; esp[c.id] = { pp: p - c.max, rs: c.total - c.max * rec / 100, cor: dreCentroStatus(c, p, true).cor }; });
    const lucro = linhas.find((tr) => tr.classList.contains("total"));
    const subs = linhas.filter((tr) => tr.classList.contains("ind") && tr.querySelector(".dre-meta-c"));
    const grp = linhas.find((tr) => tr.classList.contains("grp"));
    const mRef = metaMesCru(per.ym);
    const corDe = (cor) => { const t = document.createElement("i"); t.style.color = cor; document.body.appendChild(t); const r = getComputedStyle(t).color; t.remove(); return r; };
    return { cats, esp, lucro: m(lucro), espLucro: rec ? { pp: d.resultado / rec * 100 - reguaLucro(), rs: d.resultado - reguaLucro() * rec / 100 } : null,
      subsTodasNd: subs.length > 0 && subs.every(nd), nSubs: subs.length, receita: m(grp), metaRef: mRef && +mRef.realista > 0 ? +mRef.realista : 0, rec,
      cores: Object.fromEntries(Object.entries(esp).map(([k, v]) => [k, corDe(v.cor)])), corVerde: corDe("var(--green)"), corVerm: corDe("var(--red)"),
      cab: [...document.querySelectorAll(".dre-table tr:first-child td")].map((t) => t.textContent.trim()) };
  });
  checa(lista.cab.includes("Dif. meta"), `${L}/lista: o cabeçalho "Dif. meta" não apareceu (${JSON.stringify(lista.cab)})`);
  checa(lista.cats.length === 7, `${L}/lista: esperava 7 centros, achei ${lista.cats.length}`);
  for (const c of lista.cats) {
    const e = lista.esp[c.id];
    if (!c.m) { checa(false, `${L}/lista ${c.id}: sem diferença para a meta`); continue; }
    checa(perto(c.m.pp, e.pp, 0.0001) && perto(c.m.rs, e.rs), `${L}/lista ${c.id}: diferença ${c.m.pp}/${c.m.rs} ≠ ${e.pp}/${e.rs}`);
    checa(c.m.cor === lista.cores[c.id], `${L}/lista ${c.id}: cor ${c.m.cor} ≠ ${lista.cores[c.id]} (dreCentroStatus)`);
    checa(/p\.p\./.test(c.m.t) && /R\$/.test(c.m.t), `${L}/lista ${c.id}: texto sem p.p. e reais: ${c.m.t}`);
  }
  checa(lista.nSubs > 3 && lista.subsTodasNd, `${L}/lista: subcategorias deveriam mostrar "—" (${lista.nSubs} linhas)`);
  checa(lista.lucro && lista.espLucro && perto(lista.lucro.pp, lista.espLucro.pp, 0.0001) && perto(lista.lucro.rs, lista.espLucro.rs), `${L}/lista: lucro ${JSON.stringify(lista.lucro)} ≠ ${JSON.stringify(lista.espLucro)}`);
  checa(lista.lucro && lista.lucro.cor === (lista.espLucro.pp >= 0 ? lista.corVerde : lista.corVerm), `${L}/lista: cor do lucro errada`);
  if (lista.metaRef > 0) checa(lista.receita && perto(lista.receita.rs, lista.rec - lista.metaRef) && perto(lista.receita.pp, (lista.rec - lista.metaRef) / lista.metaRef * 100, 0.0001), `${L}/lista: receita bruta contra a Meta de Referência: ${JSON.stringify(lista.receita)}`);
  else checa(!lista.receita, `${L}/lista: mês sem Meta de Referência deveria mostrar "—" na receita`);
  checa(await semRolagem(pag) <= 1, `${L}/lista com Meta: rolagem lateral de ${await semRolagem(pag)}px`);
  // A coluna cabe na tela (nada cortado à direita)
  const corte = await pag.evaluate(() => { const t = document.querySelector(".dre-table"), r = t.getBoundingClientRect(); const c = t.closest(".card").getBoundingClientRect(); return { dir: r.right, cartao: c.right, larg: innerWidth }; });
  checa(corte.dir <= corte.larg + 1 && corte.dir <= corte.cartao + 1, `${L}/lista com Meta: a tabela estoura ${JSON.stringify(corte)}`);
  await pag.screenshot({ path: join(PRINTS, `dre-analise-lista-meta-${largura}.png`), fullPage: true });

  // Expandir/Recolher (#489) com a Meta ligada
  await pag.getByRole("button", { name: "Recolher tudo" }).click(); await espera(pag);
  checa(await pag.locator(".dre-table tr.ind").count() === 0, `${L}/lista com Meta: Recolher tudo deixou linhas de detalhe`);
  await pag.getByRole("button", { name: "Expandir tudo" }).click(); await espera(pag);
  checa(await pag.locator(".dre-table tr.ind").count() > 0 && await pag.locator(".dre-table .dre-meta").count() >= 7, `${L}/lista com Meta: Expandir tudo não reabriu as linhas`);

  // A.H. na lista segue como antes e desliga ao tocar de novo
  await escolhe(pag, "ah");
  checa(await ativa(pag) === "ah" && await pag.locator(".dre-table .ah").count() >= 3 && await pag.locator(".dre-table .dre-meta").count() === 0, `${L}/lista: A.H. não ligou só ela`);
  await escolhe(pag, "ah");
  checa(await ativa(pag) === "nenhuma" && await pag.locator(".dre-table .ah").count() === 0, `${L}/lista: tocar de novo na A.H. deveria desligar`);

  // escolha fica no aparelho
  await escolhe(pag, "meta");
  await pag.reload({ waitUntil: "load" }); await pag.waitForTimeout(2500);
  await abrirDre(pag);
  checa(await ativa(pag) === "meta" && await pag.locator(".dre-table .dre-meta").count() >= 7, `${L}: a escolha Meta não ficou no aparelho`);
  checa(await pag.evaluate(() => localStorage.getItem("flow_dre_analise")) === "meta", `${L}: chave flow_dre_analise não gravada`);

  // impressão segue a tela
  const pr = await pag.evaluate(() => { window.print = () => {}; imprimirTela(); const pa = document.getElementById("printArea"); return { meta: pa.querySelectorAll(".dre-meta").length, bot: pa.querySelectorAll("button").length, txt: /diferença para a meta/.test(pa.textContent) }; });
  checa(pr.meta >= 7 && pr.bot === 0 && pr.txt, `${L}: a impressão da lista deveria levar a Meta: ${JSON.stringify(pr)}`);
  await pag.waitForTimeout(2700);
  await escolhe(pag, "nenhuma");

  // Gráfico: sem alternador
  await pag.evaluate(() => grafSetVista("dre", "grafico")); await espera(pag, 500);
  checa(await pag.locator(".dre-an").count() === 0, `${L}/gráfico: não deveria ter alternador de análise`);
  await pag.evaluate(() => grafSetVista("dre", "tabela")); await espera(pag, 500);

  // Fluxo de caixa: segue com o botão A.H. e sem o alternador da DRE
  await pag.evaluate(() => { finTab = "fluxo"; go("financeiro"); }); await espera(pag, 500);
  await pag.locator('.fx-visao button[data-fxv="mes"]').click(); await espera(pag);
  checa(await pag.locator("[data-ah-btn]").count() === 1 && await pag.locator(".dre-an").count() === 0, `${L}/Fluxo: deveria seguir só com o botão A.H.`);

  // ---------- Planilha (computador) ----------
  if (!mob) {
    await abrirDre(pag);
    await pag.locator('.dre-modo button[data-drem="planilha"]').click(); await espera(pag);
    checa(JSON.stringify(await opcoes(pag)) === JSON.stringify(["nenhuma", "ah", "av", "meta"]), `${L}/planilha: o alternador deveria ter as 4 opções, tem ${JSON.stringify(await opcoes(pag))}`);
    checa(await ativa(pag) === "nenhuma", `${L}/planilha: deveria abrir em nenhuma`);
    const nCols0 = await pag.locator("table.fxp-tab thead th").count();
    checa(await pag.locator("th.fxp-ah").count() === 0, `${L}/planilha: coluna extra sem escolher`);
    const lerCols = (pag) => pag.evaluate(() => ({ ks: [...document.querySelectorAll("#view .fxp-box thead th[data-fxp-col]")].map((t) => t.getAttribute("data-fxp-col")), n: document.querySelectorAll("#view .fxp-box thead th.fxp-ah").length }));
    const base = await lerCols(pag);

    // A.V.
    await escolhe(pag, "av");
    const av = await pag.evaluate(() => {
      const per = drePerAtual(), D = drePlanilhaDados(per, DRE_COLS[per.agr], true);
      const out = [];
      D.L.forEach((ln) => { if (ln.semAh) return; D.D.forEach((x) => { const k = x.p.k; const cel = document.querySelectorAll("#view .fxp-box tbody tr")[D.L.indexOf(ln)].querySelector(`td[data-fxp-avc="${k}"]`); const el = cel ? cel.querySelector(".av") : null;
        out.push({ l: ln.l, k, raw: el ? el.getAttribute("data-av") : "sem célula", esp: avPct((ln.a || ln.v)[k], D.L[0].v[k]) }); }); });
      return out;
    });
    checa(av.length > 20, `${L}/planilha A.V.: poucas células (${av.length})`);
    const ruins = av.filter((c) => c.raw === "sem célula" || (c.esp == null ? c.raw !== "" : !perto(parseFloat(c.raw), c.esp, 0.0001)));
    checa(ruins.length === 0, `${L}/planilha A.V.: ${ruins.length} células fora do esperado, ex.: ${JSON.stringify(ruins[0])}`);
    const recAv = await pag.evaluate(() => [...document.querySelectorAll('#view .fxp-box tr[data-fxp-l="rec"] td[data-fxp-avc] .av')].map((e) => e.getAttribute("data-av")));
    checa(recAv.length > 0 && recAv.every((v) => v === "" || perto(parseFloat(v), 100, 0.0001)), `${L}/planilha A.V.: a Receita bruta deveria ser 100% de si mesma (${recAv})`);
    const col = await lerCols(pag);
    checa(col.n === col.ks.length && col.ks.length === base.ks.length, `${L}/planilha A.V.: uma subcoluna por período (${col.n} para ${col.ks.length})`);
    checa(await pag.locator("table.fxp-tab[data-fxp-an='av']").count() >= 1 && await pag.locator("#view .fxp-box .dre-meta").count() === 0, `${L}/planilha A.V.: só a A.V. deveria aparecer`);
    checa(await semRolagem(pag) <= 1, `${L}/planilha A.V.: rolagem lateral na página`);
    await pag.screenshot({ path: join(PRINTS, `dre-analise-planilha-av-${largura}.png`) });

    // Meta
    await escolhe(pag, "meta");
    const meta = await pag.evaluate(() => {
      const per = drePerAtual(), D = drePlanilhaDados(per, DRE_COLS[per.agr], true);
      const lin = (ln, k) => document.querySelectorAll("#view .fxp-box tbody tr")[D.L.indexOf(ln)].querySelector(`td[data-fxp-metac="${k}"]`);
      const out = [];
      D.L.forEach((ln) => { if (ln.semAh) return; D.D.forEach((x) => { const k = x.p.k; const cel = lin(ln, k); const el = cel ? cel.querySelector(".dre-meta") : null;
        out.push({ l: ln.l, k, tem: !!cel, raw: el ? +el.getAttribute("data-meta") : null, rs: el ? +el.getAttribute("data-meta-rs") : null, esp: ln.meta ? ln.meta[k] : undefined, nd: cel ? /—/.test(cel.textContent) : false }); }); });
      return out;
    });
    checa(meta.every((c) => c.tem), `${L}/planilha Meta: linha sem célula de diferença`);
    const cen = meta.filter((c) => c.l === "cen"), subs = meta.filter((c) => c.l === "rec-s" || c.l === "cen-s"), luc = meta.filter((c) => c.l === "lucro"), rec = meta.filter((c) => c.l === "rec");
    checa(cen.length >= 7 && cen.every((c) => c.esp == null ? c.raw == null && c.nd : c.raw != null && perto(c.raw, c.esp.pp, 0.0001) && perto(c.rs, c.esp.rs)), `${L}/planilha Meta: centros fora do esperado: ${JSON.stringify(cen.find((c) => c.esp != null && (c.raw == null || !perto(c.raw, c.esp.pp, 0.0001))))}`);
    checa(cen.some((c) => c.raw != null), `${L}/planilha Meta: nenhum centro com diferença`);
    checa(subs.length > 5 && subs.every((c) => c.raw == null && c.nd), `${L}/planilha Meta: subcategorias deveriam ser "—" (${subs.length})`);
    checa(luc.length > 0 && luc.every((c) => c.esp == null ? c.raw == null : perto(c.raw, c.esp.pp, 0.0001) && perto(c.rs, c.esp.rs)), `${L}/planilha Meta: lucro fora do esperado`);
    checa(rec.length > 0 && rec.every((c) => c.esp == null ? c.raw == null : perto(c.raw, c.esp.pp, 0.0001)), `${L}/planilha Meta: receita bruta fora do esperado`);
    checa(await pag.locator("#view .fxp-box .av, #view .fxp-box td.fxp-ah .ah[data-ah]").count() === 0, `${L}/planilha Meta: só a Meta deveria aparecer`);
    checa(await semRolagem(pag) <= 1, `${L}/planilha Meta: rolagem lateral na página`);
    await pag.screenshot({ path: join(PRINTS, `dre-analise-planilha-meta-${largura}.png`) });

    // Receita bruta contra a Meta de Referência só no mês: em Trimestre vira "—"
    await pag.locator('.dre-agr button[data-dreagr="tri"]').click(); await espera(pag, 400);
    const recTri = await pag.evaluate(() => [...document.querySelectorAll('#view .fxp-box tr[data-fxp-l="rec"] td[data-fxp-metac]')].map((c) => /—/.test(c.textContent)));
    checa(recTri.length > 0 && recTri.every(Boolean), `${L}/planilha trimestre: a receita bruta fora do mês deveria ser "—"`);
    await pag.locator('.dre-agr button[data-dreagr="mes"]').click(); await espera(pag, 400);

    // A.H. na planilha
    await escolhe(pag, "ah");
    checa(await pag.locator("table.fxp-tab[data-fxp-ah='1'] th.fxp-ah").count() >= 1 && await pag.locator("#view .fxp-box .dre-meta").count() === 0, `${L}/planilha A.H.: não ligou só ela`);

    // Expandir/Recolher (#489) com análise ligada
    await escolhe(pag, "meta");
    await pag.getByRole("button", { name: "Recolher tudo" }).first().click(); await espera(pag);
    const rec1 = await pag.locator("#view .fxp-box tr.fxp-sub:visible").count();
    await pag.getByRole("button", { name: "Expandir tudo" }).first().click(); await espera(pag);
    const rec2 = await pag.locator("#view .fxp-box tr.fxp-sub:visible").count();
    checa(rec2 > rec1, `${L}/planilha: Expandir/Recolher parou de funcionar com a Meta (${rec1}→${rec2})`);

    // PDF dos 12 meses não leva análise (só os dados)
    checa(await pag.locator("#drePdfBtn").count() === 1, `${L}/planilha: o botão do PDF (12 meses) sumiu`);
    const pdf = await pag.evaluate(() => { const m = drePdfModelo(drePerAtual()); return { cols: m.colunas.length, cab: m.colunas.map((c) => c.cab).join("|") }; });
    checa(pdf.cols === 15 && !/meta|A\.H|A\.V/i.test(pdf.cab), `${L}/planilha: o modelo do PDF mudou (${JSON.stringify(pdf)})`);

    // persiste: planilha + meta
    await pag.reload({ waitUntil: "load" }); await pag.waitForTimeout(2500);
    await abrirDre(pag);
    checa(await ativa(pag) === "meta" && await pag.locator("#view .fxp-box .dre-meta").count() > 0, `${L}/planilha: a escolha Meta não ficou no aparelho`);

    // A.V. escolhida na planilha, ao voltar para a Lista: sem A.V., fica "nenhuma"
    await escolhe(pag, "av");
    await pag.locator('.dre-modo button[data-drem="lista"]').click(); await espera(pag);
    checa(JSON.stringify(await opcoes(pag)) === JSON.stringify(["nenhuma", "ah", "meta"]) && await ativa(pag) === "nenhuma" && await pag.locator("#view .av").count() === 0, `${L}: A.V. na lista deveria cair em "nenhuma"`);
  }

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${L}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("dre-analise: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`dre-analise: ok (prints em ${PRINTS})`);
