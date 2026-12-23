/* ===== Detalhe da parcela / boleto (12/11/2026): de Contas a Pagar/Receber, clicar na parcela mostra vencimento, situação,
   a nota de origem (fornecedor, NF, data, total, itens, quem definiu o pagamento), as outras parcelas da mesma nota e
   leva até a nota em Lançamentos Realizados. window._liqG = grupos desenhados por último em finContas. ===== */
let liqDetKey='';
function liqNotaDe(l){const it=nfKey(l.nfe)?notaItens(l.nfe,l.fornecedor):[];return it.length?it:[l];}
function liqNotaParcelas(itens){const out=[];itens.forEach(l=>(l.liquidacoes||[]).forEach((x,i)=>{if(!x)return;const q=out[i]||(out[i]={idx:i,data:x.data,valor:0,pago:true,pagoEm:'',conc:false});
  q.valor=+(q.valor+liqCobr(x)).toFixed(2);q.pago=q.pago&&!!x.pago;if(x.pagoEm&&x.pagoEm>q.pagoEm)q.pagoEm=x.pagoEm;if(x.conc)q.conc=true;if(!q.data)q.data=x.data;}));return out.filter(Boolean);}
function liqMiniInfo(g){if(g.vendas||!g.itens.length)return '';const l=g.itens[0].lanc;const tot=liqNotaDe(l).reduce((s,x)=>s+(+x.valor||0),0);
  return 'nota de '+fmtDataBR(l.data)+((g.n>1||Math.abs(tot-g.base)>0.009)?' · total '+fmtBRL(tot):'');}
function liqSitTxt(pago,data,pagoEm,rec){const h=hojeISO();if(pago)return `<span style="color:var(--green)">✓ ${rec?'Recebida':'Paga'}${pagoEm?' em '+fmtDataBR(pagoEm):''}</span>`;
  const d=Math.round((new Date(h+'T12:00:00')-new Date((data||h)+'T12:00:00'))/86400000);
  return d>0?`<span style="color:var(--red)">Vencida há ${d} dia${d>1?'s':''}</span>`:d===0?'<span style="color:var(--amber)">Vence hoje</span>':`Em aberto · vence em ${-d} dia${-d>1?'s':''}`;}
function liqDetalhe(gi){const g=(window._liqG||[])[gi];if(!g)return;liqDetKey=g.key;liqDetalheRender(g);}
function liqDetalheIr(idx,data){const g=(window._liqG||[]).find(x=>x.key===liqDetKey);if(!g)return;const k=bolChaveG(g);const acha=()=>(window._liqG||[]).findIndex(x=>!x.vendas&&x.idx===idx&&bolChaveG(x)===k);
  let i=acha();if(i<0&&data){bolIrPara(data);i=acha();}if(i<0)return toast('Não encontrei essa parcela na lista');liqDetalhe(i);}
function liqDetalheBaixa(){let g=(window._liqG||[]).find(x=>x.key===liqDetKey);if(!g)return;if(!podeFinPagto())return toast('Só quem tem a permissão "definir pagamentos" dá baixa');
  if(!g.pago)return baixaModal({alvos:[{ids:[...new Set(g.ids)],idx:g.idx}],volta:'detalhe'});
  liqTogglePagoMulti(g.ids.join(','),g.idx);
  g=(window._liqG||[]).find(x=>x.key===liqDetKey);if(g&&podeFinPagto())liqDetalheRender(g);else closeModal();}
function liqIrParaNota(id){const l=(DB.lancamentos||[]).find(x=>x.id===id);if(!l)return;closeModal();
  lancFiltro={data:'',grupo:'',sub:'',desc:'',nf:'',fornecedor:'',forma:''};
  if(nfKey(l.nfe)){lancFiltro.nf=''+l.nfe;lancFiltro.fornecedor=(l.fornecedor||'').trim();}else{lancFiltro.data=l.data||'';lancFiltro.desc=(l.descricao||'').trim();}
  if(finRangeAtivo()&&!(l.data>=finDe&&l.data<=finAte)){finDe='';finAte='';}
  if(!finRangeAtivo()&&l.data)lancYM=ymOf(l.data);
  lancAba='feitos';finTab='lanc';viewFinanceiro();try{window.scrollTo(0,0);}catch(e){}
  toast(nfKey(l.nfe)?'Nota NF '+l.nfe+' em Lançamentos Realizados':'Lançamento de origem em Lançamentos Realizados');}
/* ===== CNPJ do beneficiário e pagamento em lote pelo DDA (16/11/2026, pedido de cliente por áudio) =====
   Quem paga pelo DDA do banco filtra os boletos por período e pelo CNPJ do beneficiário e paga vários de uma vez.
   O Flow mostra o CNPJ do fornecedor na janela da parcela (com botão de copiar), lista os outros boletos em aberto dele
   e deixa dar baixa em vários de uma vez. O CNPJ fica no cadastro do fornecedor (fin.fornecedores[].cnpj); quando não foi
   informado, vem da chave das notas da Sefaz desse fornecedor. Aceita CPF e o CNPJ novo, com letras. */
function docLimpo(s){return String(s==null?'':s).toUpperCase().replace(/[^0-9A-Z]/g,'');}
function docValido(s){const d=docLimpo(s);
  if(/^\d{11}$/.test(d)){if(/^(\d)\1+$/.test(d))return false;const dv=n=>{let t=0;for(let i=0;i<n;i++)t+=+d[i]*(n+1-i);const r=(t*10)%11;return r===10?0:r;};return dv(9)===+d[9]&&dv(10)===+d[10];}
  if(/^[0-9A-Z]{12}\d{2}$/.test(d)){if(/^(.)\1+$/.test(d))return false;const dv=n=>{let t=0,p=n-7;for(let i=0;i<n;i++){t+=(d.charCodeAt(i)-48)*p--;if(p<2)p=9;}const r=t%11;return r<2?0:11-r;};return dv(12)===+d[12]&&dv(13)===+d[13];}
  return false;}
