/* ===================== EQUIPE ===================== */
const ACESSOS=[['dashboard','Dashboard'],['insumos','Produtos'],['fichas','Fichas Técnicas'],['estoque','Estoque & Compras'],['checklists','Checklists'],['pops','POPs · Procedimentos'],['cargos','Descrições de Cargos'],['engenharia','Engenharia de Menu'],['cmv','Controle de CMV'],['desperdicio','Desperdícios'],['buffet','Mapa do Buffet'],['dre','DRE (no Financeiro)'],['financeiro','Financeiro'],['folha','Folha de Pagamento'],['formacao','Formação em Gestão'],['mapa','Plano de Guerra'],['equipe','Equipe'],['conta','Configurações']];
/* Subpermissões dentro de Estoque & Compras (e a nota do Financeiro). Membro antigo sem `sub` gravado = tudo liberado dentro das áreas dele. */
const ESTOQUE_SUBS=[['posicao','Posição de estoque (ver)'],['mov','Movimentações (ver e registrar)'],['contagem','Contagem física (lançar)'],['req_criar','Requisição: criar para o seu setor'],['req_separar','Requisição: separar e concluir (estoquista)'],['retorno_aceitar','Aceitar retorno ao principal'],['producao','Registrar produção'],['vendas','Baixa por venda'],['cmv','Registro de CMV'],['compras','Lista de compras'],['ideal_editar','Alterar estoque mínimo e crítico (só administrador ou quem você marcar)'],['prod_novo','Cadastrar produto novo'],['prod_excluir','Excluir produto'],['historico','Histórico de compras'],['nota','Lançamento de nota'],['valores','Ver valores em R$ (custo, estoque, compras)'],['fin_nota','Financeiro: lançar notas e despesas (fiscal)'],['fin_pagto','Financeiro: definir pagamentos, boletos e baixas (financeiro)'],['fin_completo','Financeiro: todas as abas (desmarcado = só Lançamentos)']];
const SUB_TUDO=Object.fromEntries(ESTOQUE_SUBS.map(([k])=>[k,true]));
const SUB_MARCAR=['ideal_editar'];   // nunca vêm marcados: só administrador ou marcado à mão
/* caixinha do acesso: vale o que está gravado na pessoa. "Cadastrar produto novo" e "Excluir produto" mostram o que a pessoa pode
   de fato (prodNovoDe, prodExcluirDe): membro de antes da caixinha existir aparece como está valendo, e salvar não muda nada por engano */
