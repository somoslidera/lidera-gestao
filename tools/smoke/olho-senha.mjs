// Teste do olho no campo de senha (#100): login (e Criar conta), nova senha pelo link do e-mail e, no código,
// Configurações › Segurança. Em 1280 e 390 px (com toque), claro e escuro: o olho fica dentro do campo, à direita,
// sem o texto passar por baixo; toque/clique alterna mostrar e esconder (ícone, aria-label e aria-pressed juntos);
// o foco fica no campo; o Enter continua entrando; a senha volta a ficar escondida ao enviar e ao reabrir a tela;
// nada vai para o aparelho; área de toque ≥ 44 px; sem rolagem lateral. Roda contra o _site/ (sem banco).
//
//   python3 ../preview_build.py && node olho-senha.mjs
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
const SENHA = "Segredo#123";

function checa(cond, msg) { if (!cond) falhas.push(msg); }

// --- no código: um componente só, nos 5 campos; chaves e tokens das integrações continuam sem olho ---
const fonte = await readFile(resolve(AQUI, "../../index.html"), "utf8");
for (const id of ["auth_pass", "nv_p1", "nv_p2", "sec_p1", "sec_p2"])
  checa(fonte.includes(`senhaCampo('${id}'`), `código: o campo #${id} não usa senhaCampo()`);
