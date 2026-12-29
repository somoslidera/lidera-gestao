/* ===== Conciliação: corte em lote (#428) =====
   Quem migra de outro sistema chega com centenas de contas vencidas já pagas fora do Flow e milhares de linhas antigas no extrato.
   O corte escolhe uma conta do banco e uma data: até a data, as contas em aberto (Contas a Pagar e a Receber, fixas e parcelas de
   lançamento) recebem baixa pelo caminho de sempre (contaBaixaAplicar / baixaAplicar, no vencimento, forma "Corte") e as linhas
   pendentes do extrato daquela conta viram 'ignorado' pela ação conciliar que já existe (concGravar, lotes de 100). Do corte em
   diante, o Flow é a fonte da verdade. O saldo da conta na data vira o saldo inicial com essa data (decisão 0004, #492).
   Registro em DB.fin.cortes: {id, conta, data, em, por, contas:[ids], parcelas:['lancId#idx'], linhas:[ids], saldo}.
     saldo = {conta (id em fin.contasBancarias), valor, data, nova, antes:{saldo,data}} ou null (ficou o saldo que já existia).
   Só entra o que estava em aberto/pendente na hora: o que já estava pago ou conciliado fica fora da lista e o Desfazer não toca.
   Nada novo no servidor: só listar, conciliar e desconciliar do banco-sync. Só administrador da conta (ou a Lidera) vê o botão. */
const CORTE_FORMA='Corte';
const CORTE_INICIO='2000-01-01';   // "desde sempre" para listar o extrato antigo
function cortePode(){return typeof souAdminConta==='function'&&souAdminConta();}
function cortesLista(){return (DB.fin&&Array.isArray(DB.fin.cortes))?DB.fin.cortes:[];}
/* contas a pagar/receber (fixas e manuais) em aberto com vencimento até a data */
function corteContasAlvo(data){const out=[];['contasPagar','contasReceber'].forEach(key=>{const cf=key==='contasPagar'?'pago':'recebido';
  (((DB.fin||{})[key])||[]).forEach(row=>{if(row&&!row[cf]&&row.vencimento&&row.vencimento<=data)out.push({key,row,rec:key!=='contasPagar',valor:+row.valor||0});});});return out;}
/* parcelas de lançamento em aberto com vencimento até a data (o que não passa pelo caixa ou espera definir o pagamento fica de fora) */
function corteParcelasAlvo(data){const out=[];(DB.lancamentos||[]).forEach(l=>{if(!l||l.autoTaxa||l.pagtoPendente||foraDoCaixa(l)||!Array.isArray(l.liquidacoes))return;
  const rec=grupoTipo(l.grupo)==='receita';l.liquidacoes.forEach((q,idx)=>{if(q&&!q.pago&&q.data&&q.data<=data)out.push({lanc:l,idx,rec,valor:liqCobr(q)});});});return out;}
function corteLinhasAlvo(txs,conta,data){return (txs||[]).filter(t=>t&&t.conexao_id===conta&&t.data&&t.data<=data&&!t.conc_tipo);}
/* prévia: nada é gravado */
function cortePrevia(data,txs,conta){const cs=corteContasAlvo(data),ps=corteParcelasAlvo(data),ls=corteLinhasAlvo(txs,conta,data);
  const soma=a=>+a.reduce((s,x)=>s+(+x.valor||0),0).toFixed(2);const lado=rec=>{const a=cs.filter(x=>x.rec===rec),b=ps.filter(x=>x.rec===rec);return {n:a.length+b.length,contas:a.length,parcelas:b.length,total:soma(a.concat(b))};};
  return {pagar:lado(false),receber:lado(true),linhas:{n:ls.length,ent:soma(ls.filter(t=>+t.valor>0)),sai:+(-soma(ls.filter(t=>+t.valor<0))).toFixed(2)}};}
