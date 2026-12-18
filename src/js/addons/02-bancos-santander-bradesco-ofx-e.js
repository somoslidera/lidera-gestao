/* ===== Bancos (Santander / Bradesco / OFX) e Conciliação bancária · as credenciais ficam só no servidor (Edge Function banco-sync) ===== */
const BANCO_NOME={santander:'Santander',bradesco:'Bradesco',outro:'Outro banco (OFX)'};
let bancosCache=null;
function bancoChip(c){return c.modo==='ofx'?'<span class="tag tag-gray">só OFX</span>':c.ultimo_erro?'<span class="tag tag-red">com erro</span>':c.ativo?'<span class="tag tag-green">ligada</span>':'<span class="tag tag-gray">desligada</span>';}
function prmBancosHTML(){if(!(typeof sb!=='undefined'&&sb&&CLOUD&&ORG))return `<div class="card card-pad"><div class="ttl">Bancos e conciliação</div><div class="desc">Disponível quando o restaurante está logado na nuvem.</div></div>`;
  setTimeout(bancosCarregar,40);
  return `<div class="card card-pad" style="grid-column:1/-1">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Bancos conectados</div><div class="desc">O Flow puxa o extrato direto do banco (Santander e Bradesco, pela API oficial com certificado digital) ou lê o arquivo OFX exportado do internet banking. Depois, em <b>Financeiro › Conciliação</b>, cada linha do extrato é casada com os lançamentos.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" onclick="bancoModal()">${icoPlus} Conectar banco</button><button class="btn btn-ghost btn-sm" onclick="bancoSync()" title="Puxa o extrato de todas as conexões ligadas">⟳ Sincronizar agora</button></div></div>
    <div id="bancos_lista" class="gp-mini">Consultando…</div>
    <details style="margin-top:14px"><summary style="cursor:pointer;font-size:13px;font-weight:600">Como obter as credenciais no banco (passo a passo para o cliente)</summary>${bancosGuiaHTML()}</details>
    ${prmOnde(['Financeiro › Conciliação','Fluxo de Caixa (saldo do banco)'])}
  </div>`;}
function bancosGuiaHTML(){return `<div style="font-size:12.5px;line-height:1.55;margin-top:8px;display:grid;gap:14px">
  <div><b>O que vale para os dois bancos</b><ul style="margin:4px 0 0 18px;padding:0"><li>Conta <b>pessoa jurídica</b>. Quem faz é o usuário <b>master</b> da conta no internet banking (ou alguém que ele autorize).</li><li>Certificado digital <b>A1 (ICP-Brasil)</b> em nome da empresa (razão social + CNPJ no CN), o mesmo tipo usado para nota fiscal. Do arquivo .pfx se extraem dois arquivos: o <b>certificado público</b> (.crt/.pem) e a <b>chave privada</b> (.key). Só o público vai para o banco; os dois são informados aqui no Flow.</li><li>O banco entrega um <b>Client ID</b> e um <b>Client Secret</b>. Eles, mais o certificado e a chave, são colados em "Conectar banco". Nada disso fica no navegador.</li></ul>
  <div class="gp-mini" style="margin-top:4px">Para extrair do .pfx (no terminal, pede a senha do certificado): <code>openssl pkcs12 -in certificado.pfx -clcerts -nokeys -out certificado.crt</code> e <code>openssl pkcs12 -in certificado.pfx -nocerts -nodes -out chave.key</code></div></div>
  <div><b>Santander</b> (API "Saldo e extrato", portal developer.santander.com.br)<ol style="margin:4px 0 0 18px;padding:0"><li>Entrar no portal com a <b>conta PJ</b> (usuário master, com ID Santander e e-mail cadastrados; pede dois fatores).</li><li>Com o ambiente em <b>Produção</b>, clicar em <b>Criar aplicação</b> › "Sou um desenvolvedor", escolher a API <b>Saldo e extrato</b>, enviar o certificado público (.crt/.pem, cadeia completa, 2048 bits) e dar um nome à aplicação.</li><li>Abrir a aplicação criada e copiar <b>Client ID</b> e <b>Client Secret</b>.</li><li>Se a API de extrato não aparecer para escolher, pedir ao gerente de cash para liberar.</li></ol></div>
  <div><b>Bradesco</b> (produto "Saldo e extrato", portal developers.bradesco.com.br)<ol style="margin:4px 0 0 18px;padding:0"><li>Cadastrar a empresa no portal e fazer login.</li><li>Em <b>Produtos</b>, abrir <b>Saldo e extrato</b> e <b>solicitar a assinatura</b> no plano <b>Produção</b> (aprovação em até 2 dias úteis; acompanhar em "Assinaturas").</li><li><b>Registrar aplicação</b>: nome, equipe, escolher a assinatura aprovada e marcar só os recursos com estágio "Produção" (Consulta de Saldos, Consulta de Extratos, Token mTLS).</li><li><b>Solicitar credencial</b> enviando o certificado público (A1, validade entre 2 meses e 3 anos, razão social + CNPJ no CN). Quando o status ficar <b>ATIVO</b>, copiar <b>Client ID</b> e <b>Client Secret</b>. O banco permite até 2 pares de credencial por empresa.</li><li>O extrato pela API só existe da ativação em diante; o período anterior entra por OFX.</li></ol></div>
  <div><b>OFX</b> (qualquer banco, sem credencial): no internet banking, exportar o extrato em <b>OFX</b> (Santander: Extrato › Exportar; Bradesco: Extrato › Salvar como › OFX/Money) e usar <b>Importar OFX</b> na conexão ou na Conciliação.</div></div>`;}
