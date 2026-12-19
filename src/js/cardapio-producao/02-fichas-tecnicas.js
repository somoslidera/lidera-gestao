/* ===================== FICHAS TÉCNICAS ===================== */
const icoFicha=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 11h6M9 15h4"/></svg>`;
const icoCopy=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>`;
function hoje(){try{return new Date().toLocaleDateString('pt-BR');}catch(e){return '';}}
let fichaFiltro='Todas', buscaFicha='';
function viewFichas(){
  $('#topActions').innerHTML=`<button class="btn btn-primary" onclick="editFicha()">${icoPlus} Nova ficha</button>`
    +`<button class="btn btn-ghost" onclick="novoPreparado()">${icoPlus} Novo preparado</button>`
    +`<button class="btn btn-ghost" onclick="simularPreco()">${ico('mc')} Simular preço</button>`
    +ddMais(`<button class="btn btn-ghost" onclick="editModular()">${icoPlus} Nova ficha modular</button>`
    +`<button class="btn btn-ghost" onclick="gerenciarCategorias('prato')">≡ Categorias de prato</button>`
    +`<button class="btn btn-ghost" onclick="baixarModeloFichas()">⬇ Baixar modelo (planilha)</button>`
    +`<label class="btn btn-ghost" style="cursor:pointer">⬆ Importar planilha<input type="file" accept=".csv,.xlsx,.xls" style="display:none" onchange="importarFichas(this)"></label>`
    +(estMultiArm()?`<button class="btn btn-ghost" onclick="fichasArmLoteModal()">🏬 Estoque de saída em lote</button>`:'')
    +(fichaSetorPode()?`<button class="btn btn-ghost" onclick="fichasSetorAbrir()">🧭 Setor em lote</button>`:'')
+(recursoOn('subprodLote')&&souAdminConta()?`<button class="btn btn-ghost" onclick="subprodLoteAbrir()">📦 Subprodutos em lote</button>`:''));
  const fichas=Object.values(DB.fichas);
  const preparados=Object.values(DB.insumos).filter(i=>i.tipo==='preparado');
  const modulares=Object.values(DB.modulares||{});
  const cats=['Todas',...new Set(fichas.map(f=>f.cat).filter(Boolean))];
  if(modulares.length)cats.push('Modular');
  if(preparados.length)cats.push('Preparado');
  if(fichas.some(f=>fRev(f)))cats.push('Produtos finais');
  const semArm=estMultiArm()?fichas.filter(f=>!f.armVenda).length:0;if(semArm)cats.push('Sem estoque de saída');
  const pend=recPendencias();const pendOrf=Object.values(pend.orf).flat();const pendRec=new Set([...pendOrf,...pend.uni].map(u=>u.tipo+':'+u.id));const nOrfRec=insRecN(pendOrf),nUniRec=insRecN(pend.uni);if(pendRec.size)cats.push('Com pendência');
  if(!cats.includes(fichaFiltro))fichaFiltro='Todas';
  const T=totaisGerais();const fixosPct=T.fixosPct||0;
  let cards='';
  if(fichaFiltro!=='Preparado'&&fichaFiltro!=='Modular'){
    const ff=fichaFiltro==='Todas'?fichas:fichaFiltro==='Sem estoque de saída'?fichas.filter(f=>!f.armVenda):fichaFiltro==='Produtos finais'?fichas.filter(f=>fRev(f)):fichaFiltro==='Com pendência'?fichas.filter(f=>pendRec.has('ficha:'+f.id)):fichas.filter(f=>f.cat===fichaFiltro);
    cards+=ff.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(f=>fichaCard(f,fixosPct)).join('');
  }
  if(fichaFiltro==='Todas'||fichaFiltro==='Modular')cards+=modulares.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(m=>modularFichaCard(m)).join('');
  if(fichaFiltro==='Todas'||fichaFiltro==='Preparado')cards+=preparados.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(p=>preparadoCard(p)).join('');
  if(fichaFiltro==='Com pendência')cards+=preparados.filter(p=>pendRec.has('prep:'+p.id)).sort((a,b)=>a.nome.localeCompare(b.nome)).map(p=>preparadoCard(p)).join('');
  // região de avisos (antes era uma faixa vermelha acima da lista, que empurrava as fichas): "Ver e corrigir" é a ação do aviso.
  // Ignorar vale até abrir o Flow de novo, ou até a quantidade mudar; o filtro "Com pendência" continua na tela.
  if(pendRec.size)avisoDaTela({id:'avFichasPend',tipo:'erro',fixo:true,
    titulo:nOrfRec?nOrfRec+' receita'+(nOrfRec>1?'s':'')+' com ingrediente apagado.':nUniRec+' receita'+(nUniRec>1?'s':'')+' com quantidade lançada em unidade diferente da do produto.',
    texto:nOrfRec?'O produto saiu do cadastro e a linha parou de contar no custo. Confira se falta substituto ou se é só tirar a linha antiga.'+(nUniRec?' '+nUniRec+' receita'+(nUniRec>1?'s':'')+' com quantidade lançada em unidade diferente da do produto.':''):'',
    acoes:[{rotulo:'Ver e corrigir',primaria:true,fn:fichasPendModal}],ignorar:'sessao',chave:'fichasPend:'+nOrfRec+':'+nUniRec,vale:()=>current==='fichas'});
  else avisoFechar('avFichasPend');
  const temAlgo=cards!=='';
  $('#view').innerHTML=`
  <div class="section-head" data-fixa="fichas" data-fixa-n="${fichaFiltro==='Todas'?0:1}">${mselHTML('fichaCatDd',{rot:'Mostrar',todos:'Todas',sel:fichaFiltro==='Todas'?'':fichaFiltro,nTodos:fichas.length+preparados.length+modulares.length,cb:'fichaCatSet',buscaPh:'Buscar categoria…',
      ops:cats.filter(c=>c!=='Todas').map(c=>({k:c,n:c==='Preparado'?preparados.length:c==='Modular'?modulares.length:c==='Produtos finais'?fichas.filter(f=>fRev(f)).length:c==='Sem estoque de saída'?semArm:c==='Com pendência'?pendRec.size:fichas.filter(f=>f.cat===c).length,cor:(c==='Sem estoque de saída'||c==='Com pendência')?'var(--red)':''}))})}
    <input class="input" id="fichaBusca" data-fixa-busca value="${esc(buscaFicha)}" style="max-width:260px" placeholder="🔎 Buscar ficha por nome..." oninput="buscaFicha=this.value;filtrarCards(this,'#fgrid')"></div>
  ${temAlgo?`<div class="fgrid fgrid2" id="fgrid">${fichaNovaCard(fichaFiltro)}${cards}</div>`:emptyState('Nenhuma ficha técnica','Monte seus pratos a partir dos insumos.','editFicha()')}`;
  if(buscaFicha){const _e=$('#fichaBusca');if(_e)filtrarCards(_e,'#fgrid');}
}
/* marcar em lote quais preparados são subproduto (estoque próprio). Começa com todos marcados: o dono desmarca o que é feito na hora.
   Só administrador, porque muda como a venda baixa o estoque. */
function souAdminConta(){return !MEMBRO_PERMS||MEMBRO_NIVEL==='admin';}
let _slSel=null,_slCat='',_slQ='';
function subprodLotePreps(){return Object.values(DB.insumos||{}).filter(i=>i&&i.tipo==='preparado').sort((a,b)=>a.nome.localeCompare(b.nome));}
function subprodLoteVisivel(i){return (!_slCat||i.cat===_slCat)&&(!_slQ||lmNorm(i.nome).includes(lmNorm(_slQ)));}
function subprodLoteVisiveis(){return subprodLotePreps().filter(subprodLoteVisivel);}
/* quantas mudanças caem em preparados escondidos pelo filtro (a lista nasce toda marcada, inclusive o que o filtro esconde) */
function subprodLoteFora(muds){return muds.filter(i=>!subprodLoteVisivel(i)).length;}
/* o botão sempre abre do zero: tudo marcado, sem filtro (seleção de outra abertura ou de outra conta não vale) */
function subprodLoteAbrir(){_slSel=null;_slCat='';_slQ='';subprodLoteModal();}
function subprodLoteModal(){if(!recursoOn('subprodLote'))return toast('Este recurso não está liberado para esta conta');if(!souAdminConta())return toast('Só o administrador marca subprodutos em lote');
const preps=subprodLotePreps();if(!preps.length)return toast('Nenhum preparado cadastrado');
if(!_slSel)_slSel=new Set(preps.map(i=>i.id));
const cats=[...new Set(preps.map(i=>i.cat).filter(Boolean))].sort(),nSub=preps.filter(i=>i.estocavel).length;
modal(`<div class="modal-head"><h3>Subprodutos em lote</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
<div class="modal-body">
<div class="gp-mini" style="margin-bottom:8px">Marcado = <b>subproduto</b>: é produzido antes e guardado, tem estoque próprio, entra pela Produção e a venda baixa dele (não do bruto). Desmarcado = feito na hora. A lista começa com todos marcados: desmarque o que é feito na hora. Hoje: ${nSub} de ${preps.length} são subproduto.</div>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><select class="input" style="max-width:200px" onchange="_slCat=this.value;subprodLoteFiltrar()"><option value="">Todas as categorias</option>${cats.map(c=>`<option value="${esc(c)}" ${_slCat===c?'selected':''}>${esc(c)}</option>`).join('')}</select><input class="input" style="max-width:220px" placeholder="Buscar preparado" value="${esc(_slQ)}" oninput="_slQ=this.value;subprodLoteFiltrar()"><button class="btn btn-ghost" onclick="subprodLoteMarcar(true)">Marcar todos</button><button class="btn btn-ghost" onclick="subprodLoteMarcar(false)">Desmarcar todos</button></div>
<div id="sl_lista" style="max-height:44vh;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:4px 10px">${preps.map(i=>`<label data-id="${esc(i.id)}" style="display:${subprodLoteVisivel(i)?'flex':'none'};gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line);font-size:13px;cursor:pointer"><input type="checkbox" ${_slSel.has(i.id)?'checked':''} onchange="subprodLoteToggle(this)" style="width:16px;height:16px"><span style="flex:1;min-width:0">${esc(i.nome)} <span class="gp-mini">${esc(i.cat||'')}</span></span><span class="gp-mini" style="white-space:nowrap">hoje: ${i.estocavel?'subproduto':'na hora'}</span></label>`).join('')}<div id="sl_vazio" class="gp-mini" style="padding:10px 0;display:none">Nenhum preparado com esse filtro.</div></div>
<div id="sl_resumo" style="font-size:13px;margin-top:10px"></div>
</div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="subprodLoteAplicar()">Aplicar</button></div>`,true);subprodLoteFiltrar();}
function subprodLoteToggle(cb){const el=cb.closest('[data-id]');if(!el||!_slSel)return;const id=el.getAttribute('data-id');cb.checked?_slSel.add(id):_slSel.delete(id);subprodLoteResumo();}
/* filtra no lugar, sem redesenhar a janela (redesenhar no meio de um clique perdia o clique) */
function subprodLoteFiltrar(){let n=0;document.querySelectorAll('#sl_lista [data-id]').forEach(el=>{const i=DB.insumos[el.getAttribute('data-id')],v=!!i&&subprodLoteVisivel(i);el.style.display=v?'flex':'none';if(v)n++;});
const vz=document.getElementById('sl_vazio');if(vz)vz.style.display=n?'none':'block';subprodLoteResumo();}
function subprodLoteMarcar(on){if(!_slSel)return;subprodLoteVisiveis().forEach(i=>on?_slSel.add(i.id):_slSel.delete(i.id));
document.querySelectorAll('#sl_lista [data-id]').forEach(el=>{const cb=el.querySelector('input');if(cb)cb.checked=_slSel.has(el.getAttribute('data-id'));});subprodLoteResumo();}
function subprodLoteMudancas(){const ps=subprodLotePreps();return {vira:ps.filter(i=>_slSel.has(i.id)&&!i.estocavel),deixa:ps.filter(i=>!_slSel.has(i.id)&&i.estocavel)};}
function subprodLoteResumo(){const el=document.getElementById('sl_resumo');if(!el||!_slSel)return;const {vira,deixa}=subprodLoteMudancas(),fora=subprodLoteFora([...vira,...deixa]);
el.innerHTML=`<b>${_slSel.size}</b> marcado(s). Ao aplicar: <b>${vira.length}</b> passa(m) a ser subproduto · <b>${deixa.length}</b> deixa(m) de ser.${fora?` <span style="color:var(--amber);font-weight:600">${fora} dessas mudanças estão fora do filtro atual.</span>`:''}`;}
function subprodLoteAplicar(){if(!recursoOn('subprodLote')||!souAdminConta()||!_slSel)return;const {vira,deixa}=subprodLoteMudancas();
if(!vira.length&&!deixa.length){_slSel=null;closeModal();return toast('Nada mudou');}
const comSaldo=deixa.filter(i=>Math.abs(+i.estoqueAtual||0)>0.0005),fora=subprodLoteFora([...vira,...deixa]);
const txt=(vira.length?'<p><b>'+vira.length+'</b> preparado(s) passam a ser subproduto: ganham estoque próprio, com o saldo que já estiver registrado (nada é zerado), e a venda passa a baixar deles, não do bruto.</p>':'')
+(fora?'<p style="color:var(--amber);font-weight:600">Atenção: '+fora+' dessas mudanças são de preparados fora do filtro atual.</p>':'')
+(deixa.length?'<p><b>'+deixa.length+'</b> deixam de ser subproduto'+(comSaldo.length?' ('+comSaldo.length+' com saldo em estoque, que deixa de ser controlado: '+comSaldo.slice(0,5).map(i=>esc(i.nome)).join(', ')+(comSaldo.length>5?'…':'')+')':'')+'.</p>':'');
uxConfirma({titulo:'Aplicar subprodutos em lote?',texto:txt,sim:'Aplicar',nao:'Voltar',perigo:true},()=>{if(!_slSel)return;const m=subprodLoteMudancas();
m.vira.forEach(i=>{i.estocavel=true;if(!i.estoquePor||typeof i.estoquePor!=='object')i.estoquePor={principal:+i.estoqueAtual||0};});
m.deixa.forEach(i=>{i.estocavel=false;});
_slSel=null;save();closeModal();toast(m.vira.length+' agora são subproduto · '+m.deixa.length+' deixaram de ser',6000);viewFichas();});
const u=document.getElementById('uxConfirm');if(u)u.style.zIndex=600;/* a confirmação (z 400) ficaria atrás desta janela (z 500) */}
/* definir o estoque de saída de várias fichas de uma vez (seção 4): filtro por categoria e busca, marcar todas, aplicar */
let _flSel=new Set(),_flCat='',_flQ='';
function fichasArmLoteModal(){const arms=setoresSemPrincipal();if(!arms.length)return toast('Cadastre os estoques de setor em Estoque › configurar');
  const fichas=Object.values(DB.fichas).sort((a,b)=>a.nome.localeCompare(b.nome));const cats=[...new Set(fichas.map(f=>f.cat).filter(Boolean))].sort();
  const vis=fichas.filter(f=>(!_flCat||f.cat===_flCat)&&(!_flQ||lmNorm(f.nome).includes(lmNorm(_flQ))));
  modal(`<div class="modal-head"><h3>Estoque de saída em lote</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="gp-mini" style="margin-bottom:8px">Marque as fichas, escolha o estoque e aplique. A baixa por venda passa a sair desse estoque. ${fichas.filter(f=>!f.armVenda).length} ficha(s) ainda sem estoque de saída.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><select class="input" style="max-width:200px" onchange="_flCat=this.value;fichasArmLoteModal()"><option value="">Todas as categorias</option>${cats.map(c=>`<option ${_flCat===c?'selected':''}>${esc(c)}</option>`).join('')}</select><input class="input" style="max-width:220px" value="${esc(_flQ)}" placeholder="🔎 Buscar" oninput="_flQ=this.value;fichasArmLoteModal();setTimeout(()=>{const i=document.querySelector('#fl_q');if(i){i.focus();i.setSelectionRange(99,99);}},30)" id="fl_q"><button class="btn btn-ghost btn-sm" onclick="fichasArmLoteMarcar()">${vis.every(f=>_flSel.has(f.id))&&vis.length?'Desmarcar':'Marcar'} as ${vis.length} visíveis</button></div>
    <div style="max-height:44vh;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:4px 10px">${vis.map(f=>`<label style="display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line);font-size:13px;cursor:pointer"><input type="checkbox" ${_flSel.has(f.id)?'checked':''} onchange="this.checked?_flSel.add('${f.id}'):_flSel.delete('${f.id}');const c=document.querySelector('#fl_n');if(c)c.textContent=_flSel.size" style="width:16px;height:16px"><span style="flex:1;min-width:0">${esc(f.nome)} <span class="gp-mini">${esc(f.cat||'')}</span></span><span class="gp-mini" style="${f.armVenda?'':'color:var(--red)'}">${f.armVenda&&estArm(f.armVenda)?esc(estArmNome(f.armVenda)):'sem estoque'}</span></label>`).join('')||'<div class="gp-mini" style="padding:10px 0">Nenhuma ficha com esse filtro.</div>'}</div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px"><span style="font-size:13px"><b id="fl_n">${_flSel.size}</b> marcada(s) →</span><select class="input" id="fl_arm" style="max-width:220px">${arms.map(a=>`<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('')}</select><button class="btn btn-primary" onclick="fichasArmLoteAplicar()">Aplicar</button></div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="_flSel=new Set();closeModal()">Fechar</button></div>`,true);}
