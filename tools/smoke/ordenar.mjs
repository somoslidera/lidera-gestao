// Teste da ordenação por cabeçalho em todas as tabelas de tela (#105).
// Para cada tabela coberta: a ordem inicial é a mesma de antes (o desenho da tela, sem a ordenação ligada); clicar num
// cabeçalho de texto e num de número/data ordena pelo valor (moeda, %, quantidade e data pelo valor, não pelo texto),
// clicar de novo inverte, a seta (↑ ↓) e o aria-sort ficam só na coluna ativa, vazios vão para o fim e as linhas de
// grupo/total ficam no lugar (agrupadas ordenam dentro do grupo). Também confere: tabelas iguais na mesma tela ordenam
// juntas (Lista de Compras, Histórico); editar a quantidade na Lista de Compras não reordena enquanto o campo está em
// uso e reordena ao sair; busca e rolagem continuam; coluna de ações não vira clicável; Posição e Produtos seguem com a
// ordenação própria; no celular a tabela em cartões (table.tc) ganha "Ordenar por" (44 px). Sem erro de JS, sem chamada
// ao banco e sem rolagem lateral nova em 390 px. Roda contra o _site/ (sem banco), em 1280 e 390 px:
//
//   python3 ../preview_build.py && node ordenar.mjs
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
const falhas = [], notas = [];
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
function checa(cond, msg) { if (!cond) falhas.push(msg); }

// Tela: [nome, abrir (JS), cabeçalhos que identificam a tabela, colunas a testar [rótulo, tipo t|n|d], print?]
const CASOS = [
  ["movimentacoes", "location.hash='#/estoque/movimentacoes'", ["Data", "Tipo", "Produto"], [["Produto", "t"], ["Qtd", "n"], ["Data", "d"]], 1],
  ["contar", "location.hash='#/estoque/contar'", ["Quem contou"], [["Quem contou", "t"], ["Itens", "n"]]],
  ["producao", "location.hash='#/estoque/producao'", ["Subproduto", "Custo total"], [["Subproduto", "t"], ["Custo total", "n"]]],
  ["requisicoes", "location.hash='#/estoque/requisicoes'", ["Setor", "Quem pediu"], [["Quem pediu", "t"], ["Itens", "n"]]],
  ["baixa-vendas", "location.hash='#/estoque/baixa-por-vendas'", ["Pratos", "Custo baixado"], [["Origem", "t"], ["Custo baixado", "n"]]],
  ["historico", "location.hash='#/estoque/historico-de-compras'", ["NF nº", "Preço unit."], [["Fornecedor", "t"], ["Total", "n"]]],
  ["lista-compras", "location.hash='#/estoque/lista-de-compras'", ["Qtd a pedir"], [["Produto", "t"], ["Qtd a pedir", "n"]], 1],
  ["kardex", "location.hash='#/estoque/posicao';setTimeout(()=>estKardex(Object.values(DB.insumos).sort((a,b)=>estMovs().filter(m=>m.insumoId===b.id).length-estMovs().filter(m=>m.insumoId===a.id).length)[0].id),300)", ["Custo un.", "Saldo", "Origem"], [["Tipo", "t"], ["Saldo", "n"]]],
  ["contagem-detalhe", "location.hash='#/estoque/contar';setTimeout(()=>estContagemVer(estContagens()[0].id),300)", ["Livro", "Contado"], [["Produto", "t"], ["Diferença", "n"]]],
  ["lancamentos", "location.hash='#/financeiro/lancamentos';setTimeout(()=>{lancAba='feitos';viewFinanceiro();},300)", ["Subcategoria", "NF nº"], [["Fornecedor", "t"], ["Valor", "n"], ["Data", "d"]], 1, "pc"],
  ["fluxo", "location.hash='#/financeiro/fluxo-de-caixa'", ["Acumulado"], [["Lançamento", "t"], ["Entrada", "n"]], 0, "pc"],
  ["folha", "location.hash='#/folha'", ["Funcionário", "Líquido"], [["Funcionário", "t"], ["Líquido", "n"]], 1],
  ["dre", "location.hash='#/financeiro/dre'", ["R$", "% receita"], [["R$", "n"]], 1],
  ["cmv", "location.hash='#/cmv'", ["Sem.", "Estoque inicial"], [["CMV", "n"], ["Data", "d"]], 1],
  ["equipe", "location.hash='#/equipe'", ["Nível de acesso"], [["Nome", "t"], ["Áreas", "n"]]],
  ["buffet-relatorio", "location.hash='#/buffet';setTimeout(()=>{buffetSub='hist';viewBuffet();},300)", ["Abertura", "Reposição"], [["Prato", "t"], ["Custo", "n"]]],
  ["buffet-semana", "location.hash='#/buffet';setTimeout(()=>{buffetSub='sem';viewBuffet();},300)", ["Semana (kg)"], [["Prato", "t"], ["R$/kg", "n"]]],
];

