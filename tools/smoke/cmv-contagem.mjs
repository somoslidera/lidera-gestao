// CMV real a partir da Contagem física (#180). Roda contra o _site/ (sem banco), em 1280 e 390 px.
// Caso do cliente piloto, com dados fictícios: 4 contagens parciais no dia 01/11 (somam numa contagem do dia, item "mantido" entra pelo livro),
// 1 contagem de fechamento em 30/11 e um registro do Controle de CMV em 01/12. Novembro mostra o CMV real com as datas das contagens;
// contagem logo depois do período avisa "está contando para dezembro; usar para fechar novembro?" (não "faltam as duas");
// contagem salva nos 3 primeiros dias pergunta o mês (aviso do Flow, sem confirm()); mês sem contagem de fechamento diz o que falta.
//   python3 tools/preview_build.py && node tools/smoke/cmv-contagem.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml" };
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
const checa = (c, m) => { if (!c) falhas.push(m); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

for (const [L, opt] of [["1280", { viewport: { width: 1280, height: 800 } }], ["390", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const ctx = await nav.newContext(opt);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  const r = await pag.evaluate(() => {
    const ids = Object.values(DB.insumos).filter((i) => ehInsumoCMV(i)).slice(0, 4).map((i) => i.id);
    const [A, B, C, D] = ids;
    DB.contagens = []; DB.cmvRegistros = [];
    const it = (id, v) => ({ insumoId: id, teorico: v, contado: v, dif: 0, valorDif: 0, valorCont: v * 10 });
    const nc = (id, q) => ({ insumoId: id, teorico: q, trat: "mantido" });
    const c = (data, hora, itens, nao, extra) => DB.contagens.push(Object.assign({ id: "t" + DB.contagens.length, data, arm: EST_ARM_PRINCIPAL, itens, naoContados: nao, em: data + "T" + hora, por: "Colaborador 1" }, extra || {}));
    c("2099-11-01", "08:00", [it(A, 10)], [nc(B, 1), nc(C, 1), nc(D, 2)]);        // por categoria: cada parcial deixa o resto "mantido"
    c("2099-11-01", "08:20", [it(B, 5)], [nc(A, 1), nc(C, 1), nc(D, 2)]);
    c("2099-11-01", "08:40", [it(B, 6)], [nc(C, 1), nc(D, 2)]);                   // B contado em duas parciais: vale a última (60)
    c("2099-11-01", "09:00", [it(C, 3)], [nc(D, 2)]);
    c("2099-11-30", "18:54", [it(A, 8), it(B, 4), it(C, 2)], [nc(D, 2)]);
    c("2099-12-01", "07:30", [it(A, 7), it(B, 3), it(C, 2)], [nc(D, 2)]);
    DB.cmvRegistros.push({ id: "r1", data: "2099-12-01", ei: 1, compras: 1, ef: 2, vendas: 10 });
    const custoD = cmvCustoNaData(DB.insumos[D], "2099-11-01") * 2;
    const R = { de: "2099-11-01", ate: "2099-11-30" };
    const dias = cmvContagemDias();
    const d1 = dias.find((x) => x.data === "2099-11-01");
    const p = cmvPeriodoAuto("2099-11-01", "2099-11-30");
    return { custoD, d1: { valor: d1.valor, nC: d1.nContados, nL: d1.nLivro, parc: d1.parciais, dup: d1.nDup }, n: dias.length,
      nov: cmvRealDetalhe(R), compras: p.compras, vendas: p.vendas,
      dez: cmvRealDetalhe({ de: "2100-01-01", ate: "2100-01-31" }), ids: { A, B, C, D } };
  });
  const perto = (a, b) => Math.abs(a - b) < 0.02;
  checa(r.n === 3, `${L}: 6 contagens em 3 dias esperado 3 contagens do dia, veio ${r.n}`);
  checa(r.d1.parc === 4 && r.d1.nC === 3 && r.d1.nL === 1 && r.d1.dup === 1, `${L}: soma do dia 01/11 ${JSON.stringify(r.d1)}`);
  checa(perto(r.d1.valor, 100 + 60 + 30 + r.custoD), `${L}: valor do dia 01/11 ${r.d1.valor}, esperado ${100 + 60 + 30 + r.custoD}`);
  checa(r.nov.ok && r.nov.fisico, `${L}: novembro sem CMV real pela contagem (${JSON.stringify(r.nov).slice(0, 120)})`);
  if (r.nov.ok) {
    checa(r.nov.cIni === "2099-11-01" && r.nov.cFim === "2099-11-30", `${L}: datas das contagens ${r.nov.cIni} → ${r.nov.cFim}`);
    checa(r.nov.livro === 2, `${L}: itens pelo livro ${r.nov.livro}, esperado 2`);
    checa(perto(r.nov.consumo, r.nov.ei + r.compras - r.nov.ef), `${L}: consumo ${r.nov.consumo} não fecha com inicial + compras − final`);
    checa(r.nov.regManual === null, `${L}: não havia registro em 30/11 e apareceu ajuste`);
  }
  checa(!r.dez.ok && !!r.dez.falta, `${L}: dezembro sem fechamento deveria dizer o que falta`);

  // aviso honesto: só a contagem de 01/12 depois do período e nenhuma de 30/11
  const av = await pag.evaluate(() => {
    DB.contagens = DB.contagens.filter((c) => c.data !== "2099-11-30");
    const d = cmvRealDetalhe({ de: "2099-11-01", ate: "2099-11-30" });
    const linha = dashCmvRealLinha(d);
    const t0 = cmvRealFaltaTxt(d);
    // usar para fechar novembro: a de 01/12 passa a valer em 30/11
    DB.contagens.find((c) => c.data === "2099-12-01").fechaMes = "2099-11";
    const d2 = cmvRealDetalhe({ de: "2099-11-01", ate: "2099-11-30" });
    return { ok: d.ok, t0, linha, d2ok: d2.ok, d2fim: d2.cFim, d2dat: d2.fim && d2.fim.datas };
  });
  checa(!av.ok && /contagem de 01\/12 está contando para dezembro; usar para fechar novembro\?/.test(av.t0), `${L}: aviso honesto "${av.t0}"`);
  checa(!/faltam as duas/i.test(av.linha) && /dezembro/.test(av.linha), `${L}: linha do Dashboard "${av.linha.replace(/<[^>]+>/g, "")}"`);
  checa(av.d2ok && av.d2fim === "2099-11-30" && av.d2dat[0] === "2099-12-01", `${L}: fechar novembro com a contagem de 01/12 ${JSON.stringify(av)}`);

  // mês de referência: aviso do Flow (sem confirm()), mês anterior já marcado
  const mr = await pag.evaluate(() => {
    let confirmou = 0; window.confirm = () => { confirmou++; return false; };
    DB.contagens.find((c) => c.data === "2099-12-01").id = "alvo"; delete DB.contagens.find((c) => c.id === "alvo").fechaMes;
    cmvFechaMesPerguntar("alvo");
    const m = document.querySelector("[data-fecha-mes]");
    const marcado = m ? (m.querySelector("input:checked") || {}).value : null;
    const titulo = document.querySelector("#modalRoot h3");
    return { confirmou, marcado, titulo: titulo ? titulo.textContent : "", n: m ? m.querySelectorAll("input").length : 0, lat: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  checa(mr.marcado === "2099-11" && mr.n === 2 && /fecha qual mês/.test(mr.titulo) && mr.confirmou === 0, `${L}: pergunta do mês ${JSON.stringify(mr)}`);
  checa(!mr.lat, `${L}: rolagem lateral com a pergunta do mês`);
  await pag.screenshot({ path: join(PRINTS, `cmv-contagem-${L}.png`) });
  await pag.evaluate(() => cmvFechaMesAplicar("alvo"));
  const fm = await pag.evaluate(() => DB.contagens.find((c) => c.id === "alvo").fechaMes);
  checa(fm === "2099-11", `${L}: mês de referência não gravou (${fm})`);

  // sem confirm() depois da contagem no código
  const sem = await pag.evaluate(() => !/Registrar esta contagem no Controle de CMV/.test(estContagemSalvar.toString()));
  checa(sem, `${L}: o confirm() depois da contagem continua no código`);
  checa(!erros.length, `${L} erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("cmv-contagem: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("cmv-contagem: ok (contagens parciais somam no dia, CMV real de novembro pela contagem, aviso honesto e mês de referência, 1280 e 390 px)");