function fichasArmLoteVisiveis(){return Object.values(DB.fichas).filter(f=>(!_flCat||f.cat===_flCat)&&(!_flQ||lmNorm(f.nome).includes(lmNorm(_flQ))));}
function fichasArmLoteMarcar(){const v=fichasArmLoteVisiveis().map(f=>f.id);if(!v.length)return;const todas=v.every(id=>_flSel.has(id));v.forEach(id=>todas?_flSel.delete(id):_flSel.add(id));fichasArmLoteModal();}
function fichasArmLoteAplicar(){const arm=(($('#fl_arm')||{}).value)||'';if(!arm||!estArm(arm))return toast('Escolha o estoque');if(!_flSel.size)return toast('Marque ao menos uma ficha');let n=0;_flSel.forEach(id=>{const f=DB.fichas[id];if(f){f.armVenda=arm;n++;}});_flSel=new Set();save();toast(n+' ficha(s) agora saem de '+estArmNome(arm));fichasArmLoteModal();if(typeof viewFichas==='function'&&document.querySelector('#fgrid'))viewFichas();}
/* ===== Setor da ficha escolhido à mão (#144) =====
   f.setores (pratos) e ins.setores (preparados) guardam ids de setor. Com escolha, a previsão da Nova requisição mostra o item
   só nesses setores (estReqSetoresDaFicha / estReqInsRel); sem escolha (ou só com setor apagado), vale a maioria dos ingredientes. */
