// Teste do uso do Flow (#82): registro de uso (fila + lote) e painel "📈 Uso" do Painel Lidera de mentira. 1280 e 390 px.
//  1. Sem banco (preview): trocar de tela não enfileira nada e nada vai ao Supabase.
//  2. Com "banco" simulado (usoLigado/usoEnviar trocados no teste): troca de tela e aba enfileira 1 registro cada (a mesma tela de novo não),
//     com org, usuário, tela, ação e categoria do aparelho e nenhum outro campo; o envio sai em lote, não um por clique.
//  3. Tabela ainda não criada (insert recusa com código) e rede caindo (promessa rejeitada): o app desliga o registro em silêncio,
//     sem toast, sem erro de página, sem errRegistrar e sem tentar de novo; a navegação segue.
//  4. Painel: carteira com os 6 restaurantes fictícios, tendências (esfriando, subindo, parado, sem uso), detalhe por restaurante
//     (usuários, mapa de horários 7×24, aparelho, módulos usados e não usados) e por usuário; períodos 7/30/90 dias; sem tabela = aviso.
//     Sem rolagem lateral em 390 px. Prints em prints/uso-*.png.
//
//   python3 ../preview_build.py && node uso.mjs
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
// print do painel inteiro: a camada do painel rola sozinha, então o print estica a janela até a altura dela (sem o aviso de toast por cima)
async function foto(pag, nome) {
  await pag.evaluate(() => document.querySelectorAll("#toastRoot .toast").forEach((t) => t.remove()));
  const vp = pag.viewportSize();
  const h = await pag.evaluate(() => { const a = document.getElementById("adminScreen"); return a ? a.scrollHeight : document.documentElement.scrollHeight; });
  await pag.setViewportSize({ width: vp.width, height: Math.max(vp.height, h) });
  await pag.waitForTimeout(250);
  await pag.screenshot({ path: join(PRINTS, nome) });
  await pag.setViewportSize(vp);
  await pag.waitForTimeout(150);
}
const IPHONE ="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

async function abrir(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, ...(largura < 600 ? { isMobile: true, hasTouch: true, userAgent: IPHONE } : {}) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (padrão do preview)
  await pag.waitForTimeout(2500);
  return { ctx, pag, erros, banco };
}

