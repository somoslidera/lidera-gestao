/* ===================== CONTROLE DE CMV (Real por contagem) ===================== */
const MESES_PT=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
function semanaISO(iso){const p=(iso||'').split('-');if(p.length<3)return'';const dt=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));const day=(dt.getUTCDay()+6)%7;dt.setUTCDate(dt.getUTCDate()-day+3);const ft=new Date(Date.UTC(dt.getUTCFullYear(),0,4));const fd=(ft.getUTCDay()+6)%7;ft.setUTCDate(ft.getUTCDate()-fd+3);return 1+Math.round((dt-ft)/(7*24*3600*1000));}
function fmtDataBR(iso){const p=(iso||'').split('-');return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:'—';}
/* Contagem sem estoque final é período EM ABERTO: a pessoa registrou o estoque inicial e ainda vai contar no fim.
   Não entra em percentual, média, gráfico, painel nem DRE (sem o final, a conta diria que todo o estoque foi consumido).
   Enquanto está aberta, compras e vendas são lidas ao vivo dos lançamentos do período. */
function cmvRegAberta(r){return !!r&&!(+r.ef>0);}
function cmvRegCalc(r){const ei=+r.ei||0,ef=+r.ef||0;
  if(cmvRegAberta(r)){const a=cmvPeriodoAuto(r.de||'',r.data||'');return {...r,ei,co:a.compras,ef:0,ve:a.vendas,cmvRS:0,pct:0,cls:'',aberta:true};}
  const co=+r.compras||0,ve=+r.vendas||0;const cmvRS=ei+co-ef;const pct=ve?cmvRS/ve*100:0;const cls=pct<=cmvAlvoRef()?'Excelente':pct<=cmvUpRef()?'Aceitável':'Crítico';return {...r,ei,co,ef,ve,cmvRS,pct,cls};}
function cmvRegsFechadas(){return (DB.cmvRegistros||[]).filter(r=>!cmvRegAberta(r)).map(cmvRegCalc);}
function cmvCls(cls){return cls==='Excelente'?'tag-green':cls==='Aceitável'?'tag-amber':'tag-red';}
function cmvClsCor(cls){return cls==='Excelente'?'var(--green)':cls==='Aceitável'?'var(--amber)':'var(--red)';}
/* ===== Controle de CMV: cálculo aberto e comparação de contagens (#151) ===== */
let cmvSel='';   // contagem de CMV aberta no "Cálculo do CMV real" (padrão: a mais recente fechada)
function cmvSelId(filt){return (filt||[]).some(r=>r.id===cmvSel)?cmvSel:((filt||[])[0]||{}).id||'';}
/* estoque inicial + compras − estoque final = consumo; consumo ÷ faturamento = CMV real. Cada parcela com a data da contagem de onde veio. */
function cmvCalcCardHTML(filt){const id=cmvSelId(filt);const r=(filt||[]).find(x=>x.id===id);
  if(!r)return `<div class="card card-pad" id="cmvCalc" data-cmv-calc="falta" style="margin:0 0 16px"><div class="section-head"><div><div class="ttl">Cálculo do CMV real</div><div class="desc">${esc(cmvRealFaltaTxt(cmvRealDetalhe({de:hojeISO(),ate:hojeISO()})))}</div></div></div></div>`;
  const d=cmvRealDetalhe({de:r.data,ate:r.data});const V=podeVerValores();const brl=v=>V?fmtBRL(v):'•••';
  const ln=(sinal,rot,sub,v,attr,forte)=>`<div class="cmv-calc-ln${forte?' forte':''}" ${attr}><span class="s">${sinal}</span><span class="r">${rot}${sub?`<small>${sub}</small>`:''}</span><b>${v}</b></div>`;
  const comprasSub=`lançamentos de CMV ${d.de?'de '+fmtDataBR(d.de)+' a ':'até '}${fmtDataBR(d.ate)}`;
  return `<div class="card card-pad" id="cmvCalc" data-cmv-calc="ok" style="margin:0 0 16px">
    <div class="section-head"><div><div class="ttl">Cálculo do CMV real</div><div class="desc">CMV real de <b>${d.de?fmtDataBR(d.de):'—'}</b> a <b>${fmtDataBR(d.ate)}</b> · ${cmvRealContTxt(d)}</div></div>
      <select class="input" aria-label="Contagem do cálculo" style="max-width:230px" onchange="cmvSel=this.value;viewCMV()">${filt.map(x=>`<option value="${esc(x.id)}" ${x.id===id?'selected':''}>${esc(cmvRealPerTxt(cmvRealDetalhe({de:x.data,ate:x.data})))}/${x.data.slice(2,4)} · ${fmtPct(x.pct)}</option>`).join('')}</select></div>
    <div class="cmv-calc">
      ${ln('','Estoque inicial',d.cIni?'contagem de '+fmtDataBR(d.cIni):'informado na contagem',brl(d.ei),'data-p="ei"')}
      ${ln('+','Compras do período',comprasSub,brl(d.co),'data-p="co"')}
      ${ln('−','Estoque final','contagem de '+fmtDataBR(d.cFim),brl(d.ef),'data-p="ef"')}
      ${Math.abs(d.ajuste)>=0.01?ln(d.ajuste>0?'+':'−','Ajuste entre contagens','o estoque inicial não é o final da contagem anterior',brl(Math.abs(d.ajuste)),'data-p="aj"'):''}
      ${ln('=','Consumo (CMV em R$)','',brl(d.consumo),'data-p="consumo"',true)}
      ${ln('÷','Faturamento do mesmo período','vendas da contagem',brl(d.ve),'data-p="ve"')}
      ${ln('=','CMV real',d.pct!=null?`<span class="tag ${cmvCls(r.cls)}">${r.cls}</span>`:'sem faturamento no período',d.pct!=null?fmtPct(d.pct):'—','data-p="pct"',true)}
    </div>
    <div class="gp-mini" style="margin-top:8px">Só entra contagem fechada (com estoque final). Sem a contagem de fechamento o Flow não calcula o CMV real: nada é estimado.</div></div>`;}
/* Comparar duas contagens físicas item a item (Estoque → Contagem física), com filtros de armazém, setor e categoria */
let cmvCmp={arm:'',ini:'',fim:'',setor:'',cat:'',so:'cmv',todos:false};
const CMV_CMP_N=12;   // itens à vista antes do "Mostrar todos" (maior consumo primeiro)
function cmvCmpContagens(arm){return estContagens().filter(c=>(c.arm||EST_ARM_PRINCIPAL)===arm).slice().sort((a,b)=>((a.data||'')+(a.em||'')).localeCompare((b.data||'')+(b.em||'')));}
/* custo do item no livro numa data (o do último movimento até ela); sem movimento, o custo médio atual */
function cmvCustoNaData(ins,data){let c=0,u='';estMovs().forEach(m=>{if(m.insumoId===ins.id&&m.data<=data&&m.data>=u&&+m.custo>0){u=m.data;c=+m.custo;}});return c>0?c:estCustoAtual(ins);}
function cmvContQtd(c,id){const x=(c.itens||[]).find(i=>i.insumoId===id);if(x)return +x.contado||0;
  const n=(c.naoContados||[]).find(i=>i.insumoId===id);return n&&n.trat==='zerado'?0:null;}   // fora da contagem (mantido) = não contado
function cmvCmpDados(){const arms=estArmazens().filter(a=>setorPermitido(a.id));if(!arms.length)return null;
  if(!arms.some(a=>a.id===cmvCmp.arm))cmvCmp.arm=arms[0].id;const cs=cmvCmpContagens(cmvCmp.arm);
  if(cs.length<2)return {arms,cs,falta:true};
  // padrão: as contagens que abrem e fecham o CMV real mais recente; sem ele, as duas últimas
  if(!cs.some(c=>c.id===cmvCmp.fim)||!cs.some(c=>c.id===cmvCmp.ini)){const r=cmvRegsFechadas().filter(x=>x.data).sort((a,b)=>b.data.localeCompare(a.data))[0];
    const d=r?cmvRealDetalhe({de:r.data,ate:r.data}):null;const ate=x=>cs.filter(c=>c.data<=x).pop();
    let fim=d&&ate(d.cFim),ini=d&&d.cIni&&ate(d.cIni);if(!fim||!ini||ini===fim){fim=cs[cs.length-1];ini=cs[cs.length-2];}
    cmvCmp.fim=fim.id;cmvCmp.ini=ini.id;}
  const cI=cs.find(c=>c.id===cmvCmp.ini),cF=cs.find(c=>c.id===cmvCmp.fim);const inv=cI.data>cF.data;
  const ids=new Set([...(cI.itens||[]),...(cF.itens||[]),...(cI.naoContados||[]),...(cF.naoContados||[])].map(x=>x.insumoId));
  const cats=new Set();const linhas=[];
  ids.forEach(id=>{const ins=DB.insumos[id];if(!ins)return;if(cmvCmp.so==='cmv'&&!ehInsumoCMV(ins))return;
    if(cmvCmp.setor&&!prodNoSetor(ins,cmvCmp.setor))return;const cat=ins.sub||ins.cat||'Sem categoria';cats.add(cat);if(cmvCmp.cat&&cat!==cmvCmp.cat)return;
    const qi=cmvContQtd(cI,id),qf=cmvContQtd(cF,id);
    let qc=0,vc=0,qo=0,vo=0;estMovs().forEach(m=>{if(m.insumoId!==id||(m.arm||EST_ARM_PRINCIPAL)!==cmvCmp.arm||m.data<=cI.data||m.data>cF.data)return;
      if(m.tipo==='entrada'){qc+=+m.q||0;vc+=+m.valor||0;}else if(m.tipo==='transf'||m.tipo==='producao'){qo+=+m.q||0;vo+=(+m.q||0)*(+m.custo||0);}});
    const ci=cmvCustoNaData(ins,cI.data),cf=cmvCustoNaData(ins,cF.data);const ok=qi!=null&&qf!=null;
    linhas.push({ins,nome:ins.nome,cat,uni:uSym(ins.uni),qi,qf,qc:estR(qc,3),qo:estR(qo,3),vi:qi!=null?qi*ci:null,vf:qf!=null?qf*cf:null,vc,vo,ok,
      qCons:ok?estR(qi+qc+qo-qf,3):null,vCons:ok?qi*ci+vc+vo-qf*cf:null});});
  linhas.sort((a,b)=>(b.vCons==null?-1e15:b.vCons)-(a.vCons==null?-1e15:a.vCons)||a.nome.localeCompare(b.nome,'pt'));
  const ok=linhas.filter(l=>l.ok),sem=linhas.length-ok.length;const soma=k=>ok.reduce((s,l)=>s+(l[k]||0),0);
  const T={vi:soma('vi'),vc:soma('vc'),vo:soma('vo'),vf:soma('vf'),vCons:soma('vCons')};
  const fat=(DB.lancamentos||[]).filter(l=>l.data>cI.data&&l.data<=cF.data&&grupoTipo(l.grupo)==='receita').reduce((s,l)=>s+(+l.valor||0),0);
  const completo=!cmvCmp.cat&&!cmvCmp.setor&&cmvCmp.so==='cmv'&&!sem&&!inv;
  return {arms,cs,cI,cF,inv,linhas,sem,T,fat,completo,cats:[...cats].sort((a,b)=>a.localeCompare(b,'pt'))};}
