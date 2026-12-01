// Teste do botão Simular do preview (#84): ele não pode ficar por cima de botões da tela.
// O botão mora DENTRO da faixa "PREVIEW · sem banco" (embaixo, largura toda) e a tela ganha um espaço no fim do mesmo
// tamanho. Confere, em Estoque › Requisições (390 px) e Produtos (1024, 1280 e 1440 px), mais a Posição e uma janela
// no celular:
//  - o botão fica inteiro dentro da faixa (não cobre nada que a faixa já não cobria) e o texto da faixa para antes dele;
//  - rolando até o fim, nenhum botão da tela (Abrir, Excluir, ✕…) fica atrás da faixa ou do botão;
//  - no celular, o rodapé de uma janela (Salvar/Cancelar) não fica atrás da faixa;
//  - o botão continua abrindo o painel; sem rolagem lateral e sem erro de JS.
//
//   python3 ../preview_build.py && node simular-botao.mjs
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
const checa = (c, m) => { if (!c) falhas.push(m); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

// mede, na posição de rolagem atual, os botões visíveis da tela que encostam na faixa ou no botão Simular
const MEDE = () => {
  const r = (e) => e.getBoundingClientRect();
  const faixa = document.getElementById("flowPreviewFaixa"), btn = document.getElementById("fsimBtn");
  const fr = r(faixa), br = r(btn);
  const corta = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
  const alvos = [...document.querySelectorAll("#view button, #view a, #view .btn, #view input, #view select, .modal button")]
    .filter((e) => { const x = r(e); return x.width > 0 && x.height > 0 && getComputedStyle(e).visibility !== "hidden" && x.bottom > 0 && x.top < innerHeight; });
  const cobertos = alvos.filter((e) => corta(r(e), fr) || corta(r(e), br)).map((e) => (e.textContent || e.value || e.title || e.tagName).trim().slice(0, 24));
  return {
    cobertos, n: alvos.length,
    dentro: br.left >= fr.left - 0.5 && br.right <= fr.right + 0.5 && br.top >= fr.top - 0.5 && br.bottom <= fr.bottom + 0.5,
    textoAntes: fr.right - parseFloat(getComputedStyle(faixa).paddingRight) <= br.left + 0.5,
    lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    alturaBtn: br.height, larguraBtn: br.width,
  };
};
const fimDaTela = () => { document.documentElement.style.scrollBehavior = "auto"; const c = document.querySelector(".content"); if (c) c.scrollTop = c.scrollHeight; window.scrollTo(0, document.documentElement.scrollHeight); };

async function caso(largura, rota, nome, antes) {
  const movel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: movel ? 844 : 800 }, deviceScaleFactor: 2, ...(movel ? { isMobile: true, hasTouch: true } : {}) });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (1ª visita monta o restaurante fictício, padrão do preview)
  await pag.waitForFunction(() => typeof DB === "object" && DB && DB._previewMock && document.getElementById("fsimBtn"));
  await pag.goto(BASE + "/" + rota, { waitUntil: "load" });   // demo: mock (mesma sessão do 1º goto)
  await pag.waitForFunction(() => typeof DB === "object" && DB && DB._previewMock && document.getElementById("fsimBtn"));
  await pag.waitForTimeout(800);
  checa(await pag.evaluate((r) => location.hash === r, rota), `${largura}px ${nome}: não abriu ${rota}`);
  if (antes) { await pag.evaluate(antes); await pag.waitForTimeout(500); }
  const L = `${largura}px ${nome}`;
  const ini = await pag.evaluate(MEDE);
  checa(ini.dentro, `${L}: o botão Simular sai da faixa PREVIEW`);
  checa(ini.textoAntes, `${L}: o texto da faixa passa por baixo do botão`);
  checa(ini.alturaBtn >= 24, `${L}: botão Simular baixo demais (${ini.alturaBtn}px)`);
  await pag.evaluate(fimDaTela); await pag.waitForTimeout(300);
  const fim = await pag.evaluate(MEDE);
  checa(fim.n > 0, `${L}: nenhum botão na tela`);
  checa(!fim.cobertos.length, `${L}: no fim da tela, atrás da faixa/Simular: ${fim.cobertos.join(" | ")}`);
  checa(!fim.lateral, `${L}: rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, `simular-botao-${nome}-${largura}.png`) });
  // o botão continua abrindo o painel
  const clicou = await pag.click("#fsimBtn", { timeout: 5000 }).then(() => true, () => false);
  checa(clicou && await pag.isVisible("#fsimPainel"), `${L}: o Simular não abriu o painel`);
  checa(!erros.length, `${L}: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}

await caso(390, "#/estoque/requisicoes", "requisicoes");
await caso(390, "#/estoque/posicao", "posicao");
for (const w of [1024, 1280, 1440]) await caso(w, "#/produtos", "produtos");
await caso(1280, "#/estoque/requisicoes", "requisicoes");
// janela no celular: o rodapé (Salvar/Cancelar) fica acima da faixa
await caso(390, "#/estoque/movimentacoes", "janela", () => { estMovModal(); });

await nav.close(); srv.close();
if (falhas.length) { console.log("simular-botao: FALHOU"); falhas.forEach((f) => console.log(" - " + f)); process.exit(1); }
console.log("simular-botao: ok (Simular dentro da faixa, nada coberto no fim da tela, 390/1024/1280/1440 px)");