function docFmt(s){const d=docLimpo(s);return d.length===14?d.slice(0,2)+'.'+d.slice(2,5)+'.'+d.slice(5,8)+'/'+d.slice(8,12)+'-'+d.slice(12):d.length===11?d.slice(0,3)+'.'+d.slice(3,6)+'.'+d.slice(6,9)+'-'+d.slice(9):d;}
function copiarTxt(t,msg){const ok=()=>toast(msg||'Copiado');const velho=()=>{const ta=document.createElement('textarea');ta.value=t;ta.style.cssText='position:fixed;opacity:0;top:0;left:0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');ok();}catch(e){toast('Não foi possível copiar. Selecione e copie.');}ta.remove();};
  try{if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(ok,velho);else velho();}catch(e){velho();}}
function fornReg(nome){const n=(nome||'').trim().toLowerCase();if(!n)return null;return ((DB.fin&&DB.fin.fornecedores)||[]).find(x=>(x.nome||'').trim().toLowerCase()===n)||null;}
// CNPJ do emitente pela chave das notas (posições 7 a 20). Série 890 a 899 é nota avulsa emitida pela própria Sefaz: o CNPJ da chave não é do fornecedor.
function fornDocsDasNotas(){const m={};(DB.lancamentos||[]).forEach(l=>{const n=(l.fornecedor||'').trim().toLowerCase();if(!n||!l.nfeChave)return;const k=String(l.nfeChave).replace(/\D/g,'');if(k.length!==44)return;const serie=+k.slice(22,25);if(serie>=890&&serie<=899)return;const d=k.slice(6,20);if(!docValido(d))return;(m[n]=m[n]||{})[d]=((m[n]||{})[d]||0)+1;});
  const out={};Object.keys(m).forEach(n=>{out[n]=Object.keys(m[n]).sort((a,b)=>m[n][b]-m[n][a])[0];});return out;}
function fornDoc(nome,mapa){const f=fornReg(nome);if(f&&f.cnpj&&docValido(f.cnpj))return {doc:docLimpo(f.cnpj),fonte:'cadastro'};const d=(mapa||fornDocsDasNotas())[(nome||'').trim().toLowerCase()]||'';return d?{doc:d,fonte:'nota'}:{doc:'',fonte:''};}
function fornDocSet(nome,doc){nome=(nome||'').trim();if(!nome)return false;const d=docLimpo(doc);if(d&&!docValido(d)){toast('CNPJ ou CPF inválido. Confira os números.',5000);return false;}
  ensureFornecedor(nome);const f=fornReg(nome);if(!f)return false;if(d)f.cnpj=d;else delete f.cnpj;return true;}
function fornCnpjCampo(id,el){const f=((DB.fin&&DB.fin.fornecedores)||[]).find(x=>x.id===id);if(!f)return;const d=docLimpo(el.value);
  if(d&&!docValido(d)){toast('CNPJ ou CPF inválido. Confira os números.',5000);el.value=docFmt(f.cnpj||'');return;}
  if(d)f.cnpj=d;else delete f.cnpj;el.value=docFmt(d);save();toast(d?'CNPJ guardado no fornecedor':'CNPJ removido');}
