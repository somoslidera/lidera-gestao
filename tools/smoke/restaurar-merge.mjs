// Alterações que não chegaram à nuvem: "Restaurar" JUNTA com a nuvem, nunca substitui (#255).
// Antes, restaurarBackup fazia DB=cópia do aparelho e gravava por cima: o que fora salvo depois (em outro aparelho ou por
// outra pessoa) era desfeito. Agora a cópia guarda a base de onde partiu e a restauração passa pelo merge3 do salvamento.
// Usa bkpGravar/bkpLer/bkpAvaliar/bkpJuntar de verdade e estMov (o mesmo caminho da tela). Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node restaurar-merge.mjs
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
  const pag = await (await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.accept());
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });
  await pag.waitForFunction(() => typeof DB === "object" && DB.insumos && Object.keys(DB.insumos).length > 1);

  const r = await pag.evaluate(async () => {
    const cl = (o) => JSON.parse(JSON.stringify(o));
    const ids = Object.keys(DB.insumos).filter((k) => estEstocavel(DB.insumos[k]));
    const A = ids[0], B = ids[1];
    DB.fin.armazens = [{ id: EST_ARM_PRINCIPAL, nome: "Estoque principal" }];
    DB.estoqueMov = [];
    DB.insumos[A].estoqueAtual = 10; DB.insumos[A].estoquePor = { [EST_ARM_PRINCIPAL]: 10 };
    const base = cl(DB);
    const out = {};
    const salvo = { ORG, CLOUD_TS, CLOUD_BASE };
    ORG = { id: "smoke-restaurar" }; bkpLimpar();

    // 1) A cópia guarda a base de onde partiu, e a leitura devolve as duas.
    CLOUD_TS = "t0"; CLOUD_BASE = cl(base);
    DB = cl(base); estMov("saida", A, 2); DB.lancamentos.push({ id: "smk-meu", data: "2026-12-07", valor: 10, descricao: "Meu" });
    bkpGravar();
    const bkp = await bkpLer();
    out.c1 = { temBase: !!(bkp && bkp.base), baseTs: bkp && bkp.baseTs, igual: !!bkp && JSON.stringify(bkp.base) === JSON.stringify(base) };

    // 2) A nuvem andou depois (outra pessoa): ajuste +5 no mesmo produto, nome novo em outro, lançamento novo.
    DB = cl(base); estMov("ajuste", A, 0, { delta: 5, motivo: "contagem" }); DB.insumos[B].nome = "Nome salvo depois";
    DB.lancamentos.push({ id: "smk-dele", data: "2026-12-07", valor: 20, descricao: "Dele" });
    const nuvem = cl(DB);
    const j = bkpJuntar(bkp, nuvem, "t1");
    const ids2 = (j.dados.lancamentos || []).map((l) => l.id);
    out.c2 = { modo: j.modo, ok: j.ok, meu: ids2.includes("smk-meu"), dele: ids2.includes("smk-dele"), nomeB: j.dados.insumos[B].nome,
      saldoA: j.dados.insumos[A].estoqueAtual, movs: (j.dados.estoqueMov || []).length };

    // 3) Prova do cenário: a cópia sozinha não tem o que a nuvem ganhou depois (substituir teria desfeito isso).
    out.c3 = { copiaTemDele: (bkp.dados.lancamentos || []).some((l) => l.id === "smk-dele"), nomeNaCopia: bkp.dados.insumos[B].nome };

    // 4) Cópia igual à base: nada a restaurar (o aviso não aparece).
    out.c4 = bkpAvaliar({ dados: cl(base), base: cl(base), baseTs: "t0" }, nuvem, "t1").modo;

    // 5) Cópia antiga sem base e a nuvem mudou: não junta; ok=false e a nuvem fica como está.
    const semBase = bkpJuntar({ dados: bkp.dados, baseTs: "t0" }, nuvem, "t1");
    out.c5 = { modo: semBase.modo, ok: semBase.ok, nuvemIntacta: JSON.stringify(semBase.dados) === JSON.stringify(nuvem) };

    // 6) Sem base, mas a nuvem é a mesma de onde partiu: junta, e o resultado é a cópia.
    const mesma = bkpJuntar({ dados: bkp.dados, baseTs: "t0" }, cl(base), "t0");
    out.c6 = { modo: mesma.modo, meu: (mesma.dados.lancamentos || []).some((l) => l.id === "smk-meu"), saldoA: mesma.dados.insumos[A].estoqueAtual };

    // 7) Resumo legível do que ficou só no aparelho.
    out.c7 = bkpResumo(base, bkp.dados);

    // 8) A restauração não troca mais o banco inteiro pela cópia.
    out.c8 = !/DB\s*=\s*bkp\.dados/.test(String(restaurarBackup) + String(restaurarBackupUma)) && /restaurarBackupUma/.test(String(restaurarBackup));

    bkpLimpar();
    out.c9 = (await bkpLer()) === null;
    ORG = salvo.ORG; CLOUD_TS = salvo.CLOUD_TS; CLOUD_BASE = salvo.CLOUD_BASE; DB = cl(base);
    return out;
  });

  checa(r.c1.temBase && r.c1.baseTs === "t0" && r.c1.igual, `a cópia não guardou a base: ${JSON.stringify(r.c1)}`);
  checa(r.c2.modo === "juntar" && r.c2.ok, `com base, devia juntar: ${JSON.stringify(r.c2)}`);
  checa(r.c2.meu && r.c2.dele, `juntar devia manter o lançamento do aparelho e o salvo depois na nuvem: ${JSON.stringify(r.c2)}`);
  checa(r.c2.nomeB === "Nome salvo depois", `juntar desfez a mudança salva depois na nuvem: nome "${r.c2.nomeB}"`);
  checa(r.c2.saldoA === 13 && r.c2.movs === 2, `saldo do produto: ${r.c2.saldoA} com ${r.c2.movs} movimentos, esperado 13 (10 +5 −2) e 2`);
  checa(!r.c3.copiaTemDele && r.c3.nomeNaCopia !== "Nome salvo depois", "cenário inválido: a cópia já tinha o que a nuvem ganhou depois");
  checa(r.c4 === "vazio", `cópia igual à base devia sumir sem aviso, deu "${r.c4}"`);
  checa(r.c5.modo === "sem_base" && !r.c5.ok && r.c5.nuvemIntacta, `cópia sem base com a nuvem mudada não pode juntar: ${JSON.stringify(r.c5)}`);
  checa(r.c6.modo === "juntar" && r.c6.meu && r.c6.saldoA === 8, `sem base e nuvem igual à de partida: ${JSON.stringify(r.c6)}`);
  checa(r.c7.includes("1 lançamento") && r.c7.includes("1 movimentação de estoque"), `resumo: ${JSON.stringify(r.c7)}`);
  checa(r.c8, "restaurarBackup ainda troca o banco inteiro pela cópia (DB=bkp.dados)");
  checa(r.c9, "bkpLimpar não apagou a cópia");

  // Tela: o aviso fala em juntar, mostra o que ficou só no aparelho e não oferece substituir a nuvem.
  const tela = await pag.evaluate(async () => {
    const cl = (o) => JSON.parse(JSON.stringify(o));
    ORG = { id: "smoke-restaurar" }; CLOUD = true; CLOUD_TS = "t0"; CLOUD_BASE = cl(DB);
    DB.lancamentos.push({ id: "smk-tela", data: "2026-12-07", valor: 10, descricao: "Tela" }); bkpGravar();
    DB = cl(CLOUD_BASE);
    await checarBackupPendente();
    const m = document.querySelector("#modalRoot");
    const txt = m ? m.innerText : "";
    const botoes = m ? [...m.querySelectorAll("button")].map((b) => b.innerText.trim()) : [];
    return { txt, botoes };
  });
  checa(/Sincronizar alterações/.test(tela.txt) && tela.botoes.includes("Sincronizar alterações"), `o aviso não oferece sincronizar: ${tela.botoes.join(", ")}`);
  checa(/1 lançamento/.test(tela.txt), `o aviso não mostra o que ficou só no aparelho: ${tela.txt.slice(0, 300)}`);
  checa(!/substituir/i.test(tela.txt), "o aviso ainda fala em substituir a nuvem");
  const sw = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!sw, "o aviso cria rolagem lateral em 390 px");
  if (process.env.PRINT) { await pag.waitForTimeout(600); await pag.screenshot({ path: process.env.PRINT }); }
  await pag.evaluate(() => { closeModal(); bkpLimpar(); CLOUD = false; ORG = null; });
  checa(!erros.length, `erros na página: ${erros.join(" | ")}`);

  // Preview: ?bkp=1 abre o aviso com a cópia fictícia (o link de homologação não pode abrir a tela vazia).
  const p2 = await (await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const erros2 = [];
  p2.on("pageerror", (e) => erros2.push(String(e)));
  await p2.goto(BASE + "/?bkp=1", { waitUntil: "load" }); // demo: restaurante fictício completo
  await p2.waitForFunction(() => /chegaram à nuvem/.test((document.querySelector("#modalRoot") || {}).innerText || ""), null, { timeout: 20000 }).catch(() => {});
  const prev = await p2.evaluate(() => ({ txt: (document.querySelector("#modalRoot") || {}).innerText || "", cloud: CLOUD, org: ORG }));
  checa(/1 lançamento/.test(prev.txt) && /1 movimentação de estoque/.test(prev.txt), `?bkp=1 não abriu o aviso com a cópia fictícia: ${prev.txt.slice(0, 200)}`);
  checa(prev.cloud === false && prev.org === null, "?bkp=1 deixou o preview em modo nuvem");
  await p2.evaluate(() => descartarBackup());
  checa(await p2.evaluate(async () => (await bkpLer()) === null), "Descartar no preview não apagou a cópia");
  checa(!erros2.length, `erros no preview ?bkp=1: ${erros2.join(" | ")}`);
} catch (e) {
  falhas.push(String(e && e.stack || e));
} finally {
  await nav.close(); srv.close();
}

if (falhas.length) { console.log("FALHOU restaurar-merge:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK restaurar-merge");
