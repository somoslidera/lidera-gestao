/* ===================== CHECKLISTS ===================== */
const CHK_ST=[
  {k:'',  ic:'○',lbl:'Pendente',        col:'var(--soft)', bd:'var(--line)'},
  {k:'ok',ic:'✓',lbl:'OK · Realizado',  col:'var(--green)',bd:'var(--green)'},
  {k:'in',ic:'!',lbl:'Insatisfatório',  col:'var(--amber)',bd:'var(--amber)'},
  {k:'no',ic:'✕',lbl:'Não realizado',   col:'var(--red)',  bd:'var(--red)'},
  {k:'sn',ic:'–',lbl:'Sem necessidade', col:'var(--soft)', bd:'var(--line)'}
];
const CHK_ORDER=['','ok','in','no','sn'];
const CHK_RAW={
'Salão / Atendimento':`# ABERTURA DA CASA
Baixar cadeiras
Passar pano nas mesas
Montar as mesas
Reabastecer guardanapos
Reabastecer palitos
Reabastecer sal
Reabastecer azeite
Limpar azeiteiros
Limpar caixinhas
Posicionar caixinhas
Polir os copos
Polir pratos
Polir talheres
Reabastecer Catchup
Reabastecer Mostarda
Reabastecer Maionese
Organizar panos
Organizar aparadores
Disponibilizar 2 panos para o salão
# FECHAMENTO
Polir talheres
Polir jogos americanos
Escorrer pratos
Limpar mesas (c/ escova e pano)
Desmontar mesas da rua
Escorrer últimos pratos
Levantar cadeiras`,
'Cozinha':`# ABERTURA DA CASA
Verificar níveis de insumos
Verificar validade insumos
Solicitar ao ger. prod. Depósito até 19h
Comunicar ao ger. falta insumos até 19h
Produzir insumos necessários até 19h
Preparar cardápio do dia
Organizar e limpar ambiente
Organizar mesa montagem
# FECHAMENTO
Armazenar insumos na refrigeração
Limpar mesa de montagem
Retirar o lixo e limpar lixeiras
Armazenar corretamente o lixo
Informar necessidades reposição prod.
Limpar/higienizar ambiente
Lavar toda a louça`,
'Limpeza':`# ABERTURA DA CASA
Limpar salão inferior
Limpar salão superior
Limpar Deck
Limpar calçada
Limpar áreas de acesso
Limpar fundos
Limpar sala de funcionários e banheiro
Limpar banheiros
Verificar necessidades de reposição
# FECHAMENTO
Limpar banheiros
Verificar necessidades de reposição
Limpar áreas de acesso`,
'Área Externa':`# ABERTURA DA CASA
Organização da Lenha
Retirada Lixo
Limpeza Vestiário
Limpeza áreas de acesso
Solicitação de materiais
Limpeza Deck
Colocação Mesas e Cadeiras Deck
# FECHAMENTO
Guardar insumos na refrigeração
Limpar mesa de montagem
Retirar o lixo
Informar necessidades reposição
Limpar ambiente
Lavar toda a louça`,
'Operacional':`# ABERTURA SALÃO
Varrer o chão
Passar Mop úmido
Limpar mesas
Limpar jogo americano
Limpar numeração de mesas
Limpar galheteiros
Abastecer Azeites
Abastecer Palito de dente
Abastecer sal sachê
Verificar Tabasco
Verificar montagem de mesas
Varrer WC
Passar Mop úmido no WC
Abastecer papel toalha
Abastecer papel higiênico
Abastecer sabonete líquido
Limpar lixeiras do WC
Higienizar vaso sanitário
Varrer calçada
Limpar vidros
Limpar cadeiras
Abastecer guardanapos
Providenciar panos
Verificar guardanapos de pano
Verificar itens em falta
Abastecer açúcar sachê
Abastecer adoçantes
Abastecer condimentos
Limpar tesourinhas
Verificar Aceto Balsâmico
Verificar Azeites especiais
# ABERTURA COPA
Ligar chopeira
Conferir freezers
Preparar frutas
Fazer suco de laranja
Abastecer gelo
Abastecer canudos
Conferir copos e taças
Conferir falta de produtos
Limpar balcão
Limpar bandejas
Organizar frutas de caipira
Providenciar facas
Providenciar tábuas de corte
Providenciar pegador de gelo
Providenciar pegador de fruta
Providenciar socador
Providenciar coqueteleiras
Providenciar pano
Conferir liquidificador
Lavar baldes de gelo
# ABERTURA FORNO
Acender fornos
Abastecer lenhas
Providenciar panos
Providenciar tábuas
Providenciar espátulas
Providenciar cortadores
Providenciar potes de calda
Ligar banho maria
Preparar calda
Cortar morango
Bater gemada
Despencar manjericão
Abastecer tomate seco
Abastecer mm's
Preparar entradas cortesias
Colocar água na bruxa
Verificar temperatura do forno
Dobrar caixas de tele entrega
Abastecer Azeites
Verificar licor de chocolate
# ABERTURA MASSA
Abastecer sal
Verificar azeite
Limpar balcão
Providenciar faca
Providenciar pano úmido
Providenciar pano seco
Bater massa
Organizar massa batida
Preparar entradas
Abastecer farinha de milho
Verificar falta de itens
# ABERTURA COZINHA
Bater ponto
Vestir uniforme
Lavar as mãos
Ligar o gás
Ligar exaustor
Organizar mercadorias do dia
Abastecer bancada de pizzas
Conferir insumos
Produzir insumos
Botar data em produtos feitos
Armazenar corretamente
Fazer janta de funcionários
Avisar sobre alguma falta
Organizar freezers
Organizar mesa in place
Verificar máquina a vácuo
# ABERTURA CAIXA
Abrir Caixa
Conferir troco
Lançar troco
Conferir redução Z
Conferir venda de cartões
Conferir refrigerantes
Testar impressoras
Testar telefone
# FECHAMENTO SALÃO
Remontar mesas
Retirar lixos
Polir talheres
Polir pratos
Polir copos
Guardar copos
Guardar talheres
Guardar pratos
Desligar computadores
Desligar ar condicionado
Abastecer vinhos
Separar panos sujos
Separar guardanapo de pano
Fechar janelas
# FECHAMENTO COPA
Abastecer bebidas
Organizar freezers
Organizar depósito
Verificar vasilhames
Recolher lixo
Lavar suqueira
Lavar liquidificador
Lavar utensílios
Guardar utensílios
Recondicionar gelo
Lavar caixa de gelo
Dispensar frutas cítricas
Recondicionar morango
Limpar freezers
Limpar balcão
Limpar chopeira
Verificar e avisar faltas
Passar pano no chão
Limpar dispenser de chopp
Preencher relatório de abastecimento
# FECHAMENTO FORNO
Guardar tomate seco
Guardar manjericão
Guardar gemada
Guardar morango
Guardar calda
Desligar banho maria
Limpar banho maria
Varrer o forno
Varrer o chão
Tirar água da bruxa
Lavar balde da bruxa
Reabastecer cortadores
Reabastecer espátulas
Limpar prateleira de tábuas
Organizar tábuas
Limpar balcões
Devolver panos para lavagem
# FECHAMENTO MASSA
Guardar massa na geladeira
Limpar masseira
Limpar cilindro
Limpar bancada
Limpar gavetas
Varrer chão
Devolver panos para lavagem
# FECHAMENTO COZINHA
Diminuir tamanho de potes
Armazenar na geladeira
Desligar gás
Desligar exaustor
Limpar fogão
Varrer chão
Limpar balcões
Lavar louça
Guardar louças
Lavar potes
Guardar potes
Lavar panos
Estender panos
Verificar freezers
Verificar porta de freezer
Limpar banheiro
Fazer lista de faltas
Fazer lista de sacolão
Tirar uniforme
Bater ponto
# FECHAMENTO CAIXA
Organizar cartões
Organizar dinheiro
Pagar diárias
Lançar diárias
Lançar vales
Pagar vales
Organizar cheques
Lançamento na planilha
Conferência do gerente
Fechar caixa
Guardar envelope
Chavear gavetas
Conferir bebidas`
};
function _chkSlug(s){return (s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}
function chkBuildDefaults(){ // IDs DETERMINÍSTICOS: dois usuários geram estruturas idênticas → o merge não duplica
  return Object.keys(CHK_RAW).map(setor=>{
    const cs='chk-'+_chkSlug(setor);const secoes=[];let cur=null,si=0,ti=0;
    CHK_RAW[setor].split('\n').map(l=>l.trim()).filter(Boolean).forEach(l=>{
      if(l[0]==='#'){si++;ti=0;cur={id:cs+'-s'+si,titulo:l.replace(/^#\s*/,''),tarefas:[]};secoes.push(cur);}
      else if(cur){ti++;cur.tarefas.push({id:cs+'-s'+si+'-t'+ti,nome:l});}
    });
    return {id:cs,setor,periodicidade:'Diária',secoes};
  });
}
let chkSel=null,chkPrintYM=null,chkEdit=false,chkPeriodo='mensal',chkWeekStart=null;
function chkReg(cid,d){DB.checklistReg=DB.checklistReg||{};DB.checklistReg[cid]=DB.checklistReg[cid]||{};DB.checklistReg[cid][d]=DB.checklistReg[cid][d]||{st:{},obs:''};return DB.checklistReg[cid][d];}
function chkStats(cl,d){let tot=0,ok=0,pend=0;const st=chkReg(cl.id,d).st||{};(cl.secoes||[]).forEach(s=>(s.tarefas||[]).forEach(t=>{tot++;const v=st[t.id]||'';if(v==='ok')ok++;if(!v)pend++;}));return {tot,ok,pend};}
function viewChecklists(){
  DB.checklists=DB.checklists&&DB.checklists.length?DB.checklists:chkBuildDefaults();
  if(!chkSel||!DB.checklists.find(c=>c.id===chkSel))chkSel=DB.checklists[0].id;
  if(!chkPrintYM)chkPrintYM=hojeISO().slice(0,7);
  const cl=DB.checklists.find(c=>c.id===chkSel);
  $('#topActions').innerHTML=`<button class="btn btn-primary btn-sm" onclick="chkImprimir()">${UX_SVG(UX_P.print)} Imprimir</button><button class="btn btn-ghost btn-sm" onclick="chkNova()">${icoPlus} Nova checklist</button>${chkEdit?`<button class="btn btn-ghost btn-sm chk-ed-cancelar" onclick="chkEditCancelar()">Cancelar</button><button class="btn btn-primary btn-sm chk-ed-concluir" onclick="chkEditConcluir()">${UX_SVG(UX_P.check)} Concluir edição</button>`:`<button class="btn btn-ghost btn-sm chk-ed-entrar" onclick="chkEditEntrar()">${icoEdit} Editar tarefas</button>`}`;
  /* setores: subaba padrão (visão dentro da tela), filha direta do #view, para ficar presa no topo ao rolar (#222) */
  const pills=subabasHTML(DB.checklists.map(c=>[c.id,esc(c.setor)]),chkSel,k=>`chkSel='${k}';viewChecklists()`,{cls:'chk-setores',rot:'Setores das checklists'});
  const nTar=(cl.secoes||[]).reduce((n,s)=>n+(s.tarefas||[]).length,0);
  $('#view').innerHTML=`
   ${DB.checklists.length>6?`<div style="margin-bottom:14px">${mselHTML('chkSelDd',{rot:'Checklist',semTodos:true,sel:chkSel,ops:DB.checklists.map(c=>({k:c.id,label:c.setor})),cb:'chkSelSet',buscaPh:'Buscar checklist…'})}</div>`:pills}
   <div class="card card-pad chk-card">
     <div class="section-head" style="align-items:flex-start">
       <div style="flex:1;min-width:0">
         ${chkEdit?`<input class="input" style="font-size:17px;font-weight:700;max-width:420px" value="${esc(cl.setor)}" onchange="chkRenChecklist('${cl.id}',this.value)">`:`<div class="ttl">${esc(cl.setor)}</div>`}
         ${chkEdit?`<div class="desc">edite os nomes, adicione ou remova tarefas e seções</div>`:''}
       </div>
       ${chkEdit?`<button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="chkExcluirChecklist('${cl.id}')">${icoTrash} Excluir checklist</button>`:`<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
         <label style="font-size:11px;color:var(--soft);display:flex;flex-direction:column;gap:3px;text-transform:uppercase;letter-spacing:.4px">Colunas de controle<select class="input" style="min-width:190px" onchange="chkPeriodo=this.value;viewChecklists()"><option value="mensal" ${chkPeriodo!=='semanal'?'selected':''}>Mensal (1–31)</option><option value="semanal" ${chkPeriodo==='semanal'?'selected':''}>Semanal (Seg–Dom)</option></select></label>
       </div>`}
     </div>
     ${!chkEdit&&(cl.secoes||[]).length>1?`<div class="chk-sanf-acoes"><button type="button" class="btn btn-ghost btn-sm" onclick="chkSanfTodas(true)">Recolher tudo</button><button type="button" class="btn btn-ghost btn-sm" onclick="chkSanfTodas(false)">Expandir tudo</button></div>`:''}
     <div class="chk-lista">
     ${(cl.secoes||[]).map(sec=>chkSecaoHTML(cl,sec)).join('')}
     ${chkEdit?`<button class="btn btn-ghost btn-sm" style="margin-top:16px" onclick="chkAddSecao('${cl.id}')">${icoPlus} Adicionar seção</button>`:''}
     </div>
   </div>`;
  chkListaAltura();
}
/* Edição com Cancelar: as funções de edição gravam a cada mudança (save), então ao entrar guardamos uma cópia das checklists e,
   ao cancelar, devolvemos registro por registro (pelo id) e gravamos de novo. Só mexe nas checklists que mudaram (as de outra
   pessoa que chegaram pela nuvem e não mudaram aqui ficam como estão) e nos registros de marcação das que foram excluídas. */
let chkSnap=null;
function chkSnapTirar(){chkSnap={lista:JSON.parse(JSON.stringify(DB.checklists||[])),reg:JSON.parse(JSON.stringify(DB.checklistReg||{})),sel:chkSel};}
function chkEditEntrar(){chkSnapTirar();chkSnapCriadas.clear();chkEdit=true;viewChecklists();}
function chkEditConcluir(){chkEdit=false;chkSnap=null;chkSnapCriadas.clear();viewChecklists();}
function chkEditMudou(){if(!chkSnap)return false;return JSON.stringify(DB.checklists||[])!==JSON.stringify(chkSnap.lista);}
function chkEditRestaurar(){const s=chkSnap;if(!s)return;
  const atual=new Map((DB.checklists||[]).map(c=>[c.id,c])),ids=new Set(s.lista.map(c=>c.id));
  // as do retrato voltam como estavam (na ordem de antes); as criadas nesta edição saem; outras que chegaram de outra pessoa ficam
  const novas=s.lista.map(c=>{const a=atual.get(c.id);return a&&JSON.stringify(a)===JSON.stringify(c)?a:JSON.parse(JSON.stringify(c));});
  (DB.checklists||[]).forEach(c=>{if(!ids.has(c.id)&&!chkSnapCriadas.has(c.id))novas.push(c);});
  DB.checklists=novas;
  DB.checklistReg=DB.checklistReg||{};s.lista.forEach(c=>{if(!DB.checklistReg[c.id]&&s.reg[c.id])DB.checklistReg[c.id]=JSON.parse(JSON.stringify(s.reg[c.id]));});
  chkSel=DB.checklists.find(c=>c.id===s.sel)?s.sel:(DB.checklists[0]&&DB.checklists[0].id);
  chkSnap=null;chkSnapCriadas.clear();chkEdit=false;save();viewChecklists();}
const chkSnapCriadas=new Set();   // checklists criadas durante a edição (Nova checklist): o Cancelar tira
function chkEditCancelar(){
  if(!chkEditMudou()){chkSnap=null;chkSnapCriadas.clear();chkEdit=false;viewChecklists();return;}
  uxConfirma({titulo:'Descartar as mudanças?',texto:'Tudo o que você mudou nas checklists desde que clicou em Editar tarefas volta a ser como era.',sim:'Descartar mudanças',nao:'Continuar editando',perigo:true},chkEditRestaurar);}
/* Sanfonas: o subtítulo da seção recolhe e expande as tarefas dele. Aberto/fechado fica no aparelho (flow_chk_fechadas, pelo id
   da seção). A folha impressa sai sempre com tudo, porque é montada dos dados, não da tela. */
const CHK_CHEV='<path d="m6 9 6 6 6-6"/>';
function chkFechadas(){try{const v=JSON.parse(localStorage.getItem('flow_chk_fechadas'));return v&&typeof v==='object'?v:{};}catch(e){return {};}}
function chkFechadasGrava(v){try{localStorage.setItem('flow_chk_fechadas',JSON.stringify(v));}catch(e){}}
function chkSanf(sid,btn){const f=chkFechadas(),sec=btn.closest('.chk-sec'),fechar=!sec.classList.contains('fechada');
  if(fechar)f[sid]=1;else delete f[sid];chkFechadasGrava(f);sec.classList.toggle('fechada',fechar);btn.setAttribute('aria-expanded',String(!fechar));}
function chkSanfTodas(fechar){const f=chkFechadas();document.querySelectorAll('#view .chk-sec[data-sec]').forEach(sec=>{const sid=sec.dataset.sec;
  if(fechar)f[sid]=1;else delete f[sid];sec.classList.toggle('fechada',fechar);const b=sec.querySelector('.chk-sec-h');if(b)b.setAttribute('aria-expanded',String(!fechar));});chkFechadasGrava(f);}
/* Rolagem por dentro (como o Funil da Lista de Compras): a partir de 641 px, título, setores e filtro ficam parados e só a lista
   rola. A lista ganha a altura que sobra da área visível. No celular a página continua rolando, com os setores presos. */
function chkListaAltura(){const v=document.getElementById('view'),l=v&&v.querySelector(':scope>.chk-card .chk-lista');if(!l)return;
  if(innerWidth<=640){if(l.classList.contains('chk-rola')){l.classList.remove('chk-rola');l.style.height='';}return;}
  const pag=innerWidth<=900,rol=pag?document.scrollingElement:v.closest('.content');if(!rol)return;
  const st=l.scrollTop,vis=pag?innerHeight:rol.clientHeight,top0=pag?0:rol.getBoundingClientRect().top;
  if(!l.classList.contains('chk-rola'))l.classList.add('chk-rola');
  const h0=l.style.height;l.style.height=(vis*2)+'px';   // passa da tela por um instante: assim scrollHeight mostra o que vem depois da lista
  const r=l.getBoundingClientRect(),topoDoc=r.top-top0+rol.scrollTop,depois=Math.max(0,rol.scrollHeight-(r.bottom-top0+rol.scrollTop));
  const h=Math.max(240,Math.floor(vis-topoDoc-depois-2))+'px';l.style.height=h0;if(l.style.height!==h)l.style.height=h;l.scrollTop=st;}
function chkSecaoHTML(cl,sec){
  const linhas=(sec.tarefas||[]).map((t,i)=>{
    if(chkEdit)return `<div style="display:flex;gap:8px;align-items:center;margin-bottom:5px"><span style="width:24px;text-align:right;color:var(--soft);font-size:12px">${i+1}</span><input class="input" style="flex:1" value="${esc(t.nome)}" onchange="chkRenTarefa('${cl.id}','${sec.id}','${t.id}',this.value)"><button class="icon-btn del" title="Remover tarefa" onclick="chkDelTarefa('${cl.id}','${sec.id}','${t.id}')">${icoX}</button></div>`;
    return `<div style="display:flex;gap:12px;align-items:center;padding:7px 4px;border-bottom:1px solid var(--line);font-size:13.5px"><span style="width:24px;text-align:right;color:var(--soft);font-size:12px">${i+1}</span><span>${esc(t.nome)}</span></div>`;
  }).join('')||(chkEdit?'<div style="font-size:12.5px;color:var(--soft);padding:2px 0 6px">Sem tarefas — use “Adicionar tarefa”.</div>':'<div style="font-size:12.5px;color:var(--soft);padding:2px 0 8px">Sem tarefas nesta seção.</div>');
  if(chkEdit)return `<div class="chk-sec chk-sec-ed">
     <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
       <input class="input" style="font-weight:700;max-width:340px" value="${esc(sec.titulo)}" onchange="chkRenSecao('${cl.id}','${sec.id}',this.value)"><button class="icon-btn del" title="Remover seção" onclick="chkDelSecao('${cl.id}','${sec.id}')">${icoX}</button>
     </div>
     ${linhas}
     <button class="btn btn-ghost btn-sm" style="margin-top:6px" onclick="chkAddTarefa('${cl.id}','${sec.id}')">${icoPlus} Adicionar tarefa</button>
   </div>`;
  // fora da edição o subtítulo é a sanfona (na edição fica tudo aberto, para editar)
  const fechada=!!chkFechadas()[sec.id],n=(sec.tarefas||[]).length;
  return `<div class="chk-sec${fechada?' fechada':''}" data-sec="${esc(sec.id)}">
     <button type="button" class="chk-sec-h" aria-expanded="${!fechada}" onclick="chkSanf('${esc(sec.id)}',this)">${UX_SVG(CHK_CHEV)}<span class="chk-sec-t">${esc(sec.titulo)}</span><span class="chk-sec-n">${n} ${n===1?'item':'itens'}</span></button>
     <div class="chk-sec-l">${linhas}</div>
   </div>`;
}
function chkCycle(tid,btn){
  const r=chkReg(chkSel,chkDate),cur=r.st[tid]||'',nx=CHK_ORDER[(CHK_ORDER.indexOf(cur)+1)%CHK_ORDER.length];
  if(nx)r.st[tid]=nx;else delete r.st[tid];
  const m=CHK_ST.find(x=>x.k===nx)||CHK_ST[0],ic=btn.querySelector('.chk-ic'),nm=btn.querySelector('.chk-nm');
  if(ic){ic.textContent=m.ic;ic.style.color=m.col;ic.style.borderColor=m.bd;}
  btn.style.borderColor=m.bd;btn.title=m.lbl;
  if(nm)nm.style.cssText='flex:1;'+(nx==='sn'?'text-decoration:line-through;color:var(--soft)':'');
  const cl=DB.checklists.find(c=>c.id===chkSel),s=chkStats(cl,chkDate);
  const p=document.getElementById('chkProg'),pe=document.getElementById('chkPend'),bar=document.getElementById('chkBar');
  if(p)p.textContent=s.ok+'/'+s.tot; if(pe)pe.textContent=s.pend; if(bar)bar.style.width=(s.tot?Math.round(s.ok/s.tot*100):0)+'%';
  save();
}
function chkNova(){DB.checklists=DB.checklists||[];if(!chkEdit||!chkSnap){chkSnapTirar();chkSnapCriadas.clear();}DB.checklists.push({id:uid(),setor:'Nova checklist',periodicidade:'Diária',secoes:[{id:uid(),titulo:'TAREFAS',tarefas:[{id:uid(),nome:'Nova tarefa'}]}]});chkSel=DB.checklists[DB.checklists.length-1].id;chkSnapCriadas.add(chkSel);chkEdit=true;save();viewChecklists();}
function chkRenChecklist(cid,v){const c=DB.checklists.find(x=>x.id===cid);if(c){c.setor=(v||'').trim()||c.setor;save();}}
function chkExcluirChecklist(cid){const c=DB.checklists.find(x=>x.id===cid);if(!c)return;if(!confirm('Excluir a checklist "'+c.setor+'" e todo o histórico dela? Não pode ser desfeito.'))return;DB.checklists=DB.checklists.filter(x=>x.id!==cid);if(DB.checklistReg)delete DB.checklistReg[cid];chkSel=DB.checklists[0]&&DB.checklists[0].id;chkEdit=false;save();viewChecklists();}
function chkAddSecao(cid){const c=DB.checklists.find(x=>x.id===cid);if(!c)return;c.secoes=c.secoes||[];c.secoes.push({id:uid(),titulo:'NOVA SEÇÃO',tarefas:[]});save();viewChecklists();}
function chkRenSecao(cid,sid,v){const c=DB.checklists.find(x=>x.id===cid),s=c&&c.secoes.find(x=>x.id===sid);if(s){s.titulo=(v||'').trim()||s.titulo;save();}}
function chkDelSecao(cid,sid){const c=DB.checklists.find(x=>x.id===cid);if(!c)return;if(!confirm('Remover esta seção e as tarefas dela?'))return;c.secoes=c.secoes.filter(x=>x.id!==sid);save();viewChecklists();}
function chkAddTarefa(cid,sid){const c=DB.checklists.find(x=>x.id===cid),s=c&&c.secoes.find(x=>x.id===sid);if(!s)return;s.tarefas.push({id:uid(),nome:'Nova tarefa'});save();viewChecklists();}
function chkRenTarefa(cid,sid,tid,v){const c=DB.checklists.find(x=>x.id===cid),s=c&&c.secoes.find(x=>x.id===sid),t=s&&s.tarefas.find(x=>x.id===tid);if(t){t.nome=(v||'').trim()||t.nome;save();}}
function chkDelTarefa(cid,sid,tid){const c=DB.checklists.find(x=>x.id===cid),s=c&&c.secoes.find(x=>x.id===sid);if(!s)return;s.tarefas=s.tarefas.filter(x=>x.id!==tid);save();viewChecklists();}
/* ---- Impressão paisagem (grade mensal, design premium) ---- */
function chkInjectPrintCss(){
  if(document.getElementById('chkPrintCss'))return;
  const st=document.createElement('style');st.id='chkPrintCss';st.textContent=`
  #chkPrintArea{display:none}
  @media print{
    @page chklist{size:A4 landscape;margin:0}
    body.print-chk .sidebar,body.print-chk .topbar,body.print-chk .main,body.print-chk #modalRoot,body.print-chk #toastRoot,body.print-chk .backdrop,body.print-chk #adminScreen,body.print-chk #authScreen,body.print-chk #wizScreen,body.print-chk #formAdminScreen{display:none!important}
    body.print-chk #chkPrintArea{display:block!important;page:chklist}
  }
  #chkPrintArea *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;box-sizing:border-box}
  #chkPrintArea{font-family:'Inter',system-ui,Arial,sans-serif;color:#16233f}
  #chkPrintArea .chk-head{display:flex;justify-content:space-between;align-items:center;gap:16px;background:linear-gradient(100deg,#1D3573,#0F1D3A);color:#fff;border-radius:11px;padding:12px 20px;border-bottom:4px solid #A48A57;margin-bottom:9px}
  #chkPrintArea .chk-brand{font-size:9.5px;letter-spacing:2px;text-transform:uppercase;color:#A9BAD8;margin-bottom:3px;font-weight:700}
  #chkPrintArea .chk-title h1{font-size:25px;font-weight:800;letter-spacing:4px;margin:0;font-family:'Inter',system-ui,sans-serif}
  #chkPrintArea .chk-setor{font-size:12.5px;color:#CBB88E;font-weight:600;margin-top:1px}
  #chkPrintArea .chk-meta{display:flex;gap:20px}
  #chkPrintArea .chk-meta div{display:flex;flex-direction:column}
  #chkPrintArea .chk-meta span{font-size:8px;text-transform:uppercase;letter-spacing:1px;color:#9FB0D0}
  #chkPrintArea .chk-meta b{font-size:12.5px;margin-top:1px}
  #chkPrintArea .chk-grid{width:100%;border-collapse:collapse;table-layout:fixed}
  #chkPrintArea .chk-grid th,#chkPrintArea .chk-grid td{border:.5px solid #C7D0E2;text-align:center;height:13px;line-height:1.05;padding:0;overflow:hidden}
  #chkPrintArea .chk-grid thead th{background:#1D3573;color:#fff;font-weight:700;padding:3px 1px;line-height:1.05}
  #chkPrintArea .chk-grid th.c-n,#chkPrintArea .chk-grid td.c-n{width:22px;font-size:7.5px;color:#8391a8}
  #chkPrintArea .chk-grid th.c-t{width:172px}
  #chkPrintArea .chk-grid td.c-t{text-align:left;padding:2px 8px;font-size:9px;white-space:nowrap;text-overflow:ellipsis;color:#1e2c4a}
  #chkPrintArea .chk-grid th.d .dn{font-size:8.5px;font-weight:700}
  #chkPrintArea .chk-grid th.d .dw{font-size:6px;opacity:.75;letter-spacing:.5px}
  /* layout semanal: só 7 colunas → tarefa mais larga e cabeçalhos maiores */
  #chkPrintArea .chk-grid.sem th.c-t{width:320px}
  #chkPrintArea .chk-grid.sem th,#chkPrintArea .chk-grid.sem td{height:19px}
  #chkPrintArea .chk-grid.sem th.d .dn{font-size:10px}
  #chkPrintArea .chk-grid.sem th.d .dw{font-size:7.5px;opacity:.85}
  #chkPrintArea .chk-grid.sem td.c-t{font-size:10px}
  #chkPrintArea .chk-grid td.cell{font-size:9px}
  #chkPrintArea .chk-grid tbody tr:nth-child(even) td.cell{background:#F7F9FC}
  #chkPrintArea .chk-grid td.wk{background:#EDF0F6}
  #chkPrintArea .chk-grid tr.sec td{background:#F0E8D7;border-color:#DCCEAE;height:16px}
  #chkPrintArea .chk-grid tr.sec td.c-t{color:#7A5F2E;font-weight:800;text-transform:uppercase;letter-spacing:.6px;font-size:8.5px}
  #chkPrintArea .chk-grid tr.sec td.wk{background:#E8DCC2}
  #chkPrintArea .chk-leg{display:flex;gap:15px;align-items:center;margin-top:9px;font-size:9px;color:#40506e;flex-wrap:wrap}
  #chkPrintArea .chk-leg i{font-style:normal;font-weight:800;margin-right:3px}
  #chkPrintArea .chk-leg .chk-note{margin-left:auto;color:#93a0b8;font-style:italic}
  #chkPrintArea .chk-obs{margin-top:9px;font-size:9px;color:#40506e;break-inside:avoid}
  #chkPrintArea .chk-obs i{display:block;height:19px;border-bottom:.5px solid #9aa6bd}
  `;document.head.appendChild(st);
}
function chkImprimir(){
  const cl=DB.checklists.find(c=>c.id===chkSel);if(!cl)return;
  const wdAb=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'],pad=n=>String(n).padStart(2,'0');
  const nome=(DB.conta&&DB.conta.restaurante)||'Restaurante';
  const semanal=(chkPeriodo==='semanal');
  let cols=[],periodoLbl='',periodoTit='';
  if(semanal){ // 7 colunas Seg→Dom, sem data fixa (preenchida à mão)
    for(let i=0;i<7;i++)cols.push({l1:wdAb[(i+1)%7],l2:'',wk:(i>=5)});
    periodoTit='Semana';periodoLbl='____/____/______  a  ____/____/______';
  }else{ // dias 1..31, sem mês fixo (escrito à mão)
    for(let d=1;d<=31;d++)cols.push({l1:pad(d),l2:'',wk:false});
    periodoTit='Mês / Ano';periodoLbl='______________ / ________';
  }
  const dayHead=cols.map(c=>`<th class="d${c.wk?' wk':''}"><div class="dn">${c.l1}</div><div class="dw">${c.l2}</div></th>`).join('');
  let n=0;const rows=(cl.secoes||[]).map(s=>{
    const sh=`<tr class="sec"><td class="c-n"></td><td class="c-t">${esc(s.titulo)}</td>${cols.map(c=>`<td class="${c.wk?'wk':''}"></td>`).join('')}</tr>`;
    const tr=(s.tarefas||[]).map(t=>{n++;return `<tr><td class="c-n">${n}</td><td class="c-t" title="${esc(t.nome)}">${esc(t.nome)}</td>${cols.map(c=>`<td class="cell${c.wk?' wk':''}"></td>`).join('')}</tr>`;}).join('');
    return sh+tr;
  }).join('');
  const html=`<div class="chk-doc">
     <div class="chk-head">
       <div><div class="chk-title"><h1>CHECKLIST</h1></div><div class="chk-setor">${esc(cl.setor)}</div></div>
       <div class="chk-meta"><div><span>Restaurante</span><b>${esc(nome)}</b></div><div><span>${periodoTit}</span><b>${periodoLbl}</b></div><div><span>Periodicidade</span><b>${esc(cl.periodicidade||'Diária')}</b></div></div>
     </div>
     <table class="chk-grid${semanal?' sem':''}"><thead><tr><th class="c-n">Nº</th><th class="c-t" style="text-align:left;padding-left:8px">TAREFA</th>${dayHead}</tr></thead><tbody>${rows}</tbody></table>
     <div class="chk-leg"><b>Legenda:</b>
       <span><i style="color:#1E9E6A">✓</i>OK · Realizado</span>
       <span><i style="color:#C9892A">!</i>IN · Insatisfatório</span>
       <span><i style="color:#D2483F">✕</i>NO · Não realizado</span>
       <span><i style="color:#8391a8">–</i>SN · Sem necessidade</span>
       <span class="chk-note">Justifique registros diferentes de OK nas observações.</span>
     </div>
     <div class="chk-obs"><b>Observações</b><i></i><i></i></div>
   </div>`;
  let area=document.getElementById('chkPrintArea');if(!area){area=document.createElement('div');area.id='chkPrintArea';document.body.appendChild(area);}
  area.innerHTML=pgWrap(html,'chk');chkInjectPrintCss();document.body.classList.add('print-chk');
  setTimeout(()=>{window.print();setTimeout(()=>document.body.classList.remove('print-chk'),500);},80);
}

