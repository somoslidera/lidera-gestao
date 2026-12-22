// Teste do botão de lançar nota em Financeiro › Lançamentos para quem tem "Lançamento de nota" sem
// "Financeiro: lançar notas e despesas" (pedido de cliente, 21/12/2026): a área Financeiro marcada, o item "Lançamento de nota"
// marcado e o fin_nota desmarcado deixava a tela sem botão nenhum, no celular e no computador. Agora aparece "📄 Lançar nota",
// que abre a mesma janela do Estoque. Quem tem o fin_nota continua com o "Lançar" de sempre; quem não tem nenhum dos dois, sem botão.
// Perfis pelo flowSim (mesmo login de membro). Roda contra o _site/, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node fin-lancar-nota.mjs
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

async function perfil(largura, p, rot, espera) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });   // demo simples (sem tools/preview_mock.js)
  await pag.waitForTimeout(2500);
  const r = `${largura} ${rot}`;
  const ok = await pag.evaluate((x) => flowSim.aplicar(x), p);
  await pag.waitForTimeout(600);
  checa(ok === true, `${r}: flowSim.aplicar não entrou no perfil`);
  await pag.evaluate(() => { finTab = "lanc"; go("financeiro"); });
  await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => current) === "financeiro", `${r}: não abriu o Financeiro`);
  const nota = pag.locator("#topActions [data-lancar-nota]");
  const lancar = pag.locator("#topActions button", { hasText: "Lançar" });
  const nNota = await nota.count(), nLancar = await lancar.count();
  if (espera === "nota") {
    checa(nNota === 1, `${r}: sem o botão "📄 Lançar nota" em Financeiro › Lançamentos`);
    if (nNota) {
      checa(await nota.isVisible(), `${r}: o botão "📄 Lançar nota" está escondido`);
      await pag.screenshot({ path: join(PRINTS, `fin-lancar-nota-${largura}.png`) });
      await nota.click(); await pag.waitForTimeout(500);
      checa(await pag.locator("#modalRoot .modal #lm_obs").count() === 1, `${r}: o botão não abriu a janela de lançar nota`);
    }
  } else if (espera === "fin") {
    checa(nNota === 0 && nLancar === 1, `${r}: com o fin_nota, esperado só o "Lançar" de sempre (nota=${nNota}, lançar=${nLancar})`);
  } else {
    checa(nLancar === 0, `${r}: sem "Lançamento de nota" e sem fin_nota, apareceu botão de lançar`);
  }
  checa(!erros.length, `${r}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${r}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

const PERMS = ["insumos", "estoque", "financeiro"];
for (const largura of [1280, 390]) {
  await perfil(largura, { nivel: "personalizado", permissoes: PERMS, sub: { posicao: true, historico: true, nota: true, fin_nota: false, fin_pagto: false, fin_completo: false } }, "nota sem fin_nota", "nota");
  await perfil(largura, { nivel: "personalizado", permissoes: PERMS, sub: { posicao: true, nota: true, fin_nota: true, fin_completo: false } }, "com fin_nota", "fin");
  await perfil(largura, { nivel: "personalizado", permissoes: PERMS, sub: { posicao: true, nota: false, fin_nota: false, fin_completo: false } }, "sem nenhum dos dois", "nada");
}
await nav.close();
srv.close();
if (falhas.length) { console.error("fin-lancar-nota: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`fin-lancar-nota: ok (prints em ${PRINTS})`);
