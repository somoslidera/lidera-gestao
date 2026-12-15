// Teste da página do prato (#58, 2ª parte): leitura antes de editar.
// - Clicar no nome ou na foto do cartão abre a leitura (não a edição); Editar a partir dela abre a edição de hoje.
// - Foto grande; ficha sem foto mostra o mesmo placeholder da categoria do cartão.
// - Descrição (campo novo, anotação interna da cozinha): editada na ficha e no preparado, aparece na leitura.
// - CMV %, Venda e MC idênticos aos do cartão; produtos da receita e modo de preparo.
// - Prato, preparado e revenda; Imprimir e Duplicar funcionam; quem não pode editar ficha não vê Editar.
// - A descrição não sai na Flow API (GET /v1/fichas devolve só id, nome, categoria, código no PDV e preço).
// - 1280 e 390 px, claro e escuro, sem rolagem lateral. Prints em prints/ficha-ler-*.png.
//
//   python3 ../preview_build.py && node ficha-ler.mjs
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
// Cada Imprimir limpa a folha com um setTimeout(fim,1500). Sem o diálogo (window.print desligado), o timer da impressão
// anterior ainda está pendente e apaga a folha da seguinte se ela vier antes de 1,5 s: falso "não montou a folha" (#164).
// Antes de imprimir de novo, espera a limpeza da anterior.
const impressaoLimpa = (pag) => pag.waitForFunction(() => !/(^|\s)print-/.test(document.body.className), null, { timeout: 5000 });

async function abrir(largura, altura) {
  const movel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: movel, isMobile: movel });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(e.message));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) erros.push("chamada ao banco: " + r.url()); });
  await pag.goto(BASE + "/#/fichas-tecnicas");   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof DB !== "undefined" && Object.keys(DB.fichas || {}).length > 5 && typeof go === "function", null, { timeout: 20000 });
  await pag.waitForTimeout(400);
  await pag.evaluate(() => { go("fichas"); document.documentElement.style.scrollBehavior = "auto"; window.print = () => {};
    ["flowPreviewFaixa", "fsimBtn"].forEach((id) => { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; }); });
  await pag.waitForSelector("#fgrid", { timeout: 10000 });
  await pag.waitForTimeout(600);
  return { ctx, pag, erros };
}
const semRolagemLateral = (pag) => pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const LEITURA = "#modalRoot .fl-corpo";
const leitura = (pag) => pag.evaluate(() => { const c = document.querySelector("#modalRoot .fl-corpo"); if (!c) return null;
  const m = c.closest(".modal"); const mb = m.getBoundingClientRect();
  return { tipo: c.dataset.ler, id: c.dataset.id, img: !!c.querySelector(".fl-hero .fc-foto > img"), heroCls: (c.querySelector(".fl-hero .fc-foto") || {}).className || "",
    num: (c.querySelector(".fc-num") || {}).textContent || "", texto: c.textContent, ings: c.querySelectorAll(".fl-ings li").length, passos: c.querySelectorAll(".fl-passos li").length,
    acoes: [...m.querySelectorAll(".fl-foot [data-acao]")].map((b) => b.dataset.acao), dentro: mb.left >= -1 && mb.right <= innerWidth + 1,
    transborda: [...c.querySelectorAll("*")].some((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > mb.right + 1 || b.left < mb.left - 1); }) }; });

