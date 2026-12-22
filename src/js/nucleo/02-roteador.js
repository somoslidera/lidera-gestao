/* ===================== ROTEADOR ===================== */
const ROUTES={
  dashboard:{title:'Dashboard',render:viewDashboard},
  insumos:{title:'Produtos',render:viewInsumos},
  fichas:{title:'Fichas Técnicas',render:viewFichas},
  estoque:{title:'Estoque & Compras',render:viewEstoque},
  checklists:{title:'Checklists',render:viewChecklists},
  engenharia:{title:'Engenharia de Menu',render:viewEngenharia},
  cmv:{title:'Controle de CMV',render:viewCMV},
  desperdicio:{title:'Controle de Desperdícios',render:viewDesperdicio},
  buffet:{title:'Mapa do Buffet',render:viewBuffet},
  faturamento:{title:'Faturamento',render:viewFaturamento},
  dre:{title:'DRE',render:viewDRE},
  financeiro:{title:'Financeiro',render:viewFinanceiro},
  folha:{title:'Folha de Pagamento',render:viewFolha},
  cargos:{title:'Descrições de Cargos',render:viewCargos},
  pops:{title:'POPs · Procedimentos',render:viewPops},
  formacao:{title:'Formação em Gestão',render:viewFormacao},
  mapa:{title:'Plano de Guerra',render:viewMapa},
  equipe:{title:'Equipe',render:viewEquipe},
  conta:{title:'Configurações',render:viewConta},
  notificacoes:{title:'Notificações',render:viewNotificacoes},
};
let current='dashboard';
function go(route,_modo){let modo=_modo||'push';const naTela=rotaTelaVisivel();   // login/painel por cima (ex.: resize na tela de login): não mexe no endereço nem no pendente
  if(naTela&&ROTA_PEND){const a=ROTA_PEND.alvo;ROTA_PEND=null;modo='replace';if(a){rotaAplicaAba(a);route=a.rota;}}   // 1ª tela depois do login: a do endereço, se houver
  if(route==='dre'){finTab='dre';route=(MEMBRO_PERMS&&!MEMBRO_PERMS.includes('financeiro'))?'dre':'financeiro';}   // DRE mora dentro do Financeiro
  if(MEMBRO_PERMS&&!MEMBRO_PERMS.includes(route)&&route!=='notificacoes')route=MEMBRO_PERMS[0]||route; // membro só acessa áreas liberadas (notificações valem para todos)
  current=route;document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('active',a.dataset.route===route));
  $('#pageTitle').textContent=ROUTES[route].title;$('#topActions').innerHTML='';ROTA_GO=true;try{ROUTES[route].render();}finally{ROTA_GO=false;}window.scrollTo(0,0);toggleSidebar(false);try{renderBell();}catch(e){}try{pagtoNavBadge();}catch(e){}
  if(naTela){ROTA_ON=true;rotaSync(modo);}
  rotaNavAtualiza();usoReg('abrir');}
document.querySelectorAll('#nav a').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();go(a.dataset.route);}));
function toggleSidebar(open){const sb=$('#sidebar'),bd=$('#backdrop');if(open===undefined)open=!sb.classList.contains('open');sb.classList.toggle('open',open);bd.classList.toggle('hidden',!open);}
/* ===== Endereço por tela (#/rota/aba) e voltar/avançar do navegador =====
   O endereço segue a tela que de fato abriu (depois das permissões). go() empilha uma entrada por tela nova;
   trocar de aba (Estoque, Financeiro) também empilha; voltar/avançar (popstate) abre a tela sem empilhar de novo.
   Modal aberto ganha uma entrada própria: o voltar fecha o modal e fica na tela. Antes do início, o navegador sai.
   Só mexe no #: ?parâmetros (convite, ?v=, ?tela=, ?vazio=) e o # do link de senha (#access_token…) ficam como estão.
   Abas de Configurações, Buffet, Controle de CMV e a sub-aba de Lançamentos também (#176): ROTA_ABAS + ROTA_ABA_VAR. Parâmetros… ainda não. */
const ROTA_SLUG={dashboard:'dashboard',financeiro:'financeiro',dre:'dre',faturamento:'faturamento',insumos:'produtos',fichas:'fichas-tecnicas',estoque:'estoque',checklists:'checklists',pops:'pops',engenharia:'engenharia-de-menu',cmv:'cmv',desperdicio:'desperdicios',buffet:'buffet',folha:'folha',cargos:'cargos',formacao:'formacao',mapa:'plano-de-guerra',equipe:'equipe',conta:'configuracoes',notificacoes:'notificacoes'};
/* sub-abas da Produção (#126): #/estoque/producao/<aba> */
const PROD_ABAS=[['ordens','Ordens de produção','ordens'],['porcionamento','Produção e porcionamento','porcionamento'],['registradas','Produções registradas','registradas'],['comparacao','Requisitado × devolvido','requisitado-x-devolvido']];
const PROD_ABA_DO_SLUG=Object.fromEntries(PROD_ABAS.map(a=>[a[2],a[0]])),PROD_ABA_SLUG=Object.fromEntries(PROD_ABAS.map(a=>[a[0],a[2]]));
let prodAba='ordens';
const ROTA_ABAS={
  estoque:{contagem:'posicao',mov:'movimentacoes',contar:'contar',producao:'producao',requisicoes:'requisicoes',vendas:'baixa-por-vendas',vendaspdv:'vendas-por-produto',compras:'lista-de-compras',porcoes:'quanto-comprar',historico:'historico-de-compras'},
  financeiro:{visao:'visao-geral',lanc:'lancamentos',pend:'notas-pendentes',pagar:'contas-a-pagar',receber:'contas-a-receber',permuta:'permutas',fluxo:'fluxo-de-caixa',dre:'dre',equilibrio:'ponto-de-equilibrio',conc:'conciliacao',custosfixos:'custos-fixos',param:'parametros'},
  /* abas de outras telas (#176): cada uma lê/grava a própria variável de aba; o endereço é só o espelho dela */
  conta:{conta:'conta',negocio:'dados-do-negocio',seg:'seguranca',plano:'plano-e-cobranca',priv:'privacidade',aparencia:'aparencia',menu:'menu-lateral'},
  buffet:{dia:'buffet-do-dia',sem:'semana',hist:'relatorio',mapa:'mapa-do-buffet',relatorio:'itens-do-mapa'},
  cmv:{contagens:'contagens',calculo:'calculo',comparar:'comparar',mensal:'mes-a-mes'}};
const ROTA_ABA_VAR={conta:{get:()=>contaTab,set:v=>{contaTab=v;}},buffet:{get:()=>buffetSub,set:v=>{buffetSub=v;}},cmv:{get:()=>cmvAba,set:v=>{cmvAba=v;}}};
/* sub-abas de Financeiro › Lançamentos: #/financeiro/lancamentos[/realizados] (sem trecho = Novo Lançamento) */
const LANC_SUB_SLUG={novo:'novo-lancamento',feitos:'realizados'},LANC_SUB_DO_SLUG={'novo-lancamento':'novo',realizados:'feitos'};
function rotaInv(o){return Object.fromEntries(Object.entries(o).map(([k,v])=>[v,k]));}
const ROTA_DO_SLUG=rotaInv(ROTA_SLUG),ROTA_ABA_DO_SLUG=Object.fromEntries(Object.keys(ROTA_ABAS).map(k=>[k,rotaInv(ROTA_ABAS[k])]));
function rotaLer(h){const m=/^#\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?(?:\/([a-z0-9-]+))?\/?$/.exec(String(h||'').toLowerCase());if(!m)return null;
  const rota=ROTA_DO_SLUG[m[1]];if(!rota||!ROUTES[rota])return null;
  const aba=(m[2]&&ROTA_ABA_DO_SLUG[rota])?(ROTA_ABA_DO_SLUG[rota][m[2]]||null):null;const sub=(rota==='estoque'&&aba==='producao')?(PROD_ABA_DO_SLUG[m[3]]||'ordens'):(rota==='financeiro'&&aba==='lanc')?(LANC_SUB_DO_SLUG[m[3]]||null):null;return {rota,aba,sub};}
