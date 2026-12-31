/* ===================== ESTOQUE · ENTRADAS E SAÍDAS (kardex) =====================
   Livro de movimentações por produto. O saldo (ins.estoqueAtual) é sempre o resultado do livro:
   compra lançada = entrada; venda baixada pela ficha técnica = saída; desperdício = perda;
   contagem física = ajuste (a diferença entre o teórico e o contado é a divergência).
   Custo médio ponderado (ins.cmp) recalculado a cada entrada. Tudo na unidade de compra do produto.
   ARMAZÉNS: cada movimento tem um armazém (m.arm). O saldo por local fica em ins.estoquePor {arm: qtd};
   ins.estoqueAtual continua sendo o total, então mínimo, lista de compras e CMV não mudam.
   Com um armazém só ("principal") nada aparece de diferente na tela.
   SUBPRODUTOS: preparado com estocavel=true tem estoque próprio (porcionado). Entra pela Produção
   (baixa os brutos) e a venda baixa o subproduto, não o bruto. Preparado comum continua sem estoque. */
const EST_TIPOS={entrada:['Entrada','tag-green',1],saida:['Saída',  'tag-amber',-1],venda:['Venda','tag-navy',-1],perda:['Perda','tag-red',-1],ajuste:['Ajuste','tag-gray',0],producao:['Produção','tag-gold',0],transf:['Transferência','tag-navy',0]};
const EST_MOTIVOS_SAIDA=['Uso interno / refeição da equipe','Transferência para outra unidade','Cortesia / degustação','Amostra para fornecedor','Outros'];
const EST_ARM_PRINCIPAL='principal';
function estCfg(){DB.fin=DB.fin||{};if(!DB.fin.estoqueCfg)DB.fin.estoqueCfg={entradas:true,perdas:true,vendas:true};const c=DB.fin.estoqueCfg;if(!c.armVendas)c.armVendas=EST_ARM_PRINCIPAL;if(!c.armEntrada)c.armEntrada=EST_ARM_PRINCIPAL;return c;}
function estArmCurto(a){const n=(a&&a.nome)||'';return a&&a.id===EST_ARM_PRINCIPAL&&/^estoque principal$/i.test(n.trim())?'Principal':n;}
function estArmazens(){DB.fin=DB.fin||{};if(!Array.isArray(DB.fin.armazens)||!DB.fin.armazens.length)DB.fin.armazens=[{id:EST_ARM_PRINCIPAL,nome:'Estoque principal'}];if(!DB.fin.armazens.some(a=>a.id===EST_ARM_PRINCIPAL))DB.fin.armazens.unshift({id:EST_ARM_PRINCIPAL,nome:'Estoque principal'});return DB.fin.armazens;}
function estArm(id){return estArmazens().find(a=>a.id===id)||null;}
function estArmNome(id){if(id&&/^org:/.test(id)){const u=(DONO_UNIDADES||[]).find(x=>'org:'+x.id===id)||(typeof ADMIN_ORGS!=='undefined'?ADMIN_ORGS.find(x=>'org:'+x.id===id):null);if(u)return orgNomeExib(u);const t=estTransfs().find(x=>x.para===id||x.de===id);return (t&&(t.para===id?t.paraNome:t.deNome))||'outra unidade';}
  const a=estArm(id);return a?a.nome:(id===EST_ARM_PRINCIPAL?'Estoque principal':(id||'?'));}
function estUnidadesDestino(){if(!ORG)return [];
  if(DONO_MODE)return (DONO_UNIDADES||[]).filter(u=>u.id!==ORG.id&&u.status!=='suspenso');
  if(ADMIN_MODE&&typeof ADMIN_ORGS!=='undefined'){const me=ADMIN_ORGS.find(x=>x.id===ORG.id);const g=me&&grupoDe(me);return g?grupoUnidades(g).filter(u=>u.id!==ORG.id&&u.status!=='suspenso'):[];}
  return [];}
function estTransfEntreUnidades(){return !!(ORG&&estUnidadesDestino().length>=1);}
function estTransfParaSelect(sel){const arms=estArmazens();const us=estTransfEntreUnidades()?estUnidadesDestino():[];
  return `<select class="input" id="tr_para" onchange="estTransfDraft.para=this.value;estTransfLinhas()">${arms.length>1||!us.length?`<optgroup label="Armazéns desta unidade">${arms.map(a=>`<option value="${esc(a.id)}" ${a.id===sel?'selected':''}>${esc(a.nome)}</option>`).join('')}</optgroup>`:''}${us.length?`<optgroup label="Outra unidade do grupo">${us.map(u=>`<option value="org:${u.id}" ${'org:'+u.id===sel?'selected':''}>${esc(orgNomeExib(u))}</option>`).join('')}</optgroup>`:''}</select>`;}
function estEnsureSubTransf(){const c=DB.categorias&&DB.categorias['CMV'];if(c){c.subs=c.subs||[];if(!c.subs.includes('Transferência entre unidades'))c.subs.push('Transferência entre unidades');}}
function estMultiArm(){return estArmazens().length>1;}
/* Categoria (grupo › subcategoria do produto) liberada em quais setores. Sem vínculo = em todos. Produto pode ter exceção própria (ins.setores). */
function catSetoresMap(){DB.fin=DB.fin||{};if(!DB.fin.catSetores||typeof DB.fin.catSetores!=='object')DB.fin.catSetores={};return DB.fin.catSetores;}
function catSetorKey(grupo,sub){return (grupo||'CMV')+'|'+(sub||'');}
/* estoque de entrada por subcategoria (ex.: Vinhos entram direto na Adega). Padrão: armazém de entrada dos parâmetros. */
function catEntradaMap(){DB.fin=DB.fin||{};if(!DB.fin.catEntrada||typeof DB.fin.catEntrada!=='object')DB.fin.catEntrada={};return DB.fin.catEntrada;}
function catEntradaDe(grupo,sub){const a=catEntradaMap()[catSetorKey(grupo,sub)];return (a&&estArm(a))?a:'';}
function catEntradaSet(grupo,sub,arm){const m=catEntradaMap();const k=catSetorKey(grupo,sub);if(arm&&estArm(arm)&&arm!==EST_ARM_PRINCIPAL)m[k]=arm;else delete m[k];save();toast(sub+': entra em '+estArmNome(arm||EST_ARM_PRINCIPAL));}
function estArmEntradaDe(ins){if(!ins)return estCfg().armEntrada;return estArmValido((ins.armPadrao)||catEntradaDe(ins.grupo||'CMV',ins.sub||ins.cat||'')||estCfg().armEntrada);}
function catSetoresDe(grupo,sub){const l=catSetoresMap()[catSetorKey(grupo,sub)];return Array.isArray(l)?l.filter(id=>estArm(id)):[];}
function catSetorToggle(grupo,sub,arm){const m=catSetoresMap();const k=catSetorKey(grupo,sub);let l=Array.isArray(m[k])?m[k].slice():[];const tira=l.includes(arm);l=tira?l.filter(x=>x!==arm):l.concat([arm]);if(l.length)m[k]=l;else delete m[k];save();toast((tira?'Tirado de ':'Liberado em ')+estArmNome(arm)+': '+sub+' · '+nProdutosDaSub(grupo,sub)+' produto(s)');}
/* Regra (reunião 14/10): a categoria define o padrão; o produto com "Disponível nos setores" preenchido sobrepõe.
   Setor CONFIGURADO (tem ao menos uma subcategoria vinculada a ele) mostra só o que está vinculado a ele.
   Setor sem nenhum vínculo mostra tudo o que não foi vinculado a outro setor (não quebra quem não configurou). O principal vê tudo. */
function setorConfigurado(arm){const m=catSetoresMap();for(const k in m){const l=m[k];if(Array.isArray(l)&&l.includes(arm))return true;}return false;}
function prodNoSetor(ins,arm){if(!ins||!arm||arm===EST_ARM_PRINCIPAL||!estMultiArm())return true;
  if(Array.isArray(ins.setores)&&ins.setores.length)return ins.setores.includes(arm);   // exceção do produto
  if(ins.tipo==='preparado'&&ins.estocavel)return true;   // subproduto produzido na casa: pode ser requisitado e devolvido por qualquer setor
  const l=catSetoresDe(ins.grupo||'CMV',ins.sub||ins.cat||'');if(l.length)return l.includes(arm);return !setorConfigurado(arm);}
function podeEditarSetoresProduto(){return !MEMBRO_PERMS||MEMBRO_NIVEL==='admin'||MEMBRO_NIVEL==='gerente';}
function nProdutosDaSub(grupo,sub){return Object.values(DB.insumos).filter(i=>(i.grupo||'CMV')===(grupo||'CMV')&&(i.sub||i.cat||'')===sub).length;}
function setoresSemPrincipal(){return estArmazens().filter(a=>a.id!==EST_ARM_PRINCIPAL);}
function estArmValido(id){return estArm(id)?id:EST_ARM_PRINCIPAL;}
function estArmSelect(id,sel,attrs,extra){const lista=meusSetores()?armazensPermitidos():estArmazens();return `<select class="input" id="${id}" ${attrs||''}>${sel===''?'<option value="" selected disabled>Escolha o armazém</option>':''}${lista.map(a=>`<option value="${esc(a.id)}" ${a.id===sel?'selected':''}>${esc(a.nome)}</option>`).join('')}${extra||''}</select>`;}
function estEstocavel(ins){return !!(ins&&(ins.tipo!=='preparado'||ins.estocavel));}   // tem estoque próprio?
function estPor(ins){if(!ins.estoquePor||typeof ins.estoquePor!=='object')ins.estoquePor={[EST_ARM_PRINCIPAL]:+ins.estoqueAtual||0};return ins.estoquePor;}
function estSaldoArm(ins,arm){return +(estPor(ins)[arm||EST_ARM_PRINCIPAL])||0;}
function estSyncPor(ins){const p=estPor(ins);const soma=Object.values(p).reduce((s,v)=>s+(+v||0),0);const tot=+ins.estoqueAtual||0;const d=estR(tot-soma,3);if(d)p[EST_ARM_PRINCIPAL]=estR((+p[EST_ARM_PRINCIPAL]||0)+d,3);return p;}
/* aplica um delta no saldo de um armazém e recalcula o total */
function estAplicaSaldo(ins,arm,delta){arm=arm||EST_ARM_PRINCIPAL;const p=estSyncPor(ins);p[arm]=estR((+p[arm]||0)+(+delta||0),3);if(!p[arm]&&arm!==EST_ARM_PRINCIPAL)delete p[arm];ins.estoqueAtual=estR(Object.values(p).reduce((s,v)=>s+(+v||0),0),3);return ins.estoqueAtual;}
function estMovs(){if(!Array.isArray(DB.estoqueMov))DB.estoqueMov=[];return DB.estoqueMov;}
function estCustoAtual(ins){if(!ins)return 0;if(+ins.cmp>0)return +ins.cmp;if(ins.tipo==='preparado')return custoInsumoBase(ins)*(TO_BASE[ins.uni]||1);return custoUnitCompra(ins);}   // custo por unidade de compra (subproduto: receita ÷ rendimento até ter produção)
function estR(v,d){const p=Math.pow(10,d==null?3:d);return Math.round((+v||0)*p)/p;}
/* registra UM movimento e aplica no saldo. q sempre positivo; o sinal vem do tipo (ajuste/transf/producao usam opts.delta com sinal). */
function estMov(tipo,insumoId,q,opts){opts=opts||{};const ins=DB.insumos[insumoId];if(!ins||!estEstocavel(ins))return null;
  const T=EST_TIPOS[tipo];if(!T)return null;const comSinal=(tipo==='ajuste'||tipo==='transf'||tipo==='producao');let delta=comSinal?(+opts.delta||0):(Math.abs(+q||0)*T[2]);
  if(!delta)return null;
  const cfg=estCfg();const arm=estArmValido(opts.arm||(tipo==='entrada'?estArmEntradaDe(ins):tipo==='venda'?cfg.armVendas:EST_ARM_PRINCIPAL));
  const antes=+ins.estoqueAtual||0;let custo=opts.gratis?0:((+opts.custo>0)?+opts.custo:estCustoAtual(ins));
  if((tipo==='entrada'||(tipo==='producao'&&delta>0)||(tipo==='transf'&&opts.cmpEntrada))&&delta>0){const base=Math.max(0,antes);const cmpAntes=estCustoAtual(ins);ins.cmp=estR((base*cmpAntes+delta*custo)/(base+delta),4);}   // custo médio ponderado
  estAplicaSaldo(ins,arm,delta);
  const m={id:uid(),data:opts.data||hojeISO(),hora:opts.hora||new Date().toTimeString().slice(0,5),tipo,insumoId,q:estR(delta,3),custo:estR(custo,4),valor:estR(Math.abs(delta)*custo,2),saldo:ins.estoqueAtual,arm,saldoArm:estSaldoArm(ins,arm),origem:opts.origem||'manual',refId:opts.refId||'',motivo:opts.motivo||'',obs:opts.obs||''};
  const au=estAutor();if(au.por)m.por=au.por;if(au.porId)m.porId=au.porId;   // #187: quem lançou (o autor de quem chamou, sempre)
  if(opts.negConf)m.negConf={por:au.por,em:new Date().toISOString()};   // #260: o aviso de saldo negativo foi visto e confirmado
  if(opts.armDe)m.armDe=opts.armDe;if(opts.armPara)m.armPara=opts.armPara;if(opts.gratis)m.gratis=true;
  estMovs().push(m);return m;}
/* #187: quem lança ou desfaz um movimento. Membro da equipe = o nome dele; dono = nome da conta; Lidera/consultor no app do
   cliente = o nome (ou e-mail) do perfil, nunca o nome do dono. porId = id do login, quando há sessão. */
function estAutor(){let por='';const adm=PERFIL&&(PERFIL.papel==='admin'||PERFIL.papel==='consultor');
  try{por=adm?(PERFIL.nome||PERFIL.email||''):quemSou();}catch(e){}return {por:String(por||'').trim(),porId:String((PERFIL&&PERFIL.id)||'')};}
function estMovsDesfeitos(){if(!Array.isArray(DB.estoqueMovDesfeitos))DB.estoqueMovDesfeitos=[];return DB.estoqueMovDesfeitos;}
/* guarda o movimento desfeito com quem desfez e quando (fica nos 1500 mais recentes) */
function estDesfeitoReg(m){const L=estMovsDesfeitos();const au=estAutor();const r=Object.assign({},m,{desfeitoPor:au.por,desfeitoEm:new Date().toISOString()});if(au.porId)r.desfeitoPorId=au.porId;
  const i=L.findIndex(x=>x.id===m.id);if(i>=0)L[i]=r;else L.push(r);if(L.length>1500)L.splice(0,L.length-1500);}
/* movimento que pesou no custo médio (a mesma condição do estMov): entrada, produção que entra e recebimento de outra unidade */
function estMovPesa(m){return !!m&&m.q>0&&(m.tipo==='entrada'||m.tipo==='producao'||(m.tipo==='transf'&&String(m.armDe||'').indexOf('org:')===0));}
/* Custo médio do produto como se o movimento arr[i] nunca tivesse entrado; com custoNovo>0, como se tivesse entrado a esse custo.
   A conta sai do próprio livro, sem depender do custo médio de hoje (que pode ter sido refeito por edições da nota):
   - o custo médio de antes da entrada é o custo gravado no movimento anterior do produto (saída, venda, ajuste e transferência
     levam o custo médio do momento); entrada com o estoque zerado vale o custo dela;
   - entradas seguidas são refeitas a partir daí, com o saldo de cada momento (o de hoje menos tudo o que veio depois).
   Devolve null quando o livro não serve de base: quem chama deixa o custo médio como está. Isso acontece quando o livro não tem
   de onde tirar, quando o custo médio de hoje não cabe no que o livro explica (produto que trocou de unidade ou de embalagem
   depois das entradas, custo ajustado por fora) ou quando o resultado sai fora da escala das outras entradas do produto:
   refazer a conta por um livro em outra escala trocaria um número certo por um errado.
   0 = produto sem custo médio próprio (volta a valer o preço da última compra). */
function estCmpRefaz(arr,i,custoNovo){const m=arr[i];const ins=m&&DB.insumos[m.insumoId];if(!ins||!estMovPesa(m))return null;
  const meus=[];let pos=-1;for(let k=0;k<arr.length;k++){const x=arr[k];if(x.insumoId!==m.insumoId)continue;if(k===i)pos=meus.length;meus.push(x);}
  const antes=new Array(meus.length);let s=+ins.estoqueAtual||0;for(let k=meus.length-1;k>=0;k--){s-=(+meus[k].q||0);antes[k]=estR(s,3);}   // saldo logo antes de cada movimento
  const pesa=(c,e,base,custo)=>{const b=Math.max(0,base);return (b*c+e.q*custo)/(b+e.q);};
  const depois=[];for(let k=pos+1;k<meus.length;k++)if(estMovPesa(meus[k]))depois.push(k);
  const baseM=antes[pos],custoM=+m.custo||0,hoje=+ins.cmp||0;
  // fecha a conta a partir do custo médio de antes de m: com m a `custo` (ou sem m, com null) e as entradas que vieram depois
  const fecha=(c,custo)=>{if(custo!=null)c=pesa(c,m,baseM,custo);depois.forEach(k=>{c=pesa(c,meus[k],antes[k]-(custo!=null?0:m.q),+meus[k].custo||0);});return c;};
  let a=pos-1;while(a>=0&&estMovPesa(meus[a])&&antes[a]>0.0005)a--;   // volta pelas entradas seguidas até um ponto em que o livro diz o custo médio
  let c=a<0?null:(+meus[a].custo||0);
  if(c!=null)for(let k=a+1;k<pos;k++)c=pesa(c,meus[k],antes[k],+meus[k].custo||0);
  if(c==null){
    if(baseM<=0.0005)c=0;   // primeira entrada do livro, com o estoque zerado: antes dela o produto não tinha custo médio próprio
    else{if(depois.length)return null;   // o livro começa com estoque que ele não viu entrar: só dá para fazer a conta de volta, e só na última entrada
      const v=((baseM+m.q)*hoje-m.q*custoM)/baseM;if(!(v>0)||!isFinite(v))return null;c=v;}}
  else if(hoje>0){   // o custo médio de hoje cabe no que o livro explica? (entre a conta do livro e o custo das entradas: a edição repetida da nota puxava a média para o custo dela)
    const ref=[fecha(c,custoM),custoM].concat(depois.map(k=>+meus[k].custo||0));const lo=Math.min.apply(null,ref),hi=Math.max.apply(null,ref);
    if(hoje<lo*0.995-0.0002||hoje>hi*1.005+0.0002)return null;}
  c=fecha(c,custoNovo>0?custoNovo:null);
  if(!(c>0&&isFinite(c)))return 0;
  // o resultado cabe na escala das outras entradas do produto? (livro com entrada antiga lançada na unidade errada guarda um
  // custo médio 100× fora: voltar para ele trocaria um custo médio bom por um ruim)
  const outras=meus.filter((x,k)=>k!==pos&&estMovPesa(x)&&!x.gratis&&+x.custo>0).map(x=>+x.custo);
  if(outras.length&&!outras.some(o=>c/o<=4&&o/c<=4))return null;
  return c;}
function estCmpGrava(ins,c){if(c==null)return;if(c>0)ins.cmp=estR(c,4);else delete ins.cmp;}
/* desfaz os movimentos ligados a uma origem (lançamento apagado, desperdício apagado, baixa desfeita, transferência, produção).
   A entrada desfeita sai também do custo médio: antes, só a bonificação saía, e a compra excluída ou editada deixava o custo médio dela no produto. */
function estReverter(origem,refId,desfez){const arr=estMovs();let n=0;
  for(let i=arr.length-1;i>=0;i--){const m=arr[i];if(m.origem!==origem||m.refId!==refId)continue;if(desfez)estDesfeitoReg(m);const ins=DB.insumos[m.insumoId];if(ins&&estMovPesa(m))estCmpGrava(ins,estCmpRefaz(arr,i));if(ins)estAplicaSaldo(ins,m.arm||EST_ARM_PRINCIPAL,-m.q);arr.splice(i,1);n++;}
  return n;}
/* explode uma ficha (ou preparado) em itens ESTOCÁVEIS: retorna {insumoId: qtd na unidade de compra} para n porções.
   Preparado comum desce até os ingredientes; subproduto estocável para aqui (a venda baixa o porcionado, não o bruto). */
function estExplodir(fichaOuPrep,porcoes,acc,seen){acc=acc||{};seen=seen||new Set();const f=fichaOuPrep;if(!f)return acc;
  const porc=(f.porcoes||1);const fator=(+porcoes||0)/porc;   // fichas: comps são da receita inteira (porcoes porções)
  (f.comps||[]).forEach(([id,q])=>{const ins=DB.insumos[id];if(!ins||!(q>0))return;const qb=q*fator;   // em unidade-base (g/ml/un)
    if(ins.tipo==='preparado'&&!ins.estocavel){if(seen.has(ins.id))return;const s2=new Set(seen);s2.add(ins.id);
      const rendBase=(ins.rendimento||1)*(TO_BASE[ins.uni]||1);const nRec=rendBase?qb/rendBase:0;   // quantas receitas do preparado
      (ins.comps||[]).forEach(([cid,cq])=>{const c=DB.insumos[cid];if(!c||!(cq>0))return;
        if(c.tipo==='preparado'&&!c.estocavel)estExplodir({comps:[[cid,cq*nRec]],porcoes:1},1,acc,s2);
        else acc[cid]=(acc[cid]||0)+cq*nRec/(TO_BASE[c.uni]||1);});}
    else acc[id]=(acc[id]||0)+qb/(TO_BASE[ins.uni]||1);});
  return acc;}
/* consumo médio diário (saídas reais dos últimos N dias) e cobertura */
/* O que conta como consumo no livro (#159): saída com sinal negativo que não seja ajuste (contagem) nem transferência (requisição entre armazéns).
   Cobertura por item e Dias de estoque usam esta mesma regra, então os dois números sempre batem. */
function estMovConsome(m){return m.q<0&&m.tipo!=='ajuste'&&m.tipo!=='transf';}
function estConsumo(insumoId,dias){dias=dias||30;const de=diasSoma(hojeISO(),-dias);let s=0,temMov=false;
  estMovs().forEach(m=>{if(m.insumoId!==insumoId||m.data<de)return;temMov=true;if(estMovConsome(m))s+=-m.q;});
  return {diario:s/dias,total:s,temMov};}
/* Indicadores de saúde da Posição (#159). Janela e mínimos em constantes: o dono vê a conta completa na dica do card. */
const EST_DIAS_JANELA=30;          // consumo médio dos últimos 30 dias (mesma janela da coluna Cobertura)
const EST_DIAS_HIST_MIN=7;         // com menos de 7 dias de movimento o Flow não estima: mostra "—"
const EST_CONTAGEM_PRAZO_DIAS=7;   // contagem física com mais de 7 dias vira alerta "contagem atrasada"
/* a conta pura (testável): valor em estoque ÷ consumo médio diário a custo. Sem histórico suficiente ou sem consumo, não estima. */
function estDiasEstoqueCalc(valor,consumoJanela,histDias,janela){janela=janela||EST_DIAS_JANELA;const diario=(+consumoJanela||0)/janela;
  if(!(histDias>=EST_DIAS_HIST_MIN))return {dias:null,motivo:'curto',diario,valor};
  if(!(diario>0))return {dias:null,motivo:'semConsumo',diario,valor};
  return {dias:(+valor||0)/diario,motivo:'',diario,valor};}
/* valor atual dos itens do CMV ÷ consumo médio diário (a custo) dos últimos 30 dias dos mesmos itens */
function estDiasEstoque(valorCMV){const h=hojeISO();const de=diasSoma(h,-EST_DIAS_JANELA);let cons=0,prim='';
  estMovs().forEach(m=>{const ins=DB.insumos[m.insumoId];if(!ins||!estEstocavel(ins)||!ehInsumoCMV(ins)||!estMovConsome(m))return;
    if(!prim||m.data<prim)prim=m.data;if(m.data<de)return;cons+=(+m.valor>0?+m.valor:Math.abs(m.q)*(+m.custo||0));});
  const hist=prim?gpDias(prim,h)+1:0;   // dias de movimento de consumo no livro, contando hoje
  const r=estDiasEstoqueCalc(valorCMV,cons,hist);r.consumo=cons;r.hist=hist;return r;}
function estUltimoMov(insumoId){let u='';estMovs().forEach(m=>{if(m.insumoId===insumoId&&m.data>u)u=m.data;});return u;}
function estCobertura(ins){const c=estConsumo(ins.id,30);if(!(c.diario>0))return null;return (+ins.estoqueAtual||0)/c.diario;}
function estInfoProduto(ins){const cob=estCobertura(ins);const ult=estUltimoMov(ins.id);const h=hojeISO();
  const parado=ult?gpDias(ult,h):null;const cons=estConsumo(ins.id,30);
  return {cob,ult,parado,cons,ruptura:cob!=null&&cob<=7,semMov30:!ult||parado>30};}
function estContagens(){if(!Array.isArray(DB.contagens))DB.contagens=[];return DB.contagens;}
function estBaixas(){if(!Array.isArray(DB.vendasBaixa))DB.vendasBaixa=[];return DB.vendasBaixa;}
function estProducoes(){if(!Array.isArray(DB.producoes))DB.producoes=[];return DB.producoes;}
function estTransfs(){if(!Array.isArray(DB.transferencias))DB.transferencias=[];return DB.transferencias;}
function estRequisicoes(){if(!Array.isArray(DB.requisicoes))DB.requisicoes=[];return DB.requisicoes;}

/* ----- comprado, aguardando chegada -----
   ins.compra={status:'comprado',qtd,fornecedor,previsao,em,por}: a compradora marca na Lista de Compras e todos veem
   (Posição, Lista e Requisição) até a mercadoria chegar. Sai sozinho quando entra a compra (nota lançada ou entrada manual).
   Limpar grava null, não apaga a chave: o merge3 não leva chave apagada para a outra sessão. */
function estCompraAtiva(ins){const c=ins&&ins.compra;return !!(c&&c.status==='comprado');}
function estCompraDiaMes(c){try{const d=new Date(c.em);return isNaN(d)?'':d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});}catch(e){return '';}}
function estCompraTxt(ins){const c=ins.compra;return c.previsao?'Comprado · chega '+fmtDataBR(c.previsao).slice(0,5):'Comprado em '+estCompraDiaMes(c);}
function estCompraQuando(c){try{const d=new Date(c.em);return isNaN(d)?'':d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' '+d.toTimeString().slice(0,5);}catch(e){return '';}}
function estCompraTagHTML(ins){if(!estCompraAtiva(ins))return '';const c=ins.compra;const atras=c.previsao&&c.previsao<hojeISO();
  const det=[c.qtd>0?'Comprado: '+estQ(c.qtd,uSym(ins.uni)):'',c.fornecedor?'Fornecedor: '+c.fornecedor:'',c.previsao?'Previsão de chegada: '+fmtDataBR(c.previsao)+(atras?' (já passou)':''):'Sem previsão de chegada'].filter(Boolean).join(' · ');
  const x=pode('compras')?`<button class="no-print est-compra-x" title="Tirar a marca de comprado" aria-label="Tirar a marca de comprado" onclick="event.stopPropagation();estCompraLimpar('${ins.id}')" style="border:0;background:none;color:inherit;padding:0 0 0 6px;margin:0;min-height:0;height:auto;width:auto;font-size:13px;line-height:1;font-weight:700;cursor:pointer;opacity:.7">×</button>`:'';
  return `<div class="est-compra" style="margin-top:3px"><span class="tag ${atras?'tag-amber':'tag-navy'}" style="font-size:10.5px;padding:1px 7px;white-space:nowrap" title="${esc(det)}">${UX_SVG(UX_P.box)}${esc(estCompraTxt(ins))}${x}</span><div class="gp-mini">atualizado em ${esc(estCompraQuando(c))}${c.por?' · '+esc(c.por):''}</div></div>`;}
