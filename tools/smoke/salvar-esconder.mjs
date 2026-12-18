// Sair da aba com gravação na fila manda a gravação na hora (#343).
// No celular, trocar de app congela ou descarta a aba. Antes, a gravação esperava os 800 ms do pushCloud e saía tarde,
// morrendo no meio ("Load failed" no iPhone, "Failed to fetch" no Android).
//
// O preview não tem banco (sb = null), então este smoke não abre o navegador: tira do _site/index.html o salvarAoEsconder
// e os dois ouvintes, e roda em Node com um cloudFlush falso. Confere:
//   1) aba escondida com gravação 'pending' → cancela o timer de 800 ms e grava na hora;
//   2) pagehide faz o mesmo;
//   3) 'saving', 'error', 'saved' e conflito não disparam outra gravação;
//   4) aba voltando a ficar visível não grava, salvo com gravação que falhou na fila de nova tentativa (salvarAoVoltar);
//   5) sem nuvem (modo local), não faz nada.
//
//   python3 ../preview_build.py && node salvar-esconder.mjs
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const AQUI = dirname(fileURLToPath(import.meta.url));
const html = await readFile(resolve(AQUI, "../../_site/index.html"), "utf8");
const falhas = [];
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

const ini = html.indexOf("function salvarAoEsconder");
const fimMarca = "window.addEventListener('pagehide',salvarAoEsconder);";
const fim = html.indexOf(fimMarca, ini);
if (ini < 0 || fim < 0) { console.error("salvar-esconder: não achei o salvarAoEsconder no _site/index.html"); process.exit(1); }
const codigo = html.slice(ini, fim + fimMarca.length);

const ouvDoc = {}, ouvWin = {};
const ctx = {
  console,
  document: { visibilityState: "visible", addEventListener: (ev, fn) => { (ouvDoc[ev] ||= []).push(fn); } },
  clearTimeout: (t) => { ctx.__limpou.push(t); },
  __limpou: [], __flush: 0,
};
ctx.window = { _cloudT: 42, addEventListener: (ev, fn) => { (ouvWin[ev] ||= []).push(fn); } };
vm.createContext(ctx);
vm.runInContext(`
let CLOUD=true, sb={}, ORG={id:'org-smoke'}, CLOUD_CONFLICT=false, SAVE_STATE='pending';
function cloudFlush(){globalThis.__flush++;SAVE_STATE='saving';}
${codigo}
globalThis.__set=(k,v)=>{({CLOUD:()=>CLOUD=v,SAVE_STATE:()=>SAVE_STATE=v,CLOUD_CONFLICT:()=>CLOUD_CONFLICT=v,_SALVAR_REPETIR:()=>_SALVAR_REPETIR=v})[k]();};
`, ctx);

const esconder = () => { ctx.document.visibilityState = "hidden"; (ouvDoc.visibilitychange || []).forEach((f) => f()); };
const mostrar = () => { ctx.document.visibilityState = "visible"; (ouvDoc.visibilitychange || []).forEach((f) => f()); };
const pagehide = () => (ouvWin.pagehide || []).forEach((f) => f());
const zera = (estado) => { ctx.__flush = 0; ctx.__limpou = []; ctx.__set("SAVE_STATE", estado); };

checa((ouvDoc.visibilitychange || []).length === 1, "ouvinte de visibilitychange não registrado");
checa((ouvWin.pagehide || []).length === 1, "ouvinte de pagehide não registrado");

// 1) esconder com pendente
zera("pending"); esconder();
checa(ctx.__flush === 1, `aba escondida com 'pending' devia gravar 1 vez, gravou ${ctx.__flush}`);
checa(ctx.__limpou.includes(42), "não cancelou o timer de 800 ms do pushCloud");

// 2) pagehide com pendente; e esconder + pagehide em seguida grava uma vez só
zera("pending"); pagehide();
checa(ctx.__flush === 1, `pagehide com 'pending' devia gravar 1 vez, gravou ${ctx.__flush}`);
zera("pending"); esconder(); pagehide();
checa(ctx.__flush === 1, `esconder e pagehide seguidos deviam gravar 1 vez só, gravaram ${ctx.__flush}`);

// 3) outros estados não disparam
for (const est of ["saving", "error", "saved", "idle"]) {
  zera(est); esconder(); pagehide();
  checa(ctx.__flush === 0, `com '${est}' não devia gravar, gravou ${ctx.__flush}`);
}
zera("pending"); ctx.__set("CLOUD_CONFLICT", true); esconder();
checa(ctx.__flush === 0, "com conflito aberto não devia gravar");
ctx.__set("CLOUD_CONFLICT", false);

// 4) voltar a ficar visível não grava
zera("pending"); mostrar();
checa(ctx.__flush === 0, "aba voltando a ficar visível não devia gravar");

// 4b) voltar com gravação que falhou e está na fila de nova tentativa: grava na hora (18/12/2026)
zera("error"); ctx.__set("_SALVAR_REPETIR", true); mostrar();
checa(ctx.__flush === 1, `voltar com 'error' e nova tentativa na fila devia gravar 1 vez, gravou ${ctx.__flush}`);
// 'error' sem nada na fila (o "Sincronizar alterações" sem rede): não grava, senão a cópia ainda não juntada seria limpa
zera("error"); ctx.__set("_SALVAR_REPETIR", false); mostrar();
checa(ctx.__flush === 0, `'error' sem gravação na fila não devia gravar ao voltar, gravou ${ctx.__flush}`);

// 5) modo local
zera("pending"); ctx.__set("CLOUD", false); esconder();
checa(ctx.__flush === 0, "sem nuvem não devia gravar");

if (falhas.length) { console.error("salvar-esconder: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("salvar-esconder: ok (gravação pendente sai ao esconder a aba e no pagehide, uma vez só)");
