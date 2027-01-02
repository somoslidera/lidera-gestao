/* ===================== INSUMOS ===================== */
let insumoFiltro='Todos', buscaProd='';
/* ---- ordenação clicável de tabelas ---- */
const SORT={insumos:{k:'nome',d:1},estoque:{k:'comprar',d:-1}};
const SORTCOLS={
 insumos:{nome:i=>i.nome,cat:i=>i.cat,grupo:i=>i.grupo||'',sub:i=>i.sub||i.cat||'',fornecedor:i=>i.fornecedor||'',preco:i=>i.preco||0,qtd:i=>i.qtd||0,custo:i=>custoInsumoBase(i)*(TO_BASE[i.uni]||1),noEstoque:i=>i.noEstoque!==false?1:0},
 estoque:{nome:x=>x.nome,cat:x=>x.cat,grupo:x=>x.grupo||'',sub:x=>x.sub||x.cat||'',uni:x=>x.uni,fornecedor:x=>x.fornecedor,custo:x=>x.custo,min:x=>x.min,crit:x=>x.crit,compra:x=>estCompraAtiva(x.ins)?'a'+(x.ins.compra.previsao||'9999-99-99'):'z',atual:x=>x.atual,necessidade:x=>x.necessidade,valorEstoque:x=>x.valorEstoque,comprar:x=>x.naLista?1:0,ultCompra:x=>x.ultCompra,pacotes:x=>x.pacotes==null?-1:x.pacotes}};
function setSort(tab,k){const s=SORT[tab];if(s.k===k)s.d=-s.d;else{s.k=k;s.d=1;}tab==='insumos'?viewInsumos():viewEstoque();}
function applySort(tab,arr){const s=SORT[tab],acc=SORTCOLS[tab][s.k];if(!acc)return arr;return arr.slice().sort((a,b)=>{let x=acc(a),y=acc(b);if(typeof x==='string'||typeof y==='string'){x=(x||'').toString().toLowerCase();y=(y||'').toString().toLowerCase();return x<y?-s.d:x>y?s.d:0;}return ((x||0)-(y||0))*s.d;});}
function thS(tab,label,k,num,title){const s=SORT[tab],a=s.k===k?(s.d>0?' ↑':' ↓'):'';return `<th class="${num?'num ':''}th-sort"${title?` title="${esc(title)}"`:''} onclick="setSort('${tab}','${k}')">${label}${a}</th>`;}
function viewInsumos(){
  $('#topActions').innerHTML=(podeCriarProd()?`<button class="btn btn-primary" onclick="editInsumo()">${icoPlus} Novo produto</button>`:'')
    +`<button class="btn btn-ghost" onclick="gerenciarCategorias('insumo')">≡ Categorias</button>`
    +ddMais((podeArea('insumos')?`<button class="btn btn-ghost" id="insCatLoteBtn" onclick="insCatLoteAbrir()">☑ Mudar categoria de vários</button>`:'')
    +(podeArea('insumos')?`<button class="btn btn-ghost" id="insCodLoteBtn" onclick="insCodLoteAbrir()">＃ Códigos dos produtos</button>`:'')
    +`<button class="btn btn-ghost" onclick="gerenciarCategorias('fornecedor')">≡ Fornecedores e condições</button>`
    +`<button class="btn btn-ghost" onclick="baixarTemplateInsumos()">⬇ Baixar modelo (planilha)</button>`
    +`<label class="btn btn-ghost" style="cursor:pointer">⬆ Importar planilha<input type="file" accept=".csv,.xlsx,.xls" style="display:none" onchange="importarInsumos(this)"></label>`);
  const list=Object.values(DB.insumos).filter(i=>i.tipo!=='preparado'); // preparados ficam só nas Fichas Técnicas
  const cats=['Todos',...new Set(list.map(i=>i.cat))];
  if(!cats.includes(insumoFiltro))insumoFiltro='Todos';
  const filt=applySort('insumos',insumoFiltro==='Todos'?list:list.filter(i=>i.cat===insumoFiltro));
  $('#view').innerHTML=`
  <div class="section-head" data-fixa="produtos" data-fixa-n="${insumoFiltro==='Todos'?0:1}">${mselHTML('insCatDd',{rot:'Categoria',todos:'Todas',sel:insumoFiltro==='Todos'?'':insumoFiltro,ops:cats.filter(c=>c!=='Todos').map(c=>({k:c,n:list.filter(i=>i.cat===c).length})),nTodos:list.length,cb:'insCatSet',buscaPh:'Buscar categoria…'})}
    <input class="input" id="prodBusca" data-fixa-busca value="${esc(buscaProd)}" style="max-width:240px" placeholder="🔎 Buscar produto..." oninput="buscaProd=this.value;filtrarLinhas(this,'#insumosTbody')"></div>
  <div class="card">${list.length?`<div class="scroll-x"><table class="tc">
    <thead><tr>${thS('insumos','Produto','nome')}${thS('insumos','Categoria','grupo')}${thS('insumos','Subcategoria','sub')}${thS('insumos','Fornecedor','fornecedor')}${thS('insumos','Valor','preco',1)}${thS('insumos','Quantidade','qtd',1)}${thS('insumos','Custo por unidade','custo',1)}${thS('insumos','Estoque','noEstoque',1)}<th></th></tr></thead>
    <tbody id="insumosTbody">${filt.map(i=>`
      <tr><td><b>${esc(i.nome)}</b>${insCod(i)?`<div class="ins-cod">cód. ${esc(insCod(i))}</div>`:''}</td>
      <td>${i.grupo?`<span class="tag tag-gray">${esc(i.grupo)}</span>`:'<span style="color:var(--soft)">—</span>'}</td>
      <td>${(i.sub||i.cat)?`<span style="font-size:12.5px">${esc(i.sub||i.cat)}</span>`:'<span style="color:var(--soft)">—</span>'}</td>
      <td>${i.fornecedor?`<span style="font-size:12.5px">${esc(i.fornecedor)}</span>`:'<span style="color:var(--soft)">—</span>'}</td>
      <td class="num">${fmtBRL(i.preco)}</td>
      <td class="num">${fmtN(i.qtd,i.qtd%1?2:0)} ${uSym(i.uni)}</td>
      <td class="num">${fmtBRL(custoInsumoBase(i)*(TO_BASE[i.uni]||1))} <span style="color:var(--soft);font-size:12px">/${uSym(i.uni)}</span></td>
      <td class="num"><input type="checkbox" ${i.noEstoque!==false?'checked':''} title="Incluir na contagem de estoque" onclick="DB.insumos['${i.id}'].noEstoque=this.checked;save()" style="width:17px;height:17px;cursor:pointer;accent-color:var(--navy)"></td>
      <td><div class="row-actions"><button class="icon-btn" onclick="editInsumo('${i.id}')">${icoEdit}</button>${podeCriarProd()?`<button class="icon-btn" title="Duplicar" onclick="insDuplicar('${i.id}')">${icoCopy}</button>`:''}${podeExcluirProd()?`<button class="icon-btn del" onclick="delInsumo('${i.id}')">${icoTrash}</button>`:''}</div></td></tr>`).join('')}</tbody></table></div>`
  :emptyState('Nenhum produto cadastrado','Cadastre os produtos que você compra. Os preparados ficam nas Fichas Técnicas.','editInsumo()')}</div>`;
  if(buscaProd){const _e=$('#prodBusca');if(_e)filtrarLinhas(_e,'#insumosTbody');}
}
/* ===== MUDAR CATEGORIA EM LOTE (#252) =====
   Em Produtos › ⋯ Mais › "Mudar categoria de vários": a janela abre com a busca e a categoria que estão na tela, a pessoa marca
   os produtos e escolhe a categoria de destino (uma que já existe ou uma nova, digitada na hora). Grava o mesmo campo do cadastro
   individual (cat = sub = destino; o grupo do DRE não muda), e por isso vale para a Lista de Compras, a Contagem e a Posição.
   Só quem acessa Produtos (a mesma regra que deixa editar o cadastro) vê a ação. */
let _icSel=new Set(),_icCat='',_icQ='';
function insCatLoteLista(){return Object.values(DB.insumos||{}).filter(i=>i&&i.tipo!=='preparado').sort((a,b)=>(a.nome||'').localeCompare(b.nome||'','pt'));}
function insCatLoteCats(){return ordPt([...new Set(insCatLoteLista().map(i=>i.cat).filter(Boolean))]);}
function insCatLoteVisivel(i){if(_icCat&&i.cat!==_icCat)return false;if(!_icQ)return true;const q=lmNorm(_icQ.trim());return !q||lmNorm([i.nome,i.cat,i.grupo,i.sub,i.fornecedor].filter(Boolean).join(' ')).includes(q);}
function insCatLoteAbrir(){if(!podeArea('insumos'))return toast('Seu acesso não permite editar o cadastro de produtos');
  const lista=insCatLoteLista();if(!lista.length)return toast('Nenhum produto cadastrado');
  _icSel=new Set();_icCat=insumoFiltro&&insumoFiltro!=='Todos'?insumoFiltro:'';_icQ=buscaProd||'';
  const cats=insCatLoteCats();
  modal(`<div class="modal-head"><h3>Mudar categoria de vários</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
<div class="modal-body">
<div class="gp-mini" style="margin-bottom:8px">Marque os produtos e escolha a categoria para onde eles vão. A Lista de Compras, a Contagem física e a Posição passam a agrupar pela categoria nova. A janela abre com a busca e o filtro da tela.</div>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><select class="input" id="ic_cat" style="max-width:200px" onchange="_icCat=this.value;insCatLoteFiltrar()"><option value="">Todas as categorias</option>${cats.map(c=>`<option value="${esc(c)}" ${_icCat===c?'selected':''}>${esc(c)}</option>`).join('')}</select><input class="input" id="ic_q" style="max-width:220px" placeholder="🔎 Buscar produto" value="${esc(_icQ)}" oninput="_icQ=this.value;insCatLoteFiltrar()"><button class="btn btn-ghost" id="ic_marcar" onclick="insCatLoteMarcar()">Marcar os visíveis</button></div>
<div id="ic_lista" style="max-height:40vh;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:4px 10px">${lista.map(i=>`<label data-id="${esc(i.id)}" style="display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line);font-size:13px;cursor:pointer;min-height:36px"><input type="checkbox" onchange="insCatLoteToggle(this)" style="width:18px;height:18px;flex:none"><span style="flex:1;min-width:0">${esc(i.nome)}</span><span class="gp-mini" style="text-align:right">${esc(i.cat||'Sem categoria')}</span></label>`).join('')}<div id="ic_vazio" class="gp-mini" style="padding:10px 0;display:none">Nenhum produto com esse filtro.</div></div>
<div class="field" style="margin-top:12px"><label>Mudar para a categoria</label><select class="input" id="ic_dest" onchange="insCatLoteDestMuda()"><option value="">Escolha…</option>${cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}<option value="__nova__">＋ Nova categoria…</option></select>
<input class="input" id="ic_nova" style="display:none;margin-top:6px" placeholder="Nome da nova categoria (ex.: Proteínas)" oninput="insCatLoteResumo()"></div>
<div id="ic_resumo" style="font-size:13px;margin-top:6px"></div>
</div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="ic_aplicar" onclick="insCatLoteAplicar()">Mudar categoria</button></div>`,true);insCatLoteFiltrar();}
function insCatLoteToggle(cb){const el=cb.closest('[data-id]');if(!el)return;const id=el.getAttribute('data-id');cb.checked?_icSel.add(id):_icSel.delete(id);insCatLoteResumo();}
/* filtra no lugar, sem redesenhar a janela (não perde o foco da busca nem o que já foi marcado) */
function insCatLoteFiltrar(){let n=0;document.querySelectorAll('#ic_lista [data-id]').forEach(el=>{const i=DB.insumos[el.getAttribute('data-id')],v=!!i&&insCatLoteVisivel(i);el.style.display=v?'flex':'none';if(v)n++;});
  const vz=document.getElementById('ic_vazio');if(vz)vz.style.display=n?'none':'block';insCatLoteResumo();}
function insCatLoteVisiveis(){return insCatLoteLista().filter(insCatLoteVisivel);}
function insCatLoteMarcar(){const v=insCatLoteVisiveis();if(!v.length)return;const todos=v.every(i=>_icSel.has(i.id));v.forEach(i=>todos?_icSel.delete(i.id):_icSel.add(i.id));
  document.querySelectorAll('#ic_lista [data-id]').forEach(el=>{const cb=el.querySelector('input');if(cb)cb.checked=_icSel.has(el.getAttribute('data-id'));});insCatLoteResumo();}
function insCatLoteDestMuda(){const d=$('#ic_dest'),n=$('#ic_nova');if(n){n.style.display=d&&d.value==='__nova__'?'':'none';if(d&&d.value==='__nova__')n.focus();}insCatLoteResumo();}
function insCatLoteDest(){const d=$('#ic_dest');if(!d)return '';if(d.value==='__nova__')return (($('#ic_nova')||{}).value||'').trim().replace(/\s+/g,' ');return d.value||'';}
function insCatLoteResumo(){const el=document.getElementById('ic_resumo');const vis=insCatLoteVisiveis();
  const b=document.getElementById('ic_marcar');if(b)b.textContent=(vis.length&&vis.every(i=>_icSel.has(i.id))?'Desmarcar':'Marcar')+' os '+vis.length+' visíveis';
  if(!el)return;const dest=insCatLoteDest();const fora=[..._icSel].filter(id=>DB.insumos[id]&&!insCatLoteVisivel(DB.insumos[id])).length;
  el.innerHTML=`<b id="ic_n">${_icSel.size}</b> produto(s) marcado(s)${dest?` → <b>${esc(dest)}</b>`:''}.${fora?` <span style="color:var(--amber);font-weight:600">${fora} fora do filtro atual.</span>`:''}`;}
function insCatLoteAplicar(){if(!podeArea('insumos'))return toast('Seu acesso não permite editar o cadastro de produtos');
  const ids=[..._icSel].filter(id=>DB.insumos[id]&&DB.insumos[id].tipo!=='preparado');if(!ids.length)return toast('Marque ao menos um produto');
  let dest=insCatLoteDest();if(!dest)return toast(($('#ic_dest')||{}).value==='__nova__'?'Digite o nome da nova categoria':'Escolha a categoria de destino');
  const igual=insCatLoteCats().find(c=>lmNorm(c)===lmNorm(dest));if(igual)dest=igual;   // "proteinas" digitado = "Proteínas" que já existe
  const n=ids.length;
  uxConfirma({titulo:'Mudar a categoria?',texto:`<p><b>${n}</b> produto(s) passam para a categoria <b>${esc(dest)}</b>.</p><p class="gp-mini">A Lista de Compras, a Contagem física e a Posição passam a mostrar esses produtos nessa categoria.</p>`,sim:'Mudar categoria',nao:'Voltar'},()=>{
    let k=0;ids.forEach(id=>{const i=DB.insumos[id];if(!i)return;i.cat=dest;i.sub=dest;k++;
      const g=i.grupo;if(g&&DB.categorias&&DB.categorias[g]){const c=DB.categorias[g];c.subs=c.subs||[];if(!c.subs.includes(dest))c.subs.push(dest);}});   // como no cadastro: a subcategoria nova entra na lista do grupo
    _icSel=new Set();save();closeModal();toast(k+' produto(s) agora em '+dest,6000);if(current==='insumos')viewInsumos();});
  const u=document.getElementById('uxConfirm');if(u)u.style.zIndex=600;/* a confirmação ficaria atrás desta janela */}
/* ===== CÓDIGO DO PRODUTO (pedido de cliente, jan/2027) =====
   `ins.codigo` (texto livre, até 40 caracteres, só produto comprado) é o código do produto no sistema de compras ou de cotação do
   restaurante. Não tem ligação com o "Código no PDV" da ficha (esse é o da venda). Sai na Lista de Compras (tela, impressão e
   planilha), na lista de Produtos e na planilha de produtos. Dois caminhos para preencher, os dois em Produtos › ⋯ Mais ›
   "Códigos dos produtos": trazer os códigos que já existem em outro sistema (digitar na lista ou importar uma planilha com as
   colunas Produto e Código; casa pelo nome do produto ou por um apelido de nota) ou gerar (número em sequência, a partir de
   INS_COD_INICIO ou do maior código numérico que já existe). A janela só grava em "Salvar códigos". Código repetido avisa,
   não bloqueia. */
const INS_COD_INICIO=1001;
function insCod(i){return i&&i.codigo!=null?String(i.codigo).trim():'';}
function insCodLimpa(v){return String(v==null?'':v).replace(/\s+/g,' ').trim().slice(0,40);}
function insCodChave(c){return String(c==null?'':c).trim().toLowerCase();}
function insCodUsados(){return Object.values(DB.insumos||{}).filter(i=>i&&i.tipo!=='preparado').map(insCod).filter(Boolean);}
function insCodRepetido(cod,menosId){const k=insCodChave(cod);if(!k)return null;return Object.values(DB.insumos||{}).find(i=>i&&i.id!==menosId&&i.tipo!=='preparado'&&insCodChave(insCod(i))===k)||null;}
function insCodProximo(usados){let mx=INS_COD_INICIO-1;(usados||[]).forEach(c=>{c=String(c==null?'':c).trim();if(/^\d{1,9}$/.test(c)){const n=parseInt(c,10);if(n>mx)mx=n;}});return mx+1;}
/* coluna do código numa planilha: o cabeçalho inteiro é "Código"/"Cód." ou começa por ele ("Código do produto") */
function insCodColuna(head){return (head||[]).findIndex(h=>{h=lmNorm(h);return h==='codigo'||h==='cod'||h.startsWith('codigo ')||h.startsWith('cod ');});}
function insCodGerarForm(){const el=$('#i_codigo');if(!el)return;if(el.value.trim())return toast('Este produto já tem código. Apague o campo para gerar outro.');
  el.value=String(insCodProximo(insCodUsados()));el.focus();}
