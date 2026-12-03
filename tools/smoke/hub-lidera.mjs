// Teste do Início do Painel Lidera (hub, 03/12/2026): depois do login de admin/consultor, a primeira tela é o Início,
// com cards amplos (Gestão de projetos, Clientes, Educação, Uso e Configurações) sobre o fundo orbital.
// Em 1280, 1024 e 390 px, claro e escuro: os 5 cards à vista e sem corte, sem rolagem lateral, cabeçalho antigo e abas
// escondidos, nada em serifa; cada card leva à área certa (Educação abre a Formação) e "🏠 Início" volta ao hub;
// Configurações do painel lista as ações e troca claro/escuro. Prints em prints/hub-*.png.
//
//   python3 ../preview_build.py && node hub-lidera.mjs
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
const CARDS = ["gestao", "clientes", "educacao", "uso", "config"];

async function abrirHub(largura, modo) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, colorScheme: modo });
  await ctx.addInitScript((m) => { try { localStorage.setItem("flow_theme", m); } catch (e) {} }, modo);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/?painel=inicio", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício no Início
  await pag.waitForTimeout(2600);
  return { ctx, pag, erros, banco };
}

async function rodar(largura, modo) {
  const rot = `${largura} ${modo}`;
  const { ctx, pag, erros, banco } = await abrirHub(largura, modo);
  const h = await pag.evaluate((ids) => {
    const scr = document.getElementById("adminScreen"); const W = innerWidth;
    const cards = ids.map((id) => { const e = document.querySelector(`[data-hub-card="${id}"]`); if (!e) return { id, ok: false }; const r = e.getBoundingClientRect(); const t = e.querySelector(".hub-t");
      return { id, ok: true, vis: r.width > 0 && r.height > 0, dentro: r.left >= -0.5 && r.right <= W + 0.5, alto: r.height, corte: !!(t && t.scrollWidth > t.clientWidth + 1) }; });
    const serifa = [...document.querySelectorAll("#adminScreen *")].filter((e) => e.getClientRects().length && /fraunces|georgia|(^|,)\s*serif\s*$/i.test(getComputedStyle(e).fontFamily)).length;   // só o que está à vista
    const cab = document.querySelector("#adminScreen .admin-wrap > div:first-child");
    return { hub: !!(scr && scr.classList.contains("hub-on") && document.querySelector("[data-hub]")), cards, serifa,
      cabEscondido: !!cab && getComputedStyle(cab).display === "none", abasEscondidas: getComputedStyle(document.getElementById("admin_modo")).display === "none",
      lista: getComputedStyle(document.getElementById("admin_side")).display, sobra: scr.scrollWidth - scr.clientWidth, h1: (document.querySelector(".hub-h") || {}).textContent || "",
      escuro: document.body.classList.contains("dark"), fundo: getComputedStyle(scr, "::after").borderTopWidth };
  }, CARDS);
  checa(h.hub, `${rot}: o painel não abriu no Início (hub)`);
  h.cards.forEach((c) => checa(c.ok && c.vis && c.dentro && !c.corte, `${rot}: card ${c.id} faltando, fora da tela ou cortado (${JSON.stringify(c)})`));
  if (largura >= 1024) h.cards.forEach((c) => checa(!c.ok || c.alto >= 170, `${rot}: card ${c.id} baixo demais para "amplo" (${c.alto}px)`));
  checa(h.serifa === 0, `${rot}: ${h.serifa} elemento(s) em serifa no painel`);
  checa(h.cabEscondido && h.abasEscondidas && h.lista === "none", `${rot}: cabeçalho antigo, abas ou lista à vista no Início (${JSON.stringify({ c: h.cabEscondido, a: h.abasEscondidas, l: h.lista })})`);
  checa(h.sobra <= 1, `${rot}: o Início rola na horizontal (${h.sobra}px)`);
  checa(/^(Bom dia|Boa tarde|Boa noite)/.test(h.h1), `${rot}: saudação "${h.h1}"`);
  checa(h.escuro === (modo === "dark"), `${rot}: tema ${h.escuro ? "escuro" : "claro"} (esperado ${modo})`);
  checa(h.fundo === "1px", `${rot}: sem o anel orbital no fundo (${h.fundo})`);
  await pag.screenshot({ path: join(PRINTS, `hub-${largura}-${modo}.png`), fullPage: false });

  // cada card leva à área certa; "🏠 Início" volta
  for (const [id, esperado] of [["gestao", "gestao"], ["clientes", "clientes"], ["uso", "uso"], ["config", "config"]]) {
    await pag.click(`[data-hub-card="${id}"]`); await pag.waitForTimeout(500);
    const st = await pag.evaluate(() => ({ modo: adminModo, hub: document.getElementById("adminScreen").classList.contains("hub-on"), abas: getComputedStyle(document.getElementById("admin_modo")).display !== "none", inicio: !!document.querySelector("[data-hub-inicio]") }));
    checa(st.modo === esperado && !st.hub && st.abas && st.inicio, `${rot}: card ${id} (${JSON.stringify(st)})`);
    if (id === "config") {
      const cf = await pag.evaluate(() => ({ ok: !!document.querySelector("[data-adm-config]"), n: document.querySelectorAll(".adm-cfg-it").length, sobra: document.getElementById("adminScreen").scrollWidth - document.getElementById("adminScreen").clientWidth }));
      checa(cf.ok && cf.n >= 4 && cf.sobra <= 1, `${rot}: Configurações do painel (${JSON.stringify(cf)})`);
      await pag.screenshot({ path: join(PRINTS, `hub-config-${largura}-${modo}.png`) });
      const antes = await pag.evaluate(() => document.body.classList.contains("dark"));
      await pag.locator(".adm-cfg-it", { hasText: "Aparência" }).locator("button").click(); await pag.waitForTimeout(250);
      checa(await pag.evaluate(() => document.body.classList.contains("dark")) !== antes, `${rot}: Aparência não trocou claro/escuro`);
      await pag.locator(".adm-cfg-it", { hasText: "Aparência" }).locator("button").click(); await pag.waitForTimeout(250);
    }
    await pag.click("[data-hub-inicio]"); await pag.waitForTimeout(400);
    checa(await pag.evaluate(() => adminModo === "inicio" && document.getElementById("adminScreen").classList.contains("hub-on")), `${rot}: "🏠 Início" não voltou ao hub depois de ${id}`);
  }
  // Educação abre a Formação em Gestão (só a Lidera)
  await pag.click('[data-hub-card="educacao"]'); await pag.waitForTimeout(600);
  checa(await pag.evaluate(() => { const f = document.getElementById("formAdminScreen"); return !!f && f.style.display !== "none"; }), `${rot}: Educação não abriu a Formação`);
  // teclado: Enter num card
  await pag.evaluate(() => { const f = document.getElementById("formAdminScreen"); if (f) f.style.display = "none"; adminModo = "inicio"; showAdmin(); }); await pag.waitForTimeout(700);
  await pag.focus('[data-hub-card="clientes"]'); await pag.keyboard.press("Enter"); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => adminModo === "clientes"), `${rot}: Enter no card Clientes`);

  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${rot}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const largura of [1280, 1024, 390]) for (const modo of ["light", "dark"]) await rodar(largura, modo);
await nav.close();
srv.close();
if (falhas.length) { console.error("hub-lidera: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`hub-lidera: ok (prints em ${PRINTS})`);
