// Teste da lista de certificados digitais do Painel Lidera (#420): Configurações › Certificados digitais e o link
// "Ver todos e avisar o cliente" da faixa do Início abrem a janela com todos os certificados dos clientes, do que vence
// primeiro ao último (Sefaz e banco com a mesma validade numa linha só). "Avisar no WhatsApp" é um link wa.me com a
// mensagem pronta: com o número do cadastro do cliente quando há, sem número quando não há. Nada é enviado sozinho.
// Em 1280 e 390 px: sem rolagem lateral, sem erro de JavaScript e sem chamada ao Supabase. Prints em prints/certs-*.png.
//
//   python3 ../preview_build.py && node certs-painel.mjs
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
  const rot = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, ...(largura < 600 ? { isMobile: true, hasTouch: true } : {}) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/?painel=inicio", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício no Início
  await pag.waitForTimeout(2600);

  // faixa do Início com o link para a lista
  checa(await pag.locator("[data-cert-ver]").count() > 0, `${rot}: a faixa de certificado no Início não tem o link "Ver todos"`);
  await pag.locator("[data-cert-ver]").first().click(); await pag.waitForTimeout(400);
  const m = await pag.evaluate(() => {
    const lin = [...document.querySelectorAll("[data-certs] .cert-lin")];
    return { n: lin.length, orgs: lin.map((l) => l.dataset.certOrg), zap: lin.map((l) => l.querySelector("[data-cert-zap]").getAttribute("href")),
      txt: lin.map((l) => l.textContent), largo: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  // 6 registros fictícios, 2 do mesmo cliente com a mesma validade (Sefaz + banco) → 5 linhas, do vencido ao mais distante
  checa(m.n === 5, `${rot}: esperava 5 linhas (Sefaz e banco do mesmo cliente juntos), veio ${m.n}`);
  checa(/vencido/.test(m.txt[0] || ""), `${rot}: o primeiro da lista deveria ser o vencido`);
  checa(/Notas da Sefaz · Banco Santander/.test(m.txt[1] || ""), `${rot}: Sefaz e banco do mesmo cliente deveriam estar numa linha só`);
  checa(/^https:\/\/wa\.me\/5511900000002\?text=/.test(m.zap[0] || ""), `${rot}: cliente com WhatsApp no cadastro deveria abrir a conversa dele (${m.zap[0]})`);
  checa(/^https:\/\/wa\.me\/\?text=/.test(m.zap[2] || ""), `${rot}: cliente sem WhatsApp deveria abrir o wa.me sem número (${m.zap[2]})`);
  checa(/venceu em/.test(decodeURIComponent((m.zap[0] || "").split("text=")[1] || "")), `${rot}: mensagem do vencido deveria dizer "venceu em"`);
  checa(!m.largo, `${rot}: rolagem lateral com a lista aberta`);
  await pag.screenshot({ path: join(PRINTS, `certs-lista-${largura}.png`) });
  await pag.evaluate(() => closeModal());

  // Configurações › Certificados digitais
  await pag.evaluate(() => adminSetModo("config")); await pag.waitForTimeout(400);
  const it = pag.locator(".adm-cfg-it", { hasText: "Certificados digitais" });
  checa(await it.count() === 1, `${rot}: Configurações sem o item Certificados digitais`);
  checa(/5 certificados · 3 vencem em 45 dias ou menos/.test(await it.textContent()), `${rot}: resumo do item em Configurações: ${await it.textContent()}`);
  await it.locator("button").click(); await pag.waitForTimeout(400);
  checa(await pag.locator("[data-certs] .cert-lin").count() === 5, `${rot}: o botão Ver de Configurações não abriu a lista`);

  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${rot}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const largura of [1280, 390]) await rodar(largura);
await nav.close();
srv.close();
if (falhas.length) { console.error("certs-painel: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`certs-painel: ok (prints em ${PRINTS})`);
