// Teste do layout de Configurações → Dados do negócio (#108, padrão de configurações): lista de seções ao lado no computador
// (a ativa com fundo) e subabas presas no topo no celular; um cartão por seção, com título, descrição de uma linha, campos e
// rodapé com a dica à esquerda e o Salvar à direita (desligado enquanto nada mudou); a logo num cartão próprio, com a imagem à
// direita e menu Trocar/Remover; campos de valor 3 por linha no computador e 1 no celular. Sem rolagem lateral e sem erro de JS,
// em 1280 e 390 px.
//
//   python3 ../preview_build.py && node dados-negocio-layout.mjs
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
const cel = (l) => l < 600;
const sobra = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function abrir(largura, url) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel(largura) ? 844 : 900 }, hasTouch: cel(largura) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + (url || "/"), { waitUntil: "load" });   // demo: mock por padrão; quem chama passa ?vazio=1 quando quer a base vazia
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(2500);
  return { ctx, pag, erros, banco };
}
async function fechar(s, rot) {
  checa(!s.erros.length, `${rot}: erro de JavaScript: ${s.erros[0]}`);
  checa(!s.banco.length, `${rot}: requisição ao Supabase: ${s.banco[0]}`);
  await s.ctx.close();
}

const sec = (pag, id) => pag.locator(`#dn_${id}`);
async function digitar(pag, sel, txt) { const l = pag.locator(sel).first(); await l.click(); await l.fill(""); await l.type(txt, { delay: 5 }); }

const vis = (pag, sel) => pag.locator(sel).first().isVisible();

