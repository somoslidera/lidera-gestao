/* ===== Taxas de cartão/PIX automáticas no DRE (sobre recebíveis) ===== */
/* ===== MEIOS DE RECEBIMENTO (bandeiras) =====
   Uma lista só, com id fixo (o nome é rótulo). Cada meio aparece como forma de
   pagamento no lançamento E como subcategoria de Receita. A taxa NÃO vira lançamento:
   o DRE calcula a linha na hora, então não polui a lista nem duplica gasto. */
const TAXA_SUB='Taxas de recebimento', TAXA_GRUPO='Despesas Financeiras';
/* o cadastro do meio alimenta os 2 lugares onde ele é escolhido: a Forma do
   lançamento e a subcategoria de Receita. Fonte única, sem redigitar. */
function sincronizarMeios(){const ms=meiosRec();if(!ms.length)return;
  DB.formasPagamento=DB.formasPagamento||[];
  DB.categorias=DB.categorias||{};
  const rec=DB.categorias['Receita'];
  ms.forEach(m=>{const nome=m.nome;
    if(!DB.formasPagamento.some(x=>(''+x).toLowerCase()===nome.toLowerCase()))DB.formasPagamento.push(nome);
    if(rec&&Array.isArray(rec.subs)&&!rec.subs.some(x=>(''+x).toLowerCase()===nome.toLowerCase()))rec.subs.push(nome);});
  const g=DB.categorias[TAXA_GRUPO];
  if(g&&Array.isArray(g.subs)&&!g.subs.includes(TAXA_SUB))g.subs.push(TAXA_SUB);
  migrarLadoFormas();}
/* renomear o meio leva junto os registros que já usavam o nome antigo */
function renomearMeio(m,novo){const velho=m.nome;novo=(''+novo).trim();if(!novo||novo===velho)return;
  const eq=(a,b)=>(''+(a||'')).toLowerCase()===(''+(b||'')).toLowerCase();
  m.nome=novo;
  /* meio recém-criado ainda não tinha nome: não existe registro antigo para levar junto. Sem esta saída, o nome vazio
     casava com todo lançamento sem forma de pagamento (e sem subcategoria), que passava a constar na bandeira nova. */
  if(!(''+(velho||'')).trim()){const cheio=x=>(''+(x||'')).trim();DB.formasPagamento=(DB.formasPagamento||[]).filter(cheio);
    const r0=DB.categorias&&DB.categorias['Receita'];if(r0&&Array.isArray(r0.subs))r0.subs=r0.subs.filter(cheio);sincronizarMeios();return;}
  DB.formasPagamento=(DB.formasPagamento||[]).map(x=>eq(x,velho)?novo:x);
  {const lv=formaLado(velho);formaLadoDel(velho);formaLadoSet(novo,lv);}
  const rec=DB.categorias&&DB.categorias['Receita'];
  if(rec&&Array.isArray(rec.subs))rec.subs=rec.subs.map(x=>eq(x,velho)?novo:x);
  (DB.lancamentos||[]).forEach(l=>{if(eq(l.forma,velho))l.forma=novo;if(eq(l.sub,velho))l.sub=novo;});
  sincronizarMeios();}
function meiosRec(){const f=(DB&&DB.fin)||{};return Array.isArray(f.meios)?f.meios.filter(m=>m&&m.id):[];}
function meioPorId(id){return meiosRec().find(m=>m.id===id)||null;}
function meioTaxa(m){return Math.max(0,+(m&&m.taxa)||0);}
function meioPrazo(m){return Math.max(0,parseInt((m&&m.prazo))||0);}   // dias até o dinheiro cair
/* Regra de recebimento do meio: 'prazo' (D+N, padrão), 'mensal' (1 ou 2 dias fixos do mês: m.dia1/m.dia2),
   'semanal' (m.diaSemana 0-6). m.corte = vendas até N dias antes da data entram nela; depois disso vão para a próxima. */
const MEIO_REGRAS=[['prazo','Dias após a venda'],['mensal','Dia(s) fixo(s) do mês'],['semanal','Dia da semana']];
const DIAS_SEMANA=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
function meioRegra(m){return (m&&(m.regra==='mensal'||m.regra==='semanal'))?m.regra:'prazo';}
function meioRegraTxt(m){const r=meioRegra(m);if(r==='mensal'){const ds=[m.dia1,m.dia2].filter(d=>d>0);return 'todo dia '+ds.join(' e ')+(m.corte>0?' · vendas até '+m.corte+' dia(s) antes':'');}
  if(r==='semanal')return 'toda '+(DIAS_SEMANA[m.diaSemana!=null?m.diaSemana:5]||'sexta').toLowerCase()+(m.corte>0?' · vendas até '+m.corte+' dia(s) antes':'');
  const p=meioPrazo(m);return p?'D+'+p:'no dia';}
function meioProximaData(m,dataVenda){const r=meioRegra(m);const base=dataVenda||hojeISO();if(r==='prazo')return diasSoma(base,meioPrazo(m));
  const min=diasSoma(base,Math.max(0,parseInt(m.corte)||0));   // primeira data em que a venda já "fechou"
  if(r==='semanal'){const alvo=(m.diaSemana!=null&&m.diaSemana>=0)?+m.diaSemana:5;const d=new Date(min+'T12:00:00');const dif=(alvo-d.getDay()+7)%7;return diasSoma(min,dif);}
  const dias=[m.dia1,m.dia2].map(x=>parseInt(x)||0).filter(x=>x>0);if(!dias.length)return min;
  const y=+min.slice(0,4),mo=+min.slice(5,7)-1;const cands=[];
  for(let k=0;k<3;k++){const ult=new Date(y,mo+k+1,0).getDate();dias.forEach(d=>{const dd=new Date(y,mo+k,Math.min(d,ult));cands.push(dd.getFullYear()+'-'+String(dd.getMonth()+1).padStart(2,'0')+'-'+String(dd.getDate()).padStart(2,'0'));});}
  cands.sort();return cands.find(c=>c>=min)||cands[cands.length-1];}
/* recalcula a data de recebimento das vendas desse meio que ainda não foram baixadas (depois de mudar a regra) */
function meioReaplicar(i){const m=meiosRec()[i];if(!m)return;let n=0;
  (DB.lancamentos||[]).forEach(l=>{if(grupoTipo(l.grupo)!=='receita')return;const mm=meioDoLanc(l);if(!mm||mm.id!==m.id)return;
    if((l.liquidacoes||[]).some(x=>x&&x.pago))return;delete l.liquidacoes;aplicarLiquidacoes(l,{});n++;});
  save();viewFinanceiro();toast(n?n+' venda(s) de '+m.nome+' com a data de recebimento recalculada':'Nenhuma venda em aberto desse meio');}
function receitaEhBruta(){return (DB.fin||{}).receitaBruta!==false;}   // padrão: ligado
/* acha o meio de um lançamento: pelo id gravado; senão pelo nome (sub ou forma) */
function meioDoLanc(l){if(!l||foraDoCaixa(l)||l.fromBanco)return null;   // permuta não é meio de recebimento: sem taxa e sem prazo. Lançado a partir do extrato (fromBanco): o valor já é o que entrou na conta, no dia em que entrou
  if(l.meioId){const m=meioPorId(l.meioId);if(m)return m;}
  const nm=x=>(''+(x||'')).trim().toLowerCase();
  const cand=[nm(l.sub),nm(l.forma)].filter(Boolean);
  return meiosRec().find(m=>cand.includes(nm(m.nome)))||null;}
/* total de taxa do período, e a quebra por meio (para o detalhe) */
/* #348: arredonda UMA vez por mês de competência e soma os meses; assim o DRE de um período (trimestre, semestre, ano)
   é sempre a soma dos DREs dos meses, sem diferença de centavos. O total de um mês é o mesmo de antes. */
function taxasRecebimento(ls){const porMeio={};const porYM={};
  if(!receitaEhBruta())return {total:0,porMeio,ativo:false};
  (ls||[]).forEach(l=>{if(grupoTipo(l.grupo)!=='receita')return;
    const m=meioDoLanc(l);if(!m)return;const pct=meioTaxa(m);if(pct<=0)return;
    const v=(+l.valor||0)*pct/100;if(v<=0)return;
    porMeio[m.id]=porMeio[m.id]||{meio:m,base:0,taxa:0};
    porMeio[m.id].base+=(+l.valor||0);porMeio[m.id].taxa+=v;const ym=(l.data||'').slice(0,7);porYM[ym]=(porYM[ym]||0)+v;});
  let total=0;Object.keys(porYM).forEach(k=>{total+=+porYM[k].toFixed(2);});
  return {total:+total.toFixed(2),porMeio,ativo:true};}
/* média ponderada das taxas — usada na projeção do modelo no lugar da taxa fixa antiga */
function taxaMediaRec(){const ms=meiosRec().filter(m=>meioTaxa(m)>0);if(!ms.length)return +(DB.fin.taxaCartao||0);
  return ms.reduce((a,m)=>a+meioTaxa(m),0)/ms.length;}
function taxaInfo(L){const m=meioDoLanc(L);return m?{pct:meioTaxa(m),sub:TAXA_SUB}:null;}
function ensureTaxaSubs(){const g=DB.categorias&&DB.categorias['Despesas Financeiras'];if(!g)return;['Taxa de Débito','Taxa de Crédito','Taxa de PIX'].forEach(s=>{if(!g.subs.includes(s))g.subs.push(s);});}
function syncTaxaLanc(L){ // lançamento automático de taxa desativado: apenas remove taxa antiga vinculada
  if(!L)return;if(foraDoCaixa(L)){delete L.liquidacoes;delete L.meioId;}DB.lancamentos=(DB.lancamentos||[]).filter(l=>l.fromTaxa!==L.id);
}
function syncAllTaxas(){ // lançamento automático de taxa desativado: apenas limpa as taxas automáticas existentes
  DB.lancamentos=(DB.lancamentos||[]).filter(l=>!l.autoTaxa);
}
function addLancamento(){const valor=moneyVal('lc_valor');if(!valor)return toast('Informe o valor');
  const novo={id:uid(),data:$('#lc_data').value||hojeISO(),grupo:$('#lc_grupo').value,sub:subDoGrupo($('#lc_grupo').value,$('#lc_sub').value),descricao:($('#lc_desc').value||'').trim(),fornecedor:($('#lc_fornecedor')?($('#lc_fornecedor').value||'').trim():''),valor,forma:$('#lc_forma').value||''};
  DB.lancamentos.push(novo);syncTaxaLanc(novo);
  if(ymOf($('#lc_data').value)!==curYM())lancYM=ymOf($('#lc_data').value);
  save();viewFinanceiro();toast('Lançamento registrado');}
/* ----- Popup de lançamento (uma ou várias linhas) ----- */
let lancDraft=[];
let lmEdit=null; // {nf,forn,ids:[...]} quando o modal está editando uma nota já lançada
const LM_GC='132px minmax(84px,1fr) minmax(88px,1.1fr) minmax(92px,1.3fr) 72px minmax(84px,1fr) minmax(80px,1fr) 92px 60px 88px 90px 76px 28px';   // soma mínima ~1168 px: cabe em 1280; abaixo disso .lm-grade quebra a linha em 2
/* ===== Seletor de categoria › subcategoria (popover de duas colunas; no celular, folha em dois passos) =====
   Substitui os dois selects nos lançamentos: o cliente vê as subcategorias de cada categoria antes de escolher. */
let _cp=null;
function catBtn(grupo,sub,cbCode,style){return `<button type="button" class="input cat-btn" style="${style||''}" data-g="${esc(grupo||'')}" data-s="${esc(sub||'')}" title="Categoria › subcategoria. Clique para escolher." onclick="catPickerOpen(this,(g,s)=>{${cbCode}})"><span class="cg">${grupo?esc(grupo):'<i>Categoria…</i>'}</span>${sub?`<span class="cs">› ${esc(sub)}</span>`:''}</button>`;}
function catBtnSet(btn,g,s){if(!btn)return;btn.dataset.g=g||'';btn.dataset.s=s||'';btn.innerHTML=`<span class="cg">${g?esc(g):'<i>Categoria…</i>'}</span>${s?`<span class="cs">› ${esc(s)}</span>`:''}`;}
function catPickerOpen(btn,cb){catPickerClose();const grupos=ordPt(Object.keys(DB.categorias||{}));const g0=btn.dataset.g||'';
  _cp={cb,btn,grupo:grupos.includes(g0)?g0:'',passo:(ehMobile()&&!g0)?1:2};
  const el=document.createElement('div');el.className='catpick';el.id='catpick';document.body.appendChild(el);catPickerRender();
  if(!ehMobile()){const r=btn.getBoundingClientRect();el.style.left=Math.max(8,Math.min(r.left,window.innerWidth-el.offsetWidth-8))+'px';const abaixo=r.bottom+4+el.offsetHeight<=window.innerHeight-8;el.style.top=(abaixo?r.bottom+4:Math.max(8,r.top-el.offsetHeight-4))+'px';}
  setTimeout(()=>{document.addEventListener('mousedown',catPickerOut,true);document.addEventListener('keydown',catPickerKey,true);},0);}
function catPickerRender(){const el=$('#catpick');if(!el||!_cp)return;const grupos=ordPt(Object.keys(DB.categorias||{}));const g=_cp.grupo;const subs=ordPt((((DB.categorias||{})[g]||{}).subs)||[]);const mob=ehMobile();
  const colG=`<div class="cp-col cp-g"><div class="cp-h">Categoria</div>${grupos.map(x=>{const c=DB.categorias[x]||{};return `<button class="${x===g?'on':''}" data-g="${esc(x)}" onmouseenter="if(!ehMobile())catPickerGrupo(this.dataset.g,true)" onclick="catPickerGrupo(this.dataset.g)">${esc(x)}${c.tipo==='receita'?'<span class="cp-rec">+</span>':''}<span class="cp-n">${(c.subs||[]).length}</span></button>`;}).join('')}</div>`;
  const colS=`<div class="cp-col cp-s"><div class="cp-h">${mob?`<button class="cp-back" onclick="_cp.passo=1;catPickerRender()" style="padding:4px 0">‹ Categorias</button> `:''}${g?esc(g)+' › subcategoria':'Subcategoria'}</div>${subs.length?subs.map(x=>`<button data-s="${esc(x)}" onclick="catPickerPick(this.dataset.s)">${esc(x)}</button>`).join(''):`<div class="cp-empty">${g?'Esta categoria não tem subcategorias.':'Passe o mouse por uma categoria para ver as subcategorias.'}</div>`}${g?`<button class="cp-only" onclick="catPickerPick('')">Só "${esc(g)}", sem subcategoria</button>`:''}</div>`;
  const sg=el.querySelector('.cp-g'),ss=el.querySelector('.cp-s');const scG=sg?sg.scrollTop:0,scS=ss?ss.scrollTop:0;   // guarda a rolagem: com muitas categorias, redesenhar no hover voltava a lista ao topo
  if(!mob&&sg&&ss){sg.querySelectorAll('button[data-g]').forEach(b=>b.classList.toggle('on',b.dataset.g===g));ss.outerHTML=colS;sg.scrollTop=scG;return;}
  el.innerHTML=mob?(_cp.passo===1?colG:colS):colG+colS;const ng=el.querySelector('.cp-g');if(ng)ng.scrollTop=scG;}
