// Teste do layout de Configurações → Dados do negócio (#108): seções recolhidas com resumo do que está preenchido (sem
// aviso nem obrigação), índice lateral fixo no computador e seletor "Ir para a seção" no celular, "Abrir todas", campos
// de valor em 3 por linha no computador e 1 por linha no celular, e o Salvar por seção continua valendo.
// Sem rolagem lateral e sem erro de JS, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node dados-negocio-layout.mjs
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
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
function checa(cond, msg) { if (!cond) falhas.push(msg); }
const cel = (l) => l < 600;
const sobra = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function abrir(largura, url) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel(largura) ? 844 : 900 }, hasTouch: cel(largura) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + (url || "/"), { waitUntil: "load" });   // demo: mock por padrão; quem chama passa ?vazio=1 quando quer a base vazia
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(2500);
  return { ctx, pag, erros, banco };
}
async function fechar(s, rot) {
  checa(!s.erros.length, `${rot}: erro de JavaScript: ${s.erros[0]}`);
  checa(!s.banco.length, `${rot}: requisição ao Supabase: ${s.banco[0]}`);
  await s.ctx.close();
}

const sec = (pag, id) => pag.locator(`#dn_${id}`);
async function digitar(pag, sel, txt) { const l = pag.locator(sel).first(); await l.click(); await l.fill(""); await l.type(txt, { delay: 5 }); }

const vis = (pag, sel) => pag.locator(sel).first().isVisible();

