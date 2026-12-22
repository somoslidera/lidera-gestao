// Teste do "Abrir app" no TOPO do cartão do cliente e das unidades do grupo (#486), no Painel Lidera (clientes fictícios).
// - cliente solto: o botão fica no cabeçalho do cartão (ao lado do nome, à vista sem rolar) e NÃO há mais um no rodapé;
// - cliente-grupo: sem "Abrir app" no cabeçalho (o app abre por uma unidade); cada cartão de unidade tem o botão no topo, "Dados da unidade" fica embaixo;
// - o clique chama abrirCliente com o id certo. 1280 e 390 px, sem rolagem lateral, sem erro de JS e sem chamada ao banco.
//
//   python3 ../preview_build.py && node painel-abrir-app.mjs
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
  await pag.evaluate(() => { window.__abriu = []; window.abrirCliente = (id) => { window.__abriu.push(id); return Promise.resolve(); }; });

  // cliente solto
  await pag.locator("#admin_listc > div", { hasText: "Cantina Fictícia" }).first().click();
  await pag.waitForTimeout(500);
  await pag.evaluate(() => { adminProjTab = "dados"; renderAdminMain(); });
  await pag.waitForTimeout(300);
  const solto = await pag.evaluate(() => {
    const btns = [...document.querySelectorAll("#admin_main button")].filter((b) => b.textContent.trim() === "Abrir app");
    const b = document.querySelector("#admin_main [data-cli-abrir]"); const r = b && b.getBoundingClientRect();
    const nome = [...document.querySelectorAll("#admin_main .card")][0];
    return { n: btns.length, noTopo: !!(b && b.closest(".card") === nome), y: r ? Math.round(r.top) : -1, alt: r ? Math.round(r.height) : 0, dentro: !!r && r.left >= 0 && r.right <= innerWidth && r.top - nome.getBoundingClientRect().top < 70 };   // no topo do cartão, dentro da largura (no celular a lista vem antes do cartão na página)
  });
  checa(solto.n === 1 && solto.noTopo && solto.dentro, `${largura}: Abrir app do cliente não está só no topo, à vista (${JSON.stringify(solto)})`);
  if (largura < 600) checa(solto.alt >= 30, `${largura}: Abrir app do cliente com ${solto.alt}px de altura`);
  await pag.screenshot({ path: join(PRINTS, `painel-abrir-app-cliente-${largura}.png`) });
  await pag.click("#admin_main [data-cli-abrir]");
  const clicou = await pag.evaluate(() => ({ abriu: window.__abriu.slice(), sel: adminSel }));
  checa(clicou.abriu.length === 1 && clicou.abriu[0] === clicou.sel, `${largura}: clique em Abrir app do cliente (${JSON.stringify(clicou)})`);

  // cliente-grupo com 2 unidades (montado em memória: o painel de demonstração não traz grupo)
  await pag.evaluate(() => {
    const [a, b] = ADMIN_ORGS.slice(4, 6);
    const g = { id: "00000000-0000-4000-8000-0000000009a1", nome: "Grupo Demonstração", status: "ativo", consultor_id: null, responsavel: "Sócio 9", criado_em: "2026-08-01", atualizado_em: new Date().toISOString(), kpis: {}, dados: { _grupo: true, conta: { restaurante: "Grupo Demonstração" }, _cadastro: {} } };
    a.dados._grupoId = g.id; b.dados._grupoId = g.id; ADMIN_ORGS.push(g); window.__g = g.id; window.__un = [a.id, b.id];
    adminSel = g.id; adminProjTab = "dados"; window.__abriu.length = 0; renderAdminMain();
  });
  await pag.waitForTimeout(400);
  const grp = await pag.evaluate(() => {
    const cab = document.querySelector("#admin_main [data-cli-abrir]");
    const cards = [...document.querySelectorAll("#admin_main .gp-card")];
    return { cab: !!cab, cards: cards.length, topo: cards.filter((c) => c.querySelector(".h [data-un-abrir]")).length, rodape: cards.filter((c) => [...c.querySelectorAll("button")].some((x) => x.textContent.trim() === "Abrir app" && !x.closest(".h"))).length, dados: cards.filter((c) => [...c.querySelectorAll("button")].some((x) => x.textContent.trim() === "Dados da unidade")).length };
  });
  checa(!grp.cab && grp.cards === 2 && grp.topo === 2 && grp.rodape === 0 && grp.dados === 2, `${largura}: cartões das unidades (${JSON.stringify(grp)})`);
  await pag.screenshot({ path: join(PRINTS, `painel-abrir-app-grupo-${largura}.png`) });
  await pag.locator("#admin_main .gp-card [data-un-abrir]").nth(1).click();
  const cl2 = await pag.evaluate(() => ({ abriu: window.__abriu.slice(), un: window.__un }));
  checa(cl2.abriu.length === 1 && cl2.abriu[0] === cl2.un[1], `${largura}: clique em Abrir app da unidade (${JSON.stringify(cl2)})`);

  if (largura < 600) { const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); checa(sobra <= 1, `${largura}: painel rola na horizontal (${sobra}px)`); }
  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("painel-abrir-app: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`painel-abrir-app: ok (prints em ${PRINTS})`);