function catPickerGrupo(g,hover){if(!_cp)return;_cp.grupo=g;if(!hover&&ehMobile())_cp.passo=2;catPickerRender();}
function catPickerPick(s){if(!_cp)return;const g=_cp.grupo;const cb=_cp.cb,btn=_cp.btn;catPickerClose();catBtnSet(btn,g,s);try{cb.call(btn,g,s);}catch(e){console.error(e);}}
function catPickerOut(e){const el=$('#catpick');if(el&&!el.contains(e.target))catPickerClose();}
function catPickerKey(e){if(e.key==='Escape'){catPickerClose();e.stopPropagation();}}
function catPickerClose(){const el=$('#catpick');if(el)el.remove();_cp=null;document.removeEventListener('mousedown',catPickerOut,true);document.removeEventListener('keydown',catPickerKey,true);}
/* embalagem válida só para esta nota: r.embLanc={nome,qtd} (gravada no lançamento como embNome/embQtd), sem mexer no produto */
function insEmbDe(r,ins){if(r&&r.embLanc&&+r.embLanc.qtd>0)return {nome:r.embLanc.nome||'',qtd:+r.embLanc.qtd,soNota:true};return insEmb(ins);}
/* #152: embalagem escolhida por linha. "Unidade avulsa" é uma embalagem de 1 na unidade do produto, só nesta nota
   (gravada como embNome/embQtd=1, que a versão anterior do app também converte certo). A embalagem lembrada do produto não muda. */
function embEhAvulsa(e){return !!e&&+e.qtd===1;}
function lmEmbAvulsaNome(ins){return ins&&ins.uni==='un'?'unidade':uSym((ins&&ins.uni)||'un');}
const EMB_SIGLA={pct:'pacote',pc:'pacote',pac:'pacote',pacote:'pacote',cx:'caixa',caixa:'caixa',fd:'fardo',fardo:'fardo',sc:'saco',saco:'saco',dz:'duzia',duzia:'duzia',bd:'bandeja',bandeja:'bandeja',gf:'garrafa',garrafa:'garrafa',pt:'pote',pote:'pote',gl:'galao',galao:'galao',mc:'maco',maco:'maco',eng:'engradado',engradado:'engradado',bb:'bombona',bombona:'bombona',lata:'lata',bisnaga:'bisnaga',balde:'balde',pe:'pe'};
function embFamilia(s){return EMB_SIGLA[lmNorm(s).replace(/[^a-z]/g,'')]||'';}
/* a embalagem entra na conta desta linha? (mesma regra do lmQtdNaUnidade) */
function lmEmbAplica(r,ins){const emb=insEmbDe(r,ins);const ru=r.uni||'';return !!emb&&(!ru||ru==='un'||!BASE[ru]||!uniCompat(ru,ins.uni));}
/* aviso: a nota diz unidade (ou outra embalagem) e a embalagem lembrada é pacote; ou a nota é de troca/bonificação */
/* custo por unidade desta linha com a embalagem lembrada sai 3× abaixo do custo de sempre, e sem ela fica no normal:
   quase certo que a nota é de unidades avulsas (10 kg de açúcar a R$ 35 lançados como 10 fardos de 10 kg = 100 kg a R$ 0,35/kg) */
/* custos de referência do produto (por unidade de cadastro): o custo médio, o preço da última compra e a mediana das
   últimas entradas do livro. Só o custo médio não basta: uma entrada errada anterior (100 kg a R$ 0,35) já o derruba e
   a nota errada seguinte passa sem aviso. Basta UMA referência acusar. */
function custoRefsDe(ins){if(!ins)return [];const out=[];const add=v=>{v=+v;if(v>0&&isFinite(v)&&!out.some(x=>Math.abs(x-v)<1e-9))out.push(v);};
  add(estCustoAtual(ins));add(custoUnitCompra(ins));
  const cs=(DB.estoqueMov||[]).filter(m=>m.insumoId===ins.id&&m.tipo==='entrada'&&!m.gratis&&+m.custo>0).slice(-5).map(m=>+m.custo).sort((a,b)=>a-b);
  if(cs.length)add(cs[Math.floor(cs.length/2)]);return out;}
/* com a embalagem multiplicando, o custo por unidade sai 3× abaixo de uma referência e, sem ela, fica no normal */
function custoEmbSuspeito(ins,qtdNota,qi,tot){if(!ins||!(tot>0)||!(qi>0)||!(qtdNota>0)||!(qi>qtdNota*1.0001))return null;
  const cEmb=tot/qi,cAv=tot/qtdNota;
  for(const ref of custoRefsDe(ins)){if(cEmb<ref/3&&cAv>=ref/3&&cAv<=ref*3)return {cEmb,ref};}
  return null;}
function lmCustoEmbFora(r,ins){if(!ins||r.embOk||lmGratis()||!(+r.qtd>0))return null;const emb=insEmbDe(r,ins);
  if(!emb||emb.soNota||!(emb.qtd>1)||!lmEmbAplica(r,ins))return null;
  const cf=custoEmbSuspeito(ins,+r.qtd,lmQtdNaUnidade(r,ins),lmTotalLinha(r));if(!cf)return null;
  return {cEmb:cf.cEmb,ref:cf.ref,emb,u:uSym(ins.uni)};}
function lmEmbAviso(r,ins){const cf=lmCustoEmbFora(r,ins);
  if(cf)return 'a nota diz <b>'+fmtN(+r.qtd,(+r.qtd)%1?3:0)+' '+esc(String(r._uCom||r.uni||'un').toUpperCase())+'</b> e a embalagem lembrada é <b>'+esc(cf.emb.nome)+' com '+fmtN(cf.emb.qtd,cf.emb.qtd%1?3:0)+' '+cf.u+'</b>. Assim o '+cf.u+' sai a <b>'+fmtBRLp(cf.cEmb)+'</b>, e costuma custar '+fmtBRLp(cf.ref)+'. Confira.';
  if(!ins||ins.uni!=='un'||r.embOk||!(+r.qtd>0))return '';const emb=insEmbDe(r,ins);
  if(!emb||emb.soNota||!(emb.qtd>1)||!lmEmbAplica(r,ins))return '';
  const uc=String(r._uCom||r.uni||'').trim(),fu=embFamilia(uc),fe=embFamilia(emb.nome);
  const naoBate=(r.fromIA&&(r.uni||'')==='un')||(!!fu&&!!fe&&fu!==fe);
  if(!naoBate&&!lmGratis())return '';
  const q=fmtN(+r.qtd,(+r.qtd)%1?3:0);
  return (lmGratis()?'Nota de '+(lmTipoNota==='bonif'?'bonificação':'troca')+': ':'')+'a nota diz <b>'+q+' '+esc(uc?uc.toUpperCase():'un')+'</b>; a embalagem lembrada é <b>'+esc(emb.nome)+' com '+fmtN(emb.qtd,emb.qtd%1?3:0)+' un</b>. Confira.';}
/* quantidade final que entra no estoque, sempre visível antes de lançar */
function lmEntraTxt(r,ins){const qi=lmQtdNaUnidade(r,ins);if(qi==null)return '';
  const n=`<b style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:14px;color:var(--ink)">${fmtN(qi,qi%1?3:0)} ${uSym(ins.uni)}</b>`;
  if(!estCfg().entradas)return `= ${n} <span class="gp-mini">(o estoque não registra entradas)</span>`;
  if(!lmGratis()&&!(lmTotalLinha(r)>0))return `= ${n} <span class="gp-mini">(sem valor, não entra no estoque)</span>`;
  return `= ${n} ${estMultiArm()?'entram em <b>'+esc(estArmNome(estArmEntradaDe(ins)))+'</b>':'entram no estoque'}`;}
function lmEmbBloco(r,i){const ins=r&&r.insumoId&&DB.insumos[r.insumoId];if(!ins||!(+r.qtd>0)||lmQtdNaUnidade(r,ins)==null)return '';
  const lemb=insEmb(ins),e=(r.embLanc&&+r.embLanc.qtd>0)?r.embLanc:null,u=uSym(ins.uni);
  const sel=e?(embEhAvulsa(e)?'avulsa':'nota'):(lemb?'lemb':'avulsa');
  const opt=(v,t)=>`<option value="${v}" ${sel===v?'selected':''}>${esc(t)}</option>`;
  const ops=(lemb?opt('lemb',lemb.nome+' com '+fmtN(lemb.qtd,lemb.qtd%1?3:0)+' '+u+' (lembrada)'):'')
    +opt('avulsa',ins.uni==='un'?'unidade avulsa':u+' (sem embalagem)')
    +(e&&!embEhAvulsa(e)?opt('nota',e.nome+' com '+fmtN(+e.qtd,(+e.qtd)%1?3:0)+' '+u+' (só nesta nota)'):'')
    +opt('outra','Outra embalagem…');
  const av=lmEmbAviso(r,ins);const q=fmtN(+r.qtd,(+r.qtd)%1?3:0);
  return `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:12.5px;color:var(--muted);min-width:0">
      <span style="font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700">Embalagem</span>
      <select class="input lm-emb-sel" data-i="${i}" title="Como esta linha veio na nota. A troca vale só nesta nota e não muda o cadastro do produto." style="width:auto;max-width:100%;min-width:0;padding:4px 8px;height:auto;min-height:32px" onchange="lmEmbEscolher(${i},this.value)">${ops}</select>
      <span class="lm-entra" style="min-width:0">${lmEntraTxt(r,ins)}</span></div>
    ${av?`<div class="lm-emb-aviso" style="margin-top:6px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:12.5px;color:var(--ink);border:1px solid var(--amber);background:var(--amber-bg);border-radius:9px;padding:7px 10px"><span style="color:var(--amber);font-weight:700">⚠</span><span style="flex:1 1 220px;min-width:0">${av}</span>
      <button class="btn btn-primary btn-sm lm-emb-avulsa" onclick="lmEmbEscolher(${i},'avulsa')">Lançar ${q} ${ins.uni==='un'?'un avulsas':uSym(ins.uni)+' avulsos'}</button><button class="btn btn-ghost btn-sm" onclick="lmEmbEscolher(${i},'lemb')">É ${esc(insEmbDe(r,ins).nome)} mesmo</button></div>`:''}`;}
function lmEmbEscolher(i,v){const r=lancDraft[i];const ins=r&&DB.insumos[r.insumoId];if(!ins)return;
  if(v==='outra')return lmPadraoCompraModal(i);
  if(v==='avulsa')r.embLanc={nome:lmEmbAvulsaNome(ins),qtd:1};else if(v==='lemb')r.embLanc=null;
  r.embOk=true;renderLmRows();}
function lmEmbWrap(r,i,css){if(!(r&&r.insumoId&&DB.insumos[r.insumoId]))return '';const h=lmEmbBloco(r,i);return `<div id="lm_embw_${i}" class="lm-embw" style="${css}min-width:0;${h?'':'display:none'}">${h}</div>`;}
function lmEmbRefresh(i){const el=document.getElementById('lm_embw_'+i);if(!el)return;const h=lmEmbBloco(lancDraft[i],i);el.innerHTML=h;el.style.display=h?'':'none';}
function lmBlank(){return {embLanc:null,data:hojeISO(),grupo:'',sub:'',desc:'',nf:'',fornecedor:'',parcelas:1,parcelasLista:[],vencimento:'',vunStr:'',vun:0,qtd:1,forma:'',insumoId:'',insSugerido:'',uni:'',descOrig:'',fromIA:false};}
function lmTotalLinha(r){const q=+r.qtd||0,v=+r.vun||0;return Math.round(q*v*100)/100;}
function lmAgrupar(rows){const map=new Map();
  rows.forEach(r=>{const key=lmNorm(r.descOrig||r.desc)+'|'+Math.round((+r.vun||0)*100);
    const g=map.get(key);
    if(g){g.qtd=(+g.qtd||0)+(+r.qtd||0);g._tot+=lmTotalLinha(r);}
    else{const c=Object.assign({},r);c._tot=lmTotalLinha(r);map.set(key,c);}});
  return Array.from(map.values()).map(g=>{const q=+g.qtd||0;
    g.vun=q>0?(g._tot/q):g._tot;g.vunStr=fmtUnitInput(g.vun);delete g._tot;return g;});}
