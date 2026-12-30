// Teste de abas, subabas, filtros e seção de indicadores (#150 e #51 parte 2), contra o restaurante fictício do preview,
// em 1280 e 390 px (claro), 1280 escuro e, na Posição, nos temas opcionais (gala, linho, marinho):
//  - ABA (abasHTML, .pill-filter.tabs) tem cara de aba: fileira numa linha só, com a linha de base; a aba ativa é uma "orelha"
//    (cantos de cima arredondados, os de baixo retos, borda, faixa de cor) com o fundo da página e encostada na linha de base,
//    aberta para o conteúdo; as outras abas sem fundo e sem borda. No celular a fileira rola de lado sem quebrar linha, a aba
//    ativa fica à vista e a página não ganha rolagem lateral;
//  - SUBABA (subabasHTML, .pill-filter.subabas) é o segmentado de Financeiro → Lançamentos: as sub-abas da Produção usam o mesmo
//    fundo, o mesmo canto e a ativa o mesmo fundo de cartão que Novo Lançamento / Lançamentos Realizados;
//  - FILTRO continua chip (Todos / Só CMV na Posição): pílula com borda nos 4 cantos, diferente de aba e de subaba;
//  - INDICADORES: todo cartão de KPI do topo fica dentro de uma .kpi-sec (fundo diferente do da página, borda, rótulo
//    "Indicadores"), e a tabela vem depois, fora dela, com folga. Na Posição a faixa de status (chips) fica na mesma seção;
//    na impressão a seção perde o fundo e a borda;
//  - trocar de aba (clique) muda a tela e o endereço; trocar de subaba muda a seção e marca aria-selected;
//  - sem erro de JS e sem chamada ao banco. Prints em prints/abas-kpis-*.png.
//
//   python3 ../preview_build.py && node abas-kpis.mjs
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
const conferidas = [];
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();

// telas: rota, se tem KPI no topo, se tem subabas
const TELAS = [
  ["estoque/posicao", { kpi: true }],
  ["estoque/movimentacoes", {}],
  ["estoque/producao", { sub: true }],
  ["estoque/historico-de-compras", { kpi: true }],
  ["financeiro/visao-geral", { kpi: true }],
  ["financeiro/lancamentos", { sub: true }],
  ["financeiro/contas-a-pagar", {}],
  ["financeiro/fluxo-de-caixa", {}],
  ["buffet", { kpi: true }],
];