function estCompraReqTxt(ins){const c=ins.compra;return 'aguardando chegada (comprado em '+estCompraDiaMes(c)+(c.previsao?' · chega '+fmtDataBR(c.previsao).slice(0,5):'')+')';}
/* Posição: colunas "Essencial" (padrão para todos) ou "Completa" (Categoria, Subcategoria, Fornecedor, Custo médio,
   Última compra e Custo por porção). A escolha fica neste aparelho, por usuário; sem armazenamento, vale até recarregar. */
let _estPosCols={};
function estPosColsChave(){return 'flow_pos_cols_'+String((PERFIL&&PERFIL.id)||DONO_UID||'local');}   // id do usuário logado (dono ou membro da equipe); sem login = modo local
function estPosCompleta(){const k=estPosColsChave();if(_estPosCols[k])return _estPosCols[k]==='completa';try{return localStorage.getItem(k)==='completa';}catch(e){return false;}}
function estPosColsSet(v){const k=estPosColsChave();_estPosCols[k]=v;try{localStorage.setItem(k,v);}catch(e){}
  viewEstoque();}   // a ordem só volta ao padrão se a coluna ordenada sumir (checado no viewEstoque)
/* Crítico opcional (30/11/2026): a coluna Crítico fica escondida por padrão na Posição, na Lista de Compras, na impressão e
   no cadastro do produto. Quem usa liga "Mostrar crítico" (fica neste aparelho, por usuário). Escondido é só visual: o crítico
   que já existe continua valendo na Lista de Compras, e a linha do item mostra "crítico X". */
let _estCrit={};
function estCritChave(){return 'flow_pos_crit_'+String((PERFIL&&PERFIL.id)||DONO_UID||'local');}
function estMostraCrit(){const k=estCritChave();if(k in _estCrit)return _estCrit[k];try{return localStorage.getItem(k)==='1';}catch(e){return false;}}
function estCritSet(on){const k=estCritChave();_estCrit[k]=!!on;try{localStorage.setItem(k,on?'1':'0');}catch(e){}viewEstoque();}
function estCritToggleHTML(){const on=estMostraCrit();return `<div class="pill-filter no-print est-crit-tg" style="margin:0"><button type="button" class="est-crit-bt${on?' on':''}" aria-pressed="${on}" title="Mostrar a coluna Crítico (opcional): o ponto de pedido. Com crítico, o produto só entra na lista ao chegar nele. A escolha fica neste aparelho." onclick="estCritSet(${!on})">${on?'✓ ':''}Crítico</button></div>`;}
function estPosColsHTML(c){return `<div class="no-print" id="estPosCols" style="display:flex;align-items:center;gap:8px"><span class="est-cols-lbl" style="font-size:12.5px;color:var(--muted)">Colunas:</span><div class="pill-filter" style="margin:0" role="group" aria-label="Colunas da tabela">${[['essencial','Essencial','Só o que a operação usa no dia a dia'],['completa','Completa','Também Categoria, Subcategoria, Fornecedor e as colunas de custo e compra']].map(([k,l,t])=>`<button class="${(k==='completa')===c?'on':''}" data-cols="${k}" title="${t}" onclick="estPosColsSet('${k}')">${l}</button>`).join('')}</div>${estCritToggleHTML()}</div>`;}
function estCompraModal(id){if(!pode('compras'))return toast('Seu acesso não permite marcar compra');const ins=DB.insumos[id];if(!ins)return;
  const c=estCompraAtiva(ins)?ins.compra:null;const x=lcItem(id);const q=c?c.qtd:(x&&+x.qtdPedir>0?+x.qtdPedir:'');
  const fa=insFornAtual(ins);const forn=c?(c.fornecedor||''):(fa==='Sem fornecedor'?'':fa);const nomes=[...new Set(insFornecedores(id).map(f=>f.nome).concat(forn?[forn]:[]))];
  modal(`<div class="modal-head"><h3>Marcar como comprado</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div style="font-weight:700">${esc(ins.nome)}</div><div class="gp-mini" style="margin:2px 0 12px">Quem vê a Posição e a Lista de Compras passa a ver que já foi comprado. A marca sai sozinha quando a nota (ou a entrada) desta compra for lançada.</div>
    <div class="field"><label>Quantidade comprada <span class="hint">em ${esc(uSym(ins.uni))}</span></label><input class="input" id="cp_q" type="number" step="0.01" min="0" inputmode="decimal" value="${q===''?'':esc(String(q))}"></div>
    <div class="field"><label>Fornecedor <span class="hint">opcional</span></label><input class="input" id="cp_f" list="cp_f_dl" value="${esc(forn)}" placeholder="De quem comprou"><datalist id="cp_f_dl">${nomes.map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist></div>
    <div class="field"><label>Previsão de chegada <span class="hint">opcional</span></label><input class="input" id="cp_d" type="date" value="${esc(c&&c.previsao||'')}"></div></div>
    <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="cp_ok" onclick="estCompraSalvar('${ins.id}')">${c?'Salvar':'Marcar como comprado'}</button></div>`);}
function estCompraSalvar(id){if(!pode('compras'))return toast('Seu acesso não permite marcar compra');const ins=DB.insumos[id];if(!ins)return;
  const q=parseNumBR(($('#cp_q')||{}).value||'')||0;const f=((($('#cp_f')||{}).value)||'').trim();const d=(($('#cp_d')||{}).value)||'';
  ins.compra={status:'comprado',qtd:q>0?estR(q,3):0,fornecedor:f,previsao:d,em:new Date().toISOString(),por:quemSou()};save();closeModal();viewEstoque();toast(ins.nome+': marcado como comprado');}
function estCompraLimpar(id){if(!pode('compras'))return toast('Seu acesso não permite mexer na compra');const ins=DB.insumos[id];if(!ins||!estCompraAtiva(ins))return;
  uxConfirma({titulo:'Tirar a marca de comprado?',texto:esc(ins.nome)+' volta a aparecer como item a comprar. Use quando a compra não vai mais chegar.',sim:'Tirar a marca',nao:'Cancelar'},()=>{ins.compra=null;save();viewEstoque();toast('Marca de comprado retirada: '+ins.nome);});}
/* a compra chegou: entrada de compra lançada para o produto tira a marca. */
function estCompraChegou(ins){if(!estCompraAtiva(ins))return false;ins.compra=null;return true;}
/* nota: conta como chegada uma vez por produto (carimbo nv.chegou). Re-salvar a nota não limpa de novo; trocar o produto da nota limpa o novo.
   Nota antiga sendo editada não limpa: é a que tem data anterior à marca E foi lançada antes dela (nv.lancEm, gravado ao lançar).
   Só a data não basta: o fornecedor emite a nota antes de a compradora marcar "comprado", então a nota da própria compra chega
   com data anterior à marca e tem de limpar. Nota sem lancEm (lançada antes desta versão) segue só pela data, como era. */
function estNotaAntesDe(nv,em){if(!nv||!em)return false;const d=diaLocalDe(em);if(!(nv.data&&d&&nv.data<d))return false;
  if(!nv.lancEm)return true;const a=Date.parse(nv.lancEm),b=Date.parse(em);return isNaN(a)||isNaN(b)||a<b;}
function estCompraChegouNota(nv,ins){if(!nv||!ins)return;const vis=Array.isArray(nv.chegou)?nv.chegou:null;if(vis&&vis.includes(ins.id))return;
  lcChegou(ins,vis?null:nv);
  if(estCompraAtiva(ins)&&(vis||!estNotaAntesDe(nv,ins.compra.em)))estCompraChegou(ins);
  nv.chegou=(vis||[]).concat(ins.id);}
function estCompraReqHint(v,de){const el=$('#ra_compra');if(!el)return;const pi=$('#ra_prod');const ins=(pi&&pi.dataset.id&&DB.insumos[pi.dataset.id])||estProdPorNome(v,false,'final');el.textContent=ins&&estCompraAtiva(ins)&&(+estSaldoArm(ins,de||EST_ARM_PRINCIPAL)||0)<=0.0005?'📦 '+estCompraReqTxt(ins):'';}
/* ----- compra excluída, corrigida ou trocada de produto: o cadastro do produto acompanha -----
   Ao lançar, a nota grava no produto o preço e a quantidade da última compra (`preco`/`qtd`, de onde sai o custo das fichas)
   e o último fornecedor. Quando essa compra deixa de valer, o produto volta para a compra anterior. */
/* a compra conta para o preço do produto? (nota comum com valor, ligada a um produto; bonificação e troca não mexem no preço) */
function compraVale(l){return !!l&&!!l.insumoId&&+l.valor>0&&!l.autoTaxa&&!ehNotaGratis(l)&&grupoTipo(l.grupo)!=='receita';}
function compraMovIdx(l,insId){return estMovs().findIndex(m=>m.origem==='lanc'&&m.refId===l.id&&m.tipo==='entrada'&&!m.gratis&&m.q>0&&m.insumoId===insId);}
/* quantidade da compra na unidade do produto: a que entrou no livro; sem livro, a conta de novo, como a edição da nota faz.
   0 = não dá para saber (lançamento sem quantidade, ou XML antigo importado pela tela de Produtos, que não a guarda). */
function compraQtd(l,ins){const i=compraMovIdx(l,ins.id);const noLivro=i>=0?+estMovs()[i].q:0;
  const conta=(l.fromNFe||!(+l.qtd>0))?0:(+lmQtdNaUnidade({qtd:+l.qtd,uni:l.uni||'',embLanc:(l.embNome&&+l.embQtd>0)?{nome:l.embNome,qtd:+l.embQtd}:null},ins)||0);   // lançamento sem quantidade: não inventa 1
  if(noLivro>0)return (conta>0&&Math.abs(conta-noLivro)<=0.00051)?conta:noLivro;   // o livro arredonda em 3 casas: se bate, fica a conta exata
  return conta>0?conta:0;}
/* compra mais recente do produto, fora as que estão saindo (pela data da nota; no empate, a lançada por último) */
function compraUltima(insId,fora){const ex=new Set(fora||[]);let u=null;
  (DB.lancamentos||[]).forEach(l=>{if(l.insumoId!==insId||!l.data||ex.has(l.id)||!compraVale(l))return;
    if(!u||l.data>u.data||(l.data===u.data&&(l.lancEm||'')>=(u.lancEm||'')))u=l;});return u;}
/* o produto ainda guarda o preço DESTA compra? (se já veio compra mais nova ou alguém digitou outro preço, não) */
function compraEhPreco(ins,valor,q){return q>0&&Math.abs((+ins.preco||0)-(+valor||0))<0.005&&Math.abs((+ins.qtd||0)-q)<=0.00051;}
/* A compra anterior serve para o produto como ele está hoje? Produto que trocou de unidade ou de embalagem depois dela tem a
   compra antiga em outra escala (caixa × unidade): voltar para ela gravaria um custo 10× ou 100× fora, e a ficha técnica
   herdaria. Serve quando o custo por unidade dela fica até 4× do custo da compra que sai OU do custo médio do produto sem
   ela; fora disso o preço não é tocado e o aviso pede para conferir o cadastro. */
function compraAntServe(l,ins,custoAnt){if(!(custoAnt>0))return false;const perto=(a,b)=>a>0&&b>0&&a/b<=4&&b/a<=4;
  const q=compraQtd(l,ins);if(q>0&&perto(custoAnt,+l.valor/q))return true;
  const i=compraMovIdx(l,ins.id);const c=i>=0?estCmpRefaz(estMovs(),i):null;
  return perto(custoAnt,c==null?(+ins.cmp||0):c);}
/* O que muda no cadastro do produto quando a compra `l` deixa de valer para ele (excluída, ou o item trocado de produto).
   Só mexe no que o produto ainda guarda desta compra. Chamar ANTES de desfazer a entrada no livro; `fora` = lançamentos que
   saem junto. Devolve null (nada a fazer) ou o plano para compraSaiAplicar. */
function compraSaiPrevia(l,fora){if(!compraVale(l))return null;const ins=DB.insumos[l.insumoId];if(!ins)return null;
  const ehPreco=compraEhPreco(ins,l.valor,compraQtd(l,ins));
  const ehForn=!!((l.fornecedor||'').trim()&&ins.fornecedor&&lmNorm(ins.fornecedor)===lmNorm(l.fornecedor));
  if(!ehPreco&&!ehForn)return null;
  const ant=compraUltima(ins.id,(fora||[]).concat(l.id));const qa=ant?compraQtd(ant,ins):0;const p={insId:ins.id,nome:ins.nome||''};
  if(ehPreco){if(ant&&qa>0&&compraAntServe(l,ins,+ant.valor/qa)){p.preco=+ant.valor;p.qtd=qa;p.data=ant.data;}else p.semAnterior=true;}
  if(ehForn&&ant&&(ant.fornecedor||'').trim()&&lmNorm(ant.fornecedor)!==lmNorm(ins.fornecedor))p.fornecedor=ant.fornecedor.trim();
  return (p.preco!=null||p.fornecedor||p.semAnterior)?p:null;}
/* aplica o plano (depois de desfazer a entrada: o custo médio primeiro, o preço depois) e devolve o trecho do aviso */
function compraSaiAplicar(p){const ins=p&&DB.insumos[p.insId];if(!ins)return '';
  if(p.preco!=null){ins.preco=p.preco;ins.qtd=p.qtd;}
  if(p.fornecedor)ins.fornecedor=p.fornecedor;
  return compraSaiTxt(p);}
function compraSaiTxt(p){if(!p)return '';if(p.preco!=null)return 'o preço de compra de '+p.nome+' voltou para o da nota de '+fmtDataBR(p.data);
  if(p.semAnterior)return p.nome+' ficou com o preço desta nota: confira no cadastro do produto';return '';}
/* o valor de uma compra foi corrigido na edição do item (a quantidade não muda ali): a entrada no livro, o custo médio e o
   preço do produto acompanham. Devolve true quando o preço do produto mudou. */
function compraValorMudou(l,valorAntes){if(!compraVale(l))return false;const ins=DB.insumos[l.insumoId];if(!ins)return false;
  const arr=estMovs();const i=compraMovIdx(l,ins.id);const q=compraQtd(l,ins);const eh=compraEhPreco(ins,valorAntes,q);
  if(i>=0)estEntradaCusto(arr,i,(+l.valor)/arr[i].q);   // o livro antes do preço
  if(eh)ins.preco=+l.valor;return eh;}
/* ----- integrações: compra, desperdício, venda ----- */
/* muda o custo de uma entrada que já está no livro, sem tirá-la do lugar: o custo médio é refeito como se ela tivesse entrado a esse custo */
function estEntradaCusto(arr,i,custo){const m=arr[i];const ins=m&&DB.insumos[m.insumoId];if(!ins||!(custo>0)||Math.abs(estR(custo,4)-(+m.custo||0))<0.00005)return false;
  estCmpGrava(ins,estCmpRefaz(arr,i,custo));m.custo=estR(custo,4);m.valor=estR(Math.abs(m.q)*custo,2);return true;}
function estEntradaDeLanc(nv,ins,qi,valor){if(ins&&qi>0)estCompraChegouNota(nv,ins);if(!estCfg().entradas||!ins||!(qi>0))return;
  const obs=(nv.fornecedor?nv.fornecedor:'')+(nv.nfe?' · NF '+nv.nfe:'');
  // nota reaberta sem mudar produto, quantidade nem armazém: a entrada fica onde está no livro (mesma hora, mesmo autor) e só o custo, a
  // data e o texto acompanham. Tirar e pôr de novo levava a entrada para o fim do livro e refazia a média com o saldo de hoje.
  {const arr=estMovs();let i=-1,n=0;for(let k=0;k<arr.length;k++){if(arr[k].origem==='lanc'&&arr[k].refId===nv.id){i=k;n++;}}
   const m=n===1?arr[i]:null;
   if(m&&m.insumoId===ins.id&&m.tipo==='entrada'&&!m.gratis&&m.motivo!=='Troca'&&Math.abs(m.q-estR(qi,3))<0.0005&&(!nv.arm||nv.arm===m.arm)){estEntradaCusto(arr,i,valor/qi);m.data=nv.data||m.data;m.obs=obs;return;}}
  estReverter('lanc',nv.id);
  estMov('entrada',ins.id,qi,{custo:valor/qi,origem:'lanc',refId:nv.id,data:nv.data,arm:nv.arm||'',obs});}
function estPerdaDeDesp(d){if(!estCfg().perdas)return;
  if(d.tipo==='insumo'){const ins=DB.insumos[d.refId];if(ins&&estEstocavel(ins))estMov('perda',ins.id,d.qtd,{origem:'desp',refId:d.id,data:d.data,arm:d.arm||estCfg().armVendas,motivo:d.motivo||'Desperdício',obs:d.acao||''});
    else if(ins&&ins.tipo==='preparado'){const rendBase=(ins.rendimento||1)*(TO_BASE[ins.uni]||1);const nRec=rendBase?(d.qtd*(TO_BASE[ins.uni]||1)/(rendBase)):0;   // qtd do preparado em sua unidade → receitas
      const acc=estExplodir({comps:ins.comps,porcoes:1},nRec);Object.entries(acc).forEach(([id,q])=>estMov('perda',id,q,{origem:'desp',refId:d.id,data:d.data,arm:estCfg().armVendas,motivo:d.motivo||'Desperdício',obs:'via '+ins.nome}));}
    return;}
  const f=DB.fichas[d.refId];if(!f)return;let n;
  if(d.unidade==='un')n=d.qtd;else{const pesoBase=(f.comps||[]).reduce((s,[id,q])=>{const i=DB.insumos[id];return s+((i&&(BASE[i.uni]==='g'||BASE[i.uni]==='ml'))?(q||0):0);},0);n=pesoBase?(d.qtd/pesoBase)*(f.porcoes||1):0;}
  if(!(n>0))return;const acc=estExplodir(f,n);Object.entries(acc).forEach(([id,q])=>estMov('perda',id,q,{origem:'desp',refId:d.id,data:d.data,arm:estCfg().armVendas,motivo:d.motivo||'Desperdício',obs:'via '+f.nome}));}
/* de qual estoque sai a venda deste prato: setor da ficha › armazém padrão. Com "vendas nunca saem do principal" ligado, prato sem setor não baixa (fica em b.semSetor). */
function estArmVendaDe(f,opts){opts=opts||{};const cfg=estCfg();const arm=estArmValido((f&&f.armVenda)||opts.arm||cfg.armVendas);if(cfg.vendasNuncaPrincipal&&estMultiArm()&&arm===EST_ARM_PRINCIPAL)return null;return arm;}
function fichasSemSetorVenda(){const cfg=estCfg();if(!(cfg.vendasNuncaPrincipal&&estMultiArm()))return [];return fichasVendaveis().filter(f=>!estArmVendaDe(f));}
function estBaixaVendas(data,itens,obs,opts){opts=opts||{};const porArm={};let pratos=0;const semSetor=[];const ok=[];
  itens.forEach(({fichaId,qtd})=>{const f=DB.fichas[fichaId];if(!f||!(qtd>0))return;const arm=estArmVendaDe(f,opts);if(!arm){semSetor.push({fichaId,qtd});return;}pratos+=qtd;ok.push({fichaId,qtd,arm});porArm[arm]=porArm[arm]||{};estExplodir(f,qtd,porArm[arm]);});
  const arms=Object.keys(porArm);if(!arms.length){return {id:'',data,itens:[],pratos:0,valor:0,nIns:0,arm:'',arms:[],semSetor,vazia:true};}
  const b={id:uid(),data,itens:ok,pratos,obs:obs||'',valor:0,nIns:0,arm:arms[0],arms,origem:opts.origem||'manual',semSetor};
  arms.forEach(arm=>Object.entries(porArm[arm]).forEach(([id,q])=>{const m=estMov('venda',id,q,{origem:'venda',refId:b.id,data,arm,obs:'baixa por vendas'});if(m){b.valor+=m.valor;b.nIns++;}}));
  b.valor=estR(b.valor,2);estBaixas().push(b);return b;}

/* ----- transferência entre armazéns (não muda custo; só muda de lugar) ----- */
function estTransferir(data,de,para,itens,obs,extra){de=estArmValido(de);para=estArmValido(para);if(de===para)return null;
  const t=Object.assign({id:uid(),data:data||hojeISO(),de,para,itens:[],obs:obs||'',origem:'manual'},extra||{});
  (itens||[]).forEach(({insumoId,q})=>{const ins=DB.insumos[insumoId];if(!ins||!(q>0)||!estEstocavel(ins))return;const custo=estCustoAtual(ins);
    const m1=estMov('transf',ins.id,0,{delta:-q,arm:de,armPara:para,custo,origem:'transf',refId:t.id,data:t.data,obs:'para '+estArmNome(para)+(obs?' · '+obs:'')});
    const m2=estMov('transf',ins.id,0,{delta:+q,arm:para,armDe:de,custo,origem:'transf',refId:t.id,data:t.data,obs:'de '+estArmNome(de)+(obs?' · '+obs:'')});
    if(m1&&m2)t.itens.push({insumoId:ins.id,q:estR(q,3),custo:estR(custo,4)});});
  if(!t.itens.length)return null;estTransfs().push(t);return t;}
function estTransfDel(id){const t=estTransfs().find(x=>x.id===id);if(!t)return;if(t.paraOrg||t.deOrg)return toast('Transferência entre unidades não se desfaz daqui: faça uma transferência de volta na outra unidade.');if(!confirm('Desfazer esta transferência? Os itens voltam para '+estArmNome(t.de)+'.'))return;
  estReverter('transf',id,true);DB.transferencias=estTransfs().filter(x=>x.id!==id);const rq=estRequisicoes().find(r=>r.transfId===id);if(rq){rq.status='aberta';rq.transfId='';}save();closeModal();viewEstoque();toast('Transferência desfeita');}
/* saldo negativo em algum armazém = saiu de lá sem ter chegado (faltou registrar transferência ou produção) */
function estNegativos(){const out=[];Object.values(DB.insumos).forEach(i=>{if(!estEstocavel(i)||i.noEstoque===false)return;const p=estSyncPor(i);Object.entries(p).forEach(([arm,v])=>{if(v<-0.0005)out.push({ins:i,arm,q:-v});});});return out;}
function estRegularizarNegativos(){const neg=estNegativos().filter(x=>x.arm!==EST_ARM_PRINCIPAL);if(!neg.length)return toast('Nenhum saldo negativo fora do principal');
  if(!confirm('Regularizar '+neg.length+' item(ns): transferir do Estoque principal a quantidade que faltou em cada armazém?\n\n'+neg.slice(0,8).map(x=>'• '+x.ins.nome+' · '+fmtN(x.q,3).replace(/,?0+$/,'')+' '+uSym(x.ins.uni)+' → '+estArmNome(x.arm)).join('\n')+(neg.length>8?'\n…':'')))return;
  const porArm={};neg.forEach(x=>{(porArm[x.arm]=porArm[x.arm]||[]).push({insumoId:x.ins.id,q:x.q});});
  let n=0;Object.entries(porArm).forEach(([arm,its])=>{const t=estTransferir(hojeISO(),EST_ARM_PRINCIPAL,arm,its,'Regularização de saldo negativo');if(t)n+=t.itens.length;});
  save();viewEstoque();toast(n+' item(ns) regularizado(s)');}

/* ----- produção de subproduto (porcionamento): baixa os brutos e dá entrada no porcionado com o custo dos ingredientes ----- */
function estCustoPorcaoCel(x){const ins=x.ins;if(!ins||ins.tipo!=='preparado'||!ins.estocavel)return '<span style="color:var(--soft)">—</span>';const pz=prepPorcao(ins);
  if(!pz)return (!MEMBRO_PERMS||MEMBRO_PERMS.includes('fichas'))?`<a onclick="editPreparado('${ins.id}')" style="cursor:pointer;font-size:12px;color:var(--navy);text-decoration:underline" title="Informe o tamanho da porção no cadastro do preparado">definir porção</a>`:'<span style="color:var(--soft)">—</span>';
  return `<b>${fmtBRL(x.custo*pz.base/(TO_BASE[ins.uni]||1))}</b><div class="gp-mini" style="white-space:nowrap">${esc(pz.nome)} de ${estQ(pz.base,bSym(ins.uni))}</div>`;}
function estSubprodutos(){return Object.values(DB.insumos).filter(i=>i.tipo==='preparado'&&i.estocavel).sort((a,b)=>a.nome.localeCompare(b.nome));}
/* consumo teórico dos ingredientes para produzir qtd unidades do subproduto, na unidade de compra de cada ingrediente */
function estReceitaPara(sub,qtd){const fator=(+qtd||0)/((+sub.rendimento)||1);const out=[];
  (sub.comps||[]).forEach(([cid,cq])=>{const c=DB.insumos[cid];if(!c||!(cq>0))return;
    if(c.tipo==='preparado'&&!c.estocavel){const acc=estExplodir({comps:[[cid,cq*fator]],porcoes:1},1);Object.entries(acc).forEach(([id,q])=>out.push({insumoId:id,q:estR(q,3)}));}
    else out.push({insumoId:cid,q:estR(cq*fator/(TO_BASE[c.uni]||1),3)});});
  const mapa={};out.forEach(x=>{mapa[x.insumoId]=estR((mapa[x.insumoId]||0)+x.q,3);});return Object.entries(mapa).map(([insumoId,q])=>({insumoId,q}));}
function estProduzir(p){const sub=DB.insumos[p.subId];if(!sub||!sub.estocavel||!(p.qtd>0))return null;
  const armDe=estArmValido(p.armDe||EST_ARM_PRINCIPAL),armPara=estArmValido(p.armPara||estCfg().armVendas);
  const rec={id:uid(),data:p.data||hojeISO(),subId:sub.id,qtd:estR(p.qtd,3),armDe,armPara,comps:[],custoTotal:0,custoUn:0,rendTeorico:0,obs:p.obs||'',forn:p.forn||'',esperado:+p.esperado||0,por:p.por||quemSou()};
  if(p.abaixoMin){Object.assign(rec,{abaixoMin:true,piso:p.piso,minimo:p.minimo,motivo:p.motivo||'',aprovadoPor:p.aprovadoPor||''});}
  (p.comps||[]).forEach(({insumoId,q})=>{const c=DB.insumos[insumoId];if(!c||!(q>0)||!estEstocavel(c))return;const custo=estCustoAtual(c);
    const m=estMov('producao',c.id,0,{delta:-q,arm:armDe,custo,origem:'producao',refId:rec.id,data:rec.data,obs:'produção de '+sub.nome});
    if(m){rec.comps.push({insumoId:c.id,q:estR(q,3),custo:estR(custo,4),valor:m.valor});rec.custoTotal+=m.valor;}});
  rec.custoTotal=estR(rec.custoTotal,2);rec.custoUn=rec.qtd?estR(rec.custoTotal/rec.qtd,4):0;
  // rendimento teórico: quantas unidades a receita diz que esses brutos deveriam dar (para medir a quebra)
  const teor=estReceitaPara(sub,sub.rendimento||1);const ref=teor.find(x=>rec.comps.some(c=>c.insumoId===x.insumoId));
  if(ref){const usado=rec.comps.find(c=>c.insumoId===ref.insumoId);rec.rendTeorico=ref.q?estR((usado.q/ref.q)*(rec.esperado||sub.rendimento||1),3):0;}
  const m=estMov('producao',sub.id,0,{delta:+rec.qtd,arm:armPara,custo:rec.custoUn,origem:'producao',refId:rec.id,data:rec.data,obs:'produzido a partir de '+rec.comps.length+' ingrediente(s)'+(rec.abaixoMin?' · ABAIXO DO MÍNIMO ('+rec.motivo+'; aprovado por '+rec.aprovadoPor+')':'')});
  if(!m){estReverter('producao',rec.id);return null;}
  estProducoes().push(rec);return rec;}
function estProducaoDel(id){const p=estProducoes().find(x=>x.id===id);if(!p)return;if(!confirm('Desfazer esta produção? Os ingredientes voltam ao estoque e o subproduto sai.'))return;
  estReverter('producao',id,true);DB.producoes=estProducoes().filter(x=>x.id!==id);save();closeModal();viewEstoque();toast('Produção desfeita');}

