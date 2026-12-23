// Teste do cofre de acessos (/enviar/): a página pública que recebe chave de API, acesso a banco ou certificado
// por link (em vez de WhatsApp) e a tela do admin. Sem banco, as duas páginas entram sozinhas no modo demonstração.
// Confere, em 390 px (com toque) e 1280 px: o link abre com o nome do restaurante; o token sai da barra de endereço;
// os 4 tipos montam os campos; campo secreto começa escondido e o "ver" alterna; obrigatório vazio avisa; o envio
// limpa a tela e mostra o recibo; o certificado mostra a validade; no admin, segredo nunca aparece (só "🔒 secreto"),
// gerar link mostra a URL e "Mandar para o cofre" muda o status. Sem rolagem lateral.
//
//   python3 ../preview_build.py && node enviar.mjs
import { chromium, devices } from "playwright";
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
const SEGREDO = "tk_live_NAO_PODE_APARECER_123";
const semLateral = (pag) => pag.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const [nome, ctxOpts] of [["390", { ...devices["iPhone 13"], viewport: { width: 390, height: 844 } }], ["1280", { viewport: { width: 1280, height: 900 } }]]) {
  const ctx = await nav.newContext(ctxOpts);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));

  // --- página pública ---
  await pag.goto(`${BASE}/enviar/#t=${"a".repeat(43)}`); // demo: modo demonstração da página /enviar/ (sem banco, host trocado pelo preview_build)
  await pag.waitForSelector("#form:not(.oculto)");
  checa((await pag.textContent("#para")).includes("Restaurante Demo"), `${nome}: não mostrou o restaurante do link`);
  checa(!(await pag.evaluate(() => location.hash)), `${nome}: o token ficou na barra de endereço`);
  checa(await semLateral(pag), `${nome}: rolagem lateral na escolha do tipo`);
  await pag.screenshot({ path: join(PRINTS, `enviar-tipos-${nome}.png`), fullPage: true });

  for (const tipo of ["api", "banco", "certificado", "outro"]) {
    await pag.click(`.tipo[data-tipo="${tipo}"]`);
    checa(await pag.isVisible("#campos"), `${nome}/${tipo}: campos não apareceram`);
    checa((await pag.getAttribute(`.tipo[data-tipo="${tipo}"]`, "aria-pressed")) === "true", `${nome}/${tipo}: tipo não ficou marcado`);
    checa(await semLateral(pag), `${nome}/${tipo}: rolagem lateral`);
  }

  // nenhum campo pode receber o login salvo do navegador (o Chrome colou a senha do site num teste em produção)
  for (const tipo of ["api", "banco", "certificado", "outro"]) {
    await pag.click(`.tipo[data-tipo="${tipo}"]`);
    const ruins = await pag.evaluate(() => [...document.querySelectorAll("#campos input")].filter((i) => i.type !== "file" && i.type !== "checkbox")
      .filter((i) => (i.type === "password" ? i.autocomplete !== "new-password" : !["off", "new-password"].includes(i.autocomplete))).map((i) => i.id || i.className));
    checa(!ruins.length, `${nome}/${tipo}: campo aceita preenchimento automático do navegador: ${ruins.join(", ")}`);
  }

  // API: obrigatório vazio avisa; secreto escondido e "ver" alterna
  await pag.click('.tipo[data-tipo="api"]');
  await pag.click("#enviar");
  checa((await pag.textContent("#msg")).includes("Preencha"), `${nome}: envio vazio não avisou`);
  await pag.fill("#c_sistema", "PDV Exemplo");
  await pag.fill("#c_ident", "12345");
  await pag.fill("#c_chave", SEGREDO);
  checa((await pag.getAttribute("#c_chave", "type")) === "password", `${nome}: a chave não começa escondida`);
  await pag.click('[data-olho="c_chave"]');
  checa((await pag.getAttribute("#c_chave", "type")) === "text", `${nome}: o "ver" não mostrou a chave`);
  await pag.click('[data-olho="c_chave"]');
  const olho = await pag.locator('[data-olho="c_chave"]').boundingBox();
  checa(olho && olho.width >= 44 && olho.height >= 44, `${nome}: área de toque do "ver" menor que 44 px`);
  await pag.click("#mais");
  checa((await pag.locator(".extra").count()) === 1, `${nome}: "+ Outro campo" não acrescentou`);
  await pag.setInputFiles("#arquivo", { name: "tela.png", mimeType: "image/png", buffer: Buffer.from("89504e47", "hex") });
  await pag.waitForSelector("#lista li");
  await pag.screenshot({ path: join(PRINTS, `enviar-api-${nome}.png`), fullPage: true });
  await pag.click("#enviar");
  await pag.waitForSelector("#feito:not(.oculto)");
  checa(!(await pag.evaluate((s) => [...document.querySelectorAll("input")].some((i) => i.value === s), SEGREDO)), `${nome}: a chave ficou num campo depois de enviar`);
  await pag.screenshot({ path: join(PRINTS, `enviar-feito-${nome}.png`), fullPage: true });

  // certificado: o botão cabe no cartão; aceita .pfx e também .crt + .key; mostra a validade
  await pag.click("#outro");
  await pag.click('.tipo[data-tipo="certificado"]');
  const bt = await pag.locator("#cert_btn").boundingBox(), card = await pag.locator("#campos").boundingBox();
  checa(bt && card && bt.x >= card.x && bt.x + bt.width <= card.x + card.width + 0.5, `${nome}: o botão do certificado passa da borda do cartão`);
  const aceita = await pag.getAttribute("#cert_arq", "accept");
  for (const ext of [".pfx", ".p12", ".pem", ".crt", ".cer", ".key"]) checa(aceita.includes(ext), `${nome}: o campo do certificado não aceita ${ext}`);
  await pag.setInputFiles("#cert_arq", { name: "certificado.pfx", mimeType: "application/x-pkcs12", buffer: Buffer.from("3082", "hex") });
  await pag.waitForSelector("#cert_msg .aviso.info");
  checa((await pag.textContent("#cert_msg")).includes("senha"), `${nome}: .pfx sem senha não pediu a senha`);
  await pag.fill("#c_senha", "senha-certa");
  await pag.locator("#c_senha").dispatchEvent("change");
  await pag.waitForSelector("#cert_msg .aviso.ok");
  checa((await pag.textContent("#cert_msg")).includes("válido até"), `${nome}: certificado sem a validade`);
  await pag.screenshot({ path: join(PRINTS, `enviar-cert-${nome}.png`), fullPage: true });
  // troca por .crt + .key (sem senha): vale também
  await pag.click('[data-tiracert="0"]');
  await pag.fill("#c_senha", "");
  await pag.setInputFiles("#cert_arq", [
    { name: "certificado.crt", mimeType: "application/x-x509-ca-cert", buffer: Buffer.from("2d2d2d2d2d", "hex") },
    { name: "chave.key", mimeType: "application/octet-stream", buffer: Buffer.from("2d2d2d2d2d", "hex") },
  ]);
  await pag.waitForSelector("#cert_msg .aviso.ok");
  checa((await pag.locator("#cert_lista li").count()) === 2, `${nome}: .crt + .key não listou os 2 arquivos`);
  checa(!(await pag.textContent("#cert_msg")).includes("sem a chave"), `${nome}: .crt + .key avisou que falta a chave`);
  await pag.click("#enviar");
  await pag.waitForSelector("#feito:not(.oculto)");

  // --- admin ---
  await pag.goto(`${BASE}/enviar/admin.html`); // demo: modo demonstração da página /enviar/admin.html (sem banco)
  await pag.waitForSelector("#app:not(.oculto)");
  await pag.waitForSelector(".env");
  const txtAdmin = await pag.innerText("body");
  checa(txtAdmin.includes("🔒 secreto"), `${nome}: admin não marcou o campo secreto`);
  checa((await pag.locator(".env").count()) === 3, `${nome}: admin não listou os 3 envios da demonstração`);
  // nome de anexo secreto nunca aparece (o cliente pode ter posto a senha no nome): só extensão e tamanho
  checa(!/senha999|fictícia123|SENHA-fict/i.test(txtAdmin), `${nome}: admin mostrou o nome do arquivo secreto`);
  checa(/arquivo secreto \.pfx · 6 KB/.test(txtAdmin) && /arquivo secreto \.p12 · 5 KB/.test(txtAdmin), `${nome}: anexo secreto sem "extensão · tamanho"`);
  // certificado: o nome no cofre é automático (sem campo de prefixo); nome que já existe pede confirmação e, recusada, não grava
  checa((await pag.locator('#px_e3').count()) === 0 && (await pag.locator("#px_e1").count()) === 1, `${nome}: prefixo digitável só deveria existir fora do certificado`);
  let confirmou = "";
  pag.once("dialog", async (d) => { confirmou = d.message(); await d.dismiss(); });
  await pag.click('[data-cofre="e3"]');
  await pag.waitForFunction(() => document.querySelector("#res_e3 .res.err"));
  checa(/SOBRESCRITOS/.test(confirmou) && confirmou.includes("CERT_A1_RESTAURANTE_DEMO_00000000_PFX_B64"), `${nome}: não pediu confirmação com os nomes`);
  checa(!(await pag.locator('.env:has(#res_e3) .tag.no_cofre').count()), `${nome}: gravou mesmo recusando a confirmação`);
  checa(await semLateral(pag), `${nome}: rolagem lateral no admin`);
  await pag.selectOption("#org", "demo");
  await pag.fill("#rotulo", "PDV Exemplo");
  await pag.click("#gerar");
  await pag.waitForSelector("#novo:not(.oculto) #novo_url");
  checa((await pag.textContent("#novo_url")).includes("#t="), `${nome}: link gerado sem o token`);
  await pag.click('[data-cofre="e1"]');
  await pag.waitForFunction(() => document.querySelector(".env .tag.no_cofre") && document.querySelectorAll(".tag.no_cofre").length === 2);
  checa(await semLateral(pag), `${nome}: rolagem lateral no admin depois do cofre`);
  await pag.screenshot({ path: join(PRINTS, `enviar-admin-${nome}.png`), fullPage: true });

  // destino configurado (padrão da demonstração): sem a faixa; "Conferir" devolve só contagens
  checa(!(await pag.isVisible("#aviso_destino")), `${nome}: faixa de destino aparece com o destino configurado`);
  await pag.click("#conferir");
  await pag.waitForFunction(() => document.querySelector("#conf_res").textContent.length > 0);
  const conf = await pag.textContent("#conf_res");
  checa(/arquivo\(s\) no armazenamento/.test(conf) && /destino configurado/.test(conf), `${nome}: "Conferir" sem as contagens: ${conf}`);
  checa(!conf.includes(SEGREDO), `${nome}: "Conferir" mostrou um valor`);
  // sem destino: a faixa avisa antes de alguém gerar link
  await pag.goto(`${BASE}/enviar/admin.html?semdestino=1`); // demo: modo demonstração do admin, simulando a função sem o Infisical configurado
  await pag.waitForSelector("#app:not(.oculto)");
  await pag.waitForSelector(".env");
  checa(await pag.isVisible("#aviso_destino"), `${nome}: sem destino configurado, a faixa não apareceu`);
  checa(await semLateral(pag), `${nome}: rolagem lateral com a faixa de destino`);
  await pag.screenshot({ path: join(PRINTS, `enviar-admin-semdestino-${nome}.png`), fullPage: true });

  checa(!erros.length, `${nome}: erro de JS: ${erros.join(" | ")}`);
  await ctx.close();
}

await nav.close();
srv.close();
if (falhas.length) { console.log("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("enviar: ok");
