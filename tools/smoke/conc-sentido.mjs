// Financeiro › Conciliação (#373): alternância Todos · Recebimentos · Pagamentos sobre o extrato fictício do preview.
// Confere os três estados, a combinação com a situação e a busca, que os indicadores do topo não mudam, que conciliar
// uma linha mantém o filtro, a lista vazia ("Nada nesse filtro.") e que não há rolagem lateral em 390 px.
//
//   python3 ../preview_build.py && node conc-sentido.mjs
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


async function rodar(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, com extrato bancário)
  await pag.waitForFunction(() => window.__concPreview && typeof go === "function" && document.getElementById("topActions"), null, { timeout: 20000 }).catch(() => {});
  await pag.waitForTimeout(500);
  await pag.evaluate(() => { finTab = "conc"; go("financeiro"); });
  await pag.waitForFunction(() => document.querySelectorAll("#conc_lista .conc-row").length > 0, null, { timeout: 20000 }).catch(() => {});
  const temAlt = await pag.evaluate(() => !!document.getElementById("conc_sentido"));
  checa(temAlt, `${largura}: sem a alternância Todos · Recebimentos · Pagamentos`);
  if (!temAlt) { checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`); await ctx.close(); return; }
  const estado = () => pag.evaluate(() => ({
    kpis: (document.getElementById("conc_kpis") || {}).textContent || "",
    vals: Array.from(document.querySelectorAll("#conc_lista .conc-row .conc-valor")).map((e) => e.textContent.trim()),
    vazio: (document.getElementById("conc_lista") || {}).textContent || "",
    on: (document.querySelector("#conc_sentido button.on") || {}).textContent || "",
    tx: (concState.dados.transacoes || []).map((t) => ({ id: t.id, v: +t.valor, c: t.conc_tipo || "", d: t.descricao })),
  }));
  const sentido = (k) => pag.click(`#conc_sentido button[data-sentido="${k}"]`).then(() => pag.waitForTimeout(150));
  const situacao = (l) => pag.locator(".pill-filter button", { hasText: new RegExp("^" + l + "$") }).click().then(() => pag.waitForTimeout(150));

  await situacao("Todas");
  const todos = await estado();
  const nPos = todos.tx.filter((t) => t.v > 0).length, nNeg = todos.tx.filter((t) => t.v < 0).length;
  checa(nPos >= 2 && nNeg >= 2, `${largura}: extrato fictício sem entradas e saídas (${nPos}/${nNeg})`);
  checa(todos.on === "Todos", `${largura}: o padrão deveria ser Todos (${todos.on})`);
  checa(todos.vals.length === todos.tx.length, `${largura}: Todos deveria listar ${todos.tx.length}, listou ${todos.vals.length}`);

  await sentido("rec");
  const rec = await estado();
  checa(rec.vals.length === nPos && rec.vals.every((v) => v.startsWith("+")), `${largura}: Recebimentos deveria listar só as ${nPos} entradas (${rec.vals.join(" ")})`);
  checa(rec.kpis === todos.kpis, `${largura}: indicadores mudaram com Recebimentos`);

  await sentido("pag");
  const pagt = await estado();
  checa(pagt.vals.length === nNeg && pagt.vals.every((v) => v.startsWith("−")), `${largura}: Pagamentos deveria listar só as ${nNeg} saídas (${pagt.vals.join(" ")})`);
  checa(pagt.kpis === todos.kpis, `${largura}: indicadores mudaram com Pagamentos`);

  // Pagamentos + Pendentes + busca = interseção
  await situacao("Pendentes");
  const pend = await estado();
  const esperaPend = todos.tx.filter((t) => t.v < 0 && !t.c).length;
  checa(pend.vals.length === esperaPend && pend.on === "Pagamentos", `${largura}: Pagamentos + Pendentes deveria listar ${esperaPend}, listou ${pend.vals.length} (alternância: ${pend.on})`);
  await pag.fill('#view input[placeholder^="descrição"]', "tarifa");
  await pag.waitForTimeout(350)   // a busca espera 160 ms depois da última tecla;
  const busca = await estado();
  checa(busca.vals.length === 1 && busca.vals[0].startsWith("−"), `${largura}: Pagamentos + Pendentes + "tarifa" deveria listar 1 (${busca.vals.length})`);
  await sentido("rec");
  const vazio = await estado();
  checa(/Nada nesse filtro\./.test(vazio.vazio), `${largura}: lista vazia sem "Nada nesse filtro." (${vazio.vazio.slice(0, 80)})`);
  await pag.fill('#view input[placeholder^="descrição"]', "");
  await pag.waitForTimeout(350)   // a busca espera 160 ms depois da última tecla;

  // conciliar uma linha com o filtro ligado mantém o filtro
  await sentido("pag");
  const antes = (await estado()).vals.length;
  const btn = pag.locator("#conc_lista .conc-row button", { hasText: /^(Conciliar|Ignorar)$/ }).first();
  checa(await btn.count() > 0, `${largura}: nenhuma linha pendente de pagamento para conciliar`);
  if (await btn.count()) { await btn.click(); await pag.waitForTimeout(400); }
  const depois = await estado();
  checa(depois.on === "Pagamentos" && depois.vals.length === antes - 1 && depois.vals.every((v) => v.startsWith("−")), `${largura}: depois de conciliar, o filtro Pagamentos se perdeu (${depois.on}, ${depois.vals.length} de ${antes})`);
  await sentido("");
  const volta = await estado();
  checa(volta.vals.every((v) => /^[+−]/.test(v)) && volta.vals.some((v) => v.startsWith("+")) && volta.vals.some((v) => v.startsWith("−")), `${largura}: Todos não devolveu entradas e saídas`);

  const lateral = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!lateral, `${largura}: rolagem lateral na Conciliação`);
  const cortado = await pag.evaluate(() => Array.from(document.querySelectorAll("#view .card .pill-filter")).filter((p) => !p.classList.contains("tabs") && p.scrollWidth > p.clientWidth + 1).length);
  checa(!cortado, `${largura}: filtro da Conciliação cortado (rola de lado em vez de quebrar a linha)`);
  if (largura < 600) {
    await sentido("pag");
    await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; window.scrollTo(0, 0); });
    await pag.screenshot({ path: join(PRINTS, "conc-sentido-390.png") });
  }
  checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`);
  checa(!banco.length, `${largura}: chamou o banco: ${banco.slice(0, 3).join(", ")}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: Conciliação com Todos · Recebimentos · Pagamentos, combinando com situação e busca (1280 e 390)");
