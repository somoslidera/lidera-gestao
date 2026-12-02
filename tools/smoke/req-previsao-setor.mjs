// Teste da previsão da Nova requisição por setor (#130), no restaurante fictício (Produção e Bar com produtos ligados):
// com o setor PARA escolhido, a previsão mostra só pratos e preparados do setor e os insumos ligados a ele;
// trocar o PARA troca a previsão na hora; o que foi digitado para outro setor não entra no "Gerar lista";
// insumo digitado na previsão vira item a separar; o item avulso continua funcionando. Em 1280 e 390 px.
//
//   python3 ../preview_build.py && node req-previsao-setor.mjs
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
  const mob = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: mob ? 844 : 900 }, hasTouch: mob, isMobile: mob });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load", timeout: 120000 });   // demo: mock (padrão do preview): restaurante fictício completo
  await pag.waitForTimeout(3000);

  const ids = await pag.evaluate(() => {
    const ins = (re) => Object.values(DB.insumos).find((i) => re.test(i.nome || ""));
    const fic = (re) => Object.values(DB.fichas).find((f) => re.test(f.nome || ""));
    estoqueTab = "requisicoes"; go("estoque"); estReqNova();
    return {
      r: estReqSel,
      feijoada: fic(/^Feijoada completa/i)?.id, suco: fic(/^Suco de laranja/i)?.id, cervejaF: fic(/^Cerveja/i)?.id,
      feijBase: ins(/^Feijoada \(base\)/i)?.id, tomate: ins(/^tomate/i)?.id, cerveja: ins(/^Cerveja/i)?.id, laranja: ins(/^Laranja/i)?.id,
      costela: ins(/costela/i)?.id,
    };
  });
  checa(ids.r && ids.feijoada && ids.suco && ids.cervejaF && ids.tomate && ids.cerveja && ids.laranja && ids.feijBase, `${largura}: faltou dado no restaurante fictício ${JSON.stringify(ids)}`);
  await pag.waitForTimeout(300);

  // o que está na previsão: fichas (pelo onchange), preparados e insumos
  const previsao = () => pag.evaluate(() => [...document.querySelectorAll("#rq_pratos input[onchange]")].map((e) => (e.getAttribute("onchange").match(/estReqPrato\('[^']+','([^']+)'/) || [])[1]).filter(Boolean));
  const req = () => pag.evaluate((id) => JSON.parse(JSON.stringify(DB.requisicoes.find((x) => x.id === id))), ids.r);
  const campo = (k) => pag.locator(`#rq_pratos input[onchange*="'${k}',this.value"]`);

  // ---------- Bar ----------
  await pag.selectOption("#rq_para", "bar");
  await pag.waitForTimeout(400);
  let v = await previsao();
  checa(!v.includes(ids.feijoada), `${largura} Bar: a Feijoada completa (prato da Produção) aparece na previsão`);
  checa(!v.includes("prep:" + ids.feijBase), `${largura} Bar: o preparado Feijoada (base) aparece na previsão`);
  checa(v.includes(ids.suco), `${largura} Bar: o Suco de laranja não aparece na previsão`);
  checa(v.includes(ids.cervejaF), `${largura} Bar: a ficha da Cerveja não aparece na previsão`);
  checa(!v.includes("ins:" + ids.cerveja), `${largura} Bar: a Cerveja (revenda) aparece duas vezes: pela ficha espelho e nos insumos`);
  checa(v.includes("ins:" + ids.laranja), `${largura} Bar: a Laranja (ligada ao Bar pelo produto) não aparece na previsão`);
  checa(!v.includes("ins:" + ids.tomate), `${largura} Bar: o Tomate (da Produção) aparece nos insumos do Bar`);
  const barNomes = await pag.evaluate(() => document.querySelector("#rq_pratos").innerText);
  checa(/Insumos de Bar/i.test(barNomes), `${largura} Bar: falta o bloco "Insumos de Bar"`);
  if (mob) checa(await pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${largura} Bar: rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, `req-previsao-setor-bar-${largura}.png`), fullPage: mob });

  // ---------- troca para a Produção: a previsão troca na hora ----------
  await pag.selectOption("#rq_para", "producao");
  await pag.waitForTimeout(400);
  v = await previsao();
  checa(v.includes(ids.feijoada), `${largura} Produção: a Feijoada completa não aparece`);
  checa(v.includes("prep:" + ids.feijBase), `${largura} Produção: o preparado Feijoada (base) não aparece`);
  checa(!v.includes(ids.cervejaF), `${largura} Produção: a ficha da Cerveja (Bar) aparece`);
  checa(!v.includes("ins:" + ids.cerveja), `${largura} Produção: o insumo Cerveja aparece`);
  checa(v.includes("ins:" + ids.tomate), `${largura} Produção: o insumo Tomate não aparece`);
  checa(v.includes("ins:" + ids.laranja), `${largura} Produção: a Laranja (ligada aos dois) não aparece`);

  // digita na Produção: 10 feijoadas + 2 kg de tomate direto
  if (await campo(ids.feijoada).count()) { await campo(ids.feijoada).fill("10"); await campo(ids.feijoada).dispatchEvent("change"); }
  if (await campo("ins:" + ids.tomate).count()) { await campo("ins:" + ids.tomate).fill("2"); await campo("ins:" + ids.tomate).dispatchEvent("change"); }
  await pag.waitForTimeout(200);
  if (mob) checa(await pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${largura} Produção: rolagem lateral`);
  await pag.screenshot({ path: join(PRINTS, `req-previsao-setor-producao-${largura}.png`), fullPage: mob });
  await pag.getByRole("button", { name: /Gerar lista de itens/ }).click();
  await pag.waitForTimeout(400);
  let r = await req();
  let it = Object.fromEntries((r.itens || []).map((x) => [x.insumoId, x]));
  checa(it[ids.feijBase], `${largura} Produção: Gerar não trouxe a Feijoada (base) da ficha`);
  checa(it[ids.tomate] && it[ids.tomate].nec >= 2 - 1e-6, `${largura} Produção: o tomate digitado na previsão não virou item (nec=${it[ids.tomate]?.nec})`);

  // ---------- volta ao Bar: o que foi digitado para a Produção fica guardado, mas não entra ----------
  await pag.selectOption("#rq_para", "bar");
  await pag.waitForTimeout(400);
  const tot = await pag.evaluate(() => document.querySelector("#rq_pratos")?.closest(".card")?.innerText || "");
  checa(/\b0 no total/.test(tot), `${largura} Bar: o total de pratos conta prato da Produção`);
  for (const [k, q] of [[ids.cervejaF, "24"], ["ins:" + ids.laranja, "3"]]) if (await campo(k).count()) { await campo(k).fill(q); await campo(k).dispatchEvent("change"); }
  await pag.waitForTimeout(200);
  await pag.getByRole("button", { name: /Gerar lista de itens/ }).click();
  await pag.waitForTimeout(400);
  r = await req();
  it = Object.fromEntries((r.itens || []).map((x) => [x.insumoId, x]));
  checa(it[ids.cerveja] && it[ids.cerveja].nec >= 24 - 1e-6, `${largura} Bar: a cerveja (ficha) não virou item`);
  checa(it[ids.laranja] && it[ids.laranja].nec >= 3 - 1e-6, `${largura} Bar: a laranja dos insumos não virou item`);
  checa(!it[ids.feijBase] && !it[ids.tomate] && !(ids.costela && it[ids.costela]), `${largura} Bar: Gerar trouxe item da Produção (${Object.keys(it).length} itens)`);
  checa((r.pratos || []).some((p) => p[0] === ids.feijoada), `${largura}: a previsão da Produção sumiu ao trocar de setor (devia ficar guardada)`);

  // ---------- item avulso continua (PR #69) ----------
  await pag.getByText("+ item avulso").click();
  await pag.waitForTimeout(300);
  await pag.fill("#ra_prod", "Água mineral 500 ml");
  await pag.fill("#ra_q", "6");
  await pag.locator(".modal-foot .btn-primary", { hasText: "Adicionar" }).click();
  await pag.waitForTimeout(400);
  const avulso = await pag.evaluate((id) => (DB.requisicoes.find((x) => x.id === id).itens || []).filter((x) => x.avulso).map((x) => (DB.insumos[x.insumoId] || {}).nome), ids.r);
  checa(avulso.some((n) => /Água mineral/i.test(n || "")), `${largura}: o item avulso não entrou (${JSON.stringify(avulso)})`);

  // f.setores na ficha (escolha à mão, issue #144) vence a maioria dos ingredientes
  const manual = await pag.evaluate((id) => { const f = DB.fichas[id]; const antes = typeof estReqSetoresDaFicha === "function";
    if (!antes) return "sem estReqSetoresDaFicha"; f.setores = ["bar"]; const ok = estReqNoSetor(id, "bar") && !estReqNoSetor(id, "producao"); delete f.setores; const volta = !estReqNoSetor(id, "bar") && estReqNoSetor(id, "producao"); return ok && volta ? "" : "f.setores não manda"; }, ids.feijoada);
  checa(!manual, `${largura}: ${manual}`);

  checa(!erros.length, `${largura}: erro de JS: ${erros.join(" | ")}`);
  checa(!banco.length, `${largura}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) await rodar(w);
await nav.close();
srv.close();
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: previsão da requisição por setor em 1280 e 390 px");
