// #363: saída e ajuste num armazém não mexem no saldo dos outros. No cliente piloto o açúcar ficou 10 dias parado no Bar e na
// Cozinha porque toda saída ia para o Estoque principal, com o setor só na observação.
// Confere: (1) a linha da Saída e do Ajuste avisa o saldo nos outros armazéns e oferece "Usar <armazém>";
// (2) "Usar Bar" troca o armazém do rascunho; (3) Registrar com a observação citando outro armazém pede confirmação (uxConfirma):
// "Voltar e trocar" não grava, "Registrar assim mesmo" grava; (4) "barril" não é "Bar"; (5) Entrada não avisa. 1280 e 390 px.
//
//   python3 ../preview_build.py && node mov-outro-armazem.mjs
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
  const dialogos = [];
  pag.on("dialog", async (d) => { dialogos.push(d.message()); await d.dismiss(); });   // Cancelar
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  // produto de teste: saldo no principal e no Bar
  const id = await pag.evaluate(() => {
    const ins = Object.values(DB.insumos).filter(estEstocavel).find((i) => i.tipo !== "preparado");
    if (!ins) return null;
    ins.estoquePor = { [EST_ARM_PRINCIPAL]: 10, bar: 5 }; ins.estoqueAtual = 15; return ins.id;
  });
  if (!checa(id, `${L}: não achei produto de teste`)) { await ctx.close(); return; }

  // (1) Saída no principal avisa o Bar
  await pag.evaluate((id) => { go("estoque"); estMovDraft = null; estMovModal("saida", id); estMovDraft.arm = EST_ARM_PRINCIPAL; estMovLinhas(); }, id);
  await pag.waitForSelector(".em-outros");
  let av = await pag.evaluate(() => { const e = document.querySelector(".em-outros"); return e && e.offsetParent ? e.textContent : ""; });
  checa(/5.*Bar/.test(av) && /Estoque principal/.test(av), `${L} saída: aviso sem o saldo do Bar ou sem o armazém da saída: "${av}"`);
  await pag.screenshot({ path: join(PRINTS, `mov-outro-armazem-${largura}.png`) });

  // (2) "Usar Bar"
  await pag.click(".em-outros a");
  const arm = await pag.evaluate(() => estMovDraft.arm);
  checa(arm === "bar", `${L}: "Usar Bar" não trocou o armazém (ficou ${arm})`);
  av = await pag.evaluate(() => (document.querySelector(".em-outros") || {}).textContent || "");
  checa(/10.*Estoque principal/.test(av) && /só baixa Bar/.test(av), `${L}: depois de trocar, o aviso devia citar o principal: "${av}"`);

  // (3) obs cita o Bar mas a saída sai do principal → confirma; Cancelar não grava
  const antes = await pag.evaluate((id) => { estMovUsarArm(EST_ARM_PRINCIPAL);
    document.querySelector(".em-q").value = "2"; estMovDraft.itens[0].q = "2"; document.querySelector("#em_obs").value = "Bar"; estMovDraft.obs = "Bar";
    return estMovs().length; }, id);
  await pag.evaluate(() => estMovSalvar());
  await pag.waitForTimeout(500);
  const conf = await pag.evaluate(() => (document.querySelector("#uxConfirm") || {}).textContent || "");
  checa(/observação fala em Bar/.test(conf) && /Estoque principal/.test(conf), `${L}: obs "Bar" com saída do principal não pediu confirmação ("${conf}")`);
  if (conf) await pag.screenshot({ path: join(PRINTS, `mov-outro-armazem-conf-${largura}.png`) });
  await pag.click('#uxConfirm [data-a="0"]').catch(() => {});
  const depois = await pag.evaluate(() => estMovs().length);
  checa(depois === antes, `${L}: "Voltar e trocar" gravou a saída mesmo assim`);
  // "Registrar assim mesmo" grava
  await pag.evaluate(() => estMovSalvar());
  await pag.waitForTimeout(500);
  await pag.click('#uxConfirm [data-a="1"]').catch(() => {});
  await pag.waitForTimeout(200);
  checa((await pag.evaluate(() => estMovs().length)) === antes + 1, `${L}: "Registrar assim mesmo" não gravou`);

  // (4) "barril" não é "Bar"
  dialogos.length = 0;
  await pag.evaluate(() => { estMovDraft = null; closeModal(); });
  const d4 = await pag.evaluate((id) => { estMovModal("saida", id); estMovDraft.arm = EST_ARM_PRINCIPAL; document.querySelector(".em-q").value = "1"; estMovDraft.itens[0].q = "1"; estMovDraft.obs = "troca do barril"; document.querySelector("#em_obs").value = "troca do barril"; const n = estMovs().length; estMovSalvar(); return estMovs().length - n; }, id);
  checa(!dialogos.length && d4 === 1 && !(await pag.evaluate(() => !!document.querySelector("#uxConfirm"))), `${L}: "barril" pediu confirmação ou não gravou (${d4} mov)`);

  // (5) Ajuste no principal também avisa; Entrada não
  await pag.evaluate((id) => { estMovDraft = null; closeModal(); estMovModal("ajuste", id); estMovUsarArm(EST_ARM_PRINCIPAL); }, id);
  av = await pag.evaluate(() => (document.querySelector(".em-outros") || {}).textContent || "");
  checa(/Este ajuste só muda/.test(av), `${L} ajuste: sem aviso de saldo em outro armazém: "${av}"`);
  await pag.evaluate((id) => { estMovDraft = null; closeModal(); estMovModal("entrada", id); }, id);
  const ent = await pag.evaluate(() => !!document.querySelector(".em-outros"));
  checa(!ent, `${L} entrada: não devia avisar`);
  await pag.evaluate(() => { estMovDraft = null; closeModal(); });

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("mov-outro-armazem: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("mov-outro-armazem: ok");
