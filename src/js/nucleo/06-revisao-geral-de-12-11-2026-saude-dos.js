/* ===== Revisão geral de 12/11/2026: saúde dos dados, trava de data, versão nova e registro de erros =====
   saudeDados() conta o que deixa os números do cliente menos confiáveis; vai junto no resumo (organizacoes.kpis.saude)
   a cada salvamento, e o painel do administrador mostra por cliente sem baixar o JSON inteiro. */
function dataValida(iso){if(!/^\d{4}-\d\d-\d\d$/.test(String(iso||'')))return false;const d=new Date(iso+'T12:00:00');return !isNaN(d)&&d.toISOString().slice(0,10)===iso;}
function dataForaDoComum(iso,futuroDias,passadoDias){if(!iso)return false;if(!dataValida(iso))return true;const h=hojeISO();return iso<diasSoma(h,-(passadoDias||400))||iso>diasSoma(h,futuroDias||60);}
/* Ano errado = erro de digitação que já entrou no banco: ano além do ano que vem, ou antes do piso.
   O piso é FIXO e não anda com o calendário. Com a régua antiga ("antes do ano passado"), em toda virada de ano o histórico
   legítimo de dois anos atrás passava a ser acusado, e o botão Corrigir oferecia trocar o ano dele. Data digitada longe de hoje
   continua barrada na entrada, por lmDatasConferir (dataForaDoComum). */
const ANO_PISO=2025;
function anoErrado(iso){const ano=+hojeISO().slice(0,4),y=+String(iso||'').slice(0,4);return !y||y<ANO_PISO||y>ano+1;}
function saudeDados(){const h=hojeISO();const L=DB.lancamentos||[],I=DB.insumos||{},F=DB.fichas||{};const s={ano:0,anoV:0,semPreco:0,custoMaior:0,unPeso:0,ingApagado:0,estNeg:0,venc:0,vencV:0};
  const lim=diasSoma(h,-30);
  L.forEach(l=>{if(!l)return;if(anoErrado(l.data)){s.ano++;s.anoV+=+l.valor||0;}
    if(grupoTipo(l.grupo)!=='receita'&&Array.isArray(l.liquidacoes))l.liquidacoes.forEach(q=>{if(q&&!q.pago&&q.data&&q.data<lim&&!anoErrado(q.data)){s.venc++;s.vencV+=liqCobr(q);}});});
  const usados=new Set();Object.values(F).concat(Object.values(I).filter(p=>p&&p.tipo==='preparado')).forEach(r=>(r&&r.comps||[]).forEach(c=>{if(!c||!c[0])return;usados.add(c[0]);const ins=I[c[0]];if(!ins){s.ingApagado++;return;}if(ins.tipo!=='preparado'&&ins.uni==='un'&&+c[1]>=30)s.unPeso++;}));
  Object.values(I).forEach(i=>{if(!i)return;if(i.tipo!=='preparado'&&!(+i.preco>0)&&usados.has(i.id))s.semPreco++;if(+i.estoqueAtual<0)s.estNeg++;});
  Object.values(F).forEach(f=>{if(!f||!(+f.precoVenda>0))return;const c=custoFicha(f)/(+f.porcoes||1)+(+f.custoEmbalagem||0);if(c>+f.precoVenda)s.custoMaior++;});
  s.anoV=+s.anoV.toFixed(2);s.vencV=+s.vencV.toFixed(2);s.total=s.ano+s.semPreco+s.custoMaior+s.unPeso+s.ingApagado+s.estNeg+s.venc;return s;}
