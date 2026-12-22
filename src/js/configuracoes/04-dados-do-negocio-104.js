/* ===================== DADOS DO NEGÓCIO (#104) =====================
   Configurações → Dados do negócio: as 16 perguntas da antiga anamnese (o assistente de 16 passos saiu) viram seções de
   uma página, uma embaixo da outra, cada uma com o seu Salvar. Preencher é opcional: nada abre sozinho e não há aviso.
   Grava nas MESMAS chaves de antes (conta.*, fin.*, fin.funcionarios…), sem migração.
   Cada seção edita um rascunho; Salvar aplica só os campos que mudaram (listas: registro por registro, pelo id) em cima
   do que está valendo agora: o DB (app) ou o dados inteiro relido do servidor, com trava em atualizado_em (admin, pela
   Lidera em Cadastro do cliente). Assim uma seção não desfaz o que outra pessoa mudou em outro lugar ao mesmo tempo. */
let DN=null;   // {modo:'app'|'admin', orgId, fonte(admin), base, rasc, carregando, erro, salvando:{}}
const DN_CONTA=['nome','whatsapp','foto','restaurante','tipoNegocio'];
const DN_FIN={regime:'simples',mei:false,impostoFixo:75,aliquota:6,funcionarios:[],imovel:{},utilidades:{},servicosRec:{},operacionais:{},servicosMensais:[],equipamentos:[],sistemas:{},veiculos:[],marketing:{},marketplaces:[],operadorasCartao:[],custosFixos:[]};
const DN_LISTAS=['fin.funcionarios','fin.servicosMensais','fin.equipamentos','fin.veiculos','fin.marketing.canais','fin.marketplaces','fin.operadorasCartao','fin.custosFixos'];
function dnClone(v){return v===undefined?undefined:JSON.parse(JSON.stringify(v));}
function dnGet(root,path){let o=root;for(const p of path.split('.')){if(o==null)return undefined;o=o[p];}return o;}
function dnSet(root,path,val){const ps=path.split('.');let o=root;for(let i=0;i<ps.length-1;i++){if(o[ps[i]]==null||typeof o[ps[i]]!=='object')o[ps[i]]={};o=o[ps[i]];}o[ps[ps.length-1]]=val;}
function dnIdPos(p,i){return 'dn-'+p.split('.').pop()+'-'+i;}   // registro antigo sem id: o mesmo id pela posição, em qualquer aba
function dnIdsLista(p,a){if(Array.isArray(a))a.forEach((x,i)=>{if(x&&typeof x==='object'&&!x.id)x.id=dnIdPos(p,i);});}
function dnProjeta(d){d=d||{};const c=d.conta||{},f=d.fin||{};const out={conta:{},fin:{}};
  DN_CONTA.forEach(k=>{if(c[k]!=null)out.conta[k]=dnClone(c[k]);});
  Object.entries(DN_FIN).forEach(([k,def])=>{out.fin[k]=dnClone(f[k]!=null?f[k]:def);});
  if(out.fin.regime==='mei'){out.fin.mei=true;out.fin.regime='simples';}
  if(!Array.isArray(out.fin.marketing.canais))out.fin.marketing.canais=[];
  DN_LISTAS.forEach(p=>dnIdsLista(p,dnGet(out,p)));
  return out;}
function dnFonte(){return DN&&DN.modo==='admin'?DN.fonte:DB;}
function dnNaFonte(fn){return DN&&DN.modo==='admin'&&DN.fonte?withDB(DN.fonte,fn):fn();}   // cálculos (encargos, INSS do sócio) com os parâmetros do restaurante certo
function dnMontar(modo,orgId,fonte){const p=dnProjeta(fonte);DN={modo,orgId,fonte:modo==='admin'?fonte:null,base:p,rasc:dnClone(p),salvando:{}};}
/* ---- valor de uma seção, para saber se mudou ---- */
function dnVazio(v){return v==null?'':v;}
function dnSecVal(root,sec){return JSON.stringify([sec.campos.map(p=>dnVazio(dnGet(root,p))),(sec.listas||[]).map(l=>(dnGet(root,l.p)||[]).filter(x=>x&&(!l.f||l.f(x))))]);}
function dnSujo(sec){return !!(DN&&DN.base&&dnSecVal(DN.base,sec)!==dnSecVal(DN.rasc,sec));}
/* aplica no alvo só o que mudou entre a base (o que a pessoa viu) e o rascunho (o que ela deixou). Devolve true se mexeu. */
function dnAplica(alvo,base,rasc,sec){let mud=false;
  sec.campos.forEach(p=>{const b=dnGet(base,p),r=dnGet(rasc,p);if(JSON.stringify(dnVazio(b))!==JSON.stringify(dnVazio(r))){dnSet(alvo,p,dnClone(r));mud=true;}});
  (sec.listas||[]).forEach(l=>{const ok=x=>x&&typeof x==='object'&&(!l.f||l.f(x));
    const bl=(dnGet(base,l.p)||[]).filter(ok),rl=(dnGet(rasc,l.p)||[]).filter(ok);
    if(JSON.stringify(bl)===JSON.stringify(rl))return;
    let al=dnGet(alvo,l.p);if(!Array.isArray(al))al=[];
    dnIdsLista(l.p,al);
    const bMap=new Map(bl.map(x=>[x.id,x])),rIds=new Set(rl.map(x=>x.id));
    const apagar=new Set(bl.filter(x=>!rIds.has(x.id)).map(x=>x.id));
    const nova=al.filter(x=>!(x&&apagar.has(x.id)));
    rl.forEach(r=>{const b=bMap.get(r.id),a=nova.find(x=>x&&x.id===r.id);
      if(!b){if(!a)nova.push(dnClone(r));return;}   // registro novo
      if(!a)return;                                  // outra pessoa apagou enquanto isso: fica apagado
      new Set([...Object.keys(b),...Object.keys(r)]).forEach(k=>{if(JSON.stringify(b[k])!==JSON.stringify(r[k])){if(r[k]===undefined)delete a[k];else a[k]=dnClone(r[k]);}});});
    dnSet(alvo,l.p,nova);mud=true;});
  return mud;}
