// Prazos da reunião registrada (#415), no Painel Lidera fictício (?painel=gestao&clientes=40):
//  - O formulário "Já aconteceu" não tem data por linha nos próximos passos e explica a regra de cobrança (#432): a ata sai na data da
//    reunião; do cliente D+1 e D+3 (bloqueio depois da reunião seguinte, no máximo D+10); nossas 1 dia útil antes da próxima reunião.
//  - Ao registrar, a demanda grava ataEnvio e as subtarefas herdam o prazo da demanda (cliente D+3, nossa antes da próxima reunião).
//  - Sem rolagem lateral nem erro de JavaScript. 1280 e 390 px. Prints em prints/reuniao-prazos-*.png.
//
//   python3 ../preview_build.py && node reuniao-prazos.mjs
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
  const cel = largura < 600, rot = `${largura}`;
  const ctx = await nav.newContext({ viewport: { width: largura, height: cel ? 844 : 900 } });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("dialog", (d) => d.dismiss());
  await pag.goto(BASE + "/?painel=gestao&clientes=40", { waitUntil: "load" });   // demo: mock + Painel Lidera fictício com 40 clientes, na Gestão
  await pag.waitForTimeout(2800);

  // A segunda-feira mais recente que já passou (reunião "Já aconteceu" não aceita data futura).
  const ctxo = await pag.evaluate(() => {
    const o = ADMIN_ORGS.find((x) => !(x.dados && x.dados._grupo));
    const d = new Date(hojeISO() + "T12:00:00"); d.setDate(d.getDate() - 7 - ((d.getDay() + 6) % 7));
    const seg = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    gpReuniaoModal(o.id, null, "feita");
    return { id: o.id, seg };
  });
  await pag.waitForTimeout(500);
  await pag.fill("#gr_data", ctxo.seg); await pag.dispatchEvent("#gr_data", "input"); await pag.dispatchEvent("#gr_data", "change");
  await pag.waitForTimeout(200);
  await pag.evaluate(() => { const e = document.getElementById("gr_prox_data"); e.value = diasSoma(hojeISO(), 14); e.dispatchEvent(new Event("input")); });   // próxima reunião marcada: a Nossa vence 1 dia útil antes dela
  const prox = await pag.evaluate(() => { const e = document.getElementById("gr_prox_data") || {}; return [e.value || "", (e.dataset && e.dataset.ja) || ""]; });
  ctxo.esperado = await pag.evaluate(([s, p]) => gpReuniaoPrazos(s, p[0] > s ? p[0] : p[1] > s ? p[1] : ""), [ctxo.seg, prox]);
  const form = await pag.evaluate(() => ({
    datas: document.querySelectorAll("#gr_pl_lidera input[type=date], #gr_pl_cliente input[type=date]").length,
    prazos: (document.getElementById("gr_prazos") || {}).textContent || "",
    sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  checa(form.datas === 0, `${rot}: ainda há campo de data nas linhas dos próximos passos (${form.datas})`);
  const dm = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  checa([ctxo.esperado.d1, ctxo.esperado.d3, ctxo.esperado.d10, ctxo.esperado.nossa].every((d) => form.prazos.includes(dm(d))) && /D\+1/.test(form.prazos) && /bloqueio/.test(form.prazos), `${rot}: texto da regra fora das datas da reunião (${form.prazos} · esperado ${JSON.stringify(ctxo.esperado)})`);
  checa(form.sobra <= 1, `${rot}: rolagem lateral no formulário (${form.sobra}px)`);
  await pag.fill("#gr_pl_lidera .gr-pl-t", "Revisar as fichas técnicas");
  await pag.fill("#gr_pl_cliente .gr-pl-t", "Enviar as notas do mês");
  await pag.evaluate(() => { const el = document.getElementById("gr_prazos"); if (el) el.scrollIntoView({ block: "center" }); });
  await pag.screenshot({ path: join(PRINTS, `reuniao-prazos-form-${largura}.png`) });
  await pag.click("#gr_salvar"); await pag.waitForTimeout(800);

  const ts = await pag.evaluate((id) => gpTarefasOp(ADMIN_ORGS.find((x) => x.id === id)).filter((t) => t.subs && t.subs.some((s) => /Revisar as fichas|Enviar as notas do/.test(s.t)))
    .map((t) => ({ quem: t.quem, prazo: t.prazo, ata: t.ataEnvio, subs: t.subs.map((s) => s.prazo) })), ctxo.id);
  const cli = ts.find((t) => t.quem === "cliente"), nos = ts.find((t) => t.quem === "lidera");
  checa(cli && cli.ata === ctxo.seg && cli.prazo === ctxo.esperado.cliente && cli.subs.every((p) => p === cli.prazo), `${rot}: demanda Do cliente com ataEnvio ou prazo errado (${JSON.stringify(cli)})`);
  checa(nos && nos.ata === ctxo.seg && nos.prazo === ctxo.esperado.lidera && nos.subs.every((p) => p === nos.prazo), `${rot}: demanda Nossa com ataEnvio ou prazo errado (${JSON.stringify(nos)})`);

  await pag.evaluate(() => gpSet("view", "tarefas")); await pag.waitForTimeout(500);
  await pag.screenshot({ path: join(PRINTS, `reuniao-prazos-tarefas-${largura}.png`) });
  checa(!erros.length, `${rot}: erro de JavaScript: ${erros[0]}`);
  await ctx.close();
}

for (const l of [1280, 390]) await rodar(l);
await nav.close();
srv.close();
if (falhas.length) { console.error("reuniao-prazos: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`reuniao-prazos: ok (prints em ${PRINTS})`);