function saudeLinhas(s){if(!s)return [];const L=[];const p=(n,um,varios)=>n+' '+(n===1?um:varios);
  if(s.ano)L.push(p(s.ano,'lançamento com o ano errado','lançamentos com o ano errado')+' ('+fmtBRL(s.anoV)+'): estão fora do DRE do ano. Corrige em Financeiro › Lançamentos Realizados.');
  if(s.semPreco)L.push(p(s.semPreco,'produto sem preço usado em receita','produtos sem preço usados em receita')+': a ficha fica com custo menor que o real.');
  if(s.custoMaior)L.push(p(s.custoMaior,'ficha com custo maior que o preço de venda','fichas com custo maior que o preço de venda')+': costuma ser unidade errada no cadastro do produto.');
  if(s.unPeso)L.push(p(s.unPeso,'ingrediente cadastrado em unidade e lançado como peso','ingredientes cadastrados em unidade e lançados como peso')+' nas receitas.');
  if(s.ingApagado)L.push(p(s.ingApagado,'ingrediente apagado ainda em receita','ingredientes apagados ainda em receitas')+'.');
  if(s.estNeg)L.push(p(s.estNeg,'produto com estoque negativo','produtos com estoque negativo')+': saída por venda sem a entrada da compra.');
  if(s.venc)L.push(p(s.venc,'parcela vencida há mais de 30 dias sem baixa','parcelas vencidas há mais de 30 dias sem baixa')+' ('+fmtBRL(s.vencV)+'): o Fluxo de Caixa fica errado.');
  return L;}
/* painel do administrador */
function adminSaudeDe(o){if(!o)return null;if(o.kpis&&o.kpis.saude)return o.kpis.saude;if(o._saude)return o._saude;adminSaudeBuscar(o);return null;}
async function adminSaudeBuscar(o){if(!o||o._saudeBusca||typeof sb==='undefined'||!sb)return;o._saudeBusca=1;   // só lê e calcula: não grava nada no cliente
  try{let d=(o.dados&&o.dados.insumos&&!o.dados._leve)?o.dados:null;if(!d){const r=await sb.from('organizacoes').select('dados').eq('id',o.id).maybeSingle();d=r.data&&r.data.dados;}
    if(d&&d.insumos){o._saude=withDB(d,saudeDados);if(adminSel===o.id&&document.getElementById('admin_main'))renderAdminMain();}}catch(e){}}
function adminSaudeHTML(o){const s=adminSaudeDe(o);const em=(o.kpis&&o.kpis.saude&&o.kpis.em)?String(o.kpis.em).slice(0,10):'';
  if(!s)return `<div class="card card-pad" style="margin-bottom:14px"><div class="ttl" style="font-size:15px">Pendências de dados</div><div class="gp-mini">Calculando…</div></div>`;
  const L=saudeLinhas(s);return `<div class="card card-pad" style="margin-bottom:14px"><div class="section-head" style="margin-bottom:6px"><div><div class="ttl">Pendências de dados${L.length?' · '+s.total:''}</div><div class="desc">O que deixa os números deste cliente menos confiáveis.${em?' Calculado no salvamento de '+fmtDataBR(em)+'.':''}</div></div></div>${L.length?L.map(x=>`<div style="font-size:13px;line-height:1.5;padding:7px 0;border-top:1px solid var(--line)">${esc(x)}</div>`).join(''):'<div style="font-size:13px;color:var(--green);padding-top:4px">Nenhuma pendência encontrada.</div>'}</div>`;}
function adminSaudeSelo(o){const s=o&&o.kpis&&o.kpis.saude;return (s&&s.total)?`<span title="${s.total} pendência(s) de dados. Abra o cliente para ver." style="font-size:10.5px;font-weight:700;color:var(--amber);white-space:nowrap">◆ ${s.total}</span>`:'';}
/* data: trava no lançamento e correção em lote do que já entrou errado */
function lmDatasConferir(){const ruins=(lancDraft||[]).filter(r=>r&&lmTotalLinha(r)>0&&dataForaDoComum(r.data));if(!ruins.length)return true;
  const ano=hojeISO().slice(0,4);const ex=[...new Set(ruins.map(r=>fmtDataBR(r.data)))].slice(0,4).join(', ');
  if(confirm('Atenção: '+ruins.length+(ruins.length>1?' linhas com data':' linha com data')+' fora do comum ('+ex+').\nCom essa data o lançamento fica fora do DRE deste ano.\n\nOK = trocar o ano para '+ano+'\nCancelar = não trocar')){
    ruins.forEach(r=>{const n=ano+String(r.data||'').slice(4);if(dataValida(n))r.data=n;});return true;}
  return confirm('Manter a data como está ('+ex+') e lançar mesmo assim?');}
