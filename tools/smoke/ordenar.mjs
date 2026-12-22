// Ordenar por qualquer cabeçalho (#105). Roda contra o _site/ (sem banco), em 1280 e 390 px:
//
//   node tools/smoke/rodar.mjs ordenar
//
// PARTE A, varredura: abre TODAS as telas do restaurante fictício (cada aba do Estoque, da Produção, do Financeiro e do
// Buffet) e as janelas de Kardex, detalhe da contagem e detalhe da produção. Em cada tabela que ordena, clica em CADA título:
//   - 1º clique crescente (↑), 2º decrescente (↓), 3º volta exatamente à ordem da tela; seta e aria-sort só na coluna ativa;
//   - nenhuma linha some nem aparece; as linhas fixas (grupo, subtotal, total) ficam no mesmo lugar; a linha de detalhe
//     continua logo abaixo da sua linha;
//   - dentro de cada grupo, a coluna fica em ordem pelo VALOR (número, moeda, % e data lidos por um leitor do próprio teste,
//     independente do código do app), com os vazios no fim;
//   - a ordem da tela sem a ordenação ligada é a mesma de antes e de depois de passar por todas as colunas;
//   - nada de rolagem lateral nova, erro de JS ou chamada ao banco.
// Tabela que NÃO pode ordenar (Posição e Produtos têm a ordenação própria; demonstrativos; documentos; tabela com campo
// digitável sem a marca data-ord="sim") não ganha título clicável.
//
// PARTE B, casos: Lista de Compras (digitar não reordena, sair reordena, o valor vai para o produto certo, clicar no título
// com o campo em uso ordena, fornecedores ordenam juntos); Folha (dentro do grupo, subtotais no lugar); Contagem física
// (parciais andam com a linha do dia); Fluxo de Caixa por dia (ordenado, cada linha mostra a sua data; de volta, o "·");
// Requisições ("Enviada" pelo instante, não pelo texto "8 h"); redesenho, troca de tela e busca mantêm a ordem; recarregar
// volta à ordem da tela; título preso ao rolar ordena sem mexer na rolagem; teclado (Enter e espaço); a ação da linha
// continua valendo para o item certo; no celular, "Ordenar por" (44 px) nas tabelas em cartões.
//
// Prints em tools/smoke/prints/ordenar-<tela>-<largura>.png.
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
function checa(cond, msg) { if (!cond) falhas.push(msg); return !!cond; }
const soma = { tabelas: 0, colunas: 0, n: 0, d: 0, t: 0, misto: 0, fixas: 0, filhos: 0, fora: 0, celSel: 0, telas: 0, semPadrao: 0 };

