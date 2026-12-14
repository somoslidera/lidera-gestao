// Teste da grade de Fichas Técnicas (#58): cartão compacto com foto do prato.
// - 1280×800: pelo menos 6 cartões de ficha inteiros sem rolar (antes cabiam 4); 3 a 4 colunas.
// - Ficha com foto mostra a foto; sem foto, o placeholder colorido pela categoria.
// - CMV %, Venda e MC no cartão, com os mesmos valores do cálculo de hoje (balcão: metricasFicha().balcao).
// - 1º cartão "+ Nova ficha" (e "+ Novo preparado" no filtro Preparado), que abre a edição.
// - Editar e o menu ⋯ (Duplicar, Imprimir, Excluir) funcionam na ficha comum, no preparado e na revenda.
// - Busca por nome e filtro continuam funcionando.
// - Critério da #83 para as fichas (coberto aqui por causa do PR #116): em 1024 px, ficha com 2 selos (Revenda + CMV)
//   fica com o nome de pelo menos 140 px de largura, e nenhum selo passa da borda do cartão.
// - 390 px: 1 coluna, sem rolagem lateral; claro, escuro e os 3 temas opcionais sem número vazando do cartão.
// Prints em prints/fichas-grade-*.png.
//
//   python3 ../preview_build.py && node fichas-grade.mjs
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
// cartões de ficha/preparado/modular da grade (o "+ Nova ficha" não tem data-nome)
const CARTOES = `[...document.querySelectorAll('#fgrid > [data-nome]')].filter(e=>e.offsetParent)`;

