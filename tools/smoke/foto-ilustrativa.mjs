// Teste da foto ilustrativa do prato (#271): ficha sem foto própria mostra a imagem da categoria, com o selo "ilustrativa";
// sem categoria que combine, o logo do restaurante; sem logo, as iniciais do prato. Foto própria sempre vence.
// - Grade de Fichas Técnicas e editor da ficha (a escolha acompanha o nome e a categoria enquanto se digita).
// - NADA é gravado: a ficha continua sem foto depois de abrir o editor e salvar.
// - Imagem que não existe (categoria ainda sem arquivo) não quebra a tela: some a ilustrativa e o selo, fica o logo.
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
    const ilus = e.querySelector(".fc-ilus"), selo = e.querySelector(".fc-ilus-selo"), propria = e.querySelector(".fc-foto > img:not(.fc-ilus)");
    const av = e.querySelector(".org-av"), logo = av && av.querySelector("img");
    return { ilus: ilus ? { src: ilus.getAttribute("src"), carregou: ilus.complete && ilus.naturalWidth > 0 } : null,
      selo: selo ? selo.textContent.trim() : null, propria: !!propria, logo: logo ? { src: logo.getAttribute("src"), carregou: logo.complete && logo.naturalWidth > 0 } : null,
      iniciais: av ? [...av.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("") : "" };
  }, id);
}

