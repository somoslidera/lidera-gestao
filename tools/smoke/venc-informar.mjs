// Atalho "Informar vencimento" para a parcela sem data (#279), contra o restaurante fictício do preview (_site/, sem banco):
//  - o atalho abre a nota já na janela "Parcelamento" (onde a data se informa);
//  - o selo "sem data" da linha do Fluxo abre o mesmo; ao sair das Parcelas sem informar, a nota mostra o chip vermelho
//    "⚠ 1 sem data" e salvar continua barrado (#295);
//  - Lançamentos → lápis ("Editar lançamento"): essa janela não tem as parcelas, então mostra o aviso com o mesmo botão;
//    lançamento sem parcela sem data não mostra o aviso;
//  - sem permissão de nota (fin_nota), o botão vira "Ver a nota" e leva a Lançamentos, sem abrir a edição;
//  - caminho completo: botão do aviso → informar a data → Concluir → Salvar alterações → a parcela fica com a data
//    e o aviso some do Fluxo.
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
const titulo = (pag) => pag.evaluate(() => { const hs = [...document.querySelectorAll(".modal-head h3")]; return hs.length ? hs[hs.length - 1].textContent.trim() : ""; });
const parcelas = (pag) => pag.evaluate(() => JSON.stringify(DB.lancamentos.find((y) => y.id === "mock-sd-1").liquidacoes.map((q) => q.data || "")));