/* ----- PDV: casa o nome/código que vem do sistema de vendas com a ficha técnica (vale para qualquer PDV) ----- */
function pdvMapa(){if(!DB.pdvMapa||typeof DB.pdvMapa!=='object')DB.pdvMapa={};return DB.pdvMapa;}
function pdvChave(s){return lmNorm(String(s||'')).replace(/\s+/g,' ').trim();}
function pdvAcharFicha(codigo,nome){const fichas=fichasVendaveis();const kc=pdvChave(codigo),kn=pdvChave(nome);
  if(kc){const f=fichas.find(x=>pdvChave(x.codPdv)===kc);if(f)return f;const m=pdvMapa()[kc];if(m&&DB.fichas[m])return DB.fichas[m];}
  if(kn){const f=fichas.find(x=>pdvChave(x.codPdv)===kn);if(f)return f;const m=pdvMapa()[kn];if(m&&DB.fichas[m])return DB.fichas[m];
    const f2=fichas.find(x=>pdvChave(x.nome)===kn)||fichas.find(x=>pdvChave(x.nome).startsWith(kn)&&kn.length>=4);if(f2)return f2;}
  return null;}
function pdvVincular(chave,fichaId){const k=pdvChave(chave);if(!k)return;if(fichaId)pdvMapa()[k]=fichaId;else delete pdvMapa()[k];}
/* vendas que chegaram pela API (qualquer PDV) e ainda não viraram baixa: o app processa ao abrir o Estoque */
function pdvPendentes(){if(!Array.isArray(DB.vendasPendentes))DB.vendasPendentes=[];return DB.vendasPendentes;}
function pdvProcessarPendentes(silencioso){const pend=pdvPendentes();if(!pend.length)return 0;let baixas=0,semFicha=0;const restantes=[];
  pend.forEach(v=>{const itens=[];const sobra=[];(v.itens||[]).forEach(it=>{const f=pdvAcharFicha(it.codigo,it.nome);const q=+it.qtd||0;if(f&&q>0)itens.push({fichaId:f.id,qtd:q});else if(q>0)sobra.push(it);});
    if(itens.length){const b=estBaixaVendas(v.data||hojeISO(),itens,'PDV'+(v.pdv?' '+v.pdv:''),{origem:'pdv'});if(!b.vazia)baixas++;
      (b.semSetor||[]).forEach(x=>{const f=DB.fichas[x.fichaId];sobra.push({codigo:f?f.codPdv||'':'',nome:f?f.nome:'?',qtd:x.qtd,semSetor:true});});}
    if(sobra.length){semFicha+=sobra.filter(x=>!x.semSetor).length;restantes.push(Object.assign({},v,{itens:sobra}));}});
  DB.vendasPendentes=restantes;if(baixas)save();
  if(!silencioso&&(baixas||semFicha))toast((baixas?baixas+' dia(s) de vendas do PDV baixado(s)':'')+(semFicha?(baixas?' · ':'')+semFicha+' item(ns) sem ficha vinculada':''));
  return baixas;}

/* ----- UI: abas ----- */
const EST_ABAS=[['contagem','Posição'],['mov','Movimentações'],['contar','Contagem física'],['producao','Produção'],['requisicoes','Requisições'],['vendas','Baixa por vendas'],['vendaspdv','Vendas por produto'],['compras','Lista de Compras'],['porcoes','Quanto comprar'],['historico','Histórico de compras']];
/* ===== Histórico de compras (#220): subabas, indicadores no topo e duas visões, no padrão da Lista de Compras =====
   Vem dos lançamentos com produto vinculado (leitor de notas ou lançamento manual com produto). Ordem da tela: abas → subabas
   (Compras · Produtos · Fornecedores · Sem produto, esta só quando há lançamento de CMV sem produto no período) → indicadores
   (presos no topo a partir de 641 px) → filtros (busca, período, fornecedor) → tabela. Compras tem duas visões (visoesHTML):
   Notas (uma linha por nota) e Item a item. A variação do preço compara com a compra anterior do MESMO produto na MESMA unidade
   (de qualquer data, não só do período). "Preço subiu" é recorte: clicar mostra só os produtos cuja última compra saiu mais cara.
   A busca filtra as linhas na tela (sem redesenhar). A visão fica no aparelho (flow_hist); o resto vale só nesta sessão. */
let estHist={sub:'compras',visao:'notas',q:'',forn:'',per:'90',de:'',ate:'',alta:false};
try{const s=JSON.parse(localStorage.getItem('flow_hist')||'null');if(s&&(s.visao==='notas'||s.visao==='itens'))estHist.visao=s.visao;}catch(e){}
let HC_ULT=null;   // linhas da última tela desenhada: o menu ⋯ de cada linha aponta pelo índice
const HC_PER=[['30','30 dias'],['90','90 dias'],['365','12 meses'],['mes','Este mês'],['mesant','Mês passado'],['pers','Escolher datas']];
function hcIso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function estHistPeriodo(){const h=hojeISO(),p=estHist.per;
  if(p==='mes')return {de:h.slice(0,8)+'01',ate:h};
  if(p==='mesant'){const d=new Date(h.slice(0,8)+'01T12:00:00');d.setDate(0);const fim=hcIso(d);return {de:fim.slice(0,8)+'01',ate:fim};}
  if(p==='pers'){const de=estHist.de||diasSoma(h,-90),ate=estHist.ate||h;return de<=ate?{de,ate}:{de:ate,ate:de};}
  return {de:diasSoma(h,-(+p||90)),ate:h};}
/* todas as compras com produto (sem filtro), em ordem de data; cada uma leva a variação contra a compra anterior do mesmo produto na mesma unidade */
function estHistTodas(){const out=[];(DB.lancamentos||[]).forEach(l=>{if(!l.insumoId||!l.data||grupoTipo(l.grupo)==='receita'||l.autoTaxa||ehNotaGratis(l))return;
    const ins=DB.insumos[l.insumoId];if(!ins)return;const qtd=+l.qtd>0?+l.qtd:1,valor=+l.valor||0,forn=(l.fornecedor||'').trim();
    out.push({l,ins,data:l.data,forn:forn||'Sem fornecedor',nf:l.nfe!=null&&l.nfe!==''?String(l.nfe):'',qtd,uni:l.uni||ins.uni||'un',vun:qtd?valor/qtd:valor,valor,vr:null,ant:null});});
  out.sort((a,b)=>a.data.localeCompare(b.data)||String(a.l.id||'').localeCompare(String(b.l.id||'')));
  const ult={};out.forEach(x=>{const k=x.ins.id+'|'+lmNorm(x.uni);const p=ult[k];if(p){x.ant=p;if(p.vun>0&&x.vun>0)x.vr=(x.vun-p.vun)/p.vun*100;}ult[k]=x;});
  return out;}
/* as compras do período e do fornecedor escolhidos, da mais nova para a mais antiga */
function estHistLinhas(){const {de,ate}=estHistPeriodo();const fq=(estHist.forn||'').trim().toLowerCase();
  return estHistTodas().filter(x=>x.data>=de&&x.data<=ate&&(!fq||x.forn.toLowerCase()===fq)).reverse();}
function estHistPreco(v){return 'R$ '+fmtN(+v||0,(v>0&&v<1)?4:2);}
function estHistAbrir(insId){const ins=DB.insumos[insId];estHist=Object.assign(estHist,{sub:'compras',visao:'itens',q:ins?ins.nome:'',forn:'',per:'365',alta:false});closeModal();estoqueTab='historico';go('estoque');}
function hcNotas(rows){const m=new Map();rows.forEach(x=>{const k=x.forn+'|'+(x.nf?nfKey(x.nf):'-')+'|'+x.data;let n=m.get(k);if(!n){n={k,data:x.data,forn:x.forn,nf:x.nf,itens:[],total:0};m.set(k,n);}n.itens.push(x);n.total+=x.valor;});
  return [...m.values()].sort((a,b)=>b.data.localeCompare(a.data)||a.forn.localeCompare(b.forn,'pt'));}
function hcProdutos(rows){const m=new Map();rows.forEach(x=>{let g=m.get(x.ins.id);if(!g){g={ins:x.ins,itens:[],total:0,forns:new Set()};m.set(x.ins.id,g);}g.itens.push(x);g.total+=x.valor;g.forns.add(x.forn);});
  return [...m.values()].map(g=>{const ult=g.itens[0],u=lmNorm(ult.uni);const mesma=g.itens.filter(y=>lmNorm(y.uni)===u);const menor=mesma.reduce((a,b)=>b.vun<a.vun?b:a,mesma[0]);const q=mesma.reduce((s,y)=>s+y.qtd,0);
    return Object.assign(g,{ult,menor,medio:q?mesma.reduce((s,y)=>s+y.valor,0)/q:0,nForn:g.forns.size,vr:ult.vr});}).sort((a,b)=>b.total-a.total||a.ins.nome.localeCompare(b.ins.nome,'pt'));}
function hcForns(rows){const m=new Map();rows.forEach(x=>{let g=m.get(x.forn);if(!g){g={nome:x.forn,itens:[],total:0,prods:new Set(),notas:new Set(),ult:x.data};m.set(x.forn,g);}
    g.itens.push(x);g.total+=x.valor;g.prods.add(x.ins.id);g.notas.add((x.nf?nfKey(x.nf):'-')+'|'+x.data);if(x.data>g.ult)g.ult=x.data;});
  return [...m.values()].sort((a,b)=>b.total-a.total||a.nome.localeCompare(b.nome,'pt'));}
/* lançamentos de CMV do período sem produto vinculado: ficam fora do histórico até alguém vincular o produto */
function hcSemProduto(){const {de,ate}=estHistPeriodo();const fq=(estHist.forn||'').trim().toLowerCase();
  return (DB.lancamentos||[]).filter(l=>!l.insumoId&&l.grupo==='CMV'&&l.data&&l.data>=de&&l.data<=ate&&!l.autoTaxa&&!ehNotaGratis(l)&&(!fq||(l.fornecedor||'').trim().toLowerCase()===fq))
    .sort((a,b)=>b.data.localeCompare(a.data));}
function hcVar(vr,ant){
  if(vr==null)return `<span class="hc-var hc-var0" title="Primeira compra deste produto nesta unidade">—</span>`;
  const t=ant?` em relação à compra anterior (${ant.forn}, ${fmtDataBR(ant.data)}, ${estHistPreco(ant.vun)}/${ant.uni})`:'';
  if(Math.abs(vr)<0.5)return `<span class="hc-var hc-var0" title="${esc('Igual'+t)}">igual</span>`;
  return `<span class="hc-var ${vr>0?'hc-up':'hc-down'}" title="${esc((vr>0?'Subiu ':'Caiu ')+fmtN(Math.abs(vr),1)+'%'+t)}">${UX_SVG(UX_P[vr>0?'subiu':'caiu'])}${fmtN(Math.abs(vr),1)}%</span>`;}
const hcPor=u=>`<span class="lc-por">/${esc(u)}</span>`;
const hcMais=(tipo,i,nome)=>`<td class="c-mais no-print"><button type="button" class="lc-mais-bt" aria-label="Ações de ${esc(nome)}" onclick="hcAcoes('${tipo}',${i})">${UX_SVG(UX_P.dots)}</button></td>`;
const HC_ROT={notas:['nota','notas'],itens:['item','itens'],produtos:['produto','produtos'],fornecedores:['fornecedor','fornecedores'],semproduto:['lançamento','lançamentos']};
function hcResumoTxt(n,tipo){const r=HC_ROT[tipo]||['linha','linhas'];return `<b>${n}</b> ${n===1?r[0]:r[1]}`;}
function hcTemFiltro(){return !!(estHist.q||estHist.forn||estHist.per!=='90'||estHist.alta);}
function hcIr(sub,visao){estHist.sub=sub;if(visao)estHist.visao=visao;if(sub!=='produtos')estHist.alta=false;viewEstoque();}
function hcAltaSet(on){estHist.alta=!!on;if(on)estHist.sub='produtos';viewEstoque();}
function hcVisaoSet(v){estHist.visao=v==='itens'?'itens':'notas';try{localStorage.setItem('flow_hist',JSON.stringify({visao:estHist.visao}));}catch(e){}viewEstoque();}
function hcPerSet(v){estHist.per=v;if(v==='pers'&&!estHist.de){estHist.de=diasSoma(hojeISO(),-90);estHist.ate=hojeISO();}viewEstoque();}
function hcLimpar(){Object.assign(estHist,{q:'',forn:'',per:'90',de:'',ate:'',alta:false});viewEstoque();}
function hcVerProduto(id){const ins=DB.insumos[id];Object.assign(estHist,{sub:'compras',visao:'itens',q:ins?ins.nome:'',alta:false});viewEstoque();}
function hcVerForn(nome,visao){Object.assign(estHist,{sub:'compras',visao:visao||'notas',forn:nome==='Sem fornecedor'?'':nome,q:nome==='Sem fornecedor'?'Sem fornecedor':'',alta:false});viewEstoque();}
function hcVerNota(i){const n=HC_ULT&&HC_ULT.notas&&HC_ULT.notas[i];if(!n)return;Object.assign(estHist,{sub:'compras',visao:'itens',forn:n.forn==='Sem fornecedor'?'':n.forn,q:n.nf||'',alta:false});viewEstoque();}
/* busca: esconde as linhas que não batem (produto, fornecedor, NF) e refaz a contagem e o total, sem redesenhar a tela */
function hcFiltrar(v){estHist.q=v||'';const q=lmNorm(estHist.q);const t=document.querySelector('#view table.hc-tab');if(!t)return;let n=0,s=0;
  t.querySelectorAll('tbody tr[data-b]').forEach(tr=>{const ok=!q||tr.dataset.b.includes(q);tr.style.display=ok?'':'none';if(ok){n++;s+=+tr.dataset.v||0;}});
  const r=document.getElementById('hcResumo');if(r)r.innerHTML=hcResumoTxt(n,t.dataset.tipo)+(q?` <span class="hc-de">de ${t.tBodies[0].rows.length}</span>`:'');
  const tt=document.getElementById('hcTot');if(tt)tt.textContent=fmtBRL(s);
  const nada=document.getElementById('hcNada');if(nada)nada.hidden=!!n;t.closest('.hc-card').classList.toggle('hc-vazio',!n);}
function hcKpisHTML(k){
  const card=o=>`<${o.js?'button type="button"':'div'} class="kpi lc-kpi hc-kpi${o.on?' on':''}"${o.js?` onclick="${o.js}" aria-pressed="${!!o.on}"`:''}${o.dica?` title="${esc(o.dica)}"`:''} data-kpi="${o.id}"><div class="k-lbl">${o.lbl}</div><div class="k-val"${o.cor?` style="color:${o.cor}"`:''}>${o.val}</div><div class="k-sub">${o.sub}</div></${o.js?'button':'div'}>`;
  const top=k.forns[0],pct=top&&k.total>0?Math.round(top.total/k.total*100):0;
  const cards=[
    card({id:'total',lbl:'Total comprado',val:fmtBRL(k.total),sub:`${fmtDataBR(k.de)} a ${fmtDataBR(k.ate)}`,dica:'Soma das compras com produto vinculado no período.'}),
    card({id:'notas',lbl:'Notas',val:String(k.nNotas),sub:k.nNotas?`média de ${fmtBRL(k.total/k.nNotas)}`:'nenhuma no período',js:`hcIr('compras','notas')`,dica:'Abre a lista de notas do período.'}),
    card({id:'fornecedores',lbl:'Fornecedores',val:String(k.forns.length),sub:top?`${esc(top.nome)}: ${pct}% do total`:'nenhum no período',js:`hcIr('fornecedores')`,dica:'Abre o resumo por fornecedor.'}),
    card({id:'produtos',lbl:'Produtos',val:String(k.nProd),sub:`${k.nItens} ${k.nItens===1?'item comprado':'itens comprados'}`,js:`hcIr('produtos')`,dica:'Abre o resumo por produto.'}),
    card({id:'alta',lbl:'Preço subiu',val:String(k.nAlta),cor:k.nAlta?'var(--red)':'',sub:estHist.alta?'mostrando só estes · limpar':k.nBaixa?`${k.nBaixa} ${k.nBaixa===1?'caiu':'caíram'}`:'nenhum caiu',js:k.nAlta||estHist.alta?`hcAltaSet(${!estHist.alta})`:'',on:estHist.alta,
      dica:'Produtos cuja última compra no período saiu mais cara que a anterior, na mesma unidade. Clique para ver só eles.'})].join('');
  return kpiSecHTML(`<div class="kpi-grid lc-kpis hc-kpis">${cards}</div>`,{cls:'lc-kpi-sec hc-kpi-sec kpi-fixa',
    extra:estHist.sub==='compras'?visoesHTML([['notas','Notas','doc'],['itens','Item a item','list']],estHist.visao,v=>`hcVisaoSet('${v}')`):''});}
function hcToolsHTML(o){const {de,ate}=estHistPeriodo();
  return `<div class="card card-pad no-print lc-tools hc-tools" data-fixa="historico-compras" data-fixa-n="${estHist.forn?1:0}">
    <div class="lc-tools-top"><div class="lc-resumo" id="hcResumo">${hcResumoTxt(o.n,o.tipo)}</div>${o.tot!=null?`<div class="lc-resumo-tot">Total <b id="hcTot">${fmtBRL(o.tot)}</b></div>`:''}</div>
    <div class="lc-bar hc-bar" data-fixa-de>
      <label class="lc-busca" data-fixa-busca>${UX_SVG(UX_P.busca)}<input class="input" id="hcBusca" value="${esc(estHist.q)}" placeholder="${o.ph}" aria-label="${o.ph}" autocomplete="off" oninput="hcFiltrar(this.value)"></label>
      <select class="input hc-per" data-fixa-antes aria-label="Período" onchange="hcPerSet(this.value)">${HC_PER.map(([k,l])=>`<option value="${k}"${estHist.per===k?' selected':''}>${l}</option>`).join('')}</select>
      ${estHist.per==='pers'?`<span class="hc-datas" data-fixa-antes><input type="date" class="input" aria-label="De" value="${de}" onchange="estHist.de=this.value;viewEstoque()"><span>a</span><input type="date" class="input" aria-label="Até" value="${ate}" onchange="estHist.ate=this.value;viewEstoque()"></span>`:''}
      ${mselHTML('histFornDd',{todos:'Todos os fornecedores',sel:estHist.forn||'',ops:o.forns.map(f=>({k:f})),cb:'histFornSet',buscaPh:'Buscar fornecedor…'})}
      ${hcTemFiltro()?`<button type="button" class="btn btn-ghost hc-limpar" onclick="hcLimpar()">Limpar filtros</button>`:''}
    </div></div>`;}
/* tabela de uma subaba: cabeçalho (th: [rótulo, classe]) e linhas prontas; no celular cada linha vira um cartão (nome, total e menu; o resto embaixo) */
function hcTabHTML(tipo,ths,linhas,vazio){
  return `<section class="card lc-card hc-card" aria-label="${esc(HC_ROT[tipo][1])}"><table class="hc-tab hc-${tipo}" data-tipo="${tipo}"><thead><tr>${ths.map(([l,c])=>`<th${c?` class="${c}"`:''}>${l}</th>`).join('')}<th class="c-mais no-print"></th></tr></thead><tbody>${linhas.join('')}</tbody></table>
    <div class="hc-nada" id="hcNada" hidden>${vazio}</div></section>`;}
const hcB=(...p)=>esc(lmNorm(p.join(' ')));
function hcItensHTML(itens){
  return hcTabHTML('itens',[['Data'],['Produto'],['Fornecedor'],['NF','c-opc'],['Qtd','num c-qtd'],['Preço unit.','num'],['Variação','num c-opc'],['Total','num']],
    itens.map((x,i)=>`<tr data-b="${hcB(x.ins.nome,x.forn,x.nf,x.nf?nfKey(x.nf):'')}" data-v="${x.valor}">
      <td class="c-sec c-data">${fmtDataBR(x.data)}</td><td class="c-nome"><b>${esc(x.ins.nome)}</b></td><td class="c-sec c-forn">${esc(x.forn)}</td>
      <td class="c-sec c-nf c-opc"${x.nf?' data-l="NF"':''}>${x.nf?esc(x.nf):'<span class="hc-soft">sem NF</span>'}</td>
      <td class="num c-sec c-qtd">${esc(estQ(x.qtd,x.uni))}</td><td class="num c-sec c-preco" data-l="a">${estHistPreco(x.vun)}${hcPor(x.uni)}</td><td class="num c-sec c-var c-opc">${hcVar(x.vr,x.ant)}</td>
      <td class="num c-tot"><b>${fmtBRL(x.valor)}</b></td>${hcMais('item',i,x.ins.nome)}</tr>`),'Nenhuma compra bate com a busca.');}
function hcNotasHTML(notas){
  return hcTabHTML('notas',[['Data'],['Fornecedor'],['NF'],['Produtos','c-opc'],['Itens','num'],['Total','num']],
    notas.map((n,i)=>`<tr data-b="${hcB(n.forn,n.nf,n.nf?nfKey(n.nf):'',n.itens.map(x=>x.ins.nome).join(' '))}" data-v="${n.total}">
      <td class="c-sec c-data">${fmtDataBR(n.data)}</td><td class="c-nome"><b>${esc(n.forn)}</b></td>
      <td class="c-sec c-nf"${n.nf?' data-l="NF"':''}>${n.nf?esc(n.nf):'<span class="hc-soft">sem NF</span>'}</td>
      <td class="c-sec c-prods hc-trunca c-opc" title="${esc(n.itens.map(x=>x.ins.nome).join(', '))}">${esc(n.itens.map(x=>x.ins.nome).join(', '))}</td>
      <td class="num c-sec c-n" data-s="${n.itens.length===1?'item':'itens'}">${n.itens.length}</td>
      <td class="num c-tot"><b>${fmtBRL(n.total)}</b></td>${hcMais('nota',i,n.forn)}</tr>`),'Nenhuma nota bate com a busca.');}
function hcProdutosHTML(prods){
  return hcTabHTML('produtos',[['Produto'],['Compras','num c-opc'],['Último preço','num'],['Variação','num'],['Menor preço','num'],['Mais barato em','c-opc'],['Preço médio','num c-opc'],['Total','num']],
    prods.map((g,i)=>{const u=g.ult.uni;return `<tr data-b="${hcB(g.ins.nome,[...g.forns].join(' '))}" data-v="${g.total}">
      <td class="c-nome"><b>${esc(g.ins.nome)}</b></td><td class="num c-sec c-n c-opc" data-s="${g.itens.length===1?'compra':'compras'}">${g.itens.length}</td>
      <td class="num c-sec c-preco" data-l="último">${estHistPreco(g.ult.vun)}${hcPor(u)}</td><td class="num c-sec c-var">${hcVar(g.vr,g.ult.ant)}</td>
      <td class="num c-sec c-menor" data-l="menor">${g.itens.length>1?estHistPreco(g.menor.vun)+hcPor(u):'<span class="hc-soft">—</span>'}</td>
      <td class="c-sec c-forn hc-trunca c-opc" title="${esc(g.menor.forn)}">${g.nForn>1?esc(g.menor.forn):'<span class="hc-soft">só '+esc(g.menor.forn)+'</span>'}</td>
      <td class="num c-sec c-medio c-opc" data-l="médio">${estHistPreco(g.medio)}${hcPor(u)}</td>
      <td class="num c-tot"><b>${fmtBRL(g.total)}</b></td>${hcMais('produto',i,g.ins.nome)}</tr>`;}),'Nenhum produto bate com a busca.');}
function hcFornsHTML(forns,total){
  return hcTabHTML('fornecedores',[['Fornecedor'],['Notas','num'],['Produtos','num c-opc'],['Última compra','c-data'],['Participação'],['Total','num']],
    forns.map((g,i)=>{const p=total>0?g.total/total*100:0;return `<tr data-b="${hcB(g.nome)}" data-v="${g.total}">
      <td class="c-nome"><b>${esc(g.nome)}</b></td><td class="num c-sec c-n" data-s="${g.notas.size===1?'nota':'notas'}">${g.notas.size}</td>
      <td class="num c-sec c-n c-opc" data-s="${g.prods.size===1?'produto':'produtos'}">${g.prods.size}</td><td class="c-sec c-data" data-l="última">${fmtDataBR(g.ult)}</td>
      <td class="c-sec c-part"><span class="hc-part"><span class="hc-part-b"><i style="width:${Math.max(1,p).toFixed(1)}%"></i></span><span class="hc-part-n">${fmtN(p,p<10?1:0)}%</span></span></td>
      <td class="num c-tot"><b>${fmtBRL(g.total)}</b></td>${hcMais('fornecedor',i,g.nome)}</tr>`;}),'Nenhum fornecedor bate com a busca.');}
function hcSemProdutoHTML(ls){
  return hcTabHTML('semproduto',[['Data'],['Descrição'],['Fornecedor'],['NF'],['Total','num']],
    ls.map((l,i)=>`<tr data-b="${hcB(l.descricao||'',l.fornecedor||'',l.nfe||'')}" data-v="${+l.valor||0}">
      <td class="c-sec c-data">${fmtDataBR(l.data)}</td><td class="c-nome"><b>${esc(l.descricao||l.sub||'Sem descrição')}</b></td><td class="c-sec c-forn">${esc((l.fornecedor||'').trim()||'Sem fornecedor')}</td>
      <td class="c-sec c-nf"${l.nfe?' data-l="NF"':''}>${l.nfe?esc(l.nfe):'<span class="hc-soft">sem NF</span>'}</td>
      <td class="num c-tot"><b>${fmtBRL(+l.valor||0)}</b></td>${hcMais('sem',i,l.descricao||'lançamento')}</tr>`),'Nenhum lançamento bate com a busca.');}
/* menu ⋯ da linha: o detalhe que não cabe na tabela e as ações secundárias */
function hcAcoes(tipo,i){const U=HC_ULT;if(!U)return;
  const bt=(txt,js,ic)=>`<button type="button" class="btn btn-ghost" onclick="closeModal();${js}">${UX_SVG(UX_P[ic]||'')}${txt}</button>`;
  const lin=(a,b)=>`<div class="lc-acoes-l"><span>${a}</span><b>${b}</b></div>`;
  let tit='',corpo='',bts='';
  if(tipo==='item'){const x=U.itens[i];if(!x)return;tit=x.ins.nome;
    corpo=lin('Comprado em',fmtDataBR(x.data))+lin('Fornecedor',esc(x.forn))+(x.nf?lin('NF',esc(x.nf)):'')+lin('Quantidade',esc(estQ(x.qtd,x.uni)))+lin('Preço unitário',estHistPreco(x.vun)+'/'+esc(x.uni))
      +(x.ant?lin('Compra anterior',`${estHistPreco(x.ant.vun)}/${esc(x.ant.uni)}, ${fmtDataBR(x.ant.data)}`):'')+lin('Total',fmtBRL(x.valor));
    bts=bt('Abrir lançamento',`editLancamento('${x.l.id}')`,'edit')+bt('Ver todas as compras deste produto',`hcVerProduto('${x.ins.id}')`,'list')+bt('Abrir produto',`editInsumo('${x.ins.id}')`,'box');}
  else if(tipo==='nota'){const n=U.notas[i];if(!n)return;tit=n.forn+(n.nf?' · NF '+n.nf:'');
    corpo=`<div class="lc-acoes-t">${fmtDataBR(n.data)} · ${n.itens.length} ${n.itens.length===1?'item':'itens'} · ${fmtBRL(n.total)}</div>`
      +n.itens.map(x=>`<button type="button" class="hc-acoes-it" title="Abrir lançamento" onclick="closeModal();editLancamento('${x.l.id}')"><span>${esc(x.ins.nome)}<small>${esc(estQ(x.qtd,x.uni))} a ${estHistPreco(x.vun)}/${esc(x.uni)}</small></span><b>${fmtBRL(x.valor)}</b></button>`).join('');
    bts=bt('Ver os itens na tabela',`hcVerNota(${i})`,'list')+bt('Todas as notas deste fornecedor',`hcVerForn(HC_ULT.notas[${i}].forn,'notas')`,'doc');}
  else if(tipo==='produto'){const g=U.prods[i];if(!g)return;tit=g.ins.nome;const u=esc(g.ult.uni);
    corpo=lin('Compras no período',String(g.itens.length))+lin('Última',`${estHistPreco(g.ult.vun)}/${u}, ${esc(g.ult.forn)}, ${fmtDataBR(g.ult.data)}`)
      +(g.itens.length>1?lin('Menor',`${estHistPreco(g.menor.vun)}/${u}, ${esc(g.menor.forn)}, ${fmtDataBR(g.menor.data)}`)+lin('Médio',`${estHistPreco(g.medio)}/${u}`):'')
      +lin('Fornecedores',esc([...g.forns].join(', ')))+lin('Total',fmtBRL(g.total));
    bts=bt('Ver as compras deste produto',`hcVerProduto('${g.ins.id}')`,'list')+(typeof estKardex==='function'?bt('Ver entradas e saídas do estoque',`estKardex('${g.ins.id}')`,'bars'):'')+bt('Abrir produto',`editInsumo('${g.ins.id}')`,'box');}
  else if(tipo==='fornecedor'){const g=U.forns[i];if(!g)return;tit=g.nome;
    corpo=lin('Notas',String(g.notas.size))+lin('Produtos',String(g.prods.size))+lin('Última compra',fmtDataBR(g.ult))+lin('Total no período',fmtBRL(g.total));
    bts=bt('Ver as notas',`hcVerForn(HC_ULT.forns[${i}].nome,'notas')`,'doc')+bt('Ver item a item',`hcVerForn(HC_ULT.forns[${i}].nome,'itens')`,'list');}
  else if(tipo==='sem'){const l=U.sem[i];if(!l)return;tit=l.descricao||'Lançamento sem produto';
    corpo=`<div class="hint" style="margin-bottom:10px">Este lançamento de CMV não tem produto vinculado, por isso fica fora do histórico, dos preços e do custo médio. Abra o lançamento e escolha o produto.</div>`
      +lin('Data',fmtDataBR(l.data))+lin('Fornecedor',esc((l.fornecedor||'').trim()||'Sem fornecedor'))+(l.nfe?lin('NF',esc(l.nfe)):'')+lin('Total',fmtBRL(+l.valor||0));
    bts=bt('Abrir lançamento para vincular',`editLancamento('${l.id}')`,'edit');}
  modal(`<div class="modal-head"><h3>${esc(tit)}</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body lc-acoes-m hc-acoes-m"><div class="lc-acoes-sec">${corpo}</div><div class="lc-acoes-b">${bts}</div></div>`);}