async function bancosCarregar(){const el=$('#bancos_lista');if(!el)return;try{const r=await chamarFn('banco-sync',{acao:'status',orgId:ORG.id});if(!r.data||!r.data.ok){el.innerHTML='<span style="color:var(--red)">Não foi possível consultar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  bancosCache=r.data.conexoes||[];if(!bancosCache.length){el.innerHTML='Nenhum banco conectado ainda. Clique em <b>Conectar banco</b> (API) ou importe um OFX.';return;}
  el.innerHTML=`<div style="display:grid;gap:8px">${bancosCache.map(c=>{const ult=c.log&&c.log[0];const venc=c.cert_validade?(c.cert_validade<hojeISO()?'<span style="color:var(--red)">certificado vencido em '+fmtDataBR(c.cert_validade)+'</span>':c.cert_validade<diasSoma(hojeISO(),30)?'<span style="color:var(--amber)">certificado vence em '+fmtDataBR(c.cert_validade)+'</span>':'certificado até '+fmtDataBR(c.cert_validade)):'';
    return `<div style="border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <div style="flex:1;min-width:220px"><div style="font-weight:700;font-size:13.5px">${esc(BANCO_NOME[c.banco]||c.banco)}${c.apelido?' · '+esc(c.apelido):''} ${bancoChip(c)}${c.ambiente==='sandbox'?' <span class="tag tag-gold">sandbox</span>':''}</div>
        <div class="gp-mini">ag. ${esc(c.agencia||'—')} · conta ${esc(c.conta||'—')}${c.digito?'-'+esc(c.digito):''}${c.saldo!=null?' · saldo <b>'+fmtBRL(c.saldo)+'</b>'+(c.saldo_em?' ('+notifQuando(c.saldo_em)+')':''):''}${c.ultimo_sync?' · extrato '+notifQuando(c.ultimo_sync):' · nunca sincronizado'}${venc?' · '+venc:''}</div>
        ${c.ultimo_erro?`<div style="font-size:12px;color:var(--red);margin-top:2px">${esc(c.ultimo_erro)}</div>`:''}${ult?`<div class="gp-mini">última: ${ult.ofx?'OFX':'API'} · ${ult.novas} nova(s) de ${ult.lidas} linha(s)${ult.de?' · '+fmtDataBR(ult.de)+' a '+fmtDataBR(ult.ate):''}</div>`:''}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${c.modo==='api'?`<button class="btn btn-ghost btn-sm" onclick="bancoSync('${c.id}')">⟳ Extrato</button><button class="btn btn-ghost btn-sm" onclick="bancoTestar('${c.id}')">Testar</button>`:''}<button class="btn btn-ghost btn-sm" onclick="ofxImportar('${c.id}')">Importar OFX</button><button class="btn btn-ghost btn-sm" onclick="bancoModal('${c.id}')">${icoEdit}</button><button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="bancoRemover('${c.id}')">${icoX}</button></div></div>`;}).join('')}</div>
    <div class="gp-mini" style="margin-top:6px">${r.data.transacoes} linha(s) de extrato guardadas · <b>${r.data.pendentes}</b> pendente(s) de conciliação nos últimos 90 dias · <a class="gp-link" onclick="finTab='conc';viewFinanceiro()">abrir a Conciliação</a></div>`;}catch(e){el.textContent='Falha ao consultar.';}}
function bancoModal(id){const c=id?(bancosCache||[]).find(x=>x.id===id):null;const banco=c?c.banco:'santander';window._bancoEdit=c||null;
  modal(`<div class="modal-head"><h3>${c?'Editar conexão':'Conectar banco'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="grid-2">
      <div class="field"><label>Banco</label><select class="input" id="bk_banco" onchange="bancoModalModo()">${Object.entries(BANCO_NOME).map(([k,v])=>`<option value="${k}" ${k===banco?'selected':''}>${v}</option>`).join('')}</select></div>
      <div class="field"><label>Apelido <span class="hint">opcional</span></label><input class="input" id="bk_apelido" value="${esc(c&&c.apelido||'')}" placeholder="Ex.: Conta principal"></div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr 80px;gap:10px">
      <div class="field"><label>Agência <span class="hint">sem dígito</span></label><input class="input" id="bk_ag" inputmode="numeric" value="${esc(c&&c.agencia||'')}" placeholder="0001"></div>
      <div class="field"><label>Conta <span class="hint">sem dígito</span></label><input class="input" id="bk_conta" inputmode="numeric" value="${esc(c&&c.conta||'')}" placeholder="123456"></div>
      <div class="field"><label>Dígito</label><input class="input" id="bk_dig" value="${esc(c&&c.digito||'')}" maxlength="2" placeholder="7"></div>
    </div>
    <div id="bk_api">
      <div class="grid-2">
        <div class="field"><label>Client ID</label><input class="input" id="bk_cid" autocomplete="off" placeholder="${c&&c.client_id?c.client_id+' (manter)':'fornecido pelo banco'}"></div>
        <div class="field"><label>Client Secret</label><input class="input" id="bk_sec" type="password" autocomplete="new-password" placeholder="${c&&c.client_id?'deixe em branco para manter':'fornecido pelo banco'}"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label>Certificado público <span class="hint">.crt / .pem${c&&c.tem_cert?' · já enviado':''}</span></label><input class="input" type="file" id="bk_cert" accept=".crt,.pem,.cer,.txt"></div>
        <div class="field"><label>Chave privada <span class="hint">.key / .pem, sem senha${c&&c.tem_chave?' · já enviada':''}</span></label><input class="input" type="file" id="bk_key" accept=".key,.pem,.txt"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label>Ambiente</label><select class="input" id="bk_amb"><option value="producao" ${!c||c.ambiente!=='sandbox'?'selected':''}>Produção</option><option value="sandbox" ${c&&c.ambiente==='sandbox'?'selected':''}>Sandbox (testes do banco)</option></select></div>
        <div class="field"><label>Importar extrato desde</label><input class="input" type="date" id="bk_desde" value="${esc(c&&c.desde||diasSoma(hojeISO(),-30))}"></div>
      </div>
      <div class="gp-mini">Ao salvar, o Flow testa a credencial consultando o saldo. Depois o extrato é puxado 4 vezes ao dia e sempre que você clicar em Sincronizar.</div>
    </div>
    <div id="bk_ofx" class="gp-mini" style="display:none">Conexão só para importar arquivos OFX do internet banking. Nenhuma credencial é necessária.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="bancoSalvar()">${c?'Salvar':'Conectar e testar'}</button></div>`,true);bancoModalModo();}
function bancoModalModo(){const b=$('#bk_banco').value;const api=b!=='outro';$('#bk_api').style.display=api?'':'none';$('#bk_ofx').style.display=api?'none':'';}
function lerArquivoTexto(input){return new Promise(res=>{const f=input&&input.files&&input.files[0];if(!f)return res('');const r=new FileReader();r.onload=()=>res(String(r.result||''));r.onerror=()=>res('');r.readAsText(f);});}
async function bancoSalvar(){const c=window._bancoEdit;const banco=$('#bk_banco').value;
  const body={acao:'config',orgId:ORG.id,id:c?c.id:undefined,banco,modo:banco==='outro'?'ofx':'api',apelido:$('#bk_apelido').value,agencia:$('#bk_ag').value,conta:$('#bk_conta').value,digito:$('#bk_dig').value,ambiente:($('#bk_amb')||{}).value||'producao',desde:($('#bk_desde')||{}).value||''};
  if(banco!=='outro'){body.client_id=($('#bk_cid').value||'').trim();body.client_secret=($('#bk_sec').value||'').trim();body.cert_pem=await lerArquivoTexto($('#bk_cert'));body.key_pem=await lerArquivoTexto($('#bk_key'));
    if(body.cert_pem&&!/BEGIN CERTIFICATE/.test(body.cert_pem))return toast('O arquivo do certificado precisa ser o público (.crt/.pem com BEGIN CERTIFICATE)',6000);
    if(body.key_pem&&!/PRIVATE KEY/.test(body.key_pem))return toast('O arquivo da chave precisa ser a chave privada (.key com PRIVATE KEY), sem senha',6000);
    if(!c&&(!body.client_id||!body.client_secret||!body.cert_pem||!body.key_pem))return toast('Preencha Client ID, Client Secret, certificado e chave');
    if(!dig(body.agencia)||!dig(body.conta))return toast('Informe agência e conta');}
  toast(banco==='outro'?'Salvando…':'Testando a credencial no banco…');const r=await chamarFn('banco-sync',body);
  if(!r.data||!r.data.ok){toast('Banco: '+((r.data&&r.data.erro)||'falha'),9000);if(r.data&&r.data.salvo){closeModal();bancosCarregar();}return;}
  closeModal();toast(banco==='outro'?'Conexão criada':'Conectado · saldo disponível '+fmtBRL((r.data.saldo&&r.data.saldo.disponivel)||0),7000);bancosCarregar();
  if(banco!=='outro'&&!c&&confirm('Puxar o extrato agora, desde '+fmtDataBR(body.desde||hojeISO())+'?'))bancoSync(r.data.id);}
function dig(s){return String(s||'').replace(/\D/g,'');}
async function bancoTestar(id){toast('Consultando saldo…');const r=await chamarFn('banco-sync',{acao:'testar',orgId:ORG.id,id});if(!r.data||!r.data.ok)return toast('Banco: '+((r.data&&r.data.erro)||'falha'),9000);toast('Saldo disponível: '+fmtBRL(r.data.saldo.disponivel||0),6000);bancosCarregar();}
async function bancoSync(id,de,ate){toast('Puxando o extrato do banco…');const r=await chamarFn('banco-sync',{acao:'sync',orgId:ORG.id,id,de,ate});if(!r.data||!r.data.ok)return toast('Banco: '+((r.data&&r.data.erro)||'falha'),9000);
  const res=r.data.resultados||[];const msg=res.map(x=>(BANCO_NOME[x.banco]||x.banco)+': '+(x.ok?x.novas+' nova(s) de '+x.lidas:(x.pulado||('erro · '+x.erro)))).join(' · ')||'nenhuma conexão por API ligada';toast(msg,9000);
  bancosCarregar();if(finTab==='conc')concCarregar();}
async function bancoRemover(id){const c=(bancosCache||[]).find(x=>x.id===id);if(!confirm('Remover a conexão '+(c?BANCO_NOME[c.banco]+' '+(c.apelido||c.conta):'')+'? As linhas de extrato importadas dela também somem (os lançamentos do Flow ficam).'))return;
  const r=await chamarFn('banco-sync',{acao:'remover',orgId:ORG.id,id});toast(r.data&&r.data.ok?'Conexão removida':'Falha');bancosCarregar();}
/* ----- OFX: o app lê o arquivo (SGML ou XML) e manda as linhas para o servidor ----- */
function ofxParse(txt){const t=String(txt||'');const out=[];const tag=(bloco,n)=>{const m=bloco.match(new RegExp('<'+n+'>([^<\\r\\n]*)','i'));return m?m[1].trim():'';};
  const blocos=t.split(/<STMTTRN>/i).slice(1);
  blocos.forEach(b=>{const bl=b.split(/<\/STMTTRN>/i)[0];const dt=tag(bl,'DTPOSTED');const amt=tag(bl,'TRNAMT').replace(',','.');const data=dt.length>=8?dt.slice(0,4)+'-'+dt.slice(4,6)+'-'+dt.slice(6,8):'';const valor=+amt;
    if(!data||!isFinite(valor)||!valor)return;out.push({data,valor:Math.round(valor*100)/100,descricao:(tag(bl,'MEMO')||tag(bl,'NAME')||tag(bl,'TRNTYPE')).slice(0,120),complemento:tag(bl,'NAME')&&tag(bl,'MEMO')?tag(bl,'NAME'):'',documento:tag(bl,'CHECKNUM')||tag(bl,'REFNUM')||'',fitid:tag(bl,'FITID')});});
  const bankId=dig(tag(t,'BANKID')),acct=tag(t,'ACCTID'),branch=tag(t,'BRANCHID');const bal=tag(t,'BALAMT').replace(',','.');
  return {linhas:out,bankId,acct,branch,saldo:bal!==''&&isFinite(+bal)?+bal:null,banco:bankId==='033'?'santander':bankId==='237'?'bradesco':''};}
function ofxImportar(id){const inp=document.createElement('input');inp.type='file';inp.accept='.ofx,.OFX,.txt';inp.onchange=async()=>{const f=inp.files&&inp.files[0];if(!f)return;
  const buf=await f.arrayBuffer();let txt=new TextDecoder('utf-8').decode(buf);if(/CHARSET:1252|ENCODING:USASCII/i.test(txt)||/�/.test(txt))txt=new TextDecoder('windows-1252').decode(buf);
  const p=ofxParse(txt);if(!p.linhas.length)return toast('Não encontrei lançamentos nesse OFX',6000);
  let alvo=id;if(!alvo){const cons=bancosCache||[];const mesmoBanco=cons.filter(c=>!p.banco||c.banco===p.banco);const mesmaConta=mesmoBanco.find(c=>dig(c.conta)&&dig(p.acct).endsWith(dig(c.conta)));alvo=(mesmaConta||mesmoBanco[0]||cons[0]||{}).id;
    if(!alvo){if(!confirm('Nenhuma conexão para '+(BANCO_NOME[p.banco]||'esse banco')+'. Criar uma conexão só de OFX agora?'))return;const r=await chamarFn('banco-sync',{acao:'config',orgId:ORG.id,banco:p.banco||'outro',modo:'ofx',agencia:p.branch,conta:p.acct,apelido:'OFX'});if(!r.data||!r.data.ok)return toast('Falha ao criar a conexão: '+((r.data&&r.data.erro)||''),7000);alvo=r.data.id;}}
  toast('Enviando '+p.linhas.length+' linha(s) do OFX…');const r=await chamarFn('banco-sync',{acao:'ofx',orgId:ORG.id,id:alvo,linhas:p.linhas,saldo:p.saldo});if(!r.data||!r.data.ok)return toast('OFX: '+((r.data&&r.data.erro)||'falha'),8000);
  toast(r.data.novas+' nova(s) de '+r.data.lidas+' linha(s) do OFX',7000);bancosCarregar();if(finTab==='conc')concCarregar();};inp.click();}

/* A Conciliação (banco × Flow) mora em addons/04-conciliacao-bancaria.js */

/* ===== Integração Takeat (PDV) · a chave fica só no servidor (Edge Function takeat-sync) ===== */
function instadeliveryCardHTML(){if(!(typeof sb!=='undefined'&&sb&&CLOUD&&ORG))return '';
  setTimeout(instaCarregarStatus,60);
  const formas=(DB.fin&&DB.fin.instaFormas)||[];const mapa=(DB.fin&&DB.fin.instaMeios)||{};const meios=meiosRec();
  return `<div class="card card-pad" style="grid-column:1/-1">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">InstaDelivery · pedidos por webhook</div><div class="desc">O InstaDelivery envia cada pedido para o Flow na hora. O Flow monta a receita do dia por forma de pagamento nos Lançamentos e põe os itens na Baixa por vendas. Pedidos cancelados saem da receita; o pedido teste do InstaDelivery não conta.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="instaRecarregar()" title="Recarrega os dados da nuvem para ver os pedidos recebidos">⟳ Recarregar</button></div></div>
    <div id="ins_status" class="gp-mini" style="margin-bottom:10px">Consultando…</div>
    <div id="ins_url_box" style="display:none;margin-bottom:12px"><div style="font-size:12.5px;font-weight:600;margin-bottom:4px">URL do webhook (cole em InstaDelivery › Integrações › "URL do webhook 2")</div><div style="display:flex;gap:8px;align-items:center"><input class="input" id="ins_url" readonly style="flex:1;min-width:0;font-size:12px"><button class="btn btn-ghost btn-sm" onclick="navigator.clipboard.writeText($('#ins_url').value).then(()=>toast('URL copiada'))">Copiar</button></div><div class="gp-mini" style="margin-top:4px">Depois de salvar lá, use "Enviar pedido teste": ele aparece aqui como teste, sem gerar receita.</div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="margin:0"><label>ID do negócio no InstaDelivery</label><input class="input" id="ins_store" placeholder="ex.: 164954" style="width:140px"></div>
      <div class="field" style="margin:0"><label>Ajuste de relógio (h) <span class="hint">0 = horário de Brasília</span></label><input type="number" class="input" id="ins_hajuste" step="1" value="0" style="width:110px"></div>
      <div class="field" style="margin:0"><label>Dia vira às (h) <span class="hint">pedidos até essa hora contam no dia anterior</span></label><input type="number" class="input" id="ins_diavira" min="0" max="12" step="1" value="0" style="width:110px"></div>
      <button class="btn btn-primary btn-sm" onclick="instaSalvar()">Salvar</button>
      <button class="btn btn-ghost btn-sm" onclick="instaLigar(true)">Ligar</button>
      <button class="btn btn-ghost btn-sm" onclick="instaLigar(false)" style="color:var(--red)">Desligar</button>
      <button class="btn btn-ghost btn-sm" onclick="instaReprocessar()" title="Refaz a receita e os lotes de todos os dias a partir dos pedidos guardados">Reprocessar</button>
    </div>
    <div id="ins_log" style="margin-top:12px"></div>
    ${formas.length?`<div style="margin-top:14px"><div style="font-size:12.5px;font-weight:600;margin-bottom:4px">Formas de pagamento do InstaDelivery → meio de recebimento do Flow</div><div class="gp-mini" style="margin-bottom:8px">A primeira vez cria um meio com o mesmo nome (ex.: "Cartão de crédito"). Troque aqui para juntar com um meio que já existe; vale para os próximos pedidos (use Reprocessar para os antigos).</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:6px 14px">${formas.map(f=>`<div style="display:flex;gap:8px;align-items:center;font-size:12.5px"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(f.tipo||'')}">${esc(f.id)} · ${esc(f.nome)}</span><select class="input" style="flex:0 0 170px;padding:5px 8px;font-size:12px" onchange="DB.fin.instaMeios=DB.fin.instaMeios||{};DB.fin.instaMeios['${esc(f.id)}']=this.value;save()"><option value="">(criar pelo nome)</option>${meios.map(m=>`<option value="${m.id}" ${mapa[f.id]===m.id?'selected':''}>${esc(m.nome)}</option>`).join('')}</select></div>`).join('')}</div></div>`:''}
    ${prmOnde(['Lançamentos (Receita por meio, "Vendas InstaDelivery")','Estoque › Baixa por vendas','Dashboard e DRE'])}
  </div>`;}
async function instaCarregarStatus(){const el=$('#ins_status');if(!el)return;try{const r=await chamarFn('instadelivery-webhook',{acao:'status',orgId:ORG.id});const c=r.data&&r.data.cfg;
  if(!r.data||!r.data.ok){el.innerHTML='<span style="color:var(--red)">Não foi possível consultar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  if(!c){el.innerHTML=(r.data.outroPdv?'Este restaurante está integrado ao PDV <b>'+esc(r.data.outroPdv)+'</b>. Salvar o InstaDelivery substitui essa integração. ':'')+'Ainda não configurado. Informe o ID do negócio e clique em <b>Salvar</b> para gerar a URL do webhook.';return;}
  if($('#ins_store'))$('#ins_store').value=c.client_id||'';if($('#ins_hajuste'))$('#ins_hajuste').value=c.horas_ajuste||0;if($('#ins_diavira'))$('#ins_diavira').value=c.dia_vira||0;
  if(r.data.url&&$('#ins_url')){$('#ins_url').value=r.data.url;$('#ins_url_box').style.display='';}
  el.innerHTML=`<span class="tag ${c.ativo?'tag-green':'tag-gray'}">${c.ativo?'ligada':'desligada'}</span> loja <b>${esc(c.loja||c.client_id||'')}</b> · <b>${r.data.validos}</b> pedido(s) válidos de ${r.data.pedidos} recebidos${c.ultimo_sync?' · último pedido '+notifQuando(c.ultimo_sync):' · nenhum pedido recebido ainda'}${c.ultimo_erro?' · <span style="color:var(--red)">'+esc(c.ultimo_erro)+'</span>':''}`;
  const lg=$('#ins_log');if(lg){const L=(c.log||[]).slice(0,8);lg.innerHTML=L.length?`<div style="font-size:12px;font-weight:600;margin-bottom:4px">Últimos pedidos recebidos</div>`+L.map(x=>`<div class="gp-mini" style="display:flex;gap:10px;flex-wrap:wrap"><span>${notifQuando(x.em)}</span><span>#${esc(String(x.order_id))}</span><span>${esc(x.origem||'')}</span><span>${esc(x.status||'')}</span><span>${fmtBRL(x.recebido||0)}</span><span>${x.itens||0} item(ns)</span>${x.teste?'<span class="tag tag-gray" style="font-size:9px">teste</span>':''}${x.erro?'<span style="color:var(--red)">'+esc(x.erro)+'</span>':''}</div>`).join(''):'';}
  }catch(e){el.textContent='Falha ao consultar.';}}
