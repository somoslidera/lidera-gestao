// Gestão de projetos: Gantt, indicadores e gráficos da cobrança (#432, PR 2), no Painel Lidera fictício (?painel=gestao&clientes=40).
//  - Relógio congelado numa quarta (2026-12-16) e demo semeada de novo (flowSemearGestao): D+1, D+3, pauta, bloqueio, dependência (sem histórico de conclusões: ranking e tendência abrem vazios).
//  - A 5ª visão Gantt tem endereço (#/painel/gestao/gantt), indicadores (kpiSecHTML, clicar filtra) e os 3 gráficos (ranking, tendência semanal, idade dos bloqueios).
//  - O Gantt tem uma linha por cliente, barras por quem (cliente/nossa), bloqueio em vermelho, marcos D+1/D+3, reunião, hoje e seta de dependência; rola de lado só dentro da caixa.
//  - Concluir demanda e subtarefa grava a data de conclusão (feitoEm), que alimenta os indicadores.
//  - 1280 e 390 px, tema escuro e claro: sem rolagem lateral da página, sem erro de JavaScript, nada fora da caixa. Prints em prints/gp-gantt-*.png.
//
//   python3 ../preview_build.py && node gp-gantt.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const HOJE = "2026-12-16";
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

/** Tudo que é botão, etiqueta ou caixa de marcar dentro das linhas precisa caber inteiro na caixa [data-gp-rol] e na tela. */
async function escondido(pag) {
  return pag.evaluate(() => {
    const cx = document.querySelector("[data-gp-rol]");
    if (!cx) return ["sem [data-gp-rol]"];
    const r = cx.getBoundingClientRect(), vw = document.documentElement.clientWidth, ruins = [];
    cx.querySelectorAll(".gp-op .gp-check, .gp-op .tag, .gp-op .b").forEach((el) => {
      if (el.closest("details:not([open])")) return;
      const b = el.getBoundingClientRect();
      if (!b.width) return;
      if (b.left < r.left - 1 || b.right > r.right + 1 || b.right > vw + 1) ruins.push((el.className || el.tagName) + " " + Math.round(b.left) + "-" + Math.round(b.right) + " (caixa " + Math.round(r.left) + "-" + Math.round(r.right) + ")");
    });
    const lado = document.getElementById("gp_side"), main = document.querySelector(".gp-main");
    if (lado && main && lado.offsetParent && lado.getBoundingClientRect().right > main.getBoundingClientRect().left + 1) ruins.push("a barra lateral invade a lista");
    return ruins.slice(0, 5);
  });
}