async function registro(largura) {
  const { ctx, pag, erros, banco } = await abrir(largura);
  const temApi = await pag.evaluate(() => typeof usoReg === "function" && typeof usoFlush === "function" && typeof USO_FILA !== "undefined");
  checa(temApi, `${largura}: registro de uso não existe (usoReg/usoFlush/USO_FILA)`);
  if (!temApi) { await ctx.close(); return; }

  // 1. sem banco: nada enfileira
  await pag.evaluate(() => { go("estoque"); go("financeiro"); go("fichas"); });
  await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => USO_FILA.length) === 0, `${largura}: sem banco, a troca de tela enfileirou registro`);

  // 2. com banco simulado: enfileira por tela, envia em lote
  await pag.evaluate(() => {
    window.__lotes = []; window.__errReg = 0;
    const er = window.errRegistrar; window.errRegistrar = function () { window.__errReg++; return er.apply(this, arguments); };
    window.usoLigado = () => !USO_OFF;   // o sb do preview é const null: liga o registro sem banco, mantendo a trava de desligado
    try { ORG = { id: "00000000-0000-4000-8000-000000000001" }; DONO_UID = "00000000-0000-4000-9000-000000000101"; } catch (e) {}
    window.usoEnviar = (lote) => { window.__lotes.push(lote.map((x) => Object.assign({}, x))); return Promise.resolve({ ok: true }); };
    USO_ULT = "";
  });
  await pag.evaluate(() => { go("dashboard"); go("estoque"); go("estoque"); });
  await pag.evaluate(() => { estoqueTab = "contar"; viewEstoque(); });
  await pag.evaluate(() => { finTab = "dre"; go("financeiro"); });
  await pag.waitForTimeout(200);
  const fila = await pag.evaluate(() => USO_FILA.map((x) => Object.assign({}, x)));
  const telas = fila.map((x) => x.tela);
  checa(fila.length === 4, `${largura}: esperava 4 registros na fila (dashboard, estoque, estoque/contar, financeiro/dre), veio ${JSON.stringify(telas)}`);
  checa(telas.includes("estoque/contar") && telas.includes("financeiro/dre") && telas.includes("dashboard"), `${largura}: telas na fila ${JSON.stringify(telas)}`);
  checa(await pag.evaluate(() => window.__lotes.length) === 0, `${largura}: enviou na hora (deveria esperar o lote)`);
  const campos = fila.length ? Object.keys(fila[0]).sort().join(",") : "";
  checa(campos === "acao,criado_em,dispositivo,org_id,tela,user_id", `${largura}: campos do registro: ${campos}`);
  checa(fila.every((x) => x.acao === "abrir" && /^(celular|computador|tablet) · /.test(x.dispositivo)), `${largura}: ação/aparelho ${JSON.stringify(fila[0])}`);
  checa(fila.length && fila[0].dispositivo.startsWith(largura < 600 ? "celular" : "computador"), `${largura}: categoria do aparelho ${fila[0] && fila[0].dispositivo}`);
  // categorias pelo user agent
  const cats = await pag.evaluate(() => [
    usoDispositivo("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1", true),
    usoDispositivo("Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36", true),
    usoDispositivo("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36", false),
    usoDispositivo("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15", true),
  ]);
  checa(JSON.stringify(cats) === JSON.stringify(["celular · Safari", "celular · Chrome", "computador · Chrome", "tablet · Safari"]), `${largura}: categorias de aparelho ${JSON.stringify(cats)}`);
  // ação-chave entra com a tela dela
  await pag.evaluate(() => usoReg("contagem", "estoque/contar"));
  await pag.evaluate(() => usoFlush());
  await pag.waitForTimeout(100);
  const lotes = await pag.evaluate(() => window.__lotes);
  checa(lotes.length === 1 && lotes[0].length === 5 && lotes[0][4].acao === "contagem", `${largura}: lote enviado ${JSON.stringify(lotes.map((l) => l.length))}`);
  checa(await pag.evaluate(() => USO_FILA.length) === 0, `${largura}: fila não esvaziou depois do envio`);

  // 3a. tabela não existe: o insert volta com erro do banco → desliga em silêncio
  await pag.evaluate(() => { window.__tent = 0; window.usoEnviar = () => { window.__tent++; return Promise.resolve({ erro: { code: "PGRST205", message: "Could not find the table 'public.app_uso' in the schema cache" } }); }; });
  await pag.evaluate(() => { go("dashboard"); go("buffet"); });
  await pag.evaluate(() => usoFlush());
  await pag.waitForTimeout(200);
  await pag.evaluate(() => { go("estoque"); go("fichas"); usoFlush(); usoFlush(); });
  await pag.waitForTimeout(200);
  const off = await pag.evaluate(() => ({ off: USO_OFF, fila: USO_FILA.length, tent: window.__tent, errReg: window.__errReg, toast: [...document.querySelectorAll(".toast,#toast")].map((t) => t.textContent).join(" | "), tela: current }));
  checa(off.off && off.fila === 0 && off.tent === 1, `${largura}: sem tabela deveria desligar após 1 tentativa (${JSON.stringify(off)})`);
  checa(off.errReg === 0 && !/uso|app_uso|tabela/i.test(off.toast), `${largura}: sem tabela gerou erro visível (${JSON.stringify(off)})`);
  checa(off.tela === "fichas", `${largura}: a navegação parou (${off.tela})`);

  // 3b. rede caindo: promessa rejeitada → tenta no máximo 3 vezes e desliga, sem erro de página
  await pag.evaluate(() => { USO_OFF = false; USO_FALHAS = 0; USO_ULT = ""; window.__tent = 0; window.usoEnviar = () => { window.__tent++; return Promise.reject(new TypeError("Failed to fetch")); }; });
  for (let i = 0; i < 5; i++) { await pag.evaluate((n) => { go(n % 2 ? "dashboard" : "estoque"); return usoFlush(); }, i); await pag.waitForTimeout(50); }
  const rede = await pag.evaluate(() => ({ off: USO_OFF, tent: window.__tent, fila: USO_FILA.length, errReg: window.__errReg }));
  checa(rede.off && rede.tent === 3 && rede.fila === 0 && rede.errReg === 0, `${largura}: rede caindo (${JSON.stringify(rede)})`);

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

