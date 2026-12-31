/* ===== Contas a pagar/receber em LISTA ÚNICA (12/11/2026) =====
   Antes eram dois blocos: "Parcelas de lançamentos" (vêm de nota, já no DRE) e "Contas avulsas" (custo fixo recorrente ou digitada,
   só viram lançamento ao dar baixa; a de pagar em aberto já soma no DRE do vencimento, por contasAbertas). Agora é uma lista só, por vencimento, com a origem em etiqueta: NOTA, CUSTO FIXO ou MANUAL.
   A conta (custo fixo/manual) é editada no modal contaModal, com os mesmos gravadores de antes (contaResync, contaSetGrupo, cpVenc). */
function cpListaHTML(key,parc,all,noPer,okB){okB=okB||(()=>true);const isPagar=key==='contasPagar',cf=isPagar?'pago':'recebido',fLabel=isPagar?'Pago':'Recebido',hoje=hojeISO(),PR=finRange(),rng=finRangeAtivo(),mob=ehMobile();
  const grupos=window._liqG=liqAgrupar(parc);const itens=[];
  grupos.forEach((g,gi)=>itens.push({t:'nota',data:g.data||'',g,gi}));
  all.forEach((row,i)=>{if(!row)return;if(((row.vencimento&&!noPer(row))||!finFiltroOk(row)||!okB(row))&&!cpMostrar.has(row.id))return;itens.push({t:row.fromRec?'fixo':row.recGrupo?'rec':'manual',data:row.vencimento||'',row,i});});
  itens.sort((a,b)=>(a.data||'9999-99-99').localeCompare(b.data||'9999-99-99')||((a.t==='nota'?0:1)-(b.t==='nota'?0:1)));
  const gU='92px 1.8fr 112px 124px 1.1fr 112px 34px';
  /* a conta a pagar em aberto já conta no DRE do mês do vencimento (contasAbertas); a receber, só quando recebida */
  const noDre=isPagar?'Em aberto, já conta no DRE do mês do vencimento. Entra no Fluxo quando você marca como pago.':'Ainda não está no DRE: entra no DRE e no Fluxo quando você marca como recebido.';
  const ET={nota:['NOTA','tag-gray','Veio de uma nota já lançada. O valor já está no DRE na data da nota: dar baixa move só o Fluxo de Caixa.'],vendas:['VENDAS','tag-gray','Vendas já lançadas. Dar baixa registra a entrada do dinheiro no Fluxo de Caixa.'],
    rec:['RECORRENTE','tag-navy','Conta que se repete, criada em Contas a Pagar. '+noDre],
    fixo:['CUSTO FIXO','tag-navy','Gerada pelo cadastro de Custos Fixos. '+noDre],manual:['MANUAL','tag-gold','Conta lançada à mão. '+noDre]};
  const etq=k=>`<span class="tag ${ET[k][1]}" style="font-size:9px;letter-spacing:.3px;white-space:nowrap" title="${esc(ET[k][2])}">${ET[k][0]}</span>`;
  const btn=(feito,js,dica)=>`<button class="icon-btn" onclick="${js}" title="${esc(dica)}" style="white-space:nowrap;width:auto;padding:0 10px;${feito?'background:var(--green-bg);color:var(--green);border-color:var(--green)':''}">${feito?'✓ ':'○ '}${fLabel}</button>`;
  const linha=it=>{let k,abre,desc,mini,venc,atras,valorH,cat,feito,baixa,selos='';
    if(it.t==='nota'){const g=it.g;k=g.vendas?'vendas':'nota';abre=`liqDetalhe(${it.gi})`;desc=g.nome+(g.n>1?' · '+(g.idx+1)+'/'+g.n:'');feito=g.pago;atras=!g.pago&&!g.semData&&g.data<hoje;venc=g.semData?'<span class="cp-semdata" style="color:var(--red);font-weight:700" title="Esta parcela está sem data de vencimento. Ela aparece na data do lançamento. Abra a nota e informe a data.">⚠ sem data</span>':fmtDataBR(g.data);cat=g.cat;
      selos=g.vendas?`<span class="tag tag-navy" style="font-size:9px;letter-spacing:.3px;flex:0 0 auto">${g.itens.length} VENDA${g.itens.length>1?'S':''}</span>`:g.itens.length>1?`<span class="tag tag-gray" style="font-size:9px;letter-spacing:.3px;flex:0 0 auto">${g.itens.length} ITENS</span>`:'';
      mini=liqMiniInfo(g)+bolSelo(bolDeG(g))+(g.semData?` · <a href="#" class="cp-semdata-atalho" onclick="event.stopPropagation();${podeFinNota()?`semDataAbrir('${g.ids[0]}')`:`liqIrParaNota('${g.ids[0]}')`};return false" style="color:var(--red);font-weight:600">${podeFinNota()?'abrir a nota e informar a data':'ver a nota'}</a>`:'');
      valorH=fmtBRL(g.valor)+(g.extras?` <span class="tag tag-gold" style="font-size:9px;padding:0 5px" title="${esc('Nota '+fmtBRL(g.base)+' · '+liqExtrasTxt(g.itens.map(x=>x.liq).reduce((a,x)=>({juros:(+a.juros||0)+(+x.juros||0),multa:(+a.multa||0)+(+x.multa||0),desconto:(+a.desconto||0)+(+x.desconto||0)}),{}))+' = cobrança '+fmtBRL(g.valor))}">J/M/D</span>`:'')+(g.obs?` <span title="${esc(g.obs)}" style="cursor:help">📝</span>`:'');
      baixa=btn(feito,`liqTogglePagoMulti('${g.ids.join(',')}',${g.idx})`,(feito?'Desfazer a baixa':'Marcar como '+fLabel.toLowerCase())+(g.itens.length>1?' (todos os itens da nota)':''));}
    else{const row=it.row;k=it.t;abre=`contaModal('${key}',${it.i})`;desc=(row.descricao||'(sem descrição)')+(row.recGrupo?' · '+row.recK+'/'+row.recN:'');feito=!!row[cf];atras=!feito&&!!row.vencimento&&row.vencimento<hoje;
      venc=row.vencimento?fmtDataBR(row.vencimento):'<span style="color:var(--amber)">sem vencimento</span>';cat=(row.grupo||'')+(row.sub?' · '+row.sub:'');
      mini=(row.fornecedor?esc(row.fornecedor)+' · ':'')+(feito?'já no DRE e no Fluxo':!isPagar?'ainda fora do DRE':row.vencimento?'no DRE, fora do Fluxo':'sem data, fora do DRE')+(row.forma?' · '+(feito&&row.pagoForma?'previsto: ':'')+esc(row.forma):'')+(feito&&row.pagoForma?' · '+(isPagar?'pago: ':'recebido: ')+esc(row.pagoForma)+(row.pagoEm?' em '+fmtDataBR(row.pagoEm):''):'')+(row.vencimento&&!noPer(row)?' · <span style="color:var(--gold)">vence em outro mês</span>':'')+bolSelo(bolDeConta(row.id));
      valorH=(+row.valor>0)?fmtBRL(row.valor):'<span style="color:var(--amber)">sem valor</span>';
      baixa=btn(feito,`contaToggle('${key}',${it.i})`,feito?'Desfazer a baixa':'Marcar como '+fLabel.toLowerCase()+(isPagar?': registra a saída no Fluxo':': lança no DRE e no Fluxo'));}
    const vencH=`<span style="${atras?'color:var(--red);font-weight:600':''}">${atras?'⚠ ':''}${venc}</span>`;
    if(mob)return `<div style="padding:11px 0;border-bottom:1px solid var(--line)">
        <div onclick="${abre}" style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;cursor:pointer"><div style="min-width:0;font-size:13.5px;font-weight:600;color:var(--navy);overflow-wrap:anywhere">${esc(desc)}</div><div style="font-size:14px;font-weight:700;white-space:nowrap">${valorH}</div></div>
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:center;margin-top:7px"><div class="gp-mini" style="min-width:0;line-height:1.6">${etq(k)} ${vencH}${mini?' · '+mini:''}</div><div style="flex:0 0 auto">${baixa}</div></div></div>`;
    return `<div class="comp-row" style="grid-template-columns:${gU};align-items:center">
        <div>${etq(k)}</div>
        <div onclick="${abre}" style="min-width:0;font-size:12.5px;display:flex;flex-direction:column;align-items:flex-start;gap:2px;cursor:pointer" title="Abrir os detalhes · ${esc(desc)}"><span style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--navy);font-weight:600">${esc(desc)}</span>${selos}<span class="gp-mini" style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${mini}</span></div>
        <div style="font-size:12.5px">${vencH}</div>
        <div style="font-size:12.5px;font-weight:600">${valorH}</div>
        <div style="font-size:11.5px;color:var(--soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(cat)}">${esc(cat)}</div>
        ${baixa}
        <button class="icon-btn" title="Ver detalhes" onclick="${abre}" style="font-size:16px;font-weight:700">›</button>
      </div>`;};
  const a=liqAtrasadasAntes(isPagar?'pagar':'receber',PR.de);
  const tpA=isPagar?'pagar':'receber';   /* #464: o aviso das atrasadas de antes do período vai para a região de avisos, com a ação que volta o período */
  return `${a.n?avisoDaTela({id:'avCpAntes',classe:'cp-antes-aviso',tipo:'atencao',fixo:true,titulo:a.n+(a.n===1?' parcela em atraso':' parcelas em atraso')+' antes de '+fmtDataBR(liqAtrasoCorte(PR.de))+' · '+fmtBRL(a.v),
      texto:'Seguem sem baixa e ficam fora do período escolhido. Volte o período para regularizar.',acoes:[{rotulo:'Ver as atrasadas',primaria:true,fn:()=>finVerAtrasadas(tpA)}],
      ignorar:'aparelho',chave:'cpAntes:'+tpA+':'+PR.de+':'+a.n+':'+(+a.v).toFixed(2),vale:()=>current==='financeiro'&&finTab===tpA&&liqAtrasadasAntes(tpA,finRange().de).n>0}):''}
    <div class="comp-row mob-head" style="grid-template-columns:${gU};font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);padding:0 2px 4px"><span>Origem</span><span>Descrição</span><span>Vencimento</span><span>Valor</span><span>Categoria</span><span>Situação</span><span></span></div>
    ${itens.length?itens.map(linha).join(''):`<div style="font-size:13px;color:var(--soft);padding:10px 0 6px">Nenhuma conta ${cpSit(key)==='pagas'?(isPagar?'paga':'recebida'):cpSit(key)==='aberto'?'em aberto':(isPagar?'a pagar':'a receber')} ${rng?'neste período':'neste mês'}${finFiltroAtivo()?' com esses filtros':''}.${cpSit(key)==='aberto'?` <a class="gp-link" onclick="cpSitSet('${key}','todas')">Ver também as ${isPagar?'pagas':'recebidas'}</a>`:''}</div>`}
    <button class="btn btn-ghost btn-sm" onclick="finAddConta('${key}')" style="margin-top:10px">${icoPlus} Nova conta</button>
    <details class="ux-ajuda"><summary>O que significam as etiquetas</summary><div style="font-size:11.5px;color:var(--soft);margin-top:10px;line-height:1.6">${isPagar?`${etq('nota')} já está no DRE desde a data da nota: dar baixa move só o Fluxo de Caixa. ${etq('fixo')}, ${etq('rec')} e ${etq('manual')} em aberto já contam no DRE do mês do vencimento e entram no Fluxo quando você marca como <b>pago</b>.`:`${etq('vendas')} e ${etq('nota')} já estão no DRE: dar baixa move só o Fluxo de Caixa. ${etq('manual')} ainda não está no DRE: entra no DRE e no Fluxo quando você marca como <b>recebido</b>.`}</div></details>`;}