/* #181: a sub só vale se pertence ao grupo; senão fica vazia (grupo fora do cadastro = não mexe) */
function subDoGrupo(g,s){if(!s)return '';const c=(DB.categorias||{})[g];if(!c)return s;return (c.subs||[]).includes(s)?s:'';}
function subOptions(grupo,sel){const subs=ordPt((DB.categorias[grupo]||{subs:[]}).subs);return `<option value="">—</option>`+subs.map(s=>`<option ${s===sel?'selected':''}>${esc(s)}</option>`).join('');}
let lmPagtoModo='agora', lmObs='', lmNfe=null;   // lmNfe = {chave,cnpj,forn,nNF} quando o rascunho veio da caixa de entrada da Sefaz
function lancarModal(manterRascunho){if(!manterRascunho){lmParcPerguntou=false;lmEdit=null;lmObs='';lmNfe=null;lmPagtoModo=podeFinPagto()?'agora':'depois';lmTipoNota='compra';lmTrocaSaida=true;lmTipoDet=null;}if(!manterRascunho||!lancDraft.length)lancDraft=[lmBlank()];
  const temIA=(typeof CLOUD!=='undefined'&&CLOUD&&sb);
  const svgCam=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px;height:18px"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;
  // dois inputs de proposito: "capture" abre a camera direto, mas no iPhone esconde a galeria e o PDF
  const inputs=temIA?`<input type="file" id="lm_nota_cam" class="lm-ia-input" accept="image/*" capture="environment" style="display:none" onchange="lmLerNota(this)">
    <input type="file" id="lm_nota_file" class="lm-ia-input" accept="image/*,application/pdf" style="display:none" onchange="lmLerNota(this)">`:'';
  const iaBtn=temIA?`<button class="btn btn-ghost btn-sm lm-ia-btn mob-hide" id="lm_nota_btn" style="flex:0 0 auto" onclick="document.getElementById('lm_nota_file').click()">${svgCam} Ler nota (IA)</button>${inputs}`:'';
  // no celular a camera e a acao principal, em cima de tudo
  const iaMob=temIA?`<div class="mob-only" style="margin-bottom:14px">
    <button class="btn btn-primary lm-ia-btn" style="width:100%;min-height:54px;font-size:15.5px;justify-content:center;gap:10px" onclick="document.getElementById('lm_nota_cam').click()">${svgCam} Tirar foto da nota</button>
    <button class="btn btn-ghost lm-ia-btn" style="width:100%;min-height:44px;margin-top:8px;justify-content:center" onclick="document.getElementById('lm_nota_file').click()">🖼 Galeria ou PDF</button>
    <div style="font-size:12px;color:var(--soft);text-align:center;margin-top:8px">A IA lê os itens e preenche tudo. Ou preencha à mão abaixo.</div>
  </div>`:'';
  const grupoOpts=ordPt(Object.keys(DB.categorias||{})).map(g=>`<option>${esc(g)}</option>`).join(''), formaOpts=formasDoLado('pagar').map(x=>`<option>${esc(x)}</option>`).join('');
  const LB=(t,inner)=>`<div style="display:grid;grid-template-columns:96px 1fr;gap:8px;align-items:center"><span style="font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700">${t}</span><div style="min-width:0">${inner}</div></div>`;
  // celular: o mesmo "aplicar a todas" do desktop, em bloco recolhível (abre sozinho quando há mais de um item)
  const bulkMob=`<details class="mob-only" id="lm_bulk_m" ${lancDraft.length>1?'open':''} style="border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:12px;background:var(--bg)">
      <summary style="font-size:13px;font-weight:700;color:var(--navy);cursor:pointer;list-style:none;display:flex;justify-content:space-between;align-items:center">Aplicar a todos os itens <span style="font-weight:400;color:var(--soft);font-size:11.5px">data, categoria, NF, fornecedor…</span></summary>
      <div style="display:grid;gap:8px;margin-top:10px">
        ${LB('Data',`<input type="date" class="input" onchange="lmAplicarTodas('data',this.value)">`)}
        ${LB('Categoria',catBtn('','',`lmAplicarTodas('grupo',g);if(s)lmAplicarTodas('sub',s)`))}
        ${LB('NF nº',`<input class="input" placeholder="NF ou cupom (vazio gera nº interno)" onchange="lmAplicarTodas('nf',this.value)">`)}
        ${LB('Fornecedor',`<input class="input" autocomplete="off" onfocus="estSugTxt(this,lmFornNomes,false)" onclick="estSugTxt(this,lmFornNomes,false)" oninput="if(event.isTrusted)estSugTxt(this,lmFornNomes,true)" onkeydown="estSugTecla(event)" onblur="estSugSaiu(this)" placeholder="fornecedor" onchange="lmAplicarTodas('fornecedor',this.value)">`)}
        ${LB('Forma',`<select class="input" onchange="lmAplicarTodas('forma',this.value)"><option value="">Forma…</option>${formaOpts}</select>`)}
      </div>
    </details>`;
  const editando=!!lmEdit;
  const titulo=editando?('Editar nota'+(lmEdit.nf?' · NF '+esc(lmEdit.nf):'')):'Novo lançamento';
  const intro=editando?`Altere os itens da nota. <b>Remover um item exclui o lançamento</b>; <b>+ ${ehMobile()?'Adicionar item':'Adicionar linha'}</b> acrescenta um item novo à mesma nota.`
    :`Preencha um ou mais itens e use <b>+ ${ehMobile()?'Adicionar item':'Adicionar linha'}</b> para lançar vários de uma vez.`;
  modal(`<div class="modal-head"><h3>${titulo}</h3><button class="x" onclick="lmEdit=null;closeModal()">${icoX}</button></div>
  <div class="modal-body">
    ${editando?'':iaMob}
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap">
      <div style="font-size:12.5px;color:var(--muted)">${intro}</div>
      ${editando?'':iaBtn}
    </div>
    <div id="lm_ia_status" style="display:none;font-size:12.5px;margin-bottom:10px;padding:9px 12px;border-radius:10px"></div>
    <div id="lm_tipo" style="border:1px solid var(--line);border-radius:10px;padding:9px 11px;margin-bottom:12px"></div>
    <div class="${ehMobile()?'mob-hide':''}" style="background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:9px 11px;margin-bottom:12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <span style="font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700">Aplicar a todas</span>
      <input type="date" class="input" style="width:138px;padding:7px 9px" id="lm_bulk_data" title="Mesma data em todas as linhas" onchange="lmAplicarTodas('data',this.value)">
      ${catBtn('','',`lmAplicarTodas('grupo',g);if(s)lmAplicarTodas('sub',s)`,'width:260px;padding:7px 9px')}
      <input class="input" style="width:118px;padding:7px 9px" id="lm_bulk_nf" placeholder="NF nº…" title="Mesmo número de nota (ou cupom fiscal) em todas as linhas. Se ficar vazio, o Flow gera um número interno (INT-0001) para agrupar a compra." onchange="lmAplicarTodas('nf',this.value)">
      <input class="input" style="width:150px;padding:7px 9px" autocomplete="off" onfocus="estSugTxt(this,lmFornNomes,false)" onclick="estSugTxt(this,lmFornNomes,false)" oninput="if(event.isTrusted)estSugTxt(this,lmFornNomes,true)" onkeydown="estSugTecla(event)" onblur="estSugSaiu(this)" id="lm_bulk_forn" placeholder="Fornecedor…" title="Mesmo fornecedor em todas" onchange="lmAplicarTodas('fornecedor',this.value)">
      <select class="input" style="width:130px;padding:7px 9px" id="lm_bulk_forma" title="Mesma forma em todas" onchange="lmAplicarTodas('forma',this.value)"><option value="">Forma…</option>${formaOpts}</select>
    </div>
    ${bulkMob}
    <div class="${ehMobile()?'':'lm-grade'}"><div>
      <div class="mob-hide lm-gh" style="display:grid;grid-template-columns:${LM_GC};gap:8px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);padding:0 2px 5px"><span>Data</span><span style="grid-column:span 2">Categoria › Subcategoria</span><span>Descrição</span><span>NF nº</span><span>Produto</span><span>Fornecedor</span><span>Valor</span><span>Qtd</span><span style="text-align:right">Total</span><span>Forma</span><span>Parcelas</span><span></span></div>
      <div id="lm_rows"></div>
      <div id="lm_perm"></div>
    </div></div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;flex-wrap:wrap;gap:8px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn btn-ghost btn-sm" onclick="lmAddRow()">${icoPlus} ${ehMobile()?'Adicionar item':'Adicionar linha'}</button>${(sepAtivo()&&!editando)?`<div class="gp-seg" id="lm_pagseg" title="Com fiscal e financeiro separados, a nota pode ser lançada agora e o pagamento definido depois pelo financeiro"><button class="${lmPagtoModo==='agora'?'on':''}" ${podeFinPagto()?'':'disabled'} onclick="lmPagtoSet('agora')">Pagamento agora</button><button class="${lmPagtoModo==='depois'?'on':''}" onclick="lmPagtoSet('depois')">Deixar para o financeiro</button></div>`:''}<span id="lm_parc_wrap" style="display:${(sepAtivo()&&!editando&&lmPagtoModo==='depois')?'none':'inline-flex'};gap:8px;align-items:center"><button class="btn btn-ghost btn-sm" onclick="lmNotaParcelar()" title="Parcela o total da nota. Cada item recebe a sua fatia e o Contas a Pagar mostra a nota inteira.">Parcelar a nota</button><span id="lm_nota_parc" style="font-size:11.5px;color:var(--muted)"></span></span></div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px;color:var(--muted)"><span id="lm_total_lbl">Total da nota</span><div class="money-wrap" style="width:150px"><span class="money-pre">R$</span><input class="input money-inp" id="lm_total" inputmode="numeric" value="0,00" style="font-weight:700;font-size:16px;color:var(--navy)" title="Edite o total (imposto, frete ou desconto) e o Flow rateia a diferença entre os itens" oninput="moneyMask(this)" onchange="lmSetTotal()"></div><span style="font-size:11px;color:var(--soft)">edite para ratear imposto ou desconto</span></div>
    </div>
    <div class="field" style="margin:10px 0 0"><label>Observações da nota <span class="hint">opcional</span></label><textarea class="input" id="lm_obs" rows="2" placeholder="Ex.: nota com frete incluso, divergência de quantidade, combinado com o fornecedor…" oninput="lmObs=this.value">${esc(lmObs||'')}</textarea></div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="lmEdit=null;closeModal()">Cancelar</button><button class="btn btn-primary" onclick="lancarModalSalvar()">${editando?'Salvar alterações':'Lançar'}</button></div>`,true,true);
  const mc=document.querySelector('#modalRoot .modal');if(mc){mc.style.maxWidth='1420px';mc.style.width='min(1420px,96vw)';}
  renderLmRows();lmTipoRender();}
function lmPagtoSet(m){if(m==='agora'&&!podeFinPagto())return toast('Você não tem a permissão de definir pagamentos');lmPagtoModo=m;document.querySelectorAll('.gp-seg button').forEach(b=>{if(/Pagamento agora|Deixar para/.test(b.textContent))b.classList.toggle('on',(b.textContent.includes('agora'))===(m==='agora'));});const w=$('#lm_parc_wrap');if(w)w.style.display=m==='depois'?'none':'inline-flex';}
function ehMobile(){return window.innerWidth<=640;}
let _mobW=window.innerWidth<=640;
window.addEventListener('resize',()=>{const m=window.innerWidth<=640;if(m!==_mobW){_mobW=m;
  try{if(typeof current!=='undefined'&&current&&typeof go==='function'&&!document.querySelector('#modalRoot .modal'))go(current);}catch(e){}}});
/* No celular cada linha do lançamento vira um cartão com os campos empilhados e rotulados:
   a grade de 13 colunas não cabe e não dá para operar com o dedo. */
function renderLmRowsMobile(el){const grupos=ordPt(Object.keys(DB.categorias));
  const L=(t,inner)=>`<div style="display:grid;grid-template-columns:96px 1fr;gap:8px;align-items:center"><span style="font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700">${t}</span><div style="min-width:0">${inner}</div></div>`;
  el.innerHTML=lancDraft.map((r,i)=>`
   <div style="border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:10px;display:grid;gap:9px;background:var(--card)">
     <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:13px">Item ${i+1}</b>
       <button class="btn btn-ghost btn-sm" style="color:var(--red);padding:6px 10px;${lancDraft.length>1?'':'visibility:hidden'}" onclick="lmRemoveRow(${i})">${icoX} remover</button></div>
     ${L('Data',`<input type="date" class="input" value="${r.data||''}" onchange="lancDraft[${i}].data=this.value">`)}
     ${L('Categoria',catBtn(r.grupo,r.sub,`lancDraft[${i}].grupo=g;lancDraft[${i}].sub=s;renderLmRows()`))}
     ${L('Descrição',lmDescCel(r,i))}
     ${L('NF nº',`<input class="input" value="${esc(r.nf||'')}" placeholder="número da nota" oninput="lancDraft[${i}].nf=this.value">`)}
     ${L('Produto',lmProdutoCel(r,i))}
     ${lmEmbWrap(r,i,'')}
     ${L('Fornecedor',`<input class="input" autocomplete="off" onfocus="estSugTxt(this,lmFornNomes,false)" onclick="estSugTxt(this,lmFornNomes,false)" onkeydown="estSugTecla(event)" onblur="estSugSaiu(this)" value="${esc(r.fornecedor)}" placeholder="opcional" oninput="lancDraft[${i}].fornecedor=this.value;if(event.isTrusted)estSugTxt(this,lmFornNomes,true)" onchange="lmNotaAutoCond();lmPermutaRefresh()">`)}
     <div style="display:grid;grid-template-columns:1fr 84px;gap:8px">
       ${L('Valor',`<div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="decimal" value="${r.vunStr||''}" placeholder="0,00" title="Valor unitário (aceita até 4 casas, ex.: 106,1604)" oninput="lmVunInput(${i},this)" onblur="lmVunBlur(${i},this)"></div>`)}
       <div><span style="font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700">Qtd</span><input class="input" type="number" step="0.001" min="0" value="${r.qtd||1}" style="text-align:center;margin-top:4px" oninput="lancDraft[${i}].qtd=parseFloat(this.value)||0;lmRecalc(${i})"></div>
     </div>
     ${L('Total',`<div id="lm_tot_${i}" style="font-weight:700;font-size:16px;color:var(--navy)">${fmtBRL(lmTotalLinha(r))}</div>`)}
     ${L('Forma',`<select class="input" onchange="lmFormaSet(${i},this.value)">${formaOptsHTML(ladoDeGrupo(r.grupo),r.forma)}</select>`)}
     ${L('Parcelas',lmParcelasCel(r,i))}
   </div>`).join('');lmAtualizaTotal();}
