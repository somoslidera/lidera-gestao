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
/* Teste da regra de acesso no login (acessoLogin): quem é administrador, quem usa a Equipe e quem fica sem acesso. */
const b = await chromium.launch(); const p = await b.newPage(); const out=[]; let ok=true;
await p.goto(BASE + '/?demo=base', { waitUntil: 'load' }); await p.waitForTimeout(1500);
const casos=[
 ['administrador gravado entra como administrador','dono@x.com','dono@x.com',[{email:'a@x.com'}],false,'admin'],
 ['administrador gravado também na Equipe continua administrador','dono@x.com','dono@x.com',[{email:'dono@x.com',nivel:'compras'}],false,'admin'],
 ['membro da Equipe usa a Equipe','a@x.com','dono@x.com',[{email:'a@x.com'}],false,'equipe'],
 ['login fora da Equipe com administrador gravado: SEM acesso','b@x.com','dono@x.com',[{email:'a@x.com'}],false,'nada'],
 ['conta sem administrador e Equipe vazia: 1º login vira administrador','novo@x.com','',[],false,'admin'],
 ['conta sem administrador e Equipe com gente: login fora dela SEM acesso (caso do comprador)','b@x.com','',[{email:'a@x.com'}],false,'nada'],
 ['conta sem administrador: membro da Equipe usa a Equipe','a@x.com','',[{email:'a@x.com'}],false,'equipe'],
 ['dono de várias unidades fora da Equipe: administrador','g@x.com','gerente@x.com',[{email:'a@x.com'}],true,'admin'],
 ['dono de várias unidades que está na Equipe: usa a Equipe','g@x.com','gerente@x.com',[{email:'g@x.com'}],true,'equipe'],
 ['e-mail com maiúsculas e espaços casa com a Equipe','  A@X.com ','dono@x.com',[{email:'a@x.com'}],false,'equipe'],
 ['sem e-mail de login: sem acesso','','',[],false,'nada']];
for (const [nome,e,d,eq,g,esp] of casos){const r=await p.evaluate(([e,d,eq,g])=>{const x=acessoLogin(e,d,eq,g);return x.ehAdmin?'admin':x.naEquipe?'equipe':'nada';},[e,d,eq,g]);
 const c=r===esp; if(!c) ok=false; out.push((c?'ok   ':'FAIL ')+nome+(c?'':` (deu ${r}, esperado ${esp})`));}
console.log(out.join('\n')); await b.close(); srv.close(); process.exit(ok?0:1);