// Leitor do teste (independente do código de ordenação do app): instalado na página.
function instalar() {
  const COLL = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
  const RAIZ = "#view,.modal,#adminScreen,#consScreen,#formAdminScreen";
  const ot = window.__ot = {
    txt(n) { let s = ""; for (const c of n.childNodes) { if (c.nodeType === 3) s += c.nodeValue; else if (c.nodeType === 1 && !/^(BUTTON|SELECT|INPUT|TEXTAREA|SCRIPT|STYLE|svg)$/i.test(c.tagName) && !c.classList.contains("print-only") && !c.classList.contains("ord-seta")) s += " " + ot.txt(c); } return s; },
    limpo(n) { return ot.txt(n).replace(/\s+/g, " ").trim(); },
    val(td) { if (!td) return ""; if (td.hasAttribute("data-ord-v")) return td.getAttribute("data-ord-v").trim();
      const c = td.querySelector("input:not([type=checkbox]):not([type=hidden]):not([type=radio]):not([type=button]):not([type=file]),select,textarea");
      let t; if (c) { t = c.tagName === "SELECT" ? ((c.selectedOptions[0] && c.selectedOptions[0].value !== "") ? c.selectedOptions[0].textContent : "") : c.value; t = (t || "").trim(); if (/^-?\d+(\.\d+)?$/.test(t)) t = t.replace(".", ","); }
      else t = ot.limpo(td);
      return /^[—–-]?$/.test(t) ? "" : t; },
    // número em pt-BR no começo do texto: "R$ 1.234,56", "-R$ 10,00", "+ R$ 5", "12,5%", "3 un", "(10,00)", "~R$ 9,90", "−25,4%"
    num(s) { s = String(s).replace(/\u2212/g, "-").replace(/\u00a0/g, " ").replace(/^[~≈]\s*/, ""); const hm = s.match(/^(\d{1,2})[:h](\d{2})(?=$|\s)/); if (hm) return +hm[1] * 60 + +hm[2]; const neg = /^\(/.test(s) && /\)/.test(s); s = s.replace(/^\(\s*/, "");
      const m = s.match(/^([+-])?\s*(R\$\s*)?([+-])?\s*(\d[\d.]*)(,\d+)?/); if (!m) return null;
      if (!/^\d{1,3}(\.\d{3})+$|^\d+$/.test(m[4])) return null;
      const v = Number(m[4].replace(/\./g, "") + (m[5] ? "." + m[5].slice(1) : "")); return (m[1] === "-" || m[3] === "-" || neg) ? -v : v; },
    // data com ano: ISO (com ou sem hora) ou dd/mm/aaaa (com ou sem hora). Sem ano não conta como data para o teste.
    data(s) { s = String(s); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/); if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
      m = s.match(/^(?:[a-zçá]{3,7}\.?,?\s+)?(\d{2})\/(\d{2})\/(\d{4})(?:\D{1,6}(\d{1,2})[:h](\d{2}))?/i); if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)); return null; },
    vis(e) { return !!e.getClientRects().length && getComputedStyle(e).visibility !== "hidden"; },
    todas() { return [...document.querySelectorAll("table")].filter((t) => t.closest(RAIZ) && !t.closest(".thf-flut") && ot.vis(t)); },
    hdr(t) { if (!t.tHead) return null; const rs = [...t.tHead.rows].filter((r) => !/lanc-filtro/.test(r.className) && [...r.cells].some((c) => ot.limpo(c))); return rs[rs.length - 1] || null; },
    ncol(t) { return [...ot.hdr(t).cells].reduce((s, c) => s + c.colSpan, 0); },
    cel(tr, c) { let ci = 0; for (const td of tr.cells) { if (ci === c) return td; ci += td.colSpan; } return null; },
    linhas(t) { return [...t.tBodies].flatMap((b) => [...b.rows]); },
    filho(tr) { return tr.hasAttribute("data-ord-filho"); },
    fixa(tr, n) { if (tr.hasAttribute("data-ord-fixo")) return true; if (ot.filho(tr)) return false; let k = 0; for (const c of tr.cells) { if (c.colSpan > 1) return true; k++; } if (k !== n) return true;
      if (/(^|\s)(total|tot|subtotal|grp|grupo|sec|cat|dre-cat|bf-cat|lanc-filtro)(\s|$)/.test(tr.className || "")) return true;
      return /^(\(=\)|(sub)?tota(l|is)\b|saldo (inicial|final|anterior)\b|m[ée]dia\b)/i.test(ot.limpo(tr.cells[0] || tr)); },
    // por que esta tabela não deve ordenar (critério do teste); "" se deve
    fora(t) { if (!t.tHead || !ot.hdr(t)) return "sem linha de títulos"; if (t.dataset.ord === "nao" || t.closest('[data-ord="nao"]')) return "data-ord=nao";
      if (t.querySelector(".th-sort") || [...t.tHead.querySelectorAll("[aria-sort]")].some((c) => !c.hasAttribute("data-ordc"))) return "ordenação própria"; if (/(^|\s)jd-/.test(t.className)) return "documento"; if (t.closest("[contenteditable],#printArea,#chkPrintArea,.print-only")) return "documento";
      if ([...t.tHead.rows].some((r) => [...r.cells].some((c) => c.rowSpan > 1))) return "cabeçalho de dois andares";
      if (t.dataset.ord !== "sim" && [...t.tBodies].some((b) => b.querySelector("input:not([type=hidden]),select,textarea,[contenteditable]"))) return "tem campo";
      const n = ot.ncol(t); if (!ot.linhas(t).some((tr) => !ot.fixa(tr, n) && !ot.filho(tr))) return "sem linha de dado"; return ""; },
    marca(t) { let i = 0; ot.linhas(t).forEach((tr) => { if (!tr.dataset.ot) tr.dataset.ot = "r" + (window.__otSeq = (window.__otSeq || 0) + 1); i++; }); return i; },
    foto(t) { ot.marca(t); const n = ot.ncol(t); let pai = ""; return ot.linhas(t).map((tr) => { const f = ot.filho(tr); if (!f) pai = tr.dataset.ot; return { id: tr.dataset.ot, fixa: ot.fixa(tr, n), pai: f ? pai : "" }; }); },
    setas(t) { return [...ot.hdr(t).cells].filter((c) => c.querySelector(".ord-seta")).map((c) => ot.limpo(c) + "|" + c.querySelector(".ord-seta").textContent.trim() + "|" + c.getAttribute("aria-sort")); },
    // tipo da coluna para o teste: "d" se tudo que tem valor é data com ano; "n" se 90% ou mais é número; "t" se até 30% é número; senão "misto" (não confere a ordem)
    tipo(t, c) { const n = ot.ncol(t), vs = ot.linhas(t).filter((tr) => !ot.fixa(tr, n) && !ot.filho(tr)).map((tr) => ot.val(ot.cel(tr, c))).filter((v) => v !== "");
      if (!vs.length) return "vazio"; if (vs.every((v) => ot.data(v) != null)) return "d";
      if (vs.some((v) => /^\d{1,2}\/\d{1,2}(?![\/\d])|^(jan(eiro)?|fev(ereiro)?|mar(ço)?|abr(il)?|mai(o)?|jun(ho)?|jul(ho)?|ago(sto)?|set(embro)?|out(ubro)?|nov(embro)?|dez(embro)?)\.?([\/ ]|$)/i.test(v))) return "misto"; const nn = vs.filter((v) => ot.num(v) != null).length / vs.length;
      return nn >= 0.9 ? "n" : (nn <= 0.3 && !vs.some((v) => ot.data(v) != null)) ? "t" : "misto"; },
    // confere a ordem da coluna c no sentido d, grupo a grupo; devolve "" ou o problema
    ordem(t, c, d, tipo, pos) { const n = ot.ncol(t); const segs = [[]]; for (const b of t.tBodies) { for (const tr of b.rows) { if (ot.filho(tr)) continue; if (ot.fixa(tr, n)) { segs.push([]); continue; } segs[segs.length - 1].push(tr); } segs.push([]); }
      let comp = 0; for (const sg of segs) { let acabou = false, ant = null, antP = -1, vazP = -1;
        for (const tr of sg) { const v = ot.val(ot.cel(tr, c)); const x = v === "" ? null : tipo === "t" ? v : tipo === "d" ? ot.data(v) : ot.num(v), p = pos ? pos.get(tr.dataset.ot) : 0;
          if (x == null) { if (pos && v === "" && p < vazP) return "os vazios do fim não ficaram na ordem da tela"; if (v === "") vazP = p; acabou = true; continue; } if (acabou) return `valor (${v}) depois de um vazio`;
          if (ant != null) { const r = tipo === "t" ? COLL.compare(ant, x) : ant - x; if (r * d > 0) return `fora de ordem: "${ant}" antes de "${x}"`; if (r === 0 && pos && antP > p) return `empate ("${x}") fora da ordem da tela`; comp++; } ant = x; antP = p; } }
      return comp ? "" : "sem-comparacao"; },
    lateral() { return Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth); },
    dorme(ms) { return new Promise((r) => setTimeout(r, ms)); },
    // varre todas as tabelas visíveis: clica em cada título (ou usa o "Ordenar por" no celular) e confere
    async varre(nome) { const prob = [], est = { tabelas: 0, colunas: 0, n: 0, d: 0, t: 0, misto: 0, fixas: 0, filhos: 0, fora: 0, celSel: 0 };
      const P = (m) => prob.push(nome + ": " + m);
      const tabs = ot.todas();
      for (let ti = 0; ti < tabs.length; ti++) { const t = tabs[ti]; if (!t.isConnected) continue;
        const motivo = ot.fora(t), ths = [...t.querySelectorAll("thead .ord-th")], rot = t.tHead && ot.hdr(t) ? [...ot.hdr(t).cells].map((c) => ot.limpo(c)).filter(Boolean).slice(0, 4).join("/") : (t.className || "tabela");
        if (motivo) { est.fora++; if (ths.length || t.querySelector(".ord-seta, [data-ordc]") || t.classList.contains("ord-on")) P(`tabela "${rot}" não devia ordenar (${motivo}) e ganhou título clicável`); continue; }
        if (!ths.length) { P(`tabela "${rot}" devia ordenar e não tem título clicável`); continue; }
        est.tabelas++;
        const base = ot.foto(t), lat0 = ot.lateral(), w0 = t.parentElement.scrollWidth, cabVisivel = ot.vis(ot.hdr(t)) && ot.hdr(t).getBoundingClientRect().height > 4;
        est.fixas += base.filter((r) => r.fixa).length; est.filhos += base.filter((r) => r.pai).length;
        const mob = cabVisivel ? null : [...document.querySelectorAll(".ord-mob")].find((d) => d._ordK === t._ordK && ot.vis(d));
        if (!cabVisivel && !mob) { if (t.classList.contains("tc")) P(`tabela em cartões "${rot}" sem a linha "Ordenar por"`); continue; }
        if (mob) est.celSel++;
        const igual = (a, b) => a.length === b.length && a.every((r, i) => r.id === b[i].id), pos = new Map(base.map((r, i) => [r.id, i]));
        for (const th of ths) { const c = +th.dataset.ordc, lab = ot.limpo(th), tipo = ot.tipo(t, c), onde = `"${rot}" › ${lab}`;
          if (th.querySelector("button,input,select,a[href]") || th.hasAttribute("onclick")) P(`${onde}: título com controle virou clicável`);
          const passo = async (d) => { if (mob) { const sel = mob.querySelector("select"), b = mob.querySelector("button");
              if (d === 1) { sel.value = String(c); sel.dispatchEvent(new Event("change", { bubbles: true })); } else if (d === -1) b.click(); else { sel.value = ""; sel.dispatchEvent(new Event("change", { bubbles: true })); } }
            else th.click(); await ot.dorme(0); };
          for (const d of [1, -1]) { await passo(d);
            const f = ot.foto(t), st = ot.setas(t), seta = d > 0 ? "↑" : "↓", aria = d > 0 ? "ascending" : "descending";
            if (st.length !== 1 || st[0] !== `${lab}|${seta}|${aria}`) P(`${onde} ${seta}: seta/aria-sort errados (${st.join(" , ") || "nenhuma"})`);
            if (f.length !== base.length || [...f].map((r) => r.id).sort().join() !== [...base].map((r) => r.id).sort().join()) { P(`${onde} ${seta}: as linhas mudaram (${base.length} → ${f.length})`); continue; }
            base.forEach((r, i) => { if (r.fixa && f[i].id !== r.id) P(`${onde} ${seta}: a linha fixa da posição ${i} saiu do lugar`); });
            const pais = Object.fromEntries(base.filter((r) => r.pai).map((r) => [r.id, r.pai])); f.forEach((r) => { if (pais[r.id] && r.pai !== pais[r.id]) P(`${onde} ${seta}: a linha de detalhe se separou da linha dela`); });
            if (tipo === "misto" || tipo === "vazio") { if (d > 0) est.misto++; } else { const r = ot.ordem(t, c, d, tipo, pos); if (r && r !== "sem-comparacao") P(`${onde} ${seta} (${tipo}): ${r}`); else if (d > 0) est[tipo]++; }
            if (ot.lateral() > lat0 + 1) P(`${onde} ${seta}: rolagem lateral nova na página (${lat0} → ${ot.lateral()} px)`);
            if (t.parentElement.scrollWidth > w0 + 2 && t.parentElement.scrollWidth > t.parentElement.clientWidth + 2) P(`${onde} ${seta}: a tabela alargou (${w0} → ${t.parentElement.scrollWidth} px)`);
            if (!t.classList.contains("ord-on")) P(`${onde} ${seta}: tabela sem a marca de ordenada`); }
          await passo(0); est.colunas++;
          if (ot.setas(t).length) P(`${onde}: 3º passo não tirou a seta (${ot.setas(t).join(",")})`);
          if (!igual(ot.foto(t), base)) P(`${onde}: 3º passo não voltou à ordem da tela`);
          if (th.getAttribute("aria-sort") !== "none") P(`${onde}: aria-sort não voltou para none`); } }
      if (Object.keys(ORD).length) P(`sobrou ordenação ligada depois de passar por tudo: ${Object.keys(ORD).join(" ; ").slice(0, 160)}`);
      return { prob, est }; },
    // a ordem da tela (texto das linhas de cada tabela), para comparar ligado × desligado
    ordemTela() { return ot.todas().map((t) => ot.linhas(t).map((tr) => tr.textContent.replace(/\s+/g, " ").trim().slice(0, 70)).join("\u0001")); },
  };
}

async function abrir(largura, altura = 0, semAnim = false) {
  const mob = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: altura || (mob ? 844 : 900) }, hasTouch: mob });
  ctx.setDefaultTimeout(10000);
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  // navegador "sem animação ligada à rolagem" (Safari até o 18, Firefox): o cabeçalho preso vira uma CÓPIA por cima da tabela
  if (semAnim) await pag.addInitScript(() => { const o = CSS.supports.bind(CSS); CSS.supports = (a, b) => (/animation-(timeline|range)/.test(String(a)) ? false : o(a, b)); });
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  pag.on("dialog", (d) => d.dismiss());
  const carrega = async () => {
    await pag.goto(BASE + "/", { waitUntil: "load" });   // demo: restaurante fictício completo (preview_mock.js)
    await pag.waitForFunction(() => typeof go === "function" && typeof DB === "object" && DB && DB._previewMock && typeof ordTabelas === "function", null, { timeout: 30000 });
    await pag.waitForTimeout(600);
    await pag.evaluate(instalar);
    await pag.evaluate(() => { const b = document.getElementById("fsimBtn"); if (b) b.style.display = "none"; });   // botão "Simular" só existe no preview e fica por cima de cliques no rodapé
  };
  await carrega();
  return { pag, ctx, erros, banco, carrega, mob, L: String(largura) };
}
const TELAS_JS = () => { const t = [];
  for (const r of Object.keys(ROUTES)) {
    if (r === "estoque") [...EST_ABAS, ...Object.keys(ROTA_ABAS.estoque).filter((k) => !EST_ABAS.some((a) => a[0] === k)).map((k) => [k, k])].forEach(([k, n]) => { if (k === "producao") PROD_ABAS.forEach(([pk, pn]) => t.push(["estoque", k, "Estoque › Produção › " + pn, "prodAba='" + pk + "';prodTodos=true"])); else t.push(["estoque", k, "Estoque › " + n, ""]); });
    else if (r === "financeiro") [...new Set([...Object.keys(ROTA_ABAS.financeiro), ...Object.keys(ROTA_FIN_NOMES)])].map((k) => [k, ROTA_FIN_NOMES[k] || k]).forEach(([k, n]) => { if (k === "lanc") t.push(["financeiro", k, "Financeiro › Lançamentos feitos", "lancAba='feitos'"]); else t.push(["financeiro", k, "Financeiro › " + n, ""]); });
    else if (r === "buffet") [["dia", "Dia"], ["sem", "Semana"], ["hist", "Relatório"], ["mapa", "Mapa"]].forEach(([b, n]) => t.push([r, "", "Buffet › " + n, "buffetSub='" + b + "'"]));
    else t.push([r, "", ROUTES[r].title, ""]); }
  return t; };