function renderLmRows(){const el=$('#lm_rows');if(!el)return;
  if(ehMobile())return renderLmRowsMobile(el);const grupos=ordPt(Object.keys(DB.categorias));
  el.innerHTML=lancDraft.map((r,i)=>`
   <div class="lm-gr" style="display:grid;grid-template-columns:${LM_GC};gap:8px;align-items:center;margin-bottom:6px">
     <input type="date" class="input" style="min-width:0" value="${r.data||''}" onchange="lancDraft[${i}].data=this.value">
     ${catBtn(r.grupo,r.sub,`lancDraft[${i}].grupo=g;lancDraft[${i}].sub=s;renderLmRows()`,'min-width:0;grid-column:span 2')}
     ${lmDescCel(r,i)}
     <input class="input" style="min-width:0" value="${esc(r.nf||'')}" placeholder="nº" title="Número da nota fiscal" oninput="lancDraft[${i}].nf=this.value">
     ${lmProdutoCel(r,i)}
     <input class="input" style="min-width:0" autocomplete="off" onfocus="estSugTxt(this,lmFornNomes,false)" onclick="estSugTxt(this,lmFornNomes,false)" onkeydown="estSugTecla(event)" onblur="estSugSaiu(this)" value="${esc(r.fornecedor)}" placeholder="opcional" oninput="lancDraft[${i}].fornecedor=this.value;if(event.isTrusted)estSugTxt(this,lmFornNomes,true)" onchange="lmNotaAutoCond();lmPermutaRefresh()">
     <div class="money-wrap" style="min-width:0"><span class="money-pre">R$</span><input class="input money-inp" inputmode="decimal" value="${r.vunStr||''}" placeholder="0,00" title="Valor unitário (aceita até 4 casas, ex.: 106,1604)" oninput="lmVunInput(${i},this)" onblur="lmVunBlur(${i},this)"></div>
     <input class="input" style="min-width:0;text-align:center" type="number" step="0.001" min="0" value="${r.qtd||1}" title="Quantidade${r.uni?' ('+esc(r.uni)+')':''}" oninput="lancDraft[${i}].qtd=parseFloat(this.value)||0;lmRecalc(${i})">
     <div id="lm_tot_${i}" title="Total = quantidade × valor unitário" style="min-width:0;text-align:right;font-weight:600;font-size:13px;color:var(--ink);padding:9px 2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${fmtBRL(lmTotalLinha(r))}</div>
     <select class="input" style="min-width:0" onchange="lmFormaSet(${i},this.value)">${formaOptsHTML(ladoDeGrupo(r.grupo),r.forma)}</select>
     ${lmParcelasCel(r,i)}
     <button class="btn btn-ghost btn-sm" title="Remover linha" style="color:var(--red);padding:6px 6px;${lancDraft.length>1?'':'visibility:hidden'}" onclick="lmRemoveRow(${i})">${icoX}</button>
     ${lmEmbWrap(r,i,'grid-column:1/-1;')}
   </div>`).join('');lmAtualizaTotal();}
function lmAplicarTodas(campo,valor){
  if(campo==='grupo'){lancDraft.forEach(r=>{r.grupo=valor;const subs=((DB.categorias[valor]||{subs:[]}).subs)||[];r.sub=lmFuzzyFind(subs,r.sub);});const subsHtml=`<option value="">Subcategoria…</option>`+ordPt(((DB.categorias[valor]||{subs:[]}).subs)||[]).map(s=>`<option>${esc(s)}</option>`).join('');['#lm_bulk_sub','#lm_bulkm_sub'].forEach(q=>{const bs=$(q);if(bs)bs.innerHTML=subsHtml;});}
  else{lancDraft.forEach(r=>{r[campo]=valor;if(campo==='forma')lmBolPadrao(r);});}
  renderLmRows();if(campo==='fornecedor')lmNotaAutoCond();}
function lmAtualizaTotal(){try{lmPermutaRefresh();}catch(e){}const el=$('#lm_total');if(!el)return;const t=lancDraft.reduce((s,r)=>s+lmTotalLinha(r),0);if(document.activeElement!==el)el.value=fmtMoneyInput(t);
  const pi=$('#lm_nota_parc');if(pi)pi.innerHTML=lmNotaParcInfo();}
/* Total da nota editado à mão (imposto, frete, desconto): a diferença é rateada proporcionalmente entre os itens */
function lmSetTotal(){const alvo=moneyVal('lm_total');const rows=lancDraft.filter(r=>lmTotalLinha(r)>0);const atual=+rows.reduce((s,r)=>s+lmTotalLinha(r),0).toFixed(2);
  if(!(alvo>0)||!rows.length||Math.abs(alvo-atual)<0.005){lmAtualizaTotal();return;}
  let acc=0;rows.forEach((r,k)=>{const novo=(k===rows.length-1)?+(alvo-acc).toFixed(2):+(lmTotalLinha(r)*alvo/atual).toFixed(2);acc=+(acc+novo).toFixed(2);
    const q=+r.qtd||1;r.vun=novo/q;r.vunStr=fmtUnitInput(r.vun);lmReescalaParcelas(r,novo);});
  renderLmRows();toast((alvo>atual?'Acréscimo':'Desconto')+' de '+fmtBRL(Math.abs(alvo-atual))+' rateado entre '+rows.length+' item(ns)');}
function lmReescalaParcelas(r,novoTotal){const L=r.parcelasLista||[];if(!L.length)return;const soma=L.reduce((s,x)=>s+(+x.valor||0),0);let acc=0;
  L.forEach((p,k)=>{const v=(k===L.length-1)?+(novoTotal-acc).toFixed(2):+(soma>0?(+p.valor||0)*novoTotal/soma:novoTotal/L.length).toFixed(2);acc=+(acc+v).toFixed(2);p.valor=v;});}
function lmRecalc(i){const r=lancDraft[i];if(!r)return;lmBolSync(r);const el=$('#lm_tot_'+i);if(el)el.textContent=fmtBRL(lmTotalLinha(r));lmEmbRefresh(i);lmAtualizaTotal();}
/* ----- Vínculo com o catálogo de Produtos ----- */
function lmDescCel(r,i){
  // linha manual (aluguel, energia...) continua com texto livre
  if(!r.fromIA)return `<input class="input" style="min-width:0" value="${esc(r.desc)}" placeholder="Referência, nº NF..." oninput="lancDraft[${i}].desc=this.value">`;
  const ins=r.insumoId&&DB.insumos[r.insumoId];
  if(ins)return `<div class="input" title="${esc(ins.nome)}" style="min-width:0;display:flex;align-items:center;overflow:hidden"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ins.nome)}</span></div>`;
  const orig=r.descOrig||r.desc;
  return `<div class="input" title="Produto não cadastrado: ${esc(orig)}" style="min-width:0;display:flex;align-items:center;gap:6px;background:var(--bg);color:var(--muted);overflow:hidden"><span style="color:var(--red);font-weight:700;flex:0 0 auto">✕</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(orig)}</span></div>`;}
function lmLoading(on,msg){let el=document.getElementById('lmLoad');
  if(!on){if(el)el.remove();return;}
  if(!el){el=document.createElement('div');el.id='lmLoad';document.body.appendChild(el);}
  el.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(16,32,63,.55);display:flex;align-items:center;justify-content:center;cursor:wait';
  el.innerHTML=`<div style="background:var(--card);border-radius:16px;padding:28px 34px;box-shadow:var(--shadow-lg);display:flex;flex-direction:column;align-items:center;gap:14px;min-width:260px">
    <div class="lm-spin"></div>
    <div style="font-size:14.5px;font-weight:600;color:var(--ink);text-align:center">${esc(msg||'Lendo a nota…')}</div>
    <div style="font-size:12px;color:var(--muted);text-align:center">Isso pode levar alguns segundos. Não feche a janela.</div>
  </div>`;}
/* Acha o insumo pelo nome OU por um apelido já aprendido de notas anteriores.
   #496: fornecedor diferente NÃO é mais produto diferente. O mesmo produto vindo de outro fornecedor ou marca vincula ao que já
   existe (mesmoForn:true, para os chamadores vincularem como sempre; outroForn:true só informa). Entre os candidatos, vence o do
   mesmo fornecedor; depois, o de nome ou apelido igual; depois, o primeiro que contém o nome. Assim a nota de outro fornecedor não
   leva mais a cadastrar um segundo "Cream cheese". */
function lmAcharInsumo(desc,fornecedor){
  const alvo=lmNorm(desc);if(!alvo)return null;
  const fn=lmNorm(fornecedor);const cands=[];
  Object.values(DB.insumos||{}).forEach(ins=>{if(!ins||ins.tipo==='preparado')return;
    const nm=lmNorm(ins.nome);
    const igual=!!(nm&&nm===alvo)||(ins.apelidos||[]).some(a=>lmNorm(a)===alvo);
    const hit=igual||!!(nm&&(nm.includes(alvo)||alvo.includes(nm)));
    if(hit)cands.push({ins,igual});});
  if(!cands.length)return null;
  if(!fn)return {id:cands[0].ins.id,mesmoForn:true};              // nota sem fornecedor: não aplica a regra
  const mesmo=cands.find(c=>lmNorm(c.ins.fornecedor)===fn);
  if(mesmo)return {id:mesmo.ins.id,mesmoForn:true};
  const c=cands.find(x=>x.igual)||cands[0];
  return {id:c.ins.id,mesmoForn:true,outroForn:true};             // existe, de outro fornecedor: vincula ao mesmo produto
}
/* #496: produto com o mesmo nome (pela lmNorm) e a mesma categoria, para avisar antes de cadastrar um duplicado. Avisa, não bloqueia. */
function insDuplicadoDe(nome,cat,exceto){const n=lmNorm(nome);if(!n)return null;const c=lmNorm(cat);
  return Object.values(DB.insumos||{}).find(i=>i&&i.id!==exceto&&i.tipo!=='preparado'&&lmNorm(i.nome)===n&&lmNorm(i.cat)===c)||null;}
function insDuplicadoPergunta(dup,usar,criar){
  uxConfirma({titulo:'Já existe "'+esc(dup.nome)+'" (mesma categoria)',texto:'Usar o existente? Com um produto só para a mesma coisa, a ficha técnica, a baixa e a contagem ficam no mesmo lugar.'+(dup.fornecedor?' Fornecedor do existente: '+esc(dup.fornecedor)+'.':''),sim:'Usar o existente',nao:'Criar mesmo assim',aviso:true},usar,criar);}
/* Guia, conta, folha e receita não são mercadoria: nunca viram produto nem entram no estoque.
   (a guia do FGTS lida como nota virou 7 "produtos" no estoque; contas de luz, água e imposto também, em vários clientes) */
const GRUPOS_SEM_ESTOQUE=['mao-de-obra','encargos sociais','beneficios','impostos','terceiros','publicidade','despesas financeiras'];
function grupoSemEstoque(g){if(!g)return false;if(grupoTipo(g)==='receita')return true;
  const n=String(g).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();return GRUPOS_SEM_ESTOQUE.includes(n);}
function lmProdutoCel(r,i){if(grupoSemEstoque(r.grupo))return `<span class="lm-sem-estoque" title="${esc(r.grupo)} não é mercadoria: não vira produto nem entra no estoque" style="display:block;font-size:11.5px;color:var(--soft);padding:7px 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">não é estoque</span>`;
  const ins=r.insumoId&&DB.insumos[r.insumoId];
  if(ins){const qi=lmQtdNaUnidade(r,ins);const emb=insEmbDe(r,ins);const ru=r.uni||'';
    if(qi==null&&+r.qtd>0)return `<button title="A nota veio em '${esc(ru||'?')}' e o produto é em ${uSym(ins.uni)}. Clique para dizer quanto cada embalagem contém (padrão de compra)." style="display:flex;align-items:center;gap:5px;min-width:0;font-size:12px;color:var(--amber);border:1px solid var(--amber);background:var(--amber-bg);border-radius:9px;padding:7px 8px;width:100%;text-align:left" onclick="lmPadraoCompraModal(${i})"><span style="flex:0 0 auto">⚠</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ins.nome)} · ${esc(ru)} ≠ ${uSym(ins.uni)}</span></button>`;
    const conv=(qi!=null&&(emb||(ru&&ru!==ins.uni)))?` = ${fmtN(qi,qi%1?2:0)} ${uSym(ins.uni)}`:'';
    const entra=estMultiArm()?estArmEntradaDe(ins):'';
    return `<div title="Vinculado ao produto: ${esc(ins.nome)}${emb?' · comprado em '+esc(emb.nome)+' com '+emb.qtd+' '+uSym(ins.uni)+(emb.soNota?' (só nesta nota)':''):''}${conv}${entra?' · entra em '+esc(estArmNome(entra)):''}" style="display:flex;align-items:center;gap:5px;min-width:0;font-size:12px;color:var(--green);background:var(--green-bg);border-radius:9px;padding:7px 8px"><span style="flex:0 0 auto">✓</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ins.nome)}${conv?(emb?`<span onclick="lmPadraoCompraModal(${i})" title="Trocar a embalagem desta linha (ex.: o mesmo produto veio em outro tamanho)" style="color:var(--muted);cursor:pointer;text-decoration:underline dotted">${conv}</span>`:`<span style="color:var(--muted)">${conv}</span>`):''}${entra&&entra!==EST_ARM_PRINCIPAL?`<span style="color:var(--navy);font-weight:600"> → ${esc(estArmNome(entra))}</span>`:''}</span><button title="Desvincular" onclick="lmDesvincular(${i})" style="flex:0 0 auto;margin-left:auto;color:var(--soft);font-size:14px;line-height:1">×</button></div>`;}
  if(!r.fromIA||r.grupo!=='CMV')return `<button class="btn btn-ghost btn-sm" title="Vincular a um produto do catálogo (opcional)" style="min-width:0;color:var(--soft);padding:7px 8px;font-size:11.5px;white-space:nowrap" onclick="lmVincularModal(${i})">＋ produto</button>`;
  const sug=r.insSugerido&&DB.insumos[r.insSugerido];
  if(sug)return `<button class="btn btn-ghost btn-sm" title="Existe '${esc(sug.nome)}', mas de outro fornecedor. Clique para vincular ou cadastrar novo." style="min-width:0;color:var(--amber);border-color:var(--amber);background:var(--amber-bg);padding:7px 8px;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" onclick="lmVincularModal(${i})">⚠ outro fornec.</button>`;
  return `<button class="btn btn-ghost btn-sm" title="Produto não encontrado — clique para vincular a um existente ou cadastrar" style="min-width:0;color:var(--amber);border-color:var(--amber);background:var(--amber-bg);padding:7px 8px;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" onclick="lmVincularModal(${i})">＋ não cadastrado</button>`;}
