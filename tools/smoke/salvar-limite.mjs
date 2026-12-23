// Salvar: tempo limite no envio, nova tentativa quando a rede volta e registro de falhas sem sobrescrever (#392).
// Como o salvar-falha.mjs: o preview não tem banco (sb = null), então este smoke tira do _site/index.html o código do
// salvamento e roda em Node com um banco falso (não há tela para abrir em 1280 ou 390 px; o texto do status vem do
// mesmo setSaveStatus nas duas larguras). Confere:
//   1) servidor que não responde: passado o limite o envio é abortado, o status vira erro com a mensagem de conexão
//      instável, a falha fica guardada (etapa gravar) e o DB local continua com a edição;
//   2) rede cai e volta (evento online → salvarAoVoltar): a nova tentativa sai na hora e termina em "Salvo";
//   3) gravação lenta que termina antes do limite salva normalmente;
//   4) três falhas diferentes seguidas viram três registros em app_erros;
//   5) o limite calculado: 45 s no mínimo, cresce com o tamanho e a rede, teto de 180 s.
//
//   python3 tools/preview_build.py && node tools/smoke/salvar-limite.mjs
import { readFile } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const AQUI = dirname(fileURLToPath(import.meta.url));
const html = await readFile(resolve(AQUI, "../../_site/index.html"), "utf8");
const falhas = [];
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));

