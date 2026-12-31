/* ===== Gestão de projetos: rolagem dentro da área de dados (03/12/2026). No computador, a caixa [data-gp-rol] ocupa a
   altura que sobra na tela e rola por dentro (a página fica parada): cabeçalho da tabela preso no topo da caixa, colunas
   do kanban com rolagem própria. No celular (≤640 px) a página rola normalmente. A Lista é paginada (GP.pp por página). */
let GP_PAG=0;
function gpPagHTML(total,ini,fim){const pp=GP.pp||25,np=Math.max(1,Math.ceil(total/pp)),pg=Math.min(GP_PAG,np-1);
  return `<div class="gp-pag" data-gp-pag><span class="gp-pag-n">${total?`${ini+1}–${fim} de ${total}`:'0'} cliente${total===1?'':'s'}</span>
    <div class="gp-pag-nav"><button type="button" class="icon-btn" data-gp-pag-ant ${pg<=0?'disabled':''} onclick="gpPagIr(${pg-1})" title="Página anterior" aria-label="Página anterior">‹</button><span>Página ${pg+1} de ${np}</span><button type="button" class="icon-btn" data-gp-pag-prox ${pg>=np-1?'disabled':''} onclick="gpPagIr(${pg+1})" title="Próxima página" aria-label="Próxima página">›</button></div>
    <select class="gp-fsel" onchange="gpSet('pp',+this.value)" title="Clientes por página">${[25,50,100].map(n=>`<option value="${n}" ${pp===n?'selected':''}>${n} por página</option>`).join('')}</select></div>`;}
function gpPagIr(n){GP_PAG=Math.max(0,n);gpRenderResultados();const b=document.querySelector('#gp_res [data-gp-rol]');if(b)b.scrollTop=0;}
function gpRolAjusta(){document.querySelectorAll('#gp_res [data-gp-rol]').forEach(el=>{
  const prop=el.classList.contains('gp-rol-kb')?'height':'maxHeight';   // kanban estica as colunas; lista só limita
  if(innerWidth<=640||!el.offsetParent){el.style.height='';el.style.maxHeight='';el.classList.remove('on');return;}
  const scr=el.closest('#adminScreen')||document.documentElement;const rs=scr.getBoundingClientRect?scr.getBoundingClientRect():{top:0};
  const res=document.getElementById('gp_res');el.style.height='';el.style.maxHeight='';
  const depois=res?Math.max(0,res.getBoundingClientRect().bottom-el.getBoundingClientRect().bottom):0;
  const topo=el.getBoundingClientRect().top-rs.top+(scr.scrollTop||0);
  const faixa=(document.getElementById('flowPreviewFaixa')||{}).offsetHeight||0;
  let h=Math.max(220,Math.floor(innerHeight-topo-depois-faixa-18));el.style[prop]=h+'px';el.classList.add('on');
  // o que ainda sobra na página (respiro de baixo, faixa do preview…) sai da caixa, até o piso de 300 px
  const sobra=scr.scrollHeight-scr.clientHeight;if(sobra>0&&scr!==document.documentElement){h=Math.max(300,h-sobra);el.style[prop]=h+'px';}});}
window.addEventListener('resize',()=>{clearTimeout(window._gpRolT);window._gpRolT=setTimeout(gpRolAjusta,80);});

/* blocos reutilizados pela lista, kanban, agenda e cabeçalho do cliente */
function gpSitTag(i){const s=GP_SIT[i.sit]||GP_SIT.ok;return `<span class="tag ${s[1]}" style="white-space:nowrap"><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${s[2]}"></span>${s[0]}</span>${i.travado?` <span class="tag tag-red" style="white-space:nowrap" title="${esc(i.travMotivo||'')}">🔒 Travado há ${i.travDias} dia${i.travDias===1?'':'s'}</span>`:''}`;}
function gpMotivosHTML(i,max){const ms=i.motivos.slice().sort((a,b)=>b.n-a.n);const vis=ms.slice(0,max||3);const resto=ms.length-vis.length;
  return vis.map(m=>`<div class="gp-motivo n${m.n}">${esc(m.t)}</div>`).join('')+(resto>0?`<div class="gp-motivo n0" title="${esc(ms.slice(vis.length).map(m=>m.t).join(' · '))}">+${resto} ponto${resto>1?'s':''}</div>`:'');}
function gpEtapaHTML(i){const w=i.etapaTot?Math.round(i.etapaFeitas/i.etapaTot*100):(i.etapa==='Concluído'?100:0);
  return `<div style="font-weight:600;font-size:13px;line-height:1.3">${gpEtapaNHTML(i.etapaN)}${esc(i.etapa||'—')}${i.etapaAuto?'':' <span class="gp-mini" title="Etapa definida pela Lidera (bloqueio de etapas ligado ou ajuste manual)">· definida</span>'}</div>
    ${i.etapaTot?`<div style="display:flex;align-items:center;gap:6px;margin-top:5px"><div class="gp-prog ${w>=100?'done':''}"><i style="width:${w}%"></i></div><span class="gp-mini" style="white-space:nowrap">${i.etapaFeitas}/${i.etapaTot}</span></div>`:''}
    ${i.soOnb?`<div class="gp-mini" style="margin-top:3px">só o Onboarding por enquanto</div>`:i.ts.length?`<div class="gp-mini" style="margin-top:3px">${i.pct}% do projeto${i.etapaRef?' · '+projRefTag(i.etapaRef,i.etapaFeitas<i.etapaTot):''}</div>`:''}`;}
function gpTarefaHTML(i){const t=i.prox;if(!t)return `<span class="gp-mini" style="font-size:12.5px">${i.etapa==='Sem plano'?'sem tarefas cadastradas':i.etapa==='Concluído'?'projeto concluído':i.etapa===GP_AGUARDA?'importe o PDF do Plano de Guerra':'nada pendente'}</span>`;
  const h=hojeISO();const atras=t.prazo&&t.prazo<h;
  return `<div style="display:flex;gap:8px;align-items:flex-start">
    <button class="gp-check" title="Marcar esta tarefa como concluída" onclick="event.stopPropagation();gpConcluir('${i.id}','${t.id}')">${icoGpCheck}</button>
    <div style="min-width:0"><div style="font-size:12.5px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden" title="${esc(t.titulo)}">${esc(t.titulo)}</div>
      <div class="gp-mini" style="margin-top:2px;${atras?'color:var(--red);font-weight:600':''}">${t.resp?esc(t.resp)+' · ':''}${t.prazo?(atras?'atrasada '+gpHa(t.prazo):'até '+fmtDataBR(t.prazo).slice(0,5)+' · '+gpEm(t.prazo)):'sem prazo'}${t.fase!==i.etapa?' · '+esc(t.fase):''}</div></div></div>`;}
function gpUltReuniaoHTML(i){if(!i.ultR)return `<span style="color:var(--amber);font-size:12.5px;font-weight:600">nunca</span>`;
  const cor=i.diasSem>GP_DIAS_CRITICO?'var(--red)':i.diasSem>GP_DIAS_ATENCAO?'var(--amber)':'var(--ink)';
  return `<div style="font-size:12.5px;font-weight:600;color:${cor}">${fmtDataBR(i.ultR.data).slice(0,5)} <span style="font-weight:400">· ${gpHa(i.ultR.data)}</span></div><div class="gp-mini">${esc(i.ultR.tipo||'')}${i.nReun>1?' · '+i.nReun+' reuniões':''}</div><div style="margin-top:2px">${gpLinksHTML(i.ultR,true)}</div>`;}
function gpProxReuniaoHTML(i){const pc=i.pendConf.length?i.pendConf[i.pendConf.length-1]:null;
  const conf=pc?`<div style="margin-bottom:4px"><a class="gp-link" style="color:var(--amber);font-size:11.5px" onclick="event.stopPropagation();gpConfirmarReuniao('${pc._org||i.id}','${pc.id}')" title="Essa reunião estava agendada e a data já passou">${fmtDataBR(pc.data).slice(0,5)} aconteceu?</a></div>`:'';
  if(i.proxR)return conf+`<div style="font-size:12.5px;font-weight:600;color:var(--navy)">${fmtDataBR(i.proxR.data).slice(0,5)}${i.proxR.hora?' '+esc(i.proxR.hora):''} <span style="font-weight:400;color:var(--muted)">· ${gpEm(i.proxR.data)}</span></div><div class="gp-mini">${esc(i.proxR.tipo||'')}</div>`;
  return conf+`<button class="btn btn-ghost btn-sm" onclick="event.stopPropagation();gpReuniaoModal('${i.id}','','agendar')" style="padding:4px 9px;font-size:11.5px;min-height:0">${icoGpCal} Agendar</button>`;}
function gpReunioesCelHTML(i){const pc=i.pendConf.length?i.pendConf[i.pendConf.length-1]:null;
  const corU=!i.ultR?'var(--amber)':i.diasSem>GP_DIAS_CRITICO?'var(--red)':i.diasSem>GP_DIAS_ATENCAO?'var(--amber)':'var(--ink)';
  const ult=`<div class="gp-rlin"><span class="k">Última</span><span style="color:${corU};font-weight:600">${i.ultR?fmtDataBR(i.ultR.data).slice(0,5)+' <span style="font-weight:400">· '+gpHa(i.ultR.data)+'</span>':'nunca'}</span>${i.ultR?`<span style="display:inline-flex">${gpLinksHTML(i.ultR,true)}</span>`:''}</div>`;
  const prox=i.proxR?`<div class="gp-rlin"><span class="k">Próxima</span><span style="color:var(--navy);font-weight:600">${fmtDataBR(i.proxR.data).slice(0,5)}${i.proxR.hora?' '+esc(i.proxR.hora):''} <span style="font-weight:400;color:var(--muted)">· ${gpEm(i.proxR.data)}</span></span></div>`
    :`<div class="gp-rlin"><span class="k">Próxima</span><a class="gp-link" onclick="event.stopPropagation();gpReuniaoModal('${i.id}','','agendar')">+ Agendar</a></div>`;
  const conf=pc?`<div class="gp-rlin"><span class="k"></span><a class="gp-link" style="color:var(--amber)" onclick="event.stopPropagation();gpConfirmarReuniao('${pc._org||i.id}','${pc.id}')" title="Estava agendada e a data já passou. Confirme se aconteceu.">${fmtDataBR(pc.data).slice(0,5)} aconteceu?</a></div>`:'';
  return `<div style="display:flex;flex-direction:column;gap:4px">${ult}${prox}${conf}</div>`;}
function gpCardHTML(i,kb){const s=GP_SIT[i.sit]||GP_SIT.ok;
  return `<div class="gp-card" style="border-left-color:${s[2]}" onclick="gpAbrir('${i.id}','projeto')">
    <div class="h"><div style="min-width:0"><div class="nm">${esc(i.o.nome||'')}</div><div class="gp-mini">${esc([i.seg,IS_SUPER?consNome(i.o.consultor_id):''].filter(Boolean).join(' · '))}${i.grupoN>1?` · ${esc(donoNome(i.donoId))} (${i.grupoN} un.)`:''}</div></div>${kb?`<span class="gp-mini" style="white-space:nowrap">${i.etapaTot?i.etapaFeitas+'/'+i.etapaTot:''}</span>`:gpSitTag(i)}</div>
    ${i.motivos.length?`<div style="margin-top:6px;display:flex;flex-direction:column;gap:2px">${gpMotivosHTML(i,2)}</div>`:''}
    ${kb?'':`<div class="gp-res-card" style="margin-top:9px;display:flex;gap:8px;align-items:baseline"><span class="gp-mini" style="min-width:62px">Resultado</span><div style="min-width:0">${gpResultadoHTML(i)}</div></div><div style="margin-top:9px">${gpEtapaHTML(i)}</div>`}
    <div style="margin-top:9px">${gpTarefaHTML(i)}</div>
    ${kb?`<div class="foot"><span title="Última reunião" style="display:inline-flex;gap:4px;align-items:center">${icoGpClock}${i.ultR?gpHa(i.ultR.data):'nunca'}</span><span title="Próxima reunião" style="display:inline-flex;gap:4px;align-items:center;color:${i.proxR?'var(--navy)':'var(--amber)'};font-weight:600">${icoGpCal}${i.proxR?fmtDataBR(i.proxR.data).slice(0,5):'agendar'}</span></div>`
    :`<div style="margin-top:10px;padding-top:9px;border-top:1px solid var(--line)">${gpReunioesCelHTML(i)}</div>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-ghost btn-sm" style="flex:1;justify-content:center" onclick="event.stopPropagation();gpReuniaoModal('${i.id}')">${icoGpCal} Registrar reunião</button><button class="btn btn-ghost btn-sm" onclick="event.stopPropagation();gpAbrir('${i.id}','reunioes')" title="Histórico de reuniões">${icoGpClock}</button></div>`}
  </div>`;}
/* colunas da Lista que ordenam pelo título (#581): [ordem do GP.ord, título, largura mínima, sentido normal da coluna] */
const GP_LISTA_COLS=[['nome','Cliente',150,'asc'],['critico','Situação',170,'desc'],['desvio','Resultado do mês fechado',150,'desc'],['etapa','Etapa atual',120,'asc'],['prazo','Próxima tarefa',160,'asc'],['reuniao','Reuniões',175,'desc']];
function gpListaTh([k,l,w,sent]){const on=GP.ord===k,asc=(sent==='asc')!==!!GP.oinv;const rot=(GP_ORDENS.find(o=>o[0]===k)||['',l])[1];
  return `<th style="min-width:${w}px" aria-sort="${on?(asc?'ascending':'descending'):'none'}"><button type="button" class="gp-num-th gp-lst-th${on?' on':''}" data-gp-ord="${k}" onclick="gpOrdCol('${k}')" title="${on?'Inverter a ordem':'Ordenar: '+rot.toLowerCase()}">${l}<span aria-hidden="true">${on?(asc?' ▲':' ▼'):''}</span></button></th>`;}
function gpTabelaHTML(todos){const h=hojeISO();const pp=GP.pp||25,np=Math.max(1,Math.ceil(todos.length/pp));if(GP_PAG>np-1)GP_PAG=np-1;
  const ini=GP_PAG*pp,fim=Math.min(todos.length,ini+pp),list=todos.slice(ini,fim),pag=gpPagHTML(todos.length,ini,fim);
  if(ehMobile())return `<div style="display:flex;flex-direction:column;gap:10px">${list.map(i=>gpCardHTML(i,false)).join('')}</div><div class="card" style="margin-top:10px">${pag}</div>`;
  return `<div class="card gp-rol-card"><div class="gp-rol" data-gp-rol><table class="gp-tbl" data-ord="nao" style="min-width:980px"><thead><tr>${GP_LISTA_COLS.map(gpListaTh).join('')}<th></th></tr></thead><tbody>
    ${list.map(i=>`<tr onclick="gpAbrir('${i.id}','projeto')">
      <td><div class="nm">${esc(i.o.nome||'')}</div>${i.grupoN>1?`<span class="gp-grupo" onclick="event.stopPropagation();gpAtalho('grupo','${i.donoId}')" title="Ver só as unidades deste grupo">${icoGpBuild}${esc(donoNome(i.donoId))} · ${i.grupoN} un.</span>`:''}<div class="gp-mini">${esc([i.seg,IS_SUPER?consNome(i.o.consultor_id):(i.o.responsavel||'')].filter(Boolean).join(' · '))}</div>${(i.ultAtiv&&gpDias(i.ultAtiv,h)>GP_DIAS_ATENCAO)?`<div class="gp-mini" style="color:var(--amber);margin-top:2px" title="Sem reunião nem tarefa concluída desde ${fmtDataBR(i.ultAtiv)}">parado ${gpHa(i.ultAtiv)}</div>`:''}</td>
      <td>${gpSitTag(i)}<div style="margin-top:6px;display:flex;flex-direction:column;gap:2px">${gpMotivosHTML(i,3)}</div></td>
      <td>${gpResultadoHTML(i)}</td>
      <td>${gpEtapaHTML(i)}</td>
      <td>${gpTarefaHTML(i)}</td>
      <td>${gpReunioesCelHTML(i)}</td>
      <td><div class="row-actions"><button class="icon-btn" title="Registrar reunião" onclick="event.stopPropagation();gpReuniaoModal('${i.id}')">${icoGpCal}</button><button class="icon-btn" title="Histórico de reuniões" onclick="event.stopPropagation();gpAbrir('${i.id}','reunioes')">${icoGpClock}</button></div></td></tr>`).join('')}
  </tbody></table></div>${pag}</div>`;}
/* ---- Gestão de projetos › visão Números (#52): os números do mês de cada cliente da carteira, lado a lado.
   Fonte: o resumo organizacoes.kpis (v2), que o app de cada restaurante grava a cada save (kpisDe); o painel não baixa o JSON de ninguém
   para montar a tabela. Reaproveita a busca, os filtros e a paginação da Lista. Cliente-grupo soma as unidades. Resumo de outro mês
   (ninguém salvou neste) aparece com o mês ao lado e sem comparação. Sem resumo v2: "—" (com banco, o painel recalcula uma vez). */
const GP_NUM_COLS=[['nome','Cliente'],['fat','Faturamento do mês'],['ticket','Ticket médio'],['cmv','CMV'],['meta','Meta do mês'],['est','Estoque']];
function gpNumRitmo(){const h=hojeISO();return +h.slice(8,10)/new Date(+h.slice(0,4),+h.slice(5,7),0).getDate()*100;}   // quanto do mês já passou, pelo calendário
function gpNumDe(i){const ym=hojeISO().slice(0,7);const grp=ehGrupo(i.o);const us=grp?grupoUnidades(i.o):[i.o];
  const todos=us.map(o=>adminKpis(o));const ks=todos.filter(kpisAtual);
  const r={grp,nUn:us.length,tem:ks.length>0,pend:!!(typeof sb!=='undefined'&&sb)&&todos.some(k=>k&&k.pendente),mes:'',velho:false,em:'',fat:null,fatAnt:null,fatAnte:'',fatMesAnt:null,ticket:null,cmv:null,cmvTipo:'',cmvAnt:null,alvo:null,meta:null,pctMeta:null,est:null};
  if(!r.tem)return r;
  const doMes=ks.filter(k=>k.mes===ym);const base=doMes.length?doMes:ks;   // resumo de outro mês só entra quando não há nenhum deste
  r.mes=base.map(k=>k.mes||'').sort().pop();r.velho=!doMes.length;r.em=base.map(k=>String(k.em||'').slice(0,10)).sort()[0]||'';
  const soma=f=>base.reduce((s,k)=>s+(+f(k)||0),0);
  r.fat=soma(k=>k.fat);const vendas=soma(k=>k.vendas);r.ticket=vendas>0&&r.fat>0?r.fat/vendas:null;
  if(!r.velho&&base.every(k=>k.ant&&k.ant.fatAte!=null)){r.fatAnt=soma(k=>k.ant.fatAte);r.fatMesAnt=soma(k=>k.ant.fat);r.fatAnte=base.map(k=>k.ant.ate||'').sort()[0];}
  if(base.some(k=>k.est!=null))r.est=soma(k=>k.est);
  if(base.some(k=>+k.meta>0)){r.meta=soma(k=>k.meta);r.pctMeta=r.meta>0?r.fat/r.meta*100:null;}
  if(!grp){const k=base[0];r.alvo=+k.alvo>0?+k.alvo:null;
    if(k.real!=null){r.cmv=+k.real;r.cmvTipo='real';r.cmvAnt=k.ant&&k.ant.real!=null?+k.ant.real:null;}
    else if(+k.cmv>0){r.cmv=+k.cmv;r.cmvTipo='teórico';r.cmvAnt=k.ant&&+k.ant.cmv>0?+k.ant.cmv:null;}}
  else{const com=base.filter(k=>k.real!=null||+k.cmv>0);const peso=com.reduce((s,k)=>s+(+k.fat||0),0);   // grupo: média pelo faturamento de cada unidade
    if(com.length&&peso>0){r.cmv=com.reduce((s,k)=>s+(k.real!=null?+k.real:+k.cmv)*(+k.fat||0),0)/peso;r.cmvTipo='médio';}
    const alvos=[...new Set(base.map(k=>+k.alvo||0).filter(Boolean))];r.alvo=alvos.length===1?alvos[0]:null;}
  return r;}
function gpNumVal(i,n,col){return col==='nome'?(i.o.nome||''):col==='fat'?n.fat:col==='ticket'?n.ticket:col==='cmv'?n.cmv:col==='meta'?n.pctMeta:col==='est'?n.est:null;}
function gpNumOrdenar(list){const col=GP_NUM_COLS.some(c=>c[0]===GP.nord)?GP.nord:'fat',dir=GP.ndir==='asc'?1:-1;
  const linhas=list.map(i=>({i,n:gpNumDe(i)}));const nome=(a,b)=>(a.i.o.nome||'').localeCompare(b.i.o.nome||'','pt',{sensitivity:'base'});
  if(col==='nome')return linhas.sort((a,b)=>dir*nome(a,b));
  return linhas.sort((a,b)=>{const x=gpNumVal(a.i,a.n,col),y=gpNumVal(b.i,b.n,col);if(x==null&&y==null)return nome(a,b);if(x==null)return 1;if(y==null)return -1;return dir*(x-y)||nome(a,b);});}   // sem número fica sempre no fim
function gpNumOrd(col){if(GP.nord===col)GP.ndir=GP.ndir==='asc'?'desc':'asc';else{GP.nord=col;GP.ndir=col==='nome'?'asc':'desc';}GP_PAG=0;gpPersist();gpRenderResultados();}
function gpNumVar(at,ant,o){o=o||{};if(at==null||ant==null)return '';const d=o.pp?at-ant:(ant>0?(at-ant)/ant*100:null);if(d==null||Math.abs(d)<0.05)return '';
  const sobe=d>0,bom=o.menorMelhor?!sobe:sobe;return `<span class="gp-num-var ${bom?'bom':'ruim'}" data-gp-num-var title="${esc(o.tit||'')}">${sobe?'▲':'▼'} ${fmtN(Math.abs(d),1)}${o.pp?' p.p.':'%'}</span>`;}
function gpNumCel(i,n,col){const tr='<span class="gp-num-v">—</span>';const ddmm=iso=>iso?iso.slice(8,10)+'/'+iso.slice(5,7):'';
  if(!n.tem)return col==='fat'?`${tr}<div class="gp-mini">${n.pend?'calculando o resumo…':'sem resumo ainda'}</div>`:tr;
  if(col==='fat')return `<span class="gp-num-v">${fmtBRL(n.fat)}</span> ${gpNumVar(n.fat,n.fatAnt,{tit:n.fatAnt!=null?`Contra ${fmtBRL(n.fatAnt)} até ${ddmm(n.fatAnte)} (os mesmos dias do mês anterior). O mês anterior inteiro fechou em ${fmtBRL(n.fatMesAnt)}.`:''})}${n.velho?`<div class="gp-mini" style="color:var(--amber)" title="Ninguém salvou no Flow deste restaurante neste mês: o resumo é de ${ymCurto(n.mes)}.">resumo de ${ymCurto(n.mes)}</div>`:''}`;
  if(col==='ticket')return n.ticket!=null?`<span class="gp-num-v">${fmtBRL(n.ticket)}</span>`:tr;
  if(col==='est')return n.est!=null?`<span class="gp-num-v">${fmtBRL(n.est)}</span>`:tr;
  if(col==='cmv'){if(n.cmv==null)return `${tr}<div class="gp-mini">sem CMV</div>`;
    const cor=n.alvo==null?'var(--ink)':n.cmv<=n.alvo?'var(--green)':n.cmv<=n.alvo+5?'var(--amber)':'var(--red)';
    const tit=n.cmvTipo==='real'?'CMV real: o da última contagem fechada (Controle de CMV).':n.cmvTipo==='teórico'?'CMV teórico: o das fichas técnicas. Este restaurante ainda não tem contagem fechada.':`Média das ${n.nUn} unidades, pelo faturamento de cada uma (real onde há contagem fechada, teórico nas outras).`;
    return `<span class="gp-num-v" style="color:${cor}">${fmtN(n.cmv,1)}%</span> <span class="tag tag-gray gp-num-tipo" data-gp-num-tipo title="${esc(tit)}">${n.cmvTipo}</span> ${gpNumVar(n.cmv,n.cmvAnt,{pp:true,menorMelhor:true,tit:n.cmvAnt!=null?(n.cmvTipo==='real'?'Contra a contagem fechada anterior':'Contra o mês anterior')+` (${fmtN(n.cmvAnt,1)}%).`:''})}<div class="gp-mini">${n.alvo!=null?'alvo '+fmtN(n.alvo,0)+'%':'alvo diferente em cada unidade'}</div>`;}
  if(col==='meta'){if(n.pctMeta==null)return `${tr}<div class="gp-mini">sem meta no mês</div>`;
    const rit=n.velho?100:gpNumRitmo();const ok=n.pctMeta>=rit;
    return `<span class="gp-num-v" style="color:${ok?'var(--green)':'var(--amber)'}">${fmtN(n.pctMeta,0)}%</span><span class="gp-num-med ${ok?'ok':''}" aria-hidden="true"><i style="width:${Math.min(100,n.pctMeta)}%"></i><s style="left:${Math.min(100,rit)}%"></s></span><div class="gp-mini" title="${fmtBRL(n.fat)} de ${fmtBRL(n.meta)} (Meta Alvo). O esperado é a parte do mês que já passou, pelo calendário.">${n.velho?'mês fechado':'esperado hoje '+fmtN(rit,0)+'%'}</div>`;}
  return '';}
function gpNumCliHTML(i,n){const dono=i.socios||'';   // dono/sócio = o campo Sócios do Cadastro do cliente (preenchido pela Lidera)
  return `<div class="nm">${esc(i.o.nome||'')}</div><div class="gp-mini" data-gp-num-dono>${n.grp?`👥 grupo · ${n.nUn} unidade${n.nUn===1?'':'s'}${dono?' · ':''}`:''}${dono?esc(dono):(n.grp?'':'<span style="color:var(--amber)">sem dono no cadastro</span>')}</div>${i.seg?`<div class="gp-mini">${esc(i.seg)}</div>`:''}`;}
function gpNumAbrirHTML(i,n){return n.grp?`<button type="button" class="btn btn-ghost btn-sm" data-gp-num-abrir onclick="event.stopPropagation();gpAbrir('${i.id}','dados')" title="Cliente-grupo: o app abre por uma das unidades">Ver unidades</button>`
  :`<button type="button" class="btn btn-primary btn-sm" data-gp-num-abrir onclick="event.stopPropagation();abrirCliente('${i.id}')" title="Abrir o app deste cliente">Abrir app</button>`;}
function gpNumerosHTML(todos){const linhas=gpNumOrdenar(todos);const pp=GP.pp||25,np=Math.max(1,Math.ceil(linhas.length/pp));if(GP_PAG>np-1)GP_PAG=np-1;
  const ini=GP_PAG*pp,fim=Math.min(linhas.length,ini+pp),pag=gpPagHTML(linhas.length,ini,fim),vis=linhas.slice(ini,fim);
  const col=GP_NUM_COLS.some(c=>c[0]===GP.nord)?GP.nord:'fat',asc=GP.ndir==='asc';
  if(ehMobile())return `<div class="gp-num-ordm"><label for="gp_num_ord" class="gp-mini">Ordenar por</label><select class="gp-fsel" id="gp_num_ord" onchange="GP.nord=this.value;GP.ndir=this.value==='nome'?'asc':'desc';GP_PAG=0;gpPersist();gpRenderResultados()">${GP_NUM_COLS.map(([k,l])=>`<option value="${k}" ${col===k?'selected':''}>${l}</option>`).join('')}</select><button type="button" class="icon-btn" data-gp-num-dir onclick="gpNumOrd('${col}')" title="Inverter a ordem" aria-label="Inverter a ordem">${asc?'↑':'↓'}</button></div>
    <div data-gp-num style="display:flex;flex-direction:column;gap:10px">${vis.map(({i,n})=>`<div class="gp-card gp-num-card" data-gp-num-lin="${i.id}" onclick="gpAbrir('${i.id}','dados')">
      <div class="h"><div style="min-width:0">${gpNumCliHTML(i,n)}</div>${gpNumAbrirHTML(i,n)}</div>
      <div class="gp-num-grid">${GP_NUM_COLS.slice(1).map(([k,l])=>`<div data-gp-num-col="${k}"><div class="k">${l}</div>${gpNumCel(i,n,k)}</div>`).join('')}</div></div>`).join('')}</div><div class="card" style="margin-top:10px">${pag}</div>`;
  return `<div class="card gp-rol-card"><div class="gp-rol" data-gp-rol><table class="gp-tbl gp-num" data-ord="nao" data-gp-num style="min-width:900px"><thead><tr>${GP_NUM_COLS.map(([k,l])=>`<th data-gp-num-col="${k}" aria-sort="${col===k?(asc?'ascending':'descending'):'none'}" class="${k==='nome'?'':'num'}"><button type="button" class="gp-num-th${col===k?' on':''}" onclick="gpNumOrd('${k}')" title="Ordenar por ${l.toLowerCase()}">${l}<span aria-hidden="true">${col===k?(asc?' ▲':' ▼'):''}</span></button></th>`).join('')}<th></th></tr></thead><tbody>
    ${vis.map(({i,n})=>`<tr data-gp-num-lin="${i.id}" onclick="gpAbrir('${i.id}','dados')"><td>${gpNumCliHTML(i,n)}</td>${GP_NUM_COLS.slice(1).map(([k])=>`<td class="num">${gpNumCel(i,n,k)}</td>`).join('')}<td style="text-align:right;white-space:nowrap">${gpNumAbrirHTML(i,n)}</td></tr>`).join('')}
  </tbody></table></div>${pag}</div>`;}
function gpKanbanHTML(list){const padrao=PROJETO_FASES.map(f=>f.nome);const vis=gpEtapasDe(list);   // na ordem do número (#581); Sem plano no fim
  const vazias=padrao.concat(['Concluído']).filter(c=>c!=='Onboarding'&&!vis.some(x=>x.e===c));
  return `<div class="gp-rol gp-rol-kb" data-gp-rol><div class="gp-kb">
    ${vis.map(({e:c,ns})=>{const arr=list.filter(i=>i.etapa===c);const crit=arr.filter(i=>i.sit==='critico').length;
      return `<div class="gp-kb-col"><div class="hd"><div>${gpEtapaNHTML(ns)}${esc(c)}</div><span>${arr.length}${crit?` · <b style="color:var(--red)">${crit} crít.</b>`:''}</span></div><div class="gp-kb-corpo">${arr.map(i=>gpCardHTML(i,true)).join('')}</div></div>`;}).join('')}
  </div></div>${vazias.length?`<div class="gp-mini" style="margin-top:4px">Etapas sem clientes no momento: ${esc(vazias.join(', '))}.</div>`:''}`;}
function gpAgendaHTML(list){const h=hojeISO(),em7=diasSoma(h,7),em30=diasSoma(h,30);
  const reun=[];list.forEach(i=>gpReunioes(i.o).forEach(r=>{if(!r.realizada&&r.data)reun.push({i,r});}));
  const aConf=reun.filter(x=>x.r.data<h).sort((a,b)=>a.r.data.localeCompare(b.r.data));
  const semana=reun.filter(x=>x.r.data>=h&&x.r.data<=em7).sort((a,b)=>(a.r.data+(a.r.hora||'')).localeCompare(b.r.data+(b.r.hora||'')));
  const depois=reun.filter(x=>x.r.data>em7&&x.r.data<=em30).sort((a,b)=>(a.r.data+(a.r.hora||'')).localeCompare(b.r.data+(b.r.hora||'')));
  const tarefas=[];list.forEach(i=>{if(!gpVivo(i))return;i.ts.forEach(t=>{if(!t.feito&&t.prazo&&t.prazo<=em7)tarefas.push({i,t,tipo:'plano'});});gpTarefasOp(i.o).forEach(t=>{const pz=gpOpPrazo(t);if(!t.feito&&pz&&pz<=em7)tarefas.push({i,t:Object.assign({},t,{prazo:pz}),tipo:'op'});});});
  tarefas.sort((a,b)=>a.t.prazo.localeCompare(b.t.prazo));
  const semContato=list.filter(i=>gpVivo(i)&&!i.proxR&&(i.diasSem==null||i.diasSem>GP_DIAS_ATENCAO)).sort((a,b)=>((b.diasSem==null?9999:b.diasSem)-(a.diasSem==null?9999:a.diasSem)));
  const diaSem=d=>['dom','seg','ter','qua','qui','sex','sáb'][new Date(d+'T12:00:00').getDay()];
  const rotDia=d=>d===h?'Hoje':d===diasSoma(h,1)?'Amanhã':diaSem(d)+' · '+fmtDataBR(d).slice(0,5);
  const linhaR=(x,conf)=>`<div class="gp-ag-row ${conf?'conf':''}">
    <div class="d">${fmtDataBR(x.r.data).slice(0,5)}<small>${diaSem(x.r.data)}${x.r.hora?' · '+esc(x.r.hora):''}</small></div>
    <div class="b" onclick="gpAbrir('${x.i.id}','reunioes')"><div class="t">${esc(x.i.o.nome||'')}</div><div class="s">${esc(x.r.tipo||'')}${x.r.resumo?' · '+esc(x.r.resumo):''}</div></div>
    ${conf?`<button class="btn btn-primary btn-sm" style="padding:5px 10px;font-size:11.5px;min-height:0" onclick="gpConfirmarReuniao('${x.i.id}','${x.r.id}')">Aconteceu</button><button class="btn btn-ghost btn-sm" style="padding:5px 10px;font-size:11.5px;min-height:0" onclick="gpReuniaoModal('${x.i.id}','${x.r.id}')">Remarcar</button>`:`<button class="icon-btn" title="Editar" onclick="gpReuniaoModal('${x.i.id}','${x.r.id}')">${icoEdit}</button>`}</div>`;
  const porDia=arr=>{let out='',last='';arr.forEach(x=>{if(x.r.data!==last){last=x.r.data;out+=`<div class="gp-ag-day">${rotDia(x.r.data)}</div>`;}out+=linhaR(x,false);});return out;};
  const bloco=(tit,desc,corpo,vazio)=>`<div class="card card-pad" style="margin-bottom:12px;padding:14px 16px"><div class="ttl" style="font-size:14.5px;font-weight:600">${tit}</div><div class="desc" style="font-size:12.5px;color:var(--muted);margin:2px 0 6px">${desc}</div>${corpo||`<div style="font-size:13px;color:var(--soft);padding:6px 0">${vazio}</div>`}</div>`;
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:12px;align-items:start">
   <div>
    ${aConf.length?bloco('Reuniões a confirmar','Estavam agendadas e a data já passou. Confirme para contar como última reunião.',aConf.map(x=>linhaR(x,true)).join(''),''):''}
    ${bloco('Próximos 7 dias',semana.length+' reunião(ões) agendada(s)',porDia(semana),'Nenhuma reunião agendada para esta semana.')}
    ${depois.length?bloco('Mais adiante','entre 8 e 30 dias',depois.map(x=>linhaR(x,false)).join(''),''):''}
   </div>
   <div>
    ${bloco('Tarefas e demandas: atrasadas e da semana',tarefas.filter(x=>x.t.prazo<h).length+' atrasada(s) · '+tarefas.filter(x=>x.t.prazo>=h).length+' vencendo em 7 dias',tarefas.map(x=>{const atras=x.t.prazo<h;return `<div class="gp-ag-row" style="align-items:flex-start">
      <button class="gp-check" title="Marcar como concluída" onclick="${x.tipo==='op'?`gpOpToggle('${x.i.id}','${x.t.id}')`:`gpConcluir('${x.i.id}','${x.t.id}')`}">${icoGpCheck}</button>
      <div class="b" onclick="${x.tipo==='op'?`gpOpModal('${x.i.id}','${x.t.id}')`:`gpAbrir('${x.i.id}','projeto')`}"><div style="font-size:12.5px;line-height:1.35">${esc(x.t.titulo)}</div><div class="gp-mini"><b style="color:var(--ink)">${esc(x.i.o.nome||'')}</b> · ${x.tipo==='op'?`<span class="tag ${(GP_QUEM[x.t.quem]||GP_QUEM.lidera)[1]}" style="padding:0 6px;font-size:10.5px">${(GP_QUEM[x.t.quem]||GP_QUEM.lidera)[0]}</span>`:'Plano de Guerra'+(x.t.resp?' · '+esc(x.t.resp):'')}</div></div>
      <div style="flex:0 0 auto;font-size:11.5px;text-align:right;color:${atras?'var(--red)':'var(--muted)'};${atras?'font-weight:700':''}">${fmtDataBR(x.t.prazo).slice(0,5)}<div style="font-weight:400">${gpEm(x.t.prazo)}</div></div></div>`;}).join(''),'Nenhuma tarefa atrasada nem vencendo nesta semana.')}
    ${bloco('Sem contato e sem reunião marcada','Há mais de '+GP_DIAS_ATENCAO+' dias sem reunião (ou nunca tiveram) e sem próxima data.',semContato.map(i=>`<div class="gp-ag-row"><div class="b" onclick="gpAbrir('${i.id}','reunioes')"><div class="t">${esc(i.o.nome||'')}</div><div class="s" style="color:${i.diasSem==null||i.diasSem>GP_DIAS_CRITICO?'var(--red)':'var(--amber)'}">${i.diasSem==null?'nenhuma reunião registrada':i.diasSem+' dias sem reunião'} · ${esc(i.etapa)}</div></div><button class="btn btn-ghost btn-sm" style="padding:5px 10px;font-size:11.5px;min-height:0" onclick="gpReuniaoModal('${i.id}','','agendar')">${icoGpCal} Agendar</button></div>`).join(''),'Todos os clientes em andamento têm contato recente ou reunião marcada.')}
   </div></div>`;}

