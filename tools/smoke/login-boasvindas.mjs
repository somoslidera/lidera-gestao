// Teste do login em 2 colunas e das boas-vindas em 3 passos (#61). Roda contra o _site/ (sem banco).
// Login: no computador (1280 px) a arte (LOGIN_ARTE) fica à esquerda e o formulário à direita, lado a lado e sem rolagem
// lateral, com a foto do LOGIN_ARTE (arquivo em assets/, ~1400 e ~900 px) e o véu da marca por cima; em 390 px só o formulário, numa coluna, sem rolagem lateral e com o botão Entrar de pelo menos 44 px. No código,
// o fluxo de autenticação (entrar, criar conta, esqueci, nova senha, boot com o link #access_token) é igual ao da main e
// a arte tem um único ponto de troca. Boas-vindas, só em conta nova (contaNova: sem lançamentos, fichas nem movimentos de
// estoque): conta antiga (demo) com ?boasvindas=1 não vê e nada é gravado, nem para um membro da Equipe; conta nova
// (?contanova=1: conta recém-criada, a mesma regra do login) abre uma vez com Passo 1 de 3 (Produtos → Fichas e CMV → Financeiro); Próximo, Voltar e Começar andam e Começar abre a 1ª etapa;
// recarregar não abre de novo; Pular fecha e também não volta; sem o parâmetro nada abre; perfil sem acesso a uma área
// não vê o passo dela; a conta deixa de ser nova com o 1º lançamento; normData não estraga a marca. 1280 e 390 px (com toque), claro e escuro.
//
//   python3 ../preview_build.py && node login-boasvindas.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp" };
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
await mkdir(PRINTS, { recursive: true });

