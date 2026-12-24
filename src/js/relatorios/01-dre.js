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
/* ----- Gráfico ao longo do tempo (#318): sub-aba Tabela · Gráfico no DRE e no Fluxo de Caixa -----
   Só exibição: os números saem das mesmas funções da tabela (dreDe → dreLanc/dreLancIntervalo no DRE; liqDe, via liqTodas e os
   mesmos movimentos da tabela, no Fluxo) e nada é gravado no DB. Um ponto por período do mesmo "Ver por" da tabela.
   Comparar com: nenhum, o período anterior ou o mesmo período do ano anterior (linha tracejada da mesma cor).
   Vista, linhas escolhidas e comparação ficam no aparelho (flow_graf_<tela>, flow_graf_<tela>_s, flow_graf_<tela>_cmp). */
const GRAF_SERIES={
  dre:[['rec','Receita','var(--d-rec,var(--navy))'],['cmv','CMV','var(--d-desp,var(--gold))'],['cmo','Mão de obra','var(--amber)'],['desp','Despesas totais','var(--red)'],['lucro','Lucro líquido','var(--green)']],
  fluxo:[['ent','Entradas','var(--d-rec,var(--navy))'],['sai','Saídas','var(--d-desp,var(--gold))'],['sal','Saldo do período','var(--green)']]};
const GRAF_PADRAO={dre:['rec','cmv','lucro'],fluxo:['ent','sai','sal']};
const GRAF_CMP=[['','Nenhum'],['ant','Período anterior'],['ano','Mesmo período do ano anterior']];
const GRAF_N={dia:14,semana:12,mes:12,tri:8,sem:6,ano:5};   // quantos períodos o gráfico do DRE mostra, terminando no escolhido
function grafLS(k,v){try{if(v===undefined)return localStorage.getItem(k)||'';localStorage.setItem(k,v);}catch(e){}return '';}
function grafVista(t){return grafLS('flow_graf_'+t)==='grafico'?'grafico':'tabela';}
function grafRedesenha(t){if(t==='dre')viewDRE();else viewFinanceiro();}
function grafSetVista(t,v){grafLS('flow_graf_'+t,v==='grafico'?'grafico':'tabela');grafRedesenha(t);}
function grafSeries(t){const ok=GRAF_SERIES[t].map(s=>s[0]);const v=grafLS('flow_graf_'+t+'_s').split(',').filter(k=>ok.includes(k));return v.length?v:GRAF_PADRAO[t].slice();}
function grafSerie(t,k){let s=grafSeries(t);if(s.includes(k)){if(s.length<2)return;s=s.filter(x=>x!==k);}else s.push(k);grafLS('flow_graf_'+t+'_s',s.join(','));grafRedesenha(t);}
function grafCmp(t){const v=grafLS('flow_graf_'+t+'_cmp');return GRAF_CMP.some(([k])=>k===v)?v:'';}
function grafSetCmp(t,v){grafLS('flow_graf_'+t+'_cmp',GRAF_CMP.some(([k])=>k===v)?v:'');grafRedesenha(t);}
function grafSubabasHTML(t){return subabasHTML([['tabela','Tabela'],['grafico','Gráfico']],grafVista(t),k=>`grafSetVista('${t}','${k}')`,{cls:'graf-subabas no-print',rot:t==='dre'?'Ver o DRE em':'Ver o Fluxo de Caixa em'});}
/* o período de comparação de p: o anterior da mesma visão, ou o que contém a mesma data um ano antes */
function grafPerCmp(p,cmp){if(cmp==='ant')return agrAnterior(p);
  const y=+p.de.slice(0,4)-1,md=p.de.slice(5)==='02-29'?'02-28':p.de.slice(5);return agrPeriodo(y+'-'+md,p.agr);}
function grafRotCurto(p){if(p.agr==='dia'||p.agr==='semana')return fmtDataBR(p.de).slice(0,5);
  if(p.agr==='mes'){const n=mesNomeYM(p.ym);return n.slice(0,3)+'/'+p.ym.slice(2,4);}
  if(p.agr==='tri')return p.rot.replace('º tri/20','ºT/');if(p.agr==='sem')return p.rot.replace('º sem/20','ºS/');return p.rot;}
