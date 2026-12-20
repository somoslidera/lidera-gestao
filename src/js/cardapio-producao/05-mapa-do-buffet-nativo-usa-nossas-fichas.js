/* ===================== MAPA DO BUFFET (nativo · usa nossas fichas) ===================== */
const CMV_ALVO_BUFFET=0.30, REGRA_8020=0.80;
let buffetSub=null, buffetSel=null, buffetDrag=null;
function custoPorKgItem(item){ // custo de 1 Kg — funciona p/ ficha técnica ou preparado
  if(!item)return 0;
  if(item.tipo==='preparado'){const base=BASE[item.uni];const perBase=custoInsumoBase(item);return (base==='g'||base==='ml')?perBase*1000:perBase;}
  return custoPorKgFicha(item);
}
function buffetData(){
  const b=DB.buffet||(DB.buffet={precoVendaKg:'',cubas:[]});
  const precoKg=parseFloat(b.precoVendaKg)||0;
  const cubas=(b.cubas||[]).map(c=>{
    const ficha=DB.fichas[c.fichaId]||DB.insumos[c.fichaId];
    const ckg=ficha?custoPorKgItem(ficha):0;
    const peso=parseFloat(c.pesoKg)||0;
    const custo=ckg*peso, receita=precoKg*peso, cmv=precoKg>0?ckg/precoKg:0;
    return {...c,ficha,ckg,peso,custo,receita,cmv,ok:precoKg>0&&cmv<=CMV_ALVO_BUFFET};
  });
  const comF=cubas.filter(c=>c.ficha);
  const totalCusto=comF.reduce((s,c)=>s+c.custo,0), totalReceita=comF.reduce((s,c)=>s+c.receita,0), totalPeso=comF.reduce((s,c)=>s+c.peso,0);
  const cmvBuffet=totalReceita>0?totalCusto/totalReceita:0;
  const dentro=comF.filter(c=>c.ok).length, perc=comF.length?dentro/comF.length:0;
  return {b,precoKg,cubas,comF,totalCusto,totalReceita,totalPeso,cmvBuffet,dentro,perc,conforme:perc>=REGRA_8020};
}
/* ---- desenho do mapa: uma cuba (vista de cima) e a bancada; o mapa base e o mapa do dia usam o mesmo ---- */
function buffetNormCubas(){   // giro antigo (rot 90/270 virava o texto de lado): passa a ser a própria cuba em pé, com o texto reto
  (((DB.buffet||{}).cubas)||[]).forEach(c=>{const r=((+c.rot||0)%360+360)%360;if(r===90||r===270){const w=+c.w||104,h=+c.h||74;c.x=Math.max(0,Math.round((+c.x||0)+(w-h)/2));c.y=Math.max(0,Math.round((+c.y||0)+(h-w)/2));c.w=h;c.h=w;}if(c.rot)c.rot=0;});}
function cubaHTML(o){return `<div ${o.id?`id="cuba_${o.id}" `:''}class="cuba ${o.cls||''}" ${o.attrs||''} style="left:${+o.x||0}px;top:${+o.y||0}px;width:${+o.w||104}px;height:${+o.h||74}px"${o.dica?` title="${bdHtml(o.dica)}"`:''}><div class="cuba-in"><div class="cuba-n">${o.nome}</div><div class="cuba-f"><span class="cuba-kg">${o.kg||''}</span>${o.cmv?`<span class="cuba-cmv">${o.cmv}</span>`:''}</div></div>${o.rs?`<div class="cuba-rs" onpointerdown="event.stopPropagation();buffetCubaDown(event,'${o.id}','resize')"></div>`:''}</div>`;}
function buffetArea(cubas){let w=0,h=0;(cubas||[]).forEach(q=>{w=Math.max(w,(+q.x||0)+(+q.w||0));h=Math.max(h,(+q.y||0)+(+q.h||0));});return {w,h};}
function buffetLegenda(dica){return `<div class="bf-leg"><span><i class="l-ok"></i>CMV dentro de 30%</span><span><i class="l-alto"></i>CMV acima de 30%</span><span><i class="l-neu"></i>Sem prato ou sem preço do quilo</span>${dica?`<span class="bf-dica no-print">${dica}</span>`:''}</div>`;}
/* impressão do mapa: só a bancada, do tamanho das cubas, ampliada para ocupar a folha deitada */
function prMapa(clone){const b=clone.querySelector('.bf-board');if(!b)return;const a=buffetArea((DB.buffet||{}).cubas);const W=a.w+24,H=a.h+24;
  const g=clone.querySelector('.buffet-grid');if(g)g.style.display='block';
  b.removeAttribute('id');b.style.cssText='position:relative;width:'+W+'px;height:'+H+'px;zoom:'+Math.max(.5,Math.min(1.7,1040/W,520/H)).toFixed(3);}
function cubaCol(c,precoKg){
  if(!c.ficha||precoKg<=0)return{bg:'#EEF0F4',br:'var(--line)',tx:'var(--muted)'};
  return c.cmv<=CMV_ALVO_BUFFET?{bg:'rgba(30,158,106,.14)',br:'var(--green)',tx:'#147a4f'}:{bg:'rgba(210,72,63,.12)',br:'var(--red)',tx:'#9e342c'};
}
function viewBuffet(){
  if(!DB.buffet)DB.buffet={precoVendaKg:'',cubas:[]};
  if(!buffetSub)buffetSub=((DB.buffet.cubas||[]).length||Object.keys(bdDias()).length)?'dia':'mapa';   // quem já tem mapa ou registro cai no dia
  if(buffetSub==='dia')return bdViewDia();
  if(buffetSub==='sem')return bdViewSem();
  if(buffetSub==='hist')return bdViewHist();
  $('#topActions').innerHTML=`<button class="btn btn-ghost" onclick="imprimirTela()">🖨️ Imprimir</button>`;
  buffetNormCubas();const d=buffetData();const area=buffetArea(d.cubas); const fichas=Object.values(DB.fichas).sort((a,b)=>a.nome.localeCompare(b.nome));
  const prepsBuffet=Object.values(DB.insumos).filter(i=>i.tipo==='preparado').sort((a,b)=>a.nome.localeCompare(b.nome));
  const pctOf=v=>fmtN(v*100,1)+'%';
  const sel=d.cubas.find(c=>c.id===buffetSel);
  $('#view').innerHTML=`
  ${buffetTabsHTML()}
  <section class="kpi-sec" aria-label="Indicadores"><div class="kpi-sec-cab no-print"><span>Indicadores</span></div><div class="kpi-grid bd-kpis">
    <div class="kpi"><div class="k-lbl">Itens no buffet</div><div class="k-val">${d.comF.length}</div><div class="k-sub" style="color:var(--soft)">${fmtN(d.totalPeso,d.totalPeso%1?1:0)} Kg montados</div></div>
    <div class="kpi"><div class="k-lbl">CMV médio do buffet</div><div class="k-val" style="color:${d.totalReceita>0?(d.cmvBuffet<=CMV_ALVO_BUFFET?'var(--green)':'var(--red)'):'inherit'}">${d.totalReceita>0?pctOf(d.cmvBuffet):'—'}</div><div class="k-sub" style="color:var(--soft)">${d.precoKg>0?'a '+fmtBRL(d.precoKg)+'/Kg':'defina o preço/Kg'}</div></div>
    <div class="kpi"><div class="k-lbl">Conformidade 80/20</div><div class="k-val" style="color:${d.comF.length?(d.conforme?'var(--green)':'var(--red)'):'inherit'}">${d.comF.length?pctOf(d.perc):'—'}</div><div class="k-sub" style="color:var(--soft)">${d.dentro}/${d.comF.length} itens na meta</div></div>
    <div class="kpi"><div class="ic ic-gold">${ico('mc')}</div><div class="k-lbl">Custo total do buffet</div><div class="k-val">${fmtBRL(d.totalCusto)}</div></div>
  </div></section>
  ${d.comF.length?`<div class="alert alert-${d.conforme?'green':'red'}" style="margin-bottom:16px">${d.conforme?icoOk:icoWarn}<div>${d.conforme?`Buffet equilibrado: <b>${pctOf(d.perc)}</b> dos pratos com CMV dentro de 30%. Regra 80/20 atendida.`:`Apenas <b>${pctOf(d.perc)}</b> dos pratos estão na meta de 30%. Para cumprir o 80/20, ajuste pratos de CMV alto (proteínas) ou reduza a porção deles no buffet.`}</div></div>`:''}

  ${buffetSub==='mapa'?`
  <div style="display:grid;grid-template-columns:280px minmax(0,1fr);gap:18px" class="buffet-grid">
    <div class="no-print">
      <div class="card card-pad" style="margin-bottom:14px">
        <label style="display:block;font-size:13px;font-weight:600;margin-bottom:7px">Preço de venda do buffet <span class="hint">R$/Kg</span></label>
        <div style="display:flex;gap:8px">
          <input class="input" type="number" step="0.01" value="${esc(d.b.precoVendaKg)}" placeholder="89,90" onchange="DB.buffet.precoVendaKg=this.value;save();viewBuffet()" style="flex:1">
          <button class="btn btn-gold" onclick="buffetAddCuba()">+ Cuba</button>
        </div>
        <div style="font-size:11.5px;color:var(--soft);margin-top:10px;line-height:1.5">Meta de CMV por item: <b style="color:var(--gold)">≤ 30%</b> (${fmtBRL(d.precoKg*CMV_ALVO_BUFFET)}/Kg de custo).<br/>Regra 80/20: ao menos <b style="color:var(--gold)">80%</b> dos itens na meta. Arraste a cuba para mover; puxe o canto inferior direito para mudar o tamanho.</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">
          <label style="font-size:11.5px;font-weight:600">Quilo no fim de semana <span style="font-weight:400;color:var(--soft)">opcional</span><input class="input" type="number" step="0.01" style="margin-top:5px" value="${esc(d.b.precoVendaKgFds||'')}" placeholder="igual" onchange="DB.buffet.precoVendaKgFds=this.value;save();viewBuffet()"></label>
          <label style="font-size:11.5px;font-weight:600">Preço do livre <span style="font-weight:400;color:var(--soft)">à vontade</span><input class="input" type="number" step="0.01" style="margin-top:5px" value="${esc(d.b.precoLivre||'')}" placeholder="opcional" onchange="DB.buffet.precoLivre=this.value;save();viewBuffet()"></label>
        </div>
      </div>
      ${sel?`<div class="card card-pad" style="border-color:var(--gold)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b style="font-size:13px;color:var(--gold)">Cuba selecionada</b>
          <div style="display:flex;gap:12px"><button onclick="buffetRot('${sel.id}')" style="font-size:12px;color:var(--muted)">↻ Girar</button><button onclick="buffetDelCuba('${sel.id}')" style="font-size:12px;color:var(--red)">Remover</button></div></div>
        <div class="field"><label>Prato (ficha técnica ou preparado)</label><select class="input" onchange="buffetUpdCuba('${sel.id}',{fichaId:this.value});viewBuffet()"><option value="">— selecione —</option><optgroup label="Fichas técnicas">${fichas.map(f=>`<option value="${f.id}" ${f.id===sel.fichaId?'selected':''}>${esc(f.nome)}</option>`).join('')}</optgroup>${prepsBuffet.length?`<optgroup label="Preparados">${prepsBuffet.map(p=>`<option value="${p.id}" ${p.id===sel.fichaId?'selected':''}>${esc(p.nome)}</option>`).join('')}</optgroup>`:''}</select></div>
        <div class="field"><label>Quantidade na cuba <span class="hint">Kg</span></label><input class="input" type="number" step="0.1" value="${esc(sel.pesoKg)}" placeholder="3" onchange="buffetUpdCuba('${sel.id}',{pesoKg:this.value});viewBuffet()"></div>
        ${sel.ficha?`<div style="font-size:12.5px;border-top:1px solid var(--line);padding-top:10px;display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Custo/Kg do prato</span><b>${fmtBRL(sel.ckg)}</b></div>
          <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Custo na cuba</span><b>${fmtBRL(sel.custo)}</b></div>
          <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">CMV do item</span><span class="tag ${sel.ok?'tag-green':'tag-red'}">${d.precoKg>0?pctOf(sel.cmv):'—'}</span></div>
        </div>`:'<div style="font-size:12px;color:var(--soft)">Selecione um prato para ver o custo.</div>'}
      </div>`:`<div class="card card-pad" style="font-size:12.5px;color:var(--muted)">Clique numa cuba no mapa para editá-la, ou adicione uma nova com <b>+ Cuba</b>.</div>`}
    </div>
    <div style="min-width:0">
      ${buffetLegenda('Arraste para mover · puxe o canto para mudar o tamanho')}
      <div class="bf-scroll"><div id="buffetBoard" class="bf-board" onpointerdown="buffetDeselect(event)" style="height:calc(100vh - 330px);min-height:${Math.max(520,area.h+44)}px;min-width:${area.w+32}px">
        <div class="bf-cap">Vista superior do buffet<small>${d.cubas.length} cuba${d.cubas.length===1?'':'s'}${d.totalPeso>0?' · '+fmtN(d.totalPeso,d.totalPeso%1?1:0)+' kg':''}</small></div>
        ${d.cubas.length===0?`<div class="bf-vazio"><div>Adicione cubas com <b>+ Cuba</b><br>e monte o buffet como ele é na casa</div></div>`:''}
        ${d.cubas.map(c=>cubaHTML({id:c.id,x:c.x,y:c.y,w:c.w,h:c.h,rs:1,cls:'mov '+(!c.ficha?'vazia':(d.precoKg>0?(c.ok?'ok':'alto'):''))+(c.id===buffetSel?' sel':''),attrs:`onpointerdown="buffetCubaDown(event,'${c.id}','move')"`,nome:c.ficha?bdHtml(c.ficha.nome):'cuba vazia',dica:c.ficha?c.ficha.nome:'',kg:c.ficha&&c.peso?fmtN(c.peso,c.peso%1?1:0)+' kg':'',cmv:(c.ficha&&d.precoKg>0)?pctOf(c.cmv):''})).join('')}
      </div></div>
    </div>
  </div>`:`
  ${d.comF.length===0?`<div class="card">${emptyState('Buffet vazio','Adicione cubas e selecione pratos na aba Mapa do Buffet.','buffetSub=&#39;mapa&#39;;viewBuffet()')}</div>`:`
  <div class="card"><div class="scroll-x"><table>
    <thead><tr><th>Prato</th><th>Categoria</th><th class="num">Qtd</th><th class="num">Custo/Kg</th><th class="num">Custo</th><th class="num">CMV</th></tr></thead>
    <tbody>${d.comF.map(c=>`<tr><td><b>${esc(c.ficha.nome)}</b></td><td><span class="tag tag-gray">${esc(c.ficha.cat)}</span></td><td class="num">${c.peso?fmtN(c.peso,c.peso%1?1:0)+' Kg':'—'}</td><td class="num">${fmtBRL(c.ckg)}</td><td class="num">${fmtBRL(c.custo)}</td><td class="num">${d.precoKg>0?`<span class="tag ${c.ok?'tag-green':'tag-red'}">${pctOf(c.cmv)}</span>`:'—'}</td></tr>`).join('')}</tbody>
    <tfoot><tr style="border-top:2px solid var(--navy);font-weight:700"><td colspan="4" style="padding:12px 13px">Total (${d.comF.length} itens)</td><td class="num" style="padding:12px 13px">${fmtBRL(d.totalCusto)}</td><td class="num" style="padding:12px 13px">${d.totalReceita>0?pctOf(d.cmvBuffet):'—'}</td></tr></tfoot>
  </table></div></div>`}`}`;
}
function buffetAddCuba(){DB.buffet.cubas=DB.buffet.cubas||[];const cs=DB.buffet.cubas,W=112,H=80;const bw=Math.max(420,(document.getElementById('buffetBoard')||{}).clientWidth||900);
  let x=28,y=56,achou=false;for(let r=0;r<60&&!achou;r++)for(let k=0;28+k*120+W<=bw-20;k++){const px=28+k*120,py=56+r*88;if(!cs.some(c=>px<(+c.x||0)+(+c.w||0)+4&&px+W+4>(+c.x||0)&&py<(+c.y||0)+(+c.h||0)+4&&py+H+4>(+c.y||0))){x=px;y=py;achou=true;break;}}
  cs.push({id:uid(),fichaId:'',pesoKg:'3',rot:0,x,y,w:W,h:H});
  buffetSel=DB.buffet.cubas[DB.buffet.cubas.length-1].id;save();viewBuffet();}
