// Contagem física por armazém (#298): o armazém mostra os produtos do setor dele; com "Incluir os de outros
// armazéns" mostra também os que o setor não lista (sem saldo ali), para contar tudo num armazém só.
// Desligado (padrão), a lista é a mesma de antes. Contar um produto de fora grava o saldo no armazém contado.
// Roda contra o _site/ (sem banco), em 1280 e 390 px. Salva o print em tools/smoke/prints/.
//
//   python3 ../preview_build.py && node contagem-armazem.mjs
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
const checa = (c, m) => { if (!c) falhas.push(m); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

for (const w of [1280, 390]) {
  const L = `${w}px`;
  const ctx = await nav.newContext({ viewport: { width: w, height: 844 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" }); // demo: restaurante fictício completo (tools/preview_mock.js)
  await pag.waitForTimeout(2500);

  // o Bar da demo lista só as bebidas; a comida da Produção não aparece nele e não tem saldo lá
  const base = await pag.evaluate(() => {
    estoqueTab = "contar"; go("estoque");
    estContDraft = null; estContQ = ""; estContCat = ""; estContFiltro = "todos";
    estContagemNova(); estContDraft.arm = "bar"; estContDraft.vals = {}; estContagemNova();
    const proprios = estContItensDe("bar").map((x) => x.ins.id);
    const fora = estoqueItens().filter((x) => !prodNoSetor(x.ins, "bar"));
    return { proprios: proprios.length, fora: fora.length, foraSemSaldo: fora.every((x) => !estSaldoArm(x.ins, "bar")),
      semFora: document.querySelectorAll("#ec_rows [data-id]").length, botao: !!document.getElementById("ec_fora"),
      rot: (document.querySelector("#ec_fora button:not(.on)") || {}).textContent };
  });
  checa(base.fora > 0 && base.foraSemSaldo, `${L}: a demo devia ter produto sem saldo no Bar: ${JSON.stringify(base)}`);
  checa(base.botao && /Incluir outros \(\+\d+\)/.test(base.rot || ""), `${L}: falta o botão "Incluir outros (+N)": ${JSON.stringify(base)}`);
  checa(base.semFora === base.proprios, `${L}: desligado, a lista mudou (${base.semFora} ≠ ${base.proprios})`);

  // liga: entram os de fora; contar um deles e salvar grava o saldo no Bar
  await pag.locator("#ec_fora button", { hasText: "Incluir outros" }).click();
  await pag.waitForTimeout(250);
  const lig = await pag.evaluate(() => {
    const n = document.querySelectorAll("#ec_rows [data-id]").length;
    const todos = estoqueItens().filter((x) => estContFiltro !== "cmv" || ehInsumoCMV(x.ins)).length;
    return { n, todos, fora: estContDraft.fora };
  });
  checa(lig.fora === true && lig.n === lig.todos, `${L}: ligado devia listar tudo (${lig.n} de ${lig.todos})`);
  checa(lig.n === base.proprios + base.fora, `${L}: ligado = próprios + de fora (${lig.n} ≠ ${base.proprios}+${base.fora})`);
  await pag.screenshot({ path: join(PRINTS, `contagem-armazem-${w}.png`) });

  const alvo = await pag.evaluate(() => estoqueItens().find((x) => !prodNoSetor(x.ins, "bar")).ins.id);
  const antes = await pag.evaluate((id) => estSaldoArm(DB.insumos[id], "bar"), alvo);
  await pag.locator(`#ec_rows [data-id="${alvo}"] input`).fill("4");
  await pag.locator(".modal-foot button", { hasText: "Salvar contagem" }).click();
  await pag.waitForTimeout(300);
  // os demais em branco com livro 0 não pedem aviso; se pedir (livro ≠ 0), mantém
  if (await pag.locator("#uxConfirm.ec-falta").count()) await pag.locator("#uxConfirm button", { hasText: /Salvar sem/ }).click();
  await pag.waitForTimeout(300);
  const dep = await pag.evaluate((id) => ({ bar: estSaldoArm(DB.insumos[id], "bar"), c: estContagens().slice(-1)[0] }), alvo);
  checa(antes === 0 && dep.bar === 4, `${L}: saldo do Bar devia ir de 0 a 4 (${antes} → ${dep.bar})`);
  checa(dep.c && dep.c.arm === "bar" && dep.c.itens.some((x) => x.insumoId === alvo && x.contado === 4), `${L}: a contagem salva não tem o item de fora`);

  // nova contagem: volta desligado (o botão não vale para a próxima)
  const nova = await pag.evaluate(() => { estContDraft = null; estContFiltro = "todos"; estContagemNova(); estContDraft.arm = "bar"; estContagemNova(); return { fora: !!estContDraft.fora }; });
  checa(nova.fora === false, `${L}: nova contagem devia abrir só com os do armazém`);

  // Estoque principal: vê tudo, sem botão
  const prin = await pag.evaluate(() => { estContDraft.arm = EST_ARM_PRINCIPAL; estContagemNova(); return !!document.getElementById("ec_fora"); });
  checa(prin === false, `${L}: o Estoque principal não precisa do botão`);

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${L}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}
await nav.close();
srv.close();
if (falhas.length) { console.error("contagem-armazem: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`contagem-armazem: ok (prints em ${PRINTS})`);