function cmvCmpSet(k,v){cmvCmp[k]=v;if(k!=='todos')cmvCmp.todos=false;if(k==='arm'){cmvCmp.ini=cmvCmp.fim='';}viewCMV();const el=document.getElementById('cmvCmp');if(el&&el.scrollIntoView)el.scrollIntoView({block:'nearest'});}
function cmvCmpCardHTML(){const D=cmvCmpDados();if(!D)return '';const V=podeVerValores();const multi=estMultiArm();const setores=setoresSemPrincipal();
  const rotC=c=>ddmm(c.data)+'/'+c.data.slice(2,4)+(D.cs.filter(x=>x.data===c.data).length>1&&c.em?' '+c.em.slice(11,16):'')+' ('+(c.itens||[]).length+((c.naoContados||[]).length?', parcial':'')+')';
  const sel=(k,rot,ops,cur)=>`<label class="cmv-f"><span>${rot}</span><select class="input" data-f="${k}" onchange="cmvCmpSet('${k}',this.value)">${ops.map(([v,l])=>`<option value="${esc(v)}" ${v===cur?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
  const VC=cmvVis('comparar'),AVX=VC.av&&V,FI=VC.fi;
  const head=`<div class="section-head cmv-tb-head"><div><div class="ttl">Comparar contagens: inicial × final</div><div class="desc">Item a item, da Contagem física (Estoque). Consumo = contado na inicial + compras − contado na final${V?'; em R$, pelo custo do livro na data de cada contagem':''}.</div></div></div>`;
  const visBar=D.falta?'':cmvVisBar('comparar');
  const filtros=`<div class="cmv-filtros">${multi?sel('arm','Armazém',D.arms.map(a=>[a.id,a.nome]),cmvCmp.arm):''}
    ${D.falta?'':sel('ini','Contagem inicial',D.cs.map(c=>[c.id,rotC(c)]),cmvCmp.ini)+sel('fim','Contagem final',D.cs.map(c=>[c.id,rotC(c)]),cmvCmp.fim)}
    ${D.falta||!setores.length?'':sel('setor','Setor',[['','Todos'],...setores.map(a=>[a.id,a.nome])],cmvCmp.setor)}
    ${D.falta?'':sel('cat','Categoria',[['','Todas'],...D.cats.map(c=>[c,c])],cmvCmp.cat)+sel('so','Produtos',[['cmv','Só CMV'],['todos','Todos']],cmvCmp.so)}</div>`;
  if(D.falta)return `<div class="card card-pad" id="cmvCmp" data-cmv-cmp="falta" style="margin:0 0 16px">${head}${filtros}<div style="font-size:13px;color:var(--amber);margin-top:6px">${D.cs.length?'Só há uma contagem física neste armazém: falta a contagem final para comparar.':'Nenhuma contagem física neste armazém: faça a inicial e a final em Estoque → Contagem física.'} <a style="color:var(--navy);font-weight:600;cursor:pointer" onclick="estoqueTab='contar';go('estoque')">Ir para a contagem</a></div></div>`;
  const q=(v,u)=>v==null?'<span class="cmv-nc">não contado</span>':estQ(v,u);
  const temO=D.linhas.some(x=>x.qo);
  const vis=cmvCmp.todos?D.linhas:D.linhas.slice(0,CMV_CMP_N);
  /* AV % (opcional): cada item em % do total da coluna, em reais, numa coluna estreita logo depois da coluna */
  const sh=(v,t)=>v!=null&&t?fmtPct(v/t*100):'<span style="color:var(--soft)">—</span>';
  const avC=(v,t,l)=>AVX?`<td class="num cmv-dem-x" data-x="av" data-l="${l} · AV %">${sh(v,t)}</td>`:'';
  const avH=()=>AVX?'<th class="num cmv-dem-x" data-x="av">AV %</th>':'';
  const cel=(qtxt,v,forte)=>`${forte?'<b>':''}${qtxt}${forte?'</b>':''}${V&&v!=null?`<div class="gp-mini" data-v="${(+v).toFixed(2)}">${fmtBRL(v)}</div>`:''}`;
  /* Final × inicial (opcional): quanto o estoque do item mudou, em reais (ou na unidade, sem acesso a valores), com o % embaixo */
  const varia=l=>{if(l.qi==null||l.qf==null)return '<span style="color:var(--soft)">—</span>';
    const p=l.qi?`<div class="gp-mini">${cmvSinal((l.qf-l.qi)/Math.abs(l.qi)*100,x=>fmtPct(x))}</div>`:'';
    return `<b>${V&&l.vi!=null&&l.vf!=null?cmvVarHTML(l.vf-l.vi,fmtBRL,null):cmvVarHTML(estR(l.qf-l.qi,3),x=>estQ(x,l.uni),null)}</b>${p}`;};
  const rows=vis.map(l=>`<tr data-item="${esc(l.ins.id)}"><td><b>${esc(l.nome)}</b><div class="gp-mini">${esc(l.cat)}</div></td>
    <td class="num" data-l="Inicial" data-c="ini">${l.qi==null?q(null):cel(q(l.qi,l.uni),l.vi)}</td>${avC(l.vi,D.T.vi,'Inicial')}
    <td class="num" data-l="Compras">${l.qc?cel(estQ(l.qc,l.uni),l.vc||null):'—'}</td>${avC(l.vc||null,D.T.vc,'Compras')}
    ${temO?`<td class="num" data-l="Transf./produção">${l.qo?(l.qo>0?'+':'')+estQ(l.qo,l.uni):'—'}</td>`:''}
    <td class="num" data-l="Final" data-c="fim">${l.qf==null?q(null):cel(q(l.qf,l.uni),l.vf)}</td>${avC(l.vf,D.T.vf,'Final')}
    <td class="num" data-l="Consumo">${l.ok?cel(estQ(l.qCons,l.uni),l.vCons,true):'<b>—</b>'}</td>${avC(l.ok?l.vCons:null,D.T.vCons,'Consumo')}
    ${FI?`<td class="num cmv-cmp-var" data-l="Final × inicial" data-c="var">${varia(l)}</td>`:''}</tr>`).join('');
  const pct=D.completo&&D.fat>0?D.T.vCons/D.fat*100:null;
  const resumo=V?`<div class="cmv-cmp-tot" data-cmv-cmp-tot>
      <span>Inicial <b data-t="vi">${fmtBRL(D.T.vi)}</b></span><span>+ Compras <b data-t="vc">${fmtBRL(D.T.vc)}</b></span>${Math.abs(D.T.vo)>=0.01?`<span>${D.T.vo>=0?'+':'−'} Transf./produção <b data-t="vo">${fmtBRL(Math.abs(D.T.vo))}</b></span>`:''}<span>− Final <b data-t="vf">${fmtBRL(D.T.vf)}</b></span><span>= Consumo <b data-t="vCons">${fmtBRL(D.T.vCons)}</b></span>
      <span>Faturamento ${ddmm(diasSoma(D.cI.data,1))} a ${ddmm(D.cF.data)} <b data-t="fat">${fmtBRL(D.fat)}</b></span><span>Consumo ÷ faturamento <b data-t="pct">${pct!=null?fmtPct(pct):'—'}</b></span></div>
    ${pct==null?`<div class="gp-mini" data-cmv-cmp-sem>${D.inv?'A contagem inicial é depois da final: troque as datas.':!D.completo?'O percentual só sai com todos os produtos CMV contados nas duas contagens e sem filtro de categoria ou setor'+(D.sem?` (${D.sem} item(ns) não contado(s) em uma delas ficam fora da soma)`:'')+'.':'Sem faturamento lançado entre as duas contagens.'}</div>`:''}`:'';
  return `<div class="card card-pad" id="cmvCmp" data-cmv-cmp="ok" style="margin:0 0 16px">${head}${filtros}${visBar}${resumo}
    ${D.linhas.length?`<div class="scroll-x" style="margin-top:10px"><table class="tc cmv-cmp-tb" data-mostra="${['valor',...(AVX?['av']:[]),...(FI?['fi']:[])].join(',')}"><thead><tr><th>Produto</th><th class="num">Inicial · ${ddmm(D.cI.data)}</th>${avH()}<th class="num">Compras</th>${avH()}${temO?'<th class="num">Transf./produção</th>':''}<th class="num">Final · ${ddmm(D.cF.data)}</th>${avH()}<th class="num">Consumo</th>${avH()}${FI?'<th class="num">Final × inicial</th>':''}</tr></thead><tbody>${rows}</tbody></table></div>${D.linhas.length>CMV_CMP_N?`<button class="btn btn-ghost btn-sm" data-cmv-cmp-todos style="margin-top:8px" onclick="cmvCmpSet('todos',${cmvCmp.todos?'false':'true'})">${cmvCmp.todos?'Mostrar só os '+CMV_CMP_N+' de maior consumo':'Mostrar todos os '+D.linhas.length+' itens'}</button>`:''}`
      :'<div style="font-size:13px;color:var(--soft);padding:10px 0">Nenhum produto com esses filtros.</div>'}</div>`;}

/* ===================== CONTROLE DE DESPERDÍCIOS ===================== */
const DESP_MOTIVOS=['Validade / vencimento','Deterioração','Queima / cozimento','Quebra / acidente','Sobra de produção','Erro de preparo','Devolução de cliente','Outros'];
let despYM=null, draftDesp=[], despSel=null;
function despCurYM(){return despYM||ymOf(hojeISO());}
function fichaDom(f){let g=0,ml=0,un=0;(f.comps||[]).forEach(([id,q])=>{const ins=DB.insumos[id];if(!ins)return;const b=BASE[ins.uni];if(b==='g')g+=q||0;else if(b==='ml')ml+=q||0;else un+=(q||0);});return (ml>g&&ml>=un)?'ml':(un>g&&un>ml)?'un':'g';}
function despUnitItem(tipo,id){
  if(tipo==='ficha'){const f=DB.fichas[id];if(!f)return {sym:'gr',custo:0};
    const dom=fichaDom(f);
    if(dom==='un')return {sym:'un',custo:custoProduto(f)};                 // ficha contada por unidade
    return {sym:dom==='ml'?'ml':'gr',custo:custoPorKgFicha(f)/1000};       // por grama / mililitro
  }
  const i=DB.insumos[id];if(!i)return {sym:'—',custo:0};return {sym:uSym(i.uni),custo:custoInsumoBase(i)*(TO_BASE[i.uni]||1)};}
function despItensFlat(){const arr=[];
  Object.values(DB.insumos||{}).forEach(i=>arr.push({tipo:'insumo',id:i.id,nome:i.nome+(i.tipo==='preparado'?' (preparado)':''),grupo:i.tipo==='preparado'?'Preparado':'Insumo'}));
  Object.values(DB.fichas||{}).forEach(f=>arr.push({tipo:'ficha',id:f.id,nome:f.nome,grupo:'Ficha'}));
  return arr.sort((a,b)=>a.nome.localeCompare(b.nome));}
function despNome(tipo,id){if(tipo==='ficha')return (DB.fichas[id]||{}).nome||'—';const i=DB.insumos[id]||{};return (i.nome||'—')+(i.tipo==='preparado'?' (preparado)':'');}
function despSearch(){const q=lmNorm($('#desp_search').value);const box=$('#desp_results');if(!box)return;
  if(!q){box.innerHTML='';return;}
  const ms=despItensFlat().filter(it=>lmNorm(it.nome).includes(q)).slice(0,8);
  box.innerHTML=ms.length?`<div class="ins-results" style="position:absolute;left:0;right:0;top:100%;z-index:30;margin-top:4px">${ms.map(it=>`<div onclick="despPick('${it.tipo}','${it.id}')">${esc(it.nome)} <span style="float:right;color:var(--soft)">${esc(it.grupo)}</span></div>`).join('')}</div>`:`<div class="ins-results" style="position:absolute;left:0;right:0;top:100%;z-index:30;margin-top:4px"><div style="color:var(--soft)">Nada encontrado.</div></div>`;}
function despPick(tipo,id){despSel={tipo,id,nome:despNome(tipo,id)};const s=$('#desp_search');if(s)s.value=despSel.nome;const r=$('#desp_results');if(r)r.innerHTML='';despRefresh();const q=$('#desp_qtd');if(q)q.focus();}
function despRefresh(){const u=despSel?despUnitItem(despSel.tipo,despSel.id):{sym:'—',custo:0};const qty=parseFloat($('#desp_qtd')?.value)||0;
  const us=$('#desp_uni');if(us)us.textContent=u.sym;const cu=$('#desp_cu');if(cu)cu.textContent=fmtBRLp(u.custo);const ct=$('#desp_ct');if(ct)ct.textContent=fmtBRL(u.custo*qty);}
function despAddItem(){if(!despSel)return toast('Busque e selecione o produto/insumo');
  const qtd=parseFloat($('#desp_qtd').value)||0;if(qtd<=0)return toast('Informe a quantidade');
  const u=despUnitItem(despSel.tipo,despSel.id);
  draftDesp.push({tipo:despSel.tipo,refId:despSel.id,nome:despSel.nome,qtd,unidade:u.sym,custoUnit:u.custo,custoTotal:u.custo*qtd,motivo:$('#desp_motivo').value||'',acao:($('#desp_acao').value||'').trim()});
  despSel=null;$('#desp_search').value='';$('#desp_qtd').value='';$('#desp_acao').value='';despRefresh();renderDespDraft();$('#desp_search').focus();}
function despDelDraft(i){draftDesp.splice(i,1);renderDespDraft();}
function renderDespDraft(){const el=$('#desp_draft');if(!el)return;
  const tot=draftDesp.reduce((s,d)=>s+(d.custoTotal||0),0);
  el.innerHTML=draftDesp.length?`<div style="border:1px solid var(--line);border-radius:12px;overflow:hidden;margin-top:4px">
    ${draftDesp.map((d,i)=>`<div style="display:flex;align-items:center;gap:10px;padding:9px 12px;border-bottom:1px solid var(--line);font-size:13px">
      <b style="flex:1">${esc(d.nome)}</b><span style="color:var(--soft)">${nNum(d.qtd)} ${esc(d.unidade)}</span>
      <span style="color:var(--muted)">${esc(d.motivo||'')}</span><b style="color:var(--red);min-width:80px;text-align:right">${fmtBRL(d.custoTotal)}</b>
      <button class="mini-del" onclick="despDelDraft(${i})">${icoX}</button></div>`).join('')}
    <div style="display:flex;justify-content:space-between;padding:10px 12px;background:var(--bg);font-weight:700"><span>Total do lançamento (${draftDesp.length} ${draftDesp.length===1?'item':'itens'})</span><span style="color:var(--red)">${fmtBRL(tot)}</span></div></div>
    <button class="btn btn-primary" style="margin-top:12px" onclick="registrarDesperdicio()">${icoPlus} Registrar lançamento</button>`
    :`<div style="font-size:12.5px;color:var(--soft);padding:4px 0">Adicione os itens do dia e clique em Registrar lançamento.</div>`;
}
function registrarDesperdicio(){if(!draftDesp.length)return toast('Adicione ao menos um item');
  const data=$('#desp_data').value||hojeISO();const resp=($('#desp_resp').value||'').trim();
  DB.desperdicios=DB.desperdicios||[];
  draftDesp.forEach(it=>{const d={id:uid(),data,tipo:it.tipo,refId:it.refId,nome:it.nome,qtd:it.qtd,unidade:it.unidade,custoUnit:it.custoUnit,custoTotal:it.custoTotal,motivo:it.motivo,responsavel:resp,acao:it.acao};DB.desperdicios.push(d);estPerdaDeDesp(d);});
  if(ymOf(data)!==despCurYM())despYM=ymOf(data);
  draftDesp=[];despSel=null;save();viewDesperdicio();toast('Lançamento registrado');}
function delDesperdicio(id){estReverter('desp',id,true);DB.desperdicios=(DB.desperdicios||[]).filter(d=>d.id!==id);save();viewDesperdicio();}
function despMotivosModal(){
  modal(`<div class="modal-head"><h3>Motivos de perda</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="display:flex;gap:8px;margin-bottom:14px"><input class="input" id="dm_novo" placeholder="Novo motivo (ex.: Falha de equipamento)" onkeydown="if(event.key==='Enter')despAddMotivo()"><button class="btn btn-primary btn-sm" style="flex:0 0 auto" onclick="despAddMotivo()">${icoPlus} Adicionar</button></div>
    <div id="dm_list" style="display:flex;flex-wrap:wrap;gap:6px">${despMotivosRows()}</div>
  </div>
  <div class="modal-foot"><button class="btn btn-primary" onclick="closeModal();viewDesperdicio()">Concluir</button></div>`);
  setTimeout(()=>{const el=$('#dm_novo');if(el)el.focus();},60);}
function despMotivosRows(){return (DB.despMotivos||[]).map((m,i)=>`<span class="cat-chip">${esc(m)}<button onclick="despDelMotivo(${i})">${icoX}</button></span>`).join('')||'<span style="color:var(--soft);font-size:12px">Nenhum motivo cadastrado.</span>';}
function despAddMotivo(){const v=($('#dm_novo').value||'').trim();if(!v)return;DB.despMotivos=DB.despMotivos||[];if(DB.despMotivos.includes(v))return toast('Esse motivo já existe');DB.despMotivos.push(v);save();$('#dm_novo').value='';$('#dm_list').innerHTML=despMotivosRows();}
function despDelMotivo(i){DB.despMotivos.splice(i,1);save();$('#dm_list').innerHTML=despMotivosRows();}
function viewDesperdicio(){
  $('#topActions').innerHTML=`<button class="btn btn-ghost" onclick="imprimirDesperdicio()">🖨️ Imprimir planilha</button>`;
  const ym=despCurYM();
  const regs=(DB.desperdicios||[]).filter(d=>ymOf(d.data)===ym).slice().sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  const total=regs.reduce((s,d)=>s+(d.custoTotal||0),0);
  const dias=new Set(regs.map(d=>d.data)).size;
  const porMotivo={};regs.forEach(d=>porMotivo[d.motivo||'—']=(porMotivo[d.motivo||'—']||0)+(d.custoTotal||0));
  const topMotivo=Object.entries(porMotivo).sort((a,b)=>b[1]-a[1])[0];
  const motivos=(DB.despMotivos&&DB.despMotivos.length)?DB.despMotivos:DESP_MOTIVOS;
  // agrupa por dia
  const byDate={};regs.forEach(d=>{(byDate[d.data]=byDate[d.data]||[]).push(d);});
  const datas=Object.keys(byDate).sort((a,b)=>b.localeCompare(a));
  $('#view').innerHTML=`
  <div class="kpi-grid" style="margin-bottom:18px">
    <div class="kpi"><div class="ic ic-red">${icoTrash}</div><div class="k-lbl">Desperdício no mês</div><div class="k-val" style="color:var(--red)">${fmtBRL(total)}</div><div class="k-sub" style="color:var(--soft)">${regs.length} item(ns)</div></div>
    <div class="kpi"><div class="k-lbl">Dias com perda</div><div class="k-val">${dias}</div><div class="k-sub" style="color:var(--soft)">no mês</div></div>
    <div class="kpi"><div class="k-lbl">Maior causa</div><div class="k-val" style="font-size:18px">${topMotivo?esc(topMotivo[0]):'—'}</div><div class="k-sub" style="color:var(--soft)">${topMotivo?fmtBRL(topMotivo[1]):''}</div></div>
    <div class="kpi"><div class="k-lbl">Período</div><div class="k-val" style="font-size:18px;text-transform:capitalize">${ymLabel(ym)}</div><div class="k-sub"><input type="month" class="input" style="height:30px;padding:2px 8px;font-size:12px" value="${ym}" onchange="despYM=this.value;viewDesperdicio()"></div></div>
  </div>
  <div class="card card-pad no-print" style="margin-bottom:18px">
    <div class="section-head"><div><div class="ttl">Registrar desperdício do dia</div><div class="desc">Adicione vários itens no mesmo lançamento, custo e unidade vêm automáticos da sua base</div></div></div>
    <div class="grid-2" style="margin-bottom:12px">
      <div class="field" style="margin:0"><label>Data do lançamento</label><input type="date" class="input" id="desp_data" value="${hojeISO()}"></div>
      <div class="field" style="margin:0"><label>Responsável</label><input class="input" id="desp_resp" placeholder="Nome de quem registrou"></div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;border:1px solid var(--line);border-radius:12px;padding:12px">
      <div class="field" style="margin:0;flex:2 1 200px;position:relative"><label>Buscar produto / insumo</label><input class="input" id="desp_search" placeholder="Digite para buscar..." autocomplete="off" oninput="despSearch()"><div id="desp_results"></div></div>
      <div class="field" style="margin:0;flex:0 0 90px"><label>Quantidade</label><input class="input" id="desp_qtd" type="number" step="0.001" placeholder="0" oninput="despRefresh()"></div>
      <div class="field" style="margin:0;flex:0 0 72px"><label>Unidade</label><div class="input" style="display:flex;align-items:center;color:var(--muted)" id="desp_uni">—</div></div>
      <div class="field" style="margin:0;flex:0 0 100px"><label>Custo unit.</label><div class="input" style="display:flex;align-items:center;color:var(--muted)" id="desp_cu">R$ 0,00</div></div>
      <div class="field" style="margin:0;flex:0 0 100px"><label>Custo total</label><div class="input" style="display:flex;align-items:center;font-weight:700" id="desp_ct">R$ 0,00</div></div>
      <div class="field" style="margin:0;flex:1 1 150px"><label>Motivo da perda <a onclick="despMotivosModal()" style="color:var(--gold);cursor:pointer;font-weight:600">· editar</a></label><select class="input" id="desp_motivo">${motivos.map(m=>`<option>${esc(m)}</option>`).join('')}</select></div>
      <div class="field" style="margin:0;flex:1 1 150px"><label>Ação corretiva</label><input class="input" id="desp_acao" placeholder="O que fazer p/ evitar"></div>
      <button class="btn btn-ghost btn-sm" style="height:40px;color:var(--navy);border-color:var(--navy)" onclick="despAddItem()">${icoPlus} Adicionar item</button>
    </div>
    <div id="desp_draft"></div>
  </div>
  <div class="card card-pad">
    <div class="section-head"><div><div class="ttl">Lançamentos do mês</div><div class="desc">Agrupados por dia</div></div><div style="font-size:14px">Total: <b style="color:var(--red)">${fmtBRL(total)}</b></div></div>${(DB.desperdicios||[]).length>8?buscaLista('Buscar produto, motivo ou responsável','#despTb','','margin-bottom:10px'):''}
    <div class="scroll-x"><table class="tc"><thead><tr><th>Data</th><th>Produto / Insumo</th><th class="num">Qtd</th><th class="num">Custo unit.</th><th class="num">Custo total</th><th>Motivo</th><th>Responsável</th><th>Ação corretiva</th><th></th></tr></thead>
    <tbody id="despTb">${datas.length?datas.map(dt=>{const its=byDate[dt];const sub=its.reduce((s,d)=>s+(d.custoTotal||0),0);
      return `<tr style="background:var(--bg)"><td style="font-weight:700">${fmtDataBR(dt)}</td><td colspan="3" style="color:var(--soft);font-size:12px">${its.length} item(ns)</td><td class="num" style="font-weight:700;color:var(--red)">${fmtBRL(sub)}</td><td colspan="4"></td></tr>`
      +its.map(d=>`<tr><td></td><td>${esc(d.nome||'—')}</td><td class="num">${nNum(d.qtd!=null?d.qtd:d.peso)} ${esc(d.unidade||'kg')}</td><td class="num">${fmtBRLp(d.custoUnit||0)}</td><td class="num" style="color:var(--red)">${fmtBRL(d.custoTotal||0)}</td><td>${esc(d.motivo||'—')}</td><td>${esc(d.responsavel||'—')}</td><td>${esc(d.acao||'—')}</td><td class="num"><button class="mini-del" onclick="delDesperdicio('${d.id}')">${icoX}</button></td></tr>`).join('');
    }).join(''):`<tr><td colspan="9" style="color:var(--soft);text-align:center;padding:14px">Nenhum desperdício registrado neste mês.</td></tr>`}</tbody></table></div>
  </div>`;
  renderDespDraft();
}
function imprimirDesperdicio(){
  const rest=(DB.conta&&DB.conta.restaurante)||'Restaurante';
  const motivos=(DB.despMotivos&&DB.despMotivos.length)?DB.despMotivos:DESP_MOTIVOS;
  let rows='';for(let i=0;i<21;i++)rows+=`<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<div class="dp dp-form">
    <div class="dp-bar"><div><div class="dp-t">Controle de Desperdícios</div></div>
      <div class="dp-rest">${esc(rest)}</div></div>
    <div class="dp-gold"></div>
    <div class="dp-meta"><span><b>Mês / Ano:</b> ______ / ________</span><span><b>Setor:</b> _____________</span><span><b>Responsável do turno:</b> ___________________</span></div>
    <div class="dp-note">Anote cada item descartado: pese (ou conte), informe o motivo e a ação tomada para evitar a repetição. Depois registre no app em <b>Desperdícios</b>.</div>
    <table class="dp-tb"><thead><tr><th style="width:70px">Data</th><th>Produto / Insumo</th><th style="width:80px">Qtd</th><th style="width:150px">Motivo da Perda</th><th style="width:120px">Responsável</th><th>Ação Corretiva</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="dp-legend"><b>Motivos:</b> ${motivos.map(esc).join(' · ')}</div>
  </div>`;
  pa.innerHTML=pgWrap(pa.innerHTML,'dp');document.body.classList.add('print-desp');
  const fim=()=>{document.body.classList.remove('print-desp');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,1500);
}
/* ===== Controle de CMV (#221): mesmo padrão da Lista de Compras. Subabas (Contagens · Cálculo · Comparar · Mês a mês) →
   indicadores presos no topo (kpiSecHTML + kpi-fixa; a Evolução e a Classificação entram como indicadores) → filtro de
   período das contagens (chips de atalho + datas) → tabela. Os números saem do mesmo cálculo de antes (cmvRegCalc); o
   período só escolhe quais contagens entram, como fazia o filtro por ano. Classificação é recorte: clicar filtra as Contagens. */
let cmvAba='contagens';
let cmvPer={k:'tudo',de:'',ate:''};
let cmvClsF='';
const CMV_EVO_N=12;   // contagens no gráfico de evolução (as mais recentes do período)
function cmvMesesAtras(iso,n){const p=iso.split('-').map(Number);let y=p[0],m=p[1]-n;while(m<1){m+=12;y--;}
  const dm=new Date(Date.UTC(y,m,0)).getUTCDate();return `${y}-${String(m).padStart(2,'0')}-${String(Math.min(p[2],dm)).padStart(2,'0')}`;}
function cmvPerRange(p){p=p||cmvPer;const h=hojeISO(),y=+h.slice(0,4);
  if(p.k==='3m'||p.k==='6m'||p.k==='12m')return {de:cmvMesesAtras(h,parseInt(p.k,10)),ate:h};
  if(p.k==='ano')return {de:y+'-01-01',ate:y+'-12-31'};
  if(p.k==='anoAnt')return {de:(y-1)+'-01-01',ate:(y-1)+'-12-31'};
  if(p.k==='custom'){let de=p.de||'',ate=p.ate||'';if(de&&ate&&de>ate)[de,ate]=[ate,de];return {de,ate};}
  return {de:'',ate:''};}
function cmvNoPer(r,R){const d=r.data||'';return (!R.de||d>=R.de)&&(!R.ate||d<=R.ate);}
const CMV_PER_NOMES={tudo:'Todas as contagens','3m':'Últimos 3 meses','6m':'Últimos 6 meses','12m':'Últimos 12 meses',ano:'Este ano',anoAnt:'Ano passado',custom:'Datas escolhidas'};
function cmvPerTxt(R){R=R||cmvPerRange();if(!R.de&&!R.ate)return 'todas as datas';
  if(R.de&&R.ate)return `${fmtDataBR(R.de)} a ${fmtDataBR(R.ate)}`;return R.de?`desde ${fmtDataBR(R.de)}`:`até ${fmtDataBR(R.ate)}`;}
function cmvPerSet(k){cmvPer.k=k;if(k==='custom'&&!cmvPer.de&&!cmvPer.ate){const R=cmvPerRange({k:'6m'});cmvPer.de=R.de;cmvPer.ate=R.ate;}viewCMV();}
function cmvPerData(campo,v){cmvPer[campo]=v||'';cmvPer.k='custom';viewCMV();}
function cmvAbaSet(k){cmvAba=k;viewCMV();const rol=innerWidth<=900?document.scrollingElement:document.querySelector('.content');if(rol)rol.scrollTop=0;}
function cmvClsSet(c){cmvClsF=cmvClsF===c?'':c;cmvAba='contagens';viewCMV();}
/* Como mostrar as tabelas do Controle de CMV (#221, 4ª rodada), no padrão dos demonstrativos (DRE/DFC) de análise financeira.
   Tabelas temporais (Mês a mês e Contagens):
   - orientação (visoesHTML): períodos em colunas (padrão; o mais recente à esquerda, logo depois das contas) ou períodos em linhas;
   - o que mostrar (chips, várias ao mesmo tempo): Valor (sempre), AH % (variação sobre o período anterior, intercalada logo depois
     de cada período; o CMV varia em p.p.; o período mais antigo fica sem AH) e AV % (% das vendas do mesmo período; vendas = 100%).
   Comparar (item a item): Valor (sempre), AV % (cada item em % do total da coluna) e Final × inicial.
   A escolha fica no aparelho, por tabela. Os valores de base são os mesmos de sempre: muda só a forma de mostrar. */
let CMV_VIS=(function(){try{return JSON.parse(localStorage.getItem('flow_cmv_vis2')||'{}')||{};}catch(e){return {};}})();
function cmvVis(t){const v=CMV_VIS[t]||{};return t==='comparar'?{av:!!v.av,fi:!!v.fi}:{o:v.o==='lin'?'lin':'col',ah:v.ah!==false,av:!!v.av};}
function cmvVisSet(t,k,val){CMV_VIS[t]=Object.assign(cmvVis(t),{[k]:val});try{localStorage.setItem('flow_cmv_vis2',JSON.stringify(CMV_VIS));}catch(e){}viewCMV();}
function cmvVisBar(t){const v=cmvVis(t);
  const chip=(k,l,dica)=>`<button type="button" class="${v[k]?'on':''}" aria-pressed="${!!v[k]}" data-mostra="${k}" title="${dica}" onclick="cmvVisSet('${t}','${k}',${!v[k]})">${v[k]?UX_SVG(UX_P.check):''}${l}</button>`;
  const chips=`<div class="cmv-mostra" role="group" aria-label="O que mostrar"><span class="cmv-mostra-rot">Mostrar</span><button type="button" class="on" aria-pressed="true" data-mostra="valor" disabled title="O valor aparece sempre">${UX_SVG(UX_P.check)}Valor</button>${t==='comparar'
      ?chip('av','AV %','Cada item em % do total da coluna (em reais)')+chip('fi','Final × inicial','Quanto o estoque de cada item mudou da contagem inicial para a final')
      :chip('ah','AH %','Análise horizontal: variação sobre o período anterior')+chip('av','AV %','Análise vertical: % das vendas do mesmo período')}</div>`;
  return `<div class="cmv-vis-bar no-print" data-cmv-vis="${t}">${t==='comparar'?'':visoesHTML([['col','Períodos em colunas','colunas'],['lin','Períodos em linhas','list']],v.o,k=>`cmvVisSet('${t}','o','${k}')`)}${chips}</div>`;}
function cmvSinal(v,fmt){return v>0.0049?'+'+fmt(v):v<-0.0049?'−'+fmt(-v):fmt(0);}
function cmvVarHTML(v,fmt,ruimSobe){if(v==null||!isFinite(v))return '<span style="color:var(--soft)">—</span>';const c=ruimSobe==null||Math.abs(v)<0.005?'':(v>0)===!!ruimSobe?'cmv-sobe':'cmv-desce';return `<span class="${c}">${cmvSinal(v,fmt)}</span>`;}
const CMV_CONTAS=[['ei','Estoque inicial'],['co','Compras'],['ef','Estoque final'],['cons','Consumo'],['ve','Vendas'],['pct','CMV %']];
let CMV_DEM={};   // colunas da última tabela desenhada, por tabela (o mini-gráfico lê daqui)
function cmvDemHTML(t,cols,o){o=o||{};const v=cmvVis(t);const D='<span style="color:var(--soft)">—</span>';
  CMV_DEM[t]=cols;
  const fech=cols.filter(c=>!c.aberta);const ant=c=>{const i=fech.indexOf(c);return i>0?fech[i-1]:null;};   // cols: do mais antigo para o mais recente
  const pp=x=>fmtN(x,1)+' p.p.';
  const total=fech.length>1?(function(){const sm=k=>fech.reduce((a,c)=>a+(+c[k]||0),0);const ve=sm('ve'),cons=sm('cons'),pct=ve?cons/ve*100:0;
    return {id:'_tot',total:true,co:sm('co'),ve,cons,pct,cls:pct<=cmvAlvoRef()?'Excelente':pct<=cmvUpRef()?'Aceitável':'Crítico'};})():null;
  const valor=(c,k)=>{
    if(c.total&&(k==='ei'||k==='ef'))return '<span style="color:var(--soft)" title="Estoque não se soma entre períodos">—</span>';
    if(c.aberta){if(k==='pct')return '<span class="tag tag-amber">em andamento</span>';return k==='ef'?'<span style="color:var(--soft)">falta contar</span>':k==='cons'?D:fmtBRL(+c[k]||0);}
    if(k==='pct')return `<span class="tag ${cmvCls(c.cls)}">${fmtPct(c.pct)}</span>`;return fmtBRL(+c[k]||0);};
  const ah=(c,k)=>{if(c.total||c.aberta)return D;const p=ant(c);if(!p)return '<span style="color:var(--soft)" title="Período mais antigo: é a base da comparação">—</span>';
    if(k==='pct')return cmvVarHTML(c.pct-p.pct,pp,true);
    const val=+c[k]||0,pv=+p[k]||0;return cmvVarHTML(pv?(val-pv)/Math.abs(pv)*100:null,x=>fmtPct(x),k==='ei'||k==='ef'?null:k!=='ve');};   /* estoque sem cor; vendas caindo e custos subindo em vermelho */
  const av=(c,k)=>{if(k==='pct'||c.aberta)return D;return c.ve?fmtPct((+c[k]||0)/c.ve*100):D;};
  const mini=(k,l)=>`<button type="button" class="cmv-graf-b no-print" data-graf="${k}" aria-label="Evolução de ${l}" title="Ver a evolução de ${l}" onclick="event.stopPropagation();cmvContaGraf('${t}','${k}')">${UX_SVG(UX_P.trend)}</button>`;
  const extras=[...(v.ah?[['ah','AH %',ah]]:[]),...(v.av?[['av','AV %',av]]:[])];
  const recentes=cols.slice().reverse();const todas=total?[...recentes,total]:recentes;
  const rotP=c=>c.total?`<span class="cmv-dem-p">Total</span><div class="gp-mini">${fech.length} ${o.nome||'períodos'}</div>`:`<span class="cmv-dem-p">${c.rot}</span>${c.sub?`<div class="gp-mini">${c.sub}</div>`:''}`;
  if(v.o==='lin'){
    const cab=`<tr><th class="cmv-dem-conta">${o.rotPer||'Período'}</th>${CMV_CONTAS.map(([k,l])=>`<th class="num" data-conta-col="${k}"><span class="cmv-dem-cc">${l}${mini(k,l)}</span></th>${extras.filter(([x])=>!(x==='av'&&k==='pct')).map(([x,lx])=>`<th class="num cmv-dem-x" data-x="${x}">${lx}</th>`).join('')}`).join('')}${o.acoes?'<th class="no-print"></th>':''}</tr>`;
    const lin=c=>`<tr data-lin="${esc(c.id)}"${c.total?' class="cmv-dem-tot"':''}><th scope="row" class="cmv-dem-conta${c.sel?' cmv-dem-sel':''}"${c.js?` style="cursor:pointer" title="Ver o cálculo desta contagem" onclick="${c.js}"`:''}>${rotP(c)}</th>${CMV_CONTAS.map(([k])=>`<td class="num" data-c="${k}" data-col="${esc(c.id)}">${valor(c,k)}</td>${extras.filter(([x])=>!(x==='av'&&k==='pct')).map(([x,,f])=>`<td class="num cmv-dem-x" data-x="${x}" data-c="${k}" data-col="${esc(c.id)}">${f(c,k)}</td>`).join('')}`).join('')}${o.acoes?`<td class="no-print">${c.acoes||''}</td>`:''}</tr>`;
    return `<div class="scroll-x cmv-dem-rola"><table class="cmv-dem cmv-dem-lin${o.cls?' '+o.cls:''}" data-ord="nao" data-o="lin" data-mostra="${['valor',...extras.map(e=>e[0])].join(',')}"><thead>${cab}</thead><tbody>${todas.map(lin).join('')}</tbody></table></div>`;}
  const th=c=>`<th class="num${c.total?' cmv-dem-tot':''}${c.sel?' cmv-dem-sel':''}" data-col="${esc(c.id)}"${c.js?` style="cursor:pointer" title="Ver o cálculo desta contagem" onclick="if(!event.target.closest('button')){${c.js}}"`:''}>${rotP(c)}${c.acoes||''}</th>${c.total?'':extras.map(([x,lx])=>`<th class="num cmv-dem-x" data-x="${x}">${lx}</th>`).join('')}`;
  return `<div class="scroll-x cmv-dem-rola"><table class="cmv-dem${o.cls?' '+o.cls:''}" data-ord="nao" data-o="col" data-mostra="${['valor',...extras.map(e=>e[0])].join(',')}"><thead><tr><th class="cmv-dem-conta">Conta</th>${todas.map(th).join('')}</tr></thead>
    <tbody>${CMV_CONTAS.map(([k,l])=>`<tr data-conta="${k}"${k==='cons'||k==='pct'?' class="forte"':''}><th scope="row" class="cmv-dem-conta"><span class="cmv-dem-cc">${l}${mini(k,l)}</span></th>${todas.map(c=>`<td class="num${c.total?' cmv-dem-tot':''}" data-c="${k}" data-col="${esc(c.id)}">${valor(c,k)}</td>${c.total?'':extras.map(([x,,f])=>`<td class="num cmv-dem-x" data-x="${x}" data-c="${k}" data-col="${esc(c.id)}">${f(c,k)}</td>`).join('')}`).join('')}</tr>`).join('')}</tbody></table></div>`;}
/* mini-gráfico de uma conta: a evolução nos períodos filtrados (do mais antigo para o mais recente), com a meta no CMV */
function cmvContaGraf(t,k){const cols=(CMV_DEM[t]||[]).filter(c=>!c.aberta);const nome=(CMV_CONTAS.find(x=>x[0]===k)||[])[1]||'';const P=k==='pct';
  const vals=cols.map(c=>P?+c.pct||0:+c[k]||0);const alvo=cmvAlvoRef();const max=Math.max(P?alvo+10:0,...vals.map(Math.abs),0.01);
  const fmt=x=>P?fmtPct(x):fmtBRL(x);
  const barras=cols.map((c,i)=>`<div class="cmv-gm-c" data-col="${esc(c.id)}" title="${esc(String(c.rot).replace(/<[^>]+>/g,''))}: ${fmt(vals[i])}"><div class="cmv-gm-v">${P?fmtN(vals[i],1)+'%':fmtN(vals[i]/1000,vals[i]>=10000?0:1)+' mil'}</div><div class="cmv-gm-bw"><i style="height:${Math.max(2,Math.abs(vals[i])/max*100).toFixed(1)}%;background:${P?cmvClsCor(c.cls):'var(--navy)'}"></i></div><div class="cmv-gm-l">${c.rotCurto||c.rot}</div></div>`).join('');
  const ult=vals[vals.length-1],pri=vals[0];
  modal(`<div class="modal-head"><h3>Evolução: ${esc(nome)}</h3><button class="x" aria-label="Fechar" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body cmv-gm" data-cmv-graf="${k}">
    ${cols.length?`<div class="cmv-gm-res">${cols.length} ${cols.length===1?'período':'períodos'} · último <b>${fmt(ult)}</b>${cols.length>1?` · ${P?'variação '+cmvVarHTML(ult-pri,x=>fmtN(x,1)+' p.p.',true):'variação '+cmvVarHTML(pri?(ult-pri)/Math.abs(pri)*100:null,x=>fmtPct(x),k==='ei'||k==='ef'?null:k!=='ve')} desde o primeiro`:''}</div>
    <div class="cmv-gm-g">${barras}${P?`<s class="cmv-gm-meta" style="top:${(18+180*(1-alvo/max)).toFixed(1)}px" title="CMV alvo"></s>`:''}</div>
    ${P?`<div class="cmv-gm-leg"><i></i>meta ${fmtN(alvo,alvo%1?1:0)}%</div>`:''}`:'<div class="cmv-vazio">Nenhum período fechado no filtro.</div>'}
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button></div>`,true);}
/* filtro de período: chips de atalho e, em "Escolher datas", de/até */
function cmvPerHTML(n,regs){const anoAnt=String(+hojeISO().slice(0,4)-1);const temAnt=regs.some(r=>(r.data||'').slice(0,4)===anoAnt);
  const at=[['tudo','Tudo'],['3m','3 meses'],['6m','6 meses'],['12m','12 meses'],['ano','Este ano'],...(temAnt||cmvPer.k==='anoAnt'?[['anoAnt','Ano passado']]:[]),['custom','Escolher datas']];
  const R=cmvPerRange();
  return `<div class="cmv-per no-print" data-cmv-per="${cmvPer.k}">
    <div class="cmv-per-l"><span class="cmv-per-rot">${UX_SVG(UX_P.cal)}Período das contagens</span><span class="cmv-per-n" data-cmv-per-n>${n} ${n===1?'contagem':'contagens'} · ${esc(cmvPerTxt(R))}</span></div>
    <div class="pill-filter cmv-per-chips" role="group" aria-label="Período das contagens">${at.map(([k,l])=>`<button type="button" class="${cmvPer.k===k?'on':''}" aria-pressed="${cmvPer.k===k}" data-per="${k}" onclick="cmvPerSet('${k}')">${l}</button>`).join('')}</div>
    ${cmvPer.k==='custom'?`<div class="cmv-per-datas"><label><span>De</span><input type="date" class="input" data-per-de value="${esc(cmvPer.de)}" onchange="cmvPerData('de',this.value)"></label><label><span>Até</span><input type="date" class="input" data-per-ate value="${esc(cmvPer.ate)}" onchange="cmvPerData('ate',this.value)"></label></div>`:''}
  </div>`;}
/* indicadores do topo: CMV real (última e médio), teórico, diferença, Evolução (mini gráfico) e Classificação (recorte) */
function cmvKpisHTML(o){const {ultimo,filt,cmvMed,teorico,gap,chrono}=o;const alvo=cmvAlvoRef(),up=cmvUpRef();
  const card=c=>`<${c.js?'button type="button"':'div'} class="kpi cmv-kpi${c.cls?' '+c.cls:''}" data-kpi="${c.id}"${c.js?` onclick="${c.js}"`:''}${c.dica?` title="${esc(c.dica)}"`:''}><div class="k-lbl">${c.lbl}</div><div class="k-val"${c.cor?` style="color:${c.cor}"`:''}>${c.val}</div><div class="k-sub">${c.sub}</div></${c.js?'button':'div'}>`;
  const maxP=Math.max(alvo+10,...chrono.map(r=>r.pct));
  const evo=chrono.length?`<div class="cmv-evo" role="img" aria-label="CMV real das últimas ${chrono.length} contagens">${chrono.map(r=>`<span class="cmv-evo-c" title="${fmtDataBR(r.data)}: ${fmtPct(r.pct)} (${r.cls})" data-data="${esc(r.data)}"><i style="height:${Math.max(6,Math.min(100,r.pct/maxP*100)).toFixed(1)}%;background:${cmvClsCor(r.cls)}"></i></span>`).join('')}<s class="cmv-evo-meta" style="bottom:${(alvo/maxP*100).toFixed(1)}%" title="CMV alvo ${fmtPct(alvo)}"></s></div>${chrono.length>1?`<div class="cmv-evo-x" aria-hidden="true"><span>${ddmm(chrono[0].data)}/${chrono[0].data.slice(2,4)}</span><span>${ddmm(chrono[chrono.length-1].data)}/${chrono[chrono.length-1].data.slice(2,4)}</span></div>`:''}`
    :`<div class="cmv-evo cmv-evo-vazio">sem contagem fechada no período</div>`;
  const nC={Excelente:0,'Aceitável':0,'Crítico':0};filt.forEach(r=>{if(nC[r.cls]!=null)nC[r.cls]++;});const tot=filt.length||1;
  const CLS=[['Excelente','var(--green)',`até ${fmtPct(alvo)}`],['Aceitável','var(--amber)',`de ${fmtPct(alvo)} a ${fmtPct(up)}`],['Crítico','var(--red)',`acima de ${fmtPct(up)}`]];
  const cls=`<div class="kpi cmv-kpi cmv-kpi-cls" data-kpi="classificacao"><div class="k-lbl">Classificação</div>
    <div class="cmv-cls-barra" aria-hidden="true">${CLS.map(([c,cor])=>nC[c]?`<i style="width:${(nC[c]/tot*100).toFixed(1)}%;background:${cor}"></i>`:'').join('')}</div>
    <div class="cmv-cls">${CLS.map(([c,cor,faixa])=>`<button type="button" class="cmv-cls-b${cmvClsF===c?' on':''}" data-cls="${c}" aria-pressed="${cmvClsF===c}" title="CMV ${faixa}. Clique para ver só estas contagens." onclick="cmvClsSet('${c}')"${nC[c]||cmvClsF===c?'':' disabled'}><b style="color:${nC[c]?cor:'var(--soft)'}">${nC[c]}</b><span><i style="background:${cor}"></i>${c}</span></button>`).join('')}</div></div>`;
  const cards=[
    card({id:'ultima',lbl:'CMV real · última',val:ultimo?fmtPct(ultimo.pct):'—',cor:ultimo?cmvClsCor(ultimo.cls):'',sub:ultimo?esc(cmvRealPerTxt(cmvRealDetalhe({de:ultimo.data,ate:ultimo.data}))):'sem contagem fechada',
      js:ultimo?`cmvSel='${esc(ultimo.id)}';cmvAbaSet('calculo')`:'',dica:ultimo?'Ver o cálculo desta contagem':''}),
    card({id:'media',lbl:'CMV real médio',val:filt.length?fmtPct(cmvMed):'—',sub:`${filt.length} ${filt.length===1?'contagem':'contagens'}`,dica:'Soma do consumo ÷ soma das vendas das contagens fechadas do período'}),
    card({id:'teorico',lbl:'CMV das fichas',val:fmtPct(teorico),sub:filt.length?`real − fichas <b data-kpi-dif style="color:${gap<=2?'var(--green)':gap<=5?'var(--amber)':'var(--red)'}">${gap>=0?'+':''}${fmtN(gap,1)} p.p.</b> · ${gap>2?'perda':'sob controle'}`:`meta ${fmtPct(alvo)}`,dica:`CMV teórico das fichas técnicas. Meta ${fmtPct(alvo)}. A diferença para o real médio aponta desperdício ou perda.`}),
    `<div class="kpi cmv-kpi cmv-kpi-evo" data-kpi="evolucao"><div class="k-lbl">Evolução do CMV</div>${evo}<div class="k-sub cmv-evo-sub">${chrono.length?`<span>${chrono.length===1?'1 contagem':`${chrono.length} contagens`}</span><em class="cmv-evo-leg" title="Linha tracejada: CMV alvo"><i></i>meta ${fmtN(alvo,alvo%1?1:0)}%</em>`:'&nbsp;'}</div></div>`,
    cls,
    card({id:'andamento',lbl:'Em andamento',val:String(o.abertas.length),cor:o.abertas.length?'var(--amber)':'',sub:o.abertas.length?`falta o estoque final${o.abertas[0].de?' · desde '+ddmm(o.abertas[0].de):''}`:'nenhuma contagem aberta',
      js:o.abertas.length?`cmvClsF='';cmvAbaSet('contagens')`:'',dica:'Contagens com o estoque inicial registrado que ainda esperam o estoque final. Não entram no CMV real.'})].join('');
  /* #221: Evolução alta à esquerda (2 linhas) + 3 números em cima + Classificação (2 colunas) e Em andamento embaixo. Presos, os dois
     andares cobririam um terço da tela do notebook: aqui só as subabas ficam presas. */
  return kpiSecHTML(`<div class="kpi-grid cmv-kpis">${cards}</div>`,{cls:'cmv-kpi-sec',extra:`<span class="cmv-kpi-per" data-cmv-kpi-per>${esc(CMV_PER_NOMES[cmvPer.k]||'')}</span>`});}
function viewCMV(){
  $('#topActions').innerHTML=pode('cmv')?`<button class="btn btn-primary" onclick="editCmvReg()">${icoPlus} Nova contagem</button>`:'';
  const regs=(DB.cmvRegistros||[]).map(cmvRegCalc).map(r=>({...r,cons:r.cmvRS})).sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  const R=cmvPerRange();
  const todas=regs.filter(r=>cmvNoPer(r,R));
  const abertas=todas.filter(r=>r.aberta), filt=todas.filter(r=>!r.aberta);
  const ultimo=filt[0];
  const totCMV=filt.reduce((s,r)=>s+r.cmvRS,0), totVen=filt.reduce((s,r)=>s+r.ve,0);
  const cmvMed=totVen?totCMV/totVen*100:0;
  const teorico=totaisGerais().cmv;
  const gap=cmvMed-teorico;
  const chrono=[...filt].sort((a,b)=>(a.data||'').localeCompare(b.data||'')).slice(-CMV_EVO_N);
  // resumo mensal
  const byM={};filt.forEach(r=>{const k=(r.data||'').slice(0,7);if(!k)return;(byM[k]=byM[k]||[]).push(r);});
  const meses=Object.keys(byM).sort().reverse().map(k=>{const arr=byM[k].slice().sort((a,b)=>(a.data||'').localeCompare(b.data||''));
    const ei=arr[0].ei, ef=arr[arr.length-1].ef, co=arr.reduce((s,r)=>s+r.co,0), ve=arr.reduce((s,r)=>s+r.ve,0);
    const pct=ve?(ei+co-ef)/ve*100:0;const cls=pct<=cmvAlvoRef()?'Excelente':pct<=cmvUpRef()?'Aceitável':'Crítico';
    const [y,m]=k.split('-');return {label:`${MESES_PT[+m-1]}/${y}`,ym:k,ei,co,ef,ve,cons:ei+co-ef,pct,cls,n:arr.length};});
  const temCmp=!!cmvCmpDados();
  if(!['contagens','calculo','comparar','mensal'].includes(cmvAba)||(cmvAba==='comparar'&&!temCmp))cmvAba='contagens';
  const subs=[['contagens','Contagens',{pos:` <span class="lc-sub-n">${todas.length}</span>`}],['calculo','Cálculo'],...(temCmp?[['comparar','Comparar']]:[]),['mensal','Mês a mês']];
  const sub=subabasHTML(subs,cmvAba,k=>`cmvAbaSet('${k}')`,{cls:'cmv-abas no-print',rot:'Seções do Controle de CMV'});
  const kpis=cmvKpisHTML({ultimo,filt,cmvMed,teorico,gap,chrono,abertas});
  const per=cmvPerHTML(todas.length,regs);
  let corpo='';
  if(cmvAba==='contagens'){
    const lin=cmvClsF?filt.filter(r=>r.cls===cmvClsF):todas;
    const selId=cmvSelId(filt);
    corpo=per+(cmvClsF?`<div class="no-print cmv-filtro-cls" data-cmv-cls-f="${esc(cmvClsF)}">Mostrando só as contagens <b>${esc(cmvClsF)}</b> (${lin.length}). <a class="gp-link" onclick="cmvClsSet('${esc(cmvClsF)}')">Ver todas</a></div>`:'')
    +(cmvClsF?'':abertas.map(r=>`<div class="card card-pad cmv-aberta" data-cmv-aberta="${esc(r.id)}">
      <div class="cmv-aberta-l">${UX_SVG(UX_P.clock)}<div><div class="cmv-aberta-t">Contagem em andamento${r.de?' · '+fmtDataBR(r.de)+' a '+fmtDataBR(r.data):' · '+fmtDataBR(r.data)}</div>
        <div class="cmv-aberta-d">Falta o estoque final. Sem ele o CMV real não é calculado. Estoque inicial ${fmtBRL(r.ei)} · até agora, compras ${fmtBRL(r.co)} e vendas ${fmtBRL(r.ve)} nos lançamentos do período.</div></div></div>
      ${pode('cmv')?`<button class="btn btn-primary no-print" onclick="editCmvReg('${r.id}')">Informar estoque final</button>`:''}</div>`).join(''))
    +`<div class="card cmv-tb-card">
      <div class="card-pad" style="padding-bottom:0"><div class="section-head cmv-tb-head"><div><div class="ttl">Contagens</div><div class="desc">CMV% = (estoque inicial + compras − estoque final) ÷ vendas. Compras e vendas vêm dos lançamentos do período; no estoque, só produtos da categoria CMV. Toque na data de uma contagem para ver o cálculo.</div></div></div>${lin.length?cmvVisBar('contagens'):''}</div>
      ${lin.length?cmvDemHTML('contagens',lin.slice().reverse().map(r=>({...r,rot:fmtDataBR(r.data),
          sub:r.aberta?(r.de?'desde '+fmtDataBR(r.de):'em andamento'):esc(cmvRealPerTxt(cmvRealDetalhe({de:r.data,ate:r.data})))+' · sem. '+semanaISO(r.data),
          js:r.aberta?'':`cmvSel='${esc(r.id)}';cmvAbaSet('calculo')`,sel:!r.aberta&&r.id===selId,
          rotCurto:fmtDataBR(r.data).slice(0,5),acoes:`<div class="row-actions cmv-dem-acoes no-print"><button class="icon-btn" aria-label="Editar contagem de ${fmtDataBR(r.data)}" onclick="editCmvReg('${r.id}')">${icoEdit}</button><button class="icon-btn del" aria-label="Apagar contagem de ${fmtDataBR(r.data)}" onclick="delCmvReg('${r.id}')">${icoTrash}</button></div>`})),{cls:'cmv-regs',nome:'fechadas',rotPer:'Contagem',acoes:true})
        :regs.length?`<div class="cmv-vazio">Nenhuma contagem ${cmvClsF?esc(cmvClsF)+' ':''}neste período. <a class="gp-link" onclick="cmvClsF='';cmvPerSet('tudo')">Ver todas as contagens</a></div>`
        :emptyState('Nenhuma contagem registrada','Registre a 1ª apuração de CMV com estoque inicial, compras, estoque final e vendas.','editCmvReg()')}
    </div>`;
  }else if(cmvAba==='calculo')corpo=per+cmvCalcCardHTML(filt);
  else if(cmvAba==='comparar')corpo=cmvCmpCardHTML();
  else corpo=per+`<div class="card cmv-tb-card">
    <div class="card-pad" style="padding-bottom:0"><div class="section-head cmv-tb-head"><div><div class="ttl">Mês a mês</div><div class="desc">As contagens fechadas de cada mês somadas: estoque inicial da primeira, final da última.</div></div></div>${meses.length?cmvVisBar('mensal'):''}</div>
    ${meses.length?cmvDemHTML('mensal',meses.slice().reverse().map(m=>({...m,id:m.ym,rot:MESES_PT[+m.ym.slice(5,7)-1].slice(0,3)+'/'+m.ym.slice(2,4),sub:`${m.n} ${m.n===1?'contagem':'contagens'}`})),{cls:'cmv-mensal',nome:'meses',rotPer:'Mês'})
      :`<div class="cmv-vazio">Nenhuma contagem fechada neste período.</div>`}</div>`;
  $('#view').innerHTML=sub+kpis+corpo;
}
let cmvManual={compras:false,vendas:false};
function editCmvReg(id,prefill){if(!pode('cmv'))return toast('Seu acesso não permite registrar CMV');
  _cmvZeraEstoque=!!(prefill&&prefill._est);
  cmvManual={compras:false,vendas:false};
  const last=(DB.cmvRegistros||[]).filter(x=>x.id!==id).slice().sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0];
  const estTot=Math.round(estoqueValorCMV()*100)/100, estGeral=Math.round(estoqueValorTotal()*100)/100;
  const hoje=hojeISO();
  const deDef=(last&&last.data)?diasSoma(last.data,1):hoje.slice(0,7)+'-01';
  const salvo=id?(DB.cmvRegistros||[]).find(x=>x.id===id):null, reabre=!!salvo&&cmvRegAberta(salvo);
  const r=salvo?(reabre?Object.assign({},salvo,{compras:'',vendas:'',ef:''}):salvo):Object.assign({data:hoje,de:deDef,ei:(last&&!cmvRegAberta(last)?last.ef:''),compras:'',ef:'',vendas:''},prefill||{});
  if(!id||reabre){const a=cmvPeriodoAuto(r.de,r.data);if(r.compras===''&&a.compras)r.compras=a.compras;if(r.vendas===''&&a.vendas)r.vendas=a.vendas;}
  else{cmvManual={compras:true,vendas:true};} // ao editar contagem fechada, não sobrescreve o que foi salvo
  modal(`<div class="modal-head"><h3>${id?'Editar contagem':'Nova contagem de CMV'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="grid-2">
      <div class="field"><label>Início do período</label><input class="input" id="cr_de" type="date" value="${esc(r.de||'')}" onchange="cmvAutoRefresh(true)">
        ${last?`<div style="font-size:11px;color:var(--soft);margin-top:5px">contagem anterior em ${fmtDataBR(last.data)}</div>`:''}</div>
      <div class="field"><label>Data da contagem <span class="hint">fim do período</span></label><input class="input" id="cr_data" type="date" value="${esc(r.data)}" onchange="cmvAutoRefresh(true)"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label>Estoque inicial <span class="hint">R$ · só produtos CMV</span></label><input class="input" id="cr_ei" type="number" step="0.01" value="${r.ei||''}" placeholder="0,00" oninput="updCmvPrev()">
        ${last&&!id?`<button type="button" onclick="document.getElementById('cr_ei').value=${(+last.ef||0)};updCmvPrev()" style="font-size:11px;color:var(--navy);margin-top:5px">↩ Usar estoque final anterior (${fmtBRL(+last.ef||0)})</button>`:''}</div>
      <div class="field"><label>Compras do período <span class="hint">R$</span></label><input class="input" id="cr_compras" type="number" step="0.01" value="${r.compras||''}" placeholder="0,00" oninput="cmvManual.compras=true;cmvAutoRefresh();updCmvPrev()">
        <div id="cr_compras_auto" style="font-size:11px;margin-top:5px"></div></div>
    </div>
    <div class="grid-2">
      <div class="field"><label>Estoque final <span class="hint">R$ · só produtos CMV</span></label><input class="input" id="cr_ef" type="number" step="0.01" value="${r.ef||''}" placeholder="0,00" oninput="updCmvPrev()">
        <button type="button" onclick="document.getElementById('cr_ef').value=${estTot};updCmvPrev()" style="font-size:11px;color:var(--navy);margin-top:5px">↓ Usar estoque CMV atual (${fmtBRL(estTot)})</button>
        ${estGeral>estTot+0.005?`<div style="font-size:11px;color:var(--soft);margin-top:3px">estoque geral ${fmtBRL(estGeral)} · ${fmtBRL(estGeral-estTot)} fora do CMV (limpeza, materiais…)</div>`:''}</div>
      <div class="field"><label>Vendas do período <span class="hint">R$</span></label><input class="input" id="cr_vendas" type="number" step="0.01" value="${r.vendas||''}" placeholder="0,00" oninput="cmvManual.vendas=true;cmvAutoRefresh();updCmvPrev()">
        <div id="cr_vendas_auto" style="font-size:11px;margin-top:5px"></div></div>
    </div>
    <div id="cr_calc"></div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="saveCmvReg('${id||''}')">Salvar</button></div>`);
  cmvAutoRefresh(); updCmvPrev();
}
// Recalcula compras/vendas a partir dos lançamentos do período. force=true (mudou a data) sobrescreve o que não foi editado à mão.
function cmvAutoRefresh(force){const de=$('#cr_de')?$('#cr_de').value:'',ate=$('#cr_data')?$('#cr_data').value:'';if(!$('#cr_compras'))return;
  const a=cmvPeriodoAuto(de,ate);
  if(force){if(!cmvManual.compras)$('#cr_compras').value=a.compras||'';if(!cmvManual.vendas)$('#cr_vendas').value=a.vendas||'';}
  const linha=(campo,val,n,rot)=>{const el=$('#cr_'+campo+'_auto');if(!el)return;const atual=parseFloat($('#cr_'+campo).value)||0;
    if(!n)el.innerHTML=`<span style="color:var(--soft)">Nenhum lançamento ${rot} no período</span>`;
    else if(Math.abs(atual-val)<0.005)el.innerHTML=`<span style="color:var(--green)">✓ Puxado dos lançamentos · ${n} ${rot}</span>`;
    else el.innerHTML=`<button type="button" style="color:var(--navy)" onclick="cmvManual.${campo}=false;document.getElementById('cr_${campo}').value=${val};cmvAutoRefresh();updCmvPrev()">↻ Usar dos lançamentos: ${fmtBRL(val)} (${n} ${rot})</button>`;};
  linha('compras',a.compras,a.nCompras,'de CMV');linha('vendas',a.vendas,a.nVendas,'de receita');
  updCmvPrev();}
