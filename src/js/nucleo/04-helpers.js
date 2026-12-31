/* ===================== HELPERS ===================== */
function filtrarLinhas(input,sel){const q=lmNorm((input.value||'').trim());const tb=document.querySelector(sel);if(!tb)return;const trs=tb.querySelectorAll('tr');const rows=trs.length?trs:tb.children;[...rows].forEach(tr=>{tr.style.display=(!q||lmNorm(tr.textContent+' '+(tr.getAttribute('data-busca')||'')).includes(q))?'':'none';});}   // data-busca: campos que a linha não mostra (ex.: fornecedor na visão Essencial)
function emptyState(t,d,action){return `<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 12h8M12 8v8"/></svg><div class="t">${t}</div><div class="d">${d}</div><button class="btn btn-primary" style="margin-top:16px" onclick="${action}">${icoPlus} Começar</button></div>`;}

/* ===================== SAAS: AUTH + NUVEM + ADMIN ===================== */
const SUPA_URL='https://fvcbxorfstqqeewocxkf.supabase.co', SUPA_ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ2Y2J4b3Jmc3RxcWVld29jeGtmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEyNzM5MjgsImV4cCI6MjA5Njg0OTkyOH0.X9gnZt535F1ASHpUaL24eEZysHHECwzfBwjaR4kVnyw';
const sb=(window.supabase&&SUPA_URL.indexOf('http')===0)?window.supabase.createClient(SUPA_URL,SUPA_ANON):null;
let PERFIL=null, ORG=null, CLOUD=false, ADMIN_MODE=false, RECOVERY=false, MEMBRO_PERMS=null, MEMBRO_SUB=null, MEMBRO_SETORES=null, MEMBRO_NOME='', MEMBRO_NIVEL='';
/* pode('contagem') etc.: admin/dono = sempre; membro sem `sub` gravado = tudo dentro das áreas dele */
function pode(k){if(!MEMBRO_PERMS)return true;if(MEMBRO_SUB&&Object.prototype.hasOwnProperty.call(MEMBRO_SUB,k))return !!MEMBRO_SUB[k];return true;}
/* área do menu liberada (mesma regra do menu e do go): dono/Lidera sempre; membro só com a área marcada */
function podeArea(r){return !MEMBRO_PERMS||MEMBRO_PERMS.includes(r);}
function meusSetores(){if(!MEMBRO_PERMS||!MEMBRO_SETORES)return null;if(typeof estMultiArm==='function'&&!estMultiArm())return null;return MEMBRO_SETORES;} // null = todos (admin da Equipe, dono, ou cliente com um armazém só)
function setorPermitido(arm){const s=meusSetores();return !s||s.includes(arm||EST_ARM_PRINCIPAL);}
/* ideal e crítico alimentam a compra: só dono, Lidera, administrador da equipe ou quem tiver a permissão marcada */
/* Cadastrar produto novo é permissão da pessoa: Equipe → acesso dela → "Cadastrar produto novo" (sub.prod_novo), marcada e desmarcada
   como as outras. Dono e administrador sempre criam. Quem nunca teve a caixinha gravada (prodNovoDe) segue o que valia antes:
   liberado; onde a antiga trava geral do Controle de estoque (estoqueCfg.prodTravado, que não tem mais tela) ficou ligada, só quem
   tinha sido liberado à mão (sub.prod_criar===true). O prod_criar desmarcado daquela época não conta: era o padrão de todo mundo.
   Todo caminho que cria produto comprado passa por aqui; preparado (Fichas Técnicas) fica de fora. */
function prodCriarPadrao(){return !(DB.fin&&DB.fin.estoqueCfg&&DB.fin.estoqueCfg.prodTravado);}
function prodNovoDe(sub){if(sub&&Object.prototype.hasOwnProperty.call(sub,'prod_novo'))return !!sub.prod_novo;if(sub&&sub.prod_criar===true)return true;return prodCriarPadrao();}
function podeCriarProd(){if(!MEMBRO_PERMS||MEMBRO_NIVEL==='admin')return true;return prodNovoDe(MEMBRO_SUB);}
/* Excluir produto também é permissão da pessoa: Equipe → acesso dela → "Excluir produto" (sub.prod_excluir). Dono e administrador
   sempre excluem. Quem nunca teve a caixinha gravada segue como era: exclui. Vale para produto comprado e preparado: todo caminho
   que apaga produto do cadastro passa por delInsumo. Excluir ficha técnica, nota ou lançamento não depende desta permissão. */
function prodExcluirDe(sub){return !(sub&&Object.prototype.hasOwnProperty.call(sub,'prod_excluir'))||!!sub.prod_excluir;}
function podeExcluirProd(){if(!MEMBRO_PERMS||MEMBRO_NIVEL==='admin')return true;return prodExcluirDe(MEMBRO_SUB);}
function prodExcluirAviso(){toast('Seu acesso não permite excluir produto. Peça ao administrador.',6000);}
function prodTravadoAviso(){toast('Seu acesso não permite cadastrar produto novo. Peça ao administrador para criar o produto.',6000);}
function podeIdeal(){if(!MEMBRO_PERMS)return true;if(MEMBRO_NIVEL==='admin')return true;return !!(MEMBRO_SUB&&MEMBRO_SUB.ideal_editar===true);}
function souDoPrincipal(){const s=meusSetores();return !s||s.includes(EST_ARM_PRINCIPAL);}
/* valores em R$ no Estoque (custo, valor em estoque, compra prevista): dono/admin sempre; membro só com a subpermissão "valores" (membro antigo sem sub: só quem tem Financeiro ou Dashboard) */
function podeVerValores(){if(!MEMBRO_PERMS)return true;if(MEMBRO_SUB&&Object.prototype.hasOwnProperty.call(MEMBRO_SUB,'valores'))return !!MEMBRO_SUB.valores;if(MEMBRO_SUB)return false;return MEMBRO_PERMS.includes('financeiro')||MEMBRO_PERMS.includes('dashboard')||MEMBRO_PERMS.includes('dre');}
function armazensPermitidos(){const s=meusSetores();return estArmazens().filter(a=>!s||s.includes(a.id));}
function quemSou(){if(MEMBRO_NOME)return MEMBRO_NOME;const e=(PERFIL&&PERFIL.email)||'';const n=(DB.conta&&DB.conta.nome)||'';return n||e||'';}
function meuEmail(){return ((PERFIL&&PERFIL.email)||(DB.conta&&DB.conta.email)||'').toLowerCase();}
/* ===== Notificações internas (sino). Ficam no JSON do restaurante; cada sessão puxa a nuvem a cada 45 s. =====
   alvo: {perm:'req_separar'} = quem tem essa permissão (estoquistas e admin) · {setor:'bar'} = membros do setor + admin · {admin:true} = só administradores */
function notifs(){if(!Array.isArray(DB.notificacoes))DB.notificacoes=[];return DB.notificacoes;}
function notificar(alvo,titulo,texto,extra){const n=Object.assign({id:uid(),criadoEm:new Date().toISOString(),alvo:alvo||{},titulo,texto:texto||'',lidas:[],por:quemSou()},extra||{});
  const arr=notifs();arr.push(n);if(arr.length>200)arr.splice(0,arr.length-200);return n;}
function notifParaMim(n){const a=n.alvo||{};if(!MEMBRO_PERMS)return true;                           // admin/dono vê tudo
  if(a.admin)return false;if(a.perm)return pode(a.perm)&&(a.perm!=='req_separar'&&a.perm!=='retorno_aceitar'||souDoPrincipal());
  if(a.setor)return (MEMBRO_SETORES||[]).includes(a.setor);return true;}
function notifMinhas(){return notifs().filter(notifParaMim).sort((a,b)=>(b.criadoEm||'').localeCompare(a.criadoEm||''));}
function notifLida(n){return (n.lidas||[]).includes(meuEmail());}
function renderBell(){ntfSwipeInit();const w=document.getElementById('bellWrap');if(!w)return;if(!CLOUD&&!(window.__MOCK||location.search.includes('tela='))){w.style.display='none';return;}
  const ms=notifMinhas();const novas=ms.filter(n=>!notifLida(n)).length;w.style.display='';const b=document.getElementById('notifN');b.style.display=novas?'flex':'none';b.textContent=novas>99?'99+':novas;
  const pop=document.getElementById('bellPop');if(pop&&pop.style.display!=='none')pop.innerHTML=bellListaHTML(ms);}
