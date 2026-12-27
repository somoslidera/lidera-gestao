/* ===== ORDEM DE PRODUÇÃO (09/11/2026, pedido do cliente piloto) =====
   Planeja a produção da semana em porções (ou na unidade do preparado), calcula receitas e insumos pela ficha, gera a requisição
   ao estoque (fluxo de Requisições que já existe) e, quando a produção volta, registra o produzido pelo modal de produção normal,
   que dá entrada no preparado. DB.ordensProducao=[{id,data,para,status:aberta|requisitada|producao|concluida|cancelada,itens:[{subId,qtdUni,produzido,producoes[]}],reqId,obs,por}]. */
function estOrdens(){if(!Array.isArray(DB.ordensProducao))DB.ordensProducao=[];return DB.ordensProducao;}
const OP_STATUS={aberta:['Planejada','tag-gray'],requisitada:['Insumos requisitados','tag-amber'],producao:['Em produção','tag-navy'],concluida:['Concluída','tag-green'],cancelada:['Cancelada','tag-red']};
function opStatusTag(o){const S=OP_STATUS[o.status]||OP_STATUS.aberta;return `<span class="tag ${S[1]}">${S[0]}</span>`;}
function opArmPadrao(){if(!estMultiArm())return EST_ARM_PRINCIPAL;const arms=estArmazens();const p=arms.find(a=>a.producao&&a.id!==EST_ARM_PRINCIPAL)||arms.find(a=>/produ/i.test(a.nome||''))||arms.find(a=>a.id===estCfg().armVendas&&a.id!==EST_ARM_PRINCIPAL)||arms.find(a=>a.id!==EST_ARM_PRINCIPAL);return p?p.id:EST_ARM_PRINCIPAL;}
function opQtdUni(sub,n){const pz=prepPorcao(sub);return pz?estR((+n||0)*pz.base/(TO_BASE[sub.uni]||1),3):estR(+n||0,3);}
/* #249: o qtdUni do item está na unidade que o preparado tinha quando a ordem foi feita (it.uni; ordem antiga não tem).
   opItQtd lê na unidade de hoje: converte na mesma dimensão (g↔kg, ml↔L); entre dimensões (g→un) não dá e o item fica "revise".
   Sem it.uni, quantidade acima de 20× o mínimo do preparado também fica "revise" (ordem de antes da troca de unidade).
   Item "revise" não entra no "A produzir" nem na requisição; a quantidade digitada de novo grava a unidade de hoje. */
const OP_DIM={g:'m',kg:'m',ml:'v',L:'v',un:'u'};
function opForaEscala(sub,q){const ideal=+sub.estoqueMin||0;return ideal>0&&(+q||0)>ideal*20;}
function opItQtd(it,sub){const q=+it.qtdUni||0,p=+it.produzido||0;if(!sub)return {q,prod:p,ok:true};
  if(it.uni&&it.uni!==sub.uni){if(OP_DIM[it.uni]&&OP_DIM[it.uni]===OP_DIM[sub.uni]){const k=(TO_BASE[it.uni]||1)/(TO_BASE[sub.uni]||1);return {q:estR(q*k,3),prod:estR(p*k,3),ok:true};}return {q,prod:p,ok:false,motivo:'uni'};}
  if(!it.uni&&opForaEscala(sub,q))return {q,prod:p,ok:false,motivo:'escala'};
  return {q,prod:p,ok:true};}
function opItAviso(it,sub){const r=opItQtd(it,sub);if(r.ok)return '';return '<div class="gp-mini" data-op-revise style="color:var(--red);font-weight:600">'+(r.motivo==='uni'?'A unidade deste preparado mudou depois da ordem (era '+esc(uSym(it.uni))+', hoje '+esc(uSym(sub.uni))+').':'Esta quantidade parece estar em outra unidade (mais de 20× o mínimo).')+' Digite a quantidade de novo. Até lá ela fica fora do "A produzir" e da requisição.</div>';}
function opQtdTxt(sub,qtdUni){const pz=prepPorcao(sub);return pz?prepPorcaoTxt(sub,qtdUni)+' <span class="gp-mini">('+estQ(qtdUni,uSym(sub.uni))+')</span>':estQ(qtdUni,uSym(sub.uni));}
function opInsumos(o){const acc={};(o.itens||[]).forEach(it=>{const sub=DB.insumos[it.subId];if(!sub)return;const r=opItQtd(it,sub);if(!r.ok)return;const falta=Math.max(0,r.q-r.prod);if(!(falta>0))return;estReceitaPara(sub,falta).forEach(x=>{acc[x.insumoId]=estR((acc[x.insumoId]||0)+x.q,3);});});
  return Object.entries(acc).map(([insumoId,q])=>({insumoId,q,ins:DB.insumos[insumoId]})).filter(x=>x.ins).sort((a,b)=>a.ins.nome.localeCompare(b.ins.nome));}
let opSel=null,_opT=null;
/* ordem nova é rascunho (opRasc, com _novo) até "Salvar ordem" ou "Gerar requisição" (#126): sem "Cancelar ordem" antes de gravar.
   O rascunho também fica no aparelho (RASC_NOMES.op), como os outros lançamentos. */
let opRasc=null;
function opAchar(id){return (opRasc&&opRasc.id===id)?opRasc:estOrdens().find(x=>x.id===id);}
function opGrava(o){if(o&&!o._novo)save();}
function opNova(){if(!pode('producao'))return toast('Seu acesso não permite planejar produção');opRasc={id:uid(),_novo:true,data:hojeISO(),para:opArmPadrao(),status:'aberta',itens:[],obs:'',por:quemSou(),reqId:''};opEditar(opRasc.id);try{rascOferecerModal('op');}catch(e){}}
function opSalvarNova(id,gerar){const o=opRasc;if(!o||o.id!==id)return;if(!pode('producao'))return toast('Seu acesso não permite planejar produção');
  if(!(o.itens||[]).length)return toast('Adicione pelo menos um preparado à ordem');
  if(gerar){if(!pode('req_criar'))return toast('Seu acesso não permite criar requisição');const para=estArmValido(o.para);if(para===EST_ARM_PRINCIPAL)return toast('Escolha o setor que vai produzir: os insumos saem do principal para ele');if(!estReqDestinoOk(para))return toast('Você só requisita para o seu setor');}
  delete o._novo;o.criadoEm=new Date().toISOString();estOrdens().push(o);opRasc=null;try{rascLimpar('op');}catch(e){}save();
  if(gerar)return opGerarRequisicao(o.id);
  closeModal();if(estoqueTab==='producao')prodAba='ordens';viewEstoque();toast('Ordem de produção salva');}
function opEditar(id){const o=opAchar(id);if(!o)return;opSel=id;const novo=!!o._novo;const subs=estSubprodutos();const multi=estMultiArm();const fechada=o.status==='concluida'||o.status==='cancelada';const valores=podeVerValores();
  const linhas=(o.itens||[]).map((it,i)=>{const sub=DB.insumos[it.subId];if(!sub)return '';const pz=prepPorcao(sub);const lotes=(+it.qtdUni||0)/((+sub.rendimento)||1);const custo=custoInsumoBase(sub)*(+it.qtdUni||0)*(TO_BASE[sub.uni]||1);
    return `<div style="display:grid;grid-template-columns:minmax(0,1fr) 110px ${valores?'100px':'0px'} 32px;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line)"><div style="min-width:0"><div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sub.nome)}</div><div class="gp-mini">${pz?estQ(pz.base,bSym(sub.uni))+' por '+esc(pz.nome)+' · ':''}${fmtN(lotes,2)} receita(s) · ${estQReqBase(it.qtdUni,sub)}${it.produzido?' · <span style="color:var(--green)">produzido '+opQtdTxt(sub,it.produzido)+'</span>':''}</div>${opItAviso(it,sub)||opQtdAviso(sub,it.qtdUni)}</div><div><input class="input" type="number" step="${pz?'1':'0.001'}" min="0" inputmode="decimal" value="${pz?Math.round((prepPorcoesDe(sub,it.qtdUni)||0)*10)/10:it.qtdUni}" ${fechada?'disabled':''} style="text-align:right;padding:6px 8px" title="${pz?esc(prepPlural(pz.nome,2)):uSym(sub.uni)}" oninput="opSetQtd('${o.id}',${i},this.value)"><div class="gp-mini" style="text-align:right">${pz?esc(prepPlural(pz.nome,2)):uSym(sub.uni)}</div></div><div style="text-align:right;font-size:12.5px">${valores?fmtBRL(custo):''}</div>${fechada?'<span></span>':`<button class="mini-del" onclick="opDelItem('${o.id}',${i})">${icoX}</button>`}</div>`;}).join('');
  const ins=opInsumos(o);const de=EST_ARM_PRINCIPAL;let custoIns=0;
  const linsIns=ins.map(x=>{const sal=multi?estSaldoArm(x.ins,de):(+x.ins.estoqueAtual||0);const falta=Math.max(0,x.q-sal);custoIns+=estCustoAtual(x.ins)*x.q;return `<tr><td>${esc(x.ins.nome)}</td><td class="num">${estQ(x.q,uSym(x.ins.uni))}</td><td class="num" style="color:${falta>0?'var(--red)':'var(--muted)'}">${estQ(sal,uSym(x.ins.uni))}${falta>0?'<div class="gp-mini" style="color:var(--red)">falta '+estQ(falta,uSym(x.ins.uni))+'</div>':''}</td>${valores?`<td class="num">${fmtBRL(estCustoAtual(x.ins)*x.q)}</td>`:''}</tr>`;}).join('');
  const req=o.reqId?estRequisicoes().find(r=>r.id===o.reqId):null;
  modal(`<div class="modal-head"><h3>${novo?'Nova ordem de produção':'Ordem de produção '+opStatusTag(o)}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="grid-2"><div class="field"><label>Para quando</label><input type="date" class="input" value="${o.data}" ${fechada?'disabled':''} onchange="opSet('${o.id}','data',this.value)"></div>
      ${multi?`<div class="field"><label>Setor que vai produzir <span class="hint">os insumos vão do principal para ele</span></label>${estArmSelect('op_para',o.para,`${fechada?'disabled':''} onchange="opSet('${o.id}','para',this.value)"`)}</div>`:''}
      ${fechada?'':`<div class="field" style="grid-column:1/-1"><label>Adicionar preparado <span class="hint">digite e escolha na lista</span></label><input class="input" id="op_add" autocomplete="off" placeholder="🔎 Digite o nome do preparado…" oninput="opSugAbrir(this,'${o.id}')" onclick="opSugAbrir(this,'${o.id}')" onkeydown="opAddTecla(event,'${o.id}')" onblur="estSugSaiu(this)"></div>`}</div>
    <div style="font-size:12.5px;font-weight:600;margin:4px 0 2px">O que produzir <span class="hint">em porções quando o preparado tem porção; senão na unidade dele</span></div>
    <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;display:grid;grid-template-columns:minmax(0,1fr) 110px ${valores?'100px':'0px'} 32px;gap:8px;padding:0 0 2px"><span>Preparado</span><span style="text-align:right">Quantidade</span><span style="text-align:right">${valores?'Custo':''}</span><span></span></div>
    ${linhas||'<div class="gp-mini" style="padding:8px 0">Nenhum preparado ainda. Escolha acima.</div>'}
    <div class="field" style="margin:14px 0 0"><label>Observação <span class="hint">opcional</span></label><input class="input" value="${esc(o.obs||'')}" ${fechada?'disabled':''} oninput="opSet('${o.id}','obs',this.value,true)" placeholder="Ex.: produção da semana 46"></div>
    ${ins.length?`<div style="margin-top:14px"><div style="font-size:12.5px;font-weight:600;margin-bottom:4px">Insumos necessários <span class="hint">pela receita, para o que ainda falta produzir · saldo em ${esc(estArmNome(de))}</span></div><div class="scroll-x"><table style="font-size:12.5px"><thead><tr><th>Insumo</th><th class="num">Necessário</th><th class="num">Saldo</th>${valores?'<th class="num">Custo</th>':''}</tr></thead><tbody>${linsIns}</tbody>${valores?`<tfoot><tr style="font-weight:700;border-top:2px solid var(--navy)"><td colspan="3">Custo teórico dos insumos</td><td class="num">${fmtBRL(custoIns)}</td></tr></tfoot>`:''}</table></div></div>`:''}
    ${req?`<div class="gp-mini" style="margin-top:10px">Requisição ligada: <a class="gp-link" onclick="closeModal();estReqAbrir('${req.id}')">${fmtDataBR(req.data)} · ${esc(estArmNome(req.para))}</a> ${estReqStatusTag(req)}</div>`:''}
  </div>
  <div class="modal-foot" style="flex-wrap:wrap;gap:8px">${novo?opFootNovoHTML(o,multi):opFootGravadaHTML(o,ins.length)}</div>`,true);
  if(!fechada&&!(o.itens||[]).length&&!ehMobile()){const a=$('#op_add');if(a)a.focus();}}
/* rodapé da ordem nova (ainda não gravada): sem "Cancelar ordem"; principal = Gerar requisição (com setor de produção e permissão) ou Salvar ordem */
function opFootNovoHTML(o,multi){const tem=(o.itens||[]).length;const req=multi&&pode('req_criar');
  return `<button class="btn btn-ghost" style="margin-right:auto" onclick="closeModal()">Fechar</button>${tem?`<button class="btn btn-ghost" onclick="opImprimir('${o.id}')" title="Folha A4 com o que produzir e os insumos, para levar à produção">🖨️ Imprimir</button>`:''}${req?`<button class="btn btn-ghost" onclick="opSalvarNova('${o.id}')">Salvar ordem</button><button class="btn btn-primary" onclick="opSalvarNova('${o.id}',true)" title="Salva a ordem, cria a requisição ao estoque com os insumos acima e abre para revisar e enviar">📨 Gerar requisição</button>`:`<button class="btn btn-primary" onclick="opSalvarNova('${o.id}')">Salvar ordem</button>`}`;}
/* ação principal da ordem gravada, pelo status (#146). Planejada: Gerar requisição (com setor de produção, permissão e insumos a
   requisitar), senão Registrar produzido. Insumos requisitados / Em produção: Registrar produzido. Concluída / Cancelada: nenhuma.
   O cartão da lista usa a mesma regra. */
function opPrincipal(o,nIns){const st=o.status||'aberta';if(opFechadaSt(st))return null;if(!(o.itens||[]).some(it=>DB.insumos[it.subId]))return null;
  if(nIns==null)nIns=opInsumos(o).length;
  if(st==='aberta'&&estMultiArm()&&pode('req_criar')&&nIns)return {k:'req',rot:'Gerar requisição',ico:'📨 ',on:`opGerarRequisicao('${o.id}')`,t:'Cria a requisição ao estoque com os insumos acima e abre para revisar e enviar'};
  if(pode('producao'))return {k:'prod',rot:'Registrar produzido',ico:'⚙ ',on:`opProduzirMenu('${o.id}')`,t:'Registra o que voltou da produção'};
  return null;}
/* rodapé da ordem gravada: ⋯ (ações raras e Cancelar ordem, perigosa) · Fechar · Imprimir · Duplicar (fechada) · principal */
function opFootGravadaHTML(o,nIns){const fechada=opFechadaSt(o.status||'aberta');const tem=(o.itens||[]).length;const p=opPrincipal(o,nIns);
  const mais=[];
  if(!fechada&&o.status!=='aberta'&&o.reqId&&estMultiArm()&&nIns&&pode('req_criar'))mais.push(`<button class="btn btn-ghost" data-acao="novareq" onclick="opGerarRequisicao('${o.id}')" title="Cria outra requisição ao estoque com os insumos que ainda faltam">📨 Nova requisição</button>`);
  if(!fechada)mais.push(`<button class="btn btn-ghost op-perigo" data-acao="cancelar" onclick="opCancelar('${o.id}')">Cancelar ordem</button>`);
  const dd=mais.length?`<div class="dd op-dd"><button class="btn btn-ghost op-mais" aria-label="Mais ações" title="Mais ações" onclick="ddToggle(this)">⋯</button><div class="dd-menu" onclick="ddFechar()">${mais.join('')}</div></div>`:'';
  return `${dd}<button class="btn btn-ghost"${dd?'':' style="margin-right:auto"'} onclick="closeModal()">Fechar</button>`
    +(tem?`<button class="btn btn-ghost" data-acao="imprimir" onclick="opImprimir('${o.id}')" title="Folha A4 com o que produzir e os insumos, para levar à produção">🖨️ Imprimir</button>`:'')
    +(fechada&&tem&&pode('producao')?`<button class="btn btn-ghost" data-acao="duplicar" onclick="opDuplicar('${o.id}')" title="Abre uma ordem nova com os mesmos preparados e quantidades, para hoje">Duplicar</button>`:'')
    +(p?`<button class="btn btn-primary" data-acao="${p.k}" onclick="${p.on}" title="${esc(p.t)}">${p.ico}${p.rot}</button>`:'');}
/* Duplicar: ordem nova (rascunho, como opNova) com os mesmos preparados, quantidades, setor e observação; nada produzido */
function opDuplicar(id){const b=estOrdens().find(x=>x.id===id);if(!b)return;if(!pode('producao'))return toast('Seu acesso não permite planejar produção');
  opRasc={id:uid(),_novo:true,data:hojeISO(),para:estMultiArm()?estArmValido(b.para||opArmPadrao()):EST_ARM_PRINCIPAL,status:'aberta',itens:(b.itens||[]).filter(it=>DB.insumos[it.subId]).map(it=>{const sub=DB.insumos[it.subId],r=opItQtd({qtdUni:it.qtdUni,uni:it.uni},sub);return r.ok?{subId:it.subId,uni:sub.uni,qtdUni:r.q,produzido:0,producoes:[]}:{subId:it.subId,uni:it.uni,qtdUni:+it.qtdUni||0,produzido:0,producoes:[]};}),obs:b.obs||'',por:quemSou(),reqId:''};
  opEditar(opRasc.id);}
