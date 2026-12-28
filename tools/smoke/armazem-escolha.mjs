// #352: Ajuste e Contagem não abrem mais no Estoque principal sem a pessoa perceber.
// - ± Ajuste e Nova contagem: com mais de um armazém, começam sem armazém e não gravam sem escolher;
// - Saída, Perda e Ajuste dividem o armazém ao trocar de aba; a Entrada tem o padrão próprio;
// - kardex: tocar no saldo de um armazém filtra, e o ± Ajuste abre nele;
// - ajuste e transferência à mão avisam o administrador; saída e perda não;
// - com um armazém só, tudo funciona como antes.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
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
const checa = (c, m) => { if (!c) falhas.push(m); return c; };
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();

async function rodar(largura) {
  const L = `${largura}px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/#/estoque", { waitUntil: "load" });   // demo: restaurante fictício completo (padrão, com vários armazéns)
  await pag.waitForTimeout(900);
  const U = (f, a) => pag.evaluate(f, a);
  const id = await U(() => {
    const i = Object.values(DB.insumos).find((x) => estEstocavel(x) && x.tipo !== "preparado" && x.uni === "kg");
    window.__id = i.id;
    window.__zera = () => { i.estoquePor = { [EST_ARM_PRINCIPAL]: 10, "cozinha-quente": 5 }; i.estoqueAtual = 15; estMovDraft = null; estContDraft = null; estTransfDraft = null; closeModal(); rascLimpar("mov"); rascLimpar("cont"); };
    window.__saldo = () => [estSaldoArm(i, EST_ARM_PRINCIPAL), estSaldoArm(i, "cozinha-quente")];
    window.__toast = () => document.getElementById("toastRoot").textContent;
    __zera(); return i.id;
  });
  // print sem os avisos por cima e depois da animação da janela
  const print = async (nome) => { if (largura >= 600) return; await U(() => { document.getElementById("toastRoot").innerHTML = ""; }); await pag.waitForTimeout(500); await pag.screenshot({ path: join(PRINTS, nome) }); };
  const lateral = () => U(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  const digita = (v) => pag.locator("#em_linhas .em-q").first().fill(v);
  const registrar = async () => { await pag.locator("#modalRoot .modal-foot .btn-primary").click(); await pag.waitForTimeout(200); };
  const aba = (t) => pag.locator("#modalRoot .em-tipos .em-tp", { hasText: t }).click();
  const armVal = () => pag.locator("#em_arm").inputValue();

  // (1) Ajuste pelo kardex "todos": vazio, mostra os dois saldos e não grava sem escolher
  await U(() => estKardex(__id));
  await pag.locator("#modalRoot button", { hasText: "± Ajuste" }).click();
  checa((await armVal()) === "", `${L}: o Ajuste abriu com o armazém "${await armVal()}"`);
  const linha = await pag.locator("#em_linhas .em-saldo").first().innerText();
  checa(/Estoque principal 10/.test(linha) && /Cozinha quente 5/.test(linha), `${L}: sem armazém, a linha devia mostrar os dois saldos ("${linha}")`);
  await digita("7");
  const n0 = await U(() => estMovs().length);
  await registrar();
  checa((await U(() => estMovs().length)) === n0 && /Escolha o armazém/.test(await U(() => __toast())), `${L}: registrou o ajuste sem armazém, ou não avisou`);
  checa(!(await lateral()), `${L}: rolagem lateral no Ajuste`);
  await print("armazem-ajuste-390.png");
  await pag.locator("#em_arm").selectOption("cozinha-quente");
  await registrar();
  let s = await U(() => __saldo());
  checa(s[0] === 10 && s[1] === 7, `${L}: depois de escolher a cozinha, saldos ${s}`);

  // (2) aviso ao administrador: ajuste sim, com produto, quantidade, armazém
  const av = await U(() => notifs().filter((n) => /^Ajuste de estoque/.test(n.titulo)).pop());
  checa(av && av.alvo.admin && /Ajuste de estoque: Cozinha quente/.test(av.titulo) && /5.*→ 7/.test(av.texto) && /por /.test(av.texto), `${L}: aviso do ajuste ${JSON.stringify(av)}`);

  // (3) Saída na cozinha → ± Ajuste mantém a cozinha, escolhida à mão ou vinda do padrão das saídas
  for (const modo of ["escolhida", "padrão"]) {
    await U((m) => { __zera(); window.__av = estCfg().armVendas; estCfg().armVendas = m === "padrão" ? "cozinha-quente" : EST_ARM_PRINCIPAL; estMovModal("saida", __id); }, modo);
    if (modo === "escolhida") await pag.locator("#em_arm").selectOption("cozinha-quente");
    await aba("Perda"); checa((await armVal()) === "cozinha-quente", `${L} (${modo}): Perda trocou o armazém`);
    await aba("Ajuste"); checa((await armVal()) === "cozinha-quente", `${L} (${modo}): Ajuste trocou o armazém para "${await armVal()}"`);
    await digita("4"); await registrar();
    s = await U(() => { estCfg().armVendas = window.__av; return __saldo(); });
    checa(s[0] === 10 && s[1] === 4, `${L} (${modo}): saldos ${s}, esperado 10 e 4`);
  }
  // Ajuste vazio → Saída volta ao padrão das saídas; Entrada → Ajuste abre vazio
  await U(() => { __zera(); estMovModal("ajuste", __id); });
  await aba("Saída"); checa((await armVal()) === (await U(() => estCfg().armVendas)), `${L}: Ajuste vazio → Saída sem o padrão das saídas`);
  await U(() => { __zera(); estMovModal("entrada", __id); });
  await aba("Ajuste"); checa((await armVal()) === "", `${L}: Entrada → Ajuste devia abrir vazio`);
  // janela aberta sem tipo (#132): o armazém ainda não estava à vista, então o Ajuste também abre vazio
  await U(() => { __zera(); window.__av = estCfg().armVendas; estCfg().armVendas = "cozinha-quente"; estMovModal("", __id); });
  await aba("Ajuste"); checa((await armVal()) === "", `${L}: sem tipo → Ajuste devia abrir vazio, abriu "${await armVal()}"`);
  await U(() => { __zera(); estMovModal("", __id); });
  await aba("Saída"); checa((await armVal()) === "cozinha-quente", `${L}: sem tipo → Saída sem o padrão das saídas`);
  await U(() => { estCfg().armVendas = window.__av; });
  // rascunho antigo de ajuste, com o principal posto pelo app: pede para escolher de novo
  await U(() => { __zera(); estMovDraft = { tipo: "ajuste", data: hojeISO(), arm: EST_ARM_PRINCIPAL, armManual: false, obs: "", motivo: "", itens: [{ insumoId: __id, q: "3", custo: 0 }] }; estMovModal("ajuste", "", true); });
  checa((await armVal()) === "", `${L}: rascunho antigo de ajuste voltou no principal`);

  // (4) kardex filtrado na cozinha → ± Ajuste na cozinha
  await U(() => { __zera(); estKardex(__id); });
  await pag.locator('[data-kx-arm="cozinha-quente"]').click();
  const kx = await U(() => ({ on: document.querySelector('[data-kx-arm="cozinha-quente"]').getAttribute("aria-pressed"), arms: [...document.querySelectorAll("#modalRoot tbody tr td:nth-child(3)")].map((t) => t.textContent) }));
  checa(kx.on === "true" && kx.arms.every((a) => a === "Cozinha quente"), `${L}: o kardex não filtrou ${JSON.stringify(kx)}`);
  checa(!(await lateral()), `${L}: rolagem lateral no kardex`);
  await print("armazem-kardex-390.png");
  await pag.locator("#modalRoot button", { hasText: "± Ajuste" }).click();
  checa((await armVal()) === "cozinha-quente", `${L}: do kardex da cozinha, o Ajuste abriu em "${await armVal()}"`);

  // (5) Saída e Perda não avisam o administrador; transferência avisa
  for (const tipo of ["saida", "perda"]) {
    const d = await U((t) => { __zera(); const a = notifs().length, m = estMovs().length; estMovModal(t, __id); estMovUsarArm(EST_ARM_PRINCIPAL); document.querySelector(".em-q").value = "1"; estMovSalvar(); return [notifs().length - a, estMovs().length - m]; }, tipo);
    checa(d[0] === 0 && d[1] === 1, `${L}: ${tipo} avisou ou não gravou ${d}`);
  }
  const tr = await U(() => { __zera(); const a = notifs().length; estTransfModal("", { de: EST_ARM_PRINCIPAL, para: "cozinha-quente", itens: [{ insumoId: __id, q: "2" }] }); estTransfSalvar(); return { n: notifs().length - a, u: notifs().filter((n) => /^Transferência/.test(n.titulo)).pop() || { alvo: {} }, s: __saldo() }; });
  checa(tr.n === 1 && tr.u.alvo.admin && /Transferência: Estoque principal → Cozinha quente/.test(tr.u.titulo) && / 2 /.test(tr.u.texto) && tr.s[0] === 8 && tr.s[1] === 7, `${L}: transferência ${JSON.stringify(tr)}`);

  // (6) Nova contagem: começa pela escolha
  await U(() => { __zera(); estContFiltro = "todos"; estoqueTab = "contar"; viewEstoque(); estContagemNova(); });
  checa((await pag.locator("#ec_arm").inputValue()) === "" && !(await pag.locator("#ec_rows").count()), `${L}: a contagem abriu com armazém ou com produtos`);
  await print("armazem-contagem-390.png");
  const c0 = await U(() => estContagens().length);
  await registrar();
  checa((await U(() => estContagens().length)) === c0 && await pag.locator("#ec_arm").count() === 1, `${L}: contagem seguiu sem armazém`);
  await pag.locator("#ec_arm").selectOption("cozinha-quente");
  checa(await pag.locator("#ec_rows").count() === 1 && /Cozinha quente/.test(await pag.locator("#modalRoot h3").innerText()), `${L}: escolher o armazém não abriu a contagem dele`);
  const ct = await U(() => { estContSet(__id, "9"); estContagemSalvar("manter"); return { arm: estContagens().slice(-1)[0].arm, s: __saldo() }; });
  checa(ct.arm === "cozinha-quente" && ct.s[0] === 10 && ct.s[1] === 9, `${L}: contagem da cozinha ${JSON.stringify(ct)}`);

  // (7) um armazém só: como antes, sem campo vazio; a Posição tem uma coluna de quantidade
  await U(() => { __zera(); window.__arms = DB.fin.armazens; DB.fin.armazens = __arms.filter((a) => a.id === EST_ARM_PRINCIPAL); const i = DB.insumos[__id]; i.estoquePor = { [EST_ARM_PRINCIPAL]: 10 }; i.estoqueAtual = 10; estMovModal("ajuste", __id); });
  checa(await pag.locator("#em_arm").count() === 0, `${L}: um armazém: apareceu o campo armazém`);
  await digita("6"); await registrar();
  checa((await U(() => +DB.insumos[__id].estoqueAtual)) === 6, `${L}: um armazém: o ajuste não gravou`);
  await U(() => { estContDraft = null; estContagemNova(); });
  checa(await pag.locator("#ec_rows").count() === 1, `${L}: um armazém: a contagem pediu armazém`);
  await U(() => { estContDraft = null; closeModal(); estoqueTab = "contagem"; viewEstoque(); });
  checa(await U(() => [...document.querySelectorAll("table.est-pos thead th")].some((t) => /^Total \(todos os armazéns\)/.test(t.textContent.trim()))), `${L}: a coluna única da Posição sem o rótulo novo`);
  checa(!(await lateral()), `${L}: rolagem lateral na Posição`);
  await U(() => { document.documentElement.style.scrollBehavior = "auto"; document.querySelector("table.est-pos").scrollIntoView(); });
  await print("armazem-posicao-390.png");
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}
await rodar(1280);
await rodar(390);
await nav.close(); srv.close();
if (falhas.length) { console.error("armazem-escolha: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("armazem-escolha: ok");
