/* ===== Filtro de período (Dashboard / Faturamento) ===== */
let periodo='mesAtual', periodoCustom={de:'',ate:''};
function periodoRange(p){p=p||periodo;const now=new Date(),y=now.getFullYear(),m=now.getMonth();
  const iso=(yy,mm,dd)=>yy+'-'+String(mm+1).padStart(2,'0')+'-'+String(dd).padStart(2,'0');
  const ld=(yy,mm)=>new Date(yy,mm+1,0).getDate();
  if(p==='mesAnterior'){const pm=m===0?11:m-1,py=m===0?y-1:y;return{de:iso(py,pm,1),ate:iso(py,pm,ld(py,pm)),label:'Mês anterior',nm:1};}
  // janelas móveis (#74): terminam hoje; nm em meses de 30 dias, para os fixos do período (totaisGerais)
  if(p==='ult30'||p==='ult7'){const n=p==='ult30'?30:7,h=hojeISO();return{de:diasSoma(h,-(n-1)),ate:h,label:'Últimos '+n+' dias',nm:n/30,movel:true};}
  if(p==='ult3'){let sm=m-2,sy=y;if(sm<0){sm+=12;sy--;}return{de:iso(sy,sm,1),ate:iso(y,m,ld(y,m)),label:'Últimos 3 meses',nm:3};}
  if(p==='ano')return{de:iso(y,0,1),ate:iso(y,m,ld(y,m)),label:'Este ano ('+y+')',nm:m+1};
  if(p==='anoAnterior')return{de:iso(y-1,0,1),ate:iso(y-1,11,31),label:'Ano anterior ('+(y-1)+')',nm:12};
  if(p==='custom'){const de=periodoCustom.de||iso(y,m,1),ate=periodoCustom.ate||iso(y,m,ld(y,m));const a=de.slice(0,7).split('-'),b=ate.slice(0,7).split('-');let nm=(+b[0]-+a[0])*12+(+b[1]-+a[1])+1;if(!(nm>=1))nm=1;return{de,ate,label:fmtDataBR(de)+' a '+fmtDataBR(ate),nm};}
  return{de:iso(y,m,1),ate:iso(y,m,ld(y,m)),label:'Mês atual',nm:1};}
function setPeriodo(v){periodo=v;if(v==='custom'&&!periodoCustom.de){const r=periodoRange('mesAtual');periodoCustom={de:r.de,ate:r.ate};}ROUTES[current].render();}
function setPeriodoCustom(k,v){periodoCustom[k]=v;periodo='custom';if(periodoCustom.de&&periodoCustom.ate)ROUTES[current].render();}
/* "Comparar com" (#74, só no Dashboard): nada · período anterior (mesmo tamanho, logo antes) · mesmo período do ano anterior */
let periodoComparar='nada';
function setComparar(v){periodoComparar=v;ROUTES[current].render();}
function periodoSeletor(cfg){cfg=cfg||{};const moveis=cfg.dash||cfg.moveis||periodo==='ult30'||periodo==='ult7';
  const opts=[['mesAtual','Mês atual'],['mesAnterior','Mês anterior'],...(moveis?[['ult30','Últimos 30 dias'],['ult7','Últimos 7 dias']]:[]),['ult3','Últimos 3 meses'],['ano','Este ano'],['anoAnterior','Ano anterior'],['custom','Selecionar período…']];
  const cmpOpts=[['nada','Nada'],['anterior','Período anterior'],['ano','Mesmo período do ano anterior']];
  return `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap" class="per-sel">
    <select class="input" aria-label="Período" style="max-width:185px;height:38px;padding-top:0;padding-bottom:0;box-sizing:border-box" onchange="setPeriodo(this.value)">${opts.map(([v,l])=>`<option value="${v}" ${periodo===v?'selected':''}>${l}</option>`).join('')}</select>
    ${cfg.dash?`<label class="per-cmp"><span>Comparar com</span><select class="input" id="dshComparar" aria-label="Comparar com" style="height:38px;padding-top:0;padding-bottom:0;box-sizing:border-box" onchange="setComparar(this.value)">${cmpOpts.map(([v,l])=>`<option value="${v}" ${periodoComparar===v?'selected':''}>${l}</option>`).join('')}</select></label>`:''}
    ${periodo==='custom'?`<input type="date" class="input" style="max-width:150px;height:38px" value="${periodoCustom.de||''}" onchange="setPeriodoCustom('de',this.value)"><span style="color:var(--soft);font-size:12px">até</span><input type="date" class="input" style="max-width:150px;height:38px" value="${periodoCustom.ate||''}" onchange="setPeriodoCustom('ate',this.value)">`:''}
  </div>`;}