async function painel(largura) {
  const { ctx, pag, erros, banco } = await abrir(largura);
  await pag.click("#fsimBtn");
  await pag.click("#fsimLidera");
  await pag.waitForTimeout(1200);
  const temPill = await pag.evaluate(() => !!document.querySelector('#adminScreen [data-adm-nav="uso"]'));
  checa(temPill, `${largura}: painel sem o botão Uso`);
  if (!temPill) { await ctx.close(); return; }
  await pag.locator('#adminScreen [data-adm-nav="uso"]').click();
  await pag.waitForTimeout(800);
  const cart = await pag.evaluate(() => {
    const linhas = [...document.querySelectorAll("#usoCarteira tbody tr")].map((tr) => tr.textContent.replace(/\s+/g, " ").trim());
    return { n: linhas.length, linhas, lista: getComputedStyle(document.getElementById("admin_side")).display, kpis: document.querySelectorAll(".uso-kpi").length };
  });
  const tem = (nome, tend) => cart.linhas.some((l) => l.includes(nome) && l.includes(tend));
  checa(cart.n === 6 && cart.kpis === 4 && cart.lista === "none", `${largura}: carteira (${JSON.stringify({ n: cart.n, kpis: cart.kpis, lista: cart.lista })})`);
  checa(tem("Pizzaria Exemplo", "esfriando") && tem("Cantina Fictícia", "subindo") && tem("Hamburgueria Teste", "parado") && tem("Buffet Modelo", "sem uso"), `${largura}: tendências ${JSON.stringify(cart.linhas)}`);
  checa(/Pizzaria Exemplo/.test(cart.linhas[0] || ""), `${largura}: esfriando não vem primeiro (${cart.linhas[0]})`);
  // o painel é uma camada fixa com rolagem própria (#adminScreen): mede a página e a camada
  const sobra = async () => pag.evaluate(() => { const a = document.getElementById("adminScreen"); return Math.max(document.documentElement.scrollWidth - window.innerWidth, a ? a.scrollWidth - a.clientWidth : 0); });
  // a navegação do painel (barra canônica) não corta: cabe na tela ou rola dentro da própria faixa, com Uso à vista
  const pills = await pag.evaluate(() => { const p = document.querySelector("#adminScreen .adm-nav"); const r = p.getBoundingClientRect(); const u = p.querySelector('[data-adm-nav="uso"]').getBoundingClientRect(); return r.right <= window.innerWidth + 1 && u.left >= r.left - 1 && u.right <= r.right + 1; });
  checa(pills, `${largura}: navegação do painel cortada ou Uso fora da faixa`);
  if (largura < 600) checa(await sobra() <= 1, `${largura}: carteira rola na horizontal`);
  await foto(pag, `uso-carteira-${largura}.png`);

  // períodos
  for (const d of [7, 90, 30]) {
    await pag.locator("#admin_main .pill-filter button", { hasText: `${d} dias` }).click();
    await pag.waitForTimeout(300);
    const ok = await pag.evaluate((d) => USO.dias === d && document.querySelectorAll("#usoCarteira tbody tr").length === 6 && [...document.querySelectorAll("#admin_main .pill-filter button.on")].some((b) => b.textContent.includes(d + " dias")), d);
    checa(ok, `${largura}: período ${d} dias`);
  }

  // detalhe do restaurante
  await pag.locator("#usoCarteira tbody tr", { hasText: "Restaurante Demo Brasa" }).click();
  await pag.waitForTimeout(400);
  const det = await pag.evaluate(() => ({
    users: document.querySelectorAll("#usoUsuarios tbody tr").length,
    nomes: [...document.querySelectorAll("#usoUsuarios tbody tr td:first-child")].map((t) => t.textContent.trim()),
    heat: document.querySelectorAll(".uso-heat i").length, quentes: [...document.querySelectorAll(".uso-heat i")].filter((i) => i.style.opacity).length,
    usados: document.querySelectorAll(".uso-mod").length, naoUsados: document.querySelectorAll(".uso-full .tag").length,
    aparelho: /celular/.test(document.getElementById("admin_main").textContent) && /computador/.test(document.getElementById("admin_main").textContent),
  }));
  checa(det.users === 3 && det.nomes.includes("Sócio 1"), `${largura}: usuários do restaurante ${JSON.stringify(det.nomes)}`);
  checa(det.heat === 168 && det.quentes > 5, `${largura}: mapa de horários (${det.heat} células, ${det.quentes} com uso)`);
  checa(det.usados >= 5 && det.naoUsados >= 1 && det.aparelho, `${largura}: módulos/aparelho (${JSON.stringify(det)})`);
  if (largura < 600) checa(await sobra() <= 1, `${largura}: detalhe rola na horizontal`);
  await foto(pag, `uso-restaurante-${largura}.png`);

  // detalhe do usuário
  await pag.locator("#usoUsuarios tbody tr", { hasText: "Colaborador 1" }).click();
  await pag.waitForTimeout(300);
  const us = await pag.evaluate(() => { const u = document.getElementById("usoUser"); return u ? { nome: u.querySelector("b").textContent, telas: u.querySelectorAll(".uso-mod").length, lanc: /Financeiro › Lançamentos/.test(u.textContent) } : null; });
  checa(us && us.nome === "Colaborador 1" && us.telas >= 3 && us.lanc, `${largura}: detalhe do usuário ${JSON.stringify(us)}`);
  if (largura < 600) checa(await sobra() <= 1, `${largura}: usuário rola na horizontal`);
  await pag.locator("#usoUser").scrollIntoViewIfNeeded();
  await foto(pag, `uso-usuario-${largura}.png`);

  // restaurante sem uso e volta à carteira
  await pag.locator("#admin_main button", { hasText: "Carteira" }).click();
  await pag.waitForTimeout(300);
  await pag.locator("#usoCarteira tbody tr", { hasText: "Buffet Modelo" }).click();
  await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => /Nenhum acesso registrado/.test(document.getElementById("admin_main").textContent)), `${largura}: restaurante sem uso não avisa`);
  await pag.locator("#admin_main button", { hasText: "Carteira" }).click();
  await pag.waitForTimeout(300);

  // sem tabela: aviso no lugar da carteira
  await pag.evaluate(() => { window.usoCarregar = () => Promise.resolve({ ok: false, erro: "PGRST205" }); USO.linhas = null; usoRender(); });
  await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => /ainda não está ligado no banco/.test(document.getElementById("admin_main").textContent)), `${largura}: sem tabela não mostra o aviso`);
  await pag.screenshot({ path: join(PRINTS, `uso-sem-tabela-${largura}.png`) });

  // as outras abas do painel continuam
  await pag.locator('#adminScreen [data-adm-nav="clientes"]').click();
  await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => document.querySelectorAll("#cli_res [data-cli-id]").length === 6), `${largura}: lista de clientes sumiu depois do Uso`);

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

