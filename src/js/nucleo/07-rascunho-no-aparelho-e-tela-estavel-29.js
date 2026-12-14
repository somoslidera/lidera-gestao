/* ===== Rascunho no aparelho e tela estável (29/11/2026) =====
   1) Rascunho: nota, movimentação, transferência, produção, contagem física e baixa por vendas ficam guardados
      no aparelho (localStorage) a cada 2 s e ao sair da tela. Se o celular recarregar a página, o Flow oferece
      "Continuar" ou "Descartar". Chave por restaurante e por usuário; some ao lançar, ao Cancelar ou depois de 7 dias.
   2) Tela estável: quando outra pessoa salva e esta pessoa está no meio de um lançamento ou contagem, o Flow não
      redesenha a tela; mostra "Há novidades de outra pessoa · Atualizar". Sem nada em andamento, redesenha
      mantendo a posição da rolagem. */
const RASC_DIAS=7, RASC_PREFIXO='flow_rasc:';
const RASC_FEM={nota:false,mov:true,transf:true,prod:false,cont:true,venda:true,op:true};
const RASC_NOMES={nota:'Lançamento de nota',mov:'Movimentação de estoque',transf:'Transferência entre estoques',prod:'Registro de produção',cont:'Contagem física',venda:'Baixa por vendas',op:'Ordem de produção'};
function rascUsuario(){try{return (typeof PERFIL!=='undefined'&&PERFIL&&(PERFIL.id||PERFIL.email))||(typeof MY_UID!=='undefined'&&MY_UID)||'local';}catch(e){return 'local';}}
function rascOrg(){try{return (typeof ORG!=='undefined'&&ORG&&ORG.id)||'demo';}catch(e){return 'demo';}}
function rascChave(t){return RASC_PREFIXO+rascOrg()+':'+rascUsuario()+':'+t;}
function rascLer(t){try{const r=JSON.parse(localStorage.getItem(rascChave(t))||'null');if(!r||!r.v)return null;if(Date.now()-(+r.ts||0)>RASC_DIAS*864e5){localStorage.removeItem(rascChave(t));return null;}return r;}catch(e){return null;}}
function rascLimpar(t){try{localStorage.removeItem(rascChave(t));}catch(e){}RASC_ULT[t]='';document.querySelectorAll('[id="rascBar_'+t+'"]').forEach(b=>b.remove());}
function rascNaoTerminado(t){return RASC_NOMES[t]+(RASC_FEM[t]?' não terminada':' não terminado');}
const RASC_ULT={};
function rascPreenchido(v){return v!=null&&String(v).trim()!==''&&String(v).trim()!=='0';}
/* o que vale guardar de cada tela (null = nada digitado) */
function rascEstado(t){try{
  if(t==='nota'){if(typeof lmEdit!=='undefined'&&lmEdit)return null;if(!document.getElementById('lm_obs'))return null;
    const linhas=(lancDraft||[]).filter(r=>rascPreenchido(r.desc)||rascPreenchido(r.vunStr)||+r.vun>0||rascPreenchido(r.nf)||rascPreenchido(r.fornecedor)||rascPreenchido(r.insumoId));
    if(!linhas.length&&!rascPreenchido(lmObs))return null;
    return {lancDraft:JSON.parse(JSON.stringify(lancDraft)),lmObs,lmPagtoModo,lmTipoNota,lmNfe,lmTrocaSaida:(typeof lmTrocaSaida!=='undefined'?lmTrocaSaida:true),lmTipoDet:(typeof lmTipoDet!=='undefined'?lmTipoDet:null)};}
  if(t==='mov'){if(!estMovDraft)return null;if(document.getElementById('em_linhas'))estMovLer();
    if(!(estMovDraft.itens||[]).some(x=>rascPreenchido(x.q)||rascPreenchido(x.insumoId)||rascPreenchido(x.nome)))return null;return JSON.parse(JSON.stringify(estMovDraft));}
  if(t==='transf'){if(!estTransfDraft)return null;if(document.getElementById('tr_linhas'))estTransfLer();
    if(!(estTransfDraft.itens||[]).some(x=>rascPreenchido(x.q)||rascPreenchido(x.insumoId)||rascPreenchido(x.nome)))return null;return JSON.parse(JSON.stringify(estTransfDraft));}
  if(t==='prod'){if(!estProdDraft||!document.getElementById('pr_qtd'))return null;return JSON.parse(JSON.stringify(estProdDraft));}
  if(t==='op'){if(!opRasc||!(opRasc.itens||[]).length)return null;return JSON.parse(JSON.stringify(opRasc));}
  if(t==='cont'){if(!estContDraft||!Object.values(estContDraft.vals||{}).some(rascPreenchido))return null;return Object.assign(JSON.parse(JSON.stringify(estContDraft)),{_filtro:estContFiltro});}
  if(t==='venda'){if(!estVendaDraft||!Object.values(estVendaDraft.itens||{}).some(rascPreenchido))return null;return JSON.parse(JSON.stringify(estVendaDraft));}
}catch(e){}return null;}
function rascResumo(t,v){try{
  if(t==='nota'){const ls=(v.lancDraft||[]).filter(r=>rascPreenchido(r.desc)||+r.vun>0);const f=(v.lancDraft||[]).map(r=>r.fornecedor).find(rascPreenchido);const nf=(v.lancDraft||[]).map(r=>r.nf).find(rascPreenchido);
    return [ls.length+(ls.length===1?' item':' itens'),f?esc(f):'',nf?'NF '+esc(nf):''].filter(Boolean).join(' · ');}
  if(t==='mov'||t==='transf'){const n=(v.itens||[]).filter(x=>rascPreenchido(x.q)).length;return n+(n===1?' produto':' produtos');}
  if(t==='prod'){const s=DB.insumos[v.subId];return s?esc(s.nome):'';}
  if(t==='op'){const n=(v.itens||[]).length;return n+(n===1?' preparado':' preparados');}
  if(t==='cont'){const n=Object.values(v.vals||{}).filter(rascPreenchido).length;return n+(n===1?' produto contado':' produtos contados');}
  if(t==='venda'){const n=Object.values(v.itens||{}).filter(rascPreenchido).length;return n+(n===1?' prato':' pratos');}
}catch(e){}return '';}
function rascQuando(ts){const d=new Date(+ts||Date.now());const hoje=new Date();const p=n=>String(n).padStart(2,'0');
  const dia=d.toDateString()===hoje.toDateString()?'hoje':p(d.getDate())+'/'+p(d.getMonth()+1);return dia+' às '+p(d.getHours())+'h'+p(d.getMinutes());}