let BEN_SEL=new Set(),BEN_FORN='',BEN_EDITA=false;
function benNome(g){const l=g&&g.itens&&g.itens[0]&&g.itens[0].lanc;return (!l||g.vendas||grupoTipo(l.grupo)==='receita')?'':(l.fornecedor||'').trim();}
function benAbertos(nome){const n=(nome||'').trim().toLowerCase();if(!n)return [];return bolGruposAbertos().filter(g=>!g.pago&&benNome(g).toLowerCase()===n).sort((a,b)=>(a.data||'').localeCompare(b.data||''));}
function benAtual(){return (window._liqG||[]).find(x=>x.key===liqDetKey)||null;}
function benSecG(g){return `<div id="benSec">${benSecHTML(g)}</div>`;}
function benSecRender(){const el=document.getElementById('benSec');const g=benAtual();if(el&&g)el.innerHTML=benSecHTML(g);}
function benSecHTML(g){const nome=benNome(g);if(!nome)return '';
  if(BEN_FORN!==nome.toLowerCase()){BEN_FORN=nome.toLowerCase();BEN_SEL=new Set();BEN_EDITA=false;}
  const fd=fornDoc(nome);const edita=bolPode();const hoje=hojeISO();
  let h=bolH('Beneficiário · para achar no DDA do banco');
  if(fd.doc&&!BEN_EDITA){
    h+=`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:16px;font-weight:700;user-select:all">${esc(docFmt(fd.doc))}</div>
        <button class="btn btn-primary btn-sm" onclick="copiarTxt('${esc(fd.doc)}','${docLimpo(fd.doc).length===11?'CPF':'CNPJ'} copiado')">Copiar ${docLimpo(fd.doc).length===11?'CPF':'CNPJ'}</button>
        ${edita?`<button class="btn btn-ghost btn-sm" style="color:var(--muted)" onclick="BEN_EDITA=true;benSecRender()">Alterar</button>`:''}</div>
      ${fd.fonte==='nota'?`<div class="gp-mini" style="margin-top:6px">É o CNPJ de quem emitiu as notas de ${esc(nome)}. Se o boleto sai em nome de outra empresa, clique em Alterar.</div>`:''}`;
  }else if(edita){
    h+=`<div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" id="ben_doc" inputmode="text" autocomplete="off" spellcheck="false" placeholder="CNPJ ou CPF do beneficiário" value="${esc(docFmt(fd.doc))}" onkeydown="if(event.key==='Enter'){event.preventDefault();benSalvarDoc();}" style="flex:1 1 200px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px">
        <button class="btn btn-primary btn-sm" onclick="benSalvarDoc()">Guardar</button>${BEN_EDITA?`<button class="btn btn-ghost btn-sm" onclick="BEN_EDITA=false;benSecRender()">Cancelar</button>`:''}</div>
      <div class="gp-mini" style="margin-top:6px">Informe uma vez: fica guardado em ${esc(nome)} e aparece em todos os boletos dele.</div>`;
  }else h+=`<div class="gp-mini">O CNPJ de ${esc(nome)} ainda não foi informado.</div>`;
  const ab=window._benG=benAbertos(nome);
  if(ab.length>1||(ab.length===1&&ab[0].key!==g.key)){
    const sel=ab.filter(x=>BEN_SEL.has(x.key));const base=sel.length?sel:ab;const tot=base.reduce((s,x)=>s+x.valor,0);const de=base[0].data,ate=base[base.length-1].data;const pagto=podeFinPagto();
    h+=`<div style="font-size:13px;font-weight:600;margin:16px 0 4px">${ab.length} boleto${ab.length>1?'s':''} em aberto deste fornecedor · ${fmtBRL(ab.reduce((s,x)=>s+x.valor,0))}</div>
      <div class="gp-mini" style="margin-bottom:8px">No DDA, filtre de <b>${fmtDataBR(de)}</b> a <b>${fmtDataBR(ate)}</b> com o CNPJ acima para ver ${sel.length===1?'o boleto marcado':sel.length?'os '+sel.length+' marcados':'todos eles'} (${fmtBRL(tot)}) e pagar de uma vez.</div>
      ${ab.map((x,i)=>{const l=x.itens[0].lanc;const venc=x.data<hoje;return `<div style="display:grid;grid-template-columns:${pagto?'26px ':''}1fr auto;gap:8px;align-items:center;font-size:12.5px;padding:7px 0;border-bottom:1px solid var(--line)">
        ${pagto?`<input type="checkbox" ${BEN_SEL.has(x.key)?'checked':''} onchange="benMarca(${i},this.checked)" style="width:17px;height:17px" aria-label="Marcar este boleto">`:''}
        <span ${x.key===g.key?'':`onclick="benAbrir(${i})" title="Abrir este boleto"`} style="min-width:0;${x.key===g.key?'font-weight:700':'cursor:pointer'}"><span style="${venc?'color:var(--red)':''}">${fmtDataBR(x.data)}</span>${l.nfe?' · NF '+esc(l.nfe):''}${x.n>1?' · '+(x.idx+1)+'/'+x.n:''}${x.key===g.key?' <span class="tag tag-navy" style="font-size:9px;padding:0 5px">ESTE</span>':''}${bolSelo(bolDeG(x))}</span>
        <b style="white-space:nowrap">${fmtBRL(x.valor)}</b></div>`;}).join('')}
      ${pagto?`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px"><button class="btn btn-ghost btn-sm" onclick="benMarcaTodos()">${sel.length===ab.length?'Desmarcar todos':'Marcar todos'}</button>
        <button class="btn btn-primary btn-sm" ${sel.length?'':'disabled style="opacity:.5"'} onclick="benBaixar()">Dar baixa ${sel.length?(sel.length===1?'no marcado':'nos '+sel.length+' marcados')+' · '+fmtBRL(sel.reduce((s,x)=>s+x.valor,0)):'nos marcados'}</button></div>`:''}`;
  }
  return h;}
function benSalvarDoc(){const g=benAtual();const el=document.getElementById('ben_doc');if(!g||!el)return;const nome=benNome(g);const d=docLimpo(el.value);
  if(!d&&!BEN_EDITA)return toast('Informe o CNPJ ou o CPF');if(!fornDocSet(nome,d))return;BEN_EDITA=false;save();benSecRender();toast(d?'CNPJ guardado em '+nome:'CNPJ removido de '+nome);}
function benMarca(i,on){const x=(window._benG||[])[i];if(!x)return;if(on)BEN_SEL.add(x.key);else BEN_SEL.delete(x.key);benSecRender();}
function benMarcaTodos(){const ab=window._benG||[];if(ab.length&&ab.every(x=>BEN_SEL.has(x.key)))BEN_SEL=new Set();else BEN_SEL=new Set(ab.map(x=>x.key));benSecRender();}
function benAbrir(i){const x=(window._benG||[])[i];if(!x)return;const acha=()=>(window._liqG||[]).findIndex(y=>y.key===x.key);let j=acha();if(j<0){bolIrPara(x.data);j=acha();}if(j<0)return toast('Não encontrei esse boleto na lista');liqDetalhe(j);}
function benBaixar(){if(!podeFinPagto())return toast('Só quem tem a permissão "definir pagamentos" dá baixa');const gs=(window._benG||[]).filter(x=>BEN_SEL.has(x.key)&&!x.pago);if(!gs.length)return toast('Marque os boletos que foram pagos');
  baixaModal({alvos:gs.map(x=>({ids:[...new Set(x.ids)],idx:x.idx})),volta:'ben'});}
