// Busca sem acento (#169): "agua" acha "Água", "acucar" acha "Açúcar", "feijao" acha "Feijão", em maiúscula ou minúscula.
// Confere as buscas que antes dependiam do acento: produto dentro da ficha técnica, grade de Fichas Técnicas,
// Desperdícios e os filtros de Lançamentos (descrição e subcategoria). Em 1280 e 390 px; salva o print em 390 px.
//
//   python3 ../preview_build.py && node busca-acento.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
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
const PRINTS = join(AQUI, "prints");
await mkdir(PRINTS, { recursive: true });
const checa = (cond, msg) => { if (!cond) falhas.push(msg); return cond; };
const semAcento = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

async function rodar(largura) {
  const L = `${largura}px`;
  const movel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: movel ? 844 : 900 }, isMobile: movel, hasTouch: movel });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);

  // 1) Produto dentro da ficha técnica: "acucar" e "AGUA" acham os produtos com acento
  const fichaId = await pag.evaluate(() => {
    const f = Object.values(DB.fichas).find((f) => !(f.comps || []).some((c) => /ucar|gua/i.test((DB.insumos[c[0]] || {}).nome || "")));
    return f ? f.id : null;
  });
  if (checa(fichaId, `${L}: não achei ficha de teste sem açúcar nem água`)) {
    await pag.evaluate((id) => { go("fichas"); editFicha(id); }, fichaId);
    await pag.waitForSelector("#f_ins_search");
    for (const [digitado, esperado] of [["acucar", "Açúcar"], ["AGUA", "Água"], ["Açúcar", "Açúcar"]]) {
      await pag.fill("#f_ins_search", "");
      await pag.fill("#f_ins_search", digitado);
      const nomes = await pag.evaluate(() => [...document.querySelectorAll("#f_ins_results .ins-results > div")].map((d) => d.textContent));
      checa(nomes.some((n) => n.includes(esperado)), `${L} ficha: digitei "${digitado}" e não apareceu "${esperado}" (veio: ${nomes.join(" | ") || "nada"})`);
    }
    if (movel) await pag.screenshot({ path: join(PRINTS, "busca-acento-390.png") });
    await pag.evaluate(() => closeModal());
  }

  // 2) Grade de Fichas Técnicas: "feijao" mostra "Feijão preto" e esconde o resto
  await pag.evaluate(() => go("fichas"));
  await pag.waitForSelector("#fichaBusca");
  await pag.fill("#fichaBusca", "feijao");
  const grade = await pag.evaluate(() => [...document.querySelectorAll("#fgrid > [data-nome]")].map((el) => ({ nome: el.dataset.nome, vis: el.style.display !== "none" })));
  const visiveis = grade.filter((g) => g.vis).map((g) => g.nome);
  checa(visiveis.some((n) => semAcento(n).includes("feijao")), `${L} Fichas: "feijao" não mostrou nenhuma ficha com feijão (visíveis: ${visiveis.join(" | ") || "nada"})`);
  checa(visiveis.every((n) => semAcento(n).includes("feijao")), `${L} Fichas: "feijao" deixou visível ficha sem feijão: ${visiveis.filter((n) => !semAcento(n).includes("feijao")).join(" | ")}`);
  checa(visiveis.length < grade.length, `${L} Fichas: o filtro não escondeu nada`);

  // 3) Desperdícios: "agua" e "ACUCAR" acham os produtos
  await pag.evaluate(() => go("desperdicio"));
  await pag.waitForSelector("#desp_search");
  for (const [digitado, esperado] of [["agua", "Água"], ["ACUCAR", "Açúcar"]]) {
    await pag.fill("#desp_search", "");
    await pag.fill("#desp_search", digitado);
    const nomes = await pag.evaluate(() => [...document.querySelectorAll("#desp_results .ins-results > div")].map((d) => d.textContent));
    checa(nomes.some((n) => n.includes(esperado)), `${L} Desperdícios: digitei "${digitado}" e não apareceu "${esperado}" (veio: ${nomes.join(" | ") || "nada"})`);
  }

  // 4) Lançamentos: filtros de descrição e subcategoria (a tabela tem lançamentos do mês passado: usa o período de tudo)
  const alvo = await pag.evaluate(() => {
    const l = (DB.lancamentos || []).find((x) => /[À-ÿ]/.test(x.descricao || "") && (x.descricao || "").length > 5);
    return l ? { desc: l.descricao, sub: (/[À-ÿ]/.test(l.sub || "") ? l.sub : ""), data: l.data } : null;
  });
  if (checa(alvo, `${L} Lançamentos: não achei lançamento com acento na descrição`)) {
    const r = await pag.evaluate(({ desc, data }) => {
      go("financeiro"); lancYM = data.slice(0, 7);
      const sem = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      const palavra = sem(desc).match(/[a-z]{4,}/)[0];
      lancFiltro = { data: "", grupo: "", sub: "", desc: palavra, nf: "", fornecedor: "", forma: "" };
      const a = lancFiltrados(lancYM).ls;
      lancFiltro = { data: "", grupo: "", sub: "", desc: palavra.toUpperCase(), nf: "", fornecedor: "", forma: "" };
      const b = lancFiltrados(lancYM).ls;
      lancFiltro = { data: "", grupo: "", sub: "", desc: "", nf: "", fornecedor: "", forma: "" };
      return { palavra, achou: a.some((l) => l.descricao === desc), achouMaiusc: b.length === a.length, n: a.length };
    }, alvo);
    checa(r.achou, `${L} Lançamentos: filtro de descrição "${r.palavra}" (sem acento) não achou "${alvo.desc}"`);
    checa(r.achouMaiusc, `${L} Lançamentos: maiúscula e minúscula deram resultados diferentes`);
    // pela tela: digita no campo Descrição e confere as linhas
    await pag.evaluate(() => { lancFiltro = { data: "", grupo: "", sub: "", desc: "", nf: "", fornecedor: "", forma: "" }; finTab = "lanc"; lancAba = "feitos"; go("financeiro"); });
    await pag.waitForTimeout(500);
    const campo = pag.locator(`input[oninput*="lancSetFiltro('desc'"]:visible`);
    if (checa(await campo.count(), `${L} Lançamentos: campo Descrição do filtro não apareceu`)) {
      await campo.first().fill(r.palavra);
      await pag.waitForTimeout(900);
      const f = await pag.evaluate(() => ({ ativo: finFiltroAtivo(), desc: lancFiltro.desc }));
      checa(f.ativo && f.desc === r.palavra, `${L} Lançamentos: o campo Descrição não ligou o filtro`);
    }
    if (alvo.sub) {
      const okSub = await pag.evaluate((o) => {
        const sem = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
        lancFiltro = { data: "", grupo: "", sub: sem(o.sub), desc: "", nf: "", fornecedor: "", forma: "" };
        return lancFiltrados(o.data.slice(0, 7)).ls.some((l) => l.sub === o.sub) && finFiltroOk({ sub: o.sub });
      }, alvo);
      checa(okSub, `${L} Lançamentos: filtro de subcategoria sem acento não achou "${alvo.sub}"`);
    }
  }

  checa(erros.length === 0, `${L}: erro de JavaScript na página: ${erros.slice(0, 2).join(" · ")}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("busca-acento: ok (ficha técnica, grade de Fichas, Desperdícios e Lançamentos, em 1280 e 390 px)");