function grafCmpRot(cmp){return cmp==='ant'?'período anterior':'mesmo período do ano anterior';}
/* barra de controles: linhas mostradas (chips com a cor da linha) e Comparar com */
function grafCtrlHTML(t){const on=grafSeries(t),cmp=grafCmp(t);
  return `<div class="fx-bar graf-ctrl"><span class="fx-rot">Linhas</span><div class="pill-filter graf-series" role="group" aria-label="Linhas do gráfico" style="flex-wrap:wrap;overflow:visible">${GRAF_SERIES[t].map(([k,l,c])=>`<button type="button" data-graf-s="${k}" class="${on.includes(k)?'on':''}" aria-pressed="${on.includes(k)}" onclick="grafSerie('${t}','${k}')"><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${c};box-shadow:0 0 0 1.5px currentColor;margin-right:7px;vertical-align:0"></i>${l}</button>`).join('')}</div>
    <span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap"><label class="fx-rot" for="graf_cmp_${t}">Comparar com</label><select id="graf_cmp_${t}" class="input graf-cmp" style="max-width:260px" onchange="grafSetCmp('${t}',this.value)">${GRAF_CMP.map(([k,l])=>`<option value="${k}"${cmp===k?' selected':''}>${l}</option>`).join('')}</select></span></div>`;}
/* desenho: pts = [{p, v:{serie:valor}, c?:{serie:valor}, cp?:período de comparação}]; linhas por série, comparação tracejada */
function grafSvgHTML(t,pts,cmp){const mob=ehMobile(),W=mob?360:Math.round(Math.min(1400,Math.max(760,((document.getElementById('view')||{}).clientWidth||innerWidth||1200)-120))),H=mob?220:270,fs=mob?10.5:12.5,   // desktop: viewBox ~ largura do cartão, desenho em escala 1 (sem inchar fonte e altura)
  axL=mob?44:58,pad=12,top=14,base=H-fs-14;
  const ss=GRAF_SERIES[t].filter(s=>grafSeries(t).includes(s[0]));
  const vals=[0];pts.forEach(pt=>ss.forEach(([k])=>{vals.push(pt.v[k]||0);if(pt.c)vals.push(pt.c[k]||0);}));
  let mx=Math.max(...vals),mn=Math.min(...vals);if(mx===mn)mx=mn+1;
  const bruto=(mx-mn)/4,ord=Math.pow(10,Math.floor(Math.log10(bruto))),pas=[1,2,2.5,5,10].map(f=>f*ord).find(v=>v>=bruto)||10*ord;   // passo redondo da grade
  mx=Math.ceil(mx/pas-1e-9)*pas;mn=Math.floor(mn/pas+1e-9)*pas;const marcas=[];for(let v=mn;v<=mx+pas/2;v+=pas)marcas.push(v);
  const n=pts.length,slot=(W-axL-pad)/Math.max(n,1),x=i=>axL+slot*i+slot/2,y=v=>base-(v-mn)/(mx-mn)*(base-top);
  const grade=marcas.map(v=>{return `<line x1="${axL}" x2="${W-pad}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)" stroke-dasharray="3 4"/><text x="${axL-6}" y="${(y(v)+3.5).toFixed(1)}" text-anchor="end" font-size="${fs-1}" fill="var(--soft)">${Math.abs(v)<0.005?'0':fmtMil(v).replace('R$ ','')}</text>`;}).join('')
    +(mn<0?`<line x1="${axL}" x2="${W-pad}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="var(--ink)" stroke-opacity=".45"/>`:'');
  const cada=Math.max(1,Math.ceil(n/(mob?6:12)));
  const eixo=pts.map((pt,i)=>(n-1-i)%cada?'':`<text x="${x(i).toFixed(1)}" y="${H-6}" text-anchor="middle" font-size="${fs}" fill="var(--muted)">${esc(grafRotCurto(pt.p))}</text>`).join('');
  const linha=(k,l,c,ehCmp)=>{const pv=pts.map((pt,i)=>({i,pt,v:ehCmp?(pt.c?pt.c[k]||0:0):(pt.v[k]||0)}));
    const d=pv.map((o,j)=>(j?'L':'M')+x(o.i).toFixed(1)+' '+y(o.v).toFixed(1)).join(' ');
    return `<g data-graf-serie="${k}" data-graf-cmp="${ehCmp?1:0}">${n>1?`<path d="${d}" fill="none" stroke="${c}" stroke-width="${ehCmp?1.8:2.4}"${ehCmp?' stroke-dasharray="6 5" stroke-opacity=".75"':''} stroke-linejoin="round" stroke-linecap="round"/>`:''}${pv.map(o=>{const rot=ehCmp?o.pt.cp.rot:o.pt.p.rot;
      return `<circle cx="${x(o.i).toFixed(1)}" cy="${y(o.v).toFixed(1)}" r="${ehCmp?2.6:mob?3.4:3.8}" fill="${ehCmp?'var(--card,#fff)':c}" stroke="${c}" stroke-width="1.6" data-graf-k="${esc(o.pt.p.k)}" data-graf-v="${(+o.v).toFixed(2)}"><title>${esc(l)} · ${esc(rot)}${ehCmp?' ('+grafCmpRot(cmp)+')':''}: ${fmtBRL(o.v)}</title></circle>`;}).join('')}</g>`;};
  const leg=`<div class="dsh-legend graf-leg" style="flex-wrap:wrap;margin-top:6px">${ss.map(([k,l,c])=>`<span><i style="background:${c}"></i>${esc(l)}</span>`).join('')}${cmp?`<span><i class="dash"></i>Tracejado: ${grafCmpRot(cmp)}</span>`:''}</div>`;
  return `<div class="graf-box" style="width:100%;overflow:hidden"><svg class="graf-svg" data-graf="${t}" data-graf-n="${n}" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;font-family:var(--font-num);font-variant-numeric:tabular-nums" role="img" aria-label="Gráfico por período">${grade}${eixo}${cmp?ss.map(([k,l,c])=>linha(k,l,c,true)).join(''):''}${ss.map(([k,l,c])=>linha(k,l,c,false)).join('')}</svg></div>${leg}`;}
/* DRE: os mesmos dreDe e dreCentros da tabela, um ponto por período terminando no escolhido */
function dreGrafVals(p){const d=dreDe(p),cs=dreCentros(d),c=id=>{const x=cs.find(z=>z.id===id);return x?x.total:0;};const r2=v=>+(+v||0).toFixed(2);
  return {rec:r2(d.recTot),cmv:r2(c('cmv')),cmo:r2(c('cmo')),desp:r2(cs.reduce((s,z)=>s+z.total,0)),lucro:r2(d.resultado)};}
function dreGrafPontos(){const per=drePerAtual(),cmp=grafCmp('dre');let ps=[per];for(let i=1;i<GRAF_N[per.agr];i++)ps.unshift(agrAnterior(ps[0]));
  let i0=0;while(i0<ps.length-1&&!dreTemLanc(ps[i0]))i0++;ps=ps.slice(i0);
  return ps.map(p=>{const o={p,v:dreGrafVals(p)};if(cmp){o.cp=grafPerCmp(p,cmp);o.c=dreGrafVals(o.cp);}return o;});}
function dreGrafico(){const per=drePerAtual(),cmp=grafCmp('dre'),pts=dreGrafPontos(),vazio=!pts.some(pt=>dreTemLanc(pt.p));
  $('#view').innerHTML=dreCabHTML(per,'grafico')+(vazio?`<div class="card card-pad">${emptyState('Sem lançamentos neste período','Registre receitas e despesas em Financeiro › Lançamentos para gerar o DRE.','go(&#39;financeiro&#39;)')}</div>`
    :`<div class="card card-pad graf-card" style="max-width:none"><div class="section-head"><div><div class="ttl">DRE ao longo do tempo</div><div class="desc">Os mesmos números da tabela, ${({dia:'por dia',semana:'por semana',mes:'por mês',tri:'por trimestre',sem:'por semestre',ano:'por ano'})[per.agr]}: competência, taxas de recebimento calculadas e centros da referência PLL.</div></div></div>
      ${grafCtrlHTML('dre')}${grafSvgHTML('dre',pts,cmp)}</div>`);}
/* Fluxo: os mesmos movimentos da tabela (já filtrados e sem o que está fora do caixa), somados por período do "Ver por".
   A comparação soma tudo o que liqDe põe nas datas do período de comparação, com os mesmos filtros. */
function fluxoGrafVals(movs){const o={ent:0,sai:0};movs.forEach(x=>{if(grupoTipo(x.lanc.grupo)==='receita')o.ent+=x.valor;else o.sai+=x.valor;});
  o.ent=+o.ent.toFixed(2);o.sai=+o.sai.toFixed(2);o.sal=+(o.ent-o.sai).toFixed(2);return o;}
function fluxoGrafPontos(movs,visao,cmp){const gs=[],por={};movs.forEach(x=>{const p=agrPeriodo(x.data,visao);let g=por[p.k];if(!g){g=por[p.k]={p,its:[]};gs.push(g);}g.its.push(x);});
  const todas=cmp?liqTodas().filter(x=>x.data&&finFiltroOk(x.lanc)):[];
  return gs.map(g=>{const o={p:g.p,v:fluxoGrafVals(g.its)};if(cmp){o.cp=grafPerCmp(g.p,cmp);o.c=fluxoGrafVals(todas.filter(x=>x.data>=o.cp.de&&x.data<=o.cp.ate));}return o;});}
function fluxoGraficoHTML(movs,visao){const cmp=grafCmp('fluxo');
  if(!movs.length)return `<div style="color:var(--soft);text-align:center;padding:14px">Nada previsto no período.</div>`;
  return `${grafCtrlHTML('fluxo')}${grafSvgHTML('fluxo',fluxoGrafPontos(movs,visao,cmp),cmp)}
    <div style="font-size:11.5px;color:var(--soft);margin-top:8px">Um ponto por período com movimento, ${({dia:'por dia',semana:'por semana',mes:'por mês',tri:'por trimestre',sem:'por semestre',ano:'por ano'})[visao]}, com os mesmos valores da tabela.${cmp?' A comparação soma todos os movimentos do período comparado, com os mesmos filtros.':''}</div>`;}