function datasAnoRuins(){return (DB.lancamentos||[]).filter(l=>l&&anoErrado(l.data));}
function datasAnoNova(l){const ano=hojeISO().slice(0,4);const n=ano+String(l.data||'').slice(4);return (dataValida(n)&&n<=hojeISO())?n:'';}   // lançamento não nasce no futuro: se ficaria depois de hoje, o ano certo provavelmente é o anterior e alguém precisa olhar
function datasAnoAviso(){if(!podeFinNota())return '';const r=datasAnoRuins();if(!r.length){avisoFechar('avDatasAno');return '';}const anos=[...new Set(r.map(l=>String(l.data||'').slice(0,4)||'sem data'))].sort().join(', ');
  // região de avisos, em Lançamentos: antes era uma faixa entre os totais e a tabela. Ignorar vale até abrir o Flow de novo.
  return avisoDaTela({id:'avDatasAno',tipo:'atencao',fixo:true,titulo:`${r.length} lançamento${r.length>1?'s':''} com o ano errado (${anos})`,
    texto:'Somam '+fmtBRL(r.reduce((s,l)=>s+(+l.valor||0),0))+'. Não aparecem no DRE nem nas listas deste ano.',
    acoes:[{rotulo:'Ver e corrigir',primaria:true,fn:datasAnoModal}],ignorar:'sessao',chave:'datasAno:'+r.length,
    vale:()=>current==='financeiro'&&finTab==='lanc'&&datasAnoRuins().length>0});}
function datasAnoModal(){const r=datasAnoRuins().sort((a,b)=>String(a.data||'').localeCompare(String(b.data||'')));const ano=hojeISO().slice(0,4);const ok=r.filter(l=>datasAnoNova(l)).length;
  modal(`<div class="modal-head"><h3>Lançamentos com o ano errado</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13px;color:var(--muted);margin-bottom:12px">O Flow troca só o ano para ${ano} e mantém dia e mês. As parcelas que foram junto no ano errado também são ajustadas. Valor, fornecedor e itens não mudam.</div>
    ${r.slice(0,300).map(l=>{const n=datasAnoNova(l);return `<div style="display:grid;grid-template-columns:${ehMobile()?'1fr auto':'92px 1fr 96px 108px'};gap:4px 12px;align-items:baseline;font-size:12.5px;padding:7px 0;border-bottom:1px solid var(--line)">
      <span style="color:var(--red);font-weight:600">${fmtDataBR(l.data)}</span>
      <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc((l.fornecedor||'')+' '+(l.descricao||''))}">${esc(l.fornecedor||l.descricao||'(sem descrição)')}${l.nfe?' · NF '+esc(l.nfe):''}</span>
      <span style="font-weight:600;white-space:nowrap">${fmtBRL(l.valor||0)}</span>
      <span style="white-space:nowrap;color:${n?'var(--green)':'var(--amber)'}">${n?'→ '+fmtDataBR(n):'revisar à mão'}</span></div>`;}).join('')}
    ${r.length>300?`<div class="gp-mini" style="padding-top:8px">e mais ${r.length-300}</div>`:''}
    ${ok<r.length?`<div class="gp-mini" style="margin-top:10px">${r.length-ok} não ${r.length-ok>1?'entram':'entra'} na correção automática porque a data ficaria no futuro ou é inválida. Abra o lançamento e corrija a data.</div>`:''}
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button>${ok?`<button class="btn btn-primary" onclick="datasAnoCorrigir()">Corrigir ${ok} para ${ano}</button>`:''}</div>`,true);}
function datasAnoCorrigir(){if(!podeFinNota())return toast('Sem permissão para alterar lançamentos');const anoN=+hojeISO().slice(0,4);let n=0;
  datasAnoRuins().forEach(l=>{const nova=datasAnoNova(l);if(!nova)return;const y=+String(l.data).slice(0,4);const delta=anoN-y;
    (l.liquidacoes||[]).forEach(q=>{const qy=+String((q&&q.data)||'').slice(0,4);if(q&&qy&&(qy===y||qy===y+1)){const nq=(qy+delta)+String(q.data).slice(4);if(dataValida(nq))q.data=nq;}});
    (DB.estoqueMov||[]).forEach(m=>{if(m&&m.refId===l.id&&+String(m.data||'').slice(0,4)===y){const nm=anoN+String(m.data).slice(4);if(dataValida(nm))m.data=nm;}});
    l.data=nova;n++;});
  save();closeModal();viewFinanceiro();toast(n+' lançamento'+(n===1?' corrigido':'s corrigidos')+' para '+anoN,5000);}
