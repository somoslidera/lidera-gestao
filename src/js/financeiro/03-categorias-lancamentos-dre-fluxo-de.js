/* ===== Categorias + Lançamentos (DRE / Fluxo de Caixa baseados em movimentos reais) ===== */
const CMV_SUBS_PADRAO=['Bebidas','Congelados','Embalagens','Entrada de Produtos','Grãos','Hortifruti','Laticínios','Mercearia','Molhos','Óleos','Proteína - Aves','Proteína - Bovina','Proteína - Frutos do Mar','Proteína - Suína','Temperos'];
const CMV_SUBS_ANTIGAS=['Açougue','Frutos do Mar','Ceasa e Sacolão','Mercado','Produtos Extras','Frios e Laticínios','Doces'];
function migrarSubsCMV(){ // alinha as subcategorias de CMV ao padrão novo, preservando o que está em uso
  const c=DB.categorias&&DB.categorias['CMV']; if(!c)return;
  c.subs=c.subs||[];
  CMV_SUBS_PADRAO.forEach(x=>{if(!c.subs.includes(x))c.subs.push(x);});
  const emUso=new Set();
  (DB.lancamentos||[]).forEach(l=>{if(l.grupo==='CMV'&&l.sub)emUso.add(l.sub);});
  Object.values(DB.insumos||{}).forEach(i=>{if(i.sub)emUso.add(i.sub);if(i.cat)emUso.add(i.cat);});
  const fin=DB.fin||{};
  (fin.custosFixos||[]).forEach(x=>{if(x.grupo==='CMV'&&x.sub)emUso.add(x.sub);});
  (fin.contasPagar||[]).forEach(x=>{if(x.grupo==='CMV'&&x.sub)emUso.add(x.sub);});
  (fin.contasReceber||[]).forEach(x=>{if(x.grupo==='CMV'&&x.sub)emUso.add(x.sub);});
  c.subs=c.subs.filter(x=>!(CMV_SUBS_ANTIGAS.includes(x)&&!emUso.has(x)));
}

const DRE_DEFAULT=[
 ['Receita','receita',['PIX','Cartão de Crédito','Cartão de Débito','Cartão Alimentação','Dinheiro','Voucher','Ifood','Outras Receitas']],
 ['CMV','despesa',['Bebidas','Congelados','Embalagens','Entrada de Produtos','Grãos','Hortifruti','Laticínios','Mercearia','Molhos','Óleos','Proteína - Aves','Proteína - Bovina','Proteína - Frutos do Mar','Proteína - Suína','Temperos']],
 ['Mão-de-Obra','despesa',['Salários','Pró-labore','Free (Diária)','Vale / Adiantamento','Taxa de Serviço']],
 ['Encargos Sociais','despesa',['Férias + 1/3','FGTS','Rescisões','13º Salário','INSS']],
 ['Benefícios','despesa',['Plano de Saúde','Vale-Transporte','Outros Benefícios']],
 ['Impostos','despesa',['Simples Nacional','DARF','SEFAZ','Outros Impostos']],
 ['Despesas Prediais','despesa',['Aluguel','Estacionamento','IPTU','Manutenção Predial','Câmara Fria']],
 ['Terceiros','despesa',['Limpeza / Higiene','Motoboy / Delivery','Contabilidade','Informática / TI','Outras Consultorias']],
 ['Utilidades','despesa',['Energia Elétrica','Água / Esgoto','Telefonia / Internet','Gás']],
 ['Publicidade','despesa',['Publicidade e Propaganda','Marketing Digital']],
 ['Materiais','despesa',['Material de Escritório','Material de Limpeza','Material de Expediente','Material de Cozinha','Material de Salão']],
 ['Despesas Gerais','despesa',['Manutenção Geral','Associações / Sindicatos','Despesas Diversas','Investimentos','Treinamentos']],
 ['Despesas Financeiras','despesa',['Tarifas Bancárias','Taxas de Cartões','Royalties / Franquia','Empréstimos / Juros','Outras Despesas Fin.']]
];
const FORMAS_DEFAULT=['PIX','Crédito','Débito','Dinheiro','Boleto','Voucher','Cartão Alimentação','Transferência'];
/* Forma de pagar x forma de receber (#314). DB.formasPagamento segue uma lista de nomes (versões antigas e a mesclagem
   continuam funcionando); o lado de cada uma fica em DB.formasLado {nome em minúscula: 'pagar'|'receber'|'ambas'}. Sem entrada =
   ainda não migrada (vale as duas). Despesa oferece as de pagar e as duas; receita, as de receber e as duas. Filtros mostram todas. */
const FORMAS_LADO_PADRAO={'pix':'ambas','dinheiro':'ambas','transferência':'ambas','crédito':'pagar','débito':'pagar','boleto':'pagar','voucher':'receber','cartão alimentação':'receber'};
function formaLado(nome){const v=((DB&&DB.formasLado)||{})[(''+nome).trim().toLowerCase()];return v==='pagar'||v==='receber'?v:'ambas';}
function formaLadoSet(nome,lado){DB.formasLado=DB.formasLado||{};DB.formasLado[(''+nome).trim().toLowerCase()]=(lado==='pagar'||lado==='receber')?lado:'ambas';}
function formaLadoDel(nome){if(DB.formasLado)delete DB.formasLado[(''+nome).trim().toLowerCase()];}
function ladoDeGrupo(g){return grupoTipo(g)==='receita'?'receber':'pagar';}
/* lado: 'pagar' | 'receber' | falsy (todas). `atual` é a forma já gravada: continua na lista mesmo que seja "do outro lado". */
function formasDoLado(lado,atual){const todas=DB.formasPagamento||[];
  const ls=lado?todas.filter(n=>{const v=formaLado(n);return v==='ambas'||v===lado;}):todas.slice();
  if(atual&&!ls.some(x=>x===atual))ls.push(atual);return ordPt(ls);}
function formaOptsHTML(lado,atual){return `<option value="" ${!atual?'selected':''}>—</option>`+formasDoLado(lado,atual).map(x=>`<option ${x===atual?'selected':''}>${esc(x)}</option>`).join('');}
/* migração idempotente: só dá lado a quem ainda não tem. Meio de recebimento (fin.meios) = receber; padrão do Flow =
   FORMAS_LADO_PADRAO; nome que é as duas coisas, ou criado pelo cliente = as duas (ninguém perde opção). */
function migrarLadoFormas(){DB.formasLado=(DB.formasLado&&typeof DB.formasLado==='object'&&!Array.isArray(DB.formasLado))?DB.formasLado:{};
  const meios=new Set(meiosRec().map(m=>(''+m.nome).trim().toLowerCase()));
  (DB.formasPagamento||[]).forEach(n=>{const k=(''+n).trim().toLowerCase();if(!k||DB.formasLado[k])return;
    const p=FORMAS_LADO_PADRAO[k],m=meios.has(k);let v='ambas';
    if(m&&p)v='ambas';else if(m)v='receber';else if(p)v=p;
    DB.formasLado[k]=v;});}   // grava 'ambas' também: é como se distingue "o cliente escolheu as duas" de "ainda não migrada"
