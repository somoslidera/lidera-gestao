// Entrada de nota: aviso quando o custo por unidade foge do costume do produto (#259). Só avisa: nunca bloqueia.
// Roda contra o _site/ (sem banco), em 1280 e 390 px, no restaurante fictício completo (a farinha tem 7 entradas por volta de R$ 5/kg).
//
//   python3 tools/preview_build.py && node tools/smoke/custo-fora.mjs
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
  pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock por padrão (restaurante fictício completo, com histórico de entradas)
  await pag.waitForTimeout(3000);
  const L = `${largura}:`;
  const box = pag.locator("#uxConfirm .ux-conf-box");
  const salvar = pag.locator(".modal-foot .btn-primary");

  // dois produtos com histórico de entradas e embalagem que não multiplica (lança em kg)
  const prods = await pag.evaluate(() => {
    const por = {};
    (DB.estoqueMov || []).forEach((m) => { if (m.tipo === "entrada" && !m.gratis && m.origem === "lanc" && +m.custo > 0) (por[m.insumoId] = por[m.insumoId] || []).push(+m.custo); });
    const ids = Object.keys(por).filter((id) => { const i = DB.insumos[id]; return i && i.uni === "kg" && por[id].length >= 3 && i.tipo !== "preparado"; });
    return ids.slice(0, 2).map((id) => ({ id, nome: DB.insumos[id].nome, med: por[id].slice().sort((a, b) => a - b)[por[id].length >> 1] }));
  });
  checa(prods.length === 2, `${L} o demo devia ter 2 produtos em kg com histórico de entradas (${prods.length})`);
  if (prods.length < 2) { await ctx.close(); return; }
  const [P1, P2] = prods;

  const abrir = async (linhas, extra) => { await pag.evaluate(() => { closeModal(); rascLimpar("nota"); }); await pag.waitForTimeout(500); return pag.evaluate(({ linhas, extra }) => {
    go("financeiro"); lancarModal();
    lancDraft = linhas.map((o) => Object.assign(lmBlank(), { grupo: "CMV", sub: "Mercearia", uni: "kg", fornecedor: "Mercado teste", nf: o.nf, data: hojeISO() }, o));
    if (extra === "bonif") lmTipoNota = "bonif";
    lmPagtoModo = "depois"; lmParcPerguntou = true; renderLmRows();
    return { nL: DB.lancamentos.length, nM: (DB.estoqueMov || []).length };
  }, { linhas, extra: extra || "" }); };
  const linha = (p, qtd, total, nf) => ({ insumoId: p.id, desc: p.nome, qtd, vun: total / qtd, vunStr: String(total / qtd).replace(".", ","), nf });
  const lidos = (nf) => pag.evaluate((nf) => ({ ls: DB.lancamentos.filter((l) => l.nfe === nf).map((l) => ({ id: l.id, valor: l.valor, conf: l.custoConf || null, liq: l.liquidacoes ? JSON.stringify(l.liquidacoes) : "" })), ms: (DB.estoqueMov || []).filter((m) => m.tipo === "entrada" && (DB.lancamentos.find((l) => l.nfe === nf && l.id === m.refId))).map((m) => ({ q: m.q, custo: m.custo })) }), nf);

  // ---------- 1) custo normal: grava direto, sem aviso ----------
  const n1 = await abrir([linha(P1, 10, +(P1.med * 10).toFixed(2), "9001")]);
  await salvar.click();
  await pag.waitForTimeout(900);
  checa(await box.count() === 0, `${L} custo normal abriu aviso: ${(await box.innerText().catch(() => "")).slice(0, 100)}`);
  const s1 = await lidos("9001");
  checa(s1.ls.length === 1 && s1.ms.length === 1 && Math.abs(s1.ms[0].q - 10) < 1e-9, `${L} a nota normal devia gravar 1 lançamento e 1 entrada de 10 kg (${JSON.stringify(s1)})`);
  checa(!s1.ls[0].conf, `${L} nota normal ganhou marca de confirmação`);

  // ---------- 2) 10× abaixo do costume: avisa; voltar não grava; registrar assim mesmo grava com a marca ----------
  const totalErrado = +(P1.med * 10 / 10).toFixed(2);   // 10 kg pelo preço de 1 kg
  await abrir([linha(P1, 10, totalErrado, "9002")]);
  const antes = await pag.evaluate(() => ({ nL: DB.lancamentos.length, nM: (DB.estoqueMov || []).length, preco: DB.insumos[lancDraft[0].insumoId].preco }));
  await salvar.click();
  await pag.waitForTimeout(700);
  const t2 = await box.innerText().catch(() => "");
  checa(/O custo deste item foge do costume/.test(t2), `${L} faltou o título do aviso (${t2.slice(0, 120)})`);
  checa(t2.includes(P1.nome) && /costuma/.test(t2) && /nesta nota/.test(t2) && /10× abaixo/.test(t2) && /Entrada de 10 kg/.test(t2), `${L} o aviso devia trazer nome, os dois custos e as vezes (${t2.slice(0, 260)})`);
  checa(/A embalagem está certa\?/.test(t2), `${L} faltou a pergunta da embalagem`);
  await pag.screenshot({ path: join(PRINTS, `custo-fora-aviso-${largura}.png`) });
  const med = await pag.evaluate(() => { const b = document.querySelector("#uxConfirm .ux-conf-box").getBoundingClientRect(); return { esq: b.left, dir: b.right, w: innerWidth, rolaLado: document.documentElement.scrollWidth > document.documentElement.clientWidth }; });
  checa(med.esq >= -0.5 && med.dir <= med.w + 0.5, `${L} a confirmação não cabe na largura (${JSON.stringify(med)})`);
  checa(!med.rolaLado, `${L} rolagem lateral com a confirmação aberta`);
  // voltar e corrigir: nada gravado, a janela continua como estava
  await box.locator("button", { hasText: "Voltar e corrigir" }).click();
  await pag.waitForTimeout(500);
  const v2 = await pag.evaluate(() => ({ nL: DB.lancamentos.length, nM: (DB.estoqueMov || []).length, modal: !!document.querySelector(".modal-foot .btn-primary"), linhas: lancDraft.length, preco: DB.insumos[lancDraft[0].insumoId].preco, temOk: !!lancDraft[0].custoOk }));
  checa(v2.nL === antes.nL && v2.nM === antes.nM, `${L} "Voltar e corrigir" gravou algo (${JSON.stringify(v2)})`);
  checa(v2.modal && v2.linhas === 1 && !v2.temOk && v2.preco === antes.preco, `${L} a janela da nota não ficou como estava (${JSON.stringify(v2)})`);
  // registrar assim mesmo
  await salvar.click();
  await pag.waitForTimeout(700);
  await box.locator("button", { hasText: "Registrar assim mesmo" }).click();
  await pag.waitForTimeout(900);
  checa(await box.count() === 0, `${L} apareceu outro aviso depois de registrar assim mesmo`);
  const s2 = await lidos("9002");
  checa(s2.ls.length === 1 && Math.abs(s2.ls[0].valor - totalErrado) < 0.005, `${L} a nota confirmada não gravou com o valor digitado (${JSON.stringify(s2)})`);
  checa(s2.ms.length === 1 && Math.abs(s2.ms[0].q - 10) < 1e-9 && Math.abs(s2.ms[0].custo - totalErrado / 10) < 1e-3, `${L} a entrada no estoque devia ser de 10 kg ao custo digitado (${JSON.stringify(s2.ms)})`);
  const cf = s2.ls[0] && s2.ls[0].conf;
  checa(cf && cf.por && /^\d{4}-\d{2}-\d{2}T/.test(cf.em || "") && Array.isArray(cf.itens) && cf.itens.includes(P1.nome), `${L} faltou a marca de confirmação (quem, quando, itens): ${JSON.stringify(cf)}`);
  checa(!/custoConf|"em"/.test(s2.ls[0].liq || ""), `${L} a marca entrou dentro das parcelas`);

  // ---------- 3) vários itens fora: uma confirmação só, com todos; um normal fica de fora da lista ----------
  await abrir([linha(P1, 10, totalErrado, "9003"), linha(P2, 10, +(P2.med * 10 * 4).toFixed(2), "9003"), linha(P1, 2, +(P1.med * 2).toFixed(2), "9003")]);
  await salvar.click();
  await pag.waitForTimeout(700);
  const t3 = await box.innerText().catch(() => "");
  checa(/O custo de 2 itens foge do costume/.test(t3) && t3.includes(P1.nome) && t3.includes(P2.nome) && /acima/.test(t3) && /abaixo/.test(t3), `${L} a confirmação devia listar os 2 itens fora (acima e abaixo): ${t3.slice(0, 300)}`);
  checa(await pag.locator("#uxConfirm .ux-conf-box").count() === 1, `${L} mais de uma confirmação aberta`);
  await pag.screenshot({ path: join(PRINTS, `custo-fora-varios-${largura}.png`) });
  await box.locator("button", { hasText: "Voltar e corrigir" }).click();
  await pag.waitForTimeout(400);

  // ---------- 4) editar a nota já confirmada sem mexer em quantidade nem valor: não pergunta de novo ----------
  await pag.evaluate(() => { closeModal(); rascLimpar("nota"); }); await pag.waitForTimeout(500);   // o voltar do navegador fecha o modal depois
  await pag.evaluate(() => { const l = DB.lancamentos.find((x) => x.nfe === "9002"); editNota(l.id); });
  await pag.waitForTimeout(500);
  await salvar.click();
  await pag.waitForTimeout(900);
  checa(await box.count() === 0, `${L} editar sem mudar nada voltou a perguntar: ${(await box.innerText().catch(() => "")).slice(0, 100)}`);
  const s4 = await lidos("9002");
  checa(s4.ls.length === 1 && s4.ms.length === 1 && s4.ls[0].conf, `${L} a edição sem mudança perdeu a nota, a entrada ou a marca (${JSON.stringify(s4)})`);
  // mexer no valor para outro custo fora do costume: pergunta de novo
  await pag.evaluate(() => { closeModal(); rascLimpar("nota"); }); await pag.waitForTimeout(500);
  await pag.evaluate(() => { const l = DB.lancamentos.find((x) => x.nfe === "9002"); editNota(l.id); lancDraft[0].vun = lancDraft[0].vun * 2; lancDraft[0].vunStr = String(lancDraft[0].vun).replace(".", ","); renderLmRows(); });
  await pag.waitForTimeout(400);
  const d4 = await pag.evaluate(() => ({ n: lmCustoForaLinhas().length, vun: lancDraft[0].vun, qtd: lancDraft[0].qtd, id: lancDraft[0]._id, ed: lmEdit && lmEdit.ids, ok: lancDraft[0].custoOk || null, emb: lancDraft[0].embOk || null, gr: lmGratis(), cfg: estCfg().entradas, hist: custoForaHist(DB.insumos[lancDraft[0].insumoId], (lmEdit && lmEdit.ids) || []).length }));
  await salvar.click();
  await pag.waitForTimeout(700);
  const t4 = await box.innerText().catch(() => "");
  checa(/O custo deste item foge do costume/.test(t4), `${L} editar o valor para outro custo fora do costume devia perguntar (${t4.slice(0, 160)} · ${JSON.stringify(d4)})`);
  await box.locator("button", { hasText: "Voltar e corrigir" }).click({ timeout: 4000 }).catch(() => box.locator("button").first().click());
  await pag.waitForTimeout(400);
  // corrigir para o custo normal na edição: grava sem aviso
  await pag.evaluate(() => { const r = lancDraft[0]; r.vun = (r.vun / 2) * 10; r.vunStr = String(r.vun).replace(".", ","); renderLmRows(); });
  await salvar.click();
  await pag.waitForTimeout(900);
  checa(await box.count() === 0, `${L} corrigir para o custo normal na edição abriu aviso`);

  // ---------- 5) sem produto, bonificação e estoque sem entradas automáticas: sem aviso ----------
  const r5 = await pag.evaluate(({ p1, total }) => {
    const mk = (o) => Object.assign(lmBlank(), { grupo: "CMV", sub: "Mercearia", uni: "kg", fornecedor: "X", nf: "9005" }, o);
    const out = {};
    closeModal(); rascLimpar("nota"); go("financeiro"); lancarModal();
    lancDraft = [mk({ desc: "Item sem produto", qtd: 10, vun: total / 10 })]; out.semProduto = lmCustoForaOk();
    lancDraft = [mk({ insumoId: p1, desc: "x", qtd: 10, vun: total / 10 })]; lmTipoNota = "bonif"; out.bonif = lmCustoForaOk(); lmTipoNota = "compra";
    const cfg = estCfg(), ant = cfg.entradas; cfg.entradas = false; out.semEntradas = lmCustoForaOk(); cfg.entradas = ant;
    out.controle = lmCustoForaLinhas().length;   // com as entradas ligadas, o mesmo rascunho tem aviso
    lancDraft = []; closeModal();
    return out;
  }, { p1: P1.id, total: totalErrado });
  checa(r5.semProduto === true && r5.bonif === true && r5.semEntradas === true && r5.controle === 1, `${L} sem aviso esperado em sem produto, bonificação e entradas desligadas: ${JSON.stringify(r5)}`);

  checa(erros.length === 0, `${L} erros na página: ${erros.slice(0, 3).join(" | ")}`);
  checa(banco.length === 0, `${L} chamou o banco: ${banco[0]}`);
  await ctx.close();
}

try { for (const w of (process.env.SMOKE_LARG || "1280,390").split(",")) await rodar(+w); }
catch (e) { falhas.push("parou no meio: " + e); }
await nav.close(); srv.close();
if (falhas.length) { console.log("custo-fora: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("custo-fora: ok (prints em " + PRINTS + ")");
