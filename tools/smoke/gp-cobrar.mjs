// Gestão de projetos → Tarefas: cobrar hoje, na pauta e bloqueios (#432, PR 1), no Painel Lidera fictício (?painel=gestao&clientes=40).
//  - O relógio da página é congelado numa quarta (2026-12-16) e a demo é semeada de novo (flowSemearGestao), então D+1, D+3, pauta,
//    bloqueio e dependência existem sempre, em qualquer dia em que o smoke rode.
//  - A visão Tarefas mostra os grupos "Cobrar hoje" e "Na pauta" no topo e os "Bloqueios não resolvidos" fora do fluxo do dia.
//  - O filtro "Cobrança do cliente" fica na barra lateral e filtra a lista; a demanda mostra a etiqueta "Aguarda: …" e o campo Depende de não aceita ciclo.
//  - 1280 e 390 px, tema escuro e claro: sem rolagem lateral, sem erro de JavaScript, e nada escondido fora da caixa (botões e etiquetas das
//    linhas inteiros dentro de [data-gp-rol], com a barra lateral aberta em >= 1200 px). Prints em prints/gp-cobrar-*.png.
//
//   python3 ../preview_build.py && node gp-cobrar.mjs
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
  await pag.evaluate((h) => { window.hojeISO = () => h; flowSemearGestao(h); gpSet("view", "tarefas"); }, HOJE);
  await pag.waitForTimeout(800);

  const base = await pag.evaluate(() => {
    const txt = (document.querySelector("[data-gp-rol]") || {}).textContent || "";
    const tags = [...document.querySelectorAll(".gp-op .tag")].map((t) => t.textContent.trim());
    const nomes = [...document.querySelectorAll("[data-gp-rol] > .card > div:first-child > div:first-child")].map((e) => e.textContent.trim());
    return { txt, tags, nomes, bloq: !!document.querySelector(".gp-bloq"), bloqAberto: !!document.querySelector(".gp-bloq[open]"), filtro: !!document.getElementById("gpf_cob") };
  });
  checa(base.nomes[0] === "Cobrar hoje", `${rot}: o grupo Cobrar hoje não está no topo (${JSON.stringify(base.nomes.slice(0, 4))})`);
  checa(base.nomes.includes("Na pauta") && base.nomes.indexOf("Na pauta") === 1, `${rot}: o grupo Na pauta não vem logo depois (${JSON.stringify(base.nomes.slice(0, 4))})`);
  checa(base.bloq && !base.bloqAberto, `${rot}: os Bloqueios não resolvidos deviam ficar fora do fluxo, recolhidos no fim`);
  checa(base.tags.some((t) => /Cobrar hoje · 1ª cobrança/.test(t)) && base.tags.some((t) => /Cobrar hoje · lembrete/.test(t)), `${rot}: faltam as etiquetas de D+1 e D+3 (${[...new Set(base.tags)].join(" | ")})`);
  checa(base.tags.some((t) => /^Na pauta$/.test(t)), `${rot}: falta a etiqueta Na pauta`);
  checa(base.tags.some((t) => /^Aguarda: /.test(t)), `${rot}: falta a etiqueta de dependência (Aguarda: …)`);
  checa(base.filtro, `${rot}: falta o filtro Cobrança do cliente na barra lateral`);

  // Estado esperado vem da regra pura, conferido contra o que a lista mostra: nenhuma demanda em bloqueio aparece fora do bloco do fim.
  const fora = await pag.evaluate(() => {
    const ruins = [];
    document.querySelectorAll("[data-gp-rol] > .card:not(.gp-bloq) .gp-op").forEach((row) => { if (/Bloqueio não resolvido/.test(row.textContent)) ruins.push(row.textContent.slice(0, 60)); });
    return ruins;
  });
  checa(!fora.length, `${rot}: bloqueio misturado ao fluxo do dia (${fora[0]})`);

  // Computador (#438): os filtros ficam na fileira do topo (o filtro de cobrança incluído) e a fileira da Tarefas entra na mesma caixa
  if (!cel) {
    const topo = await pag.evaluate(() => ({ cob: !!document.querySelector("#gp_frow #gpf_cob"), bar2: !!document.querySelector("#gp_bar2:not([hidden]) .gp-seg") }));
    checa(topo.cob && topo.bar2, `${rot}: filtro de cobrança ou fileira da Tarefas fora da caixa do topo (${JSON.stringify(topo)})`);
  }
  const sobra0 = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(sobra0 <= 1, `${rot}: rolagem lateral na visão Tarefas (${sobra0}px)`);
  const esc0 = await escondido(pag);
  checa(!esc0.length, `${rot}: elemento cortado na visão Tarefas: ${esc0.join("; ")}`);
  await pag.evaluate(() => applyTheme("dark", true));
  await pag.waitForTimeout(300);
  await pag.screenshot({ path: join(PRINTS, `gp-cobrar-tarefas-escuro-${largura}.png`) });
  await pag.evaluate(() => applyTheme("light", true));
  await pag.waitForTimeout(300);
  await pag.screenshot({ path: join(PRINTS, `gp-cobrar-tarefas-claro-${largura}.png`) });

  // Filtro: só bloqueios
  await pag.evaluate(() => gpSet("cob", "bloqueio"));
  await pag.waitForTimeout(500);
  const fb = await pag.evaluate(() => ({ aberto: !!document.querySelector(".gp-bloq[open]"), linhas: document.querySelectorAll(".gp-bloq .gp-op").length, fora: document.querySelectorAll("[data-gp-rol] > .card:not(.gp-bloq) .gp-op").length, tag: [...document.querySelectorAll(".gp-op .tag")].every((t) => !/Cobrar hoje|Na pauta/.test(t.textContent)) }));
  checa(fb.aberto && fb.linhas >= 2 && fb.fora === 0 && fb.tag, `${rot}: filtro Bloqueio não resolvido errado (${JSON.stringify(fb)})`);
  const esc1 = await escondido(pag);
  checa(!esc1.length, `${rot}: elemento cortado com o filtro de bloqueio: ${esc1.join("; ")}`);
  await pag.screenshot({ path: join(PRINTS, `gp-cobrar-bloqueios-claro-${largura}.png`) });
  await pag.evaluate(() => { gpSet("cob", "hoje"); });
  await pag.waitForTimeout(400);
  const fh = await pag.evaluate(() => [...document.querySelectorAll(".gp-op")].every((r) => /Cobrar hoje/.test(r.textContent)) && document.querySelectorAll(".gp-op").length >= 2);
  checa(fh, `${rot}: filtro Cobrar hoje deixou passar outra coisa`);
  await pag.evaluate(() => gpSet("cob", ""));

  // Depende de: sem ciclo na lista, e o ciclo forçado é recusado
  const dep = await pag.evaluate(() => {
    const o = ADMIN_ORGS.find((x) => gpTarefasOp(x).some((t) => t.dependeDe));
    const ts = gpTarefasOp(o), b = ts.find((t) => t.dependeDe), a = ts.find((t) => t.id === b.dependeDe);
    gpOpModal(o.id, a.id);
    const ops = [...document.querySelectorAll("#gt_dep option")].map((x) => x.value);
    const ata = !!document.getElementById("gt_ata");
    return { ofereceCiclo: ops.includes(b.id), ata, id: a.id, org: o.id, b: b.id, nOps: ops.length };
  });
  checa(!dep.ofereceCiclo && dep.ata && dep.nOps >= 1, `${rot}: o campo Depende de oferece ciclo ou a ata não aparece (${JSON.stringify(dep)})`);
  await pag.evaluate((d) => { const s = document.getElementById("gt_dep"); const op = document.createElement("option"); op.value = d.b; op.textContent = "ciclo"; s.appendChild(op); s.value = d.b; gpOpSalvar(d.org, d.id); }, dep);
  await pag.waitForTimeout(400);
  const semCiclo = await pag.evaluate((d) => { const a = gpTarefasOp(ADMIN_ORGS.find((x) => x.id === d.org)).find((t) => t.id === d.id); return !a.dependeDe; }, dep);
  checa(semCiclo, `${rot}: gravou uma dependência em ciclo`);
  await pag.screenshot({ path: join(PRINTS, `gp-cobrar-modal-claro-${largura}.png`) });
  await pag.evaluate(() => closeModal());

  // Etiqueta de cobrança também na tela do cliente
  const cli = await pag.evaluate(() => { const o = ADMIN_ORGS[0]; return tarefasClienteHTML(o).includes("Cobrar hoje"); });
  checa(cli, `${rot}: a lista de tarefas do cliente não mostra a etiqueta Cobrar hoje`);

  const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(sobra <= 1, `${rot}: rolagem lateral no fim (${sobra}px)`);
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close();
srv.close();
if (falhas.length) { console.error("gp-cobrar: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`gp-cobrar: ok (prints em ${PRINTS})`);