const IR = ([r, a, pre]) => { try { closeModal(); } catch (e) {} try { (0, eval)(pre); } catch (e) {} if (r === "estoque") estoqueTab = a; if (r === "financeiro") finTab = a; go(r);
  if (r === "estoque") viewEstoque(); else if (r === "financeiro") viewFinanceiro(); else if (ROUTES[r] && ROUTES[r].view) { try { ROUTES[r].view(); } catch (e) {} } scrollTo(0, 0); };
// janelas com tabela: abre a partir de uma tela e varre o que estiver na janela
const JANELAS = [
  ["Kardex (janela)", ["estoque", "contagem", ""], "estKardex(Object.values(DB.insumos).map(i=>[i.id,estMovs().filter(m=>m.insumoId===i.id).length]).sort((a,b)=>b[1]-a[1])[0][0])"],
  ["Detalhe da contagem (janela)", ["estoque", "contar", ""], "estContagemVer(estContagens()[0].id)"],
  ["Detalhe da produção (janela)", ["estoque", "producao", "prodAba='registradas';prodTodos=true"], "estProducaoVer(estProducoes()[0].id)"],
];

async function varredura(largura) {
  const S = await abrir(largura); const { pag, erros, banco, L } = S;
  const telas = await pag.evaluate(TELAS_JS);
  checa(telas.length >= 42 && telas.some((t) => t[1] === "equilibrio"), `${L}: só ${telas.length} telas na varredura (esperado 42 ou mais, com o Ponto de equilíbrio)`);
  for (const [rota, aba, nome, pre] of telas) {
    const id = `${nome}, ${L} px`;
    // 1) a ordem da tela com a ordenação desligada (o #view marcado como "não ordena")
    await pag.evaluate(() => document.getElementById("view").setAttribute("data-ord", "nao"));
    await pag.evaluate(IR, [rota, aba, pre]); await pag.waitForTimeout(380);
    const desligado = await pag.evaluate(() => ({ ordem: __ot.ordemTela(), marcados: document.querySelectorAll("#view .ord-th, #view [aria-sort], #view .ord-mob").length }));
    checa(desligado.marcados === 0, `${id}: com a tela marcada como "não ordena", sobrou título clicável`);
    // 2) ligada: mesma ordem, antes de qualquer clique
    await pag.evaluate(() => document.getElementById("view").removeAttribute("data-ord"));
    await pag.evaluate(IR, [rota, aba, pre]); await pag.waitForTimeout(380);
    const ligado = await pag.evaluate(() => __ot.ordemTela());
    if (!checa(JSON.stringify(ligado) === JSON.stringify(desligado.ordem), `${id}: a ordem da tela mudou só de ligar a ordenação`)) soma.semPadrao++;
    // 3) cada título de cada tabela
    const r = await pag.evaluate((n) => __ot.varre(n), id);
    r.prob.forEach((p) => falhas.push(p)); for (const k of Object.keys(r.est)) soma[k] += r.est[k]; soma.telas++;
    // 4) depois de tudo, a tela redesenhada continua na ordem dela
    await pag.evaluate(IR, [rota, aba, pre]); await pag.waitForTimeout(300);
    const depois = await pag.evaluate(() => __ot.ordemTela());
    checa(JSON.stringify(depois) === JSON.stringify(desligado.ordem), `${id}: depois de passar por todas as colunas, a tela não voltou à ordem dela`);
    if (erros.length) { falhas.push(`${id}: erro de JS: ${erros.splice(0).join(" ; ").slice(0, 300)}`); }
  }
  for (const [nome, tela, js] of JANELAS) {
    const id = `${nome}, ${L} px`;
    await pag.evaluate(IR, tela); await pag.waitForTimeout(350);
    await pag.evaluate((js) => { (0, eval)(js); }, js); await pag.waitForTimeout(450);
    const tem = await pag.evaluate(() => !!document.querySelector("#modalRoot .modal table"));
    if (!checa(tem, `${id}: a janela não abriu com tabela`)) continue;
    const r = await pag.evaluate(async (n) => { const todas = __ot.todas; __ot.todas = () => todas().filter((t) => t.closest(".modal")); try { return await __ot.varre(n); } finally { __ot.todas = todas; } }, id);
    r.prob.forEach((p) => falhas.push(p)); for (const k of Object.keys(r.est)) soma[k] += r.est[k];
    checa(r.est.tabelas >= 1, `${id}: nenhuma tabela da janela ordenou`);
    await pag.evaluate(() => { try { closeModal(); } catch (e) {} }); await pag.waitForTimeout(200);
    if (erros.length) falhas.push(`${id}: erro de JS: ${erros.splice(0).join(" ; ").slice(0, 300)}`);
  }
  checa(banco.length === 0, `${L}: chamou o banco (${banco.length}x)`);
  await S.ctx.close();
}

// ---------- PARTE B: casos ----------
const tabelaCom = (rotulos) => `[...document.querySelectorAll("#view table, #modalRoot .modal table")].filter((t) => t._ordK && __ot.vis(t) && ${JSON.stringify(rotulos)}.every((l) => [...__ot.hdr(t).cells].some((c) => __ot.limpo(c) === l)))`;
async function marcaTh(pag, rotulos, lab, i = 0) {
  return pag.evaluate(([sel, lab, i]) => { document.querySelectorAll("[data-teste-th]").forEach((e) => e.removeAttribute("data-teste-th"));
    const t = (0, eval)(sel)[i]; if (!t) return "sem tabela"; const th = [...__ot.hdr(t).cells].find((c) => __ot.limpo(c).replace(/\s*[↑↓]$/, "") === lab); if (!th) return "sem título " + lab;
    th.setAttribute("data-teste-th", "1"); return th.classList.contains("ord-th") ? "" : "título não clicável"; }, [tabelaCom(rotulos), lab, i]);
}
async function clicaTh(pag, rotulos, lab, i = 0) { const r = await marcaTh(pag, rotulos, lab, i); if (r) return r; await pag.locator("[data-teste-th]").click(); await pag.waitForTimeout(120); return ""; }
const colTxt = (pag, rotulos, lab, i = 0) => pag.evaluate(([sel, lab, i]) => { const t = (0, eval)(sel)[i]; if (!t) return null; let c = 0, ci = -1; for (const th of __ot.hdr(t).cells) { if (__ot.limpo(th).replace(/\s*[↑↓]$/, "") === lab) ci = c; c += th.colSpan; }
  const n = __ot.ncol(t); return __ot.linhas(t).filter((tr) => !__ot.fixa(tr, n) && !__ot.filho(tr)).map((tr) => __ot.val(__ot.cel(tr, ci))); }, [tabelaCom(rotulos), lab, i]);

