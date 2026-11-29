// Campo "Produto" das janelas de Movimentação (entrada/saída) e Transferência:
// - digitar letra por letra NÃO escolhe produto nem pula o cursor para a quantidade (antes a 1ª letra já puxava um produto);
// - nome completo (ou escolhido na lista) reconhece o produto e leva o cursor à quantidade;
// - começo de nome que só um produto tem é reconhecido ao sair do campo, e o foco fica onde a pessoa clicou;
// - a quantidade digitada fica no campo.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node produto-digitando.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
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
function checa(cond, msg) { if (!cond) falhas.push(msg); return cond; }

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
  await pag.goto(BASE + "/", { waitUntil: "load" });
  await pag.waitForTimeout(900);
  // um produto de nome único (nenhum outro começa com ele) e um começo de nome que só ele tem
  const alvo = await pag.evaluate(() => {
    const L = Object.values(DB.insumos).filter(estEstocavel).filter((i) => i.tipo !== "preparado");
    const nn = (s) => lmNorm(s);
    for (const i of L) {
      const n = nn(i.nome);
      if (L.filter((o) => nn(o.nome).startsWith(n)).length !== 1) continue;
      for (let k = 2; k < n.length; k++) { const pre = i.nome.slice(0, k); if (L.filter((o) => nn(o.nome).startsWith(nn(pre))).length === 1 && L.filter((o) => nn(o.nome).startsWith(nn(i.nome.slice(0, 1)))).length > 1) return { nome: i.nome, id: i.id, pre }; }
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
    await pag.evaluate(() => closeModal());
  }
  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("produto-digitando: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("produto-digitando: ok");