function liqDetalheRender(g){const l=g.itens[0].lanc;const rec=grupoTipo(l.grupo)==='receita';
  const C=(t,v)=>`<div style="min-width:0"><div style="font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;margin-bottom:2px">${t}</div><div style="font-size:13.5px;font-weight:600;overflow-wrap:anywhere">${v}</div></div>`;
  const G=x=>`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:12px 16px">${x}</div>`;
  const H=t=>`<div style="font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--navy);font-weight:700;margin:18px 0 10px;padding-top:14px;border-top:1px solid var(--line)">${t}</div>`;
  const pagoEm=g.itens.map(x=>x.liq.pagoEm||'').sort().slice(-1)[0]||'';const conc=g.itens.some(x=>x.liq.conc||x.lanc.conc||(Array.isArray(x.lanc.concPartes)&&x.lanc.concPartes.length));
  const formas=[...new Set(g.itens.map(x=>x.lanc.forma).filter(Boolean))].join(', ');
  const ext=g.extras?g.itens.map(x=>x.liq).reduce((a,x)=>({juros:(+a.juros||0)+(+x.juros||0),multa:(+a.multa||0)+(+x.multa||0),desconto:(+a.desconto||0)+(+x.desconto||0)}),{}):null;
  const parcela=(g.semData?`<div class="alert alert-amber cp-semdata-aviso" style="margin-bottom:12px">${icoWarn}<div>Esta parcela está <b>sem data de vencimento</b>. Ela aparece na data do lançamento (${fmtDataBR(g.data)}) só para não sumir. Abra a nota e informe o vencimento. <a href="#" class="cp-semdata-abrir" onclick="${podeFinNota()?`semDataAbrir('${g.ids[0]}')`:`liqIrParaNota('${g.ids[0]}')`};return false" style="color:var(--red);font-weight:600;white-space:nowrap">${podeFinNota()?'Abrir a nota':'Ver a nota'}</a></div></div>`:'')+G(C('Vencimento',g.semData?'<span style="color:var(--red)">⚠ sem data</span>':fmtDataBR(g.data))+C(g.extras?'Valor cobrado':'Valor',fmtBRL(g.valor))+C('Situação',(g.semData&&!g.pago?'<span style="color:var(--red)">Pendente · sem vencimento</span>':liqSitTxt(g.pago,g.data,pagoEm,rec))+(conc?' <span class="tag tag-green" style="font-size:9px;padding:0 5px">✓ BANCO</span>':''))+C('Forma',(()=>{const b=g.pago&&!g.vendas?baixaDe(g.ids[0],g.idx):null;if(!b)return formas?esc(formas):'—';return (formas?'<span style="color:var(--soft);font-weight:500">previsto: '+esc(formas)+'</span><br>':'')+(rec?'recebido: ':'pago: ')+esc(b.forma)+' em '+fmtDataBR(b.data);})()))
    +(ext?`<div class="gp-mini" style="margin-top:8px">Valor da nota nesta parcela ${fmtBRL(g.base)} · ${esc(liqExtrasTxt(ext))}</div>`:'')+(g.obs?`<div style="font-size:12.5px;margin-top:8px">📝 ${esc(g.obs)}</div>`:'');
  let meio='';
  if(g.vendas){meio=H(g.itens.length+' venda'+(g.itens.length>1?'s':'')+' neste recebimento')+g.itens.slice(0,60).map(x=>`<div style="display:flex;justify-content:space-between;gap:10px;font-size:12.5px;padding:5px 0;border-bottom:1px solid var(--line)"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${fmtDataBR(x.lanc.data)} · ${esc(x.lanc.descricao||x.lanc.sub||'')}</span><b style="white-space:nowrap">${fmtBRL(liqCobr(x.liq))}</b></div>`).join('')+(g.itens.length>60?`<div class="gp-mini" style="padding-top:6px">e mais ${g.itens.length-60}</div>`:'');}
  else{const itens=liqNotaDe(l);const tot=itens.reduce((s,x)=>s+(+x.valor||0),0);const parc=liqNotaParcelas(itens);const temNF=!!nfKey(l.nfe);
    const cats=[...new Set(itens.map(x=>(x.grupo||'')+(x.sub?' · '+x.sub:'')))];const obs=[...new Set(itens.map(x=>x.obs).filter(Boolean))].join(' · ');
    const def=l.pagtoPendente?'<span style="color:var(--gold)">⏳ aguardando o financeiro</span>':(l.pagtoPor||l.pagtoDefinidoEm)?esc(l.pagtoPor||'')+(l.pagtoDefinidoEm?(l.pagtoPor?' em ':'')+fmtDataBR(l.pagtoDefinidoEm):''):'';
    meio=H(temNF?'Nota de origem':'Lançamento de origem')
      +G(C(rec?'Cliente / origem':'Fornecedor',esc(l.fornecedor||'—'))+C('NF nº',l.nfe?esc(l.nfe):'sem nota')+C(temNF?'Data da nota':'Data',fmtDataBR(l.data))+C(temNF?'Total da nota':'Total',fmtBRL(tot))+C('Categoria',esc(cats.length>2?cats.slice(0,2).join(', ')+' e mais '+(cats.length-2):cats.join(', ')))+(def?C('Pagamento definido por',def):''))
      +(l.nfeChave?`<div class="gp-mini" style="margin-top:8px;overflow-wrap:anywhere">Chave da NF-e: ${esc(l.nfeChave)}</div>`:'')+(obs?`<div style="font-size:12.5px;margin-top:8px">📝 ${esc(obs)}</div>`:'')
      +`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn btn-primary btn-sm" onclick="liqIrParaNota('${l.id}')">${temNF?'Ver a nota nos lançamentos':'Ver o lançamento'} →</button>${podeFinNota()?`<button class="btn btn-ghost btn-sm" onclick="closeModal();editNota('${l.id}')">${temNF?'Editar a nota':'Editar o lançamento'}</button>`:''}</div>`
      +(parc.length>1?H(temNF?'Parcelas desta nota':'Parcelas deste lançamento')+parc.map(q=>`<div ${q.idx===g.idx?'':`onclick="liqDetalheIr(${q.idx},'${q.data||''}')" title="Abrir esta parcela"`} style="display:grid;grid-template-columns:44px 1fr auto;gap:10px;align-items:baseline;font-size:12.5px;padding:6px 0;border-bottom:1px solid var(--line);${q.idx===g.idx?'font-weight:700':'cursor:pointer'}"><span>${q.idx+1}/${parc.length}</span><span>${fmtDataBR(q.data)} · ${liqSitTxt(q.pago,q.data,q.pagoEm,rec)}${q.idx===g.idx?' <span class="tag tag-navy" style="font-size:9px;padding:0 5px">ESTA</span>':''}</span><span style="white-space:nowrap">${fmtBRL(q.valor)}</span></div>`).join(''):'')
      +H(itens.length+' '+(itens.length>1?'itens':'item')+(temNF?' na nota':''))+itens.slice(0,40).map(x=>`<div style="display:flex;justify-content:space-between;gap:10px;font-size:12.5px;padding:5px 0;border-bottom:1px solid var(--line)"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.descricao||'(sem descrição)')}${(+x.qtd>0)?' <span style="color:var(--soft)">· '+nNum(+x.qtd)+(x.uni?' '+esc(x.uni):'')+'</span>':''}</span><b style="white-space:nowrap">${fmtBRL(x.valor||0)}</b></div>`).join('')+(itens.length>40?`<div class="gp-mini" style="padding-top:6px">e mais ${itens.length-40} itens</div>`:'');}
  modal(`<div class="modal-head"><h3>${g.vendas?'Recebimento':'Parcela '+(g.idx+1)+' de '+g.n}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:15px;font-weight:700;margin-bottom:12px;overflow-wrap:anywhere">${esc(g.nome)}</div>
    ${parcela}${g.vendas?'':bolSecG(g)}${g.vendas?'':benSecG(g)}${meio}
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button>${podeFinPagto()?`<button class="btn ${g.pago?'btn-ghost':'btn-primary'}" onclick="liqDetalheBaixa()">${g.pago?'Desfazer a baixa':(rec?'Marcar como recebida':'Marcar como paga')}</button>`:''}</div>`,true);}
function liqTogglePagoMulti(ids,idx){if(!podeFinPagto())return toast('Só quem tem a permissão "definir pagamentos" dá baixa');const ls=(''+ids).split(',').map(id=>(DB.lancamentos||[]).find(x=>x.id===id)).filter(Boolean);if(!ls.length)return;
  const todos=ls.every(l=>l.liquidacoes&&l.liquidacoes[idx]&&l.liquidacoes[idx].pago);
  if(todos){baixaDesfazer(ls.map(l=>l.id),idx);save();viewFinanceiro();return toast('Baixa desfeita');}
  baixaModal({alvos:[{ids:ls.map(l=>l.id),idx}],volta:'lista'});}
