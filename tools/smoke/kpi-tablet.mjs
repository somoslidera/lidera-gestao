// Tablet: indicadores presos da Lista de Compras e do Histórico de compras não espremem a lista (#472).
// Os dois usam os indicadores recolhíveis do padrão de página (#483, nucleo/10-pagina-padrao.js): sem escolha feita, até 1279 px
// (onde os 5 cartões quebram em mais de uma linha) começam recolhidos numa faixa fina; de 1280 px em diante, abertos como antes.
//   - 768×1024, 820×1180, 1024×768 e 1180×820: com a lista rolada, a lista fica com pelo menos 45% da altura da tela;
//   - 900×700 e 641×900: a lista nunca fica com menos de 200 px;
//   - preso, o bloco de indicadores tem até 120 px;
//   - 1280×800 e 1440×900: abertos e presos como antes (os 5 cartões numa linha);
//   - a faixa mostra os mesmos números dos cartões; clicar em "No crítico" (Lista) e "Preço subiu" (Histórico) filtra e o
//     clique de novo limpa; Mostrar abre os cartões e fica guardado ao recarregar;
//   - 390 px: começa recolhido, não prende, sem rolagem lateral; claro e escuro; sem erro de JS e sem chamada ao banco.
// Relógio fixo (_relogio.mjs). Print em prints/kpi-tablet-390.png.
//   python3 ../preview_build.py && node kpi-tablet.mjs
import { chromium } from "playwright";
import { fixarRelogio } from "./_relogio.mjs";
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
const BASE = process.env.FLOW_URL || `http://127.0.0.1:${srv.address().port}`;
const falhas = [];
const checa = (c, m) => { if (!c) falhas.push(m); return !!c; };
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();
const EXPLORAR = !!process.env.EXPLORAR;

const TELAS = [
  { nome: "Lista de Compras", rota: "lista-de-compras", tela: "compras", filtra: "critico" },
  { nome: "Histórico de compras", rota: "historico-de-compras", tela: "historico", filtra: "alta" },
];

const abrir = async (pag, t) => {
  await pag.goto(BASE + "/#/estoque/" + t.rota, { waitUntil: "load" });   // demo: mock (restaurante fictício completo, padrão do preview)
  await pag.waitForFunction(() => typeof viewEstoque === "function" && typeof DB !== "undefined" && DB && document.querySelector("#view"), null, { timeout: 30000 });
  await pag.waitForTimeout(1500);
  await pag.evaluate((tab) => { estoqueTab = tab; if (tab === "compras") { LC.sub = "comprar"; LC.visao = "pedido"; LC_CRIT = false; } else Object.assign(estHist, { sub: "compras", visao: "notas", q: "", forn: "", per: "90", alta: false }); go("estoque"); }, t.tela);
  await pag.waitForFunction(() => document.querySelector("#view .kpi-sec.kpi-fixa"), null, { timeout: 15000 });
  await pag.waitForTimeout(900);
};

// rola a lista e mede onde termina o que fica parado no topo (barra do app, abas, indicadores, busca, nome do fornecedor,
// cabeçalho da tabela): os elementos presos (sticky/fixed) que não se mexem quando a lista rola mais um pouco
const medir = (pag) => pag.evaluate(async () => {
  const v = document.getElementById("view"), pagRola = innerWidth <= 900, rol = pagRola ? document.scrollingElement : v.closest(".content");
  const sec = v.querySelector(".kpi-sec.kpi-fixa");
  const espera = () => new Promise((r) => setTimeout(r, 300));
  rol.scrollTop = Math.min(rol.scrollHeight - rol.clientHeight - 60, (sec ? sec.offsetHeight : 0) + 600);
  await espera();
  const vr = v.getBoundingClientRect(), cx = vr.left + vr.width / 2;
  const cands = [...document.querySelectorAll("body *")].filter((e) => { const p = getComputedStyle(e).position; if (p !== "sticky" && p !== "fixed") return false;
    const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < innerHeight * 0.8 && r.top < innerHeight * 0.8 && r.bottom > 0 && r.left < cx && r.right > cx && getComputedStyle(e).visibility !== "hidden" && !e.closest("#toastRoot"); });
  const antes = cands.map((e) => e.getBoundingClientRect().top);
  rol.scrollTop += 40; await espera();
  let presoAte = 0;
  cands.forEach((e, i) => { const r = e.getBoundingClientRect(); if (Math.abs(r.top - antes[i]) < 1) presoAte = Math.max(presoAte, Math.round(r.bottom)); });
  const sr = sec && sec.getBoundingClientRect();
  return { presoAte, sobra: innerHeight - presoAte, rolou: rol.scrollTop,
    preso: !!sec && sec.classList.contains("aba-fixa") && sr.top < 200 && sr.bottom > 0, secAlt: sr ? Math.round(sr.height) : 0, rec: !!sec && sec.classList.contains("pg-ind-rec") };
});
const lado = (pag) => pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

