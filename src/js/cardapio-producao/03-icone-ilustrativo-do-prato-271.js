const PRATO_FOTO_CATS=[
 {k:'hamburguer',nome:'Hambúrguer',ic:'hamburger',kw:['hamburguer','hamburger','burguer','burger','smash','cheeseburger','x','x tudo','x bacon']},
 {k:'pizza',nome:'Pizza',ic:'pizza',kw:['pizza','calabresa','margherita','marguerita','mussarela','muçarela','portuguesa','napolitana','quatro queijos','broto']},
 {k:'massa',nome:'Massa',ic:'soup',kw:['massa','macarrao','espaguete','spaghetti','lasanha','nhoque','penne','fettuccine','talharim','ravioli','capeleti','carbonara','bolonhesa','yakisoba']},
 {k:'salada',nome:'Salada',ic:'salad',kw:['salada','caesar','cesar','mix de folhas','folhas','bowl']},
 {k:'peixe',nome:'Peixe, frutos do mar e japonesa',ic:'fish',kw:['peixe','salmao','tilapia','bacalhau','camarao','frutos do mar','moqueca','atum','pescada','merluza','tainha','polvo','lula','siri','caranguejo','sushi','sashimi','temaki','niguiri','uramaki','hot roll','japonesa','poke']},
 {k:'frango',nome:'Frango',ic:'drumstick',kw:['frango','galeto','galinha','coxa','sobrecoxa','asa','asinha','nuggets']},
 {k:'carne',nome:'Carnes',ic:'beef',kw:['carne','bife','picanha','churrasco','costela','file','contrafile','alcatra','maminha','fraldinha','cupim','bisteca','steak','espetinho','parrilla','linguica','costelinha','porco','suino']},
 {k:'sanduiche',nome:'Sanduíche',ic:'sandwich',kw:['sanduiche','sande','lanche','hot dog','cachorro quente','misto quente','wrap','baguete','bauru','panino','torrada']},
 {k:'salgado',nome:'Salgados e padaria',ic:'croissant',kw:['salgado','pastel','coxinha','empada','esfiha','kibe','risole','pao de queijo','enroladinho','quibe','bolinho','croissant']},
 {k:'porcao',nome:'Porções',ic:'utensils',kw:['porcao','porcoes','batata frita','fritas','isca','iscas','petisco','aneis de cebola','mandioca frita','polenta frita','tabua','tabua de frios']},
 {k:'executivo',nome:'Prato executivo',ic:'utensils',kw:['executivo','pf','prato feito','marmita','marmitex','prato do dia','feijoada','parmegiana','strogonoff','almoco']},
 {k:'sobremesa',nome:'Sobremesa',ic:'cake-slice',kw:['sobremesa','pudim','brownie','mousse','torta','bolo','petit gateau','brigadeiro','doce','cheesecake','paleta']},
 {k:'sorvete',nome:'Sorvete e açaí',ic:'ice-cream-cone',kw:['sorvete','acai','sundae','casquinha','picole','gelato']},
 {k:'cafe-manha',nome:'Café da manhã',ic:'egg',kw:['cafe da manha','omelete','ovo','ovos','crepe','panqueca','tapioca','pao na chapa','brunch']},
 {k:'cafe',nome:'Café',ic:'coffee',kw:['cafe','expresso','cappuccino','capuccino','cafezinho','latte','mocaccino']},
 {k:'cerveja',nome:'Cerveja e chope',ic:'beer',kw:['cerveja','chopp','chope','long neck','pilsen','ipa']},
 {k:'vinho',nome:'Vinho e drinks',ic:'wine',kw:['vinho','espumante','champagne','caipirinha','caipiroska','drink','drinks','gin','whisky','vodka','taca']},
 {k:'bebida',nome:'Bebida',ic:'cup-soda',kw:['bebida','suco','refrigerante','refri','agua','cha','guarana','coca','batida','energetico','milkshake','shake','smoothie','limonada']}
];
let _pfcN=null;
function pratoFotoCasa(txt){const ws=lmNorm(txt).split(' ').filter(Boolean);if(!ws.length)return null;
  if(!_pfcN)_pfcN=PRATO_FOTO_CATS.map(c=>c.kw.map(k=>lmNorm(k).split(' ')));
  let best=null,bi=1e9;
  PRATO_FOTO_CATS.forEach((c,ci)=>_pfcN[ci].forEach(kw=>{for(let i=0;i<ws.length;i++){let ok=true;
    for(let j=0;j<kw.length;j++){const w=ws[i+j],t=kw[j];if(w===undefined||!(w===t||(t.length>=5&&j===kw.length-1&&w.startsWith(t)))){ok=false;break;}}
    if(ok){if(i<bi){bi=i;best=c;}break;}}}));
  return best;}