let PNL_HASH0=location.hash;   // endereço de quando a página abriu (a 1ª tela do app o reescreve): link do Painel Lidera (#/painel/…, #417) é lido daqui
let ROTA_PEND={alvo:rotaLer(location.hash)},ROTA_ON=false,ROTA_GO=false,HIST_I=(history.state&&history.state.flow)?(+history.state.i||0):0;
function rotaAplicaAba(a){if(!a||!a.aba)return;
  if(a.rota==='estoque'&&a.aba!==estoqueTab){estoqueTab=a.aba;estReqSel=null;}
  if(a.rota==='estoque'&&a.aba==='producao'&&a.sub)prodAba=a.sub;
  else if(a.rota==='financeiro'){finTab=a.aba;if(a.aba==='lanc')lancAba=a.sub||'novo';}
  else if(ROTA_ABA_VAR[a.rota])ROTA_ABA_VAR[a.rota].set(a.aba);}
function rotaHashDe(rota){const s=ROTA_SLUG[rota];if(!s)return '';let h='#/'+s;
  try{if(rota==='estoque'&&ROTA_ABAS.estoque[estoqueTab]&&estAbasPermitidas().some(([k])=>k===estoqueTab)){h+='/'+ROTA_ABAS.estoque[estoqueTab];if(estoqueTab==='producao'&&PROD_ABA_SLUG[prodAba])h+='/'+PROD_ABA_SLUG[prodAba];}
    else if(rota==='financeiro'&&ROTA_ABAS.financeiro[finTab]){h+='/'+ROTA_ABAS.financeiro[finTab];if(finTab==='lanc'&&lancAbaAtual()==='feitos')h+='/'+LANC_SUB_SLUG.feitos;}
    else if(ROTA_ABA_VAR[rota]){const v=ROTA_ABA_VAR[rota].get();if(ROTA_ABAS[rota][v])h+='/'+ROTA_ABAS[rota][v];}}catch(e){}
  return h;}
function rotaModalAberto(){return !!(document.querySelector('#modalRoot .modal-overlay')||document.getElementById('uxConfirm')||document.getElementById('catpick'));}
function rotaAppVisivel(){return ROTA_ON&&rotaTelaVisivel();}
function rotaTelaVisivel(){if(RECOVERY)return false;   // login e painel Lidera/consultor ficam por cima do app: lá o endereço não manda
  for(const id of ['authScreen','adminScreen','consScreen','formAdminScreen']){const el=document.getElementById(id);if(el&&el.style.display!=='none'&&getComputedStyle(el).display!=='none')return false;}
  return true;}
