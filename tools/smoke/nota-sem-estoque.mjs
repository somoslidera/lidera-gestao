// Nota: guia/conta não vira produto nem entra no estoque, e a embalagem que multiplica demais é barrada.
// Casos reais do cliente piloto (12/2026): guia do FGTS lida como nota virou 7 "produtos" no estoque principal;
// 10 kg de açúcar a R$ 35 lançados como 10 fardos de 10 kg = 100 kg a R$ 0,35/kg.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node nota-sem-estoque.mjs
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
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });
  await pag.waitForTimeout(2500);
  const L = `${largura}:`;

  // ---------- 1) guia do FGTS lida pela IA ----------
  const r1 = await pag.evaluate(() => {
    DB.categorias["Encargos Sociais"] = DB.categorias["Encargos Sociais"] || { tipo: "despesa", subs: ["FGTS"] };
    const fg = { id: "ins_fgts_t", nome: "FGTS - COMPETENCIA 10/2026", tipo: "pronto", uni: "un", qtd: 1, preco: 229.56, grupo: "Encargos Sociais", sub: "FGTS", cat: "FGTS" };
    DB.insumos[fg.id] = fg;
    closeModal(); go("financeiro"); lancarModal();
    const mk = (o) => Object.assign(lmBlank(), { fornecedor: "Empregador teste", nf: "FG-1", fromIA: true, data: hojeISO() }, o);
    lancDraft = [mk({ grupo: "Encargos Sociais", sub: "FGTS", desc: "FGTS - COMPETENCIA 09/2026", qtd: 1, vun: 216.9, vunStr: "216,90" }),
                 mk({ grupo: "Encargos Sociais", sub: "FGTS", desc: "FGTS - COMPETENCIA 10/2026", qtd: 1, vun: 229.56, vunStr: "229,56", insumoId: "ins_fgts_t" })];
    lmPagtoModo = "depois"; lmParcPerguntou = true; renderLmRows();
    const rows = document.getElementById("lm_rows");
    return { semEst: rows.querySelectorAll(".lm-sem-estoque").length, txt: rows.innerText, movs0: (DB.estoqueMov || []).length, nL: DB.lancamentos.length };
  });
  checa(r1.semEst === 2, `${L} as 2 linhas do FGTS deviam mostrar "não é estoque" (${r1.semEst})`);
  checa(!/não cadastrado/.test(r1.txt), `${L} linha do FGTS ainda pede para cadastrar produto`);
  await pag.waitForTimeout(700);
  await pag.screenshot({ path: join(PRINTS, `nota-sem-estoque-fgts-${largura}.png`) });
  await pag.locator(".modal-foot .btn-primary").click();
  await pag.waitForTimeout(800);
  const box = pag.locator("#uxConfirm .ux-conf-box");
  if (await box.count()) { checa(false, `${L} aviso inesperado ao lançar o FGTS: ${(await box.innerText()).slice(0, 120)}`); await box.locator("button").last().click(); await pag.waitForTimeout(600); }
  const s1 = await pag.evaluate((m0) => {
    const ls = DB.lancamentos.filter((l) => l.nfe === "FG-1");
    return { n: ls.length, comIns: ls.filter((l) => l.insumoId).length, movs: (DB.estoqueMov || []).slice(m0).filter((m) => m.insumoId === "ins_fgts_t").length };
  }, r1.movs0);
  checa(s1.n === 2, `${L} o FGTS devia lançar 2 linhas no financeiro (${s1.n})`);
  checa(s1.comIns === 0 && s1.movs === 0, `${L} o FGTS ficou vinculado a produto (${s1.comIns}) ou entrou no estoque (${s1.movs})`);

  // cadastrar produto novo numa linha de Encargos Sociais: barrado
  const r1b = await pag.evaluate(() => {
    closeModal(); go("financeiro"); lancarModal();
    lancDraft = [Object.assign(lmBlank(), { grupo: "Encargos Sociais", sub: "FGTS", desc: "INSS", qtd: 1, vun: 100, fornecedor: "X" })];
    renderLmRows(); lmVincularModal(0);
    const g = document.getElementById("lp_grupo"); if (g) { const o = [...g.options].find((x) => x.value === "Encargos Sociais"); if (o) g.value = "Encargos Sociais"; }
    const nm = document.getElementById("lp_nome"); if (nm) nm.value = "INSS";
    const antes = Object.keys(DB.insumos).length; lmSalvarNovoProduto(0);
    return { criou: Object.keys(DB.insumos).length - antes };
  });
  checa(r1b.criou === 0, `${L} cadastrou produto numa linha de Encargos Sociais`);

  // ---------- 2) editar nota antiga do FGTS: tirar o vínculo devolve a entrada do estoque ----------
  const r2 = await pag.evaluate(() => {
    closeModal();
    const ins = { id: "ins_cmv_t", nome: "Produto teste edição", tipo: "pronto", uni: "un", qtd: 1, preco: 10, grupo: "CMV", sub: "Mercearia", cat: "Mercearia" };
    DB.insumos[ins.id] = ins;
    const l = { id: "lanc_ed_t", data: hojeISO(), grupo: "CMV", sub: "Mercearia", descricao: "Produto teste edição", nfe: "ED-1", fornecedor: "Forn ED", valor: 50, qtd: 5, uni: "un", insumoId: ins.id, forma: "PIX" };
    DB.lancamentos.push(l); estEntradaDeLanc(l, ins, 5, 50);
    const antes = (DB.estoqueMov || []).filter((m) => m.refId === l.id).length;
    editNota(l.id); lmDesvincular(0);
    return { antes };
  });
  checa(r2.antes === 1, `${L} a entrada de teste não foi criada`);
  await pag.locator(".modal-foot .btn-primary").click();
  await pag.waitForTimeout(700);
  if (await box.count()) { await box.locator("button").last().click(); await pag.waitForTimeout(700); }
  const s2 = await pag.evaluate(() => ({ movs: (DB.estoqueMov || []).filter((m) => m.refId === "lanc_ed_t").length, ins: (DB.lancamentos.find((x) => x.id === "lanc_ed_t") || {}).insumoId || "" }));
  checa(s2.movs === 0, `${L} tirar o vínculo na edição deixou ${s2.movs} entrada(s) no estoque`);
  checa(!s2.ins, `${L} a linha continuou vinculada depois de tirar o vínculo`);

  // ---------- 3) açúcar: 10 un a R$ 3,50 com a embalagem lembrada "fardo com 10 kg" ----------
  const r3 = await pag.evaluate(() => {
    closeModal();
    const ac = { id: "ins_acucar_t", nome: "AÇÚCAR CRISTAL 1KG", tipo: "pronto", uni: "kg", qtd: 10, preco: 36.7, cmp: 3.67, embNome: "fardo", embQtd: 10, grupo: "CMV", sub: "Mercearia", cat: "Mercearia" };
    DB.insumos[ac.id] = ac;
    go("financeiro"); lancarModal();
    lancDraft = [Object.assign(lmBlank(), { grupo: "CMV", sub: "Mercearia", desc: "AÇÚCAR CRISTAL 1KG", qtd: 10, uni: "un", vun: 3.5, vunStr: "3,50", fornecedor: "Mercado teste", nf: "AC-1", insumoId: ac.id, data: hojeISO() })];
    lmPagtoModo = "depois"; lmParcPerguntou = true; renderLmRows();
    return { movs0: (DB.estoqueMov || []).length };
  });
  await pag.waitForTimeout(700);
  r3.aviso = await pag.locator("#lm_rows .lm-emb-aviso").first().innerText().catch(() => "");
  checa(/costuma custar/.test(r3.aviso) && /0,35/.test(r3.aviso), `${L} a linha do açúcar não avisou do custo (${r3.aviso.slice(0, 120)})`);
  await pag.screenshot({ path: join(PRINTS, `nota-sem-estoque-acucar-${largura}.png`) });
  await pag.locator(".modal-foot .btn-primary").click();
  await pag.waitForTimeout(600);
  const t3 = await box.innerText().catch(() => "");
  checa(/A embalagem parece errada/.test(t3), `${L} lançar o açúcar não abriu a confirmação da embalagem (${t3.slice(0, 80)})`);
  if (await box.count()) { await box.locator("button", { hasText: "Voltar e conferir" }).click(); await pag.waitForTimeout(300); }
  checa(await pag.evaluate(() => DB.lancamentos.filter((l) => l.nfe === "AC-1").length) === 0, `${L} "Voltar e conferir" lançou a nota`);
  // escolhe unidades avulsas na linha e lança: entram 10 kg
  await pag.locator("#lm_rows .lm-emb-avulsa").first().click();
  await pag.waitForTimeout(300);
  await pag.locator(".modal-foot .btn-primary").click();
  await pag.waitForTimeout(800);
  if (await box.count()) { checa(false, `${L} aviso depois de escolher avulsas: ${(await box.innerText()).slice(0, 100)}`); await box.locator("button").last().click(); await pag.waitForTimeout(600); }
  const s3 = await pag.evaluate((m0) => (DB.estoqueMov || []).slice(m0).filter((m) => m.insumoId === "ins_acucar_t").reduce((a, m) => a + m.q, 0), r3.movs0);
  checa(Math.abs(s3 - 10) < 1e-9, `${L} o açúcar devia entrar 10 kg (entrou ${s3})`);

  checa(erros.length === 0, `${L} erros na página: ${erros.slice(0, 3).join(" | ")}`);
  checa(banco.length === 0, `${L} chamou o banco: ${banco[0]}`);
  await ctx.close();
}

try { await rodar(1280); await rodar(390); }
catch (e) { falhas.push("parou no meio: " + e); }
await nav.close(); srv.close();
if (falhas.length) { console.log("nota-sem-estoque: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("nota-sem-estoque: ok (prints em " + PRINTS + ")");
