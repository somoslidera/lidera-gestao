// Teste do cenário "Painel Lidera (clientes fictícios)" do botão Simular (só no preview): a lista mostra logo ou iniciais,
// abrir um cliente mostra a logo no cabeçalho e no Cadastro, e trocar/remover a logo funciona em memória. 1280 e 390 px.
//
//   python3 ../preview_build.py && node painel-preview.mjs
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

async function rodar(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(2500);

  await pag.click("#fsimBtn");
  await pag.click("#fsimLidera");
  await pag.waitForTimeout(1200);
  const lista = await pag.evaluate(() => { const el = document.getElementById("cli_res"); if (!el) return { n: 0 }; const rows = [...el.querySelectorAll("[data-cli-id]")]; return { n: rows.length, img: el.querySelectorAll(".org-av img").length, ini: [...el.querySelectorAll(".org-av")].filter((a) => !a.querySelector("img")).map((a) => a.textContent) }; });
  checa(lista.n === 6 && lista.img === 4 && lista.ini.length === 2, `${largura}: lista do painel (${JSON.stringify(lista)})`);
  await pag.screenshot({ path: join(PRINTS, `painel-preview-lista-${largura}.png`) });

  // abre um cliente com logo, na aba Cadastro
  await pag.evaluate(() => { adminProjTab = "cadastro"; });
  await pag.locator("#cli_res [data-cli-id]", { hasText: "Cantina Fictícia" }).first().click();
  await pag.waitForTimeout(500);
  await pag.evaluate(() => { adminProjTab = "cadastro"; renderAdminMain(); });
  await pag.waitForTimeout(300);
  const cab = await pag.evaluate(() => ({ cab: !!document.querySelector("#admin_main .card .org-av img"), campo: !!document.querySelector('input[type=file][onchange^="cadLogoArquivo"]') }));
  checa(cab.cab && cab.campo, `${largura}: cabeçalho/Cadastro sem a logo (${JSON.stringify(cab)})`);

  // trocar a logo (imagem 300×120 verde)
  const png = await pag.evaluate(() => { const c = document.createElement("canvas"); c.width = 300; c.height = 120; const g = c.getContext("2d"); g.fillStyle = "#1a7a3a"; g.fillRect(0, 0, 300, 120); return c.toDataURL("image/png").split(",")[1]; });
  await pag.setInputFiles('input[type=file][onchange^="cadLogoArquivo"]', { name: "nova.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await pag.waitForTimeout(900);
  const troca = await pag.evaluate(() => { const o = ADMIN_ORGS.find((x) => x.id === adminSel); return { ref: ((o.dados.conta || {}).logo || "").slice(0, 22), lista: !!document.querySelector('#admin_main .card .org-av img[src^="data:image/png"]') }; });
  checa(troca.ref === "data:image/png;base64," && troca.lista, `${largura}: trocar a logo no painel (${JSON.stringify(troca)})`);
  await pag.screenshot({ path: join(PRINTS, `painel-preview-cadastro-${largura}.png`) });

  // remover
  await pag.evaluate(() => cadLogoRemover(adminSel));
  await pag.click('#uxConfirm [data-a="1"]');
  await pag.waitForTimeout(500);
  const rem = await pag.evaluate(() => { const o = ADMIN_ORGS.find((x) => x.id === adminSel); return { ref: (o.dados.conta || {}).logo, img: !!document.querySelector("#admin_main .card .org-av img") }; });
  checa(rem.ref === "" && !rem.img, `${largura}: remover a logo no painel (${JSON.stringify(rem)})`);

  if (largura < 600) { const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); checa(sobra <= 1, `${largura}: painel rola na horizontal (${sobra}px)`); }
  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("painel-preview: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`painel-preview: ok (prints em ${PRINTS})`);
