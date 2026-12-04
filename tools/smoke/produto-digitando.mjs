// Campo "Produto" das janelas de Movimentação (entrada/saída), Transferência e Item avulso da Requisição:
// - digitar letra por letra NÃO escolhe produto nem pula o cursor para a quantidade (antes a 1ª letra já puxava um produto);
// - nome completo (ou escolhido na lista) reconhece o produto e leva o cursor à quantidade;
// - começo de nome que só um produto tem é reconhecido ao sair do campo, e o foco fica onde a pessoa clicou;
// - a quantidade digitada fica no campo;
// - com produto escolhido, produto, quantidade, custo e X ficam na mesma linha e com a mesma altura;
// - a lista de produtos (própria, sem a datalist do navegador) fica parada logo abaixo do campo; clique, setas + Enter e Esc;
// - Requisição → Item avulso: mesma lista, só com produtos liberados no setor; Adicionar não pega produto pela 1ª letra.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node produto-digitando.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "../../_site");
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
await mkdir(resolve(dirname(fileURLToPath(import.meta.url)), "prints"), { recursive: true });
function checa(cond, msg) { if (!cond) falhas.push(msg); return cond; }
// A janela abre com a animação pop (sobe 8 px em 0,18 s). Medir a lista antes de a janela parar dá falso "a lista mudou de lugar":
// no CI as primeiras teclas caíam dentro da animação (208 → 202 → 200 px, #164).
const janelaParada = (pag) => pag.waitForFunction(() => { const m = document.querySelector("#modalRoot .modal"); return !!m && m.getAnimations().length === 0; });

const JANELAS = [
  { nome: "transferência", abrir: () => { go("estoque"); estTransfDraft = null; estTransfModal(); }, n: ".tr-n", q: ".tr-q", draft: "estTransfDraft" },
  { nome: "saída", abrir: () => { go("estoque"); estMovDraft = null; estMovModal("saida"); }, n: ".em-n", q: ".em-q", draft: "estMovDraft" },
];