function liqTogglePago(lancId,idx){liqTogglePagoMulti(lancId,idx);}
/* ===== Baixa com a forma e a data reais (#25) =====
   Lança-se a conta com a forma PREVISTA (boleto, crediário…) e, ao dar baixa, diz-se COMO foi paga (PIX, dinheiro, cartão…) e EM QUE DIA.
   A parcela guarda só pago + pagoEm (o que o resto do Flow já lê). Forma, data, quem e quando ficam em DB.baixas, mapa por id como
   DB.boletos, porque as parcelas (l.liquidacoes) são refeitas a cada edição da nota e campo novo ali some.
   Registro: {id, k: nota (bolChaveG), idx: nº da parcela, ids: lançamentos da parcela, forma, data, por, em}.
   O Fluxo de Caixa (liqDe) conta a parcela paga na data do registro; sem registro (baixas antigas), segue no vencimento. */
let BAIXA_IX=null, BAIXA_CTX=null;
function baixaMapa(){if(!DB.baixas||typeof DB.baixas!=='object'||Array.isArray(DB.baixas))DB.baixas={};return DB.baixas;}
function baixaDe(lancId,idx){const m=DB.baixas;if(!m||typeof m!=='object')return null;
  if(!BAIXA_IX||BAIXA_IX.ref!==m){const map=new Map();Object.values(m).forEach(r=>{if(r&&Array.isArray(r.ids))r.ids.forEach(id=>map.set(id+'|'+(+r.idx||0),r));});BAIXA_IX={ref:m,map};}
  return BAIXA_IX.map.get(lancId+'|'+(+idx||0))||null;}
function baixaChave(l){return nfKey(l.nfe)?'nf|'+nfKey(l.nfe)+'|'+(l.fornecedor||'').trim().toLowerCase():'id|'+l.id;}
function baixaApagar(ids,idx){const m=DB.baixas;if(!m||typeof m!=='object')return;const s=new Set(ids);
  Object.keys(m).forEach(k=>{const r=m[k];if(!r||(+r.idx||0)!==(+idx||0)||!(r.ids||[]).some(id=>s.has(id)))return;r.ids=r.ids.filter(id=>!s.has(id));if(!r.ids.length)delete m[k];});BAIXA_IX=null;}
function baixaDesfazer(ids,idx){const aj=new Map();ids.forEach(id=>{const b=baixaDe(id,idx);if(b&&b.ajuste)aj.set(id,b.ajuste);});
  ids.forEach(id=>{const l=(DB.lancamentos||[]).find(x=>x.id===id);const q=l&&(l.liquidacoes||[])[idx];if(q){q.pago=false;q.pagoEm='';if(q.conc)delete q.conc.pg;
    const a=aj.get(id);if(a){['juros','desconto'].forEach(k=>{if(+a[k])q[k]=+a[k];else delete q[k];});}}});baixaApagar(ids,idx);}   // parcela conciliada que é reaberta deixa de ser "paga pela conciliação": a tela de conciliação avisa em A conferir
/* valor pago diferente do cobrado (#25, 22/12/2026): só com uma parcela de um lançamento. A diferença vira juros (pagou a mais) ou desconto
   (pagou a menos) na parcela, que o refazer da nota preserva (liqExtrasDe). O DRE segue no valor da nota; o Fluxo usa liqCobr. O registro da
   baixa guarda juros/desconto de antes em "ajuste" para o desfazer devolver. */
