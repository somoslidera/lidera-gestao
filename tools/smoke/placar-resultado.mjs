// Teste do placar do cliente, fase 2 (#535): camada de resultado no cockpit da Gestão de projetos, com o Painel Lidera fictício
// (?painel=gestao), em 1280 e 390 px, com o relógio congelado (o kpis.hist fictício é montado a partir de hoje):
//  - Coluna "Resultado" na Lista (tabela no computador, cartão no celular): CMV × alvo e margem × régua do último mês fechado, com a seta
//    de tendência dos 3 últimos meses. Cliente com pendência de dados (kpis.saude.total > 0) mostra "número não confiável"; sem kpis.hist, "—".
//  - Novos motivos de situação no gpInfo: o cliente em queda (CMV subindo 3 meses, 4 p.p. acima do alvo) vira Crítico com
//    "CMV 4 p.p. acima do alvo" e "3 meses piorando"; o em melhora e o não confiável não ganham motivo de resultado.
//  - Indicador "Fora da régua" que filtra ao clicar (no celular, também o filtro "Resultado do mês" na folha) e a ordem "Maior desvio da régua".
//  - Resumo do cliente: "Resultado do último mês fechado" com a comparação Entrada no PLL × último mês.
//  - Sem rolagem lateral, sem erro de JavaScript e sem chamada ao banco.
// Prints em prints/placar-resultado-*.png.
//
//   python3 ../preview_build.py && node placar-resultado.mjs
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

const QUEDA = "Restaurante Demo Brasa", MELHORA = "Pizzaria Exemplo", NAOCONF = "Cantina Fictícia", SEMHIST = "Buffet Modelo";