/* depois de salvar (ou de chegar dado novo), a base e o rascunho da seção passam a ser o que está valendo */
function dnRebaseSec(sec,fonte){const p=dnProjeta(fonte);
  sec.campos.forEach(c=>{dnSet(DN.base,c,dnClone(dnGet(p,c)));dnSet(DN.rasc,c,dnClone(dnGet(p,c)));});
  (sec.listas||[]).forEach(l=>{const ok=x=>x&&(!l.f||l.f(x));const nova=dnGet(p,l.p)||[];
    dnSet(DN.base,l.p,dnRebaseLista(dnGet(DN.base,l.p),nova,ok));dnSet(DN.rasc,l.p,dnRebaseLista(dnGet(DN.rasc,l.p),nova,ok));});}
/* lista dividida entre seções (Sócios e Funcionários): os registros desta seção vêm do que está valendo, na mesma ordem;
   os da outra seção continuam como estão no rascunho dela (inclusive os novos ainda não salvos, no fim) */
function dnRebaseLista(velha,nova,ok){const outros=new Map((velha||[]).filter(x=>x&&!ok(x)).map(x=>[x.id,x]));const out=[];
  nova.forEach(x=>{if(ok(x))out.push(dnClone(x));else if(outros.has(x.id)){out.push(outros.get(x.id));outros.delete(x.id);}});
  outros.forEach(x=>out.push(x));return out;}
function dnRebaseLimpos(){const f=dnFonte();if(!f||!DN.base)return;DN_SECOES.forEach(s=>{if(!dnSujo(s))dnRebaseSec(s,f);});}
/* o que a anamnese espelhava em outras telas (roda com DB = restaurante certo) */
function dnSync(tipos){const f=DB.fin=DB.fin||{};DB.fat=DB.fat||{};
  if(tipos.includes('canais')&&(f.marketplaces||[]).length){
    const mps=f.marketplaces.filter(m=>m&&(m.plataforma||m.nome||m.comissao||m.pctVendas)).slice(0,CANAIS_MAX);const atuais=canaisVenda();
    if(mps.length){f.canais=mps.map((m,i)=>{const ant=atuais[i];return {id:(ant&&ant.id)||(i===0?'ifood':'cv'+uid()),nome:(''+(m.plataforma||m.nome||'')).trim()||(ant&&ant.nome)||(i===0?'iFood':'Delivery '+(i+1)),taxa:Math.max(0,+m.comissao||0)||(ant?ant.taxa:0),mix:clamp(+m.pctVendas||0,0,100)};});
      f.comissaoIfood=f.canais[0].taxa;DB.fat.mixIfood=mixDelivery();}}
  if(tipos.includes('cartao')){const ops=(f.operadorasCartao||[]).filter(o=>o&&o.taxaCredito);if(ops.length)f.taxaCartao=ops.reduce((s,o)=>s+(+o.taxaCredito||0),0)/ops.length;}
  if(tipos.includes('fixos'))syncAnamneseCustosFixos();}   // custos da anamnese viram linhas automáticas em Custos Fixos

