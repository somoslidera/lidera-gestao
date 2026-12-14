// Teste do admin editando os dados do cliente (#92): em Painel Lidera → Cadastro do cliente, a seção "Dados do cliente (no app)"
// edita os campos de dados.conta (nome, telefone, CPF, nascimento, CNPJ, tipo de negócio) com acento; Salvar relê o dados e grava só
// o que mudou (não desfaz o que o cliente salvou no meio); o "Administrador da conta" (conta.email) só troca depois de uma
// confirmação que mostra quem perde e quem ganha o acesso total, e só aceita e-mail que tem login ou está na Equipe; o app do
// cliente não ganha nada. Painel Lidera de mentira do preview, em 1280 e 390 px, sem banco.
//
//   python3 ../preview_build.py && node admin-cadastro.mjs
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
const cel = (l) => l < 600;
const sobra = (pag) => pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function abrir(largura, url) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel(largura) ? 844 : 900 }, hasTouch: cel(largura) });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + (url || "/"), { waitUntil: "load" });   // demo: mock por padrão; quem chama passa ?vazio=1 quando quer a base vazia
  await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB);
  await pag.waitForTimeout(2500);
  return { ctx, pag, erros, banco };
}
async function fechar(s, rot) {
  checa(!s.erros.length, `${rot}: erro de JavaScript: ${s.erros[0]}`);
  checa(!s.banco.length, `${rot}: requisição ao Supabase: ${s.banco[0]}`);
  await s.ctx.close();
}
async function admin(largura) {
  const rot = `${largura}`;
  const s = await abrir(largura); const { pag } = s;
  await pag.click("#fsimBtn"); await pag.click("#fsimLidera"); await pag.waitForTimeout(1200);
  await pag.evaluate(() => { adminProjTab = "cadastro"; });
  await pag.locator("#admin_listc > div, #cli_res [data-cli-id]", { hasText: "Restaurante Demo Brasa" }).first().click(); await pag.waitForTimeout(500);
  await pag.evaluate(() => { adminProjTab = "cadastro"; cadSub = "rel"; renderAdminMain(); }); await pag.waitForTimeout(600);
  const id = await pag.evaluate(() => adminSel);
  const ler = () => pag.evaluate((id) => dnAdminLer(id).then((d) => d.conta), id);
  const toastTxt = () => pag.evaluate(() => { const t = document.querySelector("#toastRoot"); return t ? t.textContent : ""; });

  // a seção existe, preenchida com o que o dono tem em Configurações → Conta
  const v = await pag.evaluate(() => { const g = (k) => (document.querySelector(`#cadcli_dados [data-cadcli="${k}"]`) || {}).value;
    return { titulo: /Dados do cliente \(no app\)/.test((document.getElementById("cadcli_dados") || {}).textContent || ""), nome: g("nome"), tel: g("telefone"), cpf: g("cpf"), nasc: g("nascimento"), cnpj: g("cnpj"), tipo: g("tipoNegocio"),
      email: (document.getElementById("cadcli_email") || {}).value, salvar: !document.querySelector("[data-cadcli-salvar]").disabled, campos: document.querySelectorAll("#cadcli_dados [data-cadcli]").length }; });
  checa(v.titulo && v.campos === 6 && v.nome === "Sócio 1" && v.tel === "(11) 90000-0000" && v.cpf && v.nasc === "1985-05-20" && v.cnpj && v.tipo === "Hamburgueria" && v.email === "dono@exemplo.com", `${rot}: seção Dados do cliente (${JSON.stringify(v)})`);
  checa(!v.salvar, `${rot}: Salvar ligado sem ninguém mexer`);
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral (${await sobra(pag)}px)`);
  await pag.screenshot({ path: join(PRINTS, `admin-cadastro-${largura}.png`) });

  // edita com acento; no meio, o cliente muda o telefone e o CNPJ no app dele
  const campo = (k) => pag.locator(`#cadcli_dados [data-cadcli="${k}"]`);
  await campo("nome").fill("José Conceição D'Ávila"); await campo("cpf").fill("111.222.333-44"); await campo("tipoNegocio").selectOption("Pizzaria");
  checa(await pag.evaluate(() => !document.querySelector("[data-cadcli-salvar]").disabled && /não salvas/.test(document.querySelector("[data-cadcli-st]").textContent)), `${rot}: não marcou alterações não salvas`);
  await pag.evaluate((id) => orgDadosAplicar(id, (d) => { d.conta.telefone = "(51) 98888-7777"; d.conta.cnpj = "99.888.777/0001-66"; d.conta.whatsapp = "51 97777-0000"; return true; }), id);
  await pag.click("[data-cadcli-salvar]"); await pag.waitForTimeout(500);
  const c1 = await ler();
  checa(c1.nome === "José Conceição D'Ávila" && c1.cpf === "111.222.333-44" && c1.tipoNegocio === "Pizzaria", `${rot}: não gravou o que a Lidera mudou (${JSON.stringify(c1)})`);
  checa(c1.telefone === "(51) 98888-7777" && c1.cnpj === "99.888.777/0001-66" && c1.whatsapp === "51 97777-0000", `${rot}: apagou o que o cliente salvou no meio (${JSON.stringify(c1)})`);
  checa(c1.email === "dono@exemplo.com" && c1.nascimento === "1985-05-20", `${rot}: mexeu no que não foi editado (${JSON.stringify(c1)})`);
  checa(await pag.evaluate(() => document.querySelector("[data-cadcli-salvar]").disabled), `${rot}: continua "não salvo" depois de gravar`);

  // administrador: e-mail inválido, e-mail sem login nem Equipe, cancelar, e a troca confirmada
  const email = pag.locator("#cadcli_email");
  await email.fill("nao-e-email"); await pag.click("#cadcli_trocar"); await pag.waitForTimeout(300);
  checa(!(await pag.locator("#modalRoot .modal-overlay").count()) && /e-mail válido/.test(await toastTxt()), `${rot}: e-mail inválido abriu a confirmação`);
  await email.fill("desconhecido@exemplo.com"); await pag.click("#cadcli_trocar"); await pag.waitForTimeout(400);
  checa(!(await pag.locator("#modalRoot .modal-overlay").count()) && /não tem login/.test(await toastTxt()) && (await ler()).email === "dono@exemplo.com", `${rot}: aceitou e-mail sem login nem Equipe`);
  await email.fill("gerente@exemplo.com"); await pag.click("#cadcli_trocar"); await pag.waitForTimeout(400);
  const m = await pag.evaluate(() => (document.querySelector("#modalRoot .modal-overlay") || {}).textContent || "");
  checa(/Perde o acesso total/.test(m) && /dono@exemplo\.com/.test(m) && /Ganha o acesso total/.test(m) && /gerente@exemplo\.com/.test(m), `${rot}: a confirmação não mostra quem perde e quem ganha (${m.slice(0, 200)})`);
  await pag.screenshot({ path: join(PRINTS, `admin-cadastro-confirma-${largura}.png`) });
  await pag.locator("#modalRoot .modal-foot button", { hasText: "Cancelar" }).click(); await pag.waitForTimeout(300);
  checa((await ler()).email === "dono@exemplo.com", `${rot}: Cancelar trocou o administrador`);
  await pag.click("#cadcli_trocar"); await pag.waitForTimeout(400);
  await pag.click("#cadcli_conf"); await pag.waitForTimeout(500);
  const c2 = await ler();
  checa(c2.email === "gerente@exemplo.com" && c2.nome === "José Conceição D'Ávila" && c2.telefone === "(51) 98888-7777", `${rot}: troca do administrador (${JSON.stringify(c2)})`);
  checa(await pag.evaluate(() => document.getElementById("cadcli_email").value === "gerente@exemplo.com"), `${rot}: o campo do administrador não acompanhou`);

  // o app do cliente (DB do preview) não foi tocado
  checa(await pag.evaluate(() => DB.conta.restaurante === "Lidera Food" && DB.conta.email !== "gerente@exemplo.com"), `${rot}: o app aberto mudou`);
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral depois das edições (${await sobra(pag)}px)`);
  await fechar(s, rot);
}

for (const l of [1280, 390]) await admin(l);
await nav.close();
srv.close();
if (falhas.length) { console.error("admin-cadastro: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`admin-cadastro: ok (prints em ${PRINTS})`);
