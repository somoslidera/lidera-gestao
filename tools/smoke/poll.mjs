// Teste do cloudPoll (#85):
//  - o ouvinte de "voltou para a aba" (visibilitychange) é registrado uma vez só, mesmo entrando em várias organizações
//    (iniciarPoll chamado de novo a cada troca); antes, N trocas davam N cloudPoll ao voltar para a aba;
//  - o cloudPoll não roda duas vezes ao mesmo tempo: a 2ª chamada, com a 1ª ainda baixando, não faz nada;
//    terminada a 1ª, a próxima roda normalmente (e um erro dentro não deixa a trava presa);
//  - o supabase-js no index.html tem versão exata (sem "@2" solto) e continua síncrono (o sb nasce quando o app carrega).
// No preview não há banco (sb = null), então o download é trocado por uma função de teste.
//
//   python3 ../preview_build.py && node poll.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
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

// 1. o index.html do repo: supabase-js com versão exata e síncrono
const html = await readFile(resolve(AQUI, "../../index.html"), "utf8");
const tags = [...html.matchAll(/<script[^>]*supabase-js[^>]*>/g)].map((m) => m[0]);
checa(tags.length === 1, `index.html: esperava 1 <script> do supabase-js, achei ${tags.length}`);
for (const t of tags) {
  checa(/supabase-js@\d+\.\d+\.\d+[/"]/.test(t), `index.html: supabase-js sem versão exata: ${t}`);
  checa(!/\b(defer|async)\b/.test(t), `index.html: supabase-js com defer/async (o sb é criado quando o app carrega): ${t}`);
}

// 2. no navegador
const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => {
  window.__visOuvintes = 0;
  const orig = Document.prototype.addEventListener;
  Document.prototype.addEventListener = function (tipo, fn, op) {
    if (tipo === "visibilitychange" && /cloudPoll\(\)/.test(String(fn))) window.__visOuvintes++;
    return orig.call(this, tipo, fn, op);
  };
});
const pag = await ctx.newPage(); const erros = [];
pag.on("pageerror", (e) => erros.push(String(e)));
await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });
await pag.waitForFunction(() => typeof iniciarPoll === "function" && typeof cloudPoll === "function");

const r = await pag.evaluate(async () => {
  const out = {};
  // entrar em 4 organizações seguidas = iniciarPoll 4 vezes
  for (let k = 0; k < 4; k++) iniciarPoll();
  out.ouvintes = window.__visOuvintes;
  // quantas vezes o "download" roda ao voltar para a aba
  let downloads = 0, solta = () => {};
  window.cloudPollUma = () => { downloads++; return new Promise((ok) => { solta = ok; }); };
  document.dispatchEvent(new Event("visibilitychange"));
  out.aoVoltar = downloads;
  // com o 1º ainda baixando, mais chamadas não fazem nada
  cloudPoll(); cloudPoll(); setTimeout(() => {}, 0);
  out.emCorrida = downloads;
  solta(); await new Promise((ok) => setTimeout(ok, 0));
  const p = cloudPoll(); out.depois = downloads; solta(); await p;
  // um erro dentro não deixa a trava presa
  window.cloudPollUma = async () => { downloads++; throw new Error("teste"); };
  await cloudPoll().catch(() => {});
  window.cloudPollUma = async () => { downloads++; };
  await cloudPoll();
  out.depoisDoErro = downloads;
  clearInterval(_pollT);
  return out;
});
checa(r.ouvintes === 1, `ouvinte de visibilitychange registrado ${r.ouvintes} vezes em 4 entradas (esperava 1)`);
checa(r.aoVoltar === 1, `voltar para a aba disparou ${r.aoVoltar} downloads (esperava 1)`);
checa(r.emCorrida === 1, `cloudPoll rodou ${r.emCorrida} vezes ao mesmo tempo (esperava 1)`);
checa(r.depois === 2, `terminado o 1º, o próximo cloudPoll não rodou (${r.depois})`);
checa(r.depoisDoErro === 4, `depois de um erro a trava ficou presa (${r.depoisDoErro}, esperava 4)`);
checa(!erros.length, `erro de JS: ${erros.join(" | ")}`);
await nav.close(); srv.close();
if (falhas.length) { console.log("poll: FALHOU"); falhas.forEach((f) => console.log(" - " + f)); process.exit(1); }
console.log("poll: ok (1 ouvinte em 4 entradas, sem cloudPoll em corrida, trava solta depois de erro, supabase-js com versão exata)");
