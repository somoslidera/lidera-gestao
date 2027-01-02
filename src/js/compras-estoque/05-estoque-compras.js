/* ===================== ESTOQUE & COMPRAS ===================== */
let estoqueTab='contagem', estoqueFiltro='Todos', estoqueCmvF='todos', buscaEst='', _cmvZeraEstoque=false, estoqueUniF='', estoqueKpiF='';
function custoUnitCompra(ins){return ins.qtd?ins.preco/ins.qtd:0;} // custo por unidade de compra
/* Padrão de compra: o produto tem a unidade de USO (g/ml/un, a mesma da ficha técnica) e, opcionalmente,
   uma embalagem de compra (pé com 12 folhas, pacote com 400 g). A nota traz "2 UN" = 2 embalagens;
   o Flow converte para a unidade do produto e NUNCA troca a unidade do produto a partir de um lançamento. */
const EMB_SUGESTOES=['pacote','pé','caixa','fardo','saco','garrafa','lata','bandeja','dúzia','maço','balde','galão','bisnaga','bombona','pote','engradado'];
function insEmb(ins){return (ins&&ins.embNome&&+ins.embQtd>0)?{nome:ins.embNome,qtd:+ins.embQtd}:null;}
function uniCompat(a,b){return !!(BASE[a]&&BASE[a]===BASE[b]);}
function lmQtdNaUnidade(r,ins){const q=+r.qtd||0;if(!(q>0)||!ins)return null;const ru=r.uni||'';const emb=insEmbDe(r,ins);
  if(emb&&(!ru||ru==='un'||!BASE[ru]))return q*emb.qtd;                  // 2 pacotes → 800 g / 2 pés → 24 folhas
  if(ru&&uniCompat(ru,ins.uni))return q*TO_BASE[ru]/TO_BASE[ins.uni];  // 2 kg → 2000 g
  if(emb)return q*emb.qtd;
  if(!ru||ru===ins.uni)return q;
  return null;}                                                          // ex.: nota em UN, produto em kg e sem embalagem
/* ----- #259: custo por unidade que foge do costume do produto (só AVISA; nunca muda valor, nunca bloqueia) -----
   Sintoma típico de embalagem errada (caixa com 12 lançada como 1 unidade). Compara o custo por unidade base desta
   entrada com a MEDIANA das entradas anteriores do produto; sem entradas, com o preço de cadastro (o de antes da nota).
   Abaixo de CUSTO_FORA_MIN× ou acima de CUSTO_FORA_MAX× abre UMA confirmação com todos os itens. Constantes fáceis de calibrar. */
const CUSTO_FORA_MIN=0.4,CUSTO_FORA_MAX=2.5,CUSTO_FORA_HIST=10;
function custoForaMediana(v){const a=(v||[]).map(Number).filter(x=>x>0&&isFinite(x)).sort((x,y)=>x-y);if(!a.length)return 0;const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2;}
/* pura: custo desta entrada, custos das entradas anteriores (do mais antigo ao mais novo) e preço de cadastro (0 = não tem).
   Devolve null (sem aviso) ou {ref,fonte,razao,acima,vezes}; vezes é sempre ≥ 1 ("10× abaixo" = razão 0,1). */
function custoForaDecide(custo,hist,cad){custo=+custo;if(!(custo>0)||!isFinite(custo))return null;
  const h=(hist||[]).map(Number).filter(x=>x>0&&isFinite(x)).slice(-CUSTO_FORA_HIST);
  const ref=h.length?custoForaMediana(h):(+cad>0?+cad:0);if(!(ref>0))return null;
  const razao=custo/ref;if(razao>=CUSTO_FORA_MIN&&razao<=CUSTO_FORA_MAX)return null;
  const acima=razao>CUSTO_FORA_MAX;return {ref,fonte:h.length?'historico':'cadastro',razao,acima,vezes:acima?razao:1/razao};}
/* custos das entradas anteriores do produto no livro (desfeita/estornada já não está no livro; bonificação tem custo 0).
   `excluirRefs` = lançamentos desta nota, que na edição não contam como "anteriores". */
function custoForaHist(ins,excluirRefs){const ex=new Set(excluirRefs||[]);
  return estMovs().filter(m=>m.insumoId===ins.id&&m.tipo==='entrada'&&!m.gratis&&+m.custo>0&&!(m.origem==='lanc'&&ex.has(m.refId))).map(m=>+m.custo);}
function custoForaConvTxt(r,ins,qi){const emb=insEmbDe(r,ins),q=+r.qtd||0;
  if(emb&&emb.qtd>0&&Math.abs(qi-q*emb.qtd)<1e-6)return '1 '+emb.nome+' = '+fmtN(emb.qtd,emb.qtd%1?3:0)+' '+uSym(ins.uni);
  const un=String(r._uCom||r.uni||'un').toLowerCase();if(Math.abs(qi-q)<1e-6&&(un===String(ins.uni).toLowerCase()||un===uSym(ins.uni).toLowerCase()))return 'Entrada de '+fmtN(qi,qi%1?3:0)+' '+uSym(ins.uni)+' no estoque';
  return fmtN(q,q%1?3:0)+' '+un+' = '+fmtN(qi,qi%1?3:0)+' '+uSym(ins.uni);}
/* itens do rascunho da nota (nova ou edição) cujo custo por unidade foge do costume. Edição: só item cujo custo mudou. */
function lmCustoForaLinhas(){if(lmGratis()||!estCfg().entradas)return [];
  const edit=(typeof lmEdit!=='undefined'&&lmEdit&&lmEdit.ids)||[];const out=[];
  (lancDraft||[]).forEach((r,i)=>{if(!lmLinhaOk(r)||r.embOk||!r.insumoId||grupoSemEstoque(r.grupo))return;
    const ins=DB.insumos[r.insumoId];if(!ins||!estEstocavel(ins))return;
    const valor=lmTotalLinha(r),qi=lmQtdNaUnidade(r,ins);if(!(valor>0)||!(qi>0))return;const custo=valor/qi;
    if(r.custoOk&&Math.abs(+r.custoOk.custo-custo)<=Math.max(5e-5,custo*0.001))return;   // já confirmado com este custo
    if(r._id){const m=estMovs().find(x=>x.origem==='lanc'&&x.refId===r._id&&x.tipo==='entrada'&&!x.gratis&&x.insumoId===ins.id);
      if(m&&Math.abs(+m.custo-custo)<=Math.max(5e-5,custo*0.001))return;}   // edição que não mexeu no custo
    const f=custoForaDecide(custo,custoForaHist(ins,edit),custoUnitCompra(ins));
    if(f)out.push(Object.assign({r,i,ins,custo,qi},f));});
  return out;}
function lmCustoForaOk(){const xs=lmCustoForaLinhas();if(!xs.length)return true;
  const lista=xs.slice(0,8).map(x=>{const u=uSym(x.ins.uni);
    return `<li style="flex-direction:column;align-items:stretch;gap:2px"><b style="white-space:normal">${esc(x.ins.nome)}</b><span>costuma ${fmtBRLp(x.ref)}/${u} · nesta nota ${fmtBRLp(x.custo)}/${u} (<b>${fmtN(x.vezes,x.vezes<10?1:0)}× ${x.acima?'acima':'abaixo'}</b>)</span><span class="gp-mini">${esc(custoForaConvTxt(x.r,x.ins,x.qi))}</span></li>`;}).join('')+(xs.length>8?`<li><span>e mais ${xs.length-8}</span></li>`:'');
  const um=xs.length===1;
  uxConfirma({aviso:true,semFundo:true,titulo:um?'O custo deste item foge do costume':'O custo de '+xs.length+' itens foge do costume',
    texto:`O custo por unidade ${um?'ficou bem diferente do normal':'ficou bem diferente do normal em cada um'}. A embalagem está certa?<ul class="ux-conf-lista" style="max-height:260px">${lista}</ul>`,
    sim:'Registrar assim mesmo',nao:'Voltar e corrigir'},
    ()=>{const por=quemSou(),em=new Date().toISOString(),itens=xs.map(x=>x.ins.nome);xs.forEach(x=>{x.r.custoOk={por,em,itens,custo:+x.custo.toFixed(4),ref:+x.ref.toFixed(4)};});lancarModalSalvar();},
    ()=>{const el=$('#lm_rows');const row=el&&el.children[xs[0].i];if(row&&row.scrollIntoView)row.scrollIntoView({block:'center',behavior:'smooth'});});
  return false;}
function embDatalist(){return `<datalist id="emb_dl">${EMB_SUGESTOES.map(x=>`<option value="${x}"></option>`).join('')}</datalist>`;}
/* ===================== PORCIONADOS NO ESTOQUE (cliente piloto, reunião de 23/11/2026) =====================
   Contar, pedir, produzir e comprar em porções; a necessidade de compra do bruto soma o que falta dos porcionados feitos dele. */
