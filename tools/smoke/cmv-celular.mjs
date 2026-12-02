// Teste do Controle de CMV no celular (#77): em 375 e 390 px a página não ganha rolagem lateral; o gráfico
// "Evolução do CMV" cabe no cartão ou rola só dentro dele, com a contagem mais nova à vista e o aviso
// "deslize para ver as contagens anteriores" quando há mais; o cartão Classificação fica inteiro na tela.
// Em 1280 px nada muda (gráfico e Classificação lado a lado, sem aviso). Também com 12 contagens (o máximo do gráfico)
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
const MEDE = () => {
  const de = document.documentElement, r = (e) => e && e.getBoundingClientRect();
  const rola = document.getElementById("cmvChartRola"), dica = document.getElementById("cmvChartDica");
  const cards = [...document.querySelectorAll("#view .card")];
  const classif = cards.find((c) => /Classificação/.test(c.textContent) && !/Evolução/.test(c.textContent));
  const ultima = rola && rola.querySelector(".col:last-child");
  const rr = r(rola), ru = r(ultima), rc = r(classif);
  return {
    lateral: de.scrollWidth > de.clientWidth, sw: de.scrollWidth, cw: de.clientWidth,
    cols: rola ? rola.querySelectorAll(".col").length : 0,
    sobra: rola ? rola.scrollWidth > rola.clientWidth + 1 : false,
    dica: !!(dica && !dica.hidden && dica.offsetHeight),
    ultimaVisivel: !!(ru && rr && ru.left >= rr.left - 1 && ru.right <= rr.right + 1),
    classifInteira: !!(rc && rc.left >= -0.5 && rc.right <= de.clientWidth + 0.5),
    ladoALado: !!(rc && rr && rc.top < rr.bottom && rc.left > rr.right - 1),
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
    checa(m.dica === m.sobra, `${L}: aviso de deslizar ${m.dica ? "aparece sem" : "falta com"} contagens escondidas`);
    checa(m.classifInteira, `${L}: o cartão Classificação sai da tela`);
    if (movel) checa(!m.ladoALado, `${L}: Classificação deveria ficar embaixo do gráfico`);
    else { checa(m.ladoALado, `${L}: Classificação deveria ficar ao lado do gráfico`); checa(!m.sobra, `${L}: o gráfico rola no computador`); }
    if (nome === "mock") await pag.screenshot({ path: join(PRINTS, `cmv-celular-${largura}.png`) });
  }
  checa(!erros.length, `${largura}px: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("cmv-celular: FALHOU"); falhas.forEach((f) => console.log(" - " + f)); process.exit(1); }
console.log("cmv-celular: ok (Controle de CMV sem rolagem lateral em 375 e 390 px, com 3, 11 e 12 contagens; 1280 px igual)");
