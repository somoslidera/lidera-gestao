// Teste do Flow instalável como app no celular (#62).
// 1280 px: o manifest está ligado no head e tem nome, start_url, scope, display standalone, cores e os ícones 192, 512 e maskable
// (cada um abre e tem o tamanho dito); as meta tags do iPhone e o apple-touch-icon de 180 estão lá; o service worker da raiz
// registra, fica ativo e controla a página; sem internet, a abertura do Flow mostra "Sem internet" e o /pdv/ não passa por ele.
// O CSS usa a altura real da tela (100dvh) e as áreas seguras (env(safe-area-inset-*)) no topo, no menu e no fim do conteúdo.
// 390 px (iPhone): a dica "Instale o Flow no celular" mostra o caminho Compartilhar → Adicionar à Tela de Início e, fechada, não volta
// neste aparelho. Aberto como app (navigator.standalone): o body ganha .app-instalado, a dica não aparece, as setas ‹ › do topo
// voltam de tela e link de outro site abre fora do app. Sem rolagem lateral e sem erro de JS. Print em prints/app-instalavel-390.png.
//
//   python3 ../preview_build.py && node app-instalavel.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };
let semRede = false;   // simula a queda da internet: o servidor derruba a conexão (o setOffline do Playwright não alcança o service worker)
const srv = createServer(async (req, res) => {
  if (semRede) return req.socket.destroy();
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
await mkdir(PRINTS, { recursive: true });
const out = []; let ok = true;
const checa = (c, msg) => { out.push((c ? "ok   " : "FAIL ") + msg); if (!c) ok = false; };
const nav = await chromium.launch();
const semRolagem = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

// ---------- 1280 px: manifest, ícones, meta tags, service worker, CSS ----------
{
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage(); const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(BASE + "/?demo=base&sw=1", { waitUntil: "load" }); await p.waitForTimeout(1200);
  const head = await p.evaluate(() => {
    const m = (n) => document.querySelector(`meta[name="${n}"]`)?.content || "";
    return { manifest: document.querySelector('link[rel="manifest"]')?.href || "", apple: document.querySelector('link[rel="apple-touch-icon"]')?.href || "",
      appleSizes: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("sizes") || "",
      capaz: m("apple-mobile-web-app-capable"), barra: m("apple-mobile-web-app-status-bar-style"), titulo: m("apple-mobile-web-app-title"),
      viewport: m("viewport"), tema: m("theme-color") };
  });
  checa(/manifest\.webmanifest$/.test(head.manifest), "o manifest está ligado no <head> (" + head.manifest + ")");
  checa(head.capaz === "yes" && !!head.barra && head.titulo === "Flow", "meta tags do iPhone: apple-mobile-web-app-capable, status-bar-style e title");
  checa(/viewport-fit=cover/.test(head.viewport) && !!head.tema, "viewport-fit=cover e theme-color continuam");
  const man = await p.evaluate(async (u) => { const r = await fetch(u); return r.ok ? r.json() : null; }, head.manifest).catch(() => null);
  checa(!!man, "o manifest abre e é JSON válido");
  if (man) {
    checa(!!man.name && !!man.short_name && !!man.start_url && !!man.scope, "manifest com name, short_name, start_url e scope");
    checa(man.display === "standalone", "manifest com display standalone");
    checa(!!man.background_color && !!man.theme_color, "manifest com background_color e theme_color");
    const ic = man.icons || [];
    const tem = (tam, prop) => ic.find((i) => i.sizes === tam && (i.purpose || "any").split(" ").includes(prop));
    checa(!!tem("192x192", "any") && !!tem("512x512", "any") && !!tem("512x512", "maskable"), "ícones 192 e 512, com um maskable");
    const scope = new URL(man.scope, head.manifest).href, start = new URL(man.start_url, head.manifest).href;
    checa(start.startsWith(scope) && scope === BASE + "/", "start_url dentro do scope, na raiz do site");
    for (const i of ic) {
      const [w, h] = i.sizes.split("x").map(Number);
      const tam = await p.evaluate((src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok([im.naturalWidth, im.naturalHeight]); im.onerror = () => ok(null); im.src = src; }), new URL(i.src, head.manifest).href);
      checa(tam && tam[0] === w && tam[1] === h, `ícone ${i.src} abre com ${i.sizes}` + (tam ? "" : " (não abriu)"));
    }
  }
  const tamApple = await p.evaluate((src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im.naturalWidth + "x" + im.naturalHeight); im.onerror = () => ok(""); im.src = src; }), head.apple || "x");
  checa(tamApple === "180x180" && head.appleSizes === "180x180", "apple-touch-icon de 180 abre (" + tamApple + ")");

  // service worker da raiz: registrado, ativo e controlando a página
  const sw = await p.evaluate(() => Promise.race([navigator.serviceWorker.ready.then((r) => ({ scope: r.scope, url: r.active && r.active.scriptURL })), new Promise((ok) => setTimeout(() => ok(null), 8000))]));
  checa(!!sw && /\/sw\.js$/.test(sw.url || "") && sw.scope === BASE + "/", "service worker da raiz registrado e ativo (" + JSON.stringify(sw) + ")");
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(600);
  checa(await p.evaluate(() => !!navigator.serviceWorker.controller), "depois de recarregar, o service worker controla a página");
  // sem cache: nada do Flow fica guardado
  checa(await p.evaluate(async () => (await caches.keys()).length === 0), "o service worker não guarda cache");
  // sem internet: o Flow mostra "Sem internet"; o /pdv/ não passa pelo service worker da raiz
  semRede = true;
  const p2 = await ctx.newPage();
  let txt = ""; try { await p2.goto(BASE + "/?demo=base", { waitUntil: "load", timeout: 8000 }); txt = await p2.evaluate(() => document.body.innerText); } catch (e) { txt = "ERRO " + e.message.slice(0, 200); }
  checa(/Sem internet/.test(txt), "sem internet, abrir o Flow mostra o aviso \"Sem internet\" do service worker" + (/Sem internet/.test(txt) ? "" : " (" + txt.slice(0, 200) + ")"));
  let pdv = ""; try { await p2.goto(BASE + "/pdv/", { waitUntil: "load", timeout: 8000 }); pdv = await p2.evaluate(() => document.body.innerText); } catch { pdv = "(erro de rede do navegador)"; }   // demo: nenhuma (o PDV não usa a demo do Flow)
  checa(!/Sem internet/.test(pdv), "o /pdv/ não passa pelo service worker da raiz");
  semRede = false; await p2.close();

  // CSS: altura real da tela e áreas seguras
  const css = await p.evaluate(() => {
    const regras = []; const anda = (lista) => { for (const r of lista) { if (r.cssRules && !r.selectorText) anda(r.cssRules); else if (r.selectorText) regras.push(r); } };
    for (const s of document.styleSheets) { try { anda(s.cssRules); } catch (e) {} }
    const com = (sel, txt) => regras.some((r) => r.selectorText.split(",").map((x) => x.trim()).includes(sel) && r.style.cssText.includes(txt));
    return { body: com("body", "100dvh"), topo: com(".topbar", "safe-area-inset-top"), menu: com(".sidebar .brand", "safe-area-inset-top"),
      rodape: com(".side-foot", "safe-area-inset-bottom"), conteudo: com(".content", "safe-area-inset-bottom"),
      alt: Math.abs(document.body.getBoundingClientRect().height - innerHeight) <= 1 };
  });
  checa(css.body && css.alt, "o body usa a altura real da tela (100dvh) e ocupa a janela inteira");
  checa(css.topo && css.menu && css.rodape && css.conteudo, "áreas seguras no topo, no menu, no rodapé do menu e no fim do conteúdo " + JSON.stringify(css));
  checa(await semRolagem(p), "1280 px sem rolagem lateral");
  checa(!erros.length, "1280 px sem erro de JavaScript" + (erros.length ? ": " + erros[0] : ""));
  await ctx.close();
}