async function casosPc() {
  const S = await abrir(1280, 760); const { pag, erros } = S; const id = "1280 px";
  const ir = async (hash, ms = 700) => { await pag.evaluate((h) => { try { closeModal(); } catch (e) {} location.hash = h; }, hash); await pag.waitForTimeout(ms); };

  // --- Movimentações: valor de verdade, redesenho, troca de tela, busca, rolagem, teclado, ação da linha ---
  const MOV = ["Data", "Tipo", "Produto", "Saldo"];
  await ir("#/estoque/movimentacoes", 900);
  checa(!(await clicaTh(pag, MOV, "Valor")), `${id}, Movimentações: não achou o título Valor clicável`);
  let v = (await colTxt(pag, MOV, "Valor")) || [];
  const nums = v.map((x) => Number(x.replace(/[^\d,-]/g, "").replace(",", ".")));
  checa(nums.length > 50 && nums.every((x, i) => !i || nums[i - 1] <= x), `${id}, Movimentações: Valor ↑ não ficou em ordem de valor (${v.slice(0, 5).join(" ¦ ")})`);
  checa(nums.some((x) => x >= 1000) && nums.some((x) => x < 1000 && x >= 100), `${id}, Movimentações: a demo não tem valores acima e abaixo de R$ 1.000 para provar a ordem por valor`);
  await clicaTh(pag, MOV, "Valor"); v = (await colTxt(pag, MOV, "Valor")) || [];
  const desc = v.map((x) => Number(x.replace(/[^\d,-]/g, "").replace(",", ".")));
  checa(desc.every((x, i) => !i || desc[i - 1] >= x) && desc[0] >= 1000, `${id}, Movimentações: Valor ↓ não trouxe o maior primeiro (${v.slice(0, 4).join(" ¦ ")})`);
  await pag.screenshot({ path: join(PRINTS, "ordenar-movimentacoes-1280.png") });
  // redesenho da tela mantém a ordem e a seta
  await pag.evaluate(() => viewEstoque()); await pag.waitForTimeout(350);
  let v2 = await colTxt(pag, MOV, "Valor"); checa(JSON.stringify(v2) === JSON.stringify(v), `${id}, Movimentações: redesenhar a tela perdeu a ordem escolhida`);
  checa((await pag.evaluate((s) => __ot.setas((0, eval)(s)[0]).join(), tabelaCom(MOV))) === "Valor|↓|descending", `${id}, Movimentações: redesenhar a tela perdeu a seta`);
  // sair e voltar mantém (vale enquanto a aba do navegador estiver aberta)
  await ir("#/dashboard", 500); await ir("#/estoque/movimentacoes", 800);
  v2 = await colTxt(pag, MOV, "Valor"); checa(JSON.stringify(v2) === JSON.stringify(v), `${id}, Movimentações: sair da tela e voltar perdeu a ordem escolhida`);
  // a busca da tela continua funcionando com a ordem ligada
  const busca = pag.locator("#view input[placeholder*='Buscar'], #view input[placeholder*='buscar'], #view input.ux-busca").first();
  if (checa(await busca.count(), `${id}, Movimentações: não achou a busca da tela`)) {
    const alvo = await pag.evaluate((s) => { const t = (0, eval)(s)[0]; return __ot.limpo(t.tBodies[0].rows[0].cells[2]).split(" por ")[0].split(" ")[0]; }, tabelaCom(MOV));
    await busca.fill(alvo); await pag.waitForTimeout(500);
    const vb = (await colTxt(pag, MOV, "Valor")) || []; const nb = vb.map((x) => Number(x.replace(/[^\d,-]/g, "").replace(",", ".")));
    checa(vb.length > 0 && vb.length < v.length, `${id}, Movimentações: a busca por "${alvo}" não filtrou (${vb.length} de ${v.length})`);
    checa(nb.every((x, i) => !i || nb[i - 1] >= x), `${id}, Movimentações: com a busca, a lista perdeu a ordem escolhida`);
    await busca.fill(""); await pag.waitForTimeout(450);
  }
  // título preso ao rolar: clicar ordena e a rolagem fica onde está
  const rol = await pag.evaluate((s) => { const t = (0, eval)(s)[0]; let a = t.parentElement; while (a && !(a.scrollHeight > a.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(a).overflowY))) a = a.parentElement; const q = a || document.scrollingElement; q.scrollTop += 900; window.__rol = q; return q.scrollTop; }, tabelaCom(MOV));
  await pag.waitForTimeout(300);
  checa(rol > 300, `${id}, Movimentações: a lista não rolou (${rol})`);
  const topoTh = await pag.evaluate((s) => Math.round((0, eval)(s)[0].tHead.getBoundingClientRect().top), tabelaCom(MOV));
  checa(topoTh >= 0 && topoTh < 420, `${id}, Movimentações: com a lista rolada, o cabeçalho não está preso à vista (topo ${topoTh})`);
  checa(!(await clicaTh(pag, MOV, "Produto")), `${id}, Movimentações: clique no título preso não achou a coluna Produto`);
  const rol2 = await pag.evaluate(() => window.__rol.scrollTop); await pag.waitForTimeout(250); const rol3 = await pag.evaluate(() => window.__rol.scrollTop);
  checa(Math.abs(rol2 - rol) <= 1 && Math.abs(rol3 - rol) <= 1, `${id}, Movimentações: ordenar com a lista rolada mexeu na rolagem (${rol} → ${rol2} → ${rol3})`);
  checa((await pag.evaluate((s) => __ot.setas((0, eval)(s)[0]).join(), tabelaCom(MOV))) === "Produto|↑|ascending", `${id}, Movimentações: clique no título preso não ordenou por Produto`);
  // a ação da linha continua valendo para o item daquela linha
  const prod = await pag.evaluate((s) => { const t = (0, eval)(s)[0]; window.__rol.scrollTop = 0; const a = t.tBodies[0].rows[0].cells[2].querySelector("a"); const n = a.textContent.trim(); a.click(); return n; }, tabelaCom(MOV));
  await pag.waitForTimeout(500);
  const titulo = await pag.evaluate(() => (document.querySelector("#modalRoot .modal") || { textContent: "" }).textContent.slice(0, 300));
  checa(titulo.includes(prod), `${id}, Movimentações: depois de ordenar, clicar no produto "${prod}" abriu a janela de outro item`);
  await pag.evaluate(() => closeModal()); await pag.waitForTimeout(200);
  // teclado: Enter e espaço no título (sem rolar a página)
  await pag.evaluate((s) => { const t = (0, eval)(s)[0]; [...t.tHead.rows[0].cells].find((c) => __ot.limpo(c) === "Tipo").focus(); }, tabelaCom(MOV));
  await pag.keyboard.press("Enter"); await pag.waitForTimeout(120);
  checa((await pag.evaluate((s) => __ot.setas((0, eval)(s)[0]).join(), tabelaCom(MOV))) === "Tipo|↑|ascending", `${id}, Movimentações: Enter no título não ordenou`);
  const y0 = await pag.evaluate(() => [scrollY, window.__rol.scrollTop].join());
  await pag.keyboard.press("Space"); await pag.waitForTimeout(120);
  checa((await pag.evaluate((s) => __ot.setas((0, eval)(s)[0]).join(), tabelaCom(MOV))) === "Tipo|↓|descending", `${id}, Movimentações: espaço no título não inverteu`);
  checa((await pag.evaluate(() => [scrollY, window.__rol.scrollTop].join())) === y0, `${id}, Movimentações: espaço no título rolou a página`);
  // recarregar volta à ordem da tela
  await S.carrega(); await ir("#/estoque/movimentacoes", 900);
  checa((await pag.evaluate((s) => __ot.setas((0, eval)(s)[0]).join() + "|" + Object.keys(ORD).length, tabelaCom(MOV))) === "|0", `${id}, Movimentações: recarregar a página não voltou à ordem da tela`);

  // --- Lista de Compras: digitar não reordena; sair reordena; o valor vai para o produto certo; fornecedores juntos ---
  const LC = ["Produto", "Estoque", "Pedir"];
  await ir("#/estoque/lista-de-compras", 900);
  const nLc = await pag.evaluate((s) => (0, eval)(s).length, tabelaCom(LC));
  if (checa(nLc >= 2, `${id}, Lista de Compras: esperava 2 ou mais fornecedores com tabela que ordena (${nLc})`)) {
    const maior = await pag.evaluate((s) => { const ts = (0, eval)(s); let b = 0; ts.forEach((t, i) => { if (t.tBodies[0].rows.length > ts[b].tBodies[0].rows.length) b = i; }); return [b, ts[b].tBodies[0].rows.length]; }, tabelaCom(LC));
    checa(maior[1] >= 3, `${id}, Lista de Compras: o maior fornecedor da demo tem só ${maior[1]} linha(s)`);
    checa(!(await clicaTh(pag, LC, "Pedir", maior[0])), `${id}, Lista de Compras: título Pedir não clicável`);
    const setas = await pag.evaluate((s) => (0, eval)(s).map((t) => __ot.setas(t).join()), tabelaCom(LC));
    checa(setas.every((x) => x === "Pedir|↑|ascending"), `${id}, Lista de Compras: os fornecedores não ordenaram juntos (${[...new Set(setas)].join(" / ")})`);
    const antes = await pag.evaluate(([s, i]) => { const t = (0, eval)(s)[i]; return [...t.tBodies[0].rows].map((r) => [r.dataset.id, r.querySelector("input.lc-q").value]); }, [tabelaCom(LC), maior[0]]);
    const qs = antes.map((x) => parseFloat(x[1].replace(",", ".")) || 0);
    checa(qs.every((x, i) => !i || qs[i - 1] <= x), `${id}, Lista de Compras: Pedir ↑ não ficou em ordem (${qs.join(", ")})`);
    const alvoId = antes[0][0], outros = await pag.evaluate((a) => JSON.stringify(Object.values(DB.insumos).filter((i) => i.id !== a).map((i) => [i.id, i.qtdPedir, i.lcIncluir && i.lcIncluir.qtd])), alvoId);
    const campo = pag.locator(`#view tr[data-id="${alvoId}"] input.lc-q`);
    await campo.click(); await campo.fill("9999"); await pag.waitForTimeout(350);
    let pos = await pag.evaluate(([s, i]) => [...(0, eval)(s)[i].tBodies[0].rows].map((r) => r.dataset.id), [tabelaCom(LC), maior[0]]);
    checa(pos[0] === alvoId && JSON.stringify(pos) === JSON.stringify(antes.map((x) => x[0])), `${id}, Lista de Compras: a linha andou enquanto o campo estava em uso`);
    checa(await pag.evaluate((a) => document.activeElement === document.querySelector(`#view tr[data-id="${a}"] input.lc-q`), alvoId), `${id}, Lista de Compras: o campo perdeu o foco ao digitar`);
    // com o campo em uso, a tela acrescenta uma linha na tabela (item incluído, dado que chegou): quem está digitando não sai do lugar
    await pag.evaluate(([s, i]) => { const tb = (0, eval)(s)[i].tBodies[0], n = tb.rows[tb.rows.length - 1].cloneNode(true); n.dataset.id = "teste-nova"; n.removeAttribute("data-ot"); n.querySelector("input.lc-q").value = "0"; tb.insertBefore(n, tb.rows[0]); }, [tabelaCom(LC), maior[0]]);
    await pag.waitForTimeout(350);
    pos = await pag.evaluate(([s, i]) => [...(0, eval)(s)[i].tBodies[0].rows].map((r) => r.dataset.id), [tabelaCom(LC), maior[0]]);
    checa(JSON.stringify(pos.filter((x) => x !== "teste-nova")) === JSON.stringify(antes.map((x) => x[0])), `${id}, Lista de Compras: a tela acrescentou uma linha com o campo em uso e as outras linhas andaram (${pos.join(",")})`);
    checa(pos[pos.length - 1] === "teste-nova", `${id}, Lista de Compras: a linha nova, com o campo em uso, devia entrar no fim (ficou na posição ${pos.indexOf("teste-nova")})`);
    checa(await pag.evaluate((a) => document.activeElement === document.querySelector(`#view tr[data-id="${a}"] input.lc-q`), alvoId), `${id}, Lista de Compras: o campo perdeu o foco quando a tela acrescentou uma linha`);
    await pag.evaluate(() => document.querySelector('#view tr[data-id="teste-nova"]').remove()); await pag.waitForTimeout(300);
    pos = await pag.evaluate(([s, i]) => [...(0, eval)(s)[i].tBodies[0].rows].map((r) => r.dataset.id), [tabelaCom(LC), maior[0]]);
    checa(JSON.stringify(pos) === JSON.stringify(antes.map((x) => x[0])), `${id}, Lista de Compras: a tela tirou uma linha com o campo em uso e as outras andaram`);
    await pag.keyboard.press("Tab"); await pag.waitForTimeout(350);   // foi para o campo da linha de baixo: ainda dentro da tabela, nada anda
    pos = await pag.evaluate(([s, i]) => [...(0, eval)(s)[i].tBodies[0].rows].map((r) => r.dataset.id), [tabelaCom(LC), maior[0]]);
    checa(JSON.stringify(pos) === JSON.stringify(antes.map((x) => x[0])), `${id}, Lista de Compras: ao passar para o campo de baixo (Tab), as linhas andaram`);
    await pag.locator("#view .lc-resumo").first().click(); await pag.waitForTimeout(450);   // saiu da tabela: reordena
    pos = await pag.evaluate(([s, i]) => [...(0, eval)(s)[i].tBodies[0].rows].map((r) => r.dataset.id), [tabelaCom(LC), maior[0]]);
    checa(pos[pos.length - 1] === alvoId, `${id}, Lista de Compras: ao sair da tabela, a linha editada (9999) não foi para o fim`);
    const gravou = await pag.evaluate((a) => { const i = DB.insumos[a]; return [i.qtdPedir, i.lcIncluir && i.lcIncluir.qtd].join("|"); }, alvoId);
    checa(/9999/.test(gravou), `${id}, Lista de Compras: a quantidade digitada não foi para o produto da linha (${gravou})`);
    checa((await pag.evaluate((a) => JSON.stringify(Object.values(DB.insumos).filter((i) => i.id !== a).map((i) => [i.id, i.qtdPedir, i.lcIncluir && i.lcIncluir.qtd])), alvoId)) === outros, `${id}, Lista de Compras: digitar numa linha mexeu na quantidade de outro produto`);
    // clicar no título com um campo em uso ordena na hora
    const outro = pos[0]; await pag.locator(`#view tr[data-id="${outro}"] input.lc-q`).click(); await pag.waitForTimeout(100);
    checa(!(await clicaTh(pag, LC, "Produto", maior[0])), `${id}, Lista de Compras: título Produto não clicável`);
    const nomes = await colTxt(pag, LC, "Produto", maior[0]); const coll = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
    checa(nomes.every((x, i) => !i || coll.compare(nomes[i - 1], x) <= 0), `${id}, Lista de Compras: clicar no título com o campo em uso não ordenou por Produto (${nomes.slice(0, 4).join(" ¦ ")})`);
    await pag.screenshot({ path: join(PRINTS, "ordenar-lista-compras-1280.png") });
    // marcar as caixas depois de ordenar: a seleção vale para o produto da linha
    const cx = pag.locator(`#view tr[data-id="${alvoId}"] input.lc-ck`);
    if (await cx.count()) { await cx.check(); await pag.waitForTimeout(150); checa((await pag.evaluate(() => JSON.stringify(LC_LOTE_SEL))) === JSON.stringify([alvoId]), `${id}, Lista de Compras: marcar a caixa depois de ordenar selecionou outro produto`); await cx.uncheck(); }
  }
  await S.carrega();

  // --- Folha: dentro do grupo, com os subtotais no lugar ---
  const FO = ["Funcionário", "Líquido"];
  await ir("#/folha", 800);
  const foAntes = await pag.evaluate((s) => { const t = (0, eval)(s)[0]; if (!t) return null; const n = __ot.ncol(t); return __ot.linhas(t).map((tr) => (__ot.fixa(tr, n) ? "F:" : "D:") + __ot.limpo(tr.cells[0]).slice(0, 24)); }, tabelaCom(FO));
  if (checa(foAntes && foAntes.filter((x) => /^F:Subtotal/.test(x)).length >= 2 && foAntes.filter((x) => /^D:/.test(x)).length >= 6, `${id}, Folha: a demo não tem 2 grupos com subtotal e 6 pessoas (${foAntes ? foAntes.length : "sem tabela"})`)) {
    checa(!(await clicaTh(pag, FO, "Líquido")), `${id}, Folha: título Líquido não clicável`); await clicaTh(pag, FO, "Líquido");
    const fo = await pag.evaluate((s) => { const t = (0, eval)(s)[0], n = __ot.ncol(t); let c = 0, ci = 0; for (const th of __ot.hdr(t).cells) { if (/^Líquido/.test(__ot.limpo(th))) ci = c; c += th.colSpan; }
      return __ot.linhas(t).map((tr) => __ot.fixa(tr, n) ? "F:" + __ot.limpo(tr.cells[0]).slice(0, 24) : __ot.num(__ot.val(__ot.cel(tr, ci)))); }, tabelaCom(FO));
    checa(fo.every((x, i) => typeof x !== "string" || x === foAntes[i]), `${id}, Folha: grupo ou subtotal saiu do lugar ao ordenar`);
    let ok = true, mudou = false; for (let i = 1; i < fo.length; i++) if (typeof fo[i] === "number" && typeof fo[i - 1] === "number" && fo[i - 1] < fo[i]) ok = false;
    checa(ok, `${id}, Folha: Líquido ↓ não ficou do maior para o menor dentro de cada grupo (${fo.join(", ").slice(0, 200)})`);
    const nomesDepois = await pag.evaluate((s) => { const t = (0, eval)(s)[0], n = __ot.ncol(t); return __ot.linhas(t).map((tr) => (__ot.fixa(tr, n) ? "F:" : "D:") + __ot.limpo(tr.cells[0]).slice(0, 24)); }, tabelaCom(FO));
    mudou = JSON.stringify(nomesDepois) !== JSON.stringify(foAntes); checa(mudou, `${id}, Folha: ordenar por Líquido ↓ não mudou a ordem de ninguém (a demo precisa de salários diferentes)`);
    // cada pessoa continua no seu grupo
    const grupoDe = (lista) => { const g = {}; let atual = ""; lista.forEach((x) => { if (/^F:/.test(x) && !/^F:Subtotal/.test(x)) atual = x; else if (/^D:/.test(x)) g[x] = atual; }); return g; };
    checa(JSON.stringify(Object.entries(grupoDe(nomesDepois)).sort()) === JSON.stringify(Object.entries(grupoDe(foAntes)).sort()), `${id}, Folha: alguém trocou de grupo ao ordenar`);
    await pag.screenshot({ path: join(PRINTS, "ordenar-folha-1280.png") });
  }
  await pag.evaluate(() => { for (const k of Object.keys(ORD)) delete ORD[k]; });

  // --- Contagem física: as parciais do dia andam com a linha do dia ---
  const CF = ["Data", "Quem contou", "Itens"];
  await ir("#/estoque/contar", 800);
  const temParc = await pag.evaluate(() => { const g = [...document.querySelectorAll("#view tr[data-cont-grupo]")].find((r) => r.nextElementSibling && r.nextElementSibling.hasAttribute("data-cont-parcial")); if (!g) return null;
    document.querySelectorAll("#view tr[data-cont-parcial]").forEach((r) => { r.hidden = false; }); return g.getAttribute("data-cont-grupo"); });
  if (checa(!!temParc, `${id}, Contagem física: a demo não tem um dia com contagens parciais`)) {
    for (const col of ["Itens", "Quem contou", "Data"]) for (const vez of [1, 2]) {
      checa(!(await clicaTh(pag, CF, col)), `${id}, Contagem física: título ${col} não clicável`);
      const okp = await pag.evaluate((ch) => { const ps = [...document.querySelectorAll(`#view tr[data-cont-parcial]`)]; return ps.length > 0 && ps.every((p) => { let a = p.previousElementSibling; while (a && a.hasAttribute("data-cont-parcial")) a = a.previousElementSibling; return a && a.getAttribute("data-cont-grupo") === p.getAttribute("data-cont-parcial"); }); }, temParc);
      checa(okp, `${id}, Contagem física: ordenando por ${col} (${vez}º clique), a parcial se separou do dia dela`);
    }
    await pag.evaluate(() => { for (const k of Object.keys(ORD)) delete ORD[k]; });
  }

  // --- Requisições: "Enviada" ordena pelo instante, não pelo texto ("8 h" × "2 dias") ---
  const RQ = ["Setor", "Quem pediu", "Enviada"];
  await ir("#/estoque/requisicoes", 800);
  const nRq = await pag.evaluate((s) => (0, eval)(s).length, tabelaCom(RQ));
  if (checa(nRq >= 1, `${id}, Requisições: sem tabela que ordena`)) {
    const maiorRq = await pag.evaluate((s) => { const ts = (0, eval)(s); let b = 0; ts.forEach((t, i) => { if (t.tBodies[0].rows.length > ts[b].tBodies[0].rows.length) b = i; }); return b; }, tabelaCom(RQ));
    checa(!(await clicaTh(pag, RQ, "Enviada", maiorRq)), `${id}, Requisições: título Enviada não clicável`);
    const env = await colTxt(pag, RQ, "Enviada", maiorRq); const ts = env.filter(Boolean).map((x) => Date.parse(x));
    checa(ts.length >= 5 && ts.every((x) => !isNaN(x)), `${id}, Requisições: a célula Enviada não traz o instante para ordenar (${env.slice(0, 3).join(" ¦ ")})`);
    checa(ts.every((x, i) => !i || ts[i - 1] <= x), `${id}, Requisições: Enviada ↑ não ficou em ordem de tempo`);
    checa(env.slice(ts.length).every((x) => x === ""), `${id}, Requisições: rascunho (sem envio) não ficou no fim`);
    await pag.evaluate(() => { for (const k of Object.keys(ORD)) delete ORD[k]; });
  }

  // --- Fluxo de Caixa por dia: ordenado por outra coluna, cada linha mostra a sua data ---
  const FX = ["Dia", "Lançamento", "Acumulado"];
  await pag.evaluate(() => { try { localStorage.setItem("flow_fluxo_visao", "dia"); } catch (e) {} });
  await ir("#/financeiro/fluxo-de-caixa", 900);
  const nFx = await pag.evaluate((s) => (0, eval)(s).length, tabelaCom(FX));
  if (checa(nFx === 1, `${id}, Fluxo de Caixa por dia: esperava a tabela do dia a dia que ordena (${nFx})`)) {
    const rep = () => pag.evaluate(() => { const s = [...document.querySelectorAll("#view .fx-dia-rep")]; const c = (e) => getComputedStyle(e, "::after").content; return { n: s.length, comData: s.filter((e) => /\d{2}\/\d{2}\/\d{4}/.test(c(e))).length, ponto: s.filter((e) => e.textContent === "·" && parseFloat(getComputedStyle(e).fontSize) > 0 && (c(e) === "none" || c(e) === "normal")).length, igual: s.every((e) => e.dataset.dia.split("/").reverse().join("-") === e.closest("td").getAttribute("data-ord-v")) }; });
    let r = await rep(); checa(r.n > 20 && r.ponto === r.n && r.igual, `${id}, Fluxo de Caixa por dia: na ordem da tela, as linhas do mesmo dia deviam mostrar "·" (${JSON.stringify(r)})`);
    checa(!(await clicaTh(pag, FX, "Entrada")), `${id}, Fluxo de Caixa por dia: título Entrada não clicável`); await clicaTh(pag, FX, "Entrada");
    r = await rep(); checa(r.comData === r.n, `${id}, Fluxo de Caixa por dia: ordenado por Entrada, cada linha devia mostrar a sua data (${JSON.stringify(r)})`);
    const ent = (await colTxt(pag, FX, "Entrada")).filter(Boolean).map((x) => Number(x.replace(/[^\d,-]/g, "").replace(",", ".")));
    checa(ent.length > 10 && ent.every((x, i) => !i || ent[i - 1] >= x), `${id}, Fluxo de Caixa por dia: Entrada ↓ fora de ordem`);
    await pag.evaluate((s) => (0, eval)(s)[0].tBodies[0].rows[3].scrollIntoView({ block: "center" }), tabelaCom(FX)); await pag.waitForTimeout(250);
    await pag.screenshot({ path: join(PRINTS, "ordenar-fluxo-1280.png") });
    await clicaTh(pag, FX, "Entrada"); r = await rep(); checa(r.ponto === r.n, `${id}, Fluxo de Caixa por dia: de volta à ordem da tela, o "·" devia voltar (${JSON.stringify(r)})`);
    await clicaTh(pag, FX, "Dia"); await clicaTh(pag, FX, "Dia");
    const dias = await colTxt(pag, FX, "Dia"); checa(dias.length > 20 && dias.filter(Boolean).every((x, i, a) => !i || a[i - 1] >= x), `${id}, Fluxo de Caixa por dia: Dia ↓ não ficou do mais novo para o mais antigo`);
    await pag.evaluate(() => { for (const k of Object.keys(ORD)) delete ORD[k]; });
  }
  // visões agrupadas do Fluxo (semana) seguem sem ordenar
  await pag.evaluate(() => { try { localStorage.setItem("flow_fluxo_visao", "semana"); } catch (e) {} viewFinanceiro(); }); await pag.waitForTimeout(600);
  const sem = await pag.evaluate(() => ({ tab: document.querySelectorAll("#view table.fx-tab").length, th: document.querySelectorAll("#view table.fx-tab .ord-th, #view table.fx-sub .ord-th").length }));
  checa(sem.tab === 1 && sem.th === 0, `${id}, Fluxo de Caixa por semana: a visão agrupada não devia ganhar título clicável (${JSON.stringify(sem)})`);
  await pag.evaluate(() => { try { localStorage.removeItem("flow_fluxo_visao"); } catch (e) {} });

  // --- Ponto de equilíbrio: dia da semana ordena de segunda a domingo, não em ordem alfabética ---
  await pag.evaluate(() => { try { closeModal(); } catch (e) {} finTab = "equilibrio"; go("financeiro"); }); await pag.waitForTimeout(900);
  const PE = ["Dia", "Venda média"];
  const dias = () => pag.evaluate(() => { const t = document.querySelector("#view table.pe-tab"); return t ? [...t.tBodies[0].rows].map((tr) => tr.cells[0].textContent.trim().slice(0, 3).toLowerCase()).join(" ") : ""; });
  const peTela = await dias();
  if (checa(/^seg ter qua qui sex s.b dom$/.test(peTela), `${id}, Ponto de equilíbrio: a tabela por dia da semana não apareceu de segunda a domingo ("${peTela}")`)) {
    checa(!(await clicaTh(pag, PE, "Venda média")), `${id}, Ponto de equilíbrio: título Venda média não clicável`);
    const pv = (await colTxt(pag, PE, "Venda média")).filter(Boolean).map((x) => Number(x.replace(/[^\d,-]/g, "").replace(",", ".")));
    checa(pv.length >= 5 && pv.every((x, i) => !i || pv[i - 1] <= x), `${id}, Ponto de equilíbrio: Venda média ↑ fora de ordem (${pv.join(", ")})`);
    await clicaTh(pag, PE, "Dia"); checa((await dias()) === peTela, `${id}, Ponto de equilíbrio: Dia ↑ devia dar segunda a domingo e deu "${await dias()}"`);
    await clicaTh(pag, PE, "Dia"); checa((await dias()) === peTela.split(" ").reverse().join(" "), `${id}, Ponto de equilíbrio: Dia ↓ devia dar domingo a segunda e deu "${await dias()}"`);
    await clicaTh(pag, PE, "Dia"); checa((await dias()) === peTela, `${id}, Ponto de equilíbrio: 3º clique não voltou à ordem da tela`);
  }

  // --- Posição e Produtos seguem com a ordenação própria ---
  for (const [nome, hash] of [["Posição", "#/estoque/posicao"], ["Produtos", "#/produtos"]]) {
    await ir(hash, 800);
    checa((await pag.evaluate(() => location.hash)) === hash, `${id}, ${nome}: o endereço ${hash} não abriu a tela`);
    const p = await pag.evaluate(() => { const t = document.querySelector("#view table"); if (!t) return null; const antes = [...t.tBodies[0].rows].slice(0, 12).map((r) => r.textContent.replace(/\s+/g, " ").trim().slice(0, 30)).join("|");
      return { ord: t.querySelectorAll(".ord-th,[aria-sort]").length, sort: t.querySelectorAll(".th-sort").length, antes }; });
    checa(p && p.ord === 0 && p.sort >= 3, `${id}, ${nome}: devia seguir só com a ordenação própria (${JSON.stringify(p)})`);
    await pag.locator("#view table .th-sort").first().click(); await pag.waitForTimeout(350);
    const d = await pag.evaluate(() => { const t = document.querySelector("#view table"); return { txt: [...t.tBodies[0].rows].slice(0, 12).map((r) => r.textContent.replace(/\s+/g, " ").trim().slice(0, 30)).join("|"), seta: /[↑↓]/.test(t.tHead.textContent), ord: t.querySelectorAll(".ord-th").length }; });
    checa(d.seta && d.ord === 0 && d.txt !== p.antes, `${id}, ${nome}: a ordenação própria parou de funcionar`);
  }
  if (erros.length) falhas.push(`${id}, casos: erro de JS: ${erros.splice(0).join(" ; ").slice(0, 300)}`);
  checa(S.banco.length === 0, `${id}, casos: chamou o banco`);
  await S.ctx.close();
}

