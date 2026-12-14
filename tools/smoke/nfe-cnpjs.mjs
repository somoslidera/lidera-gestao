// Teste da NF-e com mais de um CNPJ por restaurante (#320), com a nfe-sync de mentira do preview (tools/preview_mock.js):
// - ?nfe=2: a caixa "Notas recebidas da Sefaz" mostra de qual CNPJ é cada nota e filtra por CNPJ; o cartão em
//   Parâmetros › Estoque e PDV lista os dois CNPJs, adiciona um terceiro com confirmação (sem mexer nos outros) e
//   liga/desliga um CNPJ só.
// - ?nfe=1: com um CNPJ só, nada muda para quem já usa (sem filtro, sem etiqueta de CNPJ, sem selo "principal").
// Em 390 px (toque) e 1280 px, sem rolagem lateral, sem erro de JS e sem chamar o banco.
//
//   python3 ../preview_build.py && node nfe-cnpjs.mjs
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
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });

const semLateral = (pag) => pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
async function abrirLancamentos(pag) {
  await pag.evaluate(() => { go("financeiro"); finTab = "lanc"; if (typeof lancAba !== "undefined") lancAba = "novo"; viewFinanceiro(); });
  await pag.waitForSelector("#nfeInbox", { timeout: 8000 });
  await pag.waitForFunction(() => !/Consultando/.test(document.getElementById("nfeInbox").textContent), null, { timeout: 8000 });
}
async function abrirParametros(pag) {
  await pag.evaluate(() => { go("financeiro"); prmIr("estoque"); });
  await pag.waitForSelector("#nfeCard .nfe-cnpj", { timeout: 8000 });
}
const linhasNota = (pag) => pag.$$eval("#nfeInbox button", (bs) => bs.filter((b) => /Revisar e lançar/.test(b.textContent)).length);

