// Teste do painel de saúde da NF-e (#435): Painel Lidera › Configurações › Saúde da NF-e abre uma linha por CNPJ
// com o sinal (bolinha colorida e nome do estado, sem emoji; do vermelho ao desligado), o motivo, a última consulta, o último cStat, as notas aguardando XML,
// a última ciência e a validade do certificado. O mock (?nfesaude=1) traz um CNPJ em cada estado, inclusive 2º CNPJ.
// Em 1280 e 390 px: sem rolagem lateral, sem erro de JavaScript e sem chamada ao Supabase. Prints em prints/nfe-saude-*.png.
//
//   python3 ../preview_build.py && node nfe-saude.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixarRelogio } from "./_relogio.mjs";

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
  await fixarRelogio(ctx, { andando: true });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/?painel=inicio&nfesaude=1", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício no Início
  await pag.waitForTimeout(2600);

  await pag.evaluate(() => adminSetModo("config")); await pag.waitForTimeout(900);
  const it = pag.locator(".adm-cfg-it", { hasText: "Saúde da NF-e" });
  checa(await it.count() === 1, `${rot}: Configurações sem o item Saúde da NF-e`);
  checa(/8 CNPJs: 2 com erro, 2 em atenção, 3 consultando, 1 desligado/.test(await it.textContent()), `${rot}: resumo do item em Configurações: ${await it.textContent()}`);
  await it.locator("button").click(); await pag.waitForTimeout(500);
  const m = await pag.evaluate(() => {
    const lin = [...document.querySelectorAll("[data-nfe-saude] .nfe-saude-lin")];
    return { n: lin.length, sinais: lin.map((l) => l.dataset.nfeSinal), txt: lin.map((l) => l.textContent.replace(/\s+/g, " ")),
      estados: lin.map((l) => l.querySelector("[data-nfe-estado]").getAttribute("aria-label").replace("Estado: ", "")), emoji: (document.querySelector("[data-nfe-saude]").textContent.match(/\p{Extended_Pictographic}/u) || [""])[0],
      resumo: (document.querySelector("[data-nfe-resumo]") || {}).textContent, largo: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  checa(m.n === 8, `${rot}: esperava 8 linhas (uma por CNPJ), veio ${m.n}`);
  checa(m.sinais.join(",") === "vermelho,vermelho,amarelo,amarelo,verde,verde,verde,desligado", `${rot}: ordem dos sinais: ${m.sinais.join(",")}`);
  checa(/2 com erro · 2 em atenção · 3 consultando · 1 desligado/.test(m.resumo || ""), `${rot}: resumo da janela: ${m.resumo}`);
  checa(/Delivery.*2º CNPJ.*Nenhuma consulta há 5 h/.test(m.txt[0] || ""), `${rot}: 2º CNPJ em vermelho deveria dizer "Nenhuma consulta há 5 h": ${m.txt[0]}`);
  checa(/certificado ou SSL/.test(m.txt[1] || ""), `${rot}: erro de certificado em vermelho: ${m.txt[1]}`);
  checa(/cStat 656/.test(m.txt[2] || "") && /Último cStat 656/.test(m.txt[2] || ""), `${rot}: 656 em amarelo: ${m.txt[2]}`);
  checa(/3 notas aguardando o XML/.test(m.txt[3] || "") && /Aguardando XML 3/.test(m.txt[3] || ""), `${rot}: notas aguardando XML em amarelo: ${m.txt[3]}`);
  checa(/Filial.*2º CNPJ/.test(m.txt[6] || ""), `${rot}: 2º CNPJ em verde: ${m.txt[6]}`);
  checa(/11\.222\.333\/0001-81/.test(m.txt[0] || ""), `${rot}: o CNPJ deveria aparecer formatado: ${m.txt[0]}`);
  checa(m.estados.join("|") === "Parou ou com erro|Parou ou com erro|Atenção|Atenção|Consultando|Consultando|Consultando|Desligado", `${rot}: nome do estado em cada linha: ${m.estados.join("|")}`);
  checa(!m.emoji, `${rot}: a janela não pode ter emoji: ${m.emoji}`);
  checa(/Desligado.*Integração desligada/.test(m.txt[7] || ""), `${rot}: desligado deveria ser cinza com o motivo: ${m.txt[7]}`);
  checa(!m.largo, `${rot}: rolagem lateral com a janela aberta`);
  await pag.screenshot({ path: join(PRINTS, `nfe-saude-${largura}.png`) });

  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${rot}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const largura of [1280, 390]) await rodar(largura);
await nav.close();
srv.close();
if (falhas.length) { console.error("nfe-saude: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`nfe-saude: ok (prints em ${PRINTS})`);
