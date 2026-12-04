// Teste de Produtos → ≡ Categorias / Fornecedores e condições (#134, v2 após homologação).
// Computador (1440×900 e 1280×800): janela larga com MATRIZ subcategoria × setor: uma coluna por setor com checkbox no
// cruzamento (caixa com ✓ quando marcado, vazia quando não: não depende só da cor), cabeçalho fixo ao rolar, linhas de
// altura igual (nenhuma quebra), ≥ 10 subcategorias visíveis sem rolar em 1440×900; clicar no nome do setor marca a
// coluna inteira (da lista filtrada) e, com tudo marcado, desmarca depois da confirmação; ajuda azul recolhida numa linha.
// Celular (390 px, toque): cartões com etiquetas-checkbox (38 px), sem rolagem lateral.
// Nos dois: busca na hora (sem acento, sem redesenhar a janela, "Mostrando N de M"), filtro "Todas / Só marcadas",
// o que é gravado continua igual (ids dos setores em DB.fin.catSetores), busca e filtro sobrevivem a um redesenho,
// Fornecedores com busca por nome e CNPJ. Sem erro de JS e sem chamada ao banco. Na main falha.
//
//   python3 ../preview_build.py && node prod-tags.mjs
//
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

const linhas = (pag) => pag.evaluate(() => [...document.querySelectorAll("#catLista>[data-n]")]
  .map((r) => ({ n: r.dataset.n, vis: r.style.display !== "none" })));
const visiveis = async (pag) => (await linhas(pag)).filter((x) => x.vis).map((x) => x.n);
// Fornecedores: a lista é filtrada na hora, mas a conferência espera até 3 s por folga; se a busca não filtrar,
// continua falhando com a lista que viu.
const visiveisQuando = async (pag, esperado, ms = 3000) => {
  const fim = Date.now() + ms;
  let v = await visiveis(pag);
  while (JSON.stringify(v) !== esperado && Date.now() < fim) { await pag.waitForTimeout(100); v = await visiveis(pag); }
  return v;
};
// clica no checkbox do setor numa linha (matriz ou cartão)
const marcaCelula = (pag, sub, setor) => pag.evaluate(([sub, setor]) => {
  const r = [...document.querySelectorAll("#catLista>[data-s]")].find((x) => x.dataset.s === sub);
  const b = r && [...r.querySelectorAll(".cat-chk")].find((x) => x.dataset.nome === setor);
  if (!b) return false; b.click(); return true;
}, [sub, setor]);
const gravado = (pag, sub) => pag.evaluate((sub) => (DB.fin.catSetores || {})["CMV|" + sub], sub);