/* Ponto de equilíbrio do período (#400): fixos do período ÷ (1 − variáveis %). b = bases do totaisGerais (faturamento, imposto,
   taxas, comissões, custos fixos, folha, provisões, CMV teórico). cmvUsar={pct,fonte} troca o CMV % (ex.: o do último mês fechado,
   na Meta Base do Dashboard); sem ele, vale a fonte escolhida para o ponto de equilíbrio (DB.fin.peCmvFonte), como no card do arco. */
function equilibrioCalc(R,b,cmvUsar){
  const {faturamento,impostoRS,taxaCartaoRS,comissaoRS,fixosBase,folha,provisoesRS,cmv}=b;const mix=mixDelivery()/100;
  // CMV usado no PONTO DE EQUILÍBRIO (escolhível): real (padrão) · lançamentos · valor digitado · teórico (fallback)
  const peFonte=DB.fin.peCmvFonte||'lanc';
  let cmvEqPct,cmvEqFonteUsada=peFonte;
  if(cmvUsar){cmvEqPct=cmvUsar.pct;cmvEqFonteUsada=cmvUsar.fonte;}
  else if(peFonte==='manual'){cmvEqPct=DB.fin.peCmvManual||0;}
  else if(peFonte==='lanc'){const cl=cmvLancPeriodo(R);if(cl&&cl.pct!=null){cmvEqPct=cl.pct;}else{cmvEqPct=cmv;cmvEqFonteUsada='teorico';}}
  else if(peFonte==='teorico'){cmvEqPct=cmv;}
  else {const cr=cmvRealPeriodo(R);if(cr!=null){cmvEqPct=cr;}
    else{const cl=cmvLancPeriodo(R);   // sem contagem no período: usa o CMV lançado (compras ÷ receita) antes de cair no teórico das fichas
      if(cl&&cl.pct!=null){cmvEqPct=cl.pct;cmvEqFonteUsada='lanc';}else{cmvEqPct=cmv;cmvEqFonteUsada='teorico';}}}
  // ===== PONTO DE EQUILÍBRIO: TODAS as despesas que o restaurante tem no período, sem duplicar =====
  // 1) lançamentos de despesa do período (competência);
  // 2) contas a pagar EM ABERTO com vencimento no período (ainda não viraram lançamento; as pagas já são lançamento);
  // 3) cadastro como piso por bloco: folha (com encargos) e custos fixos, quando o registrado ficou abaixo;
  // 4) provisões cadastradas (13º, férias) e, no MEI, o DAS fixo;
  // 5) variáveis: CMV (fonte escolhida) + impostos + taxas de cartão + comissões de canal, cada um pelo maior entre parâmetro e registrado.
  const lancPer=(DB.lancamentos||[]).filter(l=>l.data>=R.de&&l.data<=R.ate);
  const peCen={cmv:0,cmo:0,fixas:0,impostos:0,taxas:0,mkt:0,manut:0};
  lancPer.forEach(l=>{if(grupoTipo(l.grupo)!=='receita')peCen[dreCentroDe(l.grupo,l.sub)]+=(l.valor||0);});
  const cpAbertas=contasAbertas(R.de,R.ate);
  const cpCen={cmv:0,cmo:0,fixas:0,impostos:0,taxas:0,mkt:0,manut:0};let contasAbertasRS=0;
  cpAbertas.forEach(x=>{const v=+x.valor||0;cpCen[dreCentroDe(x.grupo,x.sub)]+=v;contasAbertasRS+=v;});
  const taxasCalcRS=(taxasRecebimento(lancPer).total)||0;
  const pessoalReg=peCen.cmo+cpCen.cmo, estruturaReg=peCen.fixas+peCen.mkt+peCen.manut+cpCen.fixas+cpCen.mkt+cpCen.manut;
  const pessoalPE=Math.max(folha,pessoalReg), estruturaPE=Math.max(fixosBase,estruturaReg);
  const pessoalFonte=pessoalReg>=folha?'registrado':'folha cadastrada', estruturaFonte=estruturaReg>=fixosBase?'registrado':'custos fixos cadastrados';
  const impostoFixoPE=DB.fin.mei?impostoRS:0;
  const fixosPE=pessoalPE+estruturaPE+provisoesRS+impostoFixoPE;
  const fixosLanc=pessoalReg+estruturaReg, fixosFonte=fixosLanc>=fixosPE?'lanc':'cadastro', peFechado=R.ate<hojeISO(), peSemFixos=!(fixosPE>0);
  const pct=v=>faturamento>0?v/faturamento*100:0;
  if(!cmvUsar&&cmvEqFonteUsada==='lanc'&&cpCen.cmv>0)cmvEqPct+=pct(cpCen.cmv);          // compras de CMV ainda em aberto também são custo do período
  const impostosPct=DB.fin.mei?0:(faturamento>0?Math.max(pct(impostoRS),pct(peCen.impostos+cpCen.impostos)):(DB.fin.aliquota||0));
  const taxasPct=faturamento>0?Math.max(receitaEhBruta()?pct(taxaCartaoRS):0,pct(peCen.taxas+cpCen.taxas+taxasCalcRS)):(receitaEhBruta()?taxaMediaRec()*(1-mix):0);
  const comissaoPct=pct(comissaoRS);
  const varPctEq=cmvEqPct+impostosPct+taxasPct+comissaoPct;
  const mcPctEq=100-varPctEq;
  const faturamentoEq=(mcPctEq>0&&fixosPE>0)?fixosPE/(mcPctEq/100):Infinity;
  const diaEq=faturamento>0&&isFinite(faturamentoEq)?faturamentoEq/faturamento*30:Infinity;
  return {faturamentoEq,diaEq,cmvEqPct,cmvEqFonte:peFonte,cmvEqFonteUsada,mcPctEq,fixosPE,fixosLanc,fixosFonte,peSemFixos,pessoalPE,estruturaPE,impostoFixoPE,impostosPct,taxasPct,comissaoPct,varPctEq,peCen,cpCen,contasAbertasRS,pessoalFonte,estruturaFonte,peFechado};
}
function totaisGerais(R){
  R=R||{de:periodoRange('mesAtual').de,ate:periodoRange('mesAtual').ate,nm:1};
  const nm=R.nm||1;
  // vendasMes das fichas alimenta a Engenharia de Menu e a ponderação do CMV teórico.
  let receitaEst=0,custoTot=0,vendas=0,custoUnit=0,precoUnit=0;
  fichasVendaveis().forEach(f=>{const m=metricasFicha(f);
    receitaEst+=m.receita; custoTot+=m.custo*m.vendas; vendas+=m.vendas;
    if(m.precoBlend>0){custoUnit+=m.custo;precoUnit+=m.precoBlend;}});  // base p/ fallback sem vendas
  const mix=mixDelivery()/100;
  // faturamento real: soma das Receitas lançadas no período; fallback p/ valor manual × nº de meses
  const recReal=(DB.lancamentos||[]).filter(l=>l.data>=R.de&&l.data<=R.ate&&grupoTipo(l.grupo)==='receita').reduce((s,l)=>s+(l.valor||0),0);
  const faturamento=recReal; // faturamento vem 100% das Receitas lançadas no período
  // CMV teórico: ponderado pela média de vendas; sem vendas preenchidas, usa a média do cardápio (fichas com preço)
  const cmvPct=receitaEst>0?(custoTot/receitaEst):(precoUnit>0?custoUnit/precoUnit:0);
  const recDireto=faturamento*(mixBalcao()/100), recIfood=faturamento-recDireto, cmvRS=faturamento*cmvPct;
  const comissaoRS=canaisVenda().reduce((s,c)=>s+faturamento*(canalMix(c)/100)*(canalTaxa(c)/100),0);
  const impostoRS=DB.fin.mei?impostoMensal(faturamento)*nm:impostoMensal(faturamento);
  const taxaCartaoRS=recDireto*(taxaMediaRec()/100);   // média das bandeiras cadastradas
  const custosVar=cmvRS+comissaoRS+impostoRS+taxaCartaoRS;
  const fixosBase=(custosFixosAtivos().reduce((s,d)=>s+(d.valor||0),0))*nm; // estruturais já espelhados em custosFixos
  const provisoesRS=(DB.fin.provisoes||[]).reduce((s,d)=>s+(d.valor||0),0)*nm;
  const folha=folhaTotal()*nm, prol=proLaboreTotal()*nm; // prol é subconjunto de folha (só p/ exibição)
  const fixos=fixosBase+folha+provisoesRS; // folha já inclui sócios
  // ===== RESULTADO REAL (despesas efetivamente LANÇADAS no período) =====
  const despLancGrupos={};let despLancTot=0;
  (DB.lancamentos||[]).forEach(l=>{if(l.data>=R.de&&l.data<=R.ate&&grupoTipo(l.grupo)!=='receita'){despLancGrupos[l.grupo]=(despLancGrupos[l.grupo]||0)+(l.valor||0);despLancTot+=(l.valor||0);}});
  const cmvLancRS=despLancGrupos['CMV']||0;
  const pessoalLancRS=(despLancGrupos['Mão-de-Obra']||0)+(despLancGrupos['Encargos Sociais']||0)+(despLancGrupos['Benefícios']||0);
  const outrasLancRS=despLancTot-cmvLancRS-pessoalLancRS;
  const lucroReal=faturamento-despLancTot;
  const margemReal=faturamento?lucroReal/faturamento*100:0;
  const mcRS=faturamento-custosVar;
  const mcPctMed=faturamento?mcRS/faturamento*100:0;
  const cmv=cmvPct*100;                                        // CMV teórico do cardápio (independe do faturamento)
  const ticket=vendas?faturamento/vendas:0;
  const lucro=mcRS-fixos;
  const dinheiroMesa=comissaoRS+taxaCartaoRS;
  const PE=equilibrioCalc(R,{faturamento,impostoRS,taxaCartaoRS,comissaoRS,fixosBase,folha,provisoesRS,cmv});
  return {receita:receitaEst,faturamento,custoTot:cmvRS,cmv,vendas,ticket,
    recIfood,recDireto,comissaoRS,impostoRS,taxaCartaoRS,custosVar,custosVarPct:faturamento?custosVar/faturamento*100:0,
    fixosBase,provisoesRS,folha,prol,fixos,fixosPct:faturamento?fixos/faturamento*100:0,
    mcRS,mcPctMed,mcTot:mcRS,lucro,margemLiq:faturamento?lucro/faturamento*100:0,
    dinheiroMesa,dinheiroMesaPct:faturamento?dinheiroMesa/faturamento*100:0,...PE,
    despLancGrupos,despLancTot,cmvLancRS,pessoalLancRS,outrasLancRS,lucroReal,margemReal};
}