function estHistHTML(){const {de,ate}=estHistPeriodo();const rows=estHistLinhas();const sem=hcSemProduto();
  const notas=hcNotas(rows),prods=hcProdutos(rows),forns=hcForns(rows),total=rows.reduce((s,x)=>s+x.valor,0);
  const subs=[['compras','Compras',notas.length],['produtos','Produtos',prods.length],['fornecedores','Fornecedores',forns.length],['semproduto','Sem produto',sem.length]].filter(([k,,n])=>k!=='semproduto'||n>0);
  if(!subs.some(([k])=>k===estHist.sub))estHist.sub='compras';const sub=estHist.sub;if(sub!=='produtos')estHist.alta=false;
  const nAlta=prods.filter(g=>g.vr!=null&&g.vr>=0.5).length,nBaixa=prods.filter(g=>g.vr!=null&&g.vr<=-0.5).length;
  const prodsTela=estHist.alta?prods.filter(g=>g.vr!=null&&g.vr>=0.5):prods;
  HC_ULT={itens:rows,notas,prods:prodsTela,forns,sem};
  const fornsTodos=ordPt([...new Set((DB.lancamentos||[]).filter(l=>(l.insumoId||l.grupo==='CMV')&&(l.fornecedor||'').trim()).map(l=>l.fornecedor.trim()))]);
  const subHTML=subabasHTML(subs.map(([k,l,n])=>[k,l,{pos:` <span class="lc-sub-n">${n}</span>`}]),sub,k=>`hcIr('${k}')`,{cls:'no-print',rot:'Seções do Histórico de compras'});
  const per=(HC_PER.find(([k])=>k===estHist.per)||[,''])[1];
  const imp=`<div class="print-only" style="margin-bottom:14px"><div style="font-family:'Inter',system-ui,sans-serif;font-size:22px;font-weight:700">Histórico de compras</div>
    <div style="font-size:13px;color:#555">${esc((DB.conta&&DB.conta.restaurante)||'Restaurante')} · ${fmtDataBR(de)} a ${fmtDataBR(ate)}${estHist.forn?' · '+esc(estHist.forn):''}</div></div>`;
  let corpo,tools;const ITENS=estHist.visao==='itens';
  if(sub==='semproduto'){
    tools=hcToolsHTML({n:sem.length,tipo:'semproduto',tot:sem.reduce((s,l)=>s+(+l.valor||0),0),forns:fornsTodos,ph:'Buscar descrição, fornecedor ou NF'});
    corpo=`<div class="no-print hc-aviso">${UX_SVG(UX_P.info)}<span>Lançamentos de CMV sem produto vinculado ficam fora do histórico, dos preços e do custo médio. Abra cada um pelo menu ⋯ e escolha o produto.</span></div>`+hcSemProdutoHTML(sem);}
  else if(!rows.length){tools=hcToolsHTML({n:0,tipo:sub==='compras'?(ITENS?'itens':'notas'):sub,tot:null,forns:fornsTodos,ph:'Buscar produto, fornecedor ou NF'});
    corpo=`<div class="card">${emptyState('Nenhuma compra no período','As compras aparecem aqui quando o lançamento tem um produto vinculado (leitor de notas ou lançamento manual com produto). Troque o período ou o fornecedor para ver outras datas.','lancarModal()')}</div>`;}
  else if(sub==='produtos'){tools=hcToolsHTML({n:prodsTela.length,tipo:'produtos',tot:prodsTela.reduce((s,g)=>s+g.total,0),forns:fornsTodos,ph:'Buscar produto ou fornecedor'});
    corpo=(estHist.alta?`<div class="no-print lc-filtro-crit hc-filtro">Mostrando só os produtos com o preço em alta. <a class="gp-link" onclick="hcAltaSet(false)">Ver todos</a></div>`:'')+hcProdutosHTML(prodsTela);}
  else if(sub==='fornecedores'){tools=hcToolsHTML({n:forns.length,tipo:'fornecedores',tot:total,forns:fornsTodos,ph:'Buscar fornecedor'});corpo=hcFornsHTML(forns,total);}
  else{tools=hcToolsHTML({n:ITENS?rows.length:notas.length,tipo:ITENS?'itens':'notas',tot:total,forns:fornsTodos,ph:'Buscar produto, fornecedor ou NF'});corpo=ITENS?hcItensHTML(rows):hcNotasHTML(notas);}
  const kpis=sub==='semproduto'?'':hcKpisHTML({de,ate,total,nNotas:notas.length,forns,nProd:prods.length,nItens:rows.length,nAlta,nBaixa});
  return `${estTabsHTML()}${subHTML}${imp}${kpis}${tools}${corpo}`;}
const EST_ABA_PERM={contagem:['posicao'],mov:['mov'],contar:['contagem'],producao:['producao'],requisicoes:['req_criar','req_separar'],vendas:['vendas'],vendaspdv:['vendas'],compras:['compras'],porcoes:['compras'],historico:['historico']};
function estAbasPermitidas(){return EST_ABAS.filter(([k])=>(k!=='vendaspdv'||(DB.fin&&(DB.fin.pdvTipo==='takeat'||DB.fin.pdvTipo==='suitable'||DB.fin.pdvTipo==='cardapioweb'||DB.fin.pdvTipo==='mpi'||DB.fin.pdvTipo==='deeliv'||DB.fin.pdvTipo==='pdvlegal')))&&(EST_ABA_PERM[k]||[]).some(p=>pode(p)));}
/* #150: um componente para ABAS (trocam a tela: Estoque & Compras, Financeiro, Buffet) e outro para SUBABAS (trocam a visão dentro
   da tela, em controle segmentado, como Financeiro → Lançamentos e as sub-abas da Produção). Filtro continua em chip (.pill-filter).
   itens: [[chave, rótulo, {cls, pre, pos}]] (pre/pos: HTML antes/depois do rótulo, ex.: ícone ou contador);
   acao(chave) devolve o JS do clique; o.cls entra no contêiner (as classes antigas ficam para os temas e os smokes). Tela nova usa estes dois. */
function abasHTML(itens,ativo,acao,o){o=o||{};return `<div class="pill-filter tabs${o.cls?' '+o.cls:''}" role="tablist"${o.rot?` aria-label="${o.rot}"`:''} onscroll="abasFade(this)">${itens.map(([k,l,x])=>{x=x||{};return `<button type="button" role="tab" aria-selected="${ativo===k}" class="${ativo===k?'on':''}${x.cls?' '+x.cls:''}" data-aba="${k}" onclick="${acao(k)}">${x.pre||''}${l}${x.pos||''}</button>`;}).join('')}</div>`;}
function subabasHTML(itens,ativo,acao,o){o=o||{};return `<div class="pill-filter subabas${o.cls?' '+o.cls:''}" role="tablist"${o.rot?` aria-label="${o.rot}"`:''} onscroll="abasFade(this)">${itens.map(([k,l,x])=>{x=x||{};return `<button type="button" role="tab" aria-selected="${ativo===k}" class="${ativo===k?'on':''}${x.cls?' '+x.cls:''}" data-aba="${k}" onclick="${acao(k)}">${x.pre||''}${l}${x.pos||''}</button>`;}).join('')}</div>`;}
/* fileira de abas mais larga que a tela: a ativa fica à vista e a borda direita esmaece enquanto houver aba escondida */
function abasFade(el){if(!el)return;const sobra=el.scrollWidth-el.clientWidth;el.classList.toggle('abas-mais',sobra>1&&el.scrollLeft<sobra-2);}
function abasAjusta(root){(root||document).querySelectorAll('.pill-filter.tabs,.pill-filter.subabas').forEach(el=>{if(el.scrollWidth>el.clientWidth+1&&!el.dataset.abaVista){el.dataset.abaVista='1';const on=el.querySelector('button.on');
    if(on){const a=on.getBoundingClientRect().left-el.getBoundingClientRect().left+el.scrollLeft,b=a+on.offsetWidth;if(b>el.scrollLeft+el.clientWidth-40||a<el.scrollLeft)el.scrollLeft=Math.max(0,a-40);}}abasFade(el);});}
/* #51 (parte 2): seção dos indicadores do topo da aba (cartões de KPI e, logo abaixo, os chips de status), separada da tabela.
   corpo: a .kpi-grid (e o que for da seção); o.rot troca o rótulo "Indicadores"; o.extra entra à direita do rótulo. */
function kpiSecHTML(corpo,o){o=o||{};if(!corpo)return '';return `<section class="kpi-sec${o.cls?' '+o.cls:''}" aria-label="${o.rot||'Indicadores'}"><div class="kpi-sec-cab no-print"><span>${o.rot||'Indicadores'}</span>${o.extra||''}</div>${corpo}</section>`;}
function estTabsHTML(){return abasHTML(estAbasPermitidas(),estoqueTab,k=>`estoqueTab='${k}';viewEstoque()`,{cls:'no-print',rot:'Abas de Estoque & Compras'});}
function estTipoTag(t){const T=EST_TIPOS[t]||['?','tag-gray'];return `<span class="tag ${T[1]}">${T[0]}</span>`;}
function estProdDatalist(id,soPrimarios){return `<datalist id="${id}">${Object.values(DB.insumos).filter(estEstocavel).filter(i=>!soPrimarios||i.tipo!=='preparado').sort((a,b)=>a.nome.localeCompare(b.nome)).map(i=>`<option value="${esc(i.nome)}"></option>`).join('')}</datalist>`;}
function estProdPorNome(nome,soPrimarios,modo){const n=lmNorm(nome);if(!n)return null;const L=Object.values(DB.insumos).filter(estEstocavel).filter(i=>!soPrimarios||i.tipo!=='preparado');const exato=L.find(i=>lmNorm(i.nome)===n);const comeca=L.filter(i=>lmNorm(i.nome).startsWith(n));
  /* digitando: só reconhece quando o nome está completo e nenhum outro produto continua com ele (escolher na lista dá o nome inteiro); antes pegava o 1º produto pela 1ª letra e pulava o cursor para a quantidade */
  if(modo==='digitando')return exato&&comeca.length===1?exato:null;
  /* ao sair do campo: nome completo, ou o começo de um único produto */
  if(modo==='final')return exato||(comeca.length===1?comeca[0]:null);
  return exato||comeca[0]||null;}
/* ao sair do campo de produto, redesenha depois do clique e devolve o foco ao campo que a pessoa escolheu (mesma classe e posição) */
/* lista de produtos própria (no lugar da datalist do navegador, que muda de lugar conforme o que se digita e no celular vira uma faixa sobre o teclado):
   fica sempre logo abaixo do campo, filtra pelo começo e pelo meio do nome, setas + Enter escolhem, Esc fecha, tocar no item escolhe */
let EST_SUG=null;
function estSugFechar(){const b=document.getElementById('estSug');if(b)b.remove();EST_SUG=null;}
function estSugPos(){if(!EST_SUG)return;const b=document.getElementById('estSug');const inp=EST_SUG.inp;if(!b||!document.body.contains(inp))return estSugFechar();
  const r=inp.getBoundingClientRect();const vv=window.visualViewport;const T=vv?vv.offsetTop:0,H=vv?vv.height+vv.offsetTop:window.innerHeight;
  /* no celular a lista ocupa a largura da linha (produto + quantidade) */
  const lin=ehMobile()?(inp.closest('.tr-row,.em-row')||inp).getBoundingClientRect():r;
  const abaixo=H-r.bottom-12,acima=r.top-T-12;
  /* o lado (abaixo/acima) é escolhido uma vez ao abrir e não muda enquanto a pessoa digita */
  if(!EST_SUG.lado)EST_SUG.lado=(abaixo>=200||abaixo>=acima)?'abaixo':'acima';
  const h=Math.max(110,Math.min(264,EST_SUG.lado==='abaixo'?abaixo:acima));
  b.style.left=Math.max(4,lin.left)+'px';b.style.width=lin.width+'px';b.style.maxHeight=h+'px';
  if(EST_SUG.lado==='abaixo'){b.style.top=(r.bottom+4)+'px';b.style.bottom='';}else{b.style.top='';b.style.bottom=(window.innerHeight-r.top+4)+'px';}}
function estSugAbrir(inp,soPrim,pick,filtro){const q=lmNorm(inp.value);const cmp=(a,b)=>a.nome.localeCompare(b.nome,'pt',{sensitivity:'base'});
  let L=Object.values(DB.insumos).filter(estEstocavel).filter(i=>!soPrim||i.tipo!=='preparado').filter(i=>!filtro||filtro(i));
  if(q){const ini=[],meio=[];L.forEach(i=>{const n=lmNorm(i.nome);if(n.startsWith(q))ini.push(i);else if(n.includes(q))meio.push(i);});L=ini.sort(cmp).concat(meio.sort(cmp));}else L.sort(cmp);
  L=L.slice(0,50);estSugMostra(inp,L,pick);}
function estSugMostra(inp,L,pick,atual){if(!L.length)return estSugFechar();
  let b=document.getElementById('estSug');if(!b){b=document.createElement('div');b.id='estSug';b.className='est-sug';b.setAttribute('role','listbox');b.onmousedown=e=>e.preventDefault();document.body.appendChild(b);}
  EST_SUG={inp,itens:L,idx:-1,pick,lado:EST_SUG&&EST_SUG.inp===inp?EST_SUG.lado:null};
  b.innerHTML=L.map((i,k)=>`<div class="est-sug-i" role="option" onclick="estSugEscolher(${k})">${esc(i.nome)}</div>`.replace('class="est-sug-i"',i.nome===atual?'class="est-sug-i cur"':'class="est-sug-i"')).join('');b.scrollTop=0;const cur=b.querySelector('.cur');if(cur)cur.scrollIntoView({block:'nearest'});estSugPos();}
/* lista própria para campo de texto livre (fornecedor etc.): abre ao focar, clicar e digitar; focar/clicar mostra tudo e marca o atual; digitando filtra sem acento nem maiúscula; texto novo continua valendo */
function estSugTxt(inp,fonte,digitando){const q=digitando?lmNorm(inp.value):'';let nomes=[...new Set((typeof fonte==='function'?fonte():fonte).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt',{sensitivity:'base'}));
  if(q){const ini=[],meio=[];nomes.forEach(n=>{const m=lmNorm(n);if(m.startsWith(q))ini.push(n);else if(m.includes(q))meio.push(n);});nomes=ini.concat(meio);}
  const atual=inp.value;estSugMostra(inp,nomes.slice(0,80).map(n=>({id:n,nome:n})),v=>{inp.value=v;inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}));},atual);}
const lmFornNomes=()=>((DB.fin&&DB.fin.fornecedores)||[]).map(f=>f.nome);
function estSugEscolher(k){const s=EST_SUG;if(!s)return;const ins=s.itens[k];estSugFechar();if(ins){s.inp.value=ins.nome;s.pick(ins.id);}}
function estSugTecla(e){const s=EST_SUG;if(!s||s.inp!==e.target)return;const n=s.itens.length;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();s.idx=(s.idx+(e.key==='ArrowDown'?1:-1)+n)%n;const els=document.querySelectorAll('#estSug .est-sug-i');els.forEach((el,k)=>el.classList.toggle('on',k===s.idx));if(els[s.idx])els[s.idx].scrollIntoView({block:'nearest'});}
  else if(e.key==='Enter'&&s.idx>=0){e.preventDefault();e.stopPropagation();estSugEscolher(s.idx);}
  else if(e.key==='Escape'){e.stopPropagation();estSugFechar();}
  else if(e.key==='Tab')estSugFechar();}
function estSugSaiu(inp){setTimeout(()=>{if(EST_SUG&&EST_SUG.inp===inp&&document.activeElement!==inp)estSugFechar();},200);}
/* Campos de texto com lista (#317): o <input list> do navegador filtra pelo que já está escrito, não abre pela seta quando o campo está
   preenchido e no celular vira uma faixa sobre o teclado. Todo input[list] passa a usar a lista própria acima (lê as <option> da
   datalist; texto livre continua valendo). Abre ao focar, clicar e digitar; focar/clicar mostra tudo e marca o atual; digitando filtra sem acento. */
function ltxtOpcoes(inp){const id=inp.dataset.ltxt;const dl=id&&document.getElementById(id);return dl?[...dl.options].map(o=>o.value).filter(Boolean):[];}
function ltxtAbrir(inp,digitando){const q=digitando?lmNorm(inp.value):'';let nomes=[...new Set(ltxtOpcoes(inp))];
  if(q){const ini=[],meio=[];nomes.forEach(n=>{const m=lmNorm(n);if(m.startsWith(q))ini.push(n);else if(m.includes(q))meio.push(n);});nomes=ini.concat(meio);}
  if(!nomes.length)return estSugFechar();
  const atual=inp.value;nomes=nomes.slice(0,80);
  let b=document.getElementById('estSug');if(!b){b=document.createElement('div');b.id='estSug';b.className='est-sug';b.setAttribute('role','listbox');b.onmousedown=e=>e.preventDefault();document.body.appendChild(b);}
  EST_SUG={inp,itens:nomes.map(n=>({id:n,nome:n})),idx:-1,lado:EST_SUG&&EST_SUG.inp===inp?EST_SUG.lado:null,pick:v=>{inp.value=v;inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}));}};
  b.innerHTML=nomes.map((n,k)=>`<div class="est-sug-i${n===atual?' cur':''}" role="option" onclick="estSugEscolher(${k})">${esc(n)}</div>`).join('');b.scrollTop=0;
  const c=b.querySelector('.cur');estSugPos();if(c&&!q)c.scrollIntoView({block:'nearest'});}
function ltxtAlvo(e){const t=e.target;if(!t||t.tagName!=='INPUT')return null;if(t.dataset.ltxt)return t;const l=t.getAttribute('list');if(!l||l==='lm_forn')return null;
  t.dataset.ltxt=l;t.removeAttribute('list');t.setAttribute('autocomplete','off');return t;}
document.addEventListener('focusin',e=>{const t=ltxtAlvo(e);if(t)ltxtAbrir(t,false);});
document.addEventListener('click',e=>{const t=ltxtAlvo(e);if(t)ltxtAbrir(t,false);});
document.addEventListener('input',e=>{if(!e.isTrusted)return;const t=ltxtAlvo(e);if(t)ltxtAbrir(t,true);});
document.addEventListener('keydown',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.ltxt){if(e.key==='ArrowDown'&&!EST_SUG)ltxtAbrir(t,false);estSugTecla(e);}},true);
document.addEventListener('focusout',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.ltxt)estSugSaiu(t);});
document.addEventListener('scroll',estSugPos,true);window.addEventListener('resize',estSugPos);if(window.visualViewport)window.visualViewport.addEventListener('resize',estSugPos);
function estFocoGuardar(box){const a=document.activeElement;if(!box||!a||!box.contains(a))return null;const cls=[...a.classList].find(c=>/^(em|tr)-[nq]$/.test(c));if(!cls)return null;return {cls,idx:[...box.querySelectorAll('.'+cls)].indexOf(a)};}
function estFocoVoltar(box,f){if(!box||!f)return false;const el=box.querySelectorAll('.'+f.cls)[f.idx];if(el){el.focus();return true;}return false;}
function estQ(v,u){return fmtN(+v||0,3).replace(/,?0+$/,'')+(u?' '+u:'');}
function estArmChip(arm){return estMultiArm()?`<span class="tag tag-gray" style="font-size:10.5px;padding:1px 7px">${esc(estArmNome(arm))}</span>`:'';}
function estAlertasHTML(items,chips){const h=hojeISO();const abaixo=items.filter(x=>x.naLista&&!estCompraAtiva(x.ins)).length;const nComprados=items.filter(x=>estCompraAtiva(x.ins)).length;let rupt=0,parados=0;
  items.forEach(x=>{const i=estInfoProduto(x.ins);if(i.ruptura&&!x.naLista)rupt++;if(i.semMov30&&(+x.ins.estoqueAtual||0)>0)parados++;});
  const ult=estContagens().slice().sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0];const neg=estMultiArm()?estNegativos():[];const pend=pdvPendentes().reduce((s,v)=>s+(v.itens||[]).length,0);
  const nCrit=items.filter(x=>x.naLista&&x.crit>0&&x.atual<=x.crit&&!estCompraAtiva(x.ins)).length;const partes=[];if(abaixo)partes.push(`<a onclick="estoqueTab='compras';viewEstoque()" style="color:var(--red);font-weight:600;cursor:pointer" title="${nCrit?nCrit+' no ponto de pedido (crítico)':''}">${abaixo} para comprar${nCrit?' · '+nCrit+' no crítico':''}</a>`);
  if(nComprados)partes.push(`<a onclick="estoqueTab='compras';viewEstoque()" style="color:var(--navy);font-weight:600;cursor:pointer">${nComprados} comprado(s) aguardando chegada</a>`);
  if(neg.length)partes.push(`<a onclick="estRegularizarNegativos()" style="color:var(--red);font-weight:700;cursor:pointer" title="Saiu de um armazém mais do que entrou nele: faltou registrar uma transferência ou produção. Clique para regularizar transferindo do principal.">${neg.length} saldo(s) negativo(s) em armazém</a>`);
  if(rupt)partes.push(`<span style="color:var(--amber);font-weight:600" title="Pelo consumo dos últimos 30 dias, o saldo acaba em até 7 dias">${rupt} com ruptura prevista em 7 dias</span>`);
  if(parados)partes.push(`<span style="color:var(--soft)" title="Com saldo, mas sem nenhuma movimentação há mais de 30 dias">${parados} parado(s) há 30 dias</span>`);
  if(pend)partes.push(`<a onclick="estoqueTab='vendas';viewEstoque()" style="color:var(--amber);font-weight:600;cursor:pointer">${pend} item(ns) do PDV sem ficha vinculada</a>`);
  const dCont=ult?Math.max(0,gpDias(ult.data,h)||0):0,atrasada=!!ult&&dCont>EST_CONTAGEM_PRAZO_DIAS;const hA=dCont===0?'hoje':'há '+dCont+(dCont===1?' dia':' dias');
  const divTxt=ult?` · divergência <b style="color:${Math.abs(ult.totalDif)>0.005?'var(--red)':'var(--green)'}">${fmtBRL(ult.totalDif)}</b>`:'';
  partes.push(ult?(atrasada?`<a data-cont-atrasada="${dCont}" onclick="estoqueTab='contar';viewEstoque()" style="color:var(--amber);font-weight:600;cursor:pointer" title="A última contagem física foi em ${fmtDataBR(ult.data)}. O prazo é de ${EST_CONTAGEM_PRAZO_DIAS} dias. Clique para abrir a Contagem física.">contagem atrasada: ${hA}</a>${divTxt}`:`<span data-cont-prazo="${dCont}">última contagem <b>${fmtDataBR(ult.data)}</b> (${hA})${divTxt}</span>`):`<a onclick="estoqueTab='contar';viewEstoque()" style="color:var(--gold);font-weight:600;cursor:pointer">nenhuma contagem física ainda</a>`);
  const cfg=estCfg();const auto=[cfg.entradas?'compras':'',cfg.vendas?'vendas':'',cfg.perdas?'desperdícios':''].filter(Boolean);
  return `<div class="card card-pad no-print" id="estPosStatus" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;padding:10px 14px;margin-bottom:14px;font-size:12.5px">
    <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">${partes.join('<span style="color:var(--line)">|</span>')}${chips||''}</div>
    <div style="font-size:11.5px;color:var(--soft)">${estMultiArm()?estArmazens().length+' armazéns · ':''}Automático: ${auto.length?auto.join(', '):'nada'} · <a onclick="estCfgModal()" style="color:var(--navy);cursor:pointer;font-weight:600">configurar</a></div></div>`;}
/* Trava do estoque, por restaurante e desligada por padrão: só dono e administrador ligam ou desligam. */
function estCfgTrava(k,v){if(k!=='semNegativo')return;if(!souAdminConta()){toast('Só o administrador muda a trava');return estCfgModal();}estCfg()[k]=!!v;save();}
function estCfgTravasHTML(c){const adm=souAdminConta();
  return `<div data-est-travas style="border-top:1px solid var(--line);margin-top:12px;padding-top:12px"><div style="font-size:13.5px;font-weight:600">Trava ${adm?'':'<span class="hint" style="font-weight:400">só o administrador muda</span>'}</div>
    ${[['semNegativo','Não deixar o saldo ficar negativo','Saída, perda, transferência e requisição sem saldo no armazém não são registradas. Venda e produção continuam baixando, para o PDV não parar.']].map(([k,t,d])=>`<label style="display:flex;gap:10px;align-items:flex-start;padding:10px 0 0;cursor:pointer"><input type="checkbox" data-trava="${k}" ${c[k]?'checked':''} ${adm?'':'disabled'} onchange="estCfgTrava('${k}',this.checked)" style="width:17px;height:17px;margin-top:2px;flex:0 0 auto"><div><div style="font-size:13.5px;font-weight:600">${t}</div><div style="font-size:12px;color:var(--muted)">${d}</div></div></label>`).join('')}</div>`;}