/* Ícone da notificação: o mesmo desenho da área no menu (Estoque, Financeiro) ou da aba de destino. */
const NOTIF_ICO_ABA={
  requisicoes:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/></svg>',
  compras:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.6L22 7H6"/></svg>',
  producao:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 11h20M9 7c0-1.5 1-2 1-3.5M14 7c0-1.5 1-2 1-3.5"/></svg>'};
const NOTIF_ICO_SINO='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
function notifArea(n){const a=n.alvo||{};if(n.rota==='estoque')return 'estoque';if(n.rota==='financeiro'||/^fin_/.test(a.perm||''))return 'financeiro';return n.rota||'geral';}
const NOTIF_AREAS={estoque:'Estoque & Compras',financeiro:'Financeiro',geral:'Geral'};
function notifIco(n){const area=notifArea(n);let svg=(area==='estoque'&&NOTIF_ICO_ABA[n.tab])||'';
  if(!svg){const nav=document.querySelector(`#nav a[data-route="${area}"] svg`);svg=nav?nav.outerHTML:NOTIF_ICO_SINO;}
  return `<span class="ntf-ico ntf-${area}" aria-hidden="true">${svg}</span>`;}
function notifSwitchHTML(n){const lida=notifLida(n);
  return `<button type="button" class="switch ntf-sw ${lida?'on':''}" role="switch" aria-checked="${lida}" title="${lida?'Lida · tocar para marcar como não lida':'Não lida · tocar para marcar como lida'}" onclick="event.stopPropagation();bellMarcar('${n.id}',${lida?'false':'true'},this.closest('.ntf-it'))"><i></i></button>`;}
function notifItemHTML(n){const lida=notifLida(n);
  return `<div class="bi ntf-it ${lida?'':'nova'}" data-nid="${n.id}" onclick="if(!ntfArrastou)bellAbrir('${n.id}')">${notifIco(n)}<div class="ntf-tx"><b>${esc(n.titulo)}</b>${n.texto?esc(n.texto):''}<br><small>${notifQuando(n.criadoEm)}${n.por?' · '+esc(n.por):''}</small></div>${notifSwitchHTML(n)}</div>`;}
function bellListaHTML(ms){const novas=ms.filter(n=>!notifLida(n));const h=novas.slice(0,30).map(notifItemHTML).join('');
  return `<div class="ntf-head" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px"><b style="font-size:13px">Notificações</b>${novas.length?`<a class="gp-link" style="font-size:12px" onclick="bellLerTodas()">marcar todas como lidas</a>`:''}</div>
  <div class="ntf-lista">${h||'<div class="bi ntf-vazio">Tudo lido por aqui ✓</div>'}</div>
  <div class="ntf-todas"><a class="gp-link" onclick="bellVerTodas()">Ver todas as notificações${ms.length?' ('+ms.length+')':''} →</a></div>`;}
/* Sair da lista: a notificação desliza para o lado e a lista fecha o espaço (no popup ao ficar lida; na página, no filtro "Não lidas").
   No celular, arrastar para o lado faz o mesmo (ntfSwipeInit). Quem pede menos movimento no sistema não vê animação. */
const NTF_MOV=!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
let ntfArrastou=false;
function ntfSaiDaLista(el,lida){if(!el)return false;if(!el.closest('.ntf-pag'))return lida;return notifFiltro.sit==='nao'&&lida;}
function ntfSome(el,dir,cb){if(!el||!NTF_MOV){cb();return;}el.style.maxHeight=el.offsetHeight+'px';el.offsetHeight;
  el.classList.add('ntf-saindo');el.style.transform=`translateX(${dir<0?'-':''}110%)`;el.style.opacity='0';
  setTimeout(()=>{el.style.maxHeight='0';el.style.paddingTop='0';el.style.paddingBottom='0';el.style.borderTopWidth='0';},220);
  setTimeout(cb,450);}
function ntfSwipeInit(){if(window._ntfSwipe)return;window._ntfSwipe=1;let st=null;
  document.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;const el=e.target.closest&&e.target.closest('.ntf-it');if(!el||e.target.closest('.ntf-sw'))return;st={el,x:e.clientX,y:e.clientY,dx:0,on:false,id:e.pointerId};},{passive:true});
  document.addEventListener('pointermove',e=>{if(!st||e.pointerId!==st.id)return;const dx=e.clientX-st.x,dy=e.clientY-st.y;
    if(!st.on){if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.5){st.on=true;st.el.style.transition='none';}else if(Math.abs(dy)>12){st=null;return;}else return;}
    st.dx=dx;st.el.style.transform=`translateX(${dx}px)`;st.el.style.opacity=String(Math.max(.3,1-Math.abs(dx)/320));},{passive:true});
  const fim=()=>{if(!st)return;const s=st;st=null;if(!s.on)return;ntfArrastou=true;setTimeout(()=>{ntfArrastou=false;},350);s.el.style.transition='';
    if(Math.abs(s.dx)>80){const lida=!s.el.classList.contains('nova');const sai=ntfSaiDaLista(s.el,!lida);bellMarcar(s.el.dataset.nid,!lida,s.el,s.dx<0?-1:1);if(!sai){s.el.style.transform='';s.el.style.opacity='';}}
    else{s.el.style.transform='';s.el.style.opacity='';}};
  document.addEventListener('pointerup',fim);document.addEventListener('pointercancel',fim);}
