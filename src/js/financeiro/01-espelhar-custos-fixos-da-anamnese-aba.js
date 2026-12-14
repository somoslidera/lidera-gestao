/* ===== Espelhar custos fixos da anamnese → aba Custos Fixos ===== */
function anamneseFixosItens(){
  const f=DB.fin,out=[];
  const add=(src,nome,grupo,sub,valor)=>{if(valor>0)out.push({src,nome,grupo,sub,valor:Math.round(valor*100)/100});};
  const im=f.imovel||{};
  add('ana_aluguel','Aluguel','Despesas Prediais','Aluguel',im.aluguel||0);
  add('ana_iptu','IPTU (rateio mensal)','Despesas Prediais','IPTU',(im.iptuAnual||0)/12);
  const u=f.utilidades||{};
  add('ana_energia','Energia elétrica','Utilidades','Energia Elétrica',u.energia||0);
  add('ana_agua','Água / esgoto','Utilidades','Água / Esgoto',u.agua||0);
  add('ana_internet','Internet','Utilidades','Telefonia / Internet',u.internet||0);
  add('ana_telefone','Telefone','Utilidades','Telefonia / Internet',u.telefone||0);
  add('ana_alarme','Alarme','Despesas Gerais','Despesas Diversas',u.alarme||0);
  add('ana_seguranca','Segurança / ronda','Despesas Gerais','Despesas Diversas',u.seguranca||0);
  const sr=f.servicosRec||{};
  add('ana_dedetizacao','Dedetização','Terceiros','Limpeza / Higiene',sr.dedetizacao||0);
  add('ana_lixo','Lixo especial','Terceiros','Limpeza / Higiene',sr.lixo||0);
  add('ana_limpeza','Material de limpeza','Materiais','Material de Limpeza',sr.limpeza||0);
  const op=f.operacionais||{};
  add('ana_gas','Gás de cozinha','Utilidades','Gás',op.gas||0);
  add('ana_oleo','Óleo / gordura','CMV','Produtos Extras',op.oleo||0);
  add('ana_descartaveis','Descartáveis','CMV','Embalagens',op.descartaveis||0);
  (f.servicosMensais||[]).forEach((s,i)=>add('ana_servm_'+i,s.desc||'Serviço mensal','Despesas Gerais','Despesas Diversas',s.valor||0));
  (f.equipamentos||[]).forEach((e,i)=>{const anos=(e.vidaUtilAnos||5)||5;add('ana_equip_'+i,(e.nome||'Equipamento')+' (depreciação)','Despesas Gerais','Investimentos',(e.valorPago||0)/(anos*12));});
  const si=f.sistemas||{};
  add('ana_software','Software / sistema','Terceiros','Informática / TI',si.software||0);
  add('ana_contabil','Serviços contábeis','Terceiros','Contabilidade',si.contabil||0);
  add('ana_maquininha','Aluguel maquininha','Despesas Financeiras','Taxas de Cartões',si.aluguelMaquininha||0);
  (f.veiculos||[]).forEach((v,i)=>add('ana_veic_'+i,(v.nome||'Veículo'),'Despesas Gerais','Despesas Diversas',(v.parcela||0)+((v.ipvaAnual||0)/12)+((v.seguroAnual||0)/12)+(v.combustivel||0)));
  const mk=f.marketing||{};
  add('ana_mkt_agencia','Agência / freelancer mkt','Publicidade','Marketing Digital',mk.agencia||0);
  (mk.canais||[]).forEach((c,i)=>add('ana_mkt_canal_'+i,c.nome||'Mídia / tráfego','Publicidade','Publicidade e Propaganda',c.valor||0));
  add('ana_mkt_brinde','Brindes','Publicidade','Publicidade e Propaganda',(mk.brindeUnit||0)*(mk.brindeQtd||0));
  return out;
}
function syncAnamneseCustosFixos(){
  DB.fin.custosFixos=DB.fin.custosFixos||[];
  const itens=anamneseFixosItens(),srcs=new Set(itens.map(x=>x.src));
  // remove linhas automáticas cuja origem sumiu (valor zerado / item removido na anamnese)
  DB.fin.custosFixos=DB.fin.custosFixos.filter(r=>!(r.auto&&!srcs.has(r.src)));
  itens.forEach(it=>{
    const r=DB.fin.custosFixos.find(x=>x.auto&&x.src===it.src);
    if(r){r.nome=it.nome;r.grupo=it.grupo;r.sub=it.sub;r.valor=it.valor;} // preserva diaVenc definido na aba
    else DB.fin.custosFixos.push({id:uid(),auto:true,src:it.src,nome:it.nome,grupo:it.grupo,sub:it.sub,valor:it.valor,diaVenc:0,desde:ymNow()});
  });
}
