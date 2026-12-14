// Teste do aviso de registro de uso (#284): Conta → Privacidade traz o bloco "Registro de uso" com o que é gravado,
// o que não é, a retenção de 12 meses e que o restaurante não vê o uso por pessoa. Em 390 px o bloco não estoura a tela.
// Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node privacidade-uso.mjs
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

const EXIGE = [
  "registra quais telas e funções são usadas, sem o que é digitado, para melhorar o produto e o suporte da consultoria",
  "12 meses",
  "não vê o uso por pessoa",
];
for (const [largura, toque] of [[1280, false], [390, true]]) {
  const rot = `${largura} px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: toque, isMobile: toque });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });   // demo simples (sem tools/preview_mock.js)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.evaluate(() => { go("conta"); contaTab = "priv"; viewConta(); });
  await pag.waitForTimeout(400);
  const e = await pag.evaluate(() => {
    const b = document.getElementById("privUso"), r = b ? b.getBoundingClientRect() : null;
    return { tem: !!b, texto: b ? b.textContent.replace(/\s+/g, " ") : "", dentro: r ? r.left >= -0.5 && r.right <= innerWidth + 0.5 : null,
      rolaLado: document.documentElement.scrollWidth > innerWidth + 1, aba: (document.querySelector("#view .pill-filter button.on") || {}).textContent };
  });
  checa(e.tem, `${rot}: bloco #privUso não apareceu na aba Privacidade`);
  checa(e.aba === "Privacidade", `${rot}: a aba ativa deveria ser Privacidade (${e.aba})`);
  for (const f of EXIGE) checa(e.texto.includes(f), `${rot}: falta o trecho "${f}"`);
  checa(e.dentro && !e.rolaLado, `${rot}: o bloco sai da tela ou a página rola para o lado (${JSON.stringify({ dentro: e.dentro, rolaLado: e.rolaLado })})`);
  if (largura === 390) await pag.locator("#privUso").scrollIntoViewIfNeeded().then(() => pag.screenshot({ path: join(PRINTS, "privacidade-uso-390.png") }));
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("privacidade-uso: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`privacidade-uso: ok (print em ${PRINTS})`);
