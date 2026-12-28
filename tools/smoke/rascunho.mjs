// Teste do rascunho no aparelho e da tela estável:
// - nota, movimentação e contagem física guardam o que foi digitado (localStorage, por restaurante e usuário);
// - a página recarrega (como o celular faz ao trocar de app) e aparece o aviso "não terminado";
// - ao abrir a tela, a barra "Continuar / Descartar"; Continuar devolve os dados; Descartar apaga;
// - rascunho com mais de 7 dias é descartado;
// - quando outra pessoa salva (telaDepoisDaNuvem): com trabalho em andamento a tela NÃO é redesenhada e aparece
//   "Há novidades de outra pessoa"; sem nada em andamento redesenha mantendo a rolagem.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node rascunho.mjs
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
function checa(cond, msg) { if (!cond) falhas.push(msg); return cond; }

async function rodar(largura) {
  const L = `${largura}px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.accept());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
  await pag.waitForTimeout(900);
  await pag.evaluate(() => { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k.startsWith("flow_rasc:")) localStorage.removeItem(k); } });

  // 1) digitar em três telas e deixar o rascunho ser gravado
  const cid = await pag.evaluate(() => {
    go("financeiro"); lancarModal();
    Object.assign(lancDraft[0], { desc: "ITEM DE TESTE", vunStr: "12,50", vun: 12.5, fornecedor: "Distribuidora Exemplo", nf: "777" });
    rascTick(); closeModal();
    go("estoque"); estMovModal("saida");
    estMovDraft.itens = [{ insumoId: Object.keys(DB.insumos)[0], q: "3", custo: 1 }]; closeModal(); rascTick();
    estoqueTab = "contar"; go("estoque"); estContDraft = null; estContagemNova(); if (!estContDraft.arm) { estContDraft.arm = EST_ARM_PRINCIPAL; estContagemNova(); }
    const id = estoqueItens()[0].ins.id; estContSet(id, "5"); rascTick(); closeModal();
    return id;
  });
  const chaves = await pag.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("flow_rasc:")).map((k) => k.split(":").pop()).sort());
  checa(JSON.stringify(chaves) === JSON.stringify(["cont", "mov", "nota"]), `${L}: rascunhos gravados ${JSON.stringify(chaves)}`);

  // 2) tela estável: com trabalho em andamento não redesenha e avisa
  const est = await pag.evaluate(() => {
    estoqueTab = "contagem"; go("estoque");
    const mk = document.createElement("i"); mk.id = "marca1"; document.getElementById("view").appendChild(mk);
    estContDraft = estContDraft || { vals: {} }; estoqueTab = "contar";
    const inp = document.createElement("input"); document.getElementById("view").appendChild(inp); inp.focus();
    telaDepoisDaNuvem();
    const r = [!!document.getElementById("marca1"), !!document.getElementById("novAtualizar")];
    inp.remove(); const a = document.getElementById("novAtualizar"); if (a) a.remove(); estoqueTab = "contagem";
    return r;
  });
  checa(est[0] && est[1], `${L}: com campo em uso a tela foi redesenhada ou não avisou ${JSON.stringify(est)}`);

  // 3) recarregar (como o celular) e ver o aviso
  await pag.reload({ waitUntil: "load" });
  await pag.waitForTimeout(2600);
  const aviso = await pag.evaluate(() => { const a = document.getElementById("rascAviso"); return a ? a.innerText.replace(/\s+/g, " ") : ""; });
  checa(/não terminad/.test(aviso), `${L}: sem aviso ao recarregar (${aviso})`);
  checa(await pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${L}: rolagem lateral com o aviso`);
  await pag.screenshot({ path: join(PRINTS, `rascunho-aviso-${largura}.png`) });

  // 4) nota: barra ao abrir e Continuar
  const nota = await pag.evaluate(() => {
    go("financeiro"); lancarModal();
    const bar = document.querySelector("#modalRoot #rascBar_nota");
    const txt = bar ? bar.innerText.replace(/\s+/g, " ") : "";
    rascContinuar("nota");
    return { txt, desc: lancDraft[0].desc, forn: lancDraft[0].fornecedor, naTela: [...document.querySelectorAll("#modalRoot input")].some((i) => i.value === "ITEM DE TESTE") };
  });
  checa(/não terminado/.test(nota.txt) && /777/.test(nota.txt), `${L}: barra da nota ${nota.txt}`);
  checa(nota.desc === "ITEM DE TESTE" && nota.forn === "Distribuidora Exemplo" && nota.naTela, `${L}: Continuar não devolveu a nota ${JSON.stringify(nota)}`);
  await pag.screenshot({ path: join(PRINTS, `rascunho-nota-${largura}.png`) });

  // 5) movimentação: Continuar e Descartar
  const mov = await pag.evaluate(() => {
    closeModal(); go("estoque"); estMovDraft = null; estMovModal("saida");
    const tinha = !!document.querySelector("#modalRoot #rascBar_mov");
    rascContinuar("mov");
    const q = [...document.querySelectorAll("#em_linhas .em-q")].map((i) => i.value);
    closeModal(); estMovDraft = null; estMovModal("saida");
    const b = document.querySelector("#rascBar_mov .btn-ghost"); if (b) b.click();
    return { tinha, q, apagou: !Object.keys(localStorage).some((k) => k.endsWith(":mov")) };
  });
  checa(mov.tinha && mov.q.includes("3") && mov.apagou, `${L}: movimentação ${JSON.stringify(mov)}`);

  // 6) contagem: Continuar devolve o contado
  const cont = await pag.evaluate((id) => {
    closeModal(); estContDraft = null; estoqueTab = "contar"; go("estoque"); estContagemNova();
    const tinha = !!document.querySelector("#modalRoot #rascBar_cont");
    rascContinuar("cont");
    return { tinha, v: estContDraft && estContDraft.vals[id] };
  }, cid);
  checa(cont.tinha && String(cont.v) === "5", `${L}: contagem ${JSON.stringify(cont)}`);

  // 7) sem nada em andamento: redesenha e mantém a rolagem
  const rol = await pag.evaluate(() => {
    closeModal(); estContDraft = null; rascLimpar("cont"); estoqueTab = "contagem"; go("estoque");
    document.activeElement && document.activeElement.blur();
    const c = document.querySelector(".content");
    const alvo = () => (c && c.scrollHeight > c.clientHeight + 5 && getComputedStyle(c).overflowY !== "visible") ? document.querySelector(".content") : document.scrollingElement;
    alvo().scrollTop = 250; const antes = alvo().scrollTop;
    const mk = document.createElement("i"); mk.id = "marca2"; document.getElementById("view").appendChild(mk);
    telaDepoisDaNuvem();
    return { antes, depois: alvo().scrollTop, redesenhou: !document.getElementById("marca2") };
  });
  checa(rol.redesenhou && rol.antes > 0 && rol.depois === rol.antes, `${L}: redesenho sem manter a rolagem ${JSON.stringify(rol)}`);

  // 8) rascunho vencido
  const venc = await pag.evaluate(() => { localStorage.setItem(rascChave("venda"), JSON.stringify({ ts: Date.now() - 8 * 864e5, v: { data: "", itens: { x: "2" } } })); return rascLer("venda") === null && !localStorage.getItem(rascChave("venda")); });
  checa(venc, `${L}: rascunho de 8 dias não foi descartado`);

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${L}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("rascunho: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`rascunho: ok (prints em ${PRINTS})`);
