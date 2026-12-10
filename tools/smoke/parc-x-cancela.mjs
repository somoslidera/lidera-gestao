// X do Parcelamento desiste: volta para a nota sem conferir a soma e devolve as parcelas como estavam ao abrir.
// O Concluir continua conferindo. Rotas: nota inteira e por item, pelo X e pelo Esc. Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node parc-x-cancela.mjs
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
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [], dialogos = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => { dialogos.push(d.message()); d.dismiss(); });
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  const nome = (s) => `${largura} ${s}`;
  // nota nova com 2 itens (100 + 60); o item 1 já vem com 2 parcelas definidas
  const prep = () => pag.evaluate(() => {
    go("financeiro"); lancarModal();
    const g = Object.keys(DB.categorias).find((x) => x !== "CMV" && grupoTipo(x) !== "receita");
    const mk = (desc, v) => Object.assign(lmBlank(), { data: "2026-12-02", grupo: g, desc, nf: "T-X1", fornecedor: "Fornecedor teste", qtd: 1, vun: v, vunStr: String(v) });
    lancDraft = [mk("Item A", 100), mk("Item B", 60)];
    lancDraft[0].parcelasLista = [{ data: "2027-01-02", valor: 50 }, { data: "2027-02-02", valor: 50 }]; lancDraft[0].parcelas = 2;
    lancarModal(true);
  });
  const toasts = () => pag.evaluate(() => [...document.querySelectorAll("#toastRoot .toast")].map((t) => t.textContent).join(" | "));
  const limpaToasts = () => pag.evaluate(() => { document.getElementById("toastRoot").innerHTML = ""; });
  const estado = () => pag.evaluate(() => ({
    naNota: !!document.querySelector("#modalRoot #lm_rows"),
    noParc: !!document.querySelector("#modalRoot #pc_n"),
    a: JSON.stringify(lancDraft[0].parcelasLista.map((p) => [p.data, p.valor])), aN: lancDraft[0].parcelas,
    b: lancDraft[1].parcelasLista.length, nota: lmNotaRow,
  }));
  const fechar = async (como) => {
    if (como === "esc") await pag.keyboard.press("Escape");
    else await pag.locator("#modalRoot .modal-head .x").first().click();
    await pag.waitForTimeout(300);
  };

  for (const como of ["x", "esc"]) {
    // 1) nota inteira: gera 4x, estraga a soma e desiste
    await prep(); await limpaToasts();
    await pag.evaluate(() => { lmNotaParcelar(); lmParcGerar(-1, 4, "M"); lmNotaRow.parcelasLista[0].valor += 156.91; lmParcRender(-1); });
    await fechar(como);
    let e = await estado(); let t = await toasts();
    checa(e.naNota && !e.noParc, nome(`nota inteira/${como}: nao voltou para a nota`));
    checa(!/não bate|precisa de uma data/.test(t), nome(`nota inteira/${como}: conferiu a soma ao desistir (${t})`));
    checa(e.a === '[["2027-01-02",50],["2027-02-02",50]]' && e.b === 0, nome(`nota inteira/${como}: mudou as parcelas dos itens ${e.a} ${e.b}`));
    checa(e.nota === null, nome(`nota inteira/${como}: linha virtual da nota ficou presa`));

    // 2) por item: troca as parcelas do item A, apaga uma data e desiste
    await prep(); await limpaToasts();
    await pag.evaluate(() => { lmParcelasModal(0); lmParcGerar(0, 3, "M"); lancDraft[0].parcelasLista[1].data = ""; lancDraft[0].parcelasLista[0].valor = 1; lmParcRender(0); });
    await fechar(como);
    e = await estado(); t = await toasts();
    checa(e.naNota && !e.noParc, nome(`item/${como}: nao voltou para a nota`));
    checa(!/não bate|precisa de uma data/.test(t), nome(`item/${como}: conferiu ao desistir (${t})`));
    checa(e.a === '[["2027-01-02",50],["2027-02-02",50]]' && e.aN === 2, nome(`item/${como}: nao devolveu as parcelas de antes ${e.a} (${e.aN}x)`));
  }

  // 3) o Concluir continua conferindo e nao fecha com a soma errada
  await prep(); await limpaToasts();
  await pag.evaluate(() => { lmNotaParcelar(); lmParcGerar(-1, 4, "M"); lmNotaRow.parcelasLista[0].valor += 10; lmParcRender(-1); });
  await pag.locator("#modalRoot .modal-foot .btn-primary").last().click();
  await pag.waitForTimeout(300);
  let e = await estado(); let t = await toasts();
  checa(e.noParc && /não bate/.test(t), nome(`concluir: deixou passar soma errada (${t})`));

  // 4) Concluir com a soma certa aplica e volta para a nota; o X depois disso nao desfaz o que foi concluido
  await pag.evaluate(() => { lmNotaRow.parcelasLista[0].valor -= 10; lmParcRender(-1); });
  await pag.locator("#modalRoot .modal-foot .btn-primary").last().click();
  await pag.waitForTimeout(300);
  e = await estado();
  checa(e.naNota && JSON.parse(e.a).length === 4 && e.b === 4, nome(`concluir: nao aplicou as 4 parcelas aos itens ${e.a} ${e.b}`));
  await pag.evaluate(() => lmParcelasModal(0));
  await fechar("x");
  e = await estado();
  checa(JSON.parse(e.a).length === 4, nome(`X depois do concluir desfez o parcelamento ${e.a}`));
  if (largura === 390) {
    await pag.evaluate(() => { lmNotaParcelar(); });
    await pag.waitForTimeout(300);
    await pag.screenshot({ path: join(PRINTS, "parc-x-cancela-390.png") });
  }

  checa(erros.length === 0, `${largura}: erro JS: ${erros.join(" | ")}`);
  checa(dialogos.length === 0, `${largura}: dialogo do navegador: ${dialogos.join(" | ")}`);
  checa(banco.length === 0, `${largura}: chamou o banco: ${banco[0]}`);
  await ctx.close();
}

for (const w of [1280, 390]) await rodar(w);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: X e Esc do Parcelamento desistem sem conferir; Concluir confere (1280 e 390)");
