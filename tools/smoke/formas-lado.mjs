// Forma de pagamento (despesa) x forma de recebimento (receita) nos lançamentos (#314).
// Despesa não oferece meio só de recebimento; receita não oferece Boleto; lançamento antigo mantém a forma
// que já tem; a migração do normData é idempotente; Parâmetros → Formas deixa escolher o lado.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node formas-lado.mjs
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
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [], dialogos = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => { dialogos.push(d.message()); d.dismiss(); });
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });
  await pag.waitForTimeout(2500);

  // 1) migração: base "antiga" (uma lista só, sem lado), com meios de recebimento
  const mig = await pag.evaluate(() => {
    DB.formasPagamento = ["PIX", "Boleto", "Voucher", "Cartão Alimentação", "Dinheiro", "Transferência", "Pix Loja", "Vale X"];
    DB.fin.meios = [{ id: "mrVx", nome: "Vale X", tipo: "Crédito", taxa: 1, prazo: 30 }];
    delete DB.formasLado;
    normData();
    const a = JSON.stringify(DB.formasLado);
    normData();
    const b = JSON.stringify(DB.formasLado);
    const L = (n) => formaLado(n);
    return { a, b, boleto: L("Boleto"), voucher: L("Voucher"), alim: L("Cartão Alimentação"), pix: L("PIX"), loja: L("Pix Loja"), vale: L("Vale X"), lista: DB.formasPagamento.length };
  });
  checa(mig.a === mig.b, `${largura}: normData não é idempotente: ${mig.a} / ${mig.b}`);
  checa(mig.boleto === "pagar" && mig.voucher === "receber" && mig.alim === "receber", `${largura}: padrões errados: ${JSON.stringify(mig)}`);
  checa(mig.pix === "ambas" && mig.loja === "ambas", `${largura}: PIX e forma do cliente deviam ser as duas: ${JSON.stringify(mig)}`);
  checa(mig.vale === "receber", `${largura}: meio de recebimento devia virar só receber: ${mig.vale}`);
  checa(mig.lista === 8, `${largura}: a migração mudou a lista de formas (${mig.lista})`);
  // uma escolha do cliente sobrevive a outra rodada do normData
  const keep = await pag.evaluate(() => { formaLadoSet("Boleto", "ambas"); normData(); const v = formaLado("Boleto"); formaLadoSet("Boleto", "pagar"); return v; });
  checa(keep === "ambas", `${largura}: normData desfez a escolha do cliente (${keep})`);

  // 2) Lançar nota: despesa x receita x lançamento antigo
  const opcoes = (i) => pag.evaluate((i) => {
    const sels = [...document.querySelectorAll("#lm_rows select")].filter((s) => /lmFormaSet|\.forma=/.test(s.getAttribute("onchange") || ""));
    const s = sels[i]; return s ? [...s.options].map((o) => o.textContent.trim()) : null;
  }, i);
  const gs = await pag.evaluate(() => {
    const g = Object.keys(DB.categorias || {});
    return { des: g.find((k) => k !== "CMV" && grupoTipo(k) !== "receita"), rec: g.find((k) => grupoTipo(k) === "receita") };
  });
  checa(gs.des && gs.rec, `${largura}: o demo não tem grupo de despesa e de receita`);
  await pag.evaluate((gs) => {
    closeModal(); go("financeiro"); lancarModal();
    const mk = (x) => Object.assign(lmBlank(), { fornecedor: "Distribuidora Teste", qtd: 1, vun: 10 }, x);
    lancDraft = [mk({ grupo: gs.des, desc: "Despesa nova" }), mk({ grupo: gs.rec, desc: "Receita nova" }), mk({ grupo: gs.des, desc: "Despesa antiga", forma: "Voucher" })];
    renderLmRows();
  }, gs);
  const des = await opcoes(0), rec = await opcoes(1), ant = await opcoes(2);
  checa(des && des.includes("Boleto") && des.includes("PIX") && des.includes("Pix Loja"), `${largura}: despesa devia oferecer Boleto, PIX e a forma do cliente: ${des}`);
  checa(des && !des.includes("Voucher") && !des.includes("Vale X") && !des.includes("Cartão Alimentação"), `${largura}: despesa ainda oferece meio só de recebimento: ${des}`);
  checa(rec && rec.includes("Voucher") && rec.includes("Vale X") && rec.includes("PIX") && rec.includes("Pix Loja"), `${largura}: receita devia oferecer os meios de recebimento: ${rec}`);
  checa(rec && !rec.includes("Boleto"), `${largura}: receita ainda oferece Boleto: ${rec}`);
  checa(ant && ant.includes("Voucher"), `${largura}: lançamento antigo perdeu a forma que já tinha: ${ant}`);
  const selAnt = await pag.evaluate(() => { const s = [...document.querySelectorAll("#lm_rows select")].filter((s) => /lmFormaSet|\.forma=/.test(s.getAttribute("onchange") || ""))[2]; return s && s.value; });
  checa(selAnt === "Voucher", `${largura}: lançamento antigo não mostra a forma gravada (${selAnt})`);
  await pag.screenshot({ path: join(PRINTS, `formas-lado-nota-${largura}.png`) });

  // 3) editar lançamento existente: forma gravada "do outro lado" continua; trocar a categoria troca a lista
  const ed = await pag.evaluate((gs) => {
    const l = { id: "fl-1", data: hojeISO(), grupo: gs.des, sub: "", descricao: "Despesa com forma de recebimento", valor: 10, forma: "Voucher" };
    DB.lancamentos.push(l); closeModal(); editLancamento("fl-1");
    const s = document.getElementById("el_forma");
    const antes = [...s.options].map((o) => o.textContent.trim()); const v0 = s.value;
    elFormaRefresh(gs.rec);
    const depois = [...s.options].map((o) => o.textContent.trim());
    elFormaRefresh(gs.des);
    return { antes, v0, depois, v1: s.value };
  }, gs);
  checa(ed.v0 === "Voucher" && ed.antes.includes("Voucher"), `${largura}: editar não mostrou a forma gravada: ${JSON.stringify(ed)}`);
  checa(!ed.depois.includes("Boleto") && ed.depois.includes("Voucher"), `${largura}: editar como receita devia tirar Boleto: ${ed.depois}`);
  checa(ed.v1 === "Voucher", `${largura}: voltar de categoria perdeu a forma gravada (${ed.v1})`);
  await pag.evaluate(() => closeModal());

  // 4) Contas: a pagar sem meio de recebimento; a receber sem Boleto
  const ct = await pag.evaluate(() => ({ p: [...document.createRange().createContextualFragment(formaSelect("", "", "pagar")).querySelectorAll("option")].map((o) => o.textContent), r: [...document.createRange().createContextualFragment(formaSelect("", "", "receber")).querySelectorAll("option")].map((o) => o.textContent) }));
  checa(ct.p.includes("Boleto") && !ct.p.includes("Vale X"), `${largura}: Contas a Pagar com lista errada: ${ct.p}`);
  checa(ct.r.includes("Vale X") && !ct.r.includes("Boleto"), `${largura}: Contas a Receber com lista errada: ${ct.r}`);

  // 5) Parâmetros → Formas: cada forma mostra o lado e dá para mudar; nova forma já nasce com lado
  await pag.evaluate(() => { closeModal(); go("financeiro"); prmIr("formas"); });
  await pag.waitForTimeout(500);
  const lados = await pag.evaluate(() => [...document.querySelectorAll("#fp_list .fp-row")].map((r) => [r.querySelector("input").value, r.querySelector("select").value]));
  const mapa = Object.fromEntries(lados);
  checa(mapa["Boleto"] === "pagar" && mapa["Voucher"] === "receber" && mapa["PIX"] === "ambas" && mapa["Pix Loja"] === "ambas", `${largura}: Parâmetros mostra os lados errados: ${JSON.stringify(mapa)}`);
  const naTela = await pag.evaluate(() => { const r = document.querySelector("#fp_list"); const b = r.getBoundingClientRect(); return { w: b.width, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
  checa(naTela.sw <= naTela.cw + 1, `${largura}: Parâmetros → Formas rola para o lado (${naTela.sw} > ${naTela.cw})`);
  await pag.locator("#fp_list .fp-row", { has: pag.locator("input[value='Pix Loja']") }).locator("select").selectOption("receber");
  await pag.fill("#fp_novo", "Cheque");
  await pag.selectOption("#fp_novo_lado", "pagar");
  await pag.click("button:has-text('Adicionar')");
  await pag.waitForTimeout(300);
  const dep = await pag.evaluate(() => ({ loja: formaLado("Pix Loja"), cheque: formaLado("Cheque"), tem: DB.formasPagamento.includes("Cheque") }));
  checa(dep.loja === "receber" && dep.cheque === "pagar" && dep.tem, `${largura}: Parâmetros não gravou o lado: ${JSON.stringify(dep)}`);
  await pag.screenshot({ path: join(PRINTS, `formas-lado-params-${largura}.png`) });
  // renomear leva o lado junto
  const ult = pag.locator("#fp_list .fp-row").last().locator("input");
  await ult.fill("Cheque pré");
  await ult.dispatchEvent("change");
  await pag.waitForTimeout(200);
  checa(await pag.evaluate(() => formaLado("Cheque pré")) === "pagar", `${largura}: renomear perdeu o lado da forma`);

  // 6) filtros continuam com todas as formas
  const filtro = await pag.evaluate(() => { finTab = "lanc"; viewFinanceiro(); return document.body.innerText.includes("Forma"); });
  checa(filtro, `${largura}: a tela de Lançamentos não abriu`);
  const todas = await pag.evaluate(() => { const f = ordPt(DB.formasPagamento || []); return f.includes("Voucher") && f.includes("Boleto"); });
  checa(todas, `${largura}: o filtro por forma perdeu opções`);

  checa(dialogos.length === 0, `${largura}: diálogo do navegador apareceu: ${dialogos.join(" | ")}`);
  checa(erros.length === 0, `${largura}: erros JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${largura}: tentou falar com o banco`);
  await ctx.close();
}

for (const w of [1280, 390]) await rodar(w);
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK · prints em tools/smoke/prints/formas-lado-*.png");