/* versão nova publicada: avisa quem ficou com a aba aberta (12/11: aba antiga quase estragou as fichas de dose).
   VER_MAIOR sobe junto com o arquivo versao.json do site ("maior"). Dois níveis (28/12/2026, #582):
   - maior: obrigatória. A pessoa termina o que está fazendo e só continua depois de atualizar (decisão da Lidera: sem "Depois");
   - comum (qualquer publicação, sem marca): não avisa; a aba aberta há mais de 12 h recarrega sozinha quando ninguém está usando.
   Sozinho = tudo salvo, nada em andamento e 5 min sem toque. */
const VER_MAIOR='2026-12-30';
const VER_OCIOSO=5*60e3, VER_CARENCIA=15*60e3, VER_IDADE=12*3600e3;
let VER_ETAG=null, VER_PEND=null, VER_USO=Date.now();
['pointerdown','keydown','wheel','touchmove','input'].forEach(ev=>addEventListener(ev,()=>{VER_USO=Date.now();},{capture:true,passive:true}));
/* que atualização falta nesta aba? j = versao.json; srvMs = publicação no site; docMs = publicação do código que está rodando.
   Folga de 2 min: os servidores do Pages marcam a mesma publicação com segundos de diferença. 10 min: a publicação já chegou a todos eles. */
function verNivel(j,minha,srvMs,docMs,agora){const ok=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}/.test(d);
  if(j&&ok(j.maior)&&j.maior>minha)return 'maior';
  return srvMs>0&&docMs>0&&srvMs-docMs>120e3&&agora-srvMs>600e3?'comum':'';}
async function verPublicado(){try{const h=await fetch(location.pathname+'?v='+Date.now(),{method:'HEAD',cache:'no-store'});return h.ok?Date.parse(h.headers.get('last-modified')||'')||0:0;}catch(e){return 0;}}
async function verChecar(forcar){if(!forcar&&(!/^https?:$/.test(location.protocol)||/^(localhost|127\.|\[::1\])/.test(location.hostname)))return;
  try{if(VER_ETAG===null){VER_ETAG='';try{const h=await fetch(location.pathname+'?v='+Date.now(),{method:'HEAD',cache:'no-store'});if(h.ok)VER_ETAG=h.headers.get('etag')||h.headers.get('last-modified')||'';}catch(e){}}
    const r=await fetch('versao.json?v='+Date.now(),{cache:'no-store'});if(!r.ok)return;const j=await r.json();
    const velha=Date.now()-performance.timeOrigin>VER_IDADE;   // só pergunta a data da publicação para a aba que está aberta há muito tempo
    const srv=velha?await verPublicado():0,nivel=verNivel(j,VER_MAIOR,srv,Date.parse(document.lastModified)||0,Date.now());
    if(nivel)verPendente(nivel,nivel==='comum'?'pub-'+srv:j.maior);}catch(e){}}
/* já recarregou por esta versão e o código continua antigo (cópia velha no caminho)? Então não insiste: volta ao aviso comum por 30 min */
function verTentou(alvo){try{const t=JSON.parse(sessionStorage.getItem('flow_ver_tent')||'null');return !!t&&t.alvo===alvo&&Date.now()-t.ts<30*60e3;}catch(e){return false;}}
function verMarcar(){if(!VER_PEND)return true;try{sessionStorage.setItem('flow_ver_tent',JSON.stringify({alvo:VER_PEND.alvo,ts:Date.now()}));return true;}catch(e){return false;}}
function verPendente(nivel,alvo){const tentou=verTentou(alvo);
  if(!VER_PEND||VER_PEND.alvo!==alvo||VER_PEND.nivel!==nivel)VER_PEND={nivel,alvo,desde:Date.now()};
  VER_PEND.tentou=tentou;
  if(tentou){verDesbloquear();if(nivel!=='comum')verAviso();return;}
  verGirar();
  if(nivel!=='comum'&&!document.getElementById('verBloqueio'))verAviso(true);}