function prepPorcaoNomeOk(n){n=((n==null?'':n)+'').replace(/[<>"]/g,'').trim();return /^[\d\s.,]*$/.test(n)?'':n;}   // "1" ou "600" no nome da porção virava "1s produzidas"
function estEhPorc(ins){return !!(ins&&ins.tipo==='preparado'&&prepPorcao(ins));}
function estNPorc(ins,q){const n=prepPorcoesDe(ins,q)||0;return Math.round(n*10)/10;}
function estPorcRot(ins,n){const pz=prepPorcao(ins);return pz?prepPlural(pz.nome,n):'';}
/* quantidade com porção: "31 porções (7,75 kg)"; sem porção: só a quantidade */
function estQP(ins,q,semKg){if(!estEhPorc(ins))return estQ(q,uSym(ins.uni));const n=estNPorc(ins,q);return fmtN(n,Math.abs(n%1)>0.001?1:0)+' '+esc(estPorcRot(ins,n))+(semKg?'':' <span class="gp-mini">('+estQReqBase(q,ins)+')</span>');}
/* a busca que funciona em qualquer lista de cartões ou linhas: esconde o que não tem o texto */
function estFiltrarFilhos(input,sel){const q=lmNorm((input.value||'').trim());const box=document.querySelector(sel);if(!box)return;[...box.children].forEach(el=>{if(el.dataset&&el.dataset.cab)return;el.style.display=(!q||lmNorm(el.dataset.n||el.textContent).includes(q))?'':'none';});}

/* necessidade de compra que vem dos porcionados: o que falta de cada subproduto (ideal − saldo) vai pela receita, já com a perda, até o bruto.
   Subproduto feito de outro subproduto: a falta do de cima vira demanda do de baixo (até 6 níveis). */
function estNecDerivada(){const der={};const extra={};const feito={};let fila=estSubprodutos();
  /* origem: de quem é a demanda de cada subproduto (o ideal dele mesmo ou o preparado de cima que o consome).
     A falta é repartida entre as origens na proporção da demanda; cada rodada leva só o acréscimo de cada origem,
     então a soma de d.por é sempre d.q. */
  const orig={};const fp={};const origDe=(s,falta,novo)=>{const o=Object.assign({},orig[s.id]||{});const own=+s.estoqueMin||0;if(own>0)o[s.id]=(o[s.id]||0)+own;const t=Object.values(o).reduce((a,b)=>a+b,0);
    if(!(t>0))return {[s.id]:1};const f=fp[s.id]||(fp[s.id]={});const w={};Object.keys(o).forEach(k=>{const alvo=falta*o[k]/t;w[k]=(alvo-(f[k]||0))/novo;f[k]=alvo;});return w;};
  for(let nivel=0;nivel<6&&fila.length;nivel++){const prox=[];
    fila.forEach(s=>{const falta=Math.max(0,(+s.estoqueMin||0)+(extra[s.id]||0)-(+s.estoqueAtual||0));const novo=estR(falta-(feito[s.id]||0),3);if(!(novo>0.0005))return;const pesos=origDe(s,falta,novo);feito[s.id]=falta;
      estReceitaPara(s,novo).forEach(x=>{const c=DB.insumos[x.insumoId];if(!c||!(x.q>0))return;
        if(c.tipo==='preparado'&&c.estocavel){extra[c.id]=estR((extra[c.id]||0)+x.q,3);const oc=orig[c.id]||(orig[c.id]={});Object.entries(pesos).forEach(([k,w])=>{oc[k]=(oc[k]||0)+x.q*w;});prox.push(c);}
        else{const d=der[c.id]||(der[c.id]={q:0,det:[],por:{}});d.q=estR(d.q+x.q,3);d.det.push({sub:s,falta:novo,q:x.q});Object.entries(pesos).forEach(([k,w])=>{d.por[k]=(d.por[k]||0)+x.q*w;});}});});
    fila=prox;}
  return der;}
/* lista de compras: quanto do bruto vai para cada preparado (maior primeiro); a soma bate com o derivado */
function estDerivPor(x){const por=x.derivPor||{};return Object.entries(por).filter(([,q])=>q>0.0005).map(([id,q])=>({ins:DB.insumos[id],q})).filter(z=>z.ins).sort((a,b)=>b.q-a.q);}
function estDerivDetTxt(x){const l=estDerivPor(x);const u=uSym(x.uni);if(!l.length)return '';
  return `<details class="lc-deriv"><summary style="cursor:pointer;text-decoration:underline;text-underline-offset:2px">ver ${l.length===1?'o preparado':'os '+l.length+' preparados'}</summary><div style="padding:2px 0 2px 12px">${l.map(z=>`<div class="lc-deriv-i" style="display:flex;justify-content:space-between;gap:10px"><span>${esc(z.ins.nome)}</span><b style="white-space:nowrap">${estQ(z.q,u)}</b></div>`).join('')}</div></details>`;}

/* Posição e lista de compras: ideal e crítico de porcionado em porções */
function estIdealVal(x,k){const v=k==='min'?x.min:k==='alta'?x.minAlta:x.crit;if(!v)return '';return estEhPorc(x.ins)?estNPorc(x.ins,v):v;}
function estIdealSet(id,campo,v){if(!podeIdeal())return toast('Sem permissão para alterar o mínimo e o crítico. Peça ao administrador: Equipe → seu acesso → Alterar estoque mínimo e crítico');const ins=DB.insumos[id];if(!ins)return;const n=parseFloat(v)||0;ins[campo]=estEhPorc(ins)?opQtdUni(ins,n):n;finTouch();}
/* Posição: Mínimo e Crítico editados na tabela (#99). Reordenar a cada valor fazia a linha mudar de lugar e o próximo
   número cair em outro produto. Enquanto a pessoa edita, só a linha e os totais do topo se atualizam; a tabela volta a
   ordenar quando o foco sai dela (ou ao trocar filtro, ordenar, recarregar). */
let estPosAdiado=false,estPosSoTopo=false;
function estPosIdealMudou(el){estPosAdiado=true;
  const tr=el&&el.closest('tr'),id=tr&&tr.dataset.ins;
  if(id){const x=estoqueItens().find(y=>y.ins.id===id);const c=tr.querySelector('input[oninput*="estoqueCrit"]');
    if(x&&c){const red=x.crit>0&&x.atual<=x.crit;c.style.borderColor=red?'var(--red)':'';c.style.color=red?'var(--red)':'';c.style.fontWeight=red?'700':'';}}
  estPosSoTopo=true;try{viewEstoque();}catch(e){}finally{estPosSoTopo=false;}}
function estPosTrocaTopo(html){const t=document.createElement('template');t.innerHTML=html;const v=$('#view');if(!v)return;
  ['.kpi-grid','#estPosStatus'].forEach(sel=>{const novo=t.content.querySelector(sel),velho=v.querySelector(sel);if(novo&&velho)velho.replaceWith(novo);});
  try{kpiFit(v);}catch(e){}}
function estPosSaiu(ev){if(!estPosAdiado)return;const tb=document.getElementById('estoqueTbody');if(tb&&ev.relatedTarget&&tb.contains(ev.relatedTarget))return;
  // clique fora (ex.: no cabeçalho para ordenar): espera o clique terminar, para não sumir com o alvo dele
  const fim=()=>setTimeout(()=>{if(!estPosAdiado||current!=='estoque'||estoqueTab!=='contagem')return;const t=document.getElementById('estoqueTbody');if(t&&t.contains(document.activeElement))return;
    if(document.querySelector('#modalRoot .modal'))return;telaRedesenhar();},0);
  if(!estPosApertado)return fim();let ok=false;const uma=()=>{if(ok)return;ok=true;fim();};['pointerup','pointercancel'].forEach(t=>document.addEventListener(t,uma,{once:true,capture:true}));}
let estPosApertado=false;
document.addEventListener('pointerdown',()=>{estPosApertado=true;},true);
['pointerup','pointercancel'].forEach(t=>document.addEventListener(t,()=>{estPosApertado=false;},true));
function estAtualCel(x){return estEhPorc(x.ins)?estQP(x.ins,x.atual):estQ(x.atual)+prepUnPesoTxt(x.ins,x.atual);}   // Posição: "50 un (18 kg)" quando 1 un tem peso (#185)

/* contagem: porcionado contado em porções; busca e categoria filtram sem perder o que já foi digitado */
function estContSetP(id,v){const ins=DB.insumos[id];if(!ins)return;const s=((v==null?'':v)+'').trim();estContSet(id,s===''?'':String(opQtdUni(ins,parseFloat(s.replace(',','.'))||0)));}
function estContFiltrar(){const q=lmNorm(estContQ||'');const box=document.getElementById('ec_rows');if(!box)return;let n=0;let cab=null,cabVis=false;
  [...box.children].forEach(el=>{if(el.dataset.cab){if(cab)cab.style.display=cabVis?'':'none';cab=el;cabVis=false;return;}
    const ok=(!estContCat||el.dataset.c===estContCat)&&(!q||lmNorm(el.dataset.n||'').includes(q));el.style.display=ok?'':'none';if(ok){n++;cabVis=true;}});
  if(cab)cab.style.display=cabVis?'':'none';const t=document.getElementById('ec_n');if(t)t.textContent=n+' itens'+(estContCat?' em '+estContCat:'')+(q?' com "'+(estContQ||'')+'"':'');}
let estContQ='';

/* requisição: porcionado pedido e separado em porções */
function estReqQtdVal(x,i){return estEhPorc(i)?estNPorc(i,x.qtd):x.qtd;}
function estReqQtdIn(insumoId,v){const i=DB.insumos[insumoId];const n=parseFloat(v)||0;return estEhPorc(i)?String(opQtdUni(i,n)):String(n);}

/* ordem de produção e registro: busca do preparado e aviso de quantidade fora do comum (ex.: gramas digitadas no campo de porções) */
function opAddPorNome(id,nome){const n=lmNorm(nome);if(!n)return;const L=estSubprodutos();const com=L.filter(x=>lmNorm(x.nome).startsWith(n));const s=L.find(x=>lmNorm(x.nome)===n)||(com.length===1?com[0]:null);if(!s)return toast('Preparado não encontrado: escolha um da lista');opAddItem(id,s.id);}
/* "+ adicionar preparado" da ordem: mesma lista dos campos de produto (fica embaixo do campo), só preparados com estoque que ainda não estão na ordem */
function opSugAbrir(inp,id){const o=opAchar(id);if(!o)return;const ja=new Set((o.itens||[]).map(it=>it.subId));
  estSugAbrir(inp,false,sid=>{inp.value='';opAddItem(id,sid);setTimeout(()=>{const n=$('#op_add');if(n)n.focus();},0);},i=>i.tipo==='preparado'&&i.estocavel&&!ja.has(i.id));}
function opAddTecla(e,id){const lista=EST_SUG&&EST_SUG.inp===e.target&&EST_SUG.idx>=0;estSugTecla(e);if(e.key==='Enter'&&!lista){e.preventDefault();const v=e.target.value;estSugFechar();opAddPorNome(id,v);}}
/* campo Subproduto do Registrar produção: troca só quando escolhe na lista; ao sair sem escolher volta o nome do subproduto atual */
function estProdSubAbrir(inp){estSugAbrir(inp,false,sid=>{if(estProdDraft&&estProdDraft.subId===sid)return;estProdDraft=null;estProducaoModal(sid);},i=>i.tipo==='preparado'&&i.estocavel);}
function estProdSubSaiu(inp){estSugSaiu(inp);setTimeout(()=>{if(!inp.isConnected||document.activeElement===inp)return;const s=estProdDraft&&DB.insumos[estProdDraft.subId];if(s)inp.value=s.nome;},250);}
function opQtdAviso(sub,qtdUni){const lotes=(+qtdUni||0)/((+sub.rendimento)||1);const ideal=+sub.estoqueMin||0;
  if(lotes>60||(ideal>0&&qtdUni>ideal*20))return '<div class="gp-mini" style="color:var(--red);font-weight:600">Confira: '+fmtN(lotes,0)+' receitas ('+estQReqBase(qtdUni,sub)+'). O campo é em '+(prepPorcao(sub)?esc(prepPlural(prepPorcao(sub).nome,2)):uSym(sub.uni))+'.</div>';return '';}

/* lista de compras: porcionados abaixo do mínimo (não se compram, se produzem) e atalho para planejar a produção.
   Tabela compacta e recolhível (#128): produto · quanto falta em porções · equivalente na unidade do preparado. Aberta/fechada fica no aparelho (LC.porc). */
function lcProduzirHTML(items){const ps=items.filter(x=>x.produzir>0.0005).sort((a,b)=>a.nome.localeCompare(b.nome,'pt'));if(!ps.length)return '';
  const falta=x=>estEhPorc(x.ins)?estQP(x.ins,x.produzir,true):estQ(x.produzir,uSym(x.uni));
  const equiv=x=>estEhPorc(x.ins)?estQReqBase(x.produzir,x.ins):'—';
  return `<details class="card lc-det lc-porc no-print" style="margin-bottom:16px" ${LC.porc===false?'':'open'} ontoggle="lcDetToggle('porc',this)"><summary class="card-pad" style="padding-bottom:8px"><div class="lc-porc-head"><div style="min-width:0"><div class="ttl">Porcionados abaixo do mínimo <span class="gp-mini" style="display:inline">${ps.length}</span></div><div class="desc">Não se compram, se produzem. O bruto que eles usam já está somado na lista abaixo.</div></div>${pode('producao')?`<button class="btn btn-ghost btn-sm" onclick="event.preventDefault();event.stopPropagation();opNovaDoIdeal()">${UX_SVG(UX_P.gear)}Planejar a produção</button>`:''}</div></summary>
    <table class="lc-porc-tb"><thead><tr><th>Produto</th><th class="num">Falta</th><th class="num">Equivale a</th></tr></thead><tbody>${ps.map(x=>`<tr data-n="${esc(x.nome)}"><td>${esc(x.nome)}</td><td class="num"><b>${falta(x)}</b></td><td class="num">${equiv(x)}</td></tr>`).join('')}</tbody></table></details>`;}
function opNovaDoIdeal(){if(!pode('producao'))return toast('Seu acesso não permite planejar produção');const its=estoqueItens().filter(x=>x.produzir>0.0005);if(!its.length)return toast('Nenhum porcionado abaixo do mínimo');
  const o={id:uid(),data:hojeISO(),para:opArmPadrao(),status:'aberta',itens:its.map(x=>{let q=x.produzir;if(estEhPorc(x.ins))q=opQtdUni(x.ins,Math.ceil(prepPorcoesDe(x.ins,q)-0.0005));return {subId:x.ins.id,uni:x.ins.uni,qtdUni:estR(q,3),produzido:0,producoes:[]};}).filter(it=>it.qtdUni>0),obs:'Repor o mínimo dos porcionados',por:quemSou(),reqId:'',_novo:true};
  opRasc=o;opEditar(o.id);}
/* ---- lista suspensa (seleção simples ou múltipla) com busca e contagem: substitui fileiras de botões e selects longos ----
   mselHTML(id,{rot,ops:[{k,label,n,un,t,cor}],sel,multi,cb,todos,nTodos,semTodos,sm,buscaPh,tituloLista})
   cb = nome de função global (ou função) que recebe a chave escolhida (simples; '' = todas) ou a lista (múltipla). */
const MSEL={};let MSEL_AB=null;
const ICO_CHK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const ICO_SETA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
function mselLab(c,k){const o=(c.ops||[]).find(x=>x.k===k);return o?(o.label!=null?o.label:o.k):k;}
function mselHTML(id,cfg){const c=Object.assign({multi:false,todos:'Todas',ops:[]},cfg);if(c.sel==null)c.sel=c.multi?[]:'';MSEL[id]=c;
  const sel=c.multi?(c.sel||[]):(c.sel!==''&&c.sel!=null?[c.sel]:[]);
  const v=c.valor!=null?c.valor:!sel.length?c.todos:sel.length===1?mselLab(c,sel[0]):mselLab(c,sel[0])+', '+mselLab(c,sel[1])+(sel.length>2?' +'+(sel.length-2):'');   /* c.valor: o botão mostra um texto próprio (navegador de período) */
  return `<div class="msel no-print${c.sm?' sm':''}" id="${id}"${c.style?` style="${c.style}"`:''}><button type="button" class="msel-btn${sel.length&&!c.semTodos?' tem':''}" onclick="mselAbrir('${id}')" aria-haspopup="listbox" title="${esc(sel.map(k=>mselLab(c,k)).join(', '))}">${c.rot?`<span class="k">${esc(c.rot)}:</span>`:''}<span class="v">${esc(v)}</span>${c.multi&&sel.length?`<span class="q">${sel.length}</span>`:''}${ICO_SETA}</button><div class="msel-bg"></div><div class="msel-pop" role="listbox"${c.multi?' aria-multiselectable="true"':''}></div></div>`;}
function mselAbrir(id){const dd=document.getElementById(id);const c=MSEL[id];if(!dd||!c)return;const ja=dd.classList.contains('open');mselFechar();if(ja)return;
  MSEL_AB={id,sel:(c.multi?(c.sel||[]):(c.sel!==''&&c.sel!=null?[c.sel]:[])).slice(),q:''};dd.classList.add('open');mselRender(true);
  const pop=dd.querySelector('.msel-pop');pop.style.left='';pop.style.right='';pop.style.top='';pop.style.bottom='';if(!ehMobile()){const r=dd.getBoundingClientRect();if(r.left+Math.min(340,innerWidth-32)>innerWidth-12){pop.style.left='auto';pop.style.right='0';}
    if(dd.closest('.pg-lat')){const h=pop.offsetHeight+14;if(r.bottom+h>innerHeight&&r.top>h){pop.style.top='auto';pop.style.bottom='calc(100% + 6px)';}}}   /* lateral de filtros (#483): sem espaço embaixo, a lista abre para cima */
  setTimeout(()=>{document.addEventListener('mousedown',mselFora);window.addEventListener('keydown',mselTecla,true);const i=document.getElementById(id+'Q');if(i&&!ehMobile())i.focus();},0);}
function mselFechar(){if(!MSEL_AB)return;const dd=document.getElementById(MSEL_AB.id);if(dd)dd.classList.remove('open');MSEL_AB=null;document.removeEventListener('mousedown',mselFora);window.removeEventListener('keydown',mselTecla,true);}
function mselFora(e){if(!MSEL_AB)return;const dd=document.getElementById(MSEL_AB.id);if(!dd||!dd.contains(e.target)||(e.target.classList&&e.target.classList.contains('msel-bg')))mselFechar();}
function mselTecla(e){if(!MSEL_AB)return;const c=MSEL[MSEL_AB.id];
  if(e.key==='Escape'){e.stopPropagation();e.preventDefault();mselFechar();}
  else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(c.multi)mselAplicar();else{const p=document.querySelector('#'+MSEL_AB.id+' .msel-it[data-k]');if(p)mselEscolher(p.dataset.k);}}}
function mselRender(tudo){if(!MSEL_AB)return;const id=MSEL_AB.id,c=MSEL[id];const dd=document.getElementById(id);if(!dd)return;const pop=dd.querySelector('.msel-pop');
  const q=lmNorm(MSEL_AB.q||'');const vis=c.ops.filter(o=>!q||lmNorm(o.label!=null?o.label:o.k).includes(q));const busca=c.ops.length>7&&!c.semBusca;
  const meta=o=>(o.n!=null?`<b>${o.n}</b>${o.un?' '+esc(o.un):''}`:'')+(o.t!=null?(o.n!=null?' · ':'')+fmtBRL(o.t):'');
  const it=o=>{const on=MSEL_AB.sel.includes(o.k);const lab=o.label!=null?o.label:o.k;return `<div class="msel-it${on?' on':''}${c.multi?'':' um'}" role="option" aria-selected="${on}" data-k="${esc(o.k)}" onclick="${c.multi?'mselToggle':'mselEscolher'}(this.dataset.k)">${c.multi?`<span class="bx">${ICO_CHK}</span>`:''}<span class="n"${o.cor?` style="color:${o.cor}"`:''} title="${esc(lab)}">${esc(lab)}</span><span class="m">${meta(o)}</span>${c.multi?'':`<span class="ck">${ICO_CHK}</span>`}</div>`;};
  const todos=(!c.multi&&!c.semTodos&&!q)?`<div class="msel-it um todos${!MSEL_AB.sel.length?' on':''}" role="option" onclick="mselEscolher('')"><span class="n">${esc(c.todos)}</span><span class="m">${c.nTodos!=null?'<b>'+c.nTodos+'</b>'+(c.unTodos?' '+esc(c.unTodos):''):''}</span><span class="ck">${ICO_CHK}</span></div>`:'';
  const lista=(todos+vis.map(it).join(''))||`<div class="msel-vazio">Nenhum resultado para "${esc(MSEL_AB.q)}"</div>`;
  if(tudo)pop.innerHTML=`${(busca||c.multi)?`<div class="msel-head">${c.multi?'<div class="t"></div>':''}${busca?`<input id="${id}Q" placeholder="${esc(c.buscaPh||'Buscar…')}" autocomplete="off" oninput="MSEL_AB.q=this.value;mselRender()">`:''}</div>`:''}<div class="msel-list"></div>${c.multi?`<div class="msel-foot"><span class="s"></span><button class="btn btn-primary btn-sm" onclick="mselAplicar()">Aplicar</button></div>`:''}`;
  pop.querySelector('.msel-list').innerHTML=lista;
  if(c.multi){const n=MSEL_AB.sel.length;pop.querySelector('.msel-foot .s').textContent=n?n+(n===1?' selecionado':' selecionados'):'Nenhum marcado = todos';const t=pop.querySelector('.msel-head .t');if(t)t.innerHTML=`<span>${esc(c.tituloLista||c.rot||'')}</span>${n?`<a onclick="MSEL_AB.sel=[];mselRender()">Limpar</a>`:`<a onclick="mselVisiveis()">Marcar os visíveis</a>`}`;}}
function mselToggle(k){if(!MSEL_AB)return;const i=MSEL_AB.sel.indexOf(k);if(i>=0)MSEL_AB.sel.splice(i,1);else MSEL_AB.sel.push(k);mselRender();}
function mselVisiveis(){if(!MSEL_AB)return;const c=MSEL[MSEL_AB.id];const q=lmNorm(MSEL_AB.q||'');c.ops.filter(o=>!q||lmNorm(o.label!=null?o.label:o.k).includes(q)).forEach(o=>{if(!MSEL_AB.sel.includes(o.k))MSEL_AB.sel.push(o.k);});mselRender();}
function mselEscolher(k){if(!MSEL_AB)return;const id=MSEL_AB.id;mselFechar();mselChama(id,k);}
function mselAplicar(){if(!MSEL_AB)return;const id=MSEL_AB.id;const sel=MSEL_AB.sel.slice();mselFechar();mselChama(id,sel);}
function mselChama(id,v){const c=MSEL[id];if(!c)return;c.sel=v;try{(typeof c.cb==='function'?c.cb:window[c.cb])(v);}catch(e){console.error(e);}
  const el=document.getElementById(id);if(el&&el.isConnected&&MSEL[id]===c)el.outerHTML=mselHTML(id,c);}   // tela que não redesenha: atualiza só o botão
/* Lista de Compras: só alguns fornecedores ou categorias */
function lcDdHTML(rotPlural,opcoes){const sing=rotPlural.toLowerCase().replace(/es$|s$/,'');return mselHTML('lcDd',{rot:rotPlural,multi:true,sel:(LC.sel||[]).slice(),ops:opcoes.map(o=>({k:o.k,n:o.n,un:o.n===1?'item':'itens',t:podeVerValores()?o.t:null})),todos:/^fornec/i.test(rotPlural)?'Todos':'Todas',cb:'lcSelAplicar',tituloLista:rotPlural+' desta compra',buscaPh:'Buscar '+sing+'…'});}
function lcSelAplicar(sel){LC.sel=sel;try{localStorage.setItem('flow_lc',lcGuardavel());}catch(e){}viewEstoque();}
/* chamadas das outras telas */
function insCatSet(v){insumoFiltro=v||'Todos';viewInsumos();}
function estCatSet(v){estoqueFiltro=v||'Todos';viewEstoque();}
function fichaCatSet(v){fichaFiltro=v||'Todas';viewFichas();}
function histFornSet(v){estHist.forn=v||'';viewEstoque();}
function ecCatSet(v){estContCat=v||'';estContFiltrar();}
function ffGrupoSet(v){finFSet('grupo',v);}
function ffFormaSet(v){finFSet('forma',v);}
function ffSubSet(v){finFSet('sub',v);}
function ffFornSet(v){finFSet('fornecedor',v);}
function chkSelSet(v){chkSel=v;viewChecklists();}
function cargoSelSet(v){cargoSel=v;cargoEdit=false;viewCargos();}
function popSelSet(v){popSel=v;popEdit=false;viewPops();}
/* busca para listas que ainda não tinham: aparece quando a lista é grande */
function buscaLista(ph,alvo,modo,style){return `<input class="input no-print" data-fixa="busca-lista" placeholder="🔎 ${esc(ph)}" style="max-width:280px;${style||''}" oninput="${modo==='filhos'?'estFiltrarFilhos':'filtrarLinhas'}(this,'${alvo}')">`;}
function lcCompradosHTML(lista){if(!lista||!lista.length)return '';const pc=pode('compras');
  return `<div class="card lc-card no-print lc-comprados" style="margin-bottom:16px;border-left:3px solid var(--navy)"><div class="card-pad" style="padding-bottom:6px"><div class="ttl">${lista.length} comprado${lista.length>1?'s':''} aguardando chegada</div><div class="desc">Já comprados: não entram nos itens para comprar. A marca sai sozinha quando a nota ou a entrada for lançada.</div></div>
  <table style="width:100%"><tbody>${lista.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(x=>{const c=x.ins.compra;return `<tr data-n="${esc(x.nome)}"><td style="padding:8px 16px;border-top:1px solid var(--line)"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap"><div style="min-width:0"><b>${esc(x.nome)}</b>${estCompraTagHTML(x.ins)}</div><div style="font-size:12px;color:var(--muted);text-align:right">${c.qtd>0?estQ(c.qtd,uSym(x.uni)):''}${c.fornecedor?(c.qtd>0?' · ':'')+esc(c.fornecedor):''}${pc?`<div><a class="gp-link" style="font-size:12px" onclick="estCompraModal('${x.ins.id}')">editar</a></div>`:''}</div></div></td></tr>`;}).join('')}</tbody></table></div>`;}
function lcFiltrar(v){LC_Q=v||'';const q=lmNorm(LC_Q);if(q)document.querySelectorAll('details.lc-det').forEach(d=>{if(!d.open){d.dataset.busca='1';d.open=true;}});document.querySelectorAll('.lc-card').forEach(card=>{let vis=0;card.querySelectorAll('tbody tr').forEach(tr=>{const ok=!q||lmNorm((tr.dataset.n||tr.textContent)+' '+(tr.dataset.busca||'')).includes(q);tr.style.display=ok?'':'none';if(ok)vis++;});card.style.display=vis?'':'none';});lcBuscaOutras(q);}
/* busca na Lista: o produto que está em outra subaba (Em espera, Não vou comprar…) aparece como "Também em: …", com link */
let _lcSubNomes=null;
function lcBuscaOutras(q){const el=document.getElementById('lcBuscaOutras');if(!el)return;const N=_lcSubNomes;if(!q||!N){el.innerHTML='';return;}
  const out=Object.keys(N._rot||{}).filter(k=>k!==N._atual).map(k=>[k,(N[k]||[]).filter(n=>lmNorm(n).includes(q)).length]).filter(([,n])=>n);
  el.innerHTML=out.length?'Também em: '+out.map(([k,n])=>`<a class="gp-link" onclick="lcSet('sub','${k}')">${esc(N._rot[k])} (${n})</a>`).join(' · '):'';}
let LC_Q='';
/* ===== LISTA DE COMPRAS: decisão de quem compra (30/11/2026) =====
   O crítico é o ponto de pedido: no crítico entra sozinho. Entre o crítico e o ideal o produto fica no bloco "pode esperar",
   e a pessoa decide se inclui agora. "+ Adicionar produto" põe qualquer produto na compra (reserva grande, evento).
   "Não vou comprar" tira da lista, do total e da impressão.
   ins.lcIncluir = {qtd, obs, manual, em, por}: sai quando a mercadoria entra (nota ou entrada) ou em "Tirar da compra".
   ins.lcPular   = {saldo, critico, em, por}: vale enquanto o saldo não sobe acima de `saldo` e o produto não cai no
   crítico (se não estava nele ao marcar); fora disso a marca cai sozinha. Sai também quando a mercadoria entra.
   As duas ficam no produto, então valem para todos os aparelhos. */
function lcPuladoValido(i,atual,crit){const p=i.lcPular;if(!p||typeof p!=='object')return false;
  const ok=!(atual>(+p.saldo||0)+0.0005)&&!(crit>0&&atual<=crit&&!p.critico);if(!ok)delete i.lcPular;return ok;}
/* dia (AAAA-MM-DD, no fuso do aparelho, como hojeISO) de um carimbo 'em' gravado com toISOString (UTC). Cortar o texto UTC
   dava o dia seguinte depois das 21 h em Brasília, e a nota lançada no mesmo dia parecia anterior à marca (#164). */
function diaLocalDe(em){const s=String(em||'');if(!s||/^\d{4}-\d{2}-\d{2}$/.test(s))return s;const d=new Date(s);if(isNaN(d))return s.slice(0,10);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
/* entrou mercadoria do produto: as decisões da lista valem até aqui. `nv` = a nota que trouxe a entrada (sem nota, entrada manual: sempre vale);
   nota com data anterior à decisão e lançada antes dela é nota antiga sendo editada e não mexe nela (estNotaAntesDe) */
function lcChegou(ins,nv){if(!ins)return false;let m=false;['lcIncluir','lcPular'].forEach(k=>{const v=ins[k];if(!v)return;if(nv&&estNotaAntesDe(nv,v.em))return;delete ins[k];m=true;});return m;}
function lcPodeMexer(){if(!pode('compras')){toast('Seu acesso não permite mexer na lista de compras');return false;}return true;}
function lcItem(id){return estoqueItens(estAltaLigada()).find(y=>y.ins.id===id);}
function lcQuemQuando(v){if(!v)return '';const d=estCompraDiaMes(v);return (v.por?' por '+esc(v.por):'')+(d?' em '+d:'');}   // ' por Fulano em 30/11' (HTML)
function lcIncluir(id){if(!lcPodeMexer())return;const ins=DB.insumos[id];const x=lcItem(id);if(!ins||!x)return;const q=+x.qtdPedir>0?+x.qtdPedir:+x.sugerido||0;
  ins.lcIncluir={qtd:estR(q,3),em:new Date().toISOString(),por:quemSou()};delete ins.lcPular;save();viewEstoque();toast(ins.nome+': incluído na compra');}
function lcTirar(id){if(!lcPodeMexer())return;const ins=DB.insumos[id];if(!ins||!ins.lcIncluir)return;delete ins.lcIncluir;save();viewEstoque();
  const x=lcItem(id);toast(ins.nome+(x&&x.naLista?': volta para a quantidade sugerida':x&&x.espera?': voltou para "pode esperar"':': saiu da compra'));}
function lcPular(id,ok){if(!lcPodeMexer())return;const ins=DB.insumos[id];const x=lcItem(id);if(!ins||!x)return;
  if(!ok&&x.crit>0&&x.atual<=x.crit)return uxConfirma({titulo:'Está no crítico',texto:esc(ins.nome)+' já chegou no ponto de pedido ('+esc(estQ(x.atual,uSym(x.uni)))+', crítico '+esc(estQ(x.crit))+'). Tirar da compra mesmo assim?',sim:'Não vou comprar',nao:'Cancelar'},()=>lcPular(id,true));
  ins.lcPular={saldo:estR(x.atual,3),critico:!!(x.crit>0&&x.atual<=x.crit),em:new Date().toISOString(),por:quemSou()};delete ins.lcIncluir;save();viewEstoque();
  toast(ins.nome+': fora da compra. Para voltar, veja "não vai comprar" no fim da lista');}
function lcVoltar(id){if(!lcPodeMexer())return;const ins=DB.insumos[id];if(!ins)return;delete ins.lcPular;save();viewEstoque();toast(ins.nome+': voltou para a lista');}
function lcQtdSet(id,v){const ins=DB.insumos[id];if(!ins||!ins.lcIncluir)return;const q=parseFloat(String(v).replace(',','.'));ins.lcIncluir.qtd=q>0?estR(q,3):0;finTouch();}
/* "Mostrar todos" (#97): lista de pedido por fornecedor. Cada produto comprado aparece com a quantidade a pedir já preenchida
   (a sugestão para quem está na lista; 0 para os outros). Maior que 0 = vai ser comprado: entra no total, na impressão e em "Itens a comprar".
   Num produto que o Flow não sugeriu, a quantidade vira a marca ins.lcIncluir (a mesma do "+ Incluir"), que cai sozinha quando a nota ou a
   entrada do produto é lançada (lcChegou). Voltar a 0 tira a marca. Digitar não redesenha a tela: lcTodosRefresh só refaz os totais. */
function lcQtdTela(x){return x.naLista?Math.max(0,+x.qtdPedir||0):0;}
function lcNivel(x){return (x.crit>0&&x.atual<=x.crit)?0:(x.necessidade>0.0005||x.atual<x.min)?1:2;}   // 0 no crítico · 1 abaixo do mínimo · 2 acima
function lcTodosSet(on){LC.todos=!!on;try{localStorage.setItem('flow_lc',lcGuardavel());}catch(e){}viewEstoque();}
function lcTodosQtd(id,el){const ins=DB.insumos[id];const x=ins&&lcItem(id);if(!x)return;
  const q=Math.max(0,parseFloat(String(el.value).replace(',','.'))||0);const sug=x.comprar&&!x.pulado;
  if(!sug&&!x.incluido&&!pode('compras')){el.value=0;return toast('Seu acesso não permite incluir na compra');}
  if(q>0){if(sug&&!ins.lcIncluir)ins.qtdPedir=el.value;else{ins.lcIncluir=Object.assign(ins.lcIncluir&&typeof ins.lcIncluir==='object'?ins.lcIncluir:{em:new Date().toISOString(),por:quemSou()},{qtd:estR(q,3)});delete ins.lcPular;}}
  else if(sug){if(ins.lcIncluir)ins.lcIncluir.qtd=0;ins.qtdPedir='0';}
  else delete ins.lcIncluir;
  finTouch();lcTodosRefresh();}
function lcTodosRefresh(){const V=podeVerValores();let n=0,tot=0;const q=tr=>{const i=tr.querySelector('input.lc-q');return i?Math.max(0,parseFloat(String(i.value).replace(',','.'))||0):0;};
  document.querySelectorAll('#view .lc-ped-card').forEach(card=>{let sub=0,nc=0;card.querySelectorAll('tbody tr[data-id]').forEach(tr=>{const v=q(tr),c=+tr.dataset.custo||0;
      tr.classList.toggle('no-print',!(v>0));tr.classList.toggle('lc-sim',v>0);const p=tr.querySelector('.lc-qp');if(p)p.textContent=fmtN(v,v%1?2:0);
      const t=tr.querySelector('.lc-tot');if(t)t.textContent=v>0?fmtBRL(c*v):'—';if(v>0){nc++;sub+=c*v;}});
    card.classList.toggle('no-print',!nc);const s=card.querySelector('.lc-sub');if(s)s.textContent=V?fmtBRL(sub):nc+' de '+card.querySelectorAll('tbody tr[data-id]').length;n+=nc;tot+=sub;});
  const e=$('#lcTodosN');if(e)e.textContent=n;document.querySelectorAll('#view .lc-total').forEach(el=>el.textContent=fmtBRL(tot));}
/* ===== LISTA DE COMPRAS: pedido por fornecedor (#217) =====
   Cada fornecedor (ou categoria) é um pedido: uma linha por produto, com a barra do estoque (atual × mínimo), a quantidade a
   pedir (o único campo da linha), o preço e o total. O resto sai da linha: trocar fornecedor, ver os preparados, marcar como
   comprado e "não vou comprar" ficam no menu da linha (lcAcoes); várias de uma vez, pelas caixas e pela barra de baixo
   (LC_LOTE_SEL → lcLoteAplicar / lcPularLote). "Mostrar todos" (#97) usa a mesma linha, com 0 em quem não precisa.
   Digitar a quantidade não redesenha a tela: lcTodosQtd grava e lcTodosRefresh só refaz os totais. */
let LC_LOTE_SEL=[];
function lcLoteForn(x){return x.fornecedor||'Sem fornecedor';}
function lcLoteAplicar(){if(!lcPodeMexer())return;const ids=LC_LOTE_SEL.filter(id=>DB.insumos[id]&&!estCompraAtiva(DB.insumos[id]));if(!ids.length)return toast('Marque pelo menos um item');
  const em=new Date().toISOString(),por=quemSou();
  ids.forEach(id=>{const ins=DB.insumos[id];const x=lcItem(id);const f=x?lcLoteForn(x):insFornAtual(ins);
    ins.compra={status:'comprado',qtd:0,fornecedor:f==='Sem fornecedor'?'':f,previsao:'',em,por};});
  LC_LOTE_SEL=[];save();viewEstoque();toast(ids.length+(ids.length>1?' itens marcados':' item marcado')+' como comprado, aguardando chegada');}
function lcPularLote(ok){if(!lcPodeMexer())return;const its=LC_LOTE_SEL.map(lcItem).filter(x=>x&&x.naLista);if(!its.length)return toast('Marque pelo menos um item da lista');
  const crit=its.filter(x=>x.crit>0&&x.atual<=x.crit);
  if(!ok&&crit.length)return uxConfirma({titulo:crit.length===1?'1 item está no crítico':crit.length+' itens estão no crítico',texto:esc(crit.map(x=>x.ins.nome).join(', '))+(crit.length===1?' já chegou':' já chegaram')+' no ponto de pedido. Tirar da compra mesmo assim?',sim:'Não vou comprar',nao:'Cancelar'},()=>lcPularLote(true));
  const em=new Date().toISOString(),por=quemSou();
  its.forEach(x=>{x.ins.lcPular={saldo:estR(x.atual,3),critico:!!(x.crit>0&&x.atual<=x.crit),em,por};delete x.ins.lcIncluir;});
  LC_LOTE_SEL=[];save();viewEstoque();toast(its.length+(its.length>1?' itens saíram':' item saiu')+' da compra e '+(its.length>1?'estão':'está')+' em Não vou comprar');}
function lcSelMarca(id,on){const i=LC_LOTE_SEL.indexOf(id);if(on&&i<0)LC_LOTE_SEL.push(id);if(!on&&i>=0)LC_LOTE_SEL.splice(i,1);lcSelBarRefresh();}
function lcSelGrupo(cb){const card=cb.closest('.lc-ped-card');if(!card)return;const on=cb.checked;/* lê antes do laço: lcSelMarca→lcSelBarRefresh religa a caixa do fornecedor a cada item e ela deixaria de valer */card.querySelectorAll('tbody tr[data-id]').forEach(tr=>{if(tr.style.display==='none')return;const c=tr.querySelector('input.lc-ck');if(c&&!c.disabled){c.checked=on;lcSelMarca(tr.dataset.id,on);}});}
function lcSelLimpar(){LC_LOTE_SEL=[];document.querySelectorAll('#view input.lc-ck,#view input.lc-ck-all').forEach(c=>{c.checked=false;c.indeterminate=false;});lcSelBarRefresh();}
function lcSelBarRefresh(){const b=$('#lcSelBar');
  document.querySelectorAll('#view tr[data-id]').forEach(tr=>tr.classList.toggle('lc-sel',LC_LOTE_SEL.includes(tr.dataset.id)));
  document.querySelectorAll('#view .lc-ped-card').forEach(card=>{const cs=[...card.querySelectorAll('input.lc-ck')];const a=card.querySelector('input.lc-ck-all');if(!a)return;const on=cs.filter(c=>c.checked).length;a.checked=!!on&&on===cs.length;a.indeterminate=on>0&&on<cs.length;});
  if(!b)return;const trs=LC_LOTE_SEL.map(id=>document.querySelector(`#view tr[data-id="${id}"]`)).filter(Boolean);const n=trs.length;b.hidden=!n;
  let t=0;trs.forEach(tr=>{const i=tr.querySelector('input.lc-q');t+=(+tr.dataset.custo||0)*Math.max(0,parseFloat(String(i&&i.value||0).replace(',','.'))||0);});
  const e=$('#lcSelN');if(e)e.innerHTML=`<b>${n} ${n===1?'item':'itens'}</b>${podeVerValores()?` <span class="lc-selbar-v">${fmtBRL(t)}</span>`:''}`;}
function lcOpcoesHTML(){const t=!!LC.todos,c=estMostraCrit(),al=estAltaLigada();
  const it=(on,txt,js,cls,dica)=>`<button type="button" class="btn ${cls}${on?' on':''}" role="menuitemcheckbox" aria-checked="${on}" title="${dica}" onclick="${js}"><span class="lc-opc-ck">${on?UX_SVG(UX_P.check):''}</span>${txt}</button>`;
  return `<div class="dd lc-opcoes"><button type="button" class="btn btn-ghost lc-opcoes-bt" aria-haspopup="true" onclick="ddToggle(this)">${UX_SVG(UX_P.sliders)}Opções</button><div class="dd-menu" onclick="ddFechar()">
    ${it(t,'Mostrar todos os produtos',`lcTodosSet(${!t})`,'lc-todos-op','Todos os produtos de cada fornecedor, com a quantidade a pedir editável. Quem não precisa aparece com 0.')}
    ${it(c,'Mostrar o crítico',`estCritSet(${!c})`,'est-crit-bt','O ponto de pedido: com crítico, o produto só entra na lista ao chegar nele. A escolha fica neste aparelho.')}
    ${pode('compras')?it(al,'Calcular pela alta temporada',`estAltaSet(${!al})`,'lc-alta-op','Usa o mínimo de alta temporada dos produtos que têm um. Vale para todos do restaurante.'):''}</div></div>`;}
function lcLinhaHTML(x,o){const id=x.ins.id,u=uSym(x.uni),q=lcQtdTela(x),pode1=o.pc||x.naLista,emb=insEmb(x.ins),nv=lcNivel(x),inc=x.incluido&&x.ins.lcIncluir;
  const selos=(nv===0?'<span class="lc-nv lc-nv0">no crítico</span>':o.TODOS&&nv===1?'<span class="lc-nv lc-nv1">abaixo do mínimo</span>':'')
    +(inc?`<span class="lc-nv lc-nv-inc" title="${inc.manual?'Adicionado':'Incluído'} à compra${inc.por?' por '+esc(inc.por):''}${estCompraDiaMes(inc)?' em '+estCompraDiaMes(inc):''}">${inc.manual?'Adicionado':'Incluído'}</span>`:'');
  const der=x.derivado>0?estDerivPor(x):[];
  const meta=[der.length?`<span class="lc-meta-i" title="${esc(der.map(z=>z.ins.nome+': '+estQ(z.q,u)).join('\n'))}">${UX_SVG(UX_P.info)}inclui ${estQ(x.derivado,u)} para ${der.length===1?'1 preparado':der.length+' preparados'}</span>`:'',
    x.prazoRep?`<span class="lc-meta-i">${UX_SVG(UX_P.clock)}entrega em ${x.prazoRep} dia${x.prazoRep>1?'s':''}</span>`:'',
    inc&&inc.obs?`<span class="lc-meta-i">${esc(inc.obs)}</span>`:''].filter(Boolean).join('');
  const min=+x.min||0,pct=min>0?Math.max(0,Math.min(1,x.atual/min)):1,cor=nv===0?'var(--red)':nv===1?'var(--amber)':'var(--navy)';
  const qn=v=>fmtN(v,v%1?2:0);
  const crit=o.CR&&x.crit>0&&min>0?`<i class="lc-barra-crit" style="left:${Math.min(100,x.crit/min*100).toFixed(1)}%" title="Crítico ${estQ(x.crit,u)}"></i>`:'';
  const est=`<div class="lc-est"><div class="lc-barra" role="img" aria-label="Estoque ${esc(estQ(x.atual,u))}, mínimo ${esc(estQ(min,u))}"><span style="width:${(pct*100).toFixed(1)}%;background:${cor}"></span>${crit}</div>
    <div class="lc-est-t"><b>${qn(x.atual)}</b> de ${min>0?qn(min):'—'} ${u}${o.CR&&x.crit>0?` <span class="lc-crit-t">crítico ${qn(x.crit)}</span>`:''}</div></div>`;
  const dica=x.naLista&&emb&&Math.abs(x.sugerido-x.necessidade)>0.0005?`<div class="lc-hint" title="Faltam ${qn(x.necessidade)} ${u}; arredondado para ${esc(emb.nome)} de ${fmtN(emb.qtd)}">${esc(emb.nome)} de ${fmtN(emb.qtd)}</div>`
    :(!x.naLista&&x.sugerido>0.0005?`<div class="lc-hint" title="Quanto falta para chegar ao mínimo (arredondado pela embalagem)">mínimo pede ${qn(x.sugerido)}</div>`:'');
  const cod=insCod(x.ins);
  return `<tr data-n="${esc(x.nome)}" data-id="${id}"${cod?` data-busca="${esc(cod)}"`:''}${o.V?` data-custo="${x.custo}"`:''} class="${q>0?'lc-sim':'no-print'}${LC_LOTE_SEL.includes(id)?' lc-sel':''}">
    ${o.pc?`<td class="c-cb no-print"><input type="checkbox" class="lc-ck" aria-label="Selecionar ${esc(x.nome)}"${LC_LOTE_SEL.includes(id)?' checked':''} onchange="lcSelMarca('${id}',this.checked)"></td>`:''}
    <td class="c-nome"><div class="lc-nome"><b>${esc(x.nome)}</b>${cod?`<span class="lc-cod">cód. ${esc(cod)}</span>`:''}${selos}</div>${meta?`<div class="lc-meta">${meta}</div>`:''}</td>
    <td class="c-est">${est}</td>
    <td class="c-ped num"><span class="lc-qbox no-print"><input class="input lc-q" type="number" inputmode="decimal" min="0" step="any" value="${q>0?estR(q,3):0}" aria-label="Quantidade a pedir de ${esc(x.nome)}"${pode1?'':' disabled title="Seu acesso não permite incluir na compra"'} onfocus="this.select()" oninput="lcTodosQtd('${id}',this)"><span class="lc-qu">${u}</span></span><span class="print-only lc-qp">${qn(q)}</span><span class="print-only"> ${u}</span>${dica}</td>
    ${o.V?`<td class="c-preco num">${fmtBRL(x.custo)}<span class="lc-por">/${u}</span></td><td class="c-tot num"><b class="lc-tot">${q>0?fmtBRL(x.custo*q):'—'}</b></td>`:''}
    <td class="c-mais no-print"><button type="button" class="lc-mais-bt" aria-label="Ações de ${esc(x.nome)}" title="Trocar fornecedor, ver os preparados, marcar como comprado…" onclick="lcAcoes('${id}')">${UX_SVG(UX_P.dots)}</button></td></tr>`;}
/* ===== LISTA DE COMPRAS EM PLANILHA (pedido de cliente, jan/2027) =====
   "⬇ Planilha" baixa o mesmo que a impressão mostra: os itens com quantidade da subaba Comprar, com o filtro de fornecedor ou
   categoria e a busca que estão na tela. Lê da tela (lcPlanilhaLinhas) porque a quantidade digitada não redesenha a lista.
   Colunas: Código (ins.codigo, como texto), Produto, Quantidade, Unidade, Fornecedor, Categoria e, para quem vê valores,
   Preço e Total. É o arquivo que o sistema de compras ou de cotação do restaurante importa. */
function lcPlanilhaLinhas(){const out=[];document.querySelectorAll('#view .lc-ped-card').forEach(card=>{if(card.style.display==='none')return;
    card.querySelectorAll('tbody tr[data-id]').forEach(tr=>{if(tr.style.display==='none')return;const i=tr.querySelector('input.lc-q');const q=i?Math.max(0,parseFloat(String(i.value).replace(',','.'))||0):0;
      const u=tr.querySelector('.lc-qu');if(q>0)out.push({id:tr.dataset.id,q,uni:u?u.textContent.trim():'',custo:+tr.dataset.custo||0});});});return out;}
function lcPlanilhaAOA(linhas,V){const cab=['Código','Produto','Quantidade','Unidade','Fornecedor','Categoria'];if(V)cab.push('Preço','Total');
  return [cab,...(linhas||[]).map(l=>{const ins=DB.insumos[l.id]||{};const f=insFornAtual(ins);
    const r=[insCod(ins),ins.nome||'',estR(l.q,3),l.uni||uSym(ins.uni),f==='Sem fornecedor'?'':f,ins.sub||ins.cat||''];if(V)r.push(Math.round((+l.custo||0)*10000)/10000,Math.round((+l.custo||0)*l.q*100)/100);return r;})];}
function lcPlanilhaCSV(aoa){return aoa.map(r=>r.map(c=>{let s=(typeof c==='number')?String(c).replace('.',','):String(c);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}).join(';')).join('\r\n');}
async function lcPlanilha(fmt){const v=LC.visao;if(v==='funil'||(LC.sub&&LC.sub!=='comprar')||LC_CRIT){LC.visao='pedido';LC.sub='comprar';LC_CRIT=false;viewEstoque();}
  const linhas=lcPlanilhaLinhas();if(v==='funil'){LC.visao=v;viewEstoque();}
  if(!linhas.length)return toast('Nada para baixar: nenhum item com quantidade na lista');
  const V=podeVerValores(),aoa=lcPlanilhaAOA(linhas,V),arq='lista-de-compras-'+hojeISO();
  if(fmt==='csv'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+lcPlanilhaCSV(aoa)],{type:'text/csv;charset=utf-8'}));a.download=arq+'.csv';a.click();}
  else{try{const X=await loadXLSX();const ws=X.utils.aoa_to_sheet(aoa);ws['!cols']=[{wch:14},{wch:34},{wch:12},{wch:9},{wch:24},{wch:20},{wch:12},{wch:12}];const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,'Lista de Compras');X.writeFile(wb,arq+'.xlsx');}
    catch(e){return toast('Não foi possível gerar o Excel. Tente CSV.');}}
  const sem=linhas.filter(l=>!insCod(DB.insumos[l.id])).length;
  toast('Lista baixada: '+linhas.length+(linhas.length===1?' item':' itens')+(sem&&sem<linhas.length?' · '+sem+' sem código':''),5000);}
