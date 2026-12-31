/* ===== Conta recorrente (pedido de cliente, 30/12/2026; #354) =====
   Repetir uma conta a pagar: o valor informado é o de CADA conta (parcelar divide um total; repetir não divide nada).
   Todas as contas nascem de uma vez, em aberto, cada uma um registro comum de DB.fin.contasPagar com id próprio: baixa, boleto, impressão,
   pesquisa, DRE e Fluxo seguem o caminho de sempre. Uma aba com código antigo as vê como contas MANUAIS.
   O que liga as contas: recGrupo (id da recorrência), recK/recN (3 de 10), recIv (frequência, REC_FREQ) e a âncora das datas
   (recIni = vencimento da conta de número recIniK). A âncora existe para o dia 31 não virar 28 depois de fevereiro.
   Não confundir com fromRec, que é a conta gerada pelo cadastro de Custos Fixos.
   Opção por restaurante, desligada por padrão: DB.fin.contaRepetir (Parâmetros → Formas de pagamento). Desligar só esconde a criação:
   as contas que já existem continuam na lista e podem ser alteradas ou canceladas. */
const REC_FREQ=[['7','semana','toda semana'],['15','15 dias','a cada 15 dias'],['M1','mês','todo mês'],['M2','2 meses','a cada 2 meses'],['M3','3 meses','a cada 3 meses'],['M6','6 meses','a cada 6 meses'],['M12','ano','todo ano']];
const REC_MAX=120;
function contaRepLigado(){return !!(DB.fin&&DB.fin.contaRepetir);}
function contaRepLigar(on){DB.fin=DB.fin||{};if(on)DB.fin.contaRepetir=true;else delete DB.fin.contaRepetir;save();toast(on?'Repetir conta ligado: abra ou crie uma conta em Contas a Pagar':'Repetir conta desligado. As contas já criadas continuam na lista.',5000);}
function recFreqTxt(iv){return (REC_FREQ.find(f=>f[0]===iv)||REC_FREQ[2])[2];}
function recData(ini,iv,passos){iv=String(iv||'M1');return iv[0]==='M'?mesesSoma(ini,(+iv.slice(1)||1)*passos):diasSoma(ini,(+iv||7)*passos);}
/* valor combinado da conta: na paga com valor diferente (juros do atraso), é o previsto, não o que saiu */
function recValor(c){return +(c.valorPrev!=null?c.valorPrev:c.valor)||0;}
/* as outras contas da mesma recorrência, daqui para a frente e em aberto: só essas mudam ou somem */
function recProximas(row){return ((DB.fin||{}).contasPagar||[]).filter(c=>c&&row&&row.recGrupo&&c.recGrupo===row.recGrupo&&c.id!==row.id&&c.recK>row.recK&&!c.pago).sort((a,b)=>a.recK-b.recK);}
function recConta(id){return ((DB.fin||{}).contasPagar||[]).find(c=>c&&c.id===id);}
/* cria as contas de 2 a n; a conta aberta vira a número 1. Devolve quantas criou (0 = não criou) */
function contaRepCriar(id,iv,n){const row=recConta(id);n=Math.floor(+n||0);
  if(!row||row.recGrupo||row.fromRec||row.parcGrupo||!row.vencimento||!(recValor(row)>0)||n<2||n>REC_MAX||!REC_FREQ.some(f=>f[0]===iv))return 0;
  Object.assign(row,{recGrupo:'rg'+uid(),recK:1,recN:n,recIv:iv,recIni:row.vencimento,recIniK:1});
  for(let k=2;k<=n;k++){const c={id:uid(),descricao:row.descricao||'',grupo:row.grupo,sub:row.sub,vencimento:recData(row.recIni,iv,k-1),valor:recValor(row),pago:false,forma:row.forma||'',
      recGrupo:row.recGrupo,recK:k,recN:n,recIv:iv,recIni:row.recIni,recIniK:1};
    if(row.fornecedor)c.fornecedor=row.fornecedor;DB.fin.contasPagar.push(c);}
  return n-1;}
/* leva o que está nesta conta para as próximas em aberto. A data só anda se o vencimento desta mudou: aí ele vira a âncora das próximas */
function contaRepPropagar(id){const row=recConta(id);if(!row||!row.recGrupo)return 0;const prox=recProximas(row);
  const mudou=!!row.vencimento&&row.vencimento!==recData(row.recIni,row.recIv,row.recK-row.recIniK);
  if(mudou){row.recIni=row.vencimento;row.recIniK=row.recK;}
  prox.forEach(c=>{Object.assign(c,{descricao:row.descricao||'',grupo:row.grupo,sub:row.sub,valor:recValor(row),forma:row.forma||''});
    if(row.fornecedor)c.fornecedor=row.fornecedor;else delete c.fornecedor;
    if(mudou){c.recIni=row.recIni;c.recIniK=row.recIniK;c.vencimento=recData(row.recIni,row.recIv,c.recK-row.recIniK);}});
  return prox.length;}
