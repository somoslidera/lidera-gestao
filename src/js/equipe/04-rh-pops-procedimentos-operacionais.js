function popBuildDefaults(){return POP_DEFAULTS.map(p=>({id:p.id,cargo:p.cargo,tag:p.tag,html:p.html}));}
let popSel=null,popEdit=false;
function viewPops(){
  cargoCss();
  DB.pops=DB.pops||[];
  if(!DB.pops.length){DB.pops=popBuildDefaults();DB._popsV=4;save();}
  else if((DB._popsV||0)<4){   // v3 (27/10/2026): fichas de EPI · v4: fichas EPI com bloco só-tela e impressão em 1 página
    if((DB._popsV||0)>=3)popBuildDefaults().forEach(d=>{if(!/pop-epi-/.test(d.id))return;const q=DB.pops.find(x=>x.id===d.id);if(q&&!/jd-tela/.test(q.html||''))q.html=d.html;else if(q&&d.id==='pop-epi-01'&&!/jd-matriz/.test(q.html||''))q.html=q.html.replace('class="jd-kpi jd-epi"','class="jd-kpi jd-epi jd-matriz"');});
    const have=new Set(DB.pops.map(p=>p.id));popBuildDefaults().forEach(d=>{if(!have.has(d.id))DB.pops.push(d);}); // acrescenta os POPs-padrao novos 1x, sem tocar nos editados
    DB.pops.forEach(p=>{p.html=(p.html||'').replace(/<div class="jd-aviso">\s*COMO USAR ESTE MODELO[\s\S]*?<\/div>/,'');}); // remove o aviso "como usar este modelo" de quem ja tinha carregado
    DB._popsV=4;save();
  }
  if(!popSel||!DB.pops.find(p=>p.id===popSel))popSel=DB.pops[0]&&DB.pops[0].id;
  const p=DB.pops.find(x=>x.id===popSel);
  if(!p){$('#view').innerHTML='<div class="card card-pad">Nenhum POP cadastrado.</div>';$('#topActions').innerHTML=`<button class="btn btn-primary btn-sm" onclick="popNovo()">${icoPlus} Novo POP</button>`;return;}
  $('#topActions').innerHTML=`<button class="btn btn-primary btn-sm" onclick="popImprimir()">🖨 Imprimir</button><button class="btn btn-ghost btn-sm" onclick="popNovo()">${icoPlus} Novo POP</button><button class="btn ${popEdit?'btn-primary':'btn-ghost'} btn-sm" onclick="popToggleEdit()">${popEdit?'✓ Salvar edição':'✎ Editar'}</button>`;
  const pills=DB.pops.map(x=>`<button class="${x.id===popSel?'on':''}" onclick="popSel='${x.id}';popEdit=false;viewPops()">${esc(x.cargo)}</button>`).join('');
  $('#view').innerHTML=`
    ${DB.pops.length>6?`<div style="margin-bottom:14px">${mselHTML('popSelDd',{rot:'POP',semTodos:true,sel:popSel,ops:DB.pops.map(x=>({k:x.id,label:x.cargo})),cb:'popSelSet',buscaPh:'Buscar POP…'})}</div>`:`<div class="pill-filter" style="margin-bottom:14px;flex-wrap:wrap">${pills}</div>`}
    <div class="card card-pad" style="max-width:900px;margin:0 auto">
      <div class="jd-titlebar">
        ${popEdit?`<input class="input" style="font-size:20px;font-weight:800;text-align:center;font-family:'Inter',system-ui,sans-serif" value="${esc(p.cargo)}" onchange="popSetCampo('cargo',this.value)" placeholder="Código e nome do POP">
          <input class="input" style="text-align:center;margin-top:6px;font-size:12.5px" value="${esc(p.tag||'')}" onchange="popSetCampo('tag',this.value)" placeholder="Subtítulo (ex.: Vigilância Sanitária • RDC 216/2004)">`
        :`<div class="jd-doc-title">Procedimento Operacional Padronizado</div><div class="jd-doc-cargo">${esc(p.cargo)}</div>${p.tag?`<div class="jd-doc-tag">${esc(p.tag)}</div>`:''}`}
      </div>
      <div id="popBody" class="jd-body" ${popEdit?'contenteditable="true" spellcheck="true"':''} style="${popEdit?'outline:2px solid var(--gold-soft);border-radius:10px;padding:14px':''}">${p.html}</div>
      ${popEdit?`<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;align-items:center;border-top:1px solid var(--line);padding-top:12px">
         <span style="font-size:12px;color:var(--soft)">Formatar seleção:</span>
         <button class="btn btn-ghost btn-sm" onclick="popFmt('bold')" title="Negrito"><b>N</b></button>
         <button class="btn btn-ghost btn-sm" onclick="popFmt('insertUnorderedList')" title="Lista">• Lista</button>
         <button class="btn btn-ghost btn-sm" onclick="popFmt('insertOrderedList')" title="Lista numerada">1. Passos</button>
         <button class="btn btn-ghost btn-sm" onclick="popFmt('formatBlock','H3')" title="Subtítulo">Subtítulo</button>
         <button class="btn btn-ghost btn-sm" onclick="popFmt('formatBlock','H2')" title="Título de seção">Título</button>
         <button class="btn btn-ghost btn-sm" onclick="popFmt('formatBlock','P')" title="Texto normal">Texto</button>
         <span style="width:1px;height:20px;background:var(--line)"></span>
         <span style="font-size:12px;color:var(--soft)">Tabela: passe o mouse sobre uma linha e use ＋ / ✕ — ou</span>
         <button class="btn btn-ghost btn-sm" onclick="docLinhaTabela('add','popBody')" title="Clique numa linha da tabela e adicione outra abaixo">＋ Linha</button>
         <button class="btn btn-ghost btn-sm" onclick="docLinhaTabela('del','popBody')" title="Clique na linha que quer remover">− Linha</button>
         <button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="popDuplicar()">⧉ Duplicar</button>
         <button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="popExcluir()">🗑 Excluir</button>
      </div>`:''}
    </div>`;
  if(popEdit)docRowLigar('popBody'); else if(_rowTools)_rowTools.style.display='none';
}
function popToggleEdit(){
  if(popEdit){const body=document.getElementById('popBody'),p=DB.pops.find(x=>x.id===popSel);if(body&&p)p.html=body.innerHTML;save();popEdit=false;viewPops();toast('POP salvo');}
  else{popEdit=true;viewPops();}
}
function popSetCampo(k,v){const p=DB.pops.find(x=>x.id===popSel);if(p){p[k]=(v||'').trim();save();}}
function popFmt(cmd,val){try{document.execCommand(cmd,false,val||null);}catch(e){}const b=document.getElementById('popBody');if(b)b.focus();}
function popNovo(){const id='pop-'+uid();DB.pops=DB.pops||[];DB.pops.push({id,cargo:'Novo POP',tag:'',html:'<table class="jd-info"><tbody><tr><td class="k">Código</td><td>POP —</td><td class="k">Versão</td><td>1.0</td></tr><tr><td class="k">Data</td><td>___/___/______</td><td class="k">Responsável</td><td>—</td></tr></tbody></table><h2>1. Objetivo</h2><p>Descreva aqui o objetivo do procedimento.</p><h2>2. Responsáveis</h2><table class="jd-kpi"><thead><tr><th>Tarefa</th><th>Responsável</th></tr></thead><tbody><tr><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><h2>3. Passo a passo</h2><ol><li>Primeiro passo.</li></ol><h2>4. Registros</h2><ul><li>Onde o resultado é registrado.</li></ul><table class="jd-sign"><tbody><tr><td>_______________________________________<span>Elaborado por</span></td><td>_______________________________________<span>Aprovado por</span></td></tr></tbody></table>'});popSel=id;popEdit=true;save();viewPops();}
function popDuplicar(){const p=DB.pops.find(x=>x.id===popSel);if(!p)return;if(popEdit){const body=document.getElementById('popBody');if(body)p.html=body.innerHTML;}const id='pop-'+uid();DB.pops.push({id,cargo:p.cargo+' (cópia)',tag:p.tag,html:p.html});popSel=id;popEdit=false;save();viewPops();toast('POP duplicado');}
function popExcluir(){const p=DB.pops.find(x=>x.id===popSel);if(!p)return;if(!confirm('Excluir o POP "'+p.cargo+'"? Não pode ser desfeito.'))return;DB.pops=DB.pops.filter(x=>x.id!==popSel);popSel=DB.pops[0]&&DB.pops[0].id;popEdit=false;save();viewPops();}
function popImprimir(){
  const p=DB.pops.find(x=>x.id===popSel);if(!p)return;
  if(popEdit){const body=document.getElementById('popBody');if(body)p.html=body.innerHTML;}
  cargoCss();
  const nome=(DB.conta&&DB.conta.restaurante)||'Restaurante';
  const area=document.getElementById('jdPrintArea')||(()=>{const a=document.createElement('div');a.id='jdPrintArea';document.body.appendChild(a);return a;})();
  area.innerHTML=`<table class="jd-page"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td><div class="jd-print-head"><div class="jd-print-brand">${esc(nome)}</div><div class="jd-print-t">Procedimento Operacional Padronizado</div><div class="jd-print-cargo">${esc(p.cargo)}</div>${p.tag?`<div class="jd-print-tag">${esc(p.tag)}</div>`:''}</div><div class="jd-print-body">${p.html}</div></td></tr></tbody></table>`;
  document.body.classList.add('print-jd');
  setTimeout(()=>{window.print();setTimeout(()=>document.body.classList.remove('print-jd'),500);},80);
}

