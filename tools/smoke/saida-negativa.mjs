// #260: Saída e Perda que deixam o armazém negativo avisam antes de gravar (uma confirmação só, com todos os itens).
// Confere: (1) saída maior que o saldo mostra o aviso com o saldo de cada armazém; "Voltar" não grava; "Trocar para <armazém>"
// volta à janela com o armazém trocado e, ao gravar, o saldo sai do armazém novo; "Registrar assim mesmo" grava e marca o movimento
// (aparece nas Movimentações); (2) saída dentro do saldo grava direto; o mesmo para Perda; (3) vários produtos = uma confirmação;
// (4) Entrada e Ajuste não avisam; (5) sem rolagem lateral em 390 px. Usa o produto fictício "Creme de leite (saída demo)".
//
//   python3 ../preview_build.py && node saida-negativa.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "../../_site");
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
await mkdir(resolve(dirname(fileURLToPath(import.meta.url)), "prints"), { recursive: true });
const PRINTS = resolve(dirname(fileURLToPath(import.meta.url)), "prints");
function checa(cond, msg) { if (!cond) falhas.push(msg); return cond; }

async function rodar(largura) {
  const L = `${largura}px`;
  const movel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: movel ? 844 : 900 }, isMobile: movel, hasTouch: movel });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  const ID = "mock-creme-leite";
  const existe = await pag.evaluate((id) => !!DB.insumos[id] && estSaldoArm(DB.insumos[id], EST_ARM_PRINCIPAL) === 0, ID);
  if (!checa(existe, `${L}: o preview não traz o produto com saldo zero no principal`)) { await ctx.close(); return; }
  const abrir = async (tipo, q, extra) => {
    await pag.evaluate(([tipo, id, q]) => { estMovDraft = null; closeModal(); estMovModal(tipo, id); estMovDraft.arm = EST_ARM_PRINCIPAL; estMovLinhas();
      document.querySelector(".em-q").value = q; estMovDraft.itens[0].q = q; }, [tipo, ID, q]);
  };
  const conf = () => pag.evaluate(() => (document.querySelector("#uxConfirm") || {}).textContent || "");
  const nMov = () => pag.evaluate(() => estMovs().length);

  // (1) saída de 18 com saldo 0 no principal
  await abrir("saida", "18");
  const n0 = await nMov();
  await pag.evaluate(() => estMovSalvar());
  await pag.waitForSelector("#uxConfirm");
  let t = await conf();
  checa(/deixa o estoque negativo/.test(t) && /Estoque principal tem/.test(t) && /−18/.test(t) && /Cozinha quente: 41/.test(t), `${L}: aviso sem saldo/resultado/outros armazéns: "${t}"`);
  await pag.screenshot({ path: join(PRINTS, `saida-negativa-${largura}.png`) });
  const rolagem = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!rolagem, `${L}: rolagem lateral com o aviso aberto`);
  // voltar: não grava
  await pag.click('#uxConfirm [data-a="0"]');
  checa((await nMov()) === n0, `${L}: "Voltar e corrigir" gravou`);
  checa(await pag.evaluate(() => !!document.querySelector("#em_linhas .em-q") && estMovDraft.itens[0].q === "18"), `${L}: voltar perdeu a janela ou a quantidade`);
  // trocar para Cozinha quente
  await pag.evaluate(() => estMovSalvar());
  await pag.waitForSelector("#uxConfirm");
  await pag.click('#uxConfirm button:has-text("Trocar para Cozinha quente")');
  checa((await pag.evaluate(() => estMovDraft.arm)) === "cozinha-quente" && (await nMov()) === n0, `${L}: "Trocar" não trocou o armazém ou gravou`);
  checa(!(await pag.evaluate(() => !!document.querySelector("#uxConfirm"))), `${L}: o aviso não fechou ao trocar`);
  await pag.evaluate(() => estMovSalvar());   // 18 de 41: dentro do saldo, grava direto
  await pag.waitForTimeout(300);
  checa(!(await pag.evaluate(() => !!document.querySelector("#uxConfirm"))), `${L}: saída dentro do saldo pediu confirmação`);
  const r = await pag.evaluate((id) => ({ n: estMovs().length, c: estSaldoArm(DB.insumos[id], "cozinha-quente"), p: estSaldoArm(DB.insumos[id], EST_ARM_PRINCIPAL) }), ID);
  checa(r.n === n0 + 1 && r.c === 23 && r.p === 0, `${L}: depois de trocar, o saldo devia sair da Cozinha quente: ${JSON.stringify(r)}`);

  // (2) registrar assim mesmo marca o movimento e o detalhe mostra a marca
  await abrir("saida", "5");
  await pag.evaluate(() => estMovSalvar());
  await pag.waitForSelector("#uxConfirm");
  await pag.click('#uxConfirm [data-a="1"]');
  await pag.waitForTimeout(300);
  const m = await pag.evaluate(() => { const L = estMovs(); const x = L[L.length - 1]; return { neg: x.negConf, txt: estOrigemTxt(x), saldo: x.saldoArm }; });
  checa(m.neg && m.neg.em && /negativo, confirmado/.test(m.txt) && m.saldo === -5, `${L}: movimento sem a marca de confirmação: ${JSON.stringify(m)}`);
  await pag.evaluate(() => { go("estoque"); estAba = "movs"; viewEstoque(); });
  // (3) Perda: o mesmo par de casos
  await abrir("perda", "2");
  const n1 = await nMov();
  await pag.evaluate(() => estMovSalvar());
  await pag.waitForSelector("#uxConfirm");
  t = await conf();
  checa(/Perda deixa o estoque negativo/.test(t), `${L}: perda sem aviso: "${t}"`);
  await pag.click('#uxConfirm [data-a="0"]');
  checa((await nMov()) === n1, `${L}: perda gravou ao voltar`);
  await pag.evaluate((id) => { estMovDraft = null; closeModal(); estMovModal("perda", id); estMovDraft.arm = "cozinha-quente"; document.querySelector("#em_arm").value = "cozinha-quente"; estMovLinhas(); document.querySelector(".em-q").value = "1"; estMovDraft.itens[0].q = "1"; estMovSalvar(); }, ID);
  await pag.waitForTimeout(300);
  checa((await nMov()) === n1 + 1 && !(await pag.evaluate(() => !!document.querySelector("#uxConfirm"))), `${L}: perda dentro do saldo não gravou direto`);

  // (4) vários produtos: uma confirmação só, todos listados
  const outro = await pag.evaluate((id) => { const i = Object.values(DB.insumos).filter(estEstocavel).find((x) => x.id !== id && x.tipo !== "preparado"); i.estoquePor = { [EST_ARM_PRINCIPAL]: 1 }; i.estoqueAtual = 1; return i.id; }, ID);
  await pag.evaluate(([id, outro]) => { estMovDraft = null; closeModal(); estMovModal("saida", id); estMovDraft.arm = EST_ARM_PRINCIPAL; estMovDraft.itens = [{ insumoId: id, q: "4", custo: 0 }, { insumoId: outro, q: "9", custo: 0 }]; estMovLinhas(); estMovSalvar(); }, [ID, outro]);
  await pag.waitForSelector("#uxConfirm");
  checa((await pag.evaluate(() => document.querySelectorAll("#uxConfirm").length)) === 1 && (await pag.evaluate(() => document.querySelectorAll("#uxConfirm .ux-conf-x > div[style*=border]").length)) === 2, `${L}: vários produtos deviam dar uma confirmação com 2 itens`);
  await pag.click('#uxConfirm [data-a="0"]');

  // (5) Entrada e Ajuste não avisam
  for (const tipo of ["entrada", "ajuste"]) {
    const n = await nMov();
    await pag.evaluate(([tipo, id]) => { estMovDraft = null; closeModal(); estMovModal(tipo, id); estMovDraft.arm = EST_ARM_PRINCIPAL; estMovLinhas(); document.querySelector(".em-q").value = "30"; estMovDraft.itens[0].q = "30"; estMovSalvar(); }, [tipo, ID]);
    await pag.waitForTimeout(300);
    checa(!(await pag.evaluate(() => !!document.querySelector("#uxConfirm"))) && (await nMov()) === n + 1, `${L}: ${tipo} avisou ou não gravou`);
  }
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("saida-negativa: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("saida-negativa: ok");
