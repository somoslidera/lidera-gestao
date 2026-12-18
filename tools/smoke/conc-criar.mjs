// Financeiro › Conciliação (#372): na linha COM sugestão, "Outra" → "Criar lançamento" grava um lançamento novo já
// conciliado sem mexer na sugestão; toda sugestão mostra fornecedor, categoria, vencimento, situação e o motivo (mesma data /
// N dias de diferença); no modal, opção com valor diferente mostra a diferença; filtrar no modal e Casar concilia; Desfazer
// age como o do "Lançar". Roda no extrato fictício do preview, em 1280 e 390 px.
//
//   python3 ../preview_build.py && node conc-criar.mjs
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

  // 1) toda sugestão mostra fornecedor/origem, categoria, vencimento ou data, situação e o motivo
  const sugs = await pag.evaluate(() => Array.from(document.querySelectorAll("#conc_lista .conc-row")).filter((r) => r.querySelector(".conc-sug")).map((r) => r.querySelector(".conc-sug").innerText));
  checa(sugs.length >= 2, `${largura}: esperava ao menos 2 linhas com sugestão no extrato fictício (${sugs.length})`);
  sugs.forEach((t, i) => {
    checa(/(Fornecedor|Origem): |\d+ vendas/.test(t), `${largura}: sugestão ${i + 1} sem fornecedor/origem: ${t.slice(0, 120)}`);
    checa(/(Vencimento|Data) \d{2}\/\d{2}/.test(t), `${largura}: sugestão ${i + 1} sem vencimento/data: ${t.slice(0, 120)}`);
    checa(/(à vista|parcela)/.test(t), `${largura}: sugestão ${i + 1} sem situação: ${t.slice(0, 120)}`);
    checa(/Por quê: mesmo valor · /.test(t), `${largura}: sugestão ${i + 1} sem o motivo: ${t.slice(0, 160)}`);
    checa(!/fornecedor (igual|parecido)/i.test(t), `${largura}: motivo cita critério que o casamento não usa: ${t.slice(0, 160)}`);
  });
  checa(sugs.some((t) => /mesma data/.test(t)), `${largura}: nenhum motivo com "mesma data"`);
  checa(sugs.some((t) => /2 dias de diferença/.test(t)), `${largura}: nenhum motivo com "2 dias de diferença"`);

  // 2) Outra → Criar lançamento numa linha COM sugestão
  const alvo = await pag.evaluate(() => { const id = Object.keys(concState.sug || {}).find((k) => { const t = concTx(k); return t && +t.valor < 0 && !t.conc_tipo; }); if (!id) return null; const t = concTx(id); return { id, data: t.data, valor: Math.abs(+t.valor), desc: t.descricao, ref: concState.sug[id].c.ref }; });
  checa(!!alvo, `${largura}: nenhuma linha de pagamento com sugestão`);
  if (alvo) {
    const linha = pag.locator("#conc_lista .conc-row").filter({ hasText: alvo.desc.slice(0, 20) }).first();
    await linha.locator("button", { hasText: /^Outra$/ }).click();
    await pag.waitForSelector("#conc_ops", { timeout: 5000 }).catch(() => {});
    const modalTxt = await pag.evaluate(() => (document.getElementById("conc_ops") || {}).innerText || "");
    checa(/diferença de R\$\s?[\d.,]+ a (mais|menos) que o banco/.test(modalTxt), `${largura}: no modal, nenhuma opção com valor diferente mostra a diferença`);
    checa(/(Fornecedor|Origem): /.test(modalTxt), `${largura}: as opções do modal não mostram o fornecedor`);
    const temCriar = await pag.locator("#conc_criar").count() === 1;
    checa(temCriar, `${largura}: modal sem "Criar lançamento"`);
    if (!temCriar) { checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`); await ctx.close(); return; }
    await pag.click("#conc_criar");
    await pag.waitForSelector("#cl_valor", { timeout: 5000 }).catch(() => {});
    const form = await pag.evaluate(() => ({ data: ($("#cl_data") || {}).value, valor: moneyVal("cl_valor"), desc: ($("#cl_desc") || {}).value }));
    checa(form.data === alvo.data, `${largura}: formulário com data ${form.data}, banco ${alvo.data}`);
    checa(Math.abs(form.valor - alvo.valor) < 0.005, `${largura}: formulário com valor ${form.valor}, banco ${alvo.valor}`);
    checa(!!form.desc, `${largura}: formulário sem a descrição do banco`);
    await pag.locator(".modal-foot button", { hasText: "Lançar e conciliar" }).click();
    await pag.waitForTimeout(400);
    const pos = await pag.evaluate((a) => { const t = concTx(a.id); const novo = (DB.lancamentos || []).find((l) => l.fromBanco === a.id); const [lid, idx] = a.ref.split("#"); const l = (DB.lancamentos || []).find((x) => x.id === lid);
      const sugConc = !l ? null : (idx != null && l.liquidacoes && l.liquidacoes[idx] ? !!l.liquidacoes[idx].conc : !!l.conc);
      const naLista = Array.from(document.querySelectorAll("#conc_lista .conc-row")).some((r) => r.innerText.includes(t.descricao.slice(0, 20)));
      return { conc: t.conc_tipo, ref: t.conc_ref, novo: novo && { id: novo.id, conc: novo.conc && novo.conc.tx }, sugConc, naLista }; }, alvo);
    checa(pos.novo && pos.novo.conc === alvo.id, `${largura}: não criou o lançamento conciliado com a linha`);
    checa(pos.conc === "lanc" && pos.novo && pos.ref === pos.novo.id, `${largura}: a linha do banco não ficou conciliada com o lançamento novo (${pos.conc} ${pos.ref})`);
    checa(pos.sugConc === false, `${largura}: a sugestão anterior foi alterada (conciliada = ${pos.sugConc})`);
    checa(!pos.naLista, `${largura}: a linha continuou nos pendentes`);

    // 3) Desfazer mantendo o lançamento: a linha volta a pendente e o lançamento continua, sem conciliação
    await pag.locator(".pill-filter button", { hasText: /^Todas$/ }).click();
    await pag.waitForTimeout(200);
    await pag.locator("#conc_lista .conc-row").filter({ hasText: alvo.desc.slice(0, 20) }).first().locator("button", { hasText: /^Desfazer$/ }).click();
    // fase 2: o Flow pergunta se o lançamento criado pela linha sai junto; aqui ele fica ("Manter no DRE")
    await pag.locator("#uxConfirm button", { hasText: "Manter no DRE" }).click();
    await pag.waitForTimeout(400);
    const desf = await pag.evaluate((a) => { const t = concTx(a.id); const novo = (DB.lancamentos || []).find((l) => l.fromBanco === a.id); return { conc: t.conc_tipo, novo: !!novo, novoConc: !!(novo && novo.conc) }; }, alvo);
    checa(!desf.conc && desf.novo && !desf.novoConc, `${largura}: Desfazer diferente do Lançar (${JSON.stringify(desf)})`);
    await pag.locator(".pill-filter button", { hasText: /^Pendentes$/ }).click();
    await pag.waitForTimeout(200);
  }

  // 4) filtrar dentro do modal e casar (antes, o Casar da lista filtrada não fazia nada)
  const alvo2 = await pag.evaluate(() => { const id = Object.keys(concState.sug || {}).find((k) => { const t = concTx(k); return t && !t.conc_tipo; }); if (!id) return null; const t = concTx(id); return { id, desc: t.descricao, nome: concState.sug[id].c.nome }; });
  if (alvo2) {
    await pag.locator("#conc_lista .conc-row").filter({ hasText: alvo2.desc.slice(0, 20) }).first().locator("button", { hasText: /^(Outra|Escolher)$/ }).click();
    await pag.waitForSelector("#conc_ops", { timeout: 5000 }).catch(() => {});
    await pag.fill('#conc_esc_q', alvo2.nome.split(" ")[0]);
    await pag.waitForTimeout(150);
    await pag.locator("#conc_ops button", { hasText: "Casar" }).first().click();
    await pag.waitForTimeout(400);
    const c2 = await pag.evaluate((id) => (concTx(id) || {}).conc_tipo, alvo2.id);
    checa(!!c2, `${largura}: depois de filtrar no modal, Casar não conciliou a linha`);
  } else checa(false, `${largura}: sem segunda linha com sugestão para testar o filtro do modal`);

  const lateral = await pag.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checa(!lateral, `${largura}: rolagem lateral na Conciliação`);
  const cortadas = await pag.evaluate(() => Array.from(document.querySelectorAll("#conc_lista .conc-acoes button")).filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.right > window.innerWidth + 1 || r.left < -1); }).length);
  checa(!cortadas, `${largura}: ${cortadas} botão(ões) de ação cortados`);
  if (largura < 600) {
    await pag.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; const r = document.querySelector("#conc_lista .conc-sug"); if (r) r.closest(".conc-row").scrollIntoView({ block: "start" }); window.scrollBy(0, -120); });
    await pag.waitForTimeout(200);
    await pag.screenshot({ path: join(PRINTS, "conc-criar-390.png") });
  }
  checa(!erros.length, `${largura}: erro de página: ${erros.join(" | ").slice(0, 300)}`);
  checa(!banco.length, `${largura}: chamou o banco: ${banco.slice(0, 3).join(", ")}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close(); srv.close();
if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK: Conciliação cria o lançamento pela linha com sugestão, mostra o motivo e a diferença, e o filtro do modal casa (1280 e 390)");