async function instaSalvar(){const body={acao:'config',orgId:ORG.id,store_id:($('#ins_store').value||'').trim(),horas_ajuste:parseInt($('#ins_hajuste').value)||0,dia_vira:parseInt($('#ins_diavira').value)||0};
  const r=await chamarFn('instadelivery-webhook',body);if(!r.data||!r.data.ok)return toast('InstaDelivery: '+((r.data&&r.data.erro)||'falha'),7000);
  DB.fin.pdvNome='InstaDelivery';DB.fin.pdvTipo='instadelivery';save();toast('Integração salva. Copie a URL do webhook e cole no InstaDelivery.',6000);instaCarregarStatus();}
async function instaLigar(on){const r=await chamarFn('instadelivery-webhook',{acao:on?'ligar':'desligar',orgId:ORG.id});if(!r.data||!r.data.ok)return toast('InstaDelivery: '+((r.data&&r.data.erro)||'falha'),7000);toast(on?'Integração ligada':'Integração desligada: os pedidos continuam chegando, mas não geram receita');instaCarregarStatus();}
async function instaRecarregar(){try{const q=await sb.from('organizacoes').select('dados,atualizado_em').eq('id',ORG.id).maybeSingle();if(q.data&&q.data.dados){DB=q.data.dados;CLOUD_TS=q.data.atualizado_em;CLOUD_BASE=_cloneDB(DB);normData();}}catch(e){}
  if(current==='financeiro')viewFinanceiro();else if(current==='estoque')viewEstoque();else if(current==='parametros'||current==='financeiro')viewFinanceiro();instaCarregarStatus();toast('Dados recarregados');}
