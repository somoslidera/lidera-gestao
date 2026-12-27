// Travas do estoque (pedido do cliente piloto, 27/12/2026), desligadas por padrão no Controle de estoque.
// (1) desligadas: tudo como antes (saída sem saldo oferece "Registrar assim mesmo"; membro cria produto);
// (2) "Não deixar o saldo ficar negativo": saída, perda, transferência e requisição sem saldo não gravam; saída com saldo grava; venda (estMov) passa;
// (3) "Só o administrador cadastra produto": membro não cria por nenhum caminho (cadastro, duplicar, planilha, nota, lançamento, ficha, PDV),
//     continua editando; administrador e quem tem prod_criar criam; (4) membro não liga nem desliga as travas. 1280 e 390 px.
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
  await pag.click('[data-trava="semNegativo"]'); await pag.click('[data-trava="prodTravado"]');
  checa(await U(() => estCfg().semNegativo === true && estCfg().prodTravado === true), `${L}: as caixas não ligaram as travas`);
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

  // (3) e (4) membro
  const m = await U((id) => {
    MEMBRO_PERMS = ["insumos", "estoque", "fichas", "financeiro"]; MEMBRO_SUB = { nota: true, mov: true }; MEMBRO_NIVEL = "personalizado"; MEMBRO_SETORES = null;
    const n0 = Object.keys(DB.insumos).length, o = {};
    go("insumos"); o.botao = /Novo produto/.test(document.querySelector("#topActions").textContent);
    o.dup = !!document.querySelector('[onclick^="insDuplicar"]');
    editInsumo(); o.modalNovo = !!document.querySelector("#i_nome");
    insDuplicar(id); aplicarImportInsumos([["Produto", "Unidade"], ["Teste planilha", "kg"]]);
    lancDraft = [{ desc: "Teste nota", qtd: 1, valor: 5, grupo: "CMV", fromIA: true }]; lmVincularModal(0);
    o.lanc = !!document.querySelector("#lp_nome"); o.lancTxt = !!document.querySelector("[data-prod-travado]"); lmSalvarNovoProduto(0); closeModal();
    salvarNovoInsumoFicha();
    DB.vendasPendentes = [{ data: hojeISO(), itens: [{ nome: "Teste PDV", codigo: "zz9", qtd: 1 }] }]; pdvVincularPendente(0, 0, "__revenda__"); o.pdv = DB.vendasPendentes.length;
    window._nfe = { fornecedor: "Fornecedor Demo", nNF: "990099", data: hojeISO(), total: 10, totalExtras: 0, itens: [{ desc: "Item sem cadastro zzq", qtd: 1, uCom: "UN", vUn: 10, vTotal: 10 }] };
    const l0 = DB.lancamentos.length; nfeConfirmModal(window._nfe); const sel = document.querySelector("#nfe_map_0");
    o.nfeNovo = !!sel.querySelector('option[value="novo"]'); o.nfeVazio = sel.value === ""; nfeAplicar(); o.nfeLanc = DB.lancamentos.length - l0; o.nfeAberta = !!document.querySelector("#nfe_map_0"); closeModal();
    o.criou = Object.keys(DB.insumos).length - n0;
    editInsumo(id); o.edita = !!document.querySelector("#i_nome"); closeModal();
    estCfgModal(); o.travaPresa = document.querySelector('[data-trava="prodTravado"]').disabled; estCfgTrava("prodTravado", false); o.segue = estCfg().prodTravado === true; closeModal();
    MEMBRO_SUB = { prod_criar: true }; o.marcado = podeCriarProd(); MEMBRO_SUB = null; o.antigo = podeCriarProd(); MEMBRO_NIVEL = "admin"; o.admin = podeCriarProd();
    MEMBRO_PERMS = null; MEMBRO_NIVEL = ""; o.dono = podeCriarProd(); return o;
  }, id);
  const esperado = { botao: false, dup: false, modalNovo: false, lanc: false, lancTxt: true, pdv: 1, nfeNovo: false, nfeVazio: true, nfeLanc: 0, nfeAberta: true, criou: 0, edita: true, travaPresa: true, segue: true, marcado: true, antigo: false, admin: true, dono: true };
  for (const k of Object.keys(esperado)) checa(m[k] === esperado[k], `${L} membro: ${k} = ${m[k]}, esperado ${esperado[k]}`);

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("estoque-travas: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("estoque-travas: ok");