function hojeISO(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function ymOf(d){return (d||'').slice(0,7);}
function fmtDataBR(iso){if(!iso)return '—';const p=iso.split('-');return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:iso;}
function ymLabel(ym){const p=(ym||'').split('-');return p.length===2?`${MESES_PT[(+p[1])-1]||''} / ${p[0]}`:ym;}
let lancYM=null, lancFiltro={data:'',grupo:'',sub:'',desc:'',nf:'',fornecedor:'',forma:''};
let lancAba='novo';   // sub-aba de Financeiro › Lançamentos: 'novo' (Novo Lançamento) | 'feitos' (Lançamentos Realizados)
/* ===== período livre do Financeiro (de/até) · vale para Lançamentos, Contas a Pagar/Receber e Fluxo ===== */
let finDe='',finAte='';
function finRangeAtivo(){return !!(finDe&&finAte&&finAte>=finDe);}
function finRange(){if(finRangeAtivo())return {de:finDe,ate:finAte,label:fmtDataBR(finDe)+' a '+fmtDataBR(finAte)};const ym=curYM();const [y,m]=ym.split('-').map(Number);const ld=new Date(y,m,0).getDate();return {de:ym+'-01',ate:ym+'-'+String(ld).padStart(2,'0'),label:mesNomeYM(ym)};}
function finSetDe(v){finDe=v||'';if(finDe&&finAte&&finAte<finDe)finAte=finDe;if(finDe&&!finAte)finAte=finDe;viewFinanceiro();}
function finSetAte(v){finAte=v||'';if(finDe&&finAte&&finAte<finDe)finDe=finAte;if(finAte&&!finDe)finDe=finAte;viewFinanceiro();}
function finLimparPeriodo(){finDe='';finAte='';finPerK='';finPerAberto='';viewFinanceiro();}
function finAtalho(k){const h=hojeISO();if(k==='hoje'){finDe=h;finAte=h;}else if(k==='semana'){const d=new Date(h+'T12:00:00');const dow=(d.getDay()+6)%7;finDe=diasSoma(h,-dow);finAte=diasSoma(finDe,6);}else if(k==='7'){finDe=diasSoma(h,-6);finAte=h;}else if(k==='30'){finDe=diasSoma(h,-29);finAte=h;}finPerK=k==='7'?'':k;finPerRef=finDe+'|'+finAte;viewFinanceiro();}
let finPerAberto='';   // '' | 'mes' (campo "outro mês" à mostra)
/* ===== Navegador de período (pedido de cliente, 17/12/2026): ‹ [Dezembro de 2026 ▾] › em Lançamentos e Contas a Pagar/Receber =====
   As setas andam uma unidade do período em uso (mês, dia, semana, ano, 30 dias, 12 meses ou o tamanho do período personalizado).
   Nada novo é gravado: o mês continua em lancYM e o período livre em finDe/finAte, como antes. finPerK guarda só QUAL atalho gerou
   o período livre, e vale enquanto finDe/finAte forem os que ele pôs (finPerRef); mexeu nas datas por outro caminho, vira "personalizado".
   Os outros filtros (categoria, fornecedor, NF, pesquisa…) não são tocados pela troca de período. */
let finPerK='',finPerRef='';
const FIN_PER_OPS=[['hoje','Hoje'],['semana','Esta semana'],['mes','Este mês'],['outro','Outro mês'],['ano','Este ano'],['30','Últimos 30 dias'],['12m','Últimos 12 meses'],['tudo','Todo o período'],['livre','Período personalizado']];
function finPerTipo(){if(!finRangeAtivo())return 'mes';return (finPerK&&finPerRef===finDe+'|'+finAte)?finPerK:'livre';}
function finPerPoe(k,de,ate){finDe=de;finAte=ate;finPerK=k;finPerRef=de+'|'+ate;}
function ymSoma(ym,n){let y=+ym.slice(0,4),m=+ym.slice(5,7)-1+(+n||0);y+=Math.floor(m/12);m=((m%12)+12)%12;return y+'-'+String(m+1).padStart(2,'0');}
function ymUltDia(ym){const y=+ym.slice(0,4),m=+ym.slice(5,7);return ym+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0');}
function finDiasEntre(a,b){return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000);}
/* nº de meses inteiros que o intervalo cobre (do dia 1 ao último dia de um mês); 0 quando não é de meses inteiros */
function finPerMesesInteiros(de,ate){if(!de||!ate||de.slice(8)!=='01'||ate!==ymUltDia(ate.slice(0,7)))return 0;return (+ate.slice(0,4)-+de.slice(0,4))*12+(+ate.slice(5,7)-+de.slice(5,7))+1;}
/* "Todo o período": da data mais antiga à mais nova que existe nos lançamentos, parcelas e contas (nunca termina antes de hoje).
   Data fora de 2000 a hoje + 10 anos é erro de digitação e não estica o intervalo (o Fluxo de Caixa usa o mesmo período) */
function finPerTudo(){const h=hojeISO(),teto=(+h.slice(0,4)+10)+h.slice(4);let a='',b='';const v=d=>{if(typeof d!=='string'||d.length!==10||d<'2000-01-01'||d>teto)return;if(!a||d<a)a=d;if(!b||d>b)b=d;};
  (DB.lancamentos||[]).forEach(l=>{if(!l)return;v(l.data);(Array.isArray(l.liquidacoes)?l.liquidacoes:[]).forEach(x=>{if(x){v(x.data);v(x.pagoEm);}});});
  ['contasPagar','contasReceber'].forEach(k=>((DB.fin||{})[k]||[]).forEach(c=>{if(c){v(c.vencimento);v(c.pagoEm);}}));
  return {de:a&&a<h?a:h,ate:b&&b>h?b:h};}
function finPerEscolhe(k){const h=hojeISO();finPerAberto='';
  if(k==='mes'){finDe='';finAte='';finPerK='';lancYM=null;}
  else if(k==='outro'){finDe='';finAte='';finPerK='';finPerAberto='mes';}
  else if(k==='hoje')finPerPoe(k,h,h);
  else if(k==='semana'){const de=diasSoma(h,-((new Date(h+'T12:00:00').getDay()+6)%7));finPerPoe(k,de,diasSoma(de,6));}
  else if(k==='ano')finPerPoe(k,h.slice(0,4)+'-01-01',h.slice(0,4)+'-12-31');
  else if(k==='30')finPerPoe(k,diasSoma(h,-29),h);
  else if(k==='12m')finPerPoe(k,diasSoma(mesesSoma(h,-12),1),h);
  else if(k==='tudo'){const t=finPerTudo();finPerPoe(k,t.de,t.ate);}
  else if(k==='livre'){const r=finRange();finPerPoe('livre',r.de,r.ate);}   /* começa do que está na tela (o mês ou o período em uso) e a pessoa ajusta as duas datas */
  else return;
  if(typeof cpMostrar!=='undefined')cpMostrar.clear();viewFinanceiro();}
function finPerMover(n){n=n<0?-1:1;const t=finPerTipo();
  if(t==='tudo')return;
  if(t==='mes')lancYM=ymSoma(curYM(),n);
  else{let de=finDe,ate=finAte;
    if(t==='hoje')de=ate=diasSoma(de,n);
    else if(t==='semana'){de=diasSoma(de,7*n);ate=diasSoma(de,6);}
    else if(t==='ano'){const y=+de.slice(0,4)+n;de=y+'-01-01';ate=y+'-12-31';}
    else if(t==='12m'){ate=mesesSoma(ate,12*n);de=diasSoma(mesesSoma(ate,-12),1);}
    else{const mi=finPerMesesInteiros(de,ate);
      if(mi){const a=ymSoma(de.slice(0,7),mi*n);de=a+'-01';ate=ymUltDia(ymSoma(a,mi-1));}
      else{const dias=(finDiasEntre(de,ate)+1)*n;de=diasSoma(de,dias);ate=diasSoma(ate,dias);}}
    finPerPoe(t,de,ate);}
  if(typeof cpMostrar!=='undefined')cpMostrar.clear();viewFinanceiro();}
function finPerRotulo(){const t=finPerTipo(),h=hojeISO();const mesDe=ym=>(MESES_PT[+ym.slice(5,7)-1]||'')+' de '+ym.slice(0,4);
  if(t==='mes')return mesDe(curYM());
  const de=finDe,ate=finAte,curto=d=>d.slice(8,10)+'/'+d.slice(5,7);
  const faixa=de===ate?fmtDataBR(de):(de.slice(0,4)===ate.slice(0,4)?curto(de):fmtDataBR(de))+' a '+fmtDataBR(ate);
  if(t==='hoje')return (de===h?'Hoje, ':'')+fmtDataBR(de);
  if(t==='semana')return (h>=de&&h<=ate?'Esta semana, ':'Semana de ')+faixa;
  if(t==='ano')return 'Ano de '+de.slice(0,4);
  if(t==='30'&&ate===h)return 'Últimos 30 dias';
  if(t==='12m'&&ate===h)return 'Últimos 12 meses';
  if(t==='tudo')return 'Todo o período';
  return finPerMesesInteiros(de,ate)===1?mesDe(de.slice(0,7)):faixa;}
function finPerNavHTML(){const t=finPerTipo(),ym=curYM(),trava=t==='tudo';
  const sel=t==='mes'?(finPerAberto==='mes'?'outro':(ym===ymOf(hojeISO())?'mes':'')):t;
  const seta=(n,dica)=>`<button type="button" class="icon-btn fin-nav-seta" ${trava?'disabled':''} onclick="finPerMover(${n})" title="${dica}" aria-label="${dica}">${n<0?'‹':'›'}</button>`;
  const dd=mselHTML('finPerDd',{ops:FIN_PER_OPS.map(([k,l])=>({k,label:l})),sel,semTodos:true,semBusca:true,valor:finPerRotulo(),cb:'finPerEscolhe'});
  const mes=(t==='mes'&&finPerAberto==='mes')?`<input type="month" class="input fin-nav-mes" value="${ym}" title="Ir para o mês" aria-label="Ir para o mês" onchange="if(this.value){lancYM=this.value;if(typeof cpMostrar!=='undefined')cpMostrar.clear();viewFinanceiro();}">`:'';
  const livre=t==='livre'?`<span class="fin-nav-livre"><input type="date" class="input" value="${finDe}" title="Data inicial" aria-label="Data inicial" onchange="finSetDe(this.value)"><span class="gp-mini">até</span><input type="date" class="input" value="${finAte}" title="Data final" aria-label="Data final" onchange="finSetAte(this.value)"></span>`:'';
  return `<div class="fin-per fin-nav no-print" data-per="${t}">${seta(-1,'Período anterior')}${dd}${seta(1,'Próximo período')}${mes}${livre}</div>`;}
function finPeriodoHTML(modo){return modo==='fluxo'?fluxoPerHTML():finPerNavHTML();}
/* filtros de texto (os mesmos dos Lançamentos) aplicados a contas e ao fluxo */
function finFiltroAtivo(){const fl=lancFiltro;return !!(fl.grupo||fl.sub||fl.desc||fl.fornecedor||fl.forma||nfKey(fl.nf));}
/* Categoria, Subcategoria, Fornecedor e Forma aceitam mais de um (#483): lista = qualquer um dos marcados, pelo nome inteiro (sem acento nem maiúscula);
   texto solto (atalhos do próprio app) = como antes: "contém" na subcategoria e no fornecedor, igual na categoria e na forma. '' = todos (nunca lista vazia). */
function finFNorm(v){return lmNorm(v||'').trim();}
function finFCasa(f,v,contem){if(!f)return true;if(Array.isArray(f)){const n=finFNorm(v);return f.some(x=>finFNorm(x)===n);}return contem?lmNorm(v).includes(lmNorm(f)):(v||'')===f;}
function finFLista(f){return Array.isArray(f)?f.slice():f?[f]:[];}
function finFSet(k,v){lancSetFiltro(k,Array.isArray(v)?(v.length?v:''):(v||''));}
function finFiltroOk(o){const fl=lancFiltro;o=o||{};return finFCasa(fl.grupo,o.grupo)&&finFCasa(fl.sub,o.sub,true)&&(!fl.desc||lmNorm(o.descricao).includes(lmNorm(fl.desc)))&&finFCasa(fl.fornecedor,o.fornecedor,true)&&finFCasa(fl.forma,o.forma)&&(!nfKey(fl.nf)||nfKey(o.nfe).includes(nfKey(fl.nf)));}
/* ===== Padrão único do Financeiro (pedido de cliente, 18/12/2026) =====
   Toda aba do Financeiro monta a tela com as mesmas três peças, na mesma ordem e no mesmo lugar, para a tela não "mudar de cara" na troca de aba:
   1. finIndHTML(itens,{extra})  indicadores: uma faixa (.kpi-sec) de cartões iguais, sempre em 4 colunas (2 no celular), com o período no canto direito do cabeçalho;
   2. finBarraHTML({busca,campos})  uma linha só com a pesquisa, o botão "Filtros" (abre e recolhe o painel, com o contador dos filtros em uso) e o "Limpar filtros";
   3. a tabela ou a lista, com o cabeçalho no mesmo estilo (classe .fin-tela no cartão).
   Nada novo é gravado no banco: os filtros continuam em lancFiltro e a pesquisa em finBuscaQ; só o painel aberto ou recolhido fica no aparelho (flow_fin_filtros). */
function finIndItensHTML(itens){return (itens||[]).filter(Boolean).map(i=>`<div class="kpi"><div class="k-lbl">${i.rot}</div><div class="k-val"${i.cor?` style="color:${i.cor}"`:''}>${i.val}</div><div class="k-sub">${i.sub||'&nbsp;'}</div></div>`).join('');}
/* o.recolhe='<tela>': indicadores recolhíveis do padrão de página (#483, nucleo/10): o botão troca os cartões pela faixa fina com os números principais (o.faixa, ou os próprios itens) */
function finIndHTML(itens,o){o=o||{};const corpo=typeof itens==='string'?itens:finIndItensHTML(itens);const rec=!!o.recolhe&&typeof pgIndCls==='function';
  return kpiSecHTML(`<div class="kpi-grid fin-ind"${o.id?` id="${o.id}"`:''}${o.k?` data-k="${o.k}"`:''}>${corpo}</div>${rec?pgIndFaixaHTML(o.faixa||itens):''}`,{cls:'fin-ind-sec'+(o.larga?' fin-ind-larga':'')+(rec?pgIndCls(o.recolhe):''),extra:(rec?pgIndBtHTML(o.recolhe):'')+(o.extra||'')});}
const FIN_F_CAMPOS=['grupo','sub','desc','fornecedor','nf','forma'];
const FIN_F_ROT={data:'Período',grupo:'Categoria',sub:'Subcategoria',desc:'Descrição',fornecedor:'Fornecedor',nf:'NF nº',forma:'Forma'};
let finFiltrosAberto=(()=>{try{return localStorage.getItem('flow_fin_filtros')==='1';}catch(e){return false;}})();
function finFiltroN(campos){const fl=lancFiltro;return (campos||FIN_F_CAMPOS).filter(k=>k==='nf'?nfKey(fl.nf):fl[k]).length;}
/* opções das listas: o cadastro mais o que já foi usado nos lançamentos, sem repetir por acento ou maiúscula; o que está marcado sempre aparece, para poder desmarcar */
function finFOps(k){const vis=new Map();const poe=v=>{const t=String(v||'').trim(),n=finFNorm(t);if(n&&!vis.has(n))vis.set(n,t);};
  finFLista(lancFiltro[k]).forEach(poe);
  if(k==='grupo')Object.keys(DB.categorias||{}).forEach(poe);
  else if(k==='forma')(DB.formasPagamento||[]).forEach(poe);
  else if(k==='sub')Object.values(DB.categorias||{}).forEach(c=>{if(c&&(finVeReceita()||c.tipo!=='receita'))(c.subs||[]).forEach(poe);});
  else if(k==='fornecedor')((DB.fin||{}).fornecedores||[]).forEach(f=>poe(f&&typeof f==='object'?f.nome:f));
  if(k!=='grupo')(DB.lancamentos||[]).forEach(l=>{if(l&&(finVeReceita()||grupoTipo(l.grupo)!=='receita'))poe(l[k]);});
  return ordPt([...vis.values()]).map(x=>({k:x}));}
const FIN_F_DD={grupo:['ffGrupoDd','ffGrupoSet','Todas','Buscar categoria…'],sub:['ffSubDd','ffSubSet','Todas','Buscar subcategoria…'],fornecedor:['ffFornDd','ffFornSet','Todos','Buscar fornecedor…'],forma:['ffFormaDd','ffFormaSet','Todas','Buscar forma…']};
function finFDdHTML(k,chip){const [id,cb,todos,buscaPh]=FIN_F_DD[k];return mselHTML(id,{multi:true,todos,sel:finFLista(lancFiltro[k]),ops:finFOps(k),cb,buscaPh,tituloLista:FIN_F_ROT[k],...(chip?{rot:FIN_F_ROT[k]}:{})});}
/* Período nos filtros de Lançamentos: o mesmo período do navegador do topo (finDe/finAte/lancYM), com os atalhos e as duas datas; mudar num lugar muda no outro.
   lancFiltro.data (um dia só) continua existindo para o atalho "ver a nota de origem" e aparece aqui com o seu próprio limpar. */
function finFPerData(lado,v){if(!v||v<'2000-01-01')return;let {de,ate}=finRange();if(lado==='de'){de=v;if(ate<de)ate=de;}else{ate=v;if(ate<de)de=ate;}finPerPoe('livre',de,ate);viewFinanceiro();}
function finFPerHTML(){const r=finRange(),t=finPerTipo(),dia=lancFiltro.data;
  const dt=(lado,rot,v)=>`<label class="fin-f-dt"><span>${rot}</span><input type="date" class="input" data-ff-per="${lado}" value="${v}" aria-label="${lado==='de'?'Data inicial':'Data final'}" onchange="finFPerData('${lado}',this.value)"></label>`;
  return `<div class="fin-f-per">${mselHTML('ffPerDd',{ops:FIN_PER_OPS.filter(([k])=>k!=='outro'&&k!=='livre').map(([k,l])=>({k,label:l})),sel:t==='mes'?(curYM()===ymOf(hojeISO())?'mes':''):t,semTodos:true,semBusca:true,valor:finPerRotulo(),cb:'finPerEscolhe'})}
    <div class="fin-f-dts">${dt('de','De',r.de)}${dt('ate','Até',r.ate)}</div>${dia?`<button type="button" class="fin-f-dia" onclick="lancSetFiltro('data','');viewFinanceiro()" title="Voltar a mostrar o período inteiro">Só o dia ${fmtDataBR(dia)} ✕</button>`:''}</div>`;}
function finFiltrosCamposHTML(campos){const fl=lancFiltro;
  const txt=(k,ph)=>`<input class="input" data-ff="${k}" placeholder="${ph}" aria-label="${FIN_F_ROT[k]}" value="${esc(fl[k]||'')}" oninput="clearTimeout(window._ff_${k});window._ff_${k}=setTimeout(()=>lancSetFiltro('${k}',this.value),400)">`;
  const C={data:finFPerHTML,grupo:()=>finFDdHTML('grupo'),sub:()=>finFDdHTML('sub'),fornecedor:()=>finFDdHTML('fornecedor'),forma:()=>finFDdHTML('forma'),
    desc:()=>txt('desc','Qualquer descrição'),nf:()=>txt('nf','Número da nota')};
  return campos.map(k=>`<div class="fin-f" data-f="${k}"><span class="fin-f-l">${FIN_F_ROT[k]}</span>${C[k]()}</div>`).join('');}
/* o.lateral (padrão de página, #483): o botão Filtros abre a lateral direita (pgLatHTML, desenhada pela tela com o id finFiltrosPainel)
   em vez do painel embaixo da barra; o.principais são os filtros que ficam à vista na barra presa. O contador conta todos os campos (o.campos). */
function finBarraHTML(o){o=o||{};const campos=o.campos||FIN_F_CAMPOS;const n=finFiltroN(campos),lat=!!o.lateral,ab=lat?pgLatAberta():finFiltrosAberto;
  return `<div class="cp-barra fin-barra no-print${lat?' fin-barra-lat':''}" data-fixa="financeiro" data-campos="${campos.join(',')}">
    <div class="fin-barra-l">${o.busca||''}${o.principais||''}
      <button type="button" class="btn btn-ghost fin-filtros-bt${n?' tem':''}" id="finFiltrosBt" aria-expanded="${ab}" aria-controls="finFiltrosPainel"${lat?' data-pg-lat-bt':''} onclick="${lat?'pgLatAlterna()':'finFiltrosAlterna()'}" title="${lat?'Mostrar ou recolher os filtros avançados':'Mostrar ou recolher os filtros'}">${UX_SVG('<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>')}<span${lat?' data-pg-lat-txt':''}>${lat?pgLatBtTxt():'Filtros'}</span><span class="fin-filtros-n" id="finFiltrosN"${n?'':' hidden'}>${n||''}</span>${ICO_SETA}</button>
      <a class="gp-link fin-filtros-limpar" id="finFiltrosLimpar"${n?'':' hidden'} onclick="lancLimparFiltro()" title="Tira todos os filtros. O período e a pesquisa ficam">Limpar filtros ✕</a>
    </div>
    ${lat?'':`<div class="fin-filtros-painel" id="finFiltrosPainel" role="group" aria-label="Filtros"${ab?'':' hidden'}>${finFiltrosCamposHTML(campos)}</div>`}
  </div>`;}
/* filtros principais à vista na barra (lateral do #483): Categoria e Forma, como chips "Rótulo: valor" */
function finPrincipaisHTML(){return `<div class="fin-princ">${finFDdHTML('grupo',true)}${finFDdHTML('forma',true)}</div>`;}
function finFiltrosAlterna(){finFiltrosAberto=!finFiltrosAberto;try{localStorage.setItem('flow_fin_filtros',finFiltrosAberto?'1':'0');}catch(e){}
  const p=document.getElementById('finFiltrosPainel'),b=document.getElementById('finFiltrosBt');if(p)p.hidden=!finFiltrosAberto;if(b)b.setAttribute('aria-expanded',finFiltrosAberto?'true':'false');
  if(typeof thfAjusta==='function')thfAjusta();}
/* contador e "Limpar filtros" em dia quando a lista é refeita sem redesenhar a tela (Lançamentos Realizados) */
function finBarraSinc(){const b=document.querySelector('.fin-barra');if(!b)return;const n=finFiltroN((b.dataset.campos||'').split(',').filter(Boolean));
  const q=document.getElementById('finFiltrosN'),l=document.getElementById('finFiltrosLimpar'),bt=document.getElementById('finFiltrosBt');
  if(q){q.textContent=n||'';q.hidden=!n;}if(l)l.hidden=!n;if(bt)bt.classList.toggle('tem',!!n);}
/* Lançamentos Realizados e Fluxo de Caixa: a pesquisa da barra é o filtro de descrição (lancFiltro.desc), com o seu próprio limpar */
function finBuscaDescHTML(ph){const q=lancFiltro.desc||'';
  return `<div class="fin-busca no-print"><input class="input ux-busca" id="finBuscaDesc" data-ff="desc" placeholder="${esc(ph)}" aria-label="${esc(ph)}" value="${esc(q)}" autocomplete="off" enterkeyhint="search" oninput="finBuscaDescDigita(this.value)"><button type="button" class="fin-busca-x" id="finBuscaDescX" ${q?'':'hidden'} onclick="finBuscaDescLimpa()" title="Limpar só a pesquisa (os outros filtros ficam)" aria-label="Limpar a pesquisa">✕</button></div>`;}
function finBuscaDescDigita(v){const x=document.getElementById('finBuscaDescX');if(x)x.hidden=!v;clearTimeout(window._ff_desc);window._ff_desc=setTimeout(()=>lancSetFiltro('desc',v),350);}
function finBuscaDescLimpa(){clearTimeout(window._ff_desc);const i=document.getElementById('finBuscaDesc');if(i)i.value='';lancSetFiltro('desc','');
  const j=document.getElementById('finBuscaDesc'),x=document.getElementById('finBuscaDescX');if(x)x.hidden=true;if(j){try{j.focus();}catch(e){}}}
/* a barra antiga (uma fileira de campos soltos) virou a barra recolhível; o nome fica para quem ainda chama */
function finFiltroBarHTML(){return finBarraHTML({});}
/* período do Fluxo de Caixa no mesmo navegador das outras abas: ‹ [Próximos 90 dias ▾] ›. Antes eram um seletor, duas datas e quatro botões soltos.
   Sem período escolhido o Fluxo olha para a frente (fluxoJanela) e as setas trocam 30/60/90 dias; com período (finDe/finAte) elas andam como nas outras abas. */
const FLUXO_PER_OPS=[['j30','Próximos 30 dias'],['j60','Próximos 60 dias'],['j90','Próximos 90 dias'],['hoje','Hoje'],['semana','Esta semana'],['7','Últimos 7 dias'],['30','Últimos 30 dias'],['livre','Período personalizado']];
function fluxoPerSel(){if(!finRangeAtivo())return 'j'+fluxoJanela;const t=finPerTipo();return ['hoje','semana','30'].includes(t)?t:'livre';}
function fluxoPerEscolhe(k){if(/^j\d+$/.test(k)){fluxoJanela=parseInt(k.slice(1))||90;finLimparPeriodo();return;}
  if(k==='livre'){if(!finRangeAtivo()){finDe=hojeISO();finAte=diasSoma(finDe,fluxoJanela);}finPerK='';viewFinanceiro();return;}
  finAtalho(k);}
function fluxoPerMover(n){if(finRangeAtivo())return finPerMover(n);const js=[30,60,90];const i=Math.max(0,Math.min(2,Math.max(0,js.indexOf(fluxoJanela))+(n<0?-1:1)));fluxoJanela=js[i];viewFinanceiro();}
function fluxoPerHTML(){const rng=finRangeAtivo(),sel=fluxoPerSel();
  const seta=(n,dica,off)=>`<button type="button" class="icon-btn fin-nav-seta" ${off?'disabled':''} onclick="fluxoPerMover(${n})" title="${dica}" aria-label="${dica}">${n<0?'‹':'›'}</button>`;
  const dd=mselHTML('fxPerDd',{ops:FLUXO_PER_OPS.map(([k,l])=>({k,label:l})),sel,semTodos:true,semBusca:true,valor:rng?finPerRotulo():'Próximos '+fluxoJanela+' dias',cb:'fluxoPerEscolhe'});
  const livre=sel==='livre'?`<span class="fin-nav-livre"><input type="date" class="input" value="${finDe}" title="Data inicial" aria-label="Data inicial" onchange="finSetDe(this.value)"><span class="gp-mini">até</span><input type="date" class="input" value="${finAte}" title="Data final" aria-label="Data final" onchange="finSetAte(this.value)"></span>`:'';
  return `<div class="fin-per fin-nav no-print" data-per="${sel}">${seta(-1,rng?'Período anterior':'Olhar menos dias à frente',!rng&&fluxoJanela<=30)}${dd}${seta(1,rng?'Próximo período':'Olhar mais dias à frente',!rng&&fluxoJanela>=90)}${livre}</div>`;}
function liqDoPeriodo(tipo,de,ate,comSemData){const out=[];(DB.lancamentos||[]).forEach(l=>{if(!Array.isArray(l.liquidacoes)||!l.liquidacoes.length||foraDoCaixa(l))return;const ehRec=grupoTipo(l.grupo)==='receita';if((tipo==='receber')!==ehRec)return;
  l.liquidacoes.forEach((x,idx)=>{if(!x)return;
    if(!x.data){if(comSemData&&!x.pago)out.push({lanc:l,idx,liq:x,semData:true});return;}   // parcela pendente sem vencimento (#304): só quem pede (Contas a Pagar/Receber) a vê, como o Fluxo (#279)
    if(x.data>=de&&x.data<=ate)out.push({lanc:l,idx,liq:x});});});return out.sort((a,b)=>liqDataExib(a).localeCompare(liqDataExib(b)));}
/* data de exibição de uma parcela de liqDoPeriodo/liqDoMes: o vencimento; sem ele (#304), a data do lançamento, igual ao Fluxo (liqDe). Não grava nada */
function liqDataExib(x){return x.liq.data||(x.semData?(x.lanc.data||hojeISO()):'');}
function lancSetFiltro(k,v){lancFiltro[k]=v;lancRefreshTabela();}
function lancLimparFiltro(){lancFiltro={data:'',grupo:'',sub:'',desc:'',nf:'',fornecedor:'',forma:''};viewFinanceiro();}
/* nº da NF: compara só os dígitos, então "0001234", "1234" e "NF 1.234" são a mesma nota */
/* Número interno de nota: quando o cliente lança uma compra sem NF (ou com cupom fiscal), o Flow gera "INT-0007",
   sequencial por restaurante, só para agrupar os itens da mesma compra. É editável como qualquer NF.
   A chave de comparação leva o prefixo "i" para nunca colidir com uma NF real de mesmo número. */
const NF_INT_RE=/^\s*INT[-\s]?0*(\d+)\s*$/i;
function nfInterna(nf){return NF_INT_RE.test(''+(nf==null?'':nf));}
function nfKey(nf){const s=''+(nf==null?'':nf);const m=s.match(NF_INT_RE);if(m)return 'i'+m[1];return s.replace(/\D/g,'').replace(/^0+/,'');}
function nfProximaInterna(){DB.fin=DB.fin||{};let n=+DB.fin.seqNota||0;
  (DB.lancamentos||[]).forEach(l=>{const m=(''+(l.nfe||'')).match(NF_INT_RE);if(m)n=Math.max(n,+m[1]);});  // nunca repete um número já usado
  n++;DB.fin.seqNota=n;return 'INT-'+String(n).padStart(4,'0');}
/* numera as linhas de DESPESA sem NF: mesma data + mesmo fornecedor = mesma nota.
   Linha avulsa (aluguel, energia…) não recebe número; compra com vários itens, item vindo da IA ou de produto, sim. */
function lmNumerarSemNF(rows,numFixo){const grupos=new Map();
  rows.forEach(r=>{if((r.nf||'').trim())return;if(grupoTipo(r.grupo)==='receita')return;
    const k=(r.fornecedor||'').trim().toLowerCase()+'|'+(r.data||'');if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(r);});
  const gerados=[];
  grupos.forEach(arr=>{const ehNota=arr.length>1||arr.some(r=>r.fromIA||r.insumoId||r.grupo==='CMV');if(!ehNota&&!numFixo)return;
    const num=numFixo||nfProximaInterna();arr.forEach(r=>{r.nf=num;});if(!numFixo)gerados.push(num);});
  return gerados;}
function nfJaLancada(nf,fornecedor,ignoraId){const k=nfKey(nf);if(!k)return false;
  const f=(fornecedor||'').trim().toLowerCase();
  return (DB.lancamentos||[]).some(l=>l.id!==ignoraId&&nfKey(l.nfe)===k&&(!f||!(l.fornecedor||'').trim()||(l.fornecedor||'').trim().toLowerCase()===f));}
function curYM(){return lancYM||ymOf(hojeISO());}
function ymNow(){return ymOf(hojeISO());} // mês-calendário atual (AAAA-MM)
function ymMinus1(ym){let y=+ym.slice(0,4),m=+ym.slice(5,7)-1;if(m<1){m=12;y--;}return y+'-'+String(m).padStart(2,'0');}
function grupoTipo(g){const c=DB.categorias&&DB.categorias[g];return c?c.tipo:'despesa';}
function lancMes(ym){return (DB.lancamentos||[]).filter(l=>ymOf(l.data)===ym);}
/* ===================== COMPETÊNCIA × CAIXA =====================
   O lançamento tem DUAS dimensões de tempo:
     l.data        -> COMPETÊNCIA: quando o fato aconteceu. É o que o DRE lê.
     l.liquidacoes -> CAIXA: quando o dinheiro entra/sai. É o que o Fluxo lê.
   Sem liquidacoes o lançamento é à vista e o caixa cai na própria data, então
   todo o histórico anterior continua valendo sem migração.                      */
function diasSoma(iso,n){if(!iso)return iso;const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+(+n||0));
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function mesesSoma(iso,n){if(!iso)return iso;const d=new Date(iso+'T12:00:00');const dia=d.getDate();
  d.setDate(1);d.setMonth(d.getMonth()+(+n||0));
  const ult=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(dia,ult));  // 31/01 + 1 mês = 28/02
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
/* o que de fato pinga na conta: receita no cartão entra líquida da taxa */
function liqValor(l,v){if(grupoTipo(l.grupo)!=='receita')return v;
  const m=meioDoLanc(l);if(!m||!receitaEhBruta())return v;
  return +(v*(1-meioTaxa(m)/100)).toFixed(2);}
/* ===================== FISCAL × FINANCEIRO · pagamento definido depois da nota =====================
   DB.fin.sepFiscalFin liga a separação. Lançamento com pagtoPendente=true está no DRE (competência) mas fora do
   caixa até o financeiro definir forma e parcelas. Parcela (liquidação) pode ter juros, multa, desconto e obs:
   o que sai do caixa é liqCobr(x) = valor + juros + multa − desconto; o DRE continua lendo só o valor da nota.
   l.obs = observações da nota (fiscal) · l.obsPagto = observações do pagamento (financeiro).                    */
function sepAtivo(){return !!(DB&&DB.fin&&DB.fin.sepFiscalFin);}
function podeFinPagto(){return pode('fin_pagto');}
function podeFinNota(){return pode('fin_nota');}
function finSoLanc(){return !!MEMBRO_PERMS&&!pode('fin_completo');}   // membro restrito: Financeiro mostra só a aba Lançamentos (e o DRE, se a área DRE estiver liberada)
function finVeReceita(){return !finSoLanc();}   // receita é do financeiro completo e da gestão (pedido de cliente, 21/12/2026): o membro restrito vê só as despesas em Lançamentos
function finTabsPermitidas(tabs){if(!finSoLanc())return tabs;const ok=['lanc'];if(MEMBRO_PERMS.includes('dre'))ok.push('dre');return tabs.filter(t=>ok.includes(t[0]));}
/* abre o DRE de verdade: área DRE marcada, ou Financeiro com todas as abas (mesma regra de finTabsPermitidas) */
function podeAbrirDre(){return podeArea('dre')||(podeArea('financeiro')&&!finSoLanc());}
function finTabAjustar(){if(CUSTOS_FIXOS_ARQUIVADO&&finTab==='custosfixos')finTab='visao';
  if(finTab==='pend'&&!pendTabVisivel())finTab='pagar';   // sem fila e sem separar fiscal/financeiro a aba Notas Pendentes não existe   // endereço ou favorito antigo de Custos Fixos abre a Visão Geral
  if(!finSoLanc())return;const ok=finTabsPermitidas([['lanc'],['dre']]).map(t=>t[0]);if(!ok.includes(finTab))finTab='lanc';}
function liqCobr(x){return +((+x.valor||0)+(+x.juros||0)+(+x.multa||0)-(+x.desconto||0)).toFixed(2);}
function liqExtras(x){return !!(x&&((+x.juros||0)||(+x.multa||0)||(+x.desconto||0)));}
/* situação de pagamento de uma parcela (pago + data em que foi paga + conciliação com o banco): precisa sobreviver ao editar a nota */
function liqPagoDe(x){if(!x||!x.pago)return {pago:false};const o={pago:true};if(x.pagoEm)o.pagoEm=x.pagoEm;if(x.conc)o.conc=x.conc;return o;}
function liqExtrasDe(x){const o={};if(+x.juros)o.juros=+(+x.juros).toFixed(2);if(+x.multa)o.multa=+(+x.multa).toFixed(2);if(+x.desconto)o.desconto=+(+x.desconto).toFixed(2);if(x.obs)o.obs=(''+x.obs).trim();if(x.bol&&(x.bol.linha||(x.bol.anexos||[]).length))o.bol=x.bol;return o;}
function liqExtrasTxt(x){const p=[];if(+x.juros)p.push('juros '+fmtBRL(x.juros));if(+x.multa)p.push('multa '+fmtBRL(x.multa));if(+x.desconto)p.push('desconto '+fmtBRL(x.desconto));return p.join(' · ');}
function pagtoPendentes(){const map=new Map();(DB.lancamentos||[]).forEach(l=>{if(!l||!l.pagtoPendente||l.autoTaxa)return;
    const k=nfKey(l.nfe)?('nf|'+nfKey(l.nfe)+'|'+(l.fornecedor||'').trim().toLowerCase()):('id|'+l.id);
    let g=map.get(k);if(!g){g={key:k,nome:liqNome(l),data:l.data,valor:0,ids:[],itens:[],obs:l.obs||'',cats:new Set()};map.set(k,g);}
    g.valor=+(g.valor+(+l.valor||0)).toFixed(2);g.ids.push(l.id);g.itens.push(l);if(l.data&&l.data<g.data)g.data=l.data;g.cats.add(l.grupo||'');if(!g.obs&&l.obs)g.obs=l.obs;});
  return Array.from(map.values()).map(g=>{g.cat=[...g.cats].filter(Boolean).join(', ');g.dias=Math.max(0,Math.round((new Date(hojeISO()+'T12:00:00')-new Date(g.data+'T12:00:00'))/86400000)||0);return g;}).sort((a,b)=>(a.data||'').localeCompare(b.data||''));}
function pagtoNavBadge(){navSubAtualiza();}   // o número fica no subitem Contas a Pagar do menu (navContadores, #135)
/* aviso curto das notas aguardando definição de pagamento, na Visão Geral e em Contas a Pagar. Vai para a região de avisos
   (não entra na tela, para não empurrar os indicadores nem a tabela) e "Ver notas pendentes" é a ação dele. Ignorar lembra
   neste aparelho enquanto a fila for a mesma (mudou a quantidade ou o total, avisa de novo); o número continua na aba e no menu.
   A fila em si mora na aba Notas Pendentes (finPendentes), que só existe para quem separa fiscal e financeiro ou tem nota na fila */
function pagtoPendAviso(){const pend=pagtoPendentes();if(!pend.length){avisoFechar('avPagtoPend');return '';}
  const tot=pend.reduce((s,g)=>s+g.valor,0),velhas=pend.filter(g=>g.dias>2).length;
  return avisoDaTela({id:'avPagtoPend',classe:'pend-linha',tipo:'atencao',fixo:true,
    titulo:`${pend.length} nota${pend.length>1?'s':''} aguardando definição de pagamento · ${fmtBRL(tot)}`,
    texto:(podeFinPagto()?'Defina forma, boletos e vencimentos para entrarem no fluxo de caixa.':'O financeiro ainda vai definir forma e vencimentos.')+(velhas?' '+velhas+' há mais de 2 dias.':''),
    acoes:[{rotulo:'Ver notas pendentes',primaria:true,fn:()=>{finTab='pend';viewFinanceiro();}}],
    ignorar:'aparelho',chave:'pagto:'+((typeof ORG!=='undefined'&&ORG&&ORG.id)||'local')+':'+pend.length+':'+tot.toFixed(2),
    vale:()=>current==='financeiro'&&(finTab==='pagar'||finTab==='visao')&&pagtoPendentes().length>0});}
/* ===== Aba Notas Pendentes (pedido de cliente, 17/12/2026) =====
   A fila "aguardando definição de pagamento" ocupava o topo do Contas a Pagar; agora tem aba própria, com contador.
   Nada muda nas regras: a nota pendente segue no DRE pela data dela e fora do Fluxo/Contas a Pagar até o financeiro definir
   forma e vencimentos (pagtoDefinirModal → pagtoSalvar); definido a prazo, as parcelas aparecem em Contas a Pagar. */
function pendTabVisivel(){return !!((DB.fin||{}).sepFiscalFin)||(DB.lancamentos||[]).some(l=>l&&l.pagtoPendente&&!l.autoTaxa);}
/* observação longa vem recolhida, com o texto inteiro a um clique */
function obsRecolhidaHTML(t,lim){t=(''+(t==null?'':t)).trim();lim=lim||90;if(!t)return '';
  if(t.length<=lim)return `<span class="obs-rec">📝 ${esc(t)}</span>`;
  const c=t.slice(0,lim).replace(/\s+\S*$/,'')||t.slice(0,lim);
  return `<span class="obs-rec"><span class="obs-c">📝 ${esc(c)}… <a class="gp-link" onclick="obsAlterna(this,true)">ver tudo</a></span><span class="obs-f" hidden>📝 ${esc(t)} <a class="gp-link" onclick="obsAlterna(this,false)">recolher</a></span></span>`;}
function obsAlterna(a,abre){const r=a&&a.closest?a.closest('.obs-rec'):null;if(!r)return;const c=r.querySelector('.obs-c'),f=r.querySelector('.obs-f');if(c)c.hidden=!!abre;if(f)f.hidden=!abre;}
function pendFiltradas(){const q=(finBuscaQ.pend||'').trim();const todas=pagtoPendentes();return {todas,pend:q?todas.filter(g=>buscaOk(buscaAlvoPend(g),q)):todas,q};}
function pendKpisHTML(){const {todas,pend,q}=pendFiltradas();const tot=pend.reduce((s,g)=>s+g.valor,0),velhas=pend.filter(g=>g.dias>2).length;
  return finIndItensHTML([{rot:'Notas pendentes',val:pend.length,sub:q?'de '+todas.length+' · pela pesquisa':'aguardando definição'},{rot:'Valor total',val:fmtBRL(tot),sub:'fora do Fluxo até definir'},{rot:'Há mais de 2 dias',val:velhas,cor:velhas?'var(--red)':'var(--green)',sub:velhas?'defina primeiro':'nenhuma atrasada'}]);}
function pendCorpoHTML(){const {todas,pend,q}=pendFiltradas();const tot=pend.reduce((s,g)=>s+g.valor,0),velhas=pend.filter(g=>g.dias>2).length;const podeDef=podeFinPagto(),mob=ehMobile();
  if(!todas.length)return `<div class="pend-vazio">Nenhuma nota aguardando definição de pagamento. Quando o fiscal lançar uma nota e deixar o pagamento para o financeiro, ela aparece aqui.</div>`;
  const idade=g=>g.dias===0?'hoje':g.dias===1?'ontem':'há '+g.dias+' dias';
  const acao=g=>podeDef?`<button class="btn btn-primary btn-sm" onclick="pagtoDefinirModal('${g.ids.join(',')}')">Definir pagamento</button>`:`<span class="tag tag-gray">aguardando o financeiro</span>`;
  const linha=g=>{const obs=obsRecolhidaHTML(g.obs,mob?70:90),mini=(g.itens.length>1?g.itens.length+' itens · ':'')+esc(g.cat);
    if(mob)return `<div class="pend-linha-m" style="padding:11px 0;border-bottom:1px solid var(--line);${g.dias>2?'background:var(--red-bg);margin:0 -8px;padding-left:8px;padding-right:8px':''}">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline"><div style="min-width:0;font-size:13.5px;font-weight:600;color:var(--navy);overflow-wrap:anywhere">${esc(g.nome)}</div><div style="font-size:14px;font-weight:700;white-space:nowrap">${fmtBRL(g.valor)}</div></div>
        <div class="gp-mini" style="margin-top:4px;line-height:1.6">${fmtDataBR(g.data)} · <span style="${g.dias>2?'color:var(--red);font-weight:600':''}">${idade(g)}</span>${mini?' · '+mini:''}</div>
        ${obs?`<div class="gp-mini" style="margin-top:4px;line-height:1.5;overflow-wrap:anywhere">${obs}</div>`:''}
        <div style="margin-top:8px">${acao(g)}</div></div>`;
    return `<div class="comp-row" style="grid-template-columns:1.6fr 104px 118px 1.3fr 150px;align-items:center;${g.dias>2?'background:var(--red-bg)':''}">
      <div style="min-width:0;font-size:12.5px" title="${esc(g.nome)}"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--navy);font-weight:600">${esc(g.nome)}</span><span class="gp-mini" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${mini}</span></div>
      <div style="font-size:12.5px">${fmtDataBR(g.data)}<div class="gp-mini" style="${g.dias>2?'color:var(--red);font-weight:600':''}">${idade(g)}</div></div>
      <div style="font-size:12.5px;font-weight:600">${fmtBRL(g.valor)}</div>
      <div class="gp-mini" style="min-width:0;line-height:1.5;overflow-wrap:anywhere">${obs}</div>
      <div>${acao(g)}</div>
    </div>`;};
  const cab=mob?'':`<div class="comp-row pend-cab" style="grid-template-columns:1.6fr 104px 118px 1.3fr 150px;font-size:10.5px;letter-spacing:.4px;text-transform:uppercase;color:var(--soft);font-weight:700"><div>Nota</div><div>Data da nota</div><div>Valor</div><div>Observação</div><div></div></div>`;
  return `${finBuscaInfoHTML('pend',pend.length,'')}${pend.length?cab+pend.map(linha).join(''):''}`;}
function finPendentes(){const podeDef=podeFinPagto();
  return `${finIndHTML(pendKpisHTML(),{id:'pendKpis'})}<div class="card card-pad fin-tela" style="max-width:1220px">
    <div class="section-head" style="flex-wrap:wrap;gap:10px"><div><div class="ttl">Notas Pendentes</div><div class="desc">Notas já lançadas (estão no DRE pela data da nota) que aguardam ${podeDef?'você definir':'o financeiro definir'} forma, boletos e vencimentos. Só depois disso entram no Fluxo de Caixa e, quando são a prazo, em Contas a Pagar.</div></div></div>
    <div class="cp-barra fin-barra no-print"><div class="fin-barra-l">${finBuscaHTML('pend',ehMobile()?'Pesquisar nota, valor, data…':'Pesquisar por fornecedor, nota, valor, data, categoria…')}</div></div>
    <div id="pendCorpo">${pendCorpoHTML()}</div>
  </div>`;}
let lmParcPagto=null;   // {ids} quando o modal de parcelas está definindo o pagamento de uma nota já lançada
function pagtoDefinirModal(ids){if(!podeFinPagto())return toast('Só quem tem a permissão "definir pagamentos" pode fazer isso');
  const itens=(''+ids).split(',').map(id=>(DB.lancamentos||[]).find(x=>x.id===id)).filter(Boolean);if(!itens.length)return;
  const total=+itens.reduce((s,l)=>s+(+l.valor||0),0).toFixed(2);const ref=itens[0];
  let atual=null;const c=fornCond(ref.fornecedor);if(c)atual=lmGerarLista(total,ref.data||hojeISO(),c.n,c.iv);
  lancDraft=itens.map(l=>Object.assign(lmBlank(),{_id:l.id,data:l.data,grupo:l.grupo,sub:l.sub||'',desc:l.descricao||'',nf:l.nfe||'',fornecedor:l.fornecedor||'',vun:+l.valor||0,qtd:1,forma:l.forma||'',parcelasLista:[]}));
  lmNotaRow={data:ref.data||hojeISO(),desc:liqNome(ref)+(itens.length>1?' · '+itens.length+' itens':''),nf:'',fornecedor:'',qtd:1,vun:total,parcelasLista:atual||[],forma:ref.forma||'',obsPagto:ref.obsPagto||'',obs:ref.obs||''};
  lmParcPagto={ids:itens.map(l=>l.id)};lmParcRender(-1);}
function pagtoSalvar(lista){const d=lmParcPagto;if(!d)return;const r=lmNotaRow;
  const itens=d.ids.map(id=>(DB.lancamentos||[]).find(x=>x.id===id)).filter(Boolean);
  lancDraft=itens.map(l=>Object.assign(lmBlank(),{_id:l.id,vun:+l.valor||0,qtd:1}));lmNotaAplicarParcelas(lista);
  itens.forEach((l,k)=>{const row=lancDraft[k];l.forma=r.forma||'';if((r.obsPagto||'').trim())l.obsPagto=r.obsPagto.trim();else delete l.obsPagto;delete l.pagtoPendente;l.pagtoDefinidoEm=hojeISO();l.pagtoPor=quemSou();
    if(row.parcelasLista&&row.parcelasLista.length)l.liquidacoes=row.parcelasLista.map(x=>Object.assign({data:x.data,valor:+x.valor||0,pago:false},liqExtrasDe(x)));else delete l.liquidacoes;});
  lmParcPagto=null;lmNotaRow=null;lancDraft=[];save();closeModal();finRedesenhar();/* #406: fica na tela de onde abriu (ex.: Histórico de compras); só redesenha o Financeiro quando a tela é o Financeiro */pagtoNavBadge();toast('Pagamento definido: '+(lista.length?lista.length+'x. As parcelas já estão em Contas a Pagar':'à vista'));}
/* X do Parcelamento = desistir: devolve as parcelas como estavam ao abrir e volta à nota, sem conferir soma nem data (só o Concluir confere) */
let lmParcSnap=null;
function lmParcCopia(L){return (L||[]).map(p=>Object.assign({},p,p&&p.bol?{bol:Object.assign({},p.bol,{anexos:(p.bol.anexos||[]).slice()})}:{}));}
function lmParcGuardar(i){const r=lmRow(i);lmParcSnap=r?{i,lista:lmParcCopia(r.parcelasLista),parcelas:r.parcelas,auto:!!r._bolAuto}:null;}
function lmParcCancelar(i){if(lmParcPagto){lmParcPagto=null;lmNotaRow=null;lancDraft=[];lmParcSnap=null;closeModal();return;}
  if(i<0)lmNotaRow=null;   // a nota inteira é uma linha virtual: nada foi aplicado aos itens ainda
  else{const r=lmRow(i),s=lmParcSnap;if(r&&s&&s.i===i){r.parcelasLista=s.lista;r.parcelas=s.parcelas;if(s.auto)r._bolAuto=true;else delete r._bolAuto;}}
  lmParcSnap=null;lancarModal(true);}
function prmSepSet(v){DB.fin=DB.fin||{};DB.fin.sepFiscalFin=!!v;save();viewFinanceiro();toast(v?'Fiscal e financeiro separados: a nota pode ser lançada sem pagamento':'Uma pessoa lança nota e pagamento juntos');}
function prmSepHTML(){const on=sepAtivo();return `<div class="card card-pad" style="max-width:820px;margin-top:14px">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Quem define o pagamento</div><div class="desc">Para restaurantes com uma pessoa no fiscal e outra no financeiro.</div></div></div>
    <label style="display:flex;gap:12px;align-items:flex-start;cursor:pointer"><input type="checkbox" ${on?'checked':''} onchange="prmSepSet(this.checked)" style="width:18px;height:18px;margin-top:2px;accent-color:var(--navy)"><div><div style="font-weight:600;font-size:13.5px">Separar fiscal e financeiro</div><div style="font-size:12.5px;color:var(--muted);margin-top:2px">Ligado: quem lança a nota pode deixar o pagamento para depois. A nota entra no DRE na hora e fica em <b>Contas a Pagar › Notas aguardando definição de pagamento</b> até o financeiro informar forma, boletos e vencimentos. Desligado (padrão): tudo no mesmo lançamento, como sempre.</div>
      <div style="font-size:12px;color:var(--soft);margin-top:6px">As permissões ficam em Equipe: "Financeiro: lançar notas (fiscal)" e "Financeiro: definir pagamentos (financeiro)". Perfis prontos: Fiscal e Financeiro.</div></div></label></div>`;}
/* liquidações de um lançamento; sem elas, uma só, à vista */
function liqDe(l){if(!l||l.pagtoPendente||foraDoCaixa(l))return [];const src=(l&&Array.isArray(l.liquidacoes))?l.liquidacoes:[];
  const arr=[];src.forEach((x,idx)=>{if(!x)return;const b=x.pago?baixaDe(l.id,idx):null;
    if(x.data)arr.push({data:(b&&b.data)||x.data,venc:x.data,valor:liqCobr(x),base:+x.valor||0,extras:liqExtras(x),obs:x.obs||'',pago:!!x.pago,idx,lanc:l});
    /* parcela sem vencimento (#279): não some e não vira paga. Fica pendente na data do lançamento, marcada semData, para o Fluxo avisar */
    else arr.push({data:(b&&b.data)||l.data||hojeISO(),venc:'',semData:true,valor:liqCobr(x),base:+x.valor||0,extras:liqExtras(x),obs:x.obs||'',pago:!!x.pago,idx,lanc:l});});
  if(arr.length)return arr;
  return [{data:(l.fromConta&&l.caixaEm)||l.data,valor:liqValor(l,+l.valor||0),pago:true,idx:null,lanc:l}];}   // à vista: já liquidado (espelho de conta: na data do pagamento, #25)
/* Parcelas em aberto viram Contas a Pagar/Receber. Elas JA estao no DRE
   (o lancamento entrou na data do fato), entao marcar como pago/recebido
   NAO cria lancamento nenhum: so registra que o dinheiro se moveu.        */
function liqDoMes(tipo,ym){ // tipo: 'pagar' | 'receber'
  const out=[];
  (DB.lancamentos||[]).forEach(l=>{
    if(!Array.isArray(l.liquidacoes)||!l.liquidacoes.length||foraDoCaixa(l))return;      // à vista nao vira conta; permuta, bonificação e troca também não
    const ehRec=grupoTipo(l.grupo)==='receita';
    if((tipo==='receber')!==ehRec)return;
    l.liquidacoes.forEach((x,idx)=>{if(!x)return;
      if(!x.data){if(!x.pago)out.push({lanc:l,idx,liq:x,semData:true});return;}   // parcela pendente sem vencimento (#304): aparece sempre, como no Fluxo (#279)
      if(ymOf(x.data)===ym)out.push({lanc:l,idx,liq:x});});});           // só o mês escolhido
  return out.sort((a,b)=>liqDataExib(a).localeCompare(liqDataExib(b)));}
/* quantas parcelas ficaram para tras sem baixa (aparecem no mes delas, nao aqui). Atrasada = venceu antes de hoje: com um período futuro
   na tela, a parcela que vence entre hoje e o começo dele ainda não está em atraso. */
function liqAtrasoCorte(ym){const ini=(ym||'').length>7?ym:ym+'-01',h=hojeISO();return ini<h?ini:h;}
function liqAtrasadasAntes(tipo,ym){const ini=liqAtrasoCorte(ym);let n=0,v=0;
  (DB.lancamentos||[]).forEach(l=>{if(!Array.isArray(l.liquidacoes))return;
    const ehRec=grupoTipo(l.grupo)==='receita';if((tipo==='receber')!==ehRec)return;
    l.liquidacoes.forEach(x=>{if(x&&x.data&&!x.pago&&x.data<ini){n++;v+=liqCobr(x);}});});
  return {n,v};}
/* #464: ação dos avisos de atraso. Abre Contas a Pagar (ou a Receber) num período que começa na parcela em aberto mais antiga
   e vai até o fim do período atual (no mínimo hoje), para a pessoa dar baixa sem ter de voltar mês a mês. */
function finVerAtrasadas(tipo){const h=hojeISO();let de='';
  (DB.lancamentos||[]).forEach(l=>{if(!Array.isArray(l.liquidacoes))return;if((tipo==='receber')!==(grupoTipo(l.grupo)==='receita'))return;
    l.liquidacoes.forEach(x=>{if(x&&x.data&&!x.pago&&x.data<h&&(!de||x.data<de))de=x.data;});});
  if(de){const fim=finRange().ate;finDe=de;finAte=fim>h?fim:h;finPerK='';finPerAberto='';}
  finTab=tipo==='receber'?'receber':'pagar';viewFinanceiro();}
function liqNome(l){const f=(l.fornecedor||'').trim(),nf=(l.nfe||'').trim();
  if(f&&nf)return f+' · NF '+nf;if(f)return f+(l.descricao?' · '+l.descricao:'');return (l.descricao||'(sem descrição)')+(nf?' · NF '+nf:'');}
/* parcelas dos itens de uma mesma nota (NF + fornecedor + vencimento + nº da parcela) viram UMA linha no Contas a Pagar */
function liqAgrupar(parc){const map=new Map();
  parc.forEach(x=>{const l=x.lanc;const mr=grupoTipo(l.grupo)==='receita'?meioDoLanc(l):null;const rec=mr&&meioRegra(mr)!=='prazo';
    const dx=liqDataExib(x),sd=x.semData?'|sd':'';const k=rec?('rec|'+mr.id+'|'+dx+sd):nfKey(l.nfe)?('nf|'+nfKey(l.nfe)+'|'+(l.fornecedor||'').trim().toLowerCase()+'|'+dx+'|'+x.idx+sd):('id|'+l.id+'|'+x.idx);
    let g=map.get(k);if(!g){g={key:k,nome:rec?mr.nome:liqNome(l),data:dx,semData:!!x.semData,idx:rec?0:x.idx,n:rec?1:(l.liquidacoes||[]).length,valor:0,base:0,extras:false,obs:'',pago:true,ids:[],itens:[],cats:new Set(),vendas:!!rec};map.set(k,g);}
    g.valor=+(g.valor+liqCobr(x.liq)).toFixed(2);g.base=+(g.base+(+x.liq.valor||0)).toFixed(2);g.extras=g.extras||liqExtras(x.liq);if(!g.obs)g.obs=x.liq.obs||l.obsPagto||'';g.pago=g.pago&&!!x.liq.pago;g.ids.push(l.id);g.itens.push(x);g.cats.add((l.grupo||'')+(l.sub?' · '+l.sub:''));});
  return Array.from(map.values()).map(g=>{g.cat=g.cats.size===1?[...g.cats][0]:[...new Set(g.itens.map(x=>x.lanc.grupo||''))].join(', ');return g;}).sort((a,b)=>(a.data||'').localeCompare(b.data||''));}
/* ===== BOLETOS (12/11/2026) · leitura da linha digitável e do código de barras, sem IA e sem serviço externo =====
   Boleto de cobrança: 47 dígitos na linha digitável, 44 no código de barras (banco, moeda, DV, fator de vencimento, valor, campo livre).
   Arrecadação (luz, água, telefone, guias): 48 dígitos na linha, 44 no código (começa com 8).
   O código de barras é sempre Intercalado 2 de 5 com 44 dígitos; a linha digitável é o mesmo dado com dígitos de conferência. */
const BOL_BANCOS={'001':'Banco do Brasil','003':'Banco da Amazônia','004':'Banco do Nordeste','021':'Banestes','033':'Santander','041':'Banrisul','047':'Banese','070':'BRB','077':'Inter','084':'Uniprime','085':'Ailos','097':'Credisis','099':'Uniprime Central','104':'Caixa','133':'Cresol','136':'Unicred','197':'Stone','208':'BTG Pactual','212':'Original','218':'BS2','237':'Bradesco','246':'ABC Brasil','260':'Nubank','274':'BMP','290':'PagBank','318':'BMG','323':'Mercado Pago','336':'C6 Bank','341':'Itaú','364':'Efí','380':'PicPay','389':'Mercantil','403':'Cora','422':'Safra','461':'Asaas','529':'Pinbank','536':'Neon','633':'Rendimento','637':'Sofisa','655':'Votorantim','707':'Daycoval','741':'Ribeirão Preto','743':'Semear','745':'Citibank','748':'Sicredi','756':'Sicoob'};
const BOL_SEGMENTOS={'1':'Prefeitura','2':'Saneamento','3':'Energia ou gás','4':'Telecomunicações','5':'Órgão governamental','6':'Carnê ou convênio','7':'Multa de trânsito','9':'Convênio bancário'};
function bolDig(s){return String(s==null?'':s).replace(/\D/g,'');}
function bolMod10(n){let s=0,m=2;for(let i=n.length-1;i>=0;i--){let p=(+n[i])*m;if(p>9)p=Math.floor(p/10)+(p%10);s+=p;m=m===2?1:2;}return (10-(s%10))%10;}
function bolMod11Banco(n){let s=0,p=2;for(let i=n.length-1;i>=0;i--){s+=(+n[i])*p;p=p===9?2:p+1;}const r=11-(s%11);return (r===0||r===10||r===11)?1:r;}
function bolMod11Arrec(n){let s=0,p=2;for(let i=n.length-1;i>=0;i--){s+=(+n[i])*p;p=p===9?2:p+1;}const r=s%11;return r<2?0:(r===10?1:11-r);}
function bolISO(d){return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');}
// fator de vencimento: dias desde 07/10/1997. Em 22/02/2025 o fator voltou de 9999 para 1000, então o mesmo número vale para duas datas: fica a mais perto de hoje.
function bolVencDoFator(f,hoje){f=+f||0;if(f<1000)return '';const base=Date.UTC(1997,9,7),dia=86400000;const ref=hoje?Date.parse(hoje+'T00:00:00Z'):Date.now();
  const a=base+f*dia,b=a+9000*dia;return bolISO(new Date(Math.abs(b-ref)<Math.abs(a-ref)?b:a));}
function bolCodParaLinha(c){if(c[0]==='8'){const m=(c[2]==='6'||c[2]==='7')?bolMod10:bolMod11Arrec;let o='';for(let i=0;i<44;i+=11){const b=c.slice(i,i+11);o+=b+m(b);}return o;}
  const c1=c.slice(0,4)+c.slice(19,24),c2=c.slice(24,34),c3=c.slice(34,44);return c1+bolMod10(c1)+c2+bolMod10(c2)+c3+bolMod10(c3)+c[4]+c.slice(5,19);}
function bolLinhaParaCod(l){if(l.length===48)return l.slice(0,11)+l.slice(12,23)+l.slice(24,35)+l.slice(36,47);
  return l.slice(0,4)+l[32]+l.slice(33,47)+l.slice(4,9)+l.slice(10,20)+l.slice(21,31);}
/* Lê o que foi colado, digitado ou veio do leitor. Devolve {ok, tipo:'banco'|'arrecadacao', cod(44), linha(47|48), banco, emissor, valor, venc, erro}. */
function bolLer(txt,hoje){const d=bolDig(txt);const r={ok:false,entrada:d,erro:''};
  if(!d){r.erro='vazio';return r;}
  let cod='',linha='';
  if(d.length===44){cod=d;linha=bolCodParaLinha(d);}
  else if(d.length===47&&d[0]!=='8'){linha=d;cod=bolLinhaParaCod(d);}
  else if(d.length===48&&d[0]==='8'){linha=d;cod=bolLinhaParaCod(d);}
  else{r.erro=d.length<44?('faltam dígitos: '+d.length+' de '+(d[0]==='8'?48:47)):('quantidade de dígitos inesperada: '+d.length);return r;}
  r.cod=cod;r.linha=linha;
  if(cod[0]==='8'){r.tipo='arrecadacao';const m=(cod[2]==='6'||cod[2]==='7')?bolMod10:bolMod11Arrec;
    if(!/[6-9]/.test(cod[2])){r.erro='código de arrecadação com identificador inválido';return r;}
    if(m(cod.slice(0,3)+cod.slice(4))!==+cod[3]){r.erro='dígito verificador geral não confere';return r;}
    if(d.length===48){for(let i=0;i<4;i++){const b=d.slice(i*12,i*12+11);if(m(b)!==+d[i*12+11]){r.erro='dígito verificador do '+(i+1)+'º bloco não confere';return r;}}}
    r.emissor=BOL_SEGMENTOS[cod[1]]||'Arrecadação';r.banco='';r.valor=(cod[2]==='6'||cod[2]==='8')?(+cod.slice(4,15))/100:0;r.venc='';r.ok=true;return r;}
  r.tipo='banco';
  if(bolMod11Banco(cod.slice(0,4)+cod.slice(5))!==+cod[4]){r.erro='dígito verificador geral não confere';return r;}
  if(d.length===47){const cs=[[d.slice(0,9),d[9]],[d.slice(10,20),d[20]],[d.slice(21,31),d[31]]];for(let i=0;i<3;i++)if(bolMod10(cs[i][0])!==+cs[i][1]){r.erro='dígito verificador do '+(i+1)+'º campo não confere';return r;}}
  r.banco=cod.slice(0,3);r.emissor=BOL_BANCOS[r.banco]||('Banco '+r.banco);r.valor=(+cod.slice(9,19))/100;r.venc=bolVencDoFator(cod.slice(5,9),hoje);r.ok=true;return r;}
function bolLinhaFmt(l){l=bolDig(l);if(l.length===47)return l.slice(0,5)+'.'+l.slice(5,10)+' '+l.slice(10,15)+'.'+l.slice(15,21)+' '+l.slice(21,26)+'.'+l.slice(26,32)+' '+l[32]+' '+l.slice(33);
  if(l.length===48)return [0,1,2,3].map(i=>l.slice(i*12,i*12+11)+'-'+l[i*12+11]).join(' ');return l;}
/* Procura uma linha digitável ou código de barras válido dentro de um texto qualquer (PDF, e-mail, leitura com ruído). */
function bolAcharNoTexto(txt,hoje){const t=String(txt||'');const vistos=new Set();const tenta=s=>{const d=bolDig(s);if(vistos.has(d))return null;vistos.add(d);const r=bolLer(d,hoje);return r.ok?r:null;};
  const pads=[/\d{5}[.\s]?\d{5}\s*\d{5}[.\s]?\d{6}\s*\d{5}[.\s]?\d{6}\s*\d\s*\d{14}/g,/(?:8\d{10}[\s.-]*\d[\s.-]*)(?:\d{11}[\s.-]*\d[\s.-]*){3}/g,/\b\d{44}\b/g,/\b\d{47,48}\b/g];
  for(const p of pads){const ms=t.match(p)||[];for(const m of ms){const r=tenta(m);if(r)return r;}}
  // último recurso: janelas de 47 e 48 dígitos sobre todos os dígitos de cada linha do texto
  for(const ln of t.split(/\n/)){const d=bolDig(ln);for(const n of [47,48,44])for(let i=0;i+n<=d.length&&i<60;i++){const r=tenta(d.slice(i,i+n));if(r)return r;}}
  return null;}
/* Código de barras Intercalado 2 de 5 em SVG. mod = largura do módulo estreito em px; barras largas = 3 módulos. */
const BOL_ITF=['nnwwn','wnnnw','nwnnw','wwnnn','nnwnw','wnwnn','nwwnn','nnnww','wnnwn','nwnwn'];
function bolITFModulos(cod){const seq=[1,1,1,1];for(let i=0;i<cod.length;i+=2){const a=BOL_ITF[+cod[i]],b=BOL_ITF[+cod[i+1]];for(let k=0;k<5;k++){seq.push(a[k]==='w'?3:1);seq.push(b[k]==='w'?3:1);}}seq.push(3,1,1);return seq;}   // alterna barra, espaço, barra…
function bolITFSvg(cod,mod,alt,fluido){cod=bolDig(cod);if(cod.length%2)return '';mod=mod||2;alt=alt||80;const seq=bolITFModulos(cod);const q=10;let x=q*mod,rs='';
  seq.forEach((w,i)=>{if(i%2===0)rs+=`<rect x="${x}" y="0" width="${w*mod}" height="${alt}"/>`;x+=w*mod;});const W=x+q*mod;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${alt}" ${fluido?'preserveAspectRatio="none" style="background:#fff;display:block;width:100%;height:'+alt+'px"':'width="'+W+'" height="'+alt+'" shape-rendering="crispEdges" style="background:#fff;display:block;max-width:none"'}><rect x="0" y="0" width="${W}" height="${alt}" fill="#fff"/><g fill="#000">${rs}</g></svg>`;}
/* ----- Boleto e anexos por parcela (12/11/2026) -----
   Dados: DB.boletos = { id: {id, k (nota), ids (lançamentos), idx (parcela) | conta (id da conta avulsa), linha, cod, anexos:[{id,tipo,path,nome,mime,tam,em,por}], em, por} }.
   Fica fora de l.liquidacoes de propósito: as parcelas são refeitas a cada edição da nota e o vínculo se perderia.
   Arquivos: Supabase Storage, bucket privado "anexos", caminho <org>/<ano>/<arquivo>. O banco guarda só o caminho. */
const BOL_BUCKET='anexos', BOL_MAX_PDF=5*1024*1024, BOL_GUARDA_DIAS=730,   // limpeza automática: Edge Function anexos-limpar, 2 anos depois do pagamento
   BOL_LIB_DET='https://cdn.jsdelivr.net/npm/barcode-detector@3.2.3/dist/iife/ponyfill.js', BOL_LIB_PDF='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
let BOL_ALVO=null, BOL_CAM=null;
function bolMapa(){if(!DB.boletos||typeof DB.boletos!=='object'||Array.isArray(DB.boletos))DB.boletos={};return DB.boletos;}
function bolPode(){return podeFinPagto()||podeFinNota();}
function bolNuvem(){return !!(typeof CLOUD!=='undefined'&&CLOUD&&typeof sb!=='undefined'&&sb&&ORG&&ORG.id);}
function bolChaveG(g){const l=g.itens[0].lanc;return nfKey(l.nfe)?'nf|'+nfKey(l.nfe)+'|'+(l.fornecedor||'').trim().toLowerCase():'id|'+l.id;}
function bolDeG(g){if(!g||g.vendas||!DB.boletos)return null;const k=bolChaveG(g),ids=new Set(g.ids);let ach=null;
  for(const r of Object.values(DB.boletos)){if(!r||r.conta||(+r.idx||0)!==g.idx)continue;if(r.k===k)return r;if(!ach&&(r.ids||[]).some(id=>ids.has(id)))ach=r;}return ach;}
function bolDeConta(id){return (id&&DB.boletos)?(Object.values(DB.boletos).find(r=>r&&r.conta===id)||null):null;}
function bolAlvoG(){const a=BOL_ALVO;return (a&&a.tipo==='g')?((window._liqG||[]).find(x=>x.key===a.key)||null):null;}
function bolAlvoConta(){const a=BOL_ALVO;return (a&&a.tipo==='conta')?(((DB.fin||{})[a.chave]||[]).find(x=>x&&x.id===a.id)||null):null;}
function bolAlvoRasc(){const a=BOL_ALVO;return (a&&a.tipo==='rasc')?((((typeof lmRow==='function'?lmRow(a.i):null)||{}).parcelasLista||[])[a.k]||null):null;}
function bolAlvoRec(criar){const a=BOL_ALVO;if(!a)return null;if(a.tipo==='rasc'){const x=bolAlvoRasc();if(!x)return null;if(!x.bol&&criar)x.bol={anexos:[]};return x.bol||null;}const m=bolMapa();let r=null;
  if(a.tipo==='g'){const g=bolAlvoG();if(!g)return null;r=bolDeG(g);if(!r&&criar){r={id:uid(),idx:g.idx,anexos:[]};m[r.id]=r;}if(r&&criar){r.k=bolChaveG(g);r.ids=[...new Set(g.ids)];}}
  else{const c=bolAlvoConta();if(!c)return null;r=bolDeConta(c.id);if(!r&&criar){r={id:uid(),conta:c.id,anexos:[]};m[r.id]=r;}}
  return r;}
function bolAlvoInfo(){const a=BOL_ALVO;if(!a)return null;if(a.tipo==='rasc'){const x=bolAlvoRasc();return x?{valor:liqCobr(x),base:+x.valor||0,venc:x.data||'',pago:false,rec:false,oque:'parcela',nome:'Parcela '+(a.k+1)}:null;}
  if(a.tipo==='g'){const g=bolAlvoG();if(!g)return null;return {valor:g.valor,base:g.base,venc:g.data,pago:g.pago,rec:grupoTipo(g.itens[0].lanc.grupo)==='receita',oque:'parcela',nome:g.nome+(g.n>1?' · '+(g.idx+1)+'/'+g.n:'')};}
  const c=bolAlvoConta();if(!c)return null;return {valor:+c.valor||0,base:+c.valor||0,venc:c.vencimento||'',pago:!!(c.pago||c.recebido),rec:a.chave==='contasReceber',oque:'conta',nome:c.descricao||'Conta avulsa'};}
function bolLimpaVazio(r){if(r&&r.id&&!r.linha&&!(r.anexos||[]).length)delete bolMapa()[r.id];}
function bolNomeRec(r){if(!r)return '';if(r.conta){const c=((DB.fin||{}).contasPagar||[]).concat((DB.fin||{}).contasReceber||[]).find(x=>x&&x.id===r.conta);return c?(c.descricao||'conta avulsa')+(c.vencimento?' · vence '+fmtDataBR(c.vencimento):''):'conta avulsa apagada';}
  const l=(DB.lancamentos||[]).find(x=>(r.ids||[]).includes(x.id));if(!l)return 'nota apagada';const n=(l.liquidacoes||[]).length;const q=(l.liquidacoes||[])[+r.idx||0];return liqNome(l)+(n>1?' · '+((+r.idx||0)+1)+'/'+n:'')+(q&&q.data?' · vence '+fmtDataBR(q.data):'');}
function bolOndeEsta(cod,menosId){return cod?Object.values(bolMapa()).filter(r=>r&&r.cod===cod&&(!menosId||r.id!==menosId)):[];}
function bolTam(b){b=+b||0;return b>=1048576?(b/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(b/1024))+' KB';}
function bolH(t){return `<div style="font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--navy);font-weight:700;margin:18px 0 10px;padding-top:14px;border-top:1px solid var(--line)">${t}</div>`;}
// resumo curto para a lista de parcelas: "boleto · 2 anexos"
function bolSelo(r){if(!r)return '';const n=(r.anexos||[]).length;const p=[];if(r.linha)p.push('▥ boleto');if(n)p.push('📎 '+n);return p.length?' · <span style="color:var(--navy);font-weight:600">'+p.join(' · ')+'</span>':'';}
/* o que o boleto diz contra o que a parcela diz */
function bolConfere(b,info){const out={ok:true,msgs:[]};if(!b||!info)return out;
  if(b.valor>0){const bate=Math.abs(b.valor-info.valor)<0.009||Math.abs(b.valor-info.base)<0.009;if(!bate){out.ok=false;out.msgs.push('o boleto é de '+fmtBRL(b.valor)+' e a '+(info.oque||'parcela')+' é de '+fmtBRL(info.valor));}}
  if(b.venc&&info.venc&&b.venc!==info.venc){out.ok=false;out.msgs.push('o boleto vence em '+fmtDataBR(b.venc)+' e a '+(info.oque||'parcela')+' em '+fmtDataBR(info.venc));}
  return out;}
function bolSecHTML(){const info=bolAlvoInfo();if(!info)return '';const r=bolAlvoRec(false);const edita=bolPode();const b=r&&r.linha?bolLer(r.linha):null;
  let h='';
  if(!info.rec){h+=bolH('Boleto');
    if(b&&b.ok){const cf=bolConfere(b,info);const larg=Math.min(820,window.innerWidth)-80;const mod=larg>=850?2:1;
      h+=`<div style="font-size:13px;margin-bottom:8px"><b>${esc(b.emissor)}</b>${b.valor>0?' · '+fmtBRL(b.valor):' · sem valor no código'}${b.venc?' · vence '+fmtDataBR(b.venc):''}
          ${cf.ok?`<span class="tag tag-green" style="font-size:9.5px;padding:0 6px;margin-left:4px">✓ confere com a ${info.oque||'parcela'}</span>`:''}</div>
        ${cf.ok?'':`<div class="alert alert-amber" style="margin-bottom:10px">${typeof icoWarn!=='undefined'?icoWarn:''}<div><b>Confira antes de pagar:</b> ${esc(cf.msgs.join('; '))}.</div></div>`}
        <div style="background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 6px;overflow-x:auto;text-align:center">${ehMobile()?bolITFSvg(b.cod,1,64,true):`<div style="display:inline-block">${bolITFSvg(b.cod,mod,72)}</div>`}</div>
        <div id="bol_linha" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;margin-top:8px;overflow-wrap:anywhere;user-select:all">${esc(bolLinhaFmt(b.linha))}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="btn btn-primary btn-sm" onclick="bolCopiar()">Copiar linha digitável</button>
          <button class="btn btn-ghost btn-sm mob-hide" onclick="bolAmpliar()" title="Mostra o código de barras grande, para ler com o aplicativo do banco no celular">Ampliar para ler com o celular</button>
          ${edita?`<button class="btn btn-ghost btn-sm" style="color:var(--muted)" onclick="bolRemoverLinha()">Remover</button>`:''}
        </div>`;}
    else if(edita){h+=`<input class="input" id="bol_in" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="Cole ou digite a linha digitável, ou use o leitor de código de barras" oninput="bolInput(this)" onkeydown="if(event.key==='Enter'){event.preventDefault();bolAplicar(this.value,true);}" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px">
        <div id="bol_msg" class="gp-mini" style="min-height:16px;margin-top:5px">Com leitor de código de barras: clique no campo e aponte para o boleto.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button class="btn btn-primary btn-sm" onclick="bolCamera(r=>bolAplicar(r.cod,true))">📷 Ler com a câmera</button>
          <label class="btn btn-ghost btn-sm" style="cursor:pointer" title="O Flow procura a linha digitável no PDF ou o código de barras na foto">🖼 Ler de uma foto ou PDF<input type="file" accept="image/*,application/pdf" style="display:none" onchange="bolLerDeArquivo(this,r=>bolAplicar(r.cod,true))"></label>
        </div>`;}
    else h+=`<div class="gp-mini">Nenhum boleto informado.</div>`;}
  const an=(r&&r.anexos)||[];
  h+=bolH('Anexos'+(an.length?' · '+an.length:''));
  h+=an.map(x=>`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--line)">
      <div style="min-width:0;font-size:12.5px"><span class="tag ${x.tipo==='comprovante'?'tag-green':'tag-navy'}" style="font-size:9px;padding:0 6px;letter-spacing:.3px">${x.tipo==='comprovante'?'COMPROVANTE':'BOLETO'}</span> <span style="overflow-wrap:anywhere">${esc(x.nome||'arquivo')}</span><div class="gp-mini">${bolTam(x.tam)}${x.em?' · '+fmtDataBR(x.em):''}${x.por?' · '+esc(x.por):''}</div></div>
      <div style="display:flex;gap:6px;flex:0 0 auto"><button class="btn btn-ghost btn-sm" onclick="bolAbrirAnexo('${x.id}')">Abrir</button>${edita?`<button class="btn btn-ghost btn-sm" style="color:var(--red);padding:4px 8px" title="Apagar este anexo" onclick="bolRemoverAnexo('${x.id}')">✕</button>`:''}</div></div>`).join('');
  if(!an.length)h+=`<div class="gp-mini" style="margin-bottom:8px">Nenhum arquivo anexado.</div>`;
  if(edita){h+=bolNuvem()?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        ${info.rec?'':`<label class="btn btn-ghost btn-sm" style="cursor:pointer">${icoPlus} Anexar boleto<input type="file" accept="image/*,application/pdf" style="display:none" onchange="bolAnexar(this,'boleto')"></label>`}
        <label class="btn btn-ghost btn-sm" style="cursor:pointer">${icoPlus} Anexar comprovante<input type="file" accept="image/*,application/pdf" style="display:none" onchange="bolAnexar(this,'comprovante')"></label>
      </div><div id="bol_up" class="gp-mini" style="min-height:16px;margin-top:6px">Foto ou PDF, até 5 MB. No celular, o botão abre a câmera. Os arquivos ficam guardados por 2 anos depois do pagamento.</div>`
      :`<div class="gp-mini" style="margin-top:6px">Os anexos ficam disponíveis com o Flow conectado à nuvem.</div>`;}
  return h;}
function bolSecRender(){const el=document.getElementById('bolSec');if(el)el.innerHTML=bolSecHTML();try{viewFinanceiroSoLista();}catch(e){}}
function viewFinanceiroSoLista(){   // redesenha a lista por baixo do modal (selo de boleto/anexo na linha) sem mexer no modal aberto
  if(typeof finTab==='undefined'||(finTab!=='pagar'&&finTab!=='receber'))return;const y=window.scrollY;viewFinanceiro();try{window.scrollTo(0,y);}catch(e){}}
function bolMsg(t,cor){const m=document.getElementById('bol_msg');if(m){m.innerHTML=t;m.style.color=cor||'';}}
function bolInput(el){const d=bolDig(el.value);clearTimeout(window._bolT);
  if(!d){bolMsg('Com leitor de código de barras: clique no campo e aponte para o boleto.');return;}
  const alvo=d[0]==='8'?48:47;
  if(d.length===44||d.length===alvo){window._bolT=setTimeout(()=>bolAplicar(el.value,d.length===alvo),d.length===44?350:60);if(d.length===44)bolMsg('44 dígitos: lendo como código de barras…');return;}
  bolMsg(d.length<alvo?(d.length+' de '+alvo+' dígitos'):('Dígitos demais: '+d.length+'. A linha digitável tem '+alvo+'.'),d.length>alvo?'var(--red)':'');}
function bolAplicar(txt,avisar){const b=bolLer(txt);
  if(!b.ok){if(avisar)bolMsg('Não é um boleto válido: '+esc(b.erro)+'. Confira os números.','var(--red)');return false;}
  const antes=bolAlvoRec(false);const dup=bolOndeEsta(b.cod,antes&&antes.id);
  if(dup.length&&!confirm('Este boleto já está vinculado a:\n'+dup.map(bolNomeRec).join('\n')+'\n\nVincular também aqui?'))return false;
  const r=bolAlvoRec(true);if(!r)return false;r.linha=b.linha;r.cod=b.cod;r.em=hojeISO();r.por=quemSou();save();bolSecRender();
  const cf=bolConfere(b,bolAlvoInfo());toastHtml(cf.ok?'Boleto vinculado · '+esc(b.emissor)+(b.valor>0?' · '+fmtBRL(b.valor):''):'Boleto vinculado, mas '+esc(cf.msgs[0]),cf.ok?undefined:6000);return true;}
function bolRemoverLinha(){const r=bolAlvoRec(false);if(!r||!confirm('Remover a linha digitável? Os anexos continuam.'))return;delete r.linha;delete r.cod;bolLimpaVazio(r);save();bolSecRender();}
function bolCopiarTxt(t){const ok=()=>toast('Linha digitável copiada');const velho=()=>{const ta=document.createElement('textarea');ta.value=t;ta.style.cssText='position:fixed;opacity:0;top:0;left:0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');ok();}catch(e){toast('Não foi possível copiar. Selecione os números e copie.');}ta.remove();};
  try{if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(ok,velho);else velho();}catch(e){velho();}}
function bolCopiar(){const r=bolAlvoRec(false);if(r&&r.linha)bolCopiarTxt(r.linha);}
function bolAmpliar(cod,legenda){if(!cod){const r=bolAlvoRec(false);if(!r||!r.cod)return;cod=r.cod;const b=bolLer(cod);legenda=bolLinhaFmt(r.linha)+(b.ok&&b.valor>0?' · '+fmtBRL(b.valor):'')+(b.ok&&b.venc?' · vence '+fmtDataBR(b.venc):'');}
  bolAmpliarFechar();const mod=Math.max(1,Math.min(4,Math.floor((window.innerWidth-48)/425)));const d=document.createElement('div');d.id='bolZoom';
  d.style.cssText='position:fixed;inset:0;z-index:1600;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:20px;cursor:zoom-out';
  d.innerHTML=`<div style="color:#111;font-size:15px;font-weight:700;font-family:inherit">Aponte o aplicativo do banco para o código de barras</div><div style="max-width:100%;overflow:auto">${bolITFSvg(cod,mod,150)}</div><div style="color:#111;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;text-align:center;overflow-wrap:anywhere">${esc(legenda||'')}</div><div style="color:#555;font-size:12.5px">Aumente o brilho da tela se o banco não ler. Clique em qualquer lugar ou aperte Esc para fechar.</div>`;
  d.onclick=bolAmpliarFechar;document.body.appendChild(d);window._bolEsc=e=>{if(e.key==='Escape')bolAmpliarFechar();};document.addEventListener('keydown',window._bolEsc);}
function bolAmpliarFechar(){const d=document.getElementById('bolZoom');if(d)d.remove();if(window._bolEsc){document.removeEventListener('keydown',window._bolEsc);window._bolEsc=null;}}
/* ----- anexos ----- */
function bolB64Blob(b64,mime){const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:mime});}
async function bolAnexar(input,tipo){const f=input.files&&input.files[0];input.value='';if(!f)return;const up=t=>{const e=document.getElementById('bol_up');if(e)e.innerHTML=t;};
  if(!bolNuvem())return toast('Os anexos precisam do Flow conectado à nuvem');
  const pdf=f.type==='application/pdf'||/\.pdf$/i.test(f.name),img=/^image\//.test(f.type);
  if(!pdf&&!img)return toast('Envie uma foto (JPG ou PNG) ou um PDF');
  if(pdf&&f.size>BOL_MAX_PDF)return toast('O PDF tem '+bolTam(f.size)+'. O limite é 5 MB.');
  const alvo=BOL_ALVO;   // o envio demora: garante que o arquivo vai para a parcela em que a pessoa clicou
  try{
    // 1) tenta ler a linha digitável do próprio arquivo (sem IA), só quando é boleto e a parcela ainda não tem
    let lido=null;const tinha=bolAlvoRec(false);
    if(tipo==='boleto'&&!(tinha&&tinha.linha)){up('Procurando a linha digitável no arquivo…');try{lido=await bolLerArquivo(f);}catch(e){lido=null;}}
    // 2) foto é reduzida no aparelho antes de subir
    up('Preparando o arquivo…');let blob=f,mime=pdf?'application/pdf':f.type,ext=pdf?'pdf':'jpg';
    if(img){const c=await lmComprimeImg(f,2000,0,.82);if(!c)return up('<span style="color:var(--red)">Não foi possível ler a imagem.</span>');blob=bolB64Blob(c.b64,'image/jpeg');mime='image/jpeg';}
    if(blob.size>BOL_MAX_PDF)return up('<span style="color:var(--red)">O arquivo ficou com '+bolTam(blob.size)+'. O limite é 5 MB.</span>');
    up('Enviando '+bolTam(blob.size)+'…');
    const path=ORG.id+'/'+hojeISO().slice(0,4)+'/'+uid()+uid()+'.'+ext;
    const r=await sb.storage.from(BOL_BUCKET).upload(path,blob,{contentType:mime,cacheControl:'3600',upsert:false});
    if(r.error){up('<span style="color:var(--red)">Não foi possível enviar: '+esc(r.error.message||'falha')+'</span>');return;}
    const volta=BOL_ALVO;BOL_ALVO=alvo;const rec=bolAlvoRec(true);
    if(!rec){BOL_ALVO=volta;try{await sb.storage.from(BOL_BUCKET).remove([path]);}catch(e){}return toast('A parcela não está mais na tela. Abra de novo e anexe.');}
    rec.anexos=rec.anexos||[];rec.anexos.push({id:uid(),tipo,path,nome:(f.name||(tipo+'.'+ext)).slice(0,80),mime,tam:blob.size,em:hojeISO(),por:quemSou()});
    let extra='';if(lido&&lido.ok&&!rec.linha&&!bolOndeEsta(lido.cod,rec.id).length){rec.linha=lido.linha;rec.cod=lido.cod;rec.em=hojeISO();rec.por=quemSou();extra=' · linha digitável lida do arquivo';}
    save();BOL_ALVO=volta;if(volta&&alvo&&JSON.stringify(volta)===JSON.stringify(alvo))bolSecRender();toast((tipo==='comprovante'?'Comprovante anexado':'Boleto anexado')+extra);
  }catch(e){up('<span style="color:var(--red)">Não foi possível anexar: '+esc((e&&e.message)||e)+'</span>');}}
async function bolAbrirAnexo(id){const r=bolAlvoRec(false);const x=r&&(r.anexos||[]).find(a=>a.id===id);if(!x)return;if(!bolNuvem())return toast('Abra o Flow conectado à nuvem para ver o anexo');
  const w=window.open('about:blank','_blank');   // abre já no clique: depois da espera o navegador bloquearia a aba
  try{const s=await sb.storage.from(BOL_BUCKET).createSignedUrl(x.path,600);if(s.error||!s.data||!s.data.signedUrl)throw new Error((s.error&&s.error.message)||'arquivo não encontrado');
    if(w)w.location.href=s.data.signedUrl;else window.location.href=s.data.signedUrl;}
  catch(e){if(w)w.close();const m=(e&&e.message)||''+e;toast(/not.?found|não encontrado/i.test(m)?'Este anexo não está mais disponível. Os arquivos são apagados 2 anos depois do pagamento.':'Não foi possível abrir o anexo: '+m,7000);}}
async function bolRemoverAnexo(id){const r=bolAlvoRec(false);const i=r?(r.anexos||[]).findIndex(a=>a.id===id):-1;if(i<0)return;const x=r.anexos[i];
  if(!confirm('Apagar o anexo "'+(x.nome||'arquivo')+'"? Não dá para desfazer.'))return;
  try{if(bolNuvem())await sb.storage.from(BOL_BUCKET).remove([x.path]);}catch(e){}
  r.anexos.splice(i,1);bolLimpaVazio(r);save();bolSecRender();toast('Anexo apagado');}
/* ----- leitura do código de barras: câmera, foto e PDF (sem IA) ----- */
function bolScript(src){return new Promise((ok,er)=>{if(document.querySelector('script[data-bol="'+src+'"]'))return ok();const s=document.createElement('script');s.src=src;s.dataset.bol=src;s.onload=()=>ok();s.onerror=()=>{s.remove();er(new Error('sem conexão para carregar o leitor'));};document.head.appendChild(s);});}
function bolDetector(){if(window._bolDet)return window._bolDet;
  window._bolDet=(async()=>{try{if('BarcodeDetector' in window){const f=await window.BarcodeDetector.getSupportedFormats();if(f&&f.includes('itf'))return new window.BarcodeDetector({formats:['itf']});}}catch(e){}
    await bolScript(BOL_LIB_DET);return new window.BarcodeDetectionAPI.BarcodeDetector({formats:['itf']});})();
  window._bolDet.catch(()=>{window._bolDet=null;});return window._bolDet;}
async function bolDetectar(fonte){const det=await bolDetector();let cs=[];try{cs=await det.detect(fonte);}catch(e){cs=[];}
  for(const c of cs){const b=bolLer(c.rawValue);if(b.ok)return b;}return null;}
function bolCanvasDe(img,max,rot){const w=img.videoWidth||img.naturalWidth||img.width,h=img.videoHeight||img.naturalHeight||img.height;const sc=Math.min(1,(max||2600)/Math.max(w,h));const dw=Math.round(w*sc),dh=Math.round(h*sc);
  const c=document.createElement('canvas');c.width=rot?dh:dw;c.height=rot?dw:dh;const x=c.getContext('2d');if(rot){x.translate(c.width/2,c.height/2);x.rotate(Math.PI/2);x.drawImage(img,-dw/2,-dh/2,dw,dh);}else x.drawImage(img,0,0,dw,dh);return c;}
function bolImgDe(file){return new Promise(res=>{const im=new Image();const u=URL.createObjectURL(file);im.onload=()=>{URL.revokeObjectURL(u);res(im);};im.onerror=()=>{URL.revokeObjectURL(u);res(null);};im.src=u;});}
async function bolLerImagem(file){const im=await bolImgDe(file);if(!im)return null;
  for(const [max,rot] of [[2600,0],[2600,1],[1600,0],[1600,1]]){const b=await bolDetectar(bolCanvasDe(im,max,rot));if(b)return b;}return null;}
async function bolLerPdf(file){await bolScript(BOL_LIB_PDF);const lib=window.pdfjsLib;lib.GlobalWorkerOptions.workerSrc=BOL_LIB_PDF.replace('pdf.min.js','pdf.worker.min.js');
  const doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;const n=Math.min(doc.numPages,3);
  for(let p=1;p<=n;p++){const pg=await doc.getPage(p);const tc=await pg.getTextContent();   // boleto de banco traz a linha digitável como texto
    const linhas={};tc.items.forEach(it=>{const y=Math.round(it.transform[5]);(linhas[y]=linhas[y]||[]).push(it);});
    const txt=Object.keys(linhas).sort((a,b)=>b-a).map(y=>linhas[y].sort((a,b)=>a.transform[4]-b.transform[4]).map(i=>i.str).join(' ')).join('\n');
    const b=bolAcharNoTexto(txt)||bolAcharNoTexto(tc.items.map(i=>i.str).join(''));if(b)return b;}
  for(let p=1;p<=n;p++){const pg=await doc.getPage(p);const vp=pg.getViewport({scale:3});const c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;   // PDF escaneado: procura o código de barras na imagem da página
    await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;const b=await bolDetectar(c);if(b)return b;}
  return null;}
async function bolLerArquivo(file){const pdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name||'');return pdf?bolLerPdf(file):bolLerImagem(file);}
async function bolLerDeArquivo(input,cb){const f=input.files&&input.files[0];input.value='';if(!f)return;bolMsg('Procurando o boleto no arquivo…');
  let b=null,erro='';try{b=await bolLerArquivo(f);}catch(e){erro=(e&&e.message)||''+e;}
  if(b){bolMsg('');cb(b);}else bolMsg(erro?'Não foi possível ler o arquivo: '+esc(erro):'Não encontrei o código de barras nem a linha digitável nesse arquivo. Tente uma foto mais de perto, com o código inteiro e sem reflexo, ou digite os números.','var(--red)');}
function bolCamera(cb){bolCamFechar();const d=document.createElement('div');d.id='bolCam';d.style.cssText='position:fixed;inset:0;z-index:1500;background:#000;display:flex;flex-direction:column;color:#fff';
  d.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px"><div style="font-size:15px;font-weight:700">Aponte para o código de barras do boleto</div><button onclick="bolCamFechar()" style="background:none;border:0;color:#fff;font-size:26px;line-height:1;padding:4px 8px;cursor:pointer" aria-label="Fechar">×</button></div>
    <div style="position:relative;flex:1;min-height:0;overflow:hidden"><video id="bolVid" playsinline autoplay muted style="width:100%;height:100%;object-fit:cover;background:#000"></video>
      <div style="position:absolute;left:3%;right:3%;top:50%;height:24%;transform:translateY(-50%);border:2px solid #D6BE8C;border-radius:12px;box-shadow:0 0 0 3000px rgba(0,0,0,.5);pointer-events:none"></div></div>
    <div style="padding:12px 14px 18px;display:flex;flex-direction:column;gap:10px;align-items:center">
      <div id="bolCamMsg" style="font-size:13px;text-align:center;min-height:18px">Abrindo a câmera…</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
        <button id="bolCamLuz" class="btn btn-ghost btn-sm" style="display:none;background:#222;color:#fff;border-color:#444" onclick="bolCamLuz()">🔦 Lanterna</button>
        <button id="bolCamZoom" class="btn btn-ghost btn-sm" style="display:none;background:#222;color:#fff;border-color:#444" onclick="bolCamZoom()">Zoom 2x</button>
        <label class="btn btn-ghost btn-sm" style="cursor:pointer;background:#222;color:#fff;border-color:#444">Tirar uma foto<input type="file" accept="image/*" capture="environment" style="display:none" onchange="bolCamFoto(this)"></label>
      </div><div style="font-size:11.5px;color:#bbb;text-align:center">O código precisa caber inteiro dentro da faixa. Virar o celular de lado ajuda.</div></div>`;
  document.body.appendChild(d);BOL_CAM={cb,stream:null,rodando:true,luz:false,zoom:1};bolCamAbrir();}
function bolCamMsg(t){const m=document.getElementById('bolCamMsg');if(m)m.innerHTML=t;}
async function bolCamAbrir(){const st=BOL_CAM;if(!st)return;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){bolCamMsg('Este navegador não libera a câmera aqui. Use "Tirar uma foto".');return;}
  try{st.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});}
  catch(e){bolCamMsg('Não consegui abrir a câmera'+(e&&e.name==='NotAllowedError'?': a permissão foi negada':'')+'. Use "Tirar uma foto" ou digite os números.');return;}
  if(BOL_CAM!==st){st.stream.getTracks().forEach(t=>t.stop());return;}
  const v=document.getElementById('bolVid');v.srcObject=st.stream;try{await v.play();}catch(e){}
  const tr=st.stream.getVideoTracks()[0];let cap={};try{cap=tr.getCapabilities?tr.getCapabilities():{};}catch(e){}
  try{if(cap.focusMode&&cap.focusMode.includes('continuous'))await tr.applyConstraints({advanced:[{focusMode:'continuous'}]});}catch(e){}
  if(cap.torch){const b=document.getElementById('bolCamLuz');if(b)b.style.display='';}
  if(cap.zoom&&cap.zoom.max>=2){const b=document.getElementById('bolCamZoom');if(b)b.style.display='';}
  bolCamMsg('Carregando o leitor…');let det;try{det=await bolDetector();}catch(e){bolCamMsg('Não consegui carregar o leitor ('+esc((e&&e.message)||e)+'). Digite os números.');return;}
  bolCamMsg('Procurando o código de barras…');const c=document.createElement('canvas');const x=c.getContext('2d',{willReadFrequently:true});let n=0;
  const passo=async()=>{if(BOL_CAM!==st||!st.rodando)return;
    if(v.readyState>=2&&v.videoWidth){const vw=v.videoWidth,vh=v.videoHeight;n++;
      // alterna a faixa do meio (rápido e em resolução cheia) com o quadro inteiro (pega código fora da faixa ou em pé)
      const faixa=n%3!==0;const sh=faixa?Math.round(vh*.34):vh,sy=faixa?Math.round((vh-sh)/2):0;c.width=vw;c.height=sh;x.drawImage(v,0,sy,vw,sh,0,0,vw,sh);
      let cs=[];try{cs=await det.detect(c);}catch(e){}
      for(const k of cs){const b=bolLer(k.rawValue);if(b.ok){try{navigator.vibrate&&navigator.vibrate(70);}catch(e){}const cb=st.cb;bolCamFechar();cb(b);return;}}
      if(cs.length)bolCamMsg('Li um código, mas não é de boleto. Enquadre o código de barras comprido do boleto.');}
    setTimeout(passo,140);};
  passo();}
async function bolCamLuz(){const st=BOL_CAM;if(!st||!st.stream)return;st.luz=!st.luz;try{await st.stream.getVideoTracks()[0].applyConstraints({advanced:[{torch:st.luz}]});}catch(e){}}
async function bolCamZoom(){const st=BOL_CAM;if(!st||!st.stream)return;st.zoom=st.zoom>1?1:2;try{await st.stream.getVideoTracks()[0].applyConstraints({advanced:[{zoom:st.zoom}]});}catch(e){}const b=document.getElementById('bolCamZoom');if(b)b.textContent=st.zoom>1?'Zoom 1x':'Zoom 2x';}
async function bolCamFoto(input){const st=BOL_CAM;const f=input.files&&input.files[0];input.value='';if(!f||!st)return;bolCamMsg('Lendo a foto…');let b=null;try{b=await bolLerImagem(f);}catch(e){}
  if(BOL_CAM!==st)return;if(b){const cb=st.cb;bolCamFechar();cb(b);}else bolCamMsg('Não encontrei o código de barras na foto. Chegue mais perto, com o código inteiro e sem reflexo.');}
function bolCamFechar(){const st=BOL_CAM;BOL_CAM=null;if(st){st.rodando=false;try{st.stream&&st.stream.getTracks().forEach(t=>t.stop());}catch(e){}}const d=document.getElementById('bolCam');if(d)d.remove();}
/* ----- "Ler boleto": lê e procura de qual parcela ele é ----- */
function bolGruposAbertos(){return liqAgrupar(liqDoPeriodo('pagar','0000-00-00','9999-12-31')).filter(g=>!g.vendas);}
function bolDias(a,b){return Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/86400000);}
function bolCandidatos(b){const out=[];const pts=(valor,base,venc,pago)=>{const v=b.valor>0&&(Math.abs(valor-b.valor)<0.009||Math.abs(base-b.valor)<0.009);const d=(b.venc&&venc)?Math.abs(bolDias(venc,b.venc)):null;
    let p=0,txt='';if(v&&d===0){p=100;txt='valor e vencimento conferem';}else if(v&&d!==null&&d<=10){p=80;txt='valor confere · vencimento '+d+' dia'+(d>1?'s':'')+' de diferença';}else if(v&&!b.venc){p=70;txt='valor confere';}else if(v&&!pago){p=55;txt='valor confere · vencimento diferente';}else if(!(b.valor>0)&&d===0){p=40;txt='mesmo vencimento · boleto sem valor no código';}
    if(pago&&p<100)p=0;return {p,txt,d:d===null?999:d};};
  bolGruposAbertos().forEach(g=>{const s=pts(g.valor,g.base,g.data,g.pago);if(s.p)out.push(Object.assign(s,{tipo:'g',g,nome:g.nome+(g.n>1?' · '+(g.idx+1)+'/'+g.n:''),venc:g.data,valor:g.valor,pago:g.pago,tem:!!(bolDeG(g)||{}).linha}));});
  ((DB.fin||{}).contasPagar||[]).forEach(c=>{if(!c||!c.id)return;const s=pts(+c.valor||0,+c.valor||0,c.vencimento||'',!!c.pago);if(s.p)out.push(Object.assign(s,{tipo:'conta',c,nome:(c.descricao||'Conta avulsa')+' (avulsa)',venc:c.vencimento||'',valor:+c.valor||0,pago:!!c.pago,tem:!!(bolDeConta(c.id)||{}).linha}));});
  return out.sort((a,b2)=>b2.p-a.p||a.d-b2.d).slice(0,8);}
