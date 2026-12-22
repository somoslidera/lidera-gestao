// Teste de Configurações → Dados do negócio (#104): o rodapé do menu não tem mais "Editar dados do negócio"; a engrenagem ao
// lado do nome da organização (44 px no celular) abre Configurações já na aba nova; as 16 perguntas da antiga anamnese são
// seções de uma página (sem slides), preenchidas com o restaurante fictício; Salvar por seção grava só o que mudou (o
// restante da Folha que outra pessoa mexeu fica), espelha em Custos Fixos e acrescenta/apaga registros de lista; nada abre
// sozinho no primeiro acesso (base vazia); membro sem Configurações não vê a engrenagem; no Painel Lidera de mentira,
// Cadastro → Dados do negócio abre o cliente preenchido e grava só a seção, sem desfazer o que mudou no meio.
// Sem rolagem lateral, sem erro de JS e sem chamada ao banco, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node dados-negocio.mjs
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
const sec = (pag, id) => pag.locator(`#dn_${id}`);
// vai para a seção pela navegação de verdade (lista ao lado no computador, subabas no celular): só a seção ativa aparece (#108)
async function ir(pag, id) {
  const rail = pag.locator(`.dn-rail a[data-dn-rail="${id}"]`);
  if (await rail.isVisible()) await rail.click(); else await pag.locator(`.dn-subabas button[data-aba="${id}"]`).click();
  await pag.waitForTimeout(150);
}
async function digitar(pag, sel, txt) { const m = /#dn_([\w-]+)/.exec(sel); if (m) await ir(pag, m[1]); const l = pag.locator(sel).first(); await l.click(); await l.fill(""); await l.type(txt, { delay: 5 }); }

async function app(largura) {
  const rot = `${largura} app`;
  const s = await abrir(largura); const { pag } = s;

  // primeiro acesso: nada abre sozinho
  checa(await pag.evaluate(() => typeof abrirWizard === "undefined" && !document.getElementById("wizScreen")), `${rot}: o assistente de 16 passos ainda existe`);

  // rodapé numa linha só: logo · nome (clicáveis) · sair; sem engrenagem nem "Seu Restaurante"
  if (cel(largura)) { await pag.evaluate(() => toggleSidebar(true)); await pag.waitForTimeout(400); }
  const linha = () => pag.evaluate(() => {
    const f = document.querySelector("#sidebar .side-foot"), b = document.getElementById("footCfg"), n = document.getElementById("footName"), a = document.querySelector("#footAv .org-av"), x = f.querySelector(".side-sair");
    const rf = f.getBoundingClientRect(), rb = b && b.getBoundingClientRect(), rn = n && n.getBoundingClientRect(), ra = a && a.getBoundingClientRect(), rx = x && x.getBoundingClientRect();
    const meio = (r) => r.top + r.height / 2;
    return { antigo: /Editar dados do neg|Seu Restaurante/.test(f.textContent), engr: !!f.querySelector(".foot-cfg"), bloco: !!(b && b.offsetParent && b.contains(n) && a && b.contains(a)),
      nome: n && n.textContent, vazio: !!(n && n.classList.contains("foot-vazio")),
      mesmaLinha: !!(ra && rn && rx && Math.abs(meio(ra) - meio(rx)) < 12 && Math.abs(meio(rn) - meio(rx)) < 12 && ra.right <= rn.left + 1 && rn.right <= rx.left + 1),
      dentro: !!(rx && rb && rx.right <= rf.right + 0.5 && rb.left >= rf.left - 0.5), cortado: !!(n && n.scrollWidth > n.clientWidth + 1 && n.textContent.length < 20) };
  });
  const pe = await linha();
  checa(!pe.antigo && !pe.engr, `${rot}: rodapé com engrenagem, botão antigo ou "Seu Restaurante" (${JSON.stringify(pe)})`);
  checa(pe.bloco && pe.mesmaLinha && pe.dentro && !pe.cortado, `${rot}: rodapé fora de uma linha só logo · nome · sair (${JSON.stringify(pe)})`);
  checa(pe.nome && pe.nome !== "Completar cadastro" && !pe.vazio, `${rot}: restaurante com nome mostrou "${pe.nome}"`);
  const g = await pag.locator("#footCfg").boundingBox();
  if (cel(largura)) checa(g && g.height >= 44, `${rot}: bloco do restaurante com menos de 44 px (${g && g.width}×${g && g.height})`);
  const foot = await pag.$("#sidebar .side-foot"); if (foot) await foot.screenshot({ path: join(PRINTS, `dados-negocio-rodape-${largura}.png`) });
  // sem nome: "Completar cadastro" em destaque, também no escuro
  const nomeAntes = await pag.evaluate(() => { const v = DB.conta.restaurante, o = (typeof ORG !== "undefined" && ORG) ? ORG.nome : undefined; DB.conta.restaurante = ""; if (o !== undefined) ORG.nome = ""; renderFoot(); window.__foot = { v, o }; return v; });
  const pv = await linha();
  checa(pv.nome === "Completar cadastro" && pv.vazio && pv.mesmaLinha, `${rot}: organização sem nome (${JSON.stringify(pv)})`);
  if (foot) await foot.screenshot({ path: join(PRINTS, `dados-negocio-rodape-semnome-${largura}.png`) });
  await pag.evaluate(() => { document.body.classList.add("dark"); }); await pag.waitForTimeout(150);
  if (foot) await foot.screenshot({ path: join(PRINTS, `dados-negocio-rodape-semnome-escuro-${largura}.png`) });
  await pag.evaluate(() => { document.body.classList.remove("dark"); DB.conta.restaurante = window.__foot.v; if (window.__foot.o !== undefined) ORG.nome = window.__foot.o; renderFoot(); });
  checa(nomeAntes !== undefined, `${rot}: não leu o nome antes de esvaziar`);
  // teclado: Enter no bloco abre os Dados do negócio
  await pag.evaluate(() => { go("dashboard"); }); await pag.waitForTimeout(250);
  if (cel(largura)) { await pag.evaluate(() => toggleSidebar(true)); await pag.waitForTimeout(400); }
  await pag.focus("#footCfg"); await pag.keyboard.press("Enter"); await pag.waitForTimeout(400);
  checa(await pag.evaluate(() => current === "conta" && contaTab === "negocio"), `${rot}: Enter no bloco do restaurante não abriu os Dados do negócio`);
  await pag.evaluate(() => { go("dashboard"); }); await pag.waitForTimeout(250);
  if (cel(largura)) { await pag.evaluate(() => toggleSidebar(true)); await pag.waitForTimeout(400); }

  // clique no logo/nome abre Configurações → Dados do negócio, com as 16 seções
  await pag.click("#footName"); await pag.waitForTimeout(400);
  const pg = await pag.evaluate(() => ({ tela: current, aba: contaTab, n: document.querySelectorAll("#view .dn-sec").length, on: (document.querySelector("#view .pill-filter button.on") || {}).textContent, slides: !!document.querySelector(".wiz-prog,.wiz-foot"), gaveta: document.getElementById("sidebar").classList.contains("open"), hash: location.hash }));
  checa(pg.tela === "conta" && pg.aba === "negocio" && pg.on === "Dados do negócio", `${rot}: a engrenagem não abriu Configurações → Dados do negócio (${JSON.stringify(pg)})`);
  checa(pg.n === 16 && !pg.slides, `${rot}: esperava 16 seções numa página, sem slides (${pg.n})`);
  if (cel(largura)) checa(!pg.gaveta, `${rot}: a gaveta do menu ficou aberta por cima da página`);
  checa(pg.hash === "#/configuracoes/dados-do-negocio", `${rot}: endereço ${pg.hash}`);

  // preenchida com o restaurante fictício (o que a anamnese gravou aparece)
  const vals = await pag.evaluate(() => {
    const v = (p) => { const e = document.querySelector(`#view [data-p="${p}"]`); return e ? e.value : null; };
    const subs = (id) => document.querySelectorAll(`#dn_${id} .wiz-sub`).length;
    return { aluguel: v("fin.imovel.aluguel"), energia: v("fin.utilidades.energia"), whats: v("conta.whatsapp"), tipo: v("conta.tipoNegocio"), socios: subs("socios"), funcs: subs("funcionarios"), equip: subs("equipamentos"), mkt: subs("marketing"), mp: subs("marketplaces"), op: subs("cartao"), fixos: subs("outros-fixos"),
      salvar: [...document.querySelectorAll("#view [data-dn-salvar]")].filter((b) => !b.disabled).length, calc: (document.querySelector("#dn_socios .wiz-calc") || {}).textContent || "" };
  });
  checa(vals.aluguel === "6.500,00" && vals.energia === "2.800,00" && vals.whats === "51 90000-0000" && vals.tipo === "Buffet / por quilo", `${rot}: campos sem os dados fictícios (${JSON.stringify(vals)})`);
  checa(vals.socios === 1 && vals.funcs === 8 && vals.equip === 2 && vals.mkt === 2 && vals.mp === 1 && vals.op === 1 && vals.fixos >= 4, `${rot}: listas sem os dados fictícios (${JSON.stringify(vals)})`);
  checa(vals.salvar === 0, `${rot}: seção aparece com alteração sem ninguém mexer (${vals.salvar})`);
  checa(/Líquido/.test(vals.calc), `${rot}: o cálculo do pró-labore sumiu`);
  checa(await sobra(pag) <= 1, `${rot}: Dados do negócio rola na horizontal (${await sobra(pag)}px)`);
  await pag.screenshot({ path: join(PRINTS, `dados-negocio-pagina-${largura}.png`) });
  await ir(pag, "imovel");
  await pag.screenshot({ path: join(PRINTS, `dados-negocio-imovel-${largura}.png`) });

  // ir para a seção
  await ir(pag, "veiculos");
  checa(await pag.evaluate(() => { const b = document.getElementById("dn_veiculos"), r = b.getBoundingClientRect(); return b.classList.contains("dn-ativa") && r.height > 0 && r.top < innerHeight; }), `${rot}: a navegação não levou a Veículos`);

  // editar sem salvar: o DB não muda; Salvar grava e espelha em Custos Fixos
  await digitar(pag, '#dn_imovel [data-p="fin.imovel.aluguel"]', "700000");
  const antes = await pag.evaluate(() => ({ db: DB.fin.imovel.aluguel, st: document.querySelector("#dn_imovel [data-dn-st]").textContent, bt: document.querySelector("#dn_imovel [data-dn-salvar]").disabled, outro: document.querySelector("#dn_utilidades [data-dn-salvar]").disabled }));
  checa(antes.db === 6500 && /não salvas/.test(antes.st) && !antes.bt && antes.outro, `${rot}: rascunho da seção (${JSON.stringify(antes)})`);
  await ir(pag, "imovel"); await pag.click("#dn_imovel [data-dn-salvar]"); await pag.waitForTimeout(300);
  const dep = await pag.evaluate(() => ({ db: DB.fin.imovel.aluguel, iptu: DB.fin.imovel.iptuAnual, auto: ((DB.fin.custosFixos || []).find((c) => c.auto && c.src === "ana_aluguel") || {}).valor, bt: document.querySelector("#dn_imovel [data-dn-salvar]").disabled, st: document.querySelector("#dn_imovel [data-dn-st]").textContent }));
  checa(dep.db === 7000 && dep.iptu === 5040 && dep.auto === 7000 && dep.bt && !dep.st, `${rot}: Salvar do Imóvel (${JSON.stringify(dep)})`);

  // mescla: a pessoa muda o cargo de um funcionário; enquanto isso outra pessoa mexe na Folha (pagamento e salário de outro)
  await digitar(pag, '#dn_funcionarios [data-p="fin.funcionarios.0.cargo"]', "Chefe de cozinha");
  await pag.evaluate(() => { const f = DB.fin.funcionarios; f[0].pagosMes = Object.assign({}, f[0].pagosMes, { "2099-01": true }); f[1].salario = 9999; f[0].premio = 321; });
  await ir(pag, "funcionarios"); await pag.click("#dn_funcionarios [data-dn-salvar]"); await pag.waitForTimeout(300);
  const mesc = await pag.evaluate(() => { const f = DB.fin.funcionarios; return { cargo: f[0].cargo, pago: !!(f[0].pagosMes || {})["2099-01"], sal: f[1].salario, premio: f[0].premio, socio: f.filter((x) => x.regime === "Sócio").length, n: f.length }; });
  checa(mesc.cargo === "Chefe de cozinha" && mesc.pago && mesc.sal === 9999 && mesc.premio === 321 && mesc.socio === 1 && mesc.n === 9, `${rot}: salvar Funcionários desfez o que outra pessoa mudou (${JSON.stringify(mesc)})`);

  // recalcula ao sair do campo, sem perder o foco
  await digitar(pag, '#dn_socios [data-p="fin.funcionarios.8.salario"]', "1000000");
  await pag.locator('#dn_socios [data-p="fin.funcionarios.8.nome"]').click(); await pag.waitForTimeout(250);
  const rec = await pag.evaluate(() => ({ calc: document.querySelector("#dn_socios .wiz-calc").textContent, foco: document.activeElement && document.activeElement.dataset.p }));
  checa(/10\.000,00/.test(rec.calc) && rec.foco === "fin.funcionarios.8.nome", `${rot}: recálculo do pró-labore (${JSON.stringify(rec)})`);

  // acrescentar e apagar registro de lista (com id)
  await ir(pag, "equipamentos"); await sec(pag, "equipamentos").locator("button", { hasText: "Adicionar equipamento" }).click(); await pag.waitForTimeout(250);
  await digitar(pag, '#dn_equipamentos [data-p="fin.equipamentos.2.nome"]', "Fritadeira");
  await ir(pag, "equipamentos"); await pag.click("#dn_equipamentos [data-dn-salvar]"); await pag.waitForTimeout(300);
  let eq = await pag.evaluate(() => DB.fin.equipamentos.map((e) => [e.id, e.nome]));
  checa(eq.length === 3 && eq[2][1] === "Fritadeira" && eq[2][0], `${rot}: adicionar equipamento (${JSON.stringify(eq)})`);
  await sec(pag, "equipamentos").locator(".wiz-sub .mini-del").first().click(); await pag.waitForTimeout(250);
  await ir(pag, "equipamentos"); await pag.click("#dn_equipamentos [data-dn-salvar]"); await pag.waitForTimeout(300);
  eq = await pag.evaluate(() => DB.fin.equipamentos.map((e) => e.nome));
  checa(JSON.stringify(eq) === JSON.stringify(["Câmara fria", "Fritadeira"]), `${rot}: apagar equipamento (${JSON.stringify(eq)})`);

  // registro antigo sem id (gravado pelo assistente antigo) é achado pela posição
  await pag.evaluate(() => { DB.fin.veiculos.forEach((v) => delete v.id); DB.fin.veiculos.push({ nome: "Moto", parcela: 300 }); DN = null; contaTab = "negocio"; viewConta(); });
  await digitar(pag, '#dn_veiculos [data-p="fin.veiculos.1.parcela"]', "45000");
  await ir(pag, "veiculos"); await pag.click("#dn_veiculos [data-dn-salvar]"); await pag.waitForTimeout(300);
  const ve = await pag.evaluate(() => DB.fin.veiculos.map((v) => [v.nome, v.parcela, !!v.id]));
  checa(ve.length === 2 && ve[1][0] === "Moto" && ve[1][1] === 450 && ve[0][1] === 1450 && ve[1][2], `${rot}: registro sem id (${JSON.stringify(ve)})`);

  // MEI troca alíquota por DAS; regime grava
  await ir(pag, "identidade"); await sec(pag, "identidade").locator(".wiz-seg button", { hasText: /^Sim$/ }).click(); await pag.waitForTimeout(250);
  checa(await pag.locator('#dn_identidade [data-p="fin.impostoFixo"]').count() === 1, `${rot}: MEI não mostrou o DAS`);
  await sec(pag, "identidade").locator(".wiz-seg button", { hasText: /^Não$/ }).click(); await pag.waitForTimeout(250);
  checa(await pag.evaluate(() => document.querySelector("#dn_identidade [data-dn-salvar]").disabled), `${rot}: voltar ao valor de antes deixou a seção "não salva"`);

  // nome do restaurante muda o rodapé
  await digitar(pag, '#dn_identidade [data-p="conta.restaurante"]', "Restaurante Demo");
  await ir(pag, "identidade"); await pag.click("#dn_identidade [data-dn-salvar]"); await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => DB.conta.restaurante === "Restaurante Demo" && document.getElementById("footName").textContent === "Restaurante Demo"), `${rot}: nome do restaurante não chegou ao rodapé`);

  // rascunho fica ao trocar de aba e voltar
  await digitar(pag, '#dn_sistemas [data-p="fin.sistemas.contabil"]', "95000");
  await pag.evaluate(() => { contaTab = "seg"; viewConta(); contaTab = "negocio"; viewConta(); });
  const rasc = await pag.evaluate(() => ({ v: document.querySelector('#dn_sistemas [data-p="fin.sistemas.contabil"]').value, db: DB.fin.sistemas.contabil }));
  checa(rasc.v === "950,00" && rasc.db === 900, `${rot}: rascunho perdido ao trocar de aba (${JSON.stringify(rasc)})`);

  // Parâmetros → Regime tributário leva para a mesma página
  await pag.evaluate(() => dnAbrir("identidade")); await pag.waitForTimeout(300);
  checa(await pag.evaluate(() => current === "conta" && contaTab === "negocio"), `${rot}: atalho de Parâmetros`);
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral depois das edições (${await sobra(pag)}px)`);

  // membro sem Configurações vê o nome, mas o bloco não abre nada
  checa(await pag.evaluate(() => window.flowSim.aplicar({ nivel: "estoquista" })), `${rot}: flowSim não aplicou Estoquista`);
  await pag.waitForTimeout(600);
  checa(await pag.evaluate(() => { const g = document.getElementById("footCfg"), n = document.getElementById("footName"); return g.disabled && n.textContent !== "Completar cadastro"; }), `${rot}: estoquista consegue abrir os Dados do negócio pelo rodapé`);
  await fechar(s, rot);
}

async function primeiroAcesso(largura) {
  const rot = `${largura} base vazia`;
  const s = await abrir(largura, "/?vazio=1"); const { pag } = s;
  const r = await pag.evaluate(() => ({ tela: current, modal: !!document.querySelector("#modalRoot .modal-overlay"), wiz: !!document.getElementById("wizScreen"), aviso: /dados do neg/i.test((document.getElementById("view") || {}).textContent || "") }));
  checa(r.tela === "dashboard" && !r.modal && !r.wiz && !r.aviso, `${rot}: algo abriu sozinho no primeiro acesso (${JSON.stringify(r)})`);
  await pag.evaluate(() => dnAbrir()); await pag.waitForTimeout(300);
  const v = await pag.evaluate(() => ({ n: document.querySelectorAll("#view .dn-sec").length, nada: document.querySelectorAll("#dn_equipamentos .wiz-sub").length }));
  checa(v.n === 16 && v.nada === 0, `${rot}: página vazia (${JSON.stringify(v)})`);
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral (${await sobra(pag)}px)`);
  await fechar(s, rot);
}

