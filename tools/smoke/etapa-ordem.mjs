// Teste da numeração das etapas e da ordenação da Lista (#581), na Gestão de projetos do Painel Lidera fictício (?painel=gestao), em 1280 e 390 px:
//  - Número da etapa (0 Onboarding, 1 a 6, 7 Concluído; Sem plano sem número), o mesmo na Lista, no Kanban e no filtro de etapas; etapa com
//    nome próprio recebe o número da posição no plano.
//  - Computador: cada título da Lista ordena no primeiro clique e inverte no segundo, com aria-sort e o seletor "Ordem" acompanhando;
//    a ordem vale para a carteira toda (26+ clientes, 2 páginas) e quem não tem o valor fica no fim nos dois sentidos.
//  - Celular: "Etapa do projeto" no seletor ordena os cartões.
//  - Nenhum plano muda, sem rolagem lateral, sem erro de JavaScript e sem chamada ao banco.
// Prints em prints/etapa-ordem-*.png.
//
//   python3 ../preview_build.py && node etapa-ordem.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio } from "./_relogio.mjs";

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
  const cel = largura < 600, rot = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, hasTouch: cel });
  await fixarRelogio(ctx);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?painel=gestao", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício (6 clientes), na Gestão
  await pag.waitForTimeout(2800);
  const sobra = () => pag.evaluate(() => { const s = document.getElementById("adminScreen"); return Math.max(s.scrollWidth - s.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth); });
  const semAvisos = () => pag.evaluate(() => { const t = document.getElementById("toastRoot"); if (t) t.style.display = "none"; });
  await pag.evaluate(() => { GP = Object.assign({}, GP_DEF, { ord: "etapa" }); gpPersist(); renderGestao(); });
  await pag.waitForTimeout(400);
  await semAvisos();
  const demo = await pag.evaluate(() => gpOrdenar(gpCarteira()).map((i) => [i.etapaN, i.etapa]));   // o link de teste não abre vazio
  checa(JSON.stringify(demo) === JSON.stringify([[0, "Onboarding"], [2, "Etapa 2"], [3, "Cardápio e preço"], [4, "Etapa 4"], [5, "Etapa 5"], [null, "Sem plano"]]), `${rot}: etapas dos clientes fictícios (${JSON.stringify(demo)})`);
  checa(await sobra() <= 1, `${rot}: rolagem lateral na Lista (${await sobra()} px)`);
  if (cel) await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; document.getElementById("gp_res").scrollIntoView({ block: "start" }); const s = document.getElementById("adminScreen"); s.scrollTop -= 130; });
  await pag.waitForTimeout(200);
  await pag.screenshot({ path: join(PRINTS, `etapa-ordem-${largura}.png`) });

  // carteira maior, só na memória: todas as etapas, um nome próprio, um Concluído, um Sem plano e 24 a mais (2 páginas)
  await pag.evaluate(() => {
    const tar = (fase, k, feito, prazo) => ({ id: fase + k, titulo: "Tarefa " + k, fase, feito, prazo: prazo || "" });
    const plano = (fases, atual, prazo) => ({ criadoEm: hojeISO(), _obV2: true, tarefas: fases.flatMap((f, n) => [0, 1].map((k) => tar(f, k, n < atual, prazo))) });
    const nova = (id, nome, proj) => ({ id, nome, status: "ativo", dados: proj ? { _projeto: proj } : {} });
    const E = ["Onboarding", "Etapa 1", "Etapa 2", "Etapa 3", "Etapa 4", "Etapa 5", "Etapa 6"];
    ADMIN_ORGS.push(nova("t-prop", "Teste Nome Próprio", plano(["Onboarding", "Diagnóstico", "Cardápio novo", "Expansão"], 2)));
    ADMIN_ORGS.push(nova("t-conc", "Teste Concluído", plano(E, 9)));
    ADMIN_ORGS.push(nova("t-sem", "Teste Sem Plano", null));
    ADMIN_ORGS.push(nova("t-agu", "Teste Aguardando", plano(["Onboarding"], 1)));
    for (let k = 0; k < 24; k++) ADMIN_ORGS.push(nova("t-" + k, "Teste " + String(k).padStart(2, "0"), plano(E, k % 7, k % 3 ? diasSoma(hojeISO(), k) : "")));
    window._antes = JSON.stringify(ADMIN_ORGS.map((o) => (o.dados || {})._projeto || null));
    renderGestao();
  });
  await pag.waitForTimeout(400);
  await semAvisos();
  const n = await pag.evaluate(() => Object.fromEntries(gpCarteira().map((i) => [i.o.nome, [i.etapaN, i.etapa]])));
  checa(n["Teste Nome Próprio"][0] === 2 && n["Teste Nome Próprio"][1] === "Cardápio novo", `${rot}: nome próprio com o número da posição (${n["Teste Nome Próprio"]})`);
  checa(n["Teste Concluído"][0] === 7, `${rot}: Concluído é o 7 (${n["Teste Concluído"]})`);
  checa(n["Teste Sem Plano"][0] === null, `${rot}: Sem plano sem número (${n["Teste Sem Plano"]})`);
  checa(n["Teste Aguardando"][0] === 0, `${rot}: aguardando o plano ainda é o 0 (${n["Teste Aguardando"]})`);
  for (let k = 0; k < 7; k++) checa(n["Teste 0" + k][0] === k, `${rot}: etapa ${k} com o número ${k} (${n["Teste 0" + k]})`);

  const nomesTela = () => pag.evaluate(() => [...document.querySelectorAll("#gp_res table.gp-tbl tbody tr .nm, #gp_res .gp-card .nm")].map((e) => e.textContent.trim()));
  const tudo = async () => { let r = [...await nomesTela()]; while (await pag.evaluate(() => { const b = document.querySelector("#gp_res [data-gp-pag-prox]"); if (!b || b.disabled) return false; b.click(); return true; })) { await pag.waitForTimeout(80); r = r.concat(await nomesTela()); } return r; };
  // valor de cada coluna calculado aqui, sem usar a ordenação da tela
  const valores = await pag.evaluate(() => Object.fromEntries(gpCarteira().map((i) => [i.o.nome, { nome: i.o.nome, critico: i.nivel,
    desvio: i.res.naoConf || i.res.desvio == null ? null : i.res.desvio, etapa: i.etapaN, prazo: (i.prox && i.prox.prazo) || null, reuniao: i.diasSem == null ? 9999 : i.diasSem }])));
  const total = Object.keys(valores).length;
  checa(total > 25, `${rot}: carteira de teste com mais de uma página (${total})`);
  const confere = (nomes, k, sentido, onde) => {
    checa(nomes.length === total && new Set(nomes).size === total, `${rot}: ${onde}: ${nomes.length} de ${total} clientes`);
    const vs = nomes.map((x) => valores[x][k]); const p = vs.findIndex((v) => v === null); const com = p < 0 ? vs : vs.slice(0, p);
    checa(p < 0 || vs.slice(p).every((v) => v === null), `${rot}: ${onde}: quem não tem o valor fica no fim (${vs.join(",")})`);
    const cmp = (a, b) => (typeof a === "string" ? a.localeCompare(b, "pt", { sensitivity: "base" }) : a - b);
    checa(com.every((v, x) => !x || sentido * cmp(com[x - 1], v) <= 0), `${rot}: ${onde}: fora de ordem (${com.join(",")})`);
  };

  if (!cel) {
    await pag.evaluate(() => { GP.ord = "parado"; GP.oinv = false; renderGestao(); });
    for (const [k, sentido] of [["nome", 1], ["critico", -1], ["desvio", -1], ["etapa", 1], ["prazo", 1], ["reuniao", -1]]) {
      for (const vez of [1, 2]) {
        await pag.click(`#gp_res [data-gp-ord="${k}"]`);
        await pag.waitForTimeout(150);
        const s = vez === 1 ? sentido : -sentido;
        const e = await pag.evaluate((c) => ({ aria: document.querySelector(`#gp_res [data-gp-ord="${c}"]`).closest("th").getAttribute("aria-sort"), marcados: document.querySelectorAll('#gp_res th[aria-sort="ascending"],#gp_res th[aria-sort="descending"]').length,
          sel: document.querySelector('#gp_lay select[title="Ordem da lista"]').value, rot: document.querySelector('#gp_lay select[title="Ordem da lista"]').selectedOptions[0].textContent, pag: GP_PAG, foco: (document.activeElement || {}).dataset?.gpOrd }), k);
        checa(e.aria === (s > 0 ? "ascending" : "descending") && e.marcados === 1, `${rot}: ${k}, clique ${vez}: aria-sort ${e.aria} (${e.marcados} marcados)`);
        checa(e.sel === k && /invertida/.test(e.rot) === (vez === 2), `${rot}: ${k}, clique ${vez}: seletor "${e.rot}"`);
        checa(e.pag === 0 && e.foco === k, `${rot}: ${k}, clique ${vez}: volta à página 1 e mantém o foco (${e.pag}, ${e.foco})`);
        confere(await tudo(), k, s, `título ${k}, clique ${vez}`);
      }
    }
    await pag.selectOption('#gp_lay select[title="Ordem da lista"]', "etapa");
    checa(await pag.evaluate(() => GP.ord === "etapa" && !GP.oinv), `${rot}: escolher no seletor volta ao sentido normal`);
  } else {
    await pag.evaluate(() => { GP.ord = "nome"; GP.oinv = false; renderGestao(); });
    await pag.selectOption('#gp_lay select[title="Ordem da lista"]', "etapa");
    await pag.waitForTimeout(200);
    confere(await tudo(), "etapa", 1, "seletor Etapa no celular");
  }
  checa(await sobra() <= 1, `${rot}: rolagem lateral com a carteira grande (${await sobra()} px)`);

  // o mesmo número na Lista, no Kanban e no filtro
  const lista = await pag.evaluate(() => { GP.pp = 100; GP_PAG = 0; renderGestao(); return [...document.querySelectorAll("#gp_res table.gp-tbl tbody tr, #gp_res .gp-card")].map((l) => [l.querySelector(".nm").textContent.trim(), (l.querySelector("[data-gp-et-n]") || {}).dataset?.gpEtN ?? null]); });
  lista.forEach(([nome, v]) => checa(v === (valores[nome].etapa === null ? null : String(valores[nome].etapa)), `${rot}: número na Lista de ${nome} (${v})`));
  const filtro = await pag.evaluate(() => { const vis = gpEtapasDe(gpCarteira()); return vis.map((x) => [x.e, x.ns]); });
  checa(filtro[0][0] === "Onboarding" && filtro[filtro.length - 1][0] === "Sem plano" && filtro[filtro.length - 1][1] === "" && filtro[filtro.length - 2][0] === "Concluído", `${rot}: etapas do filtro em ordem (${JSON.stringify(filtro)})`);
  await pag.evaluate(() => document.querySelector("#gpf_etapa .msel-btn").click());
  await pag.waitForTimeout(300);
  const aberto = await pag.evaluate(() => [...document.querySelectorAll(".msel-it")].map((e) => e.textContent.trim()).join("\n"));
  checa(/0 · Onboarding/.test(aberto) && /2 · Cardápio novo/.test(aberto) && /7 · Concluído/.test(aberto), `${rot}: opções do filtro com o número`);
  await pag.keyboard.press("Escape");
  await pag.evaluate(() => { GP.view = "kanban"; renderGestao(); });
  await pag.waitForTimeout(300);
  const kb = await pag.evaluate(() => [...document.querySelectorAll("#gp_res .gp-kb-col .hd > div")].map((d) => [(d.querySelector("[data-gp-et-n]") || {}).dataset?.gpEtN ?? "", [...d.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join("").trim()]));
  checa(JSON.stringify(kb.map(([a, b]) => [b, a])) === JSON.stringify(filtro), `${rot}: colunas do Kanban iguais ao filtro (${JSON.stringify(kb)})`);
  if (!cel) await pag.screenshot({ path: join(PRINTS, "etapa-ordem-kanban.png") });

  checa(await pag.evaluate(() => window._antes === JSON.stringify(ADMIN_ORGS.map((o) => (o.dados || {})._projeto || null))), `${rot}: algum plano mudou`);
  checa(!erros.length, `${rot}: erros de JavaScript: ${erros.slice(0, 3).join(" / ")}`);
  checa(!banco.length, `${rot}: chamou o banco (${banco[0]})`);
  await ctx.close();
}

for (const largura of [1280, 390]) await rodar(largura);
await nav.close();
srv.close();
if (falhas.length) { console.error("etapa-ordem: FALHOU\n - " + falhas.slice(0, 25).join("\n - ")); process.exit(1); }
console.log("etapa-ordem: ok");
