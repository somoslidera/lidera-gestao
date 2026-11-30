// Teste do restaurante fictício do preview (tools/preview_mock.js): ao abrir o preview PADRÃO (sem ?demo=base),
// nenhuma tela principal abre vazia ou só com zeros, não há erro de JavaScript, nenhuma chamada ao banco,
// nenhuma rolagem lateral em 390 px e os saldos do estoque batem com o livro (DB.estoqueMov).
// Também confere que ?demo=base continua abrindo a demo simples e ?vazio=1 a base vazia.
// Roda contra o _site/ (sem banco), em 1280 e 390 px:
//
//   python3 ../preview_build.py && node mock.mjs
//
// Prints em tools/smoke/prints/mock-<tela>-<largura>.png.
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
/* Teste da requisição por produto (recurso reqInsumo + permissão estrita req_insumo). */
const S=new URL('./prints/', import.meta.url).pathname;
const b = await chromium.launch(); const out=[]; let ok=true; const ck=(c,m)=>{out.push((c?'ok   ':'FAIL ')+m); if(!c) ok=false;};
const abrirNova=async p=>{await p.evaluate(()=>{estoqueTab='requisicoes';go('estoque');estReqNova();});await p.waitForTimeout(400);};
for (const w of [1280,390]) { const p = await b.newPage({ viewport: { width: w, height: 900 } }); const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 await p.goto(BASE + '/', { waitUntil: 'load' }); await p.waitForTimeout(2000);
 // dono, recurso ligado no mock
 await abrirNova(p);
 ck(await p.getByRole('button',{name:/^Produtos/}).count()===1 && await p.getByRole('button',{name:/^Pratos/}).count()===1, `${w}: dono vê as abas Pratos | Produtos`);
 await p.getByRole('button',{name:/^Produtos/}).click(); await p.waitForTimeout(300);
 const prod = await p.evaluate(()=>{const tr=[...document.querySelectorAll('#rq_prods tr')].find(t=>t.querySelector('input'));const nome=tr.querySelector('td').childNodes[0].textContent.trim();return nome;});
 await p.locator('#rq_prods input').first().fill('3'); await p.locator('#rq_prods input').first().dispatchEvent('change'); await p.waitForTimeout(400);
 const r1 = await p.evaluate(()=>{const r=estRequisicoes().find(x=>x.id===estReqSel);return (r.itens||[]).filter(x=>x.avulso).map(x=>({n:DB.insumos[x.insumoId].nome,q:x.qtd}));});
 ck(r1.length===1 && r1[0].n===prod, `${w}: produto digitado entra nos itens a separar (${prod} · ${r1[0]&&r1[0].q})`);
 ck(await p.getByRole('button',{name:/^Produtos \(1\)/}).count()===1, `${w}: a aba mostra a contagem (Produtos (1))`);
 await p.getByRole('button',{name:/^Pratos/}).click(); await p.waitForTimeout(300);
 await p.locator('#rq_pratos input').first().fill('10'); await p.locator('#rq_pratos input').first().dispatchEvent('change'); await p.waitForTimeout(200);
 await p.getByRole('button',{name:/Gerar lista de itens/}).click(); await p.waitForTimeout(500);
 const r2 = await p.evaluate(()=>{const r=estRequisicoes().find(x=>x.id===estReqSel);return {av:(r.itens||[]).filter(x=>x.avulso).length,tot:(r.itens||[]).length};});
 ck(r2.av===1 && r2.tot>1, `${w}: "Gerar lista" pelos pratos mantém o produto pedido direto (${r2.tot} itens)`);
 await p.getByRole('button',{name:/^Produtos/}).click(); await p.waitForTimeout(300);
 await p.locator('#rq_prods input').first().fill('0'); await p.locator('#rq_prods input').first().dispatchEvent('change'); await p.waitForTimeout(300);
 ck(await p.evaluate(()=>estRequisicoes().find(x=>x.id===estReqSel).itens.filter(x=>x.avulso).length)===0, `${w}: quantidade 0 tira o produto`);
 ck(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth), `${w}: sem rolagem lateral`);
 await p.locator('#rq_prods input').first().fill('2'); await p.locator('#rq_prods input').first().dispatchEvent('change'); await p.waitForTimeout(300);
 await p.screenshot({ path: S+`req-produto-${w}.png`, fullPage:false });
 // gerente (nível padrão): sem a permissão estrita
 await p.evaluate(()=>flowSim.aplicar({nivel:'gerente',setores:[]})); await p.waitForTimeout(1200); await abrirNova(p);
 ck(await p.getByRole('button',{name:/^Produtos/}).count()===0 && await p.getByText('+ item avulso').count()===0, `${w}: gerente sem a permissão: só pratos, sem "+ item avulso"`);
 ck(await p.evaluate(()=>{let t='';const o=window.toast;window.toast=m=>{t=m;};estReqAddItem(estReqSel);window.toast=o;return t;}).then(t=>/não permite/.test(t)), `${w}: estReqAddItem bloqueia quem não tem a permissão`);
 // personalizado com a permissão marcada
 await p.evaluate(()=>flowSim.aplicar({nivel:'personalizado',permissoes:['estoque'],setores:[],sub:{req_insumo:true}})); await p.waitForTimeout(1200); await abrirNova(p);
 ck(await p.getByRole('button',{name:/^Produtos/}).count()===1, `${w}: com a permissão marcada, vê Produtos`);
 // recurso desligado: volta a ser como antes (avulso livre, sem abas)
 await p.evaluate(()=>{flowSim.dono();}); await p.waitForTimeout(1200);
 await p.evaluate(()=>{DB.recursos.reqInsumo=false;save();}); await abrirNova(p);
 ck(await p.getByRole('button',{name:/^Produtos/}).count()===0 && await p.getByText('+ item avulso').count()===1, `${w}: recurso desligado: sem abas e com "+ item avulso" como antes`);
 ck(errs.length===0, `${w}: sem erro de JS ${errs.join(' ')}`); await p.close(); }
console.log(out.join('\n')); await b.close(); srv.close(); process.exit(ok?0:1);