function baixaAplicar(alvos,forma,data,valorPago){const m=baixaMapa();let n=0;
  alvos.forEach(a=>{const ls=a.ids.map(id=>(DB.lancamentos||[]).find(x=>x.id===id)).filter(l=>l&&(l.liquidacoes||[])[a.idx]);if(!ls.length)return;
    let ajuste=null;if(valorPago!=null&&alvos.length===1&&ls.length===1){const q=ls[0].liquidacoes[a.idx];if(!q.pago&&Math.abs(valorPago-liqCobr(q))>=0.005){
      ajuste={juros:+q.juros||0,desconto:+q.desconto||0};const d=+(valorPago-(+q.valor||0)-(+q.multa||0)).toFixed(2);
      delete q.juros;delete q.desconto;if(d>0)q.juros=d;else if(d<0)q.desconto=-d;}}
    let mexeu=false;ls.forEach(l=>{const q=l.liquidacoes[a.idx];if(!q.pago){q.pago=true;q.pagoEm=data;mexeu=true;}});if(!mexeu)return;
    baixaApagar(ls.map(l=>l.id),a.idx);const r={id:uid(),k:baixaChave(ls[0]),idx:a.idx,ids:ls.map(l=>l.id),forma,data,por:quemSou(),em:hojeISO()};if(ajuste)r.ajuste=ajuste;m[r.id]=r;n++;});
  BAIXA_IX=null;return n;}
function baixaResumo(alvos){let valor=0,rec=false;const prev=new Set(),nomes=[];
  alvos.forEach(a=>{const ls=a.ids.map(id=>(DB.lancamentos||[]).find(x=>x.id===id)).filter(Boolean);ls.forEach(l=>{const q=(l.liquidacoes||[])[a.idx];if(q&&!q.pago)valor+=liqCobr(q);if(l.forma)prev.add(l.forma);if(grupoTipo(l.grupo)==='receita')rec=true;});
    if(ls[0]){const n=(ls[0].liquidacoes||[]).length;nomes.push(liqNome(ls[0])+(n>1?' · '+(a.idx+1)+'/'+n:''));}});
  const editavel=alvos.length===1&&alvos[0].ids.length===1;
  return {valor:+valor.toFixed(2),rec,prev:[...prev],editavel,titulo:alvos.length>1?alvos.length+(rec?' recebimentos':' pagamentos'):(nomes[0]||'')};}
/* Conta de custo fixo/manual (DB.fin.contasPagar/contasReceber): não é refeita como a parcela, então forma e data ficam na própria conta
   (pagoEm, pagoForma, pagoPor). O lançamento espelho (syncContaLanc) segue no vencimento para o DRE e leva caixaEm para o Fluxo. */
function contaBaixaRow(c){const arr=((DB.fin||{})[c.key])||[];const i=arr.findIndex(x=>x&&x.id===c.id);return i<0?null:{row:arr[i],i};}
function contaBaixaResumo(c){const x=contaBaixaRow(c),rec=c.key!=='contasPagar';if(!x)return {valor:0,rec,prev:[],titulo:''};
  return {valor:+(+x.row.valor||0).toFixed(2),rec,prev:x.row.forma?[x.row.forma]:[],editavel:true,titulo:x.row.descricao||'(sem descrição)'};}
function contaBaixaAplicar(c,forma,data,valorPago){const x=contaBaixaRow(c);if(!x)return 0;const cf=c.key==='contasPagar'?'pago':'recebido';if(x.row[cf])return 0;
  if(valorPago!=null&&Math.abs(valorPago-(+x.row.valor||0))>=0.005){x.row.valorPrev=+x.row.valor||0;x.row.valor=valorPago;}
  x.row[cf]=true;x.row.pagoEm=data;x.row.pagoForma=forma;x.row.pagoPor=quemSou();syncContaLanc(c.key,x.row);return 1;}
function baixaModal(ctx){BAIXA_CTX=ctx;const r=ctx.conta?contaBaixaResumo(ctx.conta):baixaResumo(ctx.alvos);const h=hojeISO();
  const prev=r.prev.length===1?r.prev[0]:'';const formas=formasDoLado(r.rec?'receber':'pagar',prev);
  const lista=[...new Set([prev,...formas].filter(Boolean))];const pg=r.rec?'recebido':'pago',pgto=r.rec?'recebimento':'pagamento';
  modal(`<div class="modal-head"><h3>${r.rec?'Registrar recebimento':'Registrar pagamento'}</h3><button class="x" onclick="baixaFechar()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:15px;font-weight:700;margin-bottom:4px;overflow-wrap:anywhere">${esc(r.titulo)}</div>
    <div class="gp-mini" style="margin-bottom:14px">${fmtBRL(r.valor)}${r.prev.length?' · forma prevista: '+esc(r.prev.join(', ')):''}</div>
    <div class="grid-3 bx-campos" style="align-items:end">
      <div class="field"><label>Valor ${pg}</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="bx_valor" inputmode="numeric" value="${fmtMoneyInput(r.valor)}" ${r.editavel?'oninput="moneyMask(this)"':'disabled title="Com mais de uma parcela, o valor é a soma: dê baixa uma a uma para mudar"'}></div></div>
      <div class="field"><label>Forma de ${pgto} ${dicaHTML('A forma prevista no lançamento não muda: só esta baixa guarda a forma real.',{titulo:'Forma de '+pgto})}</label><select class="input" id="bx_forma">${lista.map(f=>`<option value="${esc(f)}" ${f===prev?'selected':''}>${esc(f)}</option>`).join('')}</select></div>
      <div class="field"><label>Data do ${pgto} ${dicaHTML('Pode ser um dia passado. A baixa entra no Fluxo de Caixa nesta data e com este valor.',{titulo:'Data do '+pgto})}</label><input type="date" class="input" id="bx_data" value="${h}" max="${h}"></div>
    </div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="baixaFechar()">Cancelar</button><button class="btn btn-primary" id="bx_ok" onclick="baixaConfirmar()">${r.rec?'Confirmar recebimento':'Confirmar pagamento'}</button></div>`,false,true);}