/* extrato de uma conta entre duas datas, inteiro: o servidor devolve no máximo CONC_TETO linhas (as mais antigas), então continua do último dia */
async function corteListar(de,ate,conta){const vistos=new Map();let ini=de;
  for(let volta=0;volta<50;volta++){const r=await concChamar({acao:'listar',de:ini,ate});if(!r.data||!r.data.ok)return {erro:(r.data&&r.data.erro)||r.status||'sem resposta'};
    const ts=r.data.transacoes||[];ts.forEach(t=>vistos.set(t.id,t));if(ts.length<CONC_TETO)break;
    const ult=ts.reduce((m,t)=>t.data>m?t.data:m,ini);if(ult<=ini)break;ini=ult;}
  return {conexoes:null,transacoes:[...vistos.values()].filter(t=>t.conexao_id===conta)};}
/* saldo na data pelo extrato: saldo de hoje no banco menos o que entrou e saiu depois da data */
function corteSaldoExtrato(con,depois){if(!con||con.saldo==null||con.saldo==='')return null;return +((+con.saldo||0)-(depois||[]).reduce((s,t)=>s+(+t.valor||0),0)).toFixed(2);}
/* conta do Flow que provavelmente é a do banco: nome com o banco ou o apelido; com uma conta só, ela */
function corteContaFlowPalpite(con){const cs=(DB.fin&&DB.fin.contasBancarias)||[];if(!con)return cs.length===1?cs[0].id:'';
  const ps=[con.apelido,BANCO_NOME[con.banco]||con.banco,con.conta].map(x=>lmNorm(String(x||''))).filter(x=>x.length>=3);
  const a=cs.find(c=>ps.some(p=>lmNorm(c.nome||'').includes(p)));return a?a.id:(cs.length===1?cs[0].id:'');}

/* ----- gravar o corte (sem tela: a janela e os testes chamam) -----
   o = {conta, data, saldo:{valor, contaFlow ('' = nova), nome, fica:'corte'|'atual'} ou null}. Relê o extrato antes de ignorar:
   linha que alguém conciliou depois da prévia não pode virar ignorada por cima. */
async function corteExecutar(o){if(!cortePode())return {erro:'Só o administrador da conta faz o corte'};
  if(!o||!o.conta||!/^\d{4}-\d{2}-\d{2}$/.test(o.data||''))return {erro:'Escolha a conta e a data do corte'};if(o.data>hojeISO())return {erro:'A data do corte não pode ser no futuro'};
  const lst=await corteListar(CORTE_INICIO,o.data,o.conta);if(lst.erro)return {erro:'Não foi possível ler o extrato: '+lst.erro};
  const linhas=corteLinhasAlvo(lst.transacoes,o.conta,o.data);
  const c={id:uid(),conta:o.conta,data:o.data,em:new Date().toISOString(),por:quemSou(),contas:[],parcelas:[],linhas:[],saldo:null};
  corteContasAlvo(o.data).forEach(x=>{if(!x.row.id)x.row.id=uid();if(contaBaixaAplicar({key:x.key,id:x.row.id},CORTE_FORMA,x.row.vencimento))c.contas.push(x.row.id);});
  corteParcelasAlvo(o.data).forEach(x=>{if(baixaAplicar([{ids:[x.lanc.id],idx:x.idx}],CORTE_FORMA,x.lanc.liquidacoes[x.idx].data))c.parcelas.push(x.lanc.id+'#'+x.idx);});
  if(o.saldo&&o.saldo.fica!=='atual')c.saldo=corteSaldoAplicar(o.saldo,o.data);
  DB.fin.cortes=cortesLista().concat([c]);save();
  // extrato: marca na tela, grava em lotes de 100; o que o banco não gravou volta a pendente (concGravar) e fica fora do corte
  const mapa=new Map(linhas.map(t=>[t.id,t]));linhas.forEach(t=>{t.conc_tipo='ignorado';t.conc_ref='';const v=concTx(t.id);if(v){v.conc_tipo='ignorado';v.conc_ref='';}});
  if(linhas.length)await concGravar(linhas.map(t=>({id:t.id,conc_tipo:'ignorado',conc_ref:''})),id=>mapa.get(id));
  const gravou=linhas.filter(t=>t.conc_tipo==='ignorado').map(t=>t.id);const fora=linhas.length-gravou.length;
  linhas.forEach(t=>{if(t.conc_tipo!=='ignorado'){const v=concTx(t.id);if(v){v.conc_tipo=null;v.conc_ref=null;}}});
  const cv=cortesLista().find(x=>x.id===c.id);if(cv)cv.linhas=gravou;c.linhas=gravou;save();
  return {corte:c,fora};}