function fichaSetorPode(){return estMultiArm()&&setoresSemPrincipal().length>0&&(!MEMBRO_PERMS||MEMBRO_PERMS.includes('fichas'));}
/* o preparado é produto: o setor dele é o mesmo "Disponível nos setores" do cadastro, que só administrador e gerente alteram */
function prepSetorPode(){return fichaSetorPode()&&podeEditarSetoresProduto();}
function fichaSetoresValidos(l){return Array.isArray(l)?l.filter(id=>id!==EST_ARM_PRINCIPAL&&estArm(id)):[];}
function fichaSetorNomes(l){return l.map(id=>estArmNome(id)).join(', ');}
/* o que vale hoje para o item: escolhido à mão, pela maioria dos ingredientes ou em todos os setores */
function fichaSetorResumo(x,tipo){const esc1=fichaSetoresValidos(x&&x.setores);if(esc1.length)return {modo:'mao',txt:fichaSetorNomes(esc1)};
  let ded=null;try{ded=tipo==='prep'?estReqSetoresDosComps(x&&x.comps,new Set([x&&x.id])):estReqSetoresDosComps(x&&x.comps);}catch(e){ded=null;}
  return ded&&ded.length?{modo:'maioria',txt:fichaSetorNomes(ded)}:{modo:'todos',txt:'todos os setores'};}
