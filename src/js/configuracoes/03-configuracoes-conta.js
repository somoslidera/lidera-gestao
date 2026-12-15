/* ===================== CONFIGURAÇÕES / CONTA ===================== */
let contaTab='conta';
/* Recursos por cliente: função liberada só para algumas contas, ligada no próprio dado da conta (DB.recursos = {chave:true}; ausente = desligado).
   Só a Lidera (admin ou consultor dentro da conta do cliente) vê e mexe no interruptor, em Configurações → Conta. Desligar grava false (não apaga a chave) para o merge3 não ressuscitar o valor. */
const RECURSOS_CLIENTE=[['subprodLote','Subprodutos em lote (Fichas Técnicas)']];
function recursoOn(k){return !!(typeof DB!=='undefined'&&DB&&DB.recursos&&DB.recursos[k]===true);}
function souLidera(){return !!(ADMIN_MODE&&PERFIL&&(PERFIL.papel==='admin'||PERFIL.papel==='consultor'));}
function recursoSet(k,on){if(!souLidera())return toast('Só a Lidera libera recursos para a conta');if(!RECURSOS_CLIENTE.some(([x])=>x===k))return;
  if(!DB.recursos||typeof DB.recursos!=='object'||Array.isArray(DB.recursos))DB.recursos={};DB.recursos[k]=!!on;save();
  const r=RECURSOS_CLIENTE.find(([x])=>x===k);toast((on?'Liberado para esta conta: ':'Desligado para esta conta: ')+r[1]);viewConta();}