async function casosCelular() {
  const S = await abrir(390); const { pag, erros } = S; const id = "390 px";
  const ir = async (hash, ms = 800) => { await pag.evaluate((h) => { try { closeModal(); } catch (e) {} location.hash = h; }, hash); await pag.waitForTimeout(ms); };
  for (const [nome, hash, rot, col, print] of [["Folha", "#/folha", ["Funcionário", "Líquido"], "Líquido", "ordenar-folha-390.png"], ["Requisições", "#/estoque/requisicoes", ["Setor", "Quem pediu"], "Itens", ""], ["Controle de Desperdícios", "#/desperdicios", ["Produto / Insumo", "Motivo"], "Custo total", "ordenar-desperdicio-390.png"]]) {
    await ir(hash);
    const m = await pag.evaluate((s) => { const t = (0, eval)(s).sort((a, b) => b.tBodies[0].rows.length - a.tBodies[0].rows.length)[0]; if (!t) return null; const d = [...document.querySelectorAll("#view .ord-mob")].find((x) => x._ordK === t._ordK); if (!d) return { semLinha: true };
      d.setAttribute("data-teste-mob", "1"); const sel = d.querySelector("select"), b = d.querySelector("button"), r = (e) => { const q = e.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; };
      return { sel: r(sel), bt: r(b), ops: [...sel.options].map((o) => o.textContent), antes: d.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0, dentro: d.getBoundingClientRect().right <= innerWidth + 1, desligado: b.disabled, cabVis: __ot.hdr(t).getBoundingClientRect().height > 4 }; }, tabelaCom(rot));
    if (!checa(m && !m.semLinha, `${id}, ${nome}: a tabela em cartões não ganhou a linha "Ordenar por"`)) continue;
    checa(m.sel[1] >= 44 && m.bt[0] >= 44 && m.bt[1] >= 44, `${id}, ${nome}: "Ordenar por" com alvo de toque menor que 44 px (lista ${m.sel.join("x")}, botão ${m.bt.join("x")})`);
    checa(m.antes === 1 && m.dentro, `${id}, ${nome}: a linha "Ordenar por" não está logo acima da tabela, dentro da tela`);
    checa(m.ops[0] === "Ordem da tela" && m.ops.includes(col) && m.desligado, `${id}, ${nome}: opções do "Ordenar por" erradas (${m.ops.join(", ")})`);
    checa(!m.cabVis, `${id}, ${nome}: no celular a tabela em cartões não devia mostrar a linha de títulos`);
    const base = await pag.evaluate((s) => { const t = (0, eval)(s).sort((a, b) => b.tBodies[0].rows.length - a.tBodies[0].rows.length)[0]; return __ot.foto(t).map((r) => r.id).join(); }, tabelaCom(rot));
    await pag.locator("[data-teste-mob] select").selectOption({ label: col }); await pag.waitForTimeout(200);
    const ler = () => pag.evaluate(([s, col]) => { const t = (0, eval)(s).sort((a, b) => b.tBodies[0].rows.length - a.tBodies[0].rows.length)[0], n = __ot.ncol(t); let c = 0, ci = 0; for (const th of __ot.hdr(t).cells) { if (__ot.limpo(th).replace(/\s*[↑↓]$/, "") === col) ci = c; c += th.colSpan; }
      return { ordem: __ot.foto(t).map((r) => r.id).join(), asc: __ot.ordem(t, ci, 1, "n"), desc: __ot.ordem(t, ci, -1, "n"), bt: document.querySelector("[data-teste-mob] button").textContent.trim(), lat: __ot.lateral() }; }, [tabelaCom(rot), col]);
    // Desperdícios agrupa por dia e a demo tem um item por dia: ali só se confere que nada quebra (a ordem dentro do grupo é provada na Folha)
    const semPar = nome === "Controle de Desperdícios", okOrd = (x) => x === "" || (semPar && x === "sem-comparacao");
    let r = await ler(); checa(okOrd(r.asc) && r.bt === "↑", `${id}, ${nome}: "Ordenar por ${col}" não ordenou do menor para o maior (${r.asc || "ok"}, botão ${r.bt})`);
    checa(r.lat <= 1, `${id}, ${nome}: rolagem lateral de ${r.lat} px com a linha "Ordenar por"`);
    if (print) await pag.screenshot({ path: join(PRINTS, print) });
    await pag.locator("[data-teste-mob] button").tap(); await pag.waitForTimeout(200);
    r = await ler(); checa(okOrd(r.desc) && r.bt === "↓", `${id}, ${nome}: o botão de inverter não inverteu (${r.desc || "ok"}, botão ${r.bt})`);
    await pag.locator("[data-teste-mob] select").selectOption({ label: "Ordem da tela" }); await pag.waitForTimeout(200);
    r = await ler(); checa(r.ordem === base, `${id}, ${nome}: "Ordem da tela" não voltou à ordem da tela`);
    checa((await pag.evaluate(() => Object.keys(ORD).length)) === 0, `${id}, ${nome}: sobrou ordenação ligada`);
    // a linha "Ordenar por" não se repete ao redesenhar e some com a tabela
    await pag.evaluate((h) => { location.hash = "#/dashboard"; }, hash); await pag.waitForTimeout(500);
    checa((await pag.evaluate(() => document.querySelectorAll(".ord-mob").length)) === 0, `${id}, ${nome}: a linha "Ordenar por" ficou na tela depois de sair`);
  }
  if (erros.length) falhas.push(`${id}, casos: erro de JS: ${erros.splice(0).join(" ; ").slice(0, 300)}`);
  await S.ctx.close();
}