function fichaSetorCampoHTML(x,tipo){if(!fichaSetorPode())return '';x=x||{};const sel=fichaSetoresValidos(x.setores);const r=fichaSetorResumo(x,tipo);
  const hoje=r.modo==='mao'?'':' · hoje: '+(r.modo==='maioria'?'pela maioria dos ingredientes, '+esc(r.txt):'sem setor nos ingredientes, aparece em todos');
  return `<div class="field" data-ficha-setor><label>Setor <span class="hint">em qual previsão da requisição ${tipo==='prep'?'o preparado':'o prato'} aparece · vazio = pela maioria dos ingredientes${hoje}</span></label><div style="display:flex;gap:8px 14px;flex-wrap:wrap;padding:4px 0">${setoresSemPrincipal().map(a=>`<label style="display:flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;min-height:30px"><input type="checkbox" class="f_setor" value="${esc(a.id)}" ${sel.includes(a.id)?'checked':''} style="width:16px;height:16px;accent-color:var(--navy)"> ${esc(a.nome)}</label>`).join('')}</div></div>`;}
/* lê os setores marcados na tela; sem o campo na tela, devolve o que já estava gravado */
function fichaSetorLer(antes){const cbs=document.querySelectorAll('input.f_setor');if(!cbs.length)return Array.isArray(antes)?antes.slice():[];return [...cbs].filter(c=>c.checked).map(c=>c.value);}
/* em lote: marcar fichas (e preparados) por categoria ou busca, escolher um ou mais setores e aplicar; Limpar volta à maioria */
let _fsSel=new Set(),_fsCat='',_fsQ='',_fsArms=new Set();
function fichasSetorItens(){const L=Object.values(DB.fichas||{}).map(f=>({k:'f:'+f.id,x:f,tipo:'ficha',cat:f.cat||''}));
  if(prepSetorPode())Object.values(DB.insumos||{}).filter(i=>i&&i.tipo==='preparado').forEach(i=>L.push({k:'p:'+i.id,x:i,tipo:'prep',cat:i.cat||'Preparado'}));
  return L.sort((a,b)=>(a.x.nome||'').localeCompare(b.x.nome||''));}
