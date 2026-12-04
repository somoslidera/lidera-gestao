// Teste da pergunta "Essa nota é parcelada?" antes de lançar uma nota sem parcelas.
// "Parcelar" abre o parcelamento da nota inteira e volta para a nota sem perder o rascunho;
// "Ignorar" segue para o lançamento à vista. Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node parcelada.mjs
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
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });   // demo simples (sem tools/preview_mock.js)
  await pag.waitForTimeout(2500);

  // nota de despesa (fora do CMV, para não cair no aviso de sem vínculo) com 2 itens e sem parcelas
  const abrir = (o) => pag.evaluate((o) => {
    const g = Object.keys(DB.categorias || {}).find((k) => k !== "CMV" && grupoTipo(k) !== "receita");
    if (!g) return { erro: "o demo não tem grupo de despesa fora do CMV" };
    closeModal(); go("financeiro"); lancarModal();
    const mk = (x) => Object.assign(lmBlank(), { grupo: g, fornecedor: o.forn || "Distribuidora Teste", nf: o.nf, forma: o.forma || "" }, x);
    lancDraft = [mk({ desc: "Item A", qtd: 1, vun: 200 }), mk({ desc: "Item B", qtd: 1, vun: 96.16 })];
    lmPagtoModo = "agora"; renderLmRows();
    return { n: DB.lancamentos.length };
  }, o);
  const salvar = pag.locator(".modal-foot .btn-primary");
  const box = pag.locator("#uxConfirm .ux-conf-box");
  const daNf = (nf) => pag.evaluate((nf) => DB.lancamentos.filter((l) => l.nfe === nf).map((l) => (l.liquidacoes || []).length), nf);

  const a0 = await abrir({ nf: "P-1" });
  if (a0.erro) { falhas.push(`${largura}: ${a0.erro}`); await ctx.close(); return; }

  // 1) a pergunta aparece e mostra o valor da nota
  await salvar.click();
  await pag.waitForTimeout(500);   // o aviso ignora cliques nos primeiros 400 ms
  checa(await box.count() === 1, `${largura}: a pergunta "é parcelada?" não abriu`);
  const t = await box.innerText().catch(() => "");
  checa(/Essa nota é parcelada\?/.test(t), `${largura}: título errado: ${t.slice(0, 80)}`);
  checa(/R\$\s*296,16/.test(t) && /NF P-1/.test(t), `${largura}: a pergunta não mostra valor/NF: ${t.slice(0, 160)}`);
  checa(await box.locator("button", { hasText: "Parcelar" }).count() === 1 && await box.locator("button", { hasText: "Ignorar" }).count() === 1, `${largura}: faltam os botões Parcelar/Ignorar`);
  await pag.screenshot({ path: join(PRINTS, `parcelada-${largura}.png`) });
  await pag.mouse.click(5, 5);   // fundo não fecha
  await pag.waitForTimeout(200);
  checa(await box.count() === 1, `${largura}: a pergunta fechou com clique no fundo`);

  // 2) Parcelar: abre o parcelamento da nota inteira, gera 3x e volta para a nota
  await box.locator("button", { hasText: "Parcelar" }).click();
  await pag.waitForTimeout(400);
  const h3 = await pag.locator("#modalRoot .modal-head h3").innerText().catch(() => "");
  checa(h3 === "Parcelamento", `${largura}: Parcelar não abriu o modal de parcelamento (abriu "${h3}")`);
  checa(/Nota inteira/.test(await pag.locator("#modalRoot .modal-body").innerText().catch(() => "")), `${largura}: o parcelamento não é da nota inteira`);
  await pag.screenshot({ path: join(PRINTS, `parcelada-modal-${largura}.png`) });
  await pag.locator("#modalRoot button", { hasText: "3x 30/60/90" }).click();
  await pag.waitForTimeout(200);
  await pag.locator("#modalRoot .modal-foot button", { hasText: "Concluir" }).click();
  await pag.waitForTimeout(400);
  checa(await pag.locator("#lm_rows").count() === 1, `${largura}: depois de Concluir não voltou para a nota`);
  const rasc = await pag.evaluate(() => lancDraft.map((r) => [r.desc, (r.parcelasLista || []).length]));
  checa(JSON.stringify(rasc) === JSON.stringify([["Item A", 3], ["Item B", 3]]), `${largura}: a nota perdeu itens ou parcelas ao voltar: ${JSON.stringify(rasc)}`);
  checa(await pag.evaluate(() => DB.lancamentos.filter((l) => l.nfe === "P-1").length) === 0, `${largura}: Parcelar já lançou a nota`);

  // 3) Lançar de novo: não pergunta outra vez e grava com 3 parcelas
  await salvar.click();
  await pag.waitForTimeout(600);
  checa(await box.count() === 0, `${largura}: perguntou de novo depois de parcelar`);
  checa(JSON.stringify(await daNf("P-1")) === "[3,3]", `${largura}: nota parcelada gravou ${JSON.stringify(await daNf("P-1"))}, esperado [3,3]`);

  // 4) Ignorar: lança à vista, sem outro aviso
  await abrir({ nf: "P-2" });
  await salvar.click();
  await pag.waitForTimeout(500);
  await box.locator("button", { hasText: "Ignorar" }).click();
  await pag.waitForTimeout(600);
  checa(await box.count() === 0, `${largura}: ficou um aviso aberto depois de Ignorar`);
  checa(JSON.stringify(await daNf("P-2")) === "[1,1]" || JSON.stringify(await daNf("P-2")) === "[0,0]", `${largura}: Ignorar gravou ${JSON.stringify(await daNf("P-2"))}, esperado 2 itens à vista`);
  checa((await daNf("P-2")).length === 2, `${largura}: Ignorar não lançou a nota`);

  // 5) Esc fecha a pergunta e a nota continua aberta, sem lançar
  await abrir({ nf: "P-3" });
  await salvar.click();
  await pag.waitForTimeout(500);
  await pag.keyboard.press("Escape");
  await pag.waitForTimeout(300);
  checa(await box.count() === 0 && await pag.locator("#lm_rows").count() === 1, `${largura}: Esc não voltou para a nota`);
  checa((await daNf("P-3")).length === 0, `${largura}: Esc lançou a nota`);

  // 5b) Parcelar e desistir no X do parcelamento: volta para a nota com tudo, sem lançar; Esc no parcelamento idem
  for (const como of ["x", "esc"]) {
    const nf = como === "x" ? "P-51" : "P-52";   // nfKey compara só os dígitos: números diferentes
    await abrir({ nf });
    await salvar.click();
    await pag.waitForTimeout(500);
    await box.locator("button", { hasText: "Parcelar" }).click();
    await pag.waitForTimeout(400);
    if (como === "x") await pag.locator("#modalRoot .modal-head .x").click(); else await pag.keyboard.press("Escape");
    await pag.waitForTimeout(400);
    const volta = await pag.evaluate(() => ({ nota: !!document.getElementById("lm_rows"), itens: lancDraft.map((r) => r.desc + "|" + r.nf + "|" + lmTotalLinha(r)) }));
    checa(volta.nota, `${largura}: ${como} no parcelamento não voltou para a nota`);
    checa(JSON.stringify(volta.itens) === JSON.stringify([`Item A|${nf}|200`, `Item B|${nf}|96.16`]), `${largura}: ${como} no parcelamento perdeu o rascunho: ${JSON.stringify(volta.itens)}`);
    checa((await daNf(nf)).length === 0, `${largura}: ${como} no parcelamento lançou a nota`);
    // Lançar de novo: já perguntou nesta nota, segue à vista
    await salvar.click();
    await pag.waitForTimeout(600);
    checa(await box.count() === 0, `${largura}: depois de ${como} no parcelamento perguntou de novo`);
    checa((await daNf(nf)).length === 2, `${largura}: depois de ${como} no parcelamento a nota não lançou`);
  }

  // 6) não pergunta quando o pagamento é na hora (PIX)
  await abrir({ nf: "P-4", forma: "PIX" });
  await salvar.click();
  await pag.waitForTimeout(600);
  checa(await box.count() === 0, `${largura}: perguntou numa nota paga no PIX`);
  checa((await daNf("P-4")).length === 2, `${largura}: a nota no PIX não foi lançada`);

  checa(dialogos.length === 0, `${largura}: diálogo do navegador apareceu: ${dialogos.join(" | ")}`);
  checa(erros.length === 0, `${largura}: erros JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${largura}: tentou falar com o banco`);
  await ctx.close();
}

for (const w of [1280, 390]) await rodar(w);
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK · prints em tools/smoke/prints/parcelada-*.png");