function updCmvPrev(){const el=$('#cr_calc');if(!el)return;
  const ei=parseFloat($('#cr_ei').value)||0,co=parseFloat($('#cr_compras').value)||0,ef=parseFloat($('#cr_ef').value)||0,ve=parseFloat($('#cr_vendas').value)||0;
  if(!(ef>0)){el.innerHTML=`<div class="calc-box"><div class="line"><span>Sem o estoque final a contagem fica <b>em andamento</b> e o CMV real não é calculado. Salve agora para guardar o estoque inicial e volte no fim do período para informar o final.</span></div></div>`;return;}
  const cmvRS=ei+co-ef, pct=ve?cmvRS/ve*100:0, cls=pct<=cmvAlvoRef()?'Excelente':pct<=cmvUpRef()?'Aceitável':'Crítico';
  const cc=cls==='Excelente'?'#9ee5c2':cls==='Aceitável'?'#f0cd8a':'#f3a39c';
  el.innerHTML=`<div class="calc-box">
    <div class="line"><span>CMV (R$) = EI + Compras − EF</span><b>${fmtBRL(cmvRS)}</b></div>
    <div class="line big"><span>CMV %</span><b style="color:${cc}">${fmtPct(pct)}</b></div>
    <div class="line"><span>Classificação</span><b style="color:${cc}">${cls}</b></div>
  </div>`;}
