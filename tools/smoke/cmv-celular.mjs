// Teste do Controle de CMV no celular (#77): em 375 e 390 px a página não ganha rolagem lateral; o gráfico
// "Evolução do CMV" (nos indicadores do topo desde a #221) cabe inteiro no cartão, com a contagem mais nova à vista;
// o cartão Classificação fica inteiro na tela. Em 1280 px, gráfico e Classificação lado a lado. Também com 12 contagens (o máximo do gráfico)
// e com 3. Sem erro de JS.
//
//   python3 ../preview_build.py && node cmv-celular.mjs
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
const checa = (c, m) => { if (!c) falhas.push(m); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

// deixa o Controle de CMV com n contagens (copia as do restaurante fictício, com datas de fim de mês para trás)
const COM_N = (n) => {
  const base = DB.cmvRegistros.slice().sort((a, b) => a.data.localeCompare(b.data));
  const out = []; const h = new Date(hojeISO() + "T12:00:00");
  for (let k = 0; k < n; k++) { const r = Object.assign({}, base[k % base.length]); const d = new Date(h.getFullYear(), h.getMonth() - k, 0);
    r.id = "cmv-teste-" + k; r.data = d.toISOString().slice(0, 10); out.push(r); }
  DB.cmvRegistros = out; go("cmv");
};
// #221: a Evolução e a Classificação são indicadores do topo; o gráfico cabe inteiro no cartão (sem rolar por dentro)
const MEDE = () => {
  const de = document.documentElement, r = (e) => e && e.getBoundingClientRect();
  const evo = document.querySelector('#view .cmv-kpi[data-kpi="evolucao"]'), classif = document.querySelector('#view .cmv-kpi[data-kpi="classificacao"]');
  const graf = evo && evo.querySelector(".cmv-evo"), ultima = graf && graf.querySelector(".cmv-evo-c:last-of-type i");
  const re = r(evo), ru = r(ultima), rc = r(classif), rg = r(graf);
  return {
    lateral: de.scrollWidth > de.clientWidth, sw: de.scrollWidth, cw: de.clientWidth,
    cols: graf ? graf.querySelectorAll(".cmv-evo-c").length : 0,
    sobra: graf ? graf.scrollWidth > graf.clientWidth + 1 : false,
    ultimaVisivel: !!(ru && rg && ru.left >= rg.left - 1 && ru.right <= rg.right + 1 && ru.height > 0),
    evoInteira: !!(re && re.left >= -0.5 && re.right <= de.clientWidth + 0.5),
    classifInteira: !!(rc && rc.left >= -0.5 && rc.right <= de.clientWidth + 0.5),
    ladoALado: !!(rc && re && rc.top >= re.top - 1 && rc.bottom <= re.bottom + 1 && rc.left > re.right - 1),   // #221: Evolução nas 2 linhas da coluna 1; Classificação na 2ª linha, à direita dela
  };
};

for (const largura of [375, 390, 1280]) {
  const movel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: movel ? 844 : 900 }, deviceScaleFactor: movel ? 2 : 1, ...(movel ? { isMobile: true, hasTouch: true } : {}) });
  const pag = await ctx.newPage(); const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, com 11 contagens no Controle de CMV)
  await pag.waitForFunction(() => typeof DB === "object" && DB && DB._previewMock);
  await pag.goto(BASE + "/#/cmv", { waitUntil: "load" });   // demo: mock (mesma sessão do 1º goto)
  await pag.waitForTimeout(1200);
  for (const [nome, n] of [["mock", 0], ["12", 12], ["3", 3]]) {
    if (n) { await pag.evaluate(COM_N, n); await pag.waitForTimeout(400); }
    const m = await pag.evaluate(MEDE); const L = `${largura}px ${nome}`;
    checa(m.cols > 0, `${L}: gráfico sem colunas`);
    checa(!m.lateral, `${L}: rolagem lateral na página (${m.sw} > ${m.cw})`);
    checa(m.ultimaVisivel, `${L}: a contagem mais nova não aparece no gráfico`);
    checa(!m.sobra && m.evoInteira, `${L}: o gráfico da Evolução não cabe no cartão`);
    checa(m.classifInteira, `${L}: o cartão Classificação sai da tela`);
    if (movel) checa(!m.ladoALado, `${L}: Classificação deveria ficar embaixo do gráfico`);
    else checa(m.ladoALado, `${L}: Classificação deveria ficar ao lado do gráfico`);
    if (nome === "mock") await pag.screenshot({ path: join(PRINTS, `cmv-celular-${largura}.png`) });
  }
  checa(!erros.length, `${largura}px: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("cmv-celular: FALHOU"); falhas.forEach((f) => console.log(" - " + f)); process.exit(1); }
console.log("cmv-celular: ok (Controle de CMV sem rolagem lateral em 375 e 390 px, com 3, 11 e 12 contagens; 1280 px igual)");
