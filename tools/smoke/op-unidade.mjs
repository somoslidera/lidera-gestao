// Teste da #249: ordem de produção gravada quando o preparado contava em gramas e lida depois que ele passou a contar em
// unidade (saneamento da #185). O "A produzir" da Produção e porcionamento não pode virar 98.610 unidades num preparado
// com mínimo de 550.
//  - preparado porcionado hoje em `un` (rende 1, porção = 1 un), mínimo 550, crítico 270, saldo 120;
//  - ordem Planejada antiga, sem a unidade gravada no item, com qtdUni = 98.610 (550 × 180 g − 390, em gramas);
//  - na aba Produção e porcionamento a linha desse preparado não mostra o número cheio sem aviso;
//  - ordem nova guarda a unidade do preparado em cada item.
//
//   python3 ../preview_build.py && node op-unidade.mjs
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

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co|preview-sem-banco\.invalid/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.accept());
  const L = `${largura}px`;

  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof DB === "object" && typeof estSubprodutos === "function" && DB._previewMock, null, { timeout: 15000 });
  await pag.waitForTimeout(800);

  // cenário mínimo: um preparado porcionado em `un` e uma ordem antiga com a quantidade em gramas
  const cen = await pag.evaluate(() => {
    const s = estSubprodutos()[0];
    if (!s) return null;
    Object.assign(s, { nome: "Hambúrguer 180 g", uni: "un", rendimento: 1, porcaoBase: 1, porcaoNome: "hambúrguer",
      estoqueAtual: 120, estoqueMin: 550, estoqueCrit: 270 });
    DB.ordensProducao = [{ id: "op249", data: "2026-11-29", para: opArmPadrao(), status: "aberta", obs: "", por: "Sócio 1", reqId: "",
      criadoEm: "2026-11-29T12:00:00.000Z", itens: [{ subId: s.id, qtdUni: 98610, produzido: 0, producoes: [] }] }];
    save();
    return { id: s.id };
  });
  checa(!!cen, `${L}: a demo não tem preparado`);
  if (!cen) { await ctx.close(); return; }

  await pag.goto(BASE + "/#/estoque/producao/porcionamento", { waitUntil: "load" });   // demo: mesma sessão (restaurante fictício já montado)
  await pag.waitForTimeout(1200);
  const r = await pag.evaluate((id) => {
    const x = prodLinhas().find((l) => l.s.id === id);
    const linha = [...document.querySelectorAll("#view *")].filter((el) => el.children.length && /Hambúrguer 180 g/.test(el.textContent))
      .sort((a, b) => a.textContent.length - b.textContent.length)
      .find((el) => /A produzir|Saldo/.test(el.textContent) || el.matches("tr,.prod-linha,.card,[class*=prod]"));
    return { falta: x && x.falta, revisar: x && x.revisar, txt: (linha || document.querySelector("#view")).textContent.replace(/\s+/g, " ").slice(0, 400) };
  }, cen.id);
  checa(!/98\.610|98610/.test(r.txt), `${L}: "A produzir" mostra 98.610 num preparado com mínimo 550 (${r.txt.slice(0, 160)})`);
  checa(r.falta === 0 && r.revisar === 1, `${L}: prodLinhas falta=${r.falta} revisar=${r.revisar} (esperado 0 e 1)`);
  checa(/Revise a ordem/.test(r.txt), `${L}: linha sem o aviso "Revise a ordem" (${r.txt.slice(0, 160)})`);
  await pag.screenshot({ path: join(PRINTS, `op-unidade-${largura}.png`), fullPage: mob });

  // um toque na pílula abre a ordem que pede revisão, já com o aviso no item
  const pilula = pag.locator('#view [data-op-revise="op249"]').first();
  checa(await pilula.count() === 1, `${L}: pílula "Revise a ordem" não é um botão ligado à ordem`);
  if (await pilula.count()) {
    await pilula.click(); await pag.waitForTimeout(400);
    const ab = await pag.evaluate(() => ({ sel: opSel, aviso: !!document.querySelector(".modal [data-op-revise]") }));
    checa(ab.sel === "op249" && ab.aviso, `${L}: tocar na pílula não abriu a ordem com o aviso ${JSON.stringify(ab)}`);
    await pag.screenshot({ path: join(PRINTS, `op-unidade-ordem-${largura}.png`), fullPage: false });
    await pag.evaluate(() => closeModal());
    // "Registrar produzido" não pré-preenche a produção com o número da escala antiga
    const pr = await pag.evaluate(() => { estProdDraft = null; opProduzir("op249", 0); const d = estProdDraft; closeModal(); return d && d.qtd; });
    checa(pr == null, `${L}: "Registrar produzido" abriu a produção com ${pr} do item em escala antiga`);
  }

  // a requisição também não leva o item suspeito; o editor da ordem avisa; redigitar grava a unidade de hoje e volta a somar
  const ed = await pag.evaluate((id) => {
    const o = DB.ordensProducao[0];
    const req = opInsumos(o).length;
    opEditar(o.id);
    const aviso = !!document.querySelector(".modal [data-op-revise]");
    opSetQtd(o.id, 0, "430");
    closeModal();
    const x = prodLinhas().find((l) => l.s.id === id);
    return { req, aviso, uni: o.itens[0].uni, q: o.itens[0].qtdUni, falta: x.falta, revisar: x.revisar };
  }, cen.id);
  checa(ed.req === 0, `${L}: a requisição da ordem antiga ainda calcula insumos do item suspeito (${ed.req})`);
  checa(ed.aviso, `${L}: o editor da ordem não avisa do item em outra unidade`);
  checa(ed.uni === "un" && ed.q === 430 && ed.falta === 430 && ed.revisar === 0, `${L}: redigitar não normalizou o item ${JSON.stringify(ed)}`);

  // mesma dimensão converte: ordem gravada em kg, preparado hoje em g
  const kg = await pag.evaluate((id) => {
    const s = DB.insumos[id];
    Object.assign(s, { uni: "g", rendimento: 1000, porcaoBase: 0, estoqueMin: 0, estoqueCrit: 0 });
    DB.ordensProducao[0].itens = [{ subId: id, uni: "kg", qtdUni: 2.5, produzido: 0.5, producoes: [] }];
    const x = prodLinhas().find((l) => l.s.id === id);
    return { falta: x.falta, revisar: x.revisar };
  }, cen.id);
  checa(kg.falta === 2000 && kg.revisar === 0, `${L}: ordem em kg lida em g ${JSON.stringify(kg)} (esperado 2000 g)`);

  // ordem nova guarda a unidade do item, nos 3 caminhos (à mão, Repor o mínimo, Duplicar)
  const uni = await pag.evaluate((id) => {
    const s = DB.insumos[id];
    Object.assign(s, { uni: "un", rendimento: 1, porcaoBase: 1, estoqueAtual: 120, estoqueMin: 550, estoqueCrit: 270 });
    opNova(); opAddItem(opRasc.id, id); const mao = opRasc.itens[0].uni; closeModal(); opRasc = null;
    opNovaDoIdeal(); const ideal = (opRasc.itens.find((i) => i.subId === id) || {}).uni; closeModal(); opRasc = null;
    DB.ordensProducao[0].itens = [{ subId: id, uni: "un", qtdUni: 40, produzido: 0, producoes: [] }];
    opDuplicar(DB.ordensProducao[0].id); const dup = opRasc.itens[0]; closeModal(); opRasc = null;
    return { mao, ideal, dup: dup.uni + ":" + dup.qtdUni };
  }, cen.id);
  checa(uni.mao === "un" && uni.ideal === "un" && uni.dup === "un:40", `${L}: ordem nova sem a unidade do item ${JSON.stringify(uni)}`);

  checa(!erros.length, `${L}: erro de JS ${erros.join(" | ")}`);
  checa(!banco.length, `${L}: chamada ao banco ${banco[0]}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: op-unidade");
