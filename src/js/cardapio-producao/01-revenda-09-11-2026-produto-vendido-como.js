/* ===== REVENDA (09/11/2026): produto vendido como chega (bebida, chocolate, bala, água).
   Produto: ins.revenda=true (tipo continua 'pronto', compra/estoque iguais). Ficha espelho: f.revenda=true, f.insumoId,
   comps travado em 1 unidade do produto, nome acompanha o produto; preço de venda, código no PDV e categoria ficam na ficha.
   Marcar revenda converte uma ficha existente que já seja "só este produto ×1" (mantém PDV, preço e histórico); desmarcar
   devolve a ficha ao normal. Nada muda para quem não marcar. */
/* BEBIDA EM ML E VENDA EM DOSE (12/11/2026): bebida fica em ml (ou litro) e é comprada em unidade (garrafa com N ml,
   a embalagem do "Como você compra"). O espelho da unidade inteira baixa 1 embalagem (antes baixava 1 ml). Quem também
   vende em dose marca no produto: ins.doseMl + segunda ficha espelho (f.revenda, f.revDose) que baixa só os ml da dose. */
const REV_DOSE_RE=/\b(dose|doses|shot|shots)\b/i;
function revendaNomeQtd(nome,uni){const b=BASE[uni];const s=String(nome||'');let m;   // conteúdo escrito no nome ("750ML", "1L"), em unidade-base
  if(b==='ml'){m=s.match(/(\d+(?:[.,]\d+)?)\s*(ml|lts?|litros?|l)\b/i);if(m){const v=parseFloat(m[1].replace(',','.'));const q=/^ml$/i.test(m[2])?v:v*1000;return q>=20&&q<=20000?q:0;}return /\blitro\b/i.test(s)?1000:0;}
  if(b==='g'){m=s.match(/(\d+(?:[.,]\d+)?)\s*(kg|grs?|g)\b/i);if(m){const v=parseFloat(m[1].replace(',','.'));const q=/^kg$/i.test(m[2])?v*1000:v;return q>=5&&q<=50000?q:0;}}
  return 0;}
/* Sugestão do Padrão de compra: quanto UMA embalagem da nota contém, em unidade-base, lendo a descrição.
   Entende "quantidade × tamanho" ("24X100G" = 2400 g, "6 x 2L" = 12000 ml); sem multiplicador, usa revendaNomeQtd.
   Devolve {q, n, v, u}: q = total em unidade-base, n = multiplicador (1 se não houver), v/u = tamanho escrito. Só para a sugestão. */
function embNomeQtd(nome,uni){const b=BASE[uni];const s=String(nome||'');
  if(b==='g'||b==='ml'){const re=b==='g'?/(\d{1,4})\s*[xX]\s*(\d+(?:[.,]\d+)?)\s*(kg|grs?|g)\b/i:/(\d{1,4})\s*[xX]\s*(\d+(?:[.,]\d+)?)\s*(ml|lts?|litros?|l)\b/i;
    const m=s.match(re);
    if(m){const n=parseInt(m[1],10),v=parseFloat(m[2].replace(',','.')),u=m[3].toLowerCase();
      const um=b==='g'?(/^kg$/.test(u)?v*1000:v):(/^ml$/.test(u)?v:v*1000);const q=n*um;
      if(n>=2&&q>0&&q<=200000)return {q,n,v,u:b==='g'?(/^kg$/.test(u)?'kg':'g'):(/^ml$/.test(u)?'ml':'L')};}}
  const q=revendaNomeQtd(s,uni);return q>0?{q,n:1,v:0,u:''}:null;}
