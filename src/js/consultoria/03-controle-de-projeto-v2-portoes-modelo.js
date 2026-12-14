/* ===================== CONTROLE DE PROJETO v2 · portões, modelo, travado, temas, recorrentes =====================
   Tudo opcional no dado: projeto antigo (sem modelo, sem etapaAtual, sem portão, sem tema) se comporta como antes.
   p.modelo 'essencial'|'completo' (ausente = completo) · p.etapaAtual (ausente = bloqueio desligado) · p.travado {desde,motivo}
   p.travadoHist [] · p.liberacoes [] · p.aberturas {fase:data} · p.recorrentes [] (fora de p.tarefas: não entram no %)
   tarefa: portao (sim/não) · tema (PROJ_TEMAS) · etapaN (1..6; antigas inferem pela ordem das fases) */
const PROJ_TEMAS=[['Sistema','#3E4C7A'],['Financeiro','#1E7F4F'],['Cardápio','#A48A57'],['Estoque','#8A5A2B'],['Buffet','#D2691E'],['Segmento','#6B4FA0'],['Delivery','#C0392B'],['Marketing','#C2185B'],['Equipe','#0E7C86'],['Processos','#5B6B8C']];
function projTemaCor(t){const x=PROJ_TEMAS.find(a=>a[0]===t);return x?x[1]:'#5B6B8C';}
function projTemaTag(t){return t?`<span class="pt-tema" style="background:${projTemaCor(t)}1a;color:${projTemaCor(t)}">${esc(t)}</span>`:'';}
const PROJ_FREQS=[['semanal','Semanal'],['quinzenal','Quinzenal'],['mensal','Mensal'],['trimestral','Trimestral'],['quando','Quando houver'],['reuniao','A cada reunião']];
function projFreqRot(f){const x=PROJ_FREQS.find(a=>a[0]===f);return x?x[1]:(f||'');}
/* Anexo A · [etapa, tema, tarefa, modelo ('a' ambos | 'c' completo), condição ('' | buffet | ifood | delivery)] */
const PLANO_TPL=[
 [1,'Sistema','Integração do PDV do cliente com o Flow','a',''],
 [1,'Financeiro','Implantação dos lançamentos financeiros (receitas, despesas, folha)','a',''],
 [1,'Financeiro','Cadastro da folha e dos custos fixos no Flow','a',''],
 [1,'Financeiro','Taxas de cartão e operadoras cadastradas em Parâmetros','a',''],
 [1,'Cardápio','Cadastro do cardápio no Flow (produtos, categorias e preço de venda)','a',''],
 [1,'Cardápio','Fichas técnicas dos campeões de venda no Flow','a',''],
 [1,'Cardápio','CMV teórico dos campeões, pelas fichas','a',''],
 [1,'Delivery','Primeira alteração no iFood a partir das fichas dos campeões (preço, combos e destaque)','a','ifood'],
 [1,'Buffet','CMV do buffet pelo dia mapeado (peso das cubas, reposições e sobra)','a','buffet'],
 [1,'Marketing','Google Perfil da Empresa revisado (fotos, horário, cardápio, avaliações)','a',''],
 [1,'Marketing','Instagram com rotina de postagem definida e calendário montado','a',''],
 [2,'Estoque','Contagem de estoque inicial, feita manualmente','a',''],
 [2,'Estoque','Implantação do controle de estoque ativo','a',''],
 [2,'Estoque','Controle de compras e recebimento padronizado','a',''],
 [2,'Estoque','Cadastro dos fornecedores com prazo e condição de pagamento','a',''],
 [2,'Estoque','Estoque mínimo definido e lista de compras pelo Flow','a',''],
 [2,'Estoque','Início do controle de desperdício (perdas, vencimento, quebra)','a',''],
 [2,'Financeiro','Apuração do CMV real (com bebida e embalagem)','a',''],
 [2,'Financeiro','Curva ABC de compras','a',''],
 [2,'Financeiro','Primeiro DRE fechado e analisado','a',''],
 [2,'Cardápio','Fichas técnicas do restante do cardápio','a',''],
 [3,'Cardápio','Curva ABC de vendas','a',''],
 [3,'Cardápio','Fichas dos preparados de base (molhos, massas, blends, porcionados)','a',''],
 [3,'Cardápio','Conferência de margem e ajuste de porções e preço','a',''],
 [3,'Cardápio','Engenharia de menu e definição do carro-chefe','a',''],
 [3,'Segmento','Bloco de segmento (mapa do buffet e 80/20, ficha modular, fator de correção)','a',''],
 [3,'Estoque','Plano de redução do desperdício','a',''],
 [3,'Financeiro','Separação de contas PF e PJ e definição do pró-labore','a',''],
 [3,'Financeiro','Ponto de equilíbrio e meta de faturamento mensal','a',''],
 [4,'Delivery','Mapeamento dos canais e receita separada por canal (Bloco 0)','a',''],
 [4,'Delivery','Comissão e taxa em Parâmetros, embalagem na ficha, preço e margem por canal (Bloco 0)','a',''],
 [4,'Delivery','Delivery próprio: custo por entrega, raio e taxa (Bloco A)','a','delivery'],
 [4,'Delivery','Cardápio digital com fotos e descrições','a','delivery'],
 [4,'Delivery','iFood e marketplaces (Bloco B)','a','ifood'],
 [4,'Marketing','Lista de WhatsApp e oferta semanal','a',''],
 [4,'Marketing','Gestão de avaliações no Google e no iFood','a',''],
 [4,'Marketing','Venda casada no balcão','a',''],
 [4,'Marketing','Tráfego pago','a',''],
 [5,'Equipe','Descrição de cargo e rotina do dono','c',''],
 [5,'Equipe','Reunião semanal com a equipe, com número','c',''],
 [5,'Equipe','Metas por função com acompanhamento mensal','c',''],
 [5,'Equipe','Trilha de treinamentos','c',''],
 [5,'Equipe','Perfil do líder, contratação e integração','c',''],
 [6,'Processos','Checklists de abertura e fechamento','c',''],
 [6,'Processos','Fichas operacionais dos campeões','c',''],
 [6,'Processos','Padrão de recebimento e de produção do segmento','c',''],
 [6,'Processos','Plano de produção diário por item, pela venda e pela sobra','c',''],
 [6,'Processos','POPs de boas práticas e segurança dos alimentos','c',''],
 [6,'Processos','Checklist estratégico do dono, semanal','c','']
];
/* Anexo B · [rotina, frequência, etapa em que começa, responsável, condição] */
const PLANO_REC_TPL=[
 ['Reunião de acompanhamento','reuniao',1,'Jamur',''],
 ['Reunião estratégica','mensal',1,'Charles',''],
 ['Registro da reunião, ata e cobrança dos temas de casa','reuniao',1,'Jamur',''],
 ['Conferência do Plano de Guerra','semanal',1,'Jamur',''],
 ['Conferência dos lançamentos do cliente','semanal',1,'Lidera',''],
 ['CMV real do mês','mensal',2,'Lidera',''],
 ['DRE do mês fechado e analisado','mensal',2,'Lidera',''],
 ['Ficha técnica de produto novo ou alterado','quando',2,'Lidera',''],
 ['Revisão de margem e preço pela curva ABC','trimestral',3,'Lidera',''],
 ['Conciliação do repasse do iFood','mensal',4,'Lidera','ifood'],
 ['Acompanhamento do tráfego pago','mensal',4,'Lidera',''],
 ['Acompanhamento das metas por função','mensal',5,'Jamur',''],
 ['Conferência dos checklists no Flow','semanal',6,'Lidera','']
];
function projModelo(p){return (p&&p.modelo==='essencial')?'essencial':'completo';}
function projNNoModelo(p,n){return projModelo(p)==='completo'||(+n||0)<=4;}
function projFasesLista(p){const out=[];((p&&p.tarefas)||[]).forEach(t=>{if(t&&t.fase&&!out.includes(t.fase))out.push(t.fase);});return out;}
function projFaseN(p,fase){if(!fase||fase==='Onboarding')return 0;const ts=((p&&p.tarefas)||[]).filter(t=>t.fase===fase);const c=ts.find(t=>+t.etapaN>0);if(c)return +c.etapaN;
  const m=String(fase).match(/^\s*etapa\s*0?(\d{1,2})\b/i);if(m)return +m[1];const l=projFasesLista(p).filter(f=>f!=='Onboarding');return l.indexOf(fase)+1;}
