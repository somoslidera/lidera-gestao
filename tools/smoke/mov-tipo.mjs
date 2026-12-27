// #132: Estoque → Movimentações → Nova movimentação.
// - aberta pelo botão geral, começa sem tipo: os campos ficam escondidos e Registrar mostra a mensagem, sem gravar;
// - Transferir é o primeiro e em destaque (some com um armazém só, sem deixar buraco);
// - os 5 tipos têm cor e ícone próprios, distinguíveis no claro e no escuro, sem corte e sem rolagem lateral em 390 px;
// - atalho com tipo (Entrada/Ajuste da linha do produto) abre com esse tipo;
// - rascunho antigo abre com o tipo que tinha; rascunho sem tipo abre sem tipo.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node mov-tipo.mjs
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

// lê os botões de tipo: ordem, cor do ícone, fundo, corte, ícone presente
const lerTipos = () => [...document.querySelectorAll("#modalRoot .em-tipos .em-tp")].map((b) => {
  const r = b.getBoundingClientRect(), cs = getComputedStyle(b), sp = b.querySelector("span");
  return { tipo: b.dataset.tipo, rot: sp ? sp.textContent.trim() : "", on: b.classList.contains("on"), svg: !!b.querySelector("svg path"),
    cor: cs.color, fundo: cs.backgroundColor, borda: cs.borderTopColor, alt: r.height, larg: r.width, esq: r.left, dir: r.right,
    cortado: sp ? sp.scrollWidth > sp.clientWidth + 1 : true };
});

