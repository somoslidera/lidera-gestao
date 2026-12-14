/* ===================== FATURAMENTO ===================== */
function viewFaturamento(){
  const R=periodoRange();
  $('#topActions').innerHTML=`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${periodoSeletor()}<button class="btn btn-ghost" onclick="editMixIfood()">${icoEdit} Editar mix de canais</button></div>`;
  const t=totaisGerais(R);
  const recBalcao=t.recDireto, recIfood=t.recIfood;
  const comissaoIfoodRS=canaisVenda().reduce((sum,c)=>sum+t.faturamento*(canalMix(c)/100)*(canalTaxa(c)/100),0);
  const mixDel=mixDelivery();
  const diaEqTxt=!isFinite(t.diaEq)?'—':t.diaEq>30?'> 30 dias':'dia '+Math.ceil(t.diaEq);
  const cmvFonteLbl={real:'CMV real',lanc:'CMV lançamentos',manual:'CMV digitado',teorico:'CMV teórico'}[t.cmvEqFonteUsada]||'CMV';
  $('#view').innerHTML=`
  <div class="kpi-grid">
    <div class="kpi"><div class="ic ic-navy">${ico('cash')}</div><div class="k-lbl">Faturamento</div><div class="k-val">${fmtBRL(t.faturamento)}</div><div class="k-sub" style="color:var(--soft);text-transform:capitalize">${R.label}</div></div>
    <div class="kpi"><div class="ic ic-gold">${ico('mc')}</div><div class="k-lbl">Ticket médio</div><div class="k-val">${fmtBRL(t.ticket)}</div><div class="k-sub">por pedido</div></div>
    <div class="kpi"><div class="ic ic-${mixDel>=50?'red':'navy'}">${ico('cmv')}</div><div class="k-lbl">Dependência delivery</div><div class="k-val">${fmtPct(mixDel)}</div><div class="k-sub ${mixDel>=50?'trend-down':''}">${canaisVenda().length===1?esc(canaisVenda()[0].nome):canaisVenda().length+' canais'}</div></div>
    <div class="kpi"><div class="ic ${isFinite(t.diaEq)&&t.diaEq<=30?'ic-green':'ic-amber'}">${ico('profit')}</div><div class="k-lbl">Ponto de equilíbrio</div><div class="k-val">${diaEqTxt}</div><div class="k-sub">${isFinite(t.faturamentoEq)?fmtBRL(t.faturamentoEq):'—'} · ${cmvFonteLbl} ${fmtPct(t.cmvEqPct)}</div></div>
  </div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px" class="dash-grid">
    <div class="card card-pad">
      <div class="section-head"><div><div class="ttl">Mix de canais</div><div class="desc">Distribuição do faturamento</div></div></div>
      <div style="margin-bottom:16px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>🏪 Balcão / App próprio</span><b>${fmtPct(mixBalcao())} · ${fmtBRL(recBalcao)}</b></div><div class="bar"><i style="width:${mixBalcao()}%;background:var(--navy)"></i></div></div>
      ${canaisVenda().map(c=>`<div style="margin-bottom:16px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>🛵 ${esc(c.nome)} <span style="color:var(--soft);font-size:11.5px">taxa ${fmtPct(canalTaxa(c))}</span></span><b>${fmtPct(canalMix(c))} · ${fmtBRL(t.faturamento*(canalMix(c)/100))}</b></div><div class="bar"><i style="width:${canalMix(c)}%;background:var(--gold)"></i></div></div>`).join('')}
      <div class="alert alert-${mixDel>=50?'red':mixDel>=35?'amber':'green'}" style="margin-top:6px">${mixDel>=35?icoWarn:icoOk}<div>${mixDel>=50?'Concentração alta em delivery, você paga <b>'+fmtBRL(comissaoIfoodRS)+'</b>/mês de comissão. Estimule o canal próprio.':mixDel>=35?'Comissão de delivery estimada: <b>'+fmtBRL(comissaoIfoodRS)+'</b>/mês. Vale incentivar o balcão.':'Dependência de delivery sob controle.'}</div></div>
    </div>
    <div class="card card-pad">
      <div class="section-head"><div><div class="ttl">Resultado estimado (modelo)</div><div class="desc">Projeção pelo CMV teórico e custos fixos. O resultado real está na Visão Geral e no DRE.</div></div></div>
      <table><tbody>
        <tr><td>Faturamento</td><td class="num"><b>${fmtBRL(t.faturamento)}</b></td></tr>
        <tr><td>(–) CMV (insumos + embalagem)</td><td class="num" style="color:var(--red)">${fmtBRL(-t.custoTot)}</td></tr>
        <tr><td>(–) Comissão de delivery</td><td class="num" style="color:var(--red)">${fmtBRL(-comissaoIfoodRS)}</td></tr>
        <tr><td>(–) Impostos (${regimeLabel()}${DB.fin.mei?'':' '+fmtPct(DB.fin.aliquota)})</td><td class="num" style="color:var(--red)">${fmtBRL(-impostoMensal(t.faturamento))}</td></tr>
        <tr><td>(–) Custos fixos + pessoal</td><td class="num" style="color:var(--red)">${fmtBRL(-t.fixos)}</td></tr>
        <tr style="border-top:2px solid var(--navy)"><td><b>(=) Lucro líquido</b></td><td class="num"><b style="color:${t.lucro>=0?'var(--green)':'var(--red)'}">${fmtBRL(t.lucro)}</b></td></tr>
      </tbody></table>
    </div>
  </div>`;
}
function editMixIfood(){
  const cs=canaisVenda();
  modal(`<div class="modal-head"><h3>Mix de canais</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    ${cs.length?cs.map(c=>`<div class="field"><label>% do faturamento via ${esc(c.nome)}</label><input class="input" id="ft_mix_${c.id}" type="number" step="1" min="0" max="100" value="${c.mix||''}" placeholder="0"></div>`).join(''):`<div style="font-size:13px;color:var(--muted)">Nenhum canal de delivery cadastrado. Crie em <b>Financeiro → Parâmetros</b>.</div>`}
    <div style="font-size:12px;color:var(--soft)">O que sobrar é balcão / app próprio. Os nomes e as taxas ficam em <b>Financeiro → Parâmetros</b>.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="saveMixIfood()">Salvar</button></div>`);
}
function saveMixIfood(){const cs=canaisVenda();
  cs.forEach(c=>{const el=document.getElementById('ft_mix_'+c.id);if(el)c.mix=clamp(parseFloat(el.value)||0,0,100);});
  if(mixDelivery()>100)return toast('A soma dos canais passou de 100%');
  DB.fin.canais=cs;save();closeModal();viewFaturamento();toast('Mix de canais atualizado');}