function pratoFotoCat(nome,cat){return pratoFotoCasa(nome)||pratoFotoCasa(cat);}
function pratoIcoSVG(c){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PRATO_ICO[c.ic]||''}</svg>`;}
/* nome (opcional, só nas fichas de prato): liga o reserva ícone → logo → iniciais; sem nome (preparado) fica como era */
function fcFotoHTML(foto,cat,selos,acao,nome){const u=fcFotoOk(foto);
  const c=(u||nome==null)?null:pratoFotoCat(nome,cat);
  const cls=u?'':c?' fc-ico':' fc-ph';
  const dentro=u?`<img src="${esc(u)}" alt="" loading="lazy">`
    :c?`<span class="fc-ico-sv" data-pfc="${esc(c.k)}" title="${esc(c.nome)}">${pratoIcoSVG(c)}</span>`
    :nome==null?`<span class="fc-ph-ic">${icoFicha}</span><span class="fc-ph-cat">${esc(cat||'Sem categoria')}</span>`
    :`<span class="fc-ph-av">${orgAvatarHTML(nome,orgLogo({dados:DB}),52)}</span><span class="fc-ph-cat">${esc(cat||'Sem categoria')}</span>`;
  return `<div class="fc-foto${cls}" style="--h:${fcHue(cat)}"${acao?` onclick="${acao}" title="${/^edit/.test(acao)?'Editar':'Ver o prato'}"`:''}>${dentro}${selos?`<span class="fc-selos">${selos}</span>`:''}</div>`;}
function fcNumHTML(cels){return `<div class="fc-num">${cels.map(c=>c.pill!=null?`<span class="fc-cel" title="${esc(c.t||'')}"><small>${c.l||'CMV'}</small><b class="fc-pill ${c.cls||''}">${c.pill}</b></span>`:`<span class="fc-cel" title="${esc(c.t||'')}"><small>${c.l}</small><b${c.c?` style="color:${c.c}"`:''}>${c.v}</b></span>`).join('')}</div>`;}
function fcActsHTML(editar,itens){return `<div class="fc-acts no-print"><button class="btn btn-ghost btn-sm fc-edit" onclick="${editar}">Editar</button>`
  +`<div class="dd fc-dd"><button class="btn btn-ghost btn-sm fc-mais" aria-label="Mais ações" title="Mais ações" onclick="event.stopPropagation();ddToggle(this)">⋯</button><div class="dd-menu" onclick="ddFechar()">${itens.map(x=>`<button class="btn btn-ghost${x.perigo?' fc-del':''}" data-acao="${x.k}" onclick="${x.on}"${x.t?` title="${esc(x.t)}"`:''}>${x.ic||''} ${x.l}</button>`).join('')}</div></div></div>`;}
function fichaImprimirCard(id){if(!DB.fichas[id])return;draftFichaId=id;imprimirFicha();}
function fichaNovaCard(filtro){const [on,l]=filtro==='Preparado'?['novoPreparado()','Novo preparado']:filtro==='Modular'?['editModular()','Nova ficha modular']:['editFicha()','Nova ficha'];
  return `<button type="button" class="fcard fc2 fc-nova no-print" onclick="${on}"><span class="fc-nova-ic">${icoPlus}</span><span>${l}</span></button>`;}
/* CMV · Venda · MC no balcão: os mesmos números no cartão e na página do prato (#58) */
function fichaNumCels(f){const m=metricasFicha(f);const preco=m.balcao.preco, cmv=m.balcao.cmv, mc=m.balcao.mc;const cmvCls=cmvClasse(cmv);
  return [preco>0?{pill:fmtPct(cmv),cls:cmvCls==='excelente'?'tag-green':cmvCls==='atencao'?'tag-amber':'tag-red',t:'CMV no balcão'}:{pill:'sem preço',cls:'tag-amber',t:'Sem preço de venda no balcão'},
    {l:'Venda',v:preco>0?fmtBRL(preco):'—',t:'Preço de venda no balcão'},
    {l:'MC',v:preco>0?fmtBRL(mc):'—',c:preco>0?(mc<0?'var(--red)':'var(--green)'):'',t:'Margem de contribuição no balcão'}];}
function fichaSelos(f){return fRev(f)?`<span class="fcard-badge tag-navy" title="${f.revDose?'Dose de produto de revenda: baixa só os ml da dose':'Produto de revenda: ficha espelho mantida pelo cadastro do produto'}">${f.revDose?'Dose':'Revenda'}</span>`+(!f.revDose&&revendaSemConteudo(DB.insumos[f.insumoId])?`<span class="fcard-badge tag-red" title="Falta dizer quanto tem cada unidade no cadastro do produto (Como você compra)">sem conteúdo</span>`:''):'';}
function fichaCard(f,fixosPct){
  const selos=fichaSelos(f);
  const sub=`${esc(f.cat||'—')}${estMultiArm()?(f.armVenda&&estArm(f.armVenda)?' · sai de '+esc(estArmNome(f.armVenda)):(estCfg().vendasNuncaPrincipal?' · <span style="color:var(--red);font-weight:600">sem estoque de saída</span>':'')):''}${recPendTxt(f)?' · <span style="color:var(--red);font-weight:600">'+recPendTxt(f)+'</span>':''}`;
  const num=fcNumHTML(fichaNumCels(f));
  return `<div class="fcard fc2" data-nome="${esc(f.nome)}" data-id="${esc(f.id)}">
    ${fcFotoHTML(f.foto,f.cat,selos,`fichaLer('${f.id}')`,f.nome)}
    <div class="fc-corpo"><div class="fcard-nm fc-ler" role="button" tabindex="0" onclick="fichaLer('${f.id}')" onkeydown="if(event.key==='Enter')fichaLer('${f.id}')" title="${esc(f.nome)}">${esc(f.nome)}</div><div class="fcard-sub">${sub}</div>
    ${num}
    ${fcActsHTML(`editFicha('${f.id}')`,[
      {k:'duplicar',l:'Duplicar',ic:icoCopy,on:`duplicarFicha('${f.id}')`},
      {k:'imprimir',l:'Imprimir',ic:'🖨️',on:`fichaImprimirCard('${f.id}')`,t:'Ficha técnica para deixar na cozinha'},
      {k:'excluir',l:'Excluir',ic:icoTrash,on:`delFicha('${f.id}')`,perigo:true}])}</div>
  </div>`;
}
/* ===== PORÇÃO do preparado (09/11/2026, pedido do cliente piloto): quanto é uma porção (na unidade-base g/ml/un) e como se chama
   (porção, unidade, bolinho). Opcional e só de leitura: estoque, custo e produção continuam na unidade do preparado; a porção é
   uma conversão por cima. Vazio = tudo como antes. Base para a ordem de produção em porções. */
function prepUnG(v,u){const n=parseFloat(v)||0;return n>0?+(n*(u==='kg'?1000:1)).toFixed(3):0;}   // "1 un equivale a X" → gramas
function prepUnPeso(ins,q){const g=+((ins||{}).unG)||0;return ins&&ins.uni==='un'&&g>0?(+q||0)*g:null;}
function prepUnEqTxt(ins){const g=+((ins||{}).unG)||0;return ins&&ins.uni==='un'&&g>0?'1 un = '+(g>=1000?estQ(estR(g/1000,3),'kg'):estQ(estR(g,1),'gr')):'';}   // "1 un = 360 g" sempre à vista onde se conta ou ajusta em un (#185)
function prepUnPesoTxt(ins,q){const w=prepUnPeso(ins,q);return w!=null&&+q?' <span class="gp-mini" style="font-weight:400">('+(Math.abs(w)>=1000?estQ(estR(w/1000,3),'kg'):estQ(estR(w,1),'gr'))+')</span>':'';}   // " (18 kg)" ao lado da quantidade em un
function prepPorcao(p){const b=+((p||{}).porcaoBase)||0;if(!(b>0))return null;const nome=prepPorcaoNomeOk(p.porcaoNome)||'porção';return {base:b,nome};}
function prepPlural(nome,n){if(Math.abs(n-1)<0.0005)return nome;const M=nome===nome.toUpperCase()&&nome!==nome.toLowerCase();if(/ão$/i.test(nome))return nome.replace(/ão$/i,M?'ÕES':'ões');if(/[rsz]$/i.test(nome))return nome+(M?'ES':'es');return nome+(M?'S':'s');}
function prepPorcoesDe(p,qtdUni){const pz=prepPorcao(p);if(!pz)return null;return (+qtdUni||0)*(TO_BASE[p.uni]||1)/pz.base;}
function prepPorcaoTxt(p,qtdUni){const n=prepPorcoesDe(p,qtdUni);if(n==null)return '';const pz=prepPorcao(p);return fmtN(n,1).replace(/,0$/,'')+' '+prepPlural(pz.nome,n);}
function prepCustoPorcao(p){const pz=prepPorcao(p);return pz?custoInsumoBase(p)*pz.base:null;}
function prepNumCels(p){
  const custoTotal=custoInsumoBase(p)*((p.rendimento||1)*(TO_BASE[p.uni]||1)), custoUnit=custoInsumoBase(p);
  const pz=prepPorcao(p);
  return [{l:'Receita',v:fmtBRL(custoTotal),t:'Custo da receita inteira'},
    pz?{l:esc(pz.nome),v:fmtBRL(prepCustoPorcao(p)),c:'var(--navy)',t:'Custo por '+pz.nome+' de '+estQ(pz.base,bSym(p.uni))}:{l:'Por '+bSym(p.uni),v:fmtBRL(custoUnit),t:'Custo por '+bSym(p.uni)},
    {l:'Rende',v:estQ(p.rendimento,uSym(p.uni)),t:pz?'Rende '+prepPorcaoTxt(p,p.rendimento||1):'Rendimento da receita'}];}
function preparadoCard(p){
  const pz=prepPorcao(p);
  const num=fcNumHTML(prepNumCels(p));
  return `<div class="fcard fc2" data-nome="${esc(p.nome)}" data-id="${esc(p.id)}" data-tipo="preparado">
    ${fcFotoHTML(p.foto,p.cat,`<span class="fcard-badge tag-navy">Preparado</span>`,`prepLer('${p.id}')`)}
    <div class="fc-corpo"><div class="fcard-nm fc-ler" role="button" tabindex="0" onclick="prepLer('${p.id}')" onkeydown="if(event.key==='Enter')prepLer('${p.id}')" title="${esc(p.nome)}">${esc(p.nome)}</div><div class="fcard-sub">${esc(p.cat||'—')}${recPendTxt(p)?' · <span style="color:var(--red);font-weight:600">'+recPendTxt(p)+'</span>':''}</div>
    ${num}
    ${fcActsHTML(`editPreparado('${p.id}')`,[
      {k:'duplicar',l:'Duplicar',ic:icoCopy,on:`duplicarPreparado('${p.id}')`}]
      .concat(pz?[{k:'tamanho',l:'Outro tamanho',ic:icoCopy,on:`prepNovoTamanho('${p.id}')`,t:'Mesmo preparado com outra porção, como item separado no estoque'}]:[])
      .concat([{k:'imprimir',l:'Imprimir',ic:'🖨️',on:`imprimirPreparado('${p.id}')`,t:'Ficha do preparado para deixar na cozinha'}])
      .concat(podeExcluirProd()?[{k:'excluir',l:'Excluir',ic:icoTrash,on:`delInsumo('${p.id}')`,perigo:true}]:[]))}</div>
  </div>`;
}
function duplicarFicha(id){const f=DB.fichas[id];if(!f)return;const c=JSON.parse(JSON.stringify(f));c.id=uid();c.nome=f.nome+' (cópia)';c.criada=hoje();delete c.revenda;delete c.revDose;delete c.nomeAuto;delete c.insumoId;DB.fichas[c.id]=c;save();viewFichas();toast('Ficha duplicada');}
function filtrarCards(input,sel){const q=lmNorm(input.value);document.querySelectorAll(sel+' > [data-nome]').forEach(el=>{el.style.display=lmNorm(el.dataset.nome).includes(q)?'':'none';});}
function novoPreparado(){editPreparado();}
function prepTab(t){$('#ptab_c').classList.toggle('on',t==='c');$('#ptab_o').classList.toggle('on',t==='o');$('#ptab_custos').style.display=t==='c'?'block':'none';$('#ptab_op').style.display=t==='o'?'block':'none';const lc=$('#fx_left_custos'),lo=$('#fx_left_op');if(lc)lc.style.display=t==='c'?'flex':'none';if(lo)lo.style.display=t==='o'?'block':'none';}
function updPrepPreview(){const el=$('#i_preview');if(!el)return;const uni=($('#i_uni')||{}).value||'g';const ub=$('#pp_unpeso_box');if(ub)ub.style.display=uni==='un'?'':'none';let total=0;draftComps.forEach(c=>{const ins=DB.insumos[c[0]];if(ins)total+=custoInsumoBase(ins)*(c[1]||0);});const rend=parseFloat(($('#i_rend')||{}).value)||1;const pb=parseFloat(($('#pp_porcao')||{}).value)||0;const pu=$('#pp_porcao_u');if(pu)pu.textContent=bSym(uni);
  let por='';if(pb>0){const nome=prepPorcaoNomeOk(($('#pp_porcao_nome')||{}).value)||'porção';const n=rend*(TO_BASE[uni]||1)/pb;const custoPor=total/(rend*(TO_BASE[uni]||1)||1)*pb;por=` · <b>${fmtN(n,1).replace(/,0$/,'')} ${esc(prepPlural(nome,n))}</b> de ${estQ(pb,bSym(uni))}: <b style="color:var(--navy)">${fmtBRL(custoPor)}</b> cada`;}
  el.innerHTML=`Custo da receita: <b>${fmtBRL(total)}</b> · Custo por ${uSym(uni)}: <b style="color:var(--navy)">${fmtBRLp(total/(rend||1))}</b>${por}`;
  const rs=[{k:'receita',l:'Custo da receita',v:fmtBRL(total)},{k:'uni',l:'Custo por '+uSym(uni),v:fmtBRLp(total/(rend||1))}];
  if(pb>0){const nome=((($('#pp_porcao_nome')||{}).value||'')+'').trim()||'porção';rs.push({k:'porcao',l:'Custo por '+nome,v:fmtBRL(total/(rend*(TO_BASE[uni]||1)||1)*pb)});}
  fxResumo(rs);}
// resumo fixo da edição de ficha e preparado (#60): só troca o texto dos cartões, nunca os campos
function fxResumo(itens){const el=$('#f_resumo');if(!el)return;
  el.innerHTML=itens.map(x=>`<div class="fx-rs" data-k="${esc(x.k)}" title="${esc(x.t||x.l)}"><div class="l">${esc(x.l)}</div><div class="v"${x.c?` style="color:${x.c}"`:''}>${esc(x.v)}</div></div>`).join('');}
function editPreparado(id){
  if(id&&!DB.insumos[id])return toast('Este preparado não existe mais: foi excluído em outro aparelho.');
  const p=id?DB.insumos[id]:{nome:'',cat:'',tipo:'preparado',uni:'g',rendimento:'',comps:[],fornecedor:'',tempoPreparo:'',utensilios:'',modoPreparo:[],foto:''};
  editingInsId=id||null; draftComps=JSON.parse(JSON.stringify(p.comps||[])); fichaEditIdx=-1;
  draftModo=JSON.parse(JSON.stringify(p.modoPreparo||[])); draftFoto=p.foto||'';draftRendForn=JSON.parse(JSON.stringify(Array.isArray(p.rendForn)?p.rendForn:[]));
  modal(`<div class="ficha-split">
    <div class="fx-left"><div class="fx-left-body">
      <div id="fx_left_custos" style="display:flex;flex-direction:column;flex:1"></div>
      <div id="fx_left_op" style="display:none;flex:1">
        <div class="fx-sublabel" style="margin-bottom:10px">Foto do preparado pronto</div>
        <div class="foto-drop" id="f_foto_area" onclick="document.getElementById('f_foto_in').click()"></div>
        <input type="file" id="f_foto_in" accept="image/*" style="display:none" onchange="fichaFoto(this)">
      </div>
    </div></div>
    <div class="fx-right">
      <div class="fx-head"><h3>${id?'Editar Preparado':'Novo Preparado'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
      <div class="chan-tabs" style="margin:6px 26px 4px">
        <button type="button" id="ptab_c" class="on" onclick="prepTab('c')">Ingredientes &amp; Rendimento</button>
        <button type="button" id="ptab_o" onclick="prepTab('o')">Operacional</button>
      </div>
      <div class="fx-right-body">
        <div id="ptab_custos">
          <div class="field"><label>Nome</label><input class="input" id="pp_nome" value="${(p.nome||'').replace(/"/g,'&quot;')}" placeholder="Ex.: Molho da casa"></div>
          <div class="fx-g2">
            <div class="field"><label>Categoria</label><select class="input" id="pp_cat">${catOptions('insumo',p.cat)}</select></div>
            <div class="field"><label>Fornecedor <span class="hint">opcional</span></label><select class="input" id="pp_forn">${fornOptions(p.fornecedor)}</select></div>
          </div>
          ${prepSetorPode()?fichaSetorCampoHTML(p,'prep'):''}
          <div class="field" style="max-width:260px"><label>Rendimento da receita</label><div style="display:flex;gap:6px"><input class="input" id="i_rend" type="number" step="0.001" value="${p.rendimento||''}" placeholder="Ex.: 1000" style="flex:1;min-width:0" oninput="updPrepPreview()"><select class="input" id="i_uni" style="flex:0 0 84px" onchange="updPrepPreview();insConvCheck()">${UNIDADES.map(u=>`<option value="${u}" ${u===p.uni?'selected':''}>${uSym(u)}</option>`).join('')}</select></div></div>
          <div id="i_conv_box"></div>
          <div class="field" id="pp_unpeso_box" style="max-width:460px;${p.uni==='un'?'':'display:none'}"><label>1 un equivale a <span class="hint">peso de cada unidade, para custo e CMV</span></label><div style="display:flex;gap:6px;align-items:center"><input class="input" id="pp_unpeso" type="number" step="0.001" min="0" value="${p.unG?(p.unG>=1000&&p.unG%100===0?p.unG/1000:p.unG):''}" placeholder="Ex.: 360" style="flex:0 0 110px;min-width:0" oninput="updPrepPreview()"><select class="input" id="pp_unpeso_u" style="flex:0 0 76px"><option value="g" ${p.unG>=1000&&p.unG%100===0?'':'selected'}>gr</option><option value="kg" ${p.unG>=1000&&p.unG%100===0?'selected':''}>kg</option></select></div><div style="font-size:11.5px;color:var(--soft);margin-top:4px">Ex.: maminha em porções de <b>360 gr</b>: o estoque é contado em unidades e o Flow mostra o peso ao lado.</div></div>
          <div class="field" style="max-width:460px"><label>Porção <span class="hint">opcional · quanto é uma porção, para produzir e planejar em porções</span></label><div style="display:flex;gap:6px;align-items:center"><input class="input" id="pp_porcao" type="number" step="0.001" min="0" value="${p.porcaoBase||''}" placeholder="Ex.: 180" style="flex:0 0 110px;min-width:0" oninput="updPrepPreview()"><span id="pp_porcao_u" style="font-size:12.5px;color:var(--muted);flex:0 0 auto">${bSym(p.uni||'g')}</span><input class="input" id="pp_porcao_nome" value="${esc(p.porcaoNome||'')}" placeholder="chamada de: porção, unidade, bolinho…" style="flex:1;min-width:0" oninput="updPrepPreview()"></div><div style="font-size:11.5px;color:var(--soft);margin-top:4px">Ex.: frango desfiado em porções de <b>180 g</b>; bolinho de bacalhau em <b>unidades</b> de 60 g. O estoque continua em ${uSym(p.uni||'g')}; a porção é só a conversão que a cozinha usa.</div></div>
          <div id="i_preview" style="font-size:13px;color:var(--muted);margin-top:8px"></div>
          <div style="border:1px solid var(--line);border-radius:11px;padding:10px 12px;margin-top:10px;background:var(--bg)">
            <div style="font-size:13px;font-weight:600">Controle de rendimento <span class="hint">opcional</span></div>
            <div style="font-size:11.5px;color:var(--muted);margin:2px 0 8px">Produção que render menos que o mínimo (menos a tolerância) só conclui com aprovação de um responsável e motivo.</div>
            <div class="fx-g2"><div class="field" style="margin:0"><label>Rendimento mínimo aceito <span class="hint"><span id="pp_rendmin_u">${uSym(p.uni||'g')}</span> por receita</span></label><input class="input" id="pp_rendmin" type="number" step="0.001" min="0" value="${p.rendMin||''}" placeholder="Ex.: 6000"></div>
              <div class="field" style="margin:0"><label>Tolerância <span class="hint">%</span></label><input class="input" id="pp_toler" type="number" step="0.1" min="0" max="100" value="${p.toler!=null&&p.toler!==''?p.toler:''}" placeholder="Ex.: 5"></div></div>
            <div style="font-size:12.5px;font-weight:600;margin:10px 0 4px">Rendimento por fornecedor <span class="hint">meça 3 vezes e use o menor</span></div>
            <div id="pp_rendforn"></div>
          </div>
          <div style="border:1px solid var(--line);border-radius:11px;padding:10px 12px;margin-top:10px;background:var(--bg)"><label style="display:flex;gap:9px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="pp_estocavel" ${p.estocavel?'checked':''} style="width:17px;height:17px;margin-top:2px;flex:0 0 auto"><div><div style="font-size:13px;font-weight:600">Subproduto com estoque (porcionado)</div><div style="font-size:11.5px;color:var(--muted)">Ex.: bife 180 g feito de contrafilé, bolinho de costela, frango desfiado. Entra no estoque quando você registra a <b>Produção</b> (que baixa os brutos) e a venda baixa o subproduto, não o bruto. Desmarcado, é um preparado comum: a venda desce direto aos ingredientes.</div></div></label></div>
          <div style="font-size:12px;color:var(--soft);margin-top:8px">O preparado é usado como ingrediente nas fichas técnicas e no Mapa do Buffet. O custo por unidade vem dos ingredientes ÷ rendimento (subproduto: custo médio das produções, quando houver).</div>
        </div>
        <div id="ptab_op" style="display:none">
          <div class="field"><label>Descrição <span class="hint">anotação interna da cozinha</span></label><textarea class="input" id="pp_desc" rows="3" maxlength="600" placeholder="Ex.: base da feijoada de sábado">${esc(p.descricao||'')}</textarea></div>
          <div class="fx-g2">
            <div class="field"><label>Tempo de preparo <span class="hint">min</span></label><input class="input" id="pp_tempo" type="number" value="${p.tempoPreparo||''}" placeholder="Ex.: 30"></div>
            <div class="field"><label>Utensílios</label><input class="input" id="pp_utens" value="${(p.utensilios||'').replace(/"/g,'&quot;')}" placeholder="Ex.: Panela, fouet"></div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin:8px 0 10px">
            <span class="fx-sublabel">Modo de preparo (passo a passo)</span>
            <a onclick="addModo()" style="color:var(--gold);font-weight:700;font-size:13px;cursor:pointer">+ Adicionar passo</a>
          </div>
          <div id="modoList"></div>
        </div>
      </div>
      <div class="fx-fim"><div class="fx-resumo" id="f_resumo"></div>
      <div class="fx-foot">
        <button class="btn btn-ghost" onclick="closeModal()" style="color:var(--gold);border:0;background:transparent;padding-left:0">Cancelar</button>
        <div style="flex:1"></div>
        <button class="btn btn-ghost" onclick="imprimirPreparado('${id||''}')" aria-label="Imprimir" title="Imprimir">🖨️<span class="fx-bt"> Imprimir</span></button>
        ${id&&podeExcluirProd()?`<button class="btn btn-ghost" style="color:var(--red);border-color:var(--red)" onclick="delInsumo('${id}')">Excluir</button>`:''}
        <button class="btn btn-gold" onclick="savePreparado('${id||''}')">${id?'Atualizar Preparado':'Criar Preparado'}</button>
      </div>
      </div>
    </div>
  </div>`,true);
  const mc=document.querySelector('#modalRoot .modal');if(mc)mc.classList.add('fichamodal');
  renderInsumosPanel();renderModoList();renderFichaFoto();updPrepPreview();renderRendForn();
}
let draftRendForn=[];
function renderRendForn(){const el=$('#pp_rendforn');if(!el)return;const forns=(DB.fin&&Array.isArray(DB.fin.fornecedores)?DB.fin.fornecedores.map(f=>typeof f==='string'?f:(f&&f.nome)||''):[]).filter(Boolean);const u=uSym(($('#i_uni')||{}).value||'g');
  el.innerHTML=draftRendForn.map((r,i)=>`<div style="display:grid;grid-template-columns:minmax(0,1fr) 120px 28px;gap:6px;align-items:center;margin-bottom:6px"><input class="input" list="pp_forn_dl" value="${esc(r.forn||'')}" placeholder="Fornecedor" style="padding:7px 10px;font-size:13px" oninput="draftRendForn[${i}].forn=this.value"><input class="input" type="number" step="0.001" min="0" value="${r.rend||''}" placeholder="rende ${u}" style="padding:7px 8px;font-size:13px;text-align:right" oninput="draftRendForn[${i}].rend=parseFloat(this.value)||0"><button class="icon-btn" style="width:28px;height:28px" onclick="draftRendForn.splice(${i},1);renderRendForn()">${icoX}</button></div>`).join('')
    +`<datalist id="pp_forn_dl">${forns.map(f=>`<option value="${esc(f)}"></option>`).join('')}</datalist><a class="gp-link" style="font-size:12px" onclick="draftRendForn.push({forn:'',rend:0});renderRendForn()">+ fornecedor</a>`;}
function savePreparado(id){
  const nome=($('#pp_nome').value||'').trim();if(!nome)return toast('Informe o nome do preparado');
  const comps=draftComps.filter(c=>c[0]&&c[1]>0).map(c=>c[2]?[c[0],c[1],c[2]]:[c[0],c[1]]);if(!comps.length)return toast('Adicione ao menos um ingrediente');
  const conv=insConvLer(id);if(conv===false)return;
  const uni=$('#i_uni').value, cat=$('#pp_cat').value.trim()||'Preparado', forn=$('#pp_forn')?$('#pp_forn').value:'';
  const obj={id:id||uid(),nome,cat,tipo:'preparado',uni,rendimento:parseFloat($('#i_rend').value)||1,comps,fornecedor:forn,estocavel:!!($('#pp_estocavel')&&$('#pp_estocavel').checked),porcaoBase:parseFloat(($('#pp_porcao')||{}).value)||0,porcaoNome:prepPorcaoNomeOk(($('#pp_porcao_nome')||{}).value),unG:uni==='un'?prepUnG(($('#pp_unpeso')||{}).value,($('#pp_unpeso_u')||{}).value):0,
    tempoPreparo:$('#pp_tempo').value||'',utensilios:($('#pp_utens').value||'').trim(),modoPreparo:draftModo.filter(s=>(s||'').trim()),foto:draftFoto||'',descricao:(($('#pp_desc')||{}).value||'').trim(),
    rendMin:parseFloat(($('#pp_rendmin')||{}).value)||0,toler:(($('#pp_toler')||{}).value!==''&&$('#pp_toler'))?(parseFloat($('#pp_toler').value)||0):'',rendForn:(draftRendForn||[]).filter(r=>(r.forn||'').trim()&&r.rend>0).map(r=>({forn:r.forn.trim(),rend:+r.rend}))};
  if(document.querySelector('input.f_setor'))obj.setores=fichaSetorLer([]);   // sem o campo na tela, o Object.assign abaixo guarda o que havia
  const antes=DB.insumos[obj.id];if(antes&&antes.estocavel&&!obj.estocavel&&Math.abs(+antes.estoqueAtual||0)>0.0005&&!confirm('Este subproduto tem '+fmtN(+antes.estoqueAtual||0,3).replace(/,?0+$/,'')+' '+uSym(antes.uni)+' em estoque. Ao desmarcar, esse saldo deixa de ser controlado. Continuar?'))return;
  DB.insumos[obj.id]=Object.assign({},antes||{},obj);   // preserva estoque, custo médio, mínimo e saldo por armazém
  if(conv)insConvAplicar(obj.id,conv);insApagadosLimpar();
  save();closeModal();viewFichas();toast(id?'Preparado atualizado':'Preparado criado');
}
function duplicarPreparado(id){const p=DB.insumos[id];if(!p)return;const c=prepCopiaLimpa(p);c.nome=p.nome+' (cópia)';DB.insumos[c.id]=c;save();viewFichas();toast('Preparado duplicado (sem o estoque do original)');}   // antes copiava o saldo e o custo médio do original

/* ===================== FICHA MODULAR (produto com variações) ===================== */
const icoLink=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>`;
let draftMod=null;
function opcaoCusto(o){return (o.fichaId!=null&&o.fichaId!=='')?custoLink(o.fichaId):(o.custo||0);}
function custoLink(id){if(DB.fichas[id])return custoProduto(DB.fichas[id]);const ins=DB.insumos[id];if(ins)return custoInsumoBase(ins)*((ins.rendimento||1)*(TO_BASE[ins.uni]||1));return 0;}
function custoModular(m,modo){let t=0;(m.modulos||[]).forEach(mod=>{const ops=(mod.opcoes||[]);if(!ops.length)return;const vals=ops.map(opcaoCusto);
  if(modo==='padrao'){const def=ops.find(o=>o.padrao)||ops[0];t+=opcaoCusto(def);}
  else if(modo==='min'){t+=mod.obrigatorio?Math.min(...vals):0;}
  else{t+=Math.max(...vals);}});return t;}