function recursosCardHtml(){return `<div class="card card-pad" style="max-width:740px;margin-top:16px;border:1px dashed var(--gold)">
    <div class="section-head"><div><div class="ttl">Recursos liberados para esta conta (só a Lidera vê)</div><div class="desc">Funções que ficam ligadas só para este restaurante. O dono e a equipe não veem este quadro; com o recurso ligado, eles passam a ver a função na tela dela.</div></div></div>
    ${RECURSOS_CLIENTE.map(([k,l])=>`<label style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line);font-size:13.5px;cursor:pointer"><input type="checkbox" data-recurso="${k}" ${recursoOn(k)?'checked':''} onchange="recursoSet('${k}',this.checked)" style="width:18px;height:18px;flex:0 0 auto;accent-color:var(--navy)"> ${esc(l)}</label>`).join('')}
  </div>`;}
function esc(s){return (s==null?'':s).toString().replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}   // texto digitado nunca vira marcação
function exportDados(){const blob=new Blob([JSON.stringify(DB,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='lidera-gestao-dados.json';a.click();toast('Dados exportados');}
function importarBackup(input){const f=input&&input.files&&input.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{try{const d=JSON.parse(rd.result);if(!d||!d.insumos||!d.fichas)throw 0;DB=d;save();renderFoot();go('dashboard');toast('Backup importado com sucesso');}catch(e){toast('Arquivo inválido, selecione um backup do Lidera Gestão');}};rd.readAsText(f);}
function comecarVazio(){if(!confirm('Isto apaga tudo e inicia o app vazio, sem dados de exemplo. Deseja continuar?'))return;
  DB={insumos:{},fichas:{},fin:{regime:'simples',aliquota:6,impostoFixo:75,comissaoIfood:27,canais:[{id:'ifood',nome:'iFood',taxa:27,mix:0}],taxaCartao:2.5,custosFixos:[],provisoes:[],funcionarios:[],socios:[],meiosPagamento:[],fornecedores:[],contasBancarias:[],contasPagar:[],contasReceber:[]},fat:{lancado:0,mixIfood:0},cmvAlvo:30,equipe:[],conta:{restaurante:'',nome:'',email:'',telefone:'',cpf:'',nascimento:''},buffet:{precoVendaKg:'',cubas:[]},cmvRegistros:[]};
  save();renderFoot();go('insumos');toast('App iniciado do zero, comece cadastrando seus insumos');}
/* Configurações → Menu lateral: a mesma escolha do lápis do menu (subpáginas visíveis), por usuário e aparelho. Itens de primeiro nível são obrigatórios. */
function navMenuCardHtml(){const oc=new Set(navOcultos());
  const grupos=Object.keys(NAV_SUB).filter(r=>rotaPodeTela(r)).map(r=>({r,itens:navSubItens(r)})).filter(g=>g.itens.length>=2);
  const obrig=[];document.querySelectorAll('#nav a[data-route]').forEach(a=>{const t=[...a.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();if(a.style.display==='none'||!t||obrig.includes(t))return;obrig.push(t);});   // o nome como está no menu
  const cad=`<span class="nm-cad" title="Obrigatório">${ICO_CADEADO}</span>`;
  return `<div class="card card-pad" style="max-width:740px" data-menu-lateral><div class="section-head"><div><div class="ttl">Menu lateral</div>
    <div class="desc">Escolha quais subpáginas aparecem no menu, só para você e só neste aparelho. As abas continuam dentro de cada tela. Também dá para mudar pelo lápis "Editar menu", no fim do menu.</div></div></div>
    ${grupos.length?grupos.map(g=>`<div class="nm-grupo"><div class="nm-pai">${cad}<b>${esc(ROUTES[g.r].title)}</b><span class="nm-obr">obrigatório</span></div>
      ${g.itens.map(s=>`<label class="nm-item"><input type="checkbox" data-nav-item="${esc(s.id)}" ${oc.has(s.id)?'':'checked'} onchange="navOcultoSet(this.dataset.navItem,!this.checked)"> ${esc(s.nome)}</label>`).join('')}</div>`).join('')
      :`<div class="desc" style="padding:8px 0">Você não tem subpáginas no menu.</div>`}
    <div class="nm-grupo"><div class="nm-pai">${cad}<b>Itens do menu</b><span class="nm-obr">obrigatórios, sempre aparecem</span></div>
      <div class="nm-chips">${obrig.map(t=>`<span class="nm-chip">${esc(t)}</span>`).join('')}</div></div>
    <div style="margin-top:16px"><button class="btn btn-ghost" data-nav-restaurar onclick="navRestaurar()">Restaurar padrão</button></div>
  </div>`;}
function viewConta(){
  DB.conta=DB.conta||{};const c=DB.conta;
  const tabs=[['conta','Conta'],['negocio','Dados do negócio'],['seg','Segurança'],['plano','Plano e cobrança'],['priv','Privacidade'],['aparencia','Aparência'],['menu','Menu lateral']];
  let body='';
  if(contaTab==='conta')body=`<div class="card card-pad" style="max-width:740px">
    <div class="section-head"><div><div class="ttl">Conta</div><div class="desc" data-conta-desc>Responsável pela conta do restaurante. Estes dados são do restaurante, não de quem está logado: todos que administram a conta veem e editam os mesmos dados.</div></div></div>
    <div class="field"><label>Nome do restaurante</label><input class="input" value="${esc(c.restaurante)}" placeholder="Ex.: Restaurante Lidera" oninput="DB.conta.restaurante=this.value;finTouch();renderFoot()"></div>
    ${logoCampoHTML(c.restaurante||(typeof ORG!=='undefined'&&ORG&&ORG.nome)||'',orgLogo({dados:DB}),'contaLogoArquivo(this)','contaLogoRemover()','conta_logo_st')}
    <div data-conta-resp style="margin-top:18px;padding-top:14px;border-top:1px solid var(--line)"><div style="font-weight:600;font-size:14px;margin-bottom:10px">Responsável pela conta</div>
    <div class="grid-2">
      <div class="field"><label>Nome completo</label><input class="input" value="${esc(c.nome)}" placeholder="Nome do responsável" oninput="DB.conta.nome=this.value;finTouch()"></div>
      <div class="field"><label>E-mail</label><input class="input" value="${esc(c.email)}" placeholder="responsavel@email.com" oninput="DB.conta.email=this.value;finTouch()"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label>Telefone</label><input class="input" value="${esc(c.telefone)}" placeholder="(11) 99999-9999" oninput="DB.conta.telefone=this.value;finTouch()"></div>
      <div class="field"><label>CPF</label><input class="input" value="${esc(c.cpf)}" placeholder="000.000.000-00" oninput="DB.conta.cpf=this.value;finTouch()"></div>
    </div>
    <div class="field" style="max-width:240px"><label>Data de nascimento</label><input class="input" type="date" value="${esc(c.nascimento)}" oninput="DB.conta.nascimento=this.value;finTouch()"></div>
    </div>
  </div>`+(souLidera()?recursosCardHtml():'');
  else if(contaTab==='seg'){
    if(sb){body=`<div class="card card-pad" style="max-width:740px"><div class="ttl">Segurança</div><div class="desc" style="margin-bottom:16px">Troque sua senha de acesso</div>
      <div id="sec_msg" style="display:none;font-size:13px;padding:10px 12px;border-radius:10px;margin-bottom:14px"></div>
      <div class="field" style="max-width:360px"><label>Nova senha</label>${senhaCampo('sec_p1',{placeholder:'Mínimo 6 caracteres',autocomplete:'new-password'})}</div>
      <div class="field" style="max-width:360px"><label>Confirmar nova senha</label>${senhaCampo('sec_p2',{placeholder:'Repita a nova senha',autocomplete:'new-password',enter:'trocarSenha()'})}</div>
      <button class="btn btn-primary" onclick="trocarSenha()">Atualizar senha</button>
      <div style="font-size:12px;color:var(--muted);margin-top:14px">Você está conectado${PERFIL&&PERFIL.email?' como <b>'+esc(PERFIL.email)+'</b>':''}. A nova senha passa a valer imediatamente.</div></div>`;}
    else body=`<div class="card card-pad" style="max-width:740px"><div class="ttl">Segurança</div><div class="desc" style="margin-bottom:16px">Senha e autenticação</div>
      <div class="alert alert-amber">${icoWarn}<div>Esta cópia está rodando <b>localmente</b>, sem login. A troca de senha está disponível na versão online em <b>flow.somoslidera.com.br</b>.</div></div></div>`;
  }
  else if(contaTab==='aparencia')body=marcaContaHtml()+(TEMAS_OPCIONAIS?temaCardHtml():'');
  else if(contaTab==='plano')body=`<div class="card card-pad" style="max-width:740px"><div class="ttl">Plano e cobrança</div><div class="desc" style="margin-bottom:16px">Seu plano atual</div>
    <div style="display:flex;align-items:center;justify-content:space-between;border:1px solid var(--line);border-radius:12px;padding:16px 18px">
      <div><div style="font-weight:700;font-family:'Inter',system-ui,sans-serif;font-size:15px">Lidera Gestão · Programa Lucro e Liberdade</div><div style="font-size:12.5px;color:var(--muted);margin-top:2px">Acesso completo a todos os módulos · sem mensalidade</div></div>
      <span class="tag tag-green">Ativo</span></div></div>`;
  else if(contaTab==='menu')body=navMenuCardHtml();
  else if(contaTab==='negocio')body=dnPaginaApp();
  else body=`<div class="card card-pad" style="max-width:740px"><div class="ttl">Privacidade</div><div class="desc" style="margin-bottom:16px">Controle dos seus dados</div>
    <div style="font-size:13.5px;color:var(--muted);margin-bottom:16px">Todos os dados ficam armazenados localmente no seu navegador. Você pode exportar um backup ou apagar tudo a qualquer momento.</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn btn-ghost" onclick="exportDados()">⬇ Exportar backup (JSON)</button>
      <label class="btn btn-ghost" style="cursor:pointer">⬆ Importar backup<input type="file" accept="application/json,.json" style="display:none" onchange="importarBackup(this)"></label>
      <button class="btn btn-ghost" onclick="comecarVazio()">Começar do zero</button>
      <button class="btn btn-ghost" style="color:var(--red);border-color:var(--red)" onclick="if(confirm('Restaurar os dados de exemplo? Seus dados atuais serão substituídos.')){localStorage.removeItem(STORE_KEY);location.reload();}">${icoTrash} Restaurar exemplo</button>
    </div>
    <div id="privUso" style="margin-top:20px;padding-top:16px;border-top:1px solid var(--line)">
      <div style="font-weight:600;margin-bottom:6px">Registro de uso</div>
      <div style="font-size:13.5px;color:var(--muted);line-height:1.55">O Flow registra quais telas e funções são usadas, sem o que é digitado, para melhorar o produto e o suporte da consultoria. Fica guardado só a tela, a ação, o tipo de aparelho e a hora: nada de valores, textos, localização ou IP. O registro é mantido por 12 meses e depois apagado. Quem vê é a equipe da Lidera; o restaurante não vê o uso por pessoa.</div>
    </div></div>`;
  $('#view').innerHTML=`<div class="pill-filter" style="margin-bottom:18px">${tabs.map(([k,l])=>`<button class="${contaTab===k?'on':''}" onclick="contaTab='${k}';viewConta()">${l}</button>`).join('')}</div>${body}`;
}