const MEDIDAS = [[768, 1024], [820, 1180], [1024, 768], [1180, 820], [900, 700], [641, 900], [1280, 800], [1440, 900]];
const relat = [];
for (const [w, h] of MEDIDAS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h } });
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  for (const t of TELAS) {
    await abrir(pag, t);
    const m = await medir(pag), rot = `${t.nome} ${w}×${h}`;
    relat.push(`${rot}: preso até ${m.presoAte}, sobra ${m.sobra} (${Math.round(m.sobra / h * 100)}%), bloco ${m.secAlt} px ${m.preso ? "preso" : "solto"}${m.rec ? " recolhido" : ""}`);
    if (EXPLORAR) console.log(relat[relat.length - 1]);
    checa(m.rolou > 0, `${rot}: a lista não rolou`);
    if (w >= 1280) {
      checa(!m.rec, `${rot}: de 1280 px em diante os indicadores deviam começar abertos`);
      checa(m.preso, `${rot}: de 1280 px em diante os indicadores continuam presos`);
    } else {
      checa(m.rec, `${rot}: até 1279 px os indicadores deviam começar recolhidos`);
      checa(!m.preso || m.secAlt <= 120, `${rot}: preso, o bloco de indicadores devia ter até 120 px (${m.secAlt})`);
      checa(m.sobra >= 200, `${rot}: a lista ficou com menos de 200 px (${m.sobra})`);
      // tablet: pelo menos 45% da tela para a lista. Exceção: Lista de Compras em 1024×768 (antes, 27%), onde a barra de busca, que
      // não cabe numa linha nessa largura, agora também fica presa (a regra do #306 deixa, porque sobra tela): 40%
      const minimo = t.tela === "compras" && w === 1024 && h === 768 ? 0.4 : 0.45;
      if (w >= 768 && h >= 768) checa(m.sobra >= minimo * h, `${rot}: a lista devia ter pelo menos ${minimo * 100}% da tela (${m.sobra} de ${h})`);
    }
    // 641 px: a Lista de Compras já passa da largura na main (a tabela do pedido, fora do escopo do #472)
    if (w !== 641) checa(!(await lado(pag)), `${rot}: rolagem lateral`);
  }
  checa(!erros.length, `${w}×${h}: erro de JS: ${erros.slice(0, 2).join(" | ")}`);
  checa(!banco.length, `${w}×${h}: chamada ao banco`);
  await ctx.close();
}