function linkOpts(sel){const items=[...Object.values(DB.fichas).map(f=>({id:f.id,nome:f.nome})),...Object.values(DB.insumos).filter(i=>i.tipo==='preparado').map(p=>({id:p.id,nome:p.nome+' (prep.)'}))];return `<option value="">— selecione —</option>`+items.map(it=>`<option value="${it.id}" ${it.id===sel?'selected':''}>${esc(it.nome)}</option>`).join('');}
function modOptRow(mi,oi){const o=draftMod.modulos[mi].opcoes[oi];const linked=o.fichaId!=null&&o.fichaId!=='';
  return `<div class="mod-opt">
    <input type="radio" name="modpad${mi}" ${o.padrao?'checked':''} onclick="modSetPadrao(${mi},${oi})" title="Combinação padrão">
    <input class="input" value="${esc(o.nome||'')}" placeholder="Ex.: Pequena" oninput="draftMod.modulos[${mi}].opcoes[${oi}].nome=this.value">
    ${linked?`<select class="input" onchange="draftMod.modulos[${mi}].opcoes[${oi}].fichaId=this.value;modUpdCusto()">${linkOpts(o.fichaId)}</select>`
      :`<div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="numeric" value="${fmtMoneyInput(o.custo||0)}" oninput="draftMod.modulos[${mi}].opcoes[${oi}].custo=moneyMask(this);modUpdCusto()"></div>`}
    <button type="button" class="lk ${linked?'on':''}" title="${linked?'Desvincular':'Vincular a uma ficha/preparado'}" onclick="modToggleLink(${mi},${oi})">${icoLink}</button>
    <button type="button" class="mini-del" onclick="modDelOpcao(${mi},${oi})">${icoX}</button>
  </div>`;}
