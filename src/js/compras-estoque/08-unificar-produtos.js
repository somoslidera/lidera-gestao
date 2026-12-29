/* ===== Estoque: unificar produtos duplicados (#496, fase 1) =====
   O mesmo produto da cozinha cadastrado 2 ou mais vezes (um por fornecedor ou marca) vira um só. Em Produtos › ⋯ Mais ›
   "Unificar produtos", só para o administrador da conta (dono, nível admin da Equipe ou a Lidera no app do cliente: souAdminConta).
   A pessoa marca os produtos, escolhe qual fica, vê a prévia e confirma. Não tem desfazer: fica um registro em DB.insUnificacoes.
   - Unidade: mesma família (kg com g, L com ml, un com un) converte sozinha. Família diferente (un × kg, ml × g) só depois de
     informar a conversão "1 <unidade do outro> = X <unidade do que fica>" (fator).
   - Custo médio do que fica = média ponderada pelo estoque (saldo positivo) dos unificados, na unidade do que fica.
   - Estoque somado por armazém (estAplicaSaldo). Movimentações, contagens, receitas (fichas e preparados), lançamentos e o resto
     do DB que guarda insumoId passam a apontar para o que fica; quantidade gravada na unidade do outro é convertida pelo fator e o
     custo unitário também, então o valor de cada movimento não muda. Item de contagem ganha o valor congelado (valorCont) antes da
     troca: o CMV real de mês fechado continua igual. O CMV do DRE vem dos lançamentos, que guardam o valor pago.
   - O nome e os apelidos do outro viram apelidos do que fica; os códigos de fornecedor aprendidos (fin.nfeCodigos) também.
   - O outro sai de DB.insumos e é guardado em DB.insArquivados (não é apagado), com a data, quem e para qual produto foi.
   Fora: preparados (ficam nas Fichas Técnicas) e produtos de revenda (têm ficha espelho própria). */
function insUnifPode(){return souAdminConta();}
function insUnifLista(){return Object.values(DB.insumos||{}).filter(i=>i&&i.tipo!=='preparado').sort((a,b)=>(a.nome||'').localeCompare(b.nome||'','pt'));}
/* fator: 1 <unidade do outro> = f <unidade do que fica>. Mesma família: sai da tabela; família diferente: o informado (ou null) */
function insUnifFator(fica,outro,informado){if(!fica||!outro)return null;
  if((BASE[fica.uni]||'un')===(BASE[outro.uni]||'un'))return (TO_BASE[outro.uni]||1)/(TO_BASE[fica.uni]||1);
  const f=typeof informado==='string'?parseNumBR(informado):+informado;return f>0?f:null;}
function insUnifPrecisaFator(fica,outro){return !!(fica&&outro)&&(BASE[fica.uni]||'un')!==(BASE[outro.uni]||'un');}
function insUnifPor(ins){const tot=+ins.estoqueAtual||0;const p=Object.assign({},(ins.estoquePor&&typeof ins.estoquePor==='object')?ins.estoquePor:{[EST_ARM_PRINCIPAL]:tot});
  const soma=Object.values(p).reduce((s,v)=>s+(+v||0),0);const d=estR(tot-soma,3);if(d)p[EST_ARM_PRINCIPAL]=estR((+p[EST_ARM_PRINCIPAL]||0)+d,3);return p;}   // igual ao estSyncPor, sem gravar
function insUnifReceitas(ids){const set=new Set(ids),r=[];
  Object.values(DB.fichas||{}).forEach(f=>{if(f&&!fRev(f)&&(f.comps||[]).some(c=>c&&set.has(c[0])))r.push({tipo:'ficha',id:f.id,nome:f.nome||''});});
  Object.values(DB.insumos||{}).forEach(p=>{if(p&&p.tipo==='preparado'&&(p.comps||[]).some(c=>c&&set.has(c[0])))r.push({tipo:'prep',id:p.id,nome:p.nome||''});});
  return r;}
