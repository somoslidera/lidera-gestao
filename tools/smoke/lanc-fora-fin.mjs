// Salvar ou excluir um lançamento aberto pelo Histórico de compras (#251) não pode trocar a tela pela Visão Geral do Financeiro,
// nem para o Dono nem para quem não tem Financeiro (estoquista). No Financeiro, segue redesenhando o Financeiro. 1280 e 390 px.
//   python3 ../preview_build.py && node lanc-fora-fin.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" };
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
const checa = (c, m) => { if (!c) falhas.push(m); };
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{23F0}-\u{23FF}]/u;
const lado = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const linhas = (pag) => pag.evaluate(() => [...document.querySelectorAll("#view table.hc-tab tbody tr")].filter((tr) => tr.style.display !== "none").length);
const tela = async (pag, js, arg) => { await pag.evaluate(js, arg); await pag.waitForTimeout(350); };


// Marcas da Visão Geral do Financeiro no miolo da tela (não podem aparecer fora do Financeiro).
const FIN_MARCAS = () => { const v = document.getElementById("view"); return !!v && (!!v.querySelector("[data-fin-geral], .fin-geral") || /Resultado do período|Próximos vencimentos/i.test(v.innerText)); };
const estado = (pag) => pag.evaluate(() => ({ cur: current, aba: estoqueTab, hash: location.hash, fin: (() => { const v = document.getElementById("view"); return !!v && /Resultado do período|Próximos vencimentos/i.test(v.innerText); })(), hc: !!document.querySelector("#view table.hc-tab, #view .hc-vazio, #view [data-hc]") || /Histórico de compras/i.test(document.getElementById("view")?.innerText || "") }));