async function instaReprocessar(){if(!confirm('Refazer a receita e os lotes de vendas de todos os dias a partir dos pedidos guardados? Lotes já baixados no estoque não são desfeitos.'))return;toast('Reprocessando…');const r=await chamarFn('instadelivery-webhook',{acao:'reprocessar',orgId:ORG.id});if(!r.data||!r.data.ok)return toast('InstaDelivery: '+((r.data&&r.data.erro)||'falha'),8000);toast((r.data.dias||[]).length+' dia(s) refeitos');instaRecarregar();}
function takeatCardHTML(){if(!(typeof sb!=='undefined'&&sb&&CLOUD&&ORG))return '';
  setTimeout(takeatCarregarStatus,60);
  const formas=(DB.fin&&DB.fin.takeatFormas)||[];const mapa=(DB.fin&&DB.fin.takeatMeios)||{};const meios=meiosRec();
  return `<div class="card card-pad" style="grid-column:1/-1">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Takeat · integração automática</div><div class="desc">Puxa as comandas fechadas do Takeat de hora em hora: receita por forma de pagamento nos Lançamentos, vendas por produto na Baixa por vendas (com a ficha técnica do Flow) e o relatório de venda por produto. As notas de compra recebidas no Takeat entram como lançamento, sem duplicar as já lançadas.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="takeatSync()">⟳ Sincronizar agora</button><button class="btn btn-ghost btn-sm" onclick="takeatConferir()" title="Simula a importação de um período e mostra os totais, sem gravar nada">Conferir período</button><button class="btn btn-ghost btn-sm" onclick="takeatDiag()" title="Mostra o relógio das comandas e as formas de pagamento">Diagnóstico</button></div></div>
    <div id="tka_status" class="gp-mini" style="margin-bottom:10px">Consultando…</div>
    <div class="grid-2">
      <div class="field"><label>Chave de API <span class="hint">gerada em ai-builders.takeat.app · começa com tk_live_</span></label><input class="input" id="tka_key" type="password" placeholder="deixe em branco para manter a atual" autocomplete="new-password"></div>
      <div class="field"><label>Importar desde</label><input type="date" class="input" id="tka_desde" value="${(DB.fin&&DB.fin.takeatDesde)||hojeISO()}"></div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="margin:0"><label>Ajuste de relógio (h) <span class="hint">0 = horário de Brasília</span></label><input type="number" class="input" id="tka_hajuste" step="1" value="${(DB.fin&&DB.fin.takeatHorasAjuste)||0}" style="width:110px"></div>
      <div class="field" style="margin:0"><label>Dia vira às (h) <span class="hint">comandas até essa hora contam no dia anterior</span></label><input type="number" class="input" id="tka_diavira" min="0" max="12" step="1" value="${(DB.fin&&DB.fin.takeatDiaVira)||0}" style="width:110px"></div>
      <button class="btn btn-primary btn-sm" onclick="takeatSalvar()">Salvar e testar</button>
      <button class="btn btn-ghost btn-sm" onclick="takeatLigar(true)">Ligar</button>
      <button class="btn btn-ghost btn-sm" onclick="takeatLigar(false)" style="color:var(--red)">Desligar</button>
    </div>
    ${formas.length?`<div style="margin-top:14px"><div style="font-size:12.5px;font-weight:600;margin-bottom:4px">Formas de pagamento do Takeat → meio de recebimento do Flow</div><div class="gp-mini" style="margin-bottom:8px">A primeira vez cria um meio com o mesmo nome (ex.: "Visa Crédito"). Troque aqui se quiser juntar em um só (ex.: tudo em Cartão de Crédito). Vale para as próximas sincronizações.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:6px 14px">${formas.map(f=>`<div style="display:flex;gap:8px;align-items:center;font-size:12.5px"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(f.tipo||'')} ${esc(f.sub||'')}">${esc(f.nome)}</span><select class="input" style="flex:1;padding:5px 8px" onchange="DB.fin.takeatMeios=DB.fin.takeatMeios||{};DB.fin.takeatMeios['${esc(f.id)}']=this.value;save()">${meios.map(m=>`<option value="${m.id}" ${mapa[f.id]===m.id?'selected':''}>${esc(m.nome)}</option>`).join('')}</select></div>`).join('')}</div></div>`:''}
    ${prmOnde(['Lançamentos (Receita por meio, "Vendas Takeat")','Estoque › Baixa por vendas','Estoque › Vendas por produto','Dashboard e DRE'])}
  </div>`;}
async function takeatCarregarStatus(){const el=$('#tka_status');if(!el)return;try{const r=await chamarFn('takeat-sync',{acao:'status',orgId:ORG.id});const c=r.data&&r.data.cfg;
  if(!r.data||!r.data.ok){el.innerHTML='<span style="color:var(--red)">Não foi possível consultar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  if(!c){el.innerHTML=(r.data.outroPdv?'Este restaurante está integrado ao PDV <b>'+esc(r.data.outroPdv)+'</b>. Salvar uma chave do Takeat substitui essa integração. ':'')+'Ainda não configurado. Cole a chave do Takeat e clique em <b>Salvar e testar</b>.';return;}
  if($('#tka_desde')&&c.desde)$('#tka_desde').value=c.desde;if($('#tka_hajuste'))$('#tka_hajuste').value=c.horas_ajuste||0;if($('#tka_diavira'))$('#tka_diavira').value=c.dia_vira||0;
  const ult=c.log&&c.log[0];const ch=c.chamadas&&c.chamadas.rotas?Object.entries(c.chamadas.rotas).map(([r,n])=>n+' em '+r.replace(/^\/v\d\//,'')).join(', '):'';
  el.innerHTML=`<span class="tag ${c.ativo?'tag-green':'tag-gray'}">${c.ativo?'ligada':'desligada'}</span> loja <b>${esc(c.loja||c.client_id||'')}</b> · <b>${r.data.pedidos}</b> comanda(s) importadas · desde ${fmtDataBR(c.desde)}${c.ultimo_sync?' · última sincronização '+notifQuando(c.ultimo_sync):''}${c.pendentes?' · <span style="color:var(--amber)">ainda há comandas na fila</span>':''}${c.ultimo_erro?' · <span style="color:var(--red)">'+esc(c.ultimo_erro)+'</span>':''}${ch?'<div>chamadas hoje (limite 500 por rota): '+esc(ch)+'</div>':''}${ult?'<div>última: '+ult.novas+' comanda(s) · vendas '+fmtBRL(ult.vendas||0)+' · recebido '+fmtBRL(ult.recebido||0)+' · '+(ult.dias||[]).map(fmtDataBR).join(', ')+(ult.notas&&ult.notas.novas?' · '+ult.notas.novas+' nota(s) de compra':'')+'</div>':''}`;}catch(e){el.textContent='Falha ao consultar.';}}
async function takeatSalvar(){const body={acao:'config',orgId:ORG.id,api_key:($('#tka_key').value||'').trim(),desde:$('#tka_desde').value,horas_ajuste:parseInt($('#tka_hajuste').value)||0,dia_vira:parseInt($('#tka_diavira').value)||0};
  toast('Testando a chave no Takeat…');const r=await chamarFn('takeat-sync',body);if(!r.data||!r.data.ok)return toast('Takeat: '+((r.data&&r.data.erro)||'falha'),7000);
  DB.fin.takeatDesde=body.desde;DB.fin.takeatHorasAjuste=body.horas_ajuste;DB.fin.takeatDiaVira=body.dia_vira;DB.fin.pdvNome='Takeat';DB.fin.pdvTipo='takeat';save();$('#tka_key').value='';
  toast('Conectado à loja '+(r.data.loja||r.data.restaurant_id)+' · a integração está ligada',6000);takeatCarregarStatus();}
async function takeatSync(){toast('Sincronizando com o Takeat…');const r=await chamarFn('takeat-sync',{acao:'sync',orgId:ORG.id});if(!r.data||!r.data.ok)return toast('Takeat: '+((r.data&&r.data.erro)||'falha'),8000);
  if(r.data.pulado)return toast('Takeat: '+r.data.pulado,7000);
  toast(r.data.novas+' comanda(s) importadas · vendas '+fmtBRL(r.data.vendas||0)+(r.data.notas&&r.data.notas.novas?' · '+r.data.notas.novas+' nota(s) de compra':'')+(r.data.aviso?' · '+r.data.aviso:''),9000);
  try{const q=await sb.from('organizacoes').select('dados,atualizado_em').eq('id',ORG.id).maybeSingle();if(q.data&&q.data.dados){DB=q.data.dados;CLOUD_TS=q.data.atualizado_em;CLOUD_BASE=_cloneDB(DB);normData();}}catch(e){}
  if(current==='financeiro')viewFinanceiro();else if(current==='estoque')viewEstoque();takeatCarregarStatus();}
function takeatConferir(){const h=hojeISO();modal(`<div class="modal-head"><h3>Conferir período no Takeat</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="gp-mini" style="margin-bottom:10px">Lê as comandas do período e mostra os totais por categoria e forma de pagamento, para bater com o relatório do Takeat. Não grava nada.</div>
    <div class="grid-2"><div class="field"><label>De</label><input type="date" class="input" id="tkc_de" value="${h.slice(0,7)}-01"></div><div class="field"><label>Até</label><input type="date" class="input" id="tkc_ate" value="${h}"></div></div>
    <div id="tkc_out" class="gp-mini"></div></div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button><button class="btn btn-primary" onclick="takeatConferirExec()">Conferir</button></div>`);}
async function takeatConferirExec(){const el=$('#tkc_out');el.textContent='Lendo as comandas…';const r=await chamarFn('takeat-sync',{acao:'conferir',orgId:ORG.id,de:$('#tkc_de').value,ate:$('#tkc_ate').value});const d=r.data||{};
  if(!d.ok){el.innerHTML='<span style="color:var(--red)">'+esc(d.erro||'falha')+'</span>';return;}
  const cats=Object.entries(d.porCategoria||{});const meios=Object.entries(d.porMeio||{});
  el.innerHTML=`<div style="font-size:13.5px;margin:6px 0"><b>${d.validas}</b> comandas fechadas · vendas <b>${fmtBRL(d.vendas||0)}</b> · <b>${fmtN(d.itens||0)}</b> itens · recebido <b>${fmtBRL(d.recebido||0)}</b>${d.truncado?' · <span style="color:var(--amber)">período grande: leitura parcial</span>':''}</div>
    <table style="width:100%;font-size:12.5px"><thead><tr><th style="text-align:left">Categoria</th><th class="num">Itens</th><th class="num">Vendas</th></tr></thead><tbody>${cats.map(([c,v])=>`<tr><td>${esc(c)}</td><td class="num">${fmtN(v.qtd)}</td><td class="num">${fmtBRL(v.valor)}</td></tr>`).join('')}</tbody></table>
    <div style="margin-top:8px"><b>Por forma de pagamento:</b> ${meios.map(([m,v])=>esc(m)+' '+fmtBRL(v)).join(' · ')}</div>`;}
async function takeatDiag(){const r=await chamarFn('takeat-sync',{acao:'diagnostico',orgId:ORG.id});if(!r.data||!r.data.ok)return toast('Takeat: '+((r.data&&r.data.erro)||'falha'),6000);const d=r.data;
  modal(`<div class="modal-head"><h3>Diagnóstico Takeat</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body" style="font-size:13px">
    <div><b>${esc(d.loja||'')}</b> · ${esc(d.fuso||'')} · ${d.pedidos} comandas nos últimos 7 dias</div>
    <div class="gp-mini" style="margin:8px 0">Comandas por hora (horário de Brasília). Se a casa fecha depois da meia-noite, use "Dia vira às" para que as comandas da madrugada contem no dia anterior.</div>
    <div style="display:flex;gap:3px;align-items:flex-end;height:120px;border-bottom:1px solid var(--line)">${Array.from({length:24},(_,h)=>{const k=String(h).padStart(2,'0');const v=(d.por_hora||{})[k]||0;const mx=Math.max(1,...Object.values(d.por_hora||{}));return `<div title="${k}h: ${v}" style="flex:1;background:var(--navy);height:${Math.round(v/mx*100)}%;min-height:1px"></div>`;}).join('')}</div>
    <div style="display:flex;gap:3px;font-size:9px;color:var(--soft)">${Array.from({length:24},(_,h)=>`<div style="flex:1;text-align:center">${h%3?'':h}</div>`).join('')}</div>
    <div style="margin-top:10px"><b>Formas de pagamento:</b> ${(d.formas||[]).map(f=>esc(f.nome)).join(' · ')}</div>
    <div class="gp-mini" style="margin-top:8px">Chamadas hoje: ${esc(Object.entries((d.chamadas&&d.chamadas.rotas)||{}).map(([r,n])=>n+' '+r).join(' · ')||'0')}</div>
  </div><div class="modal-foot"><button class="btn btn-primary" onclick="closeModal()">Fechar</button></div>`);}
async function takeatLigar(on){const r=await chamarFn('takeat-sync',{acao:on?'ligar':'desligar',orgId:ORG.id});toast(r.data&&r.data.ok?(on?'Integração ligada':'Integração desligada'):'Falha');takeatCarregarStatus();}
/* ----- Cardápio Web · integração automática (09/11/2026) ----- */
function cardapiowebCardHTML(){if(!(typeof sb!=='undefined'&&sb&&CLOUD&&ORG))return '';
  setTimeout(cwCarregarStatus,60);
  const formas=(DB.fin&&DB.fin.cwFormas)||[];const mapa=(DB.fin&&DB.fin.cwMeios)||{};const meios=meiosRec();
  return `<div class="card card-pad" style="grid-column:1/-1">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Cardápio Web · integração automática</div><div class="desc">Puxa os pedidos concluídos do Cardápio Web (balcão, mesa, delivery próprio, iFood, 99Food) a cada 15 minutos: receita por forma de pagamento nos Lançamentos, vendas por item e adicionais na Baixa por vendas (com a ficha técnica do Flow) e o relatório de venda por produto.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="cwSync()">⟳ Sincronizar agora</button><button class="btn btn-ghost btn-sm" onclick="cwDiag()" title="Mostra o relógio dos pedidos, os canais e as formas de pagamento">Diagnóstico</button></div></div>
    <div id="cw_status" class="gp-mini" style="margin-bottom:10px">Consultando…</div>
    <div class="grid-2">
      <div class="field"><label>Token da API <span class="hint">Portal do Cardápio Web › Configurações › Integrações › API</span></label><input class="input" id="cw_token" type="password" placeholder="deixe em branco para manter o atual" autocomplete="new-password"></div>
      <div class="field"><label>Importar desde</label><input type="date" class="input" id="cw_desde" value="${(DB.fin&&DB.fin.cwDesde)||hojeISO()}"></div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="margin:0"><label>Dia vira às (h) <span class="hint">pedidos da madrugada até essa hora contam no dia anterior</span></label><input type="number" class="input" id="cw_diavira" min="0" max="12" step="1" value="${(DB.fin&&DB.fin.cwDiaVira)||0}" style="width:110px"></div>
      <button class="btn btn-primary btn-sm" onclick="cwSalvar()">Salvar e testar</button>
      <button class="btn btn-ghost btn-sm" onclick="cwLigar(true)">Ligar</button>
      <button class="btn btn-ghost btn-sm" onclick="cwLigar(false)" style="color:var(--red)">Desligar</button>
    </div>
    ${formas.length?`<div style="margin-top:14px"><div style="font-size:12.5px;font-weight:600;margin-bottom:4px">Formas de pagamento do Cardápio Web → meio de recebimento do Flow</div><div class="gp-mini" style="margin-bottom:8px">A primeira vez cria um meio com o mesmo nome. Troque aqui se quiser juntar (ex.: iFood voucher dentro de iFood). Vale para as próximas sincronizações.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:6px 14px">${formas.map(f=>`<div style="display:flex;gap:8px;align-items:center;font-size:12.5px"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(f.sub||'')}">${esc(f.nome)}</span><select class="input" style="flex:1;padding:5px 8px" onchange="DB.fin.cwMeios=DB.fin.cwMeios||{};DB.fin.cwMeios['${esc(f.id)}']=this.value;save()">${meios.map(m=>`<option value="${m.id}" ${mapa[f.id]===m.id?'selected':''}>${esc(m.nome)}</option>`).join('')}</select></div>`).join('')}</div></div>`:''}
    ${prmOnde(['Lançamentos (Receita por meio, "Vendas Cardápio Web")','Estoque › Baixa por vendas','Estoque › Vendas por produto','Dashboard e DRE'])}
  </div>`;}
async function cwCarregarStatus(){const el=$('#cw_status');if(!el)return;try{const r=await chamarFn('cardapioweb-sync',{acao:'status',orgId:ORG.id});const c=r.data&&r.data.cfg;
  if(!r.data||!r.data.ok){el.innerHTML='<span style="color:var(--red)">Não foi possível consultar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  if(!c){el.innerHTML=(r.data.outroPdv?'Este restaurante está integrado ao PDV <b>'+esc(r.data.outroPdv)+'</b>. Salvar um token do Cardápio Web substitui essa integração. ':'')+'Ainda não configurado. Cole o token e clique em <b>Salvar e testar</b>.';return;}
  if($('#cw_desde')&&c.desde)$('#cw_desde').value=c.desde;if($('#cw_diavira'))$('#cw_diavira').value=c.dia_vira||0;
  const ult=c.log&&c.log[0];
  el.innerHTML=`<span class="tag ${c.ativo?'tag-green':'tag-gray'}">${c.ativo?'ligada':'desligada'}</span> loja <b>${esc(c.loja||c.client_id||'')}</b> · <b>${r.data.pedidos}</b> pedido(s) importados · desde ${fmtDataBR(c.desde)}${c.ultimo_sync?' · última sincronização '+notifQuando(c.ultimo_sync):''}${c.pendentes?' · <span style="color:var(--amber)">ainda há pedidos na fila</span>':''}${c.ultimo_erro?' · <span style="color:var(--red)">'+esc(c.ultimo_erro)+'</span>':''}${ult?'<div>última: '+ult.novos+' pedido(s) · recebido '+fmtBRL(ult.recebido||0)+' · '+(ult.dias||[]).map(fmtDataBR).join(', ')+'</div>':''}`;}catch(e){el.textContent='Falha ao consultar.';}}
async function cwSalvar(){const body={acao:'config',orgId:ORG.id,token:($('#cw_token').value||'').trim(),desde:$('#cw_desde').value,dia_vira:parseInt($('#cw_diavira').value)||0};
  toast('Testando o token no Cardápio Web…');const r=await chamarFn('cardapioweb-sync',body);if(!r.data||!r.data.ok)return toast('Cardápio Web: '+((r.data&&r.data.erro)||'falha'),7000);
  DB.fin.cwDesde=body.desde;DB.fin.cwDiaVira=body.dia_vira;DB.fin.pdvNome='Cardápio Web';DB.fin.pdvTipo='cardapioweb';save();$('#cw_token').value='';
  toast('Conectado à loja '+(r.data.loja||r.data.loja_id)+' · a integração está ligada',6000);cwCarregarStatus();}
async function cwSync(){toast('Sincronizando com o Cardápio Web…');const r=await chamarFn('cardapioweb-sync',{acao:'sync',orgId:ORG.id});if(!r.data||!r.data.ok)return toast('Cardápio Web: '+((r.data&&r.data.erro)||'falha'),8000);
  if(r.data.pulado)return toast('Cardápio Web: '+r.data.pulado,7000);
  toast(r.data.novos+' pedido(s) importados · recebido '+fmtBRL(r.data.recebido||0)+(r.data.aviso?' · '+r.data.aviso:''),9000);
  try{const q=await sb.from('organizacoes').select('dados,atualizado_em').eq('id',ORG.id).maybeSingle();if(q.data&&q.data.dados){DB=q.data.dados;CLOUD_TS=q.data.atualizado_em;CLOUD_BASE=_cloneDB(DB);normData();}}catch(e){}
  if(current==='financeiro')viewFinanceiro();else if(current==='estoque')viewEstoque();cwCarregarStatus();}
async function cwDiag(){const r=await chamarFn('cardapioweb-sync',{acao:'diagnostico',orgId:ORG.id});if(!r.data||!r.data.ok)return toast('Cardápio Web: '+((r.data&&r.data.erro)||'falha'),6000);const d=r.data;
  modal(`<div class="modal-head"><h3>Diagnóstico Cardápio Web</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body" style="font-size:13px">
    <div><b>${esc(d.loja||'')}</b> · ${esc(d.fuso||'')} · ${d.pedidos} pedidos concluídos nos últimos 7 dias</div>
    <div class="gp-mini" style="margin:8px 0">Pedidos por hora. Se a casa fecha depois da meia-noite, use "Dia vira às" para que os pedidos da madrugada contem no dia anterior.</div>
    <div style="display:flex;gap:3px;align-items:flex-end;height:120px;border-bottom:1px solid var(--line)">${Array.from({length:24},(_,h)=>{const k=String(h).padStart(2,'0');const v=(d.por_hora||{})[k]||0;const mx=Math.max(1,...Object.values(d.por_hora||{}));return `<div title="${k}h: ${v}" style="flex:1;background:var(--navy);height:${Math.round(v/mx*100)}%;min-height:1px"></div>`;}).join('')}</div>
    <div style="display:flex;gap:3px;font-size:9px;color:var(--soft)">${Array.from({length:24},(_,h)=>`<div style="flex:1;text-align:center">${h%3?'':h}</div>`).join('')}</div>
    <div style="margin-top:10px"><b>Canais:</b> ${Object.entries(d.canais||{}).map(([c,n])=>esc(c)+' '+n).join(' · ')}</div>
    <div style="margin-top:6px"><b>Formas de pagamento:</b> ${(d.formas||[]).map(f=>esc(f.nome)).join(' · ')}</div>
  </div><div class="modal-foot"><button class="btn btn-primary" onclick="closeModal()">Fechar</button></div>`);}
async function cwLigar(on){const r=await chamarFn('cardapioweb-sync',{acao:on?'ligar':'desligar',orgId:ORG.id});toast(r.data&&r.data.ok?(on?'Integração ligada':'Integração desligada'):'Falha');cwCarregarStatus();}
/* ----- ERP MPi (Meu ERP Online) · integração automática (16/11/2026) ----- */
function mpiCardHTML(){if(!(typeof sb!=='undefined'&&sb&&CLOUD&&ORG))return '';
  setTimeout(mpiCarregarStatus,60);
  const formas=(DB.fin&&DB.fin.mpiFormas)||[];const mapa=(DB.fin&&DB.fin.mpiMeios)||{};const meios=meiosRec();
  return `<div class="card card-pad" style="grid-column:1/-1">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">ERP MPi · integração automática</div><div class="desc">Puxa as vendas do ERP da MPi (Meu ERP Online) a cada 15 minutos: cupons fiscais e pedidos de venda emitidos. A receita entra nos Lançamentos por forma de pagamento, e os produtos vendidos vão para a Baixa por vendas (com a ficha técnica do Flow) e para o relatório de venda por produto. Venda cancelada depois é estornada.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="mpiSync()">⟳ Sincronizar agora</button><button class="btn btn-ghost btn-sm" onclick="mpiDiag()" title="Mostra o relógio das vendas, os tipos de documento e as formas de pagamento">Diagnóstico</button></div></div>
    <div id="mpi_status" class="gp-mini" style="margin-bottom:10px">Consultando…</div>
    <div class="grid-2">
      <div class="field"><label>Token da API pública <span class="hint">fornecido pela MPi para o CNPJ do restaurante</span></label><input class="input" id="mpi_token" type="password" placeholder="deixe em branco para manter o atual" autocomplete="new-password"></div>
      <div class="field"><label>Importar desde</label><input type="date" class="input" id="mpi_desde" value="${(DB.fin&&DB.fin.mpiDesde)||hojeISO()}"></div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="margin:0"><label>Dia vira às (h) <span class="hint">vendas da madrugada até essa hora contam no dia anterior</span></label><input type="number" class="input" id="mpi_diavira" min="0" max="12" step="1" value="${(DB.fin&&DB.fin.mpiDiaVira)||0}" style="width:110px"></div>
      <button class="btn btn-primary btn-sm" onclick="mpiSalvar()">Salvar e testar</button>
      <button class="btn btn-ghost btn-sm" onclick="mpiLigar(true)">Ligar</button>
      <button class="btn btn-ghost btn-sm" onclick="mpiLigar(false)" style="color:var(--red)">Desligar</button>
    </div>
    ${formas.length?`<div style="margin-top:14px"><div style="font-size:12.5px;font-weight:600;margin-bottom:4px">Formas de pagamento da MPi → meio de recebimento do Flow</div><div class="gp-mini" style="margin-bottom:8px">Cartão no TEF e na maquininha do mesmo tipo entram no mesmo meio. Troque aqui se quiser separar ou juntar. Vale para as próximas sincronizações.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:6px 14px">${formas.map(f=>`<div style="display:flex;gap:8px;align-items:center;font-size:12.5px"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(f.nome||'')}">${esc(f.sub||f.nome)}</span><select class="input" style="flex:1;padding:5px 8px" onchange="DB.fin.mpiMeios=DB.fin.mpiMeios||{};DB.fin.mpiMeios['${esc(f.id)}']=this.value;save()">${meios.map(m=>`<option value="${m.id}" ${mapa[f.id]===m.id?'selected':''}>${esc(m.nome)}</option>`).join('')}</select></div>`).join('')}</div></div>`:''}
    ${prmOnde(['Lançamentos (Receita por meio, "Vendas ERP MPi")','Estoque › Baixa por vendas','Estoque › Vendas por produto','Dashboard e DRE'])}
  </div>`;}
async function mpiCarregarStatus(){const el=$('#mpi_status');if(!el)return;try{const r=await chamarFn('mpi-sync',{acao:'status',orgId:ORG.id});const c=r.data&&r.data.cfg;
  if(!r.data||!r.data.ok){el.innerHTML='<span style="color:var(--red)">Não foi possível consultar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  if(!c){el.innerHTML=(r.data.outroPdv?'Este restaurante está integrado ao PDV <b>'+esc(r.data.outroPdv)+'</b>. Salvar um token da MPi substitui essa integração. ':'')+'Ainda não configurado. Cole o token e clique em <b>Salvar e testar</b>.';return;}
  if($('#mpi_desde')&&c.desde)$('#mpi_desde').value=c.desde;if($('#mpi_diavira'))$('#mpi_diavira').value=c.dia_vira||0;
  const ult=c.log&&c.log[0];
  el.innerHTML=`<span class="tag ${c.ativo?'tag-green':'tag-gray'}">${c.ativo?'ligada':'desligada'}</span> empresa <b>${esc(c.loja||c.client_id||'')}</b> · <b>${r.data.pedidos}</b> venda(s) importadas · desde ${fmtDataBR(c.desde)}${c.ultimo_sync?' · última sincronização '+notifQuando(c.ultimo_sync):''}${c.pendentes?' · <span style="color:var(--amber)">ainda falta histórico para importar</span>':''}${c.ultimo_erro?' · <span style="color:var(--red)">'+esc(c.ultimo_erro)+'</span>':''}${ult?'<div>última: '+(ult.novos||0)+' venda(s) · recebido '+fmtBRL(ult.recebido||0)+(ult.estornos?' · '+ult.estornos+' cancelada(s) estornada(s)':'')+((ult.dias||[]).length?' · '+(ult.dias||[]).slice(-4).map(fmtDataBR).join(', '):'')+'</div>':''}`;}catch(e){el.textContent='Falha ao consultar.';}}
async function mpiSalvar(){const body={acao:'config',orgId:ORG.id,token:($('#mpi_token').value||'').trim(),desde:$('#mpi_desde').value,dia_vira:parseInt($('#mpi_diavira').value)||0};
  toast('Testando o token no ERP MPi…');const r=await chamarFn('mpi-sync',body);if(!r.data||!r.data.ok)return toast('ERP MPi: '+((r.data&&r.data.erro)||'falha'),7000);
  DB.fin.mpiDesde=body.desde;DB.fin.mpiDiaVira=body.dia_vira;DB.fin.pdvNome='ERP MPi';DB.fin.pdvTipo='mpi';save();$('#mpi_token').value='';
  toast('Conectado à empresa '+(r.data.loja||'')+' · a integração está ligada',6000);mpiCarregarStatus();}
async function mpiSync(){toast('Sincronizando com o ERP MPi…');const r=await chamarFn('mpi-sync',{acao:'sync',orgId:ORG.id});if(!r.data||!r.data.ok)return toast('ERP MPi: '+((r.data&&r.data.erro)||'falha'),8000);
  if(r.data.pulado)return toast('ERP MPi: '+r.data.pulado,7000);
  toast((r.data.novos||0)+' venda(s) importadas · recebido '+fmtBRL(r.data.recebido||0)+(r.data.estornos?' · '+r.data.estornos+' cancelada(s) estornada(s)':'')+(r.data.aviso?' · '+r.data.aviso:''),9000);
  try{const q=await sb.from('organizacoes').select('dados,atualizado_em').eq('id',ORG.id).maybeSingle();if(q.data&&q.data.dados){DB=q.data.dados;CLOUD_TS=q.data.atualizado_em;CLOUD_BASE=_cloneDB(DB);normData();}}catch(e){}
  if(current==='financeiro')viewFinanceiro();else if(current==='estoque')viewEstoque();mpiCarregarStatus();}
async function mpiDiag(){const r=await chamarFn('mpi-sync',{acao:'diagnostico',orgId:ORG.id});if(!r.data||!r.data.ok)return toast('ERP MPi: '+((r.data&&r.data.erro)||'falha'),6000);const d=r.data;
  modal(`<div class="modal-head"><h3>Diagnóstico ERP MPi</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body" style="font-size:13px">
    <div><b>${esc(d.loja||'')}</b> · ${esc(d.fuso||'')} · ${d.pedidos} venda(s) nos últimos 7 dias, somando ${fmtBRL(d.valor||0)}</div>
    <div class="gp-mini" style="margin:8px 0">Vendas por hora. Se a casa fecha depois da meia-noite, use "Dia vira às" para que as vendas da madrugada contem no dia anterior.</div>
    <div style="display:flex;gap:3px;align-items:flex-end;height:120px;border-bottom:1px solid var(--line)">${Array.from({length:24},(_,h)=>{const k=String(h).padStart(2,'0');const v=(d.por_hora||{})[k]||0;const mx=Math.max(1,...Object.values(d.por_hora||{}));return `<div title="${k}h: ${v}" style="flex:1;background:var(--navy);height:${Math.round(v/mx*100)}%;min-height:1px"></div>`;}).join('')}</div>
    <div style="display:flex;gap:3px;font-size:9px;color:var(--soft)">${Array.from({length:24},(_,h)=>`<div style="flex:1;text-align:center">${h%3?'':h}</div>`).join('')}</div>
    <div style="margin-top:10px"><b>Documentos do período:</b> ${Object.entries(d.tipos||{}).map(([c,o])=>esc(c)+' '+o.n+' ('+fmtBRL(o.valor||0)+')').join(' · ')}</div>
    <div class="gp-mini" style="margin-top:4px">Entram como venda os documentos emitidos de saída que geram recebimento (cupom fiscal e pedido de venda). Abertura, fechamento e suprimento de caixa ficam de fora.</div>
    <div style="margin-top:6px"><b>Formas de pagamento:</b> ${(d.formas||[]).map(f=>esc(f.sub||f.nome)+' → '+esc(f.nome)).join(' · ')}</div>
  </div><div class="modal-foot"><button class="btn btn-primary" onclick="closeModal()">Fechar</button></div>`);}
async function mpiLigar(on){const r=await chamarFn('mpi-sync',{acao:on?'ligar':'desligar',orgId:ORG.id});toast(r.data&&r.data.ok?(on?'Integração ligada':'Integração desligada'):'Falha');mpiCarregarStatus();}
/* ----- MPi Delivery (Deeliv) · link de pedidos com balcão, mesa e delivery · integração automática (09/12/2026) ----- */
const deelivOrg=()=>(typeof ORG!=='undefined'&&ORG&&ORG.id)||'preview';
function deelivCardHTML(){if(!((typeof sb!=='undefined'&&sb&&CLOUD&&ORG)||window.__deelivPreview))return '';
  setTimeout(deelivCarregarStatus,60);
  const formas=(DB.fin&&DB.fin.deelivFormas)||[];const mapa=(DB.fin&&DB.fin.deelivMeios)||{};const meios=meiosRec();
  return `<div class="card card-pad" style="grid-column:1/-1">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">MPi Delivery · integração automática</div><div class="desc">Puxa as vendas do MPi Delivery (o link de pedidos da MPi, feito no Deeliv) a cada 15 minutos: balcão, retirada, consumo no local, delivery e mesas fechadas. A receita entra nos Lançamentos por forma de pagamento, e os produtos vendidos vão para a Baixa por vendas (com a ficha técnica do Flow) e para o relatório de venda por produto. Pedido rejeitado ou com desistência depois é estornado.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="deelivSync()">⟳ Sincronizar agora</button><button class="btn btn-ghost btn-sm" onclick="deelivDiag()" title="Mostra os pedidos por situação, o relógio das vendas e as formas de pagamento">Diagnóstico</button></div></div>
    <div id="deeliv_status" class="gp-mini" style="margin-bottom:10px">Consultando…</div>
    <div class="grid-2">
      <div class="field"><label>Api token <span class="hint">no painel do MPi Delivery: Portal › Estabelecimento › aba Integrações &amp; PDVs</span></label><input class="input" id="deeliv_token" type="password" placeholder="deixe em branco para manter o atual" autocomplete="new-password"></div>
      <div class="field"><label>Importar desde</label><input type="date" class="input" id="deeliv_desde" value="${(DB.fin&&DB.fin.deelivDesde)||hojeISO()}"></div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="margin:0"><label>Dia vira às (h) <span class="hint">vendas da madrugada até essa hora contam no dia anterior</span></label><input type="number" class="input" id="deeliv_diavira" min="0" max="12" step="1" value="${(DB.fin&&DB.fin.deelivDiaVira)||0}" style="width:110px"></div>
      <button class="btn btn-primary btn-sm" onclick="deelivSalvar()">Salvar e testar</button>
      <button class="btn btn-ghost btn-sm" onclick="deelivLigar(true)">Ligar</button>
      <button class="btn btn-ghost btn-sm" onclick="deelivLigar(false)" style="color:var(--red)">Desligar</button>
    </div>
    ${formas.length?`<div style="margin-top:14px"><div style="font-size:12.5px;font-weight:600;margin-bottom:4px">Formas de pagamento do MPi Delivery → meio de recebimento do Flow</div><div class="gp-mini" style="margin-bottom:8px">Pedido fechado sem marcar a forma entra em "A conferir". Troque aqui se quiser separar ou juntar. Vale para as próximas sincronizações.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:6px 14px">${formas.map(f=>`<div style="display:flex;gap:8px;align-items:center;font-size:12.5px"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(f.nome||'')}">${esc(f.sub||f.nome)}</span><select class="input" style="flex:1;padding:5px 8px" onchange="DB.fin.deelivMeios=DB.fin.deelivMeios||{};if(this.value)DB.fin.deelivMeios['${esc(f.id)}']=this.value;else delete DB.fin.deelivMeios['${esc(f.id)}'];save()"><option value="" ${mapa[f.id]&&meios.some(m=>m.id===mapa[f.id])?'':'selected'}>automático: ${esc(f.nome)}</option>${meios.map(m=>`<option value="${m.id}" ${mapa[f.id]===m.id?'selected':''}>${esc(m.nome)}</option>`).join('')}</select></div>`).join('')}</div></div>`:''}
    ${prmOnde(['Lançamentos (Receita por meio, "Vendas MPi Delivery")','Estoque › Baixa por vendas','Estoque › Vendas por produto','Dashboard e DRE'])}
  </div>`;}
async function deelivCarregarStatus(){const el=$('#deeliv_status');if(!el)return;try{const r=await chamarFn('deeliv-sync',{acao:'status',orgId:deelivOrg()});const c=r.data&&r.data.cfg;
  if(!r.data||!r.data.ok){el.innerHTML='<span style="color:var(--red)">Não foi possível consultar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  if(!c){el.innerHTML=(r.data.outroPdv?'Este restaurante está integrado ao PDV <b>'+esc(r.data.outroPdv)+'</b>. Salvar um token do MPi Delivery substitui essa integração. ':'')+'Ainda não configurado. Cole o Api token e clique em <b>Salvar e testar</b>.';return;}
  if($('#deeliv_desde')&&c.desde)$('#deeliv_desde').value=c.desde;if($('#deeliv_diavira'))$('#deeliv_diavira').value=c.dia_vira||0;
  const ult=c.log&&c.log[0];
  el.innerHTML=`<span class="tag ${c.ativo?'tag-green':'tag-gray'}">${c.ativo?'ligada':'desligada'}</span> estabelecimento <b>${esc(c.loja||c.client_id||'')}</b> · <b>${r.data.pedidos}</b> venda(s) importadas · desde ${fmtDataBR(c.desde)}${c.ultimo_sync?' · última sincronização '+notifQuando(c.ultimo_sync):''}${c.pendentes?' · <span style="color:var(--amber)">ainda há pedidos para importar</span>':''}${c.ultimo_erro?' · <span style="color:var(--red)">'+esc(c.ultimo_erro)+'</span>':''}${ult?'<div>última: '+(ult.novos||0)+' venda(s) · recebido '+fmtBRL(ult.recebido||0)+(ult.estornos?' · '+ult.estornos+' estornada(s)':'')+((ult.dias||[]).length?' · '+(ult.dias||[]).slice(-4).map(fmtDataBR).join(', '):'')+'</div>':''}`;}catch(e){el.textContent='Falha ao consultar.';}}
async function deelivSalvar(){const body={acao:'config',orgId:deelivOrg(),token:($('#deeliv_token').value||'').trim(),desde:$('#deeliv_desde').value,dia_vira:parseInt($('#deeliv_diavira').value)||0,loja:(DB.conta&&DB.conta.nome)||(ORG&&ORG.nome)||''};
  toast('Testando o token no MPi Delivery…');const r=await chamarFn('deeliv-sync',body);if(!r.data||!r.data.ok)return toast('MPi Delivery: '+((r.data&&r.data.erro)||'falha'),7000);
  DB.fin.deelivDesde=body.desde;DB.fin.deelivDiaVira=body.dia_vira;DB.fin.pdvNome='MPi Delivery';DB.fin.pdvTipo='deeliv';save();$('#deeliv_token').value='';
  toast('Conectado ao estabelecimento '+(r.data.estabelecimento||'')+' · a integração está ligada',6000);deelivCarregarStatus();}
async function deelivSync(){toast('Sincronizando com o MPi Delivery…');const r=await chamarFn('deeliv-sync',{acao:'sync',orgId:deelivOrg()});if(!r.data||!r.data.ok)return toast('MPi Delivery: '+((r.data&&r.data.erro)||'falha'),8000);
  if(r.data.pulado)return toast('MPi Delivery: '+r.data.pulado,7000);
  toast((r.data.novos||0)+' venda(s) importadas · recebido '+fmtBRL(r.data.recebido||0)+(r.data.estornos?' · '+r.data.estornos+' estornada(s)':'')+(r.data.aviso?' · '+r.data.aviso:''),9000);
  try{const q=await sb.from('organizacoes').select('dados,atualizado_em').eq('id',ORG.id).maybeSingle();if(q.data&&q.data.dados){DB=q.data.dados;CLOUD_TS=q.data.atualizado_em;CLOUD_BASE=_cloneDB(DB);normData();}}catch(e){}
  if(current==='financeiro')viewFinanceiro();else if(current==='estoque')viewEstoque();deelivCarregarStatus();}
const DEELIV_ST={ABE:'Aberto',PEN:'Pendente',ACE:'Aceito',PRE:'Preparado',COL:'Coletado',LOC:'No local',ENT:'Entregue',RET:'Retirado',COM:'Completo',AVA:'Avaliado',REJ:'Rejeitado',DES:'Desistência'};
const DEELIV_TIPO={BAL:'Balcão',MES:'Mesa',RET:'Retirada',CON:'Consumo no local',DRI:'Drive-thru',ENT:'Entrega'};
async function deelivDiag(){const r=await chamarFn('deeliv-sync',{acao:'diagnostico',orgId:deelivOrg()});if(!r.data||!r.data.ok)return toast('MPi Delivery: '+((r.data&&r.data.erro)||'falha'),6000);const d=r.data;const ph=d.por_hora||{};const mx=Math.max(1,...Object.values(ph));
  modal(`<div class="modal-head"><h3>Diagnóstico MPi Delivery</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body" style="font-size:13px">
    <div><b>${esc(d.loja||'')}</b> · fuso ${esc(d.fuso||'')}</div>
    <div style="margin-top:8px"><b>Pedidos por situação</b> <span class="gp-mini">(total na lista · último pedido)</span></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:2px 14px;margin-top:4px">${Object.entries(d.status||{}).map(([k,o])=>`<div>${esc(DEELIV_ST[k]||k)}: <b>${o.n}</b>${o.ultimo?' <span class="gp-mini">· '+esc(fmtDataBR(String(o.ultimo).slice(0,10)))+'</span>':''}</div>`).join('')}</div>
    <div class="gp-mini" style="margin:6px 0 10px">Entram como venda: Coletado, No local, Entregue, Retirado, Completo e Avaliado. Mesa entra quando o fechamento é efetuado. Aberto, Pendente, Aceito e Preparado ainda estão em andamento; Rejeitado e Desistência não contam.</div>
    <div class="gp-mini" style="margin-bottom:4px">Vendas por hora nos últimos 7 dias. Se a casa fecha depois da meia-noite, use "Dia vira às" para que as vendas da madrugada contem no dia anterior.</div>
    <div style="display:flex;gap:3px;align-items:flex-end;height:110px;border-bottom:1px solid var(--line)">${Array.from({length:24},(_,h)=>{const k=String(h).padStart(2,'0');const v=ph[k]||0;return `<div title="${k}h: ${v}" style="flex:1;background:var(--navy);height:${Math.round(v/mx*100)}%;min-height:1px"></div>`;}).join('')}</div>
    <div style="display:flex;gap:3px;font-size:9px;color:var(--soft)">${Array.from({length:24},(_,h)=>`<div style="flex:1;text-align:center">${h%3?'':h}</div>`).join('')}</div>
    <div style="margin-top:10px"><b>Tipos (7 dias):</b> ${Object.entries(d.tipos||{}).map(([k,n])=>esc(DEELIV_TIPO[k]||k)+' '+n).join(' · ')||'nenhum'}</div>
    <div style="margin-top:4px"><b>Formas (7 dias):</b> ${Object.entries(d.formas_7d||{}).map(([k,n])=>esc(k)+' '+n).join(' · ')||'nenhuma'}</div>
  </div><div class="modal-foot"><button class="btn btn-primary" onclick="closeModal()">Fechar</button></div>`);}
async function deelivLigar(on){const r=await chamarFn('deeliv-sync',{acao:on?'ligar':'desligar',orgId:deelivOrg()});toast(r.data&&r.data.ok?(on?'Integração ligada':'Integração desligada'):'Falha');deelivCarregarStatus();}
/* ----- PDV Legal · integração automática (17/12/2026). As credenciais são da filial e só de leitura; o token fica só no servidor ----- */
const pdvlOrg=()=>(typeof ORG!=='undefined'&&ORG&&ORG.id)||'preview';
function pdvlCardHTML(){if(!((typeof sb!=='undefined'&&sb&&CLOUD&&ORG)||window.__pdvlPreview))return '';
  setTimeout(pdvlCarregarStatus,60);
  const formas=(DB.fin&&DB.fin.pdvlegalFormas)||[];const mapa=(DB.fin&&DB.fin.pdvlegalMeios)||{};const meios=meiosRec();
  return `<div class="card card-pad" style="grid-column:1/-1">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">PDV Legal · integração automática</div><div class="desc">Puxa as vendas do PDV Legal a cada 15 minutos. A receita entra nos Lançamentos por forma de pagamento, e os produtos vendidos vão para a Baixa por vendas (com a ficha técnica do Flow) e para o relatório de venda por produto. Item cancelado não conta, e venda estornada depois sai sozinha.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="pdvlSync()">⟳ Sincronizar agora</button><button class="btn btn-ghost btn-sm" onclick="pdvlDiag()" title="Compara o total de cada dia no PDV Legal com o que entrou no Flow e mostra o relógio das vendas">Diagnóstico</button></div></div>
    <div id="pdvl_status" class="gp-mini" style="margin-bottom:10px">Consultando…</div>
    <div class="grid-2">
      <div class="field"><label>Código da filial <span class="hint">o client_id, no PDV Legal: Administrativo › Filiais › aba Acesso API</span></label><input class="input" id="pdvl_filial" inputmode="numeric" placeholder="ex.: 12345" autocomplete="off"></div>
      <div class="field"><label>Token de acesso <span class="hint">o client_secret, na mesma tela</span></label><input class="input" id="pdvl_secret" type="password" placeholder="deixe em branco para manter o atual" autocomplete="new-password"></div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="margin:0"><label>Importar desde</label><input type="date" class="input" id="pdvl_desde" value="${(DB.fin&&DB.fin.pdvlegalDesde)||hojeISO()}"></div>
      <div class="field" style="margin:0"><label>Dia vira às (h) <span class="hint">vendas da madrugada até essa hora contam no dia anterior</span></label><input type="number" class="input" id="pdvl_diavira" min="0" max="12" step="1" value="${(DB.fin&&DB.fin.pdvlegalDiaVira)||0}" style="width:110px"></div>
      <button class="btn btn-primary btn-sm" onclick="pdvlSalvar()">Salvar e testar</button>
      <button class="btn btn-ghost btn-sm" onclick="pdvlLigar(true)">Ligar</button>
      <button class="btn btn-ghost btn-sm" onclick="pdvlLigar(false)" style="color:var(--red)">Desligar</button>
    </div>
    ${formas.length?`<div style="margin-top:14px"><div style="font-size:12.5px;font-weight:600;margin-bottom:4px">Formas de pagamento do PDV Legal → meio de recebimento do Flow</div><div class="gp-mini" style="margin-bottom:8px">Cada forma do PDV entra no meio de mesmo nome. Troque aqui se quiser separar ou juntar. Vale para as próximas sincronizações.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:6px 14px">${formas.map(f=>`<div style="display:flex;gap:8px;align-items:center;font-size:12.5px"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(f.nome||'')}">${esc(f.sub||f.nome)}</span><select class="input" style="flex:1;padding:5px 8px" data-forma="${esc(f.id)}" onchange="pdvlMapear(this)"><option value="" ${mapa[f.id]&&meios.some(m=>m.id===mapa[f.id])?'':'selected'}>automático: ${esc(f.nome)}</option>${meios.map(m=>`<option value="${esc(m.id)}" ${mapa[f.id]===m.id?'selected':''}>${esc(m.nome)}</option>`).join('')}</select></div>`).join('')}</div></div>`:''}
    ${prmOnde(['Lançamentos (Receita por meio, "Vendas PDV Legal")','Estoque › Baixa por vendas','Estoque › Vendas por produto','Dashboard e DRE'])}
  </div>`;}
function pdvlMapear(sel){const id=sel.getAttribute('data-forma');DB.fin=DB.fin||{};DB.fin.pdvlegalMeios=DB.fin.pdvlegalMeios||{};if(sel.value)DB.fin.pdvlegalMeios[id]=sel.value;else delete DB.fin.pdvlegalMeios[id];save();}
async function pdvlCarregarStatus(){const el=$('#pdvl_status');if(!el)return;try{const r=await chamarFn('pdvlegal-sync',{acao:'status',orgId:pdvlOrg()});const c=r.data&&r.data.cfg;
  if(!r.data||!r.data.ok){el.innerHTML='<span style="color:var(--red)">Não foi possível consultar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  if(!c){el.innerHTML=(r.data.outroPdv?'Este restaurante está integrado ao PDV <b>'+esc(r.data.outroPdv)+'</b>. Salvar as credenciais do PDV Legal substitui essa integração. ':'')+'Ainda não configurado. Informe o código da filial e o token e clique em <b>Salvar e testar</b>.';return;}
  if($('#pdvl_desde')&&c.desde)$('#pdvl_desde').value=c.desde;if($('#pdvl_diavira'))$('#pdvl_diavira').value=c.dia_vira||0;if($('#pdvl_filial')&&!$('#pdvl_filial').value)$('#pdvl_filial').value=c.client_id||'';
  const ult=c.log&&c.log[0];
  el.innerHTML=`<span class="tag ${c.ativo?'tag-green':'tag-gray'}">${c.ativo?'ligada':'desligada'}</span> filial <b>${esc(c.loja||c.client_id||'')}</b> · <b>${Number(r.data.pedidos)||0}</b> venda(s) importadas · desde ${fmtDataBR(c.desde)}${c.ultimo_sync?' · última sincronização '+notifQuando(c.ultimo_sync):''}${c.pendentes?' · <span style="color:var(--amber)">ainda há vendas para importar'+(c.cursor_ate?' (lido até '+fmtDataBR(c.cursor_ate)+')':'')+'</span>':''}${c.ultimo_erro?' · <span style="color:var(--red)">'+esc(c.ultimo_erro)+'</span>':''}${ult?'<div>última: '+(Number(ult.novos)||0)+' venda(s) · recebido '+fmtBRL(ult.recebido||0)+(ult.estornos?' · '+Number(ult.estornos)+' estornada(s)':'')+(ult.alterados?' · '+Number(ult.alterados)+' com valor corrigido':'')+((ult.dias||[]).length?' · '+(ult.dias||[]).slice(-4).map(fmtDataBR).join(', '):'')+'</div>':''}`;}catch(e){el.textContent='Falha ao consultar.';}}
async function pdvlSalvar(){const body={acao:'config',orgId:pdvlOrg(),client_id:($('#pdvl_filial').value||'').replace(/\D/g,''),token:($('#pdvl_secret').value||'').trim(),desde:$('#pdvl_desde').value,dia_vira:parseInt($('#pdvl_diavira').value)||0,loja:(DB.conta&&DB.conta.nome)||(ORG&&ORG.nome)||''};
  toast('Testando as credenciais no PDV Legal…');const r=await chamarFn('pdvlegal-sync',body);if(!r.data||!r.data.ok)return toast('PDV Legal: '+((r.data&&r.data.erro)||'falha'),7000);
  DB.fin=DB.fin||{};DB.fin.pdvlegalDesde=body.desde;DB.fin.pdvlegalDiaVira=body.dia_vira;DB.fin.pdvNome='PDV Legal';DB.fin.pdvTipo='pdvlegal';save();$('#pdvl_secret').value='';
  toast('Conectado à filial '+(r.data.loja||r.data.filial||'')+' · a integração está ligada',6000);pdvlCarregarStatus();}
async function pdvlSync(){toast('Sincronizando com o PDV Legal…');const r=await chamarFn('pdvlegal-sync',{acao:'sync',orgId:pdvlOrg()});if(!r.data||!r.data.ok)return toast('PDV Legal: '+((r.data&&r.data.erro)||'falha'),8000);
  if(r.data.pulado)return toast('PDV Legal: '+r.data.pulado,7000);
  toast((r.data.novos||0)+' venda(s) importadas · recebido '+fmtBRL(r.data.recebido||0)+(r.data.estornos?' · '+r.data.estornos+' estornada(s)':'')+(r.data.aviso?' · '+r.data.aviso:''),9000);
  try{const q=await sb.from('organizacoes').select('dados,atualizado_em').eq('id',ORG.id).maybeSingle();if(q.data&&q.data.dados){DB=q.data.dados;CLOUD_TS=q.data.atualizado_em;CLOUD_BASE=_cloneDB(DB);normData();}}catch(e){}
  if(current==='financeiro')viewFinanceiro();else if(current==='estoque')viewEstoque();pdvlCarregarStatus();}
async function pdvlDiag(){toast('Consultando o PDV Legal…');const r=await chamarFn('pdvlegal-sync',{acao:'diagnostico',orgId:pdvlOrg()});if(!r.data||!r.data.ok)return toast('PDV Legal: '+((r.data&&r.data.erro)||'falha'),6000);const d=r.data;const ph=d.por_hora||{};const mx=Math.max(1,...Object.values(ph));
  const dias=Object.entries(d.dias||{});const tp=dias.reduce((s,[,o])=>s+(+o.pdv||0),0),tf=dias.reduce((s,[,o])=>s+(+o.flow||0),0);
  const linha=(k,o)=>{const dif=(+o.flow||0)-(+o.pdv||0);const antes=d.desde&&k<d.desde;const ok=Math.abs(dif)<0.01;return `<tr><td>${fmtDataBR(k)}</td><td style="text-align:right">${fmtBRL(o.pdv||0)}<div class="gp-mini">${Number(o.n)||0} venda(s)</div></td><td style="text-align:right">${antes?'<span class="gp-mini">antes da data inicial</span>':fmtBRL(o.flow||0)+'<div class="gp-mini" style="color:'+(ok?'var(--soft)':'var(--amber)')+'">'+(ok?'confere':dif<0?'faltam '+fmtBRL(-dif):fmtBRL(dif)+' a mais')+'</div>'}</td></tr>`;};
  modal(`<div class="modal-head"><h3>Diagnóstico PDV Legal</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body" style="font-size:13px">
    <div><b>${esc(d.loja||'')}</b> · filial ${esc(String(d.filial||''))} · de ${fmtDataBR(d.de)} a ${fmtDataBR(d.ate)}</div>
    <div style="margin-top:10px"><b>Total do dia no PDV Legal × o que entrou no Flow</b></div>
    <div style="overflow-x:auto"><table class="tbl" style="width:100%;margin-top:4px"><thead><tr><th>Dia</th><th style="text-align:right">PDV Legal</th><th style="text-align:right">No Flow</th></tr></thead><tbody>${dias.map(([k,o])=>linha(k,o)).join('')||'<tr><td colspan="3" class="gp-mini">Nenhuma venda no período.</td></tr>'}<tr><td><b>Total</b></td><td style="text-align:right"><b>${fmtBRL(tp)}</b></td><td style="text-align:right"><b>${fmtBRL(tf)}</b></td></tr></tbody></table></div>
    <div class="gp-mini" style="margin:6px 0 10px">A venda conta quando não foi estornada e tem valor. Diferença no dia de hoje é normal até a próxima sincronização.${d.com_item_cancelado?' Neste período, '+Number(d.com_item_cancelado)+' venda(s) tiveram item cancelado e entraram pelo valor que sobrou.':''}</div>
    <div class="gp-mini" style="margin-bottom:4px">Vendas por hora no período. Se a casa fecha depois da meia-noite, use "Dia vira às" para que as vendas da madrugada contem no dia anterior.</div>
    <div style="display:flex;gap:3px;align-items:flex-end;height:110px;border-bottom:1px solid var(--line)">${Array.from({length:24},(_,h)=>{const k=String(h).padStart(2,'0');const v=ph[k]||0;return `<div title="${k}h: ${v}" style="flex:1;background:var(--navy);height:${Math.round(v/mx*100)}%;min-height:1px"></div>`;}).join('')}</div>
    <div style="display:flex;gap:3px;font-size:9px;color:var(--soft)">${Array.from({length:24},(_,h)=>`<div style="flex:1;text-align:center">${h%3?'':h}</div>`).join('')}</div>
    <div style="margin-top:10px"><b>Formas de pagamento no período:</b> ${(d.formas_7d||[]).map(f=>esc(f.nome)+' '+fmtBRL(f.total||0)+' ('+(Number(f.n)||0)+')').join(' · ')||'nenhuma'}</div>
  </div><div class="modal-foot"><button class="btn btn-primary" onclick="closeModal()">Fechar</button></div>`);}
async function pdvlLigar(on){const r=await chamarFn('pdvlegal-sync',{acao:on?'ligar':'desligar',orgId:pdvlOrg()});toast(r.data&&r.data.ok?(on?'Integração ligada':'Integração desligada'):'Falha');pdvlCarregarStatus();}
/* ----- Relatório de venda por produto (vem do PDV; tabela pdv_vendas_produto) ----- */
let vpState={de:'',ate:'',dados:null,por:'produto',busca:''};
function estVendasProdutoHTML(){const h=hojeISO();if(!vpState.de){vpState.de=h.slice(0,7)+'-01';vpState.ate=h;}
  if(!(typeof sb!=='undefined'&&sb&&CLOUD&&ORG))return `${estTabsHTML()}<div class="card card-pad"><div class="ttl">Vendas por produto</div><div class="desc">Disponível quando o restaurante está logado na nuvem e integrado a um PDV.</div></div>`;
  setTimeout(vpState.dados?vpRender:vpCarregar,30);
  return `${estTabsHTML()}<div class="card card-pad">
    <div class="section-head"><div><div class="ttl">Vendas por produto</div><div class="desc">Quantidade vendida e faturamento de cada produto, como veio do ${esc((DB.fin&&DB.fin.pdvNome)||'PDV')}. Os nomes são os do PDV; a ficha do Flow entra pela Baixa por vendas.</div></div>
      <div class="pill-filter" style="margin:0">${[['produto','Por produto'],['categoria','Por categoria'],['dia','Por dia']].map(([k,l])=>`<button class="${vpState.por===k?'on':''}" onclick="vpState.por='${k}';vpRender()">${l}</button>`).join('')}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px">
      <div class="field" style="margin:0"><label>De</label><input type="date" class="input" value="${vpState.de}" onchange="vpState.de=this.value;vpCarregar()"></div>
      <div class="field" style="margin:0"><label>Até</label><input type="date" class="input" value="${vpState.ate}" onchange="vpState.ate=this.value;vpCarregar()"></div>
      <div class="pill-filter" style="margin:0">${[['Hoje',0,0],['7 dias',-6,0],['Este mês','M','M'],['Mês passado','P','P']].map(([l,a,b])=>`<button onclick="vpAtalho('${a}','${b}')">${l}</button>`).join('')}</div>
      <div class="field" style="margin:0;flex:1;min-width:160px"><label>Buscar</label><input class="input" value="${esc(vpState.busca)}" placeholder="produto ou categoria" oninput="vpState.busca=this.value;vpRender()"></div>
    </div>
    <div id="vp_kpis" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px"></div>
    <div id="vp_lista">${vpState.dados?'':'<div class="gp-mini">Carregando…</div>'}</div>
  </div>`;}
function vpAtalho(a,b){const h=hojeISO();if(a==='M'){vpState.de=h.slice(0,7)+'-01';vpState.ate=h;}else if(a==='P'){const d=new Date(+h.slice(0,4),+h.slice(5,7)-1,0);const ym=d.toISOString().slice(0,7);vpState.de=ym+'-01';vpState.ate=d.toISOString().slice(0,10);}else{vpState.de=diasSoma(h,+a);vpState.ate=diasSoma(h,+b);}viewEstoque();}
async function vpCarregar(){const fn=(DB.fin&&DB.fin.pdvTipo)==='suitable'?'suitable-sync':(DB.fin&&DB.fin.pdvTipo)==='cardapioweb'?'cardapioweb-sync':(DB.fin&&DB.fin.pdvTipo)==='mpi'?'mpi-sync':(DB.fin&&DB.fin.pdvTipo)==='deeliv'?'deeliv-sync':(DB.fin&&DB.fin.pdvTipo)==='pdvlegal'?'pdvlegal-sync':'takeat-sync';const r=await chamarFn(fn,{acao:'relatorio',orgId:ORG.id,de:vpState.de,ate:vpState.ate});const el=$('#vp_lista');if(!r.data||!r.data.ok){if(el)el.innerHTML='<span style="color:var(--red)">'+esc((r.data&&r.data.erro)||('sem relatório para o PDV '+fn))+'</span>';return;}vpState.dados=r.data.linhas||[];vpRender();}
function vpRender(){const el=$('#vp_lista');if(!el||!vpState.dados)return;const q=lmNorm(vpState.busca);const L=vpState.dados.filter(x=>!q||lmNorm(x.nome+' '+x.categoria).includes(q));
  const totQ=L.reduce((s,x)=>s+(+x.qtd||0),0),totV=L.reduce((s,x)=>s+(+x.valor||0),0);const dias=new Set(L.map(x=>x.data)).size;
  $('#vp_kpis').innerHTML=`<div class="dash-pill"><span>Itens vendidos</span><b>${fmtN(totQ)}</b></div><div class="dash-pill"><span>Faturamento</span><b style="color:var(--green)">${fmtBRL(totV)}</b></div><div class="dash-pill"><span>Dias com venda</span><b>${dias}</b></div><div class="dash-pill"><span>Ticket por item</span><b>${fmtBRL(totQ?totV/totQ:0)}</b></div>`;
  if(!L.length){el.innerHTML='<div style="text-align:center;padding:24px 0;color:var(--soft)">Nenhuma venda no período. Sincronize o PDV em Parâmetros › Estoque e PDV.</div>';return;}
  const g=new Map();L.forEach(x=>{const k=vpState.por==='dia'?x.data:vpState.por==='categoria'?(x.categoria||'Sem categoria'):(x.produto_id||x.nome);const c=g.get(k)||{nome:vpState.por==='dia'?fmtDataBR(x.data):vpState.por==='categoria'?(x.categoria||'Sem categoria'):x.nome,cat:x.categoria||'',qtd:0,valor:0,n:new Set()};c.qtd+=+x.qtd||0;c.valor+=+x.valor||0;c.n.add(x.produto_id);g.set(k,c);});
  const rows=[...g.values()].sort((a,b)=>vpState.por==='dia'?a.nome.split('/').reverse().join('').localeCompare(b.nome.split('/').reverse().join('')):b.valor-a.valor);
  const f=DB.fichas||{};const fichaDe=nome=>{const ff=pdvAcharFicha('',nome);return ff?ff.nome:'';};
  el.innerHTML=`<div class="scroll-x"><table><thead><tr><th>${vpState.por==='dia'?'Dia':vpState.por==='categoria'?'Categoria':'Produto'}</th>${vpState.por==='produto'?'<th>Categoria</th><th>Ficha no Flow</th>':'<th class="num">Produtos</th>'}<th class="num">Qtd</th><th class="num">Faturamento</th><th class="num">% do total</th><th class="num">Preço médio</th></tr></thead><tbody>${rows.map(r=>`<tr><td><b>${esc(r.nome)}</b></td>${vpState.por==='produto'?`<td style="color:var(--muted)">${esc(r.cat)}</td><td style="font-size:12px;color:${fichaDe(r.nome)?'var(--green)':'var(--amber)'}">${esc(fichaDe(r.nome)||'sem ficha vinculada')}</td>`:`<td class="num">${r.n.size}</td>`}<td class="num">${fmtN(r.qtd)}</td><td class="num"><b>${fmtBRL(r.valor)}</b></td><td class="num">${totV?fmtPct(r.valor/totV*100):'—'}</td><td class="num">${fmtBRL(r.qtd?r.valor/r.qtd:0)}</td></tr>`).join('')}</tbody><tfoot><tr><td style="font-weight:700;border-top:2px solid var(--navy)">Total</td>${vpState.por==='produto'?'<td style="border-top:2px solid var(--navy)"></td><td style="border-top:2px solid var(--navy)"></td>':'<td style="border-top:2px solid var(--navy)"></td>'}<td class="num" style="font-weight:700;border-top:2px solid var(--navy)">${fmtN(totQ)}</td><td class="num" style="font-weight:700;border-top:2px solid var(--navy)">${fmtBRL(totV)}</td><td style="border-top:2px solid var(--navy)"></td><td style="border-top:2px solid var(--navy)"></td></tr></tfoot></table></div>`;}