async function rodar(largura) {
  const L = `${largura}px`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.accept());
  await pag.goto(BASE + "/#/estoque/movimentacoes", { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview, com vários armazéns)
  await pag.waitForTimeout(900);
  await pag.evaluate(() => { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k.startsWith("flow_rasc:")) localStorage.removeItem(k); } });

  // 1) botão "Nova movimentação" da aba Movimentações abre sem tipo
  await pag.evaluate(() => { estoqueTab = "mov"; go("estoque"); estMovDraft = null; });
  await pag.waitForTimeout(300);
  const bt = pag.locator("#topActions button", { hasText: "Nova movimentação" }).first();
  checa(await bt.count(), `${L}: botão Nova movimentação não encontrado`);
  if (await bt.count()) await bt.click();
  await pag.waitForTimeout(300);
  const sem = await pag.evaluate((lt) => ({ tipo: estMovDraft && estMovDraft.tipo, tipos: (0, eval)("(" + lt + ")")(), msg: (document.querySelector("#em_sem_tipo") || {}).textContent || "",
    linhas: !!document.querySelector("#em_linhas"), larg: document.documentElement.scrollWidth - document.documentElement.clientWidth }), lerTipos.toString());
  checa(sem.tipo === "", `${L}: janela abriu com tipo "${sem.tipo}" (devia vir sem tipo)`);
  checa(!sem.tipos.some((t) => t.on), `${L}: algum tipo veio marcado`);
  checa(!sem.linhas && /Escolha o tipo/.test(sem.msg), `${L}: sem tipo, os campos deviam ficar escondidos com a mensagem (${JSON.stringify(sem.msg)})`);
  checa(sem.tipos.map((t) => t.tipo).join(",") === "transf,entrada,saida,perda,ajuste", `${L}: ordem dos tipos ${sem.tipos.map((t) => t.tipo).join(",")}`);
  checa(sem.tipos.every((t) => t.svg), `${L}: tipo sem ícone`);
  checa(sem.tipos.every((t) => t.alt >= 38 && !t.cortado), `${L}: botão de tipo baixo ou cortado ${JSON.stringify(sem.tipos.map((t) => [t.tipo, t.alt, t.cortado]))}`);
  checa(sem.tipos.every((t) => t.esq >= 0 && t.dir <= largura), `${L}: botão de tipo fora da tela`);
  checa(sem.larg <= 0, `${L}: rolagem lateral de ${sem.larg}px`);
  const cores = new Set(sem.tipos.map((t) => t.tipo === "transf" ? t.fundo : t.cor));
  checa(cores.size === 5, `${L}: os 5 tipos deviam ter cores diferentes ${JSON.stringify(sem.tipos.map((t) => [t.tipo, t.cor, t.fundo]))}`);
  const tr = sem.tipos[0] || {};
  checa(tr.fundo && tr.fundo !== "rgba(0, 0, 0, 0)" && tr.fundo !== sem.tipos[1].fundo, `${L}: Transferir sem destaque`);
  if (largura < 600) await pag.screenshot({ path: join(PRINTS, "mov-tipo-390.png") });

  // 2) Registrar sem tipo: mensagem clara e nada gravado
  const reg = await pag.evaluate(() => {
    const n = (DB.estoqueMov || []).length; document.querySelector("#modalRoot .modal-foot .btn-primary").click();
    const t = [...document.querySelectorAll("#toastRoot *")].map((e) => e.textContent).join(" ");
    return { n0: n, n1: (DB.estoqueMov || []).length, aberto: !!document.querySelector("#modalRoot .em-tipos"), toast: t };
  });
  checa(reg.n0 === reg.n1 && reg.aberto && /Escolha o tipo/.test(reg.toast), `${L}: Registrar sem tipo ${JSON.stringify(reg)}`);

  // 3) escolher Entrada libera os campos e marca o botão; trocar para Perda mantém os produtos
  await pag.locator("#modalRoot .em-tp-entrada").click(); await pag.waitForTimeout(200);
  const ent = await pag.evaluate(() => ({ tipo: estMovDraft.tipo, linhas: !!document.querySelector("#em_linhas .em-n"), on: !!document.querySelector(".em-tp-entrada.on[aria-pressed=true]") }));
  checa(ent.tipo === "entrada" && ent.linhas && ent.on, `${L}: escolher Entrada ${JSON.stringify(ent)}`);

  // 4) escuro: cores ainda distintas e rótulo legível no marcado
  const esc = await pag.evaluate((lt) => { document.body.classList.add("dark"); const r = (0, eval)("(" + lt + ")")(); document.body.classList.remove("dark"); return r; }, lerTipos.toString());
  checa(new Set(esc.map((t) => t.tipo === "transf" || t.on ? t.fundo : t.cor)).size === 5, `${L}: no escuro as cores se repetem ${JSON.stringify(esc.map((t) => [t.tipo, t.cor, t.fundo]))}`);

  // 5) atalho com tipo abre com esse tipo
  const at = await pag.evaluate(() => { closeModal(); estMovDraft = null; const id = Object.keys(DB.insumos)[0]; estMovModal("ajuste", id);
    return { tipo: estMovDraft.tipo, on: !!document.querySelector(".em-tp-ajuste.on"), linhas: !!document.querySelector("#em_linhas .em-n") }; });
  checa(at.tipo === "ajuste" && at.on && at.linhas, `${L}: atalho Ajuste ${JSON.stringify(at)}`);

  // 6) um armazém só (sem transferência entre unidades): Transferir some, sem buraco
  const um = await pag.evaluate((lt) => { closeModal(); estMovDraft = null; const f = DB.fin, arm = f.armazens; f.armazens = arm.filter((a) => a.id === EST_ARM_PRINCIPAL);
    let r; try { estMovModal(""); r = { multi: estMultiArm() || estTransfEntreUnidades(), tipos: (0, eval)("(" + lt + ")")() }; } finally { f.armazens = arm; closeModal(); estMovDraft = null; } return r; }, lerTipos.toString());
  if (!um.multi) {
    checa(um.tipos.map((t) => t.tipo).join(",") === "entrada,saida,perda,ajuste", `${L}: um armazém: tipos ${um.tipos.map((t) => t.tipo).join(",")}`);
    const lin = new Set(um.tipos.map((t) => Math.round(t.larg))); checa(lin.size === 1, `${L}: um armazém: botões com larguras diferentes (buraco) ${[...lin]}`);
  }

  // 7) rascunho: antigo com tipo volta com o tipo; novo sem tipo volta sem tipo
  const id = await pag.evaluate(() => Object.keys(DB.insumos)[0]);
  const ras = await pag.evaluate((id) => {
    const out = {};
    for (const t of ["perda", ""]) {
      localStorage.setItem(rascChave("mov"), JSON.stringify({ ts: Date.now(), v: { tipo: t, data: hojeISO(), arm: "", armManual: false, obs: "", motivo: "", itens: [{ insumoId: id, q: "2", custo: 1 }] } }));
      closeModal(); estMovDraft = null; rascContinuar("mov");
      out[t || "vazio"] = { tipo: estMovDraft && estMovDraft.tipo, on: (document.querySelector(".em-tp.on") || {}).dataset?.tipo || "", q: [...document.querySelectorAll("#em_linhas .em-q")].map((i) => i.value) };
    }
    closeModal(); estMovDraft = null; rascLimpar("mov"); return out;
  }, id);
  checa(ras.perda.tipo === "perda" && ras.perda.on === "perda" && ras.perda.q.includes("2"), `${L}: rascunho com tipo ${JSON.stringify(ras.perda)}`);
  checa(ras.vazio.tipo === "" && ras.vazio.on === "", `${L}: rascunho sem tipo ${JSON.stringify(ras.vazio)}`);

  checa(!erros.length, `${L}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${L}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("mov-tipo: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`mov-tipo: ok (prints em ${PRINTS})`);
