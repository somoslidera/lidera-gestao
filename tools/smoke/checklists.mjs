// Teste de Checklists (#222): (1) a partir de 641 px só a lista rola por dentro (título, setores e filtro parados), com o
// subtítulo da seção preso no topo da lista; no celular a página rola e os setores ficam presos; (2) subtítulos são sanfonas
// (recolhe/expande, contagem quando recolhida, Recolher tudo/Expandir tudo, estado no aparelho) e a folha impressa sai sempre
// com todas as tarefas; (3) Cancelar a edição descarta o que mudou (pergunta antes) e sem mudança sai direto.
// Sem rolagem lateral e sem erro de JS. Prints em prints/checklists-*.png.
//
//   python3 ../preview_build.py && node checklists.mjs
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

async function abrir(ctx) {
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock por padrão (5 checklists padrão)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(1500);
  await pag.evaluate(() => { try { localStorage.removeItem("flow_chk_fechadas"); } catch (e) {} go("checklists"); });
  await pag.waitForTimeout(500);
  return { pag, erros };
}

for (const largura of [1280, 390]) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: largura < 600 });
  const { pag, erros } = await abrir(ctx);
  const L = `${largura}`;

  // ---------- (1) rolagem ----------
  const rol = await pag.evaluate(async () => {
    const v = document.getElementById("view"), l = v.querySelector(".chk-lista"), pagRola = innerWidth <= 900;
    const quem = pagRola ? document.scrollingElement : v.closest(".content");
    const sub = v.querySelector(":scope>.pill-filter.subabas"), ttl = v.querySelector(".chk-card .ttl");
    const antes = { sub: sub.getBoundingClientRect().top, ttl: ttl.getBoundingClientRect().top };
    const interna = l.classList.contains("chk-rola") && getComputedStyle(l).overflowY === "auto";
    const r = { interna, listaRola: l.scrollHeight > l.clientHeight + 20, paginaSobra: quem.scrollHeight - quem.clientHeight,
      lado: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    if (interna) {
      l.scrollTop = l.scrollHeight;
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      r.parados = Math.abs(sub.getBoundingClientRect().top - antes.sub) < 2 && Math.abs(ttl.getBoundingClientRect().top - antes.ttl) < 2;
      r.chegouFim = l.scrollTop + l.clientHeight >= l.scrollHeight - 2;
      const lb = l.getBoundingClientRect(); r.listaNaTela = lb.bottom <= (pagRola ? innerHeight : quem.getBoundingClientRect().bottom) + 2;
      // subtítulo preso no topo da lista: o que está no topo da lista é um subtítulo de seção
      const el = document.elementFromPoint(lb.left + 60, lb.top + 6); r.subPreso = !!(el && el.closest(".chk-sec-h"));
    } else {
      quem.scrollTop = quem.scrollHeight;
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      r.paginaRolou = quem.scrollTop > 40;
      const tb = document.querySelector(".topbar");
      r.subPresa = sub.classList.contains("aba-fixa") && Math.abs(sub.getBoundingClientRect().top - tb.getBoundingClientRect().bottom) <= 2;
    }
    return r;
  });
  if (largura > 640) {
    checa(rol.interna, `${L}: a lista não rola por dentro`);
    checa(rol.listaRola, `${L}: a lista da demonstração devia passar da altura (rolagem interna)`);
    checa(rol.paginaSobra <= 2, `${L}: a página ainda rola (${rol.paginaSobra}px); devia rolar só a lista`);
    checa(rol.parados, `${L}: título ou setores andaram ao rolar a lista`);
    checa(rol.chegouFim && rol.listaNaTela, `${L}: o fim da lista não fica visível`);
    checa(rol.subPreso, `${L}: o subtítulo da seção não fica preso no topo da lista`);
  } else {
    checa(!rol.interna, `${L}: no celular a página é que rola, não a lista`);
    checa(rol.paginaRolou, `${L}: a página não rolou`);
    checa(rol.subPresa, `${L}: os setores não ficaram presos abaixo do topo`);
  }
  checa(rol.lado <= 1, `${L}: rolagem lateral (${rol.lado}px)`);
  await pag.screenshot({ path: join(PRINTS, `checklists-${largura}-rolada.png`) });

  // ---------- (2) sanfonas ----------
  await pag.evaluate(() => { const l = document.querySelector("#view .chk-lista"); l.scrollTop = 0; (document.scrollingElement).scrollTop = 0; });
  const s1 = await pag.evaluate(() => {
    const secs = [...document.querySelectorAll("#view .chk-sec[data-sec]")], s = secs[0];
    s.querySelector(".chk-sec-h").click();
    const n = s.querySelector(".chk-sec-n");
    return { nSec: secs.length, fechou: s.classList.contains("fechada"), linhasSomem: getComputedStyle(s.querySelector(".chk-sec-l")).display === "none",
      conta: n && getComputedStyle(n).display !== "none" ? n.textContent.trim() : "", aria: s.querySelector(".chk-sec-h").getAttribute("aria-expanded"),
      salvo: !!JSON.parse(localStorage.getItem("flow_chk_fechadas") || "{}")[s.dataset.sec], sid: s.dataset.sec,
      chev: getComputedStyle(s.querySelector(".chk-sec-h .ux-ic")).transform, chevAberta: getComputedStyle(secs[1].querySelector(".chk-sec-h .ux-ic")).transform };
  });
  checa(s1.nSec >= 2, `${L}: seções não viraram sanfona (${s1.nSec})`);
  checa(s1.fechou && s1.linhasSomem, `${L}: clicar no subtítulo não recolheu`);
  checa(/^\d+ ite(m|ns)$/.test(s1.conta), `${L}: recolhida sem a contagem de itens ("${s1.conta}")`);
  checa(s1.chev !== "none" && s1.chevAberta === "none", `${L}: o chevron não gira ao recolher (${s1.chev} / ${s1.chevAberta})`);
  checa(s1.aria === "false" && s1.salvo, `${L}: estado da sanfona não foi guardado no aparelho`);
  await pag.waitForTimeout(300);   // fim do giro do chevron
  await pag.screenshot({ path: join(PRINTS, `checklists-${largura}-sanfona.png`) });
  // estado volta depois de redesenhar a tela
  const persiste = await pag.evaluate((sid) => { viewChecklists(); return document.querySelector(`#view .chk-sec[data-sec="${sid}"]`).classList.contains("fechada"); }, s1.sid);
  checa(persiste, `${L}: a seção recolhida abriu de novo ao redesenhar`);
  const todas = await pag.evaluate(() => {
    const bt = (t) => [...document.querySelectorAll("#view .chk-sanf-acoes button")].find((b) => b.textContent.trim() === t);
    bt("Recolher tudo").click();
    const secs = [...document.querySelectorAll("#view .chk-sec[data-sec]")];
    const recolheu = secs.every((s) => s.classList.contains("fechada"));
    // impressão com tudo recolhido: a folha traz todas as tarefas
    window.print = () => {}; chkImprimir();
    const cl = DB.checklists.find((c) => c.id === chkSel), area = document.getElementById("chkPrintArea").textContent;
    const faltam = cl.secoes.flatMap((s) => s.tarefas.map((t) => t.nome)).filter((n) => !area.includes(n));
    bt("Expandir tudo").click();
    const expandiu = secs.every((s) => !s.classList.contains("fechada"));
    return { recolheu, expandiu, faltam: faltam.length, guardado: Object.keys(JSON.parse(localStorage.getItem("flow_chk_fechadas") || "{}")).length };
  });
  checa(todas.recolheu, `${L}: Recolher tudo não recolheu todas`);
  checa(todas.expandiu && todas.guardado === 0, `${L}: Expandir tudo não abriu todas`);
  checa(todas.faltam === 0, `${L}: a folha impressa perdeu ${todas.faltam} tarefa(s) com as seções recolhidas`);

  // ---------- (3) Cancelar a edição ----------
  if (largura === 1280) {
    const ed = await pag.evaluate(async () => {
      const espera = () => new Promise((ok) => setTimeout(ok, 60));
      const antes = JSON.stringify(DB.checklists), r = {};
      // sem mudança: sai direto, sem perguntar
      document.querySelector("#topActions .chk-ed-entrar").click(); await espera();
      r.temCancelar = !!document.querySelector("#topActions .chk-ed-cancelar");
      document.querySelector("#topActions .chk-ed-cancelar").click(); await espera();
      r.semPergunta = !document.getElementById("uxConfirm") && !chkEdit;
      // com mudança: renomeia uma tarefa, acrescenta tarefa e seção, exclui nada; Cancelar pergunta
      document.querySelector("#topActions .chk-ed-entrar").click(); await espera();
      const inp = document.querySelector("#view .chk-sec-ed input.input[onchange^='chkRenTarefa']");
      inp.value = "Tarefa trocada no teste"; inp.dispatchEvent(new Event("change")); await espera();
      const cl = DB.checklists.find((c) => c.id === chkSel); chkAddTarefa(cl.id, cl.secoes[0].id); chkAddSecao(cl.id); await espera();
      r.mudou = JSON.stringify(DB.checklists) !== antes;
      document.querySelector("#topActions .chk-ed-cancelar").click(); await espera();
      const cf = document.getElementById("uxConfirm"); r.perguntou = !!cf;
      // "Continuar editando" mantém tudo
      await new Promise((ok) => setTimeout(ok, 450));
      cf.querySelector('[data-a="0"]').click(); await espera();
      r.continua = chkEdit && JSON.stringify(DB.checklists) !== antes;
      document.querySelector("#topActions .chk-ed-cancelar").click(); await new Promise((ok) => setTimeout(ok, 450));
      document.querySelector('#uxConfirm [data-a="1"]').click(); await espera();
      r.voltou = JSON.stringify(DB.checklists) === antes; r.saiu = !chkEdit && !!document.querySelector("#topActions .chk-ed-entrar");
      // Nova checklist + Cancelar: a nova sai
      const n0 = DB.checklists.length; chkNova(); await espera(); r.criou = DB.checklists.length === n0 + 1;
      document.querySelector("#topActions .chk-ed-cancelar").click(); await new Promise((ok) => setTimeout(ok, 450));
      const cf2 = document.getElementById("uxConfirm"); if (cf2) cf2.querySelector('[data-a="1"]').click(); await espera();
      r.novaSaiu = DB.checklists.length === n0 && JSON.stringify(DB.checklists) === antes && DB.checklists.some((c) => c.id === chkSel);
      // Concluir mantém a mudança (e volta ao normal no fim do teste)
      document.querySelector("#topActions .chk-ed-entrar").click(); await espera();
      const i2 = document.querySelector("#view .chk-sec-ed input.input[onchange^='chkRenTarefa']"); const nomeAntigo = i2.value;
      i2.value = "Tarefa concluída no teste"; i2.dispatchEvent(new Event("change")); await espera();
      document.querySelector("#topActions .chk-ed-concluir").click(); await espera();
      r.concluiu = !chkEdit && JSON.stringify(DB.checklists).includes("Tarefa concluída no teste");
      return r;
    });
    checa(ed.temCancelar, "edição sem o botão Cancelar");
    checa(ed.semPergunta, "Cancelar sem mudança devia sair direto, sem perguntar");
    checa(ed.mudou && ed.perguntou, "Cancelar com mudança não perguntou antes de descartar");
    checa(ed.continua, "Continuar editando perdeu as mudanças ou saiu da edição");
    checa(ed.voltou && ed.saiu, "Cancelar não devolveu as checklists como eram");
    checa(ed.criou && ed.novaSaiu, "Cancelar depois de Nova checklist não tirou a checklist nova");
    checa(ed.concluiu, "Concluir edição não manteve a mudança");
  }
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}
await nav.close();
srv.close();
if (falhas.length) { console.error("checklists: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`checklists: ok (prints em ${PRINTS})`);
