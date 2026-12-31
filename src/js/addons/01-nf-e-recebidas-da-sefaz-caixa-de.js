/* ===== NF-e recebidas da Sefaz (caixa de entrada · nada vira lançamento sem revisão) ===== */
let NFE_CACHE=null;
/* ===== Aviso de vencimento do certificado digital (12/11/2026) =====
   O e-CNPJ A1 vale 1 ano. Sem ele as notas da Sefaz (e o banco, quando usa o mesmo arquivo) param no dia do vencimento.
   Cliente: aviso na região de avisos, com o Financeiro aberto, a partir de 30 dias (crítico a 7 dias ou vencido). Lidera: faixa no painel do
   administrador com todos os clientes a 45 dias ou menos (ação 'certs' da nfe-sync, só para admin). */
let NFE_CERT=null, ADMIN_CERTS=null;
const CERT_AVISO_DIAS=30, CERT_CRITICO_DIAS=7, CERT_ADMIN_DIAS=45;
function certDias(v){return v?Math.round((Date.parse(String(v).slice(0,10)+'T12:00:00')-Date.parse(hojeISO()+'T12:00:00'))/86400000):null;}
function certQuando(d,dt){return d<0?'venceu em '+dt:d===0?'vence hoje ('+dt+')':d===1?'vence amanhã ('+dt+')':'vence em '+d+' dias ('+dt+')';}
function certAvisoDados(){if(!NFE_CERT||!nfeAtivo()||NFE_CERT.org!==nfeOrg())return null;const d=certDias(NFE_CERT.validade);if(d===null||d>CERT_AVISO_DIAS)return null;
  return {d,dt:fmtDataBR(String(NFE_CERT.validade).slice(0,10)),crit:d<=CERT_CRITICO_DIAS};}
/* o aviso vai para a região de avisos (antes era uma faixa acima das abas, que chegava depois e empurrava o Financeiro inteiro).
   Ignorar lembra neste aparelho; a 7 dias ou menos (e vencido) volta a avisar uma vez por dia. */
function certAviso(){const c=certAvisoDados();if(!c){avisoFechar('avCert');return '';}
  return avisoDaTela({id:'avCert',tipo:c.crit?'erro':'atencao',fixo:true,
    titulo:'O certificado digital'+(NFE_CERT.rotulo?' do '+NFE_CERT.rotulo:'')+' '+certQuando(c.d,c.dt)+'.',
    texto:(c.d<0?'As notas da Sefaz pararam de chegar no Flow.':'Depois dessa data as notas da Sefaz param de chegar no Flow.')+' Renove o e-CNPJ com a certificadora e envie o arquivo novo para a Lidera.',
    ignorar:'aparelho',chave:'cert:'+NFE_CERT.org+':'+NFE_CERT.validade+':'+(c.crit?hojeISO():'aviso'),
    vale:()=>current==='financeiro'&&!!certAvisoDados()});}
async function certChecar(){const org=nfeOrg();if(!nfeAtivo()||window._certBusca===org||(NFE_CERT&&NFE_CERT.org===org))return;window._certBusca=org;
  try{const r=await nfeFn({acao:'status',orgId:org});if(nfeOrg()!==org)return;nfeGuardarCfgs(r.data);
    // com mais de um CNPJ (#320) vale o certificado ligado que vence primeiro, e o aviso diz de qual CNPJ é
    const lig=(NFE_CFGS||[]).filter(c=>c.ativo!==false&&c.cert_validade).sort((a,b)=>String(a.cert_validade).localeCompare(String(b.cert_validade)));const c0=lig[0];
    NFE_CERT={org,validade:c0?String(c0.cert_validade).slice(0,10):'',rotulo:c0&&NFE_CFGS.length>1?nfeRotulo(c0.cnpj):''};
    if(typeof current!=='undefined'&&current==='financeiro')certAviso();}   // sem redesenhar a tela: o aviso aparece por cima
  catch(e){window._certBusca=null;}}
async function adminCertsCarregar(){if(ADMIN_CERTS||window._adminCertBusca||typeof sb==='undefined'||!sb)return;window._adminCertBusca=1;
  try{const r=await nfeFn({acao:'certs'});ADMIN_CERTS=(r.data&&r.data.ok)?(r.data.certs||[]):[];if(ADMIN_CERTS.some(c=>c.dias<=CERT_ADMIN_DIAS)&&typeof renderAdmin==='function'&&document.getElementById('admin_modo'))renderAdmin();}catch(e){ADMIN_CERTS=[];}window._adminCertBusca=0;}
function adminCertsHTML(){if(!ADMIN_CERTS){setTimeout(adminCertsCarregar,300);return '';}
  const vis=new Set(),it=[];ADMIN_CERTS.filter(c=>c.dias<=CERT_ADMIN_DIAS).forEach(c=>{const k=c.org_id+'|'+c.validade;if(vis.has(k)){const j=it.find(x=>x.k===k);if(j&&!j.usos.includes(c.uso))j.usos.push(c.uso);return;}vis.add(k);it.push({k,org:c.org,dias:c.dias,validade:c.validade,usos:[c.uso]});});
  if(!it.length)return '';const crit=it.some(c=>c.dias<=CERT_CRITICO_DIAS);
  return `<div class="alert ${crit?'alert-red':'alert-amber'}" style="flex:1 1 100%;margin:0">${icoWarn}<div><b>Certificado digital perto de vencer.</b> ${it.map(c=>`${esc(c.org)}: ${certQuando(c.dias,fmtDataBR(c.validade))} · ${esc(c.usos.join(' e '))}`).join('; ')}. Peça o e-CNPJ novo ao cliente antes da data: sem ele a integração para. <a class="gp-link" href="#" data-cert-ver onclick="adminCertsModal();return false">Ver todos e avisar o cliente</a></div></div>`;}
/* Lista de certificados de todos os clientes (#420): Painel › Configurações › Certificados digitais (e o link da faixa).
   Uma linha por cliente e validade (Sefaz e banco com o mesmo arquivo viram uma linha só), do que vence primeiro ao último.
   "Avisar no WhatsApp" abre o wa.me com a mensagem pronta para o WhatsApp do cadastro do cliente; sem número no cadastro,
   abre o WhatsApp para escolher o contato. Nada é enviado sozinho: quem clica revisa e manda. */
function certsAgrupar(lista){const vis=new Map(),it=[];(lista||[]).forEach(c=>{const k=c.org_id+'|'+c.validade;const j=vis.get(k);
    if(j){if(!j.usos.includes(c.uso))j.usos.push(c.uso);j.ativo=j.ativo||c.ativo;return;}
    const x={k,org_id:c.org_id,org:c.org,dias:c.dias,validade:c.validade,ativo:!!c.ativo,usos:[c.uso]};vis.set(k,x);it.push(x);});
  return it.sort((a,b)=>a.dias-b.dias||String(a.org).localeCompare(String(b.org),'pt',{sensitivity:'base'}));}
function certZapTexto(c){const dt=fmtDataBR(c.validade);const usos=c.usos.map(u=>u.replace(/^Notas da Sefaz/,'as notas da Sefaz').replace(/^Banco /,'o extrato do banco ')).join(' e ');
  return `Olá! Aqui é da Lidera. O certificado digital (e-CNPJ A1)${c.org?' do '+c.org:''} ${c.dias<0?'venceu em '+dt:c.dias===0?'vence hoje ('+dt+')':'vence em '+dt}. ${c.dias<0?'Sem ele, '+usos+' pararam de chegar no Flow.':'Depois dessa data, '+usos+' param de chegar no Flow.'} Pode renovar com a certificadora e nos enviar o arquivo novo (.pfx) e a senha? Obrigado!`;}
function certZapLink(c){const o=(typeof ADMIN_ORGS!=='undefined'&&ADMIN_ORGS||[]).find(x=>x.id===c.org_id);const w=o&&typeof cadDe==='function'?String(cadDe(o).whatsapp||''):'';
  const base=(w.replace(/\D/g,'')&&typeof cadLink==='function')?cadLink('whatsapp',w):'https://wa.me/';return {url:base+'?text='+encodeURIComponent(certZapTexto(c)),temNumero:base!=='https://wa.me/'};}
function certSituacao(d){return d<0?{cls:'tag-red',t:'vencido'}:d<=CERT_CRITICO_DIAS?{cls:'tag-red',t:d===0?'vence hoje':d+(d===1?' dia':' dias')}:d<=CERT_ADMIN_DIAS?{cls:'tag-amber',t:d+' dias'}:{cls:'tag-gray',t:d+' dias'};}
function adminCertsModal(){
  if(!ADMIN_CERTS){modal(`<div class="modal-head"><h3>Certificados digitais</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">Carregando…</div>`,true);
    adminCertsCarregar().then(()=>{if(ADMIN_CERTS&&document.querySelector('#modalRoot .modal-overlay'))adminCertsModal();});return;}
  const it=certsAgrupar(ADMIN_CERTS);const perto=it.filter(c=>c.dias<=CERT_ADMIN_DIAS).length;
  modal(`<div class="modal-head"><h3>Certificados digitais · todos os clientes</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body" data-certs>
    <p style="font-size:13px;color:var(--muted);margin:0 0 10px">E-CNPJ A1 cadastrado nas notas da Sefaz e nos bancos. Sem ele, a integração para no dia do vencimento. ${perto?'<b>'+perto+'</b> vence'+(perto>1?'m':'')+' em '+CERT_ADMIN_DIAS+' dias ou menos.':'Nenhum vence nos próximos '+CERT_ADMIN_DIAS+' dias.'} O botão abre o WhatsApp com a mensagem pronta; você revisa e envia.</p>
    ${it.length?it.map(c=>{const s=certSituacao(c.dias),z=certZapLink(c);return `<div class="cert-lin" data-cert-org="${esc(c.org_id)}" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 0;border-top:1px solid var(--line)">
      <div style="flex:1 1 220px;min-width:0"><div style="font-weight:600;overflow-wrap:anywhere">${esc(c.org||'Cliente sem nome')}${c.ativo?'':' <span class="tag tag-gray" title="A integração deste certificado está desligada">desligada</span>'}</div><div class="gp-mini">${esc(c.usos.join(' · '))}</div></div>
      <div style="flex:0 0 auto;text-align:right"><div style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-weight:600">${fmtDataBR(c.validade)}</div><span class="tag ${s.cls}">${s.t}</span></div>
      <a class="btn btn-ghost btn-sm" style="flex:0 0 auto;text-decoration:none" data-cert-zap href="${esc(z.url)}" target="_blank" rel="noopener" title="${z.temNumero?'Abrir a conversa com o WhatsApp do cadastro do cliente':'Sem WhatsApp no cadastro do cliente: escolha o contato no WhatsApp'}">💬 Avisar no WhatsApp${z.temNumero?'':' *'}</a></div>`;}).join('')
      +(it.some(c=>!certZapLink(c).temNumero)?`<div class="gp-mini" style="margin-top:8px">* Sem WhatsApp no cadastro do cliente (Clientes › Cadastro): o WhatsApp abre para você escolher o contato.</div>`:'')
    :'<div class="gp-mini">Nenhum certificado digital cadastrado nos clientes.</div>'}
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button></div>`,true);}
/* Saúde da NF-e (#435): Painel › Configurações › Saúde da NF-e. Uma linha por CNPJ integrado (inclusive o 2º CNPJ do mesmo restaurante),
   com o sinal (bolinha colorida + nome do estado) calculado no servidor (ação 'saude' da nfe-sync, só admin; a régua mora em supabase/functions/nfe-sync/saude.mjs e não é repetida aqui).
   O aviso no WhatsApp quando um CNPJ vira vermelho sai do servidor (job a cada 15 min), não desta tela: aqui só se lê. */
let ADMIN_NFE_SAUDE=null;
/* Sem emoji na interface (regra do dono): o estado é uma bolinha em CSS com a cor do tema E o nome por extenso ao lado (e no aria-label). */
const NFE_SAUDE_NOME={verde:'Consultando',amarelo:'Atenção',vermelho:'Parou ou com erro',desligado:'Desligado'},NFE_SAUDE_COR={verde:'var(--green)',amarelo:'var(--amber)',vermelho:'var(--red)',desligado:'var(--muted)'},NFE_SAUDE_TAG={verde:'tag-green',amarelo:'tag-amber',vermelho:'tag-red',desligado:'tag-gray'},NFE_SAUDE_VAZIO={linhas:[],resumo:{verde:0,amarelo:0,vermelho:0,desligado:0}};
function nfeSaudeSinal(sn){const n=NFE_SAUDE_NOME[sn]||sn;return `<span class="tag ${NFE_SAUDE_TAG[sn]||'tag-gray'}" data-nfe-estado role="img" aria-label="Estado: ${esc(n)}" style="display:inline-flex;align-items:center;gap:6px"><span aria-hidden="true" style="width:9px;height:9px;border-radius:50%;background:${NFE_SAUDE_COR[sn]||'var(--muted)'};flex:0 0 auto"></span>${esc(n)}</span>`;}
async function nfeSaudeCarregar(forcar){if(window._nfeSaudeBusca||(ADMIN_NFE_SAUDE&&!forcar)||typeof sb==='undefined'||!sb&&!window.__MOCK_NFE)return;window._nfeSaudeBusca=1;
  try{const r=await nfeFn({acao:'saude'});ADMIN_NFE_SAUDE=(r.data&&r.data.ok)?r.data:Object.assign({erro:true},NFE_SAUDE_VAZIO);}catch(e){ADMIN_NFE_SAUDE=Object.assign({erro:true},NFE_SAUDE_VAZIO);}
  window._nfeSaudeBusca=0;if(typeof adminModo!=='undefined'&&adminModo==='config'&&typeof renderAdmin==='function'&&document.getElementById('admin_modo'))renderAdmin();}
function nfeSaudeResumoTxt(){const d=ADMIN_NFE_SAUDE;if(!d){setTimeout(nfeSaudeCarregar,300);return 'Uma linha por CNPJ: consultando, atenção ou parou com erro';}
  if(d.erro)return 'Não consegui ler a saúde da NF-e agora (a nfe-sync nova ainda não foi publicada?)';const r=d.resumo||{},n=(d.linhas||[]).length;
  return n?n+' CNPJ'+(n>1?'s':'')+': '+r.vermelho+' com erro, '+r.amarelo+' em atenção, '+r.verde+' consultando'+(r.desligado?', '+r.desligado+' desligado'+(r.desligado>1?'s':''):''):'Nenhum CNPJ integrado à Sefaz';}
function nfeSaudeQuando(l){if(!l.ultimo_sync)return 'nunca';const m=l.minutos==null?null:l.minutos;const rel=m==null?'':m<60?'há '+m+' min':m<2880?'há '+Math.floor(m/60)+' h':'há '+Math.floor(m/1440)+' dias';
  return new Date(l.ultimo_sync).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+(rel?' ('+rel+')':'');}
function nfeSaudeLinha(l){const q=(t,v)=>`<span style="white-space:nowrap"><span class="gp-mini">${t}</span> <b>${v}</b></span>`;
  return `<div class="nfe-saude-lin" data-nfe-cnpj="${esc(l.cnpj)}" data-nfe-sinal="${esc(l.sinal)}" style="display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px 12px;padding:10px 0;border-top:1px solid var(--line)">
    <div style="flex:0 0 auto;min-width:132px">${nfeSaudeSinal(l.sinal)}</div>
    <div style="flex:1 1 240px;min-width:0"><div style="font-weight:600;overflow-wrap:anywhere">${esc(l.org||'Cliente sem nome')}${l.rotulo?' <span class="tag tag-gray">'+esc(l.rotulo)+'</span>':''}${l.principal?'':' <span class="tag tag-navy">2º CNPJ</span>'}</div>
      <div class="gp-mini">${esc(fmtCnpj(l.cnpj))}</div><div style="margin-top:4px;overflow-wrap:anywhere" data-nfe-motivo>${esc(l.motivo)}</div>
      ${(l.motivos||[]).length>1?'<div class="gp-mini" style="margin-top:2px">'+l.motivos.slice(1).map(m=>esc(m.texto)).join(' · ')+'</div>':''}</div>
    <div style="flex:1 1 220px;display:flex;flex-wrap:wrap;gap:2px 14px;font-size:12.5px">${q('Última consulta',esc(nfeSaudeQuando(l)))}${q('Último cStat',esc(l.cstat||'—'))}${q('Aguardando XML',l.aguardando_xml||0)}${q('Última ciência',esc(l.ciencia_cstat||'—'))}${q('Certificado',l.cert_validade?fmtDataBR(l.cert_validade):'—')}</div></div>`;}
function nfeSaudeModal(){
  if(!ADMIN_NFE_SAUDE){modal(`<div class="modal-head"><h3>Saúde da NF-e</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">Carregando…</div>`,true);
    nfeSaudeCarregar().then(()=>{if(ADMIN_NFE_SAUDE&&document.querySelector('#modalRoot .modal-overlay'))nfeSaudeModal();});return;}
  const d=ADMIN_NFE_SAUDE,ls=d.linhas||[],r=d.resumo||{};
  modal(`<div class="modal-head"><h3>Saúde da NF-e · um CNPJ por linha</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body" data-nfe-saude>
    <p style="font-size:13px;color:var(--muted);margin:0 0 10px"><b>Consultando:</b> consultou a Sefaz nas últimas 2 h, sem erro. <b>Atenção:</b> a Sefaz pediu espera (656), há nota esperando o XML por mais de 24 h ou a consulta atrasou. <b>Parou ou com erro:</b> erro de certificado ou SSL, resposta inesperada, certificado vencido ou nenhuma consulta há 3 h. <b>Desligado:</b> integração desligada de propósito, fora do aviso. Quando um CNPJ para ou volta ao normal, o grupo interno recebe um aviso no WhatsApp (uma vez por mudança).</p>
    ${d.erro?'<div class="alert alert-amber" style="margin:0 0 10px">Não consegui ler a saúde da NF-e agora. A nfe-sync publicada ainda não tem esta consulta, ou o servidor não respondeu.</div>':`<div style="margin:0 0 6px;font-weight:600" data-nfe-resumo>${r.vermelho} com erro · ${r.amarelo} em atenção · ${r.verde} consultando${r.desligado?' · '+r.desligado+' desligado'+(r.desligado>1?'s':''):''}</div>`}
    ${ls.length?ls.map(nfeSaudeLinha).join(''):(d.erro?'':'<div class="gp-mini">Nenhum CNPJ integrado à Sefaz nos clientes.</div>')}
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="ADMIN_NFE_SAUDE=null;nfeSaudeModal()">Atualizar</button><button class="btn btn-ghost" onclick="closeModal()">Fechar</button></div>`,true);}
function nfeAtivo(){return !!(DB.fin&&DB.fin.nfeSefaz&&nfeNuvem()&&podeFinNota());}
/* #444: a integração pode ter sido criada fora da tela (linha em nfe_integracoes), e aí DB.fin.nfeSefaz nunca foi ligada: a caixa e o aviso do
   certificado sumiam com notas chegando. Ao abrir o Financeiro, se a chave está vazia, pergunta ao servidor UMA vez por sessão (e por restaurante):
   com algum CNPJ ativo, liga a chave, salva e redesenha. Servidor sem CNPJ ativo (ou fora do ar) não muda nada. */
async function nfeReconciliar(){const org=nfeOrg();if(!DB.fin||DB.fin.nfeSefaz||!nfeNuvem()||!podeFinNota()||window._nfeRecon===org)return;window._nfeRecon=org;
  try{const r=await nfeFn({acao:'status',orgId:org});if(nfeOrg()!==org||!r.data||!r.data.ok)return;nfeGuardarCfgs(r.data);
    if(DB.fin.nfeSefaz||!(NFE_CFGS||[]).some(c=>c.ativo===true))return;
    DB.fin.nfeSefaz=true;save();NFE_CACHE=null;try{navSubAtualiza();}catch(e){}
    if(current==='financeiro')viewFinanceiro();}catch(e){}}
