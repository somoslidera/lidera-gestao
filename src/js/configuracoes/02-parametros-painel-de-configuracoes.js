/* ===================== PARÂMETROS · painel de configurações =====================
   Navegação por assunto (lateral no desktop, pílulas no celular), busca por palavra, resumo do que está
   configurado e, em cada seção, onde aquele ajuste é usado no Flow. Os editores em si (regime, canais,
   bandeiras, formas, categorias) são os mesmos de antes: só mudou a casa deles. */
const PRM_ICO={
 impostos:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 5L5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>',
 canais:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
 recebimento:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/></svg>',
 formas:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M3 7l2-3h12l2 3M16 14h2"/></svg>',
 categorias:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 12l-8 8-9-9V3h8l9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
 metasfat:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5"/><path d="M4 19h16"/><path d="M7 15l4-5 3 3 5-7"/></svg>',
 metas:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>',
 contas:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 10l9-6 9 6M5 10v9M9 10v9M15 10v9M19 10v9M3 19h18"/></svg>',
bancos:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4M14 15l2 2 4-4"/></svg>',
 estoque:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/></svg>'};
const PRM_SECOES=[
 {id:'impostos',nome:'Impostos e encargos',desc:'Regime, alíquota e encargos da folha',chaves:'imposto regime simples presumido lucro real mei das aliquota fgts inss encargo clt pro-labore prolabore socio ferias 13'},
 {id:'canais',nome:'Canais de venda',desc:'iFood, delivery próprio, balcão e o mix',chaves:'canal delivery ifood rappi 99 comissao mix balcao app proprio venda taxa'},
 {id:'recebimento',nome:'Meios de recebimento',desc:'Bandeiras, taxas e prazo do dinheiro',chaves:'bandeira cartao credito debito pix dinheiro voucher taxa prazo recebimento maquininha receita bruta liquida'},
 {id:'formas',nome:'Formas de pagamento',desc:'Opções do menu Forma nos lançamentos',chaves:'forma pagamento lancamento pix boleto transferencia dinheiro fiscal financeiro separar quem define pagamento juros multa desconto repetir recorrente recorrencia mensalidade contrato'},
 {id:'categorias',nome:'Categorias',desc:'Grupos e subcategorias do DRE',chaves:'categoria grupo subcategoria dre receita despesa cmv utilidades pessoal'},
 {id:'metasfat',nome:'Metas de faturamento',desc:'Meta Piso, Meta Alvo e Super Meta por mês',chaves:'meta faturamento piso alvo base referencia super minimo realista desafiador dias trabalhados funcionamento compra semanal'},
 {id:'metas',nome:'Referências',desc:'CMV alvo, ponto de equilíbrio e a régua PLL',chaves:'referencia cmv alvo ponto de equilibrio margem pll lucro regua'},
 {id:'contas',nome:'Contas bancárias',desc:'Saldos que alimentam a Visão Geral',chaves:'conta banco saldo caixa bancaria'},
 {id:'estoque',nome:'Estoque e PDV',desc:'Armazéns, automações e sistema de vendas',chaves:'estoque taxa servico gorjeta repasse equipe armazem cozinha pdv vuca automatico compras vendas desperdicio contagem'},
 {id:'bancos',nome:'Bancos e conciliação',desc:'Santander, Bradesco e OFX: extrato que bate com o Flow',chaves:'banco conciliacao conciliar extrato santander bradesco ofx api certificado client id'}];
let paramSec=(function(){try{return localStorage.getItem('flow_param_sec')||'impostos';}catch(e){return 'impostos';}})(),paramBusca='';
function prmIr(sec){paramSec=sec;try{localStorage.setItem('flow_param_sec',sec);}catch(e){}finTab='param';viewFinanceiro();}
function prmBuscar(v){paramBusca=v;const q=lmNorm(v);const hits=PRM_SECOES.filter(s=>q&&lmNorm(s.nome+' '+s.desc+' '+s.chaves).includes(q)).map(s=>s.id);
  document.querySelectorAll('#prm_nav a').forEach(a=>{const on=!q||hits.includes(a.dataset.sec);a.style.display=on?'':'none';});
  const c=$('#prm_busca_info');if(c)c.textContent=q?(hits.length?hits.length+' seção(ões) com "'+v+'" · Enter abre a primeira':'nada encontrado com "'+v+'"'):'';
  if(q&&hits.length===1&&hits[0]!==paramSec){prmIr(hits[0]);setTimeout(()=>{const i=$('#prm_busca');if(i){i.value=v;i.focus();}},30);}}
function prmBuscaEnter(){const q=lmNorm(paramBusca);const hit=PRM_SECOES.find(s=>q&&lmNorm(s.nome+' '+s.desc+' '+s.chaves).includes(q));if(hit)prmIr(hit.id);}
function prmResumo(){const f=DB.fin||{};const regime=f.mei?'MEI':({simples:'Simples',presumido:'Presumido',lucroReal:'Lucro Real'}[f.regime]||'Simples');
  const chip=(sec,l,v)=>`<a class="prm-chip" onclick="prmIr('${sec}')"><span>${l}</span><b>${v}</b></a>`;
  return `<div class="prm-chips">${chip('impostos','Regime',regime+(f.mei?' · '+fmtBRL(f.impostoFixo||0)+'/mês':' · '+fmtPct(+f.aliquota||0)))}${chip('metas','CMV alvo',fmtPct(DB.cmvAlvo||30))}${chip('canais','Canais',canaisVenda().length+' de delivery · balcão '+fmtPct(mixBalcao()))}${chip('recebimento','Bandeiras',meiosRec().length)}${chip('formas','Formas de pagamento',(DB.formasPagamento||[]).length)}${chip('categorias','Categorias',Object.keys(DB.categorias||{}).length+' grupos')}${chip('contas','Contas',(f.contasBancarias||[]).length)}${chip('estoque','Armazéns',estArmazens().length)}</div>`;}
function prmOnde(itens){return `<div class="prm-onde"><span>Usado em:</span>${itens.map(x=>`<span class="tag tag-gray">${x}</span>`).join('')}</div>`;}
function finParamCompleto(){const sec=PRM_SECOES.find(s=>s.id===paramSec)||PRM_SECOES[0];paramSec=sec.id;const mob=ehMobile();
  const q=lmNorm(paramBusca);const hits=PRM_SECOES.filter(x=>!q||lmNorm(x.nome+' '+x.desc+' '+x.chaves).includes(q)).map(x=>x.id);   // busca continua valendo depois de trocar de seção
  const nav=`<div class="prm-nav" id="prm_nav">${PRM_SECOES.map(s=>`<a data-sec="${s.id}" class="${s.id===sec.id?'on':''}" style="${hits.includes(s.id)?'':'display:none'}" onclick="prmIr('${s.id}')">${PRM_ICO[s.id]}<span><b>${s.nome}</b>${mob?'':`<small>${s.desc}</small>`}</span></a>`).join('')}</div>`;
  const corpo={impostos:prmImpostosHTML,canais:prmCanaisHTML,recebimento:prmRecebimentoHTML,formas:prmFormasHTML,categorias:prmCategoriasHTML,metasfat:()=>`<div class="prm-grid">${prmMetasFatHTML()}</div>`,metas:prmMetasHTML,contas:prmContasHTML,estoque:prmEstoqueHTML,bancos:prmBancosHTML}[sec.id]();
  return `<div class="prm-top" data-fixa="parametros"><div class="gp-search" style="max-width:380px">${icoGpSearch}<input class="input" id="prm_busca" value="${esc(paramBusca)}" placeholder="Buscar configuração (ex.: iFood, FGTS, pix, CMV)" oninput="prmBuscar(this.value)" onkeydown="if(event.key==='Enter')prmBuscaEnter()"></div><span id="prm_busca_info" class="gp-mini">${q?(hits.length?hits.length+' seção(ões) com "'+esc(paramBusca)+'"':'nada encontrado'):''}</span>${q?`<a class="gp-link" style="font-size:12px" onclick="paramBusca='';viewFinanceiro()">limpar</a>`:''}</div>
  ${prmResumo()}
  <div class="prm-wrap">${nav}<div class="prm-panel"><div class="prm-head"><div class="prm-ico">${PRM_ICO[sec.id]}</div><div><div class="ttl">${sec.nome}</div><div class="desc">${sec.desc}</div></div></div>${corpo}</div></div>`;}
/* ---- seções ---- */
function prmImpostosHTML(){const fin=DB.fin;const ex=38;const imp=fin.mei?0:ex*((+fin.aliquota||0)/100);const enc=(fin.encFGTS!=null?+fin.encFGTS:8)+(fin.encINSS!=null?+fin.encINSS:0)+(fin.encProv!=null?+fin.encProv:PROV_PADRAO);
  return `<div class="prm-grid">
    <div class="card card-pad">
      <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Regime tributário</div><div class="desc">Como o imposto entra no preço e no DRE</div></div><button class="btn btn-ghost btn-sm" onclick="dnAbrir('identidade')">✎ Dados do negócio</button></div>
      <div class="chan-tabs" style="margin-top:0">
        <button class="${!fin.mei&&fin.regime==='simples'?'on':''}" onclick="if(DB.fin.mei||DB.fin.regime!=='simples')DB.fin.aliquota=6;DB.fin.mei=false;DB.fin.regime='simples';save();viewFinanceiro()">Simples</button>
        <button class="${!fin.mei&&fin.regime==='presumido'?'on':''}" onclick="if(DB.fin.mei||DB.fin.regime!=='presumido')DB.fin.aliquota=13.33;DB.fin.mei=false;DB.fin.regime='presumido';save();viewFinanceiro()">Presumido</button>
        <button class="${!fin.mei&&fin.regime==='lucroReal'?'on':''}" onclick="if(DB.fin.mei||DB.fin.regime!=='lucroReal')DB.fin.aliquota=16.33;DB.fin.mei=false;DB.fin.regime='lucroReal';save();viewFinanceiro()">Lucro Real</button>
        <button class="${fin.mei?'on':''}" onclick="if(DB.fin.impostoFixo==null)DB.fin.impostoFixo=75;DB.fin.mei=true;save();viewFinanceiro()">MEI</button>
      </div>
      ${fin.mei
        ?`<div class="field"><label>Imposto fixo mensal (DAS)</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" inputmode="numeric" value="${fmtMoneyInput(fin.impostoFixo||0)}" oninput="DB.fin.impostoFixo=moneyMask(this)" onchange="save()"></div></div>`
        :`<div class="field"><label>Alíquota efetiva de impostos <span class="hint">%, confirme com seu contador</span></label><input class="input" type="number" step="0.1" value="${fin.aliquota}" onchange="DB.fin.aliquota=parseFloat(this.value)||0;save();viewFinanceiro()"></div>
         <div class="prm-exemplo">Num prato de <b>${fmtBRL(ex)}</b>, o imposto fica em <b>${fmtBRL(imp)}</b>. É o que as fichas técnicas descontam para calcular a margem.</div>`}
      ${prmOnde(['Fichas técnicas (preço e margem)','DRE (Impostos)','Engenharia de menu'])}
    </div>
    <div class="card card-pad">
      <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Encargos sobre a folha</div><div class="desc">Total de <b>${fmtPct(enc)}</b> sobre o salário CLT</div></div></div>
      <div class="grid-3">
        <div class="field"><label>FGTS <span class="hint">%</span></label><input class="input" type="number" step="0.01" value="${fin.encFGTS!=null?fin.encFGTS:8}" onchange="DB.fin.encFGTS=parseFloat(this.value)||0;save();viewFinanceiro()"></div>
        <div class="field"><label>INSS patronal <span class="hint">%</span></label><input class="input" type="number" step="0.01" value="${fin.encINSS!=null?fin.encINSS:0}" onchange="DB.fin.encINSS=parseFloat(this.value)||0;save();viewFinanceiro()"></div>
        <div class="field"><label>Prov. 13º/férias <span class="hint">%</span></label><input class="input" type="number" step="0.01" value="${fin.encProv!=null?fin.encProv:PROV_PADRAO}" onchange="DB.fin.encProv=parseFloat(this.value)||0;save();viewFinanceiro()"></div>
      </div>
      <div class="field"><label>INSS do sócio (pró-labore) <span class="hint">%</span></label><input class="input" type="number" step="0.5" value="${fin.inssSocio!=null?fin.inssSocio:11}" onchange="DB.fin.inssSocio=parseFloat(this.value)||0;save();viewFinanceiro()"></div>
      <div class="prm-exemplo">Um salário de <b>R$ 2.000</b> custa <b>${fmtBRL(2000*(1+enc/100))}</b> por mês com esses encargos. No Simples o INSS patronal costuma ser 0.</div>
      ${prmOnde(['Folha de pagamento (custo real)','DRE (CMO)','Ponto de equilíbrio'])}
    </div></div>`;}
function prmCanaisHTML(){return `<div class="card card-pad" style="max-width:820px">${canaisEditorHTML()}
    <div class="prm-exemplo" style="margin-top:10px">A comissão de cada canal entra no custo do prato vendido por ele (preço no canal nas fichas) e no DRE em Taxas. O mix diz que fatia das vendas passa por cada canal; o que sobra é balcão e app próprio.</div>
    ${prmOnde(['Fichas técnicas (preço por canal)','Engenharia de menu','DRE (Taxas)','Ponto de equilíbrio'])}</div>`;}
function prmRecebimentoHTML(){return `<div class="card card-pad" style="max-width:820px">${meiosEditorHTML()}
    ${prmOnde(['Lançamentos (forma de pagamento)','DRE (subcategorias de Receita e Taxas de cartão)','Fluxo de caixa (prazo do dinheiro)','Contas a receber'])}</div>`;}
function prmFormasHTML(){return `<div class="card card-pad" style="max-width:820px">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Formas de pagamento e de recebimento</div><div class="desc">São as opções do menu "Forma" ao lançar. Despesa mostra as de pagar; receita, as de receber. "Pagar e receber" aparece nas duas. Cada bandeira cadastrada em Meios de recebimento entra aqui sozinha, só para receber; use esta lista para o que não é bandeira (boleto, transferência, permuta…). Lançamento antigo continua mostrando a forma que já tem.</div></div></div>
    ${finFormasInner()}
    ${prmOnde(['Lançamentos','Contas a pagar e a receber','Custos fixos'])}</div>${prmSepHTML()}${prmRepetirHTML()}`;}
function prmCategoriasHTML(){return `${finCategorias()}<div style="max-width:880px">${prmOnde(['Lançamentos (Grupo → Subcategoria)','DRE (linhas e centros PLL)','Custos fixos','Leitura de nota por IA'])}</div>`;}
function prmMetasHTML(){const fin=DB.fin;const regua=reguaCentros();const custom=!!Object.keys(reguaPLL()).length;
  const NOMES={cmv:'CMV',cmo:'CMO (pessoal)',fixas:'Despesas fixas e operacionais',impostos:'Impostos',taxas:'Taxas de cartão',mkt:'Marketing',manut:'Manutenção'};
  const inp=(id,campo,v)=>`<input class="input" type="number" step="0.5" min="0" max="100" value="${v==null?'':v}" style="width:74px;padding:5px 8px;text-align:right" onchange="reguaSet('${id}','${campo}',this.value)">`;
  return `<div class="prm-grid">
    <div class="card card-pad">
      <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Referências</div><div class="desc">O que o Flow usa para dizer se está bom ou ruim</div></div></div>
      <div class="field"><label>CMV alvo <span class="hint">% do faturamento</span></label><input class="input" type="number" step="0.5" value="${DB.cmvAlvo||30}" onchange="DB.cmvAlvo=parseFloat(this.value)||30;save();viewFinanceiro()"></div>
      <div class="field"><label>CMV do ponto de equilíbrio <span class="hint">qual CMV usar no cálculo</span></label>
        <select class="input" onchange="DB.fin.peCmvFonte=this.value;save();viewFinanceiro()">
          ${[['real','CMV real (contagem); sem contagem, usa os lançamentos'],['lanc','CMV dos lançamentos · padrão'],['teorico','CMV teórico (cardápio)'],['manual','Valor digitado']].map(([v,l])=>`<option value="${v}" ${(fin.peCmvFonte||'lanc')===v?'selected':''}>${l}</option>`).join('')}
        </select></div>
      ${(fin.peCmvFonte||'lanc')==='manual'?`<div class="field"><label>CMV digitado <span class="hint">% sobre o faturamento</span></label><input class="input" type="number" step="0.5" value="${fin.peCmvManual||''}" placeholder="0" onchange="DB.fin.peCmvManual=parseFloat(this.value)||0;save();viewFinanceiro()"></div>`:''}
      <div class="prm-exemplo">O CMV alvo pinta de verde ou vermelho o Controle de CMV, a engenharia de menu e o DRE. O ponto de equilíbrio junta todas as despesas do período sem duplicar: lançamentos, contas a pagar em aberto, folha e custos fixos cadastrados (como piso), provisões e, nas variáveis, CMV (fonte escolhida aqui, padrão lançamentos), impostos, taxas de cartão e comissões de canal, cada um pelo maior entre o parâmetro e o registrado. Meta = custos fixos ÷ margem de contribuição.</div>
      ${prmOnde(['Dashboard','Controle de CMV','Engenharia de menu','DRE','Ponto de equilíbrio'])}
    </div>
    <div class="card card-pad">
      <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Régua de referência PLL</div><div class="desc">Meta de cada centro de custo, em % do faturamento. Ajuste para a realidade do restaurante.</div></div>${custom?`<button class="btn btn-ghost btn-sm" onclick="reguaReset()" title="Volta para CMO 25 · Fixas 15 · Impostos 8 · Taxas 3 · Marketing 2 a 5 · Manutenção 1 a 2 · Lucro 15">Padrão PLL</button>`:''}</div>
      <table style="width:100%"><thead><tr><th style="text-align:left;padding:4px 0;font-size:10.5px;color:var(--soft)">Centro</th><th class="num" style="padding:4px 0;font-size:10.5px;color:var(--soft)">Mínimo</th><th class="num" style="padding:4px 0;font-size:10.5px;color:var(--soft)">Máximo</th></tr></thead><tbody>
      ${regua.map(c=>`<tr><td style="padding:6px 0;border-top:1px solid var(--line)">${NOMES[c.id]||c.nome}${c.id==='cmv'?'<div class="gp-mini">usa o CMV alvo acima</div>':''}</td>
        <td class="num" style="padding:6px 0 6px 8px;border-top:1px solid var(--line)">${c.id==='cmv'?'':(c.id==='mkt'||c.id==='manut')?inp(c.id,'min',c.min):'<span style="color:var(--soft)">—</span>'}</td>
        <td class="num" style="padding:6px 0 6px 8px;border-top:1px solid var(--line);font-weight:700">${c.id==='cmv'?'≤ '+fmtN(DB.cmvAlvo||30,(DB.cmvAlvo||30)%1?1:0)+'%':inp(c.id,'max',c.max)}</td></tr>`).join('')}
      <tr><td style="padding:6px 0;border-top:1px solid var(--line)">Lucro líquido<div class="gp-mini">meta mínima</div></td><td class="num" style="padding:6px 0 6px 8px;border-top:1px solid var(--line)">${inp('lucro','min',reguaLucro())}</td><td class="num" style="padding:6px 0 6px 8px;border-top:1px solid var(--line);color:var(--soft)">ou mais</td></tr>
      </tbody></table>
      <div class="gp-mini" style="margin-top:8px">O DRE e o Dashboard mostram verde quando o centro está dentro da régua, âmbar até 15% acima do máximo e vermelho quando passa. Marketing e Manutenção têm faixa: abaixo do mínimo também avisa.</div>
      ${prmOnde(['DRE (composição da receita)','Dashboard (margem e centros)'])}
    </div></div>`;}
/* #492: o aviso das datas do saldo inicial (decisão 0004) fica em #prmContasAviso e se refaz quando uma data muda */
function prmContasAvisoHTML(){const cs=(DB.fin&&DB.fin.contasBancarias)||[];
  if(saldoInicialSemData())return `<div class="gp-mini" style="margin:2px 0 10px;color:var(--amber,#b26a00)"><b>Saldo inicial sem data.</b> Informe até quando cada saldo vale. Enquanto alguma conta estiver sem data, o Fluxo de Caixa soma todo o histórico, e o acumulado pode incluir movimentos que já estão no saldo do banco.</div>`;
  const d=saldoDatas();
  if(d.length>1)return `<div class="gp-mini" style="margin:2px 0 10px">As contas têm datas diferentes; o Fluxo conta a partir de <b>${fmtDataBR(d[d.length-1])}</b> (a mais recente). Para começar antes, informe todas na mesma data.</div>`;
  return cs.length?`<div class="gp-mini" style="margin:2px 0 10px">O Fluxo de Caixa começa em <b>${fmtDataBR(d[0])}</b>: antes disso o acumulado fica em "—".</div>`:'';}
function prmContasAviso(){const e=document.getElementById('prmContasAviso');if(e)e.innerHTML=prmContasAvisoHTML();}
function prmContasHTML(){return `<div class="card card-pad" style="max-width:620px">
    <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Contas bancárias</div><div class="desc">Saldo de cada conta ou caixa e a data em que ele vale</div></div></div>
    <div id="prmContasAviso">${prmContasAvisoHTML()}</div>
    ${finList('contasBancarias',[{f:'nome',ph:'Conta',w:'1.4fr'},{f:'saldo',type:'money',w:'130px'},{f:'data',type:'date',ph:'Saldo em (data)',w:'150px'}])}
    ${prmOnde(['Visão Geral (saldo em conta e saldo projetado)','Fluxo de Caixa (onde o saldo começa)'])}</div>`;}
/* Taxa de serviço (gorjeta do salão) repassada à equipe: a API de vendas (POST /v1/vendas, campo servico) lança uma despesa
   em Mão-de-Obra › Taxa de Serviço de servico × pct / 100. Padrão 90; só admin/consultor da Lidera altera. */
function servicoPctDe(){const v=(DB.fin||{}).servicoRepassePct;const n=(v===undefined||v===null||v==='')?NaN:+v;return isFinite(n)&&n>=0&&n<=100?n:90;}
function prmServicoSet(v){if(!souLidera()){toast('Só a Lidera altera a taxa de serviço repassada');return;}
  const n=parseFloat((''+v).replace(',','.'));
  if(!isFinite(n)||n<0||n>100){toast('Informe um percentual de 0 a 100');const i=$('#prm_servico_pct');if(i)i.value=servicoPctDe();return;}
  const r=Math.round(n*100)/100;DB.fin=DB.fin||{};DB.fin.servicoRepassePct=r;save();const i=$('#prm_servico_pct');if(i)i.value=r;toast('Taxa de serviço repassada: '+r+'%');}
function prmServicoHTML(){const lid=souLidera();const pct=servicoPctDe();
  return `<div class="field"><label>Taxa de serviço repassada à equipe (%) ${dicaHTML('Quando o sistema de vendas informa o total da taxa de serviço do dia, o Flow lança como despesa (Mão-de-Obra › Taxa de Serviço) esta parte do valor, que vai para a equipe. A receita do dia continua inteira. Padrão: 90%. Com 0%, nenhuma despesa é lançada.',{titulo:'Taxa de serviço repassada'})}</label>
    ${lid?`<input class="input" id="prm_servico_pct" type="number" inputmode="decimal" min="0" max="100" step="0.01" value="${pct}" onchange="prmServicoSet(this.value)">`
      :`<div class="prm-kv"><span>Percentual atual</span><b>${pct}%</b></div><div class="gp-mini">Só a Lidera altera este percentual.</div>`}</div>`;}
function prmEstoqueHTML(){const c=estCfg();const arms=estArmazens();const auto=[c.entradas?'compras':'',c.vendas?'vendas':'',c.perdas?'desperdícios':''].filter(Boolean);
  return `<div class="prm-grid">
    <div class="card card-pad">
      <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Estoque</div><div class="desc">Armazéns e o que entra sozinho no livro</div></div><button class="btn btn-primary btn-sm" onclick="estCfgModal()">Configurar</button></div>
      <div class="prm-kv"><span>Armazéns</span><b>${arms.map(a=>esc(a.nome)).join(' · ')}</b></div>
      <div class="prm-kv"><span>Vendas baixam de</span><b>${esc(estArmNome(c.armVendas))}</b></div>
      <div class="prm-kv"><span>Compras entram em</span><b>${esc(estArmNome(c.armEntrada))}</b></div>
      <div class="prm-kv"><span>Automático</span><b>${auto.length?auto.join(', '):'nada'}</b></div>
      ${arms.length>1?`<div class="prm-kv"><span>Categorias por setor</span><b><a class="gp-link" onclick="gerenciarCategorias('insumo')">configurar</a> <span class="gp-mini">(${Object.keys(catSetoresMap()).length} subcategoria(s) restrita(s))</span></b></div>`:''}
      ${prmOnde(['Estoque & Compras','Lançamentos (entrada de nota)','Desperdícios','Baixa por vendas'])}
    </div>
    <div class="card card-pad">
      <div class="section-head" style="margin-bottom:8px"><div><div class="ttl">Sistema de vendas (PDV)</div><div class="desc">De onde vêm as vendas por prato</div></div></div>
      <div class="field"><label>Nome do PDV <span class="hint">opcional</span></label><input class="input" value="${esc((DB.fin&&DB.fin.pdvNome)||'')}" placeholder="Ex.: Vuca, Consumer, Saipos…" onchange="DB.fin.pdvNome=this.value.trim();save()"></div>
      ${prmServicoHTML()}
      <div class="prm-exemplo">As vendas chegam por planilha (Estoque → Baixa por vendas), pela API do Flow ou pela integração com a Suitable abaixo. O Flow casa cada item com a ficha técnica pelo <b>código no PDV</b>; o que não casar você vincula uma vez.</div>
      ${prmOnde(['Estoque (baixa por vendas)','Fichas técnicas (código no PDV)','API do Flow','DRE (Mão-de-Obra › Taxa de Serviço)'])}
    </div>
    ${suitableCardHTML()}${takeatCardHTML()}${cardapiowebCardHTML()}${mpiCardHTML()}${deelivCardHTML()}${pdvlCardHTML()}${instadeliveryCardHTML()}${nfeCardHTML()}</div>`;}
