/* ===================== GESTÃO DE PROJETOS · cockpit da carteira (admin) =====================
   Tudo é derivado do que já existe (dados._projeto) + o registro de reuniões (dados._crm).
   Salva por merge de chave (adminSaveKeys), sem tocar nos dados que o cliente usa no app. */
const GP_DIAS_ATENCAO=15, GP_DIAS_CRITICO=30;
const GP_AGUARDA='Aguardando plano de guerra';   // Onboarding terminou e o PDF do Plano de Guerra ainda não foi importado
function gpFaseParaTarefa(i){return (i.etapa&&i.etapa!=='Sem plano'&&i.etapa!=='Concluído'&&i.etapa!==GP_AGUARDA)?i.etapa:'Outras';}
const GP_TIPOS_REUNIAO=['Acompanhamento','Onboarding','Diagnóstico','Apresentação do Plano de Guerra','Entrega de etapa','Treinamento','Extra'];
/* o painel abre no Início; só com um cliente aberto (F5) volta à última tela. Decidido aqui, fora do afterAuth (fluxo de autenticação intocado) */
let adminModo=(function(){try{if(!sessionStorage.getItem('flow_adm_org'))return 'inicio';return localStorage.getItem('flow_admin_modo')||'gestao';}catch(e){return 'inicio';}})();
const GP_DEF={q:'',etapa:'',sit:'',reun:'',seg:'',cons:'',resp:'',grupo:'',ord:'critico',oinv:false,view:'tabela',nord:'fat',ndir:'desc',cob:'',res:'',tq:'',tst:'abertas',tgrp:'prazo',tplano:false,pp:25};
let GP=Object.assign({},GP_DEF,(function(){try{return JSON.parse(localStorage.getItem('flow_gp')||'{}');}catch(e){return {};}})());
function gpPersist(){try{localStorage.setItem('flow_gp',JSON.stringify(GP));}catch(e){}}
/* ===== Painel Lidera → Início (03/12/2026): a tela de entrada depois do login de admin/consultor.
   Cards amplos para as áreas do painel, sobre um fundo orbital (marinho e latão da Lidera). O cliente final
   continua entrando direto no app dele; abrir um cliente pelo painel também não passa por aqui. */
const HUB_ICO={
  gestao:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M8 4v16"/><path d="M11.5 13.5l1.8 1.8 3.2-3.6"/></svg>',
  clientes:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l1.6-5h14.8L21 10"/><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12.5V20h14v-7.5"/><path d="M10 20v-4h4v4"/></svg>',
  educacao:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-5"/><path d="M22 10v6"/></svg>',
  uso:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M6 16v-4M11 16V8M16 16v-6M21 16V5"/></svg>',
  config:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
  seta:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'};
function hubContagem(){const arqd=o=>!!(o.dados&&o.dados._arquivado),dem=o=>!!(o.dados&&o.dados._demo);const orgs=(typeof ADMIN_ORGS!=='undefined'&&ADMIN_ORGS)||[];
  const ativos=orgs.filter(o=>!arqd(o)&&!dem(o)&&!(typeof grupoDe==='function'&&grupoDe(o)));return {ativos:ativos.length,arq:orgs.filter(o=>arqd(o)&&!dem(o)).length};}
function hubSaudacao(){const h=new Date().getHours();return h<12?'Bom dia':h<18?'Boa tarde':'Boa noite';}
/* Início, ao lado da saudação (3 colunas): (1) a semana ISO em destaque no meio de uma rosca que mostra quantas das
   semanas do ano já passaram; (2) calendário do mês
   começando no domingo, com ‹ › para navegar e "Hoje" para voltar. Tudo pela data local do aparelho. */
function isoSemana(d){const t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));const dia=t.getUTCDay()||7;t.setUTCDate(t.getUTCDate()+4-dia);
  const ini=new Date(Date.UTC(t.getUTCFullYear(),0,1));return Math.ceil(((t-ini)/86400000+1)/7);}
function hubAno(){const d=new Date(),ano=d.getFullYear();const diaAno=Math.round((new Date(ano,d.getMonth(),d.getDate())-new Date(ano,0,1))/86400000)+1;
  const total=((ano%4===0&&ano%100!==0)||ano%400===0)?366:365;const falta=total-diaAno;return {d,ano,diaAno,total,falta,resto:falta/total,tri:Math.floor(d.getMonth()/3)+1};}
function hubTempoHTML(){const a=hubAno();const sem=isoSemana(a.d),tot=isoSemana(new Date(a.ano,11,28));
  // rosca: o arco é a parte do ano já percorrida, em semanas ISO (semana atual / semanas do ano)
  const R=44,C=2*Math.PI*R,prog=Math.min(1,sem/tot),off=C*(1-prog);
  return `<aside class="hub-tempo" data-hub-tempo aria-label="Semana do ano">
    <div class="ht-tit">Semana</div>
    <div class="ht-rosca" data-hub-semana="${sem}" data-hub-prog="${Math.round(prog*1000)/10}" role="img" aria-label="Semana ${sem} de ${tot} de ${a.ano}" title="Semana ISO ${sem} de ${tot} · ${a.ano}">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs><linearGradient id="htArco" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D6BE8C"/><stop offset="1" stop-color="#A48A57"/></linearGradient></defs>
        <circle class="ht-trilho" cx="50" cy="50" r="${R}"/>
        <circle class="ht-arco" cx="50" cy="50" r="${R}" stroke="url(#htArco)" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" style="--ht-c:${C.toFixed(2)}"/>
      </svg>
      <div class="ht-meio"><b>${sem}</b><span>de ${tot}</span></div>
    </div>
  </aside>`;}
let HUB_CAL_DESLOC=0;
function hubCalNav(n){HUB_CAL_DESLOC=n===0?0:HUB_CAL_DESLOC+n;hubCalTroca();}
function hubCalVai(ano,mes){const a=new Date();HUB_CAL_DESLOC=(ano-a.getFullYear())*12+(mes-a.getMonth());hubCalTroca();}
// troca só o miolo do cartão: o cartão não é recriado, então a animação de entrada não se repete
function hubCalTroca(){const el=document.querySelector('[data-hub-cal]');if(!el)return;const t=document.createElement('div');t.innerHTML=hubCalHTML();const n=t.firstElementChild;if(n)el.innerHTML=n.innerHTML;}
function hubCalHTML(){const agora=new Date();const ref=new Date(agora.getFullYear(),agora.getMonth()+HUB_CAL_DESLOC,1);const ano=ref.getFullYear(),mes=ref.getMonth();
  const ehMesAtual=ano===agora.getFullYear()&&mes===agora.getMonth(),hoje=agora.getDate();
  const primeiro=ref.getDay(),nDias=new Date(ano,mes+1,0).getDate();
  const MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const anoHoje=agora.getFullYear(),anos=[];for(let y=Math.min(ano,anoHoje-5);y<=Math.max(ano,anoHoje+5);y++)anos.push(y);
  const cels=[];for(let i=0;i<primeiro;i++)cels.push('<span class="hc-d fora"></span>');
  for(let n=1;n<=nDias;n++){const dw=(primeiro+n-1)%7,h=ehMesAtual&&n===hoje;cels.push(`<span class="hc-d${h?' hoje':''}${dw===0||dw===6?' fim':''}"${h?' aria-current="date"':''}>${n}</span>`);}
  return `<aside class="hub-cal" data-hub-cal aria-label="Calendário">
    <div class="hc-top"><div class="hc-mes" data-hub-cal-mes="${ano}-${mes+1}"><select class="hc-sel" data-hub-cal-selmes aria-label="Mês" onchange="hubCalVai(${ano},+this.value)">${MESES.map((m,k)=>`<option value="${k}" ${k===mes?'selected':''}>${m}</option>`).join('')}</select><select class="hc-sel hc-sel-ano" data-hub-cal-selano aria-label="Ano" onchange="hubCalVai(+this.value,${mes})">${anos.map(y=>`<option value="${y}" ${y===ano?'selected':''}>${y}</option>`).join('')}</select></div>
      <div class="hc-nav">${HUB_CAL_DESLOC?`<button type="button" class="hc-hoje" data-hub-cal-hoje onclick="hubCalNav(0)">Hoje</button>`:''}<button type="button" data-hub-cal-ant onclick="hubCalNav(-1)" title="Mês anterior" aria-label="Mês anterior">‹</button><button type="button" data-hub-cal-prox onclick="hubCalNav(1)" title="Próximo mês" aria-label="Próximo mês">›</button></div></div>
    <div class="hc-grade">${['D','S','T','Q','Q','S','S'].map((x,i)=>`<span class="hc-dsem${i===0||i===6?' fim':''}">${x}</span>`).join('')}${cels.join('')}</div>
  </aside>`;}
function hubCards(){const c=hubContagem();const mods=(typeof FORMACAO!=='undefined'&&FORMACAO&&Array.isArray(FORMACAO.modulos))?FORMACAO.modulos.length:null;
  const pl=(n,s,p)=>n+' '+(n===1?s:p);
  return [
    {id:'gestao',t:'Gestão de projetos',d:'Etapas, reuniões e tarefas de cada cliente no Programa',m:pl(c.ativos,'projeto ativo','projetos ativos'),ir:"adminSetModo('gestao')",big:true},
    {id:'clientes',t:'Clientes',d:'Restaurantes, unidades, acessos e cadastro',m:pl(c.ativos,'cliente ativo','clientes ativos')+(c.arq?' · '+c.arq+' arquivado'+(c.arq===1?'':'s'):''),ir:"adminSetModo('clientes')",big:true},
    IS_SUPER?{id:'educacao',t:'Educação',d:'Formação em Gestão: vídeos e materiais que os clientes veem no app',m:mods==null?'Formação em Gestão':pl(mods,'módulo','módulos'),ir:"admIr('educacao')"}:null,
    {id:'uso',t:'Uso',d:'Quem está usando o Flow, e quanto',m:'Últimos dias, por restaurante',ir:"adminSetModo('uso')"},
    {id:'config',t:'Configurações',d:IS_SUPER?'Consultores, demonstrações, erros de tela e aparência':'Novo cliente, erros de tela e aparência',m:'Ajustes do painel',ir:"adminSetModo('config')"}
  ].filter(Boolean);}
function hubPrimeiroNome(){const pf=(typeof PERFIL!=='undefined'&&PERFIL)||{};const n=String(pf.nome||'').trim().split(/\s+/)[0];if(n)return n;
  const e=String(pf.email||'').split('@')[0].split(/[._\-+0-9]/)[0];return /^[a-zà-ú]{2,}$/i.test(e)?e.charAt(0).toUpperCase()+e.slice(1).toLowerCase():'';}
function hubHTML(){const nome=hubPrimeiroNome();HUB_CAL_DESLOC=0;
  const cards=hubCards();const alertas=(adminErrosHTML()||'')+(adminCertsHTML()||'');
  return `<section class="hub" data-hub>
    <header class="hub-top"><div><div class="hub-eyebrow">${esc(new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'}))}</div>
      <h1 class="hub-h">${hubSaudacao()}${nome?', '+esc(nome):''}</h1><p class="hub-sub">Por onde vamos começar hoje?</p></div>
      ${hubTempoHTML()}${hubCalHTML()}</header>
    ${alertas?`<div class="hub-alertas">${alertas}</div>`:''}
    <div class="hub-grid">${cards.map((c,i)=>`<button type="button" class="hub-card${c.big?' hub-big':''}" data-hub-card="${c.id}" onclick="${c.ir}" style="--i:${i}">
      <span class="hub-ico" aria-hidden="true">${HUB_ICO[c.id]}</span>
      <span class="hub-txt"><span class="hub-t">${c.t}</span><span class="hub-d">${c.d}</span></span>
      <span class="hub-pe"><span class="hub-m">${c.m}</span><span class="hub-seta" aria-hidden="true">${HUB_ICO.seta}</span></span>
      <span class="hub-fundo" aria-hidden="true">${HUB_ICO[c.id]}</span></button>`).join('')}</div>
  </section>`;}
function adminConfigHTML(){const escuro=document.body.classList.contains('dark');const nErr=(typeof ADMIN_ERROS!=='undefined'&&ADMIN_ERROS)?ADMIN_ERROS.length:null;
  const it=[
    IS_SUPER?{t:'Consultores',d:'Parceiros que revendem o Flow e a carteira de cada um',b:'Abrir',ir:"admIr('consultores')"}:null,
    {t:'Novo cliente',d:'Cadastrar um restaurante e depois criar o acesso do responsável',b:'Cadastrar',ir:'novoCliente()'},
    IS_SUPER?{t:'Restaurantes de demonstração',d:'Contas fictícias para apresentar o Flow',b:'Ver',ir:"adminTab='demo';adminSetModo('clientes')"}:null,
    IS_SUPER?{t:'Certificados digitais',d:(()=>{if(typeof ADMIN_CERTS==='undefined'||!ADMIN_CERTS){if(typeof adminCertsCarregar==='function')setTimeout(adminCertsCarregar,300);return 'Validade do e-CNPJ de cada cliente (notas da Sefaz e bancos), com aviso pelo WhatsApp';}
      const it=certsAgrupar(ADMIN_CERTS),p=it.filter(c=>c.dias<=CERT_ADMIN_DIAS).length;return it.length?it.length+' certificado'+(it.length>1?'s':'')+(p?' · '+p+' vence'+(p>1?'m':'')+' em '+CERT_ADMIN_DIAS+' dias ou menos':' · nenhum perto de vencer'):'Nenhum certificado cadastrado nos clientes';})(),b:'Ver',ir:'adminCertsModal()'}:null,
    IS_SUPER?{t:'Saúde da NF-e',d:typeof nfeSaudeResumoTxt==='function'?nfeSaudeResumoTxt():'Uma linha por CNPJ, com aviso no WhatsApp quando para',b:'Ver',ir:'nfeSaudeModal()'}:null,
    {t:'Erros de tela',d:nErr==null?'Carregando…':nErr?nErr+' erro'+(nErr>1?'s':'')+' na tela dos clientes nos últimos 7 dias':'Nenhum erro na tela dos clientes nos últimos 7 dias',b:'Ver',ir:'adminErrosModal()',off:!nErr},
    {t:'Aparência do painel',d:(escuro?'Tema escuro':'Tema claro')+' neste aparelho (o app dos restaurantes tem o tema próprio)',b:escuro?'Usar o claro':'Usar o escuro',ir:'admTema()'}
  ].filter(Boolean);
  return `<div class="card card-pad adm-cfg" data-adm-config><p style="font-size:13px;color:var(--muted);margin-bottom:4px">Ajustes da ${IS_SUPER?'Lidera':'sua carteira'} no Flow. As configurações de cada restaurante ficam dentro do app dele.</p>
    ${it.map(x=>`<div class="adm-cfg-it"><div><b>${x.t}</b><span>${x.d}</span></div><button type="button" class="btn btn-ghost btn-sm" ${x.off?'disabled':''} onclick="${x.ir}">${x.b}</button></div>`).join('')}</div>`;}
