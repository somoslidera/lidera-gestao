// Cartão "PDV Legal · integração automática" em Parâmetros › Estoque e PDV (?pdv=pdvlegal, respostas fictícias da pdvlegal-sync).
// Confere que o cartão aparece com o status, que Sincronizar e Diagnóstico respondem (dia que confere e dia com diferença),
// que o token é um campo escondido e que nada vai para o banco nem para a API do PDV.
//
//   python3 ../preview_build.py && node pdvlegal-cartao.mjs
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
  pag.on("request", (r) => { if (/supabase\.co|pdvlegal\.com\.br/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/?pdv=pdvlegal", { waitUntil: "load" });   // demo: mock (restaurante fictício) + cartão PDV Legal
  await pag.waitForFunction(() => { const e = document.getElementById("pdvl_status"); return e && /importadas/.test(e.textContent); }, null, { timeout: 20000 }).catch(() => {});
  const st = await pag.evaluate(() => (document.getElementById("pdvl_status") || {}).textContent || "");
  checa(/ligada/.test(st) && /348/.test(st) && /Restaurante Demo/.test(st), `${largura}: status do cartão sem os dados (${st.slice(0, 120)})`);
  const formas = await pag.evaluate(() => document.querySelectorAll('.card select[onchange*="pdvlMapear"]').length);
  checa(formas === 4, `${largura}: esperava 4 formas de pagamento mapeáveis, vi ${formas}`);
  const campo = await pag.evaluate(() => { const i = document.getElementById("pdvl_secret"), f = document.getElementById("pdvl_filial"); return { tipo: i && i.type, valor: i && i.value, filial: f && f.value }; });
  checa(campo.tipo === "password" && campo.valor === "", `${largura}: o token deveria ser um campo escondido e vazio (${JSON.stringify(campo)})`);
  checa(campo.filial === "12345", `${largura}: o código da filial salvo não apareceu no campo (${campo.filial})`);
  await pag.locator(".card", { hasText: "PDV Legal · integração automática" }).screenshot({ path: join(PRINTS, `pdvlegal-cartao-${largura}.png`) });
  await pag.evaluate(() => pdvlSync());
  await pag.waitForTimeout(500);
  const toast = await pag.evaluate(() => Array.from(document.querySelectorAll(".toast,#toast")).map((e) => e.textContent).join(" "));
  checa(/4 venda/.test(toast), `${largura}: Sincronizar não mostrou o resultado (${toast.slice(0, 120)})`);
  await pag.evaluate(() => pdvlDiag());
  await pag.waitForSelector(".modal-head h3", { timeout: 5000 }).catch(() => {});
  const diag = await pag.evaluate(() => (document.querySelector(".modal-body") || {}).textContent || "");
  checa(/3\.261,59/.test(diag) && /confere/.test(diag) && /231,70/.test(diag) && /CREDITO/.test(diag), `${largura}: diagnóstico incompleto (${diag.slice(0, 200)})`);
  const largo = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  checa(!largo, `${largura}: a tela ganhou rolagem lateral com o diagnóstico aberto`);
  const tabela = await pag.evaluate(() => { const t = document.querySelector(".modal-body table"); const c = t && t.parentElement; return t ? { cortada: c.scrollWidth > c.clientWidth + 1, texto: t.textContent } : null; });
  checa(tabela && !tabela.cortada, `${largura}: a tabela do diagnóstico não cabe na largura (precisa rolar para o lado)`);
  checa(tabela && /faltam R\$\s?231,70/.test(tabela.texto), `${largura}: o dia com diferença não mostra quanto falta`);
  await pag.waitForTimeout(400);
  await pag.screenshot({ path: join(PRINTS, `pdvlegal-diag-${largura}.png`) });
  checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`);
  checa(!banco.length, `${largura}: chamou rede externa: ${banco.slice(0, 3).join(", ")}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: cartão PDV Legal com status, sincronizar e diagnóstico (1280 e 390)");
