// #377: cópia local que não cabe no navegador avisa (1x por sessão) e deixa registro 'copia-local'.
// Sem navegador: tira do _site/index.html bkpGravar/setSaveStatus e roda em Node com localStorage falso.
//   python3 ../preview_build.py && node copia-local.mjs
import { readFile, mkdir } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
const AQUI = dirname(fileURLToPath(import.meta.url));
const html = await readFile(resolve(AQUI, "../../_site/index.html"), "utf8");
const falhas = [];
const checa = (c, m) => { if (!c) falhas.push(m); };
function trecho(ini, fim) {
  const a = html.indexOf(ini), b = html.indexOf(fim, a);
  if (a < 0 || b < 0) { console.error(`copia-local: não achei "${ini}"`); process.exit(1); }
  return html.slice(a, b + fim.length);
}
const codigo = [
  trecho("function localBackupKey", "  return bkp;}"),
  "function localBackupTalvezKey(){return 'flow_bkp_talvez_x';}function talvezMarcas(){return [];}",
  trecho("function setSaveStatus", "\n}"),
  trecho("function salvarFalhaLer", "filter(x=>x&&x.msg);}"),
  trecho("function salvarFalhaEnviar", "recuperou:new Date().toISOString()}));}"),
].join("\n");
let limite = Infinity;
const loja = new Map(), toasts = [], erros = [];
const el = { style: {}, innerHTML: "", title: "" };
const ctx = {
  console, JSON, Math, Date, ORG: { id: "o1" }, CLOUD: true, CLOUD_TS: "t1", CLOUD_BASE: { b: "x".repeat(50) },
  DB: { x: "y".repeat(3000) }, SAVE_STATE: "pending",
  document: { getElementById: () => el },
  toast: (m) => toasts.push(m),
  errRegistrar: (msg, origem, pilha) => erros.push({ msg, origem, pilha }),
  localStorage: {
    getItem: (k) => (loja.has(k) ? loja.get(k) : null),
    setItem(k, v) { v = String(v); let t = v.length; for (const [kk, vv] of loja) if (kk !== k) t += vv.length; if (t > limite) throw new Error("QuotaExceeded"); loja.set(k, v); },
    removeItem: (k) => loja.delete(k),
  },
};
vm.createContext(ctx);
vm.runInContext(codigo + "\nthis.__x={bkpGravar,bkpLer,bkpLimpar,setSaveStatus,salvarFalhaEnviar};", ctx);
const { bkpGravar, bkpLer, bkpLimpar, setSaveStatus, salvarFalhaEnviar } = ctx.__x;
const tamCopia = () => JSON.stringify({ v: 2, dados: ctx.DB, ts: 0, baseTs: "t1" }).length + 20;

// 1) cabe tudo
bkpGravar();
checa(loja.has("flow_bkp_o1") && loja.has("flow_bkp_base_o1"), "com espaço grava cópia e base");
checa(toasts.length === 0, "com espaço não avisa");
// 2) cabe só sem a base
loja.clear(); ctx.CLOUD_TS = "t2"; limite = tamCopia() + 30;
bkpGravar();
checa(loja.has("flow_bkp_o1") && !loja.has("flow_bkp_base_o1"), "cabe só sem a base: cópia fica, base cede");
checa(toasts.length === 0, "cabendo sem a base não avisa");
// 3) não cabe nem assim
loja.clear(); loja.set("flow_bkp_base_o1", "z".repeat(10)); limite = 100;
bkpGravar(); bkpGravar(); bkpGravar();
checa(toasts.length === 1 && /sem espaço/.test(toasts[0]), "aviso uma vez por sessão, não a cada gravação");
setSaveStatus("pending");
checa(/sem espaço/.test(el.innerHTML) && /Mantenha a internet/.test(el.title), "indicador mostra o aviso");
// celular (390 px): o topo não cabe a frase inteira → texto curto, e o toque mostra o aviso de novo (no toque não há title)
ctx.innerWidth = 390; setSaveStatus("pending");
checa(/Sem espaço/.test(el.innerHTML) && !/cópia local/.test(el.innerHTML), "no celular o indicador usa o texto curto");
const antesToque = toasts.length; if (typeof el.onclick === "function") el.onclick();
checa(toasts.length === antesToque + 1 && /Mantenha a internet/.test(toasts.at(-1)), "tocar no indicador mostra o aviso");
delete ctx.innerWidth; setSaveStatus("pending");
salvarFalhaEnviar();
checa(erros.length === 1 && erros[0].origem === "copia-local", "registro com origem copia-local");
const p = JSON.parse(erros[0]?.pilha || "{}");
checa(p.kb >= 3 && p.baseDescartada === true, "registro leva kb e se a base foi descartada");
checa(!/yyyy|"x"/.test(JSON.stringify(erros)), "registro sem dado do restaurante");
// 4) volta a caber: aviso some
limite = Infinity; bkpGravar();
checa(!/sem espaço/.test(el.innerHTML), "aviso some quando a cópia volta a caber");