function opSet(id,k,v,semRender){const o=opAchar(id);if(!o)return;o[k]=v;opGrava(o);if(!semRender)opEditar(id);}
function opAddItem(id,subId){const o=opAchar(id);const sub=DB.insumos[subId];if(!o||!sub)return;const pz=prepPorcao(sub);o.itens.push({subId,uni:sub.uni,qtdUni:pz?opQtdUni(sub,10):estR(+sub.rendimento||1,3),produzido:0,producoes:[]});opGrava(o);opEditar(id);}
function opSetQtd(id,i,v){const o=opAchar(id);const it=o&&o.itens[i];if(!it)return;const sub=DB.insumos[it.subId];it.qtdUni=opQtdUni(sub,parseFloat(v)||0);it.uni=sub.uni;opGrava(o);clearTimeout(_opT);_opT=setTimeout(()=>{if(opSel===id&&document.querySelector('.modal-head'))opEditar(id);},900);}
function opDelItem(id,i){const o=opAchar(id);if(!o)return;o.itens.splice(i,1);opGrava(o);opEditar(id);}
function opCancelar(id){const o=estOrdens().find(x=>x.id===id);if(!o||opFechadaSt(o.status||'aberta'))return;
  uxConfirma({titulo:'Cancelar esta ordem de produção?',texto:'As produções já registradas continuam no estoque. A ordem fica como Cancelada e não volta.',sim:'Cancelar ordem',nao:'Voltar',perigo:true},()=>{o.status='cancelada';save();closeModal();viewEstoque();toast('Ordem de produção cancelada');});}
function opGerarRequisicao(id){const o=estOrdens().find(x=>x.id===id);if(!o)return;if(!pode('req_criar'))return toast('Seu acesso não permite criar requisição');if(!estMultiArm())return toast('A requisição exige um segundo armazém (o setor de produção)');
  const para=estArmValido(o.para);if(para===EST_ARM_PRINCIPAL)return toast('Escolha o setor que vai produzir: os insumos saem do principal para ele');if(!estReqDestinoOk(para))return toast('Você só requisita para o seu setor');
  const itens=opInsumos(o).map(x=>{const tem=Math.max(0,estSaldoArm(x.ins,para));const falta=Math.max(0,estR(x.q+(+x.ins.reqMin||0)-tem,3));return {insumoId:x.insumoId,nec:estR(x.q,3),tem:estR(tem,3),qtd:estReqArredonda(falta,x.ins),manual:false};});
  if(!itens.length)return toast('Nada a requisitar: tudo já foi produzido');
  const r={id:uid(),data:o.data||hojeISO(),turno:'dia',de:EST_ARM_PRINCIPAL,para,status:'aberta',pratos:[],itens,obs:'Ordem de produção de '+fmtDataBR(o.data)+(o.obs?' · '+o.obs:''),criadoEm:new Date().toISOString(),transfId:'',por:quemSou(),opId:o.id};
  estRequisicoes().push(r);o.reqId=r.id;if(o.status==='aberta')o.status='requisitada';save();closeModal();estReqSel=r.id;estoqueTab='requisicoes';viewEstoque();toast('Requisição criada com '+itens.length+' insumo(s). Revise as quantidades e envie ao estoque.',5000);}
function opProduzirMenu(id){const o=estOrdens().find(x=>x.id===id);if(!o)return;if(!pode('producao'))return toast('Seu acesso não permite registrar produção');const its=(o.itens||[]).filter(it=>DB.insumos[it.subId]);if(!its.length)return;if(its.length===1)return opProduzir(id,0);
  modal(`<div class="modal-head"><h3>Registrar produzido</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body"><div class="gp-mini" style="margin-bottom:8px">Qual preparado voltou da produção?</div>${(o.itens||[]).map((it,i)=>{const sub=DB.insumos[it.subId];if(!sub)return '';const r=opItQtd(it,sub);const falta=Math.max(0,r.q-r.prod);return `<button class="btn btn-ghost" style="display:flex;justify-content:space-between;width:100%;margin-bottom:6px;text-align:left" onclick="opProduzir('${id}',${i})"><span>${esc(sub.nome)}</span><span class="gp-mini">${!r.ok?'<span style="color:var(--red)">revise a quantidade</span>':falta>0?'falta '+opQtdTxt(sub,falta):'completo'}</span></button>`;}).join('')}</div><div class="modal-foot"><button class="btn btn-ghost" onclick="opEditar('${id}')">Voltar</button></div>`,true);}
function opProduzir(id,i){const o=estOrdens().find(x=>x.id===id);const it=o&&o.itens[i];if(!it)return;const sub=DB.insumos[it.subId];if(!sub)return;const r=opItQtd(it,sub);if(!r.ok)return toast('A quantidade de '+sub.nome+' nesta ordem está numa unidade antiga. Abra a ordem e digite a quantidade de novo antes de registrar.',5000);let falta=Math.max(0,r.q-r.prod);if(!(falta>0))falta=+it.qtdUni||+sub.rendimento||1;const cfg=estCfg();const multi=estMultiArm();
  estProdDraft={subId:sub.id,data:hojeISO(),qtd:estR(falta,3),armDe:(multi&&o.para&&o.para!==EST_ARM_PRINCIPAL)?estArmValido(o.para):EST_ARM_PRINCIPAL,armPara:cfg.armVendas,comps:estReceitaPara(sub,falta).map(x=>({insumoId:x.insumoId,q:x.q})),obs:'Ordem de produção de '+fmtDataBR(o.data),forn:estProdFornPadrao(sub),opId:o.id,opItem:i};
  estProducaoModal(sub.id);}
function opRegistrar(opId,i,p){const o=estOrdens().find(x=>x.id===opId);const it=o&&o.itens[i];if(!it||!p)return;it.produzido=estR((+it.produzido||0)+(+p.qtd||0),3);(it.producoes=it.producoes||[]).push(p.id);p.opId=opId;
  const completa=(o.itens||[]).every(x=>(+x.produzido||0)>=(+x.qtdUni||0)-0.0005);o.status=completa?'concluida':'producao';if(completa)o.concluidaEm=new Date().toISOString();}