function modularModalHTML(){const m=draftMod;
  return `<div class="modal-head"><div style="display:flex;align-items:center;gap:10px;min-width:0"><span class="fcard-badge" style="background:var(--amber-bg);color:var(--gold);font-size:10px;letter-spacing:.5px">MODULAR</span><h3 style="margin:0">${m._id?'Editar ficha modular':'Nova ficha modular'}</h3></div><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13px;color:var(--muted);margin:-4px 0 16px">Para pizzas, combos e produtos com variações (tamanho, sabor, borda…).</div>
    <div class="grid-2">
      <div class="field"><label>Nome do produto</label><input class="input" value="${esc(m.nome||'')}" placeholder="Ex.: Pizza, Combo Burger…" oninput="draftMod.nome=this.value"></div>
      <div class="field"><label>Categoria</label><select class="input" onchange="draftMod.cat=this.value">${catOptions('prato',m.cat)}</select></div>
    </div>
    <div class="field"><label>Preço de venda base <span class="hint">combinação padrão</span></label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="numeric" value="${fmtMoneyInput(m.precoBase||0)}" oninput="draftMod.precoBase=moneyMask(this);modUpdCusto()"></div></div>
    <div class="mod-cost">
      <div><div class="l">Custo mín</div><div class="v" id="mc_min" style="color:var(--green)">${fmtBRL(custoModular(m,'min'))}</div></div>
      <div><div class="l">Padrão</div><div class="v" id="mc_pad" style="color:var(--gold)">${fmtBRL(custoModular(m,'padrao'))}</div></div>
      <div><div class="l">Custo máx</div><div class="v" id="mc_max" style="color:var(--red)">${fmtBRL(custoModular(m,'max'))}</div></div>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px"><b style="font-size:14px">Módulos do produto</b><button class="btn btn-ghost btn-sm" onclick="modAddModulo()">${icoPlus} Adicionar módulo</button></div>
    ${(m.modulos||[]).map((mod,mi)=>`<div class="mod-box">
      <div class="mod-box-h">
        <input class="input" value="${esc(mod.nome||'')}" placeholder="Ex.: Tamanho, Sabor, Borda…" oninput="draftMod.modulos[${mi}].nome=this.value">
        <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;white-space:nowrap;cursor:pointer"><input type="checkbox" ${mod.obrigatorio?'checked':''} onclick="draftMod.modulos[${mi}].obrigatorio=this.checked;modUpdCusto()"> Obrigatório</label>
        <button type="button" class="mini-del" onclick="modDelModulo(${mi})">${icoX}</button>
      </div>
      <div class="mod-opt-h"><span>Pad</span><span>Opção</span><span>Custo</span><span></span><span></span></div>
      ${(mod.opcoes||[]).map((o,oi)=>modOptRow(mi,oi)).join('')}
      <button type="button" class="mod-add" onclick="modAddOpcao(${mi})">+ opção</button>
    </div>`).join('')}
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="saveModular()">${m._id?'Salvar ficha modular':'Criar ficha modular'}</button></div>`;
}
function editModular(id){
  if(id&&DB.modulares[id]){draftMod=JSON.parse(JSON.stringify(DB.modulares[id]));draftMod._id=id;}
  else draftMod={_id:null,nome:'',cat:'',precoBase:0,modulos:[{nome:'',obrigatorio:true,opcoes:[{nome:'',custo:0,padrao:true,fichaId:''}]}]};
  modRerender();
}
function modRerender(){modal(modularModalHTML(),true);}
function modUpdCusto(){const set=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=fmtBRL(v);};set('mc_min',custoModular(draftMod,'min'));set('mc_pad',custoModular(draftMod,'padrao'));set('mc_max',custoModular(draftMod,'max'));}
function modAddModulo(){draftMod.modulos.push({nome:'',obrigatorio:false,opcoes:[{nome:'',custo:0,padrao:true,fichaId:''}]});modRerender();}
function modDelModulo(i){draftMod.modulos.splice(i,1);modRerender();}
function modAddOpcao(mi){const ops=draftMod.modulos[mi].opcoes;ops.push({nome:'',custo:0,padrao:ops.length===0,fichaId:''});modRerender();}
function modDelOpcao(mi,oi){const ops=draftMod.modulos[mi].opcoes;ops.splice(oi,1);if(ops.length&&!ops.some(o=>o.padrao))ops[0].padrao=true;modRerender();}
function modSetPadrao(mi,oi){draftMod.modulos[mi].opcoes.forEach((o,i)=>o.padrao=(i===oi));modUpdCusto();}
function modToggleLink(mi,oi){const o=draftMod.modulos[mi].opcoes[oi];
  if(o.fichaId){o.fichaId='';}
  else{const first=Object.values(DB.fichas)[0]||Object.values(DB.insumos).find(i=>i.tipo==='preparado');if(!first)return toast('Cadastre uma ficha ou preparado para vincular');o.fichaId=first.id;}
  modRerender();}
function saveModular(){const m=draftMod;if(!(m.nome||'').trim())return toast('Informe o nome do produto');
  m.modulos=(m.modulos||[]).filter(mod=>(mod.nome||'').trim()&&(mod.opcoes||[]).some(o=>(o.nome||'').trim()));
  const id=m._id||uid();const obj={id,nome:m.nome.trim(),cat:m.cat||'Prato Principal',precoBase:m.precoBase||0,modulos:m.modulos,criada:(m._id&&DB.modulares[m._id]&&DB.modulares[m._id].criada)||hoje()};
  DB.modulares[id]=obj;save();closeModal();viewFichas();toast(m._id?'Ficha modular atualizada':'Ficha modular criada');}
