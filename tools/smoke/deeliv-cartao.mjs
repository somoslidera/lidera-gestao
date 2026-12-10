// Cartão "MPi Delivery · integração automática" em Parâmetros › Estoque e PDV (?pdv=deeliv, respostas fictícias da deeliv-sync).
// Confere que o cartão aparece com o status, que Sincronizar e Diagnóstico respondem, e que nada vai para o banco.
//
//   python3 ../preview_build.py && node deeliv-cartao.mjs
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
  pag.on("request", (r) => { if (/supabase\.co|deeliv\.app|mpi\.delivery/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?pdv=deeliv", { waitUntil: "load" });   // demo: mock (restaurante fictício) + cartão MPi Delivery
  await pag.waitForFunction(() => { const e = document.getElementById("deeliv_status"); return e && /importadas/.test(e.textContent); }, null, { timeout: 20000 }).catch(() => {});
  const st = await pag.evaluate(() => (document.getElementById("deeliv_status") || {}).textContent || "");
  checa(/ligada/.test(st) && /212/.test(st) && /Restaurante Demo/.test(st), `${largura}: status do cartão sem os dados (${st.slice(0, 120)})`);
  const formas = await pag.evaluate(() => document.querySelectorAll('#deeliv_status ~ div select, .card select[onchange*="deelivMeios"]').length);
  checa(formas >= 6, `${largura}: esperava 6 formas de pagamento mapeáveis, vi ${formas}`);
  await pag.locator(".card", { hasText: "MPi Delivery · integração automática" }).screenshot({ path: join(PRINTS, `deeliv-cartao-${largura}.png`) });
  await pag.evaluate(() => deelivSync());
  await pag.waitForTimeout(500);
  const toast = await pag.evaluate(() => Array.from(document.querySelectorAll(".toast,#toast")).map((e) => e.textContent).join(" "));
  checa(/3 venda/.test(toast), `${largura}: Sincronizar não mostrou o resultado (${toast.slice(0, 120)})`);
  await pag.evaluate(() => deelivDiag());
  await pag.waitForSelector(".modal-head h3", { timeout: 5000 }).catch(() => {});
  const diag = await pag.evaluate(() => (document.querySelector(".modal-body") || {}).textContent || "");
  checa(/Completo: 104/.test(diag) && /Balcão 88/.test(diag), `${largura}: diagnóstico incompleto (${diag.slice(0, 160)})`);
  await pag.screenshot({ path: join(PRINTS, `deeliv-diag-${largura}.png`) });
  checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`);
  checa(!banco.length, `${largura}: chamou rede externa: ${banco.slice(0, 3).join(", ")}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: cartão MPi Delivery com status, sincronizar e diagnóstico (1280 e 390)");