function corteSaldoAplicar(s,data){const cs=(DB.fin.contasBancarias=DB.fin.contasBancarias||[]);const valor=+(+s.valor||0).toFixed(2);
  let a=s.contaFlow&&cs.find(x=>x.id===s.contaFlow);
  if(!a){a={id:uid(),nome:String(s.nome||'Conta').slice(0,80),saldo:valor,data};cs.push(a);return {conta:a.id,valor,data,nova:true,antes:null};}
  const antes={saldo:+a.saldo||0,data:a.data||''};a.saldo=valor;a.data=data;return {conta:a.id,valor,data,nova:false,antes};}

/* ----- desfazer: só o que está na lista do corte e ainda está como o corte deixou ----- */
async function corteDesfazerExec(id){if(!cortePode())return {erro:'Só o administrador da conta desfaz o corte'};
  const c=cortesLista().find(x=>x.id===id);if(!c)return {erro:'Esse corte não existe mais'};
  let linhas=[];if((c.linhas||[]).length){const lst=await corteListar(CORTE_INICIO,c.data,c.conta);if(lst.erro)return {erro:'Não foi possível ler o extrato: '+lst.erro};
    const ids=new Set(c.linhas);linhas=lst.transacoes.filter(t=>ids.has(t.id)&&t.conc_tipo==='ignorado'&&!concEhTransf(t)).map(t=>t.id);}
  let nContas=0,nParc=0;
  (c.contas||[]).forEach(cid=>{['contasPagar','contasReceber'].forEach(key=>{const row=(((DB.fin||{})[key])||[]).find(r=>r&&r.id===cid);const cf=key==='contasPagar'?'pago':'recebido';
    if(!row||!row[cf]||row.pagoForma!==CORTE_FORMA)return;row[cf]=false;delete row.pagoEm;delete row.pagoForma;delete row.pagoPor;if(row.valorPrev!=null){row.valor=row.valorPrev;delete row.valorPrev;}syncContaLanc(key,row);nContas++;});});
  (c.parcelas||[]).forEach(ref=>{const i=ref.lastIndexOf('#');const lid=ref.slice(0,i),idx=+ref.slice(i+1);const l=(DB.lancamentos||[]).find(x=>x.id===lid);const q=l&&(l.liquidacoes||[])[idx];const b=baixaDe(lid,idx);
    if(!q||!q.pago||!b||b.forma!==CORTE_FORMA||q.conc)return;baixaDesfazer([lid],idx);nParc++;});
  if(c.saldo){const cs=(DB.fin.contasBancarias||[]);const a=cs.find(x=>x.id===c.saldo.conta);
    if(a&&+a.saldo===+c.saldo.valor&&a.data===c.saldo.data){if(c.saldo.nova)DB.fin.contasBancarias=cs.filter(x=>x!==a);else{a.saldo=c.saldo.antes?c.saldo.antes.saldo:0;if(c.saldo.antes&&c.saldo.antes.data)a.data=c.saldo.antes.data;else delete a.data;}}}
  let falhou=[];for(let i=0;i<linhas.length;i+=100){const lote=linhas.slice(i,i+100);if(await concDesgravar(lote))lote.forEach(x=>{const v=concTx(x);if(v){v.conc_tipo=null;v.conc_ref=null;}});else{falhou=linhas.slice(i);break;}}
  if(falhou.length){const cv=cortesLista().find(x=>x.id===id);Object.assign(cv,{contas:[],parcelas:[],linhas:falhou,saldo:null});}
  else DB.fin.cortes=cortesLista().filter(x=>x.id!==id);
  save();return {contas:nContas,parcelas:nParc,linhas:linhas.length-falhou.length,falhou:falhou.length};}