function finAddConta(key){DB.fin[key]=DB.fin[key]||[];const r=FIN_TEMPLATES[key]();if(!r.id)r.id=uid();DB.fin[key].push(r);cpMostrar.add(r.id);save();viewFinanceiro();contaModal(key,DB.fin[key].length-1);}
function contaModalFechar(){if(contaRepAoFechar())return;closeModal();viewFinanceiro();}
function contaModalExcluir(key,i){const row=((DB.fin||{})[key]||[])[i];if(!row)return;
  if(key==='contasPagar'&&row.fromRec){closeModal();deleteConta(key,i);return;}   // custo fixo: o próprio Flow pergunta se apaga só este mês ou a recorrência
  if(key==='contasPagar'&&row.recGrupo)return contaRepExcluirModal(row.id);
  if(!confirm('Excluir a conta "'+(row.descricao||'sem descrição')+'"?'))return;closeModal();deleteConta(key,i);}
function contaModal(key,i){const row=((DB.fin||{})[key]||[])[i];if(!row)return;if(!row.id){row.id=uid();save();}
  const pg=key==='contasPagar',cf=pg?'pago':'recebido',feito=!!row[cf],fixo=!!row.fromRec;BOL_ALVO={tipo:'conta',chave:key,id:row.id};
  const grupos=ordPt(Object.keys(DB.categorias||{})),subs=ordPt((DB.categorias[row.grupo]||{subs:[]}).subs);const at=v=>String(v==null?'':v).replace(/"/g,'&quot;');
  modal(`<div class="modal-head"><h3>${pg?'Conta a pagar':'Conta a receber'}</h3><button class="x" onclick="contaModalFechar()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:12.5px;line-height:1.6;margin-bottom:14px"><span class="tag ${fixo||row.recGrupo?'tag-navy':'tag-gold'}" style="font-size:9px;letter-spacing:.3px">${fixo?'CUSTO FIXO':row.recGrupo?'RECORRENTE':'MANUAL'}</span> ${fixo?'Gerada pelo cadastro de Custos Fixos'+(row.mesRef?' para '+esc(mesNomeYM(row.mesRef)):'')+'. Alterar aqui muda só este mês.':'Conta lançada à mão.'} ${feito?`<b style="color:var(--green)">${pg?'Paga':'Recebida'}: já está no DRE e no Fluxo.</b>${row.pagoForma?' '+(pg?'Pago':'Recebido')+' em <b>'+esc(row.pagoForma)+'</b>'+(row.pagoEm?' no dia '+fmtDataBR(row.pagoEm):'')+(row.forma&&row.forma!==row.pagoForma?' (previsto: '+esc(row.forma)+')':'')+'.':''}`:pg?'Em aberto, já conta no DRE do mês do vencimento. Entra no Fluxo quando você marcar como paga.':'Ainda não está no DRE: entra no DRE e no Fluxo quando você marcar como recebida.'}</div>
    <div class="field"><label>Descrição</label><input class="input" id="ct_desc" value="${at(row.descricao)}" placeholder="Ex.: Aluguel, energia, contador" oninput="DB.fin.${key}[${i}].descricao=this.value;contaResync('${key}',${i})"></div>
    ${pg&&(contaRepLigado()||row.recGrupo||row.fornecedor)?`<div class="field"><label>Fornecedor <span class="hint">opcional</span></label><input class="input" id="ct_forn" list="forn_dl" value="${esc(row.fornecedor||'')}" placeholder="Para quem é o pagamento" oninput="DB.fin.${key}[${i}].fornecedor=this.value;contaResync('${key}',${i})">${fornDatalist()}</div>`:''}
    <div class="grid-2">
      <div class="field"><label>Categoria</label><select class="input" onchange="contaSetGrupo('${key}',${i},this.value);contaModal('${key}',${i})">${grupos.map(g=>`<option ${g===row.grupo?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
      <div class="field"><label>Subcategoria</label><select class="input" onchange="DB.fin.${key}[${i}].sub=this.value;contaResync('${key}',${i})">${subs.map(s=>`<option ${s===row.sub?'selected':''}>${esc(s)}</option>`).join('')||'<option value="">—</option>'}</select></div>
    </div>
    <div class="grid-2">
      <div class="field"><label>Vencimento</label><input type="date" class="input" value="${at(row.vencimento)}" onchange="cpVenc('${key}',${i},this.value);bolSecRender();contaRepPrev()"></div>
      <div class="field"><label>Valor</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="numeric" value="${fmtMoneyInput(row.valor||0)}" oninput="DB.fin.${key}[${i}].valor=moneyMask(this);contaResync('${key}',${i});contaRepPrev()" onblur="bolSecRender()"></div></div>
    </div>
    <div class="field"><label>Forma de pagamento</label>${formaSelect(row.forma,`DB.fin.${key}[${i}].forma=this.value;contaResync('${key}',${i})`,key==='contasReceber'?'receber':'pagar')}</div>
    ${pg?`<div id="ctRep">${contaRepHTML(row)}</div>`:''}
    <div id="bolSec">${bolSecHTML()}</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" style="color:var(--red);margin-right:auto" onclick="contaModalExcluir('${key}',${i})">Excluir</button><button class="btn btn-ghost" onclick="contaModalFechar()">Fechar</button><button class="btn ${feito?'btn-ghost':'btn-primary'}" onclick="contaToggle('${key}',${i},'conta')">${feito?'Desfazer a baixa':(pg?'Marcar como paga':'Marcar como recebida')}</button></div>`,true,true);}
function bolContaModal(chave,i){contaModal(chave,i);}
/* ===== Boleto já no lançamento da nota (12/11/2026) =====
   Na tela de parcelamento cada parcela ganha o botão ▥. O boleto fica no rascunho da parcela (x.bol = {linha, cod, anexos}),
   viaja junto pelos mesmos caminhos do juros/multa (liqExtrasDe) e, na primeira gravação, bolColher() o move para DB.boletos. */
function bolRascTem(x){return !!(x&&x.bol&&(x.bol.linha||(x.bol.anexos||[]).length));}
function bolRascAbrir(i,k){const x=((lmRow(i)||{}).parcelasLista||[])[k];if(!x)return;bolRascFechar(true);BOL_ALVO={tipo:'rasc',i,k};
  const d=document.createElement('div');d.id='bolRasc';d.style.cssText='position:fixed;inset:0;z-index:1100;background:rgba(16,32,63,.5);display:flex;align-items:flex-start;justify-content:center;padding:34px 12px;overflow-y:auto';
  d.innerHTML=`<div class="modal wide" style="max-width:720px"><div class="modal-head"><h3>Boleto da parcela ${k+1}</h3><button class="x" onclick="bolRascFechar()">${icoX}</button></div>
    <div class="modal-body"><div style="font-size:12.5px;color:var(--muted)">Vence em ${fmtDataBR(x.data)} · ${fmtBRL(liqCobr(x))}. O boleto e os anexos ficam guardados quando você salvar o lançamento.</div><div id="bolSec">${bolSecHTML()}</div></div>
    <div class="modal-foot"><button class="btn btn-primary" onclick="bolRascFechar()">Concluir</button></div></div>`;
  document.body.appendChild(d);}
function bolRascFechar(semRender){const d=document.getElementById('bolRasc');if(d)d.remove();if(BOL_ALVO&&BOL_ALVO.tipo==='rasc'){const i=BOL_ALVO.i;BOL_ALVO=null;if(!semRender){try{if(document.querySelector('#modalRoot .pc-row')||document.getElementById('pc_n'))lmParcRender(i);}catch(e){}}}}
function bolColher(){if(!Array.isArray(DB.lancamentos))return 0;let n=0;
  DB.lancamentos.forEach(l=>{if(!l||!Array.isArray(l.liquidacoes))return;l.liquidacoes.forEach((q,idx)=>{if(!q||!q.bol)return;const d=q.bol;delete q.bol;if(!d||(!d.linha&&!(d.anexos||[]).length))return;
    const m=bolMapa();const k=nfKey(l.nfe)?'nf|'+nfKey(l.nfe)+'|'+(l.fornecedor||'').trim().toLowerCase():'id|'+l.id;const ids=nfKey(l.nfe)?notaItens(l.nfe,l.fornecedor).map(x=>x.id):[l.id];if(!ids.includes(l.id))ids.push(l.id);
    let r=Object.values(m).find(x=>x&&!x.conta&&(+x.idx||0)===idx&&(x.k===k||(x.ids||[]).some(id=>ids.includes(id))));
    if(!r){r={id:uid(),idx,anexos:[]};m[r.id]=r;}
    r.k=k;r.ids=[...new Set([...(r.ids||[]),...ids])];if(d.linha){r.linha=d.linha;r.cod=d.cod;r.em=d.em||hojeISO();r.por=d.por||quemSou();}
    r.anexos=(r.anexos||[]).concat((d.anexos||[]).filter(a=>a&&a.path&&!(r.anexos||[]).some(b=>b.path===a.path)));n++;});});
  return n;}
/* ===== Pesquisa única (pedido de cliente, 17/12/2026) =====
   Um campo só, que procura em tudo o que a conta mostra DENTRO do período escolhido: fornecedor, descrição, nº da nota, valor,
   datas, parcela, categoria, forma, observações, linha do boleto, CNPJ/CPF do beneficiário e o valor de cada item da nota. Aceita pedaço de palavra, sem diferenciar maiúscula nem acento;
   com mais de uma palavra, todas têm de aparecer. Soma-se aos outros filtros e tem o seu próprio "limpar" (não mexe neles).
   A pesquisa fica só na tela (não é gravada) e redesenha só os números e a lista, para o teclado do celular não fechar.
   Ela mora na MESMA caixa dos filtros (.cp-barra), logo acima da lista: é essa caixa que fica presa no topo ao rolar (thfBarras).
   Separada dos filtros por outro bloco, a barra presa quebra (smoke thead-fixo). */
const finBuscaQ={contasPagar:'',contasReceber:'',pend:''};
function buscaNorm(s){return (''+(s==null?'':s)).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();}
/* o mesmo valor do jeito que a pessoa pode digitar: 1.716,72 · 1716,72 · 1716.72 · R$ 1.716,72 */
function buscaValores(v,txt){v=Math.abs(+v||0);if(!v)return;const [i,d]=v.toFixed(2).split('.');const mil=i.replace(/\B(?=(\d{3})+(?!\d))/g,'.');txt.push('r$ '+mil+','+d,i+','+d,i+'.'+d);}
/* nº da nota como está escrito, só os dígitos e com ponto de milhar (977199 · 977.199) */
function buscaNF(nf,txt){const s=(''+(nf==null?'':nf)).trim();if(!s)return;const dg=s.replace(/\D/g,'').replace(/^0+/,'');txt.push('nf '+s);if(dg)txt.push(dg,dg.replace(/\B(?=(\d{3})+(?!\d))/g,'.'));}
/* CNPJ/CPF do beneficiário (cadastro do fornecedor ou o emitente das notas), cru e com pontuação: 12345678000190 · 12.345.678/0001-90.
   O mapa das notas varre todos os lançamentos: fica guardado enquanto a lista de lançamentos não muda (uma rodada da pesquisa). */
let _buscaDocC=null;
function buscaDocMapa(){const L=DB.lancamentos||[];if(_buscaDocC&&_buscaDocC.ref===L&&_buscaDocC.n===L.length&&Date.now()-_buscaDocC.t<5000)return _buscaDocC.m;
  const m=fornDocsDasNotas();_buscaDocC={ref:L,n:L.length,t:Date.now(),m};return m;}
function buscaDoc(nome,txt){try{if(!(nome||'').trim())return;const d=fornDoc(nome,buscaDocMapa()).doc;if(d)txt.push(d,docFmt(d));}catch(e){}}
function buscaFecha(txt,datas,parc){datas=[...new Set(datas.filter(d=>typeof d==='string'&&d.length===10))];return {txt:[...new Set(txt.map(buscaNorm).filter(Boolean))],datas,datasTxt:datas.map(fmtDataBR),parc};}
/* uma linha do Contas a Pagar/Receber que veio de nota (grupo de parcelas de liqAgrupar) */
function buscaAlvoG(g){const txt=[g.nome,g.cat,g.obs,g.vendas?'vendas':'nota'],datas=[g.semData?'':g.data],parc=[];if(g.n>1)parc.push((g.idx+1)+'/'+g.n);
  buscaValores(g.valor,txt);buscaValores(g.base,txt);let tot=0;
  g.itens.forEach(x=>{const l=x.lanc||{},q=x.liq||{};tot+=+l.valor||0;txt.push(l.fornecedor,l.descricao,l.grupo,l.sub,l.forma,l.obs,l.obsPagto,q.obs);buscaNF(l.nfe,txt);if(!g.vendas){buscaValores(l.valor,txt);buscaDoc(l.fornecedor,txt);}datas.push(l.data,q.data,q.pagoEm);});
  if(!g.vendas)buscaValores(tot,txt);   /* total dos itens da nota (a linha mostra "nota de … · total") */
  try{const b=bolDeG(g);if(b)txt.push(b.linha,b.cod);}catch(e){}
  return buscaFecha(txt,datas,parc);}
/* conta de custo fixo ou digitada à mão */
function buscaAlvoConta(key,row){const txt=[row.descricao,row.grupo,row.sub,row.forma,row.pagoForma,row.obs,row.fornecedor,row.fromRec?'custo fixo':row.recGrupo?'recorrente':'manual'],parc=[];if(row.recGrupo)parc.push(row.recK+'/'+row.recN);
  buscaValores(row.valor,txt);buscaDoc(row.fornecedor,txt);const m=/(\d{1,3})\/(\d{1,3})\s*$/.exec(row.descricao||'');if(m)parc.push((+m[1])+'/'+(+m[2]));
  try{const b=bolDeConta(row.id);if(b)txt.push(b.linha,b.cod);}catch(e){}
  return buscaFecha(txt,[row.vencimento,row.pagoEm],parc);}
/* nota aguardando definição de pagamento (grupo de pagtoPendentes) */
function buscaAlvoPend(g){const txt=[g.nome,g.cat,g.obs],datas=[g.data];buscaValores(g.valor,txt);
  g.itens.forEach(l=>{txt.push(l.fornecedor,l.descricao,l.grupo,l.sub,l.obs);buscaNF(l.nfe,txt);buscaValores(l.valor,txt);buscaDoc(l.fornecedor,txt);datas.push(l.data);});
  return buscaFecha(txt,datas,[]);}
/* um termo: "2/2" é parcela (ou dia/mês); "17/12/2026" é data; o resto procura pedaço de texto, de valor e de data */
function buscaTermoOk(a,t){const md=/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(t),mp=/^(\d{1,3})\/(\d{1,3})$/.exec(t);
  if(md){if(a.datas.includes((md[3].length===2?'20'+md[3]:md[3])+'-'+pad2(md[2])+'-'+pad2(md[1])))return true;}
  else if(mp){if(a.parc.includes((+mp[1])+'/'+(+mp[2])))return true;const dm='-'+pad2(mp[2])+'-'+pad2(mp[1]);if(a.datas.some(d=>d.endsWith(dm)))return true;}
  else if(a.datasTxt.some(d=>d.includes(t)))return true;
  return a.txt.some(x=>x.includes(t));}
function buscaOk(alvo,q){const ts=buscaNorm(q).split(' ').filter(Boolean);return !ts.length||ts.every(t=>buscaTermoOk(alvo,t));}
function finBuscaHTML(k,ph){const q=finBuscaQ[k]||'';
  return `<div class="fin-busca no-print"><input class="input ux-busca" id="finBusca_${k}" data-ff="busca" placeholder="${esc(ph)}" aria-label="${esc(ph)}" value="${esc(q)}" autocomplete="off" enterkeyhint="search" oninput="finBuscaDigita('${k}',this.value)"><button type="button" class="fin-busca-x" id="finBuscaX_${k}" ${q?'':'hidden'} onclick="finBuscaLimpa('${k}')" title="Limpar só a pesquisa (os outros filtros ficam)" aria-label="Limpar a pesquisa">✕</button></div>`;}
function finBuscaDigita(k,v){clearTimeout(window._fbT);window._fbT=setTimeout(()=>finBuscaSet(k,v),250);}
function finBuscaSet(k,v){finBuscaQ[k]=(v||'').slice(0,120);finBuscaAplica(k);}
function finBuscaLimpa(k){clearTimeout(window._fbT);finBuscaQ[k]='';const i=document.getElementById('finBusca_'+k);if(i){i.value='';try{i.focus();}catch(e){}}finBuscaAplica(k);}
/* redesenha só o que depende da pesquisa; se a tela na frente já é outra, não faz nada (o texto fica guardado para quando voltar) */
function finBuscaAplica(k){const x=document.getElementById('finBuscaX_'+k);if(x)x.hidden=!finBuscaQ[k];
  if(k==='pend'){const el=document.getElementById('pendCorpo'),ki=document.getElementById('pendKpis');if(ki)ki.innerHTML=pendKpisHTML();if(el)el.innerHTML=pendCorpoHTML();return;}
  const a=document.getElementById('cpKpis'),b=document.getElementById('cpLista'),c=document.getElementById('cpInfo');if(!a||!b||a.dataset.k!==k)return;
  const d=cpDados(k);a.innerHTML=cpKpisHTML(k,d);b.innerHTML=cpListaHTML(k,d.parc,d.all,d.noPer,d.okB);if(c)c.innerHTML=cpBuscaInfoHTML(k,d);}
/* "N resultados para …" com o limpar da pesquisa; sem nada no período, oferece procurar em todo o período */
function finBuscaInfoHTML(k,n,onde){const q=(finBuscaQ[k]||'').trim();if(!q)return '';
  return `<div class="fin-busca-info">${n?`<b>${n}</b> resultado${n>1?'s':''}`:'Nada encontrado'} para “${esc(q)}”${onde?' em '+esc(onde):''}. <a class="gp-link" onclick="finBuscaLimpa('${k}')">Limpar a pesquisa ✕</a>${!n&&onde&&finPerTipo()!=='tudo'?` <a class="gp-link" onclick="finPerEscolhe('tudo')">Procurar em todo o período</a>`:''}</div>`;}
/* números e listas do Contas a Pagar/Receber no período, já com os filtros e a pesquisa */
function cpDados(key){const isPagar=key==='contasPagar',cf=isPagar?'pago':'recebido';const ym=curYM();
  const all=DB.fin[key]||[];const PR=finRange(),rng=finRangeAtivo();const noPer=c=>!c.vencimento||(rng?(c.vencimento>=PR.de&&c.vencimento<=PR.ate):ymOf(c.vencimento)===ym);
  const q=(finBuscaQ[key]||'').trim();const sit=cpSit(key),sitOk=f=>sit==='todas'||(sit==='pagas'?!!f:!f);const okB=c=>sitOk(!!c[cf])&&(!q||buscaOk(buscaAlvoConta(key,c),q));
  const noMes=all.filter(c=>c&&noPer(c)&&finFiltroOk(c)&&okB(c));
  const total=noMes.reduce((s,c)=>s+(c.valor||0),0);
  const aberto=noMes.filter(c=>!c[cf]).reduce((s,c)=>s+(c.valor||0),0);
  const feito=noMes.filter(c=>c[cf]).reduce((s,c)=>s+(c.valor||0),0);
  let parc=liqDoPeriodo(isPagar?'pagar':'receber',PR.de,PR.ate,true).filter(x=>finFiltroOk(x.lanc)&&sitOk(!!x.liq.pago));let n=0;
  if(q){const fica=new Set();liqAgrupar(parc).forEach(g=>{if(buscaOk(buscaAlvoG(g),q)){n++;g.itens.forEach(x=>fica.add(x));}});parc=parc.filter(x=>fica.has(x));n+=noMes.length;}   /* a pesquisa olha a LINHA (a nota agrupada), como a pessoa vê */
  const pAberto=parc.filter(x=>!x.liq.pago).reduce((s,x)=>s+liqCobr(x.liq),0);
  const pFeito=parc.filter(x=>x.liq.pago).reduce((s,x)=>s+liqCobr(x.liq),0);
  return {isPagar,all,noPer,okB,parc,q,n,rng,sit,total:+(total+pAberto+pFeito).toFixed(2),aberto:+(aberto+pAberto).toFixed(2),feito:+(feito+pFeito).toFixed(2)};}
function cpKpisHTML(key,d){const isPagar=d.isPagar;const onde=(d.q?'pela pesquisa':d.rng?'no período':'no mês')+' · '+cpSitRot(d.sit,d.isPagar).toLowerCase();
  return finIndItensHTML([{rot:d.sit==='todas'?'Total':'Total ('+cpSitRot(d.sit,d.isPagar).toLowerCase()+')',val:fmtBRL(d.total),sub:onde},{rot:isPagar?'A pagar':'A receber',val:fmtBRL(d.aberto),cor:isPagar?'var(--red)':'var(--amber)',sub:'em aberto'},{rot:isPagar?'Pago':'Recebido',val:fmtBRL(d.feito),cor:'var(--green)',sub:'com baixa'}]);}
function cpBuscaInfoHTML(key,d){return finBuscaInfoHTML(key,d.n,finPerRotulo());}
/* Situação da lista (#491): Em aberto (padrão) · Pagas/Recebidas · Todas. A escolha fica por pessoa e aparelho (flow_cp_sit_<id>_<lista>), nunca no banco.
   Vale para a lista, a pesquisa e os indicadores do topo (que somam só o que a situação mostra). Conta recém-criada fica à vista até sair da tela (cpMostrar). */
function cpSitChave(key){return 'flow_cp_sit_'+String((PERFIL&&PERFIL.id)||DONO_UID||'local')+'_'+key;}
function cpSit(key){try{const v=localStorage.getItem(cpSitChave(key));if(v==='pagas'||v==='todas'||v==='aberto')return v;}catch(e){}return 'aberto';}
function cpSitRot(sit,isPagar){return sit==='pagas'?(isPagar?'Pagas':'Recebidas'):sit==='todas'?'Todas':'Em aberto';}
function cpSitHTML(key){const isP=key==='contasPagar',a=cpSit(key);
  return `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="gp-mini" style="font-weight:600">Situação</span>${subabasHTML([['aberto',cpSitRot('aberto',isP)],['pagas',cpSitRot('pagas',isP)],['todas',cpSitRot('todas',isP)]],a,k=>`cpSitSet('${key}','${k}')`,{rot:'Situação das contas',cls:'cp-sit'})}</div>`;}
function cpSitSet(key,v){try{localStorage.setItem(cpSitChave(key),v);}catch(e){}const el=document.getElementById('cpSit');if(el)el.innerHTML=cpSitHTML(key);finBuscaAplica(key);}
function finContas(key){
  const isPagar=key==='contasPagar';
  if(isPagar&&gerarRecorrentesMes(curYM()))save();
  const d=cpDados(key);
  return `${finIndHTML(cpKpisHTML(key,d),{id:'cpKpis',k:key,extra:finPeriodoHTML()})}<div class="card card-pad fin-tela" style="max-width:1220px">
    <div class="section-head" style="flex-wrap:wrap;gap:10px"><div><div class="ttl">${isPagar?'Contas a Pagar':'Contas a Receber'}</div><div class="desc">Previsão do que ainda ${isPagar?'sai':'entra'}. Dar baixa registra o dinheiro no Fluxo de Caixa, sem lançar de novo no DRE.</div></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${isPagar&&bolPode()?`<button class="btn btn-ghost btn-sm" onclick="bolBuscarModal()" title="Leia o boleto com o leitor de código de barras, com a câmera ou cole a linha digitável: o Flow acha de qual parcela ele é">▥ Ler boleto</button>`:''}<button class="btn btn-ghost btn-sm" onclick="cpImprimirModal('${isPagar?'pagar':'receber'}')" title="Lista de um dia ou período para imprimir ou salvar em PDF">🖨️ ${isPagar?'Imprimir pagamentos':'Imprimir recebimentos'}</button></div></div>
    ${isPagar?pagtoPendAviso():''}
    ${finBarraHTML({busca:finBuscaHTML(key,ehMobile()?'Pesquisar nota, valor, data…':isPagar?'Pesquisar por fornecedor, nota, valor, data, parcela, categoria…':'Pesquisar por cliente, descrição, valor, data, parcela, categoria…')})}
    <div id="cpSit" class="no-print" style="margin:2px 0 8px">${cpSitHTML(key)}</div>
    <div id="cpInfo">${cpBuscaInfoHTML(key,d)}</div>
    <div id="cpLista">${cpListaHTML(key,d.parc,d.all,d.noPer,d.okB)}</div>
  </div>`;
}
function pad2(n){return String(n).padStart(2,'0');}
/* vencimento da conta avulsa: só recarrega a tela quando a data está completa (ano com 4 dígitos); se cair em outro mês,
   a linha continua visível até sair da tela, em vez de sumir no meio da digitação */
const cpMostrar=new Set();
function cpVenc(key,i,v){const row=(DB.fin[key]||[])[i];if(!row)return;row.vencimento=v||'';contaResync(key,i);
  if(!v||v.slice(0,4)<'1900')return;              // ainda digitando
  const ym=curYM();if(ymOf(v)!==ym){cpMostrar.add(row.id);toast('Vencimento em '+fmtDataBR(v)+': a conta fica na lista de '+mesNomeYM(ymOf(v))+'. Aqui ela continua visível até você sair da tela.',5000);}
  viewFinanceiro();}
function mesNomeYM(ym){const [y,m]=(ym||'').split('-');const N=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];return (N[(+m||1)-1]||'')+(y?'/'+y:'');}
/* ===== Impressão dos pagamentos de um dia ou período (parcelas de lançamentos + contas avulsas) ===== */
let cpImp={de:'',ate:'',modo:'todas',tipo:'pagar'};
function cpLinhasPeriodo(de,ate,modo,tipo){const out=[];const rec=(tipo||cpImp.tipo)==='receber';
  const parc=[];(DB.lancamentos||[]).forEach(l=>{if(!Array.isArray(l.liquidacoes)||!l.liquidacoes.length||(grupoTipo(l.grupo)==='receita')!==rec)return;
    l.liquidacoes.forEach((x,idx)=>{if(x&&x.data&&x.data>=de&&x.data<=ate)parc.push({lanc:l,idx,liq:x});});});
  liqAgrupar(parc).forEach(g=>{const ls=g.itens.map(x=>x.lanc);const l0=ls[0];
    const descs=[...new Set(ls.map(l=>(l.descricao||'').trim()).filter(Boolean))];
    if(g.vendas){out.push({data:g.data,forn:g.nome,desc:ls.length+' venda'+(ls.length>1?'s':'')+' lançada'+(ls.length>1?'s':'')+' · '+[...new Set(ls.map(l=>l.data))].sort().map(fmtDataBR).slice(0,4).join(', '),nf:'',parcela:'',forma:g.nome,valor:g.valor,pago:g.pago,cat:g.cat,origem:'parcela'});return;}
    out.push({data:g.data,forn:(l0.fornecedor||'').trim(),desc:ls.length>1?(ls.length+' itens da nota: '+descs.slice(0,3).join(', ')+(descs.length>3?'…':'')):(l0.descricao||''),nf:(l0.nfe||'').trim(),parcela:g.n>1?((g.idx+1)+'/'+g.n):'única',forma:(ls.map(l=>l.forma).find(Boolean)||''),valor:g.valor,pago:g.pago,cat:g.cat,origem:'parcela'});});
  (DB.fin[rec?'contasReceber':'contasPagar']||[]).forEach(c=>{if(!c.vencimento||c.vencimento<de||c.vencimento>ate||(grupoTipo(c.grupo)==='receita')!==rec)return;
    out.push({data:c.vencimento,forn:c.fornecedor||'',desc:c.descricao||'',nf:'',parcela:c.recGrupo?c.recK+'/'+c.recN:'',forma:c.forma||'',valor:+c.valor||0,pago:!!(rec?c.recebido:c.pago),cat:(c.grupo||'')+(c.sub?' · '+c.sub:''),origem:'avulsa'});});
  return out.filter(x=>modo==='abertas'?!x.pago:modo==='pagas'?x.pago:true).sort((a,b)=>a.data.localeCompare(b.data)||(a.forn||a.desc).localeCompare(b.forn||b.desc,'pt'));}
function cpImprimirModal(tipo){const h=hojeISO();cpImp.tipo=tipo==='receber'?'receber':'pagar';const rec=cpImp.tipo==='receber';cpImp.de=cpImp.de||h;cpImp.ate=cpImp.ate||h;
  modal(`<div class="modal-head"><h3>${rec?'Imprimir recebimentos':'Imprimir pagamentos'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:12px">Lista ${rec?'do que há a receber':'das contas com vencimento'} no dia ou período: ${rec?'origem (bandeira ou cliente)':'fornecedor'}, descrição, nota, parcela, forma e total. Para salvar em PDF, escolha "Salvar como PDF" na tela de impressão.</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${[['Hoje',0,0],['Amanhã',1,1],['Próximos 7 dias',0,6],['Este mês','M','M']].map(([l,a,b])=>`<button class="btn btn-ghost btn-sm" onclick="cpImpAtalho('${a}','${b}')">${l}</button>`).join('')}</div>
    <div class="grid-2">
      <div class="field"><label>De</label><input type="date" class="input" id="cp_de" value="${cpImp.de}"></div>
      <div class="field"><label>Até</label><input type="date" class="input" id="cp_ate" value="${cpImp.ate}"></div>
    </div>
    <div class="field"><label>Mostrar</label><select class="input" id="cp_modo">${[['todas','Todas as contas do período'],['abertas',rec?'Só em aberto (ainda não recebidas)':'Só em aberto (ainda não pagas)'],['pagas',rec?'Só as já recebidas':'Só as já pagas']].map(([k,l])=>`<option value="${k}" ${cpImp.modo===k?'selected':''}>${l}</option>`).join('')}</select></div>
    <div id="cp_prev" style="font-size:12.5px;color:var(--muted)"></div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="cpImprimir()">🖨️ Imprimir / PDF</button></div>`);
  ['cp_de','cp_ate','cp_modo'].forEach(id=>{const el=$('#'+id);if(el)el.addEventListener('change',cpImpPrevia);});cpImpPrevia();}
function cpImpAtalho(a,b){const h=hojeISO();let de,ate;if(a==='M'){de=h.slice(0,7)+'-01';const d=new Date(h.slice(0,4),+h.slice(5,7),0);ate=h.slice(0,7)+'-'+pad2(d.getDate());}else{de=diasSoma(h,+a);ate=diasSoma(h,+b);}
  $('#cp_de').value=de;$('#cp_ate').value=ate;cpImpPrevia();}
function cpImpLer(){cpImp.de=$('#cp_de').value||hojeISO();cpImp.ate=$('#cp_ate').value||cpImp.de;if(cpImp.ate<cpImp.de)cpImp.ate=cpImp.de;cpImp.modo=$('#cp_modo').value||'todas';return cpImp;}
function cpImpPrevia(){const c=cpImpLer();const ls=cpLinhasPeriodo(c.de,c.ate,c.modo);const el=$('#cp_prev');if(!el)return;
  const tot=ls.reduce((s,x)=>s+x.valor,0),ab=ls.filter(x=>!x.pago).reduce((s,x)=>s+x.valor,0);
  el.innerHTML=ls.length?`<b>${ls.length}</b> conta${ls.length>1?'s':''} · total <b>${fmtBRL(tot)}</b>${c.modo==='todas'?' · em aberto <b style="color:var(--red)">'+fmtBRL(ab)+'</b>':''}`:'Nenhuma conta nesse período com esse filtro.';}
function cpImprimir(){const c=cpImpLer();const ls=cpLinhasPeriodo(c.de,c.ate,c.modo);if(!ls.length)return toast('Nenhuma conta nesse período');
  const rest=(DB.conta&&DB.conta.restaurante)||'Restaurante';const umDia=c.de===c.ate;const rec=c.tipo==='receber';const W=rec?'Recebimentos':'Pagamentos';
  const titulo=umDia?W+' do dia '+fmtDataBR(c.de):W+' de '+fmtDataBR(c.de)+' a '+fmtDataBR(c.ate);
  const tot=ls.reduce((s,x)=>s+x.valor,0),ab=ls.filter(x=>!x.pago).reduce((s,x)=>s+x.valor,0),pg=tot-ab;
  const td=(t,st)=>`<td style="${st||''}">${t}</td>`;let rows='',dia=null,sub=0;
  const fechaDia=()=>{if(!umDia&&dia!=null)rows+=`<tr><td colspan="6" style="text-align:right;font-weight:700;background:#eef1f7">Subtotal ${fmtDataBR(dia)}</td><td style="text-align:right;font-weight:700;background:#eef1f7">${fmtBRL(sub)}</td><td style="background:#eef1f7"></td></tr>`;sub=0;};
  ls.forEach(x=>{if(x.data!==dia){fechaDia();dia=x.data;}sub+=x.valor;
    rows+=`<tr>${td(fmtDataBR(x.data),'white-space:nowrap')}${td(esc(x.forn)||'<span style="color:#888">—</span>')}${td(esc(x.desc)+(x.cat?'<div style="font-size:8.5px;color:#777">'+esc(x.cat)+'</div>':''))}${td(esc(x.nf)||'—','white-space:nowrap')}${td(x.parcela||'—','text-align:center;white-space:nowrap')}${td(esc(x.forma)||'—')}${td(fmtBRL(x.valor),'text-align:right;font-weight:700;white-space:nowrap')}${td(x.pago?(rec?'✓ receb.':'✓ pago'):'<span style="display:inline-block;width:11px;height:11px;border:1px solid #777;border-radius:2px;vertical-align:middle"></span>','text-align:center;white-space:nowrap;font-size:9.5px')}</tr>`;});
  fechaDia();
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<div class="dp">
    <div class="dp-bar"><div><div class="dp-t">${titulo}</div><div class="dp-sub">${rec?'CONTAS A RECEBER':'CONTAS A PAGAR'}${c.modo==='abertas'?' · SÓ EM ABERTO':c.modo==='pagas'?(rec?' · SÓ RECEBIDAS':' · SÓ PAGAS'):''}</div></div><div class="dp-rest">${esc(rest)}</div></div>
    <div class="dp-gold"></div>
    <div class="dp-meta"><span><b>${ls.length}</b> conta${ls.length>1?'s':''}</span><span><b>Total:</b> ${fmtBRL(tot)}</span>${c.modo==='todas'?`<span><b>Em aberto:</b> ${fmtBRL(ab)}</span><span><b>${rec?'Já recebido':'Já pago'}:</b> ${fmtBRL(pg)}</span>`:''}</div>
    <table class="dp-tb"><thead><tr><th style="width:62px">${rec?'Previsto':'Vencimento'}</th><th style="width:18%">${rec?'Origem':'Fornecedor'}</th><th>Descrição</th><th style="width:58px">NF nº</th><th style="width:48px;text-align:center">Parcela</th><th style="width:13%">Forma</th><th style="width:78px;text-align:right">Valor</th><th style="width:40px;text-align:center">${rec?'Receb.':'Pago'}</th></tr></thead>
    <tbody>${rows}<tr><td colspan="6" style="text-align:right;font-weight:800;background:#1D3573;color:#fff;border-color:#1D3573">TOTAL</td><td style="text-align:right;font-weight:800;background:#1D3573;color:#fff;border-color:#1D3573">${fmtBRL(tot)}</td><td style="background:#1D3573;border-color:#1D3573"></td></tr></tbody></table>
    <div class="dp-note">${rec?'Recebíveis vêm das vendas lançadas por meio de recebimento (já no DRE); contas avulsas são valores a receber ainda não lançados. Marque a caixa ao receber e dê baixa no Flow.':'Parcelas vêm das compras lançadas (já no DRE); contas avulsas são compromissos ainda não lançados. Marque a caixa ao pagar e dê baixa no Flow.'}</div>
  </div>`;
  pa.innerHTML=pgWrap(pa.innerHTML,'dp');closeModal();document.body.classList.add('print-desp');
  const fim=()=>{document.body.classList.remove('print-desp');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,1500);}
function gerarRecorrentesMes(ym){
  if(!ym)return false;DB.fin.contasPagar=DB.fin.contasPagar||[];DB.fin.recGerados=DB.fin.recGerados||{};
  const last=new Date(+ym.slice(0,4),+ym.slice(5,7),0).getDate();
  let novo=false;
  const add=(src,nome,grupo,sub,dia,valor,desde,ate,forma)=>{const k=src+'|'+ym;if(DB.fin.recGerados[k])return;
    if(desde&&ym<desde)return; // só gera a partir do mês de cadastro
    if(ate&&ym>ate)return;     // recorrência encerrada a partir de certo mês
    DB.fin.contasPagar.push({id:uid(),descricao:nome,grupo,sub,vencimento:ym+'-'+pad2(Math.min(last,Math.max(1,dia||5))),valor:valor||0,pago:false,fromRec:src,mesRef:ym,forma:forma||''});
    DB.fin.recGerados[k]=true;novo=true;};
  custosFixosAtivos().forEach(c=>{if(c.diaVenc>0)add('cf_'+c.id,c.nome||'Custo fixo',c.grupo||'Despesas Gerais',c.sub||'',c.diaVenc,c.valor,c.desde,c.ate,c.forma);});
  // funcionários NÃO geram conta a pagar automática — gestão é feita na aba Folha de Pagamento
  return novo;
}
function setRecAte(src,ate){ // encerra a recorrência de uma origem (custo fixo / funcionário / sócio)
  const id=src.slice(3);const arr=src.startsWith('cf_')?DB.fin.custosFixos:src.startsWith('fn_')?DB.fin.funcionarios:src.startsWith('sc_')?DB.fin.socios:null;
  if(!arr)return;const o=(arr||[]).find(x=>x.id===id);if(o)o.ate=ate;}
function rmContaLanc(id){DB.lancamentos=(DB.lancamentos||[]).filter(l=>l.fromConta!==id);}
/* ----- Parcelar uma conta avulsa: vira N contas (1/N, 2/N…) com vencimentos mensais ou a cada X dias; sem limite de 12x ----- */
function contaParcelarModal(key,i){const row=(DB.fin[key]||[])[i];if(!row)return;const v=+row.valor||0;if(!(v>0))return toast('Informe o valor da conta antes de parcelar');
  if(!row.vencimento)return toast('Informe o vencimento da 1ª parcela antes de parcelar');
  window._cpParc={key,id:row.id};const irm=row.parcGrupo?(DB.fin[key]||[]).filter(x=>x.parcGrupo===row.parcGrupo):[];
  modal(`<div class="modal-head"><h3>Parcelar conta</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13px;margin-bottom:10px"><b>${esc(row.descricao||'Conta')}</b> · ${fmtBRL(v)} · 1ª em ${fmtDataBR(row.vencimento)}${irm.length>1?`<div class="gp-mini" style="margin-top:3px">Já faz parte de um parcelamento de ${irm.length}x. Parcelar de novo reparte só esta parcela.</div>`:''}</div>
    <div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
      <input class="input" id="cpp_n" type="number" min="2" max="240" step="1" inputmode="numeric" value="${irm.length>1?'':'12'}" placeholder="Qtd" style="width:84px;padding:6px 8px;text-align:center" title="Quantas parcelas (sem limite, ex.: 24, 36, 48)">
      <span style="font-size:12px;color:var(--soft)">x a cada</span>
      <select class="input" id="cpp_iv" style="width:104px;padding:6px 8px">${[['M','1 mês'],[30,'30 dias'],[15,'15 dias'],[7,'7 dias'],[14,'14 dias'],[45,'45 dias'],[60,'60 dias']].map(([x,l])=>`<option value="${x}">${l}</option>`).join('')}</select>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"><span style="font-size:11.5px;color:var(--soft)">Atalhos:</span>${[2,3,6,12,18,24,36,48].map(n=>`<button class="btn btn-ghost btn-sm" style="padding:4px 9px;font-size:11.5px" onclick="$('#cpp_n').value=${n};$('#cpp_iv').value='M';contaParcelarPrev()">${n}x</button>`).join('')}</div>
    <div id="cpp_prev" class="gp-mini"></div>
    <div class="gp-mini" style="margin-top:8px">O valor é dividido em parcelas iguais (os centavos ficam na última). Cada parcela vira uma conta própria, com "k/N" na descrição, e pode ser paga, editada ou excluída separadamente.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="contaParcelarExec()">Parcelar</button></div>`);
  ['cpp_n','cpp_iv'].forEach(id=>{const el=$('#'+id);if(el)el.addEventListener('input',contaParcelarPrev);});contaParcelarPrev();}
function contaParcelarPrev(){const d=window._cpParc;if(!d)return;const row=(DB.fin[d.key]||[]).find(x=>x.id===d.id);const el=$('#cpp_prev');if(!row||!el)return;
  const n=Math.min(240,Math.max(2,parseInt(($('#cpp_n')||{}).value)||0));const iv=($('#cpp_iv')||{}).value||'M';if(!(parseInt(($('#cpp_n')||{}).value)>=2)){el.textContent='';return;}
  const L=lmGerarLista(+row.valor||0,diasSoma(row.vencimento,iv==='M'?0:0),n,iv);const lista=L.map((p,k)=>({data:k===0?row.vencimento:(iv==='M'?mesesSoma(row.vencimento,k):diasSoma(row.vencimento,(+iv)*k)),valor:p.valor}));
  el.innerHTML=`<b>${n}x de ${fmtBRL(lista[0].valor)}</b> · ${fmtDataBR(lista[0].data)} a ${fmtDataBR(lista[lista.length-1].data)}`;}
function contaParcelarExec(){const d=window._cpParc;if(!d)return closeModal();const arr=DB.fin[d.key]||[];const idx=arr.findIndex(x=>x.id===d.id);const row=arr[idx];if(!row)return closeModal();
  const n=Math.min(240,Math.max(2,parseInt(($('#cpp_n')||{}).value)||0));if(!(parseInt(($('#cpp_n')||{}).value)>=2))return toast('Informe a quantidade de parcelas (2 ou mais)');
  const iv=($('#cpp_iv')||{}).value||'M';const total=+row.valor||0;const cada=+(total/n).toFixed(2);let acc=0;const grupo='pg'+uid();
  const base=(row.descricao||'').replace(/\s·\s\d+\/\d+$/,'');const novos=[];
  for(let k=0;k<n;k++){const v=k===n-1?+(total-acc).toFixed(2):cada;acc=+(acc+v).toFixed(2);
    const c=Object.assign({},row,{id:k===0?row.id:uid(),descricao:base+' · '+(k+1)+'/'+n,vencimento:k===0?row.vencimento:(iv==='M'?mesesSoma(row.vencimento,k):diasSoma(row.vencimento,(+iv)*k)),valor:v,parcGrupo:grupo,parcN:n,parcK:k+1});
    if(k>0){c.pago=false;c.recebido=false;delete c.pagoEm;delete c.pagoForma;delete c.pagoPor;delete c.fromRec;delete c.mesRef;delete c.lancId;}novos.push(c);}
  if(row.pago||row.recebido)rmContaLanc(row.id);                     // a conta cheia deixa de existir: o DRE recebe cada parcela quando for paga
  arr.splice(idx,1,...novos);novos.forEach(c=>{if(c.pago||c.recebido)syncContaLanc(d.key,c);});
  novos.slice(1).forEach(c=>cpMostrar.add(c.id));save();closeModal();viewFinanceiro();toast('Conta parcelada em '+n+'x');}
function deleteConta(key,i){
  const row=DB.fin[key][i];if(!row)return;
  if(key==='contasPagar'&&row.fromRec){delContaRecorrente(i);return;} // recorrente → pergunta escopo
  if(key==='contasPagar'&&row.recGrupo){contaRepExcluirModal(row.id);return;} // conta recorrente → pergunta se é só esta ou as próximas
  rmContaLanc(row.id);DB.fin[key].splice(i,1);save();viewFinanceiro();
}
function delContaRecorrente(i){
  const row=DB.fin.contasPagar[i];if(!row)return;
  const ym=row.mesRef||ymOf(row.vencimento);
  window._delRec={src:row.fromRec,ym,id:row.id};
  modal(`<div class="modal-head"><h3>Excluir lançamento recorrente</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13.5px;margin-bottom:6px"><b>${esc(row.descricao||'Custo fixo')}</b> · ${ymLabel(ym)}</div>
    <div style="font-size:13px;color:var(--muted)">Este custo é recorrente. O que deseja excluir?</div>
  </div>
  <div class="modal-foot" style="flex-wrap:wrap;gap:8px">
    <button class="btn btn-ghost" onclick="closeModal()">Cancelar</button>
    <button class="btn btn-ghost" onclick="delRecAplicar('mes')">Somente este mês</button>
    <button class="btn btn-primary" onclick="delRecAplicar('posteriores')">Este e os posteriores</button>
  </div>`);
}
function delRecAplicar(escopo){
  const d=window._delRec;if(!d)return closeModal();
  if(escopo==='mes'){
    // remove só esta instância; recGerados[src|ym] permanece → não regenera este mês
    rmContaLanc(d.id);DB.fin.contasPagar=(DB.fin.contasPagar||[]).filter(c=>c.id!==d.id);
    save();closeModal();viewFinanceiro();toast('Lançamento removido (somente este mês)');
  }else{
    // encerra a recorrência a partir deste mês: ate = mês anterior
    setRecAte(d.src,ymMinus1(d.ym));
    DB.fin.contasPagar=(DB.fin.contasPagar||[]).filter(c=>{
      const cym=c.mesRef||ymOf(c.vencimento);
      if(c.fromRec===d.src&&cym>=d.ym){rmContaLanc(c.id);delete DB.fin.recGerados[d.src+'|'+cym];return false;}
      return true;});
    Object.keys(DB.fin.recGerados||{}).forEach(k=>{if(k.indexOf(d.src+'|')===0&&k.split('|')[1]>=d.ym)delete DB.fin.recGerados[k];});
    save();closeModal();viewFinanceiro();toast('Recorrência encerrada a partir deste mês');
  }
  window._delRec=null;
}
function recSetGrupo(i,g){const r=DB.fin.custosFixos[i];r.grupo=g;const subs=(DB.categorias[g]||{subs:[]}).subs;if(!subs.includes(r.sub))r.sub=subs[0]||'';save();viewFinanceiro();}
function finRecorrentes(){
  const arr=DB.fin.custosFixos||[];const grupos=ordPt(Object.keys(DB.categorias).filter(g=>grupoTipo(g)!=='receita'));
  return `${arr.length?arr.map((r,i)=>{const subs=ordPt((DB.categorias[r.grupo]||{subs:[]}).subs);return `
    <div class="comp-row cf-row" style="grid-template-columns:1.5fr 1.1fr 1.1fr 78px 124px 124px 30px;align-items:center">
      <div class="cf"><span class="cf-l">Nome</span><input class="input" ${r.auto?'title="Importado da anamnese, recalculado ao salvar a anamnese" style="border-left:3px solid var(--gold)"':''} value="${(r.nome||'').replace(/"/g,'&quot;')}" placeholder="Nome (ex.: Aluguel)" oninput="DB.fin.custosFixos[${i}].nome=this.value;finTouch()"></div>
      <div class="cf"><span class="cf-l">Grupo</span><select class="input" onchange="recSetGrupo(${i},this.value)">${grupos.map(g=>`<option ${g===r.grupo?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
      <div class="cf"><span class="cf-l">Subcategoria</span><select class="input" onchange="DB.fin.custosFixos[${i}].sub=this.value;finTouch()">${subs.map(s=>`<option ${s===r.sub?'selected':''}>${esc(s)}</option>`).join('')||'<option value="">—</option>'}</select></div>
      <div class="cf"><span class="cf-l">Dia venc.</span><input class="input" type="number" min="1" max="31" value="${r.diaVenc||''}" placeholder="Dia" title="Dia do vencimento" onchange="DB.fin.custosFixos[${i}].diaVenc=parseInt(this.value)||0;save()"></div>
      <div class="cf"><span class="cf-l">Valor previsto</span><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="numeric" value="${fmtMoneyInput(r.valor||0)}" oninput="DB.fin.custosFixos[${i}].valor=moneyMask(this);finTouch()"></div></div>
      <div class="cf"><span class="cf-l">Forma</span>${formaSelect(r.forma,`DB.fin.custosFixos[${i}].forma=this.value;save()`,'pagar')}</div>
      <button class="mini-del" onclick="DB.fin.custosFixos.splice(${i},1);save();viewFinanceiro()">${icoX}</button>
    </div>`;}).join(''):`<div style="font-size:13px;color:var(--soft);padding:6px 0 4px">Nenhum custo fixo.</div>`}
    <button class="btn btn-ghost btn-sm" onclick="finAdd('custosFixos')" style="margin-top:6px">${icoPlus} Adicionar</button>
    <div style="font-size:11.5px;color:var(--soft);margin-top:8px">Itens com <span style="color:var(--gold)">borda dourada</span> vêm da <b>anamnese</b> e são atualizados ao salvá-la. Preencha o <b>dia de vencimento</b> para o custo aparecer todo mês já pré-lançado em <b>Contas a Pagar</b>, é só confirmar o valor (que pode variar) e marcar Pago.</div>`;
}
function finVisao(t){
  const R=periodoRange();
  const noPer=d=>!!d&&d>=R.de&&d<=R.ate; // vencimento dentro do período selecionado
  const saldoConta=(DB.fin.contasBancarias||[]).reduce((s,x)=>s+(x.saldo||0),0);
  const pagarAbertos=(DB.fin.contasPagar||[]).filter(x=>!x.pago&&noPer(x.vencimento));
  const receberAbertos=(DB.fin.contasReceber||[]).filter(x=>!x.recebido&&noPer(x.vencimento));
  const aPagar=pagarAbertos.reduce((s,x)=>s+(x.valor||0),0);
  const aReceber=receberAbertos.reduce((s,x)=>s+(x.valor||0),0);
  const projetado=saldoConta+aReceber-aPagar;
  const recLiq=t.faturamento-t.impostoRS-t.comissaoRS-t.taxaCartaoRS;
  const venc=[...(DB.fin.contasPagar||[]).filter(x=>!x.pago&&noPer(x.vencimento))].sort((a,b)=>(a.vencimento||'').localeCompare(b.vencimento||''));
  const fmtData=d=>{if(!d)return '—';const p=d.split('-');return p.length===3?`${p[2]}/${p[1]}`:d;};
  return `${finIndHTML([{rot:'Saldo em conta',val:fmtBRL(saldoConta),sub:(DB.fin.contasBancarias||[]).length+' conta(s)'},
    {rot:'A pagar (em aberto)',val:fmtBRL(aPagar),cor:'var(--red)',sub:pagarAbertos.length+' no período · '+esc(R.label)},
    {rot:'A receber',val:fmtBRL(aReceber),cor:'var(--green)',sub:receberAbertos.length+' no período · '+esc(R.label)},
    {rot:'Saldo projetado',val:fmtBRL(projetado),cor:projetado>=0?'var(--green)':'var(--red)',sub:'conta + receber − pagar'}],{larga:true})}
  ${pagtoPendAviso()}
  <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:20px" class="dash-grid">
    <div class="card card-pad">
      <div class="section-head"><div><div class="ttl">Resultado do período</div><div class="desc">Real, pelos lançamentos do período</div></div>${periodoSeletor()}</div>
      ${(t.faturamento>0||t.despLancTot>0)?`<table><tbody>
        <tr><td>Receita bruta (lançada)</td><td class="num"><b>${fmtBRL(t.faturamento)}</b></td><td class="num" style="color:var(--soft)">${t.faturamento>0?'100%':'—'}</td></tr>
        <tr><td>(−) CMV (lançado)</td><td class="num" style="color:var(--red)">${fmtBRL(-t.cmvLancRS)}</td><td class="num" style="color:var(--soft)">${t.faturamento>0?fmtPct(t.cmvLancRS/t.faturamento*100):'—'}</td></tr>
        <tr><td>(−) Pessoal (lançado)</td><td class="num" style="color:var(--red)">${fmtBRL(-t.pessoalLancRS)}</td><td class="num" style="color:var(--soft)">${t.faturamento>0?fmtPct(t.pessoalLancRS/t.faturamento*100):'—'}</td></tr>
        <tr><td>(−) Demais despesas (lançadas)</td><td class="num" style="color:var(--red)">${fmtBRL(-t.outrasLancRS)}</td><td class="num" style="color:var(--soft)">${t.faturamento>0?fmtPct(t.outrasLancRS/t.faturamento*100):'—'}</td></tr>
        <tr style="border-top:2px solid var(--navy)"><td><b>(=) Resultado líquido (real)</b></td><td class="num"><b style="color:${t.lucroReal>=0?'var(--green)':'var(--red)'}">${fmtBRL(t.lucroReal)}</b></td><td class="num"><b style="color:${t.lucroReal>=0?'var(--green)':'var(--red)'}">${t.faturamento>0?fmtPct(t.margemReal):'—'}</b></td></tr>
      </tbody></table>`:`<div style="font-size:13px;color:var(--soft);padding:10px 0">Nenhum lançamento neste período. <a onclick="finTab='lanc';viewFinanceiro()" style="color:var(--navy);cursor:pointer">Registrar lançamentos →</a></div>`}
      <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
        <div class="dash-pill"><span>Despesas lançadas</span><b>${fmtBRL(t.despLancTot)}</b></div>
        <div class="dash-pill"><span>Resultado projetado (modelo)</span><b>${fmtBRL(t.lucro)}</b></div>
        <div class="dash-pill"><span>Margem real</span><b>${t.faturamento>0?fmtPct(t.margemReal):'—'}</b></div>
      </div>
    </div>
    <div class="card card-pad">
      <div class="section-head"><div><div class="ttl">Próximos vencimentos</div><div class="desc">Contas a pagar em aberto</div></div></div>
      ${venc.length?venc.slice(0,8).map(x=>`<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line)">
        <div style="width:42px;text-align:center"><div style="font-size:15px;font-weight:700;font-family:var(--font-num);font-variant-numeric:tabular-nums;line-height:1">${(x.vencimento||'').split('-')[2]||'—'}</div><div style="font-size:9.5px;color:var(--soft)">${fmtData(x.vencimento).split('/')[1]?'/'+fmtData(x.vencimento).split('/')[1]:''}</div></div>
        <div style="flex:1"><div style="font-size:13px;font-weight:600">${esc(x.descricao||'—')}</div><div style="font-size:11px;color:var(--soft)">${esc(x.categoria||'')}</div></div>
        <div style="font-size:13.5px;font-weight:700;color:var(--red)">${fmtBRL(x.valor)}</div></div>`).join(''):`<div style="font-size:13px;color:var(--soft);padding:8px 0">Nenhum vencimento em aberto.</div>`}
    </div>
  </div>`;
}
function finCustosFixos(){
  return `<div class="card card-pad" style="max-width:1120px">
    <div class="section-head"><div><div class="ttl">Custos fixos mensais (recorrentes)</div><div class="desc">Aluguel, energia, etc., com dia de vencimento aparecem todo mês em Contas a Pagar</div></div></div>
    <div class="comp-row mob-head" style="grid-template-columns:1.5fr 1.1fr 1.1fr 78px 124px 124px 30px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);padding:0 2px 4px"><span>Nome</span><span>Grupo</span><span>Subcategoria</span><span>Dia venc.</span><span>Valor previsto</span><span>Forma</span><span></span></div>
    ${finRecorrentes()}
    <div style="margin-top:18px"><div class="ttl" style="font-size:13px;margin-bottom:8px">Provisões a reservar / mês</div>
      ${finList('provisoes',[{f:'nome',ph:'Nome',w:'1.5fr'},{f:'valor',type:'money',w:'120px'}])}</div>
    <div style="border-top:1px solid var(--line);margin-top:16px;padding-top:12px;display:flex;justify-content:space-between;font-size:14px"><b>Total fixo + pessoal</b><b style="font-family:var(--font-num);font-variant-numeric:tabular-nums">${fmtBRL(custosFixosTotais())}</b></div>
  </div>`;
}
/* ---- Editor de canais de venda (Parâmetros) ---- */
function meiosEditorHTML(){const ms=meiosRec();const bruta=receitaEhBruta();
  const dicaMeios='Cada bandeira ou empresa aqui vira forma de pagamento no lançamento e subcategoria de Receita. Renomear atualiza os lançamentos que já usavam o nome antigo.\nA regra Recebe diz quando o dinheiro cai: é o que joga a venda para a data certa no Contas a Receber e no Fluxo de Caixa.\nPara empresas que pagam em dia fixo (convênios, refeição corporativa), use Dia(s) fixo(s) do mês ou Dia da semana: as vendas do ciclo vão se somando numa única linha a receber.';
  return `<div style="margin-bottom:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
      <div style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;color:var(--muted)">Meios de recebimento e taxas${dicaHTML(dicaMeios,{titulo:'Meios de recebimento'})}</div>
      <button class="btn btn-ghost btn-sm" onclick="meioAdd()" style="padding:4px 9px;font-size:11.5px">${icoPlus} Adicionar bandeira</button>
    </div>
    ${ms.length?`<div class="mob-head meio-head"><span>Bandeira / empresa</span><span>Tipo</span><span>Taxa %</span><span>Recebe</span><span></span></div>`:''}
    ${ms.map((m,i)=>{const r=meioRegra(m);const inp=(campo,v,w,t)=>`<input class="input" type="number" step="1" min="0" value="${v==null?'':v}" title="${t||''}" onchange="meioSet(${i},'${campo}',this.value)" style="width:${w||64}px">`;
      /* #493: campo do detalhe da regra. No computador é a frase de sempre ("Cai em [N] dia(s) após a venda");
         no celular, o texto da frase some e fica o rótulo curto em cima do campo. */
      const fld=(rotCel,antes,ctrl,depois)=>`<label class="meio-df"><span class="meio-rot mob-only">${rotCel}</span>${antes?`<span class="mob-hide">${antes}</span>`:''}${ctrl}${depois?`<span class="mob-hide">${depois}</span>`:''}</label>`;
      const corte=fld('Vendas até (dias antes)','· vendas até',inp('corte',m.corte||0,52,'Fechamento: vendas feitas até N dias antes da data entram nela. 0 = até o próprio dia.'),'dia(s) antes');
      const det=r==='prazo'?fld('Cai em (dias)','Cai em',inp('prazo',meioPrazo(m),64,'Dias até o dinheiro cair. 0 = no mesmo dia.'),'dia(s) após a venda')
        :r==='mensal'?fld('Paga no dia','Paga todo dia',inp('dia1',m.dia1||'',58,'Dia do mês (1 a 31)'))+fld('2º dia (opcional)','e dia',inp('dia2',m.dia2||'',58,'Segundo dia, se receber 2x por mês (deixe vazio se não)'))+corte
        :fld('Paga toda','Paga toda',`<select class="input" onchange="meioSet(${i},'diaSemana',this.value)" style="width:112px">${DIAS_SEMANA.map((d,k)=>`<option value="${k}" ${(m.diaSemana!=null?+m.diaSemana:5)===k?'selected':''}>${d}</option>`).join('')}</select>`)+corte;
      /* #493: um cartão por meio. No computador é a mesma linha em grade (com o detalhe embaixo); no celular
         (05-parametros…css) vira cartão com rótulo em cada campo, o ✕ na linha do nome e o detalhe dentro. */
      const rot=t=>`<span class="meio-rot mob-only">${t}</span>`;
      return `<div class="meio-card meio-r-${r}">
      <label class="meio-f meio-nome">${rot('Bandeira / empresa')}<input class="input" data-meio="nome" value="${esc(m.nome)}" placeholder="Ex.: Visa Crédito ou Empresa X" onchange="meioSet(${i},'nome',this.value)"></label>
      <label class="meio-f meio-tipo">${rot('Tipo')}<select class="input" data-meio="tipo" onchange="meioSet(${i},'tipo',this.value)">${['Crédito','Débito','PIX','Voucher','Dinheiro','Marketplace','Empresa / convênio'].map(t=>`<option ${t===m.tipo?'selected':''}>${t}</option>`).join('')}</select></label>
      <label class="meio-f meio-taxa">${rot('Taxa %')}<input class="input" data-meio="taxa" type="number" step="0.01" min="0" value="${m.taxa}" onchange="meioSet(${i},'taxa',this.value)"></label>
      <label class="meio-f meio-rec">${rot('Recebe')}<select class="input" data-meio="regra" onchange="meioSet(${i},'regra',this.value)">${MEIO_REGRAS.map(([k,l])=>`<option value="${k}" ${r===k?'selected':''}>${l}</option>`).join('')}</select></label>
      <button class="btn btn-ghost btn-sm meio-del" data-meio="del" title="Remover" aria-label="Remover ${esc(m.nome||'meio')}" onclick="meioDel(${i})">✕</button>
      <div class="meio-det">${det}${r!=='prazo'?`<div class="meio-info"><span style="color:var(--soft)"><span class="mob-hide">· </span>próxima: <b>${fmtDataBR(meioProximaData(m,hojeISO()))}</b></span><a onclick="meioReaplicar(${i})" title="Recalcula a data de recebimento das vendas desse meio que ainda não foram baixadas">recalcular vendas em aberto</a></div>`:''}</div>
    </div>`;}).join('')}
    <div class="meio-bruta">
      <label><input type="checkbox" ${bruta?'checked':''} onchange="DB.fin.receitaBruta=this.checked;save();viewFinanceiro()"><span>Descontar a taxa no DRE automaticamente</span></label>
      ${dicaHTML('Marque quando você lança a receita pelo valor bruto (antes da taxa). Se você lança o valor líquido que caiu na conta, desmarque: a taxa já está descontada e o DRE não deve tirar de novo.',{titulo:'Descontar a taxa no DRE'})}
    </div>
  </div>`;}
function meioAdd(){const ms=meiosRec();ms.push({id:'mr'+uid(),nome:'',tipo:'Crédito',taxa:0});DB.fin.meios=ms;save();viewFinanceiro();}
function meioSet(i,campo,v){const ms=meiosRec();const m=ms[i];if(!m)return;
  if(campo==='nome'){renomearMeio(m,(''+v).trim()||'Meio de recebimento');}
  else if(campo==='taxa')m.taxa=Math.max(0,parseFloat(v)||0);
  else if(campo==='prazo')m.prazo=Math.max(0,parseInt(v)||0);
  else if(campo==='regra'){m.regra=v;if(v==='mensal'&&!(parseInt(m.dia1)>0))m.dia1=10;if(v==='semanal'&&m.diaSemana==null)m.diaSemana=5;if(m.corte==null)m.corte=0;}
  else if(campo==='dia1'||campo==='dia2'){const d=Math.min(31,Math.max(0,parseInt(v)||0));if(campo==='dia1'&&!d)return toast('Informe o primeiro dia');m[campo]=d||0;}
  else if(campo==='diaSemana')m.diaSemana=Math.min(6,Math.max(0,parseInt(v)||0));
  else if(campo==='corte')m.corte=Math.max(0,parseInt(v)||0);
  else m.tipo=v;
  DB.fin.meios=ms;sincronizarMeios();save();viewFinanceiro();}
function meioDel(i){const ms=meiosRec();const m=ms[i];if(!m)return;
  if(!confirm('Remover "'+(m.nome||'sem nome')+'"?\n\nOs lançamentos que já usam esse nome não mudam, mas a taxa deixa de ser descontada no DRE.'))return;
  ms.splice(i,1);DB.fin.meios=ms;save();viewFinanceiro();toast('Meio removido');}
function canaisEditorHTML(){const cs=canaisVenda();const bal=mixBalcao();const somaOk=mixDelivery()<=100;
  return `<div style="margin-bottom:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px">
      <div style="font-size:12.5px;font-weight:600;color:var(--muted)">Canais de delivery</div>
      ${cs.length<CANAIS_MAX?`<button class="btn btn-ghost btn-sm" onclick="canalAdd()" style="padding:4px 9px;font-size:11.5px">${icoPlus} Adicionar canal</button>`:`<span style="font-size:11px;color:var(--soft)">máximo de ${CANAIS_MAX}</span>`}
    </div>
    <div style="font-size:11.5px;color:var(--soft);margin-bottom:8px">O nome é livre: use o delivery da sua cidade. Renomear aqui <b>não apaga</b> os preços já digitados nas fichas técnicas.</div>
    ${cs.length?`<div class="mob-head" style="display:grid;grid-template-columns:minmax(110px,1fr) 92px 92px 34px;gap:8px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;padding:0 2px 4px"><span>Nome</span><span>Taxa %</span><span>% vendas</span><span></span></div>`:''}
    ${cs.map((c,i)=>`<div class="mob-stack" style="display:grid;grid-template-columns:minmax(110px,1fr) 92px 92px 34px;gap:8px;align-items:center;margin-bottom:6px">
      <input class="input" value="${esc(c.nome)}" placeholder="Ex.: iFood, Aiqfome" onchange="canalSet(${i},'nome',this.value)" style="padding:7px 9px">
      <input class="input" type="number" step="0.5" min="0" value="${c.taxa}" title="Comissão que a plataforma cobra" onchange="canalSet(${i},'taxa',this.value)" style="padding:7px 9px">
      <input class="input" type="number" step="1" min="0" max="100" value="${c.mix}" title="Quanto do seu faturamento vem por este canal" onchange="canalSet(${i},'mix',this.value)" style="padding:7px 9px">
      <button class="btn btn-ghost btn-sm" title="Remover canal" onclick="canalDel(${i})" style="padding:4px 6px;color:var(--red)">✕</button>
    </div>`).join('')}
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;margin-top:6px;padding-top:7px;border-top:1px solid var(--line)">
      <span style="color:var(--muted)">🏪 Balcão / app próprio <span style="color:var(--soft)">(o que sobra)</span></span>
      <b style="color:${somaOk?'var(--navy)':'var(--red)'}">${fmtPct(bal)}</b>
    </div>
    ${somaOk?'':`<div style="font-size:11.5px;color:var(--red);margin-top:4px">A soma dos canais passou de 100%. Ajuste os percentuais.</div>`}
    ${canaisArquivados().length?`<div style="margin-top:8px;font-size:11.5px;color:var(--soft)">Removidos: ${canaisArquivados().map(c=>`<button class="btn btn-ghost btn-sm" title="Restaurar com os preços que já estavam nas fichas" onclick="canalRestaurar('${c.id}')" style="padding:2px 7px;font-size:11px;margin:2px 4px 0 0">↩ ${esc(c.nome)}</button>`).join('')}</div>`:''}
  </div>`;}
function canalAdd(){DB.fin.canais=canaisVenda();if(DB.fin.canais.length>=CANAIS_MAX)return toast('Máximo de '+CANAIS_MAX+' canais');
  DB.fin.canais.push({id:'cv'+uid(),nome:'',taxa:0,mix:0});save();viewFinanceiro();}
function canalSet(i,campo,v){const cs=canaisVenda();const c=cs[i];if(!c)return;
  if(campo==='nome')c.nome=(''+v).trim()||'Delivery';
  else if(campo==='taxa')c.taxa=Math.max(0,parseFloat(v)||0);
  else c.mix=clamp(parseFloat(v)||0,0,100);
  DB.fin.canais=cs;save();viewFinanceiro();}
function canaisArquivados(){const f=DB.fin||{};return Array.isArray(f.canaisArq)?f.canaisArq.filter(c=>c&&c.id):[];}
function canalDel(i){const cs=canaisVenda();const c=cs[i];if(!c)return;
  if(!confirm('Remover o canal "'+(c.nome||'sem nome')+'"?\n\nOs preços já digitados nas fichas para ele ficam guardados. Você pode restaurar o canal depois e eles voltam.'))return;
  cs.splice(i,1);DB.fin.canais=cs;
  const arq=canaisArquivados().filter(x=>x.id!==c.id);arq.unshift(c);DB.fin.canaisArq=arq.slice(0,8);
  save();viewFinanceiro();toast('Canal removido · dá para restaurar');}
function canalRestaurar(id){const arq=canaisArquivados();const c=arq.find(x=>x.id===id);if(!c)return;
  const cs=canaisVenda();if(cs.length>=CANAIS_MAX)return toast('Remova um canal antes de restaurar (máx. '+CANAIS_MAX+')');
  cs.push(c);DB.fin.canais=cs;DB.fin.canaisArq=arq.filter(x=>x.id!==id);
  save();viewFinanceiro();toast('Canal "'+c.nome+'" restaurado com os preços das fichas');}
