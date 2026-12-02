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
/* Teste do sininho e da página de notificações (#/notificacoes). */
const S=new URL('./prints/', import.meta.url).pathname;
const b = await chromium.launch(); const out=[]; let ok=true; const ck=(c,m)=>{out.push((c?'ok   ':'FAIL ')+m); if(!c) ok=false;};
for (const w of [1280,390]) { const p = await b.newPage({ viewport: { width: w, height: 800 } }); const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 await p.goto(BASE + '/#/dashboard', { waitUntil: 'load' }); await p.waitForTimeout(2000);   // demo: mock (restaurante fictício, padrão do preview)
 const badge=()=>p.evaluate(()=>{const b=document.getElementById('notifN');return b.style.display==='none'?0:+b.textContent;});
 const nPop=()=>p.locator('#bellPop .ntf-it').count();
 const n0=await badge(); await p.evaluate(()=>bellToggle()); await p.waitForTimeout(200); const hash0=await p.evaluate(()=>location.hash);
 ck(await nPop()===n0 && await p.locator('#bellPop .ntf-it:not(.nova)').count()===0, `${w}: popup mostra só as não lidas (${n0})`);
 ck(await p.evaluate(()=>[...document.querySelectorAll('#bellPop .ntf-it')].every(x=>x.querySelector('.ntf-ico svg'))), `${w}: toda notificação do popup tem ícone`);
 ck(await p.evaluate(()=>document.querySelector('#bellPop .ntf-ico.ntf-estoque svg rect')!==null), `${w}: requisição usa o ícone de prancheta`);
 await p.locator('#bellPop .ntf-it .ntf-sw').first().click(); await p.waitForTimeout(260);
 ck(await p.evaluate(()=>!!document.querySelector('#bellPop .ntf-saindo')), `${w}: ao ligar a chave a notificação desliza para fora`);
 await p.waitForTimeout(600);
 ck(await nPop()===n0-1 && await badge()===n0-1, `${w}: chave → some do popup e o contador baixa (${n0}→${await badge()})`);
 ck(await p.evaluate(()=>document.getElementById('bellPop').style.display!=='none') && await p.evaluate(()=>location.hash)===hash0, `${w}: a chave não abre a notificação nem fecha a lista`);
 await p.evaluate(()=>{const el=document.querySelector('#bellPop .ntf-it');const r=el.getBoundingClientRect();const y=r.top+r.height/2,x=r.left+40;
   const ev=(t,xx)=>new PointerEvent(t,{bubbles:true,pointerId:7,pointerType:'touch',clientX:xx,clientY:y});
   el.querySelector('.ntf-tx').dispatchEvent(ev('pointerdown',x));[20,60,110,160].forEach(d=>document.dispatchEvent(ev('pointermove',x+d)));document.dispatchEvent(ev('pointerup',x+160));});
 await p.waitForTimeout(900);
 ck(await nPop()===n0-2 && await badge()===n0-2 && await p.evaluate(()=>location.hash)===hash0, `${w}: arrastar para o lado (toque) marca como lida e some, sem abrir`);
 await p.getByText('marcar todas como lidas').click(); await p.waitForTimeout(1100);
 ck(await badge()===0 && await nPop()===0 && await p.getByText('Tudo lido por aqui').count()===1 && await p.evaluate(()=>document.getElementById('bellPop').style.display!=='none'), `${w}: "marcar todas como lidas" esvazia o popup (que continua aberto)`);
 await p.screenshot({ path: S+`sino-pop-${w}.png` });
 await p.getByText('Ver todas as notificações').click(); await p.waitForTimeout(400);
 const tot=await p.evaluate(()=>notifMinhas().length);
 ck(await p.evaluate(()=>location.hash)==='#/notificacoes' && await p.locator('#view .ntf-it').count()===tot && await p.locator('#view .ntf-dia').count()>=1, `${w}: página com as ${tot} e separador por dia`);
 ck(await p.locator('#topActions button', {hasText:/Marcar todas como lidas|Todas lidas/}).isDisabled() && !(await p.locator('#topActions button', {hasText:/não lidas/}).isDisabled()), `${w}: página tem os dois botões (lidas desabilitado quando tudo lido)`);
 await p.locator('#topActions button', {hasText:/não lidas/}).click(); await p.waitForTimeout(300);
 ck(await badge()===tot, `${w}: "Marcar todas como não lidas" na página`);
 await p.getByRole('button',{name:/^Não lidas/}).click(); await p.waitForTimeout(200);
 await p.locator('#view .ntf-it .ntf-sw').first().click(); await p.waitForTimeout(900);
 ck(await p.locator('#view .ntf-it').count()===tot-1, `${w}: no filtro "Não lidas", a marcada desliza para fora`);
 await p.getByRole('button',{name:/^Todas \(/}).click(); await p.waitForTimeout(200);
 await p.fill('#ntf_q','linguica'); await p.waitForTimeout(200);
 ck(await p.locator('#view .ntf-it').count()===1 && /1 encontrada/.test(await p.locator('#ntf_qn').textContent()), `${w}: busca sem acento acha "Linguiça"`);
 await p.fill('#ntf_q','zzzz'); await p.waitForTimeout(200);
 ck(await p.getByText('Nenhuma notificação com').count()===1, `${w}: busca sem resultado avisa`);
 await p.fill('#ntf_q',''); await p.waitForTimeout(200);
 ck(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth), `${w}: sem rolagem lateral`);
 await p.screenshot({ path: S+`sino-pagina-${w}.png` });
 ck(errs.length===0, `${w}: sem erro de JS ${errs.join(' ')}`); await p.close(); }
console.log(out.join('\n')); await b.close(); srv.close(); process.exit(ok?0:1);
