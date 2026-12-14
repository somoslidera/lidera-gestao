/* ===================== DASHBOARD ===================== */
function gaugeSVG(pct){
  const p=clamp(pct,0,100), circ=Math.PI*70, off=circ*(1-p/100);
  const cor=pct>=100?'var(--green)':pct>=70?'var(--gold)':'var(--amber)';
  return `<svg width="190" height="108" viewBox="0 0 190 108">
    <path d="M22 92 A73 73 0 0 1 168 92" fill="none" stroke="var(--line)" stroke-width="13" stroke-linecap="round"/>
    <path d="M22 92 A73 73 0 0 1 168 92" fill="none" stroke="${cor}" stroke-width="13" stroke-linecap="round" stroke-dasharray="${Math.PI*73}" stroke-dashoffset="${Math.PI*73*(1-p/100)}"/>
  </svg>`;
}
/* CMV real do período (#151). Entra a contagem FECHADA (com estoque final) cuja data de fechamento cai no período do filtro.
   Devolve o cálculo aberto (estoque inicial + compras − estoque final = consumo; consumo ÷ faturamento) com as datas das contagens,
   ou, sem contagem fechada no período, o que falta. Nunca estima: sem as duas contagens não há CMV real. */
