/* ===== Gestão de projetos: Gantt, indicadores e gráficos da cobrança (#432, PR 2) =====
   Tudo calculado na hora a partir das demandas (crm_clientes.dados.tarefas) e das reuniões do cliente; nada disso é gravado, a não ser a data de conclusão
   (feitoEm), que a demanda e a subtarefa já gravam ao concluir. As funções gpIndicadores e gpGanttModelo são puras (testes em tools/testes/gantt.test.mjs). */
const GP_JAN_SEM=7,GP_JAN_ATRAS=21;   // Gantt: 7 semanas na janela, começando 3 semanas antes da semana de hoje
function gpSemanaIni(iso){const w=(new Date(iso+'T12:00:00').getDay()+6)%7;return diasSoma(iso,-w);}
/* grupos = [{id,nome,ts:[demandas],reun:[datas das reuniões]}] */
function gpGrupoDe(i){return {id:i.o.id,nome:i.o.nome||'',ts:gpTarefasOp(i.o),reun:gpReunioesGrupo(i.o).map(r=>r.data)};}
/* o cliente cumpriu? true = concluiu até D+3; false = concluiu depois ou já passou D+3 aberta; null = ainda não dá para julgar */
function gpCumpriu(t,h){if(!t||t.quem!=='cliente'||!t.ataEnvio)return null;const d3=diasUteisSoma(t.ataEnvio,GP_COBRAR_D3);
  if(t.feito&&t.feitoEm)return t.feitoEm<=d3;if(!t.feito&&h>d3)return false;return null;}
/* nossa no prazo? concluída antes da reunião seguinte ao envio (sem reunião: até D+5); null = ainda aberta */
function gpNossaNoPrazo(t,reun){if(!t||t.quem!=='lidera'||!t.ataEnvio||!t.feito||!t.feitoEm)return null;
  const seg=(reun||[]).filter(d=>d&&d>t.ataEnvio).sort()[0]||'';return seg?t.feitoEm<seg:t.feitoEm<=gpMarcos(t.ataEnvio,'').nossa;}
function gpTaxa(a){const n=a.length,ok=a.filter(x=>x===true).length;return {n,ok,pct:n?Math.round(ok*100/n):null};}
function gpIndicadores(grupos,h){const r={cobrarHoje:0,pauta:0,bloqueios:0,cumprimento:null,tempo:{n:0,media:null},nossas:null,ranking:[],semanal:[],idade:{a:0,b:0,c:0}};
  const j28=diasSoma(h,-28),j56=diasSoma(h,-56);const cum28=[],nos28=[],tempos=[],semanas={};const ini0=gpSemanaIni(diasSoma(h,-7*7));
  for(let k=0;k<8;k++){semanas[diasSoma(ini0,7*k)]=[];}
  grupos.forEach(g=>{const rk=[];
    g.ts.forEach(t=>{const c=gpCobrarEstado(t,h,g.reun);
      if(c.hoje)r.cobrarHoje++;if(c.pauta)r.pauta++;
      if(c.bloqueio){r.bloqueios++;if(c.idade<=5)r.idade.a++;else if(c.idade<=10)r.idade.b++;else r.idade.c++;}
      if(t.ataEnvio){const cu=gpCumpriu(t,h);
        if(cu!==null){if(t.ataEnvio>=j28)cum28.push(cu);if(t.ataEnvio>=j56)rk.push(cu);const s=gpSemanaIni(t.ataEnvio);if(semanas[s])semanas[s].push(cu);}
        if(t.feito&&t.feitoEm&&t.feitoEm>=j56)tempos.push(diasUteisEntre(t.ataEnvio,t.feitoEm));
        const np=gpNossaNoPrazo(t,g.reun);if(np!==null&&t.ataEnvio>=j28)nos28.push(np);}});
    if(rk.length){const x=gpTaxa(rk);r.ranking.push({id:g.id,nome:g.nome,n:x.n,ok:x.ok,pct:x.pct});}});
  r.cumprimento=gpTaxa(cum28);r.nossas=gpTaxa(nos28);
  r.tempo={n:tempos.length,media:tempos.length?Math.round(tempos.reduce((s,x)=>s+x,0)*10/tempos.length)/10:null};
  r.ranking.sort((a,b)=>(b.pct-a.pct)||(b.n-a.n)||a.nome.localeCompare(b.nome,'pt'));
  r.semanal=Object.keys(semanas).sort().map(ini=>Object.assign({ini},gpTaxa(semanas[ini])));
  return r;}