function bolBuscarModal(){window._bolBusca=null;
  modal(`<div class="modal-head"><h3>Ler boleto</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Leia o boleto e o Flow procura de qual parcela ele é, pelo valor e pelo vencimento.</div>
    <input class="input" id="bol_in" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="Cole ou digite a linha digitável, ou use o leitor de código de barras" oninput="bolBuscaInput(this)" onkeydown="if(event.key==='Enter'){event.preventDefault();bolBuscaLer(this.value,true);}" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px">
    <div id="bol_msg" class="gp-mini" style="min-height:16px;margin-top:5px">Com leitor de código de barras: aponte para o boleto com o cursor neste campo.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      <button class="btn btn-primary btn-sm" onclick="bolCamera(r=>bolBuscaMostrar(r))">📷 Ler com a câmera</button>
      <label class="btn btn-ghost btn-sm" style="cursor:pointer">🖼 Ler de uma foto ou PDF<input type="file" accept="image/*,application/pdf" style="display:none" onchange="bolLerDeArquivo(this,r=>bolBuscaMostrar(r))"></label>
    </div>
    <div id="bolBuscaRes"></div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button></div>`,true);
  setTimeout(()=>{const i=document.getElementById('bol_in');if(i&&!ehMobile())i.focus();},60);}
function bolBuscaInput(el){const d=bolDig(el.value);clearTimeout(window._bolT);if(!d){bolMsg('Com leitor de código de barras: aponte para o boleto com o cursor neste campo.');return;}
  const alvo=d[0]==='8'?48:47;if(d.length===44||d.length===alvo){window._bolT=setTimeout(()=>bolBuscaLer(el.value,d.length===alvo),d.length===44?350:60);return;}
  bolMsg(d.length<alvo?(d.length+' de '+alvo+' dígitos'):('Dígitos demais: '+d.length+'. A linha digitável tem '+alvo+'.'),d.length>alvo?'var(--red)':'');}