function lmPadraoCompraModal(i){const r=lancDraft[i];const ins=r&&DB.insumos[r.insumoId];if(!ins)return;
  // mesmo produto em mais de uma linha (ex.: macarrão de 500 g e de 1.500 g na mesma nota): cada linha tem a sua embalagem
  const outras=lancDraft.filter((x,k)=>k!==i&&x.insumoId===ins.id);const txt=x=>String((x&&(x.descOrig||x.desc))||'').trim().toLowerCase();
  const mesmaDesc=outras.length>0&&outras.every(x=>txt(x)===txt(r));
  const _sug=(()=>{try{return embNomeQtd(r.descOrig||r.desc||'',ins.uni);}catch(e){return null;}})();   // "MACARRAO 1500G" → 1500 g · "24X100G" → 24 × 100 g (issue #15)
  const doNome=_sug?+(_sug.q/(TO_BASE[ins.uni]||1)).toFixed(3):0;
  const contaSug=(_sug&&_sug.n>1)?` (${_sug.n} × ${_sug.v.toLocaleString('pt-BR',{maximumFractionDigits:3})} ${_sug.u} = ${doNome.toLocaleString('pt-BR',{maximumFractionDigits:3})} ${uSym(ins.uni)})`:'';
  const eL=(r.embLanc&&!embEhAvulsa(r.embLanc))?r.embLanc:null;   // unidade avulsa (#152) não é sugestão de embalagem
  const sugQtd=(eL&&eL.qtd)||doNome||ins.embQtd||'';
  modal(`<div class="modal-head"><h3>Padrão de compra · ${esc(ins.nome)}</h3><button class="x" onclick="lmVoltarLanc()">${icoX}</button></div>
  <div class="modal-body">
    ${embDatalist()}
    <div style="font-size:13px;color:var(--muted);margin-bottom:12px">A nota traz <b>${fmtN(+r.qtd||0,(+r.qtd)%1?3:0)} ${esc(r.uni||'un')}</b>, mas o produto é medido em <b>${uSym(ins.uni)}</b> (a unidade da ficha técnica). Diga quanto cada embalagem contém e o Flow converte, sem mudar a unidade do produto.</div>
    <div class="grid-2">
      <div class="field"><label>Você compra em</label><input class="input" id="pc_emb_nome" list="emb_dl" value="${esc((eL&&eL.nome)||ins.embNome||'')}" placeholder="pé, pacote, caixa…"></div>
      <div class="field"><label>Cada uma tem <span class="hint">${uSym(ins.uni)}</span></label><input class="input" id="pc_emb_qtd" type="number" step="0.001" min="0" value="${sugQtd}" placeholder="Ex.: 400"></div>
    </div>
    ${(doNome&&!eL)?`<div class="gp-mini" style="margin:-4px 0 10px">Sugestão tirada da descrição desta linha: <b>${esc(r.descOrig||r.desc||'')}</b>${esc(contaSug)}. Confira.</div>`:''}
    ${outras.length?`<label style="display:flex;gap:9px;align-items:flex-start;cursor:pointer;font-size:12.5px;margin:0 0 12px"><input type="checkbox" id="pc_todas" ${mesmaDesc?'checked':''} style="margin-top:2px;width:15px;height:15px;accent-color:var(--navy);flex:0 0 auto"><span>Usar a mesma embalagem ${outras.length>1?'nas outras <b>'+outras.length+'</b> linhas':'na <b>outra linha</b>'} deste produto nesta nota.${mesmaDesc?'':' <span style="color:var(--muted)">Deixe desmarcado se elas vieram em tamanhos diferentes.</span>'}</span></label>`:''}
    <div class="field" style="margin-top:4px"><label>Vale para</label>
      <div style="display:grid;gap:8px">
        <label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer;border:1px solid var(--line);border-radius:10px;padding:9px 11px"><input type="radio" name="pc_modo" value="lanc" ${(r.embLanc||!ins.embNome)?'checked':''} style="margin-top:3px;accent-color:var(--navy)"><div><div style="font-weight:600;font-size:13.5px">Só esta nota</div><div class="gp-mini">Converte este lançamento e grava a embalagem nele. O cadastro do produto fica como está${ins.embNome?' ('+esc(ins.embNome)+' com '+ins.embQtd+' '+uSym(ins.uni)+')':''}.</div></div></label>
        <label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer;border:1px solid var(--line);border-radius:10px;padding:9px 11px"><input type="radio" name="pc_modo" value="prod" ${(r.embLanc||!ins.embNome)?'':'checked'} style="margin-top:3px;accent-color:var(--navy)"><div><div style="font-weight:600;font-size:13.5px">Salvar no produto</div><div class="gp-mini">Vira o padrão de compra de ${esc(ins.nome)}: as próximas notas nessa embalagem convertem sozinhas.</div></div></label>
      </div></div>
    <div style="font-size:11.5px;color:var(--soft)">Se o produto deveria ser em outra unidade, edite-o em <b>Produtos</b>. O lançamento nunca troca a unidade sozinho.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="lmVoltarLanc()">Cancelar</button><button class="btn btn-primary" onclick="lmPadraoCompraSalvar(${i},(document.querySelector('input[name=pc_modo]:checked')||{}).value,!!(document.getElementById('pc_todas')||{}).checked)">Aplicar</button></div>`);}
function lmPadraoCompraSalvar(i,modo,todas){const r=lancDraft[i];const ins=r&&DB.insumos[r.insumoId];if(!ins)return lmVoltarLanc();
  const alvo=x=>x===r||(todas&&x.insumoId===ins.id);   // antes valia para TODAS as linhas do produto e uma sobrescrevia a outra
  const nome=($('#pc_emb_nome').value||'').trim(),per=parseFloat($('#pc_emb_qtd').value)||0;if(!nome||!(per>0))return toast('Informe a embalagem e quanto ela contém');
  if(modo==='prod'){ins.embNome=nome;ins.embQtd=per;lancDraft.forEach(x=>{if(alvo(x)){lmGuardaUni(x);x.embLanc=null;x.embOk=true;if(!x.uni||x.uni==='un')x.uni=nome;}});save();lancarModal(true);toast('Padrão de compra salvo no produto: '+nome+' com '+per+' '+uSym(ins.uni));return;}
  lancDraft.forEach(x=>{if(alvo(x)){lmGuardaUni(x);x.embLanc={nome,qtd:per};x.embOk=true;if(!x.uni||x.uni==='un')x.uni=nome;}});
  lancarModal(true);toast('Só nesta nota: '+nome+' com '+per+' '+uSym(ins.uni)+'. O produto não mudou.');}
/* guarda a unidade que veio na nota antes de ela virar o nome da embalagem, para o desvincular conseguir desfazer */
function lmGuardaUni(x){if(x&&x.uniOrig===undefined)x.uniOrig=x.uni||'';}
function lmDesvincular(i){const r=lancDraft[i];if(!r)return;r.insumoId='';if(r.descOrig)r.desc=r.descOrig;
  r.embLanc=null;delete r.embOk;if(r.uniOrig!==undefined){r.uni=r.uniOrig;delete r.uniOrig;}   // sem isso a embalagem errada voltava junto no novo vínculo (issue #5)
  renderLmRows();}
function lmVoltarLanc(){lancarModal(true);}
function lmVincularModal(i){const r=lancDraft[i];if(!r)return;
  nfeEnsureCats();lancDraft.forEach(x=>{delete x._lpAtivo;});r._lpAtivo=true;
  setTimeout(()=>{const b=document.getElementById('lv_busca');if(b&&!ehMobile())b.focus();},60);
  const orig=r.descOrig||r.desc||'';
  const lista=Object.values(DB.insumos||{}).filter(x=>x.tipo!=='preparado').sort((a,b)=>ordPt([a.nome,b.nome])[0]===a.nome?-1:1);
  const sel=r.insSugerido||'';
  const gruSel=r.grupo||'CMV', subSel=r.sub||'';
  const linhaTxt=r.fromIA?('Na nota veio: <b>'+esc(orig)+'</b>'):(orig?('Descrição: <b>'+esc(orig)+'</b>'):'Lançamento manual');
  const apelidoTxt=(r.fromIA&&orig)?('O apelido <b>'+esc(orig)+'</b> fica memorizado — nas próximas notas ele já vem vinculado sozinho. '):'';
  modal(`<div class="modal-head"><h3>${r.fromIA?'Produto da nota':'Vincular a um produto'}</h3><button class="x" onclick="lmVoltarLanc()">${icoX}</button></div>
  <div class="modal-body">
    <div style="background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:16px;font-size:12.5px">
      ${linhaTxt} · ${fmtBRL(lmTotalLinha(r))}${r.fornecedor?' · '+esc(r.fornecedor):''}
    </div>
    <div style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:14px">
      <div style="font-size:13px;font-weight:700;margin-bottom:4px">Vincular a um produto já cadastrado</div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:10px">${apelidoTxt}O <b>valor pago e o fornecedor do produto serão atualizados</b> com os dados deste lançamento.</div>
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><input class="input" id="lv_busca" placeholder="🔎 Digite o nome ou as iniciais do produto…" autocomplete="off" oninput="lvFiltrar()" style="flex:1;min-width:0"><span id="lv_cnt" style="font-size:11px;color:var(--soft);white-space:nowrap">${lista.length} produtos</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <select class="input" id="lv_ins" style="flex:1 1 220px;min-width:0">${lista.map(x=>`<option value="${x.id}" ${x.id===sel?'selected':''}>${esc(x.nome)}${x.fornecedor?' · '+esc(x.fornecedor):''}</option>`).join('')}</select>
        <button class="btn btn-primary" style="flex:0 0 auto" onclick="lmVincularExistente(${i})">Vincular</button>
      </div>
    </div>
    ${podeCriarProd()?`<div style="text-align:center;font-size:11px;color:var(--soft);letter-spacing:1px;margin-bottom:14px">— OU —</div>
    <div style="border:1px solid var(--line);border-radius:12px;padding:14px">
      <div style="font-size:13px;font-weight:700;margin-bottom:10px">Cadastrar como produto novo</div>
      <div class="field"><label>Nome</label><input class="input" id="lp_nome" value="${esc(r.fromIA?(r.desc||''):'')}" placeholder="Ex.: Detergente"></div>
      <div class="grid-2">
        <div class="field"><label>Categoria</label><select class="input" id="lp_grupo" onchange="lpSubRefresh()">${insGrupoOptions(gruSel)}</select></div>
        <div class="field"><label>Subcategoria</label><select class="input" id="lp_sub" onchange="lpSubMaybeNew()">${insSubOptions(gruSel,subSel)}</select></div>
      </div>
      ${embDatalist()}
      <div class="grid-2">
        <div class="field"><label>Unidade de uso <span class="hint">a da ficha técnica</span></label><select class="input" id="lp_uni" onchange="updLpEmb()">${UNIDADES.map(u=>`<option value="${u}" ${u===(r.uni||'un')?'selected':''}>${ULABEL[u]}</option>`).join('')}</select></div>
        <div class="field"><label>Como você compra</label><select class="input" id="lp_emb_on" onchange="updLpEmb()"><option value="">Na mesma unidade</option><option value="1">Em embalagem (pé, pacote, caixa…)</option></select></div>
      </div>
      <div class="grid-2" id="lp_emb_box" style="display:none">
        <div class="field"><label>Embalagem</label><input class="input" id="lp_emb_nome" list="emb_dl" placeholder="pé, pacote, caixa…" oninput="updLpEmb()"></div>
        <div class="field"><label>Cada uma tem <span class="hint" id="lp_emb_u">${uSym(r.uni||'un')}</span></label><input class="input" id="lp_emb_qtd" type="number" step="0.001" min="0" placeholder="Ex.: 400" oninput="updLpEmb()"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label>Quantidade comprada <span class="hint" id="lp_qtd_hint">${r.qtd?'veio da nota: '+r.qtd:''}</span></label><input class="input" id="lp_qtd" type="number" step="0.001" value="${r.qtd||1}"></div>
        <div class="field"><label>&nbsp;</label><div id="lp_emb_calc" style="font-size:12px;color:var(--muted);padding-top:9px"></div></div>
      </div>
      <div class="grid-2">
        <div class="field"><label>Valor pago <span class="hint">total</span></label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="lp_preco" inputmode="numeric" value="${fmtMoneyInput(lmTotalLinha(r))}" oninput="moneyMask(this)"></div></div>
        <div class="field"><label>Fornecedor <span class="hint">opcional</span></label><select class="input" id="lp_forn">${fornOptions(r.fornecedor||'')}</select></div>
      </div>
    </div>`:`<div class="gp-mini" data-prod-travado>Seu acesso não permite cadastrar produto novo. Se o produto não está na lista, peça ao administrador para criar.</div>`}
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="lmVoltarLanc()">Cancelar</button>${podeCriarProd()?`<button class="btn btn-gold" onclick="lmSalvarNovoProduto(${i})">Cadastrar novo</button>`:''}</div>`,true,true);}
/* Vincula a linha clicada e, se ela veio de uma nota, também as outras linhas da mesma nota com a mesma descrição */
function lmAplicarVinculo(i,insId){const r=lancDraft[i],ins=DB.insumos[insId];if(!r||!ins)return 0;
  const alvo=lmNorm(r.descOrig||r.desc);
  // a linha clicada SEMPRE vincula — mesmo sem descrição (é o caso do lançamento manual)
  r.insumoId=insId;if(r.fromIA)r.desc=ins.nome;const _e=insEmb(ins);lmGuardaUni(r);if(!r.uni||(_e&&r.uni==='un'))r.uni=_e?_e.nome:ins.uni;let n=1;
  // só linhas da mesma nota se propagam: no manual cada linha é independente
  if(alvo&&r.fromIA)lancDraft.forEach((x,j)=>{if(j===i||x.insumoId||!x.fromIA)return;
    const xd=lmNorm(x.descOrig||x.desc);
    if(xd&&xd===alvo){x.insumoId=insId;x.desc=ins.nome;lmGuardaUni(x);if(!x.uni||(_e&&x.uni==='un'))x.uni=_e?_e.nome:ins.uni;n++;}});
  // memoriza o apelido para as próximas notas
  const orig=(r.descOrig||'').trim();
  if(orig&&lmNorm(orig)!==lmNorm(ins.nome)){ins.apelidos=ins.apelidos||[];
    if(!ins.apelidos.some(a=>lmNorm(a)===lmNorm(orig)))ins.apelidos.push(orig);}
  return n;}