/* Gantt: uma linha por cliente (as demandas em faixas), uma barra por demanda do envio da ata (ou da criação) até o prazo.
   pct(d) = posição de 0 a 100 dentro da janela. Marcos D+1/D+3 só nas do cliente; dep = id da demanda de que ela depende. */
function gpGanttModelo(grupos,h){const ini=gpSemanaIni(diasSoma(h,-GP_JAN_ATRAS));const dias=GP_JAN_SEM*7;const fim=diasSoma(ini,dias-1);
  const pct=d=>Math.max(0,Math.min(100,gpDias(ini,d)*100/dias));
  const semanas=[];for(let k=0;k<GP_JAN_SEM;k++)semanas.push(diasSoma(ini,7*k));
  const linhas=[];
  grupos.forEach(g=>{const lanes=[];
    g.ts.forEach(t=>{const a=t.ataEnvio||t.criadoEm||t.prazo;const pz=gpOpPrazo(t)||t.prazo||a;if(!a)return;
      let i0=a<pz?a:pz,f0=a<pz?pz:a;
      if(t.feito&&(t.feitoEm||'')<ini)return;               // concluída antes da janela
      if(f0<ini||i0>fim)return;
      const c=gpCobrarEstado(t,h,g.reun);const m=(t.quem==='cliente'&&t.ataEnvio)?gpMarcos(t.ataEnvio,''):null;
      const l=pct(i0),r=Math.max(pct(diasSoma(f0,1)),l+1.4);
      lanes.push({id:t.id,titulo:t.titulo,quem:t.quem,ini:i0,fim:f0,feito:!!t.feito,bloq:c.bloqueio,dep:t.dependeDe||'',l,w:Math.min(r,100)-l,
        d1:(m&&m.d1>=ini&&m.d1<=fim)?pct(m.d1):null,d3:(m&&m.d3>=ini&&m.d3<=fim)?pct(m.d3):null,d1iso:m?m.d1:'',d3iso:m?m.d3:''});});
    if(!lanes.length)return;
    lanes.sort((x,y)=>x.ini.localeCompare(y.ini)||x.titulo.localeCompare(y.titulo,'pt'));
    linhas.push({id:g.id,nome:g.nome,lanes,reun:g.reun.filter(d=>d>=ini&&d<=fim).sort().map(d=>({d,p:pct(d)})),hoje:pct(h)});});
  linhas.sort((a,b)=>a.nome.localeCompare(b.nome,'pt'));
  return {ini,fim,dias,semanas,hoje:pct(h),linhas};}
function gpFmtPct(x){return x==null?'–':x+'%';}
/* Tarefas (#451): o bloco abre e fecha pelo cabeçalho e a escolha fica guardada no aparelho (flow_gp_cob); quem nunca fechou vê aberto.
   Fechado, o cabeçalho resume os três números do dia. No Gantt o bloco continua sempre aberto (o:{recolhe} só vem da Tarefas). */