function lcPedidoHTML(o){const {forns,byForn,filtrada,totalFiltro,AG,lcOps,TODOS}=o;const V=podeVerValores(),CR=estMostraCrit(),pc=pode('compras');
  const nCom=filtrada.filter(x=>lcQtdTela(x)>0).length;
  const tools=`<div class="card card-pad no-print lc-tools" data-fixa="lista-compras" data-fixa-n="${(LC.sel||[]).length?1:0}">
    <div class="lc-tools-top"><div class="lc-resumo">${TODOS?`<b id="lcTodosN">${nCom}</b> de ${filtrada.length} produtos com quantidade`:`<b id="lcTodosN">${nCom}</b> ${nCom===1?'item':'itens'} para comprar`}</div>${V?`<div class="lc-resumo-tot">Total <b class="lc-total">${fmtBRL(totalFiltro)}</b></div>`:''}</div>
    <div class="lc-bar" data-fixa-de>
      <label class="lc-busca" data-fixa-busca>${UX_SVG(UX_P.busca)}<input class="input" id="lcBusca" value="${esc(LC_Q)}" placeholder="Buscar produto" aria-label="Buscar produto" oninput="lcFiltrar(this.value)"></label>
      ${lcDdHTML(AG.rot==='fornecedor'?'Fornecedores':'Categorias',lcOps)}
      <select class="input lc-agrup" aria-label="Agrupar" onchange="lcSet('agrup',this.value)">${Object.entries(LC_AGRUP).map(([k,v])=>`<option value="${k}"${LC.agrup===k?' selected':''}>Agrupar por ${v.rot}</option>`).join('')}</select>
      ${lcOpcoesHTML()}
      <span id="lcBuscaOutras" class="gp-mini lc-busca-outras" data-fixa-fica></span>
    </div></div>`;
  if(!TODOS&&!o.nLista)return tools+`<div class="card" style="margin-bottom:16px">${emptyState('Nada a comprar',o.nComprados?'O que faltava já foi comprado e está aguardando chegada (subaba Comprados).':o.nEspera?'Nada chegou no ponto de pedido. O que está abaixo do mínimo e pode esperar fica na subaba Em espera.':'Todos os produtos estão no mínimo ou acima. Faça a contagem para atualizar.','estoqueTab=&#39;contagem&#39;;viewEstoque()')}</div>`;
  const corpo=forns.map(fn=>{const arr=byForn[fn].slice().sort((a,b)=>lcNivel(a)-lcNivel(b)||a.nome.localeCompare(b.nome,'pt'));const nc=arr.filter(x=>lcQtdTela(x)>0).length;const sub=arr.reduce((s,x)=>s+x.custo*lcQtdTela(x),0);
    return `<section class="card lc-card lc-ped-card${TODOS?' lc-todos':''}${nc?'':' no-print'}" aria-label="${esc(fn)}">
      <div class="card-pad lc-forn-cab">${pc?`<input type="checkbox" class="lc-ck-all no-print" aria-label="Selecionar todos de ${esc(fn)}" onchange="lcSelGrupo(this)">`:''}<div class="lc-forn-n"><div class="ttl">${esc(fn)}</div><div class="lc-forn-q">${arr.length} ${arr.length===1?'produto':'produtos'}</div></div><div class="lc-sub">${V?fmtBRL(sub):nc+' de '+arr.length}</div></div>
      <table class="lc-ped${pc?'':' sem-cb'}" data-ord="sim"><thead><tr>${pc?'<th class="c-cb no-print"></th>':''}<th>Produto</th><th>Estoque</th><th class="num">Pedir</th>${V?'<th class="num">Preço</th><th class="num">Total</th>':''}<th class="c-mais no-print"></th></tr></thead>
      <tbody>${arr.map(x=>lcLinhaHTML(x,{V,CR,pc,TODOS})).join('')}</tbody></table></section>`;}).join('');
  const barra=pc?`<div class="lc-selbar no-print" id="lcSelBar" role="region" aria-label="Itens selecionados" hidden><div class="lc-selbar-n"><span id="lcSelN"></span><button type="button" class="lc-sel-limpar" onclick="lcSelLimpar()">Limpar</button></div><div class="lc-selbar-b"><button type="button" class="btn btn-ghost btn-sm" onclick="lcPularLote()">${UX_SVG(UX_P.ban)}Não vou comprar</button><button type="button" class="btn btn-primary btn-sm lc-sel-comprado" onclick="lcLoteAplicar()">${UX_SVG(UX_P.check)}Marcar como comprados</button></div></div>`:'';
  const totImp=V?`<div class="print-only lc-tot-imp">Total ${LC.sel.length?'desta compra':'da compra'}: <b class="lc-total">${fmtBRL(totalFiltro)}</b></div>`:'';
  return tools+corpo+totImp+barra;}
