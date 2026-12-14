/* ===================== NOTA SEM VALOR: BONIFICAÇÃO E TROCA =====================
   Bonificação: o fornecedor manda mercadoria de graça. Entra no estoque com custo zero (o custo médio cai), sem DRE, sem caixa, sem conta a pagar.
   Troca: o fornecedor repõe um item com problema. Entra no estoque pelo custo médio atual (não mexe nele) e, se marcado, o item devolvido sai do estoque.
   O lançamento é gravado com valor 0 (nada a somar em DRE, Fluxo e relatórios), tipoNota ('bonif'|'troca'), vRef (valor que veio na nota, só referência)
   e forma 'Bonificação' ou 'Troca'. O preço de compra do produto (ins.preco/qtd, usado nas fichas) NÃO muda. */
const NOTA_TIPOS={compra:'Compra',bonif:'Bonificação',troca:'Troca'};
let lmTipoNota='compra',lmTrocaSaida=true,lmTipoDet=null;
function ehNotaGratis(l){return !!l&&(l.tipoNota==='bonif'||l.tipoNota==='troca');}
function foraDoCaixa(l){return ehPermuta(l)||ehNotaGratis(l);}
function lmGratis(){return lmTipoNota==='bonif'||lmTipoNota==='troca';}
function lmLinhaOk(r){return !!(r&&r.grupo&&(lmTotalLinha(r)>0||(lmGratis()&&+r.qtd>0&&(((r.desc||'').trim())||r.insumoId))));}
/* reconhece pela natureza da operação, pelo CFOP dos itens e pela forma de pagamento (Sefaz, XML) */
function notaTipoDetecta(n){n=n||{};const nat=lmNorm(n.natOp||'');
  const cfops=(n.itens||[]).map(it=>String(it.cfop||'').replace(/\D/g,'')).filter(Boolean);
  const tp=(n.pagamentos||[]).map(p=>String(p.tPag||'')).concat(n.tPags||[]);const nDup=((n.duplicatas||n.dups)||[]).filter(d=>+(d.valor||d.vDup)>0).length;
  let tipo='';
  if(/\bbonific|\bbrinde|\bdoac|amostra gr/.test(nat)||(cfops.length&&cfops.every(c=>/^[1256]91[01]$/.test(c))))tipo='bonif';
  else if(/\btrocas?\b/.test(nat))tipo='troca';   // "substituição" não: pegaria "substituição tributária" das vendas com ST
  // sem pagamento: só remessa ou outras saídas (nota que substitui cupom de supermercado também vem com pagamento 90 e é compra)
  const semPagto=!tipo&&tp.length>0&&tp.every(t=>t==='90')&&!nDup&&/\bremessa\b|\boutras? saidas?\b/.test(nat);
  return {tipo,semPagto,natOp:(n.natOp||'').trim()};}
function lmTipoSet(t){if(!NOTA_TIPOS[t])return;lmTipoNota=t;lmTipoRender();renderLmRows();}
function lmTipoRender(){const el=document.getElementById('lm_tipo');const g=lmGratis();
  if(el){const det=lmTipoDet;const aviso=det&&det.tipo&&det.tipo===lmTipoNota?`<span class="gp-mini" style="color:var(--green)">reconhecida pela natureza da operação${det.natOp?': "'+esc(det.natOp)+'"':''}</span>`
      :(det&&det.semPagto&&!g?`<span class="gp-mini" style="color:var(--amber)">a nota veio sem pagamento e sem boleto${det.natOp?' ("'+esc(det.natOp)+'")':''}: se for bonificação ou troca, escolha ao lado</span>`:'');
    const efeito=lmTipoNota==='bonif'?'Entra no estoque com <b>custo zero</b> (o custo médio do produto cai). <b>Não</b> entra no DRE, no caixa nem em Contas a Pagar. O preço de compra das fichas não muda. Os valores abaixo ficam só como referência.'
      :lmTipoNota==='troca'?'O fornecedor repôs um item com problema. Entra no estoque pelo <b>custo médio atual</b>, sem mexer nele. <b>Não</b> entra no DRE, no caixa nem em Contas a Pagar. Os valores abaixo ficam só como referência.':'';
    el.innerHTML=`<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span style="font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700">Tipo da nota</span>
      <div class="gp-seg">${Object.entries(NOTA_TIPOS).map(([k,v])=>`<button class="${lmTipoNota===k?'on':''}" onclick="lmTipoSet('${k}')">${v}</button>`).join('')}</div>${aviso}</div>
      ${g?`<div style="font-size:12.5px;color:var(--ink);margin-top:8px;line-height:1.5">${efeito}</div>`:''}
      ${lmTipoNota==='troca'?`<label style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12.5px;cursor:pointer"><input type="checkbox" ${lmTrocaSaida?'checked':''} onchange="lmTrocaSaida=this.checked"> Dar saída do item devolvido <span class="gp-mini">(desmarque se ele já saiu do estoque, por perda ou desperdício)</span></label>`:''}`;
    el.style.borderColor=g?'var(--gold)':'var(--line)';}
  const pw=document.getElementById('lm_parc_wrap');if(pw)pw.style.display=g?'none':((sepAtivo()&&!lmEdit&&lmPagtoModo==='depois')?'none':'inline-flex');
  const ps=document.getElementById('lm_pagseg');if(ps)ps.style.display=g?'none':'';
  const tl=document.getElementById('lm_total_lbl');if(tl)tl.textContent=g?'Valor da nota (só referência)':'Total da nota';}
