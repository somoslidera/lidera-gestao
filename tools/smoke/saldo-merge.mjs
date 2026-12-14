// Saldo de estoque na mesclagem entre aparelhos (#255).
// Dois aparelhos mexem no mesmo produto antes de um ver a gravação do outro. Antes, o registro inteiro de um lado vencia
// e o ajuste do outro sumia ("ajusto e depois o número muda sozinho"). Agora o saldo soma as diferenças dos dois lados,
// armazém por armazém, e os outros campos do produto vencem campo a campo.
// Usa estMov de verdade (o mesmo caminho da tela) e merge3 (o mesmo do cloudCommit). Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node saldo-merge.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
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

try {
  const pag = await (await nav.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.accept());
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });
  await pag.waitForFunction(() => typeof DB === "object" && DB.insumos && Object.keys(DB.insumos).length > 0);

  const r = await pag.evaluate(() => {
    const cl = (o) => JSON.parse(JSON.stringify(o));
    const id = Object.keys(DB.insumos).find((k) => estEstocavel(DB.insumos[k]));
    DB.fin.armazens = [{ id: EST_ARM_PRINCIPAL, nome: "Estoque principal" }, { id: "cozinha", nome: "Cozinha" }];
    DB.estoqueMov = [];
    const ins0 = DB.insumos[id];
    ins0.estoqueAtual = 10; ins0.estoquePor = { [EST_ARM_PRINCIPAL]: 10 };
    const base = cl(DB);
    const out = {};

    // 1) A ajusta +5 e grava primeiro; B, com a base antiga, dá saída de 2 no mesmo produto.
    DB = cl(base); estMov("ajuste", id, 0, { delta: 5, motivo: "contagem" }); const theirs1 = cl(DB);
    DB = cl(base); estMov("saida", id, 2); const mine1 = cl(DB);
    const m1 = merge3(cl(base), mine1, theirs1);
    out.c1 = { saldo: m1.insumos[id].estoqueAtual, por: m1.insumos[id].estoquePor[EST_ARM_PRINCIPAL], movs: m1.estoqueMov.length };

    // 2) A ajusta +5; B só muda o estoque ideal do mesmo produto (sem mexer no saldo).
    DB = cl(base); DB.insumos[id].estIdeal = 42; const mine2 = cl(DB);
    const m2 = merge3(cl(base), mine2, theirs1);
    out.c2 = { saldo: m2.insumos[id].estoqueAtual, ideal: m2.insumos[id].estIdeal };

    // 3) Armazéns: A transfere 4 do principal para a cozinha; B dá saída de 1 no principal.
    DB = cl(base); estMov("transf", id, 0, { delta: -4, arm: EST_ARM_PRINCIPAL }); estMov("transf", id, 0, { delta: 4, arm: "cozinha" }); const theirs3 = cl(DB);
    DB = cl(base); estMov("saida", id, 1, { arm: EST_ARM_PRINCIPAL }); const mine3 = cl(DB);
    const m3 = merge3(cl(base), mine3, theirs3);
    const p3 = m3.insumos[id].estoquePor;
    out.c3 = { saldo: m3.insumos[id].estoqueAtual, principal: p3[EST_ARM_PRINCIPAL], cozinha: p3.cozinha };

    // 4) Só um lado mexeu: vale esse lado, sem somar nada.
    const m4 = merge3(cl(base), cl(base), theirs1);
    const m5 = merge3(cl(base), mine1, cl(base));
    out.c4 = { soEle: m4.insumos[id].estoqueAtual, soEu: m5.insumos[id].estoqueAtual };

    // 5) Os dois mudam o nome: vence o meu (regra de sempre), e o saldo continua somando.
    DB = cl(base); DB.insumos[id].nome = "Nome do A"; estMov("entrada", id, 3); const theirs5 = cl(DB);
    DB = cl(base); DB.insumos[id].nome = "Nome do B"; estMov("perda", id, 1); const mine5 = cl(DB);
    const m6 = merge3(cl(base), mine5, theirs5);
    out.c5 = { nome: m6.insumos[id].nome, saldo: m6.insumos[id].estoqueAtual };
    return out;
  });

  checa(r.c1.saldo === 13 && r.c1.por === 13, `ajuste +5 num aparelho e saída de 2 no outro: saldo ${r.c1.saldo} (principal ${r.c1.por}), esperado 13`);
  checa(r.c1.movs === 2, `ajuste e saída: o livro tem ${r.c1.movs} movimentos, esperado 2`);
  checa(r.c2.saldo === 15 && r.c2.ideal === 42, `ajuste num aparelho e estoque ideal no outro: saldo ${r.c2.saldo} (esperado 15), ideal ${r.c2.ideal} (esperado 42)`);
  checa(r.c3.saldo === 9 && r.c3.principal === 5 && r.c3.cozinha === 4, `transferência e saída: total ${r.c3.saldo}, principal ${r.c3.principal}, cozinha ${r.c3.cozinha}; esperado 9, 5, 4`);
  checa(r.c4.soEle === 15 && r.c4.soEu === 8, `só um lado mexeu: deu ${r.c4.soEle} e ${r.c4.soEu}, esperado 15 e 8`);
  checa(r.c5.nome === "Nome do B" && r.c5.saldo === 12, `os dois mudaram o nome: nome "${r.c5.nome}" (esperado o meu), saldo ${r.c5.saldo} (esperado 12)`);
  checa(!erros.length, `erros na página: ${erros.join(" | ")}`);
} catch (e) {
  falhas.push(String(e && e.stack || e));
} finally {
  await nav.close(); srv.close();
}

if (falhas.length) { console.log("FALHOU saldo-merge:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK saldo-merge");