function buffetUpdCuba(id,patch){const c=(DB.buffet.cubas||[]).find(x=>x.id===id);if(c)Object.assign(c,patch);save();}
function buffetDelCuba(id){DB.buffet.cubas=(DB.buffet.cubas||[]).filter(x=>x.id!==id);if(buffetSel===id)buffetSel=null;save();viewBuffet();}
function buffetRot(id){const c=(DB.buffet.cubas||[]).find(x=>x.id===id);if(c){const w=+c.w||104,h=+c.h||74;c.x=Math.max(0,Math.round((+c.x||0)+(w-h)/2));c.y=Math.max(0,Math.round((+c.y||0)+(h-w)/2));c.w=h;c.h=w;c.rot=0;save();viewBuffet();}}   // girar = a cuba fica em pé (troca largura por altura), o texto continua reto
function buffetDeselect(e){if(e.target&&e.target.id==='buffetBoard'){buffetSel=null;viewBuffet();}}
function buffetCubaDown(e,id,mode){
  e.stopPropagation();e.preventDefault();buffetSel=id;
  const c=(DB.buffet.cubas||[]).find(x=>x.id===id);if(!c)return;
  const board=document.getElementById('buffetBoard');const br=board.getBoundingClientRect();
  buffetDrag={id,mode,sx:e.clientX,sy:e.clientY,ox:c.x,oy:c.y,ow:c.w,oh:c.h,bw:br.width,bh:br.height};
  window.addEventListener('pointermove',buffetCubaMove);window.addEventListener('pointerup',buffetCubaUp);
}
function buffetCubaMove(e){const d=buffetDrag;if(!d)return;const el=document.getElementById('cuba_'+d.id);if(!el)return;
  const dx=e.clientX-d.sx,dy=e.clientY-d.sy;
  const g=v=>Math.round(v/4)*4;
  if(d.mode==='move'){const x=g(Math.max(0,Math.min(d.bw-d.ow,d.ox+dx))),y=g(Math.max(0,Math.min(d.bh-d.oh,d.oy+dy)));el.style.left=x+'px';el.style.top=y+'px';d.nx=x;d.ny=y;}
  else{const w=g(Math.max(56,Math.min(d.bw-d.ox,d.ow+dx))),h=g(Math.max(44,Math.min(d.bh-d.oy,d.oh+dy)));el.style.width=w+'px';el.style.height=h+'px';d.nw=w;d.nh=h;}
}
function buffetCubaUp(){const d=buffetDrag;window.removeEventListener('pointermove',buffetCubaMove);window.removeEventListener('pointerup',buffetCubaUp);buffetDrag=null;if(!d)return;
  const c=(DB.buffet.cubas||[]).find(x=>x.id===d.id);if(c){if(d.mode==='move'&&d.nx!=null){c.x=d.nx;c.y=d.ny;}if(d.mode==='resize'&&d.nw!=null){c.w=d.nw;c.h=d.nh;}}
  save();viewBuffet();
}

/* ===================== BUFFET DO DIA (abertura, reposições, sobra e descarte; relatório por dia, semana, mês ou período) =====================
   DB.buffetDias = { 'AAAA-MM-DD': { itens:[{id,c,f,n,lv,a,r:[],v,d,ck,z,o}], pk, pl, vnd, kgV, liv, mar, pes, eq, eqF, obs } }
   Item: c = cuba do mapa (opcional) · f = ficha ou preparado · n = nome (cópia do nome da ficha, ou texto livre) · lv = prato escrito à mão
         a = abertura (kg) · r = reposições (kg de cada vez) · v = sobrou e volta para reaproveitar · d = descartado
         ck = custo por kg no dia (da ficha, ou digitado no prato escrito à mão) · z = hora em que a cuba acabou · o = observação
   Dia:  pk = preço do quilo no dia · pl = preço do livre · vnd = venda de comida em R$ (caixa, sem bebidas) · kgV = kg vendido no quilo
         liv = refeições no livre · mar = marmitas e PF · pes = clientes no total · eq = kg que a equipe comeu · eqF = comida da equipe feita à parte
   O registro do dia NÃO tem "id" de propósito: assim a mesclagem entre aparelhos desce até cada prato (os itens têm id). */