// mede a tela atual
const medir = () => {
  const px = (v) => parseFloat(v) || 0;
  const transp = (c) => !c || c === "transparent" || /rgba\(\d+, \d+, \d+, 0\)/.test(c);
  const out = {};
  const fil = document.querySelector("#view .pill-filter.tabs");
  if (fil) {
    const fr = fil.getBoundingClientRect(), bts = [...fil.querySelectorAll("button")], on = fil.querySelector("button.on");
    const cs = on && getComputedStyle(on);
    const fora = bts.filter((b) => b !== on).map((b) => getComputedStyle(b));
    const fundoPag = getComputedStyle(document.body).backgroundColor;
    out.abas = {
      role: fil.getAttribute("role"), n: bts.length, topos: [...new Set(bts.map((b) => Math.round(b.offsetTop)))].length,
      linha: getComputedStyle(fil).boxShadow, temOn: !!on, ariaOn: on && on.getAttribute("aria-selected"),
      cantoSup: cs && px(cs.borderTopLeftRadius), cantoInf: cs && px(cs.borderBottomLeftRadius),
      bordaOn: cs && cs.borderTopStyle !== "none" && px(cs.borderTopWidth) > 0 && !transp(cs.borderTopColor),
      faixa: cs && /inset/.test(cs.boxShadow),
      fundoOn: cs && cs.backgroundColor, fundoPag, viewFundo: getComputedStyle(document.getElementById("view")).backgroundColor,
      encosta: on ? Math.abs(on.getBoundingClientRect().bottom - fr.bottom) : 99,
      onVisivel: on ? on.getBoundingClientRect().left >= fr.left - 1 && on.getBoundingClientRect().right <= fr.right + 1 : false,
      foraSemFundo: fora.every((c) => transp(c.backgroundColor)), foraSemBorda: fora.every((c) => transp(c.borderTopColor) || px(c.borderTopWidth) === 0),
      rola: fil.scrollWidth > fil.clientWidth + 1,
    };
  }
  const sub = document.querySelector("#view .pill-filter.subabas");
  if (sub) {
    const on = sub.querySelector("button.on"), cs = getComputedStyle(sub), co = on && getComputedStyle(on);
    out.sub = { classe: sub.className, fundo: cs.backgroundColor, canto: px(cs.borderTopLeftRadius), pad: cs.paddingTop, role: sub.getAttribute("role"),
      onFundo: co && co.backgroundColor, onBorda: co && px(co.borderTopWidth), n: sub.querySelectorAll("button").length,
      card: getComputedStyle(document.querySelector("#view .card") || document.body).backgroundColor,
      abaixoDasAbas: fil ? sub.getBoundingClientRect().top >= fil.getBoundingClientRect().bottom : true };
  }
  const chip = document.querySelector("#estPosBar .pill-filter button, #view .op-st button, #view .pill-filter:not(.tabs):not(.subabas):not(.bd-per):not(.fx-visao) button");
  if (chip) { const c = getComputedStyle(chip); out.chip = { cantos: [c.borderTopLeftRadius, c.borderBottomLeftRadius].map(px), borda: px(c.borderTopWidth) > 0 && !transp(c.borderTopColor) }; }
  const kpis = [...document.querySelectorAll("#view .kpi, #view .dsh-kpi, #view .pg-ind-it")].filter((k) => k.offsetParent);   // .pg-ind-it: indicadores recolhidos na faixa (#483, #472)
  const sec = document.querySelector("#view .kpi-sec");
  out.kpi = { n: kpis.length, fora: kpis.filter((k) => !k.closest(".kpi-sec")).length };
  if (sec) {
    const cs = getComputedStyle(sec), r = sec.getBoundingClientRect();
    const cab = sec.querySelector(".kpi-sec-cab");
    let prox = sec.nextElementSibling; while (prox && (!prox.offsetParent || prox.offsetHeight === 0)) prox = prox.nextElementSibling;
    const tab = [...document.querySelectorAll("#view table, #view .card")].filter((t) => t.offsetParent && !t.closest(".kpi-sec") && t.getBoundingClientRect().top > r.top);
    out.sec = { fundo: cs.backgroundColor, borda: px(cs.borderTopWidth) > 0, canto: px(cs.borderTopLeftRadius), rotulo: cab ? cab.textContent.trim() : "",
      statusDentro: !document.getElementById("estPosStatus") || !!document.getElementById("estPosStatus").closest(".kpi-sec"),
      folga: prox ? Math.round(prox.getBoundingClientRect().top - r.bottom) : null,
      tabelaDepois: tab.length ? Math.round(tab[0].getBoundingClientRect().top - r.bottom) : null,
      tabelaDentro: !!sec.querySelector("table") };
  }
  out.lateral = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  out.hash = location.hash;
  return out;
};

