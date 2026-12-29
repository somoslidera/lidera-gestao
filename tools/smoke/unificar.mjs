// Teste de Produtos › ⋯ Mais › "Unificar produtos" e do vínculo da nota de outro fornecedor (#496, fase 1), em 1280 e 390 px,
// com o restaurante fictício completo (padrão do preview, que traz "Cream cheese" e "Cream cheese B").
// Roda contra o _site/ (sem banco):
//
//   python3 ../preview_build.py && node unificar.mjs
//
// Confere: a nota do fornecedor do B ("CREAM CHEESE MARCA X 1,2KG") vem vinculada ao "Cream cheese" que já existe; cadastrar
// "cream cheese" na mesma categoria avisa do duplicado e "Usar o existente" abre o cadastro dele; a ação "Unificar produtos" aparece
// para o dono e não para o gerente; a prévia mostra 3 kg a R$ 42,00/kg e a torta que passa a usar o que fica; confirmar unifica,
// tira o B da lista de Produtos e deixa o registro em "Unificações feitas"; un × kg só libera o botão depois da conversão;
// no celular, sem rolagem lateral.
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
const espera = (p, ms = 250) => p.waitForTimeout(ms);
const sobra = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const A = "mock-cream-cheese", B = "mock-cream-cheese-b";

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: restaurante fictício completo (padrão), com o par de Cream cheese
  await espera(pag, 2500);
  const tem = await pag.evaluate(([a, b]) => !!(DB.insumos[a] && DB.insumos[b]), [A, B]);
  checa(tem, `${largura}: a demo não tem o par de Cream cheese`);
  if (!tem) { await ctx.close(); return; }

  // 1. nota do fornecedor do B: vem vinculada ao Cream cheese que já existe
  const nota = await pag.evaluate(() => { flowPreviewMock.notaCream(); const r = (lancDraft || [])[0] || {}; return { ins: r.insumoId, sug: r.insSugerido, desc: r.desc }; });
  checa(nota.ins === A && !nota.sug, `${largura}: a nota de outro fornecedor não vinculou ao Cream cheese existente ${JSON.stringify(nota)}`);
  await espera(pag, 400);
  const chip = await pag.evaluate(() => document.querySelector("#modalRoot")?.textContent || "");
  checa(!chip.includes("outro fornec."), `${largura}: a linha da nota ainda mostra "outro fornec."`);
  await pag.evaluate(() => { lancDraft = []; closeModal(); });

  // 2. aviso de duplicado no cadastro de produto novo
  await pag.evaluate(() => { MEMBRO_PERMS = null; MEMBRO_SUB = null; MEMBRO_NIVEL = ""; insumoFiltro = "Todos"; buscaProd = ""; go("insumos"); editInsumo(); });
  await espera(pag, 300);
  await pag.evaluate(() => { document.getElementById("i_nome").value = "cream cheese";
    const g = document.getElementById("i_grupo"); if (g) { g.value = "CMV"; g.dispatchEvent(new Event("change")); }
    const s = document.getElementById("i_sub"); if (s && ![...s.options].some((o) => o.value === "Laticínios")) s.insertAdjacentHTML("beforeend", "<option>Laticínios</option>");
    if (s) s.value = "Laticínios"; saveInsumo(""); });
  await espera(pag, 300);
  const dup = await pag.evaluate(() => (document.querySelector("#uxConfirm") || {}).textContent || "");
  checa(/Já existe "Cream cheese"/.test(dup) && dup.includes("Usar o existente"), `${largura}: sem o aviso de duplicado: ${dup.slice(0, 160)}`);
  if (dup) { await pag.click('#uxConfirm [data-a="1"]'); await espera(pag, 300); }
  const abriu = await pag.evaluate(() => (document.getElementById("i_nome") || {}).value);
  checa(abriu === "Cream cheese", `${largura}: "Usar o existente" não abriu o cadastro do Cream cheese (${abriu})`);
  const n0 = await pag.evaluate(() => Object.values(DB.insumos).filter((i) => lmNorm(i.nome) === "cream cheese").length);
  checa(n0 === 1, `${largura}: o aviso criou um produto mesmo assim (${n0})`);
  await pag.evaluate(() => closeModal());

  // 3. sem administrador, a ação não aparece
  await pag.evaluate(() => { MEMBRO_PERMS = ["insumos", "estoque"]; MEMBRO_NIVEL = "gerente"; viewInsumos(); });
  checa(await pag.locator("#insUnifBtn").count() === 0, `${largura}: o gerente vê "Unificar produtos"`);
  await pag.evaluate(() => { MEMBRO_PERMS = null; MEMBRO_NIVEL = ""; viewInsumos(); });
  checa(await pag.locator("#insUnifBtn").count() === 1, `${largura}: o dono não vê "Unificar produtos"`);

  // 4. unificar: marca os dois, a prévia mostra o resultado
  await pag.locator("#insUnifBtn").evaluate((b) => b.click());
  await espera(pag, 300);
  await pag.fill("#un_q", "cream");
  await espera(pag, 150);
  await pag.locator(`#un_lista input[value="${A}"]`).check();
  await pag.locator(`#un_lista input[value="${B}"]`).check();
  await espera(pag, 200);
  const prev = await pag.evaluate(() => ({ tot: document.querySelector("[data-unif-total]")?.textContent, cmp: document.querySelector("[data-unif-cmp]")?.textContent,
    rec: document.querySelector("[data-unif-prev]")?.textContent || "", ok: !document.getElementById("un_ok").disabled }));
  checa(/^3 kg/.test(prev.tot || "") && /42,00/.test(prev.cmp || "") && prev.rec.includes("Torta de cream cheese") && prev.ok,
    `${largura}: a prévia não mostra 3 kg a R$ 42,00 e a torta ${JSON.stringify(prev)}`);
  if (mob) {
    checa((await sobra(pag)) <= 1, `${largura}: a janela rola na horizontal`);
    await pag.evaluate(() => { const t = document.getElementById("toastRoot"); if (t) t.innerHTML = ""; });
    await pag.screenshot({ path: join(PRINTS, "unificar-390.png") });
  }
  const cedo = await pag.evaluate((b) => !!DB.insumos[b], B);
  checa(cedo, `${largura}: unificou antes de confirmar`);
  await pag.click("#un_ok");
  await espera(pag, 300);
  const conf = await pag.evaluate(() => (document.querySelector("#uxConfirm") || {}).textContent || "");
  checa(conf.includes("Não dá para desfazer"), `${largura}: a confirmação não avisa que não tem desfazer`);
  await pag.click('#uxConfirm [data-a="1"]');
  await espera(pag, 400);
  const dep = await pag.evaluate(([a, b]) => ({ temB: !!DB.insumos[b], saldo: DB.insumos[a].estoqueAtual, torta: JSON.stringify(DB.fichas["mock-ficha-torta-cream"].comps),
    arq: !!(DB.insArquivados && DB.insArquivados[b]), hist: (DB.insUnificacoes || []).length,
    linhaB: [...document.querySelectorAll("#insumosTbody tr")].some((tr) => tr.textContent.includes("Cream cheese B")) }), [A, B]);
  checa(!dep.temB && dep.saldo === 3 && dep.torta === `[["${A}",400]]` && dep.arq && dep.hist === 1 && !dep.linhaB, `${largura}: a unificação não gravou certo ${JSON.stringify(dep)}`);

  // 5. o registro aparece em "Unificações feitas"
  await pag.locator("#insUnifBtn").evaluate((b) => b.click());
  await espera(pag, 300);
  const hist = await pag.evaluate(() => document.querySelector("#un_hist")?.textContent || "");
  checa(hist.includes("Cream cheese B") && hist.includes("→"), `${largura}: "Unificações feitas" sem o registro: ${hist.slice(0, 120)}`);

  // 6. un × kg: só libera com a conversão
  await pag.evaluate(() => { closeModal(); DB.insumos["mock-cc-pote"] = { id: "mock-cc-pote", nome: "Cream cheese pote", cat: "Laticínios", grupo: "CMV", sub: "Laticínios", tipo: "pronto", uni: "un", preco: 60, qtd: 1, fornecedor: "Outro Exemplo", noEstoque: true };
    estMov("entrada", "mock-cc-pote", 2, { custo: 60, origem: "manual" }); insUnifAbrir(); });
  await espera(pag, 300);
  await pag.locator(`#un_lista input[value="${A}"]`).check();
  await pag.locator(`#un_lista input[value="mock-cc-pote"]`).check();
  await espera(pag, 200);
  const sem = await pag.evaluate(() => ({ ok: !document.getElementById("un_ok").disabled, erro: document.querySelector("[data-unif-erro]")?.textContent || "" }));
  checa(!sem.ok && /1 un/.test(sem.erro), `${largura}: un × kg liberou sem a conversão ${JSON.stringify(sem)}`);
  await pag.fill("#un_f_mock-cc-pote", "1,2");
  await espera(pag, 200);
  const com = await pag.evaluate(() => ({ ok: !document.getElementById("un_ok").disabled, tot: document.querySelector("[data-unif-total]")?.textContent }));
  checa(com.ok && /^5,4 kg/.test(com.tot || ""), `${largura}: com "1 un = 1,2 kg" não liberou ou não converteu ${JSON.stringify(com)}`);
  if (mob) checa((await sobra(pag)) <= 1, `${largura}: a janela com a conversão rola na horizontal`);

  checa(!erros.length, `${largura}: erros de JS: ${erros.join(" | ").slice(0, 300)}`);
  checa(!banco.length, `${largura}: chamou o banco: ${banco[0]}`);
  await ctx.close();
}

try {
  for (const w of [1280, 390]) await rodar(w);
} finally {
  await nav.close();
  srv.close();
}
if (falhas.length) { console.log("FALHOU unificar:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("OK unificar: nota de outro fornecedor vincula, aviso de duplicado, Unificar produtos (prévia, confirmação, arquivo, registro e conversão un × kg) em 1280 e 390 px");
