// Teste do Início do Painel Lidera (hub, 03/12/2026): depois do login de admin/consultor, a primeira tela é o Início,
// com cards amplos (Gestão de projetos, Clientes, Educação, Uso e Configurações) sobre o fundo orbital.
// Em 1280, 1024 e 390 px, claro e escuro: os 5 cards à vista e sem corte, sem rolagem lateral, nada em serifa; cada card
// leva à área certa (Educação abre a Formação) e a marca "Flow" na barra volta ao hub; Configurações do painel troca claro/escuro.
// Topo do Início em 3 colunas: saudação | semana ISO em destaque numa rosca (semanas do ano já percorridas) | calendário navegável.
// Barra canônica: a MESMA barra (Voltar · marca, que leva ao Início · Gestão, Clientes, Educação, Uso, Configurações · Sair), na mesma
// posição e altura, em todas as telas do painel (inclusive Formação e Consultores), com a tela atual marcada; o Voltar
// fica inativo só no Início sem histórico, fecha o cliente aberto e refaz o caminho. Prints em prints/hub-*.png.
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
  await ctx.addInitScript((m) => { try { if (m) localStorage.setItem("flow_theme_painel", m); } catch (e) {} }, modo);   // tema do painel (padrão: escuro)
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
    return { hub: !!(scr && scr.classList.contains("hub-on") && document.querySelector("[data-hub]")), cards, serifa,
      cabEscondido: !document.querySelector("#adminScreen [data-adm-cab]"), abasEscondidas: getComputedStyle(document.getElementById("admin_modo")).display === "none",
      lista: getComputedStyle(document.getElementById("admin_side")).display, sobra: scr.scrollWidth - scr.clientWidth, h1: (document.querySelector(".hub-h") || {}).textContent || "",
      escuro: document.body.classList.contains("dark"), fundo: getComputedStyle(scr, "::after").borderTopWidth };
  }, CARDS);
  checa(h.hub, `${rot}: o painel não abriu no Início (hub)`);
  h.cards.forEach((c) => checa(c.ok && c.vis && c.dentro && !c.corte, `${rot}: card ${c.id} faltando, fora da tela ou cortado (${JSON.stringify(c)})`));
  if (largura >= 1024) h.cards.forEach((c) => checa(!c.ok || c.alto >= 170, `${rot}: card ${c.id} baixo demais para "amplo" (${c.alto}px)`));
  checa(h.serifa === 0, `${rot}: ${h.serifa} elemento(s) em serifa no painel`);
  checa(h.cabEscondido && h.abasEscondidas && h.lista === "none", `${rot}: cabeçalho de página, submenu ou lista à vista no Início (${JSON.stringify({ c: h.cabEscondido, a: h.abasEscondidas, l: h.lista })})`);
  checa(h.sobra <= 1, `${rot}: o Início rola na horizontal (${h.sobra}px)`);
  checa(/^(Bom dia|Boa tarde|Boa noite), Sócio$/.test(h.h1.trim()), `${rot}: saudação sem o primeiro nome "${h.h1}"`);
  // 3 colunas: saudação | semana ISO numa rosca (o arco é o que já passou do ano, em semanas) | calendário a partir do domingo, navegável
  const cal = await pag.evaluate(() => { const c = document.querySelector("[data-hub-cal]"), t = document.querySelector("[data-hub-tempo]"); if (!c || !t) return null;
    const rc = c.getBoundingClientRect(), rt = t.getBoundingClientRect(), h = document.querySelector(".hub-h").getBoundingClientRect();
    return { sem: +t.querySelector("[data-hub-semana]").dataset.hubSemana, dsem: [...c.querySelectorAll(".hc-dsem")].map((x) => x.textContent).join(""), hoje: +(c.querySelector('[aria-current="date"]') || {}).textContent,
      vazios: c.querySelectorAll(".hc-d.fora").length, prog: +t.querySelector("[data-hub-prog]").dataset.hubProg, num: t.querySelector(".ht-meio b").textContent, falta: /para acabar/.test(t.textContent), dentro: rc.right <= innerWidth + 0.5 && rt.left >= -0.5,
      colunas: rt.left > h.right - 2 && rc.left > rt.right - 2 && Math.abs(rt.top - rc.top) < 2, mes: c.querySelector("[data-hub-cal-mes]").dataset.hubCalMes }; });
  const agora = new Date(); const tU = new Date(Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate())); tU.setUTCDate(tU.getUTCDate() + 4 - (tU.getUTCDay() || 7));
  const semIso = Math.ceil(((tU - Date.UTC(tU.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  const semTot = await pag.evaluate((a) => isoSemana(new Date(a, 11, 28)), agora.getFullYear());
  checa(cal && cal.sem === semIso && cal.dsem === "DSTQQSS" && cal.hoje === agora.getDate() && cal.vazios === new Date(agora.getFullYear(), agora.getMonth(), 1).getDay() && Math.abs(cal.prog - semIso / semTot * 100) < 0.2 && cal.num === String(semIso) && !cal.falta && cal.dentro,
    `${rot}: semana, rosca ou calendário (${JSON.stringify(cal)}; semana ISO ${semIso} de ${semTot})`);
  if (largura > 900) checa(cal && cal.colunas, `${rot}: saudação, rosca e calendário fora das 3 colunas`);
  if (largura > 900) { const alto = await pag.evaluate(() => Math.round(document.querySelector(".hub-top").getBoundingClientRect().height)); checa(alto <= 230, `${rot}: topo do Início alto demais (${alto}px)`); }
  // navegar no calendário: › vai ao mês seguinte, "Hoje" volta
  await pag.click("[data-hub-cal-prox]"); await pag.waitForTimeout(150);
  const prox = new Date(agora.getFullYear(), agora.getMonth() + 1, 1);
  const mesProx = await pag.evaluate(() => ({ m: document.querySelector("[data-hub-cal-mes]").dataset.hubCalMes, hoje: !!document.querySelector("[data-hub-cal] [aria-current]"), btn: !!document.querySelector("[data-hub-cal-hoje]") }));
  checa(mesProx.m === `${prox.getFullYear()}-${prox.getMonth() + 1}` && !mesProx.hoje && mesProx.btn, `${rot}: › do calendário (${JSON.stringify(mesProx)})`);
  // a seta não recria o cartão (sem repetir o fade de entrada)
  checa(await pag.evaluate(() => { const c = document.querySelector("[data-hub-cal]"); c.__marca = 1; document.querySelector("[data-hub-cal-prox]").click(); return document.querySelector("[data-hub-cal]").__marca === 1; }), `${rot}: a seta recriou o cartão do calendário (fade)`);
  await pag.click("[data-hub-cal-hoje]"); await pag.waitForTimeout(150);
  // seletores de mês e ano
  await pag.selectOption("[data-hub-cal-selano]", String(agora.getFullYear() - 1)); await pag.waitForTimeout(100);
  await pag.selectOption("[data-hub-cal-selmes]", "1"); await pag.waitForTimeout(100);
  checa(await pag.evaluate(() => document.querySelector("[data-hub-cal-mes]").dataset.hubCalMes) === `${agora.getFullYear() - 1}-2`, `${rot}: seletores de ano/mês não levaram a fevereiro do ano passado`);
  await pag.click("[data-hub-cal-hoje]"); await pag.waitForTimeout(150);
  checa(await pag.evaluate(() => document.querySelector("[data-hub-cal-mes]").dataset.hubCalMes) === cal?.mes, `${rot}: "Hoje" não voltou ao mês atual`);
  // claro/escuro na própria barra
  const tAntes = await pag.evaluate(() => document.body.classList.contains("dark"));
  await pag.click("#adminScreen [data-adm-tema]"); await pag.waitForTimeout(250);
  checa(await pag.evaluate(() => document.body.classList.contains("dark")) !== tAntes, `${rot}: botão claro/escuro da barra não trocou o tema`);
  await pag.click("#adminScreen [data-adm-tema]"); await pag.waitForTimeout(250);
  checa(h.escuro === (modo === "dark"), `${rot}: tema ${h.escuro ? "escuro" : "claro"} (esperado ${modo})`);
  checa(h.fundo === "1px", `${rot}: sem o anel orbital no fundo (${h.fundo})`);
  await pag.screenshot({ path: join(PRINTS, `hub-${largura}-${modo}.png`), fullPage: false });

  // barra canônica: retrato da barra numa tela (itens, tela marcada, posição, Voltar)
  const barra = (sel) => pag.evaluate((sel) => { const scr = document.querySelector(sel); const t = scr && scr.querySelector("[data-adm-top]"); if (!t) return null; const r = t.getBoundingClientRect(); const v = t.querySelector("[data-adm-voltar]");
    const nv = t.querySelector(".adm-nav"), rn = nv.getBoundingClientRect();
    return { itens: [...t.querySelectorAll("[data-adm-nav]")].map((b) => b.dataset.admNav).join(","), atual: (t.querySelector('.adm-nav [aria-current="page"]') || {}).dataset?.admNav || "", marcaInicio: t.querySelector("[data-adm-inicio]")?.getAttribute("aria-current") === "page", top: Math.round(r.top), alto: Math.round(r.height),
      voltar: !!v && !v.disabled, sair: !!t.querySelector("[data-adm-sair]") && !!t.querySelector("[data-adm-tema]"), sobra: scr.scrollWidth - scr.clientWidth, navDentro: rn.right <= innerWidth + 1 && rn.left >= -1 && (innerWidth <= 900 || nv.scrollWidth <= nv.clientWidth + 1) }; }, sel);   // no computador a navegação inteira cabe (sem "Co…")
  const b0 = await barra("#adminScreen");
  checa(b0 && b0.itens === "gestao,clientes,educacao,uso,config" && b0.atual === "" && b0.marcaInicio && !b0.voltar && b0.sair && b0.top === 0 && b0.navDentro, `${rot}: barra no Início (${JSON.stringify(b0)})`);
  const igual = (b, nome, atual) => checa(b && b0 && b.itens === b0.itens && b.atual === atual && b.top === b0.top && b.alto === b0.alto && b.sair && b.navDentro && b.sobra <= 1, `${rot}: barra diferente em ${nome} (${JSON.stringify(b)} × ${JSON.stringify(b0)})`);

  // cada card leva à área certa, com a mesma barra; "Início" na barra volta
  for (const [id, esperado] of [["gestao", "gestao"], ["clientes", "clientes"], ["uso", "uso"], ["config", "config"]]) {
    await pag.click(`[data-hub-card="${id}"]`); await pag.waitForTimeout(500);
    const st = await pag.evaluate(() => ({ modo: adminModo, hub: document.getElementById("adminScreen").classList.contains("hub-on"), cab: !!document.querySelector("#adminScreen [data-adm-cab] .adm-h1") }));
    checa(st.modo === esperado && !st.hub && st.cab, `${rot}: card ${id} (${JSON.stringify(st)})`);
    const b = await barra("#adminScreen"); igual(b, id, esperado); checa(b && b.voltar, `${rot}: Voltar inativo em ${id}`);
    if (id === "gestao") await pag.screenshot({ path: join(PRINTS, `hub-barra-gestao-${largura}-${modo}.png`) });
    if (id === "config") {
      const cf = await pag.evaluate(() => ({ ok: !!document.querySelector("[data-adm-config]"), n: document.querySelectorAll(".adm-cfg-it").length, sobra: document.getElementById("adminScreen").scrollWidth - document.getElementById("adminScreen").clientWidth }));
      checa(cf.ok && cf.n >= 4 && cf.sobra <= 1, `${rot}: Configurações do painel (${JSON.stringify(cf)})`);
      await pag.screenshot({ path: join(PRINTS, `hub-config-${largura}-${modo}.png`) });
      const antes = await pag.evaluate(() => document.body.classList.contains("dark"));
      await pag.locator(".adm-cfg-it", { hasText: "Aparência do painel" }).locator("button").click(); await pag.waitForTimeout(250);
      checa(await pag.evaluate(() => document.body.classList.contains("dark")) !== antes, `${rot}: Aparência não trocou claro/escuro`);
      await pag.locator(".adm-cfg-it", { hasText: "Aparência do painel" }).locator("button").click(); await pag.waitForTimeout(250);
    }
    await pag.click('#adminScreen [data-adm-inicio]'); await pag.waitForTimeout(400);
    checa(await pag.evaluate(() => adminModo === "inicio" && document.getElementById("adminScreen").classList.contains("hub-on")), `${rot}: "Início" da barra não voltou ao hub depois de ${id}`);
  }
  // Voltar refaz o caminho: Início → Uso → Configurações → Consultores ‹ Configurações ‹ Uso ‹ Início
  await pag.click('#adminScreen [data-adm-nav="uso"]'); await pag.waitForTimeout(400);
  await pag.click('#adminScreen [data-adm-nav="config"]'); await pag.waitForTimeout(400);
  await pag.locator(".adm-cfg-it", { hasText: "Consultores" }).locator("button").click(); await pag.waitForTimeout(600);
  igual(await barra("#consScreen"), "Consultores", "config");
  checa(await pag.evaluate(() => /Consultores/.test((document.querySelector("#consScreen [data-adm-cab] .adm-h1") || {}).textContent || "")), `${rot}: Consultores sem o cabeçalho de página`);
  const passo = async (esperado, msg) => { await pag.click("[data-adm-voltar]:visible"); await pag.waitForTimeout(600); checa(await pag.evaluate(() => admTelaAtual()) === esperado, `${rot}: Voltar ${msg} (${await pag.evaluate(() => admTelaAtual())})`); };
  await passo("config", "de Consultores não foi a Configurações"); await passo("uso", "de Configurações não foi a Uso"); await passo("inicio", "de Uso não foi ao Início");
  // Voltar com cliente aberto fecha o cliente e fica em Clientes
  await pag.click('#adminScreen [data-adm-nav="clientes"]'); await pag.waitForTimeout(400);
  await pag.locator("#cli_res [data-cli-id]").first().click(); await pag.waitForTimeout(500);
  checa(await pag.evaluate(() => !!adminSel), `${rot}: não abriu um cliente da lista`);
  await pag.click("#adminScreen [data-adm-voltar]"); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => !adminSel && adminModo === "clientes"), `${rot}: Voltar com cliente aberto não voltou à lista`);
  await pag.click('#adminScreen [data-adm-inicio]'); await pag.waitForTimeout(400);
  // Educação abre a Formação em Gestão (só a Lidera)
  await pag.click('[data-hub-card="educacao"]'); await pag.waitForTimeout(600);
  checa(await pag.evaluate(() => { const f = document.getElementById("formAdminScreen"); return !!f && f.style.display !== "none"; }), `${rot}: Educação não abriu a Formação`);
  igual(await barra("#formAdminScreen"), "Formação", "educacao");
  await pag.screenshot({ path: join(PRINTS, `hub-barra-formacao-${largura}-${modo}.png`) });
  // da Formação, a barra leva a outra área e fecha a Formação
  await pag.click('#formAdminScreen [data-adm-inicio]'); await pag.waitForTimeout(700);
  checa(await pag.evaluate(() => admTelaAtual() === "inicio" && document.getElementById("formAdminScreen").style.display === "none" && document.getElementById("adminScreen").style.display !== "none"), `${rot}: da Formação, Início da barra não voltou ao hub`);
  // teclado: Enter num card
  await pag.focus('[data-hub-card="clientes"]'); await pag.keyboard.press("Enter"); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => adminModo === "clientes"), `${rot}: Enter no card Clientes`);

  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${rot}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const largura of [1280, 1024, 390]) for (const modo of ["light", "dark"]) await rodar(largura, modo);
