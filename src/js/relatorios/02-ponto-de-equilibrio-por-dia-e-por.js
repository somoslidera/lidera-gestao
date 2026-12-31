/* ===================== PONTO DE EQUILÍBRIO por dia e por período (15/12/2026) =====================
   Pedido da consultoria: ver o equilíbrio do dia e do período, e entender a sazonalidade (quais dias da semana e
   quais meses fecham no vermelho). Mesma régua do totaisGerais: custo fixo do período (fixosPE) e margem de
   contribuição do período (mcPctEq). O custo fixo é rateado só pelos DIAS DE FUNCIONAMENTO (Parâmetros › Metas:
   dias da semana e feriados fechados):
     custo fixo do dia = fixosPE ÷ dias de funcionamento do período
     equilíbrio do dia = custo fixo do dia ÷ margem de contribuição
     resultado do dia  = receita do dia × margem de contribuição − custo fixo do dia
   Somando os dias do período inteiro, o resultado bate com o do equilíbrio do período (faturamento × MC − fixos).
   Dia de funcionamento sem venda lançada NÃO conta como vermelho (pode ser lançamento que falta): fica à parte. */
const PE_DOW=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'],PE_DOW_C=['dom','seg','ter','qua','qui','sex','sáb'];
const PE_ST_ROT={verde:'Acima do equilíbrio',vermelho:'Abaixo do equilíbrio',semvenda:'Dia de funcionamento sem venda lançada',fechado:'Fechado',futuro:'Ainda não chegou',semref:'Sem equilíbrio calculado'};
function peRecPorDia(de,ate){const m={};(DB.lancamentos||[]).forEach(l=>{if(l.data>=de&&l.data<=ate&&grupoTipo(l.grupo)==='receita')m[l.data]=(m[l.data]||0)+(+l.valor||0);});return m;}
/* f (opcional, filtros avançados #487): função que diz quais dias entram nas contas do dia a dia (dias no vermelho, resultado
   acumulado, médias por dia da semana). O custo fixo do dia e a margem continuam os do período inteiro; `todos` guarda os dias sem filtro. */
function peDias(R,t,f){t=t||totaisGerais(R);
  const mc=(t.mcPctEq||0)/100,ok=mc>0&&t.fixosPE>0;const nAb=diasTrabEntre(R.de,R.ate);
  const fixoDia=nAb>0?t.fixosPE/nAb:0,peDia=ok&&nAb>0?fixoDia/mc:Infinity;
  const rec=peRecPorDia(R.de,R.ate),h=hojeISO(),ds=diasTrabalho(),dias=[];
  for(let d=R.de,n=0;d<=R.ate&&n<800;d=diasSoma(d,1),n++){const dow=new Date(d+'T12:00:00').getDay(),aberto=ds.includes(dow)&&!feriadoFechado(d),r=rec[d]||0,fx=aberto?fixoDia:0;
    const res=ok?r*mc-fx:null;
    const st=d>h?'futuro':(!aberto&&!r)?'fechado':!r?'semvenda':!ok?'semref':res>=0?'verde':'vermelho';
    dias.push({d,dow,aberto,rec:r,fixo:fx,pe:aberto&&ok?peDia:0,res,st});}
  const todos=dias.slice();if(f){const fd=dias.filter(f);dias.length=0;dias.push(...fd);}
  const conta=dias.filter(x=>x.st==='verde'||x.st==='vermelho');
  const verdes=conta.filter(x=>x.st==='verde').length,vermelhos=conta.length-verdes,semVenda=dias.filter(x=>x.st==='semvenda').length;
  const passados=dias.filter(x=>x.st!=='futuro'&&x.res!=null);const resAcum=passados.reduce((s,x)=>s+x.res,0);
  const dow=[0,1,2,3,4,5,6].map(i=>{const xs=conta.filter(x=>x.dow===i);const vm=xs.filter(x=>x.st==='vermelho').length;
    return {i,nome:PE_DOW[i],curto:PE_DOW_C[i],aberto:ds.includes(i),n:xs.length,vermelhos:vm,pctVerm:xs.length?vm/xs.length*100:null,
      recMed:xs.length?xs.reduce((s,x)=>s+x.rec,0)/xs.length:0,resMed:xs.length?xs.reduce((s,x)=>s+x.res,0)/xs.length:0,
      resTot:xs.reduce((s,x)=>s+x.res,0),semVenda:dias.filter(x=>x.dow===i&&x.st==='semvenda').length};});
  const comDado=dow.filter(x=>x.n>0);
  const pior=comDado.length?comDado.slice().sort((a,b)=>a.resMed-b.resMed)[0]:null,melhor=comDado.length?comDado.slice().sort((a,b)=>b.resMed-a.resMed)[0]:null;
  return {ok,mc,mcPct:t.mcPctEq,fixos:t.fixosPE,nAb,fixoDia,peDia,pePer:t.faturamentoEq,fat:t.faturamento,dias,todos,verdes,vermelhos,contados:conta.length,semVenda,resAcum,dow,pior,melhor};}
