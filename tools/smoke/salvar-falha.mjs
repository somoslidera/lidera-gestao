// Falha ao salvar na nuvem deixa registro, e "Atualizar agora" espera o salvamento (#255).
// Antes, uma gravação que falhava só mostrava "Sem conexão" e não deixava rastro; e "Atualizar agora" recarregava com
// gravação pendente, deixando a alteração só no aparelho.
//
// O preview não tem banco (sb = null, constante), então este smoke não abre o navegador: tira do _site/index.html o
// código do salvamento (salvarFalha*, cloudCommit) e do "Atualizar agora" (salvarAntesDeSair, verAtualizar) e roda em
// Node com um banco falso. Confere:
//   1) erro do servidor → 'error' e a falha fica guardada no aparelho (mensagem, código, HTTP, tamanho, tentativa);
//   2) a mesma falha de novo vira contador; exceção de rede também é guardada;
//   3) o próximo salvamento bom manda UMA linha para app_erros, com "(N vezes)" e o contexto, e limpa o aparelho;
//   4) "Atualizar agora" com gravação pendente salva antes e só então recarrega;
//   5) se não conseguiu salvar, pergunta antes de recarregar (e não recarrega sozinho).
//
//   python3 ../preview_build.py && node salvar-falha.mjs
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const AQUI = dirname(fileURLToPath(import.meta.url));
const html = await readFile(resolve(AQUI, "../../_site/index.html"), "utf8");
const falhas = [];
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

function trecho(ini, fim) {
  const a = html.indexOf(ini), b = html.indexOf(fim, a);
  if (a < 0 || b < 0) { console.error(`salvar-falha: não achei "${ini}" … "${fim}" no _site/index.html`); process.exit(1); }
  return html.slice(a, b + fim.length);
}
const codigo = [
  trecho("function salvarFalhaChave", "  return 'unresolved';\n}"),
  trecho("async function salvarAntesDeSair", "},verRecarregar);}"),
].join("\n");

// ---- banco falso: cada chamada a .maybeSingle() consome o próximo resultado do roteiro
const roteiro = [];
const inserts = [];
const sb = {
  from(tabela) {
    const b = {
      update() { return b; }, eq() { return b; }, select() { return b; },
      insert(row) { inserts.push({ tabela, row }); return Promise.resolve({ error: null }); },
      async maybeSingle() {
        const p = roteiro.shift() || { data: { atualizado_em: "t-ok" }, error: null, status: 200 };
        if (p.lanca) throw new TypeError(p.lanca);
        return p;
      },
    };
    return b;
  },
};
const loja = new Map();
const ctx = {
  sb, console, URL, JSON, Math, Date, Promise, setTimeout, clearTimeout, AbortController, Array,
  performance: { now: () => Date.now() },
  navigator: { onLine: true, connection: { effectiveType: "4g", downlink: 1.2 } },
  document: { visibilityState: "visible" },
  localStorage: { getItem: (k) => (loja.has(k) ? loja.get(k) : null), setItem: (k, v) => loja.set(k, String(v)), removeItem: (k) => loja.delete(k) },
  location: { href: "https://flow.exemplo/#/dashboard", replace(u) { ctx.__recarregou = u; }, reload() { ctx.__recarregou = "reload"; } },
  toast: () => {}, kpisResumo: () => ({}), _cloneDB: (o) => JSON.parse(JSON.stringify(o)), _eq: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  merge3: (b, m, t) => m, normData: () => {},
  errRegistrar: (msg, origem, pilha) => sb.from("app_erros").insert({ msg, origem, pilha }),
  uxConfirma: (cfg, cb) => { ctx.__pergunta = cfg; ctx.__confirmar = cb; },
};
vm.createContext(ctx);
vm.runInContext(`
let DB={lancamentos:[{id:'a',valor:1}],estoqueMov:[]};let ORG={id:'org-smoke'};let CLOUD=true;let CLOUD_TS='t0';let CLOUD_BASE=null;
let SAVE_STATE='saved';let _mergeHouve=false;
// #391: os envios em dúvida moram no 04-helpers; aqui, só a parte da memória
let _CLOUD_TALVEZ=[];function talvezAnotar(e){_CLOUD_TALVEZ=_CLOUD_TALVEZ.concat([e]).slice(-3);}function talvezAchar(n){return _CLOUD_TALVEZ.find(t=>_eq(n,t))||null;}function talvezZerar(){_CLOUD_TALVEZ=[];}
async function saveNow(){const r=await cloudCommit();SAVE_STATE=r==='saved'?'saved':(r==='error'?'error':'conflict');return r==='saved';}
${codigo}
globalThis.__api={cloudCommit,verAtualizar,salvarFalhaChave,set:(k,v)=>{if(k==='SAVE_STATE')SAVE_STATE=v;},get:(k)=>({SAVE_STATE,CLOUD_TS})[k]};
`, ctx);
const api = ctx.__api;
// #392: o aparelho guarda uma lista; aqui, a última falha
const guardada = () => { const v = loja.get(api.salvarFalhaChave()); const l = v ? JSON.parse(v) : []; return l.length ? l[l.length - 1] : null; };

