// Teste da região única de avisos (pedido de cliente, 18/12/2026): todo aviso cai em #toastRoot, por cima da tela.
// - abrir, empilhar e fechar avisos NÃO muda o getBoundingClientRect do conteúdo (topo, abas, indicadores, pesquisa, lista);
// - a região não pega clique fora dos cartões e não tira o foco do campo em uso;
// - todo aviso tem botão de fechar com nome acessível e alvo de toque de 44 px; o botão fecha;
// - aviso repetido vira ×N em vez de empilhar; o informativo sai sozinho; o que pede ação fica;
// - o aviso das notas pendentes saiu do fluxo de Contas a Pagar: "Ver notas pendentes" é a ação dele, Ignorar lembra
//   neste aparelho e ele volta quando a fila muda;
// - Esc fecha o aviso mais recente quando não há janela aberta; com janela, fecha a janela;
// - no celular a pilha fica acima dos botões do rodapé da janela e dentro da tela;
// - os popups de aviso do salvar (cópia no aparelho e conflito) têm X, fecham com Esc e deixam o caminho de volta na região.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node avisos.mjs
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
function checa(cond, msg) { if (!cond) falhas.push(msg); return cond; }

// posição e tamanho do conteúdo principal: nada disto pode mudar quando um aviso abre ou fecha
const medir = (pag) => pag.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 100) / 100).join(","); };
  return { topbar: r(".topbar"), view: r("#view"), abas: r("#view > .pill-filter.tabs, #view > .abas"), cartao: r("#view .card"), kpis: r("#cpKpis"), busca: r("#finBusca_contasPagar"), lista: r("#cpLista"), linha1: r("#cpLista .comp-row:not(.mob-head)"),
    rolagem: document.documentElement.scrollHeight + "x" + document.documentElement.scrollWidth, conteudo: (document.querySelector(".content") || {}).scrollHeight };
});
const avisosNaTela = (pag) => pag.evaluate(() => [...document.querySelectorAll("#toastRoot > .av:not(.av-sai)")].map((e) => ({ id: e.id, txt: e.textContent.replace(/\s+/g, " ").trim(), n: (e.querySelector(".av-n") || {}).dataset ? e.querySelector(".av-n").dataset.n || "" : "" })));
const limpar = (pag) => pag.evaluate(() => { document.querySelectorAll("#toastRoot > .av").forEach((e) => e.remove()); for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith("flow_aviso_ign:")) localStorage.removeItem(k); } if (typeof AV_IGN !== "undefined") AV_IGN.clear(); });

