/* ===================== AJUSTES DE INTERFACE (19/11/2026) =====================
   Camada de interface que vale para o app todo, sem mexer em regra de negócio:
   uxTabelas   tabela com class="tc" ganha rótulo em cada célula; no celular o CSS mostra cada linha como cartão
   uxIcones    emoji no começo de botão vira ícone desenhado (emoji muda de cara em cada aparelho)
   uxConfirma  confirmação própria, com botão nomeado, no lugar do confirm() do navegador
   Esc fecha a janela aberta. Um observador reaplica rótulos e ícones a cada redesenho de tela. */
const UX_SVG=p=>`<svg class="ux-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const UX_P={doc:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',subiu:'<path d="M7 17 17 7M9 7h8v8"/>',caiu:'<path d="M7 7l10 10M17 9v8H9"/>',colunas:'<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/>',busca:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',dots:'<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',check:'<path d="M20 6 9 17l-5-5"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',ban:'<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',sliders:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',box:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',calc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',plus:'<path d="M12 5v14M5 12h14"/>',print:'<path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
  cal:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  trend:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  bars:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  map:'<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
  list:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  down:'<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>',up:'<path d="M12 20V8M6 13l6-6 6 6M5 4h14"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  users:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M21 20c0-2.6-1.6-4.8-4-5.6"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  img:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 9"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'};
const UX_EMOJI={'\u{1F5A8}':'print','\u{1F4C5}':'cal','\u{1F5D3}':'cal','\u{1F4C8}':'trend','\u{1F4CA}':'bars','\u{1F5FA}':'map','\u{1F4CB}':'list','\u{1F4DD}':'edit','✎':'edit','⬇':'down','⬆':'up','\u{1F4E8}':'mail','\u{1F465}':'users','\u{1F512}':'lock','\u{1F5D1}':'trash','\u{1F5BC}':'img'};
const UX_RE=new RegExp('^(\\s*)('+Object.keys(UX_EMOJI).join('|')+')\\uFE0F?\\s*','u');
const UX_GEAR=UX_SVG(UX_P.gear);
function uxIcones(root){if(!root)return;
  root.querySelectorAll('button,a.btn,summary').forEach(el=>{for(const n of el.childNodes){if(n.nodeType!==3)continue;const t=n.nodeValue;if(!t.trim())continue;const m=t.match(UX_RE);if(!m)break;
    const sp=document.createElement('span');sp.innerHTML=UX_SVG(UX_P[UX_EMOJI[m[2]]]);n.nodeValue=t.slice(m[0].length);el.insertBefore(sp.firstChild,n);break;}});
  root.querySelectorAll('input[placeholder]').forEach(i=>{const p=i.getAttribute('placeholder');if(p&&p.indexOf('\u{1F50E}')===0){i.setAttribute('placeholder',p.replace(/^\u{1F50E}️?\s*/u,''));i.classList.add('ux-busca');}});}
function uxTabelas(root){if(!root)return;root.querySelectorAll('table.tc').forEach(t=>{const hs=[...t.querySelectorAll('thead th')].map(th=>th.textContent.replace(/[↑↓▲▼]/g,'').trim());
  t.querySelectorAll('tbody tr,tfoot tr').forEach(tr=>{if(tr.dataset.tc)return;tr.dataset.tc='1';let col=0;const so=tr.children.length===1;
    [...tr.children].forEach(td=>{const span=+td.getAttribute('colspan')||1;
      if(span>1||so)td.classList.add('tc-full');
      else{td.setAttribute('data-l',hs[col]||'');const tx=td.textContent.trim();if((!tx||tx==='—'||tx==='-')&&col>0&&!td.querySelector('input,select,button,svg,img,a'))td.classList.add('tc-vazio');}
      col+=span;});});});}
let _uxRaf=0;
/* valor de KPI que não cabe no cartão: reduz a fonte até caber (mínimo 12 px); se nem assim, deixa quebrar a linha. Nunca corta. */
function kpiFit(root){if(!root)return;root.querySelectorAll('.kpi').forEach(k=>{if(k.offsetParent)k.classList.toggle('kpi-estreito',k.getBoundingClientRect().width<200&&!ehMobile());});root.querySelectorAll('.kpi .k-val,.dsh-kpi-val').forEach(el=>{if(!el.offsetParent)return;
  el.style.fontSize='';el.style.whiteSpace='';el.style.textOverflow='';
  const card=el.closest('.kpi,.dsh-kpi')||el.parentElement,cr=card.getBoundingClientRect(),pr=parseFloat(getComputedStyle(card).paddingRight)||0;
  const livre=()=>Math.min(el.clientWidth||1e9,cr.right-pr-el.getBoundingClientRect().left),precisa=()=>el.scrollWidth;
  const cw=livre(),sw=precisa();if(cw<=0||sw<=cw)return;
  const fs=parseFloat(getComputedStyle(el).fontSize)||20;el.style.fontSize=Math.max(12,Math.floor(fs*cw/sw*0.97*10)/10)+'px';el.style.textOverflow='clip';
  if(precisa()>livre())el.style.whiteSpace='normal';});}
function uxAplicar(){_uxRaf=0;try{uxTabelas(document.getElementById('view'));uxIcones(document.body);kpiFit(document.getElementById('view'));abasAjusta(document.getElementById('view'));}catch(e){}}
window.addEventListener('resize',()=>{clearTimeout(window._kpiT);window._kpiT=setTimeout(()=>{kpiFit(document.getElementById('view'));abasAjusta(document.getElementById('view'));},150);});
function uxAgendar(){if(!_uxRaf)_uxRaf=requestAnimationFrame(uxAplicar);}
(function(){const ini=()=>{try{new MutationObserver(uxAgendar).observe(document.body,{childList:true,subtree:true});uxAgendar();}catch(e){}};if(document.body)ini();else document.addEventListener('DOMContentLoaded',ini);})();

/* ---- cabeçalho fixo ao rolar (#125) ----
   O CSS deixa o <thead> sticky. Aqui se resolve o que fica entre a tabela e quem rola de verdade (#view, janela, painel ou a página):
   - invólucro que rola de lado (.scroll-x, .folha-scroll…) com a tabela cabendo → thf-solto (overflow-x:clip), e o sticky funciona;
   - o mesmo invólucro com a tabela mais larga (precisa rolar de lado) → a tabela vira thf-larga: o thead desce junto com a rolagem
     de quem rola (animação ligada à rolagem, --thf-a/--thf-b/--thf-d em px; sem suporte do navegador, thfSombra() move por JS);
   - outro ancestral com overflow (hidden, por ex. num cartão) → thf-corta (overflow:clip, que corta igual mas não prende o sticky).
   thf-preso põe a sombra quando o cabeçalho descolou do topo da tabela. Celular (≤ 640 px): nada. */
let _thfRaf=0,_thfSomRaf=0;
const THF_ANIM=(()=>{try{return CSS.supports('animation-timeline','--x')&&CSS.supports('animation-range','10px 20px');}catch(e){return false;}})();
const THF_RAIZ='#view,.modal,#adminScreen,#consScreen,#formAdminScreen';
/* Toda lista com linha de títulos de coluna: <table> com <thead>; <table> sem <thead> cuja 1ª linha é de títulos (só <th>, ou em
   maiúsculas, como no DRE: vira tr.thf-cab-linha); e lista em grade de <div> com a linha de títulos .mob-head (Contas a Pagar e a
   Receber, Custos Fixos, Buffet do dia…), que fica presa dentro do bloco dela (thf-cab). Documento editável e folha de impressão, não. */
function thfCab(t){if(t.tagName!=='TABLE')return t;if(t.tHead)return t.tHead;
  const r=t.rows[0];if(!r||t.rows.length<3)return null;
  const so_th=r.cells.length&&[...r.cells].every(c=>c.tagName==='TH'),maiusc=getComputedStyle(r).textTransform==='uppercase'||(r.cells[1]&&getComputedStyle(r.cells[1]).textTransform==='uppercase');
  if(!so_th&&!maiusc)return null;if(!r.classList.contains('thf-cab-linha'))r.classList.add('thf-cab-linha');return r;}
function thfTabelas(){const out=[];document.querySelectorAll(THF_RAIZ).forEach(r=>{if(r.parentElement&&r.parentElement.closest(THF_RAIZ))return;
  r.querySelectorAll('table').forEach(t=>{if(t.dataset.thf!=='nao'&&!t.parentElement.closest('table')&&t.offsetParent&&!t.closest('[contenteditable],.jd-body,#printArea,.print-only')&&thfCab(t))out.push(t);});
  r.querySelectorAll('.mob-head').forEach(h=>{if(h.offsetParent&&h.nextElementSibling&&!h.closest('table'))out.push(h);});});return out;}
function thfOv(el){if(!el.dataset.thfOv){const cs=getComputedStyle(el);el.dataset.thfOv=[cs.overflowX,cs.overflowY,cs.maxHeight==='none'?'':'mh',/fixed|absolute/.test(cs.position)?'fx':''].join('/');}return el.dataset.thfOv.split('/');}
/* quem rola de verdade na vertical: os conhecidos, quem tem altura máxima ou é fixo, ou quem já tem conteúdo passando da altura */
function thfEhRolador(el,[ox,oy,mh,fx]){if(!/(auto|scroll)/.test(oy))return false;
  return !!(mh||fx||el.matches('#view,.modal-body,.modal-overlay,#adminScreen,#consScreen,#formAdminScreen')||(!el.classList.contains('thf-solto')&&el.scrollHeight>el.clientHeight+1));}
/* ---- barra de filtros presa junto com o cabeçalho (#125, pedido da homologação) ----
   A partir de 768 px, a barra de filtros/busca logo acima da tabela também fica presa, e o thead logo abaixo dela, como uma faixa só.
   thfBarras(t) acha a barra subindo da tabela até quem rola: em cada nível olha os irmãos de cima, pulando o que é baixo e sem
   campos (título, linha de informação, totais, aviso, até 60 px); o 1º irmão com campos (input, select, filtro ou 2+ botões) de até 160 px
   é a barra, e um 2º logo acima dela entra se tiver até 60 px (Fluxo: "Ver por" e a linha de filtros). Para em bloco alto,
   nas abas do módulo e nos cartões de KPI. Tabela com campos no próprio thead (Lançamentos realizados) já tem os filtros presos: nada.
   A barra (thf-barra) é sticky no mesmo topo do thead, com o fundo de quem está atrás dela; o thead desce a altura dela (ResizeObserver). */
const THF_CAMPOS='input:not([type=hidden]),select,textarea,.msel';
/* tem cara de barra de filtros: campo, seletor ou um grupo de 2+ botões (chips Todos/Só CMV, Dia/Semana/Mês); um botão sozinho ("Abrir produto") não */
function thfTemCampos(s){return s.matches(THF_CAMPOS)||!!s.querySelector(THF_CAMPOS)||s.querySelectorAll('button').length>=2;}
let _thfRO=null;
function thfBarras(t,raiz){const m=thfMarcadasDe(t),h=thfBarrasAcha(t,raiz).filter(b=>!m.some(x=>x===b||x.contains(b)||b.contains(x)));
  if(!m.length)return h;
  /* da mais perto da tabela para a mais longe (quem chama inverte e empilha de cima para baixo) */
  return h.concat(m).sort((x,y)=>x.compareDocumentPosition(y)&Node.DOCUMENT_POSITION_FOLLOWING?1:-1);}
function thfBarrasAcha(t,raiz){if(innerWidth<768||thfCab(t).querySelector('input,select,textarea,.msel'))return [];
  const out=[];let el=t;
  while(el&&el!==raiz&&el.parentElement){let s=el.previousElementSibling;
    for(;s;s=s.previousElementSibling){
      const cs=getComputedStyle(s);if(cs.display==='none'||cs.position==='absolute'||cs.position==='fixed'||s.classList.contains('print-only')||s.classList.contains('thf-flut'))continue;
      const h=s.offsetHeight,campos=thfTemCampos(s);
      if(s.matches('.tabs,.kpi-grid,.kpi-sec,.pill-filter.tabs,.subabas,.card')||s.querySelector('.kpi-grid,table,.card,.btn-primary'))return out;   /* abas, KPIs, cartões e blocos com ação principal (status, formulários, notas a definir) não são barra */
      if(!campos){if(h<=60&&!out.length)continue;if(h<=60&&out.length===1)continue;return out;}
      if(!out.length){if(h>160)return out;out.push(s);continue;}
      if(h<=60)out.push(s);return out;}
    if(out.length)return out;
    el=el.parentElement;}
  return out;}
/* ---- tabela larga em navegador sem animação ligada à rolagem (Safari até o 18, Firefox): cabeçalho flutuante ----
   Ali o thead descia por JS a cada rolagem (thfSombra): como a rolagem é feita fora da thread do JS, o cabeçalho subia junto com as
   linhas e voltava um quadro depois (o "tranco" ao rolar Lançamentos Realizados, Folha, Fluxo e Ponto de equilíbrio).
   Agora, nesses navegadores, uma CÓPIA do thead fica num bloco de altura zero, sticky, logo antes do invólucro que rola de lado:
   quem prende é o navegador (position:sticky), sem JS na rolagem vertical. Parada, a cópia cobre o thead de verdade (mesmo lugar,
   mesmas larguras); o JS só acompanha a rolagem de lado e as larguras. Clique na cópia vale no cabeçalho de verdade (ordenar).
   Cabeçalho com campo (filtro na própria linha de títulos) continua no caminho antigo: a cópia teria um campo morto. */
const THF_FLUT_CSS=['paddingTop','paddingRight','paddingBottom','paddingLeft','fontSize','fontWeight','fontFamily','fontStyle','fontVariantNumeric','lineHeight','letterSpacing','textTransform','textAlign','verticalAlign','whiteSpace','color','backgroundColor','borderTopWidth','borderTopStyle','borderTopColor','borderBottomWidth','borderBottomStyle','borderBottomColor','borderLeftWidth','borderLeftStyle','borderLeftColor','borderRightWidth','borderRightStyle','borderRightColor','position','left','right','zIndex'];   /* position/left: coluna presa na lateral (1ª coluna da Folha) continua presa na cópia */
function thfFlutPode(t){return !THF_ANIM&&!!t.tHead&&!t.tHead.querySelector('input,select,textarea,.msel');}
/* o mesmo elemento na outra árvore (cópia ↔ original), pelo caminho de índices a partir do thead */
function thfFlutPar(de,para,el){const cam=[];for(let x=el;x&&x!==de;x=x.parentElement){if(!x.parentElement)return null;cam.unshift([...x.parentElement.children].indexOf(x));}let y=para;for(const i of cam){y=y&&y.children[i];}return y||null;}
function thfFlut(t,inv,top){let f=t._thfFlut;
  if(!inv){if(f){f.remove();t._thfFlut=null;t.classList.remove('thf-flutua');}return;}
  if(!f||!f.isConnected||f.nextElementSibling!==inv){if(f)f.remove();
    f=document.createElement('div');f.className='thf-flut no-print';f.setAttribute('aria-hidden','true');f.innerHTML='<div class="thf-flut-j"></div>';f._thfT=t;
    /* clique na cópia: repete no elemento de verdade (ordenar pela coluna, marcar todos…) */
    f.addEventListener('click',e=>{const c=f.querySelector('thead'),o=c&&t.tHead&&thfFlutPar(c,t.tHead,e.target);if(o&&o!==t.tHead){e.preventDefault();e.stopPropagation();o.click();}},true);
    inv.parentNode.insertBefore(f,inv);t._thfFlut=f;t.classList.add('thf-flutua');t.tHead.style.transform='';
    if(!inv._thfFlutOuve){inv._thfFlutOuve=1;inv.addEventListener('scroll',()=>{const g=inv.previousElementSibling;if(g&&g.classList.contains('thf-flut')&&g.firstChild)g.firstChild.scrollLeft=inv.scrollLeft;},{passive:true});}
    try{if(window.ResizeObserver){_thfRO=_thfRO||new ResizeObserver(thfAgendar);_thfRO.observe(t);}}catch(e){}}
  const j=f.firstChild,h=t.tHead,ass=h.innerHTML+'\u0001'+t.className.replace(/\bthf-\S+/g,'');
  if(f._ass!==ass){f._ass=ass;j.innerHTML='';const ct=document.createElement('table');ct.className=t.className.replace(/\bthf-\S+/g,'').trim();ct.dataset.thf='nao';
    const ch=h.cloneNode(true);ch.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));ch.querySelectorAll('a,button,[tabindex]').forEach(x=>x.setAttribute('tabindex','-1'));ct.appendChild(ch);j.appendChild(ct);}
  /* medidas: a cópia com as larguras e alturas do cabeçalho de verdade, cortada na largura visível do invólucro */
  const ct=j.firstChild,ch=ct.tHead,ir=inv.getBoundingClientRect(),hr=h.getBoundingClientRect();
  const st=(el,k,v)=>{if(el.style[k]!==v)el.style[k]=v;};
  st(ct,'width',t.offsetWidth+'px');
  [...h.rows].forEach((r,i)=>{const cr=ch.rows[i];if(!cr)return;st(cr,'height',r.getBoundingClientRect().height+'px');
    [...r.cells].forEach((c,k)=>{const cc=cr.cells[k];if(!cc)return;const cs=getComputedStyle(c),w=c.getBoundingClientRect().width+'px';
      st(cc,'boxSizing','border-box');st(cc,'width',w);st(cc,'minWidth',w);st(cc,'maxWidth',w);THF_FLUT_CSS.forEach(p=>st(cc,p,cs[p]));});});
  st(f,'top',top+'px');
  st(j,'left',(inv.offsetLeft-f.offsetLeft+inv.clientLeft)+'px');st(j,'width',inv.clientWidth+'px');st(j,'height',(hr.height+10)+'px');
  /* a cópia começa onde o thead de verdade está dentro do invólucro (em geral, no topo dele) */
  st(j,'top',Math.max(0,Math.round(hr.top-ir.top+(parseFloat(getComputedStyle(inv).marginTop)||0)))+'px');
  if(j.scrollLeft!==inv.scrollLeft)j.scrollLeft=inv.scrollLeft;}
function thfFundo(el){for(let a=el;a;a=a.parentElement){const c=getComputedStyle(a).backgroundColor,m=/rgba?\(([^)]+)\)/.exec(c);if(m){const p=m[1].split(',').map(parseFloat);if(p.length<4||p[3]>=0.99)return c;}}return getComputedStyle(document.body).backgroundColor;}
/* Abas fixas no topo: as barras de aba (.pill-filter.tabs) e de subaba (.pill-filter.subabas) que são filhas diretas da tela
   (#view) ganham .aba-fixa e um top empilhado (cada uma abaixo das de cima). No computador quem rola é o .content (o top
   desconta o padding dele, como no cabeçalho de tabela); até 900 px é a página, com o topo preso por cima. Roda no começo de
   thfAjusta (toda mudança de tela e redimensionamento); o cabeçalho de tabela e as barras de filtro somam abasAltPara(). */
function abasFixasAjusta(){const v=document.getElementById('view');if(!v)return;
  const pag=innerWidth<=900,rol=pag?null:v.closest('.content'),tb=document.querySelector('.topbar');
  const topo=pag?(tb&&getComputedStyle(tb).position==='sticky'?tb.offsetHeight:0):-(parseFloat(getComputedStyle(rol||v).paddingTop)||0);
  const barras=[...v.children].filter(b=>b.matches('.pill-filter.tabs,.pill-filter.subabas,.kpi-sec.kpi-fixa')&&(innerWidth>640||!b.matches('.kpi-sec'))&&getComputedStyle(b).display!=='none');   // indicadores presos (kpi-fixa): só a partir de 641 px
  v.querySelectorAll('.aba-fixa').forEach(b=>{if(!barras.includes(b)){b.classList.remove('aba-fixa');b.style.top='';}});
  let top=topo,alt=0;barras.forEach(b=>{if(!b.classList.contains('aba-fixa'))b.classList.add('aba-fixa');const t=top+'px';if(b.style.top!==t)b.style.top=t;top+=b.offsetHeight;alt+=b.offsetHeight;});
  /* rolar até um elemento (scrollIntoView) para abaixo das barras presas */
  const r=document.documentElement,c=v.closest('.content');
  if(pag){const a=(topo+alt)+'px';if(r.style.getPropertyValue('--abas-alt-pag')!==a)r.style.setProperty('--abas-alt-pag',a);if(c)c.style.removeProperty('--abas-alt');}
  else{if(c&&c.style.getPropertyValue('--abas-alt')!==alt+'px')c.style.setProperty('--abas-alt',alt+'px');r.style.removeProperty('--abas-alt-pag');}
  abasPresas();lcFunilAltura(v,pag,pag?topo+alt:alt);chkListaAltura();}
/* fundo da barra presa só com a página rolada (quem rola: o .content no computador, a página até 900 px) */
function abasPresas(){const v=document.getElementById('view');if(!v)return;const bs=v.querySelectorAll(':scope>.aba-fixa');if(!bs.length)return;
  const rol=innerWidth<=900?document.scrollingElement:v.closest('.content'),presa=!!rol&&rol.scrollTop>0;
  bs.forEach(b=>{if(b.classList.contains('aba-presa')!==presa)b.classList.toggle('aba-presa',presa);});}
let _abasRaf=0;document.addEventListener('scroll',()=>{if(!_abasRaf)_abasRaf=requestAnimationFrame(()=>{_abasRaf=0;abasPresas();});},true);
/* Funil da Lista de Compras: o quadro ocupa a altura que sobra da tela abaixo das barras presas; a página rola até ele
   encher a tela e, dali, cada coluna rola os próprios cartões. */
function lcFunilAltura(v,pag,pilha){const f=v.querySelector('.lc-funil');if(!f)return;
  // pilha: altura das barras presas (no celular, já com o topo). A altura é a área visível de quem rola, menos a pilha e menos o que
  // vem depois do quadro na página: assim, rolando até o fim, o quadro para exatamente embaixo das barras.
  const rol=pag?document.scrollingElement:v.closest('.content');if(!rol)return;const top0=pag?0:rol.getBoundingClientRect().top;
  const fimNoDoc=f.getBoundingClientRect().bottom-top0+rol.scrollTop,depois=Math.max(0,rol.scrollHeight-fimNoDoc);
  const vis=pag?innerHeight:rol.clientHeight;const h=Math.max(360,Math.round(vis-pilha-depois-8));if(f.style.height!==h+'px')f.style.height=h+'px';}
/* quanto o cabeçalho de tabela / barra de filtro precisa descer: o topo preso (quando a página rola) + as abas presas acima da tabela */
function abasAltPara(t,rol){let a=0;
  if(!rol){const tb=document.querySelector('.topbar');if(tb&&tb.offsetParent!==null&&getComputedStyle(tb).position==='sticky'&&!t.closest('.modal,#adminScreen,#consScreen,#formAdminScreen'))a+=tb.offsetHeight;}
  /* indicadores presos (.kpi-sec.aba-fixa): o fundo deles cobre também a folga de baixo (margin-bottom, clip-path da .aba-presa);
     o cabeçalho e a barra de filtro param abaixo dessa folga, senão ficam escondidos atrás dela (homologação do #226) */
  const v=document.getElementById('view');if(v&&v.contains(t))v.querySelectorAll(':scope>.aba-fixa').forEach(b=>{if(b.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_FOLLOWING)a+=b.offsetHeight+(b.classList.contains('kpi-sec')?(parseFloat(getComputedStyle(b).marginBottom)||0):0);});
  return a;}
/* prende uma barra: topo (borda de quem rola) + alt (o que já está preso acima dela). Devolve o alt para quem vem embaixo.
   Barra marcada com um trecho que não precisa ficar à vista (título, resumo): sobe esse trecho para fora (topo negativo). */
function thfPrende(b,topo,alt,presas){presas.add(b);
  if(!b.classList.contains('thf-barra')){b.classList.add('thf-barra');try{if(window.ResizeObserver){_thfRO=_thfRO||new ResizeObserver(thfAgendar);_thfRO.observe(b);}}catch(e){}}
  /* fundo: o da própria barra, se ela tem; senão o de quem está atrás dela. As laterais estendidas usam sempre o de trás */
  const fp=thfFundo(b.parentElement),f=thfFundo(b)===fp?fp:thfFundo(b);if(b.style.getPropertyValue('--thf-fundo')!==f)b.style.setProperty('--thf-fundo',f);
  const corte=thfCorte(b),tp=(topo+alt-corte)+'px';if(b.style.top!==tp)b.style.top=tp;alt+=b.offsetHeight-corte;
  /* barra mais estreita que o cartão (a busca da Folha): o fundo dela se estende até as bordas de dentro do cartão, para as linhas não aparecerem do lado */
  const pa=b.parentElement,pr=pa.getBoundingClientRect(),br=b.getBoundingClientRect(),x0=pr.left+pa.clientLeft,esq=Math.max(0,Math.round(br.left-x0)),dir=Math.max(0,Math.round(x0+pa.clientWidth-br.right));
  /* cópias do fundo da barra deslocadas para os lados por box-shadow (não corta nada: o seletor que abre da barra continua por cima) */
  const sombras=[],w=Math.max(8,br.width/2);if(esq>2||dir>2){[[-1,esq],[1,dir]].forEach(([sn,ext])=>{for(let x=Math.min(w,ext);ext>0;x=Math.min(x+w,ext)){sombras.push(`${sn*x}px 0 0 0 ${fp}`);if(x>=ext)break;}});}
  const bs=sombras.join(',');if(b.style.getPropertyValue('--thf-lados')!==bs){if(bs)b.style.setProperty('--thf-lados',bs);else b.style.removeProperty('--thf-lados');}
  b.classList.toggle('thf-barra-estreita',!!bs);return alt;}
function thfSolta(b){b.classList.remove('thf-barra','thf-barra-estreita');b.style.top='';b.style.removeProperty('--thf-lados');b.style.removeProperty('--thf-fundo');try{_thfRO&&_thfRO.unobserve(b);}catch(e){}}
/* ---- barra de busca e filtros MARCADA (#306): um componente só para todas as telas ----
   A tela marca a própria barra em vez de depender da heurística do thfBarras:
     data-fixa="chave"     no bloco que fica preso (a barra; pode ser o cartão dela, quando a lista está em outros cartões)
     data-fixa-de          (opcional, dentro da barra) daqui para baixo é o que fica à vista; o que vem acima (título, resumo) sobe
     data-fixa-busca       o campo de busca (ou o rótulo que o envolve), filho direto da linha de filtros
     data-fixa-n="2"       quantos filtros estão ligados; é o que cria o botão "Filtros" no celular
     data-fixa-antes       (opcional) filho da linha que fica à vista acima da faixa, sem prender (o período)
     data-fixa-fica        (opcional) filho da linha que não recolhe no celular (o aviso "Também em: …" logo abaixo da busca)
   Computador (de 641 px): a barra prende abaixo das abas e o cabeçalho da tabela logo abaixo dela; com ou sem tabela na tela.
   Celular (até 640 px): a barra vira uma faixa fina e presa: busca + botão "Filtros" com a contagem; o botão abre os mesmos filtros. */
const BFX_AB={};
function bfxVis(b){return !!b.offsetParent&&!b.closest('.modal,#printArea,.print-only');}
function thfMarcadasDe(t){if(innerWidth<=640)return [];const v=t.closest(THF_RAIZ);if(!v)return [];
  return [...v.querySelectorAll('[data-fixa]')].filter(b=>bfxVis(b)&&b.parentElement.contains(t)&&!b.contains(t)&&!!(b.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_FOLLOWING)&&bfxCabe(b));}
function thfCorte(b){if(!b.hasAttribute('data-fixa'))return 0;
  const de=(innerWidth<=640&&b.querySelector('[data-fixa-busca]'))||b.querySelector('[data-fixa-de]');if(!de||!de.offsetParent)return 0;
  return Math.max(0,Math.round(de.getBoundingClientRect().top-b.getBoundingClientRect().top)-(innerWidth<=640?6:8));}
/* quem rola a barra (o mesmo caminho das tabelas): bloco que só corta (overflow:hidden) no meio do caminho passa a cortar sem virar rolagem */
function thfRolDe(b){let el=b.parentElement;
  while(el&&el!==document.body&&el!==document.documentElement){const ov=thfOv(el),[ox,oy]=ov;
    if(ox==='visible'&&oy==='visible'){el=el.parentElement;continue;}
    if(thfEhRolador(el,ov))return el;
    if(!/(auto|scroll)/.test(ox)&&!el.classList.contains('thf-corta')){el.classList.add('thf-corta');if(getComputedStyle(el).display==='block')el.classList.add('thf-bfc');}
    el=el.parentElement;}
  return null;}
function bfxPrende(b,presas){const rol=thfRolDe(b),topo=rol?-(parseFloat(getComputedStyle(rol).paddingTop)||0):0;thfPrende(b,topo,abasAltPara(b,rol),presas);}
/* celular: a linha de filtros vira busca + botão "Filtros"; o resto recolhe (CSS .bfx-linha) e o botão abre (.bfx-ab) */
function bfxMonta(){const cel=innerWidth<=640;
  document.querySelectorAll('#view [data-fixa]').forEach(b=>{
    const bus=b.querySelector('[data-fixa-busca]'),lin=bus&&bus.parentElement,tem=cel&&!!lin&&b.hasAttribute('data-fixa-n');
    let bt=b.querySelector('.bfx-bt');
    if(!tem){if(bt)bt.remove();[b,...b.querySelectorAll('.bfx-linha')].forEach(l=>{if(l.classList.contains('bfx-linha')){l.classList.remove('bfx-linha','bfx-ab');l.style.removeProperty('--bfx-w');}});return;}
    if(!lin.classList.contains('bfx-linha'))lin.classList.add('bfx-linha');
    const ab=!!BFX_AB[b.dataset.fixa],n=parseInt(b.dataset.fixaN,10)||0;
    if(lin.classList.contains('bfx-ab')!==ab)lin.classList.toggle('bfx-ab',ab);
    if(!bt||bt.previousElementSibling!==bus){if(bt)bt.remove();bt=document.createElement('button');bt.type='button';bt.className='btn btn-ghost fin-filtros-bt bfx-bt no-print';bt.title='Mostrar ou recolher os filtros';
      bt.innerHTML=UX_SVG('<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>')+'<span>Filtros</span><span class="fin-filtros-n" hidden></span>'+ICO_SETA;
      bt.addEventListener('click',()=>bfxAlterna(b));bus.insertAdjacentElement('afterend',bt);}
    if(bt.getAttribute('aria-expanded')!==String(ab))bt.setAttribute('aria-expanded',String(ab));
    if(bt.classList.contains('tem')!==(n>0))bt.classList.toggle('tem',n>0);
    const q=bt.querySelector('.fin-filtros-n'),tx=n?String(n):'';if(q.textContent!==tx)q.textContent=tx;if(q.hidden!==!n)q.hidden=!n;
    const rot=n?`Filtros: ${n} ligado${n>1?'s':''}`:'Filtros';if(bt.getAttribute('aria-label')!==rot)bt.setAttribute('aria-label',rot);
    /* o botão fica fora do fluxo, à direita da busca: a busca cede a largura dele e ele acompanha a linha dela */
    const w=bt.offsetWidth+'px';if(lin.style.getPropertyValue('--bfx-w')!==w)lin.style.setProperty('--bfx-w',w);
    const tp=Math.round(bus.getBoundingClientRect().top-lin.getBoundingClientRect().top-lin.clientTop)+'px';if(bt.style.top!==tp)bt.style.top=tp;
    const h=bus.offsetHeight+'px';if(bt.style.height!==h){bt.style.height=h;bt.style.minHeight=h;}});}
/* a tela mudou um filtro sem redesenhar a barra: atualiza a contagem do botão "Filtros" */
function bfxN(chave,n){const b=document.querySelector('#view [data-fixa="'+chave+'"]');if(!b)return;b.setAttribute('data-fixa-n',String(n||0));thfAgendar();}
function bfxAlterna(b){const k=b.dataset.fixa;BFX_AB[k]=!BFX_AB[k];thfAjusta();}
/* a barra marcada só prende se sobrar tela para a lista abaixo dela (abaixo das abas e indicadores presos + a parte à vista da barra):
   no celular, pelo menos 40% da altura; no computador, pelo menos 30% da altura e nunca menos de 200 px. Fora disso ela fica como
   sempre foi, no começo da lista, rolando junto: é o caso do painel de filtros do Financeiro aberto no celular (passa de 400 px) e da
   janela baixa com os indicadores presos. A altura da tela é a maior já vista nesta largura, para o teclado aberto (que encolhe a
   janela no Android) não soltar a barra no meio da digitação. */
let _bfxTela=[0,0];
function bfxLinha(b,rol){return (rol?rol.getBoundingClientRect().top:0)+abasAltPara(b,rol);}
function bfxCabe(b,rol){if(_bfxTela[0]!==innerWidth)_bfxTela=[innerWidth,0];_bfxTela[1]=Math.max(_bfxTela[1],innerHeight);
  if(rol===undefined)rol=thfRolDe(b);const H=_bfxTela[1],sobra=H-(bfxLinha(b,rol)+b.offsetHeight-thfCorte(b));
  return sobra>=(innerWidth<=640?H*0.4:Math.max(200,H*0.3));}
function bfxCelular(){const presas=new Set(),v=document.getElementById('view');
  document.querySelectorAll('#view [data-fixa]').forEach(b=>{if(!bfxVis(b))return;
    if(bfxCabe(b)){bfxPrende(b,presas);return;}
    /* estava presa e deixou de caber (abriram os filtros no meio da lista): solta e leva a tela até onde a barra está, o começo da lista */
    if(!b.classList.contains('thf-barra'))return;
    const rol=thfRolDe(b),linha=bfxLinha(b,rol);thfSolta(b);
    const d=Math.round(b.getBoundingClientRect().top+thfCorte(b)-linha);if(d<-1){const q=rol||document.scrollingElement||document.documentElement;q.scrollTop+=d;}});
  document.querySelectorAll('.thf-barra').forEach(b=>{if(!presas.has(b))thfSolta(b);});
  /* --bfx-alt: altura à vista da barra presa que vale para a tela toda (filha direta do #view). Quem já prende por CSS logo abaixo
     das abas (o cabeçalho de cada fornecedor da Lista de Compras) soma essa altura para parar embaixo da faixa, não por cima dela */
  let alt=0;presas.forEach(b=>{if(b.parentElement===v)alt+=b.offsetHeight-thfCorte(b);});bfxAlt(v,alt);}
function bfxAlt(v,alt){if(!v)return;const a=alt?alt+'px':'';if(v.style.getPropertyValue('--bfx-alt')!==a){if(a)v.style.setProperty('--bfx-alt',a);else v.style.removeProperty('--bfx-alt');}}
function thfAjusta(){_thfRaf=0;try{abasFixasAjusta();}catch(e){}try{bfxMonta();}catch(e){}
  if(innerWidth<=640){try{bfxCelular();}catch(e){}return;}
  bfxAlt(document.getElementById('view'),0);
  const presas=new Set();
  thfTabelas().forEach(t=>{let el=t.parentElement,rol=null,larga=false,inv=null;const tab=t.tagName==='TABLE'&&!!t.tHead,flut=tab&&thfFlutPode(t);
    while(el&&el!==document.body&&el!==document.documentElement){
      const ov=thfOv(el),[ox,oy]=ov;
      if(ox==='visible'&&oy==='visible'){el=el.parentElement;continue;}
      if(thfEhRolador(el,ov)){rol=el;break;}
      if(/(auto|scroll)/.test(ox)){                                     /* invólucro que rola de lado */
        if(!larga&&t.offsetWidth>el.clientWidth+1){if(!tab)return;larga=true;inv=el;el.classList.remove('thf-solto');}   /* larga sem <thead> (ou grade): fica como está */
        else if(!larga)el.classList.add('thf-solto');
      }else if((!larga||flut)&&!el.classList.contains('thf-corta')){el.classList.add('thf-corta');if(getComputedStyle(el).display==='block')el.classList.add('thf-bfc');}
      el=el.parentElement;}
    const alvo=rol||document.documentElement;if(!alvo.classList.contains('thf-rola'))alvo.classList.add('thf-rola');
    /* o sticky para na borda de dentro do padding de quem rola (o #view tem 28 px): sobe o cabeçalho até a borda */
    const cs=rol&&getComputedStyle(rol),topo=rol?-(parseFloat(cs.paddingTop)||0):0;
    /* barra de filtros: de cima para baixo, cada uma no topo + a altura das de cima; o thead abaixo de todas */
    let alt=abasAltPara(t,rol);thfBarras(t,rol||document.body).reverse().forEach(b=>{alt=thfPrende(b,topo,alt,presas);});
    t._thfBarra=alt;
    if(t.style.getPropertyValue('--thf-top')!==(topo+alt)+'px')t.style.setProperty('--thf-top',(topo+alt)+'px');
    t._thfRol=rol;
    if(t.tagName!=='TABLE'){if(!t.classList.contains('thf-cab'))t.classList.add('thf-cab');const f=thfFundo(t.parentElement);if(t.style.getPropertyValue('--thf-fundo')!==f)t.style.setProperty('--thf-fundo',f);return;}
    if(larga!==t.classList.contains('thf-larga')){t.classList.toggle('thf-larga',larga);t.classList.toggle('thf-anim',larga&&THF_ANIM);if(!larga)t.tHead.style.transform='';}
    thfFlut(t,larga&&flut?inv:null,topo+alt);
  });
  document.querySelectorAll('.thf-flut').forEach(f=>{const t=f._thfT;if(!t||!t.isConnected||t._thfFlut!==f||!t.classList.contains('thf-larga')){f.remove();if(t&&t._thfFlut===f){t._thfFlut=null;t.classList.remove('thf-flutua');}}});
  /* barra marcada sem tabela depois dela (grade de cartões, lista em blocos): prende do mesmo jeito */
  document.querySelectorAll('#view [data-fixa]').forEach(b=>{if(!presas.has(b)&&bfxVis(b)&&bfxCabe(b))bfxPrende(b,presas);});
  document.querySelectorAll('.thf-barra').forEach(b=>{if(!presas.has(b))thfSolta(b);});
  thfSombra();}
/* faixa da tabela larga na rolagem de quem rola: de quando o topo dela chega no topo da área visível até o fim dela */
function thfFaixa(t){const rol=t._thfRol,rt=rol?rol.getBoundingClientRect().top:0,st=rol?rol.scrollTop:(document.scrollingElement||document.documentElement).scrollTop;
  const a=Math.round(t.getBoundingClientRect().top-rt+st-(t._thfBarra||0)),d=Math.max(0,Math.round(t.offsetHeight-t.tHead.offsetHeight));return {a,d,st};}
function thfSombra(){_thfSomRaf=0;if(innerWidth<=640){document.querySelectorAll('table.thf-preso').forEach(t=>t.classList.remove('thf-preso'));return;}
  thfTabelas().forEach(t=>{
    if(t.tagName!=='TABLE'){const n=t.nextElementSibling,preso=!!n&&n.getBoundingClientRect().top<t.getBoundingClientRect().bottom-1;if(preso!==t.classList.contains('thf-preso'))t.classList.toggle('thf-preso',preso);return;}
    if(t._thfFlut){const j=t._thfFlut.firstChild,preso=!!j&&j.getBoundingClientRect().top-t.tHead.getBoundingClientRect().top>1;if(preso!==t.classList.contains('thf-preso')){t.classList.toggle('thf-preso',preso);t._thfFlut.classList.toggle('thf-flut-preso',preso);}return;}
    if(t.classList.contains('thf-larga')){const {a,d,st}=thfFaixa(t);
      if(THF_ANIM){const v=[a+'px',(a+Math.max(d,1))+'px',d+'px'];['--thf-a','--thf-b','--thf-d'].forEach((k,i)=>{if(t.style.getPropertyValue(k)!==v[i])t.style.setProperty(k,v[i]);});}
      else{const y=Math.min(d,Math.max(0,st-a));t.tHead.style.transform=y?`translateY(${y}px)`:'';}}
    const preso=thfCab(t).getBoundingClientRect().top-t.getBoundingClientRect().top>1;if(preso!==t.classList.contains('thf-preso'))t.classList.toggle('thf-preso',preso);});}
function thfAgendar(){if(!_thfRaf)_thfRaf=requestAnimationFrame(thfAjusta);}
document.addEventListener('scroll',()=>{if(!_thfSomRaf)_thfSomRaf=requestAnimationFrame(thfSombra);},true);
window.addEventListener('resize',thfAgendar);
(function(){const ini=()=>{try{new MutationObserver(thfAgendar).observe(document.body,{childList:true,subtree:true});thfAgendar();
  if(window.ResizeObserver){const ro=new ResizeObserver(thfAgendar);const v=document.getElementById('view');if(v)ro.observe(v);}}catch(e){}};if(document.body)ini();else document.addEventListener('DOMContentLoaded',ini);})();
/* o: {titulo, texto (HTML já escapado), sim, nao, perigo, aviso, semFundo} · ok roda só se a pessoa confirmar; naoCb (opcional) só no botão "nao".
   Clique no fundo fecha (como Cancelar), menos nos primeiros 400 ms (é o 2º clique de um clique duplo no botão que abriu).
   semFundo: o fundo não fecha, e os botões também ignoram os primeiros 400 ms (no celular a folha de baixo põe o confirmar onde estava o botão que abriu). */
function uxConfirma(o,ok,naoCb){const a=document.getElementById('uxConfirm');if(a)a.remove();const d=document.createElement('div');d.id='uxConfirm';d.className='ux-conf';
  d.innerHTML=`<div class="ux-conf-box" role="alertdialog" aria-modal="true"><div class="ux-conf-t">${o.aviso?`<span class="ux-conf-ico">${icoWarn}</span>`:''}${o.titulo||'Confirmar'}</div>${o.texto?`<div class="ux-conf-x">${o.texto}</div>`:''}<div class="ux-conf-b"><button class="btn btn-ghost" data-a="0">${o.nao||'Cancelar'}</button>${o.soFechar?'':`<button class="btn ${o.perigo?'ux-perigo':'btn-primary'}" data-a="1">${o.sim||'Confirmar'}</button>`}</div></div>`;
  const t0=Date.now();
  d.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(e.target!==d&&!b)return;if(!b&&o.semFundo)return;if(Date.now()-t0<400&&(!b||o.semFundo))return;d.remove();if(b&&b.dataset.a==='1'){try{ok&&ok();}catch(err){console.error(err);}}else if(b&&naoCb){try{naoCb();}catch(err){console.error(err);}}});
  document.body.appendChild(d);const f=d.querySelector('[data-a="0"]');if(f)f.focus();}
/* Esc fecha o que está por cima: mesma regra do voltar do navegador (fecharTopo). */
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;
  if(document.getElementById('catpick'))return;   // o seletor de categoria trata o próprio Esc
  if(document.getElementById('estSug')){estSugFechar();return;}   // lista de produtos aberta: o Esc só fecha a lista
  if(!document.getElementById('uxConfirm')&&!document.querySelector('#modalRoot .modal')&&avisoFecharTopo())return;   // nada por cima: o Esc ignora o aviso mais recente
  fecharTopo();});
/* ação principal do Financeiro sempre na barra do topo, no mesmo lugar das outras telas */
function uxFinTop(){const el=document.getElementById('topActions');if(!el)return;let h='';
  if(finTab==='lanc'&&podeFinNota())h=`<button class="btn btn-primary" onclick="lancarModal()">${icoPlus} Lançar</button>`;
  // sem "Financeiro: lançar notas e despesas", mas com "Lançamento de nota": o mesmo botão que o Estoque já mostra (pedido de cliente, 21/12/2026)
  else if(finTab==='lanc'&&pode('nota'))h=`<button class="btn btn-primary" data-lancar-nota onclick="lancarModal()">📄 Lançar nota</button>`;
  else if(finTab==='pagar')h=`<button class="btn btn-primary" onclick="finAddConta('contasPagar')">${icoPlus} Nova conta</button>`;
  else if(finTab==='receber')h=`<button class="btn btn-primary" onclick="finAddConta('contasReceber')">${icoPlus} Nova conta a receber</button>`;
  else if(finTab==='permuta')h=`<button class="btn btn-primary" onclick="permutaLancar('',false)">${icoPlus} Compra em permuta</button>`;
  // sem atalho "Folha de pagamento" no topo (03/12/2026): era redundante, a Folha já está no menu (dentro do Financeiro e em RH)
  el.innerHTML=h;}