/* o que a pessoa perderia se a página recarregasse agora. Pesquisa e filtro digitado não contam. */
function verEhBusca(e){return e.type==='search'||/busc|pesquis|filtr|procur/i.test((e.id||'')+' '+(e.placeholder||'')+' '+(e.getAttribute('aria-label')||''));}
function verJanela(){return !!document.querySelector('#modalRoot .modal,#uxConfirm,#catpick,#bvPassos');}
function verCampoMexido(){return [...document.querySelectorAll('input,textarea,select')].some(e=>{
  if(e.disabled||verEhBusca(e)||/^(hidden|button|submit|reset)$/.test(e.type))return false;
  if(e===document.activeElement&&!/^(checkbox|radio|button)$/.test(e.type))return true;
  if(e.type==='checkbox'||e.type==='radio')return false;   // caixas de marcar gravam na hora ou são filtro
  if(e.type==='file')return !!(e.files&&e.files.length);
  if(e.tagName==='SELECT'){const o=[...e.options],d=o.findIndex(x=>x.defaultSelected);return !e.multiple&&e.selectedIndex>=0&&e.selectedIndex!==(d<0?0:d);}
  return e.value!==e.defaultValue;});}
function verOcupado(){try{return verJanela()||telaEmAndamento()||Object.keys(RASC_NOMES).some(t=>!!rascEstado(t))||verCampoMexido();}catch(e){return true;}}
function verSalvo(){return SAVE_STATE==='saved'||SAVE_STATE==='idle';}
function verGirar(){const p=VER_PEND;if(!p||p.tentou)return;const agora=Date.now(),bloq=document.getElementById('verBloqueio');
  // sozinho: ninguém mexe há 5 min, tudo salvo, nada pela metade
  if(CLOUD&&!CLOUD_CONFLICT&&navigator.onLine&&agora-VER_USO>=VER_OCIOSO&&verSalvo()&&!verOcupado()){if(verMarcar()){VER_PEND=null;verRecarregar();}return;}
  if(p.nivel!=='maior'||bloq)return;
  // maior: espera a pessoa terminar. Janela aberta sempre segura; campo ou contagem na tela seguram por até 15 min (a contagem fica no rascunho)
  if(!verJanela()&&(agora-p.desde>=VER_CARENCIA||!verOcupado()))verBloquear();}
setInterval(verGirar,3000);
function verBloquear(){avisoFechar('verAviso');const d=document.createElement('div');d.id='verBloqueio';d.className='ux-conf no-print';
  d.innerHTML=`<div class="ux-conf-box" role="alertdialog" aria-modal="true" aria-labelledby="verBloqT" aria-describedby="verBloqX"><div class="ux-conf-t" id="verBloqT">Atualize o Flow para continuar</div><div class="ux-conf-x" id="verBloqX">Saiu uma versão nova, e esta tela ainda está na antiga. O que você já lançou está guardado. Leva poucos segundos.</div><div class="ux-conf-b"><button type="button" class="btn btn-primary">Atualizar agora</button></div></div>`;
  const b=d.querySelector('button');b.onclick=async()=>{if(!navigator.onLine)return toast('Sem internet agora. Tente de novo quando a conexão voltar.');b.disabled=true;try{await verAtualizar();}finally{b.disabled=false;}};
  // o resto da página fica fora do alcance do teclado; as mensagens (toastRoot) continuam aparecendo
  [...document.body.children].forEach(e=>{if(e.id!=='toastRoot'&&!e.inert&&!/^(SCRIPT|STYLE)$/.test(e.tagName)){e.inert=true;e.dataset.verInert='1';}});
  document.body.appendChild(d);b.focus();}
