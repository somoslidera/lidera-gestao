// Ajudante dos smokes (#436): "nada clicável fora da caixa que rola".
// Os smokes medem a rolagem da PÁGINA; quando a tabela passa da caixa que rola ([data-gp-rol]) os botões da linha somem
// escondidos pela borda da caixa e a página nem percebe (#419: 137 px de tabela além da caixa, smokes verdes).
//
//   import { visivelNaCaixa } from "./_caixa.mjs";
//   const r = await visivelNaCaixa(pag, "#gp_res [data-gp-rol]", { linha: "tbody tr" });
//   checa(r.ok, `${rot}: ${r.problemas.join("; ")}`);
//
// Confere, na caixa `caixaSel`:
//   1. a caixa existe e está visível;
//   2. a caixa não rola de lado sem querer (scrollWidth - clientWidth <= 1), a menos que `lado: true` (ex.: kanban);
//   3. cada botão/link (`alvo`) da PRIMEIRA linha (`linha`, dentro da caixa; sem linha, a própria caixa) cabe por inteiro
//      no retângulo VISÍVEL da caixa (sem a barra de rolagem e sem a borda), na horizontal e na vertical;
//   4. há pelo menos um alvo (`minimo`, padrão 1): caixa sem botão nenhum quase sempre é seletor errado, não sucesso.
// Rolar a caixa para o topo antes de medir (a primeira linha só está à vista no topo). Devolve { ok, problemas, medidas }.
export const ALVO_PADRAO = "button, a[href], [role=button], input, select";

export async function visivelNaCaixa(pag, caixaSel, { linha = "tbody tr", alvo = ALVO_PADRAO, lado = false, minimo = 1, tol = 1 } = {}) {
  const m = await pag.evaluate(({ caixaSel, linha, alvo, tol }) => {
    const cx = document.querySelector(caixaSel);
    if (!cx) return { achou: false };
    cx.scrollTop = 0; cx.scrollLeft = 0;
    const cr = cx.getBoundingClientRect(), cs = getComputedStyle(cx);
    // retângulo visível: dentro da borda, sem a barra de rolagem
    const vis = { l: cr.left + cx.clientLeft, t: cr.top + cx.clientTop, r: cr.left + cx.clientLeft + cx.clientWidth, b: cr.top + cx.clientTop + cx.clientHeight };
    const raiz = (linha && cx.querySelector(linha)) || cx;
    const fora = [];
    let n = 0;
    for (const e of raiz.querySelectorAll(alvo)) {
      const r = e.getBoundingClientRect(), es = getComputedStyle(e);
      if (r.width === 0 || r.height === 0 || es.visibility === "hidden" || es.display === "none" || e.type === "hidden") continue;
      n++;
      const nome = (e.getAttribute("aria-label") || e.title || e.textContent || e.tagName).trim().replace(/\s+/g, " ").slice(0, 30);
      const lados = [];
      if (r.right > vis.r + tol) lados.push(`passa ${Math.round(r.right - vis.r)} px da direita`);
      if (r.left < vis.l - tol) lados.push(`passa ${Math.round(vis.l - r.left)} px da esquerda`);
      if (r.bottom > vis.b + tol) lados.push(`passa ${Math.round(r.bottom - vis.b)} px de baixo`);
      if (r.top < vis.t - tol) lados.push(`passa ${Math.round(vis.t - r.top)} px de cima`);
      if (lados.length) fora.push(`"${nome}" ${lados.join(", ")}`);
    }
    return { achou: true, visivel: cs.display !== "none" && cs.visibility !== "hidden" && cr.width > 0 && cr.height > 0, sobraLado: cx.scrollWidth - cx.clientWidth, alvos: n, fora, achouLinha: raiz !== cx };
  }, { caixaSel, linha, alvo, tol });

  const problemas = [];
  if (!m.achou) problemas.push(`a caixa ${caixaSel} não existe`);
  else {
    if (!m.visivel) problemas.push(`a caixa ${caixaSel} não está visível`);
    if (!lado && m.sobraLado > tol) problemas.push(`a caixa ${caixaSel} rola de lado ${m.sobraLado} px sem querer (tabela larga demais)`);
    if (m.alvos < minimo) problemas.push(`só ${m.alvos} botão/link na primeira linha de ${caixaSel} (esperava ${minimo}; seletor de linha ou de alvo errado?)`);
    if (m.fora.length) problemas.push(`fora da área visível de ${caixaSel}: ${m.fora.join("; ")}`);
  }
  return { ok: problemas.length === 0, problemas, medidas: m };
}