/* folha A4 da ordem de produção: o que produzir (com caixa de conferido), insumos por categoria com saldo, assinaturas */
function opImprimir(id){const o=opAchar(id);if(!o)return;const itens=(o.itens||[]).filter(it=>DB.insumos[it.subId]);if(!itens.length)return toast('A ordem não tem preparados para imprimir');
  const rest=(DB.conta&&DB.conta.restaurante)||'Restaurante';const multi=estMultiArm();const valores=podeVerValores();
  const linhasProd=itens.map(it=>{const sub=DB.insumos[it.subId];const pz=prepPorcao(sub);const lotes=(+it.qtdUni||0)/((+sub.rendimento)||1);const falta=Math.max(0,(+it.qtdUni||0)-(+it.produzido||0));
    return `<div class="ci" style="font-size:12.5px"><span class="ci-n"><b>${esc(sub.nome)}</b><br><small>${pz?estQ(pz.base,bSym(sub.uni))+' por '+esc(pz.nome)+' · ':''}${fmtN(lotes,2)} receita(s) de ${estQ(sub.rendimento||1,uSym(sub.uni))}${it.produzido?' · já produzido '+(pz?prepPorcaoTxt(sub,it.produzido):estQ(it.produzido,uSym(sub.uni))):''}</small></span><span class="ci-q" style="width:150px">${pz?prepPorcaoTxt(sub,it.qtdUni)+'<br><small>'+estQ(it.qtdUni,uSym(sub.uni))+'</small>':estQ(it.qtdUni,uSym(sub.uni))}</span><span class="ci-q" style="width:110px;color:#666;font-weight:400">${falta>0?(pz?prepPorcaoTxt(sub,falta):estQ(falta,uSym(sub.uni))):'completo'}</span><span class="ci-b"></span></div>`;}).join('');
  const ins=opInsumos(o);const de=EST_ARM_PRINCIPAL;const ord=ins.slice().sort((a,b)=>(a.ins.cat||'').localeCompare(b.ins.cat||'')||a.ins.nome.localeCompare(b.ins.nome));
  let body='',last=null;ord.forEach(x=>{if(x.ins.cat!==last){last=x.ins.cat;body+=`<div class="cg">${esc(x.ins.cat||'Sem categoria')}</div>`;}const sal=multi?estSaldoArm(x.ins,de):(+x.ins.estoqueAtual||0);const falta=Math.max(0,x.q-sal);
    body+=`<div class="ci"><span class="ci-n">${esc(x.ins.nome)}${falta>0?' <small>falta '+estQ(falta,uSym(x.ins.uni))+' no '+esc(estArmNome(de).toLowerCase())+'</small>':''}</span><span class="ci-q">${estQReq(x.q,x.ins)}</span><span class="ci-b"></span></div>`;});
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<div class="ct-head"><div><div style="font-size:19px;font-weight:700">${esc(rest)}</div><div style="font-size:13px">Ordem de produção · ${fmtDataBR(o.data)}${multi?' · '+esc(estArmNome(o.para)):''}${o.obs?' · '+esc(o.obs):''}</div></div><div style="font-size:11.5px;text-align:right;line-height:1.9">Produzido por: __________________<br>Conferido por: __________________</div></div>
    <div class="ct-note">${itens.length} preparado(s) · ${ins.length} insumo(s) pela receita${multi?' · insumos saem de <b>'+esc(estArmNome(de))+'</b> para <b>'+esc(estArmNome(o.para))+'</b>':''}${o.por?' · planejada por '+esc(o.por):''}. Marque a caixa ao concluir cada item.</div>
    <div class="cg">O que produzir</div>
    <div class="ci" style="border-bottom:1px solid #000;font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:#666"><span class="ci-n">Preparado</span><span class="ci-q" style="width:150px">Planejado</span><span class="ci-q" style="width:110px;font-weight:400">Falta</span><span class="ci-b" style="visibility:hidden"></span></div>
    ${linhasProd}
    ${ins.length?`<div class="cg" style="margin-top:12px">Insumos necessários${valores?'':''}</div><div class="count-cols">${body}</div>`:''}
    <div class="ct-note" style="margin-top:12px;border-top:1px solid #ccc;padding-top:6px">Ao voltar da produção, registre o produzido no Flow (Estoque › Produção › Ordens de produção) para dar entrada no estoque do preparado.</div>`;
  pa.innerHTML=pgWrap(pa.innerHTML,'ct');document.body.classList.add('print-contagem');
  const fim=()=>{document.body.classList.remove('print-contagem');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,1500);}
/* ===== #126 (reunião 01/12/2026): a tela Produção em sub-abas (#/estoque/producao/<aba>), ordens em cartões resumidos com
   filtros (status, setor, período, busca) e ordenação, e "Produção e porcionamento" só com o que tem ordem aberta
   (alternador "Mostrar todos"), em lista ampla ou cartões (lembrado no aparelho), ordenável por Crítico / Mínimo.
   Nada aqui mexe em saldo: a produção continua pelo estProducaoModal/estProduzir de sempre. */
const OP_ORD_STATUS={aberta:0,requisitada:1,producao:2,concluida:3,cancelada:4};
let opF={st:'abertas',setor:'',de:'',ate:'',q:'',ord:'recentes'};
function opNums(){const m={};estOrdens().slice().sort((a,b)=>(a.criadoEm||'').localeCompare(b.criadoEm||'')||(a.data||'').localeCompare(b.data||'')).forEach((o,i)=>{m[o.id]=i+1;});return m;}
function opFechadaSt(st){return st==='concluida'||st==='cancelada';}
function opContaSt(k){return estOrdens().filter(o=>{const st=o.status||'aberta';return k==='abertas'?!opFechadaSt(st):k==='todas'?true:st===k;}).length;}
function opFiltradas(){const q=lmNorm(opF.q);
  return estOrdens().filter(o=>{const st=o.status||'aberta';
    if(opF.st==='abertas'){if(opFechadaSt(st))return false;}else if(opF.st!=='todas'&&st!==opF.st)return false;
    if(opF.setor&&o.para!==opF.setor)return false;
    if(opF.de&&(o.data||'')<opF.de)return false;if(opF.ate&&(o.data||'')>opF.ate)return false;
    if(q){const txt=lmNorm([o.obs||'',estArmNome(o.para)||'',fmtDataBR(o.data),(OP_STATUS[st]||[''])[0]].concat((o.itens||[]).map(it=>(DB.insumos[it.subId]||{}).nome||'')).join(' '));if(!txt.includes(q))return false;}
    return true;})
  .sort((a,b)=>{if(opF.ord==='status'){const d=(OP_ORD_STATUS[a.status]||0)-(OP_ORD_STATUS[b.status]||0);if(d)return d;}
    const c=(a.data||'').localeCompare(b.data||'')||(a.criadoEm||'').localeCompare(b.criadoEm||'');return opF.ord==='antigas'?c:-c;});}
function opCartaoHTML(o,nums){const st=o.status||'aberta';const its=(o.itens||[]).filter(it=>DB.insumos[it.subId]);const n=its.length;const fechada=opFechadaSt(st);
  const nomes=its.slice(0,3).map(it=>esc(DB.insumos[it.subId].nome)).join(', ')+(n>3?' e mais '+(n-3):'');
  const pct=n?Math.round(its.reduce((a,it)=>a+((+it.qtdUni||0)>0?Math.min(1,(+it.produzido||0)/(+it.qtdUni)):0),0)/n*100):0;
  const req=o.reqId?estRequisicoes().find(r=>r.id===o.reqId):null;
  const pr=opPrincipal(o);const acao=pr?[pr.rot,pr.on,1]:['Abrir',`opEditar('${o.id}')`,0];
  return `<div class="op-card" data-op="${esc(o.id)}" data-st="${esc(st)}" role="button" tabindex="0" onclick="opEditar('${o.id}')" onkeydown="if((event.key==='Enter'||event.key===' ')&&event.target===this){event.preventDefault();opEditar('${o.id}')}">
    <div class="op-card-top"><div class="op-card-id"><b>Nº ${nums[o.id]||'—'}</b><span> · ${fmtDataBR(o.data)}</span></div>${opStatusTag(o)}</div>
    <div class="op-card-meta">${estMultiArm()?`<span>${esc(estArmNome(o.para))}</span> · `:''}<span class="op-card-n">${n} ${n===1?'item':'itens'}</span>${pct>0&&!fechada?` · <span>${pct}% produzido</span>`:''}${req?` · <span>requisição ${esc(((REQ_STATUS[req.status]||REQ_STATUS.aberta)[0]||'').toLowerCase())}</span>`:''}</div>
    <div class="op-card-nomes">${nomes||'sem itens'}${o.obs?`<span class="gp-mini"> · ${esc(o.obs)}</span>`:''}</div>
    <div class="op-card-acts"><button class="btn ${acao[2]?'btn-primary':'btn-ghost'} btn-sm btn-tq" onclick="event.stopPropagation();${acao[1]}">${acao[0]}</button></div></div>`;}
function opListaHTML(){const L=opFiltradas();const nums=opNums();
  if(!L.length){const filtrando=opF.q||opF.setor||opF.de||opF.ate||opF.st!=='abertas';
    return `<div class="op-vazio">${estOrdens().length?'Nenhuma ordem com estes filtros.':'Ainda não tem ordem de produção.'}${filtrando?` <a class="gp-link" onclick="opLimparFiltros()">Limpar filtros</a>`:''}${!estOrdens().length&&pode('producao')?` <a class="gp-link" onclick="opNova()">Planejar a primeira</a>`:''}</div>`;}
  return L.map(o=>opCartaoHTML(o,nums)).join('');}
function opFiltro(k,v){opF[k]=v;if(k==='st')document.querySelectorAll('#op_st button').forEach(b=>b.classList.toggle('on',b.dataset.st===v));
  bfxN('ordens',(opF.setor?1:0)+(opF.de?1:0)+(opF.ate?1:0));
  const el=$('#op_lista');if(el)el.innerHTML=opListaHTML();}
function opLimparFiltros(){opF={st:'abertas',setor:'',de:'',ate:'',q:'',ord:opF.ord};viewEstoque();}
function opSecaoHTML(){const multi=estMultiArm();
  const sts=[['abertas','Em aberto'],['aberta',OP_STATUS.aberta[0]],['requisitada',OP_STATUS.requisitada[0]],['producao',OP_STATUS.producao[0]],['concluida','Concluídas'],['cancelada','Canceladas'],['todas','Todas']];
  return `<div class="card card-pad op-sec"><div class="section-head"><div><div class="ttl">Ordens de produção</div><div class="desc">Planeje em porções: o Flow calcula receitas e insumos, gera a requisição ao estoque e, quando a produção volta, dá entrada no preparado. Toque numa ordem para ver o detalhe.</div></div></div>
    <div class="pill-filter op-st no-print" id="op_st" role="group" aria-label="Status">${sts.map(([k,l])=>`<button type="button" class="${opF.st===k?'on':''}" data-st="${k}" onclick="opFiltro('st','${k}')">${l} <span class="op-n">${opContaSt(k)}</span></button>`).join('')}</div>
    <div class="op-filtros no-print" data-fixa="ordens" data-fixa-n="${(multi&&opF.setor?1:0)+(opF.de?1:0)+(opF.ate?1:0)}">
      <input class="input op-busca" id="op_q" data-fixa-busca autocomplete="off" placeholder="Buscar ordem ou preparado" aria-label="Buscar ordem ou preparado" value="${esc(opF.q)}" oninput="opFiltro('q',this.value)">
      ${multi?`<select class="input op-setor" id="op_setor" aria-label="Setor" onchange="opFiltro('setor',this.value)"><option value="">Todos os setores</option>${estArmazens().map(a=>`<option value="${esc(a.id)}" ${opF.setor===a.id?'selected':''}>${esc(a.nome)}</option>`).join('')}</select>`:''}
      <label class="op-per"><span>De</span><input type="date" class="input" id="op_de" value="${esc(opF.de)}" onchange="opFiltro('de',this.value)"></label>
      <label class="op-per"><span>até</span><input type="date" class="input" id="op_ate" value="${esc(opF.ate)}" onchange="opFiltro('ate',this.value)"></label>
      <select class="input op-ord" id="op_ord" aria-label="Ordenar" onchange="opFiltro('ord',this.value)">${[['recentes','Mais recentes'],['antigas','Mais antigas'],['status','Por status']].map(([k,l])=>`<option value="${k}" ${opF.ord===k?'selected':''}>${l}</option>`).join('')}</select>
    </div>
    <div id="op_lista" class="op-grade">${opListaHTML()}</div></div>`;}

/* Produção e porcionamento */
const PROD_ORDS=[['critico','Crítico primeiro'],['minimo','Abaixo do mínimo'],['nome','Nome'],['setor','Setor'],['qtd','A produzir'],['saldo','Saldo'],['status','Status da ordem']];
let prodTodos=false,prodQ='';
function prodPrefChave(){try{return 'flow_prod:'+rascUsuario();}catch(e){return 'flow_prod:local';}}
function prodPref(){let p={};try{p=JSON.parse(localStorage.getItem(prodPrefChave())||'{}')||{};}catch(e){}return {vis:p.vis==='cartoes'?'cartoes':'lista',ord:PROD_ORDS.some(o=>o[0]===p.ord)?p.ord:'critico'};}
function prodPrefSet(k,v){const p=prodPref();p[k]=v;try{localStorage.setItem(prodPrefChave(),JSON.stringify(p));}catch(e){}}
const PROD_HUES=[18,140,205,275,42,335,172,226,96,8];
function prodHue(cat){const s=lmNorm(cat||'-');let h=0;for(let k=0;k<s.length;k++)h=(h*31+s.charCodeAt(k))>>>0;return PROD_HUES[h%PROD_HUES.length];}
/* foto do preparado ou, sem foto, o ícone da ficha com a cor da categoria (mínimo equivalente ao placeholder do #58) */
function prodAvatarHTML(s){const cat=s.cat||s.sub||'';return s.foto?`<span class="pav"><img src="${esc(s.foto)}" alt="" loading="lazy"></span>`:`<span class="pav pav-ph" style="--h:${prodHue(cat)}" title="${esc(cat||'Sem categoria')}">${icoFicha}</span>`;}
function prodQtd(s,q){return prepPorcao(s)?prepPorcaoTxt(s,q):estQ(q,uSym(s.uni));}
/* célula de número da lista: valor em cima, unidade embaixo (cabe na coluna estreita sem cortar) */
function prodQtdCel(s,q){const pz=prepPorcao(s);if(pz){const n=prepPorcoesDe(s,q);return `<b>${fmtN(n,1).replace(/,0$/,'')}</b><small>${esc(prepPlural(pz.nome,n))}</small>`;}const t=estQ(q,uSym(s.uni));const i=t.lastIndexOf(' ');return i>0?`<b>${t.slice(0,i)}</b><small>${t.slice(i+1)}</small>`:`<b>${t}</b>`;}
function prodLinhas(){const abertas=estOrdens().filter(o=>!opFechadaSt(o.status||'aberta'));
  return estSubprodutos().map(s=>{const ords=abertas.filter(o=>(o.itens||[]).some(it=>it.subId===s.id));let falta=0;
    let revisar=0;const revOps=[];ords.forEach(o=>(o.itens||[]).forEach(it=>{if(it.subId!==s.id)return;const r=opItQtd(it,s);if(!r.ok){revisar++;if(!revOps.includes(o.id))revOps.push(o.id);return;}falta+=Math.max(0,r.q-r.prod);}));
    const st=ords.map(o=>o.status||'aberta').sort((a,b)=>(OP_ORD_STATUS[b]||0)-(OP_ORD_STATUS[a]||0))[0]||'';   // a mais adiantada
    const sal=+s.estoqueAtual||0,min=+s.estoqueMin||0,crit=+s.estoqueCrit||0;
    const est=(crit>0&&sal<=crit)?'critico':(min>0&&sal<min)?'minimo':'ok';
    const setor=[...new Set(ords.map(o=>o.para).filter(Boolean))].map(a=>estArmNome(a)).join(', ');
    return {s,ords,falta:estR(falta,3),revisar,revOps,st,sal,min,crit,est,setor};});}
function prodOrdena(L,ord){const nome=(a,b)=>a.s.nome.localeCompare(b.s.nome);
  const kCrit=x=>x.crit>0?x.sal/x.crit:(x.min>0?1e6+x.sal/x.min:2e6),kMin=x=>x.min>0?x.sal/x.min:1e6;
  const f={critico:(a,b)=>kCrit(a)-kCrit(b)||nome(a,b),minimo:(a,b)=>kMin(a)-kMin(b)||nome(a,b),nome,
    setor:(a,b)=>(!a.setor)-(!b.setor)||(a.setor||'').localeCompare(b.setor||'')||nome(a,b),qtd:(a,b)=>b.falta-a.falta||nome(a,b),saldo:(a,b)=>a.sal-b.sal||nome(a,b),
    status:(a,b)=>(a.st?-(OP_ORD_STATUS[a.st]+1):0)-(b.st?-(OP_ORD_STATUS[b.st]+1):0)||nome(a,b)}[ord]||nome;
  return L.slice().sort(f);}
function prodPillsHTML(x){const nums=(x.revOps||[]).length?opNums():{};const rev=(x.revOps||[]).map(id=>`<button type="button" class="tag tag-red tag-btn" data-op-revise="${esc(id)}" onclick="event.stopPropagation();opEditar('${esc(id)}')" title="A quantidade deste preparado nesta ordem está numa unidade ou escala antiga. Toque para abrir a ordem e digitar de novo.">Revise a ordem Nº ${nums[id]||''}</button>`).join('');const est=x.est==='critico'?'<span class="tag tag-red">No crítico</span>':x.est==='minimo'?'<span class="tag tag-amber">Abaixo do mínimo</span>':'';
  return (x.st?opStatusTag({status:x.st}):'<span class="tag tag-gray">Sem ordem</span>')+rev+est;}
function prodAcoesHTML(s){return `${pode('producao')?`<button class="btn btn-ghost btn-sm btn-tq" onclick="estProducaoModal('${s.id}')">⚙ Produzir</button>`:''}<button class="btn btn-ghost btn-sm btn-tq" onclick="editPreparado('${s.id}')">Receita</button>`;}
function prodListaHTML(){const P=prodPref();const todos=prodLinhas();const q=lmNorm(prodQ);const multi=estMultiArm();const crit=estMostraCrit()||todos.some(x=>x.crit>0);
  const comOrdem=todos.filter(x=>x.ords.length);let L=prodTodos?todos:comOrdem;
  if(q)L=L.filter(x=>lmNorm(x.s.nome+' '+(x.s.cat||'')).includes(q));L=prodOrdena(L,P.ord);
  const info=prodTodos?`${todos.length} preparado(s) com estoque · ${comOrdem.length} com ordem aberta`:`${comOrdem.length} de ${todos.length} preparado(s) com ordem de produção aberta`;
  if(!L.length)return `<div class="gp-mini pc-info">${info}</div><div class="op-vazio">${q?'Nenhum preparado com esta busca.':'Nenhum preparado com ordem de produção aberta.'}${!prodTodos?` <a class="gp-link" onclick="prodTodosAlterna()">Mostrar todos</a>`:''}</div>`;
  const nomeHTML=x=>`<a class="pl-nome" onclick="estKardex('${x.s.id}')">${esc(x.s.nome)}</a><div class="gp-mini">${esc(x.s.cat||'')}${x.s.rendimento?`${x.s.cat?' · ':''}receita rende ${prodQtd(x.s,+x.s.rendimento||1)}`:''}</div>`;
  const salCor=x=>x.est==='critico'?'var(--red)':x.est==='minimo'?'var(--amber)':'var(--navy)';
  if(P.vis==='cartoes')return `<div class="gp-mini pc-info">${info}</div><div class="pc-grade" id="pc_itens">${L.map(x=>`<div class="pc-card" data-sub="${esc(x.s.id)}">
      <div class="pc-card-top">${prodAvatarHTML(x.s)}<div class="pc-card-nm">${nomeHTML(x)}</div></div>
      <div class="pc-pills">${prodPillsHTML(x)}</div>
      <div class="pc-nums"><div><span>A produzir</span><b>${x.falta>0?prodQtd(x.s,x.falta):'—'}</b></div><div><span>Saldo</span><b style="color:${salCor(x)}">${prodQtd(x.s,x.sal)}</b></div><div><span>Mínimo</span><b>${x.min?prodQtd(x.s,x.min):'—'}</b></div>${crit?`<div><span>Crítico</span><b>${x.crit?prodQtd(x.s,x.crit):'—'}</b></div>`:''}</div>
      ${multi&&x.setor?`<div class="gp-mini">Setor: ${esc(x.setor)}</div>`:''}
      <div class="pc-acts">${prodAcoesHTML(x.s)}</div></div>`).join('')}</div>`;
  const cols=`40px minmax(120px,2fr)${multi?' minmax(64px,1fr)':''} repeat(${crit?4:3},70px) 124px ${pode('producao')?'172px':'80px'}`;   // larguras fixas: cada linha é uma grade e as colunas precisam bater com o cabeçalho
  return `<div class="gp-mini pc-info">${info}</div><div class="pl" id="pc_itens" style="--pl-cols:${cols}">
    <div class="pl-row pl-head" aria-hidden="true"><span></span><span>Preparado</span>${multi?'<span>Setor</span>':''}<span class="num">A produzir</span><span class="num">Saldo</span><span class="num">Mínimo</span>${crit?'<span class="num">Crítico</span>':''}<span>Status</span><span></span></div>
    ${L.map(x=>`<div class="pl-row" data-sub="${esc(x.s.id)}">${prodAvatarHTML(x.s)}<div class="pl-c-nome">${nomeHTML(x)}<div class="pl-mob gp-mini">${x.falta>0?'A produzir '+prodQtd(x.s,x.falta)+' · ':''}saldo <b style="color:${salCor(x)}">${prodQtd(x.s,x.sal)}</b>${x.min?' · mín. '+prodQtd(x.s,x.min):''}${crit&&x.crit?' · crít. '+prodQtd(x.s,x.crit):''}${multi&&x.setor?' · '+esc(x.setor):''}</div></div>
      ${multi?`<span class="pl-c pl-d">${x.setor?esc(x.setor):'—'}</span>`:''}<span class="pl-n pl-d num">${x.falta>0?prodQtdCel(x.s,x.falta):'—'}</span><span class="pl-n pl-d num" style="color:${salCor(x)}">${prodQtdCel(x.s,x.sal)}</span><span class="pl-n pl-d num">${x.min?prodQtdCel(x.s,x.min):'—'}</span>${crit?`<span class="pl-n pl-d num">${x.crit?prodQtdCel(x.s,x.crit):'—'}</span>`:''}
      <span class="pl-pills">${prodPillsHTML(x)}</span><span class="pl-acts">${prodAcoesHTML(x.s)}</span></div>`).join('')}</div>`;}
function prodListaRender(){const el=$('#pc_lista');if(el)el.innerHTML=prodListaHTML();}
function prodTodosAlterna(){prodTodos=!prodTodos;const b=$('#pc_todos');if(b){b.classList.toggle('on',prodTodos);b.setAttribute('aria-pressed',String(prodTodos));}bfxN('porcionamento',prodTodos?0:1);prodListaRender();}
function prodVis(v){prodPrefSet('vis',v);document.querySelectorAll('#pc_vis button').forEach(b=>b.classList.toggle('on',b.dataset.vis===v));prodListaRender();}
function prodPorcHTML(){const P=prodPref();
  return `<div class="card card-pad pc-sec"><div class="section-head"><div><div class="ttl">Produção e porcionamento</div><div class="desc">O bruto entra pela nota; aqui você registra o que virou porcionado. A produção baixa os brutos e dá entrada no subproduto com o custo dos ingredientes. A venda baixa o subproduto.</div></div></div>
    <div class="pc-bar no-print" data-fixa="porcionamento" data-fixa-n="${prodTodos?0:1}">
      <input class="input pc-busca" id="pc_q" data-fixa-busca autocomplete="off" placeholder="🔎 Buscar subproduto" aria-label="Buscar subproduto" value="${esc(prodQ)}" oninput="prodQ=this.value;prodListaRender()">
      <button type="button" class="btn btn-ghost btn-sm btn-tq pc-todos${prodTodos?' on':''}" id="pc_todos" aria-pressed="${prodTodos}" title="Por padrão aparecem só os preparados com ordem de produção aberta" onclick="prodTodosAlterna()">Mostrar todos</button>
      <select class="input pc-ord" id="pc_ord" aria-label="Ordenar" onchange="prodPrefSet('ord',this.value);prodListaRender()">${PROD_ORDS.map(([k,l])=>`<option value="${k}" ${P.ord===k?'selected':''}>${l}</option>`).join('')}</select>
      <div class="pill-filter pc-vis" id="pc_vis" role="group" aria-label="Visão"><button type="button" class="${P.vis==='lista'?'on':''}" data-vis="lista" onclick="prodVis('lista')">Lista</button><button type="button" class="${P.vis==='cartoes'?'on':''}" data-vis="cartoes" onclick="prodVis('cartoes')">Cartões</button></div>
    </div>
    <div id="pc_lista">${prodListaHTML()}</div></div>`;}
function prodSemSubHTML(){return `<div class="card card-pad"><div style="font-size:13px;color:var(--muted);padding:6px 0">Nenhum subproduto com estoque ainda. Em <b>Fichas técnicas</b>, crie ou edite um preparado e marque <b>"Subproduto com estoque (porcionado)"</b>: ex.: "Bife de contrafilé 180 g" feito de contrafilé bruto, "Bolinho de costela" feito de costela, farinha e panko. <a class="gp-link" onclick="go('fichas')">Ir para as fichas</a></div></div>`;}
function prodRegistradasHTML(){const ps=estProducoes().slice().sort((a,b)=>((b.data||'')).localeCompare(a.data||'')).slice(0,300);const multi=estMultiArm();
  return `<div class="card card-pad"><div class="ttl" style="margin-bottom:8px">Produções registradas</div>
    ${ps.length?`<div class="scroll-x"><table><thead><tr><th>Data</th><th>Subproduto</th><th class="num">Produzido</th><th class="num">Custo total</th><th class="num">Custo un.</th><th class="num" title="Quanto a receita dizia que esses ingredientes renderiam. Abaixo de 100% = quebra.">Rendimento</th>${multi?'<th>Brutos de / porcionado para</th>':''}<th>Obs.</th><th></th></tr></thead><tbody>
      ${ps.map(p=>{const s=DB.insumos[p.subId]||{nome:'(removido)',uni:'un'};const u=uSym(s.uni);const rend=p.rendTeorico?Math.round(p.qtd/p.rendTeorico*100):null;return `<tr><td><b>${fmtDataBR(p.data)}</b></td><td><a onclick="estProducaoVer('${p.id}')" style="font-weight:600;cursor:pointer">${esc(s.nome)}</a><div class="gp-mini">${p.comps.map(c=>esc((DB.insumos[c.insumoId]||{nome:'?'}).nome)+' '+estQ(c.q,uSym((DB.insumos[c.insumoId]||{}).uni))).join(' · ')}</div></td><td class="num">${estQ(p.qtd,u)}${prepPorcao(s)?'<div class="gp-mini">'+prepPorcaoTxt(s,p.qtd)+'</div>':''}</td><td class="num">${fmtBRL(p.custoTotal)}</td><td class="num">${fmtBRL(p.custoUn)}</td><td class="num" style="color:${rend==null?'var(--soft)':rend<90?'var(--red)':rend<100?'var(--amber)':'var(--green)'};font-weight:600">${rend==null?'—':rend+'%'}${p.abaixoMin?`<div><span class="tag tag-red" title="Piso ${estQ(p.piso,u)} · ${esc(p.motivo||'')} · aprovado por ${esc(p.aprovadoPor||'')}">abaixo do mínimo</span></div>`:''}${p.forn?`<div class="gp-mini">${esc(p.forn)}</div>`:''}</td>${multi?`<td style="font-size:12px">${esc(estArmNome(p.armDe))} → ${esc(estArmNome(p.armPara))}</td>`:''}<td style="font-size:12px;color:var(--muted)">${esc(p.obs||'')}${p.abaixoMin?`<div style="color:var(--red)">${esc(p.motivo||'')} · aprovado por <b>${esc(p.aprovadoPor||'')}</b></div>`:''}</td><td><button class="icon-btn del" title="Desfazer" onclick="estProducaoDel('${p.id}')">${icoX}</button></td></tr>`;}).join('')}
    </tbody></table></div>`:`<div style="font-size:13px;color:var(--soft)">Nenhuma produção ainda.</div>`}
  </div>`;}
function prodAbasHTML(abas){return subabasHTML(abas,prodAba,k=>`prodAba='${k}';viewEstoque()`,{cls:'prod-abas no-print',rot:'Seções da Produção'});}
function prodTopHTML(){if(!estSubprodutos().length||!pode('producao'))return '';
  return prodAba==='ordens'?`<button class="btn btn-primary no-print" onclick="opNova()">${icoPlus} Planejar produção</button><button class="btn btn-ghost no-print" onclick="estProducaoModal()">Registrar produção</button>`
    :`<button class="btn btn-primary no-print" onclick="estProducaoModal()">${icoPlus} Registrar produção</button>`;}
function estProducaoHTML(){const subs=estSubprodutos();const comp=estProdComparacaoHTML();
  const abas=PROD_ABAS.filter(a=>a[0]!=='comparacao'||comp);if(!abas.some(a=>a[0]===prodAba))prodAba='ordens';
  const corpo=(!subs.length&&prodAba!=='registradas')?prodSemSubHTML():prodAba==='ordens'?opSecaoHTML():prodAba==='porcionamento'?prodPorcHTML():prodAba==='registradas'?prodRegistradasHTML():comp;
  return `${estTabsHTML()}${prodAbasHTML(abas)}${corpo}`;}
/* Requisitado × devolvido (seção 11): o que a produção recebeu do principal, o que produziu e o que devolveu, nos últimos 30 dias; rendimento real × receita por subproduto. */
function estProdComparacaoHTML(){const dias=30;const de=diasSoma(hojeISO(),-dias);const multi=estMultiArm();const subs=estSubprodutos();if(!subs.length)return '';
  const ps=estProducoes().filter(p=>p.data>=de);const linhas=subs.map(s=>{const mine=ps.filter(p=>p.subId===s.id);if(!mine.length)return null;const u=uSym(s.uni);
    const teor=estReceitaPara(s,s.rendimento||1);const refId=teor[0]&&teor[0].insumoId;const ref=refId&&DB.insumos[refId];let bruto=0,prod=0,teorico=0,nAb=0;
    mine.forEach(p=>{prod+=+p.qtd||0;teorico+=+p.rendTeorico||0;const c=(p.comps||[]).find(x=>x.insumoId===refId);if(c)bruto+=+c.q||0;if(p.abaixoMin)nAb++;});
    const real=bruto>0?prod/bruto:0;const fichaR=(ref&&teor[0].q>0)?(s.rendimento||1)/teor[0].q:0;
    const dev=estTransfs().filter(t=>t.data>=de&&t.para===EST_ARM_PRINCIPAL&&t.origem==='retorno').reduce((a,t)=>a+(t.itens||[]).filter(x=>x.insumoId===s.id).reduce((b,x)=>b+(+x.q||0),0),0);
    return `<tr><td><b>${esc(s.nome)}</b><div class="gp-mini">${mine.length} produção(ões)${ref?' · bruto: '+esc(ref.nome):''}</div></td><td class="num">${ref?estQ(bruto,uSym(ref.uni)):'—'}</td><td class="num">${estQ(prod,u)}</td><td class="num">${multi?estQ(dev,u):'—'}</td><td class="num" style="font-weight:600;color:${!fichaR||!real?'var(--soft)':real<fichaR*0.9?'var(--red)':real<fichaR?'var(--amber)':'var(--green)'}" title="Produzido ÷ bruto usado, comparado ao rendimento da receita">${real&&ref?fmtN(real,2)+' '+u+'/'+uSym(ref.uni):'—'}${fichaR&&ref?`<div class="gp-mini">receita ${fmtN(fichaR,2)} ${u}/${uSym(ref.uni)}${teorico?' · '+Math.round(prod/teorico*100)+'% do esperado':''}</div>`:''}</td><td class="num">${nAb?`<span class="tag tag-red">${nAb}</span>`:'<span style="color:var(--soft)">0</span>'}</td></tr>`;}).filter(Boolean);
  let recebido='';if(multi){const armsP=estArmsProducao();if(armsP.length){const linhasArm=armsP.map(a=>{let rec=0,recV=0,dev=0,devV=0;estTransfs().forEach(t=>{if(t.data<de)return;if(t.para===a.id&&t.origem==='requisicao')(t.itens||[]).forEach(x=>{rec+=+x.q||0;recV+=(+x.q||0)*(+x.custo||0);});if(t.de===a.id&&t.para===EST_ARM_PRINCIPAL&&t.origem==='retorno')(t.itens||[]).forEach(x=>{dev+=+x.q||0;devV+=(+x.q||0)*(+x.custo||0);});});
      return `<tr><td><b>${esc(a.nome)}</b></td><td class="num">${fmtBRL(recV)}</td><td class="num">${fmtBRL(devV)}</td><td class="num" style="font-weight:600;color:${recV?'var(--navy)':'var(--soft)'}">${recV?Math.round(devV/recV*100)+'%':'—'}</td></tr>`;}).join('');
    recebido=`<div style="margin-top:12px"><div style="font-size:12.5px;font-weight:600;margin-bottom:4px">Recebido do principal × devolvido, por setor de produção <span class="hint">em R$, ao custo</span></div><div class="scroll-x"><table><thead><tr><th>Setor</th><th class="num">Recebido (requisições)</th><th class="num">Devolvido (retornos aceitos)</th><th class="num">Devolvido ÷ recebido</th></tr></thead><tbody>${linhasArm}</tbody></table></div><div class="gp-mini" style="margin-top:4px">O que foi recebido e não voltou como preparado está em uso, virou venda no próprio setor ou é perda. "Liberei 20 kg para 50 porções e voltaram 25": a tabela acima mostra isso por subproduto.</div></div>`;}}
  if(!linhas.length&&!recebido)return '';
  return `<div class="card card-pad"><div class="ttl" style="margin-bottom:2px">Requisitado × devolvido · últimos ${dias} dias</div><div class="desc" style="margin-bottom:8px">Bruto usado nas produções, quanto virou subproduto, quanto voltou ao principal e o rendimento real contra a receita.</div>
    ${linhas.length?`<div class="scroll-x"><table><thead><tr><th>Subproduto</th><th class="num">Bruto usado</th><th class="num">Produzido</th><th class="num">Devolvido ao principal</th><th class="num">Rendimento real</th><th class="num" title="Produções abaixo do mínimo aceito">Abaixo do mín.</th></tr></thead><tbody>${linhas.join('')}</tbody></table></div>`:''}${recebido}</div>`;}
/* membro preso a setores: o rascunho nasce com origem/destino que ele pode usar (o select só lista armazensPermitidos(),
   que já descarta setor apagado). Sem isso a tela mostrava "Produção → Produção" e gravava principal → estoque de vendas.
   Com setor de produção: ele é a origem e o destino que faltarem. Sem setor de produção: origem = principal (se permitido)
   ou o setor permitido com saldo dos ingredientes; destino = o setor dele. Devolve a mensagem se não houver o que usar. */
/* membro da produção sem acesso ao principal: o porcionado entra no setor dele e já sai como retorno pendente ao principal */
const EST_PROD_RET='__ret_principal';
function estProdRetDe(d){if(!MEMBRO_PERMS||!meusSetores()||setorPermitido(EST_ARM_PRINCIPAL))return '';const p=podeDevolverDe();if(!p.length)return '';const m=d&&(p.find(a=>a.id===d.armPara)||p.find(a=>a.id===d.armDe));return (m||p[0]).id;}
function estProdParaMuda(v){const d=estProdDraft;if(!d)return;if(v===EST_PROD_RET){d.envPrincipal=true;d.armPara=estProdRetDe(d)||d.armPara;}else{d.envPrincipal=false;d.armPara=v;}const h=$('#pr_ret_hint');if(h)h.innerHTML=estProdRetHint(d);}
function estProdRetHint(d){return d&&d.envPrincipal?`<div class="gp-mini" style="margin-top:4px">Entra em ${esc(estArmNome(d.armPara))} e já vai como retorno ao principal: o saldo passa para o principal quando o estoquista aceitar.</div>`:'';}
function estProdIdsPermitidos(){return meusSetores()?armazensPermitidos().map(a=>a.id):null;}
function estProdArmsDoMembro(d){if(!d)return '';const ids=estProdIdsPermitidos();if(!ids)return '';
  if(!ids.length)return 'Você não tem setor vinculado. Peça ao administrador.';
  const prod=armazensPermitidos().find(a=>a.producao&&a.id!==EST_ARM_PRINCIPAL);
  if(prod){if(!ids.includes(d.armDe))d.armDe=prod.id;if(!ids.includes(d.armPara))d.armPara=prod.id;return '';}
  if(!ids.includes(d.armDe)){const comSaldo=ids.find(id=>id!==EST_ARM_PRINCIPAL&&(d.comps||[]).some(c=>DB.insumos[c.insumoId]&&estSaldoArm(DB.insumos[c.insumoId],id)>0.0005));
    const de=ids.includes(EST_ARM_PRINCIPAL)?EST_ARM_PRINCIPAL:comSaldo;if(!de)return 'Você não tem setor de produção vinculado. Peça ao administrador.';d.armDe=de;}
  if(!ids.includes(d.armPara))d.armPara=ids.find(id=>id!==EST_ARM_PRINCIPAL)||d.armDe;
  return '';}
/* quantidade fora da média (#127): compara com a média das últimas produções do mesmo preparado e pede confirmação em 2 etapas.
   Decisões provisórias (a confirmar na homologação), cada uma numa constante: limite ±50%, média das últimas 10, só avisa com 3 ou mais. */
const PROD_MEDIA_LIMITE=50,PROD_MEDIA_ULTIMAS=10,PROD_MEDIA_MIN_REG=3;
function prodMedia(subId){const L=estProducoes().filter(p=>p.subId===subId&&+p.qtd>0).map((p,i)=>({p,i})).sort((a,b)=>((b.p.data||'').localeCompare(a.p.data||''))||(b.i-a.i)).slice(0,PROD_MEDIA_ULTIMAS);
  if(L.length<PROD_MEDIA_MIN_REG)return null;return {media:L.reduce((s,x)=>s+(+x.p.qtd),0)/L.length,n:L.length};}
function prodForaMedia(sub,qtd){if(!sub||!(qtd>0))return null;const m=prodMedia(sub.id);if(!m||!(m.media>0))return null;const pct=Math.round((qtd/m.media-1)*100);
  return Math.abs(pct)>PROD_MEDIA_LIMITE?{pct,media:m.media,n:m.n,acima:pct>0}:null;}
function prodQtdMediaTxt(sub,q){return estQReqBase(q,sub)+(prepPorcao(sub)?' ('+prepPorcaoTxt(sub,q)+')':'');}
function prodForaMediaTxt(sub,qtd,f){return `<b>${prodQtdMediaTxt(sub,qtd)}</b> está <b>${Math.abs(f.pct)}% ${f.acima?'acima':'abaixo'} da média</b> (média: ${prodQtdMediaTxt(sub,f.media)}, das últimas ${f.n} produções)`;}
function prodMediaAviso(sub,qtd){const f=prodForaMedia(sub,qtd);const box=$('#pr_media');
  ['#pr_qtd','#pr_porc'].forEach(s=>{const el=$(s);if(el){el.classList.toggle('pr-fora',!!f);el.setAttribute('aria-invalid',f?'true':'false');}});
  if(box){box.innerHTML=f?`<div class="alert alert-amber" style="display:flex;gap:8px;align-items:flex-start;margin:0 0 10px">${icoWarn}<div>${prodForaMediaTxt(sub,qtd,f)}. Confira se não houve erro de digitação.</div></div>`:'';box.style.display=f?'block':'none';}
  return f;}
function estProducaoModal(subId){if(!pode('producao'))return toast('Seu acesso não permite registrar produção');const subs=estSubprodutos();if(!subs.length)return toast('Marque um preparado como subproduto com estoque primeiro');
  const sub=DB.insumos[subId]||subs[0];const multi=estMultiArm();const cfg=estCfg();
  if(!estProdDraft||estProdDraft.subId!==sub.id){estProdDraft={subId:sub.id,data:hojeISO(),qtd:+sub.rendimento||1,armDe:EST_ARM_PRINCIPAL,armPara:cfg.armVendas,comps:estReceitaPara(sub,+sub.rendimento||1).map(x=>({insumoId:x.insumoId,q:x.q})),obs:'',forn:estProdFornPadrao(sub)};}
  const semSetor=estProdArmsDoMembro(estProdDraft);if(semSetor){estProdDraft=null;return toast(semSetor);}const d=estProdDraft;const u=uSym(sub.uni);const rf=Array.isArray(sub.rendForn)?sub.rendForn:[];
  modal(`<div class="modal-head"><h3>Registrar produção</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="grid-2"><div class="field"><label>Subproduto <span class="hint">digite para buscar</span></label><input class="input" id="pr_sub" autocomplete="off" value="${esc(sub.nome)}" onfocus="this.select()" oninput="estProdSubAbrir(this)" onclick="estProdSubAbrir(this)" onkeydown="estSugTecla(event)" onblur="estProdSubSaiu(this)"></div>
      <div class="field"><label>${prepPorcao(sub)?'Peso total produzido':'Quantidade produzida'} <span class="hint">${u}</span></label><input class="input" id="pr_qtd" type="number" step="0.001" min="0" value="${d.qtd}" oninput="estProdRecalc(true)"></div>
      ${prepPorcao(sub)?`<div class="field"><label>${esc(prepPlural(prepPorcao(sub).nome,2).replace(/^./,c=>c.toUpperCase()))} produzidas <span class="hint">${estQ(prepPorcao(sub).base,bSym(sub.uni))} cada</span></label><input class="input" id="pr_porc" type="number" step="1" min="0" inputmode="numeric" value="${Math.round((prepPorcoesDe(sub,d.qtd)||0)*10)/10}" oninput="estProdPorcoes(this.value)"></div>`:''}</div>
    <div id="pr_media" role="status" style="display:none"></div>
    ${rf.length?`<div class="field"><label>Fornecedor do bruto <span class="hint">muda o rendimento esperado</span></label><select class="input" id="pr_forn" onchange="estProdDraft.forn=this.value;estProdRecalc()"><option value="">Padrão da receita (${estQ(sub.rendimento||1,u)})</option>${rf.map(r=>`<option value="${esc(r.forn)}" ${d.forn===r.forn?'selected':''}>${esc(r.forn)} · rende ${estQ(r.rend,u)}</option>`).join('')}</select></div>`:''}
    <div class="grid-2"><div class="field"><label>Data</label><input type="date" class="input" id="pr_data" value="${d.data}" onchange="estProdDraft.data=this.value"></div>
      ${multi?`<div class="field"><label>Brutos saem de / porcionado entra em</label><div style="display:flex;gap:6px">${estArmSelect('pr_de',d.armDe,`style="flex:1" onchange="estProdDraft.armDe=this.value;estProdRecalc()"`)}${estArmSelect('pr_para',d.envPrincipal&&estProdRetDe(d)?EST_PROD_RET:d.armPara,`style="flex:1" onchange="estProdParaMuda(this.value)"`,estProdRetDe(d)?`<option value="${EST_PROD_RET}" ${d.envPrincipal?'selected':''}>Estoque principal (pede aceite)</option>`:'')}</div><div id="pr_ret_hint">${estProdRetHint(d)}</div></div>`:`<div class="field"><label>Observação <span class="hint">opcional</span></label><input class="input" id="pr_obs" value="${esc(d.obs)}" placeholder="Ex.: lote da manhã" oninput="estProdDraft.obs=this.value"></div>`}</div>
    <div style="font-size:12.5px;font-weight:600;margin-bottom:4px">Ingredientes consumidos <span class="hint">pela receita, ajuste pelo que realmente usou</span></div>
    <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;display:grid;grid-template-columns:minmax(0,1fr) 110px 110px;gap:6px;padding:0 0 4px"><span>Produto</span><span style="text-align:right">Quantidade</span><span style="text-align:right">Custo</span></div>
    <div id="pr_comps"></div>
    ${multi?`<div class="field" style="margin-top:10px"><label>Observação <span class="hint">opcional</span></label><input class="input" id="pr_obs" value="${esc(d.obs)}" placeholder="Ex.: lote da manhã" oninput="estProdDraft.obs=this.value"></div>`:''}
    <div id="pr_tot" style="border-top:2px solid var(--navy);margin-top:10px;padding-top:10px;font-size:13px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"></div>
    <div id="pr_aprov" style="display:none"></div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="estProdDraft=null;closeModal()">Cancelar</button><button class="btn btn-primary" onclick="estProducaoSalvar()">Registrar produção</button></div>`,true);
  estProdRecalc();}
/* rendimento esperado da produção: pelo fornecedor escolhido (ou o da última compra do bruto principal), senão o da receita */
function estProdFornPadrao(sub){const rf=Array.isArray(sub.rendForn)?sub.rendForn:[];if(!rf.length)return '';const teor=estReceitaPara(sub,sub.rendimento||1);const ref=teor[0]&&DB.insumos[teor[0].insumoId];const f=ref&&(ref.fornecedor||'');const m=f?rf.find(r=>lmNorm(r.forn)===lmNorm(f)):null;return m?m.forn:'';}
function estProdEsperado(sub,forn){const rf=Array.isArray(sub.rendForn)?sub.rendForn:[];const m=forn?rf.find(r=>r.forn===forn):null;return (m&&m.rend>0)?+m.rend:(+sub.rendimento||1);}
/* piso aceito para a quantidade de bruto usada: mínimo × (bruto usado ÷ bruto da receita) × (1 − tolerância) */
function estProdPiso(sub,comps){if(!(+sub.rendMin>0))return null;const teor=estReceitaPara(sub,sub.rendimento||1);const ref=teor.find(x=>(comps||[]).some(c=>c.insumoId===x.insumoId));if(!ref||!(ref.q>0))return null;const usado=comps.find(c=>c.insumoId===ref.insumoId);const fator=(+usado.q||0)/ref.q;const tol=(+sub.toler||0)/100;return {piso:estR(+sub.rendMin*fator*(1-tol),3),minimo:estR(+sub.rendMin*fator,3),ref:DB.insumos[ref.insumoId]};}
function estProdAprovHTML(sub,piso,qtd){const u=uSym(sub.uni);const podeAprovar=!MEMBRO_PERMS||souDoPrincipal();
  return `<div class="alert alert-amber" style="margin-top:10px;display:block"><div style="display:flex;gap:8px;align-items:flex-start">${icoWarn}<div><b>Rendimento abaixo do mínimo aceito.</b> Esta produção rendeu ${estQ(qtd,u)}; o piso para o bruto usado é ${estQ(piso.piso,u)} (mínimo ${estQ(piso.minimo,u)}${(+sub.toler>0)?', tolerância '+sub.toler+'%':''}). Se a limpeza foi correta, o problema é o fornecedor; se não, é operacional. Só conclui com aprovação de um responsável.</div></div>
    <div class="field" style="margin-top:10px"><label>Motivo <span class="hint">obrigatório</span></label><input class="input" id="pr_motivo" placeholder="Ex.: costela veio com mais gordura; sobra descartada antes da conferência" oninput="estProdDraft.motivo=this.value"></div>
    ${podeAprovar?`<label style="display:flex;gap:8px;align-items:center;font-size:13px;cursor:pointer"><input type="checkbox" id="pr_aprovo" style="width:17px;height:17px"> Aprovo esta produção abaixo do mínimo (${esc(quemSou()||'responsável')})</label>`:`<div class="field" style="margin:0"><label>Aprovado por <span class="hint">nome do chefe do setor ou administrador que autorizou</span></label><input class="input" id="pr_aprovador" placeholder="Ex.: Niedja" oninput="estProdDraft.aprovador=this.value"></div>`}</div>`;}
function estProdPorcoes(v){const d=estProdDraft;if(!d)return;const sub=DB.insumos[d.subId];const pz=prepPorcao(sub);if(!pz)return;const n=parseFloat(v)||0;const el=$('#pr_qtd');if(el)el.value=estR(n*pz.base/(TO_BASE[sub.uni]||1),3);estProdRecalc(true);}
function estProdRecalc(deQtd){const d=estProdDraft;const sub=DB.insumos[d.subId];if(!sub)return;const q=parseFloat(($('#pr_qtd')||{}).value);if(q>=0)d.qtd=q;
  {const pp=$('#pr_porc');if(pp&&document.activeElement!==pp){const n=prepPorcoesDe(sub,d.qtd);if(n!=null)pp.value=Math.round(n*10)/10;}}
  if(deQtd){const teor=estReceitaPara(sub,d.qtd);d.comps=teor.map(x=>({insumoId:x.insumoId,q:x.q}));}
  const box=$('#pr_comps');if(!box)return;let total=0;
  box.innerHTML=d.comps.map((c,i)=>{const ins=DB.insumos[c.insumoId];if(!ins)return '';const u=uSym(ins.uni);const custo=estCustoAtual(ins)*(+c.q||0);total+=custo;const sal=estMultiArm()?estSaldoArm(ins,d.armDe):(+ins.estoqueAtual||0);
    return `<div style="display:grid;grid-template-columns:minmax(0,1fr) 110px 110px;gap:6px;align-items:center;padding:5px 0;border-top:1px solid var(--line)"><div style="min-width:0"><div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ins.nome)}</div><div style="font-size:11px;color:${sal<(+c.q||0)?'var(--red)':'var(--soft)'}">saldo ${estQ(sal,u)}${sal<(+c.q||0)?' · vai ficar negativo':''}</div></div><input class="input" type="number" step="0.001" min="0" inputmode="decimal" value="${c.q}" style="text-align:right;padding:6px 8px" oninput="estProdDraft.comps[${i}].q=parseFloat(this.value)||0;estProdRecalc()"><div style="text-align:right;font-size:12.5px">${fmtBRL(custo)}</div></div>`;}).join('')||'<div class="gp-mini">A receita deste subproduto não tem ingredientes.</div>';
  const un=d.qtd?total/d.qtd:0;const teor=estReceitaPara(sub,sub.rendimento||1);const ref=teor.find(x=>d.comps.some(c=>c.insumoId===x.insumoId));let rend='';const esperado=estProdEsperado(sub,d.forn);
  if(ref){const usado=d.comps.find(c=>c.insumoId===ref.insumoId);const rt=ref.q?(usado.q/ref.q)*esperado:0;if(rt>0)rend=`<span title="Pela receita${d.forn?' (fornecedor '+esc(d.forn)+')':''}, essa quantidade de ${esc((DB.insumos[ref.insumoId]||{}).nome||'')} renderia ${estQ(rt,uSym(sub.uni))}">rendimento <b style="color:${d.qtd/rt<0.9?'var(--red)':d.qtd/rt<1?'var(--amber)':'var(--green)'}">${Math.round(d.qtd/rt*100)}%</b> <span class="gp-mini">esperado ${estQ(rt,uSym(sub.uni))}</span></span>`;}
  prodMediaAviso(sub,d.qtd);
  const t=$('#pr_tot');if(t)t.innerHTML=`${opQtdAviso(sub,d.qtd)}<span>Custo dos ingredientes <b>${fmtBRL(total)}</b></span><span>Custo por ${uSym(sub.uni)} <b style="color:var(--navy)">${fmtBRL(un)}</b> <span class="gp-mini">(hoje ${fmtBRL(estCustoAtual(sub))})</span></span>${rend}`;
  const piso=estProdPiso(sub,d.comps);const ap=$('#pr_aprov');if(ap){const abaixo=!!(piso&&d.qtd>0&&d.qtd<piso.piso);if(abaixo&&ap.style.display==='none'){ap.innerHTML=estProdAprovHTML(sub,piso,d.qtd);}else if(abaixo){const m=$('#pr_motivo');if(m)ap.querySelector('.alert div div').innerHTML=`<b>Rendimento abaixo do mínimo aceito.</b> Esta produção rendeu ${estQ(d.qtd,uSym(sub.uni))}; o piso para o bruto usado é ${estQ(piso.piso,uSym(sub.uni))} (mínimo ${estQ(piso.minimo,uSym(sub.uni))}${(+sub.toler>0)?', tolerância '+sub.toler+'%':''}). Só conclui com aprovação de um responsável.`;}ap.style.display=abaixo?'block':'none';d.abaixoMin=abaixo;d.piso=piso;}}
function estProducaoSalvar(confirmado){const d=estProdDraft;if(!d)return;if(!pode('producao'))return toast('Seu acesso não permite registrar produção');const sub=DB.insumos[d.subId];if(!sub)return;const qtd=parseFloat(($('#pr_qtd')||{}).value)||d.qtd;if(!(qtd>0))return toast('Informe a quantidade produzida');
  const selDe=$('#pr_de'),selPara=$('#pr_para');if(selDe)d.armDe=selDe.value;if(selPara){if(selPara.value===EST_PROD_RET){d.envPrincipal=true;d.armPara=estProdRetDe(d)||d.armPara;}else{d.envPrincipal=false;d.armPara=selPara.value;}}   // grava o que a tela mostra
  const retDe=d.envPrincipal?estProdRetDe(d):'';if(d.envPrincipal&&!retDe)return toast('Só setores de produção devolvem ao principal (marque "produção" no armazém em Estoque › configurar)');
  const ids=estProdIdsPermitidos();if(ids&&(!ids.includes(d.armDe)||!ids.includes(d.armPara)))return toast('Você só registra produção nos seus setores: escolha a origem e o destino de novo');
  const fora=prodForaMedia(sub,qtd);   // #127: fora da média pede a confirmação do Flow mais abaixo (no lugar deste confirm)
  if(!fora&&opQtdAviso(sub,qtd)&&!confirm('Quantidade fora do comum: '+estQReqBase(qtd,sub)+' ('+fmtN(qtd/((+sub.rendimento)||1),0)+' receitas). Registrar assim mesmo?'))return;
  const comps=d.comps.filter(c=>c.insumoId&&c.q>0);if(!comps.length)return toast('Informe os ingredientes consumidos');
  const extra={forn:d.forn||'',esperado:estProdEsperado(sub,d.forn)};const piso=estProdPiso(sub,comps);
  if(piso&&qtd<piso.piso){const motivo=(($('#pr_motivo')||{}).value||'').trim();if(!motivo)return toast('Produção abaixo do mínimo: informe o motivo');
    const chk=$('#pr_aprovo');const aprovador=chk?(chk.checked?(quemSou()||'responsável'):''):((($('#pr_aprovador')||{}).value||'').trim());if(!aprovador)return toast(chk?'Marque a aprovação para concluir':'Informe quem aprovou esta produção');
    Object.assign(extra,{abaixoMin:true,piso:piso.piso,minimo:piso.minimo,motivo,aprovadoPor:aprovador,por:quemSou()});}
  if(fora&&confirmado!==true){prodMediaAviso(sub,qtd);   // etapa 2: a janela repete o número; Voltar não grava e devolve ao campo
    uxConfirma({titulo:'Confirme a quantidade',aviso:true,semFundo:true,texto:`Você vai registrar ${prodForaMediaTxt(sub,qtd,fora)} de <b>${esc(sub.nome)}</b>.<br><br>A quantidade está certa?`,sim:'Sim, a quantidade está certa',nao:'Voltar e corrigir'},
      ()=>estProducaoSalvar(true),()=>{const el=$('#pr_porc')||$('#pr_qtd');if(el){el.focus();try{el.select();}catch(e){}}});
    const c=$('#uxConfirm');if(c)c.classList.add('pr-conf');return;}
  const p=estProduzir(Object.assign({subId:sub.id,qtd,data:d.data,armDe:d.armDe,armPara:d.armPara,comps,obs:(($('#pr_obs')||{}).value||'').trim()},extra));if(!p)return toast('Não foi possível registrar');
  if(d.opId!=null&&d.opItem!=null)opRegistrar(d.opId,d.opItem,p);
  let retOk=false;if(retDe&&d.armPara===retDe&&p.qtd>0){const r={id:uid(),data:d.data||hojeISO(),de:retDe,itens:[{insumoId:sub.id,qEnv:estR(p.qtd,3)}],obs:'Produção de '+fmtDataBR(d.data||hojeISO()),por:quemSou(),criadoEm:new Date().toISOString(),status:'pendente',prodId:p.id};estRetornos().push(r);retOk=true;
    notificar({perm:'retorno_aceitar'},'Retorno ao principal para conferir: '+estArmNome(r.de),sub.nome+' '+estQ(p.qtd,uSym(sub.uni))+' · enviado por '+r.por,{rota:'estoque',tab:'requisicoes'});}
  if(p.abaixoMin){notificar({admin:true},'Produção abaixo do mínimo: '+sub.nome,estQ(p.qtd,uSym(sub.uni))+' (piso '+estQ(p.piso,uSym(sub.uni))+') · '+p.motivo+' · aprovado por '+p.aprovadoPor,{rota:'estoque',tab:'producao'});}
  estProdDraft=null;rascLimpar('prod');save();closeModal();estoqueTab='producao';viewEstoque();toast(estQ(p.qtd,uSym(sub.uni))+(prepPorcao(sub)?' ('+prepPorcaoTxt(sub,p.qtd)+')':'')+' de '+sub.nome+' produzido(s) · custo '+fmtBRL(p.custoUn)+'/'+uSym(sub.uni)+(p.abaixoMin?' · ABAIXO DO MÍNIMO, aprovado por '+p.aprovadoPor:'')+(retOk?' · enviado ao principal, aguardando o estoquista aceitar':''),(p.abaixoMin||retOk)?6000:3000);}
function estProducaoVer(id){const p=estProducoes().find(x=>x.id===id);if(!p)return;const s=DB.insumos[p.subId]||{nome:'(removido)',uni:'un'};
  modal(`<div class="modal-head"><h3>Produção de ${fmtDataBR(p.data)} · ${esc(s.nome)}</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="scroll-x"><table><thead><tr><th>Ingrediente</th><th class="num">Qtd</th><th class="num">Custo un.</th><th class="num">Valor</th></tr></thead><tbody>${p.comps.map(c=>{const i=DB.insumos[c.insumoId]||{nome:'?',uni:''};return `<tr><td>${esc(i.nome)}</td><td class="num">${estQ(c.q,uSym(i.uni))}</td><td class="num">${fmtBRL(c.custo)}</td><td class="num">${fmtBRL(c.valor)}</td></tr>`;}).join('')}</tbody><tfoot><tr style="font-weight:700;border-top:2px solid var(--navy)"><td colspan="3">Produzido ${estQ(p.qtd,uSym(s.uni))} · custo por ${uSym(s.uni)} ${fmtBRL(p.custoUn)}</td><td class="num">${fmtBRL(p.custoTotal)}</td></tr></tfoot></table></div>${p.obs?`<div class="gp-mini" style="margin-top:8px">${esc(p.obs)}</div>`:''}${p.forn?`<div class="gp-mini" style="margin-top:4px">Fornecedor do bruto: ${esc(p.forn)} · esperado ${estQ(p.esperado||0,uSym(s.uni))}</div>`:''}${p.abaixoMin?`<div class="alert alert-amber" style="margin-top:8px">${icoWarn}<div><b>Abaixo do mínimo aceito</b> (piso ${estQ(p.piso,uSym(s.uni))}). Motivo: ${esc(p.motivo||'')}. Aprovado por <b>${esc(p.aprovadoPor||'')}</b>${p.por?' · registrado por '+esc(p.por):''}.</div></div>`:''}
  </div><div class="modal-foot"><button class="btn btn-ghost" style="color:var(--red);margin-right:auto" onclick="estProducaoDel('${id}')">Desfazer produção</button><button class="btn btn-primary" onclick="closeModal()">Fechar</button></div>`,true);}

/* ----- aba Requisições (lista interna para a cozinha: previsão de vendas → itens a separar → transferência) ----- */
const REQ_TURNOS=[['dia','Dia inteiro'],['manha','Manhã'],['tarde','Tarde'],['noite','Noite']];
/* Fluxo: aberta (rascunho do chefe) → solicitada → separando → pronta → retirada. 'separada' é o nome antigo de retirada. */
const REQ_STATUS={aberta:['Rascunho','tag-gray'],solicitada:['Solicitada','tag-amber'],separando:['Em separação','tag-navy'],pronta:['Pronta para retirada','tag-green'],retirada:['Retirada','tag-gray'],separada:['Retirada','tag-gray'],cancelada:['Cancelada','tag-red']};
function estReqStatusTag(r){const S=REQ_STATUS[r.status]||REQ_STATUS.aberta;return `<span class="tag ${S[1]}">${S[0]}</span>`;}
function estReqEditavel(r){return !!r&&(r.status==='aberta'||!r.status);}
function estReqEmFila(r){return ['solicitada','separando','pronta'].includes(r.status);}
function estReqConcluida(r){return r.status==='retirada'||r.status==='separada';}
function estReqHoras(iso){return iso?(Date.now()-new Date(iso).getTime())/3600000:0;}
function estReqTetoDe(ins,arm){const t=ins&&ins.reqTeto&&ins.reqTeto[arm];return +t>0?+t:0;}
function estReqTeto(insId,arm,v){const ins=DB.insumos[insId];if(!ins)return;ins.reqTeto=ins.reqTeto||{};const n=parseFloat(v)||0;if(n>0)ins.reqTeto[arm]=n;else delete ins.reqTeto[arm];save();}
function estReqAcimaTeto(r){return (r.itens||[]).filter(x=>{const i=DB.insumos[x.insumoId];const t=estReqTetoDe(i,r.para);return t>0&&+x.qtd>t;});}
function estReqEnviar(id){const r=estRequisicoes().find(x=>x.id===id);if(!r||!estReqEditavel(r))return;if(!pode('req_criar'))return toast('Seu acesso não permite enviar requisição');if(!estReqMinha(r)||!estReqDestinoOk(r.para))return toast('Você só requisita para o seu setor');
  const itens=(r.itens||[]).filter(x=>+x.qtd>0);if(!itens.length)return toast('Gere a lista ou adicione itens antes de enviar');
  const acima=estReqAcimaTeto(r);for(const x of acima){const i=DB.insumos[x.insumoId];if(x.justif)continue;const j=prompt(i.nome+': pedido de '+estQReq(x.qtd,i)+' passa do teto de '+estQReq(estReqTetoDe(i,r.para),i)+' para '+estArmNome(r.para)+'.\n\nJustifique (obrigatório):');if(!j||!j.trim())return toast('Sem justificativa o item acima do teto não pode ser enviado. Reduza a quantidade ou justifique.');x.justif=j.trim();}
  r.status='solicitada';r.enviadaEm=new Date().toISOString();r.por=r.por||quemSou();
  notificar({perm:'req_separar'},'Requisição nova: '+estArmNome(r.para),itens.length+' item(ns) · '+fmtDataBR(r.data)+' · pedido por '+(r.por||'')+(acima.length?' · '+acima.length+' acima do teto':''),{rota:'estoque',tab:'requisicoes',reqId:r.id});
  if(acima.length)notificar({admin:true},'Requisição acima do teto: '+estArmNome(r.para),acima.map(x=>(DB.insumos[x.insumoId]||{}).nome+' ('+x.justif+')').join(' · '),{rota:'estoque',tab:'requisicoes',reqId:r.id});
  save();viewEstoque();toast('Requisição enviada ao estoque');}
function estReqIniciar(id){const r=estRequisicoes().find(x=>x.id===id);if(!r||r.status!=='solicitada')return;if(!pode('req_separar'))return toast('Só o estoquista separa');r.status='separando';r.separandoEm=new Date().toISOString();r.separadoPor=quemSou();save();viewEstoque();}
function estReqPronta(id){const r=estRequisicoes().find(x=>x.id===id);if(!r||!['solicitada','separando'].includes(r.status))return;if(!pode('req_separar'))return toast('Só o estoquista separa');
  r.status='pronta';r.prontaEm=new Date().toISOString();r.separadoPor=r.separadoPor||quemSou();
  notificar({setor:r.para},'Requisição pronta para retirada: '+estArmNome(r.para),(r.itens||[]).filter(x=>+x.qtd>0).length+' item(ns) separados por '+(r.separadoPor||''),{rota:'estoque',tab:'requisicoes',reqId:r.id});
  save();viewEstoque();toast('Marcada como pronta · o setor foi avisado');}
function estReqCancelar(id){const r=estRequisicoes().find(x=>x.id===id);if(!r||estReqConcluida(r)||r.status==='cancelada')return;
  const minha=setorPermitido(r.para)&&pode('req_criar');if(!(minha||pode('req_separar')))return toast('Sem permissão para cancelar');
  const m=prompt('Motivo do cancelamento:');if(m==null)return;r.status='cancelada';r.canceladaEm=new Date().toISOString();r.canceladaPor=quemSou();r.motivoCancel=(m||'').trim();
  if(!minha)notificar({setor:r.para},'Requisição cancelada: '+estArmNome(r.para),r.motivoCancel||'',{rota:'estoque',tab:'requisicoes',reqId:r.id});save();viewEstoque();}
/* conclusão: o estoquista informa o que entregou de fato; só aqui o saldo sai do principal e entra no setor */
function estReqConcluirModal(id){const r=estRequisicoes().find(x=>x.id===id);if(!r||estReqConcluida(r)||r.status==='cancelada')return;if(!pode('req_separar'))return toast('Só o estoquista conclui a separação');
  const itens=(r.itens||[]).filter(x=>+x.qtd>0);if(!itens.length)return toast('Nenhum item com quantidade');
  modal(`<div class="modal-head"><h3>Concluir retirada · ${esc(estArmNome(r.para))}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body"><div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Informe a quantidade <b>efetivamente entregue</b> de cada item. Se separou menos do que foi pedido, diga o motivo. O saldo sai de ${esc(estArmNome(r.de))} e entra em ${esc(estArmNome(r.para))} só agora, com o que foi entregue.</div>
    <div style="display:grid;grid-template-columns:1fr 90px 110px 1fr;gap:8px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;padding:0 2px 4px"><span>Produto</span><span style="text-align:right">Pedido</span><span style="text-align:right">Entregue</span><span>Motivo se menor</span></div>
    <div style="max-height:52vh;overflow:auto">${itens.map(x=>{const i=DB.insumos[x.insumoId]||{nome:'?',uni:''};const s=estSaldoArm(i,r.de);return `<div style="display:grid;grid-template-columns:1fr 90px 110px 1fr;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line)">
      <div style="min-width:0"><div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.nome)}</div><div class="gp-mini">em ${esc(estArmNome(r.de))}: <span style="color:${s<+x.qtd?'var(--red)':'inherit'}">${estQReq(s,i)}</span></div></div>
      <div style="text-align:right;font-size:12.5px">${estQReq(x.qtd,i)}</div>
      <input class="input" type="number" step="0.001" min="0" inputmode="decimal" id="rc_q_${x.insumoId}" value="${x.qtd}" style="text-align:right;padding:6px 8px" oninput="const m=document.getElementById('rc_m_${x.insumoId}');m.style.visibility=(+this.value<${+x.qtd})?'visible':'hidden'">
      <input class="input" id="rc_m_${x.insumoId}" placeholder="Ex.: faltou no estoque" style="padding:6px 8px;visibility:hidden">
    </div>`;}).join('')}</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="estReqConcluir('${r.id}')">✓ Concluir retirada</button></div>`,true,true);}
function estReqConcluir(id){const r=estRequisicoes().find(x=>x.id===id);if(!r||estReqConcluida(r))return;if(!pode('req_separar'))return;
  const itens=(r.itens||[]).filter(x=>+x.qtd>0);const transf=[];let menos=0;
  if(estNegBarra(r.de,itens.map(x=>{const el=document.getElementById('rc_q_'+x.insumoId);return {insumoId:x.insumoId,q:el?(parseFloat(el.value)||0):+x.qtd};})))return;   // antes de gravar o entregue
  for(const x of itens){const el=document.getElementById('rc_q_'+x.insumoId);const q=el?(parseFloat(el.value)||0):+x.qtd;const mEl=document.getElementById('rc_m_'+x.insumoId);const mot=mEl?(mEl.value||'').trim():'';
    if(q<+x.qtd&&!mot)return toast('Informe o motivo de '+((DB.insumos[x.insumoId]||{}).nome||'item')+' ter sido entregue a menos');
    x.entregue=estR(q,3);x.motivoEntrega=q<+x.qtd?mot:'';if(q<+x.qtd)menos++;if(q>0)transf.push({insumoId:x.insumoId,q});}
  let t=null;if(transf.length){t=estTransferir(r.data,r.de,r.para,transf,'Requisição '+(REQ_TURNOS.find(x=>x[0]===r.turno)||['','dia'])[1].toLowerCase(),{origem:'requisicao',reqId:r.id});if(!t)return toast('Não foi possível transferir');}
  r.status='retirada';r.retiradaEm=new Date().toISOString();r.concluidoPor=quemSou();r.transfId=t?t.id:'';
  notificar({setor:r.para},'Requisição concluída: '+estArmNome(r.para),transf.length+' item(ns) entregues'+(menos?' · '+menos+' com quantidade menor':''),{rota:'estoque',tab:'requisicoes',reqId:r.id});
  save();closeModal();viewEstoque();toast('Retirada concluída · '+transf.length+' item(ns) transferidos'+(menos?' · '+menos+' entregue(s) a menos':''));}
function estReqConfirmar(id){estReqConcluirModal(id);}
let estReqSel=null;
function estReqDestinoPadrao(){const c=estCfg();if(c.armVendas!==EST_ARM_PRINCIPAL)return c.armVendas;const a=estArmazens().find(x=>x.id!==EST_ARM_PRINCIPAL);return a?a.id:'';}
function estRequisicoesHTML(){if(estReqSel){const r=estRequisicoes().find(x=>x.id===estReqSel);if(estReqMinha(r))return estReqEditorHTML(r);estReqSel=null;}
  const todas=estRequisicoes().filter(r=>pode('req_separar')||setorPermitido(r.para));const multi=estMultiArm();const separa=pode('req_separar');
  const fila=todas.filter(estReqEmFila).sort((a,b)=>(a.enviadaEm||a.criadoEm||'').localeCompare(b.enviadaEm||b.criadoEm||''));
  const outras=todas.filter(r=>!estReqEmFila(r)).sort((a,b)=>((b.data||'')+(b.criadoEm||'')).localeCompare((a.data||'')+(a.criadoEm||'')));
  const linha=r=>{const n=(r.itens||[]).filter(x=>+x.qtd>0).length;const h=estReqHoras(r.prontaEm);const parada=r.status==='pronta'&&h>=4;const acima=estReqAcimaTeto(r).length;
    return `<tr style="cursor:pointer;${parada?'background:#FFF6E5':''}" onclick="estReqAbrir('${r.id}')"><td><b>${esc(estArmNome(r.para))}</b><div class="gp-mini">${esc((REQ_TURNOS.find(t=>t[0]===r.turno)||['','Dia inteiro'])[1])} · ${fmtDataBR(r.data)}</div></td><td data-l="Quem pediu" style="font-size:12.5px">${esc(r.por||'—')}</td><td data-l="Enviada" data-ord-v="${esc(r.enviadaEm||'')}" style="font-size:12.5px">${r.enviadaEm?notifQuando(r.enviadaEm):'<span style="color:var(--soft)">rascunho</span>'}</td><td data-l="Itens" class="num">${n}${acima?` <span class="tag tag-amber" style="font-size:9.5px;padding:0 6px" title="${acima} item(ns) acima do teto, com justificativa">teto</span>`:''}</td><td data-l="Situação">${estReqStatusTag(r)}${parada?`<div class="gp-mini" style="color:var(--amber);font-weight:600">pronta há ${Math.round(h)} h</div>`:''}</td><td data-l="${r.obs?'Obs.':''}" style="font-size:12px;color:var(--muted)">${esc(r.obs||'')}</td><td data-l=""><div class="row-actions">${r.status==='solicitada'&&separa?`<button class="btn btn-ghost btn-sm" style="padding:3px 8px" onclick="event.stopPropagation();estReqIniciar('${r.id}')">Separar</button>`:''}${['solicitada','separando'].includes(r.status)&&separa?`<button class="btn btn-ghost btn-sm" style="padding:3px 8px" onclick="event.stopPropagation();estReqPronta('${r.id}')">Pronta</button>`:''}${estReqEmFila(r)&&separa?`<button class="btn btn-primary btn-sm" style="padding:3px 8px" onclick="event.stopPropagation();estReqConcluirModal('${r.id}')">Concluir</button>`:''}<button class="icon-btn" title="Abrir" onclick="event.stopPropagation();estReqAbrir('${r.id}')">${icoEdit}</button>${!estReqEmFila(r)?`<button class="icon-btn del" title="Excluir" onclick="event.stopPropagation();estReqDel('${r.id}')">${icoTrash}</button>`:''}</div></td></tr>`;};
  const cab=`<thead><tr><th>Setor</th><th>Quem pediu</th><th>Enviada</th><th class="num">Itens</th><th>Situação</th><th>Obs.</th><th></th></tr></thead>`;
  return `${estTabsHTML()}${estRetornosHTML()}<div class="card card-pad">
    <div class="section-head"><div><div class="ttl">${separa?'Fila de requisições':'Minhas requisições'}</div><div class="desc">${separa?'Em ordem de chegada. Separe, marque como pronta (o setor é avisado) e conclua informando o que entregou: só aí o saldo sai do principal.':'Monte a requisição, envie e acompanhe. Quando ficar pronta, você recebe o aviso no sino e vai buscar no estoque.'}</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${multi&&pode('req_criar')?`<button class="btn btn-primary btn-sm" onclick="estReqNova()">${icoPlus} Nova requisição</button>`:''}</div></div>
    ${multi?'':`<div class="alert alert-amber" style="margin-bottom:10px">${icoWarn}<div>A requisição transfere itens do estoque principal para um setor (a cozinha, o bar…). <a class="gp-link" onclick="estArmCozinhaRapido()">Criar o armazém "Cozinha" agora</a> ou <a class="gp-link" onclick="estCfgModal()">configurar</a>.</div></div>`}
    ${fila.length?`<div class="scroll-x"><table class="tc">${cab}<tbody>${fila.map(linha).join('')}</tbody></table></div>`:`<div style="font-size:13px;color:var(--soft);padding:10px 0">Nenhuma requisição em andamento.${multi&&pode('req_criar')?' Clique em "Nova requisição": a previsão pode vir da média de vendas do mesmo dia da semana.':''}</div>`}
  </div>
  ${outras.length?`<div class="card card-pad" style="margin-top:14px"><div class="ttl" style="margin-bottom:8px">Rascunhos e histórico</div><div class="scroll-x"><table class="tc">${cab}<tbody>${outras.slice(0,60).map(linha).join('')}</tbody></table></div></div>`:''}`;}
function estArmCozinhaRapido(){const arms=estArmazens();if(arms.some(a=>a.id==='cozinha'))return toast('Já existe');arms.push({id:'cozinha',nome:'Cozinha'});estCfg().armVendas='cozinha';save();viewEstoque();toast('Armazém "Cozinha" criado. As vendas passam a baixar dele.');}
function estReqSetoresDestino(){const s=meusSetores();return setoresSemPrincipal().filter(a=>!s||s.includes(a.id));}
/* chefe de setor (sem a separação) só requisita para os setores dele, também pelas funções diretas */
function estReqDestinoOk(arm){return !meusSetores()||pode('req_separar')||estReqSetoresDestino().some(a=>a.id===arm);}
function estReqMinha(r){return !!r&&(pode('req_separar')||setorPermitido(r.para));}
function estReqNova(){if(!pode('req_criar'))return toast('Seu acesso não permite criar requisição');
  const dest=estReqSetoresDestino();const para=dest.length?(dest.some(a=>a.id===estReqDestinoPadrao())?estReqDestinoPadrao():dest[0].id):estReqDestinoPadrao();if(!para||!estReqDestinoOk(para))return toast(meusSetores()?'Você não tem setor vinculado para requisitar':'Crie um segundo armazém primeiro');
  const r={id:uid(),data:hojeISO(),turno:'dia',de:EST_ARM_PRINCIPAL,para,status:'aberta',pratos:[],itens:[],obs:'',criadoEm:new Date().toISOString(),transfId:'',por:quemSou()};
  estRequisicoes().push(r);estReqSel=r.id;estoqueTab='requisicoes';save();viewEstoque();}
function estReqAbrir(id){estReqSel=id;estoqueTab='requisicoes';viewEstoque();}
function estReqDel(id){const r=estRequisicoes().find(x=>x.id===id);if(!r)return;if(estReqEmFila(r))return toast('Requisição em andamento: cancele em vez de excluir');
  if(estReqConcluida(r)&&!pode('req_separar'))return toast('Requisição concluída só o estoque exclui');
  if(estReqConcluida(r)&&!confirm('Esta requisição já virou transferência. Excluir a requisição mantém a transferência no estoque. Continuar?'))return;
  if(!estReqConcluida(r)&&!confirm('Excluir esta requisição?'))return;DB.requisicoes=estRequisicoes().filter(x=>x.id!==id);if(estReqSel===id)estReqSel=null;save();viewEstoque();}
/* quantidade prática para separar: embalagem inteira quando o produto é comprado em embalagem, lote da cozinha quando
   cadastrado, senão arredonda para cima em passos que dá para pesar (10 g, 50 g, 0,1 kg…). Nunca manda "0,002 kg". */
function estReqArredonda(q,ins){q=+q||0;if(!(q>0)||!ins)return 0;
  if(+ins.reqLote>0)return estR(Math.ceil(q/ins.reqLote-1e-9)*ins.reqLote,3);
  const emb=insEmb(ins);if(emb&&emb.qtd>0)return estR(Math.ceil(q/emb.qtd-1e-9)*emb.qtd,3);
  const b=BASE[ins.uni];const tb=TO_BASE[ins.uni]||1;const qb=q*tb;   // em g / ml / un
  if(b==='un')return Math.ceil(q-1e-9);
  let passo=qb<100?10:qb<1000?50:qb<5000?100:500;   // g ou ml
  return estR(Math.ceil(qb/passo-1e-9)*passo/tb,3);}
/* texto amigável: 69 g em vez de 0,069 kg; 1 maço (12 un); 2 pacotes (800 g) */
function estQReq(q,ins){if(estEhPorc(ins))return estQP(ins,q);return estQReqOrig(q,ins);}
function estQReqOrig(q,ins){q=+q||0;if(!ins)return estQ(q);const u=ins.uni;const emb=insEmb(ins);
  const simples=v=>(u==='kg'&&v>0&&v<1)?estQ(estR(v*1000,1),'g'):(u==='L'&&v>0&&v<1)?estQ(estR(v*1000,0),'ml'):estQ(v,uSym(u));
  if(emb&&emb.qtd>0&&q>0){const n=q/emb.qtd;if(Math.abs(n-Math.round(n))<1e-6){const k=Math.round(n);return k+' '+esc(emb.nome)+(k>1&&!/s$/.test(emb.nome)?'s':'')+' ('+simples(q)+')';}}
  const pw=prepUnPesoTxt(ins,q);if(pw)return simples(q)+pw;
  return simples(q);}
function estReqDiaSemana(d){return new Date(d+'T12:00:00').getDay();}
/* média de vendas por prato no mesmo dia da semana nas últimas N semanas, a partir das baixas registradas */
function estReqMediaVendas(data,semanas){semanas=semanas||4;const dow=estReqDiaSemana(data);const de=diasSoma(data,-7*semanas);const acc={};const dias=new Set();
  estBaixas().forEach(b=>{if(!b.data||b.data<de||b.data>=data||estReqDiaSemana(b.data)!==dow)return;dias.add(b.data);(b.itens||[]).forEach(x=>{acc[x.fichaId]=(acc[x.fichaId]||0)+(+x.qtd||0);});});
  const n=dias.size;if(!n)return null;const out={};Object.entries(acc).forEach(([id,q])=>{out[id]=Math.round(q/n);});return {media:out,dias:n};}
function estReqEditorHTML(r){const fichas=fichasVendaveis().filter(f=>estReqNoSetor(f.id,r.para)).sort((a,b)=>(a.cat||'').localeCompare(b.cat||'')||a.nome.localeCompare(b.nome));const mob=ehMobile();const fechada=!estReqEditavel(r);const concl=estReqConcluida(r);const separa=pode('req_separar');
  const prev={};(r.pratos||[]).forEach(([id,q])=>{prev[id]=q;});const totPratos=estReqPratosDoSetor(r).reduce((s,[k,q])=>s+(/^(prep|ins):/.test(String(k))?0:(+q||0)),0);
  const itens=(r.itens||[]);const nSep=itens.filter(x=>+x.qtd>0).length;const custo=itens.reduce((s,x)=>{const i=DB.insumos[x.insumoId];return s+(i?estCustoAtual(i)*(+x.qtd||0):0);},0);
  const passo=r.status==='solicitada'?'Enviada ao estoque, aguardando separação.':r.status==='separando'?'O estoque está separando.':r.status==='pronta'?'Pronta: o setor pode buscar no estoque.':concl?'Retirada em '+fmtDataBR((r.retiradaEm||'').slice(0,10)||r.data)+(r.concluidoPor?' · concluída por '+esc(r.concluidoPor):'')+'.':r.status==='cancelada'?'Cancelada'+(r.motivoCancel?': '+esc(r.motivoCancel):'')+'.':'1) Preencha a previsão de pratos. 2) Gere a lista. 3) Ajuste e envie ao estoque.';
  const acoes=[`<button class="btn btn-ghost btn-sm" onclick="estReqSel=null;viewEstoque()">← Voltar</button>`,nSep?`<button class="btn btn-ghost btn-sm" onclick="estReqImprimir('${r.id}')">🖨️ Imprimir</button>`:''];
  if(estReqEditavel(r)&&pode('req_criar'))acoes.push(`<button class="btn btn-primary btn-sm" ${nSep?'':'disabled'} onclick="estReqEnviar('${r.id}')">📨 Enviar ao estoque (${nSep})</button>`);
  if(r.status==='solicitada'&&separa)acoes.push(`<button class="btn btn-ghost btn-sm" onclick="estReqIniciar('${r.id}')">Iniciar separação</button>`);
  if(['solicitada','separando'].includes(r.status)&&separa)acoes.push(`<button class="btn btn-ghost btn-sm" onclick="estReqPronta('${r.id}')">✓ Pronta para retirada</button>`);
  if(estReqEmFila(r)&&separa)acoes.push(`<button class="btn btn-primary btn-sm" onclick="estReqConcluirModal('${r.id}')">✓ Concluir retirada</button>`);
  if(!concl&&r.status!=='cancelada'&&r.status!=='aberta'&&(separa||(pode('req_criar')&&setorPermitido(r.para))))acoes.push(`<button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="estReqCancelar('${r.id}')">Cancelar</button>`);
  return `${estTabsHTML()}
  <div class="print-only" style="margin-bottom:14px"><div style="font-family:'Inter',system-ui,sans-serif;font-size:22px;font-weight:700">Requisição para ${esc(estArmNome(r.para))}</div><div style="font-size:13px;color:#555">${(DB.conta&&DB.conta.restaurante)||'Restaurante'} · ${fmtDataBR(r.data)} · ${esc((REQ_TURNOS.find(t=>t[0]===r.turno)||['','Dia inteiro'])[1])}${r.obs?' · '+esc(r.obs):''}</div></div>
  <div class="card card-pad no-print" style="margin-bottom:12px">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Requisição de ${fmtDataBR(r.data)} ${estReqStatusTag(r)}</div><div class="desc">${passo}${r.por?' · pedido por <b>'+esc(r.por)+'</b>':''}${r.enviadaEm?' · enviada '+notifQuando(r.enviadaEm):''}</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${acoes.filter(Boolean).join('')}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="margin:0"><label>Data</label><input type="date" class="input" value="${r.data}" ${fechada?'disabled':''} onchange="estReqSet('${r.id}','data',this.value)"></div>
      <div class="field" style="margin:0"><label>Turno</label><select class="input" ${fechada?'disabled':''} onchange="estReqSet('${r.id}','turno',this.value)">${REQ_TURNOS.map(([v,l])=>`<option value="${v}" ${r.turno===v?'selected':''}>${l}</option>`).join('')}</select></div>
      <div class="field" style="margin:0"><label>De</label>${meusSetores()&&!pode('req_separar')?`<select class="input" id="rq_de" disabled><option value="${esc(r.de)}">${esc(estArmNome(r.de))}</option></select>`:estArmSelect('rq_de',r.de,`${fechada?'disabled':''} onchange="estReqSet('${r.id}','de',this.value)"`)}</div>
      <div class="field" style="margin:0"><label>Para</label><select class="input" id="rq_para" ${fechada?'disabled':''} onchange="estReqSet('${r.id}','para',this.value)">${(meusSetores()&&!pode('req_separar')?estReqSetoresDestino():estArmazens()).map(a=>`<option value="${esc(a.id)}" ${a.id===r.para?'selected':''}>${esc(a.nome)}</option>`).join('')}</select></div>
      <div class="field" style="margin:0;flex:1 1 200px"><label>Observação</label><input class="input" value="${esc(r.obs||'')}" ${fechada?'disabled':''} placeholder="Ex.: evento à noite, 40 pessoas" onchange="estReqSet('${r.id}','obs',this.value)"></div>
    </div>
  </div>
  <div style="display:grid;grid-template-columns:${window.innerWidth<1240?'minmax(0,1fr)':'minmax(0,1fr) minmax(0,1.6fr)'};gap:12px;align-items:start">
    <div class="card card-pad no-print" style="padding:14px 16px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px"><div style="font-weight:700">1. Previsão de pratos e preparados <span class="gp-mini">${totPratos} no total${estReqSetorFiltra(r.para)?' · só de '+esc(estArmNome(r.para)):''}</span></div>${fechada?'':`<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" style="${mob?'':'padding:4px 9px;min-height:0;'}font-size:12px" title="Média das vendas registradas no mesmo dia da semana, últimas 4 semanas" onclick="estReqPreencherMedia('${r.id}')">Média do dia da semana</button><button class="btn btn-ghost btn-sm" style="${mob?'':'padding:4px 9px;min-height:0;'}font-size:12px" title="Copia a previsão da última requisição do mesmo dia da semana" onclick="estReqCopiarUltima('${r.id}')">Repetir a última</button></div>`}</div>
      ${estReqMargemHTML(r,fechada)}
      <input class="input" placeholder="🔎 Filtrar prato, preparado ou insumo" style="margin-bottom:6px;padding:7px 10px;font-size:13px" oninput="filtrarLinhas(this,'#rq_pratos')">
      <div id="rq_pratos" style="max-height:${mob?'40vh':'56vh'};overflow:auto"><table style="width:100%">${(function(){let last=null;return fichas.map(f=>{const cab=f.cat!==last?`<tr><td colspan="2" style="padding:8px 0 2px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--gold);font-weight:700;border:0">${esc(f.cat||'Sem categoria')}</td></tr>`:'';last=f.cat;
        return cab+`<tr><td style="padding:3px 0;border-top:1px solid var(--line);font-size:13px">${esc(f.nome)}${f.codPdv?` <span class="gp-mini">${esc(f.codPdv)}</span>`:''}</td><td style="padding:3px 0;border-top:1px solid var(--line);width:84px;text-align:right"><input class="input" type="number" min="0" step="1" inputmode="numeric" value="${prev[f.id]||''}" ${fechada?'disabled':''} placeholder="0" style="width:76px;text-align:right;padding:5px 8px" onchange="estReqPrato('${r.id}','${f.id}',this.value)"></td></tr>`;}).join('')+estReqPrepsHTML(r,prev,fechada)+estReqInsHTML(r,prev,fechada);})()}</table></div>
      ${fechada?'':`<button class="btn btn-primary" style="width:100%;margin-top:10px;justify-content:center" onclick="estReqGerar('${r.id}')">2. Gerar lista de itens →</button>`}
    </div>
    <div class="card card-pad" style="padding:14px 16px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px"><div style="font-weight:700">${fechada?'Itens separados':'3. Itens a separar'} <span class="gp-mini">${nSep} item(ns) · ${fmtBRL(custo)}</span></div>${fechada?'':`<a class="gp-link" style="font-size:12px" onclick="estReqAddItem('${r.id}')">+ item avulso</a>`}</div>
      ${itens.length>8?`<input class="input no-print" placeholder="🔎 Filtrar item" style="margin-bottom:6px;font-size:13px" oninput="filtrarLinhas(this,'#rq_itens')">`:''}${itens.length?`<div class="scroll-x"><table class="tc rq-tab"><thead><tr><th>Produto</th><th class="num no-print" title="Necessário pela ficha técnica para os pratos previstos">Necessário</th><th class="num no-print" title="Saldo que já está no destino">Já tem</th><th class="num no-print" title="Teto por item para este setor: acima disso o chefe precisa justificar">Teto</th><th class="num">${concl?'Pedido':'Separar'}</th>${concl?'<th class="num">Entregue</th>':''}<th class="print-only">Conferido</th><th class="no-print"></th></tr></thead><tbody id="rq_itens">
        ${(function(){let last=null;return itens.slice().sort((a,b)=>{const ia=DB.insumos[a.insumoId]||{},ib=DB.insumos[b.insumoId]||{};return (ia.cat||'').localeCompare(ib.cat||'')||(ia.nome||'').localeCompare(ib.nome||'');}).map(x=>{const i=DB.insumos[x.insumoId];if(!i)return '';const u=uSym(i.uni);const cab=i.cat!==last?`<tr><td colspan="8" style="padding:8px 13px 2px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--gold);font-weight:700;border:0">${esc(i.cat||'Sem categoria')}</td></tr>`:'';last=i.cat;const sDe=estSaldoArm(i,r.de);
          return cab+`<tr><td><b>${esc(i.nome)}</b>${i.tipo==='preparado'?' <span class="tag tag-gold" style="font-size:10px;padding:0 6px">subproduto</span>':''}${prodNoSetor(i,r.para)?'':' <span class="tag tag-amber" style="font-size:10px;padding:0 6px" title="A subcategoria deste produto não está liberada para '+esc(estArmNome(r.para))+'. Veio da ficha técnica.">fora do setor</span>'}<div class="gp-mini no-print">em ${esc(estArmNome(r.de))}: <span style="color:${sDe<(+x.qtd||0)?'var(--red)':'inherit'}">${estQReq(sDe,i)}</span>${insEmb(i)?' · embalagem de '+estQ(insEmb(i).qtd,u):''}</div>${sDe<=0.0005&&estCompraAtiva(i)?`<div class="gp-mini est-compra-req" style="color:var(--navy);font-weight:600">${UX_SVG(UX_P.box)}${esc(estCompraReqTxt(i))}</div>`:''}</td><td class="num no-print">${estQReq(x.nec,i)}</td><td class="num no-print">${estQReq(x.tem,i)}</td><td class="num no-print">${(function(){const t=estReqTetoDe(i,r.para);const ac=t>0&&+x.qtd>t;return (separa||!MEMBRO_PERMS)?`<input class="input" type="number" step="0.001" min="0" value="${t||''}" placeholder="—" style="width:76px;text-align:right;padding:4px 6px" title="Teto deste produto para ${esc(estArmNome(r.para))}" onchange="estReqTeto('${x.insumoId}','${r.para}',this.value)">`:(t?estQReq(t,i):'<span style=\"color:var(--soft)\">—</span>');})()}${(function(){const t=estReqTetoDe(i,r.para);return t>0&&+x.qtd>t?`<div class="gp-mini" style="color:var(--amber);font-weight:600" title="${esc(x.justif||'')}">acima do teto${x.justif?' · justificado':''}</div>`:'';})()}</td><td class="num">${fechada?`<b>${estQReq(x.qtd,i)}</b>`:`<input class="input no-print" type="number" step="0.001" min="0" inputmode="decimal" value="${estReqQtdVal(x,i)}" style="width:96px;text-align:right;padding:5px 8px" title="${estEhPorc(i)?'Em '+esc(estPorcRot(i,2)):'Na unidade do produto ('+u+')'}" onchange="estReqQtd('${r.id}','${x.insumoId}',estReqQtdIn('${x.insumoId}',this.value))">${estEhPorc(i)?'<div class="gp-mini no-print">'+esc(estPorcRot(i,2))+'</div>':''}<div class="gp-mini no-print" style="text-align:right">${estQReq(x.qtd,i)}</div><span class="print-only"><b>${estQReq(x.qtd,i)}</b></span>`}</td>${concl?`<td class="num">${x.entregue!=null?`<b style="color:${+x.entregue<+x.qtd?'var(--red)':'inherit'}">${estQReq(x.entregue,i)}</b>${x.motivoEntrega?'<div class="gp-mini">'+esc(x.motivoEntrega)+'</div>':''}`:`<b>${estQReq(x.qtd,i)}</b>`}</td>`:''}<td class="print-only" style="width:70px;border-bottom:1px solid #999"></td><td class="no-print">${fechada?'':`<button class="icon-btn del" onclick="estReqRemItem('${r.id}','${x.insumoId}')">${icoX}</button>`}</td></tr>`;}).join('');})()}
      </tbody></table></div>`:`<div style="font-size:13px;color:var(--soft);padding:10px 0">${fechada?'Sem itens.':'Preencha a previsão e clique em "Gerar lista de itens". O Flow explode as fichas até os itens com estoque (subprodutos ou brutos), desconta o que já está em '+esc(estArmNome(r.para))+' e sugere o que separar.'}</div>`}
      ${concl&&r.transfId?`<div class="gp-mini no-print" style="margin-top:8px">Transferência registrada em ${fmtDataBR(r.data)}. Para desfazer, use Movimentações → Transferências.</div>`:''}
    </div>
  </div>`;}
function estReqImprimir(id){const r=estRequisicoes().find(x=>x.id===id);if(!r)return;const itens=(r.itens||[]).filter(x=>+x.qtd>0);if(!itens.length)return toast('Nenhum item com quantidade para imprimir');
  const rest=(DB.conta&&DB.conta.restaurante)||'Restaurante';const turno=(REQ_TURNOS.find(t=>t[0]===r.turno)||['','Dia inteiro'])[1];
  const ord=itens.slice().sort((a,b)=>{const ia=DB.insumos[a.insumoId]||{},ib=DB.insumos[b.insumoId]||{};return (ia.cat||'').localeCompare(ib.cat||'')||(ia.nome||'').localeCompare(ib.nome||'');});
  let body='',last=null;ord.forEach(x=>{const i=DB.insumos[x.insumoId];if(!i)return;if(i.cat!==last){last=i.cat;body+=`<div class="cg">${esc(i.cat||'Sem categoria')}</div>`;}
    body+=`<div class="ci"><span class="ci-n">${esc(i.nome)}${i.tipo==='preparado'?' <small>(porcionado)</small>':''}</span><span class="ci-q">${estQReq(x.qtd,i)}</span><span class="ci-b"></span></div>`;});
  const pratos=estReqPratosDoSetor(r).map(([fid,q])=>{if(String(fid).startsWith('ins:')){const ins=DB.insumos[fid.slice(4)];return ins?esc(ins.nome)+' <b>'+estQReq(q,ins)+'</b>':'';}if(String(fid).startsWith('prep:')){const sp=DB.insumos[fid.slice(5)];return sp?esc(sp.nome)+' <b>'+q+'</b>':'';}const f=DB.fichas[fid];return f?esc(f.nome)+' <b>'+q+'</b>':'';}).filter(Boolean).join(' · ');
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<div class="ct-head"><div><div style="font-size:19px;font-weight:700">${esc(rest)}</div><div style="font-size:13px">Requisição para ${esc(estArmNome(r.para))} · ${fmtDataBR(r.data)} · ${esc(turno)}</div></div><div style="font-size:11.5px;text-align:right;line-height:1.9">Separado por: __________________<br>Conferido por: __________________</div></div>
    <div class="ct-note">Sai de <b>${esc(estArmNome(r.de))}</b> para <b>${esc(estArmNome(r.para))}</b>. ${itens.length} item(ns). Marque a caixa ao separar cada item.${r.obs?' Obs.: '+esc(r.obs):''}</div>
    <div class="count-cols">${body}</div>
    ${pratos?`<div class="ct-note" style="margin-top:10px;border-top:1px solid #ccc;padding-top:6px">Previsão de pratos: ${pratos}</div>`:''}`;
  pa.innerHTML=pgWrap(pa.innerHTML,'ct');document.body.classList.add('print-contagem');
  const fim=()=>{document.body.classList.remove('print-contagem');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,1500);}