/* grava (nunca apaga aqui: apagar é só ao lançar, Cancelar ou Descartar) */
function rascTick(){for(const t of Object.keys(RASC_NOMES)){const v=rascEstado(t);if(!v){if((t==='cont'||t==='venda')&&RASC_ULT[t])rascLimpar(t);continue;}const j=JSON.stringify(v);if(j===RASC_ULT[t])continue;
  try{localStorage.setItem(rascChave(t),JSON.stringify({ts:Date.now(),v}));RASC_ULT[t]=j;}catch(e){}}}
setInterval(rascTick,2000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')rascTick();});
window.addEventListener('pagehide',rascTick);
/* barra "Continuar / Descartar" dentro da tela que abriu */
function rascBarHTML(t,r){return `<div class="rasc-bar no-print" id="rascBar_${t}"><div class="rasc-t"><b>${rascNaoTerminado(t)}</b><span>${rascQuando(r.ts)}${rascResumo(t,r.v)?' · '+rascResumo(t,r.v):''}</span></div><div class="rasc-b"><button class="btn btn-ghost btn-sm" onclick="rascLimpar('${t}')">Descartar</button><button class="btn btn-primary btn-sm" onclick="rascContinuar('${t}')">Continuar</button></div></div>`;}
function rascOferecerModal(t){const ab=document.getElementById('rascAviso');if(ab)ab.remove();const r=rascLer(t);if(!r)return;const m=document.querySelector('#modalRoot .modal');if(!m||m.querySelector('[id="rascBar_'+t+'"]'))return;
  const head=m.querySelector('.modal-head');const div=document.createElement('div');div.innerHTML=rascBarHTML(t,r);const el=div.firstElementChild;
  if(head&&head.nextSibling)head.parentNode.insertBefore(el,head.nextSibling);else m.prepend(el);}
function rascContinuar(t){const r=rascLer(t);if(!r)return toast('O rascunho não está mais neste aparelho');const v=r.v;const ab=document.getElementById('rascAviso');if(ab)ab.remove();
  if(t==='nota'){if(current!=='financeiro'){finTab='lanc';go('financeiro');}lancDraft=v.lancDraft||[lmBlank()];lmEdit=null;lmObs=v.lmObs||'';lmPagtoModo=v.lmPagtoModo||lmPagtoModo;lmTipoNota=v.lmTipoNota||'compra';lmNfe=v.lmNfe||null;
    if(typeof lmTrocaSaida!=='undefined')lmTrocaSaida=v.lmTrocaSaida!==false;if(typeof lmTipoDet!=='undefined')lmTipoDet=v.lmTipoDet||null;closeModal();lancarModal(true);}
  else if(t==='mov'){if(current!=='estoque')go('estoque');closeModal();estMovDraft=v;estMovModal(v.tipo||'saida','',true);}
  else if(t==='transf'){if(current!=='estoque')go('estoque');closeModal();estTransfDraft=v;estTransfModal();}
  else if(t==='prod'){if(current!=='estoque')go('estoque');closeModal();estProdDraft=v;estProducaoModal(v.subId);}
  else if(t==='op'){closeModal();estoqueTab='producao';prodAba='ordens';if(current!=='estoque')go('estoque');else viewEstoque();opRasc=Object.assign(v,{_novo:true});opEditar(v.id);}
  else if(t==='cont'){closeModal();estContFiltro=v._filtro||estContFiltro;delete v._filtro;estContDraft=v;estoqueTab='contar';go('estoque');estContagemNova();}
  else if(t==='venda'){closeModal();estVendaDraft=v;estoqueTab='vendas';go('estoque');}
  RASC_ULT[t]='';document.querySelectorAll('[id="rascBar_'+t+'"]').forEach(b=>b.remove());toast('Rascunho recuperado');}
/* ganchos: oferecer ao abrir cada tela de lançamento do zero */
(function(){
  const _lanc=lancarModal;lancarModal=function(manter){const r=_lanc.apply(this,arguments);if(!manter&&!lmEdit&&!lmNfe)rascOferecerModal('nota');return r;};
  const _mov=estMovModal;estMovModal=function(tipo,insId,manter){const novo=!(manter&&estMovDraft);const r=_mov.apply(this,arguments);if(novo)rascOferecerModal('mov');return r;};
  const _tr=estTransfModal;estTransfModal=function(insId,preset){const novo=!estTransfDraft||!!preset;const r=_tr.apply(this,arguments);if(novo)rascOferecerModal('transf');return r;};
  const _pr=estProducaoModal;estProducaoModal=function(subId){const novo=!estProdDraft;const r=_pr.apply(this,arguments);if(novo)rascOferecerModal('prod');return r;};
  const _cn=estContagemNova;estContagemNova=function(){const vazio=!estContDraft||!Object.values(estContDraft.vals||{}).some(rascPreenchido);const r=_cn.apply(this,arguments);if(vazio)rascOferecerModal('cont');return r;};
  const _ct=estContarHTML;estContarHTML=function(){const vazio=!estContDraft||!Object.values(estContDraft.vals||{}).some(rascPreenchido);let h=_ct.apply(this,arguments);const r=vazio?rascLer('cont'):null;
    if(r){const tabs=estTabsHTML();h=h.startsWith(tabs)?tabs+rascBarHTML('cont',r)+h.slice(tabs.length):rascBarHTML('cont',r)+h;}return h;};
  const _vd=estVendasHTML;estVendasHTML=function(){const vazio=!estVendaDraft||!Object.values(estVendaDraft.itens||{}).some(rascPreenchido);let h=_vd.apply(this,arguments);const r=vazio?rascLer('venda'):null;
    if(r){const tabs=estTabsHTML();h=h.startsWith(tabs)?tabs+rascBarHTML('venda',r)+h.slice(tabs.length):rascBarHTML('venda',r)+h;}return h;};
})();
/* ao abrir o Flow (inclusive depois de o celular recarregar): avisa se há algo não terminado */
let RASC_AVISADO=false;
function rascAvisoInicial(){if(RASC_AVISADO)return;try{const local=/[?&]demo/.test(location.search)||(typeof CLOUD!=='undefined'&&!CLOUD);if(!local&&(typeof ORG==='undefined'||!ORG))return;if(!document.querySelector('#view')||!document.querySelector('#view').children.length)return;}catch(e){return;}
  RASC_AVISADO=true;
  const tem=Object.keys(RASC_NOMES).map(t=>({t,r:rascLer(t)})).filter(x=>x.r).sort((a,b)=>b.r.ts-a.r.ts);if(!tem.length)return;const x=tem[0];
  const d=document.createElement('div');d.id='rascAviso';d.className='rasc-aviso no-print';
  d.innerHTML=`<div><b>${rascNaoTerminado(x.t)}</b><span>${rascQuando(x.r.ts)}${rascResumo(x.t,x.r.v)?' · '+rascResumo(x.t,x.r.v):''}${tem.length>1?' · e mais '+(tem.length-1):''}</span></div><button class="btn btn-primary btn-sm" onclick="rascContinuar('${x.t}')">Continuar</button><button class="rasc-x" aria-label="Fechar" onclick="this.parentElement.remove()">×</button>`;
  document.body.appendChild(d);setTimeout(()=>{const a=document.getElementById('rascAviso');if(a)a.remove();},20000);}
setInterval(rascAvisoInicial,1500);
/* limpeza dos rascunhos vencidos */
try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith(RASC_PREFIXO)){try{const r=JSON.parse(localStorage.getItem(k));if(!r||Date.now()-(+r.ts||0)>RASC_DIAS*864e5)localStorage.removeItem(k);}catch(e){localStorage.removeItem(k);}}}}catch(e){}