/* grava no lançamento o tipo da nota escolhido na janela */
function lmNotaMarca(nv,valorFace){
  if(lmGratis()){nv.tipoNota=lmTipoNota;nv.vRef=+(+valorFace||0).toFixed(2);nv.valor=0;nv.forma=NOTA_TIPOS[lmTipoNota];
    if(lmTipoNota==='troca')nv.trocaSaida=!!lmTrocaSaida;else delete nv.trocaSaida;
    delete nv.liquidacoes;delete nv.meioId;delete nv.pagtoPendente;}
  else{const era=ehNotaGratis(nv);delete nv.tipoNota;delete nv.vRef;delete nv.trocaSaida;if(era&&Object.values(NOTA_TIPOS).includes(nv.forma))nv.forma='';}}
/* entrada no estoque de bonificação (custo zero) ou troca (custo médio atual, com saída do item devolvido) */
function lmEntradaGratis(nv,ins,qi){estReverter('lanc',nv.id);if(!estCfg().entradas||!ins||!(qi>0))return;
  const troca=nv.tipoNota==='troca';const obs=(nv.fornecedor||'')+(nv.nfe?' · NF '+nv.nfe:'');const arm=nv.arm||estArmEntradaDe(ins);
  estMov('entrada',ins.id,qi,{custo:troca?estCustoAtual(ins):0,gratis:!troca,origem:'lanc',refId:nv.id,data:nv.data,arm,motivo:troca?'Troca':'Bonificação',obs});
  if(troca&&nv.trocaSaida)estMov('saida',ins.id,qi,{origem:'lanc',refId:nv.id,data:nv.data,arm,motivo:'Devolvido na troca',obs});}
function notaGratisTag(l){return ehNotaGratis(l)?` <span class="tag ${l.tipoNota==='bonif'?'tag-green':'tag-gray'}" style="font-size:9px;padding:0 5px;letter-spacing:.3px" title="Não entra no DRE nem no caixa${+l.vRef>0?'. Valor na nota: '+fmtBRL(+l.vRef):''}">${l.tipoNota==='bonif'?'BONIFICAÇÃO':'TROCA'}</span>`:'';}
/* XML importado pela tela de Produtos que é bonificação ou troca: abre na janela de lançamento, já com o tipo marcado */
function lmAbrirDoXml(d,det){lancarModal();lmTipoNota=det.tipo;lmTipoDet=det;
  const forn=(d.fornecedor||'').trim();const hist=(DB.lancamentos||[]).filter(l=>l.grupo&&l.fornecedor&&lmNorm(l.fornecedor)===lmNorm(forn)).sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  const gDef=hist.length?hist[0].grupo:'CMV',sDef=hist.length?(hist[0].sub||''):'';
  lancDraft=lmAgrupar((d.itens||[]).map(it=>{const raw=(it.desc||'').trim();const m=lmAcharInsumo(raw,forn);const ins=(m&&m.mesmoForn)?DB.insumos[m.id]:null;
    const qtd=+it.qtd||1;const tot=+(+it.vTotal||0).toFixed(2);const vun=qtd>0?tot/qtd:tot;const u=(it.uCom||'').trim();const hi=ins?hist.find(l=>l.insumoId===ins.id):null;
    return Object.assign(lmBlank(),{data:d.data||hojeISO(),grupo:hi?hi.grupo:gDef,sub:hi?(hi.sub||''):sDef,desc:ins?ins.nome:raw,descOrig:raw,nf:d.nNF||'',fromIA:true,fornecedor:forn,vun,vunStr:fmtUnitInput(vun),qtd,forma:'',insumoId:ins?ins.id:'',insSugerido:(m&&!m.mesmoForn)?m.id:'',uni:normUniNfe(u)||u,_uCom:u});}));
  if(!lancDraft.length)lancDraft=[lmBlank()];
  renderLmRows();lmTipoRender();const bn=$('#lm_bulk_nf');if(bn&&d.nNF)bn.value=d.nNF;
  lmIaStatus('XML da NF '+esc(d.nNF||'')+' de '+esc(forn)+'. É '+(det.tipo==='bonif'?'bonificação':'troca')+': confira os itens e o vínculo com o cadastro e clique em Lançar.','info');}

