// "Cadastrar produto novo" é permissão da pessoa, em Equipe → acesso dela (pedido do cliente piloto, 27/12/2026).
// (1) vem marcada e o membro antigo continua cadastrando; (2) desmarcar no cadastro do membro e salvar grava a permissão desligada;
// (3) desmarcado, o membro não cria por nenhum caminho (cadastro, duplicar, planilha, nota, lançamento, ficha, PDV) e continua editando;
// (4) dono e administrador sempre cadastram; (5) restaurante que tinha ligado a antiga chave geral continua com quem não foi marcado
//     sem cadastrar, e quem tinha sido liberado à mão continua liberado. 1280 e 390 px.
//
//   python3 ../preview_build.py && node produto-permissao.mjs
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
  pag.on("dialog", async (d) => { await d.dismiss(); });   // Cancelar
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  const U = (f, a) => pag.evaluate(f, a);
  const id = await U(() => Object.values(DB.insumos).filter(estEstocavel).find((i) => i.tipo !== "preparado").id);
  checa(await U(() => estCfg().prodTravado === undefined && !estCfg().semNegativo), `${L}: a demo devia começar sem nenhuma chave ligada`);

  // pelo cadastro da pessoa em Equipe
  const eq = await U(() => {
    const m = DB.equipe.find((x) => x.id === "mock-m-1"); delete m.sub.prod_novo; m.sub.prod_criar = false;   // salvo na época da chave geral: desmarcado sem ninguém pedir
    go("equipe"); editMembro(m.id); const c = document.querySelector('#mb_sub input[data-sub="prod_novo"]');
    const o = { antiga: !!document.querySelector('#mb_sub input[data-sub="prod_criar"]'), rotulo: c.parentElement.textContent.trim(), marcadaDeInicio: c.checked };
    membroSetNivel("chefe"); o.chefe = c.checked; membroSetNivel("gerente"); o.gerente = c.checked;
    MEMBRO_PERMS = m.permissoes.slice(); MEMBRO_SUB = Object.assign({}, m.sub); MEMBRO_NIVEL = "gerente"; o.antesPode = podeCriarProd(); MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_NIVEL = "";
    return o;
  });
  checa(eq.rotulo === "Cadastrar produto novo" && !eq.antiga && eq.marcadaDeInicio && !eq.chefe && eq.gerente && eq.antesPode, `${L} Equipe: a permissão devia vir marcada e o membro antigo devia cadastrar (${JSON.stringify(eq)})`);
  await pag.locator('#mb_sub input[data-sub="prod_novo"]').scrollIntoViewIfNeeded();
  await pag.click('#mb_sub input[data-sub="prod_novo"]');
  checa(await U(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, `${L} Equipe: a janela do acesso rola para o lado`);
  await pag.waitForTimeout(250);
  await pag.screenshot({ path: join(PRINTS, `produto-permissao-equipe-${largura}.png`) });
  await pag.click(".modal-foot .btn-primary");
  await pag.waitForTimeout(400);
  const gravado = await U(() => { const m = DB.equipe.find((x) => x.id === "mock-m-1"); return { v: m.sub.prod_novo, velha: "prod_criar" in m.sub, nivel: m.nivel, mov: m.sub.mov, erro: (document.querySelector("#mb_erro") || {}).textContent || "" }; });
  checa(gravado.v === false && !gravado.velha && gravado.nivel === "personalizado" && gravado.mov === true, `${L} Equipe: desmarcar e salvar devia gravar a permissão desligada (${JSON.stringify(gravado)})`);

  // o membro desmarcado, sem nenhuma chave geral ligada
  const m = await U((id) => {
    const eu = DB.equipe.find((x) => x.id === "mock-m-1");
    MEMBRO_PERMS = ["insumos", "estoque", "fichas", "financeiro"]; MEMBRO_SUB = Object.assign({}, eu.sub, { nota: true, mov: true }); MEMBRO_NIVEL = "personalizado"; MEMBRO_SETORES = null;
    const n0 = Object.keys(DB.insumos).length, o = { semChave: estCfg().prodTravado === undefined };
    go("insumos"); o.botao = /Novo produto/.test(document.querySelector("#topActions").textContent);
    o.dup = !!document.querySelector('[onclick^="insDuplicar"]');
    editInsumo(); o.modalNovo = !!document.querySelector("#i_nome");
    insDuplicar(id); aplicarImportInsumos([["Produto", "Unidade"], ["Teste planilha", "kg"]]);
    lancDraft = [{ desc: "Teste nota", qtd: 1, valor: 5, grupo: "CMV", fromIA: true }]; lmVincularModal(0);
    o.lanc = !!document.querySelector("#lp_nome"); o.lancTxt = /Seu acesso não permite cadastrar produto novo/.test((document.querySelector("[data-prod-travado]") || {}).textContent || ""); lmSalvarNovoProduto(0); closeModal();
    salvarNovoInsumoFicha();
    DB.vendasPendentes = [{ data: hojeISO(), itens: [{ nome: "Teste PDV", codigo: "zz9", qtd: 1 }] }]; pdvVincularPendente(0, 0, "__revenda__"); o.pdv = DB.vendasPendentes.length;
    window._nfe = { fornecedor: "Fornecedor Demo", nNF: "990099", data: hojeISO(), total: 10, totalExtras: 0, itens: [{ desc: "Item sem cadastro zzq", qtd: 1, uCom: "UN", vUn: 10, vTotal: 10 }] };
    const l0 = DB.lancamentos.length; nfeConfirmModal(window._nfe); const sel = document.querySelector("#nfe_map_0");
    o.nfeNovo = !!sel.querySelector('option[value="novo"]'); o.nfeVazio = sel.value === ""; nfeAplicar(); o.nfeLanc = DB.lancamentos.length - l0; o.nfeAberta = !!document.querySelector("#nfe_map_0"); closeModal();
    o.criou = Object.keys(DB.insumos).length - n0;
    editInsumo(id); o.edita = !!document.querySelector("#i_nome"); closeModal();
    // quem pode, caso a caso
    MEMBRO_SUB = { prod_novo: true }; o.marcado = podeCriarProd(); MEMBRO_SUB = { prod_novo: false }; o.desmarcado = podeCriarProd();
    MEMBRO_SUB = null; o.semSub = podeCriarProd(); MEMBRO_SUB = { mov: true }; o.subAntigo = podeCriarProd(); MEMBRO_SUB = { mov: true, prod_criar: false }; o.subDaChave = podeCriarProd();
    go("insumos"); o.botaoVolta = /Novo produto/.test(document.querySelector("#topActions").textContent);
    // restaurante que tinha ligado a antiga chave geral: o padrão de quem nunca foi marcado é não cadastrar
    estCfg().prodTravado = true;
    o.legSemSub = podeCriarProd(); MEMBRO_SUB = null; o.legNulo = podeCriarProd(); MEMBRO_SUB = { prod_criar: true }; o.legMarcado = podeCriarProd(); MEMBRO_SUB = { prod_criar: true, prod_novo: false }; o.legDesmarcouDepois = podeCriarProd();
    MEMBRO_NIVEL = "admin"; MEMBRO_SUB = null; o.admin = podeCriarProd();
    MEMBRO_PERMS = null; MEMBRO_NIVEL = ""; o.dono = podeCriarProd();
    const outro = DB.equipe.find((x) => x.id === "mock-m-3"); delete outro.sub.prod_novo; editMembro(outro.id); let c = document.querySelector('#mb_sub input[data-sub="prod_novo"]');
    o.legCaixa = c.checked; membroSetNivel("gerente"); o.legModelo = c.checked; closeModal();
    outro.sub.prod_criar = true; editMembro(outro.id); c = document.querySelector('#mb_sub input[data-sub="prod_novo"]'); o.legCaixaLiberado = c.checked; closeModal(); delete outro.sub.prod_criar;
    delete estCfg().prodTravado; return o;
  }, id);
  const esperado = { semChave: true, botao: false, dup: false, modalNovo: false, lanc: false, lancTxt: true, pdv: 1, nfeNovo: false, nfeVazio: true, nfeLanc: 0, nfeAberta: true, criou: 0, edita: true, 
    marcado: true, desmarcado: false, semSub: true, subAntigo: true, subDaChave: true, botaoVolta: true, legSemSub: false, legNulo: false, legMarcado: true, legDesmarcouDepois: false, admin: true, dono: true,
    legCaixa: false, legModelo: false, legCaixaLiberado: true };
  for (const k of Object.keys(esperado)) checa(m[k] === esperado[k], `${L} membro: ${k} = ${m[k]}, esperado ${esperado[k]}`);

  // nada disso depende da trava de saldo do estoque, nem mexe nela
  checa(await U(() => !estCfg().semNegativo), `${L}: a permissão de produto mexeu na trava de saldo`);
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("produto-permissao: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("produto-permissao: ok");