/* Visões de uma tela (#217): o mesmo conteúdo em mais de um formato, para quem gosta de alternar.
   visoesHTML(itens,ativo,acao): seletor de ícones [[chave,rótulo,ícone]] (o rótulo aparece ao lado do ícone no computador e
   vira title no celular). A escolha fica no aparelho, no estado da própria tela. Primeira a usar: a Lista de Compras
   (Pedido por fornecedor · Funil). */
function visoesHTML(itens,ativo,acao){return `<div class="visoes no-print" role="group" aria-label="Visão">${itens.map(([k,l,ic])=>`<button type="button" class="${ativo===k?'on':''}" aria-pressed="${ativo===k}" title="${l}" data-visao="${k}" onclick="${acao(k)}">${UX_SVG(UX_P[ic]||'')}<span>${l}</span></button>`).join('')}</div>`;}

/* ===== LISTA DE COMPRAS: indicadores e Funil (#217) =====
   Indicadores (Comprar e Funil): total da compra, orçamento da semana (metaCompraSemana: meta − comprado, comparado com o total
   desta compra), no crítico (clicar filtra a lista: LC_CRIT, só nesta tela), pedidos (fornecedores a enviar) e aguardando
   chegada (clicar abre Comprados). Funil: Em espera → Comprar → Comprado → Chegou (notas lançadas nos últimos 7 dias), com o
   botão de passar para a próxima etapa em cada cartão e, no computador, arrastar entre as colunas. */
let LC_CRIT=false;
function lcVisaoSet(v){LC.visao=v;LC_CRIT=false;try{localStorage.setItem('flow_lc',lcGuardavel());}catch(e){}viewEstoque();}
function lcCritSet(on){LC_CRIT=!!on;if(on){LC.visao='pedido';LC.sub='comprar';}viewEstoque();}
function lcChegouNotas(){const d0=diasSoma(hojeISO(),-6);const by={};
  (DB.estoqueMov||[]).filter(m=>m.tipo==='entrada'&&m.origem==='lanc'&&m.data>=d0&&DB.insumos[m.insumoId]).forEach(m=>{
    const l=(DB.lancamentos||[]).find(x=>x.id===m.refId);const forn=(l&&l.fornecedor)||String(m.obs||'').split(' · ')[0]||'Sem fornecedor';const nf=(l&&l.nfe)||'';
    const k=forn+'|'+nf+'|'+m.data;const n=by[k]=by[k]||{forn,nf,data:m.data,itens:[],valor:0};if(!n.itens.includes(m.insumoId))n.itens.push(m.insumoId);n.valor+=+m.valor||0;});
  return Object.values(by).sort((a,b)=>b.data.localeCompare(a.data)||a.forn.localeCompare(b.forn,'pt'));}
function lcKpisHTML(k){const V=podeVerValores(),FUNIL=LC.visao==='funil';
  const card=(o)=>`<${o.js?'button type="button"':'div'} class="kpi lc-kpi${o.cls?' '+o.cls:''}${o.on?' on':''}"${o.js?` onclick="${o.js}" aria-pressed="${!!o.on}"`:''}${o.dica?` title="${esc(o.dica)}"`:''} data-kpi="${o.id}"><div class="k-lbl">${o.lbl}</div><div class="k-val"${o.cor?` style="color:${o.cor}"`:''}>${o.val}</div><div class="k-sub">${o.sub}</div></${o.js?'button':'div'}>`;
  const M=k.meta,cabe=M.meta>0?M.saldo-k.total:null;
  const cards=[
    card({id:'total',lbl:'Total da compra',val:V?fmtBRL(k.total):String(k.nItens),sub:V?`${k.nItens} ${k.nItens===1?'item':'itens'}`:(k.nItens===1?'item para comprar':'itens para comprar')}),
    V?card({id:'orcamento',lbl:'Orçamento da semana',val:M.meta>0?fmtBRL(Math.max(0,M.saldo)):'—',cor:M.meta>0&&cabe<0?'var(--red)':'',
      sub:M.meta>0?(cabe>=0?`a compra cabe, sobra ${fmtBRL(cabe)}`:`a compra passa ${fmtBRL(-cabe)}`):'sem vendas na semana passada',
      dica:M.meta>0?`Meta de compra da semana (terça a segunda): vendido na semana passada × CMV alvo de ${fmtN(M.alvo,M.alvo%1?1:0)}% = ${fmtBRL(M.meta)}. Já comprado nesta semana: ${fmtBRL(M.comprado)}. Disponível: ${fmtBRL(Math.max(0,M.saldo))}.`:'A meta de compra da semana sai das vendas da semana passada.'}):'',
    card({id:'critico',lbl:'No crítico',val:String(k.nCrit),cor:k.nCrit?'var(--red)':'',sub:LC_CRIT?'mostrando só estes · limpar':k.nCrit?'comprar primeiro':'nada urgente',js:k.nCrit||LC_CRIT?`lcCritSet(${!LC_CRIT})`:'',on:LC_CRIT,dica:'Itens que chegaram no ponto de pedido. Clique para ver só eles.'}),
    card({id:'pedidos',lbl:'Pedidos',val:String(k.nForn),sub:k.nForn===1?'fornecedor':'fornecedores'}),
    card({id:'aguardando',lbl:'Aguardando chegada',val:String(k.nComp),cor:k.nAtras?'var(--amber)':'',sub:k.nAtras?`${k.nAtras} com a previsão vencida`:k.nComp?'já comprados':'nada a caminho',js:k.nComp&&!FUNIL?`lcSet('sub','comprados')`:'',dica:'Comprados que ainda não chegaram. A marca sai quando a nota ou a entrada é lançada.'})].join('');
  return kpiSecHTML(`<div class="kpi-grid lc-kpis">${cards}</div>`,{cls:'lc-kpi-sec kpi-fixa',extra:visoesHTML([['pedido','Pedido','list'],['funil','Funil','colunas']],FUNIL?'funil':'pedido',v=>`lcVisaoSet('${v}')`)});}