function modularFichaCard(m){
  const pad=custoModular(m,'padrao'),mn=custoModular(m,'min'),mx=custoModular(m,'max');
  const nOpc=(m.modulos||[]).reduce((s,mod)=>s+(mod.opcoes||[]).length,0);
  const num=fcNumHTML([{l:'Preço base',v:fmtBRL(m.precoBase||0)},{l:'Custo padrão',v:fmtBRL(pad),c:'var(--gold)',t:'Custo de '+fmtBRL(mn)+' a '+fmtBRL(mx)+' conforme as opções'},
    {l:'Opções',v:`${(m.modulos||[]).length} · ${nOpc}`,t:(m.modulos||[]).length+' módulos · '+nOpc+' opções'}]);
  return `<div class="fcard fc2" data-nome="${esc(m.nome)}" data-id="${esc(m.id)}" data-tipo="modular">
    ${fcFotoHTML('',m.cat,`<span class="fcard-badge" style="background:var(--amber-bg);color:var(--gold)">Modular</span>`,`editModular('${m.id}')`)}
    <div class="fc-corpo"><div class="fcard-nm" title="${esc(m.nome)}">${esc(m.nome)}</div><div class="fcard-sub">${esc(m.cat||'—')}</div>
    ${num}
    ${fcActsHTML(`editModular('${m.id}')`,[{k:'duplicar',l:'Duplicar',ic:icoCopy,on:`duplicarModular('${m.id}')`},
      {k:'excluir',l:'Excluir',ic:icoTrash,on:`delModular('${m.id}')`,perigo:true}])}</div>
  </div>`;
}
function duplicarModular(id){const m=DB.modulares[id];if(!m)return;const c=JSON.parse(JSON.stringify(m));c.id=uid();c.nome=m.nome+' (cópia)';c.criada=hoje();DB.modulares[c.id]=c;save();viewFichas();toast('Ficha modular duplicada');}
function delModular(id){if(!confirm('Excluir esta ficha modular?'))return;delete DB.modulares[id];save();viewFichas();toast('Ficha modular removida');}
/* ---- SIMULAR PREÇO ---- */
function simularPreco(){
  const T=totaisGerais();const fixosPct=Math.round((T.fixosPct||0)*10)/10;const imp=impostoVarPct();
  modal(`<div class="modal-head"><h3>Simular preço</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="field"><label>Partir de uma ficha <span class="hint">opcional, preenche o custo</span></label>
      <select class="input" onchange="if(this.value){document.getElementById('sim_custo').value=fmtMoneyInput(custoProduto(DB.fichas[this.value]));simRecalc();}">
        <option value="">— custo manual —</option>${Object.values(DB.fichas).sort((a,b)=>a.nome.localeCompare(b.nome)).map(f=>`<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></div>
    <div class="grid-2">
      <div class="field"><label>Custo do produto</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="sim_custo" inputmode="numeric" value="0,00" oninput="moneyMask(this);simRecalc()"></div></div>
      <div class="field"><label>Margem de contribuição desejada <span class="hint">%</span></label><input class="input" id="sim_margem" type="number" step="1" value="60" oninput="simRecalc()"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label>Imposto <span class="hint">%</span></label><input class="input" id="sim_imp" type="number" step="0.1" value="${imp}" oninput="simRecalc()"></div>
      <div class="field"><label>Custo fixo rateado <span class="hint">%</span></label><input class="input" id="sim_fix" type="number" step="0.1" value="${fixosPct}" oninput="simRecalc()"></div>
    </div>
    <div id="sim_out" style="margin-top:6px"></div>
  </div>
  <div class="modal-foot"><button class="btn btn-primary" onclick="closeModal()">Fechar</button></div>`);
  simRecalc();
}
function simRecalc(){
  const custo=moneyVal('sim_custo'),margem=parseFloat($('#sim_margem').value)||0,imp=parseFloat($('#sim_imp').value)||0,fix=parseFloat($('#sim_fix').value)||0;
  const denom=1-(margem/100)-(imp/100);const preco=denom>0?custo/denom:0;
  const cmvPct=preco?custo/preco*100:0;const mcRS=preco-custo-preco*imp/100;const mcPct=preco?mcRS/preco*100:0;
  const lucroPct=mcPct-fix,lucroRS=preco*lucroPct/100;
  const el=$('#sim_out');if(!el)return;
  el.innerHTML=`<div class="wiz-calc" style="margin:0">
    <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Preço de venda sugerido</div>
    <div style="font-size:28px;font-weight:700;color:var(--navy);font-family:var(--font-num);font-variant-numeric:tabular-nums">${preco>0?fmtBRL(preco):'—'}</div>
    <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:10px;font-size:13px">
      <span>CMV <b>${fmtPct(cmvPct)}</b></span>
      <span>MC <b style="color:var(--green)">${fmtPct(mcPct)} · ${fmtBRL(mcRS)}</b></span>
      <span>Lucro líq. <b style="color:${lucroPct>=0?'var(--green)':'var(--red)'}">${fmtPct(lucroPct)} · ${fmtBRL(lucroRS)}</b></span>
    </div></div>`;
}
/* ---- BAIXAR / IMPORTAR FICHAS ---- */
function fichaAOA(){
  const cs=canaisVenda();
  const header=['Prato','Categoria','Rendimento (porções)','Custo embalagem','Preço balcão'].concat(cs.map(c=>'Preço '+c.nome));
  const arr=Object.values(DB.fichas);
  const rows=arr.length?arr.map(f=>[f.nome,f.cat,f.porcoes||1,f.custoEmbalagem||0,f.precoVenda||0].concat(cs.map(c=>((f.precos||{})[c.id])||0)))
    :[['Arroz com Frango','Prato Principal',1,1,18].concat(cs.map(()=>22)),['Kibe','Prato Principal',1,0,8].concat(cs.map(()=>10))];
  return [header,...rows];
}
function baixarModeloFichas(){
  modal(`<div class="modal-head"><h3>Baixar planilha de fichas</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body"><div style="font-size:13.5px;color:var(--muted);margin-bottom:16px">Baixe suas fichas (preços e categorias, sem os ingredientes) para editar e reimportar. Excel (.xlsx) é o recomendado.</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-primary" onclick="exportFichas('xlsx')">⬇ Excel (.xlsx)</button><button class="btn btn-ghost" onclick="exportFichas('csv')">⬇ CSV (.csv)</button></div></div>`);
}
async function exportFichas(fmt){const aoa=fichaAOA();
  if(fmt==='csv'){const csv=aoa.map(r=>r.map(c=>{let s=(typeof c==='number')?String(c).replace('.',','):String(c);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}).join(';')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'}));a.download='fichas.csv';a.click();}
  else{try{const X=await loadXLSX();const ws=X.utils.aoa_to_sheet(aoa);ws['!cols']=[{wch:26},{wch:18},{wch:18},{wch:16},{wch:14},{wch:14}];const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,'Fichas');X.writeFile(wb,'fichas.xlsx');}catch(e){return toast('Não foi possível gerar o Excel. Tente CSV.');}}
  closeModal();toast('Planilha baixada');
}
async function importarFichas(input){const f=input&&input.files&&input.files[0];if(input)input.value='';if(!f)return;
  let rows;try{if(/\.xlsx?$/i.test(f.name)){const X=await loadXLSX();const wb=X.read(new Uint8Array(await f.arrayBuffer()),{type:'array'});rows=X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});}else rows=parseCSV(await f.text());}catch(e){return toast('Não foi possível ler o arquivo. Use o modelo em Baixar.');}
  aplicarImportFichas(rows);
}
function aplicarImportFichas(rows){rows=(rows||[]).filter(r=>r&&r.some(c=>(c||'').toString().trim()!==''));if(!rows.length)return toast('Planilha vazia');
  const head=rows[0].map(c=>(c||'').toString().toLowerCase());const find=(...k)=>head.findIndex(h=>k.some(x=>h.indexOf(x)>=0));
  let iN=find('prato','ficha','nome','produto'),iC=find('categ','grupo'),iR=find('rendim','porç','porc'),iE=find('embal'),iB=find('balc','venda','preç','preco'),iI=find('ifood','delivery');
  let start=1;if(iN<0){iN=0;iC=1;iR=2;iE=3;iB=4;iI=5;start=0;}
  // coluna de cada canal: procura pelo nome dele no cabeçalho; o 1º canal aceita a coluna antiga de iFood
  const csImp=canaisVenda().map((c,ci)=>{const alvo=(c.nome||'').toLowerCase();
    let idx=alvo?head.findIndex((h,k)=>k!==iB&&h.indexOf(alvo)>=0):-1;
    if(idx<0&&ci===0)idx=iI;
    return {c,idx};});
  let n=0;
  for(let r=start;r<rows.length;r++){const row=rows[r]||[];const nome=(row[iN]||'').toString().trim();if(!nome)continue;
    const cat=((iC>=0&&row[iC])?row[iC]:'Prato Principal').toString().trim()||'Prato Principal';
    const nid=uid();DB.fichas[nid]={id:nid,nome,cat,porcoes:parseNumBR(iR>=0?row[iR]:1)||1,custoEmbalagem:parseNumBR(iE>=0?row[iE]:0),precoVenda:parseNumBR(iB>=0?row[iB]:0),precoIfood:parseNumBR(iI>=0?row[iI]:0),precos:csImp.reduce((o,x)=>{const v=x.idx>=0?parseNumBR(row[x.idx]):0;if(v>0)o[x.c.id]=v;return o;},{}),vendasMes:0,tempoPreparo:0,utensilios:'',modoPreparo:[],padraoFinalizacao:'',foto:'',comps:[],criada:hoje()};
    if(cat&&!catList('prato').includes(cat))dbCats().prato.push(cat);
    n++;}
  if(!n)return toast('Nenhuma linha válida encontrada');save();viewFichas();toast(n+' ficha(s) importada(s), adicione os ingredientes');
}
let draftComps=[],draftModo=[];
let draftFoto='', draftFichaId='';
function editFicha(id){
  if(id&&!DB.fichas[id])return toast('Esta ficha não existe mais: foi excluída em outro aparelho.');
  const f=id?DB.fichas[id]:{nome:'',cat:'',porcoes:1,rendGramas:'',tempoPreparo:'',custoEmbalagem:'',precoVenda:'',precoIfood:'',vendasMes:0,utensilios:'',modoPreparo:[],padraoFinalizacao:'',foto:'',comps:[]};
  draftComps=JSON.parse(JSON.stringify(f.comps||[])); draftModo=JSON.parse(JSON.stringify(f.modoPreparo||[]));
  draftFoto=f.foto||''; draftFichaId=id||''; fichaEditIdx=-1;
  modal(`<div class="ficha-split">
    <div class="fx-left">
      <div class="fx-left-body">
        <div id="fx_left_custos" style="display:flex;flex-direction:column;flex:1"></div>
        <div id="fx_left_op" style="display:none;flex:1">
          <div class="fx-sublabel" style="margin-bottom:10px">Foto do prato pronto</div>
          <div class="foto-drop" id="f_foto_area" onclick="document.getElementById('f_foto_in').click()"></div>
          <input type="file" id="f_foto_in" accept="image/*" style="display:none" onchange="fichaFoto(this)">
          <div class="fx-sublabel" style="margin:18px 0 8px">Padrão de finalização e saída</div>
          <textarea class="input" id="f_final" rows="7" placeholder="Descreva como o prato deve ser finalizado e montado para o serviço...">${(f.padraoFinalizacao||'').replace(/</g,'&lt;')}</textarea>
        </div>
      </div>
    </div>
    <div class="fx-right">
      <div class="fx-head"><h3>${id?'Editar Ficha Técnica':'Nova Ficha Técnica'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
      <div class="chan-tabs" style="margin:6px 26px 4px">
        <button type="button" id="ftab_c" class="on" onclick="fichaTab('c')">Custos &amp; Insumos</button>
        <button type="button" id="ftab_o" onclick="fichaTab('o')">Operacional</button>
      </div>
      <div class="fx-right-body">
        <div id="ftab_custos">
          <div class="field"><label>Nome</label><input class="input" id="f_nome" value="${(f.nome||'').replace(/"/g,'&quot;')}" oninput="renderFichaFoto()" placeholder="Ex.: Arroz com Frango"></div>
          <div class="fx-g2">
            <div class="field"><label>Categoria</label><select class="input" id="f_cat" onchange="renderFichaFoto()">${catOptions('prato',f.cat)}</select></div>
            <div class="field"><label>Código no PDV <span class="hint">como o prato aparece no sistema de vendas</span></label><input class="input" id="f_codpdv" value="${(f.codPdv||'').replace(/"/g,'&quot;')}" placeholder="Ex.: 1042 ou ALA MINUTA CARNE"></div>
          </div>
          ${fichaSetorCampoHTML(f,'ficha')}
          ${estMultiArm()?`<div class="field"><label>Estoque de saída <span class="hint">de onde os insumos saem quando o item é vendido</span></label><select class="input" id="f_armvenda"><option value="">${estCfg().vendasNuncaPrincipal?'Sem estoque de saída (fica como pendência na baixa)':'Padrão ('+esc(estArmNome(estCfg().armVendas))+')'}</option>${setoresSemPrincipal().map(a=>`<option value="${a.id}" ${f.armVenda===a.id?'selected':''}>${esc(a.nome)}</option>`).join('')}</select></div>`:''}
          <div class="fx-g2">
            <div class="field"><label>Rendimento</label><div style="display:flex;gap:6px"><input class="input" id="f_rend" type="number" step="0.001" value="${f.rendGramas||''}" placeholder="0" style="flex:1"><select class="input" id="f_renduni" style="flex:0 0 78px">${UNIDADES.map(u=>`<option value="${u}" ${(f.rendUni||'g')===u?'selected':''}>${uSym(u)}</option>`).join('')}</select></div></div>
            <div class="field"><label>Custo embalagem</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="f_emb" inputmode="numeric" value="${fmtMoneyInput(f.custoEmbalagem||0)}" oninput="moneyMask(this);recalcFicha()"></div></div>
          </div>
          <div style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-top:6px">
            <div style="font-size:13px;font-weight:700;margin-bottom:3px">Integração com Engenharia de Menu</div>
            <div style="font-size:11.5px;color:var(--muted);margin-bottom:12px">Preencha para classificar o prato automaticamente na Matriz de Preço.</div>
            <div class="fx-g2">
              <div class="field" style="margin:0"><label>Preço de venda praticado <span class="hint">balcão</span></label>
                <div style="display:flex;gap:7px;align-items:center">
                  <div class="money-wrap" style="flex:1 1 auto;min-width:0"><span class="money-pre">R$</span><input class="input money-inp" id="f_preco" inputmode="numeric" value="${fmtMoneyInput(f.precoVenda||0)}" oninput="moneyMask(this);recalcFicha()"></div>
                  <div title="CMV geral: custo sobre o preço de balcão" style="flex:0 0 auto;text-align:center;min-width:66px;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:5px 7px">
                    <div style="font-size:9px;letter-spacing:.4px;color:var(--soft);font-weight:700">CMV</div>
                    <div class="mc-v" id="f_mc" style="font-size:13.5px;line-height:1.2">—</div></div>
                </div></div>
              <div class="field" style="margin:0"><label>Média de vendas / mês</label><input class="input" id="f_vendas" type="number" value="${f.vendasMes||''}" placeholder="0"></div>
            </div>
            ${canaisVenda().length?`<div class="fx-g2" style="margin-top:12px">${canaisVenda().map(c=>`
              <div class="field" style="margin:0"><label>Preço no ${esc(c.nome)} <span class="hint">taxa ${fmtPct(canalTaxa(c))}</span></label>
                <div style="display:flex;gap:7px;align-items:center">
                  <div class="money-wrap" style="flex:1 1 auto;min-width:0"><span class="money-pre">R$</span><input class="input money-inp" id="f_precoC_${c.id}" inputmode="numeric" value="${fmtMoneyInput((f.precos&&f.precos[c.id])||0)}" oninput="moneyMask(this);recalcFicha()"></div>
                  <div title="CMV no ${esc(c.nome)}: custo sobre o que sobra depois da comissão de ${fmtPct(canalTaxa(c))}" style="flex:0 0 auto;text-align:center;min-width:66px;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:5px 7px">
                    <div style="font-size:9px;letter-spacing:.4px;color:var(--soft);font-weight:700">CMV</div>
                    <div class="mc-v" id="f_cmvC_${c.id}" style="font-size:13.5px;line-height:1.2">—</div></div>
                </div></div>`).join('')}</div>`:''}
          </div>
          <div id="f_calc"></div>
        </div>
        <div id="ftab_op" style="display:none">
          <div class="field"><label>Descrição <span class="hint">anotação interna da cozinha · não vai para o PDV nem para o iFood</span></label><textarea class="input" id="f_desc" rows="3" maxlength="600" placeholder="Ex.: prato da casa, sai com o molho à parte">${esc(f.descricao||'')}</textarea></div>
          <div class="fx-g2">
            <div class="field"><label>Tempo de preparo <span class="hint">min</span></label><input class="input" id="f_tempo" type="number" value="${f.tempoPreparo||''}" placeholder="Ex.: 45 min"></div>
            <div class="field"><label>Utensílios necessários</label><input class="input" id="f_utens" value="${(f.utensilios||'').replace(/"/g,'&quot;')}" placeholder="Ex.: Faca, Tábua, Panela de Pressão"></div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin:8px 0 10px">
            <span class="fx-sublabel">Modo de preparo e montagem (passo a passo)</span>
            <a onclick="addModo()" style="color:var(--gold);font-weight:700;font-size:13px;cursor:pointer">+ Adicionar passo</a>
          </div>
          <div id="modoList"></div>
        </div>
      </div>
      <div class="fx-fim"><div class="fx-resumo" id="f_resumo"></div>
      <div class="fx-foot">
        <button class="btn btn-ghost" onclick="closeModal()" style="color:var(--gold);border:0;background:transparent;padding-left:0">Cancelar</button>
        <div style="flex:1"></div>
        <button class="btn btn-ghost" onclick="imprimirFicha()" aria-label="Imprimir" title="Imprimir">🖨️<span class="fx-bt"> Imprimir</span></button>
        ${id?`<button class="btn btn-ghost" style="color:var(--red);border-color:var(--red)" onclick="delFicha('${id}')">Excluir</button>`:''}
        <button class="btn btn-gold" onclick="saveFicha('${id||''}')">${id?'Atualizar Ficha':'Criar Ficha'}</button>
      </div>
      </div>
    </div>
  </div>`,true);
  const mc=document.querySelector('#modalRoot .modal');if(mc)mc.classList.add('fichamodal');
  renderInsumosPanel();renderModoList();renderFichaFoto();recalcFicha();
}
function fichaTab(t){
  $('#ftab_c').classList.toggle('on',t==='c');$('#ftab_o').classList.toggle('on',t==='o');
  $('#ftab_custos').style.display=t==='c'?'block':'none';$('#ftab_op').style.display=t==='o'?'block':'none';
  $('#fx_left_custos').style.display=t==='c'?'flex':'none';$('#fx_left_op').style.display=t==='o'?'block':'none';
}
function renderFichaFoto(){const a=$('#f_foto_area');if(!a)return;
  const nm=$('#f_nome'),ct=$('#f_cat');   // só o editor de ficha de prato (o de preparado não tem #f_nome): ilustrativa → logo → iniciais, só na tela
  if(!draftFoto&&nm){const c=pratoFotoCat(nm.value,ct&&ct.value);
    a.innerHTML=`<div class="fc-ilus-wrap ${c?'fc-ico':'fc-ph'}" style="--h:${fcHue(ct&&ct.value)}">${c?`<span class="fc-ico-sv" data-pfc="${esc(c.k)}">${pratoIcoSVG(c)}</span>`:`<span class="fc-ph-av">${orgAvatarHTML(nm.value||(DB.conta&&DB.conta.restaurante)||'',orgLogo({dados:DB}),72)}</span>`}</div><div class="fc-ilus-sub">Toque para adicionar foto${c?' (o ícone é só ilustração, não fica salvo na ficha)':''}</div>`;return;}
  a.innerHTML=draftFoto?`<img src="${draftFoto}">`:`<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg><div>Toque para adicionar foto</div>`;
}
function fichaFoto(input){const f=input.files&&input.files[0];if(!f)return;const r=new FileReader();
  r.onload=()=>{const img=new Image();img.onload=()=>{const max=640;let w=img.width,h=img.height;const sc=Math.min(1,max/Math.max(w,h));w=Math.round(w*sc);h=Math.round(h*sc);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);draftFoto=c.toDataURL('image/jpeg',0.82);renderFichaFoto();};img.src=r.result;};
  r.readAsDataURL(f);}
let fichaEditIdx=-1;
function nNum(x){return (+(+x||0).toFixed(3)).toString().replace('.',',');}
function renderInsumosPanel(){const el=$('#fx_left_custos');if(!el)return;
  if(draftFichaId&&fRev(DB.fichas[draftFichaId])){const fx=DB.fichas[draftFichaId];const ins=DB.insumos[fx.insumoId];const qx=(fx.comps&&fx.comps[0]&&+fx.comps[0][1])||1;const ex=ins?insEmb(ins):null;const unx=!ins||(BASE[ins.uni]||'un')==='un';
    const qtx=unx?'1 un':nNum(qx)+' '+bSym(ins.uni);const semx=!fx.revDose&&revendaSemConteudo(ins);
    el.innerHTML=`<div class="fx-sublabel" style="margin-bottom:10px">${fx.revDose?'Dose de produto de revenda':'Produto de revenda'}</div><div style="font-size:13px;line-height:1.5">Esta ficha é ${fx.revDose?'a <b>dose</b>':'o espelho'} do produto <b>${esc(ins?ins.nome:'?')}</b>: sempre <b>${esc(qtx)}</b> por ${fx.revDose?'dose vendida':'venda'}${(!fx.revDose&&!unx&&ex)?' (1 '+esc(ex.nome)+')':''}, custo pelo preço de compra (${fmtBRL(custoFicha(fx))}).${semx?`<div style="color:var(--red);margin-top:8px"><b>Falta dizer quanto tem cada unidade.</b> Por enquanto cada venda baixa só 1 ${esc(bSym(ins.uni))}. Abra o cadastro do produto e preencha "Como você compra" (ex.: garrafa com 750 ml).</div>`:''}<br><br>Ingredientes, nome e unidade não se editam aqui. Para mudar, abra o <a onclick="closeModal();editInsumo('${ins?ins.id:''}')" style="color:var(--navy);font-weight:600;cursor:pointer">cadastro do produto</a>. Aqui você define preço de venda, código no PDV, categoria e estoque de saída.</div>`;const n=$('#f_nome');if(n&&!(fx.revDose&&!fx.nomeAuto)){n.readOnly=true;n.title='Nome vem do cadastro do produto';n.style.opacity='.75';}return;}
  const cards=draftComps.map((row,idx)=>{const ins=DB.insumos[row[0]];if(!ins)return row[0]?compApagadoCard(row,idx):'';
    const baseU=BASE[ins.uni]; const uniTroca=compUniTroca(row,ins); const u=(row[2]&&BASE[row[2]]===baseU)?row[2]:baseU;
    const avisoUni=uniTroca?`Lançado em ${uSym(row[2])}, produto hoje em ${uSym(ins.uni)}: confira a quantidade`:'';
    const dq=(row[1]||0)/(TO_BASE[u]||1);
    const custoReceita=custoInsumoBase(ins)*(row[1]||0);
    if(idx===fichaEditIdx){
      const compat=UNIDADES.filter(k=>BASE[k]===baseU);
      const compra=custoInsumoBase(ins)*(TO_BASE[ins.uni]||1);
      return `<div class="ins-card edit">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;width:100%;gap:10px">
          <div style="min-width:0"><b style="font-size:14px;display:block">${esc(ins.nome)}</b><div style="font-size:11.5px;color:var(--soft);margin-top:2px">Compra: ${fmtBRL(compra)} / ${uSym(ins.uni)}</div></div>
          <div class="ins-concluir" onclick="fichaCompConcluir(${idx})">Concluir</div>
        </div>
        ${avisoUni?`<div style="font-size:12px;color:var(--gold);font-weight:600;margin-top:8px">${avisoUni}. Ao concluir, a quantidade abaixo passa a valer em ${uSym(baseU)}.</div>`:''}
        <div class="fx-g2" style="margin-top:12px">
          <div class="field" style="margin:0"><label>Qtd Utilizada</label><input class="input" type="number" step="0.001" value="${dq}" oninput="fichaCompQty(${idx},this.value)"></div>
          <div class="field" style="margin:0"><label>Unidade</label><select class="input" onchange="fichaCompUnit(${idx},this.value)">${compat.map(k=>`<option value="${k}" ${k===u?'selected':''}>${uSym(k)}</option>`).join('')}</select></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:11px;font-size:12.5px"><span style="color:var(--soft)">Custo na receita:</span><b class="cst" id="f_cst${idx}" style="color:var(--green)">${fmtBRL(custoReceita)}</b></div>
      </div>`;
    }
    return `<div class="ins-card"${avisoUni?' style="border-color:var(--gold)"':''}>
      <div class="pen" onclick="fichaEditIdx=${idx};renderInsumosPanel()" title="Editar">${icoEdit||'✎'}</div>
      <div class="info"><b>${esc(ins.nome)}</b><div class="sub">Qtd: ${nNum(dq)}${uSym(u)} • <span class="cst">${fmtBRL(custoReceita)}</span></div>${avisoUni?`<div style="font-size:11.5px;color:var(--gold);font-weight:600;margin-top:3px">${avisoUni}</div>`:''}</div>
      <div class="ins-rm" onclick="draftComps.splice(${idx},1);fichaEditIdx=-1;renderInsumosPanel();recalcFicha()">Remover</div>
    </div>`;}).join('');
  el.innerHTML=`
    <div class="fx-sublabel" style="margin-bottom:8px">Produtos</div>
    <input class="input" id="f_ins_search" placeholder="Encontrar Insumos" oninput="fichaInsumoSearch()" autocomplete="off">
    <div id="f_ins_results"></div>
    <div class="fx-sublabel" style="margin:14px 0 8px;color:var(--soft)">Insumos Adicionados</div>
    <div id="f_ins_cards">${cards||`<div style="font-size:12.5px;color:var(--soft);padding:4px 0 8px">Nenhum produto adicionado ainda.</div>`}</div>
    <div class="ins-add" onclick="toggleNovoInsumo()">
      <div class="plus">${icoPlus}</div>
      <div><b>Adicionar Produto</b><small>Cadastre um novo produto</small></div>
    </div>
    <div id="f_novo_box"></div>`;
}
function fichaCompQty(idx,val){const ins=DB.insumos[draftComps[idx]&&draftComps[idx][0]];if(!ins)return;
  let u=draftComps[idx][2]||BASE[ins.uni];if(BASE[u]!==BASE[ins.uni]){u=BASE[ins.uni];draftComps[idx].length=2;}   // unidade gravada era de outra medida: vale a do produto
  draftComps[idx][1]=(parseFloat(val)||0)*(TO_BASE[u]||1);
  const c=$('#f_cst'+idx);if(c)c.textContent=fmtBRL(custoInsumoBase(ins)*(draftComps[idx][1]||0));
  recalcFicha();}
function fichaCompUnit(idx,u){if(!draftComps[idx])return;draftComps[idx][2]=u;renderInsumosPanel();recalcFicha();}
function fichaInsumoSearch(){const q=lmNorm($('#f_ins_search').value);const box=$('#f_ins_results');if(!box)return;
  if(!q){box.innerHTML='';return;}
  const usados=new Set(draftComps.map(c=>c[0]));
  const ms=Object.values(DB.insumos).filter(i=>!usados.has(i.id)&&lmNorm(i.nome).includes(q)).sort((a,b)=>a.nome.localeCompare(b.nome)).slice(0,8);
  box.innerHTML=ms.length?`<div class="ins-results">${ms.map(i=>`<div onclick="addCompById('${i.id}')">${esc(i.nome)}${i.tipo==='preparado'?' (preparado)':''} <span style="float:right;color:var(--soft)">${fmtBRL(custoInsumoBase(i))}/${bSym(i.uni)}</span></div>`).join('')}</div>`
    :`<div style="font-size:12px;color:var(--soft);padding:6px 2px">Nenhum produto encontrado. Use “Adicionar Produto” para cadastrar.</div>`;
}
function addCompById(id){const ins=DB.insumos[id];if(!ins)return;const b=BASE[ins.uni];const def=(b==='g'||b==='ml')?100:1;
  draftComps.push([id,def]);const s=$('#f_ins_search');if(s)s.value='';const r=$('#f_ins_results');if(r)r.innerHTML='';renderInsumosPanel();recalcFicha();}
function toggleNovoInsumo(){const box=$('#f_novo_box');if(!box)return;
  if(!podeCriarProd())return prodTravadoAviso();
  if(box.innerHTML){box.innerHTML='';return;}
  box.innerHTML=`<div class="novo-insumo">
    <div class="fx-sublabel" style="margin-bottom:10px;color:var(--ink)">Novo Insumo</div>
    <div class="field" style="margin-bottom:10px"><input class="input" id="ni_nome" placeholder="Nome"></div>
    <div class="field" style="margin-bottom:10px"><select class="input" id="ni_cat">${subOptionsCMV('')}</select></div>
    <div class="field" style="margin-bottom:10px"><label>Quantidade</label><input class="input" id="ni_qtd" type="number" step="0.001" placeholder="0"></div>
    <div class="fx-g2">
      <div class="field" style="margin:0"><label>Unidade</label><select class="input" id="ni_uni">${UNIDADES.map(u=>`<option value="${u}">${u}</option>`).join('')}</select></div>
      <div class="field" style="margin:0"><label>Preço por un.</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="ni_preco" inputmode="numeric" value="" placeholder="0,00" oninput="moneyMask(this)"></div></div>
    </div>
    <div style="display:flex;gap:10px;margin-top:14px">
      <button class="btn btn-ghost btn-sm" style="flex:1;color:var(--gold);border:0;background:transparent" onclick="toggleNovoInsumo()">Cancelar</button>
      <button class="btn btn-gold btn-sm" style="flex:1" onclick="salvarNovoInsumoFicha()">Adicionar</button>
    </div>
  </div>`;
}
function salvarNovoInsumoFicha(){if(!podeCriarProd())return prodTravadoAviso();const nome=($('#ni_nome').value||'').trim();if(!nome)return toast('Informe o nome do insumo');
  const sub=($('#ni_cat').value||'').trim();
  const ins={id:uid(),nome,cat:sub||'Mercearia',grupo:'CMV',sub:sub||'Mercearia',tipo:'pronto',
    uni:$('#ni_uni').value,qtd:parseFloat($('#ni_qtd').value)||1,preco:moneyVal('ni_preco'),noEstoque:true};
  DB.insumos[ins.id]=ins;save();
  const b=BASE[ins.uni];const def=(b==='g'||b==='ml')?100:1;
  draftComps.push([ins.id,def]);renderInsumosPanel();recalcFicha();toast('Insumo cadastrado e adicionado');
}
function renderModoList(){const el=$('#modoList');if(!el)return;
  el.innerHTML=draftModo.length?draftModo.map((s,idx)=>`<div class="comp-row" style="grid-template-columns:30px 1fr 32px">
    <div class="ctype ctype-i">${idx+1}</div>
    <input class="input" value="${(s||'').replace(/"/g,'&quot;')}" placeholder="Descreva o passo ${idx+1}..." oninput="draftModo[${idx}]=this.value">
    <button class="mini-del" onclick="draftModo.splice(${idx},1);renderModoList()">${icoX}</button></div>`).join(''):`<div style="font-size:13px;color:var(--soft);padding:6px 0 10px">Nenhum passo adicionado.</div>`;
}
function addModo(){draftModo.push('');renderModoList();}
function fichaCustoAtual(){let bruto=0;draftComps.forEach(([cid,q])=>{const ins=DB.insumos[cid];if(ins)bruto+=custoInsumoBase(ins)*(q||0);});return bruto+(moneyVal('f_emb')||0);}
function recalcFicha(){
  if($('#ptab_c')){updPrepPreview();return;} // editor de preparado usa o mesmo painel de ingredientes
  const custo=fichaCustoAtual();
  const preco=moneyVal('f_preco')||0;
  const impPct=impostoVarPct();
  const cs=canaisVenda();
  const linhasCanal=cs.map(c=>{const pc=moneyVal('f_precoC_'+c.id)||preco;const tx=canalTaxa(c);
    const mcC=pc-custo-pc*((tx+impPct)/100);
    const liq=pc*(1-tx/100);
    return {c,preco:pc,mc:mcC,cmv:liq>0?custo/liq*100:0,taxa:tx};});
  const prim=linhasCanal[0]||null;
  const precoIf=prim?prim.preco:preco, comIf=prim?prim.taxa:0;
  const mcB=preco-custo-preco*(impPct/100);
  const mcI=prim?prim.mc:mcB;
  const cmv=preco?custo/preco*100:0;
  const cmvIf=prim?prim.cmv:cmv;
  const sug=DB.cmvAlvo?custo/(DB.cmvAlvo/100):0;
  const cc=cmvCorRef;
  const mcEl=$('#f_mc');if(mcEl)mcEl.innerHTML=preco?`<span style="color:${cc(cmv)}">${fmtPct(cmv)}</span>`:'—';
  linhasCanal.forEach(x=>{const el=$('#f_cmvC_'+x.c.id);if(!el)return;
    el.innerHTML=x.preco?`<span style="color:${cc(x.cmv)}">${fmtPct(x.cmv)}</span>`:'—';});
  const mcIfEl=$('#f_mcIf');if(mcIfEl)mcIfEl.innerHTML=precoIf?`<span style="color:${cc(cmvIf)}">${fmtPct(cmvIf)}</span>`:'—';
  fxResumo([{k:'cmv',l:'CMV',t:'CMV no balcão: custo sobre o preço de balcão',v:preco?fmtPct(cmv):'—',c:preco?cc(cmv):''},
    {k:'mcb',l:'MC balcão',t:'Margem de contribuição no balcão',v:fmtBRL(mcB),c:mcB<0?'var(--red)':'var(--green)'}]
    .concat(linhasCanal.map(x=>({k:'mc_'+x.c.id,l:'MC '+x.c.nome,t:'Margem de contribuição no '+x.c.nome+' (após comissão de '+fmtPct(x.taxa)+')',v:fmtBRL(x.mc),c:x.mc<0?'var(--red)':'var(--green)'}))));
  const box=$('#f_calc');if(!box)return;
  box.innerHTML=`<div class="calc-box" style="margin-top:14px">
    <div class="line"><span>Custo insumos + embalagem (CMV R$)</span><b>${fmtBRL(custo)}</b></div>
    <div class="line big"><span>MC no balcão</span><b style="color:${mcB<0?'var(--red)':'var(--green)'}">${fmtBRL(mcB)}</b></div>
    ${linhasCanal.map(x=>`<div class="line big"><span>MC no ${esc(x.c.nome)} <span style="color:var(--soft);font-weight:400;font-size:11.5px">(após comissão ${fmtPct(x.taxa)})</span></span><b style="color:${x.mc<0?'var(--red)':'var(--green)'}">${fmtBRL(x.mc)}</b></div>`).join('')}
  </div>`;
}
function coletarPrecosCanais(id){const base=(id&&DB.fichas[id]&&DB.fichas[id].precos)?Object.assign({},DB.fichas[id].precos):{};
  canaisVenda().forEach(c=>{const el=document.getElementById('f_precoC_'+c.id);if(!el)return;const v=moneyVal('f_precoC_'+c.id)||0;
    if(v>0)base[c.id]=v;else delete base[c.id];});   // canais fora da tela mantêm o preço guardado
  return base;}
function coletarFichaForm(id){const nome=($('#f_nome').value||'').trim();
  return {id:id||uid(),nome,cat:$('#f_cat').value.trim()||'Pratos',
    porcoes:1,rendGramas:parseFloat($('#f_rend').value)||0,rendUni:($('#f_renduni')?$('#f_renduni').value:'g'),custoEmbalagem:moneyVal('f_emb')||0,
    precoVenda:moneyVal('f_preco')||0,precos:coletarPrecosCanais(id),
    vendasMes:parseInt($('#f_vendas').value)||0,tempoPreparo:parseFloat($('#f_tempo')?.value)||0,
    utensilios:$('#f_utens')?.value||'',modoPreparo:draftModo.filter(s=>(s||'').trim()),
    padraoFinalizacao:$('#f_final')?.value||'',descricao:(($('#f_desc')||{}).value||'').trim(),foto:draftFoto||'',codPdv:(($('#f_codpdv')||{}).value||'').trim(),armVenda:(($('#f_armvenda')||{}).value||''),setores:fichaSetorLer((id&&DB.fichas[id]&&DB.fichas[id].setores)||[]),comps:draftComps.filter(c=>c[0]&&c[1]>0),
    criada:(id&&DB.fichas[id]&&DB.fichas[id].criada)||hoje()};}
function saveFicha(id){if(!($('#f_nome').value||'').trim())return toast('Informe o nome');
  const obj=coletarFichaForm(id);const old=id&&DB.fichas[id];if(fRev(old)){const ins=DB.insumos[old.insumoId];obj.insumoId=old.insumoId;if(!old.revDose)obj.revenda=true;
    if(old.revDose){obj.revDose=true;if(old.nomeAuto)obj.nomeAuto=true;if(ins){if(old.nomeAuto||!obj.nome)obj.nome=revendaDoseNome(ins);obj.comps=[[ins.id,+ins.doseMl||+(old.comps&&old.comps[0]&&old.comps[0][1])||1,'ml']];}else obj.comps=old.comps;}
    else if(ins){obj.nome=ins.nome;obj.comps=revendaComps(ins);}else obj.comps=old.comps;obj.porcoes=1;}
  DB.fichas[obj.id]=obj;insApagadosLimpar();save();closeModal();viewFichas();toast(id?'Ficha atualizada':'Ficha criada');}
function delFicha(id){const fr=DB.fichas[id];if(fRev(fr)){const ins=DB.insumos[fr.insumoId];return toast('Esta ficha é '+(fr.revDose?'a dose':'o espelho')+' do produto '+(ins?ins.nome:'')+'. Para tirá-la, desmarque "'+(fr.revDose?'Também vende em dose':'Produto de revenda')+'" no cadastro do produto.',6000);}uxConfirma({titulo:'Excluir a ficha "'+bdHtml((fr||{}).nome||'')+'"?',texto:'Ela sai do cardápio, da engenharia de menu e do buffet. Não dá para desfazer.',sim:'Excluir ficha',perigo:true},()=>{delete DB.fichas[id];save();closeModal();viewFichas();toast('Ficha removida');});}
function imprimirFicha(){
  const f=$('#f_nome')?coletarFichaForm(draftFichaId):(draftFichaId?DB.fichas[draftFichaId]:null);
  if(!f||!f.nome)return toast('Informe o nome da ficha antes de imprimir');
  const custo=$('#f_nome')?fichaCustoAtual():(custoFicha(f)+(f.custoEmbalagem||0));
  const ings=(f.comps||[]).map(c=>{const cid=c[0],q=c[1];const ins=DB.insumos[cid];if(!ins)return compApagadoLinhaPrint(c);
    const fc=ins.fc||ins.fatorCorrecao||1;const u=bSym(ins.uni);
    return `<tr><td>${esc(ins.nome)}</td><td>${nNum(q||0)} ${u}</td><td>${fc.toFixed(2).replace('.',',')}</td><td>${nNum(Math.round((q||0)*fc*1000)/1000)} ${u}</td></tr>`;}).join('');
  const passos=(f.modoPreparo||[]).filter(s=>(s||'').trim());
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<table class="fp-page"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td><div class="fp">${folhaLogoHTML()}
    <div class="fp-title">FICHA TÉCNICA – ${esc((f.nome||'').toUpperCase())}</div>
    <div class="fp-meta"><span><b>Categoria:</b> ${esc(f.cat||'—')}</span><span><b>Preparo:</b> ${f.tempoPreparo?f.tempoPreparo+' min':'—'}</span><span><b>Rendimento:</b> ${f.rendGramas?nNum(f.rendGramas)+' '+uSym(f.rendUni||'g'):'—'}</span><span><b>Utensílios:</b> ${esc(f.utensilios||'—')}</span></div>
    <div class="fp-row">
      <div class="fp-foto">${f.foto?`<img src="${f.foto}">`:'FOTO DO PRATO'}</div>
      <div class="fp-ing">
        <div class="fp-sec" style="border-top:0">Ingredientes e Porcionamento</div>
        <table class="fp-tb"><thead><tr><th>Ingrediente</th><th>Qtd (PL)</th><th>FC</th><th>Qtd (PB)</th></tr></thead>
        <tbody>${ings||'<tr><td colspan="4" style="color:#777">Nenhum produto cadastrado.</td></tr>'}</tbody></table>
      </div>
    </div>
    <div class="fp-sec">Modo de Preparo e Montagem</div>
    <div class="fp-steps">${passos.length?passos.map((s,i)=>`<div><b>${i+1}.</b> ${esc(s)}</div>`).join(''):'<div style="color:#777">Sem etapas cadastradas.</div>'}</div>
    <div class="fp-sec">Padrão de Finalização e Saída</div>
    <div class="fp-final ${f.padraoFinalizacao?'':'empty'}">${f.padraoFinalizacao?esc(f.padraoFinalizacao):'Sem instruções de finalização.'}</div>
  </div></td></tr></tbody></table>`;
  document.body.classList.add('print-ficha');
  const fim=()=>{document.body.classList.remove('print-ficha');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,1500);
}