function bolBuscaLer(txt,avisar){const b=bolLer(txt);if(!b.ok){if(avisar)bolMsg('Não é um boleto válido: '+esc(b.erro)+'. Confira os números.','var(--red)');return;}bolBuscaMostrar(b);}
function bolBuscaMostrar(b){window._bolBusca=b;const el=document.getElementById('bolBuscaRes');if(!el){bolBuscarModal();return setTimeout(()=>bolBuscaMostrar(b),30);}
  const i=document.getElementById('bol_in');if(i)i.value=bolLinhaFmt(b.linha);bolMsg('');
  const ja=bolOndeEsta(b.cod);const cs=bolCandidatos(b);window._bolCands=cs;
  el.innerHTML=bolH('Boleto lido')+`<div style="font-size:14px"><b>${esc(b.emissor)}</b>${b.valor>0?' · <b>'+fmtBRL(b.valor)+'</b>':' · sem valor no código'}${b.venc?' · vence '+fmtDataBR(b.venc):' · sem vencimento no código'}</div>`
    +(ja.length?`<div class="alert alert-amber" style="margin-top:10px">${typeof icoWarn!=='undefined'?icoWarn:''}<div><b>Este boleto já está no Flow:</b> ${ja.map(r=>esc(bolNomeRec(r))).join('; ')}.</div></div>`:'')
    +bolH(cs.length?'De qual parcela é este boleto?':'Nenhuma parcela encontrada')
    +(cs.length?cs.map((c,k)=>`<div style="display:grid;grid-template-columns:1fr auto;gap:8px 12px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line)">
        <div style="min-width:0"><div style="font-size:13px;font-weight:600;overflow-wrap:anywhere">${esc(c.nome)}</div><div class="gp-mini">${c.venc?'vence '+fmtDataBR(c.venc)+' · ':''}${fmtBRL(c.valor)}${c.pago?' · <b style="color:var(--green)">já paga</b>':''}${c.tem?' · já tem boleto':''} · <span style="color:${c.p>=80?'var(--green)':'var(--amber)'};font-weight:600">${esc(c.txt)}</span></div></div>
        <button class="btn ${k===0&&c.p>=80?'btn-primary':'btn-ghost'} btn-sm" onclick="bolBuscaVincular(${k})">Vincular</button></div>`).join('')
      :`<div class="gp-mini">Não há parcela em aberto com esse valor${b.venc?' ou vencimento':''}. Confira se a nota já foi lançada.</div>`)
    +(bolPode()?`<div style="margin-top:14px"><button class="btn btn-ghost btn-sm" onclick="bolBuscaAvulsa()">${icoPlus} Criar conta avulsa com este boleto</button></div>`:'');}
