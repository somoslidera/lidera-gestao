/* ---- padrão de página (#483; tela piloto: Financeiro › Lançamentos › Lançamentos Realizados) ----
   O esqueleto que as telas de lista vão usar, peça por peça. Nada disto vai para o banco: o que a pessoa escolhe fica no aparelho,
   numa chave com o id de quem está logado (pgChave), como o menu lateral.

   1. Lateral direita de filtros (pgLayHTML + pgLatHTML): os filtros avançados ficam numa coluna à direita da tabela, que abre e
      recolhe pelo botão Filtros da barra presa (marque o botão com data-pg-lat-bt). Nasce fechada; aberta/fechada vale para todas
      as telas que usam a lateral (flow_pg_lateral_<id>). No celular (até 640 px) vira gaveta por cima da tela, com fundo escuro,
      X, o fundo e o Esc fechando; a gaveta começa sempre fechada.
   2. Indicadores recolhíveis (pgIndBtHTML + pgIndFaixaHTML + a classe pg-ind no .kpi-sec): o botão Recolher troca os cartões por
      uma faixa fina com os números principais. Guardado por pessoa e por tela (flow_pg_ind_<tela>_<id>); sem escolha, até
      1024 px começa recolhido e no computador, aberto. A folha impressa sai com os cartões.
   3. Paginação (pgPaginar): a tela desenha TODAS as linhas já filtradas e ordenadas; a página só esconde as de fora, por uma regra
      de CSS que olha a posição da linha (nth-child). Assim a busca filtra antes de paginar, a ordenação por cabeçalho (#105)
      ordena o conjunto todo (o maior valor cai na página 1) e a impressão, que copia a tela, sai com todas as linhas filtradas.
      Tamanho 25 · 50 · 100 · todas, lembrado por tabela (flow_pg_tam_<tabela>_<id>). */
function pgChave(nome){return 'flow_pg_'+nome+'_'+String((typeof PERFIL!=='undefined'&&PERFIL&&PERFIL.id)||(typeof DONO_UID!=='undefined'&&DONO_UID)||'local');}
function pgLer(nome){try{return localStorage.getItem(pgChave(nome));}catch(e){return null;}}
function pgGravar(nome,v){try{localStorage.setItem(pgChave(nome),v);}catch(e){}}
function pgCelular(){return innerWidth<=640;}

/* 1. lateral direita */
let PG_LAT_CEL=false;   // gaveta do celular: só na memória, começa fechada
function pgLatAberta(){return pgCelular()?PG_LAT_CEL:pgLer('lateral')==='1';}
/* o botão da barra diz o que o clique faz; no celular é sempre "Filtros" (a gaveta cobre o botão) */
function pgLatBtTxt(){return pgCelular()?'Filtros':pgLatAberta()?'Recolher filtros':'Mais filtros';}
function pgLayHTML(principal,lateral){return `<div class="pg-lay${pgLatAberta()&&!pgCelular()?' pg-lat-on':''}"><div class="pg-lay-main">${principal}</div>${lateral||''}</div>`;}
function pgLatHTML(o){o=o||{};const ab=pgLatAberta(),tit=o.titulo||'Filtros';
  return `<div class="pg-lat-fundo no-print" data-pg-lat-fundo onclick="pgLatAlterna(false)"${ab&&pgCelular()?'':' hidden'}></div>
  <aside class="pg-lat no-print" id="${o.id||'pgLat'}" role="${pgCelular()?'dialog':'group'}" aria-label="${esc(tit)}"${ab?'':' hidden'}>
    <div class="pg-lat-cab"><b>${esc(tit)}</b><button type="button" class="pg-lat-x" id="pgLatFechar" aria-label="Fechar os filtros" title="Fechar" onclick="pgLatAlterna(false)">${pgCelular()?'✕':`<span>Recolher</span>${ICO_SETA}`}</button></div>
    <div class="pg-lat-corpo">${o.corpo||''}</div>
    ${o.rodape?`<div class="pg-lat-pe">${o.rodape}</div>`:''}
  </aside>`;}