// quanto UMA unidade vendida contém, em unidade-base: produto em un = 1; em ml/L/g/kg = a embalagem; sem embalagem, o que o nome diz; 0 = não se sabe
function revendaQtdBase(ins){if(!ins)return 1;const u=ins.uni||'un';if((BASE[u]||'un')==='un')return 1;const e=insEmb(ins);if(e)return e.qtd*(TO_BASE[u]||1);return revendaNomeQtd(ins.nome,u);}
function revendaSemConteudo(ins){return !!(ins&&ins.revenda&&!(revendaQtdBase(ins)>0));}
function revendaComps(ins){return [[ins.id,revendaQtdBase(ins)||1,ins.uni||'un']];}
// a ficha da dose é marcada só com revDose (sem f.revenda): assim uma aba ainda na versão antiga do app a trata como ficha comum e não a renomeia
function fRev(f){return !!(f&&(f.revenda||f.revDose));}
function fichaDoseDe(insId){return Object.values(DB.fichas||{}).find(f=>f&&f.revDose&&f.insumoId===insId)||null;}
// ficha que já é (ou viraria) a da dose: a marcada, senão uma ficha comum "… DOSE" que seja só este produto
function fichaDoseCandidata(insId){return fichaDoseDe(insId)||Object.values(DB.fichas||{}).find(x=>x&&!fRev(x)&&(x.comps||[]).length===1&&x.comps[0][0]===insId&&+x.comps[0][1]>1&&(x.porcoes||1)==1&&REV_DOSE_RE.test(x.nome||''))||null;}
function revendaDoseNome(ins){return (ins.nome||'')+' (dose '+nNum(+ins.doseMl||0)+' ml)';}
function revendaDoseSync(ins,extra){if(!ins)return null;const ml=+ins.doseMl||0;let d=fichaDoseDe(ins.id);
  if(!ins.revenda||!(ml>0)||BASE[ins.uni]!=='ml'){if(d){delete d.revDose;delete d.insumoId;delete d.nomeAuto;}return null;}
  if(!d){d=fichaDoseCandidata(ins.id);
    if(!d){d={id:uid(),nome:'',cat:'',porcoes:1,rendGramas:ml,rendUni:'ml',custoEmbalagem:0,precoVenda:0,precos:{},vendasMes:0,comps:[],criada:hoje(),nomeAuto:true};DB.fichas[d.id]=d;}
    d.revDose=true;d.insumoId=ins.id;}
  delete d.revenda;
  if(d.nomeAuto||!d.nome)d.nome=revendaDoseNome(ins);
  d.comps=[[ins.id,ml,'ml']];d.porcoes=1;
  if(extra){if(+extra.precoVenda>0||!(d.precoVenda>0))d.precoVenda=+extra.precoVenda||d.precoVenda||0;if(extra.codPdv)d.codPdv=String(extra.codPdv);if(extra.cat&&!d.cat)d.cat=extra.cat;}
  if(!d.cat){const g=fichaRevendaDe(ins.id);d.cat=(g&&g.cat)||ins.sub||ins.cat||'Revenda';}
  return d;}
function fichaRevendaDe(insId){return Object.values(DB.fichas||{}).find(f=>f&&f.revenda&&!f.revDose&&f.insumoId===insId)||null;}
// ficha que já é (ou viraria) o espelho: a marcada, senão uma ficha comum que seja só este produto ×1
function fichaRevendaCandidata(insId){return fichaRevendaDe(insId)||Object.values(DB.fichas||{}).find(x=>x&&!fRev(x)&&(x.comps||[]).length===1&&x.comps[0][0]===insId&&+x.comps[0][1]===1&&!REV_DOSE_RE.test(x.nome||''))||null;}
function revendaSync(ins,extra){if(!ins||!ins.revenda)return null;DB.fichas=DB.fichas||{};
  let f=fichaRevendaDe(ins.id);
  if(!f){f=fichaRevendaCandidata(ins.id);
    if(!f){f={id:uid(),nome:ins.nome,cat:'',porcoes:1,rendGramas:1,rendUni:ins.uni||'un',custoEmbalagem:0,precoVenda:0,precos:{},vendasMes:0,comps:[],criada:hoje()};DB.fichas[f.id]=f;}
    f.revenda=true;f.insumoId=ins.id;}
  f.nome=ins.nome;f.comps=revendaComps(ins);f.porcoes=1;
  if(extra){if(+extra.precoVenda>0||!(f.precoVenda>0))f.precoVenda=+extra.precoVenda||f.precoVenda||0;if(extra.codPdv)f.codPdv=String(extra.codPdv);if(extra.cat)f.cat=extra.cat;}
  if(!f.cat)f.cat=ins.sub||ins.cat||'Revenda';
  return f;}