function gpCobAberto(){try{return localStorage.getItem('flow_gp_cob')!=='0';}catch(e){return true;}}
function gpCobGuarda(ab){if(ab===gpCobAberto())return;/* o toggle também dispara ao desenhar aberto: só grava quando a pessoa muda */try{localStorage.setItem('flow_gp_cob',ab?'1':'0');}catch(e){}if(typeof gpRolAjusta==='function'){gpRolAjusta();setTimeout(gpRolAjusta,250);}}
function gpIndicadoresHTML(list,o){const h=hojeISO();const ind=gpIndicadores(list.map(gpGrupoDe),h);
  const k=(rot,val,sub,cor,onclick,on,tit)=>`<button type="button" class="gp-stat ${on?'on':''}" onclick="${onclick}" title="${esc(tit)}"><span class="l">${rot}</span><span class="v" style="color:${cor}">${val}</span><span class="s">${sub}</span></button>`;
  const cu=ind.cumprimento,no=ind.nossas,tp=ind.tempo;
  const corpo=`<div class="gp-stats gp-stats-cob">
    ${k('Cobrar hoje',ind.cobrarHoje,'D+1 e D+3 de hoje','var(--gold)',"gpAtalho('cob','hoje')",GP.cob==='hoje','Clique para ver só o que é para cobrar hoje')}
    ${k('Na pauta',ind.pauta,'levar à próxima reunião','var(--amber)',"gpAtalho('cob','pauta')",GP.cob==='pauta','Clique para ver o que entra na pauta da próxima reunião')}
    ${k('Bloqueios não resolvidos',ind.bloqueios,'fora do fluxo do dia','var(--red)',"gpAtalho('cob','bloqueio')",GP.cob==='bloqueio','Clique para ver só os bloqueios')}
    ${k('Cumprimento do cliente',gpFmtPct(cu.pct),cu.n?cu.ok+' de '+cu.n+' até D+3 · 4 semanas':'sem dados nas últimas 4 semanas','var(--navy)',"gpIndConcl('cliente')",GP.view==='tarefas'&&GP.tst==='feitas'&&GP.tq==='cliente','Clique para ver as demandas concluídas do cliente')}
    ${k('Tempo de resolução',tp.media==null?'–':String(tp.media).replace('.',',')+' d','dias úteis do envio da ata à conclusão','var(--navy)',"gpIndConcl('')",GP.view==='tarefas'&&GP.tst==='feitas'&&!GP.tq,'Clique para ver as demandas concluídas')}
    ${k('Nossas no prazo',gpFmtPct(no.pct),no.n?no.ok+' de '+no.n+' antes da reunião · 4 semanas':'sem dados nas últimas 4 semanas','var(--green)',"gpIndConcl('lidera')",GP.view==='tarefas'&&GP.tst==='feitas'&&GP.tq==='lidera','Clique para ver as nossas demandas concluídas')}
  </div>`;
  if(o&&o.recolhe){const n=(v,r)=>`<span><b>${v}</b> ${r}</span>`;
    return `<details class="kpi-sec gp-kpi-cob gp-cob-rec" data-gp-cob ${gpCobAberto()?'open':''} ontoggle="gpCobGuarda(this.open)"><summary class="kpi-sec-cab gp-cob-cab" title="Clique para abrir ou recolher"><span class="gp-cob-ttl"><span class="car">${icoGpChev}</span>Cobrança e cumprimento</span><span class="gp-cob-res">${n(ind.cobrarHoje,'para cobrar hoje')}${n(ind.pauta,'na pauta')}${n(ind.bloqueios,ind.bloqueios===1?'bloqueio':'bloqueios')}</span></summary>${corpo}</details>`;}
  return kpiSecHTML(corpo,{rot:'Cobrança e cumprimento',cls:'gp-kpi-cob'});}
function gpIndConcl(q){const on=GP.view==='tarefas'&&GP.tst==='feitas'&&(GP.tq||'')===q;GP.view='tarefas';GP.tst=on?'abertas':'feitas';GP.tq=on?'':q;GP.cob='';gpPersist();GP_PAG=0;renderGestao();}
/* ---- gráficos (dataviz): uma cor de série (azul da marca), vermelho só para o estado "bloqueio"; texto sempre nos tokens de texto ---- */
function gpGrafRankingHTML(ind){const rk=ind.ranking.slice(0,8);
  const corpo=rk.length?rk.map(x=>`<div class="gp-rk" title="${esc(x.nome)}: ${x.ok} de ${x.n} demandas até D+3"><span class="nm">${esc(x.nome)}</span><span class="tr"><i style="width:${Math.max(x.pct,2)}%"></i></span><span class="v">${x.pct}%<small> ${x.ok}/${x.n}</small></span></div>`).join('')
    :'<div class="gp-mini" style="padding:14px 0">Sem demandas do cliente julgadas nas últimas 8 semanas.</div>';
  return `<div class="card card-pad gp-graf"><div class="gp-graf-t">Cumprimento por cliente <span class="gp-mini">8 semanas · até D+3</span></div>${corpo}</div>`;}
