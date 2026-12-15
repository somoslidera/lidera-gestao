// Teste do Setor escolhido à mão na ficha técnica (#144), no restaurante fictício (Produção, Bar e mais setores):
// bebida sem ingrediente ligado a setor aparece na previsão de todos os setores; marcar Bar na ficha faz ela aparecer só no Bar;
// limpar volta à maioria dos ingredientes; "Setor em lote" grava dois setores em toda a categoria Bebidas (e só nela);
// setor apagado não quebra a ficha; quem não pode editar ficha não vê o campo nem a ação. Em 1280 e 390 px.
//
//   python3 ../preview_build.py && node fichas-setor.mjs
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
  const mob = largura < 600;
  const L = String(largura);
  const ctx = await nav.newContext({ viewport: { width: largura, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load", timeout: 120000 });   // demo: mock (padrão do preview): restaurante fictício completo
  await pag.waitForTimeout(3000);

  const vinho = await pag.evaluate(() => (Object.values(DB.fichas).find((f) => /^Taça de vinho/i.test(f.nome || "")) || {}).id);
  const feij = await pag.evaluate(() => (Object.values(DB.fichas).find((f) => /^Feijoada completa/i.test(f.nome || "")) || {}).id);
  checa(vinho && feij, `${L}: faltou a bebida sem ingrediente de setor ou a feijoada no restaurante fictício`);
  if (!vinho) { await ctx.close(); return; }
  const noSetor = (id, arm) => pag.evaluate(([i, a]) => estReqNoSetor(i, a), [id, arm]);

  // antes: sem setor e sem ingrediente ligado, aparece em todos
  checa(await noSetor(vinho, "producao") && await noSetor(vinho, "bar"), `${L}: a bebida sem setor devia aparecer em todos os setores`);

  // ---------- campo Setor na edição da ficha ----------
  await pag.evaluate(() => go("fichas"));
  await pag.waitForTimeout(300);
  await pag.evaluate((id) => editFicha(id), vinho);
  await pag.waitForTimeout(400);
  const campo = pag.locator("[data-ficha-setor]");
  checa(await campo.count() === 1, `${L}: a edição da ficha não tem o campo Setor`);
  if (await campo.count()) {
    await campo.locator('input.f_setor[value="bar"]').check();
    if (mob) checa(await pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${L} ficha: rolagem lateral`);
    await pag.getByRole("button", { name: /Atualizar Ficha/ }).click();
    await pag.waitForTimeout(400);
  }
  checa(JSON.stringify(await pag.evaluate((id) => DB.fichas[id].setores, vinho)) === '["bar"]', `${L}: marcar Bar na ficha não gravou ["bar"]`);

  // na tela da Nova requisição: só no Bar
  const previsao = () => pag.evaluate(() => [...document.querySelectorAll("#rq_pratos input[onchange]")].map((e) => (e.getAttribute("onchange").match(/estReqPrato\('[^']+','([^']+)'/) || [])[1]).filter(Boolean));
  await pag.evaluate(() => { estoqueTab = "requisicoes"; go("estoque"); estReqNova(); });
  await pag.waitForTimeout(400);
  await pag.selectOption("#rq_para", "bar");
  await pag.waitForTimeout(300);
  checa((await previsao()).includes(vinho), `${L}: com setor Bar, a bebida não aparece na previsão do Bar`);
  await pag.selectOption("#rq_para", "producao");
  await pag.waitForTimeout(300);
  checa(!(await previsao()).includes(vinho), `${L}: com setor Bar, a bebida ainda aparece na previsão da Produção`);
  checa((await previsao()).includes(feij), `${L}: a feijoada (sem setor, pela maioria) sumiu da Produção`);

  // limpar o setor devolve à dedução (em todos, para esta bebida)
  await pag.evaluate(() => go("fichas"));
  await pag.evaluate((id) => editFicha(id), vinho);
  await pag.waitForTimeout(300);
  await pag.locator('[data-ficha-setor] input.f_setor[value="bar"]').uncheck();
  await pag.getByRole("button", { name: /Atualizar Ficha/ }).click();
  await pag.waitForTimeout(300);
  checa(await noSetor(vinho, "producao") && await noSetor(vinho, "bar"), `${L}: limpar o setor não voltou a bebida para todos os setores`);

  // ---------- Setor em lote: categoria Bebidas → Bar e Salão ----------
  await pag.evaluate(() => go("fichas"));
  await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => /fichasSetorAbrir\(\)/.test(document.querySelector("#topActions").innerHTML)), `${L}: falta a ação "Setor em lote" na lista de fichas`);
  await pag.evaluate(() => fichasSetorAbrir());
  await pag.waitForTimeout(300);
  await pag.selectOption("#fs_cat", "Bebidas");
  await pag.waitForTimeout(300);
  await pag.click("#fs_marcar");
  await pag.waitForTimeout(300);
  await pag.locator('input.fs_arm[value="bar"]').check();
  await pag.locator('input.fs_arm[value="salao"]').check();
  if (mob) checa(await pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${L} lote: rolagem lateral`);
  if (mob) await pag.screenshot({ path: join(PRINTS, "fichas-setor-390.png") });
  await pag.click("#fs_aplicar");
  await pag.waitForTimeout(400);
  const lote = await pag.evaluate(() => {
    const beb = Object.values(DB.fichas).filter((f) => f.cat === "Bebidas"), outras = Object.values(DB.fichas).filter((f) => f.cat !== "Bebidas");
    return { n: beb.length, ok: beb.every((f) => JSON.stringify(f.setores) === '["bar","salao"]'), fora: outras.filter((f) => f.setores && f.setores.length).length };
  });
  checa(lote.n >= 3 && lote.ok, `${L}: lote não gravou Bar e Salão em todas as ${lote.n} bebidas`);
  checa(lote.fora === 0, `${L}: lote gravou setor em ${lote.fora} ficha(s) fora da categoria`);
  checa(await noSetor(vinho, "salao") && !(await noSetor(vinho, "producao")), `${L}: depois do lote, a bebida não segue Bar e Salão`);
  if (!mob) await pag.screenshot({ path: join(PRINTS, `fichas-setor-${L}.png`) });

  // Limpar em lote volta à maioria
  await pag.click("#fs_marcar");
  await pag.waitForTimeout(300);
  await pag.click("#fs_limpar");
  await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => Object.values(DB.fichas).every((f) => !f.setores || !f.setores.length)), `${L}: Limpar em lote não tirou o setor`);
  await pag.evaluate(() => closeModal());

  // setor apagado: a ficha volta a se comportar como sem setor e abre sem erro
  const apagado = await pag.evaluate((id) => { DB.fichas[id].setores = ["setor-apagado"]; const r = estReqNoSetor(id, "producao") && estReqNoSetor(id, "bar"); editFicha(id); const ok = !!document.querySelector("[data-ficha-setor]"); closeModal(); delete DB.fichas[id].setores; return r && ok; }, vinho);
  checa(apagado, `${L}: ficha com setor apagado não voltou à regra de sem setor`);

  // quem não pode editar ficha não vê o campo nem a ação
  const semPerm = await pag.evaluate(() => { const a = MEMBRO_PERMS; MEMBRO_PERMS = ["estoque"]; const r = { campo: fichaSetorCampoHTML({}, "ficha"), pode: fichaSetorPode() }; MEMBRO_PERMS = a; return r; });
  checa(semPerm.campo === "" && !semPerm.pode, `${L}: sem acesso a Fichas, o campo Setor ou a ação em lote aparecem`);

  checa(!erros.length, `${L}: erro de JS: ${erros.join(" | ")}`);
  checa(!banco.length, `${L}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) await rodar(w);
await nav.close();
srv.close();
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: setor escolhido na ficha técnica em 1280 e 390 px");
