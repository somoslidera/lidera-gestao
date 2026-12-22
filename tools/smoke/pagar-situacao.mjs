// Contas a Pagar e a Receber (#491): alternador de Situação (Em aberto, padrão · Pagas · Todas), na tela de verdade, em 1280 e 390 px:
//   01 abre em Em aberto: nenhuma linha com baixa; 02 Pagas: só com baixa; 03 Todas: as duas; 04 a escolha fica por pessoa (volta ao reabrir a tela);
//   05 os indicadores do topo dizem a situação no rótulo; 06 Contas a Receber usa o mesmo componente. Sem rolagem lateral, sem erro de JS, sem banco.
//   python3 ../preview_build.py && node pagar-situacao.mjs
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);
  const L = largura;
  const rolagem = async (onde) => { const r = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); checa(r <= 1, `${L} ${onde}: rolagem lateral de ${r}px`); };
  const conta = () => pag.evaluate(() => { const bs = [...document.querySelectorAll("#cpLista .icon-btn")].map((b) => b.textContent.trim()).filter((t) => /^[✓○] (Pago|Recebido)$/.test(t)); return { feitas: bs.filter((t) => t[0] === "✓").length, abertas: bs.filter((t) => t[0] === "○").length }; });
  const sit = async (rot) => { await pag.locator("#cpSit .subabas button", { hasText: rot }).click(); await pag.waitForTimeout(350); };
  const ativo = async () => (await pag.locator("#cpSit .subabas button.on").innerText()).trim();

  for (const [aba, pago, feito] of [["pagar", "Pagas", "Pago"], ["receber", "Recebidas", "Recebido"]]) {
    await pag.evaluate(() => { try { Object.keys(localStorage).filter((k) => k.startsWith("flow_cp_sit_")).forEach((k) => localStorage.removeItem(k)); } catch (e) {} });
    await pag.evaluate((a) => { go("financeiro"); finTab = a; finPerEscolhe("tudo"); viewFinanceiro(); }, aba);
    await pag.waitForTimeout(500);
    checa(await ativo() === "Em aberto", `${L} ${aba}: deveria abrir em "Em aberto" (veio "${await ativo()}")`);
    let c = await conta();
    checa(c.abertas > 0 && c.feitas === 0, `${L} ${aba}: Em aberto deveria mostrar só contas sem baixa (${JSON.stringify(c)})`);
    const kp = await pag.locator("#cpKpis").innerText();
    checa(/em aberto/i.test(kp), `${L} ${aba}: os indicadores não dizem a situação: ${kp.replace(/\n/g, " ")}`);
    await pag.screenshot({ path: join(PRINTS, `pagar-situacao-${aba}-aberto-${largura}.png`) });
    await rolagem(`${aba} em aberto`);
    await sit(pago);
    c = await conta();
    checa(c.feitas > 0 && c.abertas === 0, `${L} ${aba}: ${pago} deveria mostrar só contas com baixa (${JSON.stringify(c)})`);
    checa(new RegExp(pago, "i").test(await pag.locator("#cpKpis").innerText()), `${L} ${aba}: indicadores sem "${pago}"`);
    await sit("Todas");
    c = await conta();
    checa(c.feitas > 0 && c.abertas > 0, `${L} ${aba}: Todas deveria mostrar as duas (${JSON.stringify(c)})`);
    await pag.screenshot({ path: join(PRINTS, `pagar-situacao-${aba}-todas-${largura}.png`) });
    await rolagem(`${aba} todas`);
    // a escolha fica: sai da tela e volta
    await pag.evaluate(() => { finTab = "fluxo"; viewFinanceiro(); }); await pag.waitForTimeout(300);
    await pag.evaluate((a) => { finTab = a; viewFinanceiro(); }, aba); await pag.waitForTimeout(400);
    checa(await ativo() === "Todas", `${L} ${aba}: a escolha "Todas" não ficou guardada (veio "${await ativo()}")`);
    // a pesquisa respeita a situação
    await sit("Em aberto");
    c = await conta();
    checa(c.feitas === 0, `${L} ${aba}: voltou a Em aberto mas ainda mostra contas com baixa`);
  }

  checa(erros.length === 0, `${L}: erro de JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${L}: chamada ao banco: ${banco.join(" | ")}`);
  await ctx.close();
}

try { await rodar(1280); await rodar(390); } finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("pagar-situacao: ok (1280 e 390 px)");