let bdData=null, bdMapaAberto=null, bdExtra={}, bdPer={tipo:'mes',ref:null,de:null,ate:null}, bdSim='';
const BD_SEM=['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];
function bdDias(){if(!DB.buffetDias||typeof DB.buffetDias!=='object'||Array.isArray(DB.buffetDias))DB.buffetDias={};return DB.buffetDias;}
function bdCurData(){return bdData||hojeISO();}
function bdIso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function bdIsoAdd(iso,n){const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return bdIso(d);}
function bdSem(iso){return BD_SEM[new Date(iso+'T12:00:00').getDay()]||'';}
function bdCurto(iso){return fmtDataBR(iso).slice(0,5);}
function bdN(v){return (v===''||v==null)?0:(+v||0);}
function bdInp(v){return (v===''||v==null)?'':nNum(v);}
function bdKg(v){v=+v||0;return (+v.toFixed(Math.abs(v)>=100?1:2)).toLocaleString('pt-BR')+' kg';}
function bdKgN(v){v=+v||0;return v>0?(+v.toFixed(v>=100?1:3)).toLocaleString('pt-BR',{maximumFractionDigits:3}):'—';}
function bdPct(v){return fmtN((+v||0)*100,1)+'%';}
function bdHtml(s){return (s==null?'':String(s)).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
/* peso digitado: aceita vírgula ou ponto e também "4x3,1" (4 travessas de 3,1 kg) */
function bdNumIn(t){t=String(t==null?'':t).trim().toLowerCase();if(!t)return '';const m=t.split(/\s*[x×*]\s*/);
  const v=m.length===2?parseNumBR(m[0])*parseNumBR(m[1]):parseNumBR(t);return Math.max(0,+(+v||0).toFixed(3));}
function bdPk(iso){const b=DB.buffet||{},base=parseFloat(b.precoVendaKg)||0,fds=parseFloat(b.precoVendaKgFds)||0,w=new Date(iso+'T12:00:00').getDay();return (fds>0&&(w===0||w===6))?fds:base;}
function bdPl(){return parseFloat((DB.buffet||{}).precoLivre)||0;}
function bdRef(it){return it&&it.f?(DB.fichas[it.f]||DB.insumos[it.f]||null):null;}
function bdNome(it){const r=bdRef(it);return r?r.nome:((it&&it.n)||'');}
function bdCuba(it){return it&&it.c?((((DB.buffet||{}).cubas)||[]).find(c=>c.id===it.c)||null):null;}
function bdCubasOrdem(){return (((DB.buffet||{}).cubas)||[]).slice().sort((a,b)=>(Math.round((a.y||0)/60)-Math.round((b.y||0)/60))||((a.x||0)-(b.x||0)));}
function bdCusto(it,r){const ck=custoPorKgItem(r);it.ck=(isFinite(ck)&&ck>0)?+ck.toFixed(4):0;}
function bdInsZero(ref){const out=[];if(!ref)return out;(ref.comps||[]).forEach(c=>{const i=DB.insumos[c&&c[0]];if(i&&(+c[1]||0)>0&&!(custoInsumoBase(i)>0)&&!out.includes(i.nome))out.push(i.nome);});return out;}
function bdItemCalc(it,pk){
  const a=bdN(it.a),reps=(it.r||[]).map(bdN).filter(x=>x>0),rep=reps.reduce((s,x)=>s+x,0),serv=a+rep,v=bdN(it.v),d=bdN(it.d),cons=serv-v-d;
  const ref=bdRef(it);let ck=(it.ck!=null&&it.ck!=='')?+it.ck:(ref?custoPorKgItem(ref):0);if(!isFinite(ck)||ck<0)ck=0;
  const cmv=(pk>0&&ck>0)?ck/pk:0;
  return {it,nome:bdNome(it),ref,cat:ref?(ref.cat||'Sem categoria'):'Sem ficha',a,rep,reps,nRep:reps.length,serv,v,d,cons,ck,cmv,temCusto:ck>0,est:!ref&&ck>0,
    p:bdN(it.p),ok:pk>0&&ck>0&&cmv<=CMV_ALVO_BUFFET,erro:cons<-0.0005,cServ:serv*ck,cDesc:d*ck,cSobra:v*ck,
    repSobra:reps.length>0&&(v+d)>=0.8*reps[reps.length-1],zerou:serv>0&&v===0&&d===0};
}
/* Leituras do dia (as mesmas dos relatórios da consultoria):
   A teórico = custo do montado ÷ (kg montado × preço do quilo) · B = custo só do que o cliente comeu ÷ venda · C real = B + descartado · D = C + almoço da equipe (ao custo médio do montado)
   Venda: a informada (caixa); senão kg no quilo × preço + livres × preço do livre; senão, se houve sobra anotada, o peso consumido × preço do quilo. */
function bdDiaCalc(iso){const dia=bdDias()[iso];if(!dia)return null;
  const pk=(+dia.pk>0)?+dia.pk:bdPk(iso),pl=(+dia.pl>0)?+dia.pl:bdPl();
  const itens=(dia.itens||[]).map(it=>bdItemCalc(it,pk));
  const T={n:0,a:0,rep:0,nRep:0,serv:0,v:0,d:0,cons:0,cServ:0,cDesc:0,cSobra:0,erros:0,comCusto:0,dentro:0,servCusto:0};
  itens.forEach(x=>{if(!x.nome&&!x.serv)return;T.n++;T.a+=x.a;T.rep+=x.rep;T.nRep+=x.nRep;T.serv+=x.serv;T.v+=x.v;T.d+=x.d;T.cons+=x.cons;T.cServ+=x.cServ;T.cDesc+=x.cDesc;T.cSobra+=x.cSobra;if(x.erro)T.erros++;
    if(x.temCusto){T.comCusto++;T.servCusto+=x.serv;if(x.ok)T.dentro++;}});
  const vnd=bdN(dia.vnd),kgV=bdN(dia.kgV),liv=bdN(dia.liv),mar=bdN(dia.mar),eq=bdN(dia.eq),eqFora=!!dia.eqF,pes=bdN(dia.pes)||(liv+mar);
  const consPos=Math.max(0,T.cons),temSobra=(T.v+T.d)>0,soQuilo=kgV>0&&!liv&&!mar&&(!(vnd>0)||(pk>0&&vnd<=kgV*pk*1.25));
  const cMedio=T.serv>0?T.cServ/T.serv:0,cEq=eq*cMedio,tira=eqFora?0:cEq;   // equipe que come do buffet já está no montado: sai de B e C e volta em D
  const cCons=Math.max(0,T.cServ-T.cSobra-T.cDesc-tira),custoDia=Math.max(0,T.cServ-T.cSobra-tira);
  let receita=0,recTipo='';
  if(vnd>0){receita=vnd;recTipo='real';}
  else if(kgV*pk+liv*pl>0){receita=kgV*pk+liv*pl;recTipo='est';}
  else if(temSobra&&pk>0&&consPos>0){receita=Math.max(0,consPos-(eqFora?0:eq))*pk;recTipo='peso';}
  const custoD=custoDia+cEq;
  return Object.assign(T,{iso,dia,pk,pl,itens,vnd,kgV,liv,mar,pes,eq,eqFora,temSobra,soQuilo,consPos,cCons,custoDia,custoD,cMedio,cEq,receita,recTipo,
    pDesc:T.serv>0?T.d/T.serv:0,
    cmvMix:(pk>0&&T.servCusto>0)?T.cServ/(pk*T.servCusto):null,
    cmvB:receita>0?cCons/receita:null,
    cmvDia:(receita>0&&custoDia>0)?custoDia/receita:null,
    cmvD:(receita>0&&eq>0)?custoD/receita:null,
    foraBalanca:soQuilo?T.cons-kgV-(eqFora?0:eq):null,
    gPessoa:pes>0?((soQuilo?kgV:Math.max(0,consPos-(eqFora?0:eq)))/pes*1000):null,
    cRef:pes>0&&custoD>0?custoD/pes:null,
    ticket:(pes>0&&receita>0&&recTipo!=='peso')?receita/pes:null});
}
/* Toda edição passa por aqui. Dia de hoje em diante acompanha o custo atual das fichas; dia passado guarda o custo de quando foi digitado. */
function bdTocar(iso){const dia=bdDias()[iso];if(!dia)return;const vivo=iso>=hojeISO();
  const pk=bdPk(iso),pl=bdPl();if(pk>0&&(vivo||!(+dia.pk>0)))dia.pk=pk;if(pl>0&&(vivo||!(+dia.pl>0)))dia.pl=pl;
  (dia.itens||[]).forEach(it=>{const r=bdRef(it);if(!r)return;if(vivo||!it.n)it.n=r.nome;if(vivo||it.ck==null||it.ck==='')bdCusto(it,r);});
  save();}
function bdNovoItem(o){return Object.assign({id:uid(),c:'',f:'',n:'',a:'',r:[],v:'',d:''},o||{});}
function bdCriar(modo,origem){const iso=bdCurData(),dias=bdDias();let itens=[];
  if(modo==='mapa')itens=bdCubasOrdem().map(c=>bdNovoItem({c:c.id,f:(DB.fichas[c.fichaId]||DB.insumos[c.fichaId])?c.fichaId:'',a:parseFloat(c.pesoKg)||''}));
  else if(modo==='copia'){const o=dias[origem];if(!o)return toast('Dia não encontrado');
    itens=bdItensCopia(o);}
  if(!itens.length)itens=[bdNovoItem()];
  dias[iso]={itens};if((DB.buffet||{}).eqFora)dias[iso].eqF=1;bdTocar(iso);viewBuffet();}
function bdApagarDia(){const iso=bdCurData();if(!bdDias()[iso])return;
  uxConfirma({titulo:'Apagar o buffet de '+fmtDataBR(iso)+'?',texto:'Saem os pratos, os pesos e o fechamento deste dia. Não dá para desfazer.',sim:'Apagar o dia',perigo:true},()=>{delete DB.buffetDias[iso];save();viewBuffet();});}
function bdIr(n){bdData=bdIsoAdd(bdCurData(),n);viewBuffet();}
function bdItem(id){const dia=bdDias()[bdCurData()];return dia?((dia.itens||[]).find(x=>x.id===id)||null):null;}
function bdAdd(){const iso=bdCurData(),dia=bdDias()[iso];if(!dia)return;dia.itens=dia.itens||[];const it=bdNovoItem();dia.itens.push(it);bdTocar(iso);viewBuffet();
  setTimeout(()=>{const r=document.querySelector('#bd_row_'+it.id+' select');if(r){r.scrollIntoView({block:'center'});r.focus();}},60);}
function bdDel(id){const iso=bdCurData(),dia=bdDias()[iso],it=bdItem(id);if(!dia||!it)return;
  if((bdNome(it)||bdN(it.a)||(it.r||[]).length)&&!confirm('Tirar "'+(bdNome(it)||'este prato')+'" do buffet deste dia?'))return;
  dia.itens=dia.itens.filter(x=>x.id!==id);bdTocar(iso);viewBuffet();}
function bdSetPrato(id,val){const it=bdItem(id);if(!it)return;
  if(val==='__livre'){it.f='';it.n='';it.lv=1;delete it.ck;bdExtra[id]=true;}
  else{it.f=val;delete it.lv;const r=bdRef(it);if(r){it.n=r.nome;bdCusto(it,r);}else{it.n='';delete it.ck;}}
  bdTocar(bdCurData());viewBuffet();
  if(val==='__livre')setTimeout(()=>{const e=document.querySelector('#bd_row_'+id+' .bd-prato input');if(e)e.focus();},60);}
function bdSetNome(id,val){const it=bdItem(id);if(!it)return;it.n=(val||'').trim();it.f='';it.lv=1;bdTocar(bdCurData());bdRefresh(id);}
function bdLista(id){const it=bdItem(id);if(!it)return;delete it.lv;delete it.ck;it.n='';it.f='';bdTocar(bdCurData());viewBuffet();}
function bdSet(id,campo,val,el){const it=bdItem(id);if(!it)return;it[campo]=bdNumIn(val);if(el)el.value=bdInp(it[campo]);bdTocar(bdCurData());bdRefresh(id);}
/* hora em que a cuba acabou, observação do prato e custo por kg do prato escrito à mão */
function bdSetExtra(id,campo,val,el){const it=bdItem(id);if(!it)return;const t=(val==null?'':String(val)).trim();
  if(campo==='ck'){if(t==='')delete it.ck;else it.ck=Math.max(0,+parseNumBR(t).toFixed(4));if(el)el.value=it.ck!=null?nNum(+(+it.ck).toFixed(2)):'';}
  else if(t)it[campo]=t;else delete it[campo];
  bdTocar(bdCurData());bdRefresh(id);}
function bdAcabou(id){const it=bdItem(id);if(!it)return;const d=new Date();it.z=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');bdExtra[id]=1;bdTocar(bdCurData());viewBuffet();}
function bdMais(id){const it=bdItem(id);const aberto=(it&&(it.z||it.o))?bdExtra[id]!==false:!!bdExtra[id];bdExtra[id]=!aberto;viewBuffet();}
function bdRepPadrao(it){const r=it.r||[],c=bdCuba(it);return bdN(r[r.length-1])||bdN(it.a)||(c?parseFloat(c.pesoKg)||0:0);}
function bdRepAdd(id){const it=bdItem(id);if(!it)return;const el=document.getElementById('bd_rep_'+id);const t=el?(el.value||'').trim():'';
  const k=t===''?bdRepPadrao(it):bdNumIn(t);if(!(k>0))return toast('Informe o peso da reposição em kg');
  it.r=(it.r||[]).concat([k]);bdTocar(bdCurData());bdRefresh(id,true);
  if(!ehMobile()){const e=document.getElementById('bd_rep_'+id);if(e)e.focus();}}   // no computador o cursor volta ao campo; no celular não, para o teclado não subir
function bdRepDel(id,i){const it=bdItem(id);if(!it||!it.r)return;it.r=it.r.filter((_,j)=>j!==i);bdTocar(bdCurData());bdRefresh(id,true);}
function bdSetDia(campo,val,el){const iso=bdCurData(),dia=bdDias()[iso];if(!dia)return;const t=(val==null?'':String(val)).trim();
  if(campo==='obs'){if(t)dia.obs=t;else delete dia.obs;}
  else if(campo==='eqF'){if(t==='1')dia.eqF=1;else delete dia.eqF;if(DB.buffet)DB.buffet.eqFora=t==='1';}   // a casa costuma repetir: o próximo dia já nasce igual
  else{if(t==='')delete dia[campo];
    else if(campo==='kgV'||campo==='eq')dia[campo]=bdNumIn(t);
    else dia[campo]=Math.max(0,+parseNumBR(t).toFixed(campo==='vnd'?2:0));
    if(el)el.value=bdInp(dia[campo]);}
  bdTocar(iso);bdRefresh();}
function bdFoco(id){const r=document.getElementById('bd_row_'+id);if(!r)return;r.scrollIntoView({block:'center',behavior:'smooth'});r.classList.add('bd-flash');setTimeout(()=>r.classList.remove('bd-flash'),1500);}
function bdAbrirDia(iso){bdData=iso;buffetSub='dia';viewBuffet();}
function bdRelDoDia(){bdPer={tipo:'dia',ref:bdCurData(),de:null,ate:null};buffetSub='hist';viewBuffet();}
/* redesenha só os números (os campos ficam como estão, para não perder o foco ao passar de um para o outro) */
function bdRefresh(id,reps){const c=bdDiaCalc(bdCurData());if(!c)return;
  if(id){const x=c.itens.find(z=>z.it.id===id);if(x){const e=document.getElementById('bd_res_'+id);if(e)e.innerHTML=bdResHTML(x);
    if(reps){const r=document.getElementById('bd_reps_'+id);if(r)r.innerHTML=bdRepsHTML(x.it);}}}
  const set=(i,h)=>{const e=document.getElementById(i);if(e)e.innerHTML=h;};
  set('bd_kpis',bdKpisHTML(c));set('bd_tot',bdTotHTML(c));set('bd_fech',bdFechHTML(c));set('bd_board',bdBoardHTML(c));}
function bdResHTML(x){
  if(!x.serv&&!x.v&&!x.d)return x.p>0?'<small>previsto '+bdKg(x.p)+'</small>':'<span style="color:var(--soft)">—</span>';
  if(x.erro)return '<b style="color:var(--red)">confira os pesos</b><small>sobra e descarte passam do que foi montado</small>';
  const rp=x.nRep?x.nRep+' reposiç'+(x.nRep===1?'ão':'ões'):'';
  return `<b>${bdKg(x.cons)}</b>${x.d>0?`<small style="color:var(--red)">descarte ${x.temCusto?fmtBRL(x.cDesc):bdKg(x.d)}</small>`:(rp?`<small>${rp}</small>`:'')}`;}
function bdRepsHTML(it){const r=it.r||[],p=bdRepPadrao(it);
  return r.map((k,i)=>`<span class="bd-chip">${nNum(k)}<button title="Tirar esta reposição" onclick="bdRepDel('${it.id}',${i})">${icoX}</button></span>`).join('')
    +`<span class="bd-add"><input class="input bd-num" id="bd_rep_${it.id}" inputmode="decimal" autocomplete="off" placeholder="${p>0?nNum(p):'kg'}" onkeydown="if(event.key==='Enter'){event.preventDefault();bdRepAdd('${it.id}')}"><button class="btn btn-ghost btn-sm" onclick="bdRepAdd('${it.id}')">+ Repor</button></span>`;}
function bdKpisHTML(c){
  const sub3=c.v>0?'sobrou '+bdKg(c.v)+' para reaproveitar':(c.gPessoa!=null?fmtN(c.gPessoa,0)+' g por cliente':'montado menos sobra e descarte');
  return `<div class="kpi"><div class="k-lbl">Pratos no buffet</div><div class="k-val">${c.n}</div><div class="k-sub" style="color:var(--soft)">${bdKg(c.a)} na abertura</div></div>
    <div class="kpi"><div class="k-lbl">Montado no dia</div><div class="k-val">${bdKg(c.serv)}</div><div class="k-sub" style="color:var(--soft)">${c.nRep} reposiç${c.nRep===1?'ão':'ões'}${c.rep>0?' ('+bdKg(c.rep)+')':''}</div></div>
    <div class="kpi"><div class="k-lbl">Consumido</div><div class="k-val">${bdKg(c.consPos)}</div><div class="k-sub" style="color:var(--soft)">${sub3}</div></div>
    <div class="kpi"><div class="k-lbl">Descartado</div><div class="k-val" style="color:${c.d>0?'var(--red)':'inherit'}">${bdKg(c.d)}</div><div class="k-sub" style="color:var(--soft)">${c.serv>0?bdPct(c.pDesc)+' do montado':'sem peso lançado'}${c.cDesc>0?' · '+fmtBRL(c.cDesc):''}</div></div>`;}
function bdTotHTML(c){
  let h=`<span>Abertura <b>${bdKg(c.a)}</b></span><span>Reposições <b>${bdKg(c.rep)}</b></span><span>Sobrou <b>${bdKg(c.v)}</b></span><span>Descartado <b style="color:${c.d>0?'var(--red)':'inherit'}">${bdKg(c.d)}</b></span><span>Consumido <b>${bdKg(c.consPos)}</b></span>${c.cServ>0?`<span>Custo do montado <b>${fmtBRL(c.cServ)}</b></span>`:''}`;
  {const pv=c.itens.reduce((s,x)=>s+(x.p||0),0);if(pv>0)h+=`<span>Previsto <b>${bdKg(pv)}</b></span>`;}
  if(c.cmvMix!=null)h+=`<span style="flex:0 0 100%;color:var(--muted)">CMV teórico do que foi montado: <b style="color:${c.cmvMix<=CMV_ALVO_BUFFET?'var(--green)':'var(--red)'}">${bdPct(c.cmvMix)}</b> a ${fmtBRL(c.pk)}/kg · ${c.dentro} de ${c.comCusto} pratos dentro da meta de 30%</span>`;
  if(c.erros)h+=`<span style="flex:0 0 100%;color:var(--red)">${c.erros} prato${c.erros===1?'':'s'} com sobra e descarte maiores que o montado. Confira os pesos.</span>`;
  return h;}
function bdRecTxt(c){return c.recTipo==='real'?'valor do caixa, informado':c.recTipo==='est'?('estimada: '+[c.kgV>0?bdKg(c.kgV)+' a '+fmtBRL(c.pk):'',c.liv>0?c.liv+' livres a '+fmtBRL(c.pl):''].filter(Boolean).join(' e ')):c.recTipo==='peso'?'estimada pelo peso consumido a '+fmtBRL(c.pk)+'/kg (informe o caixa para fechar o real)':'';}
function bdFechHTML(c){const L=[],cor=v=>v<=CMV_ALVO_BUFFET?'var(--green)':'var(--red)';
  if(c.receita>0)L.push(['Venda de comida do dia',fmtBRL(c.receita),bdRecTxt(c),'']);
  if(c.cmvB!=null&&c.cCons>0)L.push(['CMV só do que o cliente comeu',bdPct(c.cmvB),'custo de '+fmtBRL(c.cCons)+', sem sobra, descarte'+(c.eq>0&&!c.eqFora?' e equipe':''),'']);
  if(c.cmvDia!=null)L.push(['CMV real do buffet',bdPct(c.cmvDia),'o que o cliente comeu mais o descarte, '+fmtBRL(c.custoDia)+', sobre a venda',cor(c.cmvDia)]);
  if(c.cmvD!=null)L.push(['Com o almoço da equipe',bdPct(c.cmvD),bdKg(c.eq)+(c.eqFora?' feitos à parte':' tirados do buffet')+', cerca de '+fmtBRL(c.cEq),cor(c.cmvD)]);
  if(c.cmvDia!=null&&c.cmvDia>CMV_ALVO_BUFFET)L.push(['Venda para ficar em 30%',fmtBRL(c.custoDia/CMV_ALVO_BUFFET),'faltaram '+fmtBRL(c.custoDia/CMV_ALVO_BUFFET-c.receita)+(c.pk>0?', ou '+bdKg((c.custoDia/CMV_ALVO_BUFFET-c.receita)/c.pk)+' a mais no quilo':''),'']);
  if(c.cRef!=null)L.push(['Custo por refeição',fmtBRL(c.cRef),c.pes+' refeições'+(c.ticket?', ticket médio de '+fmtBRL(c.ticket):''),'']);
  if(c.gPessoa!=null)L.push(['Consumo por cliente',fmtN(c.gPessoa,0)+' g','','']);
  if(c.foraBalanca!=null)L.push(['Saiu do buffet e não passou pela balança',bdKg(c.foraBalanca),c.foraBalanca<-0.05?'vendeu mais do que saiu do buffet: confira os pesos':((c.cons>0?bdPct(c.foraBalanca/c.cons)+' do consumido':'')+(c.eq>0&&!c.eqFora?', já sem a equipe':'')),c.foraBalanca<-0.05?'var(--red)':'']);
  if(!L.length)return '<div style="font-size:12.5px;color:var(--soft)">Com a venda de comida (valor do caixa, ou kg vendido no quilo e refeições no livre), o Flow calcula o CMV real do dia, o custo por refeição e o consumo por cliente.</div>';
  return L.map(l=>`<div class="bd-linha"><span>${l[0]}</span><b${l[3]?` style="color:${l[3]}"`:''}>${l[1]}</b><small>${l[2]}</small></div>`).join('');}
function bdBoardHTML(c){buffetNormCubas();const cubas=((DB.buffet||{}).cubas)||[];if(!cubas.length)return '';
  const por={};c.itens.forEach(x=>{if(x.it.c)por[x.it.c]=x;});if(!Object.keys(por).length)return '';
  const a=buffetArea(cubas);
  return buffetLegenda('')+`<div class="bf-scroll"><div class="bf-board" style="width:${a.w+28}px;height:${a.h+28}px;min-width:100%">`
    +cubas.map(q=>{const x=por[q.id];const tem=x&&x.nome;const medido=tem&&x.temCusto&&c.pk>0;
      return cubaHTML({x:q.x,y:q.y,w:q.w,h:q.h,cls:(tem?(medido?(x.ok?'ok':'alto'):''):'fora')+(x?' toque':''),attrs:x?`onclick="bdFoco('${x.it.id}')"`:'',nome:tem?bdHtml(x.nome):'fora hoje',dica:tem?x.nome:'',
        kg:tem?nNum(+x.serv.toFixed(1))+' kg'+(x.d>0?` <b>−${nNum(+x.d.toFixed(1))}</b>`:''):'',cmv:medido?bdPct(x.cmv):''});}).join('')
    +'</div></div>';}
function buffetTabsHTML(){return abasHTML([['dia','📅 Buffet do dia'],['sem','🗓️ Semana'],['hist','📈 Relatório'],['mapa','🗺️ Mapa do Buffet'],['relatorio','📋 Itens do mapa']],buffetSub,k=>`buffetSub='${k}';viewBuffet()`,{cls:'no-print',rot:'Abas do Buffet'});}
function bdOpcoesPratos(){const fichas=Object.values(DB.fichas||{}).sort((a,b)=>a.nome.localeCompare(b.nome));
  const preps=Object.values(DB.insumos||{}).filter(i=>i.tipo==='preparado').sort((a,b)=>a.nome.localeCompare(b.nome));
  return `<option value="">— escolha o prato —</option>${fichas.length?`<optgroup label="Fichas técnicas">${fichas.map(f=>`<option value="${f.id}">${bdHtml(f.nome)}</option>`).join('')}</optgroup>`:''}${preps.length?`<optgroup label="Preparados">${preps.map(p=>`<option value="${p.id}">${bdHtml(p.nome)}</option>`).join('')}</optgroup>`:''}<option value="__livre">✎ Outro prato (escrever o nome)</option>`;}
function bdRowHTML(x,opts){const it=x.it,livre=!x.ref&&(it.lv||it.n);
  const prato=livre?`<div style="display:flex;gap:6px"><input class="input" value="${bdHtml(it.n||'')}" placeholder="Nome do prato" onchange="bdSetNome('${it.id}',this.value)"><button class="btn btn-ghost btn-sm" style="flex:0 0 auto" title="Escolher da lista de fichas" onclick="bdLista('${it.id}')">Lista</button></div>`
    :`<select class="input" onchange="bdSetPrato('${it.id}',this.value)">${x.ref?opts.replace('value="'+it.f+'"','value="'+it.f+'" selected'):opts}</select>`;
  const num=(campo,ph)=>`<input class="input bd-num" inputmode="decimal" autocomplete="off" value="${bdInp(it[campo])}" placeholder="${ph}" onchange="bdSet('${it.id}','${campo}',this.value,this)">`;
  const aberto=!!(it.z||it.o)?bdExtra[it.id]!==false:!!bdExtra[it.id];   // prato escrito à mão abre sozinho só na hora em que é criado
  const extra=aberto?`<div class="bd-extra">
      ${livre?`<label>Custo por kg <span>R$, se souber</span><input class="input bd-num" inputmode="decimal" autocomplete="off" value="${it.ck!=null&&it.ck!==''?nNum(+(+it.ck).toFixed(2)):''}" placeholder="0,00" onchange="bdSetExtra('${it.id}','ck',this.value,this)"></label>`:''}
      <label>Acabou às <span>hora em que a cuba zerou</span><span class="bd-hora"><input class="input" type="time" value="${bdHtml(it.z||'')}" onchange="bdSetExtra('${it.id}','z',this.value)"><button class="btn btn-ghost btn-sm" onclick="bdAcabou('${it.id}')">Agora</button></span></label>
      <label class="bd-extra-o">Observação <span>ex.: queimou, faltou, trocou por outro prato</span><input class="input" value="${bdHtml(it.o||'')}" placeholder="Opcional" onchange="bdSetExtra('${it.id}','o',this.value)"></label>
    </div>`:'';
  return `<div class="bd-row" id="bd_row_${it.id}">
    <div class="bd-c bd-prato"><span class="bd-l">Prato</span>${prato}</div>
    <div class="bd-c"><span class="bd-l">Abertura (kg)</span>${num('a','0')}</div>
    <div class="bd-c bd-reps"><span class="bd-l">Reposições (kg)</span><div class="bd-reps-in" id="bd_reps_${it.id}">${bdRepsHTML(it)}</div></div>
    <div class="bd-c"><span class="bd-l">Sobrou (kg)</span>${num('v','0')}</div>
    <div class="bd-c"><span class="bd-l">Descartado (kg)</span>${num('d','0')}</div>
    <div class="bd-c bd-res"><span class="bd-l">Consumido</span><div id="bd_res_${it.id}">${bdResHTML(x)}</div></div>
    <button class="bd-mais${(it.z||it.o||(livre&&+it.ck>0))?' on':''}" title="${livre?'Custo por kg, hora em que acabou e observação':'Hora em que acabou e observação'}" onclick="bdMais('${it.id}')">⋯</button>
    <button class="mini-del" title="Tirar do buffet deste dia" onclick="bdDel('${it.id}')">${icoX}</button>
    ${extra}
  </div>`;}
function bdViewDia(){
  const iso=bdCurData(),dias=bdDias(),dia=dias[iso],hj=hojeISO();
  $('#topActions').innerHTML=`<button class="btn btn-ghost" onclick="bdFolhaModal()">🖨️ Folha da cozinha</button>${dia?`<button class="btn btn-primary" onclick="bdAdd()">${icoPlus} Prato</button>`:''}`;
  const nav=`<div class="bd-bar">
    <button class="bd-nav" title="Dia anterior" onclick="bdIr(-1)">‹</button>
    <input class="input" type="date" value="${iso}" onchange="if(this.value){bdData=this.value;viewBuffet()}">
    <button class="bd-nav" title="Dia seguinte" onclick="bdIr(1)">›</button>
    ${iso!==hj?`<button class="btn btn-ghost btn-sm" onclick="bdData=null;viewBuffet()">Hoje</button>`:''}
    <span class="bd-sem">${bdSem(iso)}${iso===hj?' · hoje':''}</span>
    ${dia?`<span class="bd-bar-fim"><button class="btn btn-ghost btn-sm" onclick="bdCopiarModal()">📋 Copiar cardápio</button><button class="btn btn-ghost btn-sm" onclick="bdRelDoDia()">📈 Relatório do dia</button><button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="bdApagarDia()">Apagar o dia</button></span>`:''}
  </div>`;
  if(!dia){
    const nCubas=(((DB.buffet||{}).cubas)||[]).length;
    const regs=Object.keys(dias).filter(k=>((dias[k]||{}).itens||[]).some(it=>bdNome(it))).sort();
    const sem=bdIsoAdd(iso,-7),temSem=regs.includes(sem);
    const ult=regs.filter(k=>k<iso).pop()||regs[regs.length-1];
    const bt=(cls,on,t)=>`<button class="btn ${cls}" style="justify-content:center;white-space:normal" onclick="${on}">${t}</button>`;
    $('#view').innerHTML=buffetTabsHTML()+nav+`<div class="card card-pad" style="max-width:620px">
      <div style="font-family:'Inter',system-ui,sans-serif;font-size:19px;font-weight:700;margin-bottom:4px">Buffet de ${bdSem(iso)}, ${fmtDataBR(iso)}</div>
      <div style="font-size:13px;color:var(--muted);margin-bottom:16px;line-height:1.5">Ainda não há registro neste dia. Monte os pratos do dia e depois anote a abertura, as reposições, o que sobrou e o que foi descartado.</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${nCubas?bt('btn-primary',"bdCriar('mapa')",'Usar o mapa do buffet ('+nCubas+' cuba'+(nCubas===1?'':'s')+')'):''}
        ${temSem?bt(nCubas?'btn-ghost':'btn-primary',"bdCriar('copia','"+sem+"')",'Repetir '+bdSem(sem)+' passada ('+bdCurto(sem)+')'):''}
        ${ult&&ult!==sem?bt('btn-ghost',"bdCriar('copia','"+ult+"')",'Repetir o último dia registrado ('+bdSem(ult)+', '+bdCurto(ult)+')'):''}
        ${regs.length>1?`<select class="input" onchange="if(this.value)bdCriar('copia',this.value)"><option value="">Copiar os pratos de outro dia…</option>${regs.slice().reverse().slice(0,90).map(k=>`<option value="${k}">${fmtDataBR(k)} · ${bdSem(k)}</option>`).join('')}</select>`:''}
        ${bt((nCubas||temSem)?'btn-ghost':'btn-primary',"bdCriar('branco')",'Começar em branco')}
      </div>
      ${nCubas?'':'<div style="font-size:12px;color:var(--soft);margin-top:14px;line-height:1.5">Dica: monte o mapa do buffet uma vez, na aba Mapa do Buffet, para começar cada dia com as cubas já prontas.</div>'}
    </div>`;
    return;
  }
  const c=bdDiaCalc(iso),opts=bdOpcoesPratos(),board=bdBoardHTML(c);
  const aberto=bdMapaAberto==null?!ehMobile():bdMapaAberto;
  const campo=(k,l,h,ph)=>`<div class="field" style="margin:0"><label>${l}${h?` <span class="hint">${h}</span>`:''}</label><input class="input" inputmode="decimal" autocomplete="off" value="${bdInp(dia[k])}" placeholder="${ph}" onchange="bdSetDia('${k}',this.value,this)"></div>`;
  $('#view').innerHTML=buffetTabsHTML()+nav+`
  ${kpiSecHTML(`<div class="kpi-grid bd-kpis" id="bd_kpis">${bdKpisHTML(c)}</div>`)}
  ${board?`<details class="card bd-mapa" ${aberto?'open':''} ontoggle="bdMapaAberto=this.open"><summary>Mapa do dia <span>toque numa cuba para ir até o prato</span></summary><div id="bd_board">${board}</div></details>`:''}
  <div class="card card-pad bd-pratos" style="margin-bottom:16px">
    <div class="section-head" style="margin-bottom:12px"><div><div class="ttl">Pratos do dia</div><div style="font-size:12px;color:var(--soft);margin-top:2px">Pesos em kg, sem a cuba. Reposição em branco repete o último peso. Para travessa ou unidade, digite a conta: 4x3,1.</div></div></div>
    <div class="bd-head mob-head"><span>Prato</span><span>Abertura (kg)</span><span>Reposições (kg)</span><span>Sobrou (kg)</span><span>Descartado (kg)</span><span>Consumido</span><span></span><span></span></div>
    ${c.itens.map(x=>bdRowHTML(x,opts)).join('')}
    <div class="no-print" style="padding-top:10px"><button class="btn btn-ghost btn-sm" onclick="bdAdd()">${icoPlus} Prato</button></div>
    <div class="bd-tot" id="bd_tot">${bdTotHTML(c)}</div>
  </div>
  <div class="card card-pad">
    <div class="ttl" style="font-size:15px;font-weight:600;margin-bottom:4px">Fechamento do dia <span style="font-size:11.5px;color:var(--soft);font-weight:400">opcional</span></div>
    <div style="font-size:12px;color:var(--soft);margin-bottom:12px;line-height:1.5">Preencha o que tiver. A venda de comida é o valor do caixa sem bebidas e doces; sem ela, o Flow estima pelo kg vendido e pelas refeições no livre.</div>
    <div class="bd-fech">
      ${campo('vnd','Venda de comida','R$','0,00')}
      ${campo('kgV','Kg vendido no quilo','balança','0')}
      ${campo('liv','Refeições no livre',c.pl>0?'a '+fmtBRL(c.pl):'à vontade','0')}
      ${campo('mar','Marmitas e PF','quantidade','0')}
      ${campo('pes','Clientes no total','pessoas',(c.liv+c.mar)>0?String(c.liv+c.mar):'0')}
      <div class="field" style="margin:0"><label>Equipe comeu <span class="hint">kg</span></label><div style="display:flex;gap:6px"><input class="input" style="flex:0 0 78px" inputmode="decimal" autocomplete="off" value="${bdInp(dia.eq)}" placeholder="0" onchange="bdSetDia('eq',this.value,this)"><select class="input" onchange="bdSetDia('eqF',this.value)"><option value="">do buffet</option><option value="1" ${dia.eqF?'selected':''}>feito à parte</option></select></div></div>
      <div class="field bd-obs" style="margin:0"><label>Observações</label><input class="input" value="${bdHtml(dia.obs||'')}" placeholder="Ex.: chuva, feriado, evento, faltou gás" onchange="bdSetDia('obs',this.value)"></div>
    </div>
    <div id="bd_fech" style="margin-top:14px">${bdFechHTML(c)}</div>
  </div>`;
}

/* ---------- Relatório do buffet: mesmo roteiro dos relatórios da consultoria, gerado do que o cliente preencheu ---------- */
function bdPeriodo(){const hj=hojeISO(),t=bdPer.tipo,ref=bdPer.ref||hj;
  if(t==='dia')return {de:ref,ate:ref,rot:bdSem(ref)+', '+fmtDataBR(ref),tit:fmtDataBR(ref)};
  if(t==='semana'){const w=new Date(ref+'T12:00:00').getDay(),de=bdIsoAdd(ref,-((w+6)%7)),ate=bdIsoAdd(de,6);return {de,ate,rot:'semana de '+bdCurto(de)+' a '+fmtDataBR(ate),tit:bdCurto(de)+' a '+fmtDataBR(ate)};}
  if(t==='per'){let de=bdPer.de||(hj.slice(0,8)+'01'),ate=bdPer.ate||hj;if(ate<de){const x=de;de=ate;ate=x;}return {de,ate,rot:fmtDataBR(de)+' a '+fmtDataBR(ate),tit:fmtDataBR(de)+' a '+fmtDataBR(ate)};}
  const ym=ref.slice(0,7),p=ym.split('-').map(Number),ult=new Date(p[0],p[1],0).getDate();return {de:ym+'-01',ate:ym+'-'+String(ult).padStart(2,'0'),rot:mesNomeYM(ym),tit:mesNomeYM(ym)};}
function bdPerIr(n){const t=bdPer.tipo,ref=bdPer.ref||hojeISO();
  if(t==='dia')bdPer.ref=bdIsoAdd(ref,n);else if(t==='semana')bdPer.ref=bdIsoAdd(ref,7*n);
  else if(t==='mes'){const d=new Date(ref.slice(0,7)+'-15T12:00:00');d.setMonth(d.getMonth()+n);bdPer.ref=bdIso(d);}
  viewBuffet();}
function bdSimVal(){const v=parseNumBR(bdSim);return v>0?v:0;}
function bdRel(de,ate){const dias=bdDias();
  const hj=hojeISO(),cs=Object.keys(dias).filter(k=>k>=de&&k<=ate&&k<=hj).sort().map(bdDiaCalc).filter(c=>c&&c.n>0&&c.serv>0);
  const R={de,ate,cs,nd:cs.length,um:cs.length===1};
  ['n','a','rep','nRep','serv','v','d','consPos','cServ','cDesc','cSobra','cCons','custoDia','eq','kgV','liv','mar','vnd','pes','servCusto','comCusto','dentro'].forEach(k=>{R[k]=cs.reduce((s,c)=>s+(+c[k]||0),0);});
  R.cons=R.consPos;
  const cv=cs.filter(c=>c.receita>0);R.cv=cv;R.receita=cv.reduce((s,c)=>s+c.receita,0);
  R.vB=cv.reduce((s,c)=>s+c.cCons,0);R.vC=cv.reduce((s,c)=>s+c.custoDia,0);R.vD=cv.reduce((s,c)=>s+c.custoD,0);
  R.temD=cv.some(c=>c.eq>0);R.cEq=cs.reduce((s,c)=>s+c.cEq,0);R.cEqFora=cs.reduce((s,c)=>s+(c.eqFora?c.cEq:0),0);
  R.baseA=cs.reduce((s,c)=>s+c.pk*c.servCusto,0);R.pkMed=R.servCusto>0?R.baseA/R.servCusto:(cs[0]?cs[0].pk:0);
  R.pkVaria=cs.some(c=>Math.abs(c.pk-cs[0].pk)>0.005);
  R.cmvA=R.baseA>0?R.cServ/R.baseA:null;R.cmvB=R.receita>0?R.vB/R.receita:null;R.cmvC=(R.receita>0&&R.vC>0)?R.vC/R.receita:null;R.cmvD=(R.receita>0&&R.temD)?R.vD/R.receita:null;
  R.nReal=cs.filter(c=>c.recTipo==='real').length;R.nEst=cs.filter(c=>c.recTipo==='est').length;R.nPeso=cs.filter(c=>c.recTipo==='peso').length;R.nSem=cs.filter(c=>!c.recTipo).length;
  R.pesV=cv.reduce((s,c)=>s+c.pes,0);R.cRef=R.pesV>0?cv.filter(c=>c.pes>0).reduce((s,c)=>s+c.custoD,0)/R.pesV:null;
  const cq=cs.filter(c=>c.foraBalanca!=null);R.fora=cq.length?cq.reduce((s,c)=>s+c.foraBalanca,0):null;R.foraCons=cq.reduce((s,c)=>s+c.consPos,0);
  const P={},C={};
  cs.forEach(c=>{const vistos={};c.itens.forEach(x=>{if(!x.nome)return;const k=x.ref?'f:'+x.it.f:'n:'+x.nome.trim().toLowerCase();
    const p=P[k]||(P[k]={nome:x.nome,cat:x.cat,ref:x.ref,dias:0,a:0,rep:0,nRep:0,serv:0,v:0,d:0,cons:0,cServ:0,cDesc:0,cSobra:0,est:false,repSobra:0,zerou:0,zs:[],obs:[]});
    if(!vistos[k]){vistos[k]=1;p.dias++;}
    p.a+=x.a;p.rep+=x.rep;p.nRep+=x.nRep;p.serv+=x.serv;p.v+=x.v;p.d+=x.d;p.cons+=Math.max(0,x.cons);p.cServ+=x.cServ;p.cDesc+=x.cDesc;p.cSobra+=x.cSobra;if(x.est)p.est=true;
    if(x.repSobra)p.repSobra++;if(x.zerou&&c.temSobra)p.zerou++;if(x.it.z)p.zs.push({iso:c.iso,z:x.it.z});if(x.it.o)p.obs.push({iso:c.iso,o:x.it.o});
    const g=C[x.cat]||(C[x.cat]={nome:x.cat,serv:0,cServ:0,d:0,cDesc:0});g.serv+=x.serv;g.cServ+=x.cServ;g.d+=x.d;g.cDesc+=x.cDesc;});});
  R.pratos=Object.values(P).map(p=>{p.ck=p.serv>0?p.cServ/p.serv:0;p.temCusto=p.cServ>0;p.insZero=bdInsZero(p.ref);return p;}).sort((a,b)=>(b.cServ-a.cServ)||(b.serv-a.serv));
  R.cats=Object.values(C).filter(g=>g.serv>0).sort((a,b)=>b.cServ-a.cServ);
  return R;}
function bdRelSimReceita(R,sim){return R.cv.reduce((s,c)=>s+(c.recTipo==='peso'?(c.pk>0?c.receita*sim/c.pk:0):c.receita+c.kgV*(sim-c.pk)),0);}
function bdRelLead(R){const f=[],h=bdHtml,quando=R.um?'de '+bdCurto(R.de):'do período';
  if(R.cmvC!=null){f.push(`O CMV real do buffet ${quando} ficou em <b>${bdPct(R.cmvC)}</b>, ${R.cmvC<=CMV_ALVO_BUFFET?'dentro':'acima'} da meta de 30%${R.cmvA!=null?'; pelo mapa, o teórico é '+bdPct(R.cmvA):''}.`);
    if(R.nPeso&&!R.nReal&&!R.nEst)f.push('A venda foi estimada pelo peso consumido, porque o caixa não foi informado.');
    else if(R.nSem)f.push(`${R.nSem} dia${R.nSem===1?' ficou':'s ficaram'} de fora dessa conta por não ${R.nSem===1?'ter':'terem'} venda informada.`);}
  else if(R.cmvA!=null)f.push(`Ainda não dá para fechar o CMV real ${quando}: falta a venda de comida. Pelo mapa, o CMV teórico é <b>${bdPct(R.cmvA)}</b>, com ${fmtBRL(R.cServ)} de custo em ${bdKg(R.serv)} montados.`);
  else f.push(`Foram montados ${bdKg(R.serv)} ${quando}. Falta o preço do quilo ou o custo das fichas para calcular o CMV.`);
  const top=R.pratos[0];if(top&&R.cServ>0&&top.cServ/R.cServ>=0.15)f.push(`O custo está concentrado em ${h(top.nome)} (${bdPct(top.cServ/R.cServ)} de tudo que foi montado).`);
  if(R.d>0){const md=R.pratos.slice().sort((a,b)=>b.d-a.d)[0];f.push(`O descarte somou ${bdKg(R.d)} (${bdPct(R.d/R.serv)} do montado${R.cDesc>0?', '+fmtBRL(R.cDesc):''}); o maior volume foi ${h(md.nome)}.`);}
  else if(R.v>0)f.push(`Voltaram ${bdKg(R.v)} para reaproveitar e nada foi descartado.`);
  else f.push('Nenhuma sobra ou descarte foi anotado.');
  return f.join(' ');}
function bdRelNums(R){const real=R.cmvC!=null;
  return [[bdKg(R.serv),'montado (abertura + reposição)'],[fmtBRL(R.cServ),'custo do montado'],[R.receita>0?fmtBRL(R.receita):'—',R.receita>0?('venda de comida'+(R.nReal===R.cv.length?'':' (com estimativa)')):'venda não informada'],
    [real?bdPct(R.cmvC):(R.cmvA!=null?bdPct(R.cmvA):'—'),real?'CMV real do buffet':'CMV teórico do mapa',real?R.cmvC:R.cmvA]];}
function bdRelAchados(R){const A=[],h=bdHtml,pk=R.pkMed,P=R.pratos.filter(p=>p.serv>0),lista=(arr,f)=>arr.map(f).join(', ');
  const top=P[0];
  if(top&&top.temCusto&&R.cServ>0)A.push(`<b>${h(top.nome)}:</b> ${bdPct(top.cServ/R.cServ)} do custo do que foi montado, a ${fmtBRL(top.ck)} por kg pronto.${pk>0?' Sozinho ocupa '+bdPct(top.ck/pk)+' do preço do quilo.':''} Qualquer ganho de margem começa aqui: porção, corte, rendimento real${top.rep>0?' e quanto ele pesa na reposição ('+bdKg(top.rep)+' repostos)':''}.`);
  if(pk>0){const cc=P.filter(p=>p.temCusto).sort((a,b)=>b.ck-a.ck),ac=cc.filter(p=>p.ck/pk>CMV_ALVO_BUFFET);
    if(ac.length)A.push(`<b>Acima de 30% do quilo:</b> ${lista(ac.slice(0,6),p=>h(p.nome)+' ('+bdPct(p.ck/pk)+')')}${ac.length>6?' e mais '+(ac.length-6):''}. ${cc.length-ac.length} de ${cc.length} pratos ficam dentro da meta.`);
    if(cc.length>=2){const caro=cc[0],bar=cc[cc.length-1];A.push(`<b>Margem por quilo:</b> ${caro.ck>pk?'cada kg de '+h(caro.nome)+' custa '+fmtBRL(caro.ck-pk)+' a mais do que o preço do quilo':'cada kg de '+h(caro.nome)+' vendido no quilo deixa '+fmtBRL(pk-caro.ck)+' de margem bruta'}, contra ${fmtBRL(pk-bar.ck)} de margem em ${h(bar.nome)}.`);}}
  if(R.cats.length>=2&&R.cServ>0){const porPeso=R.cats.slice().sort((a,b)=>b.serv-a.serv)[0],porCusto=R.cats[0];
    if(porPeso!==porCusto)A.push(`<b>Peso e custo:</b> ${h(porPeso.nome)} é ${bdPct(porPeso.serv/R.serv)} do peso montado e só ${bdPct(porPeso.cServ/R.cServ)} do custo; ${h(porCusto.nome)} é ${bdPct(porCusto.serv/R.serv)} do peso e ${bdPct(porCusto.cServ/R.cServ)} do custo.`);}
  const dd=P.filter(p=>p.d>0);
  if(dd.length){const porKg=dd.slice().sort((a,b)=>b.d-a.d)[0],porRS=dd.slice().sort((a,b)=>b.cDesc-a.cDesc)[0];
    A.push(`<b>Descarte:</b> ${h(porKg.nome)} foi o maior volume, ${bdKg(porKg.d)} (${bdPct(porKg.d/porKg.serv)} do que foi montado dele)${porRS!==porKg&&porRS.cDesc>0?'; em dinheiro, o maior foi '+h(porRS.nome)+', '+fmtBRL(porRS.cDesc):(porKg.cDesc>0?', '+fmtBRL(porKg.cDesc):'')}.`);}
  const ss=P.filter(p=>p.serv>=1&&(p.v+p.d)/p.serv>=0.3).sort((a,b)=>(b.v+b.d)/b.serv-(a.v+a.d)/a.serv);
  if(ss.length)A.push(`<b>Sobrou 30% ou mais:</b> ${lista(ss.slice(0,6),p=>h(p.nome)+' ('+bdPct((p.v+p.d)/p.serv)+')')}. É o principal ajuste de produção: abrir com menos e repor em levas menores.`);
  const rs=P.filter(p=>p.repSobra>0).sort((a,b)=>b.repSobra-a.repSobra);
  if(rs.length)A.push(`<b>Reposição que virou sobra:</b> ${lista(rs.slice(0,6),p=>h(p.nome)+(R.um?'':' ('+p.repSobra+' dia'+(p.repSobra===1?'':'s')+')'))}. A última reposição foi quase do tamanho do que sobrou.`);
  const zs=P.filter(p=>p.zs.length);
  if(zs.length)A.push(`<b>Acabou antes do fim:</b> ${lista(zs.slice(0,6),p=>h(p.nome)+' ('+p.zs.slice(0,4).map(z=>(R.um?'':bdCurto(z.iso)+' ')+'às '+h(z.z).replace(':','h')).join(', ')+')')}. Pode ter faltado na pista.`);
  else{const zz=P.filter(p=>p.zerou>0&&p.temCusto).sort((a,b)=>b.ck-a.ck);
    if(zz.length)A.push(`<b>Zeraram sem sobra:</b> ${lista(zz.slice(0,5),p=>h(p.nome))}. Sem o horário não dá para saber se faltou: vale marcar a hora em que a cuba acaba.`);}
  if(R.eq>0)A.push(`<b>Almoço da equipe:</b> ${bdKg(R.eq)}${R.serv>0?' ('+bdPct(R.eq/R.serv)+' do montado)':''}, cerca de ${fmtBRL(R.cEq)} ao custo médio da comida montada. É a diferença entre as leituras C e D.`);
  if(R.fora!=null&&R.foraCons>0&&R.fora/R.foraCons>0.05)A.push(`<b>Fora da balança:</b> ${bdKg(R.fora)} saíram das cubas e não passaram pela balança (${bdPct(R.fora/R.foraCons)} do consumido nos dias só de quilo). Entram aqui prova da cozinha, prato não pesado e erro de pesagem.`);
  const dc=R.cs.filter(c=>c.cmvDia!=null);
  if(dc.length>=2){const o=dc.slice().sort((a,b)=>b.cmvDia-a.cmvDia);A.push(`<b>Dias:</b> o maior CMV real foi em ${bdCurto(o[0].iso)} (${bdPct(o[0].cmvDia)}) e o menor em ${bdCurto(o[o.length-1].iso)} (${bdPct(o[o.length-1].cmvDia)}).`);}
  return A;}
function bdRelPend(R){const L=[],h=bdHtml,datas=a=>a.length>6?a.slice(0,6).map(bdCurto).join(', ')+' e mais '+(a.length-6):a.map(bdCurto).join(', '),em=a=>R.um?'':' em '+datas(a);
  if(!(R.pkMed>0))L.push(['Definir o preço do quilo no Mapa do Buffet','Sem ele não há CMV por prato nem teórico']);
  const sv=R.cs.filter(c=>!c.recTipo).map(c=>c.iso);if(sv.length)L.push(['Venda de comida'+em(sv)+': valor do caixa sem bebidas, ou kg vendido e refeições','Sem venda não existe CMV real, só custo de produção']);
  const sp=R.cs.filter(c=>c.recTipo==='peso').map(c=>c.iso);if(sp.length)L.push(['Valor de comida no caixa'+em(sp),'Troca a venda estimada pelo peso pela venda real']);
  const se=R.cs.filter(c=>c.recTipo==='est').map(c=>c.iso);if(se.length)L.push(['Valor de comida no caixa'+em(se),'Troca a estimativa (kg e livres pelo preço) pela venda real, com PF e marmita']);
  const sc=R.pratos.filter(p=>p.serv>0&&!p.temCusto);if(sc.length)L.push(['Ficha técnica ou custo por kg de: '+sc.slice(0,8).map(p=>h(p.nome)).join(', ')+(sc.length>8?' e mais '+(sc.length-8):''),'Hoje entram a R$ 0,00: '+bdKg(sc.reduce((s,p)=>s+p.serv,0))+' sem custo no relatório']);
  const iz={};R.pratos.forEach(p=>p.insZero.forEach(n=>{(iz[n]=iz[n]||[]).push(p.nome);}));const izk=Object.keys(iz);
  if(izk.length)L.push(['Preço de compra de: '+izk.slice(0,8).map(n=>h(n)+' ('+h(iz[n][0])+(iz[n].length>1?' e mais '+(iz[n].length-1):'')+')').join(', ')+(izk.length>8?' e mais '+(izk.length-8):''),'A ficha calcula esse ingrediente a R$ 0,00 e o custo sai menor do que é']);
  const es=R.pratos.filter(p=>p.est);if(es.length)L.push(['Ficha técnica de: '+es.slice(0,8).map(p=>h(p.nome)).join(', '),'O custo por kg foi digitado à mão (estimativa)']);
  const ss=R.cs.filter(c=>!c.temSobra).map(c=>c.iso);if(ss.length)L.push(['Sobra e descarte de cada cuba'+em(ss),'Se nada sobrou, tudo certo; se não foi pesado, o consumido fica igual ao montado']);
  const er=R.cs.filter(c=>c.erros>0).map(c=>c.iso);if(er.length)L.push(['Conferir os pesos'+em(er),'Há prato com sobra e descarte maiores que o montado']);
  if(!(R.eq>0))L.push(['Peso do almoço da equipe','Separa o consumo interno da venda']);
  if(R.pratos.some(p=>p.zerou>0)&&!R.pratos.some(p=>p.zs.length))L.push(['Hora em que cada cuba acaba','Mostra se faltou comida na pista']);
  return L;}
/* seções do relatório: cada uma com título, tabela (opcional), lista (opcional) e nota (opcional). Servem para a tela e para o PDF. */
function bdRelSecs(R,sim){const S=[],h=bdHtml,pk=R.pkMed,um=R.um,brl=v=>v>0?fmtBRL(v):'—';
  const bdKgN=v=>(+v||0)>0?fmtN(+v,um?3:1):'—';   // (sombra de propósito: dentro do relatório o peso tem casas fixas)
  const cm=(ck,p)=>!(p>0&&ck>0)?'—':`<span${ck/p>CMV_ALVO_BUFFET?' style="color:var(--red);font-weight:700"':''}>${bdPct(ck/p)}</span>`;
  const cv=v=>v==null?'—':`<span${v>CMV_ALVO_BUFFET?' style="color:var(--red);font-weight:700"':''}>${bdPct(v)}</span>`;
  const pkTxt=R.pkVaria?'ao preço do quilo de cada dia':'a '+fmtBRL(pk)+' o quilo';
  // 1. Resultado
  {const recS=sim?bdRelSimReceita(R,sim):0,simA=sim&&R.servCusto>0?R.cServ/(sim*R.servCusto):null;
    const ln=(t,custo,base,cmv,cmvS,b)=>`<tr${b?' style="font-weight:700"':''}><td>${t}</td><td class="num">${brl(custo)}</td><td class="num">${brl(base)}</td><td class="num">${cv(cmv)}</td>${sim?`<td class="num">${cv(cmvS)}</td>`:''}</tr>`;
    let tb=`<table><thead><tr><th>Leitura</th><th class="num">Custo</th><th class="num">Venda</th><th class="num">CMV</th>${sim?`<th class="num">Quilo a ${fmtBRL(sim)}</th>`:''}</tr></thead><tbody>`
      +ln('A · Teórico do mapa (tudo que foi montado, vendido '+pkTxt+')',R.cServ,R.baseA,R.cmvA,simA)
      +ln('B · Só o que o cliente comeu (montado menos sobra, descarte'+(R.temD?' e equipe':'')+')',R.vB,R.receita,R.cmvB,recS>0?R.vB/recS:null)
      +ln('C · CMV real do buffet (o que o cliente comeu mais o descarte)',R.vC,R.receita,R.cmvC,recS>0?R.vC/recS:null,true)
      +(R.temD?ln('D · Com o almoço da equipe',R.vD,R.receita,R.cmvD,recS>0?R.vD/recS:null):'')
      +'</tbody></table>';
    const n=[];
    if(R.receita>0){const o=[];if(R.nReal)o.push(R.nReal+' dia'+(R.nReal===1?'':'s')+' com o valor do caixa');if(R.nEst)o.push(R.nEst+' com venda estimada pelo kg vendido e pelas refeições no livre');if(R.nPeso)o.push(R.nPeso+' com venda estimada pelo peso consumido');
      n.push('Venda de comida: '+(um?(R.nReal?'valor do caixa informado.':R.nEst?'estimada pelo kg vendido e pelas refeições no livre, ao preço cadastrado.':'estimada pelo peso consumido, ao preço do quilo.'):o.join('; ')+'.')+(R.nSem?' '+R.nSem+' dia'+(R.nSem===1?'':'s')+' sem venda '+(R.nSem===1?'fica':'ficam')+' fora das leituras B, C e D.':''));
      if(R.cmvC!=null&&R.cmvC>CMV_ALVO_BUFFET){const meta=R.vC/CMV_ALVO_BUFFET;n.push('Para ficar em 30%, a venda de comida precisava ser de '+fmtBRL(meta)+': '+fmtBRL(meta-R.receita)+' a mais'+(pk>0?', ou '+bdKg((meta-R.receita)/pk)+' no quilo':'')+'.');}
      if(R.cRef!=null)n.push('Custo por refeição: '+fmtBRL(R.cRef)+' ('+fmtN(R.pesV,0)+' refeições nos dias com venda).');
      if(sim)n.push('Simulação: só o que é vendido por quilo muda de preço; livre, PF e marmita ficam como estão.');}
    else n.push('Sem venda informada, só a leitura A (teórica) fecha. Informe no fechamento do dia o valor de comida do caixa, ou o kg vendido e as refeições.');
    if(R.v>0)n.push('A sobra que voltou ('+bdKg(R.v)+', '+fmtBRL(R.cSobra)+') foi tirada do custo, porque vai ser vendida em outro dia.');
    S.push({t:um?'Resultado do dia':'Resultado do período',tb,nota:n.join(' ')});}
  // 2. Mapa por prato
  {const P=R.pratos.filter(p=>p.serv>0),nC=P.filter(p=>p.temCusto).length,nD=pk>0?P.filter(p=>p.temCusto&&p.ck/pk<=CMV_ALVO_BUFFET).length:0;
    const tb=`<table><thead><tr><th>Prato</th>${um?'':'<th class="num">Dias</th>'}<th class="num">Abertura</th><th class="num">Reposição</th><th class="num">Montado</th><th class="num">Sobrou</th><th class="num">Descarte</th><th class="num">R$/kg</th><th class="num">Custo</th><th class="num">% custo</th><th class="num">CMV${R.pkVaria?' no quilo':' a '+fmtN(pk,2)}</th>${sim?`<th class="num">CMV a ${fmtN(sim,2)}</th>`:''}</tr></thead>
      <tbody>${P.map(p=>`<tr><td><b>${h(p.nome)}</b>${p.est?' <small style="color:var(--gold);font-weight:700;white-space:nowrap">est.</small>':''}${!p.temCusto?' <small style="color:var(--red)">sem custo</small>':''}</td>${um?'':`<td class="num">${p.dias}</td>`}<td class="num">${bdKgN(p.a)}</td><td class="num">${bdKgN(p.rep)}</td><td class="num"><b>${bdKgN(p.serv)}</b></td><td class="num">${bdKgN(p.v)}</td><td class="num"${p.d>0?' style="color:var(--red)"':''}>${bdKgN(p.d)}</td><td class="num">${p.temCusto?fmtBRL(p.ck):'—'}</td><td class="num">${brl(p.cServ)}</td><td class="num">${R.cServ>0&&p.cServ>0?bdPct(p.cServ/R.cServ):'—'}</td><td class="num">${cm(p.ck,pk)}</td>${sim?`<td class="num">${cm(p.ck,sim)}</td>`:''}</tr>`).join('')}</tbody>
      <tfoot><tr style="font-weight:700"><td>Total</td>${um?'':`<td class="num">${R.nd}</td>`}<td class="num">${bdKgN(R.a)}</td><td class="num">${bdKgN(R.rep)}</td><td class="num">${bdKgN(R.serv)}</td><td class="num">${bdKgN(R.v)}</td><td class="num">${bdKgN(R.d)}</td><td class="num">${R.servCusto>0?fmtBRL(R.cServ/R.servCusto):'—'}</td><td class="num">${brl(R.cServ)}</td><td class="num">${R.cServ>0?'100%':'—'}</td><td class="num">${cv(R.cmvA)}</td>${sim?`<td class="num">${R.servCusto>0?cv(R.cServ/(sim*R.servCusto)):'—'}</td>`:''}</tr></tfoot></table>`;
    S.push({t:um?'Mapa do dia por prato':'Mapa do período por prato',tb,nota:'Pesos em kg. Montado é a abertura mais as reposições. CMV do prato é o custo do quilo pronto sobre o preço do quilo'+(pk>0?'; dentro de 30%: '+nD+' de '+nC+' pratos com custo':'')+'.'+(P.some(p=>p.est)?' est. = custo por kg digitado à mão, sem ficha técnica.':'')+(um?'':' Nos dias somados, o R$/kg é a média ponderada pelo peso.')});}
  // 3. Sobra e descarte
  {const P=R.pratos.filter(p=>p.v+p.d>0).sort((a,b)=>(b.cDesc-a.cDesc)||(b.d-a.d)||(b.v-a.v));
    if(P.length){const ob=P.some(p=>p.obs.length);
      const tb=`<table><thead><tr><th>Prato</th><th class="num">Montado</th><th class="num">Voltou</th><th class="num">Descarte</th><th class="num">% do prato</th><th class="num">Custo do descarte</th>${ob?'<th>Observação</th>':''}</tr></thead>
        <tbody>${P.map(p=>`<tr><td><b>${h(p.nome)}</b></td><td class="num">${bdKgN(p.serv)}</td><td class="num">${bdKgN(p.v)}</td><td class="num"${p.d>0?' style="color:var(--red)"':''}>${bdKgN(p.d)}</td><td class="num">${p.serv>0?bdPct((p.v+p.d)/p.serv):'—'}</td><td class="num">${brl(p.cDesc)}</td>${ob?`<td>${p.obs.slice(0,3).map(o=>(um?'':bdCurto(o.iso)+': ')+h(o.o)).join('; ')}</td>`:''}</tr>`).join('')}</tbody>
        <tfoot><tr style="font-weight:700"><td>Total do buffet</td><td class="num">${bdKgN(R.serv)}</td><td class="num">${bdKgN(R.v)}</td><td class="num">${bdKgN(R.d)}</td><td class="num">${R.serv>0?bdPct((R.v+R.d)/R.serv):'—'}</td><td class="num">${brl(R.cDesc)}</td>${ob?'<td></td>':''}</tr></tfoot></table>`;
      S.push({t:'Sobra e descarte',tb,nota:'Descarte de '+bdPct(R.serv>0?R.d/R.serv:0)+' do peso montado'+(R.cServ>0?' e '+bdPct(R.cDesc/R.cServ)+' do custo':'')+'. % do prato soma o que voltou e o que foi descartado.'});}}
  // 4. Peso e custo por categoria
  if(R.cats.length>=2&&R.cServ>0)S.push({t:'Peso e custo por categoria',tb:`<table><thead><tr><th>Categoria</th><th class="num">Montado (kg)</th><th class="num">% do peso</th><th class="num">Custo</th><th class="num">% do custo</th><th class="num">R$/kg</th><th class="num">Descarte (kg)</th></tr></thead><tbody>${R.cats.map(g=>`<tr><td><b>${h(g.nome)}</b></td><td class="num">${bdKgN(g.serv)}</td><td class="num">${bdPct(g.serv/R.serv)}</td><td class="num">${brl(g.cServ)}</td><td class="num">${bdPct(g.cServ/R.cServ)}</td><td class="num">${g.cServ>0?fmtBRL(g.cServ/g.serv):'—'}</td><td class="num">${bdKgN(g.d)}</td></tr>`).join('')}</tbody></table>`,nota:'Categoria da ficha técnica de cada prato.'});
  // 5. Vendas, refeições e equipe
  {const L=[];if(R.vnd>0)L.push(['Venda de comida informada (caixa)',fmtBRL(R.vnd)]);if(R.kgV>0)L.push(['Vendido no quilo',bdKg(R.kgV)]);if(R.liv>0)L.push(['Refeições no livre',fmtN(R.liv,0)]);if(R.mar>0)L.push(['Marmitas e PF',fmtN(R.mar,0)]);
    if(R.pes>0)L.push(['Clientes no total',fmtN(R.pes,0)]);if(R.cRef!=null)L.push(['Custo por refeição',fmtBRL(R.cRef)]);if(R.pesV>0&&R.receita>0&&R.nPeso===0)L.push(['Ticket médio de comida',fmtBRL(R.receita/R.pesV)]);
    if(R.pes>0)L.push(['Consumo por cliente',fmtN(Math.max(0,R.consPos-(R.cEqFora>0?0:R.eq))/R.pes*1000,0)+' g']);
    if(R.eq>0)L.push(['Almoço da equipe',bdKg(R.eq)+', cerca de '+fmtBRL(R.cEq)]);
    if(L.length)S.push({t:'Vendas, refeições e equipe',tb:`<table><tbody>${L.map(l=>`<tr><td>${l[0]}</td><td class="num"><b>${l[1]}</b></td></tr>`).join('')}</tbody></table>`,estreita:true});}
  // 6. Dia a dia
  if(!um)S.push({t:'Dia a dia',dias:true,tb:`<table><thead><tr><th>Dia</th><th class="num">Pratos</th><th class="num">Montado</th><th class="num">Sobrou</th><th class="num">Descarte</th><th class="num">% descarte</th><th class="num">Custo real</th><th class="num">Venda</th><th class="num">CMV real</th><th class="num">Refeições</th><th class="num">Custo por refeição</th></tr></thead>
    <tbody>${R.cs.map(c=>`<tr style="cursor:pointer" onclick="bdAbrirDia('${c.iso}')"><td data-ord-v="${esc(c.iso)}" style="white-space:nowrap"><b>${bdCurto(c.iso)}</b> <span style="color:var(--soft)">${bdSem(c.iso).slice(0,3)}</span></td><td class="num">${c.n}</td><td class="num">${bdKgN(c.serv)}</td><td class="num">${bdKgN(c.v)}</td><td class="num"${c.d>0?' style="color:var(--red)"':''}>${bdKgN(c.d)}</td><td class="num">${c.serv>0&&c.d>0?bdPct(c.pDesc):'—'}</td><td class="num">${brl(c.custoDia)}</td><td class="num">${c.receita>0?fmtBRL(c.receita)+(c.recTipo!=='real'?'*':''):'—'}</td><td class="num">${cv(c.cmvDia)}</td><td class="num">${c.pes||'—'}</td><td class="num">${c.cRef!=null?fmtBRL(c.cRef):'—'}</td></tr>`).join('')}</tbody>
    <tfoot><tr style="font-weight:700"><td style="white-space:nowrap">Total</td><td class="num"></td><td class="num">${bdKgN(R.serv)}</td><td class="num">${bdKgN(R.v)}</td><td class="num">${bdKgN(R.d)}</td><td class="num">${R.serv>0&&R.d>0?bdPct(R.d/R.serv):'—'}</td><td class="num">${brl(R.custoDia)}</td><td class="num">${brl(R.receita)}</td><td class="num">${cv(R.cmvC)}</td><td class="num">${R.pes?fmtN(R.pes,0):'—'}</td><td class="num">${R.cRef!=null?fmtBRL(R.cRef):'—'}</td></tr></tfoot></table>`,
    nota:(R.nEst||R.nPeso)?'* venda estimada (sem o valor do caixa).':''});
  // 7 e 8. Achados e pendências
  const A=bdRelAchados(R);if(A.length)S.push({t:'Achados',lista:A});
  const Pd=bdRelPend(R);if(Pd.length)S.push({t:'Para fechar o número real',tb:`<table><thead><tr><th>O que falta</th><th>O que muda</th></tr></thead><tbody>${Pd.map(l=>`<tr><td>${l[0]}</td><td>${l[1]}</td></tr>`).join('')}</tbody></table>`});
  return S;}
function bdPerBarHTML(p){const t=bdPer.tipo,ref=bdPer.ref||hojeISO();
  const b=(k,l)=>`<button class="${t===k?'on':''}" onclick="bdPer.tipo='${k}';viewBuffet()">${l}</button>`;
  const nav=n=>`<button class="bd-nav" title="${n<0?'Anterior':'Seguinte'}" onclick="bdPerIr(${n})">${n<0?'‹':'›'}</button>`;
  let ctl='';
  if(t==='dia')ctl=nav(-1)+`<input class="input" type="date" value="${ref}" onchange="if(this.value){bdPer.ref=this.value;viewBuffet()}">`+nav(1)+`<span class="bd-sem">${bdSem(ref)}</span>`;
  else if(t==='semana')ctl=nav(-1)+`<input class="input" type="date" value="${ref}" onchange="if(this.value){bdPer.ref=this.value;viewBuffet()}">`+nav(1)+`<span class="bd-sem">${p.rot}</span>`;
  else if(t==='mes')ctl=nav(-1)+`<input class="input" type="month" value="${ref.slice(0,7)}" onchange="if(this.value){bdPer.ref=this.value+'-01';viewBuffet()}">`+nav(1);
  else ctl=`<input class="input" type="date" value="${p.de}" onchange="if(this.value){bdPer.de=this.value;viewBuffet()}"><span style="color:var(--soft);font-size:13px">a</span><input class="input" type="date" value="${p.ate}" onchange="if(this.value){bdPer.ate=this.value;viewBuffet()}">`;
  return `<div class="bd-bar"><div class="pill-filter bd-per">${b('dia','Dia')}${b('semana','Semana')}${b('mes','Mês')}${b('per','Período')}</div>${ctl}
    <label class="bd-simul">Simular o quilo a R$ <input class="input bd-num" inputmode="decimal" autocomplete="off" value="${bdHtml(bdSim)}" placeholder="opcional" onchange="bdSim=this.value;viewBuffet()"></label></div>`;}
function bdViewHist(){
  $('#topActions').innerHTML=`<button class="btn btn-primary" onclick="bdRelImprimir()">🖨️ Relatório em PDF</button>`;
  const p=bdPeriodo(),R=bdRel(p.de,p.ate),barra=bdPerBarHTML(p);
  if(!R.nd){$('#view').innerHTML=buffetTabsHTML()+barra+`<div class="card">${emptyState('Nenhum dia registrado em '+p.rot,'Registre o buffet de cada dia na aba Buffet do dia. O relatório é montado sozinho com o que for preenchido.',"bdData=null;buffetSub='dia';viewBuffet()")}</div>`;return;}
  const sim=bdSimVal(),S=bdRelSecs(R,sim),N=bdRelNums(R);
  $('#view').innerHTML=buffetTabsHTML()+barra+`
  <section class="kpi-sec" aria-label="Indicadores"><div class="kpi-sec-cab no-print"><span>Indicadores</span></div><div class="kpi-grid bd-kpis">${N.map(n=>`<div class="kpi"><div class="k-lbl">${n[1]}</div><div class="k-val"${n[2]!=null?` style="color:${n[2]<=CMV_ALVO_BUFFET?'var(--green)':'var(--red)'}"`:''}>${n[0]}</div></div>`).join('')}</div></section>
  <div class="card card-pad" style="margin-bottom:16px"><div class="bdr-kick">Leitura em uma frase · ${p.rot} · ${R.nd} dia${R.nd===1?'':'s'} com registro</div><div style="font-size:14px;line-height:1.6">${bdRelLead(R)}</div></div>
  ${S.map((s,i)=>`<div class="card" style="margin-bottom:16px${s.estreita?';max-width:560px':''}">
    <div style="padding:16px 18px 6px;font-size:15px;font-weight:600">${i+1}. ${s.t}${s.dias?' <span style="font-size:12px;color:var(--soft);font-weight:400">toque no dia para abrir o registro</span>':''}</div>
    ${s.tb?`<div class="scroll-x">${s.tb}</div>`:''}
    ${s.lista?`<ul class="bdr-list" style="padding:0 18px">${s.lista.map(a=>`<li>${a}</li>`).join('')}</ul>`:''}
    ${s.nota?`<div class="bdr-nota" style="padding:0 18px 14px">${s.nota}</div>`:'<div style="height:8px"></div>'}
  </div>`).join('')}`;
}
function bdRelImprimir(){
  if(document.querySelector('#modalRoot .modal'))return toast('Feche a janela aberta para imprimir');
  const p=bdPeriodo(),R=bdRel(p.de,p.ate);if(!R.nd)return toast('Nenhum dia registrado neste período');
  const sim=bdSimVal(),S=bdRelSecs(R,sim),N=bdRelNums(R),rest=(DB.conta&&DB.conta.restaurante)||'Restaurante',agora=new Date(),h=bdHtml;
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<div class="rel bdr"><div class="rel-head"><div><div class="rel-rest">${h(rest)}</div><div class="rel-t">CMV do Buffet · ${p.tit}</div></div>
      <div class="rel-meta"><b>${R.um?bdSem(R.de):p.rot}</b><br>${R.nd} dia${R.nd===1?'':'s'} com registro${R.pkMed>0?' · quilo a '+(R.pkVaria?'preço de cada dia':fmtBRL(R.pkMed)):''}</div></div>
    <div class="rel-body">
      <p class="bdr-lead"><span>Leitura em uma frase</span>${bdRelLead(R)}</p>
      <div class="bdr-nums">${N.map(n=>`<div><b>${n[0]}</b><span>${n[1]}</span></div>`).join('')}</div>
      ${S.map((s,i)=>`<h2 class="bdr-h">${i+1}. ${s.t}</h2>${s.tb?`<div${s.estreita?' style="max-width:56%"':''}>${s.tb}</div>`:''}${s.lista?`<ul class="bdr-list">${s.lista.map(a=>`<li>${a}</li>`).join('')}</ul>`:''}${s.nota?`<p class="bdr-nota">${s.nota}</p>`:''}`).join('')}
      <p class="bdr-nota bdr-fonte">Como o cálculo é feito: o custo de cada prato é o peso montado (abertura mais reposições) vezes o custo do quilo pronto da ficha técnica no Flow. O que voltou para reaproveitar sai do custo do dia; o que foi descartado continua nele. Fonte: pesos e vendas registrados pela casa em Buffet do dia.</p>
    </div></div>`;
  pa.innerHTML=pgWrap(pa.innerHTML,'rel');
  let maxCols=0;pa.querySelectorAll('table').forEach(t=>{const tr=t.querySelector('tr');if(tr)maxCols=Math.max(maxCols,tr.children.length);});
  document.body.classList.add('print-rel');document.body.classList.toggle('print-rel-dense',maxCols>=12);
  const fim=()=>{document.body.classList.remove('print-rel');document.body.classList.remove('print-rel-dense');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,2500);
}
/* Folha de papel para a cozinha (A4 deitado): a equipe anota à mão e depois alguém passa para o Flow */
function bdFolhaModal(){const iso=bdCurData(),dia=bdDias()[iso];
  const nDia=dia?(dia.itens||[]).filter(it=>bdNome(it)).length:0;
  const nMapa=(((DB.buffet||{}).cubas)||[]).filter(c=>DB.fichas[c.fichaId]||DB.insumos[c.fichaId]).length;
  const b=(modo,t,s,prim)=>`<button class="btn ${prim?'btn-primary':'btn-ghost'}" style="justify-content:space-between;white-space:normal;text-align:left" onclick="closeModal();bdFolha('${modo}')"><span>${t}</span><span style="font-weight:400;opacity:.75;font-size:12px">${s}</span></button>`;
  modal(`<div class="modal-head"><h3>Folha da cozinha</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13px;color:var(--muted);margin-bottom:14px;line-height:1.55">Folha em A4 deitado para deixar na cozinha. A equipe anota o peso que abre o buffet, cada reposição, o que sobrou, o que foi descartado e a hora em que a cuba acabou. Depois é só passar os números para o Flow, em Buffet do dia.</div>
    <div style="display:flex;flex-direction:column;gap:8px">
      ${nDia?b('dia','Com os pratos de '+fmtDataBR(iso),nDia+' prato'+(nDia===1?'':'s'),true):''}
      ${nMapa?b('mapa','Com os pratos do mapa do buffet',nMapa+' prato'+(nMapa===1?'':'s'),!nDia):''}
      ${b('branco','Em branco','para escrever os pratos à mão',!nDia&&!nMapa)}
    </div>
  </div>`);}
function bdFolha(modo){
  const rest=(DB.conta&&DB.conta.restaurante)||'Restaurante',iso=bdCurData();let linhas=[];
  if(modo==='dia'){const dia=bdDias()[iso];linhas=((dia&&dia.itens)||[]).filter(it=>bdNome(it)).map(it=>({n:bdNome(it),p:bdN(it.p)||bdN(it.a)}));}
  else if(modo==='mapa')linhas=bdCubasOrdem().map(c=>({c,r:DB.fichas[c.fichaId]||DB.insumos[c.fichaId]})).filter(x=>x.r).map(x=>({n:x.r.nome,p:parseFloat(x.c.pesoKg)||0}));
  const total=Math.max(18,linhas.length+4);let rows='';
  for(let i=0;i<total;i++){const l=linhas[i];rows+=`<tr><td class="bf-n">${l?bdHtml(l.n)+(l.p>0?`<small>previsto ${nNum(l.p)} kg</small>`:''):''}</td>${'<td></td>'.repeat(11)}</tr>`;}
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<div class="bf">
    <div class="bf-head"><div><div class="bf-rest">${bdHtml(rest)}</div><div class="bf-t">Controle do Buffet do Dia</div></div>
      <div class="bf-meta">${modo==='dia'?`Data: <b>${fmtDataBR(iso)}</b> (${bdSem(iso)})`:'Data: ____/____/______ &nbsp; Dia da semana: ______________'}<br>Responsável: ______________________________</div></div>
    <div class="bf-note">Pese sempre sem a cuba (desconte o peso da cuba vazia). <b>Abertura:</b> o que entra no buffet antes de abrir. <b>Reposição:</b> o peso de cada cuba que sai da cozinha, uma por coluna. <b>Sobrou:</b> o que volta e será reaproveitado. <b>Descartado:</b> o que foi para o lixo. <b>Acabou às:</b> a hora em que a cuba zerou e não foi reposta.</div>
    <table class="bf-tb">
      <colgroup><col style="width:22%"><col style="width:7%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:7.6%"><col style="width:7.6%"><col style="width:6.6%"><col></colgroup>
      <thead><tr><th rowspan="2" class="bf-l">Prato</th><th rowspan="2">Abertura (kg)</th><th colspan="6">Reposições (kg de cada vez)</th><th rowspan="2">Sobrou, volta (kg)</th><th rowspan="2">Descartado (kg)</th><th rowspan="2">Acabou às</th><th rowspan="2" class="bf-l">Observação</th></tr>
        <tr><th>1ª</th><th>2ª</th><th>3ª</th><th>4ª</th><th>5ª</th><th>6ª</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="bf-fech"><span><b>Fechamento do dia</b> (o que tiver)</span><span>Venda de comida, sem bebidas: R$ __________</span><span>Kg vendido no quilo: ________</span><span>Refeições no livre: ______</span><span>Marmitas e PF: ______</span><span>Equipe comeu (kg): ______</span></div>
  </div>`;
  pa.innerHTML=pgWrap(pa.innerHTML,'bf');document.body.classList.add('print-buffet');
  const fim=()=>{document.body.classList.remove('print-buffet');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,1500);
}

/* ---------- Copiar cardápio e programação da semana ----------
   Cada prato do dia ganha "p" = quantidade prevista (kg a preparar no dia). A semana é só outra forma de ver e editar os mesmos DB.buffetDias:
   o que é programado aqui já nasce no Buffet do dia e na folha da cozinha. Dia futuro não entra no relatório (só dia até hoje e com peso montado). */
let bdSemRef=null, bdSemPend=[], bdSemLin=[], bdSemD=[], bdSemVis=[], bdSemPrev=null;
const BD_DOW=['dom','seg','ter','qua','qui','sex','sáb'];
function bdSemKey(it){if(bdRef(it))return 'f:'+it.f;const n=bdNome(it).trim().toLowerCase();return n?'n:'+n:'';}
function bdTemPeso(it){return !!(bdN(it.a)||(it.r||[]).some(x=>bdN(x)>0)||bdN(it.v)||bdN(it.d));}
function bdTemPratos(iso){const d=bdDias()[iso];return !!(d&&(d.itens||[]).some(it=>bdNome(it)));}
function bdDiaTemFech(d){return !!(d&&(d.vnd||d.kgV||d.liv||d.mar||d.pes||d.eq||d.obs));}
function bdProxAberto(iso){const ab=diasTrabalho();let k=iso;for(let i=0;i<8;i++){k=bdIsoAdd(k,1);if(ab.includes(new Date(k+'T12:00:00').getDay()))return k;}return bdIsoAdd(iso,1);}
/* pratos de um dia prontos para nascer em outro: vão o prato, a abertura e o previsto (o previsto do dia de origem ou, se não havia, o que foi montado nele) */
function bdItensCopia(o){return ((o&&o.itens)||[]).filter(it=>bdNome(it)).map(it=>{const tem=!!bdRef(it),n=bdNovoItem({c:it.c||'',f:tem?it.f:'',n:bdNome(it),a:it.a});
  if(!tem){n.lv=1;if(+it.ck>0)n.ck=+it.ck;}
  const p=bdN(it.p)||bdItemCalc(it,0).serv;if(p>0)n.p=+p.toFixed(3);return n;});}
function bdCopiarDia(orig,dest){const dias=bdDias(),o=dias[orig];if(!o||orig===dest)return false;const novos=bdItensCopia(o);if(!novos.length)return false;
  const ant=dias[dest]||{};dias[dest]=Object.assign({},ant,{itens:novos});if(!ant.itens&&(DB.buffet||{}).eqFora)dias[dest].eqF=1;bdTocar(dest);return true;}
function bdCopiarModal(){const iso=bdCurData(),dias=bdDias(),dia=dias[iso];if(!dia)return;
  const regs=Object.keys(dias).filter(k=>k!==iso&&bdTemPratos(k)).sort().reverse().slice(0,120),prox=bdProxAberto(iso),sem=bdIsoAdd(iso,7);
  const resto=bdSemDias(iso).filter(k=>k>iso&&diasTrabalho().includes(new Date(k+'T12:00:00').getDay())&&!bdTemPratos(k));
  modal(`<div class="modal-head"><h3>Copiar cardápio</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:14px;font-weight:600;margin-bottom:4px">Levar o cardápio de ${bdCurto(iso)} para outro dia</div>
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px;line-height:1.5">Vão os pratos, a abertura e a quantidade prevista. Reposições, sobra e descarte não são copiados. Depois é só abrir o dia e trocar o que muda.</div>
    <div style="display:flex;gap:8px;margin-bottom:8px"><input class="input" type="date" id="bd_cop_para" value="${prox}"><button class="btn btn-primary" style="flex:0 0 auto" onclick="bdCopiarPara(document.getElementById('bd_cop_para').value)">Copiar</button></div>
    <div style="display:flex;flex-wrap:wrap;gap:6px">
      <button class="btn btn-ghost btn-sm" onclick="bdCopiarPara('${prox}')">${bdSem(prox)}, ${bdCurto(prox)}</button>
      <button class="btn btn-ghost btn-sm" onclick="bdCopiarPara('${sem}')">${bdSem(sem)} que vem, ${bdCurto(sem)}</button>
      ${resto.length?`<button class="btn btn-ghost btn-sm" onclick="bdCopiarResto()">Dias vazios desta semana (${resto.length})</button>`:''}
    </div>
    ${regs.length?`<div style="border-top:1px solid var(--line);margin:18px 0 14px"></div>
    <div style="font-size:14px;font-weight:600;margin-bottom:4px">Trazer para ${bdCurto(iso)} o cardápio de outro dia</div>
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px;line-height:1.5">Troca os pratos deste dia pelos do dia escolhido.</div>
    <div style="display:flex;gap:8px"><select class="input" id="bd_cop_de">${regs.map(k=>`<option value="${k}">${fmtDataBR(k)} · ${bdSem(k)}</option>`).join('')}</select><button class="btn btn-ghost" style="flex:0 0 auto" onclick="bdCopiarDe(document.getElementById('bd_cop_de').value)">Trazer</button></div>`:''}
  </div>`);}
function bdCopiarPara(dest){const iso=bdCurData();if(!dest)return toast('Escolha o dia');if(dest===iso)return toast('Escolha um dia diferente');
  if(bdTemPratos(dest)&&!confirm(bdSem(dest)+', '+fmtDataBR(dest)+', já tem pratos. Trocar pelos de '+bdCurto(iso)+'? Os pesos já lançados naquele dia são apagados.'))return;
  if(!bdCopiarDia(iso,dest))return toast('Este dia não tem pratos para copiar');
  closeModal();toast('Cardápio copiado para '+bdSem(dest)+', '+bdCurto(dest));}
function bdCopiarResto(){const iso=bdCurData();const alvo=bdSemDias(iso).filter(k=>k>iso&&diasTrabalho().includes(new Date(k+'T12:00:00').getDay())&&!bdTemPratos(k));
  let n=0;alvo.forEach(k=>{if(bdCopiarDia(iso,k))n++;});closeModal();toast(n?('Cardápio copiado para '+n+' dia'+(n===1?'':'s')+' desta semana'):'Nenhum dia vazio nesta semana');}
function bdCopiarDe(orig){const iso=bdCurData(),dia=bdDias()[iso];if(!orig)return;
  if(dia&&(dia.itens||[]).some(it=>bdNome(it)&&bdTemPeso(it))&&!confirm('Trocar os pratos de '+bdCurto(iso)+' pelos de '+bdCurto(orig)+'? Os pesos já lançados neste dia são apagados.'))return;
  if(!bdCopiarDia(orig,iso))return toast('O dia escolhido não tem pratos');
  closeModal();viewBuffet();toast('Cardápio de '+bdCurto(orig)+' trazido para este dia');}

function bdSemDias(ref){const r=ref||hojeISO(),w=new Date(r+'T12:00:00').getDay(),de=bdIsoAdd(r,-((w+6)%7));return [0,1,2,3,4,5,6].map(i=>bdIsoAdd(de,i));}
function bdSemLinhasDe(D){const dias=bdDias(),seen={},out=[];
  D.forEach(iso=>{const d=dias[iso];if(!d)return;(d.itens||[]).forEach(it=>{const k=bdSemKey(it);if(!k||seen[k])return;seen[k]=1;const r=bdRef(it);let ck=r?custoPorKgItem(r):(+it.ck||0);if(!isFinite(ck)||ck<0)ck=0;
    out.push({key:k,f:r?it.f:'',n:bdNome(it),lv:r?0:1,ck,cat:r?(r.cat||'Sem categoria'):'Sem ficha'});});});
  return out.sort((a,b)=>a.cat.localeCompare(b.cat)||a.n.localeCompare(b.n));}
function bdSemCalc(D,lin){const dias=bdDias(),hj=hojeISO(),cel={};
  const dia=D.map(iso=>({iso,pk:(iso<hj&&dias[iso]&&+dias[iso].pk>0)?+dias[iso].pk:bdPk(iso),n:0,p:0,cPrev:0,pCusto:0,serv:0,cServ:0}));
  D.forEach(iso=>{const d=dias[iso];if(!d)return;(d.itens||[]).forEach(it=>{const k=bdSemKey(it);if(!k)return;const x=bdItemCalc(it,0);
    const c=(cel[k]=cel[k]||{})[iso]||(cel[k][iso]={p:0,serv:0,cServ:0});c.p+=bdN(it.p);if(iso<=hj){c.serv+=x.serv;c.cServ+=x.cServ;}});});
  const T={n:0,p:0,cPrev:0,pCusto:0,base:0,serv:0,cServ:0},cats={};
  lin.forEach(l=>{l.tp=0;l.tc=0;if(!l.key)return;D.forEach((iso,j)=>{const c=(cel[l.key]||{})[iso];if(!c)return;const g=dia[j];g.n++;
    if(c.p>0){l.tp+=c.p;l.tc+=c.p*l.ck;g.p+=c.p;g.cPrev+=c.p*l.ck;if(l.ck>0)g.pCusto+=c.p;const q=cats[l.cat]||(cats[l.cat]={nome:l.cat,p:0,c:0});q.p+=c.p;q.c+=c.p*l.ck;}
    g.serv+=c.serv;g.cServ+=c.cServ;});});
  dia.forEach(g=>{T.p+=g.p;T.cPrev+=g.cPrev;T.pCusto+=g.pCusto;T.base+=g.pk*g.pCusto;T.serv+=g.serv;T.cServ+=g.cServ;if(g.p>0)T.n++;});
  T.cmv=T.base>0?T.cPrev/T.base:null;
  return {D,dia,cel,T,cats:Object.values(cats).sort((a,b)=>b.c-a.c)};}
/* média do que foi montado de cada prato nos 90 dias antes da semana: referência de quanto programar */
function bdSemMedias(antes){const dias=bdDias(),hj=hojeISO(),lim=bdIsoAdd(antes,-90),M={};
  Object.keys(dias).forEach(iso=>{if(iso>hj||iso>=antes||iso<lim)return;const v={};(dias[iso].itens||[]).forEach(it=>{const k=bdSemKey(it);if(!k)return;const s=bdItemCalc(it,0).serv;if(s>0)v[k]=(v[k]||0)+s;});
    Object.keys(v).forEach(k=>{const m=M[k]||(M[k]={d:0,s:0});m.d++;m.s+=v[k];});});
  return M;}
function bdSemIr(n){bdSemRef=bdIsoAdd(bdSemDias(bdSemRef)[0],7*n);bdSemPend=[];viewBuffet();}
function bdSemAdd(){const p={pend:1,id:uid(),key:'',f:'',n:'',lv:0,ck:0,cat:''};bdSemPend.push(p);viewBuffet();
  setTimeout(()=>{const e=document.querySelector('#bds_p_'+p.id+' select');if(e){e.scrollIntoView({block:'center'});e.focus();}},60);}
function bdSemPendDel(id){bdSemPend=bdSemPend.filter(p=>p.id!==id);viewBuffet();}
function bdSemEscolhe(id,val){const p=bdSemPend.find(x=>x.id===id);if(!p)return;
  if(val==='__livre'){p.lv=1;p.cat='Sem ficha';}
  else{const r=DB.fichas[val]||DB.insumos[val];if(!r)return;let ck=custoPorKgItem(r);if(!isFinite(ck)||ck<0)ck=0;p.f=val;p.key='f:'+val;p.n=r.nome;p.ck=ck;p.cat=r.cat||'Sem categoria';}
  viewBuffet();setTimeout(()=>{const e=document.querySelector('#bds_p_'+id+' input');if(e)e.focus();},60);}
function bdSemPendNome(id,val){const p=bdSemPend.find(x=>x.id===id);if(!p)return;const n=(val||'').trim();p.n=n;p.key=n?'n:'+n.toLowerCase():'';
  if(p.key&&bdSemLin.some(l=>l!==p&&l.key===p.key)){toast('Esse prato já está na semana');bdSemPend=bdSemPend.filter(x=>x!==p);}
  viewBuffet();}
function bdSemPendCusto(id,val){const p=bdSemPend.find(x=>x.id===id);if(!p)return;p.ck=Math.max(0,+parseNumBR(val).toFixed(4))||0;viewBuffet();}
function bdSemSet(i,iso,val,el){const l=bdSemLin[i];if(!l||!l.key){if(el)el.value='';return toast('Escolha o prato primeiro');}
  const dias=bdDias(),hj=hojeISO(),v=bdNumIn(val);let dia=dias[iso];
  const its=dia?(dia.itens||[]).filter(it=>bdSemKey(it)===l.key):[];
  if(!(v>0)){its.forEach(it=>{delete it.p;});
    if(dia){dia.itens=(dia.itens||[]).filter(it=>!(bdSemKey(it)===l.key&&(iso>hj||!bdTemPeso(it))));if(!dia.itens.length&&!bdDiaTemFech(dia))delete dias[iso];}
    if(el)el.value='';}
  else{if(!dia)dia=dias[iso]={itens:[]};dia.itens=dia.itens||[];let it=its[0];
    if(!it){it=bdNovoItem({f:l.f||'',n:l.n});if(l.lv){it.lv=1;if(l.ck>0)it.ck=l.ck;}dia.itens.push(it);}
    it.p=v;its.slice(1).forEach(x=>{delete x.p;});if(el)el.value=nNum(v);}
  if(dias[iso])bdTocar(iso);else save();
  bdSemRefresh();}
function bdSemLimparDia(iso){const dias=bdDias(),d=dias[iso],hj=hojeISO();if(!d)return;
  (d.itens||[]).forEach(it=>{delete it.p;});d.itens=(d.itens||[]).filter(it=>!(iso>hj||!bdTemPeso(it)));
  if(!d.itens.length&&!bdDiaTemFech(d)){delete dias[iso];save();}else bdTocar(iso);}
function bdSemDiaAcao(iso,val){if(!val)return;
  if(val==='abrir')return bdAbrirDia(iso);
  if(val==='limpar'){if(!bdDias()[iso])return;if(!confirm('Limpar o que foi programado para '+bdSem(iso)+', '+bdCurto(iso)+'? O que já tem peso lançado no dia continua.'))return;bdSemLimparDia(iso);return viewBuffet();}
  if(val.slice(0,2)==='c:'){const orig=val.slice(2);
    if(bdTemPratos(iso)&&!confirm('Trocar o cardápio de '+bdSem(iso)+', '+bdCurto(iso)+', pelo de '+bdCurto(orig)+'?'))return;
    if(!bdCopiarDia(orig,iso))toast('O dia escolhido não tem pratos');viewBuffet();}}
function bdSemCopiarAnterior(){const D=bdSemDias(bdSemRef);let n=0;D.forEach(iso=>{if(!bdTemPratos(iso)&&bdCopiarDia(bdIsoAdd(iso,-7),iso))n++;});
  viewBuffet();toast(n?('Cardápio da semana anterior copiado para '+n+' dia'+(n===1?'':'s')):'Nada para copiar: a semana anterior não tem cardápio, ou os dias desta já estão preenchidos');}
function bdSemDoMapa(){const D=bdSemDias(bdSemRef),ab=diasTrabalho(),dias=bdDias(),cubas=bdCubasOrdem().filter(c=>DB.fichas[c.fichaId]||DB.insumos[c.fichaId]);if(!cubas.length)return toast('Monte o mapa do buffet primeiro');
  let n=0;D.forEach(iso=>{if(!ab.includes(new Date(iso+'T12:00:00').getDay())||bdTemPratos(iso))return;
    const ant=dias[iso]||{};dias[iso]=Object.assign({},ant,{itens:cubas.map(c=>{const kg=parseFloat(c.pesoKg)||0;const it=bdNovoItem({c:c.id,f:c.fichaId,a:kg||''});if(kg>0)it.p=kg;return it;})});bdTocar(iso);n++;});
  viewBuffet();toast(n?('Mapa do buffet aplicado em '+n+' dia'+(n===1?'':'s')):'Os dias desta semana já têm cardápio');}
function bdSemLimpar(){const D=bdSemDias(bdSemRef);if(!D.some(k=>bdDias()[k]))return toast('Não há nada programado nesta semana');
  uxConfirma({titulo:'Limpar a semana programada?',texto:'Sai tudo o que foi programado nesta semana. O que já tem peso lançado nos dias passados continua.',sim:'Limpar a semana',perigo:true},()=>{D.forEach(bdSemLimparDia);bdSemPend=[];viewBuffet();});}
function bdSemKpisHTML(S){const T=S.T,P=bdSemPrev,dd=S.dia.filter(g=>g.cPrev>0).sort((a,b)=>b.cPrev-a.cPrev);
  const nome=g=>BD_DOW[new Date(g.iso+'T12:00:00').getDay()]+' '+bdCurto(g.iso);
  const ant=P?(P.T.cServ>0?P.T.cServ:P.T.cPrev):0,antTxt=P&&P.T.cServ>0?'custo do que foi montado':'custo previsto';
  const dif=ant>0&&T.cPrev>0?(T.cPrev-ant)/ant:null;
  return `<div class="kpi"><div class="k-lbl">Custo previsto da semana</div><div class="k-val">${fmtBRL(T.cPrev)}</div><div class="k-sub" style="color:var(--soft)">${bdKg(T.p)} em ${T.n} dia${T.n===1?'':'s'}</div></div>
    <div class="kpi"><div class="k-lbl">CMV teórico previsto</div><div class="k-val" style="color:${T.cmv==null?'inherit':(T.cmv<=CMV_ALVO_BUFFET?'var(--green)':'var(--red)')}">${T.cmv==null?'—':bdPct(T.cmv)}</div><div class="k-sub" style="color:var(--soft)">${T.pCusto>0?'custo médio de '+fmtBRL(T.cPrev/T.pCusto)+' por kg':'sem custo ou preço do quilo'}</div></div>
    <div class="kpi"><div class="k-lbl">Dia mais caro</div><div class="k-val">${dd.length?nome(dd[0]):'—'}</div><div class="k-sub" style="color:var(--soft)">${dd.length?fmtBRL(dd[0].cPrev)+(dd.length>1?' · mais barato: '+nome(dd[dd.length-1])+', '+fmtBRL(dd[dd.length-1].cPrev):''):'programe ao menos um dia'}</div></div>
    <div class="kpi"><div class="k-lbl">Semana anterior</div><div class="k-val">${ant>0?fmtBRL(ant):'—'}</div><div class="k-sub" style="color:var(--soft)">${ant>0?(antTxt+(dif!=null?' · esta semana '+bdPct(Math.abs(dif))+(dif>=0?' acima':' abaixo'):'')):'sem registro'}</div></div>`;}
function bdSemFootHTML(S){const vis=bdSemVis,T=S.T,mx=Math.max.apply(null,S.dia.map(g=>g.cPrev).concat([0]));
  const ln=(t,f,tot,cst)=>`<tr><td>${t}</td>${S.dia.map((g,j)=>vis[j]?`<td class="bds-c">${f(g)}</td>`:'').join('')}<td class="num">${tot||''}</td><td></td><td class="num">${cst||''}</td></tr>`;
  let h=ln('Pratos no dia',g=>g.n||'—')
    +ln('Previsto (kg)',g=>g.p>0?`<b>${nNum(+g.p.toFixed(1))}</b>`:'—',T.p>0?`<b>${nNum(+T.p.toFixed(1))}</b>`:'')
    +ln('Custo previsto',g=>g.cPrev>0?`<b${g.cPrev===mx&&S.dia.filter(q=>q.cPrev>0).length>1?' style="color:var(--red)"':''}>${fmtBRL(g.cPrev)}</b>`:'—','',T.cPrev>0?`<b>${fmtBRL(T.cPrev)}</b>`:'')
    +ln('Custo por kg',g=>g.pCusto>0?fmtBRL(g.cPrev/g.pCusto):'—','',T.pCusto>0?fmtBRL(T.cPrev/T.pCusto):'')
    +ln('CMV teórico',g=>(g.pCusto>0&&g.pk>0)?`<span style="font-weight:700;color:${g.cPrev/(g.pk*g.pCusto)<=CMV_ALVO_BUFFET?'var(--green)':'var(--red)'}">${bdPct(g.cPrev/(g.pk*g.pCusto))}</span>`:'—','',T.cmv!=null?`<b>${bdPct(T.cmv)}</b>`:'');
  if(T.serv>0)h+=ln('Montado de fato (kg)',g=>g.serv>0?nNum(+g.serv.toFixed(1)):'—',nNum(+T.serv.toFixed(1)))+ln('Custo do montado',g=>g.cServ>0?fmtBRL(g.cServ):'—','',T.cServ>0?fmtBRL(T.cServ):'');
  return h;}
function bdSemCatHTML(S){const T=S.T;if(S.cats.length<2||!(T.cPrev>0))return '';
  return `<div style="padding:16px 18px 6px;font-size:15px;font-weight:600">Peso e custo previstos por categoria</div><div class="scroll-x"><table><thead><tr><th>Categoria</th><th class="num">Previsto (kg)</th><th class="num">% do peso</th><th class="num">Custo</th><th class="num">% do custo</th><th class="num">R$/kg</th></tr></thead><tbody>${S.cats.map(g=>`<tr><td><b>${bdHtml(g.nome)}</b></td><td class="num">${nNum(+g.p.toFixed(1))}</td><td class="num">${bdPct(g.p/T.p)}</td><td class="num">${g.c>0?fmtBRL(g.c):'—'}</td><td class="num">${bdPct(g.c/T.cPrev)}</td><td class="num">${g.c>0?fmtBRL(g.c/g.p):'—'}</td></tr>`).join('')}</tbody></table></div><div style="height:8px"></div>`;}
/* redesenha só totais e indicadores: os campos ficam como estão, para digitar a semana inteira com Tab sem perder o foco */
function bdSemRefresh(){const S=bdSemCalc(bdSemD,bdSemLin),set=(i,h)=>{const e=document.getElementById(i);if(e)e.innerHTML=h;};
  bdSemLin.forEach((l,i)=>{set('bds_rt_'+i,l.tp>0?`<b>${nNum(+l.tp.toFixed(1))}</b>`:'—');set('bds_rc_'+i,l.tc>0?fmtBRL(l.tc):'—');});
  set('bds_kpis',bdSemKpisHTML(S));set('bds_foot',bdSemFootHTML(S));set('bds_cat',bdSemCatHTML(S));}
function bdViewSem(){
  const D=bdSemDias(bdSemRef),hj=hojeISO(),ab=diasTrabalho(),h=bdHtml;
  $('#topActions').innerHTML=`<button class="btn btn-ghost" onclick="bdSemImprimir()">🖨️ Cardápio para a cozinha</button><button class="btn btn-primary" onclick="bdSemAdd()">${icoPlus} Prato</button>`;
  let lin=bdSemLinhasDe(D);const tem={};lin.forEach(l=>{tem[l.key]=1;});
  bdSemPend=bdSemPend.filter(p=>!(p.key&&tem[p.key]));lin=lin.concat(bdSemPend);bdSemLin=lin;bdSemD=D;
  const S=bdSemCalc(D,lin),M=bdSemMedias(D[0]);
  {const Dp=D.map(k=>bdIsoAdd(k,-7));bdSemPrev=bdSemCalc(Dp,bdSemLinhasDe(Dp));if(!(bdSemPrev.T.cPrev>0||bdSemPrev.T.cServ>0))bdSemPrev=null;}
  const vis=D.map((iso,j)=>ab.includes(new Date(iso+'T12:00:00').getDay())||S.dia[j].n>0);bdSemVis=vis;
  const estaSem=D.includes(hj),antTem=D.some(k=>bdTemPratos(bdIsoAdd(k,-7)));
  const barra=`<div class="bd-bar">
    <button class="bd-nav" title="Semana anterior" onclick="bdSemIr(-1)">‹</button>
    <input class="input" type="date" value="${D[0]}" onchange="if(this.value){bdSemRef=this.value;bdSemPend=[];viewBuffet()}">
    <button class="bd-nav" title="Semana seguinte" onclick="bdSemIr(1)">›</button>
    ${estaSem?'':`<button class="btn btn-ghost btn-sm" onclick="bdSemRef=null;bdSemPend=[];viewBuffet()">Esta semana</button>`}
    <span class="bd-sem">semana de ${bdCurto(D[0])} a ${fmtDataBR(D[6])}${estaSem?' · atual':''}</span>
    <span class="bd-bar-fim no-print">${antTem?`<button class="btn btn-ghost btn-sm" onclick="bdSemCopiarAnterior()">Copiar a semana anterior</button>`:''}${lin.some(l=>l.key)?`<button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="bdSemLimpar()">Limpar a semana</button>`:''}</span>
  </div>`;
  if(!lin.length){const nCubas=(((DB.buffet||{}).cubas)||[]).filter(c=>DB.fichas[c.fichaId]||DB.insumos[c.fichaId]).length;
    const bt=(cls,on,t)=>`<button class="btn ${cls}" style="justify-content:center;white-space:normal" onclick="${on}">${t}</button>`;
    $('#view').innerHTML=buffetTabsHTML()+barra+`<div class="card card-pad" style="max-width:620px">
      <div style="font-family:'Inter',system-ui,sans-serif;font-size:19px;font-weight:700;margin-bottom:4px">Programar a semana</div>
      <div style="font-size:13px;color:var(--muted);margin-bottom:16px;line-height:1.55">Monte o cardápio de cada dia com a quantidade a preparar. O Flow mostra o custo previsto por dia e da semana, compara com a semana anterior e imprime o cardápio para a cozinha. O que for programado aqui já aparece no Buffet do dia.</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${antTem?bt('btn-primary','bdSemCopiarAnterior()','Copiar o cardápio da semana anterior'):''}
        ${nCubas?bt(antTem?'btn-ghost':'btn-primary','bdSemDoMapa()','Começar pelo mapa do buffet ('+nCubas+' prato'+(nCubas===1?'':'s')+' em cada dia de funcionamento)'):''}
        ${bt((antTem||nCubas)?'btn-ghost':'btn-primary','bdSemAdd()','Começar em branco, prato por prato')}
      </div></div>`;
    return;}
  const dataDia=k=>fmtDataBR(k).slice(0,5);
  const opts=lin.some(l=>l.pend&&!l.key&&!l.lv)?(()=>{const fichas=Object.values(DB.fichas||{}).filter(f=>!tem['f:'+f.id]).sort((a,b)=>a.nome.localeCompare(b.nome)),preps=Object.values(DB.insumos||{}).filter(i=>i.tipo==='preparado'&&!tem['f:'+i.id]).sort((a,b)=>a.nome.localeCompare(b.nome));
    return `<option value="">— escolha o prato —</option>${fichas.length?`<optgroup label="Fichas técnicas">${fichas.map(f=>`<option value="${f.id}">${h(f.nome)}</option>`).join('')}</optgroup>`:''}${preps.length?`<optgroup label="Preparados">${preps.map(p=>`<option value="${p.id}">${h(p.nome)}</option>`).join('')}</optgroup>`:''}<option value="__livre">✎ Outro prato (escrever o nome)</option>`;})():'';
  const th=D.map((iso,j)=>{if(!vis[j])return '';const w=new Date(iso+'T12:00:00').getDay(),ant=bdIsoAdd(iso,-7);
    const outros=D.filter(k=>k!==iso&&bdTemPratos(k));
    return `<th class="bds-d${iso===hj?' on':''}${ab.includes(w)?'':' off'}"><div>${BD_DOW[w]} ${dataDia(iso)}</div><select class="bds-ac no-print" title="Ações do dia" onchange="const v=this.value;this.value='';bdSemDiaAcao('${iso}',v)"><option value="">ações</option><option value="abrir">Abrir o dia</option>${(outros.length||bdTemPratos(ant))?`<optgroup label="Copiar o cardápio de">${outros.map(k=>`<option value="c:${k}">${BD_DOW[new Date(k+'T12:00:00').getDay()]} ${dataDia(k)}</option>`).join('')}${bdTemPratos(ant)?`<option value="c:${ant}">${BD_DOW[w]} passada, ${dataDia(ant)}</option>`:''}</optgroup>`:''}<option value="limpar">Limpar o programado</option></select></th>`;}).join('');
  const linhas=lin.map((l,i)=>{const m=l.key&&M[l.key];
    let nome;
    if(l.pend&&!l.key&&!l.lv)nome=`<div style="display:flex;gap:6px" id="bds_p_${l.id}"><select class="input" onchange="bdSemEscolhe('${l.id}',this.value)">${opts}</select><button class="mini-del" title="Tirar esta linha" onclick="bdSemPendDel('${l.id}')">${icoX}</button></div>`;
    else if(l.pend&&l.lv)nome=`<div style="display:flex;gap:6px" id="bds_p_${l.id}"><input class="input" value="${h(l.n)}" placeholder="Nome do prato" onchange="bdSemPendNome('${l.id}',this.value)"><input class="input bd-num" style="flex:0 0 84px" inputmode="decimal" value="${l.ck>0?nNum(+l.ck.toFixed(2)):''}" placeholder="R$/kg" title="Custo por kg, se souber" onchange="bdSemPendCusto('${l.id}',this.value)"><button class="mini-del" title="Tirar esta linha" onclick="bdSemPendDel('${l.id}')">${icoX}</button></div>`;
    else nome=`<b>${h(l.n)}</b><small>${h(l.cat)}${m?' · média de '+nNum(+(m.s/m.d).toFixed(1))+' kg por dia':''}${l.pend?' · digite a quantidade em algum dia':''}</small>`;
    return `<tr><td class="bds-n">${nome}</td>${D.map((iso,j)=>{if(!vis[j])return '';const c=l.key?(S.cel[l.key]||{})[iso]:null;
      return `<td class="bds-c"><input class="input bd-num bds-in" inputmode="decimal" autocomplete="off" value="${c&&c.p>0?nNum(c.p):''}" ${l.key?'':'disabled'} onchange="bdSemSet(${i},'${iso}',this.value,this)">${c&&c.serv>0?`<small${c.p>0&&Math.abs(c.serv-c.p)/c.p>0.2?' style="color:var(--red)"':''}>fez ${nNum(+c.serv.toFixed(1))}</small>`:''}</td>`;}).join('')}
      <td class="num" id="bds_rt_${i}">${l.tp>0?`<b>${nNum(+l.tp.toFixed(1))}</b>`:'—'}</td><td class="num">${l.ck>0?fmtBRL(l.ck):'<span style="color:var(--red)">sem custo</span>'}</td><td class="num" id="bds_rc_${i}">${l.tc>0?fmtBRL(l.tc):'—'}</td></tr>`;}).join('');
  $('#view').innerHTML=buffetTabsHTML()+barra+`
  ${kpiSecHTML(`<div class="kpi-grid bd-kpis" id="bds_kpis">${bdSemKpisHTML(S)}</div>`)}
  <div class="card" style="margin-bottom:16px">
    <div style="padding:16px 18px 6px"><div style="font-size:15px;font-weight:600">Cardápio da semana</div><div style="font-size:12px;color:var(--soft);margin-top:2px;line-height:1.5">Digite quantos kg de cada prato vão ser preparados em cada dia; em branco, o prato não entra naquele dia. O custo vem da ficha técnica. O que for programado aqui já aparece no Buffet do dia e na folha da cozinha.</div></div>
    <div class="scroll-x"><table class="bds-tb">
      <thead><tr><th>Prato</th>${th}<th class="num">Semana (kg)</th><th class="num">R$/kg</th><th class="num">Custo</th></tr></thead>
      <tbody>${linhas}</tbody>
      <tfoot id="bds_foot">${bdSemFootHTML(S)}</tfoot>
    </table></div>
    <div class="no-print" style="padding:12px 18px 16px"><button class="btn btn-ghost btn-sm" onclick="bdSemAdd()">${icoPlus} Prato</button></div>
  </div>
  <div class="card" id="bds_cat">${bdSemCatHTML(S)}</div>`;
}
/* cardápio da semana para a cozinha (A4 deitado, sem custos): prato por dia, em kg a preparar */
function bdSemImprimir(){
  if(document.querySelector('#modalRoot .modal'))return toast('Feche a janela aberta para imprimir');
  const D=bdSemDias(bdSemRef),lin=bdSemLinhasDe(D),S=bdSemCalc(D,lin),ab=diasTrabalho(),h=bdHtml,rest=(DB.conta&&DB.conta.restaurante)||'Restaurante';
  const L=lin.filter(l=>l.tp>0);if(!L.length)return toast('Programe ao menos um prato com quantidade para imprimir');
  const vis=D.map((iso,j)=>S.dia[j].p>0||ab.includes(new Date(iso+'T12:00:00').getDay())),nv=vis.filter(Boolean).length;
  let corpo='',cat=null;
  L.forEach(l=>{if(l.cat!==cat){cat=l.cat;corpo+=`<tr class="bf-cat"><td colspan="${nv+2}">${h(cat)}</td></tr>`;}
    corpo+=`<tr><td class="bf-n">${h(l.n)}</td>${D.map((iso,j)=>{if(!vis[j])return '';const c=(S.cel[l.key]||{})[iso];return `<td class="bf-c">${c&&c.p>0?nNum(+c.p.toFixed(2)):''}</td>`;}).join('')}<td class="bf-c"><b>${nNum(+l.tp.toFixed(1))}</b></td></tr>`;});
  let pa=document.getElementById('printArea');if(!pa){pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);}
  pa.innerHTML=`<div class="bf">
    <div class="bf-head"><div><div class="bf-rest">${h(rest)}</div><div class="bf-t">Cardápio da semana</div></div>
      <div class="bf-meta"><b>${bdCurto(D[0])} a ${fmtDataBR(D[6])}</b><br>Quantidade a preparar, em kg de comida pronta</div></div>
    <div class="bf-note">Cada coluna é um dia. O número é quanto preparar daquele prato no dia; em branco, o prato não entra. O que for de fato para o buffet é anotado na folha do dia.</div>
    <table class="bf-tb bf-sem">
      <thead><tr><th class="bf-l" style="width:${nv>5?26:32}%">Prato</th>${D.map((iso,j)=>vis[j]?`<th>${BD_SEM[new Date(iso+'T12:00:00').getDay()].replace('-feira','')}<br>${bdCurto(iso)}</th>`:'').join('')}<th style="width:9%">Semana (kg)</th></tr></thead>
      <tbody>${corpo}</tbody>
      <tfoot><tr><td class="bf-n">Total do dia (kg)</td>${S.dia.map((g,j)=>vis[j]?`<td class="bf-c"><b>${g.p>0?nNum(+g.p.toFixed(1)):''}</b></td>`:'').join('')}<td class="bf-c"><b>${nNum(+S.T.p.toFixed(1))}</b></td></tr>
        <tr><td class="bf-n">Pratos no dia</td>${S.dia.map((g,j)=>vis[j]?`<td class="bf-c">${g.p>0?L.filter(l=>((S.cel[l.key]||{})[g.iso]||{}).p>0).length:''}</td>`:'').join('')}<td></td></tr></tfoot>
    </table>
  </div>`;
  pa.innerHTML=pgWrap(pa.innerHTML,'bf');document.body.classList.add('print-buffet');
  const fim=()=>{document.body.classList.remove('print-buffet');pa.innerHTML='';window.removeEventListener('afterprint',fim);};
  window.addEventListener('afterprint',fim);window.print();setTimeout(fim,1500);
}