// funções que rodam na página (independentes do código de ordenação do app)
const AJUDA = `window.__ot={
  txt(n){let s='';for(const c of n.childNodes){if(c.nodeType===3)s+=c.nodeValue;else if(c.nodeType===1&&!/^(BUTTON|SELECT|INPUT|TEXTAREA|svg)$/i.test(c.tagName)&&!c.classList.contains('print-only')&&!c.classList.contains('ord-seta'))s+=' '+this.txt(c);}return s.replace(/\\s+/g,' ').trim();},
  val(td){if(!td)return '';let t=this.txt(td);if(!t||t==='—'){const i=td.querySelector('input:not([type=checkbox]),select');if(i){t=i.tagName==='SELECT'?'':i.value;if(/^-?\\d+(\\.\\d+)?$/.test(t))t=t.replace('.',',');}}return (t==='—'||t==='-')?'':t;},
  num(s){const m=String(s).replace(/\\u2212/g,'-').match(/^\\(?\\s*([+-])?\\s*(?:R\\$\\s*)?([+-])?\\s*(\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:,(\\d+))?/);if(!m)return null;let v=+(m[3].replace(/\\./g,'')+(m[4]?'.'+m[4]:''));return (m[1]==='-'||m[2]==='-')?-v:v;},
  data(s){let m=String(s).match(/(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?/);if(!m)return null;let a=m[3]?+m[3]:2000;if(a<100)a+=2000;return a*1e4+(+m[2])*100+(+m[1]);},
  roots(){return ['view','modalRoot','admin_main'].map(i=>document.getElementById(i)).filter(Boolean);},
  hdr(t){if(t.tHead){const rs=[...t.tHead.rows].filter(r=>!/lanc-filtro/.test(r.className));return rs[rs.length-1];}return t.querySelector('tbody>tr[data-ord-cab]');},
  labels(t){const h=this.hdr(t);return h?[...h.cells].map(c=>this.txt(c)):[];},
  tabelas(hs){const out=[];this.roots().forEach(r=>r.querySelectorAll('table').forEach(t=>{const l=this.labels(t);if(hs.every(h=>l.includes(h))&&t.offsetParent)out.push(t);}));return out;},
  col(t,lab){let ci=0;for(const c of this.hdr(t).cells){if(this.txt(c)===lab)return ci;ci+=c.colSpan;}return -1;},
  cel(tr,c){let ci=0;for(const td of tr.cells){if(ci===c)return td;ci+=td.colSpan;}return null;},
  sep(tr,n){if(tr.hasAttribute('data-ord-fixo')||tr.hasAttribute('data-ord-cab'))return true;let k=0;for(const c of tr.cells){if(c.colSpan>1)return true;k++;}if(k!==n)return true;
    if(/(^|\\s)(total|tot|grp|sec|cat|dre-cat|bf-cat)(\\s|$)/.test(tr.className))return true;return /^(\\(=\\)|(sub)?total\\b|ano$)/i.test(this.txt(tr.cells[0]||tr));},
  ncol(t){return [...this.hdr(t).cells].reduce((s,c)=>s+c.colSpan,0);},
  ids(t){return [...t.tBodies].flatMap(b=>[...b.rows]).map(tr=>(tr.getAttribute('data-n')||'')+'|'+tr.textContent.replace(/\\s+/g,' ').trim().slice(0,90));},
  // confere a ordem de uma coluna: devolve '' ou o problema
  confere(t,lab,tipo,d){const c=this.col(t,lab),n=this.ncol(t);if(c<0)return 'coluna '+lab+' não achada';let segs=[[]];
    for(const b of t.tBodies){for(const tr of b.rows){if(this.sep(tr,n)){segs.push([]);continue;}segs[segs.length-1].push(tr);}segs.push([]);}
    let comp=0;for(const sg of segs){const vs=sg.map(tr=>{const v=this.val(this.cel(tr,c));const x=v===''?null:tipo==='t'?v:tipo==='d'?(this.data(v)??this.num(v)):this.num(v);return x;});
      let vazio=false,prev=null;for(const x of vs){if(x==null){vazio=true;continue;}if(vazio)return 'valor depois de vazio em '+lab;
        if(prev!=null){const r=tipo==='t'?prev.localeCompare(x,'pt-BR',{sensitivity:'base',numeric:true}):(prev-x);if(r*d>0)return lab+': fora de ordem ('+prev+' antes de '+x+')';comp++;}prev=x;}}
    return comp?'':'nenhuma comparação em '+lab;},
  seta(t,lab){const h=this.hdr(t);const out=[];for(const c of h.cells){const s=c.querySelector('.ord-seta');if(s)out.push(this.txt(c)+s.textContent.trim()+'|'+c.getAttribute('aria-sort'));}return out.join(',');},
  lateral(){return document.documentElement.scrollWidth>document.documentElement.clientWidth+1;}
};`;

