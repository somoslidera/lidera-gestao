// Atalho "Informar vencimento" para a parcela sem data (#279), contra o restaurante fictício do preview (_site/, sem banco):
//  - Fluxo de Caixa: o aviso do topo tem o botão "Informar vencimento", que abre a janela "Editar nota" (onde ficam as Parcelas);
//  - o selo "sem data" da linha também abre a nota;
//  - Lançamentos → lápis ("Editar lançamento"): essa janela não tem as parcelas, então mostra o aviso com o mesmo botão;
//    lançamento sem parcela sem data não mostra o aviso;
//  - sem permissão de nota (fin_nota), o botão vira "Ver a nota" e leva a Lançamentos, sem abrir a janela de edição;
//  - salvar a nota pela janela certa continua barrado enquanto falta a data (#295).
// Sem erro de JS e sem chamada ao banco. 1280 e 390 px. Print em prints/venc-informar-390.png.
//
//   python3 ../preview_build.py && node venc-informar.mjs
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
const titulo = (pag) => pag.evaluate(() => ((document.querySelector(".modal-head h3") || {}).textContent || "").trim());

async function abrirFluxo(pag) {
  await pag.evaluate(() => { closeModal(); finTab = "fluxo"; go("financeiro"); });
  await pag.waitForTimeout(300);
  await pag.evaluate(() => { const h = hojeISO(); finDe = diasSoma(h, -30); finAte = diasSoma(h, 30); viewFinanceiro(); fluxoSetVisao("dia"); });
  await pag.waitForTimeout(400);
}

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);

  // 1. Fluxo: botão do aviso abre a nota
  await abrirFluxo(pag);
  const btnAviso = pag.locator(".fx-semdata-aviso .sd-informar");
  checa(await btnAviso.count() === 1, `${largura}: o aviso do Fluxo devia ter 1 botão "Informar vencimento" (achei ${await btnAviso.count()})`);
  if (await btnAviso.count()) {
    checa(/Informar vencimento/.test(await btnAviso.innerText()), `${largura}: rótulo do botão do aviso: ${await btnAviso.innerText()}`);
    const rol = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    checa(rol <= 1, `${largura}: rolagem lateral de ${rol}px no Fluxo`);
    if (mob) {
      await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; const a = document.querySelector(".fx-semdata-aviso"); window.scrollBy(0, a.getBoundingClientRect().top - 160); const v = document.querySelector("#view"); if (v && v.scrollHeight > v.clientHeight) a.scrollIntoView({ block: "center" }); });
      await pag.waitForTimeout(300);
      await pag.screenshot({ path: join(PRINTS, "venc-informar-390.png") });
    }
    await btnAviso.click(); await pag.waitForTimeout(500);
    checa(/^Editar nota/.test(await titulo(pag)), `${largura}: o botão do aviso devia abrir "Editar nota" (abriu "${await titulo(pag)}")`);
    // salvar pela janela certa continua barrado sem a data
    const antes = await pag.evaluate(() => JSON.stringify(DB.lancamentos.find((y) => y.id === "mock-sd-1").liquidacoes));
    await pag.locator(".modal-foot .btn-primary").last().click(); await pag.waitForTimeout(500);
    const depois = await pag.evaluate(() => JSON.stringify(DB.lancamentos.find((y) => y.id === "mock-sd-1").liquidacoes));
    checa(antes === depois && /^Editar nota/.test(await titulo(pag)), `${largura}: salvar a nota sem a data devia continuar barrado`);
  }

  // 2. Fluxo: o selo "sem data" da linha abre a nota
  await abrirFluxo(pag);
  const selo = pag.locator(mob ? "a.fx-semdata" : ".fx-semdata a");
  checa(await selo.count() === 1, `${largura}: o selo "sem data" devia ser um link (achei ${await selo.count()})`);
  if (await selo.count()) {
    await selo.first().scrollIntoViewIfNeeded(); await selo.first().click(); await pag.waitForTimeout(500);
    checa(/^Editar nota/.test(await titulo(pag)), `${largura}: o selo devia abrir "Editar nota" (abriu "${await titulo(pag)}")`);
  }

  // 3. Lápis ("Editar lançamento"): aviso com o botão
  await pag.evaluate(() => { closeModal(); editLancamento("mock-sd-1"); }); await pag.waitForTimeout(400);
  checa(await titulo(pag) === "Editar lançamento", `${largura}: o lápis devia abrir "Editar lançamento"`);
  const avisoEl = pag.locator(".el-semdata-aviso");
  checa(await avisoEl.count() === 1, `${largura}: falta o aviso de parcela sem data na janela do lápis`);
  if (await avisoEl.count()) {
    await avisoEl.locator(".sd-informar").click(); await pag.waitForTimeout(500);
    checa(/^Editar nota/.test(await titulo(pag)), `${largura}: o botão do lápis devia abrir "Editar nota" (abriu "${await titulo(pag)}")`);
  }
  // lançamento sem parcela sem data: sem aviso
  const outro = await pag.evaluate(() => { closeModal(); const l = DB.lancamentos.find((y) => y.id !== "mock-sd-1" && !ehNotaGratis(y) && !semDataDe(y)); editLancamento(l.id); return !!document.querySelector(".el-semdata-aviso"); });
  checa(outro === false, `${largura}: lançamento sem parcela sem data não devia ter o aviso`);

  // 4. Sem permissão de nota: "Ver a nota" leva a Lançamentos, sem abrir a edição
  const semPerm = await pag.evaluate(() => {
    const orig = window.podeFinNota; window.podeFinNota = () => false;
    try { closeModal(); editLancamento("mock-sd-1"); const b = document.querySelector(".el-semdata-aviso .sd-informar"); const rot = b ? b.textContent.trim() : "(sem botão)";
      if (b) b.click(); const t = ((document.querySelector(".modal-head h3") || {}).textContent || "").trim(); return { rot, t, tab: finTab };
    } finally { window.podeFinNota = orig; }
  });
  await pag.waitForTimeout(300);
  checa(semPerm.rot === "Ver a nota", `${largura}: sem permissão, o botão devia ser "Ver a nota" (é "${semPerm.rot}")`);
  checa(!/^Editar nota/.test(semPerm.t), `${largura}: sem permissão, não devia abrir "Editar nota"`);

  checa(erros.length === 0, `${largura}: erro de JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${largura}: chamada ao banco: ${banco.join(" | ")}`);
  await ctx.close();
}

try { await rodar(1280); await rodar(390); } finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("venc-informar: ok (1280 e 390 px)");