/* Mais de um CNPJ por restaurante (#320): cada CNPJ tem a sua integração e cada nota diz de qual CNPJ é (cnpjDest).
   No preview não há banco: tools/preview_mock.js põe em window.__MOCK_NFE uma nfe-sync de mentira (?nfe=1 ou ?nfe=2). */
function nfeNuvem(){return !!((typeof sb!=='undefined'&&sb&&CLOUD&&ORG)||window.__MOCK_NFE);}
function nfeOrg(){return ORG?ORG.id:'preview';}
function nfeFn(body){return window.__MOCK_NFE?Promise.resolve(window.__MOCK_NFE(body)):chamarFn('nfe-sync',body);}
let NFE_CFGS=null,NFE_CFGS_ORG=null,NFE_FILTRO='',NFE_SEL=null,NFE_MULTI=false;   // CNPJs da NF-e do restaurante aberto · filtro da caixa por CNPJ · CNPJ no formulário ('' = novo)
function nfeGuardarCfgs(d){if(!d||!d.ok)return;NFE_MULTI=Array.isArray(d.cfgs);   // só a nfe-sync nova (#320) devolve cfgs: com a antiga, "adicionar outro CNPJ" trocaria o CNPJ existente
  NFE_CFGS=Array.isArray(d.cfgs)?d.cfgs:(d.cfg?[Object.assign({principal:true,contagem:d.contagem||{}},d.cfg)]:[]);NFE_CFGS_ORG=nfeOrg();}   // função antiga devolve só cfg
function fmtCnpj(c){c=String(c||'').replace(/\D/g,'');return c.length===14?c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):c;}
function nfeRotulo(cnpj){const c=(NFE_CFGS||[]).find(x=>x.cnpj===cnpj);return c&&c.apelido?c.apelido:'CNPJ '+fmtCnpj(cnpj);}
function nfeChaveLancada(chave){return !!chave&&(DB.lancamentos||[]).some(l=>l.nfeChave===chave);}
function normUniNfe(u){const s=(u||'').toString().trim().toLowerCase().replace(/[^a-z]/g,'');const m={un:'un',und:'un',unid:'un',unidade:'un',pc:'un',pç:'un',pca:'un',pec:'un',peca:'un',kg:'kg',kilo:'kg',quilo:'kg',g:'g',gr:'g',l:'L',lt:'L',litro:'L',ml:'ml'};return m[s]||'';}   // '' = embalagem (cx, fd, dz, pct, sc, bd…)
function embDaUnidade(u,desc){const s=(u||'').toString().trim();let m=s.match(/(\d+)/);if(m&&+m[1]>1)return +m[1];if(/^dz/i.test(s))return 12;const d=(desc||'');m=d.match(/\b(?:c\/|com|cx|caixa|fd|fardo|pct|pacote)\s*(\d{1,3})\b/i)||d.match(/\b(\d{1,3})\s*(?:un|unid|und|pcs?)\b/i);return m&&+m[1]>1?+m[1]:0;}
function nfeInboxHTML(){if(!nfeAtivo())return '';setTimeout(nfeInboxCarregar,30);
  return `<div id="nfeInbox" class="card card-pad" style="margin-bottom:14px;border-color:var(--gold)"><div class="gp-mini">Consultando as notas recebidas da Sefaz…</div></div>`;}
async function nfeInboxCarregar(){const el=$('#nfeInbox');if(!el)return;
  try{const org=nfeOrg();if(NFE_CFGS_ORG!==org){const st=await nfeFn({acao:'status',orgId:org});nfeGuardarCfgs(st.data);}
    const r=await nfeFn({acao:'lista',orgId:org,limite:120});if(!r.data||!r.data.ok)throw new Error((r.data&&r.data.erro)||r.status);NFE_CACHE=r.data.notas||[];}
  catch(e){el.innerHTML='<div class="gp-mini" style="color:var(--red)">Não foi possível consultar as notas da Sefaz: '+esc((e&&e.message)||e)+'</div>';return;}
  nfeInboxRender();nfeNavBadge();}
