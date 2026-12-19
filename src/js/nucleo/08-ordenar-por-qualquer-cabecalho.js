/* ---- ordenar por qualquer cabeçalho (#105) ----
   Toda <table> de tela com linha de títulos (<thead>) ordena ao clicar no título da coluna: 1º clique crescente (↑), 2º decrescente (↓),
   3º volta à ordem da tela. A seta aparece só na coluna ativa. Posição do estoque e Produtos seguem com a ordenação própria (thS/SORT).

   Como funciona: nada é redesenhado. As linhas que a tela já desenhou são reordenadas no próprio lugar, então busca, filtros, campos
   e rolagem ficam como estavam. Quando a tela redesenha a tabela, a ordem escolhida é reaplicada antes de aparecer.

   Valor de cada célula: data-ord-v, senão o valor do campo (se a célula tem um), senão o texto (sem botões). A coluna é de datas, de
   números (moeda, %, quantidade, hora) ou de texto conforme os valores. Vazio ("—") fica sempre no fim, nos dois sentidos. Empate mantém a
   ordem da tela.

   Linhas que não se movem (separam grupos; o que está entre elas ordena dentro do grupo): linha com colspan ou com menos células que
   o cabeçalho, linha "Total…/Subtotal…", linha com classe de total/grupo e linha marcada com data-ord-fixo. Linha data-ord-filho anda
   junto com a de cima (detalhe aberto abaixo da linha).

   Fora: data-ord="nao" (demonstrativo em cascata, lista paginada), folha de impressão, documento (POP e cargo), cabeçalho de dois
   andares (rowspan) e tabela com a ordenação própria (.th-sort, ou título com aria-sort posto pela tela). Tabela com campo digitável nas linhas só ordena se marcada com data-ord="sim" (cada uma foi conferida: a tela
   lê os campos pelo id do item, nunca pela posição da linha). Nela, enquanto alguém digita, as linhas ficam paradas; ao sair da
   tabela, reordena (mesma regra do #99).

   A escolha vale enquanto a aba do navegador estiver aberta, por tela + títulos (tabelas iguais na mesma tela, como os fornecedores
   da Lista de Compras, ordenam juntas). No celular, tabela que vira cartões (table.tc) ganha a linha "Ordenar por". */
const ORD={};
let ORD_EDIT=null,_ordRaf=0,_ordSeq=0;
const ORD_RAIZ='#view,.modal,#adminScreen,#consScreen,#formAdminScreen';
const ORD_COLL=new Intl.Collator('pt-BR',{sensitivity:'base',numeric:true});
const ORD_MES={jan:1,janeiro:1,fev:2,fevereiro:2,mar:3,'março':3,abr:4,abril:4,mai:5,maio:5,jun:6,junho:6,jul:7,julho:7,ago:8,agosto:8,set:9,setembro:9,out:10,outubro:10,nov:11,novembro:11,dez:12,dezembro:12};
const ORD_FIXO_TXT=/^(\(=\)|(sub)?tota(l|is)\b|saldo (inicial|final|anterior)\b|m[ée]dia\b)/i;
const ORD_FIXO_CLS=/(^|\s)(total|tot|subtotal|grp|grupo|sec|cat|dre-cat|bf-cat|lanc-filtro)(\s|$)/;
const ORD_CAMPO='input:not([type=checkbox]):not([type=hidden]):not([type=radio]):not([type=button]):not([type=file]),select,textarea';

/* para data-ord-v de um instante (ms ou ISO): nunca estoura com valor inválido */
function ordIso(t){if(!t)return '';const d=new Date(t);return isNaN(d)?'':d.toISOString();}
function ordTexto(n){let s='';
  for(const c of n.childNodes){
    if(c.nodeType===3)s+=c.nodeValue;
    else if(c.nodeType===1){const tg=c.tagName.toUpperCase();
      if(tg==='BUTTON'||tg==='SELECT'||tg==='INPUT'||tg==='TEXTAREA'||tg==='SCRIPT'||tg==='STYLE'||tg==='SVG')continue;
      if(c.classList&&(c.classList.contains('print-only')||c.classList.contains('ord-seta')))continue;
      s+=' '+ordTexto(c);}}
  return s;}