function estReqSet(id,k,v){const r=estRequisicoes().find(x=>x.id===id);if(!r||!estReqEditavel(r)||!estReqMinha(r))return;if(k==='para'&&!estReqDestinoOk(v))return toast('Você só requisita para o seu setor');if(k==='de'&&meusSetores()&&!pode('req_separar'))return toast('A origem da requisição é definida pelo estoque');r[k]=v;save();if(k==='de'||k==='para')viewEstoque();}
/* #130: a previsão da Nova requisição mostra só o que é do setor PARA. O vínculo produto ↔ setor é o mesmo de prodNoSetor:
   "Disponível nos setores" do produto, senão a subcategoria em Categorias (setor sem vínculo nenhum vê o que não é de outro setor).
   Prato (ficha) e preparado sem vínculo próprio são do setor que tem a MAIOR PARTE dos ingredientes (empate: dos dois). Assim a
   laranja da guarnição não leva a feijoada para o bar. 's' = do setor, 'n' = de outro setor, '' = nenhum ingrediente tem setor (fica). */
function estReqInsRel(ins,arm,seen){if(!ins)return '';
  if(Array.isArray(ins.setores)&&ins.setores.length)return ins.setores.includes(arm)?'s':'n';
  if(ins.tipo==='preparado'){const l=catSetoresDe(ins.grupo||'CMV',ins.sub||ins.cat||'');if(l.length)return l.includes(arm)?'s':'n';
    seen=seen||new Set();if(seen.has(ins.id))return '';const s2=new Set(seen);s2.add(ins.id);return estReqCompsRel(ins.comps,arm,s2);}
  return prodNoSetor(ins,arm)?'s':'n';}