function subMarcado(m,k){if(k==='prod_novo')return prodNovoDe(m.sub);if(k==='prod_excluir')return prodExcluirDe(m.sub);return m.sub?!!m.sub[k]:!SUB_MARCAR.includes(k);}
const subDe=keys=>Object.fromEntries(ESTOQUE_SUBS.map(([k])=>[k,keys.includes(k)]));
const SUB_OPER=subDe(ESTOQUE_SUBS.map(([k])=>k).filter(k=>!SUB_MARCAR.includes(k)));   // tudo, menos o que só admin ou marcado à mão pode
const NIVEIS={
  admin:{label:'Administrador',desc:'Acesso total a tudo',perms:ACESSOS.map(a=>a[0]),sub:SUB_TUDO},
  gerente:{label:'Gerente',desc:'Operação + indicadores (sem equipe/config)',perms:['dashboard','insumos','estoque','checklists','cmv','desperdicio','buffet','faturamento','dre','mapa'],sub:SUB_OPER},
  operador:{label:'Operador',desc:'Só operação do dia a dia',perms:['insumos','estoque','checklists','cmv','desperdicio','buffet'],sub:SUB_OPER},
  estoquista:{label:'Estoquista',desc:'Estoque principal: recebe, separa requisições, aceita retornos, conta e registra CMV',perms:['insumos','estoque','cmv'],sub:subDe(['posicao','mov','contagem','req_separar','retorno_aceitar','cmv','prod_novo','prod_excluir']),setorPrincipal:true},
  estoquista_compras:{label:'Estoquista + compras',desc:'Estoquista que também lança notas e cuida das compras; no Financeiro vê só os Lançamentos',perms:['insumos','estoque','cmv','financeiro'],sub:subDe(['posicao','mov','contagem','req_separar','retorno_aceitar','cmv','compras','historico','nota','valores','fin_nota','prod_novo','prod_excluir']),setorPrincipal:true},
  chefe:{label:'Chefe de setor',desc:'Requisita para o próprio setor, conta e vê o saldo dele',perms:['estoque'],sub:subDe(['posicao','contagem','req_criar'])},
  producao:{label:'Chefe da produção',desc:'Chefe de setor + registra produção e devolve preparados ao principal',perms:['estoque'],sub:subDe(['posicao','mov','contagem','req_criar','producao'])},
  compras:{label:'Compras',desc:'Lança nota, lista e histórico de compras, cadastro de produto; no Financeiro vê só os Lançamentos',perms:['insumos','estoque','financeiro'],sub:subDe(['posicao','mov','compras','historico','nota','valores','fin_nota','prod_novo','prod_excluir'])},
  fiscal:{label:'Fiscal',desc:'Lança notas e despesas (só a aba Lançamentos); forma, boletos e baixas ficam com o financeiro',perms:['insumos','estoque','financeiro'],sub:subDe(['posicao','mov','compras','historico','nota','valores','fin_nota','prod_novo','prod_excluir'])},
  financeiro:{label:'Financeiro',desc:'Módulo financeiro completo: notas, pagamentos, boletos e baixas',perms:['dashboard','financeiro','dre','folha'],sub:subDe(['fin_nota','fin_pagto','fin_completo','prod_novo'])},
  personalizado:{label:'Personalizado',desc:'Você escolhe cada acesso',perms:[],sub:null}
};
function normMembro(m){if(!m.nivel||!NIVEIS[m.nivel])m.nivel=m.nivel||'gerente';if(!NIVEIS[m.nivel])m.nivel='personalizado';if(!Array.isArray(m.permissoes))m.permissoes=(NIVEIS[m.nivel]||NIVEIS.gerente).perms.slice();if(!Array.isArray(m.setores))m.setores=[];if(m.sub&&typeof m.sub!=='object')delete m.sub;return m;}
function membroSetoresTxt(m){if(m.nivel==='admin')return 'Todos';const s=(m.setores||[]).map(id=>estArmNome(id));return s.length?s.join(', '):'<span style="color:var(--soft)">—</span>';}
function viewEquipe(){
  DB.equipe=(DB.equipe||[]).map(normMembro);
  $('#topActions').innerHTML=`<button class="btn btn-primary" onclick="addMembro()">${icoPlus} Adicionar membro</button>`;
  const arr=DB.equipe;
  $('#view').innerHTML=`<div class="card card-pad" style="max-width:920px">
    <div class="section-head"><div><div class="ttl">Membros da equipe</div><div class="desc">Crie acessos para a equipe e escolha o nível de acesso de cada um. Sem limite de membros.</div></div></div>
    ${arr.length>8?buscaLista('Buscar membro','#equipeTb','','margin-bottom:10px'):''}${arr.length?`<div class="scroll-x"><table>
      <thead><tr><th>Nome</th><th>E-mail de login</th><th>Nível de acesso</th><th>Setores</th><th class="num">Áreas</th><th></th></tr></thead>
      <tbody id="equipeTb">${arr.map((m,i)=>`<tr>
        <td><b>${esc(m.nome)||'<span style="color:var(--soft)">Sem nome</span>'}</b></td>
        <td>${esc(m.email)||'<span style="color:var(--soft)">—</span>'}</td>
        <td><span class="tag ${m.nivel==='admin'?'tag-navy':m.nivel==='personalizado'?'tag-gold':'tag-gray'}">${(NIVEIS[m.nivel]||NIVEIS.personalizado).label}</span></td>
        <td style="font-size:12.5px">${membroSetoresTxt(m)}</td>
        <td class="num">${m.nivel==='admin'?'Todas':m.permissoes.length+' de '+ACESSOS.length}</td>
        <td><div class="row-actions"><button class="icon-btn" onclick="editMembro('${m.id}')">${icoEdit}</button><button class="icon-btn del" onclick="removerMembro('${m.id}')">${icoTrash}</button></div></td></tr>`).join('')}</tbody></table></div>`
    :emptyState('Nenhum membro cadastrado','Crie acessos para sua equipe operar o sistema.','addMembro()')}
    <div style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px;font-size:12.5px;color:var(--muted)">${arr.length} membro(s) · o nível define quais áreas cada um acessa.</div>
  </div>`;
}
function addMembro(){const m={id:uid(),nome:'',email:'',senha:'',nivel:'gerente',permissoes:NIVEIS.gerente.perms.slice()};DB.equipe=DB.equipe||[];DB.equipe.push(m);save();editMembro(m.id);}
let editMembroId=null;
function editMembro(id){if(!(DB.equipe||[]).some(x=>x&&x.id===id))return toast('Este membro não existe mais: foi removido em outro aparelho.');editMembroId=id;const m=normMembro(DB.equipe.find(x=>x.id===id));if(!m)return;
  modal(`<div class="modal-head"><h3>Membro da equipe</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div id="mb_erro" class="alert alert-red" style="display:none;margin-bottom:12px"></div>
    <div class="grid-2">
      <div class="field"><label>Nome</label><input class="input" id="mb_nome" value="${esc(m.nome)}" placeholder="Nome do membro"></div>
      <div class="field"><label>E-mail de login</label><input class="input" id="mb_email" type="email" value="${esc(m.email)}" placeholder="membro@restaurante.com"></div>
    </div>
    <div class="field"><label>Senha ${m.authId?'<span class="hint">· digite uma nova e clique em Redefinir senha</span>':'provisória'}</label>${senhaCampo('mb_senha',{placeholder:m.authId?'nova senha (mín. 6 caracteres)':'defina uma senha',autocomplete:'new-password'})}</div>
    <div class="field"><label>Nível de acesso</label>
      <select class="input" id="mb_nivel" onchange="membroSetNivel(this.value)">${Object.entries(NIVEIS).map(([k,v])=>`<option value="${k}" ${m.nivel===k?'selected':''}>${v.label} · ${v.desc}</option>`).join('')}</select></div>
    <div style="font-size:12px;font-weight:600;color:var(--muted);margin:6px 0 8px">Áreas que este membro pode acessar</div>
    <div id="mb_perms" style="display:grid;grid-template-columns:1fr 1fr;gap:8px 16px">${ACESSOS.map(([k,l])=>`<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer"><input type="checkbox" data-perm="${k}" ${m.permissoes.includes(k)?'checked':''} onchange="membroTogglePerm()" style="width:16px;height:16px;accent-color:var(--navy)"> ${l}</label>`).join('')}</div>
    <div id="mb_setores_box" style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px">
      <div style="font-size:12px;font-weight:600;color:var(--muted)">Setores (estoques) deste membro</div>
      <div style="font-size:11.5px;color:var(--soft);margin:2px 0 8px">Chefe de setor só vê, requisita e conta o estoque dos setores marcados. Marque <b>${esc(estArmNome(EST_ARM_PRINCIPAL))}</b> para estoquistas. Administrador vê tudo.${estMultiArm()?'':' <a class="gp-link" onclick="closeModal();estCfgModal()">Criar os setores em Estoque › configurar</a>.'}</div>
      <div style="display:flex;gap:8px 14px;flex-wrap:wrap">${estArmazens().map(a=>`<label style="display:flex;align-items:center;gap:7px;font-size:13px;cursor:pointer"><input type="checkbox" data-setor="${esc(a.id)}" ${(m.setores||[]).includes(a.id)?'checked':''} style="width:16px;height:16px;accent-color:var(--navy)"> ${esc(a.nome)}</label>`).join('')}</div>
    </div>
    <div id="mb_sub_box" style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px">
      <div style="font-size:12px;font-weight:600;color:var(--muted)">Dentro de Estoque & Compras e do Financeiro, o que pode fazer</div>
      <div style="font-size:11.5px;color:var(--soft);margin:2px 0 8px">Vale quando a área está marcada acima. "Lançamento de nota" libera o botão de lançar nota no Estoque e em Financeiro › Lançamentos, mesmo sem o item "Financeiro: lançar notas e despesas". Os itens "Financeiro:" separam quem lança a nota (fiscal) de quem define boletos e dá baixa (financeiro); desmarque "todas as abas" para o membro ver no Financeiro apenas a aba Lançamentos, só com as despesas (sem receitas e resultado, sem visão geral, contas, fluxo, DRE, conciliação e parâmetros).</div>
      <div id="mb_sub" style="display:grid;grid-template-columns:1fr 1fr;gap:7px 16px">${ESTOQUE_SUBS.map(([k,l])=>`<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer"><input type="checkbox" data-sub="${k}" ${subMarcado(m,k)?'checked':''} onchange="membroTogglePerm()" style="width:15px;height:15px;accent-color:var(--navy)"> ${l}</label>`).join('')}</div>
    </div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button>${m.authId?`<button class="btn btn-ghost" onclick="redefinirSenhaMembro()">🔑 Redefinir senha</button>`:''}<button class="btn btn-primary" onclick="saveMembro()">Salvar membro</button></div>`);
}
async function redefinirSenhaMembro(){
  const m=DB.equipe.find(x=>x.id===editMembroId);if(!m||!m.authId)return;
  membroErro('');
  const senha=$('#mb_senha').value;
  if(senha.length<6)return membroErro('A nova senha precisa ter ao menos 6 caracteres.');
  if(!(sb&&CLOUD))return membroErro('Você precisa estar conectado à nuvem para redefinir a senha.');
  const btn=[...document.querySelectorAll('.modal-foot .btn')].find(b=>/Redefinir/.test(b.textContent));
  if(btn){btn.disabled=true;btn.textContent='Redefinindo...';}
  let res;try{res=await chamarFn('criar-membro',{acao:'redefinir',authId:m.authId,senha,orgId:(ORG&&ORG.id)});}catch(e){res={data:{error:(e&&e.message)||'Falha de conexão'}};}
  if(btn){btn.disabled=false;btn.textContent='🔑 Redefinir senha';}
  if(!res||!res.data||!res.data.ok)return membroErro((res&&res.data&&res.data.error)||'Não foi possível redefinir a senha. Tente novamente.');
  delete m.senha;save();toast('Senha redefinida! O membro já entra com a nova senha.');
}
function membroSetNivel(nivel){const N=NIVEIS[nivel]||{perms:[]};const checks=document.querySelectorAll('#mb_perms input[data-perm]');
  if(nivel!=='personalizado'){checks.forEach(c=>c.checked=N.perms.includes(c.dataset.perm));
    document.querySelectorAll('#mb_sub input[data-sub]').forEach(c=>c.checked=(N.sub?!!N.sub[c.dataset.sub]:true)&&(c.dataset.sub!=='prod_novo'||prodCriarPadrao()));
    if(N.setorPrincipal){const p=document.querySelector('#mb_setores_box input[data-setor="'+EST_ARM_PRINCIPAL+'"]');if(p)p.checked=true;}}}
function membroTogglePerm(){const sel=document.getElementById('mb_nivel');if(sel)sel.value='personalizado';}
function membroErro(msg){const el=document.getElementById('mb_erro');if(el){el.textContent=msg||'';el.style.display=msg?'block':'none';}if(msg)toast(msg);}
/* O Supabase responde em inglês; aqui vira instrução de como resolver. */
function membroErroTraduz(msg,email){const t=(msg||'').toLowerCase();
  if(t.includes('already been registered')||t.includes('already registered')||t.includes('email_exists'))
    return 'Este e-mail já tem um acesso no Flow. Se é o acesso principal deste restaurante, essa pessoa já entra direto pela tela de login (use "Esqueci minha senha" se não souber a senha) — não precisa cadastrar como membro. Se o acesso é de outro restaurante, cadastre a pessoa aqui com outro e-mail.';
  if(t.includes('password')&&(t.includes('at least')||t.includes('short')))return 'A senha precisa ter pelo menos 6 caracteres.';
  if(t.includes('invalid email')||t.includes('unable to validate email'))return 'E-mail inválido: confira se não ficou espaço ou letra trocada em "'+(email||'')+'".';
  if(t.includes('rate limit')||t.includes('too many'))return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
  return msg||'Não foi possível criar o acesso. Tente novamente.';}
async function saveMembro(){const m=DB.equipe.find(x=>x.id===editMembroId);if(!m)return;
  membroErro('');
  const nome=$('#mb_nome').value.trim(),email=$('#mb_email').value.trim().toLowerCase(),senha=$('#mb_senha').value;
  m.nome=nome;m.email=email;
  // a senha só vai na chamada a criar-membro: nunca fica guardada (apaga também a de quem ainda tinha)
  for(const x of DB.equipe)if(x&&'senha' in x)delete x.senha;
  m.nivel=$('#mb_nivel').value;
  m.permissoes=[...document.querySelectorAll('#mb_perms input[data-perm]:checked')].map(c=>c.dataset.perm);
  if(m.nivel==='admin')m.permissoes=NIVEIS.admin.perms.slice();
  m.setores=[...document.querySelectorAll('#mb_setores_box input[data-setor]:checked')].map(c=>c.dataset.setor);
  m.sub=Object.fromEntries([...document.querySelectorAll('#mb_sub input[data-sub]')].map(c=>[c.dataset.sub,c.checked]));
  if(m.nivel!=='admin'&&m.permissoes.includes('estoque')&&estMultiArm()){
    const precisaSetor=(m.sub.req_criar||m.sub.contagem||m.sub.posicao)&&!m.setores.length;
    if(precisaSetor)return membroErro('Este membro tem permissão de estoque (requisição, contagem ou posição) mas nenhum setor marcado. Marque ao menos um setor, ou o estoque principal para estoquistas.');}
  const btn=document.querySelector('.modal-foot .btn-primary');
  // cria a conta de login real na 1ª vez (precisa estar na nuvem)
  if(sb&&CLOUD&&!m.authId){
    if(!email||senha.length<6){return membroErro('Informe e-mail e senha de ao menos 6 caracteres para criar o acesso.');}
    // o acesso principal do restaurante já entra direto: cadastrá-lo como membro só daria erro
    if(email===(DB.conta.email||'').trim().toLowerCase())
      return membroErro('Este e-mail já é o acesso principal do restaurante — essa pessoa entra direto pela tela de login, com acesso total. Não precisa cadastrar como membro da equipe.');
    const dup=DB.equipe.find(x=>x!==m&&(x.email||'').trim().toLowerCase()===email);
    if(dup)return membroErro('Este e-mail já está cadastrado na equipe como "'+(dup.nome||'sem nome')+'". Edite aquele membro em vez de criar outro.');
    if(btn){btn.disabled=true;btn.textContent='Criando acesso...';}
    let res;try{res=await chamarFn('criar-membro',{acao:'criar',email,senha,nome,orgId:(ORG&&ORG.id)});}catch(e){res={data:{error:(e&&e.message)||'Falha de conexão'}};}
    if(btn){btn.disabled=false;btn.textContent='Salvar membro';}
    if(!res||!res.data||!res.data.ok){
      // o login já existe: se é DESTA conta (perfil com o mesmo org_id), vincula em vez de criar outro
      const errTxt=((res&&res.data&&res.data.error)||'').toLowerCase();
      if(/already (been )?registered|email_exists/.test(errTxt)&&ORG){let p=null;try{p=(await sb.from('perfis').select('id,org_id,papel').eq('email',email).maybeSingle()).data;}catch(e){}
        if(p&&p.org_id===ORG.id&&p.papel==='cliente'){m.authId=p.id;m.criado=true;m.vinculado=true;save();closeModal();viewEquipe();toast('Este e-mail já tinha login neste restaurante: vinculado à Equipe com o nível escolhido.');return;}}
      return membroErro(membroErroTraduz(res&&res.data&&res.data.error,email));}
    m.authId=res.data.authId;m.criado=true;
    save();closeModal();viewEquipe();toast('Acesso criado! O membro já entra com o e-mail e a senha.');return;
  }
  if(sb&&CLOUD&&!ORG){return membroErro('Abra o restaurante antes de criar o acesso.');}
  save();closeModal();viewEquipe();toast('Membro atualizado');}
async function removerMembro(id){const m=DB.equipe.find(x=>x.id===id);if(!m)return;
  if(!confirm('Remover este membro? O acesso dele será desativado.'))return;
  if(sb&&CLOUD&&m.authId){try{await chamarFn('criar-membro',{acao:'remover',authId:m.authId,orgId:(ORG&&ORG.id)});}catch(e){}}
  DB.equipe=DB.equipe.filter(x=>x.id!==id);save();viewEquipe();toast('Membro removido');}