function fichasSetorVisiveis(){return fichasSetorItens().filter(it=>(!_fsCat||it.cat===_fsCat)&&(!_fsQ||lmNorm(it.x.nome||'').includes(lmNorm(_fsQ))));}
function fichasSetorAbrir(){_fsSel=new Set();_fsCat='';_fsQ='';_fsArms=new Set();fichasSetorModal();}
function fichasSetorModal(){if(!fichaSetorPode())return toast('Cadastre os estoques de setor em Estoque › configurar');
  const itens=fichasSetorItens();const cats=[...new Set(itens.map(it=>it.cat).filter(Boolean))].sort();const vis=fichasSetorVisiveis();const arms=setoresSemPrincipal();
  const nMao=itens.filter(it=>fichaSetoresValidos(it.x.setores).length).length;
  modal(`<div class="modal-head"><h3>Setor em lote</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body" id="fs_corpo">
    <div class="gp-mini" style="margin-bottom:8px">Marque as fichas (ou uma categoria inteira), escolha um ou mais setores e aplique. Ficha com setor escolhido aparece só na previsão da requisição desses setores. <b>Limpar</b> volta à regra da maioria dos ingredientes. Hoje: ${nMao} de ${itens.length} com setor escolhido.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><select class="input" id="fs_cat" style="max-width:220px;flex:1 1 160px" onchange="_fsCat=this.value;fichasSetorModal()"><option value="">Todas as categorias</option>${cats.map(c=>`<option value="${esc(c)}" ${_fsCat===c?'selected':''}>${esc(c)}</option>`).join('')}</select><input class="input" id="fs_q" style="max-width:220px;flex:1 1 160px" value="${esc(_fsQ)}" placeholder="🔎 Buscar" oninput="_fsQ=this.value;fichasSetorModal();setTimeout(()=>{const i=document.querySelector('#fs_q');if(i){i.focus();i.setSelectionRange(99,99);}},30)"><button class="btn btn-ghost btn-sm" id="fs_marcar" onclick="fichasSetorMarcar()">${vis.length&&vis.every(it=>_fsSel.has(it.k))?'Desmarcar':'Marcar'} as ${vis.length} visíveis</button></div>
    <div id="fs_lista" style="max-height:40vh;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:4px 10px">${vis.map(it=>{const r=fichaSetorResumo(it.x,it.tipo);return `<label data-fs="${esc(it.k)}" style="display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line);font-size:13px;cursor:pointer"><input type="checkbox" ${_fsSel.has(it.k)?'checked':''} onchange="fichasSetorToggle(this)" style="width:16px;height:16px;flex:0 0 auto"><span style="flex:1;min-width:0">${esc(it.x.nome||'')} <span class="gp-mini">${esc(it.cat)}${it.tipo==='prep'?' · preparado':''}</span></span><span class="gp-mini" data-fs-hoje style="text-align:right;max-width:45%;${r.modo==='mao'?'color:var(--navy);font-weight:600':''}">${r.modo==='mao'?esc(r.txt):r.modo==='maioria'?'pela maioria: '+esc(r.txt):'em todos'}</span></label>`;}).join('')||'<div class="gp-mini" style="padding:10px 0">Nenhuma ficha com esse filtro.</div>'}</div>
    <div style="margin-top:10px;font-size:13px"><b id="fs_n">${_fsSel.size}</b> marcada(s) → setores:</div>
    <div style="display:flex;gap:8px 14px;flex-wrap:wrap;padding:6px 0">${arms.map(a=>`<label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;min-height:30px"><input type="checkbox" class="fs_arm" value="${esc(a.id)}" ${_fsArms.has(a.id)?'checked':''} onchange="this.checked?_fsArms.add(this.value):_fsArms.delete(this.value)" style="width:16px;height:16px;accent-color:var(--navy)"> ${esc(a.nome)}</label>`).join('')}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" id="fs_aplicar" onclick="fichasSetorAplicar(false)">Aplicar setores</button><button class="btn btn-ghost" id="fs_limpar" onclick="fichasSetorAplicar(true)">Limpar (volta à maioria)</button></div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="_fsSel=new Set();closeModal()">Fechar</button></div>`,true);}
function fichasSetorToggle(cb){const el=cb.closest('[data-fs]');if(!el)return;const k=el.getAttribute('data-fs');cb.checked?_fsSel.add(k):_fsSel.delete(k);const n=document.querySelector('#fs_n');if(n)n.textContent=_fsSel.size;}
function fichasSetorMarcar(){const v=fichasSetorVisiveis().map(it=>it.k);if(!v.length)return;const todas=v.every(k=>_fsSel.has(k));v.forEach(k=>todas?_fsSel.delete(k):_fsSel.add(k));fichasSetorModal();}
function fichasSetorAplicar(limpar){if(!fichaSetorPode())return;if(!_fsSel.size)return toast('Marque ao menos uma ficha');
  const arms=limpar?[]:[..._fsArms].filter(id=>estArm(id)&&id!==EST_ARM_PRINCIPAL);if(!limpar&&!arms.length)return toast('Escolha ao menos um setor');
  let n=0;_fsSel.forEach(k=>{const id=k.slice(2);const x=k.startsWith('p:')?(prepSetorPode()?DB.insumos[id]:null):DB.fichas[id];if(!x)return;if(arms.length)x.setores=arms.slice();else delete x.setores;n++;});
  _fsSel=new Set();save();toast(limpar?n+' ficha(s) voltaram à regra da maioria dos ingredientes':n+' ficha(s) agora são de '+fichaSetorNomes(arms));fichasSetorModal();if(document.querySelector('#fgrid'))viewFichas();}
/* ===== Grade de fichas (#58): cartão compacto com foto (ou placeholder pela categoria), nome e categoria, uma linha de
   números (CMV % · Venda · MC, os mesmos de antes: balcão) e Editar + menu ⋯. Os selos (Revenda, Preparado…) ficam sobre a
   foto, então nunca espremem o nome (critério da #83 para as fichas). Produtos, Embalagem e Rendimento ficam na edição. */
const FC_HUES=[18,140,205,275,42,335,172,226,96,8];
function fcHue(cat){const s=lmNorm(cat||'—');let h=0;for(let k=0;k<s.length;k++)h=(h*31+s.charCodeAt(k))>>>0;return FC_HUES[h%FC_HUES.length];}
/* foto: só imagem em data: ou http(s) entra no src (a foto é gravada pela própria edição da ficha, em data:image) */
function fcFotoOk(u){u=(u||'')+'';return /^data:image\//i.test(u)||/^https?:\/\//i.test(u)?u:'';}
/* ===== Ícone ilustrativo do prato (#271) =====
   Ficha sem foto própria mostra o ícone da categoria (Lucide, ouro sobre azul); sem categoria que combine, o logo do restaurante;
   sem logo, as iniciais do prato. É escolhida NA HORA DE MOSTRAR: nada disso é gravado na ficha, em DB nem no save().
   Casamento por palavra (lmNorm: sem acento, minúsculas): vale o termo que aparece primeiro no nome do prato (empate: ordem da
   tabela); se o nome não casa, tenta a categoria. Palavra com 5+ letras casa também no plural/derivado ("hamburgueres"). */
/* ===== PÁGINA DO PRATO (#58, 2ª parte): leitura antes de editar. Clicar na foto ou no nome do cartão abre a foto grande,
   a descrição (anotação interna da cozinha, nunca vai a integração de venda), os números do cartão (mesmo cálculo),
   os produtos da receita e o modo de preparo. Editar só para quem pode mexer em ficha. Modular continua abrindo a edição. */
function fichaPodeEditar(){return !MEMBRO_PERMS||MEMBRO_PERMS.includes('fichas');}
function fichaLerIngHTML(comps){const ls=(comps||[]).filter(c=>c&&c[0]).map(c=>{const ins=DB.insumos[c[0]];
    if(!ins){const nm=insApagadoNome(c[0]);return `<li class="fl-apagado"><span>Ingrediente apagado${nm?' ('+esc(nm)+')':''}</span><b>${esc(compQtdTxt(c,null))}</b></li>`;}
    return `<li><span>${esc(ins.nome)}${ins.tipo==='preparado'?' <small class="gp-mini">(preparado)</small>':''}</span><b>${esc(compQtdTxt(c,ins))}</b></li>`;});
  return ls.length?`<ul class="fl-ings">${ls.join('')}</ul>`:'<div class="fl-vazio">Nenhum produto na receita.</div>';}
function fichaLerHTML(o){
  const passos=(o.modo||[]).filter(s=>(s||'').trim());
  const sec=(t,h)=>`<div class="fl-sec"><div class="fl-sec-t">${t}</div>${h}</div>`;
  return `<div class="modal-head"><h3>${esc(o.nome)}</h3><button class="x" onclick="closeModal()" aria-label="Fechar">${icoX}</button></div>
  <div class="modal-body fl-corpo" data-ler="${esc(o.tipo)}" data-id="${esc(o.id)}">
    <div class="fl-hero">${fcFotoHTML(o.foto,o.cat,o.selos,'',o.tipo==='ficha'?o.nome:undefined)}</div>
    <div class="fl-cat">${esc(o.cat||'Sem categoria')}</div>
    ${fcNumHTML(o.num)}
    ${o.info.length?`<div class="fl-info">${o.info.map(x=>`<span><small>${esc(x[0])}</small><b>${esc(x[1])}</b></span>`).join('')}</div>`:''}
    ${o.desc?sec('Descrição (anotação da cozinha)',`<div class="fl-desc">${esc(o.desc)}</div>`):''}
    ${sec('Produtos da receita',fichaLerIngHTML(o.comps))}
    ${sec('Modo de preparo',passos.length?`<ol class="fl-passos">${passos.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>`:'<div class="fl-vazio">Sem passos cadastrados.</div>')}
    ${o.final?sec('Padrão de finalização',`<div class="fl-desc">${esc(o.final)}</div>`):''}
  </div>
  <div class="modal-foot fl-foot">
    <button class="btn btn-ghost" data-acao="duplicar" onclick="${o.dup}">${icoCopy} Duplicar</button>
    <button class="btn btn-ghost" data-acao="imprimir" onclick="${o.imp}">🖨️ Imprimir</button>
    ${fichaPodeEditar()?`<button class="btn btn-primary" data-acao="editar" onclick="${o.edit}">Editar</button>`:''}
  </div>`;}
function fichaLer(id){const f=DB.fichas[id];if(!f)return;
  const info=[];if(f.rendGramas)info.push(['Rendimento',nNum(f.rendGramas)+' '+uSym(f.rendUni||'g')]);
  if(f.tempoPreparo)info.push(['Preparo',f.tempoPreparo+' min']);if((f.utensilios||'').trim())info.push(['Utensílios',f.utensilios.trim()]);
  modal(fichaLerHTML({tipo:'ficha',id,nome:f.nome,cat:f.cat,foto:f.foto,selos:fichaSelos(f),num:fichaNumCels(f),info,desc:(f.descricao||'').trim(),
    comps:f.comps,modo:f.modoPreparo,final:(f.padraoFinalizacao||'').trim(),
    edit:`editFicha('${id}')`,imp:`fichaImprimirCard('${id}')`,dup:`closeModal();duplicarFicha('${id}')`}),true);
  const m=document.querySelector('#modalRoot .modal');if(m)m.classList.add('fl-modal');}
function prepLer(id){const p=DB.insumos[id];if(!p||p.tipo!=='preparado')return;
  const pz=prepPorcao(p);const info=[['Rendimento',estQ(p.rendimento,uSym(p.uni))+(pz?' = '+prepPorcaoTxt(p,p.rendimento||1):'')]];
  if(p.tempoPreparo)info.push(['Preparo',/^\d+([.,]\d+)?$/.test(p.tempoPreparo+'')?p.tempoPreparo+' min':p.tempoPreparo+'']);if((p.utensilios||'').trim())info.push(['Utensílios',p.utensilios.trim()]);
  modal(fichaLerHTML({tipo:'preparado',id,nome:p.nome,cat:p.cat,foto:p.foto,selos:`<span class="fcard-badge tag-navy">Preparado</span>`,num:prepNumCels(p),info,desc:(p.descricao||'').trim(),
    comps:p.comps,modo:p.modoPreparo,final:'',
    edit:`editPreparado('${id}')`,imp:`imprimirPreparado('${id}')`,dup:`closeModal();duplicarPreparado('${id}')`}),true);
  const m=document.querySelector('#modalRoot .modal');if(m)m.classList.add('fl-modal');}
