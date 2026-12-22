// Teste do DRE por período e do agrupamento Dia · Semana · Mês · Trimestre · Semestre · Ano (#316), no DRE e no Fluxo de Caixa,
// contra o restaurante fictício do preview (_site/, sem banco). Só exibição: nada é gravado.
//  - regra de dinheiro: o DRE de um trimestre, semestre ou ano é a soma dos DREs mensais (receita, despesa por grupo e subcategoria,
//    taxas calculadas, resultado e cada centro); o de uma semana ou dia soma no mês; o DRE de um mês é o mesmo dreLanc de sempre;
//  - DRE em Lista: cada agrupamento mostra o período escolhido com o total de receita igual ao dreDe, e a A.H. contra o período anterior;
//  - DRE em Planilha (computador): períodos nas colunas, receita, centros, lucro e Total batem com dreDe de cada período; A.H. entre eles;
//  - Fluxo: Trimestre, Semestre e Ano na lista e na planilha; a soma das entradas e saídas dos períodos bate com o total;
//  - visão, agrupamento e A.H. ficam no aparelho; a impressão segue a tela;
//  - 390 px: sem rolagem lateral e sem o alternador Lista · Planilha.
//
//   python3 ../preview_build.py && node ah-periodos.mjs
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
const AGRS = ["dia", "semana", "mes", "tri", "sem", "ano"];