function verDesbloquear(){const d=document.getElementById('verBloqueio');if(!d)return;d.remove();document.querySelectorAll('[data-ver-inert]').forEach(e=>{e.inert=false;delete e.dataset.verInert;});}
/* "Atualizar agora" (e quem mais recarrega o app) espera o salvamento terminar (#255): recarregar com gravação pendente
   deixava a alteração só no aparelho. Se ainda assim não salvou, pergunta antes de recarregar. */
async function salvarAntesDeSair(maxMs=20000){ // true = nada pendente
  if(typeof CLOUD==='undefined'||!CLOUD)return true;
  const t0=Date.now();
  while(SAVE_STATE==='saving'&&Date.now()-t0<maxMs)await new Promise(r=>setTimeout(r,250));
  if(SAVE_STATE==='pending'||SAVE_STATE==='error'){try{await saveNow();}catch(e){}}
  return !['pending','saving','error','conflict'].includes(SAVE_STATE);}
function verRecarregar(){try{verMarcar();}catch(e){}
  try{const u=new URL(location.href);u.searchParams.set('v',Date.now());location.replace(u.toString());}catch(e){location.reload();}}
async function verAtualizar(){
  if(typeof CLOUD!=='undefined'&&CLOUD&&SAVE_STATE!=='saved'&&SAVE_STATE!=='idle')toast('Salvando antes de atualizar…');
  if(await salvarAntesDeSair())return verRecarregar();
  uxConfirma({titulo:'Ainda não salvou',aviso:true,perigo:true,sim:'Atualizar mesmo assim',nao:'Esperar',
    texto:'Há alterações que ainda não chegaram à nuvem. Se atualizar agora, elas ficam só neste aparelho, e o Flow oferece sincronizar quando abrir de novo.'},verRecarregar);}
function verAviso(obrig){if(document.getElementById('verAviso'))return;   // obrig: ainda está no meio de algo e a tela será coberta quando terminar. Sem obrig: só quando a recarga não trouxe o código novo
  aviso({id:'verAviso',tipo:'info',texto:obrig?'Saiu uma versão nova do Flow. Termine o que está fazendo: depois será preciso atualizar.':'Saiu uma versão nova do Flow.',fixo:true,rotuloFechar:'Depois',acoes:[{rotulo:'Atualizar agora',primaria:true,manter:true,fn:verAtualizar}]});}