const soltos = [...fonte.matchAll(/<input[^>]*type="password"[^>]*>/g)].map((m) => (m[0].match(/id="([^"]+)"/) || [])[1]);
const integ = ["bk_sec", "tka_key", "cw_token", "mpi_token", "deeliv_token", "pdvl_secret", "sui_secret"];
checa(soltos.filter((id) => !integ.includes(id) && id !== "${id}").length === 0, `código: campo de senha fora do componente: ${soltos.join(", ")}`);
for (const id of integ) checa(soltos.includes(id), `código: a chave/token #${id} deixou de ser um campo escondido sem olho`);
checa((fonte.match(/class="senha-olho"/g) || []).length === 1, "código: o botão do olho aparece copiado em mais de um lugar");

// mede o campo e o olho: dentro do campo, à direita, texto para antes, área de toque
async function medir(pag, id) {
  return pag.evaluate((id) => {
    const i = document.getElementById(id), b = i && i.parentElement.querySelector(".senha-olho");
    if (!i || !b) return null;
    const ri = i.getBoundingClientRect(), rb = b.getBoundingClientRect(), cs = getComputedStyle(i);
    return {
      tipo: i.type, label: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed"), btnTipo: b.type,
      dentro: rb.left >= ri.left && rb.right <= ri.right + 0.5 && rb.top + rb.height / 2 > ri.top && rb.top + rb.height / 2 < ri.bottom,
      direita: ri.right - rb.right <= 4,
      textoAntes: ri.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) <= rb.left + 0.5,
      w: rb.width, h: rb.height, foco: document.activeElement === i, valor: i.value,
      lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  }, id);
}

async function rodar(largura, modo) {
  const toque = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: toque ? 844 : 900 }, hasTouch: toque, isMobile: toque });
  await ctx.addInitScript((m) => { try { localStorage.setItem("flow_theme", m); } catch (e) {} }, modo);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });   // demo simples (sem tools/preview_mock.js)
  await pag.waitForFunction(() => typeof go === "function" && typeof showLogin === "function" && typeof DB === "object" && DB);
  const rot = `${largura} ${modo}`;
  checa(await pag.evaluate((m) => document.body.classList.contains("dark") === (m === "dark"), modo), `${rot}: tema ${modo} não aplicado`);
  const chaves = () => pag.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  const chavesAntes = await chaves();
  const tocar = (sel) => (toque ? pag.tap(sel) : pag.click(sel));
  const olho = (id) => `#${id} + .senha-olho`;

  // alterna mostrar/esconder sem tirar o foco do campo; confere ícone, aria-label e aria-pressed
  async function alterna(id, tela) {
    await pag.focus(`#${id}`);
    await pag.fill(`#${id}`, SENHA);
    let m = await medir(pag, id);
    checa(m, `${rot} ${tela}: #${id} sem o olho`);
    if (!m) return;
    checa(m.tipo === "password" && m.label === "Mostrar senha" && m.pressed === "false", `${rot} ${tela}: #${id} não começa escondido (${m.tipo}, "${m.label}", ${m.pressed})`);
    checa(m.btnTipo === "button", `${rot} ${tela}: o olho de #${id} não é type="button"`);
    checa(m.dentro && m.direita, `${rot} ${tela}: o olho de #${id} não está dentro do campo, à direita`);
    checa(m.textoAntes, `${rot} ${tela}: o texto de #${id} passa por baixo do olho`);
    checa(m.w >= 44 && m.h >= 44, `${rot} ${tela}: área de toque do olho de #${id} com ${m.w}×${m.h} px (mínimo 44)`);
    const ico0 = await pag.innerHTML(olho(id));
    await tocar(olho(id));
    m = await medir(pag, id);
    checa(m.tipo === "text" && m.label === "Esconder senha" && m.pressed === "true", `${rot} ${tela}: tocar no olho de #${id} não mostrou a senha (${m.tipo}, "${m.label}", ${m.pressed})`);
    checa((await pag.innerHTML(olho(id))) !== ico0, `${rot} ${tela}: o ícone do olho de #${id} não mudou`);
    checa(m.foco, `${rot} ${tela}: o olho tirou o foco de #${id}`);
    checa(m.valor === SENHA, `${rot} ${tela}: a senha de #${id} mudou ao mostrar`);
    checa(!m.lateral, `${rot} ${tela}: rolagem lateral com a senha à mostra`);
    await pag.screenshot({ path: join(PRINTS, `olho-senha-${tela}-${modo}-${largura}.png`) });
    await tocar(olho(id));
    m = await medir(pag, id);
    checa(m.tipo === "password" && m.label === "Mostrar senha" && m.pressed === "false", `${rot} ${tela}: tocar de novo não escondeu #${id}`);
    checa(m.foco, `${rot} ${tela}: o olho tirou o foco de #${id} ao esconder`);
    await tocar(olho(id));   // deixa à mostra para os passos seguintes
  }

  // --- Login (pelo painel Simular do preview, como quem homologa) ---
  await tocar("#fsimBtn");
  const viaPainel = await pag.$("#fsimLogin");
  checa(viaPainel, `${rot}: o painel Simular não tem o botão "Tela de login"`);
  if (viaPainel) await tocar("#fsimLogin"); else await pag.evaluate(() => showLogin(false));
  checa(await pag.$("#auth_pass"), `${rot}: o botão "Tela de login" do Simular não abriu o login`);
  await pag.fill("#auth_email", "");
  await alterna("auth_pass", "login");
  // Enter continua entrando (doLogin trocada por um espião: no preview não há banco)
  const espiao = (nome) => pag.evaluate((nome) => { window.__chamou = null; (window.__orig ||= {})[nome] = window[nome]; window[nome] = () => { window.__chamou = { f: nome, valor: document.getElementById("auth_pass").value }; }; }, nome);
  await espiao("doLogin");
  await pag.focus("#auth_pass");
  await pag.keyboard.press("Enter");
  const ent = await pag.evaluate(() => window.__chamou);
  checa(ent && ent.f === "doLogin" && ent.valor === SENHA, `${rot} login: o Enter com a senha à mostra não chamou o Entrar (${JSON.stringify(ent)})`);
  // ao enviar, volta a esconder (doLogin de verdade: sem e-mail, para antes do servidor)
  await pag.evaluate(() => { window.doLogin = window.__orig.doLogin; });
  await pag.evaluate(() => showLogin(false));
  await pag.fill("#auth_pass", SENHA); await tocar(olho("auth_pass"));
  checa((await medir(pag, "auth_pass")).tipo === "text", `${rot} login: o olho não mostrou a senha na tela reaberta`);
  await tocar("#authScreen .btn-primary");
  let m = await medir(pag, "auth_pass");
  checa(m.tipo === "password" && m.pressed === "false", `${rot} login: a senha continuou à mostra depois de clicar em Entrar`);
  checa(await pag.evaluate(() => getComputedStyle(document.getElementById("auth_err")).display !== "none"), `${rot} login: Entrar sem e-mail não mostrou o aviso`);

  // --- Criar conta: reabrir a tela volta a esconder; o Enter vai para o Criar conta ---
  await tocar(olho("auth_pass"));
  await pag.evaluate(() => showLogin(true));
  m = await medir(pag, "auth_pass");
  checa(m && m.tipo === "password" && m.pressed === "false", `${rot} criar conta: a senha não voltou escondida ao reabrir a tela`);
  await alterna("auth_pass", "criar-conta");
  await espiao("doSignup");
  await pag.focus("#auth_pass"); await pag.keyboard.press("Enter");
  const ent2 = await pag.evaluate(() => window.__chamou);
  checa(ent2 && ent2.f === "doSignup", `${rot} criar conta: o Enter não chamou o Criar conta`);

  // --- Nova senha (link do e-mail): os dois campos, cada olho com o seu campo ---
  await pag.evaluate(() => flowSim.novaSenha());
  await alterna("nv_p1", "nova-senha");
  checa((await medir(pag, "nv_p2")).tipo === "password", `${rot} nova senha: o olho do 1º campo mostrou o 2º`);
  await alterna("nv_p2", "nova-senha-2");
  await pag.fill("#nv_p2", "outra-coisa");
  await pag.focus("#nv_p2"); await pag.keyboard.press("Enter");   // doNovaSenha de verdade: senhas diferentes, para antes do servidor
  checa(await pag.evaluate(() => (document.getElementById("auth_err") || {}).textContent === "As senhas não coincidem."), `${rot} nova senha: o Enter não enviou`);
  const a = await medir(pag, "nv_p1"), b = await medir(pag, "nv_p2");
  checa(a.tipo === "password" && b.tipo === "password" && a.pressed === "false" && b.pressed === "false", `${rot} nova senha: a senha continuou à mostra depois de enviar`);
  checa(!b.lateral, `${rot} nova senha: rolagem lateral`);
  // senha válida: no preview, Salvar nova senha volta para o app
  await pag.fill("#nv_p1", SENHA); await pag.fill("#nv_p2", SENHA);
  await pag.focus("#nv_p2"); await pag.keyboard.press("Enter");
  checa(await pag.evaluate(() => { const s = document.getElementById("authScreen"); return !s || s.style.display === "none"; }), `${rot} nova senha: com senha válida o preview não voltou ao app`);

  // --- Sair pelo menu, como quem homologa: abre o login; Entrar com e-mail e senha volta ao app ---
  await pag.evaluate(() => { try { closeModal(); } catch (e) {} });
  if (toque) { await tocar(".menu-btn"); await pag.waitForTimeout(400); }
  const sair = toque ? ".side-sair" : "[data-sair]:visible";
  await pag.locator(sair).first().click();
  await pag.locator('#uxConfirm [data-a="1"]').click();
  await pag.waitForSelector("#auth_pass", { state: "visible", timeout: 5000 });
  await pag.fill("#auth_email", "demo@exemplo.com"); await pag.fill("#auth_pass", SENHA);
  await tocar(olho("auth_pass"));
  checa((await medir(pag, "auth_pass")).tipo === "text", `${rot} sair: no login aberto pelo Sair, o olho não mostrou a senha`);
  await pag.screenshot({ path: join(PRINTS, `olho-senha-sair-${modo}-${largura}.png`) });
  await pag.focus("#auth_pass"); await pag.keyboard.press("Enter");
  checa(await pag.evaluate(() => document.getElementById("authScreen").style.display === "none" && typeof DB === "object" && !!DB), `${rot} sair: Entrar não voltou para a demonstração`);

  // --- nada fica salvo no aparelho ---
  const storeDepois = await pag.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  checa(!storeDepois.includes(SENHA), `${rot}: a senha foi parar no armazenamento do aparelho`);
  const novas = (await chaves()).filter((k) => !chavesAntes.includes(k) && /senha|olho|pass/i.test(k));
  checa(!novas.length, `${rot}: o olho gravou estado no aparelho (${novas.join(", ")})`);

  checa(!erros.length, `${rot}: erro de JavaScript: ${erros.join(" | ")}`);
  await ctx.close();
}

for (const modo of ["light", "dark"]) for (const l of [1280, 390]) {
  try { await rodar(l, modo); } catch (e) { falhas.push(`${l} ${modo}: parou no meio: ${String(e).split("\n")[0]}`); }
}
await nav.close(); srv.close();
if (falhas.length) { console.log("olho-senha: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`olho-senha: ok (prints em ${PRINTS})`);