async function rodar(largura) {
  const L = `${largura}px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  // um produto de nome único (nenhum outro começa com ele) e um começo de nome que só ele tem. "Único" entre TODOS os produtos
  // que o campo oferece na saída e na transferência, preparados estocáveis incluídos (estProdPorNome sem soPrimarios): desde o
  // #148 o preview tem "Arroz branco (base)", e "Ar" deixou de ser só do "Arroz tipo 1".
  const alvo = await pag.evaluate(() => {
    const T = Object.values(DB.insumos).filter(estEstocavel);
    const L = T.filter((i) => i.tipo !== "preparado");
    const nn = (s) => lmNorm(s);
    for (const i of L) {
      const n = nn(i.nome);
      if (T.filter((o) => nn(o.nome).startsWith(n)).length !== 1) continue;
      for (let k = 2; k < n.length; k++) { const pre = i.nome.slice(0, k); if (T.filter((o) => nn(o.nome).startsWith(nn(pre))).length === 1 && T.filter((o) => nn(o.nome).startsWith(nn(i.nome.slice(0, 1)))).length > 1 && i.nome.length >= 6) return { nome: i.nome, id: i.id, pre, meio: i.nome.slice(2, 5) }; }
    }
    return null;
  });
  if (!checa(alvo, `${L}: não achei produto de teste no restaurante de exemplo`)) { await ctx.close(); return; }

  for (const J of JANELAS) {
    const tag = `${L} ${J.nome}`;
    const id = () => pag.evaluate((d) => (globalThis[d] || window.eval(d)).itens[0].insumoId, J.draft);
    // 1) letra por letra: não escolhe nem pula
    await pag.evaluate(J.abrir);
    await pag.click(`${J.n} >> nth=0`);
    await pag.keyboard.type(alvo.nome.slice(0, 1), { delay: 30 });
    await pag.waitForTimeout(150);
    let foco = await pag.evaluate(() => document.activeElement.className);
    checa(foco.includes(J.n.slice(1)) && !(await id()), `${tag}: a 1ª letra já escolheu produto ou pulou o cursor (${foco})`);
    // 2) nome completo: reconhece e leva à quantidade; a quantidade digitada fica
    await pag.keyboard.type(alvo.nome.slice(1), { delay: 15 });
    await pag.waitForTimeout(150);
    foco = await pag.evaluate(() => document.activeElement.className);
    checa((await id()) === alvo.id && foco.includes(J.q.slice(1)), `${tag}: nome completo não foi reconhecido (${await id()}, foco ${foco})`);
    await pag.keyboard.type("4");
    checa((await pag.inputValue(`${J.q} >> nth=0`)) === "4", `${tag}: quantidade não ficou no campo`);
    // 3) começo de nome único + clicar na quantidade: reconhece e o foco fica na quantidade
    await pag.evaluate(J.abrir);
    await pag.click(`${J.n} >> nth=0`);
    await pag.keyboard.type(alvo.pre, { delay: 30 });
    checa(!(await id()), `${tag}: começo do nome escolheu produto enquanto digitava`);
    await pag.click(`${J.q} >> nth=0`);
    await pag.waitForTimeout(150);
    foco = await pag.evaluate(() => document.activeElement.className);
    checa((await id()) === alvo.id && foco.includes(J.q.slice(1)), `${tag}: ao sair do campo o produto não foi reconhecido ou o foco se perdeu (${await id()}, ${foco})`);
    await pag.keyboard.type("7");
    checa((await pag.inputValue(`${J.q} >> nth=0`)) === "7", `${tag}: quantidade após sair do campo não ficou`);
    // 4) lista de produtos própria: fica parada logo abaixo do campo enquanto digita; clicar escolhe; setas + Enter escolhem; Esc fecha só a lista
    await pag.evaluate(J.abrir);
    await janelaParada(pag);
    await pag.click(`${J.n} >> nth=0`);
    const posicoes = [];
    for (const ch of alvo.nome.slice(0, 4)) {
      await pag.keyboard.type(ch); await pag.waitForTimeout(60);
      posicoes.push(await pag.evaluate((sel) => { const b = document.getElementById("estSug"), r = document.querySelector(sel).getBoundingClientRect(); if (!b) return null; const p = b.getBoundingClientRect();
        const colado = EST_SUG.lado === "abaixo" ? Math.abs(p.top - (r.bottom + 4)) <= 1 : Math.abs(p.bottom - (r.top - 4)) <= 1;
        return { lado: EST_SUG.lado, ancora: Math.round(EST_SUG.lado === "abaixo" ? p.top : p.bottom), colado, dentro: p.left >= 0 && p.right <= innerWidth }; }, `${J.n}`));
    }
    checa(posicoes.every((p) => p && p.colado && p.dentro) && new Set(posicoes.map((p) => p && p.lado + p.ancora)).size === 1, `${tag}: lista mudou de lugar, não ficou colada no campo ou saiu da tela ${JSON.stringify(posicoes)}`);
    checa(await pag.evaluate((n) => [...document.querySelectorAll("#estSug .est-sug-i")].some((e) => e.textContent === n), alvo.nome), `${tag}: produto não aparece na lista`);
    await pag.click(`#estSug .est-sug-i >> text="${alvo.nome}"`);
    await pag.waitForTimeout(100);
    foco = await pag.evaluate(() => document.activeElement.className);
    checa((await id()) === alvo.id && foco.includes(J.q.slice(1)) && !(await pag.$("#estSug")), `${tag}: clicar na lista não escolheu o produto (${await id()}, ${foco})`);
    // setas + Enter, pelo meio do nome
    await pag.evaluate(J.abrir);
    await pag.click(`${J.n} >> nth=0`);
    await pag.keyboard.type(alvo.meio);
    const k = await pag.evaluate((n) => [...document.querySelectorAll("#estSug .est-sug-i")].findIndex((e) => e.textContent === n), alvo.nome);
    checa(k >= 0, `${tag}: busca pelo meio do nome não achou o produto`);
    if (k >= 0) { await pag.keyboard.press("ArrowDown", { delay: 10 }); for (let t = 0; t < k; t++) await pag.keyboard.press("ArrowDown"); await pag.keyboard.press("Enter"); await pag.waitForTimeout(100);
      checa((await id()) === alvo.id, `${tag}: setas + Enter não escolheram o produto`); }
    // Esc fecha só a lista
    await pag.click(`${J.n} >> nth=0`);
    checa(!!(await pag.$("#estSug")), `${tag}: clicar no campo não abriu a lista`);
    await pag.keyboard.press("Escape");
    checa(!(await pag.$("#estSug")) && !!(await pag.$("#modalRoot .modal")), `${tag}: Esc não fechou só a lista`);
    await pag.evaluate(() => closeModal());
    checa(!(await pag.$("#estSug")), `${tag}: lista ficou aberta depois de fechar a janela`);
  }
  // Requisição → Item avulso: lista própria só com produtos do setor, parada abaixo do campo; escolher leva à quantidade; Adicionar não pega produto pela 1ª letra
  {
    const tag = `${L} item avulso`;
    const cfg = await pag.evaluate(() => {
      const para = (estArmazens().find((a) => a.id !== EST_ARM_PRINCIPAL) || {}).id;
      if (!para) return null;
      DB.requisicoes = (DB.requisicoes || []).filter((r) => r.id !== "rq_teste");
      estRequisicoes().push({ id: "rq_teste", data: hojeISO(), de: EST_ARM_PRINCIPAL, para, status: "aberta", itens: [] });
      const L = Object.values(DB.insumos).filter(estEstocavel).filter((i) => prodNoSetor(i, para) && !estEhPorc(i) && i.nome.length >= 4).sort((a, b) => a.nome.localeCompare(b.nome));
      const letra = (n) => lmNorm(n.slice(0, 1));
      const alvo = L.find((i) => Object.values(DB.insumos).filter(estEstocavel).filter((o) => lmNorm(o.nome).startsWith(letra(i.nome))).length > 1);
      return alvo ? { para, id: alvo.id, nome: alvo.nome } : null;
    });
    if (checa(cfg, `${tag}: sem armazém/produto de teste no restaurante de exemplo`)) {
      await pag.evaluate(() => estReqAddItem("rq_teste"));
      await janelaParada(pag);
      await pag.click("#ra_prod");
      const pos = [];
      for (const ch of cfg.nome.slice(0, 3)) {
        await pag.keyboard.type(ch); await pag.waitForTimeout(60);
        pos.push(await pag.evaluate((para) => { const b = document.getElementById("estSug"); if (!b) return null; const p = b.getBoundingClientRect(), r = document.getElementById("ra_prod").getBoundingClientRect();
          return { a: Math.round(EST_SUG.lado === "abaixo" ? p.top : p.bottom), colado: EST_SUG.lado === "abaixo" ? Math.abs(p.top - (r.bottom + 4)) <= 1 : Math.abs(p.bottom - (r.top - 4)) <= 1, setor: EST_SUG.itens.every((i) => prodNoSetor(i, para)) }; }, cfg.para));
      }
      checa(pos.every((p) => p && p.colado && p.setor) && new Set(pos.map((p) => p && p.a)).size === 1, `${tag}: lista mudou de lugar, não ficou colada ou mostrou produto fora do setor ${JSON.stringify(pos)}`);
      await pag.click(`#estSug .est-sug-i >> text="${cfg.nome}"`);
      await pag.waitForTimeout(100);
      const esc = await pag.evaluate(() => ({ v: document.getElementById("ra_prod").value, id: document.getElementById("ra_prod").dataset.id, foco: document.activeElement.id, lista: !!document.getElementById("estSug") }));
      checa(esc.v === cfg.nome && esc.id === cfg.id && esc.foco === "ra_q" && !esc.lista, `${tag}: escolher na lista não funcionou ${JSON.stringify(esc)}`);
      await pag.keyboard.type("3");
      await pag.click("#modalRoot .modal-foot .btn-primary");
      await pag.waitForTimeout(100);
      const it = await pag.evaluate((id) => { const r = estRequisicoes().find((x) => x.id === "rq_teste"); return (r.itens || []).find((x) => x.insumoId === id); }, cfg.id);
      checa(it && +it.qtd === 3, `${tag}: Adicionar não incluiu o produto escolhido ${JSON.stringify(it)}`);
      // só a 1ª letra (vários produtos com ela) + Adicionar: não inclui nada
      await pag.evaluate(() => estReqAddItem("rq_teste"));
      await pag.click("#ra_prod"); await pag.keyboard.type(cfg.nome.slice(0, 1)); await pag.keyboard.press("Escape");
      await pag.fill("#ra_q", "2"); await pag.click("#modalRoot .modal-foot .btn-primary"); await pag.waitForTimeout(100);
      const n = await pag.evaluate(() => (estRequisicoes().find((x) => x.id === "rq_teste").itens || []).length);
      checa(n === 1, `${tag}: Adicionar escolheu produto pela 1ª letra (${n} itens)`);
      await pag.evaluate(() => { closeModal(); DB.requisicoes = DB.requisicoes.filter((r) => r.id !== "rq_teste"); });
    }
  }

  // 4) alinhamento: com produto escolhido (linha de saldo embaixo), produto, quantidade, custo e X ficam na mesma linha e com a mesma altura
  const alin = await pag.evaluate((id) => {
    const medir = (row) => { const r = (sel) => { const e = row.querySelector(sel); return e ? e.getBoundingClientRect() : null; };
      const n = r(".tr-n,.em-n"), q = r(".tr-q,.em-q"), c = r(".em-c"), x = r(".icon-btn");
      const ok = (e) => !e || (Math.abs(e.top - n.top) <= 1 && Math.abs(e.height - n.height) <= 1);
      return { ok: ok(q) && ok(c) && (!x || Math.abs((x.top + x.height / 2) - (n.top + n.height / 2)) <= 2), n: [n.top, n.height], q: q && [q.top, q.height], c: c && [c.top, c.height], x: x && [x.top, x.height] }; };
    const out = {};
    go("estoque"); estTransfDraft = { ...{ data: hojeISO(), de: EST_ARM_PRINCIPAL, obs: "", fin: true }, itens: [{ insumoId: id, q: "2" }, { insumoId: "", q: "" }] };
    estTransfDraft.para = (estArmazens().find((a) => a.id !== EST_ARM_PRINCIPAL) || {}).id; estTransfModal();
    out.transf = [...document.querySelectorAll(".tr-row")].map(medir); closeModal();
    for (const t of ["saida", "entrada"]) { estMovDraft = null; estMovModal(t); estMovDraft.itens = [{ insumoId: id, q: "2", custo: 1 }, { insumoId: "", q: "", custo: 0 }]; estMovLinhas();
      out[t] = [...document.querySelectorAll(".em-row")].map(medir); closeModal(); }
    return out;
  }, alvo.id);
  for (const [k, v] of Object.entries(alin)) checa(v.length && v.every((m) => m.ok), `${L} ${k}: produto e quantidade desalinhados ${JSON.stringify(v)}`);
  if (largura === 1280) { await pag.evaluate((id) => { estTransfDraft = { data: hojeISO(), de: EST_ARM_PRINCIPAL, obs: "", fin: true, itens: [{ insumoId: id, q: "2" }, { insumoId: "", q: "" }] }; estTransfDraft.para = (estArmazens().find((a) => a.id !== EST_ARM_PRINCIPAL) || {}).id; estTransfModal(); }, alvo.id);
    await pag.screenshot({ path: resolve(dirname(fileURLToPath(import.meta.url)), "prints", "produto-alinhado.png") }); await pag.evaluate(() => closeModal()); }

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("produto-digitando: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("produto-digitando: ok");