/* ---- campos (leem e gravam no rascunho; data-p devolve o foco depois de recalcular) ---- */
function dnV(path){return DN&&DN.rasc?dnGet(DN.rasc,path):undefined;}
function dnPut(el,path,val){if(!DN||!DN.rasc)return;dnSet(DN.rasc,path,val);dnMarca(el);}
const dnLbl=(label,hint)=>`<label>${label}${hint?` <span class="hint">${hint}</span>`:''}</label>`;
function fNum(path,label,hint,recalc){const v=dnV(path);return `<div class="field">${dnLbl(label,hint)}<input class="input" type="number" step="0.01" inputmode="decimal" data-p="${path}" value="${(v!=null&&v!=='')?esc(v):''}" placeholder="0,00" oninput="dnPut(this,'${path}',parseFloat(this.value)||0)" ${recalc?'onchange="dnRefresh(this)"':''}></div>`;}
function fInt(path,label,hint,recalc){const v=dnV(path);return `<div class="field">${dnLbl(label,hint)}<input class="input" type="number" step="1" inputmode="numeric" data-p="${path}" value="${(v!=null&&v!=='')?esc(v):''}" placeholder="0" oninput="dnPut(this,'${path}',parseFloat(this.value)||0)" ${recalc?'onchange="dnRefresh(this)"':''}></div>`;}
function fMoney(path,label,hint,recalc){const v=dnV(path)||0;return `<div class="field">${dnLbl(label,hint)}<div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="numeric" data-p="${path}" value="${fmtMoneyInput(+v||0)}" oninput="dnPut(this,'${path}',moneyMask(this))" ${recalc?'onchange="dnRefresh(this)"':''}></div></div>`;}
function fTxt(path,label,hint,ph){const v=dnV(path);return `<div class="field">${dnLbl(label,hint)}<input class="input" data-p="${path}" value="${esc(v||'')}" placeholder="${esc(ph||'')}" oninput="dnPut(this,'${path}',this.value)"></div>`;}
function fSel(path,label,opts){const v=dnV(path)||'';return `<div class="field">${dnLbl(label)}<select class="input" data-p="${path}" onchange="dnPut(this,'${path}',this.value)"><option value="">— selecione —</option>${opts.map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select></div>`;}
function fSeg(path,label,opts){const v=dnV(path);return `<div class="field f-wide">${dnLbl(label)}<div class="wiz-seg">${opts.map(o=>`<button type="button" class="${String(v)===String(o.v)?'on':''}" aria-pressed="${String(v)===String(o.v)}" onclick="dnPut(this,'${path}',${typeof o.v==='string'?`'${o.v}'`:o.v});dnRefresh(this)">${o.l}</button>`).join('')}</div></div>`;}
function fFoto(path,label){const v=dnV(path);const ok=typeof v==='string'&&/^data:image\//.test(v);return `<div class="field f-wide">${dnLbl(label,'opcional')}<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">${ok?`<img src="${esc(v)}" alt="" style="width:54px;height:54px;border-radius:10px;object-fit:cover;border:1px solid var(--line)">`:''}<label class="btn btn-ghost btn-sm" style="cursor:pointer">${ok?'Alterar':'Anexar'} foto<input type="file" accept="image/*" style="display:none" onchange="dnFoto('${path}',this)"></label>${ok?`<button type="button" class="btn btn-ghost btn-sm" onclick="dnPut(this,'${path}','');dnRefresh(this)">Remover</button>`:''}</div></div>`;}
function dnFoto(path,input){const f=input.files&&input.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{const img=new Image();img.onload=()=>{const max=128;let w=img.width,h=img.height;const sc=Math.min(1,max/Math.max(w,h));w=Math.round(w*sc);h=Math.round(h*sc);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);dnPut(input,path,c.toDataURL('image/jpeg',0.8));dnRefresh(input);};img.src=r.result;};r.readAsDataURL(f);}
function dnAdd(el,arrPath,obj){if(!DN||!DN.rasc)return;let a=dnGet(DN.rasc,arrPath);if(!Array.isArray(a)){a=[];dnSet(DN.rasc,arrPath,a);}a.push(Object.assign({id:uid()},obj));dnMarca(el);dnRefresh(el);}
function dnDel(el,arrPath,idx){if(!DN||!DN.rasc)return;const a=dnGet(DN.rasc,arrPath)||[];a.splice(idx,1);dnMarca(el);dnRefresh(el);}
function subBox(title,inner,arrPath,idx){return `<div class="wiz-sub"><div class="sub-h">${title}</div><button type="button" class="mini-del" title="Remover" aria-label="Remover" onclick="dnDel(this,'${arrPath}',${idx})">${icoX}</button>${inner}</div>`;}
const dnNada=t=>`<div style="font-size:13px;color:var(--soft);margin-bottom:10px">${t}</div>`;
const dnBtnAdd=(arr,obj,txt)=>`<button type="button" class="btn btn-ghost btn-sm" onclick='dnAdd(this,"${arr}",${esc(JSON.stringify(obj))})'>${icoPlus} ${txt}</button>`;
const dnEhSocio=x=>(x.regime||'')==='Sócio';
/* as 16 seções: as mesmas perguntas e chaves da antiga anamnese */
const DN_SECOES=[
 {id:'seus-dados',g:'Perfil do usuário',t:'Seus dados',d:'Como você aparece no painel e nas mensagens.',dica:'Opcional. A foto aparece no seu painel.',ctx:'Como devemos te chamar no sistema? Esses dados aparecem no seu painel.',campos:['conta.nome','conta.whatsapp','conta.foto'],body:()=>
   `<div class="grid-2">`+fTxt('conta.nome','Seu nome','','Ex.: Sócio 1')+fTxt('conta.whatsapp','WhatsApp','','51 99999-9999')+`</div>`+fFoto('conta.foto','Sua foto')},
 {id:'identidade',g:'Identidade e equipe',t:'Identidade do negócio',d:'O básico do estabelecimento e o regime tributário.',dica:'O regime muda como calculamos impostos e encargos.',ctx:'O básico do seu estabelecimento e o regime tributário, que muda como calculamos impostos e encargos.',campos:['conta.restaurante','conta.tipoNegocio','fin.regime','fin.mei','fin.impostoFixo','fin.aliquota'],body:()=>
   `<div class="grid-2">`+fTxt('conta.restaurante','Nome do restaurante','','Ex.: Restaurante Demo')
   +fSel('conta.tipoNegocio','Tipo de negócio',['Buffet / por quilo','À la carte','Fast-food','Hamburgueria','Pizzaria','Cafeteria / Padaria','Bar / Petiscaria','Outro'])+`</div>`
   +fSeg('fin.regime','Regime tributário',[{v:'simples',l:'Simples'},{v:'presumido',l:'Presumido'},{v:'lucroReal',l:'Lucro Real'}])
   +fSeg('fin.mei','É MEI?',[{v:false,l:'Não'},{v:true,l:'Sim'}])
   +(dnV('fin.mei')?fMoney('fin.impostoFixo','Imposto fixo mensal (DAS)'):fNum('fin.aliquota','Alíquota efetiva de impostos','%, confirme com seu contador'))},
 {id:'socios',g:'Identidade e equipe',t:'Sócios e pró-labore',d:'Quem retira pró-labore.',dica:'INSS de 11% até o teto; sem FGTS, 13º ou férias.',ctx:'Cadastre os sócios que retiram pró-labore. Aplicamos INSS de 11% sobre o pró-labore (até o teto), sem FGTS, 13º ou férias. Eles aparecem na Folha de Pagamento.',campos:[],listas:[{p:'fin.funcionarios',f:dnEhSocio}],body:()=>{
   const all=dnV('fin.funcionarios')||[];const socios=all.map((f,idx)=>({f,idx})).filter(x=>x.f&&dnEhSocio(x.f));const pct=+((DN.modo==='admin'?((DN.fonte||{}).fin||{}).inssSocio:DB.fin.inssSocio))||11;
   return (socios.length?socios.map(({f,idx},n)=>{const inss=Math.min(+f.salario||0,8475.55)*(pct/100);return subBox('Sócio '+(n+1),
     `<div class="grid-2">`+fTxt('fin.funcionarios.'+idx+'.nome','Nome')+fTxt('fin.funcionarios.'+idx+'.cargo','Cargo','','Ex.: Sócio proprietário')+`</div>`
     +fMoney('fin.funcionarios.'+idx+'.salario','Pró-labore (retirada)','',true)
     +fFoto('fin.funcionarios.'+idx+'.foto','Foto')
     +`<div class="wiz-calc">Pró-labore: <b>${fmtBRL(+f.salario||0)}</b> · INSS (${fmtPct(pct)}): <b>${fmtBRL(inss)}</b> · <b style="color:var(--navy)">Líquido: ${fmtBRL((+f.salario||0)-inss)}</b></div>`,'fin.funcionarios',idx);}).join(''):dnNada('Nenhum sócio cadastrado.'))
   +dnBtnAdd('fin.funcionarios',{regime:'Sócio',categoria:'',nome:'',cargo:'Sócio',salario:0,premio:0,porFora:0,vales:0,consumo:0,beneficios:0,diaVenc:0,desde:ymNow(),pagosMes:{}},'Adicionar sócio');}},
 {id:'funcionarios',g:'Identidade e equipe',t:'Funcionários',d:'Equipe CLT, PJ e freelancer, a mesma da Folha.',dica:'Para CLT mostramos INSS, FGTS e provisões à parte.',ctx:'A equipe CLT, PJ e freelancer. Para CLT calculamos o "custo fantasma": INSS, FGTS e provisões (13º e férias) separados. É a mesma lista da Folha de Pagamento.',campos:[],listas:[{p:'fin.funcionarios',f:x=>!dnEhSocio(x)}],body:()=>{
   const all=dnV('fin.funcionarios')||[];const funcs=all.map((f,idx)=>({f,idx})).filter(x=>x.f&&!dnEhSocio(x.f));
   return (funcs.length?funcs.map(({f,idx},n)=>{const c=custoFuncionario(f);const isCLT=(f.regime||'CLT')==='CLT';return subBox('Funcionário '+(n+1),
     `<div class="grid-2">`+fTxt('fin.funcionarios.'+idx+'.nome','Nome')+fTxt('fin.funcionarios.'+idx+'.cargo','Cargo')+`</div>`
     +fSeg('fin.funcionarios.'+idx+'.regime','Regime',[{v:'CLT',l:'CLT'},{v:'PJ',l:'PJ'},{v:'Freelancer',l:'Freelancer'}])
     +`<div class="grid-2">`+fMoney('fin.funcionarios.'+idx+'.salario','Salário base','',true)+fMoney('fin.funcionarios.'+idx+'.premio','Prêmio','',true)+`</div>`
     +`<div class="grid-2">`+fMoney('fin.funcionarios.'+idx+'.vt','Vale transporte','',true)+fInt('fin.funcionarios.'+idx+'.diasTrabalhados','Dias trabalhados/mês','',true)+`</div>`
     +`<div class="grid-2">`+fInt('fin.funcionarios.'+idx+'.qtdVales','Qtd vales/dia','',true)+fMoney('fin.funcionarios.'+idx+'.custoRefeicaoDia','Custo refeição/dia','',true)+`</div>`
     +`<div class="wiz-calc">Salário + benefícios: <b>${fmtBRL(c.base+c.benef)}</b>${isCLT?` · INSS: <b>${fmtBRL(c.inss)}</b> · FGTS: <b>${fmtBRL(c.fgts)}</b> · Provisões 13º/férias: <b>${fmtBRL(c.prov)}</b>`:' · sem encargos (não CLT)'} · <b style="color:var(--navy)">Custo total: ${fmtBRL(c.total)}</b></div>`
     ,'fin.funcionarios',idx);}).join(''):dnNada('Nenhum funcionário cadastrado.'))
   +dnBtnAdd('fin.funcionarios',{regime:'CLT',categoria:'Atendimento',nome:'',cargo:'',salario:0,premio:0,porFora:0,vales:0,consumo:0,beneficios:0,vt:0,diasTrabalhados:22,qtdVales:0,custoRefeicaoDia:0,diaVenc:0,desde:ymNow(),pagosMes:{}},'Adicionar funcionário');}},
 {id:'imovel',g:'Infraestrutura',t:'Imóvel',d:'Custos do ponto comercial.',dica:'O IPTU anual é diluído por 12 no custo mensal.',ctx:'Custos com o ponto comercial. O IPTU anual é diluído por 12 no custo mensal.',campos:['fin.imovel.aluguel','fin.imovel.iptuAnual'],sync:['fixos'],body:()=>
   `<div class="grid-2">`+fMoney('fin.imovel.aluguel','Valor do aluguel (mensal)')+fMoney('fin.imovel.iptuAnual','Valor do IPTU (anual)')+`</div>`},
 {id:'utilidades',g:'Infraestrutura',t:'Utilidades básicas',d:'Custos mensais de operação do ponto.',dica:'Informe sempre o valor mensal.',ctx:'Custos mensais de operação do ponto.',campos:['fin.utilidades.energia','fin.utilidades.agua','fin.utilidades.internet','fin.utilidades.telefone','fin.utilidades.alarme','fin.utilidades.seguranca'],sync:['fixos'],body:()=>
   `<div class="grid-2">`+fMoney('fin.utilidades.energia','Energia elétrica')+fMoney('fin.utilidades.agua','Água / esgoto')+`</div>`
   +`<div class="grid-2">`+fMoney('fin.utilidades.internet','Internet')+fMoney('fin.utilidades.telefone','Telefone')+`</div>`
   +`<div class="grid-2">`+fMoney('fin.utilidades.alarme','Alarme')+fMoney('fin.utilidades.seguranca','Segurança / ronda')+`</div>`},
 {id:'servicos',g:'Infraestrutura',t:'Serviços recorrentes',d:'Serviços que se repetem todo mês.',dica:'Trimestral ou anual: divida pelo período (anual R$ 600 → R$ 50).',ctx:'Sempre informe o valor MENSAL. Se for trimestral ou anual, divida pelo período (ex.: anual R$ 600 → R$ 50/mês).',campos:['fin.servicosRec.dedetizacao','fin.servicosRec.lixo','fin.servicosRec.limpeza'],sync:['fixos'],body:()=>
   `<div class="grid-2">`+fMoney('fin.servicosRec.dedetizacao','Dedetização')+fMoney('fin.servicosRec.lixo','Lixo especial')+`</div>`
   +`<div class="grid-2">`+fMoney('fin.servicosRec.limpeza','Material de limpeza')+`</div>`},
 {id:'operacionais',g:'Infraestrutura',t:'Custos operacionais fixos',d:'Gás, óleo e descartáveis.',dica:'Tratar como fixo simplifica a precificação.',ctx:'Gás, óleo e descartáveis. Recomendamos tratar como fixo para simplificar a precificação.',campos:['fin.operacionais.gas','fin.operacionais.oleo','fin.operacionais.descartaveis'],sync:['fixos'],body:()=>
   `<div class="grid-2">`+fMoney('fin.operacionais.gas','Gás de cozinha (média)')+fMoney('fin.operacionais.oleo','Óleo / gordura (média)')+`</div>`
   +`<div class="grid-2">`+fMoney('fin.operacionais.descartaveis','Descartáveis (média)')+`</div>`},
 {id:'outros-servicos',g:'Infraestrutura',t:'Outros serviços mensais',d:'Outros serviços mensais contratados.',dica:'Só o que ainda não está nas seções acima.',ctx:'Serviços recorrentes mensais contratados que ainda não foram listados.',campos:[],listas:[{p:'fin.servicosMensais'}],sync:['fixos'],body:()=>{
   const a=dnV('fin.servicosMensais')||[];return (a.length?a.map((s,i)=>subBox('Serviço '+(i+1),
     `<div class="grid-2">`+fTxt('fin.servicosMensais.'+i+'.desc','Descrição','','Ex.: Manutenção do freezer')+fMoney('fin.servicosMensais.'+i+'.valor','Valor mensal')+`</div>`,'fin.servicosMensais',i)).join(''):dnNada('Nenhum serviço.'))
   +dnBtnAdd('fin.servicosMensais',{desc:'',valor:0},'Adicionar serviço');}},
 {id:'equipamentos',g:'Ativos e inteligência',t:'Equipamentos (depreciação)',d:'Grandes equipamentos e a depreciação mensal.',dica:'Vida útil padrão: 5 anos.',ctx:'Grandes equipamentos. Calculamos a depreciação mensal pela vida útil (padrão 5 anos).',campos:[],listas:[{p:'fin.equipamentos'}],sync:['fixos'],body:()=>{
   const a=dnV('fin.equipamentos')||[];return (a.length?a.map((e,i)=>{const anos=(+e.vidaUtilAnos||5)||5;const dep=(+e.valorPago||0)/(anos*12);return subBox('Equipamento '+(i+1),
     fTxt('fin.equipamentos.'+i+'.nome','Equipamento','','Ex.: Freezer')
     +`<div class="grid-2">`+fMoney('fin.equipamentos.'+i+'.valorPago','Valor pago','',true)+fInt('fin.equipamentos.'+i+'.vidaUtilAnos','Vida útil (anos)','',true)+`</div>`
     +`<div class="wiz-calc">Depreciação mensal: <b>${fmtBRL(dep)}</b></div>`,'fin.equipamentos',i);}).join(''):dnNada('Nenhum equipamento.'))
   +dnBtnAdd('fin.equipamentos',{nome:'',valorPago:0,vidaUtilAnos:5},'Adicionar equipamento');}},
 {id:'sistemas',g:'Ativos e inteligência',t:'Sistemas e administrativo',d:'Softwares, contabilidade e maquininha.',dica:'Custos administrativos mensais.',ctx:'Softwares, serviços contábeis e aluguel de maquininha: custos administrativos mensais.',campos:['fin.sistemas.software','fin.sistemas.contabil','fin.sistemas.aluguelMaquininha'],sync:['fixos'],body:()=>
   `<div class="grid-2">`+fMoney('fin.sistemas.software','Software / sistema (mensal)')+fMoney('fin.sistemas.contabil','Serviços contábeis')+`</div>`
   +`<div class="grid-2">`+fMoney('fin.sistemas.aluguelMaquininha','Aluguel maquininha')+`</div>`},
 {id:'veiculos',g:'Ativos e inteligência',t:'Veículos da operação',d:'Veículos da operação.',dica:'IPVA e seguro anuais são diluídos por 12.',ctx:'Custos com veículos da empresa. IPVA e seguro anuais são diluídos por 12.',campos:[],listas:[{p:'fin.veiculos'}],sync:['fixos'],body:()=>{
   const a=dnV('fin.veiculos')||[];return (a.length?a.map((v,i)=>subBox('Veículo '+(i+1),
     fTxt('fin.veiculos.'+i+'.nome','Veículo','','Ex.: Utilitário de entregas')
     +`<div class="grid-2">`+fMoney('fin.veiculos.'+i+'.parcela','Parcela / financiamento (mensal)')+fMoney('fin.veiculos.'+i+'.combustivel','Combustível / manutenção (mensal)')+`</div>`
     +`<div class="grid-2">`+fMoney('fin.veiculos.'+i+'.ipvaAnual','IPVA (anual)')+fMoney('fin.veiculos.'+i+'.seguroAnual','Seguro (anual)')+`</div>`,'fin.veiculos',i)).join(''):dnNada('Nenhum veículo.'))
   +dnBtnAdd('fin.veiculos',{nome:'',parcela:0,ipvaAnual:0,seguroAnual:0,combustivel:0},'Adicionar veículo');}},
 {id:'marketing',g:'Marketing e vendas',t:'Estrutura de marketing',d:'Investimento fixo mensal em mídia e tráfego.',dica:'Adicione quantos canais precisar.',ctx:'Investimento fixo mensal. Adicione quantos canais de mídia e tráfego quiser (Meta Ads, Google Ads, outdoor, rádio…).',campos:['fin.marketing.agencia','fin.marketing.brindeUnit','fin.marketing.brindeQtd'],listas:[{p:'fin.marketing.canais'}],sync:['fixos'],body:()=>{
   const a=dnV('fin.marketing.canais')||[];return `<div class="grid-2">`+fMoney('fin.marketing.agencia','Agência / freelancer')+`</div>`
   +`<label style="display:block;font-size:13px;font-weight:600;margin:6px 0 8px">Canais de mídia / tráfego</label>`
   +(a.length?a.map((c,i)=>subBox('Canal '+(i+1),
     `<div class="grid-2">`+fTxt('fin.marketing.canais.'+i+'.nome','Canal','','Ex.: Meta Ads, Google Ads, rádio…')+fMoney('fin.marketing.canais.'+i+'.valor','Investimento mensal')+`</div>`,'fin.marketing.canais',i)).join(''):dnNada('Nenhum canal de mídia.'))
   +dnBtnAdd('fin.marketing.canais',{nome:'',valor:0},'Adicionar canal')
   +`<div class="grid-2">`+fMoney('fin.marketing.brindeUnit','Custo do brinde (unitário)')+fInt('fin.marketing.brindeQtd','Brindes por mês')+`</div>`;}},
 {id:'marketplaces',g:'Marketing e vendas',t:'Marketplaces (delivery)',d:'Seus canais de venda por delivery.',dica:'Até 3 canais; comissão e % das vendas entram na precificação.',ctx:'Seus canais de venda por delivery. A comissão e o % das vendas entram na precificação (até 3 canais).',campos:[],listas:[{p:'fin.marketplaces'}],sync:['canais'],body:()=>{
   const a=dnV('fin.marketplaces')||[];return (a.length?a.map((m,i)=>subBox('Canal '+(i+1),
     fTxt('fin.marketplaces.'+i+'.plataforma','Plataforma','','Ex.: iFood')
     +`<div class="grid-2">`+fMoney('fin.marketplaces.'+i+'.mensalidade','Mensalidade fixa')+fNum('fin.marketplaces.'+i+'.comissao','Comissão','%')+`</div>`
     +`<div class="grid-2">`+fNum('fin.marketplaces.'+i+'.pctVendas','% das vendas totais','%')+`</div>`,'fin.marketplaces',i)).join(''):dnNada('Nenhum canal.'))
   +dnBtnAdd('fin.marketplaces',{plataforma:'',mensalidade:0,comissao:27,pctVendas:0},'Adicionar canal');}},
 {id:'cartao',g:'Marketing e vendas',t:'Taxas de cartão',d:'Maquininhas e taxas de débito e crédito.',dica:'Opcional, mas ajuda a calcular o custo de recebimento.',ctx:'Suas maquininhas e as taxas de débito e crédito.',campos:[],listas:[{p:'fin.operadorasCartao'}],sync:['cartao'],body:()=>{
   const a=dnV('fin.operadorasCartao')||[];return (a.length?a.map((o,i)=>subBox('Operadora '+(i+1),
     fTxt('fin.operadorasCartao.'+i+'.operadora','Operadora','','Ex.: Maquininha 1')
     +`<div class="grid-2">`+fNum('fin.operadorasCartao.'+i+'.taxaDebito','Taxa débito','%')+fNum('fin.operadorasCartao.'+i+'.taxaCredito','Taxa crédito','%')+`</div>`,'fin.operadorasCartao',i)).join(''):dnNada('Nenhuma operadora.'))
   +dnBtnAdd('fin.operadorasCartao',{operadora:'',taxaDebito:0,taxaCredito:0},'Adicionar operadora');}},
 {id:'outros-fixos',g:'Marketing e vendas',t:'Outros custos fixos',d:'Outros custos fixos mensais.',dica:'Só o que não foi listado nas outras seções.',ctx:'Qualquer outro custo fixo mensal que não foi listado. Eles aparecem em Financeiro → Custos Fixos (as linhas que as seções acima geram sozinhas ficam só lá).',campos:[],listas:[{p:'fin.custosFixos',f:x=>!x.auto}],body:()=>{
   const a=dnV('fin.custosFixos')||[];const its=a.map((c,i)=>({c,i})).filter(x=>x.c&&!x.c.auto);
   return (its.length?its.map(({c,i},n)=>subBox('Custo '+(n+1),
     `<div class="grid-2">`+fTxt('fin.custosFixos.'+i+'.nome','Descrição','','Ex.: Manutenção predial')+fMoney('fin.custosFixos.'+i+'.valor','Valor mensal')+`</div>`,'fin.custosFixos',i)).join(''):dnNada('Nenhum custo extra.'))
   +dnBtnAdd('fin.custosFixos',{nome:'',valor:0,grupo:'Despesas Gerais',sub:dnNaFonte(()=>(((DB.categorias||{})['Despesas Gerais'])||{subs:[]}).subs[0]||''),diaVenc:0,desde:ymNow(),forma:''},'Adicionar custo');}},
];
/* logo: cartão próprio (imagem à direita e menu Trocar/Remover); grava na hora (Storage), pelo mesmo caminho de Configurações → Conta e do Cadastro do cliente */
function dnLogoCardHTML(){let nome,lg,onFile,onRem,st;
  if(DN&&DN.modo==='admin'){const o=(typeof ADMIN_ORGS!=='undefined'?ADMIN_ORGS:[]).find(x=>x.id===DN.orgId)||{id:DN.orgId,dados:DN.fonte};
    lg=(o.dados&&o.dados.conta&&('logo' in o.dados.conta))?orgLogo(o):orgLogo({dados:DN.fonte||{}});   // a logo grava na hora e atualiza a lista do admin
    nome=orgNomeExib(o);onFile=`cadLogoArquivo('${o.id}',this)`;onRem=`cadLogoRemover('${o.id}')`;st='cad_logo_st';}
  else{DB.conta=DB.conta||{};nome=DB.conta.restaurante||(typeof ORG!=='undefined'&&ORG&&ORG.nome)||'';lg=orgLogo({dados:DB});onFile='contaLogoArquivo(this)';onRem='contaLogoRemover()';st='conta_logo_st';}
  const menu=`<label class="btn btn-ghost btn-sm" style="cursor:pointer">${lg?'Trocar logo':'Enviar logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/svg+xml" style="display:none" onchange="${onFile}"></label>${lg?`<button type="button" class="btn btn-ghost btn-sm" onclick="${onRem}">Remover logo</button>`:''}`;
  return `<section class="card dn-card dn-logo${DN.ativa==='identidade'?' dn-ativa':''}" data-dn-para="identidade">
    <div class="dn-logo-row"><div class="dn-card-h"><div class="dn-ttl">Logo do restaurante</div><div class="dn-desc">Aparece no menu e nas folhas impressas.</div></div>${orgAvatarHTML(nome,lg,64)}${ddMais(menu,'⋯')}</div>
    <div class="dn-rod"><span class="dn-dica">PNG, JPG, WEBP ou SVG. Sem logo, aparecem as iniciais.</span><span id="${st}" class="dn-st"></span></div></section>`;}

