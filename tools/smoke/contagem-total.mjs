// Coluna "Contado (R$)" na Contagem física: lista de contagens, resumo ao contar e rodapé do detalhe.
// Contagem antiga (sem totalCont) mostra a estimativa com "~"; a nova guarda o total do dia.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node contagem-total.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "../../_site");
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
const checa = (c, m) => { if (!c) falhas.push(m); };
const nav = await chromium.launch();

for (const w of [1280, 390]) {
  const pag = await nav.newPage({ viewport: { width: w, height: 900 } });
  const erros = [];
  pag.on("pageerror", (e) => erros.push(e.message));
  await pag.goto(BASE + "/", { waitUntil: "load" }); // demo: restaurante fictício completo (tools/preview_mock.js)
  await pag.waitForTimeout(2500);
  await pag.evaluate(() => { estoqueTab = "contar"; go("estoque"); });
  await pag.waitForTimeout(500);

  // lista: coluna antes de Faltou, valores iguais ao cálculo, uma antiga (~) e uma nova na demo
  const r = await pag.evaluate(() => {
    const ths = [...document.querySelectorAll("#view table thead th")].map((t) => t.textContent.trim());
    const tds = [...document.querySelectorAll("#view tr[data-cont-grupo] td[data-cont-total]")].map((t) => t.textContent.trim());
    const cs = estContGrupos(estContagens()).map((g) => g.c);   // #180: a lista mostra uma linha por dia e armazém
    const esperado = cs.map((c) => { const t = estContTotalCont(c); return (t.est ? "~" : "") + fmtBRL(t.v); });
    return { ths, tds, esperado, est: cs.map((c) => estContTotalCont(c).est) };
  });
  checa(r.ths.includes("Contado (R$)"), `${w}: falta o cabeçalho Contado (R$): ${r.ths}`);
  checa(r.ths.indexOf("Contado (R$)") === r.ths.indexOf("Faltou (R$)") - 1, `${w}: Contado não vem antes de Faltou`);
  checa(JSON.stringify(r.tds) === JSON.stringify(r.esperado), `${w}: valores ${r.tds} ≠ ${r.esperado}`);
  checa(r.est.includes(true) && r.est.includes(false), `${w}: a demo devia ter uma contagem antiga (~) e uma nova: ${r.est}`);
  checa(r.tds.length && r.tds.every((t) => !/^~?R\$\s*0,00$/.test(t)), `${w}: total contado zerado: ${r.tds}`);

  // detalhe: rodapé com Total contado
  const det = await pag.evaluate(() => {
    const c = estContagens()[0]; estContagemVer(c.id);
    const td = document.querySelector(".modal tfoot [data-cont-total]");
    const t = estContTotalCont(c); const out = td && td.textContent.trim() === (t.est ? "~" : "") + fmtBRL(t.v);
    closeModal(); return out;
  });
  checa(det, `${w}: rodapé do detalhe sem o Total contado certo`);

  // nova contagem: o resumo soma quantidade × custo; ao salvar guarda totalCont igual
  const n = await pag.evaluate(() => {
    estContDraft = null; estContagemNova(); if (!estContDraft.arm) { estContDraft.arm = EST_ARM_PRINCIPAL; estContagemNova(); }
    const its = estContItensDe(estArmValido(estContDraft.arm)).map((x) => x.ins).filter((i) => estCustoAtual(i) > 0).slice(0, 3); let tot = 0;
    its.forEach((x, i) => { const v = i + 2; estContSet(x.id, String(v)); tot += v * estCustoAtual(x); });
    const resumo = document.querySelector("#ec_total [data-cont-total]")?.textContent.trim();
    const antes = estContagens().length;
    estContagemSalvar("manter");
    const c = estContagens().length > antes ? estContagens()[estContagens().length - 1] : null;
    return { resumo, esperado: fmtBRL(tot), salvo: c && fmtBRL(c.totalCont), cada: !!c && c.itens.every((x) => x.valorCont != null) };
  });
  checa(n.resumo === n.esperado, `${w}: resumo ao contar ${n.resumo} ≠ ${n.esperado}`);
  checa(n.salvo === n.esperado && n.cada, `${w}: contagem salva sem totalCont certo: ${JSON.stringify(n)}`);
  checa(!erros.length, `${w}: erro de JS: ${erros}`);
  await pag.close();
}
await nav.close();
srv.close();
console.log(falhas.length ? "FALHOU\n- " + falhas.join("\n- ") : "contagem-total ok");
process.exit(falhas.length ? 1 : 0);