function revendaDesfazer(insId){Object.values(DB.fichas||{}).forEach(f=>{if(fRev(f)&&f.insumoId===insId){delete f.revenda;delete f.revDose;delete f.insumoId;delete f.nomeAuto;}});}
function revendaNormalizar(){const fichas=DB.fichas||{};
  Object.values(fichas).forEach(f=>{if(!fRev(f))return;const ins=DB.insumos[f.insumoId];
    if(!ins){delete fichas[f.id];return;}
    if(!ins.revenda||(f.revDose&&(!(+ins.doseMl>0)||BASE[ins.uni]!=='ml'))){delete f.revenda;delete f.revDose;delete f.insumoId;delete f.nomeAuto;return;}
    if(f.revDose){delete f.revenda;if(f.nomeAuto||!f.nome)f.nome=revendaDoseNome(ins);f.comps=[[ins.id,+ins.doseMl,'ml']];}
    else{f.nome=ins.nome;f.comps=revendaComps(ins);}
    f.porcoes=1;});
  Object.values(DB.insumos||{}).forEach(i=>{if(!i||!i.revenda)return;if(!fichaRevendaDe(i.id))revendaSync(i);if(+i.doseMl>0&&BASE[i.uni]==='ml'&&!fichaDoseDe(i.id))revendaDoseSync(i);});}
function updRevenda(){const on=$('#i_revenda')&&$('#i_revenda').checked;const b=$('#i_revenda_box');if(b)b.style.display=on?'block':'none';
  const uni=($('#i_uni')||{}).value||'un';const vol=BASE[uni]==='ml',frac=(BASE[uni]||'un')!=='un';
  const cb=$('#i_rev_cont');if(cb)cb.style.display=(on&&frac)?'block':'none';
  const dw=$('#i_dose_wrap');if(dw)dw.style.display=(on&&vol)?'block':'none';
  // produto em ml/litro/peso vendido inteiro precisa do conteúdo da unidade: liga o "Como você compra" e sugere pelo nome
  if(on&&frac&&$('#i_emb_on')&&$('#i_emb_on').value!=='1'){$('#i_emb_on').value='1';
    if(!($('#i_emb_nome').value||'').trim())$('#i_emb_nome').value=vol?'garrafa':'pacote';
    if(!(parseFloat($('#i_emb_qtd').value)>0)){const q=revendaNomeQtd(($('#i_nome')||{}).value,uni);if(q>0)$('#i_emb_qtd').value=+(q/(TO_BASE[uni]||1)).toFixed(3);}
    updEmb();}
  updDose();}
function updDose(){const el=$('#i_dose_info');const bx=$('#i_dose_box');if(!bx)return;const on=!!($('#i_dose_on')&&$('#i_dose_on').checked);bx.style.display=on?'block':'none';if(!el)return;
  const uni=($('#i_uni')||{}).value||'un';const fb=TO_BASE[uni]||1;const ml=parseFloat(($('#i_dose_ml')||{}).value)||0;
  const embOn=$('#i_emb_on')&&$('#i_emb_on').value==='1';const per=embOn?(parseFloat(($('#i_emb_qtd')||{}).value)||0)*fb:0;
  const q=(parseFloat(($('#i_qtd')||{}).value)||1)*fb;const cml=q?moneyVal('i_preco')/q:0;
  el.innerHTML=(on&&ml>0)?`Custo da dose: <b style="color:var(--navy)">${fmtBRL(cml*ml)}</b>${per>0?` · cerca de <b>${nNum(Math.floor(per/ml*10)/10)}</b> doses por ${esc((($('#i_emb_nome')||{}).value||'garrafa').trim()||'garrafa')}`:''}`:'';}
