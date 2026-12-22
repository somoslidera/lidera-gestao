// Teste do Fluxo de Caixa por Dia · Semana · Mês (#51, parte 1), contra o restaurante fictício do preview (_site/, sem banco):
//  - sem escolha, o computador abre em Dia (como antes) e o celular já abre por Semana;
//  - num período que cobre todo o histórico do mock, cada mês (e cada semana, de segunda a domingo) soma exatamente o que a
//    visão Dia mostra naquele mês/semana: entradas, saídas, saldo do período e o saldo acumulado no fim do grupo; a linha
//    "Total do período" bate com o total da visão Dia (os números da visão Dia são lidos na própria página: tabela em 1280 px, cartões em 390 px);
//  - ▸ abre o detalhe do grupo (os mesmos movimentos, com a contagem do grupo) e ▾ recolhe;
//  - a escolha fica lembrada no aparelho depois de recarregar;
//  - imprimir (imprimirTela → #printArea) sai na visão escolhida, com o detalhe só dos grupos abertos;
//  - 390 px: tabela em cartões (table.tc), sem rolagem lateral em nenhuma visão, ▸ com 40 px.
// Sem erro de JS e sem chamada ao banco. 1280 e 390 px.
//
//   python3 ../preview_build.py && node fluxo-agrupa.mjs
import { chromium } from "playwright";
import { fixarRelogio } from "./_relogio.mjs";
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
const perto = (a, b) => Math.abs(a - b) < 0.005;