function pgLatAlterna(v){const ab=v==null?!pgLatAberta():!!v;
  if(pgCelular())PG_LAT_CEL=ab;
  else pgGravar('lateral',ab?'1':'0');
  pgLatAplica();
  if(ab){const a=document.querySelector('#view .pg-lat:not([hidden])');if(a&&pgCelular()){const x=a.querySelector('.pg-lat-x');if(x)try{x.focus({preventScroll:true});}catch(e){}}}}
function pgLatAplica(){const ab=pgLatAberta(),cel=pgCelular();
  document.querySelectorAll('#view .pg-lat').forEach(a=>{a.hidden=!ab;a.setAttribute('role',cel?'dialog':'group');});
  document.querySelectorAll('#view [data-pg-lat-fundo]').forEach(f=>{f.hidden=!(ab&&cel);});
  document.querySelectorAll('#view [data-pg-lat-bt]').forEach(b=>{b.setAttribute('aria-expanded',ab?'true':'false');const t=b.querySelector('[data-pg-lat-txt]');if(t)t.textContent=pgLatBtTxt();});
  document.querySelectorAll('#view .pg-lay').forEach(l=>l.classList.toggle('pg-lat-on',ab&&!cel));
  if(ab&&!cel&&typeof abasAltPara==='function')document.querySelectorAll('#view .pg-lat').forEach(a=>{const v=document.getElementById('view'),rol=innerWidth<=900?null:v&&v.closest('.content');a.style.setProperty('--pg-lat-top',(abasAltPara(a,rol)+12)+'px');});   // presa abaixo das abas fixas
  if(typeof thfAjusta==='function')thfAjusta();}
window.addEventListener('popstate',()=>{PG_LAT_CEL=false;});   // trocou de tela pelo voltar: a gaveta não reabre sozinha
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||!PG_LAT_CEL||document.querySelector('#modalRoot .modal,#uxConfirm,.msel.open'))return;e.preventDefault();pgLatAlterna(false);});

/* 2. indicadores recolhíveis */
/* sem escolha, recolhe até 1024 px; a tela cujos cartões quebram em mais de uma linha abaixo de 1280 px (Lista e Histórico de compras, #472) põe o limite dela em PG_IND_ATE */
const PG_IND_ATE={compras:1279,historico:1279};
function pgIndRecolhido(tela){const v=pgLer('ind_'+tela);if(v==='1')return true;if(v==='0')return false;return innerWidth<=(PG_IND_ATE[tela]||1024);}
function pgIndDefine(tela,rec){pgGravar('ind_'+tela,rec?'1':'0');pgIndAplica(tela);}
function pgIndAlterna(tela){pgIndDefine(tela,!pgIndRecolhido(tela));}
function pgIndBtTxt(rec){return rec?'Mostrar':'Recolher';}
function pgIndBtHTML(tela){const rec=pgIndRecolhido(tela);
  return `<button type="button" class="pg-ind-bt no-print" aria-expanded="${rec?'false':'true'}" onclick="pgIndAlterna('${tela}')" title="Mostrar ou recolher os indicadores"><span>${pgIndBtTxt(rec)}</span>${ICO_SETA}</button>`;}
/* item da faixa: {rot, val (HTML), cor}; com js vira botão que faz o mesmo que o cartão (ex.: filtrar os críticos), com on = filtro ligado e dica no title */
function pgIndFaixaHTML(itens){return `<div class="pg-ind-faixa no-print">${(itens||[]).filter(Boolean).map(i=>{const tag=i.js?'button':'div';
  return `<${tag}${i.js?` type="button" onclick="${i.js}" aria-pressed="${!!i.on}"`:''} class="pg-ind-it${i.js?' pg-ind-ac':''}${i.on?' on':''}"${i.id?` data-kpi="${i.id}"`:''}${i.dica?` title="${esc(i.dica)}"`:''}><span class="pg-ind-l">${esc(i.rot)}</span><b${i.cor?` style="color:${i.cor}"`:''}>${i.val}</b></${tag}>`;}).join('')}</div>`;}
function pgIndCls(tela){return ' pg-ind pg-ind-'+tela+(pgIndRecolhido(tela)?' pg-ind-rec':'');}
function pgIndAplica(tela){const rec=pgIndRecolhido(tela);
  document.querySelectorAll('#view .pg-ind-'+tela).forEach(s=>{s.classList.toggle('pg-ind-rec',rec);const b=s.querySelector('.pg-ind-bt');
    if(b){b.setAttribute('aria-expanded',rec?'false':'true');const t=b.querySelector('span');if(t)t.textContent=pgIndBtTxt(rec);}});
  if(typeof thfAjusta==='function')thfAjusta();}