let _icodQ='',_icodF='';
function insCodLoteAbrir(){if(!podeArea('insumos'))return toast('Seu acesso não permite editar o cadastro de produtos');
  const lista=insCatLoteLista();if(!lista.length)return toast('Nenhum produto cadastrado');
  _icodQ='';_icodF='';
  modal(`<div class="modal-head"><h3>Códigos dos produtos ${dicaHTML('O código de cada produto no seu sistema de compras ou de cotação. Ele sai na Lista de Compras, na impressão e na planilha. Já tem os códigos em outro sistema: digite na lista ou importe uma planilha com as colunas Produto e Código. Não tem: toque em Gerar e o Flow numera quem está sem. Nada é gravado antes de Salvar códigos.',{titulo:'Códigos dos produtos'})}</h3><button class="x" aria-label="Fechar" onclick="insCodLoteFechar()">${icoX}</button></div>
<div class="modal-body">
<div class="icod-bar">
  <input class="input" id="icod_q" placeholder="Buscar produto ou código" aria-label="Buscar produto ou código" oninput="_icodQ=this.value;insCodLoteFiltrar()">
  <select class="input" id="icod_f" aria-label="Mostrar" onchange="_icodF=this.value;insCodLoteFiltrar()"><option value="">Todos</option><option value="sem">Sem código</option><option value="com">Com código</option></select>
  <button type="button" class="btn btn-ghost btn-sm" id="icod_gerar" onclick="insCodLoteGerar()">Gerar para os sem código</button>
  <label class="btn btn-ghost btn-sm" style="cursor:pointer">Importar planilha<input type="file" id="icod_arq" accept=".csv,.xlsx,.xls" style="display:none" onchange="insCodLoteImportar(this)"></label>
</div>
<div id="icod_lista" class="icod-lista">${lista.map(i=>`<div class="icod-l" data-id="${esc(i.id)}"><label for="icod_${esc(i.id)}"><b>${esc(i.nome)}</b><span>${esc(i.sub||i.cat||'')}</span></label><input class="input icod-in" id="icod_${esc(i.id)}" maxlength="40" autocomplete="off" aria-label="Código de ${esc(i.nome)}" value="${esc(insCod(i))}" data-era="${esc(insCod(i))}" oninput="insCodLoteResumo()"></div>`).join('')}</div>
<div id="icod_vazio" class="gp-mini" style="display:none;padding:14px 0;text-align:center">Nenhum produto com esse filtro.</div>
<div id="icod_resumo" class="icod-resumo" role="status"></div>
<div id="icod_aviso" class="gp-mini icod-aviso"></div>
</div><div class="modal-foot"><button class="btn btn-ghost" onclick="insCodLoteFechar()">Cancelar</button><button class="btn btn-primary" id="icod_salvar" onclick="insCodLoteSalvar()">Salvar códigos</button></div>`,true,true);insCodLoteFiltrar();}
function insCodLoteLinhas(){return [...document.querySelectorAll('#icod_lista .icod-l')].map(el=>({el,id:el.getAttribute('data-id'),inp:el.querySelector('input')}));}
/* filtra no lugar (não perde o que foi digitado). Digitar não refaz o filtro: a linha não some debaixo do dedo em "Sem código". */
function insCodLoteFiltrar(){const q=lmNorm((_icodQ||'').trim());let n=0;insCodLoteLinhas().forEach(({el,id,inp})=>{const i=DB.insumos[id];const c=insCodLimpa(inp.value);
    const ok=!!i&&(!_icodF||(_icodF==='sem'?!c:!!c))&&(!q||lmNorm([i.nome,i.cat,i.sub,c].filter(Boolean).join(' ')).includes(q));el.style.display=ok?'':'none';if(ok)n++;});
  const vz=document.getElementById('icod_vazio');if(vz)vz.style.display=n?'none':'block';insCodLoteResumo();}
function insCodLoteEstado(){const ls=insCodLoteLinhas();const cont={};ls.forEach(l=>{const k=insCodChave(insCodLimpa(l.inp.value));if(k)cont[k]=(cont[k]||0)+1;});
  let com=0,mud=0,rep=0;ls.forEach(l=>{const c=insCodLimpa(l.inp.value);if(c)com++;if(c!==(l.inp.getAttribute('data-era')||''))mud++;const d=!!c&&cont[insCodChave(c)]>1;if(d)rep++;l.inp.classList.toggle('icod-rep',d);});
  return {total:ls.length,com,mud,rep};}
function insCodLoteResumo(){const e=insCodLoteEstado();const el=document.getElementById('icod_resumo');
  if(el)el.innerHTML=`<b id="icod_n">${e.com}</b> de ${e.total} produtos com código${e.mud?` · <b id="icod_mud">${e.mud}</b> ${e.mud===1?'alteração':'alterações'} por salvar`:''}${e.rep?` · <span class="icod-rep-t" id="icod_rep">${e.rep} com código repetido</span>`:''}`;
  const g=document.getElementById('icod_gerar');if(g)g.disabled=e.com>=e.total;return e;}
function insCodLoteFiltroTodos(){_icodF='';const s=document.getElementById('icod_f');if(s)s.value='';insCodLoteFiltrar();}
function insCodLoteGerar(){const ls=insCodLoteLinhas();const sem=ls.filter(l=>!insCodLimpa(l.inp.value));if(!sem.length)return toast('Todos os produtos já têm código');
  let n=insCodProximo(ls.map(l=>insCodLimpa(l.inp.value)));sem.forEach(l=>{l.inp.value=String(n++);});
  insCodLoteFiltroTodos();toast(sem.length+(sem.length>1?' códigos gerados':' código gerado')+'. Confira e toque em Salvar códigos.',6000);}
/* planilha → {porId:{idDoProduto:código}, fora:[nomes sem produto], n}. Casa pelo nome do produto; depois, pelos apelidos de nota. */
function insCodLoteCasar(rows){rows=(rows||[]).filter(r=>r&&r.some(c=>(c==null?'':c).toString().trim()!==''));if(!rows.length)return {erro:'Planilha vazia'};
  const head=rows[0].map(c=>(c==null?'':c).toString());const iCod=insCodColuna(head);const iNome=head.findIndex(h=>/^(produto|insumo|nome|descricao|item)( |$)/.test(lmNorm(h)));
  if(iCod<0||iNome<0)return {erro:'A planilha precisa de uma coluna Produto e uma coluna Código, com esses nomes na primeira linha.'};
  const idx={};const lista=insCatLoteLista();lista.forEach(i=>{const k=lmNorm(i.nome);if(k&&!(k in idx))idx[k]=i.id;});
  lista.forEach(i=>(Array.isArray(i.apelidos)?i.apelidos:[]).forEach(a=>{const k=lmNorm(typeof a==='string'?a:(a&&a.nome)||'');if(k&&!(k in idx))idx[k]=i.id;}));
  const porId={},fora=[];for(let r=1;r<rows.length;r++){const row=rows[r]||[];const nome=(row[iNome]==null?'':row[iNome]).toString().trim();const cod=insCodLimpa(row[iCod]);if(!nome||!cod)continue;
    const id=idx[lmNorm(nome)];if(id)porId[id]=cod;else fora.push(nome);}
  return {porId,fora,n:Object.keys(porId).length};}