/* ações rápidas */
function gpRefresh(){renderAdminMain();renderAdminList();}
async function gpConcluir(orgId,taskId){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const p=projEnsure(o);const t=p.tarefas.find(x=>x.id===taskId);if(!t)return;
  if(!projPodeMarcar(p,t))return toast('Etapa bloqueada: '+projBloqueioMsg(p,t.fase).toLowerCase());
  t.feito=true;t.feitoEm=hojeISO();const av=projAvancarSePortao(p);if(av)toast('Portão fechado: '+av+' aberta');gpRefresh();toastHtml('Tarefa concluída: '+esc(t.titulo.slice(0,50))+`<a onclick="gpDesfazer('${orgId}','${taskId}')" style="color:var(--gold-soft);font-weight:700;margin-left:10px;cursor:pointer">Desfazer</a>`,5000);await adminSaveKeys(o,['_projeto']);}
async function gpDesfazer(orgId,taskId){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const t=projEnsure(o).tarefas.find(x=>x.id===taskId);if(!t)return;t.feito=false;t.feitoEm='';gpRefresh();toast('Tarefa reaberta');await adminSaveKeys(o,['_projeto']);}
async function gpConfirmarReuniao(orgId,rid){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const r=gpCrm(o).reunioes.find(x=>x.id===rid);if(!r)return;
  r.realizada=true;r.editado=true;gpRefresh();toast('Reunião confirmada. Registre o resumo quando puder.');await adminSaveKeys(o,['_crm']);gpReuniaoModal(orgId,rid);}
let _grModo='feita';
function gpReuniaoModal(orgId,rid,modo){const _g=grupoDe(ADMIN_ORGS.find(x=>x.id===orgId));if(_g&&!rid)orgId=_g.id;const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const crm=gpCrm(o);const r=rid?crm.reunioes.find(x=>x.id===rid):null;const i=gpInfo(o);
  _grModo=r?(r.realizada?'feita':'agendar'):(modo||'feita');const h=hojeISO();
  const faseTarefa=gpFaseParaTarefa(i);
  const emails=((o.dados&&o.dados.equipe)||[]).map(x=>x&&x.email).filter(Boolean);
  modal(`<div class="modal-head"><h3>${r?'Reunião':'Nova reunião'} · ${esc(o.nome||'')}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="pill-filter" style="margin-bottom:14px"><button id="gr_m_feita" class="${_grModo==='feita'?'on':''}" onclick="gpReuniaoModo('feita')">Já aconteceu</button><button id="gr_m_agendar" class="${_grModo==='agendar'?'on':''}" onclick="gpReuniaoModo('agendar')">Agendar</button></div>
    <div class="grid-2">
      <div class="field"><label>Data <span class="hint" id="gr_dia"></span></label><input type="date" class="input" id="gr_data" value="${r?r.data:(_grModo==='agendar'?diasSoma(h,7):h)}" onchange="gpReuniaoDia()"></div>
      <div class="field" id="gr_hora_wrap" style="display:${_grModo==='agendar'?'none':'block'}"><label>Hora <span class="hint">opcional</span></label><input type="time" class="input" id="gr_hora_feita" value="${r&&r.hora?esc(r.hora):''}"></div>
    </div>
    <div class="field"><label>Tipo</label><select class="input" id="gr_tipo">${GP_TIPOS_REUNIAO.map(t=>`<option ${(r?r.tipo:'Acompanhamento')===t?'selected':''}>${t}</option>`).join('')}</select></div>
    <div class="field"><label id="gr_lbl_resumo">${_grModo==='feita'?'Resumo e decisões':'Pauta'}</label><textarea class="input" id="gr_resumo" rows="3" placeholder="${_grModo==='feita'?'O que foi tratado, decisões, pontos de atenção…':'O que será tratado nessa reunião…'}">${esc(r?r.resumo||'':'')}</textarea></div>
    <div id="gr_so_agendar" class="gp-note-box" style="display:${_grModo==='agendar'?'block':'none'}">${gcalFormHTML(o,r)}</div>
    <div id="gr_so_feita" style="display:${_grModo==='feita'?'block':'none'}">
      <div class="gp-note-box" style="padding-top:10px">
        <div style="font-size:13px;font-weight:600">Próximos passos <span class="hint">um por linha</span></div>
        <div class="gp-mini" style="margin:2px 0 8px">Vira uma demanda "Reunião dd/mm · Cliente" em "Tarefas", com cada linha como subtarefa. <span id="gr_prazos"></span> Enter pula para a próxima linha; linhas repetidas não são duplicadas.</div>
        ${grPassosInicial(r)}
        <div class="grid-2" style="align-items:start">
          <div><div style="font-size:12.5px;font-weight:600;margin-bottom:6px;display:flex;align-items:center;gap:6px"><span class="tag tag-navy">Nossos</span><span class="hint">o que a Lidera faz</span></div><div id="gr_pl_lidera">${grPassosHTML('lidera')}</div></div>
          <div><div style="font-size:12.5px;font-weight:600;margin-bottom:6px;display:flex;align-items:center;gap:6px"><span class="tag tag-gold">Do cliente</span><span class="hint">o que cobramos dele</span></div><div id="gr_pl_cliente">${grPassosHTML('cliente')}</div></div>
        </div>
      </div>
      ${r?'':`<div class="grid-2"><div class="field"><label>Próxima reunião <span class="hint">já deixa agendada</span></label><input type="date" class="input" id="gr_prox_data" value="${i.proxR?'':diasSoma(h,14)}" data-ja="${i.proxR?i.proxR.data:''}" oninput="gpReuniaoPrazosTexto()" onchange="gpReuniaoPrazosTexto()"></div><div class="field"><label>Hora</label><input type="time" class="input" id="gr_prox_hora"></div></div>
      ${i.proxR?`<div class="gp-mini" style="margin-top:-8px">Já existe reunião agendada para ${fmtDataBR(i.proxR.data)}. Preencha só se quiser marcar outra.</div>`:''}`}
    </div>
    <details style="margin-top:4px" ${r&&(r.links||r.participantes)?'open':''}><summary class="gp-link" style="font-size:12.5px">Links e participantes <span class="gp-mini">anotações, transcrição, gravação</span></summary>
      <div class="field" style="margin-top:10px"><label>Participantes</label><input class="input" id="gr_part" value="${esc(r?r.participantes||'':'')}" placeholder="Quem participou"></div>
      ${GP_LINKS.map(([k,ic,rot])=>`<div class="field"><label style="display:flex;gap:6px;align-items:center">${ic}${rot}</label><input class="input" id="gr_l_${k}" value="${esc(r&&r.links?r.links[k]||'':'')}" placeholder="https://…"></div>`).join('')}
    </details>
  </div>
  <div class="modal-foot">${r?`<button class="btn btn-ghost" style="color:var(--red);margin-right:auto" onclick="gpReuniaoDel('${orgId}','${rid}')">Excluir</button>`:''}<button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="gr_salvar" onclick="gpReuniaoSalvar('${orgId}','${rid||''}')">${_grModo==='feita'?'Registrar':'Agendar'}</button></div>`,true);
  gpReuniaoDia();gcalFormInit();_grFimManual=!!(r&&r.gcalFim);}
function gpReuniaoDia(){const d=$('#gr_data'),s=$('#gr_dia');if(!d||!s)return;const v=d.value;if(!v){s.textContent='';return;}
  const ds=['domingo','segunda','terça','quarta','quinta','sexta','sábado'][new Date(v+'T12:00:00').getDay()];const h=hojeISO();s.textContent=ds+(v===h?' · hoje':v>h?' · '+gpEm(v):' · '+gpHa(v));
  gpReuniaoPrazosTexto();}
/* texto do #gr_prazos (#432): explica a regra com as datas da reunião aberta (a ata sai na data da reunião; a próxima vem do campo "Próxima reunião", se preenchido) */
function gpReuniaoPrazosTexto(){const pz=$('#gr_prazos'),d=$('#gr_data');if(!pz||!d||!d.value)return;const pd=$('#gr_prox_data');const prox=pd?((pd.value&&pd.value>d.value)?pd.value:((pd.dataset.ja&&pd.dataset.ja>d.value)?pd.dataset.ja:'')):'';const x=gpReuniaoPrazos(d.value,prox);const f=iso=>fmtDataBR(iso).slice(0,5);
  pz.textContent='Cobrança a partir do envio da ata ('+f(x.ata)+'), em dias úteis. Do cliente: cobrar em D+1 ('+f(x.d1)+') e de novo em D+3 ('+f(x.d3)+', quando também entra na pauta da próxima reunião); se passar a reunião seguinte e continuar aberta, vira bloqueio não resolvido (no máximo D+10, '+f(x.d10)+'). Nossas: '+(prox?'1 dia útil antes da próxima reunião ('+f(x.nossa)+')':'sem reunião marcada, D+5 ('+f(x.nossa)+')')+'. As subtarefas herdam o prazo da demanda.';}
function gpReuniaoPassos(){const t=$('#gr_passos'),b=$('#gr_criar_box');if(t&&b)b.style.display=t.value.trim()?'block':'none';}
/* próximos passos da reunião: linhas independentes; o prazo vem da regra de gpReuniaoPrazos (#415), não de cada linha */
let _grPassos={lidera:[],cliente:[]};
function grPassosInicial(r){const h=hojeISO();const d7='';const deTexto=(txt,quem)=>gpOpLinhas(txt).map(t=>({t,p:''}));
  if(r&&Array.isArray(r.passosItens)&&r.passosItens.length){_grPassos={lidera:r.passosItens.filter(x=>x.quem!=='cliente').map(x=>({t:x.t||'',p:x.p||''})),cliente:r.passosItens.filter(x=>x.quem==='cliente').map(x=>({t:x.t||'',p:x.p||''}))};}
  else _grPassos={lidera:deTexto(r?(r.passosLidera!=null?r.passosLidera:(r.passos||'')):'','lidera'),cliente:deTexto(r?r.passosCliente||'':'','cliente')};
  ['lidera','cliente'].forEach(q=>{if(!_grPassos[q].length)_grPassos[q]=[{t:'',p:d7}];});return '';}
function grPassosLer(q){const box=$('#gr_pl_'+q);if(!box)return;_grPassos[q]=[...box.querySelectorAll('.gr-pl')].map(row=>({t:(row.querySelector('.gr-pl-t').value||'').trim(),p:''}));}
function grPassosHTML(q){const rows=_grPassos[q]||[];const ph=q==='cliente'?'Ex.: Enviar as notas de agosto':'Ex.: Revisar as fichas técnicas';
  return rows.map((x,i)=>`<div class="gr-pl" style="display:grid;grid-template-columns:minmax(0,1fr) 28px;gap:6px;align-items:center;margin-bottom:6px">
    <input class="input gr-pl-t" value="${esc(x.t)}" placeholder="${ph}" style="padding:8px 10px;font-size:13px;min-width:0" onkeydown="if(event.key==='Enter'){event.preventDefault();grPassoAdd('${q}',${i});}">
    <button class="icon-btn" title="Remover linha" style="width:28px;height:28px" onclick="grPassoDel('${q}',${i})">${icoX}</button></div>`).join('')
    +`<a class="gp-link" style="font-size:12px" onclick="grPassoAdd('${q}')">+ outra linha</a>`;}
function grPassosDesenhar(q,focoIdx){const box=$('#gr_pl_'+q);if(!box)return;box.innerHTML=grPassosHTML(q);if(focoIdx!=null){const t=box.querySelectorAll('.gr-pl-t')[focoIdx];if(t)t.focus();}}
function grPassoAdd(q,depois){grPassosLer(q);const rows=_grPassos[q];const nova={t:'',p:''};
  if(depois!=null&&depois<rows.length-1)rows.splice(depois+1,0,nova);else rows.push(nova);grPassosDesenhar(q,depois!=null?depois+1:rows.length-1);}