// sem escolha salva, o painel nasce escuro; o app do restaurante continua no tema dele
{ const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } }); const pag = await ctx.newPage();
  await pag.goto(BASE + "/?painel=inicio", { waitUntil: "load" }); await pag.waitForTimeout(2600);   // demo: mock + Painel Lidera fictício
  const t = await pag.evaluate(() => ({ escuro: document.body.classList.contains("dark"), app: localStorage.getItem("flow_theme"), painel: localStorage.getItem("flow_theme_painel") }));
  checa(t.escuro && t.app !== "dark" && t.painel === null, `painel sem escolha: deveria nascer escuro sem mexer no tema do app (${JSON.stringify(t)})`);
  await pag.click('[data-adm-nav="clientes"]'); await pag.waitForTimeout(400);
  await pag.locator("#cli_res [data-cli-id]").first().click(); await pag.waitForTimeout(400);
  await pag.locator("#admin_main button", { hasText: "Abrir app" }).first().click(); await pag.waitForTimeout(800);
  checa(await pag.evaluate(() => !document.body.classList.contains("dark")), "ao abrir o app do cliente pelo painel, o tema escuro do painel vazou para o app");
  await ctx.close(); }
// larguras entre os pontos fixos (o "Co…" de 03/12 apareceu em ~1180 px): a navegação cabe inteira
for (const largura of [1440, 1180, 960]) await rodar(largura, "light");
await nav.close();
srv.close();
if (falhas.length) { console.error("hub-lidera: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`hub-lidera: ok (prints em ${PRINTS})`);