/* filtra a lista de produtos pelo que foi digitado: trechos do nome, do fornecedor ou as iniciais (ex.: "pf" → Peito de Frango) */
function lvFiltrar(){const bruto=(($('#lv_busca')||{}).value||'').trim();const q=lmNorm(bruto);const sel=$('#lv_ins');if(!sel)return;
  const lista=Object.values(DB.insumos||{}).filter(x=>x.tipo!=='preparado');
  const toks=q.split(' ').filter(Boolean);
  const m=lista.filter(x=>{if(!toks.length)return true;const n=lmNorm(x.nome+' '+(x.fornecedor||''));const ini=lmNorm(x.nome).split(' ').filter(w=>w.length>2||w===lmNorm(x.nome)).map(w=>w[0]).join('');
    return toks.every(t=>n.includes(t)||n.split(' ').some(w=>w.startsWith(t)))||(toks.length===1&&ini.startsWith(q));})
    .sort((a,b)=>{const an=lmNorm(a.nome),bn=lmNorm(b.nome);const ap=toks.length&&an.startsWith(toks[0])?0:1,bp=toks.length&&bn.startsWith(toks[0])?0:1;return ap-bp||an.localeCompare(bn);});
  sel.innerHTML=m.length?m.map(x=>`<option value="${x.id}">${esc(x.nome)}${x.fornecedor?' · '+esc(x.fornecedor):''}</option>`).join(''):`<option value="">Nenhum produto com "${esc(bruto)}"</option>`;
  const cnt=$('#lv_cnt');if(cnt)cnt.textContent=(toks.length?m.length+' de ':'')+lista.length+' produtos';}
function lmVincularExistente(i){const r=lancDraft[i];if(!r)return lmVoltarLanc();
  const insId=$('#lv_ins')&&$('#lv_ins').value;const ins=insId&&DB.insumos[insId];
  if(!ins)return toast('Selecione um produto');
  if(grupoSemEstoque(r.grupo))return toast(r.grupo+' não é mercadoria: não vira produto. Lance só com a categoria.',6000);
  const n=lmAplicarVinculo(i,insId);
  save();lancarModal(true);
  toast(n>1?('Vinculado a '+ins.nome+' · '+n+' linhas'):('Vinculado a '+ins.nome));}
function lpSubRefresh(){const g=$('#lp_grupo')?$('#lp_grupo').value:'';const s=$('#lp_sub');if(s)s.innerHTML=insSubOptions(g,'');}
function lpSubMaybeNew(){const s=$('#lp_sub');if(!s||s.value!=='__new__')return;const g=$('#lp_grupo').value;const nome=(prompt('Nova subcategoria em "'+g+'":')||'').trim();if(!nome){s.value='';return;}DB.categorias[g]=DB.categorias[g]||{tipo:'despesa',subs:[]};if(!DB.categorias[g].subs.includes(nome))DB.categorias[g].subs.push(nome);save();s.innerHTML=insSubOptions(g,nome);}
function updLpEmb(){const on=$('#lp_emb_on')&&$('#lp_emb_on').value==='1';const box=$('#lp_emb_box');if(box)box.style.display=on?'grid':'none';
  const u=$('#lp_emb_u');if(u)u.textContent=uSym($('#lp_uni').value);
  const r=lancDraft.find(x=>x&&x._lpAtivo)||null;const nNota=r?(+r.qtd||0):0;const per=on?parseFloat($('#lp_emb_qtd').value)||0:0;const c=$('#lp_emb_calc');
  if(on&&per>0&&nNota>0){$('#lp_qtd').value=+(nNota*per).toFixed(3);if(c)c.textContent=`${nNota} ${($('#lp_emb_nome').value||'embalagem').trim()}(s) × ${per} = ${+(nNota*per).toFixed(3)} ${uSym($('#lp_uni').value)}`;}
  else if(c)c.textContent='';}
function lmSalvarNovoProduto(i,dupOk){const r=lancDraft[i];if(!r)return lmVoltarLanc();if(!podeCriarProd())return prodTravadoAviso();
  const nome=($('#lp_nome').value||'').trim();if(!nome)return toast('Informe o nome do produto');
  const embOn=$('#lp_emb_on')&&$('#lp_emb_on').value==='1';const embNome=embOn?($('#lp_emb_nome').value||'').trim():'';const embQtd=embOn?parseFloat($('#lp_emb_qtd').value)||0:0;
  if(embOn&&(!embNome||!(embQtd>0)))return toast('Informe a embalagem e quanto ela contém');
  const grupo=$('#lp_grupo')?$('#lp_grupo').value.trim():'';
  if(grupoSemEstoque(grupo)||grupoSemEstoque(r.grupo))return toast((grupoSemEstoque(grupo)?grupo:r.grupo)+' não é mercadoria: não vira produto. Lance só com a categoria.',6000);
  let sub=$('#lp_sub')?$('#lp_sub').value.trim():''; if(sub==='__new__')sub='';
  const cat=sub||grupo||'Mercearia',uni=$('#lp_uni').value||'un';
  const qtd=parseFloat($('#lp_qtd').value)||1,preco=moneyVal('lp_preco'),forn=($('#lp_forn').value||'').trim();
  const dup=dupOk?null:insDuplicadoDe(nome,cat);   // #496: já existe com o mesmo nome e categoria? pergunta antes
  if(dup)return insDuplicadoPergunta(dup,()=>{const n=lmAplicarVinculo(i,dup.id);save();lancarModal(true);toast(n>1?('Vinculado a '+dup.nome+' · '+n+' linhas'):('Vinculado a '+dup.nome));},()=>lmSalvarNovoProduto(i,true));
  ensureFornecedor(forn);
  const nid=uid();const orig=(r.descOrig||'').trim();
  DB.insumos[nid]={id:nid,nome,cat,grupo,sub,tipo:'pronto',uni,qtd,preco,fornecedor:forn,embNome,embQtd,apelidos:(orig&&lmNorm(orig)!==lmNorm(nome))?[orig]:[]};
  // a linha clicada sempre vincula; as outras linhas da MESMA nota com descrição idêntica
  // vinculam junto (mantém "AGUA ... C/" e "AGUA ... S/" separadas)
  const alvo=lmNorm(orig||r.desc);
  r.insumoId=nid;if(r.fromIA)r.desc=nome;lmGuardaUni(r);if(!r.qtd)r.qtd=embQtd>0?+(qtd/embQtd).toFixed(3):qtd;if(!r.uni||(embQtd>0&&r.uni==='un'))r.uni=embQtd>0?embNome:uni;if(forn&&!r.fornecedor)r.fornecedor=forn;let n=1;
  if(alvo&&r.fromIA)lancDraft.forEach((x,j)=>{if(j===i||x.insumoId||!x.fromIA)return;const xd=lmNorm(x.descOrig||x.desc);
    if(xd&&xd===alvo){x.insumoId=nid;x.desc=nome;lmGuardaUni(x);if(!x.qtd)x.qtd=qtd;if(!x.uni||(embQtd>0&&x.uni==='un'))x.uni=embQtd>0?embNome:uni;if(forn&&!x.fornecedor)x.fornecedor=forn;n++;}});
  save();lancarModal(true);
  toast(n>1?('Produto cadastrado · '+n+' linhas vinculadas'):'Produto cadastrado e vinculado');}
/* ---- Parcelamento com vencimentos livres (30/60/90, 15/30/45, ou datas soltas) ----
   O DRE continua vendo o total na data do fato; só o Fluxo é dividido.        */
/* Boleto numa despesa de nota nova (#312): a linha já abre com 1 parcela, vencimento VAZIO e obrigatório (nunca sugerido: data
   inventada vira vencimento errado, igual ao #279/#295). Só vale para nota nova, despesa, sem parcelas já definidas.
   `_bolAuto` marca a parcela criada aqui: ela acompanha o valor da linha e some se a forma trocar antes de qualquer edição. */
function lmEhBoleto(f){return /boleto/i.test((''+(f==null?'':f)));}
function lmBolPadrao(r){if(!r)return;
  if(lmEhBoleto(r.forma)){
    if(lmEdit||lmGratis()||grupoTipo(r.grupo)==='receita'||(r.parcelasLista&&r.parcelasLista.length))return;
    if(sepAtivo()&&(lmPagtoModo==='depois'||!podeFinPagto()))return;
    r.parcelasLista=[{data:'',valor:lmTotalLinha(r)}];r.parcelas=1;r._bolAuto=true;}
  else if(r._bolAuto){r.parcelasLista=[];r.parcelas=1;delete r._bolAuto;}}
/* Boleto com "à vista" (#337): na mesma situação do lmBolPadrao (nota nova, despesa, fora da bonificação/troca e da fila do
   financeiro), boleto precisa de pelo menos 1 parcela com vencimento. `i<0` é a nota inteira: o grupo vem da 1ª linha. */
function lmBolExige(r,i){if(!r||!lmEhBoleto(r.forma)||lmEdit||lmParcPagto||lmGratis())return false;
  const g=(i!=null&&i<0)?((lancDraft[0]||{}).grupo):r.grupo;if(grupoTipo(g)==='receita')return false;
  return !(sepAtivo()&&(lmPagtoModo==='depois'||!podeFinPagto()));}
const LM_BOL_VISTA='Boleto precisa de vencimento: informe a data da parcela. Se foi pago no dia, troque a forma (PIX, Dinheiro…).';
function lmBolSync(r){if(r&&r._bolAuto&&r.parcelasLista&&r.parcelasLista.length===1)r.parcelasLista[0].valor=lmTotalLinha(r);}
function lmFormaSet(i,v){const r=lancDraft[i];if(!r)return;r.forma=v;const antes=!!(r.parcelasLista&&r.parcelasLista.length);lmBolPadrao(r);
  if(antes!==!!(r.parcelasLista&&r.parcelasLista.length))renderLmRows();lmPermutaRefresh();}
function lmParcelasCel(r,i){const n=(r.parcelasLista&&r.parcelasLista.length)||0;
  const txt=n>1?(n+'x'):(n===1?'1x':'à vista');
  const prim=n?fmtDataBR(r.parcelasLista[0].data):'';
  const sd=n?r.parcelasLista.filter(x=>!x.data).length:0;   // parcela sem vencimento (#279): o chip avisa em vermelho
  return `<button class="btn btn-ghost btn-sm${sd?' lm-parc-semdata':''}" title="${sd?sd+' parcela(s) sem data de vencimento. Clique para informar. ':''}${n?('Vencimentos: '+r.parcelasLista.map(x=>(x.data?fmtDataBR(x.data):'sem data')+' '+fmtBRL(x.valor)+(liqExtras(x)?' (cobrança '+fmtBRL(liqCobr(x))+')':'')).join(' · ')):'Clique para parcelar e definir os vencimentos'}" onclick="lmParcelasModal(${i})" style="min-width:0;padding:6px 6px;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${sd?'color:var(--red);border-color:var(--red);font-weight:700':n>1?'color:var(--navy);border-color:var(--navy)':'color:var(--soft)'}">${txt}${sd?`<br><span style="font-size:9.5px;color:var(--red)">⚠ ${sd} sem data</span>`:n>1?'<br><span style="font-size:9.5px;color:var(--soft)">1ª '+prim+'</span>':''}</button>`;}
/* Parcelamento da NOTA inteira: linha virtual (i=-1) com o total; ao concluir, cada item recebe a sua fatia de cada parcela
   (mesmas datas), e o Contas a Pagar agrupa por NF + fornecedor + vencimento, mostrando a nota inteira. */
let lmNotaRow=null;
function lmRow(i){return i<0?lmNotaRow:lancDraft[i];}
function lmGerarLista(total,base,n,intervalo){const mensal=(intervalo==='M');const out=[];const cada=+(total/n).toFixed(2);let acc=0;
  for(let k=0;k<n;k++){const v=(k===n-1)?+(total-acc).toFixed(2):cada;acc=+(acc+v).toFixed(2);out.push({data:mensal?mesesSoma(base,k+1):diasSoma(base,(+intervalo)*(k+1)),valor:v});}return out;}
function lmNotaRows(){return lancDraft.filter(r=>lmTotalLinha(r)>0);}
function lmNotaParcelasAtuais(){const rows=lmNotaRows();if(!rows.length)return null;const L0=rows[0].parcelasLista||[];if(!L0.length)return null;
  const key=L=>L.map(p=>p.data).join(',');if(!rows.every(r=>key(r.parcelasLista||[])===key(L0)))return null;
  return L0.map((p,k)=>{const ps=rows.map(r=>r.parcelasLista[k]);const pg=ps.every(q=>q&&q.pago);
    return Object.assign({data:p.data,valor:+rows.reduce((s,r)=>s+(+r.parcelasLista[k].valor||0),0).toFixed(2)},pg?liqPagoDe({pago:true,pagoEm:ps.map(q=>q.pagoEm||'').sort().slice(-1)[0],conc:(ps.find(q=>q.conc)||{}).conc}):{},liqExtrasDe(p));});}
function lmNotaParcelar(){const rows=lmNotaRows();if(!rows.length)return toast('Informe os valores dos itens antes de parcelar a nota');
  const total=+rows.reduce((s,r)=>s+lmTotalLinha(r),0).toFixed(2);const ref=rows[0];
  let atual=lmNotaParcelasAtuais();
  if(!atual&&!lancDraft.some(r=>(r.parcelasLista||[]).length)){const c=fornCond(ref.fornecedor);if(c)atual=lmGerarLista(total,ref.data||hojeISO(),c.n,c.iv);}
  lmNotaRow={data:ref.data,desc:'Nota inteira · '+rows.length+' item(ns)',nf:ref.nf,fornecedor:ref.fornecedor,qtd:1,vun:total,parcelasLista:atual?atual.map(p=>Object.assign({data:p.data,valor:p.valor},p.pago?liqPagoDe(p):{},liqExtrasDe(p))):[],forma:rows.every(r=>r.forma===rows[0].forma)?(rows[0].forma||''):'',obsPagto:rows[0].obsPagto||''};
  lmParcRender(-1);}