/* ===================== PERMUTA COM FORNECEDOR =====================
   O fornecedor entrega mercadoria e recebe em refeições. A nota de compra é lançada com a forma "Permuta" e vira crédito do fornecedor;
   cada refeição dele é lançada como receita, também na forma "Permuta" e com o mesmo fornecedor, e vai dando baixa no saldo.
   Lançamento em permuta NÃO mexe no caixa (fica fora do Fluxo, do saldo e das Contas a Pagar/Receber), mas continua no DRE pela data.
   Nada novo é gravado no lançamento: a permuta é reconhecida pela forma e o saldo é calculado na leitura, por nome de fornecedor. */
const PERMUTA='Permuta';
let permSel=null;
function ehPermutaForma(f){return /^permuta/i.test((''+(f==null?'':f)).trim());}
function ehPermuta(l){return !!l&&!l.pagtoPendente&&ehPermutaForma(l.forma);}
function permNome(n){return (''+(n==null?'':n)).trim().toLowerCase();}
function permutaFormaNome(){return (DB.formasPagamento||[]).find(ehPermutaForma)||PERMUTA;}
function permutaTem(){return (DB.lancamentos||[]).some(ehPermuta);}
function permutaSaldos(excl){const M={};(DB.lancamentos||[]).forEach(l=>{if(!ehPermuta(l)||(excl&&excl.has(l.id)))return;const k=permNome(l.fornecedor)||'?';
    const p=M[k]||(M[k]={key:k,nome:(l.fornecedor||'').trim()||'Sem fornecedor informado',compra:0,consumo:0,movs:[],ult:''});
    const v=+l.valor||0;if(grupoTipo(l.grupo)==='receita')p.consumo+=v;else p.compra+=v;p.movs.push(l);if((l.data||'')>p.ult)p.ult=l.data||'';});
  return Object.values(M).map(p=>{p.saldo=+(p.compra-p.consumo).toFixed(2);return p;}).sort((a,b)=>(b.saldo-a.saldo)||a.nome.localeCompare(b.nome));}
function permutaSaldoDe(nome,excl){const k=permNome(nome);if(!k)return 0;const p=permutaSaldos(excl).find(x=>x.key===k);return p?p.saldo:0;}
/* aviso dentro do formulário de lançamento: o que a permuta faz com o saldo de cada fornecedor do rascunho */
function lmPermutaRefresh(){const el=document.getElementById('lm_perm');if(!el)return;
  const todas=(typeof lancDraft!=='undefined'&&lancDraft?lancDraft:[]).filter(r=>ehPermutaForma(r.forma));
  if(!todas.length){el.innerHTML='';return;}
  const excl=new Set(lancDraft.map(r=>r._id).filter(Boolean)),G={};let semForn=0;
  todas.forEach(r=>{const nome=(r.fornecedor||'').trim();if(!nome){semForn++;return;}const k=permNome(nome),g=G[k]||(G[k]={nome,compra:0,consumo:0}),v=lmTotalLinha(r)||0;
    if(grupoTipo(r.grupo)==='receita')g.consumo+=v;else g.compra+=v;});
  const L=Object.keys(G).map(k=>{const g=G[k],base=permutaSaldoDe(g.nome,excl),dep=+(base+g.compra-g.consumo).toFixed(2),p=[];
    if(g.compra>0)p.push('compra de <b>'+fmtBRL(g.compra)+'</b> vira crédito em refeições');if(g.consumo>0)p.push('consumo de <b>'+fmtBRL(g.consumo)+'</b> dá baixa no saldo');
    return `<div>Permuta com <b>${bdHtml(g.nome)}</b>: ${p.length?p.join(' e ')+'. ':''}Saldo de ${fmtBRL(base)}${(g.compra||g.consumo)?' passa para <b style="color:'+(dep<0?'var(--red)':'inherit')+'">'+fmtBRL(dep)+'</b>':''}.${dep<0?' O fornecedor consumiu mais do que entregou.':''}</div>`;});
  if(semForn)L.push(`<div style="color:var(--red)">Informe o fornecedor ${semForn===1?'na linha':'nas linhas'} em permuta: é pelo nome dele que o saldo é controlado.</div>`);
  el.innerHTML=`<div style="margin-top:10px;padding:9px 12px;border:1px solid var(--line);border-left:3px solid var(--gold);border-radius:10px;font-size:12.5px;line-height:1.55;display:grid;gap:3px">${L.join('')}<div style="color:var(--soft);font-size:11.5px">Lançamento em permuta não entra no caixa nem em Contas a Pagar ou Receber. No DRE ele continua, pela data.</div></div>`;}