/* prévia: o que a unificação faria, sem gravar nada. fatores = {idDoOutro: fator informado} */
function insUnifPrevia(ficaId,outrosIds,fatores){fatores=fatores||{};const A=DB.insumos[ficaId];const erros=[];
  const outros=[...new Set(outrosIds||[])].filter(id=>id&&id!==ficaId).map(id=>DB.insumos[id]).filter(Boolean);
  if(!A)erros.push('Escolha o produto que fica.');
  if(!outros.length)erros.push('Marque pelo menos 2 produtos.');
  if(A&&A.tipo==='preparado')erros.push('Preparado não se unifica aqui.');
  const fat={};
  outros.forEach(o=>{if(o.tipo==='preparado')erros.push(o.nome+' é preparado: não se unifica aqui.');
    if(o.revenda)erros.push(o.nome+' é produto de revenda (tem ficha espelho): deixe esse como o que fica ou tire a revenda antes.');
    const f=A?insUnifFator(A,o,fatores[o.id]):null;
    if(A&&f==null)erros.push('Informe quanto vale 1 '+uSym(o.uni)+' de '+o.nome+' em '+uSym(A.uni)+'.');
    fat[o.id]=f;});
  if(erros.length||!A)return {ok:false,erros,fat};
  const por=insUnifPor(A);let qPos=Math.max(0,+A.estoqueAtual||0),vPos=qPos*estCustoAtual(A);let movs=0;
  outros.forEach(o=>{const f=fat[o.id];const p=insUnifPor(o);Object.keys(p).forEach(arm=>{const q=estR((+p[arm]||0)*f,3);if(q)por[arm]=estR((+por[arm]||0)+q,3);});
    const q=Math.max(0,+o.estoqueAtual||0)*f;qPos+=q;vPos+=q*(estCustoAtual(o)/f);
    movs+=estMovs().filter(m=>m.insumoId===o.id).length;});
  Object.keys(por).forEach(k=>{if(!por[k]&&k!==EST_ARM_PRINCIPAL)delete por[k];});
  const total=estR(Object.values(por).reduce((s,v)=>s+(+v||0),0),3);
  const cmp=qPos>0.0005?estR(vPos/qPos,4):estR(estCustoAtual(A),4);
  return {ok:true,erros:[],fat,fica:A,outros,por,total,cmp,movs,receitas:insUnifReceitas(outros.map(o=>o.id))};}
/* soma os números de dois itens de contagem do mesmo produto (contagem com os dois produtos no mesmo armazém) */
function insUnifSomaItem(a,b){['contado','teorico','dif','valorDif','valorCont'].forEach(k=>{if(a[k]!=null||b[k]!=null)a[k]=estR((+a[k]||0)+(+b[k]||0),k.startsWith('valor')?2:3);});return a;}
function insUnifCompsJunta(comps){const out=[],pos={};(comps||[]).forEach(c=>{if(!c||!c[0]){out.push(c);return;}
  if(pos[c[0]]!=null){const d=out[pos[c[0]]];d[1]=estR((+d[1]||0)+(+c[1]||0),4);return;}pos[c[0]]=out.length;out.push(c);});return out;}
/* troca insumoId em todo o resto do DB (lançamentos, requisições, baixas…), sem converter quantidade */
function insUnifTrocaId(o,de,para,seen){if(!o||typeof o!=='object'||seen.has(o))return 0;seen.add(o);let n=0;
  if(Array.isArray(o)){o.forEach(x=>{n+=insUnifTrocaId(x,de,para,seen);});return n;}
  if(o.insumoId===de){o.insumoId=para;n++;}
  Object.keys(o).forEach(k=>{const v=o[k];if(v&&typeof v==='object')n+=insUnifTrocaId(v,de,para,seen);});return n;}