function projFaseNoModelo(p,fase){return fase==='Onboarding'||projNNoModelo(p,projFaseN(p,fase));}
function projFasesVisiveis(p){return projFasesLista(p).filter(f=>projFaseNoModelo(p,f));}
function projTarefasContam(p){return ((p&&p.tarefas)||[]).filter(x=>x&&x.fase!=='Onboarding'&&projFaseNoModelo(p,x.fase));}
function projBloqueio(p){return !!(p&&p.etapaAtual&&projFasesLista(p).includes(p.etapaAtual));}
/* etapa de um plano sem etapaAtual: sempre na ORDEM do plano, a primeira etapa com tarefa pendente (tarefa feita numa etapa adiante não puxa a etapa) */
function projEtapaInferida(p){const ts=((p&&p.tarefas)||[]).filter(t=>t&&t.fase);if(!ts.length)return '';const fases=[];ts.forEach(t=>{if(!fases.includes(t.fase))fases.push(t.fase);});
  const pendDe=f=>ts.filter(t=>t.fase===f&&!t.feito),feitoDe=f=>ts.filter(t=>t.fase===f&&t.feito);const naoOnb=fases.filter(f=>f!=='Onboarding');
  if(!ts.some(t=>!t.feito))return naoOnb[naoOnb.length-1]||fases[fases.length-1]||'';
  if(pendDe('Onboarding').length&&!naoOnb.some(f=>feitoDe(f).length))return 'Onboarding';
  return naoOnb.find(f=>pendDe(f).length)||fases.find(f=>pendDe(f).length)||'';}
function projEtapaEfetiva(p){return projBloqueio(p)?p.etapaAtual:projEtapaInferida(p);}   // definida pelo consultor ou inferida (planos antigos)
function pgEtapaCliente(p){const l=projFasesVisiveis(p).filter(f=>f!=='Onboarding');if(!l.length)return '';const e=projEtapaEfetiva(p);if(l.includes(e))return e;const ts=(p&&p.tarefas)||[];return l.find(f=>ts.some(t=>t.fase===f&&!t.feito))||l[l.length-1];}   // etapa que o cliente vê aberta (Onboarding não aparece para ele)
function pgFaseAbertaCliente(p,fase){if(fase==='Onboarding')return true;const l=projFasesVisiveis(p);const a=l.indexOf(pgEtapaCliente(p));if(a<0)return projFaseAberta(p,fase);const f=l.indexOf(fase);return f>=0&&f<=a;}   // cliente: nunca vê além da etapa em aberto, mesmo em plano antigo
function pgPodeMarcar(){return !projTravado(pgProj());}
function pgToggle(idx){const P=DB._projeto;const t=P&&Array.isArray(P.tarefas)?P.tarefas[idx]:null;if(!t)return;if(projTravado(P))return toast('Plano travado pela Lidera. Fale com seu consultor.');
  if(!t.feito&&!pgFaseAbertaCliente(P,t.fase))return toast('Esta etapa ainda não foi liberada.');
  t.feito=!t.feito;t.feitoEm=t.feito?hojeISO():'';if(t.feito)t.feitoPor=MEMBRO_NOME||'cliente';else delete t.feitoPor;
  const av=t.feito?projAvancarSePortao(P):'';save();viewMapa();toast(t.feito?'Tarefa concluída'+(av?' · '+av+' liberada':''):'Tarefa reaberta');}