/* setores pela maioria dos ingredientes: os ids empatados no topo, ou null quando nenhum ingrediente tem setor */
function estReqSetoresDosComps(comps,seen){const n={};let max=0;const arms=setoresSemPrincipal().map(a=>a.id);
  for(const c of (comps||[])){const ins=DB.insumos[c[0]];if(!ins||!(+c[1]>0))continue;arms.forEach(a=>{if(estReqInsRel(ins,a,seen)==='s'){n[a]=(n[a]||0)+1;if(n[a]>max)max=n[a];}});}
  return max?arms.filter(a=>n[a]===max):null;}
function estReqCompsRel(comps,arm,seen){const l=estReqSetoresDosComps(comps,seen);return !l?'':l.includes(arm)?'s':'n';}
/* setores do prato (ficha): o que a ficha disser em f.setores (escolha à mão, issue #144) vale primeiro; sem isso, a regra
   provisória da maioria dos ingredientes. null = sem como saber (o prato aparece em todos). */
function estReqSetoresDaFicha(f){if(!f)return null;if(Array.isArray(f.setores)){const l=f.setores.filter(id=>estArm(id));if(l.length)return l;}return estReqSetoresDosComps(f.comps);}
/* insumo bruto LIGADO ao setor (fora a revenda): só o vínculo explícito (produto ou subcategoria), nunca o "setor sem vínculo vê tudo" */
function estReqInsLigado(ins,arm){if(!ins||ins.tipo==='preparado'||!estEstocavel(ins)||ins.revenda)return false;   // revenda já está na previsão pela ficha espelho

  if(Array.isArray(ins.setores)&&ins.setores.length)return ins.setores.includes(arm);return catSetoresDe(ins.grupo||'CMV',ins.sub||ins.cat||'').includes(arm);}
