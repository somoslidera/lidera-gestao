// Roda todos os smokes do preview e decide pelo CÓDIGO DE SAÍDA de cada um (nunca pelo texto da saída).
// Antes de rodar: monta o _site/ (preview_build.py) e confere que todo pag.goto de um smoke diz qual demo abre.
//
//   node tools/smoke/rodar.mjs                  # todos os *.mjs desta pasta, menos _*.mjs e este arquivo
//   node tools/smoke/rodar.mjs mock posicao     # só esses (com ou sem .mjs)
//   node tools/smoke/rodar.mjs --pular=tema     # todos menos esses (separe vários por vírgula)
//   node tools/smoke/rodar.mjs --sem-build      # usa o _site/ que já existe
//   node tools/smoke/rodar.mjs --tempo=900      # tempo-limite por smoke, em segundos (padrão 600)
//   node tools/smoke/rodar.mjs --paralelo=2     # quantos smokes ao mesmo tempo (padrão 1; mais que isso pode dar falso vermelho por lentidão)
//   node tools/smoke/rodar.mjs --parte=2/4      # só a 2ª de 4 partes da lista (o CI divide a suíte em máquinas paralelas, equilibrando pelo tempo de cada smoke)
//   node tools/smoke/rodar.mjs --conferir       # só a conferência de demo, sem build nem navegador (o .githooks/pre-push roda)
//
// Tempo esgotado (timeout do runner ou "page.goto: Timeout") NÃO é falha de código: no fim da rodada, cada smoke que estourou
// o tempo roda de novo, em série e uma vez só (#436). Se passa, vira "provável sobrecarga" (a carga da máquina vai no resumo);
// se estoura de novo, ou falha, é falha. Código de saída ≠ 0 sem estouro de tempo é falha direto, sem nova tentativa.
//
// Enquanto roda, deixa a trava .smoke-rodando na raiz: o preview_build.py recusa remontar o _site/ no meio da suíte
// (os smokes leem o _site/ o tempo todo; remontar no meio dá falso vermelho). Trava de processo morto é ignorada.
//
// A saída completa de cada smoke fica em tools/smoke/logs/<nome>.log. No fim, imprime
//   smokes=N falharam=M -> lista
// e sai com código 1 se algum falhou (ou passou do tempo, ou o build ou a conferência de demo falhou).
import { spawn, execFileSync } from "node:child_process";
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join, resolve, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { cpus, loadavg } from "node:os";
import { repartir } from "./_partes.mjs";
import { classificar, merecePrimeiraRepeticao, veredito, textoCarga } from "./_tempo.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "../..");
const LOGS = join(AQUI, "logs");
const EU = basename(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const opt = (nome, padrao) => { const a = args.find((x) => x.startsWith(`--${nome}=`)); return a ? a.slice(nome.length + 3) : padrao; };
const semBuild = args.includes("--sem-build");
const TEMPO = Math.max(10, Number(opt("tempo", process.env.SMOKE_TEMPO || 600))) * 1000;
const PARALELO = Math.max(1, Number(opt("paralelo", process.env.SMOKE_PARALELO || 1)));
const PULAR = new Set(String(opt("pular", "")).split(",").map((s) => s.trim().replace(/\.mjs$/, "")).filter(Boolean));
const PEDIDOS = args.filter((a) => !a.startsWith("--")).map((s) => s.replace(/\.mjs$/, ""));

const todos = (await readdir(AQUI)).filter((f) => f.endsWith(".mjs") && !f.startsWith("_") && f !== EU).sort();
const desconhecidos = PEDIDOS.filter((p) => !todos.includes(p + ".mjs"));
if (desconhecidos.length) { console.error(`rodar: smoke não encontrado: ${desconhecidos.join(", ")}`); process.exit(2); }
const lista = (PEDIDOS.length ? PEDIDOS.map((p) => p + ".mjs") : todos).filter((f) => !PULAR.has(f.replace(/\.mjs$/, "")));
// --parte=i/n: fica com a i-ésima de n partes da lista, repartida pelo TEMPO de cada smoke (_partes.mjs, com as
// durações de _duracoes.json). As n partes juntas cobrem a lista inteira, sem repetir. Com --parte omitido, roda a
// lista toda (uso local e agente noturno).
const PARTE = opt("parte", "");
if (PARTE) {
  const m = /^(\d+)\/(\d+)$/.exec(PARTE);
  const i = m ? Number(m[1]) : 0, n = m ? Number(m[2]) : 0;
  if (!m || n < 1 || i < 1 || i > n) { console.error(`rodar: --parte inválida: ${PARTE} (use i/n, ex.: 2/4)`); process.exit(2); }
  let duracoes = {};
  try { duracoes = JSON.parse(readFileSync(join(AQUI, "_duracoes.json"), "utf8")); } catch {}
  const minha = repartir(lista, n, duracoes)[i - 1];
  lista.length = 0; lista.push(...minha);
  console.log(`parte ${i}/${n}: ${lista.length} smoke(s)`);
}
if (!lista.length) { console.error("rodar: nenhum smoke para rodar"); process.exit(2); }

// ---------- 1. todo goto diz qual demo abre ----------
// O preview abre por padrão o restaurante fictício completo (tools/preview_mock.js). Quando esse padrão mudou (#56),
// smokes que abriam o endereço sem dizer a demo passaram a carregar outros dados e quebraram. Regra: cada linha com
// .goto( para o preview tem "demo=" ou "vazio=" no endereço, ou um comentário "// demo: <qual e por quê>" na mesma
// linha (ex.: "// demo: mock (padrão do preview)", "// demo: mesma sessão"). about:blank não conta.
async function conferirDemo(arquivos) {
  const erros = [];
  for (const f of arquivos) {
    const linhas = (await readFile(join(AQUI, f), "utf8")).split("\n");
    linhas.forEach((l, i) => {
      if (!/\.goto\(/.test(l) || /\.goto\(\s*["'`]about:blank/.test(l)) return;
      if (/[?&]demo=|[?&]vazio=/.test(l) || /\/\/\s*demo:\s*\S/.test(l)) return;
      erros.push(`${f}:${i + 1}: goto sem dizer qual demo abre (use ?demo=base, ?vazio=1 ou o comentário "// demo: mock …")`);
    });
  }
  return erros;
}

// ---------- 2. roda um smoke e devolve o resultado pelo código de saída ----------
// Ctrl+C no runner também derruba os smokes em andamento (cada um roda no próprio grupo de processos).
const vivos = new Set();
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => {
  for (const f of vivos) { try { process.kill(process.platform !== "win32" ? -f.pid : f.pid, "SIGKILL"); } catch {} }
  process.exit(130);
});
function rodar(arq) {
  return new Promise((ok) => {
    const ini = Date.now();
    // grupo de processos próprio: no tempo esgotado, mata o smoke e o Chromium que ele abriu
    const grupo = process.platform !== "win32";
    const filho = spawn(process.execPath, [join(AQUI, arq)], { cwd: AQUI, env: process.env, stdio: ["ignore", "pipe", "pipe"], detached: grupo });
    vivos.add(filho);
    let saida = "";
    filho.stdout.on("data", (d) => (saida += d));
    filho.stderr.on("data", (d) => (saida += d));
    let estourou = false;
    const t = setTimeout(() => {
      estourou = true;
      try { if (grupo) process.kill(-filho.pid, "SIGKILL"); else filho.kill("SIGKILL"); } catch { filho.kill("SIGKILL"); }
    }, TEMPO);
    filho.on("close", async (codigo, sinal) => {
      clearTimeout(t); vivos.delete(filho);
      const seg = Math.round((Date.now() - ini) / 1000);
      const tipo = classificar({ estourou, codigo, saida });
      const passou = tipo === "ok";
      const motivo = estourou ? `passou de ${TEMPO / 1000} s` : tipo === "tempo" ? "page.goto Timeout" : codigo === null ? `parou pelo sinal ${sinal}` : `código ${codigo}`;
      await writeFile(join(LOGS, arq.replace(/\.mjs$/, ".log")), saida + `\n[rodar] ${passou ? "ok" : "FALHOU"} · ${motivo} · ${seg} s\n`);
      ok({ arq, passou, tipo, motivo, seg, saida });
    });
  });
}

if (args.includes("--conferir")) {
  const erros = await conferirDemo(lista);
  erros.forEach((e) => console.log("  - " + e));
  console.log(erros.length ? `conferência de demo: ${erros.length} goto sem dizer qual demo abre` : `conferência de demo: ok (${lista.length} smokes)`);
  process.exit(erros.length ? 1 : 0);
}

await mkdir(LOGS, { recursive: true });
const falhas = [];

const demo = await conferirDemo(lista);
if (demo.length) {
  console.log(`conferência de demo: ${demo.length} goto sem dizer qual demo abre`);
  demo.forEach((e) => console.log("  - " + e));
  falhas.push("conferência de demo");
}

// ---------- trava do _site/ (ver o cabeçalho) ----------
const TRAVA = join(RAIZ, ".smoke-rodando");
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
let donoTrava = 0;
try { donoTrava = Number(readFileSync(TRAVA, "utf8").trim()) || 0; } catch {}
if (donoTrava && donoTrava !== process.pid && vivo(donoTrava)) {
  console.log(`smokes=0 falharam=1 -> outra suíte já está rodando (pid ${donoTrava}); espere ela terminar`);
  process.exit(1);
}
writeFileSync(TRAVA, String(process.pid));
process.on("exit", () => { try { if (readFileSync(TRAVA, "utf8").trim() === String(process.pid)) unlinkSync(TRAVA); } catch {} });

if (!semBuild) {
  try { execFileSync("python3", [join(RAIZ, "tools/preview_build.py")], { cwd: RAIZ, stdio: "inherit", env: { ...process.env, SMOKE_TRAVA_DONO: String(process.pid) } }); }
  catch { console.log("smokes=0 falharam=1 -> preview_build.py"); process.exit(1); }
}

console.log(`rodando ${lista.length} smoke(s), ${PARALELO} por vez, tempo-limite de ${TEMPO / 1000} s cada`);
const fila = [...lista];
const resultados = [];
async function trabalhador() {
  while (fila.length) {
    const arq = fila.shift();
    const r = await rodar(arq);
    resultados.push(r);
    console.log(`${r.passou ? "ok    " : "FALHOU"} ${arq.padEnd(24)} ${String(r.seg).padStart(4)} s${r.passou ? "" : "  (" + r.motivo + ")"}`);
    if (!r.passou) {
      const fim = r.saida.trim().split("\n").slice(-20);
      fim.forEach((l) => console.log("         │ " + l));
    }
  }
}
await Promise.all(Array.from({ length: Math.min(PARALELO, lista.length) }, trabalhador));

// ---------- 3. segunda chance, em série, só para o tempo esgotado ----------
const sobrecarga = [];   // passaram na segunda tentativa
const finais = new Map(resultados.map((r) => [r.arq, r]));
const repetir = resultados.filter((r) => merecePrimeiraRepeticao(r.tipo)).map((r) => r.arq).sort();
if (repetir.length) {
  console.log(`\n${repetir.length} smoke(s) estouraram o tempo; rodando de novo em série, uma vez cada (carga da máquina: ${textoCarga(loadavg())}, ${cpus().length} núcleos)`);
  for (const arq of repetir) {
    const r2 = await rodar(arq);
    const v = veredito("tempo", r2.tipo);
    console.log(`${v.passou ? "ok    " : "FALHOU"} ${arq.padEnd(24)} ${String(r2.seg).padStart(4)} s  (2ª tentativa${v.passou ? ": provável sobrecarga" : ": " + r2.motivo})`);
    if (v.passou) sobrecarga.push(arq.replace(/\.mjs$/, ""));
    else r2.saida.trim().split("\n").slice(-20).forEach((l) => console.log("         │ " + l));
    finais.set(arq, { ...r2, passou: v.passou });
  }
}

const caidos = [...finais.values()].filter((r) => !r.passou).map((r) => r.arq.replace(/\.mjs$/, ""));
caidos.sort();
falhas.push(...caidos);
// a linha "smokes=N falharam=M -> lista" é lida pelo CI (job main-issue): formato fixo, nada antes dela na linha
console.log(`\nsmokes=${lista.length} falharam=${caidos.length}${caidos.length ? " -> " + caidos.join(", ") : ""}` + (demo.length ? ` (+ conferência de demo: ${demo.length})` : ""));
if (sobrecarga.length) console.log(`provável sobrecarga (estourou o tempo e passou na 2ª tentativa): ${sobrecarga.sort().join(", ")}`);
console.log(`carga da máquina no fim (1, 5 e 15 min): ${textoCarga(loadavg())} · ${cpus().length} núcleos`);
console.log(`saída completa de cada smoke em ${LOGS}`);
process.exit(falhas.length ? 1 : 0);