/* ---- página (padrão de configurações: lista de seções ao lado, um cartão por seção com título, campos e rodapé com o Salvar) ---- */
/* quanto já está preenchido: só informa (ponto cheio ou vazio), nada obriga a preencher (#104) */
function dnResumo(sec){let n=0;(sec.campos||[]).forEach(p=>{const v=dnV(p);if(v!=null&&v!==''&&v!==0&&v!==false)n++;});
  (sec.listas||[]).forEach(l=>{n+=(dnV(l.p)||[]).filter(x=>x&&typeof x==='object'&&(!l.f||l.f(x))).length;});
  return {n};}
function dnSecHTML(i){const s=DN_SECOES[i];const suj=dnSujo(s);const salv=DN.salvando&&DN.salvando[i];
  let corpo='';try{corpo=dnNaFonte(()=>s.body());}catch(e){corpo=dnNada('Não foi possível mostrar esta seção.');try{errRegistrar((e&&e.message)||e,'dados-negocio:'+s.id,e&&e.stack);}catch(e2){}}
  return `<section class="card dn-sec dn-card${DN.ativa===s.id?' dn-ativa':''}" id="dn_${s.id}" data-dn-sec="${i}" data-dn-id="${s.id}" data-dn-para="${s.id}">
    <div class="dn-card-h"><div class="dn-ttl">${s.t}</div><div class="dn-desc">${s.d||''}</div></div>
    <div class="dn-body">${corpo}</div>
    <div class="dn-rod"><span class="dn-dica">${s.dica||''}</span><span class="dn-st" data-dn-st>${salv?'Salvando…':suj?'Alterações não salvas':''}</span><button type="button" class="btn btn-primary btn-sm" data-dn-salvar onclick="dnSalvar(${i})" ${suj&&!salv?'':'disabled'}>Salvar</button></div>
  </section>`;}