function saveCmvReg(id){const data=$('#cr_data').value;if(!data)return toast('Informe a data da contagem');
  const de=$('#cr_de').value||'';if(de&&de>data)return toast('O início do período não pode ser depois da data da contagem');
  const obj={id:id||uid(),data,de,ei:parseFloat($('#cr_ei').value)||0,compras:parseFloat($('#cr_compras').value)||0,ef:parseFloat($('#cr_ef').value)||0,vendas:parseFloat($('#cr_vendas').value)||0};
  DB.cmvRegistros=DB.cmvRegistros||[];const i=DB.cmvRegistros.findIndex(x=>x.id===obj.id);
  if(i>=0)DB.cmvRegistros[i]=obj;else DB.cmvRegistros.push(obj);
  const zerou=false;_cmvZeraEstoque=false;   // o saldo é do livro de movimentações; a contagem física já o acertou
  save();closeModal();viewCMV();toast(cmvRegAberta(obj)?'Contagem salva em andamento. Informe o estoque final para ver o CMV real.':id?'Contagem atualizada':('Contagem registrada'+(zerou?' · estoque atual zerado':'')),cmvRegAberta(obj)?6000:undefined);}
function delCmvReg(id){if(!confirm('Remover esta contagem?'))return;DB.cmvRegistros=(DB.cmvRegistros||[]).filter(x=>x.id!==id);save();viewCMV();toast('Contagem removida');}