function estReqSetorFiltra(arm){return !!arm&&arm!==EST_ARM_PRINCIPAL&&estMultiArm();}
/* a linha da previsão (ficha, 'prep:<id>' ou 'ins:<id>') vale para o setor? */
function estReqNoSetor(k,arm){if(!estReqSetorFiltra(arm))return !String(k).startsWith('ins:');k=String(k);
  if(k.startsWith('ins:'))return estReqInsLigado(DB.insumos[k.slice(4)],arm);
  if(k.startsWith('prep:'))return estReqInsRel(DB.insumos[k.slice(5)],arm)!=='n';
  const f=DB.fichas[k];if(!f)return false;const l=estReqSetoresDaFicha(f);return !l||l.includes(arm);}
function estReqPrepsHTML(r,prev,fechada){const todos=Object.values(DB.insumos).filter(i=>i.tipo==='preparado').sort((a,b)=>a.nome.localeCompare(b.nome));
  const est=todos.filter(p=>p.estocavel&&prodNoSetor(p,r.para)&&estReqNoSetor('prep:'+p.id,r.para)),hora=todos.filter(p=>!p.estocavel&&(p.comps||[]).length&&estReqNoSetor('prep:'+p.id,r.para));if(!est.length&&!hora.length)return '';
  const cab=(t,h)=>`<tr><td colspan="2" style="padding:10px 0 2px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--navy);font-weight:700;border:0">${t} <span class="gp-mini" style="text-transform:none;letter-spacing:0;font-weight:400">${h}</span></td></tr>`;
  const lin=sp=>{const pz=prepPorcao(sp);const k='prep:'+sp.id;return `<tr><td style="padding:3px 0;border-top:1px solid var(--line);font-size:13px">${esc(sp.nome)} <span class="gp-mini">${pz?'em '+esc(prepPlural(pz.nome,2))+' de '+estQ(pz.base,bSym(sp.uni)):'em '+uSym(sp.uni)}</span></td><td style="padding:3px 0;border-top:1px solid var(--line);width:84px;text-align:right"><input class="input" type="number" min="0" step="${pz?'1':'0.001'}" inputmode="decimal" value="${prev[k]||''}" ${fechada?'disabled':''} placeholder="0" style="width:76px;text-align:right;padding:5px 8px" onchange="estReqPrato('${r.id}','${k}',this.value)"></td></tr>`;};
  return (est.length?cab('Preparados em estoque','saem prontos do estoque')+est.map(lin).join(''):'')+(hora.length?cab('Preparados feitos na hora','pede os insumos da receita')+hora.map(lin).join(''):'');}