function nfeCnpjsDaCaixa(){const s=new Set((NFE_CFGS||[]).map(c=>c.cnpj));(NFE_CACHE||[]).forEach(n=>{if(n.cnpjDest)s.add(n.cnpjDest);});return [...s];}
function nfeFiltrar(c){NFE_FILTRO=c||'';nfeInboxRender();}
function nfeInboxRender(){const el=$('#nfeInbox');if(!el||!NFE_CACHE)return;const h=hojeISO();
  const cnpjs=nfeCnpjsDaCaixa(),multi=cnpjs.length>1;if(!multi||!cnpjs.includes(NFE_FILTRO))NFE_FILTRO='';
  const daVez=n=>!NFE_FILTRO||(n.cnpjDest||(NFE_CFGS&&NFE_CFGS[0]&&NFE_CFGS[0].cnpj))===NFE_FILTRO;   // nota sem cnpjDest é do principal
  const abTodas=NFE_CACHE.filter(n=>['nova','resumo','cancelada'].includes(n.status));
  const filtroHTML=multi?`<div class="pill-filter" id="nfeFiltroCnpj" style="margin:6px 0" role="group" aria-label="CNPJ que recebeu a nota">${[''].concat(cnpjs).map(c=>{const q=abTodas.filter(n=>!c||(n.cnpjDest||NFE_CFGS&&NFE_CFGS[0]&&NFE_CFGS[0].cnpj)===c).length;return `<button class="${NFE_FILTRO===c?'on':''}" aria-pressed="${NFE_FILTRO===c}" onclick="nfeFiltrar('${c}')">${c?esc(nfeRotulo(c)):'Todos os CNPJs'} <b>${q}</b></button>`;}).join('')}</div>`:'';
  const ab=abTodas.filter(daVez);
  const novas=ab.filter(n=>n.status==='nova'),resumos=ab.filter(n=>n.status==='resumo'),canc=ab.filter(n=>n.status==='cancelada');
  const feitas=NFE_CACHE.filter(n=>(n.status==='lancada'||n.status==='ignorada')&&daVez(n)).slice(0,8);
  if(!ab.length&&!feitas.length){el.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><div style="font-weight:700">📨 Notas recebidas da Sefaz</div><div class="gp-mini">Nenhuma nota nova${NFE_FILTRO?' neste CNPJ':''}. A Sefaz é consultada de hora em hora.</div></div><button class="btn btn-ghost btn-sm" onclick="nfeSync()" title="A Sefaz é consultada sozinha a cada 15 min. Aqui você vê a última consulta e recarrega a lista.">⟳ Atualizar</button></div>${filtroHTML}`;return;}
  const linha=n=>{const dup=n.status==='nova'&&(nfeChaveLancada(n.chave)||nfJaLancada(n.nnf,n.fornecedor));const dias=n.dhEmi?Math.max(0,Math.round((new Date(h+'T12:00:00')-new Date(String(n.dhEmi).slice(0,10)+'T12:00:00'))/86400000)):0;
    const st=n.status==='resumo'?'<span class="tag tag-gray" title="A Sefaz ainda não liberou o XML completo. A ciência da operação é registrada automaticamente e o XML chega na próxima hora.">aguardando XML</span>':n.status==='cancelada'?'<span class="tag tag-red">cancelada pelo fornecedor</span>':dup?'<span class="tag tag-amber" title="Já existe lançamento com este número de NF e fornecedor">já lançada?</span>':(dias>3?'<span class="tag tag-amber">há '+dias+' dias</span>':'');
    const tpTag=n.tipoNota==='bonif'?' <span class="tag tag-green" title="Natureza da operação: '+esc(n.natOp||'')+'. Entra no estoque sem custo, fora do DRE e do caixa">bonificação</span>':n.tipoNota==='troca'?' <span class="tag tag-gray" title="Natureza da operação: '+esc(n.natOp||'')+'">troca</span>':(n.semPagto&&n.status==='nova'?' <span class="tag tag-gray" title="Nota sem pagamento e sem boleto. Pode ser bonificação, troca ou remessa">sem pagamento</span>':'');
    const acts=n.status==='nova'?`<button class="btn btn-primary btn-sm" onclick="nfeRevisar('${n.chave}')">Revisar e lançar</button>${dup?`<button class="btn btn-ghost btn-sm" title="Marca como lançada sem criar lançamento (a nota já está no Flow)" onclick="nfeMarcarLancada('${n.chave}')">Já está lançada</button>`:''}<button class="btn btn-ghost btn-sm" style="color:var(--muted)" onclick="nfeIgnorar('${n.chave}')">Ignorar</button>`
      :n.status==='cancelada'?`<button class="btn btn-ghost btn-sm" style="color:var(--muted)" onclick="nfeIgnorar('${n.chave}','cancelada pelo fornecedor')">Dispensar</button>`:'';
    const mob=ehMobile();const cTag=multi?' <span class="tag tag-gray" title="CNPJ do restaurante que recebeu a nota">'+esc(nfeRotulo(n.cnpjDest||(NFE_CFGS&&NFE_CFGS[0]&&NFE_CFGS[0].cnpj)||''))+'</span>':'';
    return `<div style="display:grid;grid-template-columns:${mob?'1fr':'minmax(220px,1.6fr) 150px auto'};gap:6px 14px;align-items:center;padding:9px 0;border-top:1px solid var(--line)">
      <div style="min-width:0"><div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(n.fornecedor||'')}">${esc(n.fornecedor||'(sem XML)')}</div><div class="gp-mini">${n.dhEmi?fmtDataBR(String(n.dhEmi).slice(0,10)):'—'} · ${n.nnf?'NF '+esc(n.nnf)+(n.serie?'/'+esc(n.serie):''):'chave …'+n.chave.slice(-8)}${n.nItens?' · '+n.nItens+' item(ns)':''}${n.eventos&&n.eventos.length?' · '+n.eventos.length+' evento(s)':''} ${st}${tpTag}${cTag}</div></div>
      <div style="font-size:14px;font-weight:700;${mob?'':'text-align:right'}">${fmtBRL(n.valor||0)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;${mob?'':'justify-content:flex-end'}">${acts}</div></div>`;};
  const tot=novas.filter(n=>!n.tipoNota).reduce((s,n)=>s+(+n.valor||0),0);
  el.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px">
      <div><div style="font-weight:700">📨 Notas recebidas da Sefaz <span class="tag tag-gold" style="font-size:9px;letter-spacing:.3px">${novas.length} para revisar · ${fmtBRL(tot)}</span></div><div class="gp-mini">Chegam sozinhas de hora em hora. Nada entra nos lançamentos sem alguém revisar itens, quantidades e o vínculo com o cadastro.${resumos.length?' <b>'+resumos.length+'</b> aguardando o XML completo.':''}</div></div>
      <div style="display:flex;gap:6px"><button class="btn btn-ghost btn-sm" onclick="nfeSync()" title="A Sefaz é consultada sozinha a cada 15 min. Aqui você vê a última consulta e recarrega a lista.">⟳ Atualizar</button>${feitas.length?`<button class="btn btn-ghost btn-sm" onclick="nfeHistoricoModal()">Histórico</button>`:''}</div></div>
    ${filtroHTML}${ab.length?ab.sort((a,b)=>String(b.dhEmi||'').localeCompare(String(a.dhEmi||''))).map(linha).join(''):'<div class="gp-mini" style="padding:6px 0">Nenhuma nota nova para revisar.</div>'}`;}
function nfeNavBadge(){lancAbaBadge();navSubAtualiza();}   // o número fica no subitem Lançamentos do menu (navContadores, #135)
async function nfeSync(){   // a Edge Function não fecha TLS com a Sefaz nacional (renegociação, rustls): quem consulta é a automação, a cada 15 min. O botão só mostra a última consulta e recarrega a caixa.
  toast('Atualizando…');const r=await nfeFn({acao:'status',orgId:nfeOrg()});const d=r.data||{};
  if(!d.ok)return toast('Não foi possível ler a consulta à Sefaz: '+(d.erro||r.status||'falha'),8000);
  nfeGuardarCfgs(d);const L=NFE_CFGS||[];
  if(!L.length)return toast('A consulta à Sefaz ainda não está configurada para esta empresa.',8000);
  const um=c=>{if(!c.ativo)return 'desligada';const ult=c.log&&c.log[0];return (c.ultimo_sync?'última consulta há '+notifQuando(c.ultimo_sync):'ainda sem consulta registrada')+(ult?' · Sefaz '+ult.cStat+' '+(ult.xMotivo||'')+(ult.novas?' · '+ult.novas+' nota(s) nova(s)':''):'')+(c.ultimo_erro?' · erro: '+c.ultimo_erro:'');};
  if(L.length===1&&!L[0].ativo)return toast('A consulta à Sefaz está desligada para esta empresa.',8000);
  toast((L.length===1?um(L[0]).replace(/^./,x=>x.toUpperCase()):L.map(c=>nfeRotulo(c.cnpj)+': '+um(c)).join(' | '))+'. A Sefaz é consultada sozinha a cada 15 min.',9000);   // um CNPJ: igual a antes (#320)
  NFE_CFGS_ORG=null;nfeInboxCarregar();const st=$('#nfe_status');if(st)nfeCarregarStatus();}
async function nfeIgnorar(chave,motivoFixo){const motivo=motivoFixo||prompt('Motivo para ignorar esta nota (ex.: equipamento, nota de terceiro, devolução):');if(motivo==null)return;
  const r=await nfeFn({acao:'ignorar',orgId:nfeOrg(),chave,motivo});if(!r.data||!r.data.ok)return toast('Não foi possível: '+((r.data&&r.data.erro)||'falha'));toast('Nota ignorada');nfeInboxCarregar();}
async function nfeMarcarLancada(chave){if(!confirm('Marcar esta nota como já lançada, sem criar lançamento?'))return;const r=await nfeFn({acao:'lancada',orgId:nfeOrg(),chave,ids:[]});if(!r.data||!r.data.ok)return toast('Não foi possível: '+((r.data&&r.data.erro)||'falha'));toast('Nota marcada como lançada');nfeInboxCarregar();}
async function nfeReabrir(chave){const r=await nfeFn({acao:'reabrir',orgId:nfeOrg(),chave});if(!r.data||!r.data.ok)return toast('Não foi possível: '+((r.data&&r.data.erro)||'falha'));toast('Nota de volta à caixa de entrada');closeModal();nfeInboxCarregar();}
function nfeHistoricoModal(){const L=(NFE_CACHE||[]).filter(n=>n.status==='lancada'||n.status==='ignorada').slice(0,60);
  modal(`<div class="modal-head"><h3>Notas da Sefaz · histórico</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    ${L.length?L.map(n=>`<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line);font-size:12.5px"><div style="min-width:0"><b>${esc(n.fornecedor||'')}</b> · NF ${esc(n.nnf||'')} · ${fmtBRL(n.valor||0)}<div class="gp-mini">${n.status==='lancada'?'lançada':'ignorada'}${n.lancadoPor?' por '+esc(n.lancadoPor):''}${n.lancadoEm?' em '+fmtDataBR(String(n.lancadoEm).slice(0,10)):''}${n.motivo?' · '+esc(n.motivo):''}</div></div><button class="btn btn-ghost btn-sm" onclick="nfeReabrir('${n.chave}')">Reabrir</button></div>`).join(''):'<div class="gp-mini">Nada ainda.</div>'}
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button></div>`);}
/* abre a tela de lançamento preenchida pelo XML (mesma tela da foto, sem erro de leitura) */
async function nfeRevisar(chave){lancarModal();lmLoading(true,'Abrindo a nota da Sefaz…');
  try{const r=await nfeFn({acao:'nota',orgId:nfeOrg(),chave});const n=r.data&&r.data.nota;if(!n)throw new Error((r.data&&r.data.erro)||'a nota ainda não tem o XML completo');
    if(typeof normData==='function')normData();
    const forn=(n.emit&&n.emit.nome||'').trim(),cnpj=(n.emit&&n.emit.cnpj)||'',dataNota=(n.dhEmi||'').slice(0,10)||hojeISO();
    const hist=(DB.lancamentos||[]).filter(l=>l.grupo&&l.fornecedor&&lmNorm(l.fornecedor)===lmNorm(forn)).sort((a,b)=>(b.data||'').localeCompare(a.data||''));
    const gDef=hist.length?hist[0].grupo:'CMV',sDef=hist.length?(hist[0].sub||''):'';const cods=(DB.fin&&DB.fin.nfeCodigos)||{};
    let nEmb=0,nCod=0,nExtra=0;
    const lidas=(n.itens||[]).map(it=>{const raw=(it.xProd||'').trim();let insId=cods[cnpj+'|'+it.cProd]||'';if(insId&&!DB.insumos[insId])insId='';if(insId)nCod++;
      const m=insId?null:lmAcharInsumo(raw,forn);const ins=insId?DB.insumos[insId]:((m&&m.mesmoForn)?DB.insumos[m.id]:null);
      const extras=+((it.vFrete||0)+(it.vSeg||0)+(it.vOutro||0)+(it.ipi||0)+(it.icmsST||0)-(it.vDesc||0)).toFixed(2);if(Math.abs(extras)>0.004)nExtra++;
      const tot=+((it.vProd||0)+extras).toFixed(2);const qtd=+it.qCom||1;const u=(it.uCom||'').trim();const uBase=normUniNfe(u);
      let embLanc=null;const ne=embDaUnidade(u,raw);if(ins&&!uBase&&ne>1&&!insEmb(ins)&&ins.uni==='un'){embLanc={nome:u,qtd:ne};nEmb++;}
      const hi=ins?hist.find(l=>l.insumoId===ins.id):null;const vun=qtd>0?tot/qtd:tot;
      return Object.assign(lmBlank(),{data:dataNota,grupo:hi?hi.grupo:gDef,sub:hi?(hi.sub||''):sDef,desc:ins?ins.nome:raw,descOrig:raw,nf:n.nNF||'',fromIA:true,fornecedor:forn,vun,vunStr:fmtUnitInput(vun),qtd,forma:'',insumoId:ins?ins.id:'',insSugerido:(m&&!m.mesmoForn)?m.id:'',uni:uBase||u,_uCom:u,embLanc,_cProd:it.cProd||'',_ean:it.ean||''});});
    if(!lidas.length)throw new Error('a nota não tem itens');
    lancDraft=lmAgrupar(lidas);lmNfe={chave,cnpj,forn,nNF:n.nNF||''};
    const obsP=['NF-e '+chave];if(n.infCpl)obsP.push(String(n.infCpl).slice(0,240));lmObs=obsP.join(' · ');const ob=$('#lm_obs');if(ob)ob.value=lmObs;
    renderLmRows();const _bm=$('#lm_bulk_m');if(_bm&&lancDraft.length>1)_bm.open=true;const bn=$('#lm_bulk_nf');if(bn&&n.nNF)bn.value=n.nNF;
    const det=notaTipoDetecta(n);lmTipoDet=det;if(det.tipo){lmTipoNota=det.tipo;}lmTipoRender();
    const dups=lmGratis()?[]:(n.duplicatas||[]).filter(d=>d.venc&&+d.valor>0);if(dups.length){lmNotaAplicarParcelas(dups.map(d=>({data:d.venc,valor:+d.valor})));renderLmRows();}else if(!lmGratis())lmNotaAutoCond();
    const semProd=lancDraft.filter(r=>!r.insumoId&&!r.insSugerido).length,outroF=lancDraft.filter(r=>!r.insumoId&&r.insSugerido).length,reconh=lancDraft.filter(r=>r.insumoId).length;
    const T=n.totais||{};const imp=[];if(+T.vST)imp.push('ICMS-ST '+fmtBRL(+T.vST));if(+T.vIPI)imp.push('IPI '+fmtBRL(+T.vIPI));if(+T.vFrete)imp.push('frete '+fmtBRL(+T.vFrete));if(+T.vOutro)imp.push('outras '+fmtBRL(+T.vOutro));if(+T.vDesc)imp.push('desconto −'+fmtBRL(+T.vDesc));
    const av=[];av.push(reconh+' de '+lancDraft.length+' item(ns) reconhecido(s) no cadastro'+(nCod?' ('+nCod+' pelo código do fornecedor)':''));if(semProd)av.push(semProd+' não cadastrado(s): vincule ou cadastre');if(outroF)av.push(outroF+' existe(m) com outro fornecedor');if(nEmb)av.push(nEmb+' com embalagem da nota (ex.: caixa com 12) convertida para unidade');if(imp.length)av.push(imp.join(' + ')+' já no custo dos itens · total da nota '+fmtBRL(+T.vNF||0));if(dups.length)av.push(dups.length+' parcela(s) do boleto aplicada(s)');
    if(det.tipo)av.unshift('<b>'+(det.tipo==='bonif'?'Bonificação':'Troca')+'</b>: não entra no DRE nem no caixa');else if(det.semPagto)av.push('nota sem pagamento e sem boleto: confira se não é bonificação ou troca');
    if(nfeChaveLancada(chave)||nfJaLancada(n.nNF,forn))av.push('⚠ esta NF já consta nos lançamentos');
    lmIaStatus('XML oficial da Sefaz · NF '+esc(n.nNF||'')+' de '+esc(forn)+'. '+av.join(' · ')+'. Revise e clique em Lançar.',(semProd||outroF)?'info':'ok');
  }catch(e){lmIaStatus('Não foi possível abrir a nota: '+esc((e&&e.message)||e),'erro');}
  finally{lmLoading(false);}}
/* card em Parâmetros › Estoque e PDV. Mais de um CNPJ por restaurante (#320): a lista mostra cada CNPJ com a sua consulta;
   o formulário edita o CNPJ escolhido ou adiciona outro. Salvar um CNPJ novo nunca troca o que já existe. */
function nfeCardHTML(){if(!nfeNuvem())return '';NFE_SEL=null;setTimeout(nfeCarregarStatus,60);
  return `<div class="card card-pad" style="grid-column:1/-1" id="nfeCard">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Notas fiscais da Sefaz · caixa de entrada</div><div class="desc">Com o certificado digital (e-CNPJ A1) o Flow consulta a Sefaz de hora em hora e recebe as notas emitidas contra o restaurante. Elas aparecem em Financeiro › Lançamentos para alguém do fiscal revisar e lançar. Nada entra sozinho. Restaurante com mais de um CNPJ cadastra um de cada vez, cada um com o seu certificado.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="nfeSync()" title="A Sefaz é consultada sozinha a cada 15 min. Aqui você vê a última consulta e recarrega a lista.">⟳ Atualizar</button></div></div>
    <div id="nfe_status" class="gp-mini" style="margin-bottom:10px">Consultando…</div>
    <div id="nfe_form_tit" style="font-weight:700;font-size:13px;margin:4px 0 8px"></div>
    <div class="grid-2">
      <div class="field"><label>CNPJ</label><input class="input" id="nfe_cnpj" inputmode="numeric" placeholder="00.000.000/0000-00" value="${esc((DB.conta&&DB.conta.cnpj)||'')}"></div>
      <div class="field"><label>Apelido <span class="hint">opcional, ex.: Matriz, Delivery</span></label><input class="input" id="nfe_apelido" maxlength="40" placeholder="Aparece nas notas quando há mais de um CNPJ"></div>
      <div class="field"><label>UF da empresa <span class="hint">código IBGE</span></label><select class="input" id="nfe_uf">${[['11','RO'],['12','AC'],['13','AM'],['14','RR'],['15','PA'],['16','AP'],['17','TO'],['21','MA'],['22','PI'],['23','CE'],['24','RN'],['25','PB'],['26','PE'],['27','AL'],['28','SE'],['29','BA'],['31','MG'],['32','ES'],['33','RJ'],['35','SP'],['41','PR'],['42','SC'],['43','RS'],['50','MS'],['51','MT'],['52','GO'],['53','DF']].map(([c,u])=>`<option value="${c}">${u}</option>`).join('')}</select></div>
      <div class="field"><label>Certificado (.pem/.crt) <span class="hint">vai só para o servidor</span></label><input class="input" type="file" id="nfe_cert" accept=".pem,.crt,.cer,.txt"></div>
      <div class="field"><label>Chave privada (.key/.pem, sem senha)</label><input class="input" type="file" id="nfe_key" accept=".key,.pem,.txt"></div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <label style="display:flex;align-items:center;gap:8px;font-size:12.5px"><input type="checkbox" id="nfe_ciencia" checked style="width:15px;height:15px;accent-color:var(--navy)"> Registrar "ciência da operação" automaticamente para receber o XML completo</label>
      <button class="btn btn-primary btn-sm" id="nfe_salvar" onclick="nfeSalvar()">Salvar e testar</button>
      <button class="btn btn-ghost btn-sm" id="nfe_cancelar_novo" style="display:none" onclick="nfeSelecionar(null)">Cancelar</button>
    </div>
    ${prmOnde(['Financeiro › Lançamentos (caixa "Notas recebidas da Sefaz")','Lançamento de nota (tela preenchida pelo XML)'])}
  </div>`;}
function nfeContagemTxt(k){k=k||{};return `${k.nova||0} para revisar · ${k.resumo||0} aguardando XML · ${k.lancada||0} lançada(s) · ${k.ignorada||0} ignorada(s) · ${k.cancelada||0} cancelada(s)`;}
function nfeCfgLinhaHTML(c,n){const sel=NFE_SEL===c.cnpj;const ult=c.log&&c.log[0];const cnpjJs=esc(JSON.stringify(c.cnpj));
  return `<div class="nfe-cnpj" data-cnpj="${esc(c.cnpj)}" style="border:1px solid ${sel?'var(--gold)':'var(--line)'};border-radius:12px;padding:10px 12px;margin-bottom:8px">
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between">
      <div style="min-width:0"><span class="tag ${c.ativo?'tag-green':'tag-gray'}">${c.ativo?'ligada':'desligada'}</span> <b>CNPJ ${esc(fmtCnpj(c.cnpj))}</b>${c.apelido?' · '+esc(c.apelido):''}${n>1&&c.principal?' <span class="tag tag-gray" title="O primeiro CNPJ cadastrado. Quando a automação não diz o CNPJ, é este que ela consulta.">principal</span>':''}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${sel?'<span class="gp-mini" style="align-self:center">editando abaixo</span>':`<button class="btn btn-ghost btn-sm" onclick='nfeSelecionar(${cnpjJs})'>Editar</button>`}
        <button class="btn btn-ghost btn-sm" ${c.ativo?'style="color:var(--red)"':''} onclick='nfeLigar(${c.ativo?'false':'true'},${cnpjJs})'>${c.ativo?'Desligar':'Ligar'}</button></div></div>
    <div class="gp-mini" style="margin-top:6px">${c.cert_validade?'certificado válido até '+fmtDataBR(String(c.cert_validade).slice(0,10)):'<span style="color:var(--red)">sem certificado</span>'} · ponteiro NSU ${esc(String(+c.ult_nsu||0))}${c.ultimo_sync?' · última consulta '+notifQuando(c.ultimo_sync):''}${c.proxima_em&&new Date(c.proxima_em)>new Date()?' · próxima '+notifQuando(c.proxima_em):''}<br>${nfeContagemTxt(c.contagem)}${ult?' · última resposta: '+esc(ult.cStat+' '+(ult.xMotivo||''))+(ult.novas?' ('+ult.novas+' nova(s))':''):''}${c.ultimo_erro?' · <span style="color:var(--red)">'+esc(c.ultimo_erro)+'</span>':''}</div></div>`;}
function nfeFormPreencher(){const L=NFE_CFGS||[];const c=NFE_SEL?L.find(x=>x.cnpj===NFE_SEL):null;const t=$('#nfe_form_tit'),cn=$('#nfe_cnpj');if(!cn)return;
  cn.readOnly=!!c;cn.value=c?fmtCnpj(c.cnpj):(L.length?'':((DB.conta&&DB.conta.cnpj)||''));if($('#nfe_apelido'))$('#nfe_apelido').value=c?(c.apelido||''):'';
  if($('#nfe_uf'))$('#nfe_uf').value=String((c&&c.cuf_autor)||(L[0]&&L[0].cuf_autor)||26);if($('#nfe_ciencia'))$('#nfe_ciencia').checked=c?c.ciencia_auto!==false:true;
  if($('#nfe_cert'))$('#nfe_cert').value='';if($('#nfe_key'))$('#nfe_key').value='';
  if(t)t.innerHTML=c?'Editar o CNPJ '+esc(fmtCnpj(c.cnpj))+' <span class="gp-mini" style="font-weight:400">(para trocar o CNPJ, adicione outro)</span>':(L.length?'Adicionar outro CNPJ':'Configurar');
  const cx=$('#nfe_cancelar_novo');if(cx)cx.style.display=(!c&&L.length)?'':'none';}
function nfeSelecionar(cnpj){NFE_SEL=cnpj===null?((NFE_CFGS&&NFE_CFGS[0]&&NFE_CFGS[0].cnpj)||''):cnpj;nfeStatusRender();nfeFormPreencher();}
function nfeNovoCnpj(){NFE_SEL='';nfeStatusRender();nfeFormPreencher();const cn=$('#nfe_cnpj');if(cn)cn.focus();}
function nfeStatusRender(){const el=$('#nfe_status');if(!el)return;const L=NFE_CFGS||[];
  if(!L.length){el.innerHTML='Ainda não configurado. Informe CNPJ, UF, certificado e chave e clique em <b>Salvar e testar</b>.';return;}
  el.innerHTML=L.map(c=>nfeCfgLinhaHTML(c,L.length)).join('')+(NFE_SEL===''||!NFE_MULTI?'':`<button class="btn btn-ghost btn-sm" id="nfe_add" onclick="nfeNovoCnpj()">+ Adicionar outro CNPJ</button>`);}
async function nfeCarregarStatus(){const el=$('#nfe_status');if(!el)return;try{const r=await nfeFn({acao:'status',orgId:nfeOrg()});
  if(!r.data||!r.data.ok){el.innerHTML='<span style="color:var(--red)">Não foi possível consultar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  nfeGuardarCfgs(r.data);const L=NFE_CFGS||[];if(NFE_SEL===null||(NFE_SEL&&!L.some(c=>c.cnpj===NFE_SEL)))NFE_SEL=L[0]?L[0].cnpj:'';
  nfeStatusRender();nfeFormPreencher();
  }catch(e){el.textContent='Falha ao consultar.';}}
function nfeLerArquivo(inp){return new Promise(res=>{const f=inp&&inp.files&&inp.files[0];if(!f)return res('');const rd=new FileReader();rd.onload=()=>res(String(rd.result||''));rd.onerror=()=>res('');rd.readAsText(f);});}
async function nfeSalvar(){const cnpj=($('#nfe_cnpj').value||'').replace(/\D/g,'');if(cnpj.length!==14)return toast('Confira o CNPJ: são 14 números.',6000);
  const L=NFE_CFGS||[];const existe=L.some(c=>c.cnpj===cnpj);
  if(!existe&&L.length&&!NFE_MULTI)return toast('Adicionar outro CNPJ ainda não está disponível no servidor. Nada foi alterado.',8000);
  const body={acao:'config',orgId:nfeOrg(),cnpj,apelido:($('#nfe_apelido')&&$('#nfe_apelido').value||'').trim(),cuf_autor:parseInt($('#nfe_uf').value)||26,ciencia_auto:!!$('#nfe_ciencia').checked};
  const cert=await nfeLerArquivo($('#nfe_cert')),key=await nfeLerArquivo($('#nfe_key'));if(cert)body.cert_pem=cert;if(key)body.key_pem=key;
  const ir=async()=>{toast('Salvando…');const r=await nfeFn(body);if(!r.data||!r.data.ok)return toast('Sefaz: '+((r.data&&r.data.erro)||'falha'),8000);
    DB.fin.nfeSefaz=true;save();NFE_SEL=cnpj;NFE_CFGS_ORG=null;
    toast(!existe&&L.length?'CNPJ '+fmtCnpj(cnpj)+' adicionado. '+((cert&&key)?'A primeira consulta à Sefaz acontece em até 15 min, depois que a automação deste CNPJ for ligada.':'Envie o certificado e a chave deste CNPJ para ligar a consulta.'):'Integração salva. A primeira consulta à Sefaz acontece sozinha em até 15 min.',7000);nfeCarregarStatus();};
  if(!existe&&L.length)return uxConfirma({titulo:'Adicionar o CNPJ '+esc(fmtCnpj(cnpj))+'?',texto:'O restaurante passa a ter '+(L.length+1)+' CNPJs na NF-e. '+L.map(c=>esc(nfeRotulo(c.cnpj))).join(', ')+' continua'+(L.length>1?'m':'')+' recebendo as notas como hoje, sem nenhuma mudança.',sim:'Adicionar'},ir);
  ir();}
async function nfeLigar(on,cnpj){const r=await nfeFn({acao:on?'ligar':'desligar',orgId:nfeOrg(),cnpj:cnpj||undefined});if(!r.data||!r.data.ok)return toast('Sefaz: '+((r.data&&r.data.erro)||'falha'),7000);
  const outrosLig=(NFE_CFGS||[]).some(c=>c.cnpj!==cnpj&&c.ativo);DB.fin.nfeSefaz=!!on||outrosLig;save();   // a caixa some só quando nenhum CNPJ fica ligado
  toast((on?'Consulta à Sefaz ligada':'Consulta à Sefaz desligada')+((NFE_CFGS||[]).length>1&&cnpj?' para '+nfeRotulo(cnpj):''));nfeCarregarStatus();}
/* ----- Editar a nota inteira (todos os lançamentos da mesma NF + fornecedor) ----- */
function notaItens(nfe,fornecedor){const k=nfKey(nfe);if(!k)return [];const f=(fornecedor||'').trim().toLowerCase();
  return (DB.lancamentos||[]).filter(l=>!l.autoTaxa&&nfKey(l.nfe)===k&&(!f||!(l.fornecedor||'').trim()||(l.fornecedor||'').trim().toLowerCase()===f));}
function editNota(id){const l=(DB.lancamentos||[]).find(x=>x.id===id);if(!l)return;
  let itens=notaItens(l.nfe,l.fornecedor);if(!itens.length&&ehNotaGratis(l))itens=[l];if(!itens.length)return editLancamento(id);
  lancDraft=itens.map(x=>{const q=(x.qtd!=null&&+x.qtd>0)?+x.qtd:1;const vb=ehNotaGratis(x)?(+x.vRef||0):(x.valor||0);const vun=q?vb/q:vb;
    return Object.assign(lmBlank(),{_id:x.id,data:x.data,grupo:x.grupo,sub:x.sub||'',desc:x.descricao||'',descOrig:x.descricao||'',nf:x.nfe||'',fornecedor:x.fornecedor||'',vun,vunStr:fmtUnitInput(vun),qtd:q,uni:x.uni||'',forma:x.forma||'',insumoId:x.insumoId||'',fromIA:!!x.insumoId,
      embLanc:(x.embNome&&+x.embQtd>0)?{nome:x.embNome,qtd:+x.embQtd}:null,obsPagto:x.obsPagto||'',parcelasLista:(x.liquidacoes||[]).map(p=>Object.assign({data:p.data,valor:+p.valor||0},liqPagoDe(p),liqExtrasDe(p)))});});
  lmEdit={nf:l.nfe||'',forn:l.fornecedor||'',ids:itens.map(x=>x.id)};lmObs=l.obs||'';lmPagtoModo='agora';
  {const g=itens.find(ehNotaGratis);lmTipoNota=g?g.tipoNota:'compra';lmTrocaSaida=!itens.some(x=>x.tipoNota==='troca'&&x.trocaSaida===false);lmTipoDet=null;}
  lancarModal(true);}
/* Depois de gravar ou apagar um lançamento, redesenha a tela em que a pessoa está (#251): só o Financeiro desenha o Financeiro. */
function finRedesenhar(){if(current==='financeiro')viewFinanceiro();else telaRedesenhar();}
function lancarModalSalvarEdicao(){DB.lancamentos=DB.lancamentos||[];
  const vivos=new Set();let n=0,prodAtu=0,novos=0,lastYM=null,estN=0;const semConv=[];const voltou=[];
  {const validas=lancDraft.filter(lmLinhaOk);const numNota=(validas.find(r=>(r.nf||'').trim())||{}).nf||lmEdit.nf||'';
   if(numNota)validas.forEach(r=>{if(!(r.nf||'').trim()&&grupoTipo(r.grupo)!=='receita')r.nf=numNota;});else lmNumerarSemNF(validas);}
  const remov=lmEdit.ids.filter(id=>!lancDraft.some(r=>r._id===id&&lmLinhaOk(r)));
  if(!lancDraft.some(lmLinhaOk))return toast('Preencha ao menos um item com categoria e valor');
  if(remov.length&&!confirm(remov.length+(remov.length===1?' item desta nota será excluído.':' itens desta nota serão excluídos.')+'\n\nConfirmar?'))return;
  lancDraft.forEach(r=>{const valor=lmTotalLinha(r);if(!lmLinhaOk(r))return;
    let nv=r._id?DB.lancamentos.find(x=>x.id===r._id):null;
    if(!nv){nv={id:uid(),lancEm:new Date().toISOString()};DB.lancamentos.push(nv);novos++;}
    const insAlvo=r.insumoId&&!grupoSemEstoque(r.grupo)&&DB.insumos[r.insumoId];
    const insEra=nv.insumoId&&DB.insumos[nv.insumoId];const eraPreco=!!(insEra&&compraVale(nv)&&compraEhPreco(insEra,nv.valor,compraQtd(nv,insEra)));   // o produto guardava o preço deste item?
    if(insEra&&(!insAlvo||insAlvo.id!==insEra.id)){const cs=compraSaiPrevia(nv,[nv.id]);estReverter('lanc',nv.id);const t=compraSaiAplicar(cs);if(t)voltou.push(t);}   // o item saiu deste produto: ele volta para a compra anterior
    Object.assign(nv,{data:r.data||hojeISO(),grupo:r.grupo,sub:subDoGrupo(r.grupo,r.sub),descricao:(r.desc||'').trim(),nfe:(r.nf||'').trim(),fornecedor:(r.fornecedor||'').trim(),valor,forma:r.forma||''});
    lmNotaMarca(nv,valor);
    if((+r.qtd||1)!==1){nv.qtd=+r.qtd;if(r.uni)nv.uni=r.uni;}else{delete nv.qtd;}
    if(r.embLanc&&+r.embLanc.qtd>0){nv.embNome=r.embLanc.nome;nv.embQtd=+r.embLanc.qtd;}else{delete nv.embNome;delete nv.embQtd;}
    const ins=insAlvo;
    // nota antiga reaberta não passa por cima de compra mais nova: o preço e o fornecedor do produto só mudam se o item é novo
    // nele, se o produto ainda guardava o preço deste item, ou se esta é a compra mais recente do produto
    const mandaNoProd=ins&&(!insEra||insEra.id!==ins.id||eraPreco||(()=>{const u=compraUltima(ins.id,[nv.id]);const d=r.data||hojeISO();return !u||d>=u.data;})());
    if(ins){nv.insumoId=r.insumoId;if(r.custoOk&&!lmGratis())nv.custoConf=r.custoOk;if(lmGratis()){const qi=+r.qtd>0?lmQtdNaUnidade(r,ins):0;if(qi>0){lmEntradaGratis(nv,ins,qi);estN++;}else{estReverter('lanc',nv.id);if(+r.qtd>0)semConv.push(ins.nome);}}else if(valor>0&&r.qtd>0){const qi=lmQtdNaUnidade(r,ins);if(qi>0){estEntradaDeLanc(nv,ins,qi,valor);if(mandaNoProd){ins.preco=valor;ins.qtd=qi;prodAtu++;}}else semConv.push(ins.nome);}if(nv.fornecedor&&mandaNoProd){ins.fornecedor=nv.fornecedor;delete ins.fornecedorCompra;}}else{if(nv.insumoId)estReverter('lanc',nv.id);delete nv.insumoId;delete nv.chegou;}
    if(nv.fornecedor)ensureFornecedor(nv.fornecedor);
    const _m=meioDoLanc(nv);if(_m)nv.meioId=_m.id;else delete nv.meioId;
    {const ob=(lmObs||'').trim();if(ob)nv.obs=ob;else delete nv.obs;}if(r.obsPagto)nv.obsPagto=(''+r.obsPagto).trim();
    if(nv.pagtoPendente&&((r.parcelasLista&&r.parcelasLista.length)||r.forma)&&podeFinPagto()){delete nv.pagtoPendente;nv.pagtoDefinidoEm=hojeISO();nv.pagtoPor=quemSou();}
    if(ehNotaGratis(nv)){delete nv.liquidacoes;}
    else if(nv.pagtoPendente){delete nv.liquidacoes;nv.forma='';}
    else if(r.parcelasLista&&r.parcelasLista.length)nv.liquidacoes=r.parcelasLista.map(x=>Object.assign({data:x.data,valor:+x.valor||0},liqPagoDe(x),liqExtrasDe(x)));
    else{delete nv.liquidacoes;aplicarLiquidacoes(nv,{parcelas:r.parcelas,vencimento:r.vencimento});}
    syncTaxaLanc(nv);vivos.add(nv.id);n++;lastYM=ymOf(nv.data);});
  remov.forEach(id=>{const l0=DB.lancamentos.find(x=>x.id===id);const cs=l0?compraSaiPrevia(l0,remov):null;estReverter('lanc',id,true);const t=compraSaiAplicar(cs);if(t)voltou.push(t);if(l0&&typeof concAoExcluir==='function')concAoExcluir(l0);});   // item conciliado que sai da nota devolve a linha do banco para pendentes
  if(remov.length)DB.lancamentos=DB.lancamentos.filter(l=>!remov.includes(l.id)&&!remov.includes(l.fromTaxa));
  if(lastYM&&lastYM!==curYM())lancYM=lastYM;
  lmEdit=null;save();closeModal();finRedesenhar();
  if(lmGratis())lmTipoNota='compra';
  toast('Nota atualizada · '+n+' item(ns)'+(novos?' · '+novos+' novo(s)':'')+(remov.length?' · '+remov.length+' excluído(s)':'')+(prodAtu?' · '+prodAtu+' produto(s) com preço atualizado':'')+(voltou.length?' · '+voltou.join(' · '):'')+lmSemConvMsg(semConv),voltou.length?7000:undefined);}
/* itens de CMV sem produto vinculado: pode ser decisão gerencial, então avisa no modal do Flow e deixa lançar */
function lmCustoEmbOk(){const xs=(lancDraft||[]).filter(r=>lmLinhaOk(r)&&r.insumoId&&DB.insumos[r.insumoId]&&lmCustoEmbFora(r,DB.insumos[r.insumoId]));if(!xs.length)return true;
  const lista=xs.slice(0,8).map(r=>{const ins=DB.insumos[r.insumoId],cf=lmCustoEmbFora(r,ins);return `<li><span>${esc(ins.nome)}: ${fmtN(lmQtdNaUnidade(r,ins),0)} ${cf.u} a ${fmtBRLp(cf.cEmb)}/${cf.u}</span><b>costuma ${fmtBRLp(cf.ref)}</b></li>`;}).join('');
  uxConfirma({aviso:true,semFundo:true,titulo:'A embalagem parece errada',
    texto:`Com a embalagem lembrada, o custo ficou muito abaixo do normal e o estoque recebe bem mais do que a nota. Se a nota é de unidades avulsas, volte e escolha na linha.<ul class="ux-conf-lista">${lista}</ul>`,
    sim:'Lançar assim mesmo',nao:'Voltar e conferir'},
    ()=>{xs.forEach(r=>{r.embOk=true;});lancarModalSalvar();},
    ()=>{const el=$('#lm_rows');const k=lancDraft.indexOf(xs[0]);const row=el&&el.children[k];if(row&&row.scrollIntoView)row.scrollIntoView({block:'center',behavior:'smooth'});});
  return false;}
function lmSemVinculo(){return (lancDraft||[]).map((r,i)=>({r,i})).filter(({r})=>lmLinhaOk(r)&&r.grupo==='CMV'&&!(r.insumoId&&DB.insumos[r.insumoId]));}
function lmSemVinculoAviso(){const sv=lmSemVinculo();if(!sv.length)return false;const n=sv.length,um=n===1,max=8,gratis=lmGratis();
  // bonificação/troca: o valor da linha é só referência (na edição vem de vRef) e a nota fica fora do DRE e do caixa
  const val=r=>{const t=lmTotalLinha(r);return gratis?(t>0?'ref. '+fmtBRL(t):fmtN(+r.qtd||0,(+r.qtd||0)%1?2:0)+' '+esc(r.uni||'un')):fmtBRL(t);};
  const lista=sv.slice(0,max).map(({r})=>`<li><span>${esc((r.desc||'').trim()||'Item sem descrição')}</span><b>${val(r)}</b></li>`).join('')+(n>max?`<li><span>e mais ${n-max}</span></li>`:'');
  const efeito=gratis?`É ${lmTipoNota==='bonif'?'bonificação':'troca'}: não entra no DRE nem no caixa, e sem o vínculo também não dá entrada no estoque.`
    :'O gasto entra no Financeiro e no DRE, mas não atualiza o custo do produto nem o estoque.';
  uxConfirma({aviso:true,semFundo:true,titulo:(um?'1 item de CMV está':n+' itens de CMV estão')+' sem produto vinculado',
    texto:`${efeito} ${um?'Ele aparece':'Eles aparecem'} em amarelo na nota.<ul class="ux-conf-lista">${lista}</ul>`,
    sim:lmEdit?'Salvar sem vínculo':'Lançar sem vínculo',nao:'Voltar e vincular'},
    ()=>lancarModalSalvar(true),
    ()=>{const el=$('#lm_rows');const row=el&&el.children[sv[0].i];if(row&&row.scrollIntoView)row.scrollIntoView({block:'center',behavior:'smooth'});});
  return true;}
/* cliente esquece de marcar que a nota é parcelada: antes de lançar uma nota de despesa sem parcelas, pergunta.
   "Parcelar" abre o parcelamento da nota inteira e volta para a nota (o rascunho continua); "Ignorar" segue à vista.
   Não pergunta na edição, em bonificação/troca, receita, permuta, pagamento pago na hora (dinheiro, PIX, débito),
   quando o fornecedor tem condição padrão (ela é aplicada sozinha) nem quando o pagamento fica para o financeiro. */
let lmParcPerguntou=false;
function lmParcAviso(){if(lmParcPerguntou||lmEdit||lmGratis())return false;const rows=lmNotaRows();if(!rows.length)return false;
  if(rows.some(r=>grupoTipo(r.grupo)==='receita'||ehPermutaForma(r.forma)))return false;
  if(lancDraft.some(r=>(r.parcelasLista||[]).length))return false;
  if(sepAtivo()&&(lmPagtoModo==='depois'||!podeFinPagto()))return false;
  if(fornCond(rows[0].fornecedor))return false;
  if(rows.every(r=>/dinheiro|pix|d[eé]bito/i.test(r.forma||'')))return false;
  const total=+rows.reduce((s,r)=>s+lmTotalLinha(r),0).toFixed(2);const ref=rows[0];
  uxConfirma({aviso:true,semFundo:true,titulo:'Essa nota é parcelada?',
    texto:`Valor da nota: <b>${fmtBRL(total)}</b>${ref.nf?' · NF '+esc(ref.nf):''}${ref.fornecedor?' · '+esc(ref.fornecedor):''}.<br>Sem parcelas, ela entra no caixa de uma vez, à vista. Se foi a prazo (boleto, 30/60/90…), defina as parcelas antes de lançar.`,
    sim:'Parcelar',nao:'Ignorar'},
    ()=>{lmParcPerguntou=true;lmNotaParcelar();},
    ()=>{lmParcPerguntou=true;lancarModalSalvar('parcOk');});
  return true;}
function lancarModalSalvar(semVinculoOk){DB.lancamentos=DB.lancamentos||[];
  // validações primeiro; o aviso de item sem vínculo vem por último. "Lançar sem vínculo" volta aqui com true e não repete
  // as validações: elas já passaram nesta mesma tentativa e a nota não pode ser editada com o aviso aberto.
  // "Ignorar" no aviso de parcelas volta com 'parcOk': as validações já passaram e só falta o aviso de sem vínculo.
  if(semVinculoOk!==true){
    if(semVinculoOk!=='parcOk'){
      lancDraft.forEach(lmBolSync);
      if(lmParcSemData())return;
      if(!lmDatasConferir())return;
      if(!lmPermutaOk())return;   // ano digitado ou lido errado deixava o lançamento fora do DRE (572 casos em 15 clientes)
      if(lmParcAviso())return;
      if(!lmCustoEmbOk())return;}
    if(!lmCustoForaOk())return;   // #259: custo fora do costume do produto (só avisa)
    if(lmSemVinculoAviso())return;}
  if(lmEdit)return lancarModalSalvarEdicao();
  if(!lmGratis())lmNotaAutoCond(true); // condição padrão do fornecedor, se a nota ficou sem parcelas
  const nfGeradas=lmNumerarSemNF(lancDraft.filter(lmLinhaOk));
  // itens de CMV sem produto vinculado: avisados no topo (lmSemVinculoAviso)
  // avisa se alguma NF do rascunho já foi lançada antes (mesma nota + mesmo fornecedor)
  const jaLancadas=[...new Set(lancDraft.filter(r=>lmLinhaOk(r)&&nfKey(r.nf)&&nfJaLancada(r.nf,r.fornecedor)).map(r=>(r.nf||'').trim()))];
  if(jaLancadas.length && !confirm('A NF '+jaLancadas.join(', ')+(jaLancadas.length===1?' já foi lançada':' já foram lançadas')+' para esse fornecedor.\n\nDeseja lançar mesmo assim?')) return;
  let n=0,lastYM=null,prodAtu=0,estN=0;const semConv=[];const idsNfe=[];const obsNota=(lmObs||'').trim();const pendPagto=sepAtivo()&&(lmPagtoModo==='depois'||!podeFinPagto());const pendNomes=[];let pendTot=0;
  lancDraft.forEach(r=>{const valor=lmTotalLinha(r);if(!lmLinhaOk(r))return;
    const nv={id:uid(),lancEm:new Date().toISOString(),data:r.data||hojeISO(),grupo:r.grupo,sub:subDoGrupo(r.grupo,r.sub),descricao:(r.desc||'').trim(),nfe:(r.nf||'').trim(),fornecedor:(r.fornecedor||'').trim(),valor,forma:r.forma||''};
    lmNotaMarca(nv,valor);
    if(lmNfe){nv.nfeChave=lmNfe.chave;idsNfe.push(nv.id);if(r.insumoId&&DB.insumos[r.insumoId]&&r._cProd){DB.fin.nfeCodigos=DB.fin.nfeCodigos||{};DB.fin.nfeCodigos[lmNfe.cnpj+'|'+r._cProd]=r.insumoId;}}   // Sefaz: guarda a chave e memoriza o código do item no fornecedor
    if(obsNota)nv.obs=obsNota;if(r.obsPagto)nv.obsPagto=(''+r.obsPagto).trim();
    if((+r.qtd||1)!==1){nv.qtd=+r.qtd;if(r.uni)nv.uni=r.uni;}
    if(r.embLanc&&+r.embLanc.qtd>0){nv.embNome=r.embLanc.nome;nv.embQtd=+r.embLanc.qtd;}
    const ins=r.insumoId&&!grupoSemEstoque(r.grupo)&&DB.insumos[r.insumoId];
    if(ins){nv.insumoId=r.insumoId;if(r.custoOk&&!lmGratis())nv.custoConf=r.custoOk;
      // atualiza o custo real pago: preço, qtd e unidade sempre juntos (trio coerente = custo/unidade correto)
      if(lmGratis()){const qi=+r.qtd>0?lmQtdNaUnidade(r,ins):0;if(qi>0){lmEntradaGratis(nv,ins,qi);estN++;}else{estReverter('lanc',nv.id);if(+r.qtd>0)semConv.push(ins.nome);}}else if(valor>0&&r.qtd>0){const qi=lmQtdNaUnidade(r,ins);if(qi>0){estEntradaDeLanc(nv,ins,qi,valor);ins.preco=valor;ins.qtd=qi;prodAtu++;}else semConv.push(ins.nome);}
      if(nv.fornecedor){ins.fornecedor=nv.fornecedor;delete ins.fornecedorCompra;}}
    if(nv.fornecedor)ensureFornecedor(nv.fornecedor);
    const _m=meioDoLanc(nv);if(_m)nv.meioId=_m.id;
    if(pendPagto&&grupoTipo(nv.grupo)!=='receita'&&!ehPermutaForma(nv.forma)&&!ehNotaGratis(nv)){nv.pagtoPendente=true;nv.forma='';delete nv.liquidacoes;pendTot+=valor;if(!pendNomes.includes(liqNome(nv)))pendNomes.push(liqNome(nv));}
    else if(r.parcelasLista&&r.parcelasLista.length){
      nv.liquidacoes=r.parcelasLista.map(x=>Object.assign({data:x.data,valor:+x.valor||0,pago:false},liqExtrasDe(x)));
    } else aplicarLiquidacoes(nv,{parcelas:r.parcelas,vencimento:r.vencimento});
    if(foraDoCaixa(nv)){delete nv.liquidacoes;delete nv.meioId;}
    DB.lancamentos.push(nv);n++;lastYM=ymOf(nv.data);});
  if(!n)return toast(lmGratis()?'Preencha ao menos um item com categoria e quantidade':'Preencha ao menos um item com categoria e valor');
  if(pendNomes.length){try{notificar({perm:'fin_pagto'},'Nota aguardando definição de pagamento',pendNomes.join(' · ')+' · '+fmtBRL(pendTot));}catch(e){}setTimeout(()=>{try{pagtoNavBadge();renderBell();}catch(e){}},50);}
  if(lastYM&&lastYM!==curYM())lancYM=lastYM;
  if(lmNfe){const c=lmNfe;lmNfe=null;nfeFn({acao:'lancada',orgId:nfeOrg(),chave:c.chave,ids:idsNfe}).then(()=>{nfeInboxCarregar();}).catch(()=>{});}
  rascLimpar('nota');usoReg('salvar_lancamento','financeiro/lancamentos');save();closeModal();finRedesenhar();
  if(lmGratis()){const tp=lmTipoNota;lmTipoNota='compra';toast((tp==='bonif'?'Bonificação':'Troca')+' registrada · '+n+' item(ns)'+(estN?' · '+estN+' com entrada no estoque':'')+' · fora do DRE e do caixa'+lmSemConvMsg(semConv),6000);return;}
  toast((n===1?'Lançamento registrado':n+' lançamentos registrados')+(prodAtu?' · '+prodAtu+' produto(s) com preço atualizado':'')+(nfGeradas.length?' · sem NF: nº interno '+nfGeradas.join(', ')+' gerado para agrupar a nota':'')+lmSemConvMsg(semConv));}
function lmSemConvMsg(arr){return arr.length?' · custo NÃO atualizado em '+arr.join(', ')+': a nota veio em outra unidade. Defina o padrão de compra no produto.':'';}
/* tira o lançamento do livro e do financeiro. Compra de produto: a entrada sai do estoque e do custo médio, e o preço de compra e o
   fornecedor do produto voltam para a compra anterior (antes ficavam os da compra excluída, e as fichas seguiam com o custo dela).
   Devolve o trecho do aviso sobre o produto ('' quando nada mudou nele). */
function lancExcluirAplicar(id){const l0=(DB.lancamentos||[]).find(x=>x.id===id);if(!l0)return '';
  const cs=compraSaiPrevia(l0,[id]);estReverter('lanc',id,true);const t=compraSaiAplicar(cs);
  if(typeof concAoExcluir==='function')concAoExcluir(l0);DB.lancamentos=DB.lancamentos.filter(l=>l.id!==id&&l.fromTaxa!==id);return t;}
function delLancamento(id){const l0=(DB.lancamentos||[]).find(x=>x.id===id);if(!l0)return;
  const cs=compraSaiPrevia(l0,[id]);const csTxt=cs?(cs.preco!=null?'<br>O preço de compra de '+bdHtml(cs.nome)+' volta para o da nota de '+fmtDataBR(cs.data)+'.':cs.semAnterior?'<br>'+bdHtml(cs.nome)+' fica com o preço desta nota: confira no cadastro do produto depois de excluir.':''):'';
  uxConfirma({titulo:'Excluir este lançamento?',texto:bdHtml(l0.descricao||l0.sub||l0.grupo||'Lançamento')+' · '+fmtBRL(+l0.valor||0)+' · '+fmtDataBR(l0.data)+'<br>Ele sai do DRE e do Fluxo de Caixa'+(l0.insumoId?', e a entrada no estoque é desfeita':'')+'. Não dá para desfazer.'+csTxt,sim:'Excluir lançamento',perigo:true},
    ()=>{const t=lancExcluirAplicar(id);save();finRedesenhar();toast('Lançamento excluído'+(t?' · '+t:''),t?7000:undefined);});}
function formaSelect(val,onchange,lado){return `<select class="input" title="Forma de ${lado==='receber'?'recebimento':'pagamento'}" onchange="${onchange}">${formaOptsHTML(lado,val||'')}</select>`;}
function formasEditRows(){const fs=DB.formasPagamento||[];
  if(!fs.length)return '<div style="color:var(--soft);font-size:12.5px;padding:6px 0">Nenhuma forma cadastrada. Adicione abaixo.</div>';
  return fs.map((f,i)=>`<div class="fp-row" style="display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap">
     <input class="input" style="flex:1 1 150px;min-width:0" value="${esc(f)}" onchange="renForma(${i},this.value)" title="Clique para renomear">
     <select class="input fp-lado" style="flex:0 0 150px" title="Onde esta forma aparece" onchange="formaLadoMudar(${i},this.value)">${formaLadoOpts(formaLado(f))}</select>
     <button class="icon-btn del" title="Remover forma" onclick="delForma(${i})">${icoX}</button></div>`).join('');}
function formaLadoOpts(v){return [['ambas','Pagar e receber'],['pagar','Só pagar'],['receber','Só receber']].map(([k,t])=>`<option value="${k}" ${k===v?'selected':''}>${t}</option>`).join('');}
function formaLadoMudar(i,v){const n=(DB.formasPagamento||[])[i];if(n==null)return;formaLadoSet(n,v);save();toast('Forma atualizada');}
function fpRefresh(){const el=$('#fp_list');if(el)el.innerHTML=formasEditRows();}
function addForma(){const el=$('#fp_novo');if(!el)return;const v=(el.value||'').trim();if(!v)return;DB.formasPagamento=DB.formasPagamento||[];
  if(DB.formasPagamento.some(x=>x.toLowerCase()===v.toLowerCase()))return toast('Essa forma já existe');
  DB.formasPagamento.push(v);const sl=$('#fp_novo_lado');formaLadoSet(v,sl?sl.value:'ambas');save();el.value='';fpRefresh();el.focus();}
function renForma(i,val){val=(val||'').trim();const arr=DB.formasPagamento||[];const old=arr[i];
  if(!val)return fpRefresh(); // vazio: mantém o antigo
  if(arr.some((x,j)=>j!==i&&x.toLowerCase()===val.toLowerCase())){toast('Essa forma já existe');return fpRefresh();}
  arr[i]=val;{const lv=formaLado(old);formaLadoDel(old);formaLadoSet(val,lv);}
  // propaga o novo nome para os registros que já usavam o antigo
  (DB.lancamentos||[]).forEach(l=>{if(l.forma===old)l.forma=val;});
  ['contasPagar','contasReceber','custosFixos'].forEach(k=>((DB.fin&&DB.fin[k])||[]).forEach(c=>{if(c.forma===old)c.forma=val;}));
  save();fpRefresh();toast('Forma renomeada');}
function delForma(i){const arr=DB.formasPagamento||[];const nome=arr[i];
  const uso=(DB.lancamentos||[]).filter(l=>l.forma===nome).length;
  if(uso&&!confirm('A forma "'+nome+'" está em '+uso+' lançamento(s). Remover da lista? Os lançamentos antigos mantêm o texto.'))return;
  arr.splice(i,1);formaLadoDel(nome);save();fpRefresh();}
function finFormasInner(){return `<div style="max-width:600px">
    <div id="fp_list">${formasEditRows()}</div>
    <div style="display:flex;gap:8px;margin-top:14px;border-top:1px solid var(--line);padding-top:14px;flex-wrap:wrap"><input class="input" id="fp_novo" style="flex:1 1 150px;min-width:0" placeholder="Nova forma (ex.: Pix Loja)" onkeydown="if(event.key==='Enter')addForma()"><select class="input" id="fp_novo_lado" style="flex:0 0 150px" title="Onde a nova forma aparece">${formaLadoOpts('ambas')}</select><button class="btn btn-primary btn-sm" style="flex:0 0 auto" onclick="addForma()">${icoPlus} Adicionar</button></div>
  </div>`;}
function elFormaRefresh(g){const el=$('#el_forma');if(!el)return;const orig=el.dataset.orig||'',cur=el.value,lado=ladoDeGrupo(g);el.innerHTML=formaOptsHTML(lado,orig);el.value=formasDoLado(lado,orig).includes(cur)?cur:'';}
function elSubRefresh(){const g=$('#el_grupo'),s=$('#el_sub');if(!g||!s)return;const c=DB.categorias[g.value];s.innerHTML=ordPt(c?c.subs:[]).map(x=>`<option>${esc(x)}</option>`).join('');}
/* Parcela sem vencimento (#279): atalho para onde a data se informa. A data das parcelas fica na janela da nota (Parcelas),
   não na "Editar lançamento". Sem permissão de nota (ou sem número de nota para agrupar), leva até a nota em Lançamentos. */
function semDataDe(l){return ((l&&l.liquidacoes)||[]).filter(x=>x&&!x.data&&!x.pago).length;}
function semDataPodeNota(l){return !!(l&&podeFinNota()&&nfKey(l.nfe));}
function semDataBtn(l,rot){return `<button class="btn btn-primary btn-sm sd-informar" onclick="semDataAbrir('${esc(l.id)}')">${esc(rot||(semDataPodeNota(l)?'Informar vencimento':'Ver a nota'))}</button>`;}
function semDataAbrir(id){const l=(DB.lancamentos||[]).find(x=>x.id===id);if(!l)return;
  if(!semDataPodeNota(l))return liqIrParaNota(id);
  closeModal();editNota(id);
  // abre direto as Parcelas da linha que está sem data (a do lançamento clicado, senão a primeira com parcela sem data)
  const ix=(lancDraft||[]).findIndex(r=>r&&r._id===id&&(r.parcelasLista||[]).some(x=>!x.data));
  const i=ix>=0?ix:(lancDraft||[]).findIndex(r=>r&&(r.parcelasLista||[]).some(x=>!x.data));
  if(i>=0){lmParcelasModal(i);setTimeout(()=>{const ins=[...document.querySelectorAll('input.lm-parc-data-vazia')].filter(e=>e.offsetParent!==null);const e=ins[0];if(e){e.focus();e.scrollIntoView({block:'center'});}},60);}
  toast('Informe a data da parcela sem vencimento, clique em Concluir e depois em Salvar alterações.',7000);}
function editLancamento(id){const l=(DB.lancamentos||[]).find(x=>x.id===id);if(!l)return;if(ehNotaGratis(l))return editNota(id);   // bonificação e troca se editam na janela da nota
  const grupos=ordPt(Object.keys(DB.categorias));
  modal(`<div class="modal-head"><h3>Editar lançamento</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    ${l.fromConta?`<div class="alert alert-amber" style="margin-bottom:12px">${icoWarn}<div>Este lançamento veio de uma <b>Conta a Pagar/Receber</b>. Editar aqui altera só o lançamento; o ideal é ajustar na conta de origem.</div></div>`:''}
    ${semDataDe(l)?`<div class="alert alert-amber el-semdata-aviso" style="margin-bottom:12px">${icoWarn}<div>Este lançamento tem <b>${semDataDe(l)} parcela(s) sem data de vencimento</b>. A data das parcelas não se informa nesta janela: ela fica na nota. <div style="margin-top:8px">${semDataBtn(l)}</div></div></div>`:''}
    ${(()=>{const it=nfKey(l.nfe)?notaItens(l.nfe,l.fornecedor):[];if(!it.length)return '';const tot=it.reduce((s,x)=>s+(x.valor||0),0);
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:14px">
        <div style="font-size:12.5px"><b>NF ${esc(l.nfe)}</b> · ${it.length} ${it.length===1?'item':'itens'} · ${fmtBRL(tot)}<div style="color:var(--soft);font-size:11.5px">Aqui você edita só este item.</div></div>
        <button class="btn btn-primary btn-sm" style="flex:0 0 auto" onclick="editNota('${l.id}')">Editar a nota inteira</button></div>`;})()}
    <div class="grid-2">
      <div class="field"><label>Data</label><input type="date" class="input" id="el_data" value="${l.data||''}"></div>
      <div class="field"><label>Valor</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="el_valor" inputmode="numeric" value="${fmtMoneyInput(l.valor||0)}" oninput="moneyMask(this)"></div></div>
    </div>
    <div class="grid-2">
      <div class="field" style="grid-column:1/-1"><label>Categoria › Subcategoria</label><input type="hidden" id="el_grupo" value="${esc(l.grupo||'')}"><input type="hidden" id="el_sub" value="${esc(l.sub||'')}">${catBtn(l.grupo,l.sub,`$('#el_grupo').value=g;$('#el_sub').value=s;elFormaRefresh(g)`)}</div>
    </div>
    <div class="field"><label>Descrição</label><input class="input" id="el_desc" value="${(l.descricao||'').replace(/"/g,'&quot;')}" placeholder="Referência, histórico..."></div>
    <div class="grid-2">
      <div class="field"><label>NF nº <span class="hint">opcional</span></label><input class="input" id="el_nfe" value="${(l.nfe||'').replace(/"/g,'&quot;')}" placeholder="nº da nota fiscal"></div>
      <div class="field"><label>Fornecedor</label><input class="input" id="el_fornecedor" list="el_forn_list" value="${(l.fornecedor||'').replace(/"/g,'&quot;')}" placeholder="opcional"><datalist id="el_forn_list">${((DB.fin&&DB.fin.fornecedores)||[]).map(f=>`<option value="${esc(f.nome)}"></option>`).join('')}</datalist></div>
    </div>
    <div class="field"><label>Forma de pagamento</label><select class="input" id="el_forma" data-orig="${esc(l.forma||'')}">${formaOptsHTML(ladoDeGrupo(l.grupo),l.forma)}</select></div>
    <div class="field"><label>Observações <span class="hint">opcional</span></label><textarea class="input" id="el_obs" rows="2" placeholder="Observações da nota">${esc(l.obs||'')}</textarea>${l.obsPagto?`<div class="gp-mini" style="margin-top:4px">Obs. do pagamento: ${esc(l.obsPagto)}</div>`:''}</div>
    ${l.pagtoPendente?`<div class="alert alert-amber" style="margin-top:4px;align-items:center">${icoWarn}<div style="flex:1">Pagamento ainda não definido pelo financeiro.</div>${podeFinPagto()?`<button class="btn btn-primary btn-sm" onclick="closeModal();pagtoDefinirModal('${(nfKey(l.nfe)?notaItens(l.nfe,l.fornecedor):[l]).map(x=>x.id).join(',')}')">Definir pagamento</button>`:''}</div>`:''}
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="saveLancamento('${id}')">Salvar</button></div>`);
}
function saveLancamento(id){const l=(DB.lancamentos||[]).find(x=>x.id===id);if(!l)return closeModal();
  {const _d=($('#el_data')||{}).value||'';if(_d&&_d!==l.data&&dataForaDoComum(_d)&&!confirm('A data '+fmtDataBR(_d)+' está fora do comum e o lançamento ficaria fora do DRE deste ano. Salvar assim mesmo?'))return;}
  const valor=moneyVal('el_valor');if(!valor)return toast('Informe o valor');
  if(ehPermutaForma(($('#el_forma')||{}).value)&&!((($('#el_fornecedor')||{}).value)||'').trim())return toast('Lançamento em permuta precisa do fornecedor: é pelo nome dele que o saldo é controlado');
  const nfAntes=l.nfe||'',fornAntes=l.fornecedor||'',valorAntes=+l.valor||0;const irmaos=nfKey(nfAntes)?notaItens(nfAntes,fornAntes).filter(x=>x.id!==id):[];
  l.data=$('#el_data').value||l.data;l.grupo=$('#el_grupo').value;l.sub=subDoGrupo(l.grupo,$('#el_sub').value);l.descricao=($('#el_desc').value||'').trim();l.nfe=($('#el_nfe')?($('#el_nfe').value||'').trim():(l.nfe||''));l.fornecedor=($('#el_fornecedor')?($('#el_fornecedor').value||'').trim():(l.fornecedor||''));l.valor=valor;l.forma=$('#el_forma').value||'';{const ob=(($('#el_obs')||{}).value||'').trim();if(ob)l.obs=ob;else delete l.obs;}
  if(irmaos.length&&nfKey(l.nfe)&&nfKey(l.nfe)!==nfKey(nfAntes)&&confirm('Esta nota tem mais '+irmaos.length+(irmaos.length===1?' item':' itens')+' com o número '+nfAntes+'.\n\nAplicar o novo número ('+l.nfe+') a todos, para continuarem agrupados?'))irmaos.forEach(x=>{x.nfe=l.nfe;});
  if(grupoTipo(l.grupo)==='receita'&&!l.conc&&!(l.liquidacoes||[]).some(x=>x&&x.pago)){const _m=meioDoLanc(l);   // lançamento conciliado com o banco já entrou no caixa: não ganha parcela a receber
    if(_m)l.meioId=_m.id;else delete l.meioId;delete l.liquidacoes;aplicarLiquidacoes(l,{});}
  const precoMudou=Math.abs(valor-valorAntes)>0.004&&compraValorMudou(l,valorAntes);   // valor da compra corrigido: livro, custo médio e preço do produto acompanham
  syncTaxaLanc(l);save();closeModal();finRedesenhar();toast('Lançamento atualizado'+(precoMudou?' · preço de compra de '+((DB.insumos[l.insumoId]||{}).nome||'produto')+' atualizado':''));}
function lancFiltrados(ym){
  const fl=lancFiltro, ativo=fl.data||fl.grupo||fl.sub||fl.desc||fl.nf||fl.fornecedor||fl.forma;
  const base=(finRangeAtivo()?(DB.lancamentos||[]).filter(l=>l.data>=finDe&&l.data<=finAte):lancMes(ym)).filter(l=>finVeReceita()||grupoTipo(l.grupo)!=='receita');
  const ls=base.filter(l=>
    (!fl.data||l.data===fl.data)&&
    finFCasa(fl.grupo,l.grupo)&&
    finFCasa(fl.sub,l.sub,true)&&
    (!fl.desc||lmNorm(l.descricao).includes(lmNorm(fl.desc)))&&
    (!fl.nf||(nfKey(fl.nf)?nfKey(l.nfe).includes(nfKey(fl.nf)):true))&&
    finFCasa(fl.fornecedor,l.fornecedor,true)&&
    finFCasa(fl.forma,l.forma)
  ).sort((a,b)=>(b.data||'').localeCompare(a.data||'')||0);
  const filtTot=ls.reduce((s,l)=>s+(grupoTipo(l.grupo)==='receita'?(l.valor||0):-(l.valor||0)),0);
  return {ls,ativo,filtTot};
}
function lancInfoHTML(ls,ativo){return `<div style="font-size:12.5px;color:var(--soft)">${ls.length} lançamento(s)${ativo?' · filtrado':''}</div>`;}
/* Celular: um cartao por lancamento, toque abre a edicao. A tabela de 9 colunas fica so no desktop. */
function lancCardsHTML(ls,ativo){if(!ls.length)return `<div style="color:var(--soft);text-align:center;padding:18px 8px">${ativo?'Nenhum lançamento com esse filtro.':'Nenhum lançamento neste mês. Toque em <b>Lançar</b>.'}</div>`;
  return ls.map(l=>{const rec=grupoTipo(l.grupo)==='receita';const auto=l.autoTaxa;
    const info=[esc(l.grupo||''),l.sub?esc(l.sub):'',l.fornecedor?esc(l.fornecedor):'',l.nfe?'NF '+esc(l.nfe):'',ehNotaGratis(l)?notaGratisTag(l).trim():(l.forma?esc(l.forma):''),l.pagtoPendente?'<span style="color:var(--gold);font-weight:700">⏳ aguarda pagto</span>':'',(l.obs||l.obsPagto)?'📝':''].filter(Boolean).join(' · ');
    return `<div onclick="${auto?'':`editLancamento('${l.id}')`}" style="border:1px solid var(--line);border-radius:12px;padding:11px 12px;margin-bottom:8px;${auto?'background:var(--bg)':'cursor:pointer'}">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px">
        <div style="font-size:12px;color:var(--soft)">${fmtDataBR(l.data)}${auto?' · <span class="tag tag-gray" style="font-size:9px">AUTO</span>':''}</div>
        <div style="font-size:15px;font-weight:700;white-space:nowrap;color:${rec?'var(--green)':'var(--red)'}">${rec?'+':'−'} ${fmtBRL(l.valor)}</div></div>
      <div style="font-size:14px;font-weight:600;margin-top:3px">${esc(l.descricao||'(sem descrição)')}</div>
      <div style="font-size:11.5px;color:var(--soft);margin-top:2px">${info}</div>
    </div>`;}).join('');}
function lancMobileHTML(ls,ativo,filtTot,fl,grupos){
  return `<div id="lancTbodyM">${lancCardsHTML(ls,ativo)}</div>
    <div id="lancFootM">${(ativo&&ls.length)?`<div style="display:flex;justify-content:space-between;padding:10px 4px;border-top:2px solid var(--navy);font-weight:700"><span>Total filtrado</span><span style="color:${filtTot>=0?'var(--green)':'var(--red)'}">${fmtBRL(filtTot)}</span></div>`:''}</div>`;}
function lancRowsHTML(ls,ativo){return ls.length?ls.map(l=>{const rec=grupoTipo(l.grupo)==='receita';const auto=l.autoTaxa;return `<tr${auto?' style="background:var(--bg)"':''}>
      <td>${fmtDataBR(l.data)}</td><td>${esc(l.grupo)}</td><td>${esc(l.sub||'—')}${auto?' <span style="font-size:9.5px;color:var(--soft);border:1px solid var(--line);border-radius:5px;padding:0 4px;letter-spacing:.3px">AUTO</span>':''}</td><td>${esc(l.descricao||'—')}${notaGratisTag(l)}${l.conc?` <span class="tag tag-green" style="font-size:9px;padding:0 5px;letter-spacing:.3px" title="Conciliado com o extrato do banco (${fmtDataBR(l.conc.data||'')})">✓ BANCO</span>`:''}${!l.conc&&typeof concPartesDe==='function'&&concPartesDe(l).length?(concAberta(l)?` <span class="tag tag-amber" style="font-size:9px;padding:0 5px;letter-spacing:.3px" title="Casada com ${concPartesDe(l).length} linha(s) do banco: ${fmtBRL(concPartesSoma(l))} de ${fmtBRL(concEsperado(l))}. Resta ${fmtBRL(concRestante(l))}.">BANCO EM PARTE</span>`:` <span class="tag tag-green" style="font-size:9px;padding:0 5px;letter-spacing:.3px" title="Conciliada com ${concPartesDe(l).length} linha(s) do extrato do banco">✓ BANCO</span>`):''}${l.pagtoPendente?` <span class="tag tag-gold" style="font-size:9px;padding:0 5px;letter-spacing:.3px" title="Lançada pelo fiscal; o financeiro ainda vai definir forma e vencimentos">⏳ AGUARDA PAGTO</span>`:''}${l.obs||l.obsPagto?` <span title="${esc([l.obs,l.obsPagto].filter(Boolean).join(' · '))}" style="cursor:help">📝</span>`:''}</td><td style="white-space:nowrap">${l.nfe?esc(l.nfe):'<span style="color:var(--soft)">—</span>'}</td><td style="color:var(--soft)">${esc(l.fornecedor||'—')}</td><td style="color:var(--soft)">${esc(l.forma||'—')}</td>
      <td class="num" style="color:${rec?'var(--green)':'var(--red)'};font-weight:600;white-space:nowrap">${rec?'+':'−'} ${fmtBRL(l.valor)}</td>
      <td class="num">${auto?`<span style="font-size:10.5px;color:var(--soft)" title="Taxa calculada automaticamente sobre o recebível. Ajuste o % em Parâmetros.">automático</span>`:`<div style="display:inline-flex;gap:6px"><button class="icon-btn" title="Editar" onclick="editLancamento('${l.id}')">${icoEdit}</button>${nfKey(l.nfe)?`<button class="icon-btn" title="Editar a nota inteira (todos os itens da NF ${esc(l.nfe)})" style="width:auto;padding:0 6px;font-size:10px;font-weight:700;letter-spacing:.3px" onclick="editNota('${l.id}')">NF</button>`:''}<button class="icon-btn" title="Excluir" style="color:var(--red)" onclick="delLancamento('${l.id}')">${icoX}</button></div>`}</td></tr>`;}).join(''):`<tr><td colspan="9" style="color:var(--soft);text-align:center;padding:14px">${ativo?'Nenhum lançamento com esse filtro.':'Nenhum lançamento neste mês. Use o formulário acima.'}</td></tr>`;}
function lancFootHTML(ls,ativo,filtTot){return ativo&&ls.length?`<tr><td colspan="7" style="text-align:right;font-weight:600;border-top:2px solid var(--navy)">Total filtrado</td><td class="num" style="font-weight:700;color:${filtTot>=0?'var(--green)':'var(--red)'};border-top:2px solid var(--navy)">${fmtBRL(filtTot)}</td><td style="border-top:2px solid var(--navy)"></td></tr>`:'';}
function lancRefreshTabela(){
  const tb=$('#lancTbody'); if(!tb){const ae=document.activeElement;const ff=(ae&&ae.dataset&&ae.dataset.ff)||'';viewFinanceiro();if(ff){const el=document.querySelector('[data-ff="'+ff+'"]');if(el){el.focus();try{if(el.setSelectionRange)el.setSelectionRange(el.value.length,el.value.length);}catch(e){}}}return;}
  const {ls,ativo,filtTot}=lancFiltrados(curYM());
  tb.innerHTML=lancRowsHTML(ls,ativo);
  const tm=$('#lancTbodyM'); if(tm)tm.innerHTML=lancCardsHTML(ls,ativo);
  const fm=$('#lancFootM'); if(fm)fm.innerHTML=(ativo&&ls.length)?`<div style="display:flex;justify-content:space-between;padding:10px 4px;border-top:2px solid var(--navy);font-weight:700"><span>Total filtrado</span><span style="color:${filtTot>=0?'var(--green)':'var(--red)'}">${fmtBRL(filtTot)}</span></div>`:'';
  const inf=$('#lancInfo'); if(inf)inf.innerHTML=lancInfoHTML(ls,ativo);
  finBarraSinc();
  const ft=$('#lancFoot'); if(ft)ft.innerHTML=lancFootHTML(ls,ativo,filtTot);
  const vn=$('#lancLatVer'); if(vn)vn.textContent=lancVerTxt(ls.length);
  lancPaginar(ls.length);
}
/* padrão de página (#483, nucleo/10): a lista tem todas as linhas filtradas; a paginação só esconde as de fora. Filtro ou período novo volta à página 1. */
let LANC_PG_SIG='';
function lancPaginar(total){const sig=JSON.stringify(lancFiltro)+'|'+(finRangeAtivo()?finDe+'~'+finAte:curYM());if(sig!==LANC_PG_SIG){LANC_PG_SIG=sig;pgPagInicio('lanc');}
  pgPaginar('lanc',total,{alvos:['#lancTbody','#lancTbodyM'],nav:'#lancPag'});}
function lancVerTxt(n){return n===1?'Ver 1 lançamento':'Ver '+fmtN(n)+' lançamentos';}
function lancTotaisPeriodo(){return dreLancIntervalo(finDe,finAte);} /* #374: mesma regra do DRE (contas em aberto + taxa calculada) */
/* Lançamentos em duas sub-abas (12/11/2026): "Novo Lançamento" (lançar, importar e as notas que chegam da Sefaz) e
   "Lançamentos Realizados" (período, totais, filtros e a lista). Quem não pode lançar (sem fin_nota) vê só a lista. */
function lancAbaAtual(){return (podeFinNota()&&lancAba!=='feitos')?'novo':'feitos';}
function lancAbaNovas(){return (nfeAtivo()&&NFE_CACHE)?NFE_CACHE.filter(x=>x.status==='nova').length:0;}
function lancAbaBadge(){const s=$('#lancAbaN');if(!s)return;const n=lancAbaNovas();s.textContent=n||'';s.style.display=n?'inline-block':'none';s.title=n?n+' nota(s) da Sefaz para revisar':'';}
async function lancAbaContar(){if(!nfeAtivo()||NFE_CACHE||window._lancCont)return;window._lancCont=1;   // na aba Realizados a caixa da Sefaz não é desenhada: busca só para o contador
  try{const r=await nfeFn({acao:'lista',orgId:nfeOrg(),limite:120});if(r.data&&r.data.ok){NFE_CACHE=r.data.notas||[];nfeNavBadge();}}catch(e){}window._lancCont=0;}
function lancAbasHTML(){if(!podeFinNota())return '';const a=lancAbaAtual();const n=lancAbaNovas();
  return subabasHTML([['novo','Novo Lançamento',{pos:`<span id="lancAbaN" title="${n?n+' nota(s) da Sefaz para revisar':''}" style="display:${n?'inline-block':'none'};margin-left:7px;background:var(--gold);color:#fff;border-radius:10px;padding:0 6px;font-size:10.5px;line-height:17px;font-weight:700;vertical-align:1px">${n||''}</span>`}],['feitos','Lançamentos Realizados']],a,k=>`lancAba='${k}';viewFinanceiro()`,{cls:'lanc-abas',rot:'Lançamentos'});}
function finLancamentos(){return lancAbasHTML()+(lancAbaAtual()==='novo'?finLancNovo():finLancFeitos());}
function finLancNovo(){const ym=curYM();const n=lancMes(ym).length;
  return `<div class="card card-pad" style="max-width:1180px">
    <div class="section-head"><div><div class="ttl">Novo Lançamento</div><div class="desc">Receitas e despesas, alimentam o DRE, o Fluxo de Caixa e o Dashboard</div></div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:8px">
      <button class="btn btn-primary" style="min-height:52px;justify-content:center;font-size:14.5px" onclick="lancarModal()">${icoPlus} Lançar nota, despesa ou receita</button>
      <label class="btn btn-ghost" style="min-height:52px;justify-content:center;cursor:pointer" title="XML (mais preciso) ou PDF do DANFE">🧾 Importar NF-e (XML ou PDF)<input type="file" accept=".xml,.pdf" style="display:none" onchange="importarNFe(this)"></label>
      <label class="btn btn-ghost" style="min-height:52px;justify-content:center;cursor:pointer">⬆ Importar planilha<input type="file" accept=".csv,.xlsx,.xls" style="display:none" onchange="importarLancamentos(this)"></label>
    </div>
    <div style="font-size:12px;color:var(--soft);margin-bottom:16px">Em Lançar você digita os itens ou envia a foto da nota para o Flow preencher. Para a planilha, <a onclick="modeloLancModal()" style="color:var(--navy);font-weight:600;cursor:pointer">baixe o modelo</a>.</div>
    ${nfeInboxHTML()}
    <div style="font-size:12.5px;color:var(--soft);padding-top:4px">${n} lançamento(s) em ${esc(ymLabel(ym))}. <a onclick="lancAba='feitos';viewFinanceiro()" style="color:var(--navy);font-weight:600;cursor:pointer;white-space:nowrap">Ver Lançamentos Realizados →</a></div>
  </div>`;}
function finLancFeitos(){
  const ym=curYM(); const d=finRangeAtivo()?lancTotaisPeriodo():dreLanc(ym);
  const fl=lancFiltro;
  const {ls,ativo,filtTot}=lancFiltrados(ym);
  const grupos=ordPt(Object.keys(DB.categorias));
  const formas=ordPt(DB.formasPagamento||[]);
  if(podeFinNota())setTimeout(lancAbaContar,60);
  const ind=[{rot:'Receitas',val:fmtBRL(d.recTot),cor:'var(--green)',sub:'lançadas no período'},{rot:'Despesas',val:fmtBRL(d.despTot),cor:'var(--red)',sub:'lançadas no período'},{rot:'Resultado',val:fmtBRL(d.resultado),cor:d.resultado>=0?'var(--green)':'var(--red)',sub:'receitas − despesas'}].filter(x=>finVeReceita()||x.rot==='Despesas');   // membro restrito: sem receita nem resultado
  /* padrão de página (#483): busca, Categoria e Forma presas no topo; os outros filtros na lateral direita (no celular, gaveta com todos) */
  const cel=pgCelular(),avanc=['data','sub','fornecedor','nf'],todos=['data','grupo','sub','fornecedor','nf','forma'];
  setTimeout(()=>{lancPaginar(ls.length);pgLatAplica();},0);
  const lat=pgLatHTML({id:'finFiltrosPainel',titulo:cel?'Filtros':'Filtros avançados',corpo:finFiltrosCamposHTML(cel?['grupo','forma','data','sub','fornecedor','nf']:avanc),
    rodape:`<a class="gp-link" onclick="lancLimparFiltro()" title="Tira todos os filtros. O período e a pesquisa ficam">Limpar filtros</a>${cel?`<button type="button" class="btn btn-primary" id="lancLatVer" onclick="pgLatAlterna(false)">${lancVerTxt(ls.length)}</button>`:''}`});
  return `${finIndHTML(ind,{extra:finPeriodoHTML(),recolhe:'lanc'})}${pgLayHTML(`<div class="card card-pad fin-tela" data-pg-topo style="max-width:1220px">
    <div class="section-head"><div><div class="ttl">Lançamentos Realizados</div><div class="desc">Receitas e despesas, alimentam o DRE, o Fluxo de Caixa e o Dashboard</div></div></div>
    ${datasAnoAviso()}
    ${finBarraHTML({busca:finBuscaDescHTML(ehMobile()?'Pesquisar…':'Pesquisar na descrição do lançamento…'),campos:todos,lateral:true,principais:cel?'':finPrincipaisHTML()})}
    <div id="lancInfo" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px">${lancInfoHTML(ls,ativo)}</div>
    ${ehMobile()?lancMobileHTML(ls,ativo,filtTot,fl,grupos):''}
    <div class="scroll-x mob-hide"><table><thead>
      <tr><th>Data</th><th>Categoria</th><th>Subcategoria</th><th>Descrição</th><th>NF nº</th><th>Fornecedor</th><th>Forma</th><th class="num">Valor</th><th></th></tr></thead>
    <tbody id="lancTbody">${lancRowsHTML(ls,ativo)}</tbody>
    <tfoot id="lancFoot">${lancFootHTML(ls,ativo,filtTot)}</tfoot></table></div>
    <nav class="pg-pag no-print" id="lancPag" aria-label="Paginação dos lançamentos"></nav>
  </div>`,lat)}`;
}
/* ----- Fluxo de Caixa ----- */
let fluxoJanela=90;
function fluxoSetJanela(n){fluxoJanela=parseInt(n)||90;viewFinanceiro();}
/* visão Dia · Semana · Mês (#51): só muda o agrupamento da tabela, nunca o cálculo. Lembrada no aparelho (flow_fluxo_visao);
   sem escolha, o computador abre em Dia (como antes) e o celular já abre por semana. Semana de segunda a domingo,
   a mesma do atalho "Esta semana" do período do Financeiro (finAtalho). */
const FLUXO_VISOES=[['dia','Dia'],['semana','Semana'],['mes','Mês'],['tri','Trimestre'],['sem','Semestre'],['ano','Ano']];
const FLUXO_ABERTOS=new Set();
function fluxoVisao(){let v='';try{v=localStorage.getItem('flow_fluxo_visao')||'';}catch(e){}return FLUXO_VISOES.some(([k])=>k===v)?v:(ehMobile()?'semana':'dia');}
function fluxoSetVisao(v){if(!FLUXO_VISOES.some(([k])=>k===v))return;try{localStorage.setItem('flow_fluxo_visao',v);}catch(e){}viewFinanceiro();}
function fluxoSemIni(iso){const d=new Date(iso+'T12:00:00');return diasSoma(iso,-((d.getDay()+6)%7));}
/* período do agrupamento (#316), o mesmo no Fluxo e no DRE: dia, semana (segunda a domingo), mês, trimestre, semestre e ano.
   Devolve a chave, o rótulo e os limites (de, ate); o dia anterior ao "de" cai sempre no período anterior. */
function agrPeriodo(iso,agr){const y=+iso.slice(0,4),m=+iso.slice(5,7),f2=n=>String(n).padStart(2,'0');
  const ult=(yy,mm)=>new Date(yy,mm,0).getDate();
  if(agr==='dia')return {agr,k:'d'+iso,rot:fmtDataBR(iso),de:iso,ate:iso};
  if(agr==='semana'){const ini=fluxoSemIni(iso),fim=diasSoma(ini,6);return {agr,k:'s'+ini,rot:fmtDataBR(ini).slice(0,5)+' a '+fmtDataBR(fim).slice(0,5),de:ini,ate:fim};}
  if(agr==='tri'){const q=Math.floor((m-1)/3),m0=q*3+1,m1=q*3+3;return {agr,k:'t'+y+'-'+(q+1),rot:(q+1)+'º tri/'+y,de:y+'-'+f2(m0)+'-01',ate:y+'-'+f2(m1)+'-'+f2(ult(y,m1))};}
  if(agr==='sem'){const h=m<=6?0:1,m0=h*6+1,m1=h*6+6;return {agr,k:'h'+y+'-'+(h+1),rot:(h+1)+'º sem/'+y,de:y+'-'+f2(m0)+'-01',ate:y+'-'+f2(m1)+'-'+f2(ult(y,m1))};}
  if(agr==='ano')return {agr,k:'a'+y,rot:''+y,de:y+'-01-01',ate:y+'-12-31'};
  const ym=iso.slice(0,7),n=mesNomeYM(ym);return {agr:'mes',k:'m'+ym,rot:n.charAt(0).toUpperCase()+n.slice(1),de:ym+'-01',ate:ym+'-'+f2(ult(y,m)),ym};}
function agrAnterior(p){return agrPeriodo(diasSoma(p.de,-1),p.agr);}
function agrProximo(p){return agrPeriodo(diasSoma(p.ate,1),p.agr);}
const AGR_ROT={dia:'Dia',semana:'Semana',mes:'Mês',tri:'Trimestre',sem:'Semestre',ano:'Ano'};
function fluxoGrupo(iso,visao){if(visao==='mes'||visao==='tri'||visao==='sem'||visao==='ano'){const p=agrPeriodo(iso,visao);return {k:p.k,rot:p.rot};}
  const ini=fluxoSemIni(iso),fim=diasSoma(ini,6);return {k:'s'+ini,rot:fmtDataBR(ini).slice(0,5)+' a '+fmtDataBR(fim)};}
function fluxoGrpToggle(btn){const tr=btn.closest('tr'),det=tr&&tr.nextElementSibling;if(!det)return;const on=!det.classList.contains('on');
  det.classList.toggle('on',on);btn.setAttribute('aria-expanded',on?'true':'false');
  const k=tr.getAttribute('data-fxg');if(on)FLUXO_ABERTOS.add(k);else FLUXO_ABERTOS.delete(k);}
/* visão em planilha (#145): colunas = períodos do "Ver por", linhas = saldo inicial, entradas e saídas por categoria e
   subcategoria, saldo do período e acumulado. Usa os MESMOS movs/accs da lista (liqDe, fora do caixa já tirado): é só outra
   leitura dos números. Só no computador (no celular fica a lista); a escolha fica no aparelho (flow_fluxo_modo).
   Cabeçalho e coluna de nomes fixos com position:sticky dentro da própria caixa com rolagem (.fxp-box); data-thf="nao" deixa a tabela fora de qualquer cabeçalho fixo global. */
const FLUXO_MODOS=[['lista','Lista'],['planilha','Planilha']];
const FLUXO_PL_ABERTOS=new Set();
function fluxoModo(){if(ehMobile())return 'lista';let v='';try{v=localStorage.getItem('flow_fluxo_modo')||'';}catch(e){}return v==='planilha'?'planilha':'lista';}
function fluxoSetModo(v){if(!FLUXO_MODOS.some(([k])=>k===v))return;try{localStorage.setItem('flow_fluxo_modo',v);}catch(e){}viewFinanceiro();}
function fluxoPlToggle(btn){const k=btn.getAttribute('data-k');if(FLUXO_PL_ABERTOS.has(k))FLUXO_PL_ABERTOS.delete(k);else FLUXO_PL_ABERTOS.add(k);plSincroniza();}
/* Linhas em mais de um nível (DRE: Prime cost › CMV › subcategoria): a linha aparece só com TODOS os grupos acima dela abertos.
   pai de cada grupo = data-k da linha do grupo (data-g). Vale para a tela e para o bloco de impressão. */
function plAberta(ln,L){const pai={};L.forEach(x=>{if(x.k)pai[x.k]=x.pai||'';});let k=ln.pai,n=0;while(k&&n++<9){if(!FLUXO_PL_ABERTOS.has(k))return false;k=pai[k];}return true;}
function plSincroniza(){document.querySelectorAll('#view .fxp-tab').forEach(t=>{const pai={};t.querySelectorAll('tr[data-g]').forEach(tr=>{pai[tr.getAttribute('data-g')]=tr.getAttribute('data-k')||'';});
  t.querySelectorAll('tr.fxp-sub').forEach(tr=>{let k=tr.getAttribute('data-k'),on=true,n=0;while(k&&n++<9){if(!FLUXO_PL_ABERTOS.has(k)){on=false;break;}k=pai[k];}tr.classList.toggle('on',on);});
  t.querySelectorAll('button.fx-tg').forEach(b=>b.setAttribute('aria-expanded',FLUXO_PL_ABERTOS.has(b.getAttribute('data-k'))?'true':'false'));});}
/* Recolher tudo / Expandir tudo da planilha (#489): mexe em todas as linhas recolhíveis que estão na tela (data-g), no mesmo conjunto
   do clique de cada uma. Serve a DRE e o Fluxo em planilha; devolve quantas mudaram de estado. */
function plTodas(fechar){let n=0;document.querySelectorAll('#view .fxp-box .fxp-tab tr[data-g]').forEach(tr=>{const k=tr.getAttribute('data-g'),on=!fechar;
  if(FLUXO_PL_ABERTOS.has(k)!==on)n++;if(on)FLUXO_PL_ABERTOS.add(k);else FLUXO_PL_ABERTOS.delete(k);});
  plSincroniza();return n;}
const FXP_POR_FOLHA=8;   // na impressão, a planilha sai em blocos de 8 períodos, cada um repetindo a coluna de nomes
/* tabela em planilha compartilhada (#316): Fluxo e DRE desenham pelo mesmo código. cols = [{k,cab,tit}], L = linhas
   {l,nome,v:{k:valor},tot,cls,k?,pai?,sinal?,bom?,a?:{k:valor para a A.H.},fmt?}. o={visao,rotNm,total} */
function plTabelaHTML(cols,L,o){const visao=o.visao;
  const num=(v,ln)=>{if(v==null||v==='')return '<span class="fxp-zero">—</span>';if(ln.fmt==='pct')return `<span style="color:${v>=0?'var(--green)':'var(--red)'}">${fmtPct(v)}</span>`;if(ln.sinal)return `<span style="color:${v>=0?'var(--green)':'var(--red)'}">${fmtN(v,2)}</span>`;return v?fmtN(v,2):'<span class="fxp-zero">—</span>';};
  const an=o.analise||(ahOn()?'ah':'nenhuma'),ah=an==='ah',ext=an!=='nenhuma';   // análise (#316, #488): o Fluxo só tem a A.H. (ahOn); a DRE manda a dela em o.analise (nenhuma · ah · av · meta)
  // A.H. % (#316): ao lado de cada período, contra a coluna anterior da planilha (a 1ª não tem anterior: "—")
  const ahCel=(ln,c)=>{if(ln.semAh)return '<td class="num fxp-ah"></td>';const i=cols.indexOf(c);return `<td class="num fxp-ah" data-fxp-ahc="${c.k}">${ahHTML(i>0?ahPct((ln.a||ln.v)[c.k],(ln.a||ln.v)[cols[i-1].k]):null,ln.bom)}</td>`;};
  const extCab={ah:['A.H. %','Variação contra o período anterior'],av:['A.V. %','Peso da linha na receita do período'],meta:['Dif. meta','Realizado menos a meta da régua PLL: pontos percentuais e reais']}[an]||['',''];
  const extCel=(ln,c)=>{if(an==='ah')return ahCel(ln,c);if(ln.semAh)return '<td class="num fxp-ah"></td>';
    if(an==='av')return `<td class="num fxp-ah" data-fxp-avc="${c.k}">${avHTML(avPct((ln.a||ln.v)[c.k],(o.rec||{})[c.k]))}</td>`;
    return `<td class="num fxp-ah fxp-meta" data-fxp-metac="${c.k}">${dreMetaHTML(ln.meta?ln.meta[c.k]:null)}</td>`;};
  const tabela=(cs,comTotal,tela)=>`<table class="fxp-tab" data-ord="nao" data-thf="nao" data-fxp-visao="${visao}"${ah?' data-fxp-ah="1"':''}${ext?` data-fxp-an="${an}"`:''}><thead><tr><th class="fxp-nm">${o.rotNm||'Valores em R$'}</th>${cs.map(c=>`<th class="num" data-fxp-col="${c.k}" title="${esc(c.tit)}">${c.cab}</th>${ext?`<th class="num fxp-ah${an==='meta'?' fxp-meta':''}" title="${extCab[1]}">${extCab[0]}</th>`:''}`).join('')}${comTotal?'<th class="num fxp-totc">Total</th>':''}</tr></thead>
    <tbody>${L.map(ln=>{const aberto=ln.pai&&plAberta(ln,L);
      const nome=ln.k&&tela?`<div class="fx-per"><button type="button" class="fx-tg" data-k="${esc(ln.k)}" aria-expanded="${FLUXO_PL_ABERTOS.has(ln.k)}" aria-label="Ver as subcategorias de ${esc(ln.nome)}" title="Ver as subcategorias" onclick="fluxoPlToggle(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button><span>${esc(ln.nome)}</span></div>`:esc(ln.nome);
      return `<tr class="${ln.cls}${aberto?' on':''}" data-fxp-l="${ln.l}"${ln.pai?` data-k="${esc(ln.pai)}"`:''}${ln.k?` data-g="${esc(ln.k)}"`:''}><td class="fxp-nm">${nome}</td>${cs.map(c=>`<td class="num">${num(ln.v[c.k],ln)}</td>${ext?extCel(ln,c):''}`).join('')}${comTotal?`<td class="num fxp-totc">${num(ln.tot,ln)}</td>`:''}</tr>`;}).join('')}</tbody></table>`;
  const porFolha=an==='meta'?4:ext?5:FXP_POR_FOLHA,blocos=[];for(let i=0;i<cols.length;i+=porFolha)blocos.push(cols.slice(i,i+porFolha));
  return `${o.tela?sanfonaAcoesHTML(o.tela,plTodas):''}<div class="fxp-box no-print">${tabela(cols,true,true)}</div>
    <div class="print-only fxp-pr">${blocos.map((b,i)=>tabela(b,i===blocos.length-1,false)).join('')}</div>`;}
function fluxoPlanilhaHTML(movs,accs,acc0,visao){
  if(!movs.length)return `<div style="color:var(--soft);text-align:center;padding:14px">Nada previsto no período.</div>`;
  const cols=[],porK={},arv={ent:{},sai:{}};
  movs.forEach((x,i)=>{
    let g;if(visao==='dia'){const dd=fmtDataBR(x.data);g={k:'d'+x.data,cab:`<span class="fxp-sem">${['dom','seg','ter','qua','qui','sex','sáb'][new Date(x.data+'T12:00:00').getDay()]}</span>${dd.slice(0,5)}`,tit:dd};}
    else if(visao==='semana'){const ini=fluxoSemIni(x.data),fim=diasSoma(ini,6);g={k:'s'+ini,cab:`${fmtDataBR(ini).slice(0,5)}<br>a ${fmtDataBR(fim).slice(0,5)}`,tit:fmtDataBR(ini)+' a '+fmtDataBR(fim)};}
    else{const fg=fluxoGrupo(x.data,visao);g={k:fg.k,cab:esc(fg.rot),tit:fg.rot};}
    let c=porK[g.k];if(!c){c=porK[g.k]={k:g.k,cab:g.cab,tit:g.tit,ini:i?accs[i-1]:acc0,ent:0,sai:0,acc:0,n:0};cols.push(c);}
    const rec=grupoTipo(x.lanc.grupo)==='receita';if(rec)c.ent+=x.valor;else c.sai+=x.valor;c.acc=accs[i];c.n++;
    const t=rec?'ent':'sai',gn=x.lanc.grupo||'(sem categoria)',sn=x.lanc.sub||'(sem subcategoria)';
    const G=arv[t][gn]||(arv[t][gn]={v:{},subs:{}});G.v[g.k]=(G.v[g.k]||0)+x.valor;
    const S=G.subs[sn]||(G.subs[sn]={});S[g.k]=(S[g.k]||0)+x.valor;});
  const r2=v=>+(+v||0).toFixed(2);
  const soma=o=>r2(cols.reduce((s,c)=>s+(o[c.k]||0),0));
  const mapa=f=>Object.fromEntries(cols.map(c=>[c.k,r2(f(c))]));
  const mapaN=f=>Object.fromEntries(cols.map(c=>{const v=f(c);return [c.k,v==null?null:r2(v)];}));   // #492: antes da data do saldo, "—"

  // linhas: l = papel (para o smoke), v = valor por coluna, tot = coluna Total, k = categoria recolhível, pai = categoria da subcategoria
  const L=[];
  const vIni=mapaN(c=>c.ini),vEnt=mapa(c=>c.ent),vSai=mapa(c=>c.sai),vSal=mapa(c=>c.ent-c.sai),vAcc=mapaN(c=>c.acc);
  L.push({l:'ini',nome:'Saldo inicial',v:vIni,tot:vIni[cols[0].k],cls:'fxp-saldo',sinal:1,bom:1});
  for(const [t,rot] of [['ent','Entradas'],['sai','Saídas']]){
    const vt=t==='ent'?vEnt:vSai;
    L.push({l:t,nome:rot,v:vt,tot:soma(vt),cls:'fxp-tipo fxp-'+t,bom:t==='ent'?1:-1});
    ordPt(Object.keys(arv[t])).forEach(gn=>{const G=arv[t][gn],k=t+'|'+gn;
      L.push({l:t+'-g',nome:gn,v:mapa(c=>G.v[c.k]||0),tot:soma(G.v),cls:'fxp-grp',k,bom:t==='ent'?1:-1});
      ordPt(Object.keys(G.subs)).forEach(sn=>L.push({l:t+'-s',nome:sn,v:mapa(c=>G.subs[sn][c.k]||0),tot:soma(G.subs[sn]),cls:'fxp-sub',pai:k,bom:t==='ent'?1:-1}));});}
  L.push({l:'sal',nome:'Saldo do período',v:vSal,tot:r2(soma(vEnt)-soma(vSai)),cls:'fxp-saldo fxp-sep',sinal:1,bom:1});
  L.push({l:'acc',nome:'Saldo acumulado',v:vAcc,tot:vAcc[cols[cols.length-1].k],cls:'fxp-saldo fxp-fim',sinal:1,bom:1});
  return plTabelaHTML(cols,L,{visao,tela:'fluxo-planilha'});}
/* #464: os avisos do Fluxo de Caixa saíram do miolo da página (empurravam a tabela) e vão para a região de avisos (#toastRoot).
   Cada um tem título que diz o assunto sozinho, ação e X que lembra por aparelho (a chave leva quantidade e total: mudou, volta).
   FX_AV guarda o que vale agora, para o aviso sumir quando a pendência acaba ou a pessoa sai da aba. Na folha impressa os mesmos
   textos saem como linhas (print-only), porque a região de avisos não imprime. */
let FX_AV={};
function fluxoAvVale(k){return current==='financeiro'&&finTab==='fluxo'&&!!FX_AV[k];}
function fluxoAvisos(d){const pl=(n,um,mais)=>n+' '+(n===1?um:mais),pr=[];
  const vT=+d.vencidas.reduce((s,x)=>s+x.valor,0).toFixed(2),sT=+d.semData.reduce((s,x)=>s+x.valor,0).toFixed(2);
  const vR=d.vencidas.filter(x=>grupoTipo(x.lanc.grupo)==='receita').length,vP=d.vencidas.length-vR;
  FX_AV={saldoData:!!d.semDataSaldo,saldo:!d.abertura,neg:!!d.furou,venc:d.vencidas.length,semData:d.semData.length};
  /* ordem: do menos ao mais urgente. A pilha mostra os últimos e recolhe os primeiros na etiqueta "+N avisos" */
  if(d.semDataSaldo){const t='Saldo inicial sem data',x='O acumulado pode incluir movimentos que já estão no saldo do banco. Informe a data do saldo de cada conta em Parâmetros › Contas bancárias.';pr.push(t+'. '+x);
    avisoDaTela({id:'avFxSaldoData',classe:'fx-av fx-saldodata-aviso',tipo:'atencao',fixo:true,titulo:t,texto:x,acoes:[{rotulo:'Informar data',primaria:true,fn:()=>prmIr('contas')}],ignorar:'aparelho',chave:'fxSaldoData',vale:()=>fluxoAvVale('saldoData')});}
  if(!d.abertura){const t='Fluxo de Caixa sem saldo inicial',x='Sem o saldo das contas o acumulado não representa o seu caixa real. Informe o saldo em Parâmetros › Contas bancárias.';pr.push(t+'. '+x);
    avisoDaTela({id:'avFxSaldo',classe:'fx-av fx-saldo-aviso',tipo:'atencao',fixo:true,titulo:t,texto:x,acoes:[{rotulo:'Informar saldo',primaria:true,fn:()=>prmIr('contas')}],ignorar:'aparelho',chave:'fxSaldo',vale:()=>fluxoAvVale('saldo')});}
  if(d.semData.length){const ls=[...new Map(d.semData.map(x=>[x.lanc.id,x.lanc])).values()];
    const t=pl(d.semData.length,'parcela','parcelas')+' sem data de vencimento · '+fmtBRL(sT),x='Estão contadas como pendentes na data do lançamento. Informe o vencimento de cada parcela na nota e salve.'+(ls.length>3?' E mais '+(ls.length-3)+': use o selo "sem data" de cada linha.':'');pr.push(t+'. '+x);
    avisoDaTela({id:'avFxSemData',classe:'fx-av fx-semdata-aviso',tipo:'atencao',fixo:true,titulo:t,texto:x,
      acoes:ls.slice(0,3).map((l,i)=>({rotulo:(semDataPodeNota(l)?'Informar vencimento':'Ver a nota')+(ls.length>1?' · '+liqNome(l):''),primaria:i===0,fn:()=>semDataAbrir(l.id)})),
      ignorar:'aparelho',chave:'fxSemData:'+d.semData.length+':'+sT,vale:()=>fluxoAvVale('semData')});}
  if(d.vencidas.length){const t=pl(d.vencidas.length,'movimento vencido','movimentos vencidos')+' sem baixa · '+fmtBRL(vT),x='Já venceram e continuam sem baixa. Dê baixa para o saldo ficar certo.';pr.push(t+'. '+x);
    const ac=vP&&vR?[{rotulo:'Dar baixa a pagar ('+vP+')',primaria:true,fn:()=>finVerAtrasadas('pagar')},{rotulo:'A receber ('+vR+')',fn:()=>finVerAtrasadas('receber')}]:[{rotulo:'Dar baixa',primaria:true,fn:()=>finVerAtrasadas(vR?'receber':'pagar')}];
    avisoDaTela({id:'avFxVenc',classe:'fx-av fx-venc-aviso',tipo:'atencao',fixo:true,titulo:t,texto:x,acoes:ac,ignorar:'aparelho',chave:'fxVenc:'+d.vencidas.length+':'+vT,vale:()=>fluxoAvVale('venc')});}
  if(d.furou){const t='Caixa negativo em '+fmtDataBR(d.menor.d)+': '+fmtBRL(d.menor.v),x='Antecipe recebíveis, renegocie um vencimento ou segure uma compra.';pr.push(t+'. '+x);
    avisoDaTela({id:'avFxNeg',classe:'fx-av fx-neg-aviso',tipo:'erro',fixo:true,titulo:t,texto:x,ignorar:'sessao',chave:'fxNeg:'+d.menor.d+':'+d.menor.v,vale:()=>fluxoAvVale('neg')});}
  return pr.length?`<div class="print-only fx-avisos-pr" style="font-size:11px;margin-bottom:8px">${pr.map(t=>`<div>⚠ ${esc(t)}</div>`).join('')}</div>`:'';}
function finFluxo(){
  const hoje=hojeISO();const rng=finRangeAtivo();const ate=rng?finAte:diasSoma(hoje,fluxoJanela);
  const abertura=saldoContas();
  const saldoHoje=saldoEm(hoje);
  const ym=curYM(), ini=rng?finDe:((ym+'-01')<hoje?(ym+'-01'):hoje);
  // tudo em aberto ate a janela (inclusive vencido de antes, que ainda vai sair do caixa)
  // + o que ja teve baixa dentro do periodo exibido
  const movs=liqTodas().filter(x=>x.data&&(x.semData&&!x.pago||x.data<=ate&&(rng?x.data>=ini:(!x.pago||x.data>=ini)))&&finFiltroOk(x.lanc))   // parcela sem data pendente aparece sempre, fora da janela também (#279)
    .sort((a,b)=>(a.data||'').localeCompare(b.data||'')
      || ((grupoTipo(b.lanc.grupo)==='receita')-(grupoTipo(a.lanc.grupo)==='receita')));  // entradas antes das saídas no mesmo dia
  // acumulado parte do saldo real na véspera do primeiro movimento
  const corte=saldoCorte(),semDataSaldo=saldoInicialSemData();   // #492: com todas as contas datadas, o caixa só fecha a partir do corte
  const acc0=movs.length?saldoEm(diasSoma(movs[0].data,-1)):saldoHoje;let acc=acc0,pend=0;
  let menor=acc==null?{v:Infinity,d:hoje}:{v:acc,d:movs.length?movs[0].data:hoje};
  // saldo acumulado depois de cada movimento: o mesmo nas três visões. Até o corte da data do saldo: null (mostra "—");
  // o que ainda está em aberto e vence até o corte (pend) continua a sair do caixa e entra na conta quando ela começa
  const accs=movs.map(x=>{const s=(grupoTipo(x.lanc.grupo)==='receita'?1:-1)*x.valor;
    if(acc==null){if(corte&&x.data<=corte){if(!x.pago)pend=+(pend+s).toFixed(2);return null;}acc=+(saldoEm(diasSoma(x.data,-1))+pend).toFixed(2);}
    acc=+(acc+s).toFixed(2);if(acc<menor.v)menor={v:acc,d:x.data};return acc;});
  const fxAcc=v=>v==null?'—':fmtBRL(v),fxAccCor=v=>v==null?'var(--soft)':v>=0?'var(--green)':'var(--red)';
  let diaAnt='';
  const linhaHTML=(x,i)=>{
    const l=x.lanc, rec=grupoTipo(l.grupo)==='receita';
    const acc=accs[i];
    const prev=!x.pago, atras=prev&&!x.semData&&x.data<hoje;
    const nParc=(l.liquidacoes||[]).length;
    // linha 2: tudo que ajuda a reconhecer o lançamento
    const info=[l.grupo?esc(l.grupo)+(l.sub?' · '+esc(l.sub):''):'',
                l.fornecedor?'🏢 '+esc(l.fornecedor):'',
                l.nfe?'NF '+esc(l.nfe):'',
                nParc>1?('parcela '+(x.idx!=null?x.idx+1:1)+'/'+nParc):'',
                l.forma?esc(l.forma):''].filter(Boolean).join(' · ');
    const novoDia=x.data!==diaAnt; diaAnt=x.data;
    return `<tr${prev?' style="background:var(--bg)"':''}>
      <td style="white-space:nowrap;vertical-align:top;padding-top:11px" data-ord-v="${esc(x.data||'')}">${novoDia?fmtDataBR(x.data):`<span class="fx-dia-rep" data-dia="${x.data?fmtDataBR(x.data):''}" style="color:var(--soft)">·</span>`}
        ${x.semData?`<div class="fx-semdata" style="font-size:10px;color:var(--red);font-weight:700"><a href="#" onclick="semDataAbrir('${esc(x.lanc.id)}');return false" style="color:inherit" title="Esta parcela está sem data de vencimento. Clique para informar a data na nota.">⚠ sem data · informar</a></div>`:atras?'<div style="font-size:10px;color:var(--red);font-weight:700">⚠ vencida</div>':(prev&&novoDia?'<div style="font-size:10px;color:var(--soft)">previsto</div>':'')}</td>
      <td style="min-width:180px">
        <div style="font-size:13px;font-weight:500">${esc(l.descricao||'(sem descrição)')}</div>
        ${info?`<div style="font-size:11px;color:var(--soft);margin-top:2px">${info}</div>`:''}</td>
      <td class="num" style="color:var(--green);white-space:nowrap">${rec?fmtBRL(x.valor):'—'}</td>
      <td class="num" style="color:var(--red);white-space:nowrap">${rec?'—':fmtBRL(x.valor)}</td>
      <td class="num" style="font-weight:700;white-space:nowrap;color:${fxAccCor(acc)}">${fxAcc(acc)}</td>
      <td class="num" style="white-space:nowrap">${prev?`<button class="icon-btn" onclick="liqTogglePago('${l.id}',${x.idx})" title="Marcar como ${rec?'recebido':'pago'}" style="width:auto;padding:0 9px;font-size:11px">○ baixar</button>`:`<span class="tag tag-green" style="font-size:9px">✓ baixado</span>`}</td>
    </tr>`;};
  const rows=movs.map(linhaHTML).join('');
  // versão celular: cartões em vez de tabela
  const cartaoHTML=(x,i)=>{const l=x.lanc, rec=grupoTipo(l.grupo)==='receita';
    const accM=accs[i];
    const prev=!x.pago, atras=prev&&!x.semData&&x.data<hoje;const nParc=(l.liquidacoes||[]).length;
    const info=[l.grupo?esc(l.grupo)+(l.sub?' · '+esc(l.sub):''):'',l.fornecedor?esc(l.fornecedor):'',l.nfe?'NF '+esc(l.nfe):'',nParc>1?('parcela '+(x.idx+1)+'/'+nParc):''].filter(Boolean).join(' · ');
    return `<div style="border:1px solid ${atras||x.semData?'var(--red)':'var(--line)'};border-radius:12px;padding:11px 12px;margin-bottom:8px;${prev?'background:var(--bg)':''}">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
        <div style="font-size:12px;color:${atras||x.semData?'var(--red)':'var(--soft)'};font-weight:${atras||x.semData?'700':'500'}">${x.semData?`<a href="#" class="fx-semdata" onclick="semDataAbrir('${esc(x.lanc.id)}');return false" style="color:inherit">⚠ sem data de vencimento · informar</a> · `:atras?'⚠ vencida · ':(prev?'previsto · ':'')}${fmtDataBR(x.data)}</div>
        <div style="font-size:15px;font-weight:700;color:${rec?'var(--green)':'var(--red)'}">${rec?'+':'−'} ${fmtBRL(x.valor)}</div></div>
      <div style="font-size:14px;font-weight:600;margin-top:3px">${esc(l.descricao||'(sem descrição)')}</div>
      ${info?`<div style="font-size:11.5px;color:var(--soft);margin-top:2px">${info}</div>`:''}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px">
        <div style="font-size:12px;color:var(--muted)">Saldo após: <b style="color:${fxAccCor(accM)}">${fxAcc(accM)}</b></div>
        ${prev?`<button class="btn btn-ghost btn-sm" onclick="liqTogglePago('${l.id}',${x.idx})">○ Dar baixa</button>`:`<span class="tag tag-green">✓ baixado</span>`}
      </div></div>`;};
  const visao=fluxoVisao(),mob=ehMobile();
  const cards=visao==='dia'&&mob?movs.map(cartaoHTML).join(''):'';
  const cabDia=`<thead><tr><th style="min-width:96px">Dia</th><th>Lançamento</th><th class="num">Entrada</th><th class="num">Saída</th><th class="num">Acumulado</th><th class="num">Situação</th></tr></thead>`;
  // Semana/Mês: uma linha por grupo (entradas, saídas, saldo do período e o acumulado no fim do grupo); ▸ abre os movimentos
  let grupos='';
  if(visao!=='dia'&&movs.length){const gs=[];movs.forEach((x,i)=>{const g=fluxoGrupo(x.data,visao);let u=gs[gs.length-1];
      if(!u||u.k!==g.k){u={k:g.k,rot:g.rot,ent:0,sai:0,its:[],prev:0,venc:0};gs.push(u);}
      const rec=grupoTipo(x.lanc.grupo)==='receita';if(rec)u.ent+=x.valor;else u.sai+=x.valor;u.acc=accs[i];u.its.push(i);
      if(!x.pago){u.prev++;if(x.data<hoje)u.venc++;}});
    const totE=+gs.reduce((s,g)=>s+g.ent,0).toFixed(2),totS=+gs.reduce((s,g)=>s+g.sai,0).toFixed(2);
    const cor=v=>v==null?'var(--soft)':v>=0?'var(--green)':'var(--red)';
    const ahOnG=ahOn();   // A.H. % (#316): cada linha contra a anterior da lista (a 1ª: "—")
    const ahTd=(a,b,bom)=>ahOnG?`<td class="num" style="white-space:nowrap">${ahHTML(ahPct(a,b),bom)}</td>`:'';
    grupos=gs.map((g,gi)=>{const ent=+g.ent.toFixed(2),sai=+g.sai.toFixed(2),sal=+(ent-sai).toFixed(2),on=FLUXO_ABERTOS.has(g.k),n=g.its.length;
      diaAnt='';
      const det=mob?g.its.map(i=>cartaoHTML(movs[i],i)).join('')
        :`<table class="fx-sub" data-ord="nao">${cabDia}<tbody>${g.its.map(i=>linhaHTML(movs[i],i)).join('')}</tbody></table>`;
      return `<tr class="fx-grp" data-fxg="${g.k}"${g.prev===n?' style="background:var(--bg)"':''}>
        <td style="white-space:nowrap"><div class="fx-per"><button type="button" class="fx-tg" aria-expanded="${on}" aria-label="Ver os movimentos de ${esc(g.rot)}" title="Ver os movimentos" onclick="fluxoGrpToggle(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button><div><div style="font-weight:600">${esc(g.rot)}</div><div class="fx-n">${n} movimento${n>1?'s':''}${g.prev?' · '+g.prev+' previsto'+(g.prev>1?'s':''):''}${g.venc?' · <span style="color:var(--red);font-weight:700">⚠ '+g.venc+' vencido'+(g.venc>1?'s':'')+'</span>':''}</div></div></div></td>
        <td class="num" style="color:var(--green);white-space:nowrap">${ent?fmtBRL(ent):'—'}</td>${ahTd(ent,gi?+gs[gi-1].ent.toFixed(2):null,1)}
        <td class="num" style="color:var(--red);white-space:nowrap">${sai?fmtBRL(sai):'—'}</td>${ahTd(sai,gi?+gs[gi-1].sai.toFixed(2):null,-1)}
        <td class="num" style="white-space:nowrap;color:${cor(sal)}">${fmtBRL(sal)}</td>${ahTd(sal,gi?+(gs[gi-1].ent-gs[gi-1].sai).toFixed(2):null,1)}
        <td class="num" style="font-weight:700;white-space:nowrap;color:${cor(g.acc)}">${fxAcc(g.acc)}</td></tr>
      <tr class="fx-det${on?' on':''}"><td colspan="${ahOnG?8:5}">${det}</td></tr>`;}).join('')
      +`</tbody><tfoot><tr class="total fx-tot"><td style="font-weight:700">Total do período</td>
        <td class="num" style="color:var(--green);font-weight:700;white-space:nowrap">${fmtBRL(totE)}</td>${ahOnG?'<td></td>':''}
        <td class="num" style="color:var(--red);font-weight:700;white-space:nowrap">${fmtBRL(totS)}</td>${ahOnG?'<td></td>':''}
        <td class="num" style="font-weight:700;white-space:nowrap;color:${cor(totE-totS)}">${fmtBRL(+(totE-totS).toFixed(2))}</td>${ahOnG?'<td></td>':''}
        <td class="num" style="font-weight:700;white-space:nowrap;color:${cor(accs[accs.length-1])}">${fxAcc(accs[accs.length-1])}</td></tr></tfoot>`;}
  const ah1=ahOn()&&visao!=='dia';   // na lista por dia não há período para comparar
  const visaoRot={dia:'por dia',semana:'por semana (segunda a domingo)',mes:'por mês',tri:'por trimestre',sem:'por semestre',ano:'por ano'}[visao];
  const modo=fluxoModo(),graf=grafVista('fluxo')==='grafico';   // sub-aba Gráfico (#318): troca só a tabela pelo gráfico
  const barra=`<div class="fx-bar"><span class="fx-rot">Ver por</span><div class="pill-filter fx-visao" role="group" aria-label="Ver o fluxo por">${FLUXO_VISOES.map(([k,l])=>`<button type="button" data-fxv="${k}" class="${visao===k?'on':''}" aria-pressed="${visao===k}" onclick="fluxoSetVisao('${k}')">${l}</button>`).join('')}</div>${mob||graf?'':`<span class="fx-rot fxp-rot no-print">Mostrar em</span><div class="pill-filter fxp-modo" role="group" aria-label="Mostrar o fluxo em">${FLUXO_MODOS.map(([k,l])=>`<button type="button" data-fxm="${k}" class="${modo===k?'on':''}" aria-pressed="${modo===k}" onclick="fluxoSetModo('${k}')">${l}</button>`).join('')}</div>`}${!graf&&(modo==='planilha'||visao!=='dia')?`<span class="fx-rot fxp-rot no-print">Análise</span>${ahBtnHTML()}`:''}</div>
    <div class="print-only fx-visao-pr" style="font-size:11px;color:var(--soft);margin-bottom:6px">Visão ${visaoRot}${graf?' · em gráfico':modo==='planilha'?' · em planilha (períodos nas colunas)':''}${!graf&&ahOn()&&(modo==='planilha'||visao!=='dia')?' · com A.H. % contra o período anterior':''}</div>`;
  const vencidas=movs.filter(x=>!x.pago&&!x.semData&&x.data<hoje);
  const semData=movs.filter(x=>x.semData&&!x.pago);
  const futuros=movs.filter(x=>!x.pago);
  const aReceber=futuros.filter(x=>grupoTipo(x.lanc.grupo)==='receita').reduce((s,x)=>s+x.valor,0);
  const aPagar=futuros.filter(x=>grupoTipo(x.lanc.grupo)!=='receita').reduce((s,x)=>s+x.valor,0);
  const saldoFim=saldoHoje==null?null:+(saldoHoje+aReceber-aPagar).toFixed(2);
  const furou=menor.v<0;
  const larga=modo==='planilha'||graf;
  return grafSubabasHTML('fluxo')+finIndHTML([{rot:'Saldo hoje',val:fxAcc(saldoHoje),cor:fxAccCor(saldoHoje),sub:'nas contas'},{rot:'A receber',val:fmtBRL(aReceber),cor:'var(--green)',sub:'previsto, sem baixa'},{rot:'A pagar',val:fmtBRL(aPagar),cor:'var(--red)',sub:'previsto, sem baixa'},{rot:rng?'Saldo em '+fmtDataBR(finAte):'Saldo em '+fluxoJanela+' dias',val:fxAcc(saldoFim),cor:fxAccCor(saldoFim),sub:'hoje + receber − pagar'}],{extra:finPeriodoHTML('fluxo'),larga})+`<div class="card card-pad fin-tela" style="max-width:${larga?'none':'1220px'}">
    <div class="section-head"><div><div class="ttl">Fluxo de Caixa</div><div class="desc">Cada entrada e saída, na data em que o dinheiro se move. Diferente do DRE, que mostra quando o fato aconteceu.</div></div></div>
    ${fluxoAvisos({abertura,furou,menor,vencidas,semData,semDataSaldo})}
    ${corte&&accs.some(a=>a==null)?`<div class="fx-nota-corte" style="font-size:12px;color:var(--muted);margin:2px 0 10px">O saldo das contas só fecha a partir de <b>${fmtDataBR(corte)}</b>: antes disso o acumulado aparece como "—".</div>`:''}
    ${finBarraHTML({busca:finBuscaDescHTML(ehMobile()?'Pesquisar…':'Pesquisar na descrição do movimento…'),campos:['grupo','sub','fornecedor','nf','forma']})}
    ${barra}
    ${graf?fluxoGraficoHTML(movs,visao):modo==='planilha'?fluxoPlanilhaHTML(movs,accs,acc0,visao)
    :visao!=='dia'
      ?(grupos?`<div class="scroll-x"><table class="tc fx-tab" data-ord="nao" data-fx-visao="${visao}"><thead><tr><th>${AGR_ROT[visao]||'Período'}</th><th class="num">Entradas</th>${ah1?'<th class="num" title="Variação contra o período anterior">A.H. %</th>':''}<th class="num">Saídas</th>${ah1?'<th class="num" title="Variação contra o período anterior">A.H. %</th>':''}<th class="num">Saldo do período</th>${ah1?'<th class="num" title="Variação contra o período anterior">A.H. %</th>':''}<th class="num">Saldo acumulado</th></tr></thead>
    <tbody>${grupos}</table></div>`:`<div style="color:var(--soft);text-align:center;padding:14px">Nada previsto no período.</div>`)
    :ehMobile()
      ?(cards||`<div style="color:var(--soft);text-align:center;padding:14px">Nada previsto no período.</div>`)
      :`<div class="scroll-x"><table><thead><tr><th style="min-width:96px">Dia</th><th>Lançamento</th><th class="num">Entrada</th><th class="num">Saída</th><th class="num">Acumulado</th><th class="num">Situação</th></tr></thead>
    <tbody>${rows||`<tr><td colspan="6" style="color:var(--soft);text-align:center;padding:14px">Nada previsto no período.</td></tr>`}</tbody></table></div>`}
    <div style="font-size:11.5px;color:var(--soft);margin-top:10px">Saldo inicial das contas: <b>${fmtBRL(abertura)}</b>${corte?' em '+fmtDataBR(corte):''}. O <b>saldo hoje</b> conta só o que teve baixa. As linhas em cinza são <b>previstas</b>.</div>
  </div>`;
}
function parseDataISO(v){if(v==null||v==='')return '';
  if(v instanceof Date&&!isNaN(v))return v.getUTCFullYear()+'-'+String(v.getUTCMonth()+1).padStart(2,'0')+'-'+String(v.getUTCDate()).padStart(2,'0');
  if(typeof v==='number'){const d=new Date(Date.UTC(1899,11,30)+Math.round(v)*86400000);return d.toISOString().slice(0,10);}
  const s=v.toString().trim();let m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  m=s.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);if(m){let y=m[3];if(y.length===2)y='20'+y;return `${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;}
  return '';}