for (const w of [1280, 390]) {
  const mob = w < 600;
  for (const perfil of [null, { nivel: "estoquista" }]) {
    const rot = `${w} ${perfil ? "estoquista" : "dono"}`;
    const ctx = await nav.newContext({ viewport: { width: w, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
    const pag = await ctx.newPage();
    const erros = [];
    pag.on("pageerror", (e) => erros.push(String(e))); pag.on("dialog", (d) => d.accept());
    await pag.goto(BASE + "/#/estoque/historico-de-compras", { waitUntil: "load" });   // demo: mock (restaurante fictício completo)
    await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
    await pag.waitForTimeout(1500);
    if (perfil) { checa(await pag.evaluate((p) => flowSim.aplicar(p), perfil), `${rot}: flowSim não aplicou`); await pag.waitForTimeout(800); }
    const abre = async () => { await pag.evaluate(() => { estHist.sub = "compras"; estHist.visao = "itens"; estHist.q = ""; estHist.forn = ""; estHist.per = "90"; estoqueTab = "historico"; go("estoque"); }); await pag.waitForTimeout(400); };
    const confere = async (msg) => {
      const e = await estado(pag);
      checa(e.cur === "estoque" && (perfil || e.aba === "historico"), `${rot} ${msg}: saiu do Histórico (${e.cur}/${e.aba})`);
      checa(!e.fin, `${rot} ${msg}: apareceu a Visão Geral do Financeiro no miolo`);
      checa(perfil || /historico/.test(e.hash), `${rot} ${msg}: endereço mudou (${e.hash})`);
    };
    const lancId = await pag.evaluate(() => { const l = (DB.lancamentos || []).find((x) => x.insumoId || x.insId || (x.itens && x.itens.length)); return (l || DB.lancamentos[0]).id; });
    // salvar (edição) a partir do Histórico
    await abre();
    await pag.evaluate((id) => editLancamento(id), lancId); await pag.waitForTimeout(500);
    const salvou = await pag.evaluate(() => { const b = [...document.querySelectorAll("#modalRoot button")].find((x) => /^(Salvar|Atualizar|Lançar)/i.test(x.innerText.trim())); if (b) b.click(); return !!b; });
    checa(salvou, `${rot}: botão de salvar do lançamento não achado`);
    await pag.waitForTimeout(600);
    await confere("depois de salvar");
    // excluir a partir do Histórico
    await abre();
    await pag.evaluate((id) => { window.__nExcl = DB.lancamentos.length; delLancamento(id); }, lancId); await pag.waitForTimeout(500);
    await pag.evaluate(() => { const b = [...document.querySelectorAll("#modalRoot button, .ux-conf button")].find((x) => /^(Excluir|Sim|Apagar)/i.test(x.innerText.trim())); if (b) b.click(); });
    await pag.waitForTimeout(600);
    await confere("depois de excluir");
    // salvar de novo pelo caminho do lançamento novo (rotina compartilhada)
    await abre();
    await pag.evaluate(() => { finRedesenhar(); }); await pag.waitForTimeout(300);
    await confere("finRedesenhar");
    // #406: definir o pagamento de uma nota pendente aberta pelo Histórico não troca a tela pelo Financeiro
    if (!perfil) {
      await abre();
      const pend = await pag.evaluate(() => { const l = (DB.lancamentos || []).find((x) => x.pagtoPendente); return l ? { id: l.id, n: (DB.lancamentos || []).filter((x) => x.pagtoPendente).length } : null; });
      checa(!!pend, `${rot}: a demo não tem nota aguardando definição de pagamento`);
      if (pend) {
        await pag.evaluate((id) => editLancamento(id), pend.id); await pag.waitForTimeout(500);
        const abriu = await pag.evaluate(() => { const b = [...document.querySelectorAll("#modalRoot button")].find((x) => /^Definir pagamento/i.test(x.innerText.trim())); if (b) b.click(); return !!b; });
        checa(abriu, `${rot}: o lançamento da nota pendente não mostrou "Definir pagamento"`);
        await pag.waitForTimeout(500);
        const salvou = await pag.evaluate(() => { const b = [...document.querySelectorAll("#modalRoot .modal-foot button")].find((x) => /^(Salvar|Definir|Concluir|Confirmar)/i.test(x.innerText.trim())); if (b) b.click(); return b ? b.innerText.trim() : ""; });
        checa(!!salvou, `${rot}: botão de salvar o pagamento não achado`);
        await pag.waitForTimeout(700);
        const depois = await pag.evaluate((id) => ({ pend: !!(DB.lancamentos.find((x) => x.id === id) || {}).pagtoPendente, n: (DB.lancamentos || []).filter((x) => x.pagtoPendente).length, modal: !!document.querySelector("#modalRoot .modal") }), pend.id);
        checa(!depois.pend && depois.n < pend.n, `${rot}: o pagamento não foi definido (${JSON.stringify(depois)}, botão "${salvou}")`);
        checa(!depois.modal, `${rot}: a janela do pagamento ficou aberta`);
        await confere("depois de definir o pagamento");
        if (mob) await pag.screenshot({ path: join(PRINTS, "lanc-fora-fin-pagto-390.png") });
        else await pag.screenshot({ path: join(PRINTS, "lanc-fora-fin-pagto-1280.png") });
      }
      // dentro do Financeiro, definir o pagamento continua na aba em que a pessoa está
      await pag.evaluate(() => { finTab = "pend"; go("financeiro"); }); await pag.waitForTimeout(400);
      const ok2 = await pag.evaluate(() => { const b = [...document.querySelectorAll("#view button")].find((x) => /^Definir pagamento/i.test(x.innerText.trim())); if (b) b.click(); return !!b; });
      if (ok2) {
        await pag.waitForTimeout(500);
        await pag.evaluate(() => { const b = [...document.querySelectorAll("#modalRoot .modal-foot button")].find((x) => /^(Salvar|Definir|Concluir|Confirmar)/i.test(x.innerText.trim())); if (b) b.click(); });
        await pag.waitForTimeout(700);
        const f2 = await pag.evaluate(() => ({ cur: current, aba: finTab, hash: location.hash }));
        checa(f2.cur === "financeiro" && (f2.aba === "pend" || f2.aba === "pagar"), `${rot}: no Financeiro, definir o pagamento tirou a pessoa da aba (${JSON.stringify(f2)})`);
      } else checa(false, `${rot}: a aba Notas Pendentes não mostrou "Definir pagamento"`);
    }
    // a partir do Financeiro continua redesenhando o Financeiro
    if (!perfil) {
      await pag.evaluate(() => { finTab = "lanc"; go("financeiro"); }); await pag.waitForTimeout(400);
      await pag.evaluate(() => finRedesenhar()); await pag.waitForTimeout(300);
      const e = await estado(pag);
      checa(e.cur === "financeiro" && (await pag.evaluate(() => finTab)) === "lanc", `${rot}: no Financeiro, finRedesenhar mudou a aba`);
    }
    if (mob) { await abre(); await pag.screenshot({ path: join(PRINTS, "lanc-fora-fin-390.png") }); }
    checa(erros.length === 0, `${rot}: erro de JS: ${erros.join(" | ")}`);
    await ctx.close();
  }
}
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU:\n" + falhas.join("\n")); process.exit(1); }
console.log("ok: salvar, excluir e definir pagamento fora do Financeiro redesenham a tela atual");