function grPassoDel(q,i){grPassosLer(q);_grPassos[q].splice(i,1);if(!_grPassos[q].length)_grPassos[q]=[{t:'',p:''}];grPassosDesenhar(q);}
function grPassosColher(){['lidera','cliente'].forEach(grPassosLer);const out=[];['lidera','cliente'].forEach(q=>(_grPassos[q]||[]).forEach(x=>{if(x.t&&x.t.length>1)out.push({quem:q,t:x.t,p:x.p||''});}));return out;}
/* Regra de prazo da ata (#432, no lugar da do #415). A ÂNCORA é a data de ENVIO DA ATA (t.ataEnvio, campo da demanda; quem cria pelo modo reunião grava a data da reunião).
   Dia útil = segunda a sexta; feriado conta como dia útil. Do cliente: D+1 aparece em "Cobrar hoje"; D+3, se aberta, volta em "Cobrar hoje" e fica "Na pauta" da próxima reunião;
   passou a reunião seguinte e continua aberta (no máximo D+10) = "Bloqueio não resolvido". Nossa: 1 dia útil antes da próxima reunião; sem reunião marcada, D+5.
   Os marcos e o estado são CALCULADOS na hora (gpMarcos, gpCobrarEstado), nunca gravados. Demanda sem ataEnvio continua só com o prazo que já tem. */
const GP_COBRAR_D1=1,GP_COBRAR_D3=3,GP_BLOQ_MAX=10,GP_NOSSA_ANTES=1,GP_NOSSA_SEM_REUNIAO=5;
function diasUteisSoma(iso,n){let d=iso;if(!d)return d;let k=+n||0;while(k>0){d=diasSoma(d,1);const w=new Date(d+'T12:00:00').getDay();if(w!==0&&w!==6)k--;}return d;}
function diasUteisAntes(iso,n){let d=iso;if(!d)return d;let k=+n||0;while(k>0){d=diasSoma(d,-1);const w=new Date(d+'T12:00:00').getDay();if(w!==0&&w!==6)k--;}return d;}
/* dias úteis de a (fora) até b (dentro); 0 se b não passa de a */
function diasUteisEntre(a,b){if(!a||!b||b<=a)return 0;let n=0,d=a;while(d<b){d=diasSoma(d,1);const w=new Date(d+'T12:00:00').getDay();if(w!==0&&w!==6)n++;}return n;}
function gpMarcos(ata,proxReuniao){if(!ata)return null;
  let nossa=(proxReuniao&&proxReuniao>ata)?diasUteisAntes(proxReuniao,GP_NOSSA_ANTES):diasUteisSoma(ata,GP_NOSSA_SEM_REUNIAO);if(nossa<ata)nossa=ata;
  return {ata,d1:diasUteisSoma(ata,GP_COBRAR_D1),d3:diasUteisSoma(ata,GP_COBRAR_D3),d10:diasUteisSoma(ata,GP_BLOQ_MAX),nossa,prox:proxReuniao||''};}
function gpReuniaoPrazos(data,prox){const m=gpMarcos(data,prox);return Object.assign({cliente:m.d3,lidera:m.nossa},m);}
/* Estado de cobrança de uma demanda DO CLIENTE em aberto, no dia h. reun = datas (ISO) das reuniões do cliente, feitas ou agendadas.
   hoje = é dia de cobrar (D+1 ou D+3); pauta = já passou D+3 e ainda não virou bloqueio; bloqueio = passou a reunião seguinte ao envio (ou D+10, o que vier antes). idade = dias úteis desde o envio. */
function gpCobrarEstado(t,h,reun){const r={marco:'',hoje:false,pauta:false,bloqueio:false,idade:0,m:null};
  if(!t||t.feito||t.quem!=='cliente'||!t.ataEnvio)return r;
  const seg=(reun||[]).filter(d=>d&&d>t.ataEnvio).sort()[0]||'';const m=gpMarcos(t.ataEnvio,seg);r.m=m;
  const limite=(seg&&seg<m.d10)?seg:m.d10;r.idade=diasUteisEntre(t.ataEnvio,h);
  if(h>limite){r.bloqueio=true;return r;}
  if(h===m.d1){r.hoje=true;r.marco='d1';}
  if(h===m.d3){r.hoje=true;r.marco='d3';}
  if(h>=m.d3)r.pauta=true;
  return r;}
function gpProxReuniaoApos(o,ata,exceto){return gpReunioesGrupo(o).filter(x=>x.data&&x.data>ata&&x.id!==exceto).map(x=>x.data).sort()[0]||'';}
function gpOpEstado(o,t,h){return gpCobrarEstado(t,h||hojeISO(),gpReunioesGrupo(o).map(r=>r.data));}
/* Depende de: uma demanda do mesmo cliente que precisa terminar antes. Nunca em ciclo (A depende de B que depende de A). */
function gpDepCiclo(ts,id,depId){if(!id||!depId)return false;if(id===depId)return true;const seen={};let c=depId;while(c&&!seen[c]){if(c===id)return true;seen[c]=1;const x=ts.find(y=>y.id===c);c=x&&x.dependeDe;}return false;}
function gpBloqueadaPor(ts,t){if(!t||t.feito||!t.dependeDe)return null;const d=ts.find(y=>y.id===t.dependeDe);return d&&!d.feito?d:null;}
/* Cada reunião registrada vira UMA demanda por lado (nossa / do cliente): "Reunião dd/mm · Cliente", e cada próximo passo é uma subtarefa.
   Demanda e subtarefas herdam o prazo de gpReuniaoPrazos, para a ordem nunca inverter. Editar a reunião acrescenta os passos novos na mesma demanda. */
function gpOpCriarItens(o,itens,r,prox){let n=0;const rid=(r&&r.id)||(typeof r==='string'?r:'');const data=(r&&r.data)||hojeISO();const ts=gpTarefasOp(o);const ata=(r&&r.ataEnvio)||data;const pz=gpReuniaoPrazos(ata,prox||gpProxReuniaoApos(o,ata,rid));
  ['lidera','cliente'].forEach(quem=>{const its=itens.filter(x=>x.quem===quem&&x.t&&x.t.length>1);if(!its.length)return;const prazo=pz[quem];
    let t=ts.find(x=>x.deReuniao===rid&&x.quem===quem&&Array.isArray(x.subs));
    if(!t){t=gpOpNova(o,'Reunião '+fmtDataBR(data).slice(0,5)+' · '+(o.nome||''),quem,'',{deReuniao:rid,reuniaoData:data,ataEnvio:ata});t.subs=[];}
    its.forEach(x=>{if(gpSubs(t).some(s=>lmNorm(s.t)===lmNorm(x.t)))return;gpSubs(t).push({id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),t:x.t,feito:false,feitoEm:'',prazo});n++;});
    t.prazo=prazo;
    if(t.feito&&gpSubsInfo(t).abertas){t.feito=false;t.feitoEm='';}});
  return n;}
function gpReuniaoModo(m){_grModo=m;['feita','agendar'].forEach(x=>{const b=$('#gr_m_'+x);if(b)b.classList.toggle('on',x===m);});
  const s=$('#gr_so_feita');if(s)s.style.display=m==='feita'?'block':'none';const sa=$('#gr_so_agendar');if(sa)sa.style.display=m==='agendar'?'block':'none';const l=$('#gr_lbl_resumo');if(l)l.textContent=m==='feita'?'Resumo e decisões':'Pauta';
  const hw=$('#gr_hora_wrap');if(hw)hw.style.display=m==='agendar'?'none':'block';{const a=$('#gr_hora'),f=$('#gr_hora_feita');if(a&&f){if(m==='agendar'&&!a.value&&f.value){a.value=f.value;gcalIniMudou();}if(m==='feita'&&!f.value&&a.value)f.value=a.value;}}const sv=$('#gr_salvar');if(sv)sv.textContent=m==='feita'?'Registrar':'Agendar';
  const rs=$('#gr_resumo');if(rs)rs.placeholder=m==='feita'?'O que foi tratado, decisões, pontos de atenção…':'O que será tratado nessa reunião…';
  const d=$('#gr_data');const h=hojeISO();if(d){if(m==='agendar'&&d.value<=h)d.value=diasSoma(h,7);if(m==='feita'&&d.value>h)d.value=h;}gpReuniaoDia();}
async function gpReuniaoSalvar(orgId,rid){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const crm=gpCrm(o);const h=hojeISO();
  const data=$('#gr_data').value;if(!data)return toast('Informe a data');
  const feita=_grModo==='feita';if(feita&&data>h)return toast('Reunião que já aconteceu não pode ter data futura. Use "Agendar".');if(!feita&&data<h)return toast('Para uma reunião que já passou, use "Já aconteceu".');
  let r=rid?crm.reunioes.find(x=>x.id===rid):null;if(!r){r={id:uid()};crm.reunioes.push(r);}
  const horaSel=feita?(($('#gr_hora_feita')||{}).value||(($('#gr_hora')||{}).value)||''):(($('#gr_hora')||{}).value||'');
  if(!feita&&!horaSel)return toast('Informe o horário de início');
  Object.assign(r,{data,hora:horaSel,tipo:$('#gr_tipo').value,resumo:($('#gr_resumo').value||'').trim(),realizada:feita,participantes:(($('#gr_part')||{}).value||'').trim(),editado:true});
  {const lk={};GP_LINKS.forEach(([k])=>{const v=(($('#gr_l_'+k)||{}).value||'').trim();if(v)lk[k]=v;});if(Object.keys(lk).length)r.links=lk;else delete r.links;}
  const keys=['_crm'];let criadas=0;
  if(feita){const itens=grPassosColher();r.passosItens=itens;r.passosLidera=itens.filter(x=>x.quem==='lidera').map(x=>x.t).join('\n');r.passosCliente=itens.filter(x=>x.quem==='cliente').map(x=>x.t).join('\n');delete r.passos;
    const pd=$('#gr_prox_data');const prox=(pd&&pd.value&&pd.value>h)?pd.value:'';
    if(prox&&!crm.reunioes.some(x=>!x.realizada&&x.data===prox))crm.reunioes.push({id:uid(),data:prox,hora:($('#gr_prox_hora')&&$('#gr_prox_hora').value)||'',tipo:'Acompanhamento',resumo:'',realizada:false});
    criadas+=gpOpCriarItens(o,itens,r,prox);}
  const querGoogle=!feita&&$('#gr_gcal')&&$('#gr_gcal').checked&&data>=h;const gOpts=feita?{}:gcalLerForm();
  if(!feita){r.gcalCal=gOpts.calendarId;r.gcalTitulo=gOpts.titulo||('PLL - '+(o.nome||''));r.gcalConv=gOpts.convidados;r.gcalFim=gOpts.horaFim||'';if(!gOpts.titulo)delete gOpts.titulo;}
  closeModal();gpRefresh();toast((feita?'Reunião registrada':'Reunião agendada')+(criadas?' · '+criadas+' subtarefa(s) na demanda da reunião':'')+(querGoogle?' · criando no Google Agenda…':''));
  await adminSaveKeys(o,keys);
  if(querGoogle){const g=await gpAgendaGoogle(o,r,r.gcalId?'atualizar':'criar',gOpts);
    if(g&&g.ok){if(g.eventId)r.gcalId=g.eventId;if(g.calendarId)r.gcalCal=g.calendarId;r.links=Object.assign({},r.links||{},g.link?{evento:g.link}:{},g.meet?{meet:g.meet}:{});if(g.registros)r.meetCfg=g.registros;gpRefresh();await adminSaveKeys(o,['_crm']);
      const ag=gcalAgendas().find(a=>a.id===r.gcalCal);toast('No Google Agenda'+(ag?' ('+ag.nome+')':'')+(g.meet?' com Meet':'')+(gOpts.convidar&&(gOpts.convidados||[]).length?' · convite enviado':''),3500);
      if(g.registros&&g.registros.ok===false)toast('Evento criado, mas a sala do Meet NÃO ficou como pedido: '+(g.registros.motivo||'erro')+'. Abra o evento no Google Agenda e confira as opções do Meet.',9000);
      else if(g.registros&&g.registros.ok){const liga=[g.registros.gravar&&'gravação',g.registros.transcrever&&'transcrição',g.registros.notas&&'anotações do Gemini',g.registros.moderacao&&'gerenciamento de organizadores'].filter(Boolean);toast('Sala do Meet conferida: '+(liga.length?liga.join(', ')+' ligados':'sem registros automáticos')+'.',6000);}}
    else toast('Ficou só no Flow: '+((g&&g.motivo)||'erro')+'. Use o botão "Criar no Google Agenda" na linha do tempo.');}}
async function gpReuniaoDel(orgId,rid){if(!confirm('Excluir esta reunião do histórico?'))return;const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const crm=gpCrm(o);
  {const rr=crm.reunioes.find(x=>x.id===rid);if(rr&&rr.gcalId&&!rr.realizada&&rr.data>=hojeISO()&&confirm('Excluir também o evento do Google Agenda? O cliente convidado recebe o aviso de cancelamento.')){const g=await gpAgendaGoogle(o,rr,'excluir',{convidar:true});if(!(g&&g.ok))toast('Não consegui excluir no Google: '+((g&&g.motivo)||'erro'));}}crm.reunioes=crm.reunioes.filter(x=>x.id!==rid);(_crmDel[o.id]=_crmDel[o.id]||new Set()).add(rid);closeModal();gpRefresh();await adminSaveKeys(o,['_crm']);}
let _gpNotaT=null;
function gpNotas(orgId,v){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;gpCrm(o).notas=v;const st=$('#gp_nota_st');if(st){st.textContent='Salvando…';st.style.color='var(--amber)';}
  clearTimeout(_gpNotaT);_gpNotaT=setTimeout(async()=>{const ok=await adminSaveKeys(o,['_crm']);const s=$('#gp_nota_st');if(s){s.textContent=ok?'Salvo ✓':'Erro';s.style.color=ok?'var(--green)':'var(--red)';}},800);}
async function gpEtapaManual(orgId,v){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;gpCrm(o).etapaManual=v||'';gpRefresh();await adminSaveKeys(o,['_crm']);}
/* aba Reuniões do cliente: linha do tempo do cliente (e do grupo, quando o dono tem várias unidades) */
let gpHistQ='';
function gpHistBusca(v){gpHistQ=v;const el=$('#gp_timeline');const o=projCur();if(el&&o)el.innerHTML=gpTimelineHTML(o);}
let _gpCtxT=null;
function gpContexto(orgId,v){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;gpCrm(o).contexto=v;gpCrm(o).contextoAuto=false;const st=$('#gp_ctx_st');if(st){st.textContent='Salvando…';st.style.color='var(--amber)';}
  clearTimeout(_gpCtxT);_gpCtxT=setTimeout(async()=>{const ok=await adminSaveKeys(o,['_crm']);const s=$('#gp_ctx_st');if(s){s.textContent=ok?'Salvo ✓':'Erro';s.style.color=ok?'var(--green)':'var(--red)';}},800);}
function gpTimelineHTML(o){const h=hojeISO();const grupo=gpGrupo(o).length>1;const q=lmNorm(gpHistQ);
  let rs=gpReunioesGrupo(o).slice().sort((a,b)=>((b.data||'')+(b.hora||'')).localeCompare((a.data||'')+(a.hora||'')));
  if(q)rs=rs.filter(r=>lmNorm([r.titulo,r.tipo,r.resumo,r.passos,(r.acoes||[]).join(' '),r.participantes,r._un].join(' ')).includes(q));
  if(!rs.length)return `<div style="font-size:13px;color:var(--soft);padding:14px 0;text-align:center">${q?'Nada encontrado no histórico com esse termo.':'Nenhuma reunião registrada ainda. Registre a primeira para o painel passar a medir o tempo sem contato.'}</div>`;
  const tituloPadrao=lmNorm('PLL - '+(o.nome||''));
  return rs.map(r=>{const fut=!r.realizada&&r.data>=h,pend=!r.realizada&&r.data<h;const dono=r._org||o.id;const orgDono=ADMIN_ORGS.find(x=>x.id===dono)||o;
    const acoes=Array.isArray(r.acoes)?r.acoes:[];const virou=new Set(r.acoesTarefa||[]);const cor=fut?'var(--navy)':pend?'var(--amber)':'var(--green)';
    const tit=(r.titulo||'').trim();const mostraTit=tit&&lmNorm(tit)!==tituloPadrao&&lmNorm(tit)!==lmNorm(o.nome||'');
    return `<div class="gp-tl">
      <div class="dt"><b><span class="dot" style="background:${cor}"></span>${fmtDataBR(r.data).slice(0,5)}</b><small>${(r.data||'').slice(0,4)}${r.hora?' · '+esc(r.hora):''}</small><small>${fut?gpEm(r.data):gpHa(r.data)}</small></div>
      <div class="bd">
        <div class="meta"><span class="tag ${fut?'tag-navy':pend?'tag-amber':'tag-green'}">${fut?'agendada':pend?'a confirmar':'realizada'}</span><span>${esc(r.tipo||'')}</span>${grupo?`<span class="tag tag-gray" title="Unidade em que a reunião está registrada">${icoGpBuild}${esc(r._un||'')}</span>`:''}${r.origem==='gemini'?`<span title="Resumo gerado a partir das anotações e da transcrição do Gemini" style="display:inline-flex;gap:3px;align-items:center;font-size:11px">${icoGpSpark}Gemini</span>`:r.origem==='agenda'?`<span title="Veio do Google Agenda${r.semAnotacoes?'. Não há anotações do Gemini para esta data: confira se a reunião aconteceu e registre o resumo.':''}" style="display:inline-flex;gap:3px;align-items:center;font-size:11px;color:${r.semAnotacoes?'var(--amber)':'var(--soft)'}">${icoGpCal}da agenda${r.semAnotacoes?' · sem anotações':''}</span>`:''}</div>
        ${mostraTit?`<div style="font-size:12.5px;font-weight:600;margin-top:3px">${esc(tit)}</div>`:''}
        ${r.participantes?`<div class="gp-mini" style="margin-top:2px;display:flex;gap:4px;align-items:center">${icoGpUsers}${esc(r.participantes)}</div>`:''}
        ${r.resumo?`<div class="res">${esc(r.resumo)}</div>`:''}
        ${acoes.length?`<div class="sec">Ações combinadas</div>${acoes.map((a,k)=>`<div class="ac"><span>• ${esc(a)}</span>${virou.has(k)?`<span class="gp-mini" style="color:var(--green);white-space:nowrap">✓ virou demanda</span>`:`<span style="flex:0 0 auto;white-space:nowrap;font-size:11px"><a class="gp-link" style="font-size:11px" onclick="gpAcaoTarefa('${dono}','${r.id}',${k},'lidera')" title="Vira uma demanda nossa, com prazo de 7 dias">+ nossa</a> · <a class="gp-link" style="font-size:11px;color:var(--gold)" onclick="gpAcaoTarefa('${dono}','${r.id}',${k},'cliente')" title="Vira uma demanda do cliente, com prazo de 7 dias">+ do cliente</a></span>`}</div>`).join('')}`:''}
        ${(r.passosLidera||r.passosCliente||r.passos)?`<div class="sec">Próximos passos</div>${(function(){const it=Array.isArray(r.passosItens)?r.passosItens:null;const col=(quem,tag,rot,txt)=>{const lin=it?it.filter(x=>x.quem===quem):null;if(it?!lin.length:!txt)return '';return `<div style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;margin-bottom:4px"><span class="tag ${tag}" style="flex:0 0 auto">${rot}</span><div style="min-width:0;color:var(--ink)">${it?lin.map(x=>`<div>${esc(x.t)}${x.p?` <span class="gp-mini">· ${fmtDataBR(x.p).slice(0,5)}</span>`:''}</div>`).join(''):`<div style="white-space:pre-wrap">${esc(txt)}</div>`}</div></div>`;};return col('lidera','tag-navy','Nossos',r.passosLidera)+col('cliente','tag-gold','Do cliente',r.passosCliente);})()}${(!r.passosLidera&&!r.passosCliente&&r.passos)?`<div style="font-size:12.5px;white-space:pre-wrap;color:var(--ink)">${esc(r.passos)}</div>`:''}`:''}
        <div>${gpLinksHTML(r,false)}${(fut&&!(r.links&&r.links.evento))?`<a class="gp-lk dash" href="${esc(gpGcalLink(orgDono,r))}" target="_blank" rel="noopener" title="Abre o Google Agenda com o evento preenchido e os e-mails do cliente como convidados">${icoGpCal}Criar no Google Agenda</a>`:''}</div>
      </div>
      <div class="acts">${pend?`<button class="btn btn-primary btn-sm" style="padding:5px 10px;font-size:11.5px;min-height:0" onclick="gpConfirmarReuniao('${dono}','${r.id}')">Aconteceu</button>`:''}<button class="icon-btn" title="Editar" onclick="gpReuniaoModal('${dono}','${r.id}')">${icoEdit}</button></div></div>`;}).join('');}
function reunioesHTML(o){const i=gpInfo(o);const crm=ADMIN_CRM[o.id]||{};const grupo=gpGrupo(o);const todas=gpReunioesGrupo(o);const feitas=todas.filter(r=>r.realizada);const mob=ehMobile();
  const ultima=feitas.slice().sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0];
  const acoesAbertas=ultima?((ultima.acoes||[]).length-((ultima.acoesTarefa||[]).length)):0;
  const notas=`
    <div class="field"><label>Retrato do cliente <span class="hint" id="gp_ctx_st"></span></label><div class="gp-mini" style="margin:-3px 0 6px">Quem é, onde está o projeto, números e pontos sensíveis.</div><textarea class="input" rows="${mob?4:6}" placeholder="Resumo de quem é o cliente, situação do projeto, números e pontos sensíveis…" oninput="gpContexto('${o.id}',this.value)">${esc(crm.contexto||'')}</textarea></div>
    <div class="field"><label>Anotações livres <span class="hint" id="gp_nota_st"></span></label><textarea class="input" rows="3" placeholder="Combinados, lembretes, observações…" oninput="gpNotas('${o.id}',this.value)">${esc(crm.notas||'')}</textarea></div>
    <div class="field" style="margin:0"><label>Etapa atual do projeto</label><select class="input" style="padding:8px 10px;font-size:13px" onchange="gpEtapaManual('${o.id}',this.value)"><option value="">Automática${i.etapaAuto&&i.etapa?' · '+esc(i.etapa):''}</option>${i.fases.map(f=>`<option value="${esc(f)}" ${crm.etapaManual===f?'selected':''}>${esc(f)}</option>`).join('')}</select><div class="gp-mini" style="margin-top:4px">Automática = calculada pelas tarefas concluídas. Só force quando o plano não refletir a realidade.</div></div>
    <div class="gp-mini" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">${feitas.length} reunião(ões) realizada(s)${feitas.length?' desde '+fmtDataBR(feitas.map(r=>r.data).sort()[0]):''}.${acoesAbertas>0?` <span style="color:var(--amber)">${acoesAbertas} ação(ões) da última reunião ainda fora do projeto.</span>`:''} Área interna: o cliente não tem acesso.</div>`;
  const tl=`<div class="card card-pad" style="padding:${mob?'12px 14px':'14px 18px'}">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
      <div><div style="font-size:15px;font-weight:600">Linha do tempo <span class="gp-mini">${todas.length} registro${todas.length===1?'':'s'}</span></div>${grupo.length>1?`<div class="gp-mini">Junta as ${grupo.length} unidades do dono: ${esc(grupo.map(u=>u.nome).join(', '))}.</div>`:''}</div>
      <div class="gp-tl-btns"><button class="btn btn-ghost btn-sm" onclick="gpReuniaoModal('${o.id}','','agendar')">${icoGpCal} Agendar</button><button class="btn btn-primary btn-sm" onclick="gpReuniaoModal('${o.id}')">${icoPlus} Registrar reunião</button></div>
    </div>
    <div class="gp-search" style="margin-bottom:4px">${icoGpSearch}<input class="input" value="${esc(gpHistQ)}" placeholder="Buscar no histórico (CMV, ficha técnica, preço…)" oninput="gpHistBusca(this.value)" style="padding:8px 10px 8px 34px;font-size:13px"></div>
    <div id="gp_timeline">${gpTimelineHTML(o)}</div></div>`;
  if(mob)return `<details class="card card-pad" style="padding:12px 14px;margin-bottom:12px"><summary style="cursor:pointer;font-weight:700;font-size:13.5px;list-style:none;display:flex;justify-content:space-between;align-items:center">Retrato, anotações e etapa <span class="gp-mini">toque para abrir</span></summary><div style="margin-top:12px">${notas}</div></details>${tl}`;
  return `<div class="gp-reun-grid">${tl}<div class="gp-side"><div class="card card-pad" style="padding:14px 16px;position:sticky;top:0">${notas}</div></div></div>`;}