async function rodar(largura) {
  const cel = largura < 600, rot = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, hasTouch: cel });
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?painel=gestao", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício (6 clientes), na Gestão
  await pag.waitForTimeout(2800);
  await pag.evaluate(() => { GP = Object.assign({}, GP_DEF, { view: "tabela", ord: "nome" }); gpPersist(); renderGestao(); });
  await pag.waitForTimeout(500);
  const sobra = () => pag.evaluate(() => { const s = document.getElementById("adminScreen"); return Math.max(s.scrollWidth - s.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth); });

  // situação e motivos (gpInfo)
  const info = await pag.evaluate(() => gpCarteira().map((i) => ({ nome: i.o.nome, sit: i.sit, motivos: i.motivos.map((m) => m.t), res: { tem: i.res.tem, naoConf: i.res.naoConf, tend: i.res.tend, fora: i.res.fora } })));
  const de = (n) => info.find((i) => i.nome === n) || { motivos: [], res: {} };
  const q = de(QUEDA), m = de(MELHORA), nc = de(NAOCONF), sh = de(SEMHIST);
  checa(q.sit === "critico", `${rot}: cliente em queda deveria ser Crítico (${q.sit})`);
  checa(q.motivos.includes("CMV 4 p.p. acima do alvo"), `${rot}: motivo "CMV 4 p.p. acima do alvo" (${q.motivos.join(" | ")})`);
  checa(q.motivos.includes("3 meses piorando"), `${rot}: motivo "3 meses piorando" (${q.motivos.join(" | ")})`);
  checa(q.res.tend === "piorando", `${rot}: tendência do cliente em queda (${q.res.tend})`);
  const deRes = (ms) => ms.filter((t) => /CMV|margem|piorando|sem lançamentos/.test(t));
  checa(m.res.tem && m.res.tend === "melhorando" && !m.res.fora, `${rot}: cliente em melhora (${JSON.stringify(m.res)})`);
  checa(deRes(m.motivos).length === 0, `${rot}: cliente em melhora sem motivo de resultado (${m.motivos.join(" | ")})`);
  checa(nc.res.naoConf && deRes(nc.motivos).length === 0, `${rot}: não confiável sem motivo de resultado (${nc.motivos.join(" | ")})`);
  checa(!sh.res.tem && deRes(sh.motivos).length === 0, `${rot}: sem hist, sem resultado (${JSON.stringify(sh.res)})`);

  // coluna / cartão "Resultado"
  const cel_ = () => pag.evaluate(() => {
    const txt = (e) => (e ? e.textContent.replace(/\s+/g, " ").trim() : "");
    const linhas = [...document.querySelectorAll("#gp_res table.gp-tbl tbody tr, #gp_res .gp-card")];
    return { cab: [...document.querySelectorAll("#gp_res table.gp-tbl thead th")].map(txt), tabela: !!document.querySelector("#gp_res table.gp-tbl"),
      linhas: linhas.map((l) => ({ nome: txt(l.querySelector(".nm")), res: txt(l.querySelector("[data-gp-res]")), tipo: (l.querySelector("[data-gp-res]") || {}).dataset?.gpRes || "", tend: (l.querySelector("[data-gp-res-tend]") || {}).dataset?.gpResTend || "" })) };
  });
  let c = await cel_();
  if (!cel) checa(c.tabela && c.cab.some((t) => /^Resultado do mês fechado/.test(t)), `${rot}: coluna Resultado na tabela (${c.cab.join("|")})`);
  else checa(!c.tabela && c.linhas.length > 0, `${rot}: cartões no celular (${c.linhas.length})`);
  const lin = (n) => c.linhas.find((l) => l.nome === n) || {};
  checa(lin(QUEDA).tipo === "fora" && /CMV 34,0%/.test(lin(QUEDA).res) && /alvo 30%/.test(lin(QUEDA).res) && lin(QUEDA).tend === "piorando", `${rot}: célula do cliente em queda (${JSON.stringify(lin(QUEDA))})`);
  checa(lin(MELHORA).tipo === "ok" && lin(MELHORA).tend === "melhorando", `${rot}: célula do cliente em melhora (${JSON.stringify(lin(MELHORA))})`);
  checa(lin(NAOCONF).tipo === "naoconf" && /número não confiável/.test(lin(NAOCONF).res), `${rot}: célula não confiável (${JSON.stringify(lin(NAOCONF))})`);
  checa(lin(SEMHIST).tipo === "sem" && lin(SEMHIST).res === "—", `${rot}: célula sem hist (${JSON.stringify(lin(SEMHIST))})`);
  checa(await sobra() <= 1, `${rot}: rolagem lateral na Lista (${await sobra()} px)`);
  if (!cel) await pag.screenshot({ path: join(PRINTS, `placar-resultado-${largura}.png`) });

  // filtro "fora da régua": pelo chip/lista de filtros (computador) e pelo estado (celular, folha de baixo)
  // computador: o indicador "Fora da régua" (clicar filtra); celular: também o filtro "Resultado do mês" na folha de filtros
  const kpi = await pag.evaluate(() => { const b = [...document.querySelectorAll("#gp_kpis .gp-stat")].find((x) => /Fora da régua/.test(x.textContent)); return b ? b.querySelector(".v").textContent.trim() : null; });
  checa(kpi === "1", `${rot}: indicador "Fora da régua" com 1 cliente (${kpi})`);
  if (cel) checa(await pag.evaluate(() => !!document.querySelector("#gp_side #gpf_res")), `${rot}: filtro Resultado na folha de filtros`);
  await pag.evaluate(() => [...document.querySelectorAll("#gp_kpis .gp-stat")].find((x) => /Fora da régua/.test(x.textContent)).click());
  await pag.waitForTimeout(400);
  c = await cel_();
  const nomes = c.linhas.map((l) => l.nome);
  checa(nomes.includes(QUEDA) && !nomes.includes(MELHORA) && !nomes.includes(NAOCONF) && !nomes.includes(SEMHIST), `${rot}: filtro fora da régua (${nomes.join(" | ")})`);
  checa(await pag.evaluate(() => GP.res === "fora" && !!document.querySelector("#gp_kpis .gp-stat.on")), `${rot}: indicador ativo depois do clique`);
  await pag.evaluate(() => gpSet("res", ""));

  // ordem por desvio
  const temOrdem = await pag.evaluate(() => [...document.querySelectorAll("#gp_lay select.gp-fsel option")].some((o) => o.value === "desvio"));
  checa(temOrdem, `${rot}: ordem "Maior desvio da régua" no seletor`);
  await pag.evaluate(() => gpSet("ord", "desvio"));
  await pag.waitForTimeout(400);
  c = await cel_();
  const ord = c.linhas.map((l) => l.nome);
  checa(ord[0] === QUEDA && ord.indexOf(MELHORA) < ord.indexOf(SEMHIST) && ord.indexOf(MELHORA) < ord.indexOf(NAOCONF), `${rot}: ordem por desvio (${ord.join(" | ")})`);
  if (cel) {   // print em 390 px: os cartões na ordem por desvio, sem os avisos do painel por cima
    await pag.evaluate(() => { const t = document.getElementById("toastRoot"); if (t) t.style.display = "none"; const r = document.getElementById("gp_res"); if (r) { document.documentElement.style.scrollBehavior = "auto"; r.scrollIntoView({ block: "start" }); const s = document.getElementById("adminScreen"); if (s) s.scrollTop -= 130; window.scrollBy(0, -130); } });
    await pag.waitForTimeout(300);
    await pag.screenshot({ path: join(PRINTS, "placar-resultado-390.png") });
    await pag.evaluate(() => { const t = document.getElementById("toastRoot"); if (t) t.style.display = ""; });
  }
  await pag.evaluate(() => gpSet("ord", "nome"));

  // resumo do cliente: resultado e comparação com a entrada no PLL
  await pag.evaluate((n) => { const o = ADMIN_ORGS.find((x) => x.nome === n); gpAbrir(o.id, "projeto"); }, QUEDA);
  await pag.waitForTimeout(700);
  const fato = await pag.evaluate(() => { const f = document.querySelector("[data-gp-res-fact]"); return f ? f.textContent.replace(/\s+/g, " ").trim() : ""; });
  checa(/Resultado do último mês fechado/.test(fato) && /CMV 34,0%/.test(fato), `${rot}: resultado no resumo do cliente ("${fato}")`);
  checa(/Entrada no PLL \(\d{2}\/\d{4}\) × \d{2}\/\d{4}: CMV 29,7% → 34,0%/.test(fato), `${rot}: comparação com a entrada no PLL ("${fato}")`);
  checa(await sobra() <= 1, `${rot}: rolagem lateral no cliente (${await sobra()} px)`);

  checa(!erros.length, `${rot}: erros de JavaScript: ${erros.slice(0, 3).join(" / ")}`);
  checa(!banco.length, `${rot}: chamou o banco (${banco[0]})`);
  await ctx.close();
}

for (const largura of [1280, 390]) await rodar(largura);
await nav.close();
srv.close();
if (falhas.length) { console.error("placar-resultado: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("placar-resultado: ok");