// ---------- 390 px, iPhone no Safari: dica de instalação ----------
const IPHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" };
{
  const ctx = await nav.newContext(IPHONE);
  const p = await ctx.newPage(); const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(BASE + "/?demo=base&instalar=1", { waitUntil: "load" });
  const dica = await p.waitForSelector("#appDica", { timeout: 8000 }).then(() => true, () => false);
  checa(dica, "390 px: aparece a dica \"Instale o Flow no celular\"");
  if (dica) {
    await p.evaluate(() => { const d = document.getElementById("appDica"); if (d && d.querySelector("[aria-expanded]")) d.click(); });   // compacto no celular: toca para abrir o detalhe
    await p.waitForTimeout(400);
    const t = await p.evaluate(() => document.getElementById("appDica").innerText);
    checa(/Compartilhar/.test(t) && /Adicionar à Tela de Início/.test(t), "a dica mostra o caminho Compartilhar → Adicionar à Tela de Início");
    checa(await p.evaluate(() => !document.body.classList.contains("app-instalado")), "no navegador, o body não tem .app-instalado");
    await p.screenshot({ path: join(PRINTS, "app-instalavel-390.png") });
    await p.click("#appDica [data-av-x]"); await p.waitForTimeout(500);
    checa(await p.evaluate(() => localStorage.getItem("flow_aviso_ign:app-instalar") === "1"), "fechar a dica lembra neste aparelho");
    await p.reload({ waitUntil: "load" }); await p.waitForTimeout(3000);
    checa(await p.evaluate(() => !document.getElementById("appDica")), "fechada, a dica não volta ao recarregar");
  }
  checa(await semRolagem(p), "390 px sem rolagem lateral");
  checa(!erros.length, "390 px sem erro de JavaScript" + (erros.length ? ": " + erros[0] : ""));
  await ctx.close();
}