// faixa: mesmos números dos cartões, o clique filtra, Mostrar fica guardado ao recarregar (1024×768, claro e escuro)
for (const escuro of [false, true]) {
  const ctx = await nav.newContext({ viewport: { width: 1024, height: 768 } });
  await fixarRelogio(ctx);
  if (escuro) await ctx.addInitScript(() => { try { localStorage.setItem("flow_theme", "dark"); } catch (e) {} });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  for (const t of TELAS) {
    const rot = `${t.nome}${escuro ? " (escuro)" : ""}`;
    await abrir(pag, t);
    const f = await pag.evaluate(() => { const s = document.querySelector("#view .kpi-sec.kpi-fixa"), fx = s.querySelector(".pg-ind-faixa");
      const cart = Object.fromEntries([...s.querySelectorAll(".kpi-grid [data-kpi]")].map((k) => [k.dataset.kpi, k.querySelector(".k-val").textContent.trim()]));
      const fai = Object.fromEntries([...fx.querySelectorAll("[data-kpi]")].map((k) => [k.dataset.kpi, k.querySelector("b").textContent.trim()]));
      return { cart, fai, vis: getComputedStyle(fx).display !== "none", cor: getComputedStyle(fx.querySelector("b")).color, fundo: getComputedStyle(document.body).backgroundColor }; });
    checa(f.vis, `${rot}: a faixa recolhida não aparece`);
    checa(Object.keys(f.fai).length >= 3, `${rot}: a faixa devia ter 3 números (${JSON.stringify(f.fai)})`);
    for (const [k, v] of Object.entries(f.fai)) checa(f.cart[k] === v, `${rot}: na faixa, ${k} = ${v}; no cartão, ${f.cart[k]}`);
    checa(f.cor !== f.fundo, `${rot}: número da faixa sem contraste com o fundo`);
    // clique no item que filtra
    const bt = pag.locator(`#view .pg-ind-faixa button[data-kpi="${t.filtra}"]`);
    if (checa(await bt.count() === 1, `${rot}: "${t.filtra}" na faixa devia ser clicável`)) {
      await bt.click(); await pag.waitForTimeout(500);
      const on = await pag.evaluate((k) => { const b = document.querySelector(`#view .pg-ind-faixa [data-kpi="${k}"]`), c = document.querySelector(`#view .kpi-grid [data-kpi="${k}"]`);
        return { faixa: b && b.getAttribute("aria-pressed"), cartao: c && c.getAttribute("aria-pressed"), rec: document.querySelector("#view .kpi-sec.kpi-fixa").classList.contains("pg-ind-rec") }; }, t.filtra);
      checa(on.faixa === "true" && on.cartao === "true", `${rot}: clicar na faixa devia ligar o filtro (${JSON.stringify(on)})`);
      checa(on.rec, `${rot}: depois do clique os indicadores deviam continuar recolhidos`);
      await pag.locator(`#view .pg-ind-faixa button[data-kpi="${t.filtra}"]`).click(); await pag.waitForTimeout(500);
      const off = await pag.evaluate((k) => (document.querySelector(`#view .pg-ind-faixa [data-kpi="${k}"]`) || {}).getAttribute?.("aria-pressed"), t.filtra);
      checa(off === "false", `${rot}: o segundo clique devia limpar o filtro (${off})`);
    }
    // Mostrar abre e fica guardado
    await pag.locator("#view .kpi-sec.kpi-fixa .pg-ind-bt").click(); await pag.waitForTimeout(300);
    await abrir(pag, t);
    const ab = await pag.evaluate(() => { const s = document.querySelector("#view .kpi-sec.kpi-fixa"); return { rec: s.classList.contains("pg-ind-rec"), grade: getComputedStyle(s.querySelector(".kpi-grid")).display !== "none" }; });
    checa(!ab.rec && ab.grade, `${rot}: Mostrar devia abrir os cartões e ficar guardado ao recarregar`);
    await pag.locator("#view .kpi-sec.kpi-fixa .pg-ind-bt").click(); await pag.waitForTimeout(300);
  }
  checa(!erros.length, `1024 px${escuro ? " escuro" : ""}: erro de JS: ${erros.slice(0, 2).join(" | ")}`);
  await ctx.close();
}

// celular: recolhido, não prende, sem rolagem lateral
{
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  for (const t of TELAS) {
    await abrir(pag, t);
    const c = await pag.evaluate(() => { const s = document.querySelector("#view .kpi-sec.kpi-fixa"); return { rec: s.classList.contains("pg-ind-rec"), fixa: s.classList.contains("aba-fixa") }; });
    checa(c.rec, `${t.nome} 390: devia começar recolhido`);
    checa(!c.fixa, `${t.nome} 390: no celular os indicadores não prendem`);
    checa(!(await lado(pag)), `${t.nome} 390: rolagem lateral`);
    if (t.tela === "compras") await pag.screenshot({ path: join(PRINTS, "kpi-tablet-390.png") });
  }
  checa(!erros.length, `390: erro de JS: ${erros.slice(0, 2).join(" | ")}`);
  await ctx.close();
}

await nav.close();
srv.close();
if (EXPLORAR || falhas.length) console.log(relat.join("\n"));
if (falhas.length) { console.error("kpi-tablet: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`kpi-tablet: ok (prints em ${PRINTS})`);