/* ----- tela estável quando outra pessoa salva ----- */
function telaEmAndamento(){try{
  if(document.querySelector('#modalRoot .modal'))return true;
  const a=document.activeElement;const v=document.getElementById('view');
  if(a&&v&&v.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return true;
  if(current==='estoque'){
    if(estoqueTab==='contar'&&estContDraft&&Object.values(estContDraft.vals||{}).some(rascPreenchido))return true;
    if(estoqueTab==='vendas'&&estVendaDraft&&Object.values(estVendaDraft.itens||{}).some(rascPreenchido))return true;}
}catch(e){}return false;}
function telaRedesenhar(){const ab=document.getElementById('novAtualizar');if(ab)ab.remove();if(!ROUTES[current])return;
  const se=document.scrollingElement||document.documentElement;const ct=document.querySelector('.content');const y1=se?se.scrollTop:0,y2=ct?ct.scrollTop:0;
  ROUTES[current].render();
  try{if(se)se.scrollTop=y1;const c2=document.querySelector('.content');if(c2)c2.scrollTop=y2;}catch(e){}}
function telaAvisoNovidades(){if(document.getElementById('novAtualizar'))return;const d=document.createElement('div');d.id='novAtualizar';d.className='rasc-aviso no-print';
  d.innerHTML=`<div><b>Há novidades de outra pessoa da equipe</b><span>Termine o que está fazendo e atualize quando quiser.</span></div><button class="btn btn-primary btn-sm" onclick="telaRedesenhar()">Atualizar</button><button class="rasc-x" aria-label="Fechar" onclick="this.parentElement.remove()">×</button>`;
  document.body.appendChild(d);}
/* chamada pelo cloudPoll depois de trazer os dados novos */
function telaDepoisDaNuvem(){if(!ROUTES[current]||!['estoque','dashboard'].includes(current))return;if(document.querySelector('#modalRoot .modal'))return;
  if(telaEmAndamento())telaAvisoNovidades();else telaRedesenhar();}

bootApp();
