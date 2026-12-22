// Atualiza tools/smoke/_duracoes.json com as durações de uma ou mais rodadas.
//   node tools/smoke/_duracoes-atualizar.mjs resumo-parte1.txt resumo-parte2.txt …
// Cada arquivo é o _resumo.txt de uma parte (artefato "smokes-logs-<i>" do CI): linhas "ok     nome.mjs   123 s".
// Smoke que falhou ou estourou o tempo não atualiza (a duração dele não representa o normal). Smoke que sumiu da pasta sai do registro.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const AQUI = dirname(fileURLToPath(import.meta.url));
const ARQ = join(AQUI, "_duracoes.json");
const reg = JSON.parse(readFileSync(ARQ, "utf8"));
for (const f of process.argv.slice(2)) {
  for (const l of readFileSync(f, "utf8").split("\n")) {
    const m = /^ok\s+(\S+)\.mjs\s+(\d+) s\s*$/.exec(l);
    if (m) reg[m[1]] = Number(m[2]);
  }
}
const existentes = new Set(readdirSync(AQUI).filter((x) => x.endsWith(".mjs") && !x.startsWith("_") && x !== "rodar.mjs").map((x) => x.replace(/\.mjs$/, "")));
for (const k of Object.keys(reg)) if (!existentes.has(k)) delete reg[k];
const ord = Object.fromEntries(Object.entries(reg).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(ARQ, JSON.stringify(ord, null, 1) + "\n");
console.log(`duracoes: ${Object.keys(ord).length} smokes no registro`);