// Painel da Lidera (carteira, uso, consultores, formação, um cliente aberto): a mesma varredura nas tabelas do painel
const painel = { telas: 0, tabelas: 0, colunas: 0 };
async function varreduraPainel(largura) {
  const S = await abrir(largura); const { pag, erros, L } = S;
  await pag.evaluate(() => { const b = document.getElementById("fsimBtn"); if (b) b.style.display = ""; });
  await pag.click("#fsimBtn"); await pag.click("#fsimLidera"); await pag.waitForTimeout(1300);
  await pag.evaluate(instalar);
  const pills = await pag.evaluate(() => [...document.querySelectorAll("#adminScreen [data-adm-nav]")].map((b) => b.getAttribute("data-adm-nav")).filter((v, i, a) => a.indexOf(v) === i));
  if (!checa(pills.length >= 3, `painel ${L}: o painel da Lidera não abriu com as áreas (${pills.join(", ")})`)) { await S.ctx.close(); return; }
  const varre = async (nome) => { const r = await pag.evaluate((n) => __ot.varre(n), `Painel › ${nome}, ${L} px`); r.prob.forEach((x) => falhas.push(x)); painel.telas++; painel.tabelas += r.est.tabelas; painel.colunas += r.est.colunas; soma.fora += r.est.fora;
    if (erros.length) falhas.push(`Painel › ${nome}, ${L} px: erro de JS: ${erros.splice(0).join(" ; ").slice(0, 300)}`); return r.est; };
  for (const id of pills) {
    await pag.evaluate((id) => { const b = [...document.querySelectorAll(`#adminScreen [data-adm-nav="${id}"]`)].find((x) => x.getClientRects().length) || document.querySelector(`#adminScreen [data-adm-nav="${id}"]`); b.click(); }, id); await pag.waitForTimeout(800);
    const est = await varre(id);
    if (id === "uso") {
      // "Último acesso" mostra "há 3 dias": ordena pelo instante (data-ord-v), não pelo texto
      const u = await pag.evaluate(() => { const t = [...document.querySelectorAll("#adminScreen table")].find((x) => x._ordK && [...x.querySelectorAll("thead th")].some((c) => /ltimo acesso/.test(c.textContent))); if (!t) return null;
        const th = [...t.querySelectorAll("thead th")].find((c) => /ltimo acesso/.test(c.textContent)); th.click(); const c = +th.dataset.ordc, vs = __ot.linhas(t).map((tr) => __ot.cel(tr, c)).filter(Boolean).map((td) => td.getAttribute("data-ord-v"));
        th.click(); th.click(); return { vs, comAttr: vs.filter((v) => v != null).length }; });
      if (checa(u && u.comAttr === u.vs.length && u.vs.length >= 2, `painel ${L}: a coluna "Último acesso" do Uso não traz o instante para ordenar (${JSON.stringify(u)})`)) {
        // a ordenação do app compara data e hora ao MINUTO (ordData ignora segundos; empate fica na ordem da tela). Os dados "de hoje" do mock
        // (preview_simulacao.js, usoMock) nascem de Date.now() e podem cair no mesmo minuto com segundos trocados (#511/run 50960535796): confere ao minuto.
        const ts = u.vs.filter(Boolean).map((v) => Math.floor(Date.parse(v) / 60000)); checa(ts.every((x, i) => !isNaN(x) && (!i || ts[i - 1] <= x)), `painel ${L}: "Último acesso" ↑ não ficou em ordem de tempo (${u.vs.join(" ¦ ")})`);
        checa(u.vs.slice(ts.length).every((v) => v === ""), `painel ${L}: quem nunca acessou não ficou no fim`); }
      checa(est.tabelas >= 1, `painel ${L}: nenhuma tabela do Uso ordenou`);
    }
    if (id === "gestao") {
      // carteira (paginada) e Números (ordenação própria, pelos dados): o componente não entra; a tabela do Gantt ordena
      for (const v of ["tabela", "numeros", "gantt"]) {
        await pag.evaluate((v) => { GP.view = v; GP_PAG = 0; renderGestao(); }, v); await pag.waitForTimeout(700);
        await pag.evaluate(() => document.querySelectorAll("#adminScreen details").forEach((d) => { d.open = true; })); await pag.waitForTimeout(250);
        const e2 = await varre("gestão › " + v);
        const g = await pag.evaluate(() => ({ cart: [...document.querySelectorAll("#adminScreen table.gp-tbl")].filter((t) => t.getClientRects().length).map((t) => [t.className, t.querySelectorAll(".ord-th").length, !!t._ordK].join(":")).join(" ¦ "), mob: innerWidth <= 640 }));
        if (v !== "gantt" && !g.mob) checa(/^gp-tbl[^:]*:0:false$/.test(g.cart), `painel ${L}, gestão › ${v}: a tabela da carteira não devia ganhar título clicável do componente (${g.cart || "sem tabela"})`);
        if (v === "gantt") checa(e2.tabelas >= 1, `painel ${L}, gestão › gantt: a tabela "Ver como tabela" devia ordenar`);
        if (v === "numeros" && !g.mob) {
          // a ordenação própria dos Números continua valendo: clicar no título troca a coluna e o sentido, e redesenha pelos dados
          const n = await pag.evaluate(async () => { const ler = () => ({ col: (document.querySelector("#adminScreen table.gp-num th[aria-sort=ascending],#adminScreen table.gp-num th[aria-sort=descending]") || { dataset: {} }).dataset.gpNumCol, dir: (document.querySelector("#adminScreen table.gp-num th[aria-sort=ascending],#adminScreen table.gp-num th[aria-sort=descending]") || { getAttribute: () => "" }).getAttribute("aria-sort"), l: [...document.querySelectorAll("#adminScreen table.gp-num tbody tr")].map((tr) => tr.getAttribute("data-gp-num-lin")).join() });
            const a = ler(); document.querySelector('#adminScreen table.gp-num th[data-gp-num-col="nome"] button').click(); await __ot.dorme(300); const b = ler();
            document.querySelector('#adminScreen table.gp-num th[data-gp-num-col="nome"] button').click(); await __ot.dorme(300); const c = ler(); return { a, b, c, ord: Object.keys(ORD).length }; });
          checa(n.b.col === "nome" && n.c.col === "nome" && n.b.dir !== n.c.dir && n.b.l !== n.c.l && n.ord === 0, `painel ${L}, gestão › números: a ordenação própria deixou de funcionar (${JSON.stringify(n).slice(0, 300)})`);
        }
      }
      await pag.evaluate(() => { GP.view = "tabela"; renderGestao(); }); await pag.waitForTimeout(400);
    }
    if (id === "clientes") {
      const abriu = await pag.evaluate(() => { const d = document.querySelector("#admin_listc > div"); if (!d) return false; d.click(); return true; }); await pag.waitForTimeout(700);
      if (abriu) { await varre("cliente aberto"); await pag.evaluate(() => { const b = document.querySelector("#adminScreen [data-adm-voltar]"); if (b) b.click(); }); await pag.waitForTimeout(400); }
    }
    if (id === "config") {
      const temCons = await pag.locator(".adm-cfg-it", { hasText: "Consultores" }).locator("button").count();
      if (temCons) { await pag.locator(".adm-cfg-it", { hasText: "Consultores" }).locator("button").first().click(); await pag.waitForTimeout(700); await varre("Consultores");
        await pag.evaluate(() => { const b = [...document.querySelectorAll("[data-adm-voltar]")].find((x) => x.getClientRects().length); if (b) b.click(); }); await pag.waitForTimeout(500); }
    }
  }
  await pag.evaluate(() => { const b = [...document.querySelectorAll("[data-adm-inicio]")].find((x) => x.getClientRects().length); if (b) b.click(); }); await pag.waitForTimeout(500);
  if (await pag.locator('[data-hub-card="educacao"]').count()) { await pag.click('[data-hub-card="educacao"]'); await pag.waitForTimeout(800); await varre("Formação"); }
  checa(S.banco.length === 0, `painel ${L}: chamou o banco`);
  await S.ctx.close();
}

