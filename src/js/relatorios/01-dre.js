/* ===================== DRE ===================== */
function dreCustosDetalhe(){
  const f=DB.fin||{}; const g=[];
  const pessoal=[];
  (f.funcionarios||[]).forEach(x=>pessoal.push([`${x.nome||'Funcionário'}${x.cargo?' · '+x.cargo:''}`,custoFuncionario(x).total]));
  (f.socios||[]).forEach(x=>pessoal.push([`${x.nome||'Sócio'} · pró-labore`,custoSocio(x)]));
  if(pessoal.length)g.push(['Pessoal e sócios',pessoal]);
  const infra=[];const im=f.imovel||{};
  if(im.aluguel)infra.push(['Aluguel',im.aluguel]); if(im.iptuAnual)infra.push(['IPTU (1/12)',im.iptuAnual/12]);
  const u=f.utilidades||{};[['Energia elétrica',u.energia],['Água / esgoto',u.agua],['Internet',u.internet],['Telefone',u.telefone],['Alarme',u.alarme],['Segurança / ronda',u.seguranca]].forEach(([n,v])=>{if(v)infra.push([n,v]);});
  const sr=f.servicosRec||{};[['Dedetização',sr.dedetizacao],['Lixo especial',sr.lixo],['Material de limpeza',sr.limpeza]].forEach(([n,v])=>{if(v)infra.push([n,v]);});
  const op=f.operacionais||{};[['Gás de cozinha',op.gas],['Óleo / gordura',op.oleo],['Descartáveis',op.descartaveis]].forEach(([n,v])=>{if(v)infra.push([n,v]);});
  (f.servicosMensais||[]).forEach(s=>{if(s.valor)infra.push([s.desc||'Serviço',s.valor]);});
  if(infra.length)g.push(['Infraestrutura',infra]);
  const ativos=[];
  (f.equipamentos||[]).forEach(e=>{const dep=(e.valorPago||0)/(((e.vidaUtilAnos||5)||5)*12);if(dep)ativos.push([`${e.nome||'Equipamento'} · depreciação`,dep]);});
  const si=f.sistemas||{};[['Software / sistema',si.software],['Serviços contábeis',si.contabil],['Aluguel maquininha',si.aluguelMaquininha]].forEach(([n,v])=>{if(v)ativos.push([n,v]);});
  (f.veiculos||[]).forEach(v=>{const m=(v.parcela||0)+((v.ipvaAnual||0)/12)+((v.seguroAnual||0)/12)+(v.combustivel||0);if(m)ativos.push([v.nome||'Veículo',m]);});
  if(ativos.length)g.push(['Ativos e veículos',ativos]);
  const mk=f.marketing||{};const market=[];
  if(mk.agencia)market.push(['Agência / freelancer',mk.agencia]);
  (mk.canais||[]).forEach(c=>{if(c.valor)market.push([c.nome||'Canal de mídia',c.valor]);});
  const brindes=(mk.brindeUnit||0)*(mk.brindeQtd||0);if(brindes)market.push(['Brindes',brindes]);
  if(market.length)g.push(['Marketing e vendas',market]);
  const outros=[];
  custosFixosAtivos().forEach(x=>{if(x.valor)outros.push([x.nome||'Custo fixo',x.valor]);});
  (f.provisoes||[]).forEach(x=>{if(x.valor)outros.push([x.nome||'Provisão',x.valor]);});
  if(outros.length)g.push(['Outros custos e provisões',outros]);
  return g;
}
