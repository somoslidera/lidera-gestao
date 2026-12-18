// Conflito no salvamento: o aviso não oferece mais sobrescrever o restaurante; só juntar de novo (#307).
// Antes, depois de 5 conflitos seguidos, "Salvar as minhas (sobrescreve a outra)" gravava o DB deste aparelho por cima
// da nuvem, sem trava em atualizado_em, e desfazia o que outra pessoa tinha salvado no meio.
//
// O preview não tem banco (sb = null), então este smoke não abre o navegador: tira do _site/index.html o código do
// salvamento (salvarFalha*, cloudCommit, cloudFlush, avisarConflito, conflitoJuntar) e roda em Node com um banco falso.
// Confere:
//   1) 5 conflitos seguidos → aviso sem "sobrescreve", com "Sincronizar novamente" (conflitoJuntar) e Descartar;
//   2) "Sincronizar novamente" relê a nuvem, mescla e grava com trava: o que a outra pessoa salvou continua lá;
//   3) não existe mais conflitoSobrescrever no app.
//
//   python3 ../preview_build.py && node conflito-juntar.mjs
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
  if (a < 0 || b < 0) { console.error(`conflito-juntar: não achei "${ini}" … "${fim}" no _site/index.html`); process.exit(1); }
  return html.slice(a, b + fim.length);
}
const codigo = trecho("function salvarFalhaChave", "function reRenderVista(){");

// ---- banco falso: cada .maybeSingle() consome o próximo passo do roteiro; cada update guarda o que foi gravado
const roteiro = [];
const gravados = [];
const sb = {
  from() {
    let pendente = null, trava = false;
    const b = {
      update(row) { pendente = JSON.parse(JSON.stringify(row)); return b; },
      eq(col) { if (col === "atualizado_em") trava = true; return b; },
      select() { return b; },
      insert() { return Promise.resolve({ error: null }); },
      async maybeSingle() {
        const p = roteiro.shift();
        if (!p) throw new Error("roteiro acabou");
        if (pendente && p.data && p.data.atualizado_em && !p.data.dados) gravados.push({ ...pendente, trava });
        return p;
      },
    };
    return b;
  },
};
// mesclagem mínima para o teste: lançamentos unidos por id (o merge3 de verdade tem testes próprios em tools/testes)
const merge3 = (base, mine, theirs) => {
  const por = new Map();
  for (const l of [...(theirs.lancamentos || []), ...(mine.lancamentos || [])]) por.set(l.id, l);
  return { ...theirs, ...mine, lancamentos: [...por.values()] };
};
const ctx = {
  sb, console, JSON, Math, Date, Promise, setTimeout, clearTimeout,
  performance: { now: () => Date.now() },
  navigator: { onLine: true, connection: {} },
  document: { visibilityState: "visible" },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  location: { reload() { ctx.__recarregou = true; } },
  toast: () => {}, kpisResumo: () => ({}), _cloneDB: (o) => JSON.parse(JSON.stringify(o)), _eq: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  merge3, normData: () => {}, errRegistrar: () => {}, bkpLimpar: () => { ctx.__bkpLimpo = true; }, reRenderVista: () => {},
  setSaveStatus: (s) => { ctx.__status = s; },
  modal: (h) => { ctx.__modal = h; }, closeModal: () => { ctx.__modal = null; },
};
vm.createContext(ctx);
vm.runInContext(`
let DB={lancamentos:[{id:'meu',valor:1}]};let ORG={id:'org-smoke'};let CLOUD=true;let CLOUD_TS='t0';let CLOUD_BASE={lancamentos:[]};
let CLOUD_CONFLICT=false;let SAVE_RETRY=0;let _mergeHouve=false;
let _DB_VER=0,_CLOUD_VOO=false,_CLOUD_DE_NOVO=false,_CLOUD_TALVEZ=[];
// #391: os envios em dúvida moram no 04-helpers; aqui, só a parte da memória (o aparelho falso não guarda nada)
function talvezAnotar(e){_CLOUD_TALVEZ=_CLOUD_TALVEZ.concat([e]).slice(-3);}function talvezAchar(n){return _CLOUD_TALVEZ.find(t=>_igualDado(n,t))||null;}function talvezZerar(){_CLOUD_TALVEZ=[];}
${trecho("function _igualDado(", "\n  return true;}")}
${codigo.replace(/function reRenderVista\(\)\{$/, "")}
globalThis.__api={cloudFlush,conflitoJuntar,get:(k)=>({CLOUD_CONFLICT,DB})[k]};
`, ctx);
const api = ctx.__api;
const nuvem = (ts, ids) => ({ data: { atualizado_em: ts, dados: { lancamentos: ids.map((id) => ({ id, valor: 2 })) } }, error: null });
const zeroLinhas = { data: null, error: null, status: 200 };

try {
  // 1) 5 conflitos seguidos: outra pessoa grava "dela" a cada tentativa
  for (let i = 1; i <= 5; i++) roteiro.push(zeroLinhas, nuvem("t" + i, ["dela"]));
  await api.cloudFlush();
  checa(api.get("CLOUD_CONFLICT") === true, "1: depois de 5 conflitos deveria ficar em conflito");
  const m = ctx.__modal || "";
  checa(m && !/sobrescrev/i.test(m), "1: o aviso ainda oferece sobrescrever");
  checa(/conflitoJuntar\(\)/.test(m) && /Sincronizar novamente/.test(m), "1: o aviso deveria ter \"Sincronizar novamente\"");
  checa(/conflitoRecarregar\(\)/.test(m), "1: o aviso deveria manter \"Descartar as minhas e recarregar\"");
  checa(gravados.length === 0, "1: gravou algo durante o conflito");

  // 2) Tentar juntar de novo: mais um conflito (entra "dela2"), depois grava
  roteiro.push(zeroLinhas, nuvem("t6", ["dela", "dela2"]), { data: { atualizado_em: "t-ok" }, error: null, status: 200 });
  api.conflitoJuntar();
  await new Promise((r) => setTimeout(r, 20));
  checa(api.get("CLOUD_CONFLICT") === false, "2: depois de juntar não deveria continuar em conflito");
  checa(ctx.__status === "saved", "2: deveria terminar salvo, ficou " + ctx.__status);
  const g = gravados.at(-1);
  const ids = g ? g.dados.lancamentos.map((l) => l.id).sort().join(",") : "";
  checa(ids === "dela,dela2,meu", "2: gravou sem o trabalho da outra pessoa: " + ids);
  checa(g && g.trava, "2: gravou sem trava em atualizado_em");
  checa(ctx.__bkpLimpo === true, "2: deveria limpar a cópia do aparelho depois de salvar");

  // 3) o caminho que sobrescrevia não existe mais
  checa(!/conflitoSobrescrever/.test(html), "3: conflitoSobrescrever ainda existe no app");
} catch (e) {
  falhas.push("exceção: " + (e && e.stack || e));
}

if (falhas.length) { console.error("conflito-juntar: FALHOU\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("conflito-juntar: ok (aviso sem sobrescrever, juntar de novo preserva a outra pessoa, gravação com trava)");