// Safari e Firefox: o título preso é uma cópia do cabeçalho; o clique nela tem de ordenar e a seta tem de aparecer nela
async function casosCopia() {
  const S = await abrir(1280, 760, true); const { pag, erros } = S; const id = "1280 px, cabeçalho em cópia";
  let feitas = 0;
  for (const [nome, hash, col] of [["Movimentações", "#/estoque/movimentacoes", "Valor"], ["Folha", "#/folha", "Líquido"], ["Contagem física", "#/estoque/contar", "Itens"], ["Lançamentos feitos", "#/financeiro/lancamentos", "Valor"]]) {
    await pag.evaluate((h) => { try { closeModal(); } catch (e) {} if (/lancamentos/.test(h)) lancAba = "feitos"; location.hash = h; }, hash); await pag.waitForTimeout(1000);
    const tem = await pag.evaluate(() => { const t = [...document.querySelectorAll("#view table")].find((x) => x._ordK && x._thfFlut && __ot.vis(x)); if (!t) return null; window.__tc = t;
      let a = t.parentElement; while (a && !(a.scrollHeight > a.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(a).overflowY))) a = a.parentElement; window.__rol = a || document.scrollingElement;
      return { linhas: __ot.linhas(t).length, ths: [...t.querySelectorAll("thead .ord-th")].map((c) => __ot.limpo(c)) }; });
    if (!tem) continue;   // tabela que cabe na largura não usa a cópia
    if (!checa(tem.ths.includes(col), `${id}, ${nome}: a tabela não tem o título "${col}" clicável (${tem.ths.join(", ")})`)) continue;
    const base = await pag.evaluate(() => __ot.foto(window.__tc).map((r) => r.id).join());
    // rola até o cabeçalho de verdade sair da vista: só a cópia fica na tela
    await pag.evaluate(() => { const t = window.__tc, q = window.__rol; q.scrollTop += Math.max(200, t.tHead.getBoundingClientRect().bottom + 120); }); await pag.waitForTimeout(350);
    // coluna fora da largura visível (tabela larga): rola de lado até ela aparecer; a cópia acompanha
    await pag.evaluate((col) => { const t = window.__tc, inv = t._thfFlut && t._thfFlut.nextElementSibling, th = [...t.querySelectorAll("thead th")].find((c) => __ot.limpo(c).replace(/\s*[↑↓]$/, "") === col); if (!inv || !th) return;
      const r = th.getBoundingClientRect(), ir = inv.getBoundingClientRect(); inv.scrollLeft += r.left + r.width / 2 - (ir.left + ir.width / 2); }, col); await pag.waitForTimeout(300);
    const rol0 = await pag.evaluate(() => window.__rol.scrollTop);
    // lista curta: a página não rola o bastante para prender a cópia; aí quem a pessoa clica é o cabeçalho de verdade
    const presa = await pag.evaluate(() => { const f = window.__tc._thfFlut; return !!f && !!f.firstChild && f.firstChild.getBoundingClientRect().top - window.__tc.tHead.getBoundingClientRect().top > 1; });
    if (presa) feitas++;
    const alvo = async () => pag.evaluate(([col, presa]) => { document.querySelectorAll("[data-teste-th]").forEach((e) => e.removeAttribute("data-teste-th")); const f = window.__tc._thfFlut; if (!f || !f.isConnected) return "sem cópia";
      const th = [...(presa ? f : window.__tc).querySelectorAll("thead th")].find((c) => __ot.limpo(c).replace(/\s*[↑↓]$/, "") === col); if (!th) return "cabeçalho sem o título " + col; th.setAttribute("data-teste-th", "1");
      const r = th.getBoundingClientRect(), topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return topo && (topo === th || th.contains(topo)) ? "" : "o título que a pessoa vê não está por cima (" + (topo ? topo.tagName + "." + topo.className : "nada") + ")"; }, [col, presa]);
    const estado = () => pag.evaluate((col) => { const t = window.__tc, f = t._thfFlut, seta = (raiz) => [...raiz.querySelectorAll("thead th")].filter((c) => c.querySelector(".ord-seta")).map((c) => __ot.limpo(c) + c.querySelector(".ord-seta").textContent.trim()).join();
      return { real: seta(t), copia: f ? seta(f) : "sem cópia", ordem: __ot.foto(t).map((r) => r.id).join(), rol: window.__rol.scrollTop, copias: document.querySelectorAll(".thf-flut").length }; }, col);
    for (const [passo, quer] of [[1, col + "↑"], [2, col + "↓"], [3, ""]]) {
      const pr = await alvo(); if (!checa(!pr, `${id}, ${nome}: ${pr}`)) break;
      await pag.locator("[data-teste-th]").click(); await pag.waitForTimeout(350);
      const e = await estado();
      checa(e.real === quer, `${id}, ${nome}: ${passo}º clique no título "${col}" (${presa ? "cópia presa" : "cabeçalho à vista"}) devia dar "${quer || "sem seta"}" e deu "${e.real || "sem seta"}"`);
      checa(e.copia === quer, `${id}, ${nome}: ${passo}º clique: a cópia do cabeçalho não mostra a seta certa ("${e.copia || "sem seta"}", esperado "${quer || "sem seta"}")`);
      checa(Math.abs(e.rol - rol0) <= 1, `${id}, ${nome}: ${passo}º clique na cópia mexeu na rolagem (${rol0} → ${e.rol})`);
      checa(passo === 3 ? e.ordem === base : e.ordem !== base || tem.linhas < 3, `${id}, ${nome}: ${passo}º clique na cópia ${passo === 3 ? "não voltou à ordem da tela" : "não mudou a ordem"}`);
    }
    if (nome === "Movimentações") { await alvo(); await pag.locator("[data-teste-th]").click(); await pag.waitForTimeout(350); await pag.screenshot({ path: join(PRINTS, "ordenar-copia-1280.png") }); }
    await pag.evaluate(() => { for (const k of Object.keys(ORD)) delete ORD[k]; });
  }
  checa(feitas >= 2, `${id}: só ${feitas} tela(s) com a cópia presa conferida(s) (esperado 2 ou mais)`);
  if (erros.length) falhas.push(`${id}: erro de JS: ${erros.splice(0).join(" ; ").slice(0, 300)}`);
  await S.ctx.close();
  return feitas;
}

