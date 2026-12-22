/* ===================== DASHBOARD do dono =====================
   Responde, nesta ordem: quanto vendi, quanto sobrou, para onde foi o dinheiro, quanto preciso vender
   para empatar, como está o caixa, como anda o CMV e o cardápio, e o que fazer agora.
   Tudo em cima dos lançamentos do período (real), com o cadastro (custos fixos, folha, fichas) como apoio. */
function periodoAnterior(R){const d=new Date(R.de+'T12:00:00'),a=new Date(R.ate+'T12:00:00');const iso=x=>x.toISOString().slice(0,10);
  const fimMes=new Date(a.getFullYear(),a.getMonth()+1,0).getDate()===a.getDate();
  if(d.getDate()===1&&fimMes){const nm=R.nm||1;const d2=new Date(d.getFullYear(),d.getMonth()-nm,1),a2=new Date(d.getFullYear(),d.getMonth(),0);return {de:iso(d2),ate:iso(a2),nm};}
  const dias=Math.round((a-d)/86400000)+1;const a2=new Date(d);a2.setDate(a2.getDate()-1);const d2=new Date(a2);d2.setDate(d2.getDate()-dias+1);return {de:iso(d2),ate:iso(a2),nm:R.nm||1};}
function diasPeriodo(R){return Math.max(1,Math.round((new Date(R.ate+'T12:00:00')-new Date(R.de+'T12:00:00'))/86400000)+1);}
function diasDecorridos(R){const h=hojeISO();if(h<R.de)return 0;if(h>R.ate)return diasPeriodo(R);return Math.round((new Date(h+'T12:00:00')-new Date(R.de+'T12:00:00'))/86400000)+1;}
/* centros de custo PLL no período (mesma régua do DRE), a partir dos lançamentos + taxa das bandeiras calculada */
function dashCentros(R){const ls=(DB.lancamentos||[]).filter(l=>l.data>=R.de&&l.data<=R.ate);const rec=ls.filter(l=>grupoTipo(l.grupo)==='receita').reduce((s,l)=>s+(l.valor||0),0);
  const alvo=DB.cmvAlvo||30;const cs=reguaCentros().map(c=>Object.assign({},c,{total:0}));const m={};cs.forEach(c=>m[c.id]=c);m.cmv.max=alvo;
  ls.forEach(l=>{if(grupoTipo(l.grupo)==='receita')return;m[dreCentroDe(l.grupo,l.sub)].total+=(l.valor||0);});
  contasAbertas(R.de,R.ate).forEach(x=>{m[dreCentroDe(x.grupo,x.sub)].total+=(+x.valor||0);});
  const tx=taxasRecebimento(ls);if(tx.total>0)m.taxas.total+=tx.total;
  const desp=cs.reduce((s,c)=>s+c.total,0);const lucro=rec-desp;
  cs.forEach(c=>{c.pct=rec>0?c.total/rec*100:0;c.estouro=rec>0&&c.max!=null&&c.pct>c.max;c.abaixo=rec>0&&c.min!=null&&c.total>0&&c.pct<c.min;});
  return {rec,desp,lucro,lucroPct:rec>0?lucro/rec*100:0,cs};}
function dashMesVals(ym){const ls=lancMes(ym);let rec=0,desp=0;ls.forEach(l=>{if(grupoTipo(l.grupo)==='receita')rec+=(l.valor||0);else desp+=(l.valor||0);});
  const tx=taxasRecebimento(ls);desp+=tx.total||0;contasAbertasMes(ym).forEach(x=>{desp+=(+x.valor||0);});return {rec,desp};}
