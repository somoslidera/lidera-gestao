// Teste do ícone ilustrativo do prato (#271): ficha sem foto própria mostra o ícone da categoria (Lucide, ouro sobre azul);
// sem categoria que combine, o logo do restaurante; sem logo, as iniciais do prato. Foto própria sempre vence.
// - Grade de Fichas Técnicas e editor da ficha (a escolha acompanha o nome e a categoria enquanto se digita).
// - Sem selo "ilustrativa" e sem arquivo de imagem: o ícone é SVG no próprio HTML.
// - NADA é gravado: a ficha continua sem foto depois de abrir o editor e salvar.
// - 1280 e 390 px (sem rolagem lateral, sem erro de JS, sem chamada ao banco); print em prints/foto-ilustrativa-390.png.
//
//   python3 ../preview_build.py && node foto-ilustrativa.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png" };
const srv = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const arq = resolve(SITE, "." + p);
    if (!arq.startsWith(SITE)) { res.writeHead(403); return res.end(); }
    const b = await readFile(arq);   // lê antes de responder: arquivo que não existe vira 404, não derruba o servidor
    res.writeHead(200, { "Content-Type": TIPOS[extname(arq)] || "application/octet-stream" });
    res.end(b);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const falhas = [];
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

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
  return { ctx, pag, erros };
}
const semRolagemLateral = (pag) => pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

// Cria fichas só na memória da página (cópias de uma ficha do demo), para ter nomes sob controle.
const PREPARA = `(()=>{
  const molde=Object.values(DB.fichas).find(f=>!f.foto&&!fRev(f)&&f.comps&&f.comps.length);
  const mk=(chave,nome,cat,foto)=>{const id='ilus-'+chave;DB.fichas[id]=Object.assign(JSON.parse(JSON.stringify(molde)),{id,nome,cat,foto:foto||''});return id;};
  const fotoDel=Object.values(DB.fichas).find(f=>f.foto);
  const ids={xburguer:mk('xburguer','X-Burguer da casa','Lanches'),calabresa:mk('calabresa','Calabresa','Pizzas'),
    zeta:mk('zeta','Prato Zeta','Especiais'),porCat:mk('porcat','Combo da casa','Massas'),
    pudim:mk('pudim','Pudim de leite','Sobremesa'),propria:mk('propria','Calabresa com foto','Pizzas',fotoDel.foto)};
  viewFichas();return ids;})()`;