await varredura(1280);
await varredura(390);
await varreduraPainel(1280);
await varreduraPainel(390);
const copias = await casosCopia();
await casosPc();
await casosCelular();
await nav.close(); srv.close();

checa(soma.telas >= 80, `varredura: só ${soma.telas} telas conferidas nas duas larguras (esperado 80 ou mais)`);
checa(soma.tabelas >= 40, `varredura: só ${soma.tabelas} tabelas ordenadas nas duas larguras (esperado 40 ou mais)`);
checa(soma.colunas >= 250, `varredura: só ${soma.colunas} colunas conferidas (esperado 250 ou mais)`);
checa(soma.n >= 120 && soma.d >= 20 && soma.t >= 60, `varredura: poucas colunas com a ordem conferida pelo valor (número ${soma.n}, data ${soma.d}, texto ${soma.t})`);
checa(soma.fixas >= 10 && soma.filhos >= 2, `varredura: poucas linhas fixas (${soma.fixas}) ou de detalhe (${soma.filhos}) para provar que ficam no lugar`);
checa(soma.fora >= 20, `varredura: só ${soma.fora} tabelas que não devem ordenar foram conferidas (esperado 20 ou mais)`);
checa(painel.telas >= 14 && painel.tabelas >= 3, `painel: só ${painel.telas} telas e ${painel.tabelas} tabelas ordenadas no painel da Lidera`);
checa(soma.celSel >= 4, `varredura: só ${soma.celSel} tabelas em cartões ordenadas pelo "Ordenar por" no celular`);
if (falhas.length) { console.log("ordenar: FALHOU"); const MAXF = +process.env.ORD_MAX || 80; falhas.filter(Boolean).slice(0, MAXF).forEach((f) => console.log(" - " + f)); if (falhas.length > MAXF) console.log(` … e mais ${falhas.length - MAXF}`); process.exit(1); }
console.log(`ordenar: ok, ${soma.telas} telas, ${soma.tabelas} tabelas e ${soma.colunas} colunas conferidas nos três cliques (ordem pelo valor: ${soma.n} de número, ${soma.d} de data, ${soma.t} de texto; ${soma.misto} mistas só com as linhas conferidas), ${soma.fixas} linhas fixas e ${soma.filhos} de detalhe no lugar, ${soma.fora} tabelas que não ordenam, ${soma.celSel} no "Ordenar por" do celular, ${copias} telas com o cabeçalho em cópia, painel da Lidera com ${painel.telas} telas, ${painel.tabelas} tabelas e ${painel.colunas} colunas (prints em ${PRINTS})`);