function notifQuando(iso){if(!iso)return '';const d=new Date(iso);const dif=(Date.now()-d.getTime())/60000;if(dif<1)return 'agora';if(dif<60)return Math.round(dif)+' min';if(dif<60*24)return Math.round(dif/60)+' h';return fmtDataBR(iso.slice(0,10))+' '+iso.slice(11,16);}
/* Imprime (ou salva em PDF) a tela atual: clona o conteúdo, troca campos por texto e põe cabeçalho com restaurante, tela, período e data */
/* ---- apoio das impressões ---- */
/* Cabeçalho das folhas impressas (#485): só o NOME do restaurante em texto, nunca o logo (logo de cliente é variável e estraga a impressão; ele segue dentro do app). Folha que já traz o nome como título (.rel-rest ou um título só com o nome) não ganha segunda linha. Nenhuma folha leva rodapé. */
function folhaNomeHTML(html){const n=(typeof footNome==='function'?footNome():'')||'Restaurante';if(html&&(String(html).indexOf('rel-rest')>=0||String(html).indexOf('>'+esc(n)+'<')>=0))return '';return `<div class="pg-nome">${esc(n)}</div>`;}
function folhaLogoHTML(){return folhaNomeHTML('');}   /* nome antigo, mantido p/ a ficha técnica */
function pgWrap(html,tipo){return '<table class="folhapg'+(tipo?' folhapg-'+tipo:'')+'"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td>'+folhaNomeHTML(html)+html+'</td></tr></tbody></table>';}
function prLimpo(t){return (t||'').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}️‍]/gu,'').replace(/\s+/g,' ').trim();}
/* tira da cópia o que só serve na tela: ajuda recolhida, avisos que pedem um clique, filtros sem escolha */
function prEnxuga(clone){
  clone.querySelectorAll('details:not([open]),.ux-ajuda,.prm-chips,.bd-bar,.fz-row,.fin-per').forEach(x=>x.remove());
  clone.querySelectorAll('.alert').forEach(a=>{if(a.querySelector('button,a,.btn'))a.remove();});
  clone.querySelectorAll('[data-ff]').forEach(el=>{if(!el.value)el.remove();});
  clone.querySelectorAll('select').forEach(el=>{const o=el.options[el.selectedIndex];if(o&&!o.value&&/^(tod[oa]s?|qualquer)\b/i.test(o.textContent.trim()))el.remove();});
  clone.querySelectorAll('.pill-filter button.on').forEach(b=>{b.textContent=prLimpo(b.textContent);});
}
/* caixas que ficaram vazias depois da limpeza somem */
function prVazios(clone){for(let k=0;k<3;k++)clone.querySelectorAll('.card,.kpi-grid,.grid-2,.scroll-x').forEach(c=>{if(!c.textContent.trim()&&!c.querySelector('img,svg,canvas,.cuba'))c.remove();});}
/* Relatório da Posição do estoque (A4 deitado): a mesma lista da tela, agrupada por categoria, grade fina, nome inteiro em largura própria */
function estPosImprimir(){
  const q=lmNorm(String(typeof buscaEst!=='undefined'?buscaEst:'').trim());
  const L=(window.EST_POS_FILT||[]).filter(x=>!q||lmNorm([x.nome,x.cat,x.sub,x.fornecedor].join(' ')).includes(q));
  if(!L.length)return toast('Nenhum produto na lista para imprimir');
  const vals=podeVerValores(),multi=estMultiArm();
  const arms=multi?armazensPermitidos().filter(a=>L.some(x=>Math.abs(estSaldoArm(x.ins,a.id))>0.0005)):[];
  const qt=(x,v)=>Math.abs(v)<0.0005?'<span class="zero">0</span>':(estEhPorc(x.ins)?estQP(x.ins,v,true):estQ(v));
  const lim=(x,v)=>v>0?(estEhPorc(x.ins)?estQP(x.ins,v,true):estQ(v)):'<span class="zero">—</span>';
  const baixo=x=>x.crit>0?x.atual<=x.crit:(x.min>0&&x.atual<x.min);
  const cats={};L.forEach(x=>{(cats[x.cat||'Sem categoria']=cats[x.cat||'Sem categoria']||[]).push(x);});
  const CR=estMostraCrit();const nCol=2+arms.length+(multi?1:1)+(CR?2:1)+(vals?2:0)+1;
  const W=[['Insumo',27],['Unid.',4.5],...arms.map(a=>[a,6.5]),[multi?'Total':'Saldo',7.5],['Mínimo',6],...(CR?[['Crítico',6]]:[]),...(vals?[['Custo médio',8.5],['Valor',10.5]]:[]),['Fornecedor',16]];const sw=W.reduce((s,w)=>s+w[1],0);const pc=w=>(w/sw*100).toFixed(2)+'%';
  const head='<tr>'+W.map(([c,w],k)=>{const n=k>=2&&k<W.length-1;const t=typeof c==='string'?c:estArmCurto(c);return `<th${n?' class="n"':''} style="width:${pc(w)}"${typeof c==='string'?'':` title="${esc(c.nome)}"`}>${esc(t)}</th>`;}).join('')+'</tr>';
  let total=0,nBaixo=0;
  const corpo=Object.keys(cats).sort((a,b)=>a.localeCompare(b,'pt')).map(c=>{const it=cats[c].slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt'));
    const vc=it.reduce((s,x)=>s+(x.valorEstoque||0),0);total+=vc;
    return `<tr class="cat"><td colspan="${nCol}">${esc(c)}<span>${it.length} ${it.length===1?'item':'itens'}${vals?' · '+fmtBRL(vc):''}</span></td></tr>`+it.map(x=>{const b=baixo(x);if(b)nBaixo++;
      return `<tr><td class="nm">${esc(x.nome)}</td><td>${esc(estEhPorc(x.ins)?'porção':uSym(x.uni))}</td>${arms.map(a=>{const v=estSaldoArm(x.ins,a.id);return `<td class="n">${Math.abs(v)<0.0005?'':qt(x,v)}</td>`;}).join('')}<td class="n${b?' baixo':''}"><b>${qt(x,x.atual)}</b></td><td class="n">${lim(x,x.min)}</td>${CR?`<td class="n">${lim(x,x.crit)}</td>`:''}${vals?`<td class="n">${x.custo>0?fmtBRL(estEhPorc(x.ins)?x.custo*prepPorcao(x.ins).base:x.custo):'<span class="zero">—</span>'}</td><td class="n">${x.valorEstoque>0?fmtBRL(x.valorEstoque):'<span class="zero">—</span>'}</td>`:''}<td class="fo">${x.fornecedor&&!/^sem fornecedor$/i.test(x.fornecedor)?esc(x.fornecedor):'<span class="zero">—</span>'}</td></tr>`;}).join('');}).join('');
  const filtros=[estoqueFiltro&&estoqueFiltro!=='Todos'?'Categoria: '+estoqueFiltro:'',estoqueCmvF==='cmv'?'Só CMV':estoqueCmvF==='fora'?'Fora do CMV':'',typeof estoqueArmF!=='undefined'&&estoqueArmF&&estArm(estoqueArmF)?'Só '+estArm(estoqueArmF).nome:'',q?'Busca: '+buscaEst:''].filter(Boolean);
  const rest=(DB.conta&&DB.conta.restaurante)||'Restaurante';
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<div class="rel posr"><div class="rel-head"><div><div class="rel-rest">${esc(rest)}</div><div class="rel-t">Posição do estoque</div></div><div class="rel-meta"><b>${fmtDataBR(hojeISO())}</b>${filtros.length?'<br>'+esc(filtros.join(' · ')):''}</div></div>
    <div class="rel-body">
      <div class="posr-res"><div><b>${L.length}</b>produtos</div>${vals?`<div><b>${fmtBRL(total)}</b>valor em estoque</div>`:''}<div><b>${nBaixo}</b>abaixo do mínimo ou no crítico</div></div>
      <table class="posr-t"><thead>${head}</thead><tbody>${corpo}${vals?`<tr class="tot"><td colspan="${nCol-3}">Total em estoque</td><td class="n" colspan="2">${fmtBRL(total)}</td><td></td></tr>`:''}</tbody></table>
      <div class="posr-leg">Saldo em vermelho: abaixo do mínimo (ou no crítico, quando há crítico). Porcionados em porções; custo médio deles é por porção.</div>
    </div></div>`;
  pa.innerHTML=pgWrap(pa.innerHTML,'rel-l');
  document.body.classList.add('print-rel');document.body.classList.add('print-rel-l');
  const fim=()=>{document.body.classList.remove('print-rel');document.body.classList.remove('print-rel-l');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,2500);}
function imprimirTela(){const view=document.getElementById('view');if(!view)return;
  if(document.querySelector('#modalRoot .modal'))return toast('Feche a janela aberta para imprimir a tela');
  if(current==='formacao')return toast('Esta tela não tem versão para impressão');
  if(current==='buffet'&&buffetSub==='hist'&&typeof bdRelImprimir==='function'&&Object.keys(bdDias()).length)return bdRelImprimir();
  if(current==='estoque'&&estoqueTab==='contagem'&&typeof estPosImprimir==='function'&&window.EST_POS_FILT)return estPosImprimir();   // Posição tem relatório próprio   // o relatório do buffet tem folha própria
  const abaEl=view.querySelector('.pill-filter button.on');let aba=abaEl?prLimpo(abaEl.textContent):'';
  const mesEl=view.querySelector('input[type=month]');const perSel=view.querySelector('#topActions select, select[onchange*="periodo"]');
  const topMes=document.querySelector('#topActions input[type=month]');const topSel=document.querySelector('#topActions select');
  let periodo='';if(mesEl&&mesEl.value)periodo=mesNomeYM(mesEl.value);else if(topMes&&topMes.value)periodo=mesNomeYM(topMes.value);else if(topSel){const o=topSel.options[topSel.selectedIndex];periodo=o?o.textContent.trim():'';}
  if(current==='financeiro'&&!periodo&&view.querySelector('.fin-nav'))periodo=mesNomeYM(curYM());   // navegador de período: não há mais campo de mês na tela
  if(current==='financeiro'&&typeof finRangeAtivo==='function'&&finRangeAtivo())periodo=fmtDataBR(finDe)+' a '+fmtDataBR(finAte);
  const clone=view.cloneNode(true);
  clone.querySelectorAll('.pg-ind-rec').forEach(x=>x.classList.remove('pg-ind-rec'));   // padrão de página (#483): indicadores recolhidos saem abertos no papel; a paginação (CSS só no #view) não vale para a cópia
  prEnxuga(clone);
  // gráficos desenhados em canvas não sobrevivem ao clone: copia o desenho como imagem
  {const orig=view.querySelectorAll('canvas'),cl=clone.querySelectorAll('canvas');orig.forEach((c,i)=>{const d=cl[i];if(!d)return;try{const img=document.createElement('img');img.src=c.toDataURL('image/png');img.style.cssText='width:100%;max-width:100%;height:auto;display:block';d.replaceWith(img);}catch(e){}});}
  clone.querySelectorAll('.no-print,button,.pill-filter,.row-actions,.icon-btn,.mini-del,.btn,.dd,datalist,script,style,.money-pre,.prm-nav,.prm-top,.gp-search,.bell-pop,.fcard-acts,a.gp-link,.dsh-pe-base a').forEach(x=>x.remove());
  // gráficos em SVG usam var(--cor) nos atributos; na impressão isso não resolve, então troca pelos valores reais
  {const cs=getComputedStyle(view);clone.querySelectorAll('svg').forEach(sv=>{const h=sv.innerHTML;if(h.indexOf('var(--')<0)return;sv.innerHTML=h.replace(/var\(--([a-zA-Z0-9-]+)\)/g,(m,v)=>(cs.getPropertyValue('--'+v)||'').trim()||'#15233f');if(!sv.getAttribute('width')&&sv.getAttribute('preserveAspectRatio')!=='none'){const vb=(sv.getAttribute('viewBox')||'').split(/\s+/);if(vb.length===4){sv.setAttribute('width','100%');sv.style.height='auto';sv.style.aspectRatio=(+vb[2])+' / '+(+vb[3]);}}});}
  // campos de busca/filtro não têm o que mostrar no papel
  clone.querySelectorAll('input[type=search],input[placeholder*="Buscar"],input[placeholder*="buscar"],input[placeholder*="Filtrar"],input[placeholder*="filtrar"],input[placeholder*="🔎"]').forEach(x=>{const f=x.closest('.field');(f&&f.children.length<=2?f:x).remove();});
  // linha de filtros de uma tabela (só selects/inputs, sem texto) some
  clone.querySelectorAll('tr').forEach(tr=>{const cells=[...tr.children];if(!cells.length)return;const vazio=td=>![...td.children].some(c=>!/^(SELECT|INPUT)$/.test(c.tagName))&&![...td.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());const soFiltro=cells.some(td=>td.querySelector('select,input'))&&cells.every(vazio);if(soFiltro)tr.remove();});
  clone.querySelectorAll('a').forEach(a=>{const sp=document.createElement('span');sp.innerHTML=a.innerHTML;a.replaceWith(sp);});
  let maxCols=0;clone.querySelectorAll('table').forEach(t=>{const tr=t.querySelector('tr');if(tr)maxCols=Math.max(maxCols,tr.children.length);});const paisagem=maxCols>=8||!!clone.querySelector('.fxp-pr');   // a planilha do Fluxo (#145) sai sempre em paisagem
  clone.querySelectorAll('input,select,textarea').forEach(el=>{let t='';const tp=(el.type||'').toLowerCase();
    if(tp==='checkbox'||tp==='radio')t=el.checked?'✓':'☐';
    else if(el.tagName==='SELECT'){const o=el.options[el.selectedIndex];t=o?o.textContent.trim():'';}
    else if(tp==='date')t=el.value?fmtDataBR(el.value):'';else if(tp==='month')t=el.value?mesNomeYM(el.value):'';
    else if(tp==='search'||tp==='file')t='';else t=el.value||'';
    if(el.classList.contains('money-inp')&&t)t='R$ '+t;
    const sp=document.createElement('span');sp.className='pv';sp.textContent=t||'—';el.replaceWith(sp);});
  clone.querySelectorAll('.print-only').forEach(x=>{x.style.display='block';});
  prVazios(clone);
  const rest=(DB.conta&&DB.conta.restaurante)||'Restaurante';const titulo=prLimpo((document.getElementById('pageTitle')||{}).textContent||'');if(aba===titulo)aba='';
  const mapa=(current==='buffet'&&buffetSub==='mapa');if(mapa)prMapa(clone);
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  const agora=new Date();
  pa.innerHTML=`<div class="rel"><div class="rel-head"><div><div class="rel-rest">${esc(rest)}</div><div class="rel-t">${esc(titulo)}${aba?' · '+esc(aba):''}</div></div><div class="rel-meta">${periodo?'<b>'+esc(periodo)+'</b>':fmtDataBR(hojeISO())}</div></div><div class="rel-body">${clone.innerHTML}</div></div>`;
  pa.innerHTML=pgWrap(pa.innerHTML,(paisagem||mapa)?'rel-l':'rel');
  document.body.classList.add('print-rel');document.body.classList.toggle('print-rel-l',paisagem||mapa);document.body.classList.toggle('print-rel-dense',maxCols>=12);
  const fim=()=>{document.body.classList.remove('print-rel');document.body.classList.remove('print-rel-l');document.body.classList.remove('print-rel-dense');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,2500);}
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&!e.shiftKey&&!e.altKey&&(e.key==='p'||e.key==='P')){const v=document.getElementById('view');if(!v||!v.offsetParent||document.body.classList.contains('print-rel'))return;if(document.querySelector('#modalRoot .modal'))return;e.preventDefault();try{imprimirTela();}catch(err){}}});
/* botão "Mais" que agrupa ações secundárias da barra superior (desafoga desktop e celular) */
function ddMais(inner,label){return `<div class="dd"><button class="btn btn-ghost" onclick="ddToggle(this)">${label||'⋯ Mais'}</button><div class="dd-menu" onclick="ddFechar()">${inner}</div></div>`;}
function ddToggle(btn){const dd=btn.closest('.dd');const aberto=dd.classList.contains('open');document.querySelectorAll('.dd.open').forEach(x=>x.classList.remove('open'));if(!aberto){dd.classList.add('open');setTimeout(()=>document.addEventListener('click',ddFora),0);}}
function ddFora(e){if(!e.target.closest('.dd')){ddFechar();}}
/* Dica (i) (#269): abre no mouse (hover), no toque/clique (fica aberta) e no teclado (Enter; Esc fecha). Texto sempre por esc(). */
let DICA_AB=null,DICA_TM=0,DICA_VOLTA=null;
/* Dica de gráfico (#376): o mesmo balão numa barra ou num marco (SVG ou div), no lugar do title= nativo (que demora e não aparece no toque).
   dicaAlvo(texto,titulo) devolve os atributos: mouse abre ao passar, toque/clique prende, o foco pelo teclado abre (Enter prende, Esc fecha). */
function dicaAlvo(texto,titulo){titulo=titulo||'';return `data-dica-alvo data-dica="${esc(texto)}" data-dica-t="${esc(titulo)}" tabindex="0" role="button" aria-label="${esc(titulo?titulo+': '+texto:texto)}" aria-expanded="false" onclick="dicaClick(this)" onpointerenter="dicaHover(this,event)" onpointerleave="dicaSai(event)" onfocus="dicaFoco(this)" onblur="dicaDesfoca(this)" onkeydown="dicaTeclaAlvo(this,event)"`;}
function dicaFoco(b){if(DICA_VOLTA===b||(DICA_AB&&DICA_AB.b===b))return;let kb=true;try{kb=b.matches(':focus-visible');}catch(e){}if(kb)dicaAbrir(b,false);}
function dicaDesfoca(b){if(DICA_AB&&DICA_AB.b===b&&!DICA_AB.fixo&&!b.matches(':hover'))dicaFechar();}
function dicaTeclaAlvo(b,e){if(e.key==='Enter'||e.key===' '){e.preventDefault();dicaClick(b);}}
function dicaHTML(texto,o){o=o||{};const t=o.titulo||'';return `<button type="button" class="dica-bt no-print" aria-label="${esc(t?'O que é: '+t:'Explicação')}" aria-expanded="false" data-dica="${esc(texto)}" data-dica-t="${esc(t)}" onclick="dicaClick(this)" onpointerenter="dicaHover(this,event)" onpointerleave="dicaSai(event)">i</button>`;}
function dicaBal(){let b=document.getElementById('dicaBal');if(!b){b=document.createElement('div');b.id='dicaBal';b.className='dica-bal';b.setAttribute('role','tooltip');b.hidden=true;b.innerHTML='<b class="dica-t"></b><span class="dica-x"></span><button type="button" class="dica-fx" onclick="dicaFechar(true)">Fechar</button>';b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')clearTimeout(DICA_TM);});b.addEventListener('pointerleave',dicaSai);document.body.appendChild(b);}return b;}
function dicaHover(b,e){if(e.pointerType!=='mouse')return;clearTimeout(DICA_TM);if(DICA_AB&&DICA_AB.b===b)return;if(DICA_AB&&DICA_AB.fixo)return;dicaAbrir(b,false);}
function dicaSai(e){if(e.pointerType!=='mouse'||!DICA_AB||DICA_AB.fixo)return;clearTimeout(DICA_TM);DICA_TM=setTimeout(()=>{if(DICA_AB&&!DICA_AB.fixo)dicaFechar();},150);}
function dicaClick(b){if(DICA_AB&&DICA_AB.b===b&&DICA_AB.fixo){dicaFechar();return;}dicaAbrir(b,true);}
function dicaAbrir(b,fixo){dicaFechar();const bal=dicaBal(),txt=b.dataset.dica||'',tit=b.dataset.dicaT||'';
  bal.querySelector('.dica-t').textContent=tit;bal.querySelector('.dica-t').style.display=tit?'':'none';bal.querySelector('.dica-x').textContent=txt;
  const folha=ehMobile()&&txt.length>110;bal.classList.toggle('folha',folha);bal.hidden=false;bal.style.left=bal.style.top='';bal.style.width='';
  if(!folha){const r=b.getBoundingClientRect(),W=document.documentElement.clientWidth,bw=Math.min(300,W-24);bal.style.width=bw+'px';bal.style.left=Math.max(12,Math.min(r.left+r.width/2-bw/2,W-bw-12))+'px';
    const h=bal.offsetHeight;let top=r.bottom+8;if(top+h>innerHeight-12&&r.top-8-h>12)top=r.top-8-h;bal.style.top=Math.max(12,top)+'px';}
  b.setAttribute('aria-expanded','true');b.setAttribute('aria-describedby','dicaBal');DICA_AB={b,fixo};
  document.addEventListener('pointerdown',dicaFora,true);document.addEventListener('keydown',dicaTecla,true);window.addEventListener('scroll',dicaRola,true);window.addEventListener('resize',dicaRola);}
function dicaFechar(foco){const a=DICA_AB;clearTimeout(DICA_TM);DICA_AB=null;const bal=document.getElementById('dicaBal');if(bal)bal.hidden=true;
  document.removeEventListener('pointerdown',dicaFora,true);document.removeEventListener('keydown',dicaTecla,true);window.removeEventListener('scroll',dicaRola,true);window.removeEventListener('resize',dicaRola);
  if(a){a.b.setAttribute('aria-expanded','false');a.b.removeAttribute('aria-describedby');if(foco&&document.contains(a.b)){DICA_VOLTA=a.b;a.b.focus();DICA_VOLTA=null;}}}
function dicaFora(e){if(!DICA_AB)return;const t=e.target;if(t.closest&&(t.closest('#dicaBal')||t.closest('[data-dica]')===DICA_AB.b))return;dicaFechar();}
function dicaTecla(e){if(DICA_AB&&e.key==='Escape'){e.stopPropagation();e.preventDefault();dicaFechar(true);}}
function dicaRola(e){if(!DICA_AB)return;if(e&&e.target&&e.target.closest&&e.target.closest('#dicaBal'))return;dicaFechar();}
function ddFechar(){document.querySelectorAll('.dd.open').forEach(x=>x.classList.remove('open'));document.removeEventListener('click',ddFora);if(_topAdiado)topFitAgenda();}
/* Topo em tela média (#76): o título não encolhe. Se as ações não cabem numa linha, em ordem: (1) o caminho perde o meio,
   que repete o título; (2) os botões secundários, do fim para o começo, vão para o "⋯ Mais" da tela (ou um criado aqui);
   (3) só então o título ganha reticências. Roda quando o topo muda (ações, título, sino) e no resize, desfazendo tudo antes de medir.
   No celular não faz nada (lá as ações rolam numa faixa própria). Botão principal (btn-primary), campos e seletores nunca saem. */
let _topMov=[],_topDD=null,_topMO=null,_topRaf=0,_topAdiado=false;
function topFit(){
  const tb=document.querySelector('.topbar'),acts=document.getElementById('topActions');if(!tb||!acts)return;
  if(tb.querySelector('.dd.open')){_topAdiado=true;return;}   // não mexe com o menu aberto; refaz ao fechar (ddFechar)
  _topAdiado=false;
  if(_topMO)_topMO.disconnect();
  try{
    _topMov.forEach(m=>{if(m.pai.isConnected&&m.no.isConnected&&m.no.parentNode!==m.pai)m.pai.insertBefore(m.no,(m.prox&&m.prox.parentNode===m.pai)?m.prox:null);});
    _topMov=[];if(_topDD&&_topDD.isConnected)_topDD.remove();_topDD=null;
    tb.classList.remove('top-aperto','top-curto');
    if(ehMobile()||!acts.children.length)return;
    const estoura=()=>acts.scrollWidth>acts.clientWidth+1;
    if(!estoura())return;
    if(tb.querySelector('.rota-trilha .rt-mid')){tb.classList.add('top-curto');if(!estoura())return;}
    const c0=acts.firstElementChild,caixa=(acts.children.length===1&&c0.tagName==='DIV'&&!c0.classList.contains('dd'))?c0:acts;
    let dd=[...caixa.children].find(e=>e.classList.contains('dd'));
    const lista=[...caixa.children].filter(e=>e!==dd&&e.matches('button.btn,label.btn')&&!e.classList.contains('btn-primary')&&e.offsetParent);
    while(estoura()&&lista.length){
      if(!dd){caixa.insertAdjacentHTML('beforeend',ddMais(''));dd=caixa.lastElementChild;_topDD=dd;}
      const no=lista.pop(),menu=dd.querySelector('.dd-menu');
      _topMov.push({no,pai:caixa,prox:no.nextSibling});menu.insertBefore(no,menu.firstChild);
    }
    if(estoura())tb.classList.add('top-aperto');   // último recurso: o título ganha reticências, nunca some
  }finally{if(_topMO){_topMO.takeRecords();_topMO.observe(tb,{childList:true,subtree:true,characterData:true});}}
}
function topFitAgenda(){cancelAnimationFrame(_topRaf);_topRaf=requestAnimationFrame(topFit);}
function topFitIniciar(){const acts=document.getElementById('topActions');if(!acts||_topMO)return;
  _topMO=new MutationObserver(topFitAgenda);_topMO.observe(document.querySelector('.topbar'),{childList:true,subtree:true,characterData:true});
  window.addEventListener('resize',topFitAgenda);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(topFitAgenda);topFitAgenda();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',topFitIniciar);else topFitIniciar();
function bellToggle(){const pop=document.getElementById('bellPop');if(!pop)return;if(pop.style.display==='none'){pop.innerHTML=bellListaHTML(notifMinhas());pop.style.display='';setTimeout(()=>document.addEventListener('click',bellFora),0);}else{pop.style.display='none';document.removeEventListener('click',bellFora);}}
function bellFora(e){const w=document.getElementById('bellWrap');if(e.target&&!e.target.isConnected)return;   /* clique num item que a lista acabou de redesenhar não é "fora" */
  if(w&&!w.contains(e.target)){const pop=document.getElementById('bellPop');if(pop)pop.style.display='none';document.removeEventListener('click',bellFora);}}
function bellLerTodas(){const me=meuEmail();const aplica=()=>{notifMinhas().forEach(n=>{n.lidas=n.lidas||[];if(!n.lidas.includes(me))n.lidas.push(me);});save();bellRedesenha();};
  const pop=document.getElementById('bellPop');const sai=[];
  if(pop&&pop.style.display!=='none')sai.push(...pop.querySelectorAll('.ntf-it.nova'));
  if(current==='notificacoes'&&notifFiltro.sit==='nao')sai.push(...document.querySelectorAll('#view .ntf-it.nova'));
  if(!sai.length||!NTF_MOV){aplica();return;}
  sai.forEach((el,i)=>setTimeout(()=>ntfSome(el,1,()=>{}),i*45));setTimeout(aplica,sai.length*45+460);}
/* lida / não lida por notificação (e todas): mexe só no meu e-mail em n.lidas; a mesclagem de 3 vias respeita a remoção */
function bellRedesenha(){renderBell();const pop=document.getElementById('bellPop');if(pop&&pop.style.display!=='none')pop.innerHTML=bellListaHTML(notifMinhas());if(current==='notificacoes')viewNotificacoes();}
function bellVerTodas(){const pop=document.getElementById('bellPop');if(pop)pop.style.display='none';document.removeEventListener('click',bellFora);go('notificacoes');}
/* Página de notificações (#/notificacoes): todas as minhas, com filtro por situação e área. Vale para todo mundo (não depende de permissão de tela). */
let notifFiltro={sit:'todas',area:'',q:''};
function notifDiaRot(iso){const d=(iso||'').slice(0,10);if(!d)return '';const h=hojeISO();if(d===h)return 'Hoje';if(d===diasSoma(h,-1))return 'Ontem';return fmtDataBR(d);}
function notifListaFiltrada(){const ms=notifMinhas();const q=lmNorm(notifFiltro.q||'');
  return ms.filter(n=>(notifFiltro.sit!=='nao'||!notifLida(n))&&(!notifFiltro.area||notifArea(n)===notifFiltro.area)
    &&(!q||lmNorm([n.titulo,n.texto,n.por,notifDiaRot(n.criadoEm)].join(' ')).includes(q)));}
function notifListaInner(){const ms=notifMinhas();const lista=notifListaFiltrada();let dia='',h='';
  lista.forEach(n=>{const d=notifDiaRot(n.criadoEm);if(d!==dia){dia=d;h+=`<div class="ntf-dia">${esc(d)}</div>`;}h+=notifItemHTML(n);});
  return h||`<div class="bi" style="color:var(--soft);cursor:default;border-top:0">${!ms.length?'Nada por aqui.':notifFiltro.q?'Nenhuma notificação com “'+esc(notifFiltro.q)+'”.':'Nenhuma notificação neste filtro.'}</div>`;}
function notifListaPag(){const el=$('#ntf_lista');if(el)el.innerHTML=notifListaInner();const c=$('#ntf_qn');if(c)c.textContent=notifFiltro.q?notifListaFiltrada().length+' encontrada(s)':'';}
function viewNotificacoes(){const ms=notifMinhas();const areas=[...new Set(ms.map(notifArea))];
  const nNao=ms.filter(n=>!notifLida(n)).length;
  $('#topActions').innerHTML=ms.length?`<button class="btn btn-ghost" ${nNao<ms.length?'':'disabled'} onclick="bellDesmarcarTodas()"><span class="mob-hide">Marcar todas como não lidas</span><span class="mob-only">Todas não lidas</span></button><button class="btn btn-primary" ${nNao?'':'disabled'} onclick="bellLerTodas()"><span class="mob-hide">Marcar todas como lidas</span><span class="mob-only">Todas lidas</span></button>`:'';
  const pill=(on,txt,cb)=>`<button class="${on?'on':''}" onclick="${cb};viewNotificacoes()">${txt}</button>`;
  $('#view').innerHTML=`<div data-fixa="notificacoes" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><input class="input" id="ntf_q" type="search" placeholder="🔎 Buscar notificações" title="Busca no título, no texto, em quem enviou e na data" value="${esc(notifFiltro.q||'')}" oninput="notifFiltro.q=this.value;notifListaPag()" style="max-width:420px;flex:1 1 260px"><span id="ntf_qn" style="font-size:12px;color:var(--soft)"></span></div>
    <div class="pill-filter" style="margin-bottom:10px">${pill(notifFiltro.sit==='todas','Todas ('+ms.length+')',"notifFiltro.sit='todas'")}${pill(notifFiltro.sit==='nao','Não lidas ('+nNao+')',"notifFiltro.sit='nao'")}</div>
    ${areas.length>1?`<div class="pill-filter" style="margin-bottom:14px">${pill(!notifFiltro.area,'Todas as áreas',"notifFiltro.area=''")}${areas.map(a=>pill(notifFiltro.area===a,esc(NOTIF_AREAS[a]||(ROUTES[a]&&ROUTES[a].title)||a),`notifFiltro.area='${a}'`)).join('')}</div>`:''}
    <div class="card ntf-pag" id="ntf_lista">${notifListaInner()}</div>
    <div style="font-size:11.5px;color:var(--soft);margin-top:8px">O Flow guarda as últimas 200 notificações do restaurante; aqui aparecem as que são para você.</div>`;
  notifListaPag();}
function bellMarcar(id,lida,el,dir){const n=notifs().find(x=>x.id===id);if(!n)return;
  const aplica=()=>{const me=meuEmail();n.lidas=(n.lidas||[]).filter(e=>e!==me);if(lida)n.lidas.push(me);save();bellRedesenha();};
  if(el&&ntfSaiDaLista(el,lida)&&NTF_MOV){const sw=el.querySelector('.ntf-sw');if(sw)sw.classList.toggle('on',lida);el.classList.toggle('nova',!lida);setTimeout(()=>ntfSome(el,dir||1,aplica),el.style.transform?0:160);}
  else aplica();}
function bellDesmarcarTodas(){const me=meuEmail();notifMinhas().forEach(n=>{if((n.lidas||[]).includes(me))n.lidas=n.lidas.filter(e=>e!==me);});save();bellRedesenha();}
function bellAbrir(id){const n=notifs().find(x=>x.id===id);if(!n)return;const me=meuEmail();n.lidas=n.lidas||[];if(!n.lidas.includes(me)){n.lidas.push(me);save();}
  const pop=document.getElementById('bellPop');if(pop)pop.style.display='none';document.removeEventListener('click',bellFora);
  if(n.rota==='estoque'){estoqueTab=n.tab||'requisicoes';estReqSel=n.reqId||null;go('estoque');}else if(n.rota)go(n.rota);renderBell();}
/* puxa a nuvem quando outra sessão salvou (requisição nova, retorno, etc.). Só quando não há nada pendente aqui. */
let _pollT=null;
/* #85: o ouvinte de "voltou para a aba" é registrado uma vez só (antes, cada troca de organização somava mais um),
   e o cloudPoll não roda duas vezes ao mesmo tempo (dois downloads do dados gravando o DB em corrida). */
let _pollVisOuvinte=false,_pollRodando=false;
function iniciarPoll(){clearInterval(_pollT);_pollT=setInterval(cloudPoll,45000);
  if(!_pollVisOuvinte){_pollVisOuvinte=true;document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')cloudPoll();});}}
async function cloudPoll(){if(_pollRodando)return;_pollRodando=true;try{await cloudPollUma();}catch(e){}finally{_pollRodando=false;}}
async function cloudPollUma(){try{if(!CLOUD||!sb||!ORG||ADMIN_MODE||CLOUD_CONFLICT||SAVE_STATE!=='saved'||document.visibilityState!=='visible')return;const orgId=ORG.id;
    const {data,error}=await sb.from('organizacoes').select('atualizado_em').eq('id',ORG.id).maybeSingle();if(error||!data||!data.atualizado_em||data.atualizado_em===CLOUD_TS)return;
    if(SAVE_STATE!=='saved')return;const r=await sb.from('organizacoes').select('dados,atualizado_em').eq('id',ORG.id).maybeSingle();if(r.error||!r.data||!r.data.dados||!r.data.dados.insumos)return;
    if(!ORG||ORG.id!==orgId||SAVE_STATE!=='saved')return;   // trocou de organização (ou começou a salvar) enquanto baixava: não grava os dados da outra
    const antes=notifMinhas().filter(n=>!notifLida(n)).length;DB=r.data.dados;CLOUD_TS=r.data.atualizado_em;CLOUD_BASE=_cloneDB(DB);normData();renderBell();
    const novas=notifMinhas().filter(n=>!notifLida(n)).length;if(novas>antes){const n=notifMinhas()[0];toast('🔔 '+n.titulo,5000);}
    telaDepoisDaNuvem();}catch(e){}}
let CLOUD_TS=null, SAVE_STATE='idle', SAVE_RETRY=0, CLOUD_CONFLICT=false, CLOUD_BASE=null, _mergeHouve=false;
/* Gravação em voo (hotfix 14/12/2026). _DB_VER conta as mudanças (cada save() → pushCloud); _CLOUD_VOO impede dois
   cloudFlush ao mesmo tempo (o segundo vira _CLOUD_DE_NOVO e o primeiro grava de novo ao voltar); _CLOUD_TALVEZ guarda
   o que foi enviado nas gravações que caíram por erro de rede: elas podem ter chegado ao servidor (#391: uma lista curta,
   não um envio só, e uma marca de cada uma fica no aparelho para valer também depois de recarregar). */
let _DB_VER=0, _CLOUD_VOO=false, _CLOUD_DE_NOVO=false, _CLOUD_TALVEZ=[];
let IS_SUPER=false, MY_UID=null, MY_LIMITE=5, CONSULTORES=[], adminConsFiltro='';
let DONO_MODE=false, DONO_UNIDADES=[], DONO_EMAIL='', DONO_UID=null; // cliente que administra várias unidades (usa organizacoes.consultor_id, sem ser consultor)
function emptyDB(){return {insumos:{},fichas:{},fin:{regime:'simples',aliquota:6,impostoFixo:75,comissaoIfood:27,canais:[{id:'ifood',nome:'iFood',taxa:27,mix:0}],taxaCartao:2.5,custosFixos:[],provisoes:[],funcionarios:[],socios:[],meiosPagamento:[],fornecedores:[],contasBancarias:[],contasPagar:[],contasReceber:[]},fat:{lancado:0,mixIfood:0},cmvAlvo:30,equipe:[],conta:{restaurante:'',nome:'',email:'',telefone:'',cpf:'',nascimento:''},buffet:{precoVendaKg:'',cubas:[]},cmvRegistros:[]};}
// Dados de uma organização ao abrir. Antes, qualquer banco sem a chave `insumos` virava emptyDB() e o primeiro salvamento apagava o que integrações (Takeat, Suitable, Sefaz…) ou o admin (_projeto, _cadastro) já tinham gravado (Shekynah, 04/11/2026). Agora completa o padrão SEM perder nada do que existe.
function dbDaOrg(org){const d=org&&org.dados;if(!d||typeof d!=='object'||Array.isArray(d))return emptyDB();if(d.insumos)return d;const e=emptyDB();for(const k in d){if(k==='fin'&&d.fin&&typeof d.fin==='object'&&!Array.isArray(d.fin)){e.fin=Object.assign({},e.fin,d.fin);}else e[k]=d[k];}return e;}
/* ===== Gravação de chaves no JSON de outro restaurante (organizacoes.dados) =====
   ÚNICO caminho para quem troca ALGUMAS chaves do JSON de um restaurante que não é o aberto no app
   (painel admin, transferência entre unidades). Relê o dados inteiro, chama aplicar(dados) e grava só se
   ninguém gravou no meio (trava em atualizado_em); se alguém gravou, relê e tenta de novo. Sem a trava, o
   painel apagaria o que o dono salvou entre a leitura e a gravação.
   aplicar(dados): muda só o objeto recebido (roda de novo a cada tentativa, nada de efeito colateral fora dele);
     devolve false para não gravar.
   opts.chaves: chaves de 1º nível que, depois de gravar, são copiadas para a cópia parcial do painel (ADMIN_ORGS).
   Devolve o dados gravado; em erro, lança (a mensagem já vem em português quando é conflito).
   O cloudCommit (o app do cliente gravando o DB inteiro, com mesclagem em 3 vias) é outro caminho. */
const ORG_GRAVAR_TENTATIVAS=5;
async function orgDadosAplicar(orgId,aplicar,opts){opts=opts||{};
  for(let t=0;t<ORG_GRAVAR_TENTATIVAS;t++){
    const r=await sb.from('organizacoes').select('atualizado_em,dados').eq('id',orgId).single();if(r.error)throw r.error;
    const dados=(r.data&&r.data.dados)||{};if(aplicar(dados)===false)return dados;
    let q=sb.from('organizacoes').update({dados}).eq('id',orgId);if(r.data&&r.data.atualizado_em)q=q.eq('atualizado_em',r.data.atualizado_em);
    const w=await q.select('atualizado_em').maybeSingle();if(w.error)throw w.error;
    if(w.data){orgDadosCache(orgId,dados,opts.chaves);return dados;}}
  throw new Error('outra pessoa está salvando agora; tente de novo');}
function orgDadosCache(orgId,dados,chaves){if(!chaves||!chaves.length||typeof ADMIN_ORGS==='undefined')return;
  const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;o.dados=o.dados||{};
  chaves.forEach(k=>{if(k in dados)o.dados[k]=dados[k];else delete o.dados[k];});}
function localBackupKey(){return 'flow_bkp_'+((ORG&&ORG.id)||'x');}
function localBackupBaseKey(){return 'flow_bkp_base_'+((ORG&&ORG.id)||'x');}
/* Cópia pendente de OUTRA sessão (31/12/2026). Antes havia uma cópia só: quem tocava em "Agora não" e lançava outra coisa
   (ou qualquer gravação automática logo ao entrar) sobrescrevia o que ainda não tinha chegado à nuvem, e a gravação boa
   seguinte apagava tudo. Agora cada cópia leva no começo do texto o sid de quem a gravou (a sessão: cada entrada num
   restaurante, em cada aba). Antes de gravar a minha, a que não é minha é estacionada (cópia, base e marcas de envio em
   dúvida) numa vaga própria, a chave de sempre + '#' + sid do dono, e só sai por decisão da pessoa (sincronizar ou
   descartar), por não trazer nada além da nuvem, ou pela própria sessão que a gravou, quando ela consegue salvar. */
let _bkpSidOrg=null,_bkpSidAtual='',_bkpAdotada=''; // adotada: a vaga que "Sincronizar" já trouxe para o DB; sai quando a minha cópia (ou a nuvem) já a leva
function bkpSid(){if(_bkpSidOrg!==ORG||!_bkpSidAtual){_bkpSidOrg=ORG;_bkpAdotada='';_bkpBaseTs=null;_bkpSidAtual=Math.random().toString(36).slice(2,10)||'s';}return _bkpSidAtual;}
function bkpDono(){let t=null;try{t=localStorage.getItem(localBackupKey());}catch(e){}   // null = não há cópia; 'antiga' = de antes do sid
  if(!t)return null;const m=/^\{"v":\d,"sid":"(\w+)"/.exec(t.slice(0,60));return m?m[1]:'antiga';}
function bkpChaves(vaga){return [localBackupKey()+vaga,localBackupBaseKey()+vaga,localBackupTalvezKey()+vaga];}
function bkpApagar(vaga){bkpChaves(vaga).forEach(k=>{try{localStorage.removeItem(k);}catch(e){}});}
function bkpVagas(){const p=localBackupKey()+'#';try{return Object.keys(localStorage).filter(k=>k.startsWith(p)).map(k=>k.slice(p.length-1)).sort();}catch(e){return [];}}
function bkpEstacionar(){ // true = a chave de sempre está livre para a minha cópia
  const dono=bkpDono(),meu=bkpSid();if(dono===null||dono===meu)return true;
  const de=bkpChaves(''),para=bkpChaves('#'+dono),txt=[];
  try{de.forEach((k,i)=>{txt[i]=localStorage.getItem(k);});
    de.concat(para).forEach(k=>localStorage.removeItem(k));               // tira antes de pôr: as duas juntas não cabem
    para.forEach((k,i)=>{if(txt[i]!=null)localStorage.setItem(k,txt[i]);});
    _bkpBaseTs=null;return true;}
  catch(e){para.forEach(k=>{try{localStorage.removeItem(k);}catch(_){}});  // não coube: volta como estava
    de.forEach((k,i)=>{try{if(txt[i]!=null)localStorage.setItem(k,txt[i]);}catch(_){}});return false;}}
function bkpAdotadaSoltar(){if(_bkpAdotada){bkpApagar(_bkpAdotada);_bkpAdotada='';}}
/* Cópia no aparelho do que ainda não chegou à nuvem (#255). Guarda também a BASE: a versão da nuvem de onde estas
   mudanças partiram (CLOUD_BASE, com o atualizado_em dela). É ela que permite juntar depois sem desfazer nada
   (restaurarBackup → merge3). A base fica numa chave própria e só é regravada quando muda; sem espaço para ela,
   fica só o atualizado_em, e a cópia só se junta se a nuvem não mudou desde então. */
let _bkpBaseTs=null;
let _bkpSemEspaco=false,_bkpAvisou=false,_bkpFalha=null; // a falha fica na memória: com o armazenamento cheio, nem ela caberia nele
const BKP_MSG_SEM_ESPACO='Este aparelho está sem espaço para a cópia de segurança local. Mantenha a internet ligada até aparecer Salvo.';
function bkpSemEspaco(kb,baseDescartada){ // #377: a cópia não coube nem sem a base → avisa 1x por sessão e deixa registro
  _bkpSemEspaco=true;
  _bkpFalha={kb,baseDescartada:!!(baseDescartada||(_bkpFalha&&_bkpFalha.baseDescartada)),quando:new Date().toISOString()};
  if(!_bkpAvisou){_bkpAvisou=true;try{toast(BKP_MSG_SEM_ESPACO);}catch(_){}}
}
/* Cópia compactada (18/12/2026): o localStorage guarda ~5 milhões de caracteres por site, somadas todas as chaves, e
   restaurante com um ano de livro de estoque já passa disso. Enquanto a cópia normal cabe, ela continua gravada NA
   HORA (síncrona: está no aparelho quando o save() volta, mesmo se a aba congelar em seguida); só a base que não coube
   vai compactada depois. Quando a cópia normal não cabe, a cópia e a base passam a ir compactadas em gzip
   (CompressionStream, nativo do navegador; o JSON cai para ~1/10), como {v:3,z:'<base64>'}, a cópia primeiro. A
   compactação é assíncrona: as chaves e a organização são fixadas antes de compactar (trocar de restaurante no meio
   descarta a escrita), _bkpSeq descarta a escrita que um bkpLimpar (gravação boa) deixou sem sentido e _bkpZVoo junta
   as chamadas seguidas numa só. Navegador sem CompressionStream continua no aviso "sem espaço" de antes. */
let _bkpSeq=0,_bkpZ=false,_bkpZVoo=false,_bkpZDeNovo=false;
function _bkpZPode(){return typeof CompressionStream==='function'&&typeof DecompressionStream==='function'&&typeof Blob==='function'&&typeof Response==='function';}
async function _bkpGz(s){const u=new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let b='';for(let i=0;i<u.length;i+=0x8000)b+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(b);}
async function _bkpGunz(b64){const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();}
async function _bkpAbrir(txt){ // texto da chave → objeto, compactado ou não; null se não der para ler
  if(!txt)return null;let o=null;try{o=JSON.parse(txt);}catch(e){return null;}
  if(o&&o.v===3&&typeof o.z==='string'){try{o=JSON.parse(await _bkpGunz(o.z));}catch(e){return null;}}
  return o;}
function bkpGravarZ(){ // compacta (a cópia, no modo _bkpZ, e) a base do DB atual; chamadas seguidas viram uma volta a mais
  if(_bkpZVoo){_bkpZDeNovo=true;return;}
  _bkpZVoo=true;
  (async()=>{try{do{_bkpZDeNovo=false;await _bkpZUma();}while(_bkpZDeNovo);}catch(e){}finally{_bkpZVoo=false;}})();}
async function _bkpZUma(){
  if(!ORG)return;
  const seq=_bkpSeq,org=ORG.id,kC=localBackupKey(),kB=localBackupBaseKey(),baseTs=CLOUD_TS||null;
  const sid=bkpSid(),vale=()=>seq===_bkpSeq&&ORG&&ORG.id===org&&bkpSid()===sid;   // nem bkpLimpar, nem troca de restaurante no meio
  if(_bkpZ){
    const copia=JSON.stringify({v:2,dados:DB,ts:Date.now(),baseTs});
    let z;try{z=await _bkpGz(copia);}catch(e){if(vale()){bkpSemEspaco(Math.round(copia.length/1024),false);setSaveStatus(SAVE_STATE);}return;}
    if(!vale())return;
    if(!bkpEstacionar()){bkpSemEspaco(Math.round(z.length/1024),false);setSaveStatus(SAVE_STATE);return;}
    try{localStorage.setItem(kC,JSON.stringify({v:3,sid,z}));bkpAdotadaSoltar();if(_bkpSemEspaco){_bkpSemEspaco=false;setSaveStatus(SAVE_STATE);}}
    catch(e){let tinhaBase=false;try{tinhaBase=localStorage.getItem(kB)!=null;localStorage.removeItem(kB);}catch(_){}
      _bkpBaseTs='sem-espaco:'+baseTs;
      try{localStorage.setItem(kC,JSON.stringify({v:3,sid,z}));bkpAdotadaSoltar();if(_bkpSemEspaco){_bkpSemEspaco=false;setSaveStatus(SAVE_STATE);}}
      catch(_){bkpSemEspaco(Math.round(z.length/1024),tinhaBase);setSaveStatus(SAVE_STATE);}return;}}
  // a base: só quando mudou (com a cópia já no aparelho)
  if(!CLOUD_BASE||_bkpBaseTs===baseTs||_bkpBaseTs==='sem-espaco-z:'+baseTs)return;
  let zb;try{zb=await _bkpGz(JSON.stringify({baseTs,base:CLOUD_BASE}));}catch(e){return;}
  if(!vale()||(CLOUD_TS||null)!==baseTs)return;   // a base andou enquanto compactava: a próxima volta grava a nova
  try{localStorage.setItem(kB,JSON.stringify({v:3,z:zb}));_bkpBaseTs=baseTs;}
  catch(e){try{localStorage.removeItem(kB);}catch(_){}_bkpBaseTs='sem-espaco-z:'+baseTs;}}
function bkpGravar(){ // a cópia vem primeiro: faltando espaço, a base cede o lugar a ela
  if(!bkpEstacionar()){bkpSemEspaco(0,false);setSaveStatus(SAVE_STATE);return;}   // nunca por cima da cópia pendente de outra sessão
  if(_bkpZ){bkpGravarZ();return;}
  const baseTs=CLOUD_TS||null,copia=JSON.stringify({v:2,sid:bkpSid(),dados:DB,ts:Date.now(),baseTs});
  try{localStorage.setItem(localBackupKey(),copia);bkpAdotadaSoltar();if(_bkpSemEspaco){_bkpSemEspaco=false;setSaveStatus(SAVE_STATE);}}
  catch(e){let tinhaBase=false;try{tinhaBase=localStorage.getItem(localBackupBaseKey())!=null;localStorage.removeItem(localBackupBaseKey());_bkpBaseTs=null;localStorage.setItem(localBackupKey(),copia);bkpAdotadaSoltar();if(_bkpSemEspaco){_bkpSemEspaco=false;setSaveStatus(SAVE_STATE);}}
    catch(_){if(_bkpZPode()){_bkpZ=true;bkpGravarZ();return;}   // nem sem a base coube: daqui em diante vai compactada
      bkpSemEspaco(Math.round(copia.length/1024),tinhaBase);setSaveStatus(SAVE_STATE);return;}
    if(_bkpZPode()){bkpGravarZ();return;}                     // a cópia coube sem a base: a base vai compactada
    _bkpBaseTs='sem-espaco:'+baseTs;return;}
  if(CLOUD_BASE&&_bkpBaseTs!==baseTs&&_bkpBaseTs!=='sem-espaco:'+baseTs&&_bkpBaseTs!=='sem-espaco-z:'+baseTs){
    try{localStorage.setItem(localBackupBaseKey(),JSON.stringify({baseTs,base:CLOUD_BASE}));_bkpBaseTs=baseTs;}
    catch(e){try{localStorage.removeItem(localBackupBaseKey());}catch(_){}
      if(_bkpZPode())bkpGravarZ();else _bkpBaseTs='sem-espaco:'+baseTs;}}
}
function bkpLimpar(){ // a MINHA cópia já está na nuvem (ou foi descartada); a pendente de outra sessão fica
  _bkpSeq++;_bkpZDeNovo=false;const meu=bkpSid(),dono=bkpDono();
  if(dono===null||dono===meu)bkpApagar('');
  bkpApagar('#'+meu);bkpAdotadaSoltar();_bkpBaseTs=null;}   // '#'+meu: outra aba estacionou a minha enquanto eu tentava salvar
async function bkpLer(vaga){vaga=vaga||''; // → {dados,ts,baseTs,base?,talvez?} ou null; a base só vale se for a mesma de onde a cópia partiu
  let bkp=null,b=null;try{bkp=await _bkpAbrir(localStorage.getItem(localBackupKey()+vaga));}catch(e){}
  if(!bkp||!bkp.dados)return null;
  try{b=await _bkpAbrir(localStorage.getItem(localBackupBaseKey()+vaga));}catch(e){}
  if(b&&b.base&&bkp.baseTs&&b.baseTs===bkp.baseTs)bkp.base=b.base;
  const tv=talvezMarcas(vaga);if(tv.length)bkp.talvez=tv;
  return bkp;}
/* Gravações em dúvida (#391): enviadas, mas a resposta não voltou (erro de rede). Podem ter chegado ao servidor.
   Na memória fica o que foi enviado (as 3 últimas), para o cloudCommit reconhecer a própria gravação ao reler a nuvem;
   no aparelho fica só uma marca de cada (hash do JSON com as chaves em ordem, porque o Postgres devolve o jsonb
   reordenado), para o "Sincronizar alterações" reconhecer depois de recarregar. Só existe depois de uma falha: sem falha,
   nada disso é calculado nem gravado. */
const TALVEZ_MAX=3;
function localBackupTalvezKey(){return 'flow_bkp_talvez_'+((ORG&&ORG.id)||'x');}
function _hashDado(v){ // cyrb53 sobre o JSON canônico (chaves ordenadas; undefined some, como no JSON.stringify)
  const canon=x=>{if(x===null||typeof x!=='object')return x===undefined?undefined:JSON.stringify(x);
    if(Array.isArray(x))return '['+x.map(e=>{const c=canon(e);return c===undefined?'null':c;}).join(',')+']';
    const p=[];Object.keys(x).sort().forEach(k=>{const c=canon(x[k]);if(c!==undefined)p.push(JSON.stringify(k)+':'+c);});return '{'+p.join(',')+'}';};
  const s=canon(v)||'';let h1=0xdeadbeef,h2=0x41c6ce57;
  for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677);}
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
  h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
  return (h2>>>0).toString(36)+'-'+(h1>>>0).toString(36)+'-'+s.length.toString(36);}
function talvezMarcas(vaga){try{const l=JSON.parse(localStorage.getItem(localBackupTalvezKey()+(vaga||'')));return Array.isArray(l)?l:[];}catch(e){return [];}}
function talvezAnotar(enviado){
  _CLOUD_TALVEZ=_CLOUD_TALVEZ.concat([enviado]).slice(-TALVEZ_MAX);
  try{localStorage.setItem(localBackupTalvezKey(),JSON.stringify(talvezMarcas().concat([_hashDado(enviado)]).slice(-TALVEZ_MAX)));}catch(e){}}
function talvezAchar(nuvem){return _CLOUD_TALVEZ.find(t=>_igualDado(nuvem,t))||null;}
function talvezZerar(){_CLOUD_TALVEZ=[];try{localStorage.removeItem(localBackupTalvezKey());}catch(e){}}
function setSaveStatus(state){
  SAVE_STATE=state;const el=document.getElementById('saveStatus');if(!el)return;
  if(!CLOUD){el.style.display='none';return;}
  const hhmm=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');};
  const map={
    pending:['●','Salvando…','var(--soft)'],
    saving:['●','Salvando…','var(--soft)'],
    saved:['✓','Salvo '+hhmm(),'var(--green)'],
    error:['⚠',(typeof _SALVAR_ESTOUROU!=='undefined'&&_SALVAR_ESTOUROU&&typeof SALVAR_MSG_LIMITE!=='undefined')?SALVAR_MSG_LIMITE:'Sem conexão · salvo neste aparelho','var(--amber)'],
    conflict:['⚠','Conflito — não foi salvo','var(--red)']
  };
  const m=(map[state]||map.saved).slice();
  if(_bkpSemEspaco&&(state==='pending'||state==='saving'||state==='error')){m[0]='⚠';const estreito=typeof innerWidth!=='undefined'&&innerWidth<=640; // celular: o topo não cabe a frase inteira; texto curto e o toque mostra o aviso
    m[1]=estreito?'Sem espaço':(state==='error'?'Sem conexão · sem espaço para a cópia local':'Salvando… sem espaço para a cópia local');m[2]='var(--amber)';}
  const avisoEspaco=_bkpSemEspaco&&state!=='saved';
  el.title=avisoEspaco?BKP_MSG_SEM_ESPACO:'';
  el.onclick=avisoEspaco?()=>{try{toast(BKP_MSG_SEM_ESPACO);}catch(_){}}:null; // no toque não há title: tocar mostra o aviso de novo
  el.style.cursor=avisoEspaco?'pointer':'';
  el.style.display='inline-flex';el.style.color=m[2];
  el.innerHTML='<span style="font-size:13px">'+m[0]+'</span> '+m[1];
}
function pushCloud(){
  _DB_VER++;
  if(!CLOUD||!sb||!ORG)return;
  // backup local IMEDIATO: sobrevive a reload mesmo se a nuvem falhar
  bkpGravar();
  if(CLOUD_CONFLICT){setSaveStatus('conflict');return;} // aguarda decisão do usuário
  clearTimeout(window._cloudT);setSaveStatus('pending');
  window._cloudT=setTimeout(cloudFlush,800);
}