function projFaseAberta(p,fase){if(!projBloqueio(p)||fase==='Onboarding')return true;const l=projFasesVisiveis(p);let a=l.indexOf(p.etapaAtual);if(a<0)a=l.length-1;const f=l.indexOf(fase);return f>=0&&f<=a;}   // etapa atual fora do modelo (ex.: Essencial com etapa 5): tudo que é visível já passou
function projFaseAnterior(p,fase){const l=projFasesVisiveis(p);const k=l.indexOf(fase);return k>0?l[k-1]:'';}
function projProxFase(p,fase){const l=projFasesVisiveis(p);const k=l.indexOf(fase);return (k>=0&&k<l.length-1)?l[k+1]:'';}
function projPortao(p,fase){const ts=((p&&p.tarefas)||[]).filter(t=>t.fase===fase);const g=ts.filter(t=>t.portao);const lista=g.length?g:ts;return {tot:lista.length,feitas:lista.filter(t=>t.feito).length,explicito:g.length>0};}
function projPortaoFechado(p,fase){const g=projPortao(p,fase);return g.tot>0&&g.feitas===g.tot;}
function projTravado(p){return !!(p&&p.travado&&p.travado.desde);}
function projTravadoDias(p){return projTravado(p)?Math.max(0,gpDias(p.travado.desde,hojeISO())||0):0;}
function projQuem(){return (PERFIL&&(PERFIL.nome||PERFIL.email))||'Lidera';}
function projRecs(p){if(!p)return [];if(!Array.isArray(p.recorrentes))p.recorrentes=[];return p.recorrentes;}
function projRecProxPrazo(freq,base){base=base||hojeISO();return freq==='semanal'?diasSoma(base,7):freq==='quinzenal'?diasSoma(base,14):freq==='mensal'?mesesSoma(base,1):freq==='trimestral'?mesesSoma(base,3):'';}
function projRecVisivel(p,r){return projNNoModelo(p,r.inicioN||1);}
function projRecAtiva(p,r){return !!r.ativa||!projBloqueio(p);}   // sem bloqueio (projeto antigo) todas as recorrentes do modelo já rodam
function projRecAtivar(p){if(!projBloqueio(p))return;const n=projFaseN(p,p.etapaAtual);projRecs(p).forEach(r=>{if(!r.ativa&&(+r.inicioN||1)<=n&&projRecVisivel(p,r)){r.ativa=true;r.ativaEm=hojeISO();if(!r.prazo)r.prazo=projRecProxPrazo(r.freq,hojeISO());}});}
function projAbrirFase(p,fase,modo,extra){p.etapaAtual=fase;p.aberturas=p.aberturas||{};if(!p.aberturas[fase])p.aberturas[fase]=hojeISO();
  if(modo==='liberada'){p.liberacoes=p.liberacoes||[];p.liberacoes.push(Object.assign({fase,em:hojeISO(),quem:projQuem()},extra||{}));}projRecAtivar(p);}
function projAvancarSePortao(p){if(!projBloqueio(p)||projTravado(p))return '';let aberta='',guard=0;
  while(guard++<12){const cur=p.etapaAtual;if(!projPortaoFechado(p,cur))break;const prox=projProxFase(p,cur);if(!prox)break;projAbrirFase(p,prox,'auto');aberta=prox;}return aberta;}
function projPodeMarcar(p,t){return !!t&&(t.feito||projFaseAberta(p,t.fase));}
function projBloqueioMsg(p,fase){const ant=projFaseAnterior(p,fase)||p.etapaAtual||'';return 'Abre quando a '+(ant==='Onboarding'?'etapa Onboarding':ant)+' for concluída';}
let _ptTema='';
function projTemaFiltro(v){_ptTema=v||'';renderAdminMain();}
function projTema(id,v){const o=projCur();if(!o)return;const t=projEnsure(o).tarefas.find(x=>x.id===id);if(!t)return;t.tema=v||'';renderAdminMain();projSaveOrg(o);}
function projPortaoToggle(id){const o=projCur();if(!o)return;const p=projEnsure(o);const t=p.tarefas.find(x=>x.id===id);if(!t)return;t.portao=!t.portao;const av=projAvancarSePortao(p);renderAdminMain();renderAdminList();projSaveOrg(o);if(av)toast('Portão fechado: '+av+' aberta');}
function projModeloSet(v){const o=projCur();if(!o)return;const p=projEnsure(o);v=v==='essencial'?'essencial':'completo';if(projModelo(p)===v){p.modelo=v;return;}
  p.modelo=v;let n=0;
  if(v==='completo'&&!projFasesLista(p).some(f=>projFaseN(p,f)>=5)&&p._tpl){const op=p.tplOpts||{};PLANO_TPL.filter(x=>x[0]>=5&&(!x[4]||op[x[4]])).forEach((x,i)=>{p.tarefas.push(projTplTarefa(x,i));n++;});
    PLANO_REC_TPL.filter(x=>x[2]>=5&&(!x[4]||op[x[4]])).forEach(x=>{if(!projRecs(p).some(r=>r.titulo===x[0]))projRecs(p).push(projTplRec(x));});}
  renderAdminMain();renderAdminList();projSaveOrg(o);toast(v==='completo'?('PLL Scale: Etapas 5 e 6 '+(n?'criadas, ':'')+'visíveis e bloqueadas até a vez delas'):'PLL Evolution: Etapas 5 e 6 ficam fora do plano e do percentual');}
function projEtapaAtualSet(v){const o=projCur();if(!o)return;const p=projEnsure(o);
  if(!v){delete p.etapaAtual;renderAdminMain();renderAdminList();projSaveOrg(o);return toast('Bloqueio de etapas desligado');}
  if(!projFasesLista(p).includes(v))return;projAbrirFase(p,v,'manual');renderAdminMain();renderAdminList();projSaveOrg(o);toast('Etapa atual: '+v+'. As etapas seguintes ficam bloqueadas.');}
function projLiberar(){const o=projCur();if(!o)return;const p=projEnsure(o);if(!projBloqueio(p))return;const prox=projProxFase(p,p.etapaAtual);if(!prox)return toast('Não há próxima etapa para liberar');
  const g=projPortao(p,p.etapaAtual);
  modal(`<div class="modal-head"><h3>Liberar ${esc(prox)}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body"><div class="alert alert-amber" style="margin-bottom:10px">${icoWarn}<div>O portão da ${esc(p.etapaAtual)} ainda não fechou (${g.feitas} de ${g.tot}). Liberar abre a ${esc(prox)} mesmo assim e fica registrado quem liberou, quando e por quê.</div></div>
    <div class="field"><label>Motivo (obrigatório)</label><textarea class="input" id="pl_motivo" rows="3" placeholder="Ex.: cliente entregou fora do Flow, combinado na reunião de 20/10"></textarea></div></div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="projLiberarExec('${esc(prox)}')">Liberar etapa</button></div>`);setTimeout(()=>{const e=$('#pl_motivo');if(e)e.focus();},40);}
function projLiberarExec(prox){const o=projCur();if(!o)return;const p=projEnsure(o);const m=(($('#pl_motivo')||{}).value||'').trim();if(!m)return toast('Informe o motivo da liberação');
  projAbrirFase(p,prox,'liberada',{motivo:m,de:p.liberacoes&&p.liberacoes.length?undefined:undefined});const av=projAvancarSePortao(p);closeModal();renderAdminMain();renderAdminList();projSaveOrg(o);toast(prox+' liberada por '+projQuem()+(av?' · '+av+' também abriu (portão já fechado)':''));}
function projTravarModal(){const o=projCur();if(!o)return;const p=projEnsure(o);
  modal(`<div class="modal-head"><h3>Travar projeto</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body"><div class="gp-mini" style="margin-bottom:10px">Travado = o cliente não entregou o que o portão pede. O projeto continua aceitando lançamentos e as tarefas recorrentes; só o avanço de etapa para.</div>
    <div class="field"><label>Motivo: o que falta e de quem (obrigatório)</label><textarea class="input" id="pt_motivo" rows="3" placeholder="Ex.: faltam as fichas dos campeões, com o dono">${esc((p.travado&&p.travado.motivo)||'')}</textarea></div></div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" style="background:var(--red);border-color:var(--red)" onclick="projTravarExec()">Travar</button></div>`);setTimeout(()=>{const e=$('#pt_motivo');if(e)e.focus();},40);}