async function insCodLoteImportar(input){const f=input&&input.files&&input.files[0];if(input)input.value='';if(!f)return;let rows;
  try{if(/\.xlsx?$/i.test(f.name)){const XLSX=await loadXLSX();const wb=XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array'});rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});}else rows=parseCSV(await f.text());}
  catch(e){return toast('Não foi possível ler o arquivo. Use Excel (.xlsx) ou CSV.');}
  insCodLoteAplicarPlanilha(rows);}
function insCodLoteAplicarPlanilha(rows){const r=insCodLoteCasar(rows);if(r.erro)return toast(r.erro,7000);
  insCodLoteLinhas().forEach(l=>{if(r.porId[l.id]!=null)l.inp.value=r.porId[l.id];});insCodLoteFiltroTodos();
  const av=document.getElementById('icod_aviso');if(av)av.innerHTML=r.fora.length?`<b>${r.fora.length}</b> ${r.fora.length===1?'linha da planilha não bateu':'linhas da planilha não bateram'} com o nome de nenhum produto do Flow: ${r.fora.slice(0,8).map(esc).join(', ')}${r.fora.length>8?' e mais '+(r.fora.length-8):''}. Digite o código desses na lista.`:'';
  toast(r.n?(r.n+(r.n>1?' produtos encontrados':' produto encontrado')+' na planilha'+(r.fora.length?' · '+r.fora.length+' sem correspondência':'')+'. Confira e toque em Salvar códigos.'):'Nenhuma linha da planilha bateu com o nome de um produto do Flow',7000);}
function insCodLoteSalvar(){if(!podeArea('insumos'))return toast('Seu acesso não permite editar o cadastro de produtos');
  const e=insCodLoteEstado();if(!e.mud){closeModal();return toast('Nenhum código foi alterado');}
  const grava=()=>{let k=0;insCodLoteLinhas().forEach(l=>{const i=DB.insumos[l.id];if(!i||i.tipo==='preparado')return;const c=insCodLimpa(l.inp.value);if(c!==insCod(i)){i.codigo=c;k++;}});
    save();closeModal();if(current==='insumos')viewInsumos();toast(k+(k===1?' código gravado':' códigos gravados'),5000);};
  if(!e.rep)return grava();
  uxConfirma({titulo:'Salvar com código repetido?',texto:`<p><b>${e.rep}</b> produtos estão com um código que aparece em mais de um produto (marcados na lista).</p><p class="gp-mini">Código repetido confunde na hora de ligar a lista com o outro sistema.</p>`,sim:'Salvar assim mesmo',nao:'Voltar e corrigir'},grava);
  const u=document.getElementById('uxConfirm');if(u)u.style.zIndex=600;}
function insCodLoteFechar(){const e=insCodLoteEstado();if(!e.mud)return closeModal();
  uxConfirma({titulo:'Sair sem salvar?',texto:`<p><b>${e.mud}</b> ${e.mud===1?'código alterado não foi salvo':'códigos alterados não foram salvos'}.</p>`,sim:'Sair sem salvar',nao:'Continuar editando'},()=>closeModal());
  const u=document.getElementById('uxConfirm');if(u)u.style.zIndex=600;}
let editingInsId=null, draftInsTipo='pronto', draftInsComps=[];
let catGrupoIns='CMV';let estoqueArmF='';
/* Lista de compras: agrupamento escolhido na hora (fornecedor ou categoria) + filtro de quais grupos puxar. Estrutura aberta para outros agrupamentos. */
/* ===== FORNECEDOR DERIVADO DAS COMPRAS (09/11/2026) =====
   O produto não tem mais um fornecedor digitado: `ins.fornecedor` é só a memória do ÚLTIMO que vendeu (as notas continuam
   atualizando). `insFornecedores(id)` lista todos os que já venderam o produto, com última data e último preço, a partir dos
   lançamentos com insumoId. `ins.fornecedorCompra` é a escolha feita na Lista de Compras para a PRÓXIMA compra; a próxima nota apaga. */
function insFornecedores(insId){const m={};(DB.lancamentos||[]).forEach(l=>{if(l.insumoId!==insId||!l.data||grupoTipo(l.grupo)==='receita'||l.autoTaxa||ehNotaGratis(l))return;const forn=(l.fornecedor||'').trim();if(!forn)return;const k=lmNorm(forn);const qtd=+l.qtd>0?+l.qtd:1;const vun=(+l.valor||0)/qtd;
    const ins=DB.insumos[insId];const uniOk=(u)=>UNIDADES.includes(u)?u:((ins&&ins.uni)||'un');const cur=m[k]||{nome:forn,n:0,ultima:'',vun:0,uni:uniOk(l.uni)};cur.n++;if(l.data>cur.ultima){cur.ultima=l.data;cur.vun=vun;cur.uni=uniOk(l.uni);cur.nome=forn;}m[k]=cur;});
  return Object.values(m).sort((a,b)=>b.ultima.localeCompare(a.ultima));}
function insFornAtual(ins){return ((ins&&(ins.fornecedorCompra||ins.fornecedor))||'').trim()||'Sem fornecedor';}
function insFornResumoHTML(ins){const lista=ins&&ins.id?insFornecedores(ins.id):[];const uni=u=>uSym(u||(ins&&ins.uni)||'un');
  if(!lista.length)return `<div style="font-size:12.5px;color:var(--muted)">${ins&&ins.fornecedor?'Último fornecedor: <b>'+esc(ins.fornecedor)+'</b> (cadastro antigo). ':''}O fornecedor vem das notas lançadas: a primeira compra já aparece aqui. Na <b>Lista de Compras</b> você escolhe para quem pedir.</div>`;
  return `<div style="display:flex;flex-direction:column;gap:3px">${lista.slice(0,5).map((f,i)=>`<div style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px"><span><b>${esc(f.nome)}</b>${i===0?' <span class="tag tag-navy" style="font-size:9px;padding:0 6px">último</span>':''}</span><span style="color:var(--muted);white-space:nowrap">${fmtDataBR(f.ultima)}${podeVerValores()?' · '+estHistPreco(f.vun)+'/'+uni(f.uni):''} · ${f.n}x</span></div>`).join('')}${lista.length>5?`<div class="gp-mini">e mais ${lista.length-5}</div>`:''}</div>`;}
function lcFornSelectHTML(ins,grande){const lista=insFornecedores(ins.id);const atual=insFornAtual(ins);const nomes=[...new Set(lista.map(f=>f.nome).concat(atual!=='Sem fornecedor'?[atual]:[]))];
  return `<select class="input no-print" ${grande?'id="lcFornSel"':'style="width:auto;max-width:230px;padding:3px 6px;font-size:11.5px;margin-top:3px"'} title="Para quem pedir desta vez. Vale só para esta compra: a nota lançada depois registra quem vendeu." onchange="${grande?'closeModal();':''}lcFornSet('${ins.id}',this.value)">${nomes.map(n=>{const f=lista.find(x=>x.nome===n);return `<option value="${esc(n)}" ${n===atual?'selected':''}>${esc(n)}${f&&podeVerValores()?' · '+estHistPreco(f.vun)+'/'+uSym(f.uni||ins.uni):''}${f?' · '+fmtDataBR(f.ultima):''}</option>`;}).join('')}<option value="__sem__" ${atual==='Sem fornecedor'?'selected':''}>Sem fornecedor</option><option value="__outro__">Outro fornecedor…</option></select>`;}
function lcFornSet(insId,v){const ins=DB.insumos[insId];if(!ins)return;if(v==='__outro__'){const n=prompt('Nome do fornecedor para esta compra:');if(!n||!n.trim()){viewEstoque();return;}v=n.trim();ensureFornecedor(v);}
  if(v==='__sem__')ins.fornecedorCompra='';else ins.fornecedorCompra=v;if(v==='__sem__')ins.fornecedorCompra=' ';save();viewEstoque();}
const LC_AGRUP={fornecedor:{rot:'fornecedor',de:x=>x.fornecedor||'Sem fornecedor'},categoria:{rot:'categoria',de:x=>x.sub||x.cat||'Sem categoria'}};
/* "Mostrar todos" (#97): LC.todos=true lista, por fornecedor, todos os produtos comprados (não os porcionados), do crítico ao acima do mínimo,
   com a quantidade a pedir preenchida (sugestão ou 0) e editável. Padrão: só sugeridos. Fica neste aparelho (flow_lc). */
let LC=Object.assign({agrup:'fornecedor',sel:[],todos:false},(function(){try{return JSON.parse(localStorage.getItem('flow_lc')||'{}');}catch(e){return {};}})());
/* o que fica no aparelho: tudo do LC menos a subaba (a Lista abre sempre em Comprar; a subaba vale só enquanto a tela está aberta) */
function lcGuardavel(){return JSON.stringify(LC,(k,v)=>k==='sub'?undefined:v);}
/* a impressão é sempre a lista do que comprar: em outra subaba, volta para Comprar antes */
function lcImprimir(){const v=LC.visao;if(v==='funil'||(LC.sub&&LC.sub!=='comprar')||LC_CRIT){LC.visao='pedido';LC.sub='comprar';LC_CRIT=false;viewEstoque();}imprimirTela();if(v==='funil'){LC.visao=v;viewEstoque();}}
function lcSet(k,v){LC[k]=v;if(k==='agrup')LC.sel=[];try{localStorage.setItem('flow_lc',lcGuardavel());}catch(e){}viewEstoque();}
function lcToggle(key){const i=LC.sel.indexOf(key);if(i>=0)LC.sel.splice(i,1);else LC.sel.push(key);try{localStorage.setItem('flow_lc',lcGuardavel());}catch(e){}viewEstoque();}
// Categoria (grupo DRE) → Subcategoria dependentes, iguais às dos Lançamentos (fonte: DB.categorias)
function insGrupoOptions(sel){let gs=ordPt(Object.keys(DB.categorias||{}));if(sel&&!gs.includes(sel))gs.unshift(sel);return gs.map(g=>`<option ${g===sel?'selected':''}>${esc(g)}</option>`).join('');}
function insSubOptions(grupo,sel){let subs=ordPt(((DB.categorias[grupo]||{subs:[]}).subs)||[]).slice();if(sel&&!subs.includes(sel))subs.unshift(sel);return `<option value="">—</option>`+subs.map(s=>`<option value="${esc(s)}" ${s===sel?'selected':''}>${esc(s)}</option>`).join('')+`<option value="__new__">＋ Nova subcategoria…</option>`;}
function insSubRefresh(){const g=$('#i_grupo')?$('#i_grupo').value:'';const s=$('#i_sub');if(s)s.innerHTML=insSubOptions(g,'');}
function insSubMaybeNew(){const s=$('#i_sub');if(!s||s.value!=='__new__')return;const g=$('#i_grupo').value;const nome=(prompt('Nova subcategoria em "'+g+'":')||'').trim();if(!nome){s.value='';return;}DB.categorias[g]=DB.categorias[g]||{tipo:'despesa',subs:[]};if(!DB.categorias[g].subs.includes(nome))DB.categorias[g].subs.push(nome);save();s.innerHTML=insSubOptions(g,nome);}
function editInsumo(id){
  if(!id&&!podeCriarProd())return prodTravadoAviso();
  if(id&&!DB.insumos[id])return toast('Este produto não existe mais: foi excluído em outro aparelho.');
  nfeEnsureCats(); // garante DB.categorias + grupo CMV
  const i=id?DB.insumos[id]:{nome:'',cat:'',tipo:'pronto',uni:'g',preco:'',qtd:'',rendimento:'',comps:[],fornecedor:''};
  const gruSel=i.grupo||'CMV', subSel=i.sub||i.cat||'';const fr=id?fichaRevendaCandidata(id):null;const fd=id?fichaDoseCandidata(id):null;const doseMl0=+i.doseMl||(fd&&fd.comps&&fd.comps[0]?+fd.comps[0][1]:0)||50;
  editingInsId=id||null; draftInsTipo='pronto'; draftInsComps=[];
  modal(`<div class="modal-head"><h3>${id?'Editar produto':'Novo produto'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="ins-nome-cod">
      <div class="field"><label>Nome</label><input class="input" id="i_nome" value="${(i.nome||'').replace(/"/g,'&quot;')}" placeholder="Ex.: Peito de frango"></div>
      <div class="field"><label for="i_codigo">Código <span class="hint">opcional</span> ${dicaHTML('O código deste produto no seu sistema de compras ou de cotação. Sai na Lista de Compras, na impressão e na planilha. Sem código em outro sistema, toque em Gerar e o Flow cria um número.',{titulo:'Código do produto'})}<a class="gp-link ins-cod-gerar" id="i_codigo_gerar" role="button" tabindex="0" onclick="insCodGerarForm()" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();insCodGerarForm();}">Gerar</a></label><input class="input" id="i_codigo" maxlength="40" autocomplete="off" value="${esc(insCod(i))}" placeholder="Ex.: 10234"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label>Categoria</label><select class="input" id="i_grupo" onchange="insSubRefresh()">${insGrupoOptions(gruSel)}</select></div>
      <div class="field"><label>Subcategoria</label><select class="input" id="i_sub" onchange="insSubMaybeNew()">${insSubOptions(gruSel,subSel)}</select></div>
    </div>
    <div style="font-size:11.5px;color:var(--muted);margin:-6px 0 12px">Só produtos na categoria <b>CMV</b> entram na apuração do CMV. Limpeza, escritório e afins ficam em <b>Materiais</b>: continuam no controle de estoque, mas fora da conta.</div>
    <div class="grid-2">
      <div class="field"><label>Unidade</label><select class="input" id="i_uni" onchange="updUniLabels();updInsPreview();insConvCheck();updRevenda()">${UNIDADES.map(u=>`<option value="${u}" ${u===i.uni?'selected':''}>${ULABEL[u]}</option>`).join('')}</select></div>
      <div class="field"><label>Fornecedores <span class="hint">pelas compras lançadas</span>${i.id&&DB.insumos[i.id]?` <a onclick="estHistAbrir('${i.id}')" style="float:right;font-size:11px;color:var(--navy);cursor:pointer;font-weight:600" title="Todas as compras deste produto, de todos os fornecedores">histórico de compras ›</a>`:''}</label><div style="padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--bg)">${insFornResumoHTML(i)}</div></div>
    </div>
    <div id="i_conv_box"></div>
    <div class="field" id="i_est_bloco"><label>Estoque e compras <span class="hint">opcional</span></label>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:8px">
        <div><div class="gp-mini" style="margin-bottom:3px" title="Abaixo dele, o produto entra na lista de compras">Estoque mínimo</div><input class="input" id="i_estmin" type="number" step="0.001" min="0" value="${i.estoqueMin||''}" ${podeIdeal()?'':'disabled title="Só o administrador (ou quem tem a permissão Alterar estoque mínimo e crítico) altera o mínimo"'} placeholder="0" style="text-align:right"></div>
        <div><div class="gp-mini" style="margin-bottom:3px" title="Usado no lugar do mínimo quando o modo alta temporada está ligado na Lista de Compras">Mínimo alta temporada</div><input class="input" id="i_estminalta" type="number" step="0.001" min="0" value="${i.estoqueMinAlta||''}" ${podeIdeal()?'':'disabled title="Só o administrador (ou quem tem a permissão Alterar estoque mínimo e crítico) altera o mínimo"'} placeholder="igual ao mínimo" style="text-align:right"></div>
        ${estMostraCrit()||+i.estoqueCrit>0?`<div><div class="gp-mini" style="margin-bottom:3px" title="Ponto de pedido: ao chegar aqui, entra na lista de compras">Estoque crítico</div><input class="input" id="i_estcrit" type="number" step="0.001" min="0" value="${i.estoqueCrit||''}" ${podeIdeal()?'':'disabled title="Só o administrador (ou quem tem a permissão Alterar estoque mínimo e crítico) altera o crítico"'} placeholder="—" style="text-align:right"></div>`:''}
        <div><div class="gp-mini" style="margin-bottom:3px" title="Quantos dias o fornecedor leva para entregar">Reposição (dias)</div><input class="input" id="i_prazorep" type="number" step="1" min="0" value="${i.prazoRep||''}" placeholder="—" style="text-align:right"></div>
      </div>
      <div style="font-size:11.5px;color:var(--soft);margin-top:5px">Mínimo = o estoque que você quer manter (ex.: 72 cervejas): abaixo dele, o produto entra na lista de compras, sugerindo completar até ele. Mínimo alta temporada (opcional) = vale quando o modo alta temporada está ligado na Lista de Compras.${estMostraCrit()||+i.estoqueCrit>0?' Crítico (opcional) = ponto de pedido (ex.: 20): com crítico, o produto só entra na lista ao chegar nele.':''}</div></div>
    ${setoresSemPrincipal().length?`<div class="field"><label>Disponível nos setores <span class="hint">exceção deste produto · vazio = segue a subcategoria${podeEditarSetoresProduto()?'':' · só administrador e gerente alteram'}</span></label><div style="display:flex;gap:8px 14px;flex-wrap:wrap;padding:4px 0;${podeEditarSetoresProduto()?'':'opacity:.6'}">${setoresSemPrincipal().map(a=>`<label style="display:flex;align-items:center;gap:6px;font-size:12.5px;cursor:${podeEditarSetoresProduto()?'pointer':'not-allowed'}"><input type="checkbox" class="i_setor" value="${esc(a.id)}" ${(i.setores||[]).includes(a.id)?'checked':''} ${podeEditarSetoresProduto()?'':'disabled'} style="width:15px;height:15px;accent-color:var(--navy)"> ${esc(a.nome)}</label>`).join('')}</div></div>`:''}
    <div id="pronto_block">
      ${embDatalist()}
      <div class="field"><label>Como você compra <span class="hint">padrão de compra</span></label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <select class="input" id="i_emb_on" style="flex:1 1 200px;min-width:0" onchange="updEmb()"><option value="" ${insEmb(i)?'':'selected'}>Na mesma unidade acima</option><option value="1" ${insEmb(i)?'selected':''}>Em embalagem / unidade de compra</option></select>
          <div id="i_emb_box" style="display:${insEmb(i)?'flex':'none'};gap:6px;align-items:center;flex-wrap:wrap">
            <input class="input" id="i_emb_nome" list="emb_dl" value="${esc(i.embNome||'')}" placeholder="pé, pacote, caixa…" style="width:132px" oninput="updEmb()">
            <span style="font-size:12px;color:var(--muted)">com</span>
            <input class="input" id="i_emb_qtd" type="number" step="0.001" min="0" value="${i.embQtd||''}" placeholder="12" style="width:88px;text-align:right" oninput="updEmb()">
            <span class="u-sym" style="font-size:12px;color:var(--muted)">${uSym(i.uni)}</span>
          </div>
        </div>
        <div style="font-size:11.5px;color:var(--soft);margin-top:5px">Ex.: alface em <b>pé</b> com <b>12</b> un (folhas); farinha em <b>pacote</b> com <b>400</b> gr. Na nota a quantidade vem em embalagens e o Flow converte para a unidade da ficha. A unidade do produto nunca muda por um lançamento.</div>
      </div>
      <div class="field"><label>Requisição para a cozinha <span class="hint">opcional</span></label>
        <div class="grid-2"><div><div class="gp-mini" style="margin-bottom:3px">Levar sempre em múltiplos de</div><div style="display:flex;gap:6px;align-items:center"><input class="input" id="i_reqlote" type="number" step="0.001" min="0" value="${i.reqLote||''}" placeholder="ex.: 1" style="width:100px;text-align:right"><span class="u-sym" style="font-size:12.5px;color:var(--muted)">${uSym(i.uni)}</span></div></div>
          <div><div class="gp-mini" style="margin-bottom:3px">Manter pelo menos na cozinha</div><div style="display:flex;gap:6px;align-items:center"><input class="input" id="i_reqmin" type="number" step="0.001" min="0" value="${i.reqMin||''}" placeholder="0" style="width:100px;text-align:right"><span class="u-sym" style="font-size:12.5px;color:var(--muted)">${uSym(i.uni)}</span></div></div></div>
        <div style="font-size:11.5px;color:var(--soft);margin-top:5px">Para temperos e itens de bancada. Ex.: sal em múltiplos de 1 kg, mantendo 0,2 kg: o sal só entra na requisição quando a cozinha está acabando, em vez de "2 g" todo dia. Sem preencher, o Flow arredonda para embalagem inteira ou para 10 g, 50 g, 100 g.</div></div>
      <div style="border:1px solid var(--gold-soft);background:var(--amber-bg);border-radius:11px;padding:14px;margin-bottom:6px">
        <div style="font-size:12.5px;font-weight:700;color:var(--gold);margin-bottom:10px">Informações da compra <span style="font-weight:400;color:var(--muted)">· calcula o preço automaticamente</span></div>
        <div class="grid-2" id="i_emb_n_box" style="display:${insEmb(i)?'grid':'none'};margin-bottom:10px">
          <div class="field" style="margin:0"><label>Embalagens compradas <span class="hint"><span id="i_emb_lbl">${esc(i.embNome||'')}</span></span></label><input class="input" id="i_emb_n" type="number" step="0.001" min="0" value="${insEmb(i)&&i.qtd?+(i.qtd/insEmb(i).qtd).toFixed(3):''}" placeholder="Ex.: 2" oninput="updEmb()"></div>
          <div class="field" style="margin:0"><label>&nbsp;</label><div style="font-size:12.5px;color:var(--muted);padding-top:9px" id="i_emb_calc"></div></div>
        </div>
        <div class="grid-2">
          <div class="field" style="margin:0"><label>Quantidade comprada <span class="hint">(<span class="u-sym">${uSym(i.uni)}</span>)</span></label><input class="input" id="i_qtd" type="number" step="0.001" value="${i.qtd}" oninput="updInsPreview()" placeholder="Ex.: 100"></div>
          <div class="field" style="margin:0"><label>Valor pago pela embalagem</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="i_preco" inputmode="numeric" value="${fmtMoneyInput(i.preco||0)}" oninput="moneyMask(this);updInsPreview()"></div></div>
        </div>
      </div>
    </div>
    <div class="field" style="margin-top:12px;border:1px solid var(--line);border-radius:11px;padding:12px 14px">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin:0;font-size:13px"><input type="checkbox" id="i_revenda" ${i.revenda?'checked':''} onchange="updRevenda()" style="width:16px;height:16px;accent-color:var(--navy);flex:0 0 auto"> <b>Produto de revenda</b> <span class="hint">vendido como chega: bebida, chocolate, bala, água</span></label>
      <div id="i_revenda_box" style="display:${i.revenda?'block':'none'};margin-top:10px">
        <div class="grid-2">
          <div class="field" style="margin:0"><label>Preço de venda <span class="hint">balcão</span></label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="i_pv" inputmode="numeric" value="${fmtMoneyInput(fr?fr.precoVenda||0:0)}" oninput="moneyMask(this)"></div></div>
          <div class="field" style="margin:0"><label>Código no PDV <span class="hint">como aparece nas vendas</span></label><input class="input" id="i_codpdv" value="${esc(fr?fr.codPdv||'':'')}" placeholder="Ex.: 2031 ou COCA LATA"></div>
        </div>
        <div class="field" style="margin:10px 0 0"><label>Categoria no cardápio</label><select class="input" id="i_fcat">${catOptions('prato',fr?fr.cat:(i.sub||i.cat||''))}</select></div>
        <div id="i_rev_cont" style="display:none;font-size:12px;color:var(--navy);margin-top:8px">Produto em ml, litro ou peso: a venda da unidade inteira baixa <b>1 embalagem</b>. Confira acima, em <b>Como você compra</b>, quanto ela contém (ex.: garrafa com 750 ml).</div>
        <div style="font-size:11.5px;color:var(--soft);margin-top:6px">O Flow cria e mantém sozinho a ficha técnica deste produto: 1 unidade vendida, custo pelo preço de compra, aparece em Fichas Técnicas › Produtos finais e na Engenharia como Revenda. Cada venda no PDV baixa 1 unidade do estoque (a garrafa inteira, quando o produto está em ml). Chope e bala a granel <b>não</b> são revenda: têm ficha própria.</div>
        <div id="i_dose_wrap" style="display:none;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin:0;font-size:13px"><input type="checkbox" id="i_dose_on" ${+i.doseMl>0?'checked':''} onchange="updDose()" style="width:16px;height:16px;accent-color:var(--navy);flex:0 0 auto"> <b>Também vende em dose</b> <span class="hint">whisky, cachaça, licor, vinho em taça</span></label>
          <div id="i_dose_box" style="display:none;margin-top:10px">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px">
              <div class="field" style="margin:0"><label>Dose <span class="hint">ml</span></label><input class="input" id="i_dose_ml" type="number" step="1" min="1" value="${doseMl0}" oninput="updDose()" style="text-align:right"></div>
              <div class="field" style="margin:0"><label>Preço da dose</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="i_dose_pv" inputmode="numeric" value="${fmtMoneyInput(fd?fd.precoVenda||0:0)}" oninput="moneyMask(this)"></div></div>
              <div class="field" style="margin:0"><label>Código no PDV</label><input class="input" id="i_dose_cod" value="${esc(fd?fd.codPdv||'':'')}" placeholder="Ex.: WHISKY DOSE"></div>
            </div>
            <div id="i_dose_info" style="font-size:12px;color:var(--muted);margin-top:6px"></div>
            <div style="font-size:11.5px;color:var(--soft);margin-top:4px">O Flow mantém uma segunda ficha, a da dose: cada dose vendida baixa só os ml da dose, e a garrafa inteira continua baixando a garrafa.${fd&&!fd.revenda?` A ficha <b>${esc(fd.nome||'')}</b>, que já existe, passa a ser a ficha da dose, com o preço e o histórico dela.`:''}</div>
          </div>
        </div>
      </div>
    </div>
    <div id="i_preview" style="font-size:13px;color:var(--muted);margin-top:12px"></div>
  </div>
  <div class="modal-foot">${id&&podeCriarProd()?`<button class="btn btn-ghost" style="margin-right:auto" onclick="insDuplicar('${id}')" title="Cria uma cópia deste cadastro para você só mudar o nome e o que for diferente">⧉ Duplicar</button>`:''}<button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="saveInsumo('${id||''}')">Salvar produto</button></div>`);
  updUniLabels(); updInsPreview(); updRevenda();
}
function updUniLabels(){const s=$('#i_uni');if(!s)return;const sym=uSym(s.value);document.querySelectorAll('.u-sym').forEach(e=>e.textContent=sym);}
function updUniOptions(){const s=$('#i_uni');if(!s)return;const cur=s.value;
  s.innerHTML=UNIDADES.map(u=>`<option value="${u}" ${u===cur?'selected':''}>${ULABEL[u]}</option>`).join('');}
function setInsTipo(t){draftInsTipo=t;$('#tp_pronto').classList.toggle('on',t==='pronto');$('#tp_prep').classList.toggle('on',t==='preparado');applyInsTipo();updUniLabels();updInsPreview();}
function applyInsTipo(){const prep=draftInsTipo==='preparado';
  $('#pronto_block').style.display=prep?'none':'block';$('#prep_block').style.display=prep?'block':'none';
  updUniOptions();
  $('#tp_hint').textContent=prep?'Produzido na casa. Ex.: molho da casa, blend de hambúrguer.':'Vem pronto do fornecedor. Ex.: mussarela, farinha de trigo.';}
function renderInsCompList(){
  const opts=Object.values(DB.insumos).filter(x=>x.id!==editingInsId).sort((a,b)=>a.nome.localeCompare(b.nome));
  const el=$('#insCompList'); if(!el)return;
  el.innerHTML=draftInsComps.length?draftInsComps.map((row,idx)=>{const ins=DB.insumos[row[0]];return`
    <div class="comp-row" style="grid-template-columns:1fr 86px 80px 32px">
      <select class="input" onchange="draftInsComps[${idx}][0]=this.value;updInsPreview();renderInsCompList()"><option value="">— insumo —</option>${opts.map(o=>`<option value="${o.id}" ${o.id===row[0]?'selected':''}>${esc(o.nome)}${o.tipo==='preparado'?' (prep.)':''}</option>`).join('')}</select>
      <input class="input" type="number" step="0.001" value="${row[1]||''}" placeholder="qtd" oninput="draftInsComps[${idx}][1]=parseFloat(this.value)||0;insCompCost(${idx});updInsPreview()">
      <div class="ccost"><span id="ic_cst${idx}">${fmtBRL(ins?custoInsumoBase(ins)*(row[1]||0):0)}</span><div style="font-size:10px;color:var(--soft)">${ins?bSym(ins.uni):''}</div></div>
      <button class="mini-del" onclick="draftInsComps.splice(${idx},1);renderInsCompList();updInsPreview()">${icoX}</button>
    </div>`;}).join(''):`<div style="font-size:13px;color:var(--soft);padding:6px 0 10px">Nenhum ingrediente adicionado.</div>`;
}
function insCompCost(idx){const r=draftInsComps[idx];const ins=r&&DB.insumos[r[0]];const el=$('#ic_cst'+idx);if(el)el.textContent=fmtBRL(ins?custoInsumoBase(ins)*(r[1]||0):0);}
function addInsComp(){draftInsComps.push(['',0]);renderInsCompList();updInsPreview();}
function fmtBRLp(v){return v>0&&v<0.1?'R$ '+(+v).toFixed(4).replace('.',','):fmtBRL(v);}
function updEmb(){const on=$('#i_emb_on')&&$('#i_emb_on').value==='1';const box=$('#i_emb_box'),nb=$('#i_emb_n_box');if(box)box.style.display=on?'flex':'none';if(nb)nb.style.display=on?'grid':'none';
  if(!on){updInsPreview();return;}
  const nome=($('#i_emb_nome').value||'').trim(),per=parseFloat($('#i_emb_qtd').value)||0,n=parseFloat($('#i_emb_n').value)||0;const uni=$('#i_uni').value;
  const lbl=$('#i_emb_lbl');if(lbl)lbl.textContent=nome?nome+'(s)':'';
  if(per>0&&n>0){$('#i_qtd').value=+(n*per).toFixed(3);}
  const c=$('#i_emb_calc');if(c)c.textContent=(per>0&&n>0)?`${n} × ${per} ${uSym(uni)} = ${+(n*per).toFixed(3)} ${uSym(uni)}`:'';
  updInsPreview();}
function updInsPreview(){const el=$('#i_preview');if(!el)return;const uni=$('#i_uni').value;
  if(draftInsTipo==='preparado'){let total=0;draftInsComps.forEach(([cid,q])=>{const ins=DB.insumos[cid];if(ins)total+=custoInsumoBase(ins)*(q||0);});
    const rend=parseFloat($('#i_rend').value)||1;const c=total/(rend||1);
    el.innerHTML=`Custo da receita: <b>${fmtBRL(total)}</b> · Custo por ${uSym(uni)}: <b style="color:var(--navy)">${fmtBRLp(c)}</b>`;
  }else{const p=moneyVal('i_preco'),q=parseFloat($('#i_qtd').value)||1;const c=p/(q||1);
    const on=$('#i_emb_on')&&$('#i_emb_on').value==='1';const per=on?parseFloat($('#i_emb_qtd').value)||0:0;const nome=on?($('#i_emb_nome').value||'embalagem').trim():'';
    el.innerHTML=`Preço por ${uSym(uni)}: <b style="color:var(--navy)">${fmtBRLp(c)}</b>${per>0?` · por ${esc(nome)}: <b style="color:var(--navy)">${fmtBRL(c*per)}</b>`:''}`;if(typeof updDose==='function')updDose();}}
function saveInsumo(id){const nome=$('#i_nome').value.trim();if(!nome)return toast('Informe o nome do insumo');
  const uni=$('#i_uni').value;
  const conv=insConvLer(id);if(conv===false)return;   // unidade mudou de dimensão e o produto está em receitas: precisa do fator
  const grupo=$('#i_grupo')?$('#i_grupo').value.trim():'';
  let sub=$('#i_sub')?$('#i_sub').value.trim():''; if(sub==='__new__')sub='';
  const cat=sub||grupo||'Mercearia';
  const forn=($('#i_forn')?$('#i_forn').value:((id&&DB.insumos[id]&&DB.insumos[id].fornecedor)||'')).trim();  // sem campo no cadastro: mantém o último fornecedor das notas
  ensureFornecedor(forn);
  let obj;
  if(draftInsTipo==='preparado'){const comps=draftInsComps.filter(c=>c[0]&&c[1]>0);
    if(!comps.length)return toast('Adicione ao menos um ingrediente');
    obj={id:id||uid(),nome,cat,grupo,sub,tipo:'preparado',uni,rendimento:parseFloat($('#i_rend').value)||1,comps,fornecedor:forn};
  }else{obj={id:id||uid(),nome,cat,grupo,sub,tipo:'pronto',uni,preco:moneyVal('i_preco'),qtd:parseFloat($('#i_qtd').value)||1,fornecedor:forn};
    const embOn=$('#i_emb_on')&&$('#i_emb_on').value==='1';const embNome=embOn?($('#i_emb_nome').value||'').trim():'';const embQtd=embOn?parseFloat($('#i_emb_qtd').value)||0:0;
    if(embOn&&(!embNome||!(embQtd>0)))return toast('Informe o nome da embalagem e quanto ela contém');
    obj.embNome=embNome;obj.embQtd=embQtd;obj.reqLote=parseFloat(($('#i_reqlote')||{}).value)||0;obj.reqMin=parseFloat(($('#i_reqmin')||{}).value)||0;}
  const setoresSel=[...document.querySelectorAll('input.i_setor:checked')].map(c=>c.value);if(document.querySelector('input.i_setor:not([disabled])'))obj.setores=setoresSel;
  if(podeIdeal()){if($('#i_estmin'))obj.estoqueMin=parseFloat($('#i_estmin').value)||0;if($('#i_estminalta'))obj.estoqueMinAlta=parseFloat($('#i_estminalta').value)||0;if($('#i_estcrit'))obj.estoqueCrit=parseFloat($('#i_estcrit').value)||0;}if($('#i_prazorep'))obj.prazoRep=parseInt($('#i_prazorep').value)||0;
  // merge: preserva estoque, mínimo, apelidos e outros campos que o modal não edita
  if($('#i_codigo'))obj.codigo=insCodLimpa($('#i_codigo').value);
  const eraRevenda=!!(DB.insumos[obj.id]&&DB.insumos[obj.id].revenda);if($('#i_revenda'))obj.revenda=!!$('#i_revenda').checked;
  if($('#i_revenda')&&obj.tipo==='pronto'){const fb=TO_BASE[uni]||1,frac=(BASE[uni]||'un')!=='un';
    if(obj.revenda&&frac&&!(obj.embQtd>0))return toast('Produto de revenda em '+uSym(uni)+': informe em "Como você compra" quanto tem cada unidade vendida (ex.: garrafa com 750 ml)',7000);
    const dOn=!!(obj.revenda&&BASE[uni]==='ml'&&$('#i_dose_on')&&$('#i_dose_on').checked);obj.doseMl=dOn?(parseFloat($('#i_dose_ml').value)||0):0;
    if(dOn&&!(obj.doseMl>0))return toast('Informe o tamanho da dose em ml');
    if(dOn&&obj.doseMl>=obj.embQtd*fb)return toast('A dose precisa ser menor que a '+(obj.embNome||'embalagem'));}
  if(!DB.insumos[obj.id]&&!podeCriarProd())return prodTravadoAviso();
  DB.insumos[obj.id]=Object.assign({},DB.insumos[obj.id]||{},obj);
  if(conv)insConvAplicar(obj.id,conv);
  if(obj.revenda){const fcat=(($('#i_fcat')||{}).value||'').trim();revendaSync(DB.insumos[obj.id],{precoVenda:moneyVal('i_pv')||0,codPdv:(($('#i_codpdv')||{}).value||'').trim(),cat:fcat});
    revendaDoseSync(DB.insumos[obj.id],{precoVenda:$('#i_dose_pv')?moneyVal('i_dose_pv')||0:0,codPdv:(($('#i_dose_cod')||{}).value||'').trim(),cat:fcat});}else if(eraRevenda)revendaDesfazer(obj.id);
  const codRep=insCodRepetido(obj.codigo,obj.id);
  save();closeModal();viewInsumos();toast((obj.revenda?(obj.doseMl>0?'Produto de revenda salvo · fichas da unidade e da dose atualizadas':'Produto de revenda salvo · ficha técnica espelho atualizada'):id?'Insumo atualizado':'Insumo adicionado')+(codRep?' · o código '+obj.codigo+' também está em '+codRep.nome:''),codRep?7000:undefined);}
/* ===== INGREDIENTE APAGADO E TROCA DE UNIDADE (10/11/2026, caso do cliente piloto)
   Receita guarda comps=[insumoId, qtd na unidade-base, unidade de exibição]. Produto apagado deixava a linha órfã e o custo a
   ignorava em silêncio; unidade trocada de dimensão (peso/volume ↔ un) deixava a quantidade valendo outra coisa.
   Agora: apagar produto em uso abre a troca por outro em todas as receitas (insTrocaModal); quem apaga sem trocar deixa o nome
   em DB.insApagados para a linha aparecer nos editores; Fichas Técnicas avisa e lista (recPendencias, fichasPendModal);
   mudar a dimensão da unidade de um produto em uso pede o fator e converte as quantidades (insConv*). */
function insDim(u){return BASE[u]||'un';}
function insDimIncompat(a,b){return !!a&&!!b&&a!==b&&(a==='un'||b==='un');}   // peso e volume convivem (1 gr ≈ 1 ml); o que quebra o custo é peso/volume contra unidade
function insRecN(usos){return new Set(usos.map(u=>u.tipo+':'+u.id)).size;}
function insUsos(id){const r=[];
  Object.values(DB.fichas||{}).forEach(f=>{if(!f||fRev(f))return;(f.comps||[]).forEach(c=>{if(c&&c[0]===id)r.push({tipo:'ficha',id:f.id,nome:f.nome||'',c});});});
  Object.values(DB.insumos||{}).forEach(p=>{if(!p||p.tipo!=='preparado'||p.id===id)return;(p.comps||[]).forEach(c=>{if(c&&c[0]===id)r.push({tipo:'prep',id:p.id,nome:p.nome||'',c});});});
  return r;}
function compUniTroca(c,ins){return !!(c&&ins&&c[2]&&insDimIncompat(BASE[c[2]],insDim(ins.uni)));}   // quantidade lançada numa dimensão, produto hoje em outra
function recPendencias(){const orf={},uni=[];
  const ver=(tipo,r)=>(r.comps||[]).forEach(c=>{if(!c||!c[0])return;const ins=DB.insumos[c[0]];
    if(!ins)(orf[c[0]]=orf[c[0]]||[]).push({tipo,id:r.id,nome:r.nome||'',c});
    else if(compUniTroca(c,ins))uni.push({tipo,id:r.id,nome:r.nome||'',c,ins});});
  Object.values(DB.fichas||{}).forEach(f=>{if(f&&!fRev(f))ver('ficha',f);});
  Object.values(DB.insumos||{}).forEach(p=>{if(p&&p.tipo==='preparado')ver('prep',p);});
  return {orf,uni};}
function recPendTxt(r){if(!r||fRev(r))return '';let ap=0,un=0;(r.comps||[]).forEach(c=>{if(!c||!c[0])return;const ins=DB.insumos[c[0]];if(!ins)ap++;else if(compUniTroca(c,ins))un++;});
  return ap?`${ap} ingrediente${ap>1?'s':''} apagado${ap>1?'s':''}`:un?'unidade a conferir':'';}
function insApagadoNome(id){const a=(DB.insApagados||{})[id];return (a&&a.nome)||'';}
function insApagadosLimpar(){const m=DB.insApagados;if(!m)return;Object.keys(m).forEach(k=>{if(DB.insumos[k]||!insUsos(k).length)delete m[k];});if(!Object.keys(m).length)delete DB.insApagados;}
function compQtdTxt(c,ins){const q=+c[1]||0;if(ins)return nNum(q)+' '+bSym(ins.uni);const u=c[2]&&BASE[c[2]]?c[2]:'';if(u)return nNum(q/(TO_BASE[u]||1))+' '+uSym(u);
  const t=(DB.insApagados||{})[c[0]];return t&&BASE[t.uni]?nNum(q)+' '+bSym(t.uni):nNum(q)+' (gr, ml ou un)';}
function compApagadoLinhaPrint(c){if(!c||!c[0])return '';const nm=insApagadoNome(c[0]);return `<tr><td>INGREDIENTE APAGADO${nm?' ('+esc(nm)+')':''}</td><td>${compQtdTxt(c,null)}</td><td></td><td></td></tr>`;}
function prepUsaAlgum(p,alvos,seen){seen=seen||new Set();if(!p||seen.has(p.id))return false;seen.add(p.id);
  return (p.comps||[]).some(c=>{if(!c)return false;const x=DB.insumos[c[0]];return alvos.has(c[0])||(x&&x.tipo==='preparado'&&prepUsaAlgum(x,alvos,seen));});}
function insSugestoes(nome,fora,n){const alvo=lmNorm(nome);const tk=alvo.split(' ').filter(t=>t.length>2);if(!tk.length)return [];
  return Object.values(DB.insumos||{}).filter(i=>i&&!fora(i)).map(i=>{const a=lmNorm(i.nome);const b=a.split(' ');let s=0;tk.forEach(t=>{if(b.includes(t))s+=2;else if(a.includes(t))s+=1;});
    return {i,s:(a===alvo?10:0)+s/(tk.length*2)};}).filter(x=>x.s>=0.5).sort((x,y)=>y.s-x.s||x.i.nome.localeCompare(y.i.nome)).slice(0,n||5).map(x=>x.i);}
// pergunta natural da conversão entre dimensões (g, ml, un): "1 <um> equivale a quantos <em>?"; mult(f) = multiplicador das quantidades antigas
function insConvPergunta(de,para){if(!de||!para||de===para)return null;
  if(para==='un')return {um:'un',em:de,mult:f=>1/f};
  if(de==='un')return {um:'un',em:para,mult:f=>f};
  return de==='g'?{um:'ml',em:'g',mult:f=>1/f}:{um:'ml',em:'g',mult:f=>f};}
function insApagar(id){const ins=DB.insumos[id];if(!ins)return;
  if(insUsos(id).length){DB.insApagados=DB.insApagados||{};DB.insApagados[id]={nome:ins.nome||'',uni:ins.uni||'',em:hoje()};}   // lápide: a receita continua mostrando quem era
  Object.values(DB.fichas||{}).forEach(f=>{if(fRev(f)&&f.insumoId===id)delete DB.fichas[f.id];});delete DB.insumos[id];}
function insRerender(){try{const r=ROUTES[current];if(r&&r.render)r.render();else viewInsumos();}catch(e){}}
function delInsumo(id){const ins=DB.insumos[id];if(!ins)return;if(!podeExcluirProd())return prodExcluirAviso();
  if(insUsos(id).length)return insTrocaModal(id);
  uxConfirma({titulo:'Excluir o produto "'+bdHtml(ins.nome||'')+'"?',texto:'Ele sai do cadastro e do estoque. Não dá para desfazer.',sim:'Excluir produto',perigo:true},()=>{insApagar(id);save();closeModal();insRerender();toast('Produto removido');});}

/* troca de um produto por outro em todas as receitas: serve para apagar um produto em uso e para religar um ingrediente já apagado */
let _troca=null;
function insTrocaModal(id,volta){_troca={id,para:'',volta:volta||''};insTrocaRender();}
function insTrocaCtx(){const t=_troca;if(!t)return null;const ins=DB.insumos[t.id]||null;const tomb=(DB.insApagados||{})[t.id]||{};const usos=insUsos(t.id);
  // dimensão em que cada linha foi lançada: a do produto; no apagado, a unidade gravada na linha ou a da lápide ('' = não se sabe)
  const dimLinha=u=>ins?insDim(ins.uni):((u.c[2]&&BASE[u.c[2]])||(tomb.uni?insDim(tomb.uni):''));
  return {t,ins,tomb,usos,nRec:insRecN(usos),nome:ins?ins.nome:(tomb.nome||''),dimLinha,preps:new Set(usos.filter(u=>u.tipo==='prep').map(u=>u.id))};}
function insTrocaPode(i,k){if(!i||i.id===k.t.id)return false;return !(i.tipo==='preparado'&&(k.preps.has(i.id)||prepUsaAlgum(i,k.preps)));}   // sem receita que contenha a si mesma
function insTrocaRender(){const k=insTrocaCtx();if(!k)return;if(!k.usos.length){closeModal();return;}
  const {t,ins,usos,nRec,nome}=k;const orf=!ins;const para=(t.para&&DB.insumos[t.para])||null;const s=nRec>1?'s':'';
  const linhas=usos.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(u=>`<div style="display:flex;gap:8px;align-items:baseline;padding:6px 0;border-top:1px solid var(--line);font-size:13px"><span class="gp-mini" style="flex:0 0 64px">${u.tipo==='prep'?'Preparado':'Ficha'}</span><span style="flex:1;min-width:0">${esc(u.nome)}</span><span style="color:var(--muted);white-space:nowrap">${compQtdTxt(u.c,ins)}</span></div>`).join('');
  let conv='';
  if(para){const dp=insDim(para.uni);const dims=[...new Set(usos.map(k.dimLinha))];const dif=dims.filter(d=>insDimIncompat(d,dp));
    if(dif.length)conv+=`<div class="alert alert-amber" style="display:block;margin:12px 0 0"><div style="font-weight:700;margin-bottom:4px">${esc(para.nome)} é medido em ${BSYM[dp]}</div><div style="font-size:12.5px;margin-bottom:8px">Informe a conversão para o Flow ajustar as quantidades das receitas.</div>${dif.map(d=>{const p=insConvPergunta(d,dp);return `<div style="font-size:12px;font-weight:600;margin-top:8px">Linhas lançadas em ${BSYM[d]}</div><div style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:4px"><span style="white-space:nowrap">1 ${BSYM[p.um]} equivale a</span><input class="input" id="tr_f_${d}" type="number" step="0.001" min="0" placeholder="Ex.: 200" style="flex:0 1 110px;min-width:70px;text-align:right"><span>${BSYM[p.em]}</span></div>`;}).join('')}</div>`;
    const nJa=insRecN(usos.filter(u=>((recDoUso(u)||{}).comps||[]).some(c=>c&&c[0]===para.id)));
    if(nJa)conv+=`<div style="font-size:12px;color:var(--muted);margin-top:10px"><b>${nJa} receita${nJa>1?'s':''}</b> já ${nJa>1?'têm':'tem'} ${esc(para.nome)}. ${orf?'Onde a quantidade é a mesma, ele já foi lançado no lugar: a linha antiga só sai. Onde é diferente, as quantidades somam.':'Nelas as duas quantidades somam numa linha só.'}</div>`;
    if(dims.includes(''))conv+=`<div style="font-size:12px;color:var(--muted);margin-top:10px">Algumas linhas não guardaram em que unidade foram lançadas. A quantidade fica como está, lida em ${BSYM[dp]}. Confira essas receitas depois da troca.</div>`;}
  modal(`<div class="modal-head"><h3>${orf?'Ingrediente apagado':'Apagar produto em uso'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13.5px;line-height:1.5;margin-bottom:10px">${orf?`${nome?`<b>${esc(nome)}</b> saiu do cadastro de produtos, mas`:'<b>Um produto apagado</b>, sem nome guardado,'} continua em <b>${nRec} receita${s}</b>. Essa linha não entra no custo.`:`<b>${esc(nome)}</b> é usado em <b>${nRec} receita${s}</b>. Escolha o produto que entra no lugar antes de apagar, para o custo das fichas continuar certo.`}</div>
    <div style="max-height:170px;overflow:auto;border-bottom:1px solid var(--line);margin-bottom:14px">${linhas}</div>
    <div class="field" style="margin:0"><label>Trocar por</label>
      ${para?`<div style="display:flex;align-items:center;gap:10px;border:1px solid var(--navy);border-radius:10px;padding:9px 12px"><div style="flex:1;min-width:0"><b style="font-size:13.5px">${esc(para.nome)}</b><div class="gp-mini">${para.tipo==='preparado'?'Preparado · ':''}${fmtBRLp(custoInsumoBase(para))} por ${bSym(para.uni)}</div></div><a class="gp-link" style="font-size:12.5px;cursor:pointer" onclick="_troca.para='';insTrocaRender()">escolher outro</a></div>`
        :`<input class="input" id="tr_q" placeholder="Buscar produto ou preparado" oninput="insTrocaBusca()" autocomplete="off"><div id="tr_res"></div>`}
    </div>${conv}
  </div>
  <div class="modal-foot" style="flex-wrap:wrap"><button class="btn btn-ghost" onclick="${t.volta==='pend'?'fichasPendModal()':'closeModal()'}">${t.volta==='pend'?'Voltar':'Cancelar'}</button><button class="btn btn-ghost" style="color:var(--red);border-color:var(--red)" onclick="insTrocaSem()">${orf?'Remover das receitas':'Apagar sem trocar'}</button><button class="btn btn-primary" style="${para?'':'opacity:.55'}" onclick="insTrocaAplicar()">${orf?'Trocar nas receitas':'Trocar e apagar'}</button></div>`);
  if(!para)insTrocaBusca();}
function insTrocaBusca(){const box=$('#tr_res');const k=insTrocaCtx();if(!box||!k)return;const q=lmNorm(($('#tr_q')||{}).value||'');let ms,tit='';
  if(q)ms=Object.values(DB.insumos).filter(i=>insTrocaPode(i,k)&&lmNorm(i.nome).includes(q)).sort((a,b)=>a.nome.localeCompare(b.nome)).slice(0,8);
  else{ms=insSugestoes(k.nome,i=>!insTrocaPode(i,k),5);tit=ms.length?'Parecidos com o nome':'';}
  const mq=(!q&&!k.ins)?insTrocaMesmaQtd(k):[];
  box.innerHTML=(mq.length?`<div class="gp-mini" style="margin-top:8px">Já lançados nessas receitas com a mesma quantidade</div><div class="ins-results">${mq.map(x=>`<div onclick="_troca.para='${x.i.id}';insTrocaRender()">${esc(x.i.nome)}${x.i.tipo==='preparado'?' (preparado)':''} <span style="float:right;opacity:.7">em ${x.n} de ${k.nRec}</span></div>`).join('')}</div>`:'')+(tit?`<div class="gp-mini" style="margin-top:8px">${tit}</div>`:'')+(ms.length?`<div class="ins-results">${ms.map(i=>`<div onclick="_troca.para='${i.id}';insTrocaRender()">${esc(i.nome)}${i.tipo==='preparado'?' (preparado)':''} <span style="float:right;opacity:.7">${fmtBRLp(custoInsumoBase(i))}/${bSym(i.uni)}</span></div>`).join('')}</div>`:(q?`<div style="font-size:12px;color:var(--soft);padding:6px 2px">Nenhum produto encontrado.</div>`:''));}
function qtdIgual(a,b){return Math.abs(a-b)<=0.005*Math.max(Math.abs(a),Math.abs(b),1e-9);}
// Receita que já tem o substituto: as quantidades somam numa linha só. Exceção, só ao religar ingrediente já apagado (orfao):
// com a MESMA quantidade o substituto já foi relançado no lugar, então a linha antiga só sai, sem dobrar.
function insTrocarEmReceitas(deId,paraId,multDe,orfao){const para=DB.insumos[paraId];const res={n:0,limpas:0};if(!para)return res;const dp=insDim(para.uni);
  const troca=(tipo,r)=>{if(!(r.comps||[]).some(c=>c&&c[0]===deId))return;let qDe=0,qPara=0,pos=-1,uni='',temPara=false;const out=[];
    (r.comps||[]).forEach(c=>{if(!c||(c[0]!==deId&&c[0]!==paraId)){out.push(c);return;}
      let q=+c[1]||0,u=c[2]||'';
      if(c[0]===deId){const m=multDe({tipo,id:r.id,c});q=q*m;if(m!==1||!(u&&BASE[u]===dp))u='';qDe+=q;}else{if(u&&BASE[u]!==dp)u='';qPara+=q;temPara=true;}
      if(pos<0){pos=out.length;out.push(null);uni=u;}else if(u!==uni)uni='';});
    const limpa=!!orfao&&temPara&&qtdIgual(qDe,qPara);const tot=+(limpa?qPara:qDe+qPara).toFixed(6);
    out[pos]=uni?[paraId,tot,uni]:[paraId,tot];r.comps=out;res.n++;if(limpa)res.limpas++;};
  Object.values(DB.fichas||{}).forEach(f=>{if(f&&!fRev(f))troca('ficha',f);});
  Object.values(DB.insumos||{}).forEach(p=>{if(p&&p.tipo==='preparado'&&p.id!==deId&&p.id!==paraId)troca('prep',p);});
  return res;}
function recDoUso(u){return u.tipo==='prep'?DB.insumos[u.id]:DB.fichas[u.id];}
// produtos atuais lançados nas mesmas receitas com a mesma quantidade da linha apagada: quase sempre é quem entrou no lugar
function insTrocaMesmaQtd(k){const cont={};k.usos.forEach(u=>{const r=recDoUso(u);const q=+u.c[1]||0;const vistos=new Set();
  ((r&&r.comps)||[]).forEach(c=>{const i=c&&DB.insumos[c[0]];if(!i||vistos.has(i.id)||!insTrocaPode(i,k))return;if(qtdIgual(+c[1]||0,q)){vistos.add(i.id);cont[i.id]=(cont[i.id]||0)+1;}});});
  return Object.entries(cont).sort((a,b)=>b[1]-a[1]||DB.insumos[a[0]].nome.localeCompare(DB.insumos[b[0]].nome)).slice(0,4).map(([id,n])=>({i:DB.insumos[id],n}));}
function insTrocaFim(msg,ms){const volta=_troca&&_troca.volta;_troca=null;insApagadosLimpar();save();closeModal();insRerender();toast(msg,ms||4000);
  if(volta==='pend'){const p=recPendencias();if(Object.keys(p.orf).length||p.uni.length)fichasPendModal();}}
function insTrocaAplicar(){const k=insTrocaCtx();if(!k)return;const para=DB.insumos[k.t.para];if(!para||!insTrocaPode(para,k))return toast('Escolha o produto que entra no lugar');
  const dp=insDim(para.uni);const mult={};
  for(const d of [...new Set(k.usos.map(k.dimLinha))]){if(!insDimIncompat(d,dp)){mult[d]=1;continue;}
    const f=parseFloat(($('#tr_f_'+d)||{}).value)||0;if(!(f>0)){const el=$('#tr_f_'+d);if(el)el.focus();return toast('Informe a conversão para ajustar as quantidades');}
    mult[d]=insConvPergunta(d,dp).mult(f);}
  if(k.ins&&!podeExcluirProd())return prodExcluirAviso();   // a troca que apaga o produto: mesma permissão de excluir
  const r=insTrocarEmReceitas(k.t.id,para.id,u=>mult[k.dimLinha(u)]||1,!k.ins);
  if(k.ins)insApagar(k.t.id);
  insTrocaFim(`${para.nome} no lugar em ${r.n} receita${r.n>1?'s':''}${r.limpas?` (${r.limpas} já ${r.limpas>1?'tinham':'tinha'} o produto na mesma quantidade: só saiu a linha antiga)`:''}${k.ins?'. Produto apagado':''}`,r.limpas?6500:4000);}
function insTrocaSem(){const k=insTrocaCtx();if(!k)return;const s=k.nRec>1?'s':'';
  if(k.ins&&!podeExcluirProd())return prodExcluirAviso();
  if(k.ins){insApagar(k.t.id);return insTrocaFim(`Produto apagado. ${k.nRec} receita${s} mostra${k.nRec>1?'m':''} o ingrediente como apagado até você escolher um substituto.`,6500);}
  if(!confirm(`Remover este ingrediente de ${k.nRec} receita${s}? A linha sai da receita e o custo deixa de contar com ela.`))return;
  const tira=r=>{if(r&&Array.isArray(r.comps))r.comps=r.comps.filter(c=>!c||c[0]!==k.t.id);};
  Object.values(DB.fichas||{}).forEach(f=>{if(f&&!fRev(f))tira(f);});Object.values(DB.insumos||{}).forEach(p=>{if(p&&p.tipo==='preparado')tira(p);});
  insTrocaFim(`Ingrediente removido de ${k.nRec} receita${s}`);}
/* lista de pendências das receitas (aberta pelo aviso em Fichas Técnicas) */
function fichasPendModal(){const p=recPendencias();
  const orf=Object.entries(p.orf).map(([id,us])=>({id,us,n:insRecN(us),nome:insApagadoNome(id)})).sort((a,b)=>b.n-a.n||a.nome.localeCompare(b.nome));
  if(!orf.length&&!p.uni.length){closeModal();return toast('Nenhuma pendência nas receitas');}
  const sub=t=>`<div class="fx-sublabel" style="margin:4px 0 2px">${t}</div>`;
  modal(`<div class="modal-head"><h3>Receitas com pendência</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    ${orf.length?`<div style="font-size:13px;color:var(--muted);line-height:1.5;margin-bottom:12px">Estes ingredientes saíram do cadastro de produtos, mas continuam nas receitas. A linha não entra no custo: sem substituto, a ficha parece mais barata do que é. Escolha o produto que entra no lugar e a troca vale para todas as receitas de uma vez. Onde ele já foi lançado com a mesma quantidade, a linha antiga só sai.</div>
    ${sub('Ingredientes apagados · '+orf.length)}
    <div style="max-height:${p.uni.length?'34':'50'}vh;overflow:auto;margin-bottom:14px">${orf.map(o=>{const nomes=[...new Set(o.us.map(u=>u.nome))].sort((a,b)=>a.localeCompare(b));
      return `<div style="display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:0"><b style="font-size:13.5px">${o.nome?esc(o.nome):'Produto apagado <span class="gp-mini" style="font-weight:400">nome não guardado</span>'}</b><div class="gp-mini" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(nomes.join(', '))}">${o.n} receita${o.n>1?'s':''}: ${esc(nomes.slice(0,3).join(', '))}${nomes.length>3?' e mais '+(nomes.length-3):''}</div></div><button class="btn btn-ghost btn-sm" style="flex:0 0 auto" onclick="insTrocaModal('${o.id}','pend')">Resolver</button></div>`;}).join('')}</div>`:''}
    ${p.uni.length?`${sub('Unidade a conferir · '+p.uni.length)}
    <div style="font-size:13px;color:var(--muted);line-height:1.5;margin:4px 0 6px">A quantidade foi lançada em peso ou volume e o produto hoje é medido em unidade, ou o contrário. Abra a receita, confira a quantidade e salve.</div>
    <div style="max-height:${orf.length?'24':'50'}vh;overflow:auto">${p.uni.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(u=>`<div style="display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:0"><b style="font-size:13.5px">${esc(u.nome)}</b><div class="gp-mini">${esc(u.ins.nome)}: lançado em ${uSym(u.c[2])}, produto hoje em ${uSym(u.ins.uni)}</div></div><button class="btn btn-ghost btn-sm" style="flex:0 0 auto" onclick="closeModal();${u.tipo==='prep'?'editPreparado':'editFicha'}('${u.id}')">Abrir</button></div>`).join('')}</div>`:''}
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal();fichaFiltro='Com pendência';if(current==='fichas')viewFichas()">Ver as receitas</button><button class="btn btn-primary" onclick="closeModal()">Fechar</button></div>`,true);}
/* mudança de dimensão da unidade (peso/volume ↔ un) de um produto em uso: caixa dentro do cadastro pede o fator antes de salvar */
function insConvInfo(id){const ant=id&&DB.insumos[id];const sel=$('#i_uni');if(!ant||!sel)return null;const de=insDim(ant.uni),para=insDim(sel.value);if(!insDimIncompat(de,para))return null;
  const usos=insUsos(id);if(!usos.length)return null;return {ant,de,para,uni:sel.value,usos,nRec:insRecN(usos),perg:insConvPergunta(de,para)};}
function insConvCheck(){const box=$('#i_conv_box');if(!box)return;const k=insConvInfo(editingInsId);if(!k){box.innerHTML='';return;}
  box.innerHTML=`<div class="alert alert-amber" style="display:block;margin:0 0 14px">
    <div style="font-weight:700;margin-bottom:4px">A unidade mudou de ${uSym(k.ant.uni)} para ${uSym(k.uni)}</div>
    <div style="font-size:12.5px;line-height:1.45;margin-bottom:10px">Este produto está em <b>${k.nRec} receita${k.nRec>1?'s':''}</b>, com as quantidades lançadas em ${BSYM[k.de]}. Informe a conversão e o Flow ajusta as quantidades de todas elas ao salvar. Sem isso o custo das fichas fica errado.</div>
    <div style="display:flex;gap:8px;align-items:center;font-size:13px"><span style="white-space:nowrap">1 ${BSYM[k.perg.um]} equivale a</span><input class="input" id="i_conv_f" type="number" step="0.001" min="0" placeholder="Ex.: 200" style="flex:0 1 110px;min-width:70px;text-align:right" oninput="insConvPrev()"><span>${BSYM[k.perg.em]}</span></div>
    <div id="i_conv_prev" style="font-size:12px;margin-top:7px"></div>
    <label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;margin-top:10px;cursor:pointer"><input type="checkbox" id="i_conv_nao" onchange="insConvPrev()" style="width:16px;height:16px;margin-top:1px;flex:0 0 auto"> <span>Não converter: as quantidades das receitas já estão em ${BSYM[k.para]}</span></label>
  </div>`;insConvPrev();}
function insConvPrev(){const el=$('#i_conv_prev');if(!el)return;const k=insConvInfo(editingInsId);if(!k){el.innerHTML='';return;}
  const nao=!!($('#i_conv_nao')&&$('#i_conv_nao').checked);const fi=$('#i_conv_f');if(fi)fi.disabled=nao;const f=parseFloat((fi||{}).value)||0;const u=k.usos[0];const q=+u.c[1]||0;
  if(nao){el.innerHTML=`Nada muda nas receitas. Ex.: ${esc(u.nome)} continua com <b>${nNum(q)}</b>, agora lido em ${BSYM[k.para]}.`;return;}
  el.innerHTML=f>0?`Ex.: ${esc(u.nome)} passa de <b>${nNum(q)} ${BSYM[k.de]}</b> para <b>${nNum(q*k.perg.mult(f))} ${BSYM[k.para]}</b>.`:'';}
// devolve null (nada a converter), false (falta o fator: não salva) ou {mult}
function insConvLer(id){const k=insConvInfo(id);if(!k)return null;if(!$('#i_conv_f'))insConvCheck();
  if($('#i_conv_nao')&&$('#i_conv_nao').checked)return {mult:1};
  const f=parseFloat(($('#i_conv_f')||{}).value)||0;
  if(!(f>0)){const b=$('#i_conv_box');if(b&&b.scrollIntoView)b.scrollIntoView({block:'center'});const fi=$('#i_conv_f');if(fi)fi.focus();toast('Informe a conversão da unidade para ajustar as receitas',3500);return false;}
  return {mult:k.perg.mult(f)};}
function insConvAplicar(id,conv){const fix=r=>(r.comps||[]).forEach(c=>{if(!c||c[0]!==id)return;if(conv.mult!==1)c[1]=+((+c[1]||0)*conv.mult).toFixed(6);if(c.length>2)c.length=2;});
  Object.values(DB.fichas||{}).forEach(f=>{if(f&&!fRev(f))fix(f);});Object.values(DB.insumos||{}).forEach(p=>{if(p&&p.tipo==='preparado'&&p.id!==id)fix(p);});}
/* linha de ingrediente apagado dentro do editor de ficha/preparado (mexe só no rascunho; vale ao salvar a receita) */
function compApagadoCard(row,idx){const nm=insApagadoNome(row[0]);const qt=compQtdTxt(row,null);
  if(idx===fichaEditIdx)return `<div class="ins-card edit" style="border-color:var(--red);box-shadow:0 0 0 1px var(--red)">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;width:100%;gap:10px"><div style="min-width:0"><b style="font-size:14px;display:block;color:var(--red)">Ingrediente apagado${nm?': '+esc(nm):''}</b><div style="font-size:11.5px;color:var(--soft);margin-top:2px">Qtd lançada: ${qt}. Escolha o produto que entra no lugar.</div></div><div class="ins-concluir" onclick="fichaEditIdx=-1;renderInsumosPanel()">Cancelar</div></div>
    <input class="input" id="f_sub_q" style="margin-top:10px" placeholder="Buscar produto substituto" oninput="fichaSubBusca(${idx})" autocomplete="off"><div id="f_sub_res"></div></div>`;
  return `<div class="ins-card" style="flex-wrap:wrap;border-color:var(--red);background:var(--red-bg)">
    <div class="info" style="flex:1 1 100%"><b style="color:var(--red);white-space:normal">Ingrediente apagado${nm?': '+esc(nm):''}</b><div class="sub">Qtd: ${qt} • não entra no custo</div></div>
    <div class="ins-rm" style="background:var(--navy);color:#fff" onclick="fichaEditIdx=${idx};renderInsumosPanel();fichaSubBusca(${idx})">Escolher substituto</div>
    <div class="ins-rm" style="background:var(--card)" onclick="draftComps.splice(${idx},1);fichaEditIdx=-1;renderInsumosPanel();recalcFicha()">Remover</div></div>`;}
function fichaSubBusca(idx){const box=$('#f_sub_res');const row=draftComps[idx];if(!box||!row)return;const q=lmNorm(($('#f_sub_q')||{}).value||'');
  const usados=new Set(draftComps.map(c=>c[0]));const proprio=$('#ptab_c')?editingInsId:null;const fora=i=>usados.has(i.id)||i.id===proprio;let ms,tit='';
  if(q)ms=Object.values(DB.insumos).filter(i=>!fora(i)&&lmNorm(i.nome).includes(q)).sort((a,b)=>a.nome.localeCompare(b.nome)).slice(0,8);
  else{ms=insSugestoes(insApagadoNome(row[0]),fora,5);tit=ms.length?'Parecidos com o nome antigo':'';}
  box.innerHTML=(tit?`<div class="gp-mini" style="margin-top:8px">${tit}</div>`:'')+(ms.length?`<div class="ins-results">${ms.map(i=>`<div onclick="fichaSubEscolher(${idx},'${i.id}')">${esc(i.nome)}${i.tipo==='preparado'?' (preparado)':''} <span style="float:right;opacity:.7">${fmtBRLp(custoInsumoBase(i))}/${bSym(i.uni)}</span></div>`).join('')}</div>`:(q?`<div style="font-size:12px;color:var(--soft);padding:6px 2px">Nenhum produto encontrado.</div>`:''));}
function fichaSubEscolher(idx,novoId){const row=draftComps[idx];const novo=DB.insumos[novoId];if(!row||!novo)return;const tomb=(DB.insApagados||{})[row[0]]||{};
  const dimAnt=(row[2]&&BASE[row[2]])||(tomb.uni?insDim(tomb.uni):'');const mesma=!!dimAnt&&!insDimIncompat(dimAnt,insDim(novo.uni));
  row[0]=novoId;if(!(row[2]&&BASE[row[2]]===insDim(novo.uni)))row.length=2;
  fichaEditIdx=mesma?-1:idx;renderInsumosPanel();recalcFicha();   // mesma medida: quantidade vale igual; outra medida ou desconhecida: abre a linha para conferir
  toast(mesma?novo.nome+' entrou no lugar':'Confira a quantidade: '+novo.nome+' é medido em '+bSym(novo.uni),mesma?2200:4500);}
function fichaCompConcluir(idx){const r=draftComps[idx];const ins=r&&DB.insumos[r[0]];if(ins&&compUniTroca(r,ins))r.length=2;fichaEditIdx=-1;renderInsumosPanel();recalcFicha();}

/* ---- GERENCIAR CATEGORIAS (Insumos · Pratos · Fornecedores) ---- */
let catTab='insumo';
function gerenciarCategorias(t){catTab=t||catTab||'insumo';dbCats();DB.fin=DB.fin||{};DB.fin.fornecedores=DB.fin.fornecedores||[];
  // cada tela vê só o que lhe interessa: Produtos → produtos e fornecedores; Fichas Técnicas → categorias de prato
  const tabs=(catTab==='prato')?[['prato','Pratos']]:[['insumo','Produtos'],['fornecedor','Fornecedores']];
  let body='';
  if(catTab==='fornecedor'){
    const fs=DB.fin.fornecedores;const docsNota=fornDocsDasNotas();
    body=`<div style="display:flex;gap:8px;margin-bottom:6px"><input class="input" id="cat_new" placeholder="Novo fornecedor..." onkeydown="if(event.key==='Enter')addCatItem()"><button class="btn btn-primary" style="padding:0 18px" onclick="addCatItem()">${icoPlus}</button></div>
    <div style="font-size:12px;color:var(--muted);margin-bottom:13px">Os fornecedores ficam disponíveis ao cadastrar um insumo. A <b>condição de pagamento</b> é aplicada sozinha nos lançamentos desse fornecedor (ex.: 3x a cada 30 dias). O <b>CNPJ</b> aparece na janela do boleto, para filtrar no DDA do banco; em cinza, o que veio das notas da Sefaz.</div>
    ${fs.length?catFerrHTML('fornecedor',fs.length,null):''}
    <div class="cat-scroll" id="catLista">${fs.length?fs.map(f=>`<div class="cat-row" data-n="${esc(f.nome||'')}" data-busca="${esc(String(f.cnpj||'')+' '+docFmt(f.cnpj||''))}" style="flex-wrap:wrap;gap:8px"><span style="flex:1 1 150px;min-width:0">${esc(f.nome||'(sem nome)')}</span>
      <input class="input" style="flex:0 1 178px;min-width:140px;padding:5px 8px;font-size:12.5px" inputmode="text" autocomplete="off" spellcheck="false" placeholder="${esc(docFmt(docsNota[(f.nome||'').trim().toLowerCase()]||'')||'CNPJ ou CPF')}" value="${esc(docFmt(f.cnpj||''))}" onchange="fornCnpjCampo('${f.id}',this)" aria-label="CNPJ de ${esc(f.nome||'')}">
      <span style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--soft)">Pagamento
        <select class="input" style="width:96px;padding:5px 7px" onchange="fornCondSet('${f.id}','condN',this.value)"><option value="">à vista</option>${Array.from({length:12},(_,k)=>k+1).map(n=>`<option value="${n}" ${(+f.condN||0)===n?'selected':''}>${n}x</option>`).join('')}</select>
        <select class="input" style="width:100px;padding:5px 7px" ${+f.condN>0?'':'disabled'} onchange="fornCondSet('${f.id}','condIv',this.value)">${[['30','30 dias'],['M','mensal'],['15','15 dias'],['7','7 dias'],['14','14 dias'],['21','21 dias'],['28','28 dias'],['45','45 dias'],['60','60 dias']].map(([v,l])=>`<option value="${v}" ${(f.condIv||'30')===v?'selected':''}>${l}</option>`).join('')}</select></span>
      <button class="mini-del" onclick="delForn('${f.id}')">${icoX}</button></div>`).join(''):'<div style="font-size:13px;color:var(--soft);padding:8px 0">Nenhum fornecedor cadastrado.</div>'}<div class="cat-vazio" id="catVazio" style="display:none">Nenhum fornecedor encontrado.</div></div>`;
  }else if(catTab==='insumo'){
    const grupos=ordPt(Object.keys(DB.categorias||{}));
    if(!grupos.includes(catGrupoIns))catGrupoIns=grupos.includes('CMV')?'CMV':(grupos[0]||'');
    const subs=ordPt(((DB.categorias[catGrupoIns]||{subs:[]}).subs)||[]);
    const sets=setoresSemPrincipal();const mat=!!sets.length&&!ehMobile();   // computador: matriz subcategoria × setor; celular: cartões com etiquetas
    const nMarc=sets.length?subs.filter(x=>catSetoresDe(catGrupoIns,x).length).length:null;
    const armEnt=estArmNome(estCfg().armEntrada);
    const entSel=(x,ent)=>`<select class="input cat-ent${ent?' on':''}" title="Estoque de entrada: onde a compra desta subcategoria dá entrada" aria-label="Entra em (${esc(x)})" onchange="catEntradaSel(this)"><option value="">${mat?'':'entra no '}${esc(armEnt)}</option>${sets.map(a=>`<option value="${esc(a.id)}" ${ent===a.id?'selected':''}>${mat?'':'entra em '}${esc(a.nome)}</option>`).join('')}</select>`;
    const nPH=nP=>nP?` <span class="gp-mini">${nP} produto${nP>1?'s':''}</span>`:'';
    const delB=x=>`<button class="mini-del" title="Remover ${esc(x)}" aria-label="Remover ${esc(x)}" onclick="catDelLinha(this)">${icoX}</button>`;
    const dados=x=>`data-n="${esc(x)}" data-g="${esc(catGrupoIns)}" data-s="${esc(x)}" data-marc="${catSetoresDe(catGrupoIns,x).length?1:0}"`;
    let lista;
    if(!subs.length)lista=`<div class="cat-scroll" id="catLista"><div style="font-size:13px;color:var(--soft);padding:8px 0">Nenhuma subcategoria nesta categoria.</div></div>`;
    else if(mat)lista=`<div class="cat-mat-wrap"><table class="cat-mat"><thead><tr><th class="cm-nome" scope="col">Subcategoria</th>${sets.map(a=>`<th class="cm-set" scope="col"><button type="button" class="cm-col" data-a="${esc(a.id)}" data-nome="${esc(a.nome)}" onclick="catColToggle(this)" title="Marcar ${esc(a.nome)} em todas as subcategorias da lista (se já estão todas marcadas, desmarca)">${esc(a.nome)}<span class="cm-n" data-na="${esc(a.id)}">${subs.filter(x=>catSetoresDe(catGrupoIns,x).includes(a.id)).length}</span></button></th>`).join('')}<th class="cm-ent" scope="col">Entra em</th><th class="cm-del" aria-label="Remover"></th></tr></thead>
      <tbody id="catLista">${subs.map(x=>{const lig=catSetoresDe(catGrupoIns,x);return `<tr ${dados(x)}><th class="cm-nome" scope="row"><span class="cm-txt" title="${esc(x)}">${esc(x)}</span>${nPH(nProdutosDaSub(catGrupoIns,x))}</th>${sets.map(a=>`<td class="cm-set">${catChkHTML(a,lig.includes(a.id),x,true)}</td>`).join('')}<td class="cm-ent">${entSel(x,catEntradaDe(catGrupoIns,x))}</td><td class="cm-del">${delB(x)}</td></tr>`;}).join('')}</tbody></table><div class="cat-vazio" id="catVazio" style="display:none"></div></div>`;
    else lista=`<div class="cat-scroll" id="catLista">${subs.map(x=>{const lig=catSetoresDe(catGrupoIns,x);
      return `<div class="cat-row" ${dados(x)} style="flex-wrap:wrap;gap:6px"><span style="flex:1 1 90px;min-width:0">${esc(x)}${nPH(nProdutosDaSub(catGrupoIns,x))}</span>${sets.length?`<span class="cat-chks" role="group" aria-label="Setores de ${esc(x)}">${sets.map(a=>catChkHTML(a,lig.includes(a.id),x,false)).join('')}<span class="gp-mini cat-todos" style="align-self:center;${lig.length?'display:none':''}" title="Sem setor marcado: aparece em todos os setores que não têm subcategoria própria">todos</span>${entSel(x,catEntradaDe(catGrupoIns,x))}</span>`:''}${delB(x)}</div>`;}).join('')}<div class="cat-vazio" id="catVazio" style="display:none"></div></div>`;
    body=`<div class="cat-topo"><label class="cat-topo-cat"><span>Categoria</span><select class="input" aria-label="Categoria" onchange="catGrupoIns=this.value;gerenciarCategorias('insumo')">${grupos.map(g=>`<option ${g===catGrupoIns?'selected':''}>${esc(g)}</option>`).join('')}</select></label>
      <div class="cat-topo-add"><input class="input" id="cat_new" placeholder="Nova subcategoria em ${esc(catGrupoIns)}..." onkeydown="if(event.key==='Enter')addCatItem()"><button class="btn btn-primary" style="padding:0 18px" aria-label="Incluir subcategoria" onclick="addCatItem()">${icoPlus}</button></div></div>
    <details class="ux-ajuda cat-ajuda"><summary>Mesmas categorias dos Lançamentos Financeiros${sets.length?' · como funcionam os setores e o "Entra em"':''}</summary><div class="cat-ajuda-txt">São as mesmas categorias e subcategorias dos <b>Lançamentos Financeiros</b>. O que você mudar aqui vale para os dois lugares.${sets.length?`<br><b>Setores:</b> marque os setores em que cada subcategoria fica disponível para requisição, contagem e posição. Um setor com alguma subcategoria marcada passa a ver <b>só</b> o que está marcado para ele (mais as exceções por produto). Setor sem nada marcado vê tudo o que não foi dado a outro setor. O principal sempre vê tudo.${mat?' Clicar no nome do setor, no topo da coluna, marca (ou desmarca) o setor em todas as subcategorias da lista.':''}<br><b>Entra em:</b> onde a compra dessa subcategoria dá entrada (padrão: ${esc(armEnt)}).`:''}</div></details>
    ${subs.length?catFerrHTML('insumo',subs.length,nMarc):''}
    ${lista}`;
  }else{
    const list=catList(catTab);
    body=`<div style="display:flex;gap:8px;margin-bottom:6px"><input class="input" id="cat_new" placeholder="Nova categoria de ${catTab==='prato'?'prato':'insumo'}..." onkeydown="if(event.key==='Enter')addCatItem()"><button class="btn btn-primary" style="padding:0 18px" onclick="addCatItem()">${icoPlus}</button></div>
    <div style="font-size:12px;color:var(--muted);margin-bottom:13px">${catTab==='prato'?'Organizam o cardápio nas Fichas Técnicas, na ficha impressa e no relatório do buffet. Não têm relação com as categorias financeiras. ':''}Categorias <b style="color:var(--gold)">douradas</b> são padrão do sistema. As <b>brancas</b> são suas e podem ser removidas.</div>
    <div class="cat-scroll">${list.map(c=>{const pad=isCatPadrao(catTab,c);const idx=pad?-1:dbCats()[catTab].indexOf(c);return `<div class="cat-row ${pad?'cat-pad':''}"><span>${esc(c)}${pad?'<span class="cat-badge">padrão</span>':''}</span>${pad?'':`<button class="mini-del" onclick="delCatIdx(${idx})">${icoX}</button>`}</div>`;}).join('')}</div>`;
  }
  const titulo=catTab==='prato'?'Categorias de prato':'Categorias e fornecedores';
  modal(`<div class="modal-head"><h3>${titulo}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    ${tabs.length>1?`<div class="chan-tabs" style="margin-top:0">${tabs.map(([k,l])=>`<button type="button" class="${catTab===k?'on':''}" onclick="gerenciarCategorias('${k}')">${l}</button>`).join('')}</div>`:''}
    ${body}
  </div>
  <div class="modal-foot"><button class="btn btn-primary" onclick="closeModal()">Concluir</button></div>`);
  if(document.querySelector('#modalRoot .cat-mat')){const md=document.querySelector('#modalRoot .modal');if(md)md.classList.add('cat-larga');}
  catFiltrar();
  setTimeout(()=>{const el=$('#cat_new');if(el)el.focus();},30);
}
/* #134: busca e filtro "Só marcadas / Todas" na lista de subcategorias e busca na de fornecedores; etiquetas de setor com checkbox.
   Só muda a tela: o que é gravado continua igual (DB.fin.catSetores[grupo|sub] = ids dos setores, via catSetorToggle).
   A busca e o filtro ficam guardados enquanto a janela é redesenhada (incluir, apagar, trocar condição ou categoria). */
const CATF={insumo:{q:'',so:false},fornecedor:{q:'',so:false}};
function catFerrHTML(tab,total,nMarc){const f=CATF[tab];const fem=tab==='insumo';
  return `<div class="cat-ferr"><input class="input cat-busca" id="catBusca" type="search" autocomplete="off" value="${esc(f.q)}" placeholder="🔎 ${fem?'Buscar subcategoria…':'Buscar fornecedor ou CNPJ…'}" aria-label="${fem?'Buscar subcategoria':'Buscar fornecedor'}" oninput="CATF['${tab}'].q=this.value;catFiltrar()">${nMarc!=null?`<div class="pill-filter" id="catFiltro" role="group" aria-label="Mostrar"><button type="button" data-so="0" class="${f.so?'':'on'}" aria-pressed="${!f.so}" onclick="catSoMarc(false)">Todas<b id="catNTodas">${total}</b></button><button type="button" data-so="1" class="${f.so?'on':''}" aria-pressed="${!!f.so}" onclick="catSoMarc(true)">Só marcadas<b id="catNMarc">${nMarc}</b></button></div>`:''}</div><div class="cat-conta" id="catConta"></div>`;}
function catChkHTML(a,on,sub,soCaixa){const t=on?'Disponível em '+a.nome+' ('+sub+') · toque para tirar':'Toque para liberar em '+a.nome+' ('+sub+')';
  return `<button type="button" class="cat-chk${soCaixa?' cm-chk':''}${on?' on':''}" role="checkbox" aria-checked="${on?'true':'false'}" data-a="${esc(a.id)}" data-nome="${esc(a.nome)}"${soCaixa?` aria-label="${esc(a.nome)}: ${esc(sub)}"`:''} title="${esc(t)}" onclick="catChkToggle(this)"><span class="cat-chk-box" aria-hidden="true"></span>${soCaixa?'':esc(a.nome)}</button>`;}
function catLinhaSync(row){const lig=catSetoresDe(row.dataset.g,row.dataset.s);const sub=row.dataset.s;
  row.querySelectorAll('.cat-chk').forEach(b=>{const on=lig.includes(b.dataset.a);const nome=b.dataset.nome||'';b.classList.toggle('on',on);b.setAttribute('aria-checked',on?'true':'false');b.title=on?'Disponível em '+nome+' ('+sub+') · toque para tirar':'Toque para liberar em '+nome+' ('+sub+')';});
  row.dataset.marc=lig.length?'1':'0';const t=row.querySelector('.cat-todos');if(t)t.style.display=lig.length?'none':'';}
function catContagens(){const rows=[...document.querySelectorAll('#catLista>[data-s]')];const nm=$('#catNMarc');if(nm)nm.textContent=rows.filter(r=>r.dataset.marc==='1').length;
  document.querySelectorAll('#modalRoot .cm-n[data-na]').forEach(el=>{const a=el.dataset.na;el.textContent=rows.filter(r=>catSetoresDe(r.dataset.g,r.dataset.s).includes(a)).length;});}
// a linha não some na hora (só ao filtrar de novo), para a lista não pular embaixo do dedo
function catChkToggle(btn){const row=btn.closest('[data-s]');if(!row)return;catSetorToggle(row.dataset.g,row.dataset.s,btn.dataset.a);catLinhaSync(row);catContagens();}
/* cabeçalho da coluna (matriz): marca o setor em todas as subcategorias da lista (só as que a busca/filtro mostram);
   se já estão todas marcadas, desmarca, com confirmação. Grava igual ao catSetorToggle: ids em fin.catSetores. */
function catColToggle(btn){const a=btn.dataset.a,nome=btn.dataset.nome||estArmNome(a);
  const rows=[...document.querySelectorAll('#catLista>[data-s]')].filter(r=>r.style.display!=='none');if(!rows.length)return;
  const tem=r=>catSetoresDe(r.dataset.g,r.dataset.s).includes(a);const faltam=rows.filter(r=>!tem(r)).length;
  const aplica=marcar=>{const m=catSetoresMap();rows.forEach(r=>{const k=catSetorKey(r.dataset.g,r.dataset.s);let l=Array.isArray(m[k])?m[k].slice():[];const ja=l.includes(a);
      if(marcar&&!ja)l=l.concat([a]);else if(!marcar&&ja)l=l.filter(x=>x!==a);if(l.length)m[k]=l;else delete m[k];catLinhaSync(r);});
    save();catContagens();toast((marcar?'Liberado em ':'Tirado de ')+nome+': '+rows.length+' subcategoria'+(rows.length>1?'s':''));};
  if(faltam)return aplica(true);
  uxConfirma({titulo:'Desmarcar '+esc(nome)+' em '+rows.length+' subcategoria'+(rows.length>1?'s':'')+'?',texto:'Elas deixam de estar marcadas para '+esc(nome)+'. Se o setor ficar sem nenhuma subcategoria marcada, ele volta a ver tudo o que não foi dado a outro setor.',sim:'Desmarcar todas',nao:'Cancelar',perigo:true},()=>aplica(false));}
function catEntradaSel(sel){const row=sel.closest('[data-s]');if(!row)return;catEntradaSet(row.dataset.g,row.dataset.s,sel.value);sel.classList.toggle('on',!!sel.value);}
function catDelLinha(btn){const row=btn.closest('[data-s]');if(row)delSubIns(row.dataset.g,row.dataset.s);}
function catSoMarc(v){CATF[catTab].so=!!v;document.querySelectorAll('#catFiltro button').forEach(b=>{const on=(b.dataset.so==='1')===!!v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');});catFiltrar();}
function catFiltrar(){const box=$('#catLista');if(!box)return;const f=CATF[catTab]||{q:'',so:false};const q=lmNorm((f.q||'').trim());const so=!!f.so&&!!$('#catFiltro');
  const rows=[...box.querySelectorAll(':scope>[data-n]')];let vis=0;
  rows.forEach(r=>{const ok=(!q||lmNorm((r.dataset.n||r.textContent)+' '+(r.dataset.busca||'')).includes(q))&&(!so||r.dataset.marc==='1');r.style.display=ok?'':'none';if(ok)vis++;});
  const vz=$('#catVazio');if(vz){vz.style.display=(rows.length&&!vis)?'':'none';vz.textContent=(so&&!q)?'Nenhuma subcategoria marcada em algum setor.':catTab==='insumo'?'Nenhuma subcategoria encontrada.':'Nenhum fornecedor encontrado.';}
  const c=$('#catConta');if(c)c.textContent=(q||so)?'Mostrando '+vis+' de '+rows.length:'';}
function addCatItem(){const el=$('#cat_new');if(!el)return;const v=el.value.trim();if(!v)return;
  if(catTab==='fornecedor'){DB.fin.fornecedores=DB.fin.fornecedores||[];if(DB.fin.fornecedores.some(f=>(f.nome||'').toLowerCase()===v.toLowerCase()))return toast('Fornecedor já existe');DB.fin.fornecedores.push({id:uid(),nome:v,contato:''});}
  else if(catTab==='insumo'){const g=DB.categorias[catGrupoIns];if(!g)return;if(g.subs.some(x=>x.toLowerCase()===v.toLowerCase()))return toast('Essa subcategoria já existe');g.subs.push(v);}
  else{dbCats();if(catList(catTab).some(c=>c.toLowerCase()===v.toLowerCase()))return toast('Categoria já existe');DB.cats[catTab].push(v);}
  save();gerenciarCategorias();}
function delSubIns(g,sub){const c=DB.categorias[g];if(!c)return;
  const usoProd=Object.values(DB.insumos||{}).filter(i=>(i.sub||i.cat)===sub&&(i.grupo||'CMV')===g).length;
  const usoLanc=(DB.lancamentos||[]).filter(l=>l.grupo===g&&l.sub===sub).length;
  if(usoProd||usoLanc){if(!confirm('A subcategoria "'+sub+'" está em uso em '+usoProd+' produto(s) e '+usoLanc+' lançamento(s).\n\nRemover mesmo assim? Os registros antigos mantêm o nome, mas ela some da lista de escolha.'))return;}
  c.subs=c.subs.filter(x=>x!==sub);save();gerenciarCategorias();}
function delCatIdx(i){dbCats();if(i>=0&&catTab==='prato'){const n=catPratoEmUso(DB.cats.prato[i]);if(n)return toast('Categoria em uso por '+n+' ficha'+(n>1?'s':'')+'. Troque a categoria delas antes de remover.',5000);}if(i>=0)DB.cats[catTab].splice(i,1);save();gerenciarCategorias();}
function fornCondSet(id,campo,v){const f=(DB.fin.fornecedores||[]).find(x=>x.id===id);if(!f)return;
  if(campo==='condN'){f.condN=parseInt(v)||0;if(f.condN&&!f.condIv)f.condIv='30';}else f.condIv=v||'30';
  save();gerenciarCategorias('fornecedor');}
function fornCond(nome){const n=(nome||'').trim().toLowerCase();if(!n)return null;const f=((DB.fin&&DB.fin.fornecedores)||[]).find(x=>(x.nome||'').trim().toLowerCase()===n);
  return (f&&+f.condN>0)?{n:+f.condN,iv:f.condIv||'30',nome:f.nome}:null;}
function delForn(id){if(!confirm('Remover este fornecedor?'))return;DB.fin.fornecedores=(DB.fin.fornecedores||[]).filter(f=>f.id!==id);save();gerenciarCategorias();}

/* ---- IMPORTAR / MODELO DE INSUMOS (planilha) ---- */
function baixarTemplateInsumos(){
  const tem=Object.values(DB.insumos).some(i=>i.tipo!=='preparado');
  modal(`<div class="modal-head"><h3>Baixar planilha</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13.5px;font-weight:700;margin-bottom:4px">📋 Modelo padrão para importar</div>
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:11px">Planilha com o cabeçalho correto e exemplos. Preencha e use <b>Importar</b>. Categorias e fornecedores que não existirem são <b>criados automaticamente</b>.</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn btn-primary" onclick="exportarInsumos('modelo','xlsx')">⬇ Excel (.xlsx)</button>
      <button class="btn btn-ghost" onclick="exportarInsumos('modelo','csv')">⬇ CSV (.csv)</button>
    </div>
    ${tem?`<div style="border-top:1px solid var(--line);margin-top:18px;padding-top:16px">
      <div style="font-size:13.5px;font-weight:700;margin-bottom:4px">⬇ Meus insumos atuais</div>
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:11px">Baixe sua lista já cadastrada para editar e reimportar.</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-ghost" onclick="exportarInsumos('dados','xlsx')">⬇ Excel (.xlsx)</button>
        <button class="btn btn-ghost" onclick="exportarInsumos('dados','csv')">⬇ CSV (.csv)</button>
      </div></div>`:''}
  </div>`);
}
function insumoAOA(modo){
  const header=['Produto/Insumo','Grupo','Fornecedor','Peso/Conteúdo','Unidade','Valor Embalagem','Código'];
  if(modo==='modelo')return [header];   // modelo em branco, só o cabeçalho
  const prontos=Object.values(DB.insumos).filter(i=>i.tipo!=='preparado');
  return [header,...prontos.map(i=>[i.nome,i.cat,i.fornecedor||'',i.qtd,uSym(i.uni),i.preco,insCod(i)])];
}
async function exportarInsumos(modo,fmt){const aoa=insumoAOA(modo);const arq=modo==='modelo'?'modelo-insumos':'meus-insumos';
  if(fmt==='csv'){
    const csv=aoa.map(r=>r.map(c=>{let s=(typeof c==='number')?String(c).replace('.',','):String(c);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}).join(';')).join('\r\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'}));a.download=arq+'.csv';a.click();
  }else{
    try{const XLSX=await loadXLSX();const ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=[{wch:26},{wch:16},{wch:14},{wch:16},{wch:10},{wch:16},{wch:14}];const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Insumos');XLSX.writeFile(wb,arq+'.xlsx');}
    catch(e){return toast('Não foi possível gerar o Excel. Tente CSV.');}
  }
  closeModal();toast(modo==='modelo'?'Modelo baixado':'Insumos exportados');
}
function loadXLSX(){return new Promise((res,rej)=>{if(window.XLSX)return res(window.XLSX);const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';s.onload=()=>res(window.XLSX);s.onerror=()=>rej(new Error('xlsx'));document.head.appendChild(s);});}
function parseCSV(text){text=text.replace(/^﻿/,'');const l0=(text.split('\n')[0]||'');const delim=((l0.match(/;/g)||[]).length>=(l0.match(/,/g)||[]).length)?';':',';
  const rows=[];let cur=[],val='',q=false;
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){val+='"';i++;}else q=false;}else val+=ch;}
    else{if(ch==='"')q=true;else if(ch===delim){cur.push(val);val='';}else if(ch==='\n'){cur.push(val);rows.push(cur);cur=[];val='';}else if(ch==='\r'){}else val+=ch;}}
  if(val.length||cur.length){cur.push(val);rows.push(cur);}return rows;}
function normUni(s){s=(s||'').toString().trim().toLowerCase();const m={g:'g',gr:'g',grama:'g',gramas:'g',kg:'kg',quilo:'kg',quilos:'kg',quilograma:'kg',quilogramas:'kg',ml:'ml',mililitro:'ml',mililitros:'ml',l:'L',lt:'L',litro:'L',litros:'L',un:'un',und:'un',unid:'un',unidade:'un',unidades:'un',pc:'un'};return m[s]||'un';}
function parseNumBR(s){if(typeof s==='number')return s;s=(s||'').toString().replace(/[^\d.,-]/g,'').trim();if(!s)return 0;
  if(s.indexOf(',')>=0&&s.indexOf('.')>=0)s=s.replace(/\./g,'').replace(',','.');else if(s.indexOf(',')>=0)s=s.replace(',','.');
  return parseFloat(s)||0;}
async function importarInsumos(input){const f=input&&input.files&&input.files[0];if(input)input.value='';if(!f)return;
  let rows;
  try{
    if(/\.xlsx?$/i.test(f.name)){const XLSX=await loadXLSX();const data=new Uint8Array(await f.arrayBuffer());const wb=XLSX.read(data,{type:'array'});const ws=wb.Sheets[wb.SheetNames[0]];rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:''});}
    else{rows=parseCSV(await f.text());}
  }catch(e){return toast('Não foi possível ler o arquivo. Use o modelo em Baixar.');}
  aplicarImportInsumos(rows);
}
function aplicarImportInsumos(rows){if(!podeCriarProd())return prodTravadoAviso();
  rows=(rows||[]).filter(r=>r&&r.some(c=>(c||'').toString().trim()!==''));
  if(!rows.length)return toast('Planilha vazia');
  const head=rows[0].map(c=>(c||'').toString().toLowerCase());
  const find=(...keys)=>head.findIndex(h=>keys.some(k=>h.indexOf(k)>=0));
  let iNome=find('produto','insumo','nome'),iCat=find('grupo','categ'),iForn=find('fornec'),iUni=find('unidade','unid','und'),iQtd=find('peso','conteúdo','conteudo','quant','qtd','compra'),iVal=find('embalagem','valor','preç','pre');
  let iCod=insCodColuna(head);
  let start=1;
  if(iNome<0){iNome=0;iCat=1;iForn=-1;iUni=2;iQtd=3;iVal=4;iCod=-1;start=0;}
  DB.fin=DB.fin||{};DB.fin.fornecedores=DB.fin.fornecedores||[];
  let n=0;
  for(let r=start;r<rows.length;r++){const row=rows[r]||[];const nome=(row[iNome]||'').toString().trim();if(!nome)continue;
    const cat=((iCat>=0&&row[iCat])?row[iCat]:'Mercearia').toString().trim()||'Mercearia';
    const forn=(iForn>=0&&row[iForn]?row[iForn]:'').toString().trim();
    const uni=normUni(iUni>=0?row[iUni]:'un');
    const qtd=parseNumBR(iQtd>=0?row[iQtd]:1)||1;
    const preco=parseNumBR(iVal>=0?row[iVal]:0);
    const nid=uid();DB.insumos[nid]={id:nid,nome,cat,grupo:'CMV',sub:cat,tipo:'pronto',uni,qtd,preco,fornecedor:forn};
    const codImp=iCod>=0?insCodLimpa(row[iCod]):'';if(codImp)DB.insumos[nid].codigo=codImp;
    if(cat){nfeEnsureCats();const g=DB.categorias['CMV'];if(g&&!g.subs.includes(cat))g.subs.push(cat);} // a subcategoria da planilha entra na mesma lista dos Lançamentos
    if(forn&&!DB.fin.fornecedores.some(f=>(f.nome||'').toLowerCase()===forn.toLowerCase()))DB.fin.fornecedores.push({id:uid(),nome:forn,contato:''});
    n++;}
  if(!n)return toast('Nenhuma linha válida encontrada');
  save();viewInsumos();toast(n+' produto(s) importado(s)');
}

/* ----- Importar NF-e (XML) — cria/atualiza insumos + lança a compra ----- */
function parseNFe(text){
  let doc;try{doc=new DOMParser().parseFromString(text,'application/xml');}catch(e){return null;}
  if(!doc||doc.getElementsByTagName('parsererror').length)return null;
  const one=(p,t)=>{const e=p&&p.getElementsByTagNameNS('*',t)[0];return e?e.textContent.trim():'';};
  const emit=doc.getElementsByTagNameNS('*','emit')[0], ide=doc.getElementsByTagNameNS('*','ide')[0];
  if(!emit&&!doc.getElementsByTagNameNS('*','det').length)return null;
  const fornecedor=emit?one(emit,'xNome'):'';
  const cnpj=emit?one(emit,'CNPJ'):'';
  const nNF=ide?one(ide,'nNF'):'';
  let data=ide?(one(ide,'dhEmi')||one(ide,'dEmi')):''; data=(data||'').slice(0,10);
  const num=(p,t)=>{const v=parseFloat(one(p,t));return isFinite(v)?v:0;};
  const itens=Array.from(doc.getElementsByTagNameNS('*','det')).map(det=>{const prod=det.getElementsByTagNameNS('*','prod')[0];if(!prod)return null;
    const imp=det.getElementsByTagNameNS('*','imposto')[0];
    // cobrados POR FORA do preço do item (o ICMS normal já está dentro do vProd — não entra aqui)
    const porFora=(imp?num(imp,'vICMSST')+num(imp,'vFCPST')+num(imp,'vIPI'):0)
                  +num(prod,'vFrete')+num(prod,'vSeg')+num(prod,'vOutro')-num(prod,'vDesc');
    return {desc:one(prod,'xProd'),uCom:one(prod,'uCom'),qtd:parseFloat(one(prod,'qCom'))||0,vUn:parseFloat(one(prod,'vUnCom'))||0,vTotal:parseFloat(one(prod,'vProd'))||0,vExtraNota:+porFora.toFixed(2),cfop:one(prod,'CFOP')};}).filter(Boolean);
  if(!itens.length)return null;
  const vNF=doc.getElementsByTagNameNS('*','vNF')[0];
  let total=vNF?parseFloat(vNF.textContent)||0:0; if(!total)total=itens.reduce((s,i)=>s+i.vTotal,0);
  // duplicatas: a própria nota traz o parcelamento (nº, vencimento e valor de cada parcela)
  const dups=Array.from(doc.getElementsByTagNameNS('*','dup')).map(d=>({
    n:one(d,'nDup'),venc:(one(d,'dVenc')||'').slice(0,10),valor:parseFloat(one(d,'vDup'))||0}))
    .filter(x=>x.venc&&x.valor>0);
  const natOp=ide?one(ide,'natOp'):'';const tPags=Array.from(doc.getElementsByTagNameNS('*','detPag')).map(p=>one(p,'tPag')).filter(Boolean);
  return {fornecedor,cnpj,nNF,data,total,itens,dups,natOp,tPags};
}
/* ----- Impostos e despesas que entram no custo real do produto -----
   Na nota, o preço do item (vProd) NÃO inclui ICMS-ST, IPI, frete, seguro e outras despesas,
   mas o restaurante paga tudo isso — então isso é custo do produto. Já o ICMS "normal" é
   imposto por dentro: JÁ está no vProd, e somá-lo de novo inflaria o custo.
   No XML pegamos item a item (preciso). O que faltar para fechar o Valor Total da Nota
   (frete/despesas informados só no total, ou o caso do PDF) é rateado proporcional ao item. */
function nfeCalcExtras(d){
  const itens=(d&&d.itens)||[];
  const somaProd=itens.reduce((s,i)=>s+(+i.vTotal||0),0);
  itens.forEach(i=>{const e=+i.vExtraNota||0;i.vExtra=isFinite(e)?+e.toFixed(2):0;});
  const somaExtra=itens.reduce((s,i)=>s+(i.vExtra||0),0);
  const totalNota=+d.total||0;
  const resid=+(totalNota-somaProd-somaExtra).toFixed(2);
  if(totalNota>0&&somaProd>0&&Math.abs(resid)>0.02){
    let acc=0;const ult=itens.length-1;
    itens.forEach((i,k)=>{
      const add=(k===ult)?+(resid-acc).toFixed(2):+(resid*((+i.vTotal||0)/somaProd)).toFixed(2);
      if(k<ult)acc=+(acc+add).toFixed(2);
      i.vExtra=+((i.vExtra||0)+add).toFixed(2);});
  }
  itens.forEach(i=>{if(!isFinite(i.vExtra))i.vExtra=0;});
  d.somaProdutos=+somaProd.toFixed(2);
  d.totalExtras=+itens.reduce((s,i)=>s+(i.vExtra||0),0).toFixed(2);
  // muito acima do normal costuma ser item não lido no PDF, não imposto — aí avisamos em vez de embutir
  d.extrasSuspeito=somaProd>0&&d.totalExtras>somaProd*0.6;
  return d;
}
/* aplica as duplicatas da nota a um lançamento, na fatia que cabe a ele */
let nfeDupSemVenc=false;   // alguma duplicata da nota veio sem vencimento (#279)
function nfeAplicaDups(nv,d,fatia){const dups=(d&&d.dups)||[];
  if(dups.length<=1)return nv;                       // à vista ou parcela única
  if(dups.some(x=>!x.venc))nfeDupSemVenc=true;       // não inventa a data: a parcela fica sem data e o Fluxo avisa
  const somaDup=dups.reduce((s,x)=>s+x.valor,0);if(somaDup<=0)return nv;
  const alvo=+nv.valor||0;let acc=0;
  nv.liquidacoes=dups.map((x,i)=>{const v=(i===dups.length-1)?+(alvo-acc).toFixed(2)
      :+(alvo*(x.valor/somaDup)).toFixed(2);
    acc=+(acc+v).toFixed(2);return {data:x.venc,valor:v,pago:false};});
  return nv;}
function nfeCustoItem(it,comImp){return +(((+it.vTotal||0)+(comImp?(+it.vExtra||0):0)).toFixed(2));}
function nfeComImp(){const el=$('#nfe_imp');return el?!!el.checked:false;}
function nfeImpRefresh(){const d=window._nfe;if(!d)return;const on=nfeComImp();
  (d.itens||[]).forEach((it,idx)=>{const el=$('#nfe_cimp_'+idx);if(!el)return;
    const tEl=$('#nfe_tot_'+idx);const base=tEl?nfeBrNum(tEl.value):(it.vTotal||0);
    el.textContent=fmtBRL(base+(on?(it.vExtra||0):0));el.style.opacity=on?'':'.45';});}
function nfeMatch(desc){const n=normHdr(desc);if(!n)return '';let best='';
  Object.values(DB.insumos).filter(i=>i.tipo!=='preparado').forEach(i=>{const ni=normHdr(i.nome);if(ni&&(n.includes(ni)||ni.includes(n)))best=i.id;});
  return best;}
/* ----- Importar NF-e (PDF / DANFE) via pdf.js — best-effort ----- */
const NFE_UNIDS=['UN','UND','UNID','PC','PÇ','PCT','PECA','CX','CXA','KG','G','GR','GRS','L','LT','LTR','ML','MG','DZ','DUZIA','FD','FR','FRD','SC','SACO','PT','POTE','BD','BDJ','BJ','GL','GLS','TB','RL','ROLO','M','MT','M2','M3','CJ','JG','BR','LATA','GAR','GARRAFA','PAR','PARES','GF','VD','TP','FR','FRC','SACH','SACHE','AMP','BB','BOMB','DP','KIT','KT','RS','FA','FRA'];
function nfeBrNum(s){if(s==null)return 0;s=(''+s).trim().replace(/[^\d.,-]/g,'');if(!s)return 0;if(s.indexOf(',')>=0)s=s.replace(/\./g,'').replace(',','.');const n=parseFloat(s);return isFinite(n)?n:0;}
function ensurePdfJs(){return new Promise((res,rej)=>{if(window.pdfjsLib)return res(window.pdfjsLib);const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';s.onload=()=>{try{window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';res(window.pdfjsLib);}catch(e){rej(e);}};s.onerror=()=>rej(new Error('Falha ao carregar o leitor de PDF.'));document.head.appendChild(s);});}
async function pdfRows(arrbuf){const lib=await ensurePdfJs();const pdf=await lib.getDocument({data:arrbuf}).promise;const pages=[];
  for(let p=1;p<=pdf.numPages;p++){const page=await pdf.getPage(p);const tc=await page.getTextContent();
    const items=tc.items.filter(i=>i.str&&i.str.trim()!=='').map(i=>({str:i.str,x:i.transform[4],y:i.transform[5]}));
    items.sort((a,b)=>(b.y-a.y)||(a.x-b.x));
    const rows=[];let cur=null;items.forEach(it=>{if(!cur||Math.abs(cur.y-it.y)>3.2){cur={y:it.y,items:[it]};rows.push(cur);}else cur.items.push(it);});
    rows.forEach(r=>r.items.sort((a,b)=>a.x-b.x));pages.push(rows);}
  return pages;}
