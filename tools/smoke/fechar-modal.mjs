// Teste do erro "Cannot read properties of null (reading 'tipo')" (#96):
// com o campo Produto focado e editado, Esc ou ✕ zeram o rascunho (estMovDraft=null) e o
// closeModal() remove o campo. O Chrome dispara o onchange do campo removido, que lia
// estMovDraft.tipo já nulo. O mesmo vale para a transferência (estTransfDraft).
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node fechar-modal.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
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
function checa(cond, msg) { if (!cond) falhas.push(msg); return cond; }

async function rodar(largura) {
  const L = `${largura}px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.accept());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(900);

  // cenário: [abrir modal, como fechar]
  const casos = [
    ["movimentação + Esc", "() => { go('estoque'); estMovModal('saida'); }", "#em_linhas .em-n", "Escape"],
    ["movimentação + ✕", "() => { go('estoque'); estMovModal('entrada'); }", "#em_linhas .em-n", "x"],
    ["movimentação + Cancelar", "() => { go('estoque'); estMovModal('saida'); }", "#em_linhas .em-n", "cancelar"],
    ["transferência + Cancelar", "() => { go('estoque'); if (estMultiArm()) estTransfModal(); }", "#tr_linhas input", "cancelar"],
  ];
  for (const [nome, abrir, campo, como] of casos) {
    erros.length = 0;
    await pag.evaluate(`(${abrir})()`);
    const tem = await pag.locator(campo).count();
    if (!tem) continue; // transferência só existe com mais de um armazém
    const inp = pag.locator(campo).first();
    await inp.click();
    await inp.pressSequentially("abc", { delay: 20 });
    if (como === "Escape") await pag.keyboard.press("Escape");
    else if (como === "x") await pag.evaluate(() => document.querySelector("#modalRoot .modal-head .x").click());
    else await pag.evaluate(() => [...document.querySelectorAll("#modalRoot .modal-foot button")].find((b) => /Cancelar/.test(b.textContent)).click());
    await pag.waitForTimeout(300);
    checa(!(await pag.locator("#modalRoot .modal").count()), `${L} ${nome}: modal não fechou`);
    checa(!erros.length, `${L} ${nome}: erro na página ${JSON.stringify(erros)}`);
    await pag.evaluate(() => { estMovDraft = null; estTransfDraft = null; closeModal(); });
  }
  await ctx.close();
}

try { await rodar(1280); await rodar(390); }
finally { await nav.close(); srv.close(); }
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK fechar-modal (1280 e 390 px)");