/* ----- depois do corte, a lista mostra só o que vem depois da data da conta (com "Ver tudo") ----- */
function corteDataDaConta(conta){return cortesLista().filter(c=>c.conta===conta).reduce((m,c)=>c.data>m?c.data:m,'');}
function corteEsconde(t){return !concState.corteVer&&!!t&&!!t.data&&t.data<=corteDataDaConta(t.conexao_id);}
function corteAvisoHTML(n){if(!cortesLista().length)return '';
  if(concState.corteVer)return `<div class="gp-mini conc-corte-nota" style="margin-bottom:10px">Mostrando também o que vem antes do corte em lote. <a href="javascript:void 0" onclick="concState.corteVer=false;concRender()">Esconder</a></div>`;
  return n?`<div class="gp-mini conc-corte-nota" style="margin-bottom:10px">${n} ${n===1?'linha anterior':'linhas anteriores'} ao corte em lote ${n===1?'fica escondida':'ficam escondidas'}: do corte em diante, o Flow é a fonte da verdade. <a href="javascript:void 0" id="conc_corte_ver" onclick="concState.corteVer=true;concRender()">Ver tudo</a></div>`:'';}
function corteBotaoHTML(){return cortePode()?`<button class="btn btn-ghost btn-sm" id="conc_btn_corte" onclick="corteAbrir()" title="Dar baixa nas contas vencidas e ignorar o extrato antigo até uma data">Corte em lote</button>`:'';}

/* ----- janela ----- */
let CORTE_UI=null;
function corteAbrir(){if(!cortePode())return toast('Só o administrador da conta faz o corte em lote');
  const cons=(concState.dados&&concState.dados.conexoes)||bancosCache||[];if(!cons.length)return toast('Conecte uma conta do banco ou importe um OFX antes do corte');
  CORTE_UI={conta:concState.conta||cons[0].id,data:CORTE_UI&&CORTE_UI.data||'',prev:null,seq:0};corteModal();}