function parseDanfePdf(pages){
  let rows=[];pages.forEach(pr=>{rows=rows.concat(pr);});
  const lineText=r=>r.items.map(i=>i.str).join(' ').replace(/\s+/g,' ').trim();
  const allText=rows.map(lineText).join('\n');const U=allText.toUpperCase();
  const cnpj=(allText.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/)||[])[0]||'';
  let nNF='';{let chave='';for(const r of rows){const dg=lineText(r).replace(/\D/g,'');const mm=dg.match(/\d{44}/);if(mm){chave=mm[0];break;}}
    if(chave)nNF=String(parseInt(chave.slice(25,34),10)||'');
    if(!nNF){const m=U.match(/N[ºO°\.]{0,3}\s*([\d\.]{4,})\s*(?:S[ÉE]RIE|SERIE)/)||U.match(/N[ºO°]\.?\s*([\d\.]{5,})/);if(m)nNF=m[1].replace(/\D/g,'');}}
  let data='';{const m=allText.match(/(\d{2})\/(\d{2})\/(\d{4})/);if(m)data=m[3]+'-'+m[2]+'-'+m[1];}
  let total=0;{const idx=U.indexOf('VALOR TOTAL DA NOTA');if(idx>=0){const seg=allText.slice(idx,idx+140).match(/[\d\.]+,\d{2}/g);if(seg&&seg.length)total=nfeBrNum(seg[seg.length-1]);}}
  let start=-1,end=rows.length;
  for(let i=0;i<rows.length;i++){const t=lineText(rows[i]).toUpperCase();
    if(start<0&&((t.includes('DESCRI')&&(t.includes('QUANT')||t.includes('QTD')||t.includes('CFOP')))||t.includes('DADOS DOS PRODUTOS')))start=i+1;
    else if(start>=0&&/C[ÁA]LCULO DO ISSQN|DADOS ADICIONAIS|INFORMA[ÇC][ÕO]ES COMPLEMENTARES|RESERVADO AO FISCO/.test(t)){end=i;break;}}
  if(start<0)start=0;
  let fornecedor='';{
    let cnpjRow=-1;for(let i=0;i<rows.length;i++){if(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/.test(lineText(rows[i]))){cnpjRow=i;break;}}
    const lim=Math.min(16,cnpjRow>=0?cnpjRow+1:(start>0?start:16));
    const bad=/DANFE|RECEBEMOS|RECEBEDOR|RECEBIMENTO|DESTINAT|REMETENTE|RAZ[ÃA]O|NOTA FISCAL|IDENTIFICA|DOCUMENTO AUXILIAR|CHAVE DE ACESSO|S[ÉE]RIE|FOLHA|SA[ÍI]DA|ENTRADA|PROTOCOLO|DESCRI|PRODUTO|C[ÓO]DIGO|QUANT|NCM|CFOP|VALOR|N[ºo°]|WWW\.|HTTP|@|\.COM|\.BR\b|\.NET|CEP|BAIRRO|INSCRI[ÇC]|TELEFONE|\bFONE\b|E-?MAIL|\bRUA\b|AVENIDA|\bAV\b|RODOVIA|\bROD\b|ESTRADA|PRA[ÇC]A|MUNIC[ÍI]PIO/i;
    const cands=rows.slice(0,lim).map(lineText).map(t=>t.trim()).filter(t=>t&&t.length>=4&&/[A-Za-zÀ-ú]{4,}/.test(t)&&!/^\d/.test(t)&&!bad.test(t));
    const razao=/\b(LTDA|EIRELI|EPP|S\/A|S\.?A\.?|ME|MEI|COM[ÉE]RCIO|COMERCIAL|IND[ÚU]STRIA|IND\b|DISTRIBUI|ALIMENTOS|SUPERMERCAD|ATACAD|MERCAD|RESTAURANTE|PADARIA|A[ÇC]OUGUE|HORTIFRUT|BEBIDAS|FRIGOR[ÍI]FICO)\b/i;
    fornecedor=(cands.find(t=>razao.test(t))||cands[0]||'').replace(/\s+(DOCUMENTO|RECEBEMOS|AUX[ÍI]LIAR|DANFE|NOTA FISCAL|IDENTIFICA).*$/i,'').slice(0,80).trim();}
  const itens=[];
  for(let i=start;i<end;i++){
    let toks=[];rows[i].items.forEach(it=>it.str.split(/\s+/).forEach(t=>{if(t.trim())toks.push(t.trim());}));
    if(!toks.length)continue;
    let ncmIdx=-1;for(let k=0;k<toks.length;k++){const d8=toks[k].replace(/\./g,'');if(/^\d{8}$/.test(d8)){ncmIdx=k;break;}}
    if(ncmIdx<0){const jt=toks.join(' ');if(itens.length&&/[A-Za-zÀ-ú]/.test(jt)&&!/\d[.,]\d/.test(jt)&&jt.length>2&&!/^[\d\s]+$/.test(jt))itens[itens.length-1].desc=(itens[itens.length-1].desc+' '+jt).trim();continue;}
    let unIdx=-1;for(let k=ncmIdx+1;k<Math.min(toks.length,ncmIdx+6);k++){const tk=toks[k].toUpperCase().replace(/[^A-ZÀ-Ú0-9]/g,'');if(NFE_UNIDS.includes(tk)){unIdx=k;break;}}
    const numStart=unIdx>=0?unIdx+1:ncmIdx+3;
    const nums=[];for(let k=numStart;k<toks.length;k++){if(/^\d[\d\.]*,\d+$/.test(toks[k])||/^\d+$/.test(toks[k]))nums.push(toks[k]);}
    if(nums.length<3)continue;
    const qtd=nfeBrNum(nums[0]),vUn=nfeBrNum(nums[1]);
    // O total do item numa NF é sempre QTDE × V.UN. Não confiar na posição da 3ª coluna: alguns DANFEs intercalam colunas de Subst. Tributária (zeros) entre o V.UN e o V.TOTAL.
    let vTotal=+(((qtd||0)*(vUn||0))).toFixed(2);
    if(vTotal<=0){const cand=nums.slice(2).map(nfeBrNum).filter(n=>n>0);vTotal=cand.length?cand[0]:0;} // se o unitário vier zerado, usa o 1º valor impresso seguinte
    let descToks=toks.slice(1,ncmIdx);if(!descToks.join('').replace(/[^A-Za-zÀ-ú]/g,''))descToks=toks.slice(0,ncmIdx);
    let desc=descToks.join(' ').replace(/\s+/g,' ').trim();
    const uCom=unIdx>=0?toks[unIdx]:'';
    if(!desc&&!qtd)continue;
    itens.push({desc:desc||'Item',uCom,qtd,vUn,vTotal});
  }
  if(!itens.length)return null;
  if(!total)total=itens.reduce((s,i)=>s+(i.vTotal||0),0);
  // quadro FATURA / DUPLICATAS: pares de vencimento + valor
  const dups=[];{const iF=U.search(/FATURA|DUPLICATA/);
    if(iF>=0){const seg=allText.slice(iF,iF+600);
      const re=/(\d{2}\/\d{2}\/\d{2,4})\s+([\d\.]+,\d{2})/g;let m;
      while((m=re.exec(seg))){const p=m[1].split('/');const a=p[2].length===2?('20'+p[2]):p[2];
        dups.push({n:String(dups.length+1),venc:a+'-'+p[1]+'-'+p[0],valor:nfeBrNum(m[2])});}}}
  return {fornecedor,cnpj,nNF,data,total,itens,dups,_pdf:true};
}
async function importarNFe(input){const f=input&&input.files&&input.files[0];if(input)input.value='';if(!f)return;
  const isPdf=/\.pdf$/i.test(f.name)||f.type==='application/pdf';
  if(isPdf){let d;toast('Lendo o PDF da nota…');
    try{const buf=await f.arrayBuffer();const pages=await pdfRows(buf);d=parseDanfePdf(pages);}catch(e){return toast('Não consegui ler o PDF. Se possível, use o XML (mais preciso).');}
    if(!d||!d.itens.length)return toast('Não reconheci os itens no PDF do DANFE. Tente o XML da nota (mais preciso).');
    window._nfe=nfeCalcExtras(d);nfeConfirmModal(d);return;}
  let text;try{text=await f.text();}catch(e){return toast('Não foi possível ler o arquivo.');}
  const d=parseNFe(text);
  if(!d)return toast('Não reconheci a NF-e. Envie o .xml da nota, ou o PDF do DANFE.');
  {const det=notaTipoDetecta(d);if(det.tipo)return lmAbrirDoXml(d,det);}   // bonificação ou troca não é compra: vai para a janela de lançamento com o tipo marcado
  window._nfe=nfeCalcExtras(d); nfeConfirmModal(d);
}
function nfeEnsureCats(){DB.categorias=DB.categorias||{};if(!DB.categorias['CMV'])DB.categorias['CMV']={tipo:'despesa',subs:[]};if(!DB.categorias['CMV'].subs.includes('Entrada de Produtos'))DB.categorias['CMV'].subs.unshift('Entrada de Produtos');}
function nfeSubRefresh(idx){const g=$('#nfe_grupo_'+idx),s=$('#nfe_sub_'+idx);if(!g||!s)return;const c=DB.categorias[g.value];s.innerHTML=ordPt(c&&c.subs.length?c.subs:['(sem subcategoria)']).map(x=>`<option>${esc(x)}</option>`).join('');}
function nfeMapChanged(idx){const sel=$('#nfe_map_'+idx),dEl=$('#nfe_desc_'+idx);if(!sel||!dEl)return;const v=sel.value;if(v&&v!=='novo'&&v!=='ignorar'&&DB.insumos[v])dEl.value=DB.insumos[v].nome;}
function nfeRowTot(idx){const q=nfeBrNum(($('#nfe_qtd_'+idx)||{}).value),v=nfeBrNum(($('#nfe_vun_'+idx)||{}).value);const s=$('#nfe_tot_'+idx);
  if(s&&s.dataset.manual!=='1'&&q*v>0)s.value=(+(q*v).toFixed(2)); /* recalcula o total, exceto se o usuário digitou o total à mão */
  nfeImpRefresh();}