async function rodar(largura) {
  const cel = largura < 600, rot = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/?painel=gestao&clientes=40", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício com 40 clientes, na Gestão
  await pag.waitForTimeout(2800);
  await pag.evaluate((h) => { window.hojeISO = () => h; flowSemearGestao(h); gpSet("view", "gantt"); }, HOJE);
  await pag.waitForTimeout(900);

  const hash = await pag.evaluate(() => location.hash);
  checa(hash === "#/painel/gestao/gantt", `${rot}: endereço da visão Gantt (${hash})`);
  const m = await pag.evaluate(() => ({
    botoes: document.querySelectorAll("#gp_lay .gp-main .gp-seg button").length,
    gantt: !!document.querySelector("[data-gp-rol] .gp-gantt"),
    kpis: [...document.querySelectorAll(".gp-kpi-cob .gp-stat")].map((b) => [b.querySelector(".l").textContent.trim(), b.querySelector(".v").textContent.trim()]),
    barras: document.querySelectorAll(".gp-gt-b").length, cli: document.querySelectorAll(".gp-gt-b.cli").length, nos: document.querySelectorAll(".gp-gt-b.nos").length, blq: document.querySelectorAll(".gp-gt-b.blq").length,
    marcos: document.querySelectorAll(".gp-gt-m").length, reun: document.querySelectorAll(".gp-gt-r").length, hoje: document.querySelectorAll(".gp-gt-h").length, setas: document.querySelectorAll(".gp-gt-s").length,
    linhas: document.querySelectorAll(".gp-gt-l").length,
    rk: document.querySelectorAll(".gp-rk").length, pontos: document.querySelectorAll(".gp-linha .b").length, ids: [...document.querySelectorAll(".gp-id .v")].map((e) => +e.textContent),
    foco: [...document.querySelectorAll(".gp-gt-b")].every((b) => b.tabIndex === 0) && document.querySelector(".gp-gt-sc").tabIndex === 0,
    tabela: !!document.querySelector(".gp-gt-tab table"),
  }));
  checa(m.botoes === 6, `${rot}: as 6 visões deviam estar no topo (${m.botoes})`);   // 6 desde a visão Números (#52)
  checa(m.gantt && m.linhas >= 10, `${rot}: Gantt sem linhas de cliente (${m.linhas})`);
  checa(m.cli >= 5 && m.nos >= 3 && m.blq >= 2, `${rot}: faltam barras por quem/bloqueio (${JSON.stringify({ cli: m.cli, nos: m.nos, blq: m.blq })})`);
  checa(m.marcos >= 2 && m.reun >= 5 && m.hoje >= 10 && m.setas >= 1, `${rot}: faltam marcos, reuniões, linha de hoje ou seta de dependência (${JSON.stringify({ marcos: m.marcos, reun: m.reun, hoje: m.hoje, setas: m.setas })})`);
  checa(m.kpis.length === 6 && m.kpis.slice(0, 3).every(([, v]) => v && v !== "–"), `${rot}: indicadores incompletos (${JSON.stringify(m.kpis)})`);   // as 3 taxas ficam em "–" no preview, que não traz histórico de conclusões
  checa(m.ids.length === 3 && m.ids.reduce((a, b) => a + b, 0) >= 2, `${rot}: gráfico de idade dos bloqueios vazio (${JSON.stringify({ ids: m.ids })})`);   // ranking e tendência aparecem vazios sem histórico
  checa(m.foco && m.tabela, `${rot}: barras sem foco de teclado ou sem a tabela alternativa`);

  const geo = await pag.evaluate(() => {
    const d = document.documentElement, sc = document.querySelector(".gp-gt-sc"), inn = document.querySelector(".gp-gt-in"), ri = inn.getBoundingClientRect(), fora = [];
    document.querySelectorAll(".gp-gt-b,.gp-gt-m,.gp-gt-r").forEach((e) => { const r = e.getBoundingClientRect(); if (r.left < ri.left - 1 || r.right > ri.right + 1) fora.push(e.className); });
    const box = document.querySelector("[data-gp-rol]").getBoundingClientRect();
    return { sobra: d.scrollWidth - d.clientWidth, scW: [sc.clientWidth, sc.scrollWidth], fora: fora.slice(0, 3), caixaOk: sc.getBoundingClientRect().right <= box.right + 1 };
  });
  checa(geo.sobra <= 1, `${rot}: rolagem lateral da página no Gantt (${geo.sobra}px)`);
  checa(geo.fora.length === 0, `${rot}: barra ou marco fora da linha do tempo (${geo.fora})`);
  checa(geo.caixaOk, `${rot}: o Gantt passa da caixa de dados`);
  if (cel) checa(geo.scW[1] > geo.scW[0], `${rot}: no celular o Gantt devia rolar de lado dentro da própria caixa (${geo.scW})`);
  const esc0 = await escondido(pag);
  checa(!esc0.length, `${rot}: elemento cortado no Gantt: ${esc0.join("; ")}`);
  for (const tema of ["dark", "light"]) {
    await pag.evaluate((t) => applyTheme(t, true), tema);
    await pag.waitForTimeout(300);
    await pag.screenshot({ path: join(PRINTS, `gp-gantt-${tema === "dark" ? "escuro" : "claro"}-${largura}.png`) });
    await pag.evaluate(() => document.querySelector(".gp-gantt").scrollIntoView({ block: "start" }));
    await pag.waitForTimeout(250);
    await pag.screenshot({ path: join(PRINTS, `gp-gantt-barras-${tema === "dark" ? "escuro" : "claro"}-${largura}.png`) });
    await pag.evaluate(() => { const r = document.querySelector("[data-gp-rol]"); r.scrollTop = 0; window.scrollTo(0, 0); });
  }

  // clicar num indicador filtra; clicar de novo tira o filtro
  await pag.evaluate(() => document.querySelector(".gp-kpi-cob .gp-stat").click());
  await pag.waitForTimeout(500);
  const f1 = await pag.evaluate(() => ({ cob: GP.cob, linhas: document.querySelectorAll(".gp-gt-l").length, on: !!document.querySelector(".gp-kpi-cob .gp-stat.on") }));
  checa(f1.cob === "hoje" && f1.on && f1.linhas >= 1 && f1.linhas < m.linhas, `${rot}: clicar em Cobrar hoje não filtrou o Gantt (${JSON.stringify(f1)} de ${m.linhas})`);
  await pag.evaluate(() => document.querySelector(".gp-kpi-cob .gp-stat").click());
  await pag.waitForTimeout(400);
  checa((await pag.evaluate(() => GP.cob)) === "", `${rot}: o segundo clique devia tirar o filtro`);
  await pag.evaluate(() => document.querySelectorAll(".gp-kpi-cob .gp-stat")[3].click());
  await pag.waitForTimeout(500);
  const f2 = await pag.evaluate(() => ({ view: GP.view, tst: GP.tst, tq: GP.tq }));
  checa(f2.view === "tarefas" && f2.tst === "feitas" && f2.tq === "cliente", `${rot}: Cumprimento do cliente devia abrir as concluídas do cliente (${JSON.stringify(f2)})`);
  await pag.evaluate(() => { GP.tq = ""; GP.tst = "abertas"; gpSet("view", "tarefas"); });
  await pag.waitForTimeout(500);
  const kt = await pag.evaluate(() => document.querySelectorAll("[data-gp-rol] .gp-kpi-cob .gp-stat").length);
  checa(kt === 6, `${rot}: a visão Tarefas devia mostrar os mesmos 6 indicadores (${kt})`);

  // #451: na Tarefas o bloco "Cobrança e cumprimento" abre e fecha pelo cabeçalho e a escolha fica no aparelho; o padrão é aberto
  const cobLe = () => { const d = document.querySelector("[data-gp-rol] [data-gp-cob]"); if (!d) return null; const st = d.querySelector(".gp-stat"), res = d.querySelector(".gp-cob-res"), prox = d.nextElementSibling;
    return { aberto: d.open, cards: !!st && st.checkVisibility(), resumo: !!res && res.getBoundingClientRect().height > 0, txt: res ? res.textContent.replace(/\s+/g, " ").trim() : "", alt: Math.round(d.getBoundingClientRect().height), prox: prox ? Math.round(prox.getBoundingClientRect().top) : 0, salvo: localStorage.getItem("flow_gp_cob"), ttl: d.querySelector("summary").textContent, lat: document.documentElement.scrollWidth > document.documentElement.clientWidth, ind: (() => { const i = gpIndicadores(gpFiltrar(gpCarteira()).map(gpGrupoDe), hojeISO()); return [i.cobrarHoje, i.pauta, i.bloqueios]; })() }; };
  const c0 = await pag.evaluate(cobLe);
  checa(c0 && c0.aberto && c0.cards && !c0.resumo && c0.salvo === null, `${rot}: o bloco devia começar aberto para quem nunca fechou (${JSON.stringify(c0)})`);
  checa(c0 && /Cobrança e cumprimento/i.test(c0.ttl), `${rot}: cabeçalho do bloco sem o título`);
  await pag.click("[data-gp-rol] [data-gp-cob] > summary");
  await pag.waitForTimeout(400);
  const c1 = await pag.evaluate(cobLe);
  checa(c1 && !c1.aberto && !c1.cards && c1.resumo && c1.salvo === "0", `${rot}: clicar no cabeçalho não recolheu o bloco (${JSON.stringify(c1)})`);
  checa(c1 && c1.alt < c0.alt - 40 && c1.prox < c0.prox - 40, `${rot}: recolhido, a lista de demandas não subiu (bloco ${c0.alt} → ${c1.alt}, lista ${c0.prox} → ${c1.prox})`);
  checa(c1 && c1.txt.replace(/\s+/g, "") === `${c1.ind[0]}paracobrarhoje${c1.ind[1]}napauta${c1.ind[2]}${c1.ind[2] === 1 ? "bloqueio" : "bloqueios"}`, `${rot}: resumo do bloco recolhido não bate com os indicadores ("${c1.txt}" × ${JSON.stringify(c1.ind)})`);
  checa(c1 && !c1.lat, `${rot}: rolagem lateral com o bloco recolhido`);
  await pag.screenshot({ path: join(PRINTS, `gp-tarefas-recolhido-${largura}.png`) });
  await pag.evaluate(() => renderGestao()); await pag.waitForTimeout(400);
  const c2 = await pag.evaluate(cobLe);
  checa(c2 && !c2.aberto && c2.salvo === "0", `${rot}: ao redesenhar, o bloco recolhido voltou aberto (${JSON.stringify(c2)})`);
  await pag.evaluate(() => { gpSet("view", "gantt"); }); await pag.waitForTimeout(400);
  const cg = await pag.evaluate(() => ({ det: !!document.querySelector("[data-gp-rol] [data-gp-cob]"), n: [...document.querySelectorAll("[data-gp-rol] .gp-kpi-cob .gp-stat")].filter((b) => b.checkVisibility()).length }));
  checa(!cg.det && cg.n === 6, `${rot}: no Gantt os indicadores continuam sempre abertos (${JSON.stringify(cg)})`);
  await pag.evaluate(() => { gpSet("view", "tarefas"); }); await pag.waitForTimeout(400);
  await pag.focus("[data-gp-rol] [data-gp-cob] > summary"); await pag.keyboard.press("Enter");
  await pag.waitForTimeout(400);
  const c3 = await pag.evaluate(cobLe);
  checa(c3 && c3.aberto && c3.cards && c3.salvo === "1", `${rot}: Enter no cabeçalho não reabriu o bloco (${JSON.stringify(c3)})`);
  await pag.screenshot({ path: join(PRINTS, `gp-tarefas-aberto-${largura}.png`) });

  // concluir grava a data de conclusão (demanda e subtarefa)
  const conc = await pag.evaluate(async () => {
    const o = ADMIN_ORGS.find((x) => gpTarefasOp(x).some((t) => !t.feito && t.subs && t.subs.length >= 2));
    const t = gpTarefasOp(o).find((x) => !x.feito && x.subs && x.subs.length >= 2);
    await gpSubToggle(o.id, t.id, t.subs[0].id);
    const sub = t.subs[0].feitoEm;
    await gpOpToggle(o.id, t.id);
    return { sub, dem: t.feitoEm, feito: t.feito };
  });
  checa(conc.sub === HOJE && conc.dem === HOJE && conc.feito, `${rot}: concluir devia gravar a data de conclusão (${JSON.stringify(conc)})`);
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close();
srv.close();
if (falhas.length) { console.error("gp-gantt: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`gp-gantt: ok (prints em ${PRINTS})`);