function mesNum(v){if(v==null||v==='')return 0;const s=v.toString().trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');const n=parseInt(s,10);if(n>=1&&n<=12)return n;
  const nm=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];const i=nm.findIndex(x=>x.slice(0,3)===s.slice(0,3));return i>=0?i+1:0;}
function lancModeloAOA(){return [['Data','Grupo','Subcategoria','Descrição','NF nº','Valor','Forma de Pagamento'],
  ['01/05/2026','Receita','PIX','Vendas do dia','',1500,'PIX'],
  ['01/05/2026','Receita','Cartão de Crédito','Vendas cartão','',3200,'Crédito'],
  ['01/05/2026','CMV','Proteína - Bovina','Carnes','12345',-320.5,'Boleto'],
  ['05/05/2026','Despesas Prediais','Aluguel','Aluguel maio','',-4200,'Transferência'],
  ['10/05/2026','Utilidades','Energia Elétrica','Conta de luz','',-680,'Débito']];}
async function baixarModeloLanc(fmt){const aoa=lancModeloAOA();
  if(fmt==='csv'){const csv=aoa.map(r=>r.map(c=>{let s=(typeof c==='number')?String(c).replace('.',','):String(c);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}).join(';')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'}));a.download='modelo-lancamentos.csv';a.click();}
  else{try{const X=await loadXLSX();const ws=X.utils.aoa_to_sheet(aoa);ws['!cols']=[{wch:12},{wch:20},{wch:18},{wch:26},{wch:10},{wch:12},{wch:18}];const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,'Lançamentos');X.writeFile(wb,'modelo-lancamentos.xlsx');}catch(e){toast('Não foi possível gerar o Excel. Tente CSV.');}}
  closeModal();}
function modeloLancModal(){
  modal(`<div class="modal-head"><h3>Modelo · Lançamentos</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:13px;color:var(--muted);margin-bottom:12px">Baixe a planilha, preencha e importe em <b>Lançamentos › Importar</b>. Colunas: <b>Data · Grupo · Subcategoria · Descrição · NF nº · Valor · Forma de Pagamento</b>. A coluna <b>NF nº</b> é opcional — preencha nas compras para controlar quais notas já entraram.</div>
    <div class="alert alert-amber" style="margin-bottom:14px">${icoWarn}<div><b>Sinal do valor:</b> receitas com valor <b>positivo</b> e despesas com valor <b>negativo</b> (ex.: Aluguel = −4200). Os grupos que não existirem ainda são criados automaticamente.</div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-primary" onclick="baixarModeloLanc('xlsx')">⬇ Excel (.xlsx)</button><button class="btn btn-ghost" onclick="baixarModeloLanc('csv')">⬇ CSV (.csv)</button></div>
  </div>`);
}
function normHdr(s){return (s==null?'':s).toString().trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');}
function colIdx(header,cands){for(let i=0;i<header.length;i++){const h=normHdr(header[i]);if(cands.some(c=>h===c||h.includes(c)))return i;}return -1;}
async function importarLancamentos(input){const f=input&&input.files&&input.files[0];if(input)input.value='';if(!f)return;
  let rows;try{if(/\.xlsx?$/i.test(f.name)){const X=await loadXLSX();const wb=X.read(new Uint8Array(await f.arrayBuffer()),{type:'array',cellDates:true});rows=X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});}else rows=parseCSV(await f.text());}catch(e){return toast('Não foi possível ler o arquivo. Use o modelo em “Modelo”.');}
  rows=(rows||[]).filter(r=>Array.isArray(r)&&r.some(c=>(c==null?'':c).toString().trim()!==''));
  if(!rows.length)return toast('Planilha vazia');
  // mapeia colunas pelo cabeçalho (aceita qualquer ordem); senão usa posição padrão
  const header=rows[0]||[];const temHdr=/data|grupo|valor|descri|forma|subcateg|categoria/.test(normHdr(header.join(' ')));
  let M;
  if(temHdr){M={data:colIdx(header,['data']),ano:colIdx(header,['ano']),mes:colIdx(header,['mes']),dia:colIdx(header,['dia']),grupo:colIdx(header,['grupo']),sub:colIdx(header,['subcategoria','subcateg']),desc:colIdx(header,['descricao','descri','historico','observ']),nf:colIdx(header,['nota fiscal','nf n','nf º','numero da nota','num nota','nfe']),valor:colIdx(header,['valor','total']),forma:colIdx(header,['forma','pagamento','meio'])};
    if(M.sub<0)M.sub=colIdx(header,['categoria']);
    // "nf" sozinho só vale como cabeçalho inteiro (senão casaria com "Informações")
    if(M.nf<0)M.nf=header.findIndex(h=>['nf','nota','n nf','nº nf'].includes(normHdr(h)));}
  else M={data:0,ano:-1,mes:-1,dia:-1,grupo:1,sub:2,desc:3,nf:-1,valor:4,forma:5};
  if(M.grupo<0)M.grupo=1;if(M.valor<0)M.valor=4;
  const cell=(row,i)=>i>=0&&row[i]!=null?row[i].toString().trim():'';
  DB.lancamentos=DB.lancamentos||[];DB.categorias=DB.categorias||{};DB.formasPagamento=DB.formasPagamento||[];
  let add=0,novos=0,ult='';
  for(let r=temHdr?1:0;r<rows.length;r++){const row=rows[r]||[];
    const grupo=cell(row,M.grupo),sub=cell(row,M.sub),desc=cell(row,M.desc),forma=cell(row,M.forma);
    let data=M.data>=0?parseDataISO(row[M.data]):'';
    if(!data&&M.dia>=0&&M.mes>=0){const ano=parseInt(cell(row,M.ano),10)||(new Date().getFullYear()),mm=mesNum(row[M.mes]),dd=parseInt(cell(row,M.dia),10);if(mm&&dd)data=ano+'-'+String(mm).padStart(2,'0')+'-'+String(dd).padStart(2,'0');}
    const val=parseNumBR(M.valor>=0?row[M.valor]:'');
    if(!data||!grupo||!val)continue;
    if(!DB.categorias[grupo]){DB.categorias[grupo]={tipo:val>=0?'receita':'despesa',subs:sub?[sub]:[]};novos++;}
    else if(sub&&!DB.categorias[grupo].subs.includes(sub))DB.categorias[grupo].subs.push(sub);
    if(forma&&!DB.formasPagamento.includes(forma))DB.formasPagamento.push(forma);
    DB.lancamentos.push({id:uid(),data,grupo,sub,descricao:desc,nfe:cell(row,M.nf),valor:Math.abs(val),forma,importado:true});add++;ult=ymOf(data);
  }
  if(!add)return toast('Nenhuma linha válida (confira Data, Grupo e Valor)');
  syncAllTaxas(); // gera as taxas de cartão/PIX sobre as receitas importadas
  if(ult)lancYM=ult;
  const ok=await saveNow();viewFinanceiro();
  toast(ok?`${add} lançamento(s) importado(s)`+(novos?` · ${novos} grupo(s) novo(s)`:''):'Importado, mas houve falha ao salvar. Verifique a conexão e importe novamente.');
}
/* ----- Gerenciar categorias ----- */
let catSubTarget='',ngTipoSel='despesa';
function catAddSub(g){catSubTarget=g;
  modal(`<div class="modal-head"><h3>Nova subcategoria</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body"><div class="field"><label>Subcategoria em “${esc(g)}”</label><input class="input" id="ns_nome" placeholder="Ex.: Gás de cozinha" onkeydown="if(event.key==='Enter')saveNovoSub()"></div></div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="saveNovoSub()">Adicionar</button></div>`);
  setTimeout(()=>{const el=$('#ns_nome');if(el)el.focus();},60);}
