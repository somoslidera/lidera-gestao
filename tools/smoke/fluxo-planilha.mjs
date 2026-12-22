// Teste do Fluxo de Caixa em planilha (#145), contra o restaurante fictício do preview (_site/, sem banco):
//  - no computador há o alternador Lista · Planilha; sem escolha, abre em Lista (como antes);
//  - para Dia, Semana e Mês, num período que cobre todo o mock: a planilha tem uma coluna por período da lista, e em cada
//    coluna entradas, saídas, saldo do período e saldo acumulado batem com o mesmo período na lista; a soma das categorias
//    de cada coluna bate com o total de entradas/saídas (e as subcategorias com a categoria); o saldo inicial de cada coluna
//    é o acumulado da anterior; a coluna Total bate com o total da lista;
//  - rolar a caixa para o lado mantém a coluna de nomes no lugar (e rolar para baixo mantém o cabeçalho);
//  - ▸ abre e recolhe as subcategorias de uma categoria;
//  - a escolha fica lembrada depois de recarregar;
//  - imprimir sai em paisagem, em blocos de até 8 períodos com a coluna de nomes, sem botões, e cobre todas as colunas;
//  - 390 px: sem o alternador, continua a lista (mesmo com Planilha guardada), sem rolagem lateral.
// Sem erro de JS e sem chamada ao banco.
//
//   python3 ../preview_build.py && node fluxo-planilha.mjs
import { chromium } from "playwright";
import { fixarRelogio } from "./_relogio.mjs";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };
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
const perto = (a, b) => Math.abs(a - b) < 0.011;