// 5) cópia grande (18/12/2026): acima do limite, ou sem caber, vai compactada (gzip) com a base, e a leitura devolve as duas.
//    Até aqui o contexto não tinha CompressionStream (navegador antigo: comportamento de antes, conferido acima).
Object.assign(ctx, { CompressionStream, DecompressionStream, Blob, Response, btoa, atob });
const espera = async (cond) => { for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 10)); return cond(); };
const v3 = (k) => { try { return JSON.parse(loja.get(k)).v === 3; } catch { return false; } };
const grande = { estoqueMov: Array.from({ length: 20000 }, (_, i) => ({ id: "m" + i, tipo: "saida", q: 1, data: "2026-12-0" + (i % 9 + 1), insumoId: "i" + (i % 300), origem: "manual" })) };
vm.runInContext("_bkpZ=false;_bkpSemEspaco=false;_bkpAvisou=false;_bkpBaseTs=null;", ctx);
loja.clear(); toasts.length = 0; limite = 1200000; ctx.CLOUD_TS = "t5";
ctx.DB = grande; ctx.CLOUD_BASE = { estoqueMov: grande.estoqueMov.slice(0, 8000) };
checa(JSON.stringify(ctx.DB).length > 1200000, "cenário: a cópia grande tinha de passar do limite do aparelho");
bkpGravar();
checa(await espera(() => v3("flow_bkp_o1") && v3("flow_bkp_base_o1")), "cópia grande não foi gravada compactada (cópia e base)");
const ocupado = [...loja.values()].reduce((t, v) => t + v.length, 0);
checa(ocupado < 300000, `compactada devia ocupar pouco: ${ocupado} caracteres`);
checa(toasts.length === 0 && !vm.runInContext("_bkpSemEspaco", ctx), "compactada coube: não avisa sem espaço");
const lida = await bkpLer();
checa(lida && lida.dados && lida.dados.estoqueMov.length === 20000 && lida.baseTs === "t5", "a leitura não devolveu a cópia compactada");
checa(lida && lida.base && lida.base.estoqueMov.length === 8000, "a leitura não devolveu a base compactada (sem ela, não dá para juntar)");
// gravação boa no meio da compactação: a cópia não volta depois do bkpLimpar
ctx.DB = { ...grande, x: 1 }; bkpGravar(); bkpLimpar();
await new Promise((r) => setTimeout(r, 400));
checa(!loja.has("flow_bkp_o1") && (await bkpLer()) === null, "a compactação em voo regravou a cópia depois do bkpLimpar");
// abaixo do limite, mas o aparelho já está cheio: a cópia normal não cabe e passa a ir compactada
vm.runInContext("_bkpZ=false;_bkpSemEspaco=false;_bkpBaseTs=null;", ctx);
loja.clear(); limite = 500000; ctx.DB = { estoqueMov: grande.estoqueMov.slice(0, 7000) };
checa(JSON.stringify(ctx.DB).length < 1500000 && JSON.stringify(ctx.DB).length > limite, "cenário: cópia média que não cabe");
bkpGravar();
checa(await espera(() => v3("flow_bkp_o1")) && ((await bkpLer()) || {}).dados?.estoqueMov?.length === 7000, "cópia que não coube não foi para a compactada");
bkpLimpar();
// a cópia cabe, a base não: a cópia vai na hora, sem compactar (está no aparelho quando o save() volta), e só a base compacta
vm.runInContext("_bkpZ=false;_bkpSemEspaco=false;_bkpBaseTs=null;", ctx);
loja.clear(); limite = 900000; ctx.CLOUD_TS = "t7"; ctx.DB = { estoqueMov: grande.estoqueMov.slice(0, 7000) }; ctx.CLOUD_BASE = { estoqueMov: grande.estoqueMov.slice(0, 6000) };
bkpGravar();
checa(loja.has("flow_bkp_o1") && !v3("flow_bkp_o1"), "cópia que cabe devia ir na hora, sem compactar");
checa(await espera(() => v3("flow_bkp_base_o1")), "a base que não coube devia ir compactada");
checa(((await bkpLer()) || {}).base?.estoqueMov?.length === 6000, "a leitura não juntou a cópia normal com a base compactada");
bkpLimpar();
// troca de restaurante durante a compactação: nada é gravado na chave do outro
vm.runInContext("_bkpZ=true;", ctx); loja.clear(); limite = Infinity;
bkpGravar(); ctx.ORG = { id: "o2" };
await new Promise((r) => setTimeout(r, 400));
checa(![...loja.keys()].some((k) => /o2|_x$/.test(k)), `a compactação gravou depois da troca de restaurante: ${[...loja.keys()].join(", ")}`);
ctx.ORG = { id: "o1" }; vm.runInContext("_bkpZ=false;", ctx); loja.clear();
// cópia antiga (sem compactar) continua sendo lida
loja.set("flow_bkp_o1", JSON.stringify({ v: 2, dados: { a: 1 }, ts: 1, baseTs: "t0" }));
checa(((await bkpLer()) || {}).dados?.a === 1, "a cópia antiga, sem compactar, deixou de ser lida");

try {
  const PRINTS = resolve(AQUI, "../../prints"); await mkdir(PRINTS, { recursive: true });
  const { chromium } = await import("playwright");
  const b = await chromium.launch(), pag = await b.newPage({ viewport: { width: 390, height: 120 } });
  await pag.setContent(`<body style="font:13px Inter,sans-serif;padding:16px"><div style="color:var(--amber,#b7791f);display:inline-flex;gap:4px">⚠ Salvando… sem espaço para a cópia local</div><p>${ctx.BKP_MSG_SEM_ESPACO || "Este aparelho está sem espaço para a cópia de segurança local. Mantenha a internet ligada até aparecer Salvo."}</p></body>`);
  await pag.screenshot({ path: join(PRINTS, "copia-local-390.png") }); await b.close();
} catch (e) { console.log("print ignorado:", e.message); }
if (falhas.length) { console.error("copia-local FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("copia-local OK");