function dnPaginaInner(){
  if(!DN)return '';
  if(DN.carregando)return `<div class="dn-intro"><div class="desc">Carregando os dados do negócio…</div></div>`;
  if(DN.erro)return `<div class="card card-pad dn-intro"><div class="alert alert-red">${icoWarn}<div>Não foi possível carregar os dados do negócio: ${esc(DN.erro)}</div></div><button class="btn btn-ghost btn-sm" style="margin-top:10px" onclick="DN=null;renderAdminMain()">Tentar de novo</button></div>`;
  if(!DN.ativa||!DN_SECOES.some(s=>s.id===DN.ativa))DN.ativa=DN_SECOES[0].id;
  const grupos=[];DN_SECOES.forEach((s,i)=>{let g=grupos.find(x=>x.g===s.g);if(!g)grupos.push(g={g:s.g,its:[]});g.its.push(i);});
  const adm=DN.modo==='admin';
  const rail=`<nav class="dn-rail" aria-label="Seções dos dados do negócio">${grupos.map(g=>`<div class="dn-rail-g">${esc(g.g)}</div>${g.its.map(i=>{const s=DN_SECOES[i],r=dnResumo(s);return `<a href="#dn_${s.id}" data-dn-rail="${s.id}" class="${DN.ativa===s.id?'on':''}" aria-current="${DN.ativa===s.id?'page':'false'}" onclick="dnIrPara('${s.id}');return false"><i class="dn-pt${r.n?' on':''}${dnSujo(s)?' sujo':''}" aria-hidden="true"></i><span>${s.t}</span></a>`;}).join('')}`).join('')}</nav>`;
  const abas=`<div class="dn-subabas-bar">${subabasHTML(DN_SECOES.map(s=>[s.id,s.t,{pos:`<i class="dn-pt sujo dn-pt-s" style="margin-left:6px;display:${dnSujo(s)?'inline-block':'none'}" aria-hidden="true"></i>`}]),DN.ativa,k=>`dnIrPara('${k}')`,{cls:'dn-subabas',rot:'Seções dos dados do negócio'})}</div>`;
  return `<div class="dn-intro"><div class="ttl">Dados do negócio</div>
      <div class="desc">${adm?'Você está preenchendo pelo cliente. Cada cartão grava só o que você mudou.':'Preencha quando quiser: nada aqui é obrigatório. A Lidera também pode preencher para você.'}</div></div>
    ${abas}
    <div class="dn-wrap">${rail}<div class="dn-main">${dnLogoCardHTML()}${DN_SECOES.map((s,i)=>dnSecHTML(i)).join('')}</div></div>`;}