function lcFunilHTML(o){const {comprarList,esperaList,compradosList,AG}=o;const V=podeVerValores(),pc=pode('compras'),qn=v=>fmtN(v,v%1?2:0);
  const barra=x=>{const min=+x.min||0,nv=lcNivel(x),pct=min>0?Math.max(0,Math.min(1,x.atual/min)):1;return `<div class="lc-barra"><span style="width:${(pct*100).toFixed(1)}%;background:${nv===0?'var(--red)':nv===1?'var(--amber)':'var(--navy)'}"></span></div><div class="lc-est-t"><b>${qn(x.atual)}</b> de ${min>0?qn(min):'—'} ${uSym(x.uni)}</div>`;};
  const ord=a=>a.slice().sort((p,q)=>lcNivel(p)-lcNivel(q)||p.nome.localeCompare(q.nome,'pt'));
  const cartao=(x,etapa,corpo,acao)=>`<article class="lc-fc" data-id="${x.ins.id}" data-etapa="${etapa}" data-n="${esc(x.nome)}"${pc?' draggable="true" ondragstart="lcFunilArrasta(event)"':''}><div class="lc-fc-t"><b>${esc(x.nome)}</b>${lcNivel(x)===0&&etapa!=='comprado'?'<span class="lc-nv lc-nv0">no crítico</span>':''}</div>${corpo}${acao||''}</article>`;
  const bt=(txt,js,ic)=>pc?`<div class="lc-fc-a"><button type="button" class="btn btn-ghost btn-sm" onclick="${js}">${ic?UX_SVG(UX_P[ic]):''}${txt}</button></div>`:'';
  const notas=lcChegouNotas();const totalComprar=comprarList.reduce((s,x)=>s+x.totalPrevisto,0);
  const col=(k,tit,n,sub,corpo,vazio)=>`<section class="lc-fcol" data-etapa="${k}" aria-label="${tit}" ondragover="lcFunilSobre(event)" ondragleave="this.classList.remove('alvo')" ondrop="lcFunilSolta(event,'${k}')"><header class="lc-fcol-h"><div><b>${tit}</b> <span class="lc-sub-n">${n}</span></div>${sub?`<div class="lc-fcol-s">${sub}</div>`:''}</header><div class="lc-fcol-b">${corpo||`<div class="lc-fcol-vazio">${vazio}</div>`}</div></section>`;
  const espera=ord(esperaList).map(x=>cartao(x,'espera',barra(x),x.ins.tipo!=='preparado'?bt('Incluir na compra',`lcIncluir('${x.ins.id}')`,'plus'):'')).join('');
  const comprar=ord(comprarList).map(x=>cartao(x,'comprar',`<div class="lc-fc-m">${esc(lcLoteForn(x))}</div>${barra(x)}<div class="lc-fc-q">Pedir <b>${qn(+x.qtdPedir||0)} ${uSym(x.uni)}</b>${V?`<span>${fmtBRL(x.totalPrevisto)}</span>`:''}</div>`,bt('Comprado',`lcMarcarComprado('${x.ins.id}')`,'check'))).join('');
  const comprado=compradosList.slice().sort((a,b)=>String(a.ins.compra.previsao||'9').localeCompare(String(b.ins.compra.previsao||'9'))).map(x=>{const c=x.ins.compra,atr=c.previsao&&c.previsao<hojeISO();
    return cartao(x,'comprado',`<div class="lc-fc-m">${esc(c.fornecedor||lcLoteForn(x))}</div><div class="lc-fc-q">${c.previsao?`<span class="${atr?'lc-atras':''}">${atr?'previsão vencida: ':'chega '}${fmtDataBR(c.previsao)}</span>`:'<span>sem previsão</span>'}${c.qtd>0?`<b>${qn(c.qtd)} ${uSym(x.uni)}</b>`:''}</div>`,bt('Desfazer',`estCompraLimpar('${x.ins.id}')`,'undo'));}).join('');
  const chegou=notas.slice(0,12).map(n=>`<article class="lc-fc lc-fc-nota"><div class="lc-fc-t"><b>${esc(n.forn)}</b></div><div class="lc-fc-m">${fmtDataBR(n.data)}${n.nf?', NF '+esc(n.nf):''}</div><div class="lc-fc-q"><span>${n.itens.length} ${n.itens.length===1?'produto':'produtos'}</span>${V?`<b>${fmtBRL(n.valor)}</b>`:''}</div></article>`).join('')
    +(notas.length>12?`<a class="gp-link lc-fcol-mais" onclick="estoqueTab='historico';viewEstoque()">Ver as ${notas.length} notas no Histórico de compras</a>`:'');
  const npul=o.nPulados?`<a class="gp-link lc-fcol-mais" onclick="LC.visao='pedido';lcSet('sub','pulados')">${o.nPulados} que você não vai comprar</a>`:'';
  return `<div class="lc-funil" role="region" aria-label="Funil de compras">
    ${col('espera','Em espera',esperaList.length,'abaixo do mínimo, pode esperar',espera+npul,'Nada abaixo do mínimo.')}
    ${col('comprar','Comprar',comprarList.length,V?fmtBRL(totalComprar):'no ponto de pedido',comprar,'Nada a comprar agora.')}
    ${col('comprado','Comprado',compradosList.length,'aguardando chegada',comprado,'Nada a caminho.')}
    ${col('chegou','Chegou',notas.length,'notas dos últimos 7 dias',chegou,'Nenhuma nota nos últimos 7 dias.')}
  </div>`;}
/* passar um item de etapa: Comprar → Comprado marca com a quantidade a pedir e o fornecedor desta compra */
function lcMarcarComprado(id){if(!lcPodeMexer())return;const ins=DB.insumos[id];const x=lcItem(id);if(!ins||!x||estCompraAtiva(ins))return;
  const f=lcLoteForn(x);ins.compra={status:'comprado',qtd:estR(Math.max(0,+x.qtdPedir||0),3),fornecedor:f==='Sem fornecedor'?'':f,previsao:'',em:new Date().toISOString(),por:quemSou()};
  save();viewEstoque();toast(ins.nome+': comprado, aguardando chegada');}
let _lcArr=null;
function lcFunilArrasta(e){const c=e.target.closest('.lc-fc');if(!c)return;_lcArr={id:c.dataset.id,de:c.dataset.etapa};try{e.dataTransfer.setData('text/plain',c.dataset.id);e.dataTransfer.effectAllowed='move';}catch(err){}}
function lcFunilSobre(e){if(!_lcArr)return;e.preventDefault();e.currentTarget.classList.add('alvo');}
function lcFunilSolta(e,para){e.preventDefault();e.currentTarget.classList.remove('alvo');const a=_lcArr;_lcArr=null;if(!a||a.de===para)return;const x=lcItem(a.id);if(!x)return;
  const k=a.de+'>'+para;
  if(k==='espera>comprar')return lcIncluir(a.id);
  if(k==='comprar>comprado')return lcMarcarComprado(a.id);
  if(k==='comprado>comprar')return estCompraLimpar(a.id);
  if(k==='comprar>espera'&&x.incluido)return lcTirar(a.id);
  toast(para==='chegou'?'Chega quando a nota ou a entrada for lançada':'Esse passo não existe no funil: use o menu do item na visão Pedido');}
/* menu da linha: o que não precisa estar à vista */
function lcAcoes(id){const x=lcItem(id);if(!x)return;const ins=x.ins,pc=pode('compras'),u=uSym(x.uni),der=x.derivado>0?estDerivPor(x):[];
  modal(`<div class="modal-head"><h3>${esc(ins.nome)}</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body lc-acoes-m">
    ${souDoPrincipal()?`<div class="field"><label>Pedir de</label>${lcFornSelectHTML(ins,true)}<div class="hint" style="margin-top:4px">Vale só para esta compra: a nota lançada depois registra quem vendeu.</div></div>`:''}
    ${der.length?`<div class="lc-acoes-sec"><div class="lc-acoes-t">Inclui ${esc(estQ(x.derivado,u))} para porcionados</div>${der.map(z=>`<div class="lc-acoes-l"><span>${esc(z.ins.nome)}</span><b>${esc(estQ(z.q,u))}</b></div>`).join('')}</div>`:''}
    <div class="lc-acoes-b">
      ${pc&&!estCompraAtiva(ins)?`<button type="button" class="btn btn-ghost" onclick="closeModal();estCompraModal('${id}')">${UX_SVG(UX_P.check)}Marcar como comprado…</button>`:''}
      ${pc&&x.incluido?`<button type="button" class="btn btn-ghost" onclick="closeModal();lcTirar('${id}')">${UX_SVG(UX_P.undo)}Tirar da compra</button>`:pc&&x.naLista?`<button type="button" class="btn btn-ghost lc-acao-pular" onclick="closeModal();lcPular('${id}')">${UX_SVG(UX_P.ban)}Não vou comprar</button>`:''}
      <button type="button" class="btn btn-ghost" onclick="closeModal();estKardex('${id}')">${UX_SVG(UX_P.list)}Ver entradas e saídas</button>
    </div></div>`);}
function lcDetToggle(k,el){if(el.dataset.busca){if(!el.open)delete el.dataset.busca;return;}LC[k]=el.open;try{localStorage.setItem('flow_lc',lcGuardavel());}catch(e){}}
function lcEsperaHTML(lista,AG){if(!lista.length)return '';const pc=pode('compras');const u=x=>uSym(x.uni);
  return `<details class="card lc-card lc-det lc-espera no-print" style="margin-bottom:16px;border-left:3px solid var(--amber)" ${LC.espera===false?'':'open'} ontoggle="lcDetToggle('espera',this)"><summary class="card-pad" style="padding-bottom:8px"><div class="ttl">${lista.length} abaixo do mínimo, acima do crítico</div><div class="desc">Ainda não chegaram no ponto de pedido: dá para esperar o pedido ao fornecedor.${pc?' Inclua o que quiser comprar agora; o botão de recusar tira o que não vai comprar.':''}</div></summary>
  <table style="width:100%"><tbody>${lista.slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt')).map(x=>`<tr data-n="${esc(x.nome)}"><td style="padding:8px 16px;border-top:1px solid var(--line)"><div class="lc-det-row"><div style="min-width:0"><b>${esc(x.nome)}</b> <span class="gp-mini" style="display:inline">${esc(AG.de(x))}</span><div class="gp-mini">Atual <b>${estQ(x.atual,u(x))}</b> · mínimo ${estQ(x.min)} · crítico ${estQ(x.crit)} · pedir ${estQ(x.qtdPedir,u(x))}${podeVerValores()&&x.custo>0?' · '+fmtBRL(x.totalPrevisto):''}</div></div>${pc?`<div class="lc-acoes"><button class="btn btn-ghost btn-sm" style="color:var(--navy);border-color:var(--navy)" onclick="lcIncluir('${x.ins.id}')">+ Incluir</button><button class="lc-x" title="Não vou comprar" aria-label="Não vou comprar" onclick="lcPular('${x.ins.id}')">${icoX}</button></div>`:''}</div></td></tr>`).join('')}</tbody></table></details>`;}
function lcPuladosHTML(lista){if(!lista.length)return '';const pc=pode('compras');
  return `<details class="card lc-card lc-det lc-pulados no-print" style="margin-bottom:16px;border-left:3px solid var(--line)" ${LC.pulados?'open':''} ontoggle="lcDetToggle('pulados',this)"><summary class="card-pad" style="padding-bottom:8px"><div class="ttl">${lista.length} que você não vai comprar</div><div class="desc">Fora da lista, do total e da impressão. Voltam sozinhos quando entrar mercadoria do produto ou quando ele chegar no crítico.</div></summary>
  <table style="width:100%"><tbody>${lista.slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt')).map(x=>`<tr data-n="${esc(x.nome)}"><td style="padding:8px 16px;border-top:1px solid var(--line)"><div class="lc-det-row"><div style="min-width:0"><b>${esc(x.nome)}</b><div class="gp-mini">Atual ${estQ(x.atual,uSym(x.uni))} · mínimo ${estQ(x.min)}${x.crit>0?' · crítico '+estQ(x.crit):''}${lcQuemQuando(x.ins.lcPular)?' · marcado'+lcQuemQuando(x.ins.lcPular):''}</div></div>${pc?`<div class="lc-acoes"><button class="btn btn-ghost btn-sm" onclick="lcVoltar('${x.ins.id}')">${UX_SVG(UX_P.undo)}Voltar para a lista</button></div>`:''}</div></td></tr>`).join('')}</tbody></table></details>`;}
/* + Adicionar produto: qualquer produto comprado (não o porcionado, que se produz), com quantidade e motivo */
let lcAddSel='';
function lcAddModal(){if(!lcPodeMexer())return;lcAddSel='';
  modal(`<div class="modal-head"><h3>Adicionar à compra</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="gp-mini" style="margin:-2px 0 12px">Para comprar mesmo sem ter chegado no mínimo ou no crítico: uma reserva grande, um evento. Sai da lista quando a nota (ou a entrada) do produto for lançada.</div>
    <div class="field"><label>Produto</label><input class="input" id="lca_prod" autocomplete="off" placeholder="Digite o nome do produto…" oninput="lcAddBusca(this)" onclick="lcAddBusca(this)" onkeydown="lcAddTecla(event)" onblur="estSugSaiu(this)"></div>
    <div id="lca_info" class="gp-mini" style="margin:-6px 0 12px;min-height:16px"></div>
    <div class="field"><label>Quantidade a pedir <span class="hint" id="lca_uni"></span></label><input class="input" id="lca_q" type="number" step="0.01" min="0" inputmode="decimal" onkeydown="if(event.key==='Enter'){event.preventDefault();lcAddSalvar();}"></div>
    <div class="field"><label>Motivo <span class="hint">opcional · aparece na lista</span></label><input class="input" id="lca_obs" maxlength="80" placeholder="Ex.: reserva de 40 pessoas no sábado" onkeydown="if(event.key==='Enter'){event.preventDefault();lcAddSalvar();}"></div></div>
    <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="lcAddSalvar()">Adicionar à compra</button></div>`);
  if(!ehMobile()){const a=$('#lca_prod');if(a)a.focus();}}
function lcAddCandidato(i){return estEstocavel(i)&&i.tipo!=='preparado'&&i.noEstoque!==false;}
function lcAddBusca(inp){if(lcAddSel){const s=DB.insumos[lcAddSel];if(!s||s.nome!==inp.value){lcAddSel='';lcAddInfo();}}estSugAbrir(inp,true,id=>{lcAddSel=id;lcAddInfo(true);},lcAddCandidato);}
function lcAddTecla(e){const lista=EST_SUG&&EST_SUG.inp===e.target&&EST_SUG.idx>=0;estSugTecla(e);if(e.key==='Enter'&&!lista){e.preventDefault();estSugFechar();const id=lcAddResolve(e.target.value);if(id){lcAddSel=id;e.target.value=DB.insumos[id].nome;lcAddInfo(true);}else toast('Produto não encontrado: escolha um da lista');}}
function lcAddResolve(nome){const n=lmNorm(nome);if(!n)return '';const L=Object.values(DB.insumos).filter(lcAddCandidato);const s=L.find(x=>lmNorm(x.nome)===n);if(s)return s.id;const com=L.filter(x=>lmNorm(x.nome).startsWith(n));return com.length===1?com[0].id:'';}
function lcAddInfo(foco){const el=$('#lca_info'),ue=$('#lca_uni'),qe=$('#lca_q');if(!el)return;const ins=lcAddSel&&DB.insumos[lcAddSel];
  if(!ins){el.innerHTML='';if(ue)ue.textContent='';return;}const x=lcItem(ins.id);const u=uSym(ins.uni);const emb=insEmb(ins);
  const partes=[];if(x){partes.push('Atual <b>'+estQ(x.atual,u)+'</b>');if(x.min>0)partes.push('mínimo '+estQ(x.min));if(x.crit>0)partes.push('crítico '+estQ(x.crit));}
  let aviso='';if(estCompraAtiva(ins))aviso='<div style="color:var(--navy);font-weight:600">'+UX_SVG(UX_P.box)+'Já marcado como comprado, aguardando chegada.</div>';
  else if(x&&x.incluido)aviso='<div style="color:var(--navy);font-weight:600">Já está na compra: salvar troca a quantidade.</div>';
  else if(x&&x.naLista)aviso='<div style="color:var(--navy);font-weight:600">Já está na lista: salvar define a quantidade a pedir.</div>';
  el.innerHTML=partes.join(' · ')+aviso;if(ue)ue.textContent='em '+u+(emb?' · '+emb.nome+' com '+estQ(emb.qtd,u):'');
  if(qe&&!qe.value){const q=x&&x.incluido?+ins.lcIncluir.qtd:x&&+x.qtdPedir>0?+x.qtdPedir:0;if(q>0)qe.value=String(q);}
  if(foco&&qe&&!ehMobile())setTimeout(()=>qe.focus(),0);}
function lcAddSalvar(){if(!lcPodeMexer())return;const inp=$('#lca_prod');const id=lcAddSel||lcAddResolve(inp?inp.value:'');const ins=id&&DB.insumos[id];
  if(!ins)return toast('Escolha o produto na lista');if(estCompraAtiva(ins))return toast(ins.nome+' já foi comprado e está aguardando chegada');
  const q=parseFloat(String(($('#lca_q')||{}).value||'').replace(',','.'))||0;if(!(q>0))return toast('Informe a quantidade a pedir');
  const obs=((($('#lca_obs')||{}).value)||'').trim().slice(0,80);
  ins.lcIncluir={qtd:estR(q,3),manual:true,obs,em:new Date().toISOString(),por:quemSou()};delete ins.lcPular;save();closeModal();viewEstoque();toast(ins.nome+': adicionado à compra');}
/* Estoque › Quanto comprar (aba própria, permissão "compras"): quanto comprar para N porções.
   Com preparado: a receita (o rendimento já tem a perda) vira uma lista insumo · quantidade · unidade · saldo · falta comprar;
   gramas por porção e perda ficam travados (vêm do cadastro). À mão: porções × gramas, com a perda, dá o bruto.
   Só calcula e mostra: não grava nada. */
let QC={sub:'',n:'',g:'',p:''};
function qcPreparados(){return Object.values(DB.insumos||{}).filter(estEhPorc).sort((a,b)=>a.nome.localeCompare(b.nome,'pt'));}
function lcCalcHTML(){const subs=qcPreparados();if(QC.sub&&!subs.some(s=>s.id===QC.sub))QC.sub='';
  return `<div class="qc-grid">
    <div class="card card-pad no-print qc-ent"><div class="qc-t">🧮 Quanto comprar para N porções</div><div class="qc-d" style="margin-bottom:12px">Escolha um preparado para usar a receita dele, ou faça à mão com o tamanho da porção e a perda.</div>
      <div class="field"><label>Preparado <span class="hint">opcional</span></label><select class="input" id="lcc_sub" onchange="lcCalc(true)"><option value="">à mão (sem receita)</option>${subs.map(s=>`<option value="${esc(s.id)}" ${QC.sub===s.id?'selected':''}>${esc(s.nome)}</option>`).join('')}</select>${subs.length?'':'<div class="gp-mini" style="margin-top:4px">Nenhum preparado com porção cadastrada. Cadastre a porção no preparado (Produtos) para calcular pela receita.</div>'}</div>
      <div class="qc-campos">
        <div class="field"><label>Porções</label><input class="input" id="lcc_n" type="number" min="0" step="1" inputmode="numeric" placeholder="20" value="${esc(QC.n)}" oninput="lcCalc()"></div>
        <div class="field"><label>Gramas por porção</label><input class="input" id="lcc_g" type="number" min="0" step="1" inputmode="numeric" placeholder="180" value="${esc(QC.g)}" oninput="lcCalc()"></div>
        <div class="field"><label>Perda %</label><input class="input" id="lcc_p" type="number" min="0" max="95" step="1" inputmode="numeric" placeholder="25" value="${esc(QC.p)}" oninput="lcCalc()"></div>
      </div>
      <div class="gp-mini" id="lcc_dica"></div>
    </div>
    <div class="card qc-res-card"><div id="lcc_res"></div></div>
  </div>`;}
