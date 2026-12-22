// Parâmetros › Estoque e PDV › "Taxa de serviço repassada à equipe (%)" (#303): grava fin.servicoRepassePct
// (padrão 90) e só admin/consultor da Lidera (ADMIN_MODE) altera; o dono vê o valor e não edita.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node param-servico.mjs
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
  const cel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, hasTouch: cel });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(1500);
  const abrir = () => pag.evaluate(() => { ADMIN_MODE = false; PERFIL = null; finTab = "param"; paramSec = "estoque"; go("financeiro"); });

  // dono: vê o valor da demo (85) e não tem campo para editar
  await abrir(); await pag.waitForTimeout(400);
  const dono = await pag.evaluate(() => ({ campo: !!document.querySelector("#prm_servico_pct"), txt: document.querySelector("#view").innerText.includes("Taxa de serviço repassada à equipe (%)"), pct: servicoPctDe(), mostra85: document.querySelector("#view").innerText.includes("85%") }));
  checa(dono.txt, `${largura}: falta o rótulo "Taxa de serviço repassada à equipe (%)"`);
  checa(!dono.campo, `${largura}: o dono vê o campo editável`);
  checa(dono.pct === 85 && dono.mostra85, `${largura}: o dono deveria ver o valor 85% da demo (${JSON.stringify(dono)})`);
  const recusa = await pag.evaluate(() => { prmServicoSet("10"); return DB.fin.servicoRepassePct; });
  checa(recusa === 85, `${largura}: o dono conseguiu gravar pelo código (${recusa})`);

  // cliente com ADMIN_MODE também não edita; consultor e admin editam
  const papeis = await pag.evaluate(() => { const r = {}; ADMIN_MODE = true; for (const p of ["cliente", "consultor", "admin"]) { PERFIL = { papel: p }; viewFinanceiro(); r[p] = !!document.querySelector("#prm_servico_pct"); } return r; });
  checa(!papeis.cliente && papeis.consultor && papeis.admin, `${largura}: quem edita está errado (${JSON.stringify(papeis)})`);

  // Lidera edita: grava, salva, persiste ao reabrir
  await pag.evaluate(() => { ADMIN_MODE = true; PERFIL = { papel: "consultor" }; viewFinanceiro(); });
  await pag.waitForTimeout(300);
  const campo = pag.locator("#prm_servico_pct");
  checa(await campo.inputValue() === "85", `${largura}: o campo não abre com 85 (valor da demo)`);
  if (cel) await campo.scrollIntoViewIfNeeded();
  await pag.evaluate(() => document.querySelectorAll("#toastRoot > *").forEach((e) => e.remove()));
  await pag.screenshot({ path: join(PRINTS, `param-servico-${largura}.png`), fullPage: false });
  await campo.fill("70"); await campo.dispatchEvent("change"); await pag.waitForTimeout(250);
  const gravou = await pag.evaluate(() => ({ db: DB.fin.servicoRepassePct, salvo: (JSON.parse(localStorage.getItem(STORE_KEY) || "{}").fin || {}).servicoRepassePct }));
  checa(gravou.db === 70 && gravou.salvo === 70, `${largura}: não gravou 70 (${JSON.stringify(gravou)})`);
  await pag.evaluate(() => { viewFinanceiro(); });
  checa(await pag.locator("#prm_servico_pct").inputValue() === "70", `${largura}: depois de reabrir o campo não mostra 70`);

  // 0 vale (a API não lança despesa); 100 vale; fora da faixa e texto são recusados e o valor antigo fica
  for (const [txt, esperado] of [["0", 0], ["100", 100], ["101", 100], ["-5", 100], ["abc", 100], ["33,5", 33.5]]) {
    await pag.locator("#prm_servico_pct").fill(txt).catch(() => {});
    const v = await pag.evaluate((t) => { prmServicoSet(t); return DB.fin.servicoRepassePct; }, txt);
    checa(v === esperado, `${largura}: "${txt}" deveria deixar ${esperado}, ficou ${v}`);
  }

  // sem valor gravado: aparece o padrão 90
  const padrao = await pag.evaluate(() => { delete DB.fin.servicoRepassePct; const pct = servicoPctDe(); viewFinanceiro(); return { pct, campo: document.querySelector("#prm_servico_pct").value }; });
  checa(padrao.pct === 90 && padrao.campo === "90", `${largura}: sem valor gravado o padrão deveria ser 90 (${JSON.stringify(padrao)})`);

  // a busca de Parâmetros acha a seção por "gorjeta"
  const busca = await pag.evaluate(() => PRM_SECOES.filter((s) => lmNorm(s.nome + " " + s.desc + " " + s.chaves).includes("gorjeta")).map((s) => s.id));
  checa(busca.join() === "estoque", `${largura}: a busca por "gorjeta" não acha Estoque e PDV (${busca})`);

  if (cel) {
    const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    checa(sobra <= 1, `${largura}: a página rola na horizontal (${sobra}px)`);
  }
  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("param-servico: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`param-servico: ok (prints em ${PRINTS})`);