function dashMeses(R,n){const out=[];const a=new Date(R.ate+'T12:00:00');
  for(let i=n-1;i>=0;i--){const d=new Date(a.getFullYear(),a.getMonth()-i,1);const ym=d.toISOString().slice(0,7);const {rec,desp}=dashMesVals(ym);out.push({ym,label:['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][d.getMonth()]+(d.getMonth()===0||i===n-1?'/'+String(d.getFullYear()).slice(2):''),rec,desp,res:rec-desp});}
  return out;}
function dashCaixa(){const h=hojeISO(),em7=diasSoma(h,7);const cp=(DB.fin.contasPagar||[]).filter(x=>!x.pago),cr=(DB.fin.contasReceber||[]).filter(x=>!x.recebido);
  const soma=a=>a.reduce((s,x)=>s+(+x.valor||0),0);
  return {saldo:saldoContas(),vencidas:cp.filter(x=>x.vencimento&&x.vencimento<h),pagar7:cp.filter(x=>x.vencimento&&x.vencimento>=h&&x.vencimento<=em7),receber7:cr.filter(x=>x.vencimento&&x.vencimento>=h&&x.vencimento<=em7),pagarTot:soma(cp),receberTot:soma(cr),soma,
    proximos:cp.slice().sort((a,b)=>(a.vencimento||'').localeCompare(b.vencimento||'')).slice(0,6)};}
/* ===== Comparar com (#74): só Faturamento, CMV %, Lucro e Ticket, sem mudar o cálculo do período atual ===== */
const MESES_CURTOS=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function isoAnoMenos(iso,fim){const y=+iso.slice(0,4),m=+iso.slice(5,7),d=+iso.slice(8,10);const ld=new Date(y-1,m,0).getDate();
  const dd=fim&&d===new Date(y,m,0).getDate()?ld:Math.min(d,ld);return (y-1)+'-'+String(m).padStart(2,'0')+'-'+String(dd).padStart(2,'0');}
/* período de comparação: "anterior" = mesmo tamanho, logo antes (periodoAnterior); "ano" = as mesmas datas um ano antes.
   Período em andamento (hoje dentro dele): compara os mesmos dias decorridos (1º a hoje × 1º ao mesmo dia), senão o mês que mal começou perde de lavada do mês fechado. */
function periodoComparado(R,modo){if(!modo||modo==='nada')return null;
  const B=modo==='ano'?{de:isoAnoMenos(R.de),ate:isoAnoMenos(R.ate,true),nm:R.nm}:periodoAnterior(R);
  const h=hojeISO();B.parcial=false;
  if(h>=R.de&&h<R.ate){const ate2=diasSoma(B.de,diasDecorridos(R)-1);if(ate2<B.ate){B.ate=ate2;B.parcial=true;}}
  const fimMes=iso=>+iso.slice(8,10)===new Date(+iso.slice(0,4),+iso.slice(5,7),0).getDate();const yy=iso=>iso.slice(2,4);
  const mes=iso=>MESES_CURTOS[+iso.slice(5,7)-1];
  B.rot=B.de.slice(8,10)==='01'&&fimMes(B.ate)?(B.de.slice(0,7)===B.ate.slice(0,7)?mes(B.de)+'/'+yy(B.de):mes(B.de)+(yy(B.de)!==yy(B.ate)?'/'+yy(B.de):'')+'–'+mes(B.ate)+'/'+yy(B.ate))
    :(B.de===B.ate?ddmm(B.de):ddmm(B.de)+' a '+ddmm(B.ate))+(yy(B.ate)!==yy(R.ate)?'/'+yy(B.ate):'');   // ano só quando muda
  B.tit=(modo==='ano'?'Mesmo período do ano anterior':'Período anterior')+': '+fmtDataBR(B.de)+' a '+fmtDataBR(B.ate)+(B.parcial?' (os mesmos dias já decorridos no período atual)':'');
  return B;}
function dashPratos(R){return estBaixas().filter(b=>b.data>=R.de&&b.data<=R.ate).reduce((s,b)=>s+(b.pratos||0),0);}
/* os 4 números que comparam, pelas mesmas funções do período atual (dashCentros = DRE) */
function dashCmpDados(R){const cen=dashCentros(R);const cr=cmvRealPeriodo(R),cl=cmvLancPeriodo(R);const pratos=dashPratos(R);
  return {fat:cen.rec,lucro:cen.lucro,temMov:cen.rec>0||cen.desp>0,cmvReal:cr,cmvLanc:cl&&cl.pct!=null?cl.pct:null,ticket:pratos>0&&cen.rec>0?cen.rec/pratos:null};}
/* variação: seta pelo sentido, cor pelo papel do indicador (CMV subir é ruim). base null = "sem base" */
function dashVar(atual,base,o){o=o||{};
  if(base==null||atual==null)return `<span class="dsh-sembase" title="${esc(o.semTit||'Sem dado no período de comparação')}">sem base</span>`;
  const dif=atual-base,dir=Math.abs(dif)<0.005?0:dif>0?1:-1;const cls=dir===0?'igual':((dir>0)!==!!o.menorMelhor?'bom':'ruim');
  const txt=o.pp?fmtN(Math.abs(dif),1)+' p.p.':base!==0?fmtN(Math.abs(dif/Math.abs(base)*100),1)+'%':'';
  const seta=dir>0?'▲':dir<0?'▼':'=';
  return `<span class="dsh-var ${cls}">${seta}${txt?' '+txt:''}</span>`+(o.brl?` <b class="dsh-var-rs">${dif>=0?'+':'−'}${fmtMil(Math.abs(dif))}</b>`:'');}
function fmtMil(v){const a=Math.abs(v);if(a>=1e6)return (v<0?'-':'')+'R$ '+fmtN(a/1e6,1)+' mi';if(a>=1000)return (v<0?'-':'')+'R$ '+fmtN(a/1000,a>=100000?0:1)+' mil';return fmtBRL(v);}
/* sparkline (linha + área) usada nos KPIs */
function dashSpark(vals,W,H,cor){W=W||120;H=H||34;const n=vals.length;if(n<2)return '';const max=Math.max(1,...vals),min=0;const x=i=>2+i*((W-4)/(n-1)),y=v=>H-3-((v-min)/(max-min||1))*(H-8);
  const pts=vals.map((v,i)=>`${x(i).toFixed(1)},${y(v).toFixed(1)}`);const id='sp'+Math.random().toString(36).slice(2,7);
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cor}" stop-opacity=".28"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></linearGradient></defs><path d="M${pts[0]} L${pts.join(' L')} L${x(n-1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z" fill="url(#${id})"/><polyline points="${pts.join(' ')}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(n-1).toFixed(1)}" cy="${y(vals[n-1]).toFixed(1)}" r="3" fill="${cor}"/></svg>`;}
/* barra "bullet": valor × meta, com marcador da meta */
function dashBullet(val,meta,cor,extra,dica){const esc_=Math.max(val,meta,extra||0)*1.15||1;const w=clamp(val/esc_*100,0,100),m=clamp(meta/esc_*100,0,100);
  return `<div class="dsh-bullet"${dica?' '+dicaAlvo(dica.txt,dica.t):''}><i style="width:${w}%;background:${cor}"></i><s style="left:${m}%"></s>${extra!=null?`<u style="left:${clamp(extra/esc_*100,0,100)}%"></u>`:''}</div>`;}
/* textos das dicas dos gráficos (#376): mês por extenso e a diferença contra o período comparado */
const MESES_EXT=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function dashMesExt(ym){return MESES_EXT[+ym.slice(5,7)-1]+' de '+ym.slice(0,4);}
function dashDifTxt(a,b,o){o=o||{};if(a==null||b==null)return '';const d=a-b,sg=d>=0.005?'+':d<=-0.005?'−':'';
  if(o.pp)return `Diferença: ${sg}${fmtN(Math.abs(d),1)} p.p.`;
  return `Diferença: ${sg}${fmtBRL(Math.abs(d))}${b?` (${sg}${fmtN(Math.abs(d/b*100),1)}%)`:''}`;}
/* arco do ponto de equilíbrio */
function dashArc(pct,cor){const r=78,cx=100,cy=100,len=Math.PI*r;const p=clamp(pct,0,100)/100;
  return `<svg viewBox="0 0 200 108" class="dsh-arc"><path d="M${cx-r} ${cy} A${r} ${r} 0 0 1 ${cx+r} ${cy}" fill="none" stroke="var(--line)" stroke-width="14" stroke-linecap="round"/><path d="M${cx-r} ${cy} A${r} ${r} 0 0 1 ${cx+r} ${cy}" fill="none" stroke="${cor}" stroke-width="14" stroke-linecap="round" stroke-dasharray="${(len*p).toFixed(1)} ${len.toFixed(1)}"/><text x="100" y="88" text-anchor="middle" font-family="var(--font-num)" style="font-variant-numeric:tabular-nums" font-weight="700" font-size="34" fill="${cor}">${fmtN(Math.min(pct,999),pct>=100?0:1)}%</text><text x="100" y="104" text-anchor="middle" font-size="10.5" fill="var(--soft)">da meta do período</text></svg>`;}
/* barras dos últimos meses, com eixo e grade, no tamanho real do quadro */
function dashSvgMeses(ms,W,H){W=W||520;H=H||200;const fs=clamp(Math.round(H/17),10,12.5),axL=Math.min(56,W*0.13),pad=8,top=fs+12,base=H-fs-8;
  const max0=Math.max(1,...ms.map(x=>Math.max(x.rec,x.desp,x.cmp?x.cmp.rec:0,x.cmp?x.cmp.desp:0)));const step=Math.pow(10,Math.floor(Math.log10(max0)));const nice=Math.ceil(max0/(step/2))*(step/2);const max=nice||1;
  const slot=(W-axL-pad)/ms.length,bw=Math.min(slot*0.32,54);const y=v=>base-(v/max)*(base-top);const x=i=>axL+i*slot+slot/2;
  const grade=[0,.5,1].map(f=>`<line x1="${axL}" x2="${W-pad}" y1="${y(max*f).toFixed(1)}" y2="${y(max*f).toFixed(1)}" stroke="var(--line)" stroke-dasharray="${f?'3 4':'0'}"/><text x="${axL-6}" y="${(y(max*f)+3.5).toFixed(1)}" text-anchor="end" font-size="${fs-1.5}" fill="var(--soft)">${f?fmtMil(max*f).replace('R$ ',''):'0'}</text>`).join('');
  const fant=(xx,v,cor,tit)=>`<rect class="dsh-fantasma" x="${xx.toFixed(1)}" y="${y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0,base-y(v)).toFixed(1)}" rx="4" fill="${cor}" opacity=".22" ${tit}></rect>`;
  const barras=ms.map((m,i)=>{const atual=i===ms.length-1,c=m.cmp,dc=m.dc||(c?{rec:c.rec,desp:c.desp,ext:dashMesExt((+m.ym.slice(0,4)-1)+m.ym.slice(4))}:null);
    const ext=dashMesExt(m.ym),res=`Resultado do mês: ${m.res>=0?'+':'−'}${fmtBRL(Math.abs(m.res))}`;
    const linhas=(v,vc)=>[`${ext}: ${fmtBRL(v)}`].concat(dc?[`${dc.ext}: ${fmtBRL(vc)}`,dashDifTxt(v,vc)]:[]);
    const tR=dicaAlvo(linhas(m.rec,dc&&dc.rec).concat(res).join('\n'),'Receita · '+ext),
      tD=dicaAlvo(linhas(m.desp,dc&&dc.desp).concat(m.rec>0?[`${fmtN(m.desp/m.rec*100,1)}% da receita do mês`]:[],res).join('\n'),'Despesas · '+ext);
    return `<g>${c?fant(x(i)-bw-1.5-bw*.3,c.rec,'var(--navy)',tR.replace('tabindex="0"','tabindex="-1"'))+fant(x(i)+1.5+bw*.3,c.desp,'var(--gold)',tD.replace('tabindex="0"','tabindex="-1"')):''}<rect x="${(x(i)-bw-1.5).toFixed(1)}" y="${y(m.rec).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0,base-y(m.rec)).toFixed(1)}" rx="4" fill="var(--navy)" opacity="${atual?1:.55}" ${tR}></rect><rect x="${(x(i)+1.5).toFixed(1)}" y="${y(m.desp).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0,base-y(m.desp)).toFixed(1)}" rx="4" fill="var(--gold)" opacity="${atual?1:.55}" ${tD}></rect><text x="${x(i).toFixed(1)}" y="${H-2}" text-anchor="middle" font-size="${fs}" font-weight="${atual?700:500}" fill="${atual?'var(--ink)':'var(--soft)'}">${m.label}</text>${m.rec||m.desp?`<text x="${x(i).toFixed(1)}" y="${(Math.min(y(m.rec),y(m.desp))-5).toFixed(1)}" text-anchor="middle" font-size="${fs-1}" font-weight="700" fill="${m.res>=0?'var(--green)':'var(--red)'}">${m.res>=0?'+':'−'}${fmtMil(Math.abs(m.res)).replace('R$ ','')}</text>`:''}</g>`;}).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:100%;display:block">${grade}${barras}</svg>`;}
/* três barras de CMV contra a meta */
function dashCmvBars(itens,meta,W,H){W=W||300;H=H||180;const fs=clamp(Math.round(H/15),10,12.5);const top=fs*2+10,base=H-fs-10;const max=Math.max(meta,...itens.map(i=>Math.max(i.v||0,i.ant||0)))*1.18||1;
  const slot=W/itens.length,bw=Math.min(slot*0.46,60);const y=v=>base-(v/max)*(base-top);const x=i=>i*slot+slot/2;const ym=y(meta);
  const barras=itens.map((it,i)=>{const cor=it.v!=null?cmvCorRef(it.v):'var(--line)';const ln=[`${it.perRot?it.perRot+': ':''}${it.v!=null?fmtPct(it.v):(it.semTxt||'sem dado')}`];
    if(it.cmpRot)ln.push(`${it.cmpExt||it.cmpRot}: ${it.ant!=null?fmtPct(it.ant):'sem base'}`,dashDifTxt(it.v,it.ant,{pp:true}));else if(it.semCmp)ln.push(it.semCmp);
    ln.push(`Meta: até ${fmtPct(meta)}`+(it.v!=null?(it.v<=meta?' (dentro da meta)':` (${fmtN(it.v-meta,1)} p.p. acima)`):''));
    const tit=dicaAlvo(ln.filter(Boolean).join('\n'),'CMV '+it.n.toLowerCase());
    const fant=it.ant!=null?`<rect class="dsh-fantasma" x="${(x(i)-bw/2+bw*.28).toFixed(1)}" y="${y(it.ant).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0,base-y(it.ant)).toFixed(1)}" rx="6" fill="var(--soft)" opacity=".3" ${tit.replace('tabindex="0"','tabindex="-1"')}></rect>`:'';
    return `<g>${fant}${it.v!=null?`<rect x="${(x(i)-bw/2).toFixed(1)}" y="${y(it.v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0,base-y(it.v)).toFixed(1)}" rx="6" fill="${cor}" opacity=".9" ${tit}></rect>`:`<rect x="${(x(i)-bw/2).toFixed(1)}" y="${y(meta*0.6).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base-y(meta*0.6)).toFixed(1)}" rx="6" fill="none" stroke="var(--line)" stroke-dasharray="4 4" ${tit}/>`}<text x="${x(i).toFixed(1)}" y="${(it.v!=null?y(it.v):y(meta*0.6))-6}" text-anchor="middle" font-family="var(--font-num)" style="font-variant-numeric:tabular-nums" font-weight="700" font-size="${fs+6}" fill="${it.v!=null?cor:'var(--soft)'}">${it.v!=null?fmtPct(it.v):'—'}</text><text x="${x(i).toFixed(1)}" y="${H-1}" text-anchor="middle" font-size="${fs}" fill="var(--muted)">${it.n}</text></g>`;}).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:100%;display:block"><line x1="0" x2="${W}" y1="${ym.toFixed(1)}" y2="${ym.toFixed(1)}" stroke="var(--ink)" stroke-width="1.2" stroke-dasharray="5 4" opacity=".55"/>${barras}</svg>`;}
/* linha do CMV real no card (#151): o período (de qual contagem a qual) e a conta aberta no title; sem as duas contagens, o que falta */
function dashCmvRealLinha(d){const V=podeVerValores();
  if(d.ok){const conta=`CMV real de ${fmtDataBR(d.de)||'—'} a ${fmtDataBR(d.ate)} (${cmvRealContTxt(d)})`+(d.fisico&&d.livro?`; ${d.livro} itens pelo livro, não contados`:'')+(V?`: estoque inicial ${fmtBRL(d.ei)} + compras ${fmtBRL(d.co)} − estoque final ${fmtBRL(d.ef)}${Math.abs(d.ajuste)>=0.01?` ${d.ajuste>0?'+':'−'} ajuste entre contagens ${fmtBRL(Math.abs(d.ajuste))}`:''} = consumo ${fmtBRL(d.consumo)} ÷ faturamento ${fmtBRL(d.ve)}`:'');
    return `<div class="dsh-cmv-real" data-cmv-real="ok" title="${esc(conta)}">Real de <b>${d.de===d.ate?ddmm(d.ate):cmvRealPerTxt(d)}</b> · ${d.cIni?`contagens ${ddmm(d.cIni)} → ${ddmm(d.cFim)}`:`até a contagem de ${ddmm(d.cFim)}`}</div>`;}
  const txt=d.depois?cmvRealDepoisTxt(d):d.falta==='duas'?'Real: faltam as duas contagens':`Real: falta a contagem de fechamento (inicial ${ddmm(d.ini)})`;
  return `<div class="dsh-cmv-real falta" data-cmv-real="falta" title="${esc(cmvRealFaltaTxt(d)+(d.ultimo&&d.ultimo.pct!=null?` Último CMV real fechado: ${fmtPct(d.ultimo.pct)}, ${d.ultimo.de?ddmm(d.ultimo.de)+' a ':'até '}${ddmm(d.ultimo.ate)}.`:''))}">${icoWarn}<span>${txt}${d.ultimo&&d.ultimo.pct!=null?` · último: <b>${fmtPct(d.ultimo.pct)}</b> até ${ddmm(d.ultimo.ate)}`:''}</span></div>`;}
/* Meta Piso pelo ponto de equilíbrio (#400): cada pessoa escolhe no card da Meta de onde vem a Meta Piso: 'manual' (Parâmetros ›
   Metas, o padrão) ou 'eq' (equilíbrio do período com o CMV do último mês fechado). Escolha por usuário e aparelho, nunca no banco. */
/* metas do card arredondadas para cima (pedido do Founder, 15/12): R$ 1.000 a partir de R$ 10 mil, R$ 100 abaixo; meta proporcional
   ao período e equilíbrio não ficam "quebrados" */
const fmtMeta=v=>'R$\u00a0'+Math.round(v||0).toLocaleString('pt-BR');
function metaArred(v){if(!(v>0))return v;const p=v>=10000?1000:100;return Math.ceil(v/p-1e-9)*p;}
function metaBaseChave(){return 'flow_meta_base_'+String((PERFIL&&PERFIL.id)||DONO_UID||'local');}
function metaBaseModo(){try{return localStorage.getItem(metaBaseChave())==='eq'?'eq':'manual';}catch(e){return 'manual';}}
function metaBaseSet(v){try{if(v==='eq')localStorage.setItem(metaBaseChave(),'eq');else localStorage.removeItem(metaBaseChave());}catch(e){}if(current==='dashboard')viewDashboard();}
function metaBaseAltHTML(modo,extra){return `<div class="dsh-mb-alt no-print"><span>Meta Piso</span><div class="visoes" role="group" aria-label="De onde vem a Meta Piso">${[['manual','Manual'],['eq','Equilíbrio']].map(([k,l])=>`<button type="button" class="${modo===k?'on':''}" aria-pressed="${modo===k}" data-mb="${k}" onclick="metaBaseSet('${k}')">${l}</button>`).join('')}</div>${extra||''}</div>`;}
const PE_TXT_SEM_FIXOS='Nenhuma despesa fixa encontrada no período (lançamentos, contas a pagar, folha ou custos fixos). Registre as despesas para o Flow calcular quanto você precisa vender.';
const PE_TXT_SEM_MARGEM='A margem de contribuição está zerada ou negativa: CMV, impostos, taxas e comissões consomem toda a receita.';
const PE_FONTE_NOME={real:'CMV real',lanc:'CMV lançado',teorico:'CMV teórico das fichas',manual:'CMV digitado em Parâmetros'};
/* o último mês fechado antes do último mês do período (Mês atual → mês anterior); CMV real dele (com contagem), senão o lançado;
   sem os dois, a mesma fonte do card do ponto de equilíbrio (t, do totaisGerais) */
function metaBaseEquilibrio(R,t){const h=hojeISO(),ref=(R.ate<h?R.ate:h);let a=+ref.slice(0,4),m=+ref.slice(5,7)-1;if(m<1){m=12;a--;}
  const ym=a+'-'+String(m).padStart(2,'0'),Rm={de:ym+'-01',ate:cmvUltimoDiaMes(ym)};const mes=MESES_EXT[m-1]+' de '+a;
  let cmvUsar=null;const d=cmvRealDetalhe(Rm);
  if(d.ok&&d.pct!=null)cmvUsar={pct:d.pct,fonte:'real'};else{const cl=cmvLancPeriodo(Rm);if(cl&&cl.pct!=null)cmvUsar={pct:cl.pct,fonte:'lanc'};}
  const e=cmvUsar?equilibrioCalc(R,t,cmvUsar):t;const ok=isFinite(e.faturamentoEq)&&e.faturamentoEq>0;
  const curto=MESES_CURTOS[m-1]+'/'+String(a).slice(2),fonteCurta=cmvUsar?(cmvUsar.fonte==='real'?'CMV real ':'CMV lançado ')+curto:({real:'CMV real',lanc:'CMV lançado',teorico:'CMV teórico',manual:'CMV digitado'}[e.cmvEqFonteUsada]||'CMV')+' do período';
  const cmvTxt=cmvUsar?`${PE_FONTE_NOME[cmvUsar.fonte]} de ${mes}`:`${PE_FONTE_NOME[e.cmvEqFonteUsada]||'CMV'} do período (sem CMV real nem lançado em ${mes}, vale a fonte do ponto de equilíbrio)`;
  return {valor:ok?e.faturamentoEq:0,ok,semFixos:e.peSemFixos,msg:ok?'':e.peSemFixos?PE_TXT_SEM_FIXOS:PE_TXT_SEM_MARGEM,ym,mesFechado:!!cmvUsar,fonteCurta,fonte:cmvUsar?cmvUsar.fonte:e.cmvEqFonteUsada,cmvTxt,
    fixos:e.fixosPE,varPct:e.varPctEq,cmvPct:e.cmvEqPct,impostosPct:e.impostosPct,taxasPct:e.taxasPct,comissaoPct:e.comissaoPct,
    conta:`Despesas fixas do período ${fmtBRL(e.fixosPE)} ÷ (1 − variáveis ${fmtPct(e.varPctEq)})${ok?' = '+fmtBRL(e.faturamentoEq)+' → meta '+fmtBRL(metaArred(e.faturamentoEq))+' (arredondada para cima)':''}\nVariáveis: CMV ${fmtPct(e.cmvEqPct)} + impostos ${fmtPct(e.impostosPct)} + taxas ${fmtPct(e.taxasPct)} + comissões ${fmtPct(e.comissaoPct)}\nCMV usado: ${cmvTxt}`};}
function viewDashboard(){
  $('#topActions').innerHTML=periodoSeletor({dash:true});
  const R=periodoRange();const t=totaisGerais(R);
  const despMes=(DB.desperdicios||[]).filter(d=>d.data>=R.de&&d.data<=R.ate).reduce((s,d)=>s+(d.custoTotal||0),0);
  const cmvTeorico=t.cmv,cmvRD=cmvRealDetalhe(R),cmvRealP=cmvRD.ok?cmvRD.pct:null,cmvLancO=cmvLancPeriodo(R),cmvLanc=cmvLancO&&cmvLancO.pct!=null?cmvLancO.pct:null;
  const cmvRef=cmvRealP!=null?cmvRealP:cmvLanc;const cmvHead=cmvRef!=null?cmvRef:cmvTeorico;const cmvGap=cmvRef!=null?cmvRef-cmvTeorico:null;const cmvMeta=cmvAlvoRef();
  const cen=dashCentros(R);const meses=dashMeses(R,6);const temHist=meses.some(m=>m.rec||m.desp);
  const dias=diasPeriodo(R),decorr=diasDecorridos(R)||dias;const porDia=t.faturamento/decorr;
  const pratosVend=estBaixas().filter(b=>b.data>=R.de&&b.data<=R.ate).reduce((s,b)=>s+(b.pratos||0),0);
  // ponto de equilíbrio
  const pe=t.faturamentoEq,peOk=isFinite(pe)&&pe>0;const gpct=peOk?t.faturamento/pe*100:0;const falta=peOk?pe-t.faturamento:0;
  const peDia=peOk?pe/dias:0;const ritmoDias=peOk&&porDia>0?pe/porDia:Infinity;const peCor=gpct>=100?'var(--green)':gpct>=80?'var(--amber)':'var(--red)';
  const peTxt=!peOk?(t.peSemFixos?PE_TXT_SEM_FIXOS:t.faturamento<=0?'Sem receita no período: lance as vendas para o Flow medir o CMV, os impostos e as taxas e calcular quanto precisa vender.':PE_TXT_SEM_MARGEM)
    :gpct>=100?`Cada real vendido daqui em diante deixa cerca de <b>${fmtPct(t.mcPctEq)}</b> de margem.`
    :decorr<dias&&porDia>0?`No ritmo atual (${fmtBRL(porDia)}/dia) o empate chega no <b>dia ${Math.ceil(ritmoDias)}</b>${ritmoDias>dias?', depois do fim do período':''}.`
    :`Faltou vender <b>${fmtBRL(falta)}</b> para pagar todas as contas do período.`;
  // Comparar com (#74): os números do período atual não mudam; só ganham a variação contra o período escolhido
  const B=periodoComparado(R,periodoComparar);let cmp=null;
  if(B){const b=dashCmpDados(B);const sem=`Sem lançamentos de ${fmtDataBR(B.de)} a ${fmtDataBR(B.ate)} para comparar`;
    const ticket=pratosVend>0&&t.faturamento>0?t.faturamento/pratosVend:null;
    const cmvFonte=cmvRealP!=null?'real':cmvLanc!=null?'lançado':null;const cmvAt=cmvFonte==='real'?cmvRealP:cmvLanc,cmvB=cmvFonte==='real'?b.cmvReal:cmvFonte?b.cmvLanc:null;
    // meses do mesmo período um ano antes, atrás das barras dos últimos 6 meses
    if(periodoComparar==='anterior')meses.forEach((m,i)=>{const d=new Date(+m.ym.slice(0,4),+m.ym.slice(5,7)-2,1),ymA=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');const v=i>0?meses[i-1]:dashMesVals(ymA);m.dc={rec:v.rec,desp:v.desp,ext:dashMesExt(ymA)};});   // só na dica (#376)
    if(periodoComparar==='ano')meses.forEach(m=>{const ymA=(+m.ym.slice(0,4)-1)+m.ym.slice(4);const v=dashMesVals(ymA);m.cmp={rec:v.rec,desp:v.desp,label:MESES_CURTOS[+m.ym.slice(5,7)-1]+'/'+ymA.slice(2,4)};});
    const vs=`<span class="dsh-vs" title="${esc(B.tit)}">vs ${B.rot}</span>`;
    cmp={B,vs,cmvFonte,
      fat:dashVar(t.faturamento,b.fat>0?b.fat:null,{brl:true,semTit:sem}),
      lucro:dashVar(cen.lucro,b.temMov?b.lucro:null,{brl:true,semTit:sem}),
      ticket:ticket!=null?`Ticket <b>${fmtBRL(ticket)}</b> ${dashVar(ticket,b.ticket,{semTit:'Sem pratos baixados (Baixa por vendas) no período de comparação'})}`:`Ticket <b>—</b> <span class="dsh-sembase" title="Ticket = faturamento ÷ pratos baixados (Baixa por vendas). Sem pratos baixados no período.">sem pratos baixados</span>`,
      cmv:cmvFonte?`CMV ${cmvFonte} <b>${fmtPct(cmvAt)}</b> ${dashVar(cmvAt,cmvB,{pp:true,menorMelhor:true,semTit:'Sem CMV '+cmvFonte+' no período de comparação'})}`:`CMV <b>—</b> <span class="dsh-sembase">sem contagem nem compra lançada</span>`,
      cmvReal:b.cmvReal,cmvLanc:b.cmvLanc,fatB:b.fat,lucroB:b.lucro,ext:(periodoComparar==='ano'?'Ano anterior':'Período anterior')+' ('+(B.de===B.ate?fmtDataBR(B.de):fmtDataBR(B.de)+' a '+fmtDataBR(B.ate))+')'};}
  // meta de faturamento do período (Parâmetros › Metas); mês de hoje sem meta repete a do anterior (#136)
  if(metasRepetirMesAtual())save();const MT0=metaPeriodo(R);
  // Meta Piso: a digitada (Manual) ou o equilíbrio do período com o CMV do último mês fechado (#400), escolha de cada pessoa
  const mbModo=metaBaseModo(),EQ=mbModo==='eq'?metaBaseEquilibrio(R,t):null;const MT=Object.assign({},MT0,EQ?{minimo:EQ.valor}:{});['minimo','realista','desafiador'].forEach(k=>{MT[k]=metaArred(MT[k]);});
  const nomeMin=EQ?'Equilíbrio':META_NOME.minimo,nomeMinTxt=EQ?META_NOME.minimo+' (equilíbrio)':META_NOME.minimo;
  const metaRef=MT.realista||MT.minimo||MT.desafiador;const mPct=metaRef>0?t.faturamento/metaRef*100:0;
  const mFalta=Math.max(0,metaRef-t.faturamento);const porDiaTrab=MT.diasTrabDecorr>0?t.faturamento/MT.diasTrabDecorr:0;const projecao=porDiaTrab*MT.diasTrab;
  const mCor=metaRef<=0?'var(--soft)':t.faturamento>=(MT.desafiador||Infinity)?'var(--green)':t.faturamento>=metaRef?'var(--green)':t.faturamento>=(MT.minimo||0)&&MT.minimo>0?'var(--amber)':mPct>=70?'var(--amber)':'var(--red)';
  const marcos=[[nomeMin,MT.minimo,'var(--amber)'],[META_NOME.realista,MT.realista,'var(--navy)'],[META_NOME.desafiador,MT.desafiador,'var(--green)']].filter(x=>x[1]>0);const escala=Math.max(t.faturamento,MT.desafiador,MT.realista,MT.minimo,1)*1.08;
  const mTxt=metaRef<=0?'':t.faturamento>=metaRef?`${MT.realista?META_NOME.realista:nomeMinTxt} batida${MT.desafiador>t.faturamento?`: faltam <b>${fmtBRL(MT.desafiador-t.faturamento)}</b> para a ${META_NOME.desafiador}`:MT.desafiador?` e a ${META_NOME.desafiador} também`:''}.`
    :MT.diasTrabRest>0?`Faltam <b>${fmtBRL(mFalta)}</b> · <b>${fmtBRL(mFalta/MT.diasTrabRest)}</b>/dia em ${MT.diasTrabRest} dias`
    :`Período encerrado em ${fmtPct(mPct)} da meta.`;
  // dica do rodapé: o que é faturamento, ritmo e projeção (saíram da frente do card, pedido do Founder 15/12)
  const mRodape=['Faturamento = receitas lançadas no período.'].concat(metaRef>0&&MT.diasTrabRest>0&&porDiaTrab>0?[`No ritmo atual (${fmtBRL(porDiaTrab)}/dia de funcionamento) o período fecha em ${fmtBRL(projecao)}.`]:[]).concat(metaRef>0?[`${MT.diasTrab} dias de funcionamento no período${MT.diasTrabRest>0?`, ${MT.diasTrabRest} pela frente`:''}.`]:[]).join('\n');
  const CS=metaCompraSemana();const VS=vendasSemana();
  const csDica=CS.meta>0?`Meta fixa da semana ${ddmm(CS.S.ini)} a ${ddmm(CS.S.fim)} (terça a segunda): vendeu de ${ddmm(CS.S.antIni)} a ${ddmm(CS.S.antFim)} ${fmtBRL(CS.vendasBase)} × CMV alvo ${fmtPct(CS.alvo)}. Comprou ${fmtBRL(CS.comprado)} (lançamentos de CMV de terça até hoje); ${CS.saldo>=0?'pode comprar':'passou'} ${fmtBRL(Math.abs(CS.saldo))}.`:'Sem vendas lançadas na semana passada ('+ddmm(CS.S.antIni)+' a '+ddmm(CS.S.antFim)+'): a meta de compra é o vendido na semana anterior × CMV alvo.';
  const margemCor=cen.lucro<0?'var(--red)':cen.lucroPct>=reguaLucro()?'var(--green)':'var(--amber)';
  const despPct=t.faturamento>0?cen.desp/t.faturamento*100:0;
  const cmvItens=[{n:'Teórico',v:cmvTeorico},{n:'Real',v:cmvRealP,semTxt:cmvRD.ok?'sem faturamento no período':cmvRD.falta==='duas'?'faltam as duas contagens':'falta a contagem de fechamento'},{n:'Lançado',v:cmvLanc}];
  if(cmp){cmvItens[1].ant=cmp.cmvReal;cmvItens[2].ant=cmp.cmvLanc;cmvItens[1].cmpRot=cmvItens[2].cmpRot=cmp.B.rot;cmvItens[1].cmpExt=cmvItens[2].cmpExt=cmp.ext;cmvItens[0].semCmp='Sem comparação: o teórico vem das fichas de hoje.';cmvItens.forEach(it=>it.perRot=R.label);}
  // dicas da barra das metas e dos bullets (#376)
  const perAt=cmp?R.label+': ':'';
  const mDica=[`${perAt||'Faturado: '}${fmtBRL(t.faturamento)}${metaRef>0?` (${fmtPct(mPct)} da ${MT.realista?META_NOME.realista:MT.minimo?nomeMinTxt:META_NOME.desafiador})`:''}`]
    .concat(cmp?[`${cmp.ext}: ${fmtBRL(cmp.fatB||0)}`,dashDifTxt(t.faturamento,cmp.fatB||0)]:[])
    .concat(marcos.map(([n,v])=>`${n}: ${fmtBRL(v)}${t.faturamento>=v?' · batida':` · faltam ${fmtBRL(v-t.faturamento)}`}`)).filter(Boolean).concat(EQ?['',EQ.conta]:[]).join('\n');
  const lucroPctB=cmp&&cmp.fatB>0?cmp.lucroB/cmp.fatB*100:null;
  const rDica={t:'Margem · '+R.label.toLowerCase(),txt:[`${perAt||'Margem: '}${fmtPct(cen.lucroPct)} (${cen.lucro>=0?'':'−'}${fmtBRL(Math.abs(cen.lucro))})`]
    .concat(cmp?[`${cmp.ext}: ${lucroPctB!=null?fmtPct(lucroPctB):'sem base'}`,dashDifTxt(lucroPctB!=null?cen.lucroPct:null,lucroPctB,{pp:true})]:[])
    .concat(`Meta: ${fmtN(reguaLucro(),reguaLucro()%1?1:0)}%`+(cen.lucroPct>=reguaLucro()?' · batida':` · faltam ${fmtN(reguaLucro()-cen.lucroPct,1)} p.p.`)).filter(Boolean).join('\n')};
  const cDica=CS.meta>0?{t:`Compra da semana · ${ddmm(CS.S.ini)} a ${ddmm(CS.S.fim)}`,txt:`Comprou: ${fmtBRL(CS.comprado)} (${fmtPct(CS.usoPct)} da meta)\nMeta: ${fmtBRL(CS.meta)}\n${CS.saldo>=0?'Pode comprar mais':'Passou'} ${fmtBRL(Math.abs(CS.saldo))}`}:null;   // o teórico vem das fichas de hoje: não tem período para comparar
  $('#view').innerHTML=`
  <div class="dsh-fit">
  <div class="dsh-kpis">
    <div class="dsh-kpi">
      <div class="dsh-kpi-top"><span class="dsh-lblw"><span class="lbl">Faturamento</span>${dicaHTML('Soma das receitas lançadas no período escolhido. Abaixo do valor aparece a média por dia.\nTicket médio = faturamento ÷ pratos baixados (Baixa por vendas) no período.',{titulo:'Faturamento'})}</span><span class="chip soft">${R.label}</span></div>
      <div class="dsh-kpi-val">${fmtBRL(t.faturamento)}</div>
      ${cmp?`<div class="dsh-cmp" data-cmp="fat">${cmp.fat} ${cmp.vs}</div><div class="dsh-cmp" data-cmp="ticket">${cmp.ticket}</div>`:''}
      <div class="dsh-kpi-foot">${fmtBRL(porDia)} por dia · ${decorr<dias?decorr+' de '+dias+' dias':dias+' dias'}</div>
      <div class="dsh-kpi-vis">${temHist?dashSpark(meses.map(m=>m.rec),120,34,'var(--navy)'):''}</div>
    </div>
    <div class="dsh-kpi">
      <div class="dsh-kpi-top"><span class="dsh-lblw"><span class="lbl">Resultado</span>${dicaHTML('Receitas menos todas as despesas do período (lançamentos, contas a pagar em aberto e taxas de recebimento). A margem é o resultado dividido pela receita; a meta vem de Parâmetros. Verde: margem na meta ou acima. Âmbar: abaixo da meta. Vermelho: prejuízo.',{titulo:'Resultado'})}</span></div>
      <div class="dsh-kpi-val" style="color:${margemCor}">${fmtBRL(cen.lucro)}</div>
      ${cmp?`<div class="dsh-cmp" data-cmp="lucro">${cmp.lucro} ${cmp.vs}</div>`:''}
      <div class="dsh-kpi-foot">${t.faturamento>0?`margem <b style="color:${margemCor}">${fmtPct(cen.lucroPct)}</b> · meta ${fmtN(reguaLucro(),reguaLucro()%1?1:0)}%`:'sem receita no período'}</div>
      <div class="dsh-kpi-vis">${t.faturamento>0?dashBullet(Math.max(cen.lucroPct,0),reguaLucro(),margemCor,null,rDica):''}</div>
    </div>
    <div class="dsh-kpi">
      <div class="dsh-kpi-top"><span class="dsh-lblw"><span class="lbl">Vendas da semana</span>${dicaHTML(`Receitas lançadas de ${fmtDataBR(VS.de)} a ${fmtDataBR(VS.ate)} (terça a segunda, a semana de compras). Semana passada (${ddmm(VS.antIni)} a ${ddmm(VS.antFim)}): ${fmtBRL(VS.vAnt)}, base da meta de compra desta semana.`,{titulo:'Vendas da semana'})}</span><span class="chip soft">${VS.rot}</span></div>
      <div class="dsh-kpi-val">${fmtBRL(VS.v)}</div>
      <div class="dsh-kpi-foot">${VS.vAnt>0?`semana passada <b>${fmtMil(VS.vAnt)}</b>`:VS.v>0?'segunda a domingo':'lance as vendas da semana'}</div>
      <div class="dsh-kpi-vis">${VS.v>0&&VS.dias.length>1?dashSpark(VS.dias,120,34,'var(--navy)'):''}</div>
    </div>
    <div class="dsh-kpi">
      <div class="dsh-kpi-top"><span class="dsh-lblw"><span class="lbl">Compra da semana</span>${dicaHTML(csDica,{titulo:'Compra da semana'})}</span><span class="chip soft" title="CMV alvo">alvo ${fmtN(CS.alvo,CS.alvo%1?1:0)}%</span></div>
      <div class="dsh-kpi-val">${CS.meta>0?fmtBRL(CS.meta):'—'}</div>
      <div class="dsh-kpi-foot">${CS.meta>0?`comprou <b style="color:${CP_COR_FLOW[CS.status]}">${fmtBRL(CS.comprado)}</b> · ${fmtPct(CS.usoPct)}`:CS.comprado>0?`comprou ${fmtBRL(CS.comprado)} · sem base`:'sem vendas na semana passada'}</div>
      <div class="dsh-kpi-vis">${CS.meta>0?dashBullet(CS.comprado,CS.meta,CP_COR_FLOW[CS.status],null,cDica):''}</div>
    </div>
  </div>
  <div class="dsh-3">
    <div class="card dsh-card dsh-pe-card">
      <div class="dsh-head"><div><div class="ttl">Meta de faturamento</div><div class="desc">${MT.realista?META_NOME.realista:MT.minimo?nomeMinTxt:'Defina em Parâmetros › Metas de faturamento'} · ${R.label.toLowerCase()}${metaRef>0?` · ${MT.diasTrab} dias`:''}${MT.repetidas.length?' '+MT.repetidas.map(x=>metaRepetidaTag(x.de,MT.meses>1?x.ym:'')).join(' '):''}</div></div>${metaBaseAltHTML(mbModo,EQ?dicaHTML(EQ.conta,{titulo:'Meta Piso pelo equilíbrio'}):'')}</div>
      ${metaRef>0?`<div class="dsh-pe-body">
        ${dashArc(mPct,mCor)}
        <div class="dsh-pe-n">${fmtMeta(metaRef)}</div>
        <div class="dsh-marcos"><div class="dsh-marcos-bar" ${dicaAlvo(mDica,'Meta de faturamento · '+R.label.toLowerCase())}><i style="width:${clamp(t.faturamento/escala*100,0,100)}%;background:${mCor}"></i>${marcos.map(([n,v,c])=>`<b style="left:${clamp(v/escala*100,0,100)}%;background:${c}"></b>`).join('')}</div><div class="dsh-marcos-leg">${marcos.map(([n,v,c])=>`<span${EQ&&n===nomeMin?' data-mb-marco':''}><i style="background:${c}"></i>${n} <b>${fmtMeta(v)}</b>${n===nomeMin?(EQ?` <em class="dsh-mb-fonte" data-mb-fonte data-mb-origem="eq">${esc(EQ.fonteCurta)}</em>`:` <em class="dsh-mb-fonte" data-mb-origem="manual">definida</em>`):''}</span>`).join('')}</div></div>
        <div class="dsh-pe-txt">${mTxt}</div>${EQ&&!EQ.ok?`<div class="dsh-pe-txt dsh-mb-aviso" data-mb-aviso>${EQ.msg}</div>`:''}
      </div>
      <div class="dsh-foot dsh-pe-base dsh-mb-rodape">${dicaHTML(mRodape,{titulo:'Como ler a meta'})}<a class="gp-link" onclick="prmIr('metasfat')">ajustar metas</a></div>`
      :`<div class="dsh-pe-body"><div class="dsh-vazio">${EQ&&!EQ.ok?`<span data-mb-aviso>${EQ.msg}</span>`:'Sem meta de faturamento para este período.'}<br><button class="btn btn-primary btn-sm" onclick="prmIr('metasfat')">Definir meta</button></div></div>`}
    </div>
    <div class="card dsh-card">
      <div class="dsh-head"><div><div class="ttl">Últimos 6 meses</div><div class="desc">Receita e despesas lançadas, com o resultado de cada mês</div></div><div class="dsh-legend"><span><i style="background:var(--navy)"></i>Receita</span><span><i style="background:var(--gold)"></i>Despesas</span>${cmp&&meses.some(m=>m.cmp&&(m.cmp.rec||m.cmp.desp))?`<span><i class="fantasma"></i>ano anterior</span>`:''}</div></div>
      <div class="dsh-chart">${temHist?dashSvgMeses(meses):`<div class="dsh-vazio">Ainda não há histórico de lançamentos.</div>`}</div>
    </div>
    <div class="card dsh-card">
      <div class="dsh-head"><div><div class="ttl">CMV</div><div class="desc">Teórico (fichas) × real (contagem) × lançado (notas)</div></div><div class="dsh-legend"><span><i class="dash"></i>meta ${fmtPct(cmvMeta)}</span></div></div>
      ${cmp?`<div class="dsh-cmp dsh-cmp-card" data-cmp="cmv">${cmp.cmv} ${cmp.vs}</div>`:''}
      ${dashCmvRealLinha(cmvRD)}
      <div class="dsh-chart dsh-chart-cmv">${dashCmvBars(cmvItens,cmvMeta)}</div>
      <div class="dsh-foot">${cmvRD.ok?(cmvGap>4?`Cada ponto acima do teórico é dinheiro que saiu do estoque sem virar venda.`:`Estoque e cardápio estão alinhados.`):cmvRD.falta==='duas'?`Registre a contagem inicial e a de fechamento para ver o CMV real.`:`O real sai quando a contagem de fechamento for registrada.`}${despMes>0?` Desperdício registrado: <b>${fmtBRL(despMes)}</b>.`:''} <a onclick="go('cmv')">Ver controle de CMV</a></div>
    </div>
  </div>
  </div>`;
  const ajustaGrafico=()=>{const el=$('.dsh-chart:not(.dsh-chart-cmv)');if(el&&temHist){const w=el.clientWidth,h=el.clientHeight;if(w>40&&h>40)el.innerHTML=dashSvgMeses(meses,w,h);}
    const ec=$('.dsh-chart-cmv');if(ec){const w=ec.clientWidth,h=ec.clientHeight;if(w>40&&h>40)ec.innerHTML=dashCmvBars(cmvItens,cmvMeta,w,h);}};
  requestAnimationFrame(ajustaGrafico);setTimeout(ajustaGrafico,80);
  window._dshAjusta=ajustaGrafico;   // o resize redesenha com o período e a comparação de agora, não os da 1ª abertura
  if(!window._dshResize){window._dshResize=true;window.addEventListener('resize',()=>{if(current==='dashboard'&&window._dshAjusta)requestAnimationFrame(window._dshAjusta);});}
}
function alertRow(t,ic,html){return `<div class="alert alert-${t}">${ic}<div>${html}</div></div>`;}
function miniEngenharia(){
  const cls=classificar();const groups=[['Estrelas','var(--green)'],['Populares','var(--navy)'],['Potenciais','var(--amber)'],['Críticos','var(--red)']];
  const cnt=k=>cls.filter(c=>c.classe===k).length;
  return `<div class="legend">${groups.map(([n,c])=>`<div class="li"><div class="sw" style="background:${c}"></div><div><b>${n}<span style="float:right;color:var(--muted)">${cnt(n)}</span></b><small>${n==='Estrelas'?'alta saída + alta margem':n==='Populares'?'alta saída, margem baixa':n==='Potenciais'?'baixa saída, alta margem':'baixa saída e margem'}</small></div></div>`).join('')}</div>`;
}
function ico(k){const m={
  cash:'<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  cmv:'<path d="M19 5L5 19M6.5 8a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/>',
  mc:'<path d="M3 17l6-6 4 4 8-8"/><path d="M21 7v6h-6"/>',
  profit:'<circle cx="12" cy="12" r="9"/><path d="M9 12l2 2 4-4"/>'};
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${m[k]||''}</svg>`;}

