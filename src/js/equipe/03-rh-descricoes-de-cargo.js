function cargoBuildDefaults(){return CARGO_DEFAULTS.map(c=>({id:c.id,cargo:c.cargo,tag:c.tag,html:c.html}));}
let cargoSel=null,cargoEdit=false;
function cargoCss(){
  if(document.getElementById('cargoCss'))return;
  const st=document.createElement('style');st.id='cargoCss';st.textContent=`
  .jd-doc-title{text-align:center;font-size:11px;letter-spacing:3px;color:var(--gold);font-weight:700;text-transform:uppercase}
  .jd-doc-cargo{text-align:center;font-size:24px;font-weight:800;font-family:'Inter',system-ui,sans-serif;color:var(--navy);line-height:1.1;margin-top:2px}
  .jd-doc-tag{text-align:center;font-size:12.5px;color:var(--soft);margin:2px 0 4px}
  .jd-titlebar{border-bottom:3px solid var(--gold-soft);padding-bottom:12px;margin-bottom:16px}
  .jd-body h2{font-size:12.5px;letter-spacing:1px;text-transform:uppercase;color:var(--navy);border-bottom:2px solid var(--gold-soft);padding-bottom:4px;margin:22px 0 10px;font-weight:800}
  .jd-body h3{font-size:13.5px;color:var(--gold);margin:14px 0 5px;font-weight:700}
  .jd-body p{font-size:13px;line-height:1.55;margin:6px 0;color:var(--ink)}
  .jd-body ul,.jd-body ol{margin:4px 0 10px;padding-left:20px}
  .jd-body li{font-size:12.5px;line-height:1.5;margin-bottom:4px;color:var(--ink)}
  .jd-body .jd-aviso{background:var(--amber-bg);border:1px solid var(--gold-soft);border-left:4px solid var(--gold);border-radius:8px;padding:9px 12px;font-size:12px;line-height:1.5;color:var(--ink);margin:8px 0 12px}
  #docRowTools{display:none;position:fixed;z-index:900;gap:3px;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:2px;box-shadow:0 4px 14px rgba(16,26,48,.16)}
  #docRowTools button{width:24px;height:22px;border:0;border-radius:6px;background:transparent;color:var(--muted);font-size:13px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
  #docRowTools button:hover{background:var(--bg);color:var(--navy)}
  #docRowTools button:last-child:hover{color:var(--red)}
  .jd-body[contenteditable="true"] tr:hover>td,.jd-body[contenteditable="true"] tr:hover>th{background-image:linear-gradient(rgba(164,138,87,.10),rgba(164,138,87,.10))}
  .jd-body .jd-tela{border:1px dashed var(--gold);border-radius:10px;padding:8px 12px 4px;margin:8px 0 12px;background:var(--amber-bg)}.jd-body .jd-tela::before{content:'Só no documento · não sai na impressão';display:block;font-size:10px;font-weight:800;letter-spacing:.4px;text-transform:uppercase;color:var(--gold);margin-bottom:2px}
  .jd-body .jd-nota{background:var(--bg);border-left:3px solid var(--line);border-radius:0 8px 8px 0;padding:7px 11px;font-size:12px;line-height:1.5;color:var(--muted);margin:7px 0}
  .jd-body .jd-info{width:100%;border-collapse:collapse;margin:2px 0 6px}
  .jd-body .jd-info td{border:1px solid var(--line);padding:6px 9px;font-size:12px}
  .jd-body .jd-info td.k{background:var(--bg);font-weight:700;color:var(--navy);white-space:nowrap;width:15%}
  .jd-body .jd-kpi{width:100%;border-collapse:collapse;margin:6px 0}
  .jd-body .jd-kpi th{background:var(--navy);color:#fff;font-size:11px;padding:6px 8px;text-align:left}
  .jd-body .jd-kpi td{border:1px solid var(--line);padding:6px 8px;font-size:12px}
  .jd-body .jd-kpi td.ind{font-weight:700;color:var(--navy);width:32%}
  .jd-body .jd-sign{width:100%;border-collapse:collapse;margin-top:4px}
  .jd-body .jd-sign td{padding-top:30px;text-align:center;font-size:12.5px;color:var(--ink);width:50%}
  .jd-body .jd-sign span{display:block;font-size:11px;color:var(--soft);margin-top:2px}
  /* ---- Impressão retrato ---- */
  #jdPrintArea{display:none}
  @media print{
    @page jdp{size:A4 portrait;margin:0}
    body.print-jd .sidebar,body.print-jd .topbar,body.print-jd .main,body.print-jd #modalRoot,body.print-jd #toastRoot,body.print-jd .backdrop,body.print-jd #adminScreen,body.print-jd #authScreen,body.print-jd #wizScreen,body.print-jd #formAdminScreen{display:none!important}
    body.print-jd #jdPrintArea{display:block!important;page:jdp}
  }
  #jdPrintArea *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
  #jdPrintArea{font-family:'Inter',system-ui,Arial,sans-serif;color:#16233f}
  #jdPrintArea .jd-page{width:100%;border-collapse:collapse}
  #jdPrintArea .jd-page>thead>tr>td,#jdPrintArea .jd-page>tfoot>tr>td{height:12mm;border:0;padding:0}
  #jdPrintArea .jd-page>tbody>tr>td{padding:0 15mm;border:0;vertical-align:top}
  #jdPrintArea .jd-print-head{text-align:center;border-bottom:3px solid #A48A57;padding-bottom:11px;margin-bottom:16px}
  #jdPrintArea .jd-print-brand{font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#A48A57;font-weight:700}
  #jdPrintArea .jd-print-t{font-size:10.5px;letter-spacing:3px;color:#8391a8;margin-top:7px}
  #jdPrintArea .jd-print-cargo{font-size:26px;font-weight:800;font-family:'Inter',system-ui,sans-serif;color:#1D3573;line-height:1.1}
  #jdPrintArea .jd-print-tag{font-size:12px;color:#6b7890;margin-top:1px}
  #jdPrintArea h2{font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#1D3573;border-bottom:2px solid #A48A57;padding-bottom:3px;margin:10px 0 6px;font-weight:800;break-after:avoid}
  #jdPrintArea h3{font-size:12.5px;color:#7A5F2E;margin:8px 0 3px;font-weight:700;break-after:avoid}
  #jdPrintArea p{font-size:11.5px;line-height:1.45;margin:5px 0}
  #jdPrintArea .jd-data{break-after:avoid;margin:10px 0 2px}
  #jdPrintArea ul,#jdPrintArea ol{margin:3px 0 6px;padding-left:18px}
  #jdPrintArea li{font-size:11px;line-height:1.36;margin-bottom:2px}
  #jdPrintArea .jd-aviso{background:#faf6ee;border:.5px solid #e0d3b4;border-left:3px solid #A48A57;border-radius:6px;padding:7px 10px;font-size:10.5px;line-height:1.4;margin:6px 0 10px;break-inside:avoid}
  #jdPrintArea .jd-tela{display:none}
  #jdPrintArea .jd-epi th{padding:4px 5px;font-size:9px;text-align:center}#jdPrintArea .jd-epi th:first-child{text-align:left}#jdPrintArea .jd-epi td{padding:2px 4px;font-size:10px}#jdPrintArea .jd-epi td[style*='font-size:15px']{font-size:12px!important;padding:1px 3px!important}#jdPrintArea .jd-epi th{line-height:1.15}#jdPrintArea .jd-matriz{table-layout:fixed}#jdPrintArea .jd-matriz th:first-child{width:34%}#jdPrintArea .jd-matriz th{font-size:8px;padding:4px 3px;text-transform:none;letter-spacing:0;word-break:normal;overflow-wrap:normal;hyphens:manual}#jdPrintArea .jd-matriz th:first-child{text-transform:uppercase;font-size:9px}#jdPrintArea .jd-matriz td.ind{padding:2px 6px!important}#jdPrintArea .jd-epi td.ind{width:auto;font-size:10px;line-height:1.25}#jdPrintArea .jd-epi td.ind br{display:none}#jdPrintArea .jd-epi td.ind span{font-size:9px}#jdPrintArea .jd-epi td.ind span::before{content:' · '}#jdPrintArea .jd-epi+p{margin:4px 0}#jdPrintArea .jd-sign.jd-epi-s td{padding-top:16px}
  #jdPrintArea .jd-nota{background:#f4f6fa;border-left:2.5px solid #c7d0e2;border-radius:0 6px 6px 0;padding:6px 9px;font-size:10.5px;line-height:1.4;color:#4b5871;margin:5px 0;break-inside:avoid}
  #jdPrintArea .jd-info{width:100%;border-collapse:collapse;margin:2px 0 8px}
  #jdPrintArea .jd-info td{border:.5px solid #c7d0e2;padding:5px 8px;font-size:10.5px}
  #jdPrintArea .jd-info td.k{background:#eef2f8;font-weight:700;color:#1D3573;white-space:nowrap}
  #jdPrintArea .jd-kpi{width:100%;border-collapse:collapse;margin:4px 0}
  #jdPrintArea .jd-kpi th{background:#1D3573;color:#fff;font-size:10px;padding:5px 8px;text-align:left}
  #jdPrintArea .jd-kpi td{border:.5px solid #c7d0e2;padding:5px 8px;font-size:10.5px}
  #jdPrintArea .jd-kpi td.ind{font-weight:700;color:#1D3573;width:32%}
  #jdPrintArea .jd-sign{width:100%;border-collapse:collapse;margin-top:4px;break-inside:avoid}
  #jdPrintArea .jd-sign td{padding-top:22px;text-align:center;font-size:11.5px;width:50%}
  #jdPrintArea .jd-sign span{display:block;font-size:10px;color:#888;margin-top:2px}
  `;document.head.appendChild(st);
}
function viewCargos(){
  cargoCss();
  DB.cargos=DB.cargos||[];
  if(!DB.cargos.length){DB.cargos=cargoBuildDefaults();DB._cargosV=2;}
  else if((DB._cargosV||0)<2){const have=new Set(DB.cargos.map(c=>c.id));cargoBuildDefaults().forEach(d=>{if(!have.has(d.id))DB.cargos.push(d);});DB._cargosV=2;save();} // adiciona os novos cargos-padrão 1x, sem tocar nos editados
  if(!cargoSel||!DB.cargos.find(c=>c.id===cargoSel))cargoSel=DB.cargos[0]&&DB.cargos[0].id;
  const c=DB.cargos.find(x=>x.id===cargoSel);
  if(!c){$('#view').innerHTML='<div class="card card-pad">Nenhuma descrição de cargo.</div>';$('#topActions').innerHTML=`<button class="btn btn-primary btn-sm" onclick="cargoNovo()">${icoPlus} Novo cargo</button>`;return;}
  $('#topActions').innerHTML=`<button class="btn btn-primary btn-sm" onclick="cargoImprimir()">🖨 Imprimir</button><button class="btn btn-ghost btn-sm" onclick="cargoNovo()">${icoPlus} Novo cargo</button><button class="btn ${cargoEdit?'btn-primary':'btn-ghost'} btn-sm" onclick="cargoToggleEdit()">${cargoEdit?'✓ Salvar edição':'✎ Editar'}</button>`;
  const pills=DB.cargos.map(x=>`<button class="${x.id===cargoSel?'on':''}" onclick="cargoSel='${x.id}';cargoEdit=false;viewCargos()">${esc(x.cargo)}</button>`).join('');
  $('#view').innerHTML=`
    ${DB.cargos.length>6?`<div style="margin-bottom:14px">${mselHTML('cargoSelDd',{rot:'Cargo',semTodos:true,sel:cargoSel,ops:DB.cargos.map(x=>({k:x.id,label:x.cargo})),cb:'cargoSelSet',buscaPh:'Buscar cargo…'})}</div>`:`<div class="pill-filter" style="margin-bottom:14px;flex-wrap:wrap">${pills}</div>`}
    <div class="card card-pad" style="max-width:900px;margin:0 auto">
      <div class="jd-titlebar">
        ${cargoEdit?`<input class="input" style="font-size:20px;font-weight:800;text-align:center;font-family:'Inter',system-ui,sans-serif" value="${esc(c.cargo)}" onchange="cargoSetCampo('cargo',this.value)" placeholder="Nome do cargo">
          <input class="input" style="text-align:center;margin-top:6px;font-size:12.5px" value="${esc(c.tag||'')}" onchange="cargoSetCampo('tag',this.value)" placeholder="Subtítulo (ex.: Liderança • Resultados)">`
        :`<div class="jd-doc-title">Descrição de Cargo</div><div class="jd-doc-cargo">${esc(c.cargo)}</div>${c.tag?`<div class="jd-doc-tag">${esc(c.tag)}</div>`:''}`}
      </div>
      <div id="jdBody" class="jd-body" ${cargoEdit?'contenteditable="true" spellcheck="true"':''} style="${cargoEdit?'outline:2px solid var(--gold-soft);border-radius:10px;padding:14px':''}">${c.html}</div>
      ${cargoEdit?`<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;align-items:center;border-top:1px solid var(--line);padding-top:12px">
         <span style="font-size:12px;color:var(--soft)">Formatar seleção:</span>
         <button class="btn btn-ghost btn-sm" onclick="cargoFmt('bold')" title="Negrito"><b>N</b></button>
         <button class="btn btn-ghost btn-sm" onclick="cargoFmt('insertUnorderedList')" title="Lista">• Lista</button>
         <button class="btn btn-ghost btn-sm" onclick="cargoFmt('formatBlock','H3')" title="Subtítulo">Subtítulo</button>
         <button class="btn btn-ghost btn-sm" onclick="cargoFmt('formatBlock','H2')" title="Título de seção">Título</button>
         <button class="btn btn-ghost btn-sm" onclick="cargoFmt('formatBlock','P')" title="Texto normal">Texto</button>
         <span style="width:1px;height:20px;background:var(--line)"></span>
         <span style="font-size:12px;color:var(--soft)">Tabela: passe o mouse sobre uma linha e use ＋ / ✕ — ou</span>
         <button class="btn btn-ghost btn-sm" onclick="docLinhaTabela('add','jdBody')" title="Clique numa linha da tabela e adicione outra abaixo">＋ Linha</button>
         <button class="btn btn-ghost btn-sm" onclick="docLinhaTabela('del','jdBody')" title="Clique na linha que quer remover">− Linha</button>
         <button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="cargoDuplicar()">⧉ Duplicar</button>
         <button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="cargoExcluir()">🗑 Excluir</button>
      </div>`:''}
    </div>`;
  if(cargoEdit)docRowLigar('jdBody'); else if(_rowTools)_rowTools.style.display='none';
}
function cargoToggleEdit(){
  if(cargoEdit){const body=document.getElementById('jdBody'),c=DB.cargos.find(x=>x.id===cargoSel);if(body&&c)c.html=body.innerHTML;save();cargoEdit=false;viewCargos();toast('Descrição salva');}
  else{cargoEdit=true;viewCargos();}
}
function cargoSetCampo(k,v){const c=DB.cargos.find(x=>x.id===cargoSel);if(c){c[k]=(v||'').trim();save();}}
function cargoFmt(cmd,val){try{document.execCommand(cmd,false,val||null);}catch(e){}const b=document.getElementById('jdBody');if(b)b.focus();}
/* Adiciona/remove linhas das tabelas dentro de um documento editável (Cargos e POPs) */
function docLinhaTabela(acao,bodyId){
  const body=document.getElementById(bodyId);if(!body)return;
  const sel=window.getSelection();
  let node=(sel&&sel.rangeCount)?sel.anchorNode:null;
  if(node&&node.nodeType===3)node=node.parentNode;
  const tr=(node&&node.closest)?node.closest('tr'):null;
  if(!tr||!body.contains(tr))return toast('Clique dentro de uma linha da tabela primeiro');
  if(acao==='add'){
    const novo=tr.cloneNode(true);
    novo.querySelectorAll('td,th').forEach(c=>{c.innerHTML='&nbsp;';});
    tr.parentNode.insertBefore(novo,tr.nextSibling);
    const c1=novo.querySelector('td,th');if(c1){const r=document.createRange();r.selectNodeContents(c1);r.collapse(true);sel.removeAllRanges();sel.addRange(r);}
    toast('Linha adicionada');
  }else{
    const pai=tr.parentNode;
    if(pai.querySelectorAll('tr').length<=1)return toast('A tabela precisa ter ao menos uma linha');
    tr.remove();toast('Linha removida');
  }
  body.focus();
}
/* --- controles de linha que aparecem ao passar o mouse sobre a tabela (modo edição) --- */
let _rowTr=null,_rowTools=null,_rowTimer=null;
function docRowTools(){
  if(_rowTools)return _rowTools;
  _rowTools=document.createElement('div');_rowTools.id='docRowTools';_rowTools.setAttribute('contenteditable','false');
  _rowTools.innerHTML='<button type="button" title="Adicionar linha abaixo" onmousedown="event.preventDefault()" onclick="docRowAcao(\'add\')">＋</button><button type="button" title="Remover esta linha" onmousedown="event.preventDefault()" onclick="docRowAcao(\'del\')">✕</button>';
  _rowTools.addEventListener('mouseenter',()=>{clearTimeout(_rowTimer);});
  _rowTools.addEventListener('mouseleave',docRowSumir);
  document.body.appendChild(_rowTools);
  return _rowTools;
}
function docRowLigar(bodyId){
  const body=document.getElementById(bodyId);if(!body)return;
  docRowTools();
  body.addEventListener('mousemove',e=>{
    const tr=e.target.closest&&e.target.closest('tr');
    if(!tr||!body.contains(tr))return docRowSumir();
    clearTimeout(_rowTimer);_rowTr=tr;
    const r=tr.getBoundingClientRect(),t=docRowTools();
    t.style.display='flex';
    const fora=(r.right+64<window.innerWidth);
    t.style.left=(fora?r.right+8:r.right-58)+'px';
    t.style.top=(r.top+Math.max(0,(r.height-24)/2))+'px';
  });
  body.addEventListener('mouseleave',docRowSumir);
}
function docRowSumir(){clearTimeout(_rowTimer);_rowTimer=setTimeout(()=>{if(_rowTools)_rowTools.style.display='none';},220);}
function docRowAcao(acao){
  const tr=_rowTr;if(!tr||!document.contains(tr))return;
  const tabela=tr.closest('table'),noThead=!!tr.closest('thead');
  if(acao==='add'){
    let novo,alvo,antes;
    if(noThead){ // linha de título: cria a primeira linha do corpo
      const tb=tabela.querySelector('tbody')||tabela.appendChild(document.createElement('tbody'));
      novo=document.createElement('tr');
      tr.querySelectorAll('th,td').forEach(c=>{const td=document.createElement('td');if(c.colSpan>1)td.colSpan=c.colSpan;td.innerHTML='&nbsp;';novo.appendChild(td);});
      alvo=tb;antes=tb.firstElementChild;
    }else{
      novo=tr.cloneNode(true);
      novo.querySelectorAll('td,th').forEach(c=>{c.innerHTML='&nbsp;';});
      alvo=tr.parentNode;antes=tr.nextSibling;
    }
    alvo.insertBefore(novo,antes);
    const c1=novo.querySelector('td,th');
    if(c1){const r=document.createRange();r.selectNodeContents(c1);r.collapse(true);const s=window.getSelection();s.removeAllRanges();s.addRange(r);}
    _rowTr=novo;toast('Linha adicionada');
  }else{
    if(noThead)return toast('A linha de título não pode ser removida');
    if(tr.parentNode.querySelectorAll('tr').length<=1)return toast('A tabela precisa ter ao menos uma linha');
    const viz=tr.nextElementSibling||tr.previousElementSibling;
    tr.remove();_rowTr=viz;toast('Linha removida');
  }
  if(_rowTools)_rowTools.style.display='none';
}
function cargoNovo(){const id='jd-'+uid();DB.cargos=DB.cargos||[];DB.cargos.push({id,cargo:'Novo cargo',tag:'',html:'<table class="jd-info"><tbody><tr><td class="k">Cargo</td><td>—</td><td class="k">Departamento</td><td>—</td></tr><tr><td class="k">Líder Imediato</td><td>—</td><td class="k">Local de Trabalho</td><td>—</td></tr></tbody></table><h2>Missão do Cargo</h2><p>Descreva aqui a missão do cargo.</p><h2>Principais Responsabilidades</h2><ul><li>Primeira responsabilidade.</li></ul>'});cargoSel=id;cargoEdit=true;save();viewCargos();}
function cargoDuplicar(){const c=DB.cargos.find(x=>x.id===cargoSel);if(!c)return;if(cargoEdit){const body=document.getElementById('jdBody');if(body)c.html=body.innerHTML;}const id='jd-'+uid();DB.cargos.push({id,cargo:c.cargo+' (cópia)',tag:c.tag,html:c.html});cargoSel=id;cargoEdit=false;save();viewCargos();toast('Cargo duplicado');}
function cargoExcluir(){const c=DB.cargos.find(x=>x.id===cargoSel);if(!c)return;if(!confirm('Excluir a descrição de cargo "'+c.cargo+'"? Não pode ser desfeito.'))return;DB.cargos=DB.cargos.filter(x=>x.id!==cargoSel);cargoSel=DB.cargos[0]&&DB.cargos[0].id;cargoEdit=false;save();viewCargos();}
function cargoImprimir(){
  const c=DB.cargos.find(x=>x.id===cargoSel);if(!c)return;
  if(cargoEdit){const body=document.getElementById('jdBody');if(body)c.html=body.innerHTML;}
  cargoCss();
  const nome=(DB.conta&&DB.conta.restaurante)||'Restaurante';
  const area=document.getElementById('jdPrintArea')||(()=>{const a=document.createElement('div');a.id='jdPrintArea';document.body.appendChild(a);return a;})();
  area.innerHTML=`<table class="jd-page"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td><div class="jd-print-head"><div class="jd-print-brand">${esc(nome)}</div><div class="jd-print-t">Descrição de Cargo</div><div class="jd-print-cargo">${esc(c.cargo)}</div>${c.tag?`<div class="jd-print-tag">${esc(c.tag)}</div>`:''}</div><div class="jd-print-body">${c.html}</div></td></tr></tbody></table>`;
  document.body.classList.add('print-jd');
  setTimeout(()=>{window.print();setTimeout(()=>document.body.classList.remove('print-jd'),500);},80);
}

/* ===================== RH · POPS (PROCEDIMENTOS OPERACIONAIS PADRONIZADOS) ===================== */