function lmPermutaOk(){const falta=(lancDraft||[]).some(r=>lmTotalLinha(r)&&r.grupo&&ehPermutaForma(r.forma)&&!(r.fornecedor||'').trim());
  if(falta){toast('Lançamento em permuta precisa do fornecedor: é pelo nome dele que o saldo é controlado');return false;}return true;}
function permutaLancar(nome,receita){lmEdit=null;lmObs='';lmNfe=null;lmPagtoModo=podeFinPagto()?'agora':'depois';
  const r=Object.assign(lmBlank(),{fornecedor:nome||'',forma:permutaFormaNome()});
  if(receita){const g=Object.keys(DB.categorias||{}).find(x=>grupoTipo(x)==='receita');if(g){r.grupo=g;const sb=((DB.categorias[g]||{}).subs||[]).find(ehPermutaForma);if(sb)r.sub=sb;}r.desc='Refeição em permuta';}
  lancDraft=[r];lancarModal(true);}
function finPermutas(){const ps=permutaSaldos(),h=bdHtml;
  if(!ps.length)return `<div class="card card-pad" style="max-width:640px"><div class="ttl" style="font-size:15px;font-weight:600;margin-bottom:6px">Permutas com fornecedores</div><div style="font-size:13px;color:var(--muted);line-height:1.55;margin-bottom:14px">Nenhum lançamento em permuta ainda. Lance a nota de compra com a forma <b>${h(permutaFormaNome())}</b> e o valor vira crédito do fornecedor em refeições. Depois, cada refeição dele é lançada como receita, na mesma forma e com o mesmo fornecedor, e vai dando baixa no saldo.</div><button class="btn btn-primary btn-sm" onclick="permutaLancar('',false)">${icoPlus} Lançar compra em permuta</button></div>`;
  const aComp=ps.filter(p=>p.saldo>0).reduce((s,p)=>s+p.saldo,0),aFavor=ps.filter(p=>p.saldo<0).reduce((s,p)=>s-p.saldo,0),compra=ps.reduce((s,p)=>s+p.compra,0),consumo=ps.reduce((s,p)=>s+p.consumo,0);
  const sel=ps.find(p=>p.key===permSel),q=x=>(''+x).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'&quot;');
  const bts=p=>`<button class="btn btn-ghost btn-sm" onclick="permSel=${p.key===permSel?'null':"'"+q(p.key)+"'"};viewFinanceiro()">${p.key===permSel?'Fechar':'Extrato'}</button>${p.key==='?'?'':` <button class="btn btn-primary btn-sm" onclick="permutaLancar('${q(p.nome)}',true)">Lançar consumo</button>`}`;
  let extrato='';
  if(sel){const G=[];const idx={};
    sel.movs.slice().sort((a,b)=>(a.data||'').localeCompare(b.data||'')).forEach(l=>{const rec=grupoTipo(l.grupo)==='receita',nk=nfKey(l.nfe);const k=(!rec&&nk)?l.data+'|'+nk:'#'+l.id;
      let g=idx[k];if(!g){g=idx[k]={data:l.data,rec,nfe:l.nfe||'',desc:l.descricao||'',n:0,v:0,id:l.id};G.push(g);}g.n++;g.v+=+l.valor||0;if(g.n>1)g.desc='';});
    let acc=0;
    extrato=`<div class="card" style="margin-top:16px"><div style="padding:16px 18px 6px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><div style="font-size:15px;font-weight:600">Extrato da permuta · ${h(sel.nome)}</div><div style="font-size:12px;color:var(--soft);margin-top:2px">Compras somam no saldo; refeições consumidas dão baixa. Toque no movimento para abrir o lançamento.</div></div><button class="btn btn-ghost btn-sm" onclick="permSel=null;viewFinanceiro()">Fechar extrato</button></div>
      <div class="scroll-x"><table><thead><tr><th>Data</th><th>Movimento</th><th>Nota ou descrição</th><th class="num">Compra</th><th class="num">Consumo</th><th class="num">Saldo</th></tr></thead>
      <tbody>${G.map(g=>{acc=+(acc+(g.rec?-g.v:g.v)).toFixed(2);return `<tr style="cursor:pointer" onclick="editLancamento('${g.id}')"><td style="white-space:nowrap">${fmtDataBR(g.data)}</td><td>${g.rec?'Refeição consumida':'Compra em permuta'}</td><td>${g.nfe?'NF '+h(g.nfe)+(g.n>1?' · '+g.n+' itens':''):''}${g.nfe&&g.desc?' · ':''}${h(g.desc)}</td><td class="num">${g.rec?'':fmtBRL(g.v)}</td><td class="num">${g.rec?fmtBRL(g.v):''}</td><td class="num"><b${acc<0?' style="color:var(--red)"':''}>${fmtBRL(acc)}</b></td></tr>`;}).join('')}</tbody></table></div></div>`;}
  return `<section class="kpi-sec" aria-label="Indicadores"><div class="kpi-sec-cab no-print"><span>Indicadores</span></div><div class="kpi-grid bd-kpis">
      <div class="kpi"><div class="k-lbl">Saldo a compensar em refeições</div><div class="k-val">${fmtBRL(aComp)}</div><div class="k-sub" style="color:var(--soft)">${ps.filter(p=>p.saldo>0).length} fornecedor${ps.filter(p=>p.saldo>0).length===1?'':'es'} com crédito</div></div>
      <div class="kpi"><div class="k-lbl">Comprado em permuta</div><div class="k-val">${fmtBRL(compra)}</div><div class="k-sub" style="color:var(--soft)">notas lançadas na forma permuta</div></div>
      <div class="kpi"><div class="k-lbl">Consumido em refeições</div><div class="k-val">${fmtBRL(consumo)}</div><div class="k-sub" style="color:var(--soft)">${compra>0?fmtN(consumo/compra*100,0)+'% do que foi comprado':'receitas na forma permuta'}</div></div>
      <div class="kpi"><div class="k-lbl">A favor do restaurante</div><div class="k-val" style="color:${aFavor>0?'var(--red)':'inherit'}">${fmtBRL(aFavor)}</div><div class="k-sub" style="color:var(--soft)">${aFavor>0?'fornecedor consumiu mais do que entregou':'ninguém consumiu além do saldo'}</div></div>
    </div></section>
    <div class="card"><div style="padding:16px 18px 6px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><div style="font-size:15px;font-weight:600">Saldo por fornecedor</div><div style="font-size:12px;color:var(--soft);margin-top:2px">Permuta não passa pelo caixa: fica fora do Fluxo e das Contas a Pagar e a Receber, e entra no DRE como compra e como venda.</div></div><button class="btn btn-ghost btn-sm no-print" onclick="permutaLancar('',false)">${icoPlus} Compra em permuta</button></div>
      <div class="scroll-x"><table><thead><tr><th>Fornecedor</th><th class="num">Comprado</th><th class="num">Consumido</th><th class="num">Saldo disponível</th><th>Último movimento</th><th class="mob-hide"></th></tr></thead>
      <tbody>${ps.map(p=>`<tr${p.key===permSel?' style="background:var(--bg)"':''}><td><b>${h(p.nome)}</b>${p.key==='?'?'<div style="font-size:11.5px;color:var(--red)">abra o lançamento e informe o fornecedor</div>':''}<div class="mob-only no-print"><div style="display:flex;gap:6px;margin-top:7px;flex-wrap:wrap">${bts(p)}</div></div></td><td class="num">${fmtBRL(p.compra)}</td><td class="num">${fmtBRL(p.consumo)}</td><td class="num"><b style="color:${p.saldo<0?'var(--red)':(p.saldo>0?'var(--green)':'inherit')}">${fmtBRL(p.saldo)}</b></td><td style="white-space:nowrap">${p.ult?fmtDataBR(p.ult):'—'}</td>
        <td style="white-space:nowrap;text-align:right" class="no-print mob-hide">${bts(p)}</td></tr>`).join('')}</tbody>
      <tfoot><tr style="border-top:2px solid var(--navy);font-weight:700"><td style="padding:12px 13px">Total</td><td class="num" style="padding:12px 13px">${fmtBRL(compra)}</td><td class="num" style="padding:12px 13px">${fmtBRL(consumo)}</td><td class="num" style="padding:12px 13px">${fmtBRL(compra-consumo)}</td><td></td><td class="mob-hide"></td></tr></tfoot></table></div></div>
    ${extrato}`;}

