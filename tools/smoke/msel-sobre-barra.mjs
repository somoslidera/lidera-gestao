// Teste da lista suspensa dos filtros (`mselHTML`, #301): aberta, ela fica acima de qualquer barra presa (a `thf-barra` do #125,
// as abas e os indicadores presos do #150) e de qualquer cabeçalho de tabela preso. Em toda tela e aba que tem um `.msel`
// (Fluxo de Caixa, Lançamentos, Posição do estoque, Lista de Compras, Histórico de compras, Fichas, Engenharia…), com o filtro aberto,
// o ponto central de cada opção visível da lista (e do campo de busca, e do rodapé do Aplicar) pertence à lista
// (`document.elementFromPoint`): nada preso passa por cima e corta. Confere com a página no topo e rolada, em 1280 px (lista solta
// sob o botão) e em 390 px (folha de baixo, que também tem de ficar por cima de tudo). Depois de fechar, as barras presas
// continuam no lugar (mesma altura, mesmo `top`), e a escolha de uma opção ainda aplica o filtro. Sem erro de JS, sem chamada ao banco.
// Print em prints/msel-sobre-barra-390.png (e -1280.png).
//
//   python3 ../preview_build.py && node msel-sobre-barra.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };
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

// telas que abrem com algum filtro suspenso (varridas sem lista fixa: o que não tiver `.msel` é pulado)
const TELAS = [
  { n: "financeiro/fluxo", r: "financeiro", js: "finTab='fluxo'", fluxo: true },
  { n: "financeiro/lancamentos", r: "financeiro", js: "finTab='lanc'" },
  { n: "financeiro/contas a pagar", r: "financeiro", js: "finTab='pagar'" },
  { n: "estoque/posicao", r: "estoque", js: "estoqueTab='contagem'" },
  { n: "estoque/lista de compras", r: "estoque", js: "estoqueTab='lista'" },
  { n: "estoque/historico de compras", r: "estoque", js: "estoqueTab='hist'" },
  { n: "estoque/produtos", r: "estoque", js: "estoqueTab='produtos'" },
  { n: "fichas", r: "fichas" },
  { n: "engenharia", r: "engenharia" },
  { n: "dashboard", r: "dashboard" },
];

// Lê o que importa de um `.msel` aberto: cada opção visível (cortada pela caixa da lista e pela janela), o campo de busca e o
// botão Aplicar; para cada ponto central, quem está por cima ali.
const medirAberto = (pag, id) => pag.evaluate((id) => {
  const dd = document.getElementById(id), pop = dd.querySelector(".msel-pop");
  const pr = pop.getBoundingClientRect();
  const cs = getComputedStyle(pop);
  const lista = pop.querySelector(".msel-list"); const lr = lista.getBoundingClientRect();
  const vw = innerWidth, vh = innerHeight;
  const alvos = [...pop.querySelectorAll(".msel-it, .msel-head input, .msel-foot button")];
  const pontos = [];
  for (const el of alvos) {
    const r = el.getBoundingClientRect();
    const noLista = el.closest(".msel-list") ? lr : pr;
    const x0 = Math.max(r.left, noLista.left, 0), x1 = Math.min(r.right, noLista.right, vw);
    const y0 = Math.max(r.top, noLista.top, 0), y1 = Math.min(r.bottom, noLista.bottom, vh);
    if (x1 - x0 < 4 || y1 - y0 < 8) continue;   // fora do que se vê (rolou para fora da caixa ou da janela)
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    const topo = document.elementFromPoint(x, y);
    const dono = topo && (pop.contains(topo) ? "" : (topo.closest(".thf-barra,.aba-fixa,.dn-subabas-bar,thead,.thf-cab,.kpi-sec,.topbar,.lc-forn-cab") || topo).className || topo.tagName);
    pontos.push({ txt: (el.textContent || el.placeholder || "").trim().slice(0, 24), x: Math.round(x), y: Math.round(y), ok: !dono, dono: String(dono).slice(0, 60) });
  }
  return { visivel: cs.display !== "none" && pr.height > 20, top: Math.round(pr.top), bottom: Math.round(pr.bottom), vh, pontos };
}, id);

// Posição das barras presas, para conferir que fechar o filtro não mexe nelas
const barras = (pag) => pag.evaluate(() => [...document.querySelectorAll(".thf-barra, #view>.aba-fixa, .dn-subabas-bar")]
  .map((b) => { const r = b.getBoundingClientRect(); return `${b.className.split(" ")[0]}:${Math.round(r.top)}:${Math.round(r.height)}`; }).join("|") + "|rol:" + Math.round((document.querySelector(".content") || {}).scrollTop || 0) + "/" + Math.round(window.scrollY));

