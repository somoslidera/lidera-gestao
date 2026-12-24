/* ===== CMV real a partir da Contagem física (#180) =====
   Contagens parciais do mesmo dia (por categoria ou armazém) somam numa contagem do dia; item contado em duas parciais vale a última;
   item "mantido" (não contado) entra pelo saldo do livro naquele dia. Contagem salva nos 3 primeiros dias do mês pode fechar o mês anterior
   (c.fechaMes='AAAA-MM'): ela passa a valer no último dia daquele mês. Regra provisória quando há contagem e registro do Controle de CMV
   no mesmo dia: a contagem física manda e o registro manual aparece como ajuste (d.regManual), sem entrar na conta. */
const CMV_FECHA_PADRAO='anterior';   // mês que a contagem dos 3 primeiros dias fecha, de início: 'anterior' ou 'atual'
const CMV_FECHA_DIAS=3;
function cmvUltimoDiaMes(ym){const p=ym.split('-');return ym+'-'+String(new Date(+p[0],+p[1],0).getDate()).padStart(2,'0');}
function cmvContData(c){return c.fechaMes?cmvUltimoDiaMes(c.fechaMes):c.data;}
/* chave do grupo "parciais do mesmo dia e armazém" (#407): usa a data efetiva (cmvContData), a mesma do CMV real. Parcial lançada no dia 1 depois de fechar o mês anterior fica num grupo à parte da que já fechava */
function cmvContChave(c){return cmvContData(c)+'|'+(c.arm||EST_ARM_PRINCIPAL);}
/* regra única de "parciais do mesmo dia": o item contado em duas parciais vale o da última (dup avisa), o "mantido" entra pelo livro.
   Usada pelo CMV real (cmvContagemDias) e pela lista da Contagem física (estContGrupos): as duas telas sempre batem. cs vem em ordem de hora */
function cmvContMescla(cs){const cont={},livro={},dup={};
  cs.forEach(c=>{const arm=c.arm||EST_ARM_PRINCIPAL;
    (c.itens||[]).forEach(x=>{const ch=arm+'|'+x.insumoId;if(cont[ch])dup[ch]=1;cont[ch]=x;});
    (c.naoContados||[]).forEach(x=>{if(x.trat!=='zerado')livro[arm+'|'+x.insumoId]=x;});});
  return {cont,livro,dup};}
let _cmvDiasMemo=null;   // só durante kpisHist (#412): os 13 meses do placar leem as mesmas contagens, calculadas uma vez
function cmvContagemDias(){if(_cmvDiasMemo)return _cmvDiasMemo;const por={};
  estContagens().forEach(c=>{if(!c||!c.data||!Array.isArray(c.itens))return;const k=cmvContData(c);(por[k]=por[k]||[]).push(c);});
  return Object.keys(por).sort().map(k=>{const cs=por[k].slice().sort((a,b)=>(a.em||'').localeCompare(b.em||''));
    const {cont,livro,dup}=cmvContMescla(cs);
    let valor=0,nC=0,nL=0;
    Object.keys(cont).forEach(ch=>{const x=cont[ch],ins=DB.insumos[x.insumoId];if(ins&&!ehInsumoCMV(ins))return;valor+=x.valorCont!=null?+x.valorCont||0:(+x.contado||0)*(ins?cmvCustoNaData(ins,k):0);nC++;});   // contagem antiga sem valorCont: custo do livro na data
    
    Object.keys(livro).forEach(ch=>{if(cont[ch])return;const x=livro[ch],ins=DB.insumos[x.insumoId];if(!ins||!ehInsumoCMV(ins))return;valor+=Math.max(0,+x.teorico||0)*cmvCustoNaData(ins,k);nL++;});
    return {data:k,valor:Math.round(valor*100)/100,nContados:nC,nLivro:nL,nDup:Object.keys(dup).length,parciais:cs.length,
      datas:cs.map(c=>c.data).filter((v,i,a)=>a.indexOf(v)===i),fechaMes:cs.some(c=>c.fechaMes),ids:cs.map(c=>c.id)};});}
function cmvRealFisico(R){const dias=cmvContagemDias();
  const fim=dias.filter(d=>d.data>R.de&&d.data<=R.ate).pop();if(!fim)return null;
  const ini=dias.filter(d=>d.data<=R.de&&d.data<fim.data).pop();if(!ini)return null;
  const a=cmvPeriodoAuto(ini.fechaMes?diasSoma(ini.data,1):ini.data,fim.data);
  const consumo=Math.round((ini.valor+a.compras-fim.valor)*100)/100;
  const reg=cmvRegsFechadas().find(r=>r.data===fim.data)||null;
  return {ok:true,fisico:true,pct:a.vendas>0?consumo/a.vendas*100:null,ei:ini.valor,co:a.compras,ef:fim.valor,ajuste:0,consumo,ve:a.vendas,
    de:R.de,ate:fim.data,cIni:ini.data,cFim:fim.data,n:1,regs:[],ini,fim,
    livro:ini.nLivro+fim.nLivro,regManual:reg?{data:reg.data,ef:reg.ef,dif:Math.round((reg.ef-fim.valor)*100)/100}:null};}