async function pagina(largura, url) {
  const rot = `${largura}${url ? " base vazia" : ""}`;
  const s = await abrir(largura, url); const { pag } = s;
  await pag.evaluate(() => dnAbrir()); await pag.waitForTimeout(400);
  const e = await pag.evaluate(() => ({
    n: document.querySelectorAll("#view .dn-sec").length,
    abertas: document.querySelectorAll("#view .dn-sec.dn-aberta").length,
    corpoVisivel: [...document.querySelectorAll("#view .dn-corpo")].filter((c) => c.offsetParent !== null).length,
    resumos: [...document.querySelectorAll("#view [data-dn-res]")].map((r) => r.textContent),
    pontos: document.querySelectorAll("#view .dn-sec .dn-pt.on").length,
    obrigacao: /obrigat[óo]ri[ao]s?:|preencha agora|faltam/i.test(document.getElementById("dn_page").textContent.replace("nada aqui é obrigatório", "")),
  }));
  checa(e.n === 16 && e.abertas === 0 && e.corpoVisivel === 0, `${rot}: seções deviam vir recolhidas (${JSON.stringify({ n: e.n, abertas: e.abertas, vis: e.corpoVisivel })})`);
  checa(e.resumos.length === 16 && e.resumos.every((t) => /^(Nada preenchido|\d+ (item|itens|preenchidos?))$/.test(t)), `${rot}: resumo de cada seção (${JSON.stringify(e.resumos)})`);
  checa(!e.obrigacao, `${rot}: a página cobra preenchimento`);
  if (url) checa(e.resumos.filter((t) => t === "Nada preenchido").length >= 8, `${rot}: base vazia devia mostrar "Nada preenchido" (${JSON.stringify(e.resumos)})`);
  else checa(e.pontos >= 10, `${rot}: demo devia ter seções preenchidas (${e.pontos})`);

  // navegação: índice lateral no computador, seletor no celular
  const rail = await vis(pag, ".dn-rail"), sel = await vis(pag, "#dn_ir");
  if (cel(largura)) checa(!rail && sel, `${rot}: celular devia ter só o seletor (rail=${rail} sel=${sel})`);
  else if (!url) checa(rail && !sel, `${rot}: computador devia ter o índice lateral e não o seletor (rail=${rail} sel=${sel})`);
  if (rail) {
    const r = await pag.locator(".dn-rail").boundingBox(); const m = await pag.locator(".dn-main").boundingBox();
    checa(r.x + r.width <= m.x + 1, `${rot}: índice lateral por cima das seções`);
    await pag.locator('[data-dn-rail="veiculos"]').click(); await pag.waitForTimeout(300);
    const ir = await pag.evaluate(() => { const b = document.getElementById("dn_veiculos"), r = b.getBoundingClientRect(); return { aberta: b.classList.contains("dn-aberta"), topo: r.top >= -2 && r.top < innerHeight / 2 }; });
    checa(ir.aberta && ir.topo, `${rot}: o índice não abriu e levou a Veículos (${JSON.stringify(ir)})`);
  } else {
    await pag.selectOption("#dn_ir", "veiculos"); await pag.waitForTimeout(300);
    checa(await pag.evaluate(() => document.getElementById("dn_veiculos").classList.contains("dn-aberta")), `${rot}: o seletor não abriu Veículos`);
  }

  // abrir/recolher pelo cabeçalho; só uma seção abre
  await pag.locator("#dn_utilidades .dn-head").click(); await pag.waitForTimeout(200);
  checa(await pag.evaluate(() => { const h = document.querySelector("#dn_utilidades .dn-head"); return h.getAttribute("aria-expanded") === "true" && document.querySelector("#dn_utilidades .dn-corpo").offsetParent !== null; }), `${rot}: o cabeçalho não abriu Utilidades`);
  // campos de valor: 3 por linha no computador, 1 no celular
  const tops = await pag.evaluate(() => [...document.querySelectorAll("#dn_utilidades .dn-body .field")].map((f) => Math.round(f.getBoundingClientRect().top)));
  const porLinha = tops.filter((t) => t === tops[0]).length;
  const esperado = cel(largura) ? 1 : (await vis(pag, ".dn-rail") ? 3 : 2);
  checa(tops.length === 6 && porLinha >= esperado && (cel(largura) ? porLinha === 1 : true), `${rot}: campos de Utilidades por linha = ${porLinha}, esperado ${esperado} (${tops})`);
  await pag.locator("#dn_utilidades .dn-head").click(); await pag.waitForTimeout(200);
  checa(await pag.evaluate(() => document.querySelector("#dn_utilidades .dn-corpo").offsetParent === null), `${rot}: o segundo clique não recolheu Utilidades`);

  // editar marca "Não salvo" no cabeçalho e no índice; Salvar limpa; o resumo acompanha
  if (!url) {
    await pag.locator("#dn_imovel .dn-head").click(); await pag.waitForTimeout(150);
    await digitar(pag, '#dn_imovel [data-p="fin.imovel.aluguel"]', "700000");
    const d = await pag.evaluate(() => ({ cab: !document.querySelector("#dn_imovel [data-dn-sujo]").hidden, ponto: document.querySelector("#dn_imovel .dn-pt").classList.contains("sujo") }));
    checa(d.cab && d.ponto, `${rot}: seção alterada sem a marca "Não salvo" (${JSON.stringify(d)})`);
    await pag.locator("#dn_imovel .dn-head").click(); await pag.waitForTimeout(150);
    checa(await pag.evaluate(() => document.getElementById("dn_imovel").classList.contains("dn-aberta")), `${rot}: seção com alteração não salva recolheu e escondeu o Salvar`);
    await pag.click("#dn_imovel [data-dn-salvar]"); await pag.waitForTimeout(300);
    const dep = await pag.evaluate(() => ({ db: DB.fin.imovel.aluguel, cab: document.querySelector("#dn_imovel [data-dn-sujo]").hidden, bt: document.querySelector("#dn_imovel [data-dn-salvar]").disabled }));
    checa(dep.db === 7000 && dep.cab && dep.bt, `${rot}: Salvar do Imóvel (${JSON.stringify(dep)})`);
  } else {
    await pag.click("#dn_todas"); await pag.waitForTimeout(200);
    checa(await pag.evaluate(() => document.querySelectorAll("#view .dn-sec.dn-aberta").length === 16 && document.getElementById("dn_todas").textContent === "Recolher todas"), `${rot}: "Abrir todas" não abriu as 16`);
    await pag.click("#dn_todas"); await pag.waitForTimeout(200);
    checa(await pag.evaluate(() => document.querySelectorAll("#view .dn-sec.dn-aberta").length === 0), `${rot}: "Recolher todas" não recolheu`);
    await pag.locator("#dn_equipamentos .dn-head").click(); await pag.locator("#dn_equipamentos").locator("button", { hasText: "Adicionar equipamento" }).click(); await pag.waitForTimeout(200);
    checa(await pag.evaluate(() => document.querySelector("#dn_equipamentos .dn-pt").classList.contains("sujo")), `${rot}: adicionar item não marcou a seção como não salva`);
  }
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral (${await sobra(pag)}px)`);
  await pag.screenshot({ path: join(PRINTS, `dados-negocio-layout${url ? "-vazio" : ""}-${largura}.png`) });
  await fechar(s, rot);
}

for (const l of [1280, 390]) { await pagina(l); await pagina(l, "/?vazio=1"); }
await nav.close();
srv.close();
if (falhas.length) { console.error("dados-negocio-layout: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`dados-negocio-layout: ok (prints em ${PRINTS})`);
