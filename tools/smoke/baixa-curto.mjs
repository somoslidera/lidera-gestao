// Modal do Baixar do Fluxo de Caixa mais curto (#490): cabe na tela sem rolar (inclusive em 390 px),
// uma linha de rótulo por campo e a explicação longa vai para o (i) (dicaHTML, #269).
// Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node baixa-curto.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio } from "./_relogio.mjs";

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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

// mede o modal: rola? (scrollHeight > clientHeight no card e no corpo), cabe na janela, quantos (i) tem
const medir = (pag) => pag.evaluate(() => {
  const m = document.querySelector(".modal"), c = document.querySelector(".modal-body");
  const r = m.getBoundingClientRect();
  return {
    rolaModal: m.scrollHeight > m.clientHeight + 1, rolaCorpo: c.scrollHeight > c.clientHeight + 1,
    cabe: r.top >= -0.5 && r.bottom <= innerHeight + 0.5 && r.left >= -0.5 && r.right <= innerWidth + 0.5,
    alt: Math.round(r.height), janela: innerHeight, dicas: m.querySelectorAll(".dica-bt").length,
    semRolarLado: document.documentElement.scrollWidth <= innerWidth + 1,
    texto: m.innerText,
  };
});

async function rodar(largura, altura, toque) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: toque, isMobile: toque });
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.evaluate(() => {
    go("financeiro");
    const g = Object.keys(DB.categorias).find((x) => x !== "CMV" && grupoTipo(x) !== "receita");
    DB.lancamentos = (DB.lancamentos || []).filter((l) => !/^bc/.test(l.id));
    DB.lancamentos.push({ id: "bc1", data: diasSoma(hojeISO(), -20), grupo: g, sub: "", descricao: "Conta com nome bem comprido para testar a quebra de linha no modal", nfe: "BC-1", fornecedor: "Fornecedor teste", valor: 200, forma: "Cartão de crédito",
      liquidacoes: [{ data: diasSoma(hojeISO(), -2), valor: 100, pago: false }, { data: diasSoma(hojeISO(), 28), valor: 100, pago: false }] });
    save();
  });
  const rot = `${largura}x${altura}`;

  for (const [nome, abre] of [["pagamento", () => liqTogglePagoMulti("bc1", 0)], ["lote", () => baixaModal({ alvos: [{ ids: ["bc1"], idx: 0 }, { ids: ["bc1"], idx: 1 }], volta: "lista" })]]) {
    await pag.evaluate(abre);
    await pag.waitForTimeout(300);
    const m = await medir(pag);
    checa(!m.rolaModal && !m.rolaCorpo, `${rot} ${nome}: o modal rola (altura ${m.alt}, janela ${m.janela})`);
    checa(m.cabe, `${rot} ${nome}: o modal passa da tela`);
    checa(m.semRolarLado, `${rot} ${nome}: a página ganhou rolagem lateral`);
    checa(m.dicas >= 2, `${rot} ${nome}: esperava ao menos 2 (i), achei ${m.dicas}`);
    // a explicação longa não fica exposta na tela
    checa(!/pode ser um dia passado/.test(m.texto), `${rot} ${nome}: "pode ser um dia passado" ainda está solto na tela`);
    checa(!/A forma prevista no lançamento não muda/.test(m.texto), `${rot} ${nome}: a explicação da forma ainda está solta na tela`);
    // o (i) abre com o texto
    await pag.locator(".modal .dica-bt").first().click();
    await pag.waitForTimeout(150);
    const bal = await pag.evaluate(() => { const b = document.getElementById("dicaBal"); return b && !b.hidden ? b.textContent.trim() : ""; });
    checa(bal.length > 20, `${rot} ${nome}: o (i) não abriu a explicação`);
    if (nome === "pagamento") await pag.screenshot({ path: join(PRINTS, `baixa-curto-${largura}.png`) });
    await pag.keyboard.press("Escape");
    await pag.evaluate(() => { try { closeModal(); } catch (e) {} });
    await pag.waitForTimeout(100);
  }

  // a lógica da baixa segue igual: forma + data valem
  await pag.evaluate(() => liqTogglePagoMulti("bc1", 0));
  await pag.waitForTimeout(250);
  const ontem = await pag.evaluate(() => diasSoma(hojeISO(), -1));
  await pag.selectOption("#bx_forma", "PIX"); await pag.fill("#bx_data", ontem);
  await pag.click("#bx_ok"); await pag.waitForTimeout(300);
  const e = await pag.evaluate(() => { const l = DB.lancamentos.find((x) => x.id === "bc1"); return { pago: l.liquidacoes[0].pago, em: l.liquidacoes[0].pagoEm, forma: l.forma }; });
  checa(e.pago && e.em === ontem && e.forma === "Cartão de crédito", `${rot}: a baixa mudou: ${JSON.stringify(e)}`);

  checa(erros.length === 0, `${rot}: erro JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${rot}: chamou o banco`);
  await ctx.close();
}

await rodar(1280, 900, false);
await rodar(390, 844, true);
await rodar(390, 667, true);   // celular pequeno
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: modal do Baixar cabe sem rolar (1280, 390x844 e 390x667) e a explicação vai para o (i)");