try {
// ---------- 1280×800: quantos cabem, colunas, foto x placeholder, números, ações ----------
{
  const { ctx, pag, erros } = await abrir(1280, 800);
  const L = "1280px";
  const med = await pag.evaluate(`(()=>{const cs=${CARTOES};const vh=innerHeight;
    const inteiros=cs.filter(e=>{const b=e.getBoundingClientRect();return b.top>=0&&b.bottom<=vh;}).length;
    const tops=new Set([...document.querySelectorAll('#fgrid > *')].slice(0,8).map(e=>Math.round(e.getBoundingClientRect().top)));
    const col=[...document.querySelectorAll('#fgrid > *')].filter(e=>Math.round(e.getBoundingClientRect().top)===Math.round(document.querySelector('#fgrid > *').getBoundingClientRect().top)).length;
    return {inteiros,col,primeiro:(document.querySelector('#fgrid > *')||{}).className||''};})()`);
  checa(med.inteiros >= 6, `${L}: só ${med.inteiros} cartões de ficha inteiros sem rolar (pedido: 6 ou mais)`);
  checa(med.col >= 3 && med.col <= 4, `${L}: ${med.col} colunas na grade (pedido: 3 a 4)`);
  checa(/fc-nova/.test(med.primeiro), `${L}: o 1º cartão da grade não é "+ Nova ficha" (${med.primeiro})`);
  await pag.screenshot({ path: join(PRINTS, "fichas-grade-1280.png") });

  // foto x placeholder e números (mesmos de metricasFicha().balcao)
  const cart = await pag.evaluate(() => [...document.querySelectorAll("#fgrid > [data-id]")].filter((e) => DB.fichas[e.dataset.id]).map((e) => {
    const f = DB.fichas[e.dataset.id]; const m = metricasFicha(f).balcao; const img = e.querySelector(".fc-foto > img:not(.fc-ilus)");   // foto própria (a ilustrativa da #271 é outra coisa)
    return { nome: f.nome, temFoto: !!f.foto, img: !!img, carregou: !!(img && img.complete && img.naturalWidth > 0), ph: !!e.querySelector(".fc-ph, .fc-ico"),
      txt: (e.querySelector(".fc-num") || {}).textContent || "", cmv: m.preco > 0 ? fmtPct(m.cmv) : "sem preço", venda: m.preco > 0 ? fmtBRL(m.preco) : "—", mc: m.preco > 0 ? fmtBRL(m.mc) : "—" };
  }));
  checa(cart.length >= 10, `${L}: só ${cart.length} cartões de ficha na grade`);
  const comFoto = cart.filter((c) => c.temFoto), semFoto = cart.filter((c) => !c.temFoto);
  checa(comFoto.length >= 3 && semFoto.length >= 3, `${L}: o restaurante fictício precisa de fichas com e sem foto (${comFoto.length} com, ${semFoto.length} sem)`);
  comFoto.forEach((c) => checa(c.img && c.carregou && !c.ph, `${L}: "${c.nome}" tem foto e o cartão não mostra (img ${c.img}, carregou ${c.carregou})`));
  semFoto.forEach((c) => checa(!c.img && c.ph, `${L}: "${c.nome}" sem foto e o cartão não mostra o placeholder`));
  cart.forEach((c) => checa(c.txt.includes(c.cmv) && c.txt.includes(c.venda) && c.txt.includes(c.mc), `${L}: "${c.nome}" com números diferentes do cálculo: "${c.txt}" × CMV ${c.cmv} · Venda ${c.venda} · MC ${c.mc}`));
  // placeholder: cor pela categoria (mesma categoria = mesma cor; há mais de uma cor)
  const cores = await pag.evaluate(() => { const o = {}; document.querySelectorAll("#fgrid .fc-ph").forEach((e) => { const card = e.closest("[data-id]"); const it = DB.fichas[card.dataset.id] || DB.insumos[card.dataset.id] || (DB.modulares || {})[card.dataset.id]; const c = (it && it.cat) || "—"; (o[c] = o[c] || new Set()).add(getComputedStyle(e).backgroundImage); }); return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v]])); });
  checa(Object.values(cores).every((v) => v.length === 1), `${L}: placeholder com cores diferentes na mesma categoria`);
  checa(new Set(Object.values(cores).map((v) => v[0])).size >= 2, `${L}: placeholder com uma cor só para todas as categorias`);

  // "+ Nova ficha" abre a edição em branco
  await pag.click("#fgrid > .fc-nova");
  checa(await pag.evaluate(() => !!document.querySelector("#f_nome") && document.querySelector("#f_nome").value === ""), `${L}: "+ Nova ficha" não abriu a ficha em branco`);
  await pag.evaluate(() => closeModal());

  // Editar
  const alvo = await pag.evaluate(() => { const f = Object.values(DB.fichas).find((f) => !fRev(f) && f.precoVenda > 0 && f.foto); return { id: f.id, nome: f.nome }; });
  const sel = `#fgrid > [data-id="${alvo.id}"]`;
  await pag.click(`${sel} .fc-edit`);
  checa(await pag.evaluate((n) => (document.querySelector("#f_nome") || {}).value === n, alvo.nome), `${L}: Editar não abriu a ficha "${alvo.nome}"`);
  await pag.evaluate(() => closeModal());

  // ⋯ abre o menu com Duplicar, Imprimir e Excluir, dentro da tela
  await pag.click(`${sel} .fc-mais`);
  const menu = await pag.evaluate((s) => { const m = document.querySelector(s + " .dd.open .dd-menu"); if (!m) return null; const b = m.getBoundingClientRect(); return { acoes: [...m.querySelectorAll("[data-acao]")].map((x) => x.dataset.acao), dentro: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth }; }, sel);
  checa(menu && ["duplicar", "imprimir", "excluir"].every((a) => menu.acoes.includes(a)), `${L}: menu ⋯ sem Duplicar/Imprimir/Excluir: ${JSON.stringify(menu)}`);
  checa(menu && menu.dentro, `${L}: menu ⋯ sai da tela`);
  await pag.screenshot({ path: join(PRINTS, "fichas-grade-1280-menu.png") });
  // Imprimir: a folha da ficha (sem abrir o diálogo)
  await pag.click(`${sel} .dd-menu [data-acao=imprimir]`);
  const folha = await pag.evaluate(() => (document.getElementById("printArea") || {}).textContent || "");
  checa(folha.includes("FICHA TÉCNICA – " + alvo.nome.toUpperCase()), `${L}: Imprimir não montou a folha da ficha "${alvo.nome}"`);
  // Duplicar
  const n0 = await pag.evaluate(() => Object.keys(DB.fichas).length);
  await pag.click(`${sel} .fc-mais`); await pag.click(`${sel} .dd-menu [data-acao=duplicar]`);
  const dup = await pag.evaluate((n) => Object.values(DB.fichas).find((f) => f.nome === n + " (cópia)"), alvo.nome);
  checa(dup && (await pag.evaluate(() => Object.keys(DB.fichas).length)) === n0 + 1, `${L}: Duplicar não criou a cópia`);
  checa(dup && dup.foto, `${L}: a cópia não levou a foto`);
  // Excluir a cópia: pede confirmação; Cancelar não apaga; Confirmar apaga
  const selD = `#fgrid > [data-id="${dup && dup.id}"]`;
  await pag.click(`${selD} .fc-mais`); await pag.click(`${selD} .dd-menu [data-acao=excluir]`);
  checa(await pag.isVisible("#uxConfirm"), `${L}: Excluir não pediu confirmação`);
  await pag.waitForTimeout(450); await pag.click('#uxConfirm [data-a="0"]');
  checa(await pag.evaluate((id) => !!DB.fichas[id], dup && dup.id), `${L}: Cancelar no Excluir apagou a ficha`);
  await pag.click(`${selD} .fc-mais`); await pag.click(`${selD} .dd-menu [data-acao=excluir]`);
  await pag.waitForTimeout(450); await pag.click('#uxConfirm [data-a="1"]');
  checa(await pag.evaluate((id) => !DB.fichas[id] && !document.querySelector(`#fgrid > [data-id="${id}"]`), dup && dup.id), `${L}: Excluir não apagou a cópia`);

  // revenda: Excluir avisa (é espelho do produto) e não apaga; Duplicar e Imprimir funcionam
  const rev = await pag.evaluate(() => { const f = Object.values(DB.fichas).find((f) => fRev(f)); return f && { id: f.id, nome: f.nome }; });
  checa(rev, `${L}: restaurante fictício sem ficha de revenda`);
  if (rev) {
    const sR = `#fgrid > [data-id="${rev.id}"]`;
    checa(await pag.evaluate((s) => /Revenda|Dose/.test(document.querySelector(s + " .fc-selos").textContent), sR), `${L}: revenda sem o selo`);
    await pag.click(`${sR} .fc-mais`); await pag.click(`${sR} .dd-menu [data-acao=excluir]`);
    checa(await pag.evaluate((id) => !!DB.fichas[id] && !document.getElementById("uxConfirm"), rev.id), `${L}: Excluir na revenda apagou ou pediu confirmação (deveria só avisar)`);
    await impressaoLimpa(pag);
    await pag.click(`${sR} .fc-mais`); await pag.click(`${sR} .dd-menu [data-acao=imprimir]`);
    checa((await pag.evaluate(() => document.getElementById("printArea").textContent)).includes(rev.nome.toUpperCase()), `${L}: Imprimir da revenda não montou a folha`);
    await pag.click(`${sR} .fc-edit`);
    checa(await pag.evaluate(() => !!document.querySelector("#f_nome")), `${L}: Editar na revenda não abriu`);
    await pag.evaluate(() => closeModal());
  }

  // preparado: selo, Editar, Imprimir, Duplicar e Excluir (com confirmação, cancelado)
  const prep = await pag.evaluate(() => { const p = Object.values(DB.insumos).find((i) => i.tipo === "preparado" && i.foto) || Object.values(DB.insumos).find((i) => i.tipo === "preparado"); return p && { id: p.id, nome: p.nome, foto: !!p.foto }; });
  checa(prep, `${L}: restaurante fictício sem preparado`);
  if (prep) {
    const sP = `#fgrid > [data-id="${prep.id}"]`;
    checa(await pag.evaluate((s) => /Preparado/.test(document.querySelector(s + " .fc-selos").textContent), sP), `${L}: preparado sem o selo "Preparado"`);
    checa(!prep.foto || (await pag.evaluate((s) => !!document.querySelector(s + " .fc-foto img"), sP)), `${L}: preparado com foto e o cartão não mostra`);
    await pag.click(`${sP} .fc-edit`);
    checa(await pag.evaluate((n) => (document.querySelector("#pp_nome") || {}).value === n, prep.nome), `${L}: Editar não abriu o preparado`);
    await pag.evaluate(() => closeModal());
    await impressaoLimpa(pag);
    await pag.click(`${sP} .fc-mais`); await pag.click(`${sP} .dd-menu [data-acao=imprimir]`);
    checa((await pag.evaluate(() => document.getElementById("printArea").textContent)).includes(prep.nome.toUpperCase()), `${L}: Imprimir do preparado não montou a folha`);
    const ni = await pag.evaluate(() => Object.keys(DB.insumos).length);
    await pag.click(`${sP} .fc-mais`); await pag.click(`${sP} .dd-menu [data-acao=duplicar]`);
    await pag.waitForTimeout(200); await pag.evaluate(() => { try { closeModal(); } catch (e) {} });
    checa((await pag.evaluate(() => Object.keys(DB.insumos).length)) === ni + 1, `${L}: Duplicar do preparado não criou a cópia`);
    await pag.evaluate(() => viewFichas());
    await pag.click(`${sP} .fc-mais`); await pag.click(`${sP} .dd-menu [data-acao=excluir]`);
    const pediu = await pag.evaluate(() => !!document.getElementById("uxConfirm") || !!document.querySelector("#modalRoot .modal"));
    checa(pediu, `${L}: Excluir do preparado não pediu confirmação`);
    await pag.evaluate(() => { const u = document.getElementById("uxConfirm"); if (u) u.remove(); try { closeModal(); } catch (e) {} });
    checa(await pag.evaluate((id) => !!DB.insumos[id], prep.id), `${L}: preparado sumiu sem confirmar`);
  }

  // busca por nome e filtro
  await pag.evaluate(() => viewFichas());
  await pag.fill("#fichaBusca", "pudim");
  const busca = await pag.evaluate(`(()=>${CARTOES}.map(e=>e.dataset.nome))()`);
  checa(busca.length >= 1 && busca.every((n) => /pudim/i.test(n)), `${L}: busca "pudim" mostrou ${JSON.stringify(busca)}`);
  checa(await pag.evaluate(() => !!document.querySelector("#fgrid > .fc-nova").offsetParent), `${L}: "+ Nova ficha" sumiu com a busca`);
  await pag.fill("#fichaBusca", "");
  await pag.evaluate(() => { buscaFicha = ""; fichaCatSet("Preparado"); });
  const soPrep = await pag.evaluate(() => [...document.querySelectorAll("#fgrid > [data-id]")].every((e) => e.dataset.tipo === "preparado") && /Novo preparado/.test(document.querySelector("#fgrid > .fc-nova").textContent));
  checa(soPrep, `${L}: filtro Preparado mostra outra coisa ou o 1º cartão não é "+ Novo preparado"`);
  await pag.evaluate(() => fichaCatSet("Bebidas"));
  checa(await pag.evaluate(() => [...document.querySelectorAll("#fgrid > [data-id]")].every((e) => (DB.fichas[e.dataset.id] || {}).cat === "Bebidas")), `${L}: filtro de categoria Bebidas mostra outra categoria`);
  await pag.evaluate(() => fichaCatSet("Todas"));

  checa(await semRolagemLateral(pag), `${L}: rolagem lateral`);
  checa(!erros.length, `${L}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

// ---------- 1024×768 (critério da #83 para as fichas): nome com folga ao lado dos selos ----------
{
  const { ctx, pag, erros } = await abrir(1024, 768);
  const f = await pag.evaluate(() => [...document.querySelectorAll("#fgrid > [data-id]")].map((e) => {
    const nm = e.querySelector(".fcard-nm"); const cb = e.getBoundingClientRect();
    const selos = [...e.querySelectorAll(".fcard-badge,.fc-pill")];
    return { nome: nm.textContent, w: nm.getBoundingClientRect().width, n: selos.length, dentro: selos.every((s) => { const b = s.getBoundingClientRect(); return b.left >= cb.left - 1 && b.right <= cb.right + 1 && b.top >= cb.top - 1 && b.bottom <= cb.bottom + 1; }) };
  }));
  const dois = f.filter((x) => x.n >= 2);
  checa(dois.length >= 1, `1024px: nenhum cartão com 2 selos (revenda + CMV) no restaurante fictício`);
  const espremidos = dois.filter((x) => x.w < 140);
  checa(!espremidos.length, `1024px: nome espremido: ${espremidos.map((x) => `${x.nome} (${Math.round(x.w)} px)`).join(", ")}`);
  checa(f.every((x) => x.dentro), `1024px: selo passa da borda do cartão`);
  checa(await semRolagemLateral(pag), `1024px: rolagem lateral`);
  checa(!erros.length, `1024px: erro de JavaScript: ${erros.join(" | ")}`);
  await pag.screenshot({ path: join(PRINTS, "fichas-grade-1024.png") });
  await ctx.close();
}

// ---------- 390 px e temas: 1 coluna, sem rolagem lateral, número dentro do cartão, ações com área de toque ----------
const APARENCIAS = [["claro", ""], ["escuro", "dark"], ["gala", "gala"], ["linho", "linho"], ["marinho", "marinho"]];
for (const [largura, altura] of [[390, 844], [1280, 800]]) {
  const { ctx, pag, erros } = await abrir(largura, altura);
  for (const [nome, ap] of APARENCIAS) {
    const L = `${largura}px ${nome}`;
    await pag.evaluate((ap) => { document.body.classList.toggle("dark", ap === "dark"); if (ap && ap !== "dark") document.body.dataset.tema = ap; else delete document.body.dataset.tema; viewFichas(); }, ap);
    await pag.waitForTimeout(250);
    const r = await pag.evaluate(() => {
      const cs = [...document.querySelectorAll("#fgrid > [data-nome]")];
      const tops = new Set(cs.map((e) => Math.round(e.getBoundingClientRect().left)));
      const vazando = cs.filter((e) => { const cb = e.getBoundingClientRect(); return [...e.querySelectorAll(".fc-num > *, .fc-acts > *")].some((x) => { const b = x.getBoundingClientRect(); return b.right > cb.right + 1 || b.left < cb.left - 1; }) || [...e.querySelectorAll(".fc-cel b")].some((b) => b.scrollWidth > b.clientWidth + 1 && getComputedStyle(b).overflow !== "visible") || [...e.querySelectorAll(".fc-cel")].some((c) => c.querySelector("b").getBoundingClientRect().right > c.getBoundingClientRect().right + 1); }).map((e) => e.dataset.nome);
      const num = document.querySelector("#fgrid .fc-cel b"); const fn = getComputedStyle(num);
      const alvos = [...document.querySelectorAll("#fgrid .fc-edit, #fgrid .fc-mais")].map((b) => b.getBoundingClientRect().height);
      return { colunas: tops.size, vazando, serifa: /Fraunces/i.test(fn.fontFamily), tab: /tabular-nums/.test(fn.fontVariantNumeric), menorAlvo: Math.min(...alvos) };
    });
    if (largura < 600) {
      checa(r.colunas === 1, `${L}: ${r.colunas} colunas (pedido: 1 a 2; aqui 1, cartão deitado)`);
      checa(r.menorAlvo >= 38, `${L}: botão Editar/⋯ com ${Math.round(r.menorAlvo)} px de altura (mínimo 38)`);
    }
    checa(!r.vazando.length, `${L}: número ou botão vazando do cartão (ou um número encostando no do lado): ${r.vazando.join(", ")}`);
    checa(!r.serifa && r.tab, `${L}: número do cartão fora da fonte dos números`);
    checa(await semRolagemLateral(pag), `${L}: rolagem lateral`);
    if (nome === "claro" || nome === "escuro" || nome === "gala") await pag.screenshot({ path: join(PRINTS, `fichas-grade-${largura}-${nome}.png`) });
  }
  if (largura < 600) {
    await pag.evaluate(() => { document.body.classList.remove("dark"); delete document.body.dataset.tema; viewFichas(); });
    const sel = await pag.evaluate(() => { const e = document.querySelector("#fgrid > [data-id]"); return `#fgrid > [data-id="${e.dataset.id}"]`; });
    await pag.tap(`${sel} .fc-mais`);
    const m = await pag.evaluate((s) => { const x = document.querySelector(s + " .dd.open .dd-menu"); if (!x) return null; const b = x.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; }, sel);
    checa(m, `390px: menu ⋯ não abriu inteiro na tela`);
    await pag.screenshot({ path: join(PRINTS, "fichas-grade-390-menu.png") });
  }
  checa(!erros.length, `${largura}px temas: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

} catch (e) { falhas.push("o teste parou: " + String(e.message || e).split("\n")[0]); }
await nav.close(); srv.close();
if (falhas.length) { console.log(`fichas-grade: FALHOU (${falhas.length})\n - ` + falhas.join("\n - ")); process.exit(1); }
console.log(`fichas-grade: ok (prints em ${PRINTS})`);