/* 3. paginação */
const PG_TAMS=[25,50,100,0];   // 0 = todas
const PG_PAG={},PG_CFG={};
function pgTam(id){const v=parseInt(pgLer('tam_'+id),10);return PG_TAMS.includes(v)?v:50;}
function pgPagInicio(id){PG_PAG[id]=1;}
/* id: nome da tabela; total: linhas já filtradas; cfg (só na 1ª vez ou quando muda): {alvos:['#idDoTbody',…], nav:'#idDaNavegacao'} */
function pgPaginar(id,total,cfg){if(cfg)PG_CFG[id]=cfg;cfg=PG_CFG[id];if(!cfg)return;if(total!=null)cfg.total=total;total=cfg.total||0;
  const tam=pgTam(id),np=tam?Math.max(1,Math.ceil(total/tam)):1;let p=Math.min(Math.max(1,PG_PAG[id]||1),np);PG_PAG[id]=p;
  const ini=tam?(p-1)*tam:0,fim=tam?Math.min(total,ini+tam):total;
  let st=document.getElementById('pgSt_'+id);if(!st){st=document.createElement('style');st.id='pgSt_'+id;document.head.appendChild(st);}
  /* linha de tabela fora da página: visibility:collapse (some sem perder a largura das colunas, que não pulam ao trocar de página ou ordenar); cartão: display:none */
  const fora=a=>`#view ${a}>:not(:nth-child(n+${ini+1})),#view ${a}>:nth-child(n+${fim+1})`;
  st.textContent=tam&&total>tam?cfg.alvos.map(a=>`${fora(a).replace(/>:/g,'>tr:')}{visibility:collapse!important}${fora(a).replace(/>:/g,'>:not(tr):')}{display:none!important}`).join(''):'';
  const nav=document.querySelector('#view '+cfg.nav);if(nav)nav.innerHTML=pgNavHTML(id,total,p,np,ini,fim,tam);}
function pgNavHTML(id,total,p,np,ini,fim,tam){if(total<=PG_TAMS[0])return '';
  const bt=(n,txt,rot,on)=>`<button type="button" class="pg-pag-bt${on?' on':''}"${on?' aria-current="page"':''}${n<1||n>np?' disabled':''} aria-label="${rot}" onclick="pgIr('${id}',${n})">${txt}</button>`;
  const nums=[];for(let n=1;n<=np;n++){if(n===1||n===np||Math.abs(n-p)<=1)nums.push(n);else if(nums[nums.length-1]!=='…')nums.push('…');}
  const tams=PG_TAMS.map(t=>`<option value="${t}"${t===tam?' selected':''}>${t||'Todas'}</option>`).join('');
  return `<div class="pg-pag-info">${tam?`${fmtN(ini+1)}–${fmtN(fim)} de ${fmtN(total)}`:`${fmtN(total)} de ${fmtN(total)}`}</div>
    ${np>1?`<div class="pg-pag-nums" role="group" aria-label="Páginas">${bt(p-1,'‹','Página anterior')}${nums.map(n=>n==='…'?'<span class="pg-pag-ret" aria-hidden="true">…</span>':bt(n,n,'Página '+n,n===p)).join('')}${bt(p+1,'›','Próxima página')}</div>`:''}
    <label class="pg-pag-tam">Por página <select class="input" aria-label="Linhas por página" onchange="pgTamMuda('${id}',this.value)">${tams}</select></label>`;}
function pgIr(id,n){PG_PAG[id]=n;pgPaginar(id);const c=PG_CFG[id],a=c&&c.alvos.map(x=>document.querySelector('#view '+x)).find(x=>x&&x.offsetParent);
  const topo=a&&(a.closest('[data-pg-topo]')||a.closest('table')||a);if(topo&&topo.getBoundingClientRect().top<0)try{topo.scrollIntoView({block:'start'});}catch(e){}}
function pgTamMuda(id,v){pgGravar('tam_'+id,String(parseInt(v,10)||0));PG_PAG[id]=1;pgPaginar(id);}
