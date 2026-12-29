// Financeiro › Conciliação › Corte em lote (#428): o botão aparece só para o administrador; a prévia mostra as contas vencidas,
// as linhas pendentes do extrato e o saldo da conta na data sem gravar nada; confirmar dá baixa no vencimento, ignora o extrato
// até a data, grava o saldo inicial com a data e esconde da lista o que vem antes do corte (Ver tudo mostra); Desfazer o corte
// devolve tudo. Roda no extrato fictício do preview (banco-sync simulado), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node corte-lote.mjs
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

async function abrirConc(pag) {
  await pag.waitForFunction(() => window.__concPreview && typeof go === "function" && document.getElementById("topActions"), null, { timeout: 20000 }).catch(() => {});
  await pag.waitForTimeout(500);
  await pag.evaluate(() => { finTab = "conc"; go("financeiro"); });
  await pag.waitForFunction(() => document.querySelectorAll("#conc_lista .conc-row").length > 0, null, { timeout: 20000 }).catch(() => {});
}

async function rodar(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, com extrato bancário)
  await abrirConc(pag);
  const r = `${largura}px`;

  // 1) o botão está na barra da Conciliação (o dono do demo é administrador)
  checa(await pag.locator("#conc_btn_corte").count() === 1, `${r}: sem o botão "Corte em lote" para o administrador`);
  await pag.click("#conc_btn_corte");
  await pag.waitForSelector("#corte_data", { timeout: 5000 }).catch(() => {});
  const corte = await pag.evaluate(() => diasSoma(hojeISO(), -20));
  await pag.selectOption("#corte_conta", "prev-conta-1");
  await pag.fill("#corte_data", corte);
  await pag.dispatchEvent("#corte_data", "change");

  // 2) prévia: nada gravado
  const antes = await pag.evaluate(() => { window.__saves = 0; const s0 = save; save = function () { window.__saves++; return s0.apply(this, arguments); }; return JSON.stringify(DB); });
  const chamAntes = await pag.evaluate(() => (window.__concChamadas || []).filter((c) => c.acao !== "listar").length);
  await pag.click("#corte_ver");
  await pag.waitForSelector("#corte_n_linhas", { timeout: 8000 }).catch(() => {});
  const prev = await pag.evaluate(() => ({ pagar: +document.getElementById("corte_n_pagar").textContent, receber: +document.getElementById("corte_n_receber").textContent, linhas: +document.getElementById("corte_n_linhas").textContent,
    verdade: /Do corte em diante, o Flow é a fonte da verdade/.test(document.querySelector(".corte-prev").innerText), saldo: document.getElementById("corte_saldo").value, dois: !!document.querySelector(".corte-dois"), ok: !!document.getElementById("corte_ok") }));
  const esperado = await pag.evaluate((d) => { const ab = (DB.fin.contasPagar || []).filter((x) => !x.pago && x.vencimento && x.vencimento <= d).length + corteParcelasAlvo(d).filter((x) => !x.rec).length; const rc = (DB.fin.contasReceber || []).filter((x) => !x.recebido && x.vencimento && x.vencimento <= d).length + corteParcelasAlvo(d).filter((x) => x.rec).length; return { ab, rc }; }, corte);
  checa(prev.pagar === esperado.ab && prev.pagar >= 8, `${r}: a prévia mostra ${prev.pagar} contas a pagar (esperado ${esperado.ab}, ao menos as 8 do sistema antigo)`);
  checa(prev.receber === esperado.rc && prev.receber >= 2, `${r}: a prévia mostra ${prev.receber} contas a receber (esperado ${esperado.rc})`);
  checa(prev.linhas >= 30, `${r}: a prévia deveria ter ao menos as 30 linhas antigas pendentes (${prev.linhas})`);
  checa(prev.verdade, `${r}: a prévia não diz que do corte em diante o Flow é a fonte da verdade`);
  checa(/\d/.test(prev.saldo), `${r}: o saldo na data não veio calculado pelo extrato ("${prev.saldo}")`);
  checa(prev.dois, `${r}: a conta do Flow já tem saldo inicial sem data: a tela deveria perguntar qual fica`);
  checa(prev.ok, `${r}: sem o botão "Fazer o corte" depois da prévia`);
  checa(await pag.evaluate(() => JSON.stringify(DB)) === antes && await pag.evaluate(() => window.__saves) === 0, `${r}: a prévia gravou alguma coisa`);
  checa(await pag.evaluate(() => (window.__concChamadas || []).filter((c) => c.acao !== "listar").length) === chamAntes, `${r}: a prévia chamou o banco para gravar`);
  const lay = await pag.evaluate(() => { const m = document.querySelector(".modal"); const mr = m.getBoundingClientRect(); const fora = Array.from(m.querySelectorAll("button,input,select")).filter((b) => { const q = b.getBoundingClientRect(); return q.width && (q.right > Math.min(mr.right, window.innerWidth) + 1 || q.left < Math.max(mr.left, 0) - 1); }).length; return { fora, pagina: document.documentElement.scrollWidth > document.documentElement.clientWidth }; });
  checa(!lay.fora && !lay.pagina, `${r}: a janela do corte estoura a largura (${JSON.stringify(lay)})`);
  if (largura < 600) await pag.screenshot({ path: join(PRINTS, "corte-lote-390.png") });
  else await pag.screenshot({ path: join(PRINTS, "corte-lote-1280.png") });

  // 3) confirmar: baixa no vencimento, extrato ignorado, saldo inicial com a data
  const saldoDigitado = "12.345,67";
  await pag.fill("#corte_saldo", saldoDigitado);
  await pag.click("#corte_ok");
  await pag.waitForFunction(() => (DB.fin.cortes || []).length === 1 && !document.getElementById("corte_data"), null, { timeout: 8000 }).catch(() => {});
  const dep = await pag.evaluate((d) => { const c = (DB.fin.cortes || [])[0] || {}; const cps = DB.fin.contasPagar.filter((x) => /^prev-corte-cp-/.test(x.id)); const cb = DB.fin.contasBancarias.find((x) => x.id === "cb-principal") || {};
    return { n: (DB.fin.cortes || []).length, linhas: (c.linhas || []).length, contas: (c.contas || []).length + (c.parcelas || []).length, pagas: cps.every((x) => x.pago && x.pagoEm === x.vencimento && x.pagoForma === "Corte"), cb, ign: (window.__concChamadas || []).filter((x) => x.acao === "conciliar").reduce((s, x) => s + x.n, 0) }; }, corte);
  checa(dep.n === 1, `${r}: o corte não ficou registrado em DB.fin.cortes`);
  checa(dep.contas === prev.pagar + prev.receber, `${r}: o corte baixou ${dep.contas} contas, a prévia mostrou ${prev.pagar + prev.receber}`);
  checa(dep.linhas === prev.linhas && dep.ign >= prev.linhas, `${r}: o corte ignorou ${dep.linhas} linhas (prévia ${prev.linhas}, gravadas no banco ${dep.ign})`);
  checa(dep.pagas, `${r}: as contas do sistema antigo não ficaram pagas no vencimento com a forma "Corte"`);
  checa(dep.cb.saldo === 12345.67 && dep.cb.data === corte, `${r}: o saldo inicial da conta não virou o do corte: ${JSON.stringify(dep.cb)}`);

  // 4) a lista esconde o que vem antes do corte; Ver tudo mostra
  await pag.waitForSelector("#conc_corte_ver", { timeout: 8000 }).catch(() => {});
  const lista = await pag.evaluate((d) => { const ds = Array.from(document.querySelectorAll("#conc_lista .conc-row")).map((x) => concTx(x.dataset.tx)).filter((t) => t && t.conexao_id === "prev-conta-1"); return { n: ds.length, antes: ds.filter((t) => t.data <= d).length }; }, corte);
  checa(await pag.locator("#conc_corte_ver").count() === 1, `${r}: sem o aviso de linhas escondidas antes do corte`);
  checa(lista.antes === 0, `${r}: a lista ainda mostra ${lista.antes} linhas da conta de antes do corte`);
  await pag.evaluate(() => { concState.filtro = "todas"; concRender(); });
  await pag.click("#conc_corte_ver");
  await pag.waitForTimeout(150);
  const tudo = await pag.evaluate((d) => Array.from(document.querySelectorAll("#conc_lista .conc-row")).map((x) => concTx(x.dataset.tx)).filter((t) => t && t.conexao_id === "prev-conta-1" && t.data <= d).length, corte);
  checa(tudo > 0, `${r}: Ver tudo não mostrou as linhas de antes do corte`);
  await pag.evaluate(() => { concState.filtro = "pend"; concState.corteVer = false; concRender(); });

  // 5) desfazer o corte
  await pag.click("#conc_btn_corte");
  await pag.waitForSelector(".corte-feito", { timeout: 5000 }).catch(() => {});
  checa(await pag.locator(".corte-feito").count() === 1, `${r}: a janela não lista o corte feito`);
  await pag.locator(".corte-feito button", { hasText: "Desfazer o corte" }).click();
  await pag.waitForSelector('#uxConfirm [data-a="1"]', { timeout: 5000 }).catch(() => {});
  await pag.waitForTimeout(450);
  await pag.click('#uxConfirm [data-a="1"]');
  await pag.waitForFunction(() => !(DB.fin.cortes || []).length, null, { timeout: 8000 }).catch(() => {});
  const desf = await pag.evaluate(() => ({ n: (DB.fin.cortes || []).length, abertas: DB.fin.contasPagar.filter((x) => /^prev-corte-cp-/.test(x.id)).every((x) => !x.pago && !x.pagoEm), cb: DB.fin.contasBancarias.find((x) => x.id === "cb-principal") || {},
    volta: (window.__concChamadas || []).filter((x) => x.acao === "desconciliar").reduce((s, x) => s + x.n, 0) }));
  checa(desf.n === 0, `${r}: o corte desfeito continua na lista`);
  checa(desf.abertas, `${r}: as contas do sistema antigo não voltaram a ficar em aberto`);
  checa(desf.cb.saldo === 38500 && !desf.cb.data, `${r}: o saldo inicial não voltou ao de antes: ${JSON.stringify(desf.cb)}`);
  checa(desf.volta === prev.linhas, `${r}: o desfazer devolveu ${desf.volta} linhas a pendentes (esperado ${prev.linhas})`);
  await pag.evaluate(() => { if (typeof corteFechar === "function") corteFechar(); });

  // 6) quem não é administrador não vê o botão (perfil Financeiro, que abre a Conciliação)
  checa(await pag.evaluate(() => window.flowSim && window.flowSim.aplicar({ nivel: "financeiro" })) === true, `${r}: flowSim não aplicou o perfil Financeiro`);
  await pag.waitForTimeout(400);
  await pag.evaluate(() => { finTab = "conc"; go("financeiro"); });
  await pag.waitForSelector("#conc_btn_rg", { timeout: 8000 }).catch(() => {});
  checa(await pag.locator("#conc_btn_rg").count() === 1, `${r}: o perfil Financeiro deveria abrir a Conciliação`);
  checa(await pag.locator("#conc_btn_corte").count() === 0, `${r}: o perfil Financeiro (sem administrador) vê o botão "Corte em lote"`);

  checa(!erros.length, `${r}: erro de página: ${erros.join(" | ").slice(0, 300)}`);
  checa(!banco.length, `${r}: chamou o banco: ${banco.slice(0, 3).join(", ")}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: Conciliação › Corte em lote: prévia sem gravar, corte, lista depois do corte, desfazer e só para administrador (1280 e 390)");