function corteConexoes(){return (concState.dados&&concState.dados.conexoes)||bancosCache||[];}
function corteModal(){const u=CORTE_UI;if(!u)return;const cons=corteConexoes();const h=hojeISO();
  const feitos=cortesLista().slice().sort((a,b)=>String(b.em).localeCompare(String(a.em)));
  modal(`<div class="modal-head"><h3>Corte em lote</h3><button class="x" aria-label="Fechar" onclick="corteFechar()">${icoX}</button></div><div class="modal-body">
    <div class="gp-mini" style="margin-bottom:12px;line-height:1.5">Para quem chega de outro sistema: até a data escolhida, as contas a pagar e a receber vencidas viram pagas e recebidas (no vencimento) e as linhas pendentes do extrato desta conta viram ignoradas. Nada é gravado antes de você ver a prévia.</div>
    <div class="grid-2 corte-campos" style="align-items:end">
      <div class="field"><label>Conta do banco</label><select class="input" id="corte_conta" onchange="CORTE_UI.conta=this.value;corteLimparPrevia()">${cons.map(c=>`<option value="${esc(c.id)}" ${u.conta===c.id?'selected':''}>${esc(BANCO_NOME[c.banco]||c.banco)}${c.apelido?' · '+esc(c.apelido):''} ${esc(c.conta||'')}</option>`).join('')}</select></div>
      <div class="field"><label>Data do corte</label><input type="date" class="input" id="corte_data" max="${h}" value="${esc(u.data)}" onchange="CORTE_UI.data=this.value;corteLimparPrevia()"></div>
    </div>
    <button class="btn btn-ghost" id="corte_ver" onclick="corteVerPrevia()">Ver prévia</button>
    <div id="corte_prev" style="margin-top:12px">${u.prev?cortePreviaHTML():''}</div>
    ${feitos.length?`<div class="corte-feitos" style="margin-top:18px;border-top:1px solid var(--line);padding-top:12px"><div style="font-weight:700;font-size:13px;margin-bottom:6px">Cortes feitos</div>${feitos.map(c=>`<div class="corte-feito" data-corte="${esc(c.id)}" style="display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 0;flex-wrap:wrap"><div style="min-width:0;font-size:12.5px"><b>${esc(concContaNome(c.conta)||'Conta')}</b> · até ${fmtDataBR(c.data)}<div class="gp-mini">${(c.contas||[]).length+(c.parcelas||[]).length} contas · ${(c.linhas||[]).length} linhas do extrato · ${fmtDataBR(String(c.em||'').slice(0,10))}${c.por?' · '+esc(c.por):''}</div></div><button class="btn btn-ghost btn-sm" onclick="corteDesfazer('${esc(c.id)}')">Desfazer o corte</button></div>`).join('')}</div>`:''}
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="corteFechar()">Fechar</button>${u.prev?`<button class="btn btn-primary" id="corte_ok" onclick="corteConfirmar()">Fazer o corte</button>`:''}</div>`,false,true);}
function corteFechar(){CORTE_UI=null;closeModal();}
function corteLimparPrevia(){if(!CORTE_UI)return;CORTE_UI.prev=null;CORTE_UI.seq++;const p=$('#corte_prev');if(p)p.innerHTML='';const ok=$('#corte_ok');if(ok)ok.remove();}
async function corteVerPrevia(){const u=CORTE_UI;if(!u)return;u.data=($('#corte_data')||{}).value||u.data;u.conta=($('#corte_conta')||{}).value||u.conta;
  if(!u.data)return toast('Escolha a data do corte');if(u.data>hojeISO())return toast('A data do corte não pode ser no futuro');if(dataForaDoComum(u.data,60,3650))return toast('Data '+fmtDataBR(u.data)+' fora do comum: confira o ano',6000);
  const seq=++u.seq;const p=$('#corte_prev');if(p)p.innerHTML='<div class="gp-mini">Lendo o extrato…</div>';
  const [antes,depois]=await Promise.all([corteListar(CORTE_INICIO,u.data,u.conta),corteListar(diasSoma(u.data,1),hojeISO(),u.conta)]);
  if(CORTE_UI!==u||seq!==u.seq)return;
  if(antes.erro){if(p)p.innerHTML='<span style="color:var(--red)">Não foi possível ler o extrato: '+esc(antes.erro)+'</span>';return;}
  const con=corteConexoes().find(c=>c.id===u.conta);const calc=depois.erro?null:corteSaldoExtrato(con,depois.transacoes);
  u.prev=cortePrevia(u.data,antes.transacoes,u.conta);u.saldoCalc=calc;u.saldoTxt=null;u.contaFlow=corteContaFlowPalpite(con);u.nomeNova=con?((BANCO_NOME[con.banco]||con.banco)+(con.apelido?' · '+con.apelido:'')):'Conta';
  corteModal();}
