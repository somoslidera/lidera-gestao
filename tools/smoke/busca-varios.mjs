// "Adicionar vários de uma vez" na Transferência e na Movimentação: o filtro aceita digitar letra por letra
// (no celular o campo era recriado a cada letra e o cursor voltava ao começo: "morango" saía ao contrário).
// Também: em várias telas, o texto das buscas com lupa começa depois do ícone.
// Confere valor, cursor no fim, o mesmo campo do começo ao fim e a quantidade entrando no rascunho. 1280 e 390 px (toque).
//
//   python3 ../preview_build.py && node busca-varios.mjs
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

const JANELAS = [
  { nome: "transferência", abrir: () => { go("estoque"); estTransfDraft = null; estTransfBulkQ = ""; estTransfModal(); }, toggle: "estTransfBulkToggle()", busca: "#tr_bulk_busca", lista: "#tr_bulk div[style*=overflow]", draft: "estTransfDraft", qtd: "#tr_bulk input[type=number]" },
  { nome: "saída", abrir: () => { go("estoque"); estMovDraft = null; estMovBulkQ = ""; estMovModal("saida"); }, toggle: "estMovBulkToggle()", busca: "#em_bulk_busca", lista: "#em_bulk div[style*=overflow]", draft: "estMovDraft", qtd: "#em_bulk input[type=number]" },
];

async function rodar(largura) {
  const L = `${largura}px`;
  const movel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: movel ? 844 : 900 }, isMobile: movel, hasTouch: movel });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  // um produto com nome de pelo menos 6 letras que o filtro acha
  const alvo = await pag.evaluate(() => Object.values(DB.insumos).filter(estEstocavel).filter((i) => i.tipo !== "preparado" && /^[A-Za-zÀ-ú]{6,}/.test(i.nome)).map((i) => i.nome.match(/^[A-Za-zÀ-ú]+/)[0])[0]);
  if (!checa(alvo, `${L}: não achei produto de teste no restaurante de exemplo`)) { await ctx.close(); return; }

  for (const J of JANELAS) {
    const tag = `${L} ${J.nome}`;
    await pag.evaluate(J.abrir);
    await pag.evaluate(J.toggle);
    await pag.waitForSelector(J.busca);
    await pag.evaluate((sel) => { window.__buscaEl = document.querySelector(sel); }, J.busca);
    await pag.click(J.busca);
    await pag.keyboard.type(alvo, { delay: 40 });
    await pag.waitForTimeout(150);
    const r = await pag.evaluate(({ busca, lista }) => {
      const el = document.querySelector(busca);
      const nomes = [...document.querySelectorAll(lista + " > div")].map((d) => (d.querySelector("div div") || d).textContent);
      return { valor: el.value, mesmo: el === window.__buscaEl, foco: document.activeElement === el, cursor: el.selectionStart, n: nomes.length, nomes };
    }, { busca: J.busca, lista: J.lista });
    checa(r.valor === alvo, `${tag}: digitei "${alvo}" e o filtro ficou "${r.valor}"`);
    checa(r.mesmo, `${tag}: o campo de busca foi recriado enquanto digitava`);
    checa(r.foco && r.cursor === alvo.length, `${tag}: foco ${r.foco}, cursor na posição ${r.cursor} (esperado ${alvo.length})`);
    checa(r.n > 0, `${tag}: a lista filtrada ficou vazia`);
    // apagar e digitar de novo: o filtro acompanha
    await pag.keyboard.press("Backspace"); await pag.keyboard.press("Backspace");
    const v2 = await pag.evaluate((b) => document.querySelector(b).value, J.busca);
    checa(v2 === alvo.slice(0, -2), `${tag}: depois de apagar 2 letras ficou "${v2}"`);
    // quantidade numa linha da lista: o produto entra e o filtro continua com o texto
    await pag.fill(J.busca, alvo); await pag.dispatchEvent(J.busca, "input");
    await pag.locator(J.qtd).first().fill("2");
    const r3 = await pag.evaluate(({ busca, draft }) => ({ valor: document.querySelector(busca).value, n: window.eval(draft).itens.filter((x) => x.insumoId && parseFloat(x.q) > 0).length }), { busca: J.busca, draft: J.draft });
    checa(r3.valor === alvo && r3.n >= 1, `${tag}: depois da quantidade, filtro "${r3.valor}" e ${r3.n} produto(s) no rascunho`);
    if (J.nome === "transferência") await pag.screenshot({ path: join(PRINTS, `busca-varios-${largura}.png`) });
    await pag.evaluate(() => closeModal());
  }
  // lupa dos campos de busca: o texto começa depois do ícone em todas as telas (o filtro da Requisição tinha padding no style)
  const telas = [
    ["requisição", () => { estoqueTab = "requisicoes"; go("estoque"); estReqSel = null; estReqNova(); }],
    ["produtos", () => go("insumos")],
    ["fichas", () => go("fichas")],
    ["posição", () => { estoqueTab = "posicao"; go("estoque"); }],
    ["contagem", () => { estoqueTab = "contagem"; go("estoque"); }],
    ["produção", () => { estoqueTab = "producao"; go("estoque"); }],
    ["lista de compras", () => { estoqueTab = "compras"; go("estoque"); }],
  ];
  for (const [nome, abrir] of telas) {
    await pag.evaluate(abrir).catch(() => {});
    await pag.waitForTimeout(250);
    const ruins = await pag.evaluate(() => [...document.querySelectorAll("input.ux-busca")].filter((i) => i.offsetParent).map((i) => ({ ph: i.placeholder, pl: parseFloat(getComputedStyle(i).paddingLeft) })).filter((x) => x.pl < 30));
    checa(!ruins.length, `${L} ${nome}: busca com o texto por baixo da lupa: ${JSON.stringify(ruins)}`);
    if (nome === "requisição") await pag.screenshot({ path: join(PRINTS, `busca-lupa-req-${largura}.png`) });
  }
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("busca-varios: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("busca-varios: ok");