let confs = 0, comBarraPresa = 0;
for (const largura of [1280, 390]) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: largura < 600 });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (rq) => { if (/supabase\.co/.test(rq.url())) banco.push(rq.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock por padrão (restaurante fictício completo, telas longas)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(2000);
  let fluxoMedido = false;
  for (const t of TELAS) {
    const rot = `${largura} ${t.n}`;
    await pag.evaluate((t) => {
      try { closeModal && closeModal(); } catch (e) {}
      if (t.js) { try { (0, eval)(t.js); } catch (e) {} }
      go(t.r === "financeiro" || t.r === "estoque" ? "dashboard" : t.r);
      if (t.r === "financeiro" || t.r === "estoque") { if (t.js) { try { (0, eval)(t.js); } catch (e) {} } go(t.r); }
      if (t.fluxo) { const h = hojeISO(); finDe = diasSoma(h, -150); finAte = diasSoma(h, 95); viewFinanceiro(); }
    }, t);
    await pag.waitForTimeout(500);
    const ids = await pag.evaluate(() => [...document.querySelectorAll("#view .msel")].filter((m) => m.getBoundingClientRect().width > 0).map((m) => m.id));
    if (t.fluxo) checa(ids.length >= 1, `${rot}: o Fluxo de Caixa não tem filtro suspenso (Categoria)`);
    if (!ids.length) continue;
    if (await pag.evaluate(() => !!document.querySelector("#view .thf-barra, #view>.aba-fixa"))) comBarraPresa++;
    for (const id of ids) {
      for (const rolagem of [0, 260]) {
        // rola a área que rola (no computador o `.content`; no celular a página) e traz o filtro para perto do topo, onde as barras presas estão
        await pag.evaluate(([id, rol]) => {
          window.scrollTo(0, 0); const c = document.querySelector(".content"); if (c) c.scrollTop = 0;
          if (!rol) return;
          const dd = document.getElementById(id); const c2 = document.querySelector(".content");
          const alvo = c2 && c2.scrollHeight > c2.clientHeight + 5 ? c2 : null;
          if (alvo) alvo.scrollTop = rol; else window.scrollTo(0, rol);
        }, [id, rolagem]);
        await pag.waitForTimeout(250);
        const antes = await barras(pag);
        const btn = pag.locator(`#${id} .msel-btn`).first();
        if (!(await btn.isVisible())) continue;
        const bb = await btn.boundingBox();
        if (!bb || bb.y + bb.height < 0 || bb.y > (largura < 600 ? 844 : 900)) continue;   // botão rolou para fora da tela
        await btn.click();
        await pag.waitForTimeout(250);
        const m = await medirAberto(pag, id);
        confs++;
        const rotF = `${rot} #${id} (rolado ${rolagem}px)`;
        checa(m.visivel, `${rotF}: a lista não abriu`);
        const ruins = m.pontos.filter((p) => !p.ok);
        checa(m.pontos.length >= 1, `${rotF}: nenhuma opção visível para conferir`);
        ruins.slice(0, 3).forEach((p) => checa(false, `${rotF}: "${p.txt}" (${p.x},${p.y}) coberta por ${p.dono}`));
        if (ruins.length > 3) checa(false, `${rotF}: mais ${ruins.length - 3} opções cobertas`);
        if (t.fluxo && rolagem === 0 && id === ids[0]) { fluxoMedido = true; await pag.screenshot({ path: join(PRINTS, `msel-sobre-barra-${largura}.png`) }); }
        // fechar: Esc; as barras presas ficam como estavam
        await pag.keyboard.press("Escape");
        await pag.waitForTimeout(150);
        checa(!(await pag.evaluate((id) => document.getElementById(id).classList.contains("open"), id)), `${rotF}: Esc não fechou a lista`);
        // o foco na busca da lista pode rolar a área alguns px (o navegador traz o campo para a vista): volta a rolagem e só então compara as barras
        await pag.evaluate((rol) => { const c = document.querySelector(".content"); const alvo = c && c.scrollHeight > c.clientHeight + 5 ? c : null; if (alvo) alvo.scrollTop = rol; else window.scrollTo(0, rol); }, rolagem);
        await pag.waitForTimeout(150);
        const depoisB = await barras(pag);
        checa(depoisB === antes, `${rotF}: fechar a lista mexeu nas barras presas (antes ${antes} · depois ${depoisB})`);
      }
    }
  }
  checa(fluxoMedido, `${largura}: o Fluxo de Caixa não foi medido`);

  // a escolha de uma opção continua aplicando o filtro (Fluxo de Caixa, Categoria)
  await pag.evaluate(() => { window.scrollTo(0, 0); const c = document.querySelector(".content"); if (c) c.scrollTop = 0; finTab = "fluxo"; go("financeiro"); });
  await pag.waitForTimeout(400);
  const idF = await pag.evaluate(() => { const m = [...document.querySelectorAll("#view .msel")].find((x) => /Categoria/i.test(x.textContent)); return m ? m.id : ""; });
  if (idF) {
    await pag.locator(`#${idF} .msel-btn`).first().click();
    await pag.waitForTimeout(200);
    const alvo = pag.locator(`#${idF} .msel-it[data-k]`).first();
    const k = await alvo.getAttribute("data-k");
    await alvo.click();
    const multi = await pag.evaluate((id) => !!MSEL[id].multi, idF);
    if (multi) await pag.locator(`#${idF} .msel-foot button`).click();
    await pag.waitForTimeout(300);
    const aplicou = await pag.evaluate(([id, k]) => { const s = MSEL[id].sel; return Array.isArray(s) ? s.includes(k) : s === k; }, [idF, k]);
    checa(aplicou, `${largura}: escolher "${k}" em Categoria não aplicou o filtro`);
  }
  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}
checa(confs >= 8, `só ${confs} listas conferidas (esperado 8 ou mais, no total de 1280 e 390 px)`);
checa(comBarraPresa >= 4, `só ${comBarraPresa} telas com filtro e barra presa`);
await nav.close();
srv.close();
if (falhas.length) { console.error("msel-sobre-barra: FALHOU\n - " + [...new Set(falhas)].join("\n - ")); process.exit(1); }
console.log(`msel-sobre-barra: ok, ${confs} listas conferidas (prints em ${PRINTS})`);