function gpGrafTendenciaHTML(ind){const W=320,H=132,pl=30,pr=10,pt=10,pb=22;const pts=ind.semanal;const n=pts.length;const x=i=>pl+i*(W-pl-pr)/Math.max(1,n-1),y=p=>pt+(100-p)*(H-pt-pb)/100;
  let d='',seg=false;pts.forEach((p,i)=>{if(p.pct==null){seg=false;return;}d+=(seg?'L':'M')+x(i).toFixed(1)+' '+y(p.pct).toFixed(1);seg=true;});
  const f=iso=>fmtDataBR(iso).slice(0,5);
  const grade=[0,50,100].map(v=>`<line x1="${pl}" x2="${W-pr}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${pl-5}" y="${y(v)+3.5}" text-anchor="end" class="t">${v}%</text>`).join('');
  const marcas=pts.map((p,i)=>(i%2===0||i===n-1)?`<text x="${x(i)}" y="${H-6}" text-anchor="middle" class="t">${f(p.ini)}</text>`:'').join('');
  const bolas=pts.map((p,i)=>p.pct==null?'':`<g><circle cx="${x(i)}" cy="${y(p.pct)}" r="3.6" class="b"/><circle cx="${x(i)}" cy="${y(p.pct)}" r="11" fill="transparent"><title>Semana de ${f(p.ini)}: ${p.pct}% (${p.ok} de ${p.n})</title></circle></g>`).join('');
  const ult=[...pts].reverse().find(p=>p.pct!=null);
  const resumo='Cumprimento do cliente por semana, de '+f(pts[0].ini)+' a '+f(pts[n-1].ini)+': '+pts.map(p=>f(p.ini)+' '+gpFmtPct(p.pct)).join(', ');
  return `<div class="card card-pad gp-graf"><div class="gp-graf-t">Tendência semanal <span class="gp-mini">cumprimento até D+3${ult?' · última: '+ult.pct+'%':''}</span></div>
    <svg class="gp-linha" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(resumo)}">${grade}${d?`<path d="${d}" class="l"/>`:''}${bolas}${marcas}</svg></div>`;}
function gpGrafIdadeHTML(ind){const b=ind.idade;const max=Math.max(1,b.a,b.b,b.c);const col=(rot,v)=>`<button type="button" class="gp-id" onclick="gpAtalho('cob','bloqueio')" title="${v} bloqueio${v===1?'':'s'} com ${esc(rot)} dias úteis desde o envio da ata"><span class="v">${v}</span><span class="br"><i style="height:${Math.max(v?8:2,Math.round(v*100/max))}%"></i></span><span class="r">${rot}</span></button>`;
  return `<div class="card card-pad gp-graf"><div class="gp-graf-t">Idade dos bloqueios <span class="gp-mini">dias úteis desde o envio da ata</span></div>
    <div class="gp-ids">${col('0–5',b.a)}${col('6–10',b.b)}${col('>10',b.c)}</div></div>`;}