try {
  for (const [largura, altura] of [[1280, 800], [390, 844]]) {
    const L = `${largura}px`;
    const { ctx, pag, erros } = await abrir(largura, altura);
    const ids = await pag.evaluate(PREPARA);
    await pag.waitForTimeout(700);   // deixa as imagens (e os 404 das que não existem) resolverem

    // 1) nome casável, sem foto: ilustrativa da categoria + selo
    const x = await cartao(pag, ids.xburguer);
    checa(x && x.ilus && /pratos\/hamburguer\.webp$/.test(x.ilus.src), `${L}: "X-Burguer da casa" sem foto não mostra a ilustrativa de hambúrguer (${JSON.stringify(x)})`);
    checa(x && x.ilus && x.ilus.carregou, `${L}: a ilustrativa de hambúrguer não carregou`);
    checa(x && x.selo === "ilustrativa", `${L}: falta o selo "ilustrativa" no cartão (${x && x.selo})`);
    const c = await cartao(pag, ids.calabresa);
    checa(c && c.ilus && /pratos\/pizza\.webp$/.test(c.ilus.src) && c.selo === "ilustrativa", `${L}: "Calabresa" não caiu em pizza (${JSON.stringify(c)})`);
    // 2) nome não casa, categoria casa
    const pc = await cartao(pag, ids.porCat);
    checa(pc && pc.ilus && /pratos\/massa\.webp$/.test(pc.ilus.src), `${L}: sem casar o nome, a categoria "Massas" não escolheu massa (${JSON.stringify(pc)})`);
    // 3) nada casa: o logo do restaurante, sem selo
    const z = await cartao(pag, ids.zeta);
    checa(z && !z.ilus && !z.selo, `${L}: "Prato Zeta" não tem categoria e mostrou ilustrativa ou selo (${JSON.stringify(z)})`);
    checa(z && z.logo && z.logo.carregou, `${L}: sem ilustrativa, o cartão não mostra o logo do restaurante (${JSON.stringify(z)})`);
    // 4) categoria que ainda não tem arquivo (sobremesa): nem pede a imagem, fica o logo
    const pu0 = await cartao(pag, ids.pudim);
    checa(pu0 && !pu0.ilus && !pu0.selo && pu0.logo && pu0.logo.carregou, `${L}: "Pudim" (categoria sem arquivo) deveria mostrar o logo (${JSON.stringify(pu0)})`);
    // 4b) liga a categoria SEM o arquivo existir (404): a imagem some sozinha e o selo junto, o cartão não quebra
    await pag.evaluate(() => { PRATO_FOTO_CATS.find((k) => k.k === "sobremesa").tem = true; viewFichas(); });
    await pag.waitForTimeout(700);
    const pu = await cartao(pag, ids.pudim);
    checa(pu && !pu.ilus && !pu.selo && pu.logo && pu.logo.carregou, `${L}: imagem que não existe quebrou o cartão: sobra ilustrativa/selo ou falta o logo (${JSON.stringify(pu)})`);
    await pag.evaluate(() => { PRATO_FOTO_CATS.find((k) => k.k === "sobremesa").tem = false; viewFichas(); });
    // 5) foto própria vence, sem selo
    const pr = await cartao(pag, ids.propria);
    checa(pr && pr.propria && !pr.ilus && !pr.selo, `${L}: ficha com foto própria mostrou a ilustrativa ou o selo (${JSON.stringify(pr)})`);
    // 6) sem logo: iniciais do prato
    await pag.evaluate(() => { window.__logo = DB.conta.logo; DB.conta.logo = ""; viewFichas(); });
    const zi = await cartao(pag, ids.zeta);
    checa(zi && !zi.logo && zi.iniciais === "PZ", `${L}: sem logo, o cartão não mostra as iniciais do prato "PZ" (${JSON.stringify(zi)})`);
    await pag.evaluate(() => { DB.conta.logo = window.__logo; viewFichas(); });
    await pag.waitForTimeout(300);

    // 7) editor: ilustrativa acompanha o que se digita; foto própria vence; nada é gravado
    const antes = await pag.evaluate((id) => JSON.stringify(DB.fichas[id]), ids.xburguer);
    await pag.evaluate((id) => editFicha(id), ids.xburguer);
    await pag.waitForSelector("#f_foto_area", { state: "attached", timeout: 5000 });
    // a área de foto fica na aba "Operação" no celular/estreito: o DOM existe de qualquer jeito
    const ed = () => pag.evaluate(() => { const a = document.querySelector("#f_foto_area"); const i = a.querySelector(".fc-ilus"); const lg = a.querySelector(".org-av img");
      return { src: i && i.getAttribute("src"), selo: (a.querySelector(".fc-ilus-selo") || {}).textContent || "", logo: !!lg, texto: a.textContent }; });
    let e1 = await ed();
    checa(/pratos\/hamburguer\.webp$/.test(e1.src || "") && e1.selo === "ilustrativa", `${L}: editor sem a ilustrativa de hambúrguer e o selo (${JSON.stringify(e1)})`);
    checa(/Toque para adicionar foto/.test(e1.texto), `${L}: editor sem o convite "Toque para adicionar foto"`);
    await pag.fill("#f_nome", "Pizza de calabresa");
    e1 = await ed();
    checa(/pratos\/pizza\.webp$/.test(e1.src || ""), `${L}: ao digitar "Pizza de calabresa" a ilustrativa não trocou para pizza (${JSON.stringify(e1)})`);
    await pag.fill("#f_nome", "Prato Zeta");
    await pag.selectOption("#f_cat", { index: 0 }).catch(() => {});
    e1 = await ed();
    const catAtual = await pag.evaluate(() => (document.querySelector("#f_cat") || {}).value);
    if (!/massa|pizza|lanche|hamb|sobremesa|bebida|salada|carne|frango|peixe|porc|sandu/i.test(catAtual || "")) checa(!e1.src && !e1.selo && e1.logo, `${L}: sem casamento, o editor deveria mostrar o logo (${JSON.stringify(e1)})`);
    await pag.fill("#f_nome", "X-Burguer da casa");
    // salvar não grava foto nenhuma
    await pag.evaluate((id) => saveFicha(id), ids.xburguer);
    await pag.waitForTimeout(300);
    const depois = await pag.evaluate((id) => { const f = DB.fichas[id]; return { foto: f.foto, chaves: Object.keys(f), json: JSON.stringify(f) }; }, ids.xburguer);
    checa(!depois.foto, `${L}: a ficha ganhou foto depois de abrir e salvar (${String(depois.foto).slice(0, 60)})`);
    checa(!depois.chaves.some((k) => /ilus|pratoFoto|fotoCat/i.test(k)), `${L}: a ficha ganhou um campo da ilustrativa: ${depois.chaves.join(",")}`);
    checa(!/pratos\//.test(depois.json), `${L}: o caminho da imagem ilustrativa foi gravado na ficha`);
    checa(JSON.parse(antes).foto === "", `${L}: ficha de teste já nasceu com foto`);
    // foto própria no editor: aparece sem selo
    await pag.evaluate((id) => editFicha(id), ids.propria);
    await pag.waitForSelector("#f_foto_area", { state: "attached", timeout: 5000 });
    const ep = await ed();
    checa(!ep.src && !ep.selo, `${L}: ficha com foto própria mostrou a ilustrativa no editor`);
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