async function pagina(largura, url) {
  const rot = `${largura}${url ? " base vazia" : ""}`;
  const s = await abrir(largura, url); const { pag } = s;
  await pag.evaluate(() => dnAbrir()); await pag.waitForTimeout(400);
  const rail = await vis(pag, ".dn-rail"), abas = await vis(pag, ".dn-subabas");

  // um cartão por vez, com título forte e descrição de uma linha
  const e = await pag.evaluate(() => {
    const vis = [...document.querySelectorAll("#view .dn-card")].filter((c) => c.offsetParent !== null);
    const sec = vis.find((c) => c.dataset.dnId);
    const d = sec && sec.querySelector(".dn-desc");
    return { n: document.querySelectorAll("#view .dn-sec").length, visiveis: vis.length, ativa: sec && sec.dataset.dnId, titulo: sec && sec.querySelector(".dn-ttl").textContent, descLinha: !!d && d.scrollHeight <= d.clientHeight + 2 && d.getBoundingClientRect().height < 24,
      peso: sec ? +getComputedStyle(sec.querySelector(".dn-ttl")).fontWeight : 0, serifa: [...document.querySelectorAll("#dn_page *")].some((x) => /serif/i.test(getComputedStyle(x).fontFamily) && !/sans-serif|Inter/i.test(getComputedStyle(x).fontFamily)),
      obrigacao: /preencha agora|faltam|obrigat[óo]rio:/i.test(document.getElementById("dn_page").textContent) };
  });
  checa(e.n === 16 && e.visiveis === 1 && e.ativa === "seus-dados" && e.titulo === "Seus dados", `${rot}: devia abrir um cartão só, o primeiro (${JSON.stringify(e)})`);
  checa(e.descLinha && e.peso >= 600, `${rot}: descrição em mais de uma linha ou título fraco (${JSON.stringify(e)})`);
  checa(!e.serifa && !e.obrigacao, `${rot}: fonte com serifa ou texto de cobrança (${JSON.stringify(e)})`);

  // navegação: lista vertical com a ativa destacada no computador; subabas presas no topo no celular
  if (cel(largura)) {
    checa(abas && !rail, `${rot}: celular devia ter só as subabas (rail=${rail} abas=${abas})`);
    checa(await pag.evaluate(() => !!document.querySelector(".dn-subabas.pill-filter.subabas") && document.querySelector(".dn-subabas button.on").dataset.aba === "seus-dados"), `${rot}: subabas do Flow sem a ativa`);
  } else {
    checa(rail && !abas, `${rot}: computador devia ter a lista ao lado e não as subabas (rail=${rail} abas=${abas})`);
    const lado = await pag.evaluate(() => { const r = document.querySelector(".dn-rail").getBoundingClientRect(), m = document.querySelector(".dn-main").getBoundingClientRect(), on = document.querySelector(".dn-rail a.on");
      return { ladoEsq: r.right <= m.left + 1, largura: Math.round(m.width), fundo: getComputedStyle(on).backgroundColor, ativa: on.dataset.dnRail, vertical: new Set([...document.querySelectorAll(".dn-rail a")].map((a) => Math.round(a.getBoundingClientRect().left))).size === 1 }; });
    checa(lado.ladoEsq && lado.largura <= 881 && lado.fundo !== "rgba(0, 0, 0, 0)" && lado.ativa === "seus-dados" && lado.vertical, `${rot}: lista ao lado (${JSON.stringify(lado)})`);
  }
  // trocar de seção troca o cartão e o destaque
  const troca = async (id) => { if (rail) await pag.locator(`.dn-rail a[data-dn-rail="${id}"]`).click(); else await pag.locator(`.dn-subabas button[data-aba="${id}"]`).click(); await pag.waitForTimeout(250); };
  await troca("utilidades");
  const t = await pag.evaluate((rail) => ({ vis: [...document.querySelectorAll("#view .dn-card")].filter((c) => c.offsetParent !== null).map((c) => c.dataset.dnId || "logo"), on: rail ? document.querySelector(".dn-rail a.on").dataset.dnRail : document.querySelector(".dn-subabas button.on").dataset.aba }), rail);
  checa(JSON.stringify(t.vis) === '["utilidades"]' && t.on === "utilidades", `${rot}: trocar de seção (${JSON.stringify(t)})`);

  // campos de valor: 3 por linha no computador, 1 no celular
  const tops = await pag.evaluate(() => [...document.querySelectorAll("#dn_utilidades .dn-body .field")].map((f) => Math.round(f.getBoundingClientRect().top)));
  const porLinha = tops.filter((x) => x === tops[0]).length;
  checa(tops.length === 6 && (cel(largura) ? porLinha === 1 : porLinha === 3), `${rot}: campos de Utilidades por linha = ${porLinha} (${tops})`);

  // rodapé do cartão: dica à esquerda, Salvar à direita, linha separando; desligado enquanto nada mudou
  const rod = await pag.evaluate(() => { const c = document.getElementById("dn_utilidades"), r = c.querySelector(".dn-rod"), d = r.querySelector(".dn-dica"), b = r.querySelector("[data-dn-salvar]"), rb = r.getBoundingClientRect(), bb = b.getBoundingClientRect(), db = d.getBoundingClientRect();
    return { dica: d.textContent.trim(), borda: getComputedStyle(r).borderTopWidth, esq: db.left < bb.left, dir: bb.right > rb.right - 40, off: b.disabled, fimDoCartao: Math.abs(rb.bottom - c.getBoundingClientRect().bottom) < 2 }; });
  checa(rod.dica && rod.dica.length <= 80 && rod.borda !== "0px" && rod.esq && rod.dir && rod.off && rod.fimDoCartao, `${rot}: rodapé do cartão (${JSON.stringify(rod)})`);

  // editar liga o Salvar só daquele cartão, marca "não salvo"; salvar grava e desliga
  if (!url) {
    await digitar(pag, '#dn_utilidades [data-p="fin.utilidades.agua"]', "70000");
    const d = await pag.evaluate(() => ({ btn: !document.querySelector("#dn_utilidades [data-dn-salvar]").disabled, st: document.querySelector("#dn_utilidades [data-dn-st]").textContent, ponto: document.querySelector('.dn-rail [data-dn-rail="utilidades"] .dn-pt, .dn-subabas [data-aba="utilidades"] .dn-pt-s').className, outro: document.querySelector("#dn_imovel [data-dn-salvar]").disabled }));
    checa(d.btn && /não salvas/.test(d.st) && /sujo|dn-pt-s/.test(d.ponto) && d.outro, `${rot}: Salvar do cartão (${JSON.stringify(d)})`);
    await pag.click("#dn_utilidades [data-dn-salvar]"); await pag.waitForTimeout(300);
    const dep = await pag.evaluate(() => ({ db: DB.fin.utilidades.agua, off: document.querySelector("#dn_utilidades [data-dn-salvar]").disabled, st: document.querySelector("#dn_utilidades [data-dn-st]").textContent }));
    checa(dep.db === 700 && dep.off && !dep.st, `${rot}: gravar pelo cartão (${JSON.stringify(dep)})`);
  }

  // logo: cartão próprio na seção Identidade, imagem à direita e menu Trocar/Remover
  await troca("identidade");
  const lg = await pag.evaluate(() => { const c = document.querySelector(".dn-logo"), av = c.querySelector(".org-av"), h = c.querySelector(".dn-card-h"), m = c.querySelector(".dd"), cr = c.getBoundingClientRect();
    return { visivel: c.offsetParent !== null, direita: av.getBoundingClientRect().left > h.getBoundingClientRect().left + 100, temImg: !!av.querySelector("img"), menu: !!m, antes: c.compareDocumentPosition(document.getElementById("dn_identidade")) & Node.DOCUMENT_POSITION_FOLLOWING, titulo: c.querySelector(".dn-ttl").textContent, dica: c.querySelector(".dn-dica").textContent.length > 0, dentro: cr.right <= innerWidth + 1 }; });
  checa(lg.visivel && lg.direita && lg.menu && lg.dica && lg.antes && lg.dentro, `${rot}: cartão da logo (${JSON.stringify(lg)})`);
  await pag.locator(".dn-logo .dd > button").click(); await pag.waitForTimeout(200);
  const mn = await pag.evaluate(() => [...document.querySelectorAll(".dn-logo .dd-menu .btn")].filter((b) => b.offsetParent !== null).map((b) => b.textContent.trim()));
  checa(mn.length >= 1 && /logo/i.test(mn.join(" ")) && (url ? true : mn.length === 2 && /Remover/.test(mn.join(" ")) && /Trocar/.test(mn.join(" "))), `${rot}: menu da logo (${JSON.stringify(mn)})`);
  await pag.keyboard.press("Escape"); await pag.mouse.click(5, 5);
  checa(await pag.evaluate(() => [...document.querySelectorAll("#dn_identidade [data-p]")].length > 0 && !document.querySelector("#dn_identidade input[type=file]")), `${rot}: a logo ainda está dentro do cartão de Identidade`);

  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral (${await sobra(pag)}px)`);
  if (cel(largura)) {   // as subabas ficam presas no topo ao rolar
    await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; window.scrollTo(0, 400); const c = document.querySelector(".content"); if (c) c.scrollTop = 400; }); await pag.waitForTimeout(250);
    const pr = await pag.evaluate(() => { const b = document.querySelector(".dn-subabas-bar").getBoundingClientRect(); return b.top >= -1 && b.top < 140 && b.height > 20; });
    checa(pr, `${rot}: as subabas não ficaram presas no topo`);
  }
  await pag.screenshot({ path: join(PRINTS, `dados-negocio-layout${url ? "-vazio" : ""}-${largura}.png`) });
  await fechar(s, rot);
}

for (const l of [1280, 390]) { await pagina(l); await pagina(l, "/?vazio=1"); }
await nav.close();
srv.close();
if (falhas.length) { console.error("dados-negocio-layout: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`dados-negocio-layout: ok (prints em ${PRINTS})`);