async function rodar(largura) {
  const L = `${largura}px`;
  const cel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, hasTouch: cel });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(1200);
  await limpar(pag);

  /* ---------- 1) Contas a Pagar: o aviso das notas pendentes está na região, não na tela ---------- */
  await pag.evaluate(() => { finTab = "pagar"; go("financeiro"); });
  await pag.waitForTimeout(500);
  checa(await pag.evaluate(() => pagtoPendentes().length) >= 2, `${L}: a demo precisa de notas aguardando definição de pagamento`);
  checa(await pag.locator("#view .pend-linha").count() === 0 && await pag.locator("#view .alert.pend-linha").count() === 0, `${L}: o aviso das notas pendentes ainda está dentro da tela`);
  checa(await pag.locator("#toastRoot > .av.pend-linha").count() === 1, `${L}: o aviso das notas pendentes não foi para a região de avisos`);
  const comAviso = await medir(pag);

  /* ---------- 2) fechar e abrir avisos não mexe em nada da tela ---------- */
  await pag.evaluate(() => document.querySelectorAll("#toastRoot > .av").forEach((e) => e.remove()));
  await pag.waitForTimeout(150);
  const semAviso = await medir(pag);
  checa(JSON.stringify(semAviso) === JSON.stringify(comAviso), `${L}: tirar o aviso mudou a tela\n   com: ${JSON.stringify(comAviso)}\n   sem: ${JSON.stringify(semAviso)}`);
  checa(semAviso.kpis && semAviso.lista && semAviso.busca && semAviso.topbar, `${L}: não achei o conteúdo para medir (${JSON.stringify(semAviso)})`);
  await pag.evaluate(() => {
    toast("Lançamento salvo"); toast("Lançamento salvo"); toast("Lançamento salvo");
    toast("Sem conexão com a nuvem agora. Tente de novo em instantes.", 9000);
    verAviso(); telaAvisoNovidades();
    aviso({ id: "avTesteErro", tipo: "erro", fixo: true, titulo: "O certificado digital vence em 5 dias.", texto: "Depois dessa data as notas da Sefaz param de chegar no Flow. Renove o e-CNPJ com a certificadora e envie o arquivo novo para a Lidera." });
    viewFinanceiro();   // a tela redesenha com a pilha cheia: o aviso das notas pendentes volta
  });
  await pag.waitForTimeout(600);
  const cheio = await medir(pag);
  checa(JSON.stringify(cheio) === JSON.stringify(semAviso), `${L}: abrir avisos mudou a tela\n   sem:   ${JSON.stringify(semAviso)}\n   cheio: ${JSON.stringify(cheio)}`);
  checa(await pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${L}: rolagem lateral com a pilha de avisos`);
  await pag.screenshot({ path: join(PRINTS, `avisos-pilha-${largura}.png`) });

  /* ---------- 3) a região: fixa, sem pegar clique, dentro da tela; cada aviso com fechar acessível de 44 px ---------- */
  const reg = await pag.evaluate(() => {
    const raiz = document.getElementById("toastRoot"), cs = getComputedStyle(raiz), rr = raiz.getBoundingClientRect();
    const avs = [...raiz.querySelectorAll(":scope > .av:not(.av-sai)")];
    const faixa = document.getElementById("flowPreviewFaixa"); const piso = faixa ? faixa.getBoundingClientRect().top : innerHeight;
    return { pos: cs.position, pe: cs.pointerEvents, n: avs.length, fora: avs.filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth + 0.5 || b.top < 0 || b.bottom > piso + 0.5; }).map((e) => e.id || e.textContent.slice(0, 30)),
      sobre: avs.some((e, i) => avs.slice(i + 1).some((o) => { const a = e.getBoundingClientRect(), b = o.getBoundingClientRect(); return a.bottom > b.top + 0.5 && b.bottom > a.top + 0.5; })),
      semX: avs.filter((e) => { const x = e.querySelector("button.av-x"); if (!x || !(x.getAttribute("aria-label") || "").trim()) return true; const b = x.getBoundingClientRect(), ps = getComputedStyle(x, "::after"); const extra = ps.display !== "none" && ps.content !== "none" ? -2 * parseFloat(ps.top || "0") : 0; return b.width + extra < 44 || b.height + extra < 44; }).map((e) => e.id || e.textContent.slice(0, 30)),
      papel: avs.every((e) => /^(status|alert)$/.test(e.getAttribute("role") || "")), larg: rr.width };
  });
  checa(reg.pos === "fixed" && reg.pe === "none", `${L}: a região deveria ser fixa e não pegar clique (${reg.pos}, ${reg.pe})`);
  checa(reg.n >= 5, `${L}: esperava a pilha com pelo menos 5 avisos, achei ${reg.n}`);
  checa(!reg.fora.length, `${L}: aviso fora da tela ou por cima da faixa do rodapé: ${reg.fora.join(" | ")}`);
  checa(!reg.sobre, `${L}: avisos um por cima do outro`);
  checa(!reg.semX.length, `${L}: aviso sem botão de fechar acessível de 44 px: ${reg.semX.join(" | ")}`);
  checa(reg.papel, `${L}: aviso sem role=status/alert`);
  // repetidos: um cartão só, com ×3, e o texto do toast continua sendo só a mensagem
  const rep = await pag.evaluate(() => { const t = [...document.querySelectorAll("#toastRoot .toast")].filter((e) => /Lançamento salvo/.test(e.textContent)); return { n: t.length, txt: t[0] && t[0].textContent, x: t[0] && t[0].querySelector(".av-n").dataset.n, oculto: t[0] && t[0].querySelector(".av-n").hidden }; });
  checa(rep.n === 1 && rep.txt === "Lançamento salvo" && rep.x === "×3" && rep.oculto === false, `${L}: três avisos iguais deveriam virar um com ×3 (${JSON.stringify(rep)})`);
  // clique num ponto do conteúdo ao lado da pilha chega ao conteúdo; e a região, vazia de cartões naquele ponto, não intercepta
  const passa = await pag.evaluate(() => { const raiz = document.getElementById("toastRoot"); const a = raiz.querySelector(".av"); raiz.insertAdjacentHTML("afterbegin", '<div id="avVao" style="height:40px;width:100%"></div>'); const v = document.getElementById("avVao").getBoundingClientRect(); const alvo = document.elementFromPoint(v.left + v.width / 2, v.top + 20); const ok = !!alvo && !raiz.contains(alvo); document.getElementById("avVao").remove(); return ok && !!a; });
  checa(passa, `${L}: a região de avisos interceptou o clique num espaço sem cartão`);
  // foco: o campo em uso continua com o foco quando um aviso chega
  const foco = await pag.evaluate(() => { const i = document.getElementById("finBusca_contasPagar"); i.focus(); toast("Aviso com o campo em uso"); verAviso(); return document.activeElement === i; });
  checa(foco, `${L}: o aviso tirou o foco do campo de pesquisa`);

  /* ---------- 4) o botão de fechar fecha; o informativo sai sozinho; o que pede ação fica ---------- */
  await pag.locator("#toastRoot > #avTesteErro .av-x").click(); await pag.waitForTimeout(450);
  checa(await pag.locator("#avTesteErro").count() === 0, `${L}: o botão de fechar não fechou o aviso`);
  checa(JSON.stringify(await medir(pag)) === JSON.stringify(semAviso), `${L}: fechar um aviso mudou a tela`);
  await pag.evaluate(() => toast("Some sozinho", 500)); await pag.waitForTimeout(1100);
  const depois = await avisosNaTela(pag);
  checa(!depois.some((a) => /Some sozinho/.test(a.txt)), `${L}: o aviso informativo não saiu sozinho`);
  checa(depois.some((a) => a.id === "verAviso") && depois.some((a) => a.id === "novAtualizar") && depois.some((a) => a.id === "avPagtoPend"), `${L}: aviso que pede ação sumiu sozinho (${depois.map((a) => a.id || a.txt.slice(0, 20)).join(", ")})`);

  /* ---------- 5) Esc: sem janela fecha o aviso mais recente; com janela, fecha a janela ---------- */
  await pag.evaluate(() => { document.querySelectorAll("#toastRoot .toast").forEach((e) => e.remove()); if (document.activeElement) document.activeElement.blur(); });
  const antesEsc = (await avisosNaTela(pag)).map((a) => a.id);
  await pag.keyboard.press("Escape"); await pag.waitForTimeout(450);
  const depoisEsc = (await avisosNaTela(pag)).map((a) => a.id);
  checa(depoisEsc.length === antesEsc.length - 1 && depoisEsc.join() === antesEsc.slice(0, -1).join(), `${L}: Esc deveria fechar só o aviso mais recente (${antesEsc.join(",")} → ${depoisEsc.join(",")})`);
  await pag.evaluate(() => { verAviso(); modal('<div class="modal-head"><h3>Janela de teste</h3><button class="x" onclick="closeModal()">×</button></div><div class="modal-body">corpo</div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="tSalvar">Salvar</button></div>'); });
  await pag.waitForTimeout(450);
  /* ---------- 6) com janela aberta: a pilha não cobre os botões do rodapé ---------- */
  const rodape = await pag.evaluate(() => { const pe = document.querySelector("#modalRoot .modal-foot").getBoundingClientRect(); const bot = document.getElementById("tSalvar").getBoundingClientRect();
    const cobre = [...document.querySelectorAll("#toastRoot > .av:not(.av-sai)")].filter((e) => { const b = e.getBoundingClientRect(); return b.bottom > bot.top + 0.5 && b.top < bot.bottom - 0.5 && b.right > bot.left + 0.5 && b.left < bot.right - 0.5; }).length;
    const alvo = document.elementFromPoint(bot.left + bot.width / 2, bot.top + bot.height / 2); return { cobre, alvo: !!alvo && alvo.id === "tSalvar", pe: Math.round(pe.top), base: getComputedStyle(document.getElementById("toastRoot")).getPropertyValue("--av-base") }; });
  checa(rodape.cobre === 0 && rodape.alvo, `${L}: aviso por cima do botão Salvar da janela (${JSON.stringify(rodape)})`);
  await pag.screenshot({ path: join(PRINTS, `avisos-janela-${largura}.png`) });
  const nAv = (await avisosNaTela(pag)).length;
  await pag.keyboard.press("Escape"); await pag.waitForTimeout(450);
  checa(await pag.locator("#modalRoot .modal").count() === 0 && (await avisosNaTela(pag)).length === nAv, `${L}: com janela aberta o Esc deveria fechar a janela e deixar os avisos`);

  /* ---------- 7) notas pendentes: Ignorar lembra neste aparelho, volta quando a fila muda, e a ação abre a aba ---------- */
  await limpar(pag);
  await pag.evaluate(() => { finTab = "pagar"; viewFinanceiro(); }); await pag.waitForTimeout(400);
  const txtPend = await pag.locator("#toastRoot > #avPagtoPend").innerText();
  const nPend = await pag.evaluate(() => pagtoPendentes().length);
  checa(new RegExp(`${nPend} notas? aguardando definição de pagamento`).test(txtPend) && /Ver notas pendentes/.test(txtPend), `${L}: texto do aviso das notas pendentes: "${txtPend.replace(/\s+/g, " ")}"`);
  await pag.locator("#toastRoot > #avPagtoPend .av-x").click(); await pag.waitForTimeout(450);
  await pag.evaluate(() => viewFinanceiro()); await pag.waitForTimeout(400);
  checa(await pag.locator("#avPagtoPend").count() === 0, `${L}: o aviso ignorado voltou ao redesenhar a tela`);
  checa(await pag.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("flow_aviso_ign:pagto:"))), `${L}: Ignorar não ficou guardado no aparelho`);
  await pag.evaluate(() => { const g = pagtoPendentes()[0]; g.ids.forEach((id) => { const l = DB.lancamentos.find((x) => x.id === id); delete l.pagtoPendente; }); viewFinanceiro(); });
  await pag.waitForTimeout(400);
  checa(await pag.locator("#toastRoot > #avPagtoPend").count() === 1, `${L}: a fila mudou e o aviso não voltou`);
  await pag.evaluate(() => { finTab = "dre"; viewFinanceiro(); }); await pag.waitForTimeout(500);
  checa(await pag.locator("#avPagtoPend").count() === 0, `${L}: o aviso de Contas a Pagar ficou na tela depois de trocar de aba`);
  await pag.evaluate(() => { finTab = "visao"; viewFinanceiro(); }); await pag.waitForTimeout(400);
  checa(await pag.locator("#toastRoot > #avPagtoPend").count() === 1 && !/aguardando definição de pagamento/.test(await pag.locator("#view").innerText()), `${L}: Visão Geral: o aviso deveria estar na região e não na tela`);
  await pag.locator("#toastRoot > #avPagtoPend .av-b").first().click(); await pag.waitForTimeout(500);
  checa(await pag.evaluate(() => finTab) === "pend" && /notas-pendentes/.test(await pag.evaluate(() => location.hash)), `${L}: "Ver notas pendentes" não abriu a aba`);
  checa(await pag.locator("#avPagtoPend").count() === 0, `${L}: o aviso continuou depois de abrir a aba Notas Pendentes`);

  /* ---------- 8) sem movimento: com prefers-reduced-motion o aviso não desliza ---------- */
  await pag.emulateMedia({ reducedMotion: "reduce" });
  const calmo = await pag.evaluate(() => { toast("Aviso calmo"); const e = [...document.querySelectorAll("#toastRoot .toast")].pop(); const cs = getComputedStyle(e); return { tp: cs.transitionProperty, raiz: getComputedStyle(document.getElementById("toastRoot")).transitionDuration }; });
  checa(!/transform/.test(calmo.tp) && /^0s/.test(calmo.raiz), `${L}: com movimento reduzido o aviso ainda desliza (${JSON.stringify(calmo)})`);
  await pag.emulateMedia({ reducedMotion: "no-preference" });

  /* ---------- 9) popups de aviso do salvar: têm X, fecham com Esc e deixam o caminho de volta ---------- */
  for (const [par, titulo, idAv, rot] of [["conflito=1", "Alterações ainda não salvas", "avConflito", "Ver opções"], ["bkp=1", "Alterações que não chegaram à nuvem", "avBkp", "Ver alterações"]]) {
    await pag.goto(BASE + "/?" + par, { waitUntil: "load" });   // demo: mock + o popup de aviso do salvar (preview_mock.js)
    await pag.waitForSelector("#modalRoot .modal-head h3", { timeout: 15000 }).catch(() => {});
    await pag.waitForTimeout(400);
    const h3 = await pag.locator("#modalRoot .modal-head h3").innerText().catch(() => "");
    checa(h3 === titulo, `${L} ?${par}: o popup não abriu ("${h3}")`);
    const x = pag.locator("#modalRoot .modal-head button.x");
    checa(await x.count() === 1 && /Agora não/.test((await x.getAttribute("aria-label")) || ""), `${L} ?${par}: popup de aviso sem botão de fechar`);
    await pag.keyboard.press("Escape"); await pag.waitForTimeout(500);
    checa(await pag.locator("#modalRoot .modal").count() === 0, `${L} ?${par}: Esc não fechou o popup`);
    const volta = pag.locator(`#toastRoot > #${idAv}`);
    checa(await volta.count() === 1 && (await volta.innerText()).includes(rot), `${L} ?${par}: depois de fechar, a região deveria guardar o caminho de volta`);
    if (await volta.count()) { await volta.locator(".av-b").first().click(); await pag.waitForTimeout(700); }
    if (par === "conflito=1") checa((await pag.locator("#modalRoot .modal-head h3").innerText().catch(() => "")) === titulo && await pag.locator(`#${idAv}`).count() === 0, `${L} ?${par}: "${rot}" não reabriu o popup`);
  }

  checa(!erros.length, `${L}: erro de JS: ${erros.join(" | ")}`);
  checa(!banco.length, `${L}: chamou o banco: ${banco.slice(0, 2).join(" | ")}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU avisos:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("OK avisos: região única, sem mexer no layout, com fechar acessível (1280 e 390 px)");
