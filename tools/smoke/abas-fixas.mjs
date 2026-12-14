// Teste das abas fixas no topo: em toda tela do Flow (e em cada aba do Estoque e do Financeiro, e do Buffet), a fileira de abas
// (abasHTML) e as subabas (subabasHTML) que abrem a tela ficam presas ao rolar, empilhadas: no computador no topo da área que
// rola, até 900 px logo abaixo do topo (título e menu), que também fica preso. O cabeçalho de tabela que gruda (#125) para
// abaixo delas, nunca atrás; o conteúdo não aparece atrás da barra presa; sem rolagem lateral e sem erro de JS, em 1280 e 390 px.
// Também lista as telas que abrem com uma fileira de botões fora do padrão (pill-filter sem tabs/subabas), que não ficam presas.
// Prints em prints/abas-fixas-*.png.
//
//   python3 ../preview_build.py && node abas-fixas.mjs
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
const falhas = [], foraDoPadrao = new Set();
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const AUDITA = process.argv.includes("--auditar");
const OBRIGATORIAS = ["checklists"];   // telas que tinham fileira própria e passaram para subabasHTML/abasHTML: a barra presa é obrigatória

// mede: rola até o fim e confere onde cada barra presa ficou
const medir = () => {
  const v = document.getElementById("view"), pag = innerWidth <= 900;
  const rol = pag ? document.scrollingElement : v.closest(".content");
  const tb = document.querySelector(".topbar");
  const barras = [...v.querySelectorAll(":scope>.aba-fixa")];
  const primeira = v.firstElementChild;
  const fora = primeira && primeira.matches(".pill-filter:not(.tabs):not(.subabas)") ? (primeira.textContent || "").trim().slice(0, 60) : "";
  const antes = barras.map((b) => b.getBoundingClientRect().top);
  rol.scrollTop = rol.scrollHeight;   // até o fim
  return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const ref = pag ? (getComputedStyle(tb).position === "sticky" ? tb.getBoundingClientRect().bottom : 0) : rol.getBoundingClientRect().top;
    const rolou = rol.scrollTop > 40;
    let esperado = ref; const pos = barras.map((b) => { const r = b.getBoundingClientRect(); const o = { top: Math.round(r.top), esp: Math.round(esperado) }; esperado += b.offsetHeight; return o; });
    // o que aparece logo abaixo do centro de cada barra presa é a própria barra (nada passa por cima) e, bem ao lado dela, não há conteúdo
    // o fundo estendido é sombra (não entra no elementFromPoint): ao lado da barra vale a sombra larga, sem o degradê (mask) que a apagaria
    const cobre = barras.map((b) => { const r = b.getBoundingClientRect(); const el = document.elementFromPoint(Math.min(innerWidth - 4, r.right + 6), r.top + r.height / 2);
      if (!el || el === b || b.contains(el) || !v.contains(el) || el === v) return true;
      const cs = getComputedStyle(b), m = cs.maskImage || cs.webkitMaskImage || "none";
      return b.classList.contains("aba-presa") && m === "none" && /\b\d{3,}px\b/.test(cs.boxShadow) && parseFloat((cs.boxShadow.match(/(\d{3,})px/) || [])[1]) >= innerWidth / 2; });
    const thead = [...v.querySelectorAll("table>thead")].filter((h) => getComputedStyle(h).position === "sticky" && h.getBoundingClientRect().height)
      .filter((h) => { const tr = h.closest("table").getBoundingClientRect(); const fimB = barras.length ? barras[barras.length - 1].getBoundingClientRect().bottom : ref;
        return tr.bottom > fimB + 120 && tr.top < innerHeight; })   // só tabela que ainda está na tela, abaixo das barras presas (saindo por cima, o cabeçalho sobe junto)
      .map((h) => ({ top: Math.round(h.getBoundingClientRect().top), presa: h.closest("table").classList.contains("thf-preso") }));
    const fundo = barras.length ? Math.round(barras[barras.length - 1].getBoundingClientRect().bottom) : Math.round(ref);
    ok({ n: barras.length, rolou, pos, cobre, thead, fundo, fora, topoPreso: pag ? Math.round(tb.getBoundingClientRect().top) : 0,
      lado: document.documentElement.scrollWidth - document.documentElement.clientWidth });
  })));
};

