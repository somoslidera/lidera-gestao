// Teste da coluna de análise horizontal, A.H. % (#316), no DRE e no Fluxo de Caixa, contra o restaurante fictício do preview
// (_site/, sem banco). A A.H. é só exibição: nada é gravado.
//  - desligada (padrão): nenhuma coluna A.H., as tabelas ficam como antes;
//  - o botão A.H. liga; a escolha fica no aparelho (sobrevive a recarregar) e desliga de novo;
//  - DRE: ligada, cada linha tem a coluna, e a receita, os centros e o lucro batem com (atual − anterior) / |anterior| do mês anterior;
//    despesa subindo é vermelho, receita subindo é verde; mês anterior sem lançamento ou linha ausente nele mostra "—";
//  - Fluxo (Semana, Mês, e Planilha no computador): cada período contra o anterior da mesma visão, o 1º e o anterior zerado
//    mostram "—" (nunca infinito nem 0%), cor pelo sentido da linha; na lista por Dia o botão não aparece;
//  - a impressão da planilha leva a A.H. quando a tela está com ela (blocos de até 5 períodos);
//  - 390 px: sem rolagem lateral na página.
// Sem erro de JS e sem chamada ao banco.
//
//   python3 ../preview_build.py && node ah-coluna.mjs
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
function checa(cond, msg) { if (!cond) falhas.push(msg); }
const perto = (a, b) => Math.abs(a - b) < 0.006;
const semRolagem = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const espera = (pag, ms = 300) => pag.waitForTimeout(ms);

// lê todas as células .ah de uma lista de elementos: texto, valor cru e cor
const lerAh = (el) => [...el.querySelectorAll(".ah")].map((a) => ({ t: a.textContent.trim(), raw: a.getAttribute("data-ah"), cor: getComputedStyle(a).color, fs: parseFloat(getComputedStyle(a).fontSize), tab: getComputedStyle(a).fontVariantNumeric, fam: getComputedStyle(a).fontFamily }));
// texto coerente com o valor cru: "—" sem valor; senão sinal + número com 1 casa + %
function textoOk(a) {
  if (a.raw === "") return a.t === "—";
  const v = parseFloat(a.raw); if (!isFinite(v)) return false;
  const s = Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const sinal = s === "0,0" ? "" : (v > 0 ? "+" : "−");
  return a.t === `${sinal}${s}%`;
}