function projTravarExec(){const o=projCur();if(!o)return;const p=projEnsure(o);const m=(($('#pt_motivo')||{}).value||'').trim();if(!m)return toast('Informe o motivo');
  if(projTravado(p))p.travado.motivo=m;else p.travado={desde:hojeISO(),motivo:m,quem:projQuem()};closeModal();renderAdminMain();renderAdminList();projSaveOrg(o);toast('Projeto travado');}
function projDestravar(){const o=projCur();if(!o)return;const p=projEnsure(o);if(!projTravado(p))return;if(!confirm('Destravar o projeto de "'+(o.nome||'')+'"?\n\nO período travado fica guardado no histórico.'))return;
  p.travadoHist=p.travadoHist||[];p.travadoHist.push({inicio:p.travado.desde,fim:hojeISO(),motivo:p.travado.motivo||'',quem:p.travado.quem||'',destravouPor:projQuem()});delete p.travado;
  const av=projAvancarSePortao(p);renderAdminMain();renderAdminList();projSaveOrg(o);toast('Projeto destravado'+(av?' · '+av+' aberta (portão já estava fechado)':''));}
/* template (Anexos A, B e C) */
function projTplTarefa(x,i){return {id:'t'+Date.now().toString(36)+x[0]+'_'+i+Math.random().toString(36).slice(2,5),titulo:x[2],fase:'Etapa '+x[0],etapaN:x[0],tema:x[1],portao:!x[4],feito:false,prazo:'',resp:''};}
function projTplRec(x){return {id:'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),titulo:x[0],freq:x[1],inicioN:x[2],resp:x[3],ativa:false,prazo:'',hist:[]};}
function projOnbTplSeed(){return PROJ_ONB_TPL.map((x,ti)=>({id:'ob'+ti+'_'+Date.now().toString(36),titulo:x[0],fase:'Onboarding',feito:false,prazo:'',resp:x[1]}));}
function projTplModal(){const o=projCur();if(!o)return;const p=projEnsure(o);const cad=cadDe(o);const seg=lmNorm(cad.segmento||'');
  const ja=p.tarefas.filter(t=>t.fase!=='Onboarding').length;
  const chk=(id,rot,on,sub)=>`<label style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line);cursor:pointer"><input type="checkbox" id="${id}" ${on?'checked':''} style="width:18px;height:18px;margin-top:1px"><div><div style="font-weight:600;font-size:13.5px">${rot}</div><div class="gp-mini">${sub}</div></div></label>`;
  modal(`<div class="modal-head"><h3>Criar Plano de Guerra</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="field"><label>Programa</label><div class="gp-seg" id="tpl_modelo"><button class="on" data-v="essencial" onclick="projTplSeg(this)">PLL Evolution · Etapas 1 a 4</button><button data-v="completo" onclick="projTplSeg(this)">PLL Scale · Etapas 1 a 6</button></div></div>
    ${chk('tpl_buffet','É buffet?',/buffet|quilo|self/.test(seg),'Entra o CMV do buffet pelo dia mapeado (Etapa 1)')}
    ${chk('tpl_ifood','Tem iFood ou marketplace?',true,'Entram a primeira alteração no iFood (Etapa 1), o Bloco B (Etapa 4) e a conciliação do repasse')}
    ${chk('tpl_delivery','Tem delivery próprio?',false,'Entram o Bloco A e o cardápio digital (Etapa 4)')}
    <div class="gp-mini" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">Cria as tarefas pontuais com etapa, tema, portão e ordem, as rotinas recorrentes da Lidera e o onboarding padrão${p.tarefas.some(t=>t.fase==='Onboarding'&&(t.feito||t.prazo))?' (o onboarding atual já tem andamento e será mantido)':''}. Depois dá para incluir, editar e excluir tarefas normalmente.${ja?`<br><b style="color:var(--amber)">Este projeto já tem ${ja} tarefa(s) fora do Onboarding; elas serão mantidas e as novas entram junto.</b>`:''}</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="projTplAplicar()">Criar plano</button></div>`);}
function projTplSeg(b){[...b.parentElement.querySelectorAll('button')].forEach(x=>x.classList.toggle('on',x===b));}
function projTplAplicar(){const o=projCur();if(!o)return;const p=projEnsure(o);
  const modelo=((document.querySelector('#tpl_modelo button.on')||{}).dataset||{}).v||'essencial';const op={buffet:!!($('#tpl_buffet')||{}).checked,ifood:!!($('#tpl_ifood')||{}).checked,delivery:!!($('#tpl_delivery')||{}).checked};
  const ob=p.tarefas.filter(t=>t.fase==='Onboarding');const resto=p.tarefas.filter(t=>t.fase!=='Onboarding');
  const novoOb=(!ob.length||ob.every(t=>!t.feito&&!t.prazo))?projOnbTplSeed():ob;
  const novas=PLANO_TPL.filter(x=>(modelo==='completo'||x[3]==='a')&&(!x[4]||op[x[4]])).map((x,i)=>projTplTarefa(x,i));
  p.tarefas=novoOb.concat(resto,novas);p.modelo=modelo;p.tplOpts=op;p._tpl=true;p._obV2=true;
  const recs=projRecs(p);PLANO_REC_TPL.filter(x=>(modelo==='completo'||x[2]<=4)&&(!x[4]||op[x[4]])).forEach(x=>{if(!recs.some(r=>r.titulo===x[0]))recs.push(projTplRec(x));});
  if(!p.etapaAtual){projAbrirFase(p,'Onboarding','auto');}
  const av=projAvancarSePortao(p);
  closeModal();renderAdminMain();renderAdminList();projSaveOrg(o);toast('Plano criado: '+novas.length+' tarefas, '+recs.length+' rotinas recorrentes'+(av?' · '+av+' já aberta':''));}
/* recorrentes */
function projRecConcluir(id){const o=projCur();if(!o)return;const p=projEnsure(o);const r=projRecs(p).find(x=>x.id===id);if(!r)return;const h=hojeISO();
  r.hist=r.hist||[];r.hist.push({prazo:r.prazo||'',feitoEm:h,quem:projQuem()});r.ultimo=h;r.prazo=projRecProxPrazo(r.freq,r.prazo&&r.prazo>h?r.prazo:h);r.ativa=true;
  renderAdminMain();projSaveOrg(o);toast('Ocorrência concluída'+(r.prazo?' · próxima até '+fmtDataBR(r.prazo):''));}
function projRecPrazo(id,v){const o=projCur();if(!o)return;const r=projRecs(projEnsure(o)).find(x=>x.id===id);if(!r)return;r.prazo=v||'';projSaveOrg(o);}
function projRecCampo(id,k,v){const o=projCur();if(!o)return;const r=projRecs(projEnsure(o)).find(x=>x.id===id);if(!r)return;r[k]=(k==='inicioN')?(+v||1):(v||'');if(k==='freq'&&r.ativa&&!r.prazo)r.prazo=projRecProxPrazo(r.freq,hojeISO());renderAdminMain();projSaveOrg(o);}
function projRecDel(id){const o=projCur();if(!o)return;const p=projEnsure(o);const r=projRecs(p).find(x=>x.id===id);if(!r)return;if(!confirm('Excluir a rotina "'+r.titulo+'"?'))return;p.recorrentes=projRecs(p).filter(x=>x.id!==id);renderAdminMain();projSaveOrg(o);}
function projRecAdd(){modal(`<div class="modal-head"><h3>Nova tarefa recorrente</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
   <div class="field"><label>Rotina</label><input class="input" id="pr_tit" placeholder="Ex.: Conferência dos lançamentos do cliente"></div>
   <div class="grid-2"><div class="field"><label>Frequência</label><select class="input" id="pr_freq">${PROJ_FREQS.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></div>
   <div class="field"><label>Começa na</label><select class="input" id="pr_ini">${[1,2,3,4,5,6].map(n=>`<option value="${n}">Etapa ${n}</option>`).join('')}</select></div></div>
   <div class="field"><label>Responsável</label><input class="input" id="pr_resp" list="proj_resp_opts" placeholder="Ex.: Jamur, Charles, Lidera"></div>
   <div class="gp-mini">Recorrentes não contam no percentual e não travam etapa. A primeira ocorrência nasce quando a etapa de início abre.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="projRecAddSave()">Adicionar</button></div>`);setTimeout(()=>{const e=$('#pr_tit');if(e)e.focus();},40);}
function projRecAddSave(){const o=projCur();if(!o)return;const p=projEnsure(o);const tit=(($('#pr_tit')||{}).value||'').trim();if(!tit)return toast('Informe a rotina');
  projRecs(p).push({id:'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),titulo:tit,freq:($('#pr_freq')||{}).value||'mensal',inicioN:+(($('#pr_ini')||{}).value||1),resp:(($('#pr_resp')||{}).value||'').trim(),ativa:false,prazo:'',hist:[]});
  projRecAtivar(p);closeModal();renderAdminMain();projSaveOrg(o);}
function projRecorrentesHTML(o,p){const h=hojeISO();const mob=ehMobile();const recs=projRecs(p).filter(r=>projRecVisivel(p,r));
  const rows=recs.slice().sort((a,b)=>((a.inicioN||1)-(b.inicioN||1))||(a.titulo||'').localeCompare(b.titulo||'','pt')).map(r=>{const ativa=projRecAtiva(p,r);const atras=ativa&&r.prazo&&r.prazo<h;const n=(r.hist||[]).length;
    return `<div class="pt-rec ${ativa?'':'off'}">
      <button class="gp-check ${ativa?'':'dis'}" title="${ativa?'Concluir esta ocorrência e gerar a próxima':'Ainda não começou: nasce quando a Etapa '+(r.inicioN||1)+' abrir'}" ${ativa?`onclick="projRecConcluir('${r.id}')"`:'disabled'}>${icoGpCheck}</button>
      <input class="inp t" value="${esc(r.titulo||'')}" onchange="projRecCampo('${r.id}','titulo',this.value)" title="Clique para editar">
      ${mob?'<div class="r2">':''}
      <select class="inp sel" onchange="projRecCampo('${r.id}','freq',this.value)" title="Frequência">${PROJ_FREQS.map(([v,l])=>`<option value="${v}" ${r.freq===v?'selected':''}>${l}</option>`).join('')}</select>
      <select class="inp sel" onchange="projRecCampo('${r.id}','inicioN',this.value)" title="Etapa em que começa">${[1,2,3,4,5,6].filter(n=>projNNoModelo(p,n)).map(n=>`<option value="${n}" ${(r.inicioN||1)===n?'selected':''}>desde a Etapa ${n}</option>`).join('')}</select>
      <input class="inp" list="proj_resp_opts" value="${esc(r.resp||'')}" placeholder="Responsável" onchange="projRecCampo('${r.id}','resp',this.value)">
      ${ativa?(r.freq==='quando'||r.freq==='reuniao')?`<span class="gp-mini" style="white-space:nowrap">${r.freq==='reuniao'?'na próxima reunião':'quando houver'}${r.ultimo?' · última '+fmtDataBR(r.ultimo).slice(0,5):''}</span>`
        :`<input type="date" class="inp ${atras?'late':''}" value="${r.prazo||''}" onchange="projRecPrazo('${r.id}',this.value)" title="${atras?'Atrasada '+gpHa(r.prazo):'Prazo desta ocorrência'}${r.ultimo?' · última '+fmtDataBR(r.ultimo):''}">`
        :`<span class="gp-mini" style="white-space:nowrap">começa na Etapa ${r.inicioN||1}</span>`}
      <span class="gp-mini" style="white-space:nowrap" title="Ocorrências concluídas">${n?n+'×':''}</span>
      ${mob?'</div>':''}<button class="del" title="Excluir rotina" onclick="projRecDel('${r.id}')">${icoTrash}</button></div>`;}).join('');
  return `<div class="card card-pad" style="margin-top:14px;padding:${mob?'12px 14px':'14px 20px'}">
    <div class="section-head" style="margin-bottom:6px"><div><div class="ttl">Tarefas recorrentes da Lidera</div><div class="desc">Rodam o projeto inteiro. Não contam no percentual e não travam etapa. Concluir uma ocorrência gera a próxima com prazo.</div></div><button class="btn btn-ghost btn-sm" onclick="projRecAdd()">${icoPlus} Nova recorrente</button></div>
    ${rows||`<div class="gp-mini">Nenhuma rotina recorrente. Use "Criar Plano de Guerra" ou "Nova recorrente".</div>`}</div>`;}
let _ptOpen={};
function projetoHTML(o){const p=projEnsure(o);const pct=projPct(p);const atr=projAtrasadas(p);const h=hojeISO();const cont=projTarefasContam(p);const feitas=cont.filter(x=>x.feito).length;
  const info=gpInfo(o);const mob=ehMobile();const bloq=projBloqueio(p);const trav=projTravado(p);const modelo=projModelo(p);
  const fasesTodas=[];p.tarefas.forEach(t=>{let g=fasesTodas.find(f=>f.nome===t.fase);if(!g){g={nome:t.fase,itens:[]};fasesTodas.push(g);}g.itens.push(t);});
  const fases=fasesTodas.filter(f=>projFaseNoModelo(p,f.nome));const ocultas=fasesTodas.length-fases.length;
  const etapaRef=bloq?p.etapaAtual:info.etapa;
  const proxFase=bloq?projProxFase(p,p.etapaAtual):'';
  // sugestões de responsável: a Lidera, o dono e quem está na Equipe do restaurante
  const respOpts=[...new Set(['Lidera','Cliente','Jamur','Charles'].concat((((o.dados||{}).equipe)||[]).map(m=>(m&&m.nome||'').trim()).filter(Boolean)))];
  const temasUsados=[...new Set(p.tarefas.map(t=>t.tema).filter(Boolean))];
  let html=`<datalist id="proj_resp_opts">${respOpts.map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>
  <div class="card card-pad" style="padding:${mob?'14px':'16px 22px'}">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
      <div style="font-weight:700">Progresso do projeto <span class="gp-mini">(só tarefas pontuais${modelo==='essencial'?' das Etapas 1 a 4, PLL Evolution':''}; Onboarding e recorrentes não contam)</span></div>
      <div style="font-size:12.5px;color:var(--soft)">${feitas}/${cont.length} tarefas${atr?` · <span style="color:var(--red);font-weight:600">${atr} atrasada${atr>1?'s':''}</span>`:''}</div>
    </div>
    <div style="display:flex;align-items:center;gap:12px"><div class="gp-prog ${pct>=100?'done':''}" style="height:10px"><i style="width:${pct}%"></i></div><div style="font-weight:700;font-size:18px;font-family:var(--font-num);font-variant-numeric:tabular-nums;color:${pct>=100?'var(--green)':'var(--navy)'}">${pct}%</div></div>
    <div class="pt-ctl">
      <label class="pt-ctl-f"><span>Programa</span><select class="input" onchange="projModeloSet(this.value)" title="PLL Evolution = Etapas 1 a 4 · PLL Scale = Etapas 1 a 6"><option value="essencial" ${modelo==='essencial'?'selected':''}>PLL Evolution · 1 a 4</option><option value="completo" ${modelo==='completo'?'selected':''}>PLL Scale · 1 a 6</option></select></label>
      <label class="pt-ctl-f"><span>Etapa atual</span><select class="input" onchange="projEtapaAtualSet(this.value)" title="Define a etapa que aceita marcar tarefas. As seguintes ficam bloqueadas até o portão fechar ou alguém liberar."><option value="">${bloq?'Desligar bloqueio (todas abertas)':'Sem bloqueio · automática'+(info.etapa?' ('+esc(info.etapa)+')':'')}</option>${fases.map(f=>`<option value="${esc(f.nome)}" ${bloq&&p.etapaAtual===f.nome?'selected':''}>${esc(f.nome)}</option>`).join('')}</select></label>
      ${bloq?(proxFase?`<button class="btn btn-ghost btn-sm" onclick="projLiberar()" title="Abre a ${esc(proxFase)} sem fechar o portão. Pede motivo e registra quem liberou.">🔓 Liberar ${esc(proxFase)}</button>`:`<span class="gp-mini">última etapa do modelo</span>`):''}
      ${trav?`<span class="tag tag-red" title="${esc(p.travado.motivo||'')}">🔒 Travado há ${projTravadoDias(p)} dia${projTravadoDias(p)===1?'':'s'}</span><button class="btn btn-ghost btn-sm" onclick="projTravarModal()" title="Editar o motivo">Motivo</button><button class="btn btn-primary btn-sm" onclick="projDestravar()">Destravar</button>`
        :`<button class="btn btn-ghost btn-sm" onclick="projTravarModal()" title="Marca que o cliente não entregou o que o portão pede. Só o avanço de etapa para.">Travar projeto</button>`}
      ${(info.soOnb||!p.tarefas.length)?`<button class="btn btn-primary btn-sm" onclick="projTplModal()" title="Cria as tarefas do modelo Lidera (etapas, temas, portões, rotinas e onboarding)">${icoPlus} Criar Plano de Guerra</button>`:''}
    </div>
    ${trav?`<div class="alert alert-red" style="margin:10px 0 0">${icoWarn}<div><b>Travado desde ${fmtDataBR(p.travado.desde)}.</b> ${esc(p.travado.motivo||'')}<div class="gp-mini" style="margin-top:2px">Lançamentos e recorrentes seguem normais; a próxima etapa só abre depois de destravar.</div></div></div>`:''}
    ${bloq?'':`<div class="gp-mini" style="margin-top:8px">Bloqueio de etapas desligado: qualquer tarefa pode ser marcada. Para ligar, escolha a etapa atual acima.</div>`}
    ${ocultas?`<div class="gp-mini" style="margin-top:4px">${ocultas} etapa${ocultas>1?'s':''} fora do PLL Evolution (5 e 6) ${ocultas>1?'ficam':'fica'} oculta${ocultas>1?'s':''} e fora do percentual. Troque para PLL Scale para ver.</div>`:''}
    ${(p.liberacoes||[]).length?`<details style="margin-top:8px"><summary class="gp-mini" style="cursor:pointer">${p.liberacoes.length} liberação(ões) de etapa registrada(s)</summary><div class="gp-mini" style="margin-top:4px">${p.liberacoes.slice().reverse().map(l=>`• ${esc(l.fase)} liberada em ${fmtDataBR(l.em)} por ${esc(l.quem||'')}: ${esc(l.motivo||'')}`).join('<br>')}</div></details>`:''}
    ${(p.travadoHist||[]).length?`<details style="margin-top:4px"><summary class="gp-mini" style="cursor:pointer">${p.travadoHist.length} período(s) travado(s) no histórico</summary><div class="gp-mini" style="margin-top:4px">${p.travadoHist.slice().reverse().map(x=>`• ${fmtDataBR(x.inicio)} a ${fmtDataBR(x.fim)} (${gpDias(x.inicio,x.fim)} dias): ${esc(x.motivo||'')}`).join('<br>')}</div></details>`:''}
    ${p.tarefas.length?'':`<div class="alert alert-amber" style="margin:12px 0 0">${icoWarn}<div>Este cliente ainda não tem plano de projeto. Use "Criar Plano de Guerra", crie a primeira etapa abaixo ou importe um PDF.</div></div>`}
    ${info.soOnb?`<div class="alert alert-amber" style="margin:12px 0 0;align-items:center">${icoWarn}<div style="flex:1">${info.etapa===GP_AGUARDA?'Onboarding concluído. ':'Por enquanto só o Onboarding está no plano. '}Crie o Plano de Guerra pelo modelo da Lidera ou importe o PDF.</div><label class="btn btn-ghost btn-sm" style="cursor:pointer;flex:0 0 auto">${icoGpDoc} Importar PDF<input type="file" accept="application/pdf,.pdf" style="display:none" onchange="projImportarPdf(this)"></label></div>`:''}
    ${temasUsados.length?`<div class="pt-temas"><span class="gp-mini">Tema:</span><button class="pt-tema ${_ptTema?'':'on'}" style="background:#EEF0F4;color:var(--muted)" onclick="projTemaFiltro('')">Todos</button>${PROJ_TEMAS.filter(([t])=>temasUsados.includes(t)).map(([t,c])=>`<button class="pt-tema ${_ptTema===t?'on':''}" style="background:${c}1a;color:${c}" onclick="projTemaFiltro('${t}')">${t}</button>`).join('')}</div>`:''}
  </div>`;
  const temaSel=t=>`<select class="inp tema" style="color:${t.tema?projTemaCor(t.tema):'var(--soft)'}" onchange="projTema('${t.id}',this.value)" title="Tema da tarefa"><option value="">tema</option>${PROJ_TEMAS.map(([x])=>`<option value="${x}" ${t.tema===x?'selected':''}>${x}</option>`).join('')}</select>`;
  fases.forEach(f=>{const done=f.itens.filter(x=>x.feito).length;const pend=f.itens.length-done;const fa=esc(f.nome);const faseArg=f.nome.replace(/['"\\]/g,'');const cur=f.nome===etapaRef;
    const aberta=projFaseAberta(p,f.nome);const g=projPortao(p,f.nome);const n=projFaseN(p,f.nome);
    const late=f.itens.filter(t=>!t.feito&&t.prazo&&t.prazo<h).length;const key=o.id+'|'+f.nome;const abertaUI=(key in _ptOpen)?_ptOpen[key]:(pend>0&&(aberta||!bloq));
    const w=f.itens.length?Math.round(done/f.itens.length*100):0;const itens=_ptTema?f.itens.filter(t=>t.tema===_ptTema):f.itens;
    html+=`<details class="pt-fase ${cur?'cur':''} ${aberta?'':'lock'}" ${abertaUI?'open':''} ontoggle="_ptOpen['${esc(key)}']=this.open" ondragover="projDragOver(event)" ondragleave="projDragLeave(event)" ondrop="projDropFase(event,'${fa}')">
      <summary draggable="true" ondragstart="projDragStart(event,'fase','${fa}')" ondragend="projDragEnd(event)" title="Clique para abrir ou recolher a etapa. Arraste para reordenar.">
        <span class="car">${icoGpChev}</span>
        <input class="ttl" value="${fa}" onclick="event.preventDefault();event.stopPropagation()" onkeydown="if(event.key==='Enter')this.blur()" onchange="projRenameFase('${fa}',this.value)" title="Clique para renomear a etapa">
        ${cur?`<span class="tag tag-gold">etapa atual</span>`:''}${aberta?'':`<span class="tag tag-gray" title="${esc(projBloqueioMsg(p,f.nome))}">🔒 bloqueada</span>`}${f.nome==='Onboarding'?`<span class="tag tag-gray">não conta no %</span>`:''}${late?`<span class="tag tag-red">${late} atrasada${late>1?'s':''}</span>`:''}${(pend===0&&f.itens.length)?`<span class="tag tag-green">concluída</span>`:''}
        ${f.nome!=='Onboarding'?`<span class="pt-gate-cnt ${g.tot&&g.feitas===g.tot?'ok':''}" title="${g.explicito?'Tarefas de portão concluídas. Quando todas fecham, a próxima etapa abre sozinha.':'Nenhuma tarefa marcada como portão: todas as tarefas da etapa contam como portão.'}">Portão: ${g.feitas} de ${g.tot}</span>`:''}
        <span class="pt-ref" onclick="event.preventDefault();event.stopPropagation()" title="Data de referência para concluir a etapa: cerca de 1 mês por etapa, contada da entrada do cliente (${fmtDataBR(projRefBase(o))}). Clique na data para ajustar."><span class="${(pend>0&&projRefEtapa(o,f.nome,fases.map(x=>x.nome))<h)?'late':''}">ref.</span><input type="date" class="inp" value="${projRefEtapa(o,f.nome,fases.map(x=>x.nome))}" onchange="projRefSet('${fa}',this.value)"></span>
        <span class="cnt"><span class="gp-prog ${w>=100?'done':''}"><i style="width:${w}%"></i></span>${done}/${f.itens.length}</span>
        ${mob?'':`<button class="icon-btn" title="Definir o responsável de todas as tarefas desta etapa de uma vez" onclick="event.preventDefault();event.stopPropagation();projRespFase('${fa}')">${icoGpUsers}</button>
        <button class="icon-btn" title="Excluir a etapa inteira e as tarefas dela" style="color:var(--red)" onclick="event.preventDefault();event.stopPropagation();projDelFase('${fa}')">${icoTrash}</button>`}
      </summary>
      <div class="body">${aberta?'':`<div class="pt-lockmsg">🔒 ${esc(projBloqueioMsg(p,f.nome))}. Tarefas já concluídas aqui continuam concluídas.</div>`}${(_ptTema&&!itens.length)?`<div class="gp-mini" style="padding:6px 0">Nenhuma tarefa do tema ${esc(_ptTema)} nesta etapa.</div>`:''}`;
    itens.forEach(t=>{const over=!t.feito&&t.prazo&&t.prazo<h;const pode=projPodeMarcar(p,t);
      html+=`<div class="pt-row ${t.feito?'done':''}" data-id="${t.id}" ondragover="projDragOver(event)" ondragleave="projDragLeave(event)" ondrop="projDropTask(event,'${t.id}')">
        <span class="drag" draggable="true" ondragstart="projDragStart(event,'task','${t.id}')" ondragend="projDragEnd(event)" title="Arrastar tarefa">⠿</span>
        <input type="checkbox" ${t.feito?'checked':''} ${pode?'':'disabled'} onchange="projToggle('${t.id}')" title="${t.feito?'Concluída'+(t.feitoEm?' em '+fmtDataBR(t.feitoEm):''):pode?'Marcar como concluída':esc(projBloqueioMsg(p,t.fase))}">
        <div class="tt"><input class="inp t" value="${esc(t.titulo)}" onchange="projRename('${t.id}',this.value)" title="Clique para editar a descrição">${t.portao?`<span class="pt-gate" title="Tarefa de portão: precisa estar concluída para a próxima etapa abrir">portão</span>`:''}</div>
        ${mob?`<button class="del" title="Excluir tarefa" onclick="projDel('${t.id}')">${icoTrash}</button><div class="r2">`:''}
        ${temaSel(t)}
        <input class="inp" list="proj_resp_opts" value="${esc(t.resp||'')}" placeholder="Responsável" title="Quem é responsável por esta tarefa" onchange="projResp('${t.id}',this.value)">
        ${t.feito?`<span class="pt-done" title="Dia em que a atividade foi encerrada${t.prazo?' · prazo era '+fmtDataBR(t.prazo):''}">✓ em<input type="date" class="inp" value="${t.feitoEm||''}" onchange="projFeitoEm('${t.id}',this.value)"></span>`
        :`<input type="date" class="inp ${over?'late':''}" value="${t.prazo||''}" onchange="projPrazo('${t.id}',this.value)" title="${over?'Atrasada '+gpHa(t.prazo):'Prazo'}">`}
        ${f.nome==='Onboarding'?'<span></span>':`<button class="pt-gate-btn ${t.portao?'on':''}" title="${t.portao?'Tirar do portão':'Marcar como tarefa de portão'}" onclick="projPortaoToggle('${t.id}')">⚑</button>`}
        ${mob?`${over?`<span class="pt-late">atrasada</span>`:''}</div>`:`<button class="del" title="Excluir tarefa" onclick="projDel('${t.id}')">${icoTrash}</button>`}
      </div>`;});
    html+=`<div style="display:flex;gap:8px;flex-wrap:nowrap;margin-top:8px;align-items:center"><button class="btn btn-ghost btn-sm" onclick="projAdd('${faseArg}')">${icoPlus} Nova tarefa</button>${mob?`<button class="btn btn-ghost btn-sm" onclick="projRespFase('${fa}')">${icoGpUsers} Responsável</button><button class="icon-btn" title="Excluir a etapa inteira" style="color:var(--red);margin-left:auto" onclick="projDelFase('${fa}')">${icoTrash}</button>`:''}</div></div></details>`;});
  html+=`<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn btn-ghost btn-sm" onclick="projAdd('')">${icoPlus} Nova etapa / tarefa avulsa</button>
    <label class="btn btn-ghost btn-sm" style="cursor:pointer" title="Ler um plano feito em outro app e trazer as etapas e tarefas">${icoGpDoc} Importar PDF<input type="file" accept="application/pdf,.pdf" style="display:none" onchange="projImportarPdf(this)"></label>
    <span class="gp-mini">${mob?'Toque no nome da etapa ou da tarefa para editar.':'Arraste o ícone ⠿ para reordenar. Clique nos textos para editar. ⚑ marca tarefa de portão.'}</span></div>`;
  html+=projRecorrentesHTML(o,p);
  return html;
}

function adminOverviewHTML(){const arqd=o=>!!(o.dados&&o.dados._arquivado);
  let ativosArr=ADMIN_ORGS.filter(o=>!arqd(o)&&!(o.dados&&o.dados._demo));
  const filtroAtivo=!!(IS_SUPER&&adminConsFiltro);
  if(filtroAtivo){if(adminConsFiltro==='__lidera__')ativosArr=ativosArr.filter(o=>!orgDeConsultor(o));else ativosArr=ativosArr.filter(o=>o.consultor_id===adminConsFiltro);}
  const ativos=ativosArr.filter(o=>o.status!=='suspenso').length;const fatTot=ativosArr.reduce((s,o)=>s+(adminKpis(o).fat||0),0);
  const atrTot=ativosArr.reduce((s,o)=>s+((o.dados&&o.dados._projeto)?projAtrasadas(o.dados._projeto):0),0);
  const quem=!filtroAtivo?'':(adminConsFiltro==='__lidera__'?'Lidera (seus clientes)':consNome(adminConsFiltro));
  let html='';
  if(quem)html+=`<div style="font-size:13px;color:var(--muted);margin-bottom:10px">Resultados de <b>${esc(quem)}</b> — carteira individual</div>`;
  html+=`<div class="kpi-grid" style="margin:0">
   <div class="kpi"><div class="k-lbl">Clientes</div><div class="k-val">${ativosArr.length}</div><div class="k-sub" style="color:var(--soft)">${ativos} ativos</div></div>
   <div class="kpi"><div class="k-lbl">Faturamento somado</div><div class="k-val" style="font-size:21px">${fmtBRL(fatTot)}</div><div class="k-sub" style="color:var(--soft)">clientes ativos</div></div>
   <div class="kpi"><div class="k-lbl">Tarefas atrasadas</div><div class="k-val" style="color:${atrTot?'var(--red)':'var(--green)'}">${atrTot}</div><div class="k-sub" style="color:var(--soft)">nos projetos</div></div>
   ${(!filtroAtivo&&IS_SUPER)?`<div class="kpi" onclick="showConsultores()" style="cursor:pointer"><div class="k-lbl">Consultores</div><div class="k-val">${CONSULTORES.length}</div><div class="k-sub" style="color:var(--soft)">gerenciar carteiras</div></div>`:''}
   ${!filtroAtivo?`<div class="kpi"><div class="k-lbl">Aguardando vínculo</div><div class="k-val" style="color:${ADMIN_PEND.length?'var(--amber)':'var(--green)'}">${ADMIN_PEND.length}</div><div class="k-sub" style="color:var(--soft)">novos cadastros</div></div>`:''}</div>`;
  if(!filtroAtivo&&ADMIN_PEND.length)html+=`<div class="card card-pad" style="border-color:var(--amber);margin-top:14px"><div class="ttl" style="margin-bottom:8px">⏳ Novos cadastros aguardando liberação</div>${ADMIN_PEND.map(p=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)"><div><b>${esc(p.email||'(sem e-mail)')}</b></div><select class="input" style="max-width:260px" onchange="vincularPerfil('${p.id}',this.value)"><option value="">Vincular a um restaurante…</option>${ADMIN_ORGS.map(o=>`<option value="${o.id}">${esc(o.nome)}</option>`).join('')}</select></div>`).join('')}</div>`;
  html+=`<div class="card card-pad" style="margin-top:14px;color:var(--muted);font-size:13.5px">👈 Selecione um restaurante na lista para ver os <b>dados de hoje</b> e o <b>controle de projeto</b> (tarefas, prazos e progresso).</div>`;
  return html;
}
