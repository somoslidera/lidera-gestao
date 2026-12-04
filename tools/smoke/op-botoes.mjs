// Teste dos botões da ordem de produção já gravada (#146), contra o restaurante fictício do preview (5 ordens, uma por
// status), em 1280 e 390 px (com toque). A ação principal segue o status:
//  - Planejada: "Gerar requisição" (com setor de produção, permissão e insumos); com um armazém só, "Registrar produzido";
//  - Insumos requisitados e Em produção: "Registrar produzido";
//  - Concluída e Cancelada: nenhuma (só leitura), com Imprimir e Duplicar;
//  - o cartão da lista mostra a mesma ação principal do detalhe;
//  - "Cancelar ordem" não fica na barra: só no menu "⋯", e pede a confirmação do Flow (uxConfirma, nunca o confirm()
//    do navegador); "Voltar" não cancela, confirmar cancela;
//  - Duplicar abre uma ordem nova (rascunho, nada gravado) com os mesmos preparados;
//  - o livro do estoque não muda; sem rolagem lateral, sem erro de JS e sem chamada ao banco.
//
//   python3 ../preview_build.py && node op-botoes.mjs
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

// o que se vê no rodapé da ordem aberta: botões fora do menu ⋯ (visíveis), o principal, e o que está dentro do ⋯
const rodape = () => {
  const vis = (b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== "hidden"; };
  const foot = document.querySelector(".modal-foot");
  if (!foot) return null;
  const fora = [...foot.querySelectorAll("button")].filter((b) => !b.closest(".dd-menu") && vis(b)).map((b) => b.textContent.trim());
  const prim = [...foot.querySelectorAll(".btn-primary")].filter((b) => !b.closest(".dd-menu")).map((b) => b.textContent.trim());
  const mais = [...foot.querySelectorAll(".op-dd .dd-menu button")].map((b) => b.textContent.trim());
  return { h: (document.querySelector(".modal-head h3") || {}).textContent || "", fora, prim, mais, temDD: !!foot.querySelector(".op-dd .op-mais") };
};

