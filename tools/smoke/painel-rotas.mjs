// Teste dos endereços do Painel Lidera (#417), no demo ?painel=gestao&clientes=40 (carteira fictícia, sem banco), em 1280 e 390 px:
//  - cada tela do painel tem endereço (#/painel, #/painel/gestao/<visão>, #/painel/clientes[/<id>[/<aba>]], uso, configuracoes, educacao);
//  - F5 reabre a mesma tela e a mesma visão/aba; link colado (abrir direto no endereço) abre a tela certa;
//  - voltar e avançar do navegador, e o Voltar da barra do painel, andam pelas telas já vistas;
//  - id inexistente ou endereço desconhecido cai no Início do painel, sem erro de JavaScript;
//  - sem rolagem lateral e sem erro de JS; prints de 390 px em prints/painel-rotas-*.png.
//
//   python3 ../preview_build.py && node painel-rotas.mjs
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
const ID1 = "00000000-0000-4000-8000-000000000001";

async function rodar(largura) {
  const cel = largura < 600, rot = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  const hash = () => pag.evaluate(() => location.hash);
  const est = () => pag.evaluate(() => ({ modo: adminModo, sel: adminSel, aba: adminProjTab, view: GP.view, painel: !!document.querySelector("#adminScreen") && document.getElementById("adminScreen").style.display === "block" }));
  const espera = (ms = 500) => pag.waitForTimeout(ms);
  const abre = async (url) => { await pag.goto(BASE + url, { waitUntil: "load" }); await espera(2800); };   // demo: mock + Painel Lidera fictício com 40 clientes
  const sobra = () => pag.evaluate(() => { const s = document.getElementById("adminScreen"); return s ? s.scrollWidth - s.clientWidth : 9999; });

  // 1) entra pelo ?painel=gestao (como antes): o endereço passa a mostrar a visão da Gestão
  await abre("/?painel=gestao&clientes=40");
  checa((await hash()) === "#/painel/gestao/lista", `${rot}: ?painel=gestao deveria virar #/painel/gestao/lista (${await hash()})`);
  checa(!/[?&]painel=/.test(await pag.evaluate(() => location.search)), `${rot}: o ?painel= devia sair do endereço`);

  // 2) troca de visão: o endereço acompanha; F5 reabre a mesma visão
  await pag.evaluate(() => gpSet("view", "kanban")); await espera();
  checa((await hash()) === "#/painel/gestao/etapas", `${rot}: visão Etapas (${await hash()})`);
  await pag.reload({ waitUntil: "load" }); await espera(2800);
  let e = await est();
  checa(e.modo === "gestao" && e.view === "kanban" && (await hash()) === "#/painel/gestao/etapas", `${rot}: F5 na Gestão › Etapas (${JSON.stringify(e)} ${await hash()})`);
  checa((await pag.locator("#gp_res .gp-kanban, #gp_res .gp-col, #gp_res [data-gp-rol]").count()) > 0, `${rot}: F5 não redesenhou a visão Etapas`);

  // 3) Clientes › cliente › aba; F5 reabre
  await pag.evaluate(() => admIr("clientes")); await espera();
  checa((await hash()) === "#/painel/clientes", `${rot}: Clientes (${await hash()})`);
  await pag.evaluate((id) => adminSelOrg(id), ID1); await espera();
  checa((await hash()) === `#/painel/clientes/${ID1}/dados`, `${rot}: cliente aberto (${await hash()})`);
  await pag.evaluate(() => { adminProjTab = "cadastro"; renderAdminMain(); }); await espera();
  checa((await hash()) === `#/painel/clientes/${ID1}/cadastro`, `${rot}: aba Cadastro (${await hash()})`);
  await pag.screenshot({ path: join(PRINTS, `painel-rotas-cliente-${largura}.png`) });
  await pag.reload({ waitUntil: "load" }); await espera(2800);
  e = await est();
  checa(e.modo === "clientes" && e.sel === ID1 && e.aba === "cadastro", `${rot}: F5 no cliente/aba (${JSON.stringify(e)})`);
  checa((await sobra()) <= 0, `${rot}: rolagem lateral no cliente`);

  // 4) voltar/avançar do navegador (as telas vistas: gestão/lista, gestão/etapas, clientes, cliente/dados, cliente/cadastro)
  await pag.goBack(); await espera(900);
  e = await est(); checa(e.sel === ID1 && e.aba === "dados" && (await hash()).endsWith("/dados"), `${rot}: voltar → aba Dados (${JSON.stringify(e)} ${await hash()})`);
  await pag.goBack(); await espera(900);
  e = await est(); checa(e.modo === "clientes" && !e.sel && (await hash()) === "#/painel/clientes", `${rot}: voltar → lista de Clientes (${JSON.stringify(e)} ${await hash()})`);
  await pag.goBack(); await espera(900);
  e = await est(); checa(e.modo === "gestao" && e.view === "kanban" && (await hash()) === "#/painel/gestao/etapas", `${rot}: voltar → Gestão › Etapas (${JSON.stringify(e)} ${await hash()})`);
  await pag.goForward(); await espera(900);
  e = await est(); checa(e.modo === "clientes" && !e.sel, `${rot}: avançar → Clientes (${JSON.stringify(e)})`);
  await pag.goForward(); await espera(900);
  e = await est(); checa(e.sel === ID1 && e.aba === "dados", `${rot}: avançar → cliente (${JSON.stringify(e)})`);

  // 5) o Voltar da barra do painel anda pelo mesmo histórico
  await pag.click("[data-adm-voltar]"); await espera(900);
  e = await est(); checa(e.modo === "clientes" && !e.sel && (await hash()) === "#/painel/clientes", `${rot}: Voltar da barra → Clientes (${JSON.stringify(e)} ${await hash()})`);

  // 6) pela barra: Uso, Configurações, Início
  for (const [id, h, modo] of [["uso", "#/painel/uso", "uso"], ["config", "#/painel/configuracoes", "config"], ["inicio", "#/painel", "inicio"]]) {
    await pag.evaluate((i) => admIr(i), id); await espera();
    checa((await hash()) === h && (await est()).modo === modo, `${rot}: ${id} (${await hash()})`);
    await pag.reload({ waitUntil: "load" }); await espera(2800);
    checa((await hash()) === h && (await est()).modo === modo, `${rot}: F5 em ${id} (${await hash()} ${JSON.stringify(await est())})`);
  }
  await pag.screenshot({ path: join(PRINTS, `painel-rotas-inicio-${largura}.png`) });
  await ctx.close();

  // 7) link colado: abre direto na tela do endereço (aba nova, sem passar por ?painel=)
  const direto = [["/#/painel/uso", (s) => s.modo === "uso"], ["/#/painel/configuracoes", (s) => s.modo === "config"], ["/#/painel/educacao", (s) => s.edu], ["/#/painel/configuracoes/consultores", (s) => s.cons],
    ["/#/painel/gestao/tarefas", (s) => s.modo === "gestao" && s.view === "tarefas"], ["/#/painel/gestao/agenda", (s) => s.modo === "gestao" && s.view === "agenda"],
    ["/#/painel/gestao/lista", (s) => s.modo === "gestao" && s.view === "tabela"], ["/#/painel/clientes", (s) => s.modo === "clientes" && !s.sel],
    [`/#/painel/clientes/${ID1}`, (s) => s.sel === ID1], [`/#/painel/clientes/${ID1}/projeto`, (s) => s.sel === ID1 && s.aba === "projeto"],
    ["/#/painel", (s) => s.modo === "inicio" && !s.sel]];
  for (const [url, ok] of direto) {
    const c2 = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 } });
    const p2 = await c2.newPage(); p2.on("pageerror", (x) => erros.push(String(x)));
    await p2.goto(BASE + url, { waitUntil: "load" }); await p2.waitForTimeout(3200);   // demo: mock + Painel Lidera aberto pelo endereço #/painel/…
    const s = await p2.evaluate(() => ({ modo: adminModo, sel: adminSel, aba: adminProjTab, view: GP.view, cons: !!document.getElementById("consScreen") && document.getElementById("consScreen").style.display === "block", edu: !!document.getElementById("formAdminScreen") && document.getElementById("formAdminScreen").style.display === "block", visivel: (document.getElementById("adminScreen") && document.getElementById("adminScreen").style.display === "block") || (!!document.getElementById("formAdminScreen") && document.getElementById("formAdminScreen").style.display === "block") || (!!document.getElementById("consScreen") && document.getElementById("consScreen").style.display === "block") }));
    checa(s.visivel && ok(s), `${rot}: link direto ${url} (${JSON.stringify(s)})`);
    await c2.close();
  }

  // 8) endereço inválido ou cliente inexistente: Início do painel, sem erro
  for (const url of ["/#/painel/clientes/id-que-nao-existe", "/#/painel/qualquer-coisa", "/#/painel/clientes/id-que-nao-existe/projeto"]) {
    const c3 = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 } });
    const p3 = await c3.newPage(); p3.on("pageerror", (x) => erros.push(String(x)));
    await p3.goto(BASE + url, { waitUntil: "load" }); await p3.waitForTimeout(3200);   // demo: mock + Painel Lidera aberto pelo endereço #/painel/…
    const s = await p3.evaluate(() => ({ modo: adminModo, sel: adminSel, h: location.hash }));
    checa(s.modo === "inicio" && !s.sel && s.h === "#/painel", `${rot}: ${url} deveria cair no Início (${JSON.stringify(s)})`);
    await c3.close();
  }
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
}

for (const l of [1280, 390]) await rodar(l);
await nav.close();
srv.close();
if (falhas.length) { console.error("painel-rotas: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`painel-rotas: ok (prints em ${PRINTS})`);
