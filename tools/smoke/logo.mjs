// Teste da logo da organização (#79, parte 1): avatar com a logo ou as iniciais no rodapé do menu,
// campo "Logo" em Configurações → Conta (enviar imagem não quadrada vira PNG 256×256 sem cortar; remover volta às iniciais),
// campo "Logo" no Cadastro do cliente (admin) e avatar no seletor de unidades. Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node logo.mjs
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
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/", { waitUntil: "load" });   // preview com o restaurante fictício (tem logo)
  await pag.waitForTimeout(3000);

  // iniciais
  const ini = await pag.evaluate(() => [orgIniciais("Restaurante Exemplo Centro"), orgIniciais("Ká Churrasco"), orgIniciais("JK"), orgIniciais(""), orgIniciais("Café da Vó")]);
  checa(JSON.stringify(ini) === JSON.stringify(["EC", "KC", "JK", "?", "CV"]), `${largura}: iniciais erradas ${JSON.stringify(ini)}`);

  // rodapé do menu com a logo fictícia
  const pe = await pag.evaluate(() => { renderFoot(); const a = document.querySelector("#footAv .org-av"); const i = a && a.querySelector("img"); return { av: !!a, img: !!(i && /^data:image\//.test(i.getAttribute("src") || "")) }; });
  checa(pe.av && pe.img, `${largura}: rodapé do menu sem a logo (${JSON.stringify(pe)})`);
  if (largura >= 600) {
    const sb = await pag.$("#sidebar .side-foot");
    if (sb) await sb.screenshot({ path: join(PRINTS, `logo-rodape-${largura}.png`) });
  }

  // Configurações → Conta: campo mostra a logo
  await pag.evaluate(() => { contaTab = "conta"; go("conta"); });
  await pag.waitForTimeout(300);
  const campo = await pag.evaluate(() => { const inp = document.querySelector('input[type=file][onchange^="contaLogoArquivo"]'); const box = inp && inp.closest(".field"); return { tem: !!inp, img: !!(box && box.querySelector(".org-av img")), rem: !!(box && [...box.querySelectorAll("button")].some((b) => /Remover/.test(b.textContent))) }; });
  checa(campo.tem && campo.img && campo.rem, `${largura}: campo Logo em Configurações → Conta incompleto (${JSON.stringify(campo)})`);

  // enviar imagem não quadrada (400×100, laranja) → PNG 256×256, a imagem inteira cabe (faixa no meio, topo transparente)
  const png = await pag.evaluate(async () => { const c = document.createElement("canvas"); c.width = 400; c.height = 100; const g = c.getContext("2d"); g.fillStyle = "#e0701a"; g.fillRect(0, 0, 400, 100); const u = c.toDataURL("image/png"); return u.split(",")[1]; });
  await pag.setInputFiles('input[type=file][onchange^="contaLogoArquivo"]', { name: "logo-larga.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await pag.waitForTimeout(800);
  const env = await pag.evaluate(async () => {
    const v = DB.conta.logo || ""; if (!/^data:image\/png/.test(v)) return { ok: false, v: v.slice(0, 30) };
    const im = new Image(); await new Promise((ok) => { im.onload = ok; im.src = v; });
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); g.drawImage(im, 0, 0);
    const topo = g.getImageData(128, 10, 1, 1).data[3], meio = g.getImageData(128, 128, 1, 1).data, borda = g.getImageData(2, 128, 1, 1).data[3];
    return { ok: true, w: im.width, h: im.height, topo, meioCor: meio[0] > 200 && meio[1] < 140, borda, rodape: !!document.querySelector('#footAv img[src^="data:image/png"]') };
  });
  checa(env.ok && env.w === 256 && env.h === 256, `${largura}: envio não virou PNG 256×256 (${JSON.stringify(env)})`);
  checa(env.topo === 0 && env.meioCor && env.borda > 0, `${largura}: logo cortada ou deformada (${JSON.stringify(env)})`);
  checa(env.rodape, `${largura}: rodapé não mostrou a logo nova`);
  if (largura < 600) {
    const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    checa(sobra <= 1, `${largura}: Configurações → Conta rola na horizontal (${sobra}px)`);
    await pag.screenshot({ path: join(PRINTS, `logo-conta-${largura}.png`) });
  }

  // arquivo que não é imagem: avisa e não grava
  await pag.setInputFiles('input[type=file][onchange^="contaLogoArquivo"]', { name: "nota.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => /^data:image\/png/.test(DB.conta.logo || "")), `${largura}: arquivo de texto apagou a logo`);

  // remover → confirmação → iniciais
  await pag.evaluate(() => contaLogoRemover());
  await pag.click('#uxConfirm [data-a="1"]');
  await pag.waitForTimeout(300);
  const rem = await pag.evaluate(() => ({ logo: DB.conta.logo, img: !!document.querySelector("#footAv img"), txt: (document.querySelector("#footAv .org-av") || {}).textContent || "" }));
  checa(rem.logo === "" && !rem.img && rem.txt.length >= 1, `${largura}: remover não voltou às iniciais (${JSON.stringify(rem)})`);

  // admin: Cadastro do cliente tem o campo, cabeçalho e lista desenham o avatar (sem banco, só o HTML)
  const adm = await pag.evaluate(() => {
    const o = { id: "00000000-0000-4000-8000-000000000001", nome: "Restaurante Demo", status: "ativo", dados: { conta: { restaurante: "Restaurante Demo", logo: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E" }, _cadastro: {} } };
    const h = cadastroHTML(o);
    return { campo: /cadLogoArquivo\('00000000/.test(h) && /Trocar logo/.test(h), av: /class="org-av"/.test(orgAvatar(o, 24)) && /<img/.test(orgAvatar(o, 24)), sem: !/<img/.test(orgAvatar({ nome: "X", dados: { conta: { logo: "javascript:alert(1)" } } }, 24)) };
  });
  checa(adm.campo, `${largura}: Cadastro do cliente sem o campo Logo`);
  checa(adm.av, `${largura}: orgAvatar sem a logo`);
  checa(adm.sem, `${largura}: orgAvatar aceitou logo que não é https nem data:image`);

  // seletor de unidades com avatar (dono com 2 unidades)
  const sel = await pag.evaluate(() => {
    DONO_UNIDADES = [{ id: "u1", nome: "Unidade Centro", status: "ativo", dados: { conta: { restaurante: "Restaurante Demo Centro", logo: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Crect width='10' height='10' fill='%23A48A57'/%3E%3C/svg%3E" } } },
                     { id: "u2", nome: "Unidade Praia", status: "ativo", dados: { conta: { restaurante: "Restaurante Demo Praia" } } }];
    showUnidades();
    const cs = [...document.querySelectorAll(".unidade-card")];
    return { n: cs.length, img: cs[0] && !!cs[0].querySelector(".org-av img"), ini: cs[1] && (cs[1].querySelector(".org-av") || {}).textContent };
  });
  checa(sel.n === 2 && sel.img && sel.ini === "DP", `${largura}: seletor de unidades sem avatar (${JSON.stringify(sel)})`);
  if (largura < 600) await pag.screenshot({ path: join(PRINTS, `logo-unidades-${largura}.png`) });

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("logo: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`logo: ok (prints em ${PRINTS})`);
