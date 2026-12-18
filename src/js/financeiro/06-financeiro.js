/* ===================== FINANCEIRO ===================== */
let finTab='visao',folhaYM=null;
function curFolhaYM(){return folhaYM||ymOf(hojeISO());}
/* ícone da Folha: um só para os dois itens do menu (FINANCEIRO e RH) e o botão do Financeiro */
const ICO_FOLHA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 6a3 3 0 0 1 0 6M21 20a6 6 0 0 0-3-5"/></svg>';
document.querySelectorAll('#nav a[data-route="folha"]').forEach(a=>{if(!a.querySelector('svg'))a.insertAdjacentHTML('afterbegin',ICO_FOLHA);});
function viewFolha(){$('#topActions').innerHTML=`${podeArea('financeiro')?`<button class="btn btn-ghost" data-atalho="financeiro" onclick="finTab='visao';go('financeiro')">← Financeiro</button>`:''}<button class="btn btn-primary" onclick="funcEdit(null)">${icoPlus} Novo funcionário</button>`;$('#view').innerHTML=`<div style="max-width:1320px">${finFolha()}</div>`;}
const FIN_TEMPLATES={
  contasPagar:()=>({id:uid(),descricao:'',grupo:'Despesas Gerais',sub:((DB.categorias&&DB.categorias['Despesas Gerais'])||{subs:[]}).subs[0]||'',vencimento:'',valor:0,pago:false,forma:''}),
  contasReceber:()=>({id:uid(),descricao:'',grupo:'Receita',sub:((DB.categorias&&DB.categorias['Receita'])||{subs:[]}).subs[0]||'',vencimento:'',valor:0,recebido:false,forma:''}),
  funcionarios:()=>({id:uid(),categoria:'Atendimento',nome:'',cargo:'',regime:'CLT',salario:0,premio:0,porFora:0,vales:0,consumo:0,beneficios:0,vt:0,diasTrabalhados:0,qtdVales:0,custoRefeicaoDia:0,diaVenc:0,desde:ymNow(),pago:false,observacao:''}),
  socios:()=>({id:uid(),nome:'',proLabore:0,diaVenc:0,desde:ymNow()}),
  meiosPagamento:()=>({id:uid(),nome:'',tipo:'Crédito',taxa:0}),
  fornecedores:()=>({id:uid(),nome:'',contato:''}),
  contasBancarias:()=>({id:uid(),nome:'',saldo:0}),
  custosFixos:()=>({id:uid(),nome:'',valor:0,grupo:'Despesas Gerais',sub:((DB.categorias&&DB.categorias['Despesas Gerais'])||{subs:[]}).subs[0]||'',diaVenc:0,desde:ymNow(),forma:''}),
  provisoes:()=>({id:uid(),nome:'',valor:0}),
};
function finAdd(key){DB.fin[key]=DB.fin[key]||[];DB.fin[key].push(FIN_TEMPLATES[key]());save();viewFinanceiro();}
function finTouch(){clearTimeout(window._finT);window._finT=setTimeout(()=>{save();},450);}
function finList(key,cols){
  const arr=DB.fin[key]||[];
  const grid=cols.map(c=>c.w||'1fr').join(' ')+' 34px';
  return `${arr.length?arr.map((row,i)=>`<div class="comp-row" style="grid-template-columns:${grid};align-items:center">
    ${cols.map(c=>{
      if(c.type==='select')return `<select class="input" onchange="DB.fin['${key}'][${i}]['${c.f}']=this.value;save()">${c.opts.map(o=>`<option ${row[c.f]===o?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
      if(c.type==='check')return `<button class="icon-btn" onclick="DB.fin['${key}'][${i}]['${c.f}']=!DB.fin['${key}'][${i}]['${c.f}'];save();viewFinanceiro()" title="${c.ph||''}" style="${row[c.f]?'background:var(--green-bg);color:var(--green);border-color:var(--green)':''}">${row[c.f]?'✓':'○'}</button>`;
      if(c.type==='money')return `<div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="numeric" value="${fmtMoneyInput(row[c.f]||0)}" oninput="DB.fin['${key}'][${i}]['${c.f}']=moneyMask(this);finTouch()"></div>`;
      return `<input class="input" ${c.type==='num'?'type="number" step="0.01"':c.type==='date'?'type="date"':''} value="${c.type==='num'?(row[c.f]||''):((row[c.f]==null?'':row[c.f]).toString().replace(/"/g,'&quot;'))}" placeholder="${c.ph||(c.type==='num'?'0':'')}" oninput="DB.fin['${key}'][${i}]['${c.f}']=${c.type==='num'?'parseFloat(this.value)||0':'this.value'};finTouch()">`;
    }).join('')}
    <button class="mini-del" onclick="DB.fin['${key}'].splice(${i},1);save();viewFinanceiro()">${icoX}</button></div>`).join(''):`<div style="font-size:13px;color:var(--soft);padding:6px 0 4px">Nenhum registro.</div>`}
  <button class="btn btn-ghost btn-sm" onclick="finAdd('${key}')" style="margin-top:6px">${icoPlus} Adicionar</button>`;
}
function finTabsLista(){return [['visao','Visão Geral'],['lanc','Lançamentos'],...(pendTabVisivel()?[['pend','Notas Pendentes']]:[]),['pagar','Contas a Pagar'],['receber','Contas a Receber'],...(permutaTem()?[['permuta','Permutas']]:[]),['fluxo','Fluxo de Caixa'],['dre','DRE'],['equilibrio','Ponto de equilíbrio'],['conc','Conciliação'],...(CUSTOS_FIXOS_ARQUIVADO?[]:[['custosfixos','Custos Fixos']]),['param','Parâmetros']];}   // abas do Financeiro: a tela e o menu lateral (NAV_SUB) usam a mesma lista
function finTabsHTML(tabs){tabs=finTabsPermitidas(tabs||finTabsLista());
  if(tabs.length<2)return '';
  const nPend=tabs.some(t=>t[0]==='pend')?pagtoPendentes().length:0;   // "Notas Pendentes (28)": o número só na fileira de abas; no menu lateral ele vai no selo (navContadores)
  return abasHTML(tabs.map(([k,l])=>k==='param'?[k,l,{cls:'tab-conf',pre:UX_GEAR}]:(k==='pend'&&nPend)?[k,l,{pos:` <span class="aba-n">(${nPend})</span>`}]:[k,l]),finTab,k=>`finTab='${k}';viewFinanceiro()`,{cls:'no-print',rot:'Abas do Financeiro'});}
function viewFinanceiro(){finTabAjustar();
  const t=totaisGerais(finTab==='visao'?periodoRange():undefined);
  const tabs=finTabsLista();
  const legado={categorias:'categorias',formas:'formas',meios:'recebimento'};if(legado[finTab]){paramSec=legado[finTab];finTab='param';}   // abas antigas viraram seções de Parâmetros
  const tabsHTML=finTabsHTML(tabs);uxFinTop();
  if(finTab==='dre'){viewDRE();return;}   // o DRE mesmo recoloca as abas (ver viewDRE), inclusive ao trocar o mês ou abrir/fechar grupos
  let body='';
  if(finTab==='lanc')body=finLancamentos();
  else if(finTab==='fluxo')body=finFluxo();
  else if(finTab==='conc')body=finConciliacao();
  else if(finTab==='custosfixos')body=finCustosFixos();
  else if(finTab==='visao')body=finVisao(t);
  else if(finTab==='equilibrio')body=finEquilibrio();
  else if(finTab==='pend')body=finPendentes();
  else if(finTab==='pagar')body=finContas('contasPagar');
  else if(finTab==='receber')body=finContas('contasReceber');
  else if(finTab==='permuta')body=finPermutas();
  else if(finTab==='param')body=finParamCompleto();
  $('#view').innerHTML=certAvisoHTML()+tabsHTML+body;setTimeout(certChecar,150);if(finTab==='equilibrio')peDesenhaDepois();
}
function finCard(ttl,desc,inner,foot){
  return `<div class="card card-pad" style="max-width:880px">
    <div class="section-head"><div><div class="ttl">${ttl}</div><div class="desc">${desc}</div></div></div>
    ${inner}
    ${foot?`<div style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px;font-size:14px;text-align:right">${foot}</div>`:''}</div>`;
}
const FUNC_CATS_DEFAULT=['Atendimento','Cozinha','Administrativo'];
function funcCats(){return (DB.fin&&DB.fin.funcCategorias&&DB.fin.funcCategorias.length)?DB.fin.funcCategorias:FUNC_CATS_DEFAULT;}
function funcCatsRows(){return funcCats().map((c,i)=>`<span class="cat-chip">${esc(c)}<button onclick="delFuncCat(${i})" title="Remover">${icoX}</button></span>`).join('')||'<span style="color:var(--soft);font-size:12px">Nenhuma categoria cadastrada.</span>';}
function addFuncCat(){const v=($('#fc_novo').value||'').trim();if(!v)return;DB.fin.funcCategorias=funcCats().slice();if(DB.fin.funcCategorias.includes(v))return toast('Essa categoria já existe');DB.fin.funcCategorias.push(v);save();$('#fc_novo').value='';$('#fc_list').innerHTML=funcCatsRows();}
function delFuncCat(i){const cats=funcCats().slice();const c=cats[i];const usado=(DB.fin.funcionarios||[]).some(f=>(f.categoria||'')===c);if(usado&&!confirm(`A categoria "${c}" está em uso. Remover assim mesmo?`))return;cats.splice(i,1);DB.fin.funcCategorias=cats;save();$('#fc_list').innerHTML=funcCatsRows();}
function funcCatsModal(){modal(`<div class="modal-head"><h3>Categorias de funcionários</h3><button class="x" onclick="closeModal();viewFolha()">${icoX}</button></div>
  <div class="modal-body">
    <div class="field"><label>Nova categoria</label><div style="display:flex;gap:8px"><input class="input" id="fc_novo" placeholder="Ex.: Bar, Salão, Limpeza" onkeydown="if(event.key==='Enter'){addFuncCat();event.preventDefault();}"><button class="btn btn-primary btn-sm" onclick="addFuncCat()">${icoPlus} Adicionar</button></div></div>
    <div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:6px" id="fc_list">${funcCatsRows()}</div>
    <div style="font-size:11.5px;color:var(--soft);margin-top:12px">Freelancers não têm categoria — são marcados pelo regime na hora de cadastrar o funcionário.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-primary" onclick="closeModal();viewFolha()">Fechar</button></div>`);}
/* ----- Campos personalizados da folha ----- */
const FOLHA_CAMPOS_SUGESTOES=[['Horas extras','provento',true],['DSR','provento',true],['Adicional noturno','provento',true],['Insalubridade','provento',true],['Comissão','provento',true],['Gratificação','provento',false],['Faltas','desconto',false],['Atrasos','desconto',false]];
function folhaCamposRows(){const cs=folhaCampos();if(!cs.length)return '<div style="font-size:13px;color:var(--soft);padding:6px 0">Nenhum campo ainda. Use as sugestões ou crie o seu.</div>';
  return cs.map((c,k)=>`<div style="display:grid;grid-template-columns:1fr 118px 150px 30px;gap:8px;align-items:center;padding:5px 0;border-top:1px solid var(--line)">
    <input class="input" value="${esc(c.nome)}" onchange="DB.fin.folhaCampos[${k}].nome=this.value;save()" style="padding:6px 9px">
    <select class="input" style="padding:6px 8px" onchange="DB.fin.folhaCampos[${k}].tipo=this.value;save();folhaCamposRefresh()"><option value="provento" ${c.tipo!=='desconto'?'selected':''}>Provento (+)</option><option value="desconto" ${c.tipo==='desconto'?'selected':''}>Desconto (−)</option></select>
    ${c.tipo==='desconto'?'<span style="font-size:11px;color:var(--soft)">reduz o líquido</span>':`<label style="display:flex;align-items:center;gap:6px;font-size:11.5px;cursor:pointer" title="Entra na base de INSS, FGTS e provisões (horas extras, DSR e adicionais entram; gratificação eventual pode ficar fora)"><input type="checkbox" ${c.base!==false?'checked':''} onchange="DB.fin.folhaCampos[${k}].base=this.checked;save()" style="width:15px;height:15px"> base de encargos</label>`}
    <button class="mini-del" onclick="folhaCampoDel(${k})">${icoX}</button></div>`).join('');}
function folhaCamposRefresh(){const el=$('#fcp_list');if(el)el.innerHTML=folhaCamposRows();}
function folhaCampoAdd(nome,tipo,base){DB.fin.folhaCampos=folhaCampos().slice();nome=(nome||'').trim();if(!nome)return;
  if(DB.fin.folhaCampos.some(c=>c.nome.toLowerCase()===nome.toLowerCase()))return toast('Esse campo já existe');
  DB.fin.folhaCampos.push({id:uid(),nome,tipo:tipo||'provento',base:base!==false});save();folhaCamposRefresh();}
function folhaCampoAddNovo(){const el=$('#fcp_novo');if(!el)return;folhaCampoAdd(el.value,$('#fcp_tipo').value,true);el.value='';}
function folhaCampoDel(k){const c=folhaCampos()[k];if(!c)return;const uso=(DB.fin.funcionarios||[]).some(f=>f.camposMes&&Object.values(f.camposMes).some(v=>+v[c.id]));
  if(uso&&!confirm('"'+c.nome+'" já tem valores lançados em algum mês. Remover o campo apaga esses valores da folha. Continuar?'))return;
  DB.fin.folhaCampos=folhaCampos().filter(x=>x.id!==c.id);save();folhaCamposRefresh();}
function folhaCamposModal(){modal(`<div class="modal-head"><h3>Campos personalizados da folha</h3><button class="x" onclick="closeModal();viewFolha()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Crie os campos que a sua folha usa além do salário. Depois, em cada funcionário, lance o valor do mês pelo botão <b>＋/−</b>.</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${FOLHA_CAMPOS_SUGESTOES.map(([n,t,b])=>`<button class="btn btn-ghost btn-sm" style="padding:4px 9px;font-size:11.5px" onclick="folhaCampoAdd('${n}','${t}',${b})">${t==='desconto'?'−':'+'} ${n}</button>`).join('')}</div>
    <div style="display:flex;gap:8px;margin-bottom:6px"><input class="input" id="fcp_novo" placeholder="Novo campo (ex.: Adicional de caixa)" onkeydown="if(event.key==='Enter'){folhaCampoAddNovo();event.preventDefault();}"><select class="input" id="fcp_tipo" style="width:130px"><option value="provento">Provento (+)</option><option value="desconto">Desconto (−)</option></select><button class="btn btn-primary btn-sm" onclick="folhaCampoAddNovo()">${icoPlus}</button></div>
    <div id="fcp_list" style="margin-top:8px">${folhaCamposRows()}</div>
  </div>
  <div class="modal-foot"><button class="btn btn-primary" onclick="closeModal();viewFolha()">Fechar</button></div>`,true);}
function funcExtrasModal(i){const f=DB.fin.funcionarios[i];if(!f)return;const ym=curFolhaYM();const cs=folhaCampos();
  const vals=(f.camposMes&&f.camposMes[ym])||{};
  modal(`<div class="modal-head"><h3>Extras · ${esc(f.nome||'—')}</h3><button class="x" onclick="closeModal();viewFolha()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:12px">Valores de <b>${ymLabel(ym)}</b>. Proventos somam ao bruto; descontos reduzem o líquido. <a onclick="closeModal();folhaCamposModal()" style="color:var(--gold);font-weight:600;cursor:pointer">Gerenciar campos</a></div>
    ${cs.length?cs.map(c=>`<div style="display:grid;grid-template-columns:1fr 150px;gap:10px;align-items:center;padding:6px 0;border-top:1px solid var(--line)">
      <div><div style="font-size:13px;font-weight:600">${c.tipo==='desconto'?'−':'+'} ${esc(c.nome)}</div><div style="font-size:11px;color:var(--soft)">${c.tipo==='desconto'?'desconto':(c.base!==false?'provento · entra na base de encargos':'provento · fora da base')}</div></div>
      <div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="numeric" id="fx_${c.id}" value="${fmtMoneyInput(+vals[c.id]||0)}" oninput="moneyMask(this)"></div></div>`).join('')
    :`<div style="font-size:13px;color:var(--soft);padding:8px 0">Nenhum campo criado ainda. Clique em <b>Gerenciar campos</b> para adicionar horas extras, DSR, adicionais…</div>`}
    <div style="display:flex;gap:8px;align-items:center;margin-top:12px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="funcExtrasCopiar(${i})" title="Copia os valores do mês anterior para este mês">↩ Copiar do mês anterior</button></div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal();viewFolha()">Cancelar</button><button class="btn btn-primary" onclick="funcExtrasSave(${i})">Salvar</button></div>`,true);}
function funcExtrasSave(i){const f=DB.fin.funcionarios[i];if(!f)return;const ym=curFolhaYM();
  f.camposMes=f.camposMes||{};const o={};folhaCampos().forEach(c=>{const v=moneyVal('fx_'+c.id);if(v)o[c.id]=v;});
  if(Object.keys(o).length)f.camposMes[ym]=o;else delete f.camposMes[ym];
  if((f.freq||'mensal')!=='mensal')funcSyncPago(f,ym);
  save();closeModal();viewFolha();toast('Extras de '+ymLabel(ym)+' salvos');}
function funcExtrasCopiar(i){const f=DB.fin.funcionarios[i];if(!f)return;const ym=curFolhaYM();const ant=(f.camposMes&&f.camposMes[ymMinus1(ym)])||{};
  if(!Object.keys(ant).length)return toast('O mês anterior não tem extras');
  folhaCampos().forEach(c=>{const el=$('#fx_'+c.id);if(el)el.value=fmtMoneyInput(+ant[c.id]||0);});toast('Valores copiados, confira e salve');}
function funcRmLanc(funcId,ym){DB.lancamentos=(DB.lancamentos||[]).filter(l=>l.fromFunc!==(funcId+(ym?'|'+ym:'')));}
function funcRmAllLancs(funcId){DB.lancamentos=(DB.lancamentos||[]).filter(l=>!(l.fromFunc||'').startsWith(funcId+'|'));}
function funcDel(i){
  const f=DB.fin.funcionarios[i];if(!f)return;
  const ym=curFolhaYM();
  window._delFunc={i,id:f.id,nome:f.nome||'funcionário',ym};
  const formas=formasDoLado('pagar');const h=hojeISO();
  modal(`<div class="modal-head"><h3>Remover funcionário</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13.5px;margin-bottom:12px"><b>${esc(f.nome||'—')}</b>${f.cargo?` · ${esc(f.cargo)}`:''}</div>
    <div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:12px">
      <label style="display:flex;gap:8px;align-items:center;font-size:13.5px;font-weight:600;cursor:pointer"><input type="checkbox" id="rs_tem" checked onchange="$('#rs_campos').style.display=this.checked?'':'none'" style="width:16px;height:16px">Tem rescisão a pagar</label>
      <div id="rs_campos" style="margin-top:10px">
        <div class="grid-2">
          <div class="field"><label>Valor total da rescisão</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="rs_valor" inputmode="numeric" value="0,00" oninput="moneyMask(this);rsPrevia()"></div></div>
          <div class="field"><label>Data do desligamento <span class="hint">entra no DRE neste mês</span></label><input type="date" class="input" id="rs_deslig" value="${h}"></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Forma de pagamento</label><select class="input" id="rs_forma">${formas.map(x=>`<option ${/pix/i.test(x)?'selected':''}>${esc(x)}</option>`).join('')}</select></div>
          <div class="field"><label>Pagamento</label><select class="input" id="rs_parc" onchange="rsPrevia()">${[1,2,3,4,5,6,8,10,12].map(n=>`<option value="${n}">${n===1?'À vista':n+' parcelas mensais'}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>Data do pagamento <span class="hint">primeira parcela, se parcelado</span></label><input type="date" class="input" id="rs_data" value="${diasSoma(h,10)}" onchange="rsPrevia()"></div>
        <div id="rs_prev" style="font-size:12px;color:var(--muted)"></div>
        <div style="font-size:11.5px;color:var(--soft);margin-top:6px">Vira um lançamento em Encargos Sociais › Rescisões, com o pagamento no Fluxo de Caixa e no Contas a Pagar.</div>
      </div>
    </div>
    <div style="font-size:13px;color:var(--muted)">Como deseja remover?</div>
  </div>
  <div class="modal-foot" style="flex-wrap:wrap;gap:8px">
    <button class="btn btn-ghost" onclick="closeModal()">Cancelar</button>
    <button class="btn btn-ghost" onclick="funcDelAplicar('posteriores')">A partir de ${ymLabel(ym)}</button>
    <button class="btn btn-primary" onclick="funcDelAplicar('completo')" style="background:var(--red);border-color:var(--red)">Remover completamente</button>
  </div>`);
  rsPrevia();
}
/* parcelas da rescisão: 1ª na data escolhida, as demais de mês em mês */
function rsParcelas(total,data1,n){n=Math.max(1,+n||1);const out=[];const cada=+(total/n).toFixed(2);let acc=0;
  for(let k=0;k<n;k++){const v=(k===n-1)?+(total-acc).toFixed(2):cada;acc=+(acc+v).toFixed(2);out.push({data:k?mesesSoma(data1,k):data1,valor:v,pago:false});}return out;}
function rsPrevia(){const el=$('#rs_prev');if(!el)return;const v=moneyVal('rs_valor');const n=+(($('#rs_parc')||{}).value||1);const d=($('#rs_data')||{}).value||hojeISO();
  if(!(v>0)){el.innerHTML='Informe o valor para ver as parcelas.';return;}
  el.innerHTML=rsParcelas(v,d,n).map((p,k)=>`${n>1?(k+1)+'ª ':''}${fmtDataBR(p.data)}: <b>${fmtBRL(p.valor)}</b>`).join(' · ');}
/* lança a rescisão (fica mesmo se o funcionário for removido por completo: é despesa real) */
function rsLancar(d){const tem=$('#rs_tem')&&$('#rs_tem').checked;if(!tem)return true;const v=moneyVal('rs_valor');
  if(!(v>0)){toast('Informe o valor da rescisão ou desmarque "Tem rescisão a pagar"');return false;}
  const deslig=($('#rs_deslig')||{}).value||hojeISO(),data1=($('#rs_data')||{}).value||deslig,n=+(($('#rs_parc')||{}).value||1),forma=($('#rs_forma')||{}).value||'';
  const grupo=(DB.categorias&&DB.categorias['Encargos Sociais'])?'Encargos Sociais':((DB.categorias&&DB.categorias['Mão-de-Obra'])?'Mão-de-Obra':'Encargos Sociais');
  const cat=DB.categorias&&DB.categorias[grupo];if(cat){cat.subs=cat.subs||[];if(!cat.subs.includes('Rescisões'))cat.subs.push('Rescisões');}
  DB.lancamentos=DB.lancamentos||[];
  DB.lancamentos.push({id:uid(),data:deslig,grupo,sub:'Rescisões',descricao:'Rescisão · '+d.nome,valor:+v.toFixed(2),forma,fromRescisao:d.id,liquidacoes:rsParcelas(v,data1,n)});
  window._rsMsg=' · rescisão de '+fmtBRL(v)+(n>1?' em '+n+' parcelas':' em '+fmtDataBR(data1))+' lançada';return true;}
function funcDelAplicar(escopo){
  const d=window._delFunc;if(!d)return closeModal();
  const f=DB.fin.funcionarios[d.i];if(!f)return closeModal();
  window._rsMsg='';if(!rsLancar(d))return;
  if(escopo==='posteriores'){
    f.ate=ymMinus1(d.ym);
    // limpa pagosMes e lançamentos de d.ym em diante
    if(f.pagosMes)Object.keys(f.pagosMes).forEach(k=>{if(k>=d.ym)delete f.pagosMes[k];});
    if(f.pagtos)Object.keys(f.pagtos).forEach(k=>{if(k>=d.ym)delete f.pagtos[k];});
    DB.lancamentos=(DB.lancamentos||[]).filter(l=>{if(!(l.fromFunc||'').startsWith('fn_'+d.id+'|'))return true;const lym=l.fromFunc.split('|')[1];return lym<d.ym;});
    save();closeModal();viewFolha();toast('Encerrado a partir de '+ymLabel(d.ym)+(window._rsMsg||''),5000);
  } else {
    funcRmAllLancs('fn_'+d.id);
    DB.fin.funcionarios.splice(d.i,1);
    save();closeModal();viewFolha();toast('Funcionário removido'+(window._rsMsg||''),5000);
  }
  window._delFunc=null;
}
const FREQ_LABEL={mensal:'Mensal',quinzenal:'Quinzenal',semanal:'Semanal',diario:'Diário'};
function funcPagtos(f,ym){return ((f.pagtos&&f.pagtos[ym])||[]);}
function funcPagoTotal(f,ym){return +funcPagtos(f,ym).reduce((s,p)=>s+(+p.valor||0),0).toFixed(2);}
function funcSugestao(f,ym){const liq=custoFuncionario(f,ym).liquido;const falta=+(liq-funcPagoTotal(f,ym)).toFixed(2);const fr=f.freq||'mensal';
  const parcela=fr==='quinzenal'?liq/2:fr==='semanal'?liq/4:fr==='diario'?liq/Math.max(1,f.diasTrabalhados||22):liq;
  const n=funcPagtos(f,ym).length;const hoje=hojeISO();const dd=(iso)=>fmtDataBR(iso).slice(0,5);
  const desc=fr==='quinzenal'?((n+1)+'ª quinzena'):fr==='semanal'?('semana '+dd(hoje)):fr==='diario'?('diária '+dd(hoje)):'líquido';
  const v=falta>0?Math.min(+parcela.toFixed(2),falta):+parcela.toFixed(2);
  return {valor:Math.max(0,v),desc,falta,liq};}
function funcPagtosModal(i){const f=DB.fin.funcionarios[i];if(!f)return;const ym=curFolhaYM();
  const m=custoFuncionario(f,ym);const pagos=funcPagtos(f,ym);const tot=funcPagoTotal(f,ym);const sug=funcSugestao(f,ym);
  const completo=m.liquido>0&&tot>=m.liquido-0.01;
  modal(`<div class="modal-head"><h3>Pagamentos · ${esc(f.nome||'—')}</h3><button class="x" onclick="closeModal();viewFolha()">${icoX}</button></div>
  <div class="modal-body">
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
      <div class="dash-pill"><span>${ymLabel(ym)} · ${FREQ_LABEL[f.freq||'mensal']}</span><b>líquido ${fmtBRL(m.liquido)}</b></div>
      <div class="dash-pill"><span>Pago</span><b style="color:var(--green)">${fmtBRL(tot)}</b></div>
      <div class="dash-pill"><span>Falta</span><b style="color:${sug.falta>0.005?'var(--amber)':'var(--green)'}">${fmtBRL(Math.max(0,sug.falta))}</b></div>
    </div>
    ${pagos.length?`<div style="display:grid;grid-template-columns:96px 1fr 120px 60px 30px;gap:8px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;padding:0 2px 5px"><span>Data</span><span>Descrição</span><span style="text-align:right">Valor</span><span style="text-align:center">DRE</span><span></span></div>
    ${pagos.map((p,k)=>`<div style="display:grid;grid-template-columns:96px 1fr 120px 60px 30px;gap:8px;align-items:center;padding:6px 2px;border-top:1px solid var(--line);font-size:12.5px">
      <span>${fmtDataBR(p.data)}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.desc||'')}</span><b style="text-align:right">${fmtBRL(p.valor)}</b><span style="text-align:center;color:${p.lanc?'var(--green)':'var(--soft)'}">${p.lanc?'✓':'—'}</span>
      <button class="mini-del" title="Remover este pagamento (e o lançamento dele)" onclick="funcPagtoDel(${i},'${p.id}')">${icoX}</button></div>`).join('')}`
    :`<div style="font-size:13px;color:var(--soft);padding:6px 0 10px">Nenhum pagamento registrado em ${ymLabel(ym)}.</div>`}
    <div style="border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:12px;background:var(--bg)">
      <div style="font-size:12.5px;font-weight:700;margin-bottom:8px">${completo?'Mês completo. Registrar mais um?':'Registrar pagamento'}</div>
      <div class="grid-2">
        <div class="field" style="margin:0"><label>Data</label><input type="date" class="input" id="fp_data" value="${hojeISO()}"></div>
        <div class="field" style="margin:0"><label>Valor</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="fp_valor" inputmode="numeric" value="${fmtMoneyInput(sug.valor)}" oninput="moneyMask(this)"></div></div>
      </div>
      <div class="field" style="margin:10px 0 0"><label>Descrição</label><input class="input" id="fp_desc" value="${esc(sug.desc)}" placeholder="Ex.: 1ª quinzena"></div>
      <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;margin-top:10px;cursor:pointer"><input type="checkbox" id="fp_lanc" checked style="width:16px;height:16px"> Lançar no DRE (Mão-de-Obra · Salários) e no Fluxo de Caixa</label>
    </div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal();viewFolha()">Fechar</button><button class="btn btn-primary" onclick="funcPagtoAdd(${i})">${icoPlus} Registrar pagamento</button></div>`,true);}
function funcPagtoAdd(i){const f=DB.fin.funcionarios[i];if(!f)return;const ym=curFolhaYM();
  const data=$('#fp_data').value||hojeISO();const valor=moneyVal('fp_valor');if(!(valor>0))return toast('Informe o valor do pagamento');
  const desc=($('#fp_desc').value||'').trim();const lanc=!!($('#fp_lanc')&&$('#fp_lanc').checked);
  f.pagtos=f.pagtos||{};f.pagtos[ym]=f.pagtos[ym]||[];const p={id:uid(),data,desc,valor,lanc};f.pagtos[ym].push(p);
  if(lanc){DB.lancamentos=DB.lancamentos||[];DB.lancamentos.push({id:uid(),fromFunc:'fn_'+f.id+'|'+ym+'|'+p.id,data,grupo:'Mão-de-Obra',sub:'Salários',descricao:(f.nome||'Funcionário')+(desc?' · '+desc:''),valor,forma:f.forma||''});}
  funcSyncPago(f,ym);save();funcPagtosModal(i);toast(lanc?'Pagamento registrado e lançado no DRE':'Pagamento registrado');}
function funcPagtoDel(i,pid){const f=DB.fin.funcionarios[i];if(!f)return;const ym=curFolhaYM();
  f.pagtos[ym]=(f.pagtos[ym]||[]).filter(p=>p.id!==pid);
  DB.lancamentos=(DB.lancamentos||[]).filter(l=>!(l.fromFunc||'').endsWith('|'+pid));
  funcSyncPago(f,ym);save();funcPagtosModal(i);toast('Pagamento removido');}
function funcSyncPago(f,ym){f.pagosMes=f.pagosMes||{};const liq=custoFuncionario(f,ym).liquido;
  if(liq>0&&funcPagoTotal(f,ym)>=liq-0.01)f.pagosMes[ym]=true;else delete f.pagosMes[ym];}
function funcTogglePago(i){
  const f=DB.fin.funcionarios[i];if(!f)return;
  if((f.freq||'mensal')!=='mensal')return funcPagtosModal(i);   // quinzenal / semanal / diário: pagamentos parciais
  const ym=curFolhaYM();f.pagosMes=f.pagosMes||{};
  if(f.pagosMes[ym]){
    if(!confirm(`Desmarcar pagamento de ${ymLabel(ym)} para ${f.nome||'este funcionário'}? O lançamento correspondente também será removido.`))return;
    delete f.pagosMes[ym];funcRmLanc('fn_'+f.id,ym);save();viewFolha();toast('Pagamento desmarcado');return;
  }
  // não pago ainda: abre confirmação de lançar no DRE
  window._payFunc={i,id:f.id,nome:f.nome||'',ym,liquido:custoFuncionario(f,ym).liquido};
  modal(`<div class="modal-head"><h3>Marcar como pago</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13.5px;margin-bottom:4px"><b>${esc(f.nome||'—')}</b> · ${ymLabel(ym)}</div>
    <div style="font-size:13px;color:var(--muted);margin-bottom:6px">Líquido: <b>${fmtBRL(window._payFunc.liquido)}</b></div>
    <div style="font-size:13px">Deseja também lançar este pagamento no <b>DRE</b> (Mão-de-Obra · Salários)?</div>
  </div>
  <div class="modal-foot" style="flex-wrap:wrap;gap:8px">
    <button class="btn btn-ghost" onclick="closeModal()">Cancelar</button>
    <button class="btn btn-ghost" onclick="funcConfirmPago(false)">Só marcar como pago</button>
    <button class="btn btn-primary" onclick="funcConfirmPago(true)">Marcar e lançar no DRE</button>
  </div>`);
}
/* ----- Encargos e despesas por colaborador: INSS, FGTS, férias, 13º, provisão, benefícios, vale ----- */
function funcDespKey(f,ym,k){return 'fe_'+f.id+'|'+ym+'|'+k;}
function funcDespLancados(f,ym){const pre='fe_'+f.id+'|'+ym+'|';return (DB.lancamentos||[]).filter(l=>(l.fromFunc||'').startsWith(pre));}
function funcDespItens(f,ym){const m=custoFuncionario(f,ym);const bruto=+m.bruto||0;const isCLT=(f.regime||'CLT')==='CLT';
  const pat=isCLT?bruto*((DB.fin.encINSS!=null?+DB.fin.encINSS:0)/100):0;const provPct=DB.fin.encProv!=null?+DB.fin.encProv:PROV_PADRAO;
  const r2=v=>+(+v||0).toFixed(2);
  return [
    {k:'inss',nome:'INSS',g:'Encargos Sociais',s:'INSS',v:r2(m.inss+pat),on:m.inss+pat>0,hint:pat>0?'retido do funcionário + patronal':'retido do funcionário (guia do mês)'},
    {k:'fgts',nome:'FGTS',g:'Encargos Sociais',s:'FGTS',v:r2(m.fgts),on:m.fgts>0,hint:(DB.fin.encFGTS!=null?DB.fin.encFGTS:8)+'% do bruto'},
    {k:'prov',nome:'Provisionamento 13º + férias',g:'Encargos Sociais',s:'Provisões 13º + Férias',v:r2(m.prov),on:false,hint:provPct+'% do bruto · reserva mensal'},
    {k:'dec',nome:'13º salário (pagamento)',g:'Encargos Sociais',s:'13º Salário',v:r2(bruto/2),on:false,hint:'sugestão: 1 parcela (metade do bruto) · ajuste pelo pago'},
    {k:'fer',nome:'Férias + 1/3 (pagamento)',g:'Encargos Sociais',s:'Férias + 1/3',v:r2(bruto*4/3),on:false,hint:'sugestão: salário + terço · ajuste pelos dias'},
    {k:'vt',nome:'Vale-transporte',g:'Benefícios',s:'Vale-Transporte',v:r2(f.vt),on:(+f.vt||0)>0,hint:'valor do cadastro'},
    {k:'benef',nome:'Outros benefícios (saúde, refeição…)',g:'Benefícios',s:'Outros Benefícios',v:r2((+m.beneficios||0)-(+f.vt||0)),on:false,hint:'benefícios do cadastro sem o vale-transporte'},
    {k:'vale',nome:'Vale / adiantamento',g:'Mão-de-Obra',s:'Vale / Adiantamento',v:r2(f.vales),on:false,hint:'adiantado no mês'},
    {k:'outro',nome:'Outra despesa',g:'Encargos Sociais',s:'',v:0,on:false,livre:true,hint:''}
  ];}
function funcDespModal(i){const f=DB.fin.funcionarios[i];if(!f)return;const ym=curFolhaYM();const m=custoFuncionario(f,ym);const itens=funcDespItens(f,ym);
  const ja={};funcDespLancados(f,ym).forEach(l=>{ja[(l.fromFunc||'').split('|')[2]]=l;});
  const subsEnc=ordPt(((DB.categorias||{})['Encargos Sociais']||{subs:[]}).subs);
  const h=hojeISO();const dataPad=ymOf(h)===ym?h:ym+'-'+pad2(new Date(+ym.slice(0,4),+ym.slice(5,7),0).getDate());
  window._despFunc={i,id:f.id,ym};
  modal(`<div class="modal-head"><h3>Encargos e despesas · ${esc(f.nome||'—')}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
      <div class="dash-pill"><span>${ymLabel(ym)} · bruto</span><b>${fmtBRL(m.bruto)}</b></div>
      <div class="dash-pill"><span>Líquido</span><b>${fmtBRL(m.liquido)}</b></div>
      <div class="dash-pill"><span>Custo total</span><b style="color:var(--navy)">${fmtBRL(m.total)}</b></div>
    </div>
    <div class="grid-2" style="margin-bottom:10px">
      <div class="field"><label>Data do lançamento</label><input type="date" class="input" id="fd_data" value="${dataPad}"></div>
      <div class="field"><label>Forma de pagamento</label>${formaSelect(f.forma||'',"window._despForma=this.value",'pagar').replace('<select ','<select id="fd_forma" ')}</div>
    </div>
    <div style="font-size:12px;color:var(--muted);margin-bottom:8px">Marque o que vai lançar no DRE. Os valores vêm da folha e podem ser ajustados. Lançar de novo no mesmo mês <b>substitui</b> o lançamento anterior daquele item.</div>
    <div style="border:1px solid var(--line);border-radius:12px;overflow:hidden">
      ${itens.map(it=>{const l=ja[it.k];return `<div style="display:grid;grid-template-columns:22px 1fr 138px;gap:10px;align-items:center;padding:9px 12px;border-top:1px solid var(--line)" class="fd-row">
        <input type="checkbox" id="fd_on_${it.k}" ${it.on&&!l?'checked':''} style="width:16px;height:16px" onchange="funcDespTotal()">
        <div style="min-width:0">
          ${it.livre?`<input class="input" id="fd_desc_outro" placeholder="Descrição (ex.: exame admissional, uniforme)" style="padding:6px 9px;margin-bottom:5px"><select class="input" id="fd_sub_outro" style="padding:6px 9px">${subsEnc.map(x=>`<option>${esc(x)}</option>`).join('')}</select>`
          :`<div style="font-weight:600;font-size:13px">${esc(it.nome)}</div><div style="font-size:11px;color:var(--soft)">${esc(it.g)} › ${esc(it.s)}${it.hint?' · '+esc(it.hint):''}</div>`}
          ${l?`<div style="font-size:11px;color:var(--green);margin-top:2px">✓ lançado em ${fmtDataBR(l.data)} · ${fmtBRL(l.valor)}</div>`:''}
        </div>
        <div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="numeric" id="fd_v_${it.k}" value="${fmtMoneyInput(l?l.valor:it.v)}" oninput="moneyMask(this);funcDespTotal()"></div>
      </div>`;}).join('')}
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:13px"><span style="color:var(--muted)">Total selecionado</span><b id="fd_total" style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:18px">R$ 0,00</b></div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="funcDespLancar()">Lançar no DRE</button></div>`,true);
  funcDespTotal();}
function funcDespTotal(){const d=window._despFunc;if(!d)return;const f=DB.fin.funcionarios[d.i];if(!f)return;let t=0;funcDespItens(f,d.ym).forEach(it=>{const on=$('#fd_on_'+it.k);if(on&&on.checked)t+=moneyVal('fd_v_'+it.k)||0;});const el=$('#fd_total');if(el)el.textContent=fmtBRL(t);}
function funcDespLancar(){const d=window._despFunc;if(!d)return closeModal();const f=DB.fin.funcionarios[d.i];if(!f)return closeModal();
  const data=($('#fd_data')||{}).value||hojeISO();const forma=($('#fd_forma')||{}).value||'';DB.lancamentos=DB.lancamentos||[];
  let n=0,subst=0,tot=0;
  funcDespItens(f,d.ym).forEach(it=>{const on=$('#fd_on_'+it.k);if(!on||!on.checked)return;const v=+(moneyVal('fd_v_'+it.k)||0).toFixed(2);if(!(v>0))return;
    let g=it.g,sub=it.s,nome=it.nome;
    if(it.livre){nome=(($('#fd_desc_outro')||{}).value||'').trim();sub=($('#fd_sub_outro')||{}).value||'';if(!nome)return toast('Descreva a outra despesa');}
    const cat=DB.categorias&&DB.categorias[g];if(cat){cat.subs=cat.subs||[];if(sub&&!cat.subs.includes(sub))cat.subs.push(sub);}
    const key=funcDespKey(f,d.ym,it.k);const antes=DB.lancamentos.length;DB.lancamentos=DB.lancamentos.filter(l=>l.fromFunc!==key);if(DB.lancamentos.length<antes)subst++;
    DB.lancamentos.push({id:uid(),fromFunc:key,data,grupo:g,sub,descricao:nome+' · '+(f.nome||'Funcionário')+' · '+ymLabel(d.ym),valor:v,forma,fornecedor:''});n++;tot+=v;});
  if(!n)return toast('Marque ao menos um item com valor');
  save();closeModal();viewFolha();toast(n+' lançamento'+(n>1?'s':'')+' no DRE · '+fmtBRL(tot)+(subst?' · '+subst+' substituído'+(subst>1?'s':''):''));window._despFunc=null;}
function funcConfirmPago(lancar){
  const d=window._payFunc;if(!d)return closeModal();
  const f=DB.fin.funcionarios[d.i];if(!f)return closeModal();
  f.pagosMes=f.pagosMes||{};f.pagosMes[d.ym]=true;
  if(lancar&&d.liquido>0){
    const last=new Date(+d.ym.slice(0,4),+d.ym.slice(5,7),0).getDate();
    const dia=Math.min(last,Math.max(1,f.diaVenc||5));
    DB.lancamentos=DB.lancamentos||[];
    DB.lancamentos.push({id:uid(),fromFunc:'fn_'+d.id+'|'+d.ym,data:d.ym+'-'+pad2(dia),grupo:'Mão-de-Obra',sub:'Salários',descricao:(d.nome||'Funcionário')+' · líquido',valor:d.liquido,forma:f.forma||''});
  }
  save();closeModal();viewFolha();toast(lancar?'Pago e lançado no DRE':'Marcado como pago');
  window._payFunc=null;
}
function funcEdit(i){
  const f=i==null?{...FIN_TEMPLATES.funcionarios()}:DB.fin.funcionarios[i];if(!f)return;
  const opt=(arr,v)=>arr.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('');
  modal(`<div class="modal-head"><h3>${i==null?'Novo funcionário':'Editar funcionário'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="grid-2">
      <div class="field"><label>Categoria <span class="hint"><a onclick="closeModal();funcCatsModal()" style="color:var(--gold);cursor:pointer;font-weight:600">editar</a></span></label><select class="input" id="fn_cat"><option value="">— sem categoria —</option>${opt(funcCats(),f.categoria||'')}</select></div>
      <div class="field"><label>Regime</label><select class="input" id="fn_reg">${opt(['CLT','Sócio','PJ','Freelancer'],f.regime||'CLT')}</select></div>
    </div>
    <div class="grid-2">
      <div class="field"><label>Nome</label><input class="input" id="fn_nome" value="${esc(f.nome||'')}" placeholder="Ex.: João Silva"></div>
      <div class="field"><label>Cargo</label><input class="input" id="fn_cargo" value="${esc(f.cargo||'')}" placeholder="Ex.: Garçom"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label>Salário bruto <span class="hint">base de INSS, FGTS e provisões</span></label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="fn_bruto" value="${fmtMoneyInput(f.salario||0)}" oninput="moneyMask(this)"></div></div>
      <div class="field"><label>Por fora <span class="hint">não entra na base</span></label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="fn_pfora" value="${fmtMoneyInput(f.porFora||0)}" oninput="moneyMask(this)"></div></div>
    </div>
    <div class="grid-2">
      <div class="field"><label>Vales / adiantamento</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="fn_vales" value="${fmtMoneyInput(f.vales||0)}" oninput="moneyMask(this)"></div></div>
      <div class="field"><label>Consumo / outros descontos</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="fn_cons" value="${fmtMoneyInput(f.consumo||0)}" oninput="moneyMask(this)"></div></div>
    </div>
    <div class="field"><label>Benefícios <span class="hint">VT, VR, plano de saúde…</span></label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="fn_bnf" value="${fmtMoneyInput(f.beneficios||0)}" oninput="moneyMask(this)"></div></div>
    <div class="grid-2">
      <div class="field"><label>Dia de vencimento</label><input class="input" id="fn_dia" type="number" min="0" max="31" value="${f.diaVenc||''}" placeholder="Ex.: 5"></div>
      <div class="field"><label>Início (mês)</label><input class="input" id="fn_desde" type="month" value="${f.desde||ymNow()}"></div>
    </div>
    <div class="field"><label>Como é pago <span class="hint">define como o pagamento é registrado na folha</span></label><select class="input" id="fn_freq">${[['mensal','Mensal (uma vez por mês)'],['quinzenal','Quinzenal (2 pagamentos por mês)'],['semanal','Semanal'],['diario','Diário (diária)']].map(([v,l])=>`<option value="${v}" ${(f.freq||'mensal')===v?'selected':''}>${l}</option>`).join('')}</select>
      <div style="font-size:11.5px;color:var(--soft);margin-top:5px">Quinzenal, semanal e diário: cada pagamento é registrado com data e valor, e o mês fecha quando a soma chega ao líquido.</div></div>
    <div class="field"><label>Observação</label><input class="input" id="fn_obs" value="${esc(f.observacao||'')}" placeholder="Opcional"></div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="funcSave(${i==null?'null':i})">Salvar</button></div>`,true);
}
function funcSave(i){
  const o={categoria:$('#fn_cat').value,regime:$('#fn_reg').value,nome:($('#fn_nome').value||'').trim(),cargo:($('#fn_cargo').value||'').trim(),salario:moneyVal('fn_bruto'),porFora:moneyVal('fn_pfora'),vales:moneyVal('fn_vales'),consumo:moneyVal('fn_cons'),beneficios:moneyVal('fn_bnf'),diaVenc:parseInt($('#fn_dia').value)||0,desde:$('#fn_desde').value||ymNow(),freq:($('#fn_freq')&&$('#fn_freq').value)||'mensal',observacao:($('#fn_obs').value||'').trim()};
  DB.fin.funcionarios=DB.fin.funcionarios||[];
  if(i==null){DB.fin.funcionarios.push({...FIN_TEMPLATES.funcionarios(),...o});}
  else {DB.fin.funcionarios[i]={...DB.fin.funcionarios[i],...o};}
  save();closeModal();viewFolha();toast('Funcionário salvo');
}
function finFolha(){
  const ym=curFolhaYM();
  // ativos no mês: desde <= ym e (sem ate ou ate >= ym)
  const todos=DB.fin.funcionarios||[];
  const ativos=todos.map((f,i)=>({f,i,m:custoFuncionario(f,ym)})).filter(({f})=>(!f.desde||f.desde<=ym)&&(!f.ate||f.ate>=ym));
  const campos=folhaCampos();const temCampos=campos.length>0;
  const valCampo=(f,c)=>+(((f.camposMes||{})[ym]||{})[c.id])||0;
  const corCampo=(c,v)=>!v?'var(--soft)':(c.tipo==='desconto'?'var(--red)':'var(--green)');
  const tot={bruto:0,porFora:0,vales:0,consumo:0,beneficios:0,inss:0,fgts:0,prov:0,liquido:0,total:0,extrasProv:0,extrasDesc:0};
  ativos.forEach(({m})=>Object.keys(tot).forEach(k=>tot[k]+=m[k]||0));
  const pagos=ativos.filter(({f})=>f.pagosMes&&f.pagosMes[ym]).length;
  const cats=funcCats(),GRUPOS=[...cats,'Sócios','Freelancers'];
  const porCat={};GRUPOS.forEach(c=>porCat[c]=[]);
  ativos.forEach(({f,i,m})=>{const r=f.regime||'CLT';const g=r==='Sócio'?'Sócios':r==='Freelancer'?'Freelancers':(cats.includes(f.categoria)?f.categoria:(cats[0]||'Sem categoria'));(porCat[g]=porCat[g]||[]).push({f,i,m});});
  const head=`<tr style="background:var(--bg);color:var(--soft);font-size:10.5px;text-transform:uppercase;letter-spacing:.4px"><th style="text-align:left;padding:8px 10px;min-width:190px">Funcionário</th><th class="num">Bruto</th><th class="num">Por fora</th><th class="num">Vales</th><th class="num">Consumo</th><th class="num">Benef.</th>${campos.map(c=>`<th class="num" title="${c.tipo==='desconto'?'Desconto: reduz o líquido':('Provento'+(c.base!==false?' · entra na base de encargos':' · fora da base'))}">${esc(c.nome)}</th>`).join('')}<th class="num">INSS</th><th class="num">FGTS</th><th class="num">13º+Férias</th><th class="num">Líquido</th><th class="num">Custo total</th><th style="width:110px;text-align:center">Pago</th><th style="width:32px"></th></tr>`;
  const rowsByCat=GRUPOS.map(cat=>{const lst=porCat[cat]||[];if(!lst.length)return '';
    const sub={bruto:0,porFora:0,vales:0,consumo:0,beneficios:0,inss:0,fgts:0,prov:0,liquido:0,total:0,extrasProv:0,extrasDesc:0};lst.forEach(x=>Object.keys(sub).forEach(k=>sub[k]+=x.m[k]||0));
    const subCampos={};campos.forEach(c=>{subCampos[c.id]=lst.reduce((s,x)=>s+valCampo(x.f,c),0);});
    const rows=lst.map(({f,i,m})=>{const pg=!!(f.pagosMes&&f.pagosMes[ym]);const fr=f.freq||'mensal';
      const extrasTip=(m.extrasDet||[]).map(d=>(d.tipo==='desconto'?'− ':'+ ')+d.nome+' '+fmtBRL(d.valor)).join(' · ');
      let pagoCel;
      if(fr==='mensal')pagoCel=`<button class="icon-btn" onclick="funcTogglePago(${i})" title="Marcar como ${pg?'pendente':'pago'} em ${ymLabel(ym)}" style="white-space:nowrap;width:auto;padding:0 10px;${pg?'background:var(--green-bg);color:var(--green);border-color:var(--green)':''}">${pg?'✓ Pago':'○ Pendente'}</button>`;
      else{const pt=funcPagoTotal(f,ym),np=funcPagtos(f,ym).length;const parcial=pt>0&&!pg;
        pagoCel=`<button class="icon-btn" onclick="funcPagtosModal(${i})" title="${FREQ_LABEL[fr]} · ${np} pagamento(s) em ${ymLabel(ym)} · clique para registrar" style="white-space:nowrap;width:auto;padding:0 10px;line-height:1.2;${pg?'background:var(--green-bg);color:var(--green);border-color:var(--green)':parcial?'background:var(--amber-bg);color:var(--amber);border-color:var(--amber)':''}">${pg?'✓ ':parcial?'◐ ':'○ '}${np?fmtBRL(pt):'Registrar'}<br><span style="font-size:9.5px;opacity:.8">${FREQ_LABEL[fr].toLowerCase()} · ${np} pagto${np===1?'':'s'}</span></button>`;}
      return `<tr style="border-top:1px solid var(--line)">
      <td style="padding:8px 10px;min-width:190px"><div style="font-weight:600;font-size:13px;white-space:nowrap">${esc(f.nome||'—')}</div><div style="font-size:11px;color:var(--soft);white-space:nowrap">${esc(f.cargo||'')}${f.regime&&f.regime!=='CLT'?` · ${esc(f.regime)}`:''}</div></td>
      <td class="num">${fmtBRL(m.bruto)}</td><td class="num">${fmtBRL(m.porFora)}</td><td class="num" style="color:${m.vales>0?'var(--red)':'var(--soft)'}">${fmtBRL(m.vales)}</td><td class="num" style="color:${m.consumo>0?'var(--red)':'var(--soft)'}">${fmtBRL(m.consumo)}</td><td class="num">${fmtBRL(m.beneficios)}</td>
      ${campos.map(c=>{const v=valCampo(f,c);return `<td class="num" style="color:${corCampo(c,v)}">${fmtBRL(v)}</td>`;}).join('')}
      <td class="num" style="color:var(--muted)">${fmtBRL(m.inss)}</td><td class="num" style="color:var(--muted)">${fmtBRL(m.fgts)}</td><td class="num" style="color:var(--muted)">${fmtBRL(m.prov)}</td>
      <td class="num"><b>${fmtBRL(m.liquido)}</b></td><td class="num"><b style="color:var(--navy);font-family:var(--font-num);font-variant-numeric:tabular-nums">${fmtBRL(m.total)}</b></td>
      <td style="text-align:center">${pagoCel}</td>
      <td><span style="display:inline-flex;gap:4px"><button class="icon-btn" title="Extras do mês (horas extras, DSR, descontos…)" onclick="funcExtrasModal(${i})" style="width:auto;padding:0 7px;font-size:10.5px;font-weight:700;${m.extrasProv||m.extrasDesc?'color:var(--navy);border-color:var(--navy)':''}">＋/−</button><button class="icon-btn" title="Lançar encargos e despesas deste colaborador (INSS, FGTS, férias, 13º, provisão, benefícios)" onclick="funcDespModal(${i})" style="width:auto;padding:0 8px;font-size:10.5px;font-weight:700;${funcDespLancados(f,ym).length?'color:var(--green);border-color:var(--green)':''}">Encargos${funcDespLancados(f,ym).length?' ✓':''}</button><button class="icon-btn" title="Editar" onclick="funcEdit(${i})">${icoEdit}</button><button class="mini-del" title="Remover" onclick="funcDel(${i})">${icoX}</button></span></td>
    </tr>`;}).join('');
    return `<tr><td colspan="${13+campos.length}" style="padding:14px 10px 4px;font-size:11px;color:var(--gold);text-transform:uppercase;letter-spacing:.6px;font-weight:700">${cat} <span style="color:var(--soft);margin-left:6px;font-weight:600;letter-spacing:0">${lst.length} ${lst.length===1?'pessoa':'pessoas'}</span></td></tr>
    ${rows}
    <tr style="background:rgba(29,53,115,.04)"><td style="padding:8px 10px;font-size:11.5px;color:var(--muted);font-weight:600">Subtotal ${cat}</td><td class="num">${fmtBRL(sub.bruto)}</td><td class="num">${fmtBRL(sub.porFora)}</td><td class="num" style="color:var(--red)">${fmtBRL(sub.vales)}</td><td class="num" style="color:var(--red)">${fmtBRL(sub.consumo)}</td><td class="num">${fmtBRL(sub.beneficios)}</td>${campos.map(c=>`<td class="num" style="color:${corCampo(c,subCampos[c.id])}">${fmtBRL(subCampos[c.id])}</td>`).join('')}<td class="num">${fmtBRL(sub.inss)}</td><td class="num">${fmtBRL(sub.fgts)}</td><td class="num">${fmtBRL(sub.prov)}</td><td class="num"><b>${fmtBRL(sub.liquido)}</b></td><td class="num"><b style="color:var(--navy)">${fmtBRL(sub.total)}</b></td><td></td><td></td></tr>`;
  }).join('');
  return `<div class="card card-pad" style="max-width:1320px">
    <div class="section-head"><div><div class="ttl">Folha de pagamento</div><div class="desc">Controle mensal. Marque <b>Pago</b> para registrar o pagamento, com opção de lançar no DRE.</div><div class="desc" data-folha-dre style="margin-top:3px">O que você lança daqui entra no ${podeAbrirDre()?`<a onclick="go('dre')" style="color:var(--gold);font-weight:600;cursor:pointer">DRE do Financeiro</a>`:'DRE do Financeiro'}: salários em <b>Mão-de-Obra</b>; encargos em <b>Encargos Sociais</b> e <b>Benefícios</b>.</div></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <input type="month" class="input" style="max-width:170px" value="${ym}" onchange="folhaYM=this.value;if(current==='folha')viewFolha();else viewFinanceiro()">
        <button class="btn btn-ghost btn-sm" onclick="funcCatsModal()">${icoEdit} Categorias</button>
        <button class="btn btn-ghost btn-sm" onclick="folhaCamposModal()" title="Horas extras, DSR, adicionais, descontos…">＋/− Campos extras</button>
        ${current==='folha'?'':`<button class="btn btn-primary btn-sm" onclick="funcEdit(null)">${icoPlus} Novo funcionário</button>`}
      </div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:14px 0 18px">
      <div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px"><div style="font-size:11px;color:var(--soft);text-transform:uppercase;letter-spacing:.4px;font-weight:700">Bruto total</div><div style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:17px;letter-spacing:-.02em;white-space:nowrap;font-weight:600;margin-top:3px">${fmtBRL(tot.bruto)}</div></div>
      <div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px"><div style="font-size:11px;color:var(--soft);text-transform:uppercase;letter-spacing:.4px;font-weight:700">Líquido a pagar</div><div style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:17px;letter-spacing:-.02em;white-space:nowrap;font-weight:600;color:var(--green);margin-top:3px">${fmtBRL(tot.liquido)}</div><div style="font-size:10.5px;color:var(--soft);margin-top:2px">${pagos}/${ativos.length} pagos</div></div>
      <div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px"><div style="font-size:11px;color:var(--soft);text-transform:uppercase;letter-spacing:.4px;font-weight:700">INSS</div><div style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:17px;letter-spacing:-.02em;white-space:nowrap;font-weight:600;margin-top:3px">${fmtBRL(tot.inss)}</div></div>
      <div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px"><div style="font-size:11px;color:var(--soft);text-transform:uppercase;letter-spacing:.4px;font-weight:700">FGTS</div><div style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:17px;letter-spacing:-.02em;white-space:nowrap;font-weight:600;margin-top:3px">${fmtBRL(tot.fgts)}</div></div>
      <div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px"><div style="font-size:11px;color:var(--soft);text-transform:uppercase;letter-spacing:.4px;font-weight:700">Provisões 13º+Férias</div><div style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:17px;letter-spacing:-.02em;white-space:nowrap;font-weight:600;margin-top:3px">${fmtBRL(tot.prov)}</div></div>
      <div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:linear-gradient(135deg,rgba(29,53,115,.08),transparent)"><div style="font-size:11px;color:var(--soft);text-transform:uppercase;letter-spacing:.4px;font-weight:700">Custo total da empresa</div><div style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:18px;letter-spacing:-.02em;white-space:nowrap;font-weight:600;color:var(--navy);margin-top:3px">${fmtBRL(tot.total)}</div></div>
    </div>
    ${ativos.length>8?buscaLista('Buscar funcionário','#folhaTb','','margin-bottom:10px'):''}${ativos.length?`<div class="folha-scroll"><table class="tc" style="width:100%;border-collapse:collapse;font-size:12.5px"><thead>${head}</thead><tbody id="folhaTb">${rowsByCat}</tbody></table></div>`:`<div style="text-align:center;padding:36px 0;color:var(--soft)">${todos.length?`Nenhum funcionário ativo em <b>${ymLabel(ym)}</b>. Selecione outro mês ou cadastre.`:'Nenhum funcionário cadastrado.'} <a class="tag tag-gold" style="cursor:pointer" onclick="funcEdit(null)">Adicionar →</a></div>`}
    <details class="ux-ajuda"><summary>Como funciona</summary><div style="font-size:11.5px;color:var(--soft);margin-top:14px;border-top:1px solid var(--line);padding-top:10px;line-height:1.55">
      os funcionários aparecem a partir do <b>mês de cadastro</b> (início). Marcar como pago abre a opção de também lançar no DRE. Excluir pergunta se quer remover só dos meses posteriores ou completamente.<br>
      <b>Encargos:</b> em cada colaborador, lança no DRE as despesas ligadas a ele (INSS, FGTS, férias, 13º, provisionamento, vale-transporte, benefícios, vale/adiantamento) com os valores já calculados; lançar de novo no mesmo mês substitui o anterior. <b>Campos extras (＋/−):</b> horas extras, DSR, adicionais e descontos são lançados por funcionário e por mês; proventos marcados como "base de encargos" entram no cálculo de INSS, FGTS e provisões. <b>Quinzenal, semanal e diário:</b> cada pagamento é registrado com data e valor (e lançado no DRE e no Fluxo na data em que saiu); o mês fica <b>✓</b> quando a soma alcança o líquido.<br>
      <b>Como calculamos:</b> INSS pela tabela progressiva 2026 sobre o bruto (CLT). FGTS, INSS patronal e provisões de 13º/férias saem dos percentuais das <b>Configurações financeiras</b> (padrão: FGTS 8%, INSS patronal 0% e provisões 11,11% = 13º 8,33% + terço de férias 2,78%) sobre o bruto — o salário de férias já está nos 12 salários, por isso provisionamos só o adicional. <b>Por Fora</b> não entra na base de INSS/FGTS/provisões. <b>Vales</b> e <b>Consumo</b> reduzem o líquido. Freelancers/PJ não têm encargos.
    </div></details>
  </div>`;
}
function syncContaLanc(key,conta){
  // cria/atualiza/remove o lançamento automático espelhando a conta paga/recebida
  const old=(DB.lancamentos||[]).find(l=>l.fromConta===conta.id);
  DB.lancamentos=(DB.lancamentos||[]).filter(l=>l.fromConta!==conta.id&&!(old&&l.fromTaxa===old.id));
  const ativo=key==='contasPagar'?conta.pago:conta.recebido;
  if(ativo&&(conta.valor||0)>0){
    const novo={id:uid(),fromConta:conta.id,data:conta.vencimento||hojeISO(),
      grupo:conta.grupo||(key==='contasPagar'?'Despesas Gerais':'Receita'),sub:subDoGrupo(conta.grupo||(key==='contasPagar'?'Despesas Gerais':'Receita'),conta.sub),
      descricao:conta.descricao||'',valor:conta.valor||0,forma:conta.forma||''};
    if(conta.pagoEm)novo.caixaEm=conta.pagoEm;   // DRE no vencimento; Fluxo de Caixa na data em que foi paga (#25)
    DB.lancamentos.push(novo);syncTaxaLanc(novo);
  }
}
function contaToggle(key,i,volta){if(!podeFinPagto())return toast('Só quem tem a permissão "definir pagamentos" dá baixa');const row=DB.fin[key][i];if(!row)return;const cf=key==='contasPagar'?'pago':'recebido';
  if(!row[cf]){if(!row.id)row.id=uid();return baixaModal({conta:{key,id:row.id},volta:volta||'lista'});}   // dar baixa: pergunta como e quando (#25)
  row[cf]=false;delete row.pagoEm;delete row.pagoForma;delete row.pagoPor;syncContaLanc(key,row);save();viewFinanceiro();if(volta==='conta')contaModal(key,i);}
function contaSetGrupo(key,i,g){const row=DB.fin[key][i];row.grupo=g;const subs=(DB.categorias[g]||{subs:[]}).subs;if(!subs.includes(row.sub))row.sub=subs[0]||'';
  if(row[key==='contasPagar'?'pago':'recebido'])syncContaLanc(key,row);save();viewFinanceiro();}
function contaResync(key,i){const row=DB.fin[key][i];if(row[key==='contasPagar'?'pago':'recebido'])syncContaLanc(key,row);finTouch();}
