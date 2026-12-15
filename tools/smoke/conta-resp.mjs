// Teste da aba Configurações → Conta (#378, parte de #79): os dados são do restaurante (responsável pela conta), não de quem
// está logado. O texto "Suas informações" some, o subtítulo diz de quem são os dados e os campos de pessoa (nome, e-mail,
// telefone, CPF, nascimento) ficam sob o rótulo "Responsável pela conta". Editar um campo grava exatamente as mesmas chaves
// do bloco `conta` de antes (só o valor editado muda). Em 390 px nada estoura a tela.
// Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node conta-resp.mjs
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

const ROTULOS = ["Nome completo", "E-mail", "Telefone", "CPF", "Data de nascimento"];
for (const [largura, toque] of [[1280, false], [390, true]]) {
  const rot = `${largura} px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: toque, isMobile: toque });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: restaurante fictício completo (tools/preview_mock.js), com o responsável "Sócio 1"
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && typeof viewConta === "function");
  await pag.evaluate(() => { go("conta"); contaTab = "conta"; viewConta(); });
  await pag.waitForTimeout(400);
  const e = await pag.evaluate(() => {
    const v = document.getElementById("view"), d = v.querySelector("[data-conta-desc]"), r = v.querySelector("[data-conta-resp]");
    const rotResp = r ? [...r.querySelectorAll("label")].map((l) => l.textContent.trim()) : [];
    return { texto: v.textContent.replace(/\s+/g, " "), desc: d ? d.textContent.replace(/\s+/g, " ") : "",
      titulo: r ? (r.firstElementChild || {}).textContent : "", rotResp,
      restFora: !!r && ![...r.querySelectorAll("label")].some((l) => /Nome do restaurante/.test(l.textContent)),
      rolaLado: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  checa(!e.texto.includes("Suas informações"), `${rot}: o texto "Suas informações" ainda aparece na aba Conta`);
  checa(/são do restaurante, não de quem está logado/.test(e.desc), `${rot}: o subtítulo não diz que os dados são do restaurante (${e.desc})`);
  checa(e.titulo && e.titulo.trim() === "Responsável pela conta", `${rot}: falta o rótulo "Responsável pela conta" sobre os campos de pessoa (${e.titulo})`);
  for (const l of ROTULOS) checa(e.rotResp.includes(l), `${rot}: o campo "${l}" não está sob "Responsável pela conta"`);
  checa(e.restFora, `${rot}: o nome do restaurante não deveria ficar sob "Responsável pela conta"`);
  checa(!e.rolaLado, `${rot}: a página rola para o lado`);

  // Gravação: editar o nome do responsável muda só esse valor; as chaves do bloco `conta` são as mesmas de antes.
  const antes = await pag.evaluate(() => JSON.parse(JSON.stringify(DB.conta)));
  const campo = pag.locator("[data-conta-resp] .field", { hasText: "Nome completo" }).locator("input");
  await campo.fill("Sócio 2");
  await pag.waitForTimeout(300);
  const depois = await pag.evaluate(() => JSON.parse(JSON.stringify(DB.conta)));
  const chA = Object.keys(antes).sort().join(","), chD = Object.keys(depois).sort().join(",");
  checa(chA === chD || chD === [...new Set([...Object.keys(antes), "nome"])].sort().join(","), `${rot}: o bloco conta ganhou ou perdeu chaves (${chA} → ${chD})`);
  checa(depois.nome === "Sócio 2", `${rot}: o nome digitado não foi para DB.conta.nome (${depois.nome})`);
  for (const k of Object.keys(antes)) if (k !== "nome") checa(JSON.stringify(antes[k]) === JSON.stringify(depois[k]), `${rot}: a chave conta.${k} mudou sem ser editada`);

  if (largura === 390) { await campo.fill(antes.nome || ""); await pag.evaluate(() => scrollTo(0, 0)); await pag.screenshot({ path: join(PRINTS, "conta-resp-390.png") }); }
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("conta-resp: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`conta-resp: ok (print em ${PRINTS})`);