function custoFicha(ficha){ // soma dos insumos da ficha (sem embalagem)
  return (ficha.comps||[]).reduce((s,c)=>{const ins=DB.insumos[c[0]];return s+(ins?custoInsumoBase(ins)*(c[1]||0):0);},0);
}
function custoProduto(ficha){ // custo por porção vendida = insumos/porção + embalagem
  return custoFicha(ficha)/(ficha.porcoes||1)+(ficha.custoEmbalagem||0);
}
function pesoFichaKg(ficha){ // peso total da receita em Kg (insumos de massa/volume)
  let g=0;(ficha.comps||[]).forEach(([id,q])=>{const ins=DB.insumos[id];if(!ins)return;const b=BASE[ins.uni];if(b==='g'||b==='ml')g+=(q||0);});
  return g/1000;
}
function custoPorKgFicha(ficha){ // custo de 1 Kg do prato pronto
  const kg=pesoFichaKg(ficha), ct=custoFicha(ficha);
  return kg>0? ct/kg : custoProduto(ficha);
}
function impostoVarPct(){return DB.fin.mei?0:(DB.fin.aliquota||0);}
function impostoMensal(fat){return DB.fin.mei?(DB.fin.impostoFixo||0):fat*((DB.fin.aliquota||0)/100);}
function regimeLabel(){if(DB.fin.mei)return 'MEI / DAS';return DB.fin.regime==='presumido'?'Lucro Presumido':DB.fin.regime==='lucroReal'?'Lucro Real':'Simples Nacional';}
/* ===== CANAIS DE VENDA (delivery / marketplace) =====
   Cada canal tem um id interno FIXO e um nome que é só rótulo. É o id que amarra o
   preço dentro da ficha (ficha.precos[id]), então renomear "iFood" para o delivery
   da cidade nos Parâmetros não desliga nada: as fichas continuam apontando pro mesmo
   canal. O balcão não é um canal — é o que sobra do mix (100 − soma dos deliveries). */
const CANAIS_MAX=3;
function canaisVenda(){const f=(DB&&DB.fin)||{};return Array.isArray(f.canais)?f.canais.filter(c=>c&&c.id):[];}
function canalPorId(id){return canaisVenda().find(c=>c.id===id)||null;}
function canalMix(c){return clamp(+(c&&c.mix)||0,0,100);}
function canalTaxa(c){return Math.max(0,+(c&&c.taxa)||0);}
function mixDelivery(){return clamp(canaisVenda().reduce((s,c)=>s+canalMix(c),0),0,100);}
function mixBalcao(){return 100-mixDelivery();}
function precoDoCanal(ficha,c){const v=+(((ficha&&ficha.precos)||{})[c.id])||0;return v>0?v:(+(ficha&&ficha.precoVenda)||0);}
function metricasCanal(ficha,canal){ // canal: 'balcao' | id de um canal de venda
  const custo=custoProduto(ficha);
  const c=(canal&&canal!=='balcao')?canalPorId(canal):null;
  const preco = c ? precoDoCanal(ficha,c) : (ficha.precoVenda||0);
  const comissao = c ? canalTaxa(c) : 0;
  const descPct=(comissao+impostoVarPct())/100;
  const mc = preco - custo - preco*descPct;       // margem de contribuição R$
  const mcPct = preco? mc/preco*100 : 0;
  const precoLiq = preco*(1-comissao/100);        // líquido após a comissão do canal
  const cmv = precoLiq>0? custo/precoLiq*100 : 0; // CMV sobre o líquido recebido
  return {preco,custo,comissaoPct:comissao,impostoPct:impostoVarPct(),mc,mcPct,cmv,markup:custo?preco/custo:0,canal:c||null};
}
function metricasFicha(ficha){ // mistura balcão + cada canal, ponderando pelo mix de cada um
  const cs=canaisVenda();
  const b=metricasCanal(ficha,'balcao');
  const porCanal=cs.map(c=>({canal:c,peso:canalMix(c)/100,m:metricasCanal(ficha,c.id)}));
  const partes=[{peso:mixBalcao()/100,m:b}].concat(porCanal);
  const precoBlend=partes.reduce((s,x)=>s+x.m.preco*x.peso,0);
  const mcBlend=partes.reduce((s,x)=>s+x.m.mc*x.peso,0);
  const cmvBlend=precoBlend?(b.custo/precoBlend*100):0;
  const vendas=ficha.vendasMes||0;
  // 'ifood' = 1º canal; mantido para telas que olham um canal de delivery só
  const primeiro=porCanal.length?porCanal[0].m:b;
  return {balcao:b,ifood:primeiro,canais:porCanal,custo:b.custo,precoBlend,mcBlend,cmvBlend,
    mcPctBlend:precoBlend?mcBlend/precoBlend*100:0,vendas,
    receita:precoBlend*vendas, mcTotal:mcBlend*vendas,
    health: healthFicha(b.cmv)};
}
// Classificação do CMV, limiar "excelente" = CMV alvo dos Parâmetros (padrão 30%); crítico acima de 35%
function cmvAlvoRef(){return DB.cmvAlvo||30;}
function cmvUpRef(){return cmvAlvoRef()+5;}
function cmvClasse(v){const a=cmvAlvoRef();return v<=a?'excelente':(v<=cmvUpRef()?'atencao':'critico');}
function cmvCorRef(v){const c=cmvClasse(v);return c==='excelente'?'var(--green)':c==='atencao'?'var(--amber)':'var(--red)';}
function healthFicha(cmv){const c=cmvClasse(cmv);return c==='excelente'?'saudavel':c;}
function fichasVendaveis(){return Object.values(DB.fichas);}
// INSS progressivo 2026 (Port. Interm. MPS/MF 13/2026). Faixas editáveis em fin.inssFaixas.
const INSS_FAIXAS_2026=[{ate:1621.00,aliq:7.5,ded:0},{ate:2902.84,aliq:9,ded:24.32},{ate:4354.27,aliq:12,ded:111.41},{ate:8475.55,aliq:14,ded:198.49}];
function inssFaixas(){return (DB.fin.inssFaixas&&DB.fin.inssFaixas.length)?DB.fin.inssFaixas:INSS_FAIXAS_2026;}
function inssProgressivo(bruto){if(!bruto||bruto<=0)return 0;const f=inssFaixas();let alq=f[f.length-1];for(const x of f){if(bruto<=x.ate){alq=x;break;}}return Math.max(0,bruto*(alq.aliq/100)-alq.ded);}
/* Campos personalizados da folha (horas extras, DSR, adicional, faltas…): definidos em fin.folhaCampos
   [{id,nome,tipo:'provento'|'desconto',base:bool}] e lançados por funcionário e mês em f.camposMes[ym][id]. */