/* número e unidade separados, na unidade do produto (a mesma do saldo) */
function qcBaseU(ins){const u=ins&&ins.uni;return (u==='L'||u==='ml')?'ml':u==='un'?'un':'g';}
function qcNum(q){return fmtN(estR(q,3),3).replace(/,?0+$/,'');}
function qcCompra(falta,ins){if(!(falta>0.0005))return 0;const emb=insEmb(ins);if(emb&&emb.qtd>0)return estCompraArredonda(falta,ins);if(ins&&ins.uni==='un')return Math.ceil(falta-1e-9);return estR(falta,3);}
function lcCalc(trocou){const el=$('#view #lcc_res');if(!el)return;const selS=$('#view #lcc_sub'),inN=$('#view #lcc_n'),inG=$('#view #lcc_g'),inP=$('#view #lcc_p'),dica=$('#view #lcc_dica');
  const sub=DB.insumos[(selS||{}).value||''];const ok=sub&&estEhPorc(sub);
  QC.sub=ok?sub.id:'';QC.n=(inN||{}).value||'';
  if(ok){const pz=prepPorcao(sub);
    if(inG){inG.disabled=true;inG.value=sub.uni==='un'?'':String(estR(pz.base,1));}if(inP){inP.disabled=true;inP.value='';inP.placeholder='—';}
    if(dica)dica.innerHTML=`Com preparado, a porção e a perda vêm do cadastro: ${esc(qcNum(pz.base))} ${esc(qcBaseU(sub))} por ${esc(pz.nome)}, e a perda já está no rendimento da receita.`;}
  else{if(inG&&inG.disabled){inG.disabled=false;inG.value=QC.g;}if(inP&&inP.disabled){inP.disabled=false;inP.value=QC.p;inP.placeholder='25';}
    QC.g=(inG||{}).value||'';QC.p=(inP||{}).value||'';if(dica)dica.innerHTML='Sem preparado: porções × gramas por porção dá o pronto; a perda aumenta o bruto a comprar.';}
  const n=parseFloat(QC.n)||0;
  const vazio=t=>`<div class="card-pad qc-vazio">🧮<div>${t}</div></div>`;
  if(ok){const pz=prepPorcao(sub);if(!(n>0)){el.innerHTML=vazio('Informe quantas porções você vai fazer.');return;}
    const q=opQtdUni(sub,n);const brutos=estReceitaPara(sub,q);
    const linhas=brutos.map(b=>{const i=DB.insumos[b.insumoId]||{nome:'?',uni:''};const temSaldo=estEstocavel(i)&&DB.insumos[b.insumoId];const saldo=temSaldo?(+i.estoqueAtual||0):null;
      const falta=saldo==null?b.q:Math.max(0,b.q-Math.max(0,saldo));const comp=qcCompra(falta,i);const emb=insEmb(i);const u=uSym(i.uni);
      return `<tr data-ins="${esc(b.insumoId)}"><td data-l="Insumo"><b>${esc(i.nome)}</b></td><td class="num qc-q" data-l="Quantidade">${qcNum(b.q)}</td><td class="qc-u" data-l="Un">${esc(u)}</td>
        <td class="num" data-l="Saldo atual">${saldo==null?'<span style="color:var(--soft)">—</span>':`<span style="${saldo<-0.0005?'color:var(--red)':''}">${qcNum(saldo)} ${esc(u)}</span>`}</td>
        <td class="num qc-falta" data-l="Falta comprar">${comp>0?`<b>${qcNum(comp)} ${esc(u)}</b>${emb?`<div class="gp-mini">${esc(fmtN(Math.round(comp/emb.qtd),0))} ${esc(emb.nome)} de ${esc(qcNum(emb.qtd))} ${esc(u)}</div>`:''}`:'<span style="color:var(--green);font-weight:600">tem no estoque</span>'}</td></tr>`;}).join('');
    const nFalta=brutos.filter(b=>{const i=DB.insumos[b.insumoId];if(!i||!estEstocavel(i))return true;return b.q-Math.max(0,+i.estoqueAtual||0)>0.0005;}).length;
    el.innerHTML=`<div class="card-pad qc-cab"><div class="qc-t" id="lcc_cab">${fmtN(n,0)} ${esc(prepPlural(pz.nome,n))} de ${esc(sub.nome)} = ${esc(estQReqBase(q,sub))} prontos</div>
      <div class="qc-d">${brutos.length?`${brutos.length} ingrediente${brutos.length>1?'s':''} · ${nFalta?`${nFalta} para comprar`:'tudo no estoque'} · na ordem da receita`:'A receita deste preparado não tem ingredientes.'}</div></div>
      ${brutos.length?`<table class="tc qc-tab" style="width:100%"><thead><tr><th>Insumo</th><th class="num">Quantidade</th><th>Un</th><th class="num">Saldo atual</th><th class="num">Falta comprar</th></tr></thead><tbody id="lcc_tbody">${linhas}</tbody></table>`:''}
      <div class="card-pad gp-mini" style="padding-top:10px">Rendimento da receita: ${esc(estQ(+sub.rendimento||1,uSym(sub.uni)))} por lote. Falta comprar = quantidade − saldo atual (mínimo 0), arredondado para cima pela embalagem do produto.</div>`;return;}
  const g=parseFloat(QC.g)||0,p=Math.min(95,Math.max(0,parseFloat(QC.p)||0));if(!(n>0&&g>0)){el.innerHTML=vazio('Informe porções e gramas por porção.');return;}
  const pronto=n*g;const bruto=pronto/(1-p/100);
  el.innerHTML=`<div class="card-pad qc-cab"><div class="qc-t" id="lcc_cab">${fmtN(n,0)} porções de ${fmtN(g,0)} g = ${esc(estQReqBase(pronto/1000,{uni:'kg'}))} prontos</div><div class="qc-d">À mão, sem receita: a perda informada aumenta o bruto.</div></div>
    <table class="tc qc-tab" style="width:100%"><thead><tr><th>Item</th><th class="num">Quantidade</th><th>Un</th></tr></thead><tbody id="lcc_tbody">
      <tr><td data-l="Item">Pronto (${fmtN(n,0)} × ${fmtN(g,0)} g)</td><td class="num qc-q" data-l="Quantidade">${qcNum(pronto/1000)}</td><td class="qc-u" data-l="Un">kg</td></tr>
      <tr><td data-l="Item"><b>Bruto a comprar</b> <span class="gp-mini">com ${fmtN(p,0)}% de perda</span></td><td class="num qc-q qc-bruto" data-l="Quantidade"><b>${qcNum(bruto/1000)}</b></td><td class="qc-u" data-l="Un">kg</td></tr></tbody></table>`;}

/* preparado: outro tamanho do mesmo porcionado (costela de 250 g e de 500 g: cortes diferentes, itens diferentes no estoque) */
function prepCopiaLimpa(p){const c=JSON.parse(JSON.stringify(p));c.id=uid();delete c.estoqueAtual;delete c.estoquePor;delete c.cmp;delete c.qtdPedir;delete c.critAvisado;delete c.lcIncluir;delete c.lcPular;delete c.compra;delete c.apelidos;return c;}
function prepNovoTamanho(id){const p=DB.insumos[id];if(!p)return;const pz=prepPorcao(p);const bu=bSym(p.uni);
  modal(`<div class="modal-head"><h3>Outro tamanho de ${esc(p.nome)}</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="gp-mini" style="margin-bottom:10px">Cria um item novo no estoque com a mesma receita e outra porção. Use quando o tamanho muda o corte ou o preparo (ex.: costela de 250 g e de 500 g). Se for só o dobro da mesma porção, não precisa: peça 2 porções.</div>
    <div class="field"><label>Nome do novo item</label><input class="input" id="nt_nome" value="${esc(p.nome)} ${pz?'':''}" placeholder="Ex.: COSTELA PORÇÃO INTEIRA 500 G"></div>
    <div class="grid-2"><div class="field"><label>Tamanho da porção <span class="hint">${bu}</span></label><input class="input" id="nt_base" type="number" min="0" step="1" inputmode="decimal" placeholder="500"></div>
      <div class="field"><label>Nome da porção</label><input class="input" id="nt_pnome" value="${esc(pz?pz.nome:'porção')}" placeholder="porção"></div></div></div>
    <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="prepNovoTamanhoSalvar('${id}')">Criar e abrir</button></div>`);
  setTimeout(()=>{const n=$('#nt_nome');if(n){n.focus();n.select();}},50);}
function prepNovoTamanhoSalvar(id){const p=DB.insumos[id];if(!p)return;const nome=(($('#nt_nome')||{}).value||'').trim();const base=parseFloat(($('#nt_base')||{}).value)||0;
  if(!nome)return toast('Informe o nome');if(lmNorm(nome)===lmNorm(p.nome))return toast('Use um nome diferente, com o tamanho (ex.: 500 G)');if(!(base>0))return toast('Informe o tamanho da porção');
  const c=prepCopiaLimpa(p);c.nome=nome;c.porcaoBase=base;c.porcaoNome=prepPorcaoNomeOk(($('#nt_pnome')||{}).value)||'porção';DB.insumos[c.id]=c;save();closeModal();toast('Item criado. Confira a receita e o rendimento.');editPreparado(c.id);}

/* produto: duplicar (copia o cadastro; não copia estoque, custo médio, apelidos nem histórico) */
function insDuplicar(id){const p=DB.insumos[id];if(!p)return;if(!podeCriarProd())return prodTravadoAviso();const c=JSON.parse(JSON.stringify(p));c.id=uid();c.nome=p.nome+' (cópia)';
  ['estoqueAtual','estoquePor','cmp','qtdPedir','critAvisado','apelidos','fornecedorCompra','lcIncluir','lcPular','compra','codigo'].forEach(k=>delete c[k]);
  DB.insumos[c.id]=c;try{if(c.revenda&&typeof revendaSync==='function')revendaSync(c,{});}catch(e){}save();closeModal();insRerender();toast('Produto duplicado: ajuste o nome e o que mudar');editInsumo(c.id);}
/* versão de estQReq sem marcação de porção (para usar dentro de outros textos) */
function estQReqBase(q,ins){q=+q||0;const u=ins&&ins.uni;if(u==='g'&&Math.abs(q)>=1000)return estQ(estR(q/1000,3),'kg');if(u==='ml'&&Math.abs(q)>=1000)return estQ(estR(q/1000,3),'L');return estQReqOrig(q,ins);}

/* Alta temporada (#355): com o modo ligado (vale para o restaurante todo, estoqueCfg.altaTemporada), a Lista de Compras calcula o
   insumo comprado pelo mínimo de alta (ins.estoqueMinAlta), que também decide a entrada na lista no lugar do crítico.
   Só a Lista pede `alta`: Posição, alertas e saúde do estoque continuam pelo mínimo comum. */
function estAltaLigada(){return !!estCfg().altaTemporada;}
function estAltaSet(on){if(!lcPodeMexer())return;const c=estCfg();if(on)c.altaTemporada=true;else delete c.altaTemporada;save();viewEstoque();toast(on?'Modo alta temporada ligado para todos':'Modo alta temporada desligado');}
function estAltaFaixaHTML(items){if(!estAltaLigada())return '';const n=items.filter(x=>x.alta).length;
  return `<div class="card card-pad lc-alta" style="display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center;margin-bottom:12px;padding:10px 14px;border-left:3px solid var(--gold);font-size:13px"><b>Modo alta temporada ligado</b><span style="color:var(--muted)">${n?n+(n===1?' produto usa':' produtos usam')+' o mínimo de alta; os outros seguem o mínimo comum.':'Nenhum produto tem mínimo de alta ainda. Preencha na aba Posição.'}</span>${pode('compras')?'<a class="gp-link no-print" onclick="estAltaSet(false)">Desligar</a>':''}</div>`;}
function estoqueItens(alta){const DER=estNecDerivada();
  return Object.values(DB.insumos).filter(i=>estEstocavel(i)&&i.noEstoque!==false).map(i=>{
    const custo=estCustoAtual(i);
    const ehSub=i.tipo==='preparado',minAlta=ehSub?0:+i.estoqueMinAlta||0,usaAlta=!!alta&&minAlta>0;
    const min=usaAlta?minAlta:+i.estoqueMin||0, atual=+i.estoqueAtual||0, crit=+i.estoqueCrit||0;
    const dv=(!ehSub&&DER[i.id])?DER[i.id]:null;const derivado=dv?dv.q:0;   // bruto que os porcionados vão consumir para voltar ao ideal
    const necessidade=ehSub?0:Math.max(0,min+derivado-atual);const produzir=ehSub?Math.max(0,min-atual):0;
    const valorEstoque=custo*atual;
    // ponto de pedido (seção 8): com crítico cadastrado, o item só entra na lista quando o saldo chega ao crítico; a sugestão é "ideal menos saldo" arredondada para a embalagem de compra
    const comprar=ehSub?false:((crit>0&&!usaAlta?(atual<=crit&&min>0):atual<min)||(derivado>0&&atual<min+derivado-0.0005));   // porcionado não se compra: se produz
    const sugerido=estCompraArredonda(necessidade,i);
    /* decisão da pessoa na Lista de Compras (30/11/2026): incluir o que ainda não chegou no crítico (ou nem está abaixo do ideal) e pular o que não vai comprar */
    const incluido=!ehSub&&!!(i.lcIncluir&&typeof i.lcIncluir==='object');
    const pulado=!ehSub&&!incluido&&lcPuladoValido(i,atual,crit);
    const naLista=!ehSub&&(incluido||(comprar&&!pulado));
    const espera=!ehSub&&!comprar&&!incluido&&!pulado&&necessidade>0.0005;   // abaixo do ideal, acima do crítico: pode esperar
    const qtdPedir=(incluido&&+i.lcIncluir.qtd>0)?+i.lcIncluir.qtd:(i.qtdPedir!=null&&i.qtdPedir!=='')?(+i.qtdPedir||0):sugerido;
    const totalPrevisto=custo*qtdPedir;
    return {ins:i,nome:i.nome,cat:i.cat,grupo:i.grupo||'',sub:i.sub||i.cat||'',uni:i.uni,fornecedor:insFornAtual(i),custo,min,minAlta,alta:usaAlta,crit,atual,necessidade,sugerido,valorEstoque,qtdPedir,totalPrevisto,comprar,incluido,pulado,naLista,espera,prazoRep:+i.prazoRep||0,derivado,derivDet:dv?dv.det:[],derivPor:dv?dv.por:{},produzir,ultCompra:custoUnitCompra(i),pacotes:insEmb(i)?atual/insEmb(i).qtd:null};
  });
}
function estoqueValorTotal(){return estoqueItens().reduce((s,x)=>s+x.valorEstoque,0);}
/* compra arredondada para a embalagem (fardo, caixa, barril). Sem embalagem cadastrada, fica como está. */
/* Posição do estoque (D15/D18): só leitura, nada aqui grava dado */
function estUniNorm(u){u=(u||'').trim();if(!u)return '';const l=u.toLowerCase();return l==='l'?'L':(BASE[l]?l:u);}
const EST_NOME_1UN=/(^|[^0-9,.])1 ?(KG|L|LT|LTS|LITRO)\b|1000 ?(G|GR|ML)\b/i;
function estConfEmbMap(){const m=new Map();   // "Conferir embalagem" (D18 + P10): 'sem' = chegou em CX/PCT/un e o produto não tem embalagem; 'um' = entrou com 1 kg/L por pacote e o nome não diz 1 kg/1 L
  (DB.lancamentos||[]).forEach(l=>{const ins=l&&l.insumoId&&DB.insumos[l.insumoId];if(!ins||!['kg','g','L','ml'].includes(ins.uni))return;
    const u=estUniNorm(l.uni);if(!u||uniCompat(u,ins.uni))return;const e=insEmb(ins),el=+l.embQtd>0?+l.embQtd:0;
    if(!e&&!el){m.set(ins.id,'sem');return;}
    if(['kg','L'].includes(ins.uni)&&(el||e.qtd)===1&&!EST_NOME_1UN.test(ins.nome||'')&&!m.has(ins.id))m.set(ins.id,'um');});return m;}
function estPrecoVar(x){const u=+x.ultCompra||0,m=+x.ins.cmp||0;return (u>0&&m>0)?(u-m)/m:0;}
function estPosFiltroOk(x,SE){if(estoqueUniF&&x.uni!==estoqueUniF)return false;if(estoqueKpiF==='confemb')return SE.has(x.ins.id);if(estoqueKpiF==='preco')return estPrecoVar(x)>0.15;return true;}
function estUltCompraCel(x){if(!(x.ultCompra>0))return '<span style="color:var(--soft)">—</span>';const v=estPrecoVar(x);
  const seta=v>0.15?` <span style="color:var(--red);font-weight:700" title="${fmtN(v*100,0)}% acima do custo médio">▲</span>`:v<-0.15?` <span style="color:var(--green);font-weight:700" title="${fmtN(-v*100,0)}% abaixo do custo médio">▼</span>`:'';
  return fmtBRL(x.ultCompra)+seta;}
function estPacotesCel(x,SE){const e=insEmb(x.ins),k=SE.get(x.ins.id);
  const conf=k==='um'?` <span style="color:var(--amber);font-weight:600;font-size:12px" title="Entrou com 1 ${uSym(x.uni)} por pacote e o nome do produto não diz o tamanho. Confira se o pacote tem mesmo 1 ${uSym(x.uni)}.">confira?</span>`:'';
  if(e)return `<span title="${esc(e.nome)} de ${estQ(e.qtd,uSym(x.uni))}">${estQ(x.atual/e.qtd)} × ${estQ(e.qtd,uSym(x.uni))}</span>${conf}`;
  if(k==='sem')return '<span style="color:var(--soft);font-size:12px" title="Chegou em nota por unidade/caixa/pacote, mas o produto não tem o tamanho da embalagem cadastrado. Essa compra não entrou no estoque.">— sem embalagem</span>';
  return conf.trim();}