function gpExportCSV(){const list=gpFiltrar(gpCarteira());const cab=['Cliente','Segmento','Consultor','Situação','Motivos','Etapa atual','Etapa (feitas/total)','Projeto %','Próxima tarefa','Responsável','Prazo','Tarefas atrasadas','Última reunião','Dias sem reunião','Próxima reunião','Último movimento'];
  const q=v=>'"'+(''+(v==null?'':v)).replace(/"/g,'""')+'"';
  const linhas=list.map(i=>[i.o.nome,i.seg,consNome(i.o.consultor_id),(GP_SIT[i.sit]||[''])[0],i.motivos.map(m=>m.t).join('; '),i.etapa,i.etapaTot?i.etapaFeitas+'/'+i.etapaTot:'',i.pct,i.prox?i.prox.titulo:'',i.prox?i.prox.resp||'':'',i.prox&&i.prox.prazo?fmtDataBR(i.prox.prazo):'',i.atr.length,i.ultR?fmtDataBR(i.ultR.data):'',i.diasSem==null?'':i.diasSem,i.proxR?fmtDataBR(i.proxR.data):'',i.ultAtiv?fmtDataBR(i.ultAtiv):''].map(q).join(';'));
  const blob=new Blob(['﻿'+cab.map(q).join(';')+'\n'+linhas.join('\n')],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='gestao-projetos-'+hojeISO()+'.csv';document.body.appendChild(a);a.click();a.remove();toast('Planilha exportada com '+list.length+' cliente(s)');}

/* ===== Importar plano de projeto de um PDF =====
   O PDF vem de outro app, então o layout é desconhecido: a leitura é por heurística
   (o que parece etapa vs o que parece tarefa) e SEMPRE passa por uma tela de conferência
   antes de gravar. Nunca importa direto: é o plano do cliente. */
const PROJ_RE_ETAPA=/^(etapa|fase|m[óo]dulo|sprint|bloco|passo)\b/i;
const PROJ_RE_BULLET=/^[\u2022\u25AA\u25CF\u25E6\u00B7\-\u2013\u2014\*\u2610\u2611\u2612\u2713\u2714\[\]xX\s]+/;
const PROJ_RE_DATA=/(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{2,4})/;
const PROJ_RE_LIXO=/^(p[áa]gina|page)\s*\d+|^\d+\s*\/\s*\d+$|^https?:|^www\.|^\d{1,2}\s*$/i;
function projPdfData(txt){const m=txt.match(PROJ_RE_DATA);if(!m)return '';
  let[,d,mo,a]=m;a=a.length===2?('20'+a):a;
  const dd=+d,mm=+mo;if(dd<1||dd>31||mm<1||mm>12)return '';
  return a+'-'+String(mm).padStart(2,'0')+'-'+String(dd).padStart(2,'0');}
function projPdfLimpa(t){return (t||'').replace(/\s+/g,' ').trim();}
/* decide se a linha abre uma etapa nova */
function projPdfEhEtapa(t){
  if(PROJ_RE_ETAPA.test(t))return true;
  if(/^\d{1,2}\s*[\.\)\-]\s*\S/.test(t)&&t.length<=70&&!PROJ_RE_BULLET.test(t))return true;   // "1. Gestão Financeira"
  if(/[:：]\s*$/.test(t)&&t.length<=70)return true;                                            // "Financeiro:"
  const semAcento=t.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(t.length<=48&&semAcento===semAcento.toUpperCase()&&/[A-Z]{3}/.test(semAcento)&&!/\d{2}[\/\.]/.test(t))return true; // TÍTULO EM CAIXA ALTA
  return false;}
/* Modelo Lidera "Plano de Guerra" (PDF gerado por nós): cada etapa tem "ETAPA nn / Nome" e um bloco
   "ATIVIDADES DA ETAPA" com itens "▸". Só esse bloco vira tarefa; metas-âncora, resumo da jornada,
   KPIs e marcos ficam de fora. Item quebrado em duas linhas é emendado. */
function projPdfParsePLL(pages){
  const fases=[];let etapaNum='',etapaNome='',modo=null,pend=null,atual=null;
  const flush=()=>{if(pend!==null&&atual){const t=projPdfLimpa(pend);if(t.length>2)atual.tarefas.push({titulo:t,prazo:'',feito:false});}pend=null;};
  pages.forEach(rows=>{const L=rows.map(r=>projPdfLimpa(r.items.map(i=>i.str).join(' '))).filter(Boolean);
    for(let k=0;k<L.length;k++){const t=L[k];
      const m=t.match(/^ETAPA\s*(\d{1,2})?\s*(.*)$/i);
      if(m&&!/DESSA ETAPA|DA ETAPA/i.test(t)){flush();modo=null;let num=m[1]||'',nome=projPdfLimpa(m[2]||'');
        // o número grande da etapa pode cair na linha do nome, na de baixo ou junto do subtítulo: olha as 3 linhas seguintes
        const mm=nome.match(/^(\d{1,2})\s+(.+)$/);if(mm&&!num){num=mm[1];nome=mm[2];}
        for(let j=k+1;j<Math.min(L.length,k+4)&&(!num||!nome);j++){const x=L[j];const mn=x.match(/^(\d{1,2})(?:\s|$)/);
          if(!num&&mn){num=mn[1];continue;}
          if(!nome&&!/^\d/.test(x)&&!/^(POR QUE|ATIVIDADES)/i.test(x))nome=x;}
        etapaNum=num;etapaNome=projPdfLimpa(nome);continue;}
      if(/^ATIVIDADES DA ETAPA/i.test(t)){flush();modo='ativ';
        const nomeFull=(etapaNum?'Etapa '+etapaNum.padStart(2,'0')+' · ':'')+(etapaNome||'Etapa');
        atual=fases.find(f=>f.nome===nomeFull);if(!atual){atual={nome:nomeFull,tarefas:[]};fases.push(atual);}continue;}
      if(modo!=='ativ')continue;
      if(/^(INDICADORES DE SUCESSO|KPIS?\b|MARCO DESSA ETAPA|[\u25C6\u25C7])/i.test(t)){flush();modo=null;continue;}
      if(/^[\u25B8\u25BA\u25B6\u2023\u25CF\u2022]/.test(t)){flush();pend=t.replace(/^[\u25B8\u25BA\u25B6\u2023\u25CF\u2022\s]+/,'');}
      else if(pend!==null)pend+=' '+t;   // continuação do item na linha de baixo
    }
    flush();modo=null;});
  return fases.filter(f=>f.tarefas.length);}
function projPdfParse(pages){
  const txtTudo=pages.map(rows=>rows.map(r=>r.items.map(i=>i.str).join(' ')).join('\n')).join('\n');
  if(/ATIVIDADES DA ETAPA/i.test(txtTudo)){const f=projPdfParsePLL(pages);if(f.length)return f;}
  const linhas=[];
  pages.forEach(rows=>rows.forEach(r=>{const t=projPdfLimpa(r.items.map(i=>i.str).join(' '));
    if(t&&!PROJ_RE_LIXO.test(t))linhas.push(t);}));
  const fases=[];let atual=null;
  linhas.forEach(t=>{
    const ehBullet=PROJ_RE_BULLET.test(t)&&projPdfLimpa(t.replace(PROJ_RE_BULLET,'')).length>2;
    if(!ehBullet&&projPdfEhEtapa(t)){
      atual={nome:projPdfLimpa(t.replace(/[:：]\s*$/,'')),tarefas:[]};fases.push(atual);return;}
    let corpo=projPdfLimpa(t.replace(PROJ_RE_BULLET,''));
    if(corpo.length<3)return;
    const prazo=projPdfData(corpo);
    if(prazo)corpo=projPdfLimpa(corpo.replace(PROJ_RE_DATA,''));
    corpo=projPdfLimpa(corpo.replace(/[\-\u2013\u2014\s]+$/,''));
    if(corpo.length<3)return;
    if(!atual){atual={nome:'Importado',tarefas:[]};fases.push(atual);}
    const feito=/^[\u2611\u2612\u2713\u2714]|^\[\s*[xX]\s*\]/.test(t);
    atual.tarefas.push({titulo:corpo,prazo,feito});});
  return fases.filter(f=>f.tarefas.length);}
let PROJ_IMP=null;
async function projImportarPdf(input){const f=input&&input.files&&input.files[0];if(input)input.value='';if(!f)return;
  const o=projCur();if(!o)return toast('Abra um restaurante antes de importar');
  toast('Lendo o PDF…');
  let fases;try{const buf=await f.arrayBuffer();const pages=await pdfRows(buf);fases=projPdfParse(pages);}
  catch(e){return toast('Não consegui ler esse PDF. Se ele for uma imagem escaneada, o texto não pode ser extraído.');}
  if(!fases.length)return toast('Não encontrei etapas e tarefas nesse PDF. Confira se o texto é selecionável (não é foto).');
  PROJ_IMP=fases;projImportModal();}
function projImportModal(){const fases=PROJ_IMP||[];
  const nT=fases.reduce((s,f)=>s+f.tarefas.length,0);
  modal(`<div class="modal-head"><h3>Importar plano do PDF</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Li <b>${fases.length}</b> etapa(s) e <b>${nT}</b> tarefa(s). <b>Confira antes de importar</b>: a leitura de PDF é automática e pode errar o que é etapa e o que é tarefa. Você pode editar os textos, mudar de etapa e remover o que não for.</div>
    <div style="max-height:340px;overflow:auto">
    ${fases.map((f,fi)=>`<div style="border:1px solid var(--line);border-radius:12px;padding:11px 12px;margin-bottom:9px">
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
        <input class="input" value="${esc(f.nome)}" onchange="PROJ_IMP[${fi}].nome=this.value" style="flex:1;font-weight:700;font-family:'Inter',system-ui,sans-serif;padding:5px 8px">
        <button class="btn btn-ghost btn-sm" title="Remover a etapa inteira" onclick="projImpDelFase(${fi})" style="color:var(--red);padding:4px 7px">✕</button>
      </div>
      ${f.tarefas.map((t,ti)=>`<div style="display:grid;grid-template-columns:22px minmax(120px,1fr) 132px 30px;gap:7px;align-items:center;padding:3px 0">
        <input type="checkbox" ${t.feito?'checked':''} title="Já concluída" onchange="PROJ_IMP[${fi}].tarefas[${ti}].feito=this.checked" style="width:16px;height:16px">
        <input class="input" value="${esc(t.titulo)}" onchange="PROJ_IMP[${fi}].tarefas[${ti}].titulo=this.value" style="padding:5px 8px;font-size:12.5px">
        <input type="date" class="input" value="${t.prazo||''}" onchange="PROJ_IMP[${fi}].tarefas[${ti}].prazo=this.value" style="padding:5px 7px;font-size:12px">
        <button class="btn btn-ghost btn-sm" title="Remover" onclick="projImpDelTarefa(${fi},${ti})" style="color:var(--red);padding:3px 6px">✕</button>
      </div>`).join('')}
    </div>`).join('')}
    </div>
    <div style="margin-top:12px;border-top:1px solid var(--line);padding-top:11px;display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px">
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="proj_imp_modo" value="add" checked> Somar ao plano atual</label>
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="proj_imp_modo" value="sub"> Substituir as etapas atuais <span style="color:var(--soft)">(apaga o que existe, menos o Onboarding)</span></label>
    </div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="projImportAplicar()">Importar</button></div>`,true,true);}
function projImpDelFase(fi){PROJ_IMP.splice(fi,1);if(!PROJ_IMP.length){closeModal();return toast('Nada para importar');}projImportModal();}
function projImpDelTarefa(fi,ti){PROJ_IMP[fi].tarefas.splice(ti,1);if(!PROJ_IMP[fi].tarefas.length)PROJ_IMP.splice(fi,1);
  if(!PROJ_IMP.length){closeModal();return toast('Nada para importar');}projImportModal();}
function projImportAplicar(){const o=projCur();if(!o||!PROJ_IMP)return closeModal();
  const modo=(document.querySelector('input[name=proj_imp_modo]:checked')||{}).value||'add';
  const p=projEnsure(o);
  const novas=[];
  PROJ_IMP.forEach((f,fi)=>{const fase=(f.nome||'Importado').trim().replace(/['"\\]/g,'')||'Importado';
    f.tarefas.forEach((t,ti)=>{const tit=(t.titulo||'').trim();if(!tit)return;
      novas.push({id:'p'+Date.now().toString(36)+fi+'_'+ti,titulo:tit,fase,feito:!!t.feito,feitoEm:t.feito?hojeISO():'',prazo:t.prazo||'',resp:''});});});
  if(!novas.length){closeModal();return toast('Nada para importar');}
  if(modo==='sub'){if(!confirm('Substituir as etapas atuais por '+novas.length+' tarefa(s) do PDF?\n\nAs etapas que estão aí serão apagadas. O Onboarding fica.'))return;p.tarefas=p.tarefas.filter(t=>t.fase==='Onboarding').concat(novas);}
  else p.tarefas=p.tarefas.concat(novas);
  PROJ_IMP=null;closeModal();renderAdminMain();renderAdminList();projSaveOrg(o);
  toast(novas.length+' tarefa(s) importada(s)');}
function projToggle(id){const o=projCur();if(!o)return;const p=projEnsure(o);const t=p.tarefas.find(x=>x.id===id);if(!t)return;
  if(!t.feito&&!projPodeMarcar(p,t)){renderAdminMain();return toast('Etapa bloqueada: '+projBloqueioMsg(p,t.fase).toLowerCase());}
  t.feito=!t.feito;t.feitoEm=t.feito?hojeISO():'';const av=t.feito?projAvancarSePortao(p):'';renderAdminMain();renderAdminList();projSaveOrg(o);if(av)toast('Portão fechado: '+av+' aberta');}
function projRespFase(fase){const o=projCur();if(!o)return;const p=projEnsure(o);
  const alvo=p.tarefas.filter(t=>t.fase===fase);if(!alvo.length)return;
  const atual=(alvo.find(t=>t.resp)||{}).resp||'';
  const v=prompt('Responsável por todas as '+alvo.length+' tarefas da etapa "'+fase+'":\n(deixe em branco para limpar)',atual);
  if(v===null)return;
  alvo.forEach(t=>{t.resp=(v||'').trim();});
  renderAdminMain();projSaveOrg(o);}
function projResp(id,v){const o=projCur();if(!o)return;const p=projEnsure(o);const t=p.tarefas.find(x=>x.id===id);if(!t)return;t.resp=(v||'').trim();projSaveOrg(o);}
function projPrazo(id,v){const o=projCur();if(!o)return;const p=projEnsure(o);const t=p.tarefas.find(x=>x.id===id);if(!t)return;t.prazo=v||'';renderAdminMain();renderAdminList();projSaveOrg(o);}
function projFeitoEm(id,v){const o=projCur();if(!o)return;const p=projEnsure(o);const t=p.tarefas.find(x=>x.id===id);if(!t||!t.feito)return;t.feitoEm=v||hojeISO();renderAdminMain();renderAdminList();projSaveOrg(o);}
function projRename(id,val){const o=projCur();if(!o)return;const p=projEnsure(o);const t=p.tarefas.find(x=>x.id===id);if(!t)return;const v=(val||'').trim();if(!v){renderAdminMain();return;}if(v===t.titulo)return;t.titulo=v;projSaveOrg(o);}
function projRenameFase(oldName,val){const o=projCur();if(!o)return;const p=projEnsure(o);let v=(val||'').trim().replace(/['"\\]/g,'');if(!v||v===oldName){renderAdminMain();return;}p.tarefas.forEach(t=>{if(t.fase===oldName)t.fase=v;});if(p.etapasRef&&p.etapasRef[oldName]){p.etapasRef[v]=p.etapasRef[oldName];delete p.etapasRef[oldName];}if(p.etapaAtual===oldName)p.etapaAtual=v;if(p.aberturas&&p.aberturas[oldName]){p.aberturas[v]=p.aberturas[oldName];delete p.aberturas[oldName];}renderAdminMain();renderAdminList();projSaveOrg(o);}
let dragKind=null, dragVal=null;
function projDragStart(e,kind,val){dragKind=kind;dragVal=val;try{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',val);}catch(_){}}
function projDragEnd(e){dragKind=null;dragVal=null;}
function projDragOver(e){e.preventDefault();e.stopPropagation();try{e.dataTransfer.dropEffect='move';}catch(_){}const el=e.currentTarget;if(el)el.style.boxShadow='inset 0 2px 0 0 var(--gold)';}
function projDragLeave(e){const el=e.currentTarget;if(el)el.style.boxShadow='';}
function projReorderFases(p,fromFase,toFase){if(fromFase===toFase)return;const order=[];p.tarefas.forEach(t=>{if(order.indexOf(t.fase)<0)order.push(t.fase);});const fi=order.indexOf(fromFase);if(fi<0)return;order.splice(fi,1);let ti=order.indexOf(toFase);if(ti<0)ti=order.length;order.splice(ti,0,fromFase);const groups={};p.tarefas.forEach(t=>{(groups[t.fase]||(groups[t.fase]=[])).push(t);});p.tarefas=order.reduce((acc,f)=>acc.concat(groups[f]||[]),[]);}
function projDropTask(e,targetId){e.preventDefault();e.stopPropagation();projDragLeave(e);const o=projCur();if(!o){dragKind=null;return;}const p=projEnsure(o);const a=p.tarefas;const tgt=a.find(x=>x.id===targetId);if(!tgt){dragKind=null;return;}
  if(dragKind==='fase'){projReorderFases(p,dragVal,tgt.fase);}
  else if(dragKind==='task'&&dragVal!==targetId){const fi=a.findIndex(x=>x.id===dragVal);if(fi>=0){const m=a.splice(fi,1)[0];m.fase=tgt.fase;const ti=a.findIndex(x=>x.id===targetId);a.splice(ti,0,m);}}
  dragKind=null;dragVal=null;renderAdminMain();renderAdminList();projSaveOrg(o);}
function projDropFase(e,targetFase){e.preventDefault();e.stopPropagation();projDragLeave(e);const o=projCur();if(!o){dragKind=null;return;}const p=projEnsure(o);
  if(dragKind==='fase'){if(dragVal!==targetFase)projReorderFases(p,dragVal,targetFase);}
  else if(dragKind==='task'){const a=p.tarefas;const fi=a.findIndex(x=>x.id===dragVal);if(fi>=0){const m=a.splice(fi,1)[0];m.fase=targetFase;let last=-1;a.forEach((x,i)=>{if(x.fase===targetFase)last=i;});a.splice(last+1,0,m);}}
  dragKind=null;dragVal=null;renderAdminMain();renderAdminList();projSaveOrg(o);}
function projDelFase(fase){const o=projCur();if(!o)return;const p=projEnsure(o);
  const itens=p.tarefas.filter(t=>t.fase===fase);if(!itens.length)return;
  const feitas=itens.filter(t=>t.feito).length;
  if(!confirm('Excluir a etapa "'+fase+'" e as '+itens.length+' tarefa(s) dela?'
    +(feitas?'\n\n'+feitas+' já está(ão) concluída(s) e sairá(ão) do histórico.':'')
    +'\n\nEssa ação não tem desfazer.'))return;
  const ant=projFaseAnterior(p,fase);p.tarefas=p.tarefas.filter(t=>t.fase!==fase);if(p.etapaAtual===fase){if(ant)p.etapaAtual=ant;else delete p.etapaAtual;}
  renderAdminMain();renderAdminList();projSaveOrg(o);toast('Etapa "'+fase+'" excluída');}
function projDel(id){const o=projCur();if(!o)return;const p=projEnsure(o);const t=p.tarefas.find(x=>x.id===id);if(!t)return;if(!confirm('Excluir a tarefa "'+t.titulo+'"?'))return;p.tarefas=p.tarefas.filter(x=>x.id!==id);renderAdminMain();renderAdminList();projSaveOrg(o);}
function projAdd(fase){modal(`<div class="modal-head"><h3>Nova tarefa</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
   <div class="field"><label>Etapa</label><input class="input" id="pa_fase" list="pa_fases" value="${esc(fase||'')}" placeholder="Ex.: Etapa 1"><datalist id="pa_fases">${projFasesLista(projEnsure(projCur())||{}).map(f=>`<option value="${esc(f)}"></option>`).join('')}</datalist></div>
   <div class="field"><label>Tarefa</label><input class="input" id="pa_tit" placeholder="Descrição da tarefa"></div>
   <div class="grid-2"><div class="field"><label>Tema</label><select class="input" id="pa_tema"><option value="">—</option>${PROJ_TEMAS.map(([x])=>`<option value="${x}">${x}</option>`).join('')}</select></div>
   <div class="field"><label>Portão</label><label style="display:flex;gap:8px;align-items:center;font-size:13px;padding:9px 0;cursor:pointer"><input type="checkbox" id="pa_portao" style="width:18px;height:18px"> precisa fechar para a próxima etapa abrir</label></div></div>
   <div class="field"><label>Responsável (opcional)</label><input class="input" id="pa_resp" list="proj_resp_opts" placeholder="Ex.: Lidera, ou o nome de quem vai executar"></div>
   <div class="field"><label>Data de finalização (opcional)</label><input class="input" type="date" id="pa_prazo"></div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="projAddSave()">Adicionar</button></div>`);setTimeout(()=>{const e=$('#pa_tit');if(e)e.focus();},40);}
function projAddSave(){const o=projCur();if(!o)return;const fase=(($('#pa_fase').value||'').trim().replace(/['"\\]/g,''))||'Outras';const tit=($('#pa_tit').value||'').trim();const prazo=$('#pa_prazo').value||'';const resp=(($('#pa_resp')&&$('#pa_resp').value)||'').trim();if(!tit)return toast('Informe a tarefa');const p=projEnsure(o);p.tarefas.push({id:'c'+Date.now()+Math.floor(Math.random()*1000),titulo:tit,fase,feito:false,prazo,resp,tema:(($('#pa_tema')||{}).value||''),portao:!!(($('#pa_portao')||{}).checked)});closeModal();renderAdminMain();renderAdminList();projSaveOrg(o);}

/* ---- ADMIN · editor da Formação em Gestão ---- */
let FORM_ADMIN=null, _formSaveT=null;
function formBox(){let b=document.getElementById('formAdminScreen');if(!b){b=document.createElement('div');b.id='formAdminScreen';b.className='adm-fundo';b.style.cssText='position:fixed;inset:0;z-index:260;background:var(--bg);overflow:auto';document.body.appendChild(b);}return b;}
async function showFormacaoAdmin(){const b=formBox();b.style.display='block';hideAdmin();
  b.innerHTML=`<header class="adm-top" data-adm-top></header><div class="admin-wrap">${admCabHTML('Formação em Gestão','Vídeos e materiais que aparecem para todos os clientes no app','','Educação')}
    <div id="form_admin_body"><div style="color:var(--muted)">Carregando…</div></div></div>`;
  admTopoRender();
  const r=await loadFormacao(true);
  if(r&&r.error&&r.error!=='sem-conexao'){$('#form_admin_body').innerHTML=`<div class="card card-pad" style="border-color:var(--amber)"><div class="ttl" style="margin-bottom:6px">⚠ Tabela ainda não criada</div><div style="font-size:13.5px;color:var(--muted)">Rode uma vez o script <b>flow-formacao-setup.sql</b> no Supabase (SQL Editor) e recarregue esta tela. Sem isso não é possível salvar a formação.</div></div>`;return;}
  FORM_ADMIN=JSON.parse(JSON.stringify(FORMACAO||{modulos:[]}));if(!Array.isArray(FORM_ADMIN.modulos))FORM_ADMIN.modulos=[];
  renderFormAdmin();
}
function fecharFormacaoAdmin(){clearTimeout(_formSaveT);formSaveNow();const b=document.getElementById('formAdminScreen');if(b)b.style.display='none';showAdmin();}
function renderFormAdmin(){const el=$('#form_admin_body');if(!el)return;const mods=FORM_ADMIN.modulos||[];
  el.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
     <div style="font-size:13px;color:var(--soft)" id="form_status">Alterações salvas automaticamente.</div>
     <button class="btn btn-primary btn-sm" onclick="formAddModulo()">+ Novo módulo</button></div>`
   +(mods.length?mods.map((m,mi)=>moduloEditorHTML(m,mi)).join(''):`<div class="card card-pad" style="color:var(--muted)">Nenhum módulo ainda. Clique em “+ Novo módulo” para começar.</div>`);
}
function moduloEditorHTML(m,mi){const vids=m.videos||[];return `<div class="card card-pad" style="margin-bottom:14px">
  <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
    <input class="input" value="${esc(m.titulo||'')}" placeholder="Nome do módulo (ex.: Gestão Financeira)" oninput="formModField(${mi},'titulo',this.value)" style="flex:1;font-weight:700;font-family:'Inter',system-ui,sans-serif;font-size:16px">
    <button class="btn btn-ghost btn-sm" title="Subir" onclick="formModMove(${mi},-1)" style="padding:4px 8px">↑</button>
    <button class="btn btn-ghost btn-sm" title="Descer" onclick="formModMove(${mi},1)" style="padding:4px 8px">↓</button>
    <button class="btn btn-ghost btn-sm" title="Excluir módulo" onclick="formModDel(${mi})" style="padding:4px 8px;color:var(--red)">✕</button>
  </div>
  <input class="input" value="${esc(m.descricao||'')}" placeholder="Descrição curta (opcional)" oninput="formModField(${mi},'descricao',this.value)" style="margin-bottom:12px;font-size:13px">
  ${vids.map((v,vi)=>videoEditorHTML(mi,v,vi)).join('')}
  <button class="btn btn-ghost btn-sm" onclick="formAddVideo(${mi})" style="margin-top:4px">+ Adicionar vídeo</button>
</div>`;}
function videoEditorHTML(mi,v,vi){const id=ytId(v.yt||'');const mats=v.materiais||[];return `<div style="display:flex;gap:12px;padding:12px;border:1px solid var(--line);border-radius:10px;margin-bottom:10px;flex-wrap:wrap">
  <div style="flex:0 0 168px;width:168px">
    <div style="position:relative;width:100%;padding-top:56.25%;border-radius:8px;overflow:hidden;background:#0c1322 center/cover no-repeat;${id?`background-image:url('https://i.ytimg.com/vi/${id}/hqdefault.jpg')`:''}">${id?'':`<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--soft);font-size:11px;text-align:center;padding:8px">cole o link do YouTube abaixo</div>`}</div>
  </div>
  <div style="flex:1;min-width:230px">
    <input class="input" value="${esc(v.titulo||'')}" placeholder="Título da aula" oninput="formVidField(${mi},${vi},'titulo',this.value)" style="margin-bottom:6px;font-weight:600">
    <input class="input" value="${esc(v.yt||'')}" placeholder="Link ou ID do YouTube" onchange="formVidYt(${mi},${vi},this.value)" style="margin-bottom:6px;font-size:13px">
    <div style="display:flex;gap:6px;margin-bottom:6px;align-items:center"><input class="input" value="${esc(v.dur||'')}" placeholder="Duração (ex.: 12:30)" oninput="formVidField(${mi},${vi},'dur',this.value)" style="width:170px;font-size:13px"><div style="flex:1"></div>
      <button class="btn btn-ghost btn-sm" title="Subir" onclick="formVidMove(${mi},${vi},-1)" style="padding:4px 8px">↑</button>
      <button class="btn btn-ghost btn-sm" title="Descer" onclick="formVidMove(${mi},${vi},1)" style="padding:4px 8px">↓</button>
      <button class="btn btn-ghost btn-sm" title="Excluir vídeo" onclick="formVidDel(${mi},${vi})" style="padding:4px 8px;color:var(--red)">✕</button>
    </div>
    <textarea class="input" placeholder="Descrição da aula (opcional)" oninput="formVidField(${mi},${vi},'desc',this.value)" style="margin-bottom:8px;font-size:13px;min-height:46px;resize:vertical">${esc(v.desc||'')}</textarea>
    <div style="font-size:11px;color:var(--soft);text-transform:uppercase;letter-spacing:.4px;margin-bottom:5px">Material de apoio (links)</div>
    ${mats.map((x,ki)=>`<div style="display:flex;gap:6px;margin-bottom:5px"><input class="input" value="${esc(x.titulo||'')}" placeholder="Nome" oninput="formMatField(${mi},${vi},${ki},'titulo',this.value)" style="flex:0 0 150px;font-size:12.5px"><input class="input" value="${esc(x.url||'')}" placeholder="Link (PDF, planilha, drive…)" oninput="formMatField(${mi},${vi},${ki},'url',this.value)" style="flex:1;min-width:140px;font-size:12.5px"><button class="btn btn-ghost btn-sm" onclick="formMatDel(${mi},${vi},${ki})" style="padding:4px 8px;color:var(--red)">✕</button></div>`).join('')}
    <button class="btn btn-ghost btn-sm" onclick="formAddMat(${mi},${vi})" style="font-size:12px;padding:4px 10px">+ Material</button>
  </div>
</div>`;}
function formModField(mi,f,val){FORM_ADMIN.modulos[mi][f]=val;formSaveSoon();}
function formModMove(mi,dir){const a=FORM_ADMIN.modulos;const j=mi+dir;if(j<0||j>=a.length)return;const t=a[mi];a[mi]=a[j];a[j]=t;renderFormAdmin();formSaveSoon();}
function formModDel(mi){if(!confirm('Excluir este módulo e todos os seus vídeos?'))return;FORM_ADMIN.modulos.splice(mi,1);renderFormAdmin();formSaveSoon();}
function formAddModulo(){FORM_ADMIN.modulos.push({id:'m'+Date.now(),titulo:'Novo módulo',descricao:'',videos:[]});renderFormAdmin();formSaveSoon();}
function formAddVideo(mi){const m=FORM_ADMIN.modulos[mi];m.videos=m.videos||[];m.videos.push({id:'v'+Date.now(),titulo:'',yt:'',desc:'',dur:'',materiais:[]});renderFormAdmin();formSaveSoon();}
function formVidField(mi,vi,f,val){FORM_ADMIN.modulos[mi].videos[vi][f]=val;formSaveSoon();}
function formVidYt(mi,vi,val){const id=ytId(val);FORM_ADMIN.modulos[mi].videos[vi].yt=id||(''+val).trim();renderFormAdmin();formSaveSoon();}
function formVidMove(mi,vi,dir){const a=FORM_ADMIN.modulos[mi].videos;const j=vi+dir;if(j<0||j>=a.length)return;const t=a[vi];a[vi]=a[j];a[j]=t;renderFormAdmin();formSaveSoon();}
function formVidDel(mi,vi){if(!confirm('Excluir este vídeo?'))return;FORM_ADMIN.modulos[mi].videos.splice(vi,1);renderFormAdmin();formSaveSoon();}
function formAddMat(mi,vi){const v=FORM_ADMIN.modulos[mi].videos[vi];v.materiais=v.materiais||[];v.materiais.push({titulo:'',url:''});renderFormAdmin();formSaveSoon();}
function formMatField(mi,vi,ki,f,val){FORM_ADMIN.modulos[mi].videos[vi].materiais[ki][f]=val;formSaveSoon();}
function formMatDel(mi,vi,ki){FORM_ADMIN.modulos[mi].videos[vi].materiais.splice(ki,1);renderFormAdmin();formSaveSoon();}
function formSaveSoon(){const s=$('#form_status');if(s){s.textContent='Salvando…';s.style.color='var(--amber)';}clearTimeout(_formSaveT);_formSaveT=setTimeout(formSaveNow,700);}
async function formSaveNow(){if(!FORM_ADMIN)return;if(typeof sb==='undefined'||!sb)return;try{const r=await sb.from('formacao').update({dados:FORM_ADMIN}).eq('id',1);const s=$('#form_status');if(r&&r.error){if(s){s.textContent='Erro ao salvar — confira se o SQL foi rodado.';s.style.color='var(--red)';}return;}FORMACAO=JSON.parse(JSON.stringify(FORM_ADMIN));if(s){s.textContent='Tudo salvo ✓';s.style.color='var(--green)';}}catch(e){const s=$('#form_status');if(s){s.textContent='Erro ao salvar.';s.style.color='var(--red)';}}}
async function arquivarOrgDados(orgId,fn){await orgDadosAplicar(orgId,d=>{fn(d);},{chaves:['_arquivado','_arquivadoPeloGrupo']});}
async function arquivarCliente(orgId,arq){
  const org=ADMIN_ORGS.find(x=>x.id===orgId);
  // Cliente-grupo (dono): arquiva as unidades junto; ao restaurar, só voltam as que foram arquivadas com o grupo
  let unidades=[];
  if(org&&ehGrupo(org)){
    if(arq){unidades=grupoUnidades(org).filter(u=>!(u.dados&&u.dados._arquivado));
      if(!confirm('Arquivar "'+(org.nome||'')+'"'+(unidades.length?' e suas '+unidades.length+' unidade'+(unidades.length===1?'':'s')+':\n\n• '+unidades.map(u=>u.nome||'').join('\n• '):'')+'\n\nO dono e as unidades somem da lista de ativos e não contam na carteira. Pode restaurar depois.'))return;}
    else unidades=grupoUnidades(org).filter(u=>u.dados&&u.dados._arquivado&&u.dados._arquivadoPeloGrupo);}
  try{await arquivarOrgDados(orgId,d=>{d._arquivado=!!arq;delete d._arquivadoPeloGrupo;});}
  catch(e){return toast('Erro ao '+(arq?'arquivar':'restaurar')+': '+((e&&e.message)||e));}
  // cada unidade grava com a própria trava; a que falhar é avisada pelo nome
  const falhou=[];
  for(const u of unidades){try{await arquivarOrgDados(u.id,d=>{d._arquivado=!!arq;if(arq)d._arquivadoPeloGrupo=true;else delete d._arquivadoPeloGrupo;});}catch(e){falhou.push(u.nome||'unidade');}}
  if(falhou.length){toast('Não foi possível '+(arq?'arquivar':'restaurar')+': '+falhou.join(', ')+'. Tente de novo.');showAdmin();return;}
  toast((arq?'Cliente arquivado':'Cliente restaurado')+(unidades.length?' com '+unidades.length+' unidade'+(unidades.length===1?'':'s'):''));showAdmin();}
async function excluirCliente(orgId,nome){
  if(!confirm('EXCLUIR definitivamente "'+nome+'"?\n\nIsso remove o restaurante, todos os dados e os acessos vinculados. NÃO pode ser desfeito.\n\nDica: se só quer parar de usar, use Arquivar.'))return;
  if(!confirm('Tem certeza? Esta ação é irreversível.'))return;
  try{const ps=(await sb.from('perfis').select('id').eq('org_id',orgId)).data||[];
    for(const p of ps){try{await chamarFn('criar-membro',{acao:'remover',authId:p.id});}catch(e){}}
    await sb.from('organizacoes').delete().eq('id',orgId);}catch(e){return toast('Erro ao excluir');}
  toast('Cliente excluído');showAdmin();}
function clientesDe(cid){return ADMIN_ORGS.filter(o=>o.consultor_id===cid&&!(o.dados&&o.dados._arquivado)).length;}
function novoCliente(){
  if(!IS_SUPER&&MY_LIMITE&&clientesDe(MY_UID)>=MY_LIMITE){
    return modal(`<div class="modal-head"><h3>Limite atingido</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
    <div class="modal-body"><div style="font-size:13.5px;color:var(--muted)">Você atingiu o limite de <b>${MY_LIMITE} clientes</b> do seu plano. Para adicionar mais, fale com a Lidera para aumentar o seu limite.</div></div>
    <div class="modal-foot"><button class="btn btn-primary" onclick="closeModal()">Entendi</button></div>`);
  }
  const consSel=IS_SUPER&&CONSULTORES.length?`<div class="field"><label>Consultor responsável</label><select class="input" id="nc_cons"><option value="">Lidera (você)</option>${CONSULTORES.map(c=>`<option value="${c.id}">${esc(c.nome||c.email||'Consultor')} — ${clientesDe(c.id)}/${c.limite_clientes!=null?c.limite_clientes:5}</option>`).join('')}</select></div>`:'';
  modal(`<div class="modal-head"><h3>Novo cliente</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div id="nc_err" style="display:none;background:var(--red-bg);color:var(--red);font-size:13px;padding:10px 12px;border-radius:10px;margin-bottom:12px"></div>
    <div class="field"><label>Nome do restaurante</label><input class="input" id="nc_nome" placeholder="Ex.: Restaurante Lidera"></div>
    <div class="field"><label>Responsável</label><input class="input" id="nc_resp" placeholder="Nome do responsável"></div>
    ${consSel}
    <label style="display:flex;gap:8px;align-items:flex-start;font-size:13px;cursor:pointer;margin:4px 0 10px"><input type="checkbox" id="nc_grupo" style="width:16px;height:16px;margin-top:2px"><span><b>É um cliente com várias unidades</b><br><span style="color:var(--muted);font-size:12px">Cria o cliente-grupo: reuniões, plano de guerra e demandas ficam nele; depois você cria ou vincula as unidades dentro dele.</span></span></label>
    <div style="font-size:12px;color:var(--soft)">O acesso (login) você cria depois, em <b>Abrir app › Equipe › Adicionar membro</b>.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="doNovoCliente()">Criar cliente</button></div>`);
  setTimeout(()=>{const e=$('#nc_nome');if(e)e.focus();},40);
}
async function doNovoCliente(){
  const nome=$('#nc_nome').value.trim(),resp=$('#nc_resp').value.trim();
  const err=$('#nc_err');const showErr=m=>{if(err){err.style.display='block';err.textContent=m;}};
  if(!nome)return showErr('Informe o nome do restaurante.');
  const consId=IS_SUPER?(($('#nc_cons')&&$('#nc_cons').value)||null):MY_UID;
  if(consId){const c=CONSULTORES.find(x=>x.id===consId);const lim=consId===MY_UID&&!IS_SUPER?MY_LIMITE:(c?(c.limite_clientes!=null?c.limite_clientes:5):null);
    if(lim&&clientesDe(consId)>=lim)return showErr('Limite de '+lim+' clientes atingido para '+(IS_SUPER?'esse consultor':'você')+'.');}
  const btn=document.querySelector('.modal-foot .btn-primary');if(btn){btn.disabled=true;btn.textContent='Criando…';}
  const ehGrp=!!($('#nc_grupo')&&$('#nc_grupo').checked);
  let res;try{res=await sb.from('organizacoes').insert({nome,responsavel:resp,status:'ativo',dados:ehGrp?{_grupo:true}:{},consultor_id:consId||null}).select('id').single();}catch(e){res={error:e};}
  if(btn){btn.disabled=false;btn.textContent='Criar cliente';}
  if(res.error)return showErr('Não foi possível criar: '+(res.error.message||res.error));
  const novoId=res.data&&res.data.id;
  modal(`<div class="modal-head"><h3>Cliente criado ✓</h3><button class="x" onclick="closeModal();showAdmin()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13.5px;color:var(--muted);margin-bottom:14px"><b>${esc(nome)}</b> foi criado. Para dar acesso, abra o restaurante e crie o login do responsável em <b>Equipe › Adicionar membro</b> (nível Administrador).</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal();showAdmin()">Concluir</button>${novoId?`<button class="btn btn-primary" onclick="closeModal();abrirCliente('${novoId}')">Abrir e configurar acesso</button>`:''}</div>`);}
async function vincularPerfil(perfilId,orgId){if(!orgId)return;await sb.from('perfis').update({org_id:orgId}).eq('id',perfilId);toast('Cliente vinculado');showAdmin();}
/* ---- DONO MULTI-UNIDADE: um login (cliente) administra várias unidades. Liga as unidades via organizacoes.consultor_id = id do login. ---- */
async function donoModal(orgId){
  const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;
  let dono=null;
  if(o.consultor_id){try{dono=(await sb.from('perfis').select('id,email,nome,papel').eq('id',o.consultor_id).maybeSingle()).data;}catch(e){}}
  const ehConsultor=dono&&(dono.papel==='consultor'||dono.papel==='admin');
  // unidades já ligadas a esse dono (dentre as carregadas no painel)
  const irmas=(o.consultor_id?ADMIN_ORGS.filter(x=>x.consultor_id===o.consultor_id&&!(x.dados&&x.dados._demo)):[]);
  const listaIrmas=irmas.length?`<div style="font-size:12px;color:var(--muted);margin:10px 0 4px">Unidades deste dono (${irmas.length}):</div>
    <div class="cat-scroll" style="max-height:150px">${irmas.map(u=>`<div class="cat-row"><span>${esc(u.nome||'')}${u.id===orgId?' <span class="cat-badge">esta</span>':''}</span></div>`).join('')}</div>`:'';
  const atual=dono?(ehConsultor
      ?`<div class="alert alert-amber" style="margin-bottom:12px">${typeof icoWarn!=='undefined'?icoWarn:''}<div>Esta unidade está vinculada a um <b>consultor</b> (${esc(dono.email||dono.nome||'')}), não a um dono. Para dono multi-unidade, use um login de cliente.</div></div>`
      :`<div class="alert alert-green" style="margin-bottom:12px">${typeof icoOk!=='undefined'?icoOk:''}<div>Dono atual: <b>${esc(dono.nome||dono.email||'')}</b><br><span style="font-size:12px;color:var(--muted)">${esc(dono.email||'')}</span></div></div>`)
    :`<div style="font-size:13px;color:var(--muted);margin-bottom:12px">Esta unidade ainda não tem um dono multi-unidade. Informe o e-mail do login que vai gerenciar esta e as outras unidades dele.</div>`;
  modal(`<div class="modal-head"><h3>Dono / Multi-unidade</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-weight:600;margin-bottom:8px">${esc(o.nome||'')}</div>
    ${atual}
    <div class="field"><label>E-mail do dono <span class="hint">login de cliente já existente</span></label>
      <input class="input" id="dono_email" placeholder="dono@exemplo.com" value="${dono&&!ehConsultor?esc(dono.email||''):''}" onkeydown="if(event.key==='Enter')donoVincular('${orgId}')"></div>
    <div style="font-size:12px;color:var(--muted);margin-top:6px">O dono precisa ter criado a conta (tela <b>Criar conta</b>) antes. Repita este passo em cada unidade dele, usando o mesmo e-mail. Ao entrar, ele escolhe a unidade num seletor e tem acesso total a cada uma.</div>
  </div>
  <div class="modal-foot">${(dono&&!ehConsultor)?`<button class="btn btn-ghost" style="color:var(--red)" onclick="donoDesvincular('${orgId}')">Desvincular</button>`:''}<button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="donoVincular('${orgId}')">Vincular dono</button></div>`);
  setTimeout(()=>{const el=$('#dono_email');if(el)el.focus();},60);
}
async function donoVincular(orgId){
  const email=(($('#dono_email')&&$('#dono_email').value)||'').trim().toLowerCase();if(!email)return toast('Informe o e-mail do dono.');
  let perfil=null;try{perfil=(await sb.from('perfis').select('id,email,nome,papel').ilike('email',email).maybeSingle()).data;}catch(e){}
  if(!perfil)return toast('Não encontrei um login com esse e-mail. O dono precisa criar a conta em "Criar conta" antes de ser vinculado.');
  if(perfil.papel==='consultor'||perfil.papel==='admin')return toast('Esse e-mail é de um consultor/admin. Use um login de cliente para dono de unidades.');
  try{const r=await sb.from('organizacoes').update({consultor_id:perfil.id}).eq('id',orgId);if(r.error)throw r.error;}catch(e){return toast('Não foi possível vincular: '+((e&&e.message)||e));}
  toast('Unidade vinculada ao dono ✓');closeModal();await showAdmin();
}
async function donoDesvincular(orgId){
  if(!confirm('Desvincular esta unidade do dono? Ele deixa de ver esta unidade no seletor.'))return;
  try{const r=await sb.from('organizacoes').update({consultor_id:null}).eq('id',orgId);if(r.error)throw r.error;}catch(e){return toast('Erro ao desvincular.');}
  toast('Unidade desvinculada');closeModal();await showAdmin();
}
/* ---- FLOW API: gera/mostra/revoga o token de integração de cada restaurante ---- */
const FLOW_API_BASE='https://fvcbxorfstqqeewocxkf.supabase.co/functions/v1/flow-api';
async function apiModal(orgId){
  const o=ADMIN_ORGS.find(x=>x.id===orgId);
  let chaves=[];
  try{chaves=(await sb.from('flow_api_keys').select('id,token,nome,criado_em,revogado').eq('org_id',orgId).eq('revogado',false).order('criado_em',{ascending:false})).data||[];}catch(e){}
  const lista=chaves.length?chaves.map(k=>`<div class="cat-row" style="align-items:center">
      <code style="font-size:12px;word-break:break-all;flex:1">${esc(k.token)}</code>
      <button class="btn btn-ghost btn-sm" onclick="apiCopiar('${esc(k.token)}')">Copiar</button>
      <button class="mini-del" title="Revogar" onclick="apiRevogar('${k.id}','${orgId}')">${icoX}</button></div>`).join('')
    :`<div style="font-size:13px;color:var(--soft);padding:6px 0">Nenhum token ativo. Gere um para liberar a API deste restaurante.</div>`;
  modal(`<div class="modal-head"><h3>API de integração</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-weight:600;margin-bottom:8px">${esc((o&&o.nome)||'Restaurante')}</div>
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Cada token dá acesso à API <b>somente deste restaurante</b>. Entregue-o ao sistema que vai integrar (PDV, n8n, etc.). Se vazar, é só revogar e gerar outro.</div>
    <div style="font-size:11.5px;color:var(--soft);margin-bottom:4px">ENDEREÇO BASE</div>
    <div class="cat-row" style="margin-bottom:12px"><code style="font-size:12px;word-break:break-all;flex:1">${FLOW_API_BASE}</code><button class="btn btn-ghost btn-sm" onclick="apiCopiar('${FLOW_API_BASE}')">Copiar</button></div>
    <div style="font-size:11.5px;color:var(--soft);margin-bottom:4px">TOKENS ATIVOS</div>
    <div class="cat-scroll" style="max-height:170px">${lista}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:10px">Enviar em cada chamada o cabeçalho <code>Authorization: Bearer &lt;token&gt;</code>. Endpoints: <code>POST /v1/lancamentos</code>, <code>POST /v1/produtos</code>, <code>GET /v1/lancamentos</code>, <code>GET /v1/resumo</code>, <code>GET /v1/produtos</code>.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button><button class="btn btn-primary" onclick="apiGerar('${orgId}')">${icoPlus} Gerar novo token</button></div>`);
}
function apiCopiar(t){try{navigator.clipboard.writeText(t);toast('Copiado');}catch(e){toast('Copie manualmente');}}
async function apiGerar(orgId){
  const bytes=crypto.getRandomValues(new Uint8Array(24));
  const token='flow_'+[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
  try{const r=await sb.from('flow_api_keys').insert({org_id:orgId,token,nome:'Token de API'});if(r.error)throw r.error;}catch(e){return toast('Não foi possível gerar o token: '+((e&&e.message)||e));}
  toast('Token gerado ✓');apiModal(orgId);
}
async function apiRevogar(id,orgId){
  if(!confirm('Revogar este token? Quem estiver usando perde o acesso imediatamente.'))return;
  try{const r=await sb.from('flow_api_keys').update({revogado:true}).eq('id',id);if(r.error)throw r.error;}catch(e){return toast('Erro ao revogar.');}
  toast('Token revogado');apiModal(orgId);
}
async function toggleStatus(orgId,status){const novo=status==='suspenso'?'ativo':'suspenso';await sb.from('organizacoes').update({status:novo}).eq('id',orgId);toast(novo==='ativo'?'Acesso reativado':'Acesso suspenso');showAdmin();}
/* cliente aberto pelo painel Lidera/consultor, lembrado só nesta aba (sessionStorage) para o recarregar da página não voltar ao painel */
function admOrgAberta(){try{return sessionStorage.getItem('flow_adm_org')||null;}catch(e){return null;}}
function admOrgLembra(id){try{if(id)sessionStorage.setItem('flow_adm_org',id);else sessionStorage.removeItem('flow_adm_org');}catch(e){}}
async function abrirCliente(orgId){let org=null;try{org=(await sb.from('organizacoes').select('*').eq('id',orgId).single()).data;}catch(e){}if(!org){admOrgLembra(null);return toast('Erro ao abrir');}if(org.dados&&org.dados._grupo){admOrgLembra(null);return toast('Este é o cliente-grupo: abra o app por uma das unidades.');}
  ORG=org;CLOUD_TS=org.atualizado_em||null;CLOUD_CONFLICT=false;SAVE_RETRY=0;CLOUD_BASE=_cloneDB(org.dados||{});DB=dbDaOrg(org);CLOUD=true;ADMIN_MODE=true;MEMBRO_PERMS=null;admOrgLembra(org.id);hideAdmin();applyTheme(temaApp(),true);bannerCloud();renderFoot();setSaveStatus('saved');
  document.querySelectorAll('#nav a[data-route]').forEach(a=>a.style.display='');go('dashboard');
  setTimeout(checarBackupPendente,600);}   // a cópia que não chegou à nuvem também é oferecida a quem abre pelo painel (antes, era sobrescrita sem aviso)
function voltarAdmin(){admOrgLembra(null);CLOUD=false;ADMIN_MODE=false;ORG=null;CLOUD_TS=null;CLOUD_CONFLICT=false;const ss=document.getElementById('saveStatus');if(ss)ss.style.display='none';const bn=document.getElementById('cloudBanner');if(bn)bn.style.display='none';showAdmin();}

/* ---- SUPER ADMIN · Consultores (revenda) ---- */
function consBox(){let b=document.getElementById('consScreen');if(!b){b=document.createElement('div');b.id='consScreen';b.className='adm-fundo';b.style.cssText='position:fixed;inset:0;z-index:260;background:var(--bg);overflow:auto';document.body.appendChild(b);}return b;}
function fecharConsultores(){const b=document.getElementById('consScreen');if(b)b.style.display='none';showAdmin();}
async function showConsultores(){if(!IS_SUPER)return;const b=consBox();b.style.display='block';hideAdmin();
  b.innerHTML=`<header class="adm-top" data-adm-top></header><div class="admin-wrap">${admCabHTML('Consultores','Parceiros que revendem o Flow e gerenciam a própria carteira',`<button class="btn btn-primary btn-sm" onclick="novoConsultor()">${icoPlus} Novo consultor</button>`,'Configurações')}
    <div id="cons_body"><div style="color:var(--muted)">Carregando…</div></div></div>`;
  try{CONSULTORES=(await sb.from('perfis').select('*').eq('papel','consultor').order('nome',{ascending:true})).data||[];}catch(e){CONSULTORES=[];}
  admTopoRender();
  try{const d=await adminCarregarOrgs();if(d&&d.length)ADMIN_ORGS=d;}catch(e){}
  renderConsultores();
}
function renderConsultores(){const el=$('#cons_body');if(!el)return;
  if(!CONSULTORES.length){el.innerHTML=`<div class="card card-pad" style="color:var(--muted)">Nenhum consultor ainda. Clique em “Novo consultor” para cadastrar o primeiro parceiro.</div>`;return;}
  el.innerHTML=`<div class="admin-grid">${CONSULTORES.map(c=>{const n=clientesDe(c.id);const lim=c.limite_clientes!=null?c.limite_clientes:5;const cheio=n>=lim;const nm=(c.nome||c.email||'').replace(/'/g,'');return `
    <div class="client-card">
      <div style="font-weight:700;font-size:15px">${esc(c.nome||'(sem nome)')}</div>
      <div style="font-size:12px;color:var(--soft)">${esc(c.email||'')}</div>
      <div style="margin:12px 0;font-size:13px">Clientes: <b style="color:${cheio?'var(--red)':'var(--navy)'}">${n}</b> <span style="color:var(--soft)">/ ${lim}</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-ghost btn-sm" onclick="verClientesCons('${c.id}')">Ver clientes</button>
        <button class="btn btn-ghost btn-sm" onclick="consEditarLimite('${c.id}')">Limite</button>
        <button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="consRemover('${c.id}','${nm}')">Remover</button>
      </div>
    </div>`;}).join('')}</div>`;
}
function verClientesCons(cid){adminConsFiltro=cid;fecharConsultores();}
function novoConsultor(){modal(`<div class="modal-head"><h3>Novo consultor</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div id="ncs_err" style="display:none;background:var(--red-bg);color:var(--red);font-size:13px;padding:10px 12px;border-radius:10px;margin-bottom:12px"></div>
    <div class="field"><label>Nome do consultor</label><input class="input" id="ncs_nome" placeholder="Ex.: João Consultoria"></div>
    <div class="field"><label>E-mail (login)</label><input class="input" id="ncs_email" type="email" placeholder="email@consultor.com"></div>
    <div class="field"><label>Senha provisória</label><input class="input" id="ncs_senha" placeholder="mín. 6 caracteres"></div>
    <div class="field"><label>Limite de clientes</label><input class="input" id="ncs_limite" type="number" value="5" min="1" style="max-width:120px"></div>
    <div style="font-size:12px;color:var(--soft)">Se o login já existir, deixe a senha em branco para apenas <b>promover</b> a conta a consultor.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="doNovoConsultor()">Criar consultor</button></div>`);setTimeout(()=>{const e=$('#ncs_nome');if(e)e.focus();},40);}
async function doNovoConsultor(){const nome=($('#ncs_nome').value||'').trim(),email=($('#ncs_email').value||'').trim().toLowerCase(),senha=($('#ncs_senha').value||'').trim(),limite=parseInt($('#ncs_limite').value)||5;
  const err=$('#ncs_err');const showErr=m=>{if(err){err.style.display='block';err.textContent=m;}};
  if(!email)return showErr('Informe o e-mail do consultor.');
  const btn=document.querySelector('.modal-foot .btn-primary');if(btn){btn.disabled=true;btn.textContent='Criando…';}
  const fim=()=>{if(btn){btn.disabled=false;btn.textContent='Criar consultor';}};
  if(senha){if(senha.length<6){fim();return showErr('A senha precisa ter ao menos 6 caracteres.');}
    let res;try{res=await chamarFn('criar-membro',{acao:'criar',email,senha,nome});}catch(e){res={data:{error:e.message}};}
    const e2=res&&res.data&&res.data.error;
    if(e2&&!/exist|already|duplic|registrad|cadastrad/i.test(''+e2)){fim();return showErr('Não foi possível criar o login: '+e2+'. Se preferir, crie a conta no Supabase e depois promova aqui (deixe a senha em branco).');}
  }
  let up;try{up=await sb.from('perfis').update({papel:'consultor',nome,limite_clientes:limite,org_id:null}).eq('email',email).select('id');}catch(e){up={error:e};}
  fim();
  if((up&&up.error)||!up.data||!up.data.length)return showErr('Não encontrei esse login. Informe uma senha para criar a conta, ou crie no Supabase e tente de novo.');
  closeModal();toast('Consultor pronto ✓');showConsultores();}
async function consEditarLimite(cid){const c=CONSULTORES.find(x=>x.id===cid);if(!c)return;const v=prompt('Limite de clientes para '+(c.nome||c.email)+':',c.limite_clientes!=null?c.limite_clientes:5);if(v==null)return;const n=parseInt(v);if(!(n>=1))return toast('Valor inválido');
  try{await sb.from('perfis').update({limite_clientes:n}).eq('id',cid);}catch(e){return toast('Erro ao salvar');}c.limite_clientes=n;renderConsultores();toast('Limite atualizado para '+n);}
async function consRemover(cid,nome){const n=clientesDe(cid);if(!confirm('Remover o consultor "'+nome+'"?\n\nA conta dele deixa de ser consultor (perde o painel) e os '+n+' cliente(s) dele passam para a Lidera. Os dados dos clientes NÃO são apagados.'))return;
  try{await sb.from('organizacoes').update({consultor_id:null}).eq('consultor_id',cid);await sb.from('perfis').update({papel:'cliente'}).eq('id',cid);}catch(e){return toast('Erro ao remover');}
  toast('Consultor removido');showConsultores();}

/* ---- DEMOS · restaurantes de demonstração por segmento ---- */
function demoFunc(nome,cargo,salario,regime){return {id:uid(),regime:regime||'CLT',categoria:'',nome,cargo,salario,premio:0,porFora:0,vales:0,consumo:0,beneficios:0,vt:0,diasTrabalhados:0,qtdVales:0,custoRefeicaoDia:0,diaVenc:5,desde:ymNow(),ate:null,forma:'',pagosMes:{},observacao:''};}
function demoFoto(a){ // ilustracao do prato em SVG (['prato'|'pastel'|'marmita',cor1,cor2,cor3])
  if(!a||!a.length)return '';
  const t=a[0],c1=a[1]||'#b5651d',c2=a[2]||'#e8d9b5',c3=a[3]||'#4e7a35';
  let g;
  if(t==='pastel')g=`<rect x='70' y='78' width='260' height='108' rx='12' fill='${c1}'/><rect x='82' y='90' width='236' height='84' rx='9' fill='#ffffff' opacity='.14'/><path d='M70 132h260' stroke='#00000022' stroke-width='4'/><circle cx='308' cy='206' r='24' fill='${c3}'/><circle cx='92' cy='206' r='18' fill='${c2}'/>`;
  else if(t==='marmita')g=`<rect x='66' y='50' width='268' height='172' rx='16' fill='#eceef1' stroke='#ccd2db' stroke-width='3'/><rect x='80' y='64' width='124' height='144' rx='9' fill='${c1}'/><rect x='214' y='64' width='106' height='68' rx='9' fill='${c2}'/><rect x='214' y='140' width='106' height='68' rx='9' fill='${c3}'/>`;
  else g=`<circle cx='200' cy='132' r='104' fill='#ffffff'/><circle cx='200' cy='132' r='86' fill='#faf8f4'/><ellipse cx='166' cy='118' rx='48' ry='35' fill='${c1}'/><ellipse cx='236' cy='150' rx='41' ry='30' fill='${c2}'/><ellipse cx='218' cy='100' rx='27' ry='20' fill='${c3}'/>`;
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 260'><rect width='400' height='260' fill='#efe7da'/><ellipse cx='200' cy='234' rx='152' ry='17' fill='#00000012'/>${g}</svg>`);
}
function buildDemoDados(s){
  const ym=ymNow(), D=d=>ym+'-'+pad2(d);
  const insumos={}, K={};
  (s.insumos||[]).forEach(a=>{const id=uid();K[a[0]]=id;insumos[id]={id,nome:a[1],cat:a[2],grupo:'CMV',sub:a[7]||a[2],tipo:'pronto',uni:a[3],preco:a[4],qtd:a[5]||1,fornecedor:a[6]||''};});
  (s.preparados||[]).forEach(a=>{const id=uid(),x=a[6]||{};K[a[0]]=id;insumos[id]={id,nome:a[1],cat:a[2],grupo:'CMV',sub:x.sub||a[2],tipo:'preparado',uni:a[3],rendimento:a[4],comps:(a[5]||[]).map(c=>[K[c[0]],c[1]]),fornecedor:'',modoPreparo:x.modo||[],utensilios:x.utens||'',tempoPreparo:x.tempo||'',foto:demoFoto(x.foto)};});
  const fichas={}, fIds=[];
  (s.fichas||[]).forEach(a=>{const id=uid(),x=a[8]||{};fIds.push(id);fichas[id]={id,nome:a[0],cat:a[1],porcoes:1,custoEmbalagem:a[5]||0,precoVenda:a[2],precoIfood:a[3]||0,precos:{ifood:a[3]||0},vendasMes:a[4]||0,tempoPreparo:a[6]||0,utensilios:x.utens||'',modoPreparo:x.modo||[],padraoFinalizacao:x.fin||'',foto:demoFoto(x.foto),comps:(a[7]||[]).map(c=>[K[c[0]],c[1]])};});
  const lanc=[], sem=[6,13,20,27];
  (s.receitas||[]).forEach(r=>{const per=Math.round(r.v/4);sem.forEach((d,i)=>{const v=i===3?r.v-per*3:per;lanc.push({id:uid(),data:D(d),grupo:'Receita',sub:r.sub,descricao:'Vendas · '+r.sub,valor:v,forma:r.forma||'',fornecedor:''});});});
  (s.cmv||[]).forEach(c=>lanc.push({id:uid(),data:D(c.d||10),grupo:'CMV',sub:c.sub,descricao:c.desc,valor:c.v,forma:'',fornecedor:c.forn||''}));
  (s.desp||[]).forEach(x=>lanc.push({id:uid(),data:D(x.d||5),grupo:x.g,sub:x.sub,descricao:x.desc,valor:x.v,forma:x.forma||'',fornecedor:''}));
  const desperdicios=(s.desperdicios||[]).map(x=>({id:uid(),data:D(x.d||12),tipo:'insumo',refId:K[x.key]||'',nome:x.nome,qtd:x.qtd,unidade:x.uni,custoUnit:x.cu,custoTotal:+((x.qtd||0)*(x.cu||0)).toFixed(2),motivo:x.motivo||'Perda',responsavel:'Equipe',acao:x.acao||'Descarte'}));
  const custosFixos=(s.fixos||[]).map(a=>({id:uid(),nome:a[0],valor:a[1],grupo:a[2],sub:a[3]||'',diaVenc:a[4]||10,desde:ym,forma:''}));
  const fin=Object.assign({regime:'simples',aliquota:6,impostoFixo:75,comissaoIfood:s.comissaoIfood||27,taxaDebito:1.99,taxaCartao:s.taxaCartao||3.2,taxaPix:0,provisoes:[],meiosPagamento:[],contasBancarias:[],contasPagar:[],contasReceber:[]},
    {custosFixos,funcionarios:s.funcionarios||[],socios:[],fornecedores:(s.fornecedores||[]).map(n=>({id:uid(),nome:n}))});
  fin.canais=[{id:'ifood',nome:'iFood',taxa:(fin.comissaoIfood!=null?fin.comissaoIfood:27),mix:s.mixIfood||0}];
  const buffet=s.buffet?{precoVendaKg:''+s.buffet.kg,cubas:(s.buffet.cubas||[]).map((cb,i)=>({id:uid(),fichaId:fIds[cb[0]]||'',pesoKg:''+cb[1],x:22+(i%5)*112,y:40+Math.floor(i/5)*98,w:104,h:74,rot:0}))}:{precoVendaKg:'',cubas:[]};
  const buffetDias={};if(s.buffet&&buffet.cubas.length){for(let k=9;k>=1;k--){const iso=bdIsoAdd(hojeISO(),-k);if(new Date(iso+'T12:00:00').getDay()===0)continue;
    let cons=0;const itens=buffet.cubas.map((c,i)=>{const a=+c.pesoKg||0,nr=(i+k)%3,v=((i+k)%4===0)?+(a*0.15).toFixed(1):'',d=((i*3+k)%5===0)?+(a*0.1).toFixed(1):'';cons+=a*(1+nr)-(+v||0)-(+d||0);return {id:uid(),c:c.id,f:c.fichaId,n:'',a,r:Array(nr).fill(a),v,d};});
    const kgV=+(cons*0.94).toFixed(1);buffetDias[iso]={itens,pk:s.buffet.kg,kgV,pes:Math.round(kgV/0.48),eq:+(cons*0.04).toFixed(1)};if(k%2)buffetDias[iso].vnd=+(kgV*s.buffet.kg*1.04).toFixed(2);}}
  return {_demo:true,onboardingFeito:true,insumos,fichas,lancamentos:lanc,desperdicios,
    cmvRegistros:s.cmvReg?[{id:uid(),data:D(26),ei:s.cmvReg.ei,compras:s.cmvReg.compras,ef:s.cmvReg.ef,vendas:s.cmvReg.vendas}]:[],
    fin,fat:{lancado:0,mixIfood:s.mixIfood||0},cmvAlvo:s.cmvAlvo||30,equipe:[],buffet,buffetDias,categorias:{},
    formasPagamento:['PIX','Cartão de Crédito','Cartão de Débito','Dinheiro','Ifood'],
    conta:{restaurante:s.nome,nome:'',email:'',telefone:'',cpf:'',nascimento:''}};
}
const DEMO_SPECS=[
 {nome:'Demo · Restaurante Self-Service',mixIfood:7,cmvAlvo:33,taxaCartao:3.2,
  insumos:[['arroz','Arroz tipo 1','Grãos','kg',5.20,1,'Atacadão'],['feijao','Feijão preto','Grãos','kg',7.80,1,'Atacadão'],['contra','Contrafilé','Proteínas','kg',42.90,1,'Açougue Boi Bom'],['frango','Filé de frango','Proteínas','kg',18.90,1,'Açougue Boi Bom'],['batata','Batata inglesa','Hortifruti','kg',5.50,1,'Ceasa Central'],['tomate','Tomate','Hortifruti','kg',7.90,1,'Ceasa Central'],['oleo','Óleo de soja','Óleos','L',7.50,1,'Atacadão'],['queijo','Queijo mussarela','Frios e Laticínios','kg',39.90,1,'Frios Sul'],['refri','Refrigerante lata','Bebidas','un',3.20,1,'Distribuidora Sul']],
  preparados:[['estrog','Estrogonofe de frango','Molhos','g',3000,[['frango',1200],['oleo',80],['tomate',200]]]],
  fichas:[['Arroz branco','Acompanhamento',45.90,0,900,0,10,[['arroz',120],['oleo',5]]],['Feijão preto','Acompanhamento',45.90,0,700,0,20,[['feijao',90],['oleo',5]]],['Contrafilé grelhado','Prato Principal',45.90,0,520,0,12,[['contra',160]]],['Estrogonofe de frango','Prato Principal',45.90,0,680,0,15,[['estrog',220]]],['Batata frita','Acompanhamento',45.90,0,760,0,8,[['batata',150],['oleo',30]]]],
  receitas:[{sub:'PIX',forma:'PIX',v:52000},{sub:'Cartão de Crédito',forma:'Cartão de Crédito',v:56000},{sub:'Cartão de Débito',forma:'Cartão de Débito',v:30000},{sub:'Dinheiro',forma:'Dinheiro',v:18000},{sub:'Ifood',forma:'Ifood',v:12000}],
  cmv:[{sub:'Proteína - Bovina',desc:'Açougue Boi Bom',v:19000,forn:'Açougue Boi Bom',d:8},{sub:'Hortifruti',desc:'Hortifruti Ceasa',v:11000,forn:'Ceasa Central',d:9},{sub:'Mercearia',desc:'Grãos e mercearia',v:13000,forn:'Atacadão',d:6},{sub:'Bebidas',desc:'Distribuidora de bebidas',v:8000,forn:'Distribuidora Sul',d:12},{sub:'Embalagens',desc:'Marmitas e descartáveis',v:4440,forn:'Embalar+',d:15}],
  desp:[{g:'Mão-de-Obra',sub:'Salários',desc:'Folha CLT',v:36000,d:5},{g:'Mão-de-Obra',sub:'Pró-labore',desc:'Pró-labore sócios',v:12000,d:5},{g:'Encargos Sociais',sub:'FGTS',desc:'FGTS',v:2880,d:7},{g:'Encargos Sociais',sub:'INSS',desc:'INSS patronal',v:3200,d:7},{g:'Despesas Prediais',sub:'Aluguel',desc:'Aluguel do ponto',v:9500,d:10},{g:'Utilidades',sub:'Energia Elétrica',desc:'Energia',v:4200,d:15},{g:'Utilidades',sub:'Água / Esgoto',desc:'Água',v:1400,d:15},{g:'Utilidades',sub:'Gás',desc:'Gás GLP',v:2100,d:18},{g:'Impostos',sub:'Simples Nacional',desc:'DAS Simples',v:10080,d:20},{g:'Terceiros',sub:'Contabilidade',desc:'Escritório contábil',v:900,d:10},{g:'Despesas Financeiras',sub:'Taxas de Cartões',desc:'Taxas de cartão',v:2600,d:28}],
  desperdicios:[{key:'contra',nome:'Contrafilé',qtd:2.5,uni:'kg',cu:42.90,motivo:'Ponto passado no self',acao:'Descarte',d:11},{key:'tomate',nome:'Tomate',qtd:4,uni:'kg',cu:7.90,motivo:'Maturação/perda',acao:'Descarte',d:19}],
  cmvReg:{ei:9000,compras:55000,ef:8000,vendas:168000},
  fixos:[['Aluguel',9500,'Despesas Prediais','Aluguel'],['Energia Elétrica',4200,'Utilidades','Energia Elétrica'],['Água / Esgoto',1400,'Utilidades','Água / Esgoto'],['Gás',2100,'Utilidades','Gás'],['Contabilidade',900,'Terceiros','Contabilidade']],
  funcionarios:[demoFunc('Cozinheiro Chefe','Cozinha',3200),demoFunc('Auxiliar de Cozinha','Cozinha',2100),demoFunc('Atendente/Caixa','Salão',2000),demoFunc('Sócio-proprietário','Sócio',12000,'Sócio')],
  fornecedores:['Atacadão','Açougue Boi Bom','Ceasa Central','Frios Sul','Distribuidora Sul','Embalar+'],
  buffet:{kg:45.90,cubas:[[0,4],[1,3],[3,3.5],[4,2.5],[2,2]]}},

 {nome:'Demo · Restaurante À la carte',mixIfood:10,cmvAlvo:34,taxaCartao:3.2,
  insumos:[['file','Filé mignon','Proteínas','kg',68.9,1,'Casa de Carnes','Proteína - Bovina'],
    ['salmao','Salmão fresco','Frutos do Mar','kg',79.9,1,'Peixaria Maré','Proteína - Frutos do Mar'],
    ['camarao','Camarão limpo','Frutos do Mar','kg',89.9,1,'Peixaria Maré','Proteína - Frutos do Mar'],
    ['massa','Massa fresca','Padaria','kg',18.0,1,'Massas & Cia','Mercearia'],
    ['parmesao','Queijo parmesão','Frios e Laticínios','kg',64.0,1,'Frios Sul','Laticínios'],
    ['creme','Creme de leite fresco','Frios e Laticínios','L',22.0,1,'Frios Sul','Laticínios'],
    ['manteiga','Manteiga','Frios e Laticínios','kg',48.0,1,'Frios Sul','Laticínios'],
    ['aspargo','Aspargos','Hortifruti','kg',34.0,1,'Ceasa Central','Hortifruti'],
    ['vinho','Vinho tinto (garrafa)','Bebidas','un',38.0,1,'Adega Central','Bebidas'],
    ['alcatra','Alcatra em bifes','Proteínas','kg',46.9,1,'Casa de Carnes','Proteína - Bovina'],
    ['peito','Filé de peito de frango','Proteínas','kg',19.9,1,'Casa de Carnes','Proteína - Aves'],
    ['moida','Carne moída (patinho)','Proteínas','kg',37.9,1,'Casa de Carnes','Proteína - Bovina'],
    ['bacon','Bacon em cubos','Proteínas','kg',32.9,1,'Frios Sul','Proteína - Suína'],
    ['arroz','Arroz tipo 1','Grãos','kg',5.6,5,'Atacadão','Mercearia'],
    ['feijao','Feijão carioca','Grãos','kg',8.4,1,'Atacadão','Mercearia'],
    ['macarrao','Macarrão espaguete','Grãos','kg',7.2,1,'Atacadão','Mercearia'],
    ['farinha','Farinha de mandioca','Grãos','kg',9.8,1,'Atacadão','Mercearia'],
    ['bpalha','Batata palha','Mercearia','kg',28.0,1,'Atacadão','Mercearia'],
    ['oleo','Óleo de soja','Óleos','L',8.9,1,'Atacadão','Mercearia'],
    ['sal','Sal refinado','Temperos','kg',2.2,1,'Atacadão','Mercearia'],
    ['extrato','Extrato de tomate','Molhos','kg',11.9,1,'Atacadão','Mercearia'],
    ['mostarda','Mostarda','Molhos','kg',14.5,1,'Atacadão','Mercearia'],
    ['ketchup','Ketchup','Molhos','kg',13.9,1,'Atacadão','Mercearia'],
    ['champignon','Champignon em conserva','Mercearia','kg',38.0,1,'Atacadão','Mercearia'],
    ['azeitona','Azeitona picada','Mercearia','kg',24.0,1,'Atacadão','Mercearia'],
    ['conhaque','Conhaque de cozinha','Bebidas','L',26.0,1,'Adega Central','Bebidas'],
    ['fubá','Fubá para polenta','Grãos','kg',5.4,1,'Atacadão','Mercearia'],
    ['batata','Batata inglesa','Hortifruti','kg',5.9,1,'Ceasa Central','Hortifruti'],
    ['cebola','Cebola','Hortifruti','kg',4.8,1,'Ceasa Central','Hortifruti'],
    ['alho','Alho descascado','Temperos','kg',32.0,1,'Ceasa Central','Hortifruti'],
    ['tomate','Tomate','Hortifruti','kg',8.4,1,'Ceasa Central','Hortifruti'],
    ['alface','Alface crespa','Hortifruti','un',3.5,1,'Ceasa Central','Hortifruti'],
    ['cenoura','Cenoura','Hortifruti','kg',5.2,1,'Ceasa Central','Hortifruti'],
    ['cheiro','Cheiro-verde (maço)','Hortifruti','un',2.5,1,'Ceasa Central','Hortifruti'],
    ['muss','Mussarela fatiada','Frios e Laticínios','kg',42.9,1,'Frios Sul','Laticínios'],
    ['requeijao','Requeijão cremoso','Frios e Laticínios','kg',26.0,1,'Frios Sul','Laticínios'],
    ['leite','Leite integral','Frios e Laticínios','L',5.4,1,'Frios Sul','Laticínios'],
    ['ovo','Ovos','Proteínas','un',0.78,1,'Atacadão','Proteína - Aves'],
    ['disco','Disco de pastel 15 cm','Padaria','un',0.42,1,'Massas & Cia','Mercearia'],
    ['marmitex','Marmitex nº 8 com tampa','Embalagens','un',1.35,1,'Embalar+','Embalagens'],
    ['kittalher','Kit talher, guardanapo e sacola','Embalagens','un',0.55,1,'Embalar+','Embalagens'],
    ['papelpastel','Papel para pastel','Embalagens','un',0.18,1,'Embalar+','Embalagens']],
  preparados:[['molhoP','Molho parmesão','Molhos','g',1200,[['creme',600],['parmesao',300],['manteiga',80]],{sub:'Laticínios',tempo:'20',utens:'Panela de fundo grosso, fouet, cuba GN 1/6',foto:['prato','#f3e7c8','#efe0b8','#d9c48a'],modo:['Derreta a manteiga em fogo baixo sem deixar dourar.','Acrescente o creme de leite fresco e aqueça sem ferver, mexendo com o fouet.','Junte o parmesão ralado aos poucos, mexendo até dissolver por completo.','Acerte o sal e a pimenta e mantenha em banho-maria acima de 60 graus durante o serviço.']}],
    ['arrozc','Arroz branco cozido','Grãos','g',5200,[['arroz',1800],['oleo',60],['alho',25],['sal',30]],{sub:'Mercearia',tempo:'35',utens:'Panela de 20 L, escumadeira, cubas GN 1/1',foto:['prato','#f7f4ec','#efeae0','#e6dfd0'],modo:['Lave o arroz em água corrente até a água sair limpa e escorra bem.','Refogue o alho no óleo em fogo médio até dourar levemente, sem queimar.','Junte o arroz e refogue por 2 minutos mexendo para selar os grãos.','Adicione água fervente na proporção de 2 partes para 1 de arroz e o sal.','Cozinhe em fogo baixo com a panela tampada por cerca de 18 minutos.','Desligue, deixe descansar 5 minutos e solte os grãos com garfo antes de transferir para a cuba.']}],
    ['feijaoc','Feijão carioca cozido','Grãos','g',4800,[['feijao',1200],['bacon',200],['alho',25],['oleo',50],['sal',25],['cebola',150]],{sub:'Mercearia',tempo:'90',utens:'Panela de pressão 10 L, concha, cuba GN 1/2',foto:['prato','#8a5a34','#6f4425','#c8a06a'],modo:['Deixe o feijão de molho por no mínimo 8 horas, trocando a água antes do cozimento.','Cozinhe na pressão por 25 minutos contados a partir do início do chiado.','Em outra panela, frite o bacon, acrescente a cebola e o alho e refoque até dourar.','Junte o refogado ao feijão cozido com um pouco do caldo e cozinhe por mais 10 minutos.','Acerte o sal, apure o caldo no ponto e mantenha aquecido acima de 60 graus.']}],
    ['farofap','Farofa de bacon','Grãos','g',2100,[['farinha',1300],['bacon',350],['cebola',200],['manteiga',150],['cheiro',1]],{sub:'Mercearia',tempo:'25',utens:'Frigideira larga, espátula de madeira, cuba GN 1/6',foto:['prato','#d8b071','#c39a5b','#8a6a3a'],modo:['Frite o bacon em fogo médio até ficar crocante e reserve, mantendo a gordura na panela.','Junte a manteiga e a cebola picada e refogue até ficar transparente.','Acrescente a farinha de mandioca aos poucos, mexendo sem parar para não empelotar.','Volte o bacon, acerte o sal e finalize com cheiro-verde picado fora do fogo.']}],
    ['molhostrog','Base de strogonoff','Molhos','g',3000,[['creme',1500],['extrato',400],['ketchup',250],['mostarda',150],['manteiga',100],['cebola',250],['conhaque',60],['champignon',300]],{sub:'Mercearia',tempo:'30',utens:'Panela de fundo grosso 8 L, colher de silicone',foto:['prato','#c8703c','#e0a06a','#8c5228'],modo:['Refogue a cebola picada na manteiga até ficar transparente.','Flambe com o conhaque e deixe evaporar todo o álcool.','Acrescente o extrato de tomate e cozinhe por 3 minutos para tirar a acidez.','Junte ketchup, mostarda e o champignon fatiado e misture bem.','Desligue o fogo, incorpore o creme de leite e volte ao fogo baixo sem deixar ferver.','Resfrie em até 2 horas e guarde refrigerado por no máximo 3 dias, identificado com a data.']}],
    ['rechcarne','Recheio de carne para pastel','Molhos','g',2600,[['moida',2000],['cebola',300],['alho',20],['azeitona',150],['oleo',40],['sal',15],['cheiro',1]],{sub:'Proteína - Bovina',tempo:'30',utens:'Frigideira funda, escorredor, cuba rasa para resfriar',foto:['prato','#7a4a2c','#a3673c','#4f7a35'],modo:['Refogue a cebola e o alho no óleo até dourar.','Acrescente a carne moída e refogue em fogo alto, quebrando os grumos com a espátula.','Cozinhe até secar todo o líquido, pois recheio úmido estoura o pastel na fritura.','Junte a azeitona picada, acerte o sal e finalize com cheiro-verde.','Espalhe em cuba rasa para resfriar de 60 para 10 graus em até 2 horas e leve à geladeira.','Só monte os pastéis com o recheio totalmente frio.']}],
    ['rechcamarao','Recheio de camarão para pastel','Molhos','g',1900,[['camarao',900],['requeijao',500],['cebola',200],['manteiga',60],['alho',15],['cheiro',1]],{sub:'Proteína - Frutos do Mar',tempo:'25',utens:'Frigideira, tábua exclusiva para pescados, cuba rasa',foto:['prato','#e08a6a','#f0d0b8','#4f7a35'],modo:['Higienize o camarão, escorra bem e corte em cubos médios.','Refogue a cebola e o alho na manteiga e acrescente o camarão.','Salteie por 3 minutos apenas, até ficar rosado, sem deixar borrachudo.','Desligue o fogo, incorpore o requeijão e o cheiro-verde e acerte o sal.','Resfrie rapidamente e mantenha refrigerado, usando em até 2 dias.']}],
    ['saladamix','Salada mista higienizada','Hortifruti','g',3000,[['alface',6],['tomate',900],['cenoura',600]],{sub:'Hortifruti',tempo:'30',utens:'Cubas plásticas, centrífuga de folhas, solução clorada',foto:['prato','#4f7a35','#c73b2e','#e08a2a'],modo:['Separe as folhas, descarte as partes danificadas e lave em água corrente.','Deixe de molho em solução clorada própria para alimentos conforme o rótulo.','Enxágue em água potável e centrifugue as folhas até secar.','Corte o tomate em meia-lua e rale a cenoura na hora do serviço.','Monte a cuba somente no momento da distribuição e mantenha abaixo de 10 graus.']}],
    ['pure','Purê de batata','Legumes','g',3000,[['batata',2500],['leite',500],['manteiga',200],['sal',20]],{sub:'Hortifruti',tempo:'40',utens:'Panela 10 L, espremedor de batata, cuba GN 1/3',foto:['prato','#f3e6c0','#e8d8a8','#d8c08a'],modo:['Descasque as batatas, corte em pedaços iguais e cozinhe em água com sal até ficarem macias.','Escorra bem e passe ainda quentes pelo espremedor.','Volte ao fogo baixo com a manteiga e o leite morno, mexendo até ficar liso.','Acerte o sal e mantenha aquecido acima de 60 graus, cobrindo a cuba para não formar película.']}],
    ['macalho','Macarrão ao alho e óleo','Grãos','g',3600,[['macarrao',1500],['oleo',200],['alho',70],['sal',25],['cheiro',1]],{sub:'Mercearia',tempo:'25',utens:'Panela 20 L, escorredor, frigideira larga',foto:['prato','#efd9a0','#e0c47c','#4f7a35'],modo:['Cozinhe o macarrão em água fervente com sal até o ponto al dente.','Escorra e reserve um pouco da água do cozimento.','Doure o alho fatiado no óleo em fogo baixo, sem queimar, pois amarga.','Junte o macarrão, misture com um pouco da água reservada e acerte o sal.','Finalize com cheiro-verde e sirva imediatamente ou mantenha na cuba acima de 60 graus.']}],
    ['carnelegumes','Carne moída com legumes','Molhos','g',2600,[['moida',1500],['cenoura',400],['tomate',300],['cebola',250],['alho',20],['oleo',50],['sal',15]],{sub:'Proteína - Bovina',tempo:'35',utens:'Panela de fundo grosso 8 L, cuba GN 1/2',foto:['prato','#8a4a2c','#d86a2c','#4f7a35'],modo:['Refogue cebola e alho no óleo até dourar.','Acrescente a carne moída e refogue em fogo alto até perder a cor de cru.','Junte a cenoura em cubos pequenos e o tomate sem pele e sem semente.','Cozinhe em fogo baixo por 15 minutos até os legumes ficarem macios.','Acerte o sal e mantenha aquecido acima de 60 graus.']}],
    ['polenta','Polenta cremosa','Grãos','g',3200,[['fubá',700],['manteiga',150],['sal',20],['leite',300]],{sub:'Mercearia',tempo:'40',utens:'Panela de fundo grosso, fouet, cuba GN 1/3',foto:['prato','#f0c04c','#e0ac36','#c89020'],modo:['Dissolva o fubá em água fria para não empelotar.','Leve ao fogo médio mexendo sempre com o fouet até engrossar.','Cozinhe em fogo baixo por 30 minutos, mexendo a cada 5 minutos.','Finalize com manteiga e leite, acerte o sal e mantenha aquecida.']}]],
  fichas:[['Filé ao molho madeira','Prato Principal',72,84,320,1.5,20,[['file',220],['manteiga',20]],{utens:'Frigideira de ferro, pinça, termômetro espeto',foto:['prato','#6b3a20','#c8a06a','#4f7a35'],fin:'Servir no prato quente, molho por cima do medalhão, arroz e legumes ao lado.',modo:['Tempere o medalhão com sal e pimenta 10 minutos antes.','Sele dos dois lados na frigideira bem quente com manteiga.','Finalize no ponto pedido pelo cliente e deixe descansar 2 minutos.','Nape com o molho madeira quente na hora de servir.']}],
    ['Risoto de camarão','Prato Principal',78,92,240,1.5,25,[['camarao',180],['creme',60],['parmesao',30]],{utens:'Panela rasa larga, concha, colher de silicone',foto:['prato','#e8b06a','#f0d8b0','#e06a4a'],fin:'Risoto cremoso, camarões por cima e parmesão ralado na hora.',modo:['Salteie os camarões rapidamente e reserve.','Refogue a cebola, junte o arroz arbóreo e o vinho branco.','Acrescente o caldo quente aos poucos, mexendo sempre.','Finalize fora do fogo com creme de leite, parmesão e os camarões.']}],
    ['Salmão grelhado','Prato Principal',86,98,210,1.5,18,[['salmao',220],['aspargo',80],['manteiga',15]],{utens:'Frigideira antiaderente, espátula de peixe',foto:['prato','#e8845a','#f0c8a0','#4f7a35'],fin:'Pele crocante voltada para cima, aspargos ao lado e fio de azeite.',modo:['Seque bem o filé e tempere apenas com sal e pimenta.','Grelhe com a pele para baixo em fogo médio-alto por 4 minutos.','Vire e finalize por 2 minutos, mantendo o centro rosado.','Salteie os aspargos na manteiga e monte o prato.']}],
    ['Fettuccine Alfredo','Prato Principal',58,68,300,1.2,16,[['massa',200],['molhoP',120]],{utens:'Panela 10 L, escorredor, frigideira larga',foto:['prato','#f0e2b8','#e8d49a','#c8a06a'],fin:'Massa envolvida no molho, parmesão ralado e pimenta moída na hora.',modo:['Cozinhe a massa fresca por 3 minutos em água fervente com sal.','Aqueça o molho parmesão em fogo baixo.','Escorra a massa e finalize dentro do molho por 1 minuto.','Sirva imediatamente, pois a massa continua absorvendo o molho.']}],
    ['Taça de vinho','Bebidas',26,0,520,0,2,[['vinho',0.2]],{utens:'Taça de vinho tinto, saca-rolhas',foto:['prato','#7a1f3a','#a83a55','#e0c8a0'],fin:'Servir a 16 graus, taça preenchida até um terço.',modo:['Abrir a garrafa na frente do cliente.','Servir 200 ml por taça.']}],
    ['À la minuta de carne','Prato Principal',42.9,49.9,380,0,12,[['alcatra',200],['arrozc',200],['feijaoc',180],['batata',150],['oleo',25],['ovo',1],['saladamix',80],['farofap',30]],{utens:'Chapa, fritadeira, pinça, prato oval 30 cm',foto:['prato','#7a4128','#f7f4ec','#4f7a35'],fin:'Prato oval: arroz e feijão de um lado, bife com ovo por cima, batata frita e salada. Farofa em cumbuca separada.',modo:['Retire o bife da geladeira e tempere com sal e alho na hora do pedido.','Frite a batata em óleo a 180 graus por 4 minutos até dourar e escorra.','Grelhe o bife na chapa bem quente, 2 minutos de cada lado para o ponto ao ponto.','Frite o ovo com a gema mole em frigideira separada.','Monte o prato com arroz, feijão, batata e salada, colocando o ovo sobre o bife.','Envie com farofa em cumbuca e sirva em até 12 minutos do pedido.']}],
    ['À la minuta de frango','Prato Principal',36.9,42.9,340,0,12,[['peito',200],['arrozc',200],['feijaoc',180],['batata',150],['oleo',25],['ovo',1],['saladamix',80],['farofap',30]],{utens:'Chapa, fritadeira, pinça, prato oval 30 cm',foto:['prato','#e0b060','#f7f4ec','#4f7a35'],fin:'Mesma montagem da minuta de carne, com filé de frango grelhado dourado.',modo:['Abra o filé de frango em bife e tempere com sal, alho e limão.','Grelhe na chapa por 4 minutos de cada lado até dourar e atingir 74 graus no centro.','Frite a batata em óleo a 180 graus e escorra bem.','Frite o ovo e monte o prato com arroz, feijão, batata e salada.','Sirva com farofa em cumbuca separada.']}],
    ['Strogonoff de carne','Prato Principal',44.9,52.9,260,0,14,[['alcatra',180],['molhostrog',200],['arrozc',220],['bpalha',40]],{utens:'Frigideira larga, pinça, cumbuca de porcelana',foto:['prato','#c8703c','#f7f4ec','#e0c060'],fin:'Strogonoff na cumbuca, arroz ao lado e batata palha por cima só na hora de servir.',modo:['Corte a alcatra em tiras finas no sentido contrário das fibras.','Sele as tiras em fogo alto na frigideira bem quente, em pequenas porções.','Junte a base de strogonoff já pronta e aqueça sem deixar ferver.','Acerte o sal e sirva na cumbuca com arroz ao lado.','Cubra com batata palha apenas no momento da saída para não murchar.']}],
    ['Strogonoff de frango','Prato Principal',38.9,45.9,300,0,14,[['peito',200],['molhostrog',200],['arrozc',220],['bpalha',40]],{utens:'Frigideira larga, pinça, cumbuca de porcelana',foto:['prato','#d8904c','#f7f4ec','#e0c060'],fin:'Mesma montagem do strogonoff de carne, com cubos de frango dourados.',modo:['Corte o filé de frango em cubos de 2 cm e tempere com sal e alho.','Doure os cubos em fogo alto até atingir 74 graus no centro.','Acrescente a base de strogonoff e aqueça sem ferver.','Sirva na cumbuca com arroz e finalize com batata palha na saída.']}],
    ['Pastel de carne','Lanches',14.9,18.9,620,0.18,6,[['disco',1],['rechcarne',70],['oleo',15]],{utens:'Fritadeira, aranha, rolinho de vedar, papel absorvente',foto:['pastel','#e0a850','#f0d8a0','#4f7a35'],fin:'Servir imediatamente em papel próprio, escorrido e sem excesso de óleo.',modo:['Monte o pastel com 70 g de recheio frio no centro do disco.','Feche vedando bem as bordas com o rolinho, sem deixar ar dentro.','Frite em óleo a 180 graus por 3 minutos, virando na metade do tempo.','Escorra na aranha e depois em papel absorvente por 30 segundos.','Envie na hora, pois pastel parado perde a crocância em 3 minutos.']}],
    ['Pastel de queijo','Lanches',13.9,17.9,580,0.18,6,[['disco',1],['muss',70],['oleo',15]],{utens:'Fritadeira, aranha, rolinho de vedar, papel absorvente',foto:['pastel','#e8b860','#f7e8b8','#e0c060'],fin:'Servir imediatamente, cortado ao meio se o cliente pedir para dividir.',modo:['Distribua a mussarela fatiada no centro do disco, sem chegar às bordas.','Feche vedando bem para o queijo não vazar na fritura.','Frite em óleo a 180 graus por 3 minutos até dourar por igual.','Escorra bem e sirva imediatamente.']}],
    ['Pastel de camarão','Lanches',19.9,24.9,240,0.18,7,[['disco',1],['rechcamarao',70],['oleo',15]],{utens:'Fritadeira, aranha, rolinho de vedar, papel absorvente',foto:['pastel','#e09860','#f0c8a0','#e06a4a'],fin:'Servir imediatamente, acompanhado de limão em gomos.',modo:['Use o recheio de camarão gelado, com 70 g por pastel.','Feche vedando bem as bordas e confira se não ficou ar dentro.','Frite em óleo a 180 graus por 3 minutos.','Escorra e sirva na hora com gomos de limão.']}],
    ['Marmita de carne','Prato Principal',32.9,38.9,480,1.9,8,[['alcatra',160],['arrozc',250],['feijaoc',200],['farofap',40],['saladamix',70],['batata',120],['oleo',20]],{utens:'Marmitex nº 8, chapa, fritadeira, seladora manual',foto:['marmita','#f7f4ec','#8a5a34','#4f7a35'],fin:'Marmitex dividido: arroz e feijão de um lado, carne e batata do outro, salada em saquinho separado.',modo:['Monte a marmita apenas quando o pedido entrar, nunca com antecedência.','Grelhe o bife na chapa e frite a batata em óleo a 180 graus.','Porcione arroz e feijão quentes acima de 60 graus.','Feche a marmita e envie a salada em embalagem separada para não murchar.','Despache com kit de talher e guardanapo em até 8 minutos.']}],
    ['Marmita de frango','Prato Principal',28.9,34.9,520,1.9,8,[['peito',170],['arrozc',250],['feijaoc',200],['farofap',40],['saladamix',70],['batata',120],['oleo',20]],{utens:'Marmitex nº 8, chapa, fritadeira, seladora manual',foto:['marmita','#f7f4ec','#e0b060','#4f7a35'],fin:'Mesma montagem da marmita de carne, com filé de frango grelhado.',modo:['Grelhe o filé de frango até atingir 74 graus no centro.','Frite a batata e escorra bem antes de montar.','Porcione arroz e feijão quentes e feche a marmita.','Envie salada e farofa em embalagens separadas.']}],
    ['Arroz branco','Acompanhamento',39.9,0,0,0,5,[['arrozc',1000]],{utens:'Cuba GN 1/1, colher de servir',foto:['prato','#f7f4ec','#efeae0','#e6dfd0'],fin:'Cuba sempre abaixo de dois terços da altura, reposta e nunca completada por cima.',modo:['Transferir o arroz cozido para a cuba com garfo, mantendo os grãos soltos.','Manter a cuba no balcão quente acima de 60 graus.','Repor a cada 40 minutos com cuba nova, sem misturar com o que já estava exposto.']}],
    ['Feijão carioca','Acompanhamento',39.9,0,0,0,5,[['feijaoc',1000]],{utens:'Cuba GN 1/2, concha de 100 ml',foto:['prato','#8a5a34','#6f4425','#c8a06a'],fin:'Caldo no ponto, sem separar. Mexer a cada reposição.',modo:['Transferir o feijão quente para a cuba do balcão.','Conferir a temperatura acima de 60 graus a cada hora.','Repor com cuba nova conforme o consumo.']}],
    ['Farofa de bacon','Acompanhamento',39.9,0,0,0,5,[['farofap',1000]],{utens:'Cuba GN 1/6, colher de servir',foto:['prato','#d8b071','#c39a5b','#8a6a3a'],fin:'Cuba rasa, reposta em pequenas quantidades para manter a farofa solta.',modo:['Soltar a farofa com garfo antes de levar ao balcão.','Repor em pequenas quantidades, pois a farofa resseca rápido no calor.']}],
    ['Batata frita','Acompanhamento',39.9,0,0,0,8,[['batata',1000],['oleo',180],['sal',10]],{utens:'Fritadeira, aranha, cuba perfurada GN 1/3',foto:['prato','#e8c060','#e0a840','#c88820'],fin:'Cuba perfurada para escorrer, sal apenas na saída da fritura.',modo:['Corte a batata em palito de 1 cm e lave para retirar o amido.','Faça a primeira fritura a 150 graus por 4 minutos e escorra.','Finalize a 180 graus por 2 minutos apenas na hora de subir ao balcão.','Sal apenas depois de escorrer e repor a cada 20 minutos.']}],
    ['Salada mista','Acompanhamento',39.9,0,0,0,5,[['saladamix',1000]],{utens:'Cuba GN 1/3 sobre gelo, pegador exclusivo',foto:['prato','#4f7a35','#c73b2e','#e08a2a'],fin:'Cuba fria sobre leito de gelo, abaixo de 10 graus, com pegador próprio.',modo:['Montar a cuba somente na abertura do serviço.','Manter sobre gelo e conferir a temperatura a cada hora.','Nunca devolver ao estoque o que sobrou exposto.']}],
    ['Purê de batata','Acompanhamento',39.9,0,0,0,5,[['pure',1000]],{utens:'Cuba GN 1/3, colher de servir',foto:['prato','#f3e6c0','#e8d8a8','#d8c08a'],fin:'Superfície lisa, cuba tampada entre as reposições para não criar película.',modo:['Levar o purê quente para a cuba e alisar a superfície.','Manter acima de 60 graus e mexer a cada reposição.']}],
    ['Macarrão ao alho e óleo','Acompanhamento',39.9,0,0,0,5,[['macalho',1000]],{utens:'Cuba GN 1/2, pegador de massa',foto:['prato','#efd9a0','#e0c47c','#4f7a35'],fin:'Massa solta, com fio de óleo na reposição para não grudar.',modo:['Soltar a massa com pegador antes de levar ao balcão.','Repor em pequenas quantidades para não passar do ponto.']}],
    ['Frango grelhado','Prato Principal',39.9,0,0,0,10,[['peito',1000],['alho',20],['sal',12],['oleo',30]],{utens:'Chapa, pinça, cuba GN 1/2',foto:['prato','#e0b060','#c89040','#4f7a35'],fin:'Filés inteiros na cuba, cortados apenas na reposição para não ressecar.',modo:['Temperar os filés com sal e alho e deixar descansar 20 minutos.','Grelhar na chapa até atingir 74 graus no centro.','Transferir para a cuba e manter acima de 60 graus.']}],
    ['Carne moída com legumes','Prato Principal',39.9,0,0,0,5,[['carnelegumes',1000]],{utens:'Cuba GN 1/2, colher de servir',foto:['prato','#8a4a2c','#d86a2c','#4f7a35'],fin:'Cuba com caldo no ponto, sem excesso de gordura na superfície.',modo:['Levar a preparação quente para a cuba.','Retirar o excesso de gordura da superfície antes de expor.','Manter acima de 60 graus e repor conforme o consumo.']}],
    ['Bife acebolado','Prato Principal',39.9,0,0,0,12,[['alcatra',1000],['cebola',300],['oleo',40],['sal',12]],{utens:'Chapa, pinça, cuba GN 1/2',foto:['prato','#7a4128','#c8a06a','#e0c060'],fin:'Bifes cobertos com a cebola dourada e um pouco do caldo da chapa.',modo:['Temperar os bifes com sal na hora de grelhar.','Grelhar na chapa bem quente, 2 minutos de cada lado.','Dourar a cebola em anéis na mesma chapa e cobrir os bifes.','Levar para a cuba com um pouco do caldo para não ressecar.']}],
    ['Polenta cremosa','Acompanhamento',39.9,0,0,0,5,[['polenta',1000]],{utens:'Cuba GN 1/3, concha',foto:['prato','#f0c04c','#e0ac36','#c89020'],fin:'Cuba tampada entre reposições, mexida a cada 30 minutos.',modo:['Levar a polenta quente para a cuba.','Mexer a cada 30 minutos para não firmar na superfície.']}]],
  receitas:[{sub:'Cartão de Crédito',forma:'Cartão de Crédito',v:62000},{sub:'PIX',forma:'PIX',v:34000},{sub:'Cartão de Débito',forma:'Cartão de Débito',v:22000},{sub:'Dinheiro',forma:'Dinheiro',v:12000},{sub:'Ifood',forma:'Ifood',v:15000}],
  cmv:[{sub:'Proteína - Bovina',desc:'Casa de Carnes',v:15500,forn:'Casa de Carnes',d:8},{sub:'Proteína - Frutos do Mar',desc:'Peixaria Maré',v:9000,forn:'Peixaria Maré',d:9},{sub:'Laticínios',desc:'Frios e laticínios',v:6800,forn:'Frios Sul',d:7},{sub:'Hortifruti',desc:'Hortifruti',v:5200,forn:'Ceasa Central',d:9},{sub:'Mercearia',desc:'Grãos e mercearia',v:5600,forn:'Atacadão',d:6},{sub:'Embalagens',desc:'Marmitex e descartáveis',v:2100,forn:'Embalar+',d:15},{sub:'Bebidas',desc:'Adega / bebidas',v:6800,forn:'Adega Central',d:12}],
  desp:[{g:'Mão-de-Obra',sub:'Salários',desc:'Folha CLT (cozinha+salão)',v:33000,d:5},{g:'Mão-de-Obra',sub:'Pró-labore',desc:'Pró-labore',v:11000,d:5},{g:'Mão-de-Obra',sub:'Taxa de Serviço',desc:'10% repassado à equipe',v:9000,d:5},{g:'Encargos Sociais',sub:'FGTS',desc:'FGTS',v:2640,d:7},{g:'Despesas Prediais',sub:'Aluguel',desc:'Aluguel',v:12000,d:10},{g:'Utilidades',sub:'Energia Elétrica',desc:'Energia',v:3800,d:15},{g:'Utilidades',sub:'Gás',desc:'Gás',v:1600,d:18},{g:'Impostos',sub:'Simples Nacional',desc:'DAS Simples',v:8700,d:20},{g:'Publicidade',sub:'Marketing Digital',desc:'Gestão de redes',v:1800,d:10},{g:'Despesas Financeiras',sub:'Taxas de Cartões',desc:'Taxas de cartão',v:2900,d:28}],
  desperdicios:[{key:'salmao',nome:'Salmão fresco',qtd:1.2,uni:'kg',cu:79.90,motivo:'Validade',acao:'Descarte',d:14},{key:'batata',nome:'Batata inglesa',qtd:6,uni:'kg',cu:5.90,motivo:'Batata cortada e não usada no turno',acao:'Descarte',d:18},{key:'rechcarne',nome:'Recheio de carne para pastel',qtd:1.5,uni:'kg',cu:31.20,motivo:'Sobra de montagem no fim do dia',acao:'Descarte',d:22}],
  cmvReg:{ei:11000,compras:52000,ef:10700,vendas:145000},
  fixos:[['Aluguel',12000,'Despesas Prediais','Aluguel'],['Energia Elétrica',3800,'Utilidades','Energia Elétrica'],['Gás',1600,'Utilidades','Gás'],['Contabilidade',1100,'Terceiros','Contabilidade'],['Marketing Digital',1800,'Publicidade','Marketing Digital']],
  funcionarios:[demoFunc('Chef de Cozinha','Cozinha',5200),demoFunc('Sous Chef','Cozinha',3200),demoFunc('Cozinheiro de Praça Quente','Cozinha',2600),demoFunc('Pasteleiro','Cozinha',2400),demoFunc('Auxiliar de Cozinha','Cozinha',2100),demoFunc('Garçom 1','Salão',2000),demoFunc('Garçom 2','Salão',2000),demoFunc('Sócio-proprietário','Sócio',11000,'Sócio')],
  fornecedores:['Casa de Carnes','Peixaria Maré','Massas & Cia','Frios Sul','Ceasa Central','Adega Central','Atacadão','Embalar+'],
  buffet:{kg:39.9,cubas:[[14,6],[15,5],[20,3.5],[17,3],[16,2],[18,3],[19,3],[24,2.5],[21,3.5],[23,3],[22,3],[8,3]]}},

 {nome:'Demo · Pizzaria',mixIfood:45,cmvAlvo:28,taxaCartao:3.2,
  insumos:[['farinha','Farinha de trigo','Grãos','kg',4.20,1,'Atacadão'],['molho','Molho de tomate','Mercearia','kg',9.50,1,'Atacadão'],['muss','Mussarela','Frios e Laticínios','kg',38.90,1,'Frios Sul'],['calab','Calabresa','Proteínas','kg',24.00,1,'Frios Sul'],['presunto','Presunto','Frios e Laticínios','kg',28.00,1,'Frios Sul'],['catupiry','Catupiry','Frios e Laticínios','kg',32.00,1,'Frios Sul'],['azeitona','Azeitona','Mercearia','kg',18.00,1,'Atacadão'],['refri','Refrigerante 2L','Bebidas','un',7.50,1,'Distribuidora Sul'],['caixa','Caixa de pizza','Embalagens','un',1.80,1,'Embalar+']],
  preparados:[['massa','Massa de pizza','Padaria','g',4000,[['farinha',2400],['molho',200]]]],
  fichas:[['Pizza Mussarela G','Prato Principal',49,55,900,1.8,18,[['massa',420],['molho',120],['muss',180]]],['Pizza Calabresa G','Prato Principal',52,58,760,1.8,18,[['massa',420],['molho',120],['muss',150],['calab',110]]],['Pizza Portuguesa G','Prato Principal',56,62,540,1.8,20,[['massa',420],['molho',120],['muss',140],['presunto',80],['azeitona',30]]],['Pizza Frango c/ Catupiry G','Prato Principal',56,62,610,1.8,20,[['massa',420],['molho',120],['muss',120],['catupiry',100]]],['Refrigerante 2L','Bebidas',12,14,880,0,1,[['refri',1]]]],
  receitas:[{sub:'Ifood',forma:'Ifood',v:52000},{sub:'PIX',forma:'PIX',v:28000},{sub:'Cartão de Crédito',forma:'Cartão de Crédito',v:26000},{sub:'Cartão de Débito',forma:'Cartão de Débito',v:12000},{sub:'Dinheiro',forma:'Dinheiro',v:7000}],
  cmv:[{sub:'Laticínios',desc:'Frios (mussarela, catupiry)',v:15000,forn:'Frios Sul',d:8},{sub:'Mercearia',desc:'Farinha, molho, azeitona',v:9000,forn:'Atacadão',d:6},{sub:'Proteína - Bovina',desc:'Calabresa / presunto',v:4500,forn:'Frios Sul',d:8},{sub:'Bebidas',desc:'Refrigerantes',v:3500,forn:'Distribuidora Sul',d:12},{sub:'Embalagens',desc:'Caixas de pizza',v:3000,forn:'Embalar+',d:15}],
  desp:[{g:'Mão-de-Obra',sub:'Salários',desc:'Folha CLT (pizzaiolos+atend.)',v:22000,d:5},{g:'Mão-de-Obra',sub:'Pró-labore',desc:'Pró-labore',v:9000,d:5},{g:'Terceiros',sub:'Motoboy / Delivery',desc:'Entregadores',v:6800,d:5},{g:'Encargos Sociais',sub:'FGTS',desc:'FGTS',v:1760,d:7},{g:'Despesas Prediais',sub:'Aluguel',desc:'Aluguel',v:6500,d:10},{g:'Utilidades',sub:'Energia Elétrica',desc:'Energia',v:2600,d:15},{g:'Utilidades',sub:'Gás',desc:'Gás (forno)',v:2400,d:18},{g:'Impostos',sub:'Simples Nacional',desc:'DAS Simples',v:7500,d:20},{g:'Despesas Financeiras',sub:'Taxas de Cartões',desc:'Taxas cartão + comissão iFood na conta',v:3200,d:28},{g:'Publicidade',sub:'Marketing Digital',desc:'Anúncios',v:1500,d:10}],
  desperdicios:[{key:'muss',nome:'Mussarela',qtd:1.5,uni:'kg',cu:38.90,motivo:'Sobra ralada',acao:'Descarte',d:16},{key:'massa',nome:'Massa de pizza',qtd:1.2,uni:'kg',cu:0,motivo:'Massa passou do ponto',acao:'Descarte',d:24}],
  cmvReg:{ei:6000,compras:35500,ef:6500,vendas:125000},
  fixos:[['Aluguel',6500,'Despesas Prediais','Aluguel'],['Energia Elétrica',2600,'Utilidades','Energia Elétrica'],['Gás',2400,'Utilidades','Gás'],['Contabilidade',800,'Terceiros','Contabilidade'],['Marketing Digital',1500,'Publicidade','Marketing Digital']],
  funcionarios:[demoFunc('Pizzaiolo 1','Cozinha',2800),demoFunc('Pizzaiolo 2','Cozinha',2600),demoFunc('Atendente','Salão',2000),demoFunc('Sócio-proprietário','Sócio',9000,'Sócio')],
  fornecedores:['Atacadão','Frios Sul','Distribuidora Sul','Embalar+']},

 {nome:'Demo · Hamburgueria',mixIfood:48,cmvAlvo:31,taxaCartao:3.2,
  insumos:[['blend','Blend bovino 180g','Proteínas','kg',36.90,1,'Casa de Carnes'],['pao','Pão brioche','Padaria','un',1.60,1,'Padaria Central'],['cheddar','Cheddar fatiado','Frios e Laticínios','kg',44.00,1,'Frios Sul'],['bacon','Bacon','Proteínas','kg',32.00,1,'Frios Sul'],['batata','Batata palito congelada','Congelados','kg',13.90,1,'Atacadão'],['alface','Alface','Hortifruti','kg',12.00,1,'Ceasa Central'],['tomate','Tomate','Hortifruti','kg',7.90,1,'Ceasa Central'],['maionese','Maionese','Mercearia','kg',14.00,1,'Atacadão'],['refri','Refrigerante lata','Bebidas','un',3.20,1,'Distribuidora Sul'],['embal','Embalagem burger','Embalagens','un',1.40,1,'Embalar+']],
  preparados:[['molhoc','Molho da casa','Molhos','g',1000,[['maionese',700],['tomate',120]]]],
  fichas:[['Cheeseburger','Lanches',28,34,1200,1.4,8,[['blend',180],['pao',1],['cheddar',40],['molhoc',20],['embal',1]]],['Bacon Burger','Lanches',34,40,980,1.4,9,[['blend',180],['pao',1],['cheddar',40],['bacon',30],['molhoc',20],['embal',1]]],['Smash Duplo','Lanches',38,44,760,1.4,10,[['blend',240],['pao',1],['cheddar',60],['molhoc',20],['embal',1]]],['Batata c/ Cheddar','Acompanhamento',24,28,900,0.9,6,[['batata',250],['cheddar',40]]],['Refrigerante lata','Bebidas',7,8,1050,0,1,[['refri',1]]]],
  receitas:[{sub:'Ifood',forma:'Ifood',v:50000},{sub:'PIX',forma:'PIX',v:24000},{sub:'Cartão de Crédito',forma:'Cartão de Crédito',v:22000},{sub:'Cartão de Débito',forma:'Cartão de Débito',v:12000},{sub:'Dinheiro',forma:'Dinheiro',v:7000}],
  cmv:[{sub:'Proteína - Bovina',desc:'Blend e bacon',v:14000,forn:'Casa de Carnes',d:8},{sub:'Laticínios',desc:'Cheddar / frios',v:6500,forn:'Frios Sul',d:8},{sub:'Mercearia',desc:'Pães, batata, molhos',v:7500,forn:'Atacadão',d:6},{sub:'Bebidas',desc:'Refrigerantes',v:3650,forn:'Distribuidora Sul',d:12},{sub:'Embalagens',desc:'Embalagens delivery',v:4000,forn:'Embalar+',d:15}],
  desp:[{g:'Mão-de-Obra',sub:'Salários',desc:'Folha CLT',v:20000,d:5},{g:'Mão-de-Obra',sub:'Pró-labore',desc:'Pró-labore',v:8000,d:5},{g:'Terceiros',sub:'Motoboy / Delivery',desc:'Entregadores',v:6000,d:5},{g:'Encargos Sociais',sub:'FGTS',desc:'FGTS',v:1600,d:7},{g:'Despesas Prediais',sub:'Aluguel',desc:'Aluguel',v:6000,d:10},{g:'Utilidades',sub:'Energia Elétrica',desc:'Energia',v:2400,d:15},{g:'Utilidades',sub:'Gás',desc:'Gás',v:1400,d:18},{g:'Impostos',sub:'Simples Nacional',desc:'DAS Simples',v:6900,d:20},{g:'Publicidade',sub:'Marketing Digital',desc:'Anúncios e influencers',v:2500,d:10},{g:'Despesas Financeiras',sub:'Taxas de Cartões',desc:'Taxas cartão',v:2600,d:28}],
  desperdicios:[{key:'blend',nome:'Blend bovino',qtd:2,uni:'kg',cu:36.90,motivo:'Ponto errado',acao:'Descarte',d:15},{key:'pao',nome:'Pão brioche',qtd:30,uni:'un',cu:1.60,motivo:'Ressecado',acao:'Descarte',d:23}],
  cmvReg:{ei:5000,compras:35650,ef:5000,vendas:115000},
  fixos:[['Aluguel',6000,'Despesas Prediais','Aluguel'],['Energia Elétrica',2400,'Utilidades','Energia Elétrica'],['Gás',1400,'Utilidades','Gás'],['Contabilidade',800,'Terceiros','Contabilidade'],['Marketing Digital',2500,'Publicidade','Marketing Digital']],
  funcionarios:[demoFunc('Chapeiro 1','Cozinha',2600),demoFunc('Chapeiro 2','Cozinha',2400),demoFunc('Atendente','Salão',2000),demoFunc('Sócio-proprietário','Sócio',8000,'Sócio')],
  fornecedores:['Casa de Carnes','Frios Sul','Atacadão','Padaria Central','Distribuidora Sul','Embalar+']},

 {nome:'Demo · Sushi',mixIfood:40,cmvAlvo:36,taxaCartao:3.2,
  insumos:[['salmao','Salmão sashimi','Frutos do Mar','kg',82.90,1,'Peixaria Maré'],['atum','Atum','Frutos do Mar','kg',89.00,1,'Peixaria Maré'],['tilapia','Tilápia (filé)','Frutos do Mar','kg',28.90,1,'Peixaria Maré'],['kani','Kani','Frutos do Mar','kg',24.00,1,'Peixaria Maré'],['arroz','Arroz japonês','Grãos','kg',9.90,1,'Oriental Imports'],['nori','Alga nori','Mercearia','un',0.90,1,'Oriental Imports'],['creamcheese','Cream cheese','Frios e Laticínios','kg',36.00,1,'Frios Sul'],['shoyu','Shoyu','Mercearia','L',14.00,1,'Oriental Imports'],['gergelim','Gergelim','Mercearia','kg',26.00,1,'Oriental Imports'],['pepino','Pepino japonês','Hortifruti','kg',9.00,1,'Ceasa Central'],['edamame','Edamame','Hortifruti','kg',18.00,1,'Ceasa Central'],['macarrao','Macarrão yakisoba','Mercearia','kg',8.00,1,'Oriental Imports'],['refri','Refrigerante lata','Bebidas','un',3.20,1,'Distribuidora Sul'],['embal','Embalagem sushi','Embalagens','un',2.20,1,'Embalar+']],
  preparados:[['arroztemp','Arroz temperado','Grãos','g',2500,[['arroz',1000],['shoyu',60]]]],
  fichas:[['Combinado 20 peças','Prato Principal',72,84,620,2.2,20,[['arroztemp',300],['salmao',150],['nori',3],['creamcheese',40],['embal',1]]],['Combinado 30 peças','Prato Principal',98,112,480,2.5,25,[['arroztemp',450],['salmao',180],['atum',80],['nori',4],['creamcheese',50],['embal',1]]],['Hot Roll (8un)','Prato Principal',36,42,700,1.5,15,[['arroztemp',180],['salmao',60],['creamcheese',40],['nori',2],['embal',1]]],['Temaki Salmão','Prato Principal',32,38,540,1.2,8,[['arroztemp',120],['salmao',90],['nori',1],['creamcheese',20]]],['Sashimi Salmão (10)','Prato Principal',52,60,360,1.2,10,[['salmao',180]]],['Uramaki Filadélfia (10)','Prato Principal',35,40,820,2.2,15,[['arroztemp',180],['salmao',90],['creamcheese',50],['nori',3],['embal',1]]],['Barca Especial 50 peças','Prato Principal',135,152,190,4.4,35,[['arroztemp',600],['salmao',350],['atum',150],['creamcheese',100],['nori',6],['embal',2]]],['Poke Bowl Salmão','Prato Principal',44,50,560,2.2,10,[['arroztemp',200],['salmao',120],['pepino',40],['edamame',40],['embal',1]]],['Guioza (6un)','Entrada',17,20,430,0.9,10,[['kani',60],['creamcheese',30],['embal',1]]],['Yakisoba','Prato Principal',31,36,610,1.5,16,[['macarrao',220],['tilapia',150],['kani',120],['edamame',40],['pepino',40],['shoyu',30],['embal',1]]],['Sashimi Atum Premium (10)','Prato Principal',36,42,200,1.2,10,[['atum',180]]],['Refrigerante lata','Bebidas',8,9,900,0,1,[['refri',1]]]],
  receitas:[{sub:'Ifood',forma:'Ifood',v:48000},{sub:'PIX',forma:'PIX',v:30000},{sub:'Cartão de Crédito',forma:'Cartão de Crédito',v:32000},{sub:'Cartão de Débito',forma:'Cartão de Débito',v:14000},{sub:'Dinheiro',forma:'Dinheiro',v:11000}],
  cmv:[{sub:'Proteína - Frutos do Mar',desc:'Salmão e atum',v:33000,forn:'Peixaria Maré',d:8},{sub:'Mercearia',desc:'Arroz, nori, shoyu (importados)',v:7000,forn:'Oriental Imports',d:6},{sub:'Laticínios',desc:'Cream cheese',v:3600,forn:'Frios Sul',d:8},{sub:'Hortifruti',desc:'Hortifruti',v:1400,forn:'Ceasa Central',d:9},{sub:'Embalagens',desc:'Embalagens delivery',v:3600,forn:'Embalar+',d:15}],
  desp:[{g:'Mão-de-Obra',sub:'Salários',desc:'Folha (sushimen+atend.)',v:26000,d:5},{g:'Mão-de-Obra',sub:'Pró-labore',desc:'Pró-labore',v:9000,d:5},{g:'Terceiros',sub:'Motoboy / Delivery',desc:'Entregadores',v:5200,d:5},{g:'Encargos Sociais',sub:'FGTS',desc:'FGTS',v:2080,d:7},{g:'Despesas Prediais',sub:'Aluguel',desc:'Aluguel',v:8000,d:10},{g:'Utilidades',sub:'Energia Elétrica',desc:'Energia',v:3000,d:15},{g:'Impostos',sub:'Simples Nacional',desc:'DAS Simples',v:8100,d:20},{g:'Publicidade',sub:'Marketing Digital',desc:'Anúncios',v:2000,d:10},{g:'Despesas Financeiras',sub:'Taxas de Cartões',desc:'Taxas cartão',v:2800,d:28}],
  desperdicios:[{key:'salmao',nome:'Salmão sashimi',qtd:1.5,uni:'kg',cu:82.90,motivo:'Aparas/oxidação',acao:'Descarte',d:13},{key:'arroztemp',nome:'Arroz temperado',qtd:1.8,uni:'kg',cu:0,motivo:'Sobra do dia',acao:'Descarte',d:21}],
  cmvReg:{ei:12000,compras:48600,ef:12000,vendas:135000},
  fixos:[['Aluguel',8000,'Despesas Prediais','Aluguel'],['Energia Elétrica',3000,'Utilidades','Energia Elétrica'],['Contabilidade',1000,'Terceiros','Contabilidade'],['Marketing Digital',2000,'Publicidade','Marketing Digital']],
  funcionarios:[demoFunc('Sushiman Chefe','Cozinha',4500),demoFunc('Sushiman','Cozinha',3000),demoFunc('Atendente','Salão',2000),demoFunc('Sócio-proprietário','Sócio',9000,'Sócio')],
  fornecedores:['Peixaria Maré','Oriental Imports','Frios Sul','Ceasa Central','Embalar+']},

 {nome:'Demo · Bar e Pub',mixIfood:12,cmvAlvo:30,taxaCartao:3.2,
  insumos:[['chopp','Chopp (barril litro)','Bebidas','L',9.80,1,'Distribuidora Sul'],['cerveja','Cerveja long neck','Bebidas','un',4.20,1,'Distribuidora Sul'],['gin','Gin (dose)','Bebidas','L',68.00,1,'Adega Central'],['tonica','Água tônica','Bebidas','un',3.50,1,'Distribuidora Sul'],['frango','Tulipa de frango','Proteínas','kg',16.90,1,'Casa de Carnes'],['batata','Batata palito','Congelados','kg',13.90,1,'Atacadão'],['queijo','Queijo coalho','Frios e Laticínios','kg',36.00,1,'Frios Sul'],['calab','Calabresa','Proteínas','kg',24.00,1,'Frios Sul'],['limao','Limão','Hortifruti','kg',6.00,1,'Ceasa Central']],
  preparados:[['molhob','Molho barbecue da casa','Molhos','g',1000,[['limao',60]]]],
  fichas:[['Chopp 500ml','Bebidas',14,0,3200,0,1,[['chopp',500]]],['Cerveja Long Neck','Bebidas',12,0,2400,0,1,[['cerveja',1]]],['Gin Tônica','Bebidas',28,0,760,0,3,[['gin',50],['tonica',1],['limao',20]]],['Porção Tulipa (12)','Petiscos',48,54,640,0.9,18,[['frango',700],['molhob',40]]],['Batata c/ Calabresa','Petiscos',42,48,720,0.9,12,[['batata',350],['calab',150],['queijo',80]]]],
  receitas:[{sub:'Cartão de Crédito',forma:'Cartão de Crédito',v:38000},{sub:'PIX',forma:'PIX',v:26000},{sub:'Cartão de Débito',forma:'Cartão de Débito',v:18000},{sub:'Dinheiro',forma:'Dinheiro',v:10000},{sub:'Ifood',forma:'Ifood',v:6000}],
  cmv:[{sub:'Bebidas',desc:'Chopp, cervejas e destilados',v:16000,forn:'Distribuidora Sul',d:8},{sub:'Proteína - Bovina',desc:'Frango e calabresa',v:5200,forn:'Casa de Carnes',d:8},{sub:'Mercearia',desc:'Batata, insumos petiscos',v:4200,forn:'Atacadão',d:6},{sub:'Laticínios',desc:'Queijo coalho',v:2600,forn:'Frios Sul',d:8},{sub:'Embalagens',desc:'Copos e descartáveis',v:1400,forn:'Embalar+',d:15}],
  desp:[{g:'Mão-de-Obra',sub:'Salários',desc:'Folha (bar+cozinha+salão)',v:19000,d:5},{g:'Mão-de-Obra',sub:'Pró-labore',desc:'Pró-labore',v:8000,d:5},{g:'Mão-de-Obra',sub:'Free (Diária)',desc:'Freelancers fim de semana',v:3200,d:5},{g:'Encargos Sociais',sub:'FGTS',desc:'FGTS',v:1520,d:7},{g:'Despesas Prediais',sub:'Aluguel',desc:'Aluguel',v:7500,d:10},{g:'Utilidades',sub:'Energia Elétrica',desc:'Energia',v:3200,d:15},{g:'Impostos',sub:'Simples Nacional',desc:'DAS Simples',v:5880,d:20},{g:'Publicidade',sub:'Publicidade e Propaganda',desc:'Música ao vivo/eventos',v:3000,d:10},{g:'Despesas Financeiras',sub:'Taxas de Cartões',desc:'Taxas cartão',v:2400,d:28}],
  desperdicios:[{key:'chopp',nome:'Chopp',qtd:8,uni:'L',cu:9.80,motivo:'Perda de barril/espuma',acao:'Descarte',d:17},{key:'frango',nome:'Tulipa de frango',qtd:2,uni:'kg',cu:16.90,motivo:'Sobra não vendida',acao:'Descarte',d:25}],
  cmvReg:{ei:8000,compras:29400,ef:8000,vendas:98000},
  fixos:[['Aluguel',7500,'Despesas Prediais','Aluguel'],['Energia Elétrica',3200,'Utilidades','Energia Elétrica'],['Contabilidade',800,'Terceiros','Contabilidade'],['Publicidade e Propaganda',3000,'Publicidade','Publicidade e Propaganda']],
  funcionarios:[demoFunc('Bartender','Bar',2800),demoFunc('Cozinheiro','Cozinha',2400),demoFunc('Garçom','Salão',2000),demoFunc('Sócio-proprietário','Sócio',8000,'Sócio')],
  fornecedores:['Distribuidora Sul','Adega Central','Casa de Carnes','Atacadão','Frios Sul','Ceasa Central']}
];
async function criarDemos(){
  if(!IS_SUPER)return;
  const existentes=new Set(ADMIN_ORGS.filter(o=>o.dados&&o.dados._demo).map(o=>(o.nome||'').toLowerCase()));
  const faltando=DEMO_SPECS.filter(s=>!existentes.has(s.nome.toLowerCase()));
  if(!faltando.length){toast('Todos os restaurantes demo já existem');return;}
  if(!confirm('Gerar '+faltando.length+' restaurante(s) de demonstração?\n\nCada um vem com produtos, preparados, fichas técnicas, lançamentos, desperdício, DRE e CMV real preenchidos.'))return;
  toast('Gerando demos…');let n=0;
  for(const s of faltando){try{const dados=buildDemoDados(s);const r=await sb.from('organizacoes').insert({nome:s.nome,responsavel:'Demonstração',status:'ativo',dados,consultor_id:null});if(!r.error)n++;else console.log('demo err',s.nome,r.error);}catch(e){console.log('demo',s.nome,e);}}
  toast(n?(n+' restaurante(s) demo criado(s) ✓'):'Não foi possível criar (veja o console)');adminTab='demo';showAdmin();
}
async function atualizarDemos(){ // regrava os dados dos demos a partir do DEMO_SPECS (usado quando o conteúdo-modelo muda)
  if(!IS_SUPER)return;
  const alvos=ADMIN_ORGS.filter(o=>o.dados&&o.dados._demo&&DEMO_SPECS.some(s=>s.nome.toLowerCase()===(o.nome||'').toLowerCase()));
  if(!alvos.length)return toast('Nenhum restaurante demo encontrado');
  if(!confirm('Atualizar '+alvos.length+' restaurante(s) demo com o conteúdo mais recente?\n\nATENÇÃO: tudo o que foi editado dentro dos demos será substituído pelos dados-modelo.'))return;
  toast('Atualizando demos…');let n=0;
  for(const o of alvos){
    const spec=DEMO_SPECS.find(s=>s.nome.toLowerCase()===(o.nome||'').toLowerCase());
    try{const dados=buildDemoDados(spec);const r=await sb.from('organizacoes').update({dados}).eq('id',o.id);if(!r.error){o.dados=dados;n++;}else console.log('demo upd err',o.nome,r.error);}catch(e){console.log('demo upd',o.nome,e);}
  }
  toast(n?(n+' demo(s) atualizado(s) ✓'):'Não foi possível atualizar (veja o console)');adminTab='demo';showAdmin();
}
