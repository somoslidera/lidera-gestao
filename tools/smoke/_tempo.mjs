// Tempo esgotado × falha real, para o rodar.mjs (#436). Funções puras, testadas em tools/testes/tempo-smoke.test.mjs.
// Com a máquina sobrecarregada (swap, carga alta), smoke estoura o tempo sem ter nada errado. Isso se separa de uma falha
// de verdade pelo jeito que o smoke terminou, nunca pelo texto "ok" na saída:
//   - o runner matou o smoke por tempo-limite                -> "tempo"
//   - saiu com código ≠ 0 e a saída traz "page.goto: Timeout" -> "tempo" (a navegação não carregou a tempo)
//   - saiu com código ≠ 0 por qualquer outro motivo           -> "falha" (não repete)
//   - saiu com código 0                                       -> "ok"
const GOTO_TIMEOUT = /page\.goto: Timeout \d+ms exceeded/;

/** @returns {"ok"|"tempo"|"falha"} */
export function classificar({ estourou = false, codigo = null, saida = "" } = {}) {
  if (estourou) return "tempo";
  if (codigo === 0) return "ok";
  if (GOTO_TIMEOUT.test(String(saida))) return "tempo";
  return "falha";
}

/** Só o tempo esgotado merece a segunda tentativa, uma vez, em série. */
export const merecePrimeiraRepeticao = (tipo) => tipo === "tempo";

/**
 * Resultado final de um smoke depois da (eventual) segunda tentativa.
 * @param {"ok"|"tempo"|"falha"} primeira
 * @param {"ok"|"tempo"|"falha"|null} segunda  null = não houve segunda tentativa
 * @returns {{passou:boolean, sobrecarga:boolean, tentou:boolean}}
 */
export function veredito(primeira, segunda = null) {
  if (primeira === "ok") return { passou: true, sobrecarga: false, tentou: false };
  if (primeira !== "tempo" || segunda === null) return { passou: false, sobrecarga: false, tentou: false };
  return segunda === "ok" ? { passou: true, sobrecarga: true, tentou: true } : { passou: false, sobrecarga: false, tentou: true };
}

/** "1,2 · 3,4 · 5,6" (1, 5 e 15 min), para o resumo. */
export const textoCarga = (carga) => carga.map((x) => x.toFixed(1).replace(".", ",")).join(" · ");
