/* ============================================================
   LIDERA GESTÃO v2, gestão financeira p/ restaurante
   Precificação consciente por canal · Programa Lucro e Liberdade
   ============================================================ */
const STORE_KEY='lidera_gestao_v12';
const fmtBRL=v=>(isFinite(v)?v:0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const fmtN=(v,d=0)=>(isFinite(v)?v:0).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const fmtPct=v=>fmtN(isFinite(v)?v:0,1)+'%';
/* máscara de moeda nos inputs: R$ na frente + milhar/decimal */
const fmtMoneyInput=n=>(isFinite(n)?n:0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
/* valor UNITÁRIO aceita até 4 casas (nota com "106,1604"): não usa a máscara de centavos, que empurrava os dígitos (106,1604 virava 10.616,04) */
const fmtUnitInput=n=>(isFinite(n)?n:0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:4});
function lmVunInput(i,el){const r=lancDraft[i];if(!r)return;el.value=el.value.replace(/[^\d.,]/g,'');r.vun=parseNumBR(el.value);r.vunStr=el.value;lmRecalc(i);}
function lmVunBlur(i,el){const r=lancDraft[i];if(!r)return;el.value=r.vunStr=fmtUnitInput(+r.vun||0);}
function moneyMask(el){let d=(el.value||'').replace(/\D/g,'');if(d==='')d='0';const v=parseInt(d,10)/100;el.value=fmtMoneyInput(v);return v;}
function moneyVal(id){const el=document.getElementById(id);if(!el)return 0;return parseFloat((el.value||'0').replace(/\./g,'').replace(',','.'))||0;}
const uid=()=>Math.random().toString(36).slice(2,9);
const $=s=>document.querySelector(s);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

const UNIDADES=['g','ml','un','kg','L'];                       // 5 unidades oficiais
const BASE={kg:'g',g:'g',L:'ml',ml:'ml',un:'un'};
const TO_BASE={kg:1000,g:1,L:1000,ml:1,un:1};
const USYM={g:'gr',ml:'ml',un:'un',kg:'kg',L:'lt'};           // símbolo da unidade de compra
const BSYM={g:'gr',ml:'ml',un:'un'};                          // símbolo da unidade-base
const ULABEL={g:'Gramas (gr)',ml:'Mililitros (ml)',un:'Unidade (un)',kg:'Quilogramas (kg)',L:'Litros (lt)'};
function uSym(u){return USYM[u]||u;}
function bSym(u){return BSYM[BASE[u]]||BASE[u]||'';}
const DEF_CAT_INSUMO=['Proteínas','Laticínios','Grãos','Legumes','Hortifruti','Molhos','Temperos','Óleos','Vinhos','Bebidas','Padaria','Congelados','Mercearia','Embalagens'];
const DEF_CAT_PRATO=['Prato Principal','Entrada','Acompanhamento','Sobremesa','Drinks, Coquetéis e Sucos','Lanches'];
const CAT_INSUMO=DEF_CAT_INSUMO, CAT_FICHA=DEF_CAT_PRATO;     // aliases (compat.)
function dbCats(){DB.cats=DB.cats||{insumo:[],prato:[]};DB.cats.insumo=DB.cats.insumo||[];DB.cats.prato=DB.cats.prato||[];return DB.cats;}
const ordPt=arr=>(arr||[]).slice().sort((a,b)=>(''+a).localeCompare((''+b),'pt',{sensitivity:'base'}));
function catPratoEmUso(c){return Object.values(DB.fichas||{}).concat(Object.values(DB.modulares||{})).filter(f=>f&&((f.cat||'')+'').trim()===c).length;}
function catPratoSync(){const c=dbCats().prato;Object.values(DB.fichas||{}).concat(Object.values(DB.modulares||{})).forEach(f=>{const x=((f&&f.cat)||'')+'';const v=x.trim();if(v&&!DEF_CAT_PRATO.includes(v)&&!c.includes(v))c.push(v);});}
function catList(t){if(t==='prato')catPratoSync();const def=t==='prato'?DEF_CAT_PRATO:DEF_CAT_INSUMO;const cst=dbCats()[t]||[];return ordPt([...def,...cst.filter(c=>!def.includes(c))]);}
function isCatPadrao(t,c){return (t==='prato'?DEF_CAT_PRATO:DEF_CAT_INSUMO).includes(c);}
function subOptionsCMV(sel){nfeEnsureCats();const subs=ordPt(((DB.categorias['CMV']||{subs:[]}).subs)||[]);if(sel&&!subs.includes(sel))subs.unshift(sel);return `<option value="">— subcategoria —</option>`+subs.map(x=>`<option ${x===sel?'selected':''}>${esc(x)}</option>`).join('');}
function catOptions(t,sel){const list=catList(t).slice();if(sel&&!list.includes(sel))list.unshift(sel);return `<option value="">— categoria —</option>`+list.map(c=>`<option ${c===sel?'selected':''}>${esc(c)}</option>`).join('');}
function fornOptions(sel){const fs=(DB.fin&&DB.fin.fornecedores)||[];let names=fs.map(f=>f.nome).filter(Boolean);if(sel&&!names.includes(sel))names.push(sel);names=ordPt(names);return `<option value="">— sem fornecedor —</option>`+names.map(nm=>`<option ${nm===sel?'selected':''}>${esc(nm)}</option>`).join('');}
function fornDatalist(){return `<datalist id="forn_dl">${((DB.fin&&DB.fin.fornecedores)||[]).map(f=>`<option value="${esc(f.nome)}"></option>`).join('')}</datalist>`;}
function ensureFornecedor(nome){nome=(nome||'').trim();if(!nome)return;DB.fin=DB.fin||{};DB.fin.fornecedores=DB.fin.fornecedores||[];if(!DB.fin.fornecedores.some(f=>(f.nome||'').toLowerCase()===nome.toLowerCase()))DB.fin.fornecedores.push({id:uid(),nome,contato:''});}

let DB=load();
function load(){try{const d=JSON.parse(localStorage.getItem(STORE_KEY));if(d&&d.insumos)return d;}catch(e){}return seed();}
function save(){try{if(typeof bolColher==='function')bolColher();}catch(e){}   // boleto informado no lançamento vira registro em DB.boletos antes de gravar
  if(typeof CLOUD!=='undefined'&&CLOUD){pushCloud();renderFoot();return;}try{localStorage.setItem(STORE_KEY,JSON.stringify(DB));}catch(e){if(window.toast)toast('Não foi possível salvar (armazenamento cheio ou bloqueado)');}renderFoot();}
async function saveNow(){clearTimeout(window._cloudT);renderFoot();
  if(typeof CLOUD!=='undefined'&&CLOUD&&typeof sb!=='undefined'&&sb&&typeof ORG!=='undefined'&&ORG){
    bkpGravar();
    if(CLOUD_CONFLICT){setSaveStatus('conflict');avisarConflito();return false;}
    setSaveStatus('saving');_mergeHouve=false;
    const r=await cloudCommit();
    if(r==='saved'){bkpLimpar();setSaveStatus('saved');if(_mergeHouve)toast('Alterações de outra pessoa foram mescladas');return true;}
    if(r==='error'){setSaveStatus('error');scheduleRetry();return false;}
    CLOUD_CONFLICT=true;setSaveStatus('conflict');avisarConflito();return false;
  }
  try{localStorage.setItem(STORE_KEY,JSON.stringify(DB));}catch(e){}
  return true;}
function seed(){
  const i={};
  const mk=(nome,cat,uni,valorPago,qtd)=>{const id=uid();i[id]={id,nome,cat,tipo:'pronto',uni,preco:valorPago,qtd};return id;};
  const mkp=(nome,cat,uni,rendimento,comps)=>{const id=uid();i[id]={id,nome,cat,tipo:'preparado',uni,rendimento,comps};return id;};
  const carne=mk('Carne bovina (acém)','Proteínas','kg',38.90,1);
  const frango=mk('Filé de frango','Proteínas','kg',19.50,1);
  const queijo=mk('Queijo mussarela','Laticínios','kg',42.00,1);
  const pao=mk('Pão de hambúrguer','Padaria','un',1.20,1);
  const batata=mk('Batata congelada','Congelados','kg',12.90,1);
  const alface=mk('Alface','Hortifruti','kg',12.00,1);
  const tomate=mk('Tomate','Hortifruti','kg',8.90,1);
  const massa=mk('Massa fresca','Padaria','kg',16.00,1);
  const molhoT=mk('Molho de tomate (lata)','Mercearia','kg',9.50,1);
  const oleo=mk('Óleo','Óleos','L',7.90,1);
  const maionese=mk('Maionese','Mercearia','kg',14.00,1);
  const mostarda=mk('Mostarda','Mercearia','kg',12.00,1);
  const ketchup=mk('Ketchup','Mercearia','kg',11.00,1);
  // INSUMO PREPARADO (produzido na casa), rende 1000g
  const molhoEsp=mkp('Molho especial da casa','Molhos','g',1000,[[maionese,600],[ketchup,250],[mostarda,150]]);
  // estoque (mín/atual na unidade de compra) e fornecedor, exemplo
  const est=(id,forn,min,atual)=>{const o=i[id];o.fornecedor=forn;o.estoqueMin=min;o.estoqueAtual=atual;};
  est(carne,'Lojão das Carnes',8,3); est(frango,'Lojão das Carnes',6,6); est(queijo,'Karne e Keijo',4,1);
  est(pao,'Padaria Central',120,40); est(batata,'Karne e Keijo',10,4); est(alface,'Hortifruti do Zé',5,2);
  est(tomate,'Hortifruti do Zé',6,5); est(massa,'Distribuidora Central',8,3); est(molhoT,'Distribuidora Central',6,2);
  est(oleo,'Distribuidora Central',5,2); est(maionese,'Distribuidora Central',4,3); est(mostarda,'Distribuidora Central',2,2); est(ketchup,'Distribuidora Central',3,1);

  const f={};
  const mkf=(nome,cat,o)=>{const id=uid();f[id]=Object.assign({id,nome,cat,porcoes:1,custoEmbalagem:0,precoVenda:0,precoIfood:0,vendasMes:0,tempoPreparo:0,utensilios:'',modoPreparo:[],padraoFinalizacao:'',foto:'',comps:[]},o);return id;};
  mkf('Burger Clássico','Lanches',{custoEmbalagem:0.85,precoVenda:32,precoIfood:38,vendasMes:1100,tempoPreparo:8,utensilios:'Chapa, espátula, pinça',modoPreparo:['Temperar e moldar o blend de 180g.','Selar na chapa ~2 min por lado.','Montar: pão, blend, queijo, molho e alface.'],padraoFinalizacao:'Servir em até 3 min com o pão levemente tostado.',comps:[[carne,180],[pao,1],[queijo,40],[alface,20],[molhoEsp,18]]});
  mkf('Burger Frango Crispy','Lanches',{custoEmbalagem:0.85,precoVenda:29,precoIfood:35,vendasMes:680,tempoPreparo:9,comps:[[frango,160],[pao,1],[queijo,30],[alface,20],[oleo,30],[molhoEsp,15]]});
  mkf('Porção Batata Frita','Acompanhamentos',{custoEmbalagem:0.85,precoVenda:24,precoIfood:28,vendasMes:960,tempoPreparo:6,comps:[[batata,300],[oleo,40]]});
  mkf('Massa ao Sugo','Pratos',{custoEmbalagem:1.20,precoVenda:38,precoIfood:44,vendasMes:290,tempoPreparo:14,comps:[[massa,200],[molhoT,150],[queijo,40],[tomate,60]]});
  mkf('Salada Caesar','Entradas',{custoEmbalagem:1.20,precoVenda:26,precoIfood:30,vendasMes:160,tempoPreparo:10,comps:[[frango,120],[alface,80],[tomate,50],[molhoEsp,20]]});

  return {
    insumos:i, fichas:f,
    fin:{regime:'simples', aliquota:6, impostoFixo:75, comissaoIfood:27, taxaCartao:2.5,
      custosFixos:[
        {id:uid(),nome:'Aluguel',valor:6500,grupo:'Infraestrutura'},
        {id:uid(),nome:'Energia + Água + Gás',valor:2600,grupo:'Infraestrutura'},
        {id:uid(),nome:'Internet',valor:120,grupo:'Infraestrutura'},
        {id:uid(),nome:'Marketing',valor:1500,grupo:'Admin e Mkt'}],
      provisoes:[{id:uid(),nome:'Reserva trabalhista (CLT)',valor:1400},{id:uid(),nome:'Depreciação equipamentos',valor:300}],
      funcionarios:[{id:uid(),nome:'Cozinheiro 1',cargo:'Cozinha',salario:2500},{id:uid(),nome:'Cozinheiro 2',cargo:'Cozinha',salario:4000}],
      socios:[{id:uid(),nome:'Sócio 1',proLabore:10000},{id:uid(),nome:'Sócio 2',proLabore:10000}],
      meiosPagamento:[{id:uid(),nome:'Banricompras Crédito',tipo:'Crédito',taxa:2.99},{id:uid(),nome:'Banricompras Débito',tipo:'Débito',taxa:1.99},{id:uid(),nome:'iFood',tipo:'Marketplace',taxa:27}],
      fornecedores:[{id:uid(),nome:'Distribuidora Central',contato:'(51) 99999-0000'},{id:uid(),nome:'Hortifruti do Zé',contato:'(51) 98888-0000'}],
      contasBancarias:[{id:uid(),nome:'Conta Corrente',saldo:12500}],
      contasPagar:[
        {id:uid(),descricao:'Aluguel · junho',valor:6500,categoria:'Infraestrutura',vencimento:'2026-06-15',pago:false},
        {id:uid(),descricao:'Fornecedor · Distribuidora Central',valor:8200,categoria:'Insumos',vencimento:'2026-06-12',pago:false},
        {id:uid(),descricao:'Energia + Água + Gás',valor:2600,categoria:'Infraestrutura',vencimento:'2026-06-20',pago:false},
        {id:uid(),descricao:'Internet',valor:120,categoria:'Infraestrutura',vencimento:'2026-06-22',pago:false}],
      contasReceber:[
        {id:uid(),descricao:'Repasse iFood · semana',valor:15770,categoria:'Vendas',vencimento:'2026-06-18',recebido:false},
        {id:uid(),descricao:'Evento corporativo',valor:3200,categoria:'Vendas',vencimento:'2026-06-25',recebido:false}]},
    fat:{lancado:0, mixIfood:35},
    cmvAlvo:30,
    equipe:[{id:uid(),nome:'Gerente Geral',email:'gerente@restaurante.com',senha:''}],
    conta:{restaurante:'Restaurante Lidera',nome:'',email:'contato@somoslidera.com.br',telefone:'',cpf:'',nascimento:''},
    buffet:{precoVendaKg:'89.90', cubas:[
      {id:uid(),fichaId:Object.keys(f)[2],pesoKg:'4',x:28,y:36,w:104,h:74,rot:0},
      {id:uid(),fichaId:Object.keys(f)[3],pesoKg:'3',x:152,y:36,w:104,h:74,rot:0},
      {id:uid(),fichaId:Object.keys(f)[4],pesoKg:'2.5',x:276,y:36,w:104,h:74,rot:0}]},
    cmvRegistros:[
      {id:uid(),data:'2026-05-08',ei:10000,compras:10000,ef:2000,vendas:60000},
      {id:uid(),data:'2026-05-22',ei:2000,compras:11500,ef:2800,vendas:64000},
      {id:uid(),data:'2026-06-05',ei:2800,compras:12200,ef:3100,vendas:66000}]
  };
}

/* ===================== MOTOR DE CÁLCULO ===================== */
function custoInsumoBase(ins,_seen){ // custo por 1 unidade-base (g/ml/un) do insumo
  if(!ins) return 0;
  if(ins.tipo==='preparado'){ // sub-receita: soma dos ingredientes ÷ rendimento
    _seen=_seen||new Set(); if(_seen.has(ins.id)) return 0; _seen.add(ins.id); // anti-ciclo
    let total=0;(ins.comps||[]).forEach(([cid,q])=>{const c=DB.insumos[cid];if(c)total+=custoInsumoBase(c,_seen)*(q||0);});
    _seen.delete(ins.id); // a trava é do caminho (ciclo): a mesma base pode entrar por dois ingredientes e custa nas duas vezes
    const baseQty=(ins.rendimento||1)*(TO_BASE[ins.uni]||1);
    return baseQty? total/baseQty : 0;
  }
  const totalBase=(ins.qtd||1)*(TO_BASE[ins.uni]||1);
  return totalBase? ins.preco/totalBase : 0;
}
