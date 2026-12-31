// Conta recorrente em Contas a Pagar (#354), com clique de verdade, na Demo (sem banco), em 1280 e 390 px:
// ligar a opção em Parâmetros, repetir 10 vezes, alterar as próximas, cancelar sem mexer na paga, e a opção desligada.
//
//   python3 ../preview_build.py && node conta-recorrente.mjs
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

async function rodar(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  await fixarRelogio(ctx, { andando: true });   // a pergunta ao fechar espera 400 ms por Date.now()
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  const L = (m) => `${largura}: ${m}`;
  const espera = () => pag.waitForTimeout(250);
  // espera pelo relógio da página: o dele anda um pouco atrás do real, e a pergunta mede os 400 ms por ele
  const passaMs = async (ms) => { const t0 = await pag.evaluate(() => Date.now()); while (await pag.evaluate(() => Date.now()) - t0 < ms) await pag.waitForTimeout(50); };
  const semLateral = async (onde) => checa(await pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), L("rolagem lateral em " + onde));
  const serie = () => pag.evaluate(() => { const b = DB.fin.contasPagar.find((c) => c.descricao === "Contabilidade teste" && c.recGrupo); return b ? DB.fin.contasPagar.filter((c) => c.recGrupo === b.recGrupo).sort((x, y) => x.recK - y.recK).map((c) => ({ id: c.id, k: c.recK, v: c.valor, d: c.vencimento, pago: !!c.pago, f: c.fornecedor })) : []; });
  const abrir = (id) => pag.evaluate((x) => contaModal("contasPagar", DB.fin.contasPagar.findIndex((c) => c.id === x)), id);

  // 1) a opção em Parâmetros → Formas de pagamento: desligada, a janela da conta não oferece repetir
  await pag.evaluate(() => { go("financeiro"); prmIr("formas"); }); await espera();
  checa(await pag.locator("#prm_repetir_on").isChecked(), L("na Demo a opção deveria vir ligada"));
  await pag.click("#prm_repetir_on");
  await semLateral("Parâmetros");
  await pag.evaluate(() => { finTab = "pagar"; viewFinanceiro(); finAddConta("contasPagar"); }); await espera();
  checa(await pag.locator("#ct_rep_on").count() === 0, L("com a opção desligada, a janela ainda oferece repetir"));
  await pag.evaluate(() => { const id = DB.fin.contasPagar[DB.fin.contasPagar.length - 1].id; closeModal(); DB.fin.contasPagar = DB.fin.contasPagar.filter((c) => c.id !== id); prmIr("formas"); }); await espera();
  await pag.click("#prm_repetir_on");
  checa(await pag.evaluate(() => DB.fin.contaRepetir === true), L("ligar a opção não gravou"));

  // 2) conta nova, repetida 10 vezes
  await pag.evaluate(() => { finTab = "pagar"; viewFinanceiro(); finAddConta("contasPagar"); }); await espera();
  await pag.fill("#ct_desc", "Contabilidade teste");
  await pag.fill("#ct_forn", "Fornecedor Demo Contábil");
  await pag.click("#ct_rep_on");
  checa(/Informe o valor/.test(await pag.locator("#ct_rep_prev").innerText()), L("sem valor, a prévia não pede o valor"));
  await pag.click("#ct_rep_criar"); await espera();
  checa((await serie()).length === 0, L("criou recorrência sem valor"));
  await pag.locator(".modal .money-inp").first().fill("1.000,00");
  await pag.locator(".modal input[type=date]").first().fill("2026-12-20"); await espera();
  await pag.locator(".modal button", { hasText: "Todo mês, 6 vezes" }).click();
  checa(await pag.locator("#ct_rep_n").inputValue() === "6", L("o atalho de 6 meses não preencheu a quantidade"));
  await pag.fill("#ct_rep_n", "10");
  const previa = (await pag.locator("#ct_rep_prev").innerText()).replace(/\s/g, " ");
  checa(/10 contas de R\$ 1\.000,00/.test(previa) && /20\/12\/2026 a 20\/09\/2027/.test(previa), L("prévia errada: " + previa));
  await pag.locator("#ctRep").scrollIntoViewIfNeeded();
  await pag.screenshot({ path: join(PRINTS, `conta-recorrente-criar-${largura}.png`) });
  await semLateral("janela da conta");

  // Fechar com "Repetir" marcado pergunta antes; o clique fora não perde nada
  await pag.locator(".modal-foot button", { hasText: /^Fechar$/ }).click(); await espera();
  checa(await pag.locator("#uxConfirm").count() === 1, L("fechar com Repetir marcado não perguntou"));
  await pag.locator("#uxConfirm [data-a='0']").waitFor(); await passaMs(450);
  await pag.mouse.click(3, 3); await espera();
  checa(await pag.locator("#uxConfirm").count() === 1, L("clicar fora fechou a pergunta"));
  // toque duplo em Fechar: o 2º toque, que cai onde a pergunta abriu, não cria nem fecha nada
  const duplo = await pag.evaluate(() => { document.getElementById("uxConfirm")?.remove(); contaModalFechar(); const b = document.querySelector("#uxConfirm [data-a='1']"); b.click(); document.querySelector("#uxConfirm [data-a='0']")?.click(); return { aberta: !!document.getElementById("uxConfirm"), criadas: DB.fin.contasPagar.filter((c) => c.recGrupo && c.descricao === "Contabilidade teste").length }; });
  checa(duplo.aberta && duplo.criadas === 0, L("toque duplo em Fechar respondeu a pergunta: " + JSON.stringify(duplo)));
  if (!duplo.aberta) { await ctx.close(); return; }
  await passaMs(450);
  await pag.locator("#uxConfirm [data-a='1']").click(); await espera();
  let s = await serie();
  checa(s.length === 10 && s.every((c) => c.v === 1000 && !c.pago && c.f === "Fornecedor Demo Contábil"), L("não criou 10 contas de 1.000 em aberto: " + JSON.stringify(s)));
  if (s.length !== 10) { await ctx.close(); return; }
  checa(s[9].d === "2027-09-20", L("a última conta não vence em 20/09/2027: " + s[9].d));
  const lista = await pag.locator("#cpLista").innerText();
  checa(/Contabilidade teste · 1\/10/.test(lista) && /RECORRENTE/.test(lista), L("a lista não mostra a etiqueta RECORRENTE e 1/10"));
  checa(/no DRE, fora do Fluxo/.test(lista) && !/ainda fora do DRE/.test(lista), L("a lista diz que a conta em aberto está fora do DRE"));
  // o aviso de atraso não cresce ao olhar um mês futuro: parcela que ainda vai vencer não está atrasada
  const atr = await pag.evaluate(() => { const de = finRange().de; const r = { hoje: liqAtrasadasAntes("pagar", hojeISO()).n }; finPerMover(2); r.per = finRange().de; r.futuro = liqAtrasadasAntes("pagar", r.per).n; r.aviso = (document.querySelector(".cp-antes-aviso") || {}).textContent || ""; finPerMover(-2); r.volta = finRange().de === de; return r; }); await espera();
  checa(atr.per > "2026-12-31" && atr.volta && atr.futuro === atr.hoje, L("em mês futuro, o atraso conta parcela que ainda não venceu: " + JSON.stringify(atr)));
  await pag.screenshot({ path: join(PRINTS, `conta-recorrente-lista-${largura}.png`) });
  await semLateral("lista");

  // 3) paga a 1ª; na 2ª muda o valor e aplica às próximas
  await pag.evaluate((id) => { contaBaixaAplicar({ key: "contasPagar", id }, "PIX", hojeISO()); save(); viewFinanceiro(); }, s[0].id);
  await abrir(s[1].id); await espera();
  await pag.locator(".modal .money-inp").first().fill("1.100,00"); await espera();
  checa((await serie()).map((c) => c.v).join() === [1000, 1100, ...Array(8).fill(1000)].join(), L("editar uma conta mudou as outras"));
  await pag.locator("#ctRep").scrollIntoViewIfNeeded();
  await pag.screenshot({ path: join(PRINTS, `conta-recorrente-editar-${largura}.png`) });
  await pag.click("#ct_rep_aplicar"); await passaMs(450);
  await pag.locator("#uxConfirm [data-a='1']").click(); await espera();
  s = await serie();
  checa(s[0].v === 1000 && s[0].pago && s.slice(1).every((c) => c.v === 1100), L("aplicar às próximas não levou o valor ou mexeu na paga: " + JSON.stringify(s.map((c) => c.v))));

  // 4) excluir: só esta, depois esta e as próximas; a paga e o lançamento dela ficam
  await abrir(s[2].id); await espera();
  await pag.locator(".modal-foot button", { hasText: "Excluir" }).click(); await espera();
  await pag.screenshot({ path: join(PRINTS, `conta-recorrente-excluir-${largura}.png`) });
  await semLateral("janela de excluir");
  await pag.click("#ct_rep_so"); await espera();
  checa((await serie()).map((c) => c.k).join() === "1,2,4,5,6,7,8,9,10", L("'Somente esta' não tirou só a 3ª"));
  await abrir(s[4].id); await espera();
  await pag.locator(".modal-foot button", { hasText: "Excluir" }).click(); await espera();
  await pag.click("#ct_rep_prox"); await espera();
  s = await serie();
  checa(s.map((c) => c.k).join() === "1,2,4", L("'Esta e as próximas' deixou: " + s.map((c) => c.k).join()));
  checa(s[0].pago && await pag.evaluate((id) => DB.lancamentos.some((l) => l.fromConta === id && +l.valor === 1000), s[0].id), L("cancelar mexeu na conta paga"));

  checa(!erros.length, L("erro de página: " + erros.join(" | ")));
  checa(!banco.length, L("chamou o banco: " + banco[0]));
  await ctx.close();
}
for (const l of [1280, 390]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: conta recorrente em 1280 e 390 px");