try {
  // 1) erro do servidor
  roteiro.push({ data: null, error: { message: "canceling statement due to statement timeout", code: "57014" }, status: 500 });
  const r1 = await api.cloudCommit();
  const f1 = guardada();
  checa(r1 === "error", `erro do servidor devia dar 'error', deu ${r1}`);
  checa(f1 && /statement timeout/.test(f1.msg) && /57014/.test(f1.msg) && /HTTP 500/.test(f1.msg) && /\(gravar\)/.test(f1.msg), `falha não guardada com mensagem, código e HTTP: ${JSON.stringify(f1)}`);
  checa(f1 && f1.primeira && f1.primeira.kb >= 0 && f1.primeira.tentativa === 1 && f1.primeira.rede === "4g" && f1.primeira.visivel === "visible", `contexto incompleto: ${JSON.stringify(f1 && f1.primeira)}`);
  checa(inserts.length === 0, "a falha foi para app_erros na hora (devia esperar um salvamento bom)");

  // 2) a mesma falha de novo vira contador; exceção de rede é outra falha
  roteiro.push({ data: null, error: { message: "canceling statement due to statement timeout", code: "57014" }, status: 500 });
  await api.cloudCommit();
  checa(guardada() && guardada().n === 2, `mesma falha devia somar: n=${guardada() && guardada().n}`);

  // 3) o próximo salvamento bom manda uma linha e limpa
  roteiro.push({ data: { atualizado_em: "t1" }, error: null, status: 200 });
  const r3 = await api.cloudCommit();
  const log = inserts.filter((i) => i.tabela === "app_erros");
  checa(r3 === "saved", `salvamento bom deu ${r3}`);
  checa(log.length === 1 && /\(2 vezes\)/.test(log[0].row.msg) && log[0].row.origem === "salvar", `app_erros: ${JSON.stringify(log.map((l) => l.row.msg))}`);
  checa(log.length === 1 && /"primeira"/.test(log[0].row.pilha) && /"recuperou"/.test(log[0].row.pilha), "o registro não leva o contexto (primeira/última/recuperou)");
  checa(guardada() === null, "a falha continuou no aparelho depois de registrada");

  roteiro.push({ lanca: "Failed to fetch" });
  await api.cloudCommit();
  checa(guardada() && /Failed to fetch/.test(guardada().msg), `exceção de rede não foi guardada: ${JSON.stringify(guardada())}`);
  loja.clear(); inserts.length = 0;

  // 3b) gravação cortada com o app em segundo plano (18/12/2026): sem HTTP, aba escondida → origem 'salvar-fundo'
  ctx.document.visibilityState = "hidden";
  roteiro.push({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 });
  roteiro.push({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 });
  await api.cloudCommit(); await api.cloudCommit();
  ctx.document.visibilityState = "visible";
  roteiro.push({ data: { atualizado_em: "t3" }, error: null, status: 200 });
  await api.cloudCommit();
  let lf = inserts.filter((i) => i.tabela === "app_erros");
  checa(lf.length === 1 && lf[0].row.origem === "salvar-fundo" && /segundo plano/.test(lf[0].row.msg) && /\(2 vezes\)/.test(lf[0].row.msg), `corte em segundo plano devia ir como salvar-fundo: ${JSON.stringify(lf.map((l) => [l.row.origem, l.row.msg]))}`);
  checa(lf.length === 1 && /Failed to fetch/.test(lf[0].row.pilha), "o registro salvar-fundo perdeu a mensagem original");
  inserts.length = 0;
  // aba visível e resposta rápida: é falha de rede de verdade, continua 'salvar'
  roteiro.push({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 });
  await api.cloudCommit();
  roteiro.push({ data: { atualizado_em: "t4" }, error: null, status: 200 });
  await api.cloudCommit();
  lf = inserts.filter((i) => i.tabela === "app_erros");
  checa(lf.length === 1 && lf[0].row.origem === "salvar", `falha com a aba visível devia continuar salvar: ${JSON.stringify(lf.map((l) => l.row.origem))}`);
  inserts.length = 0;
  // aba escondida mas o servidor respondeu (HTTP 500): falha de verdade, continua 'salvar'
  ctx.document.visibilityState = "hidden";
  roteiro.push({ data: null, error: { message: "erro interno" }, status: 500 });
  await api.cloudCommit();
  ctx.document.visibilityState = "visible";
  roteiro.push({ data: { atualizado_em: "t5" }, error: null, status: 200 });
  await api.cloudCommit();
  lf = inserts.filter((i) => i.tabela === "app_erros");
  checa(lf.length === 1 && lf[0].row.origem === "salvar", `HTTP 500 com a aba escondida devia continuar salvar: ${JSON.stringify(lf.map((l) => l.row.origem))}`);
  loja.clear(); inserts.length = 0;

  // 3c) série mista (#479): cada falha conta pelo que foi. 2 em segundo plano + 1 com a aba visível, mesma mensagem →
  // uma linha 'salvar-fundo' (2 vezes) e uma 'salvar' (1 vez). Antes, a falha visível levava a série inteira para 'salvar'.
  ctx.document.visibilityState = "hidden";
  roteiro.push({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 });
  roteiro.push({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 });
  await api.cloudCommit(); await api.cloudCommit();
  ctx.document.visibilityState = "visible";
  roteiro.push({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 });
  await api.cloudCommit();
  checa(guardada() && guardada().n === 3 && guardada().nf === 2, `a série devia guardar n=3 e nf=2: ${JSON.stringify(guardada() && { n: guardada().n, nf: guardada().nf })}`);
  roteiro.push({ data: { atualizado_em: "t6" }, error: null, status: 200 });
  await api.cloudCommit();
  lf = inserts.filter((i) => i.tabela === "app_erros");
  const lfFundo = lf.filter((l) => l.row.origem === "salvar-fundo"), lfSalvar = lf.filter((l) => l.row.origem === "salvar");
  checa(lf.length === 2 && lfFundo.length === 1 && /\(2 vezes\)/.test(lfFundo[0].row.msg) && lfSalvar.length === 1 && !/vezes\)/.test(lfSalvar[0].row.msg) && /Failed to fetch/.test(lfSalvar[0].row.msg),
    `série mista devia virar salvar-fundo ×2 e salvar ×1: ${JSON.stringify(lf.map((l) => [l.row.origem, l.row.msg]))}`);
  loja.clear(); inserts.length = 0;

  // 3d) registro guardado por uma versão anterior (fundo:true, sem nf): a série inteira continua salvar-fundo
  loja.set(api.salvarFalhaChave(), JSON.stringify([{ msg: "Salvar na nuvem falhou (gravar): TypeError: Failed to fetch", n: 3, primeira: {}, ultima: {}, fundo: true }]));
  roteiro.push({ data: { atualizado_em: "t7" }, error: null, status: 200 });
  await api.cloudCommit();
  lf = inserts.filter((i) => i.tabela === "app_erros");
  checa(lf.length === 1 && lf[0].row.origem === "salvar-fundo" && /\(3 vezes\)/.test(lf[0].row.msg), `registro antigo fundo:true devia ir como salvar-fundo ×3: ${JSON.stringify(lf.map((l) => [l.row.origem, l.row.msg]))}`);
  loja.clear(); inserts.length = 0;

  // 4) "Atualizar agora" com gravação pendente: salva e só então recarrega
  api.set("SAVE_STATE", "pending"); ctx.__recarregou = null; ctx.__pergunta = null;
  roteiro.push({ data: { atualizado_em: "t2" }, error: null, status: 200 });
  await api.verAtualizar();
  checa(api.get("SAVE_STATE") === "saved" && ctx.__recarregou && !ctx.__pergunta, `com pendência, devia salvar e recarregar: estado ${api.get("SAVE_STATE")}, recarregou ${ctx.__recarregou}`);

  // 5) não conseguiu salvar: pergunta e não recarrega sozinho
  api.set("SAVE_STATE", "error"); ctx.__recarregou = null; ctx.__pergunta = null;
  roteiro.push({ data: null, error: { message: "JWT expired", code: "PGRST301" }, status: 401 });
  await api.verAtualizar();
  checa(!ctx.__recarregou && ctx.__pergunta && /Ainda não salvou/.test(ctx.__pergunta.titulo), `sem salvar, devia perguntar e não recarregar: ${JSON.stringify({ rec: ctx.__recarregou, perg: ctx.__pergunta && ctx.__pergunta.titulo })}`);
  if (ctx.__confirmar) { ctx.__confirmar(); checa(!!ctx.__recarregou, "\"Atualizar mesmo assim\" não recarregou"); }

  // 6) nada pendente: recarrega direto
  api.set("SAVE_STATE", "saved"); ctx.__recarregou = null; ctx.__pergunta = null;
  await api.verAtualizar();
  checa(ctx.__recarregou && !ctx.__pergunta, "sem pendência devia recarregar direto");
} catch (e) {
  falhas.push(String(e && e.stack || e));
}

if (falhas.length) { console.log("FALHOU salvar-falha:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK salvar-falha");