// Com o cabeçalho fixo (#138), o th de outra tabela (ou o botão Simular) pode ficar por cima do ponto do clique
// quando o Playwright rola só o necessário. Centraliza o th antes de clicar, como a pessoa faz ao ver a tabela.
async function clicaTh(pag) { await pag.locator('[data-teste="th"]').evaluate((e) => e.scrollIntoView({ block: "center" })); await pag.waitForTimeout(80); await pag.click('[data-teste="th"]'); }
async function abrirTela(pag, js) { await pag.evaluate(js); await pag.waitForTimeout(1100); }
async function marcarTh(pag, hs, lab, i = 0) {
  return pag.evaluate(([hs, lab, i]) => { document.querySelectorAll("[data-teste]").forEach((e) => e.removeAttribute("data-teste"));
    const t = __ot.tabelas(hs)[i]; if (!t) return false; const h = __ot.hdr(t); const th = [...h.cells].find((c) => __ot.txt(c) === lab); if (!th) return false; th.setAttribute("data-teste", "th"); return th.classList.contains("ord-th"); }, [hs, lab, i]);
}

async function rodar(largura) {
  const mob = largura < 600;
  const ctx = await nav.newContext({ viewport: { width: largura, height: mob ? 844 : 900 }, hasTouch: mob, deviceScaleFactor: 2 });
  const pag = await ctx.newPage();
  const erros = [], banco = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) banco.push(r.url()); });
  await pag.goto(BASE + "/", { waitUntil: "load" });
  await pag.waitForFunction(() => typeof DB !== "undefined" && DB.insumos && Object.keys(DB.insumos).length > 5, null, { timeout: 30000 });
  await pag.waitForTimeout(2000);
  await pag.evaluate(AJUDA);

  for (const [nome, abrir, hs, cols, print, soPc] of CASOS) {
    const tag = `${largura}px ${nome}`;
    if (mob && soPc) { notas.push(`${tag}: no celular a tela mostra uma lista própria (sem tabela); ordenação só no computador`); continue; }
    await pag.evaluate(() => { try { closeModal(); } catch (e) {} });
    // ordem padrão: a mesma do desenho com a ordenação desligada
    const semOrd = await pag.evaluate(async ([abrir, hs]) => {
      const orig = window.ordTabelas; window.ordTabelas = () => {}; try { closeModal(); } catch (e) {}
      eval(abrir); await new Promise((r) => setTimeout(r, 1000)); const t = __ot.tabelas(hs)[0]; const a = t ? __ot.ids(t) : null; window.ordTabelas = orig; return a;
    }, [abrir, hs]);
    await pag.evaluate(() => { try { closeModal(); } catch (e) {} for (const k in ORD) delete ORD[k]; location.hash = "#/dashboard"; });
    await pag.waitForTimeout(700);
    await abrirTela(pag, abrir);
    const ini = await pag.evaluate((hs) => { const t = __ot.tabelas(hs)[0]; return t ? { ids: __ot.ids(t), seta: __ot.seta(t), lat: __ot.lateral(), tc: t.classList.contains("tc"), n: __ot.tabelas(hs).length } : null; }, hs);
    if (!ini) { checa(false, `${tag}: tabela não encontrada`); continue; }
    checa(semOrd && JSON.stringify(semOrd) === JSON.stringify(ini.ids), `${tag}: a ordem inicial mudou em relação ao desenho da tela`);
    checa(!ini.seta, `${tag}: seta aparece antes de clicar (${ini.seta})`);
    // coluna de ações (cabeçalho vazio) não é clicável
    const acao = await pag.evaluate((hs) => { const t = __ot.tabelas(hs)[0]; return [...__ot.hdr(t).cells].filter((c) => !__ot.txt(c) && c.classList.contains("ord-th")).length; }, hs);
    checa(acao === 0, `${tag}: coluna sem título virou clicável`);
    const usaSeletor = mob && ini.tc;
    for (const [lab, tipo] of cols) {
      for (const d of [1, -1]) {
        if (usaSeletor) {
          const ok = await pag.evaluate(([hs, lab, d]) => { const t = __ot.tabelas(hs)[0]; const anc = t.parentElement.classList.contains("scroll-x") ? t.parentElement : t; let m = anc.previousElementSibling;
            const todas = [...document.querySelectorAll(".ord-mob")]; if (!m || !m.classList.contains("ord-mob")) m = todas.find((x) => x._ordK === t._ordK); if (!m) return "sem seletor";
            const sel = m.querySelector("select"); const op = [...sel.options].find((o) => o.textContent === lab); if (!op) return "sem a opção " + lab;
            if (d === 1) { sel.value = op.value; sel.dispatchEvent(new Event("change", { bubbles: true })); } else m.querySelector("button").click(); return ""; }, [hs, lab, d]);
          checa(!ok, `${tag}: Ordenar por (${lab}): ${ok}`);
        } else {
          const clic = await marcarTh(pag, hs, lab);
          checa(clic, `${tag}: cabeçalho ${lab} não é clicável`);
          if (!clic) break;
          await clicaTh(pag);
        }
        await pag.waitForTimeout(250);
        const r = await pag.evaluate(([hs, lab, tipo, d]) => { const ts = __ot.tabelas(hs); const prob = ts.map((t) => __ot.confere(t, lab, tipo, d)).filter((x) => x && !/nenhuma comparação/.test(x));
          const alguma = ts.some((t) => !__ot.confere(t, lab, tipo, d)); return { prob, alguma, seta: __ot.seta(ts[0]) }; }, [hs, lab, tipo, d]);
        checa(!r.prob.length && r.alguma, `${tag}: ${d > 0 ? "↑" : "↓"} ${r.prob[0] || "nada comparado"}`);
        const esperado = `${lab}${d > 0 ? "↑" : "↓"}|${d > 0 ? "ascending" : "descending"}`;
        checa(r.seta === esperado, `${tag}: seta "${r.seta}", esperado "${esperado}"`);
      }
    }
    if (ini.n > 1) {   // tabelas iguais na mesma tela ordenam juntas
      const juntas = await pag.evaluate(([hs, lab, tipo]) => __ot.tabelas(hs).filter((t) => __ot.seta(t)).length, [hs, cols[0][0], cols[0][1]]);
      checa(juntas === ini.n, `${tag}: só ${juntas} de ${ini.n} tabelas iguais ganharam a ordem`);
    }
    if (usaSeletor) {
      const alt = await pag.evaluate(() => { const m = document.querySelector(".ord-mob"); if (!m) return 0; return Math.min(m.querySelector("select").getBoundingClientRect().height, m.querySelector("button").getBoundingClientRect().height); });
      checa(alt >= 44, `${tag}: seletor "Ordenar por" com ${alt} px (mínimo 44)`);
    }
    const lat = await pag.evaluate(() => __ot.lateral());
    if (ini.lat) notas.push(`${tag}: a tela já tinha rolagem lateral antes de ordenar (não é desta mudança)`);
    else checa(!lat, `${tag}: rolagem lateral depois de ordenar`);
    if (print) { await pag.evaluate((hs) => { document.documentElement.style.scrollBehavior = "auto"; const t = __ot.tabelas(hs)[0]; const a = (t.parentElement.classList.contains("scroll-x") ? t.parentElement : t); const alvo = a.previousElementSibling && a.previousElementSibling.classList.contains("ord-mob") ? a.previousElementSibling : t; alvo.scrollIntoView({ block: "start" }); let el = alvo; while (el && el !== document.body) { if (el.scrollTop > 0) { el.scrollTop = Math.max(0, el.scrollTop - 90); break; } el = el.parentElement; } window.scrollBy(0, -90); }, hs); await pag.waitForTimeout(200); await pag.screenshot({ path: join(PRINTS, `ordenar-${nome}-${largura}.png`) }); }
  }

  // Lista de Compras: busca continua; editar a quantidade não reordena com o campo em uso e reordena ao sair
  await pag.evaluate(() => { try { closeModal(); } catch (e) {} for (const k in ORD) delete ORD[k]; });
  await abrirTela(pag, "location.hash='#/estoque/lista-de-compras'");
  const lc = await pag.evaluate(() => { const ts = __ot.tabelas(["Qtd a pedir"]).filter((t) => t.tBodies[0].rows.length >= 3); return ts.length ? __ot.tabelas(["Qtd a pedir"]).indexOf(ts[0]) : -1; });
  checa(lc >= 0, `${largura}px lista-compras: nenhum fornecedor com 3 itens para testar a edição`);
  if (lc >= 0) {
    if (mob) { await pag.evaluate((i) => { const t = __ot.tabelas(["Qtd a pedir"])[i]; t.querySelector(".ord-th[data-ordc]"); }, lc); }
    await marcarTh(pag, ["Qtd a pedir"], "Qtd a pedir", lc); await clicaTh(pag); await pag.waitForTimeout(250);
    const antes = await pag.evaluate((i) => { const t = __ot.tabelas(["Qtd a pedir"])[i]; const tr = t.tBodies[0].rows[0]; tr.querySelector("input").setAttribute("data-teste", "qtd"); return { ids: __ot.ids(t), n: tr.getAttribute("data-n") }; }, lc);
    await pag.click('[data-teste="qtd"]'); await pag.fill('[data-teste="qtd"]', "9999"); await pag.waitForTimeout(500);
    const durante = await pag.evaluate((i) => __ot.ids(__ot.tabelas(["Qtd a pedir"])[i]), lc);
    checa(JSON.stringify(durante.map((x) => x.split("|")[0])) === JSON.stringify(antes.ids.map((x) => x.split("|")[0])), `${largura}px lista-compras: reordenou enquanto o campo estava em uso`);
    await pag.evaluate(() => document.activeElement.blur()); await pag.waitForTimeout(900);
    const depois = await pag.evaluate(([n]) => { const t = __ot.tabelas(["Qtd a pedir"]).find((x) => [...x.tBodies[0].rows].some((r) => r.getAttribute("data-n") === n)); const rs = [...t.tBodies[0].rows].filter((r) => r.getAttribute("data-n")); return { ult: rs[rs.length - 1].getAttribute("data-n"), ok: __ot.confere(t, "Qtd a pedir", "n", 1) }; }, [antes.n]);
    checa(depois.ult === antes.n && !depois.ok, `${largura}px lista-compras: depois de sair do campo, o produto com 9999 devia ir para o fim (${depois.ult}; ${depois.ok})`);
    // busca: o que está escondido continua escondido depois de ordenar
    const busca = await pag.evaluate(() => { lcFiltrar("a"); const esc = () => [...document.querySelectorAll(".lc-card tbody tr")].filter((r) => r.style.display === "none").length; const e1 = esc();
      const th = document.querySelector(".lc-card .ord-th"); if (!th) return { e1, e2: -1, sem: document.querySelectorAll(".lc-card table").length }; th.click(); return { e1, e2: esc() }; });
    checa(busca.e1 > 0 && busca.e1 === busca.e2, `${largura}px lista-compras: a busca perdeu o filtro ao ordenar (${busca.e1} → ${busca.e2}${busca.sem!=null?", tabelas "+busca.sem:""})`);
    await pag.evaluate(() => lcFiltrar(""));
    await pag.evaluate(() => { const v = DB.insumos[Object.keys(DB.insumos).find((k) => DB.insumos[k].nome === document.querySelector('[data-teste="qtd"]')?.closest("tr")?.getAttribute("data-n"))]; });
  }

  // Fluxo de caixa: ordenar não mexe na rolagem (no computador; no celular o Fluxo não tem tabela)
  if (!mob) { await abrirTela(pag, "location.hash='#/financeiro/fluxo-de-caixa'");
  const rol = await pag.evaluate(async () => { const t0 = document.querySelector("#view table"); let el = t0; while (el && el !== document.body) { const cs = getComputedStyle(el); if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 50) break; el = el.parentElement; } if (!el || el === document.body) el = document.scrollingElement; el.scrollTop = 600; await new Promise((r) => setTimeout(r, 200)); const a = el.scrollTop;
    const th = [...document.querySelectorAll("#view .ord-th")].find((c) => __ot.txt(c) === "Saída"); if (!th) return { a, b: -1 }; th.click(); await new Promise((r) => setTimeout(r, 300)); return { a, b: el.scrollTop }; });
  checa(rol.a > 0 && rol.a === rol.b, `${largura}px fluxo: a rolagem mudou ao ordenar (${rol.a} → ${rol.b})`); }

  // Posição e Produtos continuam com a ordenação própria (thS), sem a genérica
  for (const [h, n] of [["#/estoque/posicao", "posição"], ["#/produtos", "produtos"]]) {
    await abrirTela(pag, `location.hash='${h}'`);
    const p = await pag.evaluate(() => ({ propria: document.querySelectorAll("#view .th-sort").length, generica: document.querySelectorAll("#view table .th-sort").length ? [...document.querySelectorAll("#view table")].filter((t) => t.querySelector(".th-sort") && t.querySelector(".ord-th")).length : 0 }));
    checa(p.propria > 0 && p.generica === 0, `${largura}px ${n}: devia manter só a ordenação própria (th-sort ${p.propria}, genérica ${p.generica})`);
  }

  // Gestão de Projetos (admin, painel de mentira do preview)
  await pag.evaluate(() => flowSim.painel()); await pag.waitForTimeout(1500);
  await pag.evaluate(() => { adminModo = "gestao"; adminSel = null; GP.view = "tabela"; renderAdminMain(); }); await pag.waitForTimeout(800);
  const gpTem = await pag.evaluate(() => __ot.tabelas(["Cliente", "Situação", "Etapa atual"]).length);
  if (mob && !gpTem) notas.push(`${largura}px gestão de projetos: no celular a carteira aparece em cartões (sem tabela)`);
  const gp = gpTem ? await marcarTh(pag, ["Cliente", "Situação", "Etapa atual"], "Cliente") : !mob;
  if (gpTem || !mob) checa(gp, `${largura}px gestão de projetos: cabeçalho Cliente não é clicável`);
  if (gp && gpTem) { await clicaTh(pag); await pag.waitForTimeout(250); await clicaTh(pag); await pag.waitForTimeout(250);
    const r = await pag.evaluate(() => __ot.confere(__ot.tabelas(["Cliente", "Situação", "Etapa atual"])[0], "Cliente", "t", -1)); checa(!r, `${largura}px gestão de projetos: ${r}`);
    if (!mob) await pag.screenshot({ path: join(PRINTS, `ordenar-gestao-${largura}.png`) }); }

  checa(!erros.length, `${largura}px: erro de JS: ${erros.slice(0, 3).join(" | ")}`);
  checa(!banco.length, `${largura}px: chamada ao banco: ${banco[0]}`);
  await ctx.close();
}

await rodar(1280);
await rodar(390);
await nav.close(); srv.close();
notas.forEach((n) => console.log("nota: " + n));
if (falhas.length) { console.log(`ordenar: FALHOU (${falhas.length})`); falhas.forEach((f) => console.log(" - " + f)); process.exit(1); }
console.log("ordenar: ok (1280 e 390 px)");