async function rodar(largura) {
  const mob = largura < 600, rot = largura + " px";
  for (const modo of ["2", "1", "1&nfeantiga=1"]) {
    const ctx = await nav.newContext(mob ? { viewport: { width: largura, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: largura, height: 900 } });
    const pag = await ctx.newPage();
    const erros = [], banco = [];
    pag.on("pageerror", (e) => erros.push(String(e)));
    pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
    await pag.goto(BASE + "/?nfe=" + modo, { waitUntil: "load" });   // demo: mock (padrão do preview) + nfe-sync de mentira
    await pag.waitForFunction(() => typeof DB !== "undefined" && DB && DB.fin && DB.fin.nfeSefaz === true && !!window.__MOCK_NFE, null, { timeout: 15000 });
    const r = `${rot} ?nfe=${modo}`;

    // ---------- caixa de notas ----------
    await abrirLancamentos(pag);
    const cx = await pag.evaluate(() => { const el = document.getElementById("nfeInbox"); const f = document.getElementById("nfeFiltroCnpj");
      return { filtro: f ? [...f.querySelectorAll("button")].map((b) => b.textContent.replace(/\s+/g, " ").trim()) : null, txt: el.textContent }; });
    if (modo === "2") {
      checa(cx.filtro && cx.filtro.length === 3, `${r}: filtro por CNPJ deveria ter 3 botões (${JSON.stringify(cx.filtro)})`);
      checa(cx.filtro && /Todos os CNPJs 6/.test(cx.filtro[0]) && cx.filtro.some((t) => /^Delivery 2$/.test(t)) && cx.filtro.some((t) => /CNPJ 11\.222\.333\/0001-81 4/.test(t)), `${r}: contagem do filtro errada (${JSON.stringify(cx.filtro)})`);
      checa(/Delivery/.test(cx.txt) && /CNPJ 11\.222\.333\/0001-81/.test(cx.txt), `${r}: as notas deveriam dizer de qual CNPJ são`);
      checa((await linhasNota(pag)) === 5, `${r}: deveriam aparecer as 5 notas novas dos dois CNPJs (${await linhasNota(pag)})`);
      await pag.locator("#nfeFiltroCnpj button", { hasText: "Delivery" }).click();
      checa((await linhasNota(pag)) === 2, `${r}: filtro Delivery deveria deixar 2 notas (${await linhasNota(pag)})`);
      checa(await pag.evaluate(() => document.querySelector("#nfeFiltroCnpj button.on").textContent.includes("Delivery")), `${r}: o botão Delivery deveria ficar marcado`);
      checa(await semLateral(pag), `${r}: rolagem lateral na caixa de notas`);
      if (mob) { await pag.locator("#nfeInbox").scrollIntoViewIfNeeded(); await pag.locator("#nfeInbox").screenshot({ path: join(PRINTS, "nfe-cnpjs-caixa-390.png") }); }
      await pag.locator("#nfeFiltroCnpj button", { hasText: "Todos" }).click();
      checa((await linhasNota(pag)) === 5, `${r}: "Todos os CNPJs" deveria voltar às 5 notas`);
    } else {
      checa(cx.filtro === null, `${r}: com um CNPJ só não deveria haver filtro por CNPJ`);
      checa(!/CNPJ 11\.222/.test(cx.txt), `${r}: com um CNPJ só as notas não deveriam ganhar etiqueta de CNPJ`);
      checa((await linhasNota(pag)) === 3, `${r}: deveriam aparecer as 3 notas novas (${await linhasNota(pag)})`);
    }

    // ---------- cartão em Parâmetros › Estoque e PDV ----------
    await abrirParametros(pag);
    const card = () => pag.evaluate(() => ({ linhas: [...document.querySelectorAll("#nfeCard .nfe-cnpj")].map((d) => ({ cnpj: d.dataset.cnpj, txt: d.textContent.replace(/\s+/g, " ") })),
      tit: document.getElementById("nfe_form_tit").textContent, ro: document.getElementById("nfe_cnpj").readOnly, cnpj: document.getElementById("nfe_cnpj").value, add: !!document.getElementById("nfe_add") }));
    let c = await card();
    if (modo === "2") {
      checa(c.linhas.length === 2, `${r}: o cartão deveria listar 2 CNPJs (${c.linhas.length})`);
      checa(/principal/.test(c.linhas[0].txt) && !/principal/.test(c.linhas[1].txt) && /Delivery/.test(c.linhas[1].txt), `${r}: o 1º CNPJ é o principal e o 2º mostra o apelido (${JSON.stringify(c.linhas.map((l) => l.txt.slice(0, 80)))})`);
      checa(/Editar o CNPJ 11\.222\.333\/0001-81/.test(c.tit) && c.ro, `${r}: o formulário abre no principal, com o CNPJ travado (${c.tit} ro=${c.ro})`);
      if (mob) { await pag.locator("#nfeCard").scrollIntoViewIfNeeded(); await pag.locator("#nfeCard").screenshot({ path: join(PRINTS, "nfe-cnpjs-cartao-390.png") }); }
      // editar o segundo
      await pag.locator('#nfeCard .nfe-cnpj[data-cnpj="44555666000177"] button', { hasText: "Editar" }).click();
      c = await card();
      checa(/Editar o CNPJ 44\.555\.666\/0001-77/.test(c.tit) && c.ro && (await pag.inputValue("#nfe_apelido")) === "Delivery", `${r}: Editar deveria trazer o 2º CNPJ para o formulário (${c.tit})`);
      // adicionar um terceiro: pergunta antes e não mexe nos outros
      await pag.locator("#nfe_add").click();
      c = await card();
      checa(!c.ro && c.cnpj === "" && /Adicionar outro CNPJ/.test(c.tit), `${r}: "Adicionar outro CNPJ" deveria abrir o formulário vazio (${JSON.stringify({ ro: c.ro, cnpj: c.cnpj, tit: c.tit })})`);
      await pag.fill("#nfe_cnpj", "77.888.999/0001-55");
      await pag.fill("#nfe_apelido", "Filial");
      await pag.locator("#nfe_salvar").click();
      await pag.waitForSelector("#uxConfirm", { timeout: 4000 });
      const conf = await pag.textContent("#uxConfirm");
      checa(/Adicionar o CNPJ 77\.888\.999\/0001-55/.test(conf) && /continuam recebendo as notas como hoje/.test(conf), `${r}: a confirmação deveria dizer que os outros CNPJs não mudam (${conf})`);
      await pag.locator('#uxConfirm [data-a="1"]').click();
      await pag.waitForFunction(() => document.querySelectorAll("#nfeCard .nfe-cnpj").length === 3, null, { timeout: 5000 });
      c = await card();
      const novo = c.linhas.find((l) => l.cnpj === "77888999000155");
      checa(novo && /desligada/.test(novo.txt) && /sem certificado/.test(novo.txt) && /Filial/.test(novo.txt), `${r}: CNPJ novo sem certificado deveria entrar desligado (${novo && novo.txt.slice(0, 120)})`);
      checa(/ligada/.test(c.linhas[0].txt) && !/desligada/.test(c.linhas[0].txt) && /ponteiro NSU 4264/.test(c.linhas[0].txt), `${r}: o CNPJ principal não pode mudar ao adicionar outro (${c.linhas[0].txt.slice(0, 160)})`);
      // desligar só o Delivery
      await pag.locator('#nfeCard .nfe-cnpj[data-cnpj="44555666000177"] button', { hasText: "Desligar" }).click();
      await pag.waitForFunction(() => /desligada/.test(document.querySelector('#nfeCard .nfe-cnpj[data-cnpj="44555666000177"]').textContent), null, { timeout: 5000 });
      c = await card();
      checa(!/desligada/.test(c.linhas[0].txt), `${r}: desligar o Delivery não pode desligar o principal`);
      checa(await pag.evaluate(() => DB.fin.nfeSefaz === true), `${r}: a caixa de notas continua ligada com outro CNPJ ligado`);
    } else if (modo === "1") {
      checa(c.linhas.length === 1 && !/principal/.test(c.linhas[0].txt), `${r}: com um CNPJ, uma linha e sem selo "principal" (${JSON.stringify(c.linhas.map((l) => l.txt.slice(0, 80)))})`);
      checa(c.add && c.ro && /Editar o CNPJ 11\.222\.333\/0001-81/.test(c.tit), `${r}: com um CNPJ, o formulário edita ele (CNPJ travado) e há "Adicionar outro CNPJ"`);
    } else {
      // nfe-sync antiga ainda no ar (entre o merge e o deploy): "adicionar outro" trocaria o CNPJ existente, então não aparece
      checa(c.linhas.length === 1 && !c.add && c.ro, `${r}: com a função antiga não pode haver "Adicionar outro CNPJ" e o CNPJ fica travado (${JSON.stringify({ add: c.add, ro: c.ro })})`);
      const antes = await pag.evaluate(() => window.__MOCK_NFE({ acao: "status", orgId: "preview" }).data.cfg.cnpj);
      await pag.evaluate(() => { const i = document.getElementById("nfe_cnpj"); i.readOnly = false; i.value = "77.888.999/0001-55"; });
      await pag.locator("#nfe_salvar").click();
      await pag.waitForTimeout(400);
      const depois = await pag.evaluate(() => window.__MOCK_NFE({ acao: "status", orgId: "preview" }).data.cfg.cnpj);
      checa(antes === depois && !(await pag.$("#uxConfirm")), `${r}: com a função antiga, salvar outro CNPJ não pode chegar ao servidor (${antes} → ${depois})`);
    }
    checa(await semLateral(pag), `${r}: rolagem lateral no cartão de NF-e`);
    checa(!erros.length, `${r}: erro de JavaScript: ${erros.join(" | ")}`);
    checa(!banco.length, `${r}: chamou o banco: ${banco.slice(0, 3).join(" ")}`);
    await ctx.close();
  }
}
for (const l of [390, 1280]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.log("nfe-cnpjs: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`nfe-cnpjs: ok (prints em ${PRINTS})`);