function bolIrPara(venc){lancFiltro={data:'',grupo:'',sub:'',desc:'',nf:'',fornecedor:'',forma:''};if(venc){if(finRangeAtivo()&&!(venc>=finDe&&venc<=finAte)){finDe='';finAte='';}if(!finRangeAtivo())lancYM=ymOf(venc);}finTab='pagar';viewFinanceiro();}
function bolGravarEm(b){const r=bolAlvoRec(true);if(!r)return false;r.linha=b.linha;r.cod=b.cod;r.em=hojeISO();r.por=quemSou();save();return true;}
function bolBuscaVincular(k){const c=(window._bolCands||[])[k],b=window._bolBusca;if(!c||!b)return;if(!bolPode())return toast('Sem permissão para vincular boletos');
  if(c.tem&&!confirm('Esta parcela já tem um boleto. Trocar pelo que você acabou de ler?'))return;
  closeModal();bolIrPara(c.venc);
  if(c.tipo==='g'){const gi=(window._liqG||[]).findIndex(x=>x.key===c.g.key);if(gi<0)return toast('Não encontrei a parcela na lista. Limpe os filtros e tente de novo.');
    BOL_ALVO={tipo:'g',key:c.g.key};bolGravarEm(b);viewFinanceiro();liqDetalhe((window._liqG||[]).findIndex(x=>x.key===c.g.key));}
  else{BOL_ALVO={tipo:'conta',chave:'contasPagar',id:c.c.id};bolGravarEm(b);viewFinanceiro();bolContaModal('contasPagar',(DB.fin.contasPagar||[]).findIndex(x=>x&&x.id===c.c.id));}
  toast('Boleto vinculado');}
function bolBuscaAvulsa(){const b=window._bolBusca;if(!b||!bolPode())return;DB.fin.contasPagar=DB.fin.contasPagar||[];const row=FIN_TEMPLATES.contasPagar();row.id=row.id||uid();
  row.descricao='Boleto '+b.emissor;row.valor=b.valor||0;row.vencimento=b.venc||hojeISO();if((DB.formasPagamento||[]).includes('Boleto'))row.forma='Boleto';
  DB.fin.contasPagar.push(row);BOL_ALVO={tipo:'conta',chave:'contasPagar',id:row.id};bolGravarEm(b);closeModal();bolIrPara(row.vencimento);
  bolContaModal('contasPagar',DB.fin.contasPagar.findIndex(x=>x&&x.id===row.id));toast('Conta avulsa criada. Ajuste a descrição e a categoria.',5000);}
/* ----- conta avulsa: boleto e anexos ----- */
function bolSecG(g){BOL_ALVO={tipo:'g',key:g.key};return `<div id="bolSec">${bolSecHTML()}</div>`;}