function trecho(ini, fim) {
  const a = html.indexOf(ini), b = html.indexOf(fim, a);
  if (a < 0 || b < 0) { console.error(`salvar-limite: não achei "${ini}" … "${fim}" no _site/index.html`); process.exit(1); }
  return html.slice(a, b + fim.length);
}
const codigo = [
  trecho("function salvarFalhaChave", "  return 'unresolved';\n}"),
  trecho("async function cloudFlush", "clearTimeout(window._cloudRetry);window._cloudRetry=setTimeout(cloudFlush,delay);\n}"),
  trecho("let _SALVAR_REPETIR=false;", "cloudFlush();}catch(e){}}"),
].join("\n");
checa(/error:\['⚠',\(typeof _SALVAR_ESTOUROU[^\n]*SALVAR_MSG_LIMITE/.test(html), "o setSaveStatus não usa a mensagem do tempo limite");

const roteiro = [];
const inserts = [];
const sinais = [];
const sb = {
  from(tabela) {
    let sinal = null;
    const b = {
      update() { return b; }, eq() { return b; }, select() { return b; },
      abortSignal(s) { sinal = s; sinais.push(s); return b; },
      insert(row) { inserts.push({ tabela, row }); return Promise.resolve({ error: null }); },
      maybeSingle() {
        const p = roteiro.shift() || { data: { atualizado_em: "t-ok" }, error: null, status: 200 };
        if (p.pendura) return new Promise((_, rej) => { if (sinal) sinal.addEventListener("abort", () => rej(new TypeError("aborted"))); });
        if (p.lento) return dorme(p.lento).then(() => ({ data: { atualizado_em: "t-lento" }, error: null, status: 200 }));
        if (p.lanca) return Promise.reject(new TypeError(p.lanca));
        return Promise.resolve(p);
      },
    };
    return b;
  },
};
const loja = new Map();
const win = { _SALVAR_LIMITE_MS: 300 };
const ctx = {
  sb, console, URL, JSON, Math, Date, Promise, setTimeout, clearTimeout, AbortController, Array, window: win,
  performance: { now: () => Date.now() },
  navigator: { onLine: true, connection: { effectiveType: "4g", downlink: 1.2 } },
  document: { visibilityState: "visible" },
  localStorage: { getItem: (k) => (loja.has(k) ? loja.get(k) : null), setItem: (k, v) => loja.set(k, String(v)), removeItem: (k) => loja.delete(k) },
  toast: () => {}, kpisResumo: () => ({}), _cloneDB: (o) => JSON.parse(JSON.stringify(o)), _eq: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  merge3: (b, m) => m, normData: () => {}, bkpLimpar: () => {}, reRenderVista: () => {}, avisarConflito: () => {},
  errRegistrar: (msg, origem, pilha) => sb.from("app_erros").insert({ msg, origem, pilha }),
};
vm.createContext(ctx);
vm.runInContext(`
let DB={lancamentos:[{id:'a',valor:1}],estoqueMov:[]};let ORG={id:'org-smoke'};let CLOUD=true;let CLOUD_TS='t0';let CLOUD_BASE=null;let CLOUD_CONFLICT=false;
let SAVE_STATE='saved';let SAVE_RETRY=0;let _mergeHouve=false;let _DB_VER=0,_CLOUD_VOO=false,_CLOUD_DE_NOVO=false;
let _CLOUD_TALVEZ=[];function talvezAnotar(e){_CLOUD_TALVEZ=_CLOUD_TALVEZ.concat([e]).slice(-3);}function talvezAchar(n){return _CLOUD_TALVEZ.find(t=>_eq(n,t))||null;}function talvezZerar(){_CLOUD_TALVEZ=[];}
function setSaveStatus(s){SAVE_STATE=s;}
${codigo}
globalThis.__api={cloudFlush,salvarAoVoltar,cloudCommit,salvarLimiteMs,salvarFalhaChave,
  edita(){DB.lancamentos.push({id:'novo',valor:2});},
  get:()=>({SAVE_STATE,ESTOUROU:_SALVAR_ESTOUROU,TALVEZ:_CLOUD_TALVEZ.length,temNovo:DB.lancamentos.some(l=>l.id==='novo')}),
  set:(v)=>{SAVE_STATE=v;}};
`, ctx);
const api = ctx.__api;
const lista = () => { const v = loja.get(api.salvarFalhaChave()); return v ? JSON.parse(v) : []; };

try {
  // 1) servidor que não responde
  api.edita();
  roteiro.push({ pendura: true });
  const t0 = Date.now();
  await api.cloudFlush();
  const dt = Date.now() - t0;
  let g = api.get();
  checa(dt >= 280 && dt < 3000, `o envio devia estourar no limite (300 ms), levou ${dt} ms`);
  checa(g.SAVE_STATE === "error" && g.ESTOUROU === true, `status devia ser erro por tempo esgotado: ${JSON.stringify(g)}`);
  checa(g.temNovo, "a edição sumiu do DB local");
  checa(g.TALVEZ === 1, "o envio estourado devia entrar em 'talvez chegou'");
  checa(sinais.length >= 1 && sinais[0].aborted, "a requisição não foi abortada");
  const l1 = lista();
  checa(l1.length === 1 && /\(gravar\)/.test(l1[0].msg) && /Tempo esgotado/.test(l1[0].msg) && l1[0].primeira.etapa === "gravar" && l1[0].primeira.tentativa === 1, `falha do tempo esgotado: ${JSON.stringify(l1)}`);
  checa(l1.length === 1 && !l1[0].fundo, "tempo esgotado não é corte em segundo plano");

  // 2) a rede volta: tenta na hora e termina em Salvo
  roteiro.push({ data: { atualizado_em: "t2" }, error: null, status: 200 });
  const t1 = Date.now();
  api.salvarAoVoltar();
  await dorme(60);
  g = api.get();
  checa(g.SAVE_STATE === "saved" && Date.now() - t1 < 1500, `ao voltar a rede devia salvar na hora: ${JSON.stringify(g)} em ${Date.now() - t1} ms`);
  const log = inserts.filter((i) => i.tabela === "app_erros");
  checa(log.length === 1 && /Tempo esgotado/.test(log[0].row.msg), `a falha devia ir para app_erros ao salvar: ${JSON.stringify(log.map((x) => x.row.msg))}`);
  inserts.length = 0; loja.clear();
  clearTimeout(win._cloudRetry);

  // 3) gravação lenta, dentro do limite
  api.edita();
  roteiro.push({ lento: 120 });
  await api.cloudFlush();
  g = api.get();
  checa(g.SAVE_STATE === "saved" && !g.ESTOUROU, `gravação lenta dentro do limite devia salvar: ${JSON.stringify(g)}`);

  // 4) três falhas diferentes seguidas viram três registros
  roteiro.push({ data: null, error: { message: "erro A", code: "A1" }, status: 500 });
  roteiro.push({ data: null, error: { message: "erro B", code: "B2" }, status: 503 });
  roteiro.push({ lanca: "Failed to fetch" });
  for (let i = 0; i < 3; i++) await ctx.__api.cloudCommit();
  checa(lista().length === 3, `três falhas diferentes devia dar 3 na lista: ${lista().length}`);
  roteiro.push({ data: { atualizado_em: "t9" }, error: null, status: 200 });
  await ctx.__api.cloudCommit();
  const reg = inserts.filter((i) => i.tabela === "app_erros");
  checa(reg.length === 3, `devia ir 3 registros para app_erros, foram ${reg.length}`);
  checa(reg.some((r) => /erro A/.test(r.row.msg) && /HTTP 500/.test(r.row.msg)) && reg.some((r) => /erro B/.test(r.row.msg)) && reg.some((r) => /Failed to fetch/.test(r.row.msg)), "faltou alguma das três falhas no registro");
  checa(lista().length === 0, "a lista devia limpar depois de registrada");

  // 5) o limite calculado
  delete win._SALVAR_LIMITE_MS;
  checa(api.salvarLimiteMs(100) === 45000, `arquivo pequeno: ${api.salvarLimiteMs(100)}`);
  const m = api.salvarLimiteMs(4100);
  checa(m > 45000 && m <= 180000, `4,1 MB a 1,2 Mbps devia passar de 45 s: ${m}`);
  checa(api.salvarLimiteMs(100000) === 180000, "o teto devia ser 180 s");
} catch (e) {
  falhas.push(String((e && e.stack) || e));
}

if (falhas.length) { console.log("FALHOU salvar-limite:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("OK salvar-limite");