function baixaVoltar(){const c=BAIXA_CTX;BAIXA_CTX=null;if(c&&c.volta==='detalhe'){const g=(window._liqG||[]).find(x=>x.key===liqDetKey);if(g&&podeFinPagto())return liqDetalheRender(g);}
  if(c&&c.volta==='ben'){const g=typeof benAtual==='function'?benAtual():null;if(g)return liqDetalheRender(g);}
  if(c&&c.volta==='conta'&&c.conta){const x=contaBaixaRow(c.conta);if(x)return contaModal(c.conta.key,x.i);}closeModal();}
function baixaFechar(){baixaVoltar();}
function baixaConfirmar(){const c=BAIXA_CTX;if(!c)return closeModal();const forma=($('#bx_forma')||{}).value||'',data=($('#bx_data')||{}).value||'';
  if(!forma)return toast('Escolha a forma de pagamento');if(!data)return toast('Informe a data do pagamento');
  const vi=$('#bx_valor');const valorPago=vi&&!vi.disabled?moneyVal('bx_valor'):null;if(valorPago!=null&&!(valorPago>0))return toast('Informe o valor pago');
  if(data>hojeISO())return toast('A data do pagamento não pode ser no futuro');
  if(dataForaDoComum(data))return toast('Data '+fmtDataBR(data)+' fora do comum: confira o ano',6000);
  const n=c.conta?contaBaixaAplicar(c.conta,forma,data,valorPago):baixaAplicar(c.alvos,forma,data,valorPago);if(c.volta==='ben')BEN_SEL=new Set();
  save();viewFinanceiro();baixaVoltar();
  toast(n>1?n+' baixas registradas, entraram no Fluxo de Caixa em '+fmtDataBR(data):'Baixado ('+forma+' em '+fmtDataBR(data)+'), entrou no Fluxo de Caixa',5000);}
function liqTodas(){const out=[];(DB.lancamentos||[]).forEach(l=>liqDe(l).forEach(x=>out.push(x)));return out;}
function liqEntreDatas(de,ate){return liqTodas().filter(x=>x.data&&x.data>=de&&x.data<=ate);}
/* saldo de abertura: soma das contas bancárias cadastradas */
function saldoContas(){return ((DB.fin&&DB.fin.contasBancarias)||[]).reduce((s,c)=>s+(+c.saldo||0),0);}
/* Saldo REAL: abertura + só o que foi efetivamente pago/recebido até a data.
   Parcela vencida e nao quitada nao sai do saldo, porque o dinheiro ainda esta la. */
/* #492 (decisão 0004): cada conta pode ter a data do seu saldo inicial (campo opcional `data`, AAAA-MM-DD).
   Enquanto ALGUMA conta estiver sem data, vale a regra de sempre (soma tudo, sem corte) e o Fluxo avisa "Saldo inicial sem data".
   Com TODAS datadas, o caixa começa na data mais recente (saldoCorte): saldo em D = saldos iniciais + baixas depois do corte, até D;
   antes do corte não há saldo (saldoEm devolve null e o Fluxo mostra "—"). Conta existente fica com a data vazia: nada é inferido. */
function contaDataOk(c){return /^\d{4}-\d{2}-\d{2}$/.test((c&&c.data)||'');}
function saldoInicialSemData(){const cs=(DB.fin&&DB.fin.contasBancarias)||[];return cs.length>0&&cs.some(c=>!contaDataOk(c));}
function saldoDatas(){const cs=(DB.fin&&DB.fin.contasBancarias)||[];return cs.length&&!saldoInicialSemData()?[...new Set(cs.map(c=>c.data))].sort():[];}
function saldoCorte(){const d=saldoDatas();return d.length?d[d.length-1]:'';}
function saldoEm(dataISO){const corte=saldoCorte();if(corte&&dataISO<corte)return null;
  return +(liqTodas().filter(x=>x.data&&x.data<=dataISO&&x.pago&&(!corte||x.data>corte))
  .reduce((s,x)=>s+(grupoTipo(x.lanc.grupo)==='receita'?x.valor:-x.valor),saldoContas())).toFixed(2);}
/* Tudo que ainda vai acontecer: nao pago, incluindo vencido (continua a pagar) */
function liqEmAberto(ate){return liqTodas().filter(x=>!x.pago&&x.data&&x.data<=ate);}
/* gera as parcelas de uma compra: n vezes, a cada 30 dias (ou intervalo dado) */
/* Aplica as liquidações de um lançamento novo.
   Receita: usa o prazo da bandeira (D+0 dinheiro/pix, D+1 débito, D+30 crédito).
   Despesa: usa a condição informada (à vista ou parcelado).
   Se nada se aplicar, deixa sem liquidacoes = à vista.                     */
function aplicarLiquidacoes(l,cond){
  if(!l||!(+l.valor>0))return l;
  if(foraDoCaixa(l)){delete l.liquidacoes;return l;}   // permuta, bonificação e troca não têm parcela nem vencimento
  const ehRec=grupoTipo(l.grupo)==='receita';
  if(ehRec){
    const m=meioDoLanc(l);
    if(m&&meioRegra(m)!=='prazo'){l.liquidacoes=[{data:meioProximaData(m,l.data),valor:liqValor(l,+l.valor||0),pago:false}];return l;}
    const pz=m?meioPrazo(m):0;
    const parc=Math.max(1,parseInt(m&&m.parcelas)||1);
    if(!m||(pz===0&&parc===1))return l;                       // à vista de verdade
    const liq=liqValor(l,+l.valor||0);
    l.liquidacoes=parc>1?liqParcelas(diasSoma(l.data,pz),liq,parc)
                        :[{data:diasSoma(l.data,pz),valor:liq,pago:false}];
    return l;}
  const c=cond||{};const n=Math.max(1,parseInt(c.parcelas)||1);
  if(n<=1&&!c.vencimento)return l;                            // à vista
  // sem vencimento informado, parcelado de fornecedor é 30/60/90 (sem entrada)
  const base=c.vencimento||(n>1?mesesSoma(l.data,1):l.data);
  l.liquidacoes=liqParcelas(l.data,+l.valor||0,n,base,c.intervaloDias);
  return l;}