function saveNovoSub(){const v=($('#ns_nome').value||'').trim();if(!v)return toast('Informe o nome');const g=catSubTarget;if(!DB.categorias[g])return closeModal();
  if(DB.categorias[g].subs.includes(v))return toast('Essa subcategoria já existe');
  DB.categorias[g].subs.push(v);save();closeModal();viewFinanceiro();toast('Subcategoria adicionada');}
function ngTipo(t){ngTipoSel=t;$('#ng_desp').classList.toggle('on',t==='despesa');$('#ng_rec').classList.toggle('on',t==='receita');}
function catDelSub(g,i){DB.categorias[g].subs.splice(i,1);save();viewFinanceiro();}
function catAddGrupo(){ngTipoSel='despesa';
  modal(`<div class="modal-head"><h3>Novo grupo</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="field"><label>Nome do grupo</label><input class="input" id="ng_nome" placeholder="Ex.: Despesas com Delivery"></div>
    <div class="field"><label>Tipo do grupo</label>
      <div class="chan-tabs" style="margin-top:0">
        <button type="button" id="ng_desp" class="on" onclick="ngTipo('despesa')">Despesa (−)</button>
        <button type="button" id="ng_rec" onclick="ngTipo('receita')">Receita (+)</button>
      </div>
      <div style="font-size:11.5px;color:var(--soft);margin-top:6px">Despesa entra como saída no DRE/Fluxo; Receita como entrada.</div>
    </div>
    <div class="field"><label>Subcategorias <span class="hint">opcional, separe por vírgula</span></label><input class="input" id="ng_subs" placeholder="Ex.: iFood, Rappi, 99Food"></div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="saveNovoGrupo()">Criar grupo</button></div>`);
  setTimeout(()=>{const el=$('#ng_nome');if(el)el.focus();},60);}
