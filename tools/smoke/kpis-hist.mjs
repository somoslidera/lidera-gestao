// Placar do cliente, fase 1 (#412): o resumo que o app grava em organizacoes.kpis a cada salvamento (kpisResumo) leva o hist,
// o resultado dos últimos 13 meses fechados, e o entradaPLL (mês em que o Onboarding abriu). Nada novo aparece na tela.
//  - hist tem 13 meses 'AAAA-MM', do mais antigo ao mais novo; o mês corrente não entra; mês sem lançamento é null.
//  - faturamento, margem, lucro e CMV de cada mês são os da DRE do mês (dreLanc, dreCentros) e o CMV real o da contagem.
//  - os campos de hoje continuam (fat, cmv, real, lucro, nf, ni, v, mes, ant...): o cockpit atual não quebra.
//  - a tela não muda: o Financeiro abre sem erro e sem rolagem lateral em 1280 e 390 px.
// Relógio fixo em 08/12/2026 (_relogio.mjs). Print em prints/kpis-hist-390.png.
//
//   python3 ../preview_build.py && node kpis-hist.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio } from "./_relogio.mjs";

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
  const cel = largura < 600, rot = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, hasTouch: cel, isMobile: cel });
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/#/financeiro/dre", { waitUntil: "load" });   // demo: mock (restaurante fictício completo, padrão do preview), na DRE
  await pag.waitForTimeout(2500);

  const r = await pag.evaluate(() => {
    const antes = JSON.stringify(DB);
    const k = kpisResumo();
    const meses = Object.keys(k.hist || {});
    const dre = {};
    meses.forEach((ym) => { const d = dreLanc(ym), c = dreCentros(d).find((x) => x.id === "cmv");
      dre[ym] = { tem: lancMes(ym).length > 0, rec: d.recTot, res: d.resultado, cmv: c.total, real: cmvRealPeriodo({ de: ym + "-01", ate: cmvUltimoDiaMes(ym) }) }; });
    return { k, meses, dre, mes: hojeISO().slice(0, 7), mesmoDB: antes === JSON.stringify(DB) };
  });
  const { k, meses, dre } = r, r2 = (v) => Math.round((+v || 0) * 100) / 100;
  checa(meses.length === 13, `${rot}: hist deveria ter 13 meses (${meses.length})`);
  checa(!meses.includes(r.mes) && meses[12] < r.mes, `${rot}: o mês corrente (${r.mes}) não pode entrar no hist (${meses.join(",")})`);
  checa(meses.join() === meses.slice().sort().join(), `${rot}: hist fora de ordem`);
  let comDados = 0;
  for (const ym of meses) {
    const h = k.hist[ym], d = dre[ym];
    if (!d.tem) { checa(h === null, `${rot}: ${ym} sem lançamento deveria ser null (${JSON.stringify(h)})`); continue; }
    comDados++;
    checa(h && h.fat === r2(d.rec) && h.lucro === r2(d.res), `${rot}: ${ym} faturamento ou lucro diferente da DRE (${JSON.stringify(h)} × ${JSON.stringify(d)})`);
    checa(h && h.margem === (d.rec > 0 ? r2(d.res / d.rec * 100) : null), `${rot}: ${ym} margem diferente da DRE`);
    checa(h && h.cmvDre === (d.rec > 0 ? r2(d.cmv / d.rec * 100) : null), `${rot}: ${ym} CMV diferente da DRE`);
    checa(h && h.cmv === (d.real == null ? null : r2(d.real)), `${rot}: ${ym} CMV real diferente da contagem`);
    checa(h && typeof h.lanc === "number" && typeof h.diasSemRec === "number" && typeof h.contagem === "boolean" && "notasAuto" in h, `${rot}: ${ym} controle incompleto (${JSON.stringify(h)})`);
  }
  checa(comDados >= 2, `${rot}: a demo deveria ter ao menos 2 meses fechados com lançamento (${comDados})`);
  checa("entradaPLL" in k, `${rot}: resumo sem entradaPLL`);
  for (const c of ["fat", "cmv", "real", "lucro", "nf", "ni", "v", "mes", "vendas", "ticket", "ant", "em"]) checa(c in k, `${rot}: campo ${c} sumiu do resumo`);
  checa(r.mesmoDB, `${rot}: kpisResumo alterou o DB`);

  const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(sobra <= 0, `${rot}: rolagem lateral de ${sobra} px`);
  if (cel) await pag.screenshot({ path: join(PRINTS, "kpis-hist-390.png") });
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros.slice(0, 3).join(" | ")}`);
  checa(!banco.length, `${rot}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}

for (const largura of [1280, 390]) await rodar(largura);
await nav.close();
srv.close();
if (falhas.length) { console.error("kpis-hist: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`kpis-hist: ok (prints em ${PRINTS})`);