function lmNotaAplicarParcelas(lista){const rows=lmNotaRows();const total=+rows.reduce((s,r)=>s+lmTotalLinha(r),0).toFixed(2);
  if(!lista.length){rows.forEach(r=>{r.parcelasLista=[];r.parcelas=1;});return;}
  const accP=lista.map(()=>0); // quanto de cada parcela já foi distribuído; o último item absorve os centavos
  rows.forEach((r,ri)=>{const tot=lmTotalLinha(r);const ult=ri===rows.length-1;let accR=0;
    r.parcelasLista=lista.map((p,k)=>{let v;if(ult)v=+((+p.valor||0)-accP[k]).toFixed(2);else if(k===lista.length-1)v=+(tot-accR).toFixed(2);else v=+((+p.valor||0)*tot/total).toFixed(2);
      accR=+(accR+v).toFixed(2);accP[k]=+(accP[k]+v).toFixed(2);return Object.assign({data:p.data,valor:v},p.pago?liqPagoDe(p):{},ri===0?liqExtrasDe(p):{});});   // juros/multa/desconto ficam no 1º item: a nota agrupa no Contas a Pagar
    r.parcelas=lista.length;if(lmNotaRow){if(lmNotaRow.forma)r.forma=lmNotaRow.forma;if(lmNotaRow.obsPagto!=null)r.obsPagto=lmNotaRow.obsPagto;}});}
function lmCondLabel(c){return c.n+'x '+(c.iv==='M'?'mensal':(c.n===1?'em ':'a cada ')+c.iv+' dias');}
/* condição de pagamento padrão do fornecedor: aplicada sozinha quando a nota ainda não tem parcelas */
function lmNotaAutoCond(silencioso){if(lancDraft.some(r=>(r.parcelasLista||[]).length))return false;const rows=lmNotaRows();if(!rows.length)return false;
  const c=fornCond(rows[0].fornecedor);if(!c)return false;
  const total=+rows.reduce((s,r)=>s+lmTotalLinha(r),0).toFixed(2);
  lmNotaAplicarParcelas(lmGerarLista(total,rows[0].data||hojeISO(),c.n,c.iv));
  if(!silencioso){renderLmRows();toast('Condição do fornecedor aplicada: '+lmCondLabel(c));}
  return true;}
function lmNotaParcInfo(){const rows=lmNotaRows();const at=lmNotaParcelasAtuais();
  if(at)return `<b style="color:var(--navy)">${at.length}x</b> · 1ª ${fmtDataBR(at[0].data)} · ${fmtBRL(at[0].valor)}`;
  if(lancDraft.some(r=>(r.parcelasLista||[]).length))return 'parcelas definidas item a item';
  const c=rows.length?fornCond(rows[0].fornecedor):null;if(c)return `${lmCondLabel(c)} <span style="color:var(--soft)">(padrão de ${esc(c.nome)})</span>`;
  return rows.length?'à vista':'';}
function lmParcelasModal(i){const r=lmRow(i);if(!r)return;
  const total=lmTotalLinha(r);
  if(!(total>0))return toast('Informe o valor da linha antes de parcelar');
  if(!r.parcelasLista||!r.parcelasLista.length)r.parcelasLista=[];
  lmParcGuardar(i);lmParcRender(i);}
function lmParcGerar(i,n,intervalo){const r=lmRow(i);if(!r)return; // 'M' = mesmo dia do mês seguinte; número = dias corridos
  delete r._bolAuto;r.parcelasLista=lmGerarLista(lmTotalLinha(r),r.data||hojeISO(),n,intervalo);lmParcRender(i);}
function lmParcGerarSel(i){const n=parseInt(($('#pc_n')||{}).value)||0;
  const iv=(($('#pc_iv')||{}).value)||'M';
  if(!n||n<1)return toast('Informe em quantas vezes (ex.: 48 para um empréstimo)');
  if(n>240)return toast('No máximo 240 parcelas');
  lmParcGerar(i,n,iv==='M'?'M':parseInt(iv)||30);}
function lmParcAdd(i){const r=lmRow(i);delete r._bolAuto;const ult=r.parcelasLista[r.parcelasLista.length-1];
  r.parcelasLista.push({data:diasSoma((ult&&ult.data)||r.data||hojeISO(),30),valor:0});lmParcRender(i);}
function lmParcDel(i,k){const r=lmRow(i);delete r._bolAuto;r.parcelasLista.splice(k,1);lmParcRender(i);}
function lmParcSet(i,k,campo,v){const r=lmRow(i);const p=r.parcelasLista[k];if(!p)return;
  if(campo==='data'){p.data=v;return;}             // data: só guarda; nada na tela depende dela
  if(campo==='juros'||campo==='multa'||campo==='desconto'){p[campo]=moneyVal('pc_'+campo+'_'+k)||0;const c=$('#pc_cob_'+k);if(c)c.textContent=fmtBRL(liqCobr(p));return;}
  delete r._bolAuto;p.valor=moneyVal('pc_v_'+k);lmParcRender(i);}