function nfeTotEdit(idx){const s=$('#nfe_tot_'+idx);if(s)s.dataset.manual='1';nfeImpRefresh();}
function nfeConfirmModal(d){
  nfeEnsureCats();
  const cats=catList('insumo'),insumos=Object.values(DB.insumos).filter(i=>i.tipo!=='preparado');
  const gruposDesp=ordPt(Object.keys(DB.categorias).filter(g=>grupoTipo(g)!=='receita'));
  const gDef=gruposDesp.includes('CMV')?'CMV':(gruposDesp[0]||'CMV');
  const subsDef=ordPt((DB.categorias[gDef]||{subs:[]}).subs);const subDef=subsDef.includes('Entrada de Produtos')?'Entrada de Produtos':(subsDef[0]||'');
  const temImp=Math.abs(d.totalExtras||0)>0.01, ehDesc=(d.totalExtras||0)<0;
  const cards=d.itens.map((it,idx)=>{const m=nfeMatch(it.desc);const preDesc=(m&&DB.insumos[m])?DB.insumos[m].nome:(it.desc||'');return `
    <div style="border:1px solid var(--line);border-radius:12px;padding:11px 12px;margin-bottom:9px">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
        <div class="field" style="margin:0;min-width:0"><label>Descrição</label><input class="input" id="nfe_desc_${idx}" value="${esc(preDesc)}"></div>
        <div class="field" style="margin:0;min-width:0"><label>Produto no app</label><select class="input" id="nfe_map_${idx}" onchange="nfeMapChanged(${idx})">${podeCriarProd()?`<option value="novo" ${!m?'selected':''}>＋ Criar novo produto</option>`:`<option value="" ${!m?'selected':''}>Escolha o produto…</option>`}<option value="ignorar">Ignorar este item</option>${insumos.map(i=>`<option value="${i.id}" ${m===i.id?'selected':''}>${esc(i.nome)}</option>`).join('')}</select></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 90px 100px 104px${temImp?' 112px':''};gap:8px;align-items:end">
        <div class="field" style="margin:0;min-width:0"><label>Categoria (DRE)</label><select class="input" id="nfe_grupo_${idx}" onchange="nfeSubRefresh(${idx})">${gruposDesp.map(g=>`<option ${g===gDef?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
        <div class="field" style="margin:0;min-width:0"><label>Subcategoria</label><select class="input" id="nfe_sub_${idx}">${(subsDef.length?subsDef:['(sem subcategoria)']).map(x=>`<option ${x===subDef?'selected':''}>${esc(x)}</option>`).join('')}</select></div>
        <div class="field" style="margin:0;min-width:0"><label>Qtd ${esc(it.uCom||'')}</label><input class="input" id="nfe_qtd_${idx}" value="${it.qtd||0}" oninput="nfeRowTot(${idx})" style="width:100%;padding:6px 7px"></div>
        <div class="field" style="margin:0;min-width:0"><label>V. unit</label><input class="input" id="nfe_vun_${idx}" value="${it.vUn||0}" oninput="nfeRowTot(${idx})" style="width:100%;padding:6px 7px"></div>
        <div class="field" style="margin:0;min-width:0"><label>Total</label><input class="input" id="nfe_tot_${idx}" value="${it.vTotal||0}" oninput="nfeTotEdit(${idx})" title="Valor total do item como vem impresso na nota (sem os impostos por fora)" style="width:100%;padding:6px 7px;text-align:right;font-weight:600"></div>
        ${temImp?`<div class="field" style="margin:0;min-width:0"><label title="Total do item somado à parte dele nos impostos e despesas da nota">${ehDesc?'C/ desconto':'C/ imposto'}</label><div class="input" id="nfe_cimp_${idx}" title="${ehDesc?'':'+ '}${fmtBRL(it.vExtra||0)} ${ehDesc?'de desconto da nota':'de ICMS-ST / IPI / frete'}" style="padding:6px 7px;text-align:right;font-weight:700;background:var(--bg);color:var(--navy)">${fmtBRL((it.vTotal||0)+(it.vExtra||0))}</div></div>`:''}
      </div>
    </div>`;}).join('');
  modal(`<div class="modal-head"><h3>Importar NF-e</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px">
      <div class="field" style="flex:2 1 240px;margin:0"><label>Fornecedor</label><input class="input" id="nfe_forn" value="${esc(d.fornecedor||'')}"></div>
      <div class="field" style="flex:1 1 110px;margin:0"><label>NF nº</label><input class="input" id="nfe_nnf" value="${esc(d.nNF||'')}"></div>
      <div class="field" style="flex:1 1 150px;margin:0"><label>Data</label><input class="input" type="date" id="nfe_data" value="${d.data||''}"></div>
    </div>
    ${d._pdf?`<div style="font-size:12px;background:var(--amber-bg,#fff7e6);border:1px solid var(--amber);color:#8a5a00;padding:9px 11px;border-radius:10px;margin-bottom:10px">⚠ Itens lidos do <b>PDF do DANFE</b> (leitura automática). Confira e ajuste os campos de cada item antes de importar — o <b>XML</b> da nota é sempre mais preciso.</div>`:''}
    ${temImp?`<label style="display:flex;gap:9px;align-items:flex-start;background:var(--bg);border:1px solid ${d.extrasSuspeito?'var(--amber)':'var(--line)'};border-radius:10px;padding:10px 12px;margin-bottom:10px;cursor:pointer;font-size:12.5px">
      <input type="checkbox" id="nfe_imp" checked style="width:16px;height:16px;margin-top:1px;flex:0 0 auto" onchange="nfeImpRefresh()">
      <span style="min-width:0"><b>${ehDesc?'Aplicar o desconto da nota ao custo dos produtos — '+fmtBRL(Math.abs(d.totalExtras)):'Somar impostos e despesas ao custo dos produtos — '+fmtBRL(d.totalExtras)}</b><br>
        <span style="color:var(--muted)">${ehDesc?'A nota fechou abaixo da soma dos itens (desconto), então o custo de cada produto cai proporcionalmente.':'ICMS-ST, IPI, frete e outras despesas cobrados <b>por fora</b> do preço. O ICMS normal não entra: ele já está dentro do preço do item.'}</span><br>
        <span style="color:var(--soft)">Produtos ${fmtBRL(d.somaProdutos)} ${ehDesc?'−':'+'} ${fmtBRL(Math.abs(d.totalExtras))} = <b>${fmtBRL(d.total)}</b>, o total da nota.</span>
        ${d.extrasSuspeito?`<br><span style="color:var(--amber);font-weight:600">⚠ Esse valor está alto demais para imposto — provavelmente algum item da nota não foi lido. Confira os itens antes de importar.</span>`:''}
      </span></label>`:''}
    <div style="font-size:12px;color:var(--muted);margin-bottom:10px">Cada item é editável: descrição, produto vinculado (atualiza o preço), <b>categoria e subcategoria do DRE</b>, quantidade e valor. Vincule ao mesmo produto para somar os gastos sem duplicar.</div>
    <div style="max-height:360px;overflow:auto">${cards}</div>
    <div style="margin-top:6px;border-top:1px solid var(--line);padding-top:12px">
      <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer"><input type="checkbox" id="nfe_lanc" checked style="width:16px;height:16px"> Lançar a compra como despesa no DRE</label>
      <div style="display:flex;gap:18px;margin:9px 0 0 24px;font-size:12.5px;flex-wrap:wrap">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="nfe_modo" value="item" checked> Uma linha por produto <span style="color:var(--soft)">(cada um na sua categoria)</span></label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="nfe_modo" value="total"> Uma linha total <span style="color:var(--soft)">(${fmtBRL(d.total)} em CMV · Entrada de Produtos)</span></label>
      </div>
    </div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="nfeAplicar()">Importar</button></div>`,true);
}
function nfeAplicar(){
  const d=window._nfe;if(!d)return closeModal();nfeEnsureCats();
  if($('#nfe_forn'))d.fornecedor=($('#nfe_forn').value||'').trim();
  if($('#nfe_nnf'))d.nNF=($('#nfe_nnf').value||'').trim();
  if($('#nfe_data'))d.data=$('#nfe_data').value||d.data;
  d.itens.forEach((it,idx)=>{const dEl=$('#nfe_desc_'+idx);if(dEl)it.desc=(dEl.value||'').trim()||it.desc;
    const qEl=$('#nfe_qtd_'+idx),vEl=$('#nfe_vun_'+idx),tEl=$('#nfe_tot_'+idx);
    if(qEl)it.qtd=nfeBrNum(qEl.value);if(vEl)it.vUn=nfeBrNum(vEl.value);
    const calc=+((it.qtd||0)*(it.vUn||0)).toFixed(2), totInf=tEl?nfeBrNum(tEl.value):0;
    it.vTotal = totInf>0 ? totInf : (calc>0?calc:(it.vTotal||0)); // não zera: cai p/ o total da própria nota (vProd)
    if((!it.vUn||it.vUn<=0)&&it.vTotal>0&&it.qtd>0)it.vUn=+(it.vTotal/it.qtd).toFixed(4); // deriva o unitário p/ o preço do produto quando a nota não traz
    const gEl=$('#nfe_grupo_'+idx),sEl=$('#nfe_sub_'+idx);it._grupo=gEl?gEl.value:'CMV';it._sub=sEl?sEl.value:'Entrada de Produtos';});
  // custo real do item = valor da nota + a parte dele nos impostos/despesas cobrados por fora
  const comImp=nfeComImp();
  d.itens.forEach(it=>{it._custo=nfeCustoItem(it,comImp);
    it._vUnCusto=(it.qtd>0)?+(it._custo/it.qtd).toFixed(4):it._custo;});
  if(!podeCriarProd()){const falta=d.itens.filter((it,idx)=>{const s=$('#nfe_map_'+idx),t=s?s.value:'';return t!=='ignorar'&&!grupoSemEstoque(it._grupo)&&!DB.insumos[t];}).length;
    if(falta)return toast(falta+(falta===1?' item sem produto':' itens sem produto')+'. Seu acesso não permite cadastrar produto novo: escolha um produto da lista, ignore o item ou peça ao administrador para criar.',7000);}
  // #361 no importador: a embalagem lembrada multiplicou a quantidade e o custo despencou? pergunta antes de dar a entrada
  if(!d._embOk&&$('#nfe_lanc')&&$('#nfe_lanc').checked&&((document.querySelector('input[name=nfe_modo]:checked')||{}).value||'item')==='item'){
    const sus=[];d.itens.forEach((it,idx)=>{const sel=$('#nfe_map_'+idx);const t=sel?sel.value:'novo';const ins=DB.insumos[t];
      if(!ins||grupoSemEstoque(it._grupo))return;const qi=lmQtdNaUnidade({qtd:it.qtd,uni:normUni(it.uCom)},ins);
      const cf=custoEmbSuspeito(ins,+it.qtd,qi,it._custo||0);if(cf)sus.push({ins,qi,cf});});
    if(sus.length){const u=i=>uSym(i.uni);
      const lista=sus.slice(0,8).map(x=>`<li><span>${esc(x.ins.nome)}: ${fmtN(x.qi,0)} ${esc(u(x.ins))} a ${fmtBRLp(x.cf.cEmb)}/${esc(u(x.ins))}</span><b>costuma ${fmtBRLp(x.cf.ref)}</b></li>`).join('');
      return uxConfirma({aviso:true,semFundo:true,titulo:'A embalagem parece errada',
        texto:`A embalagem lembrada no produto multiplicou a quantidade da nota, e o custo ficou muito abaixo do normal. Se a nota é de unidades avulsas, volte e ajuste a quantidade ou o padrão de compra do produto.<ul class="ux-conf-lista">${lista}</ul>`,
        sim:'Importar assim mesmo',nao:'Voltar e conferir'},()=>{d._embOk=true;nfeAplicar();});}
  }
  // essa nota já entrou antes? avisa antes de duplicar o gasto
  if($('#nfe_lanc')&&$('#nfe_lanc').checked&&nfJaLancada(d.nNF,d.fornecedor)
     &&!confirm('A NF '+d.nNF+' já foi lançada para '+(d.fornecedor||'esse fornecedor')+'.\n\nImportar de novo vai duplicar o gasto. Deseja continuar?'))return;
  DB.fin=DB.fin||{};DB.fin.fornecedores=DB.fin.fornecedores||[];
  if(d.fornecedor&&!DB.fin.fornecedores.some(f=>(f.nome||'').toLowerCase()===d.fornecedor.toLowerCase()))DB.fin.fornecedores.push({id:uid(),nome:d.fornecedor,contato:d.cnpj||''});
  let cri=0,upd=0;const linkIds=[];
  d.itens.forEach((it,idx)=>{const sel=$('#nfe_map_'+idx);const target=sel?sel.value:'novo';
    if(target==='ignorar'||grupoSemEstoque(it._grupo)){linkIds[idx]=null;return;}
    if(target&&target!=='novo'&&DB.insumos[target]){const ins=DB.insumos[target];if(it._vUnCusto>0)ins.preco=it._vUnCusto;if(d.fornecedor){ins.fornecedor=d.fornecedor;delete ins.fornecedorCompra;}upd++;linkIds[idx]=ins.id;}
    else{const nid=uid();DB.insumos[nid]={id:nid,nome:it.desc||'Item NF',cat:(it._sub||it._grupo||'Mercearia'),grupo:it._grupo||'CMV',sub:it._sub||'',tipo:'pronto',uni:normUni(it.uCom),qtd:1,preco:it._vUnCusto||0,fornecedor:d.fornecedor||''};cri++;linkIds[idx]=nid;}
  });
  nfeDupSemVenc=false;
  if($('#nfe_lanc')&&$('#nfe_lanc').checked){DB.lancamentos=DB.lancamentos||[];
    const modo=(document.querySelector('input[name=nfe_modo]:checked')||{}).value||'item';
    if(modo==='item'){
      const somaItens=d.itens.reduce((s,it,i)=>s+((linkIds[i]&&it._custo>0)?it._custo:0),0);
      d.itens.forEach((it,idx)=>{const insId=linkIds[idx];if(!insId)return;const v=it._custo||0;if(v<=0)return;
        const nv={id:uid(),lancEm:new Date().toISOString(),data:d.data||hojeISO(),grupo:it._grupo||'CMV',sub:it._sub||'',descricao:it.desc||'Produto',fornecedor:d.fornecedor||'',valor:v,forma:'',fromNFe:true,insumoId:insId,nfe:d.nNF||''};
        nfeAplicaDups(nv,d,v/(somaItens||1));   // parcelas da nota rateadas por item
        DB.lancamentos.push(nv);
        {const insX=DB.insumos[insId];const qX=lmQtdNaUnidade({qtd:it.qtd,uni:normUni(it.uCom)},insX);if(qX>0)estEntradaDeLanc(nv,insX,qX,v);}});
    } else {const vTot=comImp?(d.total||0):(d.somaProdutos||d.total||0); if(vTot>0){
      const nv={id:uid(),data:d.data||hojeISO(),grupo:'CMV',sub:'Entrada de Produtos',descricao:(d.fornecedor||'Compra')+(d.nNF?' · NF '+d.nNF:''),fornecedor:d.fornecedor||'',valor:vTot,forma:'',fromNFe:true,nfe:d.nNF||''};
      nfeAplicaDups(nv,d,1);DB.lancamentos.push(nv);}
    }
  }
  const impMsg=(comImp&&(d.totalExtras||0)>0.01)?` · ${fmtBRL(d.totalExtras)} de impostos somados ao custo`:'';
  window._nfe=null;save();closeModal();(current==='insumos'?viewInsumos():viewFinanceiro());toast(`NF importada · ${cri} novo(s), ${upd} atualizado(s)${impMsg}`+(nfeDupSemVenc?' · atenção: uma parcela da nota veio sem vencimento. Informe a data em Lançamentos.':''),nfeDupSemVenc?7000:undefined);
}