async function abrirFluxo(pag) {
  await pag.evaluate(() => { closeModal(); closeModal(); finTab = "fluxo"; go("financeiro"); });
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

  // 1. Selo da linha → Parcelamento; sair sem informar → nota com chip vermelho e salvar barrado
  await abrirFluxo(pag);
  const selo = pag.locator(mob ? "a.fx-semdata" : ".fx-semdata a");
  checa(await selo.count() === 1, `${largura}: o selo "sem data" devia ser um link (achei ${await selo.count()})`);
  if (await selo.count()) {
    await selo.first().scrollIntoViewIfNeeded(); await selo.first().click(); await pag.waitForTimeout(500);
    checa(await titulo(pag) === "Parcelamento", `${largura}: o selo devia abrir as Parcelas da nota (abriu "${await titulo(pag)}")`);
    await pag.keyboard.press("Escape"); await pag.waitForTimeout(400);
    checa(/^Editar nota/.test(await titulo(pag)), `${largura}: ao sair das Parcelas devia voltar à "Editar nota" (está em "${await titulo(pag)}")`);
    const chip = pag.locator(".lm-parc-semdata");
    checa(await chip.count() >= 1 && /1 sem data/.test(await chip.first().innerText()), `${largura}: a nota devia mostrar o chip vermelho "⚠ 1 sem data"`);
    const antes = await parcelas(pag);
    await pag.locator(".modal-foot .btn-primary").last().click(); await pag.waitForTimeout(500);
    checa(antes === await parcelas(pag) && /^Editar nota/.test(await titulo(pag)), `${largura}: salvar a nota sem a data devia continuar barrado`);
  }

  // 2. Lápis ("Editar lançamento"): aviso com o botão, que abre as Parcelas
  await pag.evaluate(() => { closeModal(); closeModal(); editLancamento("mock-sd-1"); }); await pag.waitForTimeout(400);
  checa(await titulo(pag) === "Editar lançamento", `${largura}: o lápis devia abrir "Editar lançamento"`);
  const avisoEl = pag.locator(".el-semdata-aviso");
  checa(await avisoEl.count() === 1, `${largura}: falta o aviso de parcela sem data na janela do lápis`);
  if (await avisoEl.count()) {
    await avisoEl.locator(".sd-informar").click(); await pag.waitForTimeout(500);
    checa(await titulo(pag) === "Parcelamento", `${largura}: o botão do lápis devia abrir as Parcelas (abriu "${await titulo(pag)}")`);
  }
  const outro = await pag.evaluate(() => { closeModal(); closeModal(); const l = DB.lancamentos.find((y) => y.id !== "mock-sd-1" && !ehNotaGratis(y) && !semDataDe(y)); editLancamento(l.id); return !!document.querySelector(".el-semdata-aviso"); });
  checa(outro === false, `${largura}: lançamento sem parcela sem data não devia ter o aviso`);

  // 3. Sem permissão de nota: "Ver a nota" leva a Lançamentos, sem abrir a edição
  const semPerm = await pag.evaluate(() => {
    const orig = window.podeFinNota; window.podeFinNota = () => false;
    try { closeModal(); editLancamento("mock-sd-1"); const b = document.querySelector(".el-semdata-aviso .sd-informar"); const rot = b ? b.textContent.trim() : "(sem botão)";
      if (b) b.click(); const hs = [...document.querySelectorAll(".modal-head h3")]; return { rot, t: hs.length ? hs[hs.length - 1].textContent.trim() : "" };
    } finally { window.podeFinNota = orig; }
  });
  await pag.waitForTimeout(300);
  checa(semPerm.rot === "Ver a nota", `${largura}: sem permissão, o botão devia ser "Ver a nota" (é "${semPerm.rot}")`);
  checa(!/^Editar nota|^Parcelamento/.test(semPerm.t), `${largura}: sem permissão, não devia abrir a edição da nota`);

  // 4. Caminho completo pelo botão do aviso: informar a data → Concluir → Salvar alterações
  await abrirFluxo(pag);
  const btnAviso = pag.locator("#toastRoot > .fx-semdata-aviso .av-b");   // #464: o aviso fica na região de avisos, com o botão como ação dele
  checa(await btnAviso.count() === 1, `${largura}: o aviso do Fluxo devia ter 1 botão "Informar vencimento" (achei ${await btnAviso.count()})`);
  if (await btnAviso.count()) {
    checa(/Informar vencimento/.test(await btnAviso.textContent()), `${largura}: rótulo do botão do aviso: ${await btnAviso.textContent()}`);
    const rol = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    checa(rol <= 1, `${largura}: rolagem lateral de ${rol}px no Fluxo`);
    // o aviso pode estar recolhido na etiqueta "+N avisos" e compacto: abre a lista e o detalhe antes de clicar
    if (await pag.evaluate(() => document.querySelector("#toastRoot > .fx-semdata-aviso").classList.contains("av-oc"))) { await pag.locator("#avMais").click(); await pag.waitForTimeout(450); }
    if (await pag.evaluate(() => document.querySelector("#toastRoot > .fx-semdata-aviso").classList.contains("av-min"))) { await pag.locator("#toastRoot > .fx-semdata-aviso .av-c").click(); await pag.waitForTimeout(350); }
    if (mob) await pag.screenshot({ path: join(PRINTS, "venc-informar-390.png") });
    await btnAviso.click(); await pag.waitForTimeout(500);
    checa(await titulo(pag) === "Parcelamento", `${largura}: o botão do aviso devia abrir as Parcelas da nota (abriu "${await titulo(pag)}")`);
    const vazio = pag.locator(".modal input[type=date]");
    const datas = await pag.evaluate(() => [...document.querySelectorAll(".modal input[type=date]")].map((x) => x.value));
    const k = datas.findIndex((v) => !v);
    checa(k >= 0, `${largura}: a janela de Parcelas devia ter a data vazia (${JSON.stringify(datas)})`);
    if (k >= 0) {
      await vazio.nth(k).fill("2027-01-20"); await vazio.nth(k).dispatchEvent("change"); await pag.waitForTimeout(200);
      await pag.locator(".modal-foot .btn-primary").last().click(); await pag.waitForTimeout(400);   // Concluir
      checa(/^Editar nota/.test(await titulo(pag)), `${largura}: Concluir devia voltar à "Editar nota" (está em "${await titulo(pag)}")`);
      checa(await pag.locator(".lm-parc-semdata").count() === 0, `${largura}: com a data informada, o chip não devia ficar vermelho`);
      await pag.locator(".modal-foot .btn-primary").last().click(); await pag.waitForTimeout(600);   // Salvar alterações
      const semVinc = pag.getByRole("button", { name: "Salvar sem vínculo" });   // a compra fictícia não tem produto vinculado: o Flow confirma
      if (await semVinc.count()) { await semVinc.first().click(); await pag.waitForTimeout(600); }
      const depois = JSON.parse(await parcelas(pag));
      checa(depois.length === 2 && depois.every((d) => d), `${largura}: a parcela devia ficar com a data depois de salvar (${JSON.stringify(depois)})`);
      await abrirFluxo(pag);
      await pag.waitForTimeout(300);
      checa(await pag.locator(".fx-semdata-aviso:not(.av-sai)").count() === 0, `${largura}: com a data salva, o aviso do Fluxo devia sumir`);
    }
  }

  checa(erros.length === 0, `${largura}: erro de JS: ${erros.join(" | ")}`);
  checa(banco.length === 0, `${largura}: chamada ao banco: ${banco.join(" | ")}`);
  await ctx.close();
}

try { await rodar(1280); await rodar(390); } finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("venc-informar: ok (1280 e 390 px)");