/* encerra a recorrência: apaga as próximas em aberto e, se pedido, esta (só se também estiver em aberto). Conta paga nunca sai por aqui */
function contaRepEncerrar(id,comEsta){const row=recConta(id);if(!row||!row.recGrupo)return 0;const fora=new Set(recProximas(row).map(c=>c.id));if(comEsta&&!row.pago)fora.add(row.id);
  DB.fin.contasPagar=DB.fin.contasPagar.filter(c=>!c||!fora.has(c.id));return fora.size;}

/* ----- tela: bloco dentro da janela da conta ----- */
let CT_REP={id:'',on:false,iv:'M1',n:12};
function contaRepHTML(row){if(!row)return '';
  if(row.recGrupo){const q=recProximas(row).length;
    return `<div class="card" style="padding:12px 14px;margin-bottom:14px"><div style="font-size:13px"><b>Conta recorrente · ${row.recK} de ${row.recN}</b>, ${recFreqTxt(row.recIv)}</div>
      <div class="gp-mini" style="margin-top:4px;line-height:1.6">${q?`O que você altera aqui vale só para esta conta. Para levar às próximas em aberto, use o botão. As já pagas não mudam.`:'Não há próximas em aberto nesta recorrência.'}</div>
      ${q?`<button class="btn btn-ghost btn-sm" id="ct_rep_aplicar" style="margin-top:9px" onclick="contaRepAplicarClique('${row.id}')">Aplicar às próximas (${q})</button>`:''}</div>`;}
  if(!contaRepLigado()||row.fromRec||row.parcGrupo)return '';
  if(CT_REP.id!==row.id)CT_REP={id:row.id,on:false,iv:'M1',n:12};
  return `<div class="card" style="padding:12px 14px;margin-bottom:14px">
    <label style="display:flex;gap:10px;align-items:center;cursor:pointer;font-weight:600;font-size:13.5px"><input type="checkbox" id="ct_rep_on" ${CT_REP.on?'checked':''} onchange="CT_REP.on=this.checked;contaRepRender()" style="width:18px;height:18px;accent-color:var(--navy)">Repetir esta conta</label>
    ${CT_REP.on?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px">${[6,12,24].map(n=>`<button class="btn btn-ghost btn-sm" onclick="contaRepAtalho(${n})">Todo mês, ${n} vezes</button>`).join('')}</div>
      <div class="grid-2" style="margin-top:10px">
      <div class="field"><label for="ct_rep_iv">Repetir a cada</label><select class="input" id="ct_rep_iv" onchange="CT_REP.iv=this.value;contaRepPrev()">${REC_FREQ.map(f=>`<option value="${f[0]}" ${f[0]===CT_REP.iv?'selected':''}>${f[1]}</option>`).join('')}</select></div>
      <div class="field"><label for="ct_rep_n">Quantas contas, com esta</label><input class="input" id="ct_rep_n" type="number" min="2" max="${REC_MAX}" step="1" inputmode="numeric" value="${CT_REP.n||''}" oninput="CT_REP.n=parseInt(this.value)||0;contaRepPrev()"></div></div>
      <div id="ct_rep_prev" class="gp-mini" style="line-height:1.6" aria-live="polite">${contaRepPrevHTML(row)}</div>
      <button class="btn btn-primary btn-sm" id="ct_rep_criar" style="margin-top:9px" onclick="contaRepCriarClique('${row.id}')">Criar as contas</button>`:''}</div>`;}
function contaRepFalta(row){return !(recValor(row)>0)?'Informe o valor de cada conta.':!row.vencimento||row.vencimento<'1900'?'Informe o primeiro vencimento.':!(CT_REP.n>=2&&CT_REP.n<=REC_MAX)?'Informe de 2 a '+REC_MAX+' contas.':'';}
function contaRepPrevHTML(row){const f=contaRepFalta(row);if(f)return f;
  return `<b>${CT_REP.n} contas de ${fmtBRL(recValor(row))}</b>, de ${fmtDataBR(row.vencimento)} a ${fmtDataBR(recData(row.vencimento,CT_REP.iv,CT_REP.n-1))}. O valor não é dividido, e cada conta fica em aberto até a baixa.`;}
function contaRepRender(){const el=document.getElementById('ctRep'),row=recConta(CT_REP.id);if(el&&row)el.innerHTML=contaRepHTML(row);}
function contaRepAtalho(n){CT_REP.iv='M1';CT_REP.n=n;contaRepRender();}
function contaRepPrev(){const el=document.getElementById('ct_rep_prev'),row=recConta(CT_REP.id);if(el&&row)el.innerHTML=contaRepPrevHTML(row);}
function contaRepReabrir(id){viewFinanceiro();const i=(DB.fin.contasPagar||[]).findIndex(c=>c&&c.id===id);if(i>=0)contaModal('contasPagar',i);}
function contaRepCriarClique(id,fechar){const row=recConta(id);if(!row)return;const f=contaRepFalta(row);if(f)return toast(f);
  const n=contaRepCriar(id,CT_REP.iv,CT_REP.n);if(!n)return toast('Não foi possível repetir esta conta');
  CT_REP={id:'',on:false,iv:'M1',n:12};save();if(fechar){closeModal();viewFinanceiro();}else contaRepReabrir(id);
  toast((n+1)+' contas em aberto, até '+fmtDataBR(recData(row.recIni,row.recIv,n))+'. Para ver as próximas, mude o período.',6000);}
function contaRepAplicarClique(id){const row=recConta(id);if(!row)return;const prox=recProximas(row);if(!prox.length)return;
  uxConfirma({titulo:'Aplicar às próximas contas?',sim:'Aplicar',texto:`Descrição, fornecedor, categoria, valor (${fmtBRL(recValor(row))}) e forma desta conta vão para ${prox.length===1?'a próxima conta em aberto':'as '+prox.length+' próximas contas em aberto'}. Se você mudou o vencimento desta, as datas das próximas acompanham. As já pagas não mudam.`},
    ()=>{const n=contaRepPropagar(id);save();contaRepReabrir(id);toast(n===1?'1 conta atualizada':n+' contas atualizadas');});}
/* Fechar com "Repetir" marcado e sem ter criado: pergunta, para a repetição não se perder calada. true = a janela continua aberta */
function contaRepAoFechar(){const row=CT_REP.on&&recConta(CT_REP.id);if(!row||row.recGrupo||contaRepFalta(row))return false;const id=row.id;
  uxConfirma({titulo:'Criar as '+CT_REP.n+' contas?',sim:'Criar as contas',nao:'Fechar sem repetir',semFundo:true,texto:contaRepPrevHTML(row)},()=>contaRepCriarClique(id,true),()=>{CT_REP.on=false;closeModal();viewFinanceiro();});
  return true;}
function contaRepExcluirModal(id){const row=recConta(id);if(!row)return;const q=recProximas(row).length;
  modal(`<div class="modal-head"><h3>Excluir conta recorrente</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body"><div style="font-size:13.5px;margin-bottom:6px"><b>${esc(row.descricao||'(sem descrição)')}</b> · ${row.recK} de ${row.recN}${row.vencimento?' · '+fmtDataBR(row.vencimento):''}</div>
    <div style="font-size:13px;color:var(--muted);line-height:1.6">${row.pago?'Esta conta já está paga e continua como está se você cancelar só as próximas.':'O que deseja excluir?'} As contas já pagas desta recorrência não mudam.</div></div>
  <div class="modal-foot" style="flex-wrap:wrap;gap:8px"><button class="btn btn-ghost" onclick="closeModal()">Voltar</button>
    <button class="btn btn-ghost" id="ct_rep_so" onclick="contaRepExcluir('${row.id}','esta')">${row.pago?'Excluir só esta, já paga':'Somente esta'}</button>
    ${q?`<button class="btn btn-primary" id="ct_rep_prox" onclick="contaRepExcluir('${row.id}','proximas')">${row.pago?`Cancelar as próximas (${q})`:`Esta e as próximas (${q+1})`}</button>`:''}</div>`);}
function contaRepExcluir(id,escopo){const row=recConta(id);if(!row)return closeModal();let n=1;
  if(escopo==='esta'){rmContaLanc(id);DB.fin.contasPagar=DB.fin.contasPagar.filter(c=>!c||c.id!==id);}else n=contaRepEncerrar(id,true);
  save();closeModal();viewFinanceiro();toast(n===1?'1 conta excluída':n+' contas em aberto excluídas');}
/* cartão em Parâmetros → Formas de pagamento */
function prmRepetirHTML(){return `<div class="card card-pad" id="prm_repetir" style="max-width:820px;margin-top:14px">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Contas recorrentes</div><div class="desc">Para contratos, mensalidades e serviços contínuos</div></div></div>
    <label style="display:flex;gap:12px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="prm_repetir_on" ${contaRepLigado()?'checked':''} onchange="contaRepLigar(this.checked)" style="width:18px;height:18px;margin-top:2px;accent-color:var(--navy)"><div><div style="font-weight:600;font-size:13.5px">Repetir conta em Contas a Pagar</div><div style="font-size:12.5px;color:var(--muted);margin-top:2px">Ligado: ao criar uma conta, dá para repeti-la. Você informa o valor de cada uma, a frequência e quantas são, e o Flow cria todas em aberto. Desligado (padrão): a opção não aparece, e as contas já criadas continuam na lista.</div></div></label></div>`;}