function cortePreviaHTML(){const u=CORTE_UI,p=u.prev;const cs=(DB.fin&&DB.fin.contasBancarias)||[];
  const lin=(rot,n,txt)=>`<div class="corte-lin" style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--line);font-size:13px"><span>${rot}</span><span style="text-align:right;min-width:0"><b class="num" style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:15px">${n}</b><div class="gp-mini num" style="font-variant-numeric:tabular-nums">${txt}</div></span></div>`;
  const a=cs.find(c=>c.id===u.contaFlow);const temOutro=!!a&&(a.data||'')!==u.data&&(+a.saldo||a.data);
  return `<div class="corte-prev">
    ${lin('Contas a pagar vencidas que viram pagas','<span id="corte_n_pagar">'+p.pagar.n+'</span>',fmtBRL(p.pagar.total))}
    ${lin('Contas a receber vencidas que viram recebidas','<span id="corte_n_receber">'+p.receber.n+'</span>',fmtBRL(p.receber.total))}
    ${lin('Linhas pendentes do extrato que viram ignoradas','<span id="corte_n_linhas">'+p.linhas.n+'</span>','entradas '+fmtBRL(p.linhas.ent)+'<br>saídas '+fmtBRL(p.linhas.sai))}
    <div class="corte-verdade" style="margin:10px 0;font-size:13px;font-weight:600;color:var(--navy)">Do corte em diante, o Flow é a fonte da verdade.</div>
    <div style="font-weight:700;font-size:13px;margin:12px 0 6px">Saldo da conta em ${fmtDataBR(u.data)}</div>
    <div class="grid-2 corte-campos" style="align-items:end">
      <div class="field"><label>Saldo no fim do dia ${dicaHTML('Vira o saldo inicial da conta no Flow, com a data do corte. O Fluxo de Caixa começa dele e não soma de novo as baixas até essa data.',{titulo:'Saldo na data do corte'})}</label><input class="input num" id="corte_saldo" inputmode="decimal" value="${esc(u.saldoTxt!=null?u.saldoTxt:u.saldoCalc!=null?fmtN(u.saldoCalc,2):'')}" placeholder="0,00"></div>
      <div class="field"><label>Conta no Flow</label><select class="input" id="corte_cflow" onchange="CORTE_UI.saldoTxt=($('#corte_saldo')||{}).value;CORTE_UI.contaFlow=this.value;corteModal()">${cs.map(c=>`<option value="${esc(c.id)}" ${u.contaFlow===c.id?'selected':''}>${esc(c.nome||'Conta')}</option>`).join('')}<option value="" ${!a?'selected':''}>Nova conta: ${esc(u.nomeNova)}</option></select></div>
    </div>
    ${u.saldoCalc!=null?`<div class="gp-mini">Calculado pelo extrato: saldo de hoje no banco menos o que entrou e saiu depois de ${fmtDataBR(u.data)}. Confira e corrija se precisar.</div>`:''}
    ${temOutro?`<div class="corte-dois" style="margin-top:10px;font-size:13px"><div style="font-weight:600;margin-bottom:4px">Esta conta já tem saldo inicial. Qual fica?</div>
      <label style="display:flex;gap:8px;align-items:center;padding:4px 0"><input type="radio" name="corte_fica" value="corte" checked style="width:16px;height:16px"> O do corte (o valor acima, em ${fmtDataBR(u.data)})</label>
      <label style="display:flex;gap:8px;align-items:center;padding:4px 0"><input type="radio" name="corte_fica" value="atual" style="width:16px;height:16px"> O que já está: ${fmtBRL(+a.saldo||0)}${a.data?' em '+fmtDataBR(a.data):' (sem data)'}</label></div>`:''}
  </div>`;}
async function corteConfirmar(){const u=CORTE_UI;if(!u||!u.prev)return;const fica=(document.querySelector('input[name="corte_fica"]:checked')||{}).value||'corte';
  const sv=(($('#corte_saldo')||{}).value||'').trim();if(fica!=='atual'&&!sv)return toast('Informe o saldo da conta na data do corte');
  const btn=$('#corte_ok');if(btn){btn.disabled=true;btn.textContent='Gravando…';}
  const r=await corteExecutar({conta:u.conta,data:u.data,saldo:{valor:parseNumBR(sv),contaFlow:u.contaFlow||'',nome:u.nomeNova,fica}});
  if(r.erro){if(btn){btn.disabled=false;btn.textContent='Fazer o corte';}return toast(r.erro,7000);}
  const c=r.corte;corteFechar();concState.corteVer=false;concCarregar();
  toast((c.contas.length+c.parcelas.length)+' contas baixadas e '+c.linhas.length+' linhas do extrato ignoradas até '+fmtDataBR(c.data)+(r.fora?'. '+r.fora+' linhas o banco não gravou e ficaram pendentes.':''),r.fora?10000:6000);}
function corteDesfazer(id){const c=cortesLista().find(x=>x.id===id);if(!c)return;
  uxConfirma({titulo:'Desfazer o corte até '+fmtDataBR(c.data)+'?',texto:'As contas que o corte deu como pagas voltam a ficar em aberto e as linhas do extrato que ele ignorou voltam a pendentes. O que foi conciliado ou pago à mão não muda.',sim:'Desfazer o corte',perigo:true},async()=>{
    const r=await corteDesfazerExec(id);if(r.erro)return toast(r.erro,7000);concCarregar();if(CORTE_UI)corteModal();
    toast((r.contas+r.parcelas)+' contas voltaram a ficar em aberto e '+r.linhas+' linhas a pendentes'+(r.falhou?'. '+r.falhou+' linhas o banco não registrou: tente desfazer de novo.':''),r.falhou?10000:6000);});}