function ordLimpo(n){return ordTexto(n).replace(/\s+/g,' ').trim();}
function ordVazio(t){return !t||t==='—'||t==='-'||t==='–';}
function ordValor(td){if(!td)return '';
  if(td.hasAttribute('data-ord-v'))return td.getAttribute('data-ord-v').trim();
  const c=td.querySelector(ORD_CAMPO);
  if(c){let v;
    if(c.tagName==='SELECT'){const o=c.selectedOptions&&c.selectedOptions[0];v=o&&o.value!==''?o.textContent:'';}
    else v=c.value;
    v=(v||'').trim();
    if(/^-?\d+(\.\d+)?$/.test(v))v=v.replace('.',',');   /* campo type=number usa ponto: 0.187 vira 0,187 */
    return ordVazio(v)?'':v;}
  const t=ordLimpo(td);return ordVazio(t)?'':t;}
/* data sem ano (05/11): o ano que deixa a data mais perto de hoje, para a virada do ano não embaralhar a lista */
function ordAnoPerto(d,mo){const h=new Date(),a=h.getFullYear();let melhor=a,dist=Infinity;
  for(const x of [a-1,a,a+1]){const df=Math.abs(new Date(x,mo-1,d)-h);if(df<dist){dist=df;melhor=x;}}
  return melhor;}