async function abrirDre(pag, ym) {
  await pag.evaluate((y) => { finTab = "dre"; lancYM = y; go("financeiro"); }, ym);
  await espera(pag, 400);
  await pag.evaluate((y) => { lancYM = y; viewFinanceiro(); }, ym);
  await espera(pag, 400);
}
async function abrirFluxo(pag) {
  await pag.evaluate(() => { finTab = "fluxo"; go("financeiro"); });
  await espera(pag);
  await pag.evaluate(() => { const h = hojeISO(); finDe = diasSoma(h, -150); finAte = diasSoma(h, 95); viewFinanceiro(); });
  await espera(pag);
}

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

  // ---------- DRE ----------
  const metas = await pag.evaluate(() => {
    const ms = [...new Set((DB.lancamentos || []).map((l) => (l.data || "").slice(0, 7)).filter(Boolean))].sort();
    return { ms, ant: ms.length > 1 ? ms[ms.length - 2] : null, ult: ms[ms.length - 1], velho: ms[0] };
  });
  checa(metas.ms.length >= 2, `${largura}: o demo precisa de pelo menos 2 meses (tem ${metas.ms.length})`);
  const ymDre = metas.ult;
  await abrirDre(pag, ymDre);
  checa(await pag.locator(".ah-tog button[data-ah-btn]").count() === 1, `${largura}/DRE: sem o botão A.H.`);
  checa(await pag.locator(".dre-table .ah").count() === 0 && await pag.locator(".dre-table td.ah-c").count() === 0, `${largura}/DRE: A.H. aparecendo sem ligar`);
  const colsOff = await pag.evaluate(() => document.querySelector(".dre-table tr.total").children.length);
  checa(colsOff === (mob ? 3 : 4), `${largura}/DRE: desligado a tabela deveria ter ${mob ? 3 : 4} colunas e tem ${colsOff}`);

  await pag.locator("[data-ah-btn]").click(); await espera(pag);
  checa(await pag.locator("[data-ah-btn].on").count() === 1, `${largura}/DRE: o botão não ficou ligado`);
  const colsOn = await pag.evaluate(() => document.querySelector(".dre-table tr.total").children.length);
  checa(colsOn === colsOff + 1, `${largura}/DRE: ligado deveria ter uma coluna a mais (${colsOff}→${colsOn})`);
  // abre os centros para cobrir as subcategorias
  await pag.evaluate(() => { dreCentros(dreLanc(curYM())).forEach((c) => dreOpen.add(c.id)); viewDRE(); });
  await espera(pag);
  const dre = await pag.evaluate(() => {
    const ym = curYM(), prev = ymMinus1(ym), d = dreLanc(ym), p = dreLanc(prev);
    const f = (a, b) => (b == null || !isFinite(b) || Math.abs(b) < 0.005) ? null : (a - b) / Math.abs(b) * 100;
    const cp = {}; dreCentros(p).forEach((c) => (cp[c.id] = c.total));
    const esperado = { rec: f(d.recTot, p.recTot), lucro: f(d.resultado, p.resultado), centros: {} };
    dreCentros(d).forEach((c) => (esperado.centros[c.id] = f(c.total, cp[c.id])));
    const val = (tr) => { const a = tr.querySelector(".ah"); return a ? a.getAttribute("data-ah") : undefined; };
    const linhas = [...document.querySelectorAll(".dre-table tbody tr")];
    const grp = linhas.find((tr) => tr.classList.contains("grp"));
    const tot = document.querySelector(".dre-table tr.total");
    const cats = linhas.filter((tr) => tr.classList.contains("dre-cat")).map((tr) => ({ id: (tr.getAttribute("onclick").match(/'(\w+)'/) || [])[1], v: val(tr) }));
    return { esperado, rec: val(grp), lucro: val(tot), cats, ahs: [...document.querySelectorAll(".dre-table .ah")].length, prevTem: lancMes(prev).length };
  });
  const confere = (raw, esp, rot) => {
    if (esp == null) checa(raw === "", `${largura}/DRE ${rot}: deveria ser "—" e veio ${raw}`);
    else checa(raw !== "" && raw != null && perto(parseFloat(raw), esp), `${largura}/DRE ${rot}: A.H. ${raw} ≠ ${esp}`);
  };
  checa(dre.prevTem > 0, `${largura}/DRE: o mês anterior do demo deveria ter lançamentos`);
  confere(dre.rec, dre.esperado.rec, "receita");
  confere(dre.lucro, dre.esperado.lucro, "lucro");
  checa(dre.cats.length === 7, `${largura}/DRE: ${dre.cats.length} centros em vez de 7`);
  dre.cats.forEach((c) => confere(c.v, dre.esperado.centros[c.id], "centro " + c.id));
  checa(dre.ahs >= 10, `${largura}/DRE: poucas células A.H. (${dre.ahs})`);
  const ahsDre = await pag.evaluate(lerAh, await pag.locator(".dre-table").elementHandle());
  checa(ahsDre.every(textoOk), `${largura}/DRE: texto da A.H. não bate com o valor: ${JSON.stringify(ahsDre.find((a) => !textoOk(a)))}`);
  checa(ahsDre.some((a) => a.raw !== ""), `${largura}/DRE: nenhuma A.H. com valor`);
  // cor pelo sentido: centro de despesa subindo = vermelho; receita/lucro subindo = verde
  const cores = await pag.evaluate(() => {
    const rgb = (s) => s;
    const corDe = (tr) => { const a = tr.querySelector(".ah:not(.ah-nd)"); return a ? { raw: parseFloat(a.getAttribute("data-ah")), cor: getComputedStyle(a).color, t: a.textContent.trim() } : null; };
    const verde = getComputedStyle(document.documentElement).getPropertyValue("--green").trim();
    const probe = document.createElement("i"); probe.style.color = "var(--green)"; document.body.appendChild(probe); const g = getComputedStyle(probe).color;
    probe.style.color = "var(--red)"; const r = getComputedStyle(probe).color; probe.remove();
    return { verde: g, vermelho: r, grp: corDe(document.querySelector(".dre-table tr.grp")), tot: corDe(document.querySelector(".dre-table tr.total")), cats: [...document.querySelectorAll(".dre-table tr.dre-cat")].map(corDe) };
  });
  const corEsp = (raw, bom) => Math.abs(raw) < 0.05 ? null : (raw * bom > 0 ? cores.verde : cores.vermelho);
  if (cores.grp) checa(corEsp(cores.grp.raw, 1) === null || cores.grp.cor === corEsp(cores.grp.raw, 1), `${largura}/DRE: cor da receita errada (${cores.grp.t} ${cores.grp.cor})`);
  if (cores.tot) checa(corEsp(cores.tot.raw, 1) === null || cores.tot.cor === corEsp(cores.tot.raw, 1), `${largura}/DRE: cor do lucro errada (${cores.tot.t} ${cores.tot.cor})`);
  cores.cats.filter(Boolean).forEach((c) => checa(corEsp(c.raw, -1) === null || c.cor === corEsp(c.raw, -1), `${largura}/DRE: despesa ${c.t} com cor errada (${c.cor})`));
  // fonte menor que a do valor, números tabulares
  const fontes = await pag.evaluate(() => { const a = document.querySelector(".dre-table tr.total .ah"), v = document.querySelector(".dre-table tr.total td.num"); return { a: parseFloat(getComputedStyle(a).fontSize), v: parseFloat(getComputedStyle(v).fontSize), tab: getComputedStyle(a).fontVariantNumeric, fam: getComputedStyle(a).fontFamily }; });
  checa(fontes.a < fontes.v, `${largura}/DRE: a fonte da A.H. (${fontes.a}) deveria ser menor que a do valor (${fontes.v})`);
  checa(/tabular-nums/.test(fontes.tab), `${largura}/DRE: A.H. sem tabular-nums`);
  checa(!/serif/i.test(fontes.fam.replace(/sans-serif/gi, "")), `${largura}/DRE: A.H. em serifa (${fontes.fam})`);
  const sobra = await semRolagem(pag); checa(sobra <= 1, `${largura}/DRE: rolagem lateral de ${sobra}px`);
  const tabela = await pag.evaluate(() => { const t = document.querySelector(".dre-table"), c = t.closest(".card"); return t.getBoundingClientRect().right <= c.getBoundingClientRect().right + 1; });
  checa(tabela, `${largura}/DRE: a tabela passa do cartão`);
  await pag.screenshot({ path: join(PRINTS, `ah-dre-${largura}.png`), fullPage: true });

  // a escolha fica no aparelho
  await pag.reload({ waitUntil: "load" }); await pag.waitForTimeout(2500);
  await abrirDre(pag, ymDre);
  checa(await pag.locator(".dre-table .ah").count() > 0, `${largura}/DRE: a escolha não ficou lembrada depois de recarregar`);
  // mês mais antigo: não tem anterior, tudo "—"
  await abrirDre(pag, metas.velho);
  const velho = await pag.evaluate(lerAh, await pag.locator(".dre-table").elementHandle());
  checa(velho.length >= 3 && velho.every((a) => a.raw === "" && a.t === "—"), `${largura}/DRE: no 1º mês, sem anterior, tudo deveria ser "—"`);
  // impressão do DRE segue a tela
  const prDre = await pag.evaluate(() => { window.print = () => {}; imprimirTela(); const pa = document.getElementById("printArea"); return { ah: pa.querySelectorAll(".dre-table .ah").length, bot: pa.querySelectorAll("button").length }; });
  checa(prDre.ah >= 3 && prDre.bot === 0, `${largura}/DRE: a impressão deveria levar a A.H. (${JSON.stringify(prDre)})`);
  await pag.waitForTimeout(2700);
  // desliga
  await abrirDre(pag, ymDre);
  await pag.locator("[data-ah-btn]").click(); await espera(pag);
  checa(await pag.locator(".dre-table .ah").count() === 0 && await pag.locator("[data-ah-btn].on").count() === 0, `${largura}/DRE: o botão não desligou`);
  checa(await pag.evaluate(() => document.querySelector(".dre-table tr.total").children.length) === colsOff, `${largura}/DRE: desligado a tabela não voltou ao que era`);
  const prDreOff = await pag.evaluate(() => { window.print = () => {}; imprimirTela(); return document.getElementById("printArea").querySelectorAll(".ah").length; });
  checa(prDreOff === 0, `${largura}/DRE: a impressão com A.H. desligada não deveria ter A.H.`);
  await pag.waitForTimeout(2700);

  // ---------- Fluxo ----------
  await abrirFluxo(pag);
  // desligado: nada
  await pag.locator('.fx-visao button[data-fxv="mes"]').click(); await espera(pag);
  checa(await pag.locator("#view .ah").count() === 0, `${largura}/Fluxo: A.H. aparecendo sem ligar`);
  const thOff = await pag.locator("table.fx-tab > thead > tr > th").count();
  checa(thOff === 5, `${largura}/Fluxo: desligado o Mês deveria ter 5 colunas (tem ${thOff})`);
  // por Dia (lista): sem o botão
  await pag.locator('.fx-visao button[data-fxv="dia"]').click(); await espera(pag);
  checa(await pag.locator("[data-ah-btn]").count() === 0, `${largura}/Fluxo: o botão A.H. não deveria aparecer na lista por Dia`);

  // lista agrupada: Semana e Mês
  for (const v of ["semana", "mes"]) {
    await pag.locator(`.fx-visao button[data-fxv="${v}"]`).click(); await espera(pag);
    checa(await pag.locator("[data-ah-btn]").count() === 1, `${largura}/Fluxo ${v}: sem o botão A.H.`);
    if (!(await pag.locator("[data-ah-btn].on").count())) { await pag.locator("[data-ah-btn]").click(); await espera(pag); }
    const thOn = await pag.locator("table.fx-tab > thead > tr > th").count();
    checa(thOn === 8, `${largura}/Fluxo ${v}: ligado deveria ter 8 colunas (tem ${thOn})`);
    const L = await pag.evaluate(() => {
      const n = (t) => { t = (t || "").replace(/\s/g, ""); if (!t || t === "—") return 0; const neg = /[-−]/.test(t); const v = parseFloat(t.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -v : v; };
      return [...document.querySelectorAll("table.fx-tab tr.fx-grp")].map((tr) => { const c = [...tr.children];
        const a = (td) => { const x = td.querySelector(".ah"); return x ? x.getAttribute("data-ah") : null; };
        return { ent: n(c[1].textContent), ahE: a(c[2]), sai: n(c[3].textContent), ahS: a(c[4]), sal: n(c[5].textContent), ahSal: a(c[6]), cor: [c[2], c[4], c[6]].map((td) => getComputedStyle(td.querySelector(".ah")).color) }; });
    });
    checa(L.length >= 2, `${largura}/Fluxo ${v}: poucos períodos (${L.length})`);
    const esp = (a, b) => (b == null || Math.abs(b) < 0.005) ? "" : String((a - b) / Math.abs(b) * 100);
    let ok = 0, trava = 0;
    L.forEach((r, i) => {
      const e = i ? [esp(r.ent, L[i - 1].ent), esp(r.sai, L[i - 1].sai), esp(r.sal, L[i - 1].sal)] : ["", "", ""];
      const g = [r.ahE, r.ahS, r.ahSal];
      g.forEach((x, j) => {
        const ex = e[j];
        const bate = ex === "" ? x === "" : (x !== "" && x !== null && Math.abs(parseFloat(x) - parseFloat(ex)) < 0.01);
        if (!bate) checa(false, `${largura}/Fluxo ${v} linha ${i} col ${j}: A.H. ${x} ≠ ${ex}`); else ok++;
        if (ex === "") trava++;
      });
    });
    checa(L[0].ahE === "" && L[0].ahS === "" && L[0].ahSal === "", `${largura}/Fluxo ${v}: o 1º período não tem anterior, deveria ser "—"`);
    console.log(`  ${largura} ${v}: ${ok} A.H. conferidas (${trava} "—")`);
    const sobra = await semRolagem(pag);
    if (mob) checa(sobra <= 1, `${largura}/Fluxo ${v}: rolagem lateral de ${sobra}px`);
    const txt = await pag.evaluate(() => { const o = []; document.querySelectorAll("table.fx-tab tr.fx-grp .ah").forEach((a) => o.push({ t: a.textContent.trim(), raw: a.getAttribute("data-ah") })); return o; });
    checa(txt.every(textoOk), `${largura}/Fluxo ${v}: texto da A.H. não bate: ${JSON.stringify(txt.find((a) => !textoOk(a)))}`);
    checa(!txt.some((a) => /inf|nan|undefined/i.test(a.t)), `${largura}/Fluxo ${v}: A.H. com infinito/NaN`);
    // cor: saída subindo é vermelho, entrada subindo é verde
    const cs = await pag.evaluate(() => { const p = document.createElement("i"); document.body.appendChild(p); p.style.color = "var(--green)"; const g = getComputedStyle(p).color; p.style.color = "var(--red)"; const r = getComputedStyle(p).color; p.remove(); return { g, r }; });
    L.forEach((r, i) => { [[r.ahE, 1, 0], [r.ahS, -1, 1], [r.ahSal, 1, 2]].forEach(([x, bom, j]) => { if (x === "" || x === null || Math.abs(parseFloat(x)) < 0.05) return; const e = parseFloat(x) * bom > 0 ? cs.g : cs.r; checa(r.cor[j] === e, `${largura}/Fluxo ${v} linha ${i} col ${j}: cor ${r.cor[j]} deveria ser ${e}`); }); });
    await pag.screenshot({ path: join(PRINTS, `ah-fluxo-${v}-${largura}.png`), fullPage: true });
  }
  // a escolha fica no aparelho
  await pag.reload({ waitUntil: "load" }); await pag.waitForTimeout(2500);
  await abrirFluxo(pag);
  await pag.locator('.fx-visao button[data-fxv="mes"]').click(); await espera(pag);
  checa(await pag.locator("table.fx-tab .ah").count() > 0, `${largura}/Fluxo: a escolha não ficou lembrada depois de recarregar`);

  if (!mob) {
    // planilha
    await pag.locator('.fxp-modo button[data-fxm="planilha"]').click(); await espera(pag);
    for (const v of ["mes", "semana", "dia"]) {
      await pag.locator(`.fx-visao button[data-fxv="${v}"]`).click(); await espera(pag);
      const P = await pag.evaluate(() => {
        const t = document.querySelector("#view .fxp-box table.fxp-tab");
        const n = (x) => { x = (x || "").replace(/\s/g, ""); if (!x || x === "—") return 0; const neg = /[-−]/.test(x); const val = parseFloat(x.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -val : val; };
        const ths = [...t.tHead.rows[0].children].map((th) => th.classList.contains("fxp-ah") ? "AH" : (th.getAttribute("data-fxp-col") || (th.classList.contains("fxp-totc") ? "TOTAL" : "NM")));
        const linhas = [...t.tBodies[0].rows].map((tr) => { const c = [...tr.children]; return { l: tr.getAttribute("data-fxp-l"), cel: c.map((td, i) => ths[i] === "AH" ? { ah: td.querySelector(".ah").getAttribute("data-ah"), t: td.textContent.trim(), cor: getComputedStyle(td.querySelector(".ah")).color } : { v: n(td.textContent) }) }; });
        const p = document.createElement("i"); document.body.appendChild(p); p.style.color = "var(--green)"; const g = getComputedStyle(p).color; p.style.color = "var(--red)"; const r = getComputedStyle(p).color; p.remove();
        return { ths, linhas, g, r };
      });
      const idxAh = P.ths.map((x, i) => x === "AH" ? i : -1).filter((i) => i >= 0);
      const nPer = P.ths.filter((x) => x !== "AH" && x !== "NM" && x !== "TOTAL").length;
      checa(idxAh.length === nPer && nPer >= 2, `${largura}/planilha ${v}: ${idxAh.length} colunas A.H. para ${nPer} períodos`);
      checa(P.ths[P.ths.length - 1] === "TOTAL", `${largura}/planilha ${v}: a coluna Total deveria continuar por último, sem A.H.`);
      checa(idxAh.every((i) => P.ths[i - 1] !== "AH" && P.ths[i - 1] !== "NM" && P.ths[i - 1] !== "TOTAL"), `${largura}/planilha ${v}: A.H. não está ao lado do período`);
      let ok = 0, tr = 0;
      for (const ln of P.linhas) {
        const bom = ln.l === "sai" || ln.l === "sai-g" || ln.l === "sai-s" ? -1 : 1;
        idxAh.forEach((i, k) => {
          const c = ln.cel[i], atual = ln.cel[i - 1].v, ant = k ? ln.cel[idxAh[k - 1] - 1].v : null;
          const ex = (ant == null || Math.abs(ant) < 0.005) ? "" : (atual - ant) / Math.abs(ant) * 100;
          const bate = ex === "" ? (c.ah === "" && c.t === "—") : (c.ah !== "" && Math.abs(parseFloat(c.ah) - ex) < 0.05);
          if (!bate) checa(false, `${largura}/planilha ${v} ${ln.l} col ${k}: A.H. ${c.ah} (${c.t}) ≠ ${ex}`); else { ok++; if (ex === "") tr++; }
          if (ex !== "" && Math.abs(ex) >= 0.05) checa(c.cor === (ex * bom > 0 ? P.g : P.r), `${largura}/planilha ${v} ${ln.l} col ${k}: cor ${c.cor} errada para ${ex.toFixed(1)}%`);
        });
      }
      console.log(`  planilha ${v}: ${ok} A.H. conferidas (${tr} "—")`);
      checa(P.linhas.some((ln) => ln.cel[idxAh[1]].ah !== ""), `${largura}/planilha ${v}: nenhuma A.H. com valor`);
      checa(P.linhas.every((ln) => ln.cel[idxAh[0]].ah === ""), `${largura}/planilha ${v}: a 1ª coluna não tem anterior, deveria ser "—" em todas as linhas`);
      checa(await semRolagem(pag) <= 1, `${largura}/planilha ${v}: a página ganhou rolagem lateral`);
    }
    // impressão: leva a A.H., blocos de até 5 períodos
    await pag.locator('.fx-visao button[data-fxv="mes"]').click(); await espera(pag);
    const pr = await pag.evaluate(() => { window.print = () => {}; imprimirTela(); const pa = document.getElementById("printArea"); const ts = [...pa.querySelectorAll(".fxp-pr table.fxp-tab")];
      return { blocos: ts.length, comAh: ts.every((t) => t.querySelector("th.fxp-ah") && t.querySelector("td.fxp-ah .ah")), max: Math.max(0, ...ts.map((t) => t.querySelectorAll("thead th[data-fxp-col]").length)), rot: /A\.H\./.test(pa.textContent), botoes: pa.querySelectorAll("button").length }; });
    checa(pr.blocos >= 1 && pr.comAh && pr.rot && pr.botoes === 0, `${largura}: a impressão da planilha deveria levar a A.H.: ${JSON.stringify(pr)}`);
    checa(pr.max <= 5, `${largura}: bloco impresso com ${pr.max} períodos (máximo 5 com A.H.)`);
    await pag.waitForTimeout(2700);
    await pag.screenshot({ path: join(PRINTS, `ah-planilha-${largura}.png`) });
    // desligar: a planilha volta ao que era
    await pag.locator("[data-ah-btn]").click(); await espera(pag);
    checa(await pag.locator("#view .ah").count() === 0 && await pag.locator("th.fxp-ah").count() === 0, `${largura}/planilha: o botão não desligou`);
    const prOff = await pag.evaluate(() => { window.print = () => {}; imprimirTela(); const pa = document.getElementById("printArea"); const ts = [...pa.querySelectorAll(".fxp-pr table.fxp-tab")]; return { ah: pa.querySelectorAll(".ah").length, max: Math.max(0, ...ts.map((t) => t.querySelectorAll("thead th[data-fxp-col]").length)) }; });
    checa(prOff.ah === 0 && prOff.max <= 8, `${largura}: a impressão com A.H. desligada: ${JSON.stringify(prOff)}`);
    await pag.waitForTimeout(2700);
  }

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("ah-coluna: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`ah-coluna: ok (prints em ${PRINTS})`);