function lmParcRender(i){const r=lmRow(i);const total=lmTotalLinha(r);
  const lista=r.parcelasLista||[];
  const soma=+lista.reduce((s,x)=>s+(+x.valor||0),0).toFixed(2);
  const dif=+(total-soma).toFixed(2);
  const pagto=!!lmParcPagto;
  modal(`<div class="modal-head"><h3>${pagto?'Definir pagamento':'Parcelamento'}</h3><button class="x" onclick="lmParcCancelar(${i})">${icoX}</button></div>
  <div class="modal-body">
    <div style="background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:12px;font-size:12.5px">
      ${i<0?'Valor da nota':'Valor da linha'}: <b>${fmtBRL(total)}</b>${r.desc?' · '+esc(r.desc):''}${r.nf?' · NF '+esc(r.nf):''}${i<0&&r.fornecedor?' · '+esc(r.fornecedor):''}${pagto&&r.obs?`<div style="margin-top:4px;color:var(--muted)">📝 Obs. da nota: ${esc(r.obs)}</div>`:''}
    </div>
    ${i<0?`<div class="field" style="margin-bottom:10px"><label>Forma de pagamento${pagto?'':' <span class="hint">aplica a todos os itens</span>'}</label><select class="input" style="max-width:260px" onchange="lmRow(${i}).forma=this.value">${formaOptsHTML(ladoDeGrupo(r.grupo),r.forma)}</select></div>`:''}
    <div style="font-size:12px;color:var(--muted);margin-bottom:7px">Gerar as parcelas a partir de ${fmtDataBR(r.data||hojeISO())}:</div>
    <div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
      <input class="input" id="pc_n" type="number" min="1" max="240" step="1" inputmode="numeric" placeholder="Qtd" value="${lista.length||''}" style="width:84px;padding:6px 8px;text-align:center" title="Quantas parcelas (qualquer quantidade, ex.: 48)" onkeydown="if(event.key==='Enter')lmParcGerarSel(${i})">
      <span style="font-size:12px;color:var(--soft)">x a cada</span>
      <select class="input" id="pc_iv" style="width:104px;padding:6px 8px">${[['M','1 mês'],[30,'30 dias'],[15,'15 dias'],[7,'7 dias'],[14,'14 dias'],[45,'45 dias'],[60,'60 dias']].map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select>
      <button class="btn btn-primary btn-sm" onclick="lmParcGerarSel(${i})" style="padding:5px 11px;font-size:11.5px">Gerar</button>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;align-items:center">
      <span style="font-size:11.5px;color:var(--soft)">Atalhos:</span>
      ${[[2,'30','2x 30/60'],[3,'30','3x 30/60/90'],[3,'15','3x 15/30/45'],[4,'M','4x mensal'],[6,'M','6x mensal'],[12,'M','12x mensal'],[18,'M','18x'],[24,'M','24x'],[36,'M','36x'],[48,'M','48x']].map(([n,iv,l])=>`<button class="btn btn-ghost btn-sm" onclick="lmParcGerar(${i},${n},'${iv}')" style="padding:4px 9px;font-size:11.5px">${l}</button>`).join('')}
      <button class="btn btn-ghost btn-sm" onclick="lmParcLimpar(${i})" style="padding:4px 9px;font-size:11.5px;color:var(--red)">à vista</button>
    </div>
    ${lista.length?`<div class="pc-row mob-hide" style="font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;margin-bottom:2px"><span>#</span><span>Vencimento</span><span>Valor</span><span>Juros</span><span>Multa</span><span>Desconto</span><span style="text-align:right">Cobrança</span><span></span></div>`:`<div style="font-size:13px;color:var(--muted);padding:8px 0">Sem parcelas: ${pagto?'a nota':'a linha'} entra no fluxo de caixa na data do lançamento (à vista).</div>`}
    ${lista.map((x,k)=>{const ex=(c,ph)=>`<div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="pc_${c}_${k}" inputmode="numeric" value="${(+x[c])?fmtMoneyInput(x[c]):''}" placeholder="${ph}" title="${ph} desta parcela: muda o valor da cobrança, não o da nota" oninput="moneyMask(this)" onchange="lmParcSet(${i},${k},'${c}')"></div>`;
      return `<div class="pc-row">
      <span style="font-size:12px;color:var(--soft);text-align:center">${k+1}</span>
      <input type="date" class="input${x.data?'':' lm-parc-data-vazia'}" value="${x.data||''}" ${x.data?'':'style="border-color:var(--red);box-shadow:0 0 0 2px rgba(220,38,38,.15)" title="Informe o vencimento desta parcela"'} onchange="lmParcSet(${i},${k},'data',this.value)">
      <div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="pc_v_${k}" inputmode="numeric" value="${fmtMoneyInput(x.valor||0)}" oninput="moneyMask(this)" onchange="lmParcSet(${i},${k},'valor')" title="Valor da parcela (soma = valor da nota)"></div>
      ${ehMobile()?'':ex('juros','Juros')}${ehMobile()?'':ex('multa','Multa')}${ehMobile()?'':ex('desconto','Desconto')}
      ${ehMobile()?'':`<div class="pc-cob" id="pc_cob_${k}" title="Cobrança = valor + juros + multa − desconto">${fmtBRL(liqCobr(x))}</div>`}
      <div style="display:flex;gap:4px;justify-content:flex-end">${(bolPode()&&!(lancDraft[0]&&grupoTipo(lancDraft[0].grupo)==='receita'))?`<button class="btn btn-ghost btn-sm" title="Boleto desta parcela: linha digitável, leitura por câmera e anexo${bolRascTem(x)?' (já informado)':''}" onclick="bolRascAbrir(${i},${k})" style="padding:4px 6px;${bolRascTem(x)?'color:#fff;background:var(--navy);border-color:var(--navy)':''}">▥</button>`:''}<button class="btn btn-ghost btn-sm" title="Remover parcela" onclick="lmParcDel(${i},${k})" style="padding:4px 6px;color:var(--red)">✕</button></div>
      ${ehMobile()?`<div class="pc-x">${ex('juros','Juros')}${ex('multa','Multa')}${ex('desconto','Desc.')}<div class="pc-cob" id="pc_cob_${k}" style="align-self:center">${fmtBRL(liqCobr(x))}</div></div>`:''}
    </div>`;}).join('')}
    ${lista.length?`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px">
      <button class="btn btn-ghost btn-sm" onclick="lmParcAdd(${i})" style="padding:4px 9px;font-size:11.5px">${icoPlus} Parcela</button>
      <span style="margin-left:auto;font-size:12.5px;${Math.abs(dif)<0.01?'color:var(--green)':'color:var(--red);font-weight:600'}">
        Soma ${fmtBRL(soma)}${Math.abs(dif)<0.01?' · confere':' · faltam '+fmtBRL(dif)}${(function(){const cob=lista.reduce((s,x)=>s+liqCobr(x),0);return Math.abs(cob-soma)>=0.01?' · cobrança '+fmtBRL(cob):'';})()}</span>
    </div>`:''}
    ${i<0?`<div class="field" style="margin:12px 0 0"><label>Observações do pagamento <span class="hint">opcional</span></label><textarea class="input" id="pc_obs" rows="2" placeholder="Ex.: boleto renegociado, desconto por antecipação, código de barras…" oninput="lmRow(${i}).obsPagto=this.value">${esc(r.obsPagto||'')}</textarea></div>`:''}
  </div>
  <div class="modal-foot"><button class="btn btn-ghost lm-parc-cancelar" onclick="lmParcCancelar(${i})" title="Sair sem mudar as parcelas">Cancelar</button><button class="btn btn-primary" onclick="lmParcFechar(${i})">${pagto?'Salvar pagamento':'Concluir'}</button></div>`,true,true);}
function lmParcLimpar(i){const r=lmRow(i);
  if(lmBolExige(r,i)){   // boleto não fica à vista (#337): mantém as parcelas (ou 1 sem data) e explica
    if(!(r.parcelasLista||[]).length){r.parcelasLista=[{data:'',valor:lmTotalLinha(r)}];r.parcelas=1;if(i>=0)r._bolAuto=true;}
    lmParcRender(i);toast(LM_BOL_VISTA,7000);return;}
  delete r._bolAuto;r.parcelasLista=[];lmParcRender(i);}
/* Parcela sem vencimento não pode ser salva: sem data ela some do Fluxo (#279). Cobre o fechar do modal por fora do botão */
function lmParcSemData(){const vista=r=>lmBolExige(r)&&!(r.parcelasLista||[]).length;   // boleto sem parcela (#337)
  const k=(lancDraft||[]).findIndex(r=>r&&lmLinhaOk(r)&&((r.parcelasLista||[]).some(x=>!x.data)||vista(r)));
  if(k<0)return false;const r=lancDraft[k];const bol=lmEhBoleto(r.forma);const ini='Linha '+(k+1)+(r.desc?' ('+r.desc.trim().slice(0,30)+')':'')+': ';
  if(vista(r)){lmBolPadrao(r);toast(ini+LM_BOL_VISTA,7000);}   // volta 1 parcela sem data para o foco cair nela
  else toast(ini+(bol?'informe o vencimento do boleto. ':'')+'Há parcela sem data de vencimento; informe a data para salvar.',6000);
  if(lmEdit)return true;   // edição de nota antiga: só avisa e barra, como antes
  lmParcelasModal(k);   // nota nova: leva até o campo (abre as Parcelas da linha e põe o foco na data que falta)
  setTimeout(()=>{const e=[...document.querySelectorAll('input.lm-parc-data-vazia')].filter(x=>x.offsetParent!==null)[0];if(e){e.focus();e.scrollIntoView({block:'center'});}},60);
  return true;}
function lmParcFechar(i){const r=lmRow(i);const lista=r.parcelasLista||[];
  const total=lmTotalLinha(r);
  const soma=+lista.reduce((s,x)=>s+(+x.valor||0),0).toFixed(2);
  if(lista.length&&Math.abs(total-soma)>=0.01)
    return toast('A soma das parcelas ('+fmtBRL(soma)+') não bate com o valor da linha ('+fmtBRL(total)+')');
  if(lista.some(x=>!x.data))return toast('Toda parcela precisa de uma data de vencimento');
  {const _p=lista.find(x=>dataForaDoComum(x.data,3000,400));if(_p)return toast('Parcela com vencimento em '+fmtDataBR(_p.data)+': confira o ano antes de continuar.',6000);}
  r.parcelas=lista.length||1;lmParcSnap=null;
  if(lmParcPagto)return pagtoSalvar(lista);
  if(i<0)lmNotaAplicarParcelas(lista);
  lancarModal(true);}
function lmSubRefresh(i){const s=$('#lm_sub_'+i);if(s)s.innerHTML=subOptions(lancDraft[i].grupo,lancDraft[i].sub);}
function lmAddRow(){lancDraft.push(lmBlank());renderLmRows();}
function lmRemoveRow(i){lancDraft.splice(i,1);if(!lancDraft.length)lancDraft.push(lmBlank());renderLmRows();}
/* ----- Ler nota via IA (Gemini, através da Edge Function) ----- */
function lmIaStatus(msg,tipo){const el=$('#lm_ia_status');if(!el)return;if(!msg){el.style.display='none';return;}el.style.display='';el.textContent=msg;el.style.background=tipo==='erro'?'var(--red-bg)':tipo==='ok'?'var(--green-bg)':'var(--blue-bg)';el.style.color=tipo==='erro'?'var(--red)':tipo==='ok'?'var(--green)':'var(--navy)';}
function lmFileToB64(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res((''+r.result).split(',')[1]||'');r.onerror=()=>rej(new Error('falha ao ler arquivo'));r.readAsDataURL(file);});}
/* prepara a foto para a IA: reduz até `max` px no lado maior e gira `rot` graus no sentido horário (0/90/180/270).
   Antes era 1600 px: numa nota A4 inteira os algarismos ficavam com poucos pixels e a IA adivinhava. */
function lmComprimeImg(file,max,rot,q){max=max||2560;rot=((+rot||0)%360+360)%360;q=q||.9;
  return new Promise((res)=>{const img=new Image();const url=URL.createObjectURL(file);
    img.onload=()=>{const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;const sc=Math.min(1,max/Math.max(w,h));
      const dw=Math.max(1,Math.round(w*sc)),dh=Math.max(1,Math.round(h*sc));const vira=rot===90||rot===270;
      const c=document.createElement('canvas');c.width=vira?dh:dw;c.height=vira?dw:dh;const ctx=c.getContext('2d');
      ctx.translate(c.width/2,c.height/2);ctx.rotate(rot*Math.PI/180);ctx.drawImage(img,-dw/2,-dh/2,dw,dh);
      URL.revokeObjectURL(url);try{res({mime:'image/jpeg',b64:c.toDataURL('image/jpeg',q).split(',')[1],w,h});}catch(e){res(null);}};
    img.onerror=()=>{URL.revokeObjectURL(url);res(null);};img.src=url;});}
function lmNorm(s){return (''+(s==null?'':s)).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();}
function lmFuzzyFind(list,nome){const alvo=lmNorm(nome);if(!alvo)return '';let hit=list.find(x=>lmNorm(x)===alvo);if(hit)return hit;hit=list.find(x=>{const n=lmNorm(x);return n&&(n.includes(alvo)||alvo.includes(n));});return hit||'';}
function lmMatchCat(nome){return lmFuzzyFind(Object.keys(DB.categorias||{}),nome);}
function lmMatchSub(grupo,nome){if(!grupo)return '';return lmFuzzyFind(((DB.categorias[grupo]||{subs:[]}).subs)||[],nome);}
function lmInferGrupo(cat,sub){ // acha o grupo mesmo se a IA mandar uma subcategoria no lugar, senão cai em CMV
  let g=lmMatchCat(cat);if(g)return g;
  for(const nome of [cat,sub]){const alvo=lmNorm(nome);if(!alvo)continue;
    for(const k of Object.keys(DB.categorias||{})){const subs=(DB.categorias[k].subs||[]);
      if(subs.some(s=>{const n=lmNorm(s);return n&&(n===alvo||n.includes(alvo)||alvo.includes(n));}))return k;}}
  return (DB.categorias&&DB.categorias['CMV'])?'CMV':'';
}
async function lmLerNota(input){const file=input&&input.files&&input.files[0];if(input)input.value='';if(!file)return;
  if(file.size>18*1024*1024)return lmIaStatus('Arquivo muito grande (máx. ~18MB). Tire uma foto menor.','erro');
  const btns=[...document.querySelectorAll('.lm-ia-btn')];btns.forEach(b=>{b.disabled=true;b.style.opacity='.6';});const btn=btns[0];
  lmLoading(true,'Lendo a nota com a IA…');
  lmIaStatus('Lendo a nota com a IA… pode levar alguns segundos.','info');
  try{
    let mime=file.type||'application/octet-stream',b64;
    if(mime.indexOf('image/')===0){
      // foto de lado derruba a precisão: uma consulta rápida numa miniatura diz para que lado girar
      let rot=0;const th=await lmComprimeImg(file,768,0,.8);
      if(th){lmLoading(true,'Ajustando a foto…');try{const o=await chamarFn('ler-nota',{mime:th.mime,dataB64:th.b64,modo:'orientacao',orgId:(typeof ORG!=='undefined'&&ORG)?ORG.id:''});if(o.status===200&&o.data&&[90,180,270].includes(+o.data.rotacao))rot=+o.data.rotacao;}catch(e){}}
      lmLoading(true,'Lendo a nota com a IA… notas grandes podem levar até 1 minuto.');
      // cupom fiscal (tira comprida) não precisa de 2.560 px; DANFE A4 continua grande para os algarismos não virarem borrão
      const cupom=th&&th.w&&th.h&&(Math.max(th.w,th.h)/Math.min(th.w,th.h)>=1.7);
      const c=await lmComprimeImg(file,cupom?2048:2560,rot,.9);if(c){mime=c.mime;b64=c.b64;}else{b64=await lmFileToB64(file);}}
    else{b64=await lmFileToB64(file);}
    if(!b64)return lmIaStatus('Não consegui ler o arquivo. Tente outra foto.','erro');
    if(typeof normData==='function')normData();
    const categorias=Object.keys(DB.categorias||{}).map(k=>({nome:k,tipo:(DB.categorias[k].tipo||'despesa'),subs:(DB.categorias[k].subs||[])}));
    const fornecedores=((DB.fin&&DB.fin.fornecedores)||[]).map(f=>f.nome).filter(Boolean);
    const {status,data}=await chamarFn('ler-nota',{mime,dataB64:b64,categorias,fornecedores,orgId:(typeof ORG!=='undefined'&&ORG)?ORG.id:''});
    if(status!==200||!data||data.error){const det=String((data&&data.detalhe)||'');const err=String((data&&data.error)||'');
      // códigos internos (o cliente não vê a causa): L-17 = créditos do Gemini esgotados · L-18 = chave da IA recusada
      if(/402/.test(err)||/prepayment credits|credits are depleted/i.test(det))return lmIaStatus('A leitura automática está temporariamente indisponível (código L-17). Entre em contato com a Lidera. Enquanto isso, lance manualmente.','erro');
      if(/40[13]/.test(err)||/API key|PERMISSION_DENIED/i.test(det))return lmIaStatus('A leitura automática está temporariamente indisponível (código L-18). Entre em contato com a Lidera. Enquanto isso, lance manualmente.','erro');
      return lmIaStatus('A IA não conseguiu ler a nota'+(err?': '+err:'')+'. Você pode lançar manualmente.','erro');}
    const itens=(data.itens||[]).filter(it=>it&&(it.valor||it.descricao));
    if(!itens.length)return lmIaStatus('Não encontrei itens na nota. Tente uma foto mais nítida ou lance manualmente.','erro');
    usoReg('leitura_ia','financeiro/lancamentos');
    const dataNota=(data.data&&/^\d{4}-\d{2}-\d{2}$/.test(data.data))?data.data:hojeISO();
    const forn=(data.fornecedor||'').trim();
    const nfNota=(''+(data.nf||data.numero||data.numeroNota||data.nNF||'')).trim();
    // ICMS-ST, IPI, frete, seguro e outras despesas são pagos por fora do preço do item: entram no custo (mesma regra do XML).
    // ICMS-ST/IPI/despesas por item quando a nota mostra; o que faltar até o total da nota é rateado pelo valor do item.
    const T=data.totais||{},conf=data.conferencia||{};
    const dx={total:+T.valor_total_nota||0,itens:itens.map(it=>({vTotal:Math.abs(+it.valor)||0,vExtraNota:(+it.icms_st||0)+(+it.ipi||0)+(+it.outras_despesas||0)-(+it.desconto||0)}))};
    if(!(dx.total>0)&&(+T.valor_produtos||0)>0)dx.total=+((+T.valor_produtos||0)+(+T.frete||0)+(+T.seguro||0)+(+T.outras_despesas||0)+(+T.ipi||0)+(+T.icms_st||0)+(+T.fcp_st||0)-(+T.desconto||0)).toFixed(2);
    if(dx.total>0)nfeCalcExtras(dx);else dx.itens.forEach(i=>{i.vExtra=0;});
    const aplicaExtras=dx.total>0&&!dx.extrasSuspeito&&conf.bate_produtos!==false&&Math.abs(dx.totalExtras||0)>0.004;
    let nCx=0;
    const lidas=itens.map((it,ix)=>{const grupo=lmInferGrupo(it.categoria,it.subcategoria);const sub=lmMatchSub(grupo,it.subcategoria)||lmMatchSub(grupo,it.categoria);
      const raw=(it.descricao||'').trim();const m=lmAcharInsumo(raw,forn);const ins=(m&&m.mesmoForn)?DB.insumos[m.id]:null;
      let qtd=Math.abs(+it.quantidade)||1;const tot=+((Math.abs(+it.valor)||0)+(aplicaExtras?(dx.itens[ix].vExtra||0):0)).toFixed(2);
      const emb=Math.round(+it.itens_por_embalagem||1);
      if(emb>1&&ins&&!insEmb(ins)&&ins.uni==='un'){qtd=+(qtd*emb).toFixed(3);nCx++;}   // caixa com 6 → 6 unidades, custo por unidade certo
      const vun=qtd>0?tot/qtd:tot;
      return {data:dataNota,grupo,sub,desc:ins?ins.nome:raw,descOrig:raw,nf:nfNota,fromIA:true,fornecedor:forn,vun,vunStr:fmtUnitInput(vun),qtd,forma:'',insumoId:ins?ins.id:'',insSugerido:(m&&!m.mesmoForn)?m.id:'',uni:normUni(it.unidade||'')};});
    const novas=lmAgrupar(lidas);
    const vazio=lancDraft.length===1&&!lancDraft[0].grupo&&!lancDraft[0].desc&&!lancDraft[0].vunStr;
    lancDraft=vazio?novas:lancDraft.concat(novas);
    renderLmRows();const _bm=$('#lm_bulk_m');if(_bm&&lancDraft.length>1)_bm.open=true;lmNotaAutoCond();
    const bn=$('#lm_bulk_nf');if(bn&&nfNota)bn.value=nfNota;
    const semCat=novas.filter(r=>!r.grupo).length,semProd=novas.filter(r=>!r.insumoId&&!r.insSugerido).length,outroF=novas.filter(r=>!r.insumoId&&r.insSugerido).length;
    const avisos=[];if(semCat)avisos.push(semCat+' sem categoria');if(semProd)avisos.push(semProd+' produto(s) não cadastrado(s)');if(outroF)avisos.push(outroF+' já existe(m) com outro fornecedor — clique pra vincular ou cadastrar');
    if(aplicaExtras){const p=[];if(+T.icms_st)p.push('ICMS-ST '+fmtBRL(+T.icms_st));if(+T.fcp_st)p.push('FCP-ST '+fmtBRL(+T.fcp_st));if(+T.ipi)p.push('IPI '+fmtBRL(+T.ipi));if(+T.frete)p.push('frete '+fmtBRL(+T.frete));if(+T.seguro)p.push('seguro '+fmtBRL(+T.seguro));if(+T.outras_despesas)p.push('outras despesas '+fmtBRL(+T.outras_despesas));if(+T.desconto)p.push('desconto −'+fmtBRL(+T.desconto));
      avisos.push((p.length?p.join(' + '):'impostos e despesas')+' já no custo dos itens · total '+fmtBRL(dx.total));}
    else if(dx.extrasSuspeito)avisos.push('⚠ a diferença até o total da nota ('+fmtBRL(dx.totalExtras)+') é grande demais para ser imposto: algum item pode não ter sido lido');
    if(conf.bate_produtos===false)avisos.push('⚠ a soma dos itens lidos ('+fmtBRL(+conf.soma_itens||0)+') não bate com o total dos produtos da nota ('+fmtBRL(+conf.valor_produtos||0)+'): confira as linhas e, depois, digite o total da nota para ratear os impostos');
    else if(conf.bate_produtos===true)avisos.push('✓ itens conferidos com o total da nota');
    if(nCx)avisos.push(nCx+' item(ns) convertido(s) de caixa para unidade');
    if(!nfNota)avisos.push('não achei o nº da NF — preencha na coluna "NF nº"');
    else if(nfJaLancada(nfNota,forn))avisos.push('⚠ a NF '+nfNota+' já foi lançada antes');
    const agr=(novas.length<lidas.length)?(' agrupados em '+novas.length+' linha'+(novas.length===1?'':'s')):'';
    lmIaStatus(lidas.length+(lidas.length===1?' item lido':' itens lidos')+agr+(nfNota?' · NF '+nfNota:'')+'. '+(avisos.length?avisos.join(' · ')+'. ':'')+'Revise categoria e valores antes de lançar.',conf.bate_produtos===false||dx.extrasSuspeito?'erro':avisos.some(a=>/não cadastrad|outro fornecedor|sem categoria|já foi lançada|não achei/.test(a))?'info':'ok');
  }catch(e){lmIaStatus('Erro ao processar a nota: '+((e&&e.message)||e)+'.','erro');}
  finally{lmLoading(false);btns.forEach(b=>{b.disabled=false;b.style.opacity='';});}
}