function ordData(s){
  let m=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if(m)return +m[1]*1e4+ +m[2]*100+ +m[3]+(m[4]?(+m[4]*60+ +m[5])/1e4:0);
  m=s.match(/^(\d{1,2})\/(\d{4})(?!\d)/);                                         /* 11/2026 (mês/ano) */
  if(m&&+m[1]>=1&&+m[1]<=12)return +m[2]*1e4+ +m[1]*100;
  m=s.match(/^(?:(?:dom|seg|ter|qua|qui|sex|s[áa]b)[a-zçá-]*\.?,?\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?(?!\d)(?:\D{1,6}(\d{1,2})[:h](\d{2}))?/i);
  if(m){const d=+m[1],mo=+m[2];
    if(d<1||d>31||mo<1||mo>12)return null;
    if(!m[3]&&!(m[1].length===2&&m[2].length===2))return null;                   /* "1/3" é parcela, não data */
    let a=m[3]?+m[3]:ordAnoPerto(d,mo);if(a<100)a+=2000;
    return a*1e4+mo*100+d+(m[4]?(+m[4]*60+ +m[5])/1e4:0);}
  m=s.match(/^([a-zçãé]+)\.?(?:(?:\s+de\s+|[\s/]+)(\d{2}|\d{4}))?(?=$|[\s·(])/i);   /* nov/26, Novembro, Novembro de 2026 */
  if(m&&ORD_MES[m[1].toLowerCase()]){let a=m[2]?+m[2]:0;if(a&&a<100)a+=2000;return a*1e4+ORD_MES[m[1].toLowerCase()]*100;}
  return null;}
function ordNum(s){s=s.replace(/\u2212/g,'-').replace(/\u00a0/g,' ');
  const h=s.match(/^(\d{1,2})[:h](\d{2})(?::\d{2})?(?=$|\s)/);if(h&&+h[2]<60)return +h[1]*60+ +h[2];   /* hora (16:06, 08h30): em minutos */
  const m=s.match(/^[~≈]?\s*(\()?\s*([+-])?\s*(?:R\$\s*)?([+-])?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?/);   /* ~R$ 10,00 (estimado) também é número */
  if(!m)return null;
  let v=parseFloat(m[4].replace(/\./g,'')+(m[5]?'.'+m[5]:''));
  if(m[2]==='-'||m[3]==='-'||(m[1]&&/\)/.test(s)))v=-v;
  return v;}
function ordTipo(vals){let ne=0,d=0,n=0;
  for(const v of vals){if(v==='')continue;ne++;if(ordData(v)!=null)d++;else if(ordNum(v)!=null)n++;}
  if(!ne)return 't';if(d/ne>=.6)return 'd';if((n+d)/ne>=.6)return 'n';return 't';}
/* a linha de títulos: a última do <thead> que só tem <th> e tem texto (linha de filtros não é). Cabeçalho de dois andares, não. */
function ordCabecalho(t){
  if(!t.tHead)return null;
  const trs=[...t.tHead.rows];
  if(trs.some(r=>[...r.cells].some(c=>c.rowSpan>1)))return null;
  for(let i=trs.length-1;i>=0;i--){const r=trs[i];
    if(!r.cells.length||ORD_FIXO_CLS.test(r.className||''))continue;
    if([...r.cells].some(c=>c.tagName!=='TH'))continue;
    if(![...r.cells].some(c=>!c.querySelector('input,select,textarea,.msel,button')&&ordLimpo(c)))continue;
    return r;}
  return null;}
function ordLinhas(t){const out=[];for(const tb of t.tBodies)out.push([...tb.rows]);return out;}
function ordEhSep(tr,nCol){
  if(tr.hasAttribute('data-ord-fixo'))return true;
  if(tr.hasAttribute('data-ord-filho'))return false;
  let n=0;for(const c of tr.cells){if(c.colSpan>1)return true;n++;}
  if(n!==nCol)return true;
  if(ORD_FIXO_CLS.test(tr.className||''))return true;
  return ORD_FIXO_TXT.test(ordLimpo(tr.cells[0]||tr));}
function ordElegivel(t){
  if(t.dataset.ord==='nao'||t.closest('[data-ord="nao"],#printArea,#chkPrintArea,[contenteditable],.print-only,.thf-flut'))return false;
  if(!t.closest(ORD_RAIZ))return false;
  if(/(^|\s)jd-/.test(t.className||'')||t.querySelector('.th-sort'))return false;
  if(t.tHead&&[...t.tHead.querySelectorAll('[aria-sort]')].some(th=>!th.classList.contains('ord-th')))return false;   /* a tela já ordena por conta própria */
  if(t.dataset.ord!=='sim'){for(const tb of t.tBodies)if(tb.querySelector('input:not([type=hidden]),select,textarea,[contenteditable]'))return false;}
  return true;}
function ordRaizDe(t){const r=t.closest(ORD_RAIZ);return r?(r.id||'modal'):'';}
function ordChave(t,hdr){return (location.hash||'').split('?')[0]+'|'+ordRaizDe(t)+'|'+[...hdr.cells].map(c=>ordLimpo(c)).join('¦');}
function ordId(tr,vistos){
  const b=tr.getAttribute('data-id')||tr.getAttribute('data-n')||tr.getAttribute('data-ins')||ordLimpo(tr.cells[0]||tr);
  const n=(vistos[b]||0)+1;vistos[b]=n;return b+'#'+n;}
function ordOrdinal(t){let i=0;for(const x of ordTodas()){if(x===t)return i;if(x._ordK===t._ordK)i++;}return i;}
function ordCelIdx(tr,c){let ci=0;const cs=tr.cells;for(let i=0;i<cs.length;i++){if(ci===c)return i;ci+=cs[i].colSpan;}return -1;}
function ordCel(tr,c){const i=ordCelIdx(tr,c);return i<0?null:tr.cells[i];}
/* "versão" do desenho da tabela: muda quando a tela troca os títulos ou a quantidade de linhas (não com a ordem delas) */
function ordVersao(t,hdr){let n=0;for(const tb of t.tBodies)n+=tb.rows.length;
  if(!hdr._ordV)hdr._ordV=++_ordSeq;
  return hdr._ordV+':'+t.tBodies.length+':'+n;}   /* linha trocada no lugar (mesma contagem) é pega pela falta de _ordI, em ordPreparar */
function ordDesmarca(t,manter){if(!manter)t.classList.remove('ord-on');(t._ordCols||[]).forEach(o=>{const th=o.th;if(!th.isConnected||(manter&&manter.has(th)))return;th.classList.remove('ord-th');th.removeAttribute('data-ordc');th.removeAttribute('aria-sort');
  if(th._ordTab){th.removeAttribute('tabindex');th._ordTab=0;}if(th._ordTit){th.removeAttribute('title');th._ordTit=0;}const sp=th.querySelector('.ord-seta');if(sp)sp.remove();});
  t._ordK=null;t._ordCols=null;}
/* prepara a tabela para o desenho atual: títulos clicáveis, colunas, chave e a ordem da tela de cada linha. false se não ordena. */
function ordPreparar(t){
  const hdr=t._ordHdr&&t._ordHdr.isConnected&&t._ordHdr.closest('table')===t?t._ordHdr:ordCabecalho(t);
  if(!hdr){if(t._ordK)ordDesmarca(t);t._ordHdr=null;t._ordVer=null;return false;}
  const ver=ordVersao(t,hdr);
  if(t._ordVer===ver){
    if(!t._ordK)return false;
    let igual=t._ordCols.every(o=>o.th.isConnected);
    if(igual)for(const tb of t.tBodies){for(const tr of tb.rows)if(tr._ordI==null){igual=false;break;}if(!igual)break;}
    if(igual)return true;}
  t._ordVer=ver;t._ordHdr=hdr;
  if(!ordElegivel(t)){if(t._ordK)ordDesmarca(t);return false;}
  const nCol=[...hdr.cells].reduce((s,c)=>s+c.colSpan,0);
  const grupos=ordLinhas(t),linhas=grupos.flat(),dados=linhas.filter(tr=>!ordEhSep(tr,nCol)&&!tr.hasAttribute('data-ord-filho'));
  if(!dados.length){if(t._ordK)ordDesmarca(t);return false;}
  const cols=[];let ci=0;
  for(const th of hdr.cells){const span=th.colSpan,rot=ordLimpo(th);
    if(span===1&&rot&&!th.hasAttribute('onclick')&&!th.querySelector('input,select,textarea,button,.msel,[onclick],a[href]')){
      const c=ci;if(dados.some(tr=>ordValor(ordCel(tr,c))!==''))cols.push({c,th,rot});}
    ci+=span;}
  if(t._ordK)ordDesmarca(t,new Set(cols.map(o=>o.th)));
  if(!cols.length)return false;
  const k=ordChave(t,hdr);t._ordK=k;t._ordN=nCol;t._ordCols=cols;
  cols.forEach(o=>{const th=o.th;th.classList.add('ord-th');th.dataset.ordc=o.c;th.setAttribute('aria-sort','none');
    if(!th.hasAttribute('tabindex')){th.tabIndex=0;th._ordTab=1;}if(!th.title){th.title='Ordenar por '+o.rot;th._ordTit=1;}});
  /* a ordem da tela de cada linha. Sem ordenação ativa, é a ordem em que estão agora. Com ordenação ativa, a linha que a tela
     trocou no lugar herda a posição da que saiu (pelo id); linha nova de verdade vai para o fim. */
  const s=ORD[k],ant=t._ordIds||new Map(),algumaVelha=linhas.some(tr=>tr._ordI!=null);
  if(!s||!algumaVelha){linhas.forEach((tr,i)=>{tr._ordI=i;});}
  else{const vistos={};let mx=-1;linhas.forEach(tr=>{if(tr._ordI!=null&&tr._ordI>mx)mx=tr._ordI;});
    linhas.forEach(tr=>{const id=ordId(tr,vistos);if(tr._ordI==null)tr._ordI=ant.has(id)?ant.get(id):++mx;});}
  const ids=new Map(),vistos2={};linhas.forEach(tr=>ids.set(ordId(tr,vistos2),tr._ordI));t._ordIds=ids;
  /* tipo de cada coluna, pela tabela inteira (o mesmo critério em todos os grupos) */
  cols.forEach(o=>{o.tipo=ordTipo(dados.map(tr=>ordValor(ordCel(tr,o.c))));});
  t._ordSig=null;
  return true;}
/* aplica a ordem ativa (ou a congelada pela edição) na tabela; só mexe nas linhas se a ordem mudou */
function ordAplicar(t,forcar){
  const k=t._ordK,s=ORD[k],grupos=ordLinhas(t);
  const sig=(s?s.c+':'+s.d:'-')+'|'+t._ordVer;
  if(!forcar&&t._ordSig===sig)return;
  if(!s&&t._ordSig==null&&!forcar){t._ordSig=sig;return;}          /* nunca foi ordenada: a ordem da tela já está no lugar */
  t._ordSig=sig;
  const congelada=ORD_EDIT&&ORD_EDIT.k===k&&!forcar?ORD_EDIT.pos:null;
  const col=s&&(t._ordCols||[]).find(o=>o.c===s.c),tp=col?col.tipo:'t';
  const foco=document.activeElement&&t.contains(document.activeElement)?document.activeElement:null;
  const vistos={},pre=congelada?ordOrdinal(t)+'|':'';let mexeu=false;
  grupos.forEach((rs,gi)=>{const tb=t.tBodies[gi];let seg=[];const segs=[];
    const fecha=fim=>{if(seg.length)segs.push({rows:seg,fim});seg=[];};
    for(const tr of rs){
      if(tr.hasAttribute('data-ord-filho')){if(seg.length)seg[seg.length-1].filhos.push(tr);continue;}
      if(ordEhSep(tr,t._ordN))fecha(tr);else seg.push({tr,filhos:[]});}
    fecha(null);
    segs.forEach(sg=>{let alvo;
      if(congelada){alvo=sg.rows.map(u=>{const id=pre+ordId(u.tr,vistos);return {u,p:congelada.has(id)?congelada.get(id):1e9+u.tr._ordI};}).sort((a,b)=>a.p-b.p).map(x=>x.u);}
      else if(!s||!col){alvo=sg.rows.slice().sort((a,b)=>a.tr._ordI-b.tr._ordI);}
      else{const it=sg.rows.map(u=>{const v=ordValor(ordCel(u.tr,s.c));let x=v;
          if(tp==='d'){x=ordData(v);if(x==null)x=ordNum(v);}else if(tp==='n'){x=ordNum(v);if(x==null)x=ordData(v);}
          return {u,e:v===''||x==null,x};});
        it.sort((a,b)=>{if(a.e!==b.e)return a.e?1:-1;
          if(!a.e){const r=tp==='t'?ORD_COLL.compare(a.x,b.x):(a.x-b.x);if(r)return r*s.d;}
          return a.u.tr._ordI-b.u.tr._ordI;});
        alvo=it.map(o=>o.u);}
      const atual=sg.rows.map(u=>u.tr),nova=alvo.map(u=>u.tr);
      if(atual.every((r,i)=>r===nova[i]))return;
      mexeu=true;const ref=sg.fim||null;
      alvo.forEach(u=>{tb.insertBefore(u.tr,ref);u.filhos.forEach(f=>tb.insertBefore(f,ref));});});});
  if(mexeu&&foco&&foco.isConnected&&document.activeElement!==foco){try{foco.focus({preventScroll:true});}catch(e){}}}
function ordSetas(t){const s=ORD[t._ordK];
  (t._ordCols||[]).forEach(o=>{const on=!!s&&s.c===o.c;let sp=o.th.querySelector('.ord-seta');const txt=on?(s.d>0?' ↑':' ↓'):'';
    if(on){if(!sp){sp=document.createElement('span');sp.className='ord-seta';sp.setAttribute('aria-hidden','true');o.th.appendChild(sp);}if(sp.textContent!==txt)sp.textContent=txt;}
    else if(sp)sp.remove();
    const ar=on?(s.d>0?'ascending':'descending'):'none';if(o.th.getAttribute('aria-sort')!==ar)o.th.setAttribute('aria-sort',ar);});
  const on=!!s&&(t._ordCols||[]).some(o=>o.c===s.c);if(t.classList.contains('ord-on')!==on)t.classList.toggle('ord-on',on);}   /* .ord-on: a tela pode mostrar algo a mais quando a ordem não é a dela (a data em cada linha do Fluxo) */
/* celular: tabela que vira cartões (table.tc) não mostra os títulos; ganha a linha "Ordenar por" logo acima */
function ordMobHTML(t){const s=ORD[t._ordK];
  return `<label>Ordenar por</label><select class="input" aria-label="Ordenar por" onchange="ordMobSet(this)"><option value="">Ordem da tela</option>${t._ordCols.map(o=>`<option value="${o.c}"${s&&s.c===o.c?' selected':''}>${esc(o.rot)}</option>`).join('')}</select><button type="button" class="btn btn-ghost" onclick="ordMobInv(this)" aria-label="Inverter a ordem"${s?'':' disabled'}>${s&&s.d<0?'↓':'↑'}</button>`;}
function ordMob(t){if(!t.classList.contains('tc')||!ehMobile())return;
  const k=t._ordK,raiz=t.closest(ORD_RAIZ),anc=t.parentElement&&t.parentElement.classList.contains('scroll-x')?t.parentElement:t;
  let ja=[...raiz.querySelectorAll('.ord-mob')].find(d=>d._ordK===k);
  const cols=t._ordCols.map(o=>o.c+':'+o.rot).join('¦');
  if(ja&&ja._ordCols!==cols){ja.remove();ja=null;}
  if(ja){const s=ORD[k],sel=ja.querySelector('select'),b=ja.querySelector('button'),v=s?String(s.c):'',bt=s&&s.d<0?'↓':'↑';
    if(sel&&sel.value!==v)sel.value=v;if(b){if(b.textContent!==bt)b.textContent=bt;if(b.disabled!==!s)b.disabled=!s;}return;}
  const d=document.createElement('div');d.className='ord-mob no-print';d._ordK=k;d._ordCols=cols;d.innerHTML=ordMobHTML(t);anc.parentNode.insertBefore(d,anc);}
function ordMobSet(sel){const k=sel.parentNode._ordK;
  if(sel.value==='')delete ORD[k];else{const c=+sel.value;ORD[k]={c,d:ORD[k]&&ORD[k].c===c?ORD[k].d:1};}
  ordChaveAplicar(k);}
function ordMobInv(b){const k=b.parentNode._ordK;if(!ORD[k])return;ORD[k].d=-ORD[k].d;ordChaveAplicar(k);}
function ordTodas(){return [...document.querySelectorAll('table')].filter(t=>t.closest(ORD_RAIZ));}
function ordChaveAplicar(k){
  /* reordenar não pode puxar a rolagem para acompanhar uma linha: a tela fica onde está */
  const rols=[];ordTodas().forEach(t=>{if(t._ordK!==k)return;for(let a=t.parentElement;a;a=a.parentElement)if(a.scrollTop>0&&!rols.some(r=>r[0]===a))rols.push([a,a.scrollTop,a.style.overflowAnchor]);});
  const pg=document.scrollingElement||document.documentElement;if(pg&&!rols.some(r=>r[0]===pg))rols.push([pg,pg.scrollTop,pg.style.overflowAnchor]);
  rols.forEach(r=>{r[0].style.overflowAnchor='none';});
  ordTodas().forEach(t=>{if(t._ordK===k){try{ordAplicar(t,true);ordSetas(t);ordMob(t);}catch(e){}}});
  rols.forEach(r=>{if(r[0].scrollTop!==r[1])r[0].scrollTop=r[1];});
  requestAnimationFrame(()=>rols.forEach(r=>{if(r[0].scrollTop!==r[1])r[0].scrollTop=r[1];r[0].style.overflowAnchor=r[2];}));
  if(typeof uxAgendar==='function')uxAgendar();if(typeof thfAgendar==='function')thfAgendar();}
/* clique no título: crescente, decrescente, ordem da tela */
function ordClicar(th){const t=th.closest('table');if(!t||!t._ordK||th.dataset.ordc==null)return;
  const k=t._ordK,c=+th.dataset.ordc,s=ORD[k];
  if(!s||s.c!==c)ORD[k]={c,d:1};else if(s.d>0)ORD[k]={c,d:-1};else delete ORD[k];
  if(ORD_EDIT&&ORD_EDIT.k===k)ORD_EDIT=null;
  ordChaveAplicar(k);}
/* a pessoa ainda está nas linhas da tabela (num campo, ou num botão da linha, como ao passar com Tab): nada anda */
function ordEditando(k){const a=document.activeElement;if(!a||a===document.body||!a.closest)return false;const t=a.closest('table');return !!(t&&t._ordK===k&&!a.closest('thead'));}
function ordTabelas(){_ordRaf=0;
  const ts=[];ordTodas().forEach(t=>{try{if(ordPreparar(t))ts.push(t);}catch(e){}});
  /* a tela redesenhou a tabela e o campo em edição sumiu (o foco saiu): a pessoa saiu da tabela, então reordena */
  if(ORD_EDIT&&!ordEditando(ORD_EDIT.k)){const k=ORD_EDIT.k;ORD_EDIT=null;ts.forEach(t=>{if(t._ordK===k)t._ordSig='';});}
  ts.forEach(t=>{try{ordAplicar(t,false);ordSetas(t);ordMob(t);}catch(e){}});
  /* linha "Ordenar por" de uma tabela que saiu da tela */
  document.querySelectorAll('.ord-mob').forEach(d=>{if(!ts.some(t=>t._ordK===d._ordK&&t.classList.contains('tc')))d.remove();});}
function ordAgendar(){if(!_ordRaf)_ordRaf=requestAnimationFrame(ordTabelas);}
(function(){const ini=()=>{try{new MutationObserver(ordAgendar).observe(document.body,{childList:true,subtree:true});ordAgendar();}catch(e){}};
  if(document.body)ini();else document.addEventListener('DOMContentLoaded',ini);
  window.addEventListener('resize',ordAgendar);})();
document.addEventListener('click',e=>{const th=e.target&&e.target.closest&&e.target.closest('.ord-th');if(!th)return;
  const x=e.target.closest('button,a,input,select,textarea,label,.msel,[onclick]');if(x&&x!==th&&th.contains(x))return;
  ordClicar(th);});
document.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const th=e.target&&e.target.closest&&e.target.closest('.ord-th');if(th&&e.target===th){e.preventDefault();ordClicar(th);}});
/* edição dentro de uma tabela ordenada: as linhas ficam paradas até a pessoa sair da tabela */
document.addEventListener('focusin',e=>{const el=e.target;if(!el||!el.matches||!el.matches('input,select,textarea'))return;
  const t=el.closest('table');if(!t||!t._ordK||!ORD[t._ordK]||el.closest('thead'))return;
  if(ORD_EDIT&&ORD_EDIT.k===t._ordK)return;
  const pos=new Map();let i=0,n=0;
  ordTodas().forEach(x=>{if(x._ordK!==t._ordK)return;const vistos={},pre=(n++)+'|';ordLinhas(x).flat().forEach(tr=>{if(!tr.hasAttribute('data-ord-filho')&&!ordEhSep(tr,x._ordN))pos.set(pre+ordId(tr,vistos),i++);});});
  ORD_EDIT={k:t._ordK,pos};});
document.addEventListener('focusout',()=>{if(!ORD_EDIT)return;clearTimeout(window._ordEdT);
  window._ordEdT=setTimeout(()=>{if(!ORD_EDIT||ordEditando(ORD_EDIT.k))return;const k=ORD_EDIT.k;ORD_EDIT=null;ordChaveAplicar(k);},120);});