const ESPERADO = {
  "mock-op-5": { st: "aberta", prim: /Gerar requisição/ },
  "mock-op-4": { st: "requisitada", prim: /Registrar produzido/ },
  "mock-op-3": { st: "producao", prim: /Registrar produzido/ },
  "mock-op-1": { st: "concluida", prim: null },
  "mock-op-2": { st: "cancelada", prim: null },
};

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
  const pag = await ctx.newPage();
  const erros = [], banco = [], dialogos = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co|preview-sem-banco\.invalid/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => { dialogos.push(d.message()); d.dismiss(); });
  const L = `${largura}px`;
  const espera = (ms = 300) => pag.waitForTimeout(ms);
  const lateral = async (onde) => {
    if (!mob) return;
    const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    checa(sobra <= 1, `${L} ${onde}: rolagem lateral (${sobra}px)`);
  };

  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof DB === "object" && DB._previewMock, null, { timeout: 15000 }).catch(() => {});
  await espera(1500);
  await pag.goto(BASE + "/#/estoque/producao/ordens", { waitUntil: "load" });   // demo: mesma sessão (restaurante fictício já montado)
  await espera(1200);
  const livro0 = await pag.evaluate(() => (DB.estoqueMov || []).length);
  const ids = await pag.evaluate(() => estOrdens().map((o) => o.id + ":" + o.status));
  checa(Object.keys(ESPERADO).every((id) => ids.includes(id + ":" + ESPERADO[id].st)), `${L}: o preview não tem as 5 ordens esperadas ${JSON.stringify(ids)}`);
  await pag.locator('#op_st button[data-st="todas"]').click(); await espera();

  for (const [id, esp] of Object.entries(ESPERADO)) {
    // cartão: a mesma ação principal
    const card = await pag.evaluate((id) => { const c = document.querySelector(`#op_lista .op-card[data-op="${id}"]`); const b = c && c.querySelector(".op-card-acts .btn"); return b ? { t: b.textContent.trim(), p: b.classList.contains("btn-primary") } : null; }, id);
    checa(card, `${L} ${id}: cartão não está na lista (Todas)`);
    if (card) checa(esp.prim ? (card.p && esp.prim.test(card.t)) : (!card.p && card.t === "Abrir"), `${L} ${id} (${esp.st}): cartão com "${card.t}"`);
    await pag.locator(`#op_lista .op-card[data-op="${id}"]`).click(); await espera();
    const r = await pag.evaluate(rodape);
    checa(r && /Ordem de produção/.test(r.h), `${L} ${id}: não abriu o detalhe`);
    if (!r) continue;
    if (esp.prim) checa(r.prim.length === 1 && esp.prim.test(r.prim[0]), `${L} ${id} (${esp.st}): principal ${JSON.stringify(r.prim)}, esperado ${esp.prim}`);
    else checa(r.prim.length === 0, `${L} ${id} (${esp.st}): ordem fechada com principal ${JSON.stringify(r.prim)}`);
    // Cancelar ordem nunca na barra
    checa(!r.fora.some((t) => /Cancelar ordem/.test(t)), `${L} ${id}: "Cancelar ordem" na barra ${JSON.stringify(r.fora)}`);
    checa(r.fora.some((t) => /Imprimir/.test(t)), `${L} ${id}: sem Imprimir ${JSON.stringify(r.fora)}`);
    if (esp.st === "aberta") checa(!r.fora.some((t) => /Registrar produzido/.test(t)), `${L} ${id}: planejada mostra "Registrar produzido" ${JSON.stringify(r.fora)}`);
    if (esp.st === "requisitada" || esp.st === "producao") checa(!r.fora.some((t) => /Gerar requisição|Nova requisição|Duplicar/.test(t)), `${L} ${id}: secundárias demais ${JSON.stringify(r.fora)}`);
    if (esp.prim) checa(r.temDD && r.mais.includes("Cancelar ordem"), `${L} ${id}: "Cancelar ordem" não está no ⋯ ${JSON.stringify(r)}`);
    else checa(!r.temDD && !r.mais.length && r.fora.includes("Duplicar"), `${L} ${id}: fechada deveria ter Imprimir e Duplicar, sem ⋯ ${JSON.stringify(r)}`);
    if (id === "mock-op-5" || id === "mock-op-1") {
      await pag.screenshot({ path: join(PRINTS, `op-botoes-${esp.st}-${largura}.png`) });
    }
    await lateral(id);
    await pag.evaluate(() => closeModal()); await espera(150);
  }

  // ---------- Cancelar pelo ⋯ com a confirmação do Flow ----------
  await pag.locator('#op_lista .op-card[data-op="mock-op-5"]').click(); await espera();
  await pag.locator(".modal-foot .op-dd .op-mais").click({ timeout: 3000 }); await espera(200);
  let e = await pag.evaluate(() => { const m = document.querySelector(".op-dd .dd-menu"); const b = m && [...m.querySelectorAll("button")].find((x) => /Cancelar ordem/.test(x.textContent)); const r = b && b.getBoundingClientRect();
    return { aberto: !!(m && getComputedStyle(m).display !== "none"), noTela: !!r && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, h: r ? r.height : 0 }; });
  checa(e.aberto && e.noTela, `${L}: menu ⋯ não abriu na tela ${JSON.stringify(e)}`);
  if (mob) checa(e.h >= 38, `${L}: "Cancelar ordem" no ⋯ com ${e.h}px`);
  await pag.screenshot({ path: join(PRINTS, `op-botoes-mais-${largura}.png`) });
  await pag.locator(".op-dd .dd-menu button", { hasText: "Cancelar ordem" }).click(); await espera(250);
  e = await pag.evaluate(() => { const c = document.getElementById("uxConfirm"); return { ux: !!c, t: c ? c.innerText : "", st: estOrdens().find((o) => o.id === "mock-op-5").status }; });
  checa(e.ux && /Cancelar esta ordem/.test(e.t) && e.st === "aberta", `${L}: Cancelar ordem sem a confirmação do Flow ${JSON.stringify(e)}`);
  await pag.screenshot({ path: join(PRINTS, `op-botoes-confirma-${largura}.png`) });
  await espera(450);   // a confirmação ignora toque nos primeiros 400 ms
  await pag.locator('#uxConfirm [data-a="0"]').click(); await espera(250);
  e = await pag.evaluate(() => ({ ux: !!document.getElementById("uxConfirm"), st: estOrdens().find((o) => o.id === "mock-op-5").status, modal: !!document.querySelector(".modal-foot") }));
  checa(!e.ux && e.st === "aberta" && e.modal, `${L}: "Voltar" da confirmação ${JSON.stringify(e)}`);
  await pag.locator(".modal-foot .op-dd .op-mais").click(); await espera(200);
  await pag.locator(".op-dd .dd-menu button", { hasText: "Cancelar ordem" }).click(); await espera(450);
  await pag.locator('#uxConfirm [data-a="1"]').click(); await espera(400);
  e = await pag.evaluate(() => ({ st: estOrdens().find((o) => o.id === "mock-op-5").status, modal: !!document.querySelector(".modal-foot") }));
  checa(e.st === "cancelada" && !e.modal, `${L}: confirmar não cancelou ${JSON.stringify(e)}`);
  checa(!dialogos.length, `${L}: usou o diálogo do navegador: ${dialogos[0]}`);

  // ---------- Duplicar a concluída: ordem nova, nada gravado ----------
  const nOrd = await pag.evaluate(() => estOrdens().length);
  await pag.locator('#op_lista .op-card[data-op="mock-op-1"]').click(); await espera();
  await pag.locator(".modal-foot button", { hasText: "Duplicar" }).click(); await espera();
  e = await pag.evaluate(() => ({ h: (document.querySelector(".modal-head h3") || {}).textContent || "", n: estOrdens().length, novo: !!(opRasc && opRasc._novo),
    itens: opRasc ? opRasc.itens.map((i) => i.subId + ":" + i.produzido).join() : "", base: estOrdens().find((o) => o.id === "mock-op-1").itens.map((i) => i.subId + ":0").join(),
    b: [...document.querySelectorAll(".modal-foot button")].map((b) => b.textContent.trim()) }));
  checa(/Nova ordem/.test(e.h) && e.n === nOrd && e.novo && e.itens === e.base && !e.b.includes("Cancelar ordem"), `${L}: Duplicar ${JSON.stringify(e)}`);
  await pag.evaluate(() => { closeModal(); opRasc = null; try { rascLimpar("op"); } catch (x) {} });

  // ---------- um armazém só: a planejada tem "Registrar produzido" como principal ----------
  e = await pag.evaluate(() => {
    const arms = DB.fin.armazens; DB.fin.armazens = arms.filter((a) => a.id === EST_ARM_PRINCIPAL);
    const o = { id: "smoke-op-146", data: hojeISO(), para: EST_ARM_PRINCIPAL, status: "aberta", itens: estOrdens().find((x) => x.id === "mock-op-1").itens.map((i) => ({ subId: i.subId, qtdUni: i.qtdUni || 1, produzido: 0, producoes: [] })), obs: "", reqId: "" };
    estOrdens().push(o); opEditar(o.id);
    const prim = [...document.querySelectorAll(".modal-foot .btn-primary")].map((b) => b.textContent.trim());
    closeModal(); DB.ordensProducao = estOrdens().filter((x) => x.id !== o.id); DB.fin.armazens = arms; return { prim };
  });
  checa(e.prim.length === 1 && /Registrar produzido/.test(e.prim[0]), `${L}: um armazém só, a planejada ${JSON.stringify(e)}`);

  const livro1 = await pag.evaluate(() => (DB.estoqueMov || []).length);
  checa(livro1 === livro0, `${L}: o livro do estoque mudou (${livro0} → ${livro1})`);
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${L}: requisição ao banco: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) {
  try { await rodar(w); } catch (e) { falhas.push(`${w}px: parou em ${String(e.message || e).split("\n")[0]}`); }
}
await nav.close();
srv.close();
if (falhas.length) { console.error("op-botoes: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`op-botoes: ok (prints em ${PRINTS})`);