/* últimos n meses até o mês de `ate`: faturamento × equilíbrio de cada mês, com os dias no vermelho */
function peMeses(ate,n){const out=[];const a=new Date(ate.slice(0,7)+'-01T12:00:00'),h=hojeISO();
  for(let i=n-1;i>=0;i--){const d=new Date(a.getFullYear(),a.getMonth()-i,1);const y=d.getFullYear(),m=d.getMonth();
    const ym=y+'-'+String(m+1).padStart(2,'0'),de=ym+'-01',fim=ym+'-'+String(new Date(y,m+1,0).getDate()).padStart(2,'0');
    if(de>h)continue;const R={de,ate:fim,nm:1};const t=totaisGerais(R);const P=peDias(R,t);
    out.push({ym,label:MESES_CURTOS[m]+(m===0||i===n-1?'/'+String(y).slice(2):''),ext:dashMesExt(ym),fat:t.faturamento,pe:isFinite(t.faturamentoEq)?t.faturamentoEq:null,
      res:t.faturamento*(t.mcPctEq/100)-t.fixosPE,parcial:fim>=h,verm:P.vermelhos,cont:P.contados,mc:t.mcPctEq});}
  return out;}
function peCorRes(v){return v==null?'var(--line)':v>=0?'var(--green)':'var(--red)';}
function peSinal(v){return (v>=0?'+':'−')+fmtBRL(Math.abs(v));}
function peDiaTxt(x){const dt=PE_DOW_C[x.dow]+', '+fmtDataBR(x.d);
  if(x.st==='fechado')return [dt,'Fechado (fora dos dias de funcionamento)'];
  if(x.st==='futuro')return [dt,'Ainda não chegou'];
  if(x.st==='semvenda')return [dt,'Dia de funcionamento sem venda lançada',`Equilíbrio do dia: ${fmtBRL(x.pe)}`];
  return [dt,`Vendeu: ${fmtBRL(x.rec)}`].concat(x.res!=null?[x.aberto?`Equilíbrio do dia: ${fmtBRL(x.pe)}`:'Dia fora do funcionamento: sem custo fixo',`Resultado do dia: ${peSinal(x.res)}`]:[]);}