function estCfgModal(){const c=estCfg();const arms=estArmazens();
  modal(`<div class="modal-head"><h3>Controle de estoque</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:12px">O saldo de cada produto é o resultado das movimentações. Escolha o que entra sozinho no livro:</div>
    ${[['entradas','Compras lançadas viram entrada','Todo lançamento com produto vinculado (manual, foto da nota, XML) soma a quantidade ao estoque e recalcula o custo médio.'],['vendas','Vendas baixam os ingredientes','Ao registrar as vendas do dia (aba Baixa por vendas ou pelo PDV), a ficha técnica de cada prato dá baixa nos insumos.'],['perdas','Desperdícios saem do estoque','Cada item registrado em Desperdícios vira uma perda no livro.']].map(([k,t,d])=>`<label style="display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line);cursor:pointer"><input type="checkbox" ${c[k]?'checked':''} onchange="estCfg().${k}=this.checked;save()" style="width:17px;height:17px;margin-top:2px"><div><div style="font-size:13.5px;font-weight:600">${t}</div><div style="font-size:12px;color:var(--muted)">${d}</div></div></label>`).join('')}
    <div style="border-top:1px solid var(--line);margin-top:6px;padding-top:12px">
      <div style="font-size:13.5px;font-weight:600">Armazéns <span class="hint" style="font-weight:400">estoque principal, câmara fria, cozinha…</span></div>
      <div style="font-size:12px;color:var(--muted);margin:2px 0 8px">Com mais de um armazém, cada movimento diz de onde saiu e para onde foi. A venda baixa do armazém escolhido abaixo (normalmente a cozinha) e a requisição transfere do principal para lá.</div>
      <div id="cfg_arms">${arms.map(a=>`<div style="display:flex;gap:8px;align-items:center;padding:5px 0"><input class="input" value="${esc(a.nome)}" style="flex:1;padding:7px 10px" onchange="estArmRenomear('${a.id}',this.value)">${a.id===EST_ARM_PRINCIPAL?'<span class="tag tag-gray">principal</span>':`<label style="display:flex;align-items:center;gap:5px;font-size:11.5px;color:var(--muted);cursor:pointer;white-space:nowrap" title="Setor de produção: devolve preparados ao principal e o estoquista confere antes de entrar"><input type="checkbox" ${a.producao?'checked':''} onchange="estArm('${a.id}').producao=this.checked;save()" style="width:15px;height:15px">produção</label><button class="icon-btn del" title="Remover (só se estiver zerado)" onclick="estArmRemover('${a.id}')">${icoX}</button>`}</div>`).join('')}</div>
      <div style="display:flex;gap:8px;margin-top:6px"><input class="input" id="cfg_arm_novo" placeholder="Novo armazém (ex.: Cozinha)" style="flex:1;padding:7px 10px" onkeydown="if(event.key==='Enter')estArmAdd()"><button class="btn btn-ghost btn-sm" onclick="estArmAdd()">${icoPlus} Adicionar</button></div>
      ${arms.length>1?`<div class="grid-2" style="margin-top:10px"><div class="field" style="margin:0"><label>Vendas baixam de <span class="hint">padrão; cada ficha pode ter o seu setor</span></label>${estArmSelect('cfg_arm_vendas',c.armVendas,`onchange="estCfg().armVendas=this.value;save()"`)}</div><div class="field" style="margin:0"><label>Compras entram em</label>${estArmSelect('cfg_arm_entrada',c.armEntrada,`onchange="estCfg().armEntrada=this.value;save()"`)}</div></div>
      <label style="display:flex;gap:10px;align-items:flex-start;padding:10px 0 0;cursor:pointer"><input type="checkbox" ${c.vendasNuncaPrincipal?'checked':''} onchange="estCfg().vendasNuncaPrincipal=this.checked;save()" style="width:17px;height:17px;margin-top:2px"><div><div style="font-size:13.5px;font-weight:600">Vendas nunca saem do estoque principal</div><div style="font-size:12px;color:var(--muted)">Cada prato precisa de um setor de venda na ficha técnica (bar, cozinha, pizzaria…). Prato sem setor não baixa e fica avisado na aba Baixa por vendas.</div></div></label>`:''}
    </div>
    ${estCfgTravasHTML(c)}
    <div style="border-top:1px solid var(--line);margin-top:12px;padding-top:12px"><div class="field" style="margin:0"><label>Sistema de vendas (PDV) <span class="hint">opcional · só o nome, para os relatórios</span></label><input class="input" value="${esc((DB.fin&&DB.fin.pdvNome)||'')}" placeholder="Ex.: Vuca, Consumer, Saipos…" onchange="DB.fin.pdvNome=this.value.trim();save()"></div>
      <div style="font-size:11.5px;color:var(--soft);margin-top:6px">As vendas do PDV chegam por planilha (aba Baixa por vendas) ou pela API do Flow. O casamento com a ficha técnica é pelo <b>código no PDV</b> cadastrado na ficha, e o que não casar você vincula uma vez só.</div></div>
    <div style="font-size:11.5px;color:var(--soft);margin-top:12px">A contagem física sempre vale: ela acerta o saldo e mostra a divergência (o que sumiu ou sobrou em relação ao livro).</div>
  </div><div class="modal-foot"><button class="btn btn-primary" onclick="closeModal();viewEstoque()">Fechar</button></div>`);}
function estArmAdd(){const inp=$('#cfg_arm_novo');const nome=((inp&&inp.value)||'').trim();if(!nome)return toast('Dê um nome ao armazém');
  const arms=estArmazens();if(arms.some(a=>lmNorm(a.nome)===lmNorm(nome)))return toast('Já existe um armazém com esse nome');
  let id=lmNorm(nome).replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'')||('arm'+Date.now());if(arms.some(a=>a.id===id))id+='_'+Date.now().toString(36);
  arms.push({id,nome});const c=estCfg();if(arms.length===2&&/cozinha|producao|produção/i.test(nome))c.armVendas=id;save();estCfgModal();toast('Armazém "'+nome+'" criado'+(c.armVendas===id?' · vendas passam a baixar dele':''));}
function estArmRenomear(id,nome){const a=estArm(id);if(!a)return;nome=(nome||'').trim();if(!nome)return;a.nome=nome;save();}
function estArmRemover(id){if(id===EST_ARM_PRINCIPAL)return;const usado=Object.values(DB.insumos).some(i=>Math.abs(estSaldoArm(i,id))>0.0005);if(usado)return toast('Este armazém ainda tem saldo. Transfira ou zere antes de remover.');
  if(!confirm('Remover o armazém "'+estArmNome(id)+'"? Os movimentos antigos continuam no histórico.'))return;DB.fin.armazens=estArmazens().filter(a=>a.id!==id);const c=estCfg();if(c.armVendas===id)c.armVendas=EST_ARM_PRINCIPAL;if(c.armEntrada===id)c.armEntrada=EST_ARM_PRINCIPAL;
  Object.values(DB.insumos).forEach(i=>{if(i.estoquePor&&i.estoquePor[id]!=null){delete i.estoquePor[id];}if(i.armPadrao===id)delete i.armPadrao;});save();estCfgModal();}

/* ----- Kardex do produto ----- */
/* Do mais novo para o mais antigo. A hora do movimento só tem minuto: no empate vale a ordem do livro (o que entrou por
   último no livro fica em cima), senão a saída feita logo depois do ajuste aparecia embaixo dele e o saldo não fechava. */