function gpGraficosHTML(list){const ind=gpIndicadores(list.map(gpGrupoDe),hojeISO());return `<div class="gp-grafs">${gpGrafRankingHTML(ind)}${gpGrafTendenciaHTML(ind)}${gpGrafIdadeHTML(ind)}</div>`;}
/* ---- Gantt ---- */
function gpGanttHTML(list){const h=hojeISO();const M=gpGanttModelo(list.map(gpGrupoDe),h);const f=iso=>fmtDataBR(iso).slice(0,5);const LH=22,TOP=6;
  const legenda=`<div class="gp-gt-lg" aria-label="Legenda"><span><i class="c cli"></i>Do cliente</span><span><i class="c nos"></i>Nossa</span><span><i class="c blq"></i>Bloqueio</span><span><i class="mk"></i>D+1 e D+3</span><span><i class="rn"></i>Reunião</span><span><i class="hj"></i>Hoje</span><span><i class="sq"></i>Depende de</span></div>`;
  const cab=`<div class="gp-gt-hd"><div class="nm">Cliente</div><div class="tl">${M.semanas.map(s=>`<span style="width:${100/GP_JAN_SEM}%">${f(s)}</span>`).join('')}</div></div>`;
  const corpo=M.linhas.map(L=>{const alt=TOP*2+L.lanes.length*LH;const pos={};L.lanes.forEach((a,k)=>{pos[a.id]={k,a};});
    const barras=L.lanes.map((a,k)=>`<div class="gp-gt-b ${a.quem==='cliente'?'cli':'nos'}${a.bloq?' blq':''}${a.feito?' ok':''}" style="left:${a.l.toFixed(2)}%;width:${a.w.toFixed(2)}%;top:${TOP+k*LH}px" role="button" tabindex="0" title="${esc(a.titulo)} · ${a.quem==='cliente'?'do cliente':'nossa'} · ${f(a.ini)} a ${f(a.fim)}${a.bloq?' · bloqueio não resolvido':''}${a.feito?' · concluída':''}" onclick="gpOpModal('${L.id}','${a.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();gpOpModal('${L.id}','${a.id}')}"><span>${esc(a.titulo)}</span></div>`
      +[['d1',a.d1,a.d1iso,'D+1: 1ª cobrança'],['d3',a.d3,a.d3iso,'D+3: lembrete e pauta']].map(([n,p,iso,rot])=>p==null||a.feito?'':`<i class="gp-gt-m" style="left:${p.toFixed(2)}%;top:${TOP+k*LH-4}px" title="${rot} · ${f(iso)}"></i>`).join('')).join('');
    const reun=L.reun.map(r=>`<i class="gp-gt-r" style="left:${r.p.toFixed(2)}%" title="Reunião ${f(r.d)}"></i>`).join('');
    const setas=L.lanes.filter(a=>a.dep&&pos[a.dep]).map(a=>{const o=pos[a.dep];const x1=o.a.l+o.a.w,y1=TOP+o.k*LH+LH/2-2,x2=a.l,y2=TOP+pos[a.id].k*LH+LH/2-2;
      const xm=Math.max(x1,x2-0.8);return {svg:`<path d="M${x1.toFixed(2)} ${y1} H${(xm+0.4).toFixed(2)} V${y2} H${x2.toFixed(2)}" vector-effect="non-scaling-stroke"/>`,tri:`<i class="gp-gt-s" style="left:${x2.toFixed(2)}%;top:${y2-4}px"></i>`};});
    return `<div class="gp-gt-l"><div class="nm"><b title="${esc(L.nome)}">${esc(L.nome)}</b><span class="gp-mini">${L.lanes.length} demanda${L.lanes.length===1?'':'s'}</span></div>
      <div class="tl" style="height:${alt}px">${reun}${L.hoje>=0?`<i class="gp-gt-h" style="left:${L.hoje.toFixed(2)}%"></i>`:''}<svg class="gp-gt-sv" viewBox="0 0 100 ${alt}" preserveAspectRatio="none" aria-hidden="true">${setas.map(s=>s.svg).join('')}</svg>${setas.map(s=>s.tri).join('')}${barras}</div></div>`;}).join('');
  const tabela=`<details class="gp-gt-tab"><summary class="gp-link" style="font-size:12.5px">Ver como tabela</summary><div class="gp-gt-tw"><table class="tbl"><thead><tr><th>Cliente</th><th>Demanda</th><th>De quem</th><th>Início</th><th>Prazo</th><th>Situação</th></tr></thead><tbody>${M.linhas.map(L=>L.lanes.map(a=>`<tr><td>${esc(L.nome)}</td><td>${esc(a.titulo)}</td><td>${a.quem==='cliente'?'Do cliente':'Nossa'}</td><td data-ord-v="${esc(a.ini||'')}">${f(a.ini)}</td><td data-ord-v="${esc(a.fim||'')}">${f(a.fim)}</td><td>${a.feito?'concluída':a.bloq?'bloqueio não resolvido':'em aberto'}</td></tr>`).join('')).join('')}</tbody></table></div></details>`;
  return `<div class="card card-pad gp-gantt" style="padding:12px 14px">
    <div class="gp-graf-t">Gantt das demandas <span class="gp-mini">${f(M.ini)} a ${f(M.fim)} · ${M.linhas.length} cliente${M.linhas.length===1?'':'s'}</span></div>${legenda}
    ${M.linhas.length?`<div class="gp-gt-sc" tabindex="0" role="region" aria-label="Gantt das demandas, rola de lado"><div class="gp-gt-in">${cab}${corpo}</div></div>${tabela}`
      :`<div class="gp-mini" style="padding:24px 0;text-align:center">Nenhuma demanda na janela com esses filtros.</div>`}</div>`;}
