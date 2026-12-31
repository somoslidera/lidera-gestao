// Compra excluída, corrigida ou trocada de produto: o custo do produto acompanha (pedido de cliente, dez/2026).
// Antes, excluir a nota desfazia a entrada no estoque, mas o produto ficava com o preço, o fornecedor e o custo médio dela.
// Roda contra o _site/ (sem banco), em 1280 e 390 px, no restaurante fictício completo.
//
//   python3 tools/preview_build.py && node tools/smoke/compra-excluir-custo.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio } from "./_relogio.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = process.env.SMOKE_PRINTS || join(AQUI, "prints");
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
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  await fixarRelogio(ctx, { andando: true });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.accept());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: restaurante fictício completo, com histórico de compras
  await pag.waitForTimeout(3000);
  const L = `${largura}:`;
  const box = pag.locator("#uxConfirm .ux-conf-box");
  const salvar = pag.locator(".modal-foot .btn-primary");
  const perto = (a, b) => Math.abs((+a || 0) - (+b || 0)) < 0.00011;

  // dois produtos em kg, sem embalagem de compra, com custo médio e saldo (a demo guarda o preço por kg; a compra boa de cada um é lançada aqui)
  const prods = await pag.evaluate(() => Object.values(DB.insumos).filter((i) => i.tipo !== "preparado" && i.uni === "kg" && !insEmb(i) && +i.cmp > 0 && +i.estoqueAtual > 5 && +i.preco > 0 && +i.qtd === 1)
    .slice(0, 2).map((i) => ({ id: i.id, nome: i.nome })));
  checa(prods.length === 2, `${L} o demo devia ter 2 produtos em kg com custo médio e saldo (${prods.length})`);
  if (prods.length < 2) { await ctx.close(); return; }
  const [P1, P2] = prods;
  const ver = (id) => pag.evaluate((id) => { const i = DB.insumos[id]; return { preco: i.preco, qtd: i.qtd, cmp: i.cmp, forn: i.fornecedor || "", saldo: i.estoqueAtual, base: custoInsumoBase(i), movs: estMovs().filter((m) => m.insumoId === id).length }; }, id);
  const igual = (a, b) => a.preco === b.preco && a.qtd === b.qtd && perto(a.cmp, b.cmp) && a.forn === b.forn && perto(a.saldo, b.saldo) && a.movs === b.movs;
  const lancar = async (p, nf, forn, fator, qtd) => {
    await pag.evaluate(() => { closeModal(); rascLimpar("nota"); }); await pag.waitForTimeout(400);
    await pag.evaluate(({ p, nf, forn, fator, qtd }) => { go("financeiro"); lancarModal(); const i = DB.insumos[p.id]; const vun = +(custoUnitCompra(i) * fator).toFixed(2);
      lancDraft = [Object.assign(lmBlank(), { grupo: i.grupo || "CMV", sub: i.sub || "Mercearia", uni: "kg", fornecedor: forn, nf, data: hojeISO(), insumoId: p.id, desc: p.nome, qtd, vun, vunStr: String(vun).replace(".", ",") })];
      lmPagtoModo = "depois"; lmParcPerguntou = true; renderLmRows(); }, { p, nf, forn, fator, qtd });
    await salvar.click(); await pag.waitForTimeout(900);
    if (await box.count()) { await box.locator("button").last().click(); await pag.waitForTimeout(700); }   // algum aviso de confirmação do lançamento: segue
    return pag.evaluate((nf) => (DB.lancamentos.find((l) => l.nfe === nf) || {}).id || "", nf);
  };
  const lancarErrada = (p, nf) => lancar(p, nf, "Fornecedor da nota errada", 1.3, 10);
  // a compra boa de cada produto (o produto passa a guardar o preço dela) e uma saída depois, como no dia a dia
  for (const [p, nf] of [[P1, "9100"], [P2, "9110"]]) {
    const idBoa = await lancar(p, nf, "Fornecedor de sempre", 1, 8);
    checa(!!idBoa, `${L} a compra boa de ${p.nome} não foi lançada`);
    await pag.evaluate((id) => { estMov("saida", id, 2, { origem: "manual", motivo: "Produção" }); save(); }, p.id);
  }
  // ---------- 1) nota lançada no produto errado e excluída: preço, fornecedor, custo médio e saldo voltam ----------
  const a0 = await ver(P1.id);
  const id1 = await lancarErrada(P1, "9101");
  const a1 = await ver(P1.id);
  checa(!!id1 && a1.forn === "Fornecedor da nota errada" && a1.qtd === 10 && perto(a1.saldo, a0.saldo + 10) && !perto(a1.base, a0.base), `${L} a nota errada devia ter mudado o produto (${JSON.stringify({ a0, a1 })})`);
  await pag.evaluate(() => { closeModal(); go("financeiro"); document.querySelectorAll("#toastRoot > *").forEach((e) => e.remove()); }); await pag.waitForTimeout(500);   // tira os avisos dos lançamentos de preparo, para o print mostrar a confirmação
  await pag.evaluate((id) => delLancamento(id), id1); await pag.waitForTimeout(500);
  const t1 = await box.innerText().catch(() => "");
  checa(/Excluir este lançamento\?/.test(t1) && /a entrada no estoque é desfeita/.test(t1), `${L} faltou a confirmação de excluir (${t1.slice(0, 160)})`);
  checa(t1.includes(`O preço de compra de ${P1.nome} volta para o da nota de `), `${L} a confirmação devia dizer que o preço do produto volta para a compra anterior (${t1.slice(0, 260)})`);
  await pag.screenshot({ path: join(PRINTS, `compra-excluir-confirma-${largura}.png`) });
  const med = await pag.evaluate(() => { const b = document.querySelector("#uxConfirm .ux-conf-box").getBoundingClientRect(); return { esq: b.left, dir: b.right, w: innerWidth, rolaLado: document.documentElement.scrollWidth > document.documentElement.clientWidth }; });
  checa(med.esq >= -0.5 && med.dir <= med.w + 0.5 && !med.rolaLado, `${L} a confirmação não cabe na largura (${JSON.stringify(med)})`);
  await box.locator("button", { hasText: "Excluir lançamento" }).click(); await pag.waitForTimeout(900);
  const av1 = await pag.locator("#toastRoot").innerText().catch(() => "");
  checa(/Lançamento excluído/.test(av1) && av1.includes(`o preço de compra de ${P1.nome} voltou para o da nota de `), `${L} o aviso devia contar que o preço voltou (${av1.slice(0, 200)})`);
  await pag.screenshot({ path: join(PRINTS, `compra-excluir-aviso-${largura}.png`) });
  const a2 = await ver(P1.id);
  checa(igual(a2, a0) && perto(a2.base, a0.base), `${L} depois de excluir, o produto devia estar como antes da nota errada (antes ${JSON.stringify(a0)} · depois ${JSON.stringify(a2)})`);
  checa(await pag.evaluate((id) => !DB.lancamentos.some((l) => l.id === id) && !estMovs().some((m) => m.refId === id) && estMovsDesfeitos().some((m) => m.refId === id), id1), `${L} o lançamento ou a entrada continuaram, ou a entrada desfeita não ficou registrada`);

  // ---------- 2) editar a nota trocando o produto do item: o errado volta, o certo recebe a entrada ----------
  const b0 = await ver(P2.id);
  const id2 = await lancarErrada(P1, "9102");
  await pag.evaluate(() => { closeModal(); rascLimpar("nota"); }); await pag.waitForTimeout(400);
  await pag.evaluate(({ id, p2 }) => { editNota(id); lancDraft[0].insumoId = p2.id; lancDraft[0].desc = p2.nome; renderLmRows(); }, { id: id2, p2: P2 });
  await pag.waitForTimeout(400);
  await salvar.click(); await pag.waitForTimeout(900);
  if (await box.count()) { await box.locator("button").last().click(); await pag.waitForTimeout(700); }
  const av2 = await pag.locator("#toastRoot").innerText().catch(() => "");
  const a3 = await ver(P1.id), b1 = await ver(P2.id);
  checa(igual(a3, a0), `${L} trocar o produto do item devia devolver o produto errado ao que era (antes ${JSON.stringify(a0)} · depois ${JSON.stringify(a3)})`);
  checa(b1.forn === "Fornecedor da nota errada" && b1.qtd === 10 && perto(b1.saldo, b0.saldo + 10) && b1.movs === b0.movs + 1, `${L} o produto certo devia receber a entrada e o preço (${JSON.stringify({ b0, b1 })})`);
  checa(av2.includes(`o preço de compra de ${P1.nome} voltou para o da nota de `), `${L} o aviso da edição devia contar que o preço do produto errado voltou (${av2.slice(0, 220)})`);

  // ---------- 3) reabrir a nota e salvar sem mudar nada: a entrada fica no lugar e o custo médio não anda ----------
  const m0 = await pag.evaluate((id) => { const m = estMovs().find((x) => x.refId === id); return { id: m.id, hora: m.hora, pos: estMovs().indexOf(m) }; }, id2);
  for (let k = 0; k < 2; k++) {
    await pag.evaluate(() => { closeModal(); rascLimpar("nota"); }); await pag.waitForTimeout(400);
    await pag.evaluate((id) => editNota(id), id2); await pag.waitForTimeout(400);
    await salvar.click(); await pag.waitForTimeout(900);
    if (await box.count()) { await box.locator("button").last().click(); await pag.waitForTimeout(700); }
  }
  const b2 = await ver(P2.id);
  const m1 = await pag.evaluate((id) => { const m = estMovs().find((x) => x.refId === id); return { id: m.id, hora: m.hora, pos: estMovs().indexOf(m) }; }, id2);
  checa(igual(b2, b1), `${L} salvar a nota de novo sem mudar nada mexeu no produto (${JSON.stringify({ b1, b2 })})`);
  checa(m1.id === m0.id && m1.hora === m0.hora && m1.pos === m0.pos, `${L} a entrada da nota saiu do lugar no livro (${JSON.stringify({ m0, m1 })})`);

  // ---------- 4) corrigir o valor na edição do item: livro, custo médio e preço acompanham ----------
  await pag.evaluate(() => { closeModal(); rascLimpar("nota"); }); await pag.waitForTimeout(400);
  const novo = await pag.evaluate((id) => { const l = DB.lancamentos.find((x) => x.id === id); editLancamento(id); return +(l.valor * 0.9).toFixed(2); }, id2);
  await pag.waitForTimeout(400);
  await pag.locator("#el_valor").fill(novo.toFixed(2).replace(".", ","));
  await salvar.click(); await pag.waitForTimeout(900);
  const av4 = await pag.locator("#toastRoot").innerText().catch(() => "");
  const r4 = await pag.evaluate((id) => { const l = DB.lancamentos.find((x) => x.id === id); const m = estMovs().find((x) => x.refId === id); const i = DB.insumos[l.insumoId]; return { valor: l.valor, mValor: m.valor, mCusto: m.custo, preco: i.preco, qtd: i.qtd, cmp: i.cmp }; }, id2);
  checa(perto(r4.valor, novo) && perto(r4.mValor, novo) && perto(r4.mCusto, novo / 10) && perto(r4.preco, novo) && r4.qtd === 10, `${L} o valor corrigido devia chegar ao livro e ao preço do produto (${JSON.stringify({ novo, r4 })})`);
  checa(r4.cmp < b2.cmp, `${L} o custo médio devia cair com o valor menor (${b2.cmp} → ${r4.cmp})`);
  checa(av4.includes(`preço de compra de ${P2.nome} atualizado`), `${L} o aviso devia contar que o preço foi atualizado (${av4.slice(0, 200)})`);

  checa(erros.length === 0, `${L} erros na página: ${erros.slice(0, 3).join(" | ")}`);
  checa(banco.length === 0, `${L} chamou o banco: ${banco[0]}`);
  await ctx.close();
}

try { for (const w of (process.env.SMOKE_LARG || "1280,390").split(",")) await rodar(+w); }
catch (e) { falhas.push("parou no meio: " + e); }
await nav.close(); srv.close();
if (falhas.length) { console.log("compra-excluir-custo: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("compra-excluir-custo: ok (prints em " + PRINTS + ")");
