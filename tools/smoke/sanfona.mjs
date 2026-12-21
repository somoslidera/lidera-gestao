// Teste do componente de sanfona (#375, parte da #229), isolado do Checklists: monta 2 grupos numa tela fictícia, recolhe um,
// confere contagem/total, chevron, aria-expanded, estado no aparelho (e que um redesenho o respeita), Recolher/Expandir tudo,
// duas telas com estados separados, a chave antiga do Checklists (flow_chk_fechadas) e que a impressão sai com tudo aberto.
//
//   python3 ../preview_build.py && node sanfona.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" };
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

for (const largura of [1280, 390]) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: largura < 600 });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock por padrão
  await pag.waitForFunction(() => typeof sanfonaHTML === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(1200);
  const L = `${largura}`;

  // tela fictícia isolada no #view: 2 grupos, um com total, e um grupo de outra tela com o mesmo id
  await pag.evaluate(() => {
    localStorage.removeItem("flow_sanf_teste"); localStorage.removeItem("flow_sanf_outra");
    window.__desenha = () => {
      const lin = (t) => `<div style="padding:7px 4px;border-bottom:1px solid var(--line)">${t}</div>`;
      document.getElementById("view").innerHTML = `<div class="card card-pad">${sanfonaAcoesHTML("teste")}
        ${sanfonaHTML({ tela: "teste", id: "g-1", titulo: "Grupo A", n: 3, total: "300,00", corpo: lin("a1") + lin("a2") + lin("a3") })}
        ${sanfonaHTML({ tela: "teste", id: "g-2", titulo: "Grupo B", n: 1, corpo: lin("b1") })}
        ${sanfonaHTML({ tela: "outra", id: "g-1", titulo: "Outra tela", n: 2, corpo: lin("o1") + lin("o2") })}</div>`;
    };
    window.__desenha();
  });

  const lerg = () => pag.evaluate(() => {
    const g = (t, id) => document.querySelector(`.sanf[data-sanf-tela="${t}"][data-sanf="${id}"]`);
    const info = (s) => { const n = s.querySelector(".sanf-n"); return { fechada: s.classList.contains("fechada"), aria: s.querySelector(".sanf-h").getAttribute("aria-expanded"),
      linhas: getComputedStyle(s.querySelector(".sanf-l")).display, conta: n && getComputedStyle(n).display !== "none" ? n.textContent.trim().replace(/\s+/g, " ") : "" }; };
    return { a: info(g("teste", "g-1")), b: info(g("teste", "g-2")), o: info(g("outra", "g-1")),
      salvo: JSON.parse(localStorage.getItem("flow_sanf_teste") || "{}"), salvoOutra: localStorage.getItem("flow_sanf_outra"),
      lado: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });

  let e = await lerg();
  checa(!e.a.fechada && e.a.aria === "true" && e.a.linhas !== "none" && e.b.linhas !== "none", `${L}: grupos não começam abertos`);
  checa(e.a.conta === "" && e.b.conta === "", `${L}: contagem aparece com o grupo aberto`);

  // recolhe o A (clique real no subtítulo)
  await pag.locator('.sanf[data-sanf="g-1"][data-sanf-tela="teste"] .sanf-h').click();
  await pag.waitForTimeout(250);
  e = await lerg();
  checa(e.a.fechada && e.a.aria === "false" && e.a.linhas === "none", `${L}: clicar no subtítulo não recolheu`);
  checa(!e.b.fechada && e.b.linhas !== "none", `${L}: o outro grupo mexeu junto`);
  checa(e.a.conta === "3 itens 300,00", `${L}: recolhido sem contagem e total ("${e.a.conta}")`);
  checa(e.salvo["g-1"] === 1 && !e.salvo["g-2"], `${L}: estado não foi guardado no aparelho (${JSON.stringify(e.salvo)})`);
  checa(!e.o.fechada && e.salvoOutra === null, `${L}: outra tela com o mesmo id foi afetada`);
  const chev = await pag.evaluate(() => [...document.querySelectorAll('.sanf[data-sanf-tela="teste"] .sanf-h .ux-ic')].map((i) => getComputedStyle(i).transform));
  checa(chev[0] !== "none" && chev[1] === "none", `${L}: o chevron não gira ao recolher (${chev})`);
  checa(e.lado <= 1, `${L}: rolagem lateral (${e.lado}px)`);
  await pag.screenshot({ path: join(PRINTS, `sanfona-${largura}.png`) });

  // redesenho respeita o estado
  await pag.evaluate(() => window.__desenha());
  e = await lerg();
  checa(e.a.fechada && !e.b.fechada, `${L}: o estado se perdeu ao redesenhar`);

  // teclado: Enter no subtítulo do B recolhe, de novo abre
  await pag.locator('.sanf[data-sanf="g-2"][data-sanf-tela="teste"] .sanf-h').focus();
  await pag.keyboard.press("Enter");
  e = await lerg();
  checa(e.b.fechada && e.b.conta === "1 item", `${L}: Enter não recolheu / contagem no singular ("${e.b.conta}")`);
  await pag.keyboard.press("Enter");
  e = await lerg();
  checa(!e.b.fechada, `${L}: Enter de novo não abriu`);

  // impressão: tudo aberto, sem contagem nem botões
  await pag.emulateMedia({ media: "print" });
  const imp = await pag.evaluate(() => [...document.querySelectorAll('.sanf[data-sanf-tela="teste"]')].map((s) => ({ f: s.classList.contains("fechada"), d: getComputedStyle(s.querySelector(".sanf-l")).display,
    n: getComputedStyle(s.querySelector(".sanf-n")).display, ac: getComputedStyle(document.querySelector(".sanf-acoes")).display })));
  checa(imp[0].f && imp.every((x) => x.d !== "none" && x.n === "none" && x.ac === "none"), `${L}: na impressão a sanfona não sai aberta (${JSON.stringify(imp)})`);
  await pag.emulateMedia({ media: "screen" });

  // Recolher tudo / Expandir tudo (só a tela dele)
  await pag.getByRole("button", { name: "Recolher tudo" }).click();
  e = await lerg();
  checa(e.a.fechada && e.b.fechada && !e.o.fechada && e.salvoOutra === null, `${L}: Recolher tudo errou o alvo`);
  const est = await pag.evaluate(() => sanfonaEstado("teste"));
  checa(est.total === 2 && est.fechadas === 2, `${L}: sanfonaEstado = ${JSON.stringify(est)}`);
  await pag.getByRole("button", { name: "Expandir tudo" }).click();
  e = await lerg();
  checa(!e.a.fechada && !e.b.fechada && Object.keys(e.salvo).length === 0, `${L}: Expandir tudo não abriu todas / sobrou estado (${JSON.stringify(e.salvo)})`);

  // estado antigo do Checklists continua valendo (mesma chave e formato de antes do componente)
  const leg = await pag.evaluate(() => {
    localStorage.setItem("flow_chk_fechadas", JSON.stringify({ "sec-x": 1 }));
    document.getElementById("view").innerHTML = sanfonaHTML({ tela: "chk", id: "sec-x", titulo: "X", n: 1, corpo: "<div>t</div>" }) + sanfonaHTML({ tela: "chk", id: "sec-y", titulo: "Y", n: 1, corpo: "<div>t</div>" });
    const r = [...document.querySelectorAll(".sanf")].map((s) => s.classList.contains("fechada"));
    localStorage.removeItem("flow_chk_fechadas"); return r;
  });
  checa(leg[0] === true && leg[1] === false, `${L}: o estado antigo do Checklists (flow_chk_fechadas) não foi lido (${leg})`);

  // valor inválido no aparelho não quebra
  const lixo = await pag.evaluate(() => { localStorage.setItem("flow_sanf_teste", "[1,2"); const a = sanfonaFechadas("teste"); localStorage.setItem("flow_sanf_teste", "[1]"); const b = sanfonaFechadas("teste"); localStorage.removeItem("flow_sanf_teste"); return [Object.keys(a).length, Object.keys(b).length]; });
  checa(lixo[0] === 0 && lixo[1] === 0, `${L}: valor inválido no aparelho quebrou a leitura (${lixo})`);

  checa(erros.length === 0, `${L}: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("sanfona.mjs ok");