/* Ficha do preparado/porcionado para a cozinha: mesma folha da ficha técnica. Se o editor estiver aberto, imprime o que está na tela. */
function imprimirPreparado(id){
  const aberto=!!$('#pp_nome');const base=(id&&DB.insumos[id])||null;
  const f=aberto?{nome:($('#pp_nome').value||'').trim(),cat:($('#pp_cat').value||'').trim()||'Preparado',uni:($('#i_uni')||{}).value||(base&&base.uni)||'g',rendimento:parseFloat(($('#i_rend')||{}).value)||(base&&base.rendimento)||0,rendMin:parseFloat(($('#pp_rendmin')||{}).value)||0,toler:parseFloat(($('#pp_toler')||{}).value)||0,rendForn:(draftRendForn||[]).filter(r=>r.forn&&r.rend>0),comps:(draftComps||[]).filter(c=>c[0]&&c[1]>0),tempoPreparo:($('#pp_tempo')||{}).value||'',utensilios:(($('#pp_utens')||{}).value||'').trim(),modoPreparo:(draftModo||[]).filter(x=>(x||'').trim()),foto:draftFoto||'',estocavel:!!($('#pp_estocavel')&&$('#pp_estocavel').checked),porcaoBase:parseFloat(($('#pp_porcao')||{}).value)||0,porcaoNome:prepPorcaoNomeOk(($('#pp_porcao_nome')||{}).value)}
    :base;
  if(!f||!f.nome)return toast('Informe o nome do preparado antes de imprimir');
  const ings=(f.comps||[]).map(c=>{const cid=c[0],q=c[1];const ins=DB.insumos[cid];if(!ins)return compApagadoLinhaPrint(c);const fc=ins.fc||ins.fatorCorrecao||1;const u=bSym(ins.uni);
    return `<tr><td>${esc(ins.nome)}${ins.tipo==='preparado'?' <span style="color:#777;font-size:11px">(preparado)</span>':''}</td><td>${nNum(q||0)} ${u}</td><td>${fc.toFixed(2).replace('.',',')}</td><td>${nNum(Math.round((q||0)*fc*1000)/1000)} ${u}</td></tr>`;}).join('');
  const passos=(f.modoPreparo||[]).filter(x=>(x||'').trim());
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<table class="fp-page"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td><div class="fp">${folhaLogoHTML()}
    <div class="fp-title">${f.estocavel?'SUBPRODUTO':'PREPARADO'} – ${esc((f.nome||'').toUpperCase())}</div>
    <div class="fp-meta"><span><b>Categoria:</b> ${esc(f.cat||'—')}</span><span><b>Preparo:</b> ${f.tempoPreparo?f.tempoPreparo+' min':'—'}</span><span><b>Rendimento esperado:</b> ${f.rendimento?nNum(f.rendimento)+' '+uSym(f.uni||'g'):'—'}${prepPorcao(f)?' = '+prepPorcaoTxt(f,f.rendimento||1)+' de '+estQ(prepPorcao(f).base,bSym(f.uni||'g')):''}</span>${(f.rendMin>0)?`<span><b>Mínimo aceito:</b> ${nNum(f.rendMin)} ${uSym(f.uni||'g')}${(+f.toler>0)?' (tolerância '+f.toler+'%, piso '+nNum(estR(f.rendMin*(1-(+f.toler)/100),3))+' '+uSym(f.uni||'g')+')':''} · abaixo disso, chame o responsável</span>`:''}${(Array.isArray(f.rendForn)&&f.rendForn.length)?`<span><b>Por fornecedor:</b> ${f.rendForn.map(r=>esc(r.forn)+' '+nNum(r.rend)+' '+uSym(f.uni||'g')).join(' · ')}</span>`:''}<span><b>Utensílios:</b> ${esc(f.utensilios||'—')}</span></div>
    <div class="fp-row">
      <div class="fp-foto">${f.foto?`<img src="${f.foto}">`:'FOTO DO PREPARADO'}</div>
      <div class="fp-ing">
        <div class="fp-sec" style="border-top:0">Ingredientes e Porcionamento</div>
        <table class="fp-tb"><thead><tr><th>Ingrediente</th><th>Qtd (PL)</th><th>FC</th><th>Qtd (PB)</th></tr></thead>
        <tbody>${ings||'<tr><td colspan="4" style="color:#777">Nenhum ingrediente cadastrado.</td></tr>'}</tbody></table>
      </div>
    </div>
    <div class="fp-sec">Modo de Preparo</div>
    <div class="fp-steps">${passos.length?passos.map((x,i)=>`<div><b>${i+1}.</b> ${esc(x)}</div>`).join(''):'<div style="color:#777">Sem etapas cadastradas.</div>'}</div>
    <div class="fp-sec">Armazenamento e Validade</div>
    <div class="fp-final empty">Identifique com nome, data de produção e validade. Resfrie e armazene conforme o POP de preparo.</div>
  </div></td></tr></tbody></table>`;
  document.body.classList.add('print-ficha');
  const fim=()=>{document.body.classList.remove('print-ficha');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,1500);
}

