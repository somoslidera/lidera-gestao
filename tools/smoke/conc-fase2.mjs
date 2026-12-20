// Financeiro › Conciliação, fase 2 (#338, #357, #365): banco e Flow lado a lado; nome do banco no motivo; parcela conciliada
// ganha baixa na data do banco e Desfazer reabre; valor diferente vira juros/desconto na parcela; um boleto que quita 14 itens
// (conc_ref maior que o servidor guarda); marcar vários lançamentos para uma linha, com banco × marcado × diferença; editar a
// sugestão sem sair; lançar com competência em outro mês; regra aprendida por favorecido; transferência entre contas com as
// duas pontas; lote com resumo, uma gravação só e desfazer; "a conferir"; rede caindo; clique duplo; excluir lançamento
// conciliado; paginação e tempo de desenho com 4.500 linhas. Roda no extrato fictício do preview, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node conc-fase2.mjs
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

async function rodar(largura) {
  const L = largura;
  const erros = [], banco = [];
  let pag, ctx;
  // cada bloco começa num contexto novo: o restaurante fictício e o extrato voltam ao estado inicial (o DB do preview fica no aparelho)
  const abrir = async () => {
    if (ctx) await ctx.close();
    ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
    pag = await ctx.newPage();
    pag.on("pageerror", (e) => erros.push(String(e)));
    pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
    await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, com extrato de duas contas)
    await pag.waitForFunction(() => window.__concPreview && typeof go === "function" && document.getElementById("topActions"), null, { timeout: 20000 });
    await pag.waitForTimeout(400);
    await pag.evaluate(() => { finTab = "conc"; go("financeiro"); });
    await pag.waitForFunction(() => document.querySelectorAll("#conc_lista .conc-row").length > 0, null, { timeout: 20000 });
    await pag.waitForTimeout(200);
  };
  const linha = (txt) => pag.locator("#conc_lista .conc-row").filter({ hasText: txt }).first();
  const botao = (txt, nome) => linha(txt).locator("button", { hasText: new RegExp("^" + nome + "$") });
  const filtro = (k) => pag.click(`#conc_filtros button[data-filtro="${k}"]`).then(() => pag.waitForTimeout(150));
  const idDe = (desc, comp) => pag.evaluate(([d, c]) => { const t = concState.dados.transacoes.find((x) => x.descricao === d && (!c || x.complemento === c)); return t && t.id; }, [desc, comp || ""]);
  const foto = (nome) => (largura < 600 ? pag.screenshot({ path: join(PRINTS, nome) }) : null);
  const espera = (ms) => pag.waitForTimeout(ms || 350);

  // ---------- 1) lado a lado, motivo com o nome e avisos ----------
  await abrir();
  const lay = await pag.evaluate(() => {
    const r = document.querySelector("#conc_lista .conc-row"); const b = r.querySelector(".conc-banco").getBoundingClientRect(), f = r.querySelector(".conc-flow").getBoundingClientRect();
    return { cab: (document.querySelector(".conc-head") || {}).textContent || "", ladoALado: f.left >= b.right - 1 && Math.abs(f.top - b.top) < 12, embaixo: f.top >= b.bottom - 1,
      lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      cortados: Array.from(document.querySelectorAll("#conc_lista .conc-acoes button")).filter((x) => { const q = x.getBoundingClientRect(); return q.right > innerWidth + 1 || q.left < -1; }).length,
      kpis: document.getElementById("conc_kpis").textContent, aviso: (document.querySelector("#toastRoot > .conc-conf-aviso") || {}).textContent || "", naPagina: document.getElementById("conc_aviso").textContent,   // #464: "a conferir" fica na região de avisos
      conf: Object.keys(concState.prob).map((k) => concState.prob[k].tipo).sort().join(",") };
  });
  checa(/No banco/i.test(lay.cab) && (largura < 600 || /No Flow/i.test(lay.cab)), `${L}: cabeçalho sem "No banco" / "No Flow" (${lay.cab})`);
  checa(largura < 600 ? lay.embaixo : lay.ladoALado, `${L}: banco e Flow não estão ${largura < 600 ? "empilhados" : "lado a lado"}`);
  checa(!lay.lateral && !lay.cortados, `${L}: rolagem lateral (${lay.lateral}) ou botão cortado (${lay.cortados})`);
  checa(/A conferir\s*3/i.test(lay.kpis) && /3 linhas da conciliação a conferir/.test(lay.aviso) && !/a conferir/.test(lay.naPagina) && lay.conf === "orfa,removido,semMarca", `${L}: conferência não achou as 3 linhas (${lay.conf} · ${lay.kpis})`);
  const mot = await pag.evaluate(() => Array.from(document.querySelectorAll("#conc_lista .conc-row")).map((r) => ({ b: r.querySelector(".conc-banco").textContent, m: (r.querySelector(".conc-motivo") || {}).textContent || "" })));
  checa(mot.some((x) => /PAGTO BOLETO/.test(x.b) && /nome confere com o banco/.test(x.m)), `${L}: nenhuma sugestão diz que o nome confere`);
  checa(mot.some((x) => /ZULMIRA/.test(x.b) && /o nome no banco é outro/.test(x.m)), `${L}: sugestão com favorecido diferente não avisa`);
  checa(mot.some((x) => /ATACADO MODELO/.test(x.b) && /nome confere/.test(x.m)), `${L}: o boleto de 14 itens não foi sugerido pelo grupo da nota`);
  const jaVi = await pag.evaluate(() => Array.from(document.querySelectorAll("#conc_lista .conc-row")).map((r) => r.textContent).filter((t) => /PIX ENVIADO/.test(t)).map((t) => [/JOAQUIM/.test(t) ? "j" : /BERENICE/.test(t) ? "b" : "?", /já vi/.test(t)]));
  checa(jaVi.some((x) => x[0] === "j" && x[1]) && jaVi.some((x) => x[0] === "b" && !x[1]), `${L}: regra por favorecido errada (${JSON.stringify(jaVi)})`);
  if (largura < 600) { await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; window.scrollTo(0, 0); }); await pag.screenshot({ path: join(PRINTS, "conc-fase2-390.png"), fullPage: true }); }

  // ---------- 2) a conferir: resolver as três ----------
  await filtro("conf");
  checa(await pag.locator("#conc_lista .conc-row").count() === 3, `${L}: o filtro A conferir não lista 3`);
  await botao("EXCLUIDO", "Voltar para pendentes").click(); await espera();
  await botao("MARCA PERDIDA", "Marcar de novo").click(); await espera();
  await botao("GRAVACAO INCOMPLETA", "Confirmar conciliação").click(); await espera();
  const conf2 = await pag.evaluate(() => ({ n: Object.keys(concState.prob).length, ex: concState.dados.transacoes.find((t) => /EXCLUIDO/.test(t.descricao)).conc_tipo, mp: (concState.ix.get(concState.dados.transacoes.find((t) => /MARCA PERDIDA/.test(t.descricao)).id) || []).length, gi: concState.dados.transacoes.find((t) => /INCOMPLETA/.test(t.descricao)).conc_tipo, pill: !!document.querySelector('#conc_filtros button[data-filtro="conf"]:not(.on)') }));
  checa(conf2.n === 0 && !conf2.ex && conf2.mp === 1 && conf2.gi === "lanc", `${L}: conferência não resolveu (${JSON.stringify(conf2)})`);

  // ---------- 3) parcela em aberto: baixa na data do banco, Desfazer reabre; clique duplo ----------
  await abrir();
  const zid = await idDe("PIX ENVIADO", "ZULMIRA QUEXADA XAVIER");
  await pag.evaluate((id) => { concAceitar(id); concAceitar(id); }, zid); await espera();
  const pg = await pag.evaluate((id) => { const it = (concIndiceFlow().get(id) || [])[0]; const q = it.lanc.liquidacoes[it.idx]; const b = baixaDe(it.lanc.id, it.idx); const t = concTx(id); return { pago: q.pago, em: q.pagoEm, pg: q.conc.pg, baixa: b && b.data, tx: t.data, cham: window.__concChamadas.filter((c) => c.acao === "conciliar").length, caixa: liqDe(it.lanc)[it.idx].data }; }, zid);
  checa(pg.pago && pg.em === pg.tx && pg.pg === 1 && pg.baixa === pg.tx && pg.caixa === pg.tx && pg.cham === 1, `${L}: conciliar parcela em aberto (${JSON.stringify(pg)})`);
  await filtro("conc"); await botao("ZULMIRA", "Desfazer").click(); await espera();
  const rb = await pag.evaluate((id) => ({ c: concTx(id).conc_tipo, marcas: (concIndiceFlow().get(id) || []).length, abertas: concState.cands.filter((c) => c.tipo === "liq" && !c.pago).length }), zid);
  checa(!rb.c && rb.marcas === 0 && rb.abertas >= 1, `${L}: Desfazer não reabriu a parcela (${JSON.stringify(rb)})`);
  await filtro("pend");

  // ---------- 4) valor diferente: juros na parcela ----------
  await botao("PAGAMENTO DE BOLETO OUTROS BANCOS", "Escolher").click(); await espera();
  const op = pag.locator("#conc_ops .conc-op", { hasText: /diferença de R\$\s*12,34 a menos que o banco/ }).first();
  checa(await op.count() === 1 && /nome confere com o banco/.test(await op.textContent()), `${L}: a parcela do boleto com juros não aparece com a diferença de 12,34 e o nome conferindo`);
  await op.locator("button", { hasText: "Casar" }).click(); await espera();
  const aj = await pag.evaluate(() => ({ t: (document.querySelector(".modal h3") || {}).textContent, soma: (document.querySelector(".modal .conc-soma") || {}).textContent, ops: Array.from(document.querySelectorAll('input[name="conc_aj"]')).map((r) => r.value + (r.checked ? "*" : "")) }));
  checa(/diferente/.test(aj.t || "") && /12,34 a mais/.test(aj.soma || "") && aj.ops.join(",") === "juros*,multa,", `${L}: modal de ajuste (${JSON.stringify(aj)})`);
  await foto("conc-fase2-ajuste-390.png");
  await pag.click("#conc_aj_ok"); await espera();
  const jid = await idDe("PAGAMENTO DE BOLETO OUTROS BANCOS");
  const ju = await pag.evaluate((id) => { const it = concIndiceFlow().get(id)[0]; const q = it.lanc.liquidacoes[it.idx]; return { juros: q.juros, cobr: liqCobr(q), banco: Math.abs(+concTx(id).valor), valor: +it.lanc.valor, base: +q.valor }; }, jid);
  checa(ju.juros === 12.34 && Math.abs(ju.cobr - ju.banco) < 0.011, `${L}: juros não igualou a parcela ao banco (${JSON.stringify(ju)})`);
  await filtro("conc");
  checa(/juros de R\$\s*12,34/.test(await linha("OUTROS BANCOS").textContent()), `${L}: a linha conciliada não mostra o ajuste`);
  await botao("OUTROS BANCOS", "Desfazer").click(); await espera();
  checa(await pag.evaluate((id) => !concTx(id).conc_tipo && !(concIndiceFlow().get(id) || []).length, jid), `${L}: Desfazer do ajuste`);
  await filtro("pend");

  // ---------- 5) boleto de 14 itens e marcar vários ----------
  const nid = await idDe("PAGAMENTO DE BOLETO", "ATACADO MODELO LTDA");
  await linha("ATACADO MODELO LTDA · doc NF998877").locator("button", { hasText: /^Conciliar$/ }).click(); await espera();
  const nf = await pag.evaluate((id) => { const t = concTx(id); const its = concIndiceFlow().get(id) || []; return { n: its.length, pagos: its.filter((x) => x.lanc.liquidacoes[x.idx].pago).length, ref: t.conc_ref, conf: Object.keys(concState.prob).length }; }, nid);
  checa(nf.n === 14 && nf.pagos === 14 && nf.ref.length <= 120 && nf.ref.split(",").every((r) => /^prevnf\d\d#0$/.test(r)) && nf.conf === 3, `${L}: boleto de 14 itens (${JSON.stringify(nf)})`);
  await filtro("conc");
  checa(/14 lançamentos/.test(await linha("NF998877").textContent()), `${L}: a linha conciliada não diz 14 lançamentos`);
  await botao("NF998877", "Desfazer").click(); await espera();
  checa(await pag.evaluate(() => DB.lancamentos.filter((l) => /^prevnf/.test(l.id) && (l.liquidacoes[0].pago || l.liquidacoes[0].conc)).length) === 0, `${L}: Desfazer do boleto de 14 itens deixou parcela paga ou marcada`);
  await filtro("pend");
  await botao("NF998877", "Outra").click(); await espera();
  await pag.fill("#conc_esc_q", "ITEM 1"); await espera(200);
  const cx = pag.locator('#conc_ops .conc-op input[type="checkbox"]');
  checa(await cx.count() >= 3, `${L}: a busca "ITEM 1" no modal não achou os itens da nota`);
  await cx.nth(0).check(); await cx.nth(1).check(); await espera(150);
  const sm = await pag.evaluate(() => ({ soma: document.getElementById("conc_soma").textContent, bt: document.getElementById("conc_varios").textContent, off: document.getElementById("conc_varios").disabled }));
  checa(/Marcado \(\d+\)/.test(sm.soma) && /(faltando|sobrando|fechou)/.test(sm.soma) && /^Conciliar \d+ marcados?$/.test(sm.bt) && !sm.off, `${L}: rodapé banco × marcado × diferença (${JSON.stringify(sm)})`);
  await foto("conc-fase2-varios-390.png");
  await pag.click("#conc_varios"); await espera();
  checa(/diferente/.test(await pag.locator(".modal h3").textContent()), `${L}: marcar vários com soma diferente não perguntou da diferença`);
  await pag.locator('input[name="conc_aj"][value=""]').check(); await pag.click("#conc_aj_ok"); await espera();
  const mv = await pag.evaluate((id) => ({ n: (concIndiceFlow().get(id) || []).length, tipo: concTx(id).conc_tipo }), nid);
  checa(mv.n >= 2 && mv.tipo === "liq", `${L}: marcar vários não conciliou (${JSON.stringify(mv)})`);
  await filtro("conc");
  checa(/Flow R\$.*× banco R\$/.test(await linha("NF998877").textContent()), `${L}: conciliada com valor diferente não mostra Flow × banco`);
  await filtro("pend");

  // ---------- 6) editar a sugestão sem sair ----------
  await botao("PAGTO BOLETO", "Editar").click(); await espera();
  const ed = await pag.evaluate(() => ({ h: (document.querySelector(".modal h3") || {}).textContent || "", aba: finTab }));
  checa(/Editar|Nota|lançamento/i.test(ed.h) && ed.aba === "conc", `${L}: Editar não abriu o lançamento sobre a conciliação (${JSON.stringify(ed)})`);
  await pag.evaluate(() => closeModal()); await espera(150);
  checa(await pag.locator("#conc_lista .conc-row").count() > 0, `${L}: a conciliação sumiu depois de fechar a edição`);

  // ---------- 7) lançar com competência em outro mês; clique duplo; desfazer excluindo ----------
  await botao("TED RECEBIDA ALUGUEL", "Lançar").click(); await espera();
  const tid = await idDe("TED RECEBIDA ALUGUEL ESPACO");
  const comp = await pag.evaluate((id) => { const d = diasSoma(concTx(id).data, -35); document.getElementById("cl_data").value = d; return d; }, tid);
  await pag.evaluate(() => { concLancarSalvar(); concLancarSalvar(); }); await espera();
  const lc = await pag.evaluate((id) => { const ls = DB.lancamentos.filter((l) => l.fromBanco === id); const l = ls[0] || {}; const t = concTx(id); return { n: ls.length, data: l.data, caixa: l.liquidacoes && l.liquidacoes[0].data, pago: l.liquidacoes && l.liquidacoes[0].pago, tx: t.data, tipo: t.conc_tipo }; }, tid);
  checa(lc.n === 1 && lc.data === comp && lc.caixa === lc.tx && lc.pago && lc.tipo === "liq", `${L}: lançar com competência diferente (${JSON.stringify(lc)}, competência ${comp})`);
  await filtro("conc"); await botao("TED RECEBIDA ALUGUEL", "Desfazer").click();
  await pag.locator("#uxConfirm button", { hasText: "Excluir o lançamento" }).click(); await espera();
  checa(await pag.evaluate((id) => !concTx(id).conc_tipo && !DB.lancamentos.some((l) => l.fromBanco === id), tid), `${L}: Desfazer excluindo o lançamento criado`);
  await filtro("pend");
  await botao("BERENICE", "Lançar").click(); await espera();
  const bf = await pag.evaluate(() => ({ forn: document.getElementById("cl_forn").value, lembrar: document.getElementById("cl_aprender").parentElement.textContent }));
  checa(bf.forn === "BERENICE OUTRA PESSOA" && /berenice/.test(bf.lembrar), `${L}: lançar PIX enviado sem o favorecido (${JSON.stringify(bf)})`);
  await pag.evaluate(() => closeModal());

  // ---------- 8) transferência entre contas ----------
  await abrir();
  checa(/possível transferência/.test(await linha("TRANSF ENVIADA").textContent()), `${L}: a saída não foi reconhecida como possível transferência`);
  await botao("TRANSF ENVIADA", "Transferência").click(); await espera();
  const top = await pag.evaluate(() => Array.from(document.querySelectorAll("#ct_destino option")).map((o) => o.value.split(":")[0]));
  checa(top[0] === "par" && top.includes("conta") && top.includes("fora"), `${L}: opções da transferência (${top.join(",")})`);
  await foto("conc-fase2-transf-390.png");
  await pag.click("#ct_ok"); await espera();
  const tr = await pag.evaluate(() => { const s = concState.dados.transacoes.find((t) => /TRANSF ENVIADA/.test(t.descricao)), e = concState.dados.transacoes.find((t) => /TRANSF RECEBIDA/.test(t.descricao)); return { s: s.conc_ref, e: e.conc_ref, ok: s.conc_ref === "transf:" + e.conexao_id + ":" + e.id && e.conc_ref === "transf:" + s.conexao_id + ":" + s.id, dre: DB.lancamentos.some((l) => l.fromBanco === s.id || l.fromBanco === e.id), pend: !s.conc_tipo || !e.conc_tipo }; });
  checa(tr.ok && !tr.dre && !tr.pend, `${L}: transferência não casou as duas pontas (${JSON.stringify(tr)})`);
  await filtro("conc");
  checa(await pag.locator("#conc_lista .conc-row", { hasText: "⇄ transferência" }).count() === 2, `${L}: as duas pontas não aparecem em Conciliadas`);
  await filtro("ign");
  checa(await pag.locator("#conc_lista .conc-row", { hasText: "transferência" }).count() === 0, `${L}: transferência aparece como ignorada`);
  await filtro("conc"); await botao("TRANSF RECEBIDA", "Desfazer").click(); await espera();
  checa(await pag.evaluate(() => concState.dados.transacoes.filter((t) => /^TRANSF (ENVIADA|RECEBIDA)/.test(t.descricao) && !t.conc_tipo).length) === 2, `${L}: Desfazer não soltou as duas pontas`);
  await filtro("pend");
  await botao("TARIFA PACOTE", "Transferência").click(); await espera();
  await pag.selectOption("#ct_destino", "fora"); await pag.click("#ct_ok"); await espera();
  checa(await pag.evaluate(() => concState.dados.transacoes.find((t) => /TARIFA PACOTE/.test(t.descricao)).conc_ref) === "transf:fora:", `${L}: transferência para conta fora do Flow`);

  // ---------- 9) lote ----------
  await abrir();
  await pag.click('#conc_sentido button[data-sentido="rec"]'); await espera(150);
  await pag.check("#conc_todas"); await espera(200);
  const selRec = await pag.evaluate(() => Object.keys(concState.sel).map((id) => +concTx(id).valor));
  checa(selRec.length >= 6 && selRec.every((v) => v > 0), `${L}: marcar todas com o filtro Recebimentos pegou saída ou nada (${selRec.length})`);
  await pag.click('#conc_sentido button[data-sentido=""]'); await espera(150);
  await pag.check("#conc_todas"); await espera(200);
  const barra = await pag.evaluate(() => ({ txt: (document.querySelector("#conc_lote .conc-lote") || {}).textContent || "", n: Object.keys(concState.sel).length, pend: concState.dados.transacoes.filter((t) => !t.conc_tipo && !concState.prob[t.id]).length }));
  checa(barra.n === barra.pend && new RegExp("^" + barra.n + " linhas marcadas").test(barra.txt.trim()), `${L}: barra do lote (${JSON.stringify(barra)})`);
  await pag.click("#conc_lote_ok"); await espera();
  const res = await pag.evaluate(() => { const p = window._concLote; return { txt: document.getElementById("conc_lote_resumo").textContent, conc: p.conc.length, at: p.atencao.map((x) => x.t.complemento), lancar: p.lancar.map((x) => x.t.descricao + "|" + x.t.complemento), fora: p.fora.map((x) => (x.t.complemento || x.t.descricao) + "|" + x.motivo) }; });
  checa(res.conc >= 3 && res.at.includes("ZULMIRA QUEXADA XAVIER"), `${L}: lote, sugestões (${res.conc} seguras, conferência: ${res.at.join(",")})`);
  checa(res.lancar.filter((x) => /^PIX RECEBIDO\|0/.test(x)).length === 6 && res.lancar.some((x) => /JOAQUIM/.test(x)), `${L}: lote não lança os PIX recebidos e o favorecido aprendido (${res.lancar.join(" ; ")})`);
  checa(res.fora.some((x) => /BERENICE.*sem categoria/.test(x)) && res.fora.filter((x) => /parece transferência/.test(x)).length === 2, `${L}: lote, de fora (${res.fora.join(" ; ")})`);
  await foto("conc-fase2-lote-390.png");
  const antes = await pag.evaluate(() => { window.__concChamadas = []; return { lanc: DB.lancamentos.length }; });
  await pag.click("#conc_lote_confirma"); await espera(500);
  const lote = await pag.evaluate(() => ({ cham: window.__concChamadas.map((c) => c.acao + ":" + c.n), criados: DB.lancamentos.filter((l) => l.fromLote).length, z: concState.dados.transacoes.find((t) => /ZULMIRA/.test(t.complemento)).conc_tipo, b: concState.dados.transacoes.find((t) => /BERENICE/.test(t.complemento)).conc_tipo, pix: concState.dados.transacoes.filter((t) => t.descricao === "PIX RECEBIDO" && t.conc_tipo === "lanc").length, desf: !!document.getElementById("conc_lote_desfazer"), sel: Object.keys(concState.sel).length }));
  checa(lote.cham.length === 1 && /^conciliar:\d+$/.test(lote.cham[0]) && +lote.cham[0].split(":")[1] === res.conc + res.lancar.length, `${L}: o lote não foi numa gravação só (${lote.cham.join(",")}, esperado ${res.conc + res.lancar.length})`);
  checa(lote.criados === res.lancar.length && lote.pix === 6 && !lote.z && !lote.b && lote.desf && lote.sel === 0, `${L}: resultado do lote (${JSON.stringify(lote)})`);
  await pag.click("#conc_lote_desfazer"); await pag.locator("#uxConfirm button", { hasText: "Desfazer o lote" }).click(); await espera(500);
  const dl = await pag.evaluate((a) => ({ lanc: DB.lancamentos.length - a.lanc, criados: DB.lancamentos.filter((l) => l.fromLote).length, pend: concState.dados.transacoes.filter((t) => t.descricao === "PIX RECEBIDO" && !t.conc_tipo).length, conf: Object.keys(concState.prob).length }), antes);
  checa(dl.lanc === 0 && dl.criados === 0 && dl.pend === 6 && dl.conf === 3, `${L}: Desfazer o lote (${JSON.stringify(dl)})`);
  // "Conciliar sugestões" (botão do topo) marca só as seguras e mostra o resumo
  await pag.locator("button", { hasText: "Conciliar sugestões" }).click(); await espera();
  const au = await pag.evaluate(() => ({ at: window._concLote.atencao.length, fora: window._concLote.fora.length, lancar: window._concLote.lancar.length, conc: window._concLote.conc.length, modal: !!document.getElementById("conc_lote_resumo") }));
  checa(au.modal && au.conc >= 3 && au.at === 0 && au.lancar === 0, `${L}: Conciliar sugestões deveria marcar só as seguras (${JSON.stringify(au)})`);
  await pag.evaluate(() => closeModal());

  // ---------- 10) rede caindo ----------
  await abrir();
  const fid = await pag.evaluate(() => { window.__concFalha = true; const id = Object.keys(concState.sug)[0]; concAceitar(id); return id; }); await espera(500);
  await pag.evaluate(() => { window.__concFalha = false; return concCarregar(); }); await espera(400);
  const fl = await pag.evaluate((id) => ({ tipo: (concState.prob[id] || {}).tipo, tx: concTx(id).conc_tipo, sug: !!concState.sug[id] }), fid);
  checa(fl.tipo === "orfa" && !fl.tx && !fl.sug, `${L}: gravação que falhou deveria cair em A conferir (${JSON.stringify(fl)})`);
  await pag.evaluate((id) => concRemarcar(id), fid); await espera(400);
  checa(await pag.evaluate((id) => !!concTx(id).conc_tipo && !concState.prob[id], fid), `${L}: Confirmar conciliação depois da falha`);

  // ---------- 11) excluir lançamento conciliado solta a linha ----------
  const ex = await pag.evaluate(() => { const t = concState.dados.transacoes.find((x) => x.descricao === "PAGTO FORNECEDOR"); const it = (concIndiceFlow().get(t.id) || [])[0]; delLancamento(it.lanc.id); return t.id; });
  await pag.locator("#uxConfirm button", { hasText: "Excluir lançamento" }).click(); await espera(400);
  await pag.evaluate(() => { finTab = "conc"; go("financeiro"); }); await espera(400);
  checa(await pag.evaluate((id) => !concTx(id).conc_tipo && !concState.prob[id], ex), `${L}: excluir o lançamento conciliado não devolveu a linha para pendentes`);

  // ---------- 12) extrato grande: paginação e tempo ----------
  const gr = await pag.evaluate(() => { const base = concState.dados.transacoes; const h = hojeISO(); for (let i = 0; i < 4500; i++) base.push({ id: "g" + i, conexao_id: "prev-conta-1", data: diasSoma(h, -(i % 28)), valor: i % 3 ? 10 + (i % 700) + 0.37 : -(20 + (i % 500) + 0.11), descricao: i % 3 ? "PIX RECEBIDO" : "PIX ENVIADO", complemento: i % 3 ? "0" + (10000000000000 + i) : "FULANO " + i, documento: "", origem: "api", conc_tipo: null, conc_ref: null });
    const t0 = performance.now(); concRender(); const ms = performance.now() - t0; return { ms: Math.round(ms), linhas: document.querySelectorAll("#conc_lista .conc-row").length, mais: !!document.getElementById("conc_mais") }; });
  checa(gr.linhas === 120 && gr.mais && gr.ms < 1500, `${L}: extrato de 4.500 linhas (${JSON.stringify(gr)})`);
  await pag.click("#conc_mais"); await espera(200);
  checa(await pag.locator("#conc_lista .conc-row").count() === 240, `${L}: Mostrar mais não trouxe as próximas 120`);
  const teto = await pag.evaluate(() => { const b = concState.dados.transacoes; while (b.length < 5000) b.push(Object.assign({}, b[b.length - 1], { id: "x" + b.length })); concRender(); return document.getElementById("conc_aviso").textContent; });
  checa(/mais antigas/.test(teto), `${L}: sem aviso de período grande demais`);
  console.log(`  ${L}: desenho de 4.500 linhas em ${gr.ms} ms`);

  checa(!banco.length, `${L}: a tela chamou o Supabase de verdade (${banco.length})`);
  checa(!erros.length, `${L}: erro de página: ${erros.join(" | ").slice(0, 400)}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.log("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: Conciliação fase 2: lado a lado, nome do banco, baixa e desfazer, ajuste de diferença, vários lançamentos, transferência, lote, conferência e extrato grande (1280 e 390)");
