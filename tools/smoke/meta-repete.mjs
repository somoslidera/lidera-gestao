// Teste da meta repetida (#136) e dos nomes novos das metas (#137).
// #136: o mês de hoje sem meta recebe a do mês anterior, gravada, com a marca "repetida de <mês>"; só quando alguém com o
// Financeiro completo abre o Dashboard ou Parâmetros › Metas de faturamento (o gerente, que vê o Dashboard sem o Financeiro,
// não grava); idempotente (abrir de novo não muda nada); mês com meta digitada não muda; mês apagado à mão não é preenchido de
// novo; mês anterior vazio copia do último mês com meta (até 12 meses atrás, sem preencher os do meio); sem nenhum
// mês com meta não inventa nada; janeiro repete a de dezembro do ano anterior; editar tira a marca, e uma aba
// antiga que edite sem apagar a marca também a derruba (a marca só vale com os valores copiados).
// #137: Mínima/Realista/Desafiadora viram Meta Base / Meta de Referência / Super Meta no Dashboard, em Parâmetros e na busca
// de Parâmetros; nenhum nome antigo sobra como nome de meta (na tela e no index.html). As chaves gravadas não mudam.
// Em 1280 e 390 px (com toque), sem rolagem lateral e sem erro de JS. Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node meta-repete.mjs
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ymAnt = (ym) => { const [y, m] = ym.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; };
const curto = (ym) => MESES[+ym.slice(5, 7) - 1] + "/" + ym.slice(2, 4);
const NOMES_VELHOS = /\bm[íi]nim[oa]\b|\brealista\b|\bdesafiador[a]?\b/i;
const NOMES_NOVOS = ["Meta Base", "Meta de Referência", "Super Meta"];

// --- conferência no código: nenhum nome antigo como rótulo de meta no index.html (#137) ---
{
  const src = await readFile(resolve(AQUI, "../../index.html"), "utf8");
  // ("meta mínima" do Lucro líquido, na régua PLL de Referências, não é meta de faturamento e fica)
  const ruins = [/Meta (m[íi]nima|realista|desafiadora)\b/g, /meta (realista|desafiadora)\b/gi, /para a desafiadora/gi, /\['(M[íi]nimo|Realista|Desafiador)',MT\./g,
    />(Realista|Desafiador|Realista \/ dia)</g, /m[íi]nimo, realista e desafiador/gi, /Meta m[íi]nima do m[êe]s/gi];
  for (const re of ruins) { const m = src.match(re); checa(!m, `index.html ainda tem nome antigo de meta: ${m && m[0]}`); }
}

async function abrir(ctx) {
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock);
  await pag.evaluate(() => go("dashboard"));
  await pag.waitForTimeout(400);
  return { pag, erros };
}
const mesCru = (pag, ym) => pag.evaluate((ym) => { const a = ((DB.fin || {}).metasFat || {})[ym.slice(0, 4)]; const m = a && a.meses && a.meses[ym]; return m ? JSON.parse(JSON.stringify(m)) : null; }, ym);
const setMes = (pag, ym, v) => pag.evaluate(([ym, v]) => { DB.fin.metasFat = DB.fin.metasFat || {}; const a = DB.fin.metasFat[ym.slice(0, 4)] = DB.fin.metasFat[ym.slice(0, 4)] || { ipca: "", meses: {} }; a.meses = a.meses || {}; if (v === null) delete a.meses[ym]; else a.meses[ym] = v; save(); }, [ym, v]);
const dashTxt = (pag) => pag.evaluate(() => { const c = document.querySelector("#view .dsh-pe-card"); return c ? c.innerText.replace(/\s+/g, " ") : ""; });
const abrirMetas = async (pag) => { await pag.evaluate(() => { go("financeiro"); prmIr("metasfat"); }); await pag.waitForTimeout(300); };
const linhaMes = (pag, mes) => pag.locator("#view .prm-panel table tbody tr").nth(mes - 1);
const latRol = (pag) => pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