async function abrirDre(pag) { await pag.evaluate(() => { finTab = "dre"; go("financeiro"); }); await espera(pag, 400); }
async function abrirFluxo(pag) {
  await pag.evaluate(() => { finTab = "fluxo"; go("financeiro"); }); await espera(pag);
  await pag.evaluate(() => { const h = hojeISO(); finDe = diasSoma(h, -150); finAte = diasSoma(h, 95); viewFinanceiro(); }); await espera(pag);
}
const escolhe = async (pag, agr) => { await pag.locator(`.dre-agr button[data-dreagr="${agr}"]`).click(); await espera(pag, 350); };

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

  if (!mob) {
    // ---------- regra de dinheiro: período = soma dos meses ----------
    const soma = await pag.evaluate(() => {
      const meses = [...new Set((DB.lancamentos || []).map((l) => (l.data || "").slice(0, 7)).filter(Boolean))].sort();
      const r2 = (v) => Math.round(v * 100) / 100;
      const achata = (d) => { const o = {}; ["receita", "despesa"].forEach((t) => Object.keys(d[t]).forEach((g) => Object.keys(d[t][g]).forEach((s) => { o[t + "|" + g + "|" + s] = r2(d[t][g][s]); }))); o.recTot = r2(d.recTot); o.despTot = r2(d.despTot); o.res = r2(d.resultado); o.taxas = r2(d.taxasRec.total); return o; };
      const somaMeses = (yms) => { const t = {}; yms.forEach((ym) => { const a = achata(dreLanc(ym)); Object.keys(a).forEach((k) => { t[k] = r2((t[k] || 0) + a[k]); }); }); return t; };
      const difs = [];
      const cmp = (rot, a, b, tolK = {}) => { const ks = new Set([...Object.keys(a), ...Object.keys(b)]); ks.forEach((k) => { if (Math.abs((a[k] || 0) - (b[k] || 0)) > (tolK[k] || 0.02)) difs.push(`${rot} ${k}: ${a[k] || 0} ≠ ${b[k] || 0}`); }); };
      const periodos = []; // [rot, agr, iso]
      meses.forEach((m) => { ["tri", "sem", "ano"].forEach((a) => { const p = agrPeriodo(m + "-01", a); if (!periodos.some((x) => x.k === p.k)) periodos.push(p); }); });
      periodos.forEach((p) => {
        const yms = meses.filter((m) => m >= p.de.slice(0, 7) && m <= p.ate.slice(0, 7));
        cmp(p.rot, achata(dreDe(p)), somaMeses(yms));
        // centros somam também
        const cp = dreCentros(dreDe(p)).map((c) => r2(c.total)); const cm = []; yms.forEach((ym) => dreCentros(dreLanc(ym)).forEach((c, i) => { cm[i] = r2((cm[i] || 0) + c.total); }));
        cp.forEach((v, i) => { if (Math.abs(v - cm[i]) > 0.02) difs.push(`${p.rot} centro ${i}: ${v} ≠ ${cm[i]}`); });
      });
      // dias e semanas do último mês somam no mês
      const ult = meses[meses.length - 1], dias = [];
      for (let d = ult + "-01"; d.slice(0, 7) === ult; d = diasSoma(d, 1)) dias.push(d);
      const tD = {}; dias.forEach((d) => { const a = achata(dreDe(agrPeriodo(d, "dia"))); Object.keys(a).forEach((k) => { tD[k] = r2((tD[k] || 0) + a[k]); }); });
      // #439: a taxa de recebimento arredonda uma vez por mês (#348), então mês, trimestre, semestre e ano batem exatos (acima).
      // O DRE de um dia arredonda a taxa daquele dia: a soma dos dias pode ficar até meio centavo por dia com taxa longe do mês.
      // Essa folga vale só para a taxa e para o que a contém (despesa total e resultado); o resto segue com 0,02.
      const diasTaxa = dias.filter((d) => (dreDe(agrPeriodo(d, "dia")).taxasRec.total || 0) > 0).length;
      const folga = Math.max(0.02, 0.005 * diasTaxa + 0.001);
      cmp("dias do mês " + ult, tD, achata(dreLanc(ult)), { taxas: folga, despTot: folga, res: folga });
      // o mês de sempre: dreDe(mes) é o próprio dreLanc; e o intervalo do mês dá o mesmo
      meses.forEach((m) => { cmp("mês " + m, achata(dreDe(agrPeriodo(m + "-01", "mes"))), achata(dreLanc(m))); cmp("intervalo do mês " + m, achata(dreLancIntervalo(m + "-01", m + "-31")), achata(dreLanc(m))); });
      return { meses: meses.length, periodos: periodos.length, difs: difs.slice(0, 8) };
    });
    checa(soma.meses >= 2 && soma.periodos >= 3, `${largura}: o demo precisa de mais de um mês (${soma.meses} meses, ${soma.periodos} períodos)`);
    checa(soma.difs.length === 0, `${largura}: o DRE por período não bate com a soma dos meses: ${soma.difs.join(" | ")}`);
  }

  // ---------- DRE em Lista, cada agrupamento ----------
  await abrirDre(pag);
  checa(await pag.locator(".dre-agr button").count() === 6, `${largura}/DRE: sem o Ver por com 6 agrupamentos`);
  checa(await pag.locator(".dre-agr button.on").getAttribute("data-dreagr") === "mes", `${largura}/DRE: sem escolha deveria abrir em Mês`);
  checa(mob ? await pag.locator(".dre-modo").count() === 0 : await pag.locator('.dre-modo button.on').getAttribute("data-drem") === "lista", `${largura}/DRE: alternador Lista · Planilha`);
  for (const agr of AGRS) {
    await escolhe(pag, agr);
    const r = await pag.evaluate(() => {
      const per = drePerAtual(), d = dreDe(per), tem = dreTemLanc(per);
      const tab = document.querySelector(".dre-table");
      const rec = tab ? tab.querySelector("tr.grp td.num") : null;
      return { agr: per.agr, tem, rot: per.rot, rec: rec ? rec.textContent.trim() : null, esp: fmtBRL(d.recTot), pick: !!document.querySelector("#view input[type=month], #view input[type=date], #view select[aria-label]") };
    });
    checa(r.agr === agr && r.pick, `${largura}/DRE ${agr}: período ou seletor ausente`);
    if (r.tem) checa(r.rec === r.esp, `${largura}/DRE ${agr}: receita bruta ${r.rec} ≠ ${r.esp}`);
    const sobra = await semRolagem(pag); checa(sobra <= 1, `${largura}/DRE ${agr}: rolagem lateral de ${sobra}px`);
  }
  // com A.H. ligada em Trimestre: contra o trimestre anterior
  await escolhe(pag, "tri");
  await pag.evaluate(() => { dreSetRef(agrPeriodo(hojeISO(), "tri").de); }); await espera(pag);
  if (!(await pag.locator("[data-ah-btn].on").count())) { await pag.locator("[data-ah-btn]").click(); await espera(pag); }
  const ahTri = await pag.evaluate(() => {
    const per = drePerAtual(), a = dreDe(agrPeriodo(per.de, "tri")), p = dreDe(agrAnterior(per));
    const esp = p.recTot ? (a.recTot - p.recTot) / Math.abs(p.recTot) * 100 : null;
    const x = document.querySelector(".dre-table tr.grp .ah");
    return { esp, raw: x ? x.getAttribute("data-ah") : "sem coluna", titulo: x ? x.parentElement.getAttribute("title") : "" };
  });
  if (ahTri.raw === "sem coluna") checa(false, `${largura}/DRE tri: sem a coluna A.H.`);
  else if (ahTri.esp == null) checa(ahTri.raw === "", `${largura}/DRE tri: anterior zerado deveria ser "—"`);
  else checa(Math.abs(parseFloat(ahTri.raw) - ahTri.esp) < 0.01, `${largura}/DRE tri: A.H. ${ahTri.raw} ≠ ${ahTri.esp}`);
  await pag.screenshot({ path: join(PRINTS, `ah-dre-tri-${largura}.png`), fullPage: true });
  await pag.locator("[data-ah-btn]").click(); await espera(pag);   // desliga

  // ---------- DRE em Planilha (computador) ----------
  if (!mob) {
    await pag.locator('.dre-modo button[data-drem="planilha"]').click(); await espera(pag);
    for (const agr of AGRS) {
      await escolhe(pag, agr);
      for (const ligada of [false, true]) {
        if ((await pag.locator("[data-ah-btn].on").count() === 1) !== ligada) { await pag.locator("[data-ah-btn]").click(); await espera(pag); }
        const R = await pag.evaluate(() => {
          const t = document.querySelector("#view .fxp-box table.fxp-tab");
          if (!t) return null;
          const n = (x) => { x = (x || "").replace(/\s/g, ""); if (!x || x === "—") return 0; const neg = /[-−]/.test(x); const v = parseFloat(x.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -v : v; };
          const ths = [...t.tHead.rows[0].children].map((th) => th.classList.contains("fxp-ah") ? "AH" : (th.getAttribute("data-fxp-col") || (th.classList.contains("fxp-totc") ? "TOTAL" : "NM")));
          const linhas = [...t.tBodies[0].rows].map((tr) => ({ l: tr.getAttribute("data-fxp-l"), c: [...tr.children].map((td, i) => ths[i] === "AH" ? { ah: td.querySelector(".ah") ? td.querySelector(".ah").getAttribute("data-ah") : null } : { v: n(td.textContent) }) }));
          // períodos por chave
          const mapa = {}; let p = drePerAtual(); for (let i = 0; i < 14; i++) { mapa[p.k] = p; p = agrAnterior(p); }
          const exp = {}; ths.forEach((k) => { if (mapa[k]) { const d = dreDe(mapa[k]); exp[k] = { rec: d.recTot, luc: d.resultado, desp: d.despTot, cen: dreCentros(d).map((c) => c.total) }; } });
          return { ths, linhas, exp, visao: t.getAttribute("data-fxp-visao") };
        });
        checa(!!R && R.visao === agr, `${largura}/planilha DRE ${agr}: sem a planilha`);
        if (!R) continue;
        const per = R.ths.filter((x) => x !== "AH" && x !== "NM" && x !== "TOTAL");
        const iAh = R.ths.map((x, i) => x === "AH" ? i : -1).filter((i) => i >= 0);
        const iPer = R.ths.map((x, i) => (x !== "AH" && x !== "NM" && x !== "TOTAL") ? i : -1).filter((i) => i >= 0);
        checa(per.length >= 1 && per.length <= ({ dia: 14, semana: 8, mes: 6, tri: 4, sem: 4, ano: 3 })[agr], `${largura}/planilha DRE ${agr}: ${per.length} períodos`);
        checa(R.ths[R.ths.length - 1] === "TOTAL", `${largura}/planilha DRE ${agr}: Total por último`);
        checa(ligada ? iAh.length === per.length : iAh.length === 0, `${largura}/planilha DRE ${agr}: colunas A.H. ${iAh.length} com A.H. ${ligada ? "ligada" : "desligada"}`);
        const L = (l) => R.linhas.filter((x) => x.l === l);
        const rec = L("rec")[0], luc = L("lucro")[0], cens = L("cen");
        checa(rec && luc && cens.length === 7, `${largura}/planilha DRE ${agr}: faltam linhas (receita, 7 centros, lucro)`);
        if (!(rec && luc && cens.length === 7)) continue;
        iPer.forEach((ci, i) => {
          const e = R.exp[R.ths[ci]]; if (!e) return;
          const ok = Math.abs(rec.c[ci].v - e.rec) < 0.011 && Math.abs(luc.c[ci].v - e.luc) < 0.011 && cens.every((c, j) => Math.abs(-c.c[ci].v - e.cen[j]) < 0.011);
          // receita − despesas = lucro na própria coluna
          const sc = cens.reduce((s, c) => s + c.c[ci].v, 0);
          checa(ok && Math.abs(rec.c[ci].v + sc - luc.c[ci].v) < 0.02, `${largura}/planilha DRE ${agr} col ${R.ths[ci]}: valores ≠ dreDe (rec ${rec.c[ci].v}/${e.rec}, lucro ${luc.c[ci].v}/${e.luc})`);
          // subcategorias de receita somam a receita
          const subs = L("rec-s").reduce((s, x) => s + x.c[ci].v, 0);
          checa(Math.abs(subs - rec.c[ci].v) < 0.02, `${largura}/planilha DRE ${agr} col ${R.ths[ci]}: subcategorias de receita ${subs} ≠ ${rec.c[ci].v}`);
        });
        const T = R.ths.length - 1;
        checa(Math.abs(rec.c[T].v - iPer.reduce((s, ci) => s + rec.c[ci].v, 0)) < 0.02, `${largura}/planilha DRE ${agr}: Total da receita não soma as colunas`);
        if (ligada) {
          let ok = 0, tr = 0;
          for (const ln of [rec, luc, ...cens]) {
            const bom = ln.l === "cen" ? -1 : 1;
            iPer.forEach((ci, k) => {
              const c = ln.c[ci + 1].ah, atual = ln.c[ci].v, ant = k ? ln.c[iPer[k - 1]].v : null;
              const ex = (ant == null || Math.abs(ant) < 0.005) ? "" : (Math.abs(atual) - Math.abs(ant)) / Math.abs(ant) * 100 * (ln.l === "cen" ? 1 : 1);
              const exv = ln.l === "cen" ? ex : (ant == null || Math.abs(ant) < 0.005 ? "" : (atual - ant) / Math.abs(ant) * 100);
              const bate = exv === "" ? c === "" : (c !== "" && c != null && Math.abs(parseFloat(c) - exv) < 0.05);
              if (!bate) checa(false, `${largura}/planilha DRE ${agr} ${ln.l} col ${k}: A.H. ${c} ≠ ${exv}`); else { ok++; if (exv === "") tr++; }
            });
          }
          console.log(`  DRE planilha ${agr}: ${per.length} colunas, ${ok} A.H. conferidas (${tr} "—")`);
        }
        checa(await semRolagem(pag) <= 1, `${largura}/planilha DRE ${agr}: a página ganhou rolagem lateral`);
      }
    }
    // impressão segue a tela (Ano, com A.H.)
    await escolhe(pag, "mes");
    if (!(await pag.locator("[data-ah-btn].on").count())) { await pag.locator("[data-ah-btn]").click(); await espera(pag); }
    const pr = await pag.evaluate(() => { window.print = () => {}; imprimirTela(); const pa = document.getElementById("printArea"); const ts = [...pa.querySelectorAll(".fxp-pr table.fxp-tab")];
      return { blocos: ts.length, comAh: ts.every((t) => t.querySelector("th.fxp-ah")), max: Math.max(0, ...ts.map((t) => t.querySelectorAll("thead th[data-fxp-col]").length)), rot: /por mês · em planilha/.test(pa.textContent), botoes: pa.querySelectorAll("button").length, paisagem: document.body.classList.contains("print-rel-l") }; });
    checa(pr.blocos >= 1 && pr.comAh && pr.rot && pr.botoes === 0 && pr.paisagem && pr.max <= 5, `${largura}: a impressão do DRE em planilha não segue a tela: ${JSON.stringify(pr)}`);
    await pag.waitForTimeout(2700);
    await pag.screenshot({ path: join(PRINTS, `ah-dre-planilha-${largura}.png`) });
    // escolhas ficam no aparelho
    await escolhe(pag, "tri");
    await pag.reload({ waitUntil: "load" }); await pag.waitForTimeout(2500);
    await abrirDre(pag);
    checa(await pag.locator(".dre-agr button.on").getAttribute("data-dreagr") === "tri" && await pag.locator(".dre-modo button.on").getAttribute("data-drem") === "planilha" && await pag.locator("th.fxp-ah").count() > 0, `${largura}/DRE: visão, agrupamento e A.H. não ficaram lembrados depois de recarregar`);
    await pag.locator('.dre-modo button[data-drem="lista"]').click(); await espera(pag);
    await escolhe(pag, "mes");
  }

  // ---------- Fluxo: Trimestre · Semestre · Ano ----------
  await abrirFluxo(pag);
  if (await pag.evaluate(() => ahOn())) { await pag.evaluate(() => ahToggle()); await espera(pag); }   // a A.H. fica desligada: as colunas do total seguem a posição de sempre
  checa(await pag.locator(".fx-visao button").count() === 6, `${largura}/Fluxo: sem os 6 agrupamentos`);
  for (const v of ["tri", "sem", "ano"]) {
    await pag.locator(`.fx-visao button[data-fxv="${v}"]`).click(); await espera(pag);
    const L = await pag.evaluate(() => {
      const n = (t) => { t = (t || "").replace(/\s/g, ""); if (!t || t === "—") return 0; const neg = /[-−]/.test(t); const val = parseFloat(t.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -val : val; };
      const t = document.querySelector("table.fx-tab"); if (!t) return null;
      const gs = [...t.querySelectorAll("tr.fx-grp")]; const foot = t.querySelector("tfoot tr.fx-tot");
      return { visao: t.getAttribute("data-fx-visao"), n: gs.length, ent: gs.reduce((s, tr) => s + n(tr.children[1].textContent), 0), sai: gs.reduce((s, tr) => s + n(tr.children[2].textContent), 0), totE: n(foot.children[1].textContent), totS: n(foot.children[2].textContent), rot: gs.map((tr) => tr.querySelector(".fx-per > div > div").textContent.trim()) };
    });
    checa(!!L && L.visao === v && L.n >= 1, `${largura}/Fluxo ${v}: sem a lista agrupada`);
    if (L) {
      checa(Math.abs(L.ent - L.totE) < 0.02 && Math.abs(L.sai - L.totS) < 0.02, `${largura}/Fluxo ${v}: entradas/saídas dos períodos ${L.ent}/${L.sai} ≠ total ${L.totE}/${L.totS}`);
      const re = { tri: /^\dº tri\/\d{4}$/, sem: /^\dº sem\/\d{4}$/, ano: /^\d{4}$/ }[v];
      checa(L.rot.every((x) => re.test(x)), `${largura}/Fluxo ${v}: rótulos fora do padrão: ${L.rot.join(", ")}`);
    }
    checa(await semRolagem(pag) <= 1, `${largura}/Fluxo ${v}: rolagem lateral`);
    if (!mob) {
      await pag.locator('.fxp-modo button[data-fxm="planilha"]').click(); await espera(pag);
      const P = await pag.evaluate(() => { const t = document.querySelector("#view .fxp-box table.fxp-tab"); if (!t) return null; const n = (x) => { x = (x || "").replace(/\s/g, ""); if (!x || x === "—") return 0; const neg = /[-−]/.test(x); const val = parseFloat(x.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -val : val; };
        const ths = [...t.tHead.rows[0].children].map((th) => th.getAttribute("data-fxp-col") || (th.classList.contains("fxp-totc") ? "TOTAL" : "NM"));
        const ent = [...t.tBodies[0].rows].find((tr) => tr.getAttribute("data-fxp-l") === "ent"); const c = [...ent.children].map((td) => n(td.textContent));
        return { ths, soma: c.slice(1, -1).reduce((a, b) => a + b, 0), tot: c[c.length - 1], visao: t.getAttribute("data-fxp-visao") }; });
      checa(!!P && P.visao === v && Math.abs(P.soma - P.tot) < 0.02, `${largura}/Fluxo planilha ${v}: ${P ? `colunas somam ${P.soma} ≠ Total ${P.tot}` : "sem planilha"}`);
      await pag.locator('.fxp-modo button[data-fxm="lista"]').click(); await espera(pag);
    }
  }
  await pag.screenshot({ path: join(PRINTS, `ah-fluxo-ano-${largura}.png`), fullPage: true });

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("ah-periodos: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`ah-periodos: ok (prints em ${PRINTS})`);