// 5. Caminho do testador (homologação do PR #122): do app do cliente até o painel Uso em ≤ 2 cliques, link direto ?painel=uso,
//    ida e volta cliente ↔ painel pela faixa "← Voltar ao painel" (a mesma do app de verdade) e Sair do painel volta ao app.
async function caminho(largura) {
  const { ctx, pag, erros, banco } = await abrir(largura);
  const naTela = (sel) => pag.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); if (!r.width || r.bottom > innerHeight || r.top < 0) return false; const x = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!x && e.contains(x); }, sel);
  const usoAberto = () => pag.evaluate(() => { const a = document.getElementById("adminScreen"); return !!(a && a.style.display !== "none" && document.getElementById("usoCarteira")); });
  // app do cliente → Simular (1) → "📈 Painel Lidera › Uso dos clientes" (2)
  checa(await naTela("#fsimBtn"), `${largura}: botão Simular não está visível no app`);
  await pag.click("#fsimBtn"); await pag.waitForTimeout(300);
  checa(await naTela("#fsimUso"), `${largura}: "Painel Lidera › Uso" não aparece no topo do Simular sem rolar`);
  await pag.click("#fsimUso"); await pag.waitForTimeout(1200);
  checa(await usoAberto(), `${largura}: 2 cliques não abriram o painel Uso`);
  // painel → Clientes → Abrir app de um cliente → faixa "← Voltar ao painel" (1) → aba Uso (2)
  await pag.locator('#adminScreen [data-adm-nav="clientes"]').click(); await pag.waitForTimeout(300);
  await pag.locator("#cli_res [data-cli-id]", { hasText: "Pizzaria Exemplo" }).first().click(); await pag.waitForTimeout(400);
  await pag.locator("#admin_main button", { hasText: "Abrir app" }).first().click(); await pag.waitForTimeout(800);
  const noCliente = await pag.evaluate(() => ({ admin: (document.getElementById("adminScreen") || {}).style?.display, faixa: (document.getElementById("cloudBanner") || {}).textContent || "" }));
  checa(noCliente.admin === "none" && /Pizzaria Exemplo/.test(noCliente.faixa) && /Voltar ao painel/.test(noCliente.faixa), `${largura}: Abrir app não entrou no cliente com a faixa (${JSON.stringify(noCliente)})`);
  checa(await naTela("#cloudBanner button"), `${largura}: "← Voltar ao painel" não está visível no app do cliente`);
  if (largura < 600) checa(await pag.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, `${largura}: app do cliente rola na horizontal com a faixa`);
  await pag.screenshot({ path: join(PRINTS, `uso-voltar-painel-${largura}.png`) });
  await pag.click("#cloudBanner button"); await pag.waitForTimeout(1000);
  await pag.locator('#adminScreen [data-adm-nav="uso"]').click(); await pag.waitForTimeout(500);
  checa(await usoAberto(), `${largura}: do app do cliente, Voltar ao painel + Uso não abriu o painel Uso`);
  // "← App de demonstração" (só no preview: lá o Sair abre o login) volta ao app
  checa(await naTela("#fsimVoltarApp"), `${largura}: botão "← App de demonstração" sumiu depois de voltar ao painel`);
  await pag.click("#fsimVoltarApp"); await pag.waitForTimeout(2500);
  checa(await pag.evaluate(() => { const a = document.getElementById("adminScreen"); return (!a || a.style.display === "none") && !!document.querySelector("#view").children.length; }), `${largura}: "← App de demonstração" não voltou ao app`);
  // link direto
  await pag.goto(BASE + "/?painel=uso", { waitUntil: "load" }); await pag.waitForTimeout(2500);   // demo: mock (padrão do preview)
  checa(await usoAberto(), `${largura}: ?painel=uso não abriu o painel Uso`);
  checa(!/painel=/.test(pag.url()), `${largura}: ?painel ficou no endereço (${pag.url()})`);
  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

for (const l of [1280, 390]) { await registro(l); await painel(l); await caminho(l); }
await nav.close();
srv.close();
if (falhas.length) { console.error("uso: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`uso: ok (prints em ${PRINTS})`);