setTimeout(verChecar,4000);setInterval(verChecar,10*60*1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)verChecar();});
/* novidades: aviso curto do que mudou numa atualização maior. Aparece uma vez por pessoa em cada aparelho, só para quem usa aquela parte, e some sozinho depois da data "ate". */
const NOVIDADES=[{id:'2026-11-16-boletos-fornecedor',ate:'2026-12-20',titulo:'Novidade: boletos por fornecedor',
  texto:'Em Contas a Pagar, abra um boleto. Agora aparecem o CNPJ do fornecedor para copiar e colar no DDA do banco, os outros boletos em aberto dele e a baixa de vários de uma vez.',
  rotulo:'Abrir Contas a Pagar',pode:()=>podeFinPagto()||podeFinNota(),ir:()=>{finTab='pagar';go('financeiro');}},
  {id:'2026-11-30-estoque-minimo',ate:'2026-12-31',titulo:'Estoque: "Ideal" agora é "Mínimo"',
  texto:'Na Posição e na Lista de Compras, a coluna Ideal passou a se chamar Mínimo: abaixo dele, o produto entra na lista de compras. A coluna Crítico ficou opcional: quem usa liga o botão "Crítico" ao lado das colunas. Nada mudou nas quantidades cadastradas.',
  rotulo:'Abrir a Lista de Compras',pode:()=>podeArea('estoque')&&(pode('posicao')||pode('compras')),ir:()=>{estoqueTab='compras';go('estoque');}},
  {id:'2026-12-01-dados-negocio',ate:'2027-01-15',titulo:'Dados do negócio em Configurações',
  texto:'O botão "Editar dados do negócio" saiu do menu. Agora os dados do negócio ficam em Configurações → Dados do negócio, numa página só, com uma seção embaixo da outra e um Salvar em cada uma. Para abrir, toque na engrenagem ao lado do nome do restaurante, no fim do menu. Preencher é opcional, e o que você já tinha preenchido continua lá.',
  rotulo:'Abrir Dados do negócio',pode:()=>rotaPodeTela('conta'),ir:()=>dnAbrir()},
  {id:'2026-12-01-metas-nomes',ate:'2027-01-31',titulo:'Metas de faturamento com nomes novos',
  texto:'As três metas agora se chamam Meta Piso (antes mínima), Meta Alvo (antes realista, a que o Dashboard acompanha) e Super Meta (antes desafiadora). Os valores não mudaram. E o mês que começa sem meta já vem com a do último mês que tem meta, marcada "repetida de", até alguém editar.',
  rotulo:'Abrir as metas',pode:()=>podeMetas(),ir:()=>{paramSec='metasfat';finTab='param';go('financeiro');}},
  {id:'2026-12-22-metas-piso-alvo',ate:'2027-02-15',titulo:'Metas: Meta Piso e Meta Alvo',
  texto:'A Meta Base agora se chama Meta Piso e a Meta de Referência agora se chama Meta Alvo. A Super Meta continua com o mesmo nome. Só o nome mudou: os valores e as contas são os mesmos.',
  rotulo:'Abrir as metas',pode:()=>podeMetas(),ir:()=>{paramSec='metasfat';finTab='param';go('financeiro');}},
  {id:'2026-12-30-excluir-produto',ate:'2027-02-28',titulo:'Equipe: quem pode excluir produto',
  texto:'O acesso de cada pessoa da equipe ganhou a caixinha "Excluir produto". Ela vem marcada para quem já excluía. Desmarque para quem não deve apagar produto do cadastro: a lixeira some para a pessoa, em Produtos e nos preparados das Fichas Técnicas.',
  rotulo:'Abrir a Equipe',pode:()=>podeArea('equipe'),ir:()=>{go('equipe');}},
  {id:'2027-01-02-codigo-produto',ate:'2027-03-02',titulo:'Produtos: código para o sistema de compras',
  texto:'Cada produto pode ter um código, o mesmo do seu sistema de compras ou de cotação. Ele sai na Lista de Compras, na impressão e na planilha nova (botão Planilha, em Excel ou CSV). Para preencher de uma vez, abra Produtos, Mais, Códigos dos produtos: digite, importe uma planilha ou gere os códigos.',
  rotulo:'Abrir os Produtos',pode:()=>podeArea('insumos'),ir:()=>{go('insumos');}}];
function novChave(n){return 'flow_nov_'+n.id+'_'+String((PERFIL&&PERFIL.id)||'')+'_'+String(MEMBRO_NOME||'');}
function novVista(n){try{return localStorage.getItem(novChave(n))==='1';}catch(e){return true;}}   // sem armazenamento no navegador, não insiste
function novFechar(id,ir){const n=NOVIDADES.find(x=>x.id===id);avisoFechar('novAviso');if(!n)return;try{localStorage.setItem(novChave(n),'1');}catch(e){}if(ir){try{n.ir();}catch(e){}}}
function novChecar(){try{if(document.getElementById('novAviso')||document.getElementById('verAviso')||document.getElementById('bvPassos'))return;if(!(CLOUD&&ORG&&ORG.id&&PERFIL)||ADMIN_MODE)return;
  const hoje=hojeISO();const n=NOVIDADES.find(x=>hoje<=x.ate&&!novVista(x)&&x.pode());if(!n)return;
  // o X vale como "Entendi": marca como vista (uma vez por pessoa e aparelho, como antes)
  aviso({id:'novAviso',tipo:'info',titulo:n.titulo,texto:n.texto,fixo:true,rotuloFechar:'Entendi',aoFechar:m=>{if(m==='usuario')novFechar(n.id);},
    acoes:[{rotulo:n.rotulo,primaria:true,fn:()=>novFechar(n.id,true)},{rotulo:'Entendi',fn:()=>novFechar(n.id)}]});}catch(e){}}
setTimeout(novChecar,7000);setInterval(novChecar,30000);
