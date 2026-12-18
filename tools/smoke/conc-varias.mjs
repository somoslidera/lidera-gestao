// Financeiro › Conciliação: casar VÁRIAS linhas do banco com UMA venda. O PDV lança um total por dia e forma de pagamento;
// o banco credita esse total em várias linhas (cada PIX, cada bandeira do cartão). Marca as entradas, "Casar com uma venda",
// escolhe a venda: as linhas ficam ligadas a ela sem criar lançamento e sem mexer no valor (o DRE não muda). Casada em parte,
// a venda continua aparecendo só pelo que resta, e a linha que completa vira sugestão. Desfazer solta só a linha.
// Roda no extrato fictício do preview com PDV integrado (?conc=pdv), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node conc-varias.mjs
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

async function roda(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?conc=pdv", { waitUntil: "load" });   // demo: mock (restaurante fictício com extrato e PDV integrado; a venda chega em vários créditos)
  await pag.waitForFunction(() => window.__concPreview && typeof go === "function" && document.getElementById("topActions"), null, { timeout: 20000 }).catch(() => {});
  await pag.waitForTimeout(500);
  await pag.evaluate(() => { finTab = "conc"; go("financeiro"); });
  await pag.waitForFunction(() => document.querySelectorAll("#conc_lista .conc-row").length > 0, null, { timeout: 20000 }).catch(() => {});
  await pag.evaluate(() => { concState.lim = 500; concRender(); });
  const espera = (ms) => pag.waitForTimeout(ms);
  const ids = (pref) => pag.evaluate((p) => concState.dados.transacoes.filter((t) => String(t.complemento).indexOf(p) === 0).sort((a, b) => a.complemento < b.complemento ? -1 : 1).map((t) => t.id), pref);
  const marca = async (id, on = true) => { const c = pag.locator(`#conc_lista .conc-row[data-tx="${id}"] input[type=checkbox]`); await c.scrollIntoViewIfNeeded(); if (on) await c.check(); else await c.uncheck(); };
  const texto = (id) => pag.evaluate((i) => { const r = document.querySelector(`#conc_lista .conc-row[data-tx="${i}"]`); return r ? r.innerText.replace(/\s+/g, " ") : ""; }, id);
  const venda = (id) => pag.evaluate((i) => { const l = DB.lancamentos.find((x) => x.id === i); return l ? { valor: l.valor, conc: !!l.conc, fim: !!l.concFim, partes: (l.concPartes || []).map((p) => p.tx), soma: concPartesSoma(l), esperado: concEsperado(l), resta: concRestante(l) } : null; }, id);
  const abreFiltro = async (f) => { await pag.evaluate((x) => { concState.filtro = x; concState.lim = 500; concRender(); }, f); await espera(150); };
  const nLanc0 = await pag.evaluate(() => DB.lancamentos.length);

  const pixIds = await ids("PDVPIX-"), debIds = await ids("PDVDEB-");
  checa(pixIds.length === 3 && debIds.length === 3, `${largura}: a demo não trouxe os créditos em várias linhas (PIX ${pixIds.length}, débito ${debIds.length})`);
  const vPix0 = await venda("prev-pdv-p5"), vDeb0 = await venda("prev-pdv-d4");
  checa(vPix0 && vDeb0 && !vPix0.partes.length, `${largura}: vendas do PDV da demo não encontradas`);
  for (const id of pixIds) checa(/A receita entra pelo PDV Demo/.test(await texto(id)) && /Casar com uma venda/.test(await texto(id)), `${largura}: a linha de entrada não explica o caminho das várias linhas: ${(await texto(id)).slice(0, 200)}`);

  // 1) o botão só aparece com duas entradas ou mais, e some se houver saída marcada
  await marca(pixIds[0]);
  checa(await pag.locator("#conc_varias_btn").count() === 0, `${largura}: com uma linha marcada já aparece "Casar com uma venda"`);
  await marca(pixIds[1]); await marca(pixIds[2]);
  checa(await pag.locator("#conc_varias_btn").count() === 1, `${largura}: com três entradas marcadas não aparece "Casar com uma venda"`);
  const saida = await pag.evaluate(() => (concState.visiveis || []).find((id) => { const t = concTx(id); return t && !t.conc_tipo && +t.valor < 0 && !concState.prob[id]; }));
  if (saida) { await marca(saida); checa(await pag.locator("#conc_varias_btn").count() === 0, `${largura}: com uma saída marcada o botão continua`); await marca(saida, false); }
  const barra = await pag.evaluate(() => { const b = document.querySelector("#conc_lote .conc-lote"); const r = b.getBoundingClientRect(); return { dir: r.right, larg: window.innerWidth, cortados: Array.from(b.querySelectorAll("button")).filter((x) => { const q = x.getBoundingClientRect(); return q.right > window.innerWidth + 1 || q.left < -1; }).length }; });
  checa(!barra.cortados, `${largura}: botão cortado na barra do lote`);

  // 2) a janela: soma das linhas, a venda que fecha vem primeiro
  await pag.locator("#conc_varias_btn").scrollIntoViewIfNeeded(); await pag.click("#conc_varias_btn"); await pag.waitForSelector("#conc_v_ops", { timeout: 5000 }).catch(() => {});
  const jan = await pag.evaluate(() => ({ soma: (document.getElementById("conc_v_soma") || {}).innerText || "", primeira: (document.querySelector("#conc_v_ops .conc-v-op") || {}).innerText || "", n: document.querySelectorAll("#conc_v_ops .conc-v-op").length, ref: ((window._concVOps || [])[0] || { c: {} }).c.ref }));
  checa(jan.ref === "prev-pdv-p5", `${largura}: a venda que fecha com a soma não veio primeiro (${jan.ref})`);
  checa(/as linhas marcadas fecham a venda/.test(jan.primeira) && /Vendas PDV Demo/.test(jan.primeira), `${largura}: a primeira opção não diz que fecha: ${jan.primeira.slice(0, 200)}`);
  checa(jan.n >= 3, `${largura}: a janela deveria listar as outras vendas do PDV também (${jan.n})`);
  const fora = await pag.evaluate(() => Array.from(document.querySelectorAll("#modalRoot button")).filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.right > window.innerWidth + 1 || r.left < -1); }).length);
  checa(!fora, `${largura}: ${fora} botão(ões) da janela cortados`);
  const transb = await pag.evaluate(() => { const m = document.querySelector("#modalRoot .modal"); return m ? m.scrollWidth > m.clientWidth + 1 : false; });
  checa(!transb, `${largura}: a janela tem rolagem lateral`);
  await espera(450);   // a janela termina de aparecer
  await pag.screenshot({ path: join(PRINTS, `conc-varias-janela-${largura}.png`) });
  await pag.evaluate(() => { window.__concChamadas = []; });
  await pag.locator("#conc_v_ops .conc-v-op").first().locator("button", { hasText: /^Casar$/ }).click(); await espera(500);
  const vPix = await venda("prev-pdv-p5");
  checa(vPix.partes.length === 3 && !vPix.conc && !vPix.fim && Math.abs(vPix.resta) < 0.011, `${largura}: os três PIX não ficaram ligados à venda: ${JSON.stringify(vPix)}`);
  checa(vPix.valor === vPix0.valor, `${largura}: casar mudou o valor da venda (${vPix0.valor} → ${vPix.valor})`);
  checa(await pag.evaluate(() => DB.lancamentos.length) === nLanc0, `${largura}: casar várias linhas criou ou apagou lançamento`);
  const cham = await pag.evaluate(() => (window.__concChamadas || []).map((c) => c.acao + ":" + c.n));
  checa(cham.filter((c) => /^conciliar:/.test(c)).join() === "conciliar:3", `${largura}: esperava uma gravação só com as 3 linhas (${cham.join(",")})`);
  await abreFiltro("conc");
  for (const id of pixIds) { const tx = await texto(id); checa(/parte de Vendas PDV Demo/.test(tx) && /3 linhas do banco nesta venda/.test(tx) && /venda fechada/.test(tx), `${largura}: linha casada não mostra a venda e a situação: ${tx.slice(0, 220)}`); }
  // o que o banco gravou bate com o Flow depois de recarregar: nada a conferir
  await pag.evaluate(() => concCarregar()); await espera(400);
  checa(await pag.evaluate((a) => a.every((id) => concTx(id).conc_tipo === "lanc" && concTx(id).conc_ref === "prev-pdv-p5" && !concState.prob[id]), pixIds), `${largura}: depois de recarregar, as linhas do PIX não estão conciliadas com a venda`);

  // 3) em parte: duas bandeiras do débito; a venda segue aberta pelo que resta e a terceira linha vira sugestão
  await abreFiltro("pend");
  await marca(debIds[0]); await marca(debIds[1]);
  await pag.locator("#conc_varias_btn").scrollIntoViewIfNeeded(); await pag.click("#conc_varias_btn"); await pag.waitForSelector("#conc_v_ops", { timeout: 5000 }).catch(() => {});
  await pag.fill("#conc_v_q", "débito"); await espera(250);
  const iDeb = await pag.evaluate(() => (window._concVOps || []).findIndex((o) => o.c.ref === "prev-pdv-d4"));
  checa(iDeb >= 0, `${largura}: a venda do débito não aparece na busca da janela`);
  const opDeb = pag.locator("#conc_v_ops .conc-v-op").nth(Math.max(0, iDeb));
  const tDeb = (await opDeb.innerText()).replace(/\s+/g, " ");
  checa(/ainda ficam faltando/.test(tDeb) && /Casar em parte/.test(tDeb) && /Casar e fechar/.test(tDeb), `${largura}: a opção em parte não oferece os dois caminhos: ${tDeb.slice(0, 220)}`);
  if (largura < 600) await pag.screenshot({ path: join(PRINTS, "conc-varias-parte-390.png") });
  await opDeb.locator("button", { hasText: /^Casar em parte$/ }).click(); await espera(500);
  let vDeb = await venda("prev-pdv-d4");
  checa(vDeb.partes.length === 2 && !vDeb.fim && vDeb.resta > 0.011 && vDeb.valor === vDeb0.valor, `${largura}: casar em parte não deixou a venda aberta pelo resto: ${JSON.stringify(vDeb)}`);
  const sugDeb = await pag.evaluate((id) => { const s = concState.sug[id]; return s ? { ref: s.c.ref, parcial: !!s.c.parcial } : null; }, debIds[2]);
  checa(sugDeb && sugDeb.ref === "prev-pdv-d4" && sugDeb.parcial, `${largura}: a linha que completa a venda não virou sugestão (${JSON.stringify(sugDeb)})`);
  const tSug = await texto(debIds[2]);
  checa(/sugestão/.test(tSug) && /o que resta de/.test(tSug) && /fecha o que resta da venda/.test(tSug), `${largura}: a sugestão não diz que é o que resta da venda: ${tSug.slice(0, 200)}`);
  await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
  await pag.locator(`#conc_lista .conc-row[data-tx="${debIds[2]}"]`).scrollIntoViewIfNeeded(); await pag.evaluate(() => window.scrollBy(0, -160)); await espera(150);
  await pag.screenshot({ path: join(PRINTS, `conc-varias-${largura}.png`) });
  // lançamentos: a venda aparece como casada em parte; a do PIX como conciliada
  const tags = await pag.evaluate(() => ({ parte: lancRowsHTML([DB.lancamentos.find((l) => l.id === "prev-pdv-d4")], false), cheia: lancRowsHTML([DB.lancamentos.find((l) => l.id === "prev-pdv-p5")], false) }));
  checa(/BANCO EM PARTE/.test(tags.parte) && !/BANCO EM PARTE/.test(tags.cheia) && /✓ BANCO/.test(tags.cheia), `${largura}: a etiqueta do banco em Lançamentos não acompanha as partes`);
  // 4) o "conciliar tudo" não aceita sozinho a sugestão que completa uma venda casada em parte; pela linha, sim
  await pag.locator(`#conc_lista .conc-row[data-tx="${debIds[2]}"] .conc-acoes button`, { hasText: /^Conciliar$/ }).click(); await espera(500);
  vDeb = await venda("prev-pdv-d4");
  checa(vDeb.partes.length === 3 && Math.abs(vDeb.resta) < 0.011 && !vDeb.conc, `${largura}: a terceira linha não fechou a venda: ${JSON.stringify(vDeb)}`);
  // 5) desfazer uma linha: só ela volta; a venda reabre pelo valor dela
  await abreFiltro("conc");
  await pag.locator(`#conc_lista .conc-row[data-tx="${debIds[0]}"] .conc-acoes button`, { hasText: /^Desfazer$/ }).click(); await espera(500);
  checa(await pag.locator("#uxConfirm").count() === 0 || !(await pag.locator("#uxConfirm").isVisible().catch(() => false)), `${largura}: desfazer uma parte pediu confirmação de excluir a venda`);
  vDeb = await venda("prev-pdv-d4");
  checa(vDeb.partes.length === 2 && !vDeb.partes.includes(debIds[0]) && vDeb.resta > 0.011 && vDeb.valor === vDeb0.valor, `${largura}: desfazer uma linha não soltou só ela: ${JSON.stringify(vDeb)}`);
  checa(await pag.evaluate((id) => concTx(id).conc_tipo === null, debIds[0]), `${largura}: a linha desfeita não voltou para pendentes`);
  checa(/resta/.test(await texto(debIds[1])), `${largura}: a outra parte não mostra que a venda reabriu: ${(await texto(debIds[1])).slice(0, 200)}`);
  checa(await pag.evaluate(() => DB.lancamentos.length) === nLanc0, `${largura}: desfazer apagou a venda do PDV`);
  // 6) recarregar o extrato: banco e Flow dizem a mesma coisa (nenhuma linha nova a conferir)
  const confAntes = await pag.evaluate(() => Object.keys(concState.prob).length);
  await pag.evaluate(() => concCarregar()); await espera(400);
  const conf = await pag.evaluate((a) => ({ n: Object.keys(concState.prob).length, nossas: a.filter((id) => concState.prob[id]).length }), pixIds.concat(debIds));
  checa(conf.nossas === 0 && conf.n === confAntes, `${largura}: depois de recarregar apareceu linha a conferir (${JSON.stringify(conf)}, antes ${confAntes})`);

  const lateral = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!lateral, `${largura}: rolagem lateral na Conciliação`);
  const cortadas = await pag.evaluate(() => Array.from(document.querySelectorAll("#conc_lista .conc-acoes button")).filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.right > window.innerWidth + 1 || r.left < -1); }).length);
  checa(!cortadas, `${largura}: ${cortadas} botão(ões) de ação cortados`);
  checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`);
  checa(!banco.length, `${largura}: chamou o banco: ${banco.slice(0, 3).join(", ")}`);
  await ctx.close();
}

for (const l of [1280, 390]) await roda(l);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: várias linhas do banco casam com uma venda só, sem criar lançamento nem mexer no valor; em parte, o resto vira sugestão; desfazer solta só a linha (1280 e 390)");