const INS_UNIF_FORA=['insumos','insArquivados','insUnificacoes','insApagados','estoqueMov','estoqueMovDesfeitos','contagens','fichas'];
/* aplica a unificação no DB (quem chama grava com save()). Devolve o registro, ou null se a prévia não fecha. */
function insUnificar(ficaId,outrosIds,fatores){const p=insUnifPrevia(ficaId,outrosIds,fatores);if(!p.ok)return null;
  const A=p.fica;const au=estAutor();const em=new Date().toISOString();
  const reg={id:uid(),em,data:hojeISO(),por:au.por||'',para:A.id,paraNome:A.nome||'',uni:A.uni,cmpAntes:estR(estCustoAtual(A),4),cmp:p.cmp,
    de:[],receitas:p.receitas.length,movs:p.movs};if(au.porId)reg.porId=au.porId;
  // 1. contagens: congela o valor de cada item do que fica e dos outros (o custo na data mudaria com o livro junto), converte e junta
  const ids=new Set(p.outros.map(o=>o.id).concat(A.id));
  estContagens().forEach(c=>{if(!c||!c.data)return;const dia=cmvContData(c);
    (c.itens||[]).forEach(x=>{if(!x||!ids.has(x.insumoId)||x.valorCont!=null)return;const ins=DB.insumos[x.insumoId];x.valorCont=estR((+x.contado||0)*(ins?cmvCustoNaData(ins,dia):0),2);});});
  estContagens().forEach(c=>{if(!c)return;const tem=(c.itens||[]).concat(c.naoContados||[]).some(x=>x&&p.fat[x.insumoId]);if(!tem)return;
    ['itens','naoContados'].forEach(k=>{if(!Array.isArray(c[k]))return;const out=[];let iA=-1;
      c[k].forEach(x=>{if(!x)return;const f=p.fat[x.insumoId];
        if(f){x=Object.assign({},x,{insumoId:A.id,unifDe:x.insumoId});['contado','teorico','dif'].forEach(q=>{if(x[q]!=null)x[q]=estR((+x[q]||0)*f,3);});}
        if(x.insumoId===A.id){if(iA>=0){insUnifSomaItem(out[iA],x);return;}iA=out.length;}
        out.push(x);});
      c[k]=out;});});
  // 2. receitas: a quantidade da receita é na unidade-base; muda só quando a família muda (un ↔ g/ml)
  const recFix=r=>{if(!Array.isArray(r.comps))return;let mudou=false;
    r.comps.forEach(c=>{if(!c)return;const o=DB.insumos[c[0]];const f=p.fat[c[0]];if(!f||!o)return;
      c[0]=A.id;c[1]=estR((+c[1]||0)/(TO_BASE[o.uni]||1)*f*(TO_BASE[A.uni]||1),4);if(c[2]&&(BASE[c[2]]||'')!==(BASE[A.uni]||''))c[2]=A.uni;mudou=true;});
    if(mudou)r.comps=insUnifCompsJunta(r.comps);};
  Object.values(DB.fichas||{}).forEach(f=>{if(f&&!fRev(f))recFix(f);});
  Object.values(DB.insumos||{}).forEach(x=>{if(x&&x.tipo==='preparado')recFix(x);});
  // 3. custo médio e estoque por armazém (antes de mexer no saldo, o custo médio ponderado já está na prévia)
  if(p.cmp>0)A.cmp=p.cmp;
  p.outros.forEach(o=>{const f=p.fat[o.id];const por=insUnifPor(o);
    Object.keys(por).forEach(arm=>{const q=estR((+por[arm]||0)*f,3);if(q)estAplicaSaldo(A,arm,q);});
    // 4. livro: o movimento passa para o que fica, na unidade dele; o valor (q × custo) continua o mesmo
    let nm=0;[estMovs(),estMovsDesfeitos()].forEach(L=>L.forEach(m=>{if(!m||m.insumoId!==o.id)return;m.insumoId=A.id;m.unifDe=o.id;nm++;
      if(f!==1){m.q=estR((+m.q||0)*f,3);if(+m.custo)m.custo=estR(+m.custo/f,4);}}));
    // 5. o resto do DB que aponta para o produto (lançamentos, requisições, baixas, ordens…)
    let nr=0;Object.keys(DB).forEach(k=>{if(INS_UNIF_FORA.includes(k))return;nr+=insUnifTrocaId(DB[k],o.id,A.id,new Set());});
    // 6. códigos de fornecedor e apelidos: a próxima nota de quem vendia o outro casa com o que fica
    const cods=DB.fin&&DB.fin.nfeCodigos;if(cods)Object.keys(cods).forEach(k=>{if(cods[k]===o.id)cods[k]=A.id;});
    A.apelidos=Array.isArray(A.apelidos)?A.apelidos:[];
    [o.nome].concat(o.apelidos||[]).forEach(a=>{a=(a||'').trim();if(!a||lmNorm(a)===lmNorm(A.nome)||A.apelidos.some(x=>lmNorm(x)===lmNorm(a)))return;A.apelidos.push(a);});
    // 7. arquiva o outro (sai das listas, não é apagado)
    DB.insArquivados=DB.insArquivados&&typeof DB.insArquivados==='object'?DB.insArquivados:{};
    DB.insArquivados[o.id]=Object.assign(JSON.parse(JSON.stringify(o)),{arquivado:{em,por:reg.por,para:A.id,motivo:'unificado',unif:reg.id}});
    delete DB.insumos[o.id];
    reg.de.push({id:o.id,nome:o.nome||'',uni:o.uni||'',fornecedor:o.fornecedor||'',fator:f,saldo:estR(+o.estoqueAtual||0,3),movs:nm,outros:nr});});
  if(!Array.isArray(DB.insUnificacoes))DB.insUnificacoes=[];DB.insUnificacoes.push(reg);
  return reg;}

/* ---- tela ---- */
let _unif=null;
function insUnifAbrir(){if(!insUnifPode())return toast('Só o administrador da conta unifica produtos.');
  _unif={sel:[],fica:'',fat:{},q:''};insUnifRender();}