async function cartao(pag, id) {
  return pag.evaluate((id) => {
    const e = document.querySelector(`#fgrid > [data-id="${id}"]`);
    if (!e) return null;
    const ico = e.querySelector(".fc-foto.fc-ico .fc-ico-sv"), propria = e.querySelector(".fc-foto > img");
    const av = e.querySelector(".org-av"), logo = av && av.querySelector("img");
    const cor = ico ? getComputedStyle(ico.parentElement).backgroundColor : "";
    const traco = ico ? getComputedStyle(ico.querySelector("svg")).color : "";
    return { ico: ico ? { k: ico.dataset.pfc, paths: ico.querySelectorAll("svg > *").length, cor, traco, w: ico.querySelector("svg").getBoundingClientRect().width } : null,
      selo: !!e.querySelector(".fc-ilus-selo"), imgIlus: !!e.querySelector("img.fc-ilus"), propria: !!propria,
      logo: logo ? { carregou: logo.complete && logo.naturalWidth > 0 } : null,
      iniciais: av ? [...av.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("") : "" };
  }, id);
}

try {
  for (const [largura, altura] of [[1280, 800], [390, 844]]) {
    const L = `${largura}px`;
    const { ctx, pag, erros } = await abrir(largura, altura);
    const ids = await pag.evaluate(PREPARA);
    await pag.waitForTimeout(700);   // deixa as imagens (e os 404 das que não existem) resolverem

    // 1) nome casável, sem foto: ícone da categoria, ouro sobre azul, sem selo e sem imagem
    const x = await cartao(pag, ids.xburguer);
    checa(x && x.ico && x.ico.k === "hamburguer" && x.ico.paths >= 3, `${L}: "X-Burguer da casa" sem foto não mostra o ícone de hambúrguer (${JSON.stringify(x)})`);
    checa(x && x.ico && x.ico.cor === "rgb(29, 53, 115)", `${L}: fundo do cartão de ícone não é o azul #1D3573 (${x && x.ico && x.ico.cor})`);
    checa(x && x.ico && /^rgb\(1(64|94), 1(38|68), (87|117)\)$/.test(x.ico.traco), `${L}: ícone não está em dourado (${x && x.ico && x.ico.traco})`);
    checa(x && x.ico && x.ico.w >= 30, `${L}: ícone pequeno demais (${x && x.ico && x.ico.w} px)`);
    checa(x && !x.selo && !x.imgIlus, `${L}: sobrou selo "ilustrativa" ou imagem (${JSON.stringify(x)})`);
    const c = await cartao(pag, ids.calabresa);
    checa(c && c.ico && c.ico.k === "pizza", `${L}: "Calabresa" não caiu em pizza (${JSON.stringify(c)})`);
    // 2) nome não casa, categoria casa
    const pc = await cartao(pag, ids.porCat);
    checa(pc && pc.ico && pc.ico.k === "massa", `${L}: sem casar o nome, a categoria "Massas" não escolheu massa (${JSON.stringify(pc)})`);
    // 3) toda categoria da tabela tem ícone desenhado e palavra-chave
    const tab = await pag.evaluate(() => PRATO_FOTO_CATS.map((k) => ({ k: k.k, ok: !!PRATO_ICO[k.ic] && k.kw.length > 0, casa: (pratoFotoCasa(k.kw[0]) || {}).k })));
    checa(tab.length >= 15 && tab.every((t) => t.ok), `${L}: categoria sem ícone ou sem palavra-chave: ${JSON.stringify(tab.filter((t) => !t.ok))}`);
    checa(tab.every((t) => t.casa), `${L}: palavra-chave que não casa com nenhuma categoria`);
    // 4) nada casa: o logo do restaurante, sem ícone
    const z = await cartao(pag, ids.zeta);
    checa(z && !z.ico && !z.selo, `${L}: "Prato Zeta" não tem categoria e mostrou ícone (${JSON.stringify(z)})`);
    checa(z && z.logo && z.logo.carregou, `${L}: sem ícone, o cartão não mostra o logo do restaurante (${JSON.stringify(z)})`);
    // 5) sobremesa tem ícone próprio (nenhuma categoria depende de arquivo)
    const pu = await cartao(pag, ids.pudim);
    checa(pu && pu.ico && pu.ico.k === "sobremesa", `${L}: "Pudim de leite" não mostra o ícone de sobremesa (${JSON.stringify(pu)})`);
    // 6) foto própria vence
    const pr = await cartao(pag, ids.propria);
    checa(pr && pr.propria && !pr.ico && !pr.selo, `${L}: ficha com foto própria mostrou o ícone (${JSON.stringify(pr)})`);
    // 7) sem logo: iniciais do prato
    await pag.evaluate(() => { window.__logo = DB.conta.logo; DB.conta.logo = ""; viewFichas(); });
    const zi = await cartao(pag, ids.zeta);
    checa(zi && !zi.logo && zi.iniciais === "PZ", `${L}: sem logo, o cartão não mostra as iniciais do prato "PZ" (${JSON.stringify(zi)})`);
    await pag.evaluate(() => { DB.conta.logo = window.__logo; viewFichas(); });
    await pag.waitForTimeout(300);

    // 8) editor: ícone acompanha o que se digita; foto própria vence; nada é gravado
    const antes = await pag.evaluate((id) => JSON.stringify(DB.fichas[id]), ids.xburguer);
    await pag.evaluate((id) => editFicha(id), ids.xburguer);
    await pag.waitForSelector("#f_foto_area", { state: "attached", timeout: 5000 });
    // a área de foto fica na aba "Operação" no celular/estreito: o DOM existe de qualquer jeito
    const ed = () => pag.evaluate(() => { const a = document.querySelector("#f_foto_area"); const i = a.querySelector(".fc-ico-sv"); const lg = a.querySelector(".org-av img");
      return { k: i && i.dataset.pfc, selo: !!a.querySelector(".fc-ilus-selo"), logo: !!lg, texto: a.textContent }; });
    let e1 = await ed();
    checa(e1.k === "hamburguer" && !e1.selo, `${L}: editor sem o ícone de hambúrguer (${JSON.stringify(e1)})`);
    checa(/Toque para adicionar foto/.test(e1.texto), `${L}: editor sem o convite "Toque para adicionar foto"`);
    await pag.fill("#f_nome", "Pizza de calabresa");
    e1 = await ed();
    checa(e1.k === "pizza", `${L}: ao digitar "Pizza de calabresa" o ícone não trocou para pizza (${JSON.stringify(e1)})`);
    await pag.fill("#f_nome", "Prato Zeta");
    e1 = await ed();
    const catAtual = await pag.evaluate(() => (document.querySelector("#f_cat") || {}).value);
    const catCasa = await pag.evaluate((c) => !!pratoFotoCasa(c), catAtual || "");
    if (!catCasa) checa(!e1.k && e1.logo, `${L}: sem casamento, o editor deveria mostrar o logo (${JSON.stringify(e1)})`);
    await pag.fill("#f_nome", "X-Burguer da casa");
    // salvar não grava foto nenhuma
    await pag.evaluate((id) => saveFicha(id), ids.xburguer);
    await pag.waitForTimeout(300);
    const depois = await pag.evaluate((id) => { const f = DB.fichas[id]; return { foto: f.foto, chaves: Object.keys(f), json: JSON.stringify(f) }; }, ids.xburguer);
    checa(!depois.foto, `${L}: a ficha ganhou foto depois de abrir e salvar (${String(depois.foto).slice(0, 60)})`);
    checa(!depois.chaves.some((k) => /ilus|pratoFoto|fotoCat|icone|ico/i.test(k)), `${L}: a ficha ganhou um campo da ilustrativa: ${depois.chaves.join(",")}`);
    checa(!/pratos\/|<svg|pfc/.test(depois.json), `${L}: o ícone ou caminho ilustrativo foi gravado na ficha`);
    checa(JSON.parse(antes).foto === "", `${L}: ficha de teste já nasceu com foto`);
    // foto própria no editor: aparece sem selo
    await pag.evaluate((id) => editFicha(id), ids.propria);
    await pag.waitForSelector("#f_foto_area", { state: "attached", timeout: 5000 });
    const ep = await ed();
    checa(!ep.k && !ep.selo, `${L}: ficha com foto própria mostrou o ícone no editor`);
    await pag.evaluate(() => closeModal());

    // grade de volta: sem rolagem lateral e print
    await pag.evaluate(() => viewFichas());
    await pag.waitForTimeout(300);
    checa(await semRolagemLateral(pag), `${L}: rolagem lateral`);
    if (largura < 600) {
      await pag.evaluate((id) => document.querySelector(`#fgrid > [data-id="${id}"]`).scrollIntoView({ block: "start" }), ids.xburguer);
      await pag.screenshot({ path: join(PRINTS, "foto-ilustrativa-390.png") });
    } else {
      await pag.screenshot({ path: join(PRINTS, "foto-ilustrativa-1280.png") });
    }
    checa(!erros.length, `${L}: erro de JavaScript ou chamada ao banco: ${erros.join(" | ")}`);
    await ctx.close();
  }
} catch (e) { falhas.push("o teste parou: " + String(e.message || e).split("\n")[0]); }
await nav.close(); srv.close();
if (falhas.length) { console.log(`foto-ilustrativa: FALHOU (${falhas.length})\n - ` + falhas.join("\n - ")); process.exit(1); }
console.log(`foto-ilustrativa: ok (prints em ${PRINTS})`);