function saveNovoGrupo(){const g=($('#ng_nome').value||'').trim();if(!g)return toast('Informe o nome do grupo');if(DB.categorias[g])return toast('Já existe um grupo com esse nome');
  const subs=($('#ng_subs').value||'').split(',').map(s=>s.trim()).filter(Boolean);
  DB.categorias[g]={tipo:ngTipoSel,subs};save();closeModal();viewFinanceiro();toast('Grupo criado');}
function catDelGrupo(g){if(!confirm('Excluir o grupo "'+g+'" e suas subcategorias? Os lançamentos antigos continuam, mas sem grupo cadastrado.'))return;delete DB.categorias[g];save();viewFinanceiro();}
function finCategorias(){
  const grupos=ordPt(Object.keys(DB.categorias));
  return `<div class="card card-pad" style="max-width:880px">
    <div class="section-head"><div><div class="ttl">Categorias</div><div class="desc">Grupos e subcategorias dos lançamentos, já vêm padrão e você pode personalizar</div></div>
      <button class="btn btn-ghost btn-sm" onclick="catAddGrupo()">${icoPlus} Novo grupo</button></div>
    ${grupos.map(g=>{const c=DB.categorias[g];return `<div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:10px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
        <b style="flex:1">${esc(g)} <span class="tag ${c.tipo==='receita'?'tag-green':'tag-gray'}" style="margin-left:4px">${c.tipo==='receita'?'Receita (+)':'Despesa (−)'}</span></b>
        <button class="btn btn-ghost btn-sm" onclick="catAddSub('${g.replace(/'/g,"\\'")}')">${icoPlus} Subcategoria</button>
        <button class="mini-del" onclick="catDelGrupo('${g.replace(/'/g,"\\'")}')">${icoX}</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${c.subs.map((s,i)=>`<span class="cat-chip">${esc(s)}<button onclick="catDelSub('${g.replace(/'/g,"\\'")}',${i})">${icoX}</button></span>`).join('')||'<span style="font-size:12px;color:var(--soft)">Nenhuma subcategoria.</span>'}</div>
    </div>`;}).join('')}
  </div>`;
}

