// "Excluir produto" é permissão da pessoa, em Equipe → acesso dela (pedido de cliente, dez/2026: um produto em uso foi excluído por engano).
// (1) a caixinha vem marcada e o membro antigo continua excluindo; (2) desmarcar no cadastro do membro e salvar grava a permissão desligada,
// sem mexer em "Cadastrar produto novo"; (3) desmarcado, a lixeira some em Produtos e nos preparados das Fichas Técnicas, o caminho direto
// avisa e não apaga, e a pessoa continua editando produto, excluindo ficha e excluindo lançamento; (4) dono e administrador sempre excluem.
// 1280 e 390 px.
//
//   python3 ../preview_build.py && node produto-excluir.mjs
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
  pag.on("dialog", async (d) => { await d.dismiss(); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  const U = (f, a) => pag.evaluate(f, a);
  const ids = await U(() => ({ prod: Object.values(DB.insumos).find((i) => i.tipo !== "preparado" && !insUsos(i.id).length).id, emUso: Object.values(DB.insumos).find((i) => i.tipo !== "preparado" && insUsos(i.id).length).id,
    prep: Object.values(DB.insumos).find((i) => i.tipo === "preparado").id, lanc: DB.lancamentos.find((l) => l.insumoId && +l.valor > 0).id, n: Object.keys(DB.insumos).length }));

  // pelo cadastro da pessoa em Equipe
  const eq = await U(() => {
    const m = DB.equipe.find((x) => x.id === "mock-m-1"); delete m.sub.prod_excluir;   // membro de antes de a caixinha existir
    go("equipe"); editMembro(m.id); const c = document.querySelector('#mb_sub input[data-sub="prod_excluir"]'); const novo = document.querySelector('#mb_sub input[data-sub="prod_novo"]');
    const o = { rotulo: c.parentElement.textContent.trim(), marcadaDeInicio: c.checked, novoAntes: novo.checked };
    membroSetNivel("chefe"); o.chefe = c.checked; membroSetNivel("gerente"); o.gerente = c.checked;
    MEMBRO_PERMS = m.permissoes.slice(); MEMBRO_SUB = Object.assign({}, m.sub); MEMBRO_NIVEL = "gerente"; o.antesPode = podeExcluirProd(); MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_NIVEL = "";
    return o;
  });
  checa(eq.rotulo === "Excluir produto" && eq.marcadaDeInicio && !eq.chefe && eq.gerente && eq.antesPode, `${L} Equipe: a permissão devia vir marcada e o membro antigo devia excluir (${JSON.stringify(eq)})`);
  await pag.locator('#mb_sub input[data-sub="prod_excluir"]').scrollIntoViewIfNeeded();
  await pag.click('#mb_sub input[data-sub="prod_excluir"]');
  await U(() => { const st = [...document.querySelectorAll("#mb_setores_box input[data-setor]")]; if (st.length && !st.some((c) => c.checked)) st[0].checked = true; });   // com setores na demo, salvar pede um setor marcado
  checa(await U(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, `${L} Equipe: a janela do acesso rola para o lado`);
  await pag.waitForTimeout(250);
  await pag.screenshot({ path: join(PRINTS, `produto-excluir-equipe-${largura}.png`) });
  await pag.click(".modal-foot .btn-primary");
  await pag.waitForTimeout(400);
  const gravado = await U(() => { const m = DB.equipe.find((x) => x.id === "mock-m-1"); return { v: m.sub.prod_excluir, novo: m.sub.prod_novo, nivel: m.nivel, mov: m.sub.mov, erro: (document.querySelector("#mb_erro") || {}).textContent || "", aberta: !!document.querySelector("#modalRoot .modal") }; });
  checa(gravado.erro === "" && !gravado.aberta, `${L} Equipe: salvar o acesso não fechou a janela (${JSON.stringify(gravado)})`);
  checa(gravado.v === false && gravado.novo === true && gravado.nivel === "personalizado" && gravado.mov === true, `${L} Equipe: desmarcar e salvar devia gravar só a permissão de excluir desligada (${JSON.stringify(gravado)})`);
  // reabrir e salvar sem mexer: continua desligada (e a de cadastrar, ligada)
  await U(() => editMembro("mock-m-1")); await pag.waitForTimeout(250);
  const reab = await U(() => ({ exc: document.querySelector('#mb_sub input[data-sub="prod_excluir"]').checked, novo: document.querySelector('#mb_sub input[data-sub="prod_novo"]').checked }));
  await pag.click(".modal-foot .btn-primary"); await pag.waitForTimeout(400);
  const gravado2 = await U(() => { const m = DB.equipe.find((x) => x.id === "mock-m-1"); return { v: m.sub.prod_excluir, novo: m.sub.prod_novo, aberta: !!document.querySelector("#modalRoot .modal") }; });
  checa(reab.exc === false && reab.novo === true && gravado2.v === false && gravado2.novo === true && !gravado2.aberta, `${L} Equipe: reabrir e salvar mudou a permissão (${JSON.stringify({ reab, gravado2 })})`);

  // o membro desmarcado
  const m = await U((ids) => {
    const eu = DB.equipe.find((x) => x.id === "mock-m-1"); const o = {};
    MEMBRO_PERMS = ["insumos", "estoque", "fichas", "financeiro"]; MEMBRO_SUB = Object.assign({}, eu.sub, { nota: true, mov: true, fin_nota: true }); MEMBRO_NIVEL = "personalizado"; MEMBRO_SETORES = null;
    const avisos = () => (document.querySelector("#toastRoot") || {}).textContent || "";
    go("insumos"); o.lixeira = !!document.querySelector('#view [onclick^="delInsumo"]'); o.lapis = !!document.querySelector('#view [onclick^="editInsumo"]'); o.novo = /Novo produto/.test(document.querySelector("#topActions").textContent);
    delInsumo(ids.prod); o.confirma = !!document.getElementById("uxConfirm"); o.aviso = /Seu acesso não permite excluir produto/.test(avisos());
    delInsumo(ids.emUso); o.troca = !!document.querySelector("#modalRoot .modal"); closeModal();
    go("fichas"); o.lixeiraPrep = !!document.querySelector('#view [onclick*="delInsumo"]'); o.lixeiraFicha = !!document.querySelector('#view [onclick*="delFicha"]');
    editPreparado(ids.prep); o.modalPrep = !!document.querySelector("#modalRoot .modal"); o.excluirNoModal = !!document.querySelector('#modalRoot [onclick^="delInsumo"]'); closeModal();
    editInsumo(ids.prod); o.edita = !!document.querySelector("#i_nome"); closeModal();
    o.ficaram = Object.keys(DB.insumos).length === ids.n && !!DB.insumos[ids.prod] && !!DB.insumos[ids.emUso] && !!DB.insumos[ids.prep];
    // excluir lançamento não depende desta permissão: a confirmação abre
    delLancamento(ids.lanc); o.lancConfirma = /Excluir este lançamento\?/.test((document.getElementById("uxConfirm") || {}).textContent || ""); const c = document.getElementById("uxConfirm"); if (c) c.remove();
    // com a caixinha marcada: a lixeira volta e a confirmação abre
    MEMBRO_SUB = Object.assign({}, MEMBRO_SUB, { prod_excluir: true });
    go("insumos"); o.lixeiraCom = !!document.querySelector('#view [onclick^="delInsumo"]');
    delInsumo(ids.prod); o.confirmaCom = /Excluir o produto/.test((document.getElementById("uxConfirm") || {}).textContent || ""); const c2 = document.getElementById("uxConfirm"); if (c2) c2.remove();
    go("fichas"); o.lixeiraPrepCom = !!document.querySelector('#view [onclick*="delInsumo"]');
    // quem pode, caso a caso
    MEMBRO_SUB = { prod_excluir: false }; o.desmarcado = podeExcluirProd(); MEMBRO_SUB = null; o.semSub = podeExcluirProd(); MEMBRO_SUB = { mov: true, prod_novo: false }; o.subAntigo = podeExcluirProd();
    MEMBRO_NIVEL = "admin"; MEMBRO_SUB = { prod_excluir: false }; o.admin = podeExcluirProd();
    MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_NIVEL = ""; o.dono = podeExcluirProd();
    go("insumos"); o.lixeiraDono = !!document.querySelector('#view [onclick^="delInsumo"]');
    return o;
  }, ids);
  const esperado = { lixeira: false, lapis: true, novo: true, confirma: false, aviso: true, troca: false, lixeiraPrep: false, lixeiraFicha: true, modalPrep: true, excluirNoModal: false, edita: true, ficaram: true,
    lancConfirma: true, lixeiraCom: true, confirmaCom: true, lixeiraPrepCom: true, desmarcado: false, semSub: true, subAntigo: true, admin: true, dono: true, lixeiraDono: true };
  for (const k of Object.keys(esperado)) checa(m[k] === esperado[k], `${L} membro: ${k} = ${m[k]}, esperado ${esperado[k]}`);

  // a tela de Produtos do membro sem a permissão: lápis sem lixeira, sem rolagem lateral
  await U(() => { const eu = DB.equipe.find((x) => x.id === "mock-m-1"); MEMBRO_PERMS = ["insumos", "estoque", "fichas"]; MEMBRO_SUB = Object.assign({}, eu.sub); MEMBRO_NIVEL = "personalizado"; document.querySelectorAll("#toastRoot > *").forEach((e) => e.remove()); go("insumos"); });
  await pag.waitForTimeout(300);
  await pag.screenshot({ path: join(PRINTS, `produto-excluir-produtos-${largura}.png`) });
  await U(() => { MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_NIVEL = ""; });
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("produto-excluir: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("produto-excluir: ok");
