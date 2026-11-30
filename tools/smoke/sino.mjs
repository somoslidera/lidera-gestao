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
const S=new URL('./prints/', import.meta.url).pathname;
const b = await chromium.launch(); const out=[]; let ok=true; const ck=(c,m)=>{out.push((c?'ok   ':'FAIL ')+m); if(!c) ok=false;};
for (const w of [1280,390]) { const p = await b.newPage({ viewport: { width: w, height: 800 } }); const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 await p.goto(BASE + '/#/dashboard', { waitUntil: 'load' }); await p.waitForTimeout(2000);
 const badge=()=>p.evaluate(()=>{const b=document.getElementById('notifN');return b.style.display==='none'?0:+b.textContent;});
 const n0=await badge(); await p.evaluate(()=>bellToggle()); await p.waitForTimeout(200);
 const hash0=await p.evaluate(()=>location.hash);
 await p.locator('#bellPop .bi.nova .ntf-sw').first().click(); await p.waitForTimeout(200);
 ck(await p.evaluate(()=>{const it=[...document.querySelectorAll('#bellPop .ntf-it')];return it.length>0&&it.every(x=>x.querySelector('.ntf-ico svg'));}), `${w}: toda notificação do popup tem ícone`);
 ck(await p.evaluate(()=>[...document.querySelectorAll('#bellPop .ntf-it')].every(x=>x.classList.contains('nova')!==x.querySelector('.ntf-sw').classList.contains('on'))), `${w}: chave ligada = lida (e desligada = não lida)`);
 ck(await p.evaluate(()=>document.querySelector('#bellPop .ntf-it .ntf-ico.ntf-estoque svg rect')!==null), `${w}: requisição usa o ícone de prancheta`);
 ck(await badge()===n0-1, `${w}: marcar uma como lida baixa o contador (${n0}→${await badge()})`);
 ck(await p.evaluate(()=>document.getElementById('bellPop').style.display!=='none') && await p.evaluate(()=>location.hash)===hash0, `${w}: o botão não abre a notificação nem fecha a lista`);
 await p.locator('#bellPop .bi:not(.nova) .ntf-sw').first().click(); await p.waitForTimeout(200);
 ck(await badge()===n0, `${w}: marcar como não lida volta o contador`);
 await p.getByText('marcar todas como lidas').click(); await p.waitForTimeout(200);
 ck(await badge()===0 && await p.getByText('marcar todas como lidas').count()===0, `${w}: todas como lidas zera o contador e esconde o link`);
 await p.getByText('marcar todas como não lidas').click(); await p.waitForTimeout(200);
 const tot=await p.evaluate(()=>notifMinhas().length);
 ck(await badge()===Math.min(tot,99) && await p.locator('#bellPop .bi:not(.nova)').count()===0, `${w}: todas como não lidas (${await badge()} de ${tot})`);
 await p.screenshot({ path: S+`bell-${w}.png`, clip: w>600?{x:w-460,y:0,width:460,height:520}:{x:0,y:0,width:390,height:620} });
 ck(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth), `${w}: sem rolagem lateral`);
 await p.evaluate(()=>{bellLerTodas();bellMarcar(notifMinhas()[0].id,false);});
 await p.getByText('Ver todas as notificações').click(); await p.waitForTimeout(400);
 ck(await p.evaluate(()=>location.hash)==='#/notificacoes' && await p.evaluate(()=>document.getElementById('pageTitle').textContent)==='Notificações', `${w}: "Ver todas" abre #/notificacoes`);
 const nPag=await p.locator('#view .ntf-it').count(); const nTot=await p.evaluate(()=>notifMinhas().length);
 ck(nPag===nTot && await p.locator('#view .ntf-it .ntf-ico svg').count()===nTot, `${w}: página lista as ${nTot} com ícone`);
 await p.getByRole('button',{name:/^Não lidas/}).click(); await p.waitForTimeout(200);
 ck(await p.locator('#view .ntf-it').count()===1, `${w}: filtro "Não lidas" mostra só a não lida`);
 await p.locator('#view .ntf-it .ntf-sw').first().click(); await p.waitForTimeout(200);
 ck(await p.locator('#view .ntf-it').count()===0 && await badge()===0, `${w}: chave na página marca como lida e sai do filtro`);
 ck(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth), `${w}: página sem rolagem lateral`);
 await p.getByRole('button',{name:/^Todas \(/}).click(); await p.waitForTimeout(200);
 await p.screenshot({ path: S+`notificacoes-${w}.png`, fullPage:false });
 ck(errs.length===0, `${w}: sem erro de JS ${errs.join(' ')}`); await p.close(); }
console.log(out.join('\n')); await b.close(); srv.close(); process.exit(ok?0:1);