const TELAS = [];
async function telas(pag) {
  return pag.evaluate(() => {
    const out = [];
    Object.keys(ROTA_SLUG).filter((r) => rotaPodeTela(r) && r !== "notificacoes").forEach((r) => out.push({ r }));
    estAbasPermitidas().forEach(([k]) => out.push({ r: "estoque", js: `estoqueTab='${k}'` }));
    finTabsPermitidas(finTabsLista()).forEach(([k]) => out.push({ r: "financeiro", js: `finTab='${k}'` }));
    ["dia", "sem", "hist", "mapa", "relatorio"].forEach((k) => out.push({ r: "buffet", js: `buffetSub='${k}'` }));
    out.push({ r: "financeiro", js: "finTab='lanc';lancAbaSet&&lancAbaSet('feitos')" });
    return out;
  });
}

for (const largura of [1280, 390]) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: largura < 600 });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock por padrão (restaurante fictício completo, telas longas)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(2000);
  const lista = await telas(pag);
  let comBarra = 0;
  for (const t of lista) {
    const rot = `${largura} ${t.r}${t.js ? " [" + t.js.split(";")[0] + "]" : ""}`;
    await pag.evaluate((t) => { try { closeModal && closeModal(); } catch (e) {} if (t.js) { try { (0, eval)(t.js); } catch (e) {} } go(t.r === "financeiro" || t.r === "estoque" || t.r === "buffet" ? "dashboard" : t.r); if (t.r === "financeiro" || t.r === "estoque" || t.r === "buffet") { if (t.js) { try { (0, eval)(t.js); } catch (e) {} } go(t.r); } }, t);
    await pag.waitForTimeout(450);
    const m = await pag.evaluate(medir);
    if (m.fora) foraDoPadrao.add(`${t.r}: "${m.fora}"`);
    // telas já convertidas para o componente padrão (#222): a fileira tem de existir e ficar presa
    if (OBRIGATORIAS.includes(t.r) && !t.js) { checa(!m.fora, `${rot}: abre com fileira fora do padrão ("${m.fora}")`); checa(m.n >= 1, `${rot}: sem barra presa (subabas/abas)`); if (largura < 600) checa(m.rolou, `${rot}: a tela não rolou (não dá para conferir a barra presa)`); }   // no computador a lista de Checklists rola por dentro (smoke checklists.mjs)
    if (!m.n) continue;
    comBarra++;
    if (!m.rolou) continue;   // tela curta: nada a conferir
    m.pos.forEach((p, i) => checa(Math.abs(p.top - p.esp) <= 2, `${rot}: barra ${i + 1} em ${p.top}px depois de rolar, esperado ${p.esp}px`));
    checa(m.cobre.every(Boolean), `${rot}: conteúdo aparece ao lado da barra presa`);
    m.thead.filter((h) => h.presa).forEach((h) => checa(h.top >= m.fundo - 2, `${rot}: cabeçalho de tabela preso atrás das abas (${h.top}px < ${m.fundo}px)`));
    if (largura < 600) checa(m.topoPreso === 0, `${rot}: o topo não ficou preso no celular (${m.topoPreso}px)`);
    checa(m.lado <= 1, `${rot}: rolagem lateral (${m.lado}px)`);
    if (rot.endsWith(" checklists")) await pag.screenshot({ path: join(PRINTS, `abas-fixas-${largura}-checklists.png`) });
    if (["estoque [estoqueTab='contagem']", "financeiro [finTab='lanc']", "buffet [buffetSub='dia']"].some((x) => rot.endsWith(x)))
      await pag.screenshot({ path: join(PRINTS, `abas-fixas-${largura}-${t.r}.png`) });
  }
  checa(comBarra >= 10, `${largura}: só ${comBarra} telas com barra presa`);
  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}
await nav.close();
srv.close();
if (AUDITA || foraDoPadrao.size) console.log("telas que abrem com fileira fora do padrão (não ficam presas):\n - " + [...foraDoPadrao].join("\n - "));
if (falhas.length) { console.error("abas-fixas: FALHOU\n - " + [...new Set(falhas)].join("\n - ")); process.exit(1); }
console.log(`abas-fixas: ok (prints em ${PRINTS})`);