async function rodar(largura, modo, tema) {
  const mob = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co|preview-sem-banco\.invalid/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.accept());
  const L = `${largura}${modo === "dark" ? " escuro" : ""}${tema ? " " + tema : ""}`;
  const espera = (ms = 300) => pag.waitForTimeout(ms);
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof DB === "object" && DB._previewMock, null, { timeout: 15000 }).catch(() => {});
  await espera(1500);
  if (tema) { await pag.evaluate((t) => { localStorage.setItem("flow_tema", t); }, tema); await pag.reload({ waitUntil: "load" }); await espera(1200); }
  if (modo === "dark") await pag.evaluate(() => applyTheme("dark"));
  let lancSub = null;
  const telas = tema ? TELAS.filter(([r]) => ["estoque/posicao", "financeiro/lancamentos", "estoque/producao"].includes(r)) : TELAS;
  for (const [rota, o] of telas) {
    await pag.goto(BASE + "/#/" + rota, { waitUntil: "load" }); await espera(900);   // demo: mock (padrão do preview)
    const m = await pag.evaluate(medir);
    const R = `${L} #/${rota}`;
    conferidas.push(R);
    // aba
    checa(m.abas, `${R}: sem fileira de abas`);
    if (m.abas) {
      const a = m.abas;
      checa(a.role === "tablist" && a.temOn && a.ariaOn === "true", `${R}: abas sem role/aba ativa (${a.role}, ${a.ariaOn})`);
      checa(a.topos === 1, `${R}: a fileira de abas quebrou em ${a.topos} linhas`);
      checa(a.foraSemFundo, `${R}: aba não ativa com fundo (cara de pílula)`);
      if (tema !== "gala") {   // a Noite de gala já tinha abas sublinhadas: fica com o desenho dela
        checa(/inset/.test(a.linha), `${R}: fileira sem linha de base (${a.linha})`);
        checa(a.foraSemBorda, `${R}: aba não ativa com borda (cara de pílula)`);
        checa(a.faixa, `${R}: aba ativa sem a faixa de cor`);
        checa(a.encosta <= 1, `${R}: aba ativa não encosta na linha de base (${a.encosta}px)`);
        if (tema !== "marinho") {
          checa(a.cantoSup >= 6 && a.cantoInf === 0, `${R}: aba ativa sem cara de orelha (cantos ${a.cantoSup}/${a.cantoInf})`);
          checa(a.bordaOn, `${R}: aba ativa sem borda`);
          checa(a.fundoOn === a.fundoPag || a.fundoOn === a.viewFundo, `${R}: aba ativa (${a.fundoOn}) não tem o fundo da página (${a.fundoPag})`);
        }
      }
      checa(a.onVisivel, `${R}: aba ativa fora da área visível da fileira`);
    }
    checa(m.lateral <= 1, `${R}: rolagem lateral na página (${m.lateral}px)`);
    // subaba
    if (o.sub) {
      checa(m.sub, `${R}: sem subabas segmentadas`);
      if (m.sub) {
        checa(m.sub.role === "tablist" && m.sub.n >= 2 && m.sub.abaixoDasAbas, `${R}: subabas ${JSON.stringify(m.sub)}`);
        checa(m.sub.canto >= 10 && m.sub.onBorda === 0 && (tema || m.sub.onFundo === m.sub.card), `${R}: subaba fora do segmentado (canto ${m.sub.canto}, ativa ${m.sub.onFundo} × cartão ${m.sub.card})`);
        if (rota === "financeiro/lancamentos") lancSub = m.sub;
        else if (lancSub) checa(m.sub.fundo === lancSub.fundo && m.sub.canto === lancSub.canto && m.sub.pad === lancSub.pad && m.sub.onFundo === lancSub.onFundo, `${R}: subabas diferentes das de Lançamentos (${m.sub.fundo}/${m.sub.canto} × ${lancSub.fundo}/${lancSub.canto})`);
      }
    }
    // filtro (chip) diferente de aba
    if (rota === "estoque/posicao") {
      checa(m.chip && m.chip.cantos.every((c) => c >= (tema ? 8 : 12)) && m.chip.cantos[0] === m.chip.cantos[1] && (m.chip.borda || tema === "linho"), `${R}: filtro Todos/Só CMV não é chip ${JSON.stringify(m.chip)}`);
    }
    // indicadores
    if (o.kpi) {
      checa(m.kpi.n > 0, `${R}: sem cartões de KPI`);
      checa(m.kpi.fora === 0, `${R}: ${m.kpi.fora} cartão(ões) de KPI fora da seção de indicadores`);
      checa(m.sec, `${R}: sem .kpi-sec`);
      if (m.sec) {
        const s = m.sec;
        checa(s.borda && s.canto >= 10 && /Indicadores/i.test(s.rotulo), `${R}: seção de indicadores sem borda/canto/rótulo ${JSON.stringify(s)}`);
        checa(s.fundo !== m.abas?.fundoPag && !/rgba\(0, 0, 0, 0\)/.test(s.fundo), `${R}: seção de indicadores com o mesmo fundo da página (${s.fundo})`);
        checa(!s.tabelaDentro, `${R}: tabela dentro da seção de indicadores`);
        checa(s.statusDentro, `${R}: faixa de status fora da seção de indicadores`);
        checa(s.folga == null || s.folga >= 12, `${R}: sem folga entre indicadores e o que vem depois (${s.folga}px)`);
        if (rota === "estoque/posicao") checa(s.tabelaDepois != null && s.tabelaDepois >= 12, `${R}: tabela não vem depois da seção (${s.tabelaDepois})`);
      }
    } else checa(m.kpi.fora === 0, `${R}: cartão de KPI fora da seção de indicadores`);
    await pag.screenshot({ path: join(PRINTS, `abas-kpis-${rota.replace(/\//g, "_")}-${largura}${modo === "dark" ? "-escuro" : ""}${tema ? "-" + tema : ""}.png`), fullPage: false });
  }

  if (!tema && modo === "light") {
    // impressão: a seção perde fundo e borda
    await pag.goto(BASE + "/#/estoque/posicao", { waitUntil: "load" }); await espera(800);   // demo: mock (padrão do preview)
    await pag.emulateMedia({ media: "print" });
    const pr = await pag.evaluate(() => { const s = document.querySelector("#view .kpi-sec"); const c = s && getComputedStyle(s); return c && { fundo: c.backgroundColor, borda: c.borderTopWidth }; });
    checa(pr && /rgba\(0, 0, 0, 0\)|transparent/.test(pr.fundo) && parseFloat(pr.borda) === 0, `${L}: na impressão a seção de indicadores mantém fundo/borda ${JSON.stringify(pr)}`);
    await pag.emulateMedia({ media: "screen" });
    // trocar de aba pelo clique
    await pag.locator("#view .pill-filter.tabs button", { hasText: "Movimentações" }).first().click(); await espera(700);
    let e = await pag.evaluate(() => ({ h: location.hash, on: (document.querySelector("#view .pill-filter.tabs button.on") || {}).textContent }));
    checa(e.h === "#/estoque/movimentacoes" && /Movimenta/.test(e.on || ""), `${L}: clique em Movimentações abriu ${e.h} (${e.on})`);
    await pag.goto(BASE + "/#/financeiro/visao-geral", { waitUntil: "load" }); await espera(700);   // demo: mock (padrão do preview)
    await pag.locator("#view .pill-filter.tabs button", { hasText: "Fluxo de Caixa" }).first().click(); await espera(800);
    e = await pag.evaluate(() => ({ h: location.hash, on: (document.querySelector("#view .pill-filter.tabs button.on") || {}).textContent }));
    checa(e.h === "#/financeiro/fluxo-de-caixa" && /Fluxo/.test(e.on || ""), `${L}: clique em Fluxo de Caixa abriu ${e.h} (${e.on})`);
    // trocar de subaba pelo clique
    await pag.goto(BASE + "/#/estoque/producao", { waitUntil: "load" }); await espera(800);   // demo: mock (padrão do preview)
    await pag.locator('#view .pill-filter.subabas button[data-aba="registradas"]').click(); await espera(600);
    e = await pag.evaluate(() => { const b = document.querySelector("#view .pill-filter.subabas button.on"); return { h: location.hash, on: b && b.dataset.aba, aria: b && b.getAttribute("aria-selected"), abaOn: (document.querySelector("#view .pill-filter.tabs button.on") || {}).textContent }; });
    checa(e.on === "registradas" && e.aria === "true" && /Produção/.test(e.abaOn || ""), `${L}: subaba Produções registradas ${JSON.stringify(e)}`);
    await pag.goto(BASE + "/#/financeiro/lancamentos", { waitUntil: "load" }); await espera(800);   // demo: mock (padrão do preview)
    await pag.locator("#view .pill-filter.subabas button", { hasText: "Lançamentos Realizados" }).click(); await espera(800);
    e = await pag.evaluate(() => { const b = document.querySelector("#view .pill-filter.subabas button.on"); return { on: b && b.textContent.trim(), aria: b && b.getAttribute("aria-selected"), tabela: !!document.querySelector("#view table") }; });
    checa(/Realizados/.test(e.on || "") && e.aria === "true" && e.tabela, `${L}: subaba Lançamentos Realizados ${JSON.stringify(e)}`);
    await pag.screenshot({ path: join(PRINTS, `abas-kpis-lanc-realizados-${largura}.png`), fullPage: false });
  }
  checa(!erros.length, `${L}: erro de JS: ${erros.slice(0, 3).join(" | ")}`);
  checa(!banco.length, `${L}: chamada ao banco: ${banco.slice(0, 2).join(" | ")}`);
  await ctx.close();
}

await rodar(1280, "light");
await rodar(390, "light");
await rodar(1280, "dark");
await rodar(1024, "light");
for (const t of ["gala", "linho", "marinho"]) { await rodar(1280, "light", t); await rodar(390, "dark", t); }
await nav.close(); srv.close();
console.log("telas conferidas:\n - " + conferidas.join("\n - "));
if (falhas.length) { console.log("abas-kpis: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`abas-kpis: ok (prints em ${PRINTS})`);