/* indicadores da seção e do índice: preenchido, vazio, não salvo */
function dnIndic(i){const s=DN_SECOES[i];if(!DN||!DN.rasc||!s)return;const suj=dnSujo(s),r=dnResumo(s);
  document.querySelectorAll(`[data-dn-rail="${s.id}"] .dn-pt`).forEach(p=>{p.classList.toggle('on',r.n>0);p.classList.toggle('sujo',suj);});
  document.querySelectorAll(`.dn-subabas [data-aba="${s.id}"] .dn-pt`).forEach(p=>{p.style.display=suj?'inline-block':'none';});}
function dnRender(){const el=document.getElementById('dn_page');if(el)el.innerHTML=dnPaginaInner();}
/* app: Configurações → Dados do negócio */
function dnPaginaApp(){normData();const org=(typeof ORG!=='undefined'&&ORG&&ORG.id)||'local';
  if(!DN||DN.modo!=='app'||DN.orgId!==org)dnMontar('app',org,DB);else dnRebaseLimpos();
  return `<div id="dn_page">${dnPaginaInner()}</div>`;}
/* engrenagem do rodapé do menu (e atalhos): abre Configurações já em Dados do negócio */
function dnAbrir(secId){contaTab='negocio';try{toggleSidebar(false);}catch(e){}go('conta');if(secId)setTimeout(()=>dnIrPara(secId),60);}
function dnIrPara(id){if(!DN||!DN.rasc)return;if(!DN_SECOES.some(x=>x.id===id))return;DN.ativa=id;
  document.querySelectorAll('[data-dn-para]').forEach(e=>e.classList.toggle('dn-ativa',e.dataset.dnPara===id));
  document.querySelectorAll('.dn-rail a').forEach(a=>{const on=a.dataset.dnRail===id;a.classList.toggle('on',on);a.setAttribute('aria-current',on?'page':'false');});
  const sb=document.querySelector('.dn-subabas');if(sb){sb.querySelectorAll('button').forEach(b=>{const on=b.dataset.aba===id;b.classList.toggle('on',on);b.setAttribute('aria-selected',on);});
    const on=sb.querySelector('button.on');if(on)try{on.scrollIntoView({inline:'center',block:'nearest'});}catch(e){}}
  const w=document.querySelector('.dn-wrap');if(w&&w.getBoundingClientRect().top<0)try{w.scrollIntoView({block:'start'});}catch(e){}
  const el=document.getElementById('dn_'+id);const f=el&&el.querySelector('input:not([type=file]),select');if(f&&!ehMobile())try{f.focus({preventScroll:true});}catch(e){}}
