// Parâmetros › Meios de recebimento (#493): no celular cada meio vira um cartão com os rótulos
// Bandeira/Empresa, Tipo, Taxa % e Recebe visíveis, o ✕ na linha do nome e o detalhe da regra
// ("Cai em…", "Paga toda…") dentro do próprio cartão; no computador o select "Recebe" mostra
// o texto inteiro. Nada muda no que é gravado (DB.fin.meios).
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node param-meios.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json" };
// Altura da lista de meios da demo em 390 px na main de 24/12/2026 (antes da #493), medida com este
// mesmo smoke: do 1º campo de nome até o fim do detalhe do último meio. O critério é cair 30% ou mais.
const ALTURA_ANTES_390 = 1958;   // 6 meios da demo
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
  await pag.evaluate(() => { ADMIN_MODE = false; PERFIL = null; finTab = "param"; paramSec = "recebimento"; go("financeiro"); });
  await pag.waitForTimeout(400);

  // a demo tem 6 meios (5 em "Dias após a venda" e 1 em "Dia da semana")
  const regras = await pag.evaluate(() => meiosRec().map((m) => meioRegra(m)));
  checa(regras.length >= 3, `${largura}: a demo tem só ${regras.length} meio(s)`);

  const medida = await pag.evaluate(() => {
    const cards = [...document.querySelectorAll("#view .meio-card")];
    const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden"; };
    const porCard = cards.map((c) => {
      const rot = [...c.querySelectorAll(".meio-rot")].filter(vis).map((e) => e.textContent.trim());
      const nome = c.querySelector("input[data-meio='nome']"), del = c.querySelector("button[data-meio='del']"), det = c.querySelector(".meio-det");
      const rn = nome && nome.getBoundingClientRect(), rd = del && del.getBoundingClientRect();
      const mesmaLinha = !!(rn && rd) && Math.abs((rn.top + rn.height / 2) - (rd.top + rd.height / 2)) < Math.max(rn.height, rd.height) / 2;
      return { rot, mesmaLinha, detDentro: !!det && c.contains(det) };
    });
    // altura da lista: do topo do 1º cartão ao fim do último detalhe (o mesmo recorte que valia antes, pelos inputs de nome)
    const nomes = [...document.querySelectorAll("#view input[placeholder^='Ex.: Visa']")];
    const dets = [...document.querySelectorAll("#view .meio-det")];
    const topo = nomes.length ? nomes[0].getBoundingClientRect().top : 0;
    const ultimo = cards.length ? cards[cards.length - 1] : (dets.length ? dets[dets.length - 1] : null);
    const fim = ultimo ? ultimo.getBoundingClientRect().bottom : 0;
    // select "Recebe": o texto da opção escolhida cabe no select
    // nenhuma opção do Tipo e do Recebe pode cortar, nem no celular (a pessoa troca e o texto tem de caber)
    const sels = [...document.querySelectorAll("#view select[data-meio='regra'], #view select[data-meio='tipo']")].map((s) => {
      const cv = document.createElement("canvas").getContext("2d"); const cs = getComputedStyle(s);
      cv.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const maior = Math.max(...[...s.options].map((o) => cv.measureText(o.text).width));
      const util = s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 18; // seta do select
      return { campo: s.dataset.meio, maior: Math.ceil(maior), util: Math.floor(util) };
    });
    return { n: cards.length, porCard, altura: Math.round(fim - topo), nomes: nomes.length, sels, sobra: document.documentElement.scrollWidth - window.innerWidth };
  });
  const nMeios = regras.length;
  checa(medida.n === nMeios, `${largura}: esperava ${nMeios} cartões .meio-card, achei ${medida.n}`);
  medida.porCard.forEach((c, i) => {
    checa(c.detDentro, `${largura}: o detalhe da regra do meio ${i + 1} está fora do cartão dele`);
    if (cel) {
      for (const r of ["Bandeira / empresa", "Tipo", "Taxa %", "Recebe"]) checa(c.rot.some((t) => t.toLowerCase() === r.toLowerCase()), `${largura}: meio ${i + 1} sem o rótulo "${r}" (${c.rot.join(", ")})`);
      checa(c.mesmaLinha, `${largura}: o ✕ do meio ${i + 1} não está na linha do nome`);
    }
  });
  // textos longos viram dica (i): o parágrafo do topo e a explicação do "Descontar a taxa" não ficam soltos na tela
  const dicas = await pag.evaluate(() => {
    const v = document.querySelector("#view"), txt = v.innerText;
    const bts = [...v.querySelectorAll(".dica-bt")].map((b) => b.getAttribute("aria-label"));
    const semanal = [...v.querySelectorAll(".meio-card.meio-r-semanal .meio-det .meio-rot")].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.textContent.trim());
    return { soltoTopo: txt.includes("vão se somando numa única linha"), soltoBruta: txt.includes("valor bruto"), bts, semanal };
  });
  checa(!dicas.soltoTopo && !dicas.soltoBruta, `${largura}: texto longo ainda solto na tela (${JSON.stringify(dicas)})`);
  checa(dicas.bts.some((t) => /Meios de recebimento/.test(t)) && dicas.bts.some((t) => /Descontar a taxa/.test(t)), `${largura}: faltam as dicas (i) (${dicas.bts.join(" | ")})`);
  if (cel) checa(["Paga toda", "Vendas até (dias antes)"].every((r) => dicas.semanal.some((t) => t.toLowerCase() === r.toLowerCase())), `${largura}: detalhe do "Dia da semana" sem rótulo nos campos (${dicas.semanal.join(", ")})`);
  medida.sels.forEach((s, i) => checa(s.maior <= s.util, `${largura}: o select "${s.campo}" (${i + 1}º) corta o texto (texto ${s.maior}px, cabe ${s.util}px)`));
  if (cel) {
    checa(medida.sobra <= 1, `${largura}: a página rola na horizontal (${medida.sobra}px)`);
    console.log(`param-meios: altura da lista em 390 px = ${medida.altura}px (${nMeios} meios)`);
    if (nMeios === 6) checa(medida.altura <= ALTURA_ANTES_390 * 0.7, `${largura}: a lista tem ${medida.altura}px; precisava cair 30% de ${ALTURA_ANTES_390}px`);
    else checa(medida.altura <= nMeios * 230, `${largura}: a lista tem ${medida.altura}px para ${nMeios} meios (teto ${nMeios * 230}px)`);
  }

  // gravar continua igual: taxa e prazo vão para DB.fin.meios e para o localStorage
  const iPrazo = regras.indexOf("prazo");
  if (iPrazo >= 0) {
    const card = pag.locator("#view .meio-card").nth(iPrazo);
    const taxa = card.locator("input[data-meio='taxa']");
    await taxa.scrollIntoViewIfNeeded();
    await taxa.fill("3.25"); await taxa.dispatchEvent("change"); await pag.waitForTimeout(250);
    const prazo = pag.locator("#view .meio-card").nth(iPrazo).locator(".meio-det input[type=number]").first();
    await prazo.fill("7"); await prazo.dispatchEvent("change"); await pag.waitForTimeout(250);
    const gravou = await pag.evaluate((i) => { const m = DB.fin.meios[i]; const s = ((JSON.parse(localStorage.getItem(STORE_KEY) || "{}").fin || {}).meios || [])[i] || {}; return { taxa: m.taxa, prazo: m.prazo, staxa: s.taxa, sprazo: s.prazo }; }, iPrazo);
    checa(gravou.taxa === 3.25 && gravou.prazo === 7 && gravou.staxa === 3.25 && gravou.sprazo === 7, `${largura}: taxa/prazo não gravaram (${JSON.stringify(gravou)})`);
  } else checa(false, `${largura}: a demo não tem meio com regra "Dias após a venda"`);

  // a regra "Dia(s) fixo(s) do mês" (fora da demo) também fica dentro do cartão e sem rolagem lateral
  const mensal = await pag.evaluate(() => {
    const i = meiosRec().length - 1; meioSet(i, "regra", "mensal");
    const c = document.querySelectorAll("#view .meio-card")[i];
    return { regra: meioRegra(DB.fin.meios[i]), dentro: !!c && c.classList.contains("meio-r-mensal") && !!c.querySelector(".meio-det") && c.querySelector(".meio-det").textContent.includes("Paga todo dia"), sobra: document.documentElement.scrollWidth - window.innerWidth };
  });
  checa(mensal.regra === "mensal" && mensal.dentro, `${largura}: a regra mensal não ficou dentro do cartão (${JSON.stringify(mensal)})`);
  checa(mensal.sobra <= 1, `${largura}: com a regra mensal a página rola na horizontal (${mensal.sobra}px)`);

  if (cel) {
    await pag.evaluate(() => { document.querySelectorAll("#toastRoot > *").forEach((e) => e.remove()); document.querySelector("#view .meio-card")?.scrollIntoView({ block: "start" }); });
    await pag.waitForTimeout(200);
  }
  await pag.screenshot({ path: join(PRINTS, `param-meios-${largura}.png`), fullPage: false });
  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

try {
  await rodar(1280);
  await rodar(390);
} finally {
  await nav.close();
  srv.close();
}
if (falhas.length) { console.error("param-meios: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`param-meios: ok (prints em ${PRINTS})`);