async function admin(largura) {
  const rot = `${largura} admin`;
  const s = await abrir(largura); const { pag } = s;
  await pag.click("#fsimBtn"); await pag.click("#fsimLidera"); await pag.waitForTimeout(1200);
  await pag.evaluate(() => { adminProjTab = "cadastro"; });
  await pag.locator("#admin_listc > div", { hasText: "Restaurante Demo Brasa" }).first().click(); await pag.waitForTimeout(500);
  await pag.evaluate(() => { adminProjTab = "cadastro"; cadSub = "rel"; renderAdminMain(); }); await pag.waitForTimeout(300);
  checa(await pag.locator("#admin_main .pill-filter button", { hasText: "Dados do negócio" }).count() === 1, `${rot}: Cadastro sem a aba Dados do negócio`);
  await pag.locator("#admin_main .pill-filter button", { hasText: "Dados do negócio" }).click(); await pag.waitForTimeout(500);
  const v = await pag.evaluate(() => ({ n: document.querySelectorAll("#admin_main .dn-sec").length, alug: (document.querySelector('#admin_main [data-p="fin.imovel.aluguel"]') || {}).value, socios: document.querySelectorAll("#dn_socios .wiz-sub").length, funcs: document.querySelectorAll("#dn_funcionarios .wiz-sub").length, tipo: (document.querySelector('#admin_main [data-p="conta.tipoNegocio"]') || {}).value }));
  checa(v.n === 16 && v.alug === "5.200,00" && v.socios === 1 && v.funcs === 1 && v.tipo === "Hamburgueria", `${rot}: Dados do negócio do cliente (${JSON.stringify(v)})`);
  await pag.screenshot({ path: join(PRINTS, `dados-negocio-admin-${largura}.png`) });

  // a Lidera muda o aluguel; no meio, o cliente muda a água e o cadastro de relacionamento continua lá
  const id = await pag.evaluate(() => adminSel);
  await digitar(pag, '#dn_imovel [data-p="fin.imovel.aluguel"]', "560000");
  await pag.evaluate((id) => orgDadosAplicar(id, (d) => { d.fin.utilidades.agua = 444; d.fin.imovel.iptuAnual = 4000; return true; }), id);
  await ir(pag, "imovel"); await pag.click("#dn_imovel [data-dn-salvar]"); await pag.waitForTimeout(500);
  const g = await pag.evaluate((id) => dnAdminLer(id).then((d) => ({ alug: d.fin.imovel.aluguel, iptu: d.fin.imovel.iptuAnual, agua: d.fin.utilidades.agua, seg: (d._cadastro || {}).segmento, auto: ((d.fin.custosFixos || []).find((c) => c.auto && c.src === "ana_aluguel") || {}).valor, logo: !!(d.conta || {}).logo })), id);
  checa(g.alug === 5600 && g.iptu === 4000 && g.agua === 444 && g.seg && g.auto === 5600 && g.logo, `${rot}: gravação do admin (${JSON.stringify(g)})`);
  checa(await pag.evaluate(() => document.querySelector("#dn_imovel [data-dn-salvar]").disabled), `${rot}: seção continua "não salva" depois de gravar`);
  // o app do dono (DB do preview) não foi tocado
  checa(await pag.evaluate(() => DB.fin.imovel.aluguel === 6500), `${rot}: gravar pelo admin mexeu no restaurante aberto no app`);
  checa(await sobra(pag) <= 1, `${rot}: rolagem lateral (${await sobra(pag)}px)`);
  await fechar(s, rot);
}

for (const l of [1280, 390]) { await app(l); await primeiroAcesso(l); await admin(l); }
await nav.close();
srv.close();
if (falhas.length) { console.error("dados-negocio: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`dados-negocio: ok (prints em ${PRINTS})`);