async function abrirFluxo(pag) {
  await pag.evaluate(() => { finTab = "fluxo"; go("financeiro"); });
  await pag.waitForTimeout(300);
  // período que cobre todo o histórico do mock e os previstos
  await pag.evaluate(() => { const h = hojeISO(); finDe = diasSoma(h, -150); finAte = diasSoma(h, 95); viewFinanceiro(); });
  await pag.waitForTimeout(300);
}
const visaoOn = (pag) => pag.evaluate(() => { const b = document.querySelector(".fx-visao button.on"); return b ? b.getAttribute("data-fxv") : ""; });
const semRolagem = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const grupos = (pag) => pag.evaluate(() => {
  const n = (t) => { t = (t || "").replace(/\s/g, ""); if (!t || t === "—") return 0; const neg = /[-−]/.test(t); const v = parseFloat(t.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -v : v; };
  const t = document.querySelector("table.fx-tab");
  if (!t) return null;
  const gs = [...t.querySelectorAll("tr.fx-grp")].map((tr) => { const c = tr.children; const m = (((c[0].querySelector(".fx-n") || {}).textContent || "").match(/^(\d+) movimento/) || [])[1];
    return { k: tr.getAttribute("data-fxg"), ent: n(c[1].textContent), sai: n(c[2].textContent), sal: n(c[3].textContent), acc: n(c[4].textContent), qtd: +m || 0 }; });
  const f = t.querySelector("tfoot tr.fx-tot").children;
  return { visao: t.getAttribute("data-fx-visao"), gs, tot: { ent: n(f[1].textContent), sai: n(f[2].textContent), sal: n(f[3].textContent), acc: n(f[4].textContent) } };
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
  await abrirFluxo(pag);

  // 1) padrão: Dia no computador, Semana no celular
  checa(await pag.locator(".fx-visao button").count() === 6, `${largura}: sem o alternador Dia · Semana · Mês · Trimestre · Semestre · Ano`);
  const padrao = await visaoOn(pag);
  checa(padrao === (mob ? "semana" : "dia"), `${largura}: visão padrão "${padrao}" (esperado ${mob ? "semana" : "dia"})`);
  if (!mob) checa(await pag.locator("table.fx-tab").count() === 0, `${largura}: a visão Dia não pode mostrar a tabela agrupada`);

  // 2) referência da visão Dia, lida NA MESMA página que depois confere Semana e Mês (#511: antes a referência vinha só da
  //    página de 1280 px e era comparada com a página de 390 px — duas cargas diferentes do mock; se uma delas lia um estado
  //    diferente, o vermelho parecia bug de dinheiro). No celular a visão Dia são cartões; no computador, a tabela.
  //    Lê duas vezes, 400 ms entre elas, e só segue quando as duas leituras são iguais (tela terminou de desenhar).
  const lerDia = () => pag.evaluate((mobile) => {
    const n = (t) => { t = (t || "").replace(/\s/g, ""); if (!t || t === "—") return 0; const neg = /[-−]/.test(t); const v = parseFloat(t.replace(/[^\d,]/g, "").replace(",", ".")) || 0; return neg ? -v : v; };
    const m = {}, s = {}; let dia = "", tot = { ent: 0, sai: 0, acc: 0, qtd: 0 };
    const seg = (iso) => { const d = new Date(iso + "T12:00:00"); return diasSoma(iso, -((d.getDay() + 6) % 7)); };
    const soma = (dia, e, sa, ac) => {
      for (const [mapa, k] of [[m, "m" + dia.slice(0, 7)], [s, "s" + seg(dia)]]) { const g = mapa[k] || (mapa[k] = { ent: 0, sai: 0, acc: 0, qtd: 0 }); g.ent += e; g.sai += sa; g.acc = ac; g.qtd++; }
      tot.ent += e; tot.sai += sa; tot.acc = ac; tot.qtd++;
    };
    if (mobile) {
      const cs = [...document.querySelectorAll("#view div")].filter((d) => d.style.borderRadius === "12px" && /Saldo após/.test(d.textContent) && d.children.length >= 3);
      for (const c of cs) {
        const topo = c.children[0], d = (topo.children[0].textContent.match(/(\d{2})\/(\d{2})\/(\d{4})/) || []);
        if (!d.length) continue;
        const v = topo.children[1].textContent;
        const valor = Math.abs(n(v));
        soma(`${d[3]}-${d[2]}-${d[1]}`, /^\s*\+/.test(v) ? valor : 0, /^\s*\+/.test(v) ? 0 : valor, n(c.querySelector("b").textContent));
      }
    } else {
      const t = [...document.querySelectorAll("#view table")].find((x) => x.tHead && /^Dia/.test(x.tHead.textContent.trim()));
      for (const tr of t.tBodies[0].rows) {
        const c = tr.children; if (c.length < 6) continue;
        const d = (c[0].textContent.match(/(\d{2})\/(\d{2})\/(\d{4})/) || []); if (d.length) dia = `${d[3]}-${d[2]}-${d[1]}`;
        soma(dia, n(c[2].textContent), n(c[3].textContent), n(c[4].textContent));
      }
    }
    return { mes: m, semana: s, tot };
  }, mob);
  if (mob) { await pag.locator('.fx-visao button[data-fxv="dia"]').click(); await pag.waitForTimeout(300); }
  let REF = await lerDia();
  for (let t = 0; t < 10; t++) {
    await pag.waitForTimeout(400);
    const de = await lerDia();
    if (JSON.stringify(de) === JSON.stringify(REF)) break;
    REF = de;   // a tela ainda mexia: lê de novo
  }
  checa(REF.tot.qtd > 20, `${largura}: visão Dia com poucos movimentos no mock (${REF.tot.qtd})`);
  checa(Object.keys(REF.mes).length >= 3, `${largura}: o mock deveria ter movimentos em 3 meses ou mais (${Object.keys(REF.mes).length})`);
  if (!mob) { await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; const b = document.querySelector(".fx-bar"); if (b) b.scrollIntoView({ block: "start" }); }); await pag.screenshot({ path: join(PRINTS, `fluxo-agrupa-dia-${largura}.png`) }); }

  // 3) Semana e Mês: grupos somam a visão Dia
  for (const v of ["semana", "mes"]) {
    await pag.locator(`.fx-visao button[data-fxv="${v}"]`).click();
    await pag.waitForTimeout(300);
    checa(await visaoOn(pag) === v, `${largura}: o botão ${v} não ficou marcado`);
    const G = await grupos(pag);
    checa(G && G.visao === v, `${largura}: sem a tabela agrupada por ${v}`);
    if (!G) continue;
    const ref = REF[v];
    checa(G.gs.length === Object.keys(ref).length, `${largura}/${v}: ${G.gs.length} grupos, a visão Dia tem ${Object.keys(ref).length}`);
    checa(G.gs.length >= 2, `${largura}/${v}: precisa de mais de um grupo para testar`);
    for (const g of G.gs) {
      const r = ref[g.k];
      if (!r) { checa(false, `${largura}/${v}: grupo ${g.k} não existe na visão Dia`); continue; }
      checa(perto(g.ent, r.ent) && perto(g.sai, r.sai), `${largura}/${v} ${g.k}: entradas/saídas ${g.ent}/${g.sai} ≠ Dia ${r.ent.toFixed(2)}/${r.sai.toFixed(2)}`);
      checa(perto(g.sal, g.ent - g.sai), `${largura}/${v} ${g.k}: saldo do período ${g.sal} ≠ entradas − saídas`);
      checa(perto(g.acc, r.acc), `${largura}/${v} ${g.k}: acumulado ${g.acc} ≠ Dia ${r.acc}`);
      checa(g.qtd === r.qtd, `${largura}/${v} ${g.k}: ${g.qtd} movimentos ≠ Dia ${r.qtd}`);
    }
    checa(perto(G.tot.ent, REF.tot.ent) && perto(G.tot.sai, REF.tot.sai) && perto(G.tot.acc, REF.tot.acc), `${largura}/${v}: total ${JSON.stringify(G.tot)} ≠ Dia ${JSON.stringify(REF.tot)}`);
    checa(perto(G.tot.sal, G.tot.ent - G.tot.sai), `${largura}/${v}: saldo total ≠ entradas − saídas`);
    // nada aberto por padrão
    checa(await pag.locator("table.fx-tab tr.fx-det.on").count() === 0, `${largura}/${v}: grupo aberto sem clicar`);
    if (mob) {
      checa(await pag.evaluate(() => getComputedStyle(document.querySelector("table.fx-tab tr.fx-grp")).display) === "grid", `${largura}/${v}: a tabela não virou cartões`);
      const sobra = await semRolagem(pag);
      checa(sobra <= 1, `${largura}/${v}: rolagem lateral de ${sobra}px`);
    }
    await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; const b = document.querySelector(".fx-bar"); if (b) b.scrollIntoView({ block: "start" }); }); await pag.screenshot({ path: join(PRINTS, `fluxo-agrupa-${v}-${largura}.png`) });
  }

  // 4) ▸ expande e recolhe (no Mês, 2º grupo)
  const tg = pag.locator("table.fx-tab tr.fx-grp").nth(1).locator("button.fx-tg");
  const det = pag.locator("table.fx-tab tr.fx-det").nth(1);
  checa(!(await det.isVisible()), `${largura}: detalhe visível antes de clicar ▸`);
  if (mob) { const bb = await tg.boundingBox(); checa(bb && bb.height >= 38 && bb.width >= 38, `${largura}: ▸ menor que 38 px (${bb && bb.width}×${bb && bb.height})`); }
  await tg.click();
  await pag.waitForTimeout(150);
  checa(await det.isVisible(), `${largura}: ▸ não abriu o detalhe`);
  checa((await tg.getAttribute("aria-expanded")) === "true", `${largura}: aria-expanded não virou true`);
  const qtdGrupo = (await grupos(pag)).gs[1].qtd;
  const qtdDet = mob
    ? await det.evaluate((tr) => [...tr.querySelectorAll("td > div")].filter((d) => /Saldo após/.test(d.textContent) && d.parentElement.tagName === "TD").length)
    : await det.evaluate((tr) => tr.querySelectorAll("table.fx-sub tbody tr").length);
  checa(qtdDet === qtdGrupo, `${largura}: o detalhe tem ${qtdDet} movimentos, o grupo diz ${qtdGrupo}`);
  if (mob) { const sobra = await semRolagem(pag); checa(sobra <= 1, `${largura}: rolagem lateral com o grupo aberto (${sobra}px)`); }
  await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; const b = document.querySelectorAll("table.fx-tab tr.fx-grp")[1]; if (b) b.scrollIntoView({ block: "start" }); }); await pag.screenshot({ path: join(PRINTS, `fluxo-agrupa-mes-aberto-${largura}.png`) });

  // 5) impressão na visão escolhida (Mês, com 1 grupo aberto)
  const pr = await pag.evaluate(() => {
    window.print = () => {}; imprimirTela();
    const pa = document.getElementById("printArea"); const t = pa && pa.querySelector("table.fx-tab");
    const r = { tem: !!t, visao: t && t.getAttribute("data-fx-visao"), grupos: t ? t.querySelectorAll("tr.fx-grp").length : 0,
      abertos: t ? t.querySelectorAll("tr.fx-det.on").length : 0,
      fechadosOcultos: t ? [...t.querySelectorAll("tr.fx-det:not(.on)")].every((x) => getComputedStyle(x).display === "none") : false,
      rot: pa ? /Visão por mês/.test(pa.textContent) : false, botoes: pa ? pa.querySelectorAll("button").length : -1 };
    return r;
  });
  checa(pr.tem && pr.visao === "mes", `${largura}: impressão não saiu na visão Mês: ${JSON.stringify(pr)}`);
  checa(pr.abertos === 1 && pr.fechadosOcultos, `${largura}: impressão deveria trazer só o grupo aberto: ${JSON.stringify(pr)}`);
  checa(pr.rot, `${largura}: impressão sem a linha "Visão por mês"`);
  checa(pr.botoes === 0, `${largura}: impressão com botões`);
  await pag.waitForTimeout(2700);   // imprimirTela limpa a folha sozinha
  // ▾ recolhe
  await tg.click();
  await pag.waitForTimeout(150);
  checa(!(await det.isVisible()), `${largura}: ▾ não recolheu o detalhe`);

  // impressão na visão Dia sai sem agrupar
  await pag.locator('.fx-visao button[data-fxv="dia"]').click();
  await pag.waitForTimeout(300);
  const prDia = await pag.evaluate(() => { window.print = () => {}; imprimirTela(); const pa = document.getElementById("printArea");
    return { agrupada: !!pa.querySelector("table.fx-tab"), rot: /Visão por dia/.test(pa.textContent) }; });
  checa(!prDia.agrupada && prDia.rot, `${largura}: impressão da visão Dia: ${JSON.stringify(prDia)}`);
  await pag.waitForTimeout(2700);
  if (mob) { const sobra = await semRolagem(pag); checa(sobra <= 1, `${largura}/dia: rolagem lateral de ${sobra}px`); }

  // 6) preferência lembrada no aparelho: escolhe Mês, recarrega, volta ao Fluxo
  await pag.locator('.fx-visao button[data-fxv="mes"]').click();
  await pag.waitForTimeout(200);
  await pag.reload({ waitUntil: "load" });
  await pag.waitForTimeout(2500);
  await abrirFluxo(pag);
  checa(await visaoOn(pag) === "mes", `${largura}: a visão Mês não ficou lembrada depois de recarregar (${await visaoOn(pag)})`);
  checa(await pag.locator('table.fx-tab[data-fx-visao="mes"]').count() === 1, `${largura}: depois de recarregar, sem a tabela por mês`);

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("fluxo-agrupa: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`fluxo-agrupa: ok (prints em ${PRINTS})`);
