/* ===== Boas-vindas em 3 passos (#61) =====
   Os 3 passos são as primeiras etapas da liberação gradual de módulos (#20, item 10): Produtos → Fichas (CMV) → Financeiro.
   Por enquanto eles só mostram o caminho: nenhum módulo é bloqueado ou liberado aqui. Liberar por etapa é decisão comercial
   e depende de um controle que só a Lidera grava, fora do dados; quando existir, ele lê esta mesma lista (ETAPAS_INICIO).
   Abre sozinho UMA vez por pessoa, na entrada como cliente (dono ou membro da Equipe), SÓ EM CONTA NOVA (contaNova);
   nunca no painel Lidera/consultor. Conta que já usa o Flow não vê, nem o membro novo da Equipe dela.
   "Já vista" fica no dados da organização (DB.boasVindas[<id do login>] = data, vale em qualquer aparelho) e no aparelho
   (flow_boasvindas:<id>). Marca ao abrir: Pular, X, Esc ou voltar não fazem abrir de novo. Passo de área que a pessoa
   não acessa não aparece; sem nenhum passo, nada abre. */
const ETAPAS_INICIO=[
  {id:'produtos',rota:'insumos',titulo:'Cadastre seus produtos',ir:'Abrir Produtos',
   texto:'Tudo o que você compra, com unidade e preço. É a base do custo dos pratos e do estoque.',
   feito:()=>Object.keys(DB.insumos||{}).length>0,
   ico:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/><path d="M7.5 5.5l9 5" stroke="#D9C4A0"/></svg>'},
  {id:'fichas',rota:'fichas',titulo:'Monte as fichas e veja seu CMV',ir:'Abrir Fichas Técnicas',
   texto:'Cada prato com os seus ingredientes. O Flow calcula o custo, o CMV e a margem na hora.',
   feito:()=>Object.keys(DB.fichas||{}).length>0,
   ico:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M8.5 10h7M8.5 13.5h4"/><circle cx="15.5" cy="17" r="1" stroke="#D9C4A0"/><circle cx="9.5" cy="17.5" r="1" stroke="#D9C4A0"/><path d="M15.5 16.5l-6 1.5" stroke="#D9C4A0"/></svg>'},
  {id:'financeiro',rota:'financeiro',titulo:'Acompanhe o financeiro',ir:'Abrir o Financeiro',
   texto:'Lance vendas e despesas e acompanhe o resultado do mês no DRE e no fluxo de caixa.',
   feito:()=>(DB.lancamentos||[]).length>0,
   ico:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16"/><path d="M6 16v-4M10.5 16V9M15 16v-6M19.5 16V6"/><path d="M5 9l5-4 4 3 6-5" stroke="#D9C4A0"/></svg>'}];
let BV_I=0,BV_ETAPAS=[];
function bvChave(p){return 'flow_boasvindas:'+String(p||'');}
function bvVista(p){if(!p)return true;try{if(localStorage.getItem(bvChave(p)))return true;}catch(e){}
  const m=DB.boasVindas;return !!(m&&typeof m==='object'&&m[p]);}
function bvMarcar(p){if(!p)return;try{localStorage.setItem(bvChave(p),hojeISO());}catch(e){}
  if(!DB.boasVindas||typeof DB.boasVindas!=='object'||Array.isArray(DB.boasVindas))DB.boasVindas={};
  if(DB.boasVindas[p])return;DB.boasVindas[p]=hojeISO();try{save();}catch(e){}}
/* Conta nova = a organização ainda não tem dado de operação: nenhum lançamento, nenhuma ficha técnica e nenhum movimento
   no livro do estoque. Produtos cadastrados (ex.: importados pela Lidera na implantação) não contam. A regra lê só o dados
   (não depende do relógio do aparelho nem da data do deploy) e não grava nada: conta antiga simplesmente não vê. */
function contaNova(){const vazio=x=>!x||(Array.isArray(x)?!x.length:(typeof x==='object'?!Object.keys(x).length:false));
  return vazio(DB.lancamentos)&&vazio(DB.fichas)&&vazio(DB.estoqueMov);}
function bvEtapas(){return ETAPAS_INICIO.filter(e=>rotaPodeTela(e.rota));}
/* depois do login como cliente. Outra janela aberta (ex.: "Alterações não enviadas") tem prioridade: aí fica para a próxima entrada. */
function boasVindasAuto(pessoa){try{
  if(ADMIN_MODE||!pessoa||!contaNova()||bvVista(pessoa)||!bvEtapas().length)return false;
  if(document.querySelector('#modalRoot .modal')||document.getElementById('uxConfirm'))return false;
  bvMarcar(pessoa);boasVindasAbrir();return true;}catch(e){return false;}}
function boasVindasAbrir(){BV_ETAPAS=bvEtapas();if(!BV_ETAPAS.length)return;BV_I=0;bvRender();
  const n=document.getElementById('novAviso');if(n)n.remove();}
function bvRender(){const N=BV_ETAPAS.length,i=Math.max(0,Math.min(BV_I,N-1)),e=BV_ETAPAS[i],ult=i===N-1;
  const dots=BV_ETAPAS.map((x,k)=>`<span class="bv-dot${k===i?' on':''}${k<i?' ok':''}"></span>`).join('');
  modal(`<div class="modal-head"><h3>Boas-vindas ao Flow</h3><button class="x" onclick="bvFechar()" aria-label="Fechar">${icoX}</button></div>
  <div class="modal-body bv" id="bvPassos" data-passo="${i+1}" data-etapa="${e.id}">
    <div class="bv-prog" aria-label="Passo ${i+1} de ${N}">${dots}<span class="bv-n">Passo ${i+1} de ${N}</span></div>
    <div class="bv-ilu">${e.ico}</div>
    <div class="bv-tit">${esc(e.titulo)}</div>
    <div class="bv-tx">${esc(e.texto)}</div>
    ${e.feito()?'<div class="bv-feito">✓ Você já começou esta etapa</div>':''}
    <div><button class="btn btn-ghost bv-ir" onclick="bvIr(${i})">${esc(e.ir)} →</button></div>
  </div>
  <div class="modal-foot bv-foot"><button class="btn btn-ghost" data-bv="pular" onclick="bvFechar()">Pular</button><span class="bv-esp"></span>
    ${i>0?'<button class="btn btn-ghost" data-bv="voltar" onclick="bvPasso(-1)">Voltar</button>':''}
    <button class="btn btn-primary" data-bv="${ult?'comecar':'proximo'}" onclick="${ult?'bvComecar()':'bvPasso(1)'}">${ult?'Começar':'Próximo'}</button></div>`,false,true);}
function bvPasso(d){BV_I=Math.max(0,Math.min(BV_I+d,BV_ETAPAS.length-1));bvRender();}
function bvFechar(){closeModal();}
function bvIr(i){const e=BV_ETAPAS[i];closeModal();if(e)go(e.rota);}
function bvComecar(){const k=BV_ETAPAS.findIndex(e=>!e.feito());bvIr(k<0?0:k);}   // vai para a 1ª etapa ainda não começada
/* erros de tela: grava em app_erros para a Lidera ver (no máximo 8 por sessão, sem repetir o mesmo) */
const ERR_VISTOS=new Set();let ERR_N=0;
function errRegistrar(msg,origem,pilha){try{if(ERR_N>=8||typeof sb==='undefined'||!sb||typeof CLOUD==='undefined'||!CLOUD)return;msg=String(msg||'').slice(0,500);if(!msg)return;
  const k=msg.slice(0,120)+'|'+String(origem||'').slice(0,60);if(ERR_VISTOS.has(k))return;ERR_VISTOS.add(k);ERR_N++;
  const tela=(typeof current!=='undefined'?String(current||''):'')+((typeof current!=='undefined'&&current==='financeiro'&&typeof finTab!=='undefined')?'/'+finTab:'');
  sb.from('app_erros').insert({org_id:(typeof ORG!=='undefined'&&ORG&&ORG.id)||null,usuario:String((typeof quemSou==='function'&&quemSou())||'').slice(0,120),msg,origem:String(origem||'').slice(0,200),pilha:String(pilha||'').slice(0,1500),tela:tela.slice(0,60),versao:(VER_MAIOR+' '+String(VER_ETAG||'')).slice(0,80),ua:String(navigator.userAgent||'').slice(0,200)}).then(()=>{},()=>{});}catch(e){}}
window.addEventListener('error',e=>{if(e&&e.message&&!/^Script error\.?$/.test(e.message))errRegistrar(e.message,String(e.filename||'').split('/').pop()+':'+e.lineno+':'+e.colno,e.error&&e.error.stack);});
window.addEventListener('unhandledrejection',e=>{const r=e&&e.reason;errRegistrar('Promise: '+String((r&&r.message)||r),'',r&&r.stack);});