function dnIdx(el){const s=el&&el.closest?el.closest('[data-dn-sec]'):null;return s?+s.dataset.dnSec:-1;}
function dnMarca(el){const i=typeof el==='number'?el:dnIdx(el);if(i<0)return;const box=document.querySelector(`[data-dn-sec="${i}"]`);if(!box)return;
  const suj=dnSujo(DN_SECOES[i]),salv=DN.salvando&&DN.salvando[i];const st=box.querySelector('[data-dn-st]'),bt=box.querySelector('[data-dn-salvar]');
  if(st)st.textContent=salv?'Salvando…':suj?'Alterações não salvas':'';if(bt)bt.disabled=!suj||!!salv;dnIndic(i);}
/* redesenha só a seção (recalcula os totais), devolvendo o foco ao campo em que a pessoa estava */
function dnRefresh(x){const i=typeof x==='number'?x:dnIdx(x);if(i<0)return;
  setTimeout(()=>{const box=document.querySelector(`[data-dn-sec="${i}"]`);if(!box||!DN)return;const a=document.activeElement;
    const p=(a&&box.contains(a)&&a.dataset)?a.dataset.p:null;let ss=null;try{ss=[a.selectionStart,a.selectionEnd];}catch(e){}
    box.outerHTML=dnSecHTML(i);dnIndic(i);
    if(p){const n=document.querySelector(`[data-dn-sec="${i}"] [data-p="${p}"]`);if(n){try{n.focus({preventScroll:true});if(ss&&ss[0]!=null)n.setSelectionRange(ss[0],ss[1]);}catch(e){}}}},0);}