/* barras por dia, com a linha do equilíbrio do dia */
function peSvgDias(P,W,H){W=W||640;H=H||200;const ds=P.dias;if(!ds.length)return '';
  const fs=clamp(Math.round(H/17),10,12),axL=Math.min(54,W*0.13),pad=6,top=fs+6,base=H-fs-8;
  const max0=Math.max(1,...ds.map(x=>x.rec),isFinite(P.peDia)?P.peDia:0)*1.08;const step=Math.pow(10,Math.floor(Math.log10(max0)));const max=Math.ceil(max0/(step/2))*(step/2)||1;
  const slot=(W-axL-pad)/ds.length,bw=Math.max(1.5,Math.min(slot*0.72,26));const y=v=>base-(v/max)*(base-top);const x=i=>axL+i*slot+slot/2;
  const grade=[0,.5,1].map(f=>`<line x1="${axL}" x2="${W-pad}" y1="${y(max*f).toFixed(1)}" y2="${y(max*f).toFixed(1)}" stroke="var(--line)" stroke-dasharray="${f?'3 4':'0'}"/><text x="${axL-6}" y="${(y(max*f)+3.5).toFixed(1)}" text-anchor="end" font-size="${fs-1.5}" fill="var(--soft)">${f?fmtMil(max*f).replace('R$ ',''):'0'}</text>`).join('');
  const cada=Math.max(1,Math.ceil(ds.length/Math.max(4,Math.floor((W-axL)/34))));
  const barras=ds.map((d,i)=>{const t=dicaAlvo(peDiaTxt(d).slice(1).join('\n'),peDiaTxt(d)[0]);const cx=x(i);let b='';
    if(d.st==='verde'||d.st==='vermelho'||d.st==='semref')b=`<rect data-pe-dia="${d.d}" data-pe-st="${d.st}" x="${(cx-bw/2).toFixed(1)}" y="${y(d.rec).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1,base-y(d.rec)).toFixed(1)}" rx="${Math.min(3,bw/3).toFixed(1)}" fill="${d.st==='semref'?'var(--soft)':peCorRes(d.res)}" opacity=".88" ${t}></rect>`;
    else if(d.st==='semvenda')b=`<rect data-pe-dia="${d.d}" data-pe-st="semvenda" x="${(cx-bw/2).toFixed(1)}" y="${(base-6).toFixed(1)}" width="${bw.toFixed(1)}" height="6" fill="none" stroke="var(--amber)" stroke-dasharray="2 2" ${t}></rect>`;
    else if(d.st==='fechado')b=`<rect data-pe-dia="${d.d}" data-pe-st="fechado" x="${(cx-bw/2).toFixed(1)}" y="${(base-2).toFixed(1)}" width="${bw.toFixed(1)}" height="2" fill="var(--line)" ${t}></rect>`;
    const lbl=(i%cada===0)?`<text x="${cx.toFixed(1)}" y="${H-3}" text-anchor="middle" font-size="${fs-1.5}" fill="var(--soft)">${ds.length>40?d.d.slice(8,10)+'/'+d.d.slice(5,7):d.d.slice(8,10)}</text>`:'';
    return b+lbl;}).join('');
  const linha=isFinite(P.peDia)?`<line x1="${axL}" x2="${W-pad}" y1="${y(P.peDia).toFixed(1)}" y2="${y(P.peDia).toFixed(1)}" stroke="var(--ink)" stroke-width="1.3" stroke-dasharray="6 4" opacity=".7"/><text x="${W-pad}" y="${(y(P.peDia)-5).toFixed(1)}" text-anchor="end" font-size="${fs-1}" font-weight="600" fill="var(--ink)" font-family="var(--font-num)" style="font-variant-numeric:tabular-nums">equilíbrio ${fmtMil(P.peDia)}/dia</text>`:'';
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:100%;display:block" role="img" aria-label="Venda de cada dia contra o equilíbrio do dia">${grade}${barras}${linha}</svg>`;}
/* média de venda por dia da semana contra o equilíbrio do dia, com a % de dias no vermelho em cima */
function peSvgDow(P,W,H){W=W||520;H=H||210;const ord=[1,2,3,4,5,6,0].map(i=>P.dow[i]);
  const fs=clamp(Math.round(H/17),10,12),axL=Math.min(54,W*0.13),pad=6,top=fs*2+10,base=H-fs-8;
  const max0=Math.max(1,...ord.map(x=>x.recMed),isFinite(P.peDia)?P.peDia:0)*1.08;const step=Math.pow(10,Math.floor(Math.log10(max0)));const max=Math.ceil(max0/(step/2))*(step/2)||1;
  const slot=(W-axL-pad)/7,bw=Math.min(slot*0.56,52);const y=v=>base-(v/max)*(base-top);const x=i=>axL+i*slot+slot/2;
  const grade=[0,.5,1].map(f=>`<line x1="${axL}" x2="${W-pad}" y1="${y(max*f).toFixed(1)}" y2="${y(max*f).toFixed(1)}" stroke="var(--line)" stroke-dasharray="${f?'3 4':'0'}"/><text x="${axL-6}" y="${(y(max*f)+3.5).toFixed(1)}" text-anchor="end" font-size="${fs-1.5}" fill="var(--soft)">${f?fmtMil(max*f).replace('R$ ',''):'0'}</text>`).join('');
  const barras=ord.map((d,i)=>{const cx=x(i);const rot=`<text x="${cx.toFixed(1)}" y="${H-3}" text-anchor="middle" font-size="${fs-1}" fill="var(--soft)">${d.curto}</text>`;
    if(!d.n)return rot+`<text x="${cx.toFixed(1)}" y="${(base-6).toFixed(1)}" text-anchor="middle" font-size="${fs-2}" fill="var(--soft)">${d.aberto?(d.semVenda?'sem venda':'—'):'fechado'}</text>`;
    const cor=d.resMed>=0?'var(--green)':'var(--red)';
    const t=dicaAlvo([`Venda média: ${fmtBRL(d.recMed)}`,`Resultado médio: ${peSinal(d.resMed)}`,`No vermelho: ${d.vermelhos} de ${d.n} ${d.nome.toLowerCase()}s (${fmtN(d.pctVerm,0)}%)`].concat(d.semVenda?[`${d.semVenda} sem venda lançada (fora da conta)`]:[]).join('\n'),d.nome);
    return `<rect data-pe-dow="${d.i}" x="${(cx-bw/2).toFixed(1)}" y="${y(d.recMed).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1,base-y(d.recMed)).toFixed(1)}" rx="5" fill="${cor}" opacity=".88" ${t}></rect>
      <text x="${cx.toFixed(1)}" y="${(y(d.recMed)-6).toFixed(1)}" text-anchor="middle" font-size="${fs-1}" font-weight="700" fill="${d.vermelhos?'var(--red)':'var(--green)'}" font-family="var(--font-num)" style="font-variant-numeric:tabular-nums">${fmtN(d.pctVerm,0)}%</text>${rot}`;}).join('');
  const linha=isFinite(P.peDia)?`<line x1="${axL}" x2="${W-pad}" y1="${y(P.peDia).toFixed(1)}" y2="${y(P.peDia).toFixed(1)}" stroke="var(--ink)" stroke-width="1.3" stroke-dasharray="6 4" opacity=".7"/>`:'';
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:100%;display:block" role="img" aria-label="Venda média por dia da semana contra o equilíbrio do dia">${grade}${barras}${linha}</svg>`;}
/* faturamento de cada mês contra o equilíbrio do mês (marca horizontal) */
function peSvgMeses(ms,W,H){W=W||640;H=H||210;if(!ms.length)return '';
  const fs=clamp(Math.round(H/17),10,12),axL=Math.min(56,W*0.13),pad=6,top=fs+8,base=H-fs-8;
  const max0=Math.max(1,...ms.map(m=>Math.max(m.fat,m.pe||0)))*1.06;const step=Math.pow(10,Math.floor(Math.log10(max0)));const max=Math.ceil(max0/(step/2))*(step/2)||1;
  const slot=(W-axL-pad)/ms.length,bw=Math.min(slot*0.5,46);const y=v=>base-(v/max)*(base-top);const x=i=>axL+i*slot+slot/2;
  const grade=[0,.5,1].map(f=>`<line x1="${axL}" x2="${W-pad}" y1="${y(max*f).toFixed(1)}" y2="${y(max*f).toFixed(1)}" stroke="var(--line)" stroke-dasharray="${f?'3 4':'0'}"/><text x="${axL-6}" y="${(y(max*f)+3.5).toFixed(1)}" text-anchor="end" font-size="${fs-1.5}" fill="var(--soft)">${f?fmtMil(max*f).replace('R$ ',''):'0'}</text>`).join('');
  const barras=ms.map((m,i)=>{const cx=x(i);const ok=m.pe!=null;const cor=!ok?'var(--soft)':m.parcial&&m.fat<m.pe?'var(--navy)':m.fat>=m.pe?'var(--green)':'var(--red)';   // mês em andamento ainda não fechou: azul neutro, não vermelho
    const t=dicaAlvo([`Faturamento: ${fmtBRL(m.fat)}`].concat(ok?[`Equilíbrio do mês: ${fmtBRL(m.pe)}`,`${m.fat>=m.pe?'Passou':'Faltou'} ${fmtBRL(Math.abs(m.fat-m.pe))}`]:['Sem equilíbrio calculado (falta despesa fixa ou a margem está zerada)'])
      .concat(m.cont?[`Dias no vermelho: ${m.verm} de ${m.cont}`]:[]).concat(m.parcial?['Mês em andamento: a venda ainda vai crescer até o fim do mês']:[]).join('\n'),m.ext);
    return `<rect data-pe-mes="${m.ym}" x="${(cx-bw/2).toFixed(1)}" y="${y(m.fat).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1,base-y(m.fat)).toFixed(1)}" rx="4" fill="${cor}" opacity="${m.parcial?.5:.88}" ${t}></rect>`
      +(ok?`<line x1="${(cx-bw/2-4).toFixed(1)}" x2="${(cx+bw/2+4).toFixed(1)}" y1="${y(m.pe).toFixed(1)}" y2="${y(m.pe).toFixed(1)}" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round"/>`:'')
      +`<text x="${cx.toFixed(1)}" y="${H-3}" text-anchor="middle" font-size="${fs-1.5}" fill="var(--soft)">${m.label}</text>`;}).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:100%;display:block" role="img" aria-label="Faturamento de cada mês contra o equilíbrio do mês">${grade}${barras}</svg>`;}
/* calendário: um quadrinho por dia, verde ou vermelho pelo resultado do dia; um bloco por mês */
function peCalHTML(P){const porMes={},lista=P.todos||P.dias,dentro=new Set(P.dias.map(x=>x.d));lista.forEach(x=>{(porMes[x.d.slice(0,7)]=porMes[x.d.slice(0,7)]||[]).push(x);});
  const maxAbs=Math.max(1,...lista.filter(x=>x.res!=null&&(x.st==='verde'||x.st==='vermelho')).map(x=>Math.abs(x.res)));
  return `<div class="pe-cal">${Object.keys(porMes).map(ym=>{const xs=porMes[ym];const ini=(new Date(ym+'-01T12:00:00').getDay()+6)%7;   // semana começa na segunda
    const vazios=xs[0].d.slice(8,10)==='01'?ini:(new Date(xs[0].d+'T12:00:00').getDay()+6)%7;
    return `<div class="pe-cal-mes"><div class="pe-cal-tit">${dashMesExt(ym)}</div><div class="pe-cal-grade">${['seg','ter','qua','qui','sex','sáb','dom'].map(s=>`<span class="pe-cal-dow">${s}</span>`).join('')}${'<span></span>'.repeat(vazios)}${xs.map(x=>{
      const forte=(x.st==='verde'||x.st==='vermelho')?(0.35+0.65*Math.min(1,Math.abs(x.res)/maxAbs)).toFixed(2):'';
      const txt=peDiaTxt(x);return `<span class="pe-cal-d st-${x.st}${dentro.has(x.d)?'':' pe-fora'}" data-pe-cal="${x.d}" style="${forte?`--pe-a:${forte}`:''}" ${dicaAlvo(txt.slice(1).join('\n'),txt[0])}>${+x.d.slice(8,10)}${x.st==='vermelho'?'<i aria-hidden="true">−</i>':''}</span>`;}).join('')}</div></div>`;}).join('')}</div>`;}
/* texto de status do período */
function peStatusTxt(P){if(!P.ok)return P.fixos>0?'A margem de contribuição está zerada ou negativa: CMV, impostos, taxas e comissões consomem toda a receita.':'Nenhuma despesa fixa encontrada no período (lançamentos, contas a pagar ou folha). Registre as despesas para o Flow calcular o equilíbrio.';
  if(!P.nAb)return 'Nenhum dia de funcionamento no período. Ajuste os dias em Parâmetros › Metas de faturamento.';
  if(!P.contados)return 'Sem venda lançada por dia no período: lance as receitas com a data de cada dia para ver o equilíbrio diário.';
  return `<b>${P.vermelhos}</b> de ${P.contados} dia${P.contados>1?'s':''} com venda fecharam abaixo do equilíbrio`+(P.pior&&P.pior.resMed<0?`; o mais fraco é <b>${P.pior.nome.toLowerCase()}</b> (${peSinal(P.pior.resMed)} em média)`:'')+'.';}
let _peG=null;   // dados dos gráficos da tela aberta, para redesenhar no tamanho real (resize)
function peDesenha(){if(!_peG)return;document.querySelectorAll('[data-pe-graf]').forEach(el=>{const w=el.clientWidth,h=el.clientHeight;if(w<40||h<40)return;const k=el.getAttribute('data-pe-graf');
  if(k==='dias')el.innerHTML=peSvgDias(_peG.P,w,h);else if(k==='dow')el.innerHTML=peSvgDow(_peG.P,w,h);else if(k==='meses')el.innerHTML=peSvgMeses(_peG.ms||[],w,h);});}
function peDesenhaDepois(){requestAnimationFrame(peDesenha);setTimeout(peDesenha,80);
  if(!window._peResize){window._peResize=true;window.addEventListener('resize',()=>{if(document.querySelector('[data-pe-graf]'))requestAnimationFrame(peDesenha);});}}
/* Qual CMV o ponto de equilíbrio desta aba usou (#408): a fonte escolhida em Parâmetros › Referências, medida no PRÓPRIO período.
   O cartão da Meta no Dashboard (modo Equilíbrio) usa o CMV do último mês fechado, por isso os dois podem diferir.
   Devolve {fonte,nome,pct,periodo,escolhida,caiu,txt}; txt é a frase da tela. Valor digitado não tem período. */
function peCmvUsado(R,t){const fonte=t.cmvEqFonteUsada||'lanc',escolhida=t.cmvEqFonte||DB.fin.peCmvFonte||'lanc',nome=PE_FONTE_NOME[fonte]||'CMV';
  const pct=isFinite(t.cmvEqPct)?+t.cmvEqPct:null,periodo=fonte==='manual'?'':(R.label||'');
  return {fonte,nome,pct,periodo,escolhida,caiu:fonte!==escolhida,txt:`CMV usado: ${nome} ${pct==null?'—':fmtPct(pct)}${periodo?` (${periodo})`:''}`};}
function peCmvUsadoHTML(R,t){const c=peCmvUsado(R,t);
  const dica=`O equilíbrio desta aba usa o CMV do próprio período, pela fonte escolhida em Parâmetros › Referências › CMV do ponto de equilíbrio (hoje: ${PE_FONTE_NOME[c.escolhida]||'CMV'}).`
    +(c.caiu?` Como essa fonte não tem valor neste período, a conta usou o ${c.nome}.`:'')
    +' A Meta Piso pelo equilíbrio, no Dashboard, usa o CMV do último mês fechado. Por isso os dois valores podem ser diferentes para o mesmo período.';
  return `<div class="pe-cmv" data-pe-cmv="${c.fonte}">CMV usado: <b>${esc(c.nome)}</b> ${c.pct==null?'—':fmtPct(c.pct)}${c.periodo?` <span class="pe-cmv-per">(${esc(c.periodo)})</span>`:''}${c.caiu?` <span class="chip soft">sem ${esc((PE_FONTE_NOME[c.escolhida]||'CMV').replace(/^CMV /,''))} no período</span>`:''} ${dicaHTML(dica,{titulo:'CMV usado no equilíbrio'})}</div>`;}
/* Financeiro → Ponto de equilíbrio: o relatório completo */
/* Período da aba (#487): o MESMO navegador de período das outras abas do Financeiro (‹ Dezembro de 2026 ▾ ›, no canto do cabeçalho
   dos indicadores), que vale também para Lançamentos, Contas a Pagar/Receber e Fluxo. Antes a aba usava o seletor do Dashboard (periodo).
   Converte finRange() no formato do totaisGerais: nm = meses do período (fixos e folha escalam por ele); mês inteiro vale 1,
   período quebrado vale dias÷30 (como "Últimos 30 dias"). Acima de PE_MAX_DIAS o início é puxado para a frente (o dia a dia
   passa de 800 dias não desenha) e a tela diz que cortou. */
const PE_MAX_DIAS=731;
function peRange(){const r=finRange();let de=r.de,corte=false;
  if(finDiasEntre(de,r.ate)+1>PE_MAX_DIAS){de=diasSoma(r.ate,-(PE_MAX_DIAS-1));corte=true;}
  const mi=finPerMesesInteiros(de,r.ate),dias=finDiasEntre(de,r.ate)+1;
  return {de,ate:r.ate,label:finPerRotulo(),nm:mi||dias/30,movel:!mi,corte};}
/* Filtros avançados (#487), no padrão de página do #483 (nucleo/10): o botão Filtros abre a lateral direita (no celular, a gaveta).
   Dia da semana e Situação do dia escolhem QUAIS DIAS entram no dia a dia, no calendário (os de fora ficam apagados), na tabela por
   dia da semana e nos indicadores "Dias no vermelho" e "Resultado acumulado". O equilíbrio do período, o equilíbrio por dia, o CMV e
   o custo fixo NÃO mudam com o filtro: são do período inteiro (quem muda isso é o período). Os 12 meses também não mudam.
   Só na memória da aba aberta, como os filtros de Lançamentos; nada vai para o banco. */
let PE_F={dow:[],st:[]};
const PE_F_ST=[['verde','Acima do equilíbrio'],['vermelho','Abaixo do equilíbrio'],['semvenda','Sem venda lançada'],['fechado','Fechado']];
function peFN(){return (PE_F.dow.length?1:0)+(PE_F.st.length?1:0);}
function peFiltro(){if(!peFN())return null;const dw=PE_F.dow.map(Number),st=PE_F.st;
  return x=>(!dw.length||dw.includes(x.dow))&&(!st.length||st.includes(x.st));}
function peFDow(v){PE_F.dow=Array.isArray(v)?v.map(String):v?[String(v)]:[];viewFinanceiro();}
function peFSt(v){PE_F.st=Array.isArray(v)?v.slice():v?[v]:[];viewFinanceiro();}
function peFLimpar(){PE_F={dow:[],st:[]};viewFinanceiro();}
function peFCamposHTML(P){const n=k=>P.todos.filter(x=>k(x)).length;
  return `<div class="fin-f" data-f="pe-dow"><span class="fin-f-l">Dia da semana</span>${mselHTML('peDowDd',{multi:true,todos:'Todos',sel:PE_F.dow.slice(),semBusca:true,tituloLista:'Dia da semana',
      ops:[1,2,3,4,5,6,0].map(i=>({k:String(i),label:PE_DOW[i],n:n(x=>x.dow===i),un:'dias'})),cb:'peFDow'})}</div>
    <div class="fin-f" data-f="pe-st"><span class="fin-f-l">Situação do dia</span>${mselHTML('peStDd',{multi:true,todos:'Todas',sel:PE_F.st.slice(),semBusca:true,tituloLista:'Situação do dia',
      ops:PE_F_ST.map(([k,l])=>({k,label:l,n:n(x=>x.st===k),un:'dias'})),cb:'peFSt'})}</div>
    <p class="pe-f-nota">Os filtros escolhem os dias mostrados. O equilíbrio do período, o custo fixo e o CMV continuam os do período inteiro.</p>`;}
function peFResumo(){const p=[];if(PE_F.dow.length)p.push([1,2,3,4,5,6,0].filter(i=>PE_F.dow.includes(String(i))).map(i=>PE_DOW_C[i]).join(', '));
  if(PE_F.st.length)p.push(PE_F_ST.filter(([k])=>PE_F.st.includes(k)).map(([,l])=>l.toLowerCase()).join(', '));return p.join(' · ');}
function peBarraHTML(P){const n=peFN(),ab=pgLatAberta();
  return `<div class="pe-barra no-print">
    <button type="button" class="btn btn-ghost fin-filtros-bt${n?' tem':''}" id="peFiltrosBt" aria-expanded="${ab}" aria-controls="peFiltrosPainel" data-pg-lat-bt onclick="pgLatAlterna()" title="Mostrar ou recolher os filtros avançados">${UX_SVG('<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>')}<span data-pg-lat-txt>${pgLatBtTxt()}</span><span class="fin-filtros-n" id="peFiltrosN"${n?'':' hidden'}>${n||''}</span>${ICO_SETA}</button>
    ${n?`<span class="pe-f-res" data-pe-f-res>${P.dias.length} de ${P.todos.length} dias: ${esc(peFResumo())}</span><a class="gp-link fin-filtros-limpar" id="peFiltrosLimpar" onclick="peFLimpar()" title="Tira os filtros. O período fica">Limpar filtros ✕</a>`:''}
  </div>`;}
function finEquilibrio(){const R=peRange();const t=totaisGerais(R);const P=peDias(R,t,peFiltro());const filt=!!peFN();const ms=peMeses(R.ate,12);_peG={P,ms};
  const pe=P.pePer,ok=P.ok&&isFinite(pe)&&pe>0,gpct=ok?P.fat/pe*100:0,cor=gpct>=100?'var(--green)':gpct>=80?'var(--amber)':'var(--red)';
  const nDias=P.dias.length+' dia'+(P.dias.length===1?'':'s');
  const kpi=(rot,val,sub,c,dica)=>`<div class="kpi"><div class="k-lbl">${rot}${dica?' '+dicaHTML(dica,{titulo:rot}):''}</div><div class="k-val"${c?` style="color:${c}"`:''}>${val}</div><div class="k-sub" style="color:var(--soft)">${sub}</div></div>`;
  const kpis=kpiSecHTML(`<div class="kpi-grid fin-ind">
    ${kpi('Equilíbrio do período',ok?fmtBRL(pe):'—',`vendeu ${fmtBRL(P.fat)} · ${ok?fmtN(gpct,0)+'%':'—'}`,ok?cor:'','Custo fixo do período ÷ margem de contribuição. É o faturamento em que o resultado do período fica zero.')}
    ${kpi('Equilíbrio por dia',ok&&isFinite(P.peDia)?fmtBRL(P.peDia):'—',`${P.nAb} dia${P.nAb===1?'':'s'} de funcionamento`,'','Custo fixo do período dividido pelos dias de funcionamento (Parâmetros › Metas de faturamento: dias da semana e feriados fechados), dividido pela margem de contribuição. Dia fechado não leva custo fixo.')}
    ${kpi('Dias no vermelho',P.contados?`${P.vermelhos} de ${P.contados}`:'—',filt?`nos ${nDias} filtrados`:P.semVenda?`${P.semVenda} dia${P.semVenda>1?'s':''} sem venda lançada (fora da conta)`:'dias com venda lançada',P.contados?(P.vermelhos?'var(--red)':'var(--green)'):'','Dia no vermelho: a venda do dia × margem de contribuição não pagou o custo fixo do dia. Dia de funcionamento sem venda lançada fica fora da conta, porque pode ser lançamento que falta.')}
    ${kpi('Resultado acumulado',ok?peSinal(P.resAcum):'—',filt?`só os ${nDias} filtrados`:`margem de contribuição ${ok?fmtPct(P.mcPct):'—'}`,ok?peCorRes(P.resAcum):'','Soma do resultado de cada dia até hoje: venda × margem de contribuição − custo fixo do dia. No período fechado, é a venda × margem − todo o custo fixo.')}
  </div>${pgIndFaixaHTML([{rot:'Equilíbrio',val:ok?fmtBRL(pe):'—',cor:ok?cor:''},{rot:'No vermelho',val:P.contados?`${P.vermelhos} de ${P.contados}`:'—'},{rot:'Resultado',val:ok?peSinal(P.resAcum):'—',cor:ok?peCorRes(P.resAcum):''}])}`,
    {cls:'fin-ind-sec fin-ind-larga'+pgIndCls('pe'),extra:pgIndBtHTML('pe')+finPeriodoHTML()});
  const cel=pgCelular();setTimeout(pgLatAplica,0);
  const lat=pgLatHTML({id:'peFiltrosPainel',titulo:cel?'Filtros':'Filtros avançados',corpo:peFCamposHTML(P),
    rodape:`<a class="gp-link" onclick="peFLimpar()" title="Tira os filtros. O período fica">Limpar filtros</a>${cel?`<button type="button" class="btn btn-primary" id="peLatVer" onclick="pgLatAlterna(false)">Ver ${nDias}</button>`:''}`});
  const linhasDow=[1,2,3,4,5,6,0].map(i=>P.dow[i]).map(d=>`<tr data-pe-linha="${d.i}"><td data-ord-v="${(d.i+6)%7+1}">${d.nome}${d.aberto?'':' <span class="chip soft">fechado</span>'}</td><td class="num mob-hide">${d.n||'—'}</td><td class="num">${d.n?fmtBRL(d.recMed):'—'}</td><td class="num" style="color:${d.n?peCorRes(d.resMed):'inherit'}">${d.n?peSinal(d.resMed):'—'}</td><td class="num" style="color:${d.vermelhos?'var(--red)':'inherit'}">${d.n?`${d.vermelhos} (${fmtN(d.pctVerm,0)}%)`:'—'}</td><td class="num mob-hide" style="color:${d.n?peCorRes(d.resTot):'inherit'}">${d.n?peSinal(d.resTot):'—'}</td></tr>`).join('');
  const temMeses=ms.some(m=>m.fat>0||m.pe);
  return `${kpis}${pgLayHTML(`
  <div class="pe-rel" data-pg-topo>
    ${peBarraHTML(P)}
    <div class="pe-cmv" data-pe-per>Período: <b>${esc(R.label)}</b> (${fmtDataBR(R.de)} a ${fmtDataBR(R.ate)})${R.corte?' <span class="chip soft">cortado nos últimos 24 meses</span>':''}</div>
    ${peCmvUsadoHTML(R,t)}
    <div class="card card-pad pe-bloco">
      <div class="section-head"><div><div class="ttl">Dia a dia</div><div class="desc">${R.label} · venda de cada dia contra o equilíbrio do dia (linha tracejada)</div></div></div>
      <div class="pe-txt">${filt&&!P.dias.length?'Nenhum dia do período passa pelos filtros escolhidos.':peStatusTxt(P)}</div>
      ${P.dias.length?`<div class="pe-graf pe-graf-dias" data-pe-graf="dias">${peSvgDias(P)}</div>`:''}
      <div class="dsh-legend pe-leg"><span><i style="background:var(--green)"></i>acima do equilíbrio</span><span><i style="background:var(--red)"></i>abaixo</span><span><i class="pe-i-semv"></i>sem venda lançada</span><span><i style="background:var(--line)"></i>fechado</span></div>
    </div>
    <div class="pe-2">
      <div class="card card-pad pe-bloco">
        <div class="section-head"><div><div class="ttl">Por dia da semana</div><div class="desc">Venda média e % dos dias no vermelho</div></div></div>
        <div class="pe-graf pe-graf-dow" data-pe-graf="dow">${peSvgDow(P)}</div>
        <div class="pe-tab-wrap"><table class="pe-tab"><thead><tr><th>Dia</th><th class="num mob-hide">Dias</th><th class="num">Venda média</th><th class="num">Resultado médio</th><th class="num">No vermelho</th><th class="num mob-hide">Resultado total</th></tr></thead><tbody>${linhasDow}</tbody></table></div>
      </div>
      <div class="card card-pad pe-bloco">
        <div class="section-head"><div><div class="ttl">Calendário</div><div class="desc">Cor mais forte = resultado maior (lucro ou prejuízo) no dia</div></div></div>
        ${P.todos.length?peCalHTML(P):''}
      </div>
    </div>
    <div class="card card-pad pe-bloco">
      <div class="section-head"><div><div class="ttl">Últimos 12 meses</div><div class="desc">Faturamento de cada mês contra o equilíbrio do mês (traço). Mostra a sazonalidade: quais meses ficam abaixo.</div></div></div>
      ${temMeses?`<div class="pe-graf pe-graf-meses" data-pe-graf="meses">${peSvgMeses(ms)}</div>`:`<div class="dsh-vazio">Ainda não há histórico de lançamentos.</div>`}
    </div>
  </div>`,lat)}`;}