function insUnifRender(){const u=_unif;if(!u)return;const L=insUnifLista();
  const hist=(DB.insUnificacoes||[]).slice().sort((a,b)=>(b.em||'').localeCompare(a.em||'')).slice(0,20);
  modal(`<div class="modal-head"><h3>Unificar produtos</h3><button class="x" aria-label="Fechar" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Marque o mesmo produto cadastrado mais de uma vez (ex.: um por fornecedor ou marca) e escolha qual fica. O estoque soma, as fichas técnicas e as movimentações passam para o que fica e os outros saem da lista (ficam arquivados). <b>Não dá para desfazer.</b></div>
    <input class="input" id="un_q" placeholder="Buscar produto…" autocomplete="off" oninput="insUnifFiltrar()" value="${esc(u.q)}" style="width:100%;margin-bottom:8px">
    <div id="un_lista" style="max-height:min(38vh,320px);overflow:auto;border:1px solid var(--line);border-radius:10px">${L.map(i=>`<label data-id="${esc(i.id)}" data-busca="${esc(lmNorm(i.nome+' '+(i.fornecedor||'')))}" style="display:flex;gap:10px;align-items:center;min-height:44px;padding:6px 10px;border-bottom:1px solid var(--line);cursor:pointer">
      <input type="checkbox" class="un_ck" value="${esc(i.id)}" ${u.sel.includes(i.id)?'checked':''} onchange="insUnifMarca(this.value,this.checked)" style="width:18px;height:18px;flex:0 0 auto;accent-color:var(--navy)">
      <span style="flex:1;min-width:0"><b style="font-size:13px">${esc(i.nome)}</b><span class="gp-mini" style="display:block">${esc(i.cat||'')}${i.fornecedor?' · '+esc(i.fornecedor):''} · ${fmtN(+i.estoqueAtual||0,(+i.estoqueAtual||0)%1?2:0)} ${uSym(i.uni)}</span></span></label>`).join('')}</div>
    <div id="un_fica" style="margin-top:12px"></div>
    <div id="un_prev" style="margin-top:12px"></div>
    ${hist.length?`<details style="margin-top:14px" id="un_hist"><summary style="cursor:pointer;font-size:13px;font-weight:600">Unificações feitas (${(DB.insUnificacoes||[]).length})</summary>${hist.map(h=>`<div data-unif="${esc(h.id)}" style="font-size:12.5px;padding:7px 0;border-bottom:1px solid var(--line)"><b>${esc((h.de||[]).map(d=>d.nome).join(', '))}</b> → <b>${esc(h.paraNome||'')}</b><div class="gp-mini">${fmtDataBR(String(h.em||'').slice(0,10))}${h.por?' · por '+esc(h.por):''} · ${h.receitas||0} receita(s) · ${h.movs||0} movimentação(ões)</div></div>`).join('')}</details>`:''}
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="un_ok" onclick="insUnifConfirmar()" disabled>Unificar</button></div>`,true);
  insUnifFiltrar();insUnifPrevRender();}
function insUnifFiltrar(){const e=$('#un_q');if(!e||!_unif)return;_unif.q=e.value||'';const q=lmNorm(_unif.q);
  document.querySelectorAll('#un_lista [data-id]').forEach(l=>{const ok=!q||(l.dataset.busca||'').includes(q)||_unif.sel.includes(l.dataset.id);l.style.display=ok?'flex':'none';});}
function insUnifMarca(id,on){const u=_unif;if(!u)return;u.sel=u.sel.filter(x=>x!==id);if(on)u.sel.push(id);
  if(!u.sel.includes(u.fica))u.fica=u.sel[0]||'';insUnifPrevRender();}
