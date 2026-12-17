// Financeiro › Conciliação com PDV integrado: a venda já entra pelo PDV, então a entrada do banco só pode ser CASADA com ela.
// O extrato não cria receita (duplicaria a venda): a linha de entrada não tem "Lançar", a janela Escolher não tem
// "Criar lançamento", o lote deixa as entradas de fora, e casar com a venda do PDV concilia sem criar nada. Despesa e
// entrada de antes da integração continuam como sempre. Roda no extrato fictício do preview (?conc=pdv), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node conc-pdv.mjs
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

async function abrir(largura, query) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/" + query, { waitUntil: "load" });   // demo: mock (restaurante fictício com extrato; ?conc=pdv liga o PDV integrado)
  await pag.waitForFunction(() => window.__concPreview && typeof go === "function" && document.getElementById("topActions"), null, { timeout: 20000 }).catch(() => {});
  await pag.waitForTimeout(500);
  await pag.evaluate(() => { finTab = "conc"; go("financeiro"); });
  await pag.waitForFunction(() => document.querySelectorAll("#conc_lista .conc-row").length > 0, null, { timeout: 20000 }).catch(() => {});
  await pag.evaluate(() => { concState.lim = 500; concRender(); });
  return { ctx, pag, erros, banco };
}
// o que cada linha pendente oferece: {id, valor, data, botoes[], texto}
const linhas = (pag) => pag.evaluate(() => Array.from(document.querySelectorAll("#conc_lista .conc-row")).map((r) => { const t = concTx(r.dataset.tx) || {}; return { id: r.dataset.tx, valor: +t.valor, data: t.data, pend: !t.conc_tipo && !concState.prob[r.dataset.tx], botoes: Array.from(r.querySelectorAll(".conc-acoes button")).map((b) => b.innerText.trim()), texto: r.querySelector(".conc-flow").innerText }; }));