/* Posição (#48): Conferir embalagem, Preço subiu e Total em kg são filtros da tabela; viram chips dentro da faixa de status (estAlertasHTML). Clicar filtra, clicar de novo limpa. */
function estPosKpisHTML(lista,SE){if(!souDoPrincipal())return '';
  const nSE=lista.filter(x=>SE.has(x.ins.id)).length, nPr=lista.filter(x=>estPrecoVar(x)>0.15).length;
  const kg=estoqueFiltro!=='Todos'?lista.reduce((t,x)=>t+(x.uni==='kg'?x.atual:x.uni==='g'?x.atual/1000:0),0):null;
  const chip=(k,on,cls,lbl,val,tit,acao)=>`<button type="button" class="est-chip ${cls}${on?' on':''}" data-kpif="${k}" aria-pressed="${on}" title="${on?'Clique para limpar o filtro':tit}" onclick="${acao}">${lbl} <b>${val}</b>${on?' <span class="est-chip-x">· × limpar</span>':''}</button>`;
  let h=chip('confemb',estoqueKpiF==='confemb',nSE?'est-chip-warn':'est-chip-ok','Conferir embalagem',nSE,'Pacote sem tamanho, ou contado como 1 kg. Clique para filtrar a tabela',"estoqueKpiF=estoqueKpiF==='confemb'?'':'confemb';viewEstoque()");
  if(podeVerValores())h+=chip('preco',estoqueKpiF==='preco',nPr?'est-chip-warn':'est-chip-ok','Preço subiu',nPr,'Última compra 15% ou mais acima do custo médio. Clique para filtrar a tabela',"estoqueKpiF=estoqueKpiF==='preco'?'':'preco';viewEstoque()");
  if(kg!=null)h+=chip('kg',estoqueUniF==='kg','est-chip-info','Total em kg',esc(estQ(kg,'kg')),'Saldo somado dos produtos em kg e g de '+esc(estoqueFiltro)+'. Clique para ver só os produtos em kg',"estoqueUniF=estoqueUniF==='kg'?'':'kg';viewEstoque()");
  return `<div class="est-chips">${h}</div>`;}
function estUniPillsHTML(lista){const us=['kg','L','un','g','ml'].filter(u=>lista.some(x=>x.uni===u));if(!us.length)return '';if(estoqueUniF&&!us.includes(estoqueUniF))estoqueUniF='';
  /* lista (como Categoria), não botões: com 4+ unidades os botões empurravam "Colunas" para uma 2ª linha no computador */
  return mselHTML('estUniDd',{rot:'Unidade',todos:'Todas',sel:estoqueUniF,ops:us.map(u=>({k:u,label:uSym(u),n:lista.filter(x=>x.uni===u).length})),nTodos:lista.length,cb:'estUniSet'});}
function estUniSet(v){estoqueUniF=v||'';viewEstoque();}
function estCompraArredonda(q,ins){q=+q||0;if(!(q>0))return 0;const emb=insEmb(ins);if(emb&&emb.qtd>0)return estR(Math.ceil(q/emb.qtd-1e-9)*emb.qtd,3);return estR(q,3);}
/* aviso ao perfil Compras quando um produto cruza o crítico (uma vez por cruzamento; some quando o saldo volta acima) */
function estCritAvisos(items){let n=0;(items||estoqueItens()).forEach(x=>{const i=x.ins;if(!(x.crit>0))return;
  if(x.atual<=x.crit){if(!i.critAvisado){i.critAvisado=true;n++;notificar({perm:'compras'},'Ponto de pedido: '+i.nome,'Saldo '+estQ(x.atual,uSym(i.uni))+' · crítico '+estQ(x.crit,uSym(i.uni))+' · comprar '+estQ(x.sugerido,uSym(i.uni))+(x.prazoRep?' · reposição em '+x.prazoRep+' dia(s)':''),{rota:'estoque',tab:'compras'});}}
  else if(i.critAvisado)delete i.critAvisado;});if(n){try{save();}catch(e){}}return n;}
function estAjusteRapido(id,v){const ins=DB.insumos[id];if(!ins)return;const novo=parseFloat(v)||0;const delta=estR(novo-(+ins.estoqueAtual||0),3);if(!delta)return;
  estMov('ajuste',id,0,{delta,origem:'manual',motivo:'Ajuste na posição',obs:''});save();viewEstoque();}
// Só produtos da categoria CMV entram na apuração do CMV (limpeza, escritório etc. ficam no estoque, mas fora da conta)
function ehInsumoCMV(i){return (i.grupo||'CMV')==='CMV';}
function estoqueValorCMV(){return estoqueItens().filter(x=>ehInsumoCMV(x.ins)).reduce((s,x)=>s+x.valorEstoque,0);}
// Compras (só grupo CMV) e vendas (receitas) lançadas no período [de, ate]
function cmvPeriodoAuto(de,ate){const ls=(DB.lancamentos||[]).filter(l=>l.data&&(!de||l.data>=de)&&(!ate||l.data<=ate));
  const comp=ls.filter(l=>l.grupo==='CMV'),rec=ls.filter(l=>grupoTipo(l.grupo)==='receita');
  const r2=v=>Math.round(v*100)/100;
  return {compras:r2(comp.reduce((s,l)=>s+(l.valor||0),0)),nCompras:comp.length,vendas:r2(rec.reduce((s,l)=>s+(l.valor||0),0)),nVendas:rec.length};}