try {
// ---------- 1280×800 ----------
{
  const { ctx, pag, erros } = await abrir(1280, 800);
  const L = "1280px";
  const alvo = await pag.evaluate(() => { const f = Object.values(DB.fichas).find((f) => !fRev(f) && f.foto && (f.descricao || "").trim() && (f.modoPreparo || []).length); return f && { id: f.id, nome: f.nome, desc: f.descricao, passos: f.modoPreparo.length, ings: f.comps.length }; });
  checa(alvo, `${L}: restaurante fictício sem ficha com foto, descrição e modo de preparo`);
  if (alvo) {
    const sel = `#fgrid > [data-id="${alvo.id}"]`;
    const numCartao = await pag.evaluate((s) => document.querySelector(s + " .fc-num").textContent, sel);
    await pag.click(`${sel} .fcard-nm`);
    let r = await leitura(pag);
    checa(r && r.tipo === "ficha" && r.id === alvo.id, `${L}: clicar no nome não abriu a página do prato ${JSON.stringify(r && { tipo: r.tipo, id: r.id })}`);
    checa(await pag.evaluate(() => !document.querySelector("#f_nome")), `${L}: clicar no nome abriu a edição em vez da leitura`);
    if (r) {
      checa(r.img, `${L}: ficha com foto e a leitura não mostra a foto`);
      checa(r.texto.includes(alvo.desc), `${L}: a descrição não aparece na leitura`);
      checa(r.num === numCartao, `${L}: números da leitura diferentes do cartão: "${r.num}" × "${numCartao}"`);
      checa(r.ings === alvo.ings, `${L}: ${r.ings} produtos na leitura, a receita tem ${alvo.ings}`);
      checa(r.passos === alvo.passos, `${L}: ${r.passos} passos na leitura, a ficha tem ${alvo.passos}`);
      checa(["editar", "imprimir", "duplicar"].every((a) => r.acoes.includes(a)), `${L}: leitura sem Editar/Imprimir/Duplicar: ${r.acoes}`);
      checa(r.dentro && !r.transborda, `${L}: leitura vazando da janela`);
      const hero = await pag.evaluate(() => document.querySelector("#modalRoot .fl-hero .fc-foto").getBoundingClientRect().height);
      checa(hero >= 200, `${L}: foto da leitura com ${Math.round(hero)} px de altura (foto principal grande, mínimo 200)`);
    }
    await pag.screenshot({ path: join(PRINTS, "ficha-ler-1280.png") });
    // Imprimir a partir da leitura
    await pag.click(`#modalRoot [data-acao=imprimir]`);
    checa((await pag.evaluate(() => (document.getElementById("printArea") || {}).textContent || "")).includes("FICHA TÉCNICA – " + alvo.nome.toUpperCase()), `${L}: Imprimir na leitura não montou a folha`);
    // Editar a partir da leitura: a edição de hoje, com a descrição no campo novo; salvar grava a descrição
    await pag.click(`#modalRoot [data-acao=editar]`);
    checa(await pag.evaluate((n) => (document.querySelector("#f_nome") || {}).value === n, alvo.nome), `${L}: Editar na leitura não abriu a edição da ficha`);
    checa(await pag.evaluate((d) => (document.querySelector("#f_desc") || {}).value === d, alvo.desc), `${L}: a edição não mostra a descrição gravada`);
    const nova = "Sai com <b>molho</b> à parte";
    await pag.evaluate((d) => { fichaTab("o"); document.querySelector("#f_desc").value = d; saveFicha(draftFichaId); }, nova);
    checa(await pag.evaluate(([id, d]) => DB.fichas[id].descricao === d, [alvo.id, nova]), `${L}: salvar a ficha não gravou a descrição`);
    await pag.click(`${sel} .fc-foto`);
    r = await leitura(pag);
    checa(r && r.tipo === "ficha" && r.texto.includes(nova), `${L}: clicar na foto não abriu a leitura com a descrição nova (escapada)`);
    checa(await pag.evaluate(() => !document.querySelector("#modalRoot .fl-desc b")), `${L}: descrição não passou por esc()`);
    // Duplicar a partir da leitura
    const n0 = await pag.evaluate(() => Object.keys(DB.fichas).length);
    await pag.click(`#modalRoot [data-acao=duplicar]`);
    checa((await pag.evaluate(() => Object.keys(DB.fichas).length)) === n0 + 1 && (await pag.evaluate((n) => !!Object.values(DB.fichas).find((f) => f.nome === n + " (cópia)"), alvo.nome)), `${L}: Duplicar na leitura não criou a cópia`);
    await pag.evaluate(() => closeModal());
  }

  // ficha sem foto: o mesmo placeholder da categoria do cartão
  const semFoto = await pag.evaluate(() => { const f = Object.values(DB.fichas).find((f) => !fRev(f) && !f.foto); return f && f.id; });
  checa(semFoto, `${L}: restaurante fictício sem ficha sem foto`);
  if (semFoto) {
    const s = `#fgrid > [data-id="${semFoto}"]`;
    const ph = await pag.evaluate((s) => { const e = document.querySelector(s + " .fc-foto"); return { cls: e.className, bg: getComputedStyle(e).backgroundImage + getComputedStyle(e).backgroundColor, num: document.querySelector(s + " .fc-num").textContent }; }, s);
    await pag.click(`${s} .fc-foto`);
    const r = await leitura(pag);
    const bg = await pag.evaluate(() => { const e = document.querySelector("#modalRoot .fl-hero .fc-foto"); return e && getComputedStyle(e).backgroundImage + getComputedStyle(e).backgroundColor; });
    checa(r && !r.img && r.heroCls === ph.cls && bg === ph.bg, `${L}: ficha sem foto com placeholder diferente do cartão (${r && r.heroCls} × ${ph.cls})`);
    checa(r && r.num === ph.num, `${L}: números da ficha sem foto diferentes do cartão`);
    await pag.evaluate(() => closeModal());
  }

  // preparado: leitura com o selo, números do cartão, descrição; Editar abre o preparado e grava a descrição
  const prep = await pag.evaluate(() => { const p = Object.values(DB.insumos).find((i) => i.tipo === "preparado" && (i.descricao || "").trim()); return p && { id: p.id, nome: p.nome, desc: p.descricao }; });
  checa(prep, `${L}: restaurante fictício sem preparado com descrição`);
  if (prep) {
    const s = `#fgrid > [data-id="${prep.id}"]`;
    const num = await pag.evaluate((s) => document.querySelector(s + " .fc-num").textContent, s);
    await pag.click(`${s} .fcard-nm`);
    const r = await leitura(pag);
    checa(r && r.tipo === "preparado" && /Preparado/.test(r.texto) && r.texto.includes(prep.desc), `${L}: leitura do preparado sem o selo ou a descrição`);
    checa(r && r.num === num, `${L}: números do preparado diferentes do cartão: "${r && r.num}" × "${num}"`);
    await pag.screenshot({ path: join(PRINTS, "ficha-ler-1280-preparado.png") });
    await impressaoLimpa(pag);
    await pag.click(`#modalRoot [data-acao=imprimir]`);
    checa((await pag.evaluate(() => document.getElementById("printArea").textContent)).includes(prep.nome.toUpperCase()), `${L}: Imprimir do preparado na leitura não montou a folha`);
    await pag.click(`#modalRoot [data-acao=editar]`);
    checa(await pag.evaluate((n) => (document.querySelector("#pp_nome") || {}).value === n, prep.nome), `${L}: Editar na leitura não abriu o preparado`);
    checa(await pag.evaluate((d) => (document.querySelector("#pp_desc") || {}).value === d, prep.desc), `${L}: a edição do preparado não mostra a descrição`);
    await pag.evaluate(() => { document.querySelector("#pp_desc").value = "Nova anotação do preparado"; savePreparado(editingInsId); });
    checa(await pag.evaluate((id) => DB.insumos[id].descricao === "Nova anotação do preparado", prep.id), `${L}: salvar o preparado não gravou a descrição`);
    await pag.evaluate(() => { try { closeModal(); } catch (e) {} });
  }

  // revenda: leitura com o selo e Editar
  const rev = await pag.evaluate(() => { const f = Object.values(DB.fichas).find((f) => fRev(f)); return f && { id: f.id, nome: f.nome }; });
  if (rev) {
    await pag.evaluate(() => viewFichas());
    await pag.click(`#fgrid > [data-id="${rev.id}"] .fcard-nm`);
    const r = await leitura(pag);
    checa(r && r.tipo === "ficha" && /Revenda|Dose/.test(r.texto) && r.acoes.includes("editar"), `${L}: leitura da revenda sem o selo ou sem Editar`);
    await pag.click(`#modalRoot [data-acao=editar]`);
    checa(await pag.evaluate((n) => (document.querySelector("#f_nome") || {}).value === n, rev.nome), `${L}: Editar na leitura da revenda não abriu`);
    await pag.evaluate(() => closeModal());
  } else checa(false, `${L}: restaurante fictício sem ficha de revenda`);

  // quem não pode editar ficha não vê Editar (mesma regra do resto da tela: acesso "fichas")
  const semEditar = await pag.evaluate((id) => { const antes = MEMBRO_PERMS; MEMBRO_PERMS = ["estoque"]; try { fichaLer(id); return !document.querySelector("#modalRoot [data-acao=editar]") && !!document.querySelector("#modalRoot [data-acao=imprimir]"); } finally { MEMBRO_PERMS = antes; closeModal(); } }, alvo && alvo.id);
  checa(semEditar, `${L}: sem acesso a Fichas Técnicas e o botão Editar aparece na leitura`);

  // modular continua abrindo a edição (fora do escopo)
  checa(await pag.evaluate(() => { const c = document.querySelector('#fgrid > [data-tipo="modular"] .fc-foto'); return !c || /editModular/.test(c.getAttribute("onclick")); }), `${L}: foto da ficha modular não abre mais a edição`);

  // a descrição não vai para integração de venda: a Flow API lista as fichas com campos escolhidos, sem a descrição
  const api = await readFile(resolve(AQUI, "../../supabase/functions/flow-api/index.ts"), "utf8");
  const linha = api.split("\n").find((l) => /rota === "\/v1\/fichas"/.test(l)) ? api.slice(api.indexOf('rota === "/v1/fichas"'), api.indexOf('rota === "/v1/fichas"') + 600) : "";
  checa(linha && !/descricao/.test(linha) && /codigo_pdv/.test(linha), `${L}: GET /v1/fichas da Flow API mudou de forma; confira se a descrição não sai`);

  checa(await semRolagemLateral(pag), `${L}: rolagem lateral`);
  checa(!erros.length, `${L}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

// ---------- claro e escuro, 1280 e 390 px ----------
for (const [largura, altura] of [[390, 844], [1280, 800]]) {
  const { ctx, pag, erros } = await abrir(largura, altura);
  for (const [nome, escuro] of [["claro", false], ["escuro", true]]) {
    const L = `${largura}px ${nome}`;
    await pag.evaluate((d) => { document.body.classList.toggle("dark", d); viewFichas(); }, escuro);
    const id = await pag.evaluate(() => { const f = Object.values(DB.fichas).find((f) => !fRev(f) && f.foto && (f.descricao || "").trim()); return f.id; });
    const sel = `#fgrid > [data-id="${id}"] .fcard-nm`;
    if (largura < 600) await pag.tap(sel); else await pag.click(sel);
    await pag.waitForSelector(LEITURA, { timeout: 5000 });
    await pag.waitForTimeout(250);
    const r = await leitura(pag);
    checa(r && r.dentro && !r.transborda, `${L}: leitura vazando da janela`);
    checa(await semRolagemLateral(pag), `${L}: rolagem lateral com a leitura aberta`);
    const f = await pag.evaluate(() => { const b = document.querySelector("#modalRoot .fl-corpo .fc-cel b"); const s = getComputedStyle(b); return { serifa: /Fraunces|serif/i.test(s.fontFamily.replace(/sans-serif/gi, "")), tab: /tabular-nums/.test(s.fontVariantNumeric) }; });
    checa(!f.serifa && f.tab, `${L}: número da leitura fora da fonte dos números`);
    if (largura < 600) {
      const alvos = await pag.evaluate(() => [...document.querySelectorAll("#modalRoot .fl-foot .btn")].map((b) => b.getBoundingClientRect().height));
      checa(alvos.length >= 3 && Math.min(...alvos) >= 38, `${L}: botões da leitura com área de toque pequena (${alvos.map(Math.round)})`);
    }
    if (largura < 600 && nome === "claro") await pag.screenshot({ path: join(PRINTS, "ficha-ler-390.png") });
    else await pag.screenshot({ path: join(PRINTS, `ficha-ler-${largura}${nome === "claro" ? "" : "-" + nome}.png`) });
    await pag.evaluate(() => closeModal());
  }
  checa(!erros.length, `${largura}px: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

} catch (e) { falhas.push("o teste parou: " + String(e.message || e).split("\n")[0]); }
await nav.close(); srv.close();
if (falhas.length) { console.log(`ficha-ler: FALHOU (${falhas.length})\n - ` + falhas.join("\n - ")); process.exit(1); }
console.log(`ficha-ler: ok (prints em ${PRINTS})`);