function folhaCampos(){return (DB.fin&&DB.fin.folhaCampos)||[];}
function funcExtras(f,ym){ym=ym||ymNow();const vals=(f.camposMes&&f.camposMes[ym])||{};let provBase=0,provFora=0,desc=0;const det=[];
  folhaCampos().forEach(c=>{const v=+vals[c.id]||0;if(!v)return;det.push({nome:c.nome,tipo:c.tipo,valor:v});
    if(c.tipo==='desconto')desc+=v;else if(c.base===false)provFora+=v;else provBase+=v;});
  return {provBase,provFora,desc,prov:provBase+provFora,det};}
function custoFuncionario(f,ym){
  const ex=funcExtras(f,ym);
  const bruto=(f.salario||0)+(f.premio||0)+ex.provBase; // base de INSS/FGTS/provisões (inclui extras que entram na base)
  const porFora=(f.porFora||0)+ex.provFora;             // não entra na base (inclui extras marcados como fora da base)
  const beneficios=(f.beneficios||0)+((f.custoRefeicaoDia||0)*(f.diasTrabalhados||0)*(f.qtdVales||0))+(f.vt||0);
  const vales=f.vales||0;
  const consumo=(f.consumo||0)+ex.desc;                 // descontos personalizados (faltas, atrasos…)
  const regime=f.regime||'CLT';
  const isCLT=regime==='CLT';
  const inss=isCLT?inssProgressivo(bruto):(regime==='Sócio'?Math.min(bruto,8475.55)*((DB.fin.inssSocio||11)/100):0); // pró-labore: INSS 11% até o teto
  const fgts=isCLT?bruto*((DB.fin.encFGTS!=null?DB.fin.encFGTS:8)/100):0;
  const provPct=isCLT?(DB.fin.encProv!=null?DB.fin.encProv:PROV_PADRAO):0; // % de provisões vem das Configurações financeiras
  const prov=bruto*(provPct/100);
  const prov13=prov*(PROV_13/PROV_PADRAO), provFerias=prov-prov13;         // mantém a proporção 13º (8,33%) / terço de férias (2,78%)
  const inssPat=isCLT?bruto*((DB.fin.encINSS||0)/100):0;                   // INSS patronal, quando o regime exigir (Simples anexo IV, lucro presumido…)
  const liquido=bruto+porFora-vales-consumo-inss;
  const total=bruto+porFora+beneficios+fgts+prov+inssPat;     // custo da empresa
  return {bruto,porFora,beneficios,vales,consumo,inss,inssPat,fgts,prov13,provFerias,prov,encargos:fgts+prov+inssPat,liquido,total,base:bruto,benef:beneficios,extrasProv:ex.prov,extrasDesc:ex.desc,extrasDet:ex.det};
}
const PROV_13=8.33, PROV_FER=2.78, PROV_PADRAO=11.11; // provisões padrão: 13º (1/12) + terço constitucional de férias
function folhaTotal(){return (DB.fin.funcionarios||[]).reduce((s,f)=>s+custoFuncionario(f).total,0);}
function custoSocio(s){const real=s.proLabore||0;const decl=(s.proLaboreDeclarado!=null&&s.proLaboreDeclarado!=='')?s.proLaboreDeclarado:real;return real+decl*((DB.fin.inssSocio||11)/100);}
function proLaboreTotal(){return (DB.fin.funcionarios||[]).filter(f=>(f.regime||'')==='Sócio').reduce((s,f)=>s+custoFuncionario(f).total,0);} // sócios agora estão na folha
function custosEstruturais(){const f=DB.fin;let t=0;
  const im=f.imovel||{};t+=(im.aluguel||0)+((im.iptuAnual||0)/12);
  const u=f.utilidades||{};t+=(u.energia||0)+(u.agua||0)+(u.internet||0)+(u.telefone||0)+(u.alarme||0)+(u.seguranca||0);
  const sr=f.servicosRec||{};t+=(sr.dedetizacao||0)+(sr.lixo||0)+(sr.limpeza||0);
  const op=f.operacionais||{};t+=(op.gas||0)+(op.oleo||0)+(op.descartaveis||0);
  (f.servicosMensais||[]).forEach(s=>t+=(s.valor||0));
  (f.equipamentos||[]).forEach(e=>{const anos=(e.vidaUtilAnos||5)||5;t+=(e.valorPago||0)/(anos*12);});
  const si=f.sistemas||{};t+=(si.software||0)+(si.contabil||0)+(si.aluguelMaquininha||0);
  (f.veiculos||[]).forEach(v=>t+=(v.parcela||0)+((v.ipvaAnual||0)/12)+((v.seguroAnual||0)/12)+(v.combustivel||0));
  const mk=f.marketing||{};t+=(mk.agencia||0)+((mk.canais||[]).reduce((s,c)=>s+(c.valor||0),0))+((mk.brindeUnit||0)*(mk.brindeQtd||0));
  return t;}
/* Custos Fixos ARQUIVADO (04/12/2026): a aba saiu do Financeiro e o cadastro deixou de gerar contas a pagar e de entrar nos cálculos
   (ponto de equilíbrio, resultado estimado). Os cadastros continuam guardados em DB.fin.custosFixos, intactos, e as contas já geradas
   ficam em Contas a Pagar. Para religar, troque para false. Todo cálculo lê por custosFixosAtivos(), nunca DB.fin.custosFixos direto. */
const CUSTOS_FIXOS_ARQUIVADO=true;
function custosFixosAtivos(){return CUSTOS_FIXOS_ARQUIVADO?[]:(DB.fin.custosFixos||[]);}
function custosFixosTotais(){
  const desp=custosFixosAtivos().reduce((s,d)=>s+(d.valor||0),0);
  const prov=(DB.fin.provisoes||[]).reduce((s,d)=>s+(d.valor||0),0);
  return desp+folhaTotal()+prov; // folhaTotal já inclui sócios; estruturais espelhados em custosFixos
}
