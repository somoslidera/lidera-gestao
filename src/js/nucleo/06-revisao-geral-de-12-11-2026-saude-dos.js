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
function datasAnoBannerHTML(){if(!podeFinNota())return '';const r=datasAnoRuins();if(!r.length)return '';const anos=[...new Set(r.map(l=>String(l.data||'').slice(0,4)||'sem data'))].sort().join(', ');
  return `<div class="alert alert-amber" style="margin-bottom:12px">${icoWarn}<div><b>${r.length} lançamento${r.length>1?'s':''} com o ano errado</b> (${esc(anos)}), somando ${fmtBRL(r.reduce((s,l)=>s+(+l.valor||0),0))}. Não aparecem no DRE nem nas listas deste ano. <a onclick="datasAnoModal()" style="color:var(--navy);font-weight:700;cursor:pointer;white-space:nowrap">Ver e corrigir →</a></div></div>`;}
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
   SÓ em atualização maior: VER_MAIOR sobe junto com o arquivo versao.json do site. Ajuste pequeno não mexe em nenhum dos dois e ninguém é avisado. */
const VER_MAIOR='2026-12-14';
let VER_ETAG=null;
async function verChecar(forcar){if(!forcar&&(!/^https?:$/.test(location.protocol)||/^(localhost|127\.|\[::1\])/.test(location.hostname)))return;
  try{if(VER_ETAG===null){VER_ETAG='';try{const h=await fetch(location.pathname+'?v='+Date.now(),{method:'HEAD',cache:'no-store'});if(h.ok)VER_ETAG=h.headers.get('etag')||h.headers.get('last-modified')||'';}catch(e){}}
    const r=await fetch('versao.json?v='+Date.now(),{cache:'no-store'});if(!r.ok)return;const j=await r.json();
    if(j&&typeof j.maior==='string'&&/^\d{4}-\d{2}-\d{2}/.test(j.maior)&&j.maior>VER_MAIOR)verAviso();}catch(e){}}
/* "Atualizar agora" (e quem mais recarrega o app) espera o salvamento terminar (#255): recarregar com gravação pendente
   deixava a alteração só no aparelho. Se ainda assim não salvou, pergunta antes de recarregar. */
async function salvarAntesDeSair(maxMs=20000){ // true = nada pendente
  if(typeof CLOUD==='undefined'||!CLOUD)return true;
  const t0=Date.now();
  while(SAVE_STATE==='saving'&&Date.now()-t0<maxMs)await new Promise(r=>setTimeout(r,250));
  if(SAVE_STATE==='pending'||SAVE_STATE==='error'){try{await saveNow();}catch(e){}}
  return !['pending','saving','error','conflict'].includes(SAVE_STATE);}
function verRecarregar(){try{const u=new URL(location.href);u.searchParams.set('v',Date.now());location.replace(u.toString());}catch(e){location.reload();}}
async function verAtualizar(){
  if(typeof CLOUD!=='undefined'&&CLOUD&&SAVE_STATE!=='saved'&&SAVE_STATE!=='idle')toast('Salvando antes de atualizar…');
  if(await salvarAntesDeSair())return verRecarregar();
  uxConfirma({titulo:'Ainda não salvou',aviso:true,perigo:true,sim:'Atualizar mesmo assim',nao:'Esperar',
    texto:'Há alterações que ainda não chegaram à nuvem. Se atualizar agora, elas ficam só neste aparelho, e o Flow oferece sincronizar quando abrir de novo.'},verRecarregar);}
function verAviso(){if(document.getElementById('verAviso'))return;const d=document.createElement('div');d.id='verAviso';
  d.style.cssText='position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:1300;background:var(--navy);color:#fff;border-radius:12px;padding:10px 12px 10px 16px;display:flex;gap:12px;align-items:center;font-size:13px;box-shadow:0 8px 28px rgba(0,0,0,.28);max-width:calc(100vw - 24px)';
  d.innerHTML='<span>Saiu uma versão nova do Flow.</span><button class="btn btn-sm" style="background:#fff;color:var(--navy);font-weight:700;border:0" onclick="verAtualizar()">Atualizar agora</button><button style="background:none;border:0;color:#fff;font-size:20px;line-height:1;cursor:pointer;padding:0 4px" onclick="this.parentElement.remove()" aria-label="Depois" title="Depois">×</button>';
  document.body.appendChild(d);}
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
  texto:'As três metas agora se chamam Meta Base (antes mínima), Meta de Referência (antes realista, a que o Dashboard acompanha) e Super Meta (antes desafiadora). Os valores não mudaram. E o mês que começa sem meta já vem com a do último mês que tem meta, marcada "repetida de", até alguém editar.',
  rotulo:'Abrir as metas',pode:()=>podeMetas(),ir:()=>{paramSec='metasfat';finTab='param';go('financeiro');}}];
function novChave(n){return 'flow_nov_'+n.id+'_'+String((PERFIL&&PERFIL.id)||'')+'_'+String(MEMBRO_NOME||'');}
function novVista(n){try{return localStorage.getItem(novChave(n))==='1';}catch(e){return true;}}   // sem armazenamento no navegador, não insiste
function novFechar(id,ir){const n=NOVIDADES.find(x=>x.id===id);const el=document.getElementById('novAviso');if(el)el.remove();if(!n)return;try{localStorage.setItem(novChave(n),'1');}catch(e){}if(ir){try{n.ir();}catch(e){}}}
function novChecar(){try{if(document.getElementById('novAviso')||document.getElementById('verAviso')||document.getElementById('bvPassos'))return;if(!(CLOUD&&ORG&&ORG.id&&PERFIL)||ADMIN_MODE)return;
  const hoje=hojeISO();const n=NOVIDADES.find(x=>hoje<=x.ate&&!novVista(x)&&x.pode());if(!n)return;
  const d=document.createElement('div');d.id='novAviso';d.setAttribute('role','status');
  d.style.cssText='position:fixed;left:50%;bottom:'+(ehMobile()?'calc(78px + env(safe-area-inset-bottom, 0px))':'18px')+';transform:translateX(-50%);z-index:1290;background:var(--navy);color:#fff;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.45;box-shadow:0 8px 28px rgba(0,0,0,.28);width:min(460px,calc(100vw - 24px))';
  d.innerHTML='<div style="font-weight:700;font-size:14px;margin-bottom:4px">'+esc(n.titulo)+'</div><div style="opacity:.92">'+esc(n.texto)+'</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn btn-sm" style="background:#fff;color:var(--navy);font-weight:700;border:0" onclick="novFechar(\''+n.id+'\',true)">'+esc(n.rotulo)+'</button><button class="btn btn-sm" style="background:transparent;color:#fff;border:1px solid rgba(255,255,255,.45)" onclick="novFechar(\''+n.id+'\')">Entendi</button></div>';
  document.body.appendChild(d);}catch(e){}}
setTimeout(novChecar,7000);setInterval(novChecar,30000);