/* ===== Painel: barra canônica ===== */
/* 03/12/2026. A mesma barra em TODAS as telas do painel (Início, Gestão, Clientes,
   Educação, Uso, Configurações, Consultores): Voltar · marca · navegação principal · Sair, presa no topo. Abaixo, o
   cabeçalho da página (admCabHTML: título, subtítulo e ações da página) e a faixa de submenu da página (#admin_modo).
   Voltar: com cliente aberto volta à lista; senão, à tela anterior do painel (ADM_PILHA); sem histórico, ao Início. */
let ADM_PILHA=[];
const ADM_ICO={inicio:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>',
  voltar:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  sair:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M14 17l5-5-5-5"/><path d="M19 12H9"/></svg>'};
function admOv(id){const e=document.getElementById(id);return !!e&&e.style.display==='block';}
function admTelaAtual(){if(admOv('formAdminScreen'))return 'educacao';if(admOv('consScreen'))return 'consultores';return adminModo||'inicio';}
function admNav(){return [{id:'gestao',t:'Gestão de projetos',c:'Gestão'},{id:'clientes',t:'Clientes',c:'Clientes'},IS_SUPER?{id:'educacao',t:'Educação',c:'Educação'}:null,{id:'uso',t:'Uso',c:'Uso'},{id:'config',t:'Configurações',c:'Ajustes'}].filter(Boolean);}
function admPodeVoltar(){const t=admTelaAtual();return t!=='inicio'||!!adminSel||ADM_PILHA.length>0;}
function admTopoHTML(){const t=admTelaAtual();const at=t==='consultores'?'config':t;
  return `<div class="adm-top-in">
    <div class="adm-top-l"><button type="button" class="adm-voltar" data-adm-voltar onclick="admVoltar()" ${admPodeVoltar()?'':'disabled'} title="Voltar" aria-label="Voltar">${ADM_ICO.voltar}<span>Voltar</span></button>
      <button type="button" class="adm-marca" data-adm-inicio onclick="admIr('inicio')" ${t==='inicio'?'aria-current="page"':''} title="Ir para o Início do painel" aria-label="Flow · Início do painel">Flow <span>· ${IS_SUPER?'Painel Lidera':'Meu Painel'}</span></button></div>
    <nav class="adm-nav" aria-label="Painel">${admNav().map(n=>`<button type="button" data-adm-nav="${n.id}" ${n.id===at?'aria-current="page"':''} onclick="admIr('${n.id}')">${HUB_ICO[n.id]}<span class="l-full">${n.t}</span><span class="l-curta">${n.c}</span></button>`).join('')}</nav>
    <div class="adm-top-r"><button type="button" class="adm-tema" data-adm-tema onclick="admTema()" title="${document.body.classList.contains('dark')?'Usar o tema claro':'Usar o tema escuro'}" aria-label="${document.body.classList.contains('dark')?'Usar o tema claro':'Usar o tema escuro'}">${document.body.classList.contains('dark')?icoSun:icoMoon}</button><button type="button" class="adm-sair" data-adm-sair onclick="logout()" title="Sair" aria-label="Sair">${ADM_ICO.sair}<span>Sair</span></button></div>
  </div>`;}
function admTopoAjusta(){document.querySelectorAll('[data-adm-top] .adm-top-in').forEach(t=>{const nav=t.querySelector('.adm-nav');if(!nav)return;t.classList.remove('compacta','icones');
  if(innerWidth<=900||!nav.clientWidth)return;const vaza=()=>nav.scrollWidth>nav.clientWidth+1;
  if(vaza())t.classList.add('compacta');if(vaza())t.classList.add('icones');
  nav.querySelectorAll('[data-adm-nav]').forEach(b=>{b.title=t.classList.contains('icones')?b.querySelector('.l-full').textContent:'';});});}
window.addEventListener('resize',()=>{clearTimeout(window._admAjT);window._admAjT=setTimeout(admTopoAjusta,80);});
function admTopoRender(){const h=admTopoHTML();document.querySelectorAll('[data-adm-top]').forEach(e=>{e.innerHTML=h;});admTopoAjusta();painelSync();
  const a=document.querySelector('.adm-nav [aria-current="page"]');if(a&&a.scrollIntoView)try{a.scrollIntoView({block:'nearest',inline:'nearest'});}catch(e){}}
function admCabHTML(titulo,sub,acoes,secao){return `<div class="adm-cab" data-adm-cab><div class="adm-cab-txt">${secao?`<div class="adm-cab-secao">${secao}</div>`:''}<h1 class="adm-h1">${titulo}</h1>${sub?`<p class="adm-cab-sub">${sub}</p>`:''}</div>${acoes?`<div class="adm-cab-acoes">${acoes}</div>`:''}</div>`;}
function admCabModo(){const novo=`<button type="button" class="btn btn-primary btn-sm" onclick="novoCliente()">${icoPlus} Novo cliente</button>`;
  if(adminModo==='gestao')return admCabHTML('Gestão de projetos','Etapas, reuniões e tarefas de cada cliente no Programa');
  if(adminModo==='uso')return admCabHTML('Uso do Flow','Quem está usando o Flow, e quanto');
  if(adminModo==='config')return admCabHTML('Configurações','Ajustes do painel. As configurações de cada restaurante ficam dentro do app dele.');
  return admCabHTML('Clientes',IS_SUPER?'Restaurantes, unidades, acessos e cadastro':`Seus clientes${MY_LIMITE?` · limite ${MY_LIMITE}`:''}`,novo);}
function admTema(){const t=document.body.classList.contains('dark')?'light':'dark';try{localStorage.setItem('flow_theme_painel',t);}catch(e){}applyTheme(t,true);admTopoRender();if(admTelaAtual()==='config'&&!adminSel)renderAdmin();}
async function admIr(dest,semPilha){const atual=admTelaAtual();
  if(dest===atual&&!adminSel&&dest!=='educacao'&&dest!=='consultores'){renderAdmin();return;}
  if(!semPilha){ADM_PILHA.push({t:atual,sel:adminSel||null});if(ADM_PILHA.length>30)ADM_PILHA.shift();}
  if(admOv('formAdminScreen')&&dest!=='educacao'){try{clearTimeout(_formSaveT);formSaveNow();}catch(e){}formBox().style.display='none';}
  if(admOv('consScreen')&&dest!=='consultores'){consBox().style.display='none';}
  if(dest==='educacao')return showFormacaoAdmin();
  if(dest==='consultores')return showConsultores();
  adminModo=dest;adminSel=null;try{localStorage.setItem('flow_admin_modo',dest);}catch(e){}
  const scr=document.getElementById('adminScreen');
  if(scr&&document.getElementById('admin_main')){scr.style.display='block';scr.scrollTop=0;renderAdmin();}else await showAdmin();}
async function admVoltar(){
  if(painelVoltaHist()){history.back();return;}   // a entrada anterior do histórico é do painel (#417): o voltar do navegador e o da barra são o mesmo
  if(adminSel&&!admOv('formAdminScreen')&&!admOv('consScreen')){adminSel=null;renderAdmin();return;}
  const atual=admTelaAtual();let p=ADM_PILHA.pop();while(p&&p.t===atual&&!p.sel)p=ADM_PILHA.pop();
  const dest=p?p.t:(atual==='consultores'?'config':'inicio');
  await admIr(dest,true);
  if(p&&p.sel&&(ADMIN_ORGS||[]).some(o=>o.id===p.sel)&&!admOv('formAdminScreen')&&!admOv('consScreen'))adminSelOrg(p.sel);
  admTopoRender();}
function adminSetModo(m){admIr(m);}
function gpDias(a,b){if(!a||!b)return null;return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000);}
function gpHa(d){const n=gpDias(d,hojeISO());if(n==null)return '';return n<=0?'hoje':n===1?'ontem':'há '+n+' dias';}
function gpEm(d){const n=gpDias(hojeISO(),d);if(n==null)return '';return n<0?('há '+(-n)+' dia'+(n===-1?'':'s')):n===0?'hoje':n===1?'amanhã':'em '+n+' dias';}
/* ---- CRM fora de organizacoes.dados: tabela crm_clientes (RLS: só admin e o consultor do cliente).
   O cliente não baixa o histórico de reuniões nem as anotações internas. Se a tabela não existir, cai no legado dados._crm. ---- */
let ADMIN_CRM={}, CRM_TABELA=true, DONOS={}, _crmDel={};
function orgDeConsultor(o){if(!o||!o.consultor_id)return false;if(!IS_SUPER)return true;return CONSULTORES.some(c=>c.id===o.consultor_id);}
function orgDonoId(o){return (o&&o.consultor_id&&!orgDeConsultor(o))?o.consultor_id:'';}   // dono multi-unidade usa consultor_id sem ser consultor: é cliente da Lidera
/* Cliente-grupo: uma linha de organizacoes com dados._grupo=true e consultor_id = uid do dono. As unidades são as organizações
   do mesmo dono (consultor_id igual, sem _grupo). Reuniões, plano de guerra, demandas e cadastro ficam no grupo; os números em cada unidade. */
function ehGrupo(o){return !!(o&&o.dados&&o.dados._grupo);}
function grupoDe(o){if(!o||ehGrupo(o))return null;
  const gid=o.dados&&o.dados._grupoId;if(gid){const g=ADMIN_ORGS.find(x=>x.id===gid&&ehGrupo(x));if(g)return g;}   // vínculo explícito (não depende de login)
  const d=orgDonoId(o);if(!d)return null;return ADMIN_ORGS.find(g=>ehGrupo(g)&&g.consultor_id===d&&!(g.dados&&g.dados._demo))||null;}
function grupoUnidades(g){if(!g)return [];const gArq=!!(g.dados&&g.dados._arquivado);return ADMIN_ORGS.filter(x=>!ehGrupo(x)&&((g.consultor_id&&x.consultor_id===g.consultor_id)||(x.dados&&x.dados._grupoId===g.id))&&!(x.dados&&(x.dados._demo||(x.dados._arquivado&&!gArq)))).sort((a,b)=>(a.nome||'').localeCompare(b.nome||'','pt',{sensitivity:'base'}));}
function unidadeVinculadaPorId(u){return !!(u&&u.dados&&u.dados._grupoId);}
function orgNomeExib(o){return (o&&o.dados&&o.dados.conta&&o.dados.conta.restaurante)||(o&&o.nome)||'';}
function gpGrupo(o){const g=ehGrupo(o)?o:grupoDe(o);if(g)return [g].concat(grupoUnidades(g));const d=orgDonoId(o);if(!d)return [o];return ADMIN_ORGS.filter(x=>!ehGrupo(x)&&orgDonoId(x)===d&&!(x.dados&&(x.dados._arquivado||x.dados._demo)));}
function donoNome(id){const p=DONOS[id];return p?(p.nome||p.email||'dono'):'dono';}
async function crmCarregar(){ADMIN_CRM={};CRM_TABELA=true;
  try{const r=await sb.from('crm_clientes').select('org_id,dados');if(r.error)throw r.error;(r.data||[]).forEach(x=>{ADMIN_CRM[x.org_id]=x.dados||{};});}catch(e){CRM_TABELA=false;}
  ADMIN_ORGS.forEach(o=>{const leg=o.dados&&o.dados._crm;if(leg&&!ADMIN_CRM[o.id])ADMIN_CRM[o.id]=leg;});
  DONOS={};const ids=[...new Set(ADMIN_ORGS.map(orgDonoId).filter(Boolean))];
  if(ids.length){try{const r=await sb.from('perfis').select('id,nome,email').in('id',ids);(r.data||[]).forEach(p=>{DONOS[p.id]=p;});}catch(e){}}}
function gpCrm(o){let c=ADMIN_CRM[o.id];if(!c||typeof c!=='object'){c={reunioes:[]};ADMIN_CRM[o.id]=c;}if(!Array.isArray(c.reunioes))c.reunioes=[];return c;}
function gpReunioes(o){const c=ADMIN_CRM[(o||{}).id];return (c&&Array.isArray(c.reunioes))?c.reunioes:[];}
function gpReunioesGrupo(o){const out=[];gpGrupo(o).forEach(u=>gpReunioes(u).forEach(r=>out.push(Object.assign({},r,{_org:u.id,_un:u.nome}))));return out;}
async function crmSalvar(o){const local=gpCrm(o);
  if(!CRM_TABELA){o.dados=o.dados||{};o.dados._crm=local;return adminSaveOrgKeys(o,['_crm']);}
  try{const cur=await sb.from('crm_clientes').select('dados').eq('org_id',o.id).maybeSingle();const rem=(cur&&cur.data&&cur.data.dados)||{};
    const del=_crmDel[o.id]||new Set();const mapa=new Map();(rem.reunioes||[]).forEach(r=>{if(r&&r.id&&!del.has(r.id))mapa.set(r.id,r);});
    local.reunioes.forEach(r=>{mapa.set(r.id,r);});   // o que está na tela vence; o que só existe no servidor (sincronização da agenda) é preservado
    const dados=Object.assign({},rem,local,{reunioes:[...mapa.values()]});
    const r=await sb.from('crm_clientes').upsert({org_id:o.id,dados,atualizado_em:new Date().toISOString()});if(r&&r.error)throw r.error;
    ADMIN_CRM[o.id]=dados;delete _crmDel[o.id];return true;}
  catch(e){toast('Erro ao salvar o histórico. Confira a conexão e tente de novo.');return false;}}
async function adminSaveOrgKeys(o,keys){if(!o)return false;keys=keys.filter(Boolean);if(!keys.length)return true;
  const vals={};keys.forEach(k=>{vals[k]=o.dados[k];});
  try{await orgDadosAplicar(o.id,d=>{keys.forEach(k=>{d[k]=vals[k];});},{chaves:keys});return true;}
  catch(e){toast('Erro ao salvar. Confira a conexão e tente de novo.');return false;}}
async function adminSaveKeys(o,keys){if(!o)return false;keys=(keys||[]).filter(Boolean);let ok=true;
  if(keys.includes('_crm'))ok=(await crmSalvar(o))&&ok;
  const resto=keys.filter(k=>k!=='_crm');if(resto.length)ok=(await adminSaveOrgKeys(o,resto))&&ok;return ok;}