for (const larg of [1280, 390]) {
  const ctx = await nav.newContext(larg === 390 ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  const { pag, erros } = await abrir(ctx);
  const T = `[${larg}]`;
  const ym = await pag.evaluate(() => hojeISO().slice(0, 7));
  const ant = ymAnt(ym), mes = +ym.slice(5, 7);
  const marca = "repetida de " + curto(ant);

  // A. mês de hoje vazio no preview + mês anterior com meta → o Dashboard gravou a cópia com a marca
  const a = await mesCru(pag, ant);
  checa(a && +a.realista > 0, `${T} preview sem meta no mês anterior (${ant})`);
  const m = await mesCru(pag, ym);
  checa(m && m.repetida && m.repetida.de === ant, `${T} mês de hoje (${ym}) não recebeu a meta de ${ant} com a marca: ${JSON.stringify(m)}`);
  checa(m && a && +m.minimo === +a.minimo && +m.realista === +a.realista && +m.desafiador === +a.desafiador, `${T} valores copiados diferentes do mês anterior: ${JSON.stringify(m)} × ${JSON.stringify(a)}`);
  let txt = await dashTxt(pag);
  checa(txt.includes(marca), `${T} Dashboard sem a marca "${marca}": ${txt.slice(0, 200)}`);
  for (const n of NOMES_NOVOS) checa(txt.includes(n), `${T} Dashboard sem o nome "${n}" no cartão da meta`);
  checa(!NOMES_VELHOS.test(txt), `${T} Dashboard ainda mostra nome antigo de meta: ${(txt.match(NOMES_VELHOS) || [])[0]}`);
  checa(!(await latRol(pag)), `${T} Dashboard com rolagem lateral`);
  await pag.locator("#view .dsh-pe-card").screenshot({ path: join(PRINTS, `meta-repete-dash-${larg}.png`) });
  await pag.screenshot({ path: join(PRINTS, `meta-repete-dash-tela-${larg}.png`) });

  // B. idempotente: abrir de novo o Dashboard e Parâmetros não muda nada
  const antes = await pag.evaluate(() => JSON.stringify(DB.fin.metasFat));
  await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(200);
  await abrirMetas(pag);
  checa(antes === await pag.evaluate(() => JSON.stringify(DB.fin.metasFat)), `${T} abrir de novo mudou as metas (não é idempotente)`);

  // C. Parâmetros › Metas: marca na linha do mês e nomes novos
  const ptxt = await pag.evaluate(() => (document.querySelector("#view .prm-panel") || {}).innerText || "");
  for (const n of NOMES_NOVOS) checa(ptxt.includes(n), `${T} Parâmetros sem o nome "${n}"`);
  checa(!NOMES_VELHOS.test(ptxt), `${T} Parâmetros ainda mostra nome antigo de meta: ${(ptxt.match(NOMES_VELHOS) || [])[0]}`);
  const tag = linhaMes(pag, mes).locator(".meta-repetida");
  checa(await tag.count() === 1 && (await tag.innerText()).includes(marca), `${T} linha de ${ym} sem a marca "${marca}"`);
  checa(await pag.locator("#view .prm-panel .meta-repetida").count() === 1, `${T} marca em mais de uma linha`);
  checa(!(await latRol(pag)), `${T} Parâmetros › Metas com rolagem lateral`);
  await linhaMes(pag, mes).scrollIntoViewIfNeeded();
  await pag.screenshot({ path: join(PRINTS, `meta-repete-param-${larg}.png`) });
  const busca = await pag.evaluate(() => { const s = PRM_SECOES.find((x) => x.id === "metasfat"); return s.desc; });
  checa(!NOMES_VELHOS.test(busca) && busca.includes("Super Meta"), `${T} descrição da seção ainda com nome antigo: ${busca}`);

  if (larg === 1280) {
    // D. aba antiga (sem o código novo) que edita a meta sem apagar a marca: a marca deixa de valer
    await pag.evaluate((ym) => { const x = DB.fin.metasFat[ym.slice(0, 4)].meses[ym]; x.realista = +x.realista + 1; save(); }, ym);
    await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(200);
    checa(!(await dashTxt(pag)).includes("repetida de"), `${T} edição de aba antiga deixou a marca valendo`);
    await pag.evaluate((ym) => { const x = DB.fin.metasFat[ym.slice(0, 4)].meses[ym]; x.realista = +x.realista - 1; save(); }, ym);
    await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(200);
    checa((await dashTxt(pag)).includes(marca), `${T} marca não voltou com os valores copiados`);

    // E. editar a meta pela tela tira a marca e mantém as outras duas
    await abrirMetas(pag);
    const inp = linhaMes(pag, mes).locator("input").nth(1);
    await inp.fill("123456"); await inp.dispatchEvent("change"); await pag.waitForTimeout(300);
    const e = await mesCru(pag, ym);
    checa(e && !e.repetida && +e.realista === 123456 && +e.minimo === +a.minimo && +e.desafiador === +a.desafiador, `${T} editar não tirou a marca ou mexeu nas outras: ${JSON.stringify(e)}`);
    checa(await pag.locator("#view .prm-panel .meta-repetida").count() === 0, `${T} marca continua na tela depois de editar`);
    await linhaMes(pag, mes).scrollIntoViewIfNeeded(); await pag.screenshot({ path: join(PRINTS, `meta-repete-param-editado-${larg}.png`) });
    await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(200);
    checa(!(await dashTxt(pag)).includes("repetida de"), `${T} Dashboard com a marca depois de editar`);
    checa(JSON.stringify(await mesCru(pag, ym)) === JSON.stringify(e), `${T} mês editado mudou ao abrir o Dashboard`);

    // F. mês com meta digitada não muda
    await setMes(pag, ym, { minimo: 1000, realista: 2000, desafiador: 3000 });
    await pag.evaluate(() => go("dashboard")); await abrirMetas(pag);
    checa(JSON.stringify(await mesCru(pag, ym)) === JSON.stringify({ minimo: 1000, realista: 2000, desafiador: 3000 }), `${T} mês com meta digitada mudou`);

    // G. mês apagado à mão ('' gravado) não é preenchido de novo
    await setMes(pag, ym, { minimo: "", realista: "", desafiador: "" });
    await pag.evaluate(() => go("dashboard")); await abrirMetas(pag);
    const g = await mesCru(pag, ym);
    checa(g && g.realista === "" && !g.repetida, `${T} mês apagado à mão foi preenchido de novo: ${JSON.stringify(g)}`);

    // H. mês anterior vazio e retrasado com meta: copia do retrasado, com a marca dele, e não preenche o mês do meio (decisão de 01/12)
    const ant2 = ymAnt(ant); const a2 = await mesCru(pag, ant2);
    checa(a2 && +a2.realista > 0, `${T} preview sem meta no mês retrasado (${ant2})`);
    await setMes(pag, ym, null); await setMes(pag, ant, null);
    await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(200); await abrirMetas(pag);
    const h = await mesCru(pag, ym);
    checa(h && h.repetida && h.repetida.de === ant2 && +h.realista === +a2.realista && +h.minimo === +a2.minimo && +h.desafiador === +a2.desafiador, `${T} não copiou do retrasado (${ant2}): ${JSON.stringify(h)}`);
    checa(await mesCru(pag, ant) === null, `${T} preencheu o mês vazio do meio (${ant}): ${JSON.stringify(await mesCru(pag, ant))}`);
    checa((await linhaMes(pag, mes).locator(".meta-repetida").innerText().catch(() => "")).includes("repetida de " + curto(ant2)), `${T} linha de ${ym} sem "repetida de ${curto(ant2)}"`);
    await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(200);
    checa((await dashTxt(pag)).includes("repetida de " + curto(ant2)), `${T} Dashboard sem "repetida de ${curto(ant2)}"`);
    if (larg === 1280) await pag.screenshot({ path: join(PRINTS, `meta-repete-retrasado-${larg}.png`) });

    // H2. nenhum mês com meta nos 12 anteriores: não inventa
    const guardados = await pag.evaluate((ym) => { const out = {}; let y = ym; for (let i = 0; i < 13; i++) { const [a, m] = y.split("-").map(Number); y = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`; const c = ((DB.fin.metasFat || {})[y.slice(0, 4)] || {}).meses || {}; if (c[y]) { out[y] = c[y]; delete c[y]; } } save(); return out; }, ym);
    await setMes(pag, ym, null);
    await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(200); await abrirMetas(pag);
    checa(await mesCru(pag, ym) === null, `${T} gravou meta sem nenhum mês com meta: ${JSON.stringify(await mesCru(pag, ym))}`);
    await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(200);
    checa((await dashTxt(pag)).includes("Sem meta de faturamento"), `${T} Dashboard sem meta deveria pedir para definir`);
    await pag.evaluate((g) => { for (const [y, v] of Object.entries(g)) metasAno(y.slice(0, 4)).meses[y] = v; save(); }, guardados);

    // H3. limite de 12 meses (relógio de mentira só nesta conta): 13 meses atrás não conta; 12 meses atrás conta
    const lim = await pag.evaluate(() => { const h0 = hojeISO, mf0 = JSON.stringify(DB.fin.metasFat); try { hojeISO = () => "2031-06-10"; DB.fin.metasFat = {}; metasAno("2030").meses["2030-05"] = { minimo: 1, realista: 2, desafiador: 3 }; const treze = metasRepetirMesAtual(); metasAno("2030").meses["2030-06"] = { minimo: 4, realista: 5, desafiador: 6 }; const doze = metasRepetirMesAtual(); const m = JSON.parse(JSON.stringify(metasAno("2031").meses["2031-06"] || null)); const meio = metasAno("2031").meses["2031-05"] || null; return { treze, doze, m, meio }; } finally { hojeISO = h0; DB.fin.metasFat = JSON.parse(mf0); save(); } });
    checa(lim.treze === false, `${T} copiou meta de 13 meses atrás`);
    checa(lim.doze === true && lim.m && lim.m.realista === 5 && lim.m.repetida && lim.m.repetida.de === "2030-06" && !lim.meio, `${T} não copiou a de 12 meses atrás (ou preencheu o meio): ${JSON.stringify(lim)}`);

    // I. janeiro repete dezembro do ano anterior (relógio de mentira só nesta conta)
    const jan = await pag.evaluate(() => { const h0 = hojeISO; try { hojeISO = () => "2031-01-10"; metasAno("2030").meses["2030-12"] = { minimo: 10, realista: 20, desafiador: 30 }; const ok = metasRepetirMesAtual(); const m = JSON.parse(JSON.stringify(metasAno("2031").meses["2031-01"] || null)); return { ok, m }; } finally { hojeISO = h0; delete DB.fin.metasFat["2030"]; delete DB.fin.metasFat["2031"]; save(); } });
    checa(jan.ok && jan.m && jan.m.realista === 20 && jan.m.repetida && jan.m.repetida.de === "2030-12", `${T} janeiro não repetiu dezembro do ano anterior: ${JSON.stringify(jan)}`);

    // J. permissão: o gerente (Dashboard sem o Financeiro) não grava; o nível Financeiro grava
    await setMes(pag, ant, a); await setMes(pag, ym, null);
    await pag.evaluate(() => flowSim.aplicar({ nivel: "gerente" })); await pag.waitForTimeout(500);
    checa(await pag.evaluate(() => current) === "dashboard", `${T} gerente não abriu no Dashboard`);
    checa(await mesCru(pag, ym) === null, `${T} gerente (sem o Financeiro) gravou a meta repetida`);
    checa(!(await dashTxt(pag)).includes("repetida de"), `${T} gerente vê marca sem a meta gravada`);
    await pag.evaluate(() => flowSim.aplicar({ nivel: "financeiro" })); await pag.waitForTimeout(500);
    await pag.evaluate(() => go("dashboard")); await pag.waitForTimeout(200);
    const fin = await mesCru(pag, ym);
    checa(fin && fin.repetida && fin.repetida.de === ant, `${T} nível Financeiro abriu o Dashboard e não gravou: ${JSON.stringify(fin)}`);
  }

  checa(erros.length === 0, `${T} erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}

await nav.close();
srv.close();
if (falhas.length) { console.log("FALHOU (" + falhas.length + "):\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("ok: meta repetida (#136) e nomes novos das metas (#137), 1280 e 390 px");