// --- no código: a arte tem um ponto só e a autenticação não mudou em relação à main ---
const fonte = await readFile(resolve(AQUI, "../../index.html"), "utf8");
checa((fonte.match(/const LOGIN_ARTE=\{imagem:/g) || []).length === 1, "código: LOGIN_ARTE (ponto único da arte do login) não existe ou está repetido");
checa(!/url\(['"]?[^)'"]*login[^)]*\)/i.test(fonte.replace(/const LOGIN_ARTE=.*\n/, "")), "código: imagem do login fora do LOGIN_ARTE");
let fonteMain = null;
try { fonteMain = execFileSync("git", ["show", "origin/main:index.html"], { cwd: resolve(AQUI, "../.."), maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch (e) {}
// desde o #203 a main não tem o index.html commitado: monta a versão da main a partir do src/ dela
if (!fonteMain) try {
  const raiz = resolve(AQUI, "../..");
  const tmp = mkdtempSync(join(tmpdir(), "flow-main-src-"));
  execFileSync("tar", ["-x", "-C", tmp], { input: execFileSync("git", ["-C", raiz, "archive", "origin/main", "src"], { maxBuffer: 256 << 20 }) });
  execFileSync("python3", [join(raiz, "tools/montar.py"), "--src", join(tmp, "src"), "--saida", join(tmp, "index.html"), "--mapa", join(tmp, "MAPA.md")], { stdio: "ignore" });
  fonteMain = readFileSync(join(tmp, "index.html"), "utf8");
  rmSync(tmp, { recursive: true, force: true });
} catch (e) {}
// texto da função: de "function nome(" até a próxima declaração de topo (função, comentário, const/let)
const corpo = (src, nome) => { const i = src.indexOf(`function ${nome}(`); if (i < 0) return null;
  const m = /\n(?:async function |function |\/\*|const |let |if\()/.exec(src.slice(i + 1)); return src.slice(i, m ? i + 1 + m.index : undefined); };
if (fonteMain) {
  for (const fn of ["doLogin", "doSignup", "doEsqueci", "doNovaSenha", "bootApp", "afterAuth", "logout", "hideLogin", "authErr"])
    checa(corpo(fonte, fn) !== null && corpo(fonte, fn) === corpo(fonteMain, fn), `código: ${fn}() mudou em relação à main (o fluxo de autenticação não pode mudar)`);
  for (const t of ["signInWithPassword", "signUp(", "resetPasswordForEmail", "updateUser(", "type=recovery", "PASSWORD_RECOVERY", "signInWithOAuth"])
    checa(fonte.split(t).length === fonteMain.split(t).length, `código: o número de usos de ${t} mudou`);
} else falhas.push("código: não deu para ler a versão da main (origin/main:index.html nem o src/ dela; rode git fetch)");
checa(/boasVindasAuto\(quem\)/.test(corpo(fonte, "entrarComoCliente") || fonte.slice(fonte.indexOf("async function entrarComoCliente"), fonte.indexOf("function checarBackupPendente"))),
  "código: o login de cliente não chama as boas-vindas");

const nav = await chromium.launch();

async function abrir(largura, modo, url) {
  const toque = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: toque ? 844 : 900 }, hasTouch: toque, isMobile: toque });
  await ctx.addInitScript((m) => { try { localStorage.setItem("flow_theme", m); } catch (e) {} }, modo);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + url, { waitUntil: "load" });   // demo: a de cada chamada (?demo=base ou ?contanova=1)
  await pag.waitForFunction(() => typeof go === "function" && typeof flowSim === "object" && typeof DB === "object" && DB && typeof current !== "undefined" && current);
  return { ctx, pag, erros, toque };
}
// a faixa PREVIEW (só do preview, sem clique) cobre o rodapé da folha no celular: some só no print
const semFaixa = (pag) => pag.evaluate(() => { const f = document.getElementById("flowPreviewFaixa"); if (f) f.style.display = "none"; });
const lateral = (pag) => pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const bvAberto = (pag) => pag.evaluate(() => !!document.getElementById("bvPassos"));
const bvEstado = (pag) => pag.evaluate(() => { const b = document.getElementById("bvPassos"); if (!b) return null;
  return { passo: +b.dataset.passo, etapa: b.dataset.etapa, n: b.querySelector(".bv-n").textContent, dots: b.querySelectorAll(".bv-dot").length,
    tit: b.querySelector(".bv-tit").textContent, prim: (document.querySelector('.bv-foot .btn-primary') || {}).dataset?.bv,
    voltar: !!document.querySelector('[data-bv="voltar"]'),
    botoes: [...document.querySelectorAll(".bv-foot .btn, .bv-ir")].map((x) => Math.round(x.getBoundingClientRect().height)) }; });

async function rodar(largura, modo) {
  const rot = `${largura} ${modo}`;
  // ---------- login ----------
  {
    const { ctx, pag, erros, toque } = await abrir(largura, modo, "/?demo=base");
    checa(!(await bvAberto(pag)), `${rot}: sem ?boasvindas=1 as boas-vindas abriram sozinhas no preview`);
    await pag.evaluate(() => flowSim.login());
    await pag.waitForSelector("#auth_email", { state: "visible" });
    const m = await pag.evaluate(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect();
      return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height, vis: getComputedStyle(e).display !== "none" && b.width > 0 }; };
      return { arte: r("#authScreen .auth-arte"), lado: r("#authScreen .auth-lado"), card: r("#authScreen .auth-card"), btn: r("#authScreen .auth-card .btn-primary"),
        frase: (document.querySelector(".auth-arte-frase") || {}).textContent, esperado: LOGIN_ARTE.frase, vw: innerWidth }; });
    if (!toque) {
      checa(m.arte && m.arte.vis && m.arte.w >= 400, `${rot} login: a coluna da arte não aparece no computador`);
      checa(m.arte && m.lado && m.arte.r <= m.lado.l + 1 && Math.abs(m.arte.t - m.lado.t) < 2, `${rot} login: arte e formulário não estão lado a lado`);
      checa(m.card && m.lado && m.card.l >= m.lado.l && m.card.r <= m.lado.r + 0.5, `${rot} login: o formulário não fica na coluna da direita`);
      checa(m.frase === m.esperado, `${rot} login: a frase da arte não vem do LOGIN_ARTE`);
      // a foto do LOGIN_ARTE: está no fundo da coluna, o arquivo existe no site e abre como imagem de ~1400 e ~900 px
      const foto = await pag.evaluate(async () => { const el = document.querySelector("#authScreen .auth-arte");
        const bg = getComputedStyle(el).backgroundImage, veu = getComputedStyle(el, "::before").backgroundImage;
        const tam = async (src) => { if (!src) return null; const i = new Image(); i.src = src; try { await i.decode(); return i.naturalWidth; } catch (e) { return 0; } };
        return { bg, veu, grande: await tam(LOGIN_ARTE.imagem), menor: await tam(LOGIN_ARTE.imagemMenor), img: LOGIN_ARTE.imagem }; });
      checa(foto.img && foto.bg.includes(foto.img.split("/").pop()), `${rot} login: a foto do LOGIN_ARTE não está no fundo da arte (${foto.bg.slice(0, 120)})`);
      checa(foto.grande >= 1200 && foto.menor >= 800, `${rot} login: a foto não abriu (${foto.grande} / ${foto.menor} px)`);
      checa(/gradient/.test(foto.veu), `${rot} login: sem o véu sobre a foto (o texto pode ficar ilegível)`);
    } else {
      checa(!m.arte || !m.arte.vis, `${rot} login: no celular a arte deveria sumir (só o formulário)`);
      checa(m.card && m.card.l >= 0 && m.card.r <= m.vw + 0.5, `${rot} login: o formulário sai da tela`);
    }
    checa(m.btn && m.btn.h >= 44, `${rot} login: botão Entrar com menos de 44 px`);
    checa(!(await lateral(pag)), `${rot} login: rolagem lateral`);
    await pag.screenshot({ path: join(PRINTS, `login-${modo}-${largura}.png`) });
    // Esqueci e Definir nova senha também ficam na mesma moldura, sem rolagem lateral
    await pag.click("text=Esqueci minha senha");
    checa(await pag.isVisible("#rec_email") && !(await lateral(pag)), `${rot} esqueci: tela quebrada ou com rolagem lateral`);
    await pag.evaluate(() => flowSim.novaSenha());
    checa(await pag.isVisible("#nv_p1") && !(await lateral(pag)), `${rot} nova senha: tela quebrada ou com rolagem lateral`);
    checa(!erros.length, `${rot} login: erro de JavaScript: ${erros.join(" | ")}`);
    await ctx.close();
  }
  // ---------- conta antiga (demo com dados): não vê, nem o membro da Equipe, e nada é gravado ----------
  {
    const { ctx, pag, erros } = await abrir(largura, modo, "/?demo=base&boasvindas=1");
    await pag.waitForTimeout(2500);
    checa(!(await bvAberto(pag)), `${rot} conta antiga: as boas-vindas abriram numa conta que já usa o Flow`);
    const ant = await pag.evaluate(() => { const r = { nova: contaNova(), dono: flowSim.boasVindasLogin() };
      flowSim.aplicar({ nivel: "estoquista", setores: [EST_ARM_PRINCIPAL] }); r.membro = flowSim.boasVindasLogin();
      r.marca = JSON.stringify(DB.boasVindas || {}); r.ls = Object.keys(localStorage).filter((k) => k.startsWith("flow_boasvindas:")); return r; });
    checa(ant.nova === false && ant.dono === false && ant.membro === false && !(await bvAberto(pag)), `${rot} conta antiga: dono ou membro novo veriam as boas-vindas (${JSON.stringify(ant)})`);
    checa(ant.marca === "{}" && !ant.ls.length, `${rot} conta antiga: gravou marca de boas-vindas sem mostrar (${JSON.stringify(ant)})`);
    await pag.evaluate(() => flowSim.dono()).catch(() => {});
    checa(!erros.length, `${rot} conta antiga: erro de JavaScript: ${erros.join(" | ")}`);
    await ctx.close();
  }
  // ---------- conta nova: abre 1x, navega e não volta ----------
  {
    const { ctx, pag, erros, toque } = await abrir(largura, modo, "/?contanova=1");
    await pag.waitForSelector("#bvPassos", { timeout: 6000 }).catch(() => {}); await pag.waitForTimeout(500);   // a folha sobe com animação: mede depois
    let e = await bvEstado(pag);
    checa(e && e.passo === 1 && e.dots === 3 && e.n === "Passo 1 de 3" && e.etapa === "produtos", `${rot} boas-vindas: não abriram no passo 1 de 3 (${JSON.stringify(e)})`);
    checa(e && e.tit === "Cadastre seus produtos" && e.prim === "proximo" && !e.voltar, `${rot} boas-vindas: passo 1 com título ou botões errados`);
    if (toque) checa(e && e.botoes.every((h) => h >= 44), `${rot} boas-vindas: botão com menos de 44 px (${e && e.botoes})`);
    checa(!(await lateral(pag)), `${rot} boas-vindas: rolagem lateral`);
    await pag.waitForTimeout(500); await semFaixa(pag); await pag.screenshot({ path: join(PRINTS, `boasvindas-1-${modo}-${largura}.png`) });
    await pag.click('[data-bv="proximo"]');
    e = await bvEstado(pag);
    checa(e && e.passo === 2 && e.etapa === "fichas" && e.voltar, `${rot} boas-vindas: Próximo não foi para o passo 2 (Fichas)`);
    await pag.click('[data-bv="proximo"]');
    e = await bvEstado(pag);
    checa(e && e.passo === 3 && e.etapa === "financeiro" && e.prim === "comecar", `${rot} boas-vindas: passo 3 sem o Começar`);
    await pag.waitForTimeout(500); await semFaixa(pag); await pag.screenshot({ path: join(PRINTS, `boasvindas-3-${modo}-${largura}.png`) });
    await pag.click('[data-bv="voltar"]');
    checa((await bvEstado(pag))?.passo === 2, `${rot} boas-vindas: Voltar não voltou ao passo 2`);
    await pag.click('[data-bv="proximo"]');
    await pag.click('[data-bv="comecar"]');
    checa(!(await bvAberto(pag)) && (await pag.evaluate(() => current)) === "insumos", `${rot} boas-vindas: Começar não fechou e abriu Produtos (a 1ª etapa)`);
    const marca = await pag.evaluate(() => ({ db: (DB.boasVindas || {})["preview-dono"], ls: localStorage.getItem("flow_boasvindas:preview-dono") }));
    checa(marca.db && marca.ls, `${rot} boas-vindas: a marca de "já vista" não ficou gravada (${JSON.stringify(marca)})`);
    // normData é idempotente e conserta valor estranho sem perder a marca
    const nd = await pag.evaluate(() => { const a = JSON.stringify(DB.boasVindas); normData(); normData(); const b = JSON.stringify(DB.boasVindas);
      const bak = DB.boasVindas; DB.boasVindas = []; normData(); const c = JSON.stringify(DB.boasVindas); DB.boasVindas = bak; return { a, b, c }; });
    checa(nd.a === nd.b && nd.c === "{}", `${rot} normData: mexeu na marca das boas-vindas (${JSON.stringify(nd)})`);
    // recarregar com o mesmo endereço: não abre de novo
    await pag.reload({ waitUntil: "load" });
    await pag.waitForFunction(() => typeof flowSim === "object" && typeof current !== "undefined" && current);
    await pag.waitForTimeout(2000);
    checa(!(await bvAberto(pag)), `${rot} boas-vindas: abriram de novo depois de recarregar`);
    checa(!erros.length, `${rot} boas-vindas: erro de JavaScript: ${erros.join(" | ")}`);
    await ctx.close();
  }
  // ---------- Pular fecha e também não volta ----------
  {
    const { ctx, pag, erros } = await abrir(largura, modo, "/?contanova=1");
    await pag.waitForSelector("#bvPassos", { timeout: 6000 }).catch(() => {});
    checa(await bvAberto(pag), `${rot} pular: as boas-vindas não abriram`);
    await pag.click('[data-bv="pular"]');
    checa(!(await bvAberto(pag)), `${rot} pular: Pular não fechou`);
    await pag.reload({ waitUntil: "load" });
    await pag.waitForFunction(() => typeof flowSim === "object" && typeof current !== "undefined" && current);
    await pag.waitForTimeout(2000);
    checa(!(await bvAberto(pag)), `${rot} pular: depois de Pular, abriram de novo ao recarregar`);
    // a mesma pessoa em outro aparelho (marca só no dados, sem a do aparelho) também não vê de novo
    const outra = await pag.evaluate(() => { localStorage.removeItem("flow_boasvindas:preview-dono"); return flowSim.boasVindasLogin(); });
    checa(outra === false && !(await bvAberto(pag)), `${rot} pular: em outro aparelho (só a marca do dados) abriram de novo`);
    // perfil sem acesso a Fichas e Financeiro (Estoquista) vê só o passo da área dele
    const est = await pag.evaluate(() => { flowSim.aplicar({ nivel: "estoquista", setores: [EST_ARM_PRINCIPAL] }); const ok = flowSim.boasVindasLogin();
      const b = document.getElementById("bvPassos"); return { ok, n: b && b.querySelector(".bv-n").textContent, etapa: b && b.dataset.etapa,
        prim: (document.querySelector(".bv-foot .btn-primary") || {}).dataset?.bv, esperado: ETAPAS_INICIO.filter((x) => MEMBRO_PERMS.includes(x.rota)).length }; });
    checa(est.ok && est.esperado === 1 && est.n === "Passo 1 de 1" && est.etapa === "produtos" && est.prim === "comecar", `${rot} estoquista: deveria ver só o passo de Produtos (${JSON.stringify(est)})`);
    checa(!(await lateral(pag)), `${rot} estoquista: rolagem lateral`);
    // com o 1º lançamento a conta deixa de ser nova
    const virou = await pag.evaluate(() => { closeModal(); const a = contaNova(); DB.lancamentos = [{ id: "t-bv", data: hojeISO(), valor: 1, grupo: "Receita" }]; const b = contaNova(); DB.lancamentos = []; return { a, b }; });
    checa(virou.a === true && virou.b === false, `${rot} conta nova: não deixou de ser nova com um lançamento (${JSON.stringify(virou)})`);
    await pag.evaluate(() => { closeModal(); flowSim.dono(); }).catch(() => {});
    checa(!erros.length, `${rot} pular: erro de JavaScript: ${erros.join(" | ")}`);
    await ctx.close();
  }
}

for (const [modo, l] of [["light", 1440], ["light", 1280], ["light", 390], ["dark", 1280], ["dark", 390]]) {
  try { await rodar(l, modo); } catch (e) { falhas.push(`${l} ${modo}: parou no meio: ${String(e).split("\n")[0]}`); }
}
await nav.close(); srv.close();
if (falhas.length) { console.log("login-boasvindas: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`login-boasvindas: ok (prints em ${PRINTS})`);
