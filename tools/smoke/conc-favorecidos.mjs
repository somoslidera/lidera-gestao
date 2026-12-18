// Financeiro › Conciliação › Favorecidos: a janela lista o que o Flow aprendeu (favorecido e tipo de linha), busca, edita a
// categoria (a linha do extrato passa a mostrar a categoria nova), Voltar não grava, Cancelar não exclui e Excluir tira o
// "já vi" da linha. Roda no extrato fictício do preview, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node conc-favorecidos.mjs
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
  await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: mock (restaurante fictício, com extrato bancário)
  await pag.waitForFunction(() => window.__concPreview && typeof go === "function" && document.getElementById("topActions"), null, { timeout: 20000 }).catch(() => {});
  await pag.waitForTimeout(500);
  await pag.evaluate(() => { finTab = "conc"; go("financeiro"); });
  await pag.waitForFunction(() => document.querySelectorAll("#conc_lista .conc-row").length > 0, null, { timeout: 20000 }).catch(() => {});
  await pag.evaluate(() => { window.__saves = 0; const s0 = save; save = function () { window.__saves++; return s0.apply(this, arguments); }; });

  const CH = "pix enviado | joaquim diarista souza";
  const linhaJ = () => pag.evaluate(() => { const r = Array.from(document.querySelectorAll("#conc_lista .conc-row")).find((x) => /JOAQUIM/i.test(x.innerText)); return r ? r.innerText : ""; });
  const n0 = await pag.evaluate(() => Object.keys(DB.fin.concRegras || {}).length);
  checa(n0 >= 3, `${largura}: o extrato fictício deveria ter ao menos 3 regras aprendidas (${n0})`);
  checa(/já vi: /.test(await linhaJ()), `${largura}: a linha do favorecido conhecido deveria mostrar "já vi"`);

  // 1) abre pela barra da tela e lista tudo, favorecido antes de regra geral
  checa(await pag.locator("#conc_btn_rg").count() === 1, `${largura}: sem o botão Favorecidos na Conciliação`);
  await pag.click("#conc_btn_rg");
  await pag.waitForSelector("#conc_rg_lista .conc-rg", { timeout: 5000 }).catch(() => {});
  const lista = await pag.evaluate(() => Array.from(document.querySelectorAll("#conc_rg_lista .conc-rg")).map((r) => r.innerText));
  checa(lista.length === n0, `${largura}: a lista mostra ${lista.length} de ${n0} regras`);
  checa(/JOAQUIM DIARISTA SOUZA/.test(lista[0] || ""), `${largura}: o favorecido deveria vir antes das regras gerais: ${(lista[0] || "").slice(0, 80)}`);
  checa(lista.some((t) => /qualquer linha .pix enviado. sem favorecido próprio/.test(t)), `${largura}: a regra geral não está explicada`);
  checa(lista.every((t) => /Editar/.test(t) && /Excluir/.test(t)), `${largura}: linha sem Editar/Excluir`);
  checa((await pag.textContent("#conc_rg_tot")).trim() === n0 + " aprendidos", `${largura}: total errado: ${await pag.textContent("#conc_rg_tot")}`);

  // 2) busca
  await pag.fill("#conc_rg_q", "JOAQUÍM");
  await pag.waitForTimeout(80);
  checa(await pag.locator("#conc_rg_lista .conc-rg").count() === 1, `${largura}: a busca por nome deveria deixar 1 linha`);
  checa((await pag.textContent("#conc_rg_tot")).trim() === "1 de " + n0 + " aprendidos", `${largura}: total da busca errado: ${await pag.textContent("#conc_rg_tot")}`);
  await pag.fill("#conc_rg_q", "zzzz nada");
  await pag.waitForTimeout(80);
  checa(/Nada encontrado/.test(await pag.textContent("#conc_rg_lista")), `${largura}: busca sem resultado não avisa`);
  await pag.fill("#conc_rg_q", "joaquim");
  await pag.waitForTimeout(80);

  // 3) Editar → Voltar não grava e mantém a busca
  const lancAntes = await pag.evaluate(() => JSON.stringify(DB.lancamentos));
  const saves = () => pag.evaluate(() => window.__saves);
  const editar1 = async () => { await pag.locator("#conc_rg_lista .conc-rg button", { hasText: /^Editar$/ }).first().click(); await pag.waitForSelector("#crg_grupo", { timeout: 5000 }).catch(() => {}); };
  const rodape = (txt) => pag.locator(".modal-foot button", { hasText: new RegExp("^" + txt + "$") }).click();
  await editar1();
  const form = await pag.evaluate(() => ({ g: crg_grupo.value, s: crg_sub.value, grupos: Array.from(crg_grupo.options).map((o) => o.value), rec: Array.from(crg_grupo.options).filter((o) => grupoTipo(o.value) === "receita").length, og: crg_grupo.querySelectorAll("optgroup").length, forn: crg_forn.value, desc: crg_desc.value, forma: crg_forma.value }));
  const r0 = await pag.evaluate((k) => DB.fin.concRegras[k], CH);
  checa(form.g === r0.grupo && form.s === r0.sub && form.forn === r0.fornecedor && form.desc === r0.descricao && form.forma === r0.forma, `${largura}: o formulário não abre com o que está guardado: ${JSON.stringify(form).slice(0, 200)}`);
  checa(form.rec === 0 && form.og === 0 && form.grupos.length > 1, `${largura}: favorecido de pagamento só pode ter grupo de despesa (${form.rec} de receita em ${form.grupos.length})`);
  await pag.fill("#crg_desc", "não era para gravar");
  await rodape("Voltar");
  await pag.waitForSelector("#conc_rg_lista", { timeout: 5000 }).catch(() => {});
  checa(await pag.inputValue("#conc_rg_q") === "joaquim" && await pag.locator("#conc_rg_lista .conc-rg").count() === 1, `${largura}: Voltar perdeu a busca`);
  checa(JSON.stringify(await pag.evaluate((k) => DB.fin.concRegras[k], CH)) === JSON.stringify(r0) && await saves() === 0, `${largura}: Voltar gravou alguma coisa`);

  // 4) Editar → trocar grupo pede a subcategoria de novo → Salvar muda a regra e a linha do extrato
  await editar1();
  const novoG = await pag.evaluate((g) => Array.from(crg_grupo.options).map((o) => o.value).find((x) => x && x !== g && ((DB.categorias[x] || {}).subs || []).length), form.g);
  checa(!!novoG, `${largura}: sem outro grupo de despesa com subcategoria para testar`);
  await pag.selectOption("#crg_grupo", novoG);
  const subs = await pag.evaluate(() => Array.from(crg_sub.options).map((o) => o.value));
  const subsEsperadas = await pag.evaluate((g) => [""].concat(ordPt(DB.categorias[g].subs)), novoG);
  checa(JSON.stringify(subs) === JSON.stringify(subsEsperadas) && await pag.inputValue("#crg_sub") === "", `${largura}: trocar o grupo deveria recarregar as subcategorias e não escolher nenhuma sozinho`);
  await rodape("Salvar");
  await pag.waitForTimeout(100);
  checa(await pag.locator("#crg_grupo").count() === 1 && JSON.stringify(await pag.evaluate((k) => DB.fin.concRegras[k], CH)) === JSON.stringify(r0) && await saves() === 0, `${largura}: salvou sem subcategoria escolhida`);
  const novaS = subs[subs.length - 1];
  await pag.selectOption("#crg_sub", novaS);
  await pag.fill("#crg_desc", "  Diária do Joaquim  ");
  await pag.fill("#crg_forn", "Joaquim Souza");
  await rodape("Salvar");
  await pag.waitForSelector("#conc_rg_lista", { timeout: 5000 }).catch(() => {});
  const r1 = await pag.evaluate((k) => DB.fin.concRegras[k], CH);
  checa(r1.grupo === novoG && r1.sub === novaS && r1.descricao === "Diária do Joaquim" && r1.fornecedor === "Joaquim Souza" && r1.forma === r0.forma && r1.sent === "pag", `${largura}: a regra não foi gravada como editada: ${JSON.stringify(r1)}`);
  checa(await saves() === 1, `${largura}: Salvar deveria gravar 1 vez (${await saves()})`);
  checa((await pag.textContent("#conc_rg_lista")).includes(novoG + " › " + novaS), `${largura}: a lista não mostra a categoria nova`);
  checa((await linhaJ()).includes("já vi: " + novoG + " › " + novaS), `${largura}: a linha do extrato não passou a mostrar a categoria nova: ${(await linhaJ()).slice(0, 200)}`);
  checa(await pag.evaluate((n) => Object.keys(DB.fin.concRegras).length === n, n0), `${largura}: editar mudou a quantidade de regras`);
  checa(await pag.evaluate(() => JSON.stringify(DB.lancamentos)) === lancAntes, `${largura}: editar o favorecido mexeu em lançamento`);
  // abrir e salvar sem mexer não muda a categoria
  await editar1();
  await rodape("Salvar");
  await pag.waitForSelector("#conc_rg_lista", { timeout: 5000 }).catch(() => {});
  checa(JSON.stringify(await pag.evaluate((k) => DB.fin.concRegras[k], CH)) === JSON.stringify(r1), `${largura}: abrir e salvar sem mexer mudou a regra`);
  // a janela "Lançar" da linha já abre com o que foi editado
  await pag.evaluate(() => closeModal());
  const idJ = await pag.evaluate(() => (concState.dados.transacoes.find((t) => /JOAQUIM/i.test(t.complemento || "") && !t.conc_tipo) || {}).id);
  await pag.evaluate((id) => concLancar(id), idJ);
  await pag.waitForSelector("#cl_grupo", { timeout: 5000 }).catch(() => {});
  const lan = await pag.evaluate(() => [cl_grupo.value, cl_sub.value, cl_desc.value, cl_forn.value]);
  checa(lan[0] === novoG && lan[1] === novaS && lan[2] === "Diária do Joaquim" && lan[3] === "Joaquim Souza", `${largura}: a janela Lançar não usa a regra editada: ${JSON.stringify(lan)}`);
  await pag.evaluate(() => closeModal());
  const sv = await saves();

  // 5) Excluir: Cancelar mantém, Excluir tira e a linha deixa de ser "já vi"
  await pag.click("#conc_btn_rg");
  await pag.waitForSelector("#conc_rg_lista .conc-rg", { timeout: 5000 }).catch(() => {});
  await pag.locator("#conc_rg_lista .conc-rg").first().locator("button", { hasText: /^Excluir$/ }).click();
  await pag.waitForSelector("#uxConfirm", { timeout: 5000 }).catch(() => {});
  checa(/JOAQUIM DIARISTA SOUZA/.test(await pag.textContent("#uxConfirm")), `${largura}: a confirmação não diz de quem é`);
  const porCima = await pag.evaluate(() => { const b = document.querySelector('#uxConfirm [data-a="1"]'); if (!b) return false; const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === b || b.contains(e); });
  checa(porCima, `${largura}: a confirmação ficou atrás da janela`);
  await pag.click('#uxConfirm [data-a="0"]');
  await pag.waitForTimeout(100);
  checa(await pag.evaluate((k) => !!DB.fin.concRegras[k], CH) && await saves() === sv, `${largura}: Cancelar excluiu ou gravou`);
  await pag.locator("#conc_rg_lista .conc-rg").first().locator("button", { hasText: /^Excluir$/ }).click();
  await pag.waitForSelector("#uxConfirm", { timeout: 5000 }).catch(() => {});
  await pag.click('#uxConfirm [data-a="1"]');
  await pag.waitForTimeout(150);
  checa(await pag.evaluate((k) => !(k in DB.fin.concRegras), CH), `${largura}: Excluir não tirou a regra`);
  checa(await saves() === sv + 1, `${largura}: Excluir deveria gravar 1 vez (de ${sv} para ${await saves()})`);
  checa(await pag.locator("#conc_rg_lista .conc-rg").count() === n0 - 1 && !/JOAQUIM/.test(await pag.textContent("#conc_rg_lista")), `${largura}: a lista não foi redesenhada depois de excluir`);
  checa((await pag.textContent("#conc_rg_tot")).trim() === (n0 - 1) + " aprendidos", `${largura}: total depois de excluir: ${await pag.textContent("#conc_rg_tot")}`);
  const dep = await linhaJ();
  checa(!/já vi: /.test(dep) && /categoria provável: /.test(dep), `${largura}: sem a regra do favorecido, a linha deveria cair na regra geral como "categoria provável": ${dep.slice(0, 200)}`);
  checa(await pag.evaluate(() => JSON.stringify(DB.lancamentos)) === lancAntes, `${largura}: excluir o favorecido mexeu em lançamento`);

  // 6) layout da janela, com um nome sem espaço que não cabe na linha
  await pag.evaluate(() => { const k = Object.keys(DB.fin.concRegras)[0]; DB.fin.concRegras[k].fornecedor = "F".repeat(70); DB.fin.concRegras["pix enviado | " + "x".repeat(70)] = Object.assign({}, DB.fin.concRegras[k]); concRegrasFiltra(""); });
  const lay = await pag.evaluate(() => { const m = document.querySelector(".modal"); const mr = m.getBoundingClientRect(); const fora = Array.from(m.querySelectorAll("button,input,.conc-rg-nome,.gp-mini")).filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.right > Math.min(mr.right, window.innerWidth) + 1 || r.left < Math.max(mr.left, 0) - 1); }).length; const l = document.getElementById("conc_rg_lista"); return { fora, lateral: l.scrollWidth > l.clientWidth + 1, pagina: document.documentElement.scrollWidth > document.documentElement.clientWidth }; });
  checa(!lay.fora && !lay.lateral && !lay.pagina, `${largura}: a janela de favorecidos vaza para o lado: ${JSON.stringify(lay)}`);
  await pag.evaluate(() => { delete DB.fin.concRegras["pix enviado | " + "x".repeat(70)]; DB.fin.concRegras[Object.keys(DB.fin.concRegras)[0]].fornecedor = ""; concRegrasFiltra(""); });
  await pag.screenshot({ path: join(PRINTS, `conc-favorecidos-${largura}.png`) });
  await editar1();
  const layEd = await pag.evaluate(() => { const m = document.querySelector(".modal"); const mr = m.getBoundingClientRect(); return Array.from(m.querySelectorAll("button,input,select")).filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.right > Math.min(mr.right, window.innerWidth) + 1 || r.left < Math.max(mr.left, 0) - 1); }).length; });
  checa(!layEd, `${largura}: ${layEd} campo(s) da edição vazam para o lado`);
  await pag.waitForTimeout(450);   // a janela sobe animada no celular
  await pag.screenshot({ path: join(PRINTS, `conc-favorecidos-editar-${largura}.png`) });
  await pag.evaluate(() => closeModal());

  // 7) categoria que não existe mais é avisada; sem saber se a linha entra ou sai, a edição oferece despesa e receita e não fica presa depois
  await pag.evaluate(() => { DB.fin.concRegras = { "tarifa de teste | fulano de tal": { grupo: "Grupo que foi apagado", sub: "Sub", forma: "PIX" } }; concRegrasAbrir(); });
  checa(/categoria não existe mais/.test(await pag.textContent("#conc_rg_lista")), `${largura}: categoria apagada não é sinalizada`);
  await editar1();
  checa(await pag.inputValue("#crg_grupo") === "" && await pag.locator("#crg_grupo optgroup").count() === 2, `${largura}: com a categoria apagada e sem linha no extrato, o grupo deveria abrir sem escolha e com despesa e receita`);
  await rodape("Salvar");
  await pag.waitForTimeout(100);
  checa(await pag.locator("#crg_grupo").count() === 1 && await pag.evaluate(() => DB.fin.concRegras["tarifa de teste | fulano de tal"].grupo) === "Grupo que foi apagado", `${largura}: salvou sem grupo escolhido`);
  const gRec = await pag.evaluate(() => Object.keys(DB.categorias).find((g) => grupoTipo(g) === "receita" && (DB.categorias[g].subs || []).length));
  await pag.selectOption("#crg_grupo", gRec);
  await pag.selectOption("#crg_sub", { index: 1 });
  await rodape("Salvar");
  await pag.waitForSelector("#conc_rg_lista", { timeout: 5000 }).catch(() => {});
  checa(await pag.evaluate((g) => { const r = DB.fin.concRegras["tarifa de teste | fulano de tal"]; return r.grupo === g && r.sent === "?"; }, gRec), `${largura}: edição sem sentido conhecido deveria gravar o grupo escolhido e marcar o sentido como desconhecido`);
  await editar1();
  checa(await pag.locator("#crg_grupo optgroup").count() === 2 && await pag.inputValue("#crg_grupo") === gRec, `${largura}: depois de salvar sem saber o sentido, a edição ficou presa num tipo de grupo`);
  await pag.evaluate(() => closeModal());

  // 8) subcategoria com dois espaços no nome continua escolhida; regra de receita em linha de saída é avisada; lista vazia explica
  await pag.evaluate(() => { const g = Object.keys(DB.categorias).find((x) => grupoTipo(x) !== "receita" && (DB.categorias[x].subs || []).length); DB.categorias[g].subs.push("Gás  de cozinha"); const gr = Object.keys(DB.categorias).find((x) => grupoTipo(x) === "receita" && (DB.categorias[x].subs || []).length); window.__g2 = g; DB.fin.concRegras = { "pix enviado | berenice outra": { grupo: g, sub: "Gás  de cozinha", forma: "PIX" }, "pix enviado": { grupo: gr, sub: DB.categorias[gr].subs[0], forma: "PIX" } }; concRegrasAbrir(); });
  checa(/é de receita e a linha é de saída: o Flow não usa/.test(await pag.textContent("#conc_rg_lista")), `${largura}: regra de receita numa linha de saída não é avisada`);
  await editar1();
  checa(await pag.inputValue("#crg_sub") === "Gás  de cozinha", `${largura}: subcategoria com dois espaços não abre escolhida`);
  await rodape("Salvar");
  await pag.waitForSelector("#conc_rg_lista", { timeout: 5000 }).catch(() => {});
  checa(await pag.evaluate(() => DB.fin.concRegras["pix enviado | berenice outra"].sub) === "Gás  de cozinha", `${largura}: salvar sem mexer perdeu a subcategoria com dois espaços`);
  await pag.evaluate(() => { DB.categorias[window.__g2].subs.pop(); DB.fin.concRegras = {}; concRegrasAbrir(); });
  checa(/ainda não aprendeu nenhum favorecido/.test(await pag.textContent("#conc_rg_lista")), `${largura}: lista vazia sem explicação`);
  await pag.evaluate(() => closeModal());

  checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`);
  checa(!banco.length, `${largura}: chamou o banco: ${banco.slice(0, 3).join(", ")}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: Conciliação › Favorecidos lista, busca, edita e exclui o que o Flow aprendeu (1280 e 390)");
