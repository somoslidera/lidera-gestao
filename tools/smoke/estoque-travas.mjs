// Trava de saldo negativo (pedido do cliente piloto, 27/12/2026), desligada por padrão no Controle de estoque.
// (1) desligada: tudo como antes (saída sem saldo oferece "Registrar assim mesmo");
// (2) "Não deixar o saldo ficar negativo": saída, perda, transferência e requisição sem saldo não gravam; saída com saldo grava; venda (estMov) passa;
// (3) membro não liga nem desliga a trava; a seção só tem essa trava e não fala de cadastro de produto (isso é permissão da pessoa, em Equipe:
//     ver produto-permissao.mjs). 1280 e 390 px.
//
//   python3 ../preview_build.py && node estoque-travas.mjs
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
  const U = (f, a) => pag.evaluate(f, a);
  const id = await U(() => {
    const ins = Object.values(DB.insumos).filter(estEstocavel).find((i) => i.tipo !== "preparado");
    ins.estoquePor = { [EST_ARM_PRINCIPAL]: 10, bar: 0 }; ins.estoqueAtual = 10; go("estoque"); return ins.id;
  });
  const conf = () => U(() => { const e = document.querySelector("#uxConfirm"); return e ? { txt: e.textContent, sim: !!e.querySelector('[data-a="1"]') } : null; });
  const fecha = () => U(() => { const e = document.querySelector("#uxConfirm"); if (e) e.remove(); estMovDraft = null; estTransfDraft = null; closeModal(); });
  const mover = async (tipo, q) => {
    const n = await U(({ id, tipo, q }) => { const n = estMovs().length; estMovDraft = null; estMovModal(tipo, id); estMovDraft.arm = EST_ARM_PRINCIPAL; estMovLinhas();
      document.querySelector(".em-q").value = q; estMovDraft.itens[0].q = q; estMovSalvar(); return n; }, { id, tipo, q });
    return { gravou: (await U(() => estMovs().length)) - n, conf: await conf() };
  };

  // (1) desligadas
  let r = await mover("saida", "11");
  checa(r.gravou === 0 && r.conf && r.conf.sim, `${L}: trava desligada devia só avisar e oferecer registrar`);
  await fecha();

  // liga pela tela
  await U(() => estCfgModal());
  await pag.locator('[data-trava="semNegativo"]').scrollIntoViewIfNeeded();
  await pag.click('[data-trava="semNegativo"]');
  checa(await U(() => estCfg().semNegativo === true), `${L}: a caixa não ligou a trava de saldo`);
  checa(await U(() => !document.querySelector('[data-trava="prodTravado"]')), `${L}: o Controle de estoque não devia ter chave de cadastro de produto`);
  checa(await U(() => { estCfgTrava("prodTravado", true); return estCfg().prodTravado === undefined; }), `${L}: a antiga chave geral não pode mais ser ligada`);
  const larg = await U(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(larg <= 1, `${L}: a tela rola para o lado (${larg}px)`);
  await pag.waitForTimeout(300);
  await pag.screenshot({ path: join(PRINTS, `estoque-travas-cfg-${largura}.png`) });
  await fecha();

  // (2) saldo negativo
  for (const t of ["saida", "perda"]) {
    r = await mover(t, "11");
    checa(r.gravou === 0 && r.conf && !r.conf.sim && /Não tem saldo/.test(r.conf.txt), `${L} ${t}: sem saldo devia barrar sem opção de registrar`);
    if (t === "saida") await pag.screenshot({ path: join(PRINTS, `estoque-travas-neg-${largura}.png`) });
    await U(() => { document.querySelector("#uxConfirm").remove(); estMovDraft.negOk = true; estMovSalvar(); });
    checa((await U((id) => estSaldoArm(DB.insumos[id], EST_ARM_PRINCIPAL), id)) === 10, `${L} ${t}: negOk furou a trava`);
    await fecha();
  }
  r = await mover("saida", "10");
  checa(r.gravou === 1 && !r.conf, `${L}: saída de tudo o que tem devia gravar`);
  await fecha();
  const tr = await U((id) => { const n = estTransfs().length; estTransfModal("", {}); estTransfDraft = { data: hojeISO(), de: EST_ARM_PRINCIPAL, para: "bar", itens: [{ insumoId: id, nome: DB.insumos[id].nome, q: "3" }], obs: "" };
    estTransfLer = () => {}; estTransfSalvar(); return estTransfs().length - n; }, id);
  checa(tr === 0 && /Não tem saldo/.test(((await conf()) || {}).txt || ""), `${L}: transferência sem saldo devia barrar`);
  await fecha();
  const rq = await U((id) => { const q = { id: "rqT", data: hojeISO(), de: EST_ARM_PRINCIPAL, para: "bar", turno: "", status: "pendente", itens: [{ insumoId: id, qtd: 4 }] }; estRequisicoes().push(q);
    estReqConcluir("rqT"); const o = { st: q.status, ent: q.itens[0].entregue }; DB.requisicoes && (DB.requisicoes = DB.requisicoes.filter((x) => x.id !== "rqT")); return o; }, id);
  checa(rq.st === "pendente" && rq.ent === undefined, `${L}: requisição sem saldo devia ficar pendente, sem gravar o entregue (${JSON.stringify(rq)})`);
  await fecha();
  checa(await U((id) => { const m = estMov("venda", id, 2, { arm: EST_ARM_PRINCIPAL, origem: "venda" }); return !!m && estSaldoArm(DB.insumos[id], EST_ARM_PRINCIPAL) === -2; }, id), `${L}: a venda não pode ser barrada`);

  // (3) membro não liga nem desliga a trava; a tela da trava não fala de cadastro de produto
  const mb = await U(() => {
    MEMBRO_PERMS = ["insumos", "estoque"]; MEMBRO_SUB = { mov: true }; MEMBRO_NIVEL = "personalizado"; MEMBRO_SETORES = null;
    estCfgModal(); const o = { presa: document.querySelector('[data-trava="semNegativo"]').disabled }; estCfgTrava("semNegativo", false); o.segue = estCfg().semNegativo === true;
    o.caixas = document.querySelectorAll("[data-est-travas] input[data-trava]").length; o.falaDeProduto = /produto/i.test(document.querySelector("[data-est-travas]").textContent); closeModal();
    o.cadastra = podeCriarProd();   // a trava de saldo ligada não tira o cadastro de produto de ninguém
    MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_NIVEL = ""; return o;
  });
  checa(mb.presa && mb.segue && mb.caixas === 1 && !mb.falaDeProduto && mb.cadastra, `${L} membro: ${JSON.stringify(mb)}`);

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("estoque-travas: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("estoque-travas: ok");
