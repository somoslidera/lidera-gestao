// Estoque → Posição: indicadores de saúde do estoque (#159).
//   1. card "Dias de estoque": valor do estoque CMV ÷ consumo médio diário (30 dias, a custo); a conta completa na dica;
//      menos de 7 dias de movimento mostra "—" com "histórico curto"; mesma base de consumo da coluna Cobertura;
//   2. faixa de alertas: "última contagem ... (há N dias)" dentro do prazo, "contagem atrasada: há N dias" (âmbar, com atalho
//      para a Contagem física) fora dele, e "nenhuma contagem física ainda" sem contagem.
// Dados fictícios: o preview padrão (contagem de hoje) e ?contagem=atrasada (contagem de 10 dias). 1280 e 390 px, relógio fixo.
//   python3 tools/preview_build.py && node tools/smoke/pos-saude.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio, HOJE_ISO } from "./_relogio.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml" };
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

// redesenha a Posição e lê o card e a faixa
const le = () => {
  estoqueTab = "contagem"; go("estoque"); viewEstoque();
  const card = document.querySelector("[data-pos-dias]");
  const faixa = document.getElementById("estPosStatus");
  const atr = faixa && faixa.querySelector("[data-cont-atrasada]");
  const prazo = faixa && faixa.querySelector("[data-cont-prazo]");
  return {
    achouCard: !!card, txt: card ? card.textContent.replace(/\s+/g, " ").trim() : "", attr: card ? card.getAttribute("data-pos-dias") : null,
    motivo: card ? card.getAttribute("data-pos-dias-motivo") : null, dica: card ? card.getAttribute("title") : "",
    faixa: faixa ? faixa.textContent.replace(/\s+/g, " ").trim() : "",
    atrasada: atr ? atr.getAttribute("data-cont-atrasada") : null, atrCor: atr ? getComputedStyle(atr).color : "", dentro: prazo ? prazo.getAttribute("data-cont-prazo") : null,
    lat: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
};
const diasAtras = (n) => { const d = new Date(HOJE_ISO + "T12:00:00"); d.setDate(d.getDate() - n); return d.toLocaleDateString("sv-SE"); };
const instala = (pg) => pg.evaluate((src) => { window.__le = eval("(" + src + ")"); }, le.toString());

for (const [L, opt] of [["1280", { viewport: { width: 1280, height: 800 } }], ["390", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const ctx = await nav.newContext(opt);
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  // ---- 1. restaurante fictício padrão: contagem de hoje, histórico de meses ----
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await instala(pag);
  const a = await pag.evaluate(() => window.__le());
  checa(a.achouCard, `${L}: o card "Dias de estoque" não apareceu`);
  checa(a.attr && +a.attr > 0 && a.motivo === "", `${L}: card sem número: attr=${a.attr} motivo=${a.motivo}`);
  checa(/Dias de estoque/.test(a.txt) && /dias/.test(a.txt) && /30 dias/.test(a.txt), `${L}: rótulo/janela ausentes no card: ${a.txt}`);
  checa(/Estoque CMV agora/.test(a.dica) && /÷/.test(a.dica) && /30/.test(a.dica) && /Entradas/.test(a.dica), `${L}: a dica não traz a conta completa: ${a.dica}`);
  // a conta do card bate com o cálculo único e com a base da coluna Cobertura
  const c = await pag.evaluate(() => {
    const itens = estoqueItens().filter((x) => ehInsumoCMV(x.ins));
    const valor = itens.reduce((s, x) => s + x.valorEstoque, 0);
    const r = estDiasEstoque(valor);
    const de = diasSoma(hojeISO(), -30), ids = new Set(itens.map((x) => x.ins.id));
    const qtdLivro = estMovs().filter((m) => ids.has(m.insumoId) && m.data >= de && estMovConsome(m)).reduce((s, m) => s - m.q, 0);
    const qtdCobertura = itens.reduce((s, x) => s + estConsumo(x.ins.id, 30).total, 0);
    return { dias: r.dias, valor, diario: r.diario, qtdLivro, qtdCobertura };
  });
  checa(c.dias != null && Math.abs(c.dias - +a.attr) < 0.01, `${L}: card ${a.attr} ≠ cálculo único ${c.dias}`);
  checa(Math.abs(c.valor / c.diario - c.dias) < 1e-6, `${L}: dias ≠ valor ÷ consumo diário`);
  checa(c.qtdLivro > 0 && Math.abs(c.qtdLivro - c.qtdCobertura) < 1e-6, `${L}: consumo do card (${c.qtdLivro}) ≠ consumo da coluna Cobertura (${c.qtdCobertura})`);
  // dentro do prazo: "(hoje)", sem alerta
  checa(a.dentro === "0" && a.atrasada == null && /última contagem/.test(a.faixa) && /hoje/.test(a.faixa), `${L}: contagem de hoje deveria estar dentro do prazo, sem alerta: ${a.faixa}`);
  checa(!a.lat, `${L}: rolagem lateral na Posição`);
  await pag.screenshot({ path: join(PRINTS, `pos-saude-${L}.png`) });

  // 7 dias ainda está no prazo; 8 dias vira alerta
  for (const [n, atrasa] of [[1, false], [7, false], [8, true]]) {
    const s = await pag.evaluate(([d]) => { DB.contagens.forEach((x) => { x.data = d; }); return window.__le(); }, [diasAtras(n)]);
    checa(atrasa ? s.atrasada === String(n) : s.dentro === String(n) && s.atrasada == null, `${L}: contagem de ${n} dia(s): ${atrasa ? "deveria alertar" : "não deveria alertar"} → ${s.faixa}`);
    checa(!atrasa || /contagem atrasada: há \d+ dias/.test(s.faixa), `${L}: texto do alerta (${n} dias): ${s.faixa}`);
    checa(atrasa || new RegExp(n === 1 ? "há 1 dia\\)" : `há ${n} dias\\)`).test(s.faixa), `${L}: "há N dias" ausente (${n}): ${s.faixa}`);
  }

  // ---- sem contagem nenhuma: a faixa convida a contar, como antes ----
  const sem = await pag.evaluate(() => { DB.contagens = []; return window.__le(); });
  checa(/nenhuma contagem física ainda/.test(sem.faixa) && sem.atrasada == null, `${L}: sem contagem a faixa deveria convidar a contar: ${sem.faixa}`);

  // ---- histórico curto: só os últimos 3 dias de movimento no livro → "—", sem estimar ----
  const curto = await pag.evaluate(() => { const de = diasSoma(hojeISO(), -2); DB.estoqueMov = DB.estoqueMov.filter((m) => m.data >= de); return window.__le(); });
  checa(curto.achouCard && curto.motivo === "curto" && curto.attr === "" && /—/.test(curto.txt) && /histórico curto/.test(curto.txt), `${L}: histórico curto deveria mostrar "—" e "histórico curto": ${curto.txt}`);
  checa(/menos de 7 dias/.test(curto.dica), `${L}: dica do histórico curto: ${curto.dica}`);
  checa(!curto.lat, `${L}: rolagem lateral com o card em "—"`);
  checa(!erros.length, `${L} erro de JS: ${erros.join(" | ")}`);
  await ctx.close();

  // ---- 2. restaurante fictício com contagem atrasada (?contagem=atrasada: a última tem 10 dias) ----
  const ctx2 = await nav.newContext(opt);
  await fixarRelogio(ctx2);
  const p2 = await ctx2.newPage();
  const erros2 = [];
  p2.on("pageerror", (e) => erros2.push(String(e)));
  await p2.goto(BASE + "/?contagem=atrasada", { waitUntil: "load" });   // demo: mock (padrão do preview) com a contagem de 10 dias
  await p2.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await instala(p2);
  const t = await p2.evaluate(() => window.__le());
  checa(t.atrasada === "10" && /contagem atrasada: há 10 dias/.test(t.faixa), `${L}: ?contagem=atrasada deveria mostrar "contagem atrasada: há 10 dias": ${t.faixa}`);
  checa(/245|rgb\(/.test(t.atrCor) && !/^rgb\(0, 0, 0\)$/.test(t.atrCor), `${L}: o alerta deveria ser âmbar (cor lida: ${t.atrCor})`);
  checa(!t.lat, `${L}: rolagem lateral com o alerta de contagem atrasada`);
  await p2.screenshot({ path: join(PRINTS, `pos-saude-atrasada-${L}.png`) });
  await p2.click("[data-cont-atrasada]");
  await p2.waitForTimeout(300);
  const tab = await p2.evaluate(() => estoqueTab);
  checa(tab === "contar", `${L}: o alerta deveria abrir a Contagem física (aba "contar"), abriu "${tab}"`);
  checa(!erros2.length, `${L} erro de JS (contagem atrasada): ${erros2.join(" | ")}`);
  await ctx2.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("pos-saude: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("pos-saude: ok (Dias de estoque com a conta na dica e \"—\" no histórico curto; contagem dentro do prazo, atrasada com atalho e sem contagem; 1280 e 390 px)");
