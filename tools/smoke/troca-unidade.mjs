// Teste da embalagem por linha no lançamento de nota (#152):
// - nota de TROCA com 3 UN de um produto que a casa compra em "pacote com 12 un" (?nota=troca do preview):
//   o seletor de embalagem aparece na linha, a quantidade final ("= 36 un") fica visível antes de lançar,
//   o aviso em destaque sugere unidade avulsa e, com 1 clique, a linha passa a "= 3 un"; ao lançar, entram 3 no estoque,
//   o custo médio não muda e a embalagem lembrada do produto continua pacote com 12;
// - nota de COMPRA em PCT continua convertendo (2 PCT = 24 un), sem aviso;
// - sugestão pelo uCom: compra com uCom UN ou CX e embalagem lembrada "pacote" mostra o aviso, mas a conta continua a de hoje até alguém escolher.
// Roda contra o _site/ (sem banco), em 1280 e 390 px. Grava prints em prints/troca-unidade-<largura>.png.
//
//   python3 ../preview_build.py && node troca-unidade.mjs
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
function checa(cond, msg) { if (!cond) falhas.push(msg); return cond; }
const ID = "mock-guarana-lata";

async function rodar(largura) {
  const L = `${largura}px`;
  const ctx = await nav.newContext(largura < 600
    ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.accept());

  // 1) nota de troca pelo endereço do preview
  await pag.goto(BASE + "/?nota=troca", { waitUntil: "load" });   // demo: mock (padrão do preview)
  const abriu = await pag.waitForSelector(".lm-emb-sel", { timeout: 15000 }).then(() => true).catch(() => false);
  if (!checa(abriu, `${L}: ?nota=troca não abriu a nota com o seletor de embalagem`)) { await ctx.close(); return; }
  await pag.waitForTimeout(300);
  const antes = await pag.evaluate((id) => {
    const ins = DB.insumos[id]; const r = lancDraft[0]; const w = document.getElementById("lm_embw_0");
    const sel = w && w.querySelector(".lm-emb-sel"); const aviso = w && w.querySelector(".lm-emb-aviso");
    const vis = (el) => !!el && el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== "hidden";
    return { tipo: lmTipoNota, vinc: r && r.insumoId, uni: ins && ins.uni, emb: ins && [ins.embNome, ins.embQtd], cmp: estCustoAtual(ins), saldo: +ins.estoqueAtual || 0,
      sel: sel && sel.value, opcoes: sel ? [...sel.options].map((o) => o.value) : [], selVis: vis(sel),
      texto: w ? w.innerText.replace(/\s+/g, " ") : "", avisoVis: vis(aviso), lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  }, ID);
  checa(antes.tipo === "troca", `${L}: a nota não veio como troca (${antes.tipo})`);
  checa(antes.vinc === ID, `${L}: o item não foi vinculado ao produto com embalagem (${antes.vinc})`);
  checa(antes.selVis, `${L}: o seletor de embalagem não está visível`);
  checa(antes.sel === "lemb" && antes.opcoes.includes("avulsa") && antes.opcoes.includes("outra"), `${L}: opções do seletor ${JSON.stringify(antes)}`);
  checa(/= 36 un/.test(antes.texto), `${L}: a quantidade final (36 un com o pacote) não aparece antes de lançar: "${antes.texto}"`);
  checa(antes.avisoVis && /3 UN/.test(antes.texto) && /pacote com 12/.test(antes.texto), `${L}: sem o aviso "a nota diz 3 UN; pacote com 12": "${antes.texto}"`);
  checa(!antes.lateral, `${L}: rolagem lateral com a nota aberta`);
  const foto = async (nome) => {
    if (largura < 600) await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; const el = document.getElementById("lm_embw_0"); if (el) el.scrollIntoView({ block: "center" }); });
    await pag.waitForTimeout(150);
    await pag.screenshot({ path: join(PRINTS, nome), fullPage: false });
  };
  await foto(`troca-unidade-${largura}.png`);

  // 2) um clique: unidade avulsa
  await pag.click("#lm_embw_0 .lm-emb-avulsa");
  await pag.waitForTimeout(200);
  const depois = await pag.evaluate((id) => {
    const w = document.getElementById("lm_embw_0"); const sel = w.querySelector(".lm-emb-sel"); const ins = DB.insumos[id];
    return { sel: sel.value, texto: w.innerText.replace(/\s+/g, " "), aviso: !!w.querySelector(".lm-emb-aviso"), emb: [ins.embNome, ins.embQtd], qi: lmQtdNaUnidade(lancDraft[0], ins) };
  }, ID);
  checa(depois.sel === "avulsa" && depois.qi === 3 && /= 3 un/.test(depois.texto) && !depois.aviso, `${L}: depois do clique em unidade avulsa ${JSON.stringify(depois)}`);
  checa(depois.emb[0] === "pacote" && depois.emb[1] === 12, `${L}: a embalagem lembrada mudou só por escolher na nota ${JSON.stringify(depois.emb)}`);
  await foto(`troca-unidade-${largura}-avulsa.png`);

  // 3) lançar: entram 3 no estoque, custo médio igual, embalagem lembrada igual
  const lanc = await pag.evaluate((id) => {
    const n0 = DB.lancamentos.length; lancarModalSalvar();
    const nv = DB.lancamentos.slice(n0).find((l) => l.insumoId === id);
    const movs = nv ? DB.estoqueMov.filter((m) => m.refId === nv.id) : [];
    const ins = DB.insumos[id];
    return { nv: nv && { tipoNota: nv.tipoNota, embNome: nv.embNome, embQtd: nv.embQtd, valor: nv.valor }, ent: movs.filter((m) => m.tipo === "entrada").map((m) => m.q), cmp: estCustoAtual(ins), emb: [ins.embNome, ins.embQtd] };
  }, ID);
  checa(lanc.nv && lanc.nv.tipoNota === "troca" && lanc.nv.valor === 0, `${L}: lançamento de troca ${JSON.stringify(lanc.nv)}`);
  checa(JSON.stringify(lanc.ent) === "[3]", `${L}: a entrada no estoque deveria ser 3, foi ${JSON.stringify(lanc.ent)}`);
  checa(Math.abs(lanc.cmp - antes.cmp) < 0.0001, `${L}: o custo médio mudou na troca (${antes.cmp} → ${lanc.cmp})`);
  checa(lanc.emb[0] === "pacote" && lanc.emb[1] === 12, `${L}: a embalagem lembrada mudou ao lançar ${JSON.stringify(lanc.emb)}`);
  checa(lanc.nv && lanc.nv.embQtd === 1, `${L}: o lançamento não guardou a unidade avulsa (embQtd=${lanc.nv && lanc.nv.embQtd})`);

  // 4) compra normal em pacote (PCT) e sugestão pelo uCom (UN, CX)
  const compra = await pag.evaluate((id) => {
    const linha = (u, uni) => Object.assign(lmBlank(), { fromIA: true, insumoId: id, desc: "Guaraná lata 350 ml", descOrig: "GUARANA LATA 350ML", grupo: "CMV", sub: "Bebidas",
      fornecedor: "Bebidas Exemplo", nf: "8" + Math.floor(Math.random() * 9000 + 1000), qtd: 2, vun: 38.4, vunStr: "38,40", uni, _uCom: u });
    const caso = (u, uni) => {
      lancarModal(); lmTipoSet("compra"); lancDraft = [linha(u, uni)]; renderLmRows();
      const w = document.getElementById("lm_embw_0");
      return { texto: w ? w.innerText.replace(/\s+/g, " ") : "", aviso: !!(w && w.querySelector(".lm-emb-aviso")), qi: lmQtdNaUnidade(lancDraft[0], DB.insumos[id]) };
    };
    const un = caso("UN", "un"), cx = caso("CX", "CX"), pct = caso("PCT", "PCT");
    const n0 = DB.lancamentos.length; const s0 = +DB.insumos[id].estoqueAtual || 0; lmParcPerguntou = true; lancarModalSalvar();   // "é parcelada?": smoke próprio
    const nv = DB.lancamentos.slice(n0).find((l) => l.insumoId === id);
    const ent = nv ? DB.estoqueMov.filter((m) => m.refId === nv.id && m.tipo === "entrada").map((m) => m.q) : [];
    return { un, cx, pct, ent, delta: (+DB.insumos[id].estoqueAtual || 0) - s0, emb: [DB.insumos[id].embNome, DB.insumos[id].embQtd] };
  }, ID);
  checa(compra.pct.qi === 24 && /= 24 un/.test(compra.pct.texto) && !compra.pct.aviso, `${L}: compra em PCT deixou de converter como antes ${JSON.stringify(compra.pct)}`);
  checa(JSON.stringify(compra.ent) === "[24]" && compra.delta === 24, `${L}: compra em PCT deveria entrar 24 no estoque ${JSON.stringify(compra)}`);
  checa(compra.un.aviso && compra.un.qi === 24 && /2 UN/.test(compra.un.texto), `${L}: compra com uCom UN e pacote lembrado deveria avisar (sem mudar a conta) ${JSON.stringify(compra.un)}`);
  checa(compra.cx.aviso && /2 CX/.test(compra.cx.texto), `${L}: compra com uCom CX e pacote lembrado deveria avisar ${JSON.stringify(compra.cx)}`);
  checa(compra.emb[0] === "pacote" && compra.emb[1] === 12, `${L}: a embalagem lembrada mudou na compra ${JSON.stringify(compra.emb)}`);

  checa(!erros.length, `${L}: erro de JS: ${erros.join(" | ")}`);
  checa(!banco.length, `${L}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}

try {
  for (const w of [1280, 390]) await rodar(w);
} finally {
  await nav.close(); srv.close();
}
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: troca em unidade avulsa, compra em pacote e sugestão pelo uCom (1280 e 390 px)");