async function comPdv(largura) {
  const { ctx, pag, erros, banco } = await abrir(largura, "?conc=pdv");
  const desde = await pag.evaluate(() => concPdvDesde());
  checa(/^\d{4}-\d{2}-\d{2}$/.test(desde), `${largura}: a demo com PDV não tem venda do PDV (concPdvDesde = "${desde}")`);
  const L = (await linhas(pag)).filter((l) => l.pend);
  const entradasDepois = L.filter((l) => l.valor > 0 && l.data >= desde), entradasAntes = L.filter((l) => l.valor > 0 && l.data < desde), saidas = L.filter((l) => l.valor < 0);
  checa(entradasDepois.length >= 6, `${largura}: esperava ao menos 6 entradas pendentes depois da integração (${entradasDepois.length})`);
  checa(entradasAntes.length >= 1, `${largura}: esperava ao menos 1 entrada de antes da integração`);
  // 1) nenhuma entrada de depois da integração oferece Lançar; todas oferecem casar
  const comLancar = entradasDepois.filter((l) => l.botoes.includes("Lançar"));
  checa(!comLancar.length, `${largura}: ${comLancar.length} entrada(s) com PDV integrado ainda oferecem Lançar`);
  checa(entradasDepois.every((l) => l.botoes.some((b) => /^(Escolher|Outra|Conciliar)$/.test(b))), `${largura}: entrada sem caminho para casar com a venda do PDV`);
  const semCorr = entradasDepois.filter((l) => /sem correspondência/.test(l.texto));
  checa(semCorr.length >= 1 && semCorr.every((l) => /A receita entra pelo PDV Demo/.test(l.texto)), `${largura}: a entrada sem correspondência não explica que a receita entra pelo PDV`);
  checa(semCorr.every((l) => l.botoes[0] === "Escolher"), `${largura}: na entrada travada, o primeiro botão deveria ser Escolher (${(semCorr[0] || {}).botoes})`);
  // 2) despesa e entrada de antes da integração continuam podendo lançar
  checa(saidas.filter((l) => /sem correspondência/.test(l.texto)).every((l) => l.botoes.includes("Lançar")) && saidas.some((l) => l.botoes.includes("Lançar")), `${largura}: despesa perdeu o Lançar`);
  checa(entradasAntes.filter((l) => /sem correspondência/.test(l.texto)).every((l) => l.botoes.includes("Lançar")), `${largura}: entrada de antes da integração perdeu o Lançar`);
  // 3) Escolher numa entrada travada: sem "Criar lançamento"; a venda do PDV aparece para casar
  const alvo = semCorr.find((l) => Math.abs(l.valor - 987.65) < 0.01) || semCorr[0];
  if (alvo) {
    await pag.locator(`#conc_lista .conc-row[data-tx="${alvo.id}"] .conc-acoes button`, { hasText: /^Escolher$/ }).click();
    await pag.waitForSelector("#conc_ops", { timeout: 5000 }).catch(() => {});
    checa(await pag.locator("#conc_criar").count() === 0, `${largura}: a janela Escolher de uma entrada com PDV integrado oferece Criar lançamento`);
    await pag.fill("#conc_esc_q", "PDV Demo"); await pag.waitForTimeout(250);
    const ops = await pag.evaluate(() => (document.getElementById("conc_ops") || {}).innerText || "");
    checa(/Vendas PDV Demo/.test(ops) && /Casar/.test(ops), `${largura}: as vendas do PDV não aparecem para casar: ${ops.slice(0, 160)}`);
    await pag.fill("#conc_esc_q", "zzzzqqq"); await pag.waitForTimeout(250);
    checa(await pag.locator("#conc_ops_pdv").count() === 1, `${largura}: busca sem resultado não explica que daqui não se cria receita`);
    if (largura < 600) await pag.screenshot({ path: join(PRINTS, "conc-pdv-escolher-390.png") });
    await pag.evaluate(() => closeModal());
  }
  // 4) forçar o Lançar pela função: recusa com aviso, sem janela e sem lançamento
  const antes = await pag.evaluate(() => DB.lancamentos.length);
  if (alvo) {
    await pag.evaluate((id) => concLancar(id), alvo.id); await pag.waitForTimeout(200);
    checa(await pag.locator("#cl_valor").count() === 0, `${largura}: concLancar abriu a janela numa entrada com PDV integrado`);
    const aviso = await pag.evaluate(() => document.body.innerText);
    checa(/Lançar esta entrada pelo extrato duplicaria a venda/.test(aviso), `${largura}: recusou o Lançar sem avisar o motivo`);
  }
  // 5) lote: marca tudo o que está pendente; nenhuma entrada de depois da integração entra em "Lançar no DRE"
  await pag.evaluate(() => { (concState.visiveis || []).forEach((id) => { const t = concTx(id); if (t && !t.conc_tipo && !concState.prob[id]) concState.sel[id] = true; }); concRender(); });
  const plano = await pag.evaluate((d) => { const p = concLotePlano(); return { recLanc: p.lancar.filter((x) => +x.t.valor > 0 && x.t.data >= d).length, foraPdv: p.fora.filter((x) => /a receita entra pelo PDV Demo/.test(x.motivo)).length, despLanc: p.lancar.filter((x) => +x.t.valor < 0).length }; }, desde);
  checa(plano.recLanc === 0, `${largura}: o lote ia lançar ${plano.recLanc} receita(s) com PDV integrado`);
  checa(plano.foraPdv >= 6, `${largura}: o lote não deixou as entradas de fora com o motivo do PDV (${plano.foraPdv})`);
  checa(plano.despLanc >= 1, `${largura}: o lote deixou de lançar a despesa com categoria aprendida`);
  await pag.click("#conc_lote_ok"); await pag.waitForSelector("#conc_lote_resumo", { timeout: 5000 }).catch(() => {});
  const resumo = await pag.evaluate(() => (document.getElementById("conc_lote_resumo") || {}).innerText || "");
  checa(/a receita entra pelo PDV Demo: case com as vendas do dia/.test(resumo), `${largura}: o resumo do lote não mostra o motivo do PDV`);
  if (largura >= 600) await pag.screenshot({ path: join(PRINTS, "conc-pdv-lote-1280.png") });
  await pag.click("#conc_lote_confirma"); await pag.waitForTimeout(500);
  const criadas = await pag.evaluate((d) => DB.lancamentos.filter((l) => l.fromBanco && grupoTipo(l.grupo) === "receita" && l.data >= d).length, desde);
  checa(criadas === 0, `${largura}: o lote criou ${criadas} receita(s) a partir do extrato com PDV integrado`);
  // 6) casar a entrada do banco com a venda do PDV: concilia e não cria nada
  await pag.evaluate(() => { concState.sel = {}; concRender(); });
  const par = await pag.evaluate(() => { const l = DB.lancamentos.find((x) => x.id === "prev-pdv-d3"); return l && l.conc ? { tx: l.conc.tx, tipo: (concTx(l.conc.tx) || {}).conc_tipo } : null; });
  checa(!!par && par.tipo === "lanc", `${largura}: a entrada de mesmo valor não foi casada com a venda do PDV (${JSON.stringify(par)})`);
  const receitasPdv = await pag.evaluate(() => DB.lancamentos.filter((l) => l.fromPdvLegal).length);
  checa(receitasPdv === 12, `${largura}: as vendas do PDV mudaram de quantidade (${receitasPdv})`);
  const receitasDoExtrato = await pag.evaluate((d) => DB.lancamentos.filter((l) => l.fromBanco && grupoTipo(l.grupo) === "receita" && l.data >= d).length, desde);
  checa(receitasDoExtrato === 0, `${largura}: sobrou ${receitasDoExtrato} receita criada pelo extrato depois da integração (antes do teste: ${antes} lançamentos)`);

  const lateral = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!lateral, `${largura}: rolagem lateral na Conciliação`);
  const cortadas = await pag.evaluate(() => Array.from(document.querySelectorAll("#conc_lista .conc-acoes button")).filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.right > window.innerWidth + 1 || r.left < -1); }).length);
  checa(!cortadas, `${largura}: ${cortadas} botão(ões) de ação cortados`);
  await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; const r = document.querySelector("#conc_lista .conc-pdv"); if (r) r.closest(".conc-row").scrollIntoView({ block: "start" }); window.scrollBy(0, -140); });
  await pag.waitForTimeout(200);
  await pag.screenshot({ path: join(PRINTS, `conc-pdv-${largura}.png`) });
  checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`);
  checa(!banco.length, `${largura}: chamou o banco: ${banco.slice(0, 3).join(", ")}`);
  await ctx.close();
}

// sem PDV integrado nada muda: toda entrada sem correspondência continua oferecendo Lançar, e Escolher oferece Criar lançamento
async function semPdv(largura) {
  const { ctx, pag, erros } = await abrir(largura, "");
  checa((await pag.evaluate(() => concPdvDesde())) === "", `${largura}: a demo sem PDV tem venda de PDV`);
  const L = (await linhas(pag)).filter((l) => l.pend && l.valor > 0 && /sem correspondência/.test(l.texto));
  checa(L.length >= 6 && L.every((l) => l.botoes.includes("Lançar")), `${largura}: sem PDV integrado, entrada sem correspondência perdeu o Lançar`);
  checa(!(await linhas(pag)).some((l) => /A receita entra pelo/.test(l.texto)), `${largura}: sem PDV integrado, a tela fala em PDV`);
  if (L[0]) { await pag.locator(`#conc_lista .conc-row[data-tx="${L[0].id}"] .conc-acoes button`, { hasText: /^Escolher$/ }).click(); await pag.waitForSelector("#conc_ops", { timeout: 5000 }).catch(() => {}); checa(await pag.locator("#conc_criar").count() === 1, `${largura}: sem PDV integrado, Escolher perdeu o Criar lançamento`); }
  checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`);
  await ctx.close();
}

for (const l of [1280, 390]) await comPdv(l);
await semPdv(1280);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: com PDV integrado a Conciliação casa a entrada com a venda do PDV e não cria receita; sem PDV nada muda (1280 e 390)");
