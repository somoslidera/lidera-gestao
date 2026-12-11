// Lançar nota (#312): escolher Boleto numa despesa de nota nova já cria 1 parcela com vencimento VAZIO e obrigatório.
//  - Boleto → 1 parcela sem data (a data nunca vem sugerida), chip vermelho "sem data", valor acompanha o da linha;
//  - Lançar sem a data é barrado, o aviso diz a linha e o foco cai no campo vazio das Parcelas;
//  - com a data, lança com 1 parcela no vencimento informado;
//  - trocar para outra forma tira a parcela; Cancelar (X, Esc, botão) não obriga a preencher;
//  - não vale para receita, nem para linha que já tem parcelas definidas (nunca sobrescreve);
//  - Boleto + "à vista" é barrado (#337): o botão mantém a parcela e explica; linha sem parcela não lança.
// Roda contra o _site/ (sem banco). 1280 e 390 px. Print em prints/boleto-parcela-390.png.
//
//   python3 ../preview_build.py && node boleto-parcela.mjs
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício completo, padrão do preview)
  await pag.waitForTimeout(2000);
  const n = (s) => `${largura}: ${s}`;
  const sel = (i) => pag.locator(`#lm_rows select[onchange*="lmFormaSet(${i},"]`);
  const titulo = () => pag.evaluate(() => { const hs = [...document.querySelectorAll(".modal-head h3")]; return hs.length ? hs[hs.length - 1].textContent.trim() : ""; });
  const lista = (i) => pag.evaluate((i) => JSON.stringify(lancDraft[i].parcelasLista), i);
  const toast = () => pag.evaluate(() => [...document.querySelectorAll("#toastRoot .toast")].map((t) => t.textContent).join(" | "));
  const foco = () => pag.evaluate(() => { const a = document.activeElement; return !!(a && a.classList && a.classList.contains("lm-parc-data-vazia")); });

  const g = await pag.evaluate(() => {
    const c = Object.keys(DB.categorias);
    return { des: c.find((k) => k !== "CMV" && grupoTipo(k) !== "receita"), rec: c.find((k) => grupoTipo(k) === "receita"), boleto: (DB.formasPagamento || []).includes("Boleto") };
  });
  checa(g.des && g.rec && g.boleto, n(`o demo precisa de despesa, receita e a forma Boleto (${JSON.stringify(g)})`));

  const preparar = () => pag.evaluate((g) => {
    closeModal(); go("financeiro"); lancarModal();
    const mk = (x) => Object.assign(lmBlank(), { fornecedor: "Fornecedor teste", qtd: 1, vun: 120, vunStr: "120", nf: "BOL-312", grupo: g.des }, x);
    lancDraft = [mk({ desc: "Item boleto" }), mk({ desc: "Receita", grupo: g.rec }), mk({ desc: "Com parcelas", parcelasLista: [{ data: "2027-02-01", valor: 60 }, { data: "2027-03-01", valor: 60 }], parcelas: 2 })];
    renderLmRows();
  }, g);

  // 1. Boleto cria 1 parcela sem data
  await preparar();
  checa(await lista(0) === "[]", n("antes do Boleto a linha não devia ter parcelas"));
  await sel(0).selectOption("Boleto"); await pag.waitForTimeout(200);
  const l0 = JSON.parse(await lista(0));
  checa(l0.length === 1 && l0[0].data === "" && l0[0].valor === 120, n(`Boleto devia criar 1 parcela sem data com o valor da linha: ${JSON.stringify(l0)}`));
  const chip = pag.locator(".lm-parc-semdata");
  checa(await chip.count() === 1 && /1 sem data/.test(await chip.first().innerText()), n("a linha devia mostrar o chip vermelho \"1 sem data\""));
  await pag.screenshot({ path: join(PRINTS, `boleto-parcela-linha-${largura}.png`) });
  // valor muda depois: a parcela criada acompanha
  await pag.evaluate(() => { lancDraft[0].vun = 150; lancDraft[0].vunStr = "150"; lmRecalc(0); });
  checa(JSON.parse(await lista(0))[0].valor === 150, n("a parcela criada pelo Boleto devia acompanhar o valor da linha"));
  // receita e linha com parcelas: nada muda
  await pag.evaluate(() => { lancDraft[1].forma = "Boleto"; lmBolPadrao(lancDraft[1]); });
  checa(await lista(1) === "[]", n("receita não devia ganhar parcela"));
  await sel(2).selectOption("Boleto"); await pag.waitForTimeout(100);
  checa(JSON.parse(await lista(2)).length === 2 && JSON.parse(await lista(2))[0].data === "2027-02-01", n("linha com parcelas definidas foi sobrescrita"));

  // 2. trocar de forma tira a parcela
  await sel(0).selectOption("PIX"); await pag.waitForTimeout(150);
  checa(await lista(0) === "[]", n(`trocar para PIX devia tirar a parcela criada: ${await lista(0)}`));
  await sel(0).selectOption("Boleto"); await pag.waitForTimeout(150);
  checa(JSON.parse(await lista(0)).length === 1, n("voltar para Boleto devia criar a parcela de novo"));

  // 3. Lançar sem a data: barrado, avisa a linha e põe o foco no campo
  await pag.evaluate(() => { lancDraft = [lancDraft[0]]; renderLmRows(); });
  const antes = await pag.evaluate(() => DB.lancamentos.length);
  await pag.locator(".modal-foot .btn-primary", { hasText: "Lançar" }).click(); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => DB.lancamentos.length) === antes, n("lançou boleto sem vencimento"));
  checa(/Linha 1/.test(await toast()) && /vencimento/.test(await toast()), n(`o aviso devia dizer a linha e o vencimento: ${await toast()}`));
  checa(await titulo() === "Parcelamento", n(`devia levar às Parcelas (está em "${await titulo()}")`));
  checa(await foco(), n("o campo do vencimento devia estar em foco"));
  await pag.screenshot({ path: join(PRINTS, `boleto-parcela-${largura}.png`) });
  // Concluir sem data continua barrado
  await pag.locator(".modal-foot .btn-primary", { hasText: "Concluir" }).click(); await pag.waitForTimeout(250);
  checa(await titulo() === "Parcelamento", n("Concluir sem data devia continuar nas Parcelas"));

  // 4. Cancelar não obriga: volta à nota, com a parcela vazia ainda lá
  await pag.locator(".lm-parc-cancelar").click(); await pag.waitForTimeout(300);
  checa(/Novo lançamento/.test(await titulo()), n(`Cancelar devia voltar à nota (está em "${await titulo()}")`));
  checa(JSON.parse(await lista(0)).length === 1, n("Cancelar não devia mexer na parcela"));
  await pag.locator(".lm-parc-semdata").first().click(); await pag.waitForTimeout(300);
  await pag.keyboard.press("Escape"); await pag.waitForTimeout(300);
  checa(/Novo lançamento/.test(await titulo()), n("Esc devia voltar à nota"));

  // 5. com a data, lança 1 parcela no vencimento informado
  await pag.locator(".lm-parc-semdata").first().click(); await pag.waitForTimeout(300);
  await pag.locator("input.lm-parc-data-vazia").first().fill("2027-01-15");
  await pag.locator(".modal-foot .btn-primary", { hasText: "Concluir" }).click(); await pag.waitForTimeout(300);
  checa(/Novo lançamento/.test(await titulo()), n(`com a data, Concluir devia voltar à nota (está em "${await titulo()}")`));
  await pag.locator(".modal-foot .btn-primary", { hasText: "Lançar" }).click(); await pag.waitForTimeout(600);
  const salvo = await pag.evaluate(() => { const l = DB.lancamentos.filter((x) => x.nfe === "BOL-312"); return l.map((x) => ({ forma: x.forma, liq: (x.liquidacoes || []).map((q) => [q.data, q.valor]) })); });
  checa(salvo.length === 1 && salvo[0].forma === "Boleto" && JSON.stringify(salvo[0].liq) === JSON.stringify([["2027-01-15", 150]]), n(`devia lançar 1 parcela em 15/01/2027: ${JSON.stringify(salvo)}`));

  // 6. Boleto + "à vista" é barrado (#337): o botão não deixa o boleto sem parcela, e a linha sem parcela não lança
  await preparar();
  await pag.evaluate(() => { lancDraft = [Object.assign(lancDraft[0], { nf: "BOL-337" })]; renderLmRows(); });
  await sel(0).selectOption("Boleto"); await pag.waitForTimeout(200);
  await pag.locator(".lm-parc-semdata").first().click(); await pag.waitForTimeout(300);
  await pag.locator(".modal-body button", { hasText: "à vista" }).click(); await pag.waitForTimeout(250);
  checa(JSON.parse(await lista(0)).length === 1, n(`"à vista" com Boleto não devia tirar a parcela: ${await lista(0)}`));
  checa(/Boleto precisa de vencimento/.test(await toast()) && /PIX/.test(await toast()), n(`o aviso do "à vista" devia explicar e sugerir outra forma: ${await toast()}`));
  // tirou a parcela pelo X e concluiu: Lançar é barrado e volta 1 parcela sem data, com o foco nela
  await pag.locator('#modalRoot .pc-row button[title="Remover parcela"]').first().click(); await pag.waitForTimeout(250);
  await pag.locator(".modal-foot .btn-primary", { hasText: "Concluir" }).click(); await pag.waitForTimeout(300);
  checa(await lista(0) === "[]", n("o X devia tirar a parcela"));
  const antes6 = await pag.evaluate(() => DB.lancamentos.length);
  await pag.evaluate(() => { document.querySelectorAll("#toastRoot .toast").forEach((t) => t.remove()); });
  await pag.locator(".modal-foot .btn-primary", { hasText: "Lançar" }).click(); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => DB.lancamentos.length) === antes6, n("lançou Boleto à vista (sem vencimento)"));
  checa(/Linha 1/.test(await toast()) && /vencimento/.test(await toast()) && /PIX/.test(await toast()), n(`o aviso do Lançar devia dizer a linha, o vencimento e sugerir outra forma: ${await toast()}`));
  checa(await titulo() === "Parcelamento", n(`Boleto à vista devia levar às Parcelas (está em "${await titulo()}")`));
  checa(await foco(), n("Boleto à vista: o campo do vencimento devia estar em foco"));
  checa(JSON.parse(await lista(0)).length === 1, n("Boleto à vista devia voltar com 1 parcela sem data"));
  if (largura < 600) await pag.screenshot({ path: join(PRINTS, `boleto-vista-390.png`) });
  // fora do escopo: receita com Boleto e bonificação continuam podendo ficar à vista
  const fora = await pag.evaluate((g) => { const r = Object.assign(lmBlank(), { forma: "Boleto", grupo: g.rec, qtd: 1, vun: 10 }); const a = lmBolExige(r); lmTipoNota = "bonif"; const b = lmBolExige(Object.assign(lmBlank(), { forma: "Boleto", grupo: g.des })); lmTipoNota = "compra"; return [a, b]; }, g);
  checa(!fora[0] && !fora[1], n(`receita e bonificação com Boleto não deviam exigir vencimento: ${JSON.stringify(fora)}`));
  await pag.locator(".lm-parc-cancelar").click(); await pag.waitForTimeout(300);

  const rolagem = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(rolagem <= 1, n(`rolagem lateral de ${rolagem}px`));
  checa(erros.length === 0, n(`erro de JS: ${erros.join(" | ")}`));
  checa(banco.length === 0, n(`chamada ao banco: ${banco.join(" | ")}`));
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("boleto-parcela: ok (1280 e 390 px)");