function insUnifFica(id){if(!_unif)return;_unif.fica=id;insUnifPrevRender();}
function insUnifFatorSet(id,v){if(!_unif)return;_unif.fat[id]=v;insUnifPrevTxt();}
function insUnifPrevRender(){const u=_unif;const box=$('#un_fica');if(!u||!box)return;
  const sel=u.sel.map(id=>DB.insumos[id]).filter(Boolean);const A=DB.insumos[u.fica];
  box.innerHTML=sel.length<2?`<div class="gp-mini">Marque 2 ou mais produtos.</div>`:`<div style="font-size:13px;font-weight:700;margin-bottom:6px">Qual fica?</div>
    ${sel.map(i=>`<label style="display:flex;gap:10px;align-items:center;min-height:40px;font-size:13px;cursor:pointer"><input type="radio" name="un_fica" value="${esc(i.id)}" ${i.id===u.fica?'checked':''} onchange="insUnifFica(this.value)" style="width:18px;height:18px;accent-color:var(--navy)"><span><b>${esc(i.nome)}</b> <span class="gp-mini">${uSym(i.uni)}${i.fornecedor?' · '+esc(i.fornecedor):''}</span></span></label>`).join('')}
    ${A?sel.filter(o=>o.id!==A.id&&insUnifPrecisaFator(A,o)).map(o=>`<div class="field" style="margin-top:8px"><label>Conversão: 1 ${uSym(o.uni)} de ${esc(o.nome)} vale quantos ${uSym(A.uni)}?</label><div style="display:flex;gap:8px;align-items:center"><span style="white-space:nowrap;font-size:13px">1 ${uSym(o.uni)} =</span><input class="input" id="un_f_${esc(o.id)}" data-fator="${esc(o.id)}" inputmode="decimal" placeholder="Ex.: 1,2" value="${esc(u.fat[o.id]||'')}" oninput="insUnifFatorSet(this.dataset.fator,this.value)" style="width:0;flex:1 1 0;min-width:0"><span style="font-size:13px">${uSym(A.uni)}</span></div></div>`).join(''):''}`;
  insUnifPrevTxt();}
function insUnifPrevTxt(){const u=_unif;const box=$('#un_prev'),ok=$('#un_ok');if(!u||!box)return;
  if(u.sel.length<2){box.innerHTML='';if(ok)ok.disabled=true;return;}
  const p=insUnifPrevia(u.fica,u.sel,u.fat);if(ok)ok.disabled=!p.ok;
  if(!p.ok){box.innerHTML=`<div data-unif-erro style="font-size:12.5px;color:var(--amber);background:var(--amber-bg);border-radius:10px;padding:10px 12px">${p.erros.map(esc).join('<br>')}</div>`;return;}
  const uA=uSym(p.fica.uni);const ver=podeVerValores();
  box.innerHTML=`<div data-unif-prev style="border:1px solid var(--line);border-radius:12px;padding:12px;font-size:13px">
    <div style="font-weight:700;margin-bottom:6px">Prévia</div>
    <div>Fica <b>${esc(p.fica.nome)}</b>; ${p.outros.length===1?'sai':'saem'} <b>${esc(p.outros.map(o=>o.nome).join(', '))}</b> (arquivado${p.outros.length>1?'s':''}).</div>
    <div style="margin-top:6px">Estoque somado: <b data-unif-total style="font-family:var(--font-num);font-variant-numeric:tabular-nums">${nNum(p.total)} ${uA}</b>${estMultiArm()||Object.keys(p.por).length>1?`<div class="gp-mini">${Object.keys(p.por).map(a=>esc(estArmNome(a))+': '+nNum(p.por[a])+' '+uA).join(' · ')}</div>`:''}</div>
    ${ver?`<div style="margin-top:6px">Custo médio: <b data-unif-cmp style="font-family:var(--font-num);font-variant-numeric:tabular-nums">${fmtBRLp(p.cmp)} /${uA}</b> <span class="gp-mini">(média pelo estoque de cada um)</span></div>`:''}
    <div style="margin-top:6px">Movimentações que passam para o que fica: <b data-unif-movs>${p.movs}</b></div>
    <div style="margin-top:6px">Fichas técnicas e preparados que passam a usar o que fica: <b data-unif-rec>${p.receitas.length}</b>${p.receitas.length?`<div class="gp-mini">${p.receitas.slice(0,8).map(r=>esc(r.nome)).join(' · ')}${p.receitas.length>8?' …':''}</div>`:''}</div>
    <div class="gp-mini" style="margin-top:8px">O CMV de meses já fechados não muda: cada movimentação mantém o custo gravado.</div></div>`;}
function insUnifConfirmar(){const u=_unif;if(!u||!insUnifPode())return;const p=insUnifPrevia(u.fica,u.sel,u.fat);if(!p.ok)return toast(p.erros[0]||'Confira a unificação');
  uxConfirma({titulo:'Unificar em "'+esc(p.fica.nome)+'"?',texto:esc(p.outros.map(o=>o.nome).join(', '))+' '+(p.outros.length>1?'saem':'sai')+' da lista e tudo passa para '+esc(p.fica.nome)+'. Não dá para desfazer.',sim:'Unificar',perigo:true},()=>{
    const reg=insUnificar(u.fica,u.sel,u.fat);if(!reg)return toast('Não foi possível unificar. Confira a prévia.');
    save();_unif=null;closeModal();insRerender();toast(reg.de.length+' produto(s) unificado(s) em '+reg.paraNome);});}