async function abrirFluxo(pag) {
  await pag.evaluate(() => { finTab = "fluxo"; go("financeiro"); });
  await pag.waitForTimeout(300);
  await pag.evaluate(() => { const h = hojeISO(); finDe = diasSoma(h, -150); finAte = diasSoma(h, 95); viewFinanceiro(); });
  await pag.waitForTimeout(300);
}
const ligado = (pag, sel, attr) => pag.evaluate(([s, a]) => { const b = document.querySelector(s + " button.on"); return b ? b.getAttribute(a) : ""; }, [sel, attr]);
const semRolagem = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// lista: totais por período (chave igual à da planilha: dYYYY-MM-DD, sYYYY-MM-DD, mYYYY-MM)
const lerLista = (pag) => pag.evaluate(() => {
  const n = (t) => { t = (t || "").replace(/\s/g, ""); if (!t || t === "—") return 0; const neg = /[-−]/.test(t); const v = parseFloat(t.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -v : v; };
  const per = {}, ordem = [];
  const ag = document.querySelector("table.fx-tab");
  if (ag) {
    for (const tr of ag.querySelectorAll("tr.fx-grp")) { const c = tr.children; const k = tr.getAttribute("data-fxg");
      per[k] = { ent: n(c[1].textContent), sai: n(c[2].textContent), sal: n(c[3].textContent), acc: n(c[4].textContent) }; ordem.push(k); }
  } else {
    const t = [...document.querySelectorAll("#view table")].find((x) => x.tHead && /^Dia/.test(x.tHead.textContent.trim()));
    let dia = "";
    for (const tr of t.tBodies[0].rows) { const c = tr.children; if (c.length < 6) continue;
      const d = (c[0].textContent.match(/(\d{2})\/(\d{2})\/(\d{4})/) || []); if (d.length) dia = `${d[3]}-${d[2]}-${d[1]}`;
      const k = "d" + dia; if (!per[k]) { per[k] = { ent: 0, sai: 0, acc: 0 }; ordem.push(k); }
      per[k].ent += n(c[2].textContent); per[k].sai += n(c[3].textContent); per[k].acc = n(c[4].textContent); }
    for (const k of ordem) per[k].sal = per[k].ent - per[k].sai;
  }
  const tot = { ent: 0, sai: 0 }; for (const k of ordem) { tot.ent += per[k].ent; tot.sai += per[k].sai; }
  tot.acc = ordem.length ? per[ordem[ordem.length - 1]].acc : 0;
  return { per, ordem, tot };
});

// planilha (a da tela): valor de cada linha em cada coluna
const lerPlanilha = (pag) => pag.evaluate(() => {
  const n = (t) => { t = (t || "").replace(/\s/g, ""); if (!t || t === "—") return 0; const neg = /[-−]/.test(t); const v = parseFloat(t.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -v : v; };
  const t = document.querySelector("#view .fxp-box table.fxp-tab");
  if (!t) return null;
  const ths = [...t.tHead.rows[0].children];
  const cols = ths.slice(1).map((th) => th.getAttribute("data-fxp-col") || "TOTAL");
  const linhas = [...t.tBodies[0].rows].map((tr) => ({ l: tr.getAttribute("data-fxp-l"), g: tr.getAttribute("data-g"), pai: tr.getAttribute("data-k"),
    v: [...tr.children].slice(1).map((td) => n(td.textContent)) }));
  return { visao: t.getAttribute("data-fxp-visao"), cols, linhas };
});

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
  await fixarRelogio(ctx);  // relógio fixo (#450)
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);

  if (mob) {
    // celular: sem alternador e sempre a lista, mesmo com Planilha guardada no aparelho
    await pag.evaluate(() => { try { localStorage.setItem("flow_fluxo_modo", "planilha"); } catch (e) {} });
    await abrirFluxo(pag);
    checa(await pag.locator(".fxp-modo").count() === 0, `${largura}: o alternador Lista · Planilha não deveria aparecer no celular`);
    checa(await pag.locator(".fxp-tab").count() === 0, `${largura}: a planilha não deveria aparecer no celular`);
    checa(await pag.locator(".fx-visao button").count() === 6, `${largura}: sem o Ver por (dia, semana, mês, trimestre, semestre, ano)`);
    for (const v of ["dia", "semana", "mes"]) {
      await pag.locator(`.fx-visao button[data-fxv="${v}"]`).click(); await pag.waitForTimeout(250);
      const sobra = await semRolagem(pag); checa(sobra <= 1, `${largura}/${v}: rolagem lateral de ${sobra}px`);
    }
    await pag.screenshot({ path: join(PRINTS, `fluxo-planilha-${largura}.png`) });
  } else {
    await abrirFluxo(pag);
    checa(await pag.locator(".fxp-modo button").count() === 2, `${largura}: sem o alternador Lista · Planilha`);
    checa(await ligado(pag, ".fxp-modo", "data-fxm") === "lista", `${largura}: sem escolha deveria abrir em Lista`);
    checa(await pag.locator(".fxp-tab").count() === 0, `${largura}: planilha aparecendo sem escolher`);

    for (const v of ["dia", "semana", "mes"]) {
      // lista
      await pag.locator('.fxp-modo button[data-fxm="lista"]').click(); await pag.waitForTimeout(250);
      await pag.locator(`.fx-visao button[data-fxv="${v}"]`).click(); await pag.waitForTimeout(300);
      const LI = await lerLista(pag);
      checa(LI.ordem.length >= 2, `${largura}/${v}: lista com poucos períodos (${LI.ordem.length})`);
      // planilha
      await pag.locator('.fxp-modo button[data-fxm="planilha"]').click(); await pag.waitForTimeout(300);
      checa(await ligado(pag, ".fxp-modo", "data-fxm") === "planilha", `${largura}/${v}: Planilha não ficou marcada`);
      checa(await ligado(pag, ".fx-visao", "data-fxv") === v, `${largura}/${v}: o Ver por mudou ao trocar para planilha`);
      const P = await lerPlanilha(pag);
      checa(P && P.visao === v, `${largura}/${v}: sem a planilha`);
      if (!P) continue;
      const per = P.cols.slice(0, -1);
      checa(P.cols[P.cols.length - 1] === "TOTAL", `${largura}/${v}: sem a coluna Total`);
      checa(JSON.stringify(per) === JSON.stringify(LI.ordem), `${largura}/${v}: colunas ${per.length} ≠ períodos da lista ${LI.ordem.length} (${per[0]}… vs ${LI.ordem[0]}…)`);
      const L = (l) => P.linhas.find((x) => x.l === l);
      const ini = L("ini"), ent = L("ent"), sai = L("sai"), sal = L("sal"), acc = L("acc");
      checa(ini && ent && sai && sal && acc, `${largura}/${v}: faltam linhas (saldo inicial, entradas, saídas, saldo do período, acumulado)`);
      if (!(ini && ent && sai && sal && acc)) continue;
      const gE = P.linhas.filter((x) => x.l === "ent-g"), gS = P.linhas.filter((x) => x.l === "sai-g");
      checa(gE.length >= 1 && gS.length >= 2, `${largura}/${v}: poucas categorias (${gE.length} de entrada, ${gS.length} de saída)`);
      let ok = 0;
      per.forEach((k, i) => {
        const r = LI.per[k]; if (!r) return;
        const somaE = gE.reduce((s, g) => s + g.v[i], 0), somaS = gS.reduce((s, g) => s + g.v[i], 0);
        const bate = perto(ent.v[i], r.ent) && perto(sai.v[i], r.sai) && perto(sal.v[i], r.sal) && perto(acc.v[i], r.acc)
          && perto(somaE, r.ent) && perto(somaS, r.sai) && perto(sal.v[i], ent.v[i] - sai.v[i])
          && (i === 0 || perto(ini.v[i], acc.v[i - 1])) && perto(acc.v[i], ini.v[i] + sal.v[i]);
        checa(bate, `${largura}/${v} ${k}: planilha ent/sai/sal/acc ${ent.v[i]}/${sai.v[i]}/${sal.v[i]}/${acc.v[i]} (categorias ${somaE.toFixed(2)}/${somaS.toFixed(2)}, inicial ${ini.v[i]}) ≠ lista ${r.ent.toFixed(2)}/${r.sai.toFixed(2)}/${r.sal.toFixed(2)}/${r.acc}`);
        if (bate) ok++;
      });
      // subcategorias somam a categoria, coluna a coluna (e na Total)
      for (const g of [...gE, ...gS]) { const subs = P.linhas.filter((x) => x.pai === g.g);
        checa(subs.length >= 1, `${largura}/${v}: categoria ${g.g} sem subcategoria`);
        g.v.forEach((val, i) => { const s = subs.reduce((a, x) => a + x.v[i], 0); if (!perto(s, val)) checa(false, `${largura}/${v} ${g.g} col ${P.cols[i]}: subcategorias ${s.toFixed(2)} ≠ ${val}`); }); }
      // coluna Total = total da lista
      const T = P.cols.length - 1;
      checa(perto(ent.v[T], LI.tot.ent) && perto(sai.v[T], LI.tot.sai) && perto(acc.v[T], LI.tot.acc) && perto(sal.v[T], LI.tot.ent - LI.tot.sai),
        `${largura}/${v}: Total ${ent.v[T]}/${sai.v[T]}/${sal.v[T]}/${acc.v[T]} ≠ lista ${LI.tot.ent.toFixed(2)}/${LI.tot.sai.toFixed(2)}/${LI.tot.acc}`);
      console.log(`  ${v}: ${ok}/${per.length} colunas batem com a lista`);
    }

    // rolar para o lado (Dia tem mais colunas): a coluna de nomes fica no lugar; rolar para baixo: o cabeçalho fica
    await pag.locator('.fx-visao button[data-fxv="dia"]').click(); await pag.waitForTimeout(300);
    const rol = await pag.evaluate(async () => {
      document.documentElement.style.scrollBehavior = "auto";
      const box = document.querySelector("#view .fxp-box"); box.scrollIntoView({ block: "start" });
      const nm = box.querySelector("tbody tr[data-fxp-l=acc] td.fxp-nm"), th = box.querySelector("thead th[data-fxp-col]");
      const antes = nm.getBoundingClientRect().left, thAntes = th.getBoundingClientRect().top;
      const larg = box.scrollWidth - box.clientWidth;
      box.scrollLeft = box.scrollWidth; box.scrollTop = box.scrollHeight;
      await new Promise((r) => setTimeout(r, 200));
      const b = box.getBoundingClientRect(), r = nm.getBoundingClientRect();
      const aqui = document.elementFromPoint(b.left + 20, r.top + r.height / 2);
      const thR = box.querySelector("thead th.fxp-nm").getBoundingClientRect();
      return { larg, rolou: box.scrollLeft, antes, depois: r.left, visivel: !!(aqui && aqui.closest("td.fxp-nm") === nm),
        thAntes, thDepois: th.getBoundingClientRect().top, boxTop: b.top, cantoOk: Math.abs(thR.left - b.left) < 3 && Math.abs(thR.top - b.top) < 3 };
    });
    checa(rol.larg > 200, `${largura}: a planilha por dia deveria ter rolagem lateral dentro da caixa (${rol.larg}px)`);
    checa(rol.rolou > 200, `${largura}: a caixa não rolou para o lado (${rol.rolou})`);
    checa(Math.abs(rol.depois - rol.antes) < 2 && rol.visivel, `${largura}: a coluna de nomes saiu do lugar ao rolar para o lado: ${JSON.stringify(rol)}`);
    checa(Math.abs(rol.thDepois - rol.boxTop) < 3, `${largura}: o cabeçalho não ficou fixo ao rolar para baixo: ${JSON.stringify(rol)}`);
    checa(rol.cantoOk, `${largura}: o canto (Valores em R$) não ficou fixo`);
    checa(await semRolagem(pag) <= 1, `${largura}: a página ganhou rolagem lateral (a rolagem tem que ficar dentro da caixa)`);
    await pag.screenshot({ path: join(PRINTS, `fluxo-planilha-dia-rolado-${largura}.png`) });

    // ▸ abre e recolhe as subcategorias (Mês)
    await pag.locator('.fx-visao button[data-fxv="mes"]').click(); await pag.waitForTimeout(300);
    await pag.evaluate(() => { const b = document.querySelector("#view .fxp-box"); b.scrollLeft = 0; b.scrollTop = 0; });
    const tgl = pag.locator('#view .fxp-box tr[data-fxp-l="sai-g"]').first().locator("button.fx-tg");
    const g = await pag.locator('#view .fxp-box tr[data-fxp-l="sai-g"]').first().getAttribute("data-g");
    const subsVis = () => pag.evaluate((k) => [...document.querySelectorAll("#view .fxp-box tr.fxp-sub")].filter((tr) => tr.getAttribute("data-k") === k && tr.offsetParent).length, g);
    checa(await subsVis() === 0, `${largura}: subcategorias visíveis antes do ▸`);
    await tgl.click(); await pag.waitForTimeout(150);
    checa(await subsVis() >= 1 && (await tgl.getAttribute("aria-expanded")) === "true", `${largura}: ▸ não abriu as subcategorias de ${g}`);
    await pag.evaluate(() => { document.querySelector("#view .fxp-box").scrollIntoView({ block: "start" }); });
    await pag.screenshot({ path: join(PRINTS, `fluxo-planilha-mes-${largura}.png`) });

    // impressão: paisagem, blocos de até 8 períodos, todas as colunas, categoria aberta continua aberta, sem botões
    const P = await lerPlanilha(pag);
    const pr = await pag.evaluate(() => {
      window.print = () => {}; imprimirTela();
      const pa = document.getElementById("printArea"); const ts = [...pa.querySelectorAll(".fxp-pr table.fxp-tab")];
      return { blocos: ts.length, cols: ts.flatMap((t) => [...t.querySelectorAll("thead th[data-fxp-col]")].map((th) => th.getAttribute("data-fxp-col"))),
        maxPorBloco: Math.max(0, ...ts.map((t) => t.querySelectorAll("thead th[data-fxp-col]").length)),
        nomes: ts.every((t) => t.querySelector("thead th.fxp-nm")), total: ts.length ? !!ts[ts.length - 1].querySelector("th.fxp-totc") : false,
        paisagem: document.body.classList.contains("print-rel-l"), botoes: pa.querySelectorAll("button").length,
        abertas: pa.querySelectorAll("tr.fxp-sub.on").length, rot: /em planilha/.test(pa.textContent), lista: !!pa.querySelector("table.fx-tab") };
    });
    checa(pr.blocos >= 1 && pr.nomes && pr.total, `${largura}: impressão sem os blocos da planilha: ${JSON.stringify(pr)}`);
    checa(JSON.stringify(pr.cols) === JSON.stringify(P.cols.slice(0, -1)), `${largura}: a impressão não cobre todas as colunas`);
    checa(pr.maxPorBloco <= 8, `${largura}: bloco impresso com ${pr.maxPorBloco} períodos`);
    checa(pr.paisagem, `${largura}: a planilha não saiu em paisagem`);
    checa(pr.botoes === 0, `${largura}: impressão com botões`);
    checa(pr.abertas >= 1, `${largura}: a categoria aberta saiu fechada na impressão`);
    checa(pr.rot && !pr.lista, `${largura}: impressão fora da planilha: ${JSON.stringify(pr)}`);
    await pag.waitForTimeout(2700);
    await tgl.click(); await pag.waitForTimeout(150);
    checa(await subsVis() === 0, `${largura}: ▾ não recolheu as subcategorias`);

    // lembrada depois de recarregar
    await pag.reload({ waitUntil: "load" });
    await pag.waitForTimeout(2500);
    await abrirFluxo(pag);
    checa(await ligado(pag, ".fxp-modo", "data-fxm") === "planilha", `${largura}: a Planilha não ficou lembrada depois de recarregar`);
    checa(await pag.locator("#view .fxp-box table.fxp-tab").count() === 1, `${largura}: depois de recarregar, sem a planilha`);
    // volta para a lista (o padrão de quem não escolheu continua Lista)
    await pag.locator('.fxp-modo button[data-fxm="lista"]').click(); await pag.waitForTimeout(250);
    checa(await pag.locator(".fxp-tab").count() === 0, `${largura}: Lista não tirou a planilha`);
  }

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("fluxo-planilha: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`fluxo-planilha: ok (prints em ${PRINTS})`);