function estMovRecentes(lista){return lista.map((m,i)=>({m,i,k:(m.data||'')+(m.hora||'')})).sort((a,b)=>b.k.localeCompare(a.k)||b.i-a.i).map(x=>x.m);}
/* arm: mostra só as movimentações de um armazém (toque no saldo dele); o ± Ajuste abre nesse armazém */
function estKardex(id,arm){const ins=DB.insumos[id];if(!ins)return;arm=estMultiArm()&&estArm(arm)?arm:'';const info=estInfoProduto(ins);const movs=estMovRecentes(estMovs().filter(m=>m.insumoId===id&&(!arm||(m.arm||EST_ARM_PRINCIPAL)===arm)));
  const cmp=estCustoAtual(ins);const sal=+ins.estoqueAtual||0;const u=uSym(ins.uni);const multi=estMultiArm();const por=estSyncPor(ins);
  modal(`<div class="modal-head"><h3>${esc(ins.nome)} <span style="font-size:12px;color:var(--soft);font-weight:400">· kardex${ins.tipo==='preparado'?' · subproduto':''}</span></h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:12px">
      ${[['Saldo',estQ(sal,u),sal<(+ins.estoqueMin||0)?'var(--red)':'var(--ink)'],['Mínimo',fmtN(+ins.estoqueMin||0,(+ins.estoqueMin||0)%1?2:0)+' '+u,''],...(podeVerValores()?[['Custo médio',fmtBRL(cmp)+'/'+u,''],['Em estoque',fmtBRL(sal*cmp),'var(--navy)']]:[]),['Consumo/dia',info.cons.diario>0?fmtN(info.cons.diario,2)+' '+u:'—',''],['Cobertura',info.cob!=null?Math.round(info.cob)+' dias':'—',info.ruptura?'var(--red)':'']].map(([l,v,c])=>`<div style="border:1px solid var(--line);border-radius:10px;padding:8px 10px"><div style="font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700">${l}</div><div style="font-size:15px;font-weight:700;color:${c||'var(--ink)'};margin-top:2px">${v}</div></div>`).join('')}
    </div>
    ${multi?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">${estArmazens().map(a=>{const v=+por[a.id]||0;const on=a.id===arm;return `<button type="button" class="dash-pill" data-kx-arm="${esc(a.id)}" aria-pressed="${on}" title="${on?'Ver todos os armazéns':'Ver só '+esc(a.nome)}" style="cursor:pointer;font-family:inherit;min-height:38px;${on?'border-color:var(--navy);box-shadow:0 0 0 1px var(--navy);':v<-0.0005?'border-color:var(--red);':''}" onclick="estKardex('${id}','${on?'':esc(a.id)}')"><span>${esc(a.nome)}</span><b style="color:${v<-0.0005?'var(--red)':'var(--ink)'}">${estQ(v,u)}</b></button>`;}).join('')}</div>${arm?`<div class="gp-mini" style="margin:-4px 0 10px">Mostrando só <b>${esc(estArmNome(arm))}</b>. <a class="gp-link" onclick="estKardex('${id}')">Ver todos</a></div>`:''}`:''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="btn btn-ghost btn-sm" onclick="estMovModal('saida','${id}')">− Saída</button><button class="btn btn-ghost btn-sm" onclick="estMovModal('entrada','${id}')">+ Entrada</button><button class="btn btn-ghost btn-sm" onclick="estMovModal('ajuste','${id}',false,'${esc(arm)}')">± Ajuste</button>${multi?`<button class="btn btn-ghost btn-sm" onclick="estTransfModal('${id}')">⇄ Transferir</button>`:''}${ins.tipo==='preparado'&&pode('producao')?`<button class="btn btn-ghost btn-sm" onclick="estProducaoModal('${id}')">⚙ Produzir</button>`:''}</div>
    ${movs.length?`<div class="scroll-x"><table><thead><tr><th>Data</th><th>Tipo</th>${multi?'<th>Armazém</th>':''}<th class="num">Qtd</th><th class="num">Custo un.</th><th class="num">Saldo</th><th>Origem</th><th></th></tr></thead><tbody>
      ${movs.slice(0,200).map(m=>`<tr><td style="white-space:nowrap">${fmtDataBR(m.data)} <span style="color:var(--soft);font-size:11px">${esc(m.hora||'')}</span></td><td>${estTipoTag(m.tipo)}</td>${multi?`<td style="font-size:12px">${esc(estArmNome(m.arm||EST_ARM_PRINCIPAL))}</td>`:''}<td class="num" style="font-weight:600;color:${m.q>0?'var(--green)':m.q<0?'var(--red)':'var(--muted)'}">${m.q>0?'+':''}${estQ(m.q,u)}</td><td class="num">${fmtBRL(m.custo)}</td><td class="num" title="${multi?'saldo total · neste armazém '+estQ(m.saldoArm!=null?m.saldoArm:m.saldo):''}">${estQ(arm&&m.saldoArm!=null?m.saldoArm:m.saldo)}</td><td style="font-size:12px;color:var(--muted)">${esc(estOrigemTxt(m))}</td><td>${m.origem==='manual'?`<button class="icon-btn del" title="Desfazer" onclick="estMovDel('${m.id}');estKardex('${id}','${esc(arm)}')">${icoX}</button>`:''}</td></tr>`).join('')}
    </tbody></table></div>${movs.length>200?`<div style="font-size:11.5px;color:var(--soft);margin-top:6px">Mostrando as 200 mais recentes de ${movs.length}.</div>`:''}`
    :`<div style="font-size:13px;color:var(--soft);padding:10px 0">Nenhuma movimentação registrada. O saldo atual (${estQ(sal,u)}) veio da contagem manual.</div>`}
  </div><div class="modal-foot"><button class="btn btn-primary" onclick="closeModal();viewEstoque()">Fechar</button></div>`,true);}
function estOrigemTxt(m){const o={lanc:'Compra',nfe:'Nota XML',desp:'Desperdício',venda:'Vendas',contagem:'Contagem',manual:'Manual',transf:'Transferência',producao:'Produção',requisicao:'Requisição',pdv:'PDV'}[m.origem]||m.origem;return o+(m.motivo?' · '+m.motivo:'')+(m.obs?' · '+m.obs:'')+(m.negConf?' · deixou o saldo negativo, confirmado'+(m.negConf.por?' por '+m.negConf.por:'')+(m.negConf.em?' em '+fmtDataBR(String(m.negConf.em).slice(0,10))+' '+new Date(m.negConf.em).toTimeString().slice(0,5):''):'');}
function estMovDel(id){const arr=estMovs();const i=arr.findIndex(m=>m.id===id);if(i<0)return;const m=arr[i];if(m.origem!=='manual'&&m.origem!=='contagem')return toast('Desfaça pela origem (lançamento, desperdício, baixa, transferência ou produção)');
  if(!confirm('Desfazer esta movimentação?'))return;const ins=DB.insumos[m.insumoId];if(ins)estAplicaSaldo(ins,m.arm||EST_ARM_PRINCIPAL,-m.q);estDesfeitoReg(m);arr.splice(i,1);save();toast('Movimentação desfeita');}

/* ----- Nova movimentação manual ----- */
/* ----- Movimentação manual: vários produtos de uma vez (saída, entrada, perda, ajuste) ----- */
let estMovDraft=null, estMovBulkQ='';
const EST_MOV_TIPOS=[['entrada','Entrada'],['saida','Saída'],['perda','Perda'],['ajuste','Ajuste']];
/* #132: cada tipo com cor e ícone próprios (Transferir azul e em destaque, Entrada verde, Saída laranja, Perda vermelho, Ajuste cinza).
   A janela aberta pelo botão geral começa sem tipo: a pessoa escolhe antes de seguir. */
const EST_MOV_ICO={transf:'<path d="M7 7h13M16 3l4 4-4 4M17 17H4M8 13l-4 4 4 4"/>',entrada:'<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
  saida:'<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 17v3h16v-3"/>',perda:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  ajuste:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'};
function estMovIco(k){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EST_MOV_ICO[k]||''}</svg>`;}
function estMovTiposHTML(tipo,transf){
  const t=transf?`<button type="button" class="em-tp em-tp-transf" data-tipo="transf" onclick="estMovLer();estTransfModal((estMovDraft.itens.find(x=>x.insumoId)||{}).insumoId||'')">${estMovIco('transf')}<span>Transferir</span></button>`:'';
  return `<div class="em-tipos" role="group" aria-label="Tipo da movimentação">${t}${EST_MOV_TIPOS.map(([k,l])=>`<button type="button" class="em-tp em-tp-${k}${tipo===k?' on':''}" data-tipo="${k}" aria-pressed="${tipo===k}" onclick="estMovModal('${k}','',true)">${estMovIco(k)}<span>${l}</span></button>`).join('')}</div>`;}
const EST_MOV_SEM_TIPO='Escolha o tipo da movimentação: Transferir, Entrada, Saída, Perda ou Ajuste.';
/* #352: Ajuste e Contagem gravam o saldo por cima, então não têm armazém padrão: com mais de um que a pessoa possa usar, ela escolhe.
   Antes abriam no Estoque principal e quem contava a cozinha mexia no principal sem perceber. '' = falta escolher. */
function estArmEscolher(){return estMultiArm()&&armazensPermitidos().length>1;}
function estArmPede(sel){toast('Escolha o armazém');const e=$(sel);if(e){e.style.borderColor='var(--red)';e.focus();}}
function estMovArmDef(tipo,ins){const cfg=estCfg();return tipo==='entrada'?estArmEntradaDe(ins):tipo==='ajuste'?(estArmEscolher()?'':EST_ARM_PRINCIPAL):cfg.armVendas;}
/* #363: saída/ajuste num armazém não mexe no saldo dos outros. No cliente piloto o açúcar ficou 10 dias parado no Bar e na Cozinha
   porque toda saída era lançada no Estoque principal com o setor só na observação. Aviso na linha e confirmação quando a obs cita outro armazém. */
function estOutrosArm(ins,arm){if(!ins||!estMultiArm())return [];const por=estPor(ins);const a=arm||EST_ARM_PRINCIPAL;
  return estArmazens().filter(x=>x.id!==a&&Math.abs(+por[x.id]||0)>0.0005).map(x=>({id:x.id,nome:x.nome,v:+por[x.id]||0}));}
function estMovOutrosHTML(ins,d){if(!d||d.tipo==='entrada'||estMovSemArm(d))return '';const o=estOutrosArm(ins,d.arm);if(!o.length)return '';const u=uSym(ins.uni);
  const verbo=d.tipo==='ajuste'?'Este ajuste só muda':'Esta saída só baixa';
  return `<div class="em-outros" style="grid-column:1/-1;margin:-1px 0 2px;font-size:11.5px;line-height:1.35;color:var(--amber);background:var(--amber-bg);border-radius:8px;padding:5px 8px">⚠ Também tem ${o.map(x=>`<b>${estQ(x.v,u)}</b> em ${esc(x.nome)}`).join(' · ')}. ${verbo} <b>${esc(estArmNome(d.arm||EST_ARM_PRINCIPAL))}</b>.${o.filter(x=>setorPermitido(x.id)).slice(0,3).map(x=>` <a class="gp-link" style="font-size:11.5px" onclick="estMovUsarArm('${x.id}')">Usar ${esc(x.nome)}</a>`).join('')}</div>`;}
function estMovSemArm(d){return !!d&&!d.arm&&estArmEscolher();}
/* sem armazém escolhido, a linha mostra o saldo de cada um em vez de um saldo que pode não ser o da pessoa */
function estMovSaldosTxt(ins){const u=uSym(ins.uni);return armazensPermitidos().map(a=>({a,v:estSaldoArm(ins,a.id)})).filter(x=>Math.abs(x.v)>0.0005).map(x=>esc(x.a.nome)+' '+estQ(x.v,u)).join(' · ')||'sem saldo em nenhum armazém';}
function estMovUsarArm(id){if(!estMovDraft)return;estMovLer();estMovDraft.arm=id;estMovDraft.armManual=true;const a=$('#em_arm');if(a)a.value=id;estMovLinhas();}
/* #260: Saída e Perda que deixam o armazém negativo avisam antes de gravar. Função pura: devolve, por produto, o saldo, quanto sai,
   quanto fica e os outros armazéns com saldo. Entrada, Ajuste e os demais tipos nunca avisam. */
function estSaidaNegativa(tipo,arm,itens){if(tipo!=='saida'&&tipo!=='perda')return [];
  const multi=estMultiArm(),a=arm||EST_ARM_PRINCIPAL,soma={};
  (itens||[]).forEach(x=>{const q=parseFloat(x.q);if(x.insumoId&&q>0)soma[x.insumoId]=(soma[x.insumoId]||0)+q;});
  const out=[];Object.keys(soma).forEach(id=>{const ins=DB.insumos[id];if(!ins)return;
    const saldo=multi?estSaldoArm(ins,a):(+ins.estoqueAtual||0),sai=estR(soma[id],3);
    if(sai<=saldo+0.0005)return;
    const outros=multi?estArmazens().filter(x=>x.id!==a&&estSaldoArm(ins,x.id)>0.0005).map(x=>({id:x.id,nome:x.nome,v:estSaldoArm(ins,x.id),troca:setorPermitido(x.id)})):[];
    out.push({insumoId:id,nome:ins.nome,u:uSym(ins.uni),saldo,sai,fica:estR(saldo-sai,3),outros});});
  return out;}
/* Trava "Não deixar o saldo ficar negativo": true = barrou e já avisou. Transferência e requisição usam a mesma conta da saída. */
function estNegBarra(arm,itens){if(!estCfg().semNegativo)return false;const neg=estSaidaNegativa('saida',arm,itens);if(!neg.length)return false;estNegConfirma(neg,'saida',arm,true);return true;}
function estNegConfirma(lista,tipo,arm,semTroca){const trava=!!estCfg().semNegativo;const multi=estMultiArm(),onde=multi?esc(estArmNome(arm||EST_ARM_PRINCIPAL)):'O estoque';
  const trocas=[];lista.forEach(it=>it.outros.forEach(o=>{if(o.troca&&!trocas.some(t=>t.id===o.id))trocas.push(o);}));
  const linhas=lista.map(it=>`<div style="margin:8px 0;padding:8px 10px;border:1px solid var(--line);border-radius:10px;font-size:13px;line-height:1.4;text-align:left"><b>${esc(it.nome)}</b><br>${multi?onde+' tem':'Saldo total:'} <b>${estQ(it.saldo,it.u)}</b>. ${tipo==='perda'?'Perdendo':'Saindo'} <b>${estQ(it.sai,it.u)}</b> fica <b style="color:var(--red)">−${estQ(Math.abs(it.fica),it.u)}</b>.${it.outros.length?`<br><span style="color:var(--muted)">O produto está em outro armazém? ${it.outros.map(o=>esc(o.nome)+': <b>'+estQ(o.v,it.u)+'</b>').join(' · ')}</span>`:''}</div>`).join('');
  const bt=trocas.length&&!semTroca?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${trocas.map(t=>`<button class="btn btn-ghost" style="font-size:12.5px" onclick="estNegTrocar('${esc(t.id)}')">Trocar para ${esc(t.nome)}</button>`).join('')}</div>`:'';
  if(trava)return uxConfirma({aviso:true,soFechar:true,titulo:'Não tem saldo para registrar',texto:`${linhas}<div style="font-size:12.5px;color:var(--muted);margin-top:6px">Corrija a quantidade. Se o saldo do Flow está errado, faça antes um Ajuste ou a contagem.</div>${bt}`,nao:'Voltar e corrigir'});
  uxConfirma({aviso:true,titulo:(tipo==='perda'?'Perda':'Saída')+' deixa o estoque negativo',texto:`${linhas}${bt}`,sim:'Registrar assim mesmo',nao:'Voltar e corrigir'},
    ()=>{if(estMovDraft){estMovDraft.negOk=true;estMovSalvar();}});}
function estNegTrocar(id){const c=document.getElementById('uxConfirm');if(c)c.remove();estMovUsarArm(id);}
function estArmNaObs(obs,arm){if(!obs||!estMultiArm())return null;const t=' '+lmNorm(obs)+' ';const a=arm||EST_ARM_PRINCIPAL;
  return estArmazens().find(x=>x.id!==a&&x.id!==EST_ARM_PRINCIPAL&&lmNorm(x.nome).length>=3&&t.includes(' '+lmNorm(x.nome)+' '))||null;}
/* arm: armazém já escolhido por quem chamou (o kardex filtrado). armOk = o armazém estava à vista quando a aba trocou para o Ajuste */
function estMovModal(tipo,insId,manter,arm){tipo=EST_MOV_TIPOS.some(x=>x[0]===tipo)?tipo:'';const multi=estMultiArm();
  if(manter&&estMovDraft){estMovLer();const d0=estMovDraft,veio=d0.tipo;d0.tipo=tipo;d0.motivo='';
    /* Saída, Perda e Ajuste dividem o armazém; a Entrada tem o padrão próprio. Sem tipo ainda (#132), o armazém não estava à vista: não conta como escolhido */
    const fica=!!d0.arm&&!!estArm(d0.arm)&&(d0.armManual||(tipo!=='entrada'&&(d0.armOk||(veio&&veio!==tipo&&veio!=='entrada'))));
    if(!fica){d0.arm='';d0.armOk=false;}else if(tipo!=='entrada')d0.armOk=true;}
  else{estMovDraft={tipo,data:hojeISO(),arm:'',armManual:false,obs:'',motivo:'',itens:[]};estMovBulkQ='';if(arm&&estArm(arm)&&setorPermitido(arm)){estMovDraft.arm=arm;estMovDraft.armManual=true;}}
  const d=estMovDraft;
  if(insId&&!d.itens.some(x=>x.insumoId===insId)&&DB.insumos[insId]){const it={insumoId:insId,q:'',custo:estCustoAtual(DB.insumos[insId])};const vazio=d.itens.findIndex(x=>!x.insumoId);if(vazio>=0)d.itens[vazio]=it;else d.itens.push(it);}
  if(!d.itens.length)d.itens.push({insumoId:'',q:'',custo:0});
  if(!d.arm)d.arm=estMovArmDef(tipo,DB.insumos[(d.itens.find(x=>x.insumoId)||{}).insumoId]);
  if((d.arm||!estArmEscolher())&&!setorPermitido(d.arm)){const p=armazensPermitidos();if(!p.length)return toast('Você não tem setor vinculado. Peça ao administrador.');d.arm=p.length>1&&tipo==='ajuste'?'':p[0].id;}   // membro de setor: só movimenta o próprio estoque
  const motivos=tipo==='saida'?EST_MOTIVOS_SAIDA:tipo==='perda'?DESP_MOTIVOS:null;
  modal(`<div class="modal-head"><h3>Nova movimentação</h3><button class="x" onclick="estMovDraft=null;closeModal()">${icoX}</button></div>
  <div class="modal-body">
    ${estMovTiposHTML(tipo,multi||estTransfEntreUnidades())}
    ${!tipo?`<div class="em-sem-tipo" id="em_sem_tipo">${EST_MOV_SEM_TIPO}</div>`:`
    ${tipo==='entrada'?`<div style="font-size:11.5px;color:var(--soft);margin:-4px 0 10px">Entrada é só de produtos primários (compra). Preparados e subprodutos entram pela <b>Produção</b>.</div>`:''}
    <div class="grid-2">
      <div class="field"><label>Data</label><input type="date" class="input" id="em_data" value="${d.data}" onchange="estMovDraft.data=this.value"></div>
      ${multi?`<div class="field"><label>Armazém${tipo==='ajuste'?' <span class="hint">o novo saldo vale para este armazém</span>':''}</label>${estArmSelect('em_arm',d.arm,`onchange="estMovDraft.arm=this.value;estMovDraft.armManual=true;this.style.borderColor='';estMovLer();estMovLinhas();estMovBulkLista()"`)}</div>`
        :motivos?`<div class="field"><label>Motivo</label><select class="input" id="em_motivo" onchange="estMovDraft.motivo=this.value">${motivos.map(m=>`<option ${m===d.motivo?'selected':''}>${esc(m)}</option>`).join('')}</select></div>`:'<div></div>'}
    </div>
    ${multi&&motivos?`<div class="field"><label>Motivo</label><select class="input" id="em_motivo" onchange="estMovDraft.motivo=this.value">${motivos.map(m=>`<option ${m===d.motivo?'selected':''}>${esc(m)}</option>`).join('')}</select></div>`:''}
    ${tipo==='perda'?`<div style="font-size:11.5px;color:var(--soft);margin:-4px 0 10px">Perda registrada aqui não aparece no módulo Desperdícios. Para relatório de perdas, prefira lançar lá.</div>`:''}
    ${tipo==='ajuste'?`<div style="font-size:12px;color:var(--muted);margin-bottom:10px">Ajuste acerta o saldo para o valor informado e registra a diferença. Para conferir o estoque inteiro, use a <b>Contagem física</b>.</div>`:''}
    <div id="em_head" style="font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;display:grid;grid-template-columns:${estMovCols(tipo)};gap:6px;padding:0 0 4px"><span>Produto</span><span style="text-align:right">${tipo==='ajuste'?'Novo saldo':'Qtd'}</span>${tipo==='entrada'&&podeVerValores()?'<span style="text-align:right">Custo un.</span>':''}<span></span></div>
    <div id="em_linhas"></div>
    <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:4px"><a class="gp-link" style="font-size:12.5px" onclick="estMovLer();estMovDraft.itens.push({insumoId:'',q:'',custo:0});estMovLinhas(true)">+ outro produto</a><a class="gp-link" style="font-size:12.5px" onclick="estMovBulkToggle()">☰ Adicionar vários de uma vez</a></div>
    <div id="em_bulk" style="display:none;margin-top:10px;border:1px solid var(--line);border-radius:12px;padding:10px"></div>
    <div class="field" style="margin-top:12px"><label>Observação <span class="hint">opcional</span></label><input class="input" id="em_obs" value="${esc(d.obs||'')}" placeholder="Ex.: uso no evento de sábado" oninput="estMovDraft.obs=this.value"></div>`}
  </div><div class="modal-foot"><span id="em_resumo" style="font-size:12.5px;color:var(--muted);margin-right:auto"></span><button class="btn btn-ghost" onclick="estMovDraft=null;closeModal()">Cancelar</button><button class="btn btn-primary" onclick="estMovSalvar()">Registrar</button></div>`,true);
  if(!d.motivo&&motivos)d.motivo=motivos[0];
  estMovLinhas(!insId);
  if(insId&&$('#em_linhas')){const qs=$('#em_linhas').querySelectorAll('.em-q');const i=d.itens.findIndex(x=>x.insumoId===insId);if(qs[i]&&!ehMobile())qs[i].focus();}}
function estMovCols(tipo){const m=ehMobile();return tipo==='entrada'&&podeVerValores()?(m?'minmax(0,1fr) 62px 78px 26px':'minmax(0,1fr) 92px 104px 30px'):(m?'minmax(0,1fr) 78px 26px':'minmax(0,1fr) 96px 30px');}
function estMovLer(){const d=estMovDraft;if(!d)return;const box=$('#em_linhas');
  if(box)d.itens=[...box.querySelectorAll('.em-row')].map(r=>{const c=r.querySelector('.em-c');return {insumoId:r.dataset.id||'',nome:r.querySelector('.em-n').value,q:r.querySelector('.em-q').value,custo:c?parseNumBR(c.value):(+r.dataset.custo||0)};});
  const dt=$('#em_data');if(dt)d.data=dt.value||hojeISO();const ob=$('#em_obs');if(ob)d.obs=ob.value;const mo=$('#em_motivo');if(mo)d.motivo=mo.value;const ar=$('#em_arm');if(ar)d.arm=ar.value;}
function estMovPesoQTxt(ins,q,tipo){const t=ins&&q!==''&&q!=null?prepUnPesoTxt(ins,parseFloat(q)||0):'';return t?(tipo==='ajuste'?' · novo saldo':' · qtd')+t:'';}
function estMovPesoQ(i){const x=estMovDraft&&estMovDraft.itens[i];const el=document.getElementById('em_pq_'+i);if(x&&el)el.innerHTML=estMovPesoQTxt(DB.insumos[x.insumoId],x.q,estMovDraft.tipo);}
function estMovLinhas(foco){const box=$('#em_linhas');if(!box)return;const d=estMovDraft;const ent=d.tipo==='entrada';
  box.innerHTML=d.itens.map((x,i)=>{const ins=DB.insumos[x.insumoId];const u=ins?uSym(ins.uni):'';const sem=estMovSemArm(d);const s=ins?(estMultiArm()&&!sem?estSaldoArm(ins,d.arm):(+ins.estoqueAtual||0)):null;
    return `<div class="em-row" data-id="${x.insumoId||''}" data-custo="${+x.custo||0}" style="display:grid;grid-template-columns:${estMovCols(d.tipo)};gap:6px;align-items:center;margin-bottom:6px">
      <div style="min-width:0"><input class="input em-n" autocomplete="off" value="${ins?esc(ins.nome):esc(x.nome||'')}" placeholder="Produto…" style="padding:7px 10px;font-size:13px" oninput="estSugAbrir(this,estMovDraft.tipo==='entrada',id=>estMovProd(${i},'',false,id));estMovProd(${i},this.value)" onclick="estSugAbrir(this,estMovDraft.tipo==='entrada',id=>estMovProd(${i},'',false,id))" onkeydown="estSugTecla(event)" onblur="estSugSaiu(this)" onchange="estMovProd(${i},this.value,true)"></div>
      <input class="input em-q" type="number" step="0.001" min="0" inputmode="decimal" value="${x.q||''}" placeholder="${u||'qtd'}" style="text-align:right;padding:7px 8px;font-size:13px" oninput="estMovDraft.itens[${i}].q=this.value;estMovPesoQ(${i});estMovResumo()" onkeydown="if(event.key==='Enter'){estMovLer();estMovDraft.itens.push({insumoId:'',q:'',custo:0});estMovLinhas(true);}">
      ${ent&&podeVerValores()?`<input class="input em-c" inputmode="decimal" value="${ins?fmtUnitInput(+x.custo||0):''}" placeholder="R$" title="Custo por ${u||'unidade'} (recalcula o custo médio)" style="text-align:right;padding:7px 8px;font-size:13px" oninput="estMovDraft.itens[${i}].custo=parseNumBR(this.value);estMovResumo()">`:''}
      <button class="icon-btn" style="width:28px;height:28px" onclick="estMovLer();estMovDraft.itens.splice(${i},1);if(!estMovDraft.itens.length)estMovDraft.itens.push({insumoId:'',q:'',custo:0});estMovLinhas()">${icoX}</button>${ins?`<div class="em-saldo" style="grid-column:1/-1;margin-top:-3px;font-size:11px;line-height:1.3;color:${s<-0.0005?'var(--red)':'var(--soft)'}">${sem?estMovSaldosTxt(ins):'saldo '+estQ(s,u)+prepUnPesoTxt(ins,s)}${prepUnEqTxt(ins)?' · '+prepUnEqTxt(ins):''}<span id="em_pq_${i}">${estMovPesoQTxt(ins,x.q,d.tipo)}</span>${podeVerValores()?' · custo médio '+fmtBRL(estCustoAtual(ins))+'/'+u:''}</div>${estMovOutrosHTML(ins,d)}`:''}</div>`;}).join('');
  estMovResumo();
  if(foco){const els=box.querySelectorAll('.em-n');const el=els[els.length-1];if(el&&!el.value&&!ehMobile())el.focus();}}
function estMovProd(i,v,final,id){if(!estMovDraft)return;estMovLer();const ins=id?DB.insumos[id]:estProdPorNome(v,estMovDraft.tipo==='entrada',final?'final':'digitando');if(id&&ins)v=ins.nome;const it=estMovDraft.itens[i];if(!ins&&final&&it.insumoId)return;if(it.insumoId===(ins?ins.id:'')&&ins&&final)return;it.insumoId=ins?ins.id:'';it.nome=v;
  /* a linha na tela guarda o produto (estMovLer lê de lá): mantém igual ao rascunho */
  const row=($('#em_linhas')||document).querySelectorAll('.em-row')[i];if(row){row.dataset.id=it.insumoId;if(ins)row.dataset.custo=estCustoAtual(ins);}
  if(ins){it.custo=estCustoAtual(ins);if(!estMovDraft.armManual&&i===0&&estMovDraft.tipo==='entrada'){estMovDraft.arm=estMovArmDef('entrada',ins);const a=$('#em_arm');if(a)a.value=estMovDraft.arm;}
    if(final)return setTimeout(()=>{const box=$('#em_linhas'),f=estFocoGuardar(box);estMovLer();estMovLinhas();estFocoVoltar(box,f);},0);
    estMovLinhas();const q=$('#em_linhas').querySelectorAll('.em-q')[i];if(q)q.focus();}}
function estMovValidos(){return (estMovDraft?estMovDraft.itens:[]).filter(x=>x.insumoId&&DB.insumos[x.insumoId]&&x.q!==''&&(parseFloat(x.q)>0||(estMovDraft.tipo==='ajuste'&&parseFloat(x.q)>=0)));}
function estMovResumo(){const el=$('#em_resumo');if(!el||!estMovDraft)return;const v=estMovValidos();const ent=estMovDraft.tipo==='entrada';
  const tot=ent?v.reduce((s,x)=>s+(parseFloat(x.q)||0)*(+x.custo||0),0):0;
  el.textContent=v.length?v.length+' produto'+(v.length===1?'':'s')+(ent&&tot>0?' · '+fmtBRL(tot):''):'';
  const c=$('#em_bulk_n');if(c)c.textContent=v.length+' produto(s) na movimentação.';}
/* lista com busca e quantidade por linha: digitar a quantidade já coloca o produto na movimentação */
function estMovBulkToggle(){const b=$('#em_bulk');if(!b)return;const aberto=b.style.display!=='none';b.style.display=aberto?'none':'';if(!aberto){estMovLer();estMovBulkRender();const i=$('#em_bulk_busca');if(i&&!ehMobile())i.focus();}}
/* o campo de busca é desenhado uma vez só; cada letra redesenha só a lista. Antes o campo era recriado a cada letra
   e no celular o cursor voltava para o começo: "morango" saía ao contrário. */
function estMovBulkRender(){const b=$('#em_bulk');if(!b)return;
  if(!$('#em_bulk_busca'))b.innerHTML=`<input class="input" id="em_bulk_busca" autocomplete="off" value="${esc(estMovBulkQ)}" placeholder="🔎 Filtrar por produto ou categoria…" style="margin-bottom:8px" oninput="estMovBulkQ=this.value;estMovBulkLista()">
    <div id="em_bulk_lista" style="max-height:260px;overflow:auto"></div>
    <div class="gp-mini" id="em_bulk_n" style="margin-top:6px"></div>`;
  estMovBulkLista();}
function estMovBulkLista(){const box=$('#em_bulk_lista');if(!box)return;const d=estMovDraft,sem=estMovSemArm(d);const q=lmNorm(estMovBulkQ);
  const L=Object.values(DB.insumos).filter(estEstocavel).filter(i=>d.tipo!=='entrada'||i.tipo!=='preparado').filter(i=>!q||lmNorm(i.nome+' '+(i.cat||'')+' '+(i.sub||'')).includes(q)).sort((a,b)=>a.nome.localeCompare(b.nome,'pt',{sensitivity:'base'})).slice(0,300);
  const qDe=id=>{const it=d.itens.find(x=>x.insumoId===id);return it?it.q:'';};
  box.innerHTML=`${L.map(i=>{const u=uSym(i.uni);const s=estMultiArm()&&!sem?estSaldoArm(i,d.arm):(+i.estoqueAtual||0);const v=qDe(i.id);return `<div style="display:grid;grid-template-columns:minmax(0,1fr) 96px;gap:8px;align-items:center;padding:5px 0;border-top:1px solid var(--line)"><div style="min-width:0"><div style="font-size:13px;font-weight:${v?700:500};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.nome)}</div><div style="font-size:11px;color:${s<-0.0005?'var(--red)':'var(--soft)'}">${sem?'total':'saldo'} ${estQ(s,u)}${i.sub||i.cat?' · '+esc(i.sub||i.cat):''}</div></div><input class="input" type="number" step="0.001" min="0" inputmode="decimal" value="${v||''}" placeholder="${d.tipo==='ajuste'?'saldo':u||'qtd'}" style="text-align:right;padding:6px 8px" oninput="estMovBulkSet('${i.id}',this.value)"></div>`;}).join('')||'<div class="gp-mini">Nenhum produto com esse filtro.</div>'}`;box.scrollTop=0;estMovResumo();}
function estMovBulkSet(id,v){estMovLer();const d=estMovDraft;const i=d.itens.findIndex(x=>x.insumoId===id);const vazio=v===''||v==null;
  if(!vazio){if(i>=0)d.itens[i].q=v;else{const it={insumoId:id,q:v,custo:estCustoAtual(DB.insumos[id])};const k=d.itens.findIndex(x=>!x.insumoId);if(k>=0)d.itens[k]=it;else d.itens.push(it);}}
  else if(i>=0){d.itens.splice(i,1);if(!d.itens.length)d.itens.push({insumoId:'',q:'',custo:0});}
  estMovLinhas();}
/* #352: ajuste e transferência lançados à mão avisam o administrador (a transferência da requisição e do retorno já tem o aviso dela) */
function estAvisaAdmin(titulo,linhas){notificar({admin:true},titulo,linhas.slice(0,3).join(' · ')+(linhas.length>3?' · mais '+(linhas.length-3)+(linhas.length===4?' produto':' produtos'):'')+' · por '+(quemSou()||'sem nome'),{rota:'estoque',tab:'mov'});}
function estMovSalvar(){estMovLer();const d=estMovDraft;if(!d)return closeModal();const tipo=d.tipo;
  if(!EST_MOV_TIPOS.some(x=>x[0]===tipo)){const e=$('#em_sem_tipo');if(e){e.classList.remove('em-pisca');void e.offsetWidth;e.classList.add('em-pisca');}return toast(EST_MOV_SEM_TIPO);}
  const itens=estMovValidos();if(!itens.length)return toast('Escolha ao menos um produto da lista e informe a quantidade');
  const semProd=d.itens.filter(x=>!x.insumoId&&(x.nome||'').trim()).length;if(semProd&&!confirm(semProd+' linha(s) com produto que não está na lista serão ignoradas. Continuar?'))return;
  if(estMovSemArm(d))return estArmPede('#em_arm');
  const arm=d.arm||'';let n=0,igual=0;const mudou=[];
  if(!setorPermitido(arm||EST_ARM_PRINCIPAL))return toast('Você só pode movimentar '+armazensPermitidos().map(a=>a.nome).join(', '));
  if(tipo!=='entrada'){const aObs=estArmNaObs(d.obs,arm);
    if(aObs&&!d.obsArmOk){const onde=esc(estArmNome(arm||EST_ARM_PRINCIPAL)),qual=esc(aObs.nome);
      return uxConfirma({aviso:true,titulo:'Armazém diferente da observação',texto:`A observação fala em <b>${qual}</b>, mas ${tipo==='ajuste'?'o ajuste vai para':(tipo==='perda'?'a perda sai de':'a saída sai de')} <b>${onde}</b>. O saldo de ${qual} não muda.`,sim:'Registrar assim mesmo',nao:'Voltar e trocar'},
        ()=>{if(estMovDraft){estMovDraft.obsArmOk=true;estMovSalvar();}});}}
  if(estCfg().semNegativo)d.negOk=false;
  const neg=d.negOk?[]:estSaidaNegativa(tipo,arm,itens);
  if(neg.length)return estNegConfirma(neg,tipo,arm);
  const negIds=d.negOk?estSaidaNegativa(tipo,arm,itens).map(x=>x.insumoId):[];
  itens.forEach(x=>{const ins=DB.insumos[x.insumoId];const q=parseFloat(x.q);let m=null;
    if(tipo==='ajuste'){const atual=estMultiArm()?estSaldoArm(ins,arm||EST_ARM_PRINCIPAL):(+ins.estoqueAtual||0);const delta=estR(q-atual,3);if(!delta){igual++;return;}mudou.push(ins.nome+': '+estQ(atual,uSym(ins.uni))+' → '+estQ(q,uSym(ins.uni)));m=estMov('ajuste',ins.id,0,{delta,arm,origem:'manual',data:d.data,motivo:'Ajuste manual',obs:d.obs});}
    else m=estMov(tipo,ins.id,q,{custo:tipo==='entrada'?(+x.custo||0):0,arm,origem:'manual',data:d.data,motivo:d.motivo||'',obs:d.obs,negConf:negIds.includes(ins.id)});
    if(m){n++;if(tipo==='entrada'){estCompraChegou(ins);lcChegou(ins);}}});
  if(!n)return toast(igual?'Os saldos já são esses':'Não foi possível registrar');
  if(mudou.length)estAvisaAdmin('Ajuste de estoque'+(estMultiArm()?': '+estArmNome(arm||EST_ARM_PRINCIPAL):''),mudou);
  estMovDraft=null;rascLimpar('mov');save();closeModal();viewEstoque();toast(EST_TIPOS[tipo][0]+' registrada em '+n+' produto'+(n===1?'':'s')+(igual?' · '+igual+' já estava(m) com esse saldo':''));}

/* ----- Transferência entre armazéns (vários itens de uma vez) ----- */
let estTransfDraft=null;
function estTransfModal(insId,preset){const cfg=estCfg();const arms=estArmazens();if(arms.length<2&&!estTransfEntreUnidades())return toast('Crie um segundo armazém em "configurar" para transferir');
  if(!estTransfDraft||preset){const u0=estTransfEntreUnidades()?estUnidadesDestino()[0]:null;estTransfDraft=Object.assign({data:hojeISO(),de:EST_ARM_PRINCIPAL,para:arms.length>1?(cfg.armVendas!==EST_ARM_PRINCIPAL?cfg.armVendas:(arms.find(a=>a.id!==EST_ARM_PRINCIPAL)||{}).id):(u0?'org:'+u0.id:EST_ARM_PRINCIPAL),itens:[],obs:'',fin:true},preset||{});}
  if(insId&&!estTransfDraft.itens.some(x=>x.insumoId===insId))estTransfDraft.itens.push({insumoId:insId,q:''});
  if(!estTransfDraft.itens.length)estTransfDraft.itens.push({insumoId:'',q:''});
  if(!setorPermitido(estTransfDraft.de)){const p=armazensPermitidos();if(!p.length)return toast('Você não tem setor vinculado. Peça ao administrador.');estTransfDraft.de=p[0].id;if(estTransfDraft.para===estTransfDraft.de)estTransfDraft.para=(estArmazens().find(a=>a.id!==estTransfDraft.de)||{}).id||estTransfDraft.para;}
  modal(`<div class="modal-head"><h3>${estTransfEntreUnidades()?'Transferir estoque':'Transferir entre armazéns'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="grid-2"><div class="field"><label>De</label>${estArmSelect('tr_de',estTransfDraft.de,`onchange="estTransfDraft.de=this.value;estTransfLinhas()"`)}</div><div class="field"><label>Para</label>${estTransfParaSelect(estTransfDraft.para)}</div></div>
    <div id="tr_unid_box"></div>
    <div class="grid-2"><div class="field"><label>Data</label><input type="date" class="input" id="tr_data" value="${estTransfDraft.data}" onchange="estTransfDraft.data=this.value"></div><div class="field"><label>Observação <span class="hint">opcional</span></label><input class="input" id="tr_obs" value="${esc(estTransfDraft.obs)}" placeholder="Ex.: reposição da tarde" oninput="estTransfDraft.obs=this.value"></div></div>
    <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;display:grid;grid-template-columns:minmax(0,1fr) 96px 30px;gap:6px;padding:0 0 4px"><span>Produto</span><span style="text-align:right">Qtd</span><span></span></div>
    <div id="tr_linhas"></div>
    <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:4px"><a class="gp-link" style="font-size:12.5px" onclick="estTransfDraft.itens.push({insumoId:'',q:''});estTransfLinhas(true)">+ outro produto</a><a class="gp-link" style="font-size:12.5px" onclick="estTransfBulkToggle()">☰ Adicionar vários de uma vez</a><a class="gp-link" style="font-size:12.5px" title="Traz os produtos que entraram no estoque nos últimos 7 dias, com a quantidade recebida, para você distribuir" onclick="estTransfAddRecebidos(7)">⇣ Itens recebidos nos últimos 7 dias</a></div>
    <div id="tr_bulk" style="display:none;margin-top:10px;border:1px solid var(--line);border-radius:12px;padding:10px"></div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="estTransfDraft=null;closeModal()">Cancelar</button><button class="btn btn-primary" onclick="estTransfSalvar()">Transferir</button></div>`,true);
  estTransfLinhas();}
function estTransfLer(){const box=$('#tr_linhas');if(!box)return;estTransfDraft.itens=[...box.querySelectorAll('.tr-row')].map(r=>({insumoId:r.dataset.id||'',nome:r.querySelector('.tr-n').value,q:r.querySelector('.tr-q').value}));}
function estTransfLinhas(foco){const box=$('#tr_linhas');if(!box)return;const d=estTransfDraft;const outra=/^org:/.test(d.para||'');
  const ub=$('#tr_unid_box');if(ub)ub.innerHTML=outra?`<div style="background:var(--bg);border-radius:10px;padding:9px 12px;margin-bottom:10px;font-size:12.5px;color:var(--muted);line-height:1.45">Os produtos saem de <b>${esc(estArmNome(d.de))}</b> e entram no estoque de entrada de <b>${esc(estArmNome(d.para))}</b>, com o custo médio desta unidade. Produto que não existir lá é criado com o mesmo cadastro.<label style="display:flex;gap:8px;align-items:center;margin-top:8px;cursor:pointer"><input type="checkbox" ${d.fin!==false?'checked':''} onchange="estTransfDraft.fin=this.checked" style="width:16px;height:16px">Lançar o custo no financeiro: sai do CMV desta unidade e entra no CMV da outra</label></div>`:'';
  box.innerHTML=d.itens.map((x,i)=>{const ins=DB.insumos[x.insumoId];const u=ins?uSym(ins.uni):'';const sDe=ins?estSaldoArm(ins,d.de):null,sPara=(ins&&!outra)?estSaldoArm(ins,d.para):null;
    return `<div class="tr-row" data-id="${x.insumoId||''}" style="display:grid;grid-template-columns:minmax(0,1fr) 96px 30px;gap:6px;align-items:center;margin-bottom:6px">
      <div style="min-width:0"><input class="input tr-n" autocomplete="off" value="${ins?esc(ins.nome):esc(x.nome||'')}" placeholder="Produto…" style="padding:7px 10px;font-size:13px" oninput="estSugAbrir(this,false,id=>estTransfProd(${i},'',false,id));estTransfProd(${i},this.value)" onclick="estSugAbrir(this,false,id=>estTransfProd(${i},'',false,id))" onkeydown="estSugTecla(event)" onblur="estSugSaiu(this)" onchange="estTransfProd(${i},this.value,true)"></div>
      <input class="input tr-q" type="number" step="0.001" min="0" inputmode="decimal" value="${x.q||''}" placeholder="${u||'qtd'}" style="text-align:right;padding:7px 8px;font-size:13px" onkeydown="if(event.key==='Enter'){estTransfLer();estTransfDraft.itens.push({insumoId:'',q:''});estTransfLinhas(true);}" oninput="estTransfDraft.itens[${i}].q=this.value">
      <button class="icon-btn" style="width:28px;height:28px" onclick="estTransfLer();estTransfDraft.itens.splice(${i},1);if(!estTransfDraft.itens.length)estTransfDraft.itens.push({insumoId:'',q:''});estTransfLinhas()">${icoX}</button>${ins?`<div class="tr-saldo" style="grid-column:1/-1;margin-top:-3px;font-size:11px;line-height:1.3;color:${sDe<-0.0005?'var(--red)':'var(--soft)'}">em ${esc(estArmNome(d.de))}: ${estQ(sDe,u)}${outra?'':' · em '+esc(estArmNome(d.para))+': '+estQ(sPara,u)}</div>`:''}</div>`;}).join('');
  if(foco){const els=box.querySelectorAll('.tr-n');const el=els[els.length-1];if(el&&!ehMobile())el.focus();}}
/* lista com busca e quantidade por linha: digitar a quantidade já coloca o produto na transferência */
let estTransfBulkQ='';
function estTransfBulkToggle(){const b=$('#tr_bulk');if(!b)return;const aberto=b.style.display!=='none';b.style.display=aberto?'none':'';if(!aberto){estTransfBulkRender();const i=$('#tr_bulk_busca');if(i&&!ehMobile())i.focus();}}
function estTransfBulkRender(){const b=$('#tr_bulk');if(!b)return;
  if(!$('#tr_bulk_busca'))b.innerHTML=`<input class="input" id="tr_bulk_busca" autocomplete="off" value="${esc(estTransfBulkQ)}" placeholder="🔎 Filtrar por produto ou categoria…" style="margin-bottom:8px" oninput="estTransfBulkQ=this.value;estTransfBulkLista()">
    <div id="tr_bulk_lista" style="max-height:260px;overflow:auto"></div>
    <div class="gp-mini" id="tr_bulk_n" style="margin-top:6px"></div>`;
  estTransfBulkLista();}
function estTransfBulkLista(){const box=$('#tr_bulk_lista');if(!box)return;const d=estTransfDraft;const q=lmNorm(estTransfBulkQ);
  const L=Object.values(DB.insumos).filter(estEstocavel).filter(i=>!q||lmNorm(i.nome+' '+(i.cat||'')+' '+(i.sub||'')).includes(q)).sort((a,b)=>a.nome.localeCompare(b.nome,'pt',{sensitivity:'base'})).slice(0,300);
  const qDe=id=>{const it=d.itens.find(x=>x.insumoId===id);return it?it.q:'';};
  box.innerHTML=`${L.map(i=>{const u=uSym(i.uni);const s=estSaldoArm(i,d.de);const v=qDe(i.id);return `<div style="display:grid;grid-template-columns:minmax(0,1fr) 96px;gap:8px;align-items:center;padding:5px 0;border-top:1px solid var(--line)"><div style="min-width:0"><div style="font-size:13px;font-weight:${v?700:500};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.nome)}</div><div style="font-size:11px;color:${s<-0.0005?'var(--red)':'var(--soft)'}">em ${esc(estArmNome(d.de))}: ${estQ(s,u)}${i.sub||i.cat?' · '+esc(i.sub||i.cat):''}</div></div><input class="input" type="number" step="0.001" min="0" inputmode="decimal" value="${v||''}" placeholder="${u||'qtd'}" style="text-align:right;padding:6px 8px" oninput="estTransfBulkSet('${i.id}',this.value)"></div>`;}).join('')||'<div class="gp-mini">Nenhum produto com esse filtro.</div>'}`;box.scrollTop=0;
  const c=$('#tr_bulk_n');if(c)c.textContent=d.itens.filter(x=>x.insumoId&&parseFloat(x.q)>0).length+' produto(s) na transferência.';}
function estTransfBulkSet(id,v){estTransfLer();const d=estTransfDraft;const n=parseFloat(v)||0;const i=d.itens.findIndex(x=>x.insumoId===id);
  if(n>0){if(i>=0)d.itens[i].q=v;else{const vazio=d.itens.findIndex(x=>!x.insumoId);const it={insumoId:id,q:v};if(vazio>=0)d.itens[vazio]=it;else d.itens.push(it);}}
  else if(i>=0){d.itens.splice(i,1);if(!d.itens.length)d.itens.push({insumoId:'',q:''});}
  estTransfLinhas();const c=$('#tr_bulk_n');if(c)c.textContent=d.itens.filter(x=>x.insumoId&&parseFloat(x.q)>0).length+' produto(s) na transferência.';}
function estTransfAddRecebidos(dias){estTransfLer();const d=estTransfDraft;const desde=diasSoma(hojeISO(),-(dias||7));const acc={};
  estMovs().forEach(m=>{if(m.tipo==='entrada'&&m.data>=desde&&m.q>0&&DB.insumos[m.insumoId])acc[m.insumoId]=(acc[m.insumoId]||0)+m.q;});
  const ids=Object.keys(acc);if(!ids.length)return toast('Nenhuma entrada de estoque nos últimos '+dias+' dias');
  ids.forEach(id=>{if(!d.itens.some(x=>x.insumoId===id)){const vazio=d.itens.findIndex(x=>!x.insumoId);const it={insumoId:id,q:String(estR(acc[id],3))};if(vazio>=0)d.itens[vazio]=it;else d.itens.push(it);}});
  estTransfLinhas();toast(ids.length+' produto(s) recebido(s) adicionados: ajuste a quantidade que vai para cada unidade');}
function estTransfProd(i,v,final,id){if(!estTransfDraft)return;estTransfLer();const ins=id?DB.insumos[id]:estProdPorNome(v,false,final?'final':'digitando');if(id&&ins)v=ins.nome;const it=estTransfDraft.itens[i];if(!ins&&final&&it.insumoId)return;if(it.insumoId===(ins?ins.id:'')&&ins&&final)return;it.insumoId=ins?ins.id:'';it.nome=v;
  const row=($('#tr_linhas')||document).querySelectorAll('.tr-row')[i];if(row)row.dataset.id=it.insumoId;
  if(!ins)return;if(final)return setTimeout(()=>{const box=$('#tr_linhas'),f=estFocoGuardar(box);estTransfLer();estTransfLinhas();estFocoVoltar(box,f);},0);
  estTransfLinhas();const q=$('#tr_linhas').querySelectorAll('.tr-q')[i];if(q)q.focus();}
function estTransfSalvar(){estTransfLer();const d=estTransfDraft;if(MEMBRO_PERMS&&d.para===EST_ARM_PRINCIPAL&&!/^org:/.test(d.de)){closeModal();estRetDraft={de:d.de,data:d.data||hojeISO(),q:Object.fromEntries((d.itens||[]).filter(x=>x.insumoId&&+x.q>0).map(x=>[x.insumoId,x.q])),obs:d.obs||''};if(!podeDevolverDe().some(a=>a.id===d.de))return toast('Devolver ao principal só pelo setor de produção; para outros setores, peça ao administrador');return estRetornoModal();}
  if(d.de===d.para)return toast('Origem e destino são o mesmo armazém');
  if(!setorPermitido(d.de))return toast('Você só pode transferir a partir de '+armazensPermitidos().map(a=>a.nome).join(', '));
  const itens=d.itens.map(x=>({insumoId:x.insumoId,q:parseFloat(x.q)||0})).filter(x=>x.insumoId&&x.q>0);if(!itens.length)return toast('Informe ao menos um produto com quantidade');
  if(estNegBarra(d.de,itens))return;
  if(/^org:/.test(d.para||''))return estTransfUnidade(d,itens);
  const t=estTransferir(d.data,d.de,d.para,itens,(d.obs||'').trim());if(!t)return toast('Não foi possível transferir');
  estAvisaAdmin('Transferência: '+estArmNome(t.de)+' → '+estArmNome(t.para),t.itens.map(x=>{const i=DB.insumos[x.insumoId]||{};return (i.nome||'')+' '+estQ(x.q,uSym(i.uni));}));estTransfDraft=null;rascLimpar('transf');save();closeModal();viewEstoque();toast(t.itens.length+' item(ns) transferido(s) para '+estArmNome(t.para));}

/* ----- transferência para OUTRA UNIDADE do grupo (dono com várias unidades) -----
   1) grava a entrada na unidade de destino (lê, aplica, regrava com trava otimista); 2) só então dá a saída aqui e salva.
   Produto é casado pelo nome; se não existir lá, o cadastro é copiado. Com "fin", lança o custo no CMV das duas unidades
   (negativo aqui, positivo lá), para o DRE e o CMV por contagem de cada uma ficarem certos. */
async function estTransfUnidade(d,itens){const destId=(d.para||'').slice(4);const u=estUnidadesDestino().find(x=>x.id===destId);if(!u||!sb)return toast('Unidade de destino não encontrada');
  const btn=document.querySelector('.modal-foot .btn-primary');const solta=()=>{if(btn){btn.disabled=false;btn.textContent='Transferir';}};if(btn){btn.disabled=true;btn.textContent='Transferindo…';}
  const deNome=(DB.conta&&DB.conta.restaurante)||(ORG&&ORG.nome)||'esta unidade';const paraNome=orgNomeExib(u);
  const t={id:uid(),data:d.data||hojeISO(),de:estArmValido(d.de),para:'org:'+destId,paraOrg:destId,paraNome,itens:[],obs:(d.obs||'').trim(),origem:'manual',fin:d.fin!==false};
  const lin=[];itens.forEach(({insumoId,q})=>{const ins=DB.insumos[insumoId];if(!ins||!(q>0)||!estEstocavel(ins))return;lin.push({ins,q:estR(q,3),custo:estR(estCustoAtual(ins),4)});});
  if(!lin.length){solta();return toast('Informe ao menos um produto com quantidade');}
  const total=estR(lin.reduce((s,x)=>s+x.q*x.custo,0),2);const SUB='Transferência entre unidades';
  let dados;
  try{dados=await orgDadosAplicar(destId,d=>{
    // unidade sem o DB completo: completa sem perder chave (dbDaOrg), nunca troca por emptyDB()
    if(!d.insumos){const e=dbDaOrg({dados:d});Object.keys(d).forEach(k=>{delete d[k];});Object.assign(d,e);}
    withDB(d,()=>{normData();const arm=estCfg().armEntrada;const its=[];
      lin.forEach(x=>{let dest=Object.values(DB.insumos).find(i=>estEstocavel(i)&&lmNorm(i.nome)===lmNorm(x.ins.nome));
        if(!dest){dest=JSON.parse(JSON.stringify(x.ins));if(DB.insumos[dest.id])dest.id=uid();dest.estoqueAtual=0;dest.estoquePor={};dest.cmp=x.custo;DB.insumos[dest.id]=dest;}
        const m=estMov('transf',dest.id,0,{delta:+x.q,arm,armDe:'org:'+ORG.id,custo:x.custo,cmpEntrada:true,origem:'transf',refId:t.id,data:t.data,obs:'de '+deNome+(t.obs?' · '+t.obs:'')});
        if(m)its.push({insumoId:dest.id,q:x.q,custo:x.custo});});
      estTransfs().push({id:t.id,data:t.data,de:'org:'+ORG.id,deOrg:ORG.id,deNome,para:arm,itens:its,obs:t.obs,origem:'manual',fin:t.fin});
      if(t.fin&&total>0){estEnsureSubTransf();DB.lancamentos=DB.lancamentos||[];DB.lancamentos.push({id:uid(),data:t.data,grupo:'CMV',sub:SUB,descricao:'Transferência de '+deNome+' · '+lin.length+' item(ns)',valor:total,forma:'',transfId:t.id});}});});}
  catch(e){solta();return toast('Transferência NÃO gravada em '+paraNome+': '+((e&&e.message)||'tente de novo'));}
  u.dados=dados;
  lin.forEach(x=>{estMov('transf',x.ins.id,0,{delta:-x.q,arm:t.de,armPara:'org:'+destId,custo:x.custo,origem:'transf',refId:t.id,data:t.data,obs:'para '+paraNome+(t.obs?' · '+t.obs:'')});});
  t.itens=lin.map(x=>({insumoId:x.ins.id,q:x.q,custo:x.custo}));estTransfs().push(t);
  if(t.fin&&total>0){estEnsureSubTransf();DB.lancamentos=DB.lancamentos||[];DB.lancamentos.push({id:uid(),data:t.data,grupo:'CMV',sub:SUB,descricao:'Transferência para '+paraNome+' · '+lin.length+' item(ns)',valor:-total,forma:'',transfId:t.id});}
  const outras=estUnidadesDestino().filter(x=>x.id!==destId);estTransfUltima={de:t.de,itens:lin.map(x=>({insumoId:x.ins.id,q:x.q})),fin:t.fin};
  estTransfDraft=null;rascLimpar('transf');save();closeModal();viewEstoque();toastHtml(lin.length+' item(ns) transferido(s) para '+esc(paraNome)+(t.fin?' · custo lançado nas duas unidades':'')+(outras.length?` <a onclick="estTransfRepetir()" style="color:var(--gold-soft);font-weight:700;margin-left:8px;cursor:pointer">Repetir para outra unidade</a>`:''),outras.length?9000:4000);}
let estTransfUltima=null;
function estTransfRepetir(){if(!estTransfUltima)return;const outras=estUnidadesDestino();estTransfModal('',{de:estTransfUltima.de,para:outras.length?'org:'+outras[0].id:EST_ARM_PRINCIPAL,itens:estTransfUltima.itens.map(x=>({insumoId:x.insumoId,q:x.q})),obs:'',fin:estTransfUltima.fin!==false});}

/* ----- aba Movimentações ----- */
let estMovF={tipo:'',q:'',ym:'',arm:'',por:''};
/* #187: autor do movimento. Sem autor (movimento antigo) = '—'; o filtro usa a chave '-' para esses */
function estPorTxt(m){return String((m&&m.por)||'').trim();}
function estPorOk(m){const f=estMovF.por;if(!f)return true;const p=estPorTxt(m);return f==='-'?!p:lmNorm(p)===lmNorm(f);}
function estPorFiltroHTML(base){const nomes=[...new Map(base.map(estPorTxt).filter(Boolean).map(p=>[lmNorm(p),p])).values()].sort((a,b)=>a.localeCompare(b,'pt-BR'));const semAutor=base.some(m=>!estPorTxt(m));
  if(estMovF.por&&estMovF.por!=='-'&&!nomes.some(p=>lmNorm(p)===lmNorm(estMovF.por)))nomes.push(estMovF.por);
  return `<select class="input" data-mov-por style="max-width:170px" aria-label="Quem lançou" onchange="estMovF.por=this.value;viewEstoque()"><option value="">Todas as pessoas</option>${nomes.map(p=>`<option value="${esc(p)}" ${estMovF.por!=='-'&&lmNorm(estMovF.por)===lmNorm(p)?'selected':''}>${esc(p)}</option>`).join('')}${(semAutor||estMovF.por==='-')?`<option value="-" ${estMovF.por==='-'?'selected':''}>— (sem autor)</option>`:''}</select>`;}
function estDesfeitosHTML(ym,multi){const L=estMovsDesfeitos().filter(m=>setorPermitido(m.arm||EST_ARM_PRINCIPAL)&&ymOf(String(m.desfeitoEm||'').slice(0,10))===ym).slice().sort((a,b)=>String(b.desfeitoEm||'').localeCompare(String(a.desfeitoEm||'')));
  if(!L.length)return '';const hhmm=iso=>{try{return new Date(iso).toTimeString().slice(0,5);}catch(e){return '';}};
  return `<div class="card card-pad" data-mov-desfeitos style="margin-top:16px"><div class="section-head"><div><div class="ttl">Desfeitas no mês</div><div class="desc">Movimentações que alguém desfez ou excluiu: quem lançou, quem desfez e quando</div></div></div>
    <div class="scroll-x"><table><thead><tr><th>Desfeita em</th><th>Desfeita por</th><th>Tipo</th><th>Produto</th>${multi?'<th>Armazém</th>':''}<th class="num">Qtd</th><th>Lançada em</th><th>Lançada por</th><th>Origem</th></tr></thead><tbody>
    ${L.slice(0,200).map(m=>{const ins=DB.insumos[m.insumoId]||{nome:'(produto removido)',uni:''};const u=uSym(ins.uni);const em=String(m.desfeitoEm||'');return `<tr><td style="white-space:nowrap">${em?fmtDataBR(em.slice(0,10)):'—'} <span style="color:var(--soft);font-size:11px">${esc(em?hhmm(em):'')}</span></td><td style="font-weight:600">${esc(String(m.desfeitoPor||'').trim()||'—')}</td><td>${estTipoTag(m.tipo)}</td><td>${esc(ins.nome)}</td>${multi?`<td style="font-size:12px;white-space:nowrap">${esc(estArmNome(m.arm||EST_ARM_PRINCIPAL))}</td>`:''}<td class="num">${m.q>0?'+':''}${estQ(m.q,u)}</td><td style="white-space:nowrap">${fmtDataBR(m.data)} <span style="color:var(--soft);font-size:11px">${esc(m.hora||'')}</span></td><td>${esc(estPorTxt(m)||'—')}</td><td style="font-size:12px;color:var(--muted)">${esc(estOrigemTxt(m))}</td></tr>`;}).join('')}
    </tbody></table></div></div>`;}
function estMovHTML(){const ym=estMovF.ym||ymOf(hojeISO());const q=lmNorm(estMovF.q);const multi=estMultiArm();
  const base=estMovs().filter(m=>setorPermitido(m.arm||EST_ARM_PRINCIPAL)&&ymOf(m.data)===ym&&(!estMovF.tipo||m.tipo===estMovF.tipo)&&(!estMovF.arm||(m.arm||EST_ARM_PRINCIPAL)===estMovF.arm)&&(!q||lmNorm(((DB.insumos[m.insumoId]||{}).nome||'')+' '+estOrigemTxt(m)).includes(q)));
  const movs=estMovRecentes(base.filter(estPorOk));
  const tot={};movs.forEach(m=>{if(m.tipo==='transf')return;tot[m.tipo]=(tot[m.tipo]||0)+m.valor;});
  const resumo=podeVerValores()?Object.keys(EST_TIPOS).filter(t=>tot[t]).map(t=>`<div class="dash-pill"><span>${EST_TIPOS[t][0]}</span><b>${fmtBRL(tot[t])}</b></div>`).join(''):`<div class="dash-pill"><span>Movimentações no mês</span><b>${movs.length}</b></div>`;
  const trs=estTransfs().filter(t=>ymOf(t.data)===ym).sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  return `${estTabsHTML()}<div class="card card-pad">
    <div class="section-head" data-fixa="movimentacoes" data-fixa-n="${(estMovF.tipo?1:0)+(multi&&estMovF.arm?1:0)+(estMovF.por?1:0)}"><div><div class="ttl">Movimentações de estoque</div><div class="desc">Entradas, saídas, perdas, vendas, produções, transferências e ajustes, com o saldo depois de cada uma</div></div>
      <div data-fixa-de style="display:flex;gap:8px;flex-wrap:wrap"><input type="month" class="input" data-fixa-antes aria-label="Mês" style="max-width:160px" value="${ym}" onchange="estMovF.ym=this.value;viewEstoque()"><select class="input" style="max-width:150px" onchange="estMovF.tipo=this.value;viewEstoque()"><option value="">Todos os tipos</option>${Object.entries(EST_TIPOS).map(([k,v])=>`<option value="${k}" ${estMovF.tipo===k?'selected':''}>${v[0]}</option>`).join('')}</select>${multi?`<select class="input" style="max-width:170px" onchange="estMovF.arm=this.value;viewEstoque()"><option value="">${meusSetores()?'Meus setores':'Todos os armazéns'}</option>${armazensPermitidos().map(a=>`<option value="${a.id}" ${estMovF.arm===a.id?'selected':''}>${esc(a.nome)}</option>`).join('')}</select>`:''}<input class="input" data-fixa-busca style="max-width:200px" value="${esc(estMovF.q)}" placeholder="🔎 Produto ou origem" oninput="estMovF.q=this.value;clearTimeout(window._emq);window._emq=setTimeout(viewEstoque,300)">${estPorFiltroHTML(base)}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">${resumo||'<span style="font-size:12.5px;color:var(--soft)">Sem movimentações neste mês.</span>'}</div>
    ${movs.length?`<div class="scroll-x"><table><thead><tr><th>Data</th><th>Tipo</th><th>Produto</th>${multi?'<th>Armazém</th>':''}<th class="num">Qtd</th>${podeVerValores()?'<th class="num">Custo un.</th><th class="num">Valor</th>':''}<th class="num">Saldo</th><th>Por</th><th>Origem</th><th></th></tr></thead><tbody>
      ${movs.slice(0,400).map(m=>{const ins=DB.insumos[m.insumoId]||{nome:'(produto removido)',uni:''};const u=uSym(ins.uni);return `<tr><td style="white-space:nowrap">${fmtDataBR(m.data)} <span style="color:var(--soft);font-size:11px">${esc(m.hora||'')}</span></td><td>${estTipoTag(m.tipo)}</td><td><a onclick="estKardex('${m.insumoId}')" style="font-weight:600;cursor:pointer">${esc(ins.nome)}</a><div class="mob-only" data-mov-por-mob style="font-size:11px;color:var(--soft);margin-top:2px">por ${esc(estPorTxt(m)||'—')}</div></td>${multi?`<td style="font-size:12px;white-space:nowrap">${esc(estArmNome(m.arm||EST_ARM_PRINCIPAL))}</td>`:''}<td class="num" style="font-weight:600;color:${m.q>0?'var(--green)':m.q<0?'var(--red)':'var(--muted)'}">${m.q>0?'+':''}${estQ(m.q,u)}</td>${podeVerValores()?`<td class="num">${fmtBRL(m.custo)}</td><td class="num">${fmtBRL(m.valor)}</td>`:''}<td class="num">${estQ(multi&&m.saldoArm!=null?m.saldoArm:m.saldo)}</td><td data-mov-por-cel style="font-size:12px;white-space:nowrap">${esc(estPorTxt(m)||'—')}</td><td style="font-size:12px;color:var(--muted);max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(estOrigemTxt(m))}">${esc(estOrigemTxt(m))}</td><td>${(m.origem==='manual')?`<button class="icon-btn del" title="Desfazer" onclick="estMovDel('${m.id}');viewEstoque()">${icoX}</button>`:m.origem==='transf'?`<button class="icon-btn del" title="Desfazer a transferência inteira" onclick="estTransfDel('${m.refId}')">${icoX}</button>`:''}</td></tr>`;}).join('')}
    </tbody></table></div>`:''}
  </div>
  ${estDesfeitosHTML(ym,multi)}
  ${(multi||trs.length||estTransfEntreUnidades())?`<div class="card card-pad" style="margin-top:16px"><div class="section-head"><div><div class="ttl">Transferências do mês</div><div class="desc">Entre armazéns${estTransfEntreUnidades()?' e entre as unidades do grupo':''}. Entre armazéns não muda o custo, só o lugar.</div></div><button class="btn btn-primary btn-sm" onclick="estTransfModal('',{})">⇄ Nova transferência</button></div>
    ${trs.length?`<div class="scroll-x"><table><thead><tr><th>Data</th><th>De</th><th>Para</th><th class="num">Itens</th><th>Obs.</th><th></th></tr></thead><tbody>${trs.map(t=>`<tr><td><b>${fmtDataBR(t.data)}</b></td><td>${esc(estArmNome(t.de))}</td><td>${esc(estArmNome(t.para))}</td><td class="num">${t.itens.length}</td><td style="font-size:12px;color:var(--muted)">${esc(t.obs||'')}${t.origem==='requisicao'?' · da requisição':''}</td><td>${(t.paraOrg||t.deOrg)?`<span class="tag tag-navy" title="Entre unidades do grupo">${t.paraOrg?'→ unidade':'← unidade'}</span>`:`<button class="icon-btn del" title="Desfazer" onclick="estTransfDel('${t.id}')">${icoX}</button>`}</td></tr>`).join('')}</tbody></table></div>`:`<div style="font-size:13px;color:var(--soft)">Nenhuma transferência neste mês.</div>`}</div>`:''}`;}

/* ----- aba Contagem física (por armazém quando há mais de um) ----- */
let estContFiltro='cmv', estContDraft=null, estContCat='';
function estContarHTML(){const cs=estContagens().filter(c=>setorPermitido(c.arm||EST_ARM_PRINCIPAL));const gs=estContGrupos(cs);const multi=estMultiArm();
  return `${estTabsHTML()}<div class="card card-pad">
    <div class="section-head"><div><div class="ttl">Contagem física</div><div class="desc">Compare o estoque contado com o livro. A diferença mostra o que sumiu, quebrou ou não foi lançado.${multi?' Com mais de um armazém, cada contagem é de um local.':''}${cs.length>=2&&podeArea('cmv')?` <a data-cont-comparar style="color:var(--navy);font-weight:600;cursor:pointer" onclick="go('cmv');setTimeout(()=>{const el=document.getElementById('cmvCmp');if(el&&el.scrollIntoView)el.scrollIntoView({block:'start'});},80)">Comparar contagem inicial × final</a>`:''}</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><select class="input" id="ec_print_cat" style="max-width:190px" title="Folha de contagem só de uma categoria"><option value="">Todas as categorias</option>${[...new Set(estoqueItens().map(x=>x.cat||'Sem categoria'))].sort((a,b)=>a.localeCompare(b,'pt')).map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select><button class="btn btn-ghost btn-sm no-print" onclick="imprimirContagem(($('#ec_print_cat')||{}).value||'')">🖨️ Folha de contagem</button>${pode('contagem')?`<button class="btn btn-primary btn-sm" onclick="estContagemNova()">${icoPlus} Nova contagem</button>`:''}</div></div>
    ${gs.length?`<div class="scroll-x"><table><thead><tr><th>Data</th>${multi?'<th>Armazém</th>':''}<th>Quem contou</th><th class="num">Itens</th><th class="num">Com diferença</th>${podeVerValores()?'<th class="num">Contado (R$)</th><th class="num">Faltou (R$)</th><th class="num">Sobrou (R$)</th><th class="num">Divergência</th>':''}<th>Obs.</th><th></th></tr></thead><tbody>
      ${gs.map(g=>estContLinhaHTML(g,multi)).join('')}
    </tbody></table></div>`:`<div style="font-size:13px;color:var(--soft);padding:10px 0">Nenhuma contagem registrada. Imprima a folha, conte e lance aqui: o Flow compara com o livro e acerta o saldo.</div>`}
  </div>`;}
/* Contagem física consolidada (#180): parciais do mesmo dia e armazém viram uma linha (mesma regra do CMV real, cmvContMescla) */
function estContGrupos(cs){const por={};
  cs.forEach(c=>{if(!c||!c.data||!Array.isArray(c.itens))return;const k=cmvContChave(c);(por[k]=por[k]||[]).push(c);});
  const gs=Object.keys(por).sort().reverse().map(k=>{const ps=por[k].slice().sort((a,b)=>(a.em||'').localeCompare(b.em||''));
    const {cont,dup}=cmvContMescla(ps);const itens=Object.values(cont);const ncm={};ps.forEach(c=>(c.naoContados||[]).forEach(x=>{ncm[(c.arm||EST_ARM_PRINCIPAL)+'|'+x.insumoId]=x;}));
    const nc=Object.keys(ncm).filter(k=>!cont[k]).map(k=>ncm[k]);
    const total=ps.length===1?ps[0].totalCont:(itens.every(x=>x.valorCont!=null)?estR(itens.reduce((s,x)=>s+(+x.valorCont||0),0),2):null);
    const c={id:ps[0].id,data:ps[0].data,arm:ps[0].arm,itens,naoContados:nc,obs:ps.length===1?ps[0].obs:'',totalDif:ps.length===1?ps[0].totalDif:estR(itens.reduce((s,x)=>s+(+x.valorDif||0),0),2),
      por:ps.length===1?ps[0].por:[...new Set(ps.map(x=>x.por).filter(Boolean))].join(', '),em:ps.length===1?ps[0].em:'',fechaMes:ps.find(x=>x.fechaMes)?ps.find(x=>x.fechaMes).fechaMes:''};
    if(total!=null)c.totalCont=total;
    return {chave:k,c,ps,nDup:Object.keys(dup).length,dupIds:Object.keys(dup).map(x=>{const n=DB.insumos[x.split('|')[1]];return n?n.nome:'(removido)';})};});
  gs.forEach(g=>{if(!g.c.fechaMes){const ir=gs.find(o=>o!==g&&o.c.fechaMes&&o.c.data===g.c.data&&(o.c.arm||EST_ARM_PRINCIPAL)===(g.c.arm||EST_ARM_PRINCIPAL));if(ir)g.irmaFecha=ir.c.fechaMes;}});   // #407: parcial do mesmo dia que já fecha o mês anterior
  return gs.sort((a,b)=>b.c.data.localeCompare(a.c.data)||b.chave.localeCompare(a.chave));}
function estContAcoesHTML(c,ps){const V=ps.length===1;
  return `${+c.data.slice(8,10)<=CMV_FECHA_DIAS&&!c.fechaMes&&pode('cmv')&&pode('contagem')?`<button class="btn btn-ghost btn-sm" data-cont-fecha onclick="cmvFechaMesPerguntar('${c.id}')" title="Usar esta contagem como estoque final do mês anterior no CMV real">Fechar mês anterior</button>`:''}<button class="icon-btn" title="${V?'Ver detalhes':'Ver detalhes da primeira parcial'}" onclick="estContagemVer('${c.id}')">${icoEdit}</button>${V&&pode('contagem')?`<button class="icon-btn" data-cont-del title="Excluir contagem" aria-label="Excluir contagem" onclick="estContagemDel('${c.id}')">${icoTrash}</button>`:''}`;}
function estContCelulas(c,multi,V){return `${multi?`<td>${esc(estArmNome(c.arm||EST_ARM_PRINCIPAL))}</td>`:''}<td style="font-size:12px;color:var(--muted)">${esc(c.por||'—')}${c.em?'<div class="gp-mini">'+c.em.slice(11,16)+'</div>':''}</td><td class="num">${estContItensTxt(c)}</td><td class="num">${c.itens.filter(x=>Math.abs(x.dif)>0.0005).length}</td>${V?`${estContTotalContTd(c)}<td class="num" style="color:var(--red)">${fmtBRL(c.itens.filter(x=>x.valorDif<0).reduce((s,x)=>s+x.valorDif,0))}</td><td class="num" style="color:var(--green)">${fmtBRL(c.itens.filter(x=>x.valorDif>0).reduce((s,x)=>s+x.valorDif,0))}</td><td class="num" style="font-weight:700;color:${Math.abs(c.totalDif)>0.005?'var(--red)':'var(--green)'}">${fmtBRL(c.totalDif)}</td>`:''}`;}
function estContLinhaHTML(g,multi){const c=g.c,ps=g.ps,V=podeVerValores(),n=ps.length,fm=c.fechaMes?`<div class="gp-mini" style="color:var(--navy)">fecha ${esc(MESES_PT[+c.fechaMes.slice(5,7)-1].toLowerCase())}</div>`:(g.irmaFecha?`<div class="gp-mini" data-cont-irma style="color:var(--amber)">vale ${esc(MESES_PT[+c.data.slice(5,7)-1].toLowerCase())}; a outra contagem do dia fecha ${esc(MESES_PT[+g.irmaFecha.slice(5,7)-1].toLowerCase())}</div>`:'');
  const tag=n>1?`<button class="icon-btn" data-cont-abre="${esc(g.chave)}" aria-expanded="false" title="Mostrar as ${n} contagens parciais do dia" onclick="estContAbre(this)">▸</button> `:'';
  let h=`<tr data-cont-grupo="${esc(g.chave)}"><td style="white-space:nowrap">${tag}<b>${fmtDataBR(c.data)}</b>${n>1?`<div class="gp-mini">${n} parciais somadas</div>`:''}</td>${estContCelulas(c,multi,V)}<td style="font-size:12px;color:var(--muted)">${esc(c.obs||'')}${fm}</td><td style="white-space:nowrap">${estContAcoesHTML(c,ps)}</td></tr>`;
  if(n>1){
    h+=ps.map((x,k)=>`<tr data-cont-parcial="${esc(g.chave)}" data-ord-filho hidden style="background:var(--bg-soft,rgba(0,0,0,.03))"><td style="padding-left:28px;font-size:12px;color:var(--muted)">Parcial ${k+1}</td>${estContCelulas(x,multi,V)}<td style="font-size:12px;color:var(--muted)">${esc(x.obs||'')}</td><td style="white-space:nowrap"><button class="icon-btn" title="Ver e editar esta parcial" onclick="estContagemVer('${x.id}')">${icoEdit}</button>${pode('contagem')?`<button class="icon-btn" data-cont-del title="Excluir esta parcial" aria-label="Excluir esta parcial" onclick="estContagemDel('${x.id}')">${icoTrash}</button>`:''}</td></tr>`).join('');
    if(g.nDup)h+=`<tr data-cont-parcial="${esc(g.chave)}" data-cont-dup data-ord-filho hidden><td colspan="20" style="font-size:12px;color:var(--amber)">${g.nDup===1?'1 item foi contado':g.nDup+' itens foram contados'} em mais de uma parcial do dia: vale a última (${esc(g.dupIds.slice(0,4).join(', '))}${g.dupIds.length>4?'…':''}).</td></tr>`;}
  return h;}
function estContAbre(b){const k=b.getAttribute('data-cont-abre'),ab=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',ab?'true':'false');b.textContent=ab?'▾':'▸';
  document.querySelectorAll('[data-cont-parcial]').forEach(r=>{if(r.getAttribute('data-cont-parcial')===k)r.hidden=!ab;});}
/* coluna Itens da lista: com não contados, separa os contados dos zerados/mantidos (zerado não é contado) */
function estContItensTxt(c){const NC=Array.isArray(c.naoContados)?c.naoContados:[];if(!NC.length)return String(c.itens.length);
  const nZ=NC.filter(x=>x.trat==='zerado').length,nM=NC.length-nZ,nC=c.itens.filter(x=>!x.zerado).length;
  return `${nC} contado${nC===1?'':'s'}<div class="gp-mini">${[nZ?nZ+' zerado'+(nZ===1?'':'s'):'',nM?nM+' fora (mantido'+(nM===1?'':'s')+')':''].filter(Boolean).join(' · ')}</div>`;}
function estContArmDef(){return estArmEscolher()?'':armazensPermitidos()[0].id;}
/* #352: a contagem de mais de um armazém começa pela escolha; os produtos só aparecem depois dela */
function estContEscolheArm(lista){modal(`<div class="modal-head"><h3>Contagem física</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body"><div class="field"><label for="ec_arm">Qual armazém você vai contar?</label>
    <select class="input" id="ec_arm" onchange="estContDraft.arm=this.value;estContagemNova()"><option value="" selected disabled>Escolha o armazém</option>${lista.map(a=>`<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('')}</select></div>
    <div style="font-size:12.5px;color:var(--muted)">A contagem acerta só o saldo do armazém escolhido.</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="estArmPede('#ec_arm')">Começar a contar</button></div>`);}
function estContagemNova(){if(!pode('contagem'))return toast('Seu acesso não permite lançar contagem');
  const permitidos=armazensPermitidos();if(!permitidos.length)return toast('Você não tem setor vinculado. Peça ao administrador.');
  if(!estContDraft||estContDraft.filtro!==estContFiltro)estContDraft={filtro:estContFiltro,data:hojeISO(),arm:(estContDraft&&estContDraft.arm)||estContArmDef(),vals:{},obs:'',fora:!!(estContDraft&&estContDraft.fora)};
  if(!permitidos.some(a=>a.id===estContDraft.arm)){estContDraft.arm=estContArmDef();estContDraft.vals={};}
  if(!estContDraft.arm)return estContEscolheArm(permitidos);
  const multi=estMultiArm();const arm=estArmValido(estContDraft.arm);const mob=ehMobile();let lastCat=null,rows='';
  const itemsSetor=estContItensDe(arm);const catsCont=[...new Set(itemsSetor.map(x=>x.cat||'Sem categoria'))].sort((a,b)=>a.localeCompare(b,'pt'));if(estContCat&&!catsCont.includes(estContCat))estContCat='';
  const items=estContOrdena(itemsSetor);/* todas: categoria e busca filtram na tela, sem perder o que já foi digitado */const V=podeVerValores();const contados=Object.values(estContDraft.vals).filter(v=>v!=null&&v!=='').length;
  items.forEach(x=>{const cx=estContCatDe(x);if(cx!==lastCat){lastCat=cx;rows+=`<div data-cab="1" style="font-size:10.5px;text-transform:uppercase;letter-spacing:.5px;color:var(--gold);font-weight:700;padding:10px 0 4px">${esc(cx)}</div>`;}
    const v=estContDraft.vals[x.ins.id];const teo=multi?estSaldoArm(x.ins,arm):(+x.ins.estoqueAtual||0);const u=uSym(x.uni);const P=estEhPorc(x.ins);
    rows+=`<div data-id="${esc(x.ins.id)}" data-n="${esc(x.nome)}" data-c="${esc(x.cat||'Sem categoria')}" style="display:grid;grid-template-columns:${mob?'1fr 82px 96px':(V?'1fr 110px 130px 120px 130px':'1fr 110px 130px 120px')};gap:8px;align-items:center;padding:5px 0;border-top:1px solid var(--line)">
      <div style="min-width:0"><div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.nome)}${x.ins.tipo==='preparado'?' <span class="tag tag-gold" style="font-size:10px;padding:0 6px">subproduto</span>':''}</div>${P?`<div style="font-size:11px;color:var(--soft)">conte em ${esc(estPorcRot(x.ins,2))} de ${estQ(prepPorcao(x.ins).base,bSym(x.ins.uni))}</div>`:''}${mob?`<div style="font-size:11px;color:var(--soft)">livro ${P?estQP(x.ins,teo):estQ(teo,u)}</div>`:''}</div>
      ${mob?'':`<div style="text-align:right;font-size:12.5px;color:var(--muted)">${P?estQP(x.ins,teo):estQ(teo,u)}</div>`}
      <div>${P?`<input class="input" type="number" step="1" min="0" inputmode="numeric" value="${v==null||v===''?'':estNPorc(x.ins,+v)}" placeholder="${esc(estPorcRot(x.ins,2))}" style="text-align:right;padding:6px 8px" oninput="estContSetP('${x.ins.id}',this.value)">`:`<input class="input" type="number" step="0.001" min="0" inputmode="decimal" value="${v==null?'':v}" placeholder="${mob?u:'contado'}" style="text-align:right;padding:6px 8px" oninput="estContSet('${x.ins.id}',this.value)">`}</div>
      <div id="ec_dif_${x.ins.id}" style="text-align:right;font-size:12.5px">${estContDifTxt(x.ins,v)}</div>
      ${mob||!V?'':`<div style="text-align:right;font-size:12px;color:var(--soft)">${fmtBRL(estCustoAtual(x.ins))}/${u}</div>`}
    </div>`;});
  modal(`<div class="modal-head"><h3>Contagem física${multi?' · '+esc(estArmNome(arm)):''}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
      <input type="date" class="input" style="max-width:150px" value="${estContDraft.data}" onchange="estContDraft.data=this.value">
      ${multi?`<select class="input" id="ec_arm" style="max-width:190px" onchange="estContDraft.arm=this.value;estContDraft.vals={};estContagemNova()">${permitidos.map(a=>`<option value="${esc(a.id)}" ${a.id===arm?'selected':''}>${esc(a.nome)}</option>`).join('')}</select>`:''}
      <div class="pill-filter" style="margin:0">${[['cmv','Só CMV'],['todos','Todos']].map(([k,l])=>`<button class="${estContFiltro===k?'on':''}" onclick="estContFiltro='${k}';estContagemNova()">${l}</button>`).join('')}</div>
      ${multi&&(estContForaN(arm)||estContDraft.fora)?`<div class="pill-filter" id="ec_fora" style="margin:0" title="Produtos que este armazém não lista (ficam em outro setor) e que podem não ter saldo aqui">${[[false,'Deste armazém'],[true,'Incluir outros (+'+estContForaN(arm)+')']].map(([k,l])=>`<button class="${!!estContDraft.fora===k?'on':''}" onclick="estContDraft.fora=${k};estContagemNova()">${l}</button>`).join('')}</div>`:''}
      <input class="input" id="ec_q" value="${esc(estContQ)}" placeholder="🔎 Buscar (ex.: costela)" style="max-width:210px" oninput="estContQ=this.value;estContFiltrar()">${mselHTML('ecCatDd',{rot:'Categoria',todos:'Todas',sel:estContCat||'',ops:catsCont.map(c=>({k:c,n:itemsSetor.filter(x=>(x.cat||'Sem categoria')===c).length})),nTodos:itemsSetor.length,cb:'ecCatSet',buscaPh:'Buscar categoria…'})}
      <span style="font-size:12px;color:var(--soft)"><span id="ec_n">${items.length} itens</span>${contados?' · <b>'+contados+'</b> contado(s) no total':''} · deixe em branco o que não contou (fica como está)</span></div>
    ${mob?'':`<div style="display:grid;grid-template-columns:${V?'1fr 110px 130px 120px 130px':'1fr 110px 130px 120px'};gap:8px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;padding:0 0 4px"><span>Produto</span><span style="text-align:right">Livro</span><span style="text-align:right">Contado</span><span style="text-align:right">Diferença</span>${V?'<span style="text-align:right">Custo médio</span>':''}</div>`}
    <div id="ec_rows" style="max-height:52vh;overflow:auto">${rows}</div>
    <div id="ec_total" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:2px solid var(--navy);margin-top:8px;padding-top:10px;font-size:13px">${estContTotalTxt()}</div>
    <div class="field" style="margin-top:10px"><label>Observação</label><input class="input" value="${esc(estContDraft.obs)}" placeholder="Ex.: contagem de segunda, antes da abertura" oninput="estContDraft.obs=this.value"></div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Continuar depois</button><button class="btn btn-primary" onclick="estContagemSalvar()">Salvar contagem e acertar o estoque</button></div>`,true,true);estContFiltrar();}
/* itens que a contagem mostra: filtro Só CMV/Todos + produtos do setor contado (categoria e busca só filtram a tela) */
/* #298: "Incluir outros" (estContDraft.fora) mostra também o que o setor não lista, mesmo sem saldo ali; desligado, nada muda */
function estContItensDe(arm){const fora=!!(estContDraft&&estContDraft.fora);return estoqueItens().filter(x=>(estContFiltro!=='cmv'||ehInsumoCMV(x.ins))&&(fora||prodNoSetor(x.ins,arm)));}
function estContForaN(arm){return estoqueItens().filter(x=>(estContFiltro!=='cmv'||ehInsumoCMV(x.ins))&&!prodNoSetor(x.ins,arm)).length;}
/* categoria da contagem: a mesma chave na ordem, nos cabeçalhos da tela e no aviso */
function estContCatDe(x){return x.cat||'Sem categoria';}
function estContOrdena(items){return items.slice().sort((a,b)=>estContCatDe(a).localeCompare(estContCatDe(b),'pt')||a.nome.localeCompare(b.nome,'pt'));}
/* quantidade na contagem salva e no aviso: preparado com porção em porções, o resto na unidade (já escapado) */
function estContQtd(ins,q){return estEhPorc(ins)?estQP(ins,q,true):esc(estQ(q,uSym(ins.uni)))+prepUnPesoTxt(ins,q);}
/* em branco com saldo de livro diferente de 0, na ordem da tela (livro 0 em branco não é "não contado") */
function estContFaltam(){const d=estContDraft;if(!d)return [];const arm=estArmValido(d.arm);
  return estContOrdena(estContItensDe(arm).filter(x=>{const v=d.vals[x.ins.id];return (v==null||v==='')&&Math.abs(estContLivro(x.ins))>0.0005;}));}
/* aviso em 2 passos no mesmo quadro: (1) lista + Voltar/Salvar sem/Zerar; (2) confirmar o zerar. Cancelar no 2 volta ao 1.
   Tab fica preso no quadro enquanto ele estiver aberto (ninguém digita na contagem por baixo). */
function estContFaltaAviso(F){const a=document.getElementById('uxConfirm');if(a)a.remove();const V=podeVerValores();const n=F.length,um=n===1;let cat=null,lista='';
  let perda=0,ganho=0,nNeg=0;
  F.forEach(x=>{const c=estContCatDe(x);if(c!==cat){cat=c;lista+=`<div class="ec-falta-cab">${esc(c)}</div>`;}const teo=estContLivro(x.ins);const val=teo*estCustoAtual(x.ins);
    if(teo<0){nNeg++;ganho-=val;}else perda+=val;
    lista+=`<div class="ec-falta-it" data-id="${esc(x.ins.id)}"><span class="nm">${esc(x.nome)}</span><span class="lv">livro ${estContQtd(x.ins,teo)}</span></div>`;});
  const nPos=n-nNeg;
  /* perda = só o que tinha saldo positivo; saldo negativo que volta a 0 aparece à parte, como ganho */
  const txtZ=(nPos?`${nPos===1?'1 item com saldo vai':nPos+' itens com saldo vão'} para 0 nesta contagem${V?`, uma perda de <b class="ec-perda" style="color:var(--red);white-space:nowrap">${fmtBRL(Math.max(0,perda))}</b> que entra na divergência`:', e a diferença entra na divergência'}. `:'')
    +(nNeg?`<span class="ec-neg">${nNeg===1?'1 item com saldo negativo volta':nNeg+' itens com saldo negativo voltam'} a 0${V?` (<b style="color:var(--green);white-space:nowrap">+${fmtBRL(Math.max(0,ganho))}</b>)`:''}.</span> `:'')
    +`Use só se não ${um?'tem':'têm'} no estoque. Dá para desfazer excluindo a contagem.`;
  const d=document.createElement('div');d.id='uxConfirm';d.className='ux-conf ec-falta';
  const focar=sel=>{const f=d.querySelector(sel);if(f)f.focus();};
  const passo1=()=>{d.dataset.p='1';d.innerHTML=`<div class="ux-conf-box" role="alertdialog" aria-modal="true" aria-labelledby="ec_falta_t"><div class="ux-conf-t" id="ec_falta_t">${um?'1 item não foi contado':n+' itens não foram contados'}</div>
    <div class="ux-conf-x">Ficaram em branco e têm saldo no livro. Volte e conte, salve sem ${um?'ele':'eles'} (o saldo fica como está) ou zere ${um?'o item':'os itens'} se não ${um?'tem':'têm'} no estoque.</div>
    <div class="ec-falta-lista">${lista}</div>
    <div class="ec-falta-b"><button class="btn btn-ghost ec-zerar" data-a="zerar">Zerar os não contados</button><button class="btn btn-ghost" data-a="manter">Salvar sem ${um?'ele':'eles'}</button><button class="btn btn-primary" data-a="voltar">Voltar e contar</button></div></div>`;focar('[data-a="voltar"]');};
  const passo2=()=>{d.dataset.p='2';d.innerHTML=`<div class="ux-conf-box" role="alertdialog" aria-modal="true" aria-labelledby="ec_falta_t"><div class="ux-conf-t" id="ec_falta_t">Zerar ${um?'1 item não contado':n+' itens não contados'}?</div>
    <div class="ux-conf-x">${txtZ}</div>
    <div class="ux-conf-b"><button class="btn btn-ghost" data-a="cancelar">Cancelar</button><button class="btn ux-perigo" data-a="zerarok">Zerar e salvar</button></div></div>`;focar('[data-a="cancelar"]');};
  const tecla=e=>{if(!d.isConnected)return soltar();
    if(e.key==='Escape'&&d.dataset.p==='2'){e.preventDefault();e.stopPropagation();return passo1();}
    if(e.key!=='Tab')return;const fs=[...d.querySelectorAll('button')];if(!fs.length)return;e.preventDefault();
    let k=fs.indexOf(document.activeElement);k=k<0?0:(k+(e.shiftKey?-1:1)+fs.length)%fs.length;fs[k].focus();};
  const foco=e=>{if(!d.isConnected)return soltar();if(!d.contains(e.target))focar(d.dataset.p==='2'?'[data-a="cancelar"]':'[data-a="voltar"]');};
  const soltar=()=>{document.removeEventListener('keydown',tecla,true);document.removeEventListener('focusin',foco,true);};
  const fechar=()=>{soltar();d.remove();};
  d.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(e.target!==d&&!b)return;const ac=b?b.dataset.a:(d.dataset.p==='2'?'cancelar':'voltar');
    if(ac==='cancelar')return passo1();
    if(ac==='zerar')return passo2();
    fechar();
    if(ac==='voltar')return estContIrPara(F[0].ins.id);
    if(ac==='manter')return estContagemSalvar('manter');
    if(ac==='zerarok')return estContagemSalvar('zerar');});
  document.body.appendChild(d);passo1();document.addEventListener('keydown',tecla,true);document.addEventListener('focusin',foco,true);}
/* leva ao item na lista da contagem: se a busca ou a categoria o escondem, limpa os filtros na própria janela (sem recriar) */
function estContIrPara(id){const r=document.querySelector('#ec_rows [data-id="'+CSS.escape(id)+'"]');if(!r)return;
  if(r.style.display==='none'){estContQ='';estContCat='';const q=document.getElementById('ec_q');if(q)q.value='';
    const dd=document.getElementById('ecCatDd');if(dd&&MSEL.ecCatDd)dd.outerHTML=mselHTML('ecCatDd',Object.assign({},MSEL.ecCatDd,{sel:''}));estContFiltrar();}
  const inp=r.querySelector('input');if(r.scrollIntoView)r.scrollIntoView({block:'center'});if(inp)inp.focus({preventScroll:true});}
function estContLivro(ins){return estMultiArm()?estSaldoArm(ins,estArmValido((estContDraft||{}).arm)):(+ins.estoqueAtual||0);}
function estContDifTxt(ins,v){if(v==null||v==='')return '<span style="color:var(--soft)">—</span>';const d=estR((+v||0)-estContLivro(ins),3);if(!d)return '<span style="color:var(--green)">confere</span>';const val=d*estCustoAtual(ins);return `<span style="color:${d<0?'var(--red)':'var(--amber)'};font-weight:600">${d>0?'+':''}${estEhPorc(ins)?estQP(ins,d,true):estQ(d,uSym(ins.uni))}</span>${prepUnPesoTxt(ins,d)}${podeVerValores()?`<div style="font-size:11px;color:var(--soft)">${fmtBRL(val)}</div>`:''}`;}
/* total contado em R$ (quantidade contada × custo). Contagem salva a partir de 04/12/2026 guarda o valor do dia (totalCont);
   a mais antiga não guardou o custo, então o total sai estimado pelo custo atual e aparece com "~" */
function estContTotalCont(c){if(c.totalCont!=null)return {v:+c.totalCont||0,est:false};
  return {v:estR(c.itens.reduce((s,x)=>s+(x.valorCont!=null?+x.valorCont||0:(+x.contado||0)*estCustoAtual(DB.insumos[x.insumoId])),0),2),est:true};}
function estContTotalContTd(c){const t=estContTotalCont(c);return `<td class="num" data-cont-total${t.est?' title="Estimado pelo custo atual: esta contagem é de antes do Flow guardar o valor contado"':''}>${t.est?'~':''}${fmtBRL(t.v)}</td>`;}
function estContTotalTxt(){let n=0,falt=0,sob=0,tot=0;Object.entries(estContDraft.vals).forEach(([id,v])=>{if(v==null||v==='')return;const ins=DB.insumos[id];if(!ins)return;n++;const cu=estCustoAtual(ins);tot+=(+v||0)*cu;const d=((+v||0)-estContLivro(ins))*cu;if(d<0)falt+=d;else sob+=d;});
  if(!podeVerValores())return `<span>${n} contado(s)</span>`;
  return `<span>${n} contado(s)</span><span>Contado: <b data-cont-total>${fmtBRL(tot)}</b></span><span>Faltou: <b style="color:var(--red)">${fmtBRL(falt)}</b></span><span>Sobrou: <b style="color:var(--amber)">${fmtBRL(sob)}</b></span><span>Divergência: <b style="color:${Math.abs(falt+sob)>0.005?'var(--red)':'var(--green)'}">${fmtBRL(falt+sob)}</b></span>`;}
function estContSet(id,v){estContDraft.vals[id]=v;const el=$('#ec_dif_'+id);if(el)el.innerHTML=estContDifTxt(DB.insumos[id],v);const t=$('#ec_total');if(t)t.innerHTML=estContTotalTxt();}
/* modo: vazio = confere os não contados antes; 'manter' = salva sem eles; 'zerar' = grava 0 neles */
function estContagemSalvar(modo){const d=estContDraft;if(!d)return;if(!d.arm&&estArmEscolher())return estArmPede('#ec_arm');const itens=[];const data=d.data||hojeISO();const arm=estArmValido(d.arm);
  Object.entries(d.vals).forEach(([id,v])=>{if(v==null||v==='')return;const ins=DB.insumos[id];if(!ins)return;const cont=+v||0;const teo=estContLivro(ins);const dif=estR(cont-teo,3);const custo=estCustoAtual(ins);
    itens.push({insumoId:id,teorico:teo,contado:cont,dif,valorDif:estR(dif*custo,2),valorCont:estR(cont*custo,2)});});
  if(!itens.length)return toast('Preencha ao menos um item contado');
  if(!setorPermitido(arm))return toast('Você não pode contar '+estArmNome(arm));
  const F=estContFaltam();if(F.length&&modo!=='manter'&&modo!=='zerar')return estContFaltaAviso(F);
  const naoContados=F.map(x=>{const teo=estContLivro(x.ins);if(modo==='zerar'){const dif=estR(-teo,3);itens.push({insumoId:x.ins.id,teorico:teo,contado:0,dif,valorDif:estR(dif*estCustoAtual(x.ins),2),valorCont:0,zerado:true});}
    return {insumoId:x.ins.id,teorico:teo,trat:modo==='zerar'?'zerado':'mantido'};});
  const c={id:uid(),data,arm,itens,obs:(d.obs||'').trim(),totalDif:estR(itens.reduce((s,x)=>s+x.valorDif,0),2),totalCont:estR(itens.reduce((s,x)=>s+x.contado*estCustoAtual(DB.insumos[x.insumoId]),0),2),por:quemSou(),em:new Date().toISOString()};
  if(naoContados.length)c.naoContados=naoContados;
  itens.forEach(x=>{if(x.dif)estMov('ajuste',x.insumoId,0,{delta:x.dif,arm,origem:'contagem',refId:c.id,data,motivo:'Contagem física',obs:x.dif<0?'faltou na contagem':'sobrou na contagem'});});
  estContagens().push(c);estContDraft=null;rascLimpar('cont');usoReg('contagem','estoque/contar');save();closeModal();estoqueTab='contar';viewEstoque();
  toastHtml(esc('Contagem salva · '+itens.length+' itens · divergência '+fmtBRL(c.totalDif)+(naoContados.length?' · '+naoContados.length+' não contado(s) '+(modo==='zerar'?'zerado(s)':'mantido(s)'):''))+(pode('cmv')?' · <a href="#/cmv" style="color:inherit;text-decoration:underline" onclick="go(\'cmv\');return false">Ver no Controle de CMV</a>':''),8000);
  if(+data.slice(8,10)<=CMV_FECHA_DIAS&&pode('cmv'))setTimeout(()=>cmvFechaMesPerguntar(c.id),300);}
/* contagem salva nos primeiros dias do mês: pergunta qual mês ela fecha (aviso do Flow, sem confirm()) */
function cmvFechaMesPerguntar(id){const c=estContagens().find(x=>x.id===id);if(!c)return;
  const p=c.data.split('-'),ant=new Date(+p[0],+p[1]-2,1),atu=c.data.slice(0,7);const antYM=ant.getFullYear()+'-'+String(ant.getMonth()+1).padStart(2,'0');
  const op=(ym,rot)=>`<label style="display:flex;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:12px;margin-top:8px;cursor:pointer"><input type="radio" name="cmvFm" value="${ym}" ${(CMV_FECHA_PADRAO==='anterior'?antYM:atu)===ym?'checked':''}><span>${rot}</span></label>`;
  modal(`<div class="modal-head"><h3>Esta contagem fecha qual mês?</h3></div><div class="modal-body" data-fecha-mes><div style="font-size:13px;color:var(--muted)">A contagem de ${fmtDataBR(c.data)} entra no CMV real como estoque final do mês escolhido e como estoque inicial do seguinte.</div>
    ${op(antYM,'Fecha '+MESES_PT[ant.getMonth()]+' (estoque no fim do mês)')}${op(atu,'Fecha '+MESES_PT[+p[1]-1]+' (estoque deste mês)')}</div>
    <div class="modal-foot"><button class="btn btn-primary" onclick="cmvFechaMesAplicar('${id}')">Confirmar</button></div>`);}
function cmvFechaMesAplicar(id){const c=estContagens().find(x=>x.id===id);const r=document.querySelector('[data-fecha-mes] input:checked');if(!c||!r)return;
  const k=cmvContChave(c);   // #407: só as parciais do mesmo grupo (mesma data efetiva e armazém); a que já fechava outro mês não muda
  cmvFechaMesAplicarPara(estContagens().filter(x=>cmvContChave(x)===k).map(x=>x.id),r.value);save();closeModal();viewEstoque();toast('Contagem fechando '+MESES_PT[+r.value.slice(5,7)-1]);}
function cmvFechaMesAplicarPara(ids,ym){estContagens().filter(x=>ids.indexOf(x.id)>=0).forEach(x=>{if(ym===x.data.slice(0,7))delete x.fechaMes;else x.fechaMes=ym;});}
function estContagemVer(id){const c=estContagens().find(x=>x.id===id);if(!c)return;const its=c.itens.slice().sort((a,b)=>a.valorDif-b.valorDif);const NC=Array.isArray(c.naoContados)?c.naoContados:[];const ncM=NC.filter(x=>x.trat!=='zerado'),ncZ=NC.filter(x=>x.trat==='zerado');
  const ncHTML=NC.length?`<div style="margin-top:14px;border:1px solid var(--line);border-radius:12px;padding:10px 12px"><div style="font-weight:700;font-size:13.5px;color:var(--ink)">${NC.length===1?'1 item ficou':NC.length+' itens ficaram'} de fora da contagem</div>
    <div style="font-size:12px;color:var(--muted);margin:2px 0 6px">${ncZ.length?`<b>${ncZ.length} zerado(s)</b>: o saldo foi para 0 (estão na tabela acima). `:''}${ncM.length?`<b>${ncM.length} mantido(s)</b>: o saldo ficou como estava.`:''}</div>
    <div style="max-height:220px;overflow:auto">${NC.map(x=>{const ins=DB.insumos[x.insumoId]||{nome:'(removido)',uni:''};return `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;padding:5px 0;border-top:1px solid var(--line);font-size:12.5px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ins.nome)}</span><span style="white-space:nowrap;color:var(--muted)">livro ${estContQtd(ins,x.teorico)} · <b style="color:${x.trat==='zerado'?'var(--red)':'var(--muted)'}">${x.trat==='zerado'?'zerado':'mantido'}</b></span></div>`;}).join('')}</div></div>`:'';
  modal(`<div class="modal-head"><h3>Contagem de ${fmtDataBR(c.data)}${estMultiArm()?' · '+esc(estArmNome(c.arm||EST_ARM_PRINCIPAL)):''}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">${c.obs?`<div style="font-size:12.5px;color:var(--muted);margin-bottom:8px">${esc(c.obs)}</div>`:''}
    <div class="scroll-x"><table><thead><tr><th>Produto</th><th class="num">Livro</th><th class="num">Contado</th><th class="num">Diferença</th>${podeVerValores()?'<th class="num">R$</th>':''}</tr></thead><tbody>
    ${its.map(x=>{const ins=DB.insumos[x.insumoId]||{nome:'(removido)',uni:''};const u=uSym(ins.uni);return `<tr><td>${esc(ins.nome)}${x.zerado?' <span class="tag tag-gray" style="font-size:10px;padding:0 6px" title="Não foi contado e foi zerado">zerado</span>':''}</td><td class="num">${estContQtd(ins,x.teorico)}</td><td class="num">${estContQtd(ins,x.contado)}</td><td class="num" style="color:${x.dif<0?'var(--red)':x.dif>0?'var(--amber)':'var(--green)'};font-weight:600">${x.dif>0?'+':''}${estEhPorc(ins)?estContQtd(ins,x.dif):estQ(x.dif)}</td>${podeVerValores()?`<td class="num" style="color:${x.valorDif<0?'var(--red)':x.valorDif>0?'var(--amber)':'var(--soft)'}">${fmtBRL(x.valorDif)}</td>`:''}</tr>`;}).join('')}
    </tbody>${podeVerValores()?`<tfoot>${(t=>`<tr style="border-top:2px solid var(--navy)"><td colspan="4">Total contado${t.est?' <span style="font-size:11px;color:var(--soft)">(estimado pelo custo atual)</span>':''}</td><td class="num" data-cont-total>${t.est?'~':''}${fmtBRL(t.v)}</td></tr>`)(estContTotalCont(c))}<tr style="font-weight:700"><td colspan="4">Divergência total</td><td class="num" style="color:${Math.abs(c.totalDif)>0.005?'var(--red)':'var(--green)'}">${fmtBRL(c.totalDif)}</td></tr></tfoot>`:''}</table></div>${ncHTML}
  </div><div class="modal-foot"><button class="btn btn-ghost" style="color:var(--red);margin-right:auto" onclick="estContagemDel('${id}')" ${pode('contagem')?'':'hidden'}>Excluir contagem</button><button class="btn btn-primary" onclick="closeModal()">Fechar</button></div>`,true);}
function estContagemDel(id){if(!pode('contagem'))return toast('Seu acesso não permite excluir contagem');const c=estContagens().find(x=>x.id===id);if(!c)return;
  uxConfirma({titulo:'Excluir a contagem de '+fmtDataBR(c.data)+'?',texto:'Os ajustes de saldo que ela gerou são desfeitos e o Controle de CMV deixa de usá-la na comparação. Fica registrado quem excluiu e quando.',sim:'Excluir contagem',perigo:true},()=>{
    estReverter('contagem',id,true);DB.contagens=estContagens().filter(x=>x.id!==id);
    if(!Array.isArray(DB.contagensApagadas))DB.contagensApagadas=[];DB.contagensApagadas.push({id:c.id,data:c.data,arm:c.arm||EST_ARM_PRINCIPAL,itens:(c.itens||[]).length,por:c.por||'',apagadoPor:quemSou(),apagadoEm:new Date().toISOString()});
    save();closeModal();viewEstoque();toast('Contagem excluída');});}

/* ----- aba Produção (subprodutos porcionados) ----- */
let estProdDraft=null;