/* ícones SVG do módulo de gestão (mesma família dos ico* do app) */
const gpI=(d,sw)=>`<svg class="gp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw||2}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const icoGpList=gpI('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
 icoGpKanban=gpI('<rect x="3" y="3" width="5" height="18" rx="1"/><rect x="10" y="3" width="5" height="12" rx="1"/><rect x="17" y="3" width="4" height="8" rx="1"/>'),
 icoGpGantt=gpI('<path d="M3 5h9M7 12h11M5 19h8"/><path d="M3 3v18"/>'),
 icoGpNum=gpI('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
 icoGpCal=gpI('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
 icoGpClock=gpI('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
 icoGpCheck=gpI('<path d="M20 6L9 17l-5-5"/>',2.5),
 icoGpSearch=gpI('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
 icoGpFilter=gpI('<path d="M3 5h18l-7 8v5l-4 2v-7z"/>'),
 icoGpDown=gpI('<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>'),
 icoGpSync=gpI('<path d="M21 12a9 9 0 0 1-15.5 6.3M3 12a9 9 0 0 1 15.5-6.3M21 3v6h-6M3 21v-6h6"/>'),
 icoGpBuild=gpI('<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/>'),
 icoGpChev=gpI('<path d="M9 6l6 6-6 6"/>',2.2),
 icoGpUsers=gpI('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4.5-6.2"/>'),
 icoGpVideo=gpI('<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>'),
 icoGpDoc=gpI('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h8"/>'),
 icoGpMic=gpI('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
 icoGpPlay=gpI('<circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4z"/>'),
 icoGpExt=gpI('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
 icoGpPin=gpI('<path d="M12 21s7-6.5 7-11.5a7 7 0 0 0-14 0C5 14.5 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
 icoGpSpark=gpI('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>');
/* links da reunião (anotações do Gemini, transcrição, gravação, evento) */
const GP_LINKS=[['meet',icoGpVideo,'Entrar no Meet'],['notas',icoGpDoc,'Anotações'],['transcricao',icoGpMic,'Transcrição'],['gravacao',icoGpPlay,'Gravação'],['evento',icoGpCal,'Evento']];
function gpLinksHTML(r,compacto){const l=(r&&r.links)||{};return GP_LINKS.filter(([k])=>l[k]).map(([k,ic,rot])=>`<a class="gp-lk ${compacto?'ic':''}" href="${esc(l[k])}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="${rot}">${ic}${compacto?'':rot}</a>`).join('');}
function gpGcalLink(o,r){const d=(r.data||'').replace(/-/g,'');if(!d)return '';const hm=(r.hora||'09:00').split(':');const h=+hm[0]||9,m=+hm[1]||0;const p=n=>String(n).padStart(2,'0');
  const fim=new Date(2000,0,1,h,m+60);const ini=d+'T'+p(h)+p(m)+'00',end=d+'T'+p(fim.getHours())+p(fim.getMinutes())+'00';
  const emails=((o.dados&&o.dados.equipe)||[]).map(x=>(x&&x.email||'').trim()).filter(Boolean).slice(0,6);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent('PLL - '+(o.nome||''))+'&dates='+ini+'/'+end+'&ctz=America/Sao_Paulo&details='+encodeURIComponent((r.tipo||'Acompanhamento')+(r.resumo?'\n\n'+r.resumo:''))+(emails.length?'&add='+encodeURIComponent(emails.join(',')):'');}
/* Ponte Flow → Google Agenda pelo n8n. O n8n valida a sessão (token do Supabase) e só atende admin ou consultor.
   O formulário "Agendar" espelha o Google Agenda: agenda, título, início/término, convidados, Meet, registros da reunião
   (gravar, transcrever, anotações do Gemini), acesso, visibilidade, permissões e lembrete. O modelo padrão fica em localStorage. */
const N8N_AGENDA_URL='https://automacoes_n8n-webhook.8rp28i.easypanel.host/webhook/flow-agenda';   // serviço de webhooks do n8n (modo fila)
const GCAL_PADRAO_ID='c_eec62a002414677eeb914facd3ad7704cd401c04384862090f64e4ffae741eea@group.calendar.google.com';
const GCAL_MODELO_DEF={cal:GCAL_PADRAO_ID,duracao:60,meet:true,gravar:true,transcrever:true,notas:true,moderacao:true,acesso:'OPEN',visib:'default',pMod:false,pConv:true,pVer:true,lembrete:'padrao',convidar:true};
function gcalModelo(){try{return Object.assign({},GCAL_MODELO_DEF,JSON.parse(localStorage.getItem('flow_gcal_modelo')||'{}'));}catch(e){return Object.assign({},GCAL_MODELO_DEF);}}
function gcalAgendas(){try{const a=JSON.parse(localStorage.getItem('flow_gcal_agendas')||'[]');if(Array.isArray(a)&&a.length)return a;}catch(e){}return [{id:GCAL_PADRAO_ID,nome:'PLL | Acelerados',cor:'#A48A57'}];}
async function gpN8n(payload){
  try{const ses=await sb.auth.getSession();const token=ses&&ses.data&&ses.data.session&&ses.data.session.access_token;if(!token)return {ok:false,motivo:'sessão expirada'};
    const ctrl=new AbortController();const t=setTimeout(()=>ctrl.abort(),25000);
    const resp=await fetch(N8N_AGENDA_URL,{method:'POST',headers:{'Content-Type':'application/json'},signal:ctrl.signal,body:JSON.stringify(Object.assign({token},payload))});
    clearTimeout(t);const j=await resp.json().catch(()=>null);return j||{ok:false,motivo:'resposta inválida do n8n'};}
  catch(e){return {ok:false,motivo:(e&&e.name==='AbortError')?'o n8n demorou a responder':'não consegui falar com o n8n'};}}
