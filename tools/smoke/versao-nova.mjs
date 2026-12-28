// Atualização do Flow (#582): recarregar sozinho e atualização obrigatória.
// - sozinho: só com nuvem ligada, tudo salvo, nada em andamento e 5 min sem uso;
// - janela aberta, campo preenchido, contagem com valor e gravação pendente seguram; pesquisa digitada não segura;
// - nenhuma tela do menu parece "ocupada" só por estar aberta (senão a aba nunca se atualiza);
// - obrigatória: com janela aberta só avisa; ao fechar, cobre a tela; Esc e clique fora não saem; o botão recarrega;
// - se já recarregou por esta versão e o código continua antigo, não bloqueia nem insiste.
//   python3 ../preview_build.py && node versao-nova.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site"), PRINTS = join(AQUI, "prints");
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
const checa = (c, m) => { if (!c) falhas.push(m); return c; };
await mkdir(PRINTS, { recursive: true });
const nav = await chromium.launch();

for (const largura of [1280, 390]) {
  const L = `${largura}px`, cel = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 }, hasTouch: cel });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  const abrir = async (q = "") => { await pag.goto(BASE + "/" + q, { waitUntil: "load" });   // demo: mock (restaurante fictício, padrão do preview)
    await pag.waitForFunction(() => document.querySelector("#view")?.children.length > 0); await pag.waitForTimeout(900); };
  await abrir();

  // simula a nuvem ligada e a recarga; decide na hora, sem esperar o relógio
  const armar = () => pag.evaluate(() => { window.__rec = 0; window.__rede = true; Object.defineProperty(navigator, "onLine", { configurable: true, get: () => window.__rede }); verRecarregar = () => { window.__rec++; }; });   // a rede de quem roda o teste não conta
  const girar = (nivel, o = {}) => pag.evaluate(([nivel, o]) => {
    const c = CLOUD, s = SAVE_STATE; window.__rec = 0; verDesbloquear(); sessionStorage.removeItem("flow_ver_tent");
    VER_PEND = { nivel, alvo: "t", desde: Date.now() - (o.espera || 0) }; VER_USO = Date.now() - (o.parado ?? 6) * 60e3;
    window.__rede = o.rede !== false; CLOUD = o.nuvem !== false; SAVE_STATE = o.estado || "saved";
    try { verGirar(); } finally { CLOUD = c; SAVE_STATE = s; VER_PEND = null; }
    const b = !!document.getElementById("verBloqueio"); verDesbloquear(); return { rec: window.__rec, bloq: b };
  }, [nivel, o]);
  await armar();
  await pag.evaluate(() => { closeModal(); document.activeElement?.blur(); });

  /* 1) sozinho */
  for (const n of ["comum", "maior"]) checa((await girar(n)).rec === 1, `${L}: ${n} parada 6 min devia recarregar`);
  checa((await girar("maior", { parado: 2 })).rec === 0, `${L}: recarregou com 2 min de uso`);
  for (const e of ["pending", "saving", "error", "conflict"]) checa((await girar("maior", { estado: e })).rec === 0, `${L}: recarregou com gravação "${e}"`);
  checa((await girar("maior", { nuvem: false })).rec === 0, `${L}: recarregou sem nuvem`);

  checa((await girar("maior", { rede: false })).rec === 0, `${L}: recarregou sem internet`);

  /* 2) o que segura */
  await pag.evaluate(() => modal('<div class="modal-head"><h3>Teste</h3></div><div class="modal-body">corpo</div>'));
  checa((await girar("maior")).rec === 0, `${L}: recarregou com janela aberta`);
  checa(!(await girar("maior", { parado: 0, espera: 60 * 60e3 })).bloq, `${L}: bloqueou por cima de uma janela aberta`);
  await pag.evaluate(() => closeModal());
  await pag.evaluate(() => { const i = document.createElement("input"); i.id = "campoTeste"; document.getElementById("view").append(i); i.value = "12"; });
  checa((await girar("maior")).rec === 0, `${L}: recarregou com campo preenchido`);
  checa(!(await girar("maior", { parado: 0 })).bloq, `${L}: obrigatória não esperou o campo preenchido`);
  checa((await girar("maior", { parado: 0, espera: 16 * 60e3 })).bloq, `${L}: obrigatória devia cobrir depois de 15 min`);
  await pag.evaluate(() => { document.getElementById("campoTeste").placeholder = "Buscar produto"; });
  checa((await girar("maior")).rec === 1, `${L}: pesquisa digitada não devia segurar`);
  await pag.evaluate(() => document.getElementById("campoTeste").remove());
  await pag.evaluate(() => { const id = Object.keys(DB.insumos)[0]; window.__cont = estContDraft; estContDraft = { vals: { [id]: "3" } }; });
  checa((await girar("maior")).rec === 0, `${L}: recarregou com contagem em andamento`);
  await pag.evaluate(() => { estContDraft = window.__cont; });

  /* 3) telas do menu abertas e paradas não parecem ocupadas */
  const presas = await pag.evaluate(async () => {
    const r = [];
    for (const k of Object.keys(ROUTES)) { try { go(k); } catch { continue; } await new Promise((ok) => setTimeout(ok, 120)); if (verOcupado()) r.push(k + (verJanela() ? " (janela)" : telaEmAndamento() ? " (andamento)" : verCampoMexido() ? " (campo)" : " (rascunho)")); closeModal(); document.activeElement?.blur(); }
    return r;
  });
  checa(presas.length === 0, `${L}: telas que seguram a atualização só por estarem abertas: ${presas.join(", ")}`);

  /* 4) obrigatória de ponta a ponta, pelo endereço do preview */
  await abrir("?versao=obrigatoria");
  await pag.waitForSelector("#verBloqueio", { timeout: 8000 }).catch(() => {});
  checa(await pag.locator("#verBloqueio").count() === 1, `${L}: ?versao=obrigatoria não cobriu a tela`);
  await pag.screenshot({ path: join(PRINTS, `versao-obrigatoria-${largura}.png`) });
  await pag.keyboard.press("Escape"); await pag.waitForTimeout(500); await pag.mouse.click(5, 5); await pag.waitForTimeout(200);
  checa(await pag.locator("#verBloqueio").count() === 1, `${L}: Esc ou clique fora tirou a atualização obrigatória`);
  checa(await pag.evaluate(() => { document.querySelector("#nav a")?.focus(); return !!document.activeElement.closest("#verBloqueio") || document.activeElement === document.body; }), `${L}: o teclado alcança a tela por trás`);
  const alvo = await pag.locator("#verBloqueio button").boundingBox();
  checa(alvo && alvo.height >= (cel ? 44 : 30) && alvo.x >= 0 && alvo.x + alvo.width <= largura, `${L}: botão pequeno ou fora da tela (${JSON.stringify(alvo)})`);
  checa(await pag.evaluate(() => { const b = document.querySelector("#verBloqueio button"), r = b.getBoundingClientRect(); return [r.top + 3, r.bottom - 3].every((y) => document.elementFromPoint(r.left + r.width / 2, y) === b); }), `${L}: algo cobre o botão de atualizar`);
  await Promise.all([pag.waitForEvent("load"), pag.locator("#verBloqueio button").click()]);
  await pag.waitForTimeout(1200);
  checa(/[?&]v=\d+/.test(pag.url()) && !/versao=/.test(pag.url()), `${L}: "Atualizar agora" não recarregou (${pag.url()})`);

  /* 5) recarregou e o código continua antigo: aviso comum, sem laço */
  await pag.evaluate(() => verPendente("maior", "preview"));
  await pag.waitForTimeout(3500);
  checa(await pag.locator("#verBloqueio").count() === 0 && await pag.locator("#verAviso").count() === 1, `${L}: depois de tentar, devia voltar ao aviso comum`);

  /* 6) com janela aberta só avisa; fechou, cobre a tela sozinho */
  await abrir();
  await pag.evaluate(() => { sessionStorage.removeItem("flow_ver_tent"); modal('<div class="modal-head"><h3>Teste</h3></div><div class="modal-body">corpo</div>'); verPendente("maior", "t2"); });
  await pag.waitForTimeout(3500);
  checa(await pag.locator("#verBloqueio").count() === 0 && await pag.locator("#verAviso").count() === 1, `${L}: com janela aberta devia só avisar`);
  await pag.evaluate(() => { closeModal(); document.activeElement?.blur(); });
  await pag.waitForSelector("#verBloqueio", { timeout: 8000 }).catch(() => {});
  checa(await pag.locator("#verBloqueio").count() === 1 && await pag.locator("#verAviso:not(.av-sai)").count() === 0, `${L}: ao fechar a janela devia cobrir a tela`);
  checa((await girar("comum", { parado: 0 })).bloq === false, `${L}: versão comum nunca cobre a tela`);
  checa(erros.length === 0, `${L}: erros de JS: ${erros.join(" | ")}`);
  await ctx.close();
}
await nav.close(); srv.close();
if (falhas.length) { console.log("FALHOU versao-nova:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK versao-nova");