async function rodar(largura, altura, celular) {
  const tag = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: !!celular, isMobile: !!celular });
  const pag = await ctx.newPage();
  // em 1280 px roda SEM as fontes da internet: a matriz tem de caber também com a fonte reserva (antes de o Inter carregar)
  if (largura === 1280) await pag.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);
  await pag.evaluate(() => go("insumos"));   // a 1ª visita monta o restaurante fictício e abre o Dashboard
  await pag.waitForTimeout(400);

  const abriu = await pag.evaluate(() => {
    const b = [...document.querySelectorAll("#topActions button")].find((x) => /Categorias/.test(x.textContent));
    if (!b) return false; b.click(); return true;
  });
  checa(abriu, `${tag}: botão "≡ Categorias" não está no topo de Produtos`);
  await pag.waitForTimeout(500);

  const base = await pag.evaluate(() => {
    const busca = document.getElementById("catBusca"), filtro = document.getElementById("catFiltro");
    const linha = (n) => [...document.querySelectorAll("#catLista>[data-s]")].find((r) => r.dataset.s === n);
    const chk = (n, s) => { const r = linha(n); return r && [...r.querySelectorAll(".cat-chk")].find((b) => b.dataset.nome === s); };
    const depois = (b) => { const box = b && b.querySelector(".cat-chk-box"); return box ? getComputedStyle(box, "::after").content : null; };
    const bar = chk("Bebidas", "Bar"), prod = chk("Bebidas", "Produção");
    const aj = document.querySelector("#modalRoot details.cat-ajuda");
    return {
      setores: setoresSemPrincipal().map((a) => a.nome),
      busca: !!busca, filtro: filtro ? filtro.textContent.replace(/\s+/g, " ").trim() : null,
      n: document.querySelectorAll("#catLista>[data-s]").length,
      matriz: !!document.querySelector("#modalRoot table.cat-mat"),
      larga: document.querySelector("#modalRoot .modal").getBoundingClientRect().width,
      barRole: bar && bar.getAttribute("role"), barMarc: bar && bar.getAttribute("aria-checked"), barDepois: depois(bar),
      prodMarc: prod && prod.getAttribute("aria-checked"), prodDepois: depois(prod),
      caixas: document.querySelectorAll("#catLista .cat-chk .cat-chk-box").length,
      chks: document.querySelectorAll("#catLista .cat-chk").length,
      tagsVelhas: document.querySelectorAll("#catLista button.tag").length,
      ajudaFechada: aj ? !aj.open : null, ajudaAlt: aj ? aj.getBoundingClientRect().height : 0,
      fonteBusca: busca ? parseFloat(getComputedStyle(busca).fontSize) : 0,
      altChk: Math.min(...[...document.querySelectorAll("#catLista .cat-chk")].map((b) => b.getBoundingClientRect().height)),
      altFiltro: filtro ? Math.min(...[...filtro.querySelectorAll("button")].map((b) => b.getBoundingClientRect().height)) : 0,
    };
  });
  checa(base.setores.length >= 4, `${tag}: o preview devia ter 4 ou mais setores (tem ${JSON.stringify(base.setores)})`);
  checa(base.busca, `${tag}: sem campo de busca na lista de subcategorias`);
  checa(base.filtro && /Todas\s*\d+/.test(base.filtro) && /Só marcadas\s*\d+/.test(base.filtro), `${tag}: filtro "Todas / Só marcadas" com contagem ausente (${base.filtro})`);
  checa(base.n >= 20, `${tag}: o preview devia ter uma lista longa de subcategorias (tem ${base.n})`);
  checa(base.barRole === "checkbox" && base.barMarc === "true", `${tag}: Bebidas → Bar devia ser checkbox marcado (${base.barRole}, ${base.barMarc})`);
  checa(base.prodMarc === "false", `${tag}: Bebidas → Produção devia estar desmarcado (${base.prodMarc})`);
  checa(/✓/.test(base.barDepois || "") && !/✓/.test(base.prodDepois || ""), `${tag}: marcado × desmarcado não aparece na caixa (✓) (${base.barDepois} × ${base.prodDepois})`);
  checa(base.chks === base.n * base.setores.length && base.caixas === base.chks, `${tag}: devia haver 1 checkbox por setor em cada subcategoria (${base.chks} checkbox, ${base.caixas} caixas, ${base.n}×${base.setores.length})`);
  checa(base.tagsVelhas === 0, `${tag}: ainda há etiquetas antigas só de cor (${base.tagsVelhas})`);
  checa(base.ajudaFechada === true && base.ajudaAlt <= 30, `${tag}: a ajuda devia ser uma linha recolhida (aberta=${!base.ajudaFechada}, ${Math.round(base.ajudaAlt)} px)`);

  if (!celular) {
    checa(base.matriz, `${tag}: no computador devia abrir a matriz subcategoria × setor`);
    checa(base.larga >= Math.min(1000, largura * 0.9 - 2), `${tag}: janela estreita para a matriz (${Math.round(base.larga)} px)`);
    const m = await pag.evaluate(() => {
      const wrap = document.querySelector(".cat-mat-wrap"), w = wrap.getBoundingClientRect();
      const trs = [...document.querySelectorAll("#catLista>tr")];
      const alt = trs.map((t) => Math.round(t.getBoundingClientRect().height));
      const fundo = Math.min(w.bottom, innerHeight);
      const thead = document.querySelector(".cat-mat thead").getBoundingClientRect();
      const vis = trs.filter((t) => { const r = t.getBoundingClientRect(); return r.top >= thead.bottom - 1 && r.bottom <= fundo + 1; }).length;
      const cols = [...document.querySelectorAll(".cat-mat thead .cm-col")].map((b) => b.dataset.nome);
      const foot = document.querySelector("#modalRoot .modal-foot").getBoundingClientRect();
      return { alt, vis, cols, rolaLado: wrap.scrollWidth > wrap.clientWidth + 1, footVisivel: foot.bottom <= innerHeight + 1 };
    });
    checa(m.cols.length === base.setores.length, `${tag}: uma coluna por setor (${JSON.stringify(m.cols)})`);
    checa(Math.max(...m.alt) - Math.min(...m.alt) <= 1 && Math.max(...m.alt) <= 42, `${tag}: linhas com alturas diferentes (quebra) ${Math.min(...m.alt)}–${Math.max(...m.alt)} px`);
    if (largura >= 1440) checa(m.vis >= 10, `${tag}: só ${m.vis} subcategorias visíveis sem rolar (mínimo 10)`);
    checa(!m.rolaLado, `${tag}: a matriz rola para o lado com ${m.cols.length} setores`);
    checa(m.footVisivel, `${tag}: o botão Concluir fica fora da tela`);
    // cabeçalho fixo ao rolar
    const fixo = await pag.evaluate(async () => {
      const wrap = document.querySelector(".cat-mat-wrap"); const th = document.querySelector(".cat-mat thead th");
      const y0 = th.getBoundingClientRect().top; wrap.scrollTop = 200; await new Promise((r) => setTimeout(r, 80));
      const y1 = th.getBoundingClientRect().top; wrap.scrollTop = 0; return Math.abs(y1 - y0);
    });
    checa(fixo <= 1, `${tag}: o cabeçalho da matriz não fica fixo ao rolar (moveu ${fixo} px)`);
  } else {
    checa(!base.matriz, `${tag}: no celular não devia abrir a matriz`);
    checa(base.fonteBusca >= 16, `${tag}: busca com fonte ${base.fonteBusca} px (zoom no iPhone)`);
    checa(base.altChk >= 38, `${tag}: etiqueta de setor com ${Math.round(base.altChk)} px de altura (< 38)`);
    checa(base.altFiltro >= 38, `${tag}: botão do filtro com ${Math.round(base.altFiltro)} px de altura (< 38)`);
  }
  await pag.screenshot({ path: join(PRINTS, `prod-tags-1-categorias-${tag}.png`) });

  // checkbox de um cruzamento: grava o id do setor e desmarca de volta
  checa(await marcaCelula(pag, "Bebidas", "Cozinha quente"), `${tag}: sem checkbox Bebidas × Cozinha quente`);
  const c1 = await gravado(pag, "Bebidas");
  checa(JSON.stringify(c1) === '["bar","cozinha-quente"]', `${tag}: marcar Bebidas × Cozinha quente gravou ${JSON.stringify(c1)}`);
  await marcaCelula(pag, "Bebidas", "Cozinha quente");
  checa(JSON.stringify(await gravado(pag, "Bebidas")) === '["bar"]', `${tag}: desmarcar não voltou a ["bar"]`);

  // busca: filtra na hora, sem acento, sem redesenhar (mesmo campo, com foco)
  await pag.evaluate(() => { document.getElementById("catBusca").dataset.marca = "x"; });
  await pag.click("#catBusca");
  await pag.keyboard.type("cafes", { delay: 30 });
  const b1 = await pag.evaluate(() => ({ mesmo: document.getElementById("catBusca").dataset.marca === "x", foco: document.activeElement && document.activeElement.id, conta: document.getElementById("catConta").textContent }));
  checa(JSON.stringify(await visiveis(pag)) === '["Cafés e chás"]', `${tag}: busca "cafes" mostrou ${JSON.stringify(await visiveis(pag))}`);
  checa(b1.mesmo && b1.foco === "catBusca", `${tag}: a busca redesenhou a janela ou perdeu o foco`);
  checa(/Mostrando 1 de \d+/.test(b1.conta), `${tag}: contagem da busca "${b1.conta}"`);
  await pag.fill("#catBusca", "proteina");
  const l2 = await visiveis(pag);
  checa(l2.length === 4 && l2.every((n) => /^Proteína/.test(n)), `${tag}: busca "proteina" mostrou ${JSON.stringify(l2)}`);
  await pag.waitForTimeout(3500);
  await pag.screenshot({ path: join(PRINTS, `prod-tags-3-busca-${tag}.png`) });

  // matriz: marcar a coluna inteira (só as 4 da busca) e desmarcar com confirmação
  if (!celular) {
    const col = (s) => pag.evaluate((s) => { const b = [...document.querySelectorAll(".cat-mat thead .cm-col")].find((x) => x.dataset.nome === s); b.click(); }, s);
    const nCol = (s) => pag.evaluate((s) => { const b = [...document.querySelectorAll(".cat-mat thead .cm-col")].find((x) => x.dataset.nome === s); return +b.querySelector(".cm-n").textContent; }, s);
    // o preview já liga as subcategorias de comida à Produção (#130, #142): Salão SOMA ao que já está marcado e não tira nada
    const PROT = ["Proteína - Aves", "Proteína - Bovina", "Proteína - Frutos do Mar", "Proteína - Suína"];
    const setoresDe = (subs) => pag.evaluate((subs) => subs.map((s) => (DB.fin.catSetores || {})["CMV|" + s] || []), subs);
    const antesSal = await setoresDe(PROT);
    const graosAntes = await gravado(pag, "Grãos");
    checa(antesSal.every((l) => !l.includes("salao")), `${tag}: Salão já vinha marcado nas proteínas (${JSON.stringify(antesSal)})`);
    await col("Salão");
    const sal = await setoresDe(PROT);
    const esperadoSal = antesSal.map((l) => l.concat(["salao"]));
    checa(JSON.stringify(sal) === JSON.stringify(esperadoSal), `${tag}: marcar a coluna Salão gravou ${JSON.stringify(sal)} (esperado ${JSON.stringify(esperadoSal)})`);
    checa(await nCol("Salão") === 4, `${tag}: contagem da coluna Salão ${await nCol("Salão")} (esperado 4)`);
    const outras = await gravado(pag, "Grãos");
    checa(JSON.stringify(outras) === JSON.stringify(graosAntes), `${tag}: marcar a coluna mexeu em subcategoria fora da busca (Grãos ${JSON.stringify(graosAntes)} → ${JSON.stringify(outras)})`);
    await col("Salão");
    await pag.waitForTimeout(200);
    const conf = await pag.evaluate(() => { const d = document.getElementById("uxConfirm"); return d ? d.textContent : ""; });
    checa(/Desmarcar Salão em 4/.test(conf), `${tag}: desmarcar a coluna inteira devia pedir confirmação ("${conf.slice(0, 80)}")`);
    const ainda = await setoresDe(PROT);
    checa(JSON.stringify(ainda) === JSON.stringify(esperadoSal), `${tag}: desmarcou antes de confirmar (${JSON.stringify(ainda)})`);
    await pag.evaluate(() => document.querySelector('#uxConfirm [data-a="1"]').click());
    await pag.waitForTimeout(150);
    // confirmar tira só o Salão: cada subcategoria volta ao que tinha antes (sem chave quando não tinha setor)
    const sal2 = await pag.evaluate((subs) => subs.map((s) => (DB.fin.catSetores || {})["CMV|" + s]), PROT);
    const esperado2 = antesSal.map((l) => (l.length ? l : undefined));
    checa(JSON.stringify(sal2) === JSON.stringify(esperado2), `${tag}: confirmar não desmarcou a coluna (${JSON.stringify(sal2)}, esperado ${JSON.stringify(esperado2)})`);
    checa(await nCol("Salão") === 0, `${tag}: contagem da coluna Salão não voltou a 0`);
  }
  await pag.fill("#catBusca", "zzz-nada");
  const vazio = await pag.evaluate(() => { const v = document.getElementById("catVazio"); return v && v.style.display !== "none" ? v.textContent : ""; });
  checa(/Nenhuma subcategoria/.test(vazio), `${tag}: sem aviso quando a busca não acha nada ("${vazio}")`);
  await pag.fill("#catBusca", "");

  // filtro "Só marcadas": só as que têm algum setor marcado
  await pag.evaluate(() => [...document.querySelectorAll("#catFiltro button")].find((b) => /Só marcadas/.test(b.textContent)).click());
  const esperado = await pag.evaluate(() => [...document.querySelectorAll("#catLista>[data-s]")].filter((r) => catSetoresDe(r.dataset.g, r.dataset.s).length).map((r) => r.dataset.n));
  const l3 = await visiveis(pag);
  checa(esperado.length >= 6 && JSON.stringify(l3) === JSON.stringify(esperado), `${tag}: "Só marcadas" mostrou ${JSON.stringify(l3)}, esperado ${JSON.stringify(esperado)}`);
  const pres = await pag.evaluate(() => [...document.querySelectorAll("#catFiltro button")].map((b) => b.getAttribute("aria-pressed")).join(","));
  checa(pres === "false,true", `${tag}: aria-pressed do filtro (${pres})`);
  await pag.waitForTimeout(3500);
  await pag.screenshot({ path: join(PRINTS, `prod-tags-2-so-marcadas-${tag}.png`) });

  // desmarcar Vinhos → Bar com "Só marcadas": grava (sem a chave), a linha não some na hora, contagem cai
  const antesN = await pag.evaluate(() => +document.getElementById("catNMarc").textContent);
  await marcaCelula(pag, "Vinhos", "Bar");
  await pag.waitForTimeout(150);
  const t1 = await pag.evaluate(() => {
    const r = [...document.querySelectorAll("#catLista>[data-s]")].find((x) => x.dataset.s === "Vinhos");
    const b = [...r.querySelectorAll(".cat-chk")].find((x) => x.dataset.nome === "Bar");
    return { marc: b.getAttribute("aria-checked"), vis: r.style.display !== "none", gravado: (DB.fin.catSetores || {})["CMV|Vinhos"], n: +document.getElementById("catNMarc").textContent };
  });
  checa(t1.marc === "false" && t1.gravado === undefined, `${tag}: desmarcar Vinhos → Bar (${t1.marc}, gravado ${JSON.stringify(t1.gravado)})`);
  checa(t1.vis, `${tag}: a linha sumiu na hora ao desmarcar com "Só marcadas"`);
  checa(t1.n === antesN - 1, `${tag}: contagem de marcadas ${antesN} → ${t1.n}`);
  await marcaCelula(pag, "Vinhos", "Bar");
  const t2 = await pag.evaluate(() => ({ g: (DB.fin.catSetores || {})["CMV|Vinhos"], salvo: JSON.parse(localStorage.getItem(STORE_KEY) || "{}") }));
  checa(JSON.stringify(t2.g) === '["bar"]', `${tag}: marcar gravou ${JSON.stringify(t2.g)} (esperado o id ["bar"])`);
  const salvoKey = t2.salvo && t2.salvo.fin && t2.salvo.fin.catSetores ? t2.salvo.fin.catSetores["CMV|Vinhos"] : null;
  checa(JSON.stringify(salvoKey) === '["bar"]', `${tag}: não ficou salvo no aparelho (${JSON.stringify(salvoKey)})`);

  // a janela redesenhada mantém busca e filtro ("vinh": "vin" também acha "Proteína - Bo-vin-a", marcada na Produção desde o #142)
  await pag.fill("#catBusca", "vinh");
  await pag.evaluate(() => gerenciarCategorias("insumo"));
  await pag.waitForTimeout(150);
  const r1 = await pag.evaluate(() => ({ q: document.getElementById("catBusca").value, so: document.querySelector("#catFiltro button.on").textContent }));
  const l4 = await visiveis(pag);
  checa(r1.q === "vinh" && /Só marcadas/.test(r1.so) && JSON.stringify(l4) === '["Vinhos"]', `${tag}: ao redesenhar perdeu busca/filtro (${JSON.stringify(r1)}, ${JSON.stringify(l4)})`);
  await pag.fill("#catBusca", "");
  await pag.evaluate(() => catSoMarc(false));

  // Fornecedores: busca por nome e por CNPJ, sem o filtro de marcadas
  await pag.evaluate(() => [...document.querySelectorAll("#modalRoot .chan-tabs button")].find((b) => /Fornecedores/.test(b.textContent)).click());
  await pag.waitForTimeout(250);
  await pag.evaluate(() => { const f = DB.fin.fornecedores.find((x) => x.nome === "Gelo Demo"); f.cnpj = "00000000000191"; gerenciarCategorias("fornecedor"); });
  const f0 = await pag.evaluate(() => ({ n: document.querySelectorAll("#catLista>[data-n]").length, busca: !!document.getElementById("catBusca"), filtro: !!document.getElementById("catFiltro") }));
  checa(f0.busca && !f0.filtro, `${tag}: Fornecedores devia ter busca e não o filtro de marcadas (${JSON.stringify(f0)})`);
  checa(f0.n >= 15, `${tag}: o preview devia ter uma lista longa de fornecedores (tem ${f0.n})`);
  // gerenciarCategorias() põe o foco em "Novo fornecedor" 30 ms depois de abrir a janela. No CI, mais lento, esse foco
  // às vezes chegava no meio do fill e o texto ia parar em "Novo fornecedor", não na busca (falso vermelho em 390,
  // 1280 e 1440). Espera o foco chegar lá antes de digitar na busca.
  await pag.waitForFunction(() => document.activeElement && document.activeElement.id === "cat_new");
  await pag.fill("#catBusca", "hortifruti");
  const fh = await visiveisQuando(pag, '["Hortifrúti Demo"]');
  checa(JSON.stringify(fh) === '["Hortifrúti Demo"]', `${tag}: busca "hortifruti" em Fornecedores mostrou ${JSON.stringify(fh)}`);
  await pag.fill("#catBusca", "000191");
  const fc = await visiveisQuando(pag, '["Gelo Demo"]');
  checa(JSON.stringify(fc) === '["Gelo Demo"]', `${tag}: busca pelo CNPJ mostrou ${JSON.stringify(fc)}`);
  await pag.fill("#catBusca", "exemplo");
  await pag.waitForTimeout(3500);   // o aviso (toast) e a animação da janela somem antes do print
  await pag.screenshot({ path: join(PRINTS, `prod-tags-4-fornecedores-${tag}.png`) });
  await pag.fill("#catBusca", "");

  const lateral = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!lateral, `${tag}: rolagem lateral`);
  checa(!erros.length, `${tag}: erro de JS: ${erros.join(" | ")}`);
  checa(!banco.length, `${tag}: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}

try {
  await rodar(1440, 900, false);
  await rodar(1280, 800, false);
  await rodar(390, 844, true);
} catch (e) { falhas.push("exceção: " + (e && e.stack || e)); }
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU (" + falhas.length + "):\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("prod-tags: ok (1440, 1280 e 390 px)");