function rotaUrl(h){return location.pathname+location.search+h;}
function rotaSt(i,m){return {flow:1,i,m,o:(typeof ORG!=='undefined'&&ORG&&ORG.id)||null};}   // o = organização: no painel Lidera, o voltar pula as telas de outro cliente aberto antes
function rotaSairDoApp(descartar){try{ROTA_ON=false;if(!ROTA_PEND||descartar)ROTA_PEND={alvo:null};   // a próxima tela aberta ("Abrir app") ocupa esta entrada; no painel Lidera/consultor o endereço recarregado não vale para o 1º cliente aberto
  if(!RECOVERY)history.replaceState(rotaSt(HIST_I,0),'',/^#\/(?!painel(\/|$))/.test(location.hash)?location.pathname+location.search:location.href);}catch(e){}}
// setas ‹ › e caminho clicável no topo (Início › Estoque › Lista de Compras). As setas usam o histórico do navegador:
// ‹ some de ativo na 1ª tela do Flow (não sai do app); › só fica ativo depois de voltar. HIST_MAX guarda até onde o avançar vai (por aba do navegador).
let HIST_MAX=(()=>{try{return Math.max(HIST_I,+sessionStorage.getItem('flow_hmax')||0);}catch(e){return HIST_I;}})();
function rotaPush(st,t,u){history.pushState(st,t,u);HIST_MAX=HIST_I;try{sessionStorage.setItem('flow_hmax',String(HIST_MAX));}catch(e){}}
// entrada de janela já fechada logo depois da 1ª tela: voltar cairia na mesma tela, então o ‹ fica inativo
function rotaSoModalAntes(){const st=history.state;return HIST_I===1&&!!(st&&st.flow&&st.m)&&!rotaModalAberto();}
function rotaSeta(d){try{if(d<0){if(HIST_I>0&&!rotaSoModalAntes())history.back();}else if(HIST_I<HIST_MAX)history.forward();}catch(e){}}
const ROTA_FIN_NOMES={visao:'Visão Geral',lanc:'Lançamentos',pend:'Notas Pendentes',pagar:'Contas a Pagar',receber:'Contas a Receber',permuta:'Permutas',fluxo:'Fluxo de Caixa',dre:'DRE',conc:'Conciliação',custosfixos:'Custos Fixos',param:'Parâmetros'};
function rotaPodeTela(r){return !!ROUTES[r]&&(!MEMBRO_PERMS||MEMBRO_PERMS.includes(r)||r==='notificacoes');}
function rotaIrTela(r){try{if(r==='estoque'){const a=estAbasPermitidas();if(a.length){estoqueTab=a[0][0];estReqSel=null;}}else if(r==='financeiro')finTab='visao';}catch(e){}go(r);}
function rotaTrilhaHTML(){const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  if(current==='dashboard'||!ROUTES[current])return '';
  const partes=[];if(rotaPodeTela('dashboard'))partes.push(['Início','dashboard']);
  let aba='';try{if(current==='estoque'){const x=EST_ABAS.find(([k])=>k===estoqueTab);aba=x?x[1]:'';}else if(current==='financeiro')aba=ROTA_FIN_NOMES[finTab]||'';}catch(e){}
  if(aba){partes.push([ROUTES[current].title,current]);partes.push([aba,null]);}else partes.push([ROUTES[current].title,null]);
  return partes.map(([t,r],i)=>{const h=(i?'<span class="sep">›</span>':'')+(r?`<a role="link" tabindex="0" onclick="rotaIrTela('${r}')" onkeydown="if(event.key==='Enter')rotaIrTela('${r}')">${esc(t)}</a>`:`<span class="at">${esc(t)}</span>`);
    return (partes.length===3&&i===1)?`<span class="rt-mid">${h}</span>`:h;}).join('');}   // no celular a área do meio some (já está no título)
function rotaNavAtualiza(){navSubAtualiza();try{
  const set=document.getElementById('rotaSetas'),tr=document.getElementById('rotaTrilha');if(!set||!tr)return;
  const on=ROTA_ON&&rotaTelaVisivel();set.style.display=on?'':'none';
  const v=document.getElementById('rnVoltar'),a=document.getElementById('rnAvancar');if(v)v.disabled=!(HIST_I>0)||rotaSoModalAntes();if(a)a.disabled=!(HIST_I<HIST_MAX);
  tr.innerHTML=on?rotaTrilhaHTML():'';}catch(e){}}
/* ===== Menu lateral com subpáginas (estilo Vercel), subitens ocultáveis e menu escondido no computador (decisão D23) =====
   Item com subpáginas (NAV_SUB) ganha a seta ›: clicar no nome abre a tela e expande; clicar na seta só expande ou recolhe.
   Os subitens saem das MESMAS listas das abas da tela (estAbasPermitidas, finTabsPermitidas(finTabsLista())): aba nova aparece
   sozinha e quem não pode abrir a aba não vê o subitem. A Folha é subitem do Financeiro (e continua como item em RH).
   Aberto/fechado: por aparelho (flow_menu_abertos). Subitens ocultos: por usuário e aparelho (flow_menu_ocultos_<id>), nunca no banco.
   Os itens de primeiro nível são obrigatórios: não somem nem podem ser ocultados (cadeado no modo de edição).
   Menu escondido no computador: body.side-off, por aparelho (flow_menu_escondido), botão #sideBtn no menu lateral (esconde), #sideBtnTopo no topo (mostra) e Ctrl/Cmd+B.
   Contadores (#135): cada número fica no subitem a que pertence; o item de 1º nível mostra no máximo um ponto discreto. */
const NAV_SUB={
  financeiro:()=>[...finTabsPermitidas(finTabsLista()).map(([k,l])=>({id:'financeiro:'+k,nome:l,ir:()=>{finTab=k;go('financeiro');},on:()=>current==='financeiro'&&finTab===k})),
    ...(rotaPodeTela('folha')?[{id:'financeiro:folha',nome:ROUTES.folha.title,ir:()=>go('folha'),on:()=>current==='folha'}]:[])],
  estoque:()=>estAbasPermitidas().map(([k,l])=>({id:'estoque:'+k,nome:l,ir:()=>{estoqueTab=k;estReqSel=null;go('estoque');},on:()=>current==='estoque'&&estoqueTab===k}))};
const ICO_CHEV='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5L10.5 8 6 12.5"/></svg>';
const ICO_OLHO='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICO_OLHO_OFF='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const ICO_CADEADO='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const ICO_LAPIS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
let NAV_EDIT=false,NAV_ULT=null;
function navLer(k,def){try{const v=JSON.parse(localStorage.getItem(k));return (v&&typeof v==='object')?v:def;}catch(e){return def;}}
function navGrava(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
function navOcultosChave(){return 'flow_menu_ocultos_'+String((PERFIL&&PERFIL.id)||DONO_UID||'local');}   // id do usuário logado; sem login (modo local/preview) = chave fixa
function navOcultos(){const v=navLer(navOcultosChave(),[]);return Array.isArray(v)?v.filter(x=>typeof x==='string'):[];}
function navAbertos(){return navLer('flow_menu_abertos',{});}
function navSubItens(r){try{return NAV_SUB[r]();}catch(e){return [];}}
/* contadores do menu (#135): {aba:[número, explicação]}. Financeiro: notas aguardando definição de pagamento → Notas Pendentes
   (onde fica a fila desde 17/12/2026; antes era Contas a Pagar); notas da Sefaz para revisar → Lançamentos (onde fica a caixa da Sefaz). */
function navContadores(r){if(r!=='financeiro')return {};try{const o={};
  const pend=(MEMBRO_PERMS&&(!MEMBRO_PERMS.includes('financeiro')||finSoLanc()))?0:pagtoPendentes().length;
  const nfe=(NFE_CACHE||[]).filter(x=>x&&x.status==='nova').length;
  if(pend)o.pend=[pend,pend+(pend>1?' notas aguardando':' nota aguardando')+' definição de pagamento'];
  if(nfe)o.lanc=[nfe,nfe+(nfe>1?' notas':' nota')+' da Sefaz para revisar'];
  return o;}catch(e){return {};}}
function navSubAtualiza(){try{
  const nav=document.getElementById('nav');if(!nav)return;
  const ab=navAbertos();
  if(current!==NAV_ULT){NAV_ULT=current;if(NAV_SUB[current]&&ab[current]!==true){ab[current]=true;navGrava('flow_menu_abertos',ab);}}   // a tela atual vem aberta
  const oc=new Set(navOcultos());let algum=false;
  for(const r of Object.keys(NAV_SUB)){
    const a=nav.querySelector(`a[data-route="${r}"]`);if(!a)continue;
    const todos=navSubItens(r),vis=NAV_EDIT?todos:todos.filter(s=>!oc.has(s.id));
    const tem=todos.length>=2&&vis.length>=1&&a.style.display!=='none';if(tem)algum=true;
    let box=a.nextElementSibling;if(!box||!box.classList.contains('nav-sub')){box=document.createElement('div');box.className='nav-sub';box.dataset.subDe=r;box.innerHTML='<div class="nav-sub-in"></div>';a.after(box);}
    let ch=a.querySelector('.nav-chev');if(!ch){ch=document.createElement('span');ch.className='nav-chev';ch.setAttribute('role','button');ch.tabIndex=0;ch.innerHTML=ICO_CHEV;a.appendChild(ch);}
    const aberto=tem&&(NAV_EDIT||ab[r]===true);
    const cont=navContadores(r),fora=Object.keys(cont).filter(k=>!(aberto&&!NAV_EDIT&&vis.some(s=>s.id===r+':'+k)));   // número que não está à vista num subitem
    let pt=a.querySelector('.nav-ponto');
    if(fora.length){if(!pt){pt=document.createElement('span');pt.className='nav-ponto';pt.setAttribute('role','img');a.insertBefore(pt,ch);}
      const dica=Object.keys(cont).map(k=>cont[k][1]).join(' · ');pt.title=dica;pt.setAttribute('aria-label',dica);}
    else if(pt)pt.remove();
    a.classList.toggle('tem-sub',tem);a.classList.toggle('sub-aberto',aberto);
    ch.style.display=(tem&&!NAV_EDIT)?'':'none';ch.setAttribute('aria-expanded',aberto?'true':'false');ch.setAttribute('aria-label',(aberto?'Recolher':'Mostrar')+' as páginas de '+ROUTES[r].title);ch.title=aberto?'Recolher':'Mostrar as páginas';
    box.hidden=!tem;box.classList.toggle('aberto',aberto);box.inert=!aberto;
    const html=tem?vis.map(s=>{const on=s.on(),o=oc.has(s.id),c=NAV_EDIT?null:cont[s.id.slice(r.length+1)];
      return `<a class="nav-sa${on?' on':''}${o?' oculto':''}${c?' tem-cont':''}" data-sub="${esc(s.id)}" tabindex="0"${on?' aria-current="page"':''}${c?` title="${esc(c[1])}"`:''}><span class="t">${esc(s.nome)}</span>${c?`<span class="nav-cont" aria-label="${esc(c[1])}">${c[0]}</span>`:''}${NAV_EDIT?`<span class="nav-olho" aria-label="${o?'Mostrar':'Ocultar'} ${esc(s.nome)} no menu" title="${o?'Oculto: toque para mostrar':'Toque para ocultar'}">${o?ICO_OLHO_OFF:ICO_OLHO}</span>`:''}</a>`;}).join(''):'';
    if(box._h!==html){box._h=html;box.firstElementChild.innerHTML=html;}
  }
  nav.querySelectorAll('a[data-route]').forEach(a=>{let l=a.querySelector('.nav-lock');   // obrigatórios: cadeado só no modo de edição
    if(NAV_EDIT&&!l){l=document.createElement('span');l.className='nav-lock';l.title='Item obrigatório: fica sempre no menu';l.innerHTML=ICO_CADEADO;a.appendChild(l);}else if(!NAV_EDIT&&l)l.remove();});
  let top=nav.querySelector('.nav-edit-top');
  if(NAV_EDIT&&!top){top=document.createElement('div');top.className='nav-edit-top';top.innerHTML=`<div class="nav-edit-on"><span class="dica">Toque no olho para ocultar uma subpágina. Itens com cadeado são obrigatórios.</span><button type="button" class="nav-edit-pronto" data-nav-pronto>Pronto</button></div>`;nav.prepend(top);}
  else if(!NAV_EDIT&&top)top.remove();
  let bar=nav.querySelector('.nav-edit');if(!bar){bar=document.createElement('div');bar.className='nav-edit';nav.appendChild(bar);}
  const bh=NAV_EDIT?`<div class="nav-edit-on"><span class="dica">Editando o menu</span><button type="button" class="nav-edit-pronto" data-nav-pronto>Pronto</button></div>`
    :`<button type="button" class="nav-edit-b" data-nav-editar title="Escolher quais subpáginas aparecem no menu">${ICO_LAPIS}<span>Editar menu</span></button>`;
  if(bar._h!==bh){bar._h=bh;bar.innerHTML=bh;}
  bar.style.display=(algum||NAV_EDIT)?'':'none';
}catch(e){}}
function navSubAlterna(r,abrir){const ab=navAbertos();ab[r]=abrir===undefined?!ab[r]:!!abrir;navGrava('flow_menu_abertos',ab);navSubAtualiza();}
function navEditar(on){NAV_EDIT=!!on;navSubAtualiza();}
function navOcultoSet(id,ocultar){const oc=navOcultos().filter(x=>x!==id);if(ocultar)oc.push(id);navGrava(navOcultosChave(),oc);navSubAtualiza();
  if(current==='conta'&&contaTab==='menu'&&!NAV_EDIT)try{viewConta();}catch(e){}}
function navRestaurar(){try{localStorage.removeItem(navOcultosChave());}catch(e){}navSubAtualiza();toast('Menu lateral de volta ao padrão: todas as subpáginas aparecem');if(current==='conta')try{viewConta();}catch(e){}}
function navSubClique(el){   // devolve true quando tratou o clique
  const r=el.closest('a[data-route]');
  if(el.closest('.nav-lock')){toast('Item obrigatório: fica sempre no menu');return true;}
  if(el.closest('.nav-chev')&&r){navSubAlterna(r.dataset.route);return true;}
  if(el.closest('[data-nav-editar]')){navEditar(true);return true;}
  if(el.closest('[data-nav-pronto]')){navEditar(false);return true;}
  const sa=el.closest('[data-sub]');
  if(sa){const id=sa.dataset.sub,rr=id.split(':')[0];
    if(NAV_EDIT){navOcultoSet(id,!navOcultos().includes(id));return true;}
    const it=navSubItens(rr).find(x=>x.id===id);if(it)it.ir();return true;}
  if(r&&NAV_SUB[r.dataset.route]&&!NAV_EDIT){const ab=navAbertos();if(ab[r.dataset.route]!==true){ab[r.dataset.route]=true;navGrava('flow_menu_abertos',ab);}}   // clicar no nome: o clique do item abre a tela, e o grupo expande
  return false;}
(function(){const nav=document.getElementById('nav');if(!nav)return;
  nav.addEventListener('click',e=>{if(navSubClique(e.target)){e.preventDefault();e.stopPropagation();}},true);   // na captura: a seta não chega ao clique do item (que abriria a tela)
  nav.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const t=e.target.closest('.nav-chev,[data-sub]');if(!t)return;e.preventDefault();e.stopPropagation();navSubClique(t);},true);})();
/* menu escondido no computador: o conteúdo ocupa a largura toda; depois da transição, as telas se reajustam (kpiFit, gráficos) pelo resize */
function sideEscondido(){try{return localStorage.getItem('flow_menu_escondido')==='1';}catch(e){return false;}}
function sideAplica(off){document.body.classList.toggle('side-off',!!off);
  const at=/Mac|iPhone|iPad/.test(navigator.platform||'')?'⌘B':'Ctrl+B';
  const b=document.getElementById('sideBtn');if(b)b.title='Esconder menu ('+at+')';   // no menu lateral
  const t=document.getElementById('sideBtnTopo');if(t)t.title='Mostrar menu ('+at+')';}   // no topo, só com o menu escondido
function sideAlterna(){const off=!document.body.classList.contains('side-off');try{localStorage.setItem('flow_menu_escondido',off?'1':'0');}catch(e){}sideAplica(off);
  const reduz=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  clearTimeout(window._sideT);window._sideT=setTimeout(()=>{try{window.dispatchEvent(new Event('resize'));}catch(e){}try{kpiFit(document.getElementById('view'));}catch(e){}},reduz?20:240);}
sideAplica(sideEscondido());
document.addEventListener('keydown',e=>{if(!(e.metaKey||e.ctrlKey)||e.shiftKey||e.altKey||(e.key!=='b'&&e.key!=='B'))return;
  if(window.innerWidth<=900||!rotaTelaVisivel())return;const t=e.target;if(t&&(/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.isContentEditable))return;
  if(document.querySelector('#modalRoot .modal'))return;e.preventDefault();sideAlterna();});
function rotaSync(modo){try{
  if(RECOVERY)return;const h=rotaHashDe(current);if(!h)return;
  const st=history.state,temSt=!!(st&&st.flow);
  if(temSt&&location.hash===h)return;   // já está no endereço certo (não empilha a mesma tela duas vezes)
  if(modo==='replace'||!temSt||(st.m&&!rotaModalAberto()))history.replaceState(rotaSt(HIST_I,0),'',rotaUrl(h));   // entrada do modal já fechado: reaproveita
  else rotaPush(rotaSt(++HIST_I,0),'',rotaUrl(h));
}catch(e){}}
// troca de aba chama viewEstoque/viewFinanceiro direto (sem go): o endereço acompanha depois de desenhar
// (conta/buffet/cmv, #176: 1ª abertura sem aba no endereço troca a entrada em vez de empilhar outra)
['viewConta','viewBuffet','viewCMV'].forEach(n=>{const f=window[n];if(typeof f!=='function')return;window[n]=function(){const r=f.apply(this,arguments);if(ROTA_ON&&!ROTA_GO&&rotaAppVisivel())rotaSync(/^#\/[a-z0-9-]+$/.test(location.hash)?'replace':'push');return r;};});
['viewEstoque','viewFinanceiro','viewDRE'].forEach(n=>{const f=window[n];if(typeof f!=='function')return;window[n]=function(){const r=f.apply(this,arguments);if(ROTA_ON&&!ROTA_GO&&rotaAppVisivel())rotaSync('push');if(!ROTA_GO){rotaNavAtualiza();usoReg('abrir');}return r;};});
// modal abriu: empilha uma entrada (mesmo endereço) para o voltar do celular fechar o modal em vez de sair da tela
function rotaModalVer(){try{if(!rotaModalAberto()||!rotaAppVisivel())return;const st=history.state;if(st&&st.flow&&st.m)return;
  rotaPush(rotaSt(++HIST_I,1),'',location.href);}catch(e){}}
try{const mo=new MutationObserver(rotaModalVer);const mr=document.getElementById('modalRoot');if(mr)mo.observe(mr,{childList:true});mo.observe(document.body,{childList:true});}catch(e){}
// fecha o que está por cima (Esc e voltar do navegador usam a mesma regra): a confirmação; o 2º passo do aviso de não
// contados volta ao 1º; o seletor de categoria; a janela só pelo X. Janela sem X obriga uma escolha e fica. Nota com itens preenchidos não fecha.
function fecharTopo(){const c=document.getElementById('uxConfirm');
  if(c){const cancelar=c.dataset.p==='2'&&c.querySelector('[data-a="cancelar"]');if(cancelar)cancelar.click();else c.remove();return;}
  if(document.getElementById('catpick')){try{catPickerClose();}catch(e){}return;}
  const m=document.querySelector('#modalRoot .modal');if(!m)return;
  if(m.querySelector('#lm_rows')&&typeof lancDraft!=='undefined'&&lancDraft.some(r=>lmTotalLinha(r)||(r.desc||'').trim())){toast('Há itens preenchidos. Use Cancelar ou o X para sair sem lançar.');return;}
  const x=m.querySelector('.modal-head .x');if(x)x.click();}
window.addEventListener('popstate',e=>{try{
  const st=e.state,temSt=!!(st&&st.flow);const dir=(temSt&&st.i<HIST_I)?-1:1;
  if(temSt)HIST_I=+st.i||0;
  if(!rotaAppVisivel())return;
  if(!temSt)history.replaceState(rotaSt(++HIST_I,0),'',location.href);   // # digitado na barra de endereço
  const antes=rotaHashDe(current);
  if(rotaModalAberto()){fecharTopo();   // voltar com modal aberto: fecha e fica na tela
    if(rotaModalAberto())rotaPush(rotaSt(++HIST_I,1),'',rotaUrl(antes));
    else if(location.hash!==antes)rotaPush(rotaSt(++HIST_I,0),'',rotaUrl(antes));
    return;}
  if(temSt&&(st.o||null)!==((typeof ORG!=='undefined'&&ORG&&ORG.id)||null)){history.go(dir);return;}   // entrada de outro cliente (painel Lidera)
  const alvo=rotaLer(location.hash);
  if(!alvo){if(temSt){history.go(dir);return;}rotaSync('replace');return;}   // entrada sem tela (ex.: painel Lidera): segue; # inválido: corrige
  rotaAplicaAba(alvo);go(alvo.rota,'replace');
  if(temSt&&rotaHashDe(current)===antes&&(dir>0||HIST_I>0))history.go(dir);   // nada mudou na tela (entrada repetida): continua para a próxima, mas nunca antes da 1ª tela do Flow (sairia do app)
}catch(err){}finally{rotaNavAtualiza();}});
function normData(){
  DB.fin=DB.fin||{};const f=DB.fin;
  // vendas importadas do PDV (Suitable): a Edge Function não conhece as regras dos meios; o app aplica aqui
  try{let mudou=0;(DB.lancamentos||[]).forEach(l=>{if(l&&((l.fromSuitable&&!l.liqAplicada)||(l.fromApi&&l.liqAplicada===false))){delete l.liquidacoes;aplicarLiquidacoes(l,{});l.liqAplicada=true;mudou++;}});if(mudou&&typeof CLOUD!=='undefined'&&CLOUD)setTimeout(()=>{try{save();}catch(e){}},2500);}catch(e){}
  if(!Array.isArray(DB.estoqueMov))DB.estoqueMov=[];if(!Array.isArray(DB.contagens))DB.contagens=[];if(!Array.isArray(DB.vendasBaixa))DB.vendasBaixa=[];
  if(!Array.isArray(DB.producoes))DB.producoes=[];if(!Array.isArray(DB.ordensProducao))DB.ordensProducao=[];if(!Array.isArray(DB.transferencias))DB.transferencias=[];if(!Array.isArray(DB.requisicoes))DB.requisicoes=[];if(!Array.isArray(DB.vendasPendentes))DB.vendasPendentes=[];if(!DB.pdvMapa||typeof DB.pdvMapa!=='object')DB.pdvMapa={};
  try{revendaNormalizar();}catch(e){}
  // armazéns: quem nunca usou fica só com o principal; o saldo por armazém nasce do saldo atual (soma sempre bate com estoqueAtual)
  Object.values(DB.insumos||{}).forEach(i=>{if(!i||(i.tipo==='preparado'&&!i.estocavel))return;if(!i.estoquePor||typeof i.estoquePor!=='object')i.estoquePor={principal:+i.estoqueAtual||0};else{const soma=Object.values(i.estoquePor).reduce((a,v)=>a+(+v||0),0);const d=Math.round(((+i.estoqueAtual||0)-soma)*1000)/1000;if(d)i.estoquePor.principal=Math.round(((+i.estoquePor.principal||0)+d)*1000)/1000;}});
  DB.fat=DB.fat||{};
  // --- migra o iFood fixo para a lista de canais (roda 1x, sem perder nada) ---
  if(!Array.isArray(f.canais)){
    f.canais=[{id:'ifood',nome:'iFood',taxa:(f.comissaoIfood!=null?+f.comissaoIfood:27),mix:clamp(+DB.fat.mixIfood||0,0,100)}];
  }
  f.canais=f.canais.filter(c=>c&&c.id).slice(0,CANAIS_MAX);
  f.canais.forEach(c=>{c.nome=(''+(c.nome||'')).trim()||'Delivery';c.taxa=Math.max(0,+c.taxa||0);c.mix=clamp(+c.mix||0,0,100);});
  // --- migra os meios de recebimento (roda 1x) ---
  if(!Array.isArray(f.meios)){
    const antigos=Array.isArray(f.meiosPagamento)?f.meiosPagamento.filter(m=>m&&(m.nome||'').trim()):[];
    f.meios = antigos.length
      ? antigos.map(m=>({id:m.id||('mr'+uid()),nome:(''+m.nome).trim(),tipo:m.tipo||'Crédito',taxa:Math.max(0,+m.taxa||0)}))
      : [{id:'mrCred',nome:'Cartão de Crédito',tipo:'Crédito',taxa:Math.max(0,+f.taxaCartao||0)},
         {id:'mrDeb', nome:'Cartão de Débito', tipo:'Débito', taxa:Math.max(0,+f.taxaDebito||0)},
         {id:'mrPix', nome:'PIX',              tipo:'PIX',    taxa:Math.max(0,+f.taxaPix||0)}];
  }
  f.meios=f.meios.filter(m=>m&&m.id);
  f.meios.forEach(m=>{m.nome=(''+(m.nome||'')).trim()||'Meio de recebimento';m.tipo=m.tipo||'Crédito';m.taxa=Math.max(0,+m.taxa||0);
    if(m.prazo==null)m.prazo=(m.tipo==='Crédito')?30:(m.tipo==='Débito'?1:0);m.prazo=Math.max(0,parseInt(m.prazo)||0);
    if(m.regra&&m.regra!=='prazo'){m.corte=Math.max(0,parseInt(m.corte)||0);if(m.regra==='mensal'&&!(parseInt(m.dia1)>0))m.dia1=parseInt(m.dia2)>0?m.dia2:10;}});
  if(f.receitaBruta==null)f.receitaBruta=true;
  sincronizarMeios();
  Object.values(DB.fichas||{}).forEach(fi=>{if(!fi||typeof fi!=='object')return;
    if(!fi.precos||typeof fi.precos!=='object')fi.precos={};
    if(fi.precos.ifood==null&&+fi.precoIfood>0)fi.precos.ifood=+fi.precoIfood;});  // preço antigo do iFood
  if(f.regime==='mei'){f.mei=true;f.regime='simples';}            // migra regime antigo
  if(f.mei==null)f.mei=false;
  if(f.regime==null||!['simples','presumido','lucroReal'].includes(f.regime))f.regime='simples';
  if(f.aliquota==null)f.aliquota=6; if(f.impostoFixo==null)f.impostoFixo=75;
  if(f.inssSocio==null)f.inssSocio=11;
  if(f.comissaoIfood==null)f.comissaoIfood=27; if(f.taxaCartao==null)f.taxaCartao=2.5;
  // encargos CLT detalhados (FGTS + INSS + provisões 13º/férias), migra do encargoCLT antigo
  if(f.encFGTS==null||f.encINSS==null||f.encProv==null){f.encFGTS=8;f.encINSS=0;f.encProv=PROV_PADRAO;}
  if(!f._encV){f.encProv=PROV_PADRAO;f._encV=1;} // o campo de provisões nunca entrou na conta (a folha usava 11,11% fixo); alinha o valor salvo ao custo que já era aplicado
  f.imovel=f.imovel||{}; f.utilidades=f.utilidades||{}; f.servicosRec=f.servicosRec||{}; f.operacionais=f.operacionais||{}; f.sistemas=f.sistemas||{}; f.marketing=f.marketing||{};
  f.marketing.canais=f.marketing.canais||[]; // múltiplos canais de tráfego/mídia
  if(f.marketing.trafego>0&&!f.marketing.canais.length){f.marketing.canais.push({nome:f.marketing.plataforma||'Tráfego pago',valor:f.marketing.trafego});f.marketing.trafego=0;}
  f.servicosMensais=f.servicosMensais||[]; f.equipamentos=f.equipamentos||[]; f.veiculos=f.veiculos||[]; f.marketplaces=f.marketplaces||[]; f.operadorasCartao=f.operadorasCartao||[]; f.historicoFat=f.historicoFat||[];
  f.funcionarios=f.funcionarios||[]; f.socios=f.socios||[];
  (f.funcionarios||[]).forEach(x=>{if(x.regime==null)x.regime='CLT';if(x.regime==='Diarista')x.regime='Freelancer';if(x.categoria==='Frees / Extras'){x.categoria='';x.regime='Freelancer';}});
  // sócios passam a fazer parte da Folha (regime "Sócio") — migra e esvazia o array antigo
  if(f.socios&&f.socios.length){f.socios.forEach(s=>{f.funcionarios.push({id:s.id||uid(),regime:'Sócio',categoria:'',nome:s.nome||'',cargo:s.cargo||'Sócio',salario:s.proLabore||0,premio:0,porFora:0,vales:0,consumo:0,beneficios:0,vt:0,diasTrabalhados:0,qtdVales:0,custoRefeicaoDia:0,diaVenc:s.diaVenc||0,desde:s.desde||ymNow(),ate:s.ate,forma:s.forma||'',pagosMes:s.pagosMes||{},observacao:s.observacao||''});});f.socios=[];}
  DB.conta=DB.conta||{};
  DB.modulares=DB.modulares||{};
  // Lançamentos financeiros + categorias (DRE / Fluxo de Caixa)
  if(!DB.categorias||!Object.keys(DB.categorias).length){DB.categorias={};DRE_DEFAULT.forEach(([g,tipo,subs])=>{DB.categorias[g]={tipo,subs:subs.slice()};});DB._catsV=2;}
  if((DB._catsV||0)<2){migrarSubsCMV();DB._catsV=2;} // padroniza as subcategorias de CMV (mesmas dos Lançamentos) 1x
  DB.lancamentos=DB.lancamentos||[];
  if(!f._taxasRemovidas){DB.lancamentos=DB.lancamentos.filter(l=>!l.autoTaxa);f._taxasRemovidas=true;} // remove as taxas automáticas de cartão/PIX já lançadas (1x)
  DB.desperdicios=DB.desperdicios||[];
  DB.despMotivos=(DB.despMotivos&&DB.despMotivos.length)?DB.despMotivos:DESP_MOTIVOS.slice();
  DB.formasPagamento=(DB.formasPagamento&&DB.formasPagamento.length)?DB.formasPagamento:FORMAS_DEFAULT.slice();
  if(!f._permutaForma){if(!DB.formasPagamento.some(x=>/^permuta/i.test((''+x).trim())))DB.formasPagamento.push('Permuta');f._permutaForma=true;}
  migrarLadoFormas();
  // migra contas a pagar/receber p/ grupo+subcategoria (lançamento automático ao pagar/receber)
  (f.contasPagar||[]).forEach(c=>{if(c.grupo==null){c.grupo='Despesas Gerais';c.sub=c.categoria||((DB.categorias['Despesas Gerais']||{subs:[]}).subs[0]||'');}});
  (f.contasReceber||[]).forEach(c=>{if(c.grupo==null){c.grupo='Receita';c.sub=c.categoria||'Outras Receitas';}});
  // custos fixos recorrentes: grupo/sub do DRE + dia de vencimento (geram contas a pagar todo mês)
  f.recGerados=f.recGerados||{};
  (f.custosFixos||[]).forEach(c=>{if(!DB.categorias[c.grupo]){c.grupo='Despesas Gerais';c.sub=c.sub||((DB.categorias['Despesas Gerais']||{subs:[]}).subs[0]||'');}if(c.diaVenc==null)c.diaVenc=0;if(c.desde==null)c.desde=ymNow();});
  if(!f._fixosMigrados){syncAnamneseCustosFixos();f._fixosMigrados=true;} // espelha custos da anamnese p/ aba Custos Fixos (1x)
  (f.funcionarios||[]).forEach(x=>{if(x.diaVenc==null)x.diaVenc=0;if(x.desde==null)x.desde=ymNow();});
  (f.socios||[]).forEach(x=>{if(x.diaVenc==null)x.diaVenc=0;if(x.desde==null)x.desde=ymNow();});
  if(DB.boasVindas!=null&&(typeof DB.boasVindas!=='object'||Array.isArray(DB.boasVindas)))DB.boasVindas={};   // boas-vindas já vistas, por login (#61)
  if(DB.onboardingFeito==null)DB.onboardingFeito=(Object.keys(DB.insumos||{}).length>0||Object.keys(DB.fichas||{}).length>0);
}
function footNome(){const c=String((DB.conta&&DB.conta.restaurante)||'').trim();return c||String((typeof ORG!=='undefined'&&ORG&&ORG.nome)||'').trim();}
function footPodeConta(){return !(typeof MEMBRO_PERMS!=='undefined'&&MEMBRO_PERMS&&!MEMBRO_PERMS.includes('conta'));}
function renderFoot(){normData();const nome=footNome(),pode=footPodeConta();const fn=$('#footName');if(fn){fn.textContent=nome||(pode?'Completar cadastro':'Restaurante');fn.classList.toggle('foot-vazio',!nome&&pode);}{const ad=document.getElementById('adminScreen');if(!(ad&&ad.style.display!=='none'))marcaAplica(DB.conta&&DB.conta.tema);}const fa=$('#footAv');if(fa)fa.innerHTML=orgAvatarHTML(nome,orgLogo({dados:DB}),30);const bt=$('#btnTrocarUnidade');if(bt)bt.style.display=(DONO_MODE&&(DONO_UNIDADES||[]).length>=2)?'':'none';const cf=$('#footCfg');if(cf){cf.disabled=!pode;cf.title=pode?(nome?'Abrir Dados do negócio':'Completar o cadastro do restaurante'):'';}}
const icoMoon=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`;
const icoSun=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>`;
function applyTheme(t,semSalvar){document.body.classList.toggle('dark',t==='dark');if(!semSalvar)try{localStorage.setItem('flow_theme',t);}catch(e){}const b=document.getElementById('themeBtn');if(b)b.innerHTML=t==='dark'?icoSun:icoMoon;const m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',t==='dark'?'#0E1626':'#1D3573');}
/* o painel Lidera tem o tema próprio (flow_theme_painel), escuro por padrão; o app dos restaurantes segue com o flow_theme */
function temaPainel(){try{return localStorage.getItem('flow_theme_painel')||'dark';}catch(e){return 'dark';}}
function temaApp(){try{return localStorage.getItem('flow_theme')||'light';}catch(e){return 'light';}}
function toggleTheme(){applyTheme(document.body.classList.contains('dark')?'light':'dark');}
/* Tema visual opcional (#45, protótipo): por usuário e aparelho (localStorage 'flow_tema'), desligado por padrão.
   Sem escolha, nada muda: o body não ganha data-tema e a fonte extra não é carregada.
   O claro/escuro continua no botão da lua (body.dark); o tema só troca os tokens de cada modo. */
const TEMAS={
  gala:{nome:'Noite de gala',ideia:'Salão à noite e carta de vinhos: azul-meia-noite, um fio de latão, títulos de carta e números retos, fáceis de ler.',fonte:'Geist:wght@400;500;600;700'},
  linho:{nome:'Linho',ideia:'Claro e quente como toalha de linho: menu lateral claro, cantos macios e mais respiro.',fonte:'Figtree:wght@400;500;600;700;800'},
  marinho:{nome:'Marinho moderno',ideia:'O azul vira fundo: faixa marinho no topo da tela, cartões que flutuam sobre ela, letras modernas.',fonte:'Manrope:wght@500;600;700;800&family=Geist:wght@500;600;700;800'}};
const TEMAS_OPCIONAIS=false;   // desligado até o lançamento (#167/#45): sem escolha em Aparência e o 'flow_tema' salvo é ignorado (não apagado). Religar = true.
function temaAtual(){if(!TEMAS_OPCIONAIS)return '';try{const t=localStorage.getItem('flow_tema')||'';return TEMAS[t]?t:'';}catch(e){return '';}}
function temaFonte(t){if(!TEMAS[t]||document.getElementById('temaFonte_'+t))return;const l=document.createElement('link');l.id='temaFonte_'+t;l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family='+TEMAS[t].fonte+'&display=swap';l.onload=()=>{try{document.fonts.ready.then(()=>kpiFit(document.getElementById('view')));}catch(e){}};document.head.appendChild(l);}
function aplicarTema(t,salvar){if(!TEMAS_OPCIONAIS)return;if(!TEMAS[t])t='';
  if(t){temaFonte(t);document.body.setAttribute('data-tema',t);}else if(document.body.hasAttribute('data-tema'))document.body.removeAttribute('data-tema');
  if(salvar){try{if(t)localStorage.setItem('flow_tema',t);else localStorage.removeItem('flow_tema');}catch(e){}}
  if(t||salvar){try{kpiFit(document.getElementById('view'));document.fonts.ready.then(()=>kpiFit(document.getElementById('view')));}catch(e){}}}
function temaEscolher(t){aplicarTema(t,true);viewConta();}
function temaCardHtml(){const at=temaAtual();Object.keys(TEMAS).forEach(temaFonte);
  const op=(k,nome,ideia)=>`<button type="button" class="tm-op${at===k?' on':''}" aria-pressed="${at===k}" onclick="temaEscolher('${k}')">
    <span class="tm-prev tm-p-${k||'atual'}">${['c','e'].map(m=>`<span class="tm-half tm-${m}"><i class="tm-sb"></i><span class="tm-cd"><i class="tm-lb"></i><b>42.380</b><i class="tm-ln"></i></span></span>`).join('')}</span>
    <span class="tm-tx"><b>${nome}</b><small>${ideia}</small></span><span class="tm-st">${at===k?'Em uso':'Usar este'}</span></button>`;
  return `<div class="card card-pad" style="max-width:860px"><div class="section-head"><div><div class="ttl">Aparência</div>
    <div class="desc">Como o Flow aparece para você, só neste aparelho. Não muda nada para o resto da equipe. Claro ou escuro continua no botão da lua, no menu.</div></div></div>
    <div class="tm-grid">${op('','Atual','O visual de sempre do Flow.')}${Object.entries(TEMAS).map(([k,t])=>op(k,t.nome,t.ideia)).join('')}</div>
    <div class="tm-nota">Protótipo para escolher a direção: por enquanto só o Dashboard e o Estoque (Posição e Contagem física) foram desenhados nos temas novos. As outras telas podem ficar com partes fora do tom.</div></div>`;}

/* Avisos: UM lugar só, por cima da tela (pedido de cliente, 18/12/2026). Tudo o que avisa cai na região #toastRoot:
   uma pilha fixa no canto de baixo (no celular, na largura da tela, acima da área segura e dos botões do rodapé).
   A região nunca entra no fluxo da página (não empurra nada), não pega clique fora dos cartões e não tira o foco de onde ele está.
     toast(msg,ms)        aviso curto, some sozinho (texto puro; toastHtml para marcação nossa). Repetido vira ×N.
     aviso({…})           id, tipo ('ok'|'info'|'atencao'|'erro'), titulo, texto, html, acoes:[{rotulo,fn,primaria,manter}],
                          ms (some sozinho), fixo (fica até ignorar; é o padrão de quem tem ação), classe, rotuloFechar,
                          ignorar:'sessao'|'aparelho' + chave (o X lembra, por aviso; 'aparelho' guarda no localStorage),
                          vale:()=>bool (aviso de uma tela: some quando deixa de valer), aoFechar(motivo).
     avisoDaTela({…})     para usar dentro do HTML de uma tela: devolve '' e mostra o aviso depois do desenho.
     avisoFechar(id)      fecha sem marcar como ignorado.
   Todo aviso tem botão de fechar (alvo de 44 px no celular) e o Esc fecha o mais recente quando não há janela aberta.
   Para não tomar a tela (avisoArruma): ficam à mostra no máximo 2 avisos com ação no celular e 3 no computador; o resto se recolhe
   na etiqueta "+N avisos", que abre a lista completa. Aviso com ação aparece compacto (título numa linha; tocar abre o detalhe e os botões).
   O toast some sozinho, não conta para esse limite e deixa o clique passar (só o X dele pega clique). Com janela aberta, os avisos
   com ação ficam todos na etiqueta, para não cobrir os botões dela.
   tools/smoke/avisos.mjs confere; no preview, ?avisos=1 mostra um de cada. */
const AV_SVG=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const AV_ICO={ok:AV_SVG('<path d="M20 6L9 17l-5-5"/>'),info:AV_SVG('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.4v.2"/>'),
  atencao:AV_SVG('<path d="M12 3.6 2.6 20h18.8L12 3.6z"/><path d="M12 10v4.4M12 17.1v.2"/>'),erro:AV_SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.6M12 16.4v.2"/>')};
const AV_X=AV_SVG('<path d="M6 6l12 12M18 6L6 18"/>');
const AV_FUNDO='#flowPreviewFaixa,#modalRoot .modal-foot,.lc-selbar,.fx-fim,.gp-side-ft,.gp-pag';   // o que mora no rodapé da tela: a pilha sobe para não cobrir
const AV_IGN=new Set();let AV_PRONTO=false,AV_RAF=0;
function avisoRaiz(){return document.getElementById('toastRoot');}
function avisoChave(o){return String(o.chave||o.id||'');}
function avisoIgnorado(o){if(!o.ignorar)return false;const k=avisoChave(o);if(!k)return false;if(AV_IGN.has(k))return true;
  if(o.ignorar==='aparelho'){try{return localStorage.getItem('flow_aviso_ign:'+k)==='1';}catch(e){}}return false;}
function avisoLembrar(o){const k=avisoChave(o);if(!o.ignorar||!k)return;AV_IGN.add(k);if(o.ignorar==='aparelho'){try{localStorage.setItem('flow_aviso_ign:'+k,'1');}catch(e){}}}
function avisoAchar(alvo){if(!alvo)return null;if(typeof alvo!=='string')return alvo;const r=avisoRaiz();if(!r)return null;
  return [...r.children].find(e=>e.dataset&&e.dataset.av===alvo&&!e.classList.contains('av-sai'))||null;}
function avisoVivos(){const r=avisoRaiz();return r?[...r.children].filter(e=>e.classList.contains('av')&&!e.classList.contains('av-sai')):[];}
function avisoJanela(){return !!(document.querySelector('#modalRoot .modal')||document.getElementById('uxConfirm'));}
function avisoMenu(){return !!document.querySelector('.msel.open,.dd.open,.gp-lay.sheet-on');}   // lista de filtro ou menu "Mais" aberto (no celular, folha de baixo); #464: a folha de filtros da Gestão também, senão o aviso cobre o "Ver N clientes"
/* quem fica à mostra: no máximo 2 avisos com ação no celular e 3 no computador (os mais recentes); o resto vai para a etiqueta "+N avisos",
   que abre a lista completa. Aviso com ação fica compacto (título numa linha) até a pessoa tocar. O toast não conta para o limite, mas
   com aviso de ação na tela só cabe 1 no celular (2 no computador). Com janela aberta, os de ação ficam todos na etiqueta; com um menu aberto eles somem até o menu fechar, para não cobrir as opções. */
function avisoArruma(){const r=avisoRaiz();if(!r)return;try{r._menu=avisoMenu();r.classList.toggle('av-menu',r._menu);
  const cel=innerWidth<=640,base=cel?2:3,vivos=avisoVivos(),fx=vivos.filter(e=>e.classList.contains('av-fixo')),soltos=vivos.filter(e=>!e.classList.contains('av-fixo'));
  const jan=avisoJanela();if(jan&&!r._jan)r._tudo=false;r._jan=jan;
  const lim=jan?0:base;if(fx.length<=lim)r._tudo=false;
  const maxSoltos=fx.length?(cel?1:2):base;soltos.slice(0,Math.max(0,soltos.length-maxSoltos)).forEach(e=>avisoFechar(e,'tempo'));
  const ocultos=r._tudo?0:Math.max(0,fx.length-lim);
  fx.forEach((e,i)=>{const oc=i<ocultos;if(oc)e._aberto=false;e.classList.toggle('av-oc',oc);if(!e.classList.contains('av-rico'))return;
    const min=!e._aberto;e.classList.toggle('av-min',min);const c=e.querySelector('.av-c'),h=c&&c.firstElementChild;
    if(h){h.setAttribute('role','button');h.tabIndex=0;h.setAttribute('aria-expanded',min?'false':'true');}});
  r.classList.toggle('av-tudo',!!r._tudo);
  let b=document.getElementById('avMais');
  if(!ocultos&&!r._tudo){if(b)b.remove();return;}
  if(!b){b=document.createElement('button');b.type='button';b.id='avMais';b.className='av-mais no-print av-pre';
    b.addEventListener('click',()=>{r._tudo=!r._tudo;avisoDesliza(r,avisoArruma);avisoBase();});r.appendChild(b);void b.offsetWidth;b.classList.remove('av-pre');}
  const esc2=fx.slice(0,ocultos),pior=esc2.some(e=>e.classList.contains('av-erro'))?'erro':esc2.some(e=>e.classList.contains('av-atencao'))?'atencao':'info';
  const rot=r._tudo?'Recolher':(ocultos<fx.length?'+':'')+ocultos+(ocultos>1?' avisos':' aviso'),nome=r._tudo?'Recolher a lista de avisos':'Mostrar '+(ocultos<fx.length?'mais ':'')+ocultos+(ocultos>1?' avisos':' aviso');
  const h=(r._tudo?'':AV_ICO[pior])+'<span>'+rot+'</span>';if(b._h!==h){b._h=h;b.innerHTML=h;}
  b.className=b.className.replace(/\bavd-\w+\b/g,'').trim()+' avd-'+pior;b.setAttribute('aria-expanded',r._tudo?'true':'false');b.setAttribute('aria-label',nome);b.title=nome;
}catch(e){}}
/* abre o detalhe e os botões de um aviso compacto (ou fecha de novo); um aberto por vez */
function avisoAbre(el){const r=avisoRaiz();if(!r||!el.classList.contains('av-rico'))return;const ab=!el._aberto;avisoVivos().forEach(e=>{e._aberto=false;});el._aberto=ab;avisoDesliza(r,avisoArruma);avisoBase();}
function avisoSemMovimento(){try{return document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return true;}}
/* a pilha muda de tamanho: os outros cartões deslizam até o lugar novo em vez de pular (só transform, dentro da região) */
function avisoDesliza(raiz,mexer){const irm=[...raiz.children],antes=avisoSemMovimento()?null:irm.map(e=>e.getBoundingClientRect().top);mexer();if(!antes)return;
  irm.forEach((e,i)=>{if(!e.isConnected||e.classList.contains('av-sai')||e.classList.contains('av-pre'))return;const d=antes[i]-e.getBoundingClientRect().top;if(!d)return;
    e.style.transition='none';e.style.transform='translateY('+d+'px)';void e.offsetWidth;e.style.transition='';e.style.transform='';});}
/* sobe a pilha acima do que estiver preso no rodapé (botões da janela no celular, barra de seleção, faixa do preview) */
function avisoBase(){const raiz=avisoRaiz();if(!raiz||!raiz.children.length)return;let b=0;
  /* #464: confere em voltas. Um rodapé pode estar apoiado em outro (no preview, a paginação da Gestão fica em cima da faixa laranja):
     conta quem encosta no fundo da tela OU no topo do que já foi reservado, até parar de crescer. */
  try{const H=innerHeight,rr=raiz.getBoundingClientRect(),rs=[...document.querySelectorAll(AV_FUNDO)].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height&&r.top>H*.55&&r.right>rr.left&&r.left<rr.right);
    for(let i=0;i<4;i++){let n=b;rs.forEach(r=>{if(r.bottom>=H-24-b)n=Math.max(n,H-r.top);});if(n===b)break;b=n;}}catch(e){}
  raiz.style.setProperty('--av-base',Math.round(b)+'px');}
function avisoBaseDepois(){const r=avisoRaiz();if(AV_RAF||!r||!r.children.length)return;const f=()=>{AV_RAF=0;avisosConferem();if(avisoJanela()!==!!r._jan||avisoMenu()!==!!r._menu)avisoArruma();avisoBase();};AV_RAF=typeof requestAnimationFrame==='function'?requestAnimationFrame(f):setTimeout(f,16);}
/* aviso de uma tela some quando deixa de valer (trocou de tela ou de aba, a pendência acabou) */
function avisosConferem(){const r=avisoRaiz();if(!r)return;avisoVivos().forEach(e=>{const o=e._o;if(!o||typeof o.vale!=='function'||e.classList.contains('av-sai'))return;let ok=false;try{ok=!!o.vale();}catch(err){}if(!ok)avisoFechar(e,'tela');});}
function avisoLiga(){if(AV_PRONTO)return;AV_PRONTO=true;try{
  const mo=new MutationObserver(avisoBaseDepois);['modalRoot','view'].forEach(id=>{const e=document.getElementById(id);if(e)mo.observe(e,{childList:true});});mo.observe(document.body,{childList:true});
  addEventListener('resize',avisoBaseDepois);['click','keyup'].forEach(ev=>document.addEventListener(ev,avisoBaseDepois,true));   // menu abre e fecha por classe: confere depois do clique
  document.addEventListener('scroll',avisoBaseDepois,{capture:true,passive:true});}catch(e){}}
function avisoTempo(el,ms){clearTimeout(el._t);el._resta=ms||0;if(!ms)return;el._ini=Date.now();el._t=setTimeout(()=>avisoFechar(el,'tempo'),ms);}
function avisoPausa(el,parar){if(!el._resta)return;if(parar){clearTimeout(el._t);el._resta=Math.max(1500,el._resta-(Date.now()-el._ini));el._parado=true;}else if(el._parado){el._parado=false;avisoTempo(el,el._resta);}}
function avisoMiolo(o,tipo,fixo){const ac=(o.acoes||[]).map((a,i)=>`<button type="button" class="av-b${a.primaria?' pri':''}" data-av-a="${i}">${esc(a.rotulo)}</button>`).join('');
  const rf=o.rotuloFechar||(fixo?'Ignorar':'Fechar');
  return `<span class="av-ic">${AV_ICO[tipo]}</span><div class="av-c">${o.titulo?`<b class="av-t">${esc(o.titulo)}</b>`:''}${o.texto?`<span class="av-m">${o.html?o.texto:esc(o.texto)}</span>`:''}${ac?`<div class="av-a">${ac}</div>`:''}</div><span class="av-n" hidden></span><button type="button" class="av-x" data-av-x aria-label="${esc(rf)} este aviso" title="${esc(rf)}">${AV_X}</button>`;}
function aviso(o){try{if(typeof o==='string')o={texto:o};o=o||{};const raiz=avisoRaiz();if(!raiz)return null;
  if(avisoIgnorado(o))return null;
  const tipo=AV_ICO[o.tipo]?o.tipo:'ok',acoes=o.acoes||[];
  const fixo=o.ms?false:(o.fixo!=null?!!o.fixo:acoes.length>0);
  const txt=String(o.texto||'')+String(o.titulo||'');
  const ms=fixo?0:(o.ms||Math.min(7000,Math.max(2200,1400+(o.html?txt.replace(/<[^>]*>/g,''):txt).length*45)));
  const chave=o.id||(tipo+'|'+(o.titulo||'')+'|'+(o.texto||''));
  avisoLiga();
  let el=avisoAchar(chave);
  if(el){ // já está na tela: o que tem id só atualiza o texto; o resto conta as repetições (×N) em vez de empilhar
    if(o.id){el._o=o;const h=avisoMiolo(o,tipo,fixo);if(h!==el._h){el._h=h;el.className=el.className.replace(/\bav-(ok|info|atencao|erro)\b/,'av-'+tipo);el.innerHTML=h;avisoArruma();}}   // mesmo texto: não mexe (o foco pode estar num botão dele)
    else{el._n=(el._n||1)+1;const n=el.querySelector('.av-n');if(n){n.hidden=false;n.dataset.n='×'+el._n;n.setAttribute('aria-label','repetido '+el._n+' vezes');n.classList.remove('av-pulso');void n.offsetWidth;n.classList.add('av-pulso');}}
    avisoTempo(el,ms);return el;}
  el=document.createElement('div');el._o=o;el._n=1;el.dataset.av=chave;if(o.id)el.id=o.id;
  el.className=(o._toast?'toast ':'av-fixo ')+'av av-'+tipo+(acoes.length||o.titulo?' av-rico':'')+(o.classe?' '+o.classe:'')+' no-print av-pre';
  el.setAttribute('role',tipo==='erro'?'alert':'status');
  el.innerHTML=el._h=avisoMiolo(o,tipo,fixo);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-av-a],[data-av-x]');if(!b){if(!e.target.closest('a'))avisoAbre(el);return;}const oo=el._o||o;
    if(b.hasAttribute('data-av-x')){avisoFechar(el,'usuario');return;}
    const a=(oo.acoes||[])[+b.dataset.avA];if(!a)return;if(!a.manter)avisoFechar(el,'acao');try{a.fn&&a.fn();}catch(err){console.error(err);}});
  el.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();avisoFechar(el,'usuario');}
    else if((e.key==='Enter'||e.key===' ')&&e.target.getAttribute&&e.target.getAttribute('aria-expanded')!=null&&e.target.closest('.av-c')){e.preventDefault();avisoAbre(el);}});
  el.addEventListener('pointerenter',()=>avisoPausa(el,true));el.addEventListener('pointerleave',()=>avisoPausa(el,false));
  el.addEventListener('focusin',()=>avisoPausa(el,true));el.addEventListener('focusout',()=>avisoPausa(el,false));
  avisoDesliza(raiz,()=>raiz.appendChild(el));
  void el.offsetWidth;el.classList.remove('av-pre');   // entra a partir do estado inicial; se fechar no meio, a saída parte de onde estiver
  avisoArruma();avisoTempo(el,ms);avisoBase();return el;}catch(e){try{console.error(e);}catch(_){}return null;}}
function avisoFechar(alvo,motivo){const el=avisoAchar(alvo);if(!el||el._saindo)return false;el._saindo=true;clearTimeout(el._t);const o=el._o||{};
  if(motivo==='usuario')avisoLembrar(o);
  try{o.aoFechar&&o.aoFechar(motivo||'');}catch(e){console.error(e);}
  const tirar=()=>{const r=el.parentNode;if(!r)return;if(r.id==='toastRoot')avisoDesliza(r,()=>{el.remove();avisoArruma();});else el.remove();};
  if(!el.isConnected)return true;
  if(el.contains(document.activeElement)){try{document.activeElement.blur();}catch(e){}}
  el.classList.add('av-sai');if(avisoSemMovimento())tirar();else setTimeout(tirar,180);return true;}
/* Esc sem janela aberta: fecha o aviso mais recente (chamado pelo ouvinte geral do Esc) */
function avisoFecharTopo(){const v=avisoVivos().filter(e=>!e.classList.contains('av-oc'));return v.length?avisoFechar(v[v.length-1],'usuario'):false;}   // o que está recolhido na etiqueta não conta: o Esc não fecha o que não está à vista
function avisoDaTela(o){setTimeout(()=>{try{if(typeof o.vale!=='function'||o.vale())aviso(o);}catch(e){}},0);return '';}
const TOAST_ATENCAO=/\b(erro|falh|não foi possível|não deu|não consegui|sem conexão|sem internet|inválid|sem espaço)/i;
function toastHtml(msg,ms){toast(msg,ms,true);}   // só para mensagem com marcação nossa; o texto digitado dentro dela tem de vir com esc()
function toast(msg,ms,html){aviso({texto:String(msg==null?'':msg),html:!!html,ms:ms||0,_toast:true,tipo:TOAST_ATENCAO.test(String(msg))?'atencao':'ok'});}
function modal(html,wide,noBg){if(typeof estSugFechar==='function')estSugFechar();$('#modalRoot').innerHTML=`<div class="modal-overlay"${noBg?'':' onclick="if(event.target===this)closeModal()"'}><div class="modal ${wide?'wide':''}">${html}</div></div>`;}
function closeModal(){if(typeof estSugFechar==='function')estSugFechar();const r=$('#modalRoot');
  /* #96: o campo focado que some ao fechar dispara onchange/onblur no Chrome, depois que o rascunho já foi zerado */
  const a=document.activeElement;if(a&&r&&a!==r&&r.contains(a)){a.onchange=a.onblur=a.oninput=null;}
  r.innerHTML='';}
const icoX=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>`;
const icoPlus=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>`;
const icoEdit=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`;
const icoTrash=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>`;
const icoWarn=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 9v4M12 17h.01M10.3 3.9l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>`;
const icoOk=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9 12l2 2 4-4"/></svg>`;