/* o que da previsão vale para o setor PARA de agora (o resto fica guardado: voltar ao setor traz de volta) */
function estReqPratosDoSetor(r){return (r.pratos||[]).filter(p=>estReqNoSetor(p[0],r.para));}
/* insumos brutos ligados ao setor: pede direto, na unidade do produto, sem passar por ficha */
function estReqInsHTML(r,prev,fechada){if(!estReqSetorFiltra(r.para))return '';const L=Object.values(DB.insumos).filter(i=>estReqInsLigado(i,r.para)).sort((a,b)=>(a.cat||'').localeCompare(b.cat||'')||a.nome.localeCompare(b.nome));if(!L.length)return '';
  return `<tr><td colspan="2" style="padding:10px 0 2px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--navy);font-weight:700;border:0">Insumos de ${esc(estArmNome(r.para))} <span class="gp-mini" style="text-transform:none;letter-spacing:0;font-weight:400">pede direto, sem ficha</span></td></tr>`+
    L.map(i=>{const k='ins:'+i.id;return `<tr data-rq-ins="${esc(i.id)}"><td style="padding:3px 0;border-top:1px solid var(--line);font-size:13px">${esc(i.nome)} <span class="gp-mini">em ${uSym(i.uni)}</span></td><td style="padding:3px 0;border-top:1px solid var(--line);width:84px;text-align:right"><input class="input" type="number" min="0" step="0.001" inputmode="decimal" value="${prev[k]||''}" ${fechada?'disabled':''} placeholder="0" style="width:76px;text-align:right;padding:5px 8px" onchange="estReqPrato('${r.id}','${k}',this.value)"></td></tr>`;}).join('');}
