// Receita só para o financeiro completo e a gestão (pedido de cliente, 21/12/2026): o membro restrito do Financeiro
// (sem "todas as abas", ou seja sem fin_completo) vê em Lançamentos só as despesas, sem os cartões Receitas e Resultado
// e sem os lançamentos de receita na lista. O financeiro completo continua vendo tudo. Perfis pelo flowSim, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node fin-receita-restrito.mjs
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

async function perfil(largura, p, rot, veReceita) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: restaurante fictício completo (tools/preview_mock.js), com receitas no mês
  await pag.waitForTimeout(2500);
  const r = `${largura} ${rot}`;
  const temRec = await pag.evaluate(() => (DB.lancamentos || []).some((l) => ymOf(l.data) === curYM() && grupoTipo(l.grupo) === "receita"));
  checa(temRec, `${r}: a demo não tem receita no mês (o teste não prova nada)`);
  const ok = await pag.evaluate((x) => flowSim.aplicar(x), p);
  await pag.waitForTimeout(600);
  checa(ok === true, `${r}: flowSim.aplicar não entrou no perfil`);
  await pag.evaluate(() => { finTab = "lanc"; lancAba = "feitos"; go("financeiro"); });
  await pag.waitForTimeout(500);
  checa(await pag.evaluate(() => current) === "financeiro", `${r}: não abriu o Financeiro`);
  const rotulos = await pag.locator(".fin-ind .k-lbl").allInnerTexts();
  const lista = await pag.evaluate(() => lancFiltrados(curYM()).ls.filter((l) => grupoTipo(l.grupo) === "receita").length);
  const verdes = await pag.locator(largura < 600 ? "#lancTbodyM" : "#lancTbody").evaluate((el) => (el.innerText.match(/\+ R\$/g) || []).length);
  if (veReceita) {
    checa(rotulos.some((t) => /receitas/i.test(t)) && rotulos.some((t) => /resultado/i.test(t)), `${r}: sem os cartões Receitas e Resultado (${rotulos.join(", ")})`);
    checa(lista > 0 && verdes > 0, `${r}: as receitas sumiram da lista (lista=${lista}, na tela=${verdes})`);
  } else {
    checa(rotulos.length === 1 && /despesas/i.test(rotulos[0]), `${r}: esperado só o cartão Despesas (${rotulos.join(", ")})`);
    checa(lista === 0 && verdes === 0, `${r}: receita aparece na lista (lista=${lista}, na tela=${verdes})`);
    await pag.screenshot({ path: join(PRINTS, `fin-receita-restrito-${largura}.png`) });
  }
  checa(!erros.length, `${r}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${r}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

const PERMS = ["insumos", "estoque", "financeiro"];
for (const largura of [1280, 390]) {
  await perfil(largura, { nivel: "personalizado", permissoes: PERMS, sub: { posicao: true, nota: true, fin_nota: true, fin_pagto: false, fin_completo: false } }, "restrito (só Lançamentos)", false);
  await perfil(largura, { nivel: "personalizado", permissoes: ["dashboard", "financeiro", "dre"], sub: { fin_nota: true, fin_pagto: true, fin_completo: true } }, "financeiro completo", true);
}
await nav.close();
srv.close();
if (falhas.length) { console.error("fin-receita-restrito: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`fin-receita-restrito: ok (prints em ${PRINTS})`);