function liqParcelas(dataBase,total,n,primeiroVenc,intervaloDias){n=Math.max(1,parseInt(n)||1);
  const tot=+(+total||0).toFixed(2);const base=primeiroVenc||dataBase;
  const cada=+(tot/n).toFixed(2);const out=[];let acc=0;
  for(let i=0;i<n;i++){const v=(i===n-1)?+(tot-acc).toFixed(2):cada;acc=+(acc+v).toFixed(2);
    out.push({data:intervaloDias?diasSoma(base,intervaloDias*i):mesesSoma(base,i),valor:v,pago:false});}
  return out;}
/* contas a pagar EM ABERTO com vencimento no período e que ainda não viraram lançamento (no Flow a conta só vira
   lançamento ao ser paga). Entram no DRE, nos KPIs e no ponto de equilíbrio como despesa do período. */
function contasAbertas(de,ate){const comLanc=new Set((DB.lancamentos||[]).map(l=>l.fromConta).filter(Boolean));
  return (((DB.fin||{}).contasPagar)||[]).filter(x=>!x.pago&&x.vencimento&&x.vencimento>=de&&x.vencimento<=ate&&!comLanc.has(x.id)&&grupoTipo(x.grupo)!=='receita');}
function contasAbertasMes(ym){return contasAbertas(ym+'-01',ym+'-31');}
/* DRE de QUALQUER período (#316): a regra é uma só (dreLancDe). O mês continua por dreLanc(ym), igual ao de sempre; dia, semana,
   trimestre, semestre e ano usam o intervalo (dreLancIntervalo) com a mesma competência, as mesmas taxas calculadas e as mesmas
   contas em aberto. Só leitura: a soma dos meses de um trimestre ou ano bate com cada dreLanc mensal. */
function dreLanc(ym){return dreLancDe(lancMes(ym),contasAbertasMes(ym));}
function dreLancIntervalo(de,ate){return dreLancDe((DB.lancamentos||[]).filter(l=>l.data>=de&&l.data<=ate),contasAbertas(de,ate));}
function dreLancDe(ls,abertas){
  const receita={},despesa={};let recTot=0,despTot=0;
  abertas.forEach(x=>{const g=x.grupo||'Despesas Gerais',sub=(x.sub||'(sem subcategoria)')+' · em aberto';despesa[g]=despesa[g]||{};despesa[g][sub]=(despesa[g][sub]||0)+(+x.valor||0);despTot+=(+x.valor||0);});
  ls.forEach(l=>{const tipo=grupoTipo(l.grupo),bag=tipo==='receita'?receita:despesa,sub=l.sub||'(sem subcategoria)';
    bag[l.grupo]=bag[l.grupo]||{};bag[l.grupo][sub]=(bag[l.grupo][sub]||0)+(l.valor||0);
    if(tipo==='receita')recTot+=l.valor||0;else despTot+=l.valor||0;});
  // taxa das bandeiras: calculada na hora a partir das receitas, nunca lançada
  const tx=taxasRecebimento(ls);
  if(tx.total>0){despesa[TAXA_GRUPO]=despesa[TAXA_GRUPO]||{};
    despesa[TAXA_GRUPO][TAXA_SUB]=(despesa[TAXA_GRUPO][TAXA_SUB]||0)+tx.total;despTot+=tx.total;}
  return {receita,despesa,recTot,despTot,resultado:recTot-despTot,taxasRec:tx};
}
/* CMV dividido em Cozinha (produção) × Bebidas e revenda (09/11/2026): compra de produto marcado como revenda,
   ou de produto/subcategoria "Bebidas". Só visualização dentro do centro CMV e no card "CMV real". */
function dreEhBebida(l){const ins=l&&l.insumoId?DB.insumos[l.insumoId]:null;if(ins&&ins.revenda)return true;const s=lmNorm((ins&&(ins.sub||ins.cat))||l.sub||'');return /bebid/.test(s);}
function dreCmvSplit(ym){return dreCmvSplitDe(lancMes(ym),(function(){try{return contasAbertasMes(ym);}catch(e){return [];}})());}
function dreCmvSplitDe(ls,abertas){let beb=0,coz=0;const add=l=>{if(!l||lmNorm(l.grupo)!=='cmv')return;const v=+l.valor||0;if(dreEhBebida(l))beb+=v;else coz+=v;};ls.forEach(add);abertas.forEach(add);return {bebidas:beb,cozinha:coz};}
/* DRE condensado na Estrutura de Referência PLL. É SÓ visualização: categorias e lançamentos não mudam.
   Cada grupo/subcategoria do plano de contas cai em um dos 7 centros, nesta ordem. */
const DRE_CENTROS=[
 {id:'cmv',nome:'CMV',max:30,ref:'≤ 30%'},
 {id:'cmo',nome:'CMO',max:25,ref:'≤ 25%'},
 {id:'fixas',nome:'Despesas Fixas e Operacionais',max:15,ref:'≤ 15%'},
 {id:'impostos',nome:'Impostos',max:8,ref:'≤ 8%'},
 {id:'taxas',nome:'Taxas de cartão',max:3,ref:'≤ 3%'},
 {id:'mkt',nome:'Marketing',min:2,max:5,ref:'2% a 5%'},
 {id:'manut',nome:'Manutenção',min:1,max:2,ref:'1% a 2%'}];
const DRE_LUCRO_REF=15;
/* Régua ajustável: o dono pode mudar as metas em Parâmetros › Metas (fin.reguaPLL). CMV continua vindo do CMV alvo. */
function reguaPLL(){return (DB.fin&&DB.fin.reguaPLL)||{};}