/* o que fica logo depois do período (contagem ou registro) e está contando para o mês seguinte */
function cmvRealDepois(R){const lim=diasSoma(R.ate,5);const c=[];
  estContagens().forEach(x=>{if(x&&x.data&&!x.fechaMes&&x.data>R.ate&&x.data<=lim)c.push({data:x.data,id:x.id,tipo:'contagem'});});
  cmvRegsFechadas().forEach(r=>{if(r.data>R.ate&&r.data<=lim)c.push({data:r.data,id:r.id,tipo:'registro'});});
  c.sort((a,b)=>a.data.localeCompare(b.data));return c[0]||null;}
function cmvRealDetalhe(R){const fis=cmvRealFisico(R);if(fis)return fis;const d=cmvRealDetalheReg(R);if(!d.ok){const dp=cmvRealDepois(R);if(dp){d.depois=dp;d.R=R;}}return d;}
function cmvRealDetalheReg(R){const todas=(DB.cmvRegistros||[]).filter(r=>r&&r.data).map(cmvRegCalc).sort((a,b)=>a.data.localeCompare(b.data));
  const fech=todas.filter(r=>!r.aberta);const regs=fech.filter(r=>r.data>=R.de&&r.data<=R.ate);
  if(regs.length){const pri=regs[0],ult=regs[regs.length-1];const ant=fech.filter(r=>r.data<pri.data).pop()||null;
    const consumo=regs.reduce((s,r)=>s+(r.cmvRS||0),0),co=regs.reduce((s,r)=>s+(r.co||0),0),ve=regs.reduce((s,r)=>s+(r.ve||0),0);
    // contagens que não emendam (o estoque inicial de uma ≠ o final da anterior): a diferença aparece numa linha própria, para a soma bater
    const ajuste=Math.round((consumo-(pri.ei+co-ult.ef))*100)/100;
    const de=pri.de||(ant?diasSoma(ant.data,1):'');
    return {ok:true,pct:ve>0?consumo/ve*100:null,ei:pri.ei,co,ef:ult.ef,ajuste,consumo,ve,de,ate:ult.data,cIni:ant?ant.data:'',cFim:ult.data,n:regs.length,regs};}
  const aberta=todas.filter(r=>r.aberta&&(r.de||r.data)<=R.ate&&r.data>=diasSoma(R.de,-1)).pop()||null;   // contagem inicial salva, à espera da final
  const ultF=fech.filter(r=>r.data<R.de).pop()||null;
  const ultimo=ultF?{pct:ultF.pct,de:ultF.de||'',ate:ultF.data}:null;
  if(aberta)return {ok:false,falta:'final',ini:aberta.de||aberta.data,eiAberta:aberta.ei,ultimo};
  if(ultF)return {ok:false,falta:'final',ini:ultF.data,ultimo};
  return {ok:false,falta:'duas',ultimo:null};}
/* CMV real do período fechado mais recente (#180): últimos 12 meses fechados, o primeiro com as duas pontas. Mesma cmvRealDetalhe do Dashboard e do Controle de CMV */
function cmvRealUltimoFechado(){const h=hojeISO();let a=+h.slice(0,4),m=+h.slice(5,7);
  for(let k=0;k<12;k++){m--;if(m<1){m=12;a--;}const ym=a+'-'+String(m).padStart(2,'0');const R={de:ym+'-01',ate:cmvUltimoDiaMes(ym)};const d=cmvRealDetalhe(R);if(d.ok)return Object.assign({},d,{R,ym});}
  return null;}
function cmvRealPeriodo(R){const d=cmvRealDetalhe(R);return d.ok?d.pct:null;}
/* frase curta do período do CMV real: "01/11 a 30/11" e de qual contagem a qual */
function cmvRealPerTxt(d){return (d.de?ddmm(d.de)+' a ':'até ')+ddmm(d.ate);}
function cmvRealContTxt(d){return d.cIni?`contagem de ${ddmm(d.cIni)} → contagem de ${ddmm(d.cFim)}`:`estoque inicial informado → contagem de ${ddmm(d.cFim)}`;}
function cmvRealDepoisTxt(d){const mes=x=>MESES_PT[+x.slice(5,7)-1].toLowerCase();
  return `A ${d.depois.tipo==='contagem'?'contagem':'fechamento'} de ${ddmm(d.depois.data)} está contando para ${mes(d.depois.data)}; usar para fechar ${mes(d.R.ate)}?`;}
function cmvRealFaltaTxt(d){if(d.depois)return cmvRealDepoisTxt(d);return d.falta==='duas'?'Faltam as duas contagens (inicial e de fechamento) para calcular o CMV real.'
  :`Falta a contagem de fechamento: a inicial é a de ${fmtDataBR(d.ini)}. Sem ela o CMV real deste período não é calculado.`;}
function cmvLancPeriodo(R){const ls=(DB.lancamentos||[]).filter(l=>l.data>=R.de&&l.data<=R.ate);
  const cmv=ls.filter(l=>l.grupo==='CMV').reduce((s,l)=>s+(l.valor||0),0);
  const rec=ls.filter(l=>grupoTipo(l.grupo)==='receita').reduce((s,l)=>s+(l.valor||0),0);
  return cmv>0?{pct:rec>0?cmv/rec*100:null,cmvRS:cmv,rec}:null;}
