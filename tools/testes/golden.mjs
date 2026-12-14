// Golden (#204): o valor de HOJE vira o esperado, inclusive os bugs.
// Mudou de propósito? `ATUALIZAR_GOLDEN=1 node --test tools/testes/` regrava os arquivos de golden/;
// o diff do golden vai no PR, com a mudança explicada (regra no CLAUDE.md).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'golden');

export function confere(nome, obtido) {
  const arq = path.join(PASTA, nome + '.json');
  const texto = JSON.stringify(obtido, null, 2) + '\n';
  if (process.env.ATUALIZAR_GOLDEN === '1') { fs.mkdirSync(PASTA, { recursive: true }); fs.writeFileSync(arq, texto); return; }
  if (!fs.existsSync(arq)) assert.fail(`Falta o golden ${path.relative(process.cwd(), arq)}. Gere com ATUALIZAR_GOLDEN=1 e confira o conteúdo antes de commitar.`);
  assert.deepStrictEqual(JSON.parse(texto), JSON.parse(fs.readFileSync(arq, 'utf8')),
    `Saída diferente do golden ${nome}.json. Se a mudança é de propósito, rode com ATUALIZAR_GOLDEN=1 e explique no PR.`);
}
