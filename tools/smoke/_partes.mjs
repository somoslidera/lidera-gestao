// Repartição dos smokes entre as partes do CI (--parte=i/n do rodar.mjs).
// Balanceia pelo TEMPO: os mais lentos primeiro, cada um na parte que está mais vazia (LPT). Determinístico:
// mesma lista + mesmas durações = mesma divisão. Smoke sem duração registrada pesa o PADRÃO (mediana do registro)
// e entra em alguma parte do mesmo jeito. Durações em segundos, em tools/smoke/_duracoes.json (atualize com
// `node tools/smoke/_duracoes-atualizar.mjs <_resumo.txt …>`).

/** Mediana das durações conhecidas (ou 30 s se o registro estiver vazio). */
export function pesoPadrao(duracoes) {
  const v = Object.values(duracoes || {}).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 30;
}

/** Devolve as n partes (arrays de nomes de arquivo, cada uma em ordem alfabética). `lista` = nomes com ou sem .mjs. */
export function repartir(lista, n, duracoes = {}) {
  const padrao = pesoPadrao(duracoes);
  const peso = (f) => { const d = duracoes[f.replace(/\.mjs$/, "")]; return Number.isFinite(d) && d > 0 ? d : padrao; };
  const partes = Array.from({ length: n }, () => ({ carga: 0, itens: [] }));
  const ordem = [...lista].sort((a, b) => peso(b) - peso(a) || (a < b ? -1 : a > b ? 1 : 0));
  for (const f of ordem) {
    let alvo = partes[0];
    for (const p of partes) if (p.carga < alvo.carga) alvo = p; // empate: a de menor índice
    alvo.itens.push(f); alvo.carga += peso(f);
  }
  return partes.map((p) => p.itens.sort());
}