function lancarCmvDoEstoque(){if(!pode('cmv'))return toast('Seu acesso não permite registrar CMV');const v=Math.round(estoqueValorCMV()*100)/100;editCmvReg(null,{ef:v,_est:true});toast('Estoque CMV atual ('+fmtBRL(v)+') lançado como estoque final.');}
function imprimirContagem(cat){
  const items=estoqueItens().filter(x=>!cat||(x.cat||'Sem categoria')===cat).slice().sort((a,b)=>((ehInsumoCMV(b.ins)?1:0)-(ehInsumoCMV(a.ins)?1:0))||(a.cat||'').localeCompare(b.cat||'')||a.nome.localeCompare(b.nome));
  if(!items.length)return toast('Nenhum insumo marcado para contagem');
  items.forEach(x=>{x.cat=(x.cat||'Sem categoria')+(ehInsumoCMV(x.ins)?'':' · fora do CMV');});
  const rest=(DB.conta&&DB.conta.restaurante)||'Restaurante';
  let body='',lastCat=null;
  items.forEach(x=>{if(x.cat!==lastCat){lastCat=x.cat;body+=`<div class="cg">${esc(x.cat)}</div>`;}
    body+=`<div class="ci"><span class="ci-n">${esc(x.nome)}</span><span class="ci-u">${estEhPorc(x.ins)?'porç.':uSym(x.uni)}</span><span class="ci-b"></span></div>`;});
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<div class="ct-head">
      <div><div style="font-size:19px;font-weight:700">${esc(rest)}</div><div style="font-size:13px">Folha de Contagem de Estoque${cat?' · '+esc(cat):''}</div></div>
      <div style="font-size:11.5px;text-align:right;line-height:1.9">Data: ____/____/______<br>Responsável: __________________</div>
    </div>
    <div class="ct-note">Anote a quantidade contada de cada item. Depois, registre no app em <b>Estoque &gt; Atual</b>.</div>
    <div class="count-cols">${body}</div>`;
  pa.innerHTML=pgWrap(pa.innerHTML,'ct');document.body.classList.add('print-contagem');
  const fim=()=>{document.body.classList.remove('print-contagem');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);
  window.print();
  setTimeout(fim,1500);
}
function viewEstoque(){
  if(!estPosSoTopo)estPosAdiado=false;   // redesenho completo: a Posição volta a ordenar
  const abas=estAbasPermitidas();if(!abas.some(([k])=>k===estoqueTab)){if(!abas.length){$('#topActions').innerHTML='';$('#view').innerHTML=`<div class="card">${emptyState('Sem permissões de estoque','Peça ao administrador para liberar o que você pode fazer em Estoque & Compras.','')}</div>`;return;}estoqueTab=abas[0][0];estReqSel=null;}
  if(estoqueTab!=='compras')LC_LOTE_SEL=[];   // a seleção da Lista de Compras vale só enquanto a pessoa está nela
  const altaLc=estoqueTab==='compras'&&estAltaLigada();const items=estoqueItens(altaLc);try{estCritAvisos(altaLc?null:items);}catch(e){}
  const valorTotal=items.reduce((s,x)=>s+x.valorEstoque,0);
  const itCMV=items.filter(x=>ehInsumoCMV(x.ins)), itFora=items.filter(x=>!ehInsumoCMV(x.ins));
  const valorCMV=itCMV.reduce((s,x)=>s+x.valorEstoque,0), valorFora=valorTotal-valorCMV;
  const ultReg=(DB.cmvRegistros||[]).filter(r=>!cmvRegAberta(r)).sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0];
  const comprarList=items.filter(x=>x.naLista&&!estCompraAtiva(x.ins));const compradosList=items.filter(x=>estCompraAtiva(x.ins));
  const totalCompras=comprarList.reduce((s,x)=>s+x.totalPrevisto,0);const nComprar=comprarList.filter(x=>+x.qtdPedir>0).length;   // quantidade 0 não é compra (#97)
  $('#topActions').innerHTML = estoqueTab==='compras'
    ? `${pode('compras')?`<button class="btn btn-primary no-print" onclick="lcAddModal()">${icoPlus} Adicionar produto</button>`:''}<button class="btn btn-gold no-print" onclick="lcImprimir()">${UX_SVG(UX_P.print)}Imprimir lista</button>${ddMais(`<button class="btn btn-ghost" id="lcPlanXlsx" onclick="lcPlanilha('xlsx')">Excel (.xlsx)</button><button class="btn btn-ghost" id="lcPlanCsv" onclick="lcPlanilha('csv')">CSV (.csv)</button>`,'⬇ Planilha')}`
    : estoqueTab==='historico' ? `<button class="btn btn-gold no-print" onclick="imprimirTela()">${UX_SVG(UX_P.print)}Imprimir</button>`
    : estoqueTab==='porcoes' ? `<button class="btn btn-gold no-print" onclick="imprimirTela()">🖨️ Imprimir</button>`
    : estoqueTab==='contar' ? (pode('contagem')?`<button class="btn btn-primary no-print" onclick="estContagemNova()">${icoPlus} Nova contagem</button>`:'')
    : estoqueTab==='mov' ? (souDoPrincipal()?`<button class="btn btn-primary no-print" onclick="estMovModal('')">${icoPlus} Nova movimentação</button>`:'')
    : estoqueTab==='vendaspdv' ? `<button class="btn btn-gold no-print" onclick="imprimirTela()">🖨️ Imprimir / PDF</button>`
    : estoqueTab==='vendas' ? ''
    : estoqueTab==='producao' ? prodTopHTML()
    : estoqueTab==='requisicoes' ? (estMultiArm()&&!estReqSel&&pode('req_criar')?`<button class="btn btn-primary no-print" onclick="estReqNova()">${icoPlus} Nova requisição</button>`:'')
    : `${pode('mov')&&souDoPrincipal()?`<button class="btn btn-primary no-print" onclick="estMovModal('')">${icoPlus} Movimentação</button>${(estMultiArm()||estTransfEntreUnidades())?`<button class="btn btn-ghost no-print" onclick="estTransfModal('',{})">⇄ Transferir</button>`:''}`:''}${pode('contagem')?`<button class="btn btn-ghost no-print" onclick="estContagemNova()">📋 Contar</button>`:''}${pode('cmv')&&souDoPrincipal()?`<button class="btn btn-ghost no-print" onclick="lancarCmvDoEstoque()">↗ Registrar no CMV</button>`:''}`;
  if(pode('nota')&&MEMBRO_PERMS&&(!MEMBRO_PERMS.includes('financeiro')||finSoLanc())&&['compras','historico','contagem'].includes(estoqueTab))$('#topActions').innerHTML+=`<button class="btn btn-ghost no-print" onclick="lancarModal()">📄 Lançar nota</button>`;
  if(MEMBRO_PERMS&&podeDevolverDe().length&&estoqueTab==='contagem')$('#topActions').innerHTML+=`<button class="btn btn-ghost no-print" onclick="estRetornoModal()">↩ Devolver ao principal</button>`;
  if(estoqueTab==='historico'){$('#view').innerHTML=estHistHTML();if(estHist.q)hcFiltrar(estHist.q);return;}
  if(estoqueTab==='porcoes'){$('#view').innerHTML=estTabsHTML()+lcCalcHTML();lcCalc();return;}
  if(estoqueTab==='producao'){$('#view').innerHTML=estProducaoHTML();return;}
  if(estoqueTab==='requisicoes'){$('#view').innerHTML=estRequisicoesHTML();return;}
  if(estoqueTab==='mov'){$('#view').innerHTML=estMovHTML();return;}
  if(estoqueTab==='contar'){$('#view').innerHTML=estContarHTML();return;}
  if(estoqueTab==='vendas'){$('#view').innerHTML=estVendasHTML();return;}
  if(estoqueTab==='vendaspdv'){$('#view').innerHTML=estVendasProdutoHTML();return;}

  if(estoqueTab==='contagem'){
    const cats=['Todos',...new Set(items.map(x=>x.cat))];
    if(!cats.includes(estoqueFiltro))estoqueFiltro='Todos';
    const selArmF=(estMultiArm()&&souDoPrincipal())?`<select class="input" style="max-width:200px" title="Mostrar só os produtos liberados para um estoque" onchange="estoqueArmF=this.value;viewEstoque()"><option value="">Todos os estoques</option>${setoresSemPrincipal().map(a=>`<option value="${esc(a.id)}" ${estoqueArmF===a.id?'selected':''}>Só ${esc(a.nome)}</option>`).join('')}</select>`:'';
    const base0=estoqueCmvF==='cmv'?itCMV:estoqueCmvF==='fora'?itFora:items;
    const base=souDoPrincipal()?(estoqueArmF&&estArm(estoqueArmF)?base0.filter(x=>prodNoSetor(x.ins,estoqueArmF)):base0):base0.filter(x=>armazensPermitidos().some(a=>prodNoSetor(x.ins,a.id)));   // chefe de setor: só os produtos das categorias do setor dele; admin pode filtrar por um estoque
    const baseCat=estoqueFiltro==='Todos'?base:base.filter(x=>x.cat===estoqueFiltro);const SEMEMB=estConfEmbMap();
    const filt0=baseCat.filter(x=>estPosFiltroOk(x,SEMEMB));
    const COMP=estPosCompleta(),CRIT=estMostraCrit(),VER=podeVerValores(),VCUSTO=VER&&(COMP||estoqueKpiF==='preco');   // "Preço subiu" mostra o custo mesmo na Essencial: é o motivo do filtro
    const VPORC=COMP&&VER&&estSubprodutos().length>0,VCOMPRA=filt0.some(x=>estCompraAtiva(x.ins)),MULTI=estMultiArm(),ARMS=MULTI?armazensPermitidos():[];
    const visiveis=['comprar','nome','min','minAlta','pacotes','uni'].concat(CRIT?['crit']:[],VCOMPRA?['compra']:[],!MULTI||souDoPrincipal()?['atual']:[],COMP?['grupo','sub','fornecedor']:[],VCUSTO?['custo','ultCompra']:[]);
    if(!visiveis.includes(SORT.estoque.k))SORT.estoque={k:'comprar',d:-1};   // ordenado por coluna que sumiu (visão, filtro "Preço subiu", marca de compra): volta ao padrão
    const filt=applySort('estoque',filt0);window.EST_POS_FILT=filt;const CHIPS=estPosKpisHTML(baseCat,SEMEMB);
    const _posCmvU=souDoPrincipal()&&podeVerValores()?cmvRealUltimoFechado():null;
    const _posDias=souDoPrincipal()&&podeVerValores()?estDiasEstoque(valorCMV):null;
    const _posHtml=`
    ${estTabsHTML()}
    ${souDoPrincipal()&&!podeVerValores()?`<section class="kpi-sec" aria-label="Indicadores"><div class="kpi-sec-cab no-print"><span>Indicadores</span></div><div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))"><div class="kpi"><div class="ic ${nComprar?'ic-red':'ic-green'}">${ico('cmv')}</div><div class="k-lbl">Itens a comprar</div><div class="k-val" style="color:${nComprar?'var(--red)':'var(--green)'}">${nComprar}</div><div class="k-sub" style="color:var(--soft)">abaixo do mínimo</div></div><div class="kpi"><div class="ic ic-navy">${ico('cmv')}</div><div class="k-lbl">Produtos no estoque</div><div class="k-val">${items.length}</div><div class="k-sub" style="color:var(--soft)">${itCMV.length} do CMV · ${itFora.length} fora</div></div></div>${estAlertasHTML(items,CHIPS)}</section>`:souDoPrincipal()?`<section class="kpi-sec" aria-label="Indicadores"><div class="kpi-sec-cab no-print"><span>Indicadores</span></div><div class="kpi-grid kpi5 kpi6${_posCmvU?' kpi7':''}">
      ${(function(){const u=_posCmvU;if(!u)return '';return `<div class="kpi" data-pos-cmv-real="${u.pct!=null?u.pct.toFixed(2):''}" title="${esc('Último período fechado: '+cmvRealContTxt(u)+'. Clique para abrir o Controle de CMV.')}" style="cursor:pointer" role="link" tabindex="0" onclick="go('cmv')" onkeydown="if(event.key==='Enter')go('cmv')"><div class="ic ic-gold">${ico('cmv')}</div><div class="k-lbl">CMV real</div><div class="k-val">${u.pct!=null?fmtPct(u.pct):'—'}</div><div class="k-sub" style="color:var(--soft)">${esc(cmvRealPerTxt(u))} · contagens ${esc(ddmm(u.cIni||u.de))} → ${esc(ddmm(u.cFim))}</div></div>`;})()}
      <div class="kpi"><div class="ic ic-navy">${ico('cash')}</div><div class="k-lbl">Estoque CMV agora</div><div class="k-val">${fmtBRL(valorCMV)}</div><div class="k-sub" style="color:var(--soft)" title="Saldo atual × custo atual dos produtos que entram no CMV. Muda a cada compra, venda ou desperdício lançado.">${itCMV.length} produtos · ao vivo, às ${(()=>{const d=new Date();return d.getHours()+'h'+String(d.getMinutes()).padStart(2,'0');})()}</div></div>
      ${(function(){const d=_posDias;const v=d.dias==null?'—':(d.dias<1?'menos de 1 dia':fmtN(Math.round(d.dias),0)+(Math.round(d.dias)===1?' dia':' dias'));
        const sub=d.motivo==='curto'?'histórico curto':d.motivo==='semConsumo'?'sem consumo nos últimos '+EST_DIAS_JANELA+' dias':'consumo dos últimos '+EST_DIAS_JANELA+' dias';
        const dica=d.dias!=null?`Estoque CMV agora (${fmtBRL(d.valor)}) ÷ consumo médio diário (${fmtBRL(d.diario)}) = ${fmtN(d.dias,1)} dias. O consumo é o de vendas baixadas, produção, desperdício e saídas dos últimos ${EST_DIAS_JANELA} dias (${fmtBRL(d.consumo)} ÷ ${EST_DIAS_JANELA}), a custo, só dos produtos do CMV. Entradas, ajustes de contagem e transferências não contam. É a mesma base da coluna Cobertura.`:d.motivo==='curto'?`Com menos de ${EST_DIAS_HIST_MIN} dias de movimento no livro o Flow não estima os dias de estoque. Conta: Estoque CMV agora ÷ consumo médio diário dos últimos ${EST_DIAS_JANELA} dias, a custo.`:`Sem consumo (venda, produção, desperdício ou saída) nos últimos ${EST_DIAS_JANELA} dias, não dá para estimar. Conta: Estoque CMV agora ÷ consumo médio diário, a custo.`;
        return `<div class="kpi" data-pos-dias="${d.dias!=null?d.dias.toFixed(2):''}" data-pos-dias-motivo="${d.motivo}" title="${esc(dica)}"><div class="ic ic-navy">${ico('cash')}</div><div class="k-lbl">Dias de estoque</div><div class="k-val">${v}</div><div class="k-sub" style="color:var(--soft)">${esc(sub)}</div></div>`;})()}
      <div class="kpi"><div class="ic ic-gold">${ico('cash')}</div><div class="k-lbl">Estoque CMV no último fechamento</div><div class="k-val">${ultReg?fmtBRL(+ultReg.ef||0):'—'}</div><div class="k-sub" style="color:var(--soft)">${ultReg?('CMV fechado em '+fmtDataBR(ultReg.data)):'nenhum fechamento ainda'}</div></div>
      <div class="kpi"><div class="ic ${nComprar?'ic-red':'ic-green'}">${ico('cmv')}</div><div class="k-lbl">Itens a comprar</div><div class="k-val" style="color:${nComprar?'var(--red)':'var(--green)'}">${nComprar}</div><div class="k-sub" style="color:var(--soft)">abaixo do mínimo</div></div>
      <div class="kpi"><div class="ic ic-gold">${ico('mc')}</div><div class="k-lbl">Compra prevista</div><div class="k-val">${fmtBRL(totalCompras)}</div><div class="k-sub" style="color:var(--soft)">para repor o mínimo</div></div>
      <div class="kpi"><div class="ic ic-navy">${ico('profit')}</div><div class="k-lbl">Fora do CMV</div><div class="k-val">${fmtBRL(valorFora)}</div><div class="k-sub" style="color:var(--soft)">${itFora.length} itens · limpeza, materiais… · total ${fmtBRL(valorTotal)}</div></div>
    </div>
    ${estAlertasHTML(items,CHIPS)}</section>`:`<div class="card card-pad" style="padding:10px 14px;margin-bottom:14px;font-size:12.5px;color:var(--muted)">Saldo de <b>${armazensPermitidos().map(a=>esc(a.nome)).join(', ')}</b>. Só os produtos liberados para o seu setor aparecem aqui; a contagem e a requisição usam a mesma lista.</div>`}
    <div class="section-head est-pos-bar no-print" id="estPosBar" data-fixa="posicao" data-fixa-n="${(estoqueCmvF!=='todos'?1:0)+(estoqueUniF?1:0)+(estoqueFiltro!=='Todos'?1:0)}" style="flex-wrap:wrap;gap:10px"><div class="pill-filter" style="margin:0">${[['todos','Todos'],['cmv','Só CMV'],['fora','Fora do CMV']].map(([k,l])=>`<button class="${estoqueCmvF===k?'on':''}" onclick="estoqueCmvF='${k}';viewEstoque()">${l}</button>`).join('')}</div>${estUniPillsHTML(baseCat)}
      ${mselHTML('estCatDd',{rot:'Categoria',todos:'Todas',sel:estoqueFiltro==='Todos'?'':estoqueFiltro,ops:cats.filter(c=>c!=='Todos').map(c=>({k:c,n:items.filter(x=>x.cat===c).length})),nTodos:items.length,cb:'estCatSet',buscaPh:'Buscar categoria…'})}
      <input class="input" id="estBusca" data-fixa-busca value="${esc(buscaEst)}" placeholder="🔎 Buscar insumo..." oninput="buscaEst=this.value;filtrarLinhas(this,'#estoqueTbody')">
      ${estPosColsHTML(COMP)}</div>
    <div class="card"><div class="scroll-x"><table class="tc est-pos">
      <thead><tr>${thS('estoque','Insumo','nome')}${thS('estoque','Mínimo','min',1)}${thS('estoque','Mínimo alta','minAlta',1,'Mínimo da alta temporada (opcional). Só vale na Lista de Compras, com o modo alta temporada ligado')}${CRIT?thS('estoque','Crítico','crit',1):''}${VCOMPRA?thS('estoque','Compra','compra',0,'Comprado, aguardando chegada (marcado na Lista de Compras)'):''}${MULTI?ARMS.map(a=>`<th class="num" title="Saldo em ${esc(a.nome)}">${esc(estArmCurto(a))}</th>`).join('')+(souDoPrincipal()?thS('estoque','Total','atual',1):''):thS('estoque','Total (todos os armazéns)','atual',1)}${thS('estoque','Em pacotes','pacotes',1)}<th class="num" title="Dias de estoque pelo consumo dos últimos 30 dias (vendas baixadas, perdas e saídas)">Cobertura</th>${COMP?thS('estoque','Categoria','grupo')+thS('estoque','Subcategoria','sub')+thS('estoque','Fornecedor','fornecedor'):''}${VCUSTO?thS('estoque','Custo médio','custo',1)+thS('estoque','Última compra','ultCompra',1):''}${VPORC?`<th class="num" title="Subprodutos com porção definida no cadastro: custo médio × tamanho da porção">Custo por porção</th>`:''}${thS('estoque','Unid.','uni',1)}</tr></thead>
      <tbody id="estoqueTbody" onfocusout="estPosSaiu(event)">${filt.map(x=>`
        <tr data-ins="${x.ins.id}" data-busca="${esc([x.nome,x.cat,x.sub,x.fornecedor,insFornAtual(x.ins)].filter(Boolean).join(' '))}">
          <td><a onclick="estKardex('${x.ins.id}')" title="Ver o kardex (histórico de entradas e saídas)" style="font-weight:700;cursor:pointer">${esc(x.nome)}</a>${x.ins.tipo==='preparado'?'<div style="font-size:11px;color:var(--gold);font-weight:600">subproduto</div>':''}</td>
          <td class="num">${souDoPrincipal()&&podeIdeal()?`<input class="input" type="number" step="0.01" style="width:74px;text-align:right" value="${estIdealVal(x,'min')}" placeholder="0" title="Estoque mínimo: abaixo dele, o produto entra na lista de compras, que sugere completar até ele${estEhPorc(x.ins)?' (em porções)':''}" oninput="estIdealSet('${x.ins.id}','estoqueMin',this.value)" onchange="estPosIdealMudou(this)">`:`<span style="color:var(--muted)">${x.min?(estEhPorc(x.ins)?estQP(x.ins,x.min,true):estQ(x.min)):'—'}</span>`}${estEhPorc(x.ins)?'<div class="gp-mini">porções</div>':''}</td>
          <td class="num" data-min-alta>${x.ins.tipo==='preparado'?'<span style="color:var(--soft)" title="Só para produto comprado">—</span>':souDoPrincipal()&&podeIdeal()?`<input class="input" type="number" step="0.01" min="0" style="width:74px;text-align:right" value="${estIdealVal(x,'alta')}" placeholder="—" title="Mínimo da alta temporada. Vazio = usa o mínimo comum" oninput="estIdealSet('${x.ins.id}','estoqueMinAlta',this.value)" onchange="estPosIdealMudou(this)">`:`<span style="color:var(--muted)">${x.minAlta?estQ(x.minAlta):'—'}</span>`}</td>
          ${CRIT?`<td class="num">${souDoPrincipal()&&podeIdeal()?`<input class="input" type="number" step="0.01" style="width:74px;text-align:right;${x.crit>0&&x.atual<=x.crit?'border-color:var(--red);color:var(--red);font-weight:700':''}" value="${estIdealVal(x,'crit')}" placeholder="—" title="Estoque crítico (ponto de pedido): ao chegar aqui, entra na lista de compras. Vazio = usa o mínimo.${estEhPorc(x.ins)?' Em porções.':''}" oninput="estIdealSet('${x.ins.id}','estoqueCrit',this.value)" onchange="estPosIdealMudou(this)">`:`<span style="color:${x.crit>0&&x.atual<=x.crit?'var(--red)':'var(--muted)'}">${x.crit?(estEhPorc(x.ins)?estQP(x.ins,x.crit,true):estQ(x.crit)):'—'}</span>`}</td>`:''}
          ${VCOMPRA?`<td class="tc-full est-compra-td">${estCompraTagHTML(x.ins)}</td>`:''}
          ${MULTI?ARMS.map(a=>{const v=estSaldoArm(x.ins,a.id);return `<td class="num" style="${v<-0.0005?'color:var(--red);font-weight:700':''}" title="${v<-0.0005?'Saldo negativo: saiu mais do que entrou neste armazém':''}${v&&estEhPorc(x.ins)?estQReqBase(v,x.ins):''}">${v?(estEhPorc(x.ins)?estQP(x.ins,v,true):estQ(v)):'<span style=\"color:var(--soft)\">—</span>'}</td>`;}).join('')+(souDoPrincipal()?`<td class="num"><b>${estAtualCel(x)}</b></td>`:''):`<td class="num"><b>${estAtualCel(x)}</b></td>`}
          <td class="num">${estPacotesCel(x,SEMEMB)}</td>
          <td class="num">${(function(){const i=estInfoProduto(x.ins);return i.cob==null?'<span style="color:var(--soft)" title="Sem consumo registrado nos últimos 30 dias">—</span>':`<span style="font-weight:600;color:${i.ruptura?'var(--red)':i.cob<15?'var(--amber)':'var(--green)'}" title="${fmtN(i.cons.diario,2)} ${uSym(x.uni)}/dia">${Math.round(i.cob)} d</span>`;})()}</td>
          ${COMP?`<td>${ehInsumoCMV(x.ins)?`<span class="tag tag-gray">CMV</span>`:`<span class="tag tag-amber" title="Não entra na apuração do CMV">${esc(x.grupo)}</span>`}</td>
          <td>${(x.sub||x.cat)?`<span style="font-size:12.5px">${esc(x.sub||x.cat)}</span>`:'<span style="color:var(--soft)">—</span>'}</td>
          <td><span style="font-size:12.5px;color:var(--muted)" title="Último fornecedor pelas notas. Para escolher outro, use a Lista de Compras.">${esc(insFornAtual(x.ins)==='Sem fornecedor'?'—':insFornAtual(x.ins))}</span></td>`:''}
          ${VCUSTO?`<td class="num">${fmtBRL(x.custo)}</td><td class="num">${estUltCompraCel(x)}</td>`:''}${VPORC?`<td class="num">${estCustoPorcaoCel(x)}</td>`:''}
          <td class="num">${uSym(x.uni)}</td>
        </tr>`).join('')}</tbody>
    </table></div></div>`;
    if(estPosSoTopo)return estPosTrocaTopo(_posHtml);
    $('#view').innerHTML=_posHtml;
    if(buscaEst){const _e=$('#estBusca');if(_e)filtrarLinhas(_e,'#estoqueTbody');}
    return;
  }

  // ===== LISTA DE COMPRAS =====
  const TODOS=!!LC.todos;   // "Mostrar todos" (#97): todos os produtos comprados, com quantidade 0 para quem não precisa
  const baseLc=TODOS?items.filter(x=>x.ins.tipo!=='preparado'&&!estCompraAtiva(x.ins)):comprarList;
  const AG=LC_AGRUP[LC.agrup]||LC_AGRUP.fornecedor;const chaves=[...new Set(baseLc.map(AG.de))].sort((a,b)=>a.localeCompare(b,'pt'));
  LC.sel=(LC.sel||[]).filter(k=>chaves.includes(k));const filtrada=(LC.sel.length?baseLc.filter(x=>LC.sel.includes(AG.de(x))):baseLc).filter(x=>!LC_CRIT||lcNivel(x)===0);   // LC_CRIT: o indicador "No crítico" filtra
  const byForn={};filtrada.forEach(x=>{const k=AG.de(x);(byForn[k]=byForn[k]||[]).push(x);});
  const forns=Object.keys(byForn).sort((a,b)=>a.localeCompare(b,'pt'));const totalFiltro=TODOS?filtrada.reduce((s,x)=>s+x.custo*lcQtdTela(x),0):filtrada.reduce((s,x)=>s+x.totalPrevisto,0);
  const lcOps=chaves.map(k=>{const xs=baseLc.filter(x=>AG.de(x)===k);return {k,n:xs.length,t:xs.reduce((s,x)=>s+(TODOS?x.custo*lcQtdTela(x):x.totalPrevisto),0)};});
  const noGrupo=x=>!LC.sel.length||LC.sel.includes(AG.de(x));
  const esperaList=items.filter(x=>x.espera&&!estCompraAtiva(x.ins)&&noGrupo(x));
  const puladosList=items.filter(x=>x.pulado&&!estCompraAtiva(x.ins)&&(x.comprar||x.necessidade>0.0005)&&noGrupo(x));
  const hoje=new Date().toLocaleDateString('pt-BR');
  /* subabas (em vez das seções empilhadas): Comprar sempre; as outras só quando têm item. A subaba (LC.sub) não vai para o aparelho. */
  const nProd=items.filter(x=>x.produzir>0.0005).length;
  const lcSubs=[['comprar','Comprar',TODOS?null:comprarList.length],['produzir','Produzir',nProd],['comprados','Comprados',compradosList.length],['espera','Em espera',esperaList.length],['pulados','Não vou comprar',puladosList.length]]
    .filter(([k,,n])=>k==='comprar'||n>0);
  const lcSub=lcSubs.some(([k])=>k===LC.sub)?LC.sub:'comprar';
  _lcSubNomes={comprar:(TODOS?baseLc:comprarList).map(x=>x.nome),produzir:items.filter(x=>x.produzir>0.0005).map(x=>x.nome),comprados:compradosList.map(x=>x.nome),espera:esperaList.map(x=>x.nome),pulados:puladosList.map(x=>x.nome),_atual:lcSub,_rot:Object.fromEntries(lcSubs.map(([k,l])=>[k,l]))};
  if(lcSub!=='comprar'){LC.porc=true;LC.espera=true;LC.pulados=true;}
  const FUNIL=LC.visao==='funil';if(FUNIL||lcSub!=='comprar')LC_CRIT=false;
  const lcK={total:comprarList.reduce((s,x)=>s+x.totalPrevisto,0),nItens:comprarList.length,meta:metaCompraSemana(),nCrit:comprarList.filter(x=>lcNivel(x)===0).length,
    nForn:new Set(comprarList.map(lcLoteForn)).size,nComp:compradosList.length,nAtras:compradosList.filter(x=>x.ins.compra.previsao&&x.ins.compra.previsao<hojeISO()).length};   // dentro da subaba a seção abre sempre
  const lcSubHTML=subabasHTML(lcSubs.map(([k,l,n])=>[k,l,n?{pos:` <span class="lc-sub-n">${n}</span>`}:{}]),lcSub,k=>`lcSet('sub','${k}')`,{cls:'no-print',rot:'Seções da Lista de Compras'});
  $('#view').innerHTML=`
  ${estTabsHTML()}
  <div class="print-only" style="margin-bottom:14px">
    <div style="font-family:'Inter',system-ui,sans-serif;font-size:22px;font-weight:700">Lista de Compras</div>
    <div style="font-size:13px;color:#555">${esc((DB.conta&&DB.conta.restaurante)||'Restaurante')} · ${hoje} · por ${AG.rot}${LC.sel.length?' · '+LC.sel.map(esc).join(', '):''}</div>
  </div>
  ${estAltaFaixaHTML(items)}
  ${FUNIL?lcKpisHTML(lcK)+lcFunilHTML({comprarList,esperaList,compradosList,AG,nPulados:puladosList.length}):`${lcSubHTML}${lcSub!=='comprar'&&LC_Q?`<div class="no-print gp-mini lc-busca-ativa" style="margin:-6px 0 12px">Buscando <b>"${esc(LC_Q)}"</b>. <a class="gp-link" onclick="LC_Q='';viewEstoque()">Limpar a busca</a></div>`:''}${lcSub==='produzir'?lcProduzirHTML(items)
    :lcSub==='comprados'?lcCompradosHTML(compradosList):lcSub==='espera'?lcEsperaHTML(esperaList,AG):lcSub==='pulados'?lcPuladosHTML(puladosList)
    :lcKpisHTML(lcK)+(LC_CRIT?`<div class="no-print lc-filtro-crit">Mostrando só os itens no crítico. <a class="gp-link" onclick="lcCritSet(false)">Ver todos</a></div>`:'')+`<div class="no-print lc-calc-link">${UX_SVG(UX_P.calc)}Quanto comprar para N porções? <a class="gp-link" onclick="estoqueTab='porcoes';viewEstoque()">Calcular porções</a></div>`
      +lcPedidoHTML({forns,byForn,filtrada,totalFiltro,AG,lcOps,TODOS,nLista:comprarList.length,nComprados:compradosList.length,nEspera:esperaList.length})}`}`;
  if(estoqueTab==='compras'&&LC_Q)lcFiltrar(LC_Q);
  lcSelBarRefresh();
}