async function gpAgendasCarregar(avisar){const g=await gpN8n({acao:'agendas'});
  if(g&&g.ok&&Array.isArray(g.agendas)&&g.agendas.length){try{localStorage.setItem('flow_gcal_agendas',JSON.stringify(g.agendas));}catch(e){}
    const sel=$('#gr_cal');if(sel){const cur=sel.value;sel.innerHTML=g.agendas.map(a=>`<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('');sel.value=g.agendas.some(a=>a.id===cur)?cur:(g.agendas[0].id);gcalCorAgenda();}
    if(avisar)toast(g.agendas.length+' agenda(s) do Google carregada(s)');return g.agendas;}
  if(avisar)toast('Não consegui listar as agendas: '+((g&&g.motivo)||'erro'));return null;}
function gcalCorAgenda(){const sel=$('#gr_cal'),dot=$('#gr_cal_cor');if(!sel||!dot)return;const a=gcalAgendas().find(x=>x.id===sel.value);dot.style.background=(a&&a.cor)||'var(--gold)';}
function gcalEmails(v){return [...new Set(String(v||'').split(/[\s,;]+/).map(x=>x.trim().toLowerCase()).filter(x=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)))];}
function gcalChips(){const inp=$('#gr_conv'),box=$('#gr_conv_chips');if(!inp||!box)return;const em=gcalEmails(inp.value);box.innerHTML=em.map(e=>`<span class="tag tag-navy" style="font-weight:500">${esc(e)}</span>`).join('')||'<span class="gp-mini">ninguém convidado ainda</span>';const c=$('#gr_conv_n');if(c)c.textContent=em.length?'('+em.length+')':'';}
function gcalMin(t){if(!/^\d{2}:\d{2}$/.test(t||''))return null;const [h,m]=t.split(':').map(Number);return h*60+m;}
function gcalHora(min){min=Math.max(0,Math.min(23*60+59,min));const p=n=>String(n).padStart(2,'0');return p(Math.floor(min/60))+':'+p(min%60);}
let _grFimManual=false;
function gcalIniMudou(){const i=gcalMin($('#gr_hora').value),f=$('#gr_hora_fim');if(i==null||!f)return;if(!_grFimManual||gcalMin(f.value)==null||gcalMin(f.value)<=i)f.value=gcalHora(i+(gcalModelo().duracao||60));gcalDuracao();}
function gcalFimMudou(){_grFimManual=true;gcalDuracao();}
function gcalDuracao(){const i=gcalMin($('#gr_hora').value),f=gcalMin(($('#gr_hora_fim')||{}).value),el=$('#gr_dur_txt');if(!el)return;if(i==null||f==null){el.textContent='';return;}const d=f-i;el.textContent=d>0?(d>=60?(Math.floor(d/60)+' h'+(d%60?' '+(d%60)+' min':'')):d+' min'):'término antes do início';el.style.color=d>0?'':'var(--red)';}
function gcalLerForm(){const m=gcalModelo();const g=id=>$('#'+id);const chk=id=>!!(g(id)&&g(id).checked);const val=id=>(g(id)||{}).value;
  const ini=gcalMin(val('gr_hora')),fim=gcalMin(val('gr_hora_fim'));
  return {calendarId:val('gr_cal')||m.cal,titulo:(val('gr_titulo')||'').trim(),horaFim:(ini!=null&&fim!=null&&fim>ini)?val('gr_hora_fim'):'',duracaoMin:(ini!=null&&fim!=null&&fim>ini)?(fim-ini):(m.duracao||60),
    convidados:gcalEmails(val('gr_conv')),convidar:chk('gr_convidar'),meet:chk('gr_meet'),registros:{gravar:chk('gr_gravar'),transcrever:chk('gr_transcrever'),notas:chk('gr_notas')},moderacao:chk('gr_moderacao'),acesso:val('gr_acesso')||'OPEN',
    visibilidade:val('gr_visib')||'default',guestsCanModify:chk('gr_p_mod'),guestsCanInviteOthers:chk('gr_p_conv'),guestsCanSeeOtherGuests:chk('gr_p_ver'),lembreteMin:val('gr_lembrete')==='padrao'?'':val('gr_lembrete')};}
function gcalSalvarModelo(){const f=gcalLerForm();const m={cal:f.calendarId,duracao:f.duracaoMin,meet:f.meet,gravar:f.registros.gravar,transcrever:f.registros.transcrever,notas:f.registros.notas,moderacao:f.moderacao,acesso:f.acesso,visib:f.visibilidade,pMod:f.guestsCanModify,pConv:f.guestsCanInviteOthers,pVer:f.guestsCanSeeOtherGuests,lembrete:f.lembreteMin===''?'padrao':String(f.lembreteMin),convidar:f.convidar};
  try{localStorage.setItem('flow_gcal_modelo',JSON.stringify(m));toast('Modelo salvo. As próximas reuniões já abrem assim.');}catch(e){toast('Não consegui salvar o modelo neste navegador');}}
function gcalFormHTML(o,r){const m=gcalModelo();const ags=gcalAgendas();const calSel=(r&&r.gcalCal)||m.cal;const cal=ags.some(a=>a.id===calSel)?calSel:ags[0].id;
  const emails=((o.dados&&o.dados.equipe)||[]).map(x=>x&&x.email).filter(Boolean);const conv=(r&&Array.isArray(r.gcalConv)&&r.gcalConv.length)?r.gcalConv:emails;
  const ini=(r&&r.hora)||'09:00';const fim=(r&&r.gcalFim)||gcalHora(gcalMin(ini)+(m.duracao||60));
  const cb=(id,rot,on,hint)=>`<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;padding:3px 0"><input type="checkbox" id="${id}" style="width:16px;height:16px;flex:0 0 auto" ${on?'checked':''}> <span>${rot}${hint?` <span class="gp-mini">${hint}</span>`:''}</span></label>`;
  const sec=t=>`<div style="font-size:10.5px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--soft);margin:12px 0 5px">${t}</div>`;
  return `<div class="field"><label>Título do evento</label><input class="input" id="gr_titulo" value="${esc((r&&r.gcalTitulo)||'PLL - '+(o.nome||''))}" placeholder="PLL - ${esc(o.nome||'')}"></div>
    <div class="field"><label>Agenda</label><div style="display:flex;gap:8px;align-items:center"><span id="gr_cal_cor" style="width:12px;height:12px;border-radius:4px;flex:0 0 auto;background:var(--gold)"></span><select class="input" id="gr_cal" onchange="gcalCorAgenda()" style="flex:1">${ags.map(a=>`<option value="${esc(a.id)}" ${a.id===cal?'selected':''}>${esc(a.nome)}</option>`).join('')}</select><a class="gp-link" onclick="gpAgendasCarregar(true)" title="Buscar de novo a lista de agendas da sua conta Google" style="white-space:nowrap">${icoGpSync} atualizar</a></div></div>
    <div class="grid-2"><div class="field"><label>Início</label><input type="time" class="input" id="gr_hora" value="${esc(ini)}" onchange="gcalIniMudou()"></div><div class="field"><label>Término <span class="hint" id="gr_dur_txt"></span></label><input type="time" class="input" id="gr_hora_fim" value="${esc(fim)}" onchange="gcalFimMudou()"></div></div>
    <div class="field"><label>Convidados <span class="hint" id="gr_conv_n"></span></label><input class="input" id="gr_conv" value="${esc(conv.join(', '))}" placeholder="e-mails separados por vírgula" oninput="gcalChips()"><div id="gr_conv_chips" style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px"></div>${emails.length?'':'<div class="gp-mini" style="margin-top:4px">Nenhum e-mail na Equipe deste cliente. Cadastre lá para vir preenchido.</div>'}</div>
    ${cb('gr_convidar','Enviar convite por e-mail aos convidados',m.convidar)}
    ${sec('Videochamada')}
    ${cb('gr_meet','Adicionar videochamada do Google Meet',(r&&r.gcalId)?true:m.meet)}
    <div id="gr_meet_box" style="margin-left:24px">
      <div class="gp-mini" style="margin:2px 0 4px">Registros da reunião (começam sozinhos quando a reunião inicia)</div>
      ${cb('gr_gravar','Gravar a reunião',m.gravar)}${cb('gr_transcrever','Transcrever a reunião',m.transcrever)}${cb('gr_notas','Fazer anotações com o Gemini',m.notas,'é o que volta para o Flow')}
      ${cb('gr_moderacao','Gerenciamento de organizadores',m.moderacao!==false,'só o organizador controla gravação, entrada e silenciar')}
      <div class="gp-mini" style="margin:2px 0 4px">Coorganizadores: o Google ainda não abre isso pela API. Quem for conduzir a reunião precisa ser promovido na tela do Meet (Pessoas › Adicionar como coorganizador) ou no evento da Agenda.</div>
      <div class="field" style="margin:8px 0 0"><label>Acesso à reunião</label><select class="input" id="gr_acesso">${[['OPEN','Aberto: quem tiver o link entra sem pedir'],['TRUSTED','Confiável: convidados e pessoas da organização entram direto'],['RESTRICTED','Restrito: só convidados']].map(([v,l])=>`<option value="${v}" ${m.acesso===v?'selected':''}>${l}</option>`).join('')}</select></div>
    </div>
    ${sec('Opções do evento')}
    <div class="grid-2"><div class="field"><label>Lembrete</label><select class="input" id="gr_lembrete">${[['padrao','Padrão da agenda'],['0','Na hora'],['10','10 minutos antes'],['30','30 minutos antes'],['60','1 hora antes'],['1440','1 dia antes']].map(([v,l])=>`<option value="${v}" ${String(m.lembrete)===v?'selected':''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Visibilidade</label><select class="input" id="gr_visib">${[['default','Padrão da agenda'],['public','Público'],['private','Particular']].map(([v,l])=>`<option value="${v}" ${m.visib===v?'selected':''}>${l}</option>`).join('')}</select></div></div>
    <div class="gp-mini" style="margin-bottom:2px">Os convidados podem</div>
    <div style="display:flex;gap:4px 18px;flex-wrap:wrap">${cb('gr_p_mod','modificar o evento',m.pMod)}${cb('gr_p_conv','convidar outras pessoas',m.pConv)}${cb('gr_p_ver','ver a lista de convidados',m.pVer)}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">
      <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;cursor:pointer"><input type="checkbox" id="gr_gcal" style="width:16px;height:16px" checked> ${r&&r.gcalId?'Atualizar o evento no Google Agenda':'Criar no Google Agenda'}</label>
      <a class="gp-link" onclick="gcalSalvarModelo()" title="Guarda agenda, duração, Meet, registros, acesso, lembrete e permissões como padrão das próximas reuniões">Salvar como meu modelo</a>
    </div>
    <div class="gp-mini" style="margin-top:4px">As anotações do Gemini dessa reunião voltam sozinhas para cá.</div>`;}
function gcalFormInit(){gcalChips();gcalCorAgenda();gcalDuracao();const mt=$('#gr_meet'),bx=$('#gr_meet_box');if(mt&&bx){const f=()=>{bx.style.display=mt.checked?'block':'none';};mt.onchange=f;f();}
  if(!localStorage.getItem('flow_gcal_agendas'))gpAgendasCarregar(false);}
async function gpAgendaGoogle(o,r,acao,opts){opts=opts||{};
  const base={acao,eventId:r.gcalId||'',calendarId:opts.calendarId||r.gcalCal||gcalModelo().cal,data:r.data,hora:r.hora||'09:00'};
  if(acao==='excluir')return gpN8n(Object.assign(base,{convidar:opts.convidar!==false}));
  const emails=((o.dados&&o.dados.equipe)||[]).map(x=>(x&&x.email||'').trim()).filter(Boolean);
  return gpN8n(Object.assign(base,{titulo:'PLL - '+(o.nome||''),descricao:(r.tipo||'Acompanhamento')+(r.resumo?'\n\n'+r.resumo:'')+'\n\nAgendado pelo Flow.',duracaoMin:60,convidar:!!opts.convidar,convidados:emails,meet:true},opts,{descricao:(r.tipo||'Acompanhamento')+(r.resumo?'\n\n'+r.resumo:'')+'\n\nAgendado pelo Flow.'}));}
/* ===== Demandas do dia a dia (tarefas operacionais), separadas do Plano de Guerra.
   "Nossas" = a Lidera faz; "Do cliente" = cobramos do cliente. Ficam no CRM (crm_clientes.dados.tarefas), área interna. ===== */
const GP_QUEM={lidera:['Nossa','tag-navy'],cliente:['Do cliente','tag-gold'],plano:['Plano de Guerra','tag-gray']};
function gpTarefasOp(o){const c=gpCrm(o);if(!Array.isArray(c.tarefas))c.tarefas=[];return c.tarefas;}
function gpOpNova(o,titulo,quem,prazo,extra){const t=Object.assign({id:'d'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),titulo:(titulo||'').trim(),quem:quem==='cliente'?'cliente':'lidera',feito:false,feitoEm:'',prazo:prazo||'',criadoEm:hojeISO(),obs:''},extra||{});gpTarefasOp(o).push(t);return t;}
/* SUBTAREFAS: t.subs=[{id,t,feito,feitoEm,prazo}]. A demanda-mãe fecha sozinha quando a última subtarefa fecha; o prazo efetivo é o da próxima subtarefa aberta. */
function gpSubs(t){if(!t)return [];if(!Array.isArray(t.subs))t.subs=[];return t.subs;}
function gpSubsInfo(t){const h=hojeISO();const s=(t&&Array.isArray(t.subs)?t.subs:[]).filter(x=>x&&x.t);const ab=s.filter(x=>!x.feito);const prox=ab.slice().sort((a,b)=>(a.prazo||'9999').localeCompare(b.prazo||'9999'))[0]||null;return {n:s.length,feitas:s.length-ab.length,abertas:ab.length,prox,atras:ab.filter(x=>x.prazo&&x.prazo<h).length};}
function gpOpPrazo(t){if(!t)return '';const i=gpSubsInfo(t);if(!t.feito&&i.abertas&&i.prox&&i.prox.prazo)return i.prox.prazo;return t.prazo||'';}
let _gpSubAberto=new Set();
function gpSubAbrir(tid){if(_gpSubAberto.has(tid))_gpSubAberto.delete(tid);else _gpSubAberto.add(tid);gpRefresh();}
async function gpSubToggle(orgId,tid,sid){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const t=gpTarefasOp(o).find(x=>x.id===tid);if(!t)return;const sub=gpSubs(t).find(x=>x.id===sid);if(!sub)return;
  sub.feito=!sub.feito;sub.feitoEm=sub.feito?hojeISO():'';const i=gpSubsInfo(t);
  if(i.n&&!i.abertas&&!t.feito){t.feito=true;t.feitoEm=hojeISO();toast('Última subtarefa feita: demanda concluída');}
  else if(t.feito&&i.abertas){t.feito=false;t.feitoEm='';toast('Demanda reaberta');}
  else toast(sub.feito?'Subtarefa concluída':'Subtarefa reaberta');
  gpRefresh();await adminSaveKeys(o,['_crm']);}
function gpSubsHTML(o,t){const subs=gpSubs(t).filter(x=>x&&x.t);if(!subs.length)return '';const h=hojeISO();const i=gpSubsInfo(t);const ab=_gpSubAberto.has(t.id)||(!t.feito&&i.abertas<=3);
  const tog=`<span class="gp-sub-tog" onclick="event.stopPropagation();gpSubAbrir('${t.id}')">${ab?'▾':'▸'} ${i.feitas} de ${i.n} feita${i.n===1?'':'s'}</span>`;
  if(!ab)return `<div class="gp-mini" style="margin-top:3px">${tog}${i.prox?` · próxima: ${esc(i.prox.t.slice(0,50))}${i.prox.prazo?' até '+fmtDataBR(i.prox.prazo).slice(0,5):''}`:''}</div>`;
  return `<div class="gp-mini" style="margin-top:3px">${tog}</div><div class="gp-subs" onclick="event.stopPropagation()">${subs.map(x=>{const atr=!x.feito&&x.prazo&&x.prazo<h;return `<div class="gp-sub ${x.feito?'done':''}"><button class="gp-check ${x.feito?'ok':''}" title="${x.feito?'Reabrir':'Concluir'}" onclick="gpSubToggle('${o.id}','${t.id}','${x.id}')">${icoGpCheck}</button><div class="st">${esc(x.t)}${x.prazo?` <span class="gp-mini" style="${atr?'color:var(--red);font-weight:600':''}">· ${x.feito?'feita '+fmtDataBR(x.feitoEm||x.prazo).slice(0,5):atr?'atrasada '+gpHa(x.prazo):'até '+fmtDataBR(x.prazo).slice(0,5)}</span>`:''}</div></div>`;}).join('')}</div>`;}
function gpOpLinhas(txt){return String(txt||'').split('\n').map(x=>x.replace(/^[\s\-•▸*]+/,'').trim()).filter(x=>x.length>2);}
function gpOpCriarDeTexto(o,txt,quem,prazo,rid){let n=0;const ts=gpTarefasOp(o);gpOpLinhas(txt).forEach(tit=>{if(ts.some(t=>!t.feito&&lmNorm(t.titulo)===lmNorm(tit)))return;gpOpNova(o,tit,quem,prazo,{deReuniao:rid||''});n++;});return n;}
async function gpOpToggle(orgId,tid){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const t=gpTarefasOp(o).find(x=>x.id===tid);if(!t)return;t.feito=!t.feito;t.feitoEm=t.feito?hojeISO():'';if(t.feito)gpSubs(t).forEach(x=>{if(x&&!x.feito){x.feito=true;x.feitoEm=t.feitoEm;}});gpRefresh();toast(t.feito?'Demanda concluída':'Demanda reaberta');await adminSaveKeys(o,['_crm']);}
async function gpOpDel(orgId,tid){if(!confirm('Excluir esta demanda?'))return;const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const c=gpCrm(o);c.tarefas=gpTarefasOp(o).filter(x=>x.id!==tid);c.tarefas.forEach(x=>{if(x.dependeDe===tid)delete x.dependeDe;});closeModal();gpRefresh();await adminSaveKeys(o,['_crm']);}
async function gpOpAddRapido(orgId,quem){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const inp=$('#op_add_'+quem);const tit=((inp||{}).value||'').trim();if(!tit)return toast('Descreva a demanda');gpOpNova(o,tit,quem,(($('#op_add_p_'+quem)||{}).value)||'');gpRefresh();toast('Demanda criada');await adminSaveKeys(o,['_crm']);}
let _gtQuem='lidera';
function gpOpQuem(q){_gtQuem=q;gpOpAtaDica();['lidera','cliente'].forEach(x=>{const b=$('#gt_q_'+x);if(b)b.classList.toggle('on',x===q);});}
let _gtSubs=[];
function gtSubsHTML(){const rows=_gtSubs;const h=hojeISO();return rows.map((x,i)=>`<div class="gt-sub" data-i="${i}">
    <button class="gp-check ${x.feito?'ok':''}" style="width:22px;height:22px" title="${x.feito?'Reabrir':'Concluir'}" onclick="gtSubFeito(${i})">${icoGpCheck}</button>
    <input class="input gt-sub-t" value="${esc(x.t)}" placeholder="Ex.: Enviar o relatório de CMV" style="padding:8px 10px;font-size:13px;min-width:0;${x.feito?'text-decoration:line-through;color:var(--soft)':''}" onkeydown="if(event.key==='Enter'){event.preventDefault();gtSubAdd(${i});}">
    <input type="date" class="input gt-sub-p" value="${esc(x.prazo||'')}" style="padding:8px 6px;font-size:12.5px" title="Prazo desta subtarefa (opcional)">
    <button class="icon-btn" title="Remover" style="width:28px;height:28px" onclick="gtSubDel(${i})">${icoX}</button></div>`).join('')
  +`<a class="gp-link" style="font-size:12px" onclick="gtSubAdd()">+ subtarefa</a>`;}
function gtSubsLer(){const box=$('#gt_subs');if(!box)return;const rows=[...box.querySelectorAll('.gt-sub')];_gtSubs=rows.map((row,i)=>Object.assign({},_gtSubs[i]||{},{t:(row.querySelector('.gt-sub-t').value||'').trim(),prazo:row.querySelector('.gt-sub-p').value||''}));}
function gtSubsDesenhar(foco){const box=$('#gt_subs');if(!box)return;box.innerHTML=gtSubsHTML();if(foco!=null){const t=box.querySelectorAll('.gt-sub-t')[foco];if(t)t.focus();}}
function gtSubAdd(depois){gtSubsLer();const rows=_gtSubs;const base=(depois!=null?rows[depois]:rows[rows.length-1])||{};const nova={id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),t:'',feito:false,feitoEm:'',prazo:''};
  if(depois!=null&&depois<rows.length-1)rows.splice(depois+1,0,nova);else rows.push(nova);gtSubsDesenhar(depois!=null?depois+1:rows.length-1);}
function gtSubDel(i){gtSubsLer();_gtSubs.splice(i,1);gtSubsDesenhar();}
function gtSubFeito(i){gtSubsLer();const x=_gtSubs[i];if(!x)return;x.feito=!x.feito;x.feitoEm=x.feito?hojeISO():'';gtSubsDesenhar();}
/* Depende de (#432): só demandas do mesmo cliente, nunca ela mesma nem uma que já dependa dela (sem ciclo) */
function gpDepOpcoes(orgId,tid,atual){const o=orgId?ADMIN_ORGS.find(x=>x.id===orgId):null;if(!o)return '<option value="">Escolha o cliente primeiro</option>';
  const ts=gpTarefasOp(o);const ops=ts.filter(x=>x.id!==tid&&(!x.feito||x.id===atual)&&!(tid&&gpDepCiclo(ts,tid,x.id)));
  return '<option value="">Nenhuma</option>'+ops.map(x=>`<option value="${esc(x.id)}" ${x.id===atual?'selected':''}>${esc(x.titulo)}${x.feito?' (concluída)':''}</option>`).join('');}
function gpDepAtualiza(){const g=$('#gt_org'),d=$('#gt_dep');if(g&&d)d.innerHTML=gpDepOpcoes(g.value,'','');}
function gpOpAtaDica(){const a=$('#gt_ata'),d=$('#gt_ata_dica');if(!a||!d)return;if(!a.value){d.textContent='';return;}const f=iso=>fmtDataBR(iso).slice(0,5);const g=$('#gt_org');const o=ADMIN_ORGS.find(x=>x.id===(g?g.value:(gpOpModalOrg||'')));
  const m=gpMarcos(a.value,o?gpProxReuniaoApos(o,a.value,''):'');d.textContent=_gtQuem==='cliente'?'Cobrar em '+f(m.d1)+' e '+f(m.d3)+'; bloqueio depois da reunião seguinte (no máximo '+f(m.d10)+').':'Sugestão de prazo: '+f(m.nossa)+' (1 dia útil antes da próxima reunião; sem reunião, D+5).';}
let gpOpModalOrg='';
function gpOpModal(orgId,tid,quemDef){gpOpModalOrg=orgId||'';const o=orgId?ADMIN_ORGS.find(x=>x.id===orgId):null;const t=(o&&tid)?gpTarefasOp(o).find(x=>x.id===tid):null;_gtQuem=t?t.quem:(quemDef==='cliente'?'cliente':'lidera');const h=hojeISO();
  _gtSubs=(t?gpSubs(t):[]).filter(x=>x&&typeof x==='object').map(x=>Object.assign({},x));
  const clientes=gpCarteira().map(i=>i.o).sort((a,b)=>(a.nome||'').localeCompare(b.nome||'','pt',{sensitivity:'base'}));
  modal(`<div class="modal-head"><h3>${t?'Demanda':'Nova demanda'}${o?' · '+esc(o.nome||''):''}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    ${o?'':`<div class="field"><label>Cliente</label><select class="input" id="gt_org" onchange="gpDepAtualiza();gpOpAtaDica()"><option value="">Escolha o cliente…</option>${clientes.map(c=>`<option value="${c.id}">${esc(c.nome||'')}</option>`).join('')}</select></div>`}
    <div class="field"><label>De quem é a demanda</label><div class="pill-filter"><button id="gt_q_lidera" class="${_gtQuem==='lidera'?'on':''}" onclick="gpOpQuem('lidera')">Nossa (Lidera faz)</button><button id="gt_q_cliente" class="${_gtQuem==='cliente'?'on':''}" onclick="gpOpQuem('cliente')">Do cliente (cobramos)</button></div></div>
    <div class="field"><label>O que precisa ser feito</label><input class="input" id="gt_tit" value="${esc(t?t.titulo:'')}" placeholder="Ex.: Enviar as notas de agosto" onkeydown="if(event.key==='Enter')gpOpSalvar('${orgId||''}','${tid||''}')"></div>
    <div class="grid-2"><div class="field"><label>Prazo</label><input type="date" class="input" id="gt_prazo" value="${t?(t.prazo||''):diasSoma(h,7)}"></div>
      <div class="field"><label>Ata enviada em <span class="hint">âncora da cobrança</span></label><input type="date" class="input" id="gt_ata" value="${t?(t.ataEnvio||''):''}" onchange="gpOpAtaDica()"><div class="gp-mini" id="gt_ata_dica" style="margin-top:4px"></div></div></div>
    <div class="field"><label>Depende de <span class="hint">outra demanda deste cliente · opcional</span></label><select class="input" id="gt_dep">${gpDepOpcoes(orgId,tid,t&&t.dependeDe)}</select></div>
    <div class="grid-2">
      ${t?`<div class="field"><label>Situação</label><label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;min-height:40px"><input type="checkbox" id="gt_feito" style="width:16px;height:16px" ${t.feito?'checked':''}> Concluída${t.feitoEm?' <span class="gp-mini">em '+fmtDataBR(t.feitoEm)+'</span>':''}</label></div>`:''}</div>
    <div class="gp-note-box" style="padding-top:10px;margin-bottom:12px">
      <div style="font-size:13px;font-weight:600">Subtarefas <span class="hint">opcional · prazo opcional em cada uma</span></div>
      <div class="gp-mini" style="margin:2px 0 8px">Quebre a demanda em passos. A demanda fecha sozinha quando o último passo fechar. Enter pula para a próxima linha.</div>
      <div id="gt_subs">${gtSubsHTML()}</div>
    </div>
    <div class="field" style="margin:0"><label>Observações <span class="hint">opcional</span></label><textarea class="input" id="gt_obs" rows="2" placeholder="Detalhes, combinados, links…">${esc(t?t.obs||'':'')}</textarea></div>
    ${t&&t.deReuniao?`<div class="gp-mini" style="margin-top:8px">Criada a partir de uma reunião${t.criadoEm?' · '+fmtDataBR(t.criadoEm):''}.</div>`:''}
  </div>
  <div class="modal-foot">${t?`<button class="btn btn-ghost" style="color:var(--red);margin-right:auto" onclick="gpOpDel('${orgId}','${tid}')">Excluir</button>`:''}<button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="gpOpSalvar('${orgId||''}','${tid||''}')">Salvar</button></div>`);
  setTimeout(()=>{const i=$('#gt_tit');if(i)i.focus();},50);}
async function gpOpSalvar(orgId,tid){orgId=orgId||(($('#gt_org')||{}).value||'');const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return toast('Escolha o cliente');
  const tit=(($('#gt_tit')||{}).value||'').trim();if(!tit)return toast('Descreva a demanda');const prazo=(($('#gt_prazo')||{}).value)||'';
  let t=tid?gpTarefasOp(o).find(x=>x.id===tid):null;if(!t)t=gpOpNova(o,tit,_gtQuem,prazo);else Object.assign(t,{titulo:tit,quem:_gtQuem,prazo});
  {const ata=(($('#gt_ata')||{}).value)||'';if(ata)t.ataEnvio=ata;else delete t.ataEnvio;
   const dep=(($('#gt_dep')||{}).value)||'';if(dep&&gpDepCiclo(gpTarefasOp(o),t.id,dep)){return toast('Essa dependência faria um ciclo: uma demanda não pode depender de outra que já depende dela');}
   if(dep)t.dependeDe=dep;else delete t.dependeDe;}
  t.obs=(($('#gt_obs')||{}).value||'').trim();const f=$('#gt_feito');if(f&&f.checked!==!!t.feito){t.feito=f.checked;t.feitoEm=f.checked?hojeISO():'';}
  gtSubsLer();t.subs=_gtSubs.filter(x=>x.t).map(x=>({id:x.id||('s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)),t:x.t,feito:!!x.feito,feitoEm:x.feito?(x.feitoEm||hojeISO()):'',prazo:x.prazo||''}));if(!t.subs.length)delete t.subs;
  {const i=gpSubsInfo(t);if(i.n&&!i.abertas&&!t.feito){t.feito=true;t.feitoEm=hojeISO();}else if(i.abertas&&t.feito&&f&&!f.checked){t.feito=false;t.feitoEm='';}}
  closeModal();gpRefresh();toast(tid?'Demanda atualizada':'Demanda criada');await adminSaveKeys(o,['_crm']);}
/* etiquetas calculadas da cobrança (#432): nunca gravadas, mudam com o dia */
function gpCobTagsHTML(c,dep){const a=[];
  if(c&&c.bloqueio)a.push(`<span class="tag tag-red" title="Passou a reunião seguinte ao envio da ata e continua aberta (no máximo D+10)">Bloqueio não resolvido</span>`);
  else{if(c&&c.hoje)a.push(`<span class="tag tag-gold" title="Dia de cobrar o cliente">Cobrar hoje · ${c.marco==='d1'?'1ª cobrança':'lembrete'}</span>`);
    if(c&&c.pauta)a.push(`<span class="tag tag-amber" title="Já passou D+3: levar para a pauta da próxima reunião">Na pauta</span>`);}
  if(dep)a.push(`<span class="tag tag-gray" title="Esta demanda só anda depois da outra">Aguarda: ${esc((dep.titulo||'').slice(0,40))}</span>`);
  return a.length?`<div class="gp-cob">${a.join('')}</div>`:'';}
function gpOpRowHTML(o,t,opts){opts=opts||{};const h=hojeISO();const pz=gpOpPrazo(t);const atras=!t.feito&&pz&&pz<h;const q=GP_QUEM[t.quem]||GP_QUEM.lidera;const si=gpSubsInfo(t);const cob=opts.cob||gpOpEstado(o,t,h);const dep=gpBloqueadaPor(gpTarefasOp(o),t);
  return `<div class="gp-op ${t.feito?'done':''}">
    <button class="gp-check ${t.feito?'ok':''}" title="${t.feito?'Reabrir':'Marcar como concluída'}" onclick="event.stopPropagation();gpOpToggle('${o.id}','${t.id}')">${icoGpCheck}</button>
    <div class="b" onclick="gpOpModal('${o.id}','${t.id}')"><div class="t">${esc(t.titulo)}</div><div class="gp-mini">${opts.cliente?`<b style="color:var(--ink)">${esc(o.nome||'')}</b> · `:''}${t.feito?('concluída'+(t.feitoEm?' '+fmtDataBR(t.feitoEm).slice(0,5):'')):pz?(atras?`<span style="color:var(--red);font-weight:600">atrasada ${gpHa(pz)}</span>`:'até '+fmtDataBR(pz).slice(0,5)+' · '+gpEm(pz)):'sem prazo'}${si.n&&!t.feito&&pz!==(t.prazo||'')&&t.prazo?' · fim '+fmtDataBR(t.prazo).slice(0,5):''}${t.deReuniao?' · da reunião':''}${t.obs?' · '+esc(t.obs.slice(0,60))+(t.obs.length>60?'…':''):''}</div>${gpCobTagsHTML(cob,dep)}${gpSubsHTML(o,t)}</div>
    <span class="tag ${q[1]}" style="white-space:nowrap">${q[0]}</span></div>`;}
function gpPlanoRowHTML(o,t,opts){opts=opts||{};const h=hojeISO();const atras=!t.feito&&t.prazo&&t.prazo<h;
  return `<div class="gp-op ${t.feito?'done':''}">
    <button class="gp-check ${t.feito?'ok':''}" title="${t.feito?'Concluída':'Marcar como concluída'}" onclick="event.stopPropagation();${t.feito?`gpDesfazer('${o.id}','${t.id}')`:`gpConcluir('${o.id}','${t.id}')`}">${icoGpCheck}</button>
    <div class="b" onclick="gpAbrir('${o.id}','projeto')"><div class="t">${esc(t.titulo)}</div><div class="gp-mini">${opts.cliente?`<b style="color:var(--ink)">${esc(o.nome||'')}</b> · `:''}${esc(t.fase||'')}${t.resp?' · '+esc(t.resp):''}${t.prazo?(atras?` · <span style="color:var(--red);font-weight:600">atrasada ${gpHa(t.prazo)}</span>`:' · até '+fmtDataBR(t.prazo).slice(0,5)):''}</div></div>
    <span class="tag tag-gray" style="white-space:nowrap">Plano de Guerra</span></div>`;}
function tarefasClienteHTML(o){const ts=gpTarefasOp(o);const h=hojeISO();const porPrazo=(a,b)=>((gpOpPrazo(a)||'9999').localeCompare(gpOpPrazo(b)||'9999'));
  const col=(quem,rot,cls,ph)=>{const ab=ts.filter(t=>t.quem===quem&&!t.feito).sort(porPrazo);const fe=ts.filter(t=>t.quem===quem&&t.feito).sort((a,b)=>(b.feitoEm||'').localeCompare(a.feitoEm||''));const atr=ab.filter(t=>gpOpPrazo(t)&&gpOpPrazo(t)<h).length;
    return `<div class="card card-pad" style="padding:14px 16px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="tag ${cls}" style="font-size:12.5px">${rot}</span><span class="gp-mini">${ab.length} aberta${ab.length===1?'':'s'}${atr?` · <span style="color:var(--red);font-weight:600">${atr} atrasada${atr>1?'s':''}</span>`:''}</span></div></div>
      <div style="display:flex;gap:6px;margin-bottom:4px"><input class="input" id="op_add_${quem}" placeholder="${ph}" style="flex:1;min-width:0;padding:8px 10px;font-size:13px" onkeydown="if(event.key==='Enter')gpOpAddRapido('${o.id}','${quem}')"><input type="date" class="input" id="op_add_p_${quem}" value="${diasSoma(h,7)}" style="width:140px;flex:0 0 auto;padding:8px 8px;font-size:13px"><button class="btn btn-primary btn-sm" onclick="gpOpAddRapido('${o.id}','${quem}')" title="Adicionar">${icoPlus}</button></div>
      ${ab.length?ab.map(t=>gpOpRowHTML(o,t)).join(''):`<div class="gp-mini" style="padding:12px 0;border-top:1px solid var(--line)">Nada em aberto.</div>`}
      ${fe.length?`<details style="margin-top:8px"><summary class="gp-link" style="font-size:12px;list-style:none;cursor:pointer">${fe.length} concluída${fe.length>1?'s':''}</summary>${fe.slice(0,40).map(t=>gpOpRowHTML(o,t)).join('')}</details>`:''}
    </div>`;};
  return `<div class="gp-mini" style="margin:0 0 8px">Demandas do dia a dia deste cliente, separadas do Plano de Guerra. O que sai dos "próximos passos" das reuniões cai aqui. Área interna: o cliente não vê.</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;align-items:start">${col('lidera','Nossas','tag-navy','Nova demanda nossa… (Enter)')}${col('cliente','Do cliente','tag-gold','O que cobrar do cliente… (Enter)')}</div>`;}
function gpTarefasHTML(list){const h=hojeISO(),em7=diasSoma(h,7);const q=GP.tq||'',st=GP.tst||'abertas',grp=GP.tgrp||'prazo',plano=!!GP.tplano;
  const itens=[];list.forEach(i=>{gpTarefasOp(i.o).forEach(t=>{if(q&&t.quem!==q)return;if(st==='abertas'&&t.feito)return;if(st==='feitas'&&!t.feito)return;itens.push({o:i.o,t,tipo:'op'});});
    if(plano&&!q)i.ts.forEach(t=>{if(st==='abertas'&&t.feito)return;if(st==='feitas'&&!t.feito)return;itens.push({o:i.o,t,tipo:'plano'});});});
  /* cobrança do cliente (#432): estado calculado por demanda; bloqueio não resolvido sai do fluxo do dia e vai para o bloco do fim */
  const _rc={};const reun=o=>_rc[o.id]||(_rc[o.id]=gpReunioesGrupo(o).map(r=>r.data));
  itens.forEach(x=>{x.cob=x.tipo==='op'?gpCobrarEstado(x.t,h,reun(x.o)):null;});
  const filtrado=GP.cob?itens.filter(x=>x.cob&&(GP.cob==='hoje'?x.cob.hoje:GP.cob==='pauta'?x.cob.pauta:x.cob.bloqueio)):itens;
  const bloq=filtrado.filter(x=>x.cob&&x.cob.bloqueio);const dia=filtrado.filter(x=>!(x.cob&&x.cob.bloqueio));
  itens.length=0;dia.forEach(x=>itens.push(x));
  itens.sort((a,b)=>((gpOpPrazo(a.t)||'9999').localeCompare(gpOpPrazo(b.t)||'9999'))||(a.o.nome||'').localeCompare(b.o.nome||''));
  const grupos=[];const add=(k,x)=>{let g=grupos.find(g=>g.k===k);if(!g){g={k,itens:[]};grupos.push(g);}g.itens.push(x);};
  if(grp==='cliente'){itens.slice().sort((a,b)=>(a.o.nome||'').localeCompare(b.o.nome||'','pt',{sensitivity:'base'})).forEach(x=>add(x.o.nome||'',x));}
  else{const ordem=['Cobrar hoje','Na pauta','Atrasadas','Hoje','Esta semana','Mais adiante','Sem prazo'];itens.forEach(x=>{const p=gpOpPrazo(x.t);add(x.cob&&x.cob.hoje?'Cobrar hoje':x.cob&&x.cob.pauta?'Na pauta':!p?'Sem prazo':p<h?'Atrasadas':p===h?'Hoje':p<=em7?'Esta semana':'Mais adiante',x);});grupos.sort((a,b)=>ordem.indexOf(a.k)-ordem.indexOf(b.k));}
  const nOp=itens.filter(x=>x.tipo==='op').length,nAtr=itens.filter(x=>!x.t.feito&&gpOpPrazo(x.t)&&gpOpPrazo(x.t)<h).length;
  const seg=(k,opts)=>`<div class="gp-seg">${opts.map(([v,l])=>`<button class="${(GP[k]||'')===v?'on':''}" onclick="gpSet('${k}','${v}')">${l}</button>`).join('')}</div>`;
  const barra=`${seg('tq',[['','Todas'],['lidera','Nossas'],['cliente','Do cliente']])}
      ${seg('tst',[['abertas','Abertas'],['feitas','Concluídas'],['todas','Tudo']])}
      <select class="gp-fsel" onchange="gpSet('tgrp',this.value)" title="Agrupar por">${[['prazo','Agrupar por prazo'],['cliente','Agrupar por cliente']].map(([v,l])=>`<option value="${v}" ${grp===v?'selected':''}>${l}</option>`).join('')}</select>
      <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;color:var(--muted)"><input type="checkbox" ${plano?'checked':''} onchange="gpSet('tplano',this.checked)" style="width:15px;height:15px" title="Incluir as tarefas do Plano de Guerra"> ${ehMobile()?'com ':''}Plano de Guerra</label>
      <span class="gp-mini" style="font-size:12.5px">${itens.length} tarefa${itens.length===1?'':'s'}${bloq.length?` · <span style="color:var(--red);font-weight:600">${bloq.length} em bloqueio</span>`:''}${nAtr?` · <span style="color:var(--red);font-weight:600">${nAtr} atrasada${nAtr>1?'s':''}</span>`:''}</span>
      <button class="btn btn-primary btn-sm" style="margin-left:auto" onclick="gpOpModal('','','lidera')">${icoPlus} Nova demanda</button>`;
  /* computador (#438): a fileira da Tarefas entra na caixa do topo (#gp_bar2), sem caixa própria; celular: caixa própria acima da lista */
  const b2=ehMobile()?null:$('#gp_bar2');if(b2){b2.innerHTML=barra;b2.hidden=false;}
  return `${b2?'':`<div class="card" style="padding:10px 14px;margin-bottom:12px"><div class="gp-bar">${barra}</div></div>`}
    <div class="gp-rol" data-gp-rol>${gpIndicadoresHTML(list,{recolhe:true})}${itens.length?grupos.map(g=>`<div class="card card-pad" style="padding:12px 16px;margin-bottom:12px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px"><div style="font-weight:700;font-size:13.5px;${g.k==='Atrasadas'?'color:var(--red)':g.k==='Cobrar hoje'?'color:var(--gold)':''}">${esc(g.k)}</div><span class="gp-mini">${g.itens.length}</span></div>${g.itens.map(x=>x.tipo==='op'?gpOpRowHTML(x.o,x.t,{cliente:grp!=='cliente',cob:x.cob}):gpPlanoRowHTML(x.o,x.t,{cliente:grp!=='cliente'})).join('')}</div>`).join('')
    :bloq.length?'':`<div class="card card-pad" style="text-align:center;color:var(--muted);padding:34px 20px"><div style="font-size:15px;font-weight:600;color:var(--ink)">${st==='feitas'?'Nenhuma demanda concluída com esses filtros':'Nenhuma demanda em aberto'}</div><div style="font-size:13px;margin-top:4px">As demandas nascem dos "próximos passos" das reuniões ou pelo botão "Nova demanda".</div></div>`}${bloq.length?`<details class="card card-pad gp-bloq" style="padding:12px 16px;margin-bottom:12px" ${GP.cob==='bloqueio'?'open':''}><summary style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:13.5px;color:var(--red)"><span>Bloqueios não resolvidos</span><span class="gp-mini">${bloq.length}</span></summary><div class="gp-mini" style="margin:4px 0 2px">Passou a reunião seguinte ao envio da ata e o cliente não resolveu. Fora do fluxo do dia: leve para a conversa com o cliente.</div>${bloq.sort((x,y)=>(y.cob.idade-x.cob.idade)||(x.o.nome||'').localeCompare(y.o.nome||'')).map(x=>gpOpRowHTML(x.o,x.t,{cliente:grp!=='cliente',cob:x.cob})).join('')}</details>`:''}</div>`;}
async function gpAcaoTarefa(orgId,rid,idx,quem){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const r=gpCrm(o).reunioes.find(x=>x.id===rid);if(!r||!r.acoes||!r.acoes[idx])return;
  const bruto=r.acoes[idx];const m=bruto.match(/^([^:]{2,40}):\s*(.+)$/);const tit=(m?m[2]:bruto).trim();
  if(gpTarefasOp(o).some(t=>!t.feito&&lmNorm(t.titulo)===lmNorm(tit)))return toast('Essa demanda já está em aberto');
  gpOpNova(o,tit,quem==='cliente'?'cliente':'lidera',diasSoma(hojeISO(),7),{deReuniao:rid});
  r.acoesTarefa=(r.acoesTarefa||[]).concat([idx]);gpRefresh();toast('Virou demanda '+(quem==='cliente'?'do cliente':'nossa')+' com prazo de 7 dias');await adminSaveKeys(o,['_crm']);}
async function gpAplicarPlanoPadrao(){const alvo=ADMIN_ORGS.filter(o=>!(o.dados&&(o.dados._arquivado||o.dados._demo))&&!orgDeConsultor(o)&&!(((o.dados||{})._projeto||{}).tarefas||[]).length);
  if(!alvo.length)return toast('Nenhuma unidade sem plano');
  if(!confirm('Aplicar o Onboarding padrão da Lidera em '+alvo.length+' unidade(s) sem plano? As etapas do Plano de Guerra entram depois, pelo PDF, após a reunião.\n\n'+alvo.map(o=>'• '+o.nome).join('\n')))return;
  let n=0;for(const o of alvo){o.dados=o.dados||{};o.dados._projeto={tarefas:projOnboardingSeed(),criadoEm:hojeISO(),_obV2:true,etapaAtual:'Onboarding',aberturas:{Onboarding:hojeISO()}};if(await adminSaveOrgKeys(o,['_projeto']))n++;}
  gpRefresh();toast('Onboarding aplicado em '+n+' unidade(s)');}

/* número da etapa (#581), só de exibição (nada é gravado no plano): 0 Onboarding, 1 a 6 as etapas, 7 Concluído, null Sem plano. Etapa com nome
   próprio: o número da posição dela no plano (projFaseN). "Aguardando plano de guerra" ainda é o 0 (terminou o Onboarding), logo depois dele na ordem. */
const GP_ETAPA_FIM=7;
function gpEtapaN(p,e){if(!e||e==='Sem plano')return null;if(e==='Concluído')return GP_ETAPA_FIM;if(e==='Onboarding'||e===GP_AGUARDA)return 0;return projFaseN(p,e)||null;}
function gpEtapaOrd(i){return i.etapaN==null?1e6:i.etapa==='Concluído'?1e5:i.etapaN+(i.etapa===GP_AGUARDA?.5:0);}
/* etapas presentes na lista, em ordem: [{e,ns,ord}]. O mesmo nome pode estar em posições diferentes em dois planos: mostra as duas ("2/3") */
function gpEtapasDe(list){const m=new Map();list.forEach(i=>{if(!i.etapa)return;const x=m.get(i.etapa)||{e:i.etapa,ns:[],ord:1e6};if(i.etapaN!=null&&!x.ns.includes(i.etapaN))x.ns.push(i.etapaN);x.ord=Math.min(x.ord,gpEtapaOrd(i));m.set(i.etapa,x);});
  return [...m.values()].map(x=>Object.assign(x,{ns:x.ns.sort((a,b)=>a-b).join('/')})).sort((a,b)=>a.ord-b.ord||a.e.localeCompare(b.e,'pt'));}
function gpEtapaNHTML(n){return n==null||n===''?'':`<b class="gp-et-n" data-gp-et-n="${n}" title="Número da etapa no projeto">${n}</b>`;}

/* retrato de gestão de um cliente: etapa, próxima tarefa, reuniões, saúde */
function gpInfo(o){const h=hojeISO();const d=o.dados||{};const p=(d._projeto&&Array.isArray(d._projeto.tarefas))?d._projeto:null;const ts=p?p.tarefas:[];
  const fases=[];ts.forEach(t=>{if(!fases.includes(t.fase))fases.push(t.fase);});
  const pendDe=f=>ts.filter(t=>t.fase===f&&!t.feito), feitoDe=f=>ts.filter(t=>t.fase===f&&t.feito);
  const naoOnb=fases.filter(f=>f!=='Onboarding');
  const crm=ADMIN_CRM[o.id]||{};let etapa='',auto=true;
  const soOnb=fases.length>0&&fases.every(f=>f==='Onboarding');
  if(!ts.length)etapa='Sem plano';
  else if(soOnb&&!ts.some(t=>!t.feito))etapa=GP_AGUARDA;
  else if(!ts.some(t=>!t.feito))etapa='Concluído';
  else if(p&&projBloqueio(p)){etapa=p.etapaAtual;auto=false;}
  else if(crm.etapaManual&&fases.includes(crm.etapaManual)&&pendDe(crm.etapaManual).length){etapa=crm.etapaManual;auto=false;}
  else etapa=projEtapaInferida(p);
  const naEtapa=ts.filter(t=>t.fase===etapa);const etapaFeitas=naEtapa.filter(t=>t.feito).length;
  const etapaRef=(etapa&&fases.includes(etapa))?projRefEtapa(o,etapa,fases):'';
  const atr=ts.filter(t=>!t.feito&&t.prazo&&t.prazo<h).sort((a,b)=>a.prazo.localeCompare(b.prazo));
  const maxAtraso=atr.length?gpDias(atr[0].prazo,h):0;
  let prox=null;if(atr.length)prox=atr[0];
  else{const pe=naEtapa.filter(t=>!t.feito);const comPrazo=pe.filter(t=>t.prazo).sort((a,b)=>a.prazo.localeCompare(b.prazo));prox=comPrazo[0]||pe[0]||ts.find(t=>!t.feito)||null;}
  const rs=gpReunioesGrupo(o);const feitas=rs.filter(r=>r.realizada&&r.data).sort((a,b)=>b.data.localeCompare(a.data));
  const ag=rs.filter(r=>!r.realizada&&r.data).sort((a,b)=>a.data.localeCompare(b.data));
  const ultR=feitas[0]||null;const proxR=ag.find(r=>r.data>=h)||null;const pendConf=ag.filter(r=>r.data<h);
  const diasSem=ultR?gpDias(ultR.data,h):null;
  const ops=gpTarefasOp(o);const opAbL=ops.filter(t=>!t.feito);const rdatas=rs.map(r=>r.data);const cobL=opAbL.map(t=>gpCobrarEstado(t,h,rdatas));const nBloq=cobL.filter(c=>c.bloqueio).length,nPauta=cobL.filter(c=>c.pauta).length,nCobHoje=cobL.filter(c=>c.hoje).length;
  const opAtrL=opAbL.filter((t,k)=>gpOpPrazo(t)&&gpOpPrazo(t)<h&&!cobL[k].bloqueio);   // bloqueio não resolvido sai do fluxo do dia (#432)
  const opMax=opAtrL.length?Math.max(...opAtrL.map(t=>gpDias(gpOpPrazo(t),h))):0;
  let ultAtiv=ultR?ultR.data:'';ts.forEach(t=>{if(t.feito&&(t.feitoEm||'')>ultAtiv)ultAtiv=t.feitoEm;});ops.forEach(t=>{if(t.feito&&(t.feitoEm||'')>ultAtiv)ultAtiv=t.feitoEm;});
  const cad=d._cadastro||{};const motivos=[];let nivel=0;const add=(n,t)=>{motivos.push({n,t});if(n>nivel)nivel=n;};
  const res=gpResultado(o);   // placar do cliente (#535): CMV, margem e tendência do último mês fechado, pelo kpis.hist
  let sit;
  if(o.status==='suspenso')sit='suspenso';
  else if(etapa==='Concluído')sit='concluido';
  else{
    if(atr.length>=3)add(2,atr.length+' tarefas atrasadas');else if(atr.length)add(1,atr.length===1?'1 tarefa atrasada':atr.length+' tarefas atrasadas');
    if(maxAtraso>14)add(2,'maior atraso: '+maxAtraso+' dias');
    if(diasSem==null)add(1,'nenhuma reunião registrada');else if(diasSem>GP_DIAS_CRITICO)add(2,diasSem+' dias sem reunião');else if(diasSem>GP_DIAS_ATENCAO)add(1,diasSem+' dias sem reunião');
    if(pendConf.length)add(1,'reunião de '+fmtDataBR(pendConf[pendConf.length-1].data).slice(0,5)+' a confirmar');
    if(!proxR)add(1,'sem próxima reunião agendada');
    if(opAtrL.length)add((opMax>14||opAtrL.length>=3)?2:1,opAtrL.length+' demanda'+(opAtrL.length>1?'s':'')+' atrasada'+(opAtrL.length>1?'s':'')+(opAtrL.some(t=>t.quem==='cliente')?' ('+opAtrL.filter(t=>t.quem==='cliente').length+' do cliente)':''));
    if(p&&projTravado(p))add(2,'travado há '+projTravadoDias(p)+' dia'+(projTravadoDias(p)===1?'':'s')+(p.travado.motivo?': '+p.travado.motivo:''));
    if(etapa==='Sem plano')add(1,'sem plano de projeto');
    else if(etapa===GP_AGUARDA)add(1,'Onboarding concluído, Plano de Guerra ainda não importado');
    else if(soOnb)add(0,'só o Onboarding no plano');
    else if(prox&&!prox.prazo)add(0,'próxima tarefa sem prazo');
    res.motivos.forEach(m=>add(m.n,m.t));
    sit=nivel===2?'critico':nivel===1?'atencao':'ok';}
  return {o,id:o.id,p,ts,fases,etapa,etapaN:gpEtapaN(p,etapa),etapaAuto:auto,etapaTot:naEtapa.length,etapaFeitas,etapaRef,pct:p?projPct(p):0,atr,maxAtraso,prox,ultR,proxR,pendConf,diasSem,ultAtiv,
    res,seg:(cad.segmento||'').trim(),socios:cadSociosLinha(cad),sit,nivel,motivos,soOnb,opAb:opAbL.length,opAtr:opAtrL.length,nBloq,nPauta,nCobHoje,opLid:opAbL.filter(t=>t.quem==='lidera').length,opCli:opAbL.filter(t=>t.quem==='cliente').length,nReun:feitas.length,grupoN:gpGrupo(o).length,donoId:orgDonoId(o),travado:!!(p&&projTravado(p)),travDias:p?projTravadoDias(p):0,travMotivo:(p&&p.travado&&p.travado.motivo)||'',bloqueio:!!(p&&projBloqueio(p)),modelo:projModelo(p)};}
const GP_SIT={critico:['Crítico','tag-red','var(--red)'],atencao:['Atenção','tag-amber','var(--amber)'],ok:['Em dia','tag-green','var(--green)'],concluido:['Concluído','tag-gray','var(--navy)'],suspenso:['Suspenso','tag-gray','var(--soft)']};
function gpCarteira(){return ADMIN_ORGS.filter(o=>!(o.dados&&(o.dados._arquivado||o.dados._demo))&&!grupoDe(o)).map(gpInfo);}
function gpFiltrar(infos){const q=lmNorm(GP.q);const h=hojeISO(),em7=diasSoma(h,7);
  const out=infos.filter(i=>{
    if(q&&!lmNorm([i.o.nome,i.seg,i.socios,i.o.responsavel,i.etapa,i.prox?i.prox.titulo:'',gpTarefasOp(i.o).filter(t=>!t.feito).map(t=>t.titulo+' '+gpSubs(t).map(x=>x.t).join(' ')).join(' '),orgDonoId(i.o)?donoNome(orgDonoId(i.o)):''].join(' ')).includes(q))return false;
    if(GP.etapa&&i.etapa!==GP.etapa)return false;
    if(GP.sit&&i.sit!==GP.sit)return false;
    if(GP.seg&&i.seg!==GP.seg)return false;
    if(GP.cons){if(GP.cons==='__lidera__'){if(orgDeConsultor(i.o))return false;}else if(i.o.consultor_id!==GP.cons)return false;}
    if(GP.grupo&&orgDonoId(i.o)!==GP.grupo)return false;
    if(GP.resp){const r=((i.prox&&i.prox.resp)||'').trim();if(GP.resp==='__sem__'){if(r)return false;}else if(r!==GP.resp)return false;}
    if(GP.reun==='sem15'&&!(gpVivo(i)&&(i.diasSem==null||i.diasSem>GP_DIAS_ATENCAO)))return false;
    if(GP.reun==='sem30'&&!(gpVivo(i)&&(i.diasSem==null||i.diasSem>GP_DIAS_CRITICO)))return false;
    if(GP.reun==='nunca'&&!(gpVivo(i)&&i.diasSem==null))return false;
    if(GP.reun==='semprox'&&!(gpVivo(i)&&!i.proxR))return false;
    if(GP.reun==='semana'&&!(i.proxR&&i.proxR.data<=em7))return false;
    if(GP.reun==='confirmar'&&!i.pendConf.length)return false;
    if(GP.reun==='atrasadas'&&!i.atr.length)return false;
    if(GP.reun==='travados'&&!i.travado)return false;
    if(GP.res==='fora'&&!(i.res.fora&&!i.res.naoConf))return false;if(GP.res==='piorando'&&!(i.res.piorando&&!i.res.naoConf))return false;
    if(GP.cob==='hoje'&&!i.nCobHoje)return false;if(GP.cob==='pauta'&&!i.nPauta)return false;if(GP.cob==='bloqueio'&&!i.nBloq)return false;
    return true;});
  return gpOrdenar(out);}
/* ---- ordem da Lista (#581): o seletor "Ordem" e o título da coluna são a mesma coisa (GP.ord); clicar de novo no título inverte (GP.oinv).
   vazio(i) = cliente sem o valor da ordem: fica no fim nos dois sentidos. Empate sai sempre pelo nome, de A a Z. */
const GP_ORDENS=[['critico','Mais críticos primeiro'],['etapa','Etapa do projeto'],['reuniao','Mais tempo sem reunião'],['proxreun','Próxima reunião mais perto'],['prazo','Prazo da próxima tarefa'],['desvio','Maior desvio da régua'],['parado','Parados há mais tempo'],['progasc','Menor progresso'],['progdesc','Maior progresso'],['nome','Nome (A a Z)']];
const gpSemReun=i=>i.diasSem==null?9999:i.diasSem;   // quem nunca teve reunião conta como o mais tempo sem
const gpNaEtapa=i=>i.etapaTot?i.etapaFeitas/i.etapaTot:0;
const GP_ORD_CMP={
  critico:{cmp:(a,b)=>(b.nivel-a.nivel)||(b.motivos.length-a.motivos.length)||(gpSemReun(b)-gpSemReun(a))},
  etapa:{cmp:(a,b)=>(gpEtapaOrd(a)-gpEtapaOrd(b))||(gpNaEtapa(a)-gpNaEtapa(b)),vazio:i=>i.etapaN==null},
  reuniao:{cmp:(a,b)=>gpSemReun(b)-gpSemReun(a)},
  proxreun:{cmp:(a,b)=>a.proxR.data.localeCompare(b.proxR.data),vazio:i=>!i.proxR},
  prazo:{cmp:(a,b)=>a.prox.prazo.localeCompare(b.prox.prazo),vazio:i=>!(i.prox&&i.prox.prazo)},
  progasc:{cmp:(a,b)=>a.pct-b.pct},progdesc:{cmp:(a,b)=>b.pct-a.pct},
  desvio:{cmp:(a,b)=>b.res.desvio-a.res.desvio,vazio:i=>i.res.naoConf||i.res.desvio==null},
  parado:{cmp:(a,b)=>(a.ultAtiv||'0000').localeCompare(b.ultAtiv||'0000')},
  nome:{cmp:(a,b)=>gpNomeCmp(a,b)}};
function gpNomeCmp(a,b){return (a.o.nome||'').localeCompare(b.o.nome||'','pt',{sensitivity:'base'});}
function gpOrdenar(list){const c=GP_ORD_CMP[GP.ord]||GP_ORD_CMP.critico,dir=GP.oinv?-1:1,vz=c.vazio||(()=>false);
  return list.sort((a,b)=>{const x=vz(a),y=vz(b);if(x||y)return x&&y?gpNomeCmp(a,b):x?1:-1;return dir*c.cmp(a,b)||gpNomeCmp(a,b);});}
function gpOrdOpcoes(){return GP_ORDENS.map(([v,l])=>`<option value="${v}" ${GP.ord===v?'selected':''}>Ordem: ${l}${GP.ord===v&&GP.oinv?' (invertida)':''}</option>`).join('');}
function gpOrdSel(v){GP.oinv=false;gpSet('ord',v);}   // escolher no seletor volta ao sentido normal
function gpOrdCol(k){if(GP.ord===k)GP.oinv=!GP.oinv;else{GP.ord=k;GP.oinv=false;}
  const x=(document.querySelector('#gp_res [data-gp-rol]')||{}).scrollLeft||0;gpPersist();GP_PAG=0;renderGestao();
  const cx=document.querySelector('#gp_res [data-gp-rol]');if(cx)cx.scrollLeft=x;const b=document.querySelector(`#gp_res [data-gp-ord="${k}"]`);if(b)b.focus({preventScroll:true});}
function gpSet(k,v){GP[k]=v;gpPersist();GP_PAG=0;if(k==='q'){const c=$('#gp_qclr');if(c)c.style.display=v?'':'none';gpRenderResultados();}else renderGestao();}
function gpLimpar(){const v=GP.view,o=GP.ord,oi=GP.oinv,pp=GP.pp;GP=Object.assign({},GP_DEF,{view:v,ord:o,oinv:oi,pp:pp});GP_PAG=0;gpPersist();renderGestao();}
function gpAtalho(campo,valor){GP[campo]=(GP[campo]===valor)?'':valor;gpPersist();renderGestao();}
function gpAbrir(id,tab){const _g=grupoDe(ADMIN_ORGS.find(x=>x.id===id));if(_g)id=_g.id;adminSel=id;adminProjTab=tab||'projeto';const o=ADMIN_ORGS.find(x=>x.id===id);if(o){const antes=JSON.stringify((o.dados&&o.dados._projeto)||null);projEnsure(o);if(JSON.stringify(o.dados._projeto)!==antes)projSaveOrg(o);}renderAdmin();window.scrollTo(0,0);const b=document.getElementById('adminScreen');if(b)b.scrollTop=0;}

function gpVivo(i){return i.sit!=='suspenso'&&i.sit!=='concluido';}
let _gpFiltrosAberto=false;   // celular: folha de baixo com os filtros aberta
let GP_SIDE=(function(){const larga=(typeof innerWidth!=='number'||innerWidth>=1200);try{const v=localStorage.getItem('flow_gp_side');return v===null?larga:v!=='0';}catch(e){return larga;}})();   // computador: barra lateral de filtros aberta (por aparelho); sem escolha salva, começa recolhida abaixo de 1200 px para a tabela caber
/* Filtros da Gestão (#417): no computador (> 640 px) numa barra lateral recolhível ao lado da lista; no celular, numa folha de baixo aberta pelo botão "Filtros" (com o contador). */
function gpToggleFiltros(){const lay=$('#gp_lay');if(!lay)return;
  if(ehMobile()){_gpFiltrosAberto=!_gpFiltrosAberto;lay.classList.toggle('sheet-on',_gpFiltrosAberto);}
  else{GP_SIDE=!GP_SIDE;try{localStorage.setItem('flow_gp_side',GP_SIDE?'1':'0');}catch(e){}lay.classList.toggle('side-off',!GP_SIDE);gpRolAjusta();setTimeout(gpRolAjusta,250);}
  const b=$('#gp_fbtn');if(b){const on=ehMobile()?_gpFiltrosAberto:GP_SIDE;b.setAttribute('aria-expanded',on?'true':'false');b.classList.toggle('on',on);}}
function gpStatsHTML(infos){const h=hojeISO(),em7=diasSoma(h,7);const vivos=infos.filter(gpVivo);const n=f=>infos.filter(f).length;
  const k=(rot,val,sub,cor,campo,valor)=>{const on=GP[campo]===valor;return `<button class="gp-stat ${on?'on':''}" onclick="gpAtalho('${campo}','${valor}')" title="${esc(sub)} · ${on?'Clique para tirar este filtro':'Clique para filtrar a lista'}"><span class="l">${rot}</span><span class="v" style="color:${cor}">${val}</span><span class="s">${sub}</span></button>`;};
  return `<div class="gp-stats">
    ${k('Críticos',n(i=>i.sit==='critico'),'precisam de ação agora','var(--red)','sit','critico')}
    ${k('Atenção',n(i=>i.sit==='atencao'),'algum ponto pendente','var(--amber)','sit','atencao')}
    ${k('Em dia',n(i=>i.sit==='ok'),'sem pendências','var(--green)','sit','ok')}
    ${k('Reuniões em 7 dias',n(i=>i.proxR&&i.proxR.data<=em7),'já agendadas','var(--navy)','reun','semana')}
    ${k('Sem contato',vivos.filter(i=>i.diasSem==null||i.diasSem>GP_DIAS_ATENCAO).length,'+'+GP_DIAS_ATENCAO+' dias sem reunião','var(--amber)','reun','sem15')}
    ${k('Tarefas atrasadas',infos.reduce((s,i)=>s+i.atr.length,0),n(i=>i.atr.length)+' cliente(s)','var(--red)','reun','atrasadas')}
    ${k('Travados',n(i=>i.travado),'avanço de etapa parado','var(--red)','reun','travados')}
    ${k('Fora da régua',n(i=>i.res.fora&&!i.res.naoConf),'CMV ou margem no último mês fechado','var(--red)','res','fora')}
    ${(function(){const ab=infos.reduce((s,i)=>s+i.opAb,0),at=infos.reduce((s,i)=>s+i.opAtr,0);const on=GP.view==='tarefas';return `<button class="gp-stat ${on?'on':''}" onclick="GP.view='tarefas';GP.tst='abertas';gpPersist();renderGestao()" title="${at?at+' atrasada'+(at>1?'s':''):'nossas e do cliente'} · Abre a visão Tarefas com as demandas em aberto"><span class="l">Demandas abertas</span><span class="v" style="color:${at?'var(--red)':'var(--navy)'}">${ab}</span><span class="s">${at?at+' atrasada'+(at>1?'s':''):'nossas e do cliente'}</span></button>`;})()}
  </div>`;}
const GP_ROT_CURTO={reun:'Reuniões',cob:'Cobrança',res:'Resultado',resp:'Responsável'};   // rótulo do chip na barra do topo (#438); a lista do filtro mantém o nome inteiro
function renderGestao(){const el=$('#admin_main');if(!el)return;const infos=gpCarteira();const mob=ehMobile();
  const uniq=a=>[...new Set(a.filter(Boolean))];
  const etapas=gpEtapasDe(infos);
  const segs=uniq(infos.map(i=>i.seg)).sort((a,b)=>a.localeCompare(b));
  const resps=uniq(infos.map(i=>((i.prox&&i.prox.resp)||'').trim())).sort((a,b)=>a.localeCompare(b));
  const sel=(k,rot,opts)=>{const os=opts.slice();if(GP[k]&&!os.some(([v])=>v===GP[k]))os.push([GP[k],GP[k]]);
    const cfg={sel:GP[k]||'',ops:os.map(([v,l])=>({k:v,label:l})),todos:'Todas',cb:v=>gpSet(k,v),buscaPh:'Buscar em '+rot.toLowerCase()+'…',tituloLista:rot,sm:!mob};
    if(!mob)return mselHTML('gpf_'+k,Object.assign(cfg,{rot:GP_ROT_CURTO[k]||rot}));   // computador (#438): chip "Rótulo: valor" na barra de filtros do topo
    return `<div class="gp-fl"><div class="gp-fl-t">${rot}</div>${mselHTML('gpf_'+k,cfg)}</div>`;};   // mselHTML: busca, contagem e folha de baixo no celular
  const chaves=['etapa','sit','reun','cob','res','seg','cons','resp','grupo'];const nFiltros=chaves.filter(k=>GP[k]).length;const ativo=nFiltros||GP.q;
  const donosIds=uniq(infos.map(i=>orgDonoId(i.o)));
  const semPlano=infos.filter(i=>!i.ts.length&&!orgDeConsultor(i.o));
  const sync=(function(){const s=Object.values(ADMIN_CRM).map(c=>c&&c.syncEm||'').sort().pop();return s?`<span class="gp-mini" title="Última vez em que a sincronização trouxe novidades do Google Agenda e das anotações do Gemini" style="display:inline-flex;gap:4px;align-items:center;white-space:nowrap">${icoGpSync}${mob?'':'agenda e anotações: '}${fmtDataBR(s.slice(0,10)).slice(0,5)} ${s.slice(11,16)}</span>`:'';})();
  const filtros=sel('sit','Situação',[['critico','Crítico'],['atencao','Atenção'],['ok','Em dia'],['concluido','Concluído'],['suspenso','Suspenso']])
    +sel('etapa','Etapa',etapas.map(x=>[x.e,x.ns===''?x.e:x.ns+' · '+x.e]))
    +sel('reun','Reuniões e prazos',[['sem15','Sem reunião há +'+GP_DIAS_ATENCAO+' dias'],['sem30','Sem reunião há +'+GP_DIAS_CRITICO+' dias'],['nunca','Nunca teve reunião'],['semprox','Sem próxima reunião agendada'],['semana','Reunião nos próximos 7 dias'],['confirmar','Reunião a confirmar'],['atrasadas','Com tarefa atrasada']])
    +sel('cob','Cobrança do cliente',[['hoje','Cobrar hoje (D+1 e D+3)'],['pauta','Na pauta da próxima reunião'],['bloqueio','Bloqueio não resolvido']])
    +(mob?sel('res','Resultado do mês',[['fora','Fora da régua (CMV ou margem)'],['piorando','3 meses piorando']]):'')   // #535: no computador a fileira de filtros não tem folga; o recorte fica no indicador "Fora da régua" (clicar filtra)
    +(segs.length?sel('seg','Segmento',segs.map(x=>[x,x])):'')
    +((IS_SUPER&&CONSULTORES.length)?sel('cons','Consultor',[['__lidera__','Lidera']].concat(CONSULTORES.map(c=>[c.id,c.nome||c.email||'Consultor']))):'')
    +(donosIds.length?sel('grupo','Grupo',donosIds.map(id=>[id,donoNome(id)+' ('+infos.filter(i=>orgDonoId(i.o)===id).length+' un.)'])):'')
    +sel('resp','Responsável da tarefa',resps.map(x=>[x,x]).concat([['__sem__','(sem responsável)']]));
  /* #464: os dois avisos da carteira vão para a região de avisos (não empurram mais os indicadores) */
  const gpAvVale=()=>!!document.getElementById('gp_kpis');
  if(ADMIN_PEND.length)avisoDaTela({id:'avGpPend',classe:'gp-pend-aviso',tipo:'atencao',fixo:true,titulo:ADMIN_PEND.length+(ADMIN_PEND.length===1?' cadastro novo':' cadastros novos')+' aguardando vínculo',
    texto:'Vincule cada cadastro a um cliente da carteira.',acoes:[{rotulo:'Ver em Clientes',primaria:true,fn:()=>adminSetModo('clientes')}],ignorar:'sessao',chave:'gpPend:'+ADMIN_PEND.length,vale:()=>gpAvVale()&&ADMIN_PEND.length>0});
  if(semPlano.length)avisoDaTela({id:'avGpSemPlano',classe:'gp-semplano-aviso',tipo:'atencao',fixo:true,titulo:semPlano.length+(semPlano.length===1?' unidade':' unidades')+' da carteira Lidera sem plano de projeto',
    texto:semPlano.slice(0,4).map(i=>i.o.nome).join(', ')+(semPlano.length>4?'…':'')+'.',acoes:[{rotulo:'Aplicar o Onboarding',primaria:true,fn:()=>gpAplicarPlanoPadrao()}],ignorar:'aparelho',chave:'gpSemPlano:'+semPlano.length,vale:gpAvVale});
  const avisos='';
  const visoes=`<div class="gp-seg">${[['tabela',icoGpList,'Lista'],['kanban',icoGpKanban,'Etapas'],['agenda',icoGpCal,'Agenda'],['tarefas',icoGpCheck,'Tarefas'],['gantt',icoGpGantt,'Gantt'],['numeros',icoGpNum,'Números']].map(([v,ic,l])=>`<button class="${GP.view===v?'on':''}" onclick="gpSet('view','${v}')">${ic}${l}</button>`).join('')}</div>`;
  const busca=`<div class="gp-search">${icoGpSearch}<input class="input" id="gp_q" value="${esc(GP.q)}" placeholder="${mob?'Buscar cliente, sócio, tarefa…':'Buscar cliente, sócio ou tarefa'}" oninput="gpSet('q',this.value)" style="padding-right:36px"><button class="clr" id="gp_qclr" style="display:${GP.q?'':'none'}" onclick="gpSet('q','');$('#gp_q').value='';$('#gp_q').focus()" title="Limpar busca">${icoX}</button></div>`;
  const ordem=`<select class="gp-fsel" onchange="gpOrdSel(this.value)" title="Ordem da lista">${gpOrdOpcoes()}</select>`;
  const exportar=`<button class="btn btn-ghost btn-sm" onclick="gpExportCSV()" title="Exportar a lista filtrada em planilha (CSV)">${icoGpDown}${mob?'':' Exportar'}</button>`;
  /* Computador (#438): sem barra lateral. Uma caixa só no topo, no padrão de Financeiro › Lançamentos: visões, busca, ordem e exportar;
     embaixo, os filtros em chips "Rótulo: valor" e, na visão Tarefas, a fileira dela (#gp_bar2, preenchida por gpTarefasHTML). A caixa de dados rola embaixo. */
  if(!mob){el.innerHTML=`${avisos}
  <div id="gp_kpis">${gpStatsHTML(infos)}</div>
  <div class="gp-lay gp-topo" id="gp_lay">
  <div class="gp-main">
  <div class="card gp-tool">
    <div class="gp-bar">${visoes}${busca}${ordem}${exportar}</div>
    <div class="gp-bar gp-frow" id="gp_frow"><span class="gp-frow-t" title="Filtros">${icoGpFilter}${nFiltros?` <b class="q">${nFiltros}</b>`:''}</span>${filtros}${ativo?`<a class="gp-link" onclick="gpLimpar()">Limpar filtros</a>`:''}<span class="gp-frow-fim"><span id="gp_cont" class="gp-mini"></span>${sync}</span></div>
    <div class="gp-bar gp-frow" id="gp_bar2" hidden></div>
  </div>
  <div id="gp_res" style="margin-top:10px"></div>
  </div>
  </div>`;
    gpRenderResultados();return;}
  el.innerHTML=`
  ${avisos}
  <div id="gp_kpis">${gpStatsHTML(infos)}</div>
  <div class="gp-lay${GP_SIDE?'':' side-off'}${(mob&&_gpFiltrosAberto)?' sheet-on':''}" id="gp_lay">
  <div class="gp-sheet-bg" onclick="gpToggleFiltros()"></div>
  <aside class="gp-side" id="gp_side" aria-label="Filtros da Gestão de projetos">
    <div class="gp-side-in card">
      <div class="gp-side-h"><span class="t">${icoGpFilter} Filtros${nFiltros?` <span class="q">${nFiltros}</span>`:''}</span><span class="acts">${nFiltros?`<a class="gp-link" onclick="gpLimpar()">Limpar</a>`:''}<button type="button" class="gp-side-x" onclick="gpToggleFiltros()" title="${mob?'Fechar':'Recolher os filtros'}" aria-label="${mob?'Fechar os filtros':'Recolher os filtros'}">${mob?icoX:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>'}</button></span></div>
      <div class="gp-side-f">${filtros}</div>
      <div class="gp-side-ft"><button type="button" class="btn btn-primary" id="gp_ver" onclick="gpToggleFiltros()">Ver resultados</button></div>
    </div>
  </aside>
  <div class="gp-main">
  <div class="card" style="padding:${mob?'10px 12px':'12px 14px'}">
    <div class="gp-bar">
      <div class="gp-search">${icoGpSearch}<input class="input" id="gp_q" value="${esc(GP.q)}" placeholder="${mob?'Buscar cliente, sócio, tarefa…':'Buscar cliente, sócio ou tarefa'}" oninput="gpSet('q',this.value)" style="padding-right:36px"><button class="clr" id="gp_qclr" style="display:${GP.q?'':'none'}" onclick="gpSet('q','');$('#gp_q').value='';$('#gp_q').focus()" title="Limpar busca">${icoX}</button></div>
      <button type="button" class="btn btn-ghost btn-sm gp-fbtn${(mob?_gpFiltrosAberto:GP_SIDE)?' on':''}" id="gp_fbtn" aria-expanded="${(mob?_gpFiltrosAberto:GP_SIDE)?'true':'false'}" aria-controls="gp_side" onclick="gpToggleFiltros()">${icoGpFilter} Filtros${nFiltros?` <b class="q">${nFiltros}</b>`:''}</button>
    </div>
    <div class="gp-bar" style="margin-top:10px">
      <div class="gp-seg">${[['tabela',icoGpList,'Lista'],['kanban',icoGpKanban,'Etapas'],['agenda',icoGpCal,'Agenda'],['tarefas',icoGpCheck,'Tarefas'],['gantt',icoGpGantt,'Gantt'],['numeros',icoGpNum,'Números']].map(([v,ic,l])=>`<button class="${GP.view===v?'on':''}" onclick="gpSet('view','${v}')">${ic}${l}</button>`).join('')}</div>
      <select class="gp-fsel" onchange="gpOrdSel(this.value)" title="Ordem da lista">${gpOrdOpcoes()}</select>
      <span id="gp_cont" class="gp-mini" style="font-size:12.5px"></span>
      ${ativo?`<a class="gp-link" onclick="gpLimpar()">Limpar filtros</a>`:''}
      <span style="margin-left:auto;display:inline-flex;gap:10px;align-items:center">${sync}<button class="btn btn-ghost btn-sm" onclick="gpExportCSV()" title="Exportar a lista filtrada em planilha (CSV)">${icoGpDown}${mob?'':' Exportar'}</button></span>
    </div>
  </div>
  <div id="gp_res" style="margin-top:12px"></div>
  </div>
  </div>`;
  gpRenderResultados();}
function gpRenderResultados(){const infos=gpCarteira();const list=gpFiltrar(infos);
  const kp=$('#gp_kpis');if(kp)kp.innerHTML=gpStatsHTML(infos);
  const vr=$('#gp_ver');if(vr)vr.textContent='Ver '+list.length+(list.length===1?' cliente':' clientes');
  const c=$('#gp_cont');if(c)c.textContent=list.length+' de '+infos.length+' cliente'+(infos.length===1?'':'s')+' · '+infos.filter(gpVivo).length+' em andamento';
  const b2=$('#gp_bar2');if(b2){b2.hidden=true;b2.innerHTML='';}   // só a visão Tarefas usa a 2ª fileira (#438)
  const el=$('#gp_res');if(!el)return;
  const vazio=(t,s)=>`<div class="card card-pad" style="text-align:center;color:var(--muted);padding:34px 20px"><div style="font-size:15px;font-weight:600;color:var(--ink)">${t}</div><div style="font-size:13px;margin-top:4px">${s}</div></div>`;
  if(!infos.length){el.innerHTML=vazio('Nenhum cliente na carteira ainda','Cadastre o primeiro cliente em "Clientes" para o painel começar a acompanhar o projeto.');return;}
  if(!list.length){el.innerHTML=vazio('Nenhum cliente com esses filtros',`<a class="gp-link" onclick="gpLimpar()">Limpar filtros</a> para ver a carteira inteira.`);return;}
  el.innerHTML=GP.view==='kanban'?gpKanbanHTML(list):GP.view==='agenda'?`<div class="gp-rol" data-gp-rol>${gpAgendaHTML(list)}</div>`:GP.view==='tarefas'?gpTarefasHTML(list):GP.view==='gantt'?`<div class="gp-rol" data-gp-rol>${gpIndicadoresHTML(list)}${gpGraficosHTML(list)}${gpGanttHTML(list)}</div>`:GP.view==='numeros'?gpNumerosHTML(list):gpTabelaHTML(list);
  gpRolAjusta();setTimeout(gpRolAjusta,350);setTimeout(gpRolAjusta,1200);}

/* ---- Painel: endereço por tela (#417) ----
   #/painel · #/painel/gestao[/lista|etapas|agenda|tarefas|gantt|numeros] · #/painel/clientes[/<id>[/<aba>]] · #/painel/uso · #/painel/configuracoes[/consultores] · #/painel/educacao.
   Mesmo padrão do app do cliente (go/rotaLer/rotaHashDe): F5 reabre a mesma tela, voltar/avançar do navegador e link colado funcionam.
   Filtros NÃO entram no endereço (ficam no localStorage flow_gp). Sem permissão ou id inexistente: cai no Início do painel. */
const PNL_SLUG={inicio:'',gestao:'gestao',clientes:'clientes',uso:'uso',config:'configuracoes',consultores:'configuracoes/consultores',educacao:'educacao'};
const PNL_TELA_DO_SLUG={inicio:'inicio',gestao:'gestao',clientes:'clientes',uso:'uso',configuracoes:'config',educacao:'educacao'};
const PNL_VIEW={tabela:'lista',kanban:'etapas',agenda:'agenda',tarefas:'tarefas',gantt:'gantt',numeros:'numeros'};
const PNL_VIEW_DO_SLUG={lista:'tabela',etapas:'kanban',agenda:'agenda',tarefas:'tarefas',gantt:'gantt',numeros:'numeros'};
const PNL_ABAS=['dados','cadastro','projeto','tarefas','reunioes'];
let PNL_PEND=null,PNL_APLIC=false,PNL_BOOTED=false;
function painelLer(h){const m=/^#\/painel(?:\/([^/?#]+))?(?:\/([^/?#]+))?(?:\/([^/?#]+))?\/?$/i.exec(String(h||''));if(!m)return null;
  const tela=PNL_TELA_DO_SLUG[(m[1]||'').toLowerCase()];if(!tela)return {tela:'inicio'};   // #/painel/qualquer-coisa: Início
  if(tela==='gestao')return {tela,view:PNL_VIEW_DO_SLUG[(m[2]||'').toLowerCase()]||null};
  if(tela==='clientes'){if(!m[2])return {tela};let id=m[2];try{id=decodeURIComponent(id);}catch(e){}
    const aba=(m[3]||'').toLowerCase();return {tela,cli:id,aba:PNL_ABAS.includes(aba)?aba:null};}
  if(tela==='config'&&(m[2]||'').toLowerCase()==='consultores')return {tela:'consultores'};
  return {tela};}
function painelHashDe(e){e=e||{};const tela=PNL_SLUG[e.tela]!=null?e.tela:'inicio';let h='#/painel';if(!PNL_SLUG[tela])return h;h+='/'+PNL_SLUG[tela];
  if(tela==='gestao'&&PNL_VIEW[e.view])h+='/'+PNL_VIEW[e.view];
  if(tela==='clientes'&&e.cli){h+='/'+encodeURIComponent(e.cli);if(PNL_ABAS.includes(e.aba))h+='/'+e.aba;}
  return h;}
function painelTelaVisivel(){return admOv('adminScreen')||admOv('formAdminScreen')||admOv('consScreen');}
function painelEstado(){if(admOv('formAdminScreen'))return {tela:'educacao'};if(admOv('consScreen'))return {tela:'consultores'};
  if(adminSel)return {tela:'clientes',cli:adminSel,aba:adminProjTab};
  const m=adminModo||'inicio';return m==='gestao'?{tela:'gestao',view:GP.view}:{tela:m};}
function painelPendDoHash(){const a=painelLer(location.hash)||painelLer(PNL_HASH0);if(a)PNL_PEND=a;return PNL_PEND;}   // antes do showAdmin: o 1º desenho não pode sobrescrever o link colado
function painelResolve(a){if(!a)return {tela:'inicio'};
  if((a.tela==='educacao'||a.tela==='consultores')&&!IS_SUPER)return {tela:'inicio'};
  if(a.cli){const o=(ADMIN_ORGS||[]).find(x=>String(x.id).toLowerCase()===String(a.cli).toLowerCase());if(!o)return {tela:'inicio'};return Object.assign({},a,{cli:o.id});}
  return a;}
function painelSync(soSubstitui){if(PNL_APLIC||PNL_PEND||!painelTelaVisivel())return;
  try{const h=painelHashDe(painelEstado());if(location.hash===h)return;
    const st=history.state,noPainel=/^#\/painel(\/|$)/.test(location.hash);
    if(soSubstitui||!noPainel||!(st&&st.flow))history.replaceState(Object.assign(rotaSt(HIST_I,0),{pnl:1,pa:noPainel&&st&&st.pa?st.pa:''}),'',rotaUrl(h));   // pa = endereço da entrada anterior, se for do painel (o Voltar da barra usa)
    else rotaPush(Object.assign(rotaSt(++HIST_I,0),{pnl:1,pa:location.hash}),'',rotaUrl(h));}catch(e){}}
async function painelAplica(a){PNL_APLIC=true;
  try{a=painelResolve(a);
    if(a.tela==='educacao'){if(!admOv('formAdminScreen'))await admIr('educacao',true);}
    else if(a.tela==='consultores'){if(!admOv('consScreen'))await admIr('consultores',true);}
    else{if(a.tela==='gestao'&&a.view){GP.view=a.view;gpPersist();}
      await admIr(a.cli?'clientes':a.tela,true);
      if(a.cli){await adminSelOrg(a.cli);if(a.aba){adminProjTab=a.aba;renderAdminMain();}}}}
  catch(e){}finally{PNL_APLIC=false;painelSync(true);}}
async function painelBoot(){const a=PNL_PEND;PNL_PEND=null;PNL_HASH0='';if(a)await painelAplica(a);else painelSync(true);}
function painelVoltaHist(){const st=history.state;return !!(st&&st.pnl&&st.pa&&painelTelaVisivel());}
window.addEventListener('popstate',e=>{if(PNL_APLIC||!painelTelaVisivel())return;
  try{const a=painelLer(location.hash);if(!a)return;
    if(!e.state)history.replaceState(Object.assign(rotaSt(++HIST_I,0),{pnl:1,pa:''}),'',location.href);   // # digitado na barra de endereço
    painelAplica(a);}catch(err){}});
// o endereço acompanha as trocas que não passam pelo admIr: aba do cliente, visão da Gestão, filtros (sem efeito no endereço)
['renderAdminMain','renderGestao'].forEach(n=>{const f=window[n];if(typeof f!=='function')return;window[n]=function(){const r=f.apply(this,arguments);painelSync();return r;};});