function dnSalvar(i){const sec=DN_SECOES[i];if(!DN||!sec||!dnSujo(sec))return;
  if(DN.modo==='admin')return dnAdminSalvar(i);
  normData();const mudou=dnAplica(DB,DN.base,DN.rasc,sec);
  if(mudou){if(sec.sync)dnSync(sec.sync);save();}
  dnRebaseSec(sec,DB);
  const box=document.querySelector(`[data-dn-sec="${i}"]`);if(box)box.outerHTML=dnSecHTML(i);dnIndic(i);
  if(sec.campos.some(p=>p.indexOf('conta.')===0))try{renderFoot();}catch(e){}
  toast(sec.t+': salvo');}
/* ---- admin (Cadastro do cliente → Dados do negócio): lê o dados inteiro; grava só o que mudou, com trava ---- */
async function dnAdminLer(orgId){const r=await sb.from('organizacoes').select('dados').eq('id',orgId).single();if(r.error)throw r.error;return (r.data&&r.data.dados)||{};}
function dnAdminHTML(o){
  if(!DN||DN.modo!=='admin'||DN.orgId!==o.id){DN={modo:'admin',orgId:o.id,carregando:true,salvando:{}};const id=o.id;
    Promise.resolve().then(()=>dnAdminLer(id)).then(d=>{if(DN&&DN.orgId===id){dnMontar('admin',id,d);dnRender();}})
      .catch(e=>{if(DN&&DN.orgId===id){DN.carregando=false;DN.erro=(e&&e.message)||String(e);dnRender();}});}
  return `<div id="dn_page">${dnPaginaInner()}</div>`;}
async function dnAdminSalvar(i){const sec=DN_SECOES[i];const ctx=DN;if(!ctx||ctx.salvando[i])return;
  const base=dnClone(ctx.base),rasc=dnClone(ctx.rasc);ctx.salvando[i]=true;dnMarca(i);
  try{const dados=await orgDadosAplicar(ctx.orgId,d=>{const m=dnAplica(d,base,rasc,sec);if(m&&sec.sync)withDB(d,()=>dnSync(sec.sync));return !!m;});
    if(DN!==ctx)return;ctx.fonte=dados;ctx.salvando[i]=false;
    // o que mudou no rascunho durante a gravação continua como "não salvo"
    const depois=dnClone(ctx.rasc);dnRebaseSec(sec,dados);
    if(dnSecVal(depois,sec)!==dnSecVal(rasc,sec)){sec.campos.forEach(p=>dnSet(ctx.rasc,p,dnClone(dnGet(depois,p))));(sec.listas||[]).forEach(l=>dnSet(ctx.rasc,l.p,dnClone(dnGet(depois,l.p))));}
    const o=(typeof ADMIN_ORGS!=='undefined'?ADMIN_ORGS:[]).find(x=>x.id===ctx.orgId);
    if(o&&sec.campos.some(p=>p.indexOf('conta.')===0)){o.dados=o.dados||{};o.dados.conta=Object.assign({},o.dados.conta||{},dados.conta||{});try{renderAdminList();}catch(e){}}
    const box=document.querySelector(`[data-dn-sec="${i}"]`);if(box)box.outerHTML=dnSecHTML(i);dnIndic(i);toast(sec.t+': salvo no cliente');}
  catch(e){if(DN===ctx){ctx.salvando[i]=false;dnMarca(i);}toast('Não foi possível salvar: '+((e&&e.message)||e));}}

applyTheme((function(){try{return localStorage.getItem('flow_theme')||'light';}catch(e){return 'light';}})());
if(temaAtual())aplicarTema(temaAtual());
if(sb)sb.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){RECOVERY=true;telaNovaSenha();}});