// ---------- 390 px, aberto como app instalado (navigator.standalone do iPhone) ----------
{
  const ctx = await nav.newContext(IPHONE);
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }); });
  await ctx.route(/exemplo\.invalid/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>fora</p>" }));
  const p = await ctx.newPage(); const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(BASE + "/?demo=base&instalar=1", { waitUntil: "load" }); await p.waitForTimeout(3000);
  checa(await p.evaluate(() => document.body.classList.contains("app-instalado") && appInstalado()), "aberto como app: o body ganha .app-instalado");
  checa(await p.evaluate(() => !document.getElementById("appDica")), "aberto como app: a dica de instalar não aparece");
  // voltar sem os botões do navegador: as setas do topo
  await p.evaluate(() => go("insumos")); await p.waitForTimeout(500);
  const setas = await p.evaluate(() => { const s = document.getElementById("rotaSetas"), v = document.getElementById("rnVoltar"); const r = v.getBoundingClientRect();
    return { vis: s.style.display !== "none" && r.width > 0, ativo: !v.disabled, hash: location.hash }; });
  checa(setas.vis && setas.ativo, "aberto como app: a seta ‹ de voltar aparece no topo e está ativa");
  checa(/^#\/[a-z]/.test(setas.hash), "a rota interna fica no endereço do app (" + setas.hash + ")");
  await p.click("#rnVoltar"); await p.waitForTimeout(600);
  checa(await p.evaluate(() => current !== "insumos"), "a seta ‹ volta para a tela anterior");
  // link de outro site abre fora do app
  await p.evaluate(() => { const a = document.createElement("a"); a.id = "lkFora"; a.href = "https://exemplo.invalid/ajuda"; a.textContent = "Ajuda"; a.style.cssText = "position:fixed;top:200px;left:20px;z-index:9999;padding:12px;background:#fff"; document.body.appendChild(a); });
  const pop = ctx.waitForEvent("page", { timeout: 5000 }).catch(() => null);
  const antes = p.url();
  await p.click("#lkFora"); const nova = await pop; await p.waitForTimeout(300);
  checa(!!nova && p.url() === antes, "aberto como app: link de outro site abre fora, e o Flow continua na tela");
  checa(await semRolagem(p), "390 px (app) sem rolagem lateral");
  checa(!erros.length, "390 px (app) sem erro de JavaScript" + (erros.length ? ": " + erros[0] : ""));
  await ctx.close();
}

console.log(out.join("\n")); await nav.close(); srv.close(); process.exit(ok ? 0 : 1);
