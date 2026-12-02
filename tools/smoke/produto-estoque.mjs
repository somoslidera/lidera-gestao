// Teste do bloco "Estoque e compras" no cadastro do produto (#98): ele fica logo depois de Unidade / Fornecedores,
// antes de "Disponível nos setores" e de "Como você compra". Em 1280 px (janela de 800 e 900 px de altura) o campo
// Estoque mínimo aparece sem rolar a janela; em 390 px ele vem antes de "Como você compra". Também confere que
// salvar o produto continua gravando Mínimo, Crítico e Reposição. Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node produto-estoque.mjs
//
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

async function rodar(largura, altura) {
  const tag = `${largura}x${altura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: altura } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(2500);

  // produto comum (não preparado), com o Crítico ligado para o bloco mostrar os 3 campos
  const id = await pag.evaluate(() => {
    estCritSet(true);
    const ins = Object.values(DB.insumos).find((i) => i.tipo !== "preparado" && estEstocavel(i));
    editInsumo(ins.id); return ins.id;
  });
  await pag.waitForTimeout(400);
  const m = await pag.evaluate(() => {
    const body = document.querySelector("#modalRoot .modal-body");
    const min = document.getElementById("i_estmin");
    const comoCompra = [...document.querySelectorAll("#modalRoot label")].find((l) => /^Como você compra/.test(l.textContent.trim()));
    const setores = [...document.querySelectorAll("#modalRoot label")].find((l) => /^Disponível nos setores/.test(l.textContent.trim()));
    const r = min.getBoundingClientRect(), b = body.getBoundingClientRect();
    return {
      rolagem: body.scrollTop, minTop: r.top, minBottom: r.bottom, bodyBottom: Math.min(b.bottom, innerHeight),
      antesComo: comoCompra ? !!(min.compareDocumentPosition(comoCompra) & Node.DOCUMENT_POSITION_FOLLOWING) : null,
      antesSetores: setores ? !!(min.compareDocumentPosition(setores) & Node.DOCUMENT_POSITION_FOLLOWING) : null,
      comoTop: comoCompra ? comoCompra.getBoundingClientRect().top : null,
    };
  });
  checa(m.antesComo === true, `${tag}: Estoque mínimo não vem antes de "Como você compra" (${m.antesComo})`);
  if (m.antesSetores !== null) checa(m.antesSetores, `${tag}: Estoque mínimo não vem antes de "Disponível nos setores"`);
  if (largura >= 1000) checa(m.rolagem === 0 && m.minBottom <= m.bodyBottom, `${tag}: Estoque mínimo fora da tela sem rolar (base do campo ${Math.round(m.minBottom)} px, janela até ${Math.round(m.bodyBottom)} px)`);
  else checa(m.comoTop === null || m.minTop < m.comoTop, `${tag}: no celular, Estoque mínimo (${Math.round(m.minTop)}) abaixo de "Como você compra" (${m.comoTop})`);
  await pag.screenshot({ path: join(PRINTS, `produto-estoque-${tag}.png`) });

  // salvar continua gravando os 3 campos
  await pag.fill("#i_estmin", "48"); await pag.fill("#i_estcrit", "12"); await pag.fill("#i_prazorep", "3");
  await pag.evaluate(() => { const b = [...document.querySelectorAll("#modalRoot button")].find((x) => /^Salvar/.test(x.textContent.trim())); b.click(); });
  await pag.waitForTimeout(500);
  const g = await pag.evaluate((id) => { const i = DB.insumos[id]; return [i.estoqueMin, i.estoqueCrit, i.prazoRep]; }, id);
  checa(+g[0] === 48 && +g[1] === 12 && +g[2] === 3, `${tag}: salvar gravou Mínimo/Crítico/Reposição = ${JSON.stringify(g)}`);

  const lateral = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!lateral, `${tag}: rolagem lateral`);
  checa(!erros.length, `${tag}: erro de JS: ${erros.join(" | ")}`);
  checa(!banco.length, `${tag}: chamou o banco: ${banco[0]}`);
  await ctx.close();
}

try {
  for (const [l, a] of [[1280, 800], [1280, 900], [390, 844]]) { try { await rodar(l, a); } catch (e) { falhas.push(`${l}x${a}: o teste quebrou: ${e}`); } }
} finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("produto-estoque: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`produto-estoque: ok (prints em ${PRINTS})`);
