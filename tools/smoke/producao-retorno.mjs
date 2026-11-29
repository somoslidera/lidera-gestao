// Produção que volta ao principal e mescla de listas sem id.
// - Chefe da produção sem acesso ao principal: o destino do porcionado oferece "Estoque principal (pede aceite)";
//   o porcionado entra no setor de produção e já sai um retorno pendente, que o estoquista aceita.
// - Escolhendo a própria Produção não cria retorno; quem mexe no principal não vê a opção.
// - merge3: item apagado de uma lista sem id (itens da ordem de produção) não volta quando outra pessoa salva outra coisa.
// Roda contra o _site/ (sem banco), em 1280 e 390 px.
//
//   python3 ../preview_build.py && node producao-retorno.mjs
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
  pag.on("dialog", (d) => d.accept());
  await pag.goto(BASE + "/?demo=base", { waitUntil: "load" });
  await pag.waitForFunction(() => window.flowSim && typeof DB === "object" && DB.insumos && Object.keys(DB.insumos).length > 0);

  // ---- mescla: item apagado da ordem de produção não volta quando outra pessoa salvou outra coisa ----
  if (largura === 1280) {
    const m = await pag.evaluate(() => {
      const it = (s, q) => ({ subId: s, qtdUni: q, produzido: 0, producoes: [] });
      const base = { insumos: { a: { id: "a", nome: "A" } }, ordensProducao: [{ id: "op1", status: "aberta", itens: [it("x", 1), it("y", 2), it("z", 3)] }], tags: ["p"], lista: [it("x", 1), it("y", 2), it("z", 3)] };
      const cl = (o) => JSON.parse(JSON.stringify(o));
      const mine = cl(base); mine.ordensProducao[0].itens = [it("x", 1)];                 // apagou y e z
      const theirs = cl(base); theirs.insumos.a.nome = "A2";                               // outra pessoa mudou outra coisa
      const r1 = merge3(cl(base), mine, theirs);
      const mine2 = cl(base); mine2.lista = [it("x", 1), it("z", 3)];   // apagou y
      const theirs2 = cl(base); theirs2.lista.push(it("w", 4));         // ele incluiu w
      const r2 = merge3(cl(base), mine2, theirs2);
      const mine3 = cl(base); mine3.tags = ["p", "q"]; const theirs3 = cl(base); theirs3.tags = ["p", "r"];
      const r3 = merge3(cl(base), mine3, theirs3);
      const mine4 = cl(base); const theirs4 = cl(base); theirs4.ordensProducao[0].itens = [it("z", 3)];   // só ele mexeu
      const r4 = merge3(cl(base), mine4, theirs4);
      return { r1: r1.ordensProducao[0].itens.map((x) => x.subId).join(","), r1nome: r1.insumos.a.nome,
        r2: r2.lista.map((x) => x.subId).join(","), r3: r3.tags.join(","), r4: r4.ordensProducao[0].itens.map((x) => x.subId).join(",") };
    });
    checa(m.r1 === "x" && m.r1nome === "A2", `mescla: apagar itens da ordem e outra pessoa salvar outra coisa deu itens ${m.r1} e nome ${m.r1nome}`);
    checa(m.r2 === "x,z,w", `mescla: eu apaguei y e ele incluiu w, deu ${m.r2}`);
    checa(m.r3 === "p,q,r", `mescla: lista simples com inclusão dos dois lados deu ${m.r3}`);
    checa(m.r4 === "z", `mescla: só a outra pessoa mexeu na lista, deu ${m.r4}`);
  }

  // ---- produção: porcionado já vai como retorno ao principal ----
  const subId = await pag.evaluate(() => {
    DB.fin.armazens = [
      { id: EST_ARM_PRINCIPAL, nome: "Estoque principal" },
      { id: "producao", nome: "Produção", producao: true },
      { id: "churrascaria", nome: "Churrascaria" },
    ];
    estCfg().armVendas = "churrascaria";
    DB.producoes = []; DB.retornos = [];
    const prep = Object.values(DB.insumos).find((i) => i.tipo === "preparado" && (i.comps || []).some(([c]) => DB.insumos[c] && estEstocavel(DB.insumos[c])));
    prep.estocavel = true; prep.rendMin = 0;
    save();
    return prep.id;
  });
  const perfil = async (st) => {
    if (st) { const ok = await pag.evaluate((st) => { closeModal && closeModal(); estProdDraft = null; return window.flowSim.aplicar(st); }, st); checa(ok, `${largura}: flowSim não aplicou ${JSON.stringify(st)}`); await pag.waitForFunction(() => MEMBRO_PERMS !== null); }
  };
  const abrir = async () => {
    await pag.evaluate((id) => { closeModal(); estProdDraft = null; estoqueTab = "producao"; go("estoque"); estProducaoModal(id); }, subId);
    await pag.waitForSelector("#pr_para");
    return pag.evaluate(() => [...document.querySelector("#pr_para").options].map((o) => o.value));
  };
  const registrar = async () => {
    const n0 = await pag.evaluate(() => estProducoes().length);
    await pag.locator(".modal-foot .btn-primary", { hasText: "Registrar produção" }).click();
    await pag.waitForFunction((n0) => estProducoes().length > n0, n0, { timeout: 3000 }).catch(() => {});
    return pag.evaluate((n0) => {
      if (estProducoes().length === n0) return null;
      const p = estProducoes()[estProducoes().length - 1];
      const r = estRetornos().find((x) => x.prodId === p.id);
      const t = [...document.querySelectorAll("#toastRoot .toast")].pop();
      return { armPara: p.armPara, qtd: p.qtd, ret: r ? { de: r.de, status: r.status, itens: r.itens } : null, toast: t ? t.textContent : "" };
    }, n0);
  };

  // 1) chefe da produção só com o setor de produção: oferece o principal com aceite
  await perfil({ nivel: "producao", setores: ["producao"] });
  let ops = await abrir();
  checa(JSON.stringify(ops) === '["producao","__ret_principal"]', `${largura} produção: o destino oferece ${JSON.stringify(ops)}`);
  const rotulo = await pag.evaluate(() => document.querySelector('#pr_para option[value="__ret_principal"]').textContent);
  checa(/Estoque principal/.test(rotulo) && /aceite/.test(rotulo), `${largura} produção: rótulo da opção "${rotulo}"`);
  await pag.selectOption("#pr_para", "__ret_principal");
  const hint = await pag.evaluate(() => document.querySelector("#pr_ret_hint").textContent);
  checa(/retorno ao principal/.test(hint), `${largura} produção: sem explicação ao escolher o principal ("${hint}")`);
  await pag.screenshot({ path: join(PRINTS, `producao-retorno-${largura}.png`) });
  if (largura < 600) { const sobra = await pag.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); checa(sobra <= 1, `${largura}: a página rola na horizontal (${sobra}px)`); }
  let g = await registrar();
  checa(g && g.armPara === "producao", `${largura} produção → principal: gravou ${JSON.stringify(g)}`);
  checa(g && g.ret && g.ret.de === "producao" && g.ret.status === "pendente" && g.ret.itens.length === 1 && g.ret.itens[0].insumoId === subId && Math.abs(g.ret.itens[0].qEnv - g.qtd) < 0.001, `${largura} produção → principal: retorno ${JSON.stringify(g && g.ret)}`);
  checa(g && /aguardando o estoquista/.test(g.toast), `${largura} produção → principal: aviso "${g && g.toast}"`);
  const aceito = await pag.evaluate((id) => {
    const r = estRetornos()[estRetornos().length - 1]; const s0 = estSaldoArm(DB.insumos[id], EST_ARM_PRINCIPAL);
    const salva = MEMBRO_PERMS; MEMBRO_PERMS = null; MEMBRO_SETORES = null; window.pode = window.pode; estRetornoAceitar(r.id);
    const ok = r.status === "aceito"; const s1 = estSaldoArm(DB.insumos[id], EST_ARM_PRINCIPAL); closeModal(); return { ok, dif: s1 - s0, q: r.itens[0].qEnv };
  }, subId);
  checa(aceito.ok && Math.abs(aceito.dif - aceito.q) < 0.001, `${largura} aceite do retorno: ${JSON.stringify(aceito)}`);

  // 2) mesma pessoa escolhendo Produção: não cria retorno
  await perfil({ nivel: "producao", setores: ["producao"] });
  await abrir();
  await pag.selectOption("#pr_para", "__ret_principal");
  await pag.selectOption("#pr_para", "producao");
  g = await registrar();
  checa(g && g.armPara === "producao" && !g.ret, `${largura} produção → Produção: ${JSON.stringify(g)}`);

  // 3) quem já mexe no principal não precisa da opção
  await perfil({ nivel: "producao", setores: ["principal", "producao"] });
  ops = await abrir();
  checa(!ops.includes("__ret_principal"), `${largura} com acesso ao principal: oferece ${JSON.stringify(ops)}`);

  checa(!erros.length, `${largura}: erro de JavaScript: ${erros[0]}`);
  checa(!banco.length, `${largura}: requisição ao Supabase: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close();
srv.close();
if (falhas.length) { console.error("producao-retorno: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log(`producao-retorno: ok (prints em ${PRINTS})`);