function estReqPrato(id,fichaId,v){const r=estRequisicoes().find(x=>x.id===id);if(!r||!estReqEditavel(r))return;const q=/^(prep|ins):/.test(String(fichaId))?(parseFloat(v)||0):(parseInt(v)||0);if(r.mediaBase)delete r.mediaBase[fichaId];r.pratos=(r.pratos||[]).filter(p=>p[0]!==fichaId);if(q>0)r.pratos.push([fichaId,q]);save();}
function estReqPreencherMedia(id){const r=estRequisicoes().find(x=>x.id===id);if(!r)return;const m=estReqMediaVendas(r.data,4);if(!m)return toast('Sem vendas registradas no mesmo dia da semana nas últimas 4 semanas. Registre as vendas em "Baixa por vendas" para o Flow aprender.');
  r.pratos=(r.pratos||[]).filter(p=>/^(prep|ins):/.test(String(p[0])));r.mediaBase=Object.fromEntries(Object.entries(m.media).filter(([,q])=>q>0));r.margem=+r.margem||0;estReqMargemPratos(r);save();viewEstoque();toast('Previsão pela média de '+m.dias+' '+(m.dias>1?'dias':'dia')+' iguais a este'+(r.margem?' · margem de +'+r.margem+'%':''));}
/* margem sobre a média (feriado, evento): sempre calculada a partir da média guardada em r.mediaBase, nunca do valor já aumentado.
   Arredonda o prato para cima. Prato digitado à mão sai da média e a margem não mexe mais nele. */
function estReqComMargem(q,m){return Math.ceil((+q||0)*(1+(+m||0)/100)-1e-9);}
function estReqMargemPratos(r){const base=r.mediaBase||{};const m=+r.margem||0;
  r.pratos=(r.pratos||[]).filter(p=>!Object.prototype.hasOwnProperty.call(base,p[0])).concat(Object.entries(base).map(([f,q])=>[f,estReqComMargem(q,m)]).filter(p=>p[1]>0));}
function estReqMargem(id,v){const r=estRequisicoes().find(x=>x.id===id);if(!r||!estReqEditavel(r)||!r.mediaBase)return;r.margem=Math.max(0,Math.min(100,Math.round(+v||0)));estReqMargemPratos(r);save();viewEstoque();}
function estReqMargemHTML(r,fechada){if(fechada||!r.mediaBase||!Object.keys(r.mediaBase).length)return '';const m=+r.margem||0;
  return `<div class="rq-margem" style="border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:8px">
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span style="font-size:12.5px;font-weight:600">Margem sobre a média</span><b id="rq_margem_v" style="font-size:16px;color:var(--navy)">+${m}%</b></div>
    <input type="range" id="rq_margem" min="0" max="100" step="1" value="${m}" aria-label="Margem sobre a média, em %" style="width:100%;accent-color:var(--navy);margin:8px 0;height:28px;cursor:pointer" oninput="document.getElementById('rq_margem_v').textContent='+'+this.value+'%'" onchange="estReqMargem('${r.id}',this.value)">
    <div style="display:flex;gap:6px;flex-wrap:wrap">${[10,20,30,40,50,60].map(p=>`<button class="btn btn-sm ${m===p?'btn-primary':'btn-ghost'}" data-margem="${p}" style="padding:4px 10px;min-height:0;font-size:12px" onclick="estReqMargem('${r.id}',${m===p?0:p})">+${p}%</button>`).join('')}</div>
    <div class="gp-mini" style="margin-top:6px">Para feriado ou evento: aumenta os pratos que vieram da média, arredondando para cima. Clique de novo no mesmo botão para voltar a 0%.</div></div>`;}
function estReqCopiarUltima(id){const r=estRequisicoes().find(x=>x.id===id);if(!r)return;const dow=estReqDiaSemana(r.data);const ant=estRequisicoes().filter(x=>x.id!==id&&x.para===r.para&&(x.pratos||[]).length&&estReqDiaSemana(x.data)===dow).sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0]||estRequisicoes().filter(x=>x.id!==id&&(x.pratos||[]).length&&estReqDiaSemana(x.data)===dow).sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0]||estRequisicoes().filter(x=>x.id!==id&&(x.pratos||[]).length).sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0];
  if(!ant)return toast('Nenhuma requisição anterior com previsão');r.pratos=JSON.parse(JSON.stringify(ant.pratos));delete r.mediaBase;r.margem=0;save();viewEstoque();toast('Previsão copiada de '+fmtDataBR(ant.data));}
function estReqGerar(id){const r=estRequisicoes().find(x=>x.id===id);if(!r||!estReqEditavel(r))return;const doSetor=estReqPratosDoSetor(r);if(!doSetor.length)return toast('Informe a previsão de ao menos um prato, preparado ou insumo de '+estArmNome(r.para));
  const acc={};doSetor.forEach(([fid,q])=>{if(String(fid).startsWith('ins:')){const ins=DB.insumos[fid.slice(4)];if(ins&&q>0)acc[ins.id]=(acc[ins.id]||0)+(+q);return;}if(String(fid).startsWith('prep:')){const sp=DB.insumos[fid.slice(5)];if(!sp||!(q>0))return;const qu=opQtdUni(sp,q);if(sp.estocavel)acc[sp.id]=(acc[sp.id]||0)+qu;else estReceitaPara(sp,qu).forEach(x=>{acc[x.insumoId]=(acc[x.insumoId]||0)+x.q;});return;}const f=DB.fichas[fid];if(f&&q>0)estExplodir(f,q,acc);});
  const antigos={};(r.itens||[]).forEach(x=>{antigos[x.insumoId]=x;});const itens=[];
  let foraSetor=0;Object.entries(acc).forEach(([insumoId,nec])=>{const ins=DB.insumos[insumoId];if(!ins)return;if(!prodNoSetor(ins,r.para)){foraSetor++;return;}const tem=Math.max(0,estSaldoArm(ins,r.para));
    // ponto de reposição: só pede quando o que fica na cozinha depois do uso cai abaixo do mínimo cadastrado
    const falta=Math.max(0,estR(nec+(+ins.reqMin||0)-tem,3));const sug=estReqArredonda(falta,ins);const a=antigos[insumoId];
    itens.push({insumoId,nec:estR(nec,3),tem:estR(tem,3),qtd:(a&&a.manual)?a.qtd:sug,manual:!!(a&&a.manual)});});
  (r.itens||[]).forEach(x=>{if(x.avulso&&!acc[x.insumoId])itens.push(x);});
  r.itens=itens;save();viewEstoque();toast(itens.filter(x=>x.qtd>0).length+' item(ns) para separar'+(foraSetor?' · '+foraSetor+' ignorado(s) por não estarem liberados para '+estArmNome(r.para):''),foraSetor?5000:3000);}
function estReqQtd(id,insumoId,v){const r=estRequisicoes().find(x=>x.id===id);if(!r||!estReqEditavel(r))return;const it=(r.itens||[]).find(x=>x.insumoId===insumoId);if(!it)return;it.qtd=parseFloat(v)||0;it.manual=true;save();}
function estReqRemItem(id,insumoId){const r=estRequisicoes().find(x=>x.id===id);if(!r||!estReqEditavel(r))return;r.itens=(r.itens||[]).filter(x=>x.insumoId!==insumoId);save();viewEstoque();}
/* Item avulso: escolheu na lista, guarda o produto no campo, mostra o aviso de compra e vai para a quantidade */
function estReqAvulsoEscolher(id,de){const pi=$('#ra_prod');const ins=DB.insumos[id];if(!pi||!ins)return;pi.value=ins.nome;pi.dataset.id=id;estCompraReqHint(ins.nome,de);const q=$('#ra_q');if(q)q.focus();}
function estReqAddItem(id){const r=estRequisicoes().find(x=>x.id===id);if(!r)return;
  modal(`<div class="modal-head"><h3>Item avulso</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body"><div class="field"><label>Produto</label><input class="input" id="ra_prod" autocomplete="off" placeholder="Digite o nome…" oninput="this.dataset.id='';estSugAbrir(this,false,id=>estReqAvulsoEscolher(id,'${esc(r.de||'')}'),i=>prodNoSetor(i,'${esc(r.para||'')}'));estCompraReqHint(this.value,'${esc(r.de||'')}')" onclick="estSugAbrir(this,false,id=>estReqAvulsoEscolher(id,'${esc(r.de||'')}'),i=>prodNoSetor(i,'${esc(r.para||'')}'))" onkeydown="estSugTecla(event)" onblur="estSugSaiu(this)"><div class="gp-mini" id="ra_compra" style="color:var(--navy);font-weight:600;margin-top:4px"></div></div><div class="field"><label>Quantidade <span class="hint">em porções para os porcionados; nos outros, na unidade do produto</span></label><input class="input" id="ra_q" type="number" step="0.001" min="0"></div></div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="(function(){const pi=document.getElementById('ra_prod');const ins=(pi.dataset.id&&DB.insumos[pi.dataset.id])||estProdPorNome(pi.value,false,'final');let q=parseFloat(document.getElementById('ra_q').value)||0;if(!ins||!(q>0))return toast('Escolha o produto e a quantidade');if(estEhPorc(ins))q=opQtdUni(ins,q);const r=estRequisicoes().find(x=>x.id==='${id}');if(!prodNoSetor(ins,r.para))return toast('Este produto não está liberado para '+estArmNome(r.para)+'. Libere a subcategoria dele em Categorias.');r.itens=(r.itens||[]).filter(x=>x.insumoId!==ins.id);r.itens.push({insumoId:ins.id,nec:0,tem:estR(Math.max(0,estSaldoArm(ins,r.para)),3),qtd:q,manual:true,avulso:true});save();closeModal();viewEstoque();})()">Adicionar</button></div>`);}
function estReqConfirmar(id){if(!pode('req_separar'))return toast('Só o estoquista conclui a separação');const r=estRequisicoes().find(x=>x.id===id);if(!r||r.status==='separada')return;const itens=(r.itens||[]).filter(x=>+x.qtd>0).map(x=>({insumoId:x.insumoId,q:+x.qtd}));if(!itens.length)return toast('Nenhum item com quantidade');
  if(estNegBarra(r.de,itens))return;
  const neg=itens.filter(x=>estSaldoArm(DB.insumos[x.insumoId],r.de)<x.q);
  if(!confirm('Confirmar a separação de '+itens.length+' item(ns) de '+estArmNome(r.de)+' para '+estArmNome(r.para)+'?'+(neg.length?'\n\nAtenção: '+neg.length+' item(ns) ficam negativos em '+estArmNome(r.de)+' (faltou entrada ou contagem).':'')))return;
  const t=estTransferir(r.data,r.de,r.para,itens,'Requisição '+(REQ_TURNOS.find(x=>x[0]===r.turno)||['','dia'])[1].toLowerCase(),{origem:'requisicao',reqId:r.id});if(!t)return toast('Não foi possível transferir');
  r.status='separada';r.transfId=t.id;save();viewEstoque();toast('Separação confirmada · '+t.itens.length+' item(ns) transferidos para '+estArmNome(r.para));}

